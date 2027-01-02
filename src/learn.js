// The tutorial: chapters on a stacked table. A step says something; `do` is the one answer it waits for (see Game.answer), none means Next.
// at: what to ring while you read (css). one: a single ring round all of it. pic: a picture to tap. up: show the upgrade cards.
// team, others: more Deckers on the table; who plays first. help: Interrupt cards to add, as in Game.cannot.
// live: you play freely from here until the cycle ends, with hints from hint.js; the step after it has other words if you failed (t2, say2).
// With `do`, the screen works out what to ring. The table is set again and the answers replayed to go back a step.
import { DECKERS } from './data.js'
import { Game } from './engine.js'

const S = (id) => `[data-s=${id}]`
const server = (t) => [1, 2, 3, 4, 5, 6].map((k) => S(t + k))
const HAND = ['.hand .card']
const PURPLE = Object.fromEntries([1, 2, 3, 4, 5, 6].map((k) => [`p${k}`, { b: 1 }]))

export const CHAPTERS = [
  {
    id: 'start', name: 'What is this game?', about: 'The goal, the network, your cards, your first turn.', pic: 'who-r',
    who: 'r', at: 'r6', hand: ['s4-10', 's4-38', 's4-47', 's5-29', 's5-33'],
    board: { ...PURPLE, r6: { p: { r: 1 } }, r4: { p: { b: 1 } }, r3: { p: { b: 1 } }, g4: { p: { b: 1 } } },
    steps: [
      { t: 'You are a hacker', say: 'A rogue machine, Alpha-Moby, has taken over this computer network. You break in and move around. You clean up its mess and do the jobs on the objective cards.', at: ['.net .map'] },
      { t: 'How you win', say: 'A game is 3 rounds, called cycles. Each has an objective card: copper, then silver, then gold. Meet the gold one and you win. The first two don’t decide the game, but they help you or hurt you.', at: ['[aria-label=Objective]'], pic: 'obj' },
      { t: 'Your goal right now', say: 'It is always written up here, and it ticks itself off when it is met. This one wants space 4 of the red server clear of the machine’s pieces when the cycle ends.', at: ['.goal', S('r4')] },
      { t: 'How you lose', say: 'You lose if you miss the gold objective. You also lose at once if the machine needs to place a piece and has none left. So don’t let its pieces pile up.' },
      { t: 'The network', say: 'There are 5 servers: red, purple, green, blue and yellow. Each has 6 spaces, numbered 1 to 6. This is the red server.', at: server('r'), one: true },
      { t: 'This is you', say: 'You are Oshin, and red 6 is your home. Nearly everything you do happens on the space you stand on. So a turn is mostly: get to the right place, then do something there.', at: [S('r6')] },
      { t: 'Black pieces: Sparks', say: 'These belong to the machine. Every Spark is trouble: it blocks you, and it grows into something worse when there are 3 on a space.', at: server('p'), one: true },
      { t: 'Coloured pieces: Programs', say: 'These are yours. Blue ones make paths, green ones push things, yellow ones turn Sparks into Programs, and red ones destroy Sparks.', at: ['r6', 'r4', 'r3', 'g4'].map(S) },
      { t: 'Your cards', say: 'You get 5 cards a turn and play as many as you like. The symbols on a card are what you spend: blue moves, green pushes, red fights, yellow changes Sparks. Purple is wild. Hold a card to see it big.', at: HAND, one: true },
      { t: 'Move', say: 'Each blue is 1 step. Tap your card with 1 blue, then tap Move.', do: { a: 'move', c: ['s4-10'] } },
      { t: 'Take your step', say: 'Go to red 4. That uses up your only step.', do: { to: 'r4', carry: [] } },
      { t: 'Free paths', say: 'You have no steps left, but there is a blue Program here and another on red 3. Going from blue to blue is free! Tap red 3.', do: { to: 'r3', carry: [] } },
      { t: 'And again', say: 'Green 4 has blue as well, so that is free too. One blue card took you all the way to another server.', do: { to: 'g4', carry: [] } },
      { t: 'Stop here', say: 'This is where you want to be. Tap Done.', do: 'done' },
      { t: 'Upload a Program', say: 'Uploading puts 1 new Program on your space. It costs 3 symbols of its colour. Cards add up, so tap both green cards, then the green Upload.', do: { a: 'upload', c: ['s4-38', 's4-47'], col: 'g' } },
      { t: 'It is in', say: 'Programs stay on the network, so you build it up turn by turn. Any Spark or Guardian on a space stops uploads there, so build before they arrive.', at: [S('g4')] },
      { t: 'End your turn', say: 'You still have cards, but that will do. Tap End turn. You may keep 1 card for your next turn: tap it. The rest are discarded and you draw 5 new ones.', do: { a: 'end' } },
      { t: 'The machine moves first', say: 'A Spark landed on you! Alpha-Moby puts one on your space at the start of every turn. So where you end a turn matters: that is where the next Spark goes.', at: [S('g4')] },
      { t: 'The shape of a cycle', say: 'Each Decker gets 3 turns. Then the machine strikes, and the objective is checked. Next: what to do about those Sparks.', end: true },
    ],
  },
  {
    id: 'fight', name: 'Fighting back', about: 'Sparks, Guardians, explosions and Infect.', pic: 'prog-r',
    who: 'r', at: 'r3', copper: 'clockwork', hand: ['s5-24', 's5-29', 's4-58', 's4-56', 's4-47'], dice: [3, 4],
    board: { r3: { p: { r: 2 }, b: 2 }, r4: { p: { y: 1 }, b: 2 }, b6: { gd: 'b' } },
    steps: [
      { t: 'Two Sparks is a warning', say: 'You are on red 3 with 2 Sparks. A third one turns them into a Guardian, which wipes out every Program on the space. Clean up before that.', at: [S('r3')] },
      { t: 'Infect', say: 'This is how you fight. You need a red Program on your space (you have 2) and at least 1 red to spend. More red is better. Tap both red cards, then Infect.', do: { a: 'infect', c: ['s5-24', 's5-29'] } },
      { t: 'How the fight works', say: 'You each roll a die. You add the red you spent and your red Programs there. The machine adds its Sparks. Oshin gets 1 more. Yours must be higher: a tie loses.', at: ['.roll'] },
      { t: 'You won', say: 'Winning clears the whole space, and your Programs stay. Losing only costs 1 red Program. The Infect button shows your chance before you commit.', at: [S('r3')] },
      { t: 'The wrong cards?', say: 'Any 3 symbols of the same or different colours count as 1 of whatever you need. You have 3 yellow and no blue. Tap both yellow cards, then Move.', do: { a: 'move', c: ['s4-58', 's4-56'] } },
      { t: 'Walk into trouble', say: 'Go to red 4. It already has 2 Sparks, and I want to show you what happens.', do: { to: 'r4', carry: [] } },
      { t: 'End your turn here', say: 'Remember: your next turn starts with a Spark on your space. That will be the third one. End your turn, and keep any card.', do: { a: 'end' } },
      { t: 'A Guardian', say: 'The 3 Sparks became a Guardian, and the yellow Program is gone. You can’t upload here while it stands. You can Infect it too, but it adds 4 to the machine’s die, and 1 to fights next to it.', at: [S('r4')] },
      { t: 'It gets worse', say: 'If another Spark lands on a Guardian, it explodes. End your turn here once more and watch the spaces around you.', do: { a: 'end' } },
      { t: 'Explosion!', say: 'Every space next to it got a Spark, and the Guardian is still there. If one of those had a Guardian too, they would set each other off forever, and you would lose.', at: ['r4', 'r3', 'r5', 'r6', 'p1', 'p2'].map(S), one: true },
      { t: 'What to remember', say: 'Don’t end a turn on a space with 2 Sparks or a Guardian. Keep a few red Programs where trouble gathers. And never leave two Guardians side by side.', end: true },
    ],
  },
  {
    id: 'around', name: 'Getting around', about: 'Carrying, Installations, ghosting and pushing.', pic: 'who-b',
    who: 'b', at: 'b6', hand: ['s5-22', 's4-28', 's5-43', 's5-23', 's4-29'],
    board: { b6: { p: { g: 2 } }, b3: { p: { g: 1 } }, b4: { p: { g: 1 }, b: 1 }, y2: { b: 1 } },
    steps: [
      { t: 'Meet Hettie', say: 'Each Decker is good at something. Hettie carries 1 extra piece when she moves. Her goal here is to clear blue 4, which has a Spark.', at: [S('b6'), S('b4')] },
      { t: 'Bring them along', say: 'Uploading is dear, but moving Programs is free: up to 3 of one colour come with you. Tap your 1 blue card, then Move.', do: { a: 'move', c: ['s5-22'] } },
      { t: 'Pick them up', say: 'Tap both green Programs, so they light up. Then tap blue 3.', do: { to: 'b3', carry: ['g', 'g'] } },
      { t: 'Three of a colour', say: 'Now there are 3 green Programs on your space. Three of one colour can become an Installation, which is much stronger.', at: [S('b3')] },
      { t: 'Install', say: 'It costs 1 symbol of that colour, and uses up the 3 Programs. Tap the 1 green card, then the green Install.', do: { a: 'install', c: ['s4-28'], col: 'g' } },
      { t: 'The square is an Installation', say: 'Blue: jump from it to any space. Green: act anywhere on its server. Yellow: turn Sparks more easily. Red: 4 more in a fight there, and 1 more next to it. Yellow and red ones also make their own colour cost only 1 there.', at: [S('b3')] },
      { t: 'Ghosting', say: 'With a green Installation under you, an action can happen anywhere on that server, without going there. Tap the 1 blue and the 2 blue card, then Ghost, then blue 1. Then tap the blue Upload.', do: { a: 'upload', c: ['s5-43', 's5-23'], at: 'b1', col: 'b' } },
      { t: 'You never moved', say: 'The blue Program is on blue 1, and you are still on blue 3.', at: [S('b1'), S('b3')] },
      { t: 'Shift', say: 'Each green pushes 1 piece to a space next to it, even a Spark. You can push from your own space, or from any space with green on it, however far. Tap your green card, then Shift.', do: { a: 'shift', c: ['s4-29'] } },
      { t: 'Choose the Spark', say: 'Blue 4 has a green Program, so you can push from there. Tap the black Spark.', do: 'b4:sb' },
      { t: 'Push it away', say: 'Purple 4 is next door. Send it there.', do: 'p4' },
      { t: 'Goal met', say: 'Blue 4 is clear, and your goal is ticked at the top. You have 1 push left but don’t need it. Tap Done.', do: 'done' },
      { t: 'What to remember', say: 'Carry Programs instead of uploading new ones. Three of a colour makes an Installation. Pushing a Spark doesn’t destroy it, but it may be all you need.', end: true },
    ],
  },
  {
    id: 'cards', name: 'Changing Sparks and better cards', about: 'Modify, upgrade cards, and the words on them.', pic: 'who-y', up: true,
    who: 'y', at: 'y6', hand: ['s4-41', 's4-40', 's5-18', 's4-44', 's4-48'], area: ['s5-16', 's4-17', 's4-61', 's4-20'],
    board: { y6: { p: { y: 2 }, b: 1 }, y1: { b: 1 }, y3: { b: 1 } },
    steps: [
      { t: 'Modify', say: 'Tilda is the yellow expert. Modify turns a Spark into a Program, with no dice. You need more yellow Programs on your space than Sparks. You have 2 against 1.', at: [S('y6')] },
      { t: 'Turn it red', say: 'It costs 1 yellow and 1 of the colour you want, and it uses up a yellow Program. Purple is wild, so it can be red. Tap the yellow and purple card, then the red Modify.', do: { a: 'modify', c: ['s4-41'], col: 'r' } },
      { t: 'Refill', say: 'The Spark is now a red Program. Tilda uploads yellow for 2 instead of 3. Tap the card with 2 yellow, then the yellow Upload.', do: { a: 'upload', c: ['s4-40'], col: 'y' } },
      { t: 'Upgrade cards', say: 'These 4 are better cards you can buy. The price is the column of symbols in the top right corner. You pay with your cards, and one card you paid with leaves your deck for good.', at: ['.up .card'], one: true },
      { t: 'Buy Sidekick', say: 'It costs 1 red. Tap your red card, and the cards you can afford light up. Then tap Sidekick.', do: { a: 'upgrade', c: ['s5-18'], up: 's5-16', drop: 's5-18' } },
      { t: 'Straight into your hand', say: 'You can use it this very turn. Spend its 2 red like any other card, or do what its text says. Doing the text is called Execute: you get one or the other, not both.', at: ['[data-c="s5-16"]'] },
      { t: 'Execute', say: 'Sidekick’s text removes 1 Spark on your space or next to it, with no dice and no red Program. Tap it, then Execute.', do: { a: 'execute', c: ['s5-16'] } },
      { t: 'Which Spark?', say: 'The glowing spaces have a Spark in reach. Tap yellow 1 and it is gone.', do: 'y1' },
      { t: 'Reveal', say: 'Some cards say Reveal. You show them, do the text, and still have the card to play. Each works once a turn.', at: ['[data-up="s4-20"]'] },
      { t: 'Interrupt', say: 'Others say Interrupt. You discard them in the middle of something, such as after the dice are rolled. The game offers them when they can help.', at: ['[data-up="s4-61"]'] },
      { t: 'What to remember', say: 'Buy upgrades early, so you draw them again and again. Give up your weakest card for them. Hold any card to read it.', end: true },
    ],
  },
  {
    id: 'cycle', name: 'When a cycle ends', about: 'The machine’s attack, the objective, and how to win it all.', pic: 'obj3',
    who: 'r', at: 'r4', turns: 2, hand: ['s5-24', 's5-29', 's4-47'], dice: [4, 3, 5, 2],
    board: { r4: { p: { r: 2 }, b: 1 }, b2: { p: { r: 1 }, b: 1 }, p4: { p: { b: 1 }, b: 2 }, g2: { b: 1 }, b5: { b: 1 } },
    steps: [
      { t: 'Your last turn', say: 'This is your third turn, so the cycle ends after it. The goal: no Sparks on red 4. You stand on it, and there is 1 left.', at: ['.goal', S('r4')] },
      { t: 'Clear it', say: 'You have 2 red Programs here. Tap both red cards, then Infect.', do: { a: 'infect', c: ['s5-24', 's5-29'] } },
      { t: 'Just in time', say: 'The goal is ticked. Before you end the turn, look at these two spaces: your Programs there share a space with Sparks.', at: [S('b2'), S('p4')] },
      { t: 'End the cycle', say: 'Tap End turn. You can’t keep a card this time, because everything is shuffled for the next cycle.', do: { a: 'end' } },
      { t: 'The machine attacks', say: 'First, red Programs that share a space with Sparks fight by themselves, with no cards to help. On blue 2 yours won. Then every other Program on a space with Sparks is wiped out: purple 4 lost its blue one.', do: 'ok' },
      { t: 'You made the goal', say: 'So you get the good half of the card: a green Program on space 4 of every server. Failing gives you the bad half, usually more Sparks. Either way its arrows then move some Sparks up or down a number.', do: 'ok' },
      { t: 'New upgrade cards?', say: 'Between cycles you may swap all 4 upgrade cards. These are fine: tap Keep these.', do: 'done', up: true },
      { t: 'The silver card', say: 'A new objective, and it is harder. From now on a new Spark also lands on a random space each turn. Read the goal at the start, and plan your 3 turns for it.', do: 'ok' },
      { t: 'The gold card: HackMan', say: 'The last one decides the game. HackMan jumps onto you every turn and throws you somewhere random. Beat him with Infect like a Guardian, and end the cycle standing on your home space 6.', pic: 'obj3' },
      { t: 'You are ready', say: 'Place red early, carry Programs, and buy upgrades. How to play is in the ☰ menu if you forget something. The last lesson is a real cycle: you choose everything, and there are hints when you want them.', end: true },
    ],
  },
  {
    id: 'duo', name: 'Two Deckers', about: 'What changes with 2 players, and how to help each other.', pic: 'av-b',
    who: 'b', at: 'r3', hand: ['s4-4', 's5-22', 's4-28', 's4-57', 's4-59'], area: ['s5-16', 's4-17', 's4-61', 's4-20'], dice: [2, 4],
    team: ['b', 'r'], others: { r: { at: 'r5', hand: ['s4-10', 's5-29', 's4-47', 's4-56', 's4-58'] } },
    board: { r3: { p: { r: 2 } }, r4: { b: 2 }, p3: { p: { b: 1 } }, b2: { p: { b: 1 } } },
    steps: [
      { t: 'One team', say: 'Two people can share this phone, or you can play both Deckers yourself. Hettie is on red 3 and Oshin is on red 5. You win or lose together.', at: [S('r3'), S('r5')] },
      { t: 'A bigger goal', say: 'This card counts the home server of every Decker. So now both blue 4 and red 4 must be clear. Blue 4 is fine. Red 4 has 2 Sparks.', at: ['.goal', S('b4'), S('r4')] },
      { t: 'More turns, more Sparks', say: 'Each Decker has their own cards and takes 3 turns, so a cycle has 6. But each of those turns starts with a Spark under whoever is playing.' },
      { t: 'Hettie sets it up', say: 'Hettie has no red cards, but she stands on 2 red Programs. She can bring them to the trouble. Tap her 1 blue card, then Move.', do: { a: 'move', c: ['s5-22'] } },
      { t: 'Bring the red', say: 'Tap both red Programs, then red 4.', do: { to: 'r4', carry: ['r', 'r'] } },
      { t: 'Save a card for your friend', say: 'Ping Nexus can be discarded in another Decker’s turn, to add 1 purple to what they do. Tap End turn, and keep Ping Nexus.', do: { a: 'end', keep: 's4-4' } },
      { t: 'Who goes next?', say: 'You choose every time, and the same Decker may even go twice. If Hettie went now, a third Spark would land on red 4 and make a Guardian. Tap Oshin.', do: 'r' },
      { t: 'Oshin’s turn', say: 'These are his cards. His Spark landed on red 5, where he stands, and not on red 4.', at: [S('r5')] },
      { t: 'Join her', say: 'Deckers can share a space. Tap his 1 blue card, then Move.', do: { a: 'move', c: ['s4-10'] } },
      { t: 'Go to red 4', say: 'The red Programs Hettie brought are there for anyone to use.', do: { to: 'r4', carry: [] } },
      { t: 'Fight together', say: 'Tap his red card. Ping Nexus shows up too, with Hettie’s face on it: tap it to add her purple. Then tap Infect.', do: { a: 'infect', c: ['s5-29'], help: [['s4-4']] } },
      { t: 'That was teamwork', say: 'Oshin had 7 against 6. Without Hettie’s card it was a tie, and a tie loses. Both goals are ticked.', at: ['.goal'] },
      { t: 'What to remember', say: 'Talk before every turn: who goes next, and where will their Spark land? Let one Decker prepare and the other finish. To play with 2, tap two faces on Home.', end: true },
    ],
  },
  {
    id: 'first', name: 'Your first cycle', about: 'Play one yourself, with hints when you want them.', pic: 'obj', up: true,
    setup: { deckers: ['r'], copper: '404', seed: 3 },
    steps: [
      { t: 'Now you play', say: 'This is the start of a real game, as Oshin. Nothing is decided for you: place your Programs, take your 3 turns, and have red 4 clear at the end. You can’t break anything.' },
      { t: 'If you are stuck', say: 'Tap Hint. It looks at your cards and rings what to tap, one thing at a time. Follow it or not. And the ↶ at the top takes back as much as you like.', at: ['[data-do=undo]'] },
      { live: true },
      { t: 'You did it!', say: 'Red 4 was clear, so you got the good half of the card. You can go on: this is a real game, and the silver card comes next, without hints.',
        t2: 'Not this time', say2: 'Red 4 wasn’t clear, so you got the bad half of the card. That happens, and the game isn’t lost: only the gold card decides. Go on without hints, or try this cycle again.', end: true },
    ],
  },
]

