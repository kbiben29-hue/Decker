// The rules of Deckers, with nothing about the screen in here. The whole game is one generator: it stops at every choice (an "ask"),
// and goes on with the answer. Same setup + same answers = same game, so a saved game is just the list of answers, and undo takes one off.
import { ADVANCED, ALTERNATES, CARDS, COLORS, DECKERS, FIRST_NET, LEVELS, NAME, OBJECTIVES, SMCS, TILES } from './data.js'
import { MACHINES } from './machines.js'
import { PLAY } from './objectives.js'

export const SPARKS = 25
export const GUARDIANS = 5
const NONE = { b: 0, g: 0, y: 0, r: 0, sb: 0, sw: 0 }
class Lost extends Error {}

// ------------------------------------------------------------ paying
/** Can these symbols pay this cost? Purple stands for anything, and any 3 symbols left over make 1 purple. */
export function pays(sym, cost) {
  const n = (s, c) => [...s].filter((x) => x === c).length
  let short = Math.max(0, n(cost, 'p') - n(sym, 'p'))
  let purple = Math.max(0, n(sym, 'p') - n(cost, 'p'))
  let over = 0
  for (const c of COLORS) {
    const d = n(sym, c) - n(cost, c)
    if (d < 0) short -= d
    else over += d
  }
  return short <= purple + Math.floor(over / 3)
}
/** The most of one colour these symbols can make. */
export function most(sym, c) {
  let k = 0
  while (pays(sym, c.repeat(k + 1))) k++
  return k
}
export const symbols = (ids, action) => ids.map((id) => CARDS[id].s + (CARDS[id].with === 'upgrade' && action === 'upgrade' ? 'p' : '')).join('')

// ------------------------------------------------------------ the network
export function network(net) {
  const sp = {}
  for (const t in net) for (const k in TILES[t]) sp[t + k] = { c: net[t][0] + TILES[t][k][0], h: net[t][1] + TILES[t][k][1] }
  const ids = Object.keys(sp)
  const adj = {}
  for (const a of ids) adj[a] = ids.filter((b) => touch(sp[a], sp[b]))
  return { sp, adj }
}
const touch = (a, b) => (a.c === b.c && Math.abs(a.h - b.h) === 2) || (Math.abs(a.c - b.c) === 1 && Math.abs(a.h - b.h) === 1)
/** Where this server tile can go, by the setup rules: at least two of its spaces touch the others. Not bigger than a phone can show. */
export function fits(net, t) {
  const have = Object.values(network(net).sp)
  const out = []
  for (let c = -12; c <= 12; c++) for (let h = -16; h <= 16; h++) {
    const mine = Object.values(TILES[t]).map(([x, y]) => ({ c: c + x, h: h + y }))
    if ((mine[0].c + mine[0].h + have[0].c + have[0].h) % 2) continue
    if (mine.some((m) => have.some((o) => o.c === m.c && o.h === m.h))) continue
    if (mine.filter((m) => have.some((o) => touch(m, o))).length < 2) continue
    const all = [...mine, ...have]
    const w = Math.max(...all.map((s) => s.c)) - Math.min(...all.map((s) => s.c))
    const hh = Math.max(...all.map((s) => s.h)) - Math.min(...all.map((s) => s.h))
    if (w <= 8 && hh <= 12) out.push([c, h])
  }
  return out
}
/** Are all these tiles joined together? */
function joined(net) {
  const { adj } = network(net)
  const seen = new Set([Object.keys(adj)[0]])
  for (const i of seen) for (const n of adj[i]) seen.add(n)
  return seen.size === Object.keys(adj).length
}
/** A random network: each tile after the first has at least two of its spaces touching what is there. closed: with a space that is not at the edge. */
export function randomNet(rnd, closed = false) {
  const order = ['b', 'g', 'p', 'r', 'y']
  for (let i = 4; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]] }
  const net = { [order[0]]: [0, 0] }
  for (const t of order.slice(1)) {
    const to = fits(net, t)
    if (!to.length) return randomNet(rnd, closed)
    net[t] = to[Math.floor(rnd() * to.length)]
  }
  return closed && !Object.values(network(net).adj).some((a) => a.length === 6) ? randomNet(rnd, closed) : net
}

// ------------------------------------------------------------ the game
export const programs = (s) => COLORS.reduce((n, c) => n + s.p[c], 0)
export const sparks = (s) => s.b + s.w
export const smc = (s) => sparks(s) > 0 || !!s.gd
const sorted = (ids) => [...ids].sort()

