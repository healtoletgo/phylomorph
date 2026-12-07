# Handoff: Land, the air, and how we work (2026-12-07)

Continues `2026-12-06-home-page-live-handoff.md`. Session 400430da ends here, by the new hand-off rule (working.html section 8).

## Where things stand

- **Land study**: https://phylomorph.healtoletgo.com/land.html. Source: `src/phylomorph/studies/land.{html,ts}`, terrain in `src/phylomorph/land.ts`.
  - Two views of one scene: the overview from outside and the person's eye.
  - The land is a real place in real metres: a coast about 260 m north with a bay; ridges 9.5 and 12.5 km south; hills between. Compression (design 11) maps it.
  - Controls:
    - drag to look (a mouse tilts anywhere; a finger tilts only in fullscreen);
    - pinch or Ctrl+wheel zooms; shift-drag pans the overview;
    - Reset and Full screen per viewer;
    - the Sun slider runs the full width, with ‹ › step buttons.
    - Reviewed by orin.
- **The sun and moon** orbit the land on a vertical great circle: up one side, straight overhead, down the other (`sunWay` in home-kit.ts).
- **The air (design 13, id="sky")**, live in e6806d4.
  - The sky is sunlight scattered by air: O'Neil, GPU Gems 2 ch. 16, from the ground.
  - It is computed from the eye along each pixel's real direction, through Earth's geometry (6,371 km, 100 km of air).
  - Surfaces stop at their real distance, the compression undone by R = K(e^(r/K) − 1).
  - Surfaces and air share one light (SURF_LIGHT); the air pass draws the sun's disc.
  - Stars: 800 faint glowing drops, hidden by a lit sky.
  - The painted haze cue is off where an air exists.
  - Words reviewed by orin: `air`, `dust`, `wind` (named, not built).
- **Pattern source `up`**: how much a surface faces up, 0..1. Reviewed. **backFace** widened to every surface (partly: see open).

## Open, in order

1. **Noon mountains are too pale or hazy.** Real air at 10 km should leave them clearly visible and bluish. Check the mountains' own colour and SURF_LIGHT; measure against real transmittance first.
2. **The overview under air** is an unchecked simple version (black space, stars, surfaces in the eye's haze).
3. **The sun's light on the land** should take the air's colour (red at sunset), with the sky's light as the land's ambient. Night land is pitch black: there is no moonlight in the air yet.
4. **orin's merge findings on the sky-sphere commit (2f40ab2)**, not yet fixed:
   - `o2.w` carries both the back-face flag and `back`, so meshes get up to 3× the back-light;
   - scene.ts `items.push` and the per-frame re-evaluation;
   - remove `clear` and `G.lens`;
   - put `worldUp` in Projection;
   - backFace doesn't cover every axis.
   - A partial patch is in the scratchpad (`sky-merge-fixes-partial.patch`) and in wt-land's stash ("sky merge fixes, stopped by Shawn"). The sky sphere itself is gone, so re-check which still apply.
5. The wind as the air's `wind`, one reader for the stems (design 13; R6).
6. Earlier opens are unchanged (see the 12-06 handoff): the glow halo, step 4 compositing, design 12 step 4, tree visibility from outside (the K = 3 m question).

## How we work (changed today; healtoletgo working.html)

- **Prototype ships on the quick check** (`npm run quick`, about 1.5 s; a ship about 6 s). The full check (about 25 s, the Chrome look checks) is for production only.
- `npm run shot` takes pictures. The project's `CLAUDE.md` is the builders' map.
- **Pictures stay out of the designer's context.** Builders check them against the acceptance line; the designer opens a small crop only to judge a look.
- **After five rounds on one topic, change the method.** The air proved it: a bubble around the disk failed; Earth's geometry from the eye worked first time.
- The designer hands off at about 3 h or 200k context. Ledger rows record increases, with a main-thread row per session.
- The scratch ship script is `$S/ship.sh <worktree> <abs msg file>`, with S=/private/tmp/claude-501/s/512854350712. Worktrees: wt-land, wt-cam, pub, wt-hand.