/** The table of a chapter, after these answers. */
export function table(ch, answers = [], setup = ch.setup) {
  if (setup) return new Game(setup, answers)
  const g = new Game({ deckers: ch.team ?? [ch.who], seed: 5, copper: ch.copper ?? '404' })
  while (g.ask.t === 'space') g.answer(g.ask.from[0])
  g.answer('ok')
  if (ch.team) g.answer(ch.who)
  g.answers = []
  g.log = []
  for (const id of g.all()) { const b = ch.board[id] ?? {}; Object.assign(g.s[id], { i: null, b: 0, w: 0, cap: [], gd: null, hack: false, ...b, p: { b: 0, g: 0, y: 0, r: 0, ...b.p } }) }
  for (const [d, { at, hand }] of Object.entries({ [ch.who]: ch, ...ch.others })) Object.assign(g.who[d], { at, hand: [...hand], deck: DECKERS[d].deck.filter((c) => !hand.includes(c)), turns: ch.turns ?? 0 })
  if (ch.area) { g.updeck = [...g.area, ...g.updeck].filter((c) => !ch.area.includes(c) && !ch.hand.includes(c)); g.area = [...ch.area] }
  g.fixed = [...(ch.dice ?? [])]
  g.hot = []
  for (const a of answers) { const no = g.answer(a); if (no) throw new Error(no) }
  return g
}
/** Is this the answer the step waits for? Cards in any order; a kept card is free to choose. */
export function right(want, x) {
  if (typeof want !== 'object' || typeof x !== 'object') return want === x
  const same = (a, b) => (Array.isArray(a) && Array.isArray(b) ? [...a].sort().join() === [...b].sort().join() : a === b)
  return Object.keys(want).every((k) => same(want[k], x[k])) && (!x.at || x.at === want.at) && String(x.help ?? '') === String(want.help ?? '')
}

/** The short version, in the menu: picture, name, what it costs, what it does. */
export const HOWTO = [
  ['prog-b', 'Move', 'blue', '1 step for each blue. Blue to blue is free. Up to 3 Programs of one colour come along.'],
  ['prog-g', 'Shift', 'green', 'Push 1 piece to the next space for each green, from your space or any space with green.'],
  ['prog-r', 'Infect', 'red', 'Needs a red Program here. Your die, red spent and red Programs against its die, Sparks and 4 for a Guardian. Higher clears the space; otherwise you lose a red Program.'],
  ['prog-y', 'Modify', 'yellow + a colour', 'Needs more yellow Programs than Sparks here. Turns 1 Spark into a Program of that colour and uses up 1 yellow.'],
  ['prog-p', 'Upload', '3 of a colour', 'Puts 1 Program of it here. Not on a space with Sparks or a Guardian.'],
  ['inst-g', 'Install', '1 of a colour', 'Turns 3 Programs of it here into an Installation. Not with Sparks or a Guardian.'],
  ['back', 'Upgrade', 'the price on the card', 'Take an upgrade card into your hand. One card you paid with leaves your deck.'],
]
