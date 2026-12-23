// The Eye's near grass as an instanced draw (crates/arising/src/blades.wgsl): one instance is a world cell, its blades are
// the vertices. Rings of cells, Landfall's (populations.ts RINGS, cells of 0.16 m x 2^k): the cell doubles as the distance
// does, each ring's blades come in over the last fifth of the one before, and a blade is whole at 6 pixels on screen,
// gone at 3. Which cells are listed is the view's wedge on the ground; the blade's own rank thins the rest.
import { clearance, columns, du, r0 as radius0, rings as ringCount, sea } from './radial.js';

const CELL0 = 0.16;
const ENDS = [3, 6, 12, 24, 48, 64, 128, 256, 512, 1024];
const SEGS = [3, 2, 1, 1, 1, 1, 1, 1, 1, 1];
const DENSITY = 195 * 3.2; // blades a square metre (populations.ts GRASS_DENSITY)
const PX_REF = 0.00104;
const FAR_PX_M = 0.02;
const TUFT = 3;
// A cell lists what the shader keeps of it: 0.5 blades a pixel of the ground it faces (PIXEL_BLADES), the ground's
// foreshortening read from its normal against the way to the eye. The most-facing of 9 roots in the cell, and a margin
// over it, bound the cell, so the listing never lists fewer blades than the shader keeps.
const FACING_FROM = 3; // rings 0 to 2 are under 12 m: every cell keeps its ring's slots
const FACING_MARGIN = 1.2;
const FAR_PX_M2 = 0.02;
const FACING_REF = 0.25;
export const FORMAT = 'depth32float';

/** How much the ground at (x, z) metres from the Eye faces it (the shader's `facing`: the ground's normal against the
 * way to the eye), 0 under the sea. The polar height grid read as terrainSurface reads it. */
function facingAt(heights, x, z, eye, logarithmic) {
  const r = Math.max(Math.hypot(x, z), 1e-3);
  const dx = x / r;
  const dz = z / r;
  const i = Math.min(ringCount - 1, Math.floor(Math.log1p(r / radius0) / du));
  const column = Math.atan2(-dz, dx) / du;
  const c0 = ((Math.floor(column) % columns) + columns) % columns;
  const c1 = (c0 + 1) % columns;
  const w = column - Math.floor(column);
  const at = (row, c) => heights[row * columns + c];
  const lerp = (p, q, u) => p + (q - p) * u;
  const h0 = lerp(at(i, c0), at(i, c1), w);
  const h1 = lerp(at(i + 1, c0), at(i + 1, c1), w);
  const lo = radius0 * Math.expm1(i * du);
  const hi = radius0 * Math.expm1((i + 1) * du);
  const t =
    r <= lo ? 0 : r >= hi ? 1 : logarithmic ? Math.log((r + radius0) / (lo + radius0)) / du : (r - lo) / (hi - lo);
  const h = lerp(h0, h1, Math.min(1, Math.max(0, t)));
  if (h <= sea) return 0;
  const radial = (h1 - h0) / (logarithmic ? du * (r + radius0) : hi - lo);
  const angular = lerp(at(i, c1) - at(i, c0), at(i + 1, c1) - at(i + 1, c0), t) / (du * r);
  const gx = radial * dx + angular * dz;
  const gz = radial * dz - angular * dx;
  const hg = h - eye;
  // n = (-gx, 1, -gz) / |n|, towards the eye (-x, -hg, -z) / |.|
  const dot = (gx * x - hg + gz * z) / (Math.hypot(gx, 1, gz) * Math.hypot(x, hg, z));
  return Math.min(1, Math.max(0, dot));
}

// populations.ts meadowCount, at distance d for a pixel of px radians
const count = (d, px) => {
  const f = d * px;
  return 1 / (1 + Math.max(0, f - 6 * PX_REF) / (5 * PX_REF)) / (1 + Math.max(0, f - FAR_PX_M) / FAR_PX_M);
};

/** The rings and the cells a view lists. `view` is the camera as the kernel gives it (four rows of four: forward,
 * right and up per pixel, then the centre and lens). */
