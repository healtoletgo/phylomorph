# Terrain: two reviews, 2026-12-09

Asked by Shawn: (1) if we rewrote the terrain demo from scratch today, library and our code merged, with a camera that never moves once
placed (pan, tilt, zoom only), what would we change; (2) an adversarial review of the interface for editing and navigating. Emphasis:
radical speed and radical simplification, keeping the mental model of what is offered and the look. Value order: simple >> normal
>> elegant >> spectacular >> performant.

Three reviewers read the code (ours, the sky library, the UI with desktop and phone pictures); this page is the designer's judgment of
their findings, checked against the code. Speed gains are ESTIMATES unless marked measured: the cloudy sky's cost was not measured, and
one reviewer's phone timing (4.5 s first frame) was taken while another reviewer's Chrome was running; idle runs today give 1.2-1.4 s.

## Review 1: the from-scratch design

### The verdict
The fixed eye is the right premise, and it is only half enforced. Every bug this week came from one datum having two owners: the eye
stood on a coarse map while the land drawn came from the levels; the peak was found on that map; the sky picture was drawn by one
clock and the land by another. The from-scratch design gives each datum one owner and makes everything that depends only on direction
a lookup.

### The design in five stages
1. **World**: the config (migrated at the edge only): land steps, sea, eye {distance, angle, height}, sky, time. Nothing else is state.
2. **Stack**: the nested levels centred on the eye, each baked by running the land steps over its footprint (today's `bakeLevels`,
   kept). The ONLY source of heights: `Hat` in shaders, and one GPU `sample(points)` for every CPU question (eye height, peaks,
   lakes, range). No CPU map.
3. **Survey**, once per world: places and the height range, read from the stack by `sample`, refined on the finest level, so the
   peak is the drawn summit by construction.
4. **Mesh**, once per world: the log-polar bands with heights from the stack (kept as is).
5. **Frame**: one camera value {yaw, pitch, fov} read once and passed to every pass. The sky is one direction texture (below); the
   land, water, sun, moon, rain and snow all read the same camera.

The sky, merged into our WebGL2 context:
- **One sky texture** (cube or panorama, 1024 desktop, 512 phone, half float) holds everything slow: the atmosphere, clouds, rays,
  contrails, rainbow and halos, aurora, Milky Way, haze. It is redrawn a slice per frame only while time or weather moves; a still
  sky costs nothing.
- **The view**: one full-screen pass looks the texture up by ray (pan, tilt and zoom are lookups, exact for a fixed eye) and adds
  what must stay per pixel: stars (our anti-aliased patch), the moon disc, the sun disc, meteors, lightning.
- **Everything else derives from it**: haze colour = a coarse mip; water reflection = a lookup at the reflected ray, with stars added
  per pixel the same way; ambient light = its hemisphere averages. No probe, no mirror camera, no fog cube.

### Ranked changes (boldest first)
Each is one change that can ship alone. Est. = estimate; lines are removed lines.

| # | Change | Why | Gain (est.) | Lines out | Look risk |
|---|---|---|---|---|---|
| 1 | **One sky texture, then lookups** (merge the library into our context first) | today a walk tick draws the library's 7,900-line shader ~8 times (6 fog faces, mirror, view, a cube face) plus a 10 Hz probe, each copied from a second canvas (render.js 1775-1806, 1726-1741, 1663) | sky work per frame cut ~6-10x; a still sky ~0; phone holds full rate | ~250 in render.js, 7-8 of 14 tier knobs | clouds at strong zoom may soften: judge every style x day/night; keep a per-view cloud pass below ~25 deg fov only if they do |
| 2 | **One height source; delete the coarse map** | the map is a second bake of level 2 (MAP_M 4000 = LEVELS_M[2], render.js:135, 138); four readers of "the height here"; `top` and the radius come from a 4 km map, so a taller far peak can be clipped | one full-size bake off the first frame (est. 100-250 ms), 4 MB | ~250-300 (cellH, the readback tiles, climb, standOnLevels, buildFinal, the spot worker) | none |
| 3 | **Delete the library's unused parts** | lens, flare, vignette, colour filter, wide gamut, its own rain, snow and sea, the `Atmosphere` class and loop, its governor, cache scheduler, feature-variant programs (one program for our fixed set) | compile time and memory; first frame on phone | ~3,500-4,500 of 12,629 | none (the rainbow's fake-rain adapter must go first: rainbow from our own rain amount) |
| 4 | **Above replaces Orbit** (decision 1 below) | orbit is the one place the camera moves: 22 branches in render.js, its own sky path, dome, bodies, grid, glides and fit in app.js | one mode, not two | ~600 across render.js and app.js | HIGH: the from-above picture changes |
| 5 | **A place change is a new world** (decision 2 below) | the eye glides between places in a world built around the eye: the levels, horizon, curve and shade are all eye-relative, so the glide needs a camera echo protocol (`rev`, `cameraSeen` with a 2.5 s wait), `eyeTo`, re-centring at 100 m | protocol shrinks to config, view, viewport one way | ~150 | the glide between places goes; a place change shows the new view after ~1 s |
| 6 | **Fixed radius** | the draw radius is derived, eased, snapped and reported (radiusGoal, easeRadius, rSnap, rSent, the 'view' status) to save baking far levels on flat land; haze already hides what is past the visibility | simpler first frame | ~60 | a clipped far peak appears (correct) |
| 7 | **Fewer far texels** | levels 5-9 are baked at 1024² like the 1 m level, then filtered down by footprint anyway | est. half the baked texels; desktop memory 147 to ~95 MB | negative (a per-level table replaces the tier knob and its 10 s re-bake path) | far ridgelines may soften: needs a side-by-side; I will not ship it on the estimate |
| 8 | **Horizon table: test it off** | a second worker built from stringified functions plus a readback stall, to skip hidden land | measure: delete if the frame rises under ~2 ms | ~90 | none |
| 9 | **Governor to 3 tiers, ~5 knobs** | most knobs exist for duplicate sky mechanisms (changes 1, 7) | n/a | ~80 | none |
| 10 | **One vocabulary** | three names for rain (mm/h, 0..1, a log amount), visibility in km and m, the sky's +Z north against our -Z (flipped in 9 places), five sky textures, `org`/`mid`/`eye`/`PL` for where we stand, 'status' for six phases | n/a | small | none |

