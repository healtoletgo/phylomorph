# The water lab: one page at /water/

Shawn, 2026-12-12: "there's a bunch of different water things going on now… One thing: /water/". This page replaces water-study.html and water-pool.html; when it is live, they are removed, and their code is kept in git history. It is a standalone place to find a water look and its controls. It is not Terrain: it has no polar view, no detail by distance and no journey.

## What the page is

- **View:** a normal 3D view, with one WebGL2 canvas.
  - Desktop: drag to orbit, right-drag or shift-drag to pan, wheel to zoom.
  - Phone: one finger orbits, two fingers pan and pinch to zoom.
  - The camera is not in the address. Reset view is in the sheet.
- **Sheet:** Terrain's sheet, the same in both layouts: a right-hand column on desktop, and a bottom sheet with detents on a phone. It has a top page and detail pages, the same rows, sliders, preset picker, Messages, About, theme and copy report. Reuse rule:
  - import Terrain's ui.ts, picker.ts, problems.ts, notice.ts and theme.ts as they are;
  - if sheet.ts cannot be used as it is, move its page-independent shell (the layouts, detents, top and detail pages, Messages and About) into a shared module that both pages use;
  - Terrain must not change: terrain-same and the smoke must pass unchanged.
- **Time strip:** Terrain's time strip at the bottom, in time-of-day mode only. It moves the sun, or the moon at night, across the dome. The light follows: the light direction, the sky colour on the dome, and the sun's or moon's glint in the water.

## The sheet's top page

| Row | What it holds |
|---|---|
| **Basin** | A preset: Pool, Bowl (round), Harbour (a pool with an opening to open water), Channels. Channels is flat ground at 1.5 m with one `carve` of a union of channel paths, each from the middle to past the world's edge at its own angle and width (2 to 16 m); its presets are Straight (0 and 180 degrees), Y (180 and plus or minus 35), L (180 and 90) and Cross (0, 90, 180, 270). Its page lists the channels (Angle, Width, In or Out, Remove), Add channel, and Roundness: the radius in metres of a level-bed pool at the middle where the channels join (a Terrain `round` step was tried and rejected: it rounds the banks' crests, not the joins). Choosing a basin clears everything added, after a notice that can be undone. Its detail page holds the basin's edges (see Edges, set per channel) and Flow (m³/s, Terrain's word; used only by Channels with two or more channels, from the channel marked In to the one marked Out). An old Channel land no longer reads as a basin: it draws as land, with a note in Messages. |
| **Sky** | A preset: Clear (blue sky with the sun), Clouds (painted clouds with the sun), Night (stars with the moon). The sky is a dome over the scene with a picture painted on it, and nothing more. |
| **Water** | The sliders that act on all the water: Wind (m/s, which roughens the surface and drives capillary ripples along its direction, with Direction), Reflectivity (0–1, the share of the Fresnel reflection kept), Clarity (how far you see into the water), and Depth (m, the water level). The added phenomena are listed below them. |
| **Objects** | The added objects. |
| **Add** | A button, also docked on the canvas like Terrain's floating button, that opens the catalog. |
| Messages, About | As in Terrain. |

## Add: one catalog with three groups

The catalog is Terrain's preset picker, with a group heading per kind. Select an entry, then click or tap the water to place it, and it is added with its defaults. Its detail page then opens, and a new row appears under its group. Every entry has Place (drag it on the canvas, or use x and z sliders) and Remove, so every kind gets every verb.

| Group | Entries, with their properties |
|---|---|
| **Water**, the phenomena | **Ripples** (a point source of rings): period, strength, pulse or steady. **Wave train** (a line source of parallel crests): direction, wavelength, strength. **Whirlpool**: strength, radius, spin direction. **Boil** (upwelling that domes and spreads): strength, radius, pulse. |
| **Edges** | **Wall** (stone: reflects), **Beach** (a sand slope: waves shoal and die), **Reeds** (soft: absorb, part pass through), **Rubble** (broken rock: part reflect, scatter). Selecting one shows the basin's edges as segments; a click sets that segment's kind. An edge is never added, only changed, so it has no Remove; its Remove is setting it back to the basin's own kind. |
| **Objects** | **Rock** (above the water), **Submerged rock** (with a depth slider), **Post** (a thin pillar that sheds a wake in a current), **Breakwater** (a short wall, with length and angle). Each has size, and the rocks have roughness. |

## How the things reduce to the engine

Every thing reduces to the engine that is already built. None is a separate effect:

