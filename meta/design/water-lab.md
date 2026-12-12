# The water lab: one page at /water/

Shawn, 2026-12-12: "there's a bunch of different water features going on now… One thing: /water/". This page replaces water-study.html and water-pool.html; when it is live, they are removed, and their code is kept in git history. It is a standalone place to find a water look and its controls. It is not Terrain: it has no polar view, no detail by distance and no journey.

## What the page is

- **View:** a normal 3D view, with one WebGL2 canvas.
  - Desktop: drag to orbit, right-drag or shift-drag to pan, wheel to zoom.
  - Phone: one finger orbits, two fingers pan and pinch to zoom.
  - The camera is not in the address. Reset view is in the sheet.
- **Sheet:** Terrain's sheet, the same in both layouts: a right-hand column on desktop, and a bottom sheet with detents on a phone. It has a top page and detail pages, the same rows, sliders, preset picker, Messages, About, theme and copy report. Reuse rule:
  - import Terrain's ui.ts, picker.ts, problems.ts, notice.ts and theme.ts as they are;
  - if sheet.ts cannot be used as it is, move its page-independent shell (the layouts, detents, top and detail pages, Messages and About) into a shared module that both pages use;
  - Terrain must not change: terrain-same and the smoke must pass unchanged.
- **Time strip:** Terrain's time strip at the bottom, in time-of-day mode only. It moves the sun, or the moon at night, across the dome. The light follows: the light direction, the sky colour on the dome, and the sun's or moon's glint in the water.

## The sheet's top page

| Row | What it holds |
|---|---|
| **Basin** | A preset: Pool, Bowl (round), Harbour (a pool with an opening to open water), Channels. Channels is flat ground at 1.5 m with one `carve` of a union of channel paths, each from the middle to past the world's edge at its own angle and width (2 to 16 m); its presets are Straight (0 and 180 degrees), Y (180 and plus or minus 35), L (180 and 90) and Cross (0, 90, 180, 270). Its page lists the channels (Angle, Width, In or Out, Remove), Add channel, and Roundness: the radius in metres of a level-bed pool at the middle where the channels join (a Terrain `round` step was tried and rejected: it rounds the banks' crests, not the joins). Choosing a basin clears everything added, after a notice that can be undone. Its detail page holds the basin's edges (see Edges, set per channel) and Flow (m³/s, Terrain's word; used only by Channels with two or more channels, from the channel marked In to the one marked Out). An old Channel land no longer reads as a basin: it draws as land, with a note in Messages. |
| **Sky** | A preset: Clear (blue sky with the sun), Clouds (painted clouds with the sun), Night (stars with the moon). The sky is a dome over the scene with a picture painted on it, and nothing more. |
| **Water** | The sliders that act on all the water: Wind (m/s, which roughens the surface and drives capillary ripples along its direction, with Direction), Reflectivity (0–1, the share of the Fresnel reflection kept), Clarity (how far you see into the water), and Depth (m, the water level). The added phenomena are listed below them. |
| **Objects** | The added objects. |
| **Add** | A button, also docked on the canvas like Terrain's floating button, that opens the catalog. |
| Messages, About | As in Terrain. |

## Add: one catalog with three groups

The catalog is Terrain's preset picker, with a group heading per kind. Select an entry, then click or tap the water to place it, and it is added with its defaults. Its detail page then opens, and a new row appears under its group. Every entry has Place (drag it on the canvas, or use x and z sliders) and Remove, so every kind gets every verb.

| Group | Entries, with their properties |
|---|---|
| **Water**, the phenomena | **Ripples** (a point source of rings): period, strength, pulse or steady. **Wave train** (a line source of parallel crests): direction, wavelength, strength. **Whirlpool**: strength, radius, spin direction. **Boil** (upwelling that domes and spreads): strength, radius, pulse. |
| **Edges** | **Wall** (stone: reflects), **Beach** (a sand slope: waves shoal and die), **Reeds** (soft: absorb, part pass through), **Rubble** (broken rock: part reflect, scatter). Selecting one shows the basin's edges as segments; a click sets that segment's kind. An edge is never added, only changed, so it has no Remove; its Remove is setting it back to the basin's own kind. |
| **Objects** | **Rock** (above the water), **Submerged rock** (with a depth slider), **Post** (a thin pillar that sheds a wake in a current), **Breakwater** (a short wall, with length and angle). Each has size, and the rocks have roughness. |

## How the things reduce to the engine

Every thing reduces to the engine that is already built. None is a separate effect:

