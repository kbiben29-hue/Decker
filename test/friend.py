# Two players, each on their own screen, play a whole game together: joining late, reloading, leaving and coming back, taking back a move.
# Run: python3 -m http.server 5199 &  then  python3 test/friend.py [pictures folder] [chrome]
# Add PEER=<port of a local `npx peerjs --port ...`> to go through the real PeerJS instead of two tabs.
import os, sys
from playwright.sync_api import sync_playwright
chrome = 'chrome' in sys.argv
out = next((a for a in sys.argv[1:] if a != 'chrome'), None)
port = os.environ.get('PEER')
URL = 'http://127.0.0.1:5199/' + ('' if port else '?net=local')
REAL = f"""(()=>{{let P;Object.defineProperty(window,'Peer',{{configurable:true,get:()=>P,set(v){{P=class extends v{{constructor(id,o){{super(id,{{...o,host:'127.0.0.1',port:{port},path:'/',secure:false,config:{{iceServers:[]}}}})}}}}}}}})}})()"""
BOT = "async n=>{const m=await import('./src/bot.js');const r=()=>((n=(n*1103515245+12345)&0x7fffffff)/0x7fffffff);window.bot=()=>m.botAnswer(decker.game,r)}"
with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox', '--disable-features=WebRtcHideLocalIpsWithMdns']) if chrome else p.webkit.launch()
    def phone():
        c = b.new_context(viewport={'width': 390, 'height': 760}, has_touch=True, is_mobile=True, device_scale_factor=2)
        if port: c.add_init_script(REAL)
        return c
    errs = []
    first = phone(); second = phone() if port else first  # tabs only hear each other inside one browser
    def page(url, c=second):
        pg = c.new_page(); pg.on('pageerror', lambda e: errs.append(str(e))); pg.goto(url); return pg
    shot = lambda pg, n: out and pg.screenshot(path=f'{out}/friend-{n}.png')
    tap = lambda pg, q: pg.tap(q, timeout=20000)
    ans = lambda pg: pg.evaluate('JSON.stringify(decker.game?.answers)')
    def same(why):
        for _ in range(400):
            a, x = ans(A), ans(B)
            if a == x: return
            A.wait_for_timeout(100)
        print('NOT THE SAME', why, a[-200:], x[-200:]); shot(A, 'FAILED-a'); shot(B, 'FAILED-b'); sys.exit(1)
    A = page(URL, first); tap(A, '[data-do=offer]'); A.wait_for_timeout(700); assert A.evaluate('document.activeElement.id') != 'code'; shot(A, 'offer'); tap(A, '[data-do=host]')
    A.wait_for_selector('.invite svg'); shot(A, 'invite')
    link = A.inner_text('.url')
    A.goto('about:blank')  # off to Messages for longer than the page lives
    B = page(link); B.wait_for_timeout(4000); assert 'Looking for' in B.inner_text('.home'); shot(B, 'looking')
    A.goto(URL); A.wait_for_selector('.invite svg')  # it opens where it was
    tap(B, '[data-mine=b]'); shot(B, 'choose'); tap(B, '[data-do=join]')
    A.wait_for_selector('.table'); B.wait_for_selector('.table'); same('start')
    assert A.evaluate('decker.game.team.join()') == 'r,b', A.evaluate('decker.game.team.join()')
    for pg in (A, B): pg.evaluate(BOT, 7)
    turns = {'a': 0, 'b': 0}; shots = set(); n = 0; undone = 0; away = 0
    while not A.evaluate('!!decker.game.over') and n < 400:
        n += 1
        if n == 30: B.reload(); B.evaluate(BOT, 11); B.wait_for_function('decker.net?.line.on', polling=100, timeout=40000); same('friend reloads')
        if n == 50: A.reload(); A.evaluate(BOT, 12); A.wait_for_function('decker.net?.line.on', polling=100, timeout=40000); B.wait_for_function('decker.net?.line.on', polling=100, timeout=40000); same('host reloads')
        may = [pg for pg in (A, B) if pg.evaluate('decker.may()')]
        assert may, 'nobody can go on'
        who = may[n % len(may)]; k = 'a' if who is A else 'b'; other = B if who is A else A
        t = who.evaluate('decker.game.ask.t'); turns[k] += 1
        if len(may) == 1 and t == 'main' and ('wait', k) not in shots: shots.add(('wait', k)); shot(who, f'turn-{k}'); shot(other, f'wait-{k}')
        if t == 'ok': tap(who, '[data-do=seen]') if who.locator('[data-do=seen]').count() else None; tap(who, '[data-do=ok]')
        else: who.evaluate('decker.send(bot())')
        same(f'{n} {t}')
        if t == 'ok': assert other.evaluate('decker.net.seen.length') > 0; other.evaluate('decker.net.seen.length=0')
        if undone < 2 and t == 'main' and k == ('b' if undone else 'a') and who.locator('[data-do=undo]:not([disabled])').count():
            undone += 1; was = len(eval(ans(who).replace('true', '1').replace('null', '0')))
            assert other.locator('.top [data-do=undo][disabled]').count(), 'the other one could take it back'
            tap(who, '.top [data-do=undo]'); who.wait_for_function('n=>decker.game.answers.length<n', arg=was, polling=100); same('undo')
        # the one who may not, tries
        for pg in (A, B):
            if not pg.evaluate('decker.may()'): m = ans(pg); pg.evaluate("decker.send('done')"); assert ans(pg) == m
    for pg in (A, B): pg.evaluate('decker.net.seen.length=0')
    print('answers', n, turns, 'undone', undone, A.evaluate('decker.game.over'))
    same('the end'); A.reload(); A.wait_for_selector('.over'); B.reload(); B.wait_for_selector('.over'); shot(B, 'over')
    B.wait_for_function('decker.net?.line.on', polling=100, timeout=40000)
    tap(A, '[data-do=again]'); B.wait_for_function('!decker.game.over', polling=100, timeout=20000); same('another game')
    # the same link on another screen takes over, and the first one is told
    if not port:
        C = page(URL); tap(C, '[data-do=offer]'); C.fill('#code', f'Play with me: {link}'); tap(C, '[data-do=joincode]'); C.wait_for_selector('.table', timeout=20000); B.wait_for_selector('.home', timeout=20000); assert 'another screen' in B.inner_text('.toast')
        tap(C, '[data-do=menu]'); tap(C, '[data-do=home]'); A.wait_for_function('!decker.net.line.on', polling=100, timeout=8000)
    print('errors', errs); b.close(); sys.exit(1 if errs else 0)
