# Flows and what they move: one wind, one kind of brush (2026-12-15, reviewed by Orin)

Status: **design, not built; Shawn's five decisions answered 2026-12-15 (end of the page).** It comes after the review's near-term work (one wind field, one hash, the grass rewrite: `landfall-review-2026-12-15.md`), and that work is written so this can plug in later.

Orin's review (below, "Orin's review") changed the body where marked *(Orin)*. In short: neither "flow" nor "medium" is a new kind. A flow is a `Field` of velocities, and a medium is any object whose inputs take fields. The kernel change is to widen `Field`, add pointwise arithmetic, and add six natives.

## Shawn's question

Water and grass have much in common. Both are blown by the wind, and both are drawn differently at different distances and zooms. Water has "brushes" (this part of the water is turbulent); could grass have the same (a patch of long grass, a whirl of wind in the meadow)? And are whirlpool and boil wind effects at all? Shawn: no, they happen *under* the water. Perhaps there is one kind of brush, which sometimes affects the wind and sometimes how a thing responds to it. Do we want both kinds, for water and for everything?

## What the code says today (measured by reading, 2026-12-15)

- **The same gusts are written twice.** `windGustCoarse` (src/landfall/water.ts:24-35) and `windGust` (src/landfall/populations.ts:37-43) use the same octaves (16 x 40 m, 6 x 12 m) and phase, with different hashes (`wsN` and the sin hash `mdN`) and different wind values (`uWind`, `MEADOW_WIND`). The meadow adds a third octave and a veer; the water has no veer. A gust crossing the shore is not the same gust on both sides: the water's catspaws (water.ts:164) and the grass's waves do not line up.
  - *(Orin)* `wsN` (water.ts:16) and `mdN` (populations.ts:31) are the same code under two names. `WIND_DIR` and `#define uT` are also written twice (water.ts:9,12; populations.ts:21-22). There are three wind values: scene.ts:73 `windSpeed: 3`, which reaches the water as `uWind`, and `MEADOW_WIND = 0.3`. The water's gusts are filtered by the footprint and the meadow's are not.
- **`resolved()` has two meanings.** Water: `1 - smoothstep(0.5, 1, footprint/size)` (water.ts:13). Meadow: `clamp(size/footprint - 1, 0, 1)` (populations.ts:25). One word, two curves, and they meet at the shore. *(Orin)* Both curves are 1 at footprint = size/2 and 0 at footprint = size, so they differ only inside the band. Keep the smoothstep, because its slope is continuous at both ends.
- **Water already hands off detail the way the grass rewrite wants to.** Each wave band is drawn as far as the footprint resolves it, and the variance it drops goes to `roughness`: a statistical stand-in, matched by construction, with no fitted constant. The grass does the same job with a volume from a different population and fitted constants (`VOL_K`, `THIN_GAIN`).
- **The water's brushes are in the abandoned water lab only** (src/phylomorph/water/features.ts, after Peytavie et al. 2019). Whirlpool and boil act on the *current* (`Vortex`, current.ts). Calm, turbulent and ripple are kinds of *surface*. The wavemaker is a wave source. Landfall's water has catspaws only, driven by the gusts. *(Orin)* In the lab, whirlpool and boil are **one** kind with two numbers, `circulation` (swirl) and `rate` (upwelling). Its `how: 'mean' | 'over'` is a blend mode, which field arithmetic replaces.
- **Wind and weather are not in the scene language.** They are constants in scene.ts (twice) and populations.ts. *(Orin)* The river's current is already a field: field.ts lowers `TF<i>` from the course and bakes it to the store. The current is static and the wind moves.

## The model: flows push things *(Orin: "media" renamed)*

A look is a chain: **a flow pushes a thing, and the thing responds in its own way.** A brush may change either link, and the two links are independent.

