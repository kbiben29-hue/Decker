// The line between two phones. PeerJS (src/lib) asks its free public server to introduce them; after that they talk directly, and nothing is kept anywhere.
// An iPhone puts a page to sleep as soon as you leave it, so this never gives up: both sides keep trying until they find each other again.
// `?net=local` joins two tabs of one browser instead, for the tests.
const ID = 'deckers-'
const local = () => new URLSearchParams(location.search).get('net') === 'local'
const BEAT = 3000 // how often to look whether the line is still there
const QUIET = 14000 // silent for this long: it is gone
const TRY = 12000 // one try to connect

export function newCode() { const a = 'abcdefghjkmnpqrstuvwxyz23456789'; return [...crypto.getRandomValues(new Uint8Array(10))].map((n) => a[n % a.length]).join('') }
/** The code in something pasted: the whole invite link, or only the code. */
export function readCode(text) { const m = /[?&]join=([a-z0-9]{4,16})(?![a-z0-9])/i.exec(text) ?? /^\s*([a-z0-9]{4,16})\s*$/i.exec(text); return m ? m[1].toLowerCase() : null }
export function inviteLink(code) { const u = new URL(location.href); const l = local(); u.search = ''; u.hash = ''; u.searchParams.set('join', code); if (l) u.searchParams.set('net', 'local'); return u.toString() }

let lib = null
function library() {
  if (local()) return Promise.resolve(TabPeer)
  if (window.Peer) return Promise.resolve(window.Peer)
  lib ??= new Promise((yes, no) => {
    const s = document.createElement('script')
    s.src = new URL('./lib/peerjs.js', import.meta.url)
    s.onload = () => yes(window.Peer)
    s.onerror = () => { lib = null; s.remove(); no(new Error('offline')) }
    document.head.append(s)
  })
  return lib
}

/** Opens the line. host: waits at `code`; otherwise looks for it. heard(message), changed(on): told when the other side comes or goes.
 *  Gives { on, send, wake, close }. A friend who opens the link again takes the place of the old connection, which is told { t: 'bye' }. */
export function line({ code, host, heard, changed }) {
  let peer = null; let conn = null; let trying = 0; let last = 0; let beat = Date.now(); let shut = false; let busy = false; let redo = 0
  const me = {
    on: false,
    send(m) { if (conn?.open) conn.send(JSON.stringify(m)) },
    /** The page is on screen again. */
    wake() { if (shut) return; last = beat = Date.now(); if (conn) me.send({ t: 'ping' }); look() },
    close() { shut = true; clearInterval(timer); clearTimeout(redo); me.send({ t: 'left' }); const p = peer; peer = null; setTimeout(() => p?.destroy(), 300) },
  }
  const is = (on) => { if (me.on !== on) { me.on = on; if (!shut) changed(on) } }
  const drop = () => { const c = conn; conn = null; trying = 0; c?.close(); is(false) }
  const again = (ms) => { clearTimeout(redo); redo = setTimeout(() => { const p = peer; peer = null; p?.destroy(); open() }, ms) }
  function adopt(c) {
    if (shut || c === conn) return
    const old = conn
    conn = c; trying = 0; last = Date.now()
    if (old) { if (old.open) old.send(JSON.stringify({ t: 'bye' })); setTimeout(() => old.close(), 500); me.on = false }
    is(true)
  }
  function listen(c) {
    c.on('open', () => adopt(c)) // PeerJS can say this twice
    c.on('data', (d) => {
      if (shut || c !== conn) return
      last = Date.now()
      let m; try { m = JSON.parse(d) } catch { return }
      if (m?.t === 'ping') return me.send({ t: 'pong' })
      if (m?.t === 'left') return drop()
      if (m && m.t !== 'pong') heard(m)
    })
    const gone = () => { if (c === conn) drop(); else trying = 0 }
    c.on('close', gone); c.on('error', gone)
  }
  async function open() {
    if (shut || peer || busy) return
    busy = true
    let Peer
    try { Peer = await library() } catch { busy = false; return }
    busy = false
    if (shut) return
    const p = peer = host ? new Peer(ID + code, { debug: 0 }) : new Peer(undefined, { debug: 0 })
    p.on('open', () => { if (p === peer) look() })
    p.on('connection', (c) => { if (host) listen(c) })
    p.on('error', (e) => {
      if (p !== peer || shut) return
      if (e.type === 'peer-unavailable') { trying = 0; return } // the friend is not there yet: the next beat tries again
      if (conn?.open) return // the friends still hear each other without the server
      again(e.type === 'unavailable-id' ? 4000 : 2500) // the server still remembers us from before, or there is no internet
    })
  }
  function look() {
    if (shut) return
    if (!peer) return open()
    if (peer.destroyed) { if (!conn?.open) again(0); return }
    if (peer.disconnected) { try { peer.reconnect() } catch { again(0) } return }
    if (!host && peer.open && !conn && (!trying || Date.now() - trying > TRY)) { trying = Date.now(); const c = peer.connect(ID + code, { reliable: true }); if (c) listen(c) }
  }
  const timer = setInterval(() => {
    const now = Date.now()
    if (now - beat > BEAT * 3) last = now // the phone slept: give the other side time to answer
    beat = now
    if (conn && now - last > QUIET) drop()
    else if (conn) me.send({ t: 'ping' })
    look()
  }, BEAT)
  open()
  return me
}

// ------------------------------------------------------------------ for the tests: as much of PeerJS as is used above, between two tabs
class Ev { constructor() { this.l = {} } on(k, f) { (this.l[k] ??= []).push(f) } say(k, x) { this.l[k]?.forEach((f) => f(x)) } }
class TabConn extends Ev {
  constructor(name, mine) { super(); this.open = false; this.mine = mine; this.ch = new BroadcastChannel(name); this.ch.onmessage = ({ data }) => { if (data.from === mine) return; if (data.k === 'data') this.say('data', data.d); if (data.k === 'close') this.end() } }
  send(d) { if (this.open) this.ch.postMessage({ from: this.mine, k: 'data', d }) }
  end() { if (!this.done) { this.done = true; this.open = false; this.ch.close(); this.say('close') } }
  close() { if (!this.done) { this.ch.postMessage({ from: this.mine, k: 'close' }); this.end() } }
}
class TabPeer extends Ev {
  constructor(id = `tab${Math.random()}`) {
    super()
    this.id = id; this.hall = new BroadcastChannel('deckers-hall'); this.conns = []; this.want = {}
    this.hall.onmessage = ({ data }) => {
      if (data.to !== id) return
      if (data.k === 'call') { const c = new TabConn(data.name, 'b'); this.conns.push(c); this.say('connection', c); c.open = true; this.hall.postMessage({ to: data.from, k: 'ok', name: data.name }); c.say('open') }
      if (data.k === 'ok') { const c = this.want[data.name]; delete this.want[data.name]; if (c) { c.open = true; c.say('open') } }
    }
    setTimeout(() => { this.open = true; this.say('open', id) }, 10)
  }
  connect(to) { const name = `c${Math.random()}`; const c = new TabConn(name, 'a'); this.conns.push(c); this.want[name] = c; this.hall.postMessage({ to, from: this.id, k: 'call', name }); setTimeout(() => { if (this.want[name]) { delete this.want[name]; this.say('error', { type: 'peer-unavailable' }) } }, 400); return c }
  destroy() { this.destroyed = true; this.open = false; this.conns.forEach((c) => c.close()); this.hall.close() }
}
