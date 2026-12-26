# Map of the frozen parts

What `CLAUDE.md` used to say about everything that isn't Arising, kept for whoever has to open it again (moved here
2026-12-25). Landfall, Bedrock and the older demos are frozen: they stay published and nobody works on them. **Their sources, scripts and
tests are in `archive/2026-12-26-demos/`**, at the paths below; nothing builds or tests them there. The language Arising uses is its
own copy, `src/language/`. Line numbers have drifted; search for the name.

**Every historic demo must keep running** (2026-12-21). A demo whose source no longer builds it right is frozen: its last working build is committed as it was, with the commit named at the top of its index.html (`scene.html`, `water/`, `water2/`, `water-pool/`, `terrain-first/`, `landfall-first/` in docs/phylomorph). Arising's own retired scenes (First light, Two moons, Invisible Mountain) are not kept on the site, only in git at 1fdb0990 (Shawn, 2026-12-23). When a change breaks an old demo, freeze it; add any new demo to `DEMOS` in `design/home.ts`.

**Since 2026-12-26 all of them are frozen so,** at commit 2639b971: Bedrock, Terrain, the coastal world, the seven ink pages, and Arising's own
first scenes at `/arising-first/`. Nothing builds them, and the scripts that did are in git there. Their sources are read by nothing
that is published; take a copy of what is useful.

Bedrock's unfinished grass shader is on the branch `bedrock-grass-wip`; its smoke test is `npm run smoke -- --only bedrock`.
Landfall was written again from scratch in December 2026 (`meta/design/landfall-next.md`). The first one is in
`archive/landfall-v1/`, and `/landfall/next/` redirects.

## Commands

| Command | What | Time |
|---|---|---|
| `npm test` | Landfall's tests (tests/landfall*.test.ts) | ~3 s |
| `node scripts/landfall-seams.ts --out /abs/prefix [--sweep 60,30,15,8,5] [--dist 12,30,75]` | Landfall's seam check: per hand-off distance, OKLab L/a/b, contrast and detail of a narrow band just inside and just outside, and their differences, at each fov (a line that moves with zoom is a footprint threshold); bands across a ridge's edge read as false seams, so look at the picture too | ~6 s per fov |
| `node scripts/landfall-zoom.ts [--tilts -6,2,6] [--fovs 9,15,25,40,50] [--leave blades] [--tol 0.08]` | Landfall's zoom sweep: one patch (a bearing and tilt) seen at each fov, its meadow's mean linear colour as a share of the narrowest's; a share off 1 is a representation whose colour changes with zoom; exit 1 past --tol. Run it on every change to the meadow | ~1.5 min |
| `npm run cost [-- --quick] [--shaders]` | Landfall only: GPU ms per frame (median, p10-p90) and by part, desktop and phone; --quick totals only; --shaders adds shader-edit rows | ~15 s (quick ~8 s) |

By hand, for the abandoned demos: `npm run test:demos`, `board-light`, `webkit`, `terrain-same`.

