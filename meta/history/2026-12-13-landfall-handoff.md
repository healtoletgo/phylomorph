# Landfall handoff, 2026-12-13

Read this first, then `meta/design/landfall.md` (the design, with Orin's review) and `meta/design/form-language/README.md`.

## Where things stand

- **Shawn's direction today:**
  - Landfall (`/landfall/`) is the new demo: Form Language 0.2 at its centre, and V8 as its one scene, which is the hero scene of the next demo.
  - Trees are not drawn. Mountains, grass, rocks, river, ocean and water behaviour are in.
  - **All older demos are abandoned.** Prototype mode: get it running in the browser fast, with light testing; Shawn finds the bugs.
  - Any third-party code may be forked or rewritten, "iWave specifically, but go nuts".
- **Gates:**
  - `npm run quick` (pre-push) and `deploy-check` (the Pages workflow) run typecheck and lint over everything, and only Landfall's tests and smoke.
  - After every push, confirm the Pages deploy succeeded (`gh run list -L 3`). Shawn caught three failed deploys before I did.
- **Live (all through the language):**
  - **Language and page:** `form/` holds the Form Language 0.2 core (`check(source)`, `Forms`, the `CATALOG` table, 26 diagnostic codes; tests in `tests/landfall-form.test.ts`), and `compile.ts` lowers the evaluated scene to Terrain `Land` steps.
  - **Terrain changes:** Terrain's `levels.survey`/`bake` take a `Compiled`, places are a texture, and there are new steps `pin`, `sector` and `trench` (Orin skipped them, for speed).
  - **Controls:**
    - the drawer, with Source (editable, debounced re-check, stale mark), Forms, Views and About;
    - Terrain's compass, time strip (time, date, journey) and tilt band.
  - **Land and water:** meadow grass that follows `meadow.where`, read through `Forms.limits`; the sea to the western horizon; the river along its course; the iWave window (160 m about the eye, `iwave/`); a saddle between snow summits.
- **Running at handoff:** nothing; the last builder (round 8) finished and its deploy succeeded.

## Afternoon, 2026-12-13 (second session)

- **Selection (new scope).** Shawn's design is in `meta/design/selection/` (and in dharmatiles at `docs/design/selection/`). `landfall.md` § Selection decides what Landfall builds of it, in stages S1–S4. Orin reviewed it twice.
  - **S1 is live:** the Forms pane or a tap selects a part. Its Space is drawn in gold, through one `dim(SpaceNode)`: a pin, a band with posts, or a fence. The stroke is solid where seen and dotted where hidden. The code is `landfall/select.ts` and `terrain/overlay.ts` (`setOverlay`).
  - **S1 follow-ups:** at two river bends the band climbs the trench walls as fat slanted marks; the stroke widths are not tuned to the yaml.
  - **Next is S2:** the `filter` edge (the meadow) by shader, volumes as cages, rocks as outlines.
  - **S3 (edits)** waits on value provenance (spans) and a polar printer.
- **River mouth:**
  - The 4.75 m step was not reproduced: the bed is at −2.2 m.
  - The coast trench now runs to −2 m (`COAST_LEVEL`), a beach through sea level, so the brown flats are gone.
  - The river water outside the iWave window is now its own ribbon (`uStrip` in land.vert.glsl, mesh.ts). The per-vertex lift was removed from the shared sea mesh. The ribbon needed `skirt = 0`.
  - Left over: a straight ribbon edge across the beach at the mouth, and `uRiv[24]` is a fixed limit (make it a texture).
- **Renamed (Shawn said yes):** `riverCourse`'s output `space` is now `course`. v8.form departs from v8-0.2.form there, and only there.
- **Tests:** `tests/terrain-language.test.ts` fails. Its expected step list predates `pin`, `sector` and `trench`. The gate does not run it.
- **Quotes:** 37e9347's "Mind is the forerunner of all things" is not Fronsdal's wording, and c318d14's and f4598ea's are unverified. They are pushed and not rewritten.

## Evening, 2026-12-13 (second session, continued)

- **Selection S2 and S3 are live.**
  - **S2:** a rock is outlined from a mask of that rock and found by its form path. A column is a footprint fence, or a cage when its height is bounded. The river band sits at its water level.
  - **S3:** a part whose position is written shows a move handle; a course shows a knot at each written point. A drag prints the new literal into exactly that span, through the one Source textarea, so undo works with the pane closed. Escape cancels.
  - **Drag preview:** it rebuilds live at 80–97 ms on the M2 Max (`levels.bake({preview:true})`: the wide levels at 256², the survey kept), and the release bakes exactly. The phone is unmeasured.
  - **Language:** `Forms.written` (each function declares its `position`), `printPolar`, `edit`.
  - **Untested:** real pointer and touch drags, and Escape. Only the scripted `__drag` ran.
- **Terrain words:**
  - `sector` takes `distance`/`angle` ranges and `edge`; `trench`'s `valley` became `radius`. migrate v10 carries the old words.
  - "Meadow with the river" cuts its bed with a trench. Its look changed: gentler banks, the smooth course, no boulders in the bed.
  - Path beds are not yet retired. /water2/ still uses them, and Shawn has been asked whether it may break.
- **River mouth is clean.** River levels ramp to 0 within the coast's bank band, and the ribbon's sections are a texture of any count. A faint vertical edge may remain in the sea's reflection (likely the iWave window).
- **Next:**
  - the meadow's `filter` edge, which needs a general predicate → GLSL lowering (S2);
  - falloff handles and the edge indicator (S4);
  - a real-pointer and phone drag test;
  - the headland's rock character, the address saving the view, and sky colours (below).

## Late, 2026-12-13: the river floats (decision pending with Shawn)

- **Shawn's report:** the river's water vanishes depending on the camera angle. Measured: V8's written section levels don't fit Landfall's ground. The ribbon stands 8–30 m above the land at sections 5–7, and at the mouth it stands 23 m above land at −25 m. A floating sheet over a dry trench shows or hides with the view. The "River valley" view's near reach ends in a rounded end.
- **Since 69b7a78 (the river level design):** the coast ramp is gone, there is a `level-rises` diagnostic, and the mouth's floating-sheet seam is back.
- **The fix is the deferred rule:** the river's level must come from the ground (Shawn: "depth relative to the river bottom"). Options are put to Shawn in the session's last message.
- **Also live:** the retired-demo bar on every old page (`retired()` in scripts/phylomorph.ts); path beds retired (migrate v11 drops a bed with a note); `__when`, `__sky` and `__tier` hooks; the moon's dark side shows the sky.

## Last, 2026-12-13: the river level from the ground (6acdcc5)

- **Shawn chose option 1.** Each section's level is the land's height before the trench, as a running minimum down the course, baked once per land compile over a fixed frame (2048², or 1024² on touch). It is written into the trench texture's level channel. The ribbon, iWave and `__world().river` read it, and `sim.river()` is gone.
- **River valley:** the river sits in its bed, and the floating sheet is gone.
- **Open, next:**
  1. **River mouth:** a rounded patch of ribbon remains over the sea. Its last vertices sit 0.1–0.8 m above the sea. Discard the ribbon where the land under it is below the sea. The pre-trench bake over the course is already a height texture, so the ribbon can read it.
  2. **Bed accuracy:** at vertices 185–210 the land is 1–2.5 m under the bed (the 3×3 minimum at 2048²). Read the land exactly at each vertex, not on the texel grid.
  3. **Shawn's phone view:** the river is a faint line on a dark hill at dawn. Check it there.
  4. **`pin`** reads eye-centred levels (Orin): the same latent flaw. Move it to the fixed-frame pass.
  5. **Terrain's "Meadow with the river":** not compared after this change.

## Open, in order

Live since the first draft of this handoff:
- rock meshes (`terrain/rocks.ts`), with the stream rocks as walls in iWave, which shed wakes;
- river water along the whole course;
- grass thinned round small stones;
- the Source loop checked: an edit to a summit's height changes the mountain, and a broken edit shows its diagnostics while the world stays.

1. **The river mouth:** brown flats and islets remain, and the last section ends 4.75 m above the sea (a builder measured it). Find where the land steps raise it.
2. **Sky colours:** `clearSky`'s horizon and zenith aren't used. Terrain's sky pipeline is deep; a note says so.
3. **The far beach:** possible shards in Terrain's water (unchecked).
4. **The headland:** it reads as a smooth grey block in Sweeping coast. It needs rock character.
5. **Grass stones:** they show faintly; the grass round them is still dense.
6. **The address:** the view isn't saved in it.
7. **Orin:** the pass skipped for Terrain's `pin`, `sector` and `trench`.
8. **Commit quotes:** several in today's log are paraphrases; they are not rewritten. Use only quotes whose exact words are known.

## How the work went (lessons)

- **Parallel builders need `isolation: "worktree"`.** In one shared tree, one builder's work in progress failed the other's push gate three times. A lone builder works on main.
- **Builders report `n/a` for tokens.** Fill the ledger rows from the task notification's `subagent_tokens` and tool uses.
- **Smoke slowness:** the 20-page smoke (6–9 s against 7.5 s) is moot now that the gate smokes only Landfall.

## Pictures

The latest are in the session scratchpad (not durable): `p_s.png` (the saddle), `p_dm.png` (the river mouth), `p_q.png` (the rocky stream, clean), `p_lp.png` (phone, with the controls). Take new ones with `npm run shot -- landfall/index.html [--phone] --out /abs/x.png`. `window.__views('<name>')` turns to a scene view.

## Night, 2026-12-13: the river mouth (9323322, f591018)

- **The ribbon stops at its bed** (9323322), and **each section's level is the lowest of the centre and both banks, clamped at 0** (f591018). Sections 185–215 are now at sea level; the river's sheet is gone from the mouth. River valley is unchanged (water in its bed).
- **Still at the mouth:** a rounded flat patch with a straight top edge across the headland's foot, in the "River mouth" view. Hiding the whole ribbon does not remove it any more, so it is not river water. Likely the iWave window's water (160 m about the eye) standing above the sea: its straight edge is the window's, the rounded one its fade. Unmeasured. Seven rounds on the mouth so far: put it to Shawn before another builder.
- **Bed accuracy:** a bilinear read made it worse (2.4 → 3.8 m); reverted. The pre-trench bake reads well above the final ground at section 185, unexplained.
- Next after the mouth: Shawn's dawn phone view, `pin`'s eye-centred read (Orin).

## Night, 2026-12-13 (third session): one water, the audit, rounds 1–4

**Read first:** `meta/design/engine-audit.md`, the audit Shawn accepted, with its kernel, its rounds and "Decided"; then project memory `one-lod-engine`.

- **Shawn's direction:** one model for every phenomenon: an output graph, one footprint law, bands plus roughness, and a native kernel per phenomenon. **Zoom computes nothing:** the world's detail is fixed by the maximum zoom's footprint (MAX_ZOOM = 5° across the shorter side), once per place, and a pixel only filters it. Unify the simulations, the forms' interface, textures, colours and motion over time.
- **Live:**
  - one water stage A (d15b6c9): a `water` channel in the levels bake, the rings at that level, the ribbon gone;
  - stage B (8990307): a pipe-model simulation on a 512×256 log-polar grid to the horizon, which round 5 replaces;
  - round 1 (e6d0288): one `footprint()`, one `resolved`, no distance cuts in water, terrain/sim.ts deleted;
  - round 2 (fe175a8): the seam reads kinds and values, not paths; `too-many`, `sea-level-differs`, `not-drawn` (15 warnings on v8.form);
  - round 3 (4680277): `dropped()` and `roughness` everywhere, one `detail` bias;
  - cost (4ca7ca4): Landfall is timed by read-back, the true frame time; the per-draw query sum read 5× high;
  - round 4 (c0ff1ff): the land's procedural tail at every distance, grass by footprint to 1 km within the view's wedge, MAX_ZOOM.
- **Cost now:** 13.1 ms desktop, 13.3 ms phone (budget 16.7).
- **Next: round 5, water as level plus bands.** A static `flow` output from the course and the coast; ripple bands advected by it; a small local simulated band only at sources (rapids, wakes, the mouth); the horizon simulation (landfall/water/) removed. It is the largest round. Brief Orin on the band and flow design first. Then rounds 6 (per-prototype lowering, compile as the output graph) and 7 (rocks and grass as instanced bands, the caps gone).
- **Open:**
  - Grass blade counts per ring still follow the current zoom: a deviation from "zoom computes nothing".
  - At zoom 5, grass 80 m away is a dense wall of tall blades; Shawn to judge.
  - The far land's silhouette is still faceted.
  - The shore's stepped wet and dry edges and a blue shape at the shore belong to the horizon simulation; round 5 removes them.
  - terrain-language "preset lands" test fails, from before.