- **The engine:**
  - water-pool's iWave field;
  - the bed compiled from Terrain's land language;
  - the material terms (reflection, transmission, friction);
  - the stream-function current;
  - water-study's glossy optics: Fresnel, a sky-dome reflection and raymarched reflections of the banks and objects.
- **Objects** are land-language forms (cone, island, path) with a material, placed into the bed. The water reacts to them through the bed and the material terms.
- **Edges** are the material of the bank under a segment. Beach also lowers the bank to a slope.
- **Ripples, Wave train and Boil** are generators in the wave field: a point, a line, and a dome that spreads.
- **Whirlpool** is a vortex added to the stream function, which bends the waves through the current. Its surface dip comes from the swirl's speed: the dip is v²/2g.
- **Wind** roughens the surface through the micro-detail layer and adds capillary ripples. It drives no current.
- **Flow** drives the current in Channels with two or more channels (In to Out), as in the pool lab.

## Address

The whole scene is in the address as `#c={...}`, with Terrain's address.ts reading and writing it:

```
{ basin, edges: { <segment>: kind }, sky, time, wind, direction, reflectivity, clarity, depth, flow,
  water: [ { kind, x, z, ...its properties } ], objects: [ { kind, x, z, ...its properties } ] }
```

An unknown kind or property is a note in Messages, with what was done instead. It is never dropped silently.

## Language check

- **Words:**
  - Reused from Terrain or earlier designs: Flow, Sky, Wind, Direction, Messages, About, Preset, Place, Remove.
  - Basin is new. It is the shape of the container and replaces Shawn's "scene", because Terrain's code already uses "scene" for everything a preset can change.
  - Water is the row for the water's own settings and phenomena.
  - Objects and Edges are new group names.
  - Add is a new UI action.
  - The phenomena names are the vocabulary's words where it has them (whirlpool for vortex, boil). Ripples and Wave train come from part two's "generator".
  - Reflectivity uses part two's material word, reflection. Clarity is new.
- **Kinds:**
  - The added kinds are phenomena, edges and objects.
  - All are named in the address, carry the same Place and Remove verbs (an edge's Remove is a reset, as above), and are listed and opened in the sheet.
- **Kernel:** everything reduces to bed, material, wave generator and stream function, as listed above. No new simulation kernel.
- **Second paths:**
  - An object's material and an edge's kind are the same material record; there is no second table.
  - The basin's edges and objects both compile through land.ts.
- **Holes:**
  - Edges cannot be dragged, because they are segments of the basin.
  - Phenomena carry no material.
  - Wind has no current.

## After Orin's review (decided; this overrides the sections above)

1. **Two water kinds, as the vocabulary has them.**
   - `wave` is a point or a line, with place, period, height, direction (for a line) and the `pulse` form.
   - `vortex` has `circulation` (the swirl) and `rate` (upwelling: a boil is a vortex with rate and little circulation).
   - The catalog keeps the four names, Ripples, Wave train, Whirlpool and Boil, as presets of these two kinds.
2. **Place is Terrain's `distance` and `angle`,** from the basin's centre. Dragging on the canvas sets them.
3. **Depth is `sea`; Clarity is `visibility`** (Terrain's words).
4. **Shawn's "water reflectivity" slider is named Mirror.** Mirror is Terrain's word for the water's optical reflection, and it reflects the sky and the banks. The material term `reflection` stays a wave's share turned back at a bank. These are two meanings, so they get two words.
5. **Edges are not a kind:**
   - An edge is the material, with its slope and relief, on one segment of the basin's land path.
   - The Edges group lists Wall (rock), Beach (soil, or sand if the material is added later, on a tilted flat) and Rubble (rock with relief) as presets.
   - Clicking a segment sets it.
   - Reeds are cut, because they are a plant.
6. **Objects are land ops:**
   - Rock and Submerged rock are one `cone`, and differ only by height against `sea`.
   - Post is a thin cone; Breakwater is a `path`.
   - Roughness is cut.
7. **The lab's config is Terrain's config,** with land ops, sea, visibility, sky, time, flow and wind, plus `water: [...]`. It is read and written by Terrain's address.ts and toConfig. The lab could move into Terrain later.
8. **Basin is a land preset.** Choosing one replaces the land and clears the water list as well, because Shawn asked for that: the things are placed for that basin. A notice can undo it.
9. **The time strip moves the painted sun or moon** and the light together. They are one position.
10. **The sheet:** the planned step is to extract a shared shell (the layouts, detents, top and detail pages, Messages, About, theme and report). Terrain's sheet.ts keeps only its rows. Terrain must stay pixel-identical (terrain-same) and pass the smoke.
