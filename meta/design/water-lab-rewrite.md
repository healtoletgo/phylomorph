# The water lab, if we wrote it again today

Shawn, 2026-12-12: "audit the code and then review … the specification language … edges and channels and basins … should be a third type of thing … channels are Bézier curves … if we're going to rewrite this thing from scratch today … what would we do differently?"

This report has two halves:
- **The model:** what a scene is made of, and the words for it.
- **The machine:** how it is computed and drawn.

It is a proposal. Nothing in it is built.

## What is good, and stays

- **The water features.** The paper's vocabulary (calm, turbulent, ripple, wave, cascade, whirlpool) plus wavemaker and boil, as stamps that drive the simulation, with the mean/over fold. Shawn is happy with them.
- **Selection.** One pick (most specific wins), hover preselection with a pulse, the selection's handles only, Duplicate, placement preview, and shoreline outlines.
- **The page.** The sheet shell shared with Terrain, the compass, tilt and time strip, the person, and the address as the whole scene.
- **The physics:** waves that propagate, reflect, diffract and break; wind and swell forcing; Calm as damping.

## Part 1: the model

### Three families, one verb each

| Family | What it is | Placed as |
|---|---|---|
| **Beds** | land carved to hold water: rivers, pools, the sea | curves you draw (and one sea) |
| **Water features** | behaviours that drive the water: stamps, wavemakers | discs and lines you place |
| **Objects** | land raised in or by the water: rocks, posts, breakwaters | shapes you place |

Today the beds are three different mechanisms:
- basins (presets of bank slabs);
- Channels (one carved path whose "courses" are set by angle from the middle, with fillet and flare);
- the Bowl (one course with Oval and Turn).

The Harbour is a Channels preset with a flare of 90°.

Proposed: **one bed thing, the reach,** plus **one sea**.

### The reach

A reach is a stretch of river: the usual word in hydrology.

- **Its curve.** A smooth curve through any number of control points: a centripetal Catmull-Rom curve through the points, so each point is on the river, which is easier to author than Bézier handles. Drag a point to bend it, and add or remove points.
- **Width at each end** (taper): it widens or narrows smoothly along its length.
- **Depth at each end:** the bed slopes from one to the other.
- **Bank slope:** one value for both banks. **Roughness** of the banks: amplitude and size.
- **Flow** (m³/s), with a direction: from its first point to its last.

**Ends** decide themselves; there is no setting:
- **An end on the world's edge** runs off the world: the bed cuts through the edge. With flow, water enters or leaves there.
- **An end in open land** is a round end. With flow, it is a **spring** at the upstream end, and a sink (a soak-away) at the downstream end, if that is wanted at all.
- **An end snapped to another reach's point** is a **join**. Moving that point moves both.

**Joins** are where reaches meet:
- **End to end:** one river in segments. Width, depth, slope and roughness blend smoothly across the join, so a river can widen in controlled stages.
- **End to a middle point:** a confluence (a Y). The banks merge as rivers do, with the inner corners rounded. The rounding comes from the widths that meet, with no Fillet setting. The beds slope into each other: the deeper one wins at the junction and the shallower one ramps down.

**A pool** is a short reach: two points close together, wide. That is the same power as the Pool and the Bowl, with no second mechanism. An oval is a pool of two points; a kidney is three.

Shawn's "Y", "L", "Cross", "Straight" and "Harbour" become **starting scenes** (presets of reaches), not kinds.

### The sea

One per world, optional:
- **A coast:** a curve whose two ends are on the world's edge. Everything beyond it, out to the edge, is sea.
- **Its depth,** and the **beach slope** from the coast down to that depth.
- **Its motion:** **tide** (range and period: the sea level rises and falls, so beaches wet and dry) and **swell** (height, period, direction). The swell is today's Swell, now belonging to the sea, and coming in across the sea's world edge.
- **Joins:** a reach whose end touches the coast flows into the sea, and its flow leaves there. River waves and sea swell meet in the mouth.

