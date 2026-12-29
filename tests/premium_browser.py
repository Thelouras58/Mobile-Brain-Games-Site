"""Optional UAT after bundle exec rake test. Run python tests/premium_browser.py
with Python Playwright and Chromium/WebKit installed. No real outbound events.
"""
from concurrent.futures import ThreadPoolExecutor
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
import os

from playwright.sync_api import sync_playwright

ROUTE = '/games/mobile-brain-games-premium/'
PLAY = 'https://play.google.com/store/apps/details?id=mobile.brain.games.mobile_brain_games_premium'
GAMES = ['focus-finder', 'rule-switcher', 'memory-flow']


def run(url, width):
    with sync_playwright() as pw:
        touch = width < 800
        engine = pw.webkit if width == 375 else pw.chromium
        browser = engine.launch(executable_path=os.getenv(engine.name.upper() + '_PATH'))
        context = browser.new_context(
            viewport={'width': width, 'height': 568 if width == 320 else 844},
            has_touch=touch, is_mobile=touch,
            color_scheme='dark' if width in [375, 430] else 'light',
            reduced_motion='reduce' if width in [320, 375, 1280] else 'no-preference')
        page = context.new_page()
        page.set_default_timeout(6000)
        errors = []
        external = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        page.on('response', lambda r: errors.append(r.url) if r.status >= 400 else None)
        page.on('requestfailed', lambda r: errors.append(r.url))
        page.route('https://**/*', lambda r: (external.append(r.request.url), r.fulfill(status=200, body='')))
        loc = page.locator
        advance = loc('#advance')
        options = loc('.choices button')
        feedback = loc('#feedback')

        def fit():
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            assert loc('#preview').evaluate('d => !d.open || d.scrollWidth <= d.clientWidth')
            assert loc('#preview button:visible').evaluate_all(
                'els => els.every(b => b.offsetHeight >= 44 && b.offsetWidth >= 44)')

        def capture(label, full=False):
            fit()
            if os.getenv('QA_DIR'):
                page.screenshot(path=f"{os.environ['QA_DIR']}/{label}-{width}.png", full_page=full)

        def press(el):
            if touch:
                el.tap()
            else:
                # Reach each control through real sequential keyboard focus.
                for _ in range(55):
                    if el.evaluate('e => document.activeElement === e'):
                        break
                    page.keyboard.press('Tab')
                else:
                    raise AssertionError('Tab did not reach ' + el.inner_text())
                page.keyboard.press('Enter')

        def step(el):
            page.wait_for_timeout(310)
            press(el)

        def store(placement):
            link = loc(f'[data-store-placement="{placement}"]')
            assert link.get_attribute('href') == PLAY
            page.evaluate('''() => document.addEventListener("click", e => e.preventDefault(),
                              {capture:true,once:true})''')
            count = "dataLayer.filter(e => e[1]==='store_click').length"
            before = page.evaluate(count)
            press(link)
            assert page.evaluate(count) == before + 1
            assert page.evaluate("dataLayer.filter(e=>e[1]==='store_click').at(-1)[2].placement") == placement

        page.goto(url + '/games/')
        press(loc('a[href="' + ROUTE + '"]').first)
        page.wait_for_url(url + ROUTE)
        assert loc('link[rel=canonical]').get_attribute('href') == 'https://mobilebraingames.com' + ROUTE
        assert loc('h1').count() == 1
        assert loc('a[href="#previews"]').bounding_box()['y'] < page.viewport_size['height']
        capture('after')
        capture('page', True)
        store('app_hero')
        press(loc('a[href="#previews"]'))
        page.wait_for_timeout(600)
        assert page.url.endswith('#previews')
        if width == 320:
            first = loc('[data-game]').first.bounding_box()
            assert first['y'] + first['height'] <= 568
        press(loc('[data-game]').first)
        page.go_back()
        loc('#preview').wait_for(state='hidden')
        page.go_forward()
        page.wait_for_url(url + ROUTE + '#previews')

        def rotate():
            if width not in (320, 375):
                return
            portrait = page.viewport_size
            page.set_viewport_size({'width': portrait['height'], 'height': width})
            fit()
            grid = loc('.choices').bounding_box()
            assert 0 <= grid['y'] and grid['y'] + grid['height'] <= width
            for control in [feedback, advance, loc('#restart')]:
                box = control.bounding_box()
                if box:
                    assert box['x'] + box['width'] <= grid['x']
                    assert box['y'] + box['height'] <= width
            capture('landscape-' + game)
            page.set_viewport_size(portrait)

        for game in GAMES:
            launcher = loc(f'[data-game="{game}"]')
            press(launcher)
            capture(game + '-intro')
            if width in (320, 375):
                box = advance.bounding_box()
                for _ in range(2):
                    page.touchscreen.tap(box['x'] + box['width']/2, box['y'] + box['height']/2)
                assert not feedback.text_content().strip(), repr(feedback.text_content())
                assert loc('#preview').get_attribute('data-phase') == (
                    'reveal' if game == 'memory-flow' else 'choose')
                page.wait_for_timeout(310)
            else:
                step(advance)
            assert loc('#preview').get_attribute('data-phase') != 'intro'
            step(loc('#restart'))
            assert loc('#preview').get_attribute('data-phase') == 'intro'
            step(advance)
            if game == 'focus-finder':
                for board in range(3):
                    capture('focus-' + str(board))
                    target = loc('.target use').get_attribute('href')[1:]
                    names = options.evaluate_all('els=>els.map(e=>e.getAttribute("aria-label"))')
                    hits = [i for i, name in enumerate(names) if name == target]
                    assert len(hits) == board + 3
                    if board == 0:
                        rotate()
                        initial = names
                        press(options.nth(next(i for i,n in enumerate(names) if n != target)))
                        assert 'Look for' in feedback.inner_text()
                    for i in hits:
                        press(options.nth(i))
                        if i == hits[0]:
                            options.nth(i).evaluate('e=>e.click()')
                            assert '1 of' in feedback.inner_text()
                    if board < 2:
                        step(advance)
            elif game == 'rule-switcher':
                for n in range(9):
                    cue = loc('#stage h3').inner_text()
                    card = loc('#stage > .piece').inner_text().lower().split()
                    bins = [t.lower().split() for t in options.all_inner_texts()]
                    key = 0 if 'COLOR' in cue else 1
                    assert key == [0,0,0,0,1,1,0,0,1][n]
                    if n in (0, 4):
                        capture('rule-' + str(n))
                    if n == 0:
                        initial = card
                        key = 1
                    i = next(i for i,b in enumerate(bins) if b[key] == card[key])
                    step(options.nth(i))
                    if n < 8:
                        assert options.nth(i).is_disabled()
                        if n == 0:
                            rotate()
                            capture('rule-feedback')
                        assert ('Match by' if n == 0 else 'Correct!') in feedback.inner_text()
                        step(advance)
                        advance.evaluate('b=>b.click()')
                        assert loc('#preview').get_attribute('data-phase') == 'choose'
            else:
                previous = loc('.piece').inner_text().strip()
                initial = previous
                for n in range(7):
                    step(advance)
                    labels = options.all_inner_texts()
                    assert len(set(labels)) == 2 and previous in labels
                    if n == 0:
                        capture('memory-pair')
                        tab = page.context.new_page()
                        tab.bring_to_front()
                        tab.close()
                        page.bring_to_front()
                        assert labels == options.all_inner_texts()
                    idx = labels.index(previous)
                    step(options.nth(1-idx if n == 0 else idx))
                    if n == 0:
                        rotate()
                        assert previous in feedback.inner_text()
                        step(advance)
                        assert loc('.piece').inner_text().strip() == previous
                    else:
                        previous = labels[1-idx]
            capture(game + '-result')
            assert 'complete' in loc('#stage').inner_text()
            assert {'focus-finder':'13 choices','rule-switcher':'9 choices',
                    'memory-flow':'7 choices'}[game] in loc('#stage').inner_text()
            page.wait_for_timeout(310)
            store('content_link')
            if width == 390:
                press(loc('#another'))
                assert not loc('#preview').is_visible()
            else:
                step(advance)
                step(advance)
                if game == 'focus-finder':
                    assert options.evaluate_all('els=>els.map(e=>e.getAttribute("aria-label"))') != initial
                if game == 'rule-switcher':
                    assert loc('#stage > .piece').inner_text().lower().split() != initial
                if game == 'memory-flow':
                    assert loc('.piece').inner_text().strip() != initial
                page.keyboard.press('Escape')
                assert not loc('#preview').is_visible()
                assert launcher.evaluate('e=>document.activeElement===e') or touch
        store('app_bottom')
        page.add_style_tag(content='html{font-size:200%}')
        for game in GAMES:
            press(loc(f'[data-game="{game}"]'))
            step(advance)
            if game == 'memory-flow':
                step(advance)
            capture('large-' + game)
            if game == 'rule-switcher':
                assert options.first.bounding_box()['width'] > 175
            step(options.first)
            fit()
            step(loc('#close'))
        fit()
        assert all(u.startswith('https://www.googletagmanager.com/') for u in external), external
        assert not errors, errors
        fallback = browser.new_page(java_script_enabled=False, viewport={'width':width,'height':820})
        fallback.goto(url + ROUTE)
        assert not fallback.locator('[data-game]:visible').count()
        assert fallback.locator('article p').count() == 3
        assert fallback.locator('main a[href="' + PLAY + '"]:visible').count() == 2
        browser.close()
        print(engine.name, width, 'passed', flush=True)


if __name__ == '__main__':
    handler = partial(SimpleHTTPRequestHandler, directory='_site')
    with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        root = 'http://127.0.0.1:' + str(server.server_port)
        with ThreadPoolExecutor(4) as pool:
            list(pool.map(partial(run, root), [320, 375, 390, 1280, 430, 768]))
        server.shutdown()
