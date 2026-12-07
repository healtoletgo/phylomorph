# Design brief v5: light, air and the compressed land (Phylomorph, Land study)

Facts about today's code are in `air-brief.md` (its sunset geometry is wrong; see below). This brief replaces v4. The final Fable round said: sound, minor notes. Its notes are folded in.

## Rounds so far
1. Kasten–Young air mass used past 90°.
2. Two stacked light models, with Ts multiplying moonlight and ambient.
3. Normals and shadows taken from compressed geometry.
4. The compressed scene treated as a world.
5. (Opus 1) The sun sets over the sea and rises behind the ridges; no water; two drawing paths were too many.
6. (Opus 2) Drops and strokes were not covered, and a second reflectance model was written beside the ink's.
7. (Opus 3, "significant gaps", foundation holds)
   - The ink works in shares of the light, not amounts.
   - The ambient had no colour.
   - The radiance buffer is a pipeline change.
   - The second key buys nothing.
   - The shadow field's resolution was missing.
   - The light must vary per pixel.
   - `uNight` is a second painted switch.
8. (Fable, "sound, minor notes")
   - Where the amount and the air sit relative to the blend.
   - Glows taking two paths.
   - The exposure table must be derived, not painted.
   - The ground bounce and the normalisation needed defining.
   - The planet's edge was missing from visibility.

## Goal (Shawn)
- Real atmospheric effects, taking the compressed land into account.
- Night is never 0.
- The sun never shines through mountains.
- The ink look survives.

## Facts (checked in the source)
- **`compress`:** a uniform scale about the eye point by s(R) = K·ln(1+R/K)/R, with R the horizontal distance, K = 10 m,
  capped at 76 m (20 km). Not polar. From the eye it preserves directions and the order along each line of sight. Not
  conformal.
- **Geometry:**
  - The sea is north, 14 m below the eye.
  - The ridges are south: 700–1100 m high at 9.5 km, and 1300–2200 m at 12.5 km.
  - The sun rises behind the ridges and sets over the sea; its compass direction takes only those two values.
  - The full moon is opposite.
  - The sun stops reaching any land about 1.5° below the horizon. After that the moon's light (about 0.25 lux) is
    roughly 1/1600 of the sky's.
- **One degree of freedom (the phase).** The eye never moves. The land never changes.
- **A Thing** has drops and an optional mesh and one depth. Plants are strokes, stars glowing drops, land and sea meshes.
  Mesh normals are in the page frame.
- **The ink pass** (gl.ts ~540–684) is the reflectance model and it stays.
  - It reads `uAmb` as a *share* (0..1). It reads the key's colour as a tint plus a dimness relative to its brightest
    channel, and the ambient takes that same tint.
  - It clips in display terms (a soft clip at 0.9, min(c·cov, alpha)).
  - It applies the air and 1 − exp(−x) inside each field's pass (line 684). The fields are then alpha-blended in display
    terms.
  - It already rebuilds each pixel's position from depth.
  - `uNight` switches glow to additive at night, and it is painted.

## The design
**One idea:** there is one world, in real metres. The compressed scene is how it is drawn. **Physics decides the amount
and colour of light arriving at each real point, and what the air does between the point and the eye. The ink decides how
matter answers, in shares.**

1. **Real attributes.**
   - Every Thing has a place.
   - Meshes carry a real position and a real normal per vertex (computed on the real land). Each fragment has its own
     **real distance** from those, never a compressed depth inverted (a half-float compressed depth is off by about 100 m
     at the ridges).
   - Drops use their anchor's distance.
   - The world and page spaces are named.
   - Occlusion is recomputed on the real land, as the share of open sky.
2. **Sources.**
   - The sun and moon are directions with radiance, 0.53° across, the moon at about 1/400,000 of the sun. Stars are
     directions with radiance.
   - Infinitely far is exact (parallax 1e-7 and 5e-5 rad). `compress` is not polar, so a compressed sun would leap
     between infinity and the rim.
   - **One key:** the sun, until it reaches no land; then the moon. The switch happens where the key's light is about
     0 (the sun term is exactly 0 by then), so it cannot be seen.
3. **Air.** Hillaire 2020: Rayleigh, Mie and ozone, spherical Earth. Transmittance and multiple-scattering tables are
   computed once; one sky table over (view direction, phase); the moon's sky is the table half a turn later × 1/400,000.