The sea's own level is the world's water level. Rivers sit on top: where a river runs, its surface is the sea level, or its own spring's level once beds with slope exist. The current model has one level everywhere, and this proposal keeps it, so that a river is a carved bed holding the one water level.

A river whose surface descends needs per-reach water levels. Its first form is the cascade: drop the level at a join. That is a later step and is flagged as a choice: one level, or levels per reach.

### Flow, routed rather than set twice

- Flow is set only **where water enters**: at an edge end, or at a spring.
- Downstream reaches carry the sum. A confluence adds its arms. Outflow leaves at downstream edge ends, at the sea, or at sinks.
- Today there is one global Flow plus In and Out chips on channels. Those go.

### Water features: fewer, more uniform settings

Every water feature has the same first block:
- **Place** (drag);
- **Radius** (or Length, for a line);
- **Strength**: the one "how much" of each kind.
  - turbulent and ripple: height of the relief;
  - wave and cascade: height;
  - whirlpool: swirl;
  - boil: upwelling;
  - calm: damping;
  - wavemaker: height.

Then **at most two** of the kind's own settings:

| Kind | Its own settings |
|---|---|
| turbulent, ripple | Size (feature size, replacing frequency, in metres) and Churn |
| wave | Direction |
| cascade | (none: it falls along the current) |
| whirlpool | Spin (which way) |
| wavemaker | Period, and Point or Line |
| boil, calm | none |

How (Mean or Over) and Order move to a small **Blend** row at the bottom, shown only when things overlap.

Today the kinds carry 3 to 6 settings each, with different names for the same idea: amplitude, height, circulation, rate, damping. That becomes one word, Strength, everywhere, and one word, Size, in metres, for scale.

### Ranges, not single values (Shawn: nothing in the wild repeats exactly)

Every setting that makes something periodic is a **range**: a two-thumb slider. Terrain's ui.ts slider already supports a range.
- That means a wavemaker's Period and Height, the sea's swell Period, Height and Direction, a turbulent's Size, a wave's Strength, and the like.
- **The default is a range of about ±20%.** Drag the thumbs together for the rigid, single-frequency look.
- A generator draws from its range: it is a few components, about 4–8, each with its own period and phase taken from the range and its seed. Together they make wave groups and sets instead of a metronome.
- Over time each component is re-drawn now and then, so the pattern never repeats.
- A swell with a direction range is short-crested, as real swell is.

This is one mechanism, a range sampled into a few components, used by every periodic thing. It is not a randomness setting per kind.

### Ocean swell

Ocean swell is the sea's: height, period and direction, each a range.
- It enters across the sea's stretch of world edge.
- It shoals over the beach slope: it slows, steepens, refracts toward the coast and breaks.
- It runs up the reaches that open onto the coast, meeting the rivers' own waves and current in the mouth. A river flowing out against swell steepens it, as at a real bar.
- **Tide** raises and lowers the sea, so beaches wet and dry and the mouth's depth changes over its period.

### Objects

Objects are unchanged in idea: rock (above or under the water, set by its height against the sea), post, breakwater (a two-point curve). They share the reach's curve control for breakwaters.

### Global settings

- **Sky:** Clear, Clouds or Night, plus time.
- **Wind:** strength and direction.
- **Mirror** and **Visibility.**
- **Sea level:** if there is a sea, it belongs to the sea. Otherwise it is the water level.

### Language check

- **Words:**
  - New: reach, sea, coast, tide, spring, join, strength, size.
  - Reused: width, depth, slope, roughness, flow, swell.
  - Removed: basin (as a kind; "starting scene" for presets), channel (as a kind), course, fillet, flare, flareFrom, inflow/outflow, roundness, oval, turn, edge (the kind), amplitude/frequency/circulation/rate/damping (all become strength and size).
