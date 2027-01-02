// What each machine (SMC card) does. Names, pictures and spawn numbers are in data.js; g is the Game (engine.js).
// about: its rules in our words. turn: how a turn starts, for How to play. setup: its first Sparks. start / end: start-of-turn and end-of-turn effects.
// space: where on the rolled server a Spark spawns (the black die is not rolled; null if it can't). here: the server is the one you are on, no die. spots: where the start-of-turn Spark may go, startText: the same in words. starts: how many Sparks its setup takes on this network.
// greenSetup, greenSafe, still, clumps, trade, strict: see where the engine asks for them.
import { NAME } from './data.js'

const sparks = (s) => s.b + s.w
const smc = (s) => sparks(s) > 0 || !!s.gd
const progs = (s) => s.p.b + s.p.g + s.p.y + s.p.r
const name = (i) => `${NAME[i[0]]} ${i[1]}`
/** The first of the spaces with the fewest. */
const fewest = (ids, n) => ids.reduce((a, b) => (a && n(a) <= n(b) ? a : b), null)

export const MACHINES = {
  alpha: {
    about: 'Each turn starts with a Spark on your own space. In the copper cycle no others spawn, so this is the one to learn with.',
    turn: 'Alpha-Moby puts a Spark on your space. From the silver card on, another lands somewhere random.',
    *setup(g) { for (const id of g.on('p')) yield* g.spark(id); for (const d of g.team) yield* g.spark(d + '6') },
    spots: (g) => g.spots(g.active),
    startText: 'Alpha-Moby puts a Spark wherever you are then.',
    *start(g) { yield* g.mine('Alpha-Moby puts a Spark on the space of one of them.'); const { at } = g.who[g.active]; g.say(`Alpha-Moby puts a Spark on ${at}.`); yield* g.spark(at) },
  },
  spider: {
    about: 'New Sparks spread out to the emptiest space of a random server. At the end of each turn, a space loses its Programs and its Installation if every space next to it has a Spark or a Guardian. Its Sparks don’t move when a cycle ends.',
    turn: 'new Sparks land on a random server, on the space with the fewest Sparks.',
    still: true,
    *setup(g) { for (const id of g.on('p')) yield* g.spark(id); for (const d of g.team) for (const k of [1, 3, 5]) yield* g.spark(d + k) },
    space: (g, t) => fewest(g.on(t).filter((i) => !g.s[i].gd), (i) => sparks(g.s[i])),
    /** Spaces that are caught in the web now. */
    caught: (g) => g.all().filter((i) => (progs(g.s[i]) || g.s[i].i) && g.adj[i].every((x) => smc(g.s[x]))),
    endAsks: (g) => MACHINES.spider.caught(g).length > 0, // with nothing caught, going first is only good for you
    *end(g) {
      for (const i of MACHINES.spider.caught(g)) { // all at once: what is removed never changes who is caught
        const s = g.s[i]
        const n = progs(s)
        g.say(`Spider’s web closes around ${i}: ${[n ? `${n} Program${n > 1 ? 's' : ''}` : '', s.i ? 'the Installation' : ''].filter(Boolean).join(' and ')} gone.`)
        s.p = { b: 0, g: 0, y: 0, r: 0 }
        s.i = null
        g.hot.push(i)
      }
    },
  },
  glom: {
    about: 'Your first Programs are all green. New Sparks land on a random server, on the space with the fewest green Programs. At the end of each turn, on the server you are on, all Sparks on the lowest space that has any (1 to 5) go one space up. The SMC Attack can’t remove green Programs.',
    turn: 'new Sparks land on a random server, on the space with the fewest green Programs.',
    greenSetup: true,
    greenSafe: true,
    *setup(g) {
      for (const id of g.all()) if (id[1] % 2 === 0 && g.open(id)) yield* g.spark(id)
      for (const id of g.on('p')) if (!sparks(g.s[id])) yield* g.spark(id)
    },
    space: (g, t) => fewest(g.on(t), (i) => g.s[i].p.g),
    endAsks: () => true,
    *end(g) {
      yield* g.mine('Glom moves Sparks up on the server of one of them.', true)
      const t = g.who[g.active].at[0]
      const k = [1, 2, 3, 4, 5].find((n) => sparks(g.s[t + n]))
      if (!k) return
      const from = t + k
      const to = t + (k + 1)
      const s = g.s[from]
      const there = g.s[g.lands(to)]
      g.say(`Glom moves the Sparks on ${from} up to ${to}.`)
      // both colours: the first one may make the Guardian that the other one sets off
      const first = s.b && s.w && (there.gd || sparks(there) === 2) ? (yield { t: 'piece', from: [`${from}:sb`, `${from}:sw`], src: from, title: 'Glom: which Spark goes first?', body: `They go to ${name(to)}, one by one.` }).slice(-1) : 'b'
      const [b, w] = ['b'.repeat(s.b), 'w'.repeat(s.w)]
      // only the ones that were there: a Spark that an explosion throws back stays
      for (const c of first === 'w' ? w + b : b + w) if (s[c]) yield* g.shove(from, `s${c}`, to)
    },
  },
  viking: {
    about: 'It starts with 2 Sparks on every space 5 at the edge. A new Spark that would land on an empty space joins the Sparks next to it instead, on the highest number. If two spaces share that number, each gets one. Explosions while it spawns only reach odd numbers.',
    turn: 'new Sparks land on random spaces, but they join other Sparks next to them if they can.',
    clumps: true,
    *setup(g) {
      for (const k of [2, 4]) for (const t of 'bgyrp') yield* g.spark(t + k)
      for (const t of 'bgyrp') if (g.open(t + 5)) { yield* g.spark(t + 5); yield* g.spark(t + 5) }
    },
  },
  logi: {
    about: 'It rolls no dice. New Sparks are white, and land on the server you are on: on the space with the fewest red Programs and no Guardian, the highest number if there are more. So you can steer them. It has two copper cycles.',
    turn: 'new white Sparks land on the server you are on, on the space with the fewest red Programs.',
    here: true,
    starts: (adj) => 3 + 2 * Object.values(adj).filter((a) => a.length === 6).length,
    *setup(g) {
      for (const id of g.all()) if (!g.open(id)) { yield* g.spark(id); yield* g.spark(id) }
      for (const k of [1, 3, 5]) yield* g.spark('p' + k)
    },
    space: (g, t) => fewest(g.on(t).reverse().filter((i) => !g.s[i].gd), (i) => g.s[i].p.r),
  },
  sentinel: {
    about: 'Miss any objective and you lose at once. New Sparks land on the server you are on. When it attacks there are no fights: each red Program takes 1 Spark with it, and red on a space with a Guardian is just lost. It has two copper and two silver cycles.',
    turn: 'new Sparks land on a random space of the server you are on.',
    here: true,
    trade: true,
    strict: true,
    starts: (adj) => Object.keys(adj).reduce((n, i) => n + (adj[i].length === 6 ? 0 : { y: 2, r: 2, p: 1 }[i[0]] ?? 0), 0),
    attackText: 'Each red Program took 1 Spark with it, but red beside a Guardian was lost. Then it wiped out the other Programs sharing a space with it.',
    *setup(g) {
      for (const t of 'yr') for (const id of g.on(t)) if (g.open(id)) { yield* g.spark(id); yield* g.spark(id) }
      for (const id of g.on('p')) if (g.open(id)) yield* g.spark(id)
    },
  },
  mother: {
    about: 'It starts with Sparks all over the middle of the network. Each turn starts with a Spark on your own space 6, wherever you are, so you can’t stay away from home for long. It has two silver cycles.',
    turn: 'Mother puts a Spark on your space 6. From the second turn of the game on, others land somewhere random.',
    *setup(g) {
      for (const id of g.on('p')) yield* g.spark(id)
      for (const id of g.all()) if (id[0] !== 'p' && g.adj[id].some((x) => x[0] === 'p')) yield* g.spark(id)
      for (const id of g.all()) if (!g.open(id) && !g.s[id].b) yield* g.spark(id)
    },
    spots: (g) => [g.active + '6'],
    startText: 'Mother puts a Spark on your space 6.',
    *start(g) { const at = g.active + '6'; g.say(`Mother puts a Spark on ${at}.`); yield* g.spark(at) },
  },
}
