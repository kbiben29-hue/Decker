# Plays whole games by tapping the real screen (phone size), and checks that the screen and the rules agree. Needs Playwright with WebKit (Safari, what Kris plays on: `playwright install webkit`).
# Add `chrome` for Chrome instead.
# Run: python3 -m http.server 5199 &  then  python3 test/screen.py [pictures folder]
import sys, json
from playwright.sync_api import sync_playwright
chrome = 'chrome' in sys.argv
out = next((a for a in sys.argv[1:] if a != 'chrome'), None)
with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox']) if chrome else p.webkit.launch()
    errs = []
    seen = {}
    for (vw, vh, setup) in [(390, 760, {'deckers': ['r'], 'seed': 21, 'copper': 'candle', 'silver': 'fireworks', 'gold': 'queue'}), (390, 664, {'deckers': ['b', 'g'], 'seed': 7, 'random': True, 'copper': 'knowledge', 'silver': 'void', 'gold': 'trojan'}), (844, 390, {'deckers': ['r', 'b', 'g', 'y'], 'seed': 9, 'copper': 'alert', 'silver': 'jacob'}), (390, 760, {'deckers': ['r'], 'seed': 3, 'smc': 'spider', 'copper': 'random', 'silver': 'scrambler'}), (390, 664, {'deckers': ['y'], 'seed': 4, 'smc': 'glom', 'silver': 'shutdown'}), (390, 760, {'deckers': ['g', 'b'], 'seed': 5, 'smc': 'viking', 'random': True, 'silver': 'random'}), (390, 760, {'deckers': ['r'], 'seed': 6, 'smc': 'logi'}), (390, 664, {'deckers': ['r', 'g'], 'seed': 8, 'smc': 'sentinel', 'random': True, 'copper': 'random'}), (390, 760, {'deckers': ['b'], 'seed': 11, 'smc': 'mother', 'silver': 'random'}), (390, 664, {'deckers': ['b'], 'alt': ['b'], 'seed': 12}), (390, 760, {'deckers': ['g', 'r'], 'alt': ['g', 'r'], 'seed': 13}), (390, 664, {'deckers': ['y'], 'alt': ['y'], 'seed': 14, 'random': True, 'copper': 'random'}), (844, 390, {'deckers': ['b', 'y'], 'alt': ['b', 'y'], 'seed': 15})]:
        c = b.new_context(viewport={'width': vw, 'height': vh}, has_touch=True, is_mobile=True, device_scale_factor=2)
        pg = c.new_page()
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('response', lambda r: errs.append(f'{r.status} {r.url}') if r.status >= 400 else None)
        pg.goto('http://127.0.0.1:5199/')
        pg.add_style_tag(content='*{animation:none!important;transition:none!important}')
        pg.evaluate("async s=>{const m=await import('./src/bot.js');let n=s.seed;const r=()=>((n=(n*1103515245+12345)&0x7fffffff)/0x7fffffff);window.bot=()=>({x:m.botAnswer(decker.game,r),t:decker.game.ask.t,n:decker.game.answers.length});decker.start(s)}", setup)
        tap = lambda q: pg.tap(q, timeout=3000)
        steps = 0
        while not pg.evaluate('!!decker.game.over') and steps < 260:
            steps += 1
            q = pg.evaluate('bot()'); x = q['x']; t = q['t']
            key = t + (':' + x['a'] if isinstance(x, dict) and 'a' in x else '')
            if out and key not in seen: pg.screenshot(path=f'{out}/{key.replace(":", "-")}.png')
            seen[key] = seen.get(key, 0) + 1
            try:
                if x == 'done': tap('[data-do=done]')
                elif t == 'ok': tap('[data-do=ok]')
                elif t == 'move':
                    for k in x['carry']: tap(f'[data-carry="{k}"][data-on=""]')
                    tap(f'[data-s={x["to"]}]')
                elif t == 'space': tap('[data-pick=card]' if x == 'card' else f'[data-s={x}]')
                elif t == 'piece':
                    tap(f'[data-s={x.split(":")[0]}]')
                    if pg.evaluate('decker.game.answers.length') == q['n']: tap(f'[data-piece="{x}"]')
                elif t == 'int': tap(f'.tray [data-int="{x}"]')
                elif t in ('who', 'color', 'deck', 'first'): tap(f'[data-pick="{x}"]')
                elif t == 'card': tap(f'[data-c="{x}"]')
                elif t == 'upcards': tap('[data-pick=all]' if x == 'all' else f'[data-up="{x}"]')
                elif t == 'tile':
                    tap(f'[data-tile="{x}"]')
                    if out: pg.screenshot(path=f'{out}/tile2.png')
                    tap('[data-do=puttile]')
                elif x['a'] == 'twin': tap('[data-do=twin]')
                elif x['a'] == 'end' and isinstance(x.get('keep'), list):
                    tap('[data-do=end]')
                    for k in x['keep']:
                        r = pg.evaluate('k=>{const e=document.querySelector(`[data-c="${k}"]`).getBoundingClientRect();return [e.left+8,e.top+30]}', k); pg.touchscreen.tap(*r)
                    if out: pg.screenshot(path=f'{out}/keep3.png')
                    if pg.locator('[data-do=endnone]').count(): tap('[data-do=endnone]')
                    if not x['keep']: x = {'a': 'end'}
                elif x['a'] == 'end':
                    tap('[data-do=end]')
                    if pg.evaluate('decker.game.answers.length') == q['n']: tap(f'[data-c="{x["keep"]}"]' if x.get('keep') else '[data-do=endnone]')
                else:
                    if x.get('at'): tap('[data-do=ghost]'); tap(f'[data-s={x["at"]}]')
                    for k in x['c']:  # cards overlap: tap the part that shows
                        r = pg.evaluate('k=>{const e=document.querySelector(`[data-c="${k}"]`).getBoundingClientRect();return [e.left+8,e.top+30]}', k); pg.touchscreen.tap(*r)
                    for h in x.get('help', []):
                        tap(f'[data-help="{h[0]}"]')
                        if len(h) > 1 and len(x['c']) > 1:
                            r = pg.evaluate('k=>{const e=document.querySelector(`[data-c="${k}"]`).getBoundingClientRect();return [e.left+8,e.top+30]}', h[1]); pg.touchscreen.tap(*r)
                        if out and 'help' not in seen: pg.screenshot(path=f'{out}/help.png'); seen['help'] = 1
                    if x['a'] == 'upgrade':
                        tap(f'[data-up="{x["up"]}"]')
                        if len(x['c']) > 1:
                            r = pg.evaluate('k=>{const e=document.querySelector(`[data-c="${k}"]`).getBoundingClientRect();return [e.left+8,e.top+30]}', x['drop']); pg.touchscreen.tap(*r)
                    else:
                        word = 'Move server' if x['a'] == 'tile' else 'Copy' if x['a'] == 'execute' and len(x['c']) == 2 else x['a'].capitalize(); col = x.get('col')
                        pic = {'upload': f'prog-{col}', 'install': f'inst-{col}', 'modify': f'prog-{col}'}.get(x['a'])
                        loc = pg.locator('.act', has_text=('Reveal' if x['a'] == 'execute' and pg.locator('.act', has_text='Reveal').count() else word))
                        if pic: loc = loc.filter(has=pg.locator(f'img[src="img/{pic}.webp"]'))
                        loc.first.tap(timeout=3000)
                if pg.locator('[data-do=unroll]').count():
                    if out and 'roll' not in seen: pg.screenshot(path=f'{out}/roll.png'); seen['roll'] = 1
                    tap('[data-do=unroll]')
                last = pg.evaluate('JSON.stringify(decker.game.answers[decker.game.answers.length-1])')
                assert pg.evaluate('decker.game.answers.length') == q['n'] + 1, 'nothing happened'
                assert json.loads(last) == {k: v for k, v in x.items() if v is not None} if isinstance(x, dict) else json.loads(last) == x, last
            except Exception as e:
                if out: pg.screenshot(path=f'{out}/FAILED.png')
                print('FAILED', vw, steps, t, x, str(e)[:300]); sys.exit(1)
        over = pg.evaluate('decker.game.over')
        if out: pg.screenshot(path=f'{out}/over-{vw}x{vh}.png')
        n = pg.evaluate('decker.game.answers.length')
        tap('[data-do=undo]:not([disabled])')
        assert pg.evaluate('decker.game.answers.length') < n
        m = pg.evaluate('decker.game.answers.length')
        pg.reload(); tap('[data-do=resume]')
        assert pg.evaluate('decker.game.answers.length') == m
        print(vw, vh, 'steps', steps, over)
    print('asked', seen); print('errors', errs)
    b.close()
    sys.exit(1 if errs else 0)
