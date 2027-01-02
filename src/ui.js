// The screen. Everything is drawn again from the game after each tap; the rules are in engine.js.
import { ALTERNATES, CARDS, COLORS, DECKERS, LEVELS, NAME, OBJECTIVES, SMCS, TILES } from './data.js'
import { Game, most, sparks } from './engine.js'
import { MACHINES } from './machines.js'
import { PLAY } from './objectives.js'
import { advise, coach } from './hint.js'
import { CHAPTERS, HOWTO, right, table } from './learn.js'
import { inviteLink, line, newCode, readCode } from './net.js'
import qrcode from './lib/qrcode.js'

const SAVE = 'decker.game.3'
const TALK = SAVE + '.eight' // what both phones must have: change it when a friend with an older copy couldn't play along
const $ = (q, el = document) => el.querySelector(q)
const app = $('#app')
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`)
const img = (id, cls = '', alt = '') => `<img src="img/${id}.webp" class="${cls}" alt="${esc(alt)}" draggable="false">`
const store = {
  get() { try { return JSON.parse(localStorage.getItem(SAVE)) } catch { return null } },
  set(v) { try { v ? localStorage.setItem(SAVE, JSON.stringify(v)) : localStorage.removeItem(SAVE) } catch { /* private browsing */ } },
}
let g = null
const fresh = () => ({ sel: [], help: [], clone: null, at: null, carry: [], mode: null, space: null, tile: null, min: false, sheet: null, roll: false, tip: '' })
let u = fresh()
let big = false
let T = null // the tutorial: { ch, n: step, marks: answers given when each step began, tip, hint: { t, say, do: answers still to give } }
/** Everyone you can choose: r is Oshin, r2 the other red one. They share their cards and home, so one of each colour. */
const PEOPLE = { ...DECKERS, ...Object.fromEntries(Object.keys(DECKERS).map((d) => [d + '2', ALTERNATES[d]])) }
const hue = (l) => l.map((k) => k[0])
const choose = (l, k) => (l.includes(k) ? l.filter((x) => x !== k) : [...l.filter((x) => x[0] !== k[0]), k])
/** The setup for these people. */
const crew = (l) => { const alt = l.filter((k) => k[1]).map((k) => k[0]); return { deckers: [...'rbgy'].filter((d) => hue(l).includes(d)), ...(alt.length ? { alt } : {}) } }
const free = (l) => Object.keys(PEOPLE).filter((k) => !hue(l).includes(k[0]))
const OTHERS = 'The last four play with the same cards as the one of their colour, so you can have one of each colour.'
let pick = { team: ['r'], smc: 'alpha', random: false, copper: '404', silver: 'neural', gold: 'hackman' }

// ------------------------------------------------------------------ doing things
function send(x) {
  const before = g.roll
  const live = T && step().live
  if (N && !may()) return
  if (N && !N.host && !N.line.on) { say('Your friend’s phone is away. Trying to reach it…'); return draw() }
  if (T && !live && !right(step().do, x)) return nudge()
  const no = g.answer(x)
  if (no) { u.tip = no; return draw() }
  if (N) N.by += N.host ? 'h' : 'g'
  if (!T) save()
  if (N?.host) cast()
  else if (N) N.line.send({ t: 'ans', n: g.answers.length - 1, x })
  u = fresh()
  if (live) follow(x)
  else if (T) go(T.n + 1)
  u.roll = !!g.roll && g.roll !== before && g.phase === 'command'
  draw()
}
function undo() {
  if (T && !(T.ch.setup && g.answers.length)) return back()
  if (N) { if (!canUndo()) return; if (!N.host) return N.line.send({ t: 'undo', n: g.answers.length }) }
  const a = [...g.answers]
  while (a.length && a[a.length - 1] === 'ok') a.pop()
  if (!a.length) return
  a.pop()
  g = new Game(g.setup, a)
  g.hot = []
  u = fresh()
  if (T) go(T.ch.steps.findIndex((s) => s.live))
  else save()
  if (N) cast(true)
  draw()
}
const save = () => (N ? keepNet() : store.set({ setup: g.setup, answers: g.answers }))
function start(setup, answers = []) { g = new Game(setup, answers); u = fresh(); store.set({ setup, answers }); draw() }

// ------------------------------------------------------------------ with a friend online
// One phone is the host: its game is the real one. The friend's phone plays the same answers, sends its own ({ t: 'ans', n: how many came before, x }),
// and is put right by the host's { t: 'state', setup, answers, by, guest, force }. `by` has one letter for each answer: who gave it (h or g).
const NET = 'decker.net.1'
let N = null // { code, host, guest: the friend's Deckers, by, line, seen: pop-ups the other one closed before you read them, room: what the friend is told before the start, mine: what the friend picks }
let toast = { t: '', off: 0 }
const tabs = new URLSearchParams(location.search).get('net') === 'local' // tests: two players in one browser, so each tab has its own save
const netStore = {
  get() { try { return JSON.parse((tabs ? sessionStorage : localStorage).getItem(NET)) } catch { return null } },
  set(v) { try { const b = tabs ? sessionStorage : localStorage; v ? b.setItem(NET, JSON.stringify(v)) : b.removeItem(NET) } catch { /* private browsing */ } },
}
/** Was this tab in the middle of it? Then it opens there again: an iPhone throws pages away while you send the link. */
const live = (v) => { try { if (v === undefined) return sessionStorage.getItem('decker.live') === '1'; v ? sessionStorage.setItem('decker.live', '1') : sessionStorage.removeItem('decker.live') } catch { return false } }
const keepNet = () => netStore.set({ code: N.code, host: N.host, guest: N.guest, by: N.by, room: N.room, ...(g ? { setup: g.setup, answers: g.answers } : {}) })
function say(t) { clearTimeout(toast.off); toast = { t, off: setTimeout(() => { toast.t = ''; $('.toast')?.remove() }, 4500) } }
const isMine = (d) => !N || N.guest.includes(d) !== N.host
/** May this player answer now? What is about the whole table (setting up, who goes next, pop-ups) is for whoever taps first. */
function may(host = N?.host) {
  if (!N) return true
  const own = (d) => N.guest.includes(d) !== host
  const a = g.ask
  return ['ok', 'who', 'upcards'].includes(a.t) && !(a.t === 'upcards' && a.from[0] !== 'all') || g.phase !== 'command' || own(g.active) || (a.t === 'int' && a.from.some((c) => own(g.holder(c))))
}
/** You can take back your own last choice, not your friend's. */
function canUndo() {
  let n = g.answers.length
  while (n && g.answers[n - 1] === 'ok') n--
  return n > 0 && N.by[n - 1] === (N.host ? 'h' : 'g')
}
const cast = (force) => N.line.send({ t: 'state', setup: g.setup, answers: g.answers, by: N.by, guest: N.guest, force })
/** The Decker whose hand you see. */
const viewed = () => (!N || isMine(g.active) ? g.active : g.team.find(isMine))
function connect(v) {
  N = { by: '', guest: [], seen: [], mine: [], ...v }
  live(true)
  N.line = line({
    code: N.code, host: N.host,
    heard: (m) => (N.host ? fromFriend(m) : fromHost(m)),
    changed(on) {
      if (on && !N.host) N.line.send({ t: 'hello', v: TALK })
      if (!on && g && !g.over) say('Your friend’s phone went away. It comes back by itself when they open the game.')
      show()
    },
  })
}
const show = () => (g ? draw() : N ? friendPage() : home())
function leave() { N?.line.close(); N = null; live(false); dropLink() }
const dropLink = () => { const l = new URL(location.href); if (l.searchParams.has('join')) { l.searchParams.delete('join'); history.replaceState(null, '', l) } }
/** Host: the friend's phone says something. */
function fromFriend(m) {
  if (m.t === 'hello') {
    if (m.v !== TALK) return N.line.send({ t: 'old' })
    return g ? cast(true) : N.line.send({ t: 'room', ...N.room })
  }
  if (m.t === 'join' && !g) {
    const l = Array.isArray(m.deckers) ? free(N.room.taken).filter((k, i, all) => m.deckers.includes(k) && !(k[1] && m.deckers.includes(k[0]))) : []
    if (!l.length) return N.line.send({ t: 'room', ...N.room })
    N.guest = hue(l)
    const { taken, ...rest } = N.room
    g = new Game({ ...rest, ...crew([...taken, ...l]), seed: Math.floor(Math.random() * 2 ** 31) })
    u = fresh(); keepNet(); cast(true); say('Your friend is here!')
    return draw()
  }
  if (!g) return
  if (m.t === 'undo') {
    let n = g.answers.length
    if (m.n !== n) return cast(true)
    while (n && g.answers[n - 1] === 'ok') n--
    if (!n || N.by[n - 1] !== 'g') return cast(true)
    N.by = N.by.slice(0, n - 1)
    g = new Game(g.setup, g.answers.slice(0, n - 1)); g.hot = []
    u = { ...fresh(), sheet: u.sheet }; N.seen = []
    keepNet(); cast(true); say('Your friend took back their last choice.')
    return draw()
  }
  if (m.t !== 'ans') return
  if (m.n !== g.answers.length || !may(false) || (g.ask.t === 'ok') !== (m.x === 'ok')) return cast(true)
  if (!take(m.x, 'g')) return cast(true)
  keepNet(); cast(); draw()
}
/** The friend's answer, played here too. Keeps what you were reading. */
function take(x, by) {
  const roll = g.roll; const a = g.ask
  try { if (g.answer(x)) return false } catch { g = new Game(g.setup, g.answers.slice(0, N.by.length)); return false }
  N.by += by
  if (a.t === 'ok') N.seen.push(a)
  u = { ...fresh(), sheet: u.sheet, roll: !!g.roll && g.roll !== roll && g.phase === 'command' }
  return true
}
/** Friend: the host's phone says something. */
function fromHost(m) {
  if (m.t === 'bye') { const c = N.code; leave(); g = null; home(); return notice(`This game was opened on another screen. To play here, open the invite link again (code ${c}).`) }
  if (m.t === 'old') { N.room = { old: true }; return show() }
  if (m.t === 'room') { N.room = { ...m, taken: m.taken ?? [] }; N.mine = N.mine.filter((d) => !hue(N.room.taken).includes(d[0])); return g ? undefined : friendPage() }
  if (m.t !== 'state') return
  const same = g && JSON.stringify(g.setup) === JSON.stringify(m.setup)
  const key = JSON.stringify
  let k = 0
  if (same) while (k < g.answers.length && k < m.answers.length && key(g.answers[k]) === key(m.answers[k])) k++
  if (same && k === m.answers.length && (k === g.answers.length || !m.force)) return // what this phone has already, or had a moment ago
  N.guest = m.guest
  if (same && k === g.answers.length) { for (; k < m.answers.length; k++) if (!take(m.answers[k], m.by[k])) break }
  if (!same || k !== m.answers.length || g.answers.length !== k) {
    try { g = new Game(m.setup, m.answers) } catch { N.room = { old: true }; g = null; return friendPage() }
    if (same) say('The table changed back.')
    g.hot = []; u = { ...fresh(), sheet: same ? u.sheet : null }; N.seen = []
  }
  N.by = m.by
  keepNet()
  draw()
}
function resumeNet() {
  const s = netStore.get()
  if (!s) return home()
  try { g = s.setup ? new Game(s.setup, s.answers) : null } catch { g = null; if (s.host) { netStore.set(null); live(false); return home() } }
  u = fresh()
  connect({ code: s.code, host: s.host, guest: s.guest, by: s.by, room: s.host ? s.room : null })
  show()
}
function joinAt(code) {
  const s = netStore.get()
  if (s?.code === code) return resumeNet() // back in a game you were in
  g = null
  connect({ code, host: false })
  history.replaceState(null, '', inviteLink(code)) // so that reloading the page joins again
  show()
}
function notice(t) { say(t); $('.toast')?.remove(); app.insertAdjacentHTML('beforeend', toasted()) }
const toasted = () => (toast.t ? `<div class="toast" role="status">${esc(toast.t)}</div>` : '')
/** A QR code to point a camera at, and the link to send. */
function invite() {
  const link = inviteLink(N.code)
  const q = qrcode(0, 'M'); q.addData(link); q.make()
  const n = q.getModuleCount()
  let d = ''
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x + 4} ${y + 4}h1v1h-1z`
  return `<div class="invite"><p><b>Next to you?</b> They point their camera at this.</p><svg viewBox="0 0 ${n + 8} ${n + 8}" role="img" aria-label="QR code to join" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${d}"/></svg><p><b>Somewhere else?</b> Send them the link.</p><div class="row">${navigator.share ? '<button class="go" data-link="share">Send the link</button>' : ''}<button class="${navigator.share ? '' : 'go'}" data-link="copy">Copy the link</button></div><small class="url">${esc(link)}</small></div>`
}
const faces = (l, on, data) => `<div class="pick">${l.map((k) => `<button class="who ${on.includes(k) ? 'on' : ''}" ${data}="${k}" aria-pressed="${on.includes(k)}">${img(`who-${k}`)}<span><b>${PEOPLE[k].name}</b><br>${PEOPLE[k].about}</span></button>`).join('')}</div>`
/** Before the game: choosing and joining, the host waiting, or the friend choosing a Decker. */
let offering = false
function friendPage() {
  const page = (html) => { app.innerHTML = `<div class="home"><div class="in"><button class="back" data-do="home">‹ Home</button>${html}</div></div>${toasted()}` }
  if (!N) {
    const n = pick.team.length
    return page(`<h1>Play with a friend</h1>
<h2>Join their game</h2><small>Open the link they sent, or point your camera at their code. Or paste the link here.</small>
<div class="row"><input id="code" disabled placeholder="Invite link or code" autocapitalize="none" autocorrect="off" autocomplete="off" spellcheck="false" aria-label="Invite link or code"><button data-do="joincode">Join</button></div>
<h2>Or invite them: who are you?</h2><small>Tap your Decker. Your friend picks from the other colours on their own phone. ${OTHERS}</small>
${faces(Object.keys(PEOPLE), pick.team, 'data-team')}
${table4()}
<button class="go" data-do="host" ${n && n < 4 ? '' : 'disabled'}>Invite a friend</button>
<small>${n === 4 ? 'Leave at least one Decker for your friend.' : 'You work together against the machine.'}</small>`, setTimeout(() => { const i = $('#code'); if (i) i.disabled = false }, 500)) // not at once: the tap that opened this page would bring up the keyboard
  }
  if (N.host) return page(`<h1>Invite a friend</h1>${invite()}<p class="wait">${N.line?.on ? 'Your friend is here, choosing a Decker…' : 'Waiting for your friend…'}</p>
<small>There is no hurry. This invite stays good: you can go to Messages to send it, and your friend can open it later. You only meet when both of you have the game open on screen.</small><button data-do="cancelnet">Cancel the invite</button>`)
  const r = N.room
  if (r?.old) return page('<h1>Not the same version</h1><p>One of you has an older copy of the game. Both of you: reload the page, then open the invite link again.</p><button class="go" data-do="reload">Reload</button>')
  if (!r || !N.line?.on) return page(`<h1>Joining your friend</h1><p class="wait">Looking for your friend’s game…</p><small>Keep this open. You get in as soon as your friend has the game on their screen, however long that takes.</small>`)
  const o = (k) => (r[k] === 'random' ? 'a random card' : OBJECTIVES[r[k]]?.name ?? 'the usual card')
  page(`<h1>Who are you?</h1><p>Your friend plays ${r.taken.map((d) => PEOPLE[d]?.short).join(' and ')}. Tap your Decker.</p>${faces(free(r.taken), N.mine, 'data-mine')}
<button class="go" data-do="join" ${N.mine.length ? '' : 'disabled'}>Join the game</button><small>Against ${esc(SMCS[r.smc ?? 'alpha']?.name ?? 'a machine')}. The objectives: ${esc(['copper', 'silver', 'gold'].map(o).join(', '))}.</small>`)
}

