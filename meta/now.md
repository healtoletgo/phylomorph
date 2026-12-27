# Now

*The one live note between agents: `AGENTS.md`, “Taking over and handing over”. Rewritten, never added to.*

**Written by** Claude, 2026-12-27, on `main`. **Mudra** (Claude, `../phylomorph-mudra`): `scripts/movement/`, `tests/movement.test.js`; a download runs into `refs/mocap/`: leave it.

## Next: the other names the evaluator knows (Shawn, 27 December: start removing them)

`seed` and `menu` are gone ([`no-seed.md`](design/no-seed.md), [`menu-is-a-plant.md`](design/menu-is-a-plant.md), all cuts live). Any plant's broad
leaves can have words and answer a touch, and a definition can include what it replaces: `contents = [contents, …]`. That page lists the
known faults. **Next, not begun:** the names left in `LEAVES`, `THINGS` and `NAMED` (`eval.ts`): the proposal is [`leaves-made-of-less.md`](design/leaves-made-of-less.md), from Bell & Silence's scores, which Shawn pointed to. He said yes, and to drive on; the rules are now Bell & Silence's own, all of them (Shawn's choice, over Orin's changes): `score-laid.js` is its layout. **Live:** a score's `duration`, `silence { duration = fill }`, `repeat = fill`, `2min..5min`, and `circle` as a part, so `breathing` is a library score. **For Shawn to judge:** the drop now comes in the first breath and closes after the last. `attending` (a breath, `attention`) and `walking` (`footprints`) are library scores too: no practice is known by name. **For Shawn:** a selection now takes the light and leaves the breath going; it used to end an attending. **Next:** the names in `THINGS` and `NAMED`; design, then Orin.

The review of 27 December is the seventh entry of `meta/vision-log.md`. Its other advice waits for his choice: the 17% that pictures got slower
since `bf1fedfe`, and a body of one's own.

## The plan, unless he chooses otherwise

[`clearing-and-tour.md`](design/clearing-and-tour.md): steps 1 (one breath), 2 (the clearing) and 5 (the tour, third cut, `score-as-film.md`) are live.

- **Step 3, no more `seed`:** done, with `menu`.
- **Step 4, how thoughts look.** The tour has captions; the design isn't settled.
- **The rest of the unification:** the end of that page. Also `painted-waves.md`, `grasses.md`, `meadow.md`, `glow-and-lines.md`.
- **To mend, needing no choice:** sound that stops without a word (`sounds.js`); a person who stands still if `motion.bin` fails; no
  time limit on showing an added form. Keep `/forms/` true.

The person: stop there unless he asks. **Paused:** other new features, and the standing loop.

## Waiting for Shawn

- Not judged yet: the new glowing stone, and the light that glowing rocks now have round them by night; the opening's composition; the tour's third cut, with sound, on his iPhone; the person's rest, breath and movement;
  Now and Here; Chrome's back swipe; the zoom, compass and view sliders; the text box over the bar (`orientation.md`).
- Stirs and a touch's rings on his iPhone, and his benchmark: no slower.
- `whitewater` is foam here, and rapids in river speech: call it `foam`?
- What replaces “under 12,000 lines”.
- Three questions at the end of `/forms/`; words marked “To choose” at the end of `/vision/`. Whether the hour and weather one
  leaves are there on return.

## Not checked

The sliders with a real trackpad or finger; the view slider at a phone's width, and coming to rest on the Sun or the Moon. Nothing of the 27th has
been on an iPhone.

## Settled

The old demos are frozen, and Arising shares no code with them. TypeScript is decided; the working Rust stays. What stands or appears is a **form**,
never a “thing”, in words to Shawn.

## Messages

None.

## Traps

- A failed `npm run build` leaves the site without `host.js`: run `npm run arising`, then build, before a picture.
- **Don't wake Codex** (Shawn, 2026-12-25). `npm run lead -- codex` refuses while `alone` is in `.lead.json`.
- `npm run quick` takes 7 s of its 10; a busy machine can still push it over. `npm run smoke` for all pages needs `-- --budget 25000`.
- A still view comes out the same twice: `shot` with motion reduced, then `scripts/reference.ts diff`, with nothing else running.
- A change to what all programs share (`light.wgsl`, group 0) makes Safari build every one anew.
- If a `gpuEvent` report newer than 2026-12-24-084343 is in `/Library/Logs/DiagnosticReports`, the graphics chip has hung again.
  Stop browser work and tell Shawn.
- The meadow's `damping` and `lean` in the estuary are Shawn's dreamed patches. Arising doesn't draw them yet.

## Lessons to file

None.