export class Game {
  /** setup: { deckers: ['r'], alt?: the colours that play their other Decker, smc: 'alpha', random: false, seed: 1, copper?, silver?, gold?: an objective or 'random', dice?: [..] } */
  constructor(setup, answers = []) {
    this.setup = setup
    this.answers = []
    let s = setup.seed >>> 0
    this.rnd = () => {
      s = (s + 0x6d2b79f5) | 0
      let t = Math.imul(s ^ (s >>> 15), 1 | s)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
    this.fixed = [...(setup.dice ?? [])]
    this.smc = SMCS[setup.smc ?? 'alpha']
    this.rules = MACHINES[setup.smc ?? 'alpha']
    this.spawning = false // in a Spawn step
    this.cycles = [...this.smc.cycles]
    if (setup.copper) this.cycles[0] = setup.copper === 'random' ? this.shuffle(Object.keys(OBJECTIVES).filter((k) => !OBJECTIVES[k].level))[0] : setup.copper
    if (setup.silver) { this.cycles[1] = null; this.cycles[1] = setup.silver === 'random' ? this.drawSilver() : setup.silver }
    if (setup.gold) this.cycles[2] = setup.gold === 'random' ? this.shuffle(Object.keys(OBJECTIVES).filter((k) => OBJECTIVES[k].level === 2))[0] : setup.gold
    // a second copper or silver cycle has a random card
    this.smc.count?.forEach((n, l) => { for (let k = 1; k < n; k++) this.cycles.splice(this.cycles.findLastIndex((x) => OBJECTIVES[x].level <= l) + 1, 0, this.drawCard(l)) })
    this.net = FIRST_NET
    // a random network is drawn again if the machine's first Sparks would (nearly) empty the supply: that game would be over in setup
    if (setup.random) do this.net = randomNet(this.rnd, this.cycles.includes('garbage')); while (this.rules.starts?.(network(this.net).adj) > SPARKS - 4)
    Object.assign(this, network(this.net))
    this.s = {}
    for (const id in this.sp) this.s[id] = { p: { b: 0, g: 0, y: 0, r: 0 }, i: null, b: 0, w: 0, cap: [], gd: null, hack: false }
    this.team = setup.deckers
    /** Who plays each colour. */
    this.cast = Object.fromEntries(Object.keys(DECKERS).map((d) => [d, setup.alt?.includes(d) ? ALTERNATES[d] : DECKERS[d]]))
    this.who = {} // the Techno Twins: at is the one you use now, other is where the other one is
    for (const d of this.team) this.who[d] = { at: d + '6', hand: [], deck: this.shuffle(DECKERS[d].deck), discard: [], turns: 0, ...(this.is(d, 'The Twins') ? { other: d + '6', twin: 2 } : {}) }
    this.onCard = { ...NONE } // Programs, and black and white Sparks, on the objective card
    this.out = { ...NONE } // out of the game for good
    this.acting = false // in an Action step
    this.palace = null // the Hacker's Palace: { at, stack: colours of its Installations }
    this.swarm = null // the Swarm Server
    this.trojan = null // the Trojan Horse: { at, start, stack: colours still on it }. Two Sparks are in it too.
    this.queue = [] // the Message Queue
    this.again = false // play this cycle once more
    this.updeck = this.shuffle(ADVANCED)
    this.area = this.updeck.splice(0, 4)
    this.gone = []
    this.cycle = 0
    this.phase = 'setup'
    this.active = this.team[0]
    this.log = []
    this.hot = []
    this.roll = null
    this.revealed = []
    this.bonus = ''
    this.over = null
    this.run = this.play()
    this.step()
    for (const a of answers) if (!this.over) { const e = this.answer(a); if (e) throw new Error(`bad save: ${e}`) }
  }
  step(x) {
    try {
      const r = this.run.next(x)
      this.ask = r.done ? { t: 'over' } : r.value
    } catch (e) {
      if (!(e instanceof Lost)) throw e
      this.over = { won: false, why: e.message }
      this.say(`Game over: ${e.message}`)
      this.ask = { t: 'over' }
    }
  }
  /** Answer the question on the table. Returns why not, or null. */
  answer(x) {
    const no = this.check(x)
    if (no) return no
    this.hot = []
    this.answers.push(x)
    this.step(x)
    return null
  }
  check(x) {
    const a = this.ask
    if (a.t === 'main') return this.cannot(x)
    if (a.t === 'ok') return null
    if (a.t === 'over') return 'The game is over.'
    if (x === 'done') return a.done ? null : 'Choose one first.'
    if (a.t === 'move') return this.cannotMove(a, x)
    return a.from.includes(x) ? null : 'Not that one.'
  }

  // ---------------------------------------------------------- small things
  is(d, name) { return this.team.includes(d) && this.cast[d].short === name }
  /** Where the avatars of this Decker are: one space, or two for the Twins. */
  spots(d) { const w = this.who[d]; return w.other ? [w.at, w.other] : [w.at] }
  /** The pictures: who-r or who-r2, and the face of the avatar you use or of the other Twin. */
  pic(d) { return this.setup.alt?.includes(d) ? d + '2' : d }
  face(d, other = false) { const w = this.who[d]; return w.twin ? d + (other ? 5 - w.twin : w.twin) : this.pic(d) }
  swap(d) { const w = this.who[d]; [w.at, w.other, w.twin] = [w.other, w.at, 5 - w.twin] }
  /** Something happens on your space (or server): with the Twins apart, you choose on whose. */
  *mine(why, server = false) {
    const w = this.who[this.active]
    if (!w.other || w.at === w.other || (server && w.at[0] === w.other[0])) return
    if ((yield { t: 'space', from: [w.at, w.other], title: 'Which Twin?', body: why }) !== w.at) this.swap(this.active)
  }
  /** A server rolled when it can be asked whose server a 6 is. */
  *aServer(why) {
    const k = this.die()
    if (k === 6) yield* this.mine(`The server die shows a 6, which means your own server. ${why}`, true)
    return k === 6 ? this.who[this.active].at[0] : 'bgyrp'[k - 1]
  }
  say(t) { this.log.push(t) }
  die() { return this.fixed.length ? this.fixed.shift() : 1 + Math.floor(this.rnd() * 6) }
  server() { const k = this.die(); return k === 6 ? this.who[this.active].at[0] : 'bgyrp'[k - 1] }
  shuffle(a) { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(this.rnd() * (i + 1)); [r[i], r[j]] = [r[j], r[i]] } return r }
  drawCard(level) { return this.shuffle(Object.keys(OBJECTIVES).filter((k) => OBJECTIVES[k].level === level && !this.cycles.includes(k)))[0] }
  drawSilver() { return this.drawCard(1) }
  on(t) { return [1, 2, 3, 4, 5, 6].map((k) => t + k) }
  all() { return Object.keys(this.s) }
  open(id) { return this.adj[id].length < 6 }
  left(c) {
    const pair = { b: 'bg', g: 'bg', y: 'yr', r: 'yr' }[c]
    return 15 - [...pair].reduce((n, k) => n + this.onCard[k] + this.out[k], 0) - (this.trojan?.stack.filter((k) => pair.includes(k)).length ?? 0) - this.all().reduce((n, id) => n + [...pair].reduce((m, k) => m + this.s[id].p[k] + this.s[id].cap.filter((x) => x === k).length, 0), 0)
  }
  instLeft(c) { return 5 - this.all().filter((id) => this.s[id].i === c).length - (c === 'y' && this.all().some((id) => this.s[id].hack) ? 1 : 0) - (this.palace?.stack.filter((k) => k === c).length ?? 0) }
  sparkLeft() { return SPARKS - this.onCard.sb - this.onCard.sw - this.out.sb - this.out.sw - (this.trojan ? 2 : 0) - this.all().reduce((n, id) => n + sparks(this.s[id]), 0) }
  guardLeft() { return GUARDIANS - this.all().filter((id) => this.s[id].gd).length }
  /** A white Guardian, or any Guardian while the HackMan card is out: avatars stay out. */
  denies(id) { const g = this.s[id].gd; return g === 'w' || (!!g && this.hackRule) }
  *place(id, c) {
    if (this.left(c) < 1 || this.s[id].p[c] >= 3) return false
    this.s[id].p[c]++
    this.hot.push(id)
    if (this.s[id].w) yield* this.capture(id)
    return true
  }
  *capture(id) {
    const s = this.s[id]
    while (s.w > s.cap.length) {
      const from = this.pieces(id, false)
      if (!from.length) return
      const c = (from.length > 1 ? yield { t: 'piece', from, src: id, title: 'A white Spark captures a Program', body: 'Which one does it take?' } : from[0]).split(':')[1]
      s.p[c]--
      s.cap.push(c)
      this.say(`A white Spark captures a ${NAME[c]} Program on ${id}.`)
    }
  }
  /** Null & Void: Sparks removed in an Action step go on the card. */
  void(b, w) { if (this.acting && this.card.key === 'void') { this.onCard.sb += b; this.onCard.sw += w } }
  /** And Programs removed in the SMC Attack. Captured ones don't count as Programs. */
  voidProg(c, n) { if (this.phase === 'smc' && this.card.key === 'void') this.onCard[c] += n }
  unspark(id) {
    const s = this.s[id]
    if (s.b) { s.b--; this.void(1, 0) }
    else if (s.w) { s.w--; this.void(0, 1); if (s.cap.length > s.w) s.cap.pop() }
    this.hot.push(id)
  }
  /** Remove 1 Spark: with both colours there, which one? */
  *takeSpark(id) {
    const s = this.s[id]
    const white = s.b && s.w && (yield { t: 'piece', from: [`${id}:sb`, `${id}:sw`], src: id, title: 'Remove which Spark?', body: 'There is a black and a white one.' }).endsWith('sw')
    if (!white) return this.unspark(id)
    s.w--
    this.void(0, 1)
    if (s.cap.length > s.w) s.cap.pop()
    this.hot.push(id)
  }
  /** 1 Program from the supply on one of these spaces, your choice. */
  *putProgram(c, ids, title, more = '') {
    const from = ids.filter((i) => this.s[i].p[c] < 3)
    if (!from.length || this.left(c) < 1) return
    const id = yield { t: 'space', from, title, body: `Tap a space for a ${NAME[c]} Program.${more}` }
    yield* this.place(id, c)
    this.say(`A ${NAME[c]} Program goes on ${id}.`)
  }
  /** All the Programs of one colour on the objective card go to the network, as colour `to`. */
  *fromCard(c, to, ids, title) {
    while (this.onCard[c]) { const n = --this.onCard[c]; yield* this.putProgram(to, ids, title, n ? ` ${n} more after this.` : '') }
  }
  *putInst(c, ids, title) {
    const from = ids.filter((i) => !this.s[i].i)
    if (!from.length || this.instLeft(c) < 1) return
    const id = yield { t: 'space', from, title, body: `Tap a space for a ${NAME[c]} Installation.` }
    this.s[id].i = c
    this.hot.push(id)
    this.say(`A ${NAME[c]} Installation goes on ${id}.`)
  }
  /** Sparks you spread yourself: needs are [{ from: spaces, n }]. Spaces with no choice left go last, like any others. */
  *sparksFree(needs, title, col = 'b') {
    const rest = needs.filter((x) => x.n > 0)
    while (rest.some((x) => x.from.length > 1)) {
      const total = rest.reduce((n, x) => n + x.n, 0)
      const id = yield { t: 'space', from: [...new Set(rest.flatMap((x) => x.from))], title, body: `You choose where the Sparks go: ${total} to place. A third one on a space makes a Guardian.` }
      const x = rest.filter((y) => y.from.includes(id)).sort((a, b) => a.from.length - b.from.length)[0]
      if (!--x.n) rest.splice(rest.indexOf(x), 1)
      yield* this.spark(id, col)
    }
    yield* this.sparksOn(rest.flatMap((x) => Array(x.n).fill(x.from[0])), title, col)
  }
  /** Where a Spark sent here ends up. */
  lands(id) { return this.phase === 'command' && this.card?.key === '404' && id[1] === '6' ? id[0] + '4' : id }
  /** One Spark enters. Transformation and Explosion happen at once, before anything else. held: the Program a white Spark brings with it. */
  *spark(id, col = 'b', held = null, depth = 0) {
    if (depth > 300) throw new Lost('a chain of explosions overran the network.')
    const at = this.lands(id)
    if (at !== id) this.say(`404 Not Found sends the Spark to ${at}.`)
    const s = this.s[at]
    const join = this.joins(at)
    if (join.length) {
      this.say(`Viking sends the Spark from ${at} to ${join.join(' and ')}.`)
      return yield* this.sparksOn(join, 'Viking', col, false, depth + 1)
    }
    if (this.sparkLeft() < 1) throw new Lost('there are no Sparks left to place.')
    if (at === this.angel) {
      const to = yield { t: 'space', from: [at, ...this.adj[at]], src: at, title: 'A Spark is about to land on Angel', body: `Tap a space next to her to send it there, or her own space to let it come.${s.gd ? ' On her space it sets off an explosion.' : sparks(s) === 2 ? ' On her space it makes a Guardian.' : ''}` }
      if (to !== at) { this.say(`Angel sends the Spark on to ${to}.`); return yield* this.spark(to, col, held, depth + 1) }
    }
    this.hot.push(at)
    if (s.gd) {
      this.say(`Explosion on ${at}!`)
      this.void(+(col === 'b'), +(col === 'w'))
      // a Guardian next to this one explodes too, which sets this one off again: that never ends well, whatever the order
      const to = this.clumping ? this.adj[at].filter((i) => i[1] % 2) : this.adj[at]
      const back = !this.clumping || at[1] % 2 === 1
      const near = (i) => i === this.angel || this.adj[i].includes(this.angel) // Angel may turn a Spark away in time
      const lost = back && to.some((i) => this.s[this.lands(i)].gd) && ![at, ...to].some(near)
      return yield* this.sparksOn(to, `Explosion on ${NAME[at[0]]} ${at[1]}`, col, lost, depth + 1)
    }
    if (this.palace?.at === at) return this.feed(col)
    s[col]++
    if (held) s.cap.push(held)
    if (sparks(s) >= 3) { this.say(`3 Sparks on ${at} become a Guardian.`); this.guardian(at, s.w ? 'w' : 'b') }
    else if (s.w) yield* this.capture(at)
  }
  /** Where Angel Nitrate stands. */
  get angel() { return this.is('r', 'Angel') ? this.who.r.at : null }
  /** Viking's rules, which only count in the Spawn step. */
  get clumping() { return this.spawning && !!this.rules.clumps }
  /** Viking: a Spark for an empty space goes to the highest-numbered space next to it that has Sparks (each of them, if that is a tie). */
  joins(at) {
    if (!this.clumping || smc(this.s[at])) return []
    const near = this.adj[at].filter((i) => sparks(this.s[i]))
    const top = Math.max(...near.map((i) => +i[1]))
    return sorted(near.filter((i) => +i[1] === top))
  }
  /** The Hacker's Palace takes a Spark off its space, for 1 red Installation on the stack. None left: that was its last one. */
  feed(col) {
    const { at, stack } = this.palace
    this.void(+(col === 'b'), +(col === 'w'))
    if (this.instLeft('r') > 0) { stack.push('r'); return this.say(`The Hacker’s Palace removes the Spark on ${at}.`) }
    this.palace = null
    this.say(`The Hacker’s Palace removes the Spark on ${at}. No red Installation is left for it, so it is gone.`)
  }
  /** Can the order of these Sparks change anything? Only if one explodes, or the supply runs out unless a Transformation gives some back first. */
  orderMatters(ids) {
    if (new Set(ids).size < 2) return false
    if (this.clumping && ids.some((i) => !smc(this.s[i]) && this.adj[i].some((x) => ids.includes(x) || sparks(this.s[x])))) return true // where it goes depends on the others
    const n = {}
    for (const i of ids) { const at = this.lands(i); n[at] = (n[at] ?? sparks(this.s[at])) + 1 }
    if (this.angel in n) for (const i of this.adj[this.angel]) n[i] = (n[i] ?? sparks(this.s[i])) + 1 // she may send one there
    const all = Object.keys(n)
    return all.some((i) => this.s[i].gd || n[i] > 3) || (this.sparkLeft() < ids.length && all.some((i) => n[i] === 3 || this.palace?.at === i))
  }
  /** 1 Spark on each of these, in the order you choose. */
  *sparksOn(ids, title, col = 'b', any = false, depth = 0) {
    const rank = (i) => { const s = this.s[this.lands(i)]; return s.gd ? 2 : sparks(s) === 2 ? 0 : 1 }
    const rest = [...ids]
    while (rest.length) {
      let id = null
      if (!any && this.orderMatters(rest)) {
        id = yield { t: 'space', from: [...new Set(rest)], done: 'Any order', title, body: `A Spark goes on each glowing space, and the order matters. Which is next? ${this.sparkLeft()} Sparks left in the supply.` }
        if (id === 'done') { any = true; id = null }
      }
      id ??= [...rest].sort((a, b) => rank(a) - rank(b))[0]
      rest.splice(rest.indexOf(id), 1)
      yield* this.spark(id, col, null, depth)
    }
  }
  guardian(id, col, hack = false) {
    const s = this.s[id]
    this.void(s.b, s.w)
    if (this.palace?.at === id) { this.palace = null; this.say('The Guardian destroys the Hacker’s Palace.') }
    Object.assign(s, { p: { b: 0, g: 0, y: 0, r: 0 }, i: null, b: 0, w: 0, cap: [], gd: null, hack: false })
    if (this.guardLeft() < 1) {
      // the HackMan is then built from a Guardian on the network
      const spare = hack && this.all().find((i) => this.s[i].gd && i !== id)
      if (!spare) throw new Lost('there are no Guardians left to place.')
      this.s[spare].gd = null
      this.hot.push(spare)
    }
    s.gd = col
    s.hack = hack
    this.hot.push(id)
    this.bounce(id)
  }
  /** Avatars that cannot stay there go to a random space. */
  bounce(id) {
    if (!this.denies(id)) return
    for (const d of this.team) {
      const w = this.who[d]
      for (const a of w.other ? ['at', 'other'] : ['at']) {
        let k = 0
        while (this.denies(w[a]) && k++ < 200) {
          w[a] = this.server() + this.die()
          if (!this.denies(w[a])) this.say(`${w.other ? 'A Twin' : this.cast[d].short} is thrown to ${w[a]}.`)
        }
        this.hot.push(w[a])
      }
    }
  }
  clearSmc(id) { const s = this.s[id]; if (s.hack) this.say('The HackMan is gone!'); this.void(s.b, s.w); Object.assign(s, { b: 0, w: 0, cap: [], gd: null, hack: false }); this.hot.push(id) }

