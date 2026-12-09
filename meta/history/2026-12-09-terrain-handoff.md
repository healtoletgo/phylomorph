# Handoff 2026-12-09: the terrain page

Live: https://phylomorph.healtoletgo.com/terrain/ (source src/phylomorph/terrain/, copied to docs/phylomorph/terrain/ by
`npm run build`; the build stamps built.js and versions the script URLs). Last build 3:38 PM (commit 0835956).
Design: meta/terrain-world.md (the world model, Orin's reviews, the sky phenomena). Local lab with third-party
author code stays in spikes/mountain-shaders (gitignored, never commit).

## What the page is
- Land: a config language of steps (sources noise, cells, cone, island, flat; filters gullies (our own clean-room
  erosion), curve, terraces, blur, sharpen, round; merges blend, detail, regions, multiply, mask, warp, carve, replace,
  union, scatter). Heights in metres, no renormalising, every step a function of world position, positions polar from
  the centre. Config version 6: { version, land, sea, sky: { weather, celestial, rays, contrails }, camera: walk
  {distance, angle, yaw, pitch, time} | orbit {yaw, pitch, range, time} }. migrate.js converts older versions.
- World: built around one eye that never moves (pan/tilt/zoom only). Radius = min(300 km, horizon + farthest the
  tallest peak shows) from eye height; Earth's curve; log-polar mesh in bands; nested height levels; per-azimuth
  horizon table skips hidden land; heights cached per eye position.
- Sky: takustaqu/atmosphere (MIT, vendored, star shader patched for anti-aliasing): live in walk, a dome from above;
  drawn dry (our particles are the rain and snow); clouds, visibility, wind sliders each do one job; fog from a small
  fog cube redrawn every frame (averaged across bearings); planar mirror reflection of the sky in walk (stars in calm
  water); rainbow via a trace of rain passed to the library; aurora, meteors, dark sky, rays, contrails on by default.
- Rendering runs in a worker (render.js on an OffscreenCanvas; worker.js; `?inpage` runs the same renderer in the
  page). Protocol: page → init/config/camera/viewport/debug; worker → status/spots/stats/lost/error. The page owns
  config, camera and glides; the worker owns everything from the GPU or heights.
- UI: one collapsible panel (Land, Camera, Sky, footer with build, Reload, fps·tier, copy), compass strip with sun and
  moon, status indicator (spinner + message log, persisted, capped, merged), phone edit sheet, catalogue, gestures
  (drag, pinch/wheel, double-tap faces the sun or moon or fits).
- Performance: quality governor (5 tiers, decisive, never mid-drag), phone memory ~36 MB, desktop ~165-210 MB,
  land caches capped. `npm run terrain-perf` (~10 s, ad hoc, not a gate): long tasks, first frame, phone memory.

## Gotchas
- Headless Chrome doesn't show the worker's canvas: use `terrain/index.html?inpage#c=...` for pictures.
- Browsers cache ~10 min; the panel footer offers Reload when a newer build is on the server, and shows a spinner
  while GitHub deploys.
- Shawn's iPhone debug text (copy button) is the best evidence: tier history, memory, context state, messages.

## Open
- Mountains aren't reflected in the water (the mirror draws only the sky); the sun/moon may show twice on water.
- First frame on desktop ~4 s, at its budget since the mirror round: find what grew.
- Stars: ~17% still differ between frames 0.3° apart (was 37%).
- Not verified on a real phone since the worker round: stars, governor, cache, context-loss restart, the ?inpage
  fallback on older iOS; the edit sheet and panel controls weren't spot-checked after the worker round.
- The default peak start re-bakes the levels once after the first view (a possible pop).
- erosion.ts (an MPL/CC port of runevision) and the old mountains study page are still in the public repo, waiting on
  Shawn's call: switch them to gullies or retire them.
- Rain still reads a little sparse in the middle distance; the 92 km height label clips on phones.
