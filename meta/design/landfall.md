# Landfall: the V8 coast, written in Form Language 0.2

Shawn, 2026-12-13: a new page, a from-scratch rewrite, client-side. Same interface as Terrain (drawer, messages, Copy report, navigation). Two changes: Form Language 0.2 is at its centre, and its one scene is V8. Trees are not drawn. Mountains, terrain, rocks, grass, river, ocean and water behaviour are in, carried over from Terrain, /water2/ and Terrain's grass. "I accept all your recommendations." V8 is the hero scene for the next demo.

Sources: `meta/design/form-language/` (the handoff is the design of the language; this page decides only what Landfall builds of it), `docs/phylomorph/coastal/v8/` (the V8 originals).

## What Landfall is

The page at `/landfall/`. It opens on V8's eye with the "Framed saddle" view. The drawer has:
- **Source:** the scene's Form text, editable. An edit re-checks it as you type and rebuilds the world when it is valid. Mistakes show at their line and word with what to write instead. Until the text is valid again, the last good world stays drawn, marked stale.
- **Forms:** the scene's parts as a tree (world > ground > hills > control01 ...). Selecting one shows its inputs: written, inherited or default. It also shows its outputs and marks its `where` in the view. While the source is stale, the pane shows the last good world, marked stale.
- **Views:** the world form's `views` list, read-only and never a second store. Choosing one turns the eye; it never moves it.
- **About:** messages, Copy report and build info, as in Terrain.

The navigation is Terrain's: drag to look, pinch or wheel to zoom (fov), and keys. The eye is fixed.

## The language: what is built (stage 1)

Pure TypeScript in `src/phylomorph/landfall/form/`, with no GL. Tested in Node.

- **Lexer:**
  - `//` comments; newlines and `;` as separators.
  - Names and strings.
  - Numbers with units: `mm cm m km`, `°`, `m/s`, `s`.
  - Polar literals `@bearing/distance/elevation`. Each part may be `*` or a range `a..b`. Bearings use the 16 compass words with a fractional suffix (`NNE.5` = 33.75°) or `*`. Elevation may be omitted.
  - Ranges `a..b`. Colours via `color(L, C, h°, a)`, which is a call, not a literal.
- **Parser:**
  - The handoff's `grammar_sketch_0_2`, plus precedence for `|| && ! == != < <= > >= + - * /`, `&& !` and unary minus, and lambdas `p => e`. `if/then/else`, `||` and `==` wait until a scene needs them.
  - Records `{ name = e; }` and lists.
  - Every node carries its source span.
- **Types:** Quantity with a dimension (length, angle, speed, time, none); Range<T>; Bool; Text; Color (OKLCH + alpha); Space; Form; Function; List; Record. Dimensions are checked: `12m + 3°` is an error.
- **Evaluation:**
  - A form block is a prototype derivation: `proto { ... }`.
  - Names in a block are in scope regardless of order (forward references). `self` is the receiving form.
  - Members are lazy. Dependencies are tracked per output. A true cycle is an error naming the whole chain.
  - An override of a name the prototype does not accept is an error.
  - `part` gives an identity, its path such as `world.river.course.bend`; persistent IDs beyond the path wait.
  - Unbound context is reported, never searched for.
- **Space:** a value with an analytic representation:
  - polar literals (points, segments, sectors, cylinders);
  - `intersect`, `union`, `expand`, `filter(space, p => ...)`, `contains`, `atDatum`, `sideOf(course, W, extent)`, `ellipticColumn`;
  - form outputs that are spaces (`ground.surface`, `coast.course`, `course.space`, `river.meanSurface`).

  Point queries the scene uses: `inlandDistance`, `wetEdgeDistance`, `distanceFromOrigin`, `elevation`. Spaces stay lazy; nothing materialises a grid in the language. Height has one definition, the compiled land. A predicate over `ground.surface` (for example a `where` that uses `elevation`) is lowered to GLSL with the land, never evaluated in TypeScript against a second height function.
