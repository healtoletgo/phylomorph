// Vendored from Terrain's sky/turrets.ts (Terrain's sky, ported unchanged so Landfall owns its sky; since 2026-12-15 the only copy: Terrain's pages import it).
// the thunderhead: its turrets and profile, worked out on the CPU into the table the shader reads.
// From takustaqu/atmosphere (MIT, see LICENSE): the model verbatim, only moved into a module. Left untyped on purpose (it is the library's own arithmetic).
// @ts-nocheck
import { hash12, noiseLattice } from './noise.ts';

export var TURRET_SLOTS = 512;
export var PROFILE_SAMPLES = 1024;
export var PROFILE_ROW = 4;
export var TURRET_ROWS = PROFILE_ROW + 2 * (PROFILE_SAMPLES / TURRET_SLOTS);
export var TOWER_TURRETS = 40;
export var SKIRT_TURRETS = 72;
export var CB_LAG = 0.25;
export function cbScale(d) {
  return Math.exp(0.8515 * (Math.exp(2.585 * (d - 0.65)) - 1));
}
export function cbClock(evo) {
  return evo * 0.12;
}
export var lattice = null;
export function vnoise(x, y) {
  let l = lattice;
  if (!l) {
    const b2 = noiseLattice();
    l = lattice = new Float64Array(b2.length);
    for (let i = 0; i < b2.length; i++) l[i] = b2[i] / 255;
  }
  const ix = Math.floor(x), iy = Math.floor(y);
  let fx = x - ix, fy = y - iy;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const x0 = ix & 255, x1 = ix + 1 & 255;
  const y0 = (iy & 255) << 8, y1 = (iy + 1 & 255) << 8;
  const a = l[y0 + x0], b = l[y0 + x1];
  const c = l[y1 + x0], d = l[y1 + x1];
  const lo = a + (b - a) * fx, hi = c + (d - c) * fx;
  return lo + (hi - lo) * fy;
}
export function fbm4(x, y) {
  let s = 0, w = 0.5;
  for (let o = 0; o < 4; o++) {
    s += w * vnoise(x, y);
    x = x * 2.03 + 17.3;
    y = y * 2.03 + 9.1;
    w *= 0.5;
  }
  return s;
}
export function rowCenter(id, n, seed) {
  const nI = Math.floor(n), nf = n - nI;
  const jit = (hash12(id, seed) - 0.5) * 0.4;
  return id > nI - 0.5 ? nI + nf * (0.5 + jit) : id + 0.5 + jit;
}
export var smoothstep2 = (a, b, x) => {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
};
export function cbReach(rise) {
  return (Math.sqrt(1 + 2.4 * Math.max(rise - 1, 0)) - 1) / 1.2;
}
export function cbShape(y, ceil) {
  const hs = ceil * 1.1;
  const x = y * 0.7;
  const u = 1 - Math.min(x / hs, 1);
  return hs * (1 - u * u) + 0.25 * Math.max(x - hs, 0);
}
export function stormAmount(cumulonimbus, rain, snow, wind) {
  const gloom = Math.min(Math.max(Math.max(rain, Math.max(snow * 0.5, wind * 0.7)), 0), 1);
  return Math.max(cumulonimbus, 0.3) * (1 - gloom * 0.6);
}
export function put(out, o, v) {
  const q = Math.round(Math.min(Math.max(v, 0), 1) * 65025);
  const hi = Math.floor(q / 255);
  out[o] = hi;
  out[o + 1] = q - hi * 255;
}
export var lastLayout = null;
export function turretLayout(sc) {
  if (lastLayout?.scale === sc) return lastLayout.rows;
  const rows = [[TOWER_TURRETS, 0], [SKIRT_TURRETS, 17]].map(([n0, seed]) => {
    const n = n0 * sc, nI = Math.floor(n), nf = n - nI;
    const s2 = Math.fround(seed + 3.1), s3 = Math.fround(seed + 7.7), s5 = Math.fround(seed + 5.3);
    const cells = [];
    const count = Math.min(Math.ceil(n) + 1, TURRET_SLOTS);
    for (let id = 0; id < count; id++) {
      const ak = rowCenter(id, n, seed) * 2 * Math.PI / n;
      const h2 = hash12(id, s2), h3 = hash12(id, s3), h5 = hash12(id, s5);
      const part = id > nI - 0.5, jit = (hash12(id, seed) - 0.5) * 0.4;
      cells.push({
        x: Math.sin(ak) * 0.85 * sc,
        y: Math.cos(ak) * 0.85 * sc,
        center: part ? nf * (0.5 + jit) : 0.5 + jit,
        weight: part ? smoothstep2(0, 0.6, nf) : 1,
        rate: 0.7 + 0.6 * h2,
        phase: h3 * 6.2831853,
        breadth: Math.round(h2 * 255),
        depth: Math.round(h5 * 255)
      });
    }
    return cells;
  });
  lastLayout = { scale: sc, rows };
  return rows;
}
export function turretTable(distance, evo, amount2 = 0.3, out = new Uint8Array(TURRET_SLOTS * TURRET_ROWS * 4)) {
  const sc = cbScale(distance);
  const clock = cbClock(evo);
  const ox = 17.3, oy = 9.1;
  const gain = 1.05 + 1.35 * amount2, ceil = 0.44 + 0.11 * amount2;
  const skGain = 0.2 * (0.6 + 0.4 * amount2) * smoothstep2(0.02, 0.2, amount2);
  const rows = turretLayout(sc);
  for (let row = 0; row < rows.length; row++) {
    const cells = rows[row];
    const live = evo * 0.35 * (row === 0 ? 1 : 1.3);
    for (let id = 0; id < cells.length; id++) {
      const cell = cells[id];
      const qx = cell.x, qy = cell.y + clock;
      const x1 = qx * 2.03 + ox, y1 = qy * 2.03 + oy;
      const coarse = 0.5 * vnoise(qx, qy) + 0.25 * vnoise(x1, y1);
      let top;
      if (row === 0) {
        const o2 = id * 4;
        const x2 = x1 * 2.03 + ox, y2 = y1 * 2.03 + oy;
        const fine = 0.125 * vnoise(x2, y2) + 0.0625 * vnoise(x2 * 2.03 + ox, y2 * 2.03 + oy);
        const py = qy - CB_LAG, py1 = py * 2.03 + oy;
        const past = 0.5 * vnoise(qx, py) + 0.25 * vnoise(x1, py1);
        put(out, o2, coarse + fine);
        put(out, o2 + 2, past + fine);
        const rk = Math.pow(Math.max(coarse + fine - 0.42, 0) * 4.6, 1.5) * gain + 0.25;
        top = cbShape(cbReach(rk), ceil);
      } else {
        top = smoothstep2(0.35, 0.47, coarse + 0.094) * skGain;
      }
      const yk = top * (0.74 + 0.26 * (0.5 + 0.5 * Math.sin(live * cell.rate + cell.phase))) * cell.weight;
      const o = ((row + 1) * TURRET_SLOTS + id) * 4;
      put(out, o, yk * 0.5);
      put(out, o + 2, cell.center);
      const oh = (3 * TURRET_SLOTS + id) * 4 + row * 2;
      out[oh] = cell.breadth;
      out[oh + 1] = cell.depth;
    }
  }
  stormProfile(sc, clock, out);
  return out;
}
export var PROFILE_NOW = new Float64Array(PROFILE_SAMPLES);
export var PROFILE_DIR = new Float64Array(PROFILE_SAMPLES * 2);
for (let i = 0; i < PROFILE_SAMPLES; i++) {
  const a = i * 2 * Math.PI / PROFILE_SAMPLES;
  PROFILE_DIR[i * 2] = Math.sin(a);
  PROFILE_DIR[i * 2 + 1] = Math.cos(a);
}
export function put01(out, o, v) {
  const q = Math.round(v * 65025);
  const hi = q / 255 | 0;
  out[o] = hi;
  out[o + 1] = q - hi * 255;
}
export function stormProfile(sc, clock, out) {
  const n = PROFILE_SAMPLES, r = 0.85 * sc, dir = PROFILE_DIR;
  const m = PROFILE_NOW;
  for (let i = 0; i < n; i++) m[i] = fbm4(dir[i * 2] * r, dir[i * 2 + 1] * r + clock);
  const at = (i, ds) => {
    const u = i + ds;
    const j = Math.floor(u), f2 = u - j;
    const j0 = j & n - 1;
    return m[j0] + (m[j0 + 1 & n - 1] - m[j0]) * f2;
  };
  const per = n / (2 * Math.PI);
  const e1 = 0.08 / sc * per, e2 = 0.13 / sc * per;
  const rowA = PROFILE_ROW * TURRET_SLOTS, rowB = rowA + n;
  for (let i = 0; i < n; i++) {
    const now = m[i];
    let past = 0;
    if (now > 0.39 || m[i + n - 1 & n - 1] > 0.39 || m[i + 1 & n - 1] > 0.39) {
      past = fbm4(dir[i * 2] * r, dir[i * 2 + 1] * r + clock - CB_LAG);
    }
    let eroded = now;
    if (eroded > 0.42) {
      const l = at(i, -e1);
      if (l < eroded) eroded = Math.min(eroded, Math.max(l, at(i, e1)));
    }
    if (eroded > 0.42) {
      const l = at(i, -e2);
      if (l + 0.06 < eroded) eroded = Math.min(eroded, Math.max(l, at(i, e2)) + 0.06);
    }
    put01(out, (rowA + i) * 4, now);
    put01(out, (rowA + i) * 4 + 2, past);
    put01(out, (rowB + i) * 4, eroded);
  }
}
export function feedsAnvil(table, distance, amount2) {
  const n = TOWER_TURRETS * cbScale(distance);
  const count = Math.min(Math.ceil(n) + 1, TURRET_SLOTS);
  const gain = 1.05 + 1.35 * amount2;
  const rise = (v) => Math.pow(Math.max(v - 0.42, 0) * 4.6, 1.5) * gain;
  for (let id = 0; id < count; id++) {
    const o = id * 4;
    const now = table[o] / 255 + table[o + 1] / 65025;
    const past = table[o + 2] / 255 + table[o + 3] / 65025;
    if (Math.max(rise(now), rise(past)) > 1.69) return true;
  }
  return false;
}

