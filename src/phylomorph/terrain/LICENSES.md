# Licences

The Terrain page is Phylomorph's own work (the page, its ops, its GLSL), apart from the items below. (The old page's `droplets` erosion op, after SebLague/Hydraulic-Erosion, MIT, is not in this page.)

## vendor/atmosphere (the sky dome; now `sky/`, see `sky/LICENSES.md`)

atmosphere.js by Harada Moses Kiyohide (takustaqu), MIT; its LICENSE file is vendor/atmosphere/LICENSE.

Our patch to it: the star discs (`starDisc` in the sky shader, three star layers) are never narrower than 0.7 pixel, dimmed by (r/r')^2 so the light is the same, so stars no longer blink as the view turns. Applied to the vendored bundle's text; the same patch to src/shaders/sky.ts of the upstream source.

## falling rain and snow (the precipitation pass, `PRECIP_FS`, from the old page's app.js)

Ported from takustaqu/atmosphere (https://github.com/takustaqu/atmosphere), MIT-licensed, the same licence text as
`vendor/atmosphere/LICENSE`: the rain's four layers of streaks and the snow's six layers of flakes (`snowFlake`, `snowLayer`),
with their constants and blending, from `src/shaders/sky.ts`. Changed: each layer stands at a distance along the view ray and
is cut off where our land is nearer; in the orbit view the layers stand inside the dome. The sky itself (clouds, mist, whiteout,
lightning) is the library's, drawn by its own renderer.

## the water (the sea shader, `WATER_FS`, from the old page's app.js)

Ported from takustaqu/atmosphere (https://github.com/takustaqu/atmosphere), MIT-licensed, the same licence text as
`vendor/atmosphere/LICENSE`: the sea's waves (`waveSlope`, `waveSlopeHeight`, the swell and chop constants), its Fresnel mix of mirror and
deep water, and its whitecaps (Monahan's coverage, the foam field), from `src/shaders/sky.ts`. Changed: the mirror reads our live sky cubemap
(clouds included), waves stand at world positions, rain roughens the chop, the sun/moon glitter comes from our key light; no cloud shadows,
fog bend or polarizer.

## the moon's face (moon.bin)

Albedo (colour) map of the Moon from NASA's Scientific Visualization Studio, "CGI Moon Kit" (https://svs.gsfc.nasa.gov/4720/), `lroc_color_poles_2k.tif`, made from the Lunar Reconnaissance Orbiter Camera (LROC) mosaic. NASA imagery is public domain; credit to NASA's Scientific Visualization Studio and LRO. We made it grey and scaled it to 512 x 256 bytes (`magick lroc_color_poles_2k.tif -colorspace Gray -resize 512x256 -depth 8 gray:moon.bin`); it is fetched by the page beside it, never in a build. Credited on the page's About screen.

## the stars (stars.bin)

HYG database v4.1 (Hipparcos, Yale Bright Star and Gliese catalogues, compiled by David Nash), CC BY-SA 4.0: https://github.com/astronexus/HYG-Database. Credited on the page's About screen; see `sky/LICENSES.md`.