- **Catalog:** the native prototypes the scene uses, each declaring typed inputs (with defaults) and outputs:
  - `world`, `coastline`, `anchor`, `coastalTerrain`;
  - `alpineRange`, `mountainSaddle`, `pointedSummit`, `layeredRidge`, `mountainSummit`;
  - `rollingHills`, `elevationControl`, `hillCrest`, `rockyHeadland`, `weatheredRock`;
  - `riverForm`, `riverCourse`, `riverSection`, `turbulentWater`, `stillness`, `rockWakes`;
  - `grass`, `oceanForm`, `clearSky`;
  - `woodlandForm`, `woodlandPatch`, `pine`, `deciduousTree`: declared with their typed inputs and outputs. Their matter (trees) is not drawn in this version, and a `note()` says so once.

  Each prototype's inputs and outputs are in one table. The checker, the Forms pane and compile.ts all read that table.

  The empty root `form` is there too, so a scene can define its own prototypes from these (the handoff's `ancientOak` example must check).
- **Diagnostics:** expected errors (the author's) are records `{code, span, message, help}`, shown in the Source pane. Unexpected errors (a bug in the evaluator) go to `problem()`. There are no silent defaults.
- **Done when (stage 1, Node tests):**
  - `src/phylomorph/landfall/v8.form` parses and evaluates with no diagnostics.
  - Its 26 anchors, 20 sections, 28 rocks, 14 trees, 9 patch centres and 20 views match `phylomorph_v8_handoff.yaml` to 1 mm or 0.01° (convert with h = z_old - 13.65 m).
  - The evaluator works: forward references, `self`, a member nobody asks for that is never evaluated (counted), and the handoff's `ancientOak` example (a scene prototype derived from `form`, overridden and with a part omitted).
  - One broken snippet per diagnostic code, each giving its expected diagnostic.
- **Done when (stage 2, in the browser):**
  - The compiled land's ground at the eye is −1.65 m.
  - Each summit, crest and the saddle reaches its authored height within tolerance, or a diagnostic says it does not.
  - The coast puts land to the east.

## The scene

`src/phylomorph/landfall/v8.form` is `v8-0.2.form`, verbatim but for one rename (Shawn, 2026-12-13): `riverCourse`'s output `space` is `course`, the word `coastline` uses for the same meaning, so the river's `where` reads `course.course`. Trees are out of this demo's drawing, not out of its source: the woodland form is declared and checked, its trees are not drawn, and its two rocks are drawn like every other rock.

## The compiled world (the seam between language and pictures)

Evaluating the scene gives Forms. `landfall/compile.ts` asks the forms for their outputs and gives one `CompiledWorld` per valid edit. It holds:
- **land:** compile.ts lowers the terrain forms to Terrain `Land` steps and calls Terrain's own `compile()` (terrain/land.ts). There is one compiler from land to GLSL, and Landfall never writes a `Compiled` by hand.
  - Where `Land` lacks a step (an authored summit height met at a point, the coast as an ordered curve, a river course of any length), the step is added to `Land` itself, as a general step Terrain can use too. Orin reviews it at merge.
  - `MAX_POINTS = 8` (land.ts:73) becomes a texture, as `BedTexture` already is: 26 anchors and 20 sections exceed it, and a fixed limit breaks zero-one-any.
  - The relief is Terrain's mountain steps, shaped so that summits, crests and the saddle meet their authored heights at their authored points. So `alpineRange` uses ridged, eroded mountains in its sector, not V8's Gaussian masses; the handoff's anti-goals say to keep V8's composition and not its temporary hills.
  - Grass coverage is `meadow.where` exactly: more than 2 m inland and more than 0.65 m from the wet edge. The compile step adds no condition the source does not write.
- **sea:** level and colour; **river:** the course, its water levels and colour, plus `rapids`, `calm` and the wake rocks.
- **rocks:** id, position, height and width, owner, and whether the rock touches water.
- **sky:** horizon and zenith colours; **views**; and **eye:** `groundAtEye`, `seaLevel` and `curvatureRadius`.

`CompiledWorld` is internal. It is the handoff's "compiled world", never authored or saved: the source is the only document.

Coordinates: the language is x east, y north, z up. Terrain's frame is Y up with −Z north. One conversion function covers it, in compile.ts.

## Pictures (stages 2 to 5)

- **Stage 2, page and land:**
  - Terrain's `createShell`, `problems`, `notice` and `tilt` (follow water2/main.ts), with Terrain's renderer, sky and grass driven by `CompiledWorld`.
  - `levels.use()` always takes a `Compiled`. Terrain passes `compile(config.land)` and Landfall passes its own. There is one way in, so Terrain stays byte-identical by construction (check it with shots).
  - The eye height is the scene's: `groundAtEye` = 1.65 m above the ground.
  - Views from the scene; Source, Forms, Views and About panes.
- **Stage 3, water at world scale:** Terrain's own sea and river water (sim.ts, `mesh.drawWater`) from `sea` and `river`.
- **Stage 4, the near water:**
  - Bring /water2/'s iWave into Terrain's frame near the eye, in place of the plain water there. That means a shared GL context, the eye-centred coordinates, and texture units that don't clash.
  - Its bed comes from the same compiled land (water/land.ts already compiles Terrain land).
  - `rapids`, `calm` and `wakes` drive its sources and its obstructions.
  - This is the largest refactor, so it gets its own brief.
  - Shawn, 2026-12-13: any third-party code may be rewritten, ported or forked, "iWave specifically, but go nuts". So stage 4 rewrites iWave for Landfall's frame instead of adapting water/engine.ts. It may depart from Tessendorf's paper (kernel, grid, reach) wherever the look or speed calls for it, and records each departure in meta/papers.md.
- **Stage 5, rocks:** weathered rocks at their positions on the ground surface. They are obstructions to the near water.

## Review

Orin, before the build (2026-12-13): build with changes. All seven required changes are taken (verbatim source; corrected counts; lowering to `Land` through `compile()`, with no limit on points; one way into `levels.use()`; no added grass condition; one height; more tests), and so are the optional ones on operators, the one table, Views and stale.

## Language check

- **Words:**
  - New page word: **Landfall**.
  - Language words come from the handoff unchanged (Form, Space, part, let, input, output, omit, where, self, the catalog names); none renamed.
  - `number` is kept (not `seed`), as Phylomorph decided.
  - **Clash:** Terrain's `Compiled` and the language's "compile" mean the same thing (source to programs), so the reuse is right. `CompiledWorld` is the language's whole result, of which the land `Compiled` is one part.
- **Kinds:** Form, Space and the value types of the handoff. Each form can be named, derived, passed as a value and nested as a part; `omit` removes an inherited part.
  - Holes: no persistent IDs beyond paths; no editor reparenting yet (the Forms pane only shows the tree); no Time.
- **Kernel:** the handoff's kernel (Form, Value, Expression, Matter). Landfall adds nothing to it. The catalog is library, not kernel.
- **Second paths:**
  - Terrain's `Land` steps become the lowering target of the terrain forms: one compiler, not two. New steps are general, not Landfall-only.
  - Text and Forms pane edit the same document (the pane is read-only in this version, so no second path yet).
- **Holes in kinds × forms:** forms defined in the scene (`let x = form {...}`) must work like catalog ones, and are tested. The GUI writing source is later.

## Selection (added scope, 2026-12-13)

Shawn, 2026-12-13: "import this selection affordance design (new added scope)". The design is `meta/design/selection/` (the yaml and its style-guide picture). Where the yaml says `agreed`, that is Shawn's; where it says `proposed`, it is open to change here. This section decides what Landfall builds of it, and in what order.

**What gets selected is a form.** It is a `part` of the scene, with its path (`world.river.course`) as its id. Nothing else can be selected: no meshes, no pixels, no second registry. The Forms pane and a tap in the view select the same thing, and both show it the same way.

**What gets drawn is read from the form's Space value, never from its prototype.** It draws the form's `where` if the form has one, and otherwise its single Space output. That covers every prototype in the catalog, with no extra field in the table. The dimension comes from one recursive function, `dim(SpaceNode)`:
- **polar:** bearing and distance each count 1 unless they are a single value. A `*` bearing is the full turn and counts, so `polar(*, 0..50 km)` is a disc (2). Elevation counts only when it is a bounded range: a `*` elevation means "on the ground", so it adds no dimension. So a point is 0; a single bearing with a distance range is 1 (a ray or segment), and so is an arc; a sector or a disc is 2; a sector with a bounded elevation range is 3. (Corrected after Orin's second pass: the first rule made a `*` bearing count 0.)
- `course` and `riverCourse`: 1. `ellipticColumn`: 3 only with a bounded elevation range, else 2 (its footprint): no height is invented for a cage.
- **Rocks:** a rock is an object, selected by its form path. The compiled rock carries that path, so it is never matched by position. Its outline comes from a selected-only mask. The hidden dots in a mask outline are a screen-space pattern, because the mask has no arc length.
- **The `filter` edge is not drawn yet.** The meadow's predicate is not lowered to GLSL: compile.ts reduces it to two distances (`Forms.limits`). Drawing its edge needs a general lowering from predicate to GLSL. That is its own task, and until then the meadow notes that it is not drawn.
- `union` takes the largest dimension of its parts and `intersect` the smallest. `expand` gives at least 2. `atDatum` and `filter` take their dimension from what they wrap.
- `surface`, `channel` and `meanSurface` have no data in TypeScript, so they are drawn by a shader, as `filter` is.

The dimension gives the representation: 0 a pin, 1 a band with posts, 2 a fence, 3 a cage.
There is one drawing function, from a Space to overlay geometry, and every Space kind gets a case. If a kind has no case yet, a `note()` says so when it is selected. A `filter` (a predicate, such as `meadow.where`) has no analytic edge, so its edge is the predicate's boundary, drawn on the ground in the land shader. That uses the same lowered GLSL as the grass, with no second evaluation in TypeScript.

**The look is the yaml's `visual_language`.** One champagne-gold composite stroke (core `#FFF4CC`, body `#FFD478`, halo `#FFB521`, dark hairline `#18130B`) at the initial widths. It is the same stroke for every kind. A stroke is solid where it can be seen. Where the scene's depth hides it, it is dotted at 0.48 opacity, with a phase fixed along the curve's length. The interior stays the world's own: no tint, no fill, no light cast. The overlay is drawn after the scene, in the same GL frame, against its depth.

**Stages for Landfall** (the yaml's `implementation_sequence`, cut to this scene):
- **S1, see a selection:**
  - selecting a part in the Forms pane draws its Space, as points, lines and regions;
  - the solid/dotted split by depth and the composite stroke;
  - posts at arc-length spacing that adapts to distance;
  - a tap in the view selects the part whose drawn overlay or anchor is nearest under the finger (24 px mouse, 44 px touch);
  - a tap on nothing deselects;
  - when a rebuild loses the selected path, it deselects and says so with `note()`.

  This replaces "marks its `where` in the view" above with something concrete.
- **S2:** the `filter` edge on the ground, volumes (`ellipticColumn`) as cages, and rocks as objects (their outline from a selected-only mask).
- **S3, edit = edit the source:**
  - **Handles:** move handles on parts whose position is a written literal, and knots on courses. There is no rotate handle until a catalog input is an Angle. The word for it stays "rotate".
  - **Before S3 is built** (Orin), it needs:
    - value provenance from the evaluator: each input's value carries the span of the literal it came from;
    - one polar printer, so that re-lexing what it prints gives back the same literal;
    - a named undo: edits go through the textarea's own editing (`setRangeText` with an input event, or `execCommand('insertText')`), never `ta.value =`, so the browser's undo holds them.
  - **A drag:** it previews by rebuilding with the literal replaced, so it needs `build`, not only `check`. The budget is one rebuild per 100 ms, and over budget the preview drops to the release only. On release it writes the text into Source as one edit.
  - The source stays the only document. A part whose position is inherited or computed shows no handle, and the inspector says why.
- **S4:** falloff handles where a form has a width or falloff input; an edge indicator when you stand inside a region.

**Not adopted, for now:** multi-selection; yaw rings (nothing to bind them to); the transient pulse; members of a population outlined; scaling (no generic `scale` handle — only handles bound to a written input).

**Language check:**
- **Words:**
  - **select / selected / selection**, the ordinary words. They are new to Landfall; Terrain's `picker` is a different thing (a list sheet) and keeps its word.
  - Overlay words, internal only: pin, band, fence, cage, outline, post. They are the yaml's words.
  - Handle words for S3: move, rotate, knot, tangent.
  - No new language word. Nothing is added to Form Language.
- **Kinds:** this adds no kind. Selection is a form path, and a drawing is a function of a Space value. Every Space node kind gets a case, with no exceptions per prototype.
- **Kernel:** reduces to `Forms.walk/describe/get` plus one `Space → overlay` function. Edits (S3) reduce to source text edits through `check()`.
- **Second paths:**
  - Forms pane and tap both set one selection.
  - The `filter` edge uses the grass's lowered predicate, not a TypeScript copy.
  - The dimension comes from the Space, not from a table of prototype kinds.
- **Holes:** S3 waits on value provenance and the polar printer.
- **Renamed (Shawn, 2026-12-13):** `riverCourse`'s output `space` is now `course`, as `coastline`'s is.
- **Review:** Orin, before the build (2026-12-13): build with changes. All four required changes are taken. The optional one (deselect on a lost path) is taken too.

## Terrain's pin, sector and trench (Orin's skipped pass, 2026-12-13)

Orin's verdicts were: keep `pin`; keep `sector` with changes; keep `trench` with changes. Shawn, 2026-12-13, "as you recommend":
- **sector:** `from/to/near/far` become the existing `distance` range (polar ring) and `angle` range (polar sector). Equal angles still mean the full circle. migrate.ts carries the old names. `softness` (in metres) becomes `edge (m)`, because elsewhere `softness` is a fraction.
- **trench:** `valley` becomes `radius`, as on `path`. Its help says that `depth` is below the water level.
- **One bed form:** `trench` is Terrain's only way to cut a bed. Path beds (`Course.width/depth/slope`, pathbeds.glsl) are retired, and "Meadow with the river" and the hand-built CHANNEL (lands.ts ~220-250) move to `trench`. migrate.ts carries old saved lands across.
- `bare` (no grass in the bed) stays on `trench`, the one bed form. It is the only grass setting on a land step, and this note is its record.
- The golden `tests/terrain-language.ops.json` is regenerated after the renames.

## A river's water stands on its bed, not on the sea (Shawn, 2026-12-13)

Shawn: "I am suspicious of sea level; rivers shouldn't care; their water depth should be relative to the river bottom; rivers can go down slopes."

- **The word is `level`.** That is the word the code, the trench step and `oceanForm` already use for a water surface's height. A section's written elevation is its level, as V8 writes it and as the catalog documents it. The bed is `level − depth`, which is how the trench step already cuts it.
- **The level runs along the course, read between sections, and the river runs downhill with it.** There are no flat reaches and no steps. The sea plays no part in a river's level. With V8's data the mouth's level is already at the sea's: the mouth anchor is at sea level.
- **A written level that rises downstream is the author's mistake.** It is reported at that section as a diagnostic, never clamped. The bed itself may rise, at a riffle where the depth shrinks.
- **Banks lower than the level** (only near the mouth, where the coast falls to the sea) are reported with a `note()` that names the section. Nothing is changed silently.
- **Removed:** `bankedLevel` and `toCoast`, the coast ramp added earlier today. The runout place takes the mouth's level.
- **Hole:** lowering the bed to the ground the other steps make needs the ground's height before compile. That height exists only after the bake (compile → bake → sample → compile would be a second path in time), so it waits.
- **Review:** Orin, before the build (2026-12-13): build with changes. All six are taken. The design's "surface" is now `level`.

**Language check:**
- **Words:** `level`, bed and depth, the words the code and V8 already use. No new word.
- **Kinds:** none new. `riverSection` keeps its inputs.
- **Second paths:** this removes one. The level was decided both by the sections and by the coast ramp; now only the sections decide it.
- **Holes:** a river with no written elevation could take its bed from the ground alone. That is a later step.

### The level comes from the ground (Shawn, 2026-12-13, "option 1")

Measured: V8's written levels stand 8 to 30 m above Landfall's ground under much of the course, and 23 m above it at the mouth. The river was a sheet floating over a dry trench.

- **The level is the ground's.** A section's level is the land's height at that section before the river's trench cuts it (the surface the other steps make). Down the course it is the running minimum, so it never rises downstream. The bed is `level − depth`, and the trench cuts to it as now.
- **Where it is computed: on the GPU, from the one height function.** Before the trench is applied, a small pass evaluates the land's height function at the sections (the land's own GLSL, the steps before the trench) and writes the levels into the river's section texture (`uRivT`). The trench, the ribbon, the near water and the selection band all read the levels from there. There is no CPU copy of the land, no second compile and no read-back loop. If the trench step needs the level inside the same bake, it reads the same texture.
- **A section's written elevation** no longer sets the level. Where it differs from the ground's level by more than 2 m, a `note()` names the section and both numbers once. The `level-rises` diagnostic stays as a check on the written text.
- **The sea:** where the level falls below the sea's level, the sea's water covers the river. The ribbon is not drawn where the level is at or under the sea's.
- **Holes:** a river that should run in a gorge, with its level below the ground on purpose, would need a written depth below the ground. That is later.
- **Mechanism (Orin, before the build: build with changes, all five taken):**
  - **One fixed frame.** Once per compile of the land, not per eye, run the steps before the trench over one fixed frame that covers the course's bounds. The eye-centred level textures can't serve: upstream sections fall outside the near levels, and the level would change between levels and with the eye. `pin` has the same latent flaw, which is noted for later.
  - **The running minimum.** Then one N×1 pass computes texel i = the minimum over j ≤ i of the land at p_j. It writes that, through `colorMask`, into the level channel of the trench's existing texture (`bd_N`, row 1 `.x`). The trench shader is unchanged.
  - **The word.** A trench with no written `level` takes the ground's level, so there is no new word. The coast trench keeps its written `COAST_LEVEL`.
  - **The `bare` trench** reuses the first trench's levels, not the ground that the first trench has already cut.
  - **The ribbon** reads its levels from the trench's texture, not from a CPU copy of the sections (`uRivT` filled at mesh.ts:478), so the two can't drift apart.

## One water (Shawn, 2026-12-13)

Shawn: "the water isn't being done right overall. All water should be one simulation: river, ocean. The river should be rendered always, but at a level of detail based on distance from the camera."

Today there are three waters, each with its own seam: the sea (the rings, flat at 0, analytic waves), the river's ribbon (a strip along the course, at its levels), and the iWave window (160 m about the eye, the only place either moves). The mouth's patches, the ribbon's straight ends and the window's edge are the seams between them.

**Design: one surface, one level field, one simulation at several resolutions.**

1. **One level field.** The levels bake (levels.ts, the clipmap the land already uses, 31 m to 32 km about the eye) writes a second value beside the land's height: the water's `level` there. That is 0 over the sea. Along a river it is the river's level (the trench texture's row 1, read at the nearest course point within its half width plus its banks). Elsewhere there is no water. Water is where `level > land`. One word, `level`, already the trench's and `oceanForm`'s.
2. **One surface.** The water is the land's own rings, drawn at `level` wherever there is water. The ribbon (`uStrip`) and the sea-at-0 rule go. The river is drawn at every distance because the field is baked at every level of the clipmap; its detail is the rings' and the levels' detail, which fall with distance like the land's. Where a far level's texels are wider than the river, the bake widens the river to one texel so it never vanishes (said in a comment; Shawn judges whether it reads right).
3. **One simulation, at several resolutions.** The iWave window becomes a cascade: the same step on nested grids about the eye (for example 160 m, 640 m, 2.5 km, each 256²), each simulating the water's height over `level`, with the land as its bed and walls and the river's flow driving it. Each grid hands over to the next coarser one across a band, as the land's levels do. Past the coarsest grid the water is the analytic waves, the simulation's far field, on the same surface and level. The sea and the river are in the same grids: the river meets the sea at the mouth in the simulation itself, with no seam.

**Stages.** A: the level field and the one surface (ribbon retired, the river always drawn). B: the cascade (the window becomes the first of its grids). Each stage is judged by Shawn on the desktop and his phone before the next.

**Language check.** No new word: `level` is the water's height everywhere. Kinds removed: the ribbon, the sea-only water mesh rule, the single window. No new kind: the cascade is the window's step at several sizes, as the land's levels are one bake at several sizes.

**Orin's review (build with changes).** Stage A as written, with two changes. First, in code the new channel is `water`, because `LEVELS` already names the clipmap's rings; `level` stays the word for the height. Second, the river's water is written inside the bed's half width only. Beyond that, the level is carried outward past the shore so the vertices don't sag at the edge, and the edge is cut per fragment by the land. A margin past the bed brings back the sheet over the beach. The trench pass writes the water into a second target as it cuts, with no new nearest-course search. **Stage B is in question:** at 640 m a 256² grid has 2.5 m texels, and at 2.5 km 10 m texels. Waves that coarse are under a pixel, and iWave's step does not carry flow downhill. Orin would have at most two grids, and only once the window's edge is shown to be visible; past them, the analytic waves are the simulation. That goes to Shawn.

**Stage B, decided (Shawn, 2026-12-13): "simulated water to the horizon, movement calculated efficiently and rendered efficiently; remember the camera can't move."** The eye stands still; a new view (a place) rebuilds the world. So the simulation's grid is fixed to the eye and made once per place, like the rings.

- **One grid, in the rings' own frame.** The simulation runs on a log-polar grid about the eye: angle around, log distance out, from the eye's feet to the horizon. Each cell covers about the same few pixels on screen at every distance, so detail falls with distance by construction, with no nested windows and no edge between them. Near the eye, where log-polar cells shrink to nothing, a small square patch takes over (the eye stands on land, so it is mostly dry).
- **The model carries flow.** Shallow water (height and velocity on the cells), in place of iWave, which does not carry flow downhill. Rivers run down their beds and into the sea in the same step; the sea's swell and the wind's chop are driven at the outer cells and the surface, as the scene's forms say (`rapids`, `calm`, rocks as walls).
- **Calculated efficiently.** A cell's time step is bounded by its size, so far bands, whose cells are large, step less often (every 2nd, 4th, ... frame by band), with their fluxes matched at band boundaries. The cost is about the same per band, and the bands are few (log distance). For example 512 around × 256 out is about 130k cells; small for the GPU.
- **Rendered efficiently.** The grid is the water's mesh: one vertex per cell, at the simulated height, cut per fragment by the land. No second mesh.
- **What it replaces.** iWave's window and the analytic far waves become this one simulation; the wave detail finer than a cell (ripples, glints) stays a shading detail on top, as now.
- **First risk:** the step's stability across band boundaries of different rates, and the CFL at the finest cells near the eye on the phone.

**Orin on stage B (build with changes).** No per-band time steps: the limit dt < dx/√(g·depth) is set by the finest wet cell near the eye (0.3–0.5 m cells in 2–10 m of water, dt ≈ 0.05 s, already longer than a frame), so one global rate at one or two steps a frame is cheap on 130k cells, and the band seams and their flux matching go. The grid is one plain texture, 512 around × 256 out, constant angle count (the rings' halving bands would bring T-junctions back); the rings stay the mesh and read the simulation in the vertex shader. No square patch at the eye: the grid starts at a small radius and inside it is dry. Words: `level` stays the rest surface; the simulated state is `depth` and `velocity`; iWave goes. First build: the shallow-water step as the pipe model (stable at the shore), started from stage A's level, inflow at the river's head, the sea at the outer edge. Measure the cost (desktop, phone), 5 minutes with no blow-up or NaN, the steady river against the baked level along the course, and no seam at the mouth.

**Stage B built (8990307).** `landfall/water/` (water.ts, step.glsl, ground.glsl), read by the rings through `terrain/simpolar.glsl`; iWave is gone. Grid 512 × 256, 6 m to 300 km. Measured: 300 s, no non-finite cell, top speed 8.1 m/s; the river within 0.1 m of its baked level mid-course (max 1.8 m at the mouth's drop), held by a weak pull to the level (0.05/s); 0.065 ms a step on the M2 Max, 1–4 steps a frame. Open: the shallows at the shore wet and dry cell by cell (stepped patches); the swell is long (30 s, 0.25 m), since far cells cannot carry shorter waves, and the analytic chop stays on top at half strength; a rock smaller than a cell is no wall; `npm run cost` does not draw Landfall, so there are no GPU or phone numbers.
