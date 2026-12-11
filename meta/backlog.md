# Backlog: the Land study

The loop: perf, visual critique and the backlog run side by side. Perf and critique add items here; builders take them from
the top. Order of values: simple >> normal >> elegant >> visually spectacular >> performant. Performance means realtime
zoom, pan and animation. No gates.

## Open
- [ ] Fast (see Baselines 'True frame GPU': real frame is 11-21 ms; the per-draw sums below overstate 2-3x): desktop sun 39, turn 33, zoom 25 ms; ink pass 8-10
  (occlusion and shadow rays 4.5-8, light-through 4-6), field sums 5-8, piece sums 4-6.5, sky 2-4, tone 3-4.
  Phone is about the same at 1.4x the pixels, so cost is per pass and per thing, not per pixel: fewer passes, not
  lower resolution. Measure only with no builder running.
- [ ] Night, the real cause under 356ee32: the ink pass never registers `uMoon`, so drops have no moon direction; and
  the mesh's moon `cloudShade` read ~.06 everywhere (a near-total deck shadow from a high moon with few clouds: the
  moon key's vector, length or elevation is wrong). 356ee32 turns the deck off for the moon key, which reads well but
  is a branch over a bug. Register uMoon in the ink pass, fix the moon's cloudShade, then take the branch out. Meadow now
  brighter than the blades at night (99,144,138 vs 37,65,61).
  Ruled out (two rounds): the moon key is unit length with a sane elevation (moonKey, air.ts:359), so the blur
  radius is not the cause. Next suspect: the mesh's cloud uniforms at night (uCL density or count set differently from
  the day). Read uCL in the mesh program by readPixels at night against the day. Parked: the branch reads well.
- [ ] Ship script: its own `git stash`/pop leaves "stash entry kept" after most ships (the commit lands); the stash pile
  in the worktrees grows. Replace the stash with a patch file (git diff > p; reset; git apply p).
- [ ] Cirrus (8467585): combed streaks, pink at sunset; still blobby, not feathered or curled; sparse at sunset.
- [ ] Sunset sun disc near white; the target's is gold.
- [ ] The shore's staircase: mesh edges cut in 2-CSS-px field texels (`fieldScale` capped at 0.5 texel per CSS px,
  `FS_BUDGET`). Same at dpr 1 and 2. Fix the edge, not the budget: the field's mesh coverage should resolve to a
  sub-texel edge (interpolated), as the MSAA land edges do.
- Sea, decided: the visible sea is a distant grazing strip, so it is a mirror with a glint band, as in the targets.
  No near waves to show (water-body colour by 1-F tried: no visible change, not shipped). Stable on pan since 4321d99.
- [ ] Night 0.75: the ground mesh is near black while the grass drops on it are moonlit (n75.png). One light should
  give both the same moon key: find why the mesh's moon key or exposure differs.
- [ ] Backlit grass at a low sun reads as black silhouettes (comp.png, sunset panels): blades against the sun should
  glow (light through) and catch rim light, as in the sunset target.
(groomed 2026-12-07 night at d85724e; the critique history is in git)
Look, most visible first:
- [x] The range's comb fans: foot vertices read gentle and went meadow green; now the steepest slope nearby (ba49920).
- [x] The vertical seam in the sunset sky: the planet-shadow test switched on at cz<0, a great circle 90 degrees from a
  level sun; now one continuous formula, the sun above the point's own horizon (fb9c49b). It predated today (bisect).
- [x] Recheck (rc/, at d85724e): ridge stair steps GONE, blotches on tufts GONE. Unsure, not seen in frame: the sun's
  edge cut by hills, beach edges, leaf halos, sand under a cloud shadow.
- [x] Ghost leaves: the tree's leaves had opacity .94, and with sheen that sent them down the glass path (415dffc).
- [x] The glass path is continuous: one `mir` value from sheen and clearness, no `dr.x<1.` test (68a5857). Sea unchanged.
- [x] Phone white block on the far sea: a zero normal on sea-edge pixels made `rad` non-finite (94cb71d).
- Horizon dashes (1-2 px, x≈625 and 1178-1235, rows 450-451 at 1400x900, every weather): not the clouds, glitter,
  ink, or the sea's outer ring (1600 segments; a skirt at 1.5×FAR changed nothing). They sit over dry far sand. Next,
  if ever: a per-pass dump of those pixels to see which pass writes them. Low priority: two rounds spent.
- [ ] 1-2 px white dashes at the horizon under weather=8, made outside the ink pass; the noon sea's specks (mirrored
  cloud rims) sparkle a lot.
- [x] Dusk clouds: the red key leaked into the shaded base; the self-shadow is squared below a high sun (28f92ba). Pink
  tops, slate bases. A builder's added blue tint was dropped: not needed.
- Morning 0.1, measured (no fix): key 0.3 on blades and ground alike, ridge vis 1, deck 0.4, blade reach 0.5 (80% goes
  to light-through, `through` about 1). Nothing is broken. The critique-7 sheet's 0.1 tile reads well; closed unless it
  shows again.
- [x] Close grass roots: drop colour 0.4 at the foot to 1 at 0.3 height (fbad2f6). A colour, not light: revisit when
  drops carry `open`. Near blades still bead-like close up.
