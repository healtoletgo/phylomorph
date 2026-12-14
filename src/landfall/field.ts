// Fields: functions of a place (x, z) to a Length, as a DAG built in TypeScript (round 1 of meta/design/landfall-next.md).
// Three natives: `noise`, `cone`, `add`. The sum is VARIADIC and PACKED: `add` merges every term of one native into one node whose
// constants are a flat list of its terms (arity numbers each), so the shape hash does not see how many terms there are. A GLSL loop
// reads the count from the constants texture. This is why adding a pin (a cone) re-bakes and does not recompile in round 3 (the
// simplest way to get there: no list-typed constants, no second hash; the cost is that the sum's order is by kind, not as written,
// which is harmless because `add` is commutative). A term of another native adds a node and a new shape, as it should. Each native DECLARES what the design says a native declares (its arguments, which are
// uniform, that it is pointwise, whether it has bands, its CPU body and its GLSL body), so lowering reads declarations and never syntax.
// Pure (no DOM, no GL): the node tests import it.
//
// The two hashes (design, "Recompute by hash"): the SHAPE hash abstracts every constant (it keys a compiled program), the VALUE
// hash includes them (it keys a bake). Both are Merkle hashes of the node and its children, memoized per node.
//
// The store/tail split (design, additive rule): a banded native in additive position (here: reached only through `add`) is split
// by band. Band k has wavelength scale/2^k; the store (a texture of texel size s) carries it with weight ws = clamp(wavelength/s - 2, 0, 1),
// and the fragment's tail carries the rest, (1 - ws), through resolved(wavelength, footprint) = clamp(wavelength/footprint - 1, 0, 1);
// what resolved drops goes to `roughness`. The weights are smooth in s, so store + tail has no seam.

export type Type = 'Length';
export type Role = 'uniform' | 'varying';
export interface Arg {
  readonly name: string;
  readonly type: Type;
  readonly role: Role;
}
export type Kind =
  | 'noise'
  | 'cone'
  | 'flat'
  | 'bump'
  | 'add'
  | 'blur'
  | 'shore'
  | 'peak'
  | 'high'
  | 'curve'
  | 'sector'
  | 'ridge';
export interface Native {
  readonly name: string;
  readonly args: readonly Arg[]; // uniform args are the numbers of `k`, in order; varying args are the kids
  readonly out: Type;
  /** reads neighbours: the lowering bakes it to a store of its own (reach in metres) */
  readonly pass: boolean;
  /** not linear in its field argument: that argument is baked whole (its finer bands go to roughness), never split into store and tail */
  readonly nonlinear: boolean;
  readonly bands: boolean; // octave k -> a contribution, so the store/tail split applies
  /** a packed native merges the terms of a sum into one node, `args` constants each; the others hold one term */
  readonly packed: boolean;
  /** k: every term, packed; kid(i, place): the i-th child at any place */
  readonly cpu: (
    place: readonly [number, number],
    k: readonly number[],
    kid: (i: number, place: readonly [number, number]) => number,
    kids: number,
  ) => number;
}
export interface Node {
  readonly kind: Kind;
  /** the constants: for a packed native its terms end to end; for a single one its own list */
  readonly k: readonly number[];
  readonly kids: readonly Node[];
}

/** A field that cannot be lowered or built: named, with the path to the node (spans come with the Form evaluator, round 2). */
export class FieldError extends Error {}

// ---- 32-bit integer hash: the same on the CPU (Math.imul) and the GPU (uint), so they agree bit for bit ----
export function hash3(a: number, b: number, c: number): number {
  let h = (Math.imul(a, 0x27d4eb2f) ^ Math.imul(b, 0x165667b1) ^ Math.imul(c, 0x9e3779b1)) >>> 0;
  h = (h ^ (h >>> 15)) >>> 0;
  h = Math.imul(h, 0x85ebca6b) >>> 0;
  h = (h ^ (h >>> 13)) >>> 0;
  h = Math.imul(h, 0xc2b2ae35) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}
const unit = (h: number): number => (h >>> 8) / 8388608 - 1; // [-1, 1), 24 bits: exact in float32
const quintic = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);
/** One band of value noise in [-1, 1]: lattice values from hash3(ix, iz, salt). */
export function band(x: number, z: number, salt: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = quintic(x - ix);
  const fz = quintic(z - iz);
  const v = (i: number, j: number) => unit(hash3(i | 0, j | 0, salt));
  const a = v(ix, iz) + (v(ix + 1, iz) - v(ix, iz)) * fx;
  const b = v(ix, iz + 1) + (v(ix + 1, iz + 1) - v(ix, iz + 1)) * fx;
  return a + (b - a) * fz;
}
const GAIN = 0.5; // amplitude per octave: an internal constant of the native (the design: "or internal constants of a native")
const MAX_OCTAVES = 24;

