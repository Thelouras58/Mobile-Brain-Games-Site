"""Optional Playwright UAT. Run after rake test, serving _site at ROOT.
External requests are stubbed. No production analytics or user profiles.
"""
import os
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

ROOT = os.getenv('ROOT', 'http://127.0.0.1:4000')
PRODUCT = '/games/simple-memory-game/'
PLAY = '/memory-match/'
KEY = 'mbg.pairs.v1'


def run(config):
    lang, width = config
    prefix = '/' + lang.lower()
    with sync_playwright() as pw:
        engine = pw.webkit if width == 390 else pw.chromium
        b = engine.launch(executable_path=os.getenv(engine.name.upper() + '_PATH'))
        touch = width < 800
        p = b.new_page(viewport={'width':width, 'height':568 if width == 320 else 844},
                       has_touch=touch, is_mobile=touch, reduced_motion='reduce')
        p.set_default_timeout(7000)
        errors = []
        third = []
        p.on('pageerror', lambda e: errors.append(str(e)))
        p.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        p.on('response', lambda r: errors.append(r.url) if r.status >= 400 else None)

        def intercept(r):
            if not r.request.url.startswith(ROOT + '/'):
                third.append(r.request.url)
                return r.fulfill(body='', content_type='application/javascript')
            if os.getenv('SNAPSHOT'):
                path = urlsplit(r.request.url).path[1:]
                return r.fulfill(path=Path(os.environ['SNAPSHOT'])/(path+'index.html' if path.endswith('/') else path))
            return r.continue_()
        p.route('**/*', intercept)
        loc = p.locator

        def click(selector):
            el = loc(selector)
            if touch:
                el.tap()
            else:
                el.focus()
                p.keyboard.press('Space' if selector == '#dark' else 'Enter')

        def shot(tag):
            assert p.evaluate('document.documentElement.scrollWidth <= innerWidth'), (config,tag)
            if os.getenv('QA_DIR'):
                p.screenshot(path=f"{os.environ['QA_DIR']}/{lang}-{width}-{tag}.png")

        def meta(path):
            p.wait_for_url(ROOT+prefix+path)
            assert loc('html').get_attribute('lang') == lang
            assert loc('a[aria-current="page"][hreflang]').get_attribute('lang') == lang
            assert loc('a[href*="mobile.brain.games.simplememorygame.simple_memory_game"]').count()==1
            assert loc('a[href*="id6786673240"]').count()==1
            assert p.title()==loc('meta[property="og:title"]').get_attribute('content')
            assert not p.evaluate('window.dataLayer || document.cookie')

        p.goto(ROOT+'/games/')
        click('a[href="'+PRODUCT+'"]')
        p.wait_for_url(ROOT+PRODUCT)
        third.clear()
        click(f'a[hreflang="{lang}"]')
        meta(PRODUCT)
        shot('product')
        click(f'main a[href="{prefix+PLAY}"]')
        meta(PLAY)
        start = loc('#start').bounding_box()
        assert start['y'] + start['height'] <= p.viewport_size['height']
        shot('ready')
        assert loc('#cards button').count()==12
        assert loc('#clock').inner_text()=='45 s'
        assert loc('#cards button').evaluate_all('bs=>bs.every(b=>b.clientWidth>=42 && b.clientHeight>=42)')
        click('#settings')
        assert loc('#level option:disabled').count()==3
        assert loc('#theme option:disabled').count()==9
        click('#dark')
        click('#options button')
        click('#start')
        click('#hint')
        shot('hint')
        faces = loc('#cards button').all_text_contents()
        assert len(set(faces))==6 and all(faces.count(f)==2 for f in faces)
        assert loc('#hint').is_disabled()
        p.wait_for_function("document.querySelectorAll('.shown').length===0")
        def card(i):
            return '#cards button:nth-child('+str(i+1)+')'
        click(card(0))
        loc(card(0)).evaluate('e=>e.click()')
        assert loc('#moves').inner_text()=='0'
        click(card(next(i for i in range(12) if faces[i]!=faces[0])))
        assert loc('#moves').inner_text()=='1'
        p.wait_for_timeout(280)
        assert not loc('.shown').count()
        click('#pause')
        before=loc('#clock').inner_text()
        p.wait_for_timeout(1100)
        assert before==loc('#clock').inner_text()
        click('#pause')
        for face in dict.fromkeys(faces):
            for i,value in enumerate(faces):
                if value==face:
                    click(card(i))
        assert loc('.found').count()==12
        assert loc('#moves').inner_text()=='7'
        assert loc('#combo').inner_text()=='6'
        shot('win')
        save = p.evaluate('key=>JSON.parse(localStorage.getItem(key))',KEY)
        assert save['wins']==[1,0,0,0] and save['dark']
        assert save['best']==1265-2*(45-int(loc('#clock').inner_text().split()[0]))
        click('#start')
        assert loc('#moves').inner_text()=='0'
        click('#hint')
        click('#start')
        p.wait_for_timeout(1600)
        assert not loc('.shown').count() and loc('#hint').is_enabled()
        p.reload()
        meta(PLAY)
        assert loc('#pairs.night').count()==1
        click('#settings')
        assert loc('#theme option:disabled').count()==8
        loc('#theme').select_option('1')
        click('#options button')
        click('#history')
        assert loc('#records').is_visible()
        assert loc('#log li').count()==1
        shot('history')
        p.keyboard.press('Escape')
        assert not loc('#records').is_visible()
        other = 'de' if lang != 'de' else 'el'
        click(f'a[hreflang="{other}"]')
        p.wait_for_url(ROOT+'/'+other+PLAY)
        assert loc('#pairs.night').count()==1
        p.go_back()
        meta(PLAY)
        p.add_style_tag(content='html{font-size:200%}')
        shot('large')
        assert not third,third
        assert not errors,errors
        b.close()
        print('PASS',lang,width,flush=True)


if __name__ == '__main__':
    with ThreadPoolExecutor(3) as pool:
        list(pool.map(run, [(lang,w) for w in [320,390,1280] for lang in ['el','pt-BR','de']]))
