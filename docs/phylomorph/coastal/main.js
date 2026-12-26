"use strict";
(() => {
  // src/phylomorph/terrain/sourcemap.ts
  var B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  function decode(json) {
    let src = 0;
    let line = 0;
    let srcCol = 0;
    const lines2 = json.mappings.split(";").map((group) => {
      let col = 0;
      const segs = [];
      for (const part of group.split(",")) {
        const v = [];
        let n = 0;
        let shift = 0;
        for (const c of part) {
          const d = B64.indexOf(c);
          n += (d & 31) << shift;
          if (d & 32) shift += 5;
          else {
            v.push(n & 1 ? -(n >> 1) : n >> 1);
            n = 0;
            shift = 0;
          }
        }
        if (v.length < 4) continue;
        col += v[0];
        src += v[1];
        line += v[2];
        srcCol += v[3];
        segs.push([col, src, line, srcCol]);
      }
      return segs;
    });
    return { sources: json.sources, lines: lines2 };
  }
  var loaded = null;
  var load = (note2) => loaded ??= fetch("main.js.map").then((r) => {
    if (!r.ok) throw new Error(`main.js.map: HTTP ${r.status}`);
    return r.json();
  }).then(decode).catch((e) => {
    note2(`the report names bundle lines, not source files: the source map could not be read (${e})`);
    return null;
  });
  var FRAME = /[^\s()"]*main\.js(?:\?[^\s:()"]*)?:(\d+)(?::(\d+))?/g;
  async function resolveStacks(text, note2) {
    if (!text.match(FRAME)) return text;
    const map = await load(note2);
    if (!map) return text;
    return text.replace(FRAME, (whole, l, c) => {
      const col = c ? Number(c) - 1 : 0;
      let at;
      for (const s of map.lines[Number(l) - 1] ?? []) if (s[0] <= col) at = s;
      const file = at && map.sources[at[1]];
      return at && file ? `${file.replace(/^(\.\.\/)+/, "")}:${at[2] + 1}:${at[3] + 1} (${whole})` : whole;
    });
  }

  // src/phylomorph/coastal/data.ts
  var BASE = "v8/";
  async function fetchOk(url, what) {
    let r;
    try {
      r = await fetch(url);
    } catch (e) {
      throw new Error(`could not fetch ${what} (${url}): ${e instanceof Error ? e.message : String(e)}`, { cause: e });
    }
    if (!r.ok) throw new Error(`could not fetch ${what} (${url}): HTTP ${r.status} ${r.statusText}`);
    return r;
  }
  function zipEntries(buf, what) {
    const dv = new DataView(buf);
    let e = buf.byteLength - 22;
    while (e >= 0 && dv.getUint32(e, true) !== 101010256) e--;
    if (e < 0) throw new Error(`${what}: no end-of-central-directory record, so not a zip file`);
    const count = dv.getUint16(e + 10, true);
    const cdSize = dv.getUint32(e + 12, true);
    let p = dv.getUint32(e + 16, true);
    if (count === 65535 || cdSize === 4294967295 || p === 4294967295) throw new Error(`${what}: zip64 is not supported`);
    const out = [];
    const dec = new TextDecoder();
    for (let i = 0; i < count; i++) {
      if (dv.getUint32(p, true) !== 33639248)
        throw new Error(`${what}: central directory entry ${i} has a bad signature`);
      const method = dv.getUint16(p + 10, true);
      const size = dv.getUint32(p + 20, true);
      const usize = dv.getUint32(p + 24, true);
      const nameLen = dv.getUint16(p + 28, true);
      const extraLen = dv.getUint16(p + 30, true);
      const commentLen = dv.getUint16(p + 32, true);
      const local = dv.getUint32(p + 42, true);
      const name = dec.decode(new Uint8Array(buf, p + 46, nameLen));
      if (dv.getUint32(local, true) !== 67324752) throw new Error(`${what}: ${name}: bad local header`);
      const start = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true);
      out.push({ name, method, size, usize, start });
      p += 46 + nameLen + extraLen + commentLen;
    }
    return out;
  }
  async function bytesOf(buf, e, what) {
    const raw = new Uint8Array(buf, e.start, e.size);
    if (e.method === 0) return raw.slice().buffer;
    if (e.method !== 8)
      throw new Error(`${what}: ${e.name} uses zip method ${e.method}; only stored and deflate are read`);
    const out = await new Response(
      new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"))
    ).arrayBuffer();
    if (out.byteLength !== e.usize)
      throw new Error(`${what}: ${e.name} inflated to ${out.byteLength} bytes, not ${e.usize}`);
    return out;
  }
  function parseNpy(buf, what) {
    const u = new Uint8Array(buf);
    if (u[0] !== 147 || String.fromCharCode(...u.slice(1, 6)) !== "NUMPY") throw new Error(`${what}: not a .npy array`);
    const major = u[6] ?? 0;
    const dv = new DataView(buf);
    const hlen = major === 1 ? dv.getUint16(8, true) : dv.getUint32(8, true);
    const hstart = major === 1 ? 10 : 12;
    const head = new TextDecoder().decode(u.slice(hstart, hstart + hlen));
    const descr = /'descr':\s*'([^']+)'/.exec(head)?.[1];
    const fortran = /'fortran_order':\s*(True|False)/.exec(head)?.[1];
    const shape = /'shape':\s*\(([^)]*)\)/.exec(head)?.[1];
    if (!descr || !fortran || shape === void 0) throw new Error(`${what}: cannot read the .npy header: ${head}`);
    if (fortran === "True") throw new Error(`${what}: Fortran-ordered arrays are not read`);
    const dims = shape.split(",").filter((s) => s.trim() !== "").map(Number);
    const count = dims.reduce((a, b) => a * b, 1);
    const at = hstart + hlen;
    if (descr === "<f4") return { shape: dims, data: new Float32Array(buf.slice(at, at + count * 4)) };
    if (descr === "|u1") return { shape: dims, data: new Uint8Array(buf.slice(at, at + count)) };
    throw new Error(`${what}: dtype ${descr} is not read (only <f4 and |u1)`);
  }
  function distanceTo(wet, n, step) {
    const d = new Float32Array(n * n).fill(1e9);
    for (let i = 0; i < n * n; i++) if (wet[i]) d[i] = 0;
    const a = step;
    const b = step * Math.SQRT2;
    const relax = (i, cost, from) => {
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
  function makeGrid(name, axis, ground, surface, mask) {
    const n = axis.data.length;
    if (ground.data.length !== n * n || surface.data.length !== n * n || mask.data.length !== n * n)
      throw new Error(
        `grid ${name}: the arrays do not agree in size (axis ${n}, ground ${ground.data.length}, surface ${surface.data.length}, mask ${mask.data.length})`
      );
    const a0 = axis.data[0] ?? 0;
    const step = ((axis.data[n - 1] ?? 0) - a0) / (n - 1);
    const g = ground.data;
    const s = surface.data;
    const m = mask.data;
    const valid = new Uint8Array(n * n);
    for (let i = 0; i < n * n; i++) valid[i] = Number.isNaN(g[i] ?? Number.NaN) ? 0 : 1;
    const ocean = new Uint8Array(n * n);
    const river = new Uint8Array(n * n);
    for (let i = 0; i < n * n; i++)
      if (m[i] && valid[i]) {
        if ((s[i] ?? 0) > 1e-4) river[i] = 1;
        else ocean[i] = 1;
      }
    const dOcean = distanceTo(ocean, n, step);
    const dRiver = distanceTo(river, n, step);
    const fill = Float32Array.from(g, (v) => Number.isNaN(v) ? Number.NaN : v);
    for (let pass = 0; pass < 3; pass++) {
      const next = fill.slice();
      for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++) {
          const i = y * n + x;
          if (!Number.isNaN(fill[i] ?? 0)) continue;
          const seen = [];
          for (const j of [x > 0 ? i - 1 : -1, x < n - 1 ? i + 1 : -1, y > 0 ? i - n : -1, y < n - 1 ? i + n : -1]) {
            const v = j >= 0 ? fill[j] ?? Number.NaN : Number.NaN;
            if (!Number.isNaN(v)) seen.push(v);
          }
          if (seen.length) next[i] = seen.reduce((a, b) => a + b, 0) / seen.length;
        }
      fill.set(next);
    }
    for (let i = 0; i < n * n; i++) if (Number.isNaN(fill[i] ?? 0)) fill[i] = 0;
    const level = new Float32Array(n * n);
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const i = y * n + x;
        if (ocean[i] || river[i]) {
          level[i] = s[i] ?? 0;
          continue;
        }
        const near = [];
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const xx = x + dx;
            const yy = y + dy;
            if (xx < 0 || yy < 0 || xx >= n || yy >= n) continue;
            const j = yy * n + xx;
            if (ocean[j] || river[j]) near.push(s[j] ?? 0);
          }
        level[i] = near.length ? near.reduce((a, b) => a + b, 0) / near.length : fill[i] ?? 0;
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
  function parseCsv(text, what) {
    const lines2 = text.split(/\r?\n/).filter((l) => l.trim() !== "");
    const head = (lines2[0] ?? "").split(",");
    return lines2.slice(1).map((l, i) => {
      const cells = l.split(",");
      if (cells.length !== head.length)
        throw new Error(`${what}: row ${i + 2} has ${cells.length} cells, the header ${head.length}`);
      return Object.fromEntries(head.map((h, k) => [h, cells[k] ?? ""]));
    });
  }
  function num(row, key, what) {
    const v = Number(row[key]);
    if (!Number.isFinite(v)) throw new Error(`${what}: "${key}" is "${row[key]}", not a number`);
    return v;
  }
  async function loadWorld() {
    const [npz, views, details, objects] = await Promise.all([
      fetchOk(`${BASE}phylomorph_terrain_samples_v8.npz`, "the terrain samples").then((r) => r.arrayBuffer()),
      fetchOk(`${BASE}phylomorph_camera_views_v8.csv`, "the camera views").then((r) => r.text()),
      fetchOk(`${BASE}phylomorph_detail_presets_v8.csv`, "the detail views").then((r) => r.text()),
      fetchOk(`${BASE}phylomorph_objects_v8.csv`, "the objects").then((r) => r.text())
    ]);
    const entries = zipEntries(npz, "phylomorph_terrain_samples_v8.npz");
    const read = async (key) => {
      const e = entries.find((x) => x.name === `${key}.npy`);
      if (!e)
        throw new Error(
          `phylomorph_terrain_samples_v8.npz has no ${key}.npy (it has ${entries.map((x) => x.name).join(", ")})`
        );
      return parseNpy(await bytesOf(npz, e, "phylomorph_terrain_samples_v8.npz"), `${key}.npy`);
    };
    const grids = [];
    for (const k of ["near", "local", "regional", "world"]) {
      const [axis, ground, surface, mask] = await Promise.all([
        read(`${k}_axis_m`),
        read(`${k}_ground_m`),
        read(`${k}_surface_m`),
        read(`${k}_water_mask`)
      ]);
      grids.push(makeGrid(k, axis, ground, surface, mask));
    }
    const things = parseCsv(objects, "phylomorph_objects_v8.csv").map((r) => ({
      name: r["name"],
      x: num(r, "x_m", "objects"),
      y: num(r, "y_m", "objects"),
      z: num(r, "ground_z_m", "objects"),
      h: num(r, "height_m", "objects"),
      w: num(r, "width_m", "objects"),
      cb: num(r, "crown_base_above_ground_m", "objects")
    }));
    const presets = [];
    const pad = (i) => String(i + 1).padStart(2, "0");
    const rows = [
      ...parseCsv(views, "phylomorph_camera_views_v8.csv"),
      ...parseCsv(details, "phylomorph_detail_presets_v8.csv")
    ];
    rows.forEach((r, i) => {
      const direction = r["direction"];
      presets.push({
        id: direction.replace(/\s+/g, "-").toLowerCase(),
        label: `${direction}: ${r["scene"]}`,
        direction,
        scene: r["scene"],
        pan: num(r, "pan_deg", direction),
        tilt: num(r, "tilt_deg", direction),
        fov: num(r, "horizontal_fov_deg", direction),
        picture: `${BASE}phylomorph_views_v8/${pad(i)}_${direction.replace(/\s+/g, "_")}.png`
      });
    });
    return { grids, things, presets };
  }

  // src/phylomorph/coastal/meshes.ts
  function ringmesh(rings, n = 10, phase = 0) {
    const v = [];
    const f = [];
    for (const [z, r] of rings)
      for (let j = 0; j < n; j++) {
        const a = 2 * Math.PI * j / n + phase;
        v.push([r * Math.cos(a), r * Math.sin(a), z]);
      }
    for (let i = 0; i < rings.length - 1; i++)
      for (let j = 0; j < n; j++) {
        const a = i * n + j;
        const b = i * n + (j + 1) % n;
        const c = b + n;
        const d = a + n;
        f.push([a, b, c], [a, c, d]);
      }
    return { v, f };
  }
  function ellipsoid(lo, hi, rx = 0.5, ry = 0.5, off = [0, 0], n = 12) {
    const rings = [];
    for (let k = 0; k < 9; k++) {
      const a = -Math.PI / 2 + Math.PI * k / 8;
      rings.push([(lo + hi) / 2 + (hi - lo) / 2 * Math.sin(a), Math.cos(a)]);
    }
    const m = ringmesh(rings, n);
    for (const p of m.v) {
      p[0] = (p[0] ?? 0) * rx + off[0];
      p[1] = (p[1] ?? 0) * ry + off[1];
    }
    return m;
  }
  function treeParts(cb, deciduous, simple) {
    if (simple)
      return [
        {
          ...ringmesh(
            [
              [0, 0.06],
              [cb, 0.04]
            ],
            4
          ),
          color: [116, 80, 49]
        },
        {
          ...ringmesh(
            [
              [cb, 0.5],
              [1, 0]
            ],
            5
          ),
          color: [53, 107, 50]
        }
      ];
    const out = [
      {
        ...ringmesh(
          [
            [0, 0.07],
            [cb, 0.045],
            [Math.min(0.94, cb + 0.2), 0.018]
          ],
          9
        ),
        color: [116, 80, 49]
      }
    ];
    if (deciduous) {
      out.push({ ...ellipsoid(cb, 1, 0.5, 0.45), color: [49, 103, 49] });
      const lobes = [
        [[-0.23, 0.02], 0.24, cb + 0.04 * (1 - cb), cb + 0.76 * (1 - cb)],
        [[0.23, -0.06], 0.24, cb + 0.12 * (1 - cb), cb + 0.81 * (1 - cb)]
      ];
      for (const [off, rx, lo, hi] of lobes) out.push({ ...ellipsoid(lo, hi, rx, 0.28, off), color: [62, 119, 54] });
    } else {
      const layers = [
        [0, 0.61, 0.5],
        [0.2, 0.82, 0.39],
        [0.45, 1, 0.28]
      ];
      layers.forEach(([l, h, rad], i) => {
        const lo = cb + (1 - cb) * l;
        const hi = cb + (1 - cb) * h;
        out.push({
          ...ringmesh(
            [
              [lo, rad * 0.83],
              [lo + 0.09 * (hi - lo), rad],
              [hi, 0]
            ],
            11,
            i * 0.22
          ),
          color: [44 + 7 * i, 96 + 8 * i, 47 + 5 * i]
        });
      });
    }
    return out;
  }
  function rockParts() {
    const m = ringmesh(
      [
        [0, 0.42],
        [0.23, 0.5],
        [0.72, 0.38],
        [1, 0.1]
      ],
      7,
      0.3
    );
    const bump = [0, 0.06, -0.04, 0.08, -0.03, 0, 0.04];
    bump.forEach((b, k) => {
      const p = m.v[7 + k];
      if (p) p[2] = (p[2] ?? 0) + b;
    });
    return [{ ...m, color: [143, 136, 124] }];
  }
  function grassParts() {
    const v = [];
    const f = [];
    for (let j = 0; j < 7; j++) {
      const a = j * 2.399963;
      const u = [Math.cos(a), Math.sin(a)];
      const n = [-u[1], u[0]];
      const at = (s, t) => [s * u[0] + t * n[0], s * u[1] + t * n[1]];
      const i = v.length;
      const tip = 0.7 + 0.3 * (j % 3) / 2;
      v.push(
        [...at(0.09, -0.05), 0],
        [...at(0.09, 0.05), 0],
        [...at(0.28, 0.035), 0.49],
        [...at(0.28, -0.035), 0.49],
        [...at(0.48, 0), tip]
      );
      f.push([i, i + 1, i + 2], [i, i + 2, i + 3], [i + 2, i + 4, i + 3]);
    }
    return [{ v, f, color: [102, 139, 65] }];
  }
  function flatten(parts) {
    const out = [];
    for (const p of parts)
      for (const tri of p.f)
        for (let k = 0; k < 3; k++) {
          for (let c = 0; c < 3; c++) out.push(...p.v[tri[c]]);
          out.push(p.color[0] / 255, p.color[1] / 255, p.color[2] / 255, k);
        }
    return new Float32Array(out);
  }

  // src/phylomorph/coastal/view.ts
  var EYE = 13.65;
  var EARTH = 6371e3;
  var ASPECT = 16 / 9;
  var COMMON = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform vec3 uRight, uFront, uUp; uniform vec2 uProj;
const float EYE = 13.65, EARTH = 6371000., NEAR = 0.05, FAR = 400000.;
vec4 project(vec3 v) {
  float vf = dot(v, uFront);
  float lz = 2. * log2(max(vf, NEAR) / NEAR) / log2(FAR / NEAR) - 1.;
  return vec4(dot(v, uRight) * uProj.x, dot(v, uUp) * uProj.y, lz * vf, vf);
}
vec3 haze(vec3 c, float r) { return mix(c, vec3(216., 232., 242.) / 255., 1. - exp(-r / 21000.)); }
vec3 rayAt(vec2 frag, vec2 size) {
  vec2 ndc = frag / size * 2. - 1.;
  return uFront + ndc.x / uProj.x * uRight + ndc.y / uProj.y * uUp;
}
`;
  var VS_GRID = `${COMMON}
uniform sampler2D uTex; uniform int uN, uWater; uniform float uStep, uOrigin, uSink;
out vec2 vXY; out float vH; out vec2 vGrad; out vec2 vD; out float vWet, vRiver;
void main() {
  ivec2 q = ivec2(gl_VertexID % uN, gl_VertexID / uN);
  ivec2 hi = ivec2(uN - 1);
  vec4 t = texelFetch(uTex, q, 0);
  float gx = texelFetch(uTex, clamp(q + ivec2(1, 0), ivec2(0), hi), 0).r - texelFetch(uTex, clamp(q - ivec2(1, 0), ivec2(0), hi), 0).r;
  float gy = texelFetch(uTex, clamp(q + ivec2(0, 1), ivec2(0), hi), 0).r - texelFetch(uTex, clamp(q - ivec2(0, 1), ivec2(0), hi), 0).r;
  float x = uOrigin + float(q.x) * uStep, y = uOrigin + float(q.y) * uStep;
  vXY = vec2(x, y); vH = t.r; vGrad = vec2(gx, gy) / (2. * uStep); vD = t.ba;
  vWet = (t.b == 0. || t.a == 0.) ? 1. : 0.; vRiver = t.a == 0. ? 1. : 0.;
  float h = uWater == 1 ? t.g : t.r;
  gl_Position = project(vec3(x, y, h - uSink - EYE - (x * x + y * y) / (2. * EARTH)));
}`;
  var FS_LAND = `${COMMON}
in vec2 vXY; in float vH; in vec2 vGrad; in vec2 vD; in float vWet, vRiver;
uniform float uShore;
out vec4 o;
void main() {
  float x = vXY.x, y = vXY.y, s = vH, sl = length(vGrad), r = length(vXY);
  vec3 c = vec3(119., 156., 84.) / 255.;
  c = mix(c, vec3(141., 126., 99.) / 255., clamp((sl - .32) / .9, 0., 1.));
  c = mix(c, vec3(118., 122., 113.) / 255., clamp((s - 450.) / 700., 0., 1.));
  c = mix(c, vec3(238., 243., 246.) / 255., clamp((s - 1620. - 260. * clamp(sl, 0., 1.) - 100. * sin(x / 400. + y / 580.)) / 420., 0., 1.));
  if (uShore > .5) c = mix(c, vec3(155., 146., 116.) / 255., max(clamp(1. - vD.x / 3., 0., 1.), clamp(1. - vD.y / 1.6, 0., 1.)) * .78);
  c *= .50 + .66 * clamp((.50 * vGrad.x - .40 * vGrad.y + .77) / sqrt(1. + sl * sl), 0., 1.);
  c *= 1. + .035 * sin(x * .12 + y * .17) * cos(y * .21 - x * .08) + .006 * cos(x * 2.1 - y * 1.3) * exp(-r / 40.);
  o = vec4(haze(c, r), 1.);
}`;
  var FS_WATER = `${COMMON}
in vec2 vXY; in float vH; in vec2 vGrad; in vec2 vD; in float vWet, vRiver;
uniform vec2 uSize; uniform vec2 uRocks[8]; uniform int uRockCount;
out vec4 o;
void main() {
  if (vWet < .5) discard;
  float wx = vXY.x, wy = vXY.y, rr = length(vXY);
  bool ocean = vRiver < .5;
  vec3 ray = rayAt(gl_FragCoord.xy, uSize);
  float sinA = ray.z / length(ray);
  float amp = .065;
  float wave = amp * sin(wx * .37 + wy * .25 + .8 * sin(wy * .085)) + amp * .45 * sin(wx * .82 - wy * .63 + .6 * sin(wx * .12));
  for (int i = 0; i < 8; i++) {
    if (i >= uRockCount) break;
    float dx = wx - uRocks[i].x, dy = wy - uRocks[i].y;
    float along = -.85 * dx + .53 * dy, cross = .53 * dx + .85 * dy;
    if (along > 0.) wave += .17 * sin(8. * along - 5. * abs(cross)) * exp(-max(along, 0.) / 3.5 - pow(cross / (.55 + .24 * max(along, 0.)), 2.));
  }
  float fres = .025 + .65 * pow(1. - clamp(-sinA + wave * .025, 0., 1.), 5.);
  vec3 base = ocean ? vec3(46., 105., 137.) / 255. : vec3(62., 120., 130.) / 255.;
  vec3 v = mix(base, vec3(185., 214., 232.) / 255., fres);
  v *= 1. + wave * exp(-rr / (ocean ? 150. : 230.));
  o = vec4(haze(v, rr), 1.);
}`;
  var VS_SKY = `${COMMON}
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.);
  gl_Position = vec4(p, 1., 1.);
}`;
  var FS_SKY = `${COMMON}