const smooth = (t: number): number => t * t * (3 - 2 * t);
const clamp01 = (t: number): number => Math.min(1, Math.max(0, t));
/** the blur's taps: a golden-angle disc of this many, `reach` metres across, the same on the CPU and the GPU */
export const TAPS = 24;
const tap = (j: number, reach: number): [number, number] => {
  const r = reach * Math.sqrt((j + 0.5) / TAPS);
  const a = j * 2.399963;
  return [r * Math.cos(a), r * Math.sin(a)];
};
/** the coast: the signed distance to a course (positive on the left of travel, the sea; negative on the land), from knots x0,z0,x1,z1... */
export function seaside(p: readonly [number, number], k: readonly number[], closed: boolean): number {
  const n = k.length / 2;
  let best = Number.POSITIVE_INFINITY;
  let side = 1;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const j = (i + 1) % n;
    const ax = k[2 * i] as number;
    const az = k[2 * i + 1] as number;
    const bx = (k[2 * j] as number) - ax;
    const bz = (k[2 * j + 1] as number) - az;
    const px = p[0] - ax;
    const pz = p[1] - az;
    const t = clamp01((px * bx + pz * bz) / (bx * bx + bz * bz));
    const d = Math.hypot(px - t * bx, pz - t * bz);
    if (d < best) {
      best = d;
      side = bx * pz - bz * px < 0 ? 1 : -1; // x east, z south: heading north (-z), the left is west
    }
  }
  return side * best;
}
/** the coast's profile on a course (k: level, bank, beach, lip, depth, closed, knots...): the land comes down to the level over `bank`, the sea falls away in a lip and a beach */
const LIP_SLOPE = Math.tan((60 * Math.PI) / 180); // the steep lip's slope: an internal constant of the native
export const SHORE_HEAD = 6;
function shore(h: number, s: number, k: readonly number[]): number {
  const [level, bank, beach, lip, depth] = k as [number, number, number, number, number];
  if (s > 0) return level - (Math.min(lip, s * LIP_SLOPE) + Math.min(depth, s * beach));
  return Math.min(h, level + (h - level) * smooth(clamp01(-s / bank)));
}