// ------------------------------------------------------------------ the tutorial (its words are in learn.js)
const LEARN = 'decker.learn.1'
const learnt = () => { try { return { done: [], ...JSON.parse(localStorage.getItem(LEARN)) } } catch { return { done: [] } } }
const note = (v) => { try { localStorage.setItem(LEARN, JSON.stringify({ ...learnt(), ...v })) } catch { /* private browsing */ } }
const step = () => T.ch.steps[T.n]
function go(n) {
  T.n = n
  T.tip = ''
  T.hint = null
  T.marks[n] = g.answers.length
  const end = step().end
  note({ at: end ? null : { id: T.ch.id, n, marks: T.marks, answers: g.answers, setup: T.ch.setup && g.setup }, ...(end ? { done: [...new Set([...learnt().done, T.ch.id])] } : {}) })
}
/** Playing freely: on with the hint if that was what it said, and on with the lesson when the cycle is over. */
function follow(x) {
  const h = T.hint && right(T.hint.do[0], x) && T.hint.do.length > 1 ? { ...T.hint, do: T.hint.do.slice(1) } : null
  go(g.over || g.ask.t === 'upcards' ? T.n + 1 : T.n)
  T.hint = h
}
const again = (ch) => (ch.setup && learnt().done.includes(ch.id) ? { ...ch.setup, seed: Math.floor(Math.random() * 2 ** 31) } : undefined) // other cards the next time
function lesson(id, at) {
  const ch = CHAPTERS.find((c) => c.id === id)
  big = false
  T = { ch, n: 0, marks: [0], tip: '' }
  try { g = table(ch, at?.answers, at?.setup ?? again(ch)); if (at) Object.assign(T, { n: at.n, marks: at.marks }); if (!step()) throw 0 } catch { T = { ch, n: 0, marks: [0], tip: '' }; g = table(ch) }
  u = fresh()
  go(T.n)
  draw()
}
function back() {
  if (!T.n) return
  const n = T.n - 1
  g = table(T.ch, g.answers.slice(0, T.marks[n]), T.ch.setup && g.setup)
  u = fresh()
  go(n)
  draw()
}
function nudge() { T.tip = 'Not that one yet: follow the yellow ring.'; u.mode = null; draw() }
/** What to ring: in a step to do, the next thing to tap. */
function rings() {
  const st = step()
  const x = st.live ? T.hint?.do[0] : st.do
  if (!x) return st.at ?? []
  const a = g.ask
  const space = (id) => `[data-s=${id}]`
  if (x === 'done' || x === 'ok') return [`[data-do=${x}]`]
  if (a.t === 'move') { const c = x.carry.find((k) => $(`[data-carry="${k}"][data-on=""]`) && u.carry.filter((y) => y === k).length < x.carry.filter((y) => y === k).length); return [c ? `[data-carry="${c}"][data-on=""]` : space(x.to)] }
  if (a.t === 'piece') return [$(`[data-piece="${x}"]`) ? `[data-piece="${x}"]` : space(x.split(':')[0])]
  if (a.t === 'space') return [space(x)]
  if (a.t !== 'main') return a.from?.includes(x) ? [`[data-pick="${x}"]`] : []
  if (u.mode === 'drop') return [`[data-c="${x.drop}"]`]
  if (x.a === 'end') return u.mode === 'keep' ? [x.keep ? `[data-c="${x.keep}"]` : '.hand .card'] : u.sel.length ? u.sel.map((c) => `[data-c="${c}"]`) : ['[data-do=end]']
  const wrong = [...x.c.filter((c) => !u.sel.includes(c)), ...u.sel.filter((c) => !x.c.includes(c))]
  if (wrong.length) return wrong.map((c) => `[data-c="${c}"]`)
  const lend = [...(x.help ?? []).filter(([c]) => !u.help.some((h) => h[0] === c)), ...u.help.filter(([c]) => !x.help?.some((h) => h[0] === c))]
  if (lend.length) return lend.map(([c]) => `[data-help="${c}"]`)
  if (u.at && u.at !== x.at) return ['[data-do=unghost]']
  if (x.at && !u.at) return [u.mode === 'ghost' ? space(x.at) : '[data-do=ghost]']
  if (x.a === 'upgrade') return [`[data-up="${x.up}"]`]
  return [`[data-act="${actions().findIndex((y) => y.x.a === x.a && y.x.col === x.col)}"]`]
}
function ring() {
  $('.rings')?.remove()
  if (!T || u.sheet) return
  const st = step()
  let l = rings().flatMap((q) => [...app.querySelectorAll(q)]).map((e) => e.getBoundingClientRect()).filter((b) => b.width).map((b) => [b.left, b.top, b.right, b.bottom])
  if (st.one && l.length) l = [[0, 1].map((k) => Math.min(...l.map((b) => b[k]))).concat([2, 3].map((k) => Math.max(...l.map((b) => b[k]))))]
  app.insertAdjacentHTML('beforeend', `<div class="rings">${l.map(([x, y, X, Y]) => { const a = Math.max(2, x - 3); const b = y - 3; return `<i style="left:${a}px;top:${b}px;width:${Math.min(innerWidth - 2, X + 3) - a}px;height:${Y + 3 - b}px"></i>` }).join('')}</div>`)
}
function guide() {
  if (!T || (g.ask.t === 'ok' && step().do && !u.min)) return ''
  const st = step()
  if (st.live) {
    if (g.ask.t === 'ok') return ''
    const h = T.hint
    return `<div class="guide live" aria-live="polite">${h ? `<h3>${esc(h.t)}</h3><p>${esc(h.say)}</p>` : `<p>${esc(coach(g))}</p>`}<div class="row">${h ? '<button data-do="nohint">Hide hint</button>' : '<button class="go" data-do="hint">Hint</button>'}</div></div>`
  }
  const bad = st.say2 && g.card?.side !== 'win'
  const next = CHAPTERS[CHAPTERS.indexOf(T.ch) + 1]
  const buttons = T.ch.setup && st.end ? `${g.over ? '' : '<button class="go" data-do="keep">Go on playing</button>'}<button data-learn="${T.ch.id}">Another try</button><button data-do="home">Home</button>` : st.end ? `${next ? `<button class="go" data-learn="${next.id}">Next: ${esc(next.name)}</button>` : '<button class="go" data-do="home">Choose your first game</button>'}${next ? '<button data-do="home">Home</button>' : ''}` : st.do ? '' : '<button class="go" data-do="next">Next</button>'
  return `<div class="guide" aria-live="polite">${st.pic ? `<div class="pic" data-read="${st.pic}" role="button" aria-label="Look at the card">${img(st.pic)}</div>` : ''}<small>${T.n + 1} of ${T.ch.steps.length}</small><h3>${esc(bad ? st.t2 : st.t)}</h3><p>${esc(g.over ? `The network wins: ${g.over.why} Keep the black pieces from piling up, and try again.` : bad ? st.say2 : st.say)}${T.ch.setup && st.end && !g.over && store.get() ? ' Going on takes the place of your saved game.' : ''}</p>${T.tip ? `<p class="no">${esc(T.tip)}</p>` : ''}${buttons ? `<div class="row">${buttons}${T.n && !(T.ch.setup && st.end) ? '<button data-do="undo">Back</button>' : ''}</div>` : ''}</div>`
}

