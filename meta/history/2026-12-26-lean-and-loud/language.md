# Language, Rust kernel, build tools: all findings (26 Dec 2026, at bf1fedfe)

Probes: `lang/repo/probe.mjs`, `probe3.mjs` (results `probe1.txt`, `probe3.txt`): each changes one thing in the estuary and compares
everything the page is given (land json, plants, rocks, words, people's colours, strokes). SILENT = accepted, nothing changed.
`probe2.mjs`: lines said to the running scene. `probe4.mjs`: plants laid against plants standing. `used.mjs`, `who.mjs`: what is bundled.

## A. Silent sites (27)
| # | What is accepted | Dropped at |
|---|---|---|
| 1-3 | matter on a range, a coast, a pin | nobody reads it; prelude.form pin, coast, range |
| 4 | matter on the world | the same |
| 5 | roughness and transmission of the ground's grass, rock, snow | scripts/arising-land.ts, `materials` (colour only) |
| 6 | a third layer on the ground | arising-land.ts line 126 |
| 7 | roughness of soil, pebbles | arising-land.ts `materials` (prelude admits it in a comment) |
| 8 | sky matter, horizon, zenith | written to json `materials.sky`; no reader in src/arising |
| 9 | layers on the sea or the river | arising-things.ts `water()` |
| 10-12 | meadow damping, lean, tuftWidth | written to json `meadow`; no reader. The estuary itself says the first two |
| 13-15 | roughness of grass, a flower, a plant | arising-land.ts `five`, `matter.color`; eval.ts endedOf (2008) |
| 16 | layers on a rock or round thing (even one that lets light through) | src/arising/drawn.ts:14-21 checks and copies only the top matter |
| 17 | a person's skin/clothes roughness, transmission, layers | scripts/arising-people.ts:335 |
| 18 | a form inside a rock, plant, person, words, seed | eval.ts:3196-3226, each `continue` |
| 19 | a form inside the `of` of a population | eval.ts:2542 membersOf |
| 20 | a form inside grass, river, range, a flower | eval.ts:3163-3192 |
| 21 | a second ground (`ground` in a scene is the scene's own, so only its pins are walked) | eval.ts:3246-3249 |
| 22 | a pin that is not the ground's | eval.ts:3246 |
| 23 | a part that is no object: text, number, matter, field, a list of rocks | eval.ts:3161 |
| 24 | an `input` added to a form that nothing reads (touched on a river, meadow, population; matter on a person, plant) | eval.ts:749 |
| 25 | plants the ground refuses: 3,475 of 13,031 in the estuary | src/arising/standing.ts:33 |
| 26 | a population with no place at all | json gets an empty list |
| 27 | windFrom does not move the snow's drifts: the bearing is typed in Rust | crates/arising/src/land.rs:42 LAND_WIND |

Not silent, contrary to what one may expect: matter on words with layers or transmission (refused), a transmitting rock (refused),
second ocean/sky/weather/river part (refused by the build), a pin said to the running scene ("adds nothing that shows").
Rust `.ok()`, `unwrap_or`, `let _ =`: 0 real. coast.rs:104,128 and light.rs:224 are legitimate defaults. The asserts in expr/scalar are
programmer errors; no scene text reaches them (input.rs checks first). TS catches: every one rethrows or adds context.

## B. Loud, but useless or late
- `rivers = [a, b]` or `[]`: "Expected bump, found add" / "Expected trench, found add"; `masses = alpine.relief`: "Expected high, found
  sector"; own `output height`: "Expected trench, found flat". arising-land.ts expect() matches one exact tree, with no place and no advice.
- eyeHeight: the language takes 0.1..1000 m (eval.ts:3030); the page throws unless it is 1.7 (mountains.js:128, radial.rs:10). By reading.

## C. Can go now
See the report. Landfall-only code inside modules Arising imports, by bundle share: field.ts ~665, trees.ts ~1,150.

## D. One hash, six writings
hash.ts (TS and GLSL), noise.js, shaping-wgsl.js:259, cover.rs:12, cover.wgsl:20. A second, different one: expr's Hash (scalar.rs:93,
lower.rs:78). The shaping of land: field.ts (CPU) and shaping-wgsl.js (357 lines, "ported from field.ts").

## E. Speed
- First reading of the scene in the worker: 1.0 s on this Mac, once, at the first line said. About 0.58 s of it is field.ts working out
  the heights under the pins, which bellstone-estuary.json already holds and the reader only compares.
- Each later line: 43 to 54 ms. Re-reading: evaluate 15 ms + worldOf 15 ms.
- reader-worker.js is 224 KB; about 30 KB is Landfall shader text it can't use (trees.ts imports shaders.ts, water.ts, gl.ts, wind.ts).
