# Terrain handoff, 2026-12-11 evening

Read this first, then `meta/grass-continuity-2026-12-11.md` (the brief) and the morning's `2026-12-11-terrain-handoff.md`. References: `meta/refs/meadow-reference-2026-12-11.png` (the target), `meta/refs/meadow-side-by-side-2026-12-11.png`, `meta/refs/iphone-tier4-seams-2026-12-11.png`.

## Shawn's direction this session (keep it)
- **One meadow, seen at different distances.** No zones. Each distance shows what its feature size allows (blades, the canopy, bumps, shading), blended continuously. Never three kinds of grass.
- **A blade's height never depends on distance.** Distance only thins blades, by their own rank. The survivors widen to keep coverage.
- **Near grass is lush grass you stand in.** No visible earth, no flat-bottomed or flat-topped blades.
- **One wind for everything** that moves in it.
- **Ignore mountains and seed heads for now.**

## Live since the morning handoff
- **Meadow look.** Grass colours lightened toward the photo by measured ratio (2.2, 1.75, 1.4), in materials.ts and meadow.glsl MD_BASE/MD_TIP. The meadow opens tilted up 4°: main.ts's `camera: {pitch: 3}` wrapper was overriding the preset and is gone. Tussocks are a fine noise land (seed 23, 3 m, 0.4 m).
- **meadow.glsl is the one meadow.** It holds:
  - the patch field and the blade colours (`meadowBladeCol`, `meadowGrain`);
  - `meadowSun`, the blades' light averaged over azimuth;
  - the share drawn as geometry: 1 to 6 m, then 1/(1+(d−6)/5);
  - `meadowCanopy`: the land under the blades marches the view ray through thin tapering blades, so it never shows a floor;
  - `meadowBend`.
- **grass.ts / grass.vert.glsl:**
  - one field of instanced blades in rings, the view's wedge only;
  - tufts of three from one sunk base, narrow foot, widest a third up, arched;
  - 3.2× denser within 2.5 m;
  - 15/9/3/3 triangles by ring.

  The governor's grass knob is never 0 (1, .85, .7, .55, .4) and eases.
- **msaa.ts:** 4× MSAA for the scene. Rain and snow frames resolve depth for the veil. A failure is `problem()` + `note()`, then the scene draws without it.
- **wind.glsl:** one wind, the clouds' drift direction, veering ≤ ~23°, with gusts travelling downwind. It is read by the blades, the canopy, the far meadow (gust sheen), the water (direction; gusts roughen ripples and foam) and the rain particles.
- **renderer.ts `swaying()`:** a frame that drew blades asks for the next, so grass moves without a drag.
- **Settings button:** wears `--glass`, legible on grass.
- **Smoke:** fixed sleeps cut, ~5.8 s against its 7.5 s budget.

Cost at tier 0 on this Mac is ~3.8-4.5 ms draw, noisy. Phone grass vertices are 0.55-0.79M by tier.

## Next (in order)
1. **terrain-same is not repeatable.** Re-recorded, then `npm run check` failed straight after: desktop-journey 3856 px and phone-night 8795 px differ. The likely cause is the grass knob's 250 ms ease (or another real-clock input) under `__pin`. Make every animated input read the pinned clock, then re-record.
2. **Thinning mismatch.** grass.ts's `share` still thins from ~3 m (1/(1+d/3)), while meadow.glsl draws full share to 6 m, so the 3-6 m band shows ground. Shawn has been asked: fix it with fewer triangles per blade, keeping the phone under 1M vertices. No answer yet.
3. **Ground coverage:** 17% at 30° down, 16% at the default 4°. The targets are <10% and ~0%. measure.sh and the key-colour method are in the old scratchpad; rebuild them if gone.
4. **The canopy texture under the blades.** Shawn: "funny random patterns". Make it read as dark, streaky grass deeper down. With more coverage it matters less.
5. **Wind:** the far gust sheen is faint at 12 m/s, and cat's paws on the sea are subtle. The veil rain leans about z only (~8° off); it was left alone.
6. **iPhone seams:** hard-edged, liquid light/dark shapes on the near ground at tier 4 (see the screenshot in refs). A hard edge is a shader branch or threshold.
7. **Bug:** the "Hill in the middle of an ocean" preset's stored sea is −100, so it shows no water.
8. **Phone bench with MSAA** is unverified. Ask Shawn for About → Debug → Run bench.
9. **Idea, not decided:** one shared model of "what is too small to draw, averaged by footprint" for water roughness, grass sheen and ground relief. Put it to Shawn on its own.
10. **Earlier open items stand:** Blend as a label, `cells.branching`, stars at Bortle 8, the stage 4 tail, the dashed grooves, snow by moonlight, moon libration.

## Notes
- Shawn's own link carried an older land (no tussocks). The default with no address is current.
- After a preset change, regenerate the golden file: `UPDATE_GOLDEN=1 node --test tests/terrain-language.test.ts`, then `npx biome format --write` both json files. Also update the hard-coded expectations in tests/terrain-scene.test.ts.
- After an intended look change, run `node scripts/terrain-same.ts --record` (once item 1 is fixed).
- The designer's tokens row needs Shawn's `/usage`.
