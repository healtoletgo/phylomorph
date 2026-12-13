// The water's simulated band (round 5, step 2 of meta/design/water-bands.md): a linear wave equation on tiles, advected by the baked `flow`, only where local sources disturb the water.
// Tiles are 256 x 256 cells of 0.1 m (25.6 m), world-aligned, one for each grid cell a source touches, made once per place (zoom computes nothing) and packed in one atlas pair (ping-pong, RGBA16F: R height, G its rate of change)
// stepped by one draw a step at 120 Hz (stepsDue, simcount.ts). Static per cell (RGBA32F): R stir, G damping (below 0: a wall, a rock or dry ground), BA the flow. A tile map (R32F over the tiles' box) says which slot a world cell is in,
// so there is no cap on the tiles. The band only adds to the surface: water.frag.glsl reads it as `resolved(2 dx, footprint) * grad h`, and what the pixel does not resolve goes to roughness through `dropped`.

import { FULLSCREEN, locations, made, program } from './gl.ts';
import { complete, note } from './problems.ts';
import { stepsDue } from './simcount.ts';

const CELLS = 256;
const DX = 0.1;
const SIDE = CELLS * DX; // a tile's side, m
const COARSE = 65; // the ground, level and flow are read at 0.4 m and spread bilinearly over the cells
const HZ = 120;
const G = 9.8;
const SPEED = 1.0; // the band's wave speed, m/s
const STIR = 3; // the forcing a unit of stir gives the rate of change, m/s^2
const BASE_DAMPING = 1.5; // 1/s: stirred water settles within a second or two of the stirring

export type Disc = { x: number; z: number; r: number };
/** where the near water is stirred (rapids), stilled (calm): discs on Terrain's ground, metres from the eye */
export type WaterSources = {
  rapids: Disc[];
  calm: Disc[];
  /** rocks standing in the river: the waves meet them as walls */
  obstacles: Disc[];
  /** the river's water: the trench's own vertices, their level the ground's */
  river: { x: number; z: number; level: number; half: number; w: number; depth: number }[];
};

/** how far above the sea the water can stand: the river's highest level (a wedge of the mesh whose lowest vertex is above it has no water) */
export const topOf = (s: WaterSources): number => Math.max(0, ...s.river.map((c) => c.level));

type Sample = (points: [number, number][], channel: number) => number[];
export type Sim = {
  /** the tiles' slots, for the shader: null when none */
  uniforms(): { map: WebGLTexture; h: WebGLTexture; box: [number, number, number, number]; tiles: number } | null;
  /** runs the steps due at clock `t` (s) */
  step(t: number): void;
  tiles(): number;
};

