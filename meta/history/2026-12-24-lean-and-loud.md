# Lean and loud: Arising, 2026-12-24 (Vajra)

Reviewed: `src/arising`, `crates/arising`, `scripts/arising*`, the parts of `src/landfall` they use, and `design/` where it describes Arising, at bbb5eaa9. "Ran" means I ran it (the page at build 32b39857); the rest is from reading. Line counts are estimates. No code was changed.

## Verdict

**Errors: DRIFTING. Speed: CLEAN in what I read (not measured; Bardo's area). Size: DRIFTING.**

The kernel, the scene language and the GPU helpers are sound. The drift is in the page: each new thing arrived as its own special case, with its own copy of the land, the darkness and the clock. The philosophy asks for every property on every kind of thing; the code has closed lists.

## Findings, worst first

1. **The smoke cannot see a failure the page catches and shows.** Errors. `scripts/smoke.ts:456,491` look for `#failure` and `#reason`, and the page has neither. Ran: I raised an error, the bar said "Running the viewer failed", and the smoke's test stayed false. Uncaught errors and Chrome's warnings are still caught another way; an error the page catches and hands to `fail()` passes the gate. Fix: fail when `#problems` is shown, and fail when that element is missing. ~4 lines. **Bardo.**
2. **The design document says things that are no longer true.** Errors (a wrong result, published). `design/status.ts:19-23,179,250,257` say Arising has no grass, trees, clouds, aurora, body, people, becoming, bell or sound. It has them. Lines 56 and 63 and `design/intro.ts:194` give 11,350 lines of code; there are about 23,500. Fix: correct the rows; have the build count lines and tests. **Tulku** (rows), **Bardo** (counts).
3. **Clouds stop when only sky is in view.** Errors (a wrong picture). `mountains.js:467-480` keeps a hand-written list of what moves, and clouds and mist are not in it. Ran: noon, wind 12 m/s, looking straight up at fov 12°: 0 pictures in 2 s. (At fov 40° it drew: this needs a narrow, high view.) The clouds then leap by the time missed. Fix: each layer answers `moving()`, and the page asks them all. −10 lines. **Bardo.**
4. **The bell hides bugs.** Errors. `bell.js:120` turns every error into a passing line, "The bell is silent: …", with no stack and no failure bar. Fix: catch the browser's refusal to play by name; give the rest to `fail`. ~4 lines. **Tulku.**
5. **The scene language accepts what the page refuses.** Errors. Ran: `hour = 24` and a listed view with `fov = -34°` both compile (`eval.ts:1651,2000`). `validation.js:54` refuses hour 24, so the mistake shows in the page, not where it was written. Fix: one table of ranges that both read; views go through `viewOf`. **Tulku.**
6. **`furnish()` is a special case, and layers are not alike.** Size. `mountains.js:261-380`: each layer has its own constructor shape, and the roster is repeated in the accessors, `moving`, `choices.js:88-112`, `practices.js` and `eye-test.js:66`. "Is it moving" has four words: `lit`, `falling`, `stage`, `going`. Fix: every layer is `create(place, given)`, where `place` holds the land, light, clock, darkness and allocator; one list. −150 lines. **Bardo**, after 7.
7. **One fact, many copies.** Size. The land lookup is built in ten layers, and only four pass the river's levels; so becoming's flowers (`becoming.js:166`) never ask about water, though attending's do. Darkness is worked out in seven places, on four curves among six of them (night's own may be right). The same easing is written 15 times. `view()[21]` means the sun's height. Fix: put them once in `place`. −120 lines. **Bardo.**
8. **What can take part is a closed list, written twice.** Philosophy. `THINGS` (`becoming.js:151`) and `find` (`attending.js:47`) each define sun, moon, stars, flowers and person, with different gazes. Trees, rocks, water and clouds can do neither. It should be one table, where a thing says where it is, how to look at it and what it looks like. Then anything can be attended to or become. **Tulku.**
9. **Small.** `choices.js:189` lays out the leaves 8 times a second for ever, even when nothing moves.

## The practices: Shawn's four parts, tested

Shawn's direction during this review: the **scene** (forms), the **orientation** (where one faces), **consciousness** (messages and what is going on now), and **processes** (time passing, breathing, practices, bells), which appear at the end of Messages and can be paused or stopped. I think it is right.

What the code does instead:
- **Orientation is not separate.** `view` holds the gaze with the date, weather, growth, look, moons and summit. Turning the head copies all of it, and a saved view (`clock.js:10`) carries the hour and the sun.
- **Processes come in three shapes.** The five practices; the day playing (`clock` in `viewer.js:146`); following the sun or moon (`follow`). Messages shows none of them as going on.
- **Practices cannot pause.** Each reads the machine's clock (`performance.now`) for itself. A process must be *given* its time: the first step, and useful alone.
- **"One at a time" is built in** (`practices.js`, `others`), with special cases for who has the light.

Where I would press on the idea:
- **Written and running are two things.** The score belongs to the scene or the library; the running process belongs to consciousness.
- **Not everything that moves is a process.** Wind, clouds and the people's yoga are the scene. A process is what someone began and can stop.
- **Two processes may want one thing** (the gaze, the hour, the light). Each needs one owner; the newest taking it is the simplest rule.
- **Messages is a log of what happened.** What is going on is state: show it as live rows after the log, not as entries in it.
- **Reuse the score.** Bell & Silence already has nested parts, `repeat: 4` or `'fill'`, and silences that stretch (`src/catalog.ts`, `src/score`). Study it before writing another.

**Kernel.** Before: about 20 layers wired by hand, five practices, two other timers, one large view. After: *scene* (things, each with a place and a look), *orientation*, *process* (a score given its time), *layer* (draws, and says whether it moves). About 400 lines go.

## Sound, and should stay

The kernel and its input checks; the language's errors, which name the place and what to write; the allocator and `compileWGSL`; `picked.js` saying when it runs out of room; the size checks on binaries; `noise.js`; Messages saying what it dropped; "Solid things first".

## Plan, a round of about 45 minutes each

1. Findings 1, 4 and 5. 2. Finding 2. 3. `moving()` on every layer (3). 4. `place` (7). 5. One roster (6). 6. Processes are given their time. 7. Orientation leaves `view`. 8. One table of things (8). Processes in Messages, and scores in the scene, need a design and Orin's review first.

## Questions for Shawn

1. **Words.** *Score* for what is written, *process* for what is running, and no *script*? I recommend yes: Bell & Silence already says score.
2. **May several processes run at once?** I recommend yes, with one owner for each thing they move.
3. **Does a saved view keep its hour?** I recommend no: a view is an orientation, and the hour is a moment.
