# Terrain handoff, 2026-12-11

Read this first, then `meta/grass-continuity-2026-12-11.md` (the current task) and the "Grass" section of `meta/terrain-detail-design.md`. The handoff before this is `2026-12-10-terrain-handoff-evening.md`.

## Live since that handoff

- **The meadow is the default.** "Meadow below the peaks" (lands.ts `MEADOW_PRESET`, first in `LANDS`) is built from Shawn's reference alpine photo, as rings around the eye:
  - hillocks 65 to 90 m out
  - eight hills 600 to 1000 m out, +74 to +96 m
  - a ridge 3 km out, about +700 m
  - a scattered range 7 to 13 km out, +2300 to +3300 m, with rock and snow
  - sky: a few cumulus and 300 km visibility; the sun near midday, 10° right of ahead and 36° up; the view tilted up 12°
- **Presets are partial configs** (land, sea, sky, when, view).
  - The sheet's **Scene** row picks a whole preset.
  - The **Land** row's name opens a list of lands, which sets the land and sea only, as the Sky row's name opens its weathers. Its arrow opens the editor.
  - The current preset is matched on land and sea only.
- **Grass** is a material: `material: 'grass'`, coverage in the material array's A channel (snow and grass share one float in the temporary texture).
  - Far: a coloured, patchy ground, plus footprint-resolved fine detail: six octaves from 12 cm to 4 m, resolved across and along a fixed lean.
  - Near: instanced blades (grass.ts and its vert/frag shaders), a governor knob `grass`. The blade design is from SimonDev's Quick_Grass (MIT), credited in About and LICENSES.md.
- **Material colours:** rock blue-grey, soil reddish brown, grass yellowish green. Shawn chose them.
- **Land editor** (after Orin's adversarial review):
  - `say()` and `sayLands()` phrases in language.ts
  - one-line rows (33 px)
  - segmented controls (3 options or fewer), else a select
  - material dots and a left stripe in the material's colour
  - Keep (was "As before")
  - Off at slider ends that mean off
  - Change, Delete and Help in the ⋮ grip menu
  - unions closed to one summary line
- **Sheet:** the drawer's left edge drags to resize it, kept in `terrain.sheetWidth`. About has Theme: System, Light or Dark, kept in `terrain.theme`. The time strip, tilt band and notices are still dark in Light.
- **Meta:** `scatter-dossier-2026-12-10.yaml` (exploratory) and `grass-continuity-2026-12-11.md` (the brief and backlog), both linked from backlog.md.

## Next (in order)

1. **Grass continuity** (the brief's experiments 3 and 4; experiments 1 and 2 are done, 8f2e0ad):
   - The mid-meadow's new detail reads as **horizontal dark smears and streaks**, not grass. In the default view, and on desktop above all, it's worse than it should be. Fix this first: the long direction is too long at grazing angles, and the dark pits are too dark.
   - At golden hour (time about 17.2 on the meadow's date), the blades are lit orange and the material is dark green: give the material the blades' response to the sun, translucency included.
   - A yellow band sits at the blade edge at midday.
   - Then experiment 4: one patch field shared by grass.vert.glsl and land.frag.glsl.
2. **The default's view pitch:** main.ts wraps the default in `camera: {pitch: 3}`, so the default may not open at the meadow's 12°. Check which one wins, and decide.
3. **Phone:** grass is now the first thing a visitor's phone draws. Ask Shawn for a bench on his iPhone (About → Debug → Run bench), and check the `grass` knob drops at low tiers.
4. **Open decisions for Shawn:**
   - "Blend" as the one label for union, scatter and replace's how-words (a language change; old links need translating).
   - `cells.branching`, a dead slider.
   - The stars at Bortle 8.
5. **From the earlier handoff:**
   - the rest of stage 4 (the tail's fragment octaves)
   - the parked dashed grooves
   - snow by moonlight
   - moon libration
6. **Small:**
   - the meadow's GRASS step is a trick (replace everywhere, "where above −4000 m"). Try material grass on an earlier step; Orin suggested FIELD's blur. That needs a render to confirm.
   - scatter has no summary line in the editor
   - `window.setSheetWidth` is a debug global

## Notes

- Shots of the sheet: click `#sheetbtn`, then `[aria-label="Land details"]` or `[aria-label="About details"]`. `.btn.name` are the row name buttons: Scene, Sky, Land.
- The meadow's address can be generated from `LANDS[0].config` (it is the default now, so no address is needed).
- `npm run cost` drives land.html, not terrain. For the meadow's cost, use `__perf` at tier 0, as the grass builders did.
- The orin and builder rows of this session are in tokens.md. The designer's row needs Shawn's `/usage`.
