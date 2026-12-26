// The person: the Human Form explorer's body (MakeHuman's, CC0), posed by its rig and drawn as ink with a given outline.
// A body.bin (docs/phylomorph's for the pages, scripts/phylomorph-body's for Arising) holds what the explorer knows and the scene needs: the default body at rest (the skin, and the
// clothes over it), the skin weights, each point's part of the body, the rig, every labelled pose and every route between
// two of them as the explorer plays it (scripts/phylomorph-body.ts bakes Arising's). Here a pose is read at a time (a pose, or a
// frame of a route between two), the bones are placed (fk), the skin and the clothes are skinned (dual quaternions, as the
// explorer's shader does) and seen from the front, and each region (the trunk with the head, each arm with its hand, each
// leg with its foot) gives drops, since the body's regions only touch.
import { type Drop, drop, type Point, type Mesh as Surface } from '../ink/index.ts';

/** the body's regions, as body.bin names them (the bake decides each point's): they only touch one another */
export type Region = 'trunk' | 'lower limb.L' | 'lower limb.R' | 'upper limb.L' | 'upper limb.R';
/** the order body.bin numbers them in (readBody refuses a file that says otherwise) */
export const REGIONS: readonly Region[] = ['trunk', 'lower limb.L', 'lower limb.R', 'upper limb.L', 'upper limb.R'];
export type Layer = 'skin' | 'clothes' | 'bones';
/** Human Form's light from above and a little to the left. */
export const BODY_KEY = { direction: [-0.38, 0.78, 0.5] as const };

interface Header {
  fps: number;
  bones: string[];
  parents: number[];
  regions: Region[];
  nbody: number;
  ncloth: number;
  labels: Record<string, string>;
  poses: string[];
  routes: Record<string, number>;
  moving: number[];
  /** the ages (years) the body was baked at besides its own, and its own; each has the blocks age:<years>:pos and :joints */
  ages?: number[];
  ageDefault?: number;
  ageStep?: number;
  blocks: { name: string; type: string; off: number; n: number }[];
}
interface Mesh {
  /** rest places, 3 each */
  pos: Float32Array;
  skinI: Uint8Array;
  skinW: Uint8Array;
  /** each point's region */
  region: Uint8Array;
  /** each point's share of the surface, as a radius (metres) */
  size: Float32Array;
  /** rest-space displacement at the top of an in-breath, in 10 µm units */
  breath?: Int16Array;
  /** each point's part in the face, 4 each: how much it is a socket, a brow and a lip (0 to 255), and what it is
      (0 skin, 1 an eye, 4 inside the mouth); a body baked without its face has none */
  face?: Uint8Array;
}
export type Bones = Mesh & { tri: Uint16Array };
export interface BoneFile {
  format: string;
  body: { triangles: number; tri_sha256_16: string };
  quant: { lo: number[]; hi: number[] };
  positions: string;
  indices: string;
  bones: { at: Record<string, { joint: string; v: [number, number]; t: [number, number] }> }[];
}
export interface Body {
  h: Header;
  rest: Float32Array;
  tail: Float32Array;
  still: Int16Array;
  skin: Mesh;
  clothes: Mesh;
  triangles: Uint16Array;
  /** the garments' triangles, into the clothes' points (empty in a body file baked before they were kept) */
  clothTriangles: Uint16Array;
  fits: Record<'skin' | 'clothes', Map<string, Int16Array>>;
  /** the clips: a run of frames each, places (3 each) and the moving bones' turns (4 each, ×32767); 'poses' holds the
      labelled poses, one frame each, and 'a>b' the route from a to b */
  clips: Map<string, { p: Float32Array; q: Int16Array; n: number }>;
  /** the standing height, for the scene's unit */
  height: number;
  bone: Record<string, number>;
  /** the body at the ages baked beside its own: each one's skin and joints as moves from the default body's */
  ages: { years: number; pos: Int16Array; joints: Float32Array }[];
  /** the years of the default body */
  years: number;
  /** what the root's place is moved by at this age (the poses were baked at the default body's) */
  lift: [number, number, number];
}

/** The drawable surface of a layer. Older bakes may only have clothes as drops. */
export function meshOf(body: Body, layer: Layer, bones?: Bones): 'skin' | 'clothes' | Bones | undefined {
  if (layer === 'bones') return bones;
  return layer === 'skin' || body.clothTriangles.length ? layer : undefined;
}

