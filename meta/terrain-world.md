# Terrain: the land as far as you can see

Status: design, for review. Builds on the terrain page (src/phylomorph/terrain/), after the move to metres.

## Intention

Phylomorph is a reality relative to its viewer (meta/intention.md). The terrain is built around one viewer at the
centre of the land: as much of the Earth as they could see from there, with detail falling off with distance from
them, and nothing beyond. Other placements (the view from above, standing in a lake) are cameras put into the same
model; they never change the model.

## The model

1. **The land is a function.** Height h(x, z) in metres, defined on the whole plane, deterministic from the
   config. Every step is defined everywhere: scatter seeds per world cell, not within a disc. Growing what we
   build only reveals more of the same land; it never reshapes what is there.
2. **One viewer, at the centre.** The eye is at h(0, 0) + 1.7 m (or wherever the config puts the centre's
   eye). Positions in the config are polar from the centre (distance in metres, angle in degrees).
3. **A fixed radius, larger than anyone can see.** We always build out to R_build (proposed 300 km). The rim is
   never seen: the curve hides low land beyond the horizon, and haze at the weather's visibility hides the rest.
   Horizon from eye height h: about 3.57 km x sqrt(h in m); a peak of height H beyond it shows out to a further
   3.57 km x sqrt(H). `size` stops being a value; R_build is a constant of the page.
4. **The Earth's curve.** Each point is lowered by d^2 / 2R_earth (d its distance from the centre) when drawn.
   At 10 km, 8 m; at 50 km, 200 m; at 300 km, about 7 km. Far peaks sink behind the horizon by geometry.
5. **Detail by distance: a log-polar mesh.** Rings whose spacing grows with distance from the centre, so each
   cell covers about the same angle seen from the eye. Cost grows with log(R_build), so 300 km costs little
   more than 5 km. The height function is evaluated per vertex on the GPU, and its detail is filtered by
   distance (noise octaves finer than a cell at that distance are left out).
6. **Steps as functions of position.** Sources and pointwise filters (noise, cells, cone, island, flat, curve,
   terraces, gullies, the merges) are evaluated per point. Neighbourhood filters (blur, sharpen, round) become
   per-point filters at the local detail scale. Simulations (droplets, thermal, dla) need a uniform grid and many
   steps: they apply only within a near region on a grid, or are dropped. Open: which.
7. **One model, every camera.** Walk view and the view from above draw the same geometry: the same curve, the same
   log-polar rings. From above the whole cap shows as a curved shell, detailed at the centre and coarsening
   outward; zoom reaches from the whole cap down to a few hundred metres. Only costly looks are approximated
   from above (the sky as the dome's cube texture, rain and snow inside the dome, lightning late); shapes never.
8. **The sky.** In walk view the library draws the sky by direction (at infinity), behind the land. From
   altitude the true horizon dips below level by about sqrt(2h / R_earth) (about 2 degrees at 4000 m); the land
   fills down to it, and the library's near-horizon sky shows above it. From above, the dome rests on the cap's
   rim.

## What changes in the config

- `size` goes (R_build is fixed). `height` stays a vertical scale in metres, or goes if every source gives metres
  directly. Open.
- All lengths in metres, angles in degrees (already decided).
- Optional: where the centre's eye is (on the ground at the centre, by default).

## Language check

- Words: removes `size`. No new words planned; "R_build", "log-polar" are internal. If the eye position becomes
  a config value it needs a word (`eye`? `camera` already exists: reuse `camera` with mode walk).
- Kinds: a land stays a list of steps; a step stays a function of position. Simulations become second-class (near
  region only) unless dropped: a hole in "every step works everywhere".
- Kernel: everything reduces to h(x, z) composed from steps; the mesh and curve are drawing, not language.
- Second paths: none intended; the view from above uses the same mesh and curve as walk.
- Holes: simulations and neighbourhood filters on a non-uniform mesh (item 6).

## Order of work

1. Metres everywhere (in progress).
2. Steps defined on the whole plane, scatter per world cell.
3. Log-polar mesh evaluated per vertex on the GPU, curvature, fixed R_build, haze to the visibility; both views.
4. Detail filtered by distance; neighbourhood filters per point; decide the simulations.

## Review (Orin, 2026-12-09): ACCRETING, build after these fixes

1. No renormalising. Today each step's land is rescaled to its min and max over the whole baked area, and `sea`
   is a fraction of the final range: both depend on the whole land, so item 1 is false until they go. Every step
   works in metres; `sea` is a level in metres; `curve`, `terraces` and `replace` take heights in metres.
2. `height` goes: sources give metres directly (migration: old 0..1 x 0.18 x height).
3. `size` goes, with bakeRes(size) and gridOf(size).
4. Simulations (droplets, thermal, dla): dropped (Shawn, 2026-12-09). Their templates move to gullies or cells.
5. The walk camera takes `distance`/`angle` from the centre, like `cone`; the lake list is a UI shortcut that
   writes them (today `camera.spot` is an index that changes meaning when the land changes).
6. Orbit's `distance` (range to the target) is renamed `range`. The mesh centres on the eye, not on (0, 0).

## Sky phenomena (Orin, 2026-12-09: KERNEL, build with the library's own words)

    sky: { weather, celestial, rays, contrails }
    celestial := preset name | { bortle, meteors, radiant, aurora }   (same shape as weather; presets dark-sky, perseids, ...)
    rays, contrails := 0..1   (amounts; off is 0; no boolean spelling)

- On by default, shown when conditions allow: dark sky (Milky Way follows from bortle; no milkyWay key), aurora modest,
  meteors at a watchable rate in the thousands ZHR (labelled as such, not a real shower), rays on, contrails rare.
- Optics (rainbow, halos, sun dogs) have no word: they follow from the conditions. For the rainbow the sky library is
  given a trace of rain while ours falls with the sun up, an internal adapter, commented where it is passed.
- No UI-only toggles: the panel's switches write 0 or the default from the one defaults table.
- bortle is a fact of the place, kept in celestial because the config has no place kind; never in weather.
- rays needs cloudScale and forces two-pass drawing on cloudy frames: measure the frame cost.
