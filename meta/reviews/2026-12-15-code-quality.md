# Landfall code quality: ten spot checks (2026-12-15)

Shawn asked: "a lot of code is just lots and lots of lines of really complicated stuff. Could things be simplified, refactored, or made more intuitive?"
Method: spot checks, not an audit. Most-touched files by `git log -n 150`: scene.ts 35, populations.ts 31, main.ts 26, shaders.ts 20, field.ts 10, gl.ts 9, form/eval.ts 7. Line numbers drift; grep the name.
Every proposal says whether it changes pixels or per-frame cost. "Pixels: none, cost: none" means a pure TS or text move, proven by the build plus the pixel diff the grass rewrite already uses.

Short answer: yes. The code is not badly written; it is dense in three specific ways (one-line essays, closures over shared lets, GLSL as one-line strings) and all three are cheap to fix without touching a pixel. The inner maths is mostly fine and should be left alone.

## The samples

### 1. main.ts:128-1145, `boot()` (1017 lines, one function)
Does: builds the whole page (spine, source box, instruments, bench, drag, selection, frame loop).
Hard: about 91 `const`/`let` at function scope, 25 of them `let` (`lost`, `text`, `parts`, `views`, `placed`, `diags`, `stale`, `drag`, `lap`, `densityHeld`, ...), read and written by closures hundreds of lines apart. `onSource`/`onParts`/`onDrag` are reassigned later (`onDrag = () => {...afterDrag...}`), so what a call does depends on what ran before it. Nothing can be tested or read in isolation.
Proposal: split by concern into factories that take what they need and return a small object; `boot` only wires them. Order: bench (about 150 lines, self-contained, reads `spine` and `view`), then the source/text state (`tryText`, `diags`, `stale`, `lastWorld`), then the drag.
```ts
// before: runBench closes over view, when, selected, densityHeld, bench, benchBtn, spine ...
// after
const bench = createBench({ spine, getView: () => view, hold: (d) => (densityHeld = d), say });
const source = createSource({ spine, evaluate, onChange: () => repaint() }); // owns text, diags, stale, lastWorld
```
Pixels: none. Cost: none (called per event, not per frame). This is the biggest readability win in the project.

### 2. main.ts:632, :724, :931, :1095 (lines of 285-417 characters)
Does: bench and drag readouts as one template literal.
Hard: `paintDrag` is one 417-character line with 9 interpolations and a nested call; a mistake is invisible.
Proposal: build the readout from a labelled list.
```ts
const f = (x: number) => x.toFixed(1);
const parts = [`median ${f(d.medianMs)} ms`, `worst ${f(Math.max(...d.ms))}`,
  `check ${f(d.split.check)}`, `renderer ${f(d.split.set)}`, `frame ${f(d.split.draw)}`];
dragLine.textContent = `Handle drag: ${d.moves} moves, ${parts.join(', ')}`;
```
Pixels: none (debug text). Cost: none.

### 3. main.ts:150-210, `tryText` (rebuild on an edit)
Does: evaluates text, hands the world to the renderer, restores the last good world on failure.
Hard: three clocks in one body (check, set, draw laps), two `try` blocks that each repeat `diags = ...; stale = true; onSource(); return false`, and the success path mutates eight outer variables in a row. The error handling itself is good and follows the standing rule (every catch records and says what was kept); keep that.
Proposal: one local `reject(why, e)` for the repeated tail, and one `commit(built, t)` for the success mutations, so the two paths read as two lines each.
Pixels: none. Cost: none.

