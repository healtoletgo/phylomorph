// The V8 coastal world's own files, read at runtime: the npz (a zip of .npy arrays) and the CSVs, exactly as published in coastal/v8/.
// Every fetch checks its status; every decode step names the file it was reading when it fails.

export type Grid = {
  name: string;
  radius: number; // m, the disc the grid covers
  step: number; // m between samples
  n: number; // samples per side
  origin: number; // m, the axis' first value (x and y)
  /** ground, water level, distance to ocean water, distance to river water: one RGBA32F texel per sample (water level is the level of the nearest water for a dry sample) */
  texels: Float32Array;
  /** 1 where the sample lies in the disc (the rest is NaN in the file) */
  valid: Uint8Array;
};
export type Thing = { name: string; x: number; y: number; z: number; h: number; w: number; cb: number };
export type Preset = {
  id: string;
  label: string;
  direction: string;
  scene: string;
  pan: number;
  tilt: number;
  fov: number;
  picture: string;
};
export type World = { grids: Grid[]; things: Thing[]; presets: Preset[] };

const BASE = 'v8/';

export async function fetchOk(url: string, what: string): Promise<Response> {
  let r: Response;
  try {
    r = await fetch(url);
  } catch (e) {
    throw new Error(`could not fetch ${what} (${url}): ${e instanceof Error ? e.message : String(e)}`, { cause: e });
  }
  if (!r.ok) throw new Error(`could not fetch ${what} (${url}): HTTP ${r.status} ${r.statusText}`);
  return r;
}

type Entry = { name: string; method: number; size: number; usize: number; start: number };

/** the entries of a zip, from its central directory (no zip64, no encryption: the npz is neither) */
export function zipEntries(buf: ArrayBuffer, what: string): Entry[] {
  const dv = new DataView(buf);
  let e = buf.byteLength - 22;
  while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error(`${what}: no end-of-central-directory record, so not a zip file`);
  const count = dv.getUint16(e + 10, true);
  const cdSize = dv.getUint32(e + 12, true);
  let p = dv.getUint32(e + 16, true);
  if (count === 0xffff || cdSize === 0xffffffff || p === 0xffffffff) throw new Error(`${what}: zip64 is not supported`);
  const out: Entry[] = [];
  const dec = new TextDecoder();
  for (let i = 0; i < count; i++) {
    if (dv.getUint32(p, true) !== 0x02014b50)
      throw new Error(`${what}: central directory entry ${i} has a bad signature`);
    const method = dv.getUint16(p + 10, true);
    const size = dv.getUint32(p + 20, true);
    const usize = dv.getUint32(p + 24, true);
    const nameLen = dv.getUint16(p + 28, true);
    const extraLen = dv.getUint16(p + 30, true);
    const commentLen = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const name = dec.decode(new Uint8Array(buf, p + 46, nameLen));
    if (dv.getUint32(local, true) !== 0x04034b50) throw new Error(`${what}: ${name}: bad local header`);
    const start = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true);
    out.push({ name, method, size, usize, start });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

async function bytesOf(buf: ArrayBuffer, e: Entry, what: string): Promise<ArrayBuffer> {
  const raw = new Uint8Array(buf, e.start, e.size);
  if (e.method === 0) return raw.slice().buffer;
  if (e.method !== 8)
    throw new Error(`${what}: ${e.name} uses zip method ${e.method}; only stored and deflate are read`);
  const out = await new Response(
    new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw')),
  ).arrayBuffer();
  if (out.byteLength !== e.usize)
    throw new Error(`${what}: ${e.name} inflated to ${out.byteLength} bytes, not ${e.usize}`);
  return out;
}

export type Npy = { shape: number[]; data: Float32Array | Uint8Array };

export function parseNpy(buf: ArrayBuffer, what: string): Npy {
  const u = new Uint8Array(buf);
  if (u[0] !== 0x93 || String.fromCharCode(...u.slice(1, 6)) !== 'NUMPY') throw new Error(`${what}: not a .npy array`);
  const major = u[6] ?? 0;
  const dv = new DataView(buf);
  const hlen = major === 1 ? dv.getUint16(8, true) : dv.getUint32(8, true);
  const hstart = major === 1 ? 10 : 12;
  const head = new TextDecoder().decode(u.slice(hstart, hstart + hlen));
  const descr = /'descr':\s*'([^']+)'/.exec(head)?.[1];
  const fortran = /'fortran_order':\s*(True|False)/.exec(head)?.[1];
  const shape = /'shape':\s*\(([^)]*)\)/.exec(head)?.[1];
  if (!descr || !fortran || shape === undefined) throw new Error(`${what}: cannot read the .npy header: ${head}`);
  if (fortran === 'True') throw new Error(`${what}: Fortran-ordered arrays are not read`);
  const dims = shape
    .split(',')
    .filter((s) => s.trim() !== '')
    .map(Number);
  const count = dims.reduce((a, b) => a * b, 1);
  const at = hstart + hlen;
  if (descr === '<f4') return { shape: dims, data: new Float32Array(buf.slice(at, at + count * 4)) };
  if (descr === '|u1') return { shape: dims, data: new Uint8Array(buf.slice(at, at + count)) };
  throw new Error(`${what}: dtype ${descr} is not read (only <f4 and |u1)`);
}

