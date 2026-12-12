# Terrain handoff, 2026-12-11 night

Read this first. Then read the memory index: `water-direction` and `river-design` are new. The water research is at https://phylomorph.healtoletgo.com/water.html (docs/phylomorph/water.html). The evening handoff (`2026-12-11-terrain-handoff-evening.md`) is superseded where they differ.

## Shawn's direction this session (keep it)

**Grass**
- "So beautiful. You've nailed it."
- Blade height never depends on distance. The shortest blades are thinned first, so far away you see the tops of the tallest.
- Wind shows in the far grass's colour as it does in the blades. There are ripples at every scale, and the large bands stay quiet (cloud shadows now give the big light and dark patches).
- Earth shows under the grass only when looking nearly straight down, and only near the eye.

**River**
- It enters through a pass, follows the LOW ground (never cutting through a hill), brushes the foot of the view's hill, and leaves through a pass.
- It is about 92 m of water, set some 2 m down between steep banks.
- The basin (bed and banks) is soil.
- The water is the one sea level standing in a carved trench.

**Water**
- Shawn now: "I just want it to reflect and be transparent and have dramatic surface shape. No colour-based water effects yet."
- He wants a real surface simulation: lapping and bouncing at the banks, flow round the bends, randomness, a dramatic surface in wind and current.
- "The foam/white stuff is lame." No foam.
- On his iPhone: "the current doesn't seem to do anything, still very boring water... I want more dramatic simulated water."

**Sky**
- Visibility and precipitation are independent. Visibility runs from infinity down to pea soup, by Koschmieder.
- Haze fades to one smooth air colour, never showing a cloud through a mountain.
- Cloud shadows come from the sky's own clouds.

**Look**
- The logo and wordmark are saturated green and gold in light mode (Terrain only; the other pages are dark only).

## Live now (57 commits since the evening handoff)

**Repeatability**
- terrain-same repeats. The grass knob eases on the frame clock, and a pinned page redraws the sky cube whole (sky.ts `PINNED`).

**Grass and wind**
- Rank-ordered height. Far-meadow gust colour.
- Gusts in three sizes (16/6/2 m), filtered per axis by footprint.
- `WIND_DIR` corrected to the clouds' world drift (z +0.148).

**Earth under the grass**
- In meadow.glsl `meadowCanopy`.

**Land language**
- New op `path`: a list of 2 to 8 points, `radius`, `scale`, `amplitude`, `height`, `falloff` (island's meaning), and an optional `with` land.
- With `with`, the course follows that land's low ground. route.ts runs a Dijkstra over a GPU survey and keeps at most 64 points.
- New param kind `points`.

**River (lands.ts)**
- RIVER, `passed` (the passes), and CHANNEL. CHANNEL is a union-min with a level bed at -4 m, walls about 50°, a corridor of 130 m, and its soil wins over the grass because GRASS now comes before CHANNEL.
- Sea is at -2.2. The middle place is 82 m at 265°.
- A replace judges slope over 2 m (land.ts ~563, was 30 m).

**Sky**
- Visibility is a number of km or the string "infinity", on a log slider from 5 m to 300 km, then ∞.
- The air colour comes from a cloudless second cube at 32 bearings.
- Rain no longer fogs.
- Cloud shadows (sky/shadow.ts and shadow.glsl): two 256² maps, 4 km and 60 km.
- The cube is redrawn one face per frame into a back pair.

**Water**
- Wave-equation sim, ported from Evan Wallace's WebGL Water (MIT per its header; credited in LICENSES.md).
- 256² over 96 m, following the middle ray's water hit, with B-spline slopes. Banks are walls.
- Flow is baked into the ground texture and advects the sim.
- A planar land mirror (mirror.ts, 0.35 resolution, governor knob `mirror`).
- waves.glsl: 8 filtered wind waves for detail and the far field.
- Light is plain: reflection plus the bed through the water, darkened with depth by the Secchi relation from the Water section's Visibility. No tint, no foam.

**Settings**
- A Water section on Land holds Sea level, Current (m/s) and Visibility (m, default 16).
- Orin rejected a "lively" knob as a second word for wind.

**Docs**
- docs/phylomorph/water.html: the research, a ranked plan, licences.

## Next (in order)

1. **Water cost is over budget.**
   - Clean timing, 700x440, idle: water 3.4 ms plus mirror 1.3 ms at the default view. Earlier rounds' figures (about 1 ms) were taken under load and were wrong.
   - The sim pass reads 0 under a pinned clock, so it is unmeasured.
   - Get clean per-part timings (sim, waves, mirror, shading), then bring the default view under 1 ms and the worst case under 1.5 ms before any more look work. The mesh floor was 3 ms at pitch -10 even with a trivial shader (round 1 finding): look there first.
2. **Change the method for the water look.** Six rounds of brief-and-composite stopped converging.
   - Build a water lab: one small page with just the river and bank, a fixed camera, live wind and current sliders, and Shawn's reference pictures or videos (asked; none given yet).
   - Judge changes moving, side by side.
   - Target: dramatic shape (chop at wind 30, rushing current at 5 m/s with streaks, boils and eddies at the bends), reflection, transparency. At wind 30 the desktop default view is still flat grey, because roughness filtering averages the far waves. The analytic far field needs real visible wave shape, not only a sheen.
3. **iPhone.** Shawn's report showed tier 4, mirror off, and the sim dropping steps after long frames (since fixed: resync after pauses over 2 s, 15 steps a second at low tiers; the cube is spread over frames). Ask him for About → Debug → Run bench with cumulus and with wind.
4. **Open checks.**
   - Narrow banks under ~8 m keep partial grass (material grid 128² a level).
   - The far-bank scalloped band is land geometry.
   - Moon glitter is unverified.
   - Water-line run-up is unverified from the default view.
   - Cloud shadows: low-sun offset unverified. They cost 0.7 ms per remake, over 0.5 ms, with no governor knob.
5. **Earlier items still open** (evening list): grass thinning 3-6 m band, ground coverage targets, canopy texture, iPhone tier 4 seams (possibly the old gust swirl, now fixed), the "Hill in the middle of an ocean" sea -100 bug, Blend label, cells.branching, stars at Bortle 8, stage 4 tail, dashed grooves, snow by moonlight, moon libration.

## Notes
- 19 agent worktrees sit in `.claude/worktrees/`. All their work that was kept is merged. The first river attempt's worktree holds uncommitted broken work. Clean them up once Shawn agrees (do not discard without asking).
- One commit on main still says "WIP ... Not for main" (the channel work that came in with the route). The code is wanted; the message is stale. History is not rewritten.
- After a preset change: `UPDATE_GOLDEN=1 node --test tests/terrain-language.test.ts`, then `npx biome format --write tests/terrain-language.golden.json tests/terrain-language.ops.json`, then `node scripts/terrain-same.ts --record`.
- The gate can fail when agents load the machine in parallel (quick is 10 s hard). Run checks on an idle machine.
- The designer's tokens row needs Shawn's `/usage`.
