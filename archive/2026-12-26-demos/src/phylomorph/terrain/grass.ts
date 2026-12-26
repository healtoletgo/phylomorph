// Grass blades near the eye, drawn after the land where the land says `material: 'grass'`: a grid of tufts round the eye (snapped to its cells so a blade stays where it grew),
// each placed on the height stack, thinned by the grass's coverage, swayed by the weather's wind. Beyond its range the land itself is green (land.frag.glsl).
// The knob (the governor's, `grass`, 0 to 1) is the field's reach and density; it eases between values.

import { SHADOW_UNIT } from '../../landfall/sky/sky/shadow.ts';
import { FRAME_GLSL, type Frame, frameBlock } from './frame.ts';
import { locations, program } from './gl.ts';
import frag from './grass.frag.glsl';
import vert from './grass.vert.glsl';
import hat from './hat.glsl';
import haze from './haze.glsl';
import landVert from './land.vert.glsl';
import { LEVELS } from './levels.ts';
import { materialColours } from './materials.ts';
import meadow from './meadow.glsl';
import { note } from './problems.ts';
import resolved from './resolved.glsl';
import wind from './wind.glsl';

const NL = LEVELS.length;
/** the stone mask's unit (past the shadow's) and its most texels along a side */
const STONE_UNIT = 18;
const STONE_N = 4096;
type V3 = [number, number, number];
// One field of blades, thinned by density and not by size: a blade's height comes from the meadow's patches and its own number, never from its distance. At distance d the share of the
// blades kept is meadowShare(d) (meadow.glsl: 1 / (1 + d / 3 m), run down to nothing at the reach, 64 m at the knob's top); a blade stays while its random rank is under it, and the survivors
// are widened to keep the coverage (as far as a blade stays thin). The land's material is what the blades not drawn would be (land.frag.glsl, the same function).
// The blades are made in rings only to be instanced cheaply: ring k has cells of 0.16 m x 2^k and as many blades a cell as the share needs at the ring's near end; a ring's blades come in over
// the last fifth of the one before as that one's go out, so the sum of the rings' parts is one share and no ring shows. Each ring's cells snap to the world, so a blade stays where it grew. Only the cells in the view's wedge on the ground are drawn.
const CELL0 = 0.16;
const RINGS: { end: number; segs: number }[] = [
  { end: 3, segs: 3 },
  { end: 6, segs: 2 },
  { end: 12, segs: 1 },
  { end: 24, segs: 1 },
  { end: 48, segs: 1 },
  { end: 64, segs: 1 },
  { end: 128, segs: 1 },
  { end: 256, segs: 1 },
  { end: 512, segs: 1 },
  { end: 1024, segs: 1 },
]; // where each ring's blades have gone out (metres, at the knob's top), and a blade's segments (two triangles each, the tip's one: 2 * segments - 1 a blade): the far ones are drawn as simply, a thin triangle
// where each ring's blades have gone out (metres, at the knob's top)
const MARGIN = 0.2; // radians added to each side of the view's angle on the ground
const D0 = 195; // blades a square metre at the first density, at the knob's top (5 a cell of 0.16 m); near the eye grassDensity (meadow.glsl) makes it 2.2 times that for the thin blades, 2.4 times thinner than the stout ones before
const PX_REF = 0.00104; // meadow.glsl's
const share = (d: number, px: number, detail: number) => {
  const f = d * px * detail;
  return 1 / (1 + Math.max(0, f - 6 * PX_REF) / (5 * PX_REF)); // meadowCount (meadow.glsl)
};
const DMAX = 3.2; // dens's most, grass.vert.glsl's GRASS_DMAX: a blade's rank is over a cell's blades at this density
const dens = (d: number) => 1 + 2.2 * (1 - smooth(2.5, 8, d)); // meadow.glsl's grassDensity
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** the farthest a blade shows (metres): where the longest blade spans BLADE_PX pixels (meadow.glsl's bladeSeen), the pixel the distance times its angle `px` times the governor's `detail`; only the rings the view's wedge needs at the current zoom are drawn, each blade the same blade at every zoom (its cell and number are the world's) */
const BLADE_PX = 6; // meadow.glsl's
const BLADE_LONGEST = 0.81 * 1.4; // metres: grass.vert.glsl's H at its most (its own number 1, the patches' tallest)
const reach = (px: number, detail: number) => BLADE_LONGEST / BLADE_PX / Math.max(1e-6, px * detail);

