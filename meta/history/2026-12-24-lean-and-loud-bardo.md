# Lean and loud: Arising, the third review (24 December 2026)

By Bardo, at build 9781fef5, with four reviewers: the page, the kernel and shaders, the drawn layers, and the scene
language with its build. Judged by the [principles](../principles.md). Nothing was fixed in this round. Earlier reviews:
[the first](2026-12-24-lean-and-loud.md) and [Codex's](2026-12-24-lean-and-loud-codex.md).

**Errors: drifting; in the scene language, entangled. Speed: drifting. Size: drifting.**

The errors policy is kept line by line: we found no empty catch that matters. What fails is larger than a line. One
broken layer takes down others, a stopped GPU is reported as running, and a scene can say something that is dropped
without a word.

How sure each finding is: **seen** = I reproduced or measured it; **ran** = a reviewer ran it outside the browser;
**read** = traced in the source only. Times are GPU time per picture on the Mac at a phone's canvas size. No phone was
measured. Line counts are estimates.

## Errors, by cost to the person

1. **One failed file or layer empties the scene.** Seen. With `people.bin` missing, only bare land and meadow are drawn:
   no trees, rocks, water or clouds. With one later layer failing, no practice can begin (ran). `layers.js:81`,
   `mountains.js:345`, `viewer.js:771`. Fix: each layer settles alone and is named when it fails; practices do not wait
   for reflections.
2. **The scene language drops what it cannot use, in silence.** Seen: a list of rocks in a part, a rock inside a rock,
   `let` where `part` was meant, a pin outside the ground. A second grass is counted but not drawn (ran). All compile
   with `notDrawn` empty. `form/eval.ts:2255-2310`. Fix: each part is drawn, read by the ground, or refused at its line.
3. **Impossible values compile.** Seen: a rock `1m/0` high, grass `1..2` high with no unit. Ran: a view with
   `fov = -34°`, an opening hour of 24. Fix: unit and limits belong to the type, checked in one place.
4. **A stopped GPU is reported as running.** Seen: with the GPU made to stop answering, drawing stopped for 14 s and the
   only message was "Drawing continues without it". That is the record we would need for the unexplained phone freeze.
   `monitor.js:25`, `viewer.js:567`. Fix: one message at 5 s with the stage and frames in flight, one on recovery.
5. **A draw that keeps failing makes its own error unusable.** Seen: 8 failures a second, each rebuilding the bar, so
   Copy and Close are replaced under the finger. `viewer.js:331`. Fix: stop until the person changes something.
6. **The first build after a land change uses motion solved on the old ground.** Ran. The next build of the same source
   then refuses the poses. `arising-motion.ts:28,61`. Fix: the heights in use go into the key.
7. **The checks miss what the page says.** Read. The smoke does not judge the page's warnings (`smoke.ts:453`). The push
   gate runs neither the language's tests nor the site's build, so a bad edit to `principles.md` passes the push and
   fails the publish. `quick.ts:9`.
8. **A slow connection is cut off at 30 s while bytes are arriving.** Read. The scene's files are 2.5 MB; below about
   670 kbit/s the scene fails. `mountains.js:75`. Fix: time out on 30 s without progress, and show the bytes.
9. **A refused breath plays its silent recording for the life of the page.** Ran. `sounds.js:102`. One line.
10. **"Reduce motion" is decided in three places.** Seen in part: with the system's setting on, the box starts ticked,
    and the Estuary's rule (`runtime.js:14`) ignores unticking it. Fix: the system sets the default, the box decides.
11. **Without WebGPU the page says "Sky draw requires WebGPU."** Seen. A black screen that does not say what to do.
12. **The tapped colour is wrong in winter.** Ran on the CPU side, read on the GPU side. `land.rs:71,106` lack two terms
    that `land.wgsl` has. The benchmark prints the difference and never fails on it.
13. **A fifth person compiles, and is refused only in the page.** Compiling seen; the page's refusal read.
    `shadow.js:138`. Fix: refuse it in the scene build.
14. **Smaller.**
    - Messages says the person did what a score did (`viewer.js:274`).
    - An automatic reload can drop a photo or recording with no text (`reconnect.js:19`).
    - A warning about a person is said twice.
    - Sea level is also a constant in `radial.rs`, unchecked.
    - Some of the language's advice is refused when followed, and errors from `worldOf` lose their file and line.
    - The build folder keeps files the build no longer writes.
    - A file cut short is reported as "Failed to fetch".

## Speed

| What | Measured | Fix |
|---|---|---|
| Land works out the sky it hides, and rock and snow pay for grass (`mountains.rs:99,209`) | mountains at night 6.9 → 6.3 ms, at noon 5.8 → 5.55; wide view 6.2 → 5.9 and 5.6 → 5.45; sea at night no real change. No colour differs by more than 1 in 255 | `when` works out only the side it takes |
| Changing mist picks the whole meadow again each picture (`mountains.rs:763`, `blades.js:640`); a practice that shrinks the sun does the same (ran) | 0.3 ms wide, 0.5 ms in the grass, for mist | move two values out of the season's rows |
| Water is worked out with none in view (`water.js:232`) | 0.07 to 0.13 ms | skip when the view holds none |
| Trees out of view still sway (`plants.js:66`) | about 0.07 ms, looking up | list first, then sway |
| Each land pixel asks for its shadow twice (`mountains.rs:164,182`) | not measured | one lookup |
| Reading the scene lays its plants again each time (`lay.ts:18`) | language tests 8.4 → 1.4 s (ran) | remember by input |

The first row is a prototype that ran in the page, not an estimate. For scale, the clouds cost 0.5 ms facing inland and
0.7 ms looking up.

What is already good: the scene is ready 1.5 s after opening, and the CPU is 8.5% busy with the view still, 13% turning.

## What can be deleted

| What | Lines, about |
|---|---|
| Landfall source that only its frozen page used (its build is committed) | 12,000 |
| Teardown nothing calls (`destroy` and its flags) | 180 |
| Drawn layers: blade variants for a benchmark that no longer asks, one-format loops, repeated helpers, a second reading of the land | 290 |
| The page: repeated loops, two tables of things made one, unused bookkeeping | 165 (50 added) |
| Kernel: functions with no caller, a second noise, one-way switches | under 128 |
| Code only the Headland, the pair of moons and Mountains use, if those are frozen | 350 |

Two corrections to the reviewers. The kernel's list named `Coast.body` and `Coast.stats` as unused; `runtime.js:58,60`
calls them. The layers' list named `windClock.held` as dead; the measuring scripts set it, so it stays. Grep each name
again before deleting it.

## One fact, written twice

Blade density and thinning, flower share, seed spacing, the depth curve, and the positions of the picture's values are
each written in Rust or JS and again in WGSL, and nothing compares them. They agree today, except the winter colour
above. Fix: the kernel owns the numbers and hands them out, as it already does for the land's grid.

## The kernel of it

- **Before:** about twenty layers each with its own pipelines, teardown and row numbers; a `when` that works out both
  sides; a language whose last step decides case by case; the same act attributed in several places.
- **After:**
  - a **layer** that says whether the view sees it, and fails alone;
  - a **`when`** that works out one side;
  - **types** that hold their unit and limits;
  - **one table of forms**: what each is, where it may stand, who draws it;
  - **one owner** for each shared number.

## Plan, one commit each

1. Layers fail alone; practices do not wait (errors 1).
2. A stopped GPU and a failing draw say so, once (4, 5, 11).
3. `when` works out one side; mist and sun leave the season's rows. Measure before and after.
4. The scene's plants are remembered; the push gate gains the language's tests and the site's build; the smoke judges
   warnings (7).
5. The language refuses what it drops, then what is impossible (2, 3, 13).
6. Motion's key, slow connections, the breath, Reduce motion, the winter colour (6, 8, 9, 10, 12).
7. The smaller errors (14); water and trees out of view.
8. Deletions, then the shared numbers.

## Questions for Shawn

1. **Delete the Landfall source that Arising does not use?** The published page stays, and a git tag keeps the source.
   Recommended: yes.
2. **Freeze the Headland, the pair of moons and Mountains as built pages?** They keep running but stop improving with
   Arising. Recommended: yes.
3. **Should unticking "Reduce motion" override the phone's own setting?** Recommended: yes.
4. **Should a practice keep the screen awake?** Recommended: yes, until it ends or is paused.
5. **Rename the scene's `scores` list, which also holds the bell and the passing day, to `practices`?** Recommended:
   yes, on its own, after a language review.