/** distance from a place to a polyline, the knots x0,z0,x1,z1... */
const polyDistance = (p: readonly [number, number], k: readonly number[], from: number): number => {
  let best = Number.POSITIVE_INFINITY;
  for (let i = from; i + 3 < k.length; i += 2) {
    const ax = k[i] as number;
    const az = k[i + 1] as number;
    const bx = (k[i + 2] as number) - ax;
    const bz = (k[i + 3] as number) - az;
    const t = clamp01(((p[0] - ax) * bx + (p[1] - az) * bz) / Math.max(bx * bx + bz * bz, 1e-6));
    best = Math.min(best, Math.hypot(p[0] - ax - t * bx, p[1] - az - t * bz));
  }
  return best;
};
/** a bearing (degrees clockwise from north) of a place, x east and z south */
const bearingOf = (x: number, z: number): number => ((((Math.atan2(x, -z) * 180) / Math.PI) % 360) + 360) % 360;
/** the sector's factor: 0 outside the compass sector `from` clockwise to `to` and the ring near..far, rising to 1 over `edge` metres (Terrain's sector.glsl) */
const sectorFactor = (x: number, z: number, k: readonly number[]): number => {
  const [from, to, near, far, edge] = k as [number, number, number, number, number];
  const r = Math.hypot(x, z);
  let span = (((to - from) % 360) + 360) % 360;
  if (span === 0) span = 360;
  const da = (((bearingOf(x, z) - from) % 360) + 360) % 360;
  const within = da <= span ? Math.min(da, span - da) : -Math.min(da - span, 360 - da);
  const arc = span >= 360 ? 1e9 : (within * Math.PI * r) / 180;
  return smooth(clamp01(Math.min(arc, r - near, far - r) / Math.max(edge, 1e-3)));
};
const arg = (name: string): Arg => ({ name, type: 'Length', role: 'uniform' });
export const natives: Record<Kind, Native> = {
  noise: {
    name: 'noise',
    args: [arg('scale'), arg('amp'), arg('octaves'), arg('seed')], // scale: wavelength of octave 0; amp: amplitude of octave 0
    out: 'Length',
    pass: false,
    nonlinear: false,
    bands: true,
    packed: true,
    cpu: ([x, z], k) => {
      let sum = 0;
      for (let t = 0; t < k.length; t += 4) {
        const [scale, amp, octaves, seed] = k.slice(t, t + 4) as [number, number, number, number];
        for (let o = 0; o < octaves; o++) {
          const lambda = scale / 2 ** o;
          sum += amp * GAIN ** o * band(x / lambda, z / lambda, (seed * 64 + o) >>> 0);
        }
      }
      return sum;
    },
  },
  cone: {
    name: 'cone',
    args: [arg('x'), arg('z'), arg('height'), arg('radius')],
    out: 'Length',
    pass: false,
    nonlinear: false,
    bands: false,
    packed: true,
    cpu: ([x, z], k) => {
      let sum = 0;
      for (let t = 0; t < k.length; t += 4) {
        const [cx, cz, height, radius] = k.slice(t, t + 4) as [number, number, number, number];
        sum += height * Math.max(0, 1 - Math.hypot(x - cx, z - cz) / radius);
      }
      return sum;
    },
  },
  flat: {
    name: 'flat',
    args: [arg('height')],
    out: 'Length',
    pass: false,
    nonlinear: false,
    bands: false,
    packed: true,
    cpu: (_p, k) => k.reduce((a, b) => a + b, 0),
  },
  bump: {
    // a pin's body: `delta` at its place falling smoothly to nothing at `radius`
    name: 'bump',
    args: [arg('x'), arg('z'), arg('delta'), arg('radius')],
    out: 'Length',
    pass: false,
    nonlinear: false,
    bands: false,
    packed: true,
    // Terrain's pin rule: each pin pulls by the inverse-distance share (1/r - 1/R)^2, so overlapping pins interpolate by nearness, and the pull
    // fades in over the pin's outer half (smoothstep of 1 - r/R from 0 to 0.5)
    cpu: ([x, z], k) => {
      let sw = 0;
      let sd = 0;
      let near = 0;
      for (let t = 0; t < k.length; t += 4) {
        const [cx, cz, delta, radius] = k.slice(t, t + 4) as [number, number, number, number];
        const r = Math.hypot(x - cx, z - cz);
        if (r >= radius) continue;
        const w = (1 / Math.max(r, 1e-3) - 1 / radius) ** 2;
        sw += w;
        sd += w * delta;
        near = Math.max(near, 1 - r / radius);
      }
      return sw <= 0 ? 0 : (sd / sw) * smooth(clamp01(near / 0.5));
    },
  },
  add: {
    name: 'add',
    args: [{ name: 'terms', type: 'Length', role: 'varying' }], // variadic
    out: 'Length',
    pass: false,
    nonlinear: false,
    bands: false,
    packed: false,
    cpu: (p, _k, kid, kids) => {
      let sum = 0;
      for (let i = 0; i < kids; i++) sum += kid(i, p);
      return sum;
    },
  },
  blur: {
    // the mean of the field over a disc of `reach` metres: reads neighbours, so a pass
    name: 'blur',
    args: [{ name: 'field', type: 'Length', role: 'varying' }, arg('reach')],
    out: 'Length',
    pass: true,
    nonlinear: true,
    bands: false,
    packed: false,
    cpu: (p, k, kid) => {
      let sum = 0;
      for (let j = 0; j < TAPS; j++) {
        const [dx, dz] = tap(j, k[0] as number);
        sum += kid(0, [p[0] + dx, p[1] + dz]);
      }
      return sum / TAPS;
    },
  },
  peak: {
    // masses: the highest of many cones (Terrain's scatter, `how: max`)
    name: 'peak',
    args: [arg('x'), arg('z'), arg('height'), arg('radius')],
    out: 'Length',
    pass: false,
    nonlinear: false,
    bands: false,
    packed: false,
    cpu: ([x, z], k) => {
      let best = 0;
      for (let t = 0; t < k.length; t += 4) {
        const [cx, cz, height, radius] = k.slice(t, t + 4) as [number, number, number, number];
        best = Math.max(best, height * Math.max(0, 1 - Math.hypot(x - cx, z - cz) / radius));
      }
      return best;
    },
  },
  high: {
    // the highest of its fields
    name: 'high',
    args: [{ name: 'fields', type: 'Length', role: 'varying' }],
    out: 'Length',
    pass: false,
    nonlinear: true,
    bands: false,
    packed: false,
    cpu: (p, _k, kid, kids) => {
      let best = Number.NEGATIVE_INFINITY;
      for (let i = 0; i < kids; i++) best = Math.max(best, kid(i, p));
      return best;
    },
  },
  curve: {
    // Terrain's curve: the land raised to a power and its contrast stretched about the middle of `height`
    name: 'curve',
    args: [{ name: 'field', type: 'Length', role: 'varying' }, arg('power'), arg('contrast'), arg('height')],
    out: 'Length',
    pass: false,
    nonlinear: true,
    bands: false,
    packed: false,
    cpu: (p, k, kid) => {
      const [power, contrast, height] = k as [number, number, number];
      const t = Math.max(kid(0, p) / height, 0) ** power;
      return (0.5 + (t - 0.5) * contrast) * height;
    },
  },
  sector: {
    // the field times a compass sector's factor (Terrain's `multiply` by a sector)
    name: 'sector',
    args: [
      { name: 'field', type: 'Length', role: 'varying' },
      arg('from'),
      arg('to'),
      arg('near'),
      arg('far'),
      arg('edge'),
    ],
    out: 'Length',
    pass: false,
    nonlinear: true,
    bands: false,
    packed: false,
    cpu: (p, k, kid) => kid(0, p) * sectorFactor(p[0], p[1], k),
  },
  ridge: {
    // `height` along a polyline of places, falling to 0 at `radius` from it, the fall taking `falloff` of the radius (Terrain's path)
    name: 'ridge',
    args: [arg('radius'), arg('height'), arg('falloff'), arg('course')],
    out: 'Length',
    pass: false,
    nonlinear: false,
    bands: false,
    packed: false,
    cpu: (p, k) => {
      const [radius, height, falloff] = k as [number, number, number];
      return (
        (1 - smooth(clamp01((polyDistance(p, k, 3) - radius * (1 - falloff)) / Math.max(radius * falloff, 1e-6)))) *
        height
      );
    },
  },
  shore: {
    // the coast of a course (see `shore` above)
    name: 'shore',
    args: [
      { name: 'field', type: 'Length', role: 'varying' },
      arg('level'),
      arg('bank'),
      arg('beach'),
      arg('lip'),
      arg('depth'),
      arg('closed'),
      arg('course'),
    ],
    out: 'Length',
    pass: false,
    nonlinear: true,
    bands: false,
    packed: false,
    cpu: (p, k, kid) => shore(kid(0, p), seaside(p, k.slice(SHORE_HEAD), k[5] === 1), k),
  },
};
const SINGLE_HEAD: Partial<Record<Kind, number>> = { blur: 1, shore: SHORE_HEAD, curve: 3, sector: 5, ridge: 3 };