/** Each point receives one third of the area of every triangle that meets it. */
function measureSurface(m: Mesh, tri: Uint16Array): void {
  const P = m.pos;
  for (let t = 0; t + 2 < tri.length; t += 3) {
    const a = (tri[t] ?? 0) * 3;
    const b = (tri[t + 1] ?? 0) * 3;
    const c = (tri[t + 2] ?? 0) * 3;
    const ux = (P[b] ?? 0) - (P[a] ?? 0);
    const uy = (P[b + 1] ?? 0) - (P[a + 1] ?? 0);
    const uz = (P[b + 2] ?? 0) - (P[a + 2] ?? 0);
    const vx = (P[c] ?? 0) - (P[a] ?? 0);
    const vy = (P[c + 1] ?? 0) - (P[a + 1] ?? 0);
    const vz = (P[c + 2] ?? 0) - (P[a + 2] ?? 0);
    const area = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 6;
    for (const v of [a / 3, b / 3, c / 3]) m.size[v] = (m.size[v] ?? 0) + area;
  }
  for (let i = 0; i < m.size.length; i++) m.size[i] = Math.sqrt(m.size[i] ?? 0);
}

async function fetchBones(): Promise<BoneFile> {
  const response = await fetch('../human-form/bones.json');
  if (!response.ok) throw new Error(`Bone file returned ${response.status}`);
  return (await response.json()) as BoneFile;
}
/** The fitted anatomy the Human Form explorer loads, with one rigid joint per piece. */
export async function loadBones(body: Body, file?: BoneFile): Promise<Bones> {
  const d = file ?? (await fetchBones());
  // (a body baked with its face has the eyes' triangles after its own)
  const T = body.triangles.subarray(0, d.body.triangles * 3);
  if (d.format !== 'bell-bones 1' || d.body.triangles * 3 !== T.length)
    throw new Error('The bones were fitted to a different body');
  const bytes = new Uint8Array(T.buffer as ArrayBuffer, T.byteOffset, T.byteLength);
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const prefix = Array.from(hash.subarray(0, 8), (c) => c.toString(16).padStart(2, '0')).join('');
  if (prefix !== d.body.tri_sha256_16) throw new Error('The bones were fitted to a different body');
  const u16 = (encoded: string): Uint16Array =>
    new Uint16Array(Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0)).buffer);
  const p = u16(d.positions);
  const ix = u16(d.indices);
  const n = p.length / 3;
  const m: Bones = {
    pos: new Float32Array(p.length),
    skinI: new Uint8Array(n * 4),
    skinW: new Uint8Array(n * 4),
    region: new Uint8Array(n),
    size: new Float32Array(n),
    tri: new Uint16Array(ix.length),
  };
  const { lo, hi } = d.quant;
  const spans = hi.map((x, i) => (x - (lo[i] ?? 0)) / 65535);
  for (const b of d.bones) {
    for (const {
      joint,
      v: [v0, nv],
      t: [t0, nt],
    } of Object.values(b.at)) {
      const j = body.bone[joint];
      if (j === undefined) throw new Error(`Missing joint ${joint}`);
      const side = joint.slice(-2);
      const region = /^(upperleg|lowerleg|foot|toe)/.test(joint)
        ? `lower limb${side}`
        : /^(upperarm|lowerarm|wrist|finger|thumb)/.test(joint)
          ? `upper limb${side}`
          : 'trunk';
      for (let v = v0; v < v0 + nv; v++) {
        m.skinI[v * 4] = j;
        m.skinW[v * 4] = 255;
        m.region[v] = Math.max(0, REGIONS.indexOf(region as Region));
        for (let c = 0; c < 3; c++) {
          const i = v * 3 + c;
          m.pos[i] = (body.rest[j * 3 + c] ?? 0) + (lo[c] ?? 0) + (p[i] ?? 0) * (spans[c] ?? 0);
        }
      }
      for (let t = t0 * 3; t < (t0 + nt) * 3; t++) m.tri[t] = v0 + (ix[t] ?? 0);
    }
  }
  measureSurface(m, m.tri);
  return m;
}

