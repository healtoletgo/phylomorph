// Grass blades near the eye, drawn after the land where the land says `material: 'grass'`: a grid of tufts round the eye (snapped to its cells so a blade stays where it grew),
// each placed on the height stack, thinned by the grass's coverage, swayed by the weather's wind. Beyond its range the land itself is green (land.frag.glsl).
// The knob (the governor's, `grass`) is the cells a side of the grid: 0 draws none.
import { FRAME_GLSL, frameBlock } from './frame.ts';
import { locations, program } from './gl.ts';
import frag from './grass.frag.glsl';
import vert from './grass.vert.glsl';
import haze from './haze.glsl';
import landVert from './land.vert.glsl';
import { LEVELS } from './levels.ts';
import { materialColours } from './materials.ts';
import meadow from './meadow.glsl';

const NL = LEVELS.length;
const BLADES = 5; // a tuft; the same as the shader's
const VERTS = 15; // a blade's five triangles
export const GRASS_SPAN = 36; // metres across the grid at the knob's top (224 cells); a lower knob keeps the cell's size and so shrinks the span
const CELL = GRASS_SPAN / 224;

export function createGrass(
  gl: WebGL2RenderingContext,
  textures: WebGLTexture[],
  bakeHeader: string,
  material: WebGLTexture,
) {
  const p = program(
    gl,
    `${bakeHeader}#define NOMAIN\n${landVert}${meadow}${vert}`,
    `#version 300 es\nprecision highp float; precision highp int; precision highp sampler2D;\n${FRAME_GLSL}${haze}\n${frag}`,
    'grass',
  );
  const u = locations(gl, p);
  frameBlock(gl).attach(p, 'grass');
  const AMB = NL;
  const CUBE = NL + 1;
  const MAT = NL + 2;
  gl.useProgram(p);
  gl.uniform1iv(
    u('uL[0]'),
    LEVELS.map((_, k) => k),
  );
  gl.uniform1i(u('uAmb'), AMB);
  gl.uniform1i(u('uCube'), CUBE);
  gl.uniform1i(u('uM'), MAT);
  gl.uniform1f(u('uCell'), CELL);
  gl.uniform1f(u('uRmax'), 300000);
  const empty = gl.createVertexArray();
  return {
    /** the blades of `cells` a side, into the frame that is bound, over the land's depth; `centre` is the levels' centre */
    draw(centre: [number, number], cells: number, ambient: WebGLTexture, cube: WebGLTexture) {
      if (cells <= 0) return;
      gl.useProgram(p);
      gl.bindVertexArray(empty);
      gl.disable(gl.BLEND);
      gl.disable(gl.CULL_FACE);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.depthMask(true);
      textures.forEach((t, k) => {
        gl.activeTexture(gl.TEXTURE0 + k);
        gl.bindTexture(gl.TEXTURE_2D, t);
      });
      gl.activeTexture(gl.TEXTURE0 + AMB);
      gl.bindTexture(gl.TEXTURE_2D, ambient);
      gl.activeTexture(gl.TEXTURE0 + CUBE);
      gl.bindTexture(gl.TEXTURE_CUBE_MAP, cube);
      gl.activeTexture(gl.TEXTURE0 + MAT);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, material);
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform3fv(u('uGrass'), materialColours().slice(9, 12));
      gl.uniform2f(u('uOrg'), centre[0], centre[1]);
      gl.uniform1f(u('uGrid'), cells);
      gl.uniform1f(u('uRange'), 0.5 * cells * CELL);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, BLADES * VERTS, cells * cells);
      gl.bindVertexArray(null);
    },
  };
}
