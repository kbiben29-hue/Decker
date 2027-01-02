# Plays the whole tutorial by tapping only what is ringed (phone size): every ring must lead on, and nothing may cover the words.
# Run: python3 -m http.server 5199 &  then  python3 test/learn.py [pictures folder] [chrome]
import sys
from playwright.sync_api import sync_playwright
chrome = 'chrome' in sys.argv
out = next((a for a in sys.argv[1:] if a != 'chrome'), None)
with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox']) if chrome else p.webkit.launch()
    errs = []
    for vw, vh in [(390, 760), (390, 664), (375, 640), (844, 390)]:
        pg = b.new_context(viewport={'width': vw, 'height': vh}, has_touch=True, is_mobile=True, device_scale_factor=2).new_page()
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('http://127.0.0.1:5199/')
        pg.add_style_tag(content='*{animation:none!important;transition:none!important}')
        if out: pg.screenshot(path=f'{out}/home-{vw}.png')
        pg.tap('.lessons button')
        taps = shots = 0
        last = None
        while pg.locator('.table').count():
            taps += 1
            assert taps < 400, 'stuck'
            d = pg.evaluate("""()=>{const q=s=>document.querySelector(s);const r=e=>{const b=e.getBoundingClientRect();return [b.left,b.top,b.right,b.bottom]};const n=q('.net').getBoundingClientRect();
              return {words:q('.guide')?.innerText??q('.tray')?.innerText,guide:q('.guide')?r(q('.guide')):null,rings:[...document.querySelectorAll('.rings i')].map(r),net:n.height,bottom:r(q('.hand'))[3],go:!!q('.guide .row .go')}}""")
            if out and d['words'] != last: shots += 1; pg.screenshot(path=f'{out}/{vw}-{shots:02}.png')
            last = d['words']
            where = f"{vw}: {d['words'][:40]!r}"
            if d['net'] < 150 or d['bottom'] > vh + 1: errs.append(f"{where} no room: map {d['net']:.0f}, hand ends {d['bottom']:.0f}")
            if d['guide'] and not d['go']:
                for r in d['rings']:
                    x, y = (r[0] + r[2]) / 2, (r[1] + r[3]) / 2
                    if d['guide'][0] < x < d['guide'][2] and d['guide'][1] < y < d['guide'][3]: errs.append(f'{where} ring on the words')
            if pg.locator('[data-do=keep]').count() or pg.locator('.guide [data-learn=first]').count() and not d['go']: break
            if pg.locator('.roll').count(): pg.tap('.roll'); continue
            if d['go']: pg.tap('.guide .row .go')
            elif not d['rings'] and pg.locator('.tray [data-do=ok]').count(): pg.tap('.tray [data-do=ok]')
            else:
                assert d['rings'], f'{where}: nothing ringed'
                r = d['rings'][0]
                pg.touchscreen.tap(r[0] + 14, (r[1] + r[3]) / 2)
        # the last lesson, on hints alone, ends well, and goes on as a real game
        assert 'You did it' in pg.inner_text('.guide'), pg.inner_text('.guide')
        pg.tap('[data-do=undo]'); assert pg.locator('[data-do=hint]').count() or pg.locator('.tray').count(), 'undo after the end'
        for _ in range(6):
            if pg.locator('[data-do=keep]').count(): break
            pg.tap(next(q for q in ['[data-do=ok]', '[data-do=end]', '[data-do=endnone]', '[data-do=done]', '[data-do=cancel]'] if pg.locator(q).count()))
        pg.tap('[data-do=keep]'); assert not pg.locator('.guide').count() and 'upgrade' in pg.inner_text('.tray')
        if out: pg.screenshot(path=f'{out}/goon-{vw}.png')
        pg.tap('[data-do=menu]'); pg.tap('.sheet [data-do=home]'); assert pg.locator('[data-do=resume]').count()
        pg.evaluate("localStorage.removeItem('decker.game.3')"); pg.reload()
        print(vw, vh, 'taps', taps, 'ticks', pg.locator('.lessons i').count())
        assert pg.locator('.lessons i').count() == 7
        # back, a wrong tap, and keeping your place
        pg.tap('.lessons button >> nth=0')
        for _ in range(10): 
            if pg.locator('.guide .row .go').count(): pg.tap('.guide .row .go')
        h = pg.evaluate("document.querySelector('.guide h3').innerText")
        pg.tap('[data-do=end]'); assert 'Not that one yet' in pg.inner_text('.guide')
        pg.reload(); assert 'Go on from step' in pg.inner_text('.lessons'); pg.tap('.lessons button >> nth=0')
        assert pg.evaluate("document.querySelector('.guide h3').innerText") == h
        pg.tap('[data-do=undo]'); assert pg.evaluate("document.querySelector('.guide h3').innerText") != h
        pg.tap('[data-do=menu]'); pg.tap('[data-do=how]')
        if out: pg.screenshot(path=f'{out}/how-{vw}.png')
        pg.tap('[data-do=close]'); pg.tap('[data-do=menu]'); pg.tap('.sheet [data-do=home]')
        assert not pg.locator('[data-do=resume]').count(), 'the tutorial became the saved game'
    print('errors', errs)
    b.close()
    sys.exit(1 if errs else 0)