/** the ground's angles (radians, from north through east, as the yaw) the view sees: [low, high], or null when it sees all round (looking down or up) */
function wedge(f: Frame): [number, number] | null {
  const tx = f.tn * f.aspect;
  const dirs: V3[] = [];
  for (const sx of [-1, 1])
    for (const sy of [-1, 1])
      dirs.push([
        f.fwd[0] + sx * tx * f.right[0] + sy * f.tn * f.up[0],
        f.fwd[1] + sx * tx * f.right[1] + sy * f.tn * f.up[1],
        f.fwd[2] + sx * tx * f.right[2] + sy * f.tn * f.up[2],
      ]);
  // straight down or up inside the view: the wedge is the whole round
  for (const y of [-1, 1]) {
    const z = y * f.fwd[1];
    if (z > 0 && Math.abs(y * f.right[1]) <= tx * z && Math.abs(y * f.up[1]) <= f.tn * z) return null;
  }
  const d0: V3 = [f.fwd[0] - tx * f.right[0] - f.tn * f.up[0], 0, f.fwd[2] - tx * f.right[2] - f.tn * f.up[2]];
  const a0 = Math.atan2(d0[0], -d0[2]);
  let lo = 0;
  let hi = 0;
  for (const d of dirs) {
    let a = Math.atan2(d[0], -d[2]) - a0;
    a -= 2 * Math.PI * Math.round(a / (2 * Math.PI));
    lo = Math.min(lo, a);
    hi = Math.max(hi, a);
  }
  lo -= MARGIN;
  hi += MARGIN;
  return hi - lo > 2.8 ? null : [a0 + lo, a0 + hi];
}

