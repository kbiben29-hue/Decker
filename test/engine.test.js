import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { ADVANCED, ALTERNATES, CARDS, DECKERS, OBJECTIVES, SMCS } from '../src/data.js'
import { fits, Game, most, pays, programs, randomNet, smc, sparks, network } from '../src/engine.js'
import { botAnswer } from '../src/bot.js'
import { MACHINES } from '../src/machines.js'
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
test('objectives: 12 silver, and you can choose or draw one', () => {
  const silver = Object.keys(OBJECTIVES).filter((k) => OBJECTIVES[k].level === 1)
  assert.equal(silver.length, 12)
  assert.equal(new Game({ deckers: ['r'], seed: 1 }).cycles[1], 'neural')
  assert.equal(new Game({ deckers: ['r'], seed: 1, silver: 'swarm' }).cycles[1], 'swarm')
  assert.equal(new Set(Array.from({ length: 200 }, (_, s) => new Game({ deckers: ['r'], seed: s, silver: 'random' }).cycles[1])).size, 12)
})
/** Put these pieces down: { r1: { b: 2, p: { r: 1 } } } */
const put = (g, o) => { for (const id in o) Object.assign(g.s[id], o[id], { p: { ...g.s[id].p, ...o[id].p } }); return g }
test('Null & Void: Sparks from your actions, Programs from the SMC Attack', () => {
  const g = facing('void', 'r', ['Sabotage', 'Infiltrate'], [6, 1]); g.acting = true
  put(g, { r6: { b: 2, p: { r: 1 } } }); g.infect('r6'); assert.equal(g.onCard.sb, 2); assert.equal(g.sparkLeft(), 23)
  put(g, { b1: { b: 1, w: 1 }, b3: { gd: 'b' } })
  now(g.spark('b1')); assert.deepEqual([g.onCard.sb, g.onCard.sw], [4, 1], 'Transformation')
  now(g.spark('b3', 'b', null)); assert.equal(g.onCard.sb >= 5, true, 'Explosion')
  const h = facing('void'); h.acting = false; put(h, { r6: { b: 2 } }); h.clearSmc('r6'); assert.equal(h.onCard.sb, 0, 'not in an Action step')
  const k = facing('void', 'r', [], [1, 6]); put(k, { r1: { b: 1, p: { r: 1, g: 2 } }, r2: { w: 1, cap: ['y'], p: { b: 1 } } })
  const part = k.smcPhase(); part.next(); assert.deepEqual(k.onCard, { b: 1, g: 2, y: 0, r: 1, sb: 0, sw: 0 })
  assert.equal(met(k), false); k.onCard.sb = 2; k.onCard.sw = 1; assert.ok(met(k))
  win(k, 'b1', 'b2', 'b3', 'g1', 'g2', 'g3', 'g4'); assert.deepEqual([k.s.b1.b, k.s.b2.b, k.s.b3.w, k.s.g1.p.b, k.s.g3.p.g, k.s.g4.p.r, k.onCard.sb], [1, 1, 1, 1, 1, 1, 0])
  const f = facing('void'); Object.assign(f.onCard, { sb: 2, r: 5 }); lose(f, 'r2'); assert.deepEqual(black(f), { r2: 1 }); assert.deepEqual([f.left('r'), f.sparkLeft()], [10, 22], 'out of the game')
})
test('Fireworks', () => {
  const g = facing('fireworks'); put(g, { b1: { i: 'r' }, g1: { i: 'r' }, g2: { i: 'b' } }); assert.ok(met(g))
  const asked = through(PLAY.fireworks.setup(g), 'g', 'y'); assert.deepEqual(asked[0].from, ['b', 'g', 'y']); assert.deepEqual([g.s.b1.i, g.s.g1.i, g.s.g2.i], ['y', 'g', 'b']); assert.equal(met(g), false)
  put(g, { b1: { i: 'r' } }); const to = g.adj.b1[0]; win(g, to, to, g.adj.b1[1]); assert.deepEqual(black(g), { [to]: 2, [g.adj.b1[1]]: 1 })
  const h = facing('fireworks'); lose(h); assert.deepEqual(Object.keys(black(h)), ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'])
  assert.deepEqual([1, 2, 3, 4].map(PLAY.fireworks.need), [2, 3, 3, 4])
})
test('Jacob’s Ladder', () => {
  const g = facing('jacob'); put(g, { r2: { b: 1 }, r3: { w: 1 } }); assert.ok(met(g)); g.s.r3.b = 1; assert.equal(met(g), false)
  put(g, { r2: { b: 0, gd: 'b' }, r3: { b: 1, w: 0 } }); assert.equal(met(g), false); put(g, { r3: { b: 0, gd: 'w' } }); assert.ok(met(g))
  const h = facing('jacob'); h.who.r.at = 'r5'
  put(h, { r4: { b: 1 }, b1: { b: 1 }, b2: { b: 1 }, b4: { b: 2 }, g3: { gd: 'b' }, g4: { b: 1 }, g5: { b: 1 }, y1: { b: 2 }, y2: { b: 1, w: 1 }, p6: { w: 1, cap: ['g'] }, p5: { p: { r: 1 } } })
  const asked = through(PLAY.jacob.end(h), 'y2:sb'); assert.equal(asked.length, 1)
  assert.deepEqual(black(h), { b1: 2, b3: 2, g4: 2, r4: 1 }, 'not on your own server, not onto a Guardian')
  assert.deepEqual([h.s.y1.gd, h.s.y2.w], ['b', 1], 'the first makes a Guardian, the other stays')
  assert.deepEqual([h.s.p5.w, h.s.p5.cap, h.s.p5.p.r], [1, ['g'], 1])
  const k = facing('jacob'); win(k, 'b1', 'g1'); assert.deepEqual(black(k), { b1: 1, g1: 1 })
  const l = facing('jacob'); lose(l); assert.deepEqual(black(l), { r1: 1, r6: 2 })
})
test('Hacker’s Palace', () => {
  const g = facing('palace'); put(g, { p1: { i: 'r' }, p2: { i: 'b' } }); assert.ok(met(g))
  const far = g.all().filter((i) => i[0] !== 'p' && !g.adj[i].some((x) => x[0] === 'p'))
  const asked = through(PLAY.palace.setup(g), far[0], far[1]); assert.deepEqual(asked[0].from, far); assert.ok(!asked[1].from.includes(far[0])); assert.deepEqual([g.s[far[0]].i, g.s[far[1]].i, g.s.p1.i], ['r', 'b', null])
  const h = facing('palace'); put(h, { p1: { i: 'y' }, p2: { i: 'b' }, p3: { i: 'g' }, r3: { b: 1, w: 1, cap: ['g'], p: { y: 1 } } })
  win(h, 'p1', 'p3', 'r3'); assert.deepEqual(h.palace, { at: 'r3', stack: ['y', 'g', 'r', 'r'] }); assert.deepEqual([sparks(h.s.r3), h.s.r3.p.y, h.s.p2.i, h.instLeft('r'), h.instLeft('y')], [0, 1, 'b', 3, 4])
  for (let n = 0; n < 3; n++) now(h.spark('r3')); assert.equal(h.instLeft('r'), 0)
  now(h.spark('r3')); assert.deepEqual([h.palace, sparks(h.s.r3), h.instLeft('r')], [null, 0, 5], 'no red left')
  const k = facing('palace'); k.palace = { at: 'b3', stack: ['y', 'g'] }; k.guardian('b3', 'b'); assert.equal(k.palace, null)
  k.s.b3.gd = null; lose(k); assert.deepEqual(black(k), { g3: 2, p3: 2, r3: 2, y3: 2 })
})
test('Scrambler', () => {
  const g = facing('scrambler', 'r', [], [2]); put(g, { r5: { p: { r: 2 } }, g5: { p: { b: 2, y: 1, g: 1 } } }); assert.equal(met(g), false)
  now(PLAY.scrambler.end(g)); assert.deepEqual(g.s.g5.p, { b: 1, g: 2, y: 0, r: 1 }); assert.ok(met(g))
  win(g, 'b5', 'p5'); assert.deepEqual(black(g), { b5: 1, p5: 1 })
  const h = facing('scrambler'); put(h, { r5: { p: { r: 2 } } }); lose(h, 'b5', 'r5', 'r5', 'g5'); assert.deepEqual([h.s.r5.b, h.s.b5.b, h.s.g5.b, h.s.y5.b, h.s.p5.b], [2, 2, 2, 1, 1])
})
test('Viral Overload', () => {
  const g = facing('viral'); const open = g.all().filter((i) => g.open(i)); for (const i of open.slice(0, 4)) g.s[i].p.r = 1
  const shut = g.all().find((i) => !g.open(i)); g.s[shut].p.r = 1; assert.equal(met(g), false); g.s[open[4]].p.r = 1; assert.ok(met(g))
  const h = facing('viral'); put(h, { y1: { p: { r: 1 } } }); win(h, 'y4'); assert.deepEqual(Object.keys(black(h)), ['y2', 'y3', 'y4', 'y5', 'y6'])
  const k = facing('viral'); put(k, { y1: { p: { r: 1 } } }); lose(k); assert.equal(Object.keys(black(k)).length, 11)
})
test('Swarm: one random server, and Sparks only spawn there', () => {
  const g = facing('swarm', 'r', [], [3, 4, 4]); put(g, { y2: { b: 1 }, y3: { gd: 'b' } }); g.adj.y3.forEach((i) => assert.ok(!g.s[i].gd))
  g.fixed = ['bgyrp'.indexOf('y') + 1]; now(PLAY.swarm.setup(g)); assert.equal(g.swarm, 'y'); assert.deepEqual(black(g), { y1: 1, y2: 1, y4: 1, y5: 1, y6: 1 }); assert.equal(met(g), false)
  g.fixed = [5, 1, 1]; play(g, { a: 'end' }); assert.equal(g.s.y5.b, 2, 'only the space is rolled')
  for (const i of g.on('y')) put(g, { [i]: { b: 0, gd: null } }); assert.ok(met(g))
  win(g); assert.deepEqual(Object.keys(black(g)).filter((i) => i[0] === 'y'), ['y1', 'y3', 'y5'])
  const h = facing('swarm'); h.swarm = 'b'; lose(h); assert.equal(Object.keys(black(h)).length, 6)
})
test('Dreams in Vermilion', () => {
  const g = facing('dreams'); put(g, { r1: { i: 'g' } }); assert.ok(met(g)); assert.equal(PLAY.dreams.spawn(g), 'r')
  through(PLAY.dreams.setup(g), 'b'); assert.equal(g.s.r1.i, 'b'); assert.equal(met(g), false)
  put(g, { r1: { i: 'g' } }); win(g, 'b', 'y2'); assert.deepEqual([g.s.r1.i, g.s.y2.i], [null, 'b']); assert.deepEqual(Object.keys(black(g)), [...g.adj.y2].sort())
  const h = facing('dreams'); const near = h.all().find((i) => i[0] !== 'r' && h.adj[i].some((x) => x[0] === 'r')); const far = h.all().find((i) => i[0] !== 'r' && !h.adj[i].some((x) => x[0] === 'r'))
  for (const i of ['r2', near, far]) h.s[i].p.g = 2
  lose(h); assert.deepEqual([h.s.r2.p.g, h.s[near].p.g, h.s[far].p.g], [0, 0, 2]); assert.equal(Object.keys(black(h)).length, 6)
})
test('Access Shutdown', () => {
  const g = facing('shutdown'); put(g, { r6: { p: { r: 1 } }, b1: { p: { r: 1 } } }); assert.ok(met(g))
  through(PLAY.shutdown.end(g), 'r6'); assert.equal(met(g), false); now(PLAY.shutdown.end(g)); assert.equal(g.s.b1.p.r, 0)
  now(PLAY.shutdown.end(g)); assert.deepEqual(black(g), { r6: 2 })
  const h = facing('shutdown'); win(h); assert.deepEqual(black(h), { r6: 1 })
  const k = facing('shutdown'); k.who.r.at = 'g2'; lose(k); assert.deepEqual(black(k), { g2: 2 })
})
test('Reduct or Reboot: a miss plays the cycle again with another silver card', () => {
  const g = facing('reduct'); for (const i of ['r6', 'b6', 'g5']) g.s[i].p[i[0]] = 2
  g.s.y1.p.r = 1; assert.equal(met(g), false); g.s.y1.p.y = 1; assert.ok(met(g)); g.s.r1.p.r = 1; assert.equal(met(g), false)
  g.s.r2.gd = 'b'; win(g); assert.deepEqual(Object.keys(black(g)), ['r3', 'r4', 'r5'])
  let n = 0
  for (let s = 1; s < 80 && n < 5; s++) {
    const h = new Game({ deckers: ['r'], seed: s, silver: 'reduct' }); const r = rng(s); const seen = []
    while (!h.over) { if (h.ask.t === 'ok' && /^Cycle/.test(h.ask.title)) seen.push([h.cycle, h.card.key]); h.answer(botAnswer(h, r)) }
    if (seen.length < 3) continue
    n++; assert.deepEqual([seen[1], seen[2][0]], [[1, 'reduct'], 1]); assert.notEqual(seen[2][1], 'reduct'); assert.equal(OBJECTIVES[seen[2][1]].level, 1); if (seen[3]) assert.deepEqual(seen[3], [2, 'hackman'])
  }
  assert.ok(n)
})
test('Data Overload', () => {
  const g = facing('overload'); const look = () => PLAY.overload.look(g)
  const blue = (...l) => l.forEach((i) => { g.s[i].p.b = 1 })
  blue('b1', 'b2', 'r1'); g.s.r2.i = 'b'; assert.deepEqual(look().ready, ['b', 'r']); assert.equal(met(g), false)
  blue(...g.on('b'), ...g.on('r')); assert.equal(met(g), false, 'two servers alone are not enough')
  blue(...g.on('g'), ...g.on('p'), ...g.on('y')); assert.ok(met(g))
  const h = facing('overload'); win(h); assert.deepEqual(Object.keys(black(h)), ['r1', 'r3', 'y1', 'y3'])
  const k = facing('overload'); lose(k); assert.deepEqual(black(k), { r1: 2, r3: 1, r5: 1, y1: 1, y3: 1, y5: 1 })
})
test('objectives: 12 gold, and you can choose or draw one', () => {
  const gold = Object.keys(OBJECTIVES).filter((k) => OBJECTIVES[k].level === 2)
  assert.equal(gold.length, 12)
  for (const k of gold) assert.ok(PLAY[k].why, k)
  assert.equal(new Game({ deckers: ['r'], seed: 1 }).cycles[2], 'hackman')
  assert.equal(new Game({ deckers: ['r'], seed: 1, gold: 'web' }).cycles[2], 'web')
  assert.equal(new Set(Array.from({ length: 300 }, (_, s) => new Game({ deckers: ['r'], seed: s, gold: 'random' }).cycles[2])).size, 12)
})
const end = (g, ...a) => through(PLAY[g.card.key].end(g), ...a)
const setup = (g, ...a) => through(PLAY[g.card.key].setup(g), ...a)
const P = (c, n = 1) => ({ p: { [c]: n } })
test('Message Queue: pieces in order, by Shift, onto the card', () => {
  const g = facing('queue', 'r', ['Shift II', 'Shift II'].slice(0, 0)); g.who.r.hand = Object.values(CARDS).filter((c) => /^g+$/.test(c.s)).slice(0, 6).map((c) => c.id)
  put(g, { r6: { p: { r: 1, y: 1, b: 1, g: 1 }, w: 1, cap: ['b'] } })
  const push = (k) => {
    if (g.ask.t === 'main') play(g, { a: 'shift', c: [g.who.r.hand[0]] })
    play(g, `r6:${k}`)
  }
  push('y'); assert.ok(!g.ask.from.includes('card'), 'yellow is not first'); play(g, 'r5')
  put(g, { r6: P('y') })
  for (const k of ['r', 'y', 'b', 'g', 'sw']) { push(k); assert.ok(g.ask.from.includes('card'), k); play(g, 'card') }
  assert.deepEqual(g.queue, ['r', 'y', 'b', 'g', 'sw']); assert.ok(met(g)); assert.equal(g.s.r6.cap.length, 0)
  assert.equal(g.sparkLeft(), 24); assert.equal(g.left('b'), 13); assert.equal(g.left('y'), 12)
  g.who.r.at = 'r5'; assert.equal(met(g), false)
})
test('SimSmudge: the SMC attacks at the end of every turn', () => {
  const g = facing('smudge')
  for (const i of g.all()) if (!g.open(i)) g.s[i].p.y = 1
  assert.equal(met(g), false); put(g, { r1: P('g'), r3: P('g'), r5: P('g') }); assert.ok(met(g))
  put(g, { b1: { b: 1, ...P('y') } })
  const asked = end(g, 'ok'); assert.match(asked[0].title, /SimSmudge/); assert.equal(g.s.b1.p.y, 0); assert.equal(g.s.b1.b, 1); assert.equal(g.phase, 'command')
  assert.equal(end(facing('smudge')).length, 0, 'nothing happened: not shown')
})
test('Roman Road', () => {
  const g = facing('road')
  for (const i of g.all()) if (!['y', 'g', 'b'].includes(i[0])) g.s[i].p.b = 1
  assert.equal(PLAY.road.parts(g)[0][1], true); assert.equal(met(g), false)
  for (const i of g.on('g')) g.s[i].i = 'b'
  assert.ok(met(g)); g.s.r6.p.b = 0; assert.equal(met(g), false)
})
test('Blackout: odd spaces are closed to your avatar, not to your ghost', () => {
  const g = facing('blackout'); put(g, { r1: P('b', 2), r3: { i: 'b' }, b1: P('b') })
  setup(g); assert.deepEqual([g.s.r1.p.b, g.s.r3.i, g.s.b1.p.b], [0, 'b', 1])
  assert.equal(g.stepCost('r6', 'r1', [], false), null); assert.equal(g.stepCost('r6', 'r1', [], true), 1); assert.equal(g.stepCost('r6', 'r2', [], false), 1)
  put(g, { r1: P('b'), r5: P('b') }); assert.ok(met(g))
})
const mover = (key) => { const g = facing(key); g.who.r.hand = Object.values(CARDS).filter((c) => /^b+$/.test(c.s)).sort((a, b) => b.s.length - a.s.length).slice(0, 4).map((c) => c.id); return g }
test('Distributed Defense: a Move that ends away from home brings a Guardian', () => {
  const g = mover('defense'); put(g, { r6: P('b'), r3: P('b'), g4: P('b') })
  play(g, { a: 'move', c: [g.who.r.hand[0]] }); play(g, { to: 'r3' }); play(g, { to: 'g4' }); assert.equal(g.s.g4.gd, null); play(g, 'done')
  assert.equal(g.s.g4.gd, 'b'); assert.equal(g.who.r.at, 'g4')
  const h = mover('defense'); play(h, { a: 'move', c: [h.who.r.hand[0]] }); play(h, { to: 'r3' }); if (h.ask.t === 'move') play(h, 'done'); assert.equal(h.all().some((i) => smc(h.s[i])), false)
  through(PLAY.defense.first(h)); assert.deepEqual(black(h), { p1: 1 })
  h.s.r3.i = 'y'; assert.equal(met(h), false); h.s.r3.i = 'r'; assert.ok(met(h))
})
test('Waterfall: Sparks go down past Guardians, then one on your space', () => {
  const g = facing('waterfall'); put(g, { r1: { b: 1 }, r2: { gd: 'b' }, r3: { b: 1 }, r5: { b: 2 }, g5: { b: 1 } })
  end(g); assert.deepEqual(black(g), { g5: 1, r1: 2, r4: 2, r6: 1 })
  const h = facing('waterfall'); put(h, { r1: { b: 2 }, r2: { b: 2 }, r6: { i: 'y' } })
  end(h); assert.equal(h.s.r1.gd, 'b'); assert.deepEqual(black(h), { r2: 1 }, 'the second one is blocked')
  const k = facing('waterfall'); put(k, { r2: { b: 2 }, r3: { b: 1, w: 1 }, r1: { gd: 'b' }, r6: { i: 'y' } })
  end(k, 'r3:sw'); assert.equal(k.s.r2.gd, 'w'); assert.deepEqual(black(k), { r3: 1 })
  assert.equal(met(k), false); assert.ok(met(facing('waterfall')))
})
test('Mirror Map', () => {
  const g = facing('mirror'); assert.equal(met(g), false, 'empty servers lack colours')
  const same = { 1: P('b'), 2: { b: 2, w: 0 }, 3: P('g'), 4: { p: { y: 1, r: 2 } } }
  for (const t of 'rp') put(g, Object.fromEntries(Object.entries(same).map(([k, v]) => [t + k, v])))
  assert.ok(met(g)); put(g, { p1: { i: 'r' }, r6: { gd: 'b' } }); assert.ok(met(g), 'Installations and Guardians do not count')
  g.s.p2.b = 1; g.s.p2.w = 1; assert.ok(met(g), 'either colour of Spark'); g.s.p2.w = 0; assert.equal(met(g), false)
  assert.match(PLAY.mirror.parts(g)[0][0], /purple.*different on 2$/)
})
test('Neutrino-Scanner: no spawning, and Sparks run to your space 6', () => {
  const g = facing('neutrino'); put(g, { r1: { b: 2 }, r3: { b: 1 } })
  end(g); assert.deepEqual(black(g), { r1: 2, r2: 1, r3: 1, r6: 2 }); assert.equal(met(g), false)
  const h = facing('neutrino'); put(h, { r6: { b: 2 }, r1: { b: 1 }, r2: { b: 1 } })
  assert.equal(end(h, 'r2', ...['r1', 'done'].slice(0, 0)).length, 1); assert.equal(h.s.r6.gd, 'b')
  const two = pair([], []); two.card = { key: 'neutrino', ...OBJECTIVES.neutrino }; two.phase = 'command'; end(two); assert.deepEqual(black(two), { g1: 1, g2: 1, g3: 1 })
  const s = facing('neutrino', 'r'); s.card.level = 2; play(s, { a: 'end' }); assert.ok(!s.log.some((l) => /spawns/.test(l)))
})
test('Insert Misinformation: push it home, then back', () => {
  const g = facing('trojan'); assert.equal(met(g), false)
  const r = PLAY.trojan.setup(g); let q = r.next(); while (!q.done) { assert.ok(q.value.from.every((i) => i[1] === '1')); q = r.next(q.value.from[0]) }
  const start = g.trojan.at
  assert.equal(g.sparkLeft(), 23); assert.equal(g.left('r'), 14)
  g.guardian(start, 'b'); assert.equal(g.trojan.at, start, 'a Guardian leaves it alone')
  g.trojan.at = 'r1'; assert.equal(g.pushable('b6').length, 0); assert.deepEqual(g.pushable('r1'), ['r1'])
  g.who.r.at = 'r1'; g.who.r.hand = [Object.values(CARDS).find((c) => c.s === 'g').id]
  play(g, { a: 'shift', c: [g.who.r.hand[0]] }); play(g, 'r1:tj'); play(g, 'r6')
  assert.deepEqual(g.trojan.stack, []); assert.equal(g.left('r'), 15); assert.equal(met(g), false)
  g.pushTrojan(start); assert.equal(g.trojan, null); assert.equal(g.sparkLeft(), 25)
  g.who.r.at = 'r6'; assert.ok(met(g))
  const e = facing('trojan'); for (const i of e.all().slice(0, 12)) e.s[i].b = 2; e.s.y6.p.r = 3; for (const i of e.on('b')) e.s[i].p.y = 2
  const f = PLAY.trojan.setup(e); let z = f.next(); while (!z.done) z = f.next(z.value.from[0])
  assert.equal(e.s.y6.p.r, 2, 'empty supply: from the network'); assert.equal(e.sparkLeft(), 0)
})
test('Flash Flood: a round trip past three other spaces 6', () => {
  const g = mover('flood'); for (const i of g.all()) g.s[i].p.b = 0
  through(PLAY.flood.first(g)); assert.deepEqual(black(g), { r6: 1 }); g.s.r6.b = 0
  for (const i of ['r6', 'p6', 'g6', 'b6']) g.s[i].i = 'b'
  play(g, { a: 'move', c: [g.who.r.hand[0]] }); for (const to of ['p6', 'g6', 'r6']) play(g, { to }); play(g, 'done'); assert.equal(g.onCard.b, 0, 'only two')
  g.s.r5.p.b = 1; g.s.r6.p.b = 1
  play(g, { a: 'move', c: [g.who.r.hand[0]] }); for (const to of ['p6', 'g6', 'b6']) play(g, { to })
  assert.match(PLAY.flood.note(g, g.ask), /3 of 3/); play(g, { to: 'r6' }); play(g, 'done'); play(g, 'r5')
  assert.equal(g.onCard.b, 1); assert.ok(met(g))
})
test('DNI Web: green on the odd spaces, and no walking off your server', () => {
  const g = facing('web'); put(g, { r2: P('b', 2), b2: P('r'), y4: { i: 'g' } })
  setup(g); assert.equal(where(g, (s) => s.p.g === 1).length, 15); assert.deepEqual([g.s.r2.p.b, g.s.b2.p.r, g.s.y4.i, g.left('g')], [0, 1, 'g', 0])
  assert.equal(g.stepCost('r3', 'g4', [], false), null); assert.equal(g.stepCost('r3', 'g4', [], true), 1)
  g.s.r3.i = 'b'; assert.equal(g.stepCost('r3', 'g4', [], false), 1); assert.equal(g.stepCost('r3', 'y1', [], false), 1)
  put(g, { b2: { p: { r: 1, y: 1, b: 1 } }, p2: { p: { r: 1, y: 2 } } }); assert.equal(met(g), false); g.s.p2.p.g = 1; assert.ok(met(g))
  const h = facing('web'); put(h, { r1: { w: 1, cap: ['b'] } }); const f = PLAY.web.setup(h); let z = f.next(); let n = 0; while (!z.done) { n++; z = f.next(z.value.from[0]) } assert.ok(n > 0); assert.equal(h.left('g'), 0)
})
test('hundreds of whole games: nothing breaks, and every one can be replayed', () => {
  let won = 0, over = 0, gold = 0
  const kinds = {}
  for (let s = 1; s <= 400; s++) {
    const teams = [['r'], ['b'], ['g', 'y'], ['r', 'b', 'g'], ['r', 'b', 'g', 'y']]
    const setup = { deckers: teams[s % 5], seed: s, random: s % 2 === 0, copper: s % 3 ? 'random' : undefined, silver: s % 4 ? 'random' : undefined, gold: s % 7 ? 'random' : undefined }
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
    over++; if (g.over.won) won++; if (g.cycle === 2) { gold++; (kinds[g.card.key] ??= [0, 0])[0]++; if (g.over.won) kinds[g.card.key][1]++ }
    if (s % 10 === 0) { const h = new Game(setup, JSON.parse(JSON.stringify(g.answers))); assert.deepEqual(h.log, g.log); assert.deepEqual(h.s, g.s) }
  }
  console.log({ over, gold, won, kinds })
  assert.ok(Object.keys(kinds).length >= 11, 'the gold cards get played')
})

test('every gold card, played from the first cycle: nothing breaks, and it can be replayed', () => {
  const tally = {}
  for (const key in OBJECTIVES) if (OBJECTIVES[key].level === 2) for (let s = 1; s <= (key === 'neutrino' ? 300 : 24); s++) { // random play seldom survives the Neutrino-Scanner
    const setup = { deckers: [['r'], ['y', 'b'], ['r', 'g', 'y'], ['r', 'b', 'g', 'y']][s % 4], seed: s, random: s % 3 === 0, copper: key }
    const g = new Game(setup)
    const r = rng(s * 7)
    while (!g.over) {
      const x = botAnswer(g, r)
      assert.equal(g.answer(JSON.parse(JSON.stringify(x))), null)
      if (g.ask.from && g.ask.t !== 'card') assert.ok(g.ask.from.length || g.ask.done, `${key}: nothing to choose: ${g.ask.title}`)
      assert.ok(g.over || [g.sparkLeft(), g.guardLeft(), g.left('b'), g.left('y')].every((n) => n >= 0), `${key} ${s} supply`)
      if (key === 'queue') g.queue.forEach((k, i) => assert.equal(k[0], 'rybgs'[i % 5]))
    }
    tally[key] = (tally[key] ?? 0) + (g.card.side || g.phase === 'smc' ? 1 : 0)
    assert.deepEqual(new Game(setup, JSON.parse(JSON.stringify(g.answers))).s, g.s)
  }
  for (const k in tally) assert.ok(tally[k], `${k} never got to its end`)
})
// ------------------------------------------------------------ the other machines
/** An empty table against this machine, in the middle of a turn. */
const against = (smc, key = 'hotwire', hand = [], dice = []) => { const g = facing(key, 'r', hand, dice); g.smc = SMCS[smc]; g.rules = MACHINES[smc]; return g }
const fresh = (smc, deckers = ['r'], more = {}) => new Game({ deckers, smc, seed: 3, ...more })
const sides = (g) => Object.fromEntries(where(g, (s) => s.b || s.w || s.gd).map((i) => [i, g.s[i].gd ? `G${g.s[i].gd}` : 'b'.repeat(g.s[i].b) + 'w'.repeat(g.s[i].w)]))
test('the machines: cards, Sparks and setup', () => {
  for (const k in SMCS) { assert.ok(MACHINES[k] && existsSync(`img/${SMCS[k].img}.webp`), k); assert.ok(MACHINES[k].about && MACHINES[k].turn) }
  let g = fresh('spider', ['r', 'b']); assert.equal(g.ask.t, 'ok'); assert.equal(g.ask.img, 'smc-spider'); play(g, 'ok')
  assert.deepEqual(black(g), Object.fromEntries(['b1', 'b3', 'b5', ...g.on('p'), 'r1', 'r3', 'r5'].map((i) => [i, 1]))); assert.equal(g.s.r6.p.r, 1)
  g = fresh('glom', ['r', 'b']); play(g, 'ok')
  const even = g.all().filter((i) => '246'.includes(i[1]) && g.open(i))
  assert.deepEqual(black(g), Object.fromEntries([...new Set([...even, ...g.on('p')])].sort().map((i) => [i, 1])))
  assert.deepEqual([g.s.r6.p, g.s.b6.p.g], [{ b: 0, g: 1, y: 0, r: 0 }, 1])
  for (const i of g.ask.from.filter((x) => x[0] === 'r').slice(0, 1)) while (g.ask.t === 'space' && g.ask.from.includes(i)) play(g, i)
  assert.equal(g.s.r1.p.g, 3); assert.equal(g.s.r1.p.b, 0)
  g = fresh('viking'); play(g, 'ok')
  for (const t of 'bgyrp') { assert.equal(g.s[t + 2].b, 1); assert.equal(g.s[t + 4].b, 1); assert.equal(g.s[t + 5].b, g.open(t + 5) ? 2 : 0); assert.equal(g.s[t + 1].b + g.s[t + 3].b + g.s[t + 6].b, 0) }
  assert.equal(new Game({ deckers: ['r'], seed: 5 }).ask.t, 'space', 'Alpha-Moby asks what it always did')
})
test('how many Sparks each machine spawns', () => assert.deepEqual(['spider', 'glom', 'viking'].map((k) => SMCS[k].spawn), [[[1, 0], [2, 0], [3, 0]], [[1, 0], [2, 0], [0, 2]], [[1, 0], [2, 0], [0, 2]]]))
test('Spider spawns on the space with the fewest Sparks and no Guardian', () => {
  const g = against('spider'); put(g, { r1: { b: 1 }, r2: { gd: 'b' }, r3: { w: 1 }, r4: {} })
  assert.equal(now(g.spawnOn('r', false)), 'r4'); put(g, { r4: { b: 1 }, r5: { b: 1 }, r6: { b: 2 } }); assert.equal(now(g.spawnOn('r', false)), 'r1')
})
test('Glom spawns on the space with the fewest green, a Guardian there or not', () => {
  const g = against('glom'); put(g, { r1: P('g', 1), r2: { gd: 'b' } }); assert.equal(now(g.spawnOn('r', false)), 'r2')
  for (const k of [2, 3, 4, 5, 6]) put(g, { ['r' + k]: P('g', 2) }); assert.equal(now(g.spawnOn('r', false)), 'r1')
})
test('Ginger Cool against Spider and Glom changes the server, and nothing when the server is fixed', () => {
  const g = against('spider'); const id = idOf('Ginger Cool'); g.who.r.hand = [id]; put(g, { b1: { b: 1 } })
  const q = through(g.spawnOn('r', false), id, 'b2'); assert.deepEqual([...q[1].from].sort(), ['b2', 'g1', 'p1', 'y1']); assert.deepEqual(g.who.r.discard.includes(id), true)
  g.who.r.hand = [id]; assert.equal(now(g.spawnOn('r', true)), 'r1')
})
test('Spider: what is surrounded is removed, at the edge too; a Guardian counts, and its Sparks never drift', () => {
  const g = against('spider'); put(g, { r1: { p: { g: 2, r: 1 }, i: 'b' }, p3: { p: { b: 1 } } })
  const near = g.adj.r1; for (const i of near) g.s[i].b = 1; g.s[near[0]].b = 0
  now(g.rules.end(g)); assert.equal(programs(g.s.r1), 3)
  g.s[near[0]].gd = 'w'; now(g.rules.end(g)); assert.equal(programs(g.s.r1), 0); assert.equal(g.s.r1.i, null); assert.equal(g.s.p3.p.b, 1)
  assert.ok(g.rules.still)
})
test('Spider: a cycle ends without the arrows', () => {
  const g = against('spider', '404'); put(g, { g1: { b: 1 }, b2: { b: 1 } }); const was = black(g)
  const q = []; const f = g.smcPhase(); let r = f.next(); while (!r.done) { q.push(r.value); r = f.next('ok') }
  assert.deepEqual(black(g), was); assert.match(q.at(-1).body, /ignores the arrows/)
})
test('Glom: at the end of a turn the lowest Sparks climb, and explode on a Guardian', () => {
  let g = against('glom'); g.who.r.at = 'r6'; put(g, { r2: { b: 2 }, r3: { b: 1 }, b1: { b: 1 } })
  now(g.rules.end(g)); assert.deepEqual(sides(g), { b1: 'b', r3: 'Gb' })
  put(g, { r2: { b: 1 } }); now(g.rules.end(g)); assert.equal(g.s.r2.b, 1, 'thrown back by the explosion'); for (const i of g.adj.r3) assert.equal(g.s[i].b, 1, i)
  g = against('glom'); g.who.r.at = 'r1'; put(g, { r6: { b: 2 } }); now(g.rules.end(g)); assert.deepEqual(sides(g), { r6: 'bb' })
  put(g, { r5: { b: 1 } }); now(g.rules.end(g)); assert.deepEqual(sides(g), { r6: 'Gb' })
})
test('Glom: a black and a white Spark, and which goes first', () => {
  const g = against('glom'); g.who.r.at = 'r6'; put(g, { r1: { b: 1, w: 1, cap: ['b'] }, r2: { b: 2 } })
  const q = through(g.rules.end(g), 'r1:sw'); assert.equal(q[0].t, 'piece'); assert.equal(g.s.r2.gd, 'w'); assert.equal(g.s[g.adj.r2[0]].b, 1)
  const h = against('glom'); h.who.r.at = 'r6'; put(h, { r1: { w: 1, cap: ['y'] } }); now(h.rules.end(h)); assert.deepEqual([h.s.r2.w, h.s.r2.cap], [1, ['y']])
})
test('Glom: with 404 Not Found, Sparks that would climb to 6 go to 4', () => {
  const g = against('glom', '404'); g.who.r.at = 'r1'; put(g, { r5: { b: 1 } }); now(g.rules.end(g)); assert.deepEqual(sides(g), { r4: 'b' })
})
test('Glom: green survives the SMC Attack, everything else does not', () => {
  const g = against('glom', 'void'); g.phase = 'smc'; put(g, { r2: { p: { g: 2, b: 1 }, b: 1 }, r4: { p: { g: 1 }, i: 'g', gd: 'b' } }); now(g.attack())
  assert.deepEqual([g.s.r2.p, g.s.r4.p.g, g.s.r4.i], [{ b: 0, g: 2, y: 0, r: 0 }, 1, null]); assert.deepEqual([g.onCard.b, g.onCard.g], [1, 0])
})
test('the order of end-of-turn effects is yours, when there are two', () => {
  const g = against('glom', 'scrambler', [], [4]); g.who.r.at = 'r6'; put(g, { r1: { b: 1 } })
  const q = through(g.endOfTurn(PLAY.scrambler), 'smc-glom'); assert.deepEqual(q[0].from, ['smc-glom', 'o15'])
  assert.ok(g.log.findIndex((l) => /^Glom/.test(l)) < g.log.findIndex((l) => /^Scrambler/.test(l)))
  const s = against('spider', 'scrambler', [], [4]); now(s.endOfTurn(PLAY.scrambler)) // nothing caught: nothing to ask
})
test('Viking: a Spark for an empty space joins the highest number next to it', () => {
  const g = against('viking'); g.spawning = true
  now(g.spark('r6')); assert.deepEqual(sides(g), { r6: 'b' }); now(g.spark('r6')); assert.equal(g.s.r6.b, 2)
  const h = against('viking'); h.spawning = true; put(h, { r1: { b: 1 }, r3: { b: 1 }, r5: { gd: 'b' } }); now(h.spark('r6')); assert.deepEqual(sides(h), { r1: 'b', r3: 'bb', r5: 'Gb' }) // a Guardian is not a Spark
  h.spawning = false; now(h.spark('r6')); assert.equal(h.s.r6.b, 1)
})
test('Viking: two spaces with the same number each get one', () => {
  const g = against('viking'); g.spawning = true
  const at = g.all().find((i) => new Set(g.adj[i].map((x) => x[1])).size < g.adj[i].length)
  const k = g.adj[at].map((x) => x[1]).find((n, j, l) => l.indexOf(n) !== j)
  const two = g.adj[at].filter((i) => i[1] === k).sort(); for (const i of two) g.s[i].w = 1
  now(g.spark(at, 'w')); assert.deepEqual(where(g, (s) => s.w === 2), two); assert.equal(sparks(g.s[at]), 0)
})
test('Viking: explosions while it spawns only reach odd numbers', () => {
  const g = against('viking'); g.spawning = true; put(g, { r6: { gd: 'b' }, r1: { b: 1 }, r3: { b: 1 }, r5: { b: 1 } })
  now(g.spark('r6')); assert.deepEqual(sides(g), { r1: 'bb', r3: 'bb', r5: 'bb', r6: 'Gb' })
  put(g, { r5: { b: 0, gd: 'b' } }); g.spawning = false; put(g, { r5: { gd: null }, r1: { b: 0 }, r3: { b: 0 } }); now(g.spark('r6')); for (const i of g.adj.r6) assert.equal(g.s[i].b, 1, i)
  // two Guardians side by side, one even: that is no endless chain now
  const h = against('viking'); h.spawning = true; put(h, { r6: { gd: 'b' }, r1: { gd: 'b' } }); const f = h.spark('r6'); let r = f.next(); let n = 0; while (!r.done && n++ < 50) r = f.next(r.value.done ? 'done' : r.value.from[0]); assert.ok(r.done); assert.equal(h.s.r6.gd, 'b')
})
test('Logi, Sentinel and Mother: Sparks at the start, and how many they spawn', () => {
  let g = fresh('logi'); play(g, 'ok')
  assert.deepEqual(sides(g), { r3: 'bb', p1: 'b', p2: 'bb', p3: 'Gb', p4: 'bb', p5: 'b', g3: 'bb', g4: 'bb', b3: 'bb', b4: 'bb', y4: 'bb' })
  g = fresh('sentinel'); play(g, 'ok')
  for (const i of g.all()) assert.equal(g.s[i].b, !g.open(i) ? 0 : 'yr'.includes(i[0]) ? 2 : i[0] === 'p' ? 1 : 0, i)
  g = fresh('mother'); play(g, 'ok')
  for (const i of g.all()) assert.equal(g.s[i].b, i[0] === 'p' || !g.open(i) || g.adj[i].some((x) => x[0] === 'p') ? 1 : 0, i)
  assert.deepEqual(['logi', 'sentinel', 'mother'].map((k) => SMCS[k].spawn), [[[0, 1], [0, 2], [0, 2]], [[1, 0], [2, 0], [2, 0]], [[1, 0], [2, 0], [0, 2]]])
})
test('4 or 5 cycles: the colours in order, never the same card twice', () => {
  for (const [k, want] of [['logi', [0, 0, 1, 2]], ['sentinel', [0, 0, 1, 1, 2]], ['mother', [0, 1, 1, 2]]]) for (let seed = 1; seed < 40; seed++) {
    const g = fresh(k, ['r'], { seed, copper: 'keycode', silver: 'random', gold: 'queue', random: true })
    assert.deepEqual(g.cycles.map((c) => OBJECTIVES[c].level), want); assert.equal(new Set(g.cycles).size, want.length); assert.equal(g.cycles[0], 'keycode')
  }
  assert.equal(fresh('spider').cycles.length, 3)
})
/** One whole turn without cards, up to the action step. Returns the questions on the way. */
const begin = (g) => { const f = g.turn(false); const asked = []; let r = f.next(); while (!r.done && r.value.t !== 'main') { asked.push(r.value); r = f.next(r.value.done ? 'done' : r.value.from[0]) } return asked }
test('Logi: white Sparks on your server, fewest red, no Guardian, highest number, and no dice', () => {
  const space = (g) => g.rules.space(g, 'r')
  let g = against('logi'); assert.equal(space(g), 'r6')
  put(g, { r6: P('r', 1), r5: { gd: 'b' } }); assert.equal(space(g), 'r4')
  for (const k of [1, 2, 3, 4]) g.s['r' + k].p.r = 2
  assert.equal(space(g), 'r6')
  g = against('logi', 'hotwire', [], [2, 2]); g.who.r.at = 'b1'; g.who.r.hand = [idOf('Ginger Cool')]
  assert.equal(begin(g).length, 0); assert.deepEqual(sides(g), { b6: 'w' }); assert.deepEqual(g.fixed, [2, 2])
  g = against('logi', 'dreams'); g.who.r.at = 'b1'; begin(g); assert.equal(g.all().filter((i) => smc(g.s[i])).every((i) => i[0] === 'r'), true)
  g = against('logi'); for (const k of [1, 2, 3, 4, 5, 6]) g.s['g' + k].gd = 'b'; g.who.r.at = 'g1'; begin(g); assert.equal(where(g, sparks).length, 0)
})
test('Sentinel: new Sparks on your server, on the rolled space; Ginger Cool changes that space only', () => {
  const g = against('sentinel', 'hotwire', [], [3]); g.who.r.at = 'y2'; begin(g); assert.deepEqual(sides(g), { y3: 'b' }); assert.equal(g.fixed.length, 0)
  const h = against('sentinel', 'hotwire', [], [3]); h.who.r.at = 'y2'; h.who.r.hand = [idOf('Ginger Cool')]
  const f = h.turn(false); let r = f.next(); assert.equal(r.value.t, 'int'); r = f.next(r.value.from[0]); assert.deepEqual([...r.value.from].sort(), ['y1', 'y2', 'y4', 'y5', 'y6'])
})
test('Sentinel’s attack: no fights, one red for one Spark, and you choose its colour', () => {
  const g = against('sentinel', 'void', [], [1, 1]); g.phase = 'smc'
  put(g, { r1: { gd: 'b', p: { r: 2, b: 1 }, i: 'g' }, r2: { b: 2, p: { r: 1, g: 1 } }, r3: { b: 1, p: { r: 2, y: 1 } }, r4: { b: 1, w: 1, cap: ['y'], p: { r: 1 } }, r5: { b: 1, w: 1, p: { r: 2 } }, r6: P('r', 2) })
  const q = through(g.attack(), 'r4:sw'); assert.equal(q.length, 1, 'only where it can change something')
  assert.deepEqual(sides(g), { r1: 'Gb', r2: 'b', r4: 'b' })
  assert.deepEqual([1, 2, 3, 4, 5, 6].map((k) => programs(g.s['r' + k])), [0, 0, 2, 0, 0, 2]); assert.equal(g.s.r1.i, null); assert.equal(g.s.r3.p.y, 1); assert.deepEqual(g.s.r4.cap, [])
  assert.equal(g.fixed.length, 2); assert.equal(g.onCard.r, 7)
})
test('Sentinel: a missed objective ends the game, but not Reduct or Reboot', () => {
  const end = (key, smcKey) => { const g = against(smcKey, key); g.s.r4.b = 1; let r, f = g.smcPhase(), n = 0; try { r = f.next(); while (!r.done && n++ < 50) r = f.next(r.value.done ? 'done' : r.value.from?.[0] ?? 'ok') } catch (e) { return e.message } return r.value }
  assert.match(end('404', 'sentinel'), /Sentinel ends the game/); assert.equal(end('404', 'mother'), false); assert.equal(end('reduct', 'sentinel'), false)
})
test('Mother puts a Spark on your space 6 each turn, wherever you are', () => {
  const g = against('mother', 'hotwire', [], [2, 3]); g.who.r.at = 'y2'; begin(g); assert.deepEqual(sides(g), { r6: 'b', g3: 'b' })
  const h = against('mother', 'defense'); h.who.r.at = 'y2'; put(h, { y5: { gd: 'b' } }); const q = begin(h); assert.equal(q[0].t, 'first'); assert.match(q[0].body, /Mother/); assert.ok(!/Alpha/.test(q[0].body))
})
test('a random network always leaves Sparks in the supply after setup', () => {
  for (const k of ['logi', 'sentinel', 'mother']) for (let seed = 1; seed <= 60; seed++) { const g = fresh(k, ['r', 'b'], { seed, random: true }); play(g, 'ok'); assert.ok(!g.over && g.sparkLeft() >= 4, `${k} ${seed}`) }
})
test('games of 4 and 5 cycles can be played to the last card', () => {
  for (const [k, n] of [['logi', 4], ['sentinel', 5], ['mother', 4]]) for (let seed = 1; seed <= 30; seed++) {
    const g = fresh(k, ['r', 'b'], { seed, copper: 'random', silver: 'random', gold: 'random', random: seed % 2 === 0 })
    if (g.cycles.includes('dreams') || g.cycles.includes('fireworks') || g.cycles.includes('palace')) continue // their reward needs the goal to be really met
    const r = rng(seed); const seen = []
    g.goal = () => ({ met: true, parts: [] }) // help from above: every goal is met, and the Sparks are swept away
    while (!g.over) {
      if (g.ask.t === 'main') for (const i of g.all()) Object.assign(g.s[i], { b: 0, w: 0, cap: [], ...(g.s[i].hack ? {} : { gd: null }) })
      if (g.card && seen.at(-1) !== g.card.key) seen.push(g.card.key)
      assert.equal(g.answer(g.ask.t === 'main' ? { a: 'end' } : botAnswer(g, r)), null)
    }
    assert.ok(g.over.won, `${k} ${seed}: ${g.over.why}`); assert.equal(seen.length, n); assert.deepEqual(seen, g.cycles)
  }
})
test('Spider: a server full of Guardians takes no Spark', () => { const g = against('spider'); for (const i of g.on('r')) g.s[i].gd = 'b'; assert.equal(now(g.spawnOn('r', false)), null) })
test('the other machines: hundreds of whole games, each can be replayed', () => {
  const tally = {}
  const gold = Object.keys(OBJECTIVES).filter((k) => OBJECTIVES[k].level === 2) // some start with a gold card: white Sparks from the first turn
  for (const smcKey of ['spider', 'glom', 'viking', 'logi', 'sentinel', 'mother']) for (let s = 1; s <= 120; s++) {
    const setup = { deckers: [['r'], ['y', 'b'], ['r', 'g', 'y'], ['r', 'b', 'g', 'y'], ['g']][s % 5], smc: smcKey, seed: s, random: s % 2 === 0, copper: s % 3 ? 'random' : gold[s / 3 % gold.length], silver: 'random', gold: 'random' }
    const g = new Game(setup)
    const r = rng(s * 13)
    let n = 0
    while (!g.over) {
      assert.ok(n++ < 3000, 'endless')
      const x = botAnswer(g, r)
      assert.equal(g.answer(JSON.parse(JSON.stringify(x))), null)
      if (g.ask.from && g.ask.t !== 'card') assert.ok(g.ask.from.length || g.ask.done, g.ask.title)
      if (g.over) break
      assert.ok([g.sparkLeft(), g.guardLeft(), g.left('b'), g.left('y')].every((k) => k >= 0), `${smcKey} ${s} supply`)
      for (const i of g.all()) { const q = g.s[i]; assert.ok(q.b >= 0 && q.w >= 0 && sparks(q) < 3 && q.cap.length <= q.w && !(q.gd && sparks(q)), i); for (const c of 'bgyr') assert.ok(q.p[c] >= 0 && q.p[c] <= 3) }
      assert.equal(g.spawning && g.ask.t === 'main', false)
    }
    (tally[smcKey] ??= g.cycles.map(() => 0))[g.cycle]++
    if (s % 5 === 0) { const h = new Game(setup, JSON.parse(JSON.stringify(g.answers))); assert.deepEqual(h.log, g.log); assert.deepEqual(h.s, g.s) }
  }
  console.log('reached cycle 1, 2, 3 ..', tally)
})
// ------------------------------------------------------------ the other Deckers
/** An empty table for the other Decker of this colour, in the middle of a turn. */
const other = (d, hand = [], dice = [], key = 'hotwire') => {
  const g = new Game({ deckers: [d], alt: [d], seed: 5 })
  while (g.ask.t !== 'main') g.answer(g.ask.t === 'ok' ? 'ok' : g.ask.from[0])
  for (const id of g.all()) Object.assign(g.s[id], { p: { b: 0, g: 0, y: 0, r: 0 }, i: null, b: 0, w: 0, cap: [], gd: null, hack: false })
  g.card = { key, ...OBJECTIVES[key] }
  if (hand.length) g.who[d].hand = hand.map((n) => idOf(n))
  g.fixed = dice
  return g
}
test('the other Deckers: pictures, home and cards of their colour, and not the skill of the first one', () => {
  for (const d in ALTERNATES) { assert.ok(existsSync(`img/who-${d}2.webp`) && existsSync(`img/av-${d}2.webp`)); const g = other(d); assert.equal(g.who[d].at, d + '6'); assert.equal(g.cast[d], ALTERNATES[d]); assert.deepEqual([...g.who[d].hand, ...g.who[d].deck].sort(), [...DECKERS[d].deck].sort()) }
  assert.ok(existsSync('img/av-y3.webp'))
  let g = other('r'); g.s.r6.b = 1; g.s.r6.p.r = 1; assert.ok(!g.battle('r6').us.some((x) => x[0] === 'Oshin'))
  g = other('y'); assert.equal(g.uploadCost('y', 'y6'), 3)
  g = other('g'); g.s.g6.p.g = 1; g.s.b1.i = 'b'; assert.deepEqual(g.ghosts(), [])
  g = other('b'); g.s.b6.b = 1; assert.match(g.cannotMove({ at: 'b6', mp: 1 }, { to: g.adj.b6[0], carry: ['sb'] }), /up to 3/)
})
test('Angel: a Spark for her space may go next to her instead, before it explodes or transforms', () => {
  let g = other('r'); g.s.r6.b = 2; let q = through(g.spark('r6'), 'r1'); assert.deepEqual([...q[0].from].sort(), ['r6', ...g.adj.r6].sort()); assert.deepEqual(sides(g), { r1: 'b', r6: 'bb' })
  through(g.spark('r6'), 'r6'); assert.equal(g.s.r6.gd, 'b')
  now(g.spark('b1')); assert.equal(g.s.b1.b, 1)
  g = other('r'); put(g, { r6: { gd: 'b' } }); through(g.spark('r6', 'w'), 'r2'); assert.deepEqual(sides(g), { r2: 'w', r6: 'Gb' })
  g = other('r'); put(g, { r2: { w: 1, cap: ['y'] } }); through(g.shove('r2', 'sw', 'r6'), 'r1'); assert.deepEqual([g.s.r1.w, g.s.r1.cap], [1, ['y']])
  g = other('r', [], [], '404'); through(g.spark('r6')); assert.equal(g.s.r4.b, 1) // it never comes to space 6
})
test('Angel: two Guardians next to each other don’t have to be the end', () => {
  const g = other('r'); put(g, { r6: { gd: 'b' }, r1: { gd: 'b' } })
  const q = through(g.spark('r1'), ...[...g.adj.r1].includes('r6') ? ['done', 'r2'] : []); assert.ok(q.some((a) => /Angel/.test(a.title))); assert.equal(g.s.r6.gd, 'b')
})
test('Kelly keeps up to 3 cards, and none at the end of the cycle', () => {
  const g = other('g'); const h = [...g.who.g.hand]
  assert.match(g.cannot({ a: 'end', keep: h.slice(0, 4) }), /3 cards/); assert.ok(g.cannot({ a: 'end', keep: [h[0], h[0]] })); play(g, { a: 'end', keep: h.slice(0, 3) })
  while (g.ask.t !== 'main') play(g, g.ask.done ? 'done' : g.ask.from?.[0] ?? 'ok')
  assert.equal(g.who.g.hand.length, 8); assert.deepEqual(g.who.g.hand.slice(0, 3), h.slice(0, 3)); g.who.g.turns = 2; assert.ok(g.cannot({ a: 'end', keep: [h[0]] }))
  assert.match(table('r').cannot({ a: 'end', keep: table('r').who.r.hand.slice(0, 2) }) ?? '', /^$|1 card/)
  const o = new Game({ deckers: ['r'], seed: 5 }); while (o.ask.t !== 'main') o.answer(o.ask.t === 'ok' ? 'ok' : o.ask.from[0]); assert.match(o.cannot({ a: 'end', keep: o.who.r.hand.slice(0, 2) }), /1 card/)
})
test('Tokyo moves the server he is on, and never cuts the network in two', () => {
  const g = other('b'); const blue = g.who.b.hand.concat(g.who.b.deck).filter((c) => pays(CARDS[c].s, 'bb'))[0]; assert.ok(blue); g.who.b.hand = [blue]
  g.s.b2.b = 1; const was = { ...g.net }; const old = g.adj.b2
  play(g, { a: 'tile', c: [blue] }); assert.equal(g.ask.t, 'tile'); assert.ok(g.ask.from.length > 3); assert.ok(!g.ask.from.includes(String(was.b))); assert.equal(g.check('99,99'), 'Not that one.')
  for (const k of g.ask.from) { const n = network({ ...was, b: k.split(',').map(Number) }); assert.equal(new Set(Object.values(n.sp).map((s) => `${s.c},${s.h}`)).size, 30); assert.ok(g.on('b').filter((i) => n.adj[i].some((x) => x[0] !== 'b')).length >= 2) }
  const to = g.ask.from[0]; play(g, to); assert.deepEqual(g.net.b, to.split(',').map(Number)); for (const t of 'gyrp') assert.deepEqual(g.net[t], was[t]); assert.notDeepEqual(g.adj.b2, old); assert.equal(g.s.b2.b, 1); assert.equal(g.who.b.at, 'b6'); assert.ok(g.who.b.discard.includes(blue))
  const line = { b: [0, 0], g: [3, 1], r: [6, 0] } // the middle one holds the other two together
  const h = other('b'); h.net = line; assert.deepEqual(h.places('g'), []); assert.ok(h.places('b').length)
  assert.match(table('b').cannot({ a: 'tile', c: [table('b').who.b.hand[0]].filter(Boolean) }), /./)
  const r = other('r'); assert.match(r.cannot({ a: 'tile', c: [r.who.r.hand[0]] }), /Only Tokyo/)
})
test('the Twins: either one acts, and you choose whose space counts', () => {
  const g = other('y'); assert.deepEqual(g.spots('y'), ['y6', 'y6']); assert.ok(g.cannot({ a: 'twin' }))
  g.who.y.at = 'r1'; const face = g.face('y'); play(g, { a: 'twin' }); assert.deepEqual(g.spots('y'), ['y6', 'r1']); assert.notEqual(g.face('y'), face); assert.equal(g.face('y', true), face); assert.equal(g.ask.t, 'main')
  const q = through(g.rules.start(g), 'r1'); assert.deepEqual(q[0].from, ['y6', 'r1']); assert.deepEqual(black(g), { r1: 1 })
  g.fixed = [6]; const f = g.aServer(''); assert.deepEqual(f.next().value.from, ['r1', 'y6']); assert.equal(f.next('y6').value, 'y')
  g.fixed = [1]; assert.equal(now(g.aServer('')), 'b')
  g.who.y.at = 'y1'; g.who.y.other = 'y6'; g.fixed = [6]; assert.equal(now(g.aServer('')), 'y') // both on yellow
  g.card = { key: 'queue', ...OBJECTIVES.queue }; const home = () => PLAY.queue.parts(g).at(-1)[1]; g.who.y.at = 'y6'; g.who.y.other = 'b1'; assert.equal(home(), false); g.who.y.other = 'y6'; assert.equal(home(), true)
  g.who.y.at = 'b1'; g.who.y.other = 'b1'; g.fixed = [1, 2, 1, 3]; g.guardian('b1', 'w'); assert.deepEqual(g.spots('y'), ['b2', 'b3'])
})
test('the other Deckers: hundreds of whole games, each can be replayed', () => {
  const teams = [[['r'], 'r'], [['b'], 'b'], [['g'], 'g'], [['y'], 'y'], [['r', 'b'], 'rb'], [['r', 'g', 'y'], 'gy'], [['r', 'b', 'g', 'y'], 'rbgy']]
  const ms = Object.keys(SMCS); const gold = Object.keys(OBJECTIVES).filter((k) => OBJECTIVES[k].level === 2); const did = {}
  for (let s = 1; s <= 560; s++) {
    const [deckers, alt] = teams[s % 7]
    const setup = { deckers, alt: [...alt], smc: s % 2 ? 'alpha' : ms[(s >> 1) % ms.length], seed: s, random: s % 3 === 0, copper: s % 4 ? 'random' : gold[(s >> 2) % gold.length], silver: 'random', gold: 'random' }
    const g = new Game(setup); const r = rng(s * 11); let n = 0
    while (!g.over) {
      assert.ok(n++ < 4000, `endless ${s}`)
      const x = botAnswer(g, r); did[x.a ?? g.ask.t] = (did[x.a ?? g.ask.t] ?? 0) + 1
      assert.equal(g.answer(JSON.parse(JSON.stringify(x))), null)
      if (g.over) break
      if (g.ask.from && g.ask.t !== 'card') assert.ok(g.ask.from.length || g.ask.done, g.ask.title)
      assert.ok([g.sparkLeft(), g.guardLeft(), g.left('b'), g.left('y')].every((k) => k >= 0), `supply ${s}`)
      for (const i of g.all()) { const k = g.s[i]; assert.ok(k.b >= 0 && k.w >= 0 && sparks(k) < 3 && k.cap.length <= k.w && !(k.gd && sparks(k)), i) }
      for (const d of g.team) for (const i of g.spots(d)) assert.ok(!g.denies(i), 'avatar with a white Guardian')
    }
    if (s % 5 === 0) { const h = new Game(setup, JSON.parse(JSON.stringify(g.answers))); assert.deepEqual(h.log, g.log); assert.deepEqual([h.s, h.net], [g.s, g.net]) }
  }
  console.log('did', did); assert.ok(did.tile > 20 && did.twin > 50)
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
  g = at('duo', 'A bigger goal'); assert.deepEqual(g.goal().parts.map((p) => p[1]), [true, false])
  g = at('duo', 'Oshin’s turn'); assert.equal(g.active, 'r'); assert.equal(g.s.r5.b, 1); assert.equal(g.s.r4.b, 2)
  g = at('duo', 'That was teamwork'); assert.deepEqual([g.roll.a, g.roll.b], [7, 6]); assert.ok(g.goal().met); assert.equal(g.who.b.hand.includes('s4-4'), false)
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
