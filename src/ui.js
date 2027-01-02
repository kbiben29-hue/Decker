// The screen. Everything is drawn again from the game after each tap; the rules are in engine.js.
import { CARDS, COLORS, DECKERS, LEVELS, NAME, OBJECTIVES, TILES } from './data.js'
import { Game, most, sparks } from './engine.js'
import { PLAY } from './objectives.js'
import { advise, coach } from './hint.js'
import { CHAPTERS, HOWTO, right, table } from './learn.js'

const SAVE = 'decker.game.3'
const $ = (q, el = document) => el.querySelector(q)
const app = $('#app')
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`)
const img = (id, cls = '', alt = '') => `<img src="img/${id}.webp" class="${cls}" alt="${esc(alt)}" draggable="false">`
const store = {
  get() { try { return JSON.parse(localStorage.getItem(SAVE)) } catch { return null } },
  set(v) { try { v ? localStorage.setItem(SAVE, JSON.stringify(v)) : localStorage.removeItem(SAVE) } catch { /* private browsing */ } },
}
let g = null
const fresh = () => ({ sel: [], help: [], clone: null, at: null, carry: [], mode: null, space: null, min: false, sheet: null, roll: false, tip: '' })
let u = fresh()
let big = false
let T = null // the tutorial: { ch, n: step, marks: answers given when each step began, tip, hint: { t, say, do: answers still to give } }
let pick = { team: ['r'], random: false, copper: '404', silver: 'neural', gold: 'hackman' }

// ------------------------------------------------------------------ doing things
function send(x) {
  const before = g.roll
  const live = T && step().live
  if (T && !live && !right(step().do, x)) return nudge()
  const no = g.answer(x)
  if (no) { u.tip = no; return draw() }
  if (!T) store.set({ setup: g.setup, answers: g.answers })
  u = fresh()
  if (live) follow(x)
  else if (T) go(T.n + 1)
  u.roll = !!g.roll && g.roll !== before && g.phase === 'command'
  draw()
}
function undo() {
  if (T && !(T.ch.setup && g.answers.length)) return back()
  const a = [...g.answers]
  while (a.length && a[a.length - 1] === 'ok') a.pop()
  if (!a.length) return
  a.pop()
  g = new Game(g.setup, a)
  g.hot = []
  u = fresh()
  if (T) go(T.ch.steps.findIndex((s) => s.live))
  else store.set({ setup: g.setup, answers: g.answers })
  draw()
}
function start(setup, answers = []) { g = new Game(setup, answers); u = fresh(); store.set({ setup, answers }); draw() }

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
  const a = paid + s.p.r + (s.i === 'r' ? 4 : 0) + near.filter((n) => n.i === 'r').length + (g.who.r && (g.who.r.at === id || (g.active === 'r' && u.at === id)) ? 1 : 0)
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
    ...g.team.filter((d) => g.who[d].at === id).map((d) => piece(`av-${d}`, 1, 'av')),
    u.at === id || (g.ghost === id) ? piece(`av-${g.active}`, 1, 'av ghost') : '',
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
const crowd = (id) => { const s = g.s[id]; return g.team.filter((d) => g.who[d].at === id).length * 1.5 + (s.gd ? 1 : 0) + (s.i ? 1 : 0) + (g.palace?.at === id ? 1 : 0) + (g.trojan?.at === id ? 1 : 0) + (s.b ? 1 : 0) + (s.w ? 1 : 0) + COLORS.filter((c) => s.p[c]).length > 4.5 }
/** The spaces that can be tapped for what is asked now. */
function targets() {
  const a = g.ask
  if (u.mode === 'ghost') return g.ghosts()
  if (a.t === 'space') return a.from
  if (a.t === 'piece') return [...new Set(a.from.map((p) => p.split(':')[0]))]
  if (a.t === 'move') return g.all().filter((to) => !g.check({ to, carry: u.carry }))
  return []
}
function board() {
  const all = Object.values(g.sp)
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
  el.innerHTML = `<div class="map" style="--w:${w}px;width:${cols * w}px;height:${rows * w}px">${Object.keys(TILES).map((t) => `<img class="tile" src="img/tile-${t}.webp" alt="" style="left:${left(g.net[t][0])}px;top:${top(g.net[t][1])}px;width:${w * 2.5}px">`).join('')}${g.all().map((id) => `<div class="sp ${can.has(id) ? 'can' : ''} ${src === id ? 'src' : ''} ${g.hot.includes(id) ? 'hot' : ''} ${crowd(id) ? 'full' : ''}" data-s="${id}" role="button" aria-label="${NAME[id[0]]} ${id[1]}" style="left:${left(g.sp[id].c)}px;top:${top(g.sp[id].h)}px;width:${w}px;height:${w * 0.866}px">${pieces(id)}</div>`).join('')}</div>`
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
    const here = [...COLORS.flatMap((c) => Array(s.p[c]).fill(c)), ...(g.active === 'b' ? [...Array(s.b).fill('sb'), ...Array(s.w).fill('sw')] : [])]
    const left = [...u.carry]
    return `<div class="tray flat"><h3>${a.title}: ${a.mp} left</h3><p>${here.length ? 'Tap pieces to carry, then tap a glowing space.' : 'Tap a glowing space.'} Blue to blue is free.${g.card && PLAY[g.card.key].note ? ` <b>${esc(PLAY[g.card.key].note(g, a))}</b>` : ''}</p><div class="row">${done()}${here.map((k) => { const i = left.indexOf(k); if (i >= 0) left.splice(i, 1); return tok(k, i >= 0, `data-carry="${k}" data-on="${i >= 0 ? 1 : ''}"`) }).join('')}</div></div>`
  }
  if (a.t === 'piece') {
    const only = a.from.every((p) => p.split(':')[0] === a.from[0]?.split(':')[0]) // all on one space: show them at once
    const mine = only ? a.from : u.space ? a.from.filter((p) => p.startsWith(`${u.space}:`)) : []
    return `<div class="tray flat"><h3>${esc(a.title)}</h3><p>${u.space && !only ? 'Which piece?' : esc(a.body)}</p><div class="row">${a.done ? done() : ''}${mine.map((p) => tok(p.split(':')[1], false, `data-piece="${p}"`)).join('')}</div></div>`
  }
  if (a.t === 'space') return `<div class="tray flat"><h3>${esc(a.title)}</h3><p>${esc(a.body)}</p>${a.done ? done(a.done === true ? 'Done' : a.done) : ''}${a.from.includes('card') ? `<div class="row first"><button data-pick="card" data-h="${g.card.img}" aria-label="Add it to ${esc(g.card.name)}">${img(g.card.img)}</button></div>` : ''}</div>`
  if (a.t === 'first') return `<div class="tray flat"><h3>${esc(a.title)}</h3><p>${esc(a.body)}</p><div class="row first">${a.from.map((k) => `<button data-pick="${k}" data-h="${k}" aria-label="${k === 'smc' ? esc(g.smc.name) : esc(g.card.name)}">${img(k)}</button>`).join('')}</div></div>`
  if (a.t === 'color') return `<div class="tray flat"><h3>${esc(a.title)}</h3><p>${esc(a.body)}</p><div class="row">${a.from.map((c) => `<button class="tok ${a.programs ? '' : 'sq'}" data-pick="${c}" aria-label="${NAME[c]}">${img(`${a.programs ? 'prog' : 'inst'}-${c}`)}</button>`).join('')}</div></div>`
  if (a.t === 'who') return `<div class="tray flat"><h3>${esc(a.title)}</h3><p>${esc(a.body)}</p><div class="row">${a.from.map((d) => `<button class="face" data-pick="${d}">${img(`av-${d}`)}${DECKERS[d].short}</button>`).join('')}</div></div>`
  if (a.t === 'card') return `<div class="tray flat"><h3>${esc(a.title)}</h3><p>${esc(a.body)}</p>${done()}</div>`
  if (a.t === 'int') return `<div class="tray flat"><h3>${esc(a.title)}</h3><p>${esc(a.body)}</p><div class="row">${done('Leave it')}${a.from.map((c) => helper(c, `data-int="${c}"`, true)).join('')}</div></div>`
  if (a.t === 'deck') return `<div class="tray flat"><h3>${esc(a.title)}</h3><p>${esc(a.body)}</p><div class="row">${a.from.map((k) => `<button class="deck on-${k}" data-pick="${k}" aria-label="${k === 'top' ? 'On top of your deck' : 'At the bottom of your deck'}"><span>${img('back')}${img(a.card)}</span>${k === 'top' ? 'Top' : 'Bottom'}</button>`).join('')}<div class="card peek" data-h="${a.card}" role="button" aria-label="Read ${esc(CARDS[a.card].n)}">${img(a.card)}</div></div></div>`
  if (a.t === 'upcards') return `<div class="tray flat"><h3>${esc(a.title)}</h3><p>${esc(a.body)}</p><div class="row">${done(a.from[0] === 'all' ? 'Keep these' : 'Done')}${a.from[0] === 'all' ? '<button data-pick="all">Swap all 4</button>' : ''}</div></div>`
  if (a.t === 'ok') return u.min ? '' : `<div class="tray" data-swipe="min"><button class="min" data-do="min" aria-label="Minimize">–</button><h3>${esc(a.title)}</h3><p>${esc(T && step().say ? step().say : a.body)}</p>${a.img ? img(a.img, `pic ${a.turn ? 'turn' : ''}`) : ''}${a.lines?.length ? `<ul>${a.lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}<button class="go" data-do="ok">Continue</button></div>`
  return ''
}
/** An Interrupt card that can be tapped, with the face of whoever holds it. */
const helper = (c, data, can) => `<div class="card help ${can ? 'can' : ''}" ${data} data-h="${c}" role="button" tabindex="0" aria-label="${esc(`${CARDS[c].n}, ${DECKERS[g.holder(c)].short}`)}">${img(c)}${img(`av-${g.holder(c)}`, 'who')}</div>`
function bar() {
  if (T && !step().do && !step().live) return '<div class="bar none"></div>'
  if (g.ask.t !== 'main') return asking() || '<div class="bar"></div>'
  const me = g.who[g.active]
  if (u.mode === 'keep') return `<div class="tray flat"><h3>Keep a card?</h3><p>Tap one card to keep for your next turn. The rest are discarded.</p><div class="row"><button class="go" data-do="endnone">Keep none</button><button data-do="cancel">Back</button></div></div>`
  if (u.mode === 'drop') return `<div class="tray flat"><h3>Give up which card?</h3><p>Taking ${esc(CARDS[u.up].n)}: one of the cards you played leaves your deck. Tap it in your hand.</p><button data-do="cancel">Back</button></div>`
  if (u.mode === 'clone') return `<div class="tray flat"><h3>Carbon Clone</h3><p>Which card counts twice? Tap it in your hand.</p><button data-do="cancel">Back</button></div>`
  if (u.mode === 'ghost') return `<div class="tray flat"><h3>Ghost where?</h3><p>Your next action happens there instead of on your own space.</p><button data-do="cancel">Back</button></div>`
  const acts = u.sel.length ? actions() : []
  const ghosts = g.ghosts().length
  const help = u.sel.length ? g.helpers(u.sel) : []
  return `<div class="bar">${!u.sel.length ? `<button class="${me.hand.length ? '' : 'go'}" data-do="end">End turn</button>` : ''}${acts.map((a, i) => `<button class="act" data-act="${i}">${img(a.pic, a.sq ? 'sq' : '')}${a.label}</button>`).join('')}${help.map((c) => helper(c, `data-help="${c}"`, u.help.some((h) => h[0] === c))).join('')}${u.at ? `<button class="act" data-do="unghost">${img(`av-${g.active}`)}Ghost ✕</button>` : ghosts ? `<button class="act" data-do="ghost">${img(`av-${g.active}`)}Ghost</button>` : ''}<span class="tip">${esc(u.tip || (u.sel.length ? (acts.length ? '' : payable().length ? 'Tap a glowing upgrade to take it.' : why()) : g.bonus ? `Your next action also has ${[...g.bonus].map((k) => NAME[k]).join(' and ')}.` : me.hand.length ? 'Tap cards to play them together. Hold a card to read it.' : 'No cards left.'))}</span></div>`
}
const payable = () => (u.sel.length ? g.area.filter((up) => !g.cannot({ a: 'upgrade', c: u.sel, up, drop: u.sel[0], help: u.help })) : [])
/** Nothing works: say why, for the colour most of these cards are. */
function why() {
  const k = CARDS[u.sel[0]].s[0]
  const x = { b: { a: 'move' }, g: { a: 'shift' }, r: { a: 'infect' }, y: { a: 'upload', col: 'y' }, p: { a: 'move' } }[k]
  return g.cannot({ ...x, c: u.sel, help: u.help, at: u.at ?? undefined }) ?? 'Add more cards.'
}
function cards() {
  const me = g.who[g.active]
  const land = innerWidth > innerHeight
  const room = (land ? Math.max(280, innerWidth * 0.44) : innerWidth) - 16
  const cw = Math.min(land ? 110 : 96, room / 4.1, innerHeight * (land ? 0.28 : 0.17))
  const ov = me.hand.length > 1 ? Math.min(5, (room - cw * me.hand.length) / (me.hand.length - 1)) : 0
  const can = g.ask.t === 'card' ? g.ask.from : u.mode === 'keep' ? me.hand : ['drop', 'clone'].includes(u.mode) ? u.sel : []
  return `<div class="hand" style="--cw:${cw}px;--ov:${ov}px">${me.hand.map((c) => `<div class="card ${u.sel.includes(c) ? 'on' : ''} ${can.includes(c) ? 'can' : ''}" data-c="${c}" role="button" tabindex="0" aria-label="${esc(CARDS[c].n)}">${img(c)}</div>`).join('')}</div>`
}
function draw() {
  if (!g) return home()
  const goal = g.goal()
  const me = g.who[g.active]
  const can = g.ask.t === 'upcards' ? g.area : g.ask.t === 'main' && !u.mode ? payable() : []
  app.innerHTML = `<div class="table ${T ? `learn ${T.ch.up || step().up ? '' : 'noup'} ${step().live || step().do?.a === 'upgrade' || step().up || step().at?.some((q) => q.includes('up')) ? '' : 'idle'}` : ''}">
<div class="top"><button data-do="menu" aria-label="Menu">☰</button><button data-do="undo" aria-label="Undo" ${(T ? T.n : g.answers.length) ? '' : 'disabled'}>↶</button><button data-do="zoom" aria-label="Zoom">${big ? '−' : '+'}</button>
<div class="state"><b>${g.card ? `${LEVELS[g.card.level][0].toUpperCase()}${LEVELS[g.card.level].slice(1)} · ${DECKERS[g.active].short} ${Math.min(3, me.turns + 1)}/3` : 'Setup'}</b><span class="goal ${goal.met ? 'met' : ''}">${goal.parts.map((p) => `${p[1] ? '✓' : '○'} ${esc(p[0])}`).join(' &nbsp;')}</span></div>
${g.card ? `<div class="mini" data-read="${g.card.side ? g.card.back : g.card.img}" ${g.card.side === 'lose' ? 'data-turn="1"' : ''} role="button" aria-label="Objective">${img(g.card.side ? g.card.back : g.card.img)}</div>` : ''}<div class="mini" data-read="who-${g.active}" role="button" aria-label="Your Decker">${img(`av-${g.active}`)}</div></div>
<div class="net"></div>
<div class="up"><span class="lab">Upgrades</span>${g.area.map((c) => `<div class="card ${can.includes(c) ? 'can' : ''}" data-up="${c}" role="button" tabindex="0" aria-label="${esc(CARDS[c].n)}">${img(c)}</div>`).join('')}</div>
${guide()}${bar()}${cards()}</div>
${g.ask.t === 'ok' && u.min ? `<button class="pill" data-do="min">${esc(g.ask.title)} ▴</button>` : ''}
${u.roll ? roll() : ''}${g.over && !T && !u.min ? over() : ''}${g.over && !T && u.min ? '<button class="pill" data-do="min">Result ▴</button>' : ''}${sheet()}`
  board()
  g.hot = []
  ring()
}
function roll() {
  const r = g.roll
  const list = (l) => l.slice(1).map((x) => `+${x[1]} ${x[0]}`).join('<br>')
  return `<div class="roll ${r.won ? '' : 'lost'}" data-do="unroll" role="button"><h3>${r.won ? 'Infected! The space is clean.' : 'Not enough: you lose a red Program.'}</h3><div><span class="d r">${r.red}</span> <b class="t">= ${r.a}</b><br>${list(r.us)}</div><div><span class="d k">${r.black}</span> <b class="t">= ${r.b}</b><br>${list(r.them)}</div></div>`
}
const over = () => `<div class="tray over"><button class="min" data-do="min" aria-label="Minimize">–</button><h2>${g.over.won ? 'You win!' : 'The network wins'}</h2><p>${esc(g.over.why[0].toUpperCase() + g.over.why.slice(1))}</p><div class="row"><button class="go" data-do="again">Play again</button><button data-do="undo">Undo</button><button data-do="home">Home</button></div></div>`
function sheet() {
  const s = u.sheet
  if (!s) return ''
  const foot = '<div class="foot"><button class="go" data-do="close">Close</button></div>'
  if (s.read) return `<div class="sheet" data-swipe="close"><div class="in">${img(s.read, `big ${s.turn ? 'turn' : ''}`)}${foot}</div></div>`
  if (s.space) { const k = g.s[s.space]; return `<div class="sheet" data-swipe="close"><div class="in"><h2>${NAME[s.space[0]]} ${s.space[1]}</h2><p>${g.open(s.space) ? 'Open space (at the edge)' : 'Closed space'}. Next to ${g.adj[s.space].map((a) => `${NAME[a[0]]} ${a[1]}`).join(', ')}.</p><p>${[...g.team.filter((d) => g.who[d].at === s.space).map((d) => DECKERS[d].name), k.hack ? 'the HackMan' : k.gd ? `a ${k.gd === 'w' ? 'white' : 'black'} Guardian` : '', k.i ? `a ${NAME[k.i]} Installation` : '', g.palace?.at === s.space ? `the Hacker’s Palace, a stack of ${g.palace.stack.length} (it removes Sparks that come here)` : '', g.trojan?.at === s.space ? `the Trojan Horse (${g.trojan.stack.length ? `still to deliver: ${g.trojan.stack.map((c) => NAME[c]).join(', ')}` : `push it back to ${NAME[g.trojan.start[0]]} ${g.trojan.start[1]}`})` : '', k.b ? `${k.b} black Spark${k.b > 1 ? 's' : ''}` : '', k.w ? `${k.w} white Spark${k.w > 1 ? 's' : ''}` : '', ...COLORS.filter((c) => k.p[c]).map((c) => `${k.p[c]} ${NAME[c]} Program${k.p[c] > 1 ? 's' : ''}`)].filter(Boolean).join(', ') || 'Nothing here.'}</p>${foot}</div></div>` }
  if (s.how) return `<div class="sheet" data-swipe="close"><div class="in"><h2>How to play</h2><p><b>Win</b> by meeting the gold objective at the end of the third cycle. <b>Lose</b> by missing it, or when a Spark or Guardian is needed and none are left.</p><p><b>A cycle:</b> every Decker takes 3 turns. Then the machine attacks, and the objective is checked.</p><p><b>A turn:</b> Alpha-Moby puts a Spark on your space. From the silver card on, another lands somewhere random. Then play as many cards as you like, for these actions on your own space:</p><dl>${HOWTO.map(([i, n, c, t]) => `<div>${img(i)}<dt>${n} <small>${c}</small></dt><dd>${t}</dd></div>`).join('')}</dl><p><b>Paying:</b> cards played together add up. Purple is any colour, and any 3 symbols make 1 purple.</p><p><b>Sparks:</b> 3 on a space become a Guardian, which wipes out your pieces there. One more makes it explode: a Spark on every space next to it.</p><p><b>Words on cards:</b> Execute is done instead of spending the symbols. Reveal is done once a turn and you keep the card. Interrupt is discarded in the middle of something.</p>${foot}</div></div>`
  if (s.log) return `<div class="sheet" data-swipe="close"><div class="in"><h2>What happened</h2><ol reversed>${[...g.log].reverse().map((l) => `<li>${esc(l)}</li>`).join('')}</ol>${foot}</div></div>`
  return `<div class="sheet" data-swipe="close"><div class="in"><h2>Menu</h2><p>Left in the supply: ${g.sparkLeft()} Sparks, ${g.guardLeft()} Guardians. If either is needed and none are left, you lose.</p><button data-do="how">How to play</button><button data-do="log">What happened</button><button data-read="aid">Actions card</button><button data-read="seq">Order of play card</button><button data-read="smc">${esc(g.smc.name)}</button><button data-read="who-${g.active}">${esc(DECKERS[g.active].name)}</button><button data-do="home">${T ? 'Leave the tutorial (your place is saved)' : 'Home (your game is saved)'}</button>${foot}</div></div>`
}
/** One row of objective cards on Home, to tap the one you want. */
const objectives = (kind, level, title) => `<h2>${title}</h2><div class="objs"><button class="any ${pick[kind] === 'random' ? 'on' : ''}" data-${kind}="random" aria-pressed="${pick[kind] === 'random'}"><b>?</b>Random</button>${Object.entries(OBJECTIVES).filter(([, o]) => o.level === level).map(([k, o]) => `<button class="${pick[kind] === k ? 'on' : ''}" data-${kind}="${k}" aria-pressed="${pick[kind] === k}" aria-label="${esc(o.name)}">${img(o.img)}</button>`).join('')}</div>
<p>${pick[kind] === 'random' ? `One of the 12 ${kind} cards, drawn when you start.` : `<b>${esc(OBJECTIVES[pick[kind]].name)}.</b> ${esc(PLAY[pick[kind]].text(pick.team.length ? pick.team : ['r']))}`}</p>`
function home() {
  const s = store.get()
  const l = learnt()
  const first = CHAPTERS.find((c) => !l.done.includes(c.id))
  app.innerHTML = `<div class="home"><div class="in">${img('logo', 'logo')}<h1>Deckers</h1>
${s ? '<button class="go" data-do="resume">Go on with your game</button>' : ''}
<h2>Learn to play</h2><small>Seven short lessons on a real table. New here? Start with the first.</small>
<div class="lessons">${CHAPTERS.map((c, i) => `<button class="${(l.at ? l.at.id === c.id : !s && c === first) ? 'on' : ''}" data-learn="${c.id}">${img(c.pic)}<span><b>${i + 1}. ${esc(c.name)}</b><br>${l.at?.id === c.id && l.at.n ? `Go on from step ${l.at.n + 1}` : esc(c.about)}</span>${l.done.includes(c.id) ? '<i aria-label="Done">✓</i>' : ''}</button>`).join('')}</div>
<h2>Who is hacking in?</h2><small>Tap 1 to 4 Deckers. You play them all. One or two is best to learn with.</small>
<div class="pick">${Object.entries(DECKERS).map(([k, d]) => `<button class="who ${pick.team.includes(k) ? 'on' : ''}" data-team="${k}" aria-pressed="${pick.team.includes(k)}">${img(`who-${k}`)}<span><b>${d.name}</b><br>${d.about}</span></button>`).join('')}</div>
<h2>The network</h2><div class="seg"><button class="${pick.random ? '' : 'on'}" data-net="">First game</button><button class="${pick.random ? 'on' : ''}" data-net="1">Random</button></div>
${objectives('copper', 0, 'The first objective: copper')}
${objectives('silver', 1, 'The second: silver')}
${objectives('gold', 2, 'The last: gold')}
<button class="${s ? '' : 'go'}" data-do="start" ${pick.team.length ? '' : 'disabled'}>Start a new game</button>
<small>Against Alpha-Moby. An unofficial fan table for Deckers by Richard Wilkins (Deep Print Games).</small></div></div>`
}