  /** Who holds a card in hand. */
  holder(id) { return this.team.find((d) => this.who[d].hand.includes(id)) }
  /** Cards in any hand with this Interrupt. */
  interrupts(kind) { return this.team.flatMap((d) => this.who[d].hand.filter((id) => CARDS[id].int === kind)) }
  toss(id) { const d = this.holder(id); const w = this.who[d]; w.hand = w.hand.filter((i) => i !== id); w.discard.push(id); this.say(`${this.cast[d].short} interrupts with ${CARDS[id].n}.`) }
  /** Cards that could be discarded to help pay for an action made with these cards. */
  helpers(c) { return [...this.interrupts('add').filter((id) => this.holder(id) !== this.active), ...this.interrupts('double').filter((id) => !c.includes(id))] }
  /** All the commands an action has: its cards, Root Access, and help: [[Interrupt card, the card it doubles?]]. */
  commands(x) {
    const help = x.help ?? []
    return symbols([...x.c, ...help.map((h) => h[1]).filter(Boolean)], x.a) + 'p'.repeat(help.filter((h) => !h[1]).length) + this.bonus
  }
  cannotHelp(x, c) {
    const help = x.help ?? []
    if (!Array.isArray(help) || !help.every(Array.isArray)) return 'Not that one.'
    if (!help.length) return null
    if (x.a === 'execute') return 'Extra commands do nothing for an Execute.'
    const can = this.helpers(c)
    if (new Set(help.map((h) => h[0])).size !== help.length || help.some((h) => !can.includes(h[0]))) return 'That card cannot interrupt now.'
    const on = help.filter((h) => CARDS[h[0]].int === 'double').map((h) => h[1])
    if (on.some((id) => !c.includes(id)) || new Set(on).size !== on.length) return 'Choose a played card to double, each one once.'
    return help.some((h) => CARDS[h[0]].int === 'add' && h[1]) ? 'Not that one.' : null
  }
  /** One Infect with no cards: the SMC Attack. */
  infect(id, paid = 0) { return this.settle(this.battle(id, paid)) }
  /** The two dice and what is added. */
  battle(id, paid = 0) {
    const s = this.s[id]
    const near = this.adj[id].map((a) => this.s[a])
    const red = this.die()
    const black = this.die()
    const oshin = this.is('r', 'Oshin') && (this.who.r.at === id || this.ghost === id) ? 1 : 0
    const us = [['red die', red], ['commands', paid], ['red Programs', s.p.r], ['red Installation', s.i === 'r' ? 4 : 0], ['next to it', near.filter((n) => n.i === 'r').length], ['Oshin', oshin]]
    const them = [['black die', black], ['Sparks', sparks(s)], ['Guardian', s.gd ? 4 : 0], ['next to it', near.filter((n) => n.gd).length]]
    const sum = (l) => l.reduce((n, x) => n + x[1], 0)
    return { at: id, red, black, us: us.filter((x, i) => !i || x[1]), them: them.filter((x, i) => !i || x[1]), a: sum(us), b: sum(them) }
  }
  /** What the dice did. */
  settle(r) {
    const { at: id, a, b } = r
    const s = this.s[id]
    const won = a > b
    this.roll = { ...r, won }
    this.say(`Infect on ${id}: ${a} against ${b}. ${won ? 'The space is cleaned.' : 'A red Program is lost.'}`)
    if (won) this.clearSmc(id)
    else { s.p.r--; this.voidProg('r', 1) }
    this.hot.push(id)
    return won
  }