## Where things live
- `src/ink/`: the ink core (one face: index.ts). gl.ts renderer; scene.ts a scene on a canvas; drops.ts/field.ts the drops and their sums; verbs.ts, primitives.ts, movers.ts, time.ts change over time; divide.ts split/gather; material.ts palettes and materials; light.ts light model (pure; shader in gl.ts runs it); space.ts, camera.ts, size.ts depth, view, detail by size; places.ts, hit.ts, name.ts, states.ts, number.ts (one number per thing), occlusion.ts, frame.ts, bench.ts.
- `src/phylomorph/`: pages built on the core. scene.ts the evening scene (index/scene.html); main.ts its controls; home*.ts the home page examples; body.ts the person; land.ts ground form; nature.ts hills, water; plants.ts, growth.ts (@ts-nocheck, carried over) vegetation; lighting.ts, sky.ts.
- `src/landfall/`: Landfall, the rewrite from scratch at /landfall/ (design meta/design/landfall-next.md; nothing shared with src/phylomorph/*): field.ts (field DAG, natives, hashes, lowering to GLSL), cache.ts, grid.ts (the eye grid), gl.ts (checked GL, frame block, texture registry), scene.ts (bake, tail, draw), shadow.ts (the land's shadow map), world.ts, main.ts (the opening: `#loading` in index.html, then `spine.step` makes the world a little a frame, nearest first, and the fog lifts as far as `reach` says it is ready; `cameraTo`, `hold` and `holdDensity` clear the fog), follow.ts (a drag: each frame is drawn for where the finger will be when it is shown), loading.ts (the loading words, copied into the scene and dissolved in its fog), daynight.ts (the path of About → Day and night), water.ts (the water's light), waves.ts (its waves: one picture a frame), waters.ts (the waves each place makes, worked out once: the swell, rapids, standing waves behind rocks; nothing is simulated), mirror.ts (the land it mirrors, worked out once a place). trees.ts (the trees: eye-facing pieces of wood and foliage, sorted once a place, one representation at every zoom; their shade is the shadow map's third channel; ferns, shrubs and reeds too, each told by the prelude form it is made from). bark.ts (the bark's relief, two repeating pictures made once, lit by the frame). stones.ts (the small stones on bare ground and underfoot: one table the draw, the ground's shadows and the grass all read). `npm run cost` times it.
- `src/phylomorph/water/`: the water labs' source, no longer built (the published pages are frozen; Terrain dropped the river beds they need) (main.ts sheet and address, engine.ts GL, glsl.ts, current.ts, basins.ts, land.ts); its sheet is terrain/shell.ts, shared with Terrain's sheet.ts. Design: meta/design/water-lab.md.
- `src/phylomorph/studies/`: one page each (board, body, ink, land, plant) plus study.ts, studies.css.
- `src/engine`, `src/studio`: shared math/types, sky.
- `scripts/`: build.ts, shot.ts, ink-light.ts, board-light.ts (Chrome checks), ink-pages.ts, phylomorph*.ts.
- `docs/`: GitHub Pages. everything `npm run build` writes under docs/phylomorph (index.html and design/ from `design/`; looks, board, body, ink, land, mountains, plant as .html, .js and .js.map; the webmanifests; terrain/; terrain2/ the redirect to it) is GENERATED and gitignored, never hand-edited; the Pages workflow builds it. shot, smoke and the light checks need `npm run build` first (they say so when it is missing). Hand-written there: matter.html (the first design; design.html redirects), kernel.html, body.bin, img/, coastal/scene.html and coastal/v8/ (the V8 coastal world's originals, published unchanged and read at runtime by the /coastal/ viewer, whose index.html and main.js are generated). Other docs/ folders are other projects' pages; leave them.
- `tests/`, `meta/history/` (handoffs), `archive/`.

## Big files: read by range (line numbers drift; grep the name)
| src/ink/gl.ts (1862) | lines |
|---|---|
| types, constants, shared GLSL (hard) | 35-119 |
| field, piece, mesh, contour, surface shaders | 120-290 |
| lighting constants, FS_INK (the ink pass) | 289-620 |
| FS_LIGHT, Gl/Renderer/Shared interfaces | 620-715 |
| shared context, loss, waitFor, `renderer()` | 715-908 |
| `setUp`, `fieldSize`, `upload`, `boxOf` | 909-1152 |
| `drawGl` (the frame) | 1153-1472 |
| `drawMeshField`, `drawMesh`, cuts, lights, shadow | 1473-1720 |
| Canvas fallback | 1721-1862 |

| src/phylomorph/growth.ts (1582) | lines |
|---|---|
| helpers, colours, shapes | 1-195 |
| `leaf`, `blade`, `culm`, `head` | 196-565 |
| tufts, `drawSeedling`, `drawShrub` | 566-924 |
| bough: `boughFrame`, `drawBough` | 925-1220 |
| `drawFlower` | 1221-1376 |
| far rows, SHOPS, `record`, `growTree` | 1377-1582 |

- src/ink/scene.ts (825): types 28-134, loop 135-170, `scene()` 171-825.
- src/phylomorph/scene.ts (849): settings 60-135, forms/places 136-260, sky/sun/mist 229-400, body/playback 397-580, branch/clumps 613-692, enso 692-780, relight/page 780-849.

## Two rules in full

- Seamless hand-offs (Shawn, 2026-12-14): a phenomenon may change how it is drawn by scale (geometry near, shaded and animated surfaces between, colour far), but each way of drawing must itself change across its range so it looks like the distance it is drawn at, and at every hand-off distance both sides must look the same there (colour, contrast, detail, motion, light); overlap only blends two things that already match. Grass, water, rock, trees, everything. Check each hand-off by measuring narrow bands just inside and outside it, not by eye alone. A line that moves when the view zooms is usually a hard branch on the footprint.
- Ink does the least work: dividing and gathering go to the nearest place that keeps masses right, straight, no crossing (divide.ts, verbs).

## Lighting checks (Landfall)

- Hold the camera bearing, tilt, date, and time while sweeping zoom. Compare the
  same surfaces in each frame. Shawn reported that snow has good light and shade
  at the widest view and goes flat as soon as he zooms in.
- Preserve contrast across levels of detail. Check the ground normal, the rock
  and snow mix, and the light before and after the output transform to locate the
  change. The shared shading and the terrain cast-shadow pass are separate steps
  in `meta/design/lighting.md`. Keep frame cost at or below the baseline.
