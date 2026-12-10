# Licences

The files here derive from `atmosphere`, the sky library by Harada Moses Kiyohide (takustaqu), MIT: https://github.com/takustaqu/atmosphere. Its licence is `LICENSE` beside them.

It came to terrain as the first page's vendored copy (archive/terrain-v1/vendor) (with our star anti-aliasing patch: star discs never narrower than 0.7 pixel, dimmed by (r/r')^2) at stage 7a, and is ours to change. At stage 7d.3 the one file was split into our shape:

- the models that define the look stay as the library had them, moved whole into TypeScript modules without typing (`clouds`, `celestial`, `ephemeris`, `weather`, `camera`, `lights`, `parhelia`, `noise`, `turrets`: `.ts`, `@ts-nocheck`, left out of the formatter and linter);
- the shader is GLSL 300 es parts (`*.glsl`, `pass/*.glsl`) assembled by `shader.ts`; `stars.glsl` is the one star function the sky and the water share;
- `renderer.ts` is ours (it replaces the library's renderer class; compiling and uniforms through `../gl.ts`).

## Stars

`../stars.bin` is made by `scripts/stars.ts` from the HYG database (Hipparcos, Yale Bright Star and Gliese catalogues, compiled by David Nash), version 4.1, stars to apparent magnitude 8: https://github.com/astronexus/HYG-Database. Licence CC BY-SA 4.0: https://creativecommons.org/licenses/by-sa/4.0/.
