// What each objective card does. Names, pictures and arrows are in data.js; g is the Game (engine.js).
// text: the goal in our words for this team. parts: what is done of it, [[words, done?], ..]. setup: when it is revealed. first: a start-of-turn effect. end: an end-of-turn effect. spawn: the one server Sparks spawn on.
// win, lose: the back of the card, before its arrows. Gold has only why: what winning it means.
// bars: steps an avatar can't make. moved: when a Move action ends. note: said while moving. noSpawn: no Spawn step.
import { COLORS, NAME } from './data.js'

const SERVERS = [...'bgyrp']
const list = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0])
const home = (team) => `${list(team.map((d) => NAME[d]))} server${team.length > 1 ? 's' : ''}`
const at = (team, k) => list(team.map((d) => `${NAME[d]} ${k}`))
const sparks = (s) => s.b + s.w
const smc = (s) => sparks(s) > 0 || !!s.gd
const has = (s, c) => s.p[c] + (s.i === c ? 1 : 0)
const WON = 'Objective: success'
const LOST = 'Objective failed'
const inst = (c, where = (g) => g.all()) => function* (g) { yield* g.putInst(c, where(g), WON) }
const swapAtHome = (c) => function* (g) {
  for (const d of g.team) {
    const from = g.pieces(d + '6', false).filter((p) => !p.endsWith(`:${c}`))
    if (!from.length || g.left(c) < 1 || g.s[d + '6'].p[c] >= 3) continue
    const p = yield { t: 'piece', from, done: true, src: d + '6', title: `${g.card.name}: ${g.cast[d].short} may swap`, body: `Tap a Program on ${NAME[d]} 6 to turn it into a ${NAME[c]} one, or Done to leave it.` }
    if (p === 'done') continue
    g.s[d + '6'].p[p.split(':')[1]]--
    yield* g.place(d + '6', c)
    g.say(`${g.cast[d].short} swaps a Program on ${NAME[d]} 6 for a ${NAME[c]} one.`)
  }
}
/** Every Installation of this colour becomes another one, your choice. */
const recolour = (c) => function* (g) {
  for (const i of g.all().filter((x) => g.s[x].i === c)) {
    const from = COLORS.filter((k) => k !== c && g.instLeft(k) > 0)
    if (!from.length) return
    const k = yield { t: 'color', from, src: i, title: g.card.name, body: `The ${NAME[c]} Installation on ${NAME[i[0]]} ${i[1]} becomes which colour?` }
    g.s[i].i = k
    g.hot.push(i)
    g.say(`The ${NAME[c]} Installation on ${i} becomes ${NAME[k]}.`)
  }
}

/** The order with the machine's own Spark only matters near a Guardian, when a white one may come, or when Sparks run out. */
const risky = (g) => g.sparkLeft() < 2 || g.all().some((i) => g.s[i].gd) || g.rules.spots(g).some((i) => g.s[i].w > 0 && sparks(g.s[i]) === 2)
const athome = (g) => g.team.map((d) => [`${g.cast[d].short} is on ${NAME[d]} 6`, g.spots(d).every((i) => i === d + '6')])
const everyone = (t) => `${t.length > 1 ? 'every avatar' : 'your avatar'} on ${at(t, 6)}`
const nums = (l) => l.map((i) => `${NAME[i[0]]} ${i[1]}`).join(', ')
/** Every space joined to this one by a path of blue. */
const path = (g, from) => {
  if (!has(g.s[from], 'b')) return new Set()
  const seen = new Set([from])
  for (const i of seen) for (const n of g.adj[i]) if (has(g.s[n], 'b')) seen.add(n)
  return seen
}

