# Backlog: the Land study

The loop: perf, visual critique and the backlog run side by side. Perf and critique add items here; builders take them from
the top. Order of values: simple >> normal >> elegant >> visually spectacular >> performant. Performance means realtime
zoom, pan and animation. No gates.

## Now
- [x] GPU: the ridges' air-shadow baked per light (79f8125): phone GPU 192 -> 75 ms.
- [x] GPU round 2 (c7f3113): moon march only when it matters, soft shadow 9 taps: GPU ~45-55 ms desktop and phone.
- [x] GPU round 3 (077710d): every scene draws at half resolution while moving, full when still. Phone ~67-91 -> 35-46 ms
  (noisy). Less than 4x: a fixed cost remains (find it on an idle machine).
- [ ] GPU: glow mipmaps every frame; occlusion rays; pathIn.
- [ ] CPU: profile the turn frame and the sun change (138 ms CPU per sun change, all page JS). Builder running.
- [x] Critique 1 (findings below).

## From critique 1 (pictures: scratchpad critic1/; checked by the designer)
- [x] The sea is missing from the eye view: the shore sat 14.5 km out. Now 500 m (e0246aa). Note: turn=90 faces west.
- [x] A bay with headlands, sea about a quarter of the horizon; default eye turn 238 (bcf773c).
- [x] Shore a smooth curve with a beach; trunk at the right edge (487e1f0).
- [ ] The sea is now a thin band behind the beach in the default view.
- [ ] Hard dark diamonds and wedges on the hills at golden hour and in twilight (probably the ridge shadow; recheck after
  the GPU change).
- [x] Ground relief the sun rakes across (54fec38); range slopes now model. Default view still flat.
- [x] Grass round 1 (e4cf7b4, c087f71): 600 ported tufts within 40 m; gives scale.
- [x] Grass round 2 (25cd26c): solid near blades, 1800 clumped tufts, four detail levels. Drops 95k -> 189k.
- [x] Grass vanishing at noon: not reproduced on 25cd26c (pictures were mid-change). Maybe tufts arrive after the first
  frame, so a shot can catch bare ground.
- [ ] (builder running) Dark crumpled blotches on tufts and overlapping leaves: not AO, key shadow, ink shadow or heads (toggled). Next: the ink pass's colour where
  drops overlap.
- [x] Grass sways (06e42b1): one Wind for the layer, a Sway per blade drop, the lag by place makes the ripple.
- [ ] Per-tuft lean or foot needs Wind to take a per-drop foot: design first (orin).
- [x] Tree sway on the GPU (b086eaf): laid out once, the breath bends in the vertex shader. orin: keep, not a kind (a reading, like Light and Air); Bend -> Sway done (ed61f44).
- [x] ridgeShadow baked on the GPU, only when the light or land changes (c2cecb6). Sun step 129 -> 108 ms CPU.
- [x] Sun step 153 -> 0.5 ms CPU, turn 0.3 ms (6c85af2): the night/day palette flip rebuilt ~360k PageDrops; each thing
  now keeps its last 4 colourings. A real drag across dusk hitches once.
- [x] Quiet measurement (below).
- [x] Pixel ratio capped at 2; the moon shares the sun's air march (8b3f02b).
- [x] Occlusion and shadow rays 8 -> 4 directions, checkerboard (e4f1845); saving unmeasured (load 12).
- [x] The cost tool names draws by program (c6cfd17); the old "piece 12.6 ms" was the air-volume build (sun changes only).
- Phone GPU by kind of frame (c6cfd17, full resolution): sun 39 (airvol 14.8), turn 35 (ink 8.9, field 8.8), eye zoom
  25.8, overview zoom 40 (ink 19.3, field 17.5). Desktop: sun 63, turn 20.7, eye zoom 20.8, overview zoom 41.1.
- [ ] (builder running) Overview zoom: three small field+ink pairs cost ~3.5 ms each, fixed per draw (36 -> 17 ms with
  them off). Naming them and the fixed cost.
- [x] Sun change: airMarch steps by ray length (4 under 100 m, 8 under 1.5 km, else 16) (96cd4ae): airvol desktop
  ~29 -> ~3 ms, phone ~17 -> ~5-10 ms (noisy). Pictures within 8/255.
