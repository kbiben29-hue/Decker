// Everything printed on the components. Card pictures are img/<id>.webp; ids come from the sheets they were cut from.
// Symbols: b blue, g green, y yellow, r red, p purple.
export const COLORS = ['b', 'g', 'y', 'r']
export const NAME = { b: 'blue', g: 'green', y: 'yellow', r: 'red', p: 'purple' }

const B = (n, s, ids) => ids.map((id) => [id, { id, n, s }])
const A = (n, s, cost, fx, ids) => ids.map((id) => [id, { id, n, s, adv: true, cost, ...fx }])
/** ex: its Execute effect is played by the engine. with: it does something while paying for that action.
 * reveal: shown, not played, once a turn. int: an Interrupt (battle: after Infect dice, spawn: after Spawn dice, add: 1 purple for another Decker's action, double: one played card counts twice). */
export const CARDS = Object.fromEntries([
  ...B('Data Steal', 'b', ['s4-10', 's5-22', 's5-43', 's5-40', 's5-55']),
  ...B('Decrypt', 'bb', ['s5-33', 's5-23', 's5-45', 's5-41', 's5-56']),
  ...B('Data Scan', 'bp', ['s5-42', 's5-46', 's5-47', 's5-44', 's5-54']),
  ...B('Apprentice', 'r', ['s5-29', 's5-31', 's5-12', 's5-18', 's5-1']),
  ...B('Infiltrate', 'rr', ['s5-24', 's5-28', 's5-34', 's5-19', 's5-4']),
  ...B('Sabotage', 'rp', ['s5-20', 's5-21', 's5-30', 's5-6', 's5-2']),
  ...B('Bypass', 'g', ['s4-47', 's4-28', 's4-48', 's4-46', 's4-50']),
  ...B('Focus', 'gg', ['s4-38', 's4-29', 's4-30', 's4-34', 's4-39']),
  ...B('Memory Steal', 'gp', ['s4-37', 's4-27', 's5-58', 's4-35', 's4-36']),
  ...B('Intercept', 'y', ['s4-56', 's4-57', 's4-44', 's4-45', 's5-7']),
  ...B('Diversion', 'yy', ['s4-58', 's4-59', 's4-40', 's4-42', 's5-9']),
  ...B('Reroute', 'yp', ['s4-69', 's4-53', 's4-41', 's4-43', 's4-66']),
  ...A('Viral Splash', 'ry', 'ry', { ex: 'splash', col: 'r' }, ['s4-0', 's4-1']),
  ...A('Neural Splash', 'gb', 'gb', { ex: 'splash', col: 'g' }, ['s4-2', 's4-3']),
  ...A('Ping Nexus', 'p', 'ry', { ex: 'ping', int: 'add' }, ['s4-4', 's4-6']),
  ...A('Exotic Software', 'ppp', 'rgyb', { ex: 'exotic' }, ['s4-5']),
  ...A('Copycat', 'ppp', 'rgyb', { copy: true }, ['s4-7']),
  ...A('Console Cowboy', 'pppp', 'ppp', { ex: 'cowboy' }, ['s4-8']),
  ...A('Microbionix', 'ppp', 'rgyb', { ex: 'microbionix' }, ['s4-9']),
  ...A('Nootropic Bloom', 'p', 'gb', { ex: 'flipAny', int: 'add' }, ['s4-11', 's4-13']),
  ...A('DNI Reboot', 'pp', 'p', { ex: 'reboot', reveal: true }, ['s4-12']),
  ...A('Digital Tattoo', 'g', 'g', { with: 'upgrade' }, ['s4-17', 's4-19', 's4-23']),
  ...A('Adrenalin Surge', 'gg', 'g', { with: 'upload' }, ['s4-18', 's4-24']),
  ...A('Root Access', 'ppp', 'rgyb', { ex: 'root', reveal: true }, ['s4-20']),
  ...A('Magnetic Pulse', 'gpp', 'ggg', { ex: 'magnet' }, ['s4-21']),
  ...A('Ginger Cool', 'gp', 'gg', { int: 'spawn' }, ['s4-22', 's4-49']),
  ...A('Psionic Scatter', 'gg', 'gg', { ex: 'scatter' }, ['s4-25', 's4-26']),
  ...A('Duality', 'y', 'y', { ex: 'flipHere' }, ['s4-51', 's4-54', 's4-55']),
  ...A('Replicant Jar', 'ypp', 'yyy', { ex: 'flipServer' }, ['s4-52']),
  ...A('Decoy Duck', 'yy', 'y', { ex: 'swap' }, ['s4-60', 's4-64']),
  ...A('Catalyst', 'r', 'r', { int: 'battle' }, ['s4-61', 's5-10', 's5-14']),
  ...A('Reset Spark', 'rpp', 'rrr', { ex: 'reset' }, ['s4-62']),
  ...A('Emit EMP', 'rp', 'rr', { with: 'infect' }, ['s4-63', 's5-11']),
  ...A('Deception Spike', 'yp', 'yy', { ex: 'spike' }, ['s4-65', 's5-8']),
  ...A('Carbon Clone', 'yy', 'yy', { int: 'double' }, ['s4-67', 's4-68']),
  ...A('Livewire Voodoo', 'rr', 'rr', { ex: 'livewire' }, ['s5-13', 's5-15']),
  ...A('Sidekick', 'rr', 'r', { ex: 'sidekick' }, ['s5-16', 's5-17']),
  ...A('Data Shift', 'bb', 'bb', { ex: 'dataShift' }, ['s5-32', 's5-49']),
  ...A('Hologate', 'bpp', 'bbb', { ex: 'hologate' }, ['s5-35']),
  ...A('Read Request Intercept', 'bp', 'bb', { ex: 'rri' }, ['s5-36', 's5-39']),
  ...A('Pied Piper', 'bb', 'bb', { ex: 'piper' }, ['s5-37', 's5-38']),
  ...A('Nydam Ship', 'b', 'b', { ex: 'nydam' }, ['s5-48', 's5-53', 's5-57']),
])
export const ADVANCED = Object.values(CARDS).filter((c) => c.adv).map((c) => c.id)