export function readBody(buf: ArrayBuffer): Body {
  const hl = new DataView(buf).getUint32(0, true);
  const h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl)).replace(/\0+$/, '')) as Header;
  if (h.regions.join() !== REGIONS.join()) throw new Error(`body.bin's regions are ${h.regions.join(', ')}`);
  const base = 4 + hl;
  const get = (name: string): ArrayBufferView => {
    const b = h.blocks.find((x) => x.name === name);
    if (!b) throw new Error(`body.bin has no ${name}`);
    const at = base + b.off;
    if (b.type === 'f32') return new Float32Array(buf, at, b.n / 4);
    if (b.type === 'i16') return new Int16Array(buf, at, b.n / 2);
    if (b.type === 'u16') return new Uint16Array(buf, at, b.n / 2);
    return new Uint8Array(buf, at, b.n);
  };
  const tri = get('tri') as Uint16Array;
  const mesh = (pos: Float32Array, skinI: Uint8Array, skinW: Uint8Array, region: Uint8Array): Mesh => ({
    pos,
    skinI,
    skinW,
    region,
    size: new Float32Array(pos.length / 3),
  });
  const skin = mesh(
    get('pos') as Float32Array,
    get('skin_i') as Uint8Array,
    get('skin_w') as Uint8Array,
    get('region') as Uint8Array,
  );
  const P = skin.pos;
  measureSurface(skin, tri);
  const clothes = mesh(
    get('cloth_pos') as Float32Array,
    get('cloth_i') as Uint8Array,
    get('cloth_w') as Uint8Array,
    get('cloth_region') as Uint8Array,
  );
  // a cloth point's share: the mean skin point's (the garment is the skin's quads, lifted)
  let mean = 0;
  for (let i = 0; i < h.nbody; i++) mean += (skin.size[i] ?? 0) / h.nbody;
  clothes.size.fill(mean * 1.15);
  const has = (name: string): boolean => h.blocks.some((b) => b.name === name);
  if (has('breath')) skin.breath = get('breath') as Int16Array;
  if (has('face')) skin.face = get('face') as Uint8Array;
  if (has('cloth_breath')) clothes.breath = get('cloth_breath') as Int16Array;
  const fits = { skin: new Map<string, Int16Array>(), clothes: new Map<string, Int16Array>() };
  for (const pose of h.poses) {
    const cloth = `cloth_fit:${pose}`;
    if (has(cloth)) fits.clothes.set(pose, get(cloth) as Int16Array);
    const skinFit = `skin_fit:${pose}`;
    if (has(`${skinFit}:points`)) {
      const points = get(`${skinFit}:points`) as Uint16Array;
      const moves = get(`${skinFit}:moves`) as Int16Array;
      const fit = new Int16Array(skin.pos.length);
      points.forEach((v, i) => {
        fit.set(moves.subarray(i * 3, i * 3 + 3), v * 3);
      });
      fits.skin.set(pose, fit);
    }
  }
  const clips = new Map<string, { p: Float32Array; q: Int16Array; n: number }>();
  const clip = (block: string, key: string): void => {
    const p = get(`${block}:p`) as Float32Array;
    clips.set(key, { p, q: get(`${block}:q`) as Int16Array, n: p.length / 3 });
  };
  clip('poses', 'poses');
  for (const k of Object.keys(h.routes)) clip(`route:${k}`, k);
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 1; i < P.length; i += 3) {
    lo = Math.min(lo, P[i] ?? 0);
    hi = Math.max(hi, P[i] ?? 0);
  }
  return {
    h,
    rest: get('rest') as Float32Array,
    tail: get('tail') as Float32Array,
    still: get('still') as Int16Array,
    skin,
    clothes,
    triangles: tri,
    clothTriangles: has('cloth_tri') ? (get('cloth_tri') as Uint16Array) : new Uint16Array(0),
    fits,
    clips,
    height: hi - lo,
    bone: Object.fromEntries(h.bones.map((b, i) => [b, i])),
    ages: (h.ages ?? []).map((years) => ({
      years,
      pos: get(`age:${years}:pos`) as Int16Array,
      joints: get(`age:${years}:joints`) as Float32Array,
    })),
    years: h.ageDefault ?? 30,
    lift: [0, 0, 0],
  };
}

/** the skin's size at an age, kept: a body's points' shares are measured once for each age baked */
const sizes = new WeakMap<Body, Map<number, Float32Array>>();

/** The body at an age in years: the two nearest ages baked (the default's own included) blended, skin and joints alike. The body's
 * own shape changes (MakeHuman's age shapes), nothing is faded. At the default age it is the body itself. */