- Measured at f13b652 (load 10, noisy), GPU median ms at full resolution, desktop / phone: sun 31 / 33, turn 32 / 24,
  eye zoom 27 / 30, overview zoom 32 / 30. Half resolution while moving. The overview's two glow fields cost ~5.5 ms
  each on their first frames.
- [ ] The cost tool prints every overview draw (tens of KB): cap the per-draw list at the top 10.
- [ ] Was: phone GPU by pass (49a4ded): piece 14.4 ms, field 6.4, ink 6.1, mesh 3.4 = 29.4. The piece pass (189k drops,
  grass overdraw?) is the target now. Re-measure on an idle machine.
- [x] The cost tool (7764108): 15 s a run (--quick 8 s), medians, warm-up, interleaved diffs flagged within noise. Two
  runs: desktop 20.7/21.3 ms, phone 29.2/27.8 ms GPU at full resolution. Note: macOS mediaanalysisd and fseventsd
  hold ~90% CPU each, so the machine is never fully quiet.
- [ ] Was: nothing stands on the ground (grass tufts, stones, flowers by distance; port the originals' tufts
  from growth.ts, instanced). The near ground reads as a blurred photo.
- [ ] The ground's shadow side: cool, sky-filled, not olive.
- [ ] Was: the ground has no light direction: flat soft blotches, no raking light, no warm/cool contrast, shadows olive not
  blue-violet; nothing gives the near ground its scale.
- [ ] The tree is out of frame in the default eye view; nothing in the foreground gives the scene its scale.
- [ ] Dusk goes black too early; a moonlit night has no moonlight on the land.
- [ ] Heavy weather: the land goes black while the sky stays bright; no cloud bases.
- [ ] A hard horizontal seam near the middle of the frame (heavy.png, noon.png).
- [ ] The critic's phone shot came out at desktop size: `shot --size` may be ignored.

## From critique 2 (scratchpad critic2/, sheetA.png, sheetB.png)
- [x] Clouds draw (7c4e5e4, ec8d8de): the noise sat near 0.5 and never crossed coverage. `weather` picks a weather; 6 and 8
  are heavy.
- [x] Under heavy cloud the land keeps 60% of the lost light as sky light (b232413).
- [x] The box was the land's per-vertex horizon step (vHz, coarse lattice); edge softened (b232413). Was: a hard dark box shadow on a hill (turn=20, sun=0.45); round 1's diamonds, still there after the bake.
- [ ] (builder running: the sunset) Late afternoon (0.45) is dull, not gold and raking; the ground is too dark at a low sun.
- [x] The sea mirrors the sky with a sun glitter; a warm glow round the sun (dcd27aa).
- [x] Sunset round 2 (cad2578): the disc replaces the sky behind it (orange, not white); leaves dark against the sunset.
- [x] Sunset round 3 (9942818): round disc with a soft edge (pale, not gold yet); land facing the sun has sky fill and a
  grazing sheen.
- [ ] Sun disc gold, not pale; rim light on hills.
- [ ] Was, sunset round 3: the disc dim, muddy and jagged-edged (reads as a moon); the ground facing the sun black; no rim
  light; afternoon still flat (exposure ADAPT 0.4 in air.ts barely moved it).
- [x] Stars drawn last, only where the sky shows, faded by the sky's brightness (762d5ad).
- [x] Land vanished on small canvases (and so on every drag at half resolution): field texels capped at half a CSS px
  (c326974). Specks gone with it.
- [ ] Why finer field texels drop the mesh ground is unknown; the cap also loses fine thin strokes on high-DPR phones.
- [ ] The sun's lower edge is stair-stepped where the hills cut it (the range's mesh edge, as the shore was).
- [ ] Was, sunset round 2: the disc still near-white; afternoon (0.45) flat; no rim light on hills; leaves against the
  sunset look grey and see-through; the beach a flat purple-grey.
- [ ] Was: the sea doesn't take the sky: a navy bar under an orange dusk; no glint, no reflection of the bright horizon.
- [ ] The sun is a flat white disc: no bloom, no warm core, no rim light on the hills near it.
- [ ] Night: the land is flat black; no moonlight on land or sea.
- [ ] Overview: black void round the land disc; a stray white dot.
- [x] Phone: the dock already scrolled with 48 px buttons; its hard edge read as clipping, now fades (a02dc5d).
Improved since round 1: richer sunset sky, stars, layered haze on the range, the tree lit and shaded, water bright at noon.

