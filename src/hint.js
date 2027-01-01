// Hints for a cycle of 404 Not Found with one Decker (the last lesson). It tries every sensible action on a copy of the table, a few deep, and
// scores what is left. It never looks at the dice, your deck or the order of the upgrade cards: an Infect is weighed by its chance.
import { CARDS, COLORS, NAME } from './data.js'
import { Game, most, programs, smc, sparks } from './engine.js'

export const place = (id) => `${NAME[id[0]]} ${id[1]}`
const goalOf = (g) => `${g.team[0]}4`
const me = (g) => g.who[g.active]

/** A copy to try things on. Its dice say what we tell them. */
function copy(g, dice = []) {
  const h = Object.create(Game.prototype)
  Object.assign(h, g, { s: {}, who: {}, area: [...g.area], updeck: [...g.updeck], gone: [...g.gone], onCard: { ...g.onCard }, log: [], hot: [], revealed: [...g.revealed], fixed: [...dice], rnd: () => 0.5 })
  for (const id in g.s) h.s[id] = { ...g.s[id], p: { ...g.s[id].p }, cap: [...g.s[id].cap] }
  for (const d in g.who) h.who[d] = { ...g.who[d], hand: [...g.who[d].hand], deck: [...g.who[d].deck], discard: [...g.who[d].discard] }
  return h
}
/** Runs one of the engine's generators with these answers; anything asked after them gets "done" or the first choice. Null: the game is lost. */
function run(h, it, answers = []) {
  const l = [...answers]
  h.did = [] // all it answered, for the hint to go by
  try {
    for (let r = it.next(), k = 0; !r.done && k < 60; k++) {
      h.ask = r.value
      const x = l.length ? l.shift() : h.ask.done ? 'done' : h.ask.from[0]
      if (h.check(x)) return null
      h.did.push(x)
      r = it.next(x)
    }
  } catch { return null }
  h.ask = { t: 'main' }
  return h
}

// ------------------------------------------------------------ how good is a table, if the turn ended now?
/** The chance that the battles of the SMC Attack clear a space. */
function held(g, id) {
  const s = g.s[id]
  if (!smc(s)) return 1
  let miss = 1
  for (let n = s.p.r; n > 0; n--) miss *= 1 - chance(g, id, 0, n)
  return 1 - miss
}
/** The chance of an Infect there, 0 to 1. */
export function chance(g, id, paid, red = g.s[id].p.r) {
  const s = g.s[id]
  const near = g.adj[id].map((a) => g.s[a])
  const a = paid + red + (s.i === 'r' ? 4 : 0) + near.filter((n) => n.i === 'r').length + (g.who.r?.at === id ? 1 : 0)
  const b = sparks(s) + (s.gd ? 4 : 0) + near.filter((n) => n.gd).length
  let n = 0
  for (let x = 1; x <= 6; x++) for (let y = 1; y <= 6; y++) if (x + a > y + b) n++
  return n / 36
}
/** Steps to a space, not counting blue paths as steps. */
function steps(g, from, to) {
  const d = { [from]: 0 }
  const q = [from]
  while (q.length) {
    const a = q.shift()
    for (const b of g.adj[a]) { const c = g.stepCost(a, b, [], false); if (c != null && d[a] + c < (d[b] ?? 99)) { d[b] = d[a] + c; if (c) q.push(b); else q.unshift(b) } }
  }
  return d[to] ?? 9
}
export function score(g) {
  const w = me(g)
  const last = w.turns >= 2
  const goal = goalOf(g)
  const G = g.s[goal]
  let v = 0
  // the Spark of your next turn: it lands where you stand, or on 4 if that is a 6
  const next = last ? null : g.lands(w.at)
  const late = w.turns === 1 ? 1.5 : 1
  if (last) v += 120 * held(g, goal)
  else {
    v -= (sparks(G) * 7 + (G.gd ? 32 : 0)) * late
    v += Math.min(2, G.p.r) * 6
    if (next === goal) v -= 9 * late
    v -= Math.min(4, steps(g, w.at, goal)) * (smc(G) ? 3 : 1.5)
  }
  for (const id in g.s) {
    const s = g.s[id]
    const n = sparks(s) + (id === next && !s.gd ? 1 : 0)
    v -= n * 1.5 + (n === 2 ? 2 : n > 2 ? 22 + programs(s) * 3 : 0)
    if (s.gd) { v -= 16 + (id === next ? 25 : 0); for (const a of g.adj[id]) if (g.s[a].gd) v -= 15 }
    const safe = last ? held(g, id) : smc(s) ? 0.8 : 1
    v += (s.p.r * 3 + s.p.b * 2 + s.p.g * 2 + s.p.y * 2) * safe + (s.i ? 11 : 0)
  }
  for (const l of [w.hand, w.deck, w.discard]) for (const c of l) v += worth(c)
  return v
}
/** What a card is worth in your deck for the rest of the game. */
const worth = (c) => CARDS[c].s.length * 1.6 + [...CARDS[c].s].filter((x) => x === 'p').length * 0.8 + (CARDS[c].ex || CARDS[c].int || CARDS[c].with ? 1 : 0)