export const DECKERS = {
  r: { name: 'Oshin Noro', short: 'Oshin', about: 'Hits hardest: +1 to every Infect on his space.', deck: ['s4-10', 's5-33', 's5-42', 's4-47', 's4-37', 's4-38', 's4-56', 's4-58', 's4-69', 's5-29', 's5-31', 's5-24', 's5-28', 's5-20', 's5-21'] },
  b: { name: 'Hettie Magnetic', short: 'Hettie', about: 'Carries 1 extra Program, or even a Spark, when she moves.', deck: ['s5-22', 's5-43', 's5-23', 's5-45', 's5-46', 's5-47', 's4-28', 's4-27', 's4-29', 's4-57', 's4-59', 's4-53', 's5-12', 's5-30', 's5-34'] },
  g: { name: 'Monty Quantum', short: 'Monty', about: 'Acts from afar: ghosts from green Programs too.', deck: ['s4-46', 's4-50', 's4-34', 's4-39', 's4-35', 's4-36', 's5-1', 's5-2', 's5-4', 's5-7', 's5-9', 's4-66', 's5-54', 's5-55', 's5-56'] },
  y: { name: 'Tilda Sweet', short: 'Tilda', about: 'Uploads yellow for 2 commands instead of 3.', deck: ['s4-44', 's4-45', 's4-40', 's4-42', 's4-41', 's4-43', 's5-18', 's5-6', 's5-19', 's5-40', 's5-41', 's5-44', 's4-30', 's4-48', 's5-58'] },
}
/** The back of each profile: the same colour, home and cards, something else they are good at. Pictures: who-r2, av-r2; the Twins have a second face, av-y3. */
export const ALTERNATES = {
  r: { name: 'Angel Nitrate', short: 'Angel', about: 'Sends any Spark that would land on her to a space next to her instead.' },
  b: { name: 'Tokyo Black', short: 'Tokyo', about: 'Pays 2 blue to pick up the server he is on and put it somewhere else.' },
  g: { name: 'Kelly Nexus', short: 'Kelly', about: 'Keeps up to 3 cards for her next turn instead of 1.' },
  y: { name: 'The Techno Twins', short: 'The Twins', about: 'Two avatars, one hand of cards: each action is done by whichever you like.' },
}