export function atAge(body: Body, years: number): Body {
  const nodes = [...body.ages.map((a) => a.years), body.years].sort((a, b) => a - b);
  const lo = nodes[0] ?? body.years;
  const hi = nodes[nodes.length - 1] ?? body.years;
  const y = Math.max(lo, Math.min(hi, years));
  if (y === body.years || body.ages.length === 0) return body;
  const below = nodes.filter((n) => n <= y).pop() ?? lo;
  const above = nodes.find((n) => n >= y) ?? hi;
  const u = above === below ? 0 : (y - below) / (above - below);
  const step = body.h.ageStep ?? 5e-5;
  const move = (n: number, k: 'pos' | 'joints'): ((i: number) => number) => {
    const a = body.ages.find((x) => x.years === n);
    if (!a) return () => 0;
    const d = a[k];
    return k === 'pos' ? (i) => (d[i] ?? 0) * step : (i) => d[i] ?? 0;
  };
  const NB = body.h.bones.length;
  const sizeAt = (n: number): Float32Array => {
    const k = sizes.get(body) ?? new Map<number, Float32Array>();
    sizes.set(body, k);
    let got = k.get(n);
    if (!got) {
      const m: Mesh = { ...body.skin, size: new Float32Array(body.skin.size.length) };
      const at = move(n, 'pos');
      m.pos = Float32Array.from(body.skin.pos, (v, i) => v + at(i));
      measureSurface(m, body.triangles);
      got = m.size;
      k.set(n, got);
    }
    return got;
  };
  const [p0, p1] = [move(below, 'pos'), move(above, 'pos')];
  const [j0, j1] = [move(below, 'joints'), move(above, 'joints')];
  const pos = Float32Array.from(body.skin.pos, (v, i) => v + p0(i) * (1 - u) + p1(i) * u);
  const rest = Float32Array.from(body.rest, (v, i) => v + j0(i) * (1 - u) + j1(i) * u);
  const tail = Float32Array.from(body.tail, (v, i) => v + j0(NB * 3 + i) * (1 - u) + j1(NB * 3 + i) * u);
  const [s0, s1] = [sizeAt(below), sizeAt(above)];
  const size = Float32Array.from(s0, (v, i) => v * (1 - u) + (s1[i] ?? 0) * u);
  const root = body.h.parents.indexOf(-1);
  const lift: [number, number, number] = [0, 1, 2].map(
    (c) => (rest[root * 3 + c] ?? 0) - (body.rest[root * 3 + c] ?? 0),
  ) as [number, number, number];
  const height = (() => {
    let a = Infinity;
    let b = -Infinity;
    for (let i = 1; i < pos.length; i += 3) {
      a = Math.min(a, pos[i] ?? 0);
      b = Math.max(b, pos[i] ?? 0);
    }
    return b - a;
  })();
  return { ...body, skin: { ...body.skin, pos, size }, rest, tail, height, lift };
}

// ---- a pose: the root's place and every bone's turn in its parent's frame
export interface Pose {
  p: [number, number, number];
  q: Float32Array;
}
/** what plays: a labelled pose, held, or the route between two */
export type Clip = { kind: 'pose'; key: string } | { kind: 'route'; from: string; to: string };
/** how many frames a clip has */
export const framesOf = (body: Body, c: Clip): number =>
  c.kind === 'pose' ? 1 : (body.clips.get(`${c.from}>${c.to}`)?.n ?? 1);
export const hasClip = (body: Body, c: Clip): boolean =>
  c.kind === 'pose' ? body.h.poses.includes(c.key) : body.clips.has(`${c.from}>${c.to}`);

interface Fit {
  from: Int16Array;
  to: Int16Array;
  amount: number;
}

/** Retain the explorer's fitted endpoints as the rig moves along a route. */
export function fitOf(body: Body, layer: 'skin' | 'clothes', clip: Clip, frame: number): Fit | undefined {
  const fits = body.fits[layer];
  const from = fits.get(clip.kind === 'pose' ? clip.key : clip.from);
  const to = clip.kind === 'pose' ? from : fits.get(clip.to);
  if (!from || !to) return undefined;
  const amount = clip.kind === 'pose' ? 0 : Math.min(1, Math.max(0, frame / Math.max(1, framesOf(body, clip) - 1)));
  return { from, to, amount };
}

/** a clip's frame k (fractional: the two frames either side, blended) */
export function poseOf(body: Body, clip: Clip, frame: number): Pose {
  const key = clip.kind === 'pose' ? 'poses' : `${clip.from}>${clip.to}`;
  const k = clip.kind === 'pose' ? Math.max(0, body.h.poses.indexOf(clip.key)) : frame;
  const r = body.clips.get(key);
  if (!r) throw new Error(`no clip ${key}`);
  const NB = body.h.bones.length;
  const q = new Float32Array(NB * 4);
  for (let i = 0; i < NB * 4; i++) q[i] = (body.still[i] ?? 0) / 32767;
  const k0 = Math.max(0, Math.min(r.n - 1, Math.floor(k)));
  const k1 = Math.min(r.n - 1, k0 + 1);
  const u = Math.max(0, Math.min(1, k - k0));
  const M = body.h.moving.length;
  body.h.moving.forEach((b, m) => {
    const a = (k0 * M + m) * 4;
    const c = (k1 * M + m) * 4;
    let dot = 0;
    for (let j = 0; j < 4; j++) dot += (r.q[a + j] ?? 0) * (r.q[c + j] ?? 0);
    const s = dot < 0 ? -1 : 1;
    let l = 0;
    for (let j = 0; j < 4; j++) {
      const v = ((r.q[a + j] ?? 0) * (1 - u) + s * (r.q[c + j] ?? 0) * u) / 32767;
      q[b * 4 + j] = v;
      l += v * v;
    }
    l = Math.sqrt(l) || 1;
    for (let j = 0; j < 4; j++) q[b * 4 + j] = (q[b * 4 + j] ?? 0) / l;
  });
  const p: [number, number, number] = [0, 0, 0];
  for (let j = 0; j < 3; j++) p[j] = (r.p[k0 * 3 + j] ?? 0) * (1 - u) + (r.p[k1 * 3 + j] ?? 0) * u;
  p[0] += body.lift[0];
  p[1] += body.lift[1];
  p[2] += body.lift[2];
  return { p, q };
}