- [ ] Hill and range edges are stair-stepped against the sky (the mesh's cells, as the shore was).
- [ ] The horizon term vHz comes from a coarse lattice: per-pixel would remove its steps for good.

## From critique 3 (scratchpad critic3/; checked by the designer)
- [x] Sunset sheen takes the key's visibility (3be27c9): no pools or cone behind the range.
- [x] Clouds have form; the default weather has a few cumulus (949f2fa): the low noise was tens of km across.
- [x] Clouds lit through the body (3793063): bright tops, soft edges, gold lining toward the sun.
- [x] Overcast grey and dim (16717e6).
- [x] Night clouds follow the moon's phase and height: near-black at new moon, dim grey under a bright one (92c0583).
- [x] Fair cumulus tops white again (92c0583); bodies still light grey; thin edges still a little rimmed.
- [ ] Overview: a disc on black, no sky or horizon; reads as a diagram.
- [ ] Shore and beach edges still stair-stepped; a ruled edge under the beach band. Not the colour ramp (per-pixel sand
  colour changed nothing; attempt in scratchpad edges-attempt.patch): a geometry or depth edge, maybe a second surface.
- [ ] Phone: the tree crowds the frame; the range a sliver.
- [ ] Sun disc: flat white at 0.45, no limb; weak glow at the horizon.
- [x] Dark blotches on grass and leaves: g2v read overlapping drops' flags as mesh key visibility (138b8c4).
- [ ] Grass: near blades still bead-like in close-up; halo rings.

## From critique 4 (scratchpad critic4/sheet.png; checked by the designer)
- [x] One sky fill and a cloud-shaded key for meshes and drops (d43081a): day ground lighter and bluer, overcast shades
  leaves and grass. Night barely moved (the moonlit dome is tiny).
- [x] Night reads blue-grey under a moon; a moonless night keeps the land's silhouette (0507ec8, tone step lift).
- [x] White halos and orange outlines: the translucency ring took the light's colour, now the thing's (97b6132).
- [x] Milky smears: the grazing sheen, dropped; the sky fill does its work (7c28158).
- [x] Beach glare gone; one fill for land meshes: the sky dome at gain 1 (dfc3d70, cd20776).
- [x] Drops take the sky fill too (dcbe327).
- [x] Phone: in portrait the default turns +6 and tilts +4; the tree frames the right edge (0983f89, 7abb048).
- [x] Shawn's whitish night sky: the sun's glow had no below-horizon gate; flipped at 0.695 (1b5132d).
- [x] Night clouds: the moon term peaked where cloud is thin (bright rims); now dim, soft, no rims (d333b2b).
- [x] Trunk purple at 0.1: the ambient tint applied twice on land things (590308d).
- [x] A cloud bright at 0.62: the sun's reach was read at the flat-sheet point, far toward the sun; now the curved
  layer's hit (6e9037e). Not reproduced, so unverified.
- [ ] Morning 0.1: the key adds almost nothing to drops (blade key-only 21,31,17 vs ground 67,84,59; 0.25 blade 72,95,53).
  Key colour through the air is right; ADAPT no effect. Next: drops' key visibility at a low sun (ksh, ridge, tree
  shadow) versus the mesh's. Pictures scratchpad m-*.png.