// Each server tile: where its spaces are, as [column, half-row] from the tile picture's top left corner.
export const TILES = {
  b: { 1: [2, 3], 2: [2, 1], 3: [1, 0], 4: [0, 1], 5: [0, 3], 6: [1, 2] },
  g: { 1: [1, 4], 2: [2, 3], 3: [2, 1], 4: [1, 0], 5: [0, 1], 6: [1, 2] },
  p: { 1: [0, 0], 2: [0, 2], 3: [1, 3], 4: [2, 2], 5: [2, 0], 6: [1, 1] },
  r: { 1: [0, 3], 2: [1, 4], 3: [2, 3], 4: [2, 1], 5: [1, 0], 6: [1, 2] },
  y: { 1: [2, 1], 2: [1, 0], 3: [0, 1], 4: [0, 3], 5: [1, 4], 6: [1, 2] },
}
/** The network of the rulebook's first game: where each tile's corner goes. */
export const FIRST_NET = { r: [0, 0], p: [3, 0], g: [2, 4], b: [5, 3], y: [6, -2] }

/** spawn: [black, white] Sparks each turn in the copper, silver and gold cycle. What they do is in machines.js. */
export const SMCS = {
  alpha: { name: 'Alpha-Moby', img: 'smc', stars: 1, cycles: ['404', 'neural', 'hackman'], spawn: [[0, 0], [1, 0], [1, 0]] },
  spider: { name: 'Spider', img: 'smc-spider', stars: 2, cycles: ['404', 'neural', 'hackman'], spawn: [[1, 0], [2, 0], [3, 0]] },
  glom: { name: 'Glom', img: 'smc-glom', stars: 2, cycles: ['404', 'neural', 'hackman'], spawn: [[1, 0], [2, 0], [0, 2]] },
  viking: { name: 'Viking', img: 'smc-viking', stars: 3, cycles: ['404', 'neural', 'hackman'], spawn: [[1, 0], [2, 0], [0, 2]] },
  // count: how many copper, silver and gold cycles, if not one of each
  logi: { name: 'Logi', img: 'smc-logi', stars: 3, cycles: ['404', 'neural', 'hackman'], count: [2, 1, 1], spawn: [[0, 1], [0, 2], [0, 2]] },
  sentinel: { name: 'Sentinel', img: 'smc-sentinel', stars: 4, cycles: ['404', 'neural', 'hackman'], count: [2, 2, 1], spawn: [[1, 0], [2, 0], [2, 0]] },
  mother: { name: 'Mother', img: 'smc-mother', stars: 4, cycles: ['404', 'neural', 'hackman'], count: [1, 2, 1], spawn: [[1, 0], [2, 0], [0, 2]] },
}
export const LEVELS = ['copper', 'silver', 'gold']
/** Arrows as they read with SUCCESS on top; a failed card is turned round, so they are read backwards and point the other way. */
// What they do is in objectives.js.
export const OBJECTIVES = {
  404: { name: '404 Not Found', level: 0, img: 'obj', back: 'obj-back', arrows: [['g', 1], ['g', 1], ['b', 1], ['b', 1]] },
  knowledge: { name: 'Knowledge is the Price of Freedom', level: 0, img: 'o22', back: 'o22-back', arrows: [['b', -1], ['g', 1], ['r', 1], ['p', -1]] },
  hotwire: { name: 'Hot-Wire', level: 0, img: 'o23', back: 'o23-back', arrows: [['b', -1], ['g', 1], ['y', -1], ['r', 1]] },
  keycode: { name: 'Keycode', level: 0, img: 'o24', back: 'o24-back', arrows: [['p', -1], ['r', 1], ['b', -1], ['y', 1]] },
  clockwork: { name: 'Clockwork Plague', level: 0, img: 'o25', back: 'o25-back', arrows: [['g', 1], ['p', -1], ['y', 1], ['b', -1]] },
  doubleswitch: { name: 'Double-Switch', level: 0, img: 'o26', back: 'o26-back', arrows: [['g', 1], ['r', -1], ['y', -1], ['b', 1]] },
  garbage: { name: 'Garbage Detail', level: 0, img: 'o27', back: 'o27-back', arrows: [['r', 1], ['r', 1], ['y', 1], ['y', 1]] },
  denied: { name: 'Access Denied', level: 0, img: 'o28', back: 'o28-back', arrows: [['b', 1], ['g', 1], ['y', 1], ['r', 1]] },
  alert: { name: 'Alert to Our Presence', level: 0, img: 'o30', back: 'o30-back', arrows: [['g', -1], ['y', 1], ['p', -1], ['b', 1]] },
  candle: { name: 'Roman Candle', level: 0, img: 'o31', back: 'o31-back', arrows: [['b', -1], ['g', -1], ['y', -1], ['r', -1]] },
  misdirection: { name: 'Misdirection', level: 0, img: 'o32', back: 'o32-back', arrows: [['y', 1], ['r', -1], ['g', 1], ['p', -1]] },
  glass: { name: 'Shattered Glass', level: 0, img: 'o33', back: 'o33-back', arrows: [['y', 1], ['p', -1], ['b', 1], ['r', -1]] },
  neural: { name: 'Neural Matrix', level: 1, img: 'obj2', back: 'obj2-back', arrows: [['y', -1], ['b', 1], ['r', 1], ['g', -1]] },
  void: { name: 'Null & Void', level: 1, img: 'o10', back: 'o10-back', arrows: [['g', 1], ['b', 1], ['p', -1], ['p', -1]] },
  fireworks: { name: 'Fireworks', level: 1, img: 'o12', back: 'o12-back', arrows: [['r', -1], ['p', 1], ['b', 1], ['y', -1]] },
  jacob: { name: 'Jacob’s Ladder', level: 1, img: 'o13', back: 'o13-back', arrows: [] },
  palace: { name: 'Hacker’s Palace', level: 1, img: 'o14', back: 'o14-back', arrows: [['p', 1], ['g', -1], ['y', 1], ['r', -1]] },
  scrambler: { name: 'Scrambler', level: 1, img: 'o15', back: 'o15-back', arrows: [['p', 1], ['p', 1], ['b', -1], ['g', -1]] },
  viral: { name: 'Viral Overload', level: 1, img: 'o16', back: 'o16-back', arrows: [['p', 1], ['y', -1], ['r', -1], ['g', 1]] },
  swarm: { name: 'Swarm', level: 1, img: 'o17', back: 'o17-back', arrows: [['b', 1], ['g', -1], ['p', 1], ['y', -1]] },
  dreams: { name: 'Dreams in Vermilion', level: 1, img: 'o18', back: 'o18-back', arrows: [['r', -1], ['y', -1], ['r', -1], ['p', 1]] },
  shutdown: { name: 'Access Shutdown', level: 1, img: 'o19', back: 'o19-back', arrows: [['p', -1], ['b', 1], ['y', -1], ['g', 1]] },
  reduct: { name: 'Reduct or Reboot', level: 1, img: 'o20', back: 'o20-back', arrows: [['b', 1], ['g', 1], ['y', 1], ['r', 1]] },
  overload: { name: 'Data Overload', level: 1, img: 'o21', back: 'o21-back', arrows: [['g', 1], ['y', 1], ['r', 1], ['b', 1]] },
  hackman: { name: 'HackMan', level: 2, img: 'obj3', back: 'obj3-back', arrows: [] },
  queue: { name: 'Message Queue', level: 2, img: 'o0', back: 'o0-back', arrows: [] },
  smudge: { name: 'SimSmudge', level: 2, img: 'o1', back: 'o1-back', arrows: [] },
  road: { name: 'Roman Road', level: 2, img: 'o2', back: 'o2-back', arrows: [] },
  blackout: { name: 'Blackout', level: 2, img: 'o3', back: 'o3-back', arrows: [] },
  defense: { name: 'Distributed Defense', level: 2, img: 'o4', back: 'o4-back', arrows: [] },
  waterfall: { name: 'Waterfall', level: 2, img: 'o5', back: 'o5-back', arrows: [] },
  mirror: { name: 'Mirror Map', level: 2, img: 'o6', back: 'o6-back', arrows: [] },
  neutrino: { name: 'Neutrino-Scanner', level: 2, img: 'o7', back: 'o7-back', arrows: [] },
  trojan: { name: 'Insert Misinformation', level: 2, img: 'o8', back: 'o8-back', arrows: [] },
  flood: { name: 'Flash Flood', level: 2, img: 'o34', back: 'o34-back', arrows: [] },
  web: { name: 'DNI Web', level: 2, img: 'o35', back: 'o35-back', arrows: [] },
}