- **Kinds:** bed things (reach and sea), water features and objects. Every kind is placed, dragged, duplicated, removed, selected, outlined and saved in the address, with one pick and one sheet page shape.
- **Kernel:** a bed is a signed distance field built from the reaches and the sea, turned into heights by one profile (width, depth, slope, roughness). It is drawn by the same machinery that draws Terrain's land today, but not stored as Terrain land steps (see Part 2).
- **Second paths removed:**
  - three bed mechanisms become one;
  - flow set globally and per channel becomes flow set at sources;
  - swell as a global and wavemaker lines from the edge become the sea's swell.
- **Holes:** per-reach water levels (rivers that descend) are not in this model; they are the next choice.

## Part 2: the machine

The facts below are from a read-only audit (file:line references were in it, and are summarised here).

### What it costs today

| Part | What it does | Cost |
|---|---|---|
| Wave step (FS_STEP), 2 a frame, 512² | iWave's 13×13 kernel (169 + 169 fetches), plus the stamps' fold (a current fetch per item before its disc test, up to 32), plus calmAt's 32 more, wind, sources and swell | **about 180M texture fetches a frame**, on RGBA32F |
| Sky pass | raymarches the land height field per pixel, up to 400 steps | full screen, at DPR 2 |
| Water pixels | three more raymarches: occlusion, reflection (tmax 80) and refraction | per water pixel |
| Water mesh | 400² cells, not indexed | 960k vertices, 16 fetches each |
| Current | 1800 SOR sweeps over 128² **on the CPU, synchronously**, on every land, flow or reset change, Flow slider moves included | the "a task blocked the page" notes |
| Bed bake | shaders recompiled per pass per bake, then a 4 MB synchronous readPixels | a stall on every land edit |
| Person placement | about 492² × 16 lookups on every world change, water edits included | a stall |
| Pick on mousemove | shapeOf twice per thing; each ring is 49 screenOf calls, each doing a getBoundingClientRect and a camera() | jank with many things |

### What is tangled

- **main.ts is 2,622 lines** and holds:
  - the catalog and schema
  - the address
  - sky and light
  - six pages and 27 slider rows (formOf alone is about 330 lines)
  - Add and placement
  - pick and handles
  - the shoreline trace and the overlay
  - camera input
  - the frame loop
- **The land is the state**, so everything about beds is **parsed back** out of Terrain land steps:
  - basinIn matches bank points within 1 cm;
  - channelsIn needs exactly two points, at 0 and at 40 m;
  - bowlIn tells a bowl from a channel by that length;
  - Turns, Slope and Width are rounded on the way back.
  
  basinNow() re-parses on every pointer move and every frame a bank is shown, about 32 call sites, uncached. This is the deepest design debt: the editor's model is recovered from its own compiled output.
- **Curves are written three times:**
  - path.glsl's wander;
  - pathcourses.glsl's copy;
  - a CPU copy in basins.ts. It already disagrees: the CPU uses the raw scale where the GPU uses max(scale, 1), and halfAt's flare narrowing is linear where the GPU's has a knee.
  
  The pick, the follow and the outline all use the CPU copy, so they can miss what is drawn.
- **Ids are held twice or more:**
  - inflow and outflow are indices into channels that live in the land, repaired when stale;
  - Roughness is one warp copied into every channel;
  - personOn is kept in two files.
- **The whirlpool dips twice:** v²/2g in the current texture, and a separate GLSL bowl.
- **Vestiges:**
  - the uColours uniform, uploaded every frame and never read;
  - old-address translators (old Harbour, the 14-arc Bowl, Roundness pools, skew, surface/drop/vortex);
  - the engine's River type still uses the old names;
  - no-op callbacks.
- **Small bugs:**
  - pan clamps the camera target to 0–20 m while the default target is 25 m, so the first pan jumps;
  - a few silent `?? 0` defaults, at main:319, 910–913 and 1940.

### What I would build instead