/** distance (m) from each sample to the nearest sample where `wet` is set: two chamfer passes; Infinity where there is none */
function distanceTo(wet: Uint8Array, n: number, step: number): Float32Array {
  const d = new Float32Array(n * n).fill(1e9);
  for (let i = 0; i < n * n; i++) if (wet[i]) d[i] = 0;
  const a = step;
  const b = step * Math.SQRT2;
  const relax = (i: number, cost: number, from: number) => {
    const v = (d[from] ?? 1e9) + cost;
    if (v < (d[i] ?? 1e9)) d[i] = v;
  };
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      if (x > 0) relax(i, a, i - 1);
      if (y > 0) {
        relax(i, a, i - n);
        if (x > 0) relax(i, b, i - n - 1);
        if (x < n - 1) relax(i, b, i - n + 1);
      }
    }
  for (let y = n - 1; y >= 0; y--)
    for (let x = n - 1; x >= 0; x--) {
      const i = y * n + x;
      if (x < n - 1) relax(i, a, i + 1);
      if (y < n - 1) {
        relax(i, a, i + n);
        if (x < n - 1) relax(i, b, i + n + 1);
        if (x > 0) relax(i, b, i + n - 1);
      }
    }
  return d;
}

function makeGrid(name: string, axis: Npy, ground: Npy, surface: Npy, mask: Npy): Grid {
  const n = axis.data.length;
  if (ground.data.length !== n * n || surface.data.length !== n * n || mask.data.length !== n * n)
    throw new Error(
      `grid ${name}: the arrays do not agree in size (axis ${n}, ground ${ground.data.length}, surface ${surface.data.length}, mask ${mask.data.length})`,
    );
  const a0 = axis.data[0] ?? 0;
  const step = ((axis.data[n - 1] ?? 0) - a0) / (n - 1);
  const g = ground.data as Float32Array;
  const s = surface.data as Float32Array;
  const m = mask.data as Uint8Array;
  const valid = new Uint8Array(n * n);
  for (let i = 0; i < n * n; i++) valid[i] = Number.isNaN(g[i] ?? Number.NaN) ? 0 : 1;
  // classes of water: ocean is at sea level, a river lies above it
  const ocean = new Uint8Array(n * n);
  const river = new Uint8Array(n * n);
  for (let i = 0; i < n * n; i++)
    if (m[i] && valid[i]) {
      if ((s[i] ?? 0) > 1e-4) river[i] = 1;
      else ocean[i] = 1;
    }
  const dOcean = distanceTo(ocean, n, step);
  const dRiver = distanceTo(river, n, step);
  // NaN outside the disc: filled from the valid neighbours (a few passes), so that slopes at the rim are not garbage; no mesh cell uses them
  const fill = Float32Array.from(g, (v) => (Number.isNaN(v) ? Number.NaN : v));
  for (let pass = 0; pass < 3; pass++) {
    const next = fill.slice();
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const i = y * n + x;
        if (!Number.isNaN(fill[i] ?? 0)) continue;
        const seen: number[] = [];
        for (const j of [x > 0 ? i - 1 : -1, x < n - 1 ? i + 1 : -1, y > 0 ? i - n : -1, y < n - 1 ? i + n : -1]) {
          const v = j >= 0 ? (fill[j] ?? Number.NaN) : Number.NaN;
          if (!Number.isNaN(v)) seen.push(v);
        }
        if (seen.length) next[i] = seen.reduce((a, b) => a + b, 0) / seen.length;
      }
    fill.set(next);
  }
  for (let i = 0; i < n * n; i++) if (Number.isNaN(fill[i] ?? 0)) fill[i] = 0;
  // the water's level at a dry sample next to water is that water's level (so that a cell on the shore has a flat water surface)
  const level = new Float32Array(n * n);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      if (ocean[i] || river[i]) {
        level[i] = s[i] ?? 0;
        continue;
      }
      const near: number[] = [];
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= n || yy >= n) continue;
          const j = yy * n + xx;
          if (ocean[j] || river[j]) near.push(s[j] ?? 0);
        }
      level[i] = near.length ? near.reduce((a, b) => a + b, 0) / near.length : (fill[i] ?? 0);
    }
  const texels = new Float32Array(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    texels[i * 4] = fill[i] ?? 0;
    texels[i * 4 + 1] = level[i] ?? 0;
    texels[i * 4 + 2] = Math.min(dOcean[i] ?? 1e4, 1e4);
    texels[i * 4 + 3] = Math.min(dRiver[i] ?? 1e4, 1e4);
  }
  return { name, radius: Math.abs(a0), step, n, origin: a0, texels, valid };
}