// ---- quaternions, [x, y, z, w]
type Q = [number, number, number, number];
type V = [number, number, number];
const qrot = (q: Q, v: V): V => {
  const [x, y, z, w] = q;
  const cx = y * v[2] - z * v[1] + w * v[0];
  const cy = z * v[0] - x * v[2] + w * v[1];
  const cz = x * v[1] - y * v[0] + w * v[2];
  return [v[0] + 2 * (y * cz - z * cy), v[1] + 2 * (z * cx - x * cz), v[2] + 2 * (x * cy - y * cx)];
};
export const yawQ = (a: number): Q => [0, Math.sin(a / 2), 0, Math.cos(a / 2)];

/** where a pose puts each bone, in the world */
export interface Skeleton {
  wp: V[];
  wq: Q[];
  dq: Float32Array;
}
/** forward kinematics: each bone where the pose puts it, the whole turned by yaw about the vertical and moved by shift on
 * the floor. A page does this each frame, so it makes nothing but what it returns: the turning is written out. */
export function fk(body: Body, pose: Pose, yaw = 0, shift: [number, number] = [0, 0]): Skeleton {
  const NB = body.h.bones.length;
  const wp: V[] = [];
  const wq: Q[] = [];
  const dq = new Float32Array(NB * 8);
  const { rest } = body;
  const { q } = pose;
  const R = yawQ(yaw);
  const at = qrot(R, pose.p);
  for (let i = 0; i < NB; i++) {
    const x = rest[i * 3] ?? 0;
    const y = rest[i * 3 + 1] ?? 0;
    const z = rest[i * 3 + 2] ?? 0;
    const bx = q[i * 4] ?? 0;
    const by = q[i * 4 + 1] ?? 0;
    const bz = q[i * 4 + 2] ?? 0;
    const bw = q[i * 4 + 3] ?? 1;
    const par = body.h.parents[i] ?? -1;
    const pq = par < 0 ? R : (wq[par] as Q);
    const ax = pq[0];
    const ay = pq[1];
    const az = pq[2];
    const aw = pq[3];
    const rx = aw * bx + ax * bw + ay * bz - az * by;
    const ry = aw * by - ax * bz + ay * bw + az * bx;
    const rz = aw * bz + ax * by - ay * bx + az * bw;
    const rw = aw * bw - ax * bx - ay * by - az * bz;
    wq[i] = [rx, ry, rz, rw];
    let px = at[0] + shift[0];
    let py = at[1];
    let pz = at[2] + shift[1];
    if (par >= 0) {
      const pp = wp[par] as V;
      const vx = x - (rest[par * 3] ?? 0);
      const vy = y - (rest[par * 3 + 1] ?? 0);
      const vz = z - (rest[par * 3 + 2] ?? 0);
      const cx = ay * vz - az * vy + aw * vx;
      const cy = az * vx - ax * vz + aw * vy;
      const cz = ax * vy - ay * vx + aw * vz;
      px = pp[0] + (vx + 2 * (ay * cz - az * cy));
      py = pp[1] + (vy + 2 * (az * cx - ax * cz));
      pz = pp[2] + (vz + 2 * (ax * cy - ay * cx));
    }
    wp[i] = [px, py, pz];
    // (what carries the skin: the turn, and where it leaves the bone's place at rest)
    const cx = ry * z - rz * y + rw * x;
    const cy = rz * x - rx * z + rw * y;
    const cz = rx * y - ry * x + rw * z;
    const tx = px - (x + 2 * (ry * cz - rz * cy));
    const ty = py - (y + 2 * (rz * cx - rx * cz));
    const tz = pz - (z + 2 * (rx * cy - ry * cx));
    const k = i * 8;
    dq[k] = rx;
    dq[k + 1] = ry;
    dq[k + 2] = rz;
    dq[k + 3] = rw;
    dq[k + 4] = (tx * rw + ty * rz - tz * ry) * 0.5;
    dq[k + 5] = (-tx * rz + ty * rw + tz * rx) * 0.5;
    dq[k + 6] = (tx * ry - ty * rx + tz * rw) * 0.5;
    dq[k + 7] = (-tx * rx - ty * ry - tz * rz) * 0.5;
  }
  return { wp, wq, dq };
}

