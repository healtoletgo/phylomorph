# Phylomorph: map for builders

**Read the vision first:** `design/vision.ts`, published at `/vision/` (Shawn, 2026-12-24). It says what is being made and
how to tell whether a version is closer. Where an older page differs on what Phylomorph is for, the vision holds; the
parts it lists as Claude's are suggestions until Shawn keeps them.

**Judge every design and change by the five [principles](meta/principles.md)** and the full statement beneath them: simplicity, unity, expression, economy, integrity. They are not ranked: a conflict is decided by the purpose and by evidence. Nothing else restates them.

[Phylomorph — The experience](meta/design/experience.md) is the UX canon for all worlds and Arising studies.

**Phylomorph is a library** for building dreamlike experiences; its first app is Bell & Silence, and Arising is its laboratory (2026-12-21). Its foundation is forms, relationships and attention: there is no matter underneath, and ink is one look and one manner of change.

**The design document** is the primary description of Phylomorph: published at `/design/`, source in `design/` (one file per page in `design/pages/<id>.ts`, each a typed `Page` from `page.ts`; `pages.ts` lists them in order; `meta.ts` holds its words; `build.ts` validates, derives and renders, and prints every mistake as `file: what is wrong. Write instead: ...`; how to edit it: `design/README.md`). `design/shore.ts` is the site's world (the Living Shore: palette, banner, water, the page shell both pages render through; meta/design/shore.md). `design/home.ts` is the site's home page: Arising, the strip of every demo, the door to the document. `npm run build` writes both. The public Claude artifact is the same document: `npm run design -- <folder>` (node design/build.ts), then publish that folder. `design/test.js` is its self-test, run in the page.

**Every historic demo must keep running** (2026-12-21). A demo whose source no longer builds it right is frozen: its last working build is committed as it was, with the commit named at the top of its index.html (`scene.html`, `water/`, `water2/`, `water-pool/`, `terrain-first/`, `landfall-first/` in docs/phylomorph). Arising's own retired scenes (First light, Two moons, Invisible Mountain) are not kept on the site, only in git at 1fdb0990 (Shawn, 2026-12-23). When a change breaks an old demo, freeze it; add any new demo to `DEMOS` in `design/home.ts`.

**2026-12-19.** Arising is active in crates/arising and src/arising. Build with `npm run arising`. Bedrock is frozen and remains published. Its unfinished grass shader is preserved on branch `bedrock-grass-wip`.

See [the experiment sequence](meta/design/arising.md). Arising studies are views of one evolving system. Carry improvements back to every study that uses the same phenomenon. All skies share `Daylight` in `crates/arising/src/day.rs`. The controls supply the Sun's direction manually or from the ephemeris. Historical versions remain available through tags.

One language of ink and light (plants, landscape, human form), drawn in the browser. Node >= 22.18, TypeScript run directly.

**Since 2026-12-13 the work is Landfall (`/landfall/`, src/landfall/, meta/design/landfall-next.md); since 2026-12-14 the rewrite is the only Landfall (the first one is in archive/landfall-v1/; /landfall/next/ redirects); the older demos are abandoned, and `npm run quick` and the deploy check cover Landfall only.** **Designer, start here:** the latest file in `meta/history/` (the handoff), then this project's memory index (`~/.claude/projects/-Users-svincent-projects-phylomorph/memory/MEMORY.md`), then the one backlog, `meta/backlog.md`. Quick check `npm run quick`, full check `npm run check`, pictures `npm run shot` (table below). Tokens: log agents in `meta/tokens.md`.

Purpose: a representation of consciousness, in which worlds, bodies and thoughts arise, transform and dissolve. Judge every
design against meta/intention.md: the intentions, what is established, what is open, and where the code constrains it.