- [x] The dark strip along the shore: a cumulus shadow on the sand, correct. Ambient is blue (ambV .70,.79,1); the
  sand's yellow cancels it to grey, as it should. One cloud, the same in both views from the same eye.
- [ ] Night grass blades a little lighter than the ground they stand on.
- [x] Grass round a moved eye, by world cell (3a6b50c).
- [x] The land's rings, colour, relief and valleys centre on the eye (341aa39); the near ground there is still smoother
  than the default's (cpu_b.png).
- [x] Overview sun's grey box: the glow reached ~100 px, the glowing field's margin was 64; now 128 (bc15315). Better:
  derive the margin from the glow's reach, one number.
- [x] Phone pictures: `shot --phone` (a3505dd). The framing looks right.
- Shawn's call: the sun disc near white at 0.46 (it is the brightest point; gold only very low); the overview on black.

Perf (budget: realtime zoom, pan, animate; last measured sun ~32-35, turn ~25-34, zoom ~25, overview zoom ~30 ms GPU,
machine busy):
- [x] Glow mipmaps: measured not a share (COST_OFF=mip, ozoom field pass 14.6 off vs 11.4-16.6 on; noise ±2 ms). The
  cost is the fixed per-field passes, below.
- [ ] The overview's small field and ink pairs: a fixed ~3.5 ms each. Ruled out: mipmaps, unscissored clears, read-backs,
  invalidate. Untested guess: render-pass switches (fbo, rfbo, target) each load/store the full buffer on a tiled GPU;
  the fix would batch the small fields into one pass. Noise ±5 ms at ozoom: measure with more runs first.
- [ ] Field texels capped at half a CSS px: why finer ones drop the mesh ground is unknown; thin strokes lost on phones.

## From meta/intention.md (doors to keep open; designs go through orin first)
- [x] The eye as one value, `Eye = {at, up}` (b8e1bad, 203e9cf, 2497216); `#eye=x,z` moves it.
- [x] The cloud layers read the eye (f38e91f). Only the default in space.ts holds 1.87.
- [ ] The sky bodies as things: the disc in FS_SKY becomes the cheap representation of a Thing at depth infinity.
- [ ] One stated look rule ("drawn at the eye's level from physical colours") in place of per-body caps (moon, sun
  440dbe8 with a 0.6 rad sky cap round it: check for a visible ring).
- Later, by design: 3-D divide/gather; interface marks as things at depth 0; a bounded subjective depth; the
  first-person body.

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

## Eye view by pass (npm run cost --quick, desktop 1280x720, GPU ms, medians of 3 runs, busy machine, 2026-12-07)
| Row | total | ink | field | piece | project | sky | tone | airvol | mesh |
|---|---|---|---|---|---|---|---|---|---|
| sun | 37-47 | 7-10 | 7-10 | 6-9 | 3-4 | 2.2-2.9 | - | 5.6-10 | ~2 |
| turn | 21-34 | 9.0 | 6.9 | 5.1 | 2.0 | 3.0 | 2.9 | - | - |
| zoom | 25-31 | 9.4 | 4.6 | 4.4 | 1.3 | 3.3 | 3.3 | - | - |
Biggest: the per-field ink pass (about 35%), then field and piece sums (each field a fixed ~2-3 ms), then sky and tone (~3 each, near fixed). The air march is only a cost on sun change. Unmeasured idea: bake far fields (far range) once.

## True frame GPU (npm run cost --quick, one timer query round the whole frame, 2026-12-07, load 5-7 from a system job, 2 runs)
The per-pass rows above put a timer query on every draw; on this tiled GPU that splits passes and inflates the total 2-3x
(sum 33-43 ms against a true 11-16). The cost tool now prints the true frame ("TRUE frame GPU") first; use it for the 16 ms goal.
| Row | Desktop 1280x720 | Phone 390x844 dpr3 |
|---|---|---|
| sun (air rebuilt) | 16.2 / 13.9 | 15.9 / 16.2 |
| turn | 13.0 / 11.1 | 11.0 / 12.4 |
| zoom (p90 up to 27) | 16.0 / 16.9 | 19.4 / 21.1 |
| overview zoom | 21.4 / 20.8 | 16.6 / 18.5 |
56 draw calls per frame; about 5 fields. Largest left: overview zoom (ink + field sums 12-15 of the summed 31), zoom frames' tail.

## Quiet measurement at 3be27c9 (npm run cost --steps 8, nothing else running)
| Measure | Desktop 1280x720 | Phone 390x844 dpr3 |
|---|---|---|
| CPU per sun step | 0.46 ms | 0.36 ms |
| GPU per frame (full res; half res while moving) | 16.3 ms | 30.0 ms |
Phone's biggest: moon's second march 7.5, occlusion rays 6.4, air march 5.3, glow mipmaps 3.6.
- 2026-12-10: [scatter dossier](scatter-dossier-2026-12-10.yaml): exploratory research on scatter and progressive detail (grass to the horizon, placement by slope and features); not a spec. Read before designing scatter or vegetation.
- 2026-12-11: [grass continuity](grass-continuity-2026-12-11.md): the meadow must read as one meadow from the feet to the horizon; backlog of photographic-comparison notes (mountains, hills, lighting, atmosphere, sun).