/** a mesh skinned by a placing (the explorer's dual-quaternion blend), into out (3 each) */
export function skinned(m: Mesh, sk: Skeleton, out: Float32Array, breath = 0, fit?: Fit): Float32Array {
  const DQ = sk.dq;
  const n = m.pos.length / 3;
  const growth = breath * 0.00001;
  const from = fit ? (1 - fit.amount) * 0.00001 : 0;
  const to = fit ? fit.amount * 0.00001 : 0;
  for (let v = 0; v < n; v++) {
    const b0 = (m.skinI[v * 4] ?? 0) * 8;
    let rx = 0;
    let ry = 0;
    let rz = 0;
    let rw = 0;
    let dx = 0;
    let dy = 0;
    let dz = 0;
    let dw = 0;
    for (let k = 0; k < 4; k++) {
      const w0 = (m.skinW[v * 4 + k] ?? 0) / 255;
      if (!w0) continue;
      const b = (m.skinI[v * 4 + k] ?? 0) * 8;
      const dot =
        (DQ[b] ?? 0) * (DQ[b0] ?? 0) +
        (DQ[b + 1] ?? 0) * (DQ[b0 + 1] ?? 0) +
        (DQ[b + 2] ?? 0) * (DQ[b0 + 2] ?? 0) +
        (DQ[b + 3] ?? 0) * (DQ[b0 + 3] ?? 0);
      const w = dot < 0 ? -w0 : w0;
      rx += (DQ[b] ?? 0) * w;
      ry += (DQ[b + 1] ?? 0) * w;
      rz += (DQ[b + 2] ?? 0) * w;
      rw += (DQ[b + 3] ?? 0) * w;
      dx += (DQ[b + 4] ?? 0) * w;
      dy += (DQ[b + 5] ?? 0) * w;
      dz += (DQ[b + 6] ?? 0) * w;
      dw += (DQ[b + 7] ?? 0) * w;
    }
    const l = Math.hypot(rx, ry, rz, rw) || 1;
    rx /= l;
    ry /= l;
    rz /= l;
    rw /= l;
    dx /= l;
    dy /= l;
    dz /= l;
    dw /= l;
    const i = v * 3;
    const px = (m.pos[i] ?? 0) + (m.breath?.[i] ?? 0) * growth + (fit?.from[i] ?? 0) * from + (fit?.to[i] ?? 0) * to;
    const py =
      (m.pos[i + 1] ?? 0) +
      (m.breath?.[i + 1] ?? 0) * growth +
      (fit?.from[i + 1] ?? 0) * from +
      (fit?.to[i + 1] ?? 0) * to;
    const pz =
      (m.pos[i + 2] ?? 0) +
      (m.breath?.[i + 2] ?? 0) * growth +
      (fit?.from[i + 2] ?? 0) * from +
      (fit?.to[i + 2] ?? 0) * to;
    const cx = ry * pz - rz * py + rw * px;
    const cy = rz * px - rx * pz + rw * py;
    const cz = rx * py - ry * px + rw * pz;
    out[v * 3] = px + 2 * (ry * cz - rz * cy) + 2 * (rw * dx - dw * rx + ry * dz - rz * dy);
    out[v * 3 + 1] = py + 2 * (rz * cx - rx * cz) + 2 * (rw * dy - dw * ry + rz * dx - rx * dz);
    out[v * 3 + 2] = pz + 2 * (rx * cy - ry * cx) + 2 * (rw * dz - dw * rz + rx * dy - ry * dx);
  }
  return out;
}

/** the view: from the front, turned by yaw about the vertical; metres to the scene by unit per standing height, the floor at `at` */
export interface View {
  at: Point;
  unit: number;
  yaw: number;
}
export function seen(body: Body, v: View, x: number, y: number, z: number): [number, number, number] {
  const c = Math.cos(v.yaw);
  const s = Math.sin(v.yaw);
  const k = v.unit / body.height;
  return [v.at[0] + (x * c + z * s) * k, v.at[1] - y * k, (-x * s + z * c) * k];
}