export function createGrass(
  gl: WebGL2RenderingContext,
  textures: WebGLTexture[],
  bakeHeader: string,
  material: WebGLTexture,
) {
  const p = program(
    gl,
    `${bakeHeader}#define NOMAIN\n${hat}${landVert}${wind}${resolved}${meadow}${vert}`,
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
  gl.uniform1i(u('uShadow'), SHADOW_UNIT);
  gl.uniform1i(u('uM'), MAT);
  gl.uniform1i(u('uStones'), STONE_UNIT);
  const stoneTex = gl.createTexture();
  gl.uniform1f(u('uRmax'), 300000);
  const empty = gl.createVertexArray();
  let eased = -1; // the knob as drawn: it moves to the knob over about half a second, so a tier's change is a thinning and a thickening of blades
  let at = 0;
  return {
    /** vertex invocations of the last frame's blades */
    invocations: 0,
    /** the knob as drawn this frame (it eases toward `knob`) at the frame's clock `t` (s: the page's, so a pinned clock pins the ease too); call once a frame, before the land is drawn */
    /** the small rocks the grass keeps off (a width and a half round each, so a stone no bigger than a blade's height still shows): drawn into a mask, so any number of them */
    setStones(list: { x: number; z: number; width: number }[]) {
      const stones = list.filter((r) => r.width < 1);
      let x0 = Infinity;
      let z0 = Infinity;
      let x1 = -Infinity;
      let z1 = -Infinity;
      for (const r of stones) {
        x0 = Math.min(x0, r.x - 1.5 * r.width);
        z0 = Math.min(z0, r.z - 1.5 * r.width);
        x1 = Math.max(x1, r.x + 1.5 * r.width);
        z1 = Math.max(z1, r.z + 1.5 * r.width);
      }
      const none = stones.length === 0;
      const texel = none ? 1 : Math.max(0.1, (x1 - x0) / STONE_N, (z1 - z0) / STONE_N);
      const w = none ? 1 : Math.max(1, Math.ceil((x1 - x0) / texel));
      const h = none ? 1 : Math.max(1, Math.ceil((z1 - z0) / texel));
      if (texel > 0.1)
        note(
          `grass: the stones cover ${Math.round(x1 - x0)} by ${Math.round(z1 - z0)} m: the mask's texel is ${texel.toFixed(2)} m`,
        );
      const mask = new Uint8Array(w * h);
      for (const r of stones) {
        const rad = 1.5 * r.width;
        const ix0 = Math.max(0, Math.floor((r.x - rad - x0) / texel));
        const ix1 = Math.min(w - 1, Math.ceil((r.x + rad - x0) / texel));
        const iz0 = Math.max(0, Math.floor((r.z - rad - z0) / texel));
        const iz1 = Math.min(h - 1, Math.ceil((r.z + rad - z0) / texel));
        for (let iz = iz0; iz <= iz1; iz++)
          for (let ix = ix0; ix <= ix1; ix++)
            if (Math.hypot(x0 + (ix + 0.5) * texel - r.x, z0 + (iz + 0.5) * texel - r.z) < rad) mask[iz * w + ix] = 255;
      }
      gl.activeTexture(gl.TEXTURE0 + STONE_UNIT);
      gl.bindTexture(gl.TEXTURE_2D, stoneTex);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, w, h, 0, gl.RED, gl.UNSIGNED_BYTE, mask);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      gl.activeTexture(gl.TEXTURE0);
      gl.useProgram(p);
      gl.uniform4f(u('uStoneBox'), none ? 1e9 : x0, none ? 1e9 : z0, texel, 0);
    },
    ease(knob: number, t: number) {
      const now = t * 1000;
      eased = eased < 0 ? knob : knob + (eased - knob) * Math.exp(-Math.max(0, now - at) / 250);
      at = now;
      return Math.abs(eased - knob) < 0.002 ? knob : eased;
    },
    /** the blades into the frame that is bound, over the land's depth; `s` (0..1) is the knob as drawn, `centre` the levels' centre */
    draw(centre: [number, number], s: number, detail: number, f: Frame, ambient: WebGLTexture, cube: WebGLTexture) {
      this.invocations = 0;
      if (s <= 0.001) return;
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
      gl.activeTexture(gl.TEXTURE0 + STONE_UNIT);
      gl.bindTexture(gl.TEXTURE_2D, stoneTex);
      gl.activeTexture(gl.TEXTURE0 + MAT);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, material);
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform3fv(u('uGrass'), materialColours().slice(9, 12));
      gl.uniform2f(u('uOrg'), centre[0], centre[1]);
      gl.uniform1f(u('uGrassS'), s);
      gl.uniform1f(u('uGrassDetail'), detail);
      const ex = f.eye[0];
      const ez = f.eye[2];
      const w = wedge(f);
      if (w) {
        const mid = 0.5 * (w[0] + w[1]);
        gl.uniform3f(u('uWedge'), Math.sin(mid), -Math.cos(mid), Math.cos(0.5 * (w[1] - w[0])));
      } else gl.uniform3f(u('uWedge'), 0, 0, -2);
      const R = reach(f.px, detail);
      let before = 0; // the end of the ring before
      for (const [k, ring] of RINGS.entries()) {
        const near = 0.8 * before;
        if (near >= R) break;
        const far = Math.min(ring.end, R);
        const cell = CELL0 * 2 ** k;
        // the blades a cell: the share at the ring's near end, over the cell's area, at the knob
        const nb = Math.max(1, Math.ceil(D0 * dens(near) * share(near, f.px, detail) * cell * cell * s));
        // the block of the ring's cells that holds the wedge out to its far end (the polygon's box)
        let x0 = ex;
        let x1 = ex;
        let z0 = ez;
        let z1 = ez;
        const reachTo = (a: number) => {
          const x = ex + Math.sin(a) * far;
          const z = ez - Math.cos(a) * far;
          x0 = Math.min(x0, x);
          x1 = Math.max(x1, x);
          z0 = Math.min(z0, z);
          z1 = Math.max(z1, z);
        };
        if (w) for (let i = 0; i <= 8; i++) reachTo(w[0] + ((w[1] - w[0]) * i) / 8);
        else {
          x0 = ex - far;
          x1 = ex + far;
          z0 = ez - far;
          z1 = ez + far;
        }
        const i0 = Math.floor(x0 / cell) - 1;
        const j0 = Math.floor(z0 / cell) - 1;
        const wc = Math.floor(x1 / cell) + 1 - i0 + 1;
        const hc = Math.floor(z1 / cell) + 1 - j0 + 1;
        const segs = ring.segs;
        gl.uniform1f(u('uCell'), cell);
        gl.uniform1f(u('uW'), wc);
        gl.uniform1f(u('uSegs'), segs);
        gl.uniform2f(u('uC0'), i0, j0);
        gl.uniform3f(u('uRing'), near, far, D0 * DMAX * cell * cell);
        // in over the last fifth of the ring before (its far end), out over this ring's last fifth
        const last = k === RINGS.length - 1;
        gl.uniform4f(u('uBand'), near, before, last ? 0 : 0.8 * ring.end, last ? 0 : ring.end);
        const verts = (2 * segs - 1) * 3; // a blade's
        gl.drawArraysInstanced(gl.TRIANGLES, 0, nb * verts, wc * hc);
        this.invocations += nb * verts * wc * hc;
        before = ring.end;
      }
      gl.bindVertexArray(null);
    },
  };
}