- **The engine:**
  - water-pool's iWave field;
  - the bed compiled from Terrain's land language;
  - the material terms (reflection, transmission, friction);
  - the stream-function current;
  - water-study's glossy optics: Fresnel, a sky-dome reflection and raymarched reflections of the banks and objects.
- **Objects** are land-language forms (cone, island, path) with a material, placed into the bed. The water reacts to them through the bed and the material terms.
- **Edges** are the material of the bank under a segment. Beach also lowers the bank to a slope.
- **Ripples, Wave train and Boil** are generators in the wave field: a point, a line, and a dome that spreads.
- **Whirlpool** is a vortex added to the stream function, which bends the waves through the current. Its surface dip comes from the swirl's speed: the dip is v²/2g.
- **Wind** roughens the surface through the micro-detail layer and adds capillary ripples. It drives no current.
- **Swell** is a global setting beside Wind (Height 0 to 1.5 m, Period 2 to 12 s, Direction in degrees, the way it travels; the address word `swell: {height, period, direction}`). Where the world's edge faces the swell, the rim band relaxes the field toward a plane wave (k from the dispersion relation at the local depth) instead of absorbing, so it enters and outgoing waves leave; elsewhere the rim absorbs as before. Height 0 is no swell.
- A Wavemaker's Period runs to 12 s, Strength to 1.5 m and a line's Length to 50 m (the world's width).
- **Flow** drives the current in Channels with two or more channels (In to Out), as in the pool lab.

## Address

The whole scene is in the address as `#c={...}`, with Terrain's address.ts reading and writing it:

```
{ basin, edges: { <segment>: kind }, sky, time, wind, direction, reflectivity, clarity, depth, flow,
  water: [ { kind, x, z, ...its properties } ], objects: [ { kind, x, z, ...its properties } ] }
```

An unknown kind or property is a note in Messages, with what was done instead. It is never dropped silently.

## Language check

- **Words:**
  - Reused from Terrain or earlier designs: Flow, Sky, Wind, Direction, Messages, About, Preset, Place, Remove.
  - Basin is new. It is the shape of the container and replaces Shawn's "scene", because Terrain's code already uses "scene" for everything a preset can change.
  - Water is the row for the water's own settings and phenomena.
  - Objects and Edges are new group names.
  - Add is a new UI action.
  - The phenomena names are the vocabulary's words where it has them (whirlpool for vortex, boil). Ripples and Wave train come from part two's "generator".
  - Reflectivity uses part two's material word, reflection. Clarity is new.
- **Kinds:**
  - The added kinds are phenomena, edges and objects.
  - All are named in the address, carry the same Place and Remove verbs (an edge's Remove is a reset, as above), and are listed and opened in the sheet.
- **Kernel:** everything reduces to bed, material, wave generator and stream function, as listed above. No new simulation kernel.
- **Second paths:**
  - An object's material and an edge's kind are the same material record; there is no second table.
  - The basin's edges and objects both compile through land.ts.
- **Holes:**
  - Edges cannot be dragged, because they are segments of the basin.
  - Phenomena carry no material.
  - Wind has no current.

## After Orin's review (decided; this overrides the sections above)

1. **Two water kinds, as the vocabulary has them.**
   - `wave` is a point or a line, with place, period, height, direction (for a line) and the `pulse` form.
   - `vortex` has `circulation` (the swirl) and `rate` (upwelling: a boil is a vortex with rate and little circulation).
   - The catalog keeps the four names, Ripples, Wave train, Whirlpool and Boil, as presets of these two kinds.
2. **Place is Terrain's `distance` and `angle`,** from the basin's centre. Dragging on the canvas sets them.
3. **Depth is `sea`; Clarity is `visibility`** (Terrain's words).
4. **Shawn's "water reflectivity" slider is named Mirror.** Mirror is Terrain's word for the water's optical reflection, and it reflects the sky and the banks. The material term `reflection` stays a wave's share turned back at a bank. These are two meanings, so they get two words.
5. **Edges are not a kind:**
   - An edge is the material, with its slope and relief, on one segment of the basin's land path.
   - The Edges group lists Wall (rock), Beach (soil, or sand if the material is added later, on a tilted flat) and Rubble (rock with relief) as presets.
   - Clicking a segment sets it.
   - Reeds are cut, because they are a plant.
6. **Objects are land ops:**
   - Rock and Submerged rock are one `cone`, and differ only by height against `sea`.
   - Post is a thin cone; Breakwater is a `path`.
   - Roughness is cut.
7. **The lab's config is Terrain's config,** with land ops, sea, visibility, sky, time, flow and wind, plus `water: [...]`. It is read and written by Terrain's address.ts and toConfig. The lab could move into Terrain later.
8. **Basin is a land preset.** Choosing one replaces the land and clears the water list as well, because Shawn asked for that: the things are placed for that basin. A notice can undo it.
9. **The time strip moves the painted sun or moon** and the light together. They are one position.
10. **The sheet:** the planned step is to extract a shared shell (the layouts, detents, top and detail pages, Messages, About, theme and report). Terrain's sheet.ts keeps only its rows. Terrain must stay pixel-identical (terrain-same) and pass the smoke.

## The river layer, after Peytavie et al. 2019 (Shawn, 2026-12-12: "let's do the fancy thing")

The paper is *Procedural Riverscapes*, CGF 2019, section 6. It is local at refs/papers/Peytavie19CGF.pdf (gitignored: the paper is the publisher's, and the repo is public).

**What the paper does:**
- **Primitives:** the surface is a tree of animated primitives. The leaves are calm, turbulent, wave, cascade, vortex and ripple.
- **Outputs:** each node gives an elevation f(p,t), a velocity u(p,t), an effervescence s(p,t) (white water), and a weight α(p) = g(|p−c|/R), with g(r) = (1−r²)³ inside a disc of radius R.
- **Calm, ripple and turbulent:** f = e + a·δh, with δh = fBm(p − t·u), noise carried along the flow. Turbulent adds ridged noise.
- **Wave and cascade:** a blend of a calm upstream surface and a turbulent downstream one, across a step of height h, along u: λ(r) = 1 − smoothstep((r+ε)/2ε). The cascade adds a plunge pool.
- **Whirlpool:** a turbulent surface twisted about c: ω⁻¹(p) = R(−ψ)·p, with ψ = σ|p−c|/R + βt.
- **Two operators:**
  - merge: f = (αA fA + αB fB)/(αA+αB), α = αA+αB;
  - replace: f = (1−αB) fA + αB fB, α = αA. It sets a whirlpool or a wake over what is there, with no smearing.
  
  The same forms apply to u and s.
- **What it lacks, by its own account:** no 3D effects, and blending is "not physically based". Its waves do not interact with anything.

**What we keep:** the wave simulation (iWave on the land's bed). It gives reflection, diffraction, interference, shadows behind rocks and breaking, which is the paper's missing half.

**The design: two layers, one surface.**
1. **The river layer** is the paper's tree, for the macro shape, the flow and the white water. It is evaluated on the GPU from a uniform array of at most 32 items. The surface height is sea + f (the river layer) + h (the wave field).
2. **The wave layer** is our iWave, unchanged. The river layer's velocity u is added to the basin's current, and that sum carries the waves and the detail noise.

   A step whose height is over a threshold, a cascade, also drives the wave field as a line generator along its crest, so a cascade's waves spread and bounce.

**The kinds of water feature:**
- `wave` (a generator in the wave field) stays as it is.
- `vortex` stays, and also twists the river layer's surface (the paper's whirlpool).
- Three river-layer kinds are new:
  - `calm`: amplitude and frequency. Small fBm swells, carried by the flow.
  - `turbulent`: amplitude and frequency. fBm plus ridged noise; effervescence rises with amplitude.
  - `step`: height, direction (downstream) and width ε. The paper's wave and cascade are one kind, because they are one formula. A small height is a standing wave; a large one is a cascade, which gets a plunge pool and white water below it.
- Every river-layer item has a place (distance and angle), a radius R, a velocity (speed in m/s and direction) and `blend`: merge or replace.

**The tree** is the list, in order: a fold. Items with `merge` are merged into what is above them; an item with `replace` is set over it. There is no tree editor; the order of the rows in Water is the tree, and rows can be moved up and down.

**The catalog's Water group** offers these presets:
- Calm, Turbulent, Standing wave (step, 0.15 m), Cascade (step, 0.8 m), Whirlpool (vortex, set to replace), Boil (vortex rate);
- Ripples and Wave train (wave, as now).

**White water** (Shawn: yes): s shades the surface as matte white foam. It is broken by flow-carried noise, so it reads as patches that travel. It also lowers the mirror's share where it is.

**Placement** is by hand (Add), as now. Automatic placement from the land (slope, banks, obstacles, the paper's section 5) is a later step, if wanted.

### Language check
- **Words:**
  - calm, turbulent, step, blend, merge and replace are new;
  - wave, vortex, radius, place, height and direction are reused.
  - The paper's "wave" (a crest across the flow) is our `step`, because `wave` is already our generator. The paper's "ripple" is `calm` with a high frequency, so it gets no kind of its own.
  - "effervescence" stays inside the code. The UI word is white water.
- **Kinds:**
  - the water kinds are wave, vortex, calm, turbulent and step;
  - all of them have place, Remove, the order in the list, and a detail page;
  - all but `wave` have radius, velocity and blend.
- **Kernel:**
  - the river layer is one new GPU function (f, u, s, α over the list);
  - the wave field gains a velocity input (the sum) and a generator per cascade.
- **Second paths:**
  - velocity comes from two sources, the basin's flow (Poisson) and the items. They are summed in one place, and nothing else reads either alone.
  - The vortex is one kind with two effects (the current's swirl and the surface's twist), and both come from its circulation.
- **Holes:**
  - a `wave` has no radius or blend (it is a source, not a surface);
  - the tree is a list fold, so nested subtrees are not possible.

### River layer, after Orin's review (decided; this overrides the section above)
1. **Words.**
   - The combining field is `how: 'mean' | 'over'`. Mean is Terrain's word; over is Porter–Duff's.
   - The step kind is named `drop`, because `step`, `merge`, `blend` and `replace` already have meanings in Terrain's land language.
2. **One `surface` kind, with `turbulence` from 0 to 1** (the ridged share), plus amplitude and frequency. Calm (0) and Turbulent (0.8) are its presets.
3. **Premultiplied.**
   - Each item gives (αf, αs, α).
   - `mean` adds them; `over` is F = F_B + (1−α_B)·F_A, α = α_B + (1−α_B)·α_A.
   - The surface is F / max(α, 1), so an item fades to the plain sea at its edge, with no cliff and no 0/0.
   - (The paper prints (1−αA) in its replace operator; it is a typo.)
4. **The fold.**
   - The rows of Water, in order, are a left fold. `mean` commutes, so the order matters only around `over` rows; the page says so.
   - Nesting, if it is ever wanted, will be a group that holds a list, as Terrain's union does. There is no tree editor.
5. **No velocity on the items.**
   - The current is one field: the basin's Flow (the Poisson solve) plus each vortex's circulation, through the same stream function.
   - Noise moves with it, and a drop's downstream direction is read from it.
   - A vortex twists its own surface noise only.
6. **Drop.**
   - It has a height. Its plunge pool, white water and line source in the wave field all grow continuously with height; there is no threshold.
   - The level change is local: +h/2 upstream to −h/2 downstream, back to sea at its radius. It is a weir in a lab with one sea.
   - (Orin proposed reading the height from the bed. It is deferred, and kept as a note: a drop over a flat bed does not match the land.)
7. **One foam term.** White water = max(the items' s, the wave field's breaking, where the clamp of 2026-12-12 cuts). It shades matte white, broken by flow-carried noise, and lowers Mirror's share.
8. **More than 32 river items:** the rest are left out, with a note in Messages naming them.

### Names after the paper (Shawn, 2026-12-12)
This supersedes the surface, drop, vortex and wave names above. Where the paper has the thing, we use its word.
- `calm`, `turbulent`, `ripple` (UI: Ripples) replace `surface`: amplitude and frequency, with the ridged share and the stretch along the current set by the kind (calm 0 and 1, turbulent 0.8 and 1, ripple 0.4 and 4). They share one GPU function.
- `wave` (a standing crest across the current, white on top) and `cascade` (a level step with a plunge pool) replace `drop`: a height each, one blend.
- `whirlpool` (circulation, radius; `how: over`) replaces `vortex`; `boil` (rate, radius) is its own kind, sharing the stream-function code.
- `wavemaker` (the wave-tank word; a point or a line, presets Point wavemaker and Line wavemaker) replaces the old `wave`, the generator in the wave field.
- Old addresses are translated when read, with one note each: wave (with a period) to wavemaker; surface to calm, or turbulent when turbulence > 0.5; drop to wave, or cascade when height > 0.4; vortex to whirlpool, or boil when rate > circulation.
- White water is also made by the land and the current: where the flow meets land (a pillow, with land just downstream along the current) and behind it (a rougher, whiter wake, with land just upstream). No item makes it.

### White water removed (Shawn, 2026-12-12)
"I don't think whitewater is right. Let's just have the simulation affect the shape, not the color, of the water."
- The river layer and the wave field change only the surface's height and normals.
- Effervescence, the breaking mark, the stones' pillow, and white water's shading and its cut to Mirror are removed.
- The fold carries (αf, α).
- Stones in a current keep a rougher lee, in the normal only.

### Fillets (Shawn, 2026-12-12: "add rounded joins and use it for roundness in channels"), after Orin's review
- **The word:** `fillet` (m), the CAD word for a rounded join tangent to both sides. `round` is already Terrain's filter op, and a union's `softness` already rounds a seam in height.
- **It goes on `path`, not on `union`:**
  - a path's `points` may be a list of courses, each with its own radius and wander, plus `fillet`;
  - each course has its own bank distance and path.glsl's profile, smoothstep(R(1-f), R, dist), so Slope (falloff) changes the wall;
  - fillet 0 is the union: the highest of each course's own carve. Above 0 the distance is the polynomial smooth minimum of the two nearest banks, and the same mix factor blends their fall width and height; the result is never lower than the union;
  - `fillet` is a path param in OPS (metres, 0 to 50); the Channels presets start at 4 m, so channels blend into one body of water;
  - the course limit is from the uniform budget (UNIFORM_VECTORS 200, blocks of 28 after 16: 6);
  - roughness is one warp per land, shown once in Basin's page above the channels;
  - a channel's round bed is a second carve of a path of keels (radius = the bed's half width, falloff 1, 0.5 m deeper), from existing ops.
  - **Known hole:** courses do not follow the low ground (`with` on a path of courses is ignored, and said); a path of places does.
  
  `union` is unchanged. A single course with fillet 0 is today's path, so Terrain stays identical.
- **The lab's Channels basin** is one carve of one path whose courses are the channels. The basin's slider is "Fillet (m)", 0–12; it replaces Roundness and the pool-in-the-middle stand-in.
- **Beds** come from existing values. A channel's round bed is the path's own fall (falloff toward 1, deepest at the centreline); the Pool's bed is a dome (an island or cone, inverted by the carve); the Harbour's open side is a deep sea.
- **The world slab** in the lab's march deepens below the deepest bed.

## Banks as sliders (Shawn, 2026-12-12)

The edge kinds (Wall, Rubble, Beach), `EDGES` and the Edges group of Add are gone. A bank is three sliders, in the section of its own channel in Basin's page (Pool, Bowl, Harbour and Primitives have a Banks block with a section per bank segment; a click on a bank opens Basin's page at that section):

- **Slope**, 10 degrees (a beach) to 90 (a wall). It is the path step's `falloff`: the run of the fall is the bank's height (1.5 m) over tan(slope), a channel keeps its bed's width (radius = half the width + run), a bank segment keeps its slab. Read back from the land as atan(1.5 / (radius x falloff)), so old addresses draw as they were and show their slope.
- **Roughness**, an amplitude 0 to 0.8 m, and **Roughness size**, 0.2 to 4 m. Form used: a `warp` step after the bank's `path` in the same land, bent by a one-octave gradient `noise` of that size (height = size, shift 0.5 m per m of roughness). Warp moves the ground only where the land has relief, so the bank is roughened and the level bed and the ground away are not (a noise summed onto the land, as Terrain's CHANNEL sums boulders, would have lifted the bed too, and the path's own `amplitude` and `scale` are the channel's Turns). Roughness 0 is no warp step, which is what an old land reads as.
- **Material follows the slope**: soil (sand) under 30 degrees, rock above, decided in one place (`materialOf`, basins.ts).

Features follow their channel: editing a channel's angle, width, turns, strength or randomness moves the water items and objects that lie in it (nearest channel, within its half width, outside the junction) to the same fraction along it and share across it (`followChannel`). A wave's `direction` turns by the channel's change of angle where it lies.

### Stamps drive the water (Shawn, 2026-12-12)
"The stamp is affecting the water in that place … beyond the stamp, in unconstrained water, these things should ripple out appropriately."
- The river layer's fold (each item's target f and weight α, combined by mean and over as now) is evaluated in the wave step, not added to the drawn surface.
- In each step the field relaxes toward the fold's target where α > 0: h ← mix(h, f, α·k), with k chosen so a stamp holds its shape and still lets waves out.
- Turbulent, wave, cascade and whirlpool shed waves that propagate, reflect and interfere. Calm (target 0) absorbs what enters it.
- The drawn surface is the wave field (plus the whirlpool's and boil's own rise from the current), so there is one surface, not two layers.
- No new words or kinds. A drop's wave-field line source is folded into this, so it is no longer a separate generator.

### Wave direction replaces skew (Shawn, 2026-12-12)

- A wave's `direction` (degrees, 0-360, world) replaces `skew` (degrees from the current). It is set once at placing, square across the current at that spot (0 with none), and then only the slider and the rotation grip change it. Why: a skew relative to the current moved whenever other things reshaped the current. The crest line and grip always show; the wave no longer reads the current. An old address's `skew` becomes direction = the crossing at load + skew, with one note.
