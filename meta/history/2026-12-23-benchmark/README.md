# Handoff, 2026-12-23 (afternoon): the phone benchmark, and the Eye from 15.6 to 9.5 ms

**Start here:** this file, then "Next" below. The previous handoff (2026-12-23-grass) is done through its item 1;
its items 2–5 are below where still open.

## What is live (main, 084c2ed8 and after)

- **The phone benchmark.** Open the Eye with `?eye&benchmark` (the one key; `?test`, `?bench`, `?replay` are gone;
  `window.arising.benchmark`). It takes about 23 s on desktop, under 30 s on Shawn's iPhone, with controls locked, a
  Stop, the screen kept awake, and it stops if the page is hidden. Switches are compile-time pictures built before the
  first timed row, so the shipped WGSL is what is timed. Rows run forward then reversed (ABBA) against heat. Rows with
  the blades off draw the picture ×3 a frame and report ÷3: **a lightly loaded phone GPU drops its clock** and its
  numbers turn bimodal and wrong (cost us two rounds). Views: normal 78°, canvas 78°, zoom on a far hill (5°), sun
  (pitch 61), feet (pitch −80).
- **Copy report** (copy icon at the end of a run, and in the menu beside Reload; checkmark for 1.5 s on success):
  build, device, scene, full view, LOAD (Frame Pressure's six loads, frames drawn in the last 2 s, renderer counters),
  VIEW STILL FOR (each axis and how long it has been unchanged), the benchmark's time, and every message. Shawn pastes
  it into the chat; that is how phone data reaches us.
- **One status bar** (#status) for running, done and failed: one short line, ghost copy icon, ghost ×. Every failure's
  full error goes to Messages. The error badge is on the Messages button (red, white ring, dark outer ring).
- **Frame Pressure colour** is continuous over 0–200% in OKLab: green, yellow, orange, red, light purple, deep purple.
- **The Orient button** is Shawn's Orientation instrument (meta/design/orientation.md): obsidian disc, day ring, year
  ring, red north triangle. The name stays "Orient" (his decision).
- **Orin's four** are done: `point()`, the `hits` prepass, `compile` takes any `Values`, numbers in Messages.

## The Eye's cost on Shawn's iPhone (1179×2013, GPU ms; budget 16.7)

| view | morning | now |
|---|---|---|
| normal 78° | 15.6 | 9.5 |
| zoom on far hill 5° | 22.2 | 14.0 (CPU listing then held it at 45 fps; fixed since, not yet measured on the phone) |
| feet −80° | – | 9.3 |
| sun 61°, still | 12.6 every frame | no frames |
| 24 h relight | 19.0 | 8.2 |

Normal view, one frame: free 7.2, finding where rays hit the land 3.6, blades 3.1, the picture 2.3, grass/wind/wave
code 0.4, depth write 0.2. The "unexplained 2.7 ms" was the light-load clock drop, not work.

What did it, in order: blades the hand-off had already faded were still listed (aff65d2d); far cells listed by their
real screen area, which also fixed hills above the eye thinned to soil (69c6963e); far cells split into the sub-blocks
the screen shows (09b29301); the frustum test was missing for the near rings (5665152f); no frames when no land is in
view (55db2c7d); far blocks' terrain cached between listings (85a9edf6). The far hill's straight lines were the shading
slope being constant per polar grid cell (5e6a6f73, 15f67adf).

## Next, in order

1. **The grass's colour still changes with zoom.** The middle-zoom dip is fixed (3fce6af9): the blades leave gaps
   (about 0.5 a pixel) and the mean was reduced under them, so the gaps showed dark ground shade; the mean now keeps
   the stand's whole cover. `node scripts/arising-zoom.ts` (new; one patch at each fov, its colour as a share of the
   narrowest) at Shawn's hill, phone size: before 0.92 (fov 6), 0.72 (9), 0.60 (12.2), 0.55 (15), 0.76 (25), 0.81 (40);
   after 0.94, 0.85, 0.81, 0.79, 0.77, 0.76. Still fails at --tol 0.08: the mean is ~20% darker than the blades' own
   look. Make the mean match the zoomed-in (light) look (memory "Meadow colour by zoom"); run arising-zoom.ts on every
   meadow change. Fov 12.2 also costs 26 ms GPU on desktop; split it.
2. **A phone run** of `?eye&benchmark` on the latest build, to confirm the CPU fix at the zoom and the darkening fix.
3. **Redraw only what wind moves.** Looking at grass, the page draws every frame while still. Tiles holding blades,
   the stand's mean or water redraw on the wind's clock; the rest keeps the last frame. Needs a retained picture
   (~20 MB on the phone) and per-tile passes: a new mechanism, so orin reviews the design first.
4. **Finding where rays hit the land** is now the largest GPU part (3.6 ms normal, more at the zoom).
5. From the morning handoff, still open: the brown streaks in the middle-distance grass; the brighter band ~3 m out;
   Landfall's seed heads, flowers and blade table not ported; the menu name; the design document's pages for grass,
   wind and waves; republishing the design artifact (91090208-371e-4583-a149-f3dd0e89ef0e).

## Lessons

- **Get the phone's own numbers, through Copy report.** Desktop ratios misled again (desktop GPU idles its clock too).
- **A switch must remove work, and be compiled out**, or it measures nothing, or changes the shipped shader.
- **Builders that run long jobs poll with long sleeps**; tell them to run the benchmark in the foreground and wait on
  the status text (the command is in this session's commits and briefs).
- **Parallel builders on the same files need a worktree** (one did; the other broke the benchmark by a merge that
  dropped a line, 6829ec70).

## The session's cost

Builders and reviewers are in meta/tokens.md. The designer's row: ask Shawn for `/usage`.
