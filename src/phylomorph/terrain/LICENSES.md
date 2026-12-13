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

## the water's surface simulation (Terrain's sim.ts and sim.step.glsl, deleted 2026-12-13; Landfall's water/step.glsl is its own)

Nothing of Evan Wallace's WebGL Water (https://github.com/evanw/webgl-water, MIT, (c) 2011) remains in the step: the earlier heightfield wave equation was ported from it, and the shallow-water flow (sim.step.glsl) replaced it, written from the idea of Chentanez and Muller 2010. Kept from the earlier work: the window that follows the view and the raised-cosine drops.
(https://github.com/evanw/webgl-water, `water.js`), (c) 2011 Evan Wallace, "Released under the MIT license" (the licence is stated in that file's header; the repository has no separate LICENSE file). Changed: the
pull is weighted by the shallow-water wave speed squared (depth), a face to land has none (a wall), the surface is carried by the current (semi-Lagrangian, cubic), forced by the wind's gusts, a downwind push and rain,
run in a window that moves with the eye, and read as a slope by the sea's shader. The sea of the old page (above) still gives the Fresnel mix and the wave constants.

## the moon's face (moon.bin)

Albedo (colour) map of the Moon from NASA's Scientific Visualization Studio, "CGI Moon Kit" (https://svs.gsfc.nasa.gov/4720/), `lroc_color_poles_2k.tif`, made from the Lunar Reconnaissance Orbiter Camera (LROC) mosaic. NASA imagery is public domain; credit to NASA's Scientific Visualization Studio and LRO. We made it grey and scaled it to 512 x 256 bytes (`magick lroc_color_poles_2k.tif -colorspace Gray -resize 512x256 -depth 8 gray:moon.bin`); it is fetched by the page beside it, never in a build. Credited on the page's About screen.

## the stars (stars.bin)

HYG database v4.1 (Hipparcos, Yale Bright Star and Gliese catalogues, compiled by David Nash), CC BY-SA 4.0: https://github.com/astronexus/HYG-Database. Credited on the page's About screen; see `sky/LICENSES.md`.

## the grass (the blades, `grass.vert.glsl`, after Quick_Grass)

Written after SimonDev's Quick_Grass (https://github.com/simondevyoutube/Quick_Grass), MIT-licensed, `public/shaders/grass-lighting-model-vsh.glsl`: the blade as a tapering strip bent along a curve by its lean, the wind as a moving noise field setting the lean's direction and amount, the base-to-tip colour, and the widening of an edge-on blade toward the camera. Rewritten for raw WebGL2 (three.js removed), the frame block, our height stack and the land's own light; the blades are placed on a grid of tufts snapped to the eye's cells. Its licence text:

> MIT License. Copyright (c) 2023 simondevyoutube. Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions: The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
