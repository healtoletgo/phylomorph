# Terrain: two reviews, 2026-12-09 (refined after Shawn's decisions)

Asked by Shawn: (1) if we rewrote the terrain demo from scratch today, library and our code merged, with a camera that never moves once
placed (pan, tilt, zoom only), what would we change; (2) an adversarial review of the interface for editing and navigating. Emphasis:
radical speed and radical simplification, keeping the mental model of what is offered and the look. Value order: simple >> normal
>> elegant >> spectacular >> performant.

Three reviewers read the code (ours, the sky library, the UI with desktop and phone pictures); this page is the designer's judgment of
their findings, checked against the code. Speed gains are ESTIMATES unless marked measured: the cloudy sky's cost was not measured, and
one reviewer's phone timing (4.5 s first frame) was taken while another reviewer's Chrome was running; idle runs today give 1.2-1.4 s.

## Decided (Shawn, 2026-12-09)
"Whatever is simpler and more performant. I'm not worried about preserving current behaviours: changing camera is a world rebuild."
1. **Orbit goes. Above is a place**: an eye high over the land, looking down by tilt; pan, tilt, zoom only, like every place.
2. **Placing the camera rebuilds the world.** A new place, a new eye: everything eye-relative is baked again for it. Only pan, tilt and
   zoom happen inside a world. No glide between places.

What follows from these, beyond the reviewers' proposals:
- **Nothing in a world ever re-centres.** The levels, mesh, horizon table and shade are baked once per world. Re-centring when the eye
  moves 100 m (relevel's `moved` case), `originNow`, `eyeTo`, the glide, `settle`, and the eye/target (`mid`) split all go.
- **The renderer owns the eye's height.** The page sends where to stand (distance, angle, or a place); the renderer bakes level 0
  there, reads the ground under the eye from it, and reports. No camera echo, no `rev`, no `cameraSeen` wait.
- **Tilt becomes a real rotation** (-90 to +90 degrees), the ordinary camera. Today's tilt is a lens shift (the image slides, the view
  does not turn), which cannot look straight down and is why the sky needs its own camera plus a horizon-dip correction. With a real
  rotation the land, water and sky share one camera, and `horizonDip` goes: the sea is drawn to the true, dipped horizon and covers
  the sky below it.
- **The peak is refined where you stand.** Standing at the peak means the world is centred on it, so the finest level always covers the
  summit; the eye goes to the highest texel there, on the drawn ground, every time. No climb across levels, no readback cache.
- **A survey finds places; it never gives heights.** Places (peak, lakes, centre) are properties of the land, not of the eye: they must
  be the same whichever place you stand at. So one small land-centred bake (256² over the land's middle, replacing today's 1024² map)
  finds candidates; heights always come from the eye's own levels after the rebuild. This corrects the first reviewer's "delete the
  map": its job (finding places) stays, its other jobs (eye height, the height range, the radius) go.
- **Above's height is a survey output**: high enough over the land's middle to see its mountains whole (about twice the land's span at
  the default field of view), capped by the haze. "Fit" is then just Above.
- **Moving the sea is a survey, not a rebuild**: places are found again; the eye stays where it is and its height follows
  `max(ground, sea) + 1.7 m`. The renderer's 45-line "where to stand when the sea moves" policy (the nearest-water scan) goes.
- **Land edits keep their live preview** (a coarse rebuild while a slider moves, the full one after): authoring depends on it.

## Review 1: the from-scratch design

### The verdict
The fixed eye is the right premise, and today it is only half enforced. Every bug this week came from one datum having two owners: the
eye stood on a coarse map while the land drawn came from the levels; the peak was found on that map; the sky picture was drawn by one
clock and the land by another. The design gives each datum one owner, makes a camera placement a new world, and makes everything that
depends only on direction a lookup.

### The design in five stages
1. **World**: the config (migrated at the edge only): land steps, sea, place (distance, angle, or Above), sky, time. Nothing else is
   state. A change of land or place starts a new world; time, weather and the view do not.
