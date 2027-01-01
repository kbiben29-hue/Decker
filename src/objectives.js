// What each objective card does. Names, pictures and arrows are in data.js; g is the Game (engine.js).
// text: the goal in our words for this team. parts: what is done of it, [[words, done?], ..]. setup: when it is revealed. first: a start-of-turn effect. end: an end-of-turn effect. spawn: the one server Sparks spawn on.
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
      const t = g.server()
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
    *setup(g) { g.swarm = g.server(); g.say(`The ${NAME[g.swarm]} server is the Swarm Server.`); yield* g.sparksOn(g.on(g.swarm).filter((i) => !smc(g.s[i])), 'Swarm') },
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
    *lose(g) { yield* g.sparksOn([...new Set(g.team.map((d) => g.who[d].at))].flatMap((i) => [i, i]), LOST) },
  },
  reduct: {
    text: (t) => `Goal: add up the numbers of all spaces that have a Program of their own server’s colour. The total must be exactly ${11 + 7 * t.length}. If you miss it, this cycle is played again with another silver card.`,
    parts: (g) => { const l = g.all().filter((i) => g.s[i].p[i[0]]); const n = l.reduce((m, i) => m + +i[1], 0); const need = 11 + 7 * g.team.length; return [[`total: ${n}, must be exactly ${need}`, n === need]] },
    *win(g) { const t = g.active; yield* g.sparksOn(g.on(t).filter((i) => !g.s[i].gd && !g.s[i].p[t]), WON) },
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
    parts: (g) => [['the HackMan is gone', !g.hackAside && !g.all().some((id) => g.s[id].hack)], ...g.team.map((d) => [`${DECKERS[d].short} is on ${NAME[d]} 6`, g.who[d].at === d + '6'])],
    *setup(g) { g.hackRule = true; g.hackAside = true; for (const id of g.all()) g.bounce(id) },
    *first(g) { g.hackJump() },
    now: (g) => g.hackAside || g.all().some((id) => g.s[id].hack),
    asks: () => true,
    firstText: 'HackMan clears your space and throws you somewhere random.',
    why: ['the HackMan is beaten, and the network is yours.', 'the final objective was not met.'],
  },
}