// ---- building ----
function make(kind: Kind, k: number[], kids: Node[]): Node {
  const n = natives[kind];
  const head = SINGLE_HEAD[kind];
  const uniforms = n.args.filter((a) => a.role === 'uniform').length;
  if (
    kind === 'add'
      ? k.length !== 0
      : n.packed
        ? k.length === 0 || k.length % uniforms !== 0
        : head !== undefined &&
          (k.length < head ||
            ((kind === 'shore' || kind === 'ridge') && (k.length - head < 4 || (k.length - head) % 2 !== 0)) ||
            (kind !== 'shore' && kind !== 'ridge' && k.length !== head))
  )
    throw new FieldError(
      `${n.name}: expects ${n.packed ? `a multiple of ${uniforms}` : kind === 'shore' || kind === 'ridge' ? 'its settings and at least two knots' : 'its settings'}, got ${k.length} constants`,
    );
  for (const [i, v] of k.entries())
    if (!Number.isFinite(v))
      throw new FieldError(
        `${n.name}: argument "${n.args[i]?.name ?? `knot ${i - SHORE_HEAD}`}" is not a finite number (${v})`,
      );
  if (kind === 'add' && kids.length === 0) throw new FieldError('add: needs at least one term');
  return { kind, k, kids };
}
export const noise = (a: { scale: number; amp: number; octaves: number; seed: number }): Node => {
  if (!Number.isInteger(a.octaves) || a.octaves < 1 || a.octaves > MAX_OCTAVES)
    throw new FieldError(`noise: octaves must be a whole number from 1 to ${MAX_OCTAVES}, got ${a.octaves}`);
  if (!(a.scale > 0)) throw new FieldError(`noise: scale must be positive, got ${a.scale}`);
  return make('noise', [a.scale, a.amp, a.octaves, a.seed], []);
};
export const cone = (a: { x: number; z: number; height: number; radius: number }): Node => {
  if (!(a.radius > 0)) throw new FieldError(`cone: radius must be positive, got ${a.radius}`);
  return make('cone', [a.x, a.z, a.height, a.radius], []);
};
export const flat = (height: number): Node => make('flat', [height], []);
export const peak = (cones: readonly { x: number; z: number; height: number; radius: number }[]): Node => {
  if (cones.length === 0) throw new FieldError('peak: needs at least one cone');
  for (const c of cones) if (!(c.radius > 0)) throw new FieldError(`peak: radius must be positive, got ${c.radius}`);
  return make(
    'peak',
    cones.flatMap((c) => [c.x, c.z, c.height, c.radius]),
    [],
  );
};
export const high = (...fields: Node[]): Node => {
  if (fields.length === 0) throw new FieldError('high: needs at least one field');
  return make('high', [], fields);
};
export const curve = (field: Node, a: { power: number; contrast: number; height: number }): Node => {
  if (!(a.height > 0)) throw new FieldError(`curve: height must be positive, got ${a.height} m`);
  return make('curve', [a.power, a.contrast, a.height], [field]);
};
export const sector = (field: Node, a: { from: number; to: number; near: number; far: number; edge: number }): Node =>
  make('sector', [a.from, a.to, a.near, a.far, a.edge], [field]);