uniform vec2 uSize; out vec4 o;
void main() {
  vec3 ray = rayAt(gl_FragCoord.xy, uSize);
  float t = clamp(atan(ray.z, length(ray.xy)) / .5, 0., 1.);
  o = vec4(mix(vec3(226., 239., 249.), vec3(145., 188., 229.), t) / 255., 1.);
}`;
  var VS_OBJ = `${COMMON}
in vec3 aP0, aP1, aP2; in vec4 aCS; in vec3 aI0, aI1;
out vec3 vCol;
vec3 place(vec3 p) {
  float c = cos(aI1.z), s = sin(aI1.z);
  return vec3(vec2(p.x * c + p.y * s, -p.x * s + p.y * c) * aI1.y, p.z * aI1.x);
}
void main() {
  vec3 base = vec3(aI0.xy, aI0.z - EYE - dot(aI0.xy, aI0.xy) / (2. * EARTH));
  vec3 a = place(aP0), b = place(aP1), c = place(aP2);
  vec3 n = cross(b - a, c - a); n /= max(1e-10, length(n));
  float sh = .68 + .44 * max(0., dot(n, vec3(-.48, .40, .78)));
  vCol = clamp(haze(aCS.rgb * sh, length(aI0.xy)), 0., 1.);
  gl_Position = project(base + (aCS.w < .5 ? a : aCS.w < 1.5 ? b : c));
}`;
  var FS_OBJ = `${COMMON}