// ------------------------------------------------------------------ what the chosen cards can do
function actions() {
  const c = u.sel
  const at = u.at ?? undefined
  const here = at ?? g.who[g.active].at
  const out = []
  const help = u.help.length ? u.help : undefined
  const add = (y, pic, label, sq) => { const x = y.a === 'execute' ? y : { ...y, help }; if (!g.cannot(x)) out.push({ x, pic, label, sq }) }
  const sym = g.commands({ c, help })
  add({ a: 'move', c, at }, 'prog-b', `Move ${most(sym, 'b')}`)
  add({ a: 'shift', c, at }, 'prog-g', `Shift ${most(sym, 'g')}`)
  add({ a: 'infect', c, at }, 'prog-r', `Infect ${odds(here, most(sym, 'r'))}%`)
  add({ a: 'tile', c, at }, 'av-b2', 'Move server', true)
  for (const k of COLORS) add({ a: 'upload', c, at, col: k }, `prog-${k}`, 'Upload')
  for (const k of COLORS) add({ a: 'install', c, at, col: k }, `inst-${k}`, 'Install', true)
  for (const k of COLORS) add({ a: 'modify', c, at, col: k }, `prog-${k}`, 'Modify')
  if (c.length === 2) { const k = c.find((i) => CARDS[i].copy); if (k) { const o = c.find((i) => i !== k); add({ a: 'execute', c: [k, o], at }, o, 'Copy', true) } }
  else add({ a: 'execute', c, at }, c[0], CARDS[c[0]]?.reveal ? 'Reveal' : 'Execute', true)
  return out
}
function odds(id, paid) {
  const s = g.s[id]
  const near = g.adj[id].map((a) => g.s[a])
  const a = paid + s.p.r + (s.i === 'r' ? 4 : 0) + near.filter((n) => n.i === 'r').length + (g.is('r', 'Oshin') && (g.who.r.at === id || (g.active === 'r' && u.at === id)) ? 1 : 0)
  const b = sparks(s) + (s.gd ? 4 : 0) + near.filter((n) => n.gd).length
  let n = 0
  for (let x = 1; x <= 6; x++) for (let y = 1; y <= 6; y++) if (x + a > y + b) n++
  return Math.round((n / 36) * 100)
}

