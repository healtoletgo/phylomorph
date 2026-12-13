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
- **Running at handoff:** the round 7 builder, on rock meshes (a new draw pass, the stream rocks as iWave obstructions) and on opening the river mouth to the sea at sea level.

## Open, in order

1. Whatever round 7 leaves: rocks and the river mouth.
2. The far beach: possible shards in Terrain's water (unchecked).
3. Sky colours: `clearSky`'s horizon and zenith aren't used; a note says so.
4. The headland: its rocks give no rock character; it reads as a smooth grey block in Sweeping coast.
5. The Source → Forms → view loop: check on the phone that an edit (for example a summit's height) rebuilds the world.
6. The address: the view isn't saved in the address (Terrain had this).
7. The Orin pass skipped for Terrain's `pin`, `sector` and `trench`.
8. Commit quotes: several in today's log are paraphrases (DN 16, Dhammapada 113, an MN 10 gloss). These pushed commits are not rewritten. Use only quotes whose exact words are known.

## How the work went (lessons)

- **Parallel builders need `isolation: "worktree"`.** In one shared tree, one builder's work in progress failed the other's push gate three times. A lone builder works on main.
- **Builders report `n/a` for tokens.** Fill the ledger rows from the task notification's `subagent_tokens` and tool uses.
- **Smoke slowness:** the 20-page smoke (6–9 s against 7.5 s) is moot now that the gate smokes only Landfall.

## Pictures

The latest are in the session scratchpad (not durable): `p_s.png` (the saddle), `p_dm.png` (the river mouth), `p_q.png` (the rocky stream, clean), `p_lp.png` (phone, with the controls). Take new ones with `npm run shot -- landfall/index.html [--phone] --out /abs/x.png`. `window.__views('<name>')` turns to a scene view.