/** a layer's drops for each region, and each region's mean nearness (scene units, nearer larger) */
export function inkOf(
  body: Body,
  layer: Layer,
  sk: Skeleton,
  v: View,
  scratch: Float32Array,
  thickness: number,
  bones?: Bones,
  fit?: Fit,
): { drops: Drop[][]; near: number[] } {
  const R = body.h.regions.length;
  const drops: Drop[][] = Array.from({ length: R }, () => []);
  const near = new Array<number>(R).fill(0);
  const count = new Array<number>(R).fill(0);
  const k = v.unit / body.height;
  if (layer === 'bones' && !bones) {
    // the rig's main bones, as strokes from head to tail inside the skin
    for (const [name, r, w] of BONE_STROKES) {
      const i = body.bone[name];
      if (i === undefined) continue;
      const a = sk.wp[i] as V;
      const q = sk.wq[i] as Q;
      const t = qrot(q, [
        (body.tail[i * 3] ?? 0) - (body.rest[i * 3] ?? 0),
        (body.tail[i * 3 + 1] ?? 0) - (body.rest[i * 3 + 1] ?? 0),
        (body.tail[i * 3 + 2] ?? 0) - (body.rest[i * 3 + 2] ?? 0),
      ]);
      const A = seen(body, v, a[0], a[1], a[2]);
      const B = seen(body, v, a[0] + t[0], a[1] + t[1], a[2] + t[2]);
      const n = Math.max(2, Math.ceil(Math.hypot(B[0] - A[0], B[1] - A[1]) / (w * k * 0.9)));
      const s = REGIONS.indexOf(r);
      for (let j = 0; j <= n; j++) {
        const u = j / n;
        const rr = w * k * thickness * (0.75 + 0.5 * (4 * (u - 0.5) ** 2));
        drops[s]?.push(drop(A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u, rr * rr));
      }
      near[s] = (near[s] ?? 0) + (A[2] + B[2]) / 2;
      count[s] = (count[s] ?? 0) + 1;
    }
  } else {
    const m = layer === 'bones' && bones ? bones : layer === 'skin' ? body.skin : body.clothes;
    skinned(m, sk, scratch, 0, fit);
    const n = m.pos.length / 3;
    for (let i = 0; i < n; i++) {
      const p = seen(body, v, scratch[i * 3] ?? 0, scratch[i * 3 + 1] ?? 0, scratch[i * 3 + 2] ?? 0);
      const s = m.region[i] ?? 0;
      const r = (m.size[i] ?? 0) * k * thickness;
      drops[s]?.push(drop(p[0], p[1], r * r));
      near[s] = (near[s] ?? 0) + p[2];
      count[s] = (count[s] ?? 0) + 1;
    }
  }
  return { drops, near: near.map((z, i) => z / Math.max(1, count[i] ?? 0)) };
}

/** the breath on a surface: its points move out from a place by k (a share), fading with distance past reach */
export interface Breathing {
  at: Point;
  k: number;
  reach: number;
  fill: number;
}
/** A posed layer in page coordinates, with a normal at each point computed from its triangles. */
export function surfaceOf(
  body: Body,
  layer: 'skin' | 'clothes' | Bones,
  sk: Skeleton,
  v: View,
  scratch: Float32Array,
  breath?: Breathing,
  fit?: Fit,
): Surface {
  const m = typeof layer === 'object' ? layer : layer === 'skin' ? body.skin : body.clothes;
  const tri = typeof layer === 'object' ? layer.tri : layer === 'skin' ? body.triangles : body.clothTriangles;
  const n = m.pos.length / 3;
  const pos = new Float32Array(m.pos.length);
  skinned(m, sk, scratch, breath?.fill, fit);
  const [x0, y0] = v.at;
  const scale = v.unit / body.height;
  const cos = Math.cos(v.yaw);
  const sin = Math.sin(v.yaw);
  for (let i = 0; i < pos.length; i += 3) {
    const px = scratch[i] ?? 0;
    const pz = scratch[i + 2] ?? 0;
    let x = x0 + (px * cos + pz * sin) * scale;
    let y = y0 - (scratch[i + 1] ?? 0) * scale;
    if (breath && !m.breath && breath.k !== 0) {
      const dx = x - breath.at[0];
      const dy = y - breath.at[1];
      const w = Math.exp(-(dx * dx + dy * dy) / (breath.reach * breath.reach));
      x += dx * breath.k * w;
      y += dy * breath.k * w;
    }
    pos[i] = x;
    pos[i + 1] = y;
    pos[i + 2] = (-px * sin + pz * cos) * scale;
  }
  const nrm = new Float32Array(n * 3);
  for (let t = 0; t + 2 < tri.length; t += 3) {
    const a = (tri[t] ?? 0) * 3;
    const b = (tri[t + 1] ?? 0) * 3;
    const c = (tri[t + 2] ?? 0) * 3;
    // y up: the scene's y runs down
    const ux = (pos[b] ?? 0) - (pos[a] ?? 0);
    const uy = -((pos[b + 1] ?? 0) - (pos[a + 1] ?? 0));
    const uz = (pos[b + 2] ?? 0) - (pos[a + 2] ?? 0);
    const wx = (pos[c] ?? 0) - (pos[a] ?? 0);
    const wy = -((pos[c + 1] ?? 0) - (pos[a + 1] ?? 0));
    const wz = (pos[c + 2] ?? 0) - (pos[a + 2] ?? 0);
    const nx = uy * wz - uz * wy;
    const ny = uz * wx - ux * wz;
    const nz = ux * wy - uy * wx;
    for (const q of [a, b, c]) {
      nrm[q] = (nrm[q] ?? 0) + nx;
      nrm[q + 1] = (nrm[q + 1] ?? 0) + ny;
      nrm[q + 2] = (nrm[q + 2] ?? 0) + nz;
    }
  }
  // The triangles' winding decides which way is out: the nearest point faces the viewer.
  let near = 0;
  for (let i = 1; i < n; i++) if ((pos[i * 3 + 2] ?? 0) > (pos[near * 3 + 2] ?? 0)) near = i;
  const out = (nrm[near * 3 + 2] ?? 0) < 0 ? -1 : 1;
  for (let i = 0; i < nrm.length; i += 3) {
    const x = nrm[i] ?? 0;
    const y = nrm[i + 1] ?? 0;
    const z = nrm[i + 2] ?? 0;
    const l = (Math.hypot(x, y, z) || 1) * out;
    nrm[i] = x / l;
    nrm[i + 1] = y / l;
    nrm[i + 2] = z / l;
  }
  return { pos, nrm, tri };
}

