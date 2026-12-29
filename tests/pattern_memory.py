"""Run after bundle exec rake test with Playwright Python and its browsers installed.

    python tests/pattern_memory.py

Serves only the local build. No analytics or external requests leave the browser.
"""
from concurrent.futures import ThreadPoolExecutor
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from threading import Thread

from playwright.sync_api import sync_playwright

GAME = '/play/pattern-memory/'
PRODUCT = '/games/pattern-lock-brain-games/'
GUIDE = '/blog/pattern-memory-games/'


def play(base, width):
    with sync_playwright() as pw:
        mobile = width < 500
        engine = pw.webkit if width == 375 else pw.chromium
        browser = engine.launch(executable_path=os.getenv(engine.name.upper() + '_PATH'))
        page = browser.new_page(viewport={'width': width, 'height': 568 if width == 320 else 820},
                                is_mobile=mobile, has_touch=mobile,
                                reduced_motion='reduce' if width == 320 else 'no-preference')
        page.set_default_timeout(12000)
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        page.on('requestfailed', lambda r: errors.append((r.url, r.failure)))
        page.on('response', lambda r: errors.append((r.url, r.status)) if r.status >= 400 else None)
        page.route('https://**/*', lambda r: r.fulfill(status=200, body=''))

        def activate(control):
            if mobile:
                control.tap()
            else:
                control.press('Enter')

        def screenshot(label):
            if os.getenv('QA_DIR'):
                page.screenshot(path=f"{os.environ['QA_DIR']}/{label}{width}.png")

        def follow(path):
            activate(page.locator(f'main a[href="{path}"]').first)
            page.wait_for_url(base + path)

        page.goto(base + '/')
        activate(page.locator('nav a[href="/games/"]').first)
        follow(GAME)
        assert page.locator('h1').inner_text() == 'Pattern Memory'
        for path in (PRODUCT, GUIDE):
            follow(path)
            follow(GAME)
        assert page.locator('main a[data-store]').get_attribute('href') == (
            'https://play.google.com/store/apps/details?id=thelouras.pattern.game')
        assert page.locator('link[rel=canonical]').get_attribute('href') == 'https://mobilebraingames.com' + GAME
        screenshot('ready')
        action = page.locator('#action')
        tiles = page.locator('#tiles button')
        assert tiles.count() == 9
        assert action.bounding_box()['y'] + action.bounding_box()['height'] <= page.viewport_size['height']
        assert tiles.first.bounding_box()['width'] >= 44
        if width == 320:
            assert tiles.first.evaluate('el => getComputedStyle(el).transitionDuration') == '0s'

        # Observe the actual demonstration, including any stale steps after a reset.
        page.evaluate("""() => {
          window.seen = [];
          new MutationObserver(() => {
            const lit = document.querySelector('#tiles .lit');
            if (lit) seen.push(lit.textContent);
          }).observe(document.querySelector('#tiles'), {attributes:true, subtree:true, attributeFilter:['class']});
        }""")
        activate(action)
        page.wait_for_selector('.lit')
        screenshot('watching')
        page.evaluate("""() => {
          document.querySelector('#action').click();
          document.querySelector('#tiles button').click();
        }""")
        assert not page.locator('.miss,.picked').count()
        activate(page.locator('#reset'))
        page.wait_for_timeout(1300)
        assert action.inner_text() == 'Start game' and not page.locator('.lit').count()

        def watch(length):
            page.evaluate('seen.length = 0')
            activate(action)
            page.wait_for_selector('#tiles button[aria-disabled=false]')
            seen = page.evaluate('seen.join("")')
            assert len(set(seen)) == len(seen) == length, seen
            assert page.locator('#tiles button:focus').count() == 1
            return seen

        first = watch(3)
        activate(tiles.nth(int(first[0]) % 9))
        assert action.inner_text() == 'Retry round'
        assert 'Step 1' in page.locator('#message').inner_text()
        screenshot('retry')
        assert watch(3) == first
        # A second tap on a matched tile must not advance or fail the round.
        tile = tiles.nth(int(first[0]) - 1)
        tile.evaluate('el => { el.click(); el.click(); }')
        assert page.locator('.picked').count() == 1
        for length in range(3, 8):
            sequence = first[1:] if length == 3 else watch(length)
            for number in sequence:
                if mobile:
                    activate(tiles.nth(int(number) - 1))
                else:
                    page.keyboard.press(number)
            assert action.evaluate('el => document.activeElement === el')
            assert action.inner_text() == ('Play again' if length == 7 else 'Next round')
        screenshot('complete')
        assert watch(3) != first
        assert page.locator('#round').inner_text() == 'Round 1 of 5'
        page.add_style_tag(content='html {font-size:200%}')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        page.locator('#practice').scroll_into_view_if_needed()
        assert tiles.first.bounding_box()['width'] >= 44
        screenshot('large')
        activate(page.locator('#reset'))
        activate(action)
        page.wait_for_selector('.lit')
        screenshot('zoom')
        board = page.locator('#tiles').bounding_box()
        assert board['y'] >= 0 and board['y'] + board['height'] <= page.viewport_size['height']
        assert not errors, errors
        browser.close()
        print(engine.name, width, 'passed', flush=True)


if __name__ == '__main__':
    handler = partial(SimpleHTTPRequestHandler, directory='_site')
    with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        root = 'http://127.0.0.1:' + str(server.server_port)
        with ThreadPoolExecutor(max_workers=4) as pool:
            list(pool.map(partial(play, root), [1280, 320, 390, 375]))
        server.shutdown()