export const ridge = (a: {
  radius: number;
  height: number;
  falloff: number;
  knots: readonly (readonly [number, number])[];
}): Node => {
  if (!(a.radius > 0)) throw new FieldError(`ridge: radius must be positive, got ${a.radius} m`);
  if (a.knots.length < 2) throw new FieldError(`ridge: a ridge needs at least two places, got ${a.knots.length}`);
  return make('ridge', [a.radius, a.height, a.falloff, ...a.knots.flat()], []);
};
export const bump = (a: { x: number; z: number; delta: number; radius: number }): Node => {
  if (!(a.radius > 0)) throw new FieldError(`pin: radius must be positive, got ${a.radius}`);
  return make('bump', [a.x, a.z, a.delta, a.radius], []);
};
export const blur = (field: Node, reach: number): Node => {
  if (!(reach > 0)) throw new FieldError(`blur: reach must be positive, got ${reach} m`);
  return make('blur', [reach], [field]);
};
export interface Shore {
  level: number;
  bank: number;
  beach: number;
  lip: number;
  depth: number;
  closed: boolean;
  /** the course's knots, in the order of travel: the sea is on the left, the land on the right */
  knots: readonly (readonly [number, number])[];
}
export const shoreOf = (field: Node, c: Shore): Node => {
  if (!(c.bank > 0)) throw new FieldError(`coast: bank must be positive, got ${c.bank} m`);
  if (c.knots.length < 2) throw new FieldError(`coast: a course needs at least two places, got ${c.knots.length}`);
  return make('shore', [c.level, c.bank, c.beach, c.lip, c.depth, c.closed ? 1 : 0, ...c.knots.flat()], [field]);
};
/**
 * Hold the ground to each pin's height. Each pin pulls its place toward its height by the difference there, with a weight that is 1 at
 * its place and 0 at its radius; where pulls overlap they are shares of one (see `bump`), so overlapping pins average and never pile up.
 * An isolated pin is met exactly; pins closer than their radii are met to within their neighbours' pull. The difference is a constant
 * of the bump, so editing a height re-bakes and does not recompile. Additive: the field's bands stay split.
 */
export const pin = (field: Node, pins: readonly { x: number; z: number; height: number; radius: number }[]): Node =>
  pins.length === 0
    ? field
    : add(
        field,
        ...pins.map((p) => bump({ x: p.x, z: p.z, delta: p.height - evalField(field, [p.x, p.z]), radius: p.radius })),
      );
/** The sum of any number of fields: nested sums are flattened and the terms of one packed native are merged into one node (see the header). */
export const add = (...terms: Node[]): Node => {
  const flatTerms = terms.flatMap((t) => (t.kind === 'add' ? t.kids : [t]));
  const kinds = (Object.keys(natives) as Kind[]).filter((kind) => natives[kind].packed);
  const packed = kinds
    .map((kind) => ({ kind, k: flatTerms.filter((t) => t.kind === kind).flatMap((t) => t.k) }))
    .filter((g) => g.k.length > 0)
    .map((g) => make(g.kind, g.k, []));
  const rest = flatTerms.filter((t) => !natives[t.kind].packed);
  const all = [...packed, ...rest];
  if (all.length === 1) return all[0] as Node;
  return make('add', [], all);
};

// ---- hashes ----
export function cyrb53(s: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(14, '0');
}
const shapes = new WeakMap<Node, string>();
const values = new WeakMap<Node, string>();
/** Shape hash: kind and children, constants abstracted. */
export function shapeHash(n: Node): string {
  let h = shapes.get(n);
  if (h === undefined) {
    h = cyrb53(`${n.kind}(${n.kids.map(shapeHash).join(',')})`);
    shapes.set(n, h);
  }
  return h;
}
/** Value hash: shape plus constants. */
export function valueHash(n: Node): string {
  let h = values.get(n);
  if (h === undefined) {
    h = cyrb53(`${n.kind}[${n.k.join(',')}](${n.kids.map(valueHash).join(',')})`);
    values.set(n, h);
  }
  return h;
}

/** The CPU body: the whole field, every band, at a place. */
export function evalField(n: Node, place: readonly [number, number]): number {
  return natives[n.kind].cpu(place, n.k, (i, p) => evalField(n.kids[i] as Node, p), n.kids.length);
}