export function listCells(view, grass, terrain) {
  if (!terrain) throw new Error('listCells: give the terrain (setTerrain) before listing the blades.');
  const [fx, fy, fz] = view.slice(0, 3);
  const px = Math.hypot(view[4], view[5], view[6]);
  const focal = 1 / px;
  const [cx, cy, mode] = view.slice(12, 15);
  const bearing = Math.atan2(fx, fz);
  const tilt = Math.asin(Math.max(-1, Math.min(1, fy)));
  const corner = Math.hypot(cx, cy) / focal;
  const half = mode === 0 ? Math.atan(corner) : mode === 1 ? 2 * Math.atan(corner / 2) : corner;
  // canvas is a longitude/latitude map: a pixel's azimuth is the centre's plus its offset, whatever the tilt
  const canvas = mode > 2.5;
  const all = canvas ? cx * px >= Math.PI : Math.abs(tilt) + half >= Math.PI / 2;
  const spread = all ? Math.PI : canvas ? cx * px : Math.asin(Math.min(1, Math.sin(half) / Math.cos(tilt)));
  // a blade is gone at a third of its length in pixels: drawn_'s own ratio reads the stand's mean height (BLADE_PX 3)
  const reach = Math.min(ENDS.at(-1), (0.5 * (grass[0] + grass[1])) / (3 * px)) * 1.001;
  // the earlier, looser reach (the tallest blade) and slots, counted only to report what the exact ones cut
  const reachOld = Math.min(ENDS.at(-1), grass[1] / (3 * px));
  const rings = [];
  const cells = [];
  const smooth = (a, b, x) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  // a flat ground's pixels in a ring (the eye about 1.7 m up): the wedge's azimuth times height over distance squared
  const pixelsOf = (a, b) => (2 * spread * 1.7 * (1 / a - 1 / b)) / (px * px);
  const report = [];
  const allGroups = [];
  const logarithmic = view[16] > 0.5;
  const eyeHeight = terrain.heights[0] + clearance;
  // the shader's own keep at distance d (the ring's bands included) on ground that faces the eye by `facing`
  const bandsAt = (k, d) =>
    (k > 0 ? smooth(0.8 * ENDS[k - 1], ENDS[k - 1], d) : 1) *
    (k < ENDS.length - 1 ? 1 - smooth(0.8 * ENDS[k], ENDS[k], d) : 1);
  const keepAt = (k, d, facing) => {
    const f = d * px;
    const by = 1 + (Math.min(1, Math.max(0.1, facing / FACING_REF)) - 1) * smooth(FAR_PX_M2, 2 * FAR_PX_M2, f);
    return bandsAt(k, d) * Math.min(count(d, px) * by, (0.5 * Math.max(facing, 0.02)) / (DENSITY * f * f));
  };
  // the slots a cell needs: the keep, at the most-facing of 9 roots in it, over the distances the cell spans
  const cellSlots = (i, j, size, nearest, farthest, near, k, most, ringSlots) => {
    let facing = 0;
    for (let b = 0; b < 3; b++)
      for (let a = 0; a < 3; a++)
        facing = Math.max(
          facing,
          facingAt(terrain.heights, (i + a / 2) * size, (j + b / 2) * size, eyeHeight, logarithmic),
        );
    if (facing <= 0) return 0;
    facing = Math.min(1, facing * FACING_MARGIN);
    let keep = 0;
    const lo = Math.max(nearest, near, 0.01);
    const hi = Math.max(farthest, lo);
    for (let n = 0; n <= 6; n++) keep = Math.max(keep, keepAt(k, lo + ((hi - lo) * n) / 6, facing));
    return Math.min(ringSlots, TUFT * Math.ceil((most * Math.min(1, keep * 1.02)) / TUFT));
  };
  let from = 0;
  for (let k = 0; k < ENDS.length && from < reach; k++) {
    const end = Math.min(ENDS[k], reach);
    const size = CELL0 * 2 ** k;
    const near = k > 0 ? 0.8 * ENDS[k - 1] : 0;
    // the cell's most blades, in tufts; the draw lists the share the ring's near edge keeps
    const most = TUFT * Math.ceil((DENSITY * size * size) / TUFT);
    const edge = Math.max(near, 0.1);
    const thin = Math.min(1, (0.5 * 1) / Math.max(DENSITY * count(edge, px) * (edge * px) ** 2, 1e-9));
    const slotsOld = Math.min(most, TUFT * Math.ceil((most * count(edge, px) * thin) / TUFT) + TUFT);
    // the most a slot's rank can be under, over the ring: the share listed (and thinned, facing the eye) times the
    // ring's own bands, the largest of 48 distances with 2% over (the shader's keep, at facing 1)
    let share = 0;
    const last = Math.max(end, near + 1e-3);
    for (let n = 0; n <= 48; n++) {
      const d = Math.max(0.01, near + ((last - near) * n) / 48);
      const bands =
        (k > 0 ? smooth(0.8 * ENDS[k - 1], ENDS[k - 1], d) : 1) *
        (k < ENDS.length - 1 ? 1 - smooth(0.8 * ENDS[k], ENDS[k], d) : 1);
      share = Math.max(share, bands * Math.min(count(d, px), 0.5 / (DENSITY * (d * px) ** 2)));
    }
    const slots = Math.min(most, TUFT * Math.ceil((most * Math.min(1, share * 1.02)) / TUFT));
    const first = cells.length / 4;
    const lo = Math.floor(-last / size) - 1;
    const hi = Math.ceil(last / size) + 1;
    const lo0 = Math.floor(-Math.min(ENDS[k], reachOld * 1.25) / size) - 1;
    const hi0 = Math.ceil(Math.min(ENDS[k], reachOld * 1.25) / size) + 1;
    let before = 0;
    const mine = [];
    for (let j = Math.min(lo, lo0); j <= Math.max(hi, hi0); j++) {
      for (let i = Math.min(lo, lo0); i <= Math.max(hi, hi0); i++) {
        const x = (i + 0.5) * size;
        const z = (j + 0.5) * size;
        const d = Math.hypot(x, z);
        const slack = 0.75 * size * Math.SQRT2 + 1;
        const endOld = Math.min(ENDS[k], reachOld * 1.25);
        const wedge = (() => {
          if (all || d <= 3 * size) return true;
          let off = Math.abs(Math.atan2(x, z) - bearing);
          off = Math.min(off, 2 * Math.PI - off);
          return off <= spread + Math.asin(Math.min(1, slack / d));
        })();
        if (!wedge) continue;
        if (!(d - slack > endOld || d + slack < near)) before++;
        // the cell holds roots in [i, i+1) cells, and a root may stray 6 mm: its nearest and its farthest point
        const gap = (a) => Math.max(0, a * size, -(a + 1) * size);
        const reachX = Math.max(Math.abs(i * size), Math.abs((i + 1) * size));
        const reachZ = Math.max(Math.abs(j * size), Math.abs((j + 1) * size));
        const nearest = Math.hypot(gap(i), gap(j)) - 0.01;
        const farthest = Math.hypot(reachX, reachZ) + 0.01;
        if (nearest >= end || farthest <= near) continue;
        // rings 0 to 2 are near, small and facing the eye whatever the ground: they keep the ring's slots
        const need = k < FACING_FROM ? slots : cellSlots(i, j, size, nearest, farthest, near, k, most, slots);
        if (need > 0) mine.push({ i, j, need });
      }
    }
    // the cells that need the same slots draw together: buckets of 3, 6, 12, ... up to the ring's own
    const groups = [];
    const bucket = (n) => Math.min(slots, TUFT * 2 ** Math.ceil(Math.log2(n / TUFT)));
    mine.sort((a, b) => bucket(a.need) - bucket(b.need));
    for (const c of mine) {
      const s = bucket(c.need);
      if (!groups.length || groups.at(-1).slots !== s)
        groups.push({ ring: k, first: cells.length / 4, count: 0, slots: s, segs: SEGS[k] });
      groups.at(-1).count++;
      cells.push(c.i, c.j, k, 0);
    }
    allGroups.push(...groups);
    const count1 = cells.length / 4 - first;
    rings.push({ first, count: count1, segs: SEGS[k], slots, most, size, near, end });
    const blades = groups.reduce((n, g) => n + g.count * g.slots, 0);
    const cutA = Math.max(0, before - count1) * slotsOld;
    const cutB = count1 * (slotsOld - slots);
    const verts = (2 * SEGS[k] - 1) * 3;
    const pixels = pixelsOf(Math.max(near, 0.5), Math.max(end, near + 1e-3));
    report.push(
      `ring ${k}: ${near.toFixed(1)}-${end.toFixed(1)} m, ${count1} cells, ${slots} slots, ${blades} blades, ${blades * verts} vertices; cut ${cutA} by reach (a), ${cutB} by rank (b); ~${Math.round(pixels)} pixels of flat ground (c)`,
    );
    from = end;
  }
  // per ring: (cell, near, end, slots), (segs, most, in from, in to), (out from, out to)
  const table = new Float32Array(144);
  rings.forEach((r, k) => {
    const next = rings[k + 1];
    table.set(
      [r.size, r.near, r.end, r.slots, r.segs, r.most, 0, 0, k ? 0.8 * ENDS[k - 1] : 0, k ? ENDS[k - 1] : 0, 0, 0],
      12 * k,
    );
    if (next) table.set([0.8 * ENDS[k], ENDS[k]], 12 * k + 10);
  });
  return { rings, groups: allGroups, cells: new Float32Array(cells), table, report };
}

