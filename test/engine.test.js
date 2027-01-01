import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { ADVANCED, CARDS, DECKERS, OBJECTIVES } from '../src/data.js'
import { Game, most, pays, programs, randomNet, smc, sparks, network } from '../src/engine.js'
import { botAnswer } from '../src/bot.js'
import { PLAY } from '../src/objectives.js'
import { advise, coach } from '../src/hint.js'
import { CHAPTERS, HOWTO, right, table as learnTable } from '../src/learn.js'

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
/** Do a part of the rules that should not stop to ask. */
const now = (part) => { const r = part.next(); assert.ok(r.done, `asked: ${r.value?.title}`); return r.value }
/** The same, answering what it asks; returns the questions. */
const through = (part, ...answers) => { const asked = []; let r = part.next(); while (!r.done) { asked.push(r.value); assert.ok(answers.length, r.value.title); r = part.next(answers.shift()) } assert.equal(answers.length, 0); return asked }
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
  now(g.spark('g3')); now(g.spark('g3')); now(g.spark('g3', 'w'))
  assert.equal(g.s.g3.gd, 'w'); assert.equal(programs(g.s.g3), 0); assert.equal(g.s.g3.i, null); assert.equal(sparks(g.s.g3), 0)
  g.phase = 'smc'
  now(g.spark('g3'))
  for (const id of g.adj.g3) assert.equal(g.s[id].b, 1, id)
})
test('white Sparks capture, and a white Guardian throws avatars out', () => {
  const g = table('r', [], [1, 3])
  g.s.g2.p.g = 2
  now(g.spark('g2', 'w'))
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
  now(g.drift('p', -1))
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
const idOf = (n, k = 0) => Object.values(CARDS).filter((c) => c.n === n)[k].id
/** Two Deckers: red acts, green holds these. */
function pair(mine, theirs, dice = []) {
  const g = new Game({ deckers: ['r', 'g'], seed: 5 })
  while (g.ask.t === 'space') g.answer(g.ask.from[0])
  g.answer('ok'); g.answer('r')
  for (const id of g.all()) Object.assign(g.s[id], { p: { b: 0, g: 0, y: 0, r: 0 }, i: null, b: 0, w: 0, cap: [], gd: null, hack: false })
  g.who.r.hand = mine.map((n) => idOf(n)); g.who.g.hand = theirs.map((n) => idOf(n)); g.fixed = dice
  return g
}
test('Catalyst: +2 after the dice, from any hand, asked only when it can win', () => {
  const fight = (dice, theirs = ['Catalyst']) => { const g = pair(['Apprentice'], theirs, dice); g.s.g1.b = 1; g.s.g1.p.r = 1; g.who.r.at = 'g1'; play(g, { a: 'infect', c: [idOf('Apprentice')] }); return g }
  let g = fight([1, 4]) // 1 + 1 + 1 + Oshin = 4 against 5
  assert.equal(g.ask.t, 'int'); play(g, idOf('Catalyst'))
  assert.equal(g.roll.a, 6); assert.ok(g.roll.won); assert.equal(g.s.g1.b, 0); assert.deepEqual(g.who.g.discard, [idOf('Catalyst')])
  g = fight([1, 4]); play(g, 'done'); assert.ok(!g.roll.won); assert.equal(g.s.g1.p.r, 0); assert.equal(g.who.g.hand.length, 1)
  assert.equal(fight([6, 1]).ask.t, 'main', 'already won')
  assert.equal(fight([1, 6]).ask.t, 'main', '4 against 7: +2 is not enough')
})
test('Ginger Cool: changes one Spawn die', () => {
  const g = table('r', ['Ginger Cool'], [3, 2]) // yellow 2
  g.card = { key: 'neural', ...OBJECTIVES.neural }
  g.updeck = []
  const k = g.who.r.hand[0]
  g.who.r.at = 'b6'
  play(g, { a: 'end', keep: k })
  assert.equal(g.ask.t, 'int'); play(g, k)
  assert.ok(g.ask.from.includes('y5') && g.ask.from.includes('r2')); assert.ok(!g.ask.from.includes('r5') && !g.ask.from.includes('y2'))
  play(g, 'r2')
  assert.equal(g.s.r2.b, 1); assert.equal(g.s.y2.b, 0); assert.ok(g.who.r.discard.includes(k))
})
test('Ping Nexus and Nootropic Bloom: 1 purple for somebody else, not for yourself', () => {
  const g = pair(['Data Steal', 'Ping Nexus'], ['Nootropic Bloom'])
  const c = [idOf('Data Steal')]
  assert.ok(g.cannot({ a: 'upload', col: 'b', c, help: [[idOf('Ping Nexus')]] }))
  const k = idOf('Nootropic Bloom')
  assert.ok(g.cannot({ a: 'execute', c: [idOf('Ping Nexus')], help: [[k]] }))
  play(g, { a: 'move', c, help: [[k]] })
  assert.equal(g.ask.mp, 2); assert.deepEqual(g.who.g.hand, []); assert.deepEqual(g.who.g.discard, [k])
})
test('Carbon Clone: doubles one played card, from any hand', () => {
  for (const mine of [true, false]) {
    const g = pair(['Data Scan', 'Data Steal', ...(mine ? ['Carbon Clone'] : [])], mine ? [] : ['Carbon Clone'])
    const k = idOf('Carbon Clone'); const c = [idOf('Data Scan'), idOf('Data Steal')]
    assert.ok(g.cannot({ a: 'move', c, help: [[k]] })); assert.ok(g.cannot({ a: 'move', c: [...c, k], help: [[k, c[0]]] }))
    play(g, { a: 'move', c, help: [[k, c[0]]] })
    assert.equal(g.ask.mp, 5); assert.equal(g.holder(k), undefined)
  }
})
test('Root Access: the bottom card goes back, its commands join the next action', () => {
  const g = table('r', ['Root Access', 'Data Steal', 'Apprentice'])
  const [root, steal] = g.who.r.hand
  const low = idOf('Decrypt'); g.who.r.deck = ['s4-47', low]
  play(g, { a: 'execute', c: [root] })
  assert.equal(g.ask.card, low); play(g, 'top')
  assert.deepEqual(g.who.r.deck, [low, 's4-47']); assert.ok(g.who.r.hand.includes(root))
  assert.ok(g.cannot({ a: 'execute', c: [root] }), 'once a turn')
  play(g, { a: 'move', c: [steal] }); assert.equal(g.ask.mp, 3); play(g, 'done')
  assert.equal(g.bonus, '')
})
test('Copycat: another card’s Execute, and both stay', () => {
  const g = table('r', ['Copycat', 'Console Cowboy', 'DNI Reboot', 'Read Request Intercept'])
  const [copy, cow, dni, rri] = g.who.r.hand
  g.s.r6.b = 2
  assert.ok(g.cannot({ a: 'execute', c: [copy, dni] }), 'a Reveal is not an Execute')
  play(g, { a: 'execute', c: [copy, cow] })
  assert.equal(g.s.r6.b, 0); assert.equal(g.who.r.hand.length, 4)
  g.s.r6.b = 1
  assert.ok(g.cannot({ a: 'execute', c: [copy, cow] }), 'once a turn'); play(g, { a: 'execute', c: [cow] }); assert.equal(g.s.r6.b, 0)
  g.revealed = []
  play(g, { a: 'execute', c: [copy, rri] }); assert.ok(!g.ask.from.includes(rri)); play(g, 'done')
  assert.equal([...g.who.r.hand, ...g.who.r.deck].filter((i) => i === rri).length, 1, 'it puts itself under the deck')
})
test('a white Spark captures the Program you choose', () => {
  const g = table()
  Object.assign(g.s.g2.p, { b: 1, r: 2 })
  const [a] = through(g.spark('g2', 'w'), 'g2:b')
  assert.deepEqual(a.from, ['g2:b', 'g2:r'])
  assert.deepEqual(g.s.g2.cap, ['b']); assert.equal(g.s.g2.p.r, 2)
})
test('an explosion asks for the order only when the supply could run out', () => {
  const g = table(); g.phase = 'smc'
  g.s.g6.gd = 'b'; g.s.g1.b = 2
  for (const id of ['b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'y1', 'y2', 'y3']) g.s[id].b = 2
  g.s.y5.b = 1 // 21 out, 4 left, 5 to place
  const [a] = through(g.spark('g6'), 'g1')
  assert.equal(a.from.length, 5)
  assert.equal(g.s.g1.gd, 'b'); assert.equal(g.s.g2.b, 1)
  const h = table(); h.phase = 'smc'; h.s.g6.gd = 'b'; h.s.g1.b = 2
  now(h.spark('g6')); assert.equal(h.s.g1.gd, 'b')
})
test('two Guardians side by side explode until you lose, without asking', () => {
  const g = table(); g.phase = 'smc'
  g.s.g6.gd = 'b'; g.s.g1.gd = 'b'
  assert.throws(() => now(g.spark('g6')), /left to place|chain/)
})
test('the objective’s Sparks: you choose the order when one explodes', () => {
  const g = table(); g.phase = 'smc'
  g.s.r6.gd = 'b'
  const asked = through(g.sparksOn(['r6', 'b6'], 'x'), 'r6')
  assert.equal(asked.length, 1); assert.equal(g.s.b6.b, 1); assert.equal(g.s.r1.b, 1)
  through(g.sparksOn(['r6', 'b6'], 'x'), 'done'); assert.equal(g.s.b6.b, 2); assert.equal(g.s.r1.b, 2)
})
test('SMC Attack: you choose the battles when a Guardian helps the next one', () => {
  const fight = (next) => { const g = table('r', [], [6, 1, 6, 1]); g.updeck = []; g.who.r.turns = 2; g.who.r.at = 'y6'; g.s[next].p.r = 1; g.s[next].b = 1; g.s.r3.p.r = 3; g.s.r3.gd = 'b'; play(g, { a: 'end' }); return g }
  const g = fight('r2')
  assert.deepEqual(g.ask.from, ['r2', 'r3']); play(g, 'r3')
  assert.match(g.ask.title, /attacks/); assert.ok(!smc(g.s.r3) && !smc(g.s.r2))
  assert.match(fight('b1').ask.title, /attacks/, 'far apart: not asked')
})
test('start of turn: HackMan first or Alpha-Moby first', () => {
  for (const first of ['smc', 'obj3']) {
    const g = table('r', [], [2, 3])
    g.card = { key: 'hackman', ...OBJECTIVES.hackman }; g.hackRule = true; g.hackAside = true; g.fixed = [2, 3, 5, 1]
    play(g, { a: 'end' })
    assert.deepEqual(g.ask.from, ['smc', 'obj3']); play(g, first)
    assert.ok(g.s.r6.hack); assert.equal(g.who.r.at, 'g3')
    assert.equal(g.s.g3.b, first === 'smc' ? 0 : 1, 'the Spark on your old space is wiped out by the HackMan'); assert.equal(g.s.r6.b, 0)
    assert.equal(g.ask.t, 'main')
  }
})
test('a mixed stack: which Spark moves first, and which is removed', () => {
  const g = table(); g.phase = 'smc'
  Object.assign(g.s.p1, { b: 1, w: 1 }); g.s.p2.b = 2
  assert.equal(through(g.drift('p', 1), 'p1:sw').length, 1)
  assert.equal(g.s.p2.gd, 'w'); assert.equal(g.s.p3.b, 1)
  Object.assign(g.s.p5, { b: 1, w: 1, cap: ['g'] })
  through(g.takeSpark('p5'), 'p5:sw')
  assert.deepEqual([g.s.p5.b, g.s.p5.w, g.s.p5.cap.length], [1, 0, 0])
  Object.assign(g.s.r1, { b: 1, w: 1 })
  now(g.drift('r', 1)); assert.equal(sparks(g.s.r2), 2)
})
/** A table with this objective out. */
const facing = (key, d = 'r', hand = [], dice = []) => { const g = table(d, hand, dice); g.card = { key, ...OBJECTIVES[key] }; g.phase = 'command'; return g }
const met = (g) => g.goal().met
const win = (g, ...a) => { g.phase = 'smc'; return through(PLAY[g.card.key].win(g), ...a) }
const lose = (g, ...a) => { g.phase = 'smc'; return through(PLAY[g.card.key].lose(g), ...a) }
const where = (g, f) => g.all().filter((i) => f(g.s[i])).sort()
const black = (g) => Object.fromEntries(where(g, (s) => s.b).map((i) => [i, g.s[i].b]))

test('objectives: 12 copper, every one is played, and you can choose or draw one', () => {
  assert.equal(Object.values(OBJECTIVES).filter((o) => !o.level).length, 12)
  for (const k in OBJECTIVES) assert.ok(PLAY[k].text(['r', 'b']).startsWith('Goal') && PLAY[k].parts, k)
  assert.equal(new Game({ deckers: ['r'], seed: 1, copper: 'keycode' }).cycles[0], 'keycode')
  assert.equal(new Set(Array.from({ length: 200 }, (_, s) => new Game({ deckers: ['r'], seed: s, copper: 'random' }).cycles[0])).size, 12)
})
test('Knowledge is the Price of Freedom', () => {
  const g = facing('knowledge', 'r', ['Sabotage', 'Infiltrate'])
  g.area = [idOf('Livewire Voodoo')]
  const x = { a: 'upgrade', c: [...g.who.r.hand], up: g.area[0], drop: g.who.r.hand[0] }
  assert.match(g.cannot(x), /red Program/)
  g.s.b2.p.r = 2; g.s.y3.p.r = 1
  const left = g.left('r')
  play(g, x); assert.deepEqual(g.ask.from.sort(), ['b2', 'y3']); play(g, 'b2')
  assert.deepEqual([g.onCard.r, g.s.b2.p.r, g.left('r')], [1, 1, left]); assert.equal(met(g), false)
  g.onCard.r = 3; assert.ok(met(g))
  win(g, 'g1', 'g1', 'g2'); assert.deepEqual([g.s.g1.p.r, g.s.g2.p.r, g.onCard.r], [2, 1, 0])
  const h = facing('knowledge'); lose(h, 'g1', 'g5'); assert.deepEqual(black(h), { g1: 1, g5: 1 })
  const k = facing('knowledge'); k.onCard.r = 1; lose(k, 'g1'); assert.deepEqual(black(k), { g1: 1 })
  const all = facing('knowledge'); all.onCard.r = 2; lose(all); assert.deepEqual(black(all), {})
})
test('Hot-Wire', () => {
  const g = facing('hotwire'); g.s.r1.p.g = 3; g.s.r2.i = 'g'
  assert.equal(met(g), false, 'Programs only'); g.s.r2.p.g = 1; assert.ok(met(g))
  const asked = win(g, 'b3'); assert.equal(g.s.b3.i, 'g'); assert.ok(!asked[0].from.includes('r2'))
  const h = facing('hotwire'); h.s.r1.p.g = 1; lose(h); assert.deepEqual(Object.keys(black(h)), ['r2', 'r3', 'r4', 'r5', 'r6'])
})
test('Keycode', () => {
  const g = facing('keycode'); Object.assign(g.s.r1.p, { b: 1, g: 1, y: 1, r: 2 })
  assert.equal(met(g), false); g.s.r1.p.r = 1; assert.ok(met(g))
  const asked = win(g, 'y', 'g4'); assert.equal(g.s.g4.i, 'y'); assert.equal(asked[1].from.length, 12)
  lose(g); assert.deepEqual(Object.keys(black(g)), ['b1', 'g1', 'p1', 'r1', 'y1'])
})
test('Clockwork Plague', () => {
  const g = facing('clockwork'); g.s.r1.p.r = 3; g.s.r2.p.r = 1
  assert.equal(met(g), false); lose(g); assert.deepEqual(black(g), {}, '2 spaces: no Sparks')
  g.s.r3.p.r = 1; assert.ok(met(g)); win(g, 'p1'); assert.equal(g.s.p1.i, 'y')
  const h = facing('clockwork'); h.s.r1.p.r = 3; lose(h, 'r2', 'r2', 'r2'); assert.equal(h.s.r2.gd, 'b')
})
test('Double-Switch', () => {
  const g = facing('doubleswitch'); g.s.r4.b = 1; assert.equal(met(g), false); g.s.r4.w = 1; assert.ok(met(g))
  g.s.b4.b = 1
  win(g, 'r4', 'r4:sb', 'b4', 'done'); assert.deepEqual([g.s.r4.b, g.s.r4.w, g.s.b4.b, g.s.b4.p.g], [0, 1, 0, 1])
  const h = facing('doubleswitch'); lose(h); assert.deepEqual(black(h), { b4: 1, g4: 1, r4: 1, y4: 1 })
})
test('Garbage Detail', () => {
  const g = facing('garbage')
  const closed = g.all().filter((i) => !g.open(i)); assert.ok(closed.length, 'the first network has closed spaces')
  const at = closed[0]
  g.who.r.at = g.all().find((i) => g.open(i)); assert.equal(met(g), false)
  g.who.r.at = at; assert.ok(met(g))
  const odd = g.adj[at].find((i) => i[1] % 2); const even = g.adj[at].find((i) => i[1] % 2 === 0)
  g.s[odd].b = 1; assert.ok(met(g)); g.s[even].b = 1; assert.equal(met(g), false); g.s[even].b = 0; g.s[odd].b = 0
  g.s[even].gd = 'b'; assert.ok(met(g), 'a Guardian is no Spark'); g.s[even].gd = null
  win(g, 'b1'); assert.equal(g.s.b1.i, 'b')
  lose(g, odd, odd); assert.deepEqual(black(g), { [at]: 1, [odd]: 2 })
  const n = rng(3); for (let k = 0; k < 40; k++) assert.ok(Object.values(network(randomNet(n, true)).adj).some((a) => a.length === 6))
})
test('Access Denied', () => {
  const g = facing('denied'); for (const k of [1, 2, 3, 4]) g.s['p' + k].p.b = 1
  assert.equal(met(g), false); g.s.p1.i = 'b'; assert.ok(met(g))
  win(g, 'p5', 'p6'); assert.deepEqual([g.s.p5.p.r, g.s.p6.i], [1, 'b'])
  const h = facing('denied'); h.s.p1.p.b = 1; h.s.p2.i = 'b'; lose(h); assert.deepEqual(Object.keys(black(h)), ['p3', 'p4', 'p5', 'p6'])
})
test('Alert to Our Presence', () => {
  const g = facing('alert', 'r', [], [2, 3, 4, 5])
  g.s.r6.p.r = 1
  through(PLAY.alert.setup(g), 'r6:r'); assert.deepEqual([g.s.r6.p.r, g.s.r6.p.g], [0, 1])
  assert.equal(met(g), false); g.s.b2.i = 'g'; assert.ok(met(g))
  assert.deepEqual([1, 2, 3, 4].map(PLAY.alert.need), [1, 2, 2, 3])
  lose(g); assert.deepEqual(black(g), { g2: 1, p5: 1, r4: 1, y3: 1 })
  win(g, 'b3'); assert.equal(g.s.b3.i, 'b')
})
test('Roman Candle: a random Spark each turn, and the order is asked only when it matters', () => {
  for (const danger of [false, true]) {
    const g = facing('candle', 'r', [], [2, 3, 5, 1, 1, 1, 1, 1]); g.smc = { ...g.smc, spawn: [[0, 0]] }
    if (danger) g.s.p4.gd = 'b'
    play(g, { a: 'end' })
    if (danger) { assert.deepEqual(g.ask.from, ['smc', 'o31']); play(g, 'o31') }
    assert.equal(g.ask.t, 'main'); assert.equal(Object.values(black(g)).reduce((a, b) => a + b, 0), 2); assert.equal(g.s.r6.b, 1)
  }
  const g = facing('candle'); assert.equal(met(g), false); g.s.r3.i = 'b'; assert.ok(met(g))
  const asked = win(g, 'b', 'g', 'y', 'r', 'r', 'b'); assert.ok(asked[0].programs)
  assert.deepEqual([1, 2, 3, 4, 5, 6].map((k) => programs(g.s['r' + k])), [1, 1, 1, 1, 1, 1]); assert.equal(g.s.r5.p.r, 1)
  lose(g); assert.deepEqual(Object.keys(black(g)), ['b6', 'g6', 'p6', 'y6'])
})
test('Misdirection', () => {
  const g = facing('misdirection'); g.s.r6.p.y = 1; assert.equal(met(g), false); g.s.p6.p.y = 1; assert.ok(met(g))
  win(g, 'y2'); assert.equal(g.s.y2.i, 'r')
  const h = facing('misdirection'); h.s.r6.p.y = 1
  const asked = lose(h, 'b6'); assert.deepEqual(asked[0].from, ['b6', 'g6', 'y6', 'p6']); assert.deepEqual(black(h), { b6: 2, r6: 1 })
})
test('Shattered Glass: each Modify puts 1 yellow on the card', () => {
  const g = facing('glass', 'y', ['Reroute'])
  Object.assign(g.s.y6.p, { y: 2 }); g.s.y6.b = 1
  play(g, { a: 'modify', c: [...g.who.y.hand], col: 'g' })
  assert.deepEqual([g.onCard.y, g.s.y6.p.g, g.s.y6.p.y], [1, 1, 1]); assert.equal(g.left('y'), 13); assert.equal(met(g), false)
  g.onCard.y = 2; assert.ok(met(g))
  const asked = win(g, 'b1', 'b2', 'b3'); assert.deepEqual([g.s.b1.p.r, g.s.b2.p.r, g.s.b3.i, g.onCard.y], [1, 1, 'y', 0]); assert.ok(!asked[2].from.includes('p1'))
  const h = facing('glass'); h.onCard.y = 1; lose(h); assert.deepEqual(black(h), { b6: 1, p6: 1, r6: 1, y1: 1 }); assert.equal(h.onCard.y, 0)
})
test('hundreds of whole games: nothing breaks, and every one can be replayed', () => {
  let won = 0, over = 0, gold = 0
  for (let s = 1; s <= 400; s++) {
    const teams = [['r'], ['b'], ['g', 'y'], ['r', 'b', 'g'], ['r', 'b', 'g', 'y']]
    const setup = { deckers: teams[s % 5], seed: s, random: s % 2 === 0, copper: s % 3 ? 'random' : undefined }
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

test('the tutorial can be played to the end, each step as written', () => {
  for (const ch of CHAPTERS.filter((c) => !c.setup)) {
    const g = learnTable(ch)
    for (const st of ch.steps) {
      if (!st.do) continue
      assert.equal(g.answer(st.do), null, `${ch.id}: ${st.t}`)
      assert.ok(right(st.do, st.do) && !right(st.do, 'nonsense'))
    }
    assert.equal(g.ask.t, 'main', ch.id)
    assert.ok(!g.over && ch.steps.at(-1).end)
    learnTable(ch, g.answers) // and replays
    for (const i of [ch.pic, ...ch.steps.map((s) => s.pic)].filter(Boolean)) assert.ok(existsSync(`img/${i}.webp`), i)
  }
  for (const h of HOWTO) assert.ok(existsSync(`img/${h[0]}.webp`), h[0])
})
test('the tutorial shows what its words say', () => {
  const at = (id, title) => { const ch = CHAPTERS.find((c) => c.id === id); const n = ch.steps.findIndex((s) => s.t === title); assert.ok(n > 0, title); return learnTable(ch, ch.steps.slice(0, n).filter((s) => s.do).map((s) => s.do)) }
  let g = at('start', 'It is in'); assert.equal(g.s.g4.p.g, 1); assert.equal(g.who.r.at, 'g4')
  g = at('start', 'The machine moves first'); assert.equal(g.s.g4.b, 1)
  g = at('fight', 'You won'); assert.equal(sparks(g.s.r3), 0); assert.equal(g.s.r3.p.r, 2)
  g = at('fight', 'A Guardian'); assert.equal(g.s.r4.gd, 'b'); assert.equal(programs(g.s.r4), 0)
  g = at('fight', 'Explosion!'); for (const i of g.adj.r4) assert.equal(sparks(g.s[i]), 1, i)
  assert.deepEqual([...g.adj.r4].sort(), ['p1', 'p2', 'r3', 'r5', 'r6'])
  g = at('around', 'You never moved'); assert.equal(g.s.b1.p.b, 1); assert.equal(g.who.b.at, 'b3'); assert.equal(g.s.b3.i, 'g')
  g = at('around', 'Goal met'); assert.ok(g.goal().met)
  g = at('cards', 'Refill'); assert.equal(sparks(g.s.y6), 0); assert.equal(g.s.y6.p.r, 1)
  g = at('cards', 'Reveal'); assert.equal(sparks(g.s.y1), 0)
  g = at('cycle', 'The machine attacks'); assert.equal(g.s.b2.p.r, 1); assert.equal(sparks(g.s.b2), 0); assert.equal(g.s.p4.p.b, 0)
  g = at('cycle', 'You made the goal'); assert.equal(g.card.side, 'win')
  g = at('cycle', 'The silver card'); assert.equal(g.card.key, 'neural')
})

test('the last lesson: the hints are always allowed, leave the game alone, and nearly always meet the goal', () => {
  const ch = CHAPTERS.at(-1)
  assert.ok(ch.setup && ch.steps.some((s) => s.live))
  let met = 0
  const seeds = [ch.setup.seed, 11, 12, 13, 14, 15, 16, 17]
  for (const seed of seeds) {
    const g = learnTable(ch, [], { ...ch.setup, seed })
    for (let k = 0; !g.over && g.ask.t !== 'upcards'; k++) {
      assert.ok(k < 200, `seed ${seed} goes on for ever`)
      if (g.ask.t === 'ok') { g.answer('ok'); continue }
      const was = JSON.stringify([g.s, g.who, g.area, g.updeck, g.log, g.answers])
      const h = advise(g)
      assert.ok(coach(g) && h.t && h.say)
      assert.equal(JSON.stringify([g.s, g.who, g.area, g.updeck, g.log, g.answers]), was)
      if (!h.do.length) g.answer(g.ask.done ? 'done' : g.ask.from[0])
      for (const x of h.do) assert.equal(g.answer(x), null, `${seed}: ${h.t}`)
    }
    if (g.card.side === 'win') met++
    else assert.notEqual(seed, ch.setup.seed)
    assert.deepEqual(new Game(g.setup, JSON.parse(JSON.stringify(g.answers))).log, g.log) // and goes on as a saved game
  }
  assert.ok(met >= 7, `met ${met}`)
})
test('hints in the middle of your own action, and with any legal play before', () => {
  for (let seed = 1; seed <= 25; seed++) {
    let n = seed * 7919
    const rnd = () => (n = (n * 48271) % 2147483647) / 2147483647
    const g = learnTable(CHAPTERS.at(-1), [], { deckers: ['r'], copper: '404', seed })
    for (let k = 0; k < 120 && !g.over && g.ask.t !== 'upcards'; k++) {
      if (g.ask.t !== 'ok' && k % 3 === 0) { coach(g); const h = advise(g); if (h.do.length) assert.equal(g.check(h.do[0]), null, `${seed}: ${h.t}`) }
      g.answer(botAnswer(g, rnd))
    }
  }
})