// ------------------------------------------------------------------ drawing
const piece = (k, n = 1, cls = '') => `<span class="pc ${cls}">${img(k)}${n > 1 ? `<i>${n}</i>` : ''}</span>`
function pieces(id) {
  const s = g.s[id]
  return [
    ...g.team.flatMap((d) => [...(g.who[d].at === id ? [piece(`av-${g.face(d)}`, 1, 'av')] : []), ...(g.who[d].other === id ? [piece(`av-${g.face(d, true)}`, 1, 'av rest')] : [])]),
    u.at === id || (g.ghost === id) ? piece(`av-${g.face(g.active)}`, 1, 'av ghost') : '',
    s.gd ? piece(`guard-${s.gd}`, 1, `sq ${s.hack ? 'hack' : ''}`) : '',
    s.i ? piece(`inst-${s.i}`, 1, 'sq') : '',
    g.palace?.at === id ? piece(`inst-${g.palace.stack.at(-1)}`, g.palace.stack.length, 'sq palace') : '',
    g.trojan?.at === id ? trojan() : '',
    s.b ? piece('spark-b', s.b) : '', s.w ? piece('spark-w', s.w) : '',
    ...COLORS.filter((c) => s.p[c]).map((c) => piece(`prog-${c}`, s.p[c])),
  ].join('')
}
/** The Trojan Horse: a Spark with the Programs still to deliver under it. */
const trojan = () => `<span class="pc tj">${img('spark-b')}<em>${g.trojan.stack.map((c) => img(`prog-${c}`)).join('')}</em></span>`
const crowd = (id) => { const s = g.s[id]; return g.team.flatMap((d) => g.spots(d)).filter((i) => i === id).length * 1.5 + (s.gd ? 1 : 0) + (s.i ? 1 : 0) + (g.palace?.at === id ? 1 : 0) + (g.trojan?.at === id ? 1 : 0) + (s.b ? 1 : 0) + (s.w ? 1 : 0) + COLORS.filter((c) => s.p[c]).length > 4.5 }
/** The spaces that can be tapped for what is asked now. */
function targets() {
  const a = g.ask
  if (!may()) return []
  if (u.mode === 'ghost') return g.ghosts()
  if (a.t === 'space') return a.from
  if (a.t === 'piece') return [...new Set(a.from.map((p) => p.split(':')[0]))]
  if (a.t === 'move') return g.all().filter((to) => !g.check({ to, carry: u.carry }))
  return []
}
function board() {
  const spots = g.ask.t === 'tile' && may() ? g.ask.from.map((k) => { const [c, h] = k.split(',').map(Number); const [x, y] = TILES[g.ask.tile][6]; return { k, c: c + x, h: h + y } }) : []
  const there = spots.length && u.tile ? u.tile.split(',').map(Number) : null
  const all = [...Object.values(g.sp), ...spots, ...(there ? Object.values(TILES[g.ask.tile]).map(([x, y]) => ({ c: there[0] + x, h: there[1] + y })) : [])]
  const c0 = Math.min(...all.map((s) => s.c)); const c1 = Math.max(...all.map((s) => s.c))
  const h0 = Math.min(...all.map((s) => s.h)); const h1 = Math.max(...all.map((s) => s.h))
  const cols = (c1 - c0) * 0.75 + 1; const rows = (h1 - h0 + 2) * 0.433
  const el = $('.net')
  const fit = Math.min((el.clientWidth - 6) / cols, (el.clientHeight - 6) / rows)
  const w = big ? Math.max(fit * 1.9, 92) : fit
  const can = new Set(targets())
  const src = g.ask.src ?? (g.ask.t === 'move' ? g.ask.at : u.space)
  const left = (c) => (c - c0) * 0.75 * w; const top = (h) => (h - h0) * 0.433 * w
  const keep = [el.scrollLeft, el.scrollTop]
  el.classList.toggle('fit', !big)
  el.innerHTML = `<div class="map ${spots.length ? 'moving' : ''}" style="--w:${w}px;width:${cols * w}px;height:${rows * w}px">${Object.keys(TILES).map((t) => `<img class="tile ${spots.length && t === g.ask.tile ? 'off' : ''}" src="img/tile-${t}.webp" alt="" style="left:${left(g.net[t][0])}px;top:${top(g.net[t][1])}px;width:${w * 2.5}px">`).join('')}${g.all().map((id) => `<div class="sp ${spots.length && id[0] === g.ask.tile ? 'off' : ''} ${can.has(id) ? 'can' : ''} ${src === id ? 'src' : ''} ${g.hot.includes(id) ? 'hot' : ''} ${crowd(id) ? 'full' : ''}" data-s="${id}" role="button" aria-label="${NAME[id[0]]} ${id[1]}" style="left:${left(g.sp[id].c)}px;top:${top(g.sp[id].h)}px;width:${w}px;height:${w * 0.866}px">${pieces(id)}</div>`).join('')}${there ? `<img class="tile new" src="img/tile-${g.ask.tile}.webp" alt="" style="left:${left(there[0])}px;top:${top(there[1])}px;width:${w * 2.5}px">` : ''}${spots.map((s) => `<div class="spot ${s.k === u.tile ? 'on' : ''}" data-tile="${s.k}" role="button" aria-label="Put the server here" style="left:${left(s.c)}px;top:${top(s.h)}px;width:${w}px;height:${w * 0.866}px"></div>`).join('')}</div>`
  if (big) {
    if (el.dataset.big) [el.scrollLeft, el.scrollTop] = keep
    else { const p = g.sp[g.who[g.active].at]; el.scrollLeft = left(p.c) - el.clientWidth / 2 + w / 2; el.scrollTop = top(p.h) - el.clientHeight / 2 + w / 2 }
  }
  el.dataset.big = big ? '1' : ''
}
const tok = (kind, on, data) => {
  if (kind === 'tj') return `<button class="tok tj" ${data} aria-label="the Trojan Horse">${trojan()}</button>`
  const id = kind === 'sb' ? 'spark-b' : kind === 'sw' ? 'spark-w' : `prog-${kind}`; return `<button class="tok ${on ? 'on' : ''}" ${data} aria-label="${NAME[kind] ?? (kind === 'sb' ? 'black Spark' : 'white Spark')}">${img(id)}</button>` }