// ------------------------------------------------------------ what could be done
/** The sets of cards that pay for something, without the ones with a card too many. */
function least(sets, ok) {
  const l = []
  for (const c of sets) if (!l.some((m) => m.every((x) => c.includes(x))) && ok(c)) l.push(c)
  return l
}
function subsets(hand) {
  const l = []
  for (let k = 1; k < 1 << hand.length; k++) l.push(hand.filter((_, i) => k & (1 << i)))
  return l.sort((a, b) => a.length - b.length)
}
/** Everywhere a move can go from here: [{ to, answers }]. */
function walks(g, at, mp) {
  const out = []
  const all = g.s[at].p
  for (const c of ['', 'r', 'y', 'g']) {
    if (c && !all[c]) continue
    const carry = c ? Array(all[c]).fill(c) : []
    const best = { [at]: { mp, path: [] } }
    const q = [at]
    while (q.length) {
      const a = q.shift()
      for (const b of g.adj[a].concat(g.s[a].i === 'b' ? g.all() : [])) {
        const cost = g.stepCost(a, b, [], false)
        const left = best[a].mp - cost
        if (cost == null || left < 0 || (c && g.s[b].p[c] + carry.length > 3) || (best[b] && (best[b].mp > left || (best[b].mp === left && best[b].path.length <= best[a].path.length + 1)))) continue
        best[b] = { mp: left, path: [...best[a].path, b] }
        q.push(b)
      }
    }
    for (const to in best) if (to !== at) out.push({ to, answers: best[to].path.map((b) => ({ to: b, carry })) })
  }
  return out
}
/** Actions worth a look: [{ p: chance, win: table, lose?: table, do: answers, why }]. */
function options(g) {
  const w = me(g)
  const at = w.at
  const s = g.s[at]
  const out = []
  const sets = subsets(w.hand)
  const tryIt = (x, answers, why, dice) => { const h = copy(g, dice); return run(h, h.act(x), answers) && out.push({ p: 1, win: h, do: [x, ...h.did], why }) }
  for (let n = 1; n <= 3; n++) {
    const a = least(sets, (c) => most(g.commands({ c }), 'b') >= n)
    if (a.length) for (const m of walks(g, at, n)) for (const c of cheap(a)) if (n === 1 || !out.some((o) => o.why.t === 'move' && o.why.to === m.to && o.why.n < n && o.why.carry === (m.answers[0].carry[0] ?? ''))) tryIt({ a: 'move', c }, m.answers, { t: 'move', to: m.to, n, carry: m.answers[0].carry[0] ?? '' })
  }
  if (s.p.r && smc(s)) for (const c of sets) {
    const n = most(g.commands({ c }), 'r')
    if (!n || sets.some((d) => d.length < c.length && d.every((x) => c.includes(x)) && most(g.commands({ c: d }), 'r') >= n)) continue
    const p = chance(g, at, n)
    const x = { a: 'infect', c }
    const win = copy(g, [6, 1]); const lose = copy(g, [1, 6])
    if (p) out.push({ p, win: run(win, win.act(x)), lose: run(lose, lose.act(x)), do: [x], why: { t: 'infect', p } })
  }
  for (const col of COLORS) for (const a of ['upload', 'install', 'modify']) for (const c of cheap(least(sets, (c) => !g.cannot({ a, c, col })))) tryIt({ a, c, col }, [], { t: a, col, at })
  for (const c of cheap(least(sets, (c) => !g.cannot({ a: 'shift', c })))) for (const id of g.pushable(at)) for (const p of g.pieces(id)) for (const to of g.adj[id]) tryIt({ a: 'shift', c }, [p, to], { t: 'shift', p, to })
  const basic = (c) => c.filter((i) => !CARDS[i].adv).sort((a, b) => worth(a) - worth(b))[0]
  for (const up of g.area) for (const c of cheap(least(sets, (c) => basic(c) && !g.cannot({ a: 'upgrade', c, up, drop: c[0] })))) tryIt({ a: 'upgrade', c, up, drop: basic(c) }, [], { t: 'upgrade', up })
  for (const c of w.hand) {
    if (!['sidekick', 'cowboy', 'reset', 'spike'].includes(CARDS[c].ex) || g.cannot({ a: 'execute', c: [c] })) continue
    const where = CARDS[c].ex === 'sidekick' ? [at, ...g.adj[at]].filter((i) => sparks(g.s[i])).map((i) => [i]) : [[]]
    for (const l of where) tryIt({ a: 'execute', c: [c] }, l, { t: 'execute', c, at: l[0] ?? at })
  }
  return out
}
/** Of the ways to pay, the two that waste least. */
const cheap = (l) => [...l].sort((a, b) => cost(a) - cost(b)).slice(0, 2)
const cost = (c) => c.reduce((n, id) => n + worth(id), 0)

