// What each objective card does. Names, pictures and arrows are in data.js; g is the Game (engine.js).
// text: the goal in our words for this team. parts: what is done of it, [[words, done?], ..]. setup: when it is revealed. first: a start-of-turn effect.
// win, lose: the back of the card, before its arrows.
import { COLORS, DECKERS, NAME } from './data.js'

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
    const p = yield { t: 'piece', from, done: true, src: d + '6', title: `${g.card.name}: ${DECKERS[d].short} may swap`, body: `Tap a Program on ${NAME[d]} 6 to turn it into a ${NAME[c]} one, or Done to leave it.` }
    if (p === 'done') continue
    g.s[d + '6'].p[p.split(':')[1]]--
    yield* g.place(d + '6', c)
    g.say(`${DECKERS[d].short} swaps a Program on ${NAME[d]} 6 for a ${NAME[c]} one.`)
  }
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
    parts: (g) => g.team.flatMap((d) => {
      const i = g.who[d].at
      const dirty = [i, ...g.adj[i].filter((x) => x[1] % 2 === 0)].filter((x) => sparks(g.s[x]))
      return [[`${DECKERS[d].short} on a closed space`, !g.open(i)], [dirty.length ? `Sparks near ${DECKERS[d].short}: ${dirty.map((x) => `${NAME[x[0]]} ${x[1]}`).join(', ')}` : `no Sparks near ${DECKERS[d].short}`, !dirty.length]]
    }),
    win: inst('b'),
    *lose(g) { yield* g.sparksFree(g.team.flatMap((d) => { const i = g.who[d].at; return [{ from: [i], n: 1 }, { from: g.adj[i], n: 2 }] }), LOST) },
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
    *first(g) { const to = g.server() + g.die(); g.say(`Roman Candle puts a Spark on ${to}.`); yield* g.spark(to) },
    // the order with the machine's own Spark only matters near a Guardian, when a white one may come, or when Sparks run out
    asks: (g) => g.sparkLeft() < 2 || g.all().some((i) => g.s[i].gd) || (g.s[g.who[g.active].at].w > 0 && sparks(g.s[g.who[g.active].at]) === 2),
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
    *win(g) { const t = g.server(); yield* g.sparksOn(g.on(t).filter((i) => !smc(g.s[i]) && !has(g.s[i], 'g')), WON) },
    *lose(g) {
      yield* g.sparksOn(g.team.filter((d) => !g.on(d).some((i) => has(g.s[i], 'g'))).flatMap((d) => [d + 6, d + 6]), LOST)
      const t = g.server()
      yield* g.sparksOn(g.on(t).filter((i) => !g.s[i].gd), LOST)
    },
  },

  // ---------------------------------------------------------- gold: no back, it ends the game
  hackman: {
    text: (t) => `Goal: remove the HackMan like a Guardian, and end with ${t.length > 1 ? 'every avatar' : 'your avatar'} on ${t.map((x) => `${NAME[x]} 6`).join(', ')}. He jumps onto your space at the start of each turn and throws you somewhere random. This is the one you must win!`,
    parts: (g) => [['the HackMan is gone', !g.hackAside && !g.all().some((id) => g.s[id].hack)], ...g.team.map((d) => [`${DECKERS[d].short} is on ${NAME[d]} 6`, g.who[d].at === d + '6'])],
    *setup(g) { g.hackRule = true; g.hackAside = true; for (const id of g.all()) g.bounce(id) },
    *first(g) { g.hackJump() },
    now: (g) => g.hackAside || g.all().some((id) => g.s[id].hack),
    asks: () => true,
    firstText: 'HackMan clears your space and throws you somewhere random.',
    why: ['the HackMan is beaten, and the network is yours.', 'the final objective was not met.'],
  },
}
