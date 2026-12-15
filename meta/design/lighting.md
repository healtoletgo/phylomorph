# Lighting: one light, one visibility, one response, one output (design, 2026-12-15)

Status: **approved by Shawn and being built.** Steps 1 to 3 are built (1cd256f, 208fa37, 9272301, then `lightOn()` and src/landfall/shadow.ts), the cloud shadows inside `shadowAt()`. Since 2026-12-15 the shadow map is not sliced over frames (as the text below still plans): **light has no memory**, so each frame makes the part of the map its view reads, from that frame's light. Steps 4 and 5 are open. As built, the shadow map holds the height over the ground a point needs to see the light, not over the sea, so a half float is enough. Evidence: meta/reviews/2026-12-15-lighting.md (the code audit: a table of every lit thing, 15 defects) and the critic's grid (pictures in the session scratchpad; summary below).

## Shawn's question

"Is there a more unified, simpler, more elegant, more normal, more expressive, more performant way of approaching lighting across water, land, grass, sky, shadows, objects, rocks, sea? If we could do a radical rewrite, that would dramatically simplify everything."

## What is wrong today, in one paragraph

Lighting grew per thing. Each of ground, blades, volume, rocks, water body, glint and foam computes its own light from a **key** direction floored 1.7° above the horizon (a leftover from Terrain's shadow march; Landfall has no march), with its own ambient mix, its own literals (2.4, 0.9, 0.45, 0.5), its own idea of colour space (an 8-bit gamma-coded sky cube, its mips averaged in gamma, read back with pow 2.2), and a hard switch from sun to moon at dusk. **Nothing casts a shadow**: not mountains on valleys, not rocks on grass. Output clips (noon snow is flat white) and bands (sunset haze). The pictures: land still amber-lit with the sun at −1°; mountains flat pink at 1.5°; flat white at noon; night a hard step with far peaks glowing brighter than near ground; no glint column under a low sun.

## The design: four things, each made once

### 1. One sky gives all the light (per frame)

The atmosphere model the sky already runs (lights.ts, weather) is the only source of light:
- **The sun and the moon**, each a direction (true, never floored) and a radiance (linear, its colour times the intensity lights.ts already computes, cloud- and weather-dimmed). Both always on. *(Orin)* Not "by physics": the vendored sky has no transmittance model; its intensity is a ramp, `smoothstep(-0.06, 0.06, sin elevation)` (lights.ts), already zero below about −3.4°. Use it as it is; one ramp, read by every term, is what removes the three "is the sun up" ramps (audit 15). A transmittance model is a sky-library change, not part of this design. No key, no switch, no `sunVis`, no `[0,1,0]` default.
- **The sky's own light** as a small irradiance probe *(Orin, performance rule: the cube as `SRGB8_ALPHA8`, 8-bit with linear filtering, not half-float; L1 SH, 4 numbers per colour in 3 texels, not 9; see the costs table)*: the sky cube rendered in **linear half-float**, reduced to 9 spherical-harmonic numbers per colour (ambient for any normal, one dot product), and its prefiltered mips for reflections (water, wet rock). Twilight is then right by construction: after sunset the sky still lights the land blue. *(Orin)* Cost is not per frame: the cube is redrawn only when the sky's state moves, a face at a time (sky.ts:7-11, 209-248), and the ambient row is already made from its mips on the GPU then. The SH projection runs at that same moment, into the same small texture (9 texels instead of 3): free per frame. Two 128² cubes at RGBA16F are 0.8 MB with mips. Render-to-RGBA16F already works on the phone (the ground cache, the volume targets).

Replaces: the floored key, the key switch, the ambient row's three hand-mixed colours, the horizon fill, the 8-bit cube and its gamma mips.

### 2. One visibility, baked per place: the horizon map

*(Orin: replaced for the sun by a shadow-height map on the sky's clock, kept for the sky as a low-K bake per place. The reasons are in "Orin's review" below. The original text follows for the record.)*

The eye never moves within a place, so the ground around it is fixed. Once a place, over the store's own log-polar grid, bake for each texel the **horizon angle in K directions** (K = 16 or 32): how high the surrounding ground (and every rock, splatted into the heights for this bake) rises in each compass direction.

From that one texture, per pixel and per frame, for any sun or moon position:
- **sun visibility** = how far the sun stands above the horizon in its own direction, softened by the sun's angular size plus the pixel's footprint: cast shadows of mountains across valleys and of rocks across grass, with the right length at every time of day, and penumbrae that widen with distance;
- **sky visibility** (ambient occlusion) = the cosine-weighted share of sky above the horizon in all K directions: valleys, gullies and the feet of rocks darker under an overcast sky.

Everything standing on the ground (blades, the volume, the water's bed, rocks' bases) reads the same two numbers at its root, so a lee slope's grass is shaded with the slope. Cost: one bake per place (like the stores), then **two texture reads per pixel**, whatever the sun does. The time of day costs nothing. Cloud shadows (already built, unread) multiply the sun visibility.

The log-polar store is fine near the eye and coarse far away, so the map's detail follows distance the way every other band does (seamless hand-offs by construction).

Replaces: the bumps' own shadow as the only shadow, the canopy factor's darkening hack, root AO by height only.

**As amended *(Orin)*:**
- **Sun (and moon) visibility: a shadow-height map over the store, baked on the sky's clock.** Each store texel holds one number, `hs`: the lowest height at which a point there still sees the body, i.e. the maximum over steps along the light of `h(x + s·l) − s·tan(elevation)`, with earth curvature. A point at any height `y` reads `vis = smoothstep(−w, w, y − hs)`, where `w` is the penumbra: the sun's 0.27° times the distance to the occluder, plus the footprint. So the ground, a blade's tip, a rock's top, the water's moving surface and later a tree's crown all read the same texel at their own height. That gives no self-shadow acne and no "read at the root" approximation. One R16F texture is 1 MB. It is baked again when the body has moved more than about 0.1° (the same dirty test the cube uses), with taps growing geometrically along the ray (log-polar: 32 to 48 taps reach 60 km). Its cost is about 0.5 M texels × 40 taps, which is a few ms on the phone, run rarely and spread over frames like the cube. The moon gets one of its own, or shares the slot when it is the stronger body (a decision; see the end).
- **Sky visibility (AO): per place, low K.** The cosine-weighted open sky in K = 8 directions, at half the store's resolution, one R8 texel. AO is low-frequency, so 8 directions do. It does not move with the sun.
- **The K = 16/32 horizon map is dropped.** Its bake is about 0.5 M texels × 32 directions × ~40 taps, roughly 650 M fetches: hundreds of ms on the phone, far over the 50 ms budget. Its storage is 8 to 16 MB. And it answers only for points on the ground: a horizon angle is measured from the ground, so a blade tip, a rock top or the water surface would need a height-dependent correction it cannot give.

### 3. One response: Matter is the BRDF

The scene language already says what a thing is made of: `matter(color, roughness, transmission)`. Make that the whole shading model, one function for every kind:

```
shade(matter, n, v, vis_sun, vis_sky) =
    sum over {sun, moon}: radiance * vis_sun * brdf(matter, n, l, v)      // diffuse (Oren-Nayar by roughness) + specular (by roughness)
  + transmission term for light through thin things (backlit blades, leaves) when transmission > 0
  + sky(n) * vis_sky * albedo                                           // the SH ambient
```

Ground, rocks, snow, blades, the volume and the water are calls with different `matter`: water is low roughness and high transmission with its bed seen through it; snow is high albedo; grass is a thin translucent thing. The glint is the sun's specular lobe on the water's normal, the same lobe as wet rock's. "Every property on every kind" holds: a matter that glints, glints on anything.

Expressive: a scene can make a wet rock, a glossy leaf, a frosted meadow by matter alone, with no new code.

*(Orin)* Two rules make this one function and not a switch on kind:
- **Roughness is one number, matter plus what the footprint cannot resolve.** Today the ground's Oren-Nayar takes the bumps' relief (`lit(n, …, rel*rel)`, shaders.ts:395) and never the matter's roughness, while the water adds the two (`roughness += wrough*wrough`, water.ts:163). Use the water's rule everywhere: `rough² = matter.roughness² + unresolved slope variance`. That is the seamless hand-off for light: geometry that falls below the footprint becomes roughness. Without it, the relief and the matter are two roughnesses.
- **`transmission` keeps one meaning: light that passes through.** Roughness decides how it is seen. A smooth matter (water, 0) shows what is behind it, the bed. A rough one (grass, 0.8) scatters it, the backlit glow. That is the principled-BSDF reading, and it makes today's blade glow (populations.ts:49) and the ground's canopy glow (shaders.ts:405) the same term. Write it down in the prelude's comment on `matter`, or the word has two jobs.
- **The volume is called with a normal that stands for its blades, as now, with specular from roughness.** At grass's 0.8 the specular is small, but it is the same code, not a kind exception.

Replaces: four copies of sun/fill/ambient lines, Lambert-on-rocks vs Oren-Nayar-on-ground, the water body's `max(sun.y)*0.6+0.4`, foam's `KEY.y*2.4*0.7`.

### 4. One output: linear HDR, one finish

Everything renders in linear light to half-float targets; one `finish()` at the end of the frame applies exposure (from the sky probe's brightness, so night and noon both read: an eye's adaptation, bounded), a filmic shoulder (no clipping: snow keeps its form at noon), dithering (no banding), and the sRGB encode. Aerial perspective (the haze) is the atmosphere's transmittance and in-scatter by distance, the same model as the sky, applied once.

Replaces: the literals, the clip, three colour-space conventions, the bands.

*(Orin)* **No half-float frame target.** Nothing in Landfall blends: every draw disables BLEND (scene.ts:1111, 1184, 1244, 1302, 1465, 1531; tiles.ts:442), and every lit output ends in its own `pow(col, 1/2.2)` (shaders.ts:432, populations.ts:438, 501). So the output transform can be a function that each output calls, replacing that pow, with exposure as a frame-block uniform. The result is exact and costs no extra pass. An RGBA16F frame plus a full-screen finish pass would add about 3 M px × 8 B, written and read again, per frame at the phone's resolution: ~48 MB a frame, ~3 GB/s at 60 fps, on the device least able to pay. The intermediate targets that already exist (the ground cache, the volume) stay as they are: they hold linear values before the output transform. Revisit only if a blended pass arrives (trees' leaves, say).
- **Exposure moves smoothly.** The probe changes only when a cube redraw completes, so exposure taken from it straight would step. Ease it per frame toward its target (a time constant of about 1 s), and bound it. Whether night adapts at all is a decision for Shawn (see the end).
- **The sky must go through the same transform.** The vendored sky draws display-coded colour with its own curve (lights.ts `normalizedColor`, the 8-bit cube). Until it emits linear radiance, the land's shoulder and the sky's will disagree at the horizon, which is a hand-off seam. That is the one part of this design that is a sky-library change.
- **Word:** `finish` is coined. The industry's word for exposure, tone curve, dither and encode as one stage is the *output transform*; call the function `output(col)`. The tone curve inside it is a *tone map*.

## What it buys

| | today | after |
|---|---|---|
| sources of light | key (floored) + switch + fill + ambient row, per thing | sun + moon + sky probe, from the atmosphere, once |
| shadows | none | mountains, rocks, AO, clouds: one map, two reads |
| shading code | 6 copies | one `shade(matter, ...)` |
| colour | 8-bit gamma cube, clip, bands | linear HDR, one finish |
| per-frame cost | many ad hoc terms per pixel | two texture reads + one BRDF; the shadow map is baked again only when the sun moves *(Orin)* |
| expressive | look by code per kind | look by `matter` in the scene |

Cost risks, honestly: ~~half-float targets cost bandwidth on the phone~~ *(Orin: none are needed; see 4)*; the horizon bake is a new per-place bake (budget it with the stores, under ~50 ms on the phone) *(Orin: the K = 16/32 bake would not fit; the shadow-height map and the K = 8 half-resolution AO bake do; see 2)*; K directions trade memory against shadow accuracy *(Orin: moot for the sun, which reads one exact direction)*.

## Order (each step judged on the critic's grid, before and after)

*(Orin: reordered by visible gain per unit of risk. Each step is one reversible commit, and nothing waits on the sky library until step 5.)*

1. **True lights and one output, S.** Both bodies always on, with true directions (delete the floor, the key switch and the `[0,1,0]`). Every term multiplies the light's own colour, so no term re-derives "up" from Y: the water body (audit 1, 7), `sunVis` (15) and the fill (12) go. `output(col)` replaces the three `pow(1/2.2)`s with one exposure constant, a filmic shoulder, true sRGB and dither. This fixes dusk, the moonless bright sea, the switch pop, flat white snow and the banding, in about a day, with no new texture.
2. **One `shade(matter, n, v, vis_sun, vis_sky)`**, with `vis_sun = 1` at first, for ground, rocks, blades, volume and water. It merges the 2.4/0.9/0.45 literals, gives rocks Oren-Nayar and AO and the water the bed's light, and gives the blades the ground's slope term (audit 4). Behind the same function, the next step is then a one-slot change.
3. **The shadow-height map:** cast shadows of mountains, rocks and (later) trees, on the sky's clock. This is the biggest single change in the picture, and step 2 has already made it a single read.
4. **Linear cube, SH ambient, K = 8 AO per place.** This fixes the ambient (audit 8, 13) and the dark lee sides at night.
5. **Sky in linear, aerial perspective from the sky model.** This touches the vendored library, so it comes last.

## Language check

- **Words:** `matter` (existing; its three numbers become the BRDF, a meaning it already claimed); `sun`, `moon` (existing bodies); "sky light" for the probe; "horizon map" and "visibility" are engine words, not scene words. Retired: *key*, *fill*, *sunVis*, the ambient row's three colours. *(Orin)* Engine words, all ordinary: *shadow map* (the shadow-height texture; it is a heightfield shadow map), *ambient occlusion*, *output transform* / `output()` (not `finish`), *tone map*. "Horizon map" goes with the K-direction bake.
- **Kinds:** Matter gains no field; lights are not a new kind in the scene (they come from time, date and latitude, which "one world" will make inputs).
- **Second paths removed:** six shading copies; floored vs true direction; three colour spaces.
- **Kernel:** none in the language; in the engine, one function and one per-place bake.
- **Holes closed:** shadows for every thing on the ground; any matter on any kind.

## Performance rule (Shawn, 2026-12-15)

"It must perform at least as well as current lighting, or better. I don't want this to slow things down. The point is to dramatically simplify things, not necessarily make it way more realistic. Performant, computationally efficient and conceptually simple are really important." Realism is taken only where it is free.

What this changes in the design (designer, after Orin's review):
- **One light slot, not two.** Summing the sun and the moon doubles the light's cost per pixel. One directional light whose direction and radiance move continuously from the sun to the moon through twilight (no hard switch, one light's cost). This also settles Orin's decision 4: the moon shares the sun's shadow map, because there is only one light.
- **No half-float targets** (Orin agrees): `output()` runs in each final shader's own pass, 8-bit targets kept.
- **SH ambient only when the sky changes** (Orin agrees).
- **Shadows must pay for themselves:** the shadow-height map's read replaces the bumps' shadow, the canopy darkening and the root AO terms, so the net per-pixel cost does not rise; its bake is on the sky's clock and budgeted (the phone: under ~10 ms when the sun has moved enough to matter).
- **Every step is benched on the phone** before and after (the bench's part-by-part lines); a step that is slower is not merged until it isn't.

| part | per pixel vs today |
|---|---|
| true light, one slot, `output()` | equal (deletes the floor, the switch, literals) |
| SH ambient | cheaper (one dot product for the cube mix) |
| one `shade(matter, ...)` | equal or cheaper (one function replaces six) |
| shadow-height map | equal (one read replaces three terms) |
| haze from the atmosphere | equal (replaces the cube-ring read) |

*(Orin) The rule is right, and it is the better design: fewer terms is the simplification. But the table above overclaims in three rows. Corrected, with the reason for each:*

| part | per frame, per pixel | when the sky or place changes | verdict |
|---|---|---|---|
| **One light slot.** Direction = normalize(Σ intensityᵢ·dirᵢ), radiance = \|Σ intensityᵢ·colourᵢ·dirᵢ\|, colour weighted by intensity. Unclamped Lambert is linear in `l`, so this vector sum is exact for every normal that faces both bodies. It moves continuously and needs no switch. Where the bodies are opposite, the light cancels, but only at the dusk crossing, when both are dim. The glint and the shadow follow the slot. | one light, the same as today's key; −2 ramps, −the fill (normalize + dot) | none | **cheaper** |
| **`output(col)`**: exposure uniform, a shoulder (`x/(1+x)` or similar, 3 ops), true sRGB, a dither from interleaved gradient noise (~4 ops). It replaces `pow(col, 1/2.2)` in the 3 lit outputs and the water's. | +~8 ALU at 3 outputs | none | **equal** (+ a few ALU) |
| **Ambient as L1 SH**: 4 numbers per colour = 3 texels, the same 3 `texelFetch`es as today's sky/ground/horizon row; 3 dots replace the mix and the fill. **Not L2**: 27 numbers = 7 fetches, dearer, and the gain for diffuse light is invisible. | 3 fetches (=), −fill ALU | the projection runs at cube completion: free | **equal** (the designer's "cheaper" holds only against today's fill) |
| **The cube as `SRGB8_ALPHA8`, not RGBA16F.** It is still 8-bit, the hardware decodes it to linear, so mips average in linear (fixing audit 8) and the shaders' `pow(…, 2.2)` on the cube goes. Half-float cube filtering on the phone is not needed. | −1 pow per cube read (water, haze) | the same bytes as today | **cheaper** |
| **One `shade(matter, …)`**: Oren-Nayar (today's `lit`) + transmission glow (today's blade/canopy glow) + ambient. **No general specular:** a lobe on every pixel is new per-pixel work for realism that is not free. The water's existing lobe stays, as the one specular. Wet rock would come later, only if free. Rocks go from Lambert to `lit`: a few ALU on few pixels. | equal; −the 2.4/0.9/0.45 multiplies, −duplicated ambient fetches in rocks | none | **equal** |
| **Shadow-height map.** It does **not** replace the bumps' shadow (lit:79: sub-texel relief the map cannot see) or the blades' root AO (height up the blade). It replaces the canopy darkening (shaders.ts:404, a smoothstep and a mix) and gives every lit thing real cast shadows. +1 fetch per ground, rock and water pixel; in the volume, one fetch per pixel (not per step) and a compare per step. | **+1 fetch, −~6 ALU** | baked when the slot has moved > ~0.1°, sliced ≤ 1 ms a frame (never a hitch), about 0.5 M texels × 40 taps in total | **probably equal, must be measured.** If `npm run cost` shows it dearer on the phone, put `hs` at half resolution (the same fetch, better cache use) before dropping anything |
| **AO (sky visibility)**, K = 8, half the store's resolution, baked per place. It is written into the **ground cache's** channel that holds `cav` today (`cav` is a terrain-scale cavity term, i.e. AO already), so the frame reads nothing new. | 0 new fetches | per place, budget ≤ 20 ms on the phone, beside the stores' bake | **equal** |
| **Haze from the atmosphere model.** An analytic in-scatter per pixel is *dearer* than today's ring read. Keep the ring texture, filled from the linear cube; that is equal and already "the same model as the sky". | equal if kept as a read | none | **equal as amended; dearer as first written** |

Net: per pixel, one new fetch (the shadow) against a dozen ALU removed and one pow removed per cube read. Per bake, two new bakes, each sliced and budgeted. The bench is the judge (`npm run cost`, desktop and phone, the bench's first half on the phone), before and after each step.

## Orin's review (2026-12-15)

**Architecture: DRIFTING → CLEAN once the design is built. Language: ACCRETING today (six copies of one light; three colour conventions; one word, `key`, doing the jobs of a direction, a choice and a default). The design reaches KERNEL.** I read the design, the audit, and the code itself: sun.ts, lights.ts, shaders.ts 380-432, populations.ts 40-60 / 210-228 / 485-502, water.ts 160-185, sky.ts, grid.ts, the BLEND state in scene.ts, and the three clocks. The audit's evidence holds where I checked it (sun.ts:38 floor 0.03; lights.ts key switch and `null`; shaders.ts:426 `max(fr_sun.y,0)*0.6+0.4`; the 2.4/0.9/0.45 literals in four shaders; no shadow anywhere).

**The radical rewrite, tested as a claim.** A rewrite is not needed, and it would be the riskier path. The four parts are each a local change behind seams that already exist: the frame block, the ambient texture, the shaders' last line, and `matter`. Each lands as its own reversible commit (Order, above), and the result is the same kernel a rewrite would reach. The one part that really is a rewrite is the sky emitting linear radiance, and that sits in the vendored library: last, and separate.

**Each part, as the simplest form:**
1. *Sky as the only light*: yes, with the correction in section 1 (use the library's intensity ramp; do not claim transmittance physics). ~~Both bodies always on is the right form~~ *Under Shawn's performance rule: one slot, made as the intensity-weighted vector sum of the bodies (table above). This is not a special case against zero-one-infinity. It is the sum of the list, folded on the CPU into the one light a pixel can afford, and it stays exact for unclamped diffuse.*
2. *Horizon map*: **not the simplest.** It is on the wrong clock. The sun's visibility changes with the sun, and the three clocks put it on the light's clock, so one exact direction is baked when the sun moves, not 32 directions forever. And its form is wrong: a horizon angle is answered only at ground level. A **shadow-height map** (one number per texel, read at any height) serves the ground, blades, rocks, water and trees with one read. AO stays per place, at K = 8, half resolution.
3. *Matter as the BRDF*: yes. This is the strongest part, and it closes "every property on every kind". It needs the two rules added in section 3, one roughness (matter plus unresolved relief) and one meaning for transmission, or it splits into kind cases again.
4. *Linear HDR, one finish*: the output transform, yes. The half-float frame target, no: nothing blends, so a per-output `output(col)` is exact and costs no bandwidth.

**Limits of the shadow, stated rather than hidden:**
- **Overhangs:** a heightfield has none. An arch or a crown counts as solid down to the ground. That is acceptable for terrain and rocks. Trees will want a second layer (a lower height), which is a later decision.
- **Thin things** (blades) cast nothing at this resolution. Their self-shadowing stays root AO plus the volume's own transmittance.
- **Rocks:** splat each rock's top into the heights before the bake. Near the eye a store texel is ~2 cm; at 100 m it is ~1 m (DU ≈ 0.0113 × r), so a rock's cast shadow fades past ~50 m. That is below its footprint there, so it is consistent with the bands. The rock's own facets need no map: n·l does it.
- **The eye's place** is the store's centre, its finest region. The store ends at 60 km, so there is nothing past it to cast a shadow.
- **Moving water** reads the map at its own surface height each frame: free.
- **Cloud shadows** (built, unread) multiply `vis_sun`. Wire them in step 3.

**Missing from the design, now added:** one roughness (section 3); exposure easing over time (section 4); the sky passing through the same output transform, which is a hand-off seam otherwise (section 4); the cost of the SH probe (free: it is baked on cube completion, section 1).

**Second paths removed:** six copies of light; floored vs true direction; three "is the sun up" ramps; relief roughness vs matter roughness; `pow 2.2` vs sRGB. **None added**, as amended. The K = 16/32 horizon map would have been a second visibility path beside the cloud shadow map, which already lives on the light's clock.

**Shawn's decisions:**
1. Build incrementally in the five steps above, not as a big-bang rewrite. (Recommended: incremental. The kernel is the same; the risk is not.)
2. Shadows: a shadow-height map baked when the sun moves (recommended), or the design's per-place K-direction horizon map.
3. Night exposure: fixed, so night stays dark and stylised as today (audit 14), or adapting within a bound (the eye's adaptation, which makes night read brighter).
4. ~~The moon's shadows~~ Settled by the one slot: one map, following the slot's direction. *New 4:* accept that, at the dusk crossing, the glint and the shadows swing smoothly from the sun's side to the moon's while both are dim (the cost of one slot), or pay for two lights.
6. A general specular lobe on every matter (wet rock, glossy leaf): no for now, because it is not free. Agree?
5. The vendored sky changed to emit linear radiance (step 5): approve the library change, or keep its display colours and match the land to it at the horizon.

## Shawn's decisions (2026-12-15)

"Go, with your recommendations": 1. build in steps, each benched on the phone and judged on the grid; 2. the shadow-height map; 3. night exposure adapts, within bounds; 4. at dusk the one light (glint and shadows with it) swings smoothly from the sun to the moon; 5. the vendored sky is changed to give linear light; 6. no general specular for now (later as a matter property).

**Night (Shawn, 2026-12-15), in place of "stylised dark":** like Hollywood midnight. Everything is always visible; a moon is clearly brighter than starlight; with neither, or under cloud, a diffuse glow remains. The dark loses its colour and leans blue, as the eye's does, but by each place's own brightness, so a small lit pocket stays colourful.
