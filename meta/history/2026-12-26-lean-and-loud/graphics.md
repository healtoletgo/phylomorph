# Graphics programs and drawing code: full findings (read-only, 2026-12-26)

Scripts used, same folder: inv.mjs (WGSL inventory, inv.txt), emit.mjs (what Rust emits), probe.ts (what the language accepts), list.mjs (plant listing time).

## Counts
- WGSL by hand: 5,933 non-blank lines by my count, not 5,395. scripts/vision.ts:124 counts only templates tagged `/* wgsl */`, so it misses radial.js (199), shaping-wgsl.js (323), field.js (10).
- Rust emits: picture 2,260 lines, light prelude 943, blades 1,481, land 431, hits 82 (these include the .wgsl files).
- 48 async pipeline call sites; no synchronous pipeline creation; every module goes through gpu.js compileWGSL.

## WGSL by family: now, my estimate after (estimates)
| family | now | after |
|---|---|---|
| plants, bark, their shade | 848 | 620 |
| grass, flowers, seed heads | 743 | 600 |
| land, shaping, grid, cover | 884 | 800 |
| rocks, stones, words, bending | 571 | 380 |
| seed | 243 | 130 |
| clouds, night, moons | 763 | 720 |
| water, mirror | 647 | 590 |
| people, within, breathing, footprints, attention | 407 | 300 |
| light, shadow, mist, ring, noise, depth | 433 | 380 |
| falling, airborne, becoming, look | 379 | 340 |
| total | 5,918 | about 4,860 |

## Matter said and not drawn (silent)
- sky horizon, zenith: read by eval.ts:3292, written by arising-land.ts:168, read by nothing; day.rs:172-173 has its own constants. Probe: a red horizon is accepted.
- person skin, clothes: arising-people.ts:335 takes colour alone; people.js uses fixed wrap. Probe: transmission 0.9 and roughness 0 accepted.
- land, rock face, snow: arising-land.ts:159-162 colour alone. Probe: snow with roughness 1 and transmission 0.9 accepted.
- soil, pebbles: colour alone (roughness; transmission is refused by eval.ts bareIn). stones.js fixes its own variance.
- plants: drawn.ts plantDrawn drops roughness of foliage, bark, autumn, plume.
- grass and flowers: roughness (prelude.form:137 admits flowers).
- grass tuftWidth, damping, lean: written by arising-land.ts, read by nothing in src/arising.
- materials.water: written, never read (the water's own comes through things.json).
Loud already: rocks and letters refuse transmission.

## True copies (a change to one is always a change to the other)
- packLight/unpackLight blades.wgsl:72-81 and paintIn/paintOut plants-wgsl.js:153-161 (same format; the clamp differs).
- Octahedral packing three times: plants-wgsl.js:169-179, plants-wgsl.js:237 (unpacked), bending.js:33-44.
- The polar grid lookup: shadow.wgsl:6, cover.wgsl:5, water-wgsl.js:54-66, rocks.js:87, mist.js:40, mirror.js:31 and MIRRORED mirrorAt, shadow.js groundOf/onMap, radial.js; on the CPU blades.js groundAt and ground.js.
- blades.js projector (CPU) and project_evaluate and lens.js project: one lens, three times.
- The meadow's far colour: mirror.js:98 against grass.rs.
- Full-screen triangle, 13 times. `north`, 5 identical (bending, rocks, stones, water, words).
- The "far side is not seen" nudge of the normal: rocks, stones, people, words, water (bending not read to its end).
- Sixteen hidden-lens or format repeats: every layer builds a Map of pipelines by format, though draw.js:63-64 has one format.
- Hashes: noise.js mix32, cover.wgsl coverHash, blades.wgsl pcg, fract(sin) in becoming.js:36 and people.js:93. These only LOOK alike: changing one moves plants, blades or edges.

## Look alike, not copies
- grass light (meadowLit), leaf light (lightAt + leafSeen), skin wrap (person_fs), rough rock (litRough), seed leaf (leaf_fs), clouds (litBy): all start from direct_evaluate and fill_evaluate except clouds.
- The four shadow casters: crown veil, half ellipsoid, letters, person depth picture. Different shapes, one map.

## Dead now
- Blade shader variants and limitRings: mountains.js:41, 47-76, 575-581; draw.js:477-480; blades.js:593-597 parts, 727-744. No caller in src/arising, scripts, tests, design. About 85 lines.
- JSON fields nobody reads (see above), about 10 lines.
- Four older scenes: field.js, coast.js, half of runtime.js, the field branches of draw.js, scene entries: about 320 JS lines; Rust coast.rs and ridge.rs 653 lines and part of others (Rust not checked by me). home.ts:16-18 and tour.ts:34 link them, so freeze a build first (project rule).
- No WGSL function is uncalled (inv.mjs, by name).

## Not checked
- Whether `lit` can outgrow the default 128 MB storage binding: createDraw asks for no higher limits (draw.js:20). Unverified.
- bending.js past line 175, night.js, breathing.js, walking.js, attention.js, falling.js, airborne.js: read by grep only.
- No GPU time was measured.