Not taken: shading only the near levels (R6 of the first reviewer). Long low-sun shadows across far ranges are part of the look;
keep them until a picture shows they cost something that matters.

### Keep
The config language of steps (the one clean language here); the nested levels and the log-polar mesh (ordinary geometry clipmaps,
eye-centred); baked shade per level; the haze law; rendering in a worker with the `?inpage` fallback; the governor idea (decisive,
never mid-drag); our precipitation; the library's physical models (ephemeris, moon phase, scattering, stars, aurora, meteors, cloud
layers, rays, contrails, rainbow geometry).

### Order of work (smallest risk first; each measured before and after with `npm run cost` and terrain-perf)
1. Haze from a mip of the existing sky cube instead of the six-face fog cube: removes 6 of ~8 sky renders per tick (S).
2. Ambient light from the sky cube instead of `probe()` (S).
3. The horizon-table experiment (minutes).
4. Delete the coarse map: one height source (M).
5. Merge the library into our context; one program; delete its unused parts (M-L).
6. The sky texture with per-pixel stars, moon, sun, meteors, lightning; delete the sky picture, the carry, the mirror camera (L).
7. Fixed radius; governor to 3 tiers; the vocabulary.
8. Above, and places as new worlds, if Shawn decides so.
Estimated end state: render.js + app.js ~35% shorter, the library about a third shorter, desktop memory ~90 MB, the sky's share of a
frame about a sixth of today's.

## Review 2: the interface

### The verdict
Shawn's claim holds for kinds and places, not for paint. The chrome has one look (one height, radius, glass, icon set); the step card
is well built. What is inconsistent is how many KINDS of control there are (about 20) and where things live. The compass and the
time ribbon are the beautiful parts and the model for the rest; the panel reads as a generic settings tool.

### Defects, ranked
1. **Three pickers for "choose one of many"**: native select (place, weather, step options), a modal gallery (template), a side
   list with search and tabs (step) (app.js 486, 399, 743, 666).
2. **"Where am I" is three controls in two modes**: Walk/Orbit, a place select (walk only), Fit (orbit only), and double-tap also
   fits. A slot whose control swaps is two jobs. Orbit is a viewpoint, so it belongs with places.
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
- **Places**: one row of chips: Peak, Lakes, Centre (and Above, if decision 1 says so). Walk/Orbit, the place select and Fit go.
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
(template, delete) gets the same Undo.

Counts: control kinds about 20 to 6 (row, slider, chip, switch, picker sheet, instrument); always-visible controls 19 to 3; message
surfaces 5 to 2; duplicate paths removed: Fit (3), Copy (2), move (grip and menu), change (name and chip), open/close (Edit, X,
panel toggle).

Where the reviewer goes further than I would: thumbnails for templates are good but are a feature, not a simplification: later.

### Order of work
1. Developer content into About and the report; one message surface; Undo for template change (S).
2. Time strip out of the panel; Sky as one list with zero-as-off; precipitation chips (S-M).
3. The single sheet on desktop and phone; delete the panel (M).
4. One picker sheet with tap-to-try on touch (M).
5. Places as chips (with Above if decided).
Words for the new kinds (row, chip, Above, About) go to Orin before they are built, per the language rule.

## Decisions for Shawn (one each)
1. **Above replaces Orbit**: an eye high above the centre with a real downward tilt, pan/tilt/zoom only; the dome-and-bodies picture
   from above goes. Simplest by far (~600 lines, one mode) but changes what you see.
2. **A place change is a cut to a new world** (no glide between places; ~1 s to the new view), which removes the camera echo protocol.
3. **Order**: start with the sky's two small steps (haze from a mip, ambient from the cube), which are low risk and should show most
   of the sky's speed gain, while the interface's first two steps run in parallel.