in vec3 vCol; out vec4 o;
void main() { o = vec4(vCol, 1.); }`;
  function compile(gl, type, src, name) {
    const s = gl.createShader(type);
    if (!s) throw new Error(`could not create the ${name} shader`);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
      throw new Error(`the ${name} shader does not compile: ${gl.getShaderInfoLog(s) ?? "(no log)"}`);
    return s;
  }
  function program(gl, vs, fs, name, attribs = []) {
    const p = gl.createProgram();
    if (!p) throw new Error(`could not create the ${name} program`);
    gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs, `${name} vertex`));
    gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs, `${name} fragment`));
    attribs.forEach((a, i) => {
      gl.bindAttribLocation(p, i, a);
    });
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS))
      throw new Error(`the ${name} program does not link: ${gl.getProgramInfoLog(p) ?? "(no log)"}`);
    return p;
  }
  var DECIDUOUS = ["riverside", "hillside", "coastal", "far bank tree"];
  var kindOf = (t) => ({
    type: t.name.startsWith("grass") ? "grass" : t.name.includes("rock") || t.name.includes("boulder") ? "rock" : "tree",
    deciduous: DECIDUOUS.some((k) => t.name.includes(k))
  });
  function createRenderer(canvas, world, report2) {
    const gl = canvas.getContext("webgl2", { antialias: true, alpha: false, preserveDrawingBuffer: true });
    if (!gl) throw new Error("this browser gives no WebGL2 context, which the viewer needs");
    let lost = false;
    canvas.addEventListener("webglcontextlost", (e) => {
      lost = true;
      e.preventDefault();
      report2("the WebGL context was lost; reload the page to draw again");
    });
    const pGrid = { land: program(gl, VS_GRID, FS_LAND, "land"), water: program(gl, VS_GRID, FS_WATER, "water") };
    const pSky = program(gl, VS_SKY, FS_SKY, "sky");
    const pObj = program(gl, VS_OBJ, FS_OBJ, "object", ["aP0", "aP1", "aP2", "aCS", "aI0", "aI1"]);
    const meshes = world.grids.map((g, k) => {
      const finer = world.grids[k - 1];
      const skip = finer ? finer.radius - 3 * finer.step : -1;
      const wet = (i) => g.texels[i * 4 + 2] === 0 || g.texels[i * 4 + 3] === 0 ? 1 : 0;
      const landIdx = [];
      const waterIdx = [];
      for (let y = 0; y < g.n - 1; y++)
        for (let x = 0; x < g.n - 1; x++) {
          const c = [y * g.n + x, y * g.n + x + 1, (y + 1) * g.n + x, (y + 1) * g.n + x + 1];
          if (c.some((i) => !g.valid[i])) continue;
          const inFiner = (xx, yy) => Math.hypot(g.origin + xx * g.step, g.origin + yy * g.step) < skip;
          if (inFiner(x, y) && inFiner(x + 1, y) && inFiner(x, y + 1) && inFiner(x + 1, y + 1)) continue;
          landIdx.push(c[0], c[1], c[3], c[0], c[3], c[2]);
          if (c.some((i) => wet(i))) waterIdx.push(c[0], c[1], c[3], c[0], c[3], c[2]);
        }
      const vao = gl.createVertexArray();
      const tex = gl.createTexture();
      const ib = gl.createBuffer();
      if (!vao || !tex || !ib) throw new Error("could not create GL objects for the grids");
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, g.n, g.n, 0, gl.RGBA, gl.FLOAT, g.texels);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
      const all = new Uint32Array(landIdx.length + waterIdx.length);
      all.set(landIdx);
      all.set(waterIdx, landIdx.length);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, all, gl.STATIC_DRAW);
      gl.bindVertexArray(null);
      return {
        vao,
        count: landIdx.length,
        tex,
        land: landIdx.length,
        water: waterIdx.length,
        grid: g,
        sink: 0.03 * g.step
      };
    });
    const groups = /* @__PURE__ */ new Map();
    const groupFor = (key, kind, cb, simple) => {
      const have = groups.get(key);
      if (have) return have;
      const parts = kind.type === "grass" ? grassParts() : kind.type === "rock" ? rockParts() : treeParts(cb, kind.deciduous, simple);
      const data = flatten(parts);
      const vao = gl.createVertexArray();
      const mb = gl.createBuffer();
      const inst = gl.createBuffer();
      if (!vao || !mb || !inst) throw new Error("could not create GL objects for the objects");
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, mb);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      const stride = 13 * 4;
      [
        [0, 3, 0],
        [1, 3, 12],
        [2, 3, 24],
        [3, 4, 36]
      ].forEach(([loc, count, off]) => {
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, count, gl.FLOAT, false, stride, off);
      });
      gl.bindBuffer(gl.ARRAY_BUFFER, inst);
      [
        [4, 0],
        [5, 12]
      ].forEach(([loc, off]) => {
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 24, off);
        gl.vertexAttribDivisor(loc, 1);
      });
      gl.bindVertexArray(null);
      const g = { vao, inst, verts: data.length / 13 };
      groups.set(key, g);
      return g;
    };
    const things = world.things.map((t) => {
      const x = t.x;
      const y = t.y;
      const a = ((x * 13.17 + y * 31.73) % 6.283185 + 6.283185) % 6.283185;
      return { t, kind: kindOf(t), d: Math.hypot(x, y), a, cb: t.cb / t.h };
    });
    const rocks = world.things.filter((t) => t.name.startsWith("stream rock")).slice(0, 8);
    let size = { w: 960, h: 540 };
    let last = "";
    return {
      resize(w, h) {
        size = { w, h };
        canvas.width = w;
        canvas.height = h;
      },
      stats: () => last,
      glInfo: () => {
        const d = gl.getExtension("WEBGL_debug_renderer_info");
        return {
          renderer: d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
          vendor: d ? gl.getParameter(d.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR),
          version: gl.getParameter(gl.VERSION),
          maxTextureSize: gl.getParameter(gl.MAX_TEXTURE_SIZE),
          contextLost: lost || gl.isContextLost()
        };
      },
      draw(cam) {
        gl.viewport(0, 0, size.w, size.h);
        const pan = cam.pan * Math.PI / 180;
        const tilt = cam.tilt * Math.PI / 180;
        const right = [Math.cos(pan), -Math.sin(pan), 0];
        const front = [Math.sin(pan) * Math.cos(tilt), Math.cos(pan) * Math.cos(tilt), Math.sin(tilt)];
        const up = [
          right[1] * front[2] - right[2] * front[1],
          right[2] * front[0] - right[0] * front[2],
          right[0] * front[1] - right[1] * front[0]
        ];
        const th = Math.tan(cam.fov * Math.PI / 360);
        const camera = (p) => {
          gl.useProgram(p);
          gl.uniform3fv(gl.getUniformLocation(p, "uRight"), right);
          gl.uniform3fv(gl.getUniformLocation(p, "uFront"), front);
          gl.uniform3fv(gl.getUniformLocation(p, "uUp"), up);
          gl.uniform2f(gl.getUniformLocation(p, "uProj"), 1 / th, ASPECT / th);
          gl.uniform2f(gl.getUniformLocation(p, "uSize"), size.w, size.h);
        };
        gl.clearColor(0.9, 0.93, 0.97, 1);
        gl.clearDepth(1);
        gl.depthMask(true);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.disable(gl.BLEND);
        gl.disable(gl.DEPTH_TEST);
        camera(pSky);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.enable(gl.DEPTH_TEST);
        gl.depthFunc(gl.LEQUAL);
        for (const pass of ["land", "water"]) {
          const p = pGrid[pass];
          camera(p);
          const u = (n) => gl.getUniformLocation(p, n);
          if (pass === "water") {
            gl.uniform1i(u("uRockCount"), rocks.length);
            gl.uniform2fv(
              u("uRocks"),
              new Float32Array([...rocks.flatMap((r) => [r.x, r.y]), ...new Array(16).fill(0)].slice(0, 16))
            );
          }
          for (let k = meshes.length - 1; k >= 0; k--) {
            const m = meshes[k];
            gl.bindVertexArray(m.vao);
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, m.tex);
            gl.uniform1i(u("uTex"), 0);
            gl.uniform1i(u("uN"), m.grid.n);
            gl.uniform1i(u("uWater"), pass === "water" ? 1 : 0);
            gl.uniform1f(u("uStep"), m.grid.step);
            gl.uniform1f(u("uOrigin"), m.grid.origin);
            gl.uniform1f(u("uSink"), m.sink);
            if (pass === "land") gl.uniform1f(u("uShore"), m.grid.step <= 4 ? 1 : 0);
            const n = pass === "land" ? m.land : m.water;
            gl.drawElements(gl.TRIANGLES, n, gl.UNSIGNED_INT, (pass === "land" ? 0 : m.land) * 4);
          }
        }
        const focal = 480 / th;
        const fx = th;
        const fy = th / ASPECT;
        const per = /* @__PURE__ */ new Map();
        let drawn = 0;
        for (const o of things) {
          const t = o.t;
          const cx = t.x;
          const cy = t.y;
          const cz = t.z - EYE + t.h / 2 - o.d * o.d / (2 * EARTH);
          const bound = Math.hypot(t.h / 2, t.w / 2);
          const zf = cx * front[0] + cy * front[1] + cz * front[2];
          const xr = cx * right[0] + cy * right[1];
          const yu = cx * up[0] + cy * up[1] + cz * up[2];
          if (zf + bound <= 0 || Math.abs(xr) > Math.max(0, zf) * fx + bound * 2 || Math.abs(yu) > Math.max(0, zf) * fy + bound * 2)
            continue;
          const flat = o.kind.type !== "tree";
          if (focal * Math.max(t.h, t.w) / Math.max(o.d, 1) < (flat ? 0.4 : 1.15)) continue;
          const simple = o.kind.type === "tree" && focal * t.h / Math.max(o.d, 1) < 9;
          const key = o.kind.type === "tree" ? `tree|${o.kind.deciduous}|${simple}|${o.cb.toFixed(5)}` : o.kind.type;
          groupFor(key, o.kind, o.cb, simple);
          let arr = per.get(key);
          if (!arr) {
            arr = [];
            per.set(key, arr);
          }
          arr.push(t.x, t.y, t.z, t.h, t.w, o.a);
          drawn++;
        }
        camera(pObj);
        for (const [key, arr] of per) {
          const g = groups.get(key);
          gl.bindVertexArray(g.vao);
          gl.bindBuffer(gl.ARRAY_BUFFER, g.inst);
          gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.DYNAMIC_DRAW);
          gl.drawArraysInstanced(gl.TRIANGLES, 0, g.verts, arr.length / 6);
        }
        gl.bindVertexArray(null);
        const err = gl.getError();
        if (err !== gl.NO_ERROR) report2(`WebGL error 0x${err.toString(16)} while drawing`);
        last = `${drawn} objects`;
      }
    };
  }

  // src/phylomorph/coastal/main.ts
  var log = [];
  window.__messages = log;
  var box = document.getElementById("messages");
  var lines = /* @__PURE__ */ new Map();
  var clock = () => (/* @__PURE__ */ new Date()).toISOString();
  function say(lv, msg, detail = "") {
    const key = `${lv}\0${msg}\0${detail}`;
    const had = lines.get(key);
    if (had) {
      had.m.count++;
      had.m.last = clock();
      had.text.textContent = lineText(had.m);
      return;
    }
    const m = { lv, msg, detail, count: 1, first: clock(), last: clock(), n: log.length };
    log.push(m);
    const el = document.createElement("div");
    if (lv === "note") el.className = "note";
    const text = document.createElement("span");
    text.style.whiteSpace = "pre-wrap";
    text.textContent = lineText(m);
    const copy = document.createElement("button");
    copy.type = "button";
    copy.textContent = "Copy report";
    copy.addEventListener("click", () => void copyReport(copy, `${lv === "err" ? "error" : "note"}: ${msg}`));
    el.append(text, copy);
    box.append(el);
    lines.set(key, { m, el, text });
  }
  function lineText(m) {
    return `${m.first.slice(11, 19)} ${m.lv === "err" ? "error" : "note"}: ${m.msg}${m.count > 1 ? ` (\xD7${m.count})` : ""}${m.detail ? `
${m.detail}` : ""}`;
  }
  function problem(msg, e) {
    const cause = e instanceof Error ? `${e.message}