2. **Stack**: the nested levels centred on the eye, each baked by running the land steps over its footprint (today's `bakeLevels`,
   kept), at a per-level resolution. The ONLY source of heights: `Hat` in shaders, and one GPU `sample(points)` for every CPU question.
3. **Survey**, once per land and sea: places (centre, peak, lakes, Above) found on a small land-centred bake; the eye's height and the
   peak's summit then come from the stack.
4. **Mesh**, once per world: the log-polar bands with heights from the stack (kept as is), the horizon table if it pays (to test).
5. **Frame**: one camera value {yaw, pitch, fov} read once and passed to every pass; pitch a real rotation. The sky is one direction
   texture (below); land, water, sun, moon, rain and snow read the same camera.

The sky, merged into our WebGL2 context:
- **One sky texture** (cube or panorama, 1024 desktop, 512 phone, half float) holds everything slow: the atmosphere, clouds, rays,
  contrails, rainbow and halos, aurora, Milky Way, haze. It is redrawn a slice per frame only while time or weather moves; a still
  sky costs nothing.
- **The view**: one full-screen pass looks the texture up by ray (pan, tilt and zoom are lookups, exact for a fixed eye) and adds
  what must stay per pixel: stars (our anti-aliased patch), the moon disc, the sun disc, meteors, lightning.
- **Everything else derives from it**: haze colour = a coarse mip; water reflection = a lookup at the reflected ray, with stars added
  per pixel the same way; ambient light = its hemisphere averages. No probe, no mirror camera, no fog cube, no dome.

Protocol between the page and the renderer: page to renderer `config`, `view` {yaw, pitch, fov}, `viewport`, `debug`; renderer to
page `state` {phase, eye, places, notes, tier} and `error`. One direction each, no echoes.

### Ranked changes (boldest first)
Each ships alone. Est. = estimate; lines are removed lines.

| # | Change | Why | Gain (est.) | Lines out | Look risk |
|---|---|---|---|---|---|
| 1 | **One sky texture, then lookups** (merge the library into our context first) | today a walk tick draws the library's 7,900-line shader ~8 times (6 fog faces, mirror, view, a cube face) plus a 10 Hz probe, each copied from a second canvas (render.js 1775-1806, 1726-1741, 1663) | sky work per frame cut ~6-10x; a still sky ~0; phone holds full rate | ~250 in render.js, 7-8 of 14 tier knobs | clouds at strong zoom may soften: judge every style x day/night; keep a per-view cloud pass below ~25 deg fov only if they do |
| 2 | **Orbit goes; Above is a place** (decided) | orbit is the one place the camera moves: 22 branches in render.js, its own sky path, dome, bodies, grid, person, glides, fit, dimensions | one mode; no dome or orbit cube refresh | ~600 across render.js and app.js | the dome-and-bodies picture from above goes (decided) |
| 3 | **A placement is a new world** (decided) | the glide, re-centring, `eyeTo`, `rev`/`cameraSeen`, `settle`, the sea-move policy exist only because the eye moved inside a world | protocol one way; levels never re-baked mid-world | ~250 | none beyond the decision |
| 4 | **Real tilt** | lens-shift tilt cannot look down and splits the sky's camera from the land's (`horizonDip`, the sky carry) | one camera for every pass | ~60 | verticals converge when looking up, as in any camera |
| 5 | **One height source** | four readers of "the height here" (cellH, levelH tiles, Hat, the spot worker on the map); `top` and the radius come from a 4 km map, so a taller far peak can be clipped | the 1024² map bake becomes a 256² survey bake (est. 80-200 ms off the first frame), 4 MB | ~200 (cellH, readback tiles, climb, standOnLevels, the spot worker's map copy) | none |
| 6 | **Delete the library's unused parts** | lens, flare, vignette, colour filter, wide gamut, its own rain, snow, sea and ground, the `Atmosphere` class and loop, its governor and cache scheduler, its feature-variant programs (one program for our fixed set) | compile time and memory; first frame on phone | ~3,500-4,500 of 12,629 | none (the rainbow's fake-rain adapter goes first: rainbow from our own rain amount) |
| 7 | **Fixed radius** | the draw radius is derived, eased, snapped and reported to save baking far levels on flat land; haze already hides what is past the visibility | simpler first frame | ~60 | a clipped far peak appears (correct) |
| 8 | **Per-level resolution, fewer far texels** | levels 5-9 are baked at 1024² like the 1 m level, then filtered down by footprint anyway; lres as a tier knob forces a 10 s re-bake path | est. half the baked texels; desktop memory 147 to ~95 MB | the re-bake path and the knob | far ridgelines may soften: side-by-side first, not shipped on the estimate |
| 9 | **Horizon table: test it off** | a second worker built from stringified functions plus a readback stall, to skip hidden land | measure: delete if the frame rises under ~2 ms | ~90 | none |
| 10 | **Governor to 3 tiers, ~5 knobs** | most knobs exist for duplicate sky mechanisms and lres | n/a | ~80 | none |
| 11 | **One vocabulary** | three names for rain (mm/h, 0..1, a log amount), visibility in km and m, the sky's +Z north against our -Z (flipped in 9 places), five sky textures, `org`/`mid`/`eye`/`PL` for where we stand (one `eye` after 2-3), 'status' for six phases | n/a | small | none |

