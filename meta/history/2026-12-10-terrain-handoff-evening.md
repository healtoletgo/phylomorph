# Terrain handoff, 2026-12-10 (evening)

Follows `2026-12-10-terrain-handoff.md`. Everything below is live on main.

## Read first
- `meta/terrain-detail-design.md`: the end holds today's decisions ("Decided later the same day", "Orin: rock and material words", "Decided on Orin's questions", "Found at stage 3", the parked dashed grooves).
- `meta/terrain-audit.md` "Decisions": the default weather is Clear at 300 km.

## What landed this afternoon
- **Sky:** Clear is 300 km and the default weather (no more Custom at first). Night grain in the sky target. City dome glow by Bortle (zero at 2), lighting the land through the probe.
- **Governor (Shawn's iPhone):** never asks for more than 60 fps (a 120 Hz display read 8.3 ms and walked the page to tier 4); climbs with up to 2% hiccups (one slow frame in 4 s kept it low forever). Both have tests that reproduce the phone.
- **Moon:** crisp at canvas pixels at every tier; NASA SVS CGI Moon Kit albedo (moon.bin, 512x256, public domain, credited), Lommel-Seeliger, earthshine, turned by latitude. `sky.magnification: {sun, moon}` (1 = true size .. 20, log sliders "Sun size", "Moon size"; defaults sun 6.4, moon 10 = the old looks).
- **Aurora:** no hatch or crawl at low tiers; ray phase continuous with altitude; march steps are a tier knob.
- **Zoom points:** "1×" (50°, the default) and "Life size" (the screen subtends its own angle; estimated per device kind) on the band; `view.zoom` may be `'life'`.
- **Land, detail stages 3-5:** `cells` gained octaves, roughness and mode `blocks`; `replace` gained `how: mix|sum`; rock on the default preset's slopes over 30° (flat faces, grooves, continuous borders; edges carried through the levels as exact minus the level above's Catmull-Rom). Relief (stage 4): left-out octaves as slope variance, Oren-Nayar plus grazing shadow, material array at 128². Materials (stage 5): `material` on every step (soil, rock, snow), coverage stored, the scene's `materials` table colours it; snow above 118 m (20% of the ring by area). A land of 9+ passes no longer binds over its scatter textures.
- **Audit leftovers:** one Frame std140 block, modeful functions split, per-frame allocations, words, pure-core tests.
- **Gate:** the tour starts at a random step and goes round-robin; a step starts only if its last time fits; the double-tap taps the land, not the sheet; odd addresses are node tests (`readAddress`).
- **Cleanup:** dead worktrees, branches and stashes gone; five bits of real old work on local `attic/*` branches (not pushed).

## Next
1. Stage 4's rest: the tail's fragment octaves (at most two) and the governor knob that drops them first.
2. The dashed grooves on rock at the feet (parked, evidence in the design doc): a CPU reference of the level chain for one blocks octave.
3. Snow: by moonlight not yet judged; caps could break up by slope and wind.
4. Moon libration (not done).
5. Bench on Shawn's iPhone at night: confirm the tier climbs (Messages: "quality: tier ... probe") and the night sky cost.

## Open for Shawn
- `cells.branching` does nothing (the shader never reads it): remove it with a note for old links, or make it act?
- At Bortle 8 many stars and the Milky Way still show: tighten?

## Habits learned today
- Never pipe a check through `tail` in a commit chain: `set -o pipefail` (twice a failure was hidden).
- Merging builders' terrain-same baselines conflicts: keep main's, rebuild, `--record`, rerun.
- `npm run cost` measures the ink page, not Terrain; Terrain's numbers come from its in-page bench.