${e.stack ?? ""}` : e === void 0 ? void 0 : String(e);
    say("err", msg, cause);
  }
  function note(msg) {
    say("note", msg);
  }
  addEventListener("error", (e) => {
    if (!e.error && e.message === "Script error." && !e.filename)
      problem(
        "the browser hid an error: it came from a script it treats as foreign (a browser extension or another origin) and gave no message, file or stack"
      );
    else problem(`${e.message} (${(e.filename ?? "").split("/").pop()}:${e.lineno})`, e.error);
  });
  addEventListener(
    "unhandledrejection",
    (e) => problem(e.reason instanceof Error ? e.reason.message : String(e.reason), e.reason)
  );
  function guard(name, fn, reset) {
    return (e) => {
      try {
        fn(e);
      } catch (err) {
        problem(`the ${name} handler failed`, err);
        try {
          reset?.();
        } catch (err2) {
          problem(`the ${name} handler's reset failed`, err2);
        }
      }
    };
  }
  var state = null;
  function report() {
    const gl = (() => {
      try {
        return state?.renderer().glInfo() ?? "the renderer is not made yet";
      } catch (e) {
        return `WebGL info failed: ${e}`;
      }
    })();
    const w = state?.world;
    return {
      when: clock(),
      address: location.href,
      build: { built: "2026-12-26T14:13:56.379Z", commit: "50229f5" },
      view: state && w && {
        pan: state.cam.pan,
        tilt: state.cam.tilt,
        fov: state.cam.fov,
        preset: w.presets[state.shown()]?.label,
        sliderPercent: Math.round(state.bar() * 10) / 10
      },
      browser: { userAgent: navigator.userAgent, platform: navigator.platform, language: navigator.language },
      screen: {
        width: innerWidth,
        height: innerHeight,
        devicePixelRatio,
        orientation: screen.orientation?.type ?? "unknown",
        maxTouchPoints: navigator.maxTouchPoints
      },
      webgl: gl,
      loaded: w && { grids: w.grids.length, objects: w.things.length, presets: w.presets.length },
      messages: log.map((m) => ({
        level: m.lv,
        message: m.msg,
        count: m.count,
        first: m.first,
        last: m.last,
        detail: m.detail
      }))
    };
  }
  async function copyReport(btn, head = "") {
    const area = document.getElementById("report");
    let text = JSON.stringify(report(), null, 1);
    try {
      text = await resolveStacks(text, note);
      if (head) text = `notice: ${head}
${text}`;
      await navigator.clipboard.writeText(text);
      const was = btn.textContent;
      btn.textContent = "Copied";
      setTimeout(() => {
        btn.textContent = was;
      }, 1800);
    } catch (e) {
      note(`the clipboard refused the report, so it is shown to copy by hand: ${e}`);
      area.value = text;
      area.hidden = false;
      area.scrollIntoView({ block: "nearest" });
      area.select();
    }
  }
  document.getElementById("copy-report").addEventListener(
    "click",
    (ev) => void copyReport(ev.currentTarget)
  );
  var SHEET = "aspiration.png";
  var DIRS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
  var PANEL_X = [1, 363, 725, 1087];
  var PANEL_W = 360;
  var PANEL_ROWS = [
    [82, 262],
    [348, 244],
    [595, 236],
    [834, 245]
  ];
  var CAPTION = 32;
  function panelRect(direction) {
    const i = DIRS.indexOf(direction);
    if (i < 0) return null;
    const [top, height] = PANEL_ROWS[Math.floor(i / 4)];
    const h = PANEL_W * 9 / 16;
    return { x: PANEL_X[i % 4], y: top + (height - CAPTION - h) / 2, w: PANEL_W, h };
  }
  var clampFov = (f) => Math.min(120, Math.max(4, f));
  var wrap = (p) => (p % 360 + 360) % 360;
  var r1 = (v) => Math.round(v * 100) / 100;
  function readAddress(world) {
    const first = world.presets[0];
    const cam = { pan: first.pan, tilt: first.tilt, fov: first.fov };
    const q = new URLSearchParams(location.hash.replace(/^#/, ""));
    for (const [k, v] of q) {
      if (k === "pan" || k === "tilt" || k === "fov") {
        const n = Number(v);
        if (!Number.isFinite(n)) say("note", `the address says ${k}=${v}, which is not a number; ${k} stays ${cam[k]}`);
        else cam[k] = n;
      } else if (k === "show")
        say(
          "note",
          `the address has show=${v}; the page no longer has that key (it always shows the originals beside the live view); it is ignored`
        );
      else say("note", `the address has "${k}", which this page does not know; it is ignored`);
    }
    cam.pan = wrap(cam.pan);
    cam.tilt = Math.min(89, Math.max(-89, cam.tilt));
    cam.fov = clampFov(cam.fov);
    return cam;
  }
  function capture(el, id, what) {
    try {
      el.setPointerCapture(id);
    } catch (e) {
      problem(`${what}: the browser refused pointer capture, so a drag that leaves it may stop; going on without`, e);
    }
  }
  async function main() {
    const world = await loadWorld();
    const canvas = document.getElementById("c");
    const select = document.getElementById("preset");
    const img = document.getElementById("orig");
    const painted = document.getElementById("painted");
    const pane = document.getElementById("pane");
    const split = document.getElementById("split");
    const noPainting = document.getElementById("no-painting");
    const readout = document.getElementById("readout");
    const origCap = document.getElementById("orig-cap");
    const cam = readAddress(world);
    let renderer;
    renderer = createRenderer(canvas, world, (m) => problem(m));
    let bar = 50;
    state = { world, cam, shown: () => shown, bar: () => bar, renderer: () => renderer };
    select.append(new Option("Custom view", ""));
    world.presets.forEach((p, i) => {
      select.append(new Option(p.label, String(i)));
    });
    const matching = () => world.presets.findIndex(
      (p) => Math.abs(p.pan - cam.pan) < 0.05 && Math.abs(p.tilt - cam.tilt) < 0.05 && Math.abs(p.fov - cam.fov) < 0.05
    );
    let shown = Math.max(0, matching());
    img.addEventListener("error", () => problem(`the original picture ${img.src} did not load`));
    const sheet = new Image();
    let sheetReady = false;
    sheet.addEventListener("load", () => {
      sheetReady = true;
      sync();
    });
    sheet.addEventListener("error", () => problem(`the aspiration sheet ${sheet.src} did not load`));
    sheet.src = SHEET;
    const paint = (direction) => {
      const r = panelRect(direction);
      pane.classList.toggle("bare", !r);
      if (!r || !sheetReady) return;
      painted.width = 960;
      painted.height = 540;
      const g = painted.getContext("2d");
      if (!g) return problem("the painting canvas has no 2d context");
      g.imageSmoothingQuality = "high";
      g.drawImage(sheet, r.x, r.y, r.w, r.h, 0, 0, 960, 540);
    };
    const setBar = (pct) => {
      bar = Math.min(100, Math.max(0, pct));
      pane.style.setProperty("--bar", `${bar}%`);
      split.setAttribute("aria-valuenow", String(Math.round(bar)));
    };
    const dragTo = (e) => {
      const r = pane.getBoundingClientRect();
      setBar((e.clientX - r.left) / r.width * 100);
    };
    const holdsSplit = (id) => {
      try {
        return split.hasPointerCapture(id);
      } catch (e) {
        problem("the slider could not tell whether it holds the pointer", e);
        return false;
      }
    };
    split.addEventListener(
      "pointerdown",
      guard("slider pointerdown", (e) => {
        capture(split, e.pointerId, "slider");
        dragTo(e);
      })
    );
    split.addEventListener(
      "pointermove",
      guard("slider pointermove", (e) => {
        if (holdsSplit(e.pointerId)) dragTo(e);
      })
    );
    split.addEventListener(
      "keydown",
      guard("slider key", (e) => {
        const step = e.shiftKey ? 10 : 2;
        if (e.key === "ArrowLeft") setBar(bar - step);
        else if (e.key === "ArrowRight") setBar(bar + step);
        else if (e.key === "Home") setBar(0);
        else if (e.key === "End") setBar(100);
        else return;
        e.preventDefault();
      })
    );
    setBar(50);
    let queued = false;
    const frame = () => {
      queued = false;
      try {
        renderer.draw(cam);
        window.__ready = "ready";
      } catch (e) {
        problem("drawing the live view failed", e);
      }
    };
    const redraw = () => {
      if (!queued) {
        queued = true;
        requestAnimationFrame(frame);
      }
    };
    let addressTimer = 0;
    const writeAddress = () => {
      if (addressTimer) return;
      addressTimer = window.setTimeout(() => {
        addressTimer = 0;
        try {
          history.replaceState(null, "", `#pan=${r1(cam.pan)}&tilt=${r1(cam.tilt)}&fov=${r1(cam.fov)}`);
        } catch (e) {
          problem("the address could not be updated to follow the view", e);
        }
      }, 250);
    };
    const sync = () => {
      const m = matching();
      if (m >= 0) shown = m;
      select.value = m >= 0 ? String(m) : "";
      const p = world.presets[shown];
      if (!img.src.endsWith(p.picture)) img.src = p.picture;
      paint(p.direction);
      noPainting.hidden = panelRect(p.direction) !== null;
      origCap.textContent = `Originals, ${p.label}: pan ${p.pan}, tilt ${p.tilt}, HFOV ${p.fov}${m >= 0 ? "" : " (the live view has moved from it)"}`;
      readout.textContent = `pan ${r1(cam.pan)}\xB0  tilt ${r1(cam.tilt)}\xB0  HFOV ${r1(cam.fov)}\xB0`;
      writeAddress();
    };
    const change = () => {
      redraw();
      sync();
    };
    select.addEventListener("change", () => {
      const p = world.presets[Number(select.value)];
      if (!p) return;
      cam.pan = p.pan;
      cam.tilt = p.tilt;
      cam.fov = p.fov;
      change();
    });
    const resize = () => {
      const w = Math.min(1920, Math.round(canvas.clientWidth * Math.min(devicePixelRatio, 2)));
      if (w < 16) return;
      renderer.resize(w, Math.round(w * 9 / 16));
      redraw();
    };
    new ResizeObserver(resize).observe(canvas);
    const pointers = /* @__PURE__ */ new Map();
    let pinch = 0;
    const forget = () => {
      pointers.clear();
      pinch = 0;
    };
    const twoApart = () => {
      const [a, b] = [...pointers.values()];
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    canvas.addEventListener(
      "pointerdown",
      guard(
        "canvas pointerdown",
        (e) => {
          if (pointers.size >= 2) forget();
          capture(canvas, e.pointerId, "canvas");
          pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (pointers.size === 2) pinch = twoApart();
        },
        forget
      )
    );
    canvas.addEventListener(
      "pointermove",
      guard(
        "canvas pointermove",
        (e) => {
          const p = pointers.get(e.pointerId);
          if (!p) return;
          if (pointers.size === 1) {
            const k = cam.fov / canvas.clientWidth;
            cam.pan = wrap(cam.pan - (e.clientX - p.x) * k);
            cam.tilt = Math.min(89, Math.max(-89, cam.tilt + (e.clientY - p.y) * k));
          }
          p.x = e.clientX;
          p.y = e.clientY;
          if (pointers.size === 2) {
            const d = twoApart();
            if (pinch > 0 && d > 0) cam.fov = clampFov(cam.fov * pinch / d);
            pinch = d;
          }
          change();
        },
        forget
      )
    );
    const up = guard(
      "canvas pointerup",
      (e) => {
        pointers.delete(e.pointerId);
        pinch = 0;
        if (pointers.size === 2) pinch = twoApart();
      },
      forget
    );
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);
    canvas.addEventListener("lostpointercapture", up);
    addEventListener("blur", forget);
    canvas.addEventListener(
      "wheel",
      guard("wheel", (e) => {
        e.preventDefault();
        cam.fov = clampFov(cam.fov * Math.exp(e.deltaY * 1e-3));
        change();
      }),
      { passive: false }
    );
    addEventListener(
      "hashchange",
      guard("hashchange", () => {
        Object.assign(cam, readAddress(world));
        change();
      })
    );
    window.coastal = { cam, redraw, presets: world.presets };
    sync();
    resize();
    redraw();
  }
  main().catch((e) => problem("the coastal page could not start", e));
})();
//# sourceMappingURL=main.js.map
