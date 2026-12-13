// The land's mesh: log-polar rings round the eye out to a fixed radius, the angular density halving in bands as the rings widen.
// Nothing is stored per vertex: the vertex shader places each from its index and reads its height from the level stack.

import { FRAME_GLSL, type Frame, frameBlock, R_MAX } from './frame.ts';
import { locations, program } from './gl.ts';
import hat from './hat.glsl';
import haze from './haze.glsl';
import frag from './land.frag.glsl';
import vert from './land.vert.glsl';
import type { Land } from './language.ts';
import { LEVELS, MAT } from './levels.ts';
import { materialColours } from './materials.ts';
import meadow from './meadow.glsl';
import { MIRROR_MARGIN, MIRROR_UNIT } from './mirror.ts';
import { note, problem } from './problems.ts';
import resolved from './resolved.glsl';
import riverGlsl from './river.glsl';
import { createRocks, type Rock } from './rocks.ts';
import { coursesOf } from './route.ts';
import { FAR_FROM, shadeRes } from './shade.ts';
import { createSim, SIM_UNIT, type SimMaker } from './sim.ts';
import { basics, noise, stars } from './sky/shader.ts';
import { SHADOW_UNIT } from './sky/shadow.ts';
import waterFrag from './water.frag.glsl';
import waves from './waves.glsl';
import wind from './wind.glsl';

/** the bands: segments round, and the radius where it hands over to the next. The cell is a fixed share of its distance (2 pi / n) from INNER out; the first band is thin and starts at the eye */
const BANDS = [
  { n: 192, edge: 61 },
  { n: 384, edge: 3000 },
  { n: 192, edge: 15000 },
  { n: 96, edge: 75000 },
  { n: 48, edge: R_MAX },
];
/** the land is drawn this far under the sea's level (the water's surface rises and falls by about this: its bank lies bare where it falls) */
const BELOW = 0.12;
const INNER = 0.25; // metres: the first ring from the eye's own point
const NL = LEVELS.length;
/** the sky's light and cube: the two units after the levels' (16 are guaranteed) */
const RIVER_UNIT = 21; // the river's sections (past the mirror's 20)
const RIVER_LAND_UNIT = 22; // the land before the river's trench (see levels.ts GroundBed.land)
const AMB = NL;
const CUBE = NL + 1;
/** the levels read as sampler2D (one unit each); the far ones share one array (shade.ts), and the material is one more array: units NS and NS + 1 */
const NS = FAR_FROM;
const FAR = NS;
const MATERIAL = NS + 1;

/** a band is cut into SECTORS wedges of columns, each its own run of the index buffer with a box (set at each bake from the baked heights): a wedge wholly outside the view is not drawn */
const SECTORS = 24; // divides every band's n
type Sector = { first: number; count: number; box: Box | null };
/** the wedge's box over the eye's own point: x, z the extent in metres, h the lowest and highest height, drop the most the curve and the skirt lower it */
type Box = { x0: number; x1: number; z0: number; z1: number; lo: number; hi: number; drop: number };
type Band = { n: number; nb: number; il: number; rs: number; q: number; sectors: Sector[] };
const ringR = (b: Band, ri: number) => {
  const fi = Math.min(Math.max(ri - 1, 0), b.nb);
  return Math.min(fi < b.il ? fi : b.rs * b.q ** (fi - b.il), R_MAX);
};
const curveAt = (d: number) => (d * d) / (2 * 6371000);