*(Orin)* "Medium" was the wrong word. In physics the medium is the air or the water that carries the flow, not the grass it moves. The things that respond are ordinary objects (grass, the water's surface, trees, smoke). They need no kind name, so the language has none.

| | the cause: a flow | the response: the thing |
|---|---|---|
| wind (the air's flow) | gusts; a vortex (a whirl); a source (a downdraught spreading); scaled down by a region (a lee) or up (a funnel) | (the air is the medium, not a thing drawn) |
| water | its current: a vortex (whirlpool), a source (boil); the wind over its surface | `damping` (a slick, a sheltered pool); roughness of its matter; depth |
| grass | the wind (it stands in the air) | its stands: height, density, `damping` (stiff) |
| clouds, trees, smoke | the wind | their own inputs, and `damping` |

**Both links are needed, for water too.** A calm patch of water is either:
- a **lee**: the wind is calmed, so the grass on the shore is still too; or
- a **slick**: the water responds less, and the grass beside it keeps blowing.

The test: **a brush on a flow shows on everything the flow crosses; a brush on a thing shows only on that thing.** A whirl in the wind lays the grass in a spiral, swirls a catspaw on the water and bends the smoke. A patch of long grass changes the grass only.

*(Orin)* The design said "and the clouds slow". That holds only if the wind is the same at every height. A lee is as tall as the hill that casts it, and the clouds are above it. *Decided (3): a wind feature can fade with height, so whether it reaches the clouds is said per feature.*

**One vocabulary of flow features.** A whirlpool is a vortex in the water's current, and a whirlwind is the same vortex in the air. *(Orin: eddy removed)* The primitives are the textbook elementary flows: **uniform**, **vortex** and **source** (a negative source is a sink), plus **gusts** (turbulence carried by the flow). Flows add with `+` and scale with `*` by a number field. An **eddy** behind a rock is a vortex placed there by hand, or later a vortex the rock sheds by itself (derived from the rocks in the current). It is not a primitive. A **lee** and a **funnel** are the wind multiplied by a region field. They are not features.

## One kind of brush

A brush is **a painted field**: a region with a soft edge and a value, which the scene language already has as `Field`. *Where it is bound decides what it does:*
- bound to a flow (the world's `wind`, a water's `current`), it is a cause;
- bound to a thing's input (the grass's `where`, the water's `damping`), it is a response.

*(Orin)* The claim holds, at the level of `Field`, not "a region with a value". A whirl is not a scalar region. It is a velocity field (`vortex(...)`), so "brush" covers two dimensions of field: a share (`Number`, 0 to 1) and a velocity. Both are `Field`, so it is still one kind.

So there is no "wind brush" or "water brush" kind, and *(Orin)* no "flow" or "medium" kind either:
- **a flow is a `Field` of velocities**, bound to an input: `world.wind`, `river.current`, `ocean.current`;
- **a thing that responds is any object** whose inputs take fields.

*(Orin: "each medium names the flows it reads" removed.)* What a thing reads is physics, not a per-scene choice: a thing reads the flow of the fluid it stands in. Grass, trees, clouds and smoke stand in the air. The water's surface lies between air and water, so it reads both. The renderer wires this the way it wires the sun's light. A declaration in each object would be a second place to say the same fact.

"Brush" stays the editor's word for the gesture of painting a field. It is not a word in the language.

## Cross-pollination

- **Water to grass:** the resolved band and its dropped share as a stand-in, by construction. This is the review's plan item 2 (the volume from the same population): brief it with water's band-to-roughness code as the pattern.
- **Grass to water:** the three clocks (per place, per view, per frame). Water's simulated tiles (src/landfall/tiles.ts) may be keepable per place; not yet checked.
- **Both:** one wind function, one gust field, one `resolved()` curve, one hash stream per phenomenon.
- **Later:** a body moving through a medium (a boat's wake, grass parting round a walker) is one phenomenon for both. *(Orin)* It is a moving `source` and `vortex` pair in the flow, so it needs no new word.

## What it needs from the language *(Orin: rewritten as the kernel change, below)*

The four needs stand: fields beyond heights, fields combined by more than `+`, every input able to take a field, and the wind in the scene. *(Orin)* The fourth is **not** "the wind as a thing with its own number and parts". Parts would be a second way to add features beside `+`, so the wind is a field-valued input of `world`. Its gusts take their stream from the world's number.

## Language check *(Orin: corrected)*

- **Words:** `wind` (the air's flow: the ordinary word), `current` (the water's flow: the ordinary word, and already the river's word in field.ts and water.ts), `uniform`, `gusts`, `vortex`, `source` (the elementary flows: fluid dynamics' own words), `damping` (the lab's `CalmItem.damping`, the physics word), `distance`, `smoothstep`, `disc` (see below). Removed: `eddy`, `lee`, `funnel` and `slick` as language words (each is a sum or a product of the above), `medium`, `flow` as a kind name, and `whirlpool`/`boil` (a vortex and a source of the current, written out).
- **Kinds:** `Field`, widened to carry a dimension (Length, Number, Velocity). No new kinds.
- **Kernel:** see "Smallest kernel" under Orin's review.
- **Second paths removed:** two copies of the gusts, the noise, `WIND_DIR` and `uT`; three wind values; two `resolved()` curves; the wind as a thing with parts beside the wind as a sum.
- **Holes closed:** a constant grass; only the first grass form drawn; the weather outside the language; water features that exist only in an abandoned lab; the sea without a current.

## Order

1. Now (the review's item 1): one GLSL wind function, to the contract under "The one wind function" below.
2. Item 2: one hash, a stream for the wind; one `resolved()` curve (the smoothstep), then re-measure the hand-offs.
3. Item 3: the grass rewrite, with water's band-to-roughness as the pattern.
4. Then this design, in the commits listed under Orin's review.

---

## Orin's review (2026-12-15)

**Verdict on the draft: ACCRETING.** The core is sound: one `Field`, with the binding deciding cause or response. But the draft added two kinds beside it ("flow" and "medium"), a third path for features (the wind as a thing with parts), a per-object "reads these flows" declaration, and a feature (`eddy`) that is derived. With the changes above it is **KERNEL**: no new kind, one widened kind, one operator node and six natives.

### The claims, tested

1. **"One kind of brush, a painted field; the binding decides cause or response."** True once `Field` carries a dimension. A whirl is a velocity field, not a region with a value. Painting a whirl places a `vortex`, and painting a lee multiplies the wind by a share. Both are `Field`.
2. **"Flow" and "medium" are both needed kinds.** False. A flow is `Field` (velocity): it is named, passed and combined exactly as fields are, with no table entry of its own. A medium is an object with field-valued inputs, which every object becomes once its inputs take fields (the review's "every input able to take a field"). The draft's own test, "a flow's brush shows on everything it crosses", is true because of where the field is bound, not because of a kind. The distinction is real; it belongs in the physics (which fluid a thing stands in) and not in the grammar.
3. **Vortex, source, eddy as primitives.** Vortex and source: yes. They are the elementary flows, and with `uniform` they span what the lab drew. (The lab joined them as one `Vortex` with two numbers. Two natives, each one number, read better and add with `+`.) Eddy: no, it is derived (see the model). Gusts: a primitive, because turbulence cannot be built from the other three.
4. **`current` and `wind`.** Both are right: the ordinary words, and one per fluid. A generic "flow" in the scene would be a second word for each. "Flow" stays the design's word for the type role.
5. **Shawn: whirlpool and boil happen under the water.** Correct. They bind to `current`, not to `wind`. One refinement: the dip of the whirlpool (v²/2g in current.ts) is derived from the current's speed, so the water's surface needs no brush of its own for it.

### Kinds and forms

| kind | name | parameterize | pass | combine |
|---|---|---|---|---|
| Field (Length) | yes | yes | yes | `+`, `sum` only: **hole** (op node, below) |
| Field (Number, Velocity) | **missing** (proposed) | | | |
| object | yes | yes | yes | parts. **Hole:** only the first `grass` is drawn (eval.ts `meadow ??=`) |
| Range | yes | yes | yes | none. **Hole:** a range cannot vary over the ground; written around by two stands (sketch c) |
| Matter | yes | yes | yes | `steeper`/`higher`. **Hole:** not a field (the review's `Field<Matter>`) |
| wind, current | **not nameable** (constants in GLSL and scene.ts): **hole**, closed by `world.wind`, `river.current`, `ocean.current` | | | |

### Smallest kernel

1. **`Field` carries a dimension**: Length (today), Number (a share, 0 to 1), Velocity (a vector in m/s). The evaluator already checks each native's argument dimensions. The same check runs where a field is bound to an input. The annotation stays `Field`.
2. **One pointwise operator node** (the review's): `+ - *` on fields, with numbers lifted to flat fields. A velocity times a number field is a velocity. A length minus a length is a length.
3. **Natives:** `distance(place)` (Length), `smoothstep(lo, hi, field)` (Number: the GLSL word, soft by construction, so no hard edge and no seam), `uniform(speed, from)` (Velocity: `from` is the bearing it blows from, as weather reports give it), `gusts(flow, amount)` (the flow, with turbulence carried along by the flow itself), `vortex(place, radius, speed)` and `source(place, radius, speed)` (speed at the radius: positive is clockwise seen from above for a vortex and outward for a source; negative is the other way, or a sink). Plus `channel(course)`, the river's current that field.ts's `TF` already computes, now named.
   - `disc(place, radius) = 1 - smoothstep(radius / 2, radius, distance(place))` is sugar. It stays a native only until Form writes functions.
   - `vortex` and `source` share one argument order with `pin { where; radius }`: place, then radius, then value.
4. **Inputs:**
   - `world { input wind: Field = gusts(uniform(3m/s, 278°), 0.35) }`. This replaces scene.ts `WEATHER.windSpeed` and `MEADOW_WIND`.
   - `river { input current: Field = channel(course) }` and `ocean { input current: Field = uniform(0m/s, 0°) }`, so every water has a current.
   - `input damping: Field = 0` on every drawn thing that moves in a flow (grass, ocean, river, later trees and clouds). It is the share of the flow's push the thing does not take: one word, one meaning, everywhere.
   - `grass.where` becomes a share (Number).
5. **Lowering rule (territory, kept visible):** a field that reads time (`gusts`) lowers to the per-frame GLSL and never into the store. Binding one where a static field is needed (`ground.height = gusts(...)`) is a checker error that names the input. The current (no time) still bakes to the store, as `TF` does now.

Everything in the lab reduces to these:
- whirlpool = `vortex`; boil = `source`; calm = `damping`;
- turbulent and ripple = derived from the current's speed and shear (foam already reads `length(flow)`), or a `damping` below 0, which is not allowed: see Decision 4;
- standing wave and cascade = derived from the bed under the current;
- the wavemaker is a wave, not a flow (Decision 4).

### The sketches, in v8.form's style

```
world {
  // (a) a lee: the wind east of the east hill (it blows from the west) is a fifth of the rest, so the grass there is still and the river beside it is smooth: one field, both things
  let lee = disc(@E/360m, 120m)
  // (d) a whirl in the wind, 40 m north-east: the grass lies in a spiral, a catspaw turns on the water, the smoke bends
  wind = gusts(uniform(3m/s, 278°), 0.35) * (1 - 0.8 * lee) + vortex(@NE/40m, 6m, 4m/s)

  // (e) a whirlpool at the bend: the current spins there, and the water's dip and swirl follow from the current alone
  part river = river {
    course = course([ ... ])
    current = channel(course) + vortex(@S/33m, 1.5m, 1.2m/s)
  }

  // (b) a slick off the headland: the sea's ripples and catspaws are nine tenths damped; the wind, the grass and the shore are as before
  part ocean = ocean { level = seaLevel; damping = 0.9 * disc(@W/250m, 40m) }

  // (c) a patch of long grass: two stands whose shares sum to the meadow's (no Range field needed; every grass form draws with its own number)
  let land = smoothstep(0m, 50cm, inland(coast.course, 2m))
  let long = disc(@E.26666667/9m, 4m)
  part meadow = grass { where = land * (1 - long) }
  part longGrass = grass { where = land * long; height = 60cm..1.2m }
}
```

`let` in a `world` block, as `range` uses it in the prelude, is assumed here. If a block cannot hold `let`, the fields go inline.

### Defects found (principle, where, unified form, migration cost)

- **Copies of one table:** gusts, noise, `WIND_DIR`, `uT` and the wind value are written two or three times (water.ts:9-35; populations.ts:21-43; scene.ts:73). Unified form: one wind function fed from `world.wind`. Cost: item 1, about one day.
- **One word, two jobs:** `resolved()` (water.ts:13, populations.ts:25). Unified form: the smoothstep. Cost: an hour, plus re-measuring the hand-offs (`landfall-seams.ts`, `landfall-zoom.ts`).
- **One word, two jobs:** "medium" used for the responder. Unified form: no word; "the thing". Cost: none, in this page.
- **One meaning, two forms:** features as parts of a wind thing *and* as `+`. Unified form: `+` only. Cost: none, because it was not built.
- **Second-class kind:** only the first `grass` is drawn (eval.ts `meadow ??=`); `tuftWidth` is read and nothing draws it. Unified form: every grass part draws with its own number; draw `tuftWidth` or delete it. Cost: eval's `stand` plus a stand index in the blade table. This is part of the grass rewrite.
- **Bool encoded as the sign of a length:** `grass.where`. Unified form: a share (Number). Cost: one line in v8.form plus eval's `stand`.
- **Orthogonality hole:** the sea has no current, and only water has `damping`. Unified form: `current` on every water, `damping` on every moved thing.
- **Draft physics:** the lee slows the clouds. See Decision 3.
- **Silent failures:** none in this design. The lowering rule (kernel 5) must fail loudly. A time field bound to a static input names that input; it is never quietly baked at t = 0.

### The one wind function: what it must be now so nothing is reworked

1. **It returns a velocity**, as `vec2` in world x, z and m/s: `vec2 wind(vec2 xz, float above, float footprint, out float unresolved)`. It must not return a 0-to-1 strength plus a separate direction. A vortex changes direction, so a strength-and-direction API is rebuilt the day features arrive.
2. **Its body is the lowering of `gusts(uniform(speed, from), amount)`.** Speed, bearing and amount come from the frame block (one uniform set from `WEATHER` today and from `world.wind` later), never from GLSL constants. Features and region scales arrive as more terms of the same expression, so leave one marked place where the lowered sum goes.
3. **The gusts are frozen turbulence carried by the mean wind:** noise at `xz - U t`, so a gust travels downwind at the wind's speed. Today's phase `(1.5 + 6 uWind) t` is a fitted stand-in for this.
4. **It is filtered by the footprint.** Each octave goes through the one `resolved()`, and the variance it drops comes back in `unresolved`. The water adds it to roughness and the grass to its volume: the same hand-off, by construction. All three octaves and the veer apply to everyone; the water's lack of veer was a copy's drift, not a choice.
5. **It has its own hash stream** (item 4), seeded by the world's number, so a gust is the same gust on both sides of the shore.
6. **It knows no reader.** The response (`MEADOW_WIND`'s lean, the catspaw threshold, `seaSpeed`'s fetch curve) stays in each reader and is scaled there by that thing's `damping` (1 for now). There is one `windCurve` of speed, if one is needed at all, and it lives beside the function, not inside a reader.
7. **It is per frame and pure** in (xz, above, t, footprint). It takes no store read, so the blade table (per place) never bakes wind into its rows.

8. **It takes the height above the ground** (`above`, metres; 0 for grass and water, the cloud's height for clouds), because of Decision 3: a wind feature may fade with height. Today nothing fades and `above` is unread; it is in the signature now so the clouds' reads are not rewritten later.

### Minimal PR plan

1. The one wind function, the frame-block wind uniforms, and one `resolved()` (the review's items 1 and 4; re-measure).
2. `Field` dimensions plus the operator node, with `distance`, `smoothstep` and `disc`. `grass.where` becomes a share, and every grass part draws.
3. `world.wind` with `uniform`, `gusts`, `vortex` and `source`, lowered into the function's marked place. `damping` on grass and water.
4. `current` on river and ocean (`channel` is `TF`, named). `vortex` and `source` in the current bake. The dip comes from the current's speed.

Each commit reverts on its own: commits 2 to 4 only add, and commit 1 replaces two copies with one.

### Decisions for Shawn: answered 2026-12-15

1. **Yes: "flow" and "medium" collapse into `Field` and ordinary objects.** No new kinds; a thing reads the fluid it stands in.
2. **Yes: `damping` is the one response word** on every thing a flow moves (a slick on water, stiffness on grass, later trees and clouds).
3. **Wind effects can fade with height.** Each wind feature (a lee, a whirl, a gusty patch) can be given a fade above the ground, so a lee behind a hill need not slow the clouds. Shawn's words: "should be able to fade", so the fade is an input of the feature, not a fixed rule.
4. **Pinned.** When the water's own surface causes are built, they are painted on the water (a field bound to the water); the sea probably needs a `swell` input. Shawn is unsure; decide when they are built.
5. **A patch of long grass is a second stand** (sketch c): it needs nothing new.
