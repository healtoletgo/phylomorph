# Review: Landfall's language, runtime and algorithms (Orin, 2026-12-13)

Read-only review of Form Language 0.2 as built (landfall/form/, v8.form), the seam (compile.ts, lower.ts) and Terrain's Land language (terrain/language.ts, migrate.ts), judged against intention.md, the handoff, landfall.md, engine-audit.md, round6-review.md and selection/.

**Architecture: DRIFTING. Language: ACCRETING.** Form's evaluator is a real kernel: lazy members, per-output dependencies, `self`, derivation. But the expressive power lives in a second language underneath it, which the catalog hides behind 26 named special cases.

## 1. Two languages where there should be one

Yes, there are two. **Form** is a prototype and part language for documents. **Land** is a combinator algebra over height fields (`source`, `filter` and `merge`, with `with` nesting), serialized as JSON and versioned v1–v12 for saved files. Landfall goes through four representations: Form, then `Lowered` (a mutable blackboard of about 20 fields), then Land JSON `version: 12`, then `toConfig`/migrate, then `compileLand`, then GLSL. A migration system built for user files sits on the compiler's hot path.

The handoff already holds the answer: "Field<T> is an ordinary spatial function", `Point → T`. Land's 25 ops are exactly functions over such fields: `blur(f, r)`, `gullies(f, …)`, `trench(f, course)`. **Unified form:** Land's ops become Form natives with GLSL bodies. A height is a Form function, and compile lowers Form function expressions to GLSL. Landfall needs that lowering anyway, for the meadow's `filter` edge and the grass predicate (landfall.md, "filter edge not drawn yet"). With it gone:
- `Lowered`, `STAGES`, `LAND_STAGES`, `LOWERINGS` and the hidden `RECIPE` (lower.ts:13-200, 646);
- `sym()` queries (functions.ts:130-132);
- `limitsOf`, which reads a predicate by its syntax (eval.ts:671-694). `2m < inlandDistance(..)` and `a || b` are misread silently there, so the checker and the runtime disagree;
- the symbolic Space nodes `surface`, `channel` and `meanSurface` (values.ts:16-18), which the language accepts and cannot evaluate;
- Landfall's dependency on migrate and the config.

The dependency graph becomes the evaluator's own expression DAG; no second graph is made. Terrain (abandoned) keeps migrate until it is deleted. Cost: large, 2–3 rounds. Do the predicate lowering first.

## 2. The catalog is a table of special cases, not a language

- **Six names for one thing.** mountainSaddle, pointedSummit, layeredRidge, mountainSummit, elevationControl and hillCrest are all "the ground passes through this point, over a radius" (`PIN(r)`). Their three lowerings differ by one flag. Unified: `pin { where; radius }`, or `summit` with a `shape` input if the look really differs.
- **Nominal `accepts` lists and `single` flags** break orthogonality and zero-one-infinity: one coast, one river, one grass, one sky. A scene form derived from `form` cannot be a part of `world` (eval.ts:413). Unified: any form may be a part, and a form contributes by its outputs.
- **Catalog knowledge in the kernel:** `oceanForm` (eval.ts:273) and `rootSeaLevel` (eval.ts:200).
- **Copies of one table:** `coastalTerrain.shoreline/channel/centralElevation` are required, never drawn, and restate `coast.course`, `river.channel` and `world.groundAtEye`.
- **Material decided per kind:** `snowLine`/`rockSlope` on coastalTerrain, `color` on river, ocean, grass and sky (most not drawn). This breaks intention 7 and the standing rule "every property works on every kind". Unified: one `matter` input on every form.
- **Two node kinds, `course` and `riverCourse`,** for one ordered curve with values at its knots, and the stutter `course.course`.

Unified: the catalog becomes a **library written in Form** on the kernel of section 1. Each entry is a derived form whose outputs are field expressions, with its constants as visible defaults. About 25 entries become about 8: world, coastline, ground, pin, rock, river, grass, ocean, sky, woodland.

## Kinds × forms (holes marked ✗)

| kind | name | parameterize | pass/return | combine |
|---|---|---|---|---|
| Quantity, Bool, Text, List | ✓ | ✓ | ✓ | ✓ |
| Range | ✓ | ✓ | ✓ | ✗ two jobs: an interval (a ring) and a distribution (`Spec<Length>`, a coined word) |
| Color | ✓ | ✓ | ✓ | ✗ no mix |
| Space | ✓ | ✓ | ✓ | ✗ crisp only (fuzzy is *agreed* in selection); symbolic nodes can't be queried |
| Function | ✓ | ✓ | ✓ | ✗ not lowerable to GLSL |
| Form | ✓ | ✓ | ✓ | ✗ `accepts`/`single` |
| Record | ✓ | ✗ | ✓ | ✗ a second kind for Form: views are records, so they can't be selected or get handles |
| Field, Matter, Eye, Time | ✗ | ✗ | ✗ | ✗ missing (Time deferred by the handoff) |

## Smallest kernel

Three forms: **lambda**, **application**, and an **object with late-bound `self` that can be extended and can drop a field**. A form is an object. The decl words reduce to fields: `input` is a settable field with a default or `required`, `output` is a field that can't be set, `let` is local, `part` is a field holding an object (its path is its identity), and `omit` drops a field. Records are objects. Derived from the kernel:
- Space: a membership function plus the analytic shape kept for drawing;
- Field: Point → T;
- course: a list of places plus an interpolant;
- population: (cell, number) → list;
- the catalog: library source.