Not taken: shading only the near levels. Long low-sun shadows across far ranges are part of the look; keep them until a picture shows
they cost something that matters.

### Keep
The config language of steps (the one clean language here); the nested levels and the log-polar mesh (ordinary geometry clipmaps,
eye-centred); baked shade per level; the haze law; rendering in a worker with the `?inpage` fallback; the governor idea (decisive,
never mid-drag); our precipitation; the library's physical models (ephemeris, moon phase, scattering, stars, aurora, meteors, cloud
layers, rays, contrails, rainbow geometry); the live coarse preview of land edits.

### Order of work (each measured before and after with `npm run cost` and terrain-perf)
1. Haze from a mip of the existing sky cube instead of the six-face fog cube: removes 6 of ~8 sky renders per tick (S).
2. Ambient light from the sky cube instead of `probe()` (S).
3. Orbit out, Above in; a placement is a new world; real tilt; the protocol one way (L: one change, since they share the camera).
4. One height source with the survey bake (M).
5. Merge the library into our context; one program; delete its unused parts (M-L).
6. The sky texture with per-pixel stars, moon, sun, meteors, lightning; delete the sky picture, the carry, the mirror camera (L).
7. The horizon-table test; fixed radius; per-level resolution (with its side-by-side); governor to 3 tiers; the vocabulary.
Estimated end state: render.js + app.js about 40% shorter, the library about a third shorter, desktop memory ~90 MB, the sky's share of
a frame about a sixth of today's, no state shared between the page and the renderer but the config and the view.

## Review 2: the interface

### The verdict
Shawn's claim holds for kinds and places, not for paint. The chrome has one look (one height, radius, glass, icon set); the step card
is well built. What is inconsistent is how many KINDS of control there are (about 20) and where things live. The compass and the
time ribbon are the beautiful parts and the model for the rest; the panel reads as a generic settings tool.

### Defects, ranked
1. **Three pickers for "choose one of many"**: native select (place, weather, step options), a modal gallery (template), a side
   list with search and tabs (step) (app.js 486, 399, 743, 666).
2. **"Where am I" is three controls in two modes**: Walk/Orbit, a place select (walk only), Fit (orbit only), and double-tap also
   fits. Resolved by the decision: Above is a place.
3. **Time is filed under Camera** but sets the sky; the ribbon has no label.
4. **On a phone, editing hides everything else**: the panel is hidden while the edit sheet is open (index.html:209), so time,
   weather and place cannot change while editing; the open panel covers ~60% of the screen and is open by default.