  // ---------------------------------------------------------- what can be done
  /** Where this Decker could act from as a ghost. */
  ghosts() {
    const d = this.active
    const at = this.who[d].at
    const s = this.s[at]
    const to = new Set()
    if (s.i === 'g') this.on(at[0]).forEach((x) => to.add(x))
    if (d === 'g' && this.is(d, 'Monty') && (s.i === 'g' || s.p.g)) {
      for (const id of this.all()) if (this.s[id].i || this.on(id[0]).some((x) => this.s[x].i === 'g')) to.add(id)
    }
    to.delete(at)
    return sorted(to)
  }
  uploadCost(c, at) {
    const s = this.s[at]
    if (s.i === c && (c === 'r' || c === 'y')) return 1
    return c === 'y' && this.active === 'y' && this.is('y', 'Tilda') ? 2 : 3
  }
  /** Why an action cannot be done with these cards (null: it can). x: { a, c: [card ids], at?: ghost space, col?, up? } */
  cannot(x) {
    if (!x || typeof x !== 'object') return 'Choose an action.'
    const me = this.who[this.active]
    if (x.a === 'end') {
      const keep = [].concat(x.keep ?? [])
      if (new Set(keep).size !== keep.length || keep.some((id) => !me.hand.includes(id))) return 'That card is not in your hand.'
      if (keep.length > this.keeps()) return `You can keep ${this.keeps()} card${this.keeps() > 1 ? 's' : ''}.`
      return keep.length && me.turns === 2 ? 'You cannot keep a card on your last turn of the cycle.' : null
    }
    if (x.a === 'twin') return me.other && me.other !== me.at ? null : 'There is no Twin somewhere else.'
    const c = x.c ?? []
    if (!c.length || new Set(c).size !== c.length || c.some((id) => !me.hand.includes(id))) return 'Tap the cards to play first.'
    if (x.at && !this.ghosts().includes(x.at)) return 'You cannot ghost there.'
    const bad = this.cannotHelp(x, c)
    if (bad) return bad
    const at = x.at ?? me.at
    const s = this.s[at]
    const sym = this.commands({ ...x, c })
    const col = x.col
    if (['upload', 'install', 'modify'].includes(x.a) && !COLORS.includes(col)) return 'Choose a colour.'
    switch (x.a) {
      case 'move': return pays(sym, 'b') ? null : 'Moving needs blue.'
      case 'tile':
        if (!this.is(this.active, 'Tokyo')) return 'Only Tokyo Black can do that.'
        if (!pays(sym, 'bb')) return 'Moving the server costs 2 blue.'
        return this.places(at[0]).length ? null : 'This server can’t go anywhere else without cutting the network in two.'
      case 'shift': {
        if (!pays(sym, 'g')) return 'Shifting needs green.'
        return this.pushable(at).length ? null : 'There is nothing to push.'
      }
      case 'infect':
        if (!smc(s)) return 'There is nothing to infect here.'
        if (!s.p.r) return 'You need a red Program on the space.'
        return pays(sym, 'r') ? null : 'Infecting needs red.'
      case 'modify': {
        if (!sparks(s)) return 'There is no Spark here.'
        if (!s.p.y) return 'You need a yellow Program here.'
        const tie = this.on(at[0]).some((id) => this.s[id].i === 'y')
        if (s.p.y < sparks(s) || (s.p.y === sparks(s) && !tie)) return 'You need more yellow Programs than Sparks here.'
        if (this.left(col) < 1 && col !== 'y' && col !== 'r') return 'None of that colour are left.'
        return pays(sym, 'y' + col) ? null : `That costs yellow and ${NAME[col]}.`
      }
      case 'upload': {
        const cost = this.uploadCost(col, at)
        if (smc(s) && cost !== 1) return 'Sparks and Guardians stop you uploading here.'
        if (s.p[col] >= 3) return 'There are already 3 of that colour here.'
        if (this.left(col) < 1) return 'None of that colour are left.'
        return pays(sym, col.repeat(cost)) ? null : `Uploading ${NAME[col]} costs ${cost}.`
      }
      case 'install':
        if (smc(s)) return 'Sparks and Guardians stop you installing here.'
        if (s.p[col] < 3) return `You need 3 ${NAME[col]} Programs here.`
        if (s.i) return 'There is already an Installation here.'
        if (this.instLeft(col) < 1) return 'None of that colour are left.'
        return pays(sym, col) ? null : `Installing costs 1 ${NAME[col]}.`
      case 'upgrade':
        if (!this.area.includes(x.up)) return 'Choose a card to take.'
        if (!c.includes(x.drop)) return 'Choose which played card to give up.'
        if (!pays(sym, CARDS[x.up].cost)) return 'Those cards do not pay for it.'
        return this.card?.key === 'knowledge' && !this.all().some((i) => this.s[i].p[this.active]) ? `You need a ${NAME[this.active]} Program on the network to put on the objective.` : null
      case 'execute':
        if (c.length === 2) {
          const copy = CARDS[c[0]]
          const k = CARDS[c[1]]
          if (!copy.copy || !k.ex || k.reveal) return 'Those cards have nothing to execute together.'
          return this.revealed.includes(c[0]) ? 'Each card can be revealed once a turn.' : this.cannotExecute(k, at, x)
        }
        if (c.length !== 1 || !CARDS[c[0]].ex) return 'That card has nothing to execute.'
        if (this.revealed.includes(c[0])) return 'Each card can be revealed once a turn.'
        return this.cannotExecute(CARDS[c[0]], at, x)
    }
    return 'Choose an action.'
  }
  /** How many cards you may keep at the end of a turn. */
  keeps() { return this.is(this.active, 'Kelly') ? 3 : 1 }
  /** Tokyo Black: other places for this server tile. None if the others only hang together by it. */
  places(t) {
    const { [t]: now, ...rest } = this.net
    return joined(rest) ? fits(rest, t).filter(([c, h]) => c !== now[0] || h !== now[1]) : []
  }
  cannotExecute(k, at, x) {
    const s = this.s[at]
    const no = (b, t) => (b ? null : t)
    switch (k.ex) {
      case 'cowboy': case 'reset': return no(smc(s), 'There is no Spark or Guardian here.')
      case 'spike': return no(sparks(s), 'There is no Spark here.')
      case 'sidekick': return no([at, ...this.adj[at]].some((i) => sparks(this.s[i])), 'There is no Spark in reach.')
      case 'flipHere': return no(programs(s), 'There is no Program here.')
      case 'flipServer': return no(this.on(at[0]).some((i) => programs(this.s[i])), 'There is no Program on this server.')
      case 'flipAny': return no(this.all().some((i) => programs(this.s[i])), 'There are no Programs.')
      case 'exotic': return no(programs(s) >= 2 && !s.i, s.i ? 'There is already an Installation here.' : 'You need 2 Programs here.')
      case 'swap': return no(this.on(at[0]).some((i) => programs(this.s[i])) && this.on(at[0]).some((i) => sparks(this.s[i])), 'You need a Program and a Spark on this server.')
      case 'ping': return no(this.all().some((i) => this.s[i].i), 'There is no Installation.')
      case 'magnet': return no(this.all().some((i) => i !== at && ((this.s[i].i && !s.i && !s.gd) || this.s[i].gd)), 'There is nothing to pull here.')
      case 'scatter': return no(this.all().some((i) => this.s[i].p.g), 'There is no green Program.')
      case 'livewire': return no(this.on(at[0]).some((i) => this.s[i].w), 'There is no white Spark on this server.')
      case 'microbionix': return no(this.on(at[0]).some((i) => sparks(this.s[i])), 'There is no Spark on this server.')
      case 'dataShift': return no(this.adj[at].some((i) => programs(this.s[i])), 'There is no Program next to you.')
      case 'piper': return no(this.all().some((i) => i !== at && programs(this.s[i])), 'There is no Program to fetch.')
      case 'nydam': return no(this.open(at), 'This only works from an open space (one at the edge).')
      case 'root': return no(this.who[this.active].deck.length, 'Your deck is empty.')
      case 'hologate': return no(!x.at, 'Hologate moves your avatar, so it cannot be ghosted.')
    }
    return null
  }
  /** Spaces a Shift can push from: your own, and any with green. */
  pushable(at) { return sorted(this.all().filter((id) => (id === at || this.s[id].p.g || this.s[id].i === 'g') && (programs(this.s[id]) + sparks(this.s[id]) > 0 || this.trojan?.at === id))) }
  pieces(id, sparkToo = true) { const s = this.s[id]; return [...COLORS.filter((c) => s.p[c]), ...(sparkToo && s.b ? ['sb'] : []), ...(sparkToo && s.w ? ['sw'] : [])].map((k) => `${id}:${k}`) }
  cannotMove(a, x) {
    if (!x || !x.to) return 'Tap a space to go to.'
    const from = this.s[a.at]
    const carry = x.carry ?? []
    const n = (k) => carry.filter((c) => c === k).length
    for (const k of new Set(carry)) if ((k === 'sb' ? from.b : k === 'sw' ? from.w : from.p[k] ?? 0) < n(k)) return 'That piece is not here.'
    const okCarry = (l) => l.length <= 3 && l.every((k) => k === l[0] && k[0] !== 's')
    if (!okCarry(carry) && !(this.is(this.active, 'Hettie') && carry.some((_, i) => okCarry(carry.filter((__, j) => j !== i))))) return this.is(this.active, 'Hettie') ? 'Hettie carries 3 of one colour and 1 more.' : 'You can carry up to 3 Programs of one colour.'
    const cost = this.stepCost(a.at, x.to, carry, !!a.ghost)
    if (cost == null) return 'You cannot go there.'
    return cost > a.mp ? 'No movement left for that.' : null
  }
  /** What a step costs: null if it cannot be made. Carried Programs make no Pathway. */
  stepCost(from, to, carry, ghost) {
    if (from === to || !this.s[to]) return null
    if (!ghost && (this.denies(to) || PLAY[this.card?.key]?.bars?.(this, from, to))) return null
    const a = this.s[from]
    if (!this.adj[from].includes(to) && a.i !== 'b') return null
    const blue = (a.i === 'b' || a.p.b > carry.filter((c) => c === 'b').length) && (this.s[to].i === 'b' || this.s[to].p.b > 0)
    return blue ? 0 : 1
  }