/** makes the tiles for `sources` (ground, level and flow read through `sample`) and the machinery that steps them; `null` when nothing disturbs the water */
export function createSim(gl: WebGL2RenderingContext, sources: WaterSources, sample: Sample): Sim | null {
  const discs: Disc[] = [...sources.rapids, ...sources.obstacles];
  if (!discs.length) return null;
  const cells = new Map<string, [number, number]>();
  for (const d of discs)
    for (let i = Math.floor((d.x - d.r) / SIDE); i <= Math.floor((d.x + d.r) / SIDE); i++)
      for (let j = Math.floor((d.z - d.r) / SIDE); j <= Math.floor((d.z + d.r) / SIDE); j++)
        cells.set(`${i},${j}`, [i, j]);
  const list = [...cells.values()];
  const per = Math.ceil(Math.sqrt(list.length));
  const px = per * CELLS;
  const i0 = Math.min(...list.map((c) => c[0]));
  const j0 = Math.min(...list.map((c) => c[1]));
  const bw = Math.max(...list.map((c) => c[0])) - i0 + 1;
  const bh = Math.max(...list.map((c) => c[1])) - j0 + 1;
  const map = new Float32Array(bw * bh).fill(-1);
  const data = new Float32Array(px * px * 4);
  list.forEach(([ci, cj], slot) => {
    map[(cj - j0) * bw + (ci - i0)] = slot;
    const ox = ci * SIDE;
    const oz = cj * SIDE;
    const pts: [number, number][] = [];
    for (let b = 0; b < COARSE; b++)
      for (let a = 0; a < COARSE; a++) pts.push([ox + (a / (COARSE - 1)) * SIDE, oz + (b / (COARSE - 1)) * SIDE]);
    const hgt = sample(pts, 0);
    const lvl = sample(pts, 1);
    const fx = sample(pts, 2);
    const fz = sample(pts, 3);
    const at = (arr: number[], u: number, v: number) => {
      const a = Math.min(COARSE - 1.001, Math.max(0, u * (COARSE - 1)));
      const b = Math.min(COARSE - 1.001, Math.max(0, v * (COARSE - 1)));
      const ia = Math.floor(a);
      const ib = Math.floor(b);
      const fa = a - ia;
      const fb = b - ib;
      const q = (x: number, y: number) => arr[y * COARSE + x] as number;
      return (
        (q(ia, ib) * (1 - fa) + q(ia + 1, ib) * fa) * (1 - fb) +
        (q(ia, ib + 1) * (1 - fa) + q(ia + 1, ib + 1) * fa) * fb
      );
    };
    const tx = (slot % per) * CELLS;
    const tz = Math.floor(slot / per) * CELLS;
    for (let j = 0; j < CELLS; j++)
      for (let i = 0; i < CELLS; i++) {
        const u = (i + 0.5) / CELLS;
        const v = (j + 0.5) / CELLS;
        const x = ox + u * SIDE;
        const z = oz + v * SIDE;
        const vx = at(fx, u, v);
        const vz = at(fz, u, v);
        let stir = 0;
        let damp = BASE_DAMPING;
        let wall = at(hgt, u, v) >= Math.max(0, at(lvl, u, v));
        for (const r of sources.rapids) {
          const d = Math.hypot(x - r.x, z - r.z);
          stir = Math.max(stir, 1 - smooth(0.6 * r.r, r.r, d));
        }
        for (const r of sources.calm) damp += 6 * (1 - smooth(0.5 * r.r, r.r, Math.hypot(x - r.x, z - r.z)));
        for (const r of sources.obstacles) {
          const d = Math.hypot(x - r.x, z - r.z);
          if (d < r.r) wall = true;
          const s = Math.hypot(vx, vz);
          if (s > 0.05) {
            // (a rock in still water has no wake)
            const wd = Math.hypot(x - (r.x + (vx / s) * 1.5 * r.r), z - (r.z + (vz / s) * 1.5 * r.r));
            stir = Math.max(stir, 1 - smooth(0.6 * r.r, 1.2 * r.r, wd));
          }
        }
        const head = (vx * vx + vz * vz) / (2 * G);
        const o = ((tz + j) * px + tx + i) * 4;
        data[o] = stir * (0.3 + 20 * head);
        data[o + 1] = wall ? -1 : damp;
        data[o + 2] = vx;
        data[o + 3] = vz;
      }
  });
  const upload = (
    internal: number,
    format: number,
    type: number,
    w: number,
    h: number,
    array: ArrayBufferView | null,
    filter: number,
  ) => {
    const t = made(gl.createTexture(), 'texture');
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, 1, internal, w, h);
    if (array) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, format, type, array);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };
  const mapTex = upload(gl.R32F, gl.RED, gl.FLOAT, bw, bh, map, gl.NEAREST);
  const dataTex = upload(gl.RGBA32F, gl.RGBA, gl.FLOAT, px, px, data, gl.NEAREST);
  const states = [0, 1].map(() => {
    const t = upload(gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, px, px, null, gl.LINEAR);
    const fb = made(gl.createFramebuffer(), 'framebuffer');
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    complete(gl, 'water sim (a state)');
    return { t, fb };
  });
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  const prog = program(
    gl,
    FULLSCREEN,
    `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D uData, uState; uniform float uFrame; out vec4 o;
const int N = ${CELLS}; const float DX = ${DX.toFixed(2)}, DT = ${(1 / HZ).toFixed(6)}, C2 = ${(SPEED * SPEED).toFixed(2)};
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() {
  ivec2 px = ivec2(gl_FragCoord.xy), tile = px / N, loc = px - tile * N, base = tile * N;
  vec2 atlas = vec2(textureSize(uData, 0));
  vec4 d = texelFetch(uData, px, 0);
  if (d.y < 0.0) { o = vec4(0.0); return; } // a wall: a rock or dry ground
  vec2 src = clamp(vec2(loc) + 0.5 - d.zw * DT / DX, vec2(0.5), vec2(float(N) - 0.5)); // the flow carries the band (semi-Lagrangian)
  vec4 s = texture(uState, (vec2(base) + src) / atlas);
  vec4 c = texelFetch(uState, px, 0);
  float lap = -4.0 * c.x;
  ivec2 nb[4] = ivec2[4](ivec2(1, 0), ivec2(-1, 0), ivec2(0, 1), ivec2(0, -1));
  for (int k = 0; k < 4; k++) {
    ivec2 l = clamp(loc + nb[k], ivec2(0), ivec2(N - 1));
    float w = texelFetch(uData, base + l, 0).y;
    lap += w < 0.0 ? c.x : texelFetch(uState, base + l, 0).x; // a wall reflects
  }
  vec2 e = min(vec2(loc), vec2(N - 1 - loc)); float edge = min(e.x, e.y); // the tile's edge absorbs
  float damp = d.y + 40.0 * (1.0 - smoothstep(0.0, 24.0, edge));
  float rate = s.y + (C2 * lap / (DX * DX) - damp * s.y + ${STIR.toFixed(2)} * d.x * (hash(vec2(px) + uFrame * 7.31) - 0.5) * 60.0) * DT;
  o = vec4(s.x + rate * DT, rate, 0.0, 0.0);
}`,
    'water sim',
  );
  const loc = locations(gl, prog);
  let cur = 0;
  let done: number | null = null;
  let frame = 0;
  const mark = [0, 0, 0, 0];
  mark[0] = i0 * SIDE;
  mark[1] = j0 * SIDE;
  mark[2] = bw;
  mark[3] = bh;
  return {
    tiles: () => list.length,
    uniforms: () => ({
      map: mapTex,
      h: (states[cur] as { t: WebGLTexture }).t,
      box: [mark[0] as number, mark[1] as number, bw, bh],
      tiles: per,
    }),
    step(t: number) {
      const due = stepsDue(t, HZ, done);
      done = due.done;
      if (due.dropped > 0) note(`water sim: ${due.dropped} steps behind were not run`);
      if (!due.run) return;
      const keep = {
        fb: gl.getParameter(gl.FRAMEBUFFER_BINDING),
        vp: gl.getParameter(gl.VIEWPORT) as Int32Array,
        en: [gl.DEPTH_TEST, gl.BLEND, gl.CULL_FACE, gl.SCISSOR_TEST].map((c) => gl.isEnabled(c)),
        prog: gl.getParameter(gl.CURRENT_PROGRAM),
        vao: gl.getParameter(gl.VERTEX_ARRAY_BINDING),
      };
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.disable(gl.CULL_FACE);
      gl.disable(gl.SCISSOR_TEST);
      gl.bindVertexArray(null);
      gl.useProgram(prog);
      gl.viewport(0, 0, px, px);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, dataTex);
      gl.uniform1i(loc('uData'), 0);
      gl.uniform1i(loc('uState'), 1);
      for (let k = 0; k < due.run; k++) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, (states[1 - cur] as { fb: WebGLFramebuffer }).fb);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, (states[cur] as { t: WebGLTexture }).t);
        gl.uniform1f(loc('uFrame'), frame++ % 1000);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        cur = 1 - cur;
      }
      gl.activeTexture(gl.TEXTURE0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, keep.fb);
      gl.viewport(keep.vp[0] as number, keep.vp[1] as number, keep.vp[2] as number, keep.vp[3] as number);
      for (const [i, c] of [gl.DEPTH_TEST, gl.BLEND, gl.CULL_FACE, gl.SCISSOR_TEST].entries()) {
        if (keep.en[i]) gl.enable(c);
        else gl.disable(c);
      }
      gl.useProgram(keep.prog);
      gl.bindVertexArray(keep.vao);
    },
  };
}

function smooth(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