/** The best that can still be made of this turn: { v, o: the action to do now, null for End turn }. */
function best(g, deep) {
  const stop = { v: score(g), o: null }
  if (!deep || !me(g).hand.length) return stop
  const goal = goalOf(g)
  const spent = (o) => (me(g).hand.length - me(o.win).hand.length) * 0.4 // all else equal, keep cards
  const l = options(g).filter((o) => o.win).map((o) => {
    const lose = o.p < 1 ? (o.lose ? score(o.lose) : -500) : 0
    const at = me(o.win).at
    const S = o.win.s[at]
    return { ...o, lost: lose, v: o.p * score(o.win) + (1 - o.p) * lose - spent(o), see: (at === goal ? 8 : 0) + (smc(S) && S.p.r ? 10 : 0) }
  }).sort((a, b) => b.v + b.see - a.v - a.see)
  for (const o of l.slice(0, [0, 0, 4, 8][deep])) o.v = Math.max(o.v, o.p * best(o.win, deep - 1).v + (1 - o.p) * o.lost - spent(o))
  const top = l.sort((a, b) => b.v - a.v)[0]
  return top && top.v > stop.v + 0.3 ? { v: top.v, o: top } : stop
}

// ------------------------------------------------------------ in words
function words(g, { t, ...y }) {
  const goal = goalOf(g)
  const last = me(g).turns >= 2
  const S = g.s[y.to ?? y.at ?? me(g).at]
  if (t === 'move') {
    const why = y.to === goal ? (smc(S) ? (S.p.r || y.carry === 'r' ? `That is your goal space, and with a red Program there you can Infect.` : 'That is your goal space, and it needs cleaning up.') : 'That is your goal space. Get it ready for the Sparks to come.')
      : smc(S) && (S.p.r || y.carry === 'r') ? 'You can Infect there.'
        : last ? 'You are of more use there.' : g.lands(me(g).at) === goal ? `If you ended your turn on ${place(me(g).at)}, the next Spark would go to ${place(goal)}.` : 'It is a better place for your next Spark to land.'
    return [`Go to ${place(y.to)}`, `${why}${y.carry ? ` Take your ${NAME[y.carry]} Program${g.s[me(g).at].p[y.carry] > 1 ? 's' : ''} along.` : ''}`]
  }
  if (t === 'infect') return ['Infect', `You have a red Program here and your chance is ${Math.round(y.p * 100)}%. Winning clears the space${me(g).at === goal ? ', and that is your goal' : ''}.`]
  if (t === 'upload') return [`Upload ${NAME[y.col]}`, { r: 'With a red Program here you can Infect later. Red ones also fight by themselves when the cycle ends.', b: 'Blue next to blue is a free path, for the rest of the game.', g: 'From a space with green you can push pieces, even from far away.', y: 'With more yellow Programs than Sparks here, you can turn a Spark into a Program.' }[y.col]]
  if (t === 'install') return [`Install ${NAME[y.col]}`, 'You have 3 of a colour together. An Installation is much stronger.']
  if (t === 'modify') return ['Modify', `This turns a Spark here into a ${NAME[y.col]} Program, with no dice.`]
  if (t === 'shift') {
    const [id, k] = y.p.split(':')
    if (k[0] === 's') return [`Push the Spark off ${place(id)}`, id === goal ? `That helps your goal. ${place(y.to)[0].toUpperCase()}${place(y.to).slice(1)} can take it.` : `It does less harm on ${place(y.to)}.`]
    return [`Push the ${NAME[k]} Program to ${place(y.to)}`, y.to === goal && k === 'r' ? 'Red on your goal space can fight there.' : last && smc(g.s[id]) ? `The Spark on ${place(id)} would wipe it out when the cycle ends.` : 'It is of more use there.']
  }
  if (t === 'upgrade') return [`Take ${CARDS[y.up].n}`, 'You can pay for it, and a better card comes back again and again. You give up your weakest card for it.']
  return [`Execute ${CARDS[y.c].n}`, `It gets rid of trouble on ${place(y.at)} with no dice.`]
}
const hint = (t, say, ...x) => ({ t, say, do: x })