  // ---------------------------------------------------------- the game itself
  *play() {
    const green = !!this.rules.greenSetup
    const c = green ? 'g' : 'b'
    if (this.smc !== SMCS.alpha) yield { t: 'ok', img: this.smc.img, title: `The machine: ${this.smc.name}`, body: this.rules.about }
    for (const d of this.team) this.s[d + '6'].p[green ? 'g' : d]++
    yield* this.rules.setup(this)
    for (let k = 5 - this.team.length; k > 0; k--) yield* this.place(yield { t: 'space', from: this.all().filter((i) => this.s[i].p[c] < 3), title: `Place your ${NAME[c]} Programs`, body: `Tap any glowing space: ${k} to go. ${green ? 'Against Glom they are green, and its new Sparks keep away from green.' : 'Blue next to blue makes a free path.'}` }, c)
    for (const d of this.team) this.draw(d)
    for (this.cycle = 0; this.cycle < this.cycles.length; this.cycle++) {
      yield* this.intel()
      this.phase = 'command'
      let first = this.cycle === 0
      for (;;) {
        yield* this.turn(first)
        first = false
        const next = this.team.filter((d) => this.who[d].turns < 3)
        if (!next.length) break
        this.active = next.length === 1 ? next[0] : yield { t: 'who', from: next, title: 'Who goes next?', body: 'Turns can be taken in any order, even two in a row.' }
      }
      if (yield* this.smcPhase()) return
      this.refresh()
      if (this.area.length) {
        const r = yield { t: 'upcards', from: ['all'], done: true, title: 'New upgrade cards?', body: 'You may swap all 4 cards of the upgrade area for new ones.' }
        if (r === 'all') { this.updeck.push(...this.shuffle(this.area)); this.area = this.updeck.splice(0, 4) }
      }
      if (this.again) { this.again = false; this.cycles[this.cycle] = this.drawSilver(); this.cycle-- }
    }
  }
  draw(d) { const w = this.who[d]; w.hand.push(...w.deck.splice(0, 5)) }
  *intel() {
    this.phase = 'intel'
    const key = this.cycles[this.cycle]
    this.card = { key, ...OBJECTIVES[key] }
    this.say(`— Cycle ${this.cycle + 1}: ${this.card.name} (${LEVELS[this.card.level]}) —`)
    yield { t: 'ok', img: this.card.img, title: `Cycle ${this.cycle + 1}${this.cycles.length > 3 ? ` of ${this.cycles.length}` : ''}: ${this.card.name}`, body: `${this.goalText()}${this.rules.strict && !PLAY[key].repeats && this.card.level < 2 ? ` Against ${this.smc.name} you must not miss it.` : ''}` }
    if (PLAY[key].setup) yield* PLAY[key].setup(this)
    if (this.team.length > 1) this.active = yield { t: 'who', from: this.team, title: 'Who goes first?', body: '' }
  }
  goalText() { return PLAY[this.card.key].text(this.team) }
  /** Is the goal met right now? Also what is done of it, for the screen. */
  goal() {
    if (!this.card) return { met: false, parts: [] }
    const parts = PLAY[this.card.key].parts(this)
    return { met: parts.every((p) => p[1]), parts }
  }
  *turn(first) {
    const d = this.active
    const me = this.who[d]
    this.roll = null
    this.revealed = []
    this.bonus = ''
    this.say(`${this.cast[d].short}: turn ${me.turns + 1} of 3.`)
    // start of turn: everything that happens then, in the order you choose
    const todo = this.rules.start ? { [this.smc.img]: () => this.rules.start(this) } : {}
    const o = PLAY[this.card.key]
    if (o.first && (!o.now || o.now(this))) todo[this.card.img] = () => o.first(this)
    const from = Object.keys(todo)
    while (from.length) {
      const k = from.length > 1 && o.asks(this) ? yield { t: 'first', from: [...from], title: 'What happens first?', body: `Tap a card. ${o.firstText} ${this.rules.startText}` } : from[0]
      from.splice(from.indexOf(k), 1)
      yield* todo[k]()
    }
    // spawn
    if (!first && !o.noSpawn) {
      const [b, w] = this.smc.spawn[this.card.level]
      this.spawning = true
      for (let k = 0; k < b + w; k++) {
        const only = o.spawn?.(this)
        const fixed = !!only || !!this.rules.here
        if (!only && this.rules.here) yield* this.mine('A new Spark lands on the server of one of them.', true)
        const t = only ?? (this.rules.here ? this.who[d].at[0] : yield* this.aServer('A new Spark lands there.'))
        const to = yield* (this.rules.space ? this.spawnOn(t, fixed) : this.spawnAt(t, this.die(), fixed))
        if (!to) { this.say(`No space on the ${NAME[t]} server can take a new Spark.`); continue }
        this.say(`A Spark spawns on ${to}.`)
        yield* this.spark(to, k < b ? 'b' : 'w')
      }
      this.spawning = false
    }
    // actions
    let keep = []
    this.acting = true
    for (;;) {
      const x = yield { t: 'main' }
      if (x.a === 'end') { keep = [].concat(x.keep ?? []); break }
      if (x.a === 'twin') { this.swap(d); this.hot.push(me.at); continue }
      this.roll = null
      yield* this.act(x)
      this.ghost = null
    }
    this.bonus = ''
    me.discard.push(...me.hand.filter((c) => !keep.includes(c)))
    me.hand = keep
    this.acting = false
    yield* this.endOfTurn(o)
    me.turns++
    if (me.turns < 3) this.draw(d)
    while (this.area.length < 4 && this.updeck.length) this.area.push(this.updeck.shift())
  }
  /** What the machine and the objective do at the end of a turn, in the order you choose. */
  *endOfTurn(o) {
    const r = this.rules
    let first = this.smc.img
    if (r.end && o.end && r.endAsks(this)) first = yield { t: 'first', from: [this.smc.img, this.card.img], title: 'End of your turn: what happens first?', body: 'Both cards do something now. Tap the one that goes first.' }
    if (r.end && first === this.smc.img) yield* r.end(this)
    if (o.end) yield* o.end(this)
    if (r.end && first !== this.smc.img) yield* r.end(this)
  }
  *hackJump() {
    yield* this.mine('HackMan jumps onto one of them.')
    const old = this.all().find((id) => this.s[id].hack)
    const to = this.who[this.active].at
    this.hackAside = false
    if (old === to) return
    if (old) Object.assign(this.s[old], { gd: null, hack: false })
    this.say(`The HackMan jumps to ${to}.`)
    this.guardian(to, 'w', true)
  }
  /** Spider, Glom and Logi: at most the server is rolled, so that is all Ginger Cool can change. */
  *spawnOn(t, only) {
    for (;;) {
      const at = this.rules.space(this, t)
      const from = only || !at ? [] : this.interrupts('spawn')
      if (!from.length) return at
      const id = yield { t: 'int', from, done: true, src: at, title: `A Spark is about to land on ${NAME[t]} ${at[1]}`, body: 'Tap Ginger Cool to change the server die.' }
      if (id === 'done') return at
      this.toss(id)
      t = (yield { t: 'space', from: [...'bgyrp'].filter((x) => x !== t).map((x) => this.rules.space(this, x)).filter(Boolean), src: at, title: 'Ginger Cool', body: `Which server instead? The glowing space is where ${this.smc.name} would put it.` })[0]
    }
  }
  /** Ginger Cool: one of the two Spawn dice becomes any face, so the server changes or the number does. */
  *spawnAt(t, n, only = false) {
    for (;;) {
      const from = this.interrupts('spawn')
      const at = t + n
      if (!from.length) return at
      const id = yield { t: 'int', from, done: true, src: at, title: `A Spark is about to land on ${NAME[t]} ${n}`, body: `Tap Ginger Cool to change ${only ? 'the space' : 'one of the two dice'}.` }
      if (id === 'done') return at
      this.toss(id)
      const to = yield { t: 'space', from: this.all().filter((i) => i !== at && (i[0] === t || (!only && i[1] === String(n)))), src: at, title: 'Ginger Cool', body: `Where instead? Any space of this server${only ? '' : `, or space ${n} of another`}.` }
      t = to[0]; n = +to[1]
    }
  }
  *act(x) {
    const me = this.who[this.active]
    const c = x.c
    const at = x.at ?? me.at
    this.ghost = x.at ?? null
    const sym = this.commands(x)
    const s = this.s[at]
    const copy = x.a === 'execute' && c.length === 2
    const reveal = x.a === 'execute' && (copy || CARDS[c[0]].reveal)
    for (const h of x.help ?? []) this.toss(h[0])
    if (!reveal || copy) this.bonus = '' // the next action has it, whatever that is
    if (!reveal) me.hand = me.hand.filter((id) => !c.includes(id))
    switch (x.a) {
      case 'move': {
        const seen = []
        yield* this.move(at, most(sym, 'b'), !!x.at, seen)
        const o = PLAY[this.card.key]
        if (o.moved) yield* o.moved(this, at, x.at ? this.ghost : me.at, seen)
        break
      }
      case 'tile': {
        const t = at[0]
        const to = yield { t: 'tile', tile: t, from: this.places(t).map(String), title: `Where does the ${NAME[t]} server go?`, body: 'Tap a glowing dot to see the server there. Everything on it comes along.' }
        this.net = { ...this.net, [t]: to.split(',').map(Number) }
        Object.assign(this, network(this.net))
        this.hot.push(...this.on(t))
        this.say(`Tokyo Black moves the ${NAME[t]} server.`)
        break
      }
      case 'shift': {
        for (let k = most(sym, 'g'); k > 0; k--) {
          const from = this.pushable(at).flatMap((id) => [...(this.trojan?.at === id ? [`${id}:tj`] : []), ...this.pieces(id)])
          if (!from.length) break
          const p = yield { t: 'piece', from, done: true, title: 'Push a piece', body: `Tap a piece on your space, or on any space with green. ${k} push${k > 1 ? 'es' : ''} left.` }
          if (p === 'done') break
          const [id, kind] = p.split(':')
          const card = this.queueable(kind) // onto the Message Queue instead
          const to = yield { t: 'space', from: [...this.adj[id], ...(card ? ['card'] : [])], src: id, title: 'Push it where?', body: card ? 'To a space next to it, or tap the card to add it to the Message Queue.' : 'To a space next to it.' }
          if (to === 'card') this.enqueue(id, kind)
          else if (kind === 'tj') this.pushTrojan(to)
          else yield* this.shove(id, kind, to)
        }
        break
      }
      case 'infect': {
        const r = this.battle(at, most(sym, 'r'))
        for (;;) {
          const from = this.interrupts('battle')
          if (r.a > r.b || r.a + 2 * from.length <= r.b) break // asked only when it can make the difference
          const id = yield { t: 'int', from, done: true, src: at, title: `Not enough: ${r.a} against ${r.b}`, body: `Your die ${r.red}, its die ${r.black}. Tap a Catalyst for +2. You need ${r.b - r.a + 1} more.` }
          if (id === 'done') break
          this.toss(id)
          r.a += 2
          r.us.push(['Catalyst', 2])
        }
        const won = this.settle(r)
        if (won && c.some((id) => CARDS[id].with === 'infect')) {
          const from = this.adj[at].filter((id) => sparks(this.s[id]))
          if (from.length) { const id = yield { t: 'space', from, done: true, title: 'Emit EMP', body: 'Clear all Sparks from one space next to it.' }; if (id !== 'done') while (sparks(this.s[id])) this.unspark(id) }
        }
        break
      }
      case 'modify': s.p.y--; yield* this.takeSpark(at); yield* this.place(at, x.col); this.say(`A Spark on ${at} becomes ${NAME[x.col]}.`)
        if (this.card.key === 'glass') { if (this.left('y') > 0) { this.onCard.y++; this.say('A yellow Program goes on Shattered Glass.') } else yield* this.toCard('y', 'Shattered Glass') }
        break
      case 'upload': {
        const cost = this.uploadCost(x.col, at)
        let n = cost === 1 ? most(sym, x.col) : 1
        n += c.filter((id) => CARDS[id].with === 'upload').length
        let k = 0
        while (n-- > 0 && (yield* this.place(at, x.col))) k++
        this.say(`Uploaded ${k} ${NAME[x.col]} to ${at}.`)
        break
      }
      case 'install': s.p[x.col] -= 3; s.i = x.col; this.hot.push(at); this.say(`Installed ${NAME[x.col]} on ${at}.`); break
      case 'upgrade':
        this.area = this.area.filter((id) => id !== x.up)
        me.hand.push(x.up)
        if (CARDS[x.drop].adv) this.area.push(x.drop)
        else this.gone.push(x.drop)
        me.discard.push(...c.filter((id) => id !== x.drop))
        this.say(`Took ${CARDS[x.up].n}, gave up ${CARDS[x.drop].n}.`)
        if (this.card.key === 'knowledge') yield* this.toCard(this.active, 'Knowledge is the Price of Freedom')
        return
      case 'execute':
        this.say(copy ? `Copycat copies ${CARDS[c[1]].n}.` : `${CARDS[c[0]].n}.`)
        if (reveal) { this.revealed.push(c[0]); yield* this.effect(CARDS[c[copy ? 1 : 0]], at); return }
        yield* this.effect(CARDS[c[0]], at)
        if (CARDS[c[0]].ex === 'rri') return // it goes under the deck itself
    }
    me.discard.push(...c)
  }
  /** A Program from the network goes on the objective card. */
  *toCard(c, title) {
    const from = this.all().filter((i) => this.s[i].p[c])
    if (!from.length) return
    const id = from.length > 1 ? yield { t: 'space', from, title, body: `Tap the ${NAME[c]} Program that goes on the objective card.` } : from[0]
    this.s[id].p[c]--
    this.onCard[c]++
    this.hot.push(id)
    this.say(`A ${NAME[c]} Program from ${id} goes on the objective card.`)
  }
  *shove(id, kind, to) {
    const s = this.s[id]
    if (kind[0] === 's') { const c = kind[1]; s[c]--; const held = c === 'w' && s.cap.length > s.w ? s.cap.pop() : null; this.hot.push(id); yield* this.spark(to, c, held); return }
    s.p[kind]--
    this.hot.push(id, to)
    if (!(yield* this.place(to, kind))) this.say('That space was full, so the Program goes back to the supply.')
  }
  /** Message Queue: is this the piece that comes next? Any other would spoil the queue for good, so it is not offered. */
  queueable(kind) {
    if (this.card.key !== 'queue' || this.queue.length >= 5 * this.team.length) return false
    return kind[0] === 'rybgs'[this.queue.length % 5]
  }
  enqueue(id, kind) {
    const s = this.s[id]
    if (kind[0] === 's') this.unsparkOf(id, kind[1])
    else s.p[kind]--
    this.onCard[kind]++
    this.queue.push(kind)
    this.hot.push(id)
    this.say(`A ${kind === 'sb' ? 'black Spark' : kind === 'sw' ? 'white Spark' : `${NAME[kind]} Program`} from ${id} joins the Message Queue.`)
  }
  /** Remove one Spark of this colour. */
  unsparkOf(id, c) { const s = this.s[id]; s[c]--; if (s.cap.length > s.w) s.cap.pop(); this.hot.push(id) }
  pushTrojan(to) {
    const t = this.trojan
    this.hot.push(t.at, to)
    t.at = to
    this.say(`The Trojan Horse is pushed to ${to}.`)
    if (!t.stack.length) { if (to === t.start) { this.trojan = null; this.say('The Trojan Horse is back where it began, and gone!') } return }
    if (to[1] !== '6' || !t.stack.includes(to[0])) return
    t.stack = t.stack.filter((c) => c !== to[0])
    this.say(`Its ${NAME[to[0]]} Program is delivered.${t.stack.length ? '' : ` Now push it back to ${t.start}.`}`)
  }
  /** seen: every space entered, in order. */
  *move(at, mp, ghost, seen = []) {
    const start = at
    for (;;) {
      const x = yield { t: 'move', at, mp, ghost, start, seen: [...seen], done: true, title: ghost ? 'Your ghost moves' : 'Move', body: '' }
      if (x === 'done') return
      const carry = x.carry ?? []
      seen.push(x.to)
      mp -= this.stepCost(at, x.to, carry, ghost)
      if (ghost) this.ghost = x.to
      else this.who[this.active].at = x.to
      for (const k of carry) yield* this.shove(at, k, x.to)
      at = ghost ? x.to : this.who[this.active].at
      this.hot.push(at)
      if (!ghost && at !== x.to) return // thrown off by a Guardian on the way
      if (!this.all().some((id) => { const c = this.stepCost(at, id, [], ghost); return c != null && c <= mp })) return
    }
  }
  *effect(k, at) {
    const s = this.s[at]
    const other = { b: 'g', g: 'b', y: 'r', r: 'y' }
    const flip = (p) => { const [id, c] = p.split(':'); const S = this.s[id]; S.p[c]--; if (S.p[other[c]] < 3) S.p[other[c]]++; this.hot.push(id) }
    const space = function* (from, title, body, done = false, src = null) { return from.length ? yield { t: 'space', from, title, body, done, src } : 'done' }
    const piece = function* (from, title, body, done = false) { return from.length ? yield { t: 'piece', from, title, body, done } : 'done' }
    const progs = (ids) => ids.flatMap((id) => this.pieces(id, false))
    const sparksOn = (ids) => ids.flatMap((id) => this.pieces(id).filter((p) => p.includes(':s')))
    switch (k.ex) {
      case 'splash': {
        yield* this.spark(at); yield* this.spark(at)
        const used = []
        for (let n = 3; n > 0; n--) {
          const id = yield* space(this.all().filter((i) => this.open(i) && !used.includes(i) && this.s[i].p[k.col] < 3), k.n, `Place ${NAME[k.col]} on up to ${n} more different open spaces (at the edge).`, true)
          if (id === 'done') break
          used.push(id); yield* this.place(id, k.col)
        }
        break
      }
      case 'ping': {
        const id = yield* space(this.all().filter((i) => this.s[i].i), k.n, 'Remove an Installation to place up to 3 Programs of its colour there.')
        const c = this.s[id].i
        this.s[id].i = null
        for (let n = 0; n < 3; n++) yield* this.place(id, c)
        this.hot.push(id)
        break
      }
      case 'exotic': {
        for (let n = 0; n < 2; n++) { const p = yield* piece(progs([at]), k.n, `Remove ${2 - n} from your space.`); s.p[p.split(':')[1]]-- }
        const c = yield { t: 'color', from: COLORS.filter((x) => this.instLeft(x) > 0), title: k.n, body: 'Which Installation goes there?' }
        s.i = c; this.hot.push(at)
        break
      }
      case 'cowboy': if (s.gd) this.clearSmc(at); else while (sparks(s)) this.unspark(at); break
      case 'reset': if (s.gd) { const c = s.gd; this.clearSmc(at); yield* this.spark(at, c) } else while (sparks(s)) this.unspark(at); break
      case 'spike': yield* this.takeSpark(at); yield* this.place(at, 'y'); break
      case 'sidekick': { const id = yield* space([at, ...this.adj[at]].filter((i) => sparks(this.s[i])), k.n, 'Remove 1 Spark from your space or one next to it.'); yield* this.takeSpark(id); break }
      case 'flipHere': flip(yield* piece(progs([at]), k.n, 'Flip 1 Program: blue and green, or yellow and red.')); break
      case 'flipAny': flip(yield* piece(progs(this.all()), k.n, 'Flip 1 Program anywhere.')); break
      case 'flipServer': {
        let n = progs(this.on(at[0])).reduce((m, p) => m + this.s[p.split(':')[0]].p[p.split(':')[1]], 0)
        while (n-- > 0) { const p = yield* piece(progs(this.on(at[0])), k.n, 'Flip any Programs on this server.', true); if (p === 'done') break; flip(p) }
        break
      }
      case 'swap': {
        const p = yield* piece(progs(this.on(at[0])), k.n, 'Pick the Program to swap.')
        const q = yield* piece(sparksOn(this.on(at[0])), k.n, 'Pick the Spark to swap it with.')
        const [a, c] = p.split(':'); const [b, sc] = q.split(':')
        if (a !== b) { this.s[a].p[c]--; this.s[b][sc[1]]--; if (this.s[b].cap.length > this.s[b].w) this.s[b].cap.pop(); yield* this.place(b, c); yield* this.spark(a, sc[1]) }
        break
      }
      case 'reboot': {
        for (;;) {
          const id = yield { t: 'upcards', from: [...this.area], done: true, title: k.n, body: 'Tap the upgrade cards to send away.' }
          if (id === 'done') break
          this.area = this.area.filter((x) => x !== id); this.updeck.push(id)
          if (!this.area.length) break
        }
        while (this.area.length < 4 && this.updeck.length) this.area.push(this.updeck.shift())
        break
      }
      case 'root': {
        const me = this.who[this.active]
        const id = me.deck.pop()
        const where = yield { t: 'deck', card: id, from: ['top', 'bottom'], title: k.n, body: 'Your bottom card. Its commands join your next action this turn. Where does it go back?' }
        if (where === 'top') me.deck.unshift(id)
        else me.deck.push(id)
        this.bonus += CARDS[id].s
        break
      }
      case 'magnet': {
        const id = yield* space(this.all().filter((i) => i !== at && ((this.s[i].i && !s.i && !s.gd) || this.s[i].gd)), k.n, 'Pull an Installation or a Guardian to your space.')
        const S = this.s[id]
        if (S.gd) { const { gd, hack } = S; Object.assign(S, { gd: null, hack: false }); this.guardian(at, gd, hack) } else { s.i = S.i; S.i = null }
        this.hot.push(id, at)
        break
      }
      case 'scatter': {
        const moved = {}
        for (;;) {
          const from = this.all().filter((i) => this.s[i].p.g > (moved[i] ?? 0))
          const p = yield* space(from, k.n, 'Move any green Programs, each to a space next to it.', true)
          if (p === 'done') break
          const to = yield* space(this.adj[p], k.n, 'To which space?', false, p)
          yield* this.shove(p, 'g', to); moved[to] = (moved[to] ?? 0) + 1
        }
        break
      }
      case 'livewire':
        for (let n = 3; n > 0; n--) {
          const id = yield* space(this.on(at[0]).filter((i) => this.s[i].w), k.n, 'Turn up to 3 white Sparks black.', true)
          if (id === 'done') break
          const S = this.s[id]; S.w--; S.b++; if (S.cap.length > S.w) { const c = S.cap.pop(); if (S.p[c] < 3) S.p[c]++ } this.hot.push(id)
        }
        break
      case 'microbionix': {
        const moved = {}
        for (;;) {
          const from = sparksOn(this.on(at[0])).filter((p) => { const [i, c] = p.split(':'); return this.s[i][c[1]] > (moved[p] ?? 0) })
          const p = yield* piece(from, k.n, 'Send any Sparks on this server to spaces without a Guardian.', true)
          if (p === 'done') break
          const [id, c] = p.split(':')
          const to = yield* space(this.all().filter((i) => i !== id && !this.s[i].gd), k.n, 'Send it where?', false, id)
          yield* this.shove(id, c, to); moved[`${to}:${c}`] = (moved[`${to}:${c}`] ?? 0) + 1
        }
        break
      }
      case 'dataShift': for (let n = 3; n > 0; n--) { const p = yield* piece(progs(this.adj[at]), k.n, `Pull up to ${n} Programs next to you onto your space.`, true); if (p === 'done') break; yield* this.shove(...p.split(':'), at) } break
      case 'piper': yield* this.shove(...(yield* piece(progs(this.all().filter((i) => i !== at)), k.n, 'Fetch 1 Program from anywhere.')).split(':'), at); break
      case 'hologate': {
        const take = []
        for (;;) {
          const from = this.pieces(at).filter((p) => { const c = p.split(':')[1]; return (c[0] === 's' ? s[c[1]] : s.p[c]) > take.filter((x) => x === c).length })
          const p = yield* piece(from, k.n, 'Tap what comes with you, then Done.', true)
          if (p === 'done') break
          take.push(p.split(':')[1])
        }
        const to = yield* space(this.all().filter((i) => i !== at && !this.denies(i)), k.n, 'Go where?')
        this.who[this.active].at = to
        for (const c of take) yield* this.shove(at, c, to)
        this.hot.push(to)
        break
      }
      case 'rri': {
        const me = this.who[this.active]
        const out = []
        me.hand = me.hand.filter((i) => i !== k.id) // still there when Copycat copies it
        for (let n = 2; n > 0 && me.hand.length; n--) { const c = yield { t: 'card', from: [...me.hand], done: true, title: k.n, body: 'Put up to 2 other cards under your deck, and draw as many as went there.' }; if (c === 'done') break; me.hand = me.hand.filter((i) => i !== c); out.push(c) }
        me.deck.push(k.id, ...out)
        me.hand.push(...me.deck.splice(0, out.length + 1))
        break
      }
      case 'nydam': {
        const ghost = !!this.ghost
        const to = yield* space(this.all().filter((i) => i !== at && this.open(i) && (ghost || !this.denies(i))), k.n, 'Move to any other open space (at the edge).')
        if (!ghost) this.who[this.active].at = to
        this.hot.push(to)
      }
    }
  }

