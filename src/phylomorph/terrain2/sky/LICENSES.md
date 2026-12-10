# Licences

`atmosphere.js` is the sky library by Harada Moses Kiyohide (takustaqu), MIT; its licence is `LICENSE` beside it.

It is terrain/'s vendored copy (with our star anti-aliasing patch: star discs never narrower than 0.7 pixel, dimmed by (r/r')^2) taken for terrain2 at stage 7a, and is ours to change from here on. terrain/'s copy is untouched. Changes in this copy:

- `options.gl`: the renderer draws with the caller's context instead of making a WebGL1 one on its canvas.
- WebGL2 (`this.gl2`): no `EXT_shader_texture_lod` (plain `texture2D`, the same on these textures), no `WEBGL_draw_buffers` or half-float extensions (the cloud target is `RGBA16F`, core, rendered to with `EXT_color_buffer_float`), no timer query (`timing` is off); the sky cache stays off.