/** What to do now: { t, say, do: the answers to give, one after the other }. */
export function advise(g) {
  const a = g.ask
  const w = me(g)
  const goal = goalOf(g)
  if (a.t === 'main') {
    const { o } = best(g, 3)
    if (o) return hint(...words(g, o.why), ...o.do)
    if (w.turns >= 2) return hint('End your turn', g.goal().met ? 'Your goal is met. Nothing left here would help more.' : 'There is nothing more to do about it with these cards. You can still win the game: only the gold card decides.', { a: 'end' })
    const keep = [...w.hand].sort((x, y) => worth(y) + (/[rp]/.test(CARDS[y].s) ? 1 : 0) - worth(x) - (/[rp]/.test(CARDS[x].s) ? 1 : 0))[0]
    return hint('End your turn', `The rest of your cards would not help much.${keep ? ` ${CARDS[keep].n} is a good one to keep.` : ''}`, keep ? { a: 'end', keep } : { a: 'end' })
  }
  if (a.t === 'space' && g.phase === 'setup') {
    const id = [g.team[0] + '6', goal, 'r3', 'g4', 'p2'].find((i) => a.from.includes(i) && !g.s[i].p.b) ?? a.from[0]
    return hint(`Blue on ${place(id)}`, id === goal ? 'Now you can go between your home and your goal space for free.' : id[1] === '6' ? 'You start here. Blue on your home is the start of a path.' : 'This makes your free path longer, towards the next server.', id)
  }
  if (a.t === 'move') {
    const l = walks(g, a.at, a.mp).map((m) => { const h = copy(g); return run(h, h.move(a.at, a.mp, false), m.answers) && { m, did: h.did, v: score(h) + (h.s[m.to].p.r && smc(h.s[m.to]) ? 6 : 0) + (m.to === goal && smc(h.s[goal]) ? 4 : 0) } }).filter(Boolean).sort((x, y) => y.v - x.v)
    if (!a.ghost && l[0] && l[0].v > score(g) + 0.3) return hint(...words(g, { t: 'move', to: l[0].m.to, carry: l[0].m.answers[0].carry[0] ?? '' }), ...l[0].did)
    return hint('Stay here', 'This is a good place to be. Tap Done.', 'done')
  }
  if (a.t === 'piece' && a.title === 'Push a piece') {
    const l = a.from.flatMap((p) => { const [id, k] = p.split(':'); return g.adj[id].map((to) => { const h = copy(g); return run(h, h.shove(id, k, to)) && { p, to, v: score(h) } }) }).filter(Boolean).sort((x, y) => y.v - x.v)
    if (l[0] && l[0].v > score(g) + 0.3) return hint(...words(g, { t: 'shift', p: l[0].p, to: l[0].to }), l[0].p, l[0].to)
    return hint('That will do', 'Another push would not help. Tap Done.', 'done')
  }
  if (a.t === 'space' && a.title === 'Push it where?') {
    const [id, k] = g.answers.at(-1).split(':')
    const l = a.from.map((to) => { const h = copy(g); return run(h, h.shove(id, k, to)) && { to, v: score(h) } }).filter(Boolean).sort((x, y) => y.v - x.v)
    if (l[0]) return hint(`Push it to ${place(l[0].to)}`, k[0] === 's' ? 'It does the least harm there.' : 'It is of most use there.', l[0].to)
  }
  return hint('Your choice', 'Anything that glows is fine here. If you don’t like what happens, the ↶ at the top takes it back.')
}

/** One line that is always there, without asking: what matters now. */
export function coach(g) {
  const a = g.ask
  const w = me(g)
  const goal = goalOf(g)
  if (g.phase === 'setup') return 'First, 4 blue Programs to make free paths. Anywhere you like.'
  if (a.t !== 'main') return 'Changed your mind? The ↶ at the top takes back one thing at a time.'
  if (w.turns >= 2) return g.goal().met ? `Last turn, and ${place(goal)} is clear. You can use the rest of your cards, or end.` : `Last turn! Clear ${place(goal)} before you end it.`
  const next = g.lands(w.at)
  const n = sparks(g.s[next])
  const then = g.s[next].gd ? `the Guardian on ${place(next)} explodes` : n === 2 ? `${place(next)} gets a third Spark: a Guardian` : null
  if (then) return `Careful: if you end your turn standing here, ${then}.`
  if (next === goal) return `If you end your turn here, the next Spark goes to ${place(goal)}, your goal.`
  return w.turns ? `One more turn after this one. Is ${place(goal)} under control?` : `Play what you like, then End turn. ${place(goal)[0].toUpperCase()}${place(goal).slice(1)} must be clear after turn 3.`
}
