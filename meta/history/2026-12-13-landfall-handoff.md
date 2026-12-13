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