The natives are GLSL-bodied: noise, cells, cone, distance to a course, blur and the like.

## Words

- **`@` is called polar but is cylindrical** (bearing, horizontal distance, height). Its compass-fraction spelling `SSW.92285757` is coined. Print degrees (`@203.27°/233.452m`) and keep compass words as sugar for exact points.
- **"Form" suffix.** `oceanForm`/`riverForm`/`woodlandForm` should be `ocean`/`river`/`woodland`.
- **`valleyHalfWidth` beside a full `width`.** Two conventions; use `valleyWidth`.
- **`Spec`** should be named as what it is, a distribution, or dropped for "a range drawn by `number`".
- **Round 6 items 5–7 are still open:** slope as a ratio and as an Angle, four defaults for `number`, `manningN`, `cumulus`, `visibility` as km in a Number.

## Two ways to say one thing in v8.form

- `atDatum(p, seaHeight)` is written ×26. A coast anchor is at sea level by definition.
- `intersect(@p, ground.surface)` is written ×40, yet an omitted elevation already means "on the ground" (selection's `dim`).

Unified: write a place with no elevation and it stands on the ground or the sea.

## What Shawn cannot say (intention.md, selection/)

- **Something at depth 0.** There is no text or thought, and no place by angle and subjective depth with an apparent size (intention 4). `@` is metres from the Eye only.
- **The Eye as a value** (intention 10: "make the perceptual origin explicit"). It is implicit at the origin.
- **Matter on any form; fuzzy extents** (agreed); **rotation** (agreed for trees and mountains: no Angle input to bind it to).
- **Transformation over time** (intention 5). This is deferred, but it is the purpose, so Time is the next kind to design, not a library form.

More than needed: `*` in all three polar slots, `sideOf`, and `atDatum` (curvature is not drawn, so it only adds an offset).

## 3. Runtime

- **Ping-pong on every rebuild.** compile → setWater (the written levels) → bake → GPU readback `groundBeds` → `groundRiver` patches World → setWater again (main.ts:64-73). The CPU waits on the GPU for data the GPU already has.
- **Edit granularity is the whole world.** A drag recompiles everything on a 100 ms budget. The evaluator already tracks dependencies per output. Key each lowered program, bake and instance buffer by the hash of its expression subgraph: moving a rock rewrites one instance, and editing a pin re-bakes the land only.
- **Store vs procedural, one rule.** A store is a cache of a Field over the Eye's frame, keyed by the field's hash, and never a second definition. Past its texel, the field's procedural tail carries on. This is the audit's rule, now stated as the contract.
- **The fixed Eye**, tested as a claim. It is right as a performance contract (stores and the log-polar frame made once per eye). Wrong as an implicit constant. Make `eye` a world value; a new place is then a new value, invalidated the ordinary way, with no special "rebuild on place".
- **Boundary violation.** The seam imports engine types: `WaterSources` from terrain/sim.ts (compile.ts:6, lower.ts:7). The compiled world should own its types.

## 4. Algorithms

- **Bands + roughness + footprint: the right kernel; keep it.** It is an engine contract, not a language word ("semantic unification is not computational uniformity"). Open leaks: `detailReach` (a fade by distance), the caustics' `depth < 1.5` gate, and culled rocks that don't hand their coverage to roughness.
- **River level**, tested as a claim. "Rivers shouldn't care about sea level" is right. "The level comes from the ground" was built as a silent override of the written text, with a note, so the source says one thing and the picture another. Unified: a written level is honoured and the trench cuts to it (gorges work); an omitted one is the running minimum of the ground, computed in the DAG and staying on the GPU. V8 then omits its levels or means them. The mouth's 5% fall rule and `MAX_COURSES` (uniform-bound) are special cases to delete with textures.
- **Instancing** (rocks with no cap, grass seen by its length on screen) follows the footprint law. Good.
- **Simulated tiles** (256² at rapids and wakes) are a local band, consistent with the handoff's anti-goal. Keep them, as the one water simulation.

## Ranked changes, each with what it removes

1. **One language:** Land ops as Form natives over fields; lower Form expressions to GLSL. Removes Land JSON and migrate from Landfall, plus `Lowered`, STAGES, LOWERINGS, `sym`, `limitsOf`, the symbolic Space nodes and `Forms.limits`.
2. **The catalog as a Form library:** one `pin`, no `accepts` or `single`, no eval special cases. Removes about 17 entries and RECIPE's hidden constants.
3. **`matter` on every form.** Removes five per-kind colour and material inputs and their `drawn: false` flags.
4. **Places default to the ground or the sea; courses are one kind.** Removes 66 wrappers in v8.form, `riverCourse`, `course.course` and `atDatum`.
5. **River level: written is honoured, omitted comes from the ground on the GPU.** Removes `groundRiver`, the double `setWater` and the override note.
6. **Records are forms; views and the eye are values.** Removes the Record kind and `viewsOf`'s hand parser.
7. **Words:** degrees, `valleyWidth`, no "Form" suffix, distribution named. Small; take it to Shawn as one renaming decision.
