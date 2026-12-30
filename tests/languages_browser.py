"""Optional Playwright UAT after bundle exec rake test. External requests are stubbed."""
import os
from concurrent.futures import ThreadPoolExecutor
from functools import partial
from threading import Thread
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright

ORIGIN = 'https://mobilebraingames.com'
LANGS = ['en', 'el', 'pt-BR', 'de']
PATTERN = '/play/pattern-memory/'
QUIZ = '/games/brain-trivia/'


def route(lang, game):
    return ('' if lang == 'en' else '/' + lang.lower()) + game


def run(root, config):
    width, lang = config
    with sync_playwright() as pw:
        engine = pw.webkit if width == 390 else pw.chromium
        browser = engine.launch(executable_path=os.getenv(engine.name.upper() + '_PATH'))
        touch = width < 800
        page = browser.new_page(viewport={'width':width, 'height':568 if width == 320 else 844},
                                has_touch=touch, is_mobile=touch, reduced_motion='reduce')
        page.set_default_timeout(10000)
        errors = []
        external = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        page.on('response', lambda r: errors.append(r.url) if r.status >= 400 else None)
        page.on('requestfailed', lambda r: errors.append(r.url))
        page.route('**/*', lambda r: r.continue_() if r.request.url.startswith(root + '/')
                   else (external.append(r.request.url), r.fulfill(status=200, body='')))
        loc = page.locator

        def press(control):
            if touch:
                if lang == "en" and page.url.endswith(QUIZ):
                    control.evaluate("e=>e.scrollIntoView({block:'center',behavior:'instant'})")
                control.tap()
            else:
                control.focus()
                page.keyboard.press('Enter')

        def check(game):
            page.wait_for_url(root + route(lang, game))
            assert loc('html').get_attribute('lang') == lang
            assert loc('h1').count() == 1
            assert loc('link[rel=canonical]').get_attribute('href') == ORIGIN + route(lang, game)
            for code in LANGS + ['x-default']:
                target = ORIGIN + route('en' if code == 'x-default' else code, game)
                assert loc(f'link[hreflang="{code}"]').get_attribute('href') == target
            assert loc('.play-languages [aria-current]').get_attribute('lang') == lang
            assert loc('main a[href*="play.google.com"]').count() > 0

        def capture(label):
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), (label, config)
            if os.getenv('QA_DIR'):
                page.screenshot(path=f"{os.environ['QA_DIR']}/{lang}-{width}-{label}.png")

        page.goto(root + PATTERN)
        external.clear()
        if lang != 'en':
            press(loc(f'.play-languages [lang="{lang}"]'))
        check(PATTERN)
        assert not errors, errors
        assert loc('#practice').is_visible()
        capture('start')
        action = loc('#action')
        assert action.inner_text() == dict(en='Start game', el='Έναρξη',
                                           de='Spiel starten', **{'pt-BR':'Começar'})[lang]
        tiles = loc('#tiles button')
        press(action)
        loc('.lit').wait_for()
        press(loc('#reset'))
        assert not loc('.lit').count()
        for n, seq in enumerate(['268','268','7146','95382','428167','7395218','483']):
            press(action)
            loc('.lit').wait_for()
            assert loc('.lit').inner_text() == seq[0]
            loc('#tiles button[aria-disabled=false]').first.wait_for()
            for digit in ('1' if n == 0 else seq):
                if touch:
                    press(tiles.nth(int(digit)-1))
                else:
                    page.keyboard.press(digit)
            assert action.evaluate('e=>e===document.activeElement')
            assert '{' not in loc('#message').inner_text()
            if n == 0:
                assert loc('.miss').count() == 1
                capture('retry')
            else:
                assert loc('.picked').count() == len(seq)
                if n == 5:
                    capture('complete')
        if lang != 'en':
            assert not external, external
            press(loc('main a[href="' + route(lang, QUIZ) + '"]'))
        else:
            page.goto(root + QUIZ)
        check(QUIZ)
        capture('quiz')
        for correct in (False, True):
            for idx, answer in enumerate([1, 3, 0]):
                buttons = loc('.current li button')
                assert buttons.count() == 4
                choice = buttons.nth(answer if correct else (answer+1)%4)
                press(choice)
                status = loc('.current [role=status]')
                assert status.locator('strong').inner_text().rstrip('.') == buttons.nth(answer).inner_text()
                before = status.inner_text()
                buttons.nth(answer).evaluate('b=>b.click()')
                assert status.inner_text() == before
                if idx == 0:
                    capture('right' if correct else 'wrong')
                press(loc('.current > button'))
                assert loc('.current :focus').count() == 1
            result = loc('.current').inner_text()
            assert (('3' if correct else '0') + (' of 3' if lang == 'en' else ' / 3')) in result
            assert 'mobile.brain.games.brain_trivia' in loc('.current a').get_attribute('href')
            capture('result')
            press(loc('.current button'))
        if lang != 'en':
            assert not external, external
            press(loc('.play-languages [lang=en]'))
            page.wait_for_url(root + QUIZ)
            press(loc(f'.play-languages [lang="{lang}"]'))
            check(QUIZ)
            press(loc('main a[href="' + route(lang, PATTERN) + '"]'))
            check(PATTERN)
            page.add_style_tag(content='html{font-size:200%}')
            capture('large')
            fallback = browser.new_page(java_script_enabled=False, viewport={'width':width, 'height':700})
            fallback.goto(root + route(lang, QUIZ))
            assert fallback.locator('details').count() == 3
            fallback.locator('summary').first.click()
            assert fallback.locator('details strong').first.is_visible()
            fallback.goto(root + route(lang, PATTERN))
            assert fallback.locator('noscript').count() and not fallback.locator('#practice').is_visible()
            assert '1 → 5 → 9' in fallback.locator('main').inner_text()
        assert not errors, errors
        browser.close()
        print(engine.name, width, lang, 'passed', flush=True)


if __name__ == '__main__':
    handler = partial(SimpleHTTPRequestHandler, directory='_site')
    with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        root = 'http://127.0.0.1:' + str(server.server_port)
        with ThreadPoolExecutor(6) as pool:
            list(pool.map(partial(run, root), [(w, l) for w in [320,390,1280] for l in LANGS]))
        server.shutdown()