/** the head of every program that reads the level stack (or, baking, writes it): the `stage` it is for (the vertex bake, the surface's vertex or fragment shader), and the sea variant when `water` */
export const header = ({ stage, water = false }: { stage: 'bake' | 'vertex' | 'fragment'; water?: boolean }) => {
  const bake = stage === 'bake';
  const fragment = stage === 'fragment';
  const f = (a: number[]) => a.map((v) => v.toFixed(1)).join(', ');
  const pick = (name: string, how: string) =>
    `${how} ${name}(int k, ${bake ? 'ivec2 p' : 'vec2 uv, float lod'}) {\n${LEVELS.map((_, k) => `  if (k == ${k}) return ${bake ? `texelFetch(uL[${k}], p, 0).x` : `textureLod(${k < NS ? `uS[${k}], uv` : `uF, vec3(uv, ${k - NS}.0)`}, lod) * vec4(2.0, 2.0, 1.0, 2.0) - vec4(1.0, 1.0, 0.0, 1.0)`};`).join('\n')}\n  return ${how}(0.0);\n}\n`;
  const defs = `${bake ? '#define BAKE\n' : ''}${water ? '#define WATER\n' : ''}#define NL ${NL}
#define MAT_RES ${MAT}.0
const float EXT[NL] = float[NL](${f(LEVELS.map((l) => l.ext))});
const float SRES[NL] = float[NL](${f(LEVELS.map((_, k) => shadeRes(k)))});
const float RES[NL] = float[NL](${f(LEVELS.map((l) => l.res))});
${bake ? 'uniform sampler2D uL[NL];' : `uniform sampler2D uS[${NS}]; uniform highp sampler2DArray uF, uM; // the far levels' shade, the material (R: relief, the fourth root of the slope variance)`}
${bake ? pick('texel', 'float') : fragment ? pick('lv', 'vec4') : ''}`;
  return `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DArray;
${FRAME_GLSL}${defs}`;
};

/** what the land and sea read of the sky's textures */
export type SkyTextures = {
  ambient: WebGLTexture;
  cube: WebGLTexture;
  noise: WebGLTexture;
  stars: WebGLTexture | null;
  starCam: number[];
  moonLight: number[];
  horizon: number[];
};

/** the most points of the courses the water reads for its flow (the shader's array) */
const MAX_COURSE_POINTS = 100;

export function createMesh(
  gl: WebGL2RenderingContext,
  textures: WebGLTexture[],
  shade: WebGLTexture[],
  far: WebGLTexture,
  material: WebGLTexture,
  makeSim: SimMaker = createSim,
  riverBed: () => {
    count: number;
    tex: WebGLTexture;
    land: { tex: WebGLTexture; at: [number, number]; ext: number };
  } | null = () => null,
) {
  const bands: Band[] = [];
  const idx: number[] = [];
  let start = 0;
  BANDS.forEach(({ n, edge }, b) => {
    const q = 1 + (2 * Math.PI) / n;
    const il = b === 0 ? 1 : 0; // the first band's first ring is the eye's own point
    const rs = b === 0 ? INNER : start;
    const nb = il + Math.ceil(Math.log(edge / rs) / Math.log(q));
    const sectors: Sector[] = [];
    const cols = n / SECTORS;
    for (let k = 0; k < SECTORS; k++) {
      const first = idx.length;
      for (let ri = 0; ri < nb + 2; ri++)
        for (let j = k * cols; j < (k + 1) * cols; j++) {
          const a = ri * n + j;
          const c = ri * n + ((j + 1) % n);
          idx.push(a, a + n, c, c, a + n, c + n);
        }
      sectors.push({ first, count: idx.length - first, box: null });
    }
    bands.push({ n, nb, il, rs, q, sectors });
    start = rs * q ** (nb - il);
  });
  const tris = idx.length / 3;
  let drawn = tris; // the triangles of the last land draw
  const prog = program(
    gl,
    header({ stage: 'vertex' }) + hat + vert,
    header({ stage: 'fragment' }) + haze + resolved + wind + meadow + frag,
    'land',
  );
  const wprog = program(
    gl,
    header({ stage: 'vertex', water: true }) + hat + wind + waves + riverGlsl + vert,
    header({ stage: 'fragment', water: true }) + haze + basics + noise + stars + wind + waves + riverGlsl + waterFrag,
    'water',
  );
  const uw = locations(gl, wprog);
  const sim = makeSim(gl, textures, header({ stage: 'bake' }) + hat);
  const rocks = createRocks(gl, textures, header({ stage: 'bake' }) + hat);
  frameBlock(gl).attach(prog, 'land');
  frameBlock(gl).attach(wprog, 'water');
  const baker = program(
    gl,
    header({ stage: 'bake' }) + hat + vert,
    `${header({ stage: 'bake' })}void main() {}`,
    'bake',
    ['bH'],
  );
  const u = locations(gl, prog);
  const ub = locations(gl, baker);
  const verts = bands.map((b) => (b.nb + 3) * b.n);
  const offs = verts.map((_, i) => verts.slice(0, i).reduce((x, y) => x + y, 0) * 4); // bytes
  const store = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, store);
  gl.bufferData(gl.ARRAY_BUFFER, verts.reduce((x, y) => x + y, 0) * 4, gl.STATIC_COPY);
  const tf = gl.createTransformFeedback();
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const ib = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(idx), gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  gl.bindBuffer(gl.ARRAY_BUFFER, null);

  /** every wedge's box from the baked heights (read back once per bake) */
  const boxes = () => {
    const hs = new Float32Array(verts.reduce((x, y) => x + y, 0));
    gl.bindBuffer(gl.ARRAY_BUFFER, store);
    gl.getBufferSubData(gl.ARRAY_BUFFER, 0, hs);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    bands.forEach((b, bi) => {
      const base = (offs[bi] as number) / 4;
      const cols = b.n / SECTORS;
      const r0 = ringR(b, 0);
      const r1 = ringR(b, b.nb + 2);
      b.sectors.forEach((sec, k) => {
        let lo = Infinity;
        let hi = -Infinity;
        for (let ri = 0; ri < b.nb + 3; ri++)
          for (let j = k * cols; j <= (k + 1) * cols; j++) {
            const h = hs[base + ri * b.n + (j % b.n)] as number;
            if (h < lo) lo = h;
            if (h > hi) hi = h;
          }
        const a0 = (2 * Math.PI * k * cols) / b.n;
        const a1 = (2 * Math.PI * (k + 1) * cols) / b.n;
        const angles = [a0, a1];
        for (let m = Math.ceil(a0 / (Math.PI / 2)); m * (Math.PI / 2) < a1; m++) angles.push(m * (Math.PI / 2));
        let x0 = Infinity;
        let x1 = -Infinity;
        let z0 = Infinity;
        let z1 = -Infinity;
        for (const r of [r0, r1])
          for (const a of angles) {
            const x = r * Math.cos(a);
            const z = r * Math.sin(a);
            x0 = Math.min(x0, x);
            x1 = Math.max(x1, x);
            z0 = Math.min(z0, z);
            z1 = Math.max(z1, z);
          }
        sec.box = { x0, x1, z0, z1, lo, hi, drop: curveAt(r1) + 0.012 * r1 + 1 };
      });
    });
  };

  /** per band, the runs of the index buffer (first index, count) whose wedges can reach the view (and, for the sea, that have any land below its level): a wedge's box against the four side planes of the frustum, a little wider than the view (the same for the land and the sea) */
  const visible = (f: Frame, water = false): [number, number][][] => {
    const [ex, ey, ez] = f.eye;
    const sx = f.scale[0] * 0.97;
    const sy = f.scale[1] * 0.97;
    const planes = [
      [f.fwd[0] - sx * f.right[0], f.fwd[1] - sx * f.right[1], f.fwd[2] - sx * f.right[2]],
      [f.fwd[0] + sx * f.right[0], f.fwd[1] + sx * f.right[1], f.fwd[2] + sx * f.right[2]],
      [f.fwd[0] - sy * f.up[0], f.fwd[1] - sy * f.up[1], f.fwd[2] - sy * f.up[2]],
      [f.fwd[0] + sy * f.up[0], f.fwd[1] + sy * f.up[1], f.fwd[2] + sy * f.up[2]],
    ] as [number, number, number][];
    const dx = centre[0] - ex;
    const dz = centre[1] - ez;
    return bands.map((b) => {
      const out: [number, number][] = [];
      let open: [number, number] | null = null;
      for (const sec of b.sectors) {
        const bx = sec.box;
        let seen = true;
        if (water && bx && bx.lo > f.sea + sim.top) seen = false; // the sea is nowhere in a wedge whose lowest vertex is above it (and the simulation's water, which stands up to `top` above the sea)
        if (seen && bx) {
          const x0 = bx.x0 + dx;
          const x1 = bx.x1 + dx;
          const z0 = bx.z0 + dz;
          const z1 = bx.z1 + dz;
          const y0 = Math.min(bx.lo, f.sea) - bx.drop - ey;
          const y1 = Math.max(bx.hi, f.sea + (water ? sim.top : 0)) - ey;
          for (const [nx, ny, nz] of planes) {
            if (Math.max(nx * x0, nx * x1) + Math.max(ny * y0, ny * y1) + Math.max(nz * z0, nz * z1) < 0) {
              seen = false;
              break;
            }
          }
        }
        if (!seen) open = null;
        else if (open && open[0] + open[1] === sec.first) open[1] += sec.count;
        else {
          open = [sec.first, sec.count];
          out.push(open);
        }
      }
      return out;
    });
  };

  const bandUniforms = (at: (n: string) => WebGLUniformLocation | null, b: Band) => {
    gl.uniform1i(at('uN'), b.n);
    gl.uniform1i(at('uNb'), b.nb);
    gl.uniform1f(at('uIL'), b.il);
    gl.uniform1f(at('uRs'), b.rs);
    gl.uniform1f(at('uQ'), b.q);
    gl.uniform1f(at('uFpk'), (2 * Math.PI) / b.n);
  };
  // what never changes after the link is set once: the sampler units, the ring radius and the log depth's constant
  const UNITS = LEVELS.map((_, k) => k);
  gl.useProgram(baker);
  gl.uniform1iv(ub('uL[0]'), UNITS);
  gl.uniform1f(ub('uRmax'), R_MAX);
  gl.useProgram(prog);
  gl.uniform1iv(u('uS[0]'), UNITS.slice(0, NS));
  gl.uniform1i(u('uF'), FAR);
  gl.uniform1i(u('uM'), MATERIAL);
  gl.uniform1i(u('uAmb'), AMB);
  gl.uniform1i(u('uCube'), CUBE);
  gl.uniform1i(u('uShadow'), SHADOW_UNIT);
  gl.uniform1f(u('uRmax'), R_MAX);
  gl.useProgram(wprog);
  gl.uniform1i(uw('uAmb'), AMB);
  gl.uniform1i(uw('uCube'), CUBE);
  gl.uniform1i(uw('uShadow'), SHADOW_UNIT);
  gl.uniform1i(uw('u_noise'), 12);
  gl.uniform1i(uw('uStars'), 13);
  gl.uniform1i(uw('uSim'), SIM_UNIT);
  gl.uniform1i(uw('uRivT'), RIVER_UNIT);
  gl.uniform1i(uw('uRivLand'), RIVER_LAND_UNIT);
  gl.uniform1i(uw('uMirror'), MIRROR_UNIT);
  gl.uniform1f(uw('uRmax'), R_MAX);

  let centre: [number, number] = [0, 0]; // the rings' and the levels' centre: under the eye, or from Above where it looks
  let grassS = 0;
  let visibility = 16; // how far you see into the water, m (uVis)
  let waterS = 1; // the governor's knob for the water (waves.glsl uWater)
  let mirrorTex: WebGLTexture | null = null; // the water's mirror this frame (mirror.ts), or none
  let mirrorTexel = 1; // a texel of it, in screen pixels
  const course = new Float32Array(3 * MAX_COURSE_POINTS); // x, z and 1 where a course begins, for the water
  let courseN = 0;
  let courseFor: { land: Land; found: number } | null = null; // the land (and how many courses were found) `course` was made from
  let courseWarned = false;
  return {
    tris,
    /** the rings' and the levels' centre */
    get centre(): [number, number] {
      return centre;
    },
    /** the triangles the last land draw sent (the wedges in view of the whole mesh's `tris`) */
    get drawn() {
      return drawn;
    },
    /** the vertex store and the index buffer, in bytes */
    bytes: () => verts.reduce((x, y) => x + y, 0) * 4 + idx.length * 4,
    /** once per world, and from Above again where the view looks: every vertex's height from the level stack (centred on `org`) into a buffer */
    bake(org: [number, number]) {
      centre = [org[0], org[1]];
      sim.invalidate();
      gl.bindVertexArray(null); // the store is a feedback target here: no attribute may read it
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); // no level is a render target while the stack is read
      gl.useProgram(baker);
      textures.forEach((t, k) => {
        gl.activeTexture(gl.TEXTURE0 + k);
        gl.bindTexture(gl.TEXTURE_2D, t);
      });
      gl.uniform2f(ub('uOrg'), org[0], org[1]);
      gl.enable(gl.RASTERIZER_DISCARD);
      gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, tf);
      bands.forEach((b, i) => {
        bandUniforms(ub, b);
        gl.bindBufferRange(gl.TRANSFORM_FEEDBACK_BUFFER, 0, store, offs[i] as number, (verts[i] as number) * 4);
        gl.beginTransformFeedback(gl.POINTS);
        gl.drawArrays(gl.POINTS, 0, verts[i] as number);
        gl.endTransformFeedback();
      });
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null);
      gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null);
      gl.disable(gl.RASTERIZER_DISCARD);
      boxes();
    },
    /** draws the baked land and the sea after it into the bound target, as the frame sees them: the caller picks the target and lays rain and veil after */
    /** the grass knob as drawn (0 to 1, 0 when no blades are drawn): the share of blades the land's material need not stand for */
    /** the river's flow in m3/s, and the land whose courses it runs along (made again only when the land or the found courses change) */
    setFlow(v: number, land: Land) {
      if (v <= 0 && !courseFor) {
        sim.setFlow(0, course, courseN);
        return;
      }
      const ways = coursesOf(land);
      if (courseFor?.land === land && courseFor.found === ways.length) {
        sim.setFlow(v, course, courseN);
        return;
      }
      courseFor = { land, found: ways.length };
      let used = 0;
      let dropped = 0;
      for (const way of ways)
        for (const [i, [x, z]] of way.entries()) {
          if (used >= MAX_COURSE_POINTS) dropped++;
          else course.set([x, z, i === 0 ? 1 : 0], 3 * used++);
        }
      courseN = used;
      sim.setFlow(v, course, used);
      if (dropped > 0 && !courseWarned) {
        courseWarned = true;
        problem(
          `the courses of the land hold ${dropped} more points than the water's flow reads (${MAX_COURSE_POINTS}): the river stops short there`,
        );
      }
      if (used === 0)
        note('the flow is set, but the land has no followed path for the water to run along: no water comes in');
    },
    /** the surge (0 to 1) of the flow and the seed its swells come from */
    setSurge(surge: number, seed: number) {
      sim.setSurge(surge, seed);
    },
    /** how far you see into the water, m */
    setVisibility(v: number) {
      visibility = v;
    },
    setWater(s: number) {
      waterS = s;
    },
    setGrass(s: number) {
      grassS = s;
    },
    /** the mirror the water reads this frame: its texture (null: none, the sky alone) and how many screen pixels a texel of it covers */
    setMirror(tex: WebGLTexture | null, texelPx: number) {
      mirrorTex = tex;
      mirrorTexel = texelPx;
    },
    /** false: the sea is not drawn (the perf read times the water as a frame with it minus a frame without) */
    water: true,
    /** the water's surface advanced to the clock `t` (seconds), in the window about `focus` (the water in view); before the frame's target is bound (it draws to its own) */
    simulate(t: number, knob: number, focus: [number, number]) {
      sim.advance(t, centre, knob, focus);
    },
    /** the simulation's window and steps, for the checks */
    sim: () => ({ ok: sim.ok, window: sim.window(), steps: sim.steps, ...sim.stats() }),
    /** draws the baked land into the bound target, as the frame sees it: the caller picks the target and lays the sea, the blades, rain and veil after */
    drawLand(f: Frame, skyTex: SkyTextures, intoMirror = false) {
      gl.disable(gl.BLEND); // the pass sets its own state in full: the sky before it leaves none of ours
      gl.disable(gl.CULL_FACE);
      gl.colorMask(true, true, true, true);
      gl.depthMask(true);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      if (!intoMirror) {
        gl.disable(gl.SCISSOR_TEST);
        gl.clearDepth(1);
        gl.clear(gl.DEPTH_BUFFER_BIT); // the colour is the sky's
      } // (the mirror's target was cleared, and its scissor set, by its own begin)
      gl.useProgram(prog);
      gl.uniform1f(u('uBelow'), intoMirror ? 0 : -BELOW);
      gl.bindVertexArray(vao);
      shade.slice(0, NS).forEach((t, k) => {
        gl.activeTexture(gl.TEXTURE0 + k);
        gl.bindTexture(gl.TEXTURE_2D, t);
      });
      gl.activeTexture(gl.TEXTURE0 + FAR);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, far);
      gl.activeTexture(gl.TEXTURE0 + MATERIAL);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, material);
      gl.uniform2f(u('uOrg'), centre[0], centre[1]);
      gl.uniform3fv(u('uMats[0]'), materialColours());
      gl.uniform1f(u('uGrassS'), grassS);
      gl.activeTexture(gl.TEXTURE0 + AMB);
      gl.bindTexture(gl.TEXTURE_2D, skyTex.ambient);
      gl.activeTexture(gl.TEXTURE0 + CUBE);
      gl.bindTexture(gl.TEXTURE_CUBE_MAP, skyTex.cube);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindBuffer(gl.ARRAY_BUFFER, store);
      gl.enableVertexAttribArray(0);
      const runs = visible(f);
      drawn = 0;
      bands.forEach((b, i) => {
        gl.vertexAttribPointer(0, 1, gl.FLOAT, false, 0, offs[i] as number);
        bandUniforms(u, b);
        for (const [first, count] of runs[i] as [number, number][]) {
          gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, first * 4);
          drawn += count / 3;
        }
      });
      gl.bindBuffer(gl.ARRAY_BUFFER, null);
      gl.bindVertexArray(null);
      if (!intoMirror) {
        rocks.draw(centre, skyTex, AMB);
        shade.slice(0, NS).forEach((t, k) => {
          gl.activeTexture(gl.TEXTURE0 + k);
          gl.bindTexture(gl.TEXTURE_2D, t);
        });
        gl.activeTexture(gl.TEXTURE0);
      }
    },
    /** one rock as a mask (the overlay's outline): into the bound target */
    drawRockMask(index: number, skyTex: SkyTextures) {
      rocks.drawMask(centre, skyTex, AMB, index);
    },
    /** the rocks the land stands (Terrain's x, z; metres): drawn after the land, on its ground */
    setRocks(list: Rock[]) {
      rocks.set(list);
    },
    /** the sea after the land, the same rings flat at its level (no depth offset: at a grazing angle it would push the far water behind the land) */
    drawWater(f: Frame, skyTex: SkyTextures) {
      if (!this.water) return;
      gl.useProgram(wprog);
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, store);
      gl.enableVertexAttribArray(0);
      gl.uniform2f(uw('uOrg'), centre[0], centre[1]);
      gl.uniform1f(uw('uVis'), visibility);
      const runs = visible(f, true);
      gl.activeTexture(gl.TEXTURE0 + AMB);
      gl.bindTexture(gl.TEXTURE_2D, skyTex.ambient);
      gl.activeTexture(gl.TEXTURE0 + CUBE);
      gl.bindTexture(gl.TEXTURE_CUBE_MAP, skyTex.cube);
      gl.activeTexture(gl.TEXTURE12);
      gl.bindTexture(gl.TEXTURE_2D, skyTex.noise);
      gl.activeTexture(gl.TEXTURE13);
      gl.bindTexture(gl.TEXTURE_2D, skyTex.stars);
      gl.uniform4fv(uw('uStarCam'), skyTex.starCam);
      gl.uniform4fv(uw('uMoon'), skyTex.moonLight);
      gl.uniform1f(uw('uWater'), waterS);
      const bed = riverBed(); // the river's trench: its own texture (row 0 x, z, width, depth; row 1 level, radius), so the ribbon and the cut cannot differ
      const rn = bed?.count ?? 0;
      gl.uniform1i(uw('uRivN'), rn);
      if (bed && rn >= 2) {
        gl.activeTexture(gl.TEXTURE0 + RIVER_UNIT);
        gl.bindTexture(gl.TEXTURE_2D, bed.tex);
        gl.activeTexture(gl.TEXTURE0 + RIVER_LAND_UNIT);
        gl.bindTexture(gl.TEXTURE_2D, bed.land.tex);
        gl.uniform4f(uw('uRivLandFrame'), bed.land.at[0], bed.land.at[1], bed.land.ext, 0);
        gl.activeTexture(gl.TEXTURE0);
      }
      gl.uniform4f(uw('uMirrorOn'), mirrorTex ? 1 : 0, MIRROR_MARGIN, mirrorTexel, 0);
      if (mirrorTex) {
        gl.activeTexture(gl.TEXTURE0 + MIRROR_UNIT);
        gl.bindTexture(gl.TEXTURE_2D, mirrorTex);
      }
      const win = sim.window();
      gl.uniform1f(uw('uSimOn'), win ? 1 : 0);
      if (win) {
        gl.activeTexture(gl.TEXTURE0 + SIM_UNIT);
        gl.bindTexture(gl.TEXTURE_2D, sim.texture);
        gl.uniform4fv(uw('uSimWin'), win);
      }
      gl.uniformMatrix3fv(uw('u_toEq'), false, skyTex.horizon); // the sky's turn: the water's stars and band in the celestial frame
      gl.activeTexture(gl.TEXTURE0);
      bands.forEach((b, i) => {
        gl.vertexAttribPointer(0, 1, gl.FLOAT, false, 0, offs[i] as number);
        bandUniforms(uw, b);
        for (const [first, count] of runs[i] as [number, number][])
          gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, first * 4);
      });
      if (rn >= 2) {
        // the river's ribbon (Landfall): its own strip along the course, at each reach's level, meeting the sea at the mouth
        gl.disableVertexAttribArray(0);
        gl.vertexAttrib1f(0, 0);
        gl.uniform1i(uw('uStrip'), 1);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 2 * rn);
        gl.uniform1i(uw('uStrip'), 0);
        gl.enableVertexAttribArray(0);
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, null);
      gl.bindVertexArray(null);
    },
  };
}