  // ---------------------------------------------------------- the SMC strikes back
  /** The SMC Attack step. Returns what happened, in lines. */
  *attack() {
    const mark = this.log.length
    this.say('SMC Attack.')
    let last = ''
    if (this.rules.trade) yield* this.trade()
    else for (;;) {
      const red = sorted(this.all().filter((id) => this.s[id].p.r && smc(this.s[id])))
      if (!red.length) break
      // a Guardian helps the battles next to it, so beating it first can matter; otherwise the order changes nothing
      const matters = red.some((id) => this.s[id].gd && this.adj[id].some((i) => red.includes(i)))
      const id = matters ? yield { t: 'space', from: red, title: 'SMC Attack: which battle first?', body: `${last}A Guardian adds 1 to the battles next to it.` } : red[0]
      const n = this.log.length
      while (this.s[id].p.r && smc(this.s[id])) this.infect(id)
      last = `${this.log[n]}${this.log.length > n + 1 ? ` … ${this.log.at(-1)}` : ''} `
    }
    for (const id of this.all()) {
      const s = this.s[id]
      if (!smc(s)) continue
      const safe = this.rules.greenSafe ? s.p.g : 0
      const n = programs(s) - safe
      if (n || (s.gd && s.i)) this.say(`${id} loses ${[n ? `${n} Program${n > 1 ? 's' : ''}` : '', s.gd && s.i ? 'its Installation' : ''].filter(Boolean).join(' and ')}.`)
      for (const c of COLORS) this.voidProg(c, s.p[c] - (c === 'g' ? safe : 0))
      s.p = { b: 0, g: safe, y: 0, r: 0 }
      if (s.gd) s.i = null
    }
    return this.log.slice(mark + 1)
  }
  /** Sentinel: red beside a Guardian is lost; anywhere else each red one takes a Spark with it, and you choose its colour. */
  *trade() {
    const red = sorted(this.all().filter((id) => this.s[id].p.r && smc(this.s[id])))
    for (const id of red) {
      const s = this.s[id]
      const had = s.p.r
      const n = s.gd ? 0 : Math.min(had, sparks(s))
      for (let k = n; k > 0; k--) if (k < sparks(s)) yield* this.takeSpark(id); else this.unspark(id)
      const gone = s.gd ? had : n
      s.p.r -= gone
      this.voidProg('r', gone)
      this.hot.push(id)
      this.say(`${id}: ${gone} red Program${gone > 1 ? 's' : ''} ${s.gd ? 'lost to the Guardian' : `and ${n} Spark${n > 1 ? 's' : ''} remove each other`}.`)
    }
  }
  *smcPhase() {
    this.phase = 'smc'
    const lines = yield* this.attack()
    yield { t: 'ok', title: 'The SMC attacks', body: this.rules.attackText ?? `It battled your red Programs, then wiped out the other Programs sharing a space with it.${this.rules.greenSafe ? ' Green ones are safe from Glom.' : ''}`, lines }
    const met = this.goal().met
    const k = this.log.length
    this.say(met ? 'Objective: success!' : 'Objective: failed.')
    if (this.card.level === 2) {
      this.over = { won: met, why: met ? PLAY[this.card.key].why : 'the final objective was not met.' }
      this.say(met ? 'You win!' : 'The network wins.')
      return true
    }
    if (!met && this.rules.strict && !PLAY[this.card.key].repeats) throw new Lost(`${this.smc.name} ends the game as soon as an objective is missed.`)
    this.card.side = met ? 'win' : 'lose' // the card is turned over while you follow it
    yield* PLAY[this.card.key][this.card.side](this)
    this.onCard = { ...NONE }
    const arrows = this.rules.still ? [] : met ? this.card.arrows : [...this.card.arrows].reverse().map(([t, d]) => [t, -d])
    for (const [t, d] of arrows) yield* this.drift(t, d)
    const move = arrows.length ? ' Then the Sparks move as the arrows show.' : this.rules.still && this.card.arrows.length ? ` ${this.smc.name} ignores the arrows: its Sparks stay where they are.` : ''
    yield { t: 'ok', img: this.card.back, turn: !met, title: met ? 'Objective: success!' : 'Objective: failed', body: met ? `You get the blue box.${move}` : `The red box happens.${move} You can still win: only the gold card decides.`, lines: this.log.slice(k + 1) }
    return false
  }
  /** One arrow: all the Sparks of the lowest (up) or highest (down) space that has any go one space on, past Guardians. */
  *drift(t, d) {
    const order = d > 0 ? [1, 2, 3, 4, 5, 6] : [6, 5, 4, 3, 2, 1]
    const k = order.find((n) => sparks(this.s[t + n]))
    if (!k) return
    const from = t + k
    const S = this.s[from]
    const next = () => { let n = k; do n = ((n - 1 + d + 6) % 6) + 1; while (this.s[t + n].gd && n !== k); return n }
    const { b, w, cap } = S
    // black and white: the first one makes the Guardian, and the other goes on past it
    const first = b && w && sparks(this.s[t + next()]) === 2 && next() !== k ? (yield { t: 'piece', from: [`${from}:sb`, `${from}:sw`], src: from, title: `Sparks move ${d > 0 ? 'up' : 'down'}`, body: 'Which goes first? It makes a Guardian, and the other goes on past it.' }).slice(-1) : 'b'
    Object.assign(S, { b: 0, w: 0, cap: [] })
    this.say(`Sparks on ${from} move ${d > 0 ? 'up' : 'down'}.`)
    for (const c of first === 'w' ? 'w'.repeat(w) + 'b'.repeat(b) : 'b'.repeat(b) + 'w'.repeat(w)) {
      const n = next()
      const held = c === 'w' ? cap.pop() ?? null : null
      if (n === k) { S[c]++; if (held) S.cap.push(held); continue }
      yield* this.spark(t + n, c, held)
    }
    this.hot.push(from)
  }
  refresh() {
    this.phase = 'refresh'
    this.roll = null
    for (const d of this.team) { const w = this.who[d]; w.deck = this.shuffle([...w.deck, ...w.discard, ...w.hand]); w.hand = []; w.discard = []; w.turns = 0; this.draw(d) }
  }
}
