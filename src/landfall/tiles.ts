import { gpuFree, gpuHold, texBytes } from './gpumem.ts';
// The water's simulated band (round 7, step 2 of meta/design/water-bands.md),
// ported from Terrain's sim.ts and rewritten: a linear wave equation on a height and its rate, carried by the baked
// current (semi-Lagrangian), on fixed tiles of 256 x 256 cells of 0.1 m (25.6 m).
// A tile is opened round each source not yet covered: the rapids (water running fast)
// and the water just behind a rock that
// stands in the river, found from the stores' own numbers (the current, the water's level against the ground),
// never by a form's name. All the tiles live in one atlas pair (ping-pong, RGBA16F: R height,
// G its rate); a table, a texel a tile, says where each stands, so there is no cap on them (the atlas is as big as the
// tiles need, and the GPU's texture size is the only bound, which is checked).
// Static per cell: stir (the forcing), damping (below 0: a wall, a rock or dry ground), the current.
// Tile edges absorb. The band only adds to the surface: water.ts reads it through resolved(2 dx, footprint).
// Made once per place (the eye, the world); zoom computes nothing.

import { checkError, checkFramebuffer, type Prog, program } from './gl.ts';
import { DU, NT, NU, R0 } from './grid.ts';
import { HASH } from './hash.ts';
import { info, note } from './log.ts';

export const CELLS = 256;
export const DX = 0.1;
export const SIDE = CELLS * DX; // a tile's side, m
// one step a frame, as long as the frame (2026-12-14: a fixed 1/60 s step held a 30 fps phone at half speed);
// a frame longer than
// MAX_DT is stepped MAX_DT, so the simulation's clock slows and never queues work. MAX_DT keeps the step stable:
// the wave's Courant
// number SPEED * MAX_DT / DX is 0.33 (under 1/sqrt 2), and the current's advection is semi-Lagrangian
const MAX_DT = 1 / 30;
const G = 9.8;
const SPEED = 1.0; // the band's wave speed, m/s
const FORCE = 0.1; // the forcing a unit of stir gives the rate of change, m/s^2
const DAMPING = 1.5; // 1/s: stirred water settles within a second or two of the stirring
const RAPIDS = 0.8; // m/s: water running faster than this over a bed is stirred
// water this fast for its depth (v / sqrt(g d)) over a bed is rapids:
// the scene writes no rapids form, so the stores' own numbers say where they run
const FROUDE = 0.6;
const CLUSTER = 3; // m: rapids are found in clusters this wide
const MARGIN = 8; // m: a source within this of a tile's centre is covered by it

export interface Readback {
  /** the water store (R the level, GB the current), a node a texel, NU + 1 by NT, RGBA floats */
  water: Float32Array;
  /** the ground store (R the height), the same */
  ground: Float32Array;
}
export interface TileRock {
  x: number;
  z: number;
  width: number;
}
export interface Tiles {
  /**
   * a texel a tile: x, z of its corner (m), its slot in the atlas (columns, rows); a slot below 0:
   * none (the table is never empty)
   */
  table: WebGLTexture;
  /** the atlas's height and rate */
  h(): WebGLTexture;
  count: number;
  /** advance by a frame of dt seconds; only tiles for which visible(x, z, radius) is true are stepped */
  step(dt: number, visible: (x: number, z: number, r: number) => boolean): void;
  dispose(): void;
}

