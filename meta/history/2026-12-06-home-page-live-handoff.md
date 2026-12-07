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
- **A light only adds light.** A thing shows its colour x (ambient + the light reaching it); nothing darkens below that.
  `ambient` (a scene setting, default 1, so no lights means plain) is the light that falls everywhere; the palette's Day and
  Night set it. Less ambient reaches into creases (ambient occlusion), only where a scene asks for lighting. Reviewed by orin.
- **Opaque by default:** translucency defaults to 0; "ink's own" (INK_TRANSLUCENCY) is asked for.
- **Matter gained** sheen, pattern (terms: source, curve, at, width, period, axis colour|normal, amount, toward; relief is
  a normal term), backFace; strokes gained orientation (never below 0.12 of their width) and crossSection (round, folded,
  grooved). Pattern's shape was reviewed by orin; mask, data sources and a thickness axis wait until built.
- **Home page:** one breath for everything (the library's `breath` mover, 6 s): drops swell, leaves lean, parting divides
  on the out-breath and gathers on the in-breath, colour moves a tenth of a full rainbow on each out-breath. Parting takes two breaths: whole through one, apart through
  the next, transitions in the last second of each out-breath, so the light circles both forms. One orbiting
  light around every example: a constant-speed circle, once per breath, from behind the camera, past the upper right,
  behind the thing, past the lower left; never seen behind the camera. Grid rows: Plain, Glows, Translucent, Parts into
  drops; columns: a drop, a leaf, a hand (the hand replaces the head: "hands are more intimate"). The hand is the body's own
  right hand in its lotus pose, seen by a camera at its own eyes. The orb's strength is 0.6 against ambient 0.55. On a
  phone the grid stacks.

## How the work is run

- **Mode: prototype** (healtoletgo.com/working.html, section 4). Builders do the least that runs, one picture, under 80
  words back; the designer runs `npm run check` (about 8 s) before each push.
- **One worktree per builder**, in the session scratchpad (`pub` for home-page work, `wt-stroke` for library and light).
  The designer rebases each onto `origin/main`, rebuilds the generated `docs/` rather than merging them, checks and pushes.
- Publish with `scripts/ship-worktree.sh <worktree> <message-file>` (rebase with autostash, build, lint, check, commit, push; stops on failure and
  saves the work). Builders never `git reset --hard`; in prototype mode they still lint and type-check.
- Token ledger: healtoletgo `meta/tokens.md`. Fresh builders with tight briefs have been the cheapest (50 to 60k tokens);
  long-continued ones grow past 150k.

## State and next (updated late 2026-12-06)

- Done: every grid cell, all eleven matter swatches, the three form cards and the three build strips are live.
- Next: the photos (hero, study cards, scene shots) as live canvases; haze; the thickness swatch's weak rim; the fold's
  midrib valley is still faint; the hand's beads are larger than the drop's (it holds more ink); bands in the near hills.
- Known: faint bands in the scene's near ground at dusk; the night hill lines a little fainter; veins show as ridges in the
  loosened leaf (relief, accepted); a mesh's edge gives way all at once, not locally (design section 7).

## Later the same day (rendering unification and the look)

- **Design section 10:** form makes 3-D surfaces; matter renders them (camera, ink buffer, merge, light, every
  property). Steps 1 (cleanups) and 2 (one surface record, kind branches 7 to 2) are done; step 3 (one edge) began with
  occlusion no longer reading silhouettes as creases. Still to do: one distance-to-edge for halo and outline, one
  compositing by depth, one set of bones.
- **Light:** the home orbit is a distant sun (a directional key), drawn as pure glow, brightest at its centre. A glowing
  thing's fill is its glow. One softer (wrapped) light law for all matter. A fully lit matte surface peaks at 0.85 of its
  colour (EXPOSURE), leaving headroom for gloss; the sun's strength is 1 - ambient.
- **Ambient:** a soft dome; continuous with the sun's height (0.3 to 0.95); meshes carry per-vertex occlusion and
  thickness (src/ink/occlusion.ts).
- **Translucency:** a standard model (Frostbite-style transmission, Beer-Lambert absorption by thickness) plus
  screen-space subsurface scattering; a folded cross-section is a thin sheet. Open: backlit should be luminous (brighter
  than front-lit), side bleed subtle; Shawn keeps finding it not realistic enough; a reference picture was asked for.
- **Leaf:** the vegetation study's venation, a 48-point spine; veins are `raised` strokes that write only a relief layer
  (distance to centreline, MIN blend) read by the blade as a lean and a tint; panels bulge between veins (BULGE 0.5).
- **Home grid:** three scenes (drop, leaf, hand) under one row of toggles: Glowing, Translucent, Transparent, Glossy,
  Divided, then Colour (off: white). Reviewed by orin. Blue sky behind every example. Fingers curl ~31 degrees with the breath.
- **Open:** glow halo widths (fold into step 3's distance to edge; an attempt is in the scratchpad as glow-attempt.patch,
  not durable); grooved strokes on the relief layer; a few tiny specks on the leaf; the mesh record slot shared with
  cross-section.

## To do (ideas from Shawn)

- **An age slider for the body** (Shawn, 2026-12-06): from adult down to a newborn, then on back to conception: the
  infant, the foetus, the embryo, down to a single cell. A form mover (age), in the same family as a plant's growth
  from seed and ink gathering from drops: one changing form, matter kept, no crossfades, the body's own ink reshaping
  through each stage. Good for Phylomorph's plant, human and mercury animations alike (a person and a plant growing from
  a single drop of ink, and returning to it). Needs a design (what drives the shape at each stage: scaled proportions,
  a rig per stage, or a continuum of the mesh) and orin before it's built.

## Evening (light, matter and the controls)

- **Home controls:** Matter ▾ (Glowing, Translucent, Transparent, Glossy; Colour: Natural | White | Custom | Cycle) ·
  Form ▾ (Divided, Growing) · Background (Land | Space | Studio) · Light (on Land: Moving, a day, or Day | Dusk | Night;
  in Space or Studio: Moving, circling, or eight directions). Day and night belong to land. One list in
  src/phylomorph/lighting.ts serves the home page and the light board (docs/phylomorph/board.html). Reviewed by orin.
- **Scenes:** a drop (natural gold, a real colour), a branch reaching in with a few leaves (plants.ts parts; leaves take
  their curl `side` from their rest heading), the body's own right hand seen from its eyes (lotus pose), its fingers
  curling with the breath. Growing: the branch grows from a bare twig and back; the hand ages 1 to 90 and back
  (MakeHuman's own age shapes, baked: body.bin `age` block, body.ts atAge).
- **Light:** one sun arc everywhere (rises behind the camera, overhead, sets at the lower left); with land the horizon
  decides the day; the sky follows (blue, red dusk, black night).
- **Translucency:** light travelling inside the material (a march toward the light, exp(-sigma d)), plus forward
  scattering (Henyey-Greenstein, brightest where the light sits behind), tuned on the light board against Shawn's
  reference sheets (refs/, local, not committed). **Transparency:** Fresnel (Schlick), like glass.
- **Process:** scripts/ship-worktree.sh publishes a worktree (rebase, build, lint, check, commit incl. scripts and
  package.json, push; refuses leftovers). Builders never hard-reset. Briefs name the method.
- **Open:** the hand and leaf still less voluminous than the references when translucent; the glow halo (step 3:
  distance to edge); steps 4 and 5 (one compositing, one set of bones); the sun's disc on its own canvas (fold into
  compositing); clothes and face don't age; the scene's and study's leaves still take the default curl side.
