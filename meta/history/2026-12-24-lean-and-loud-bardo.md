# Lean and loud: Arising, the third review (24 December 2026)

By Bardo, at build 9781fef5, with four reviewers: the page, the kernel and shaders, the drawn layers, and the scene
language with its build. Judged by the [principles](../principles.md). Nothing was fixed in this round. Earlier reviews:
[the first](2026-12-24-lean-and-loud.md) and [Codex's](2026-12-24-lean-and-loud-codex.md).

**Its recommendations were judged again the same evening** against Shawn's full statement, in
[the intent review](2026-12-24-intent-review.md). Where they differ, that page holds: the expression graph stays, the trial
is another one, and the plan is replaced.

**Then it was attacked, at Shawn's request:** one adversary against this review, one against the running page, and one
asked for more radical reworkings. This page is as corrected afterwards; what was wrong is listed under
[What the attack changed](#what-the-attack-changed).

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
   `mountains.js:345`, `viewer.js:771`. Two causes: the three files
   are loaded as one (`loadThings`, `mountains.js:100`), so no layer is even begun; and the layers wait for each other.
   Fix both: each file and each layer fails alone and is named, and practices do not wait for reflections.
2. **The scene language drops what it cannot use, in silence.** Seen: a list of rocks in a part, a rock inside a rock,
   `let` where `part` was meant, a pin outside the ground. A second grass is counted but not drawn (ran). All compile
   with `notDrawn` empty. `form/eval.ts:2255-2310`. Fix: each part is drawn, read by the ground, or refused at its line.
3. **Impossible values compile.** Seen: a rock `1m/0` high, grass `1..2` high with no unit. Ran: a view with
   `fov = -34°`, an opening hour of 24. Fix: unit and limits belong to the type, checked in one place.
4. **A stopped GPU is reported as running.** Seen, with the browser's replies replaced so that they never came (a
   real hang may end in a lost device, which is handled): drawing stopped for 14 s and the only message was "Drawing
   continues without it". The monitor's button does count the seconds; Messages and a copied report do not. That is the record we would need for the unexplained phone freeze.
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
| Landfall source no page builds from (its build is committed): 10,300 of code, 1,700 of shaders and styles. `widths.ts`, four measuring scripts and three tests name some of it, and Terrain uses its sky | 12,000 |
| Teardown nothing calls (`destroy` and its flags); what frees a failed setup stays | 180 |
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
above. Two more: the meadow's colour is decoded by two formulas
(`mountains.rs:389`, `meadow.rs:80`), and the snow's drifts lie across a wind written in `land.rs:42`, so changing the
scene's wind does not turn them. Fix: the scene owns the numbers, and what draws is given them by name.

## Found by attacking the page

1. **"Reset scene" leaves practices running.** Ten breaths and the bell go on. `viewer.js:468`. Reproduced by the
   adversary, confirmed in the source.
2. **An error at the start hides how to fix it.** Seen: `#pan=-10` gives a dark page that says the address is not valid
   and leaves out what to write instead. `host.js:54`.
3. **A mistyped scene name opens another scene without a word.** `?eyes` opens Day & night. `scenes.js:57`.
4. **Damaged saved notes block every later save.** `consciousness.js:12`. Reproduced by the adversary.
5. **The scene's values are not checked against each other.** A sea 100 m up, over the Eye, compiles.
6. Bad saved settings are taken without a word.

One rule covers most of these: each input is read in one place, which accepts it or says what it ignored and what to do.

What held: 15 cycles of practices, summits and views leaked nothing (the heap went from 100 to 101 MB after forced
collection); every practice at once; tiny and odd sizes; winter, midnight, mist.

## What the attack changed

- **The fix for the empty scene missed the case I had seen.** It treated the layers and not the files.
- **The stopped GPU was overstated.** The monitor shows the wait, and the fault was simulated.
- **`when` was described wrongly.** It writes a real `if`; one of its two values is worked out before it, always.
- **The deletion of Landfall had no conditions.** Done as first written, it would have broken the push gate.
- **The ranking mixed two people.** Errors 2, 3, 6, 7 and 13 cost the author of a scene; the rest cost whoever opens
  it, and come first.
- **An objection that did not hold:** that the language's tests cannot fit in the push gate. The slowest file takes
  8.7 s now and 1.3 s once the laid plants are remembered (measured).
- **What this review could not see:** no phone was used, so the milliseconds are the Mac's; nobody studied popping,
  accessibility or privacy; the faults were injected, not met.

## More radical reworkings

The first plan mostly tidied a shape that is itself the trouble. A flower's colour passes through six languages (Form,
TypeScript, JSON, JS, Rust, WGSL). A new kind of thing costs a new layer. A practice can be begun from a scene, but not
defined in one.