**1. The scene is the state.** The address holds the scene graph as written:
- reaches (points, widths, depths, slope, roughness, flow, seed);
- the sea;
- objects;
- water features;
- globals.

The bed, the current and the outlines are **derived** from it. Nothing is parsed back. Terrain's land language becomes an **export** (reaches compile to path courses), not the lab's storage.

This reverses an earlier decision ("the lab's config is Terrain's config", made after Orin's first review). It is the change that removes the most code: every *In() reader, the 1 cm matching, the read-back rounding and the stale-index repair.

**2. One curve, computed once.**
- Each reach's curve is sampled on the CPU into a polyline (Catmull-Rom through its points), and that polyline, with width, depth and slope per vertex, is uploaded as a small texture.
- The bed shader, the pick, the outline, the follow and the person's shore all read the same samples. There is no second wander and no halfAt approximation.

**3. The bed is one distance field.**
- One GPU pass computes, per bed texel, the signed distance to every reach segment and the coast. It runs only when beds change, with compiled-once programs.
- Distances are combined by a smooth minimum whose radius comes from the meeting widths: the confluence rounding, with no Fillet setting.
- Depth and width are interpolated along each reach and blended at joins by the same weights, so beds slope into each other.
- One profile (depth, bank slope, roughness noise) turns distance into height.
- The CPU copy, used for the shoreline, the person and the current, comes back **asynchronously**: a PBO with a fence, a frame or two late, never a stall.

**4. The current on the GPU, warm-started.**
- The same potential-flow idea, with sources at springs and edge inflows and sinks at outflows and the sea, solved by GPU relaxation on 128². It runs a few iterations each frame from the last solution, so an edit converges over a fraction of a second instead of blocking.
- Flow routing (tributaries summing) falls out of the sources and sinks.
- The whirlpool keeps one dip, the stream function's.

**5. Stamps rasterised, not looped.**
- Each water feature is drawn as a quad over its disc into a stamp texture, with GPU blending:
  - **mean** is additive premultiplied blending;
  - **over** is (1, 1 − α) blending in row order. That is exactly the premultiplied fold we wrote, done by the hardware.
- Calm writes its own channel.
- The cost goes with the area covered, not with items × texels × steps, and the 32-item cap disappears.

**6. A cheaper dispersive wave step.**
- iWave's 169-tap kernel approximates a spectrum, k·e^(−σk²). A sum of two or three separable Gaussian passes fits it closely, at about 40–60 taps instead of 338 fetches, about 6× fewer.
- Store the state as RGBA16F, which phones render to without extensions.
- The size goes by device: 512² on desktop and 256² (20 cm cells) on a phone, set by the page's existing quality governor, as in Terrain.

**7. Draw the land as a mesh; reflect by rendering.**
- The land is a static height field between edits, so draw it as an indexed mesh, with level of detail by distance, into the depth buffer. That replaces the full-screen sky raymarch, and the water's occlusion march disappears: the depth test does it.
- Reflection becomes one **planar mirrored pass** of the land mesh, the person and the sky, which we already do for the person alone. The water samples it with its normal's offset. It replaces the 400-step reflection march.
- Refraction keeps its short march (tmax 5), or reads the depth and colour behind the water.
- The water mesh becomes an indexed, distance-tessellated grid, about a sixth of the 960k vertices.

**8. Kinds declared once, as data.**
- Each kind (reach, sea, every water feature, every object) is a schema:
  - its settings: name, unit, range or single value, default, which ones are ranges;
  - its handles;
  - its pick shape.
- From that schema come:
  - its page (common block: Place, Radius/Length, Strength; then its own settings; Blend at the bottom);
  - its address validation, with notes for bad values;
  - its Duplicate;
  - its preview;
  - its handles and outline.
- That replaces formOf's 330 lines and the 27 hand-written slider rows. A new kind is one entry. It also enforces the uniform presentation in Part 1.

**9. Ranges as one mechanism.** A range setting is drawn into N components by the item's seed: periodic generators, the sea's swell, a turbulent's size. That is one function on the CPU, uploaded as component lists; no per-kind randomness code.

**10. Old addresses: drop, with one note.** The lab is an experiment, not a product. Rather than carrying translators for every earlier shape, an address from before the rewrite opens with a note naming what it could not read, and the default scene.

**11. main.ts in five files:**
- `scene.ts`: the schema, defaults, the address codec and the ranges;
- `bed.ts`: curves, the distance-field bake, the CPU copy, joins and the shoreline;
- `sim.ts`: the wave step, stamps, the current, wind, sea and swell;
- `render.ts`: land and water meshes, the mirror, sky, the person and the shadow;
- `ui.ts`: pages from the schema, pick, handles, placement and the overlay.

Each is a few hundred lines.

### What it buys

- **Simpler:**
  - one bed mechanism instead of three;
  - one curve implementation instead of three;
  - one state instead of land plus a parsed view;
  - schema-driven pages instead of hand-built ones;
  - no old-address code.
  
  Rough estimate: 5,900 lines become about 3,000.
- **Faster:**
  - the wave step's fetches fall by about 6×;
  - the stamps' fold costs by area;
  - the full-screen and per-pixel raymarches give way to a mesh and one mirrored pass;
  - no main-thread solves or readbacks.
  
  That is the difference between not running and running on the iPhone.
- **More expressive:**
  - rivers of any shape, joined into networks, tapering, sloping and merging like rivers;
  - springs, a sea with tide and swell;
  - natural variation in everything periodic;
  - every thing presented the same way.

### Order, each step shippable

1. **The schema and scene graph, and the address:** today's things, behind the same UI. Drop the old translators.
2. **Reaches and the sea:** they replace basins, channels and the bowl. The distance-field bed comes with the async readback. Starting scenes replace presets.
3. **Flow at sources,** with the GPU current.
4. **Stamps rasterised;** the cheaper wave step; RGBA16F; size by device.
5. **The land mesh and the mirrored reflection pass.**
6. **Ranges everywhere,** the sea's swell as ranges, and tide.

### Decisions this needs from Shawn

- **Make the scene graph the state,** with Terrain's land language as an export. This reverses "the lab's config is Terrain's config".
- **Drop old addresses,** with a note.
- **One water level for now** (rivers are carved beds holding the sea's level), or per-reach levels now, so rivers can descend.
- **Curves through points** (Catmull-Rom), as proposed, or true Bézier with handles.

## After Orin's review (my positions; for Shawn's decision)

Verdict: the diagnosis is right (the editor rebuilds its model by parsing its own compiled output), but the cure as written would fork the land language. Taken, with these changes:

1. **Rivers go into Terrain's language; they are not exported to it.** Terrain's `path` already holds a list of courses joined at a fillet (language.ts:42–65): a river network in one step.
   - Extend each course with width and depth at each end, bank slope and flow. Rounding comes from the widths, replacing `fillet`, in both pages.
   - The lab then edits those course values directly. Nothing is parsed back, because the step's values are the model.
   - So decision #7 ("the lab's config is Terrain's config") stands, and Terrain gets rivers too.
   - Cost: one migrate step, and moving `path` to the polyline-texture method (Part 2, item 2).
2. **Words:**
   - **course**, Terrain's word, instead of "reach";
   - **confluence**, not "join", because `join` is a Terrain op;
   - **scale**, Terrain's feature-size word, not "Size";
   - **one `sea` level,** global as in Terrain. The sea body adds its coast, tide and swell; it holds no second level.
3. **No catch-all "Strength":**
   - **Height (m)** for the five kinds that are heights: turbulent, ripple, wave, cascade, wavemaker;
   - **Swirl**, **Upwelling** and **Damping** keep their own words;
   - Spin goes, because the sign of Swirl is the spin.
4. **One shape kernel:** every placed thing is a **point with a radius** or a **curve with a width**.
   - Courses, breakwaters and line wavemakers share the curve control.
   - A one-point course is a round pool.
   - That removes the "Radius or Length" and "Point or Line" mode settings.
5. **Ends and confluences, made exact:**
   - **Precedence:** world edge, then inside the sea (an outlet), then snapped, then open.
   - **The coast has a side:** sea to the right of its direction.
   - **Depth at a confluence:** depths blend by the same weights as the widths (the "deeper one wins" line was a contradiction, and is struck).
   - **The rounding applies only between joined courses,** so parallel rivers nearby do not fuse.
   - **Holes to state, not yet solve:** three-way confluences (allowed: weights over all joined), loops (allowed), crossings without a join (they union like any land), and joins only at control points (yes).
6. **Flow:** a course's `flow` is what it *adds* at its first end: a spring, an edge inflow, or an unseen tributary.
   - Downstream totals are derived and shown read-only. That meets Shawn's "each curve can have a flow" and "set at sources" together.
   - No global Flow and no In/Out; direction is the course's direction.
7. **Ranges:** Terrain's `Range` already means "each copy differs".
   - One rule: **any number may be a range**, drawn per copy or per component.
   - `surge` becomes the range on flow.
   - Components are not re-drawn over time: incommensurate periods never repeat, and a re-draw jumps.
8. **The machine, corrected:**
   - **The current:** multigrid on the GPU, or SOR in a Worker. Plain warm-started relaxation takes seconds to settle.
   - **Mean blending** needs a divide pass before Over.
   - **RGBA16F as a render target** needs EXT_color_buffer_float or EXT_color_buffer_half_float in WebGL2. Check for it, and report when it is missing. Test half-float precision for millimetre ripples.
   - **The separable kernel** is judged on measured dispersion, not tap count.
   - **The land mesh and mirror** reuse Terrain's mesh.ts and mirror.ts; there is no second renderer. (The planar mirror assumes one water level, which fits point 5 of Part 1.)
   - **The schema** is language.ts's own param definitions (num and metres), not a second format.
   - **Added:**
     - absorbing edges where swell enters and rivers leave;
     - wave state where the tide newly wets a cell;
     - a cached page rect for picking;
     - person placement in a Worker.
9. **"Bézier"** is a question for Shawn, not a fork: whether he means "a smooth curve you shape by dragging points" (Catmull-Rom through the points, as Terrain's paths already are) or true Bézier with tangent handles.

## Decided (Shawn, 2026-12-12: "as you recommend on all. Let's do the rewrite.")

- Rivers go into Terrain's land language as extended path courses (Orin's point 1). The lab edits them directly, with nothing parsed back.
- Old addresses are dropped, with one note.
- One water level, the global `sea`.
- A curve is a smooth curve through its places (centripetal Catmull-Rom, as Terrain's paths are), not Bézier with handles.
- It is built at **/water2/**, beside /water/, until feature parity and until Shawn says to switch. Then water2 becomes water, and the old code goes.

### Stages, each shippable at /water2/

1. **The land language.**
   - Courses gain width and depth at each end, bank slope and flow.
   - Rounding comes from the widths, between joined courses only, replacing `fillet`.
   - Curves are sampled once into a polyline texture, shared by the GPU and the CPU.
   - The page shell, the scene from Terrain's config, the schema-driven pages and one shape kernel (point with radius, or curve with width).
   - Water features and the current sim reused from /water/ as they are.
2. **The sea:** coast with a side, depth, beach, tide, and swell from its world edge. Absorbing edges.
3. **Flow at sources,** with derived totals; the current in a Worker or by multigrid.
4. **Stamps rasterised;** the separable wave kernel; half-float where supported; size by device.
5. **The land mesh** (Terrain's mesh.ts) and **one mirrored reflection pass** (mirror.ts); no raymarch.
6. **Ranges everywhere** (Terrain's Range), with `surge` as the range on flow.
