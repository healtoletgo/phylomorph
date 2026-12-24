# Landfall backlog (one list, since 2026-12-15)

The one backlog for Landfall. The order follows the project's values: simple, then normal, then elegant, then spectacular, then performant. Within that, things that are wrong come before things that are slow. Take items from the top. When one is done, tick it and add the commit. Find an item's evidence through its source tag:

- **[R]**: meta/design/landfall-review-2026-12-15.md (the plan)
- **[F]**: meta/design/flows-and-media.md (decided 2026-12-15)
- **[L]**: meta/reviews/2026-12-15-language.md (Orin)
- **[W]**: meta/reviews/2026-12-15-water-sky.md
- **[G]**: meta/reviews/2026-12-15-ground-core.md
- **[E]**: meta/reviews/2026-12-15-errors.md
- **[C]**: meta/reviews/2026-12-15-code-quality.md
- **[H]**: the handoffs in meta/history/

Sizes are S (an hour), M (a session) and L (several). The old Land study's backlog is in archive/backlog-land-study-2026-12-11.md.

## Arising: the next four weeks (moved from the design's Order of work, 2026-12-22)

Each week has a question about how it works and something beautiful to show for it. An experiment that gives only one of those isn't finished. The weeks are limits on how long to spend, not promises. If a week runs out, keep what was learned and move on. Afterwards come a hand, a larger meadow, reflections and more of the language. The reasons for the order stay in the design (Plan › Order of work).

- [ ] **1. The machine.** Saving, undo, Show the work, phone timings, signals from outside. To see: move the Sun over the mountains, and watch what is worked out. Answers: how much does the kernel find by itself, and how much is arranged by hand?
- [ ] **2. Within reach.** One plant: petals, veins, shadows. Being noticed, then changed. To see: a flower near your hand that belongs to the valley behind it. Answers: can something near and detailed share one description with something far and smooth?
- [ ] **3. The answering world.** A thought tied to the plant, one transition, breath and a bell, a companion. To see: speak to the flower, and the landscape answers. Answers: can nature, words and controls take part in one experience without special machinery?
- [ ] **4. A meditation.** One whole practice in Bell & Silence, on a phone, through pause, lock and failure. To see: a place to sit with, better than what the app has now. Answers: does the library improve the app it was made for?

## Arising: everything Landfall shows (Shawn, 2026-12-23)

"Visual feature parity with Landfall, all object types, textures, looks." Landfall's own code is ported, never approximated. A thing is done when the Eye and Landfall look the same side by side at one bearing, field of view and hour. No new controls come with it. What stands on the land is a layer (src/arising/light.js).

