# Licences

The Terrain page is Phylomorph's own work (the page, its ops, its GLSL), apart from the two items below.

## droplets (the `droplets` op, in app.js)

Particle hydraulic erosion, our own code written after the write-up and implementation in
SebLague/Hydraulic-Erosion (https://github.com/SebLague/Hydraulic-Erosion), which is MIT-licensed:

    MIT License

    Copyright (c) Sebastian Lague

    Permission is hereby granted, free of charge, to any person obtaining a copy
    of this software and associated documentation files (the "Software"), to deal
    in the Software without restriction, including without limitation the rights
    to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
    copies of the Software, and to permit persons to whom the Software is
    furnished to do so, subject to the following conditions:

    The above copyright notice and this permission notice shall be included in all
    copies or substantial portions of the Software.

    THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
    IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
    FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
    AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
    LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
    OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
    SOFTWARE.

## vendor/atmosphere (the sky dome)

atmosphere.js by Harada Moses Kiyohide (takustaqu), MIT; its LICENSE file is vendor/atmosphere/LICENSE.

Our patch to it: the star discs (`starDisc` in the sky shader, three star layers) are never narrower than 0.7 pixel, dimmed by (r/r')^2 so the light is the same, so stars no longer blink as the view turns. Applied to the vendored bundle's text; the same patch to src/shaders/sky.ts of the upstream source.

## falling rain and snow (the precipitation pass, `PRECIP_FS` in app.js)

Ported from takustaqu/atmosphere (https://github.com/takustaqu/atmosphere), MIT-licensed, the same licence text as
`vendor/atmosphere/LICENSE`: the rain's four layers of streaks and the snow's six layers of flakes (`snowFlake`, `snowLayer`),
with their constants and blending, from `src/shaders/sky.ts`. Changed: each layer stands at a distance along the view ray and
is cut off where our land is nearer; in the orbit view the layers stand inside the dome. The sky itself (clouds, mist, whiteout,
lightning) is the library's, drawn by its own renderer.

## the water (the sea shader, `WATER_FS` in app.js)

Ported from takustaqu/atmosphere (https://github.com/takustaqu/atmosphere), MIT-licensed, the same licence text as
`vendor/atmosphere/LICENSE`: the sea's waves (`waveSlope`, `waveSlopeHeight`, the swell and chop constants), its Fresnel mix of mirror and
deep water, and its whitecaps (Monahan's coverage, the foam field), from `src/shaders/sky.ts`. Changed: the mirror reads our live sky cubemap
(clouds included), waves stand at world positions, rain roughens the chop, the sun/moon glitter comes from our key light; no cloud shadows,
fog bend or polarizer.