/** a bone's head (where it turns) or tail (where the next begins), in the scene */
export function boneEnd(body: Body, sk: Skeleton, v: View, name: string, end: 'head' | 'tail'): Point {
  const i = body.bone[name] ?? 0;
  const a = sk.wp[i] as V;
  const t: V =
    end === 'head'
      ? [0, 0, 0]
      : qrot(sk.wq[i] as Q, [
          (body.tail[i * 3] ?? 0) - (body.rest[i * 3] ?? 0),
          (body.tail[i * 3 + 1] ?? 0) - (body.rest[i * 3 + 1] ?? 0),
          (body.tail[i * 3 + 2] ?? 0) - (body.rest[i * 3 + 2] ?? 0),
        ]);
  const p = seen(body, v, a[0] + t[0], a[1] + t[1], a[2] + t[2]);
  return [p[0], p[1]];
}

/** The heart sits left of centre and in front of the upper spine. The offset is in the chest's frame, in metres. */
export function heartOf(body: Body, sk: Skeleton, view: View): Point {
  const i = body.h.bones.indexOf('spine01');
  const centre = sk.wp[i];
  const turn = sk.wq[i];
  if (!centre || !turn) return boneEnd(body, sk, view, 'spine02', 'head');
  const d = qrot(turn, [0.035, 0.022, 0.09]);
  const [x, y] = seen(body, view, centre[0] + d[0], centre[1] + d[1], centre[2] + d[2]);
  return [x, y];
}

/** the rig's bones drawn as the Bones ink: name, region, half-width (metres) */
const BONE_STROKES: readonly [string, Region, number][] = [
  ['spine05', 'trunk', 0.022],
  ['spine04', 'trunk', 0.022],
  ['spine03', 'trunk', 0.022],
  ['spine02', 'trunk', 0.022],
  ['spine01', 'trunk', 0.022],
  ['neck01', 'trunk', 0.016],
  ['neck02', 'trunk', 0.016],
  ['neck03', 'trunk', 0.016],
  ['head', 'trunk', 0.05],
  ['clavicle.L', 'upper limb.L', 0.012],
  ['clavicle.R', 'upper limb.R', 0.012],
  ['upperarm01.L', 'upper limb.L', 0.016],
  ['upperarm01.R', 'upper limb.R', 0.016],
  ['lowerarm01.L', 'upper limb.L', 0.012],
  ['lowerarm01.R', 'upper limb.R', 0.012],
  ['lowerarm02.L', 'upper limb.L', 0.012],
  ['lowerarm02.R', 'upper limb.R', 0.012],
  ['upperleg01.L', 'lower limb.L', 0.022],
  ['upperleg01.R', 'lower limb.R', 0.022],
  ['upperleg02.L', 'lower limb.L', 0.022],
  ['upperleg02.R', 'lower limb.R', 0.022],
  ['lowerleg01.L', 'lower limb.L', 0.018],
  ['lowerleg01.R', 'lower limb.R', 0.018],
  ['lowerleg02.L', 'lower limb.L', 0.018],
  ['lowerleg02.R', 'lower limb.R', 0.018],
  ['foot.L', 'lower limb.L', 0.014],
  ['foot.R', 'lower limb.R', 0.014],
];
