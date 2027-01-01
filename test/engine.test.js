import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { ADVANCED, CARDS, DECKERS, OBJECTIVES } from '../src/data.js'
import { Game, most, pays, programs, randomNet, sparks, network } from '../src/engine.js'
import { botAnswer } from '../src/bot.js'

const rng = (s) => () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff)
/** A game at the first action step, with a hand, and the board emptied for a position. */
function table(d = 'r', hand = [], dice = []) {
  const g = new Game({ deckers: [d], seed: 5 })
  while (g.ask.t === 'space') g.answer(g.ask.from[0])
  g.answer('ok')
  for (const id of g.all()) Object.assign(g.s[id], { p: { b: 0, g: 0, y: 0, r: 0 }, i: null, b: 0, w: 0, cap: [], gd: null, hack: false })
  const names = [...hand]
  g.who[d].hand = names.map((n) => Object.values(CARDS).find((c) => c.n === n && (c.adv || DECKERS[d].deck.includes(c.id)))?.id)
  assert.ok(g.who[d].hand.every(Boolean), 'hand')
  g.fixed = dice
  return g
}
const play = (g, x) => assert.equal(g.answer(x), null)

test('the parts are all there', () => {
  assert.equal(ADVANCED.length, 54)
  assert.equal(Object.values(CARDS).filter((c) => !c.adv).length, 60)
  const used = Object.values(DECKERS).flatMap((d) => d.deck)
  assert.equal(new Set(used).size, 60)
  for (const d of Object.values(DECKERS)) assert.equal(d.deck.length, 15)
  for (const id of Object.keys(CARDS)) assert.ok(existsSync(`img/${id}.webp`), id)
  for (const o of Object.values(OBJECTIVES)) for (const i of [o.img, o.back]) assert.ok(existsSync(`img/${i}.webp`), i)
})
test('paying: purple is anything, any 3 make a purple', () => {
  assert.ok(pays('rr', 'rr')); assert.ok(pays('rp', 'rr')); assert.ok(!pays('r', 'rr'))
  assert.ok(pays('ygg', 'r')); assert.ok(!pays('yg', 'r'))
  assert.ok(pays('yggr', 'rr')); assert.ok(!pays('rr', 'p')); assert.ok(pays('rrr', 'p'))
  assert.equal(most('bbp', 'b'), 3); assert.equal(most('ggg', 'b'), 1)
})
test('the first network is the one in the rulebook', () => {
  const g = new Game({ deckers: ['r'], seed: 1 })
  assert.equal(new Set(Object.values(g.sp).map((s) => `${s.c},${s.h}`)).size, 30)
  assert.deepEqual([...g.adj.r6].sort(), ['r1', 'r2', 'r3', 'r4', 'r5'])
  assert.ok(g.adj.p4.includes('y4') && g.adj.p4.includes('b4') && g.adj.r3.includes('g4'))
})
test('random networks hold together', () => {
  for (let s = 1; s < 40; s++) {
    const { sp, adj } = network(randomNet(rng(s)))
    assert.equal(new Set(Object.values(sp).map((x) => `${x.c},${x.h}`)).size, 30)
    const seen = new Set(['b6']); const q = ['b6']
    while (q.length) for (const n of adj[q.pop()]) if (!seen.has(n)) { seen.add(n); q.push(n) }
    assert.equal(seen.size, 30)
  }
})
test('setup for one Decker', () => {
  const g = new Game({ deckers: ['r'], seed: 3 })
  assert.equal(g.s.r6.p.r, 1); assert.equal(g.s.r6.b, 1); assert.equal(g.s.p3.b, 1)
  for (let k = 0; k < 4; k++) { assert.equal(g.ask.t, 'space'); play(g, 'g1'.replace('1', k + 1)) }
  assert.equal(g.ask.t, 'ok'); play(g, 'ok')
  assert.equal(g.ask.t, 'main')
  assert.equal(g.s.r6.b, 1); assert.equal(g.s.r4.b, 1, '404 sends the start-of-turn Spark to space 4')
  assert.equal(g.who.r.hand.length, 5); assert.equal(g.area.length, 4)
})
test('upload, and what stops it', () => {
  const g = table('r', ['Infiltrate', 'Apprentice', 'Focus'])
  const [a, b] = g.who.r.hand
  g.s.r6.b = 1
  assert.match(g.cannot({ a: 'upload', c: [a, b], col: 'r' }), /stop/)
  g.s.r6.b = 0
  play(g, { a: 'upload', c: [a, b], col: 'r' })
  assert.equal(g.s.r6.p.r, 1); assert.equal(g.who.r.discard.length, 2)
})
test('a red Installation uploads red for 1 each, Sparks or not', () => {
  const g = table('r', ['Infiltrate'])
  Object.assign(g.s.r6, { i: 'r', b: 1 })
  play(g, { a: 'upload', c: [...g.who.r.hand], col: 'r' })
  assert.equal(g.s.r6.p.r, 2)
})
test('install turns 3 Programs into 1 Installation', () => {
  const g = table('r', ['Data Steal'])
  g.s.r6.p.b = 3
  play(g, { a: 'install', c: [...g.who.r.hand], col: 'b' })
  assert.equal(g.s.r6.i, 'b'); assert.equal(g.s.r6.p.b, 0)
})
test('infect: the sums of the rulebook, and a tie loses', () => {
  const g = table('r', ['Infiltrate'], [1, 5])
  Object.assign(g.s.r6, { b: 2 }); g.s.r6.p.r = 2; g.s.r4.i = 'r'
  play(g, { a: 'infect', c: [...g.who.r.hand] })
  assert.equal(g.roll.a, 1 + 2 + 2 + 1 + 1); assert.equal(g.roll.b, 7); assert.equal(g.roll.won, false)
  assert.equal(g.s.r6.p.r, 1); assert.equal(g.s.r6.b, 2)
})
test('transformation and explosion', () => {
  const g = table()
  g.s.g3.p.b = 2; g.s.g3.i = 'y'
  g.spark('g3'); g.spark('g3'); g.spark('g3', 'w')
  assert.equal(g.s.g3.gd, 'w'); assert.equal(programs(g.s.g3), 0); assert.equal(g.s.g3.i, null); assert.equal(sparks(g.s.g3), 0)
  g.phase = 'smc'
  g.spark('g3')
  for (const id of g.adj.g3) assert.equal(g.s[id].b, 1, id)
})
test('white Sparks capture, and a white Guardian throws avatars out', () => {
  const g = table('r', [], [1, 3])
  g.s.g2.p.g = 2
  g.spark('g2', 'w')
  assert.equal(g.s.g2.p.g, 1); assert.deepEqual(g.s.g2.cap, ['g'])
  g.unspark('g2')
  assert.equal(g.s.g2.p.g, 1); assert.deepEqual(g.s.g2.cap, [])
  g.guardian('r6', 'w')
  assert.equal(g.who.r.at, 'b3')
})
test('moving: carrying, pathways and teleport', () => {
  const g = table('b', ['Data Steal'])
  g.s.b6.p = { b: 1, g: 0, y: 1, r: 2 }; g.s.b3.p.b = 1; g.s.p4.p.b = 1
  play(g, { a: 'move', c: [...g.who.b.hand] })
  assert.match(g.check({ to: 'b3', carry: ['r', 'r', 'y', 'b'] }), /Hettie/)
  play(g, { to: 'b3', carry: ['r', 'r', 'y'] })
  play(g, { to: 'p4', carry: ['r', 'r', 'y'] })
  assert.equal(g.ask.mp, 1)
  play(g, { to: 'p6', carry: ['r', 'r', 'y'] })
  assert.equal(g.who.b.at, 'p6'); assert.equal(g.s.p6.p.r, 2); assert.equal(g.s.p6.p.y, 1)
  assert.equal(g.ask.t, 'main')
  const h = table('r', ['Data Steal'])
  h.s.r6.i = 'b'; h.s.y1.p.b = 1
  play(h, { a: 'move', c: [...h.who.r.hand] })
  play(h, { to: 'y1' })
  assert.equal(h.ask.mp, 1, 'free: blue to blue')
})
test('shift from afar, one Program too many goes back', () => {
  const g = table('g', ['Focus'])
  g.s.p2.p.g = 1; g.s.p2.b = 2; g.s.g6.p.r = 1; g.s.g1.p.r = 3
  play(g, { a: 'shift', c: [...g.who.g.hand] })
  play(g, 'p2:sb'); play(g, 'r4')
  assert.equal(g.s.p2.b, 1); assert.equal(g.s.r4.b, 1)
  play(g, 'g6:r'); play(g, 'g1')
  assert.equal(g.s.g1.p.r, 3); assert.equal(g.s.g6.p.r, 0)
})
test('ghosting: anyone from a green Installation, Monty from green Programs', () => {
  const g = table('r', ['Infiltrate'], [6, 1])
  assert.deepEqual(g.ghosts(), [])
  g.s.r6.i = 'g'
  assert.deepEqual(g.ghosts(), ['r1', 'r2', 'r3', 'r4', 'r5'])
  g.s.r4.gd = 'w'; g.s.r4.p.r = 1
  play(g, { a: 'infect', c: [...g.who.r.hand], at: 'r4' })
  assert.equal(g.s.r4.gd, null); assert.equal(g.who.r.at, 'r6'); assert.equal(g.ghost, null)
  const m = table('g'); m.s.g6.p.g = 1; m.s.y1.i = 'r'
  assert.deepEqual(m.ghosts(), ['y1'])
})
test('modify, with a tie only next to a yellow Installation; Tilda pays 2', () => {
  const g = table('y', ['Intercept', 'Apprentice', 'Diversion'])
  const [i, a, d] = g.who.y.hand
  g.s.y6.p.y = 1; g.s.y6.b = 1
  assert.match(g.cannot({ a: 'modify', c: [i, a], col: 'r' }), /more yellow/)
  g.s.y3.i = 'y'
  play(g, { a: 'modify', c: [i, a], col: 'r' })
  assert.deepEqual(g.s.y6.p, { b: 0, g: 0, y: 0, r: 1 }); assert.equal(g.s.y6.b, 0)
  play(g, { a: 'upload', c: [d], col: 'y' })
  assert.equal(g.s.y6.p.y, 1)
})
test('upgrade: the new card comes to hand, a basic card leaves the game', () => {
  const g = table('r', ['Apprentice'])
  const side = Object.values(CARDS).find((c) => c.n === 'Sidekick').id
  g.area = [side, ...g.area.slice(0, 3)]
  const a = g.who.r.hand[0]
  play(g, { a: 'upgrade', c: [a], up: side, drop: a })
  assert.deepEqual(g.who.r.hand, [side]); assert.deepEqual(g.gone, [a]); assert.equal(g.area.length, 3)
  g.s.r5.b = 1
  play(g, { a: 'execute', c: [side] }); play(g, 'r5')
  assert.equal(g.s.r5.b, 0); assert.ok(g.who.r.discard.includes(side))
})
test('sparks drift along the arrows, over a Guardian (the rulebook example)', () => {
  const g = table(); g.phase = 'smc'
  g.s.p4.b = 2; g.s.p3.gd = 'b'; g.s.p2.b = 1
  g.drift('p', -1)
  assert.equal(g.s.p2.gd, 'b'); assert.equal(g.s.p4.b, 0); assert.equal(g.s.p3.gd, 'b')
})
test('404 success: green on every 4, then the arrows', () => {
  const g = table()
  for (let k = 0; k < 3; k++) { g.s.r4.b = 0; while (g.ask.t !== 'main') g.answer('ok'); g.s.r4.b = 0; play(g, { a: 'end' }) }
  assert.match(g.ask.title, /attacks/)
  play(g, 'ok')
  assert.match(g.ask.title, /success/)
  for (const t of 'bgyrp') assert.equal(g.s[t + 4].p.g, 1)
})
test('the HackMan throws you out, and beating him at home wins', () => {
  const g = table('r', [], [])
  g.card = { key: 'hackman', ...OBJECTIVES.hackman }; g.hackRule = true; g.cycle = 2
  g.guardian('r5', 'w', true)
  assert.equal(g.goal().met, false)
  g.clearSmc('r5')
  assert.equal(g.goal().met, true)
  g.who.r.at = 'g1'
  assert.equal(g.goal().met, false)
})
test('winning: the gold cycle ends with the HackMan gone and everyone home', () => {
  for (const at of ['r6', 'g1']) {
    const g = table()
    g.card = { key: 'hackman', ...OBJECTIVES.hackman }; g.hackRule = true; g.cycle = 2; g.who.r.turns = 2; g.who.r.at = at
    play(g, { a: 'end' }); play(g, 'ok')
    assert.equal(g.over.won, at === 'r6')
  }
})
test('hundreds of whole games: nothing breaks, and every one can be replayed', () => {
  let won = 0, over = 0, gold = 0
  for (let s = 1; s <= 400; s++) {
    const teams = [['r'], ['b'], ['g', 'y'], ['r', 'b', 'g'], ['r', 'b', 'g', 'y']]
    const setup = { deckers: teams[s % 5], seed: s, random: s % 2 === 0 }
    const g = new Game(setup)
    const r = rng(s)
    let n = 0
    while (!g.over) {
      assert.ok(n++ < 3000, 'endless')
      assert.ok(g.ask.t !== 'over' || g.over)
      const x = botAnswer(g, r)
      const e = g.answer(JSON.parse(JSON.stringify(x)))
      assert.equal(e, null, `${s}: ${JSON.stringify(x)} ${JSON.stringify(g.ask)} ${e}`)
      if (g.over) break
      for (const id of g.all()) {
        const q = g.s[id]
        assert.ok(q.b >= 0 && q.w >= 0 && sparks(q) < 3 && q.cap.length <= q.w, id)
        for (const c of 'bgyr') assert.ok(q.p[c] >= 0 && q.p[c] <= 3)
        assert.ok(!(q.gd && sparks(q)), 'Spark beside a Guardian')
      }
      assert.ok([g.sparkLeft(), g.guardLeft(), g.left('b'), g.left('y')].every((n) => n >= 0), `supply ${s} ${JSON.stringify(x)} ${[g.sparkLeft(), g.guardLeft(), g.left('b'), g.left('y')]}`)
      for (const d of g.team) { const w = g.who[d]; assert.equal(w.hand.length + w.deck.length + w.discard.length, g.ask.t === 'main' || g.ask.t === 'ok' ? 15 : w.hand.length + w.deck.length + w.discard.length); assert.ok(!g.denies(w.at), 'avatar with a white Guardian') }
    }
    over++; if (g.over.won) won++; if (g.cycle === 2) gold++
    if (s % 10 === 0) { const h = new Game(setup, JSON.parse(JSON.stringify(g.answers))); assert.deepEqual(h.log, g.log); assert.deepEqual(h.s, g.s) }
  }
  console.log({ over, gold, won })
})