5. **"Land" means four things** (panel section, the card that holds only the sea, the drawer title, sub-lands "Land 1/2"); four verbs
   for step work (Edit, Change, Add step, Change step 2); specialist words in user chrome (tier, config, Bortle, ZHR).
6. **Developer content in the main chrome**: build date, Reload, deploy spinner, fps and tier, two Copy buttons, a message log, a debug
   modal; five separate message surfaces (status text, chip, "trying" tag, toast, hint).
7. **Hidden and duplicated actions in a step**: turn off, move up, move down, delete in a "..." menu while the grip also moves; the
   Change chip repeats the step's name; template change destroys edits with no Undo while deleting a step has Undo.
8. **An icon that is a label on one row and a switch on the next** (more sky, precipitation type).
9. **"more sky" hides 5 of 9 sky sliders**, a second disclosure rule beside the step cards'.
10. **Touch picks blind**: hover-to-try is mouse only; the phone catalogue is full screen over the land.
11. **Access**: a few targets under 44 px (range toggle ~20, Reload 24, tabs 36); the ribbon and compass have no keyboard path; the
    compass idles at 40% opacity on a bright sky; Esc does not close the drawer.
12. **Chrome covers the painting**: on desktop a left panel and a right drawer each take a column.

### The proposed interface
Always on screen, three things:
- **Compass** at the top (as now: heading, sun, moon, tap to face).
- **Time strip** at the bottom (the ribbon, moved out of the panel, labelled by its own clock; as direct as heading).
- **One button** (sliders icon): opens the sheet; carries a badge when something is wrong.

**One sheet** (desktop: a closable column on the right; phone: a bottom sheet with closed, half and full, the scene framed above it,
the time strip outside it). One scroll, one row kind (label left, value right, tap or drag):
- **Places**: one row of chips: Above, Peak, Lakes, Centre. Tapping one builds that world. Walk/Orbit, the place select and Fit go;
  double-tap only faces the sun or moon.
- **Sky**: preset chips, then the nine sliders in one list; a slider at zero is off (bortle has no off and stays a plain slider); rain
  or snow as two chips beside precipitation. No icon switches, no "more".
- **Land**: the template name (opens the picker), sea as a slider row, then the steps. A step row: grip, name and a one-line digest,
  an on/off switch; tap expands in place; delete inside the expanded row; "Add step" at the end. A merge's other lands are indented
  rows in the same list (no "Land 1" / "With" headings).
- **About** (last row): build, Reload, Copy report. fps, tier and the log live in the copied report, not on screen.

**One picker kind**: a half-height sheet with search and tabs, used for templates and for steps (two uses, two lists: a template is a
whole land, a step is a step; one kind of control, not one list). Tap a row to try it live, with a bar carrying Keep and Undo; on
desktop hover still tries.

**One message surface**: a toast bar that carries Undo and "trying", plus the badge on the sheet button. Every destructive change
(template, delete) gets the same Undo. A world being built shows in the same bar.

Counts: control kinds about 20 to 6 (row, slider, chip, switch, picker sheet, instrument); always-visible controls 19 to 3; message
surfaces 5 to 2; duplicate paths removed: Fit (3), Copy (2), move (grip and menu), change (name and chip), open/close (Edit, X,
panel toggle), Walk/Orbit (gone with orbit).

Not taken: thumbnails for templates (a feature, not a simplification: later).

### Order of work
1. Developer content into About and the report; one message surface; Undo for template change (S).
2. Time strip out of the panel; Sky as one list with zero-as-off; precipitation chips (S-M).
3. Places as chips, Above among them (with architecture step 3).
4. The single sheet on desktop and phone; delete the panel (M).
5. One picker sheet with tap-to-try on touch (M).
Words for the new kinds (row, chip, Above, About) go to Orin before they are built, per the language rule.

## Open
- Above's exact height rule (twice the land's span, capped by the haze) is a first guess; judge it in pictures.
- Whether real tilt changes how the land reads when looking up at a near peak (converging verticals): check in pictures.