function asking() {
  const a = g.ask
  const done = (t = 'Done') => `<button class="go" data-do="done">${t}</button>`
  if (a.t === 'move') {
    const s = g.s[a.at]
    const here = [...COLORS.flatMap((c) => Array(s.p[c]).fill(c)), ...(g.is(g.active, 'Hettie') ? [...Array(s.b).fill('sb'), ...Array(s.w).fill('sw')] : [])]
    const left = [...u.carry]
    return `<div class="tray flat"><h3>${a.title}: ${a.mp} left</h3><p>${here.length ? 'Tap pieces to carry, then tap a glowing space.' : 'Tap a glowing space.'} Blue to blue is free.${g.card && PLAY[g.card.key].note ? ` <b>${esc(PLAY[g.card.key].note(g, a))}</b>` : ''}</p><div class="row">${done()}${here.map((k) => { const i = left.indexOf(k); if (i >= 0) left.splice(i, 1); return tok(k, i >= 0, `data-carry="${k}" data-on="${i >= 0 ? 1 : ''}"`) }).join('')}</div></div>`
  }
  if (a.t === 'piece') {
    const only = a.from.every((p) => p.split(':')[0] === a.from[0]?.split(':')[0]) // all on one space: show them at once
    const mine = only ? a.from : u.space ? a.from.filter((p) => p.startsWith(`${u.space}:`)) : []
    return `<div class="tray flat"><h3>${esc(a.title)}</h3><p>${u.space && !only ? 'Which piece?' : esc(a.body)}</p><div class="row">${a.done ? done() : ''}${mine.map((p) => tok(p.split(':')[1], false, `data-piece="${p}"`)).join('')}</div></div>`
  }
  if (a.t === 'space') return `<div class="tray flat"><h3>${esc(a.title)}</h3><p>${esc(a.body)}</p>${a.done ? done(a.done === true ? 'Done' : a.done) : ''}${a.from.includes('card') ? `<div class="row first"><button data-pick="card" data-h="${g.card.img}" aria-label="Add it to ${esc(g.card.name)}">${img(g.card.img)}</button></div>` : ''}</div>`
  if (a.t === 'first') return `<div class="tray flat"><h3>${esc(a.title)}</h3><p>${esc(a.body)}</p><div class="row first">${a.from.map((k) => `<button data-pick="${k}" data-h="${k}" aria-label="${k === g.smc.img ? esc(g.smc.name) : esc(g.card.name)}">${img(k)}</button>`).join('')}</div></div>`
  if (a.t === 'color') return `<div class="tray flat"><h3>${esc(a.title)}</h3><p>${esc(a.body)}</p><div class="row">${a.from.map((c) => `<button class="tok ${a.programs ? '' : 'sq'}" data-pick="${c}" aria-label="${NAME[c]}">${img(`${a.programs ? 'prog' : 'inst'}-${c}`)}</button>`).join('')}</div></div>`
  if (a.t === 'who') return `<div class="tray flat"><h3>${esc(a.title)}</h3><p>${esc(a.body)}</p><div class="row">${a.from.map((d) => `<button class="face" data-pick="${d}">${img(`av-${g.face(d)}`)}${g.cast[d].short}</button>`).join('')}</div></div>`
  if (a.t === 'tile') return `<div class="tray flat"><h3>${esc(a.title)}</h3><p>${u.tile ? 'Here? Or tap another dot.' : esc(a.body)}</p><button class="go" data-do="puttile" ${u.tile ? '' : 'disabled'}>Put it here</button></div>`
  if (a.t === 'card') return `<div class="tray flat"><h3>${esc(a.title)}</h3><p>${esc(a.body)}</p>${done()}</div>`
  if (a.t === 'int') return `<div class="tray flat"><h3>${esc(a.title)}</h3><p>${esc(a.body)}</p><div class="row">${done('Leave it')}${a.from.map((c) => helper(c, `data-int="${c}"`, true)).join('')}</div></div>`
  if (a.t === 'deck') return `<div class="tray flat"><h3>${esc(a.title)}</h3><p>${esc(a.body)}</p><div class="row">${a.from.map((k) => `<button class="deck on-${k}" data-pick="${k}" aria-label="${k === 'top' ? 'On top of your deck' : 'At the bottom of your deck'}"><span>${img('back')}${img(a.card)}</span>${k === 'top' ? 'Top' : 'Bottom'}</button>`).join('')}<div class="card peek" data-h="${a.card}" role="button" aria-label="Read ${esc(CARDS[a.card].n)}">${img(a.card)}</div></div></div>`
  if (a.t === 'upcards') return `<div class="tray flat"><h3>${esc(a.title)}</h3><p>${esc(a.body)}</p><div class="row">${done(a.from[0] === 'all' ? 'Keep these' : 'Done')}${a.from[0] === 'all' ? '<button data-pick="all">Swap all 4</button>' : ''}</div></div>`
  if (a.t === 'ok') return N?.seen.length ? '' : news(a, 'ok')
  return ''
}
const news = (a, k) => (u.min ? '' : `<div class="tray" data-swipe="min"><button class="min" data-do="min" aria-label="Minimize">–</button><h3>${esc(a.title)}</h3><p>${esc(T && step().say ? step().say : a.body)}</p>${a.img ? img(a.img, `pic ${a.turn ? 'turn' : ''}`) : ''}${a.lines?.length ? `<ul>${a.lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}<button class="go" data-do="${k}">Continue</button></div>`)
/** It is the friend's turn: say so, and what they are choosing. */
const waiting = () => `<div class="bar"><span class="tip"><b>${g.cast[g.active].short} is playing</b> (your friend). ${g.ask.title ? `Choosing: ${esc(g.ask.title)}` : 'This is your own hand. Tap a card to read it.'}</span></div>`
/** An Interrupt card that can be tapped, with the face of whoever holds it. */
const helper = (c, data, can) => `<div class="card help ${can ? 'can' : ''}" ${data} data-h="${c}" role="button" tabindex="0" aria-label="${esc(`${CARDS[c].n}, ${g.cast[g.holder(c)].short}`)}">${img(c)}${img(`av-${g.face(g.holder(c))}`, 'who')}</div>`
function bar() {
  if (T && !step().do && !step().live) return '<div class="bar none"></div>'
  if (!g.over && !may()) return waiting()
  if (g.ask.t !== 'main') return asking() || '<div class="bar"></div>'
  const me = g.who[g.active]
  if (u.mode === 'keep' && g.keeps() > 1) return `<div class="tray flat"><h3>Keep up to ${g.keeps()} cards?</h3><p>Tap the cards to keep for your next turn. The rest are discarded.</p><div class="row"><button class="go" data-do="endnone">${u.sel.length ? `Keep ${u.sel.length}` : 'Keep none'}</button><button data-do="cancel">Back</button></div></div>`
  if (u.mode === 'keep') return `<div class="tray flat"><h3>Keep a card?</h3><p>Tap one card to keep for your next turn. The rest are discarded.</p><div class="row"><button class="go" data-do="endnone">Keep none</button><button data-do="cancel">Back</button></div></div>`
  if (u.mode === 'drop') return `<div class="tray flat"><h3>Give up which card?</h3><p>Taking ${esc(CARDS[u.up].n)}: one of the cards you played leaves your deck. Tap it in your hand.</p><button data-do="cancel">Back</button></div>`
  if (u.mode === 'clone') return `<div class="tray flat"><h3>Carbon Clone</h3><p>Which card counts twice? Tap it in your hand.</p><button data-do="cancel">Back</button></div>`
  if (u.mode === 'ghost') return `<div class="tray flat"><h3>Ghost where?</h3><p>Your next action happens there instead of on your own space.</p><button data-do="cancel">Back</button></div>`
  const acts = u.sel.length ? actions() : []
  const ghosts = g.ghosts().length
  const help = u.sel.length ? g.helpers(u.sel) : []
  return `<div class="bar">${!u.sel.length ? `<button class="${me.hand.length ? '' : 'go'}" data-do="end">End turn</button>` : ''}${acts.map((a, i) => `<button class="act" data-act="${i}">${img(a.pic, a.sq ? 'sq' : '')}${a.label}</button>`).join('')}${help.map((c) => helper(c, `data-help="${c}"`, u.help.some((h) => h[0] === c))).join('')}${u.at ? `<button class="act" data-do="unghost">${img(`av-${g.face(g.active)}`)}Ghost ✕</button>` : ghosts ? `<button class="act" data-do="ghost">${img(`av-${g.face(g.active)}`)}Ghost</button>` : ''}${!u.at && !g.cannot({ a: 'twin' }) ? `<button class="act" data-do="twin" aria-label="Use the other Twin">${img(`av-${g.face(g.active, true)}`)}Other Twin</button>` : ''}<span class="tip">${esc(u.tip || (u.sel.length ? (acts.length ? '' : payable().length ? 'Tap a glowing upgrade to take it.' : why()) : g.bonus ? `Your next action also has ${[...g.bonus].map((k) => NAME[k]).join(' and ')}.` : me.hand.length ? 'Tap cards to play them together. Hold a card to read it.' : 'No cards left.'))}</span></div>`
}
const payable = () => (u.sel.length ? g.area.filter((up) => !g.cannot({ a: 'upgrade', c: u.sel, up, drop: u.sel[0], help: u.help })) : [])
/** Nothing works: say why, for the colour most of these cards are. */
function why() {
  const k = CARDS[u.sel[0]].s[0]
  const x = { b: { a: 'move' }, g: { a: 'shift' }, r: { a: 'infect' }, y: { a: 'upload', col: 'y' }, p: { a: 'move' } }[k]
  return g.cannot({ ...x, c: u.sel, help: u.help, at: u.at ?? undefined }) ?? 'Add more cards.'
}
function cards() {
  const me = g.who[viewed()]
  const land = innerWidth > innerHeight
  const room = (land ? Math.max(280, innerWidth * 0.44) : innerWidth) - 16
  const cw = Math.min(land ? 110 : 96, room / 4.1, innerHeight * (land ? 0.28 : 0.17))
  const ov = me.hand.length > 1 ? Math.min(5, (room - cw * me.hand.length) / (me.hand.length - 1)) : 0
  const can = !may() ? [] : g.ask.t === 'card' ? g.ask.from : u.mode === 'keep' ? me.hand : ['drop', 'clone'].includes(u.mode) ? u.sel : []
  return `<div class="hand" style="--cw:${cw}px;--ov:${ov}px">${me.hand.map((c) => `<div class="card ${u.sel.includes(c) ? 'on' : ''} ${can.includes(c) ? 'can' : ''}" data-c="${c}" role="button" tabindex="0" aria-label="${esc(CARDS[c].n)}">${img(c)}</div>`).join('')}</div>`
}
function draw() {
  if (!g) return home()
  const goal = g.goal()
  const me = g.who[g.active]
  const can = !may() ? [] : g.ask.t === 'upcards' ? g.area : g.ask.t === 'main' && !u.mode ? payable() : []
  app.innerHTML = `<div class="table ${T ? `learn ${T.ch.up || step().up ? '' : 'noup'} ${step().live || step().do?.a === 'upgrade' || step().up || step().at?.some((q) => q.includes('up')) ? '' : 'idle'}` : ''}">
<div class="top"><button data-do="menu" aria-label="Menu">☰</button><button data-do="undo" aria-label="Undo" ${(T ? T.n : N ? canUndo() : g.answers.length) ? '' : 'disabled'}>↶</button><button data-do="zoom" aria-label="Zoom">${big ? '−' : '+'}</button>
<div class="state"><b>${N ? `<i class="dot ${N.line.on ? 'on' : ''}" role="img" aria-label="${N.line.on ? 'Your friend is here' : 'Your friend is away'}"></i>` : ''}${!g.card ? 'Setup' : N ? `${isMine(g.active) ? 'You' : 'Friend'}: ${g.cast[g.active].short} ${Math.min(3, me.turns + 1)}/3` : `${LEVELS[g.card.level][0].toUpperCase()}${LEVELS[g.card.level].slice(1)} · ${g.cast[g.active].short} ${Math.min(3, me.turns + 1)}/3`}</b><span class="goal ${goal.met ? 'met' : ''}">${goal.parts.map((p) => `${p[1] ? '✓' : '○'} ${esc(p[0])}`).join(' &nbsp;')}</span></div>
${g.card ? `<div class="mini" data-read="${g.card.side ? g.card.back : g.card.img}" ${g.card.side === 'lose' ? 'data-turn="1"' : ''} role="button" aria-label="Objective">${img(g.card.side ? g.card.back : g.card.img)}</div>` : ''}<div class="mini" data-read="who-${g.pic(g.active)}" role="button" aria-label="Your Decker">${img(`av-${g.face(g.active)}`)}</div></div>
<div class="net"></div>
<div class="up"><span class="lab">Upgrades</span>${g.area.map((c) => `<div class="card ${can.includes(c) ? 'can' : ''}" data-up="${c}" role="button" tabindex="0" aria-label="${esc(CARDS[c].n)}">${img(c)}</div>`).join('')}</div>
${guide()}${bar()}${cards()}</div>
${N?.seen.length ? news(N.seen[0], 'seen') : ''}${(N?.seen.length || g.ask.t === 'ok') && u.min ? `<button class="pill" data-do="min">${esc((N?.seen[0] ?? g.ask).title)} ▴</button>` : ''}${toasted()}
${u.roll ? roll() : ''}${g.over && !T && !u.min && !N?.seen.length ? over() : ''}${g.over && !T && u.min && !N?.seen.length ? '<button class="pill" data-do="min">Result ▴</button>' : ''}${sheet()}`
  board()
  g.hot = []
  ring()
}
function roll() {
  const r = g.roll
  const list = (l) => l.slice(1).map((x) => `+${x[1]} ${x[0]}`).join('<br>')
  return `<div class="roll ${r.won ? '' : 'lost'}" data-do="unroll" role="button"><h3>${r.won ? 'Infected! The space is clean.' : 'Not enough: you lose a red Program.'}</h3><div><span class="d r">${r.red}</span> <b class="t">= ${r.a}</b><br>${list(r.us)}</div><div><span class="d k">${r.black}</span> <b class="t">= ${r.b}</b><br>${list(r.them)}</div></div>`
}
const over = () => `<div class="tray over"><button class="min" data-do="min" aria-label="Minimize">–</button><h2>${g.over.won ? 'You win!' : 'The network wins'}</h2><p>${esc(g.over.why[0].toUpperCase() + g.over.why.slice(1))}</p><div class="row">${N && !N.host ? '<p>Your friend can start another game.</p>' : '<button class="go" data-do="again">Play again</button>'}${!N || canUndo() ? '<button data-do="undo">Undo</button>' : ''}<button data-do="home">Home</button></div></div>`
function sheet() {
  const s = u.sheet
  if (!s) return ''
  const foot = '<div class="foot"><button class="go" data-do="close">Close</button></div>'
  if (s.read) return `<div class="sheet" data-swipe="close"><div class="in">${img(s.read, `big ${s.turn ? 'turn' : ''}`)}${foot}</div></div>`
  if (s.space) { const k = g.s[s.space]; return `<div class="sheet" data-swipe="close"><div class="in"><h2>${NAME[s.space[0]]} ${s.space[1]}</h2><p>${g.open(s.space) ? 'Open space (at the edge)' : 'Closed space'}. Next to ${g.adj[s.space].map((a) => `${NAME[a[0]]} ${a[1]}`).join(', ')}.</p><p>${[...g.team.flatMap((d) => g.spots(d).filter((i) => i === s.space).map(() => (g.who[d].other ? 'one of the Techno Twins' : g.cast[d].name))), k.hack ? 'the HackMan' : k.gd ? `a ${k.gd === 'w' ? 'white' : 'black'} Guardian` : '', k.i ? `a ${NAME[k.i]} Installation` : '', g.palace?.at === s.space ? `the Hacker’s Palace, a stack of ${g.palace.stack.length} (it removes Sparks that come here)` : '', g.trojan?.at === s.space ? `the Trojan Horse (${g.trojan.stack.length ? `still to deliver: ${g.trojan.stack.map((c) => NAME[c]).join(', ')}` : `push it back to ${NAME[g.trojan.start[0]]} ${g.trojan.start[1]}`})` : '', k.b ? `${k.b} black Spark${k.b > 1 ? 's' : ''}` : '', k.w ? `${k.w} white Spark${k.w > 1 ? 's' : ''}` : '', ...COLORS.filter((c) => k.p[c]).map((c) => `${k.p[c]} ${NAME[c]} Program${k.p[c] > 1 ? 's' : ''}`)].filter(Boolean).join(', ') || 'Nothing here.'}</p>${foot}</div></div>` }
  if (s.how) return `<div class="sheet" data-swipe="close"><div class="in"><h2>How to play</h2><p><b>Win</b> by meeting the gold objective at the end of the last cycle (this game has ${g.cycles.length}). <b>Lose</b> by missing it${g.rules.strict ? ' or any other objective' : ''}, or when a Spark or Guardian is needed and none are left.</p><p><b>A cycle:</b> every Decker takes 3 turns. Then the machine attacks, and the objective is checked.</p><p><b>${esc(g.smc.name)}:</b> ${esc(g.rules.about)}</p><p><b>A turn:</b> ${esc(g.rules.turn[0].toUpperCase() + g.rules.turn.slice(1))} Then play as many cards as you like, for these actions on your own space:</p><dl>${HOWTO.map(([i, n, c, t]) => `<div>${img(i)}<dt>${n} <small>${c}</small></dt><dd>${t}</dd></div>`).join('')}</dl><p><b>Paying:</b> cards played together add up. Purple is any colour, and any 3 symbols make 1 purple.</p><p><b>Sparks:</b> 3 on a space become a Guardian, which wipes out your pieces there. One more makes it explode: a Spark on every space next to it.</p><p><b>Words on cards:</b> Execute is done instead of spending the symbols. Reveal is done once a turn and you keep the card. Interrupt is discarded in the middle of something.</p>${foot}</div></div>`
  if (s.log) return `<div class="sheet" data-swipe="close"><div class="in"><h2>What happened</h2><ol reversed>${[...g.log].reverse().map((l) => `<li>${esc(l)}</li>`).join('')}</ol>${foot}</div></div>`
  return `<div class="sheet" data-swipe="close"><div class="in"><h2>Menu</h2>${N ? `<p><b>${N.line.on ? 'Your friend is here.' : 'Your friend is away.'}</b> You play ${g.team.filter(isMine).map((d) => g.cast[d].short).join(' and ')}.</p>` : ''}<p>Left in the supply: ${g.sparkLeft()} Sparks, ${g.guardLeft()} Guardians. If either is needed and none are left, you lose.</p><button data-do="how">How to play</button><button data-do="log">What happened</button><button data-read="aid">Actions card</button><button data-read="seq">Order of play card</button><button data-read="${g.smc.img}">${esc(g.smc.name)}</button><button data-read="who-${g.pic(g.active)}">${esc(g.cast[g.active].name)}</button><button data-do="home">${T ? 'Leave the tutorial (your place is saved)' : 'Home (your game is saved)'}</button>${N?.host ? `<h2>Get your friend back in</h2>${invite()}` : ''}${foot}</div></div>`
}
/** One row of objective cards on Home, to tap the one you want. */
const objectives = (kind, level, title) => `<h2>${title}</h2><div class="objs"><button class="any ${pick[kind] === 'random' ? 'on' : ''}" data-${kind}="random" aria-pressed="${pick[kind] === 'random'}"><b>?</b>Random</button>${Object.entries(OBJECTIVES).filter(([, o]) => o.level === level).map(([k, o]) => `<button class="${pick[kind] === k ? 'on' : ''}" data-${kind}="${k}" aria-pressed="${pick[kind] === k}" aria-label="${esc(o.name)}">${img(o.img)}</button>`).join('')}</div>
<p>${pick[kind] === 'random' ? `One of the 12 ${kind} cards, drawn when you start.` : `<b>${esc(OBJECTIVES[pick[kind]].name)}.</b> ${esc(PLAY[pick[kind]].text(pick.team.length ? hue(pick.team) : ['r']))}`}</p>`
/** The machine, the network and the three objectives, on Home and for a game with a friend. */
const table4 = () => `<h2>Which machine?</h2><div class="objs smcs">${Object.entries(SMCS).map(([k, m]) => `<button class="${pick.smc === k ? 'on' : ''}" data-smc="${k}" aria-pressed="${pick.smc === k}" aria-label="${m.name}, ${m.stars} of 4 stars">${img(m.img)}</button>`).join('')}</div>
<p><b>${SMCS[pick.smc].name}.</b> ${esc(MACHINES[pick.smc].about)}</p>
${SMCS[pick.smc].count ? `<p>${SMCS[pick.smc].count.reduce((a, b) => a + b)} cycles: ${SMCS[pick.smc].count.flatMap((n, l) => Array(n).fill(LEVELS[l])).join(', ')}. You choose the first of each colour here; the extra ones are random.${pick.smc === 'sentinel' ? ' A random network is always one where its first Sparks leave some in the supply.' : ''}</p>` : ''}
<h2>The network</h2><div class="seg"><button class="${pick.random ? '' : 'on'}" data-net="">First game</button><button class="${pick.random ? 'on' : ''}" data-net="1">Random</button></div>
${objectives('copper', 0, 'The first objective: copper')}
${objectives('silver', 1, 'Then: silver')}
${objectives('gold', 2, 'The last: gold')}`
function home() {
  const s = store.get()
  const f = netStore.get()
  offering = false
  const l = learnt()
  const first = CHAPTERS.find((c) => !l.done.includes(c.id))
  app.innerHTML = `<div class="home"><div class="in">${img('logo', 'logo')}<h1>Deckers</h1>
${s ? '<button class="go" data-do="resume">Go on with your game</button>' : ''}
${f ? `<button class="go" data-do="friend">${f.setup ? 'Go on with your friend' : f.host ? 'Back to your invite' : 'Back to your friend’s game'}</button>` : ''}<button data-do="offer">Play with a friend online</button>
<h2>Learn to play</h2><small>Seven short lessons on a real table. New here? Start with the first.</small>
<div class="lessons">${CHAPTERS.map((c, i) => `<button class="${(l.at ? l.at.id === c.id : !s && c === first) ? 'on' : ''}" data-learn="${c.id}">${img(c.pic)}<span><b>${i + 1}. ${esc(c.name)}</b><br>${l.at?.id === c.id && l.at.n ? `Go on from step ${l.at.n + 1}` : esc(c.about)}</span>${l.done.includes(c.id) ? '<i aria-label="Done">✓</i>' : ''}</button>`).join('')}</div>
<h2>Who is hacking in?</h2><small>Tap 1 to 4 Deckers. You play them all on this phone. One or two is best to learn with. ${OTHERS}</small>
${faces(Object.keys(PEOPLE), pick.team, 'data-team')}
${table4()}
<button class="${s ? '' : 'go'}" data-do="start" ${pick.team.length ? '' : 'disabled'}>Start a new game</button>
<small>An unofficial fan table for Deckers by Richard Wilkins (Deep Print Games).</small></div></div>`
}

/** Home again with a new choice, where you had scrolled to. */
function rehome() { const y = $('.home').scrollTop; const rows = () => [...document.querySelectorAll('.objs')]; const x = rows().map((r) => r.scrollLeft); if (offering || N) friendPage(); else home(); $('.home').scrollTop = y; rows().forEach((r, i) => { r.scrollLeft = x[i] }) }

// ------------------------------------------------------------------ taps, holds and swipes
function tap(el) {
  const t = (k) => el.closest(`[data-${k}]`)
  let e
  if (t('link') || el.closest('input')) return // these need a real click: see below
  if ((e = t('do'))) return act(e.dataset.do)
  if ((e = t('learn'))) { const { at } = learnt(); return lesson(e.dataset.learn, at?.id === e.dataset.learn ? at : undefined) }
  if ((e = t('team'))) { const k = e.dataset.team; pick.team = choose(pick.team, k); return rehome() }
  if ((e = t('net'))) { pick.random = !!e.dataset.net; return rehome() }
  if ((e = t('smc'))) { // the usual three cards are for the first game: another machine draws its own
    if (pick.smc === 'alpha' && e.dataset.smc !== 'alpha') Object.assign(pick, { copper: 'random', silver: 'random', gold: 'random' })
    pick.smc = e.dataset.smc
    return rehome()
  }
  if ((e = t('copper'))) { pick.copper = e.dataset.copper; return rehome() }
  if ((e = t('silver'))) { pick.silver = e.dataset.silver; return rehome() }
  if ((e = t('gold'))) { pick.gold = e.dataset.gold; return rehome() }
  if ((e = t('mine'))) { const k = e.dataset.mine; N.mine = choose(N.mine, k); return rehome() }
  if (!g) return
  if ((e = t('read'))) { u.sheet = { read: e.dataset.read, turn: !!e.dataset.turn }; return draw() }
  if (T && !step().do && !step().live) { if ((e = t('s'))) { u.sheet = { space: e.dataset.s }; draw() } return } // reading: nothing to play yet
  if (N && !may()) { // the friend's turn: look, don't touch
    if ((e = t('s'))) u.sheet = { space: e.dataset.s }
    else if ((e = t('c') ?? t('up'))) u.sheet = { read: e.dataset.c ?? e.dataset.up }
    else return
    return draw()
  }
  if (T) T.tip = ''
  if ((e = t('pick'))) return send(e.dataset.pick)
  if ((e = t('piece'))) return send(e.dataset.piece)
  if ((e = t('carry'))) { const k = e.dataset.carry; if (e.dataset.on) u.carry.splice(u.carry.indexOf(k), 1); else u.carry.push(k); return draw() }
  if ((e = t('act'))) return send(clean(actions()[+e.dataset.act].x))
  if ((e = t('int'))) return send(e.dataset.int)
  if ((e = t('tile'))) { u.tile = e.dataset.tile; return draw() }
  u.tip = ''
  if ((e = t('help'))) {
    const c = e.dataset.help
    if (u.help.some((h) => h[0] === c)) u.help = u.help.filter((h) => h[0] !== c)
    else if (CARDS[c].int === 'add') u.help = [...u.help, [c]]
    else {
      const free = u.sel.filter((id) => !u.help.some((h) => h[1] === id))
      if (free.length === 1) u.help = [...u.help, [c, free[0]]]
      else if (free.length) { u.mode = 'clone'; u.clone = c }
    }
    return draw()
  }
  if ((e = t('c'))) {
    const c = e.dataset.c
    if (g.ask.t === 'card') return send(c)
    if (g.ask.t !== 'main') return
    if (u.mode === 'keep' && g.keeps() > 1) { if (u.sel.includes(c) || u.sel.length < g.keeps()) u.sel = u.sel.includes(c) ? u.sel.filter((x) => x !== c) : [...u.sel, c]; return draw() }
    if (u.mode === 'keep') return send({ a: 'end', keep: c })
    if (u.mode === 'drop') return u.sel.includes(c) ? send(clean({ a: 'upgrade', c: u.sel, up: u.up, drop: c, help: u.help.length ? u.help : undefined })) : undefined
    if (u.mode === 'clone') {
      if (!u.sel.includes(c)) return
      u.help = [...u.help.filter((h) => h[1] !== c), [u.clone, c]]
      u.mode = null
      return draw()
    }
    u.sel = u.sel.includes(c) ? u.sel.filter((x) => x !== c) : [...u.sel, c]
    u.help = u.sel.length ? u.help.filter((h) => h[0] !== c && (!h[1] || u.sel.includes(h[1]))) : []
    return draw()
  }
  if ((e = t('up'))) {
    const c = e.dataset.up
    if (g.ask.t === 'upcards' && g.ask.from.includes(c)) return send(c)
    if (g.ask.t === 'main' && !u.mode && payable().includes(c)) {
      if (u.sel.length === 1) return send(clean({ a: 'upgrade', c: u.sel, up: c, drop: u.sel[0], help: u.help.length ? u.help : undefined }))
      u.mode = 'drop'; u.up = c
      return draw()
    }
    u.sheet = { read: c }
    return draw()
  }
  if ((e = t('s'))) {
    const id = e.dataset.s
    if (g.ask.t === 'main' && !u.mode && g.who[g.active].other === id && !g.cannot({ a: 'twin' })) return act('twin')
    if (!targets().includes(id)) { u.sheet = { space: id }; return draw() }
    if (u.mode === 'ghost') { u.at = id; u.mode = null; return draw() }
    if (g.ask.t === 'move') return send({ to: id, carry: [...u.carry] })
    if (g.ask.t === 'piece') { const l = g.ask.from.filter((p) => p.startsWith(`${id}:`)); if (l.length === 1) return send(l[0]); u.space = id; return draw() }
    return send(id)
  }
}
const clean = (x) => JSON.parse(JSON.stringify(x))
function act(k) {
  if (T && k === 'end' && !step().live && step().do?.a !== 'end') return nudge()
  switch (k) {
    case 'start': return start({ ...crew(pick.team), smc: pick.smc, random: pick.random, copper: pick.copper, silver: pick.silver, gold: pick.gold, seed: Math.floor(Math.random() * 2 ** 31) })
    case 'resume': { const s = store.get(); try { return start(s.setup, s.answers) } catch { store.set(null); return home() } }
    case 'again': {
      const setup = { ...g.setup, seed: Math.floor(Math.random() * 2 ** 31) }
      if (!N) return start(setup)
      if (!N.host) return
      g = new Game(setup); u = fresh(); N.by = ''; N.seen = []
      keepNet(); cast(true); break
    }
    case 'offer': offering = true; friendPage(); $('.home').scrollTop = 0; return
    case 'host': {
      if (!pick.team.length || pick.team.length > 3) return
      offering = false
      connect({ code: newCode(), host: true, room: { taken: [...pick.team], smc: pick.smc, random: pick.random, copper: pick.copper, silver: pick.silver, gold: pick.gold } })
      keepNet(); friendPage(); $('.home').scrollTop = 0; return
    }
    case 'joincode': { const c = readCode($('#code').value); return c ? joinAt(c) : notice('That doesn’t look like an invite link.') }
    case 'join': if (N.mine.length) N.line.send({ t: 'join', deckers: N.mine }); return
    case 'friend': return resumeNet()
    case 'cancelnet': leave(); netStore.set(null); return home()
    case 'reload': return location.reload()
    case 'seen': N?.seen.shift(); break
    case 'next': u = fresh(); go(T.n + 1); break
    case 'hint': T.hint = advise(g); u = { ...fresh(), space: u.space, tip: '' }; break
    case 'nohint': T.hint = null; break
    case 'keep': { const { setup, answers } = g; T = null; return start(setup, answers) }
    case 'how': u.sheet = { how: true }; break
    case 'home': if (T) T = null; else if (N) { if (g?.over) netStore.set(null); leave() } else if (g?.over) store.set(null); g = null; u = fresh(); return home()
    case 'undo': return undo()
    case 'zoom': big = !big; break
    case 'menu': u.sheet = { menu: true }; break
    case 'log': u.sheet = { log: true }; break
    case 'close': u.sheet = null; break
    case 'min': u.min = !u.min; break
    case 'unroll': u.roll = false; break
    case 'ok': return send('ok')
    case 'done': return send('done')
    case 'end': if (g.who[g.active].turns >= 2 || !g.who[g.active].hand.length) return send({ a: 'end' }); u.mode = 'keep'; break
    case 'endnone': return send(u.sel.length ? { a: 'end', keep: u.sel } : { a: 'end' })
    case 'puttile': return u.tile ? send(u.tile) : undefined
    case 'twin': { const { sel, help } = u; send({ a: 'twin' }); if (g.ask.t === 'main' && may()) Object.assign(u, { sel, help }); break } // the cards you had picked stay picked
    case 'cancel': if (u.mode === 'keep') u.sel = []; u.mode = null; break
    case 'ghost': u.mode = 'ghost'; break
    case 'unghost': u.at = null
  }
  draw()
}
let down = null
let lifted = -1e9 // when a finger last went up: the click that may follow it does nothing
// Safari on iPhone sends no click for the spaces of the map, so a tap is a finger going up where it went down.
addEventListener('pointerdown', (e) => {
  if (!e.isPrimary || e.button) return
  const el = e.target
  clearTimeout(down?.timer)
  down = { x: e.clientX, y: e.clientY, el, held: false }
  const card = g && !u.sheet && el.closest?.('[data-c], [data-up], [data-h]')
  if (card) down.timer = setTimeout(() => { if (!down) return; down.held = true; u.sheet = { read: card.dataset.c ?? card.dataset.up ?? card.dataset.h }; draw() }, 450)
})
addEventListener('pointermove', (e) => { if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 12) clearTimeout(down.timer) })
addEventListener('pointercancel', () => { clearTimeout(down?.timer); down = null })
addEventListener('pointerup', (e) => {
  if (!down || !e.isPrimary) return
  const { x, y, el, held, timer } = down
  clearTimeout(timer)
  down = null
  lifted = e.timeStamp
  if (held) return
  const dx = e.clientX - x; const dy = e.clientY - y
  const s = el.closest?.('[data-swipe]')
  if (s && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) return act(s.dataset.swipe)
  if (Math.hypot(dx, dy) < 16 && !el.closest?.(':disabled')) tap(el)
})
addEventListener('click', (e) => { if (e.timeStamp - lifted > 700) tap(e.target) }) // a keyboard or VoiceOver
addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'code') act('joincode'); if (e.key === 'Escape' && u.sheet) act('close'); if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('[tabindex]')) { e.preventDefault(); tap(e.target) } })
addEventListener('click', async (e) => { // sharing and copying are only allowed in a real click
  const k = N && e.target.closest?.('[data-link]')?.dataset.link
  if (!k) return
  const url = inviteLink(N.code)
  if (k === 'share') return navigator.share({ title: 'Deckers', text: 'Play Deckers with me', url }).catch(() => {})
  try { await navigator.clipboard.writeText(url); notice('Copied. Paste it in a message to your friend.') } catch { notice('Hold the link under the buttons to copy it.') }
})
const wake = () => { if (document.visibilityState === 'visible') N?.line.wake() }
addEventListener('visibilitychange', wake); addEventListener('pageshow', wake); addEventListener('online', wake)
addEventListener('contextmenu', (e) => { if (!e.target.closest?.('input, .url')) e.preventDefault() })
let size = 0
addEventListener('resize', () => { clearTimeout(size); size = setTimeout(() => g && draw(), 80) })
window.decker = { get game() { return g }, get net() { return N }, may, send, start }
const code = readCode(location.search.includes('join=') ? location.search : '-')
if (code) joinAt(code)
else if (live() && netStore.get()) resumeNet()
else home()