export const PLAY = {
  // ---------------------------------------------------------- copper
  404: {
    text: (t) => `Goal: no Sparks or Guardians on ${t.map((x) => `${NAME[x]} 4`).join(', ')} when the cycle ends. Until then, any Spark that would enter a space 6 goes to space 4 of that server.`,
    parts: (g) => g.team.map((d) => [`${NAME[d]} 4 is clear`, !smc(g.s[d + 4])]),
    *win(g) { for (const t of SERVERS) yield* g.place(t + 4, 'g') },
    *lose(g) { yield* g.sparksOn(SERVERS.filter((t) => smc(g.s[t + 4]) || smc(g.s[t + 5])).map((t) => t + 6), LOST) },
  },
  knowledge: {
    text: (t) => `Goal: ${list(t.map((d) => `3 ${NAME[d]}`))} Programs on this card. Each time you take an upgrade card, you must also move 1 Program of your own colour from anywhere on the network to this card.`,
    parts: (g) => g.team.map((d) => [`${NAME[d]} on the card: ${g.onCard[d]} of 3`, g.onCard[d] >= 3]),
    *win(g) { for (const c of COLORS) yield* g.fromCard(c, c, g.all(), WON) },
    *lose(g) {
      const saved = COLORS.reduce((n, c) => n + g.onCard[c], 0)
      if (saved) g.say(`Programs on the card stop ${Math.min(saved, 2 * g.team.length)} of the Sparks.`)
      yield* g.sparksFree([{ from: g.on('g'), n: Math.max(0, 2 * g.team.length - saved) }], LOST)
    },
  },
  hotwire: {
    text: (t) => `Goal: a green Program on at least 2 different spaces of the ${home(t)}.`,
    parts: (g) => g.team.map((d) => { const n = g.on(d).filter((i) => g.s[i].p.g).length; return [`${NAME[d]} spaces with green: ${n} of 2`, n >= 2] }),
    win: inst('g'),
    *lose(g) { yield* g.sparksOn(g.team.flatMap((d) => g.on(d)).filter((i) => !g.s[i].p.g), LOST) },
  },
  keycode: {
    text: (t) => `Goal: exactly one blue, one green, one yellow and one red Program on ${at(t, 1)}.`,
    parts: (g) => g.team.map((d) => { const { p } = g.s[d + 1]; const no = COLORS.filter((c) => !p[c]).map((c) => NAME[c]); const over = COLORS.filter((c) => p[c] > 1).map((c) => NAME[c]); return [`${NAME[d]} 1${no.length ? ` needs ${list(no)}` : ''}${over.length ? ` has too much ${list(over)}` : ''}`, !no.length && !over.length] }),
    *win(g) {
      const from = COLORS.filter((c) => g.instLeft(c) > 0)
      const where = [...g.on('b'), ...g.on('g')]
      if (!from.length || where.every((i) => g.s[i].i)) return
      yield* g.putInst(yield { t: 'color', from, title: WON, body: 'Choose an Installation to place on the blue or green server.' }, where, WON)
    },
    *lose(g) { yield* g.sparksOn(SERVERS.map((t) => t + 1), LOST) },
  },
  clockwork: {
    text: (t) => `Goal: a red Program on at least 3 different spaces of the ${home(t)}.`,
    parts: (g) => g.team.map((d) => { const n = g.on(d).filter((i) => g.s[i].p.r).length; return [`${NAME[d]} spaces with red: ${n} of 3`, n >= 3] }),
    win: inst('y'),
    *lose(g) { yield* g.sparksFree(g.team.filter((d) => g.on(d).filter((i) => g.s[i].p.r).length < 2).map((d) => ({ from: g.on(d), n: 3 })), LOST) },
  },
  doubleswitch: {
    text: (t) => `Goal: exactly 2 Sparks on ${at(t, 4)} when the cycle ends.`,
    parts: (g) => g.team.map((d) => [`${NAME[d]} 4: ${sparks(g.s[d + 4])} of 2 Sparks`, sparks(g.s[d + 4]) === 2]),
    *win(g) {
      for (;;) {
        const from = SERVERS.map((t) => t + 4).filter((i) => sparks(g.s[i]))
        if (!from.length) return
        const id = yield { t: 'space', from, done: true, title: WON, body: 'Tap a space 4 to turn one of its Sparks into a green Program. As many as you like.' }
        if (id === 'done') return
        yield* g.takeSpark(id)
        yield* g.place(id, 'g')
        g.say(`A Spark on ${id} becomes green.`)
      }
    },
    *lose(g) { yield* g.sparksOn(['r4', 'y4', 'g4', 'b4'], LOST) },
  },
  garbage: {
    text: () => 'Goal: every avatar on a closed space (not at the edge of the network), with no Sparks there or on the even-numbered spaces next to it.',
    parts: (g) => g.team.flatMap((d) => g.spots(d).map((i) => [d, i])).flatMap(([d, i]) => {
      const dirty = [i, ...g.adj[i].filter((x) => x[1] % 2 === 0)].filter((x) => sparks(g.s[x]))
      return [[`${g.cast[d].short} on a closed space`, !g.open(i)], [dirty.length ? `Sparks near ${g.cast[d].short}: ${dirty.map((x) => `${NAME[x[0]]} ${x[1]}`).join(', ')}` : `no Sparks near ${g.cast[d].short}`, !dirty.length]]
    }),
    win: inst('b'),
    *lose(g) { yield* g.sparksFree(g.team.flatMap((d) => g.spots(d)).flatMap((i) => [{ from: [i], n: 1 }, { from: g.adj[i], n: 2 }]), LOST) },
  },
  denied: {
    text: (t) => `Goal: blue on purple 1, 2, 3 and 4, and at least 2 blue on ${list(t.map((_, k) => `purple ${k + 1}`))}. Programs and Installations both count.`,
    parts: (g) => [1, 2, 3, 4].map((k) => { const need = k <= g.team.length ? 2 : 1; const n = has(g.s['p' + k], 'b'); return [`purple ${k}: ${n} of ${need} blue`, n >= need] }),
    *win(g) { yield* g.putProgram('r', g.on('p'), WON); yield* g.putInst('b', g.on('p'), WON) },
    *lose(g) { yield* g.sparksOn(g.on('p').filter((i) => !has(g.s[i], 'b')), LOST) },
  },
  alert: {
    need: (n) => [1, 2, 2, 3][n - 1],
    text: (t) => { const n = PLAY.alert.need(t.length); return `Goal: a green Installation on ${n === 1 ? 'any server' : `${n} different servers`}. First, each Decker may turn a Program on their entry space green.` },
    parts: (g) => { const n = SERVERS.filter((t) => g.on(t).some((i) => g.s[i].i === 'g')).length; const need = PLAY.alert.need(g.team.length); return [[`servers with a green Installation: ${n} of ${need}`, n >= need]] },
    setup: swapAtHome('g'),
    win: inst('b'),
    *lose(g) { yield* g.sparksOn(SERVERS.filter((t) => !g.on(t).some((i) => g.s[i].i === 'g')).map((t) => t + g.die()), LOST) },
  },
  candle: {
    text: (t) => `Goal: an Installation of any colour on the ${home(t)}. Until then, every turn starts with 1 more Spark on a random space.`,
    parts: (g) => g.team.map((d) => [`Installation on ${NAME[d]}`, g.on(d).some((i) => g.s[i].i)]),
    *first(g) { const to = (yield* g.aServer('Roman Candle puts a Spark there.')) + g.die(); g.say(`Roman Candle puts a Spark on ${to}.`); yield* g.spark(to) },
    asks: risky,
    firstText: 'Roman Candle puts a Spark on a random space.',
    *win(g) {
      const t = g.team.length > 1 ? yield { t: 'who', from: g.team, title: WON, body: 'Whose home server gets a Program of your choice on each space?' } : g.team[0]
      for (const i of g.on(t)) {
        const from = COLORS.filter((c) => g.left(c) > 0 && g.s[i].p[c] < 3)
        if (from.length) yield* g.place(i, yield { t: 'color', programs: true, from, src: i, title: `${WON}: ${NAME[t]} ${i[1]}`, body: 'Which Program goes there?' })
      }
    },
    *lose(g) { yield* g.sparksOn(SERVERS.filter((t) => !g.on(t).some((i) => g.s[i].i)).map((t) => t + 6), LOST) },
  },
  misdirection: {
    text: (t) => `Goal: a yellow Program on space 6 of ${t.length === 4 ? 'all 5' : `any ${t.length + 1}`} servers.`,
    parts: (g) => { const n = SERVERS.filter((t) => g.s[t + 6].p.y).length; return [[`spaces 6 with yellow: ${n} of ${g.team.length + 1}`, n > g.team.length]] },
    win: inst('r'),
    *lose(g) {
      const from = SERVERS.map((t) => t + 6).filter((i) => !g.s[i].p.y)
      const id = from.length > 1 ? yield { t: 'space', from, title: LOST, body: 'Choose a space 6 without yellow: 2 Sparks go there. Then 1 goes on every Decker’s space 6.' } : from[0]
      yield* g.spark(id)
      yield* g.spark(id)
      yield* g.sparksOn(g.team.map((d) => d + '6'), LOST)
    },
  },
  glass: {
    text: (t) => `Goal: ${2 * t.length} yellow Programs on this card. Each Modify action puts 1 there. First, each Decker may turn a Program on their entry space yellow.`,
    parts: (g) => [[`yellow on the card: ${g.onCard.y} of ${2 * g.team.length}`, g.onCard.y >= 2 * g.team.length]],
    setup: swapAtHome('y'),
    *win(g) { yield* g.fromCard('y', 'r', g.all(), WON); yield* g.putInst('y', g.all().filter((i) => i[0] !== 'p'), WON) },
    *lose(g) { g.onCard.y = 0; yield* g.sparksOn(['y1', 'r6', 'b6', 'p6'], LOST) },
  },

  // ---------------------------------------------------------- silver
  neural: {
    text: (t) => `Goal: green (a Program or an Installation) on spaces 1, 3 and 5 of ${t.length + 1} servers.`,
    parts: (g) => { const n = SERVERS.filter((t) => [1, 3, 5].every((k) => has(g.s[t + k], 'g'))).length; return [[`servers with green on 1, 3 and 5: ${n} of ${g.team.length + 1}`, n > g.team.length]] },
    *win(g) { const t = yield* g.aServer('Sparks go there.'); yield* g.sparksOn(g.on(t).filter((i) => !smc(g.s[i]) && !has(g.s[i], 'g')), WON) },
    *lose(g) {
      yield* g.sparksOn(g.team.filter((d) => !g.on(d).some((i) => has(g.s[i], 'g'))).flatMap((d) => [d + 6, d + 6]), LOST)
      const t = yield* g.aServer('Sparks go there.')
      yield* g.sparksOn(g.on(t).filter((i) => !g.s[i].gd), LOST)
    },
  },
  // onCard also holds Sparks here: sb and sw
  void: {
    text: (t) => `Goal: ${2 * t.length + 1} Sparks and ${2 * t.length + 1} Programs on this card. Sparks go there when they are removed during your actions, Programs when the SMC Attack removes them at the end of the cycle.`,
    short: (g) => { const x = 2 * g.team.length + 1; return [x, g.onCard.sb + g.onCard.sw, COLORS.reduce((n, c) => n + g.onCard[c], 0)] },
    parts: (g) => { const [x, s, p] = PLAY.void.short(g); return [[`Sparks on the card: ${s} of ${x}`, s >= x], [`Programs on the card: ${p} of ${x} (from the SMC Attack)`, p >= x]] },
    *win(g) { // Sparks first: then no new Guardian can crush the Programs
      const { sb, sw } = g.onCard
      g.onCard.sb = g.onCard.sw = 0
      yield* g.sparksFree([{ from: g.all(), n: sb }], WON)
      yield* g.sparksFree([{ from: g.all(), n: sw }], `${WON} (white Sparks)`, 'w')
      for (const c of COLORS) yield* g.fromCard(c, c, g.all(), WON)
    },
    *lose(g) {
      const [x, s, p] = PLAY.void.short(g)
      for (const k in g.onCard) { g.out[k] += g.onCard[k]; g.onCard[k] = 0 }
      if (s + p) g.say(`${s} Sparks and ${p} Programs are out of the game.`)
      const n = Math.max(0, x - s) + Math.max(0, x - p)
      yield* g.sparksFree(g.team.map((d) => ({ from: g.on(d), n })), LOST)
    },
  },
  fireworks: {
    need: (n) => [2, 3, 3, 4][n - 1],
    text: (t) => `Goal: a red Installation on ${PLAY.fireworks.need(t.length)} different servers. First, every red Installation on the network becomes another colour.`,
    parts: (g) => { const n = SERVERS.filter((t) => g.on(t).some((i) => g.s[i].i === 'r')).length; const need = PLAY.fireworks.need(g.team.length); return [[`servers with a red Installation: ${n} of ${need}`, n >= need]] },
    setup: recolour('r'),
    *win(g) {
      const from = g.all().filter((i) => g.s[i].i === 'r')
      const id = from.length > 1 ? yield { t: 'space', from, title: WON, body: 'Choose a red Installation: 3 Sparks go on the spaces next to it, where you like.' } : from[0]
      yield* g.sparksFree([{ from: g.adj[id], n: 3 }], WON)
    },
    *lose(g) { yield* g.sparksOn(g.on('p'), LOST) },
  },
  jacob: {
    text: (t) => `Goal: on the ${home(t)}, spaces 2 and 3 both have exactly 1 Spark, or both have a Guardian. At the end of each turn, all Sparks go one space down (2 to 1, 3 to 2, and so on), except on the server you are on. A Guardian blocks the way.`,
    parts: (g) => g.team.map((d) => { const [a, b] = [g.s[d + 2], g.s[d + 3]]; const what = (s) => (s.gd ? 'a Guardian' : `${sparks(s) || 'no'} Spark${sparks(s) === 1 ? '' : 's'}`); return [`${NAME[d]} 2 has ${what(a)}, ${NAME[d]} 3 has ${what(b)}`, !!(a.gd && b.gd) || (sparks(a) === 1 && sparks(b) === 1)] }),
    *end(g) {
      yield* g.mine('On the server of one of them, the Sparks stay where they are.', true)
      const here = g.who[g.active].at[0]
      const moved = []
      for (const t of SERVERS.filter((x) => x !== here)) for (let k = 2; k <= 6; k++) {
        const s = g.s[t + k]
        const to = t + (k - 1)
        let n = sparks(s)
        if (!n || g.s[to].gd) continue
        moved.push(t + k)
        // both colours: the first one may close the way for the other
        let c = s.b && s.w && sparks(g.s[to]) === 2 ? (yield { t: 'piece', from: [`${t + k}:sb`, `${t + k}:sw`], src: t + k, title: 'Jacob’s Ladder: which goes first?', body: `It makes a Guardian on ${NAME[t]} ${k - 1}, and the other one stays.` }).slice(-1) : null
        while (n-- && !g.s[to].gd) { yield* g.shove(t + k, `s${c ?? (s.b ? 'b' : 'w')}`, to); c = null }
      }
      if (moved.length) g.say(`Jacob’s Ladder: the Sparks on ${list(moved)} go down.`)
    },
    *win(g) { yield* g.sparksFree([{ from: SERVERS.map((t) => t + 1), n: g.team.length + 1 }], WON) },
    *lose(g) { yield* g.sparksOn(g.team.map((d) => d + 1), LOST); yield* g.sparksOn(g.team.flatMap((d) => [d + 6, d + 6]), LOST) },
  },
  palace: {
    need: (n) => [2, 3, 4, 4][n - 1],
    text: (t) => `Goal: ${PLAY.palace.need(t.length)} Installations of any colour on the purple server. First, any that are there now move away from it.`,
    parts: (g) => { const n = g.on('p').filter((i) => g.s[i].i).length; const need = PLAY.palace.need(g.team.length); return [[`Installations on purple: ${n} of ${need}`, n >= need]] },
    *setup(g) {
      const far = g.all().filter((i) => i[0] !== 'p' && !g.adj[i].some((x) => x[0] === 'p'))
      for (const i of g.on('p').filter((x) => g.s[x].i)) {
        const from = far.filter((x) => !g.s[x].i)
        if (!from.length) return
        const to = yield { t: 'space', from, src: i, title: 'Hacker’s Palace', body: `Where does the ${NAME[g.s[i].i]} Installation from purple ${i[1]} go? Not on purple or next to it.` }
        g.s[to].i = g.s[i].i
        g.s[i].i = null
        g.hot.push(i, to)
        g.say(`The ${NAME[g.s[to].i]} Installation on ${i} moves to ${to}.`)
      }
    },
    *win(g) {
      const stack = []
      while (stack.length < 2) {
        const from = g.on('p').filter((i) => g.s[i].i)
        const id = from.length > 2 - stack.length ? yield { t: 'space', from, title: WON, body: `Tap an Installation to build the Hacker’s Palace with: ${2 - stack.length} to go.` } : from[0]
        stack.push(g.s[id].i)
        g.s[id].i = null
        g.hot.push(id)
      }
      const at = yield { t: 'space', from: SERVERS.map((t) => t + 3), title: WON, body: 'Where does the Hacker’s Palace go? From now on it removes every Spark that comes to its space, while red Installations last. A Guardian there destroys it.' }
      g.hot.push(at)
      if (g.s[at].gd) return g.say('The Guardian destroys the Hacker’s Palace.')
      g.palace = { at, stack }
      g.say(`The Hacker’s Palace stands on ${at}.`)
      while (g.palace && sparks(g.s[at])) { const c = g.s[at].b ? 'b' : 'w'; g.unspark(at); g.feed(c) }
    },
    *lose(g) { yield* g.sparksOn(['r3', 'r3', 'y3', 'y3', 'g3', 'g3', 'p3', 'p3'], LOST) },
  },
  scrambler: {
    need: (n) => [2, 3, 4, 4][n - 1],
    ok: (g, t) => (g.s[t + 5].p[t] ?? 0) >= 2,
    text: (t) => `Goal: space 5 of ${PLAY.scrambler.need(t.length)} servers has 2 Programs of that server’s own colour. At the end of each turn, all Programs on a random server flip: blue and green, yellow and red.`,
    parts: (g) => { const l = SERVERS.filter((t) => PLAY.scrambler.ok(g, t)); const need = PLAY.scrambler.need(g.team.length); return [[`spaces 5 with 2 of their colour: ${l.length} of ${need}${l.length ? ` (${list(l.map((t) => NAME[t]))})` : ''}`, l.length >= need]] },
    *end(g) {
      const t = yield* g.aServer('Scrambler flips the Programs there.')
      g.say(`Scrambler flips the Programs on the ${NAME[t]} server.`)
      for (const i of g.on(t)) { const { p } = g.s[i]; if (COLORS.some((c) => p[c])) g.hot.push(i); g.s[i].p = { b: p.g, g: p.b, y: p.r, r: p.y } }
    },
    *win(g) { yield* g.sparksFree([{ from: SERVERS.map((t) => t + 5), n: g.team.length + 1 }], WON) },
    *lose(g) {
      yield* g.sparksOn(SERVERS.filter((t) => !PLAY.scrambler.ok(g, t)).map((t) => t + 5), LOST)
      yield* g.sparksFree([{ from: SERVERS.map((t) => t + 5), n: g.team.length + 3 }], LOST)
    },
  },
  viral: {
    text: (t) => `Goal: a red Program on ${2 + 3 * t.length} different open spaces (at the edge of the network).`,
    parts: (g) => { const n = g.all().filter((i) => g.open(i) && g.s[i].p.r).length; const need = 2 + 3 * g.team.length; return [[`open spaces with red: ${n} of ${need}`, n >= need]] },
    *win(g) {
      const bare = (t) => g.on(t).filter((i) => !g.s[i].p.r)
      const id = yield { t: 'space', from: [...g.on('y'), ...g.on('r')], title: WON, body: `Tap the yellow or the red server. Each space there without red gets a Spark: ${bare('y').length} on yellow, or ${bare('r').length} on red.` }
      yield* g.sparksOn(bare(id[0]), WON)
    },
    *lose(g) { yield* g.sparksOn([...g.on('y'), ...g.on('r')].filter((i) => !g.s[i].p.r), LOST) },
  },
  swarm: {
    text: () => 'Goal: no Sparks or Guardians on the Swarm Server. It is a random server, chosen now: every space there without any gets a Spark, and new Sparks only spawn there.',
    parts: (g) => { if (!g.swarm) return [['the Swarm Server is not chosen yet', false]]; const n = g.on(g.swarm).filter((i) => smc(g.s[i])).length; return [[`Swarm Server: ${NAME[g.swarm]}. ${n ? `${n} space${n > 1 ? 's' : ''} to clear` : 'It is clear'}`, !n]] },
    *setup(g) { g.swarm = yield* g.aServer('It becomes the Swarm Server.'); g.say(`The ${NAME[g.swarm]} server is the Swarm Server.`); yield* g.sparksOn(g.on(g.swarm).filter((i) => !smc(g.s[i])), 'Swarm') },
    spawn: (g) => g.swarm,
    *win(g) { yield* g.sparksOn([1, 3, 5].map((k) => g.swarm + k), WON) },
    *lose(g) { yield* g.sparksOn(g.on(g.swarm), LOST) },
  },
  dreams: {
    need: (n) => [1, 2, 2, 3][n - 1],
    near: (g) => g.all().filter((i) => i[0] === 'r' || g.adj[i].some((x) => x[0] === 'r')),
    text: (t) => { const n = PLAY.dreams.need(t.length); return `Goal: ${n === 1 ? 'a green Installation' : `${n} green Installations`} on the red server or next to it. First, every green Installation on the network becomes another colour. New Sparks only spawn on red.` },
    parts: (g) => { const n = PLAY.dreams.near(g).filter((i) => g.s[i].i === 'g').length; const need = PLAY.dreams.need(g.team.length); return [[`green Installations on or next to red: ${n} of ${need}`, n >= need]] },
    setup: recolour('g'),
    spawn: () => 'r',
    *win(g) {
      const green = g.all().filter((i) => g.s[i].i === 'g')
      const off = green.length > 1 ? yield { t: 'space', from: green, title: WON, body: 'Tap the green Installation to remove.' } : green[0]
      g.s[off].i = null
      g.hot.push(off)
      const from = ['b', 'g'].filter((c) => g.instLeft(c) > 0)
      const c = from.length > 1 ? yield { t: 'color', from, title: WON, body: 'Which Installation do you place instead, anywhere? Each space next to it gets a Spark.' } : from[0]
      const to = yield { t: 'space', from: g.all().filter((i) => !g.s[i].i), title: WON, body: `Tap a space for the ${NAME[c]} Installation. Each space next to it gets a Spark.` }
      g.s[to].i = c
      g.hot.push(to)
      g.say(`The green Installation on ${off} goes, and a ${NAME[c]} one comes on ${to}.`)
      yield* g.sparksOn(g.adj[to], WON)
    },
    *lose(g) {
      const had = PLAY.dreams.near(g).filter((i) => g.s[i].p.g)
      for (const i of had) { g.s[i].p.g = 0; g.hot.push(i) }
      if (had.length) g.say(`The green Programs on ${list(had)} are removed.`)
      yield* g.sparksOn(g.on('r'), LOST)
    },
  },
  shutdown: {
    text: (t) => `Goal: a red Program on ${at(t, 6)}. At the end of each turn, remove a red Program from anywhere. If there are none, 2 Sparks go on your own space 6.`,
    parts: (g) => g.team.map((d) => [`red on ${NAME[d]} 6`, g.s[d + 6].p.r > 0]),
    *end(g) {
      const from = g.all().filter((i) => g.s[i].p.r)
      if (!from.length) { const to = g.active + 6; g.say(`Access Shutdown finds no red Program: 2 Sparks go on ${to}.`); return yield* g.sparksOn([to, to], 'Access Shutdown') }
      const id = from.length > 1 ? yield { t: 'space', from, title: 'Access Shutdown', body: 'Tap the red Program that is removed.' } : from[0]
      g.s[id].p.r--
      g.hot.push(id)
      g.say(`Access Shutdown removes a red Program from ${id}.`)
    },
    *win(g) { yield* g.sparksOn(g.team.map((d) => d + 6), WON) },
    *lose(g) { yield* g.sparksOn([...new Set(g.team.flatMap((d) => g.spots(d)))].flatMap((i) => [i, i]), LOST) },
  },
  reduct: {
    text: (t) => `Goal: add up the numbers of all spaces that have a Program of their own server’s colour. The total must be exactly ${11 + 7 * t.length}. If you miss it, this cycle is played again with another silver card.`,
    parts: (g) => { const l = g.all().filter((i) => g.s[i].p[i[0]]); const n = l.reduce((m, i) => m + +i[1], 0); const need = 11 + 7 * g.team.length; return [[`total: ${n}, must be exactly ${need}`, n === need]] },
    *win(g) { const t = g.active; yield* g.sparksOn(g.on(t).filter((i) => !g.s[i].gd && !g.s[i].p[t]), WON) },
    repeats: true, // missing it is not the end, even against Sentinel
    *lose(g) { g.again = true; g.say('The network reboots: this cycle is played again, with another silver card.') },
  },
  overload: {
    text: (t) => `Goal: blue (a Program or an Installation) on spaces 1 to ${t.length + 1} of two servers, and a path of blue that joins the two through another server.`,
    /** Servers with their first spaces blue, and whether two of them are joined. */
    look(g) {
      const x = g.team.length + 1
      const blue = new Set(g.all().filter((i) => has(g.s[i], 'b')))
      const ready = SERVERS.filter((t) => [1, 2, 3, 4, 5].slice(0, x).every((k) => blue.has(t + k)))
      const joined = ready.some((a) => ready.some((b) => {
        if (a >= b) return false
        const seen = new Set([a + 1])
        for (const i of seen) for (const n of g.adj[i]) if (blue.has(n) && !(i[0] === a && n[0] === b) && !(i[0] === b && n[0] === a)) seen.add(n) // straight from one to the other does not count
        return seen.has(b + 1)
      }))
      return { x, ready, joined }
    },
    parts: (g) => { const { x, ready, joined } = PLAY.overload.look(g); return [[`servers with blue on 1 to ${x}: ${ready.length} of 2${ready.length ? ` (${list(ready.map((t) => NAME[t]))})` : ''}`, ready.length >= 2], ['two of them joined through another server', joined]] },
    *win(g) { yield* g.sparksOn(['r1', 'r3', 'y1', 'y3'], WON) },
    *lose(g) { yield* g.sparksOn(g.team.map((d) => d + 1), LOST); yield* g.sparksOn(['r1', 'r3', 'r5', 'y1', 'y3', 'y5'], LOST) },
  },

  // ---------------------------------------------------------- gold: no back, it ends the game
  hackman: {
    text: (t) => `Goal: remove the HackMan like a Guardian, and end with ${t.length > 1 ? 'every avatar' : 'your avatar'} on ${t.map((x) => `${NAME[x]} 6`).join(', ')}. He jumps onto your space at the start of each turn and throws you somewhere random. This is the one you must win!`,
    parts: (g) => [['the HackMan is gone', !g.hackAside && !g.all().some((id) => g.s[id].hack)], ...athome(g)],
    *setup(g) { g.hackRule = true; g.hackAside = true; for (const id of g.all()) g.bounce(id) },
    *first(g) { yield* g.hackJump() },
    now: (g) => g.hackAside || g.all().some((id) => g.s[id].hack),
    asks: () => true,
    firstText: 'HackMan clears your space and throws you somewhere random.',
    why: 'the HackMan is beaten, and the network is yours.',
  },
  queue: {
    text: (t) => `Goal: a Message Queue on this card: red, yellow, blue, green, then a Spark, in that order${t.length > 1 ? `, ${t.length} times over` : ''}. When you Shift a piece, you may put it on the card instead of pushing it. End with ${everyone(t)}.`,
    parts: (g) => { const n = g.queue.length; const all = 5 * g.team.length; return [[`Message Queue: ${n} of ${all}${n < all ? `, next ${['red', 'yellow', 'blue', 'green', 'a Spark'][n % 5]}` : ''}`, n >= all], ...athome(g)] },
    why: 'the message is sent, and the network is yours.',
  },
  smudge: {
    text: (t) => `Goal: a Program on every closed space (not at the edge of the network), and a green one on spaces 1, 3 and 5 of the ${home(t)}. Watch out: the SMC also attacks at the end of every turn.`,
    parts: (g) => {
      const bare = g.all().filter((i) => !g.open(i) && !COLORS.some((c) => g.s[i].p[c]))
      const odd = g.team.flatMap((d) => [1, 3, 5].map((k) => d + k)).filter((i) => !g.s[i].p.g)
      return [[bare.length ? `closed spaces without a Program: ${nums(bare)}` : 'every closed space has a Program', !bare.length], [odd.length ? `green still needed on ${nums(odd)}` : 'green on every home space 1, 3 and 5', !odd.length]]
    },
    *end(g) {
      const lines = yield* g.attack()
      if (lines.length) yield { t: 'ok', title: 'SimSmudge: the SMC attacks', body: 'With this card it happens at the end of every turn.', lines }
    },
    why: 'the network is full of your Programs, and it is yours.',
  },
  road: {
    text: (t) => `Goal: a path of blue (Programs or Installations) from ${at(t, 6)} to purple 6 and to space 6 of one more server. End with ${everyone(t)}.`,
    parts: (g) => [...g.team.flatMap((d) => { const p = path(g, d + 6); return [[`${NAME[d]} 6 joined to purple 6`, p.has('p6')], [`${NAME[d]} 6 joined to another 6`, SERVERS.some((t) => t !== d && t !== 'p' && p.has(t + 6))]] }), ...athome(g)],
    why: 'all roads lead home, and the network is yours.',
  },
  blackout: {
    text: (t) => `Goal: blue (a Program or an Installation) on spaces 1, 3 and 5 of the ${home(t)}. Blue Programs there now are removed first. Your avatar can’t Move into any space 1, 3 or 5, but your ghost can. End with ${everyone(t)}.`,
    parts: (g) => [...g.team.map((d) => { const no = [1, 3, 5].filter((k) => !has(g.s[d + k], 'b')); return [no.length ? `${NAME[d]} needs blue on ${list(no)}` : `${NAME[d]} 1, 3 and 5 have blue`, !no.length] }), ...athome(g)],
    *setup(g) {
      const had = g.team.flatMap((d) => [1, 3, 5].map((k) => d + k)).filter((i) => g.s[i].p.b)
      for (const i of had) { g.s[i].p.b = 0; g.hot.push(i) }
      if (had.length) g.say(`Blackout removes the blue Programs on ${list(had)}.`)
    },
    bars: (g, from, to) => +to[1] % 2 === 1,
    note: () => 'Blackout: only your ghost can enter spaces 1, 3 and 5.',
    why: 'the lights are on again, and the network is yours.',
  },
  defense: {
    text: (t) => `Goal: ${t.length > 1 ? 'every avatar' : 'your avatar'} on a space with a green or red Installation. Each turn starts with a Spark on purple 1. Each time a Move action ends outside your home server, 3 Sparks go on that space: that makes a Guardian!`,
    parts: (g) => g.team.map((d) => [`${g.cast[d].short} on a green or red Installation`, g.spots(d).every((i) => ['g', 'r'].includes(g.s[i].i))]),
    *first(g) { g.say('Distributed Defense puts a Spark on p1.'); yield* g.spark('p1') },
    asks: risky,
    firstText: 'Distributed Defense puts a Spark on purple 1.',
    *moved(g, from, to) {
      if (to[0] === g.active) return
      g.say(`The Move ended away from home: 3 Sparks go on ${to}.`)
      yield* g.sparksOn([to, to, to], 'Distributed Defense')
    },
    note: (g) => `If this Move ends outside the ${NAME[g.active]} server, 3 Sparks go on that space.`,
    why: 'your defenses hold, and the network is yours.',
  },
  waterfall: {
    text: () => 'Goal: no Sparks or Guardians on spaces 1 and 2 of all 5 servers. At the end of each turn, the Sparks on the server you are on go one space down (2 to 1, 3 to 2, and so on), past any Guardian. Then a Spark goes on your space, unless it has a yellow Installation.',
    parts: (g) => { const l = SERVERS.flatMap((t) => [t + 1, t + 2]).filter((i) => smc(g.s[i])); return [[l.length ? `still to clear: ${nums(l)}` : 'every space 1 and 2 is clear', !l.length]] },
    *end(g) {
      yield* g.mine('The Sparks on the server of one of them go down.', true)
      const t = g.who[g.active].at[0]
      const moved = []
      for (let k = 2; k <= 6; k++) {
        const id = t + k
        const s = g.s[id]
        const below = () => [5, 4, 3, 2, 1].filter((n) => n < k).map((n) => t + n).find((i) => !g.s[i].gd)
        if (!sparks(s) || !below()) continue
        moved.push(id)
        // both colours: the first one may make a Guardian, and the other then goes past it
        let c = s.b && s.w && sparks(g.s[below()]) === 2 ? (yield { t: 'piece', from: [`${id}:sb`, `${id}:sw`], src: id, title: 'Waterfall: which goes first?', body: `It makes a Guardian on ${NAME[t]} ${below()[1]}, and the other one goes past it.` }).slice(-1) : null
        for (let n = sparks(s); n > 0 && sparks(s) && below(); n--) { yield* g.shove(id, `s${c ?? (s.b ? 'b' : 'w')}`, below()); c = null }
      }
      if (moved.length) g.say(`Waterfall: the Sparks on ${list(moved)} go down.`)
      yield* g.mine('Waterfall puts a Spark on the space of one of them.')
      const { at } = g.who[g.active]
      if (g.s[at].i === 'y') return g.say(`The yellow Installation on ${at} keeps Waterfall’s Spark away.`)
      g.say(`Waterfall puts a Spark on ${at}.`)
      yield* g.spark(at)
    },
    why: 'the torrent is held back, and the network is yours.',
  },
  mirror: {
    /** Spaces 1 to 6 that are not the same on all of these servers. */
    differ: (g, l) => [1, 2, 3, 4, 5, 6].filter((k) => new Set(l.map((t) => { const s = g.s[t + k]; return [sparks(s), ...COLORS.map((c) => s.p[c])].join() })).size > 1),
    text: (t) => `Goal: the ${home(t)} and 1 more server look the same: the same Programs and the same number of Sparks on each space number. Each of them needs at least one blue, green, yellow and red Program. Installations and Guardians don’t count.`,
    parts: (g) => {
      const { extra, no } = SERVERS.filter((t) => !g.team.includes(t)).map((t) => ({ extra: t, no: PLAY.mirror.differ(g, [...g.team, t]) })).sort((a, b) => a.no.length - b.no.length)[0]
      const l = list([...g.team, extra].map((t) => NAME[t]))
      return [[no.length ? `closest: ${l}, different on ${list(no)}` : `${l} are the same`, !no.length], ...g.team.map((d) => { const miss = COLORS.filter((c) => !g.on(d).some((i) => g.s[i].p[c])).map((c) => NAME[c]); return [miss.length ? `${NAME[d]} server still needs ${list(miss)}` : `${NAME[d]} server has all 4 colours`, !miss.length] })]
    },
    why: 'the mirror is perfect, and the network is yours.',
  },
  neutrino: {
    noSpawn: true,
    text: (t) => `Goal: no Sparks or Guardians on ${at(t, 6)}. No Sparks spawn at random now. But at the end of each turn, 1 Spark from each of your spaces 1, 2 and 3 goes to your space 6, and then ${t.length > 1 ? 'another Decker’s' : 'your'} spaces 1, 2 and 3 each get a new one.`,
    parts: (g) => g.team.map((d) => [`${NAME[d]} 6 is clear`, !smc(g.s[d + 6])]),
    *end(g) {
      const d = g.active
      const to = d + 6
      const rest = [1, 2, 3].map((k) => d + k).filter((i) => sparks(g.s[i]))
      if (rest.length) g.say(`Neutrino-Scanner: a Spark from ${list(rest)} goes to ${to}.`)
      while (rest.length) {
        const matters = rest.length > 1 && (g.s[to].gd || sparks(g.s[to]) + rest.length > 3)
        const id = matters ? yield { t: 'space', from: [...rest], title: 'Neutrino-Scanner', body: `1 Spark from each glowing space goes to ${NAME[d]} 6. Which is next?` } : rest[0]
        rest.splice(rest.indexOf(id), 1)
        const s = g.s[id]
        if (!sparks(s)) continue // an explosion made a Guardian of it
        const c = s.b && s.w ? (yield { t: 'piece', from: [`${id}:sb`, `${id}:sw`], src: id, title: 'Neutrino-Scanner: which Spark goes?', body: `To ${NAME[d]} 6.` }).slice(-1) : s.b ? 'b' : 'w'
        yield* g.shove(id, `s${c}`, to)
      }
      const others = g.team.filter((x) => x !== d)
      const t = others.length > 1 ? yield { t: 'who', from: others, title: 'Neutrino-Scanner', body: 'Whose spaces 1, 2 and 3 get a Spark each?' } : others[0] ?? d
      g.say(`Neutrino-Scanner puts a Spark on ${t}1, ${t}2 and ${t}3.`)
      yield* g.sparksOn([t + 1, t + 2, t + 3], 'Neutrino-Scanner')
    },
    why: 'the scanner finds nothing, and the network is yours.',
  },
  trojan: {
    text: (t) => `Goal: get rid of the Trojan Horse. It starts on a space 1 far from home, and only a Shift can push it. Push it to ${at(t, 6)}${t.length > 1 ? ', in any order' : ''}, then back to where it began. End with ${everyone(t)}.`,
    parts: (g) => { const h = g.trojan; const go = (i) => `${NAME[i[0]]} ${i[1]}`; return [[!g.horse ? 'the Trojan Horse is not here yet' : !h ? 'the Trojan Horse is gone' : `Trojan Horse on ${go(h.at)}: push it to ${h.stack.length ? list(h.stack.map((c) => go(c + 6))) : `${go(h.start)}, where it began`}`, !!g.horse && !h], ...athome(g)] },
    *setup(g) {
      const stack = []
      for (const c of g.team) {
        // from the supply; only when that is empty, from the network
        if (g.left(c) <= stack.filter((k) => ({ b: 'bg', g: 'bg', y: 'yr', r: 'yr' })[c].includes(k)).length) {
          const k = [c, { b: 'g', g: 'b', y: 'r', r: 'y' }[c]].find((x) => g.all().some((i) => g.s[i].p[x]))
          if (!k) continue
          const from = g.all().filter((i) => g.s[i].p[k])
          const id = from.length > 1 ? yield { t: 'space', from, title: 'Insert Misinformation', body: `The supply is empty. Tap the ${NAME[k]} Program that goes into the Trojan Horse.` } : from[0]
          g.s[id].p[k]--
          g.hot.push(id)
        }
        stack.push(c)
      }
      while (g.sparkLeft() < 2) yield* g.takeSpark(yield { t: 'space', from: g.all().filter((i) => sparks(g.s[i])), title: 'Insert Misinformation', body: 'The supply is empty. Tap a Spark that goes into the Trojan Horse.' })
      const dist = { [g.active + 6]: 0 }
      const q = [g.active + 6]
      for (const i of q) for (const n of g.adj[i]) if (!(n in dist)) { dist[n] = dist[i] + 1; q.push(n) }
      const ones = SERVERS.map((t) => t + 1)
      const far = ones.filter((i) => dist[i] === Math.max(...ones.map((x) => dist[x])))
      const at = far.length > 1 ? yield { t: 'space', from: far, title: 'Insert Misinformation', body: `These are equally far from ${NAME[g.active]} 6. Where does the Trojan Horse start?` } : far[0]
      g.horse = true
      g.trojan = { at, start: at, stack }
      g.hot.push(at)
      g.say(`The Trojan Horse starts on ${at}.`)
    },
    why: 'the Trojan Horse did its work, and the network is yours.',
  },
  flood: {
    text: (t) => `Goal: ${t.length} blue Program${t.length > 1 ? 's' : ''} on this card, and a blue one on ${at(t, 6)}. For each one on the card, make a round trip: one Move action that starts and ends on your space 6 and passes space 6 of three other servers. Each turn starts with a Spark on your space 6. End with ${everyone(t)}.`,
    parts: (g) => [[`blue on the card: ${g.onCard.b} of ${g.team.length}`, g.onCard.b >= g.team.length], ...g.team.map((d) => [`blue on ${NAME[d]} 6`, g.s[d + 6].p.b > 0]), ...athome(g)],
    *first(g) { const to = g.active + 6; g.say(`Flash Flood puts a Spark on ${to}.`); yield* g.spark(to) },
    asks: risky,
    firstText: 'Flash Flood puts a Spark on your space 6.',
    trip: (g, seen) => SERVERS.filter((t) => t !== g.active && seen.includes(t + 6)),
    *moved(g, from, to, seen) {
      const home6 = g.active + 6
      if (from !== home6 || to !== home6 || PLAY.flood.trip(g, seen).length < 3) return
      g.say('A round trip!')
      yield* g.toCard('b', 'Flash Flood: a round trip!')
    },
    note: (g, a) => { const home6 = `${NAME[g.active]} 6`; if (a.start !== g.active + 6) return `A round trip has to start on ${home6}.`; const l = PLAY.flood.trip(g, a.seen); return `Round trip: ${l.length} of 3 other spaces 6 passed${l.length ? ` (${list(l.map((t) => NAME[t]))})` : ''}. End on ${home6}.` },
    why: 'you rode the flood, and the network is yours.',
  },
  web: {
    text: (t) => `Goal: 3 Programs of different colours on space 2 of ${t.length + 1} servers. First, all blue and green Programs leave the network, and a green one goes on every space 1, 3 and 5. Your avatar can’t Move to another server, except by jumping from a blue Installation. Your ghost can.`,
    parts: (g) => { const l = SERVERS.map((t) => [t, COLORS.filter((c) => g.s[t + 2].p[c]).length]); const n = l.filter((x) => x[1] >= 3).length; return [[`spaces 2 with 3 colours: ${n} of ${g.team.length + 1} (${l.map(([t, k]) => `${NAME[t]} ${k}`).join(', ')})`, n > g.team.length]] },
    *setup(g) {
      for (const i of g.all()) { const { p } = g.s[i]; if (p.b + p.g) { p.b = p.g = 0; g.hot.push(i) } }
      g.say('DNI Web removes all blue and green Programs, and puts a green one on every space 1, 3 and 5.')
      const rest = g.all().filter((i) => +i[1] % 2)
      while (rest.length && g.left('g')) { // white Sparks may hold some: then there are not enough, and you choose
        const id = g.left('g') < rest.length ? yield { t: 'space', from: [...rest], title: 'DNI Web', body: `Only ${g.left('g')} green left. Tap a space for one.` } : rest[0]
        rest.splice(rest.indexOf(id), 1)
        yield* g.place(id, 'g')
      }
    },
    bars: (g, from, to) => from[0] !== to[0] && g.s[from].i !== 'b',
    note: (g, a) => (a.ghost ? 'Your ghost can go to any server.' : 'DNI Web: you can only leave this server by jumping from a blue Installation.'),
    why: 'your web holds the network, and it is yours.',
  },
}