/** The blades' pass: build its pipelines once (a shader that does not compile throws, with its messages), then
 * `set` what a picture needs and `encode` into the picture's pass. `grid` is the terrain's height buffer. */
export async function createBlades(device, code, grid, formats, rendererStats) {
  /** The pipelines of one shader, by target format (a shader that does not compile throws, with its messages). */
  async function build(label, source) {
    const module = device.createShaderModule({ label, code: source });
    const info = await module.getCompilationInfo();
    const errors = info.messages.filter(({ type }) => type === 'error');
    if (errors.length)
      throw new Error(
        errors.map(({ lineNum, linePos, message }) => `Blades WGSL ${lineNum}:${linePos}: ${message}`).join('\n'),
      );
    const pipelines = new Map();
    for (const format of formats) {
      pipelines.set(
        format,
        await device.createRenderPipelineAsync({
          label: `${label} ${format}`,
          layout: 'auto',
          vertex: {
            module,
            entryPoint: 'blade_vs',
            buffers: [
              {
                arrayStride: 16,
                stepMode: 'instance',
                attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x4' }],
              },
            ],
          },
          fragment: { module, entryPoint: 'blade_fs', targets: [{ format }] },
          primitive: { cullMode: 'none' },
          depthStencil: { format: FORMAT, depthWriteEnabled: true, depthCompare: 'less' },
        }),
      );
      rendererStats.pipelineBuilds++;
    }
    return pipelines;
  }
  // The shaders this pass can draw: the page's own, and a bench's variants (addVariant), each with its own bind groups.
  const shaders = new Map([['', { pipelines: await build('Arising blades', code), groups: new Map() }]]);
  let shader = shaders.get('');
  let ringShare = 1;
  const uniform = (size) =>
    device.createBuffer({ label: 'Arising blades', size, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const ringBuffer = uniform(36 * 16);
  let buffers = null;
  let instances = null;
  let instanceBytes = 0;
  let listed = { rings: [], groups: [] };
  let terrain = null;
  let key = '';
  const stats = {
    report: [],
    blades: 0,
    instances: 0,
    rings: 0,
    vertices: 0,
    drawnInstances: 0,
    drawnVertices: 0,
    drawnRings: 0,
  };

  /** The terrain's packed grid (radial.js packGrid): the listing reads the ground's heights from it. */
  function setTerrain(packed) {
    terrain = { heights: packed.subarray(0, columns * (ringCount + 1)) };
    key = '';
  }

  function set(values, lengths) {
    if (lengths.length !== 4) throw new Error(`Blades: expected 4 value blocks, got ${lengths.length}.`);
    if (!buffers) {
      buffers = [...lengths].map((n) => uniform(n * 4));
      rendererStats.liveAllocations += buffers.length + 1;
    }
    let at = 0;
    lengths.forEach((n, i) => {
      device.queue.writeBuffer(buffers[i], 0, values, at, n);
      at += n;
    });
    const view = values.subarray(0, 24);
    const next = `${Array.from(view.subarray(0, 16)).join()}/${view[18]}/${view[19]}`;
    if (next === key) return;
    key = next;
    listed = listCells(view, [view[18], view[19]], terrain);
    if (listed.cells.byteLength > instanceBytes) {
      instances?.destroy();
      instanceBytes = Math.max(listed.cells.byteLength, 1024) * 2;
      instances = device.createBuffer({
        label: 'Arising blade cells',
        size: instanceBytes,
        usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
      });
    }
    device.queue.writeBuffer(instances, 0, listed.cells);
    device.queue.writeBuffer(ringBuffer, 0, listed.table);
    stats.report = listed.report;
    stats.instances = listed.cells.length / 4;
    stats.rings = listed.rings.length;
    stats.blades = listed.groups.reduce((n, r) => n + r.count * r.slots, 0);
    stats.vertices = listed.groups.reduce((n, r) => n + r.count * r.slots * (2 * r.segs - 1) * 3, 0);
  }

  function encode(pass, format) {
    if (!buffers || !instances) throw new Error('Blades: set the picture before drawing it.');
    const pipeline = shader.pipelines.get(format);
    let group = shader.groups.get(format);
    if (!group) {
      const entries = [
        { binding: 0, resource: { buffer: buffers[0] } },
        { binding: 1, resource: { buffer: grid } },
        { binding: 2, resource: { buffer: buffers[1] } },
        { binding: 3, resource: { buffer: buffers[2] } },
        { binding: 4, resource: { buffer: buffers[3] } },
        { binding: 5, resource: { buffer: ringBuffer } },
      ];
      group = device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries });
      shader.groups.set(format, group);
    }
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, group);
    pass.setVertexBuffer(0, instances);
    // a bench may draw only the nearest rings (ringShare under 1)
    const shown = Math.max(1, Math.ceil(listed.rings.length * ringShare));
    const rings = listed.groups.filter((g) => g.ring < shown);
    stats.drawnRings = Math.min(shown, listed.rings.length);
    stats.drawnInstances = 0;
    stats.drawnVertices = 0;
    for (const r of rings) {
      if (!r.count || !r.slots) continue;
      pass.draw(r.slots * (2 * r.segs - 1) * 3, r.count, 0, r.first);
      stats.drawnInstances += r.count;
      stats.drawnVertices += r.count * r.slots * (2 * r.segs - 1) * 3;
    }
  }

  /** Bench only: build another shader for this pass (before any timing); `use` swaps to it. */
  async function addVariant(name, source) {
    if (!name || shaders.has(name))
      throw new Error(
        `Blades.addVariant: the name ${JSON.stringify(name)} is empty or taken. Give each variant its own name.`,
      );
    shaders.set(name, { pipelines: await build(`Arising blades ${name}`, source), groups: new Map() });
  }
  function use(name) {
    const next = shaders.get(name);
    if (!next) throw new Error(`Blades.use: no variant named ${JSON.stringify(name)}. Add it with addVariant first.`);
    shader = next;
  }
  /** Bench only: draw the nearest share (0 to 1) of the rings by distance. */
  function limitRings(share) {
    if (!(share > 0 && share <= 1)) throw new Error(`Blades.limitRings: ${share} is not a share above 0 and up to 1.`);
    ringShare = share;
  }

  function destroy() {
    for (const b of buffers ?? []) b.destroy();
    instances?.destroy();
    ringBuffer.destroy();
  }
  return { set, setTerrain, encode, destroy, stats, addVariant, use, limitRings };
}