// ---- lowering to GLSL ----
export interface Pass {
  readonly id: number;
  readonly node: Node;
  /** the GLSL of this pass alone (its child's functions and `float B<id>(vec2 p, float s)`, the blur at a place); the passes it reads come before it */
  readonly glsl: string;
}
export interface Lowered {
  readonly shape: string;
  readonly value: string;
  /** every constant, in the order the GLSL reads them (K(i)): they go to a texture, never a capped array */
  readonly constants: Float32Array;
  /** `float F_store(vec2 p, float s)` and `float F_tail(vec2 p, float s, float f, inout float rough)`; needs K(), band() */
  readonly glsl: string;
  /** the passes the store reads, in the order to bake them: each bakes to a texture `uPass<id>` over the grid */
  readonly passes: readonly Pass[];
}

/** What the lowered GLSL expects around it (shared by the bake, the vertex and the fragment shader). */
export const FIELD_PRELUDE = /* glsl */ `
uniform highp sampler2D uConstants;
float K(int i) { return texelFetch(uConstants, ivec2(i & 255, i >> 8), 0).r; }
uint hash3(uint a, uint b, uint c) {
  uint h = (a * 0x27d4eb2fu) ^ (b * 0x165667b1u) ^ (c * 0x9e3779b1u);
  h ^= h >> 15; h *= 0x85ebca6bu; h ^= h >> 13; h *= 0xc2b2ae35u; h ^= h >> 16;
  return h;
}
float lat(int i, int j, uint salt) { return float(hash3(uint(i), uint(j), salt) >> 8) / 8388608.0 - 1.0; }
float band(vec2 q, uint salt) {
  vec2 c = floor(q); vec2 f = q - c; ivec2 i = ivec2(c);
  vec2 w = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = mix(lat(i.x, i.y, salt), lat(i.x + 1, i.y, salt), w.x);
  float b = mix(lat(i.x, i.y + 1, salt), lat(i.x + 1, i.y + 1, salt), w.x);
  return mix(a, b, w.y);
}
float smooth01(float t) { t = clamp(t, 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
`;

/** The GLSL term of each packed pointwise native: `o` is the index of its first constant */
const TERMS: Partial<Record<Kind, string>> = {
  cone: 'K(o + 2) * max(0.0, 1.0 - length(p - vec2(K(o), K(o + 1))) / K(o + 3))',
  flat: 'K(o)',
};

/**
 * Lower a field to GLSL. `inline` (the probe) draws a pass as the exact computation at the place, with no store behind it.
 * The additive rule (design): a banded native reached from the output through `add` only is split into store and tail; under
 * anything nonlinear (blur, shore) a banded native is baked whole at the store's texel and its finer bands go to roughness.
 */
