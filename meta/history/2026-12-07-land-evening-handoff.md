# Handoff, 2026-12-07 evening: the Land study, all major parts live

Start here. Earlier today: 2026-12-07-land-ui-and-gpu-handoff.md (morning state), and the designs in this folder:
- light-and-air v5;
- 14, the moon (celestial bodies);
- 15, weather, with its "Round 2";
- 16, the page UI, with its additions;
- 17, the land form and World;
- the GPU drops plan.

## Live on main (b8c8b3d), all published
- **Page (design 16):**
  - one full-window view; Eye/Overview;
  - a scrolling control dock: Sun, Weather, Clouds, Moon age, Moon latitude, World;
  - compass and tilt buttons (tap: face north / level);
  - Reset, Full screen, About (with Diagnostics and a Copy icon);
  - the Sun and Moon age ribbons are endless.
  
  Shawn: "new UX is awesome".
- **iPhone:**
  - the white view after sunset is fixed (WebKit framebuffer size, bebbd2d);
  - the bottom bar shows (fixed insets, 6831d67);
  - the lens is set on the longer side (421f8e9), so there is no portrait wide-angle stretch.
- **Terrain (design 17):**
  - a GPU height field from the world's number;
  - `numberOf(part)`;
  - the coast is where the land goes below sea, with about 22–26% of the horizon sea, to the east;
  - the range looms about 12° above the horizon, 8.5–14.5 km out, snow line 1,900 m;
  - the ground is one-sided, with no dashes (b8c8b3d).
- **The moon (design 14):**
  - a lit sphere with the NASA map, Lommel–Seeliger reflectance and faint earthshine (8e-3);
  - Moon age and Moon latitude;
  - eclipses from visible(p, body);
  - symbolic moonlight.
- **Weather (design 15, round 2):**
  - zero to two distinct layers per weather number, with high wind 2–4× and ≤45°;
  - no tiling;
  - clouds lit by the sun reaching each point (the afterglow);
  - the shadow bug fixed: deep shadow was read as "no key" and lit in full, which gave the blue patches and black rings.
- **The tree:** the originals' leaf() and bough code; leaves 1.6× larger, glossy, translucent only when backlit, never
  glowing; detail by size (c1d163d, 757264f).
- **Drops on the GPU, steps 1+2 (8d1e35b):** view.ts with its parity test; round discs.
- **Gates:**
  - the look checks draw again: a sampler-unit clash blanked every page but Land from 86b2a57 to 9a3e2d2. That was live
    on the site too;
  - shot browsers always die (856ac64);
  - ship.sh refuses merge markers and failed builds;
  - the CI parity test runs.

## Left, in order
1. **Gates:**
   - ship.sh's check must equal CI's (biome on the whole repo, plus tests);
   - quick takes one picture per study page, so a blank page can't ship.
2. **GPU drops, the rest:** the turn frame is still about 28 ms of CPU. Ground, stars and discs as world drops; strips
   kept per array; wind as a vertex-shader bend.
3. **Clouds:** gold and orange near the sun (muted now); mackerel is faint; the half-resolution cloud term; a motion check
   at real seconds; light shafts.
4. **Moon:** the Overview moon as a lit sphere; clouds lit from the moon at night; review MOON_RADIUS 0.275°,
   MOON_SCREEN 0.9 and RING_SHARE 0.12.
5. **Terrain:** snow dulled by haze; re-measure the sea's share; the Overview's dark patches.
6. **Light v5:** step 4 (water) and step 5 (the ink grade).
7. **Small:**
   - remove page({redraw});
   - phylomorph's own playwright-core;
   - orin's merge review of the compass/tilt actions, the lens change and Diagnostics-in-About;
   - Ink, Plant and Body pages on to `control(...)`.

## Lessons today
- Check every Pages deploy after shipping. Four ships sat unpublished behind a failing CI test.
- A failing gate is a bug, never "the machine". The ink-light failures hid a live blank-page bug for hours.
- Any sky or light change gets a sunset and sunrise comparison before it ships.

## Tokens
About 72 agent runs, about 5.6M tokens (healtoletgo meta/tokens.md). Designer: session est. $60.64, week 8% used.
