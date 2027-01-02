# CLAUDE.md

Deckers: an unofficial browser table for the board game **Deckers** (Richard Wilkins, Deep Print Games). Kris plays it on an iPhone. Plain JavaScript, no build step.
Play: https://kbiben29-hue.github.io/Decker/ (every push to main tests and publishes, `.github/workflows/site.yml`).

- `src/data.js`: cards, Deckers, server tiles, machines, objectives. `img/<id>.webp` are their pictures (`s4-12` = sheet 4, card 12 of the picture set).
- `src/engine.js`: the rules. One generator that stops at each choice (`ask`) and goes on with an answer; `cannot(x)` says why an action can't be done. A save is the setup plus the list of answers, and undo replays it with one fewer. Anything that puts a Spark or Program down may ask, so call it with `yield*`; ask only when the choice can change something. No `Math.random`, `Date` or DOM in here.
- Who plays: `g.team` are colours, `g.cast[d]` is the Decker of that colour (the first one or its alternate), `g.spots(d)` its avatars (the Twins have two). Before something uses "your space" outside an action: `yield* g.mine(why)`.
- `src/objectives.js`: what each objective card does (goal, progress, setup, success, fail).
- `src/machines.js`: what each machine (SMC card) does.
- `src/ui.js`, `src/style.css`: the screen, drawn again after each tap. `src/bot.js`: random legal answers, for the tests.
- `src/learn.js`: the tutorial's words, tables and the answer each step waits for. `test/learn.py` plays it by tapping only what is ringed.
- `src/hint.js`: the hints of the last lesson (404, one Decker). It must not look at dice or decks.
- `src/net.js`: the line between two phones (PeerJS, in `src/lib`; `?net=local` for tests). What they say to each other is in `ui.js` under "with a friend online": the host's list of answers is the real game. `test/friend.py` plays it.
- `npm test`: the rules, and 400 whole random games. `test/screen.py`: whole games played by tapping the real screen.
- Spaces are `r6` (red server, space 6). Colours: b g y r p.

Rules for the work: see the top of `TODO.md`. Nothing under the notch or status bar; choices are the cards and pieces themselves, not text buttons; every pop-up can be minimized; buttons on the left (left thumb); swipe closes big windows. No Mac or Windows apps.
Our own words in the app, no rulebook text. Keep this file short.