- [x] Trees, ferns and shrubs, with their bark and leaves (plants.js).
- [x] Rocks and boulders (rocks.js).
- [x] The meadow's map (where grass stands: not on rocks, steep or bare ground), then small stones, meadow flowers, and the ground's looks: soil, thin turf, broken rock faces, snow.
- [x] Shadows: the land's, the trees' and the rocks', on the land, the grass, the plants and the rocks (shadow.js). The sea's glint does not know them yet; clouds come with the weather.
- [x] Grass under a low sun: Landfall's glows warm and yellow where the sun comes through it; the Eye's stays dark green (bearing 60, 17:00).
- [x] Seed heads on the grass, in patches, on taller stalks (head_shapes.wgsl).
- [x] Seeds drifting on the air by day and fireflies at dusk (airborne.js).
- [x] White cedars and paper birches, as round Ottawa (Shawn, 2026-12-23): the cedar's shape, flat sprays and stringy trunk, the birch's white peeling bark. Design: meta/design/cedar-birch.md. Tulku has it.
- [ ] The land's heights differ from Landfall's far out: up to 98 m at 5 to 17 km (Tulku, 2026-12-23). Find the cause.
- [x] The water (water.js): the river at Landfall's level, its current, ripples, swell, standing waves and painted whitewater, and the sea's surf; the bed seen through it, and the sun's image in it.
- [x] Clouds: the cumulus of the V8 weather, by day, at sunset and at night (clouds.js).
- [x] The clouds' shadows cross the land, the grass and what stands there.
- [x] The moon lights the clouds, with rings of colour where they are thin before it, and they move along when the hour is scrubbed, their shadows with them (Landfall's own, 2026-12-24).
- [ ] The clouds do not show in the water. They cost the desktop 1.5 ms at the phone's size, the phone 4.5.
- [x] The water mirrors the land (mirror.js, Landfall's way; meta/design/water-mirror.md).
- [x] The moon has its face, its glow and its eclipses, behind the clouds (moons.js; Landfall's own). By night on the desktop at the phone's size: the moon 0.1 ms, the clouds 1.3 in a view of mostly sky (1.1 by day). The phone is not measured.
- [ ] Most layers' files in src/arising have no `// @ts-check`; the eight that read the scene's state show 63 type errors when it is on. S.
- [ ] The water does not mirror the bushes, the boulders, the clouds or the moon yet (the trees since 2026-12-24), and its bed is one colour (`BED`), though the kernel now gives the land's (`landCode`).
- [x] Grass stood in the river until the blades read the meadow's map (Tulku).
- [ ] **The plants' and the clouds' cost on the phone.** The iPhone (6012a088, 2026-12-24, pan at 78°, blades off, before it slowed down) takes 23.0 ms: the plants 7.4, the clouds 4.5, rocks, stones, water and the grass code 0.4 or less each. Since then each piece in view is worked out once a picture, not at each corner: on the desktop, panning 1.37 to 1.00 ms, looking over the meadow 2.67 to 1.54. The phone is not measured since. What did not help: half-size numbers and packing between the corners and the pixels (both slower), reading the bark only for wood (no change). The clouds: about three quarters of their time finds where cloud is (some 28 to 45 noise reads a pixel). Skipping tiles of clear sky was tried and taken out: no gain, as most of the sky in a view has cloud in it. What is left is to keep the picture of the clouds from one frame to the next, since the Eye stays in one place. Measured since (e46049a0, warm, pan at 78°, blades off, about 32 ms): the plants 8.2, the clouds 6.6, the grass code 2.0, water 1.6, rocks 1.2, stones 0.7; spinning takes 41 ms, 24 frames a second. Drawing the land, the sea and the sky only where nothing solid stands before them, by a stencil, took 11 to 24% off a frame on this Mac and was taken out again: the iPhone left mountain faces and ground black (307ed21b), which no Mac browser shows. That phone run's times (13.5 ms) are too low for the same reason. Finding where each pixel's ray meets the land (the hits pass) now solves the crossing directly instead of halving 16 times (radial.js, terrainCell, terrainSlope): 0.82 to 0.52 ms on this Mac, 0.95 to 0.82 at the feet. The land asks for no noise that cannot show: 11 to 17% off its lighting. The CPU's listing of the blades: 1.9 to 0.5 ms a new view, the whole frame's CPU 2.4 to 0.9. A big leaf's depth is laid down before any leaf is lit (plants-wgsl.js, hiding): the plants 5.0 to 2.0 ms looking into a near tree at 5 degrees, nothing gained where leaves are under 40 pixels half across. The grass, the seed heads and the flowers are each picked in one dispatch (picked.js): there were about 120 a frame, each waiting for the last; all the grass 2.09 to 1.24 ms in the grove, 1.76 to 0.95 in a full turn, 3.4 to 2.9 close to. **A shader's discard does not end its work** (the pixel runs on to its return): the clouds were worked out behind every mountain, and the water on every dry pixel. Each discard is now followed by a return, and any new one must be. With that, and with what is smooth of a cloud worked out at half size (clouds-wgsl.js, Broad), the clouds cost 0.6 ms in place of 2.2 toward the near trees at yaw 0, and 1.1 in place of 1.4 looking up (the phone is not measured since). The near cypresses are some 50 leaves deep (21 million leaf pixels on a third of a million of the screen, at 78 degrees, yaw 120): a leaf over 12 pixels half wide now hides what is behind it where it is nine tenths there, and each leaf lies at one depth, its middle's, so that it hides only what it would be painted over (plants-wgsl.js, leafDepth): plants 3.5 to 2.4 ms there. Mist at 0.7 costs 0.35 to 2.3 ms (1.0 to 5.0 before; most looking up, 30 degrees): its swirls are read from the clouds' lattice, one for all (noise.js, LUMP), the way toward the land is found once a ray, and short shells take fewer looks. Working its light out once a shell gained nothing. Since then its height comes straight from the grid, and the shells within 50 m leave out the air before them: 1.2 ms ahead, 1.9 up. Bare ground is the land's dearest part (0.4 to 1.7 ms), spread evenly over crumbs, soil, needles and stones; sharing the noise's hashing between corners gained 1 to 2% and skipping clumps between drifts nothing. A look costs 1.0 ms (ink), 0.6 (outline), 1.2 (glow); reading the wash's shared texels once, 25 for 36, gained nothing; four moons cost nothing. **What is solid is now drawn first and the land only where it shows (depth.js, createMask), shown right on the iPhone (b9295df1: 0 pixels different, 0 black, 17.5 to 15.8 ms): on the Mac 7.45 to 4.84 ms over the far hill, 7.6 to 5.85 among the pines, 5.3 to 4.2 at the feet, the sky the same.** The leaves of near plants are drawn in outlines of eight corners, not squares that are half empty (plant-pieces.ts, outlineOf): plants 2.5 to 2.0 ms toward yaw 0. The aurora adds 0.6 to 0.9 ms on a dark night. Weather that changes, falling leaves and snow, growth and the breathing add at most 0.35 ms each. Grass behind nearer land is not picked (blades.wgsl, behindLand): the dearest of 684 views swept (3 degrees at yaw 140, tilt 2) 14.9 to 12.3 ms, 1.18 million blades to 0.35. A block of grass is hidden by an exact horizon (blades.js, horizonOf: 2 MB, no trigonometry): up to half the candidates go, and the slowest listing toward new ground 13.3 to 4.8 ms. Blocks of five metres in place of ten to eighty: 5.2 to 2.3 million candidates there, picking 2.3 to 1.2 ms, and a third to a half less in other narrow views; at 2.5 m the listing costs what the picking saves. The hits as 8 bytes a pixel, not 16: no gain (2026-12-24, on this Mac: with the slope simply left out, 0.2 to 0.35 ms slower in three views, four runs each). A leaf's pixel reads its light once and thick wood is no longer shaded twice: 6 to 10% off the plants. Tried and no gain: 16-bit numbers in the land's noise (1 to 3%), the screen's gamma curve without `pow` (day.rs, DISPLAY), the wind once a blade, turning away blades sooner, gathering the ones that stand, leaving clear sky early in the clouds. Waiting on a phone: solid things first and the land only where it shows, with a mask in the depth and no stencil (depth.js, createMask; draw.js, coverFirst): 14 to 28% off the whole frame on this Mac (far zoom 9.5 to 6.9 ms, a full turn 7.05 to 6.1). The benchmark's line "Solid things first" times it on the phone and counts the pixels that differ or turn black; when it says 0 black, make it the page's order. The clouds' broad shape is then worked out at every second pixel each way where its lumps are six pixels wide or more (broad_fs): panning 1.54 to 1.33 ms on this Mac, looking at the sky 2.0 to 1.4, no colour more than 8 of 255 away. A leaf's empty pixels stop before any lighting: the plants 1.27 to 1.13 ms panning, 1.1-1.2 to 0.7-0.8 looking into the grove.

- **What is left of the meadow beside Landfall.** No antialiasing: Landfall's canvas is multisampled, so its thin blades and small flowers are smooth where the Eye's are hard dots. The zoom sweep (`arising-zoom.ts --all`) at yaw 60, pitch -3 is 0.13 off at fov 78 (0.08 allowed; Landfall's own there: 0.09). The light on the land is now Landfall's at every hour (light.rs, `Lamp`), but its skylight is read from the Eye's cloudless sky, so it lacks the clouds' white; and the horizon's share is dimmed with the rest of the skylight in hollows, where Landfall leaves it whole.
- **The meadow's cost.** The iPhone (a5891877, 2026-12-24, GPU median): panning at 78° 34.6 ms, 23.3 without blades and flowers; the narrow zoom 40.7 and 22.0. Since then a blade's light is packed and only the blades that stand are drawn (picked.js): on this Mac panning went from 9.5 to 8.1 and the narrow zoom from 12.9 to 8.7 (before Landfall's meadow: 6.9 and 8.1). The phone is to be measured again.

- [ ] **While an edited scene compiles, show that it does** (Shawn, 2026-12-24). The scene is compiled when it is edited, not when the page loads (meta/design/compiled-scene.md), so an edit will take a second or more to appear. Something to see must explain the wait, and the compiler's errors must show where the edit was made. For when scenes are edited in the page.
- [x] **Leaves that nearer leaves always hide** (measured 2026-12-24; decided the same day not to build it: 0.28 ms on the Mac in one kind of view is not worth a stored file that goes stale with every plant, a 7 s build step and a second list of every leaf for trees that grow). The Eye stands still, so a leaf wholly behind others is behind them in every view. Some 87,000 of the 509,000 could be left out: the plants go from 1.61 to 1.33 ms in the wide view over the forest (Mac, the phone's canvas), and nothing changes by the pines or on the bank. In five views, in wind, 0.01% of pixels differ by more than 2 in 255, the most by 15. Rules found by trying: a tree's leaves hide only its own, for each tree sways by itself (with all hiding all it saved 0.5 ms, but sky showed through at a pine's edge); trees whose sway is under a cell (0.0004 rad, so past about a km) may hide each other; trees that shed keep every leaf. Open: a young tree in the growth has not all its leaves, so there the hidden ones must be drawn; and it takes 7 s to work out, so it belongs in the compiled scene (its design: meta/design/compiled-scene.md; Orin reviews it first). The estimate: meta/history/2026-12-24-hidden-leaves/estimate.mjs (it ran in a scratch folder, on the scene's numbers and the leaf pictures taken from the page).
- [ ] **A hill in its own shade is too bright from afar** (Vajra, 2026-12-24): on an evening like June 18:00 the far
  grass's mean is about 20% brighter there than the blades it stands for. S.

## Waiting on Shawn
- [x] (yes, 2026-12-24) **Let a running site update finish** (Tulku, 2026-12-24): each push cancels the update before it (`cancel-in-progress: true` in the Pages workflow), so with several agents pushing, the live site falls behind. `false` keeps the running one and the newest waiting. Shawn's to allow.
- [ ] **The opening on the phone**: Messages now says when the first picture, all that shows and everything came; a copied report after a new version answers how long the phone takes.
- [x] (yes to all four, 2026-12-24) **How things look, in the scene** (meta/design/plant-looks.md).
- [x] **A phone bench after the blade-pool changes.** The later LRU fix (a43f90f) brought the worst work on arrival down to 7–20 ms per view. [H]
- [ ] **If the phone hang recurs, capture the new trail report.** The first report (a3910a3) stopped at “drawing the ground” on frame 779. The last completed frame took 45 ms. That leaves a GPU stall and an iOS tab kill open. Since 58f4f79 the report names the ground draw step and records GPU bytes by owner. [H]
- [ ] **`/usage`** at the end of each session, for the designer's row in meta/tokens.md (2026-12-15: cleared before it was read, so no row). [H]
- [x] **Terrain's copy of the sky deleted** (Shawn: yes); Terrain's pages import Landfall's (5cd8059). [W7]
- [x] **Lint rules** (Shawn: yes): functions at most 150 lines (biome, Landfall and scripts; the 8 longer today carry a biome-ignore naming their backlog item). Line width: see section 4. [C]
- Pinned: the water's own surface causes (swell, painted turbulence). Decide when they are built. [F]

## 0. Trees (first version live 2026-12-15: src/landfall/trees.ts)
- [ ] **Shawn's judgement on the phone**: the look, the wind, and the frame rate. On the desktop trees add about 1 ms a frame (2.5 ms at the phone's size) with the pines filling the view. S.
- [ ] **The water does not reflect the trees.** Its store holds one solid top a place, and a crown is open below and full of gaps. M.
- [ ] **Trees do not shade each other, rocks high up, or the grass's sky light**: a crown shades itself and the ground under it. M.
- [x] **Trees where the V8 pictures have them** (2026-12-15): the port wrote V8's radii as `across` and `along`, so groves had a quarter of their trees; the near grove is written tree by tree; five pins raise the hills the groves stand on.
- [x] **Trees shaped like the painted references** (2026-12-15): broad trees a quarter wider than tall, stout forked trunks, separate tufts lit as round things; firs as fuller cones that come to a point.
- [x] **Trunks, roots and the clear trunk** (2026-12-15): measured on the painted and photographed references: stouter trunks with a waist and roots, an arched canopy, pines' trunks varying, limbs left under their crowns, furrowed bark; the lone pine stands off so the saddle is framed.
- [x] **Wood in one piece, uneven trunks, more rocks** (2026-12-15): trunks, limbs and roots are continuous strands; few stout pines and many slim; boulders in loose groups through the grass.
- [x] **Rocks like the photographs'** (2026-12-16): boulders broken along planes, with clefts, grain and lichen, warm grey-brown; the cliffs and mountains are the same stone, broken from 60 m crags down to half a metre (shaders.ts: `rockSkin`, `cliff`).
- [x] **Trees bend limb by limb in the wind** (2026-12-16): roots hold still, trunks sway, each limb turns about its base.
- [ ] **The land's bare rock while turning:** it costs 2 to 3.5 ms more a frame on the Mac at 2270 x 1152 (1 to 2 at the phone's size) where rock fills the view, nothing once the view rests. Not measured on the iPhone. A small repeating volume of the cells would replace most of it. M.
- [x] **A cliff's outline is smooth** though its face is broken: near cliffs (to 1 km) now have crags, a finer mesh pushed out by the blocks of their face (2026-12-16).
- [x] **Bare ground was plain green:** it has its own look now, soil, thin turf and half-buried stones (2026-12-16).
- [x] **Rings of bare ground round the small rocks:** the meadow thins and shortens toward them, with a ragged edge, and no blade stands in a rock or a stone (2026-12-16).
- [ ] **Small stones cast no shadow in the mesh's cells that hold water** (a strip along the banks): the water's program already reads 16 textures, the most there can be. S.
- [ ] **No grass on land seaward of the written coastline** (the headland's foot, the strip along the cliff): the meadow's `where` reads the coast's course, not the land that is dry. S.
- [ ] **The meadow's colour drifts with zoom past its tolerance** (landfall-zoom: 0.117, tolerance 0.08; the same on f65d0f4, before bare ground). M.
- [ ] **The crags are only in the picture of the land:** the land's shadow and the water's mirror still use the smooth cliff under them. S.
- [ ] **The pines on the iPhone:** 26 ms a frame (90th percentile 33, worst 87) looking into the grove at zoom 33 on 9bf8a5b, and still frames fall back to 2x. Find what the trees take of it and bring it down without losing detail. M.
  **Made cheaper, the look kept** (2026-12-16, after the phone's bench of 78914e4: Layered mountains and Woodland refuge
  32 fps, turning 45 to 50). Desktop at the phone's size: 489 of 605 trees stand behind nearer land and are no longer
  drawn (the far forest 2.4 to 0.8 ms); the solid wood's pass runs wood alone. **The near grove (refuge) is still 2.1 of
  4.7 ms**: it pays for the number of its leaves and their area. Tried there, no gain, not kept: leaves cut to their
  picture's outline (slower: more triangles), a leaf's facing worked out at its corners, leaves buried in their own crown
  (52 of 47,000; it is other trees that cover them, and those sway apart). The bench now times trees in both views.
  **Turning, the same day:** what a turn adds is the ground worked out again at every pixel (the desktop's 2.1 of 4.4 ms
  at 60°). Its bumps, its layers and its place are now each worked out once a pixel: 2.1 to 1.4 ms there, about a third
  off everywhere. A listing that bakes blades no longer asks the GPU for errors, which waited for it in every such frame.
  Next, if the phone still falls short: step 2 of the rethink, the ground kept by direction, so a turn reuses it.
- [ ] **A sliver of land stands in the sea at the river's mouth** (pan 205, tilt -6, fov 30): there without the trees and without the five added hills. S.
- [ ] **Still unlike V8:** the foothill and valley groves stand hidden behind nearer hills, and the alpine and eastern ones (about 2,400 m here, under 1,400 m in V8) are over the tree line and empty. V8's land climbs steadily from 100 m to 200 m at 2 km; ours lies flat beyond 300 m. Shawn's to decide whether the land follows V8 out there. M.
- [ ] **Looking around without stretch.** The widest view is 50 degrees on the long side (was 70): edges are 1.2 times as large as the middle, not 1.5. A picture that keeps shapes at any width (stereographic) needs the sky's passes, the land and the interface's handles to agree, and bows the horizon when tilted. Only if 50 is too narrow. M.
- [ ] **Adding a pin compiles new programs** (it must: their constants move), in one go. Measure the freeze on the phone; a base offset read from the constants would avoid it. S.
- [ ] **Words Form lacks**: a tree's matter (the colours are in trees.ts), a grove's habit (all are pines), the tree line, clearings. To Orin before any is added. S.

## 1. Now, in order (decided)
1. [x] **One wind function** (9456135; the meadow measured unchanged with the clouds held at the old speed; the water rougher, with larger waves: **judge it moving on the phone**; `unresolved` is read by nobody yet). It returns a velocity in m/s at (xz, height above ground, t, footprint). Water, grass and clouds all include it; the weather blows at about 7.3 m/s. `MEADOW_WIND`, `WIND_VARS` and the second copy of the gusts go. Contract: [F] "The one wind function". S/M. Done: src/landfall/wind.ts; the clouds take the same speed through skystate and drift the same way (their sampling plane is z-flipped), but do not include the function yet.
2. [x] **One integer hash with named streams, and one `resolved()` curve** (3867c03: src/landfall/hash.ts, 31 streams, `WORLD_NUMBER`, time wrapped on the CPU). The new patterns broke the fitted `THIN_GAIN`/`VOL_K`: the zoom sweep is 0.103 off at 15° (was 0.079); the grass rewrite removes the fit. Left: foam lace and the swell still use float time; the field's gully hash is separate; no 10 h precision check yet. Was: Today there are five hash families, two of them sin hashes, and three `resolved()` (water.ts, populations.ts, sky/resolved.glsl). Wrap `uT`. Re-baseline the seam and zoom checks. [R4, W6, W10] M.
3. [ ] **The grass rewrite.** HIDE derived (6404ebe: tilt 2 sweep 0.019) but **tilt 6 is 0.245 off** (0.128 before it). **Parked** (Shawn, 2026-12-15: not visible on the phone; remember it). A fix round found a clamp in `hidden()` binds past ~65 m, but removing it alone broke tilt 2: next time, measure the blades' and the volume's shares separately per zoom and solve. Dead blades: none to drop (every pool row is alive; the only dead slots are thinned by rank, and the vertex shader leaves them at once). Steps by parallax (34a3db8: 3 to 12; desktop ground 5.19 to 4.85 ms, grass 3.02 to 2.80). Step 1 live (5e0e7d0): the volume draws `1 - kept` of the same population (`meadowCount`, `meadowThin`), `THIN_GAIN` and `VOL_K` gone; zoom sweep 0.046 at tilt 2 (was 0.103). Still fitted: `HIDE = 0.28` (how much of a thinned blade's base its lost neighbours hid); derive it from density, height and view angle. Not yet: dead blades dropped from pool blocks, steps by parallax, other tilts checked, a phone bench. Was: Dead blades are dropped when a pool block is made, and the volume comes from the same population as the blades, with water's resolved-band-to-roughness model as the pattern. `THIN_GAIN`, `VOL_K` and the separate tile go. Measure the alive share and the parallax first. [R1-2] L.

- [ ] **The zoom sweep holds the clock but not the clouds:** at 7.3 m/s the clouds sit elsewhere at its held time and the meadow reads 11% darker (the sky's light; the grass is unchanged, measured with the clouds at 3 m/s). Hold the weather too. S.
- [x] **The full check is Landfall's only** (Shawn: keep the demos, drop their checks). `npm run check` passes in 13 s; the demos' checks run by hand (`npm run test:demos`: 2 old Terrain failures).

## 2. Wrong today: quick fixes (mostly S, no change to the look unless noted)
- [x] **Errors and silent fallbacks** (a70235b): the ship script, address pan/tilt/fov (noted, the scene's view used), the world restore, invalid dates throw, unread handle heights throw, checkNewer, fetch timeouts, the sky's compile poll, views and `worldOf` errors at their source position.
- [x] **Left from it** (7606866, except `check()` skipping unset required inputs): the river's width/depth/valleyWidth defaults 6 m, 1 m, 80 m are still in TypeScript (form/eval.ts:1052-1054; move them into the prelude); a failed read still becomes calm water (tiles.ts:241); `check()` still skips unset required inputs. S.
- [ ] **The checker and the runtime disagree:** `check()` skips list items and unset inputs, and every `worldOf` error points at line 1, column 1. The `not-lowerable` help is stale. [L3, L24]
- [x] (7606866) **Cache keys and GL lifetime:** the uniform-location cache is keyed by label and never cleared, and a program can be deleted while in use. The water tiles' key leaves out the sea level. [G6, G7]
- [x] **Rock and snow layers moved with zoom.** Materials and grass cover now use the store's terrain height and slope. [G3]
- [x] **The meadow's hills turned to rock** (found reviewing b576b48): `rockSlope` was 32°, fitted to slopes that distance had flattened, and the true slope passed it on the near hills at every zoom. It is 52° now. The zoom sweep's worst share is 0.208 off (0.633 with the rock, 0.258 before b576b48).
- [x] **The dome in "Rolling grass hills" is a cliff** (`control05`, its sides pass 58°, so it is drawn as rock). Kept (Shawn, 2026-12-15: the cliff faces are nice; evolve as we go).
- [x] **Snow lost its light and shade when zooming in** (Shawn, 2026-12-15). At the reported camera and time, the roughness factor reached 1 at all 63 sampled snow points at 23°, turning their lighting normals straight up. The shader now softens fine relief around the stored slope. In headless Chrome the same snow points differed by 1.7 levels of luma on average between 23° and 57°, down from 12.9 on a 0–255 scale. The wide view has deeper shade on faces turned away from the sun. [Lighting design steps 1–3]
- [ ] **Rocks and ground rest on different surfaces:** the mesh uses store heights only, but a rock's base reads store plus tail, so far rocks float or sink. Confirm by picture first. [G1] M.
- [x] **The sun's floor:** the one light uses the true direction (1cd256f), and each body's direct contribution goes to zero when its disc sets (208fa37). The noon, twilight and night checks continue in [the lighting design](design/lighting.md). [W5]
- [ ] **The cube is 8-bit, gamma-coded, with its mips averaged in gamma,** so ambient light and blurred reflections come out too dim. Changes the look. [W11]
- [x] (7606866: the eye stays 1.7 m; the design's 1.65 m is the ground under it; one sea level getter) **The eye's height** is 1.7 m in scene.ts:71 and 1.65 m in the design. The sea level is held in three places. [L6, L7]
- [x] **A bald disc under the eye** (seen at tilt -80): the ground read no meadow cover within 0.44 m. It reads the cover store there too. [G8]
- [ ] **Float32 at kilometres:** the noise lattice and the tail use absolute world coordinates, so fine bands jitter past about 10 km. [G2] M.

## 3. Slow: work in the wrong clock or not needed (perf)
- [x] (a43f90f: the pool, not the listing, was the hitch; an LRU list made it 0-7 ms; phone bench: each view's worst own work now 7-20 ms, was 46-142) **Arriving at a view hitched 70 to 220 ms on the phone:** the first listing bakes up to 1.3M blade rows in one frame. Spreading the bake over frames (3605aef, with a stand-in, 48efaff) was reverted in fe5e61a: the grass swept in visibly, front to back, with bare straight-edged cells, and frames got slower. **Never make blades late; make the bake cheaper.** The 5° views also re-bake millions of rows a stage (the pool evicts blocks still in view). [bench 2026-12-15] M.
- [x] (7606866, the distance limit; `waterBand`'s loop over every tile is still open) **Water tiles are stepped at any distance** in the view's angle (scene.ts:972). `waterBand` loops over every tile for every water pixel. [W1, W2] S.
- [ ] **Sky work built every frame and never read:** cloud shadows, the night reflection pass (`stars.draw`), `moonLight`. Remove it, or wire it in under section 5. [W3] S.
- [ ] **The sky target** is drawn at half scale over the whole canvas every frame, behind a ground that covers most of it. [W17] M.
- [x] **Rocks run the whole field twice per vertex every frame.** Their forms are baked once a place (2026-12-16). [G9, R3] M.
- [ ] **The `rockCover` bake costs texels × rocks** (about 508k texels) on every place change. Bakes also read back and call `gl.finish()`. [G5, G12] M.
- [x] **Keep all programs used by the current world** (2026-12-17, “Keep Landfall’s active shaders through edits”).
  The scene's plan protects bake and draw programs alike. Twelve summit moves in phone layout on desktop went from
  240 compiles to zero and from 531 to 468 ms median per move. Still 11 bakes per move.
- [ ] **An edit lays every population again** (2026-12-17): 237 ms of a summit's 542 ms a move, though nothing they read
  has changed. See meta/design/landfall-from-scratch.md, the graph. M.
- [ ] **The handle drag takes 178 ms a move** (100 bakes), and the ground cache is redrawn every drag frame. [H, G15] M.
- [ ] **A world change blocks in one task** with nothing naming the block while it runs. Yield, or have the watchdog name the step. [E hangs 1] M.

## 4. Architecture (simpler, no change to the look)
- [ ] **Mesh heights per place,** so no per-frame program carries field code, and **one light function** `shade(albedo, n, v, t, ao)` for the blades, volume, rocks and ground. [R3] M.
  The light function is done: everything in the land is lit by one sum, `lightOn()` (shaders.ts); ground and rocks through `shade()`, blades and volume through `bladeShade()`, the water's body and foam directly. Mesh heights per place are still open.
- [x] **The land casts shadows** (lighting step 3, src/landfall/shadow.ts): one map over the eye grid, read by the ground, blades, volume, rocks and water, each at its own height; hills and rocks cast, by sun and moon. Desktop frame cost unchanged; the map bakes in 4 ms, an eighth a frame while the light moves. Zoom sweep 0.179 off (was 0.208).
- [x] **The shadows benched on the phone** (922b9c3 against 2f7c497, both starting cool, canvas 762x1238): no slower as a whole. Still at 60°: 12.9 ms a draw (was 13.7); at 5°: 17.9 (was 17.5); turning at 60/30/15/8/5°: 43/46/40/37/36 fps (was 39/43/41/35/34, though a43f90f's cheaper arrivals are in that too). The ground alone at 60° reads 4.4 ms (was 3.4), late in a run that throttled 1.67x (1.49x before), so it is not settled. The blades' read of the map shows no cost.
- [ ] **The phone's second stop report** (922b9c3, 2026-12-15 16:48): 864 s into a visit, frame 18035, at the end of a frame, the dozen before it 15 to 27 ms, 146 MB on the GPU. Not slowing, not a step of ours stuck in the CPU: a GPU stall, or the browser closing the tab. The next report tells those two apart (the trail now marks a finished frame and keeps a pulse). [memory: landfall-intermittent-hang]
  **A third, the same shape** (9bbac2a, 2026-12-15 11:56): 296 s in, frame 7738, after the ground's draw, the dozen
  frames before it a steady 37 to 41 ms, 142.1 MB on the GPU (also its peak). Still the old trail (513d989 went live
  about two minutes before), so it cannot tell a stall from a closed tab.
- [ ] **A new build's first load is slow on the phone** (9bbac2a): about 11 s from opening to the first frame done, where a repeat load bakes everything in 0.2 s. Every bake read 30 to 430 ms, which is its shader compiling. The report now gives the compile time. **4.1 s of it is our own 17 programs compiling** (4e2686f; the sky's are not counted). Then: start all the compiles together (KHR_parallel_shader_compile) and show that the page is loading. M.
- [ ] **The warm phone is the target** (Shawn, 2026-12-15: a high-end phone throttles, so users' phones will; it is part of the device). Two minutes after the 922b9c3 bench the page took 56 ms a frame (18 fps) on a view that ran at 17 ms at the start; other reports after a bench say 26 to 93. Eleven minutes later the same visit and view were back at 16 ms, so it was heat, not a leak. Make the sustained frame cheaper: the meadow's volume first (about half a still frame at 60°: 6.5 of 13.3 ms), and consider drawing less when frames stay slow (density stops at 2x today). M.
  **Benched hot** (d23c673, 2026-12-15 11:57, against 922b9c3): the fixed CPU task took 155 ms at the start, where every
  earlier run started at 45 to 46. Everything is 2 to 2.6x slower: at 60° 30.1 ms a draw (was 13.3), the ground alone 10.2
  (was 4.4), the volume about 14.3 (was 6.5, still half); at 5° 43.0 (was 16.8); turning 17 to 22 fps (was 36 to 46). The
  parts slowed alike, so nothing points at the cloud shadows or the night; a small cost could still hide in it.
  **A second warm run** (072ad4c): the CPU started at its usual 45 ms, yet draws were 1.6x 922b9c3's (21.4 ms at 60°), the
  ground alone 1.9x: two runs can't separate the heat from a part's cost. So the bench now switches each part on and off
  within a fraction of a second (`pair()` in main.ts; repeats to 0.1 ms on the desktop). There the cloud shadows and the
  night cost 1 to 2% each. Read those lines on the phone.
  **The meadow's volume made cheaper, the look kept:** most of its cost was not the volume but its march compiled into
  the ground's shader as a fallback few pixels took; that march is gone (such a pixel takes its neighbour nearest in
  depth), the tiles' wobble is worked out once a pixel, and no step is marched where the blades carry it all. Desktop at
  the phone's size, "Rolling grass hills": 6.5 to 3.6 ms a draw. Zoom sweep 0.176 (was 0.179). On the phone
  (4e2686f, a cool start, against 922b9c3's cool start): the hills view 46 to 58 fps, still at 60° 12.9 to 11.7 ms a draw,
  still at 5° 17.9 to 16.8, turning about level (48/47/38/33/34 fps, was 43/46/40/37/36). Far less than the desktop's gain.
  By the pairs: the volume 4.0 of 10.0 ms at 60° and 1.2 of 15.0 at 5°; **the blades 7.8 of 15.7 at 5°, now the dearest**
  (2.3 at 60°); cloud shadows 0.2 (2%); the night nothing.
- [ ] **The sharp canvas at rest halves the frame rate** (4e2686f): a still view now passes the 18 ms gate, goes to 3x
  (2.25 times the pixels) and is kept as long as it holds 33 ms: 31 ms a frame after the bench. It also heats the phone.
  Decided (Shawn, 2026-12-15): quality is never traded for speed, so 3x stays; the rendering is being rethought
  instead.
- [ ] **On the phone everything halves in speed after 15 to 20 s** (5e73e63, c8e0b54; not 4e2686f). Cause not known;
  next, the old build at its own address, benched beside the new (meta/history/2026-12-15-grass-handoff.md).
- [ ] **The rendering rethink** (meta/design/render-rethink.md; Shawn, 2026-12-15: yes to the three steps). Not its slices
  redrawn one in eight a frame: that would slow the undergrowth and stale the cloud shadows, and light has no memory.
  1. [x] **Run only the blades a view sees.** A subcell is listed by its quarters or sixteenths when the view is narrow
     (`partOf`, `grassCells`), counts are near exact, not a power of two. Slots on "Rolling grass hills": 5° 2.32M to
     0.38M, 15° 2.01M to 0.49M, 60° 594k to 298k. Blades past 24 m stand in new places, the meadow's colour and contrast
     the same. On the phone at 5°: 7.8 of 15.7 ms to 3.5 of 14.3.
  2. [ ] **Keep what the land is, light it every frame:** shape and material kept by direction, so a turn or a zoom
     reuses them.
  3. [ ] **The undergrowth as Shawn's overlapping pictures,** moving with the wind every frame (strips.ts). Live for
     Shawn to judge on the phone: grass at its true size, standing strips near, placed once a place; from where they are
     under 30 pixels tall, pictures of the meadow lying on the ground, four scales from blades to a hillside, lit every
     frame. The meadow's colour drifts less with zoom (0.130, was 0.174). The marched volume stays, to compare (the
     bench's 'grass pictures' lines). Phone bench of 5e73e63: new less old -0.7 of 19.8 ms at 60°, +1.3 of 15.5 at 5°;
     still at 60° 9.0 ms a draw (was 11.7 in 4e2686f), at 5° 10.2 (was 16.8); but from 20 s in every moving stage
     fell to 16 to 25 fps, not explained (the desktop shows no such change). Since then: no second drawing of the
     ground for the half-size pass, and only the strips a view can hold are run. Left: a turn makes the ground's
     cache again every frame, about as dear as the rest of the frame
     (step 2); drop the volume once the pictures are accepted; find why the near strips' blades look blunt at 30°.
- [x] **The clouds cast shadows** (the sky's own map, read inside `shadowAt()`, so the ground, blades, volume, rocks and water all take them; it slides with the wind between makes). The scene's cumulus went from 0.12 to 0.28: at 0.12 the clouds were too thin to shade anything. Not yet benched on the phone. The moon casts no cloud shadows.
- [x] **Shadows keep up with the sky** (Shawn, 2026-12-15: they lagged when he dragged time). The land's map was made an
  eighth a frame and shown 8 to 15 frames late; now the slice the view sees is made whole in the frame that reads it,
  and the clouds' map whenever the sun moves at all. First frame after a jump in time: 6.4% of pixels off before, none
  now. Desktop frame while time moves: 8.4 ms, as before. Not yet benched on the phone.
- [ ] **The sky's soft light still lags** by more than a dozen frames when time is dragged (the cube is redrawn a step a
  frame). Fix it with lighting step 4: light has no memory. [design/lighting.md]
- [x] **Night is lit like a film's midnight** (Shawn, 2026-12-15): a cool light from overhead that never goes out (`NIGHT_GLOW`, 70% of it left under a full overcast; the sky, haze and water show a tenth of it since 58eb205, so the sky between the stars is near black), a brighter, cooler moon, and dark places losing their colour by their own brightness (`byNight()`), so a lamp's pool stays colourful. Judge it on the phone.
- [ ] **Lights on the land** (Shawn: over time, things that produce light): lamps, fires, windows; `byNight()` is ready for them. Needs a design. M.
- [ ] **Next in lighting:** step 4 (a linear cube, so shaded rock stops being navy blue; SH ambient; AO per place). [design/lighting.md] M.
- [ ] **One GLSL body per native:** the CPU bodies, `passMemo` (up to 150 MB), `heightMemo` and most of the probe go, and the rare CPU queries become one batched read-back. [R] L.
- [ ] **Split the Spine** (about 60 fields) into place, view and frame, and move the measuring code to scripts. [R5, C4] M.
- [ ] **Split the long functions:** `boot()` (1,017 lines, 25 lets: the bench first, then the source and the drag), `createShell`, `createTimeStrip`; each carries a biome-ignore until split. [C1] M.
- [ ] **Shared GLSL chunks:** camera basis (3 copies), `gridRead`/`gridRead4`, and the hashes once item 1.2 is done. [C3] S.
- [ ] **`make()` in field.ts as a table** of per-kind facts, not nested ternaries. [C6] S.
- [x] **Wrap the one-line essays, and check line width** (f5ce284; scripts/widths.ts in `npm run lint`, populations.ts, water.ts and scene.ts exempt until rewritten): 238 lines over 160 characters in Landfall; a check in `npm run lint` holds every line (comments and GLSL strings too) to 120 once they are wrapped. [C2] S.

## 5. The language (Orin's plan; [L] "Minimal PR plan")
1. [ ] **One `world`** for the sea level, the eye, time, date, latitude and weather. This deletes TypeScript constants, including the weather constants written twice in scene.ts. [L6, L7, L11, L12, W8] M.
2. [ ] **Drawn by derivation, not by shape:** today `worldOf` decides a rock, grass or river by its members and by fixed part names, which is a second catalog in TypeScript. **Dead inputs** go too (`tuftWidth`, and every grass form after the first). [L1, L8, R] M.
3. [ ] **Flows and media:** fields carry a dimension, there is one pointwise `op` node, and the wind and the current are velocity fields built from `uniform`, `gusts`, `vortex` and `source`, with `damping` on everything a flow moves. Wind features can fade with height; long grass is a second stand. [F] L.
4. [ ] **Regions and populations:** the polar sector literal replaces `range`'s `from`, `to`, `near` and `far` (decided in landfall.md:246, not built). A `part` bound to a list is a population, so rocks and pins stop being written out by hand. Record-argument natives (not 13 positional numbers), and one rule for `number`. [L4, L5, L9, L10, L25] L.
5. [ ] **Words:** `pin` has two jobs, object and form are two words for one meaning, and `where` has two kinds. [L14-16] S each.

## 6. Expressiveness and look (after sections 1 to 5)
- **Terrain authoring** [L17-23]:
  - more than one coast, saddle or river colour (zero, one, infinity);
  - a river stated once;
  - the coast's profile on the coast;
  - snow and rock lines per scene, not global;
  - ridges and valleys;
  - rivers with confluences, lakes and falls.
- **Ground and rock** [G16]:
  - matter-layer edges broken by the field's own noise, not drawn contours;
  - rocks as a population: strata, clusters, talus under steep faces, none standing in a river;
  - say in the design that there are no overhangs or caves.
- **Rocks hand off cleanly:** today they vanish with a hard cut while the ground's stand-in fades out over different distances. [G4]
- **Water** [W4, W13, W14, W15, W19]:
  - the sea shows the stars (the moon, the sun and the land it does since 2026-12-15: water.ts, mirror.ts);
  - the surface moves (it is a flat plane with a normal map today);
  - [x] the bed's depth law, refraction, the light on it, and the shore's derivatives (2026-12-15);
  - a bed's matter as a word of the scene (its gravel colour is a constant in mirror.ts);
  - rapids drawn as foam.
- **Sky:** refraction and parallax in the ephemeris, the clock's wrap, fitted constants given sources. [W12, W16, W18]
- **Past the store** (beyond 60 km) the cover follows a different rule. [G14]
- The wake: a body moving through water or grass. [F]
- [ ] **The opening's last waits** (2026-12-15, a first visit on an M2 Max: controls at 0.4 s, the first picture at about 4.5 s). The sky compiles two full programs (one for thunderstorms, which Landfall does not show) and then this sky's own; starting with its own should save most of a second. The undergrowth's placement waits about 0.5 s for its first draw.
- [ ] **Film a first visit's fog** (since 1e749bc only warm loads were filmed): the clearing slows at `FOG_WAITS` while the far world is made, so the near meadow may hang half clear on a slow load, most of all on the phone. Tools: `meta/history/2026-12-15-opening-tools/`.

## 7. A world that answers (a direction, 2026-12-16; nothing decided)
meta/design/world-that-answers.md. New words, kinds or actions go to Orin before they are built.
- [ ] **A touched thing answers in its own light,** whatever kind it is. M.
- [ ] **Weather as a value of the world,** so that it can be made windier. It is a constant in scene.ts; this is part of
  section 5, item 1. M.
- [x] **Plants grow in and shrink away,** at every distance (2026-12-16): trees from their tips (wood lengthens and
  thickens where it stands, low limbs are shed), the biggest first (and last to go), in 21 s; grass from bare soil, a patch at a time, in 7 s; seed heads on some of the grown grass. About →
  Debug: Trees and Grass, each Grow and Shrink; `__landfall.grow({ trees, grass }, now)`.
- [x] **Wildflowers through the grass** (2026-12-16): five kinds (poppy, ox-eye daisy, cornflower, buttercup, mallow), a
  few everywhere and thick in drifts, their own growth (About → Debug: Flowers). Past where one is drawn, the meadow
  takes their mean colour.
- [ ] **Make the flowers cheaper:** about 2 ms of a 7 to 9 ms phone-sized frame on the Mac, much of it corners of flowers
  the drifts then leave out. Not timed on the phone. S.
- [ ] **Far flowers are often too strong:** the colour they add, against the same patch zoomed in until each is drawn, is
  0.7 to 1.5 times at the widest view, but 2.5 on one far hill (pan 150), and up to 2 at a middling zoom. S.
- [ ] **Flowers in the scene's text:** which kinds is done (`flowers` on the grass, 2026-12-24); how thick and where are
  still the same in every meadow. S.
- [ ] **A plant added or removed grows or shrinks by itself.** Today growth is one number for all the trees, one for
  the grass and one for the flowers; a tree written into the scene, or taken out of it, still appears or vanishes at once. M.
- [ ] **The bare ring round a tree's roots** stays in the grass when the trees have shrunk away (it is baked with the
  meadow's cover). S.
- [ ] **Time growth on the warm phone:** the shade is made again every frame while trees grow, the ground while grass
  does. On the Mac it holds 60 frames a second. S.
- [ ] **The meadow's colour still shifts with zoom:** landfall-zoom.ts (fovs 9, 25, 60; tilts -6, 2) is over its
  tolerance of 0.08, and was before plants grew (0.144 at ff404e4c). M.
- [ ] **A plain description of the world now:** what is in view, what was touched, the hour, the light, the weather. S.
- [ ] **Touch what is not a written part:** a stone, the water, the sky. M.
- [ ] **A near foreground:** flowers and other things within arm's reach. L.
- **The check, now and then: land.html loses its GPU.** "Metal command buffer execution failed", then a lost WebGL context, in the full check only, three times by 2026-12-24; the next run passes. The cause is not known: it happens while eight pages load beside the heavy worlds.