const VS = `#version 300 es
void main() { vec2 v = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(v * 2.0 - 1.0, 0.0, 1.0); }`;
const FS = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
${HASH}uniform sampler2D uData, uState; uniform float uFrame, uDt; uniform uint uWorld; out vec4 o;
const int N = ${CELLS}; const float DX = ${DX.toFixed(2)}, C2 = ${(SPEED * SPEED).toFixed(2)};
void main() {
  ivec2 px = ivec2(gl_FragCoord.xy), tile = px / N, loc = px - tile * N, base = tile * N;
  vec2 atlas = vec2(textureSize(uData, 0));
  vec4 d = texelFetch(uData, px, 0);
  if (d.y < 0.0) { o = vec4(0.0); return; } // a wall: a rock or dry ground
  // the current carries the band (semi-Lagrangian)
  vec2 src = clamp(vec2(loc) + 0.5 - d.zw * uDt / DX, vec2(0.5), vec2(float(N) - 0.5));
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
  // stirring, a few cells wide, new at every step
  uint kickSalt = hash3(streamSalt(uWorld, S_TILE_KICK), uint(uFrame), 0u);   // a new stir each frame
  float kick = (vnoise(vec2(loc) * 0.25 + vec2(tile) * 17.0, kickSalt) - 0.5) * 2.0;
  // damping implicit: stable at any step (the edge sponge reaches 41/s)
  float rate = (s.y + (C2 * lap / (DX * DX) + ${FORCE.toFixed(3)} * d.x * kick) * uDt) / (1.0 + damp * uDt);
  o = vec4(s.x + rate * uDt, rate, 0.0, 0.0);
}`;

const made = <T>(o: T | null, what: string): T => {
  if (!o) throw new Error(`could not create a ${what} (context lost?)`);
  return o;
};
const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** the stores' numbers at a place: bilinear over the nodes of the eye's grid (angle wrapped); null past the grid */
function reader(eye: [number, number]) {
  const stride = NU + 1;
  const at = (a: Float32Array, i: number, j: number, ch: number): number =>
    a[(((j % NT) + NT) % NT) * stride * 4 + Math.min(i, NU) * 4 + ch] as number;
  return (x: number, z: number, ch: number, from: Float32Array): number | null => {
    const dx = x - eye[0];
    const dz = z - eye[1];
    const u = Math.log(1 + Math.hypot(dx, dz) / R0);
    if (u >= NU * DU) return null;
    let th = Math.atan2(dz, dx);
    if (th < 0) th += 2 * Math.PI;
    const fx = u / DU;
    const fy = th / DU;
    const i = Math.floor(fx);
    const j = Math.floor(fy);
    const tx = fx - i;
    const ty = fy - j;
    return (
      (at(from, i, j, ch) * (1 - tx) + at(from, i + 1, j, ch) * tx) * (1 - ty) +
      (at(from, i, j + 1, ch) * (1 - tx) + at(from, i + 1, j + 1, ch) * tx) * ty
    );
  };
}

type Source = { x: number; z: number };

/**
 * The sources: rapids (wet texels whose current runs over RAPIDS and whose Froude number is over FROUDE,
 * one for each cluster) and the water just behind each rock standing in the river.
 */
export function findSources(
  eye: [number, number],
  rb: Readback,
  sea: number,
  rocks: TileRock[],
): { rapids: Source[]; wakes: (TileRock & { vx: number; vz: number })[] } {
  const stride = NU + 1;
  const seen = new Map<string, Source>();
  for (let j = 0; j < NT; j++)
    for (let i = 1; i <= NU; i++) {
      const o = j * stride * 4 + i * 4;
      const v = Math.hypot(rb.water[o + 1] as number, rb.water[o + 2] as number);
      const d = Math.max(rb.water[o] as number, sea) - (rb.ground[o] as number);
      if (v < RAPIDS || d <= 0 || v / Math.sqrt(G * d) < FROUDE) continue;
      const r = R0 * (Math.exp(i * DU) - 1);
      const x = eye[0] + r * Math.cos(j * DU);
      const z = eye[1] + r * Math.sin(j * DU);
      const key = `${Math.round(x / CLUSTER)},${Math.round(z / CLUSTER)}`;
      if (!seen.has(key)) seen.set(key, { x, z });
    }
  const read = reader(eye);
  const wakes: (TileRock & { vx: number; vz: number })[] = [];
  for (const r of rocks) {
    const lvl = read(r.x, r.z, 0, rb.water);
    const h = read(r.x, r.z, 0, rb.ground);
    const vx = read(r.x, r.z, 1, rb.water);
    const vz = read(r.x, r.z, 2, rb.water);
    // a rock stands in the river where the water's level is over the ground at its foot (the sea's own level is not a
    // river's)
    if (lvl === null || h === null || vx === null || vz === null || lvl <= h) continue;
    wakes.push({ ...r, vx, vz });
  }
  return { rapids: [...seen.values()], wakes };
}

/** Opens a tile on each source not yet covered; returns the tiles' corners (m), snapped to a metre. */
export function openTiles(sources: Source[]): [number, number][] {
  const corners: [number, number][] = [];
  const centres: Source[] = [];
  for (const s of sources) {
    if (centres.some((q) => Math.abs(q.x - s.x) <= MARGIN && Math.abs(q.z - s.z) <= MARGIN)) continue;
    const c = { x: Math.round(s.x), z: Math.round(s.z) };
    centres.push(c);
    corners.push([c.x - SIDE / 2, c.z - SIDE / 2]);
  }
  return corners;
}

/**
 * The nodes of the eye's grid a tile's cells read (a rectangle of the grid,
 * whole rings when the tile holds the eye or crosses the axis it measures angles from),
 * hashed with the numbers a tile reads from them
 */
function nodesHash(ox: number, oz: number, eye: [number, number], rb: Readback): string {
  const x0 = ox - eye[0];
  const z0 = oz - eye[1];
  const xs = [x0, x0 + SIDE];
  const zs = [z0, z0 + SIDE];
  const holdsEye = x0 <= 0 && x0 + SIDE >= 0 && z0 <= 0 && z0 + SIDE >= 0;
  const near = Math.hypot(Math.max(x0, 0, -(x0 + SIDE)), Math.max(z0, 0, -(z0 + SIDE)));
  const far = Math.max(...xs.flatMap((x) => zs.map((z) => Math.hypot(x, z))));
  const i0 = holdsEye ? 0 : Math.max(0, Math.floor(Math.log(1 + near / R0) / DU) - 1);
  const i1 = Math.min(NU, Math.floor(Math.log(1 + far / R0) / DU) + 2);
  const angles = xs.flatMap((x) =>
    zs.map((z) => {
      const th = Math.atan2(z, x);
      return th < 0 ? th + 2 * Math.PI : th;
    }),
  );
  const spread = Math.max(...angles) - Math.min(...angles);
  const whole = holdsEye || spread > Math.PI;
  const j0 = whole ? 0 : Math.floor(Math.min(...angles) / DU) - 1;
  const j1 = whole ? NT - 1 : Math.floor(Math.max(...angles) / DU) + 2;
  const stride = NU + 1;
  const bits = new Uint32Array(1);
  const f = new Float32Array(bits.buffer);
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let j = j0; j <= j1; j++) {
    const row = (((j % NT) + NT) % NT) * stride * 4;
    for (let i = i0; i <= i1; i++)
      for (const [a, ch] of [
        [rb.water, 0],
        [rb.water, 1],
        [rb.water, 2],
        [rb.ground, 0],
      ] as const) {
        f[0] = a[row + i * 4 + ch] as number;
        h1 = Math.imul(h1 ^ (bits[0] as number), 0x01000193);
        h2 = Math.imul(h2 + (bits[0] as number), 0x85ebca6b) ^ (h2 >>> 13);
      }
  }
  return `${(h1 >>> 0).toString(36)}${(h2 >>> 0).toString(36)}`;
}

/**
 * The cells found for a tile, by what they were found from: the nodes under the tile, the sea, the rocks near it.
 * A drag that leaves a tile's surroundings as they were finds its cells again (a tile's cells cost a few ms to find,
 * a hundred tiles' worth in a world); the cells are returned, never changed.
 */
const tileMemo = new Map<string, Float32Array>();
const TILE_MEMO_MAX = 48; // blocks of 1 MB
function tileCells(
  ox: number,
  oz: number,
  eye: [number, number],
  rb: Readback,
  sea: number,
  rocks: TileRock[],
  wakes: (TileRock & { vx: number; vz: number })[],
  read: ReturnType<typeof reader>,
): Float32Array {
  const near = wakes.filter(
    (r) => Math.abs(r.x - (ox + SIDE / 2)) < SIDE / 2 + r.width && Math.abs(r.z - (oz + SIDE / 2)) < SIDE / 2 + r.width,
  );
  const wallRocks = rocks.filter(
    (r) => Math.abs(r.x - (ox + SIDE / 2)) < SIDE / 2 + r.width && Math.abs(r.z - (oz + SIDE / 2)) < SIDE / 2 + r.width,
  );
  const key = `${ox},${oz}|${eye.join(',')}|${sea}|${nodesHash(
    ox,
    oz,
    eye,
    rb,
  )}|${near.map((r) => `${r.x},${r.z},${r.width},${r.vx},${r.vz}`).join(';')}|${wallRocks
    .map((r) => `${r.x},${r.z},${r.width}`)
    .join(';')}`;
  const had = tileMemo.get(key);
  if (had) {
    tileMemo.delete(key);
    tileMemo.set(key, had);
    return had;
  }
  const data = new Float32Array(CELLS * CELLS * 4);
  for (let j = 0; j < CELLS; j++)
    for (let i = 0; i < CELLS; i++) {
      const x = ox + (i + 0.5) * DX;
      const z = oz + (j + 0.5) * DX;
      const lvl = read(x, z, 0, rb.water);
      const h = read(x, z, 0, rb.ground);
      const vx = read(x, z, 1, rb.water);
      const vz = read(x, z, 2, rb.water);
      // off the eye grid nothing is read: that is a wall, said here (a failed read is NaN, which throws below)
      const off = lvl === null || h === null || vx === null || vz === null;
      if (!off && ![lvl, h, vx, vz].every(Number.isFinite))
        throw new Error(
          `the water's tile at ${x.toFixed(1)}, ${z.toFixed(1)}: the stores read ${lvl}, ${h}, ${vx}, ${vz} there`,
        );
      let wall = off || h >= Math.max(sea, lvl);
      let stir = 0;
      const speed = Math.hypot(vx ?? 0, vz ?? 0); // a wall has no flow
      if (speed >= RAPIDS) stir = 1;
      for (const r of wallRocks) if (Math.hypot(x - r.x, z - r.z) < r.width / 2) wall = true;
      for (const r of near) {
        const s = Math.hypot(r.vx, r.vz);
        if (s <= 0.05) continue; // a rock in still water has no wake
        const rad = r.width / 2;
        const d = Math.hypot(x - (r.x + (r.vx / s) * 1.5 * rad), z - (r.z + (r.vz / s) * 1.5 * rad));
        stir = Math.max(stir, 1 - smooth(0.6 * rad, 1.2 * rad + 0.3, d));
      }
      const head = ((vx ?? 0) ** 2 + (vz ?? 0) ** 2) / (2 * G);
      const o = (j * CELLS + i) * 4;
      data[o] = stir * (0.3 + 20 * head);
      data[o + 1] = wall ? -1 : DAMPING;
      data[o + 2] = vx ?? 0; // a wall has no flow
      data[o + 3] = vz ?? 0;
    }
  tileMemo.set(key, data);
  while (tileMemo.size > TILE_MEMO_MAX) {
    const oldest = tileMemo.keys().next();
    if (oldest.done) break;
    tileMemo.delete(oldest.value);
  }
  return data;
}