## Commands (idle machine)
| Command | What | Time |
|---|---|---|
| `npm run build` | src -> docs/phylomorph/*.html, *.js and source maps (esbuild, unminified) | ~1 s |
| `npm run typecheck` | `tsc --noEmit` | ~1 s |
| `npm run lint` / `npm run format` | biome check / check --write (`--error-on-warnings`) | ~1 s |
| `npm test` | Landfall's tests (tests/landfall*.test.ts) | ~3 s |
| `npm run quick` | the gate, run on every publish (pre-push): a HARD 10 s, killed at the limit. In parallel: typecheck, lint, Arising's tests (`npm run test:arising` and the Rust `npm run test:kernel`), and a build and smoke of every Arising scene in headless Chrome with WebGPU. Bedrock and Landfall are frozen. Bedrock smoke is opt-in via `npm run smoke -- --only bedrock` | ~4 s |
| `npm run smoke [-- --only terrain --no-tour]` | the smoke alone, on the last build (add `--build` to build first); `SMOKE_VERBOSE=1` times the tour | ~7 s |
| `node scripts/landfall-seams.ts --out /abs/prefix [--sweep 60,30,15,8,5] [--dist 12,30,75]` | Landfall's seam check: per hand-off distance, OKLab L/a/b, contrast and detail of a narrow band just inside and just outside, and their differences, at each fov (a line that moves with zoom is a footprint threshold); bands across a ridge's edge read as false seams, so look at the picture too | ~6 s per fov |
| `node scripts/landfall-zoom.ts [--tilts -6,2,6] [--fovs 9,15,25,40,50] [--leave blades] [--tol 0.08]` | Landfall's zoom sweep: one patch (a bearing and tilt) seen at each fov, its meadow's mean linear colour as a share of the narrowest's; a share off 1 is a representation whose colour changes with zoom; exit 1 past --tol. Run it on every change to the meadow | ~1.5 min |
| `npm run cost [-- --quick] [--shaders]` | Landfall only: GPU ms per frame (median, p10-p90) and by part, desktop and phone; --quick totals only; --shaders adds shader-edit rows | ~15 s (quick ~8 s) |
| `npm run bench [-- --size 1179x2013]` | the Eye's own benchmark on this desktop, at the iPhone's canvas size; prints the page's Copy report; exit 1 with the reason on any problem the page shows, a stopped run, a row with no GPU time or a failed probe. Run `npm run arising` and `npm run build` first | ~15 s |
| `npm run check` | the full check: build, typecheck, lint, clippy, Arising's and Landfall's tests, and the smoke of every page with a longer budget; runs every step, writes `.check-status` (pre-push warns when it failed or is 2 days old); never blocks a publish. The abandoned demos' checks are by hand: `npm run test:demos`, ink-light, board-light, webkit, terrain-same | ~15 s |
| `npm run shot -- land.html#turn=180 --out /abs/x.png [--el id] [--wait 3000] [--size 1400x900] [--dpr N] [--phone: 390x844, dpr 3, touch] [--js code] [--timeout 60000]` | picture of a built page; prints the path; kills Chrome at the timeout | ~4 s |
Build before shot. Never hand-roll Chrome or a server for a picture; use shot.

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

## Standing rules
- Errors: nothing swallowed, nothing hidden (global CLAUDE.md, "Errors"). In a page the boundary is its messages log (Terrain: `problem()` for a failure, `note()` for a fallback, both in problems.ts); in a script, stderr and a non-zero exit. No empty catch anywhere.
- No crossfades, no alpha soaks: transitions happen in the ink (its drops move, neck, merge, part).
- Seamless hand-offs (Shawn, 2026-12-14): a phenomenon may change how it is drawn by scale (geometry near, shaded and animated surfaces between, colour far), but each way of drawing must itself change across its range so it looks like the distance it is drawn at, and at every hand-off distance both sides must look the same there (colour, contrast, detail, motion, light); overlap only blends two things that already match. Grass, water, rock, trees, everything. Check each hand-off by measuring narrow bands just inside and outside it, not by eye alone. A line that moves when the view zooms is usually a hard branch on the footprint.
- Ink does the least work: dividing and gathering go to the nearest place that keeps masses right, straight, no crossing (divide.ts, verbs).
- One number per procedural thing, a sub-stream per part; light, air and time never change shape.
- Every property works on every kind of thing; no feature for one kind only.
- Plain words, ordinary industry names; do not rename public words, kinds or contracts silently. Read the design pages before renaming.
- Port the originals' drawing code, never approximate. Judge looks across all styles x day/night; never call a look beautiful.
- Never `git reset --hard` or discard uncommitted work; catch up with `git fetch && git rebase --autostash origin/main`. Once a change passes its check, commit and push to main without asking (Shawn, 2026-12-09: "yes, always"); say what went live.
- Commit messages: the global rule ("Commit messages tell the story" in ~/.claude/CLAUDE.md): what changed and why, ledger rows in the same commit as the work, a sourced Buddhist quote at the end.
- **Every job is prototype unless Shawn says "production"** (Shawn, 2026-12-15: rapid iteration, see changes quickly, fewest tokens). Prototype: build and `npm run quick`, one shot you have looked at, ~15 tool calls. No tests, no full check. Production: full `npm run check`, tests, the style x day/night composite.
- Keep loops fast: if a build or check passes its budget (build < 1 min, check < 2 min), say so and fix it first.
