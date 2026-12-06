# Handoff: the home page, drawn live

2026-12-06. The Phylomorph home page (https://phylomorph.healtoletgo.com/) is being rebuilt so that every example on it is
drawn live by the library, never mocked up, and moves. Source: `src/phylomorph/home.html`, `home.ts`, `home-kit.ts`,
`home-forms.ts`, built by `scripts/phylomorph.ts` to `docs/phylomorph/index.html`. The old long page is kept whole at
`docs/phylomorph/design.html`.

## Decided by Shawn this session (the design page and the library follow them)

- **Plain is the library's default.** No effect unless asked for: the empty matter `{}` is flat colour.
- **`lit` is removed.** Light and matter interact by themselves: what a scene's lights reach is modelled by its shape and
  matter; no light, flat colour. A contrast colour (uncoloured ink) is never lit; objects (a person, a plant, a hill) always
  have a real colour.
- **No automatic outline.** An outline is drawn only when matter asks for one.
- **A drop is a mound of ink**; merged drops are one mound with saddles; a stroke is a long mound across its width.
- **Translucency 1 lights the whole body** evenly, as a leaf; below ink's own value, only thin parts.
- **A light falls only on matter.** Empty space between a light and a thing stays dark. Haze (light in the air between
  things) is a separate effect, listed as to come; until then the scene's dusk sky is plainer.
- **The light source is a glowing orb** (solid centre, soft edge) and is itself the light that moves.
- **Ink merges at its own depth across things** (things with merge above 0 at one depth share one field).
- **No crossfades.** A change of form happens in the ink: its own drops move, neck, merge and part.
- **Ink does the least work.** `divide(drops, places, k, f)` gives each drop the nearest place with room, decided once,
  shares the thing's real mass (`massOf`: the area its ink covers), and draws a group's places in with its radii.
- **Home page:** one breath for everything (the library's `breath` mover, 6 s): drops swell, leaves lean, parting divides
  on the out-breath and gathers on the in-breath, colour moves a tenth of a full rainbow on each out-breath. One orbiting
  light around every example: a constant-speed circle, once per breath, from behind the camera, past the upper right,
  behind the thing, past the lower left; never seen behind the camera. Grid rows: Plain, Glows, Translucent, Parts into
  drops; columns: a drop, a leaf, a hand (the hand replaces the head: "hands are more intimate").

## How the work is run

- **Mode: prototype** (healtoletgo.com/working.html, section 4). Builders do the least that runs, one picture, under 80
  words back; the designer runs `npm run check` (about 8 s) before each push.
- **One worktree per builder**, in the session scratchpad (`pub` for home-page work, `wt-stroke` for library and light).
  The designer rebases each onto `origin/main`, rebuilds the generated `docs/` rather than merging them, checks and pushes.
- Token ledger: healtoletgo `meta/tokens.md`. Fresh builders with tight briefs have been the cheapest (50 to 60k tokens);
  long-continued ones grow past 150k.

## State and next

- Live and real: the drop and leaf columns, the matter swatches (colour, opacity, translucency, glow, outline), the ink and
  plant form cards, the ensō and leaf build strips.
- Running: phase 3a, the hand column of the grid.
- Next: 3b, the Body form card and a hand build strip; then new matter capabilities (sheen, thickness, back face, pattern,
  relief: still drawings); then the photos as live scene canvases; then haze.
- Known: faint bands in the scene's near ground at dusk; the night hill lines a little fainter; veins show as ridges in the
  loosened leaf (relief, accepted); a mesh's edge gives way all at once, not locally (design section 7).