### 4. scene.ts:432-470, `Spine.groundRows` (a measuring tool in the renderer class)
Does: finds where the ground meets each screen row, by sweeping a log grid of distances and a horizon test.
Hard: an unlabelled measuring tool sits inside a class of about 60 fields; magic numbers `0.5`, `9000`, `1.004` (the sweep's start, end, step); a one-letter `v`/`dot`/`dl` set; `basisOf` is a third copy of the camera basis (see pattern 6). The review already plans to move measuring to scripts (item 5), so this goes with the Spine split.
Proposal: when it moves, name the sweep: `const SWEEP = { from: 0.5, to: 9000, ratio: 1.004 }` and take `basis` from a shared camera module.
Pixels: none. Cost: none (never drawn).

### 5. scene.ts:99-107 and 109-120, `packMatter` and `GrassDraw`
Does: lays a material out as numbers in a texture; describes one grass draw.
Hard: `packMatter` is a good function with a 250-character doc comment carrying the whole layout (colour, roughness, transmission, layer count, then per layer). The layout also lives in GLSL, so it is two places that must agree. `GrassDraw` has trailing comments as essays and fields without units.
Proposal: for `packMatter`, put the layout in one exported const (`MATTER = { own: 5, layerHead: 3 }`) that both the packer and the GLSL `#define`s read. `GrassDraw` is inside the planned grass rewrite; note only.
Pixels: none. Cost: none.

### 6. field.ts:667-690, `make()` (argument checking for every field kind)
Does: validates the constants of a field node by kind.
Hard: the clearest "hard because of a nested ternary" in the sample. A four-level ternary decides validity, repeats the list `shore|ridge|inland|trench` three times (once negated), and builds the error message with another ternary on the same list. Adding a kind means editing three places.
Proposal: give each native a `shape` (data) and one check function.
```ts
const SHAPES = { shore: {head: SHORE_HEAD, knots: 2}, ridge: {head: 3, knots: 2},
  inland: {...}, trench: {head: TRENCH_HEAD, stride: TRENCH_STRIDE}, add: {fixed: 0} };
function badCount(kind, k): string | null { /* one if per shape; returns the message */ }
```
Pixels: none. Cost: none (build time of a field only). Highly testable.

### 7. field.ts:956-980 `evalField` and 1100-1250 `lower()` (the DAG to GLSL)
Does: the CPU body of a field with a memo; the lowering to GLSL with store and tail parts.
Hard: `evalField` is fine (a memo with a size cap, 20 lines, named constants). `lower()` is a closure `go` with a fourth-level mutable state (`constants`, `defs`, `passes`, `waters`, `flows`, `id`) all pushed from inside; and `ball_glsl` writes GLSL with `${up ? 'max(...)' : 'min(...)'}` splices. It is dense but its comment states the additive rule well.
Proposal: leave the algorithm. Only extract `go`'s `add` and `pass` branches into named inner functions (`lowerAdd`, `lowerPass`) and collect the pushes into one `out` object so the mutated state is one name. GLSL splices stay as they are.
Pixels: none (diff the emitted GLSL string before and after; it must be byte-identical). Cost: none.

### 8. form/eval.ts:348-470, `evalExpr` (159 lines, one switch)
Does: evaluates the scene language.
Hard: mostly fine. A switch over expression kinds is the right shape for an interpreter. The only weight is the error calls: `fail('code', span, 'message', 'hint')` repeated inline with 4-6 lines of formatting each, so the logic is buried in prose. The messages are the project's standing "expected error" form and are good.
Proposal: for the long ones (`polar`, `derive`, `index`) lift the check into a named helper (`wholeIndex(l, i, e)`, `onePlace(iv, what, span)`) so each `case` is three lines. The `polar` helper `one` is already a closure; move it out.
Pixels: none. Cost: none. Low priority; this file is dense but fine.

### 9. populations.ts (826 lines; 16 `/* glsl */` strings) and shaders.ts:1-40
Does: the CPU and GPU of rocks, trees, grass, the grid reads.
Hard: GLSL is written as dense one-line functions with trailing `//` comments on the same line (shaders.ts:13-33, 90-200 characters wide), `gridRead` and `gridRead4` are copy-paste of one another (only `float` against `vec4`), and `hash` is defined five times (populations.ts:30, tiles.ts:56, water.ts:15 and 17, plus a CPU one at populations.ts:537) with two different algorithms (sine hash against Dave Hoskins' `fract(p.xyx*0.1031)`).
Proposal: one `HASH_GLSL` chunk in shaders.ts that every program imports; `gridRead4` defined once and `gridRead` as `gridRead4(...).r`. The shader compiler inlines the call, so the GPU cost does not change.
Pixels: **none only if each program keeps the hash it has now** (patterns that use `wsH` against `wvH` would move). Name them (`hashSine`, `hashFract`) and share the text; do not merge the algorithms without a pixel diff. Shawn's 2026-12-15 answer 3 ("a new hash may change patterns provided independent phenomena draw from independent streams") is the permission for a later merge. Cost: none.

### 10. water.ts:44-60 (and :105, :156 of 200+ characters), wind waves GLSL
Does: the Phillips-style wind sea, five waves, roughness for what is dropped.
Hard: formulas with magic numbers and no names (`33.0 * pow(wind, 1.25)`, `0.035 + 0.0045 U`, `0.09 U U`, `0.9 * sin(k * 0.21 * c ...)`, `6.2832`), all fine as physics but unreadable as a reader's first look. The band-to-roughness pattern here is what the review wants the grass to copy, and it reads well.
Proposal: do not restructure. Give the constants `#define`s with a unit in the name (`WIND_TO_SPEED 33.0`, `TWO_PI`), and split the 400-character header comment on :105 to its own lines. GLSL `#define` or `const float` costs nothing at run time.
Pixels: none. Cost: none.

### 11. select.ts:115-150 and tiles.ts (checked, mostly fine)
`planeAt` rebuilds the camera basis by hand (also in `project`, and in scene.ts `basisOf`: three copies). Proposal: one `cameraBasis(yaw, pitch)` in a small camera.ts. Pixels and cost: none.
`tiles.ts` is a good example of what the others should look like: named constants with units and reasons (`MAX_DT`, `FROUDE`, `CLUSTER`, `MARGIN`), a header that says what it is, small functions. Its 7-line header comment is long but each line is one fact. Leave it alone.

## Patterns that recur

| # | Pattern | How widespread | One rule going forward |
|---|---|---|---|
| 1 | God closure or class: one function or class owns many mutable lets (`boot` 91 consts, 25 lets; `Spine` about 60 fields) | 2 biggest files; main.ts and scene.ts are 2 of the 3 most-touched | A function over 150 lines or with more than 8 mutable lets is split by concern before the next feature lands in it. |
| 2 | One-line essays: comments and template literals of 200-400 characters | 238 source lines over 160 characters; 33 over 200 (main.ts 11, populations.ts 10, tiles.ts 6, sky.ts 5, field.ts 5); 16 comment lines over 230 | A comment wraps at 120 and says one thing. A long fact goes above the line, not after it. Biome's line width does not wrap comments, so add a lint for it. |
| 3 | GLSL as one-line fragments in template strings, no shared chunks | 22 `/* glsl */` strings (populations.ts 16, shaders.ts 4, field.ts 1, water.ts 1), 5 hash copies, `gridRead` and `gridRead4` duplicated, camera basis in 3 places | Anything defined twice moves to one named chunk; GLSL constants get names and units; a shader line holds one statement. |
| 4 | Nested ternaries and repeated kind lists in validity checks | field.ts `make()` (worst); few elsewhere | Data tables for per-kind facts; one check function; no ternary nested more than one level. |
| 5 | Magic numbers without names | `groundRows` (0.5, 9000, 1.004), water.ts wind fit, `inside` slack 0.75 in grassCells, `STEM_PX` style constants only in some files | A number that is a threshold, a size or a rate gets a named const with its unit; tiles.ts is the model. |
| 6 | Copy-paste of small maths | camera basis x3, bilinear x2, hash x5 | Third copy means extract. |
| 7 | Prose inside error calls hiding the logic (eval.ts) | form/eval.ts, mostly | Fine as it is (they are the user-facing messages); lift only the checks, never shorten the words. |

## Where it is dense but fine
- tiles.ts: named constants, a small function each, a header that says what it is.
- field.ts `evalField` and the memo: short, bounded, commented.
- eval.ts `evalExpr`: a switch is the right shape for an interpreter.
- The error handling in `tryText` and `boot` follows the project rule (nothing swallowed); keep it when splitting.
- The band-to-roughness structure in water.ts: the model for the grass rewrite.

## Skipped, already planned
The grass (populations.ts grassCells, bladepool.ts, scene.ts GrassDraw and the blade pool), the Spine split, the CPU bodies: item 1, 2, 5 of meta/design/landfall-review-2026-12-15.md. `grassCells` has the same ailments (112 lines, 8 params, magic 0.75, 8-sample wedge loop); note for the brief.

## Suggested order (each one change, one commit; none touches the look)
1. Extract the bench from `boot()` and the readout lines (samples 1 and 2). Biggest relief, no risk.
2. Shared chunks: camera basis, `gridRead4`, named hashes (samples 9 and 11). Check: emitted GLSL diff and the zoom sweep.
3. `make()` as a table (sample 6). Check: field tests.
4. A lint for comment and line width (pattern 2), so it stays fixed.
Speed: none of these touches the frame loop; items 2's GLSL changes are text moves the compiler inlines. Checks: `npm run quick`, plus the pixel diff for item 2.