- [ ] Was: light on things doesn't match the sky: dark murky ground under a bright morning or afternoon sky;
  tree and grass sun-lit under overcast (the cloud's shade reaches the mesh only); night a crushed black mass. One term:
  each thing's fill is the sky above it, the key shaded by the deck, for meshes and drops alike.
- [ ] Facing the sun: grass edges outlined orange; milky horizontal smears on the ground; the range a flat cut-out, no rim
  or haze.
- [ ] Leaves carry white halos against a bright sky.
- [ ] Greenish vertical streaks down the range's face (a2.png).
- [ ] Close grass floats: no root, contact shadow or soil.
- [ ] Phone: the tree crown is cut off at the top.
Improved since round 3: blotches gone, the cone and pools gone, sunset clouds coloured and shaped, overcast plain.

## From critique 5 (scratchpad critic5/sheet.png; checked by the designer)
- [ ] (builder running) Leaves and grass near-black at a low sun (0.1, 0.45-0.53); lit at 0.25. The drops' key fails at a low
  sun (see the morning item above).
- [x] Weather 8: the deck took 40% of the key and added up to 2.5x dome; now it conserves (c85b173). The ground's
  patches are its albedo (mesh key off changed nothing): left as is.
- [ ] The sun facing at 0.47: a hard disc, little glow, the range flat with no rim or haze (as before).
- [x] Stair-stepped shore, range and sun cut: the ground rasterised unfiltered at half a CSS px; now 4x MSAA resolved
  into the field (0b2e5ca). Smooth at turn=60.
- [x] Sun halo: a stray // swallowed the glow (4ccca05). The disc is still near-white (the tone step's path to white).
- [x] One light, Part 1: vis() (5f37ddd), ambient() (fc9baad, af3a1b6), reach and gloss (7ae168a, 20a056d).
  Part 2 (one field pass) measured slower and dropped; invalidation was the win (cf19983).
- [x] The sea's band was a cloud's shadow read by one tap: soft edge, and the shadow takes only the sun and glitter
  (52952df). Every thing takes the sky dome; glossy diffuse x (1-F), the mirror x F; the kind test gone (5b32554).
- [ ] Sand and shallows under a cloud's shadow read dark slate (dome only): check the dome's share against the key.
- [x] Range streaks: meadow green by height alone ran up cliff feet; mauve was per-column slope noise (8d59595).
  Faint pale wedges remain at the foot at 0.45.
- [ ] Black strip along the far shore under the range (turn=-25, fov=25). Survives: no sea mesh, seabed colour, wet band,
  horizon shadow, valley and screen AO, outline, forest colour, normals up; land colour forced bright dims it to grey.
  Left: the air on below-horizon ground, depth-edge pixels. Pictures scratchpad b0-b5, c1-c5.
- [ ] (builder running) One light, step 4: dead lines out; FS_INK's light read top to bottom.
- [ ] Dusk 0.49: salmon clouds hard-edged.
- Not taken: "no moon at night" (the moon is where it is; the default view doesn't face it). Overview void: asked Shawn.

## From critique 6 (scratchpad critic6/sheet_desktop.png; checked by the designer)
- [ ] (builder running) orin's after-build review: reach lost the sharp curve for opaque things (relief no longer rakes);
  two key routes; meshed/mvis still drive light; `sky` a branch in ambient(). Also flagged: the MSAA ground path
  (0b2e5ca) is a second mesh path, kept for now (it fixed the stairs).
- [x] Day cumulus: white sunward sides, grey bases (e871b6f).
- [x] Dusk clouds: the light-path taps overshot at a low sun; clamped, more ambient (870b3b1).
- [x] Dusk clouds' ambient from the zenith dome at a low sun; deeper shade (7f46c63).
- [ ] Dusk clouds: the far side brownish, not blue-grey; edges hard.
- [x] The dark band: a real cloud's shadow, read at 3% (the floor); now Beer, a thick deck passes 25% (9bc784a).
  Clouds are placed by uCS.y, so the same sun gives the same shadow. `debug=N` shows one light term (About).
- [x] Drops read the deck's shade (a615632) and the ridge shadow (d8b6622) at their own world point: one route for every
  thing. Phone ink pass +1 ms.
- [ ] A thin dark strip remains at the far right of the shore (another cause).
- [x] Night grass paler than its ground: drops never read the ridge shadow (d8b6622).
- [x] The new-moon night: airglow toward the horizon; the tree and grass read black against it (4e0a545).
- Not taken: "no moon in view" (the default view doesn't face it).

## From meta/intention.md (doors to keep open; designs go through orin first)
- [x] The eye as one value, `Eye = {at, up}` (b8e1bad, 203e9cf, 2497216); `#eye=x,z` moves it.
- [x] The cloud layers read the eye (f38e91f). Only the default in space.ts holds 1.87.
- [ ] Plants and the tree stay resident round the origin, not the eye: a moved eye stands in bare grass.
- [ ] The sky bodies as things: the disc in FS_SKY becomes the cheap representation of a Thing at depth infinity.
- [ ] One stated look rule ("drawn at the eye's level from physical colours") in place of per-body caps (moon, sun
  440dbe8 with a 0.6 rad sky cap round it: check for a visible ring).
- Later, by design: 3-D divide/gather; interface marks as things at depth 0; a bounded subjective depth; the
  first-person body.

## Sun and tone (440dbe8, af9c9fc, 2f530c7)
- [x] The disc at its own level; the region cap (it drew an arc) removed; a hue-keeping Reinhard shoulder on the max channel from 0.7.
- [x] Low-sun cloud bodies shade grey: a fourth light-path tap at 3 km, Beer 1.6 (d738f98).
- [x] Low-sun cloud grey fades in softly (69b9313); a facing term from the density's slope (1591eff).
- [x] Low-sun cloud lit faces have form, noon rims white (ef9f600 measured 1.4-4.2 over the shoulder; ae9d9cc halves and caps only toward a low sun).
- [ ] The disc is near white again at 0.46 (SUN_SCREEN 8, whitening from 1.2 to 16). Try whitening starting further over, then stop: Shawn judges it.
- [ ] Dotted cloud edges near the sun (not from the cap).

## Critique 7 (sheet: scratchpad c/sheet.png, at ae9d9cc), judged
- [x] Cloud edges: an early `continue` split pixel quads along every outline, so the texture reads lost their derivatives; the skip now waits for the whole quad (881ad17). Sky pass about 2 ms, unchanged (machine busy: sun 34, turn 18, zoom 25, overview zoom 35 ms).
- [x] Night ghost outlines: the light-through-matter ring was added as light; now laid over in the body's lit colour (1fece40).
- [ ] Night land flat grey-green. The moon's key against the ambient matches noon's share (0.28 against 0.25), so the flatness is downstream: suspect the night tone (lift and desaturation) compressing contrast. Measure the tone's input against its output at night first.
- [x] Overcast: the deck's shadow had a 25% key floor and the dome gave back 0.7 of the key taken; now no floor, a 0.25 give-back going grey (1656ab2). Land dull and shadowless at weather 8.
- [ ] Overcast sea still sparkles with sun glints: the sea's sun glitter should take the key's visibility (cloudShade) like every other key term.
- [ ] A moved eye stands in bare land (plants resident round the origin): already listed.
- Judged not defects: the dusk mountain as a dark silhouette (right at sun 0.49); the sun disc's hard edge (a disc is hard; the halo carries the glow).
- Waiting on Shawn: the overview on black.

## Next
- [ ] GPU drops, the rest: ground, stars and discs as world drops; strips kept per array; wind as a vertex-shader bend.
- [ ] Clouds: gold and orange near the sun (muted now); mackerel faint; half-resolution cloud term; motion check at real
  seconds; light shafts.
- [ ] Moon: the Overview moon as a lit sphere; clouds lit from the moon at night; review MOON_RADIUS 0.275°, MOON_SCREEN
  0.9, RING_SHARE 0.12.
- [ ] Terrain: snow dulled by haze; re-measure the sea's share; the Overview's dark patches.
- [ ] Light v5: step 4 (water), step 5 (the ink grade).
- [ ] Small: remove page({redraw}); phylomorph's own playwright-core; orin's review of compass/tilt, lens, Diagnostics in
  About; Ink, Plant and Body pages on to `control(...)`.

## Baselines (npm run cost, desktop 1280x720, 2026-12-07)
| Measure | Before |
|---|---|
| CPU per sun change | 138 ms |
| GPU per frame | 209 ms |
| of which ridge air-shadow | 117 ms |

## Quiet measurement at 3be27c9 (npm run cost --steps 8, nothing else running)
| Measure | Desktop 1280x720 | Phone 390x844 dpr3 |
|---|---|---|
| CPU per sun step | 0.46 ms | 0.36 ms |
| GPU per frame (full res; half res while moving) | 16.3 ms | 30.0 ms |
Phone's biggest: moon's second march 7.5, occlusion rays 6.4, air march 5.3, glow mipmaps 3.6.
