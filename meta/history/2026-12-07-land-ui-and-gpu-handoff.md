# Handoff, 2026-12-07 afternoon: Land study (light, UI, iPhone, GPU drops in flight)

Start here, then read the designs named below. Earlier handoff: 2026-12-07-land-and-air-handoff.md.

## Shipped today (origin/main)
- Light and air v5, steps 1 to 3: Hillaire air, horizon map, bounded exposure, no flicker (43fca38, 739b828, 48285f0).
  The air volume in eye directions (86b2a57); draw on demand (d32d651); `npm run cost` (259df14, 0820f36).
- Discs 3° across (4487700). The moon has no glow.
- a908f75: drops reused when only the light changes. Sun-slider frame 26 to 5 ms CPU.
- iPhone white view after sunset: the cause was a framebuffer attachment size mismatch that WebKit rejects (bebbd2d).
  Shawn confirmed it is fixed. Also NaN/Inf hardening (6a2efca, `#nan` hash) and the half-float clamp (d2e8263).
  `npm run webkit` (shot-webkit.ts, `--strict`) is part of quick. It imports playwright-core from ~/projects/glyphrunner,
  which should become phylomorph's own devDependency.
- Diagnostics panel (8908e4b). Design 16, the page as one view with its controls (1216599), and the cleanup after orin's
  merge review (3d029ea). The view fills the window (1a772c2). Its `page({redraw})` hook is unused, so remove it.
  Shawn: "new UX is awesome".

## In flight
- **The GPU drops** (plan: 2026-12-07-drops-on-gpu-plan.md). The work is **uncommitted in wt-land**
  (/private/tmp/claude-501/s/512854350712/wt-land):
  - view.ts with its parity test;
  - resident.ts;
  - world drops projected by transform feedback;
  - leaf normals;
  - round sun/moon discs in FS_SKY.
  
  `npm test` and quick pass. `npm run check` failed 17 ink-light checks, but the base build fails the same 17: the
  machine was loaded by 8 orphaned headless Chromes, now killed. Next: re-run check on an idle machine, then ship
  steps 1 and 2, then steps 3 and 4 (meshes, stars, discs as world drops; the per-leaf pivot for back faces). The turn
  frame is still about 60 ms.
- **The shot tool always kills its browser** (a builder in wt-cam). That fixes the orphans at the source.

## Queue, in order
1. Finish the GPU drops (above).
2. **Land's tree drawn by the originals' code:** growth.ts leaf() :196 and the bough at about :925, instead of
   land.ts:277-308's substitute, with the world's light, shadow (visible), air and wind acting on it. Shawn: "the trees
   should look like the originals, not blobs", "yet participate in the world physics and lighting". The diagnosis is in
   the plan's last section. The original's tree canvas would not draw under shot; fix that first, to have a target.
3. Design 17: terrain like Shawn's reference (meadow, foothills, alpine range to the coast) on the GPU, plus the World
   control (2026-12-07-land-form-and-number-design.md, with orin's changes).
4. Design 14: the moon as a celestial body, Moon age and Moon latitude, eclipses, and symbolic moonlight (the phase
   changes the night by at most about 1 stop; the night is always readable).
5. Design 15: weather and clouds.
6. Light v5 step 4 (water) and step 5 (the ink grade); the dim sunset zenith and dusk land.

## Tokens
54 agent runs today, about 3.8M tokens (healtoletgo meta/tokens.md). The designer's own row is still to log: ask Shawn for
/usage.
