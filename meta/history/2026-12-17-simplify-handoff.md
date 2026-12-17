# Handoff to Codex: make Landfall radically simpler and faster (2026-12-17)

## The job

Shawn's words: "do a significant push to radically simplify and accelerate landfall, while increasing language
expressiveness and maintaining or improving natural dreamlike beauty."

Read first, in this order:
1. `meta/design/landfall-from-scratch.md`: the review, the design, the experiment and the four steps.
2. `CLAUDE.md`, "Standing rules". They all hold.
3. `meta/design/render-rethink.md`: what was measured about grass, and what Shawn refused.

**The rule for every step: it ends with fewer ways of drawing than it began.** Delete the old way in the same change
that replaces it.

## Where things stand

- `main` is pushed and live. The last change to the app is `717b8dc7`, deployed; later commits are notes. The full check
  passed on it.
- **Decided by Shawn:** a place in Form may be on a thing, not only on the land. Run the meadow experiment.
- **Not decided:** requiring WebGPU and freezing today's version for older devices. I recommended it and he has not
  answered. So WebGPU may be used on the experiment's own page, and `/landfall/` stays WebGL 2 until he says.
- His phone reports say iOS 27.2.1, in Chrome 159. WebGPU should work there. Nobody has checked.

## What to do, in order

1. **The program cache (an hour).** `scene.ts`, `new Cache<Prog>('programs', 32, ...)`: the world needs 41, so each edit
   drops and compiles 20 again. Give it room, and make it say loudly when it drops a program the world now uses. Measured
   with 128: 0 compiles, a summit's drag 542 to 472 ms a move.
2. **The meadow experiment.** Its own page, WebGPU, the view "Rolling grass hills" only. Put first on the page, in large
   words: whether WebGPU is there, then the frame time. Shawn opens it on the phone. The limits for going on and for
   stopping are in the design. It tests one claim above all: a coarse piece summed from its fine ones keeps its
   brightness at every zoom with **no fitted constant**. Wind and the near blades must look as they do now.
3. **The graph** (step 1 of the design), whatever the experiment says. It needs no WebGPU and changes no pixel. Aim: a
   summit's drag under 33 ms a move. Most of today's is laying all 13,040 plants again (237 ms), then 11 bakes.
4. Then pieces, plants in Form, and surfaces, as the design has them. If the experiment stops, write down why, and
   bring Shawn the choice before step 2 of the design.

**Before any new word is built** (`strand`, `leaf`, `along`): a design review against the language check at the end of
the design, and a second review of the built change. What `where` means on a thing that grows or sways is still open.

## What must not be lost

- **The look.** Judge by day, dusk and night, near and far, beside `meta/refs/landscape/`, at the same bearing and size.
  `meta/reviews/landfall-dreams.html` (local, uncommitted) is an atlas of all 20 views by day and night, from before this
  week's reeds, bark, pines and fireflies. Take fresh pictures of every view first, to compare against.
- **The feel.** What a finger holds stays exactly under it, with no easing: easing was tried, and Shawn felt
  "disconnected from the image". Two fingers on a trackpad pan and tilt; only a pinch zooms.
- **Never:** lower resolution or density for speed, crossfades, stale slices of picture, plants popping in, black nights.
- **Foreground grass and the water** are loved as they are.

## Waiting on Shawn's eye

Live today, with no verdict from the phone yet:
- The exact drag, and the shorter glide. He found the earlier glide choppy. It is now moved by the frame that draws it;
  the desktop's frames are even, the phone's are not measured. If it is still choppy, look for dropped frames in a turn.
- The pines' new proportions and the fireflies' glow.

Still short of the references: trunks are plain posts where the photographs' twist and flare; the broad-leaved tree's fork
shows a stub; its leaves are large and all alike. Plants in Form is the natural place to mend these.

Colour on zoom: 14 patches within 11%, a hillside seen looking up 14%, one blue shift of 21%. The experiment's limit is 4%.

## Traps

- `npm run cost` cannot see a change under about 1.5 ms; its savings by part are mostly negative. Use About, Debug, the
  bench (`__landfall.bench()`), which switches parts on and off, and compare old and new alternately on an idle machine.
- **Desktop timings do not predict the phone.** The phone warms and slows, and that is part of the device.
- An average of lit blades is not the lit average of blades: how they hide each other changes with the angle. Measure
  each patch from 5 to 50 degrees, at tilts of -6, 2 and 6, and looking uphill (`scripts/landfall-zoom.ts`).
- The bench says leaving out the ground's volume makes a frame slower (0.8 ms at 60 degrees). Not explained.
- The marched volume is drawn only when the study switch turns pictures off (`Spine.pictures`). It looks safe to delete;
  check `groundLayer` against it first.
- A long job at the opening fails the smoke: the page must be ready in 5 s. Making bark on the CPU did that; the same
  work on the GPU took no time that showed.
- The smoke, tests and shots use `docs/phylomorph`, the last build. Do not build while a measurement runs.

## Tools

In `meta/history/2026-12-17-simplify-tools/`:
- `views.sh`: pictures of any views at any hour. `OUT=/abs/folder bash views.sh "$PWD" name 10 2026-06-21 49
  "-25,0,40 90,9,60" 1200` (pan, tilt, fov; then the width).
- `sweep.py`: the colour of 14 patches of the meadow at five zooms, as shares of the tightest: `OUT=/abs/folder python3
  sweep.py`, from the repository's root. Its worst is the number to beat.
- `hold.js`: drags a rock across a phone's screen and marks the finger before and after (two JPEGs, as data URLs in the
  result's `shots`); then times a glide's frames.
- `dr.js`: the opening's time, and 12 moves of the summit with their parts.

Run the last two with `npm run shot -- landfall/index.html --phone --js "$(cat file)" --result /abs/out.json --out
/abs/x.png --timeout 80000`; `dr.js` also wants `--wait 0`.

## Housekeeping

- Not ours to commit: `shot.png`, `meta/reviews/landfall-dreams.html`. Leave the stash "Codex round 8 as it left it".
- Commit messages tell what and why in plain words and end with a sourced Buddhist quote (the global rules).
- The designer's tokens for this session are not in `meta/tokens.md`: they need Shawn's `/usage`.
