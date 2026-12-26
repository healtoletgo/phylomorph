# Lean and loud: Arising against “Form, shape, matter” and its plan

2026-12-26, on `bf1fedfe`. Three fresh Orins read the code (language and Rust, graphics, the rest of the viewer); Claude took the plan
and the measurements, and checked the main claims. Read-only. Their full lists: [language](language.md), [graphics](graphics.md),
[viewer](viewer.md). “Estimate” means judgment. Nothing here was measured on the iPhone.

**Verdict.** The direction is right; the plan isn't ready. Its size target can't be reached with today's features, its trial tests the
easy case, and moving forms to a new kernel does not by itself make the picture faster. Errors ENTANGLED · Speed DRIFTING · Size
ENTANGLED.

**What holds the vision back most:** each kind of form is handled again by each mechanism, so what one says of a form reaches
the picture only where somebody wired that pair, and is dropped without a word elsewhere.

## The page's numbers, tested

| The page says | Found |
|---|---|
| about 40,300 lines | right for what it counts. It leaves out shared code from `src/landfall`, `src/ink`, `src/sound` and `src/phylomorph`: 4,300 to 7,700 lines, by two estimates. The start is about 45,000 to 48,000 |
| 5,395 graphics lines by hand | about 5,900: `scripts/vision.ts` counts only tagged templates |
| under 12,000 after | not with today's features. Added up by part, about 32,000 (estimate, below) |
| kernel and evaluator under 3,000 | no: parser, core, units, built-ins and expressions are about 3,900 before any shape. 4,000 to 4,500 |
| three systems say computation | five: also `src/landfall/field.ts` and its port by hand, `shaping-wgsl.js` |

| Part | Now | After (estimate) |
|---|---|---|
| Behaviour: gestures, conversation, scores, sound's controls, becoming, assembly, benchmark | 13,100 | 9,800 |
| Drawing layers' JS (the least certain) | 7,900 | 4,500 |
| Graphics programs | 5,900 | 4,900 |
| Rust | 6,000 | 3,500 |
| The language | 4,500 | 3,000 |
| Scene and library | 1,600 | 1,600 |
| Build tools | 1,600 | 1,000 |
| Shared older code | 4,300 to 7,700 | 3,500 |

## Speed: where a frame goes

`npm run bench`, this Mac, 1179 × 2013, turning at 78°, 8.55 ms: blades and flowers 3.6; no switch of its own, probably land, sky and light,
2.1; plants 0.9; grass in the ground 0.8; clouds 0.75; rocks, stones, water and people together 0.4. The last iPhone runs (24 December, older builds)
have the same leaders. So moving rocks and people makes the code simpler and the picture no faster.

## Findings, by what they cost a person

1. **What a person added can be lost.** `kept.js:22-39`, `saying-parts.js:40`: a list that can't be read counts as empty, and the next
   line said is written over it. Checked by reading; reproduced by the reviewer. +8 lines.
2. **27 things are accepted and never drawn** ([language](language.md)). Nearly all of “Found along the way” is real. New: a sky's
   horizon and zenith, the meadow's `damping`, `lean` and `tuftWidth` (the estuary itself says the first two), any `input` nobody reads. One
   mechanism mends them: note which members the page's data reads, and refuse a written one that nobody read. About +60 lines.
3. **A message vanishes.** `messages.js:72-77` leaves the label in `seen`, so its next `message()` takes out the newest, unrelated
   one (`splice(-1, 1)`). Checked. +1.
4. **The ground reads one shape only.** `arising-land.ts:30-80` matches one exact tree: a second river stops the build with
   “Expected bump, found add”, no place and no advice. The strongest case for the kernel, and the page doesn't mention it.
5. **While an error repeats, its bar is rebuilt each time** (`viewer.js:918-940`), so Copy can't be pressed. By reading. +4.
6. **Sound can stop, a person can stand still all visit, and an added thing can wait for ever,** with little or nothing said
   (`sounds.js:84`, `mountains.js:349`, `viewer.js:772`). By reading.
7. **Every leaf in view is lit again for every picture** while the wind blows (`plants.js`, `lit_cs`), though its light changes with
   the hour. Not timed: measure on the phone before changing it.
8. **The page loads the old ink renderer's shader text,** 64 of 662 KB of its largest script, which nothing there can run. It seems
   to come in with one list of paper colours (`papers.ts`).
9. **At rest:** 8 times a second all 13,397 forms are listed to find the one that answers a touch, 0.23 ms each time (`mountains.js:473`).

**Can go now, no choice needed:** about 330 lines: dead blade variants, unread fields and small duplicates, about 210; the scene's
values written in seven places, about 120 (the wind goes to 60 m/s in the language and 25 on the slider).
**With Shawn's yes:** about 3,200 by the language review's count, by freezing the old Arising scenes and Landfall as built pages.

## The plan, tested

- **The four steps hold for solid forms only.** Clouds have their own light, mist is an interval, a halo has no spot, becoming takes
  its colours from the finished picture, and far leaves and blades are lit by piece or corner, not by spot.
- **Rate is missing.** Each value needs one: once, by hour, by picture, by piece, by corner, by pixel. It decides the speed.
- **A fifth step is missing:** exposure and the screen's curve, done today inside some 15 programs. One shared halo needs the light
  before that curve, which changes how leaf edges, mist and clouds blend. That conflicts with “no visible difference”.
- **The kernel has a start already.** `crates/arising/src/expr.rs` and `lower.rs` fold what is known, split by rate and write
  both graphics and processor code. They lack loops, more rates, texture reads and a way in from the language (`later.ts`,
  `worked()`). A fresh kernel would be a sixth system.
- **The limits.** “No visible difference” can be measured for still views: with motion reduced, two views came out the same twice
  (`shot`, then `scripts/reference.ts diff`). Moving grass can't be measured so. “No slower” can't be judged yet: the benchmark
  doesn't time the seed, words, moon or a person's lines, and there is no recent iPhone run.
- **Behaviour has no step,** and is the largest part. Adding, touching, becoming and attending each know kinds of form by name.
  `shownAs` (`becoming.js:307`) already works from regions and knows none.

## The changed plan

| Step | What | Done when |
|---|---|---|
| 0. Clear the ground | Mend findings 1 to 3 and 5. Refuse what isn't drawn. Take out what is dead. Freeze Landfall and the old scenes (with a yes) | Nothing said is dropped without a word |
| 1. One list of forms | Every form gives its regions. Touch, attention, becoming and finding room use them. No new kernel or shader. About 200 lines fewer (estimate) | One can touch or attend to the river, a hill or one birch |
| 2. Set the bar | An iPhone run; the missing forms timed; still views kept to compare with | Any change can be held against it |
| 3. The trial | **One birch in the wind, near to far**, its matter said in the language and reaching the graphics chip through `expr.rs`. Then gold lines on it, then on a rock and a person. Then mist | As fast on the iPhone, the same in the still views, right in motion, less code. A second miss ends it |
| 4. Move the forms | Dearest first: light, meadow and plants, land (with a second river), sky and air, water. Rocks and people when convenient | The old way is deleted in each move |
| 5. Delete the rest | | One of everything |

**Speed needs its own work** beside this: the Eye never moves, and much is worked out again as if it did.

## Not checked

The iPhone; moving pictures; `bending.js`, night, attention, falling and airborne were read in part; the vision's probes were not
rerun, so it isn't scored again.