1. **A value in a scene may vary** by time, by a thing's number, or across a mark, and one drawer draws everything made of
   light. The language has three partial forms of this already (`Range`, `Colors`, `Field`). A flame, fireflies or a word
   of light becomes one definition in the scene. Airborne, falling, walking, breathing and becoming are 1,432 lines
   today; perhaps 700 replace most of them (estimate). Two of them, footfalls and the breath, were rewritten this way and
   give the same numbers to 3 in 100 million (ran, not drawn). The danger is a second shading language by accretion.
2. **One shader language.** The Rust expression graph makes the sky and the light; land detail, water, plants, clouds and
   people are WGSL written by hand. The graph with its CPU copy of the land is about 1,450 lines. It settles by itself
   what can be worked out once a picture, which would then be done by hand, and could be lost without anyone noticing.
3. **Everything that happens is a value of the world changed for a while.** A press, a slider and a score would write the
   same thing. It replaces four animators and seven kinds of leaf. Who owns a value, and what an interruption does, stay
   hard.
4. **The scene reaches what draws by name.** No unpacking and repacking by position. Invisible to a visitor; it ends the
   facts written twice.
5. **The live parts leave the frozen folder.** Arising's language, trees and plants live in `src/landfall`, which is
   called frozen, and so its tests were left out of the gate. Move them, then delete the rest.

**Rejected:** all shaders written in the scene language (a worse WGSL); everything made of drops, land and trees too
(it loses the drawing people love); a general system of entities (a concept added, none removed).

**Recommended: the first, as a trial of about a day.** Footfalls and fireflies through one drawer. It passes if every
pixel is within 1 in 255 of today, it costs at most 0.1 ms more on Shawn's iPhone, it is shorter than what it replaces,
and a flame can then be added with no new JS or WGSL. If either needs its own drawer, it fails and we stop. The fourth
comes with it for the values it touches. The second gets its own trial afterwards. The kernel of the language grows by
one rule, so it needs Shawn's yes and a language review.

**Directions of Shawn's that cause faults found here:**

- Landfall is called frozen while Arising runs on it.
- Ported drawing is kept beside its original. Once accepted, the port should be the only owner.
- Old demos must keep running while they are branches of the living page, so they hold up its code.

## Plan

It replaces the first plan of eight commits. Each fault above becomes a test as it is fixed.

1. **Opening.** Files and layers fail alone; a load times out on no progress; no WebGPU says what to do.
2. **Going on.** A stopped GPU and a failing draw say so, once; Reset ends what is going on; the refused breath.
3. **Coming in.** Address, saved notes and settings: accepted, or said.
4. **The language.** Plants remembered, its tests in the gate, what is dropped or impossible refused.
5. **The trial** of values that vary.
6. **Speed.** The mountains' prototype and the mist, with a phone benchmark before and after.
7. **The live parts leave `src/landfall`;** then the rest of it is deleted, with the scripts and tests that name it.
8. **What the trial decides.** If it passes: the other layers of light, one at a time, then the shader language's trial.

Left out on purpose: one table of forms, and the kernel owning the shared numbers. Both would make the present shape
permanent just as the trial tests whether it is needed.

## Questions for Shawn

1. **May the scene language grow by one rule, "a value may vary", for the trial?** Recommended: yes.
2. **Delete the Landfall source that nothing builds from, once the live parts have moved?** The published page stays, and
   a git tag keeps the source. Recommended: yes.
3. **Freeze the Headland, the two Day & night scenes and Mountains as built pages?** They keep running and stop
   improving; each needs its own committed build. Recommended: yes, but only when the shader language's trial needs it.
4. **Should unticking "Reduce motion" override the phone's own setting?** Recommended: yes.
5. **Should a practice keep the screen awake?** Recommended: yes, until it ends or is paused.
