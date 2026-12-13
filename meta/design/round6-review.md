# Round 6 review (38880cb): lowering per prototype

Verdicts: architecture **DRIFTING**, language **ACCRETING**. The per-form branches are gone, and that is real progress. But about 40 of the 60 new inputs are Terrain's recipe knobs dressed as words, and STAGES is a fixed pipeline, not a graph.

## Ranked findings, each with its fix

1. **Implementation constants made into words (the biggest finding).** These name Terrain operations or patches, not anything in a world:
   - alpineRange: `massEvenness`, `massReachIn/Out`, `smoothing`, `curvePower/Contrast`, the seven `gully*`, `roundRadius/Amount`, `edge`, `ridgeScale/Falloff`;
   - coastalTerrain: `detailOctaves/Gain/Scale`, `seaLip` ("so the mesh draws it"), `seaDepthLimit` (the sea step's cap, a zero-one-infinity limit exposed as a word);
   - riverCourse: `minSlope`, `minDepth`, `mouthRunout` (a fix for islets);
   - riverForm: `wakeMinRadius`.

   `reachWidth/Depth/Radius` are **dead words**: every course point already carries width, depth and radius (lower.ts:419-424), so the trench never reads these fallbacks.
   *Fix:* move them back into lower.ts as named constants. Keep as words only what an author means: `number`, `snowLine`, `rockSlope`, the two softnesses, `bank`, `bedDepth`, Manning's `roughness`, the pin `radius`, and the sky's three. Where a knob is wanted later, take the audit's own word and add one `roughness` per phenomenon, not octaves and gain.
2. **`detailReach` breaks the LOD law.** It fades relief by distance from the Eye. Detail goes by footprint (one-lod-engine), so this belongs to the renderer, not the world. *Fix:* make it a constant now and delete it when bands land.
3. **STAGES is a pipeline wearing the graph's name.** The stages are buckets of Terrain's step order (LAND_STAGES), and `Lowered` is a mutable blackboard of about 20 fields. Every read across forms is hidden:
   - `c.peaks` from the leaves into alpineRange;
   - `coastTrench`/`riverTrench` closures read by grass;
   - `coastAnchors`/`coastBank` read by the river;
   - `c.rocks` read by riverForm.

   `optics` has two jobs: it sets the sea level and it holds the curvature note.
   *Smallest step:* turn the fields into named outputs, `c.put('peaks', v)` and `c.need('peaks')`, where `need` throws if nothing has put the name yet. Then each Lowering declares `reads`/`writes`, and compile sorts them topologically. STAGES then reduces to LAND_STAGES, which is Terrain's step order and what it really is.
4. **Behaviour change: meaning depends on a sibling.** coastalTerrain now emits the **pins** for the Eye, controls and summits. A scene with summits but no coastalTerrain silently misses every written height. coastline plus oceanForm without coastalTerrain cuts the shore but gives no sea. Leaving out clearSky or the materials falls back to Terrain's defaults without a note.
   *Fix:*
   - `world` emits the Eye pin; move `eyeRadius` beside `groundAtEye`.
   - The pin step is built from the survey, owned by no single sibling.
   - The sea comes from coastline or oceanForm.
   - `note()` when no sky or no material is written.
5. **Two forms for one meaning:**
   - Slope is a ratio in `offshoreSlope`/`minSlope` but an Angle in `rockSlope`. Fix: Angle everywhere.
   - `number` has four default policies: required (grass), path hash (rock), 4 (alpineRange), and a second seed `detailNumber` on coastalTerrain, which breaks "one number, sub-streams per part". Fix: one optional `number` with one fallback, and detail as a sub-stream.
   - The pin `radius` (doc: "holds the height") reads the same as `eyeRadius`, while `pinRadius` is a blend radius. Fix: keep `radius` on the pin and rename `pinRadius` to `blend`.
6. **One word, several jobs:**
   - "reach" means a river reach (the domain word, keep it), a mass extent and a fade distance.
   - "bank" means the coast's fall width, the river's water margin (`bankMargin`) and a trench radius.

   Fix: keep `reach` for rivers only, and `bank` for the coast only.
7. **Units and names:**
   - `visibility` is a Number in km. Fix: Length (`300 km`).
   - `cumulus` should be `cloudCover`, the meteorology word.
   - `clearSky` carries cloud.
   - `manningN` should be `roughness`, with the doc saying "Manning's n, s/m^(1/3)".
   - `massHeight`/`gullyDepth` as a "share of the tallest summit" is undocumented when there are no summits: then tallest is 0 and the mountains vanish silently (lower.ts:225).
8. **The dependency now points the wrong way.** form/catalog.ts (the language) imports lower.ts, which emits Terrain steps. There are also two ways to attach a lowering: `lowers('world')` by key and the direct `lowerSaddle` export. *Fix:* key a `LOWERINGS` table in lower.ts by prototype name, which compile already looks up by kind, and drop `lower` from Catalog.
9. **Silent drops** (errors policy): a pin with no height (lower.ts:200), a rock with no place (401), a course that is not a course (172, 418), a grass bound defaulting to 0 (550), a wake rock not found (539), an alpineRange ridge using `find` for "the" saddle (289), and a view that is not a record (compile.ts:31). *Fix:* `note()` at each.

## Fix now
Do 1 (no output changes; the snapshot holds), 4 (the pins and notes), 8, and 9. Then 3 as its own commit. Take 5–7 to Shawn as one renaming decision.