/** a CSV with a header row and no quoting (the V8 files have none): rows as objects of strings */
export function parseCsv(text: string, what: string): Record<string, string>[] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== '');
  const head = (lines[0] ?? '').split(',');
  return lines.slice(1).map((l, i) => {
    const cells = l.split(',');
    if (cells.length !== head.length)
      throw new Error(`${what}: row ${i + 2} has ${cells.length} cells, the header ${head.length}`);
    return Object.fromEntries(head.map((h, k) => [h, cells[k] ?? '']));
  });
}

function num(row: Record<string, string>, key: string, what: string): number {
  const v = Number(row[key]);
  if (!Number.isFinite(v)) throw new Error(`${what}: "${key}" is "${row[key]}", not a number`);
  return v;
}

export async function loadWorld(): Promise<World> {
  const [npz, views, details, objects] = await Promise.all([
    fetchOk(`${BASE}phylomorph_terrain_samples_v8.npz`, 'the terrain samples').then((r) => r.arrayBuffer()),
    fetchOk(`${BASE}phylomorph_camera_views_v8.csv`, 'the camera views').then((r) => r.text()),
    fetchOk(`${BASE}phylomorph_detail_presets_v8.csv`, 'the detail views').then((r) => r.text()),
    fetchOk(`${BASE}phylomorph_objects_v8.csv`, 'the objects').then((r) => r.text()),
  ]);
  const entries = zipEntries(npz, 'phylomorph_terrain_samples_v8.npz');
  const read = async (key: string) => {
    const e = entries.find((x) => x.name === `${key}.npy`);
    if (!e)
      throw new Error(
        `phylomorph_terrain_samples_v8.npz has no ${key}.npy (it has ${entries.map((x) => x.name).join(', ')})`,
      );
    return parseNpy(await bytesOf(npz, e, 'phylomorph_terrain_samples_v8.npz'), `${key}.npy`);
  };
  const grids: Grid[] = [];
  for (const k of ['near', 'local', 'regional', 'world']) {
    const [axis, ground, surface, mask] = await Promise.all([
      read(`${k}_axis_m`),
      read(`${k}_ground_m`),
      read(`${k}_surface_m`),
      read(`${k}_water_mask`),
    ]);
    grids.push(makeGrid(k, axis, ground, surface, mask));
  }
  const things = parseCsv(objects, 'phylomorph_objects_v8.csv').map((r) => ({
    name: r['name'] as string,
    x: num(r, 'x_m', 'objects'),
    y: num(r, 'y_m', 'objects'),
    z: num(r, 'ground_z_m', 'objects'),
    h: num(r, 'height_m', 'objects'),
    w: num(r, 'width_m', 'objects'),
    cb: num(r, 'crown_base_above_ground_m', 'objects'),
  }));
  const presets: Preset[] = [];
  const pad = (i: number) => String(i + 1).padStart(2, '0');
  const rows = [
    ...parseCsv(views, 'phylomorph_camera_views_v8.csv'),
    ...parseCsv(details, 'phylomorph_detail_presets_v8.csv'),
  ];
  rows.forEach((r, i) => {
    const direction = r['direction'] as string;
    presets.push({
      id: direction.replace(/\s+/g, '-').toLowerCase(),
      label: `${direction}: ${r['scene']}`,
      direction,
      scene: r['scene'] as string,
      pan: num(r, 'pan_deg', direction),
      tilt: num(r, 'tilt_deg', direction),
      fov: num(r, 'horizontal_fov_deg', direction),
      picture: `${BASE}phylomorph_views_v8/${pad(i)}_${direction.replace(/\s+/g, '_')}.png`,
    });
  });
  return { grids, things, presets };
}
