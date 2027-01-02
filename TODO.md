# Deckers: to do

**Kris:** say **"next Deckers"**. One step per chat. The game comes first, then the tutorial.

**Claude:** do only the first unticked step, then stop.

1. Read the step and CLAUDE.md. Search the files for what you need, don't read them whole.
2. Every rule gets a test in `test/engine.test.js`. Run `npm test`, and `test/screen.py` if the screen changed.
3. Check rules against the rulebook and the cards themselves (`img/`). If you can't be sure, say so; don't guess.
4. Saved games are lists of answers: a change to what the game asks, or to the order of dice, breaks them. Change `SAVE` in `src/ui.js` then, so an old game is left out instead of going wrong.
5. Tick the step with the date, push to main, give Kris the play link and the next step.

## Done

- [x] (2026-12-31) **The first game.** 1 to 4 Deckers on one device (Oshin, Hettie, Monty, Tilda) against Alpha-Moby with 404 Not Found, Neural Matrix and HackMan.
  All actions, ghosting, all 54 upgrade cards to take, the SMC's phase, undo, saving, a random network.
- [x] (2027-01-01) **1. The upgrade cards still waiting.** Interrupts (from any hand) and Reveals, all 54 cards now work. DNI Reboot is once a turn.
  Not settled by the cards or rulebook, so our choice: one card can be doubled only once; an action needs at least 1 card of your own; Root Access's commands are lost if the next action is an Execute.
- [x] (2027-01-01) **2. Choices the game made for you.** The order of start-of-turn effects, SMC Attack battles, explosions and the objective's Sparks; the Program a white Spark captures; which Spark of a mixed stack moves or is removed. Asked only when it can change something.
  Two Guardians next to each other always explode until you lose (rulebook), so there the order is not asked. Step 8 (Angel Nitrate) changes explosions: look at `lost` in `spark` then.
- [x] (2027-01-01) **Fix: spaces on the map did nothing on iPhone** (stuck at Place your blue Programs). `test/screen.py` now plays in Safari's engine.
- [x] (2027-01-01) **3. Copper objectives:** all 12. On Home, tap the copper card to play, or Random. What the cards do is in `src/objectives.js`.
- [x] (2027-01-01) **4. Silver objectives:** all 12, in a second row on Home. New in the engine: end-of-turn effects (`end`), a fixed server for spawning (`spawn`), Sparks on the card.
  Not settled by the cards or rulebook, so our choice: after missing Reduct or Reboot you still do the Refresh phase (or nobody has cards) and never draw Reduct again; Null & Void's reward places Sparks before Programs, and they keep their colour.
- [x] (2027-01-01) **5. Gold objectives:** all 12, in a third row on Home. New in the engine: rules for where an avatar can Move (`bars`), what happens when a Move ends (`moved`), the Trojan Horse (`trojan`), the Message Queue (`queue`).
  Our choices: the Message Queue only takes the piece that comes next (any other would lose the game); the Trojan Horse is built from the supply, and from the network only when that is empty; Mirror Map counts Sparks of either colour as the same.
  Random play almost never survives the Neutrino-Scanner, but it can be won.
- [x] (2027-01-02) **6. Spider, Glom and Viking.** Tap the machine's card on Home; its objectives are then random unless you choose. What they do is in `src/machines.js`.
  Our choices: an explosion's Sparks follow Viking's joining rule too (the card says "any time"), but only in the Spawn step; Glom moves only the Sparks that were there when it began, so one thrown back by an explosion stays; 404 Not Found goes before Viking's rule.
- [x] (2027-01-02) **7. Logi, Sentinel and Mother**, with 4 or 5 cycles (`count` in `src/data.js`). You choose the first card of each colour, the extra ones are random.
  Our choice: a random network is drawn again until at least 4 Sparks stay in the supply after setup; most would lose against Sentinel before the first turn. The first-game network leaves only 2, and is allowed.
- [x] (2027-01-02) **7b. Angel Nitrate, Tokyo Black, Kelly Nexus and the Techno Twins** (split off from step 8). `ALTERNATES` in `src/data.js`, `setup.alt` = the colours that play their other Decker; ask `g.is(d, 'Angel')`, `g.cast[d]`, `g.spots(d)`.
  Our choices: Tokyo can't move a server if the others only hang together by it, nor make the network bigger than a phone shows (as for random ones); a 6 on the server die asks which Twin's server, except when an avatar is thrown somewhere random (then it is the one used last); goals about your avatar count for both Twins.

## Part 1: finish the game

Where the pictures come from: Tabletop Simulator Workshop 3802820873. Rulebook PDF: `https://steamusercontent-a.akamaihd.net/ugc/16657070765107115146/0868EF69DC0E82BBF5A559A45D3FEEB9BCA9EB1C/`.

- [ ] **8. The purple Deckers:** Leiko Mori and Rupert Stanz. Profiles on the same 5 by 5 sheet as the machines (row 2: Monty, Rupert, Leiko, the Twins, Angel), rulebook pages 22 and 25. Needs the purple command deck (not in `data.js` yet: find its 15 cards in the picture set), purple 6 as a home, and purple Programs: 1 per space, 7 in all, act as any colour in an action, only Rupert brings them in. Leiko picks a starting colour and can pay 2 purple to swap a Program on her server for any colour.
- [ ] **9. Build the network yourself:** drag the server tiles into place during setup.
- [ ] **10. Nicer to play:** drag cards to play them, pieces that move and explode on screen, a clearer end-of-turn summary of what the machine did.
- [x] (2027-01-02) **11. Play with a friend online** (Kris asked for it early), like the LotR game: QR code or link, each picks their own Deckers. Both phones keep trying until they meet, so nobody times out. 2 players; `test/friend.py` plays it.
  Our choices: the friend's Interrupt cards can be used on your turn without asking; you can only take back your own last choice.
- [ ] **11b. Take turns without both being there** (only if Kris wants it): keep the game in a free Firebase Realtime Database. Kris makes the project himself and gives its address; then `src/net.js` gets a second kind of line, and the other games can copy it.

## Part 2: the tutorial (like Earthborne Rangers)

Chapters chosen from Home, each on a stacked table, ticked when done. It points at one thing, says two or three short sentences, and you make the move.
Next button by the left thumb, never covering what is explained. The engine already takes fixed dice (`setup.dice`).

- [x] (2027-01-01) **12 to 18. The guide and five lessons** (Kris asked for it early: nothing explained the game). What is this game, Fighting back, Getting around, Changing Sparks and better cards, When a cycle ends. Words and tables in `src/learn.js`, played through by `npm test` and `test/learn.py`. Also How to play in the menu.
- [x] (2027-01-01) **19. Your first cycle:** a real cycle as Oshin against 404 Not Found, with a Hint button that says what to do and rings it, then go on as a real game. `src/hint.js` tries actions on a copy of the table; it only knows the 404 goal with one Decker. That finishes the tutorial.
- [x] (2027-01-01) **Extra lesson: Two Deckers** (Kris asked), before Your first cycle: shared goal, choosing who goes next, bringing Programs for each other, lending an Interrupt card. The hints still know only one Decker.

## Part 3: the variants

- [ ] **20. Fragmented servers** (the many-coloured side of the tiles).
- [ ] **21. Packet tokens.**
- [ ] **22. Upgraded machines** 2.0 and 2.1, with the four Mother's Ghost cards.