4. **Visibility.** One **horizon map** over the real land for the two azimuths, across the phase, computed once.
   It sits on a **log-radial grid**, the compression's own spacing: fine near the eye, where the hummocks need it, and
   coarse at the ridges, with a phase step of at most 0.25°. `visible(p, source)` = the land field AND the planet's sphere
  (the sea horizon's curvature ends the sunset light on the ridges; refraction is ignored). It is soft over 0.53°, and surfaces, drops (at their anchor) and air samples
   all use it. The drop shadows of plants and the person (`uShadow`) stay.
5. **Light arriving, split for the ink.** For each pixel, the ink pass gets:
   - the key's direction, and its colour E_key · T_air(p) · visible(p), evaluated **per pixel** from the real distance and
     the shadow field;
   - the **ambient's colour**, sky irradiance from the sky table plus the ground bounce (one albedo, the same one Hillaire's multiple-scattering table
     uses, × the current downward irradiance), times the share of open
     sky (a new uniform: shadows go sky-blue, not key-orange);
   - all of it **normalised**: each colour is divided by its brightest channel, and E is that brightest channel. The
     ambient's share is E_amb / (E_key + E_amb). The ink's input for dimness from the tint is then always 0: delete it.
   
   The ink shades in shares as it does now. **Per fragment, in each field's own pass, before the blend:** (ink × E_total)
   · T + in-scatter, multiplied by alpha. So a soft leaf edge over a far ridge gets its own air, without halos.
6. **Water:** Fresnel, the sky table in the reflected direction, and the sun's glint widened by the wave slopes.
7. **Air between:** L · T + single scattering · visible + multiple scattering (unshadowed), from each fragment's real
   distance. Meshes take it from their real position; drops from their anchor.
8. **One radiance buffer, one tone pass.**
   - Every field writes radiance × exposure, multiplied by alpha, into one float buffer. The exposure is scaled in before
     writing, so a half float keeps moonlit night. The stars are included.
   - Only 1 − exp(−x) leaves the field passes; the air stays in them.
   - Exposure comes from a table over the phase, **derived from the model's own light at the eye**, never painted. It is
     bounded (the bounds in stops are the only taste numbers, kept with the grade): night stays a few stops darker and above 0.
   - Then the tone curve on luminance with gamut compression, then night vision (blue-grey, from the exposure, replacing
     `uNight`), then **the ink grade** (the only place for art; Shawn's taste moves here from `hillsAt` and `lightAt`).
   - **Glowing ink has a real radiance in the same buffer**, so day drowns it as it does the stars. Only true interface
     ink is added after the grade.
9. **Overview.** The same Things from outside, with no air pass, and the sun and moon as markers on one sphere. The
   squashed ridges are lit by their real, steeper normals, so the shading won't match the shapes. That is accepted: it is a
   map of what the eye sees.

## Deleted
- The painted Land light inputs (`lightAt`, `moonAt`, `hillsAt` as light).
- Ts multiplying everything.
- The screen-space land shadow ray (gl.ts 567–571).
- The page-frame normals as the source of light.
- The depth inversion.
- The hide-stars rule.
- `uNight`.
- AIR_STRENGTH, SURF_LIGHT, and the per-field 1 − exp(−x).

## Order of work
(Step 1 was narrowed on 2026-12-07: the painted inputs go in step 2, when the Hillaire air can give the sky's light.)
1. Real normals and real distance; the shadow field; the ink fed with normalised physical light (old air at first); the
   painted inputs gone.
2. Hillaire air and the sky table.
3. The one radiance buffer, the exposure table, the tone curve and night vision.
4. Water.
5. The ink grade.

## Checks
First numbers:
- transmittance at 10 km;
- zenith luminance against sun elevation;
- the shadow height behind a ridge.

Then scenes:
- noon: the ridges clear, the zenith blue;
- sunrise behind the ridge;
- sunset over the sea: a glitter path, the sky in the water;
- just after sunset: alpenglow, the Belt of Venus, the full moon rising;
- the sun 6° down;
- a moonlit night;
- a leaf and the hillside behind it, at noon and at sunset.

## Left alone
The one-colour ambient loses the split at sunset between an orange north and a blue south. Revisit only if the sunset
check looks flat.

## Words (orin, 2026-12-07)
- A Thing's **place** in the world: no second noun, and no "real".
- **distance**: to the eye, in metres. **depth** is kept only for the compressed drawing order.
- **world** / **page** spaces: "frame" is taken by frame.ts.
- **ambient** = {colour, share}.
- **radiance buffer**.
- **ink grade**.
- **horizon map**.
- `visible(p, source)`.
- **share** is 0..1; **amount** is physical (E).
- **key**: the sun or the moon.

## Words to review (orin), as first proposed
- place;
- real distance;
- world frame / page frame;
- ambient colour;
- radiance buffer;
- ink grade.
