# Water as level plus bands (round 5; Orin, 2026-12-13)

`water = level + Σ resolved(size, footprint()) · band`, with each band's dropped share going to `roughness` through `dropped`. The horizon pipe model is removed. Zoom computes nothing: what is baked or simulated is made once per place.

**1. `flow`.** Flow is the water's velocity in m/s, in Terrain's x, z, as a static output baked beside `level`. The levels' final textures go from RG32F to **RGBA32F**: R height, G `level` (the water channel), BA `flow`. `flow` is read by the same rule as `Wat` (`Fat` beside `Hat` and `Wat`).
- It is made where `gWater` is made, in the trench (land.ts `tr_`), from the nearest segment. The direction is the segment's, from head to mouth. The speed comes from continuity, `v = discharge / A` with `A = (2/3)·width·depth` (the round bed), across the bed in the profile `1 − (e/hw)²`, so narrow, shallow reaches (rocky) run fast and the mouth runs slow.
- **The coast:** past the last vertex (unclamped `t` on the last segment) the current carries on as a plane jet (the river plume). The centreline speed is `v_mouth·sqrt(b0/b)`, with `b = b0 + 0.2·s` and a cross profile `exp(−(e/b)²)`. That is a decay, not a cut. The rest of the sea has flow 0.
- The trench gains the input **`discharge`** (m³/s, default 0). Landfall's compile.ts sets it from Manning's law at the head, as `head0` did; it becomes a riverForm input in round 6.
- Memory: about +40 MB on a phone. If the phone loses its context, flow moves to a second RG16F target in the same pass.

**2. Ripples.** A linear two-phase flow-map blend counts as an alpha soak (the contrast dips at mid-blend and the eye sees the pulse), so it goes. Its replacement is **variance-preserving ripple phases**: two independent layers advected by `flow` over age `a = fract(t/T + k/2 + o(p))·T`, where `o` is a low-frequency noise offset so no two places pulse together.
- The weights are `sin(π a/T)` and `|cos(π a/T)|`, so `w0² + w1² = 1`. The sum of two zero-mean slope noises then keeps its variance constant: no pulse.
- Each layer takes a new number (`floor`) only when its weight is 0, so a jump never shows.
- `T ≈ 1 s` bounds the stretch to `v·T·|∇v|`, and what is left reads as streaks, as now.
- These are ripples born and damped in the water, not a fade between two pictures.

**(Since 2026-12-15 nothing is simulated: the land never changes while it is seen, so src/landfall/waters.ts works out once per place where the swell, the rapids and the standing waves are. What follows is the simulated band it replaced.)**

**3. The simulated band.** A linear wave equation on h and ∂h/∂t, advected by the baked `flow` (semi-Lagrangian), on **tiles**: 256² cells at Δ = 0.1 m (25.6 m), world-aligned, fixed per place.
- **Tiles:** a greedy rule opens one tile on each source not yet covered. Tiles are packed in one atlas pair (RGBA16F, ping-pong) and stepped by one draw per pass at 120 Hz (`stepsDue`). The tile table is a small texture, so there is no constant cap.
- **Sources are the existing ones:**
  - `rapids` stir with noise forcing, scaled to the velocity head `|v|²/2g`;
  - each wake rock is a wall, plus a stir disc of its radius just downstream;
  - `calm` damps the water;
  - dry cells (level ≤ height) are walls;
  - each tile's edge is an absorbing sponge.
- The river mouth is a source only where the document puts a `turbulentWater`. There is no special case in the code (that would be the audit's hidden-recipe finding).
- **Composition:** the band only ever adds: `slope += resolved(2Δ, fp)·∇h`, `dropped(roughness, ½|∇h|², share)`. Swell, windWaves and ripples are never switched off, because the band's cause (stirring) is not the wind's.

**4. Deleted:**
- landfall/water/{water.ts, step.glsl, ground.glsl}; terrain/simpolar.glsl; terrain/simtype.ts (**`Sim`, `SimMaker` and `dryWater` go**: a pluggable maker with one caller);
- in the shaders: `uSimOn`, `uSimPol`, `simCell`, `wsim`, `winShare` and windWaves' `longer`;
- the renderer's `simReach`, `SIM_REACH` and `simFocus`;
- mesh `setFlow`, `setSurge` and the course upload;
- `createWater` and `__water`;
- config `flow` and `surge` (config v10; migrate notes them when present).

The band lives in terrain/sim.ts (one engine). main.ts passes `r.setWater(world.sources)` beside `setRocks`, and the mesh's culling `top` comes from the sources' river levels.

**The words added:**
- `flow` is the kernel's output word. It frees itself by deleting config `flow`, which meant discharge (one word, two jobs).
- `discharge` is hydrology's word for m³/s.
- `tile` is the ordinary atlas word. It replaces `window`, which the audit flags as a third word for detail scale.
- `plume` is the domain word, used in comments only.

No other words are added. `sim`, `rapids`, `calm` and `obstacles` stay.

**5. Build order.** Every step is done when `npm run quick` passes, the shots `__views('River valley')` and `__views('River mouth')` have been looked at, and `npm run cost -- --quick` gives a phone frame ≤ 16.7 ms.
1. **Flow baked; the horizon sim deleted; ripples by flow.** Done when the river's ripples streak downstream, a plume shows past the mouth and the far sea is unchanged. A `__flow(x, z)` probe reads about 1 m/s at rocky and 0 far out to sea.
2. **The simulated band.** Done when River valley shows chop at the rocky rapids and a streak behind each wake rock, there is no seam at a tile's edge, and the band fades out by footprint at any zoom.
3. **The finest bands:** foam from the band's `|∇h|` and stir, then glints and caustics, all through `resolved`, with no `depth <` or `fpm <` gates. Done as for step 2, plus no shimmer at maximum zoom.