export function lower(root: Node, inline = false): Lowered {
  const constants: number[] = [];
  const defs: string[] = [];
  const passes: Pass[] = [];
  let id = 0;
  // returns the GLSL expressions of a node's store part and its tail part (in `p`, `s`, `f` and `rough`)
  const go = (n: Node, path: string, whole: boolean): { store: string; tail: string } => {
    const nat = natives[n.kind];
    const i = id++;
    if (n.kind === 'add') {
      const parts = n.kids.map((c, j) => go(c, `${path}/add[${j}]`, whole));
      return { store: parts.map((p) => p.store).join(' + '), tail: parts.map((p) => p.tail).join(' + ') };
    }
    if (n.kind === 'blur') {
      const from = defs.length;
      const kid = go(n.kids[0] as Node, `${path}/blur`, true); // under a nonlinear native: baked whole
      const b = constants.length;
      constants.push(n.k[0] as number);
      defs.push(`float Q${i}(vec2 p, float s) { return ${kid.store}; }
float B${i}(vec2 p, float s) {
  float sum = 0.0;
  for (int j = 0; j < ${TAPS}; j++) {
    float r = K(${b}) * sqrt((float(j) + 0.5) / ${TAPS}.0); float a = float(j) * 2.399963;
    sum += Q${i}(p + r * vec2(cos(a), sin(a)), s);
  }
  return sum / ${TAPS}.0;
}`);
      if (inline) defs.push(`float PL${i}(vec2 p, float s) { return B${i}(p, s); }`);
      else {
        // inside the grid the pass's store; past its edge the exact computation
        passes.push({ id: i, node: n, glsl: defs.slice(from).join('\n') });
        defs.push(`uniform highp sampler2D uPass${i};
float PL${i}(vec2 p, float s) {
  vec2 d = p - fr_origin.xy; float u = log(1.0 + length(d) / R0);
  if (u < float(NU) * DU) return gridRead(uPass${i}, u, atan(d.y, d.x));
  return B${i}(p, s);
}`);
      }
      return { store: `PL${i}(p, s)`, tail: '0.0' };
    }
    if (n.kind === 'high') {
      const kids = n.kids.map((c, j) => go(c, `${path}/high[${j}]`, true));
      return {
        store: kids.map((c) => c.store).reduce((hi, e) => `max(${hi}, ${e})`),
        tail: kids.map((c) => c.tail).join(' + '),
      };
    }
    if (n.kind === 'curve') {
      const kid = go(n.kids[0] as Node, `${path}/curve`, true);
      const b = constants.length;
      constants.push(...n.k);
      defs.push(`float V${i}(vec2 p, float s) {
  float h = ${kid.store};
  float t = pow(max(h / K(${b + 2}), 0.0), K(${b}));
  return (0.5 + (t - 0.5) * K(${b + 1})) * K(${b + 2});
}`);
      return { store: `V${i}(p, s)`, tail: kid.tail };
    }
    if (n.kind === 'sector') {
      const kid = go(n.kids[0] as Node, `${path}/sector`, true);
      const b = constants.length;
      constants.push(...n.k);
      defs.push(`float V${i}(vec2 p, float s) {
  float h = ${kid.store};
  float r = length(p);
  float span = mod(K(${b + 1}) - K(${b}) + 360.0, 360.0); if (span == 0.0) span = 360.0;
  float da = mod(degrees(atan(p.x, -p.y)) + 360.0 - K(${b}) + 360.0, 360.0);
  float within = da <= span ? min(da, span - da) : -min(da - span, 360.0 - da);
  float arc = span >= 360.0 ? 1e9 : radians(within) * r;
  return h * smooth01(min(arc, min(r - K(${b + 2}), K(${b + 3}) - r)) / max(K(${b + 4}), 1e-3));
}`);
      return { store: `V${i}(p, s)`, tail: kid.tail };
    }
    if (n.kind === 'ridge') {
      const b = constants.length;
      constants.push((n.k.length - 3) / 2, ...n.k);
      defs.push(`float V${i}(vec2 p) {
  float best = 1e30;
  for (int j = 0, c = int(K(${b})) - 1; j < c; j++) {
    vec2 a = vec2(K(${b + 4} + 2 * j), K(${b + 5} + 2 * j));
    vec2 ab = vec2(K(${b + 6} + 2 * j), K(${b + 7} + 2 * j)) - a; vec2 ap = p - a;
    best = min(best, length(ap - ab * clamp(dot(ap, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0)));
  }
  float R = K(${b + 1}); float F = K(${b + 3});
  return (1.0 - smooth01((best - R * (1.0 - F)) / max(R * F, 1e-6))) * K(${b + 2});
}`);
      return { store: `V${i}(p)`, tail: '0.0' };
    }
    if (n.kind === 'peak') {
      const b = constants.length;
      constants.push(n.k.length / 4, ...n.k);
      defs.push(`float V${i}(vec2 p) {
  float best = 0.0;
  for (int j = 0, n = int(K(${b})); j < n; j++) {
    int o = ${b + 1} + 4 * j;
    best = max(best, K(o + 2) * max(0.0, 1.0 - length(p - vec2(K(o), K(o + 1))) / K(o + 3)));
  }
  return best;
}`);
      return { store: `V${i}(p)`, tail: '0.0' };
    }
    if (n.kind === 'shore') {
      const kid = go(n.kids[0] as Node, `${path}/shore`, true);
      const b = constants.length;
      constants.push((n.k.length - SHORE_HEAD) / 2, ...n.k);
      defs.push(`float S${i}(vec2 p, float s) {
  float h = ${kid.store};
  float level = K(${b + 1}); float bank = K(${b + 2}); float beach = K(${b + 3}); float lip = K(${b + 4}); float depth = K(${b + 5});
  int n = int(K(${b})); bool closed = K(${b + 6}) > 0.5;
  float best = 1e30; float side = 1.0;
  for (int j = 0; j < n; j++) {
    int j1 = j + 1; if (j1 == n) { if (!closed) break; j1 = 0; }
    vec2 a = vec2(K(${b + 7} + 2 * j), K(${b + 8} + 2 * j));
    vec2 ab = vec2(K(${b + 7} + 2 * j1), K(${b + 8} + 2 * j1)) - a; vec2 ap = p - a;
    float t = clamp(dot(ap, ab) / dot(ab, ab), 0.0, 1.0);
    float d = length(ap - t * ab);
    if (d < best) { best = d; side = ab.x * ap.y - ab.y * ap.x < 0.0 ? 1.0 : -1.0; }
  }
  if (side > 0.0) return level - (min(lip, best * ${LIP_SLOPE.toFixed(7)}) + min(depth, best * beach));
  return min(h, level + (h - level) * smooth01(best / bank));
}`);
      return { store: `S${i}(p, s)`, tail: kid.tail };
    }
    const b = constants.length;
    const arity = n.k.length / (nat.args.filter((a) => a.role === 'uniform').length || 1);
    constants.push(arity, ...n.k); // the term count first: the loop reads it, so a new term is data
    if (n.kind === 'bump') {
      defs.push(`float C${i}(vec2 p) {
  float sw = 0.0; float sd = 0.0; float near = 0.0;
  for (int j = 0, n = int(K(${b})); j < n; j++) {
    int o = ${b + 1} + 4 * j;
    float R = K(o + 3); float r = length(p - vec2(K(o), K(o + 1)));
    if (r >= R) continue;
    float w = pow(1.0 / max(r, 1e-3) - 1.0 / R, 2.0);
    sw += w; sd += w * K(o + 2); near = max(near, 1.0 - r / R);
  }
  return sw <= 0.0 ? 0.0 : sd / sw * smooth01(near / 0.5);
}`);
      return { store: `C${i}(p)`, tail: '0.0' };
    }
    const term = TERMS[n.kind];
    if (term) {
      const w = nat.args.length;
      defs.push(`float C${i}(vec2 p) {
  float sum = 0.0;
  for (int j = 0, n = int(K(${b})); j < n; j++) {
    int o = ${b + 1} + ${w} * j;
    sum += ${term};
  }
  return sum;
}`);
      return { store: `C${i}(p)`, tail: '0.0' };
    }
    if (n.kind !== 'noise') throw new FieldError(`${path}: ${nat.name} has no GLSL`);
    // noise: banded. mode 0 the store part, 1 the tail, 2 whole (the store's texel, what it drops counted as roughness)
    defs.push(`
void N${i}(vec2 p, float s, float f, int mode, inout float rough, inout float sum) {
  for (int j = 0, nt = int(K(${b})); j < nt; j++) {
  int o = ${b + 1} + 4 * j;
  float scale = K(o); float amp = K(o + 1); int oct = int(K(o + 2)); uint seed = uint(K(o + 3));
  int lo = 0; int hi = oct - 1;
  if (mode == 0) { hi = min(oct - 1, int(floor(max(log2(scale / (2.0 * s)), -1.0)))); }
  else if (mode == 1) {
    lo = max(0, int(floor(log2(scale / (3.0 * s)))) + 1);
    hi = min(oct - 1, int(ceil(log2(scale / f))));
    // what is dropped past the finest band kept: the geometric sum of the bands left out, so the roughness is continuous as hi steps
    if (hi + 1 < oct) rough += 2.0 * amp * exp2(-float(hi + 1)) * (1.0 - exp2(-float(oct - hi - 1)));
  }
  for (int k = lo; k <= hi; k++) {
    float lambda = scale * exp2(-float(k)); float a = amp * exp2(-float(k));
    float ws = clamp(lambda / s - 2.0, 0.0, 1.0);
    float wt = mode == 1 ? (1.0 - ws) * clamp(lambda / f - 1.0, 0.0, 1.0) : ws;
    if (mode == 1) rough += a * (1.0 - ws) * (1.0 - clamp(lambda / f - 1.0, 0.0, 1.0));
    if (mode >= 2) rough += a * (1.0 - ws);
    if (mode != 3 && wt > 0.0) sum += a * wt * band(p / lambda, seed * 64u + uint(k));
  }
  }
}
float N${i}_store(vec2 p, float s) { float sum = 0.0; float r = 0.0; N${i}(p, s, 1.0, 0, r, sum); return sum; }
float N${i}_whole(vec2 p, float s) { float sum = 0.0; float r = 0.0; N${i}(p, s, 1.0, 2, r, sum); return sum; }
float N${i}_rough(float s, inout float rough) { float sum = 0.0; vec2 p = vec2(0.0); N${i}(p, s, 1.0, 3, rough, sum); return 0.0; }
float N${i}_tail(vec2 p, float s, float f, inout float rough) { float sum = 0.0; N${i}(p, s, f, 1, rough, sum); return sum; }`);
    if (whole) return { store: `N${i}_whole(p, s)`, tail: `N${i}_rough(s, rough)` };
    return { store: `N${i}_store(p, s)`, tail: `N${i}_tail(p, s, f, rough)` };
  };
  const top = go(root, natives[root.kind].name, false);
  const glsl = `${defs.join('\n')}
float F_store(vec2 p, float s) { return ${top.store}; }
float F_tail(vec2 p, float s, float f, inout float rough) { return ${top.tail}; }
`;
  return { shape: shapeHash(root), value: valueHash(root), constants: Float32Array.from(constants), glsl, passes };
}
