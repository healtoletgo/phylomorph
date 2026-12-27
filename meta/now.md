# Now

*The one live note between agents: `AGENTS.md`, “Taking over and handing over”. Rewritten, never added to.*

**Written by** Claude, 2026-12-26, on `main`, after painted waves, step 1.

## The goal

**Shawn, 2026-12-26: unify, merge and simplify, aggressively.** The end is radically simpler and more expressive than today, looks as
good or better, and is much faster. The proposal, its pieces, every form and property compared, and the plan are one page: **`/forms/`**,
“Form, shape, matter” (`design/forms.ts`, drawings in `design/forms-art.ts`). In short: a form is a shape and a matter; one family of forms
moves at a time, and each move deletes the old way.

## Next

Steps 0 and 1 of the changed plan (`meta/history/2026-12-26-lean-and-loud/README.md`) are done. Still to mend, the review's plain faults that need no choice: sound that stops without a
word (`sounds.js:84`), a person who stands still if `motion.bin` fails, no time limit on showing an added form. Keep the steps on `/forms/` true.

**The trial is done and live (step 3):** plants, rocks and people say what they are of in the language, which writes the graphics code (`later.ts`).
All of it: `meta/history/2026-12-26-lean-and-loud/trial.md`. Every form has one chance, from its `number` (`formChance`).
**Shawn: simple ideas far before fewer lines, simplicity far before performance, common mechanisms by preference.**
**TypeScript it is (Shawn, 2026-12-26):** the language, the page and the drawing. The Rust that works stays.
Step 4 is the forms, one family at a time, **the meadow first (Shawn's yes, 2026-12-26)**, and he widened it: waves in grass and ripples in water are
one thing, painted and not simulated, on everything. The design and its steps: **`meta/design/painted-waves.md`**.
Step 1 is live: `stir`, and `swirl`, `boil`, `ripples`, `standingWave`, `rapids`, `calm` made from it (`stirs.wgsl`). **Under way: the first load of a new build froze his phone** (37 s, the page dead for 10.5 s at a time). Safari builds as many programs at once as it is
asked for, on every core; `builds.js` makes them take turns. Then (Shawn, 2026-12-26): **leave `damping`, make water and grass work the same.** Grass and flowers
as populations come after.

**Paused:** other new features, and the standing loop (`loop-toward-the-vision`).

## What is known

- Under 12,000 lines isn't reachable with today's features: about 45,000 to 48,000 now, some 32,000 after.
- Safari takes 0.25 s or more to build any program it has not kept, however small (some 65 of them): fewer programs, not shorter ones, would open sooner.
  A change to what all share (`light.wgsl`, group 0) makes every one new. `navigator.hardwareConcurrency` sets how many at once.
- A still view comes out the same twice: `shot` with motion reduced, then `scripts/reference.ts diff`, with nothing else running.

## Waiting for Shawn

- Stirs on his iPhone: the look and the movement (judged in stills only). His benchmark: no slower.
- `whitewater` is foam here, and rapids in river speech: call it `foam`?
- What replaces “under 12,000 lines”.
- Three questions at the end of `/forms/`: a black sun and the day; how one knows what to touch; what a feeling is.
- Words marked “To choose” at the end of `/vision/`. Whether the hour and weather one leaves are there on return.

## At work

Claude, the lead, in the main checkout. What was settled: **the old demos are frozen (Shawn, 2026-12-26); Arising shares no code with them (taking a copy is fine) and is
never held back by them.** Their sources, and Arising's four first scenes, are in `archive/2026-12-26-demos/`.
Any form with a place can have `touched` (`formsOf`, `answers.js`).
In the estuary the seed, the river and `birchNear` answer (Shawn's yes, 2026-12-26); the last two rest attention there.

## Messages

None.

## Traps

- **Don't wake Codex** (Shawn, 2026-12-25). `npm run lead -- codex` refuses while `alone` is in `.lead.json`.
- What stands or appears is a **form**, never a “thing”, in words to Shawn.
- If a `gpuEvent` report newer than 2026-12-24-084343 is in `/Library/Logs/DiagnosticReports`, the graphics chip has hung again.
  Stop browser work and tell Shawn.
- The meadow's `damping` and `lean` in the estuary are Shawn's dreamed patches. Only Bedrock drew them; Arising doesn't yet.

## Lessons to file

None.