/**
 * Makes the tiles for a place: reads what the stores say (once), opens the tiles, fills their static cells,
 * and returns the machinery that steps them.
 */
export function createTiles(
  gl: WebGL2RenderingContext,
  eye: [number, number],
  rb: Readback,
  sea: number,
  rocks: TileRock[],
  world: number,
): Tiles {
  const t0 = performance.now();
  const { rapids, wakes } = findSources(eye, rb, sea, rocks);
  const corners = openTiles([...rapids, ...wakes.map((r) => ({ x: r.x, z: r.z }))]);
  const n = corners.length;
  const per = Math.max(1, Math.ceil(Math.sqrt(n)));
  const px = per * CELLS;
  const max = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
  if (px > max)
    throw new Error(
      `the water's tiles: ${n} tiles need an atlas ${px} texels wide, and this GPU's textures stop at ${max}`,
    );
  const read = reader(eye);
  const data = new Float32Array(px * px * 4);
  const table = new Float32Array(Math.max(1, n) * 4).fill(-1);
  corners.forEach(([ox, oz], slot) => {
    const sx = slot % per;
    const sz = Math.floor(slot / per);
    table.set([ox, oz, sx, sz], slot * 4);
    const cells = tileCells(ox, oz, eye, rb, sea, rocks, wakes, read);
    for (let j = 0; j < CELLS; j++)
      data.set(cells.subarray(j * CELLS * 4, (j + 1) * CELLS * 4), ((sz * CELLS + j) * px + sx * CELLS) * 4);
  });
  const tex = (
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
    gpuHold('water tiles', t, texBytes(internal === gl.RGBA32F ? 'RGBA32F' : 'RGBA16F', w, h));
    if (array) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, format, type, array);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };
  const tableTex = tex(gl.RGBA32F, gl.RGBA, gl.FLOAT, Math.max(1, n), 1, table, gl.NEAREST);
  const side = n ? px : 1;
  const dataTex = tex(gl.RGBA32F, gl.RGBA, gl.FLOAT, side, side, n ? data : null, gl.NEAREST);
  const states = [0, 1].map(() => {
    const t = tex(gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, side, side, null, gl.LINEAR);
    const fb = made(gl.createFramebuffer(), 'framebuffer');
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    checkFramebuffer(gl, 'the water tiles (a state)');
    return { t, fb };
  });
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  checkError(gl, 'making the water tiles');
  info(
    `water tiles: ${n} (${rapids.length} rapids clusters, ${wakes.length} rocks in the river), atlas ${side}², made ` +
      `in ${(performance.now() - t0).toFixed(0)} ms`,
  );
  let prog: Prog | undefined;
  let cur = 0;
  let slow: { at: number; count: number; last?: number; said: boolean } | null = null;
  let frame = 0;
  return {
    table: tableTex,
    h: () => (states[cur] as { t: WebGLTexture }).t,
    count: n,
    dispose() {
      gpuFree(tableTex);
      gpuFree(dataTex);
      for (const s of states) gpuFree(s.t);
      gl.deleteTexture(tableTex);
      gl.deleteTexture(dataTex);
      for (const s of states) {
        gl.deleteTexture(s.t);
        gl.deleteFramebuffer(s.fb);
      }
      if (prog) gl.deleteProgram(prog.program);
    },
    step(dt: number, visible: (x: number, z: number, r: number) => boolean) {
      if (!n) return;
      // the clock: one step of the frame's real time, at most MAX_DT;
      // while frames run longer the simulation runs slower than real
      // time. Said when slow frames have lasted half a second (one hitch is not news),
      // and again when it has kept up for 2 s
      const now = performance.now();
      if (dt > MAX_DT) {
        slow = slow ?? { at: now, count: 0, said: false };
        slow.count++;
        slow.last = now;
        if (!slow.said && slow.count >= 3 && now - slow.at > 500) {
          slow.said = true;
          note('water tiles: frames are slower than 30 fps, so the water runs slower than real time');
        }
      } else if (slow && now - (slow.last ?? slow.at) > 2000) {
        if (slow.said)
          note(
            `water tiles: back to real time (${slow.count} slow frames, over ` +
              `${(((slow.last ?? slow.at) - slow.at) / 1000).toFixed(1)} s)`,
          );
        slow = null;
      }
      const run = dt > 0 ? 1 : 0;
      const shown = corners
        .map(([ox, oz], slot) => ({ ox, oz, slot }))
        .filter((c) => visible(c.ox + SIDE / 2, c.oz + SIDE / 2, SIDE * 0.75));
      if (!run || !shown.length) return;
      prog = prog ?? program(gl, 'water tiles', VS, FS);
      const keep = {
        fb: gl.getParameter(gl.FRAMEBUFFER_BINDING) as WebGLFramebuffer | null,
        vp: gl.getParameter(gl.VIEWPORT) as Int32Array,
        en: [gl.DEPTH_TEST, gl.BLEND, gl.CULL_FACE, gl.SCISSOR_TEST].map((c) => gl.isEnabled(c)),
        sc: gl.getParameter(gl.SCISSOR_BOX) as Int32Array,
        prog: gl.getParameter(gl.CURRENT_PROGRAM) as WebGLProgram | null,
        vao: gl.getParameter(gl.VERTEX_ARRAY_BINDING) as WebGLVertexArrayObject | null,
      };
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.disable(gl.CULL_FACE);
      gl.enable(gl.SCISSOR_TEST);
      gl.bindVertexArray(null);
      gl.useProgram(prog.program);
      gl.viewport(0, 0, px, px);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, dataTex);
      gl.uniform1ui(gl.getUniformLocation(prog.program, 'uWorld'), world);
      gl.uniform1i(gl.getUniformLocation(prog.program, 'uData'), 0);
      gl.uniform1i(gl.getUniformLocation(prog.program, 'uState'), 1);
      const uFrame = gl.getUniformLocation(prog.program, 'uFrame');
      gl.uniform1f(gl.getUniformLocation(prog.program, 'uDt'), Math.min(dt, MAX_DT));
      for (let k = 0; k < run; k++) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, (states[1 - cur] as { fb: WebGLFramebuffer }).fb);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, (states[cur] as { t: WebGLTexture }).t);
        gl.uniform1f(uFrame, frame++ % 1000);
        for (const c of shown) {
          const sx = c.slot % per;
          const sz = Math.floor(c.slot / per);
          gl.scissor(sx * CELLS, sz * CELLS, CELLS, CELLS);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
        }
        cur = 1 - cur;
      }
      gl.activeTexture(gl.TEXTURE0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, keep.fb);
      gl.viewport(keep.vp[0] as number, keep.vp[1] as number, keep.vp[2] as number, keep.vp[3] as number);
      for (const [i, c] of [gl.DEPTH_TEST, gl.BLEND, gl.CULL_FACE, gl.SCISSOR_TEST].entries()) {
        if (keep.en[i]) gl.enable(c);
        else gl.disable(c);
      }
      gl.scissor(keep.sc[0] as number, keep.sc[1] as number, keep.sc[2] as number, keep.sc[3] as number);
      gl.useProgram(keep.prog);
      gl.bindVertexArray(keep.vao);
      checkError(gl, 'stepping the water tiles');
    },
  };
}
