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
  Two Guardians next to each other always explode until you lose (rulebook), so there the order is not asked. Steps 6 to 8 (Viking, Angel Nitrate) change explosions: look at `lost` in `spark` then.
- [x] (2027-01-01) **Fix: spaces on the map did nothing on iPhone** (stuck at Place your blue Programs). `test/screen.py` now plays in Safari's engine.
- [x] (2027-01-01) **3. Copper objectives:** all 12. On Home, tap the copper card to play, or Random. What the cards do is in `src/objectives.js`.

## Part 1: finish the game

Steps 4 and 5: the cards are on the same two sheets, 10 across and 4 down, as copper: silver is 10 to 21 (11 = Neural Matrix), gold 0 to 9, 34 and 35 (9 = HackMan). Cut to 560 x 763 as `img/o<number>.webp` and `-back`.
Fronts `https://steamusercontent-a.akamaihd.net/ugc/12777314554098271777/FDDC2F8201E2BFAE61E8EDB5834B08078E637401/`, backs `.../ugc/15159191165531538555/BE4BA1661588AFC309F51EFF610662B8717611CC/`, rulebook PDF (card notes on p. 26) `.../ugc/16657070765107115146/0868EF69DC0E82BBF5A559A45D3FEEB9BCA9EB1C/`. All pictures: Tabletop Simulator Workshop 3802820873.

- [ ] **4. Silver objectives:** the other 11, with a silver row on Home (`setup.copper` shows how).
- [ ] **5. Gold objectives:** the other 11.
- [ ] **6. The other machines, easier ones:** Spider, Glom, Viking. Choose the machine on Home by tapping its card; draw random objectives.
- [ ] **7. The other machines, harder ones:** Logi, Sentinel, Mother.
- [ ] **8. The other Deckers:** the back of each profile (Tokyo Black, Kelly Nexus, the Techno Twins, Angel Nitrate), then purple: Leiko Mori and Rupert Stanz with purple Programs.
- [ ] **9. Build the network yourself:** drag the server tiles into place during setup.
- [ ] **10. Nicer to play:** drag cards to play them, pieces that move and explode on screen, a clearer end-of-turn summary of what the machine did.
- [ ] **11. Play with a friend online,** like the LotR game.

## Part 2: the tutorial (like Earthborne Rangers)

Chapters chosen from Home, each on a stacked table, ticked when done. It points at one thing, says two or three short sentences, and you make the move.
Next button by the left thumb, never covering what is explained. The engine already takes fixed dice (`setup.dice`).

- [ ] **12. The guide itself** (spotlight, steps, saving your place) and **chapter 1, Jack in:** the network, your avatar, your cards, moving, uploading, ending a turn. With Oshin.
- [ ] **13. Chapter 2, Fighting back:** Sparks, Guardians, explosions, infecting, purple, 3 of anything makes 1 purple.
- [ ] **14. Chapter 3, Getting around:** carrying, free blue paths, installing, teleporting. With Hettie.
- [ ] **15. Chapter 4, Remote control:** shifting, shifting from afar, ghosting. With Monty.
- [ ] **16. Chapter 5, Turning the tables:** modifying, and what yellow and red Installations do. With Tilda.
- [ ] **17. Chapter 6, Better cards:** upgrading, and Execute, Reveal and Interrupt.
- [ ] **18. Chapter 7, The machine's turn:** start of turn, spawning, the attack, the objective, the arrows, a new cycle.
- [ ] **19. Chapter 8, Your first cycle:** play one freely, with hints when you want them.

## Part 3: the variants

- [ ] **20. Fragmented servers** (the many-coloured side of the tiles).
- [ ] **21. Packet tokens.**
- [ ] **22. Upgraded machines** 2.0 and 2.1, with the four Mother's Ghost cards.