/** Home again with a new choice, where you had scrolled to. */
function rehome() { const y = $('.home').scrollTop; const rows = () => [...document.querySelectorAll('.objs')]; const x = rows().map((r) => r.scrollLeft); home(); $('.home').scrollTop = y; rows().forEach((r, i) => { r.scrollLeft = x[i] }) }

// ------------------------------------------------------------------ taps, holds and swipes
function tap(el) {
  const t = (k) => el.closest(`[data-${k}]`)
  let e
  if ((e = t('do'))) return act(e.dataset.do)
  if ((e = t('learn'))) { const { at } = learnt(); return lesson(e.dataset.learn, at?.id === e.dataset.learn ? at : undefined) }
  if ((e = t('team'))) { const k = e.dataset.team; pick.team = pick.team.includes(k) ? pick.team.filter((x) => x !== k) : [...pick.team, k]; return rehome() }
  if ((e = t('net'))) { pick.random = !!e.dataset.net; return rehome() }
  if ((e = t('copper'))) { pick.copper = e.dataset.copper; return rehome() }
  if ((e = t('silver'))) { pick.silver = e.dataset.silver; return rehome() }
  if ((e = t('gold'))) { pick.gold = e.dataset.gold; return rehome() }
  if (!g) return
  if ((e = t('read'))) { u.sheet = { read: e.dataset.read, turn: !!e.dataset.turn }; return draw() }
  if (T && !step().do && !step().live) { if ((e = t('s'))) { u.sheet = { space: e.dataset.s }; draw() } return } // reading: nothing to play yet
  if (T) T.tip = ''
  if ((e = t('pick'))) return send(e.dataset.pick)
  if ((e = t('piece'))) return send(e.dataset.piece)
  if ((e = t('carry'))) { const k = e.dataset.carry; if (e.dataset.on) u.carry.splice(u.carry.indexOf(k), 1); else u.carry.push(k); return draw() }
  if ((e = t('act'))) return send(clean(actions()[+e.dataset.act].x))
  if ((e = t('int'))) return send(e.dataset.int)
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
    case 'start': return start({ deckers: [...'rbgy'].filter((d) => pick.team.includes(d)), random: pick.random, copper: pick.copper, silver: pick.silver, gold: pick.gold, seed: Math.floor(Math.random() * 2 ** 31) })
    case 'resume': { const s = store.get(); try { return start(s.setup, s.answers) } catch { store.set(null); return home() } }
    case 'again': return start({ ...g.setup, seed: Math.floor(Math.random() * 2 ** 31) })
    case 'next': u = fresh(); go(T.n + 1); break
    case 'hint': T.hint = advise(g); u = { ...fresh(), space: u.space, tip: '' }; break
    case 'nohint': T.hint = null; break
    case 'keep': { const { setup, answers } = g; T = null; return start(setup, answers) }
    case 'how': u.sheet = { how: true }; break
    case 'home': if (T) T = null; else if (g.over) store.set(null); g = null; u = fresh(); return home()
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
    case 'endnone': return send({ a: 'end' })
    case 'cancel': u.mode = null; break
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
addEventListener('keydown', (e) => { if (e.key === 'Escape' && u.sheet) act('close'); if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('[tabindex]')) { e.preventDefault(); tap(e.target) } })
addEventListener('contextmenu', (e) => e.preventDefault())
let size = 0
addEventListener('resize', () => { clearTimeout(size); size = setTimeout(() => g && draw(), 80) })
window.decker = { get game() { return g }, start }
home()
