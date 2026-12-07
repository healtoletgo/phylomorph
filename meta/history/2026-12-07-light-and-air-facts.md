# Brief: the sun, the air and the compressed land (Phylomorph, Land study)

Second pair of eyes wanted. Judge the foundation, not the tuning. Everything you need is here; do not read the source.

## The scene
- A real place in real metres: flat-ish heightfield, coast 260 m north with a bay, ridges at 9.5 km and 12.5 km south
  (about 1–2 km high), hills between, land ends at 20 km. A person's eye at 1.87 m, at the centre. Two views of one
  scene: the eye's view (camera at the eye, only rotates) and an overview (camera outside, looking at the whole disk).
- **Compression** (`compress` in src/ink/space.ts). For a real point (x, y, z), with R its horizontal distance from the
  eye: s(R) = K·ln(1 + R/K) / R, K = 10 m. The point becomes (x·s, EYE + (y − EYE)·s, z·s): a uniform scale about the
  eye point, by a factor that depends on horizontal distance. Capped at A = K·ln(1 + 20000/K) ≈ 76 m. So 10 km → 69 m,
  20 km → 76 m; at 10 m things are already 30% smaller. A slider blends real ↔ compressed (s^t).
  - From the eye: every direction and the order along each line of sight are preserved.
  - Not conformal: locally the depth along the line of sight is scaled by K/(K+R), while width and height are scaled by
    r/R. At 10 km depth is squeezed about 7× more than width or height.
  - The flat sea at y = 0 becomes a bowl rising to eye height at the rim.
  - Everything (land, sea, plants, the person) is drawn as compressed geometry with an ink renderer (WebGL, screen-space
    passes).
- **Sun and moon** (`sunWay` in home-kit.ts). Only a unit direction. It turns on a vertical great circle through the
  zenith (an equinox sun at the equator): it rises behind the camera, passes overhead, sets ahead and to the left, over
  the ridges, and passes underneath. The moon is exactly opposite the sun, so every night has a full moon. In the overview
  the sun and moon are drawn as discs circling beyond the rim, at a finite place: only a picture.
- **Stars**: 800 faint drops beyond the air, hidden when the sky is bright.

## The air today (src/ink/gl.ts, the `AIR` GLSL)
- O'Neil single scattering (GPU Gems 2, ch. 16), 16 samples spaced as a cube toward the far end. A spherical Earth
  (6,371 km, 100 km of air). Rayleigh 5.8/13.5/33.1e-6 per m with an 8 km scale height; Mie 21e-6 per m with a 1.2 km
  scale height, g = 0.76, a dust multiplier. No ozone. Light scatters once only.
- For each pixel that shows a surface, the compressed depth is read back and inverted to the real distance,
  R = K(e^(r/K) − 1). The ray from the eye runs to that real distance, or to the top of the air for the sky.
- The sunlight reaching each sample uses the Kasten–Young air-mass formula at the sample's local sun zenith angle.
  **Bug:** that formula is valid only for angles up to 90°. Clamped at 95.5°, the air mass falls from about 38 to 0.8,
  so air with the sun below its horizon gets nearly unfiltered light. This makes the yellow and olive skies and the oval
  bands seen near sunset.
- A surface is drawn as surfaceColour · 2.2 · T · Ts + S, then 1 − exp(−x). T is the share of light the ray from the eye
  lets through, S the light scattered in, Ts the sun's transmittance at the surface. The exposure is fixed (a "sun
  strength" uniform).
- The sky pass draws the sky, the sun's disc (0.53°) and a 1.5 strength moon disc, under everything drawn. It knows only
  the sun, so a moonlit sky is black.

## The land's light today (the ink pass, plus lighting.ts)
- A second, painted light model. `lightAt(sunHeight)` gives the key light's colour, strength and the ambient by hand;
  `moonAt` and `moonlight` give the moon's; `hillsAt` recolours the hills by the time of day. The ink pass lights with
  this. The air then multiplies the result by Ts.
  - So sunset is reddened and darkened twice.
  - **Night land is exactly 0:** Ts, the sun's transmittance, multiplies the moonlight and the ambient too.
- Surface normals are taken from the compressed mesh and turned into page directions, so distant slopes swing to face the
  eye. Shadows are traced a few pixels across the screen (6–32 px) in the compressed image, so a ridge cannot shade the
  near land.

## What Shawn sees
- The sky blows out to white at midday.
- Near sunset the sky overhead is olive or brown, not blue, and there are strange oval bands.
- The land goes pitch black at sunset and at night ("we should never go to 0").
- "Why is the sun shining THROUGH the mountains?" The sun is setting behind the ridge, but the ridge is washed out by
  glow and the near land is still lit.
- He wants, as far as possible, real atmospheric effects, scaled so that the compressed land is taken into account.

## The designer's (Opus's) current analysis
1. **Principle:** the compression is how the eye's view is drawn, not a place. From the eye, the compressed scene's
   picture is the real land's picture. So the compressed geometry only decides which real point each pixel shows. Light,
   shadow, normals, air and reflection all belong to that real point, in real metres.
2. The sun as a direction (infinitely far) is right: it is parallel light in the real land. Shadows come from one shadow
   height field, built each frame from the real heightmap along the sun's direction. It serves surfaces and air samples
   alike, so the air in front of a ridge is shaded, which is the "shining through". The edge is soft over the sun's 0.53°.
3. One light, from the air.
   - Delete the painted model.
   - Use Hillaire 2020 (lookup tables of transmittance, light scattered more than once, and the sky's look; ozone).
   - Sunlight reaches the land through the air at the real point; the ambient is the sky's light over each half of the
     sky; the moon is a second source at about 1/400,000 of the sun.
4. An eye that adapts (exposure from the scene's light, night vision going blue-grey), with a floor of moonlight,
   starlight and the night air's own faint glow. Never 0.
5. The overview as a model on a table: surfaces carry their real light, with no air between the outside camera and the
   model.
6. A change of method: check numbers against measured values (how much light gets through at 10 km; the sky's
   brightness overhead as the sun goes down; the shadow height behind a ridge), then pictures of a fixed list of scenes.

## Shawn's questions to you
A. Should the sun (and moon, and stars) be infinitely far, a direction, as now? Or should each be at its true distance,
   run through the same polar compression, so that its place in the scene is "perceptually true"? Does either choice
   change anything physical seen from the eye? What does it mean for the overview?
B. Is this foundation elegant or a pile of hacks? Is "compression only places the eye's view; physics in real space" the
   right single idea? Or is there a cleaner formulation, such as doing the physics in compressed space with the
   compression's metric, or compressing something else entirely?
C. What is still missed?
D. If we rewrote it from scratch: the smallest architecture, in a few lines.
