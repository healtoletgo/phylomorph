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
export interface Native {
  readonly name: string;
  readonly args: readonly Arg[]; // uniform args are the numbers of `k`, in order; varying args are the kids
  readonly out: Type;
  readonly pass: boolean; // false: pointwise, inlines into the fragment; true: reads neighbours (none yet)
  readonly bands: boolean; // octave k -> a contribution, so the store/tail split applies
  readonly cpu: (place: readonly [number, number], k: readonly number[], kids: readonly number[]) => number; // k: every term, packed
}
export interface Node {
  readonly kind: 'noise' | 'cone' | 'add';
  /** the constants: for a native, its terms end to end, `arity` numbers each (a packed sum); empty for add */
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

export const natives: Record<Node['kind'], Native> = {
  noise: {
    name: 'noise',
    args: [
      { name: 'scale', type: 'Length', role: 'uniform' }, // wavelength of octave 0
      { name: 'amp', type: 'Length', role: 'uniform' }, // amplitude of octave 0
      { name: 'octaves', type: 'Length', role: 'uniform' },
      { name: 'seed', type: 'Length', role: 'uniform' },
    ],
    out: 'Length',
    pass: false,
    bands: true,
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
    args: [
      { name: 'x', type: 'Length', role: 'uniform' },
      { name: 'z', type: 'Length', role: 'uniform' },
      { name: 'height', type: 'Length', role: 'uniform' },
      { name: 'radius', type: 'Length', role: 'uniform' },
    ],
    out: 'Length',
    pass: false,
    bands: false,
    cpu: ([x, z], k) => {
      let sum = 0;
      for (let t = 0; t < k.length; t += 4) {
        const [cx, cz, height, radius] = k.slice(t, t + 4) as [number, number, number, number];
        sum += height * Math.max(0, 1 - Math.hypot(x - cx, z - cz) / radius);
      }
      return sum;
    },
  },
  add: {
    name: 'add',
    args: [{ name: 'terms', type: 'Length', role: 'varying' }], // variadic
    out: 'Length',
    pass: false,
    bands: false,
    cpu: (_p, _k, kids) => kids.reduce((a, b) => a + b, 0),
  },
};

// ---- building ----
function make(kind: Node['kind'], k: number[], kids: Node[]): Node {
  const n = natives[kind];
  const uniforms = n.args.filter((a) => a.role === 'uniform').length;
  if (kind === 'add' ? k.length !== 0 : k.length === 0 || k.length % uniforms !== 0)
    throw new FieldError(`${n.name}: expects a multiple of ${uniforms} constants, got ${k.length}`);
  for (const [i, v] of k.entries())
    if (!Number.isFinite(v))
      throw new FieldError(`${n.name}: argument "${n.args[i]?.name}" is not a finite number (${v})`);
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
/** The sum of any number of fields: nested sums are flattened and the terms of one native are packed into one node (see the header). */
export const add = (...terms: Node[]): Node => {
  const flat = terms.flatMap((t) => (t.kind === 'add' ? t.kids : [t]));
  const packed = (Object.keys(natives) as Node['kind'][])
    .filter((kind) => kind !== 'add')
    .map((kind) => ({ kind, k: flat.filter((t) => t.kind === kind).flatMap((t) => t.k) }))
    .filter((g) => g.k.length > 0)
    .map((g) => make(g.kind, g.k, []));
  if (packed.length === 1) return packed[0] as Node;
  return make('add', [], packed);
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
  return natives[n.kind].cpu(
    place,
    n.k,
    n.kids.map((c) => evalField(c, place)),
  );
}

// ---- lowering to GLSL ----
export interface Lowered {
  readonly shape: string;
  readonly value: string;
  /** every constant, in the order the GLSL reads them (K(i)): they go to a texture, never a capped array */
  readonly constants: Float32Array;
  /** `float F_store(vec2 p, float s)` and `float F_tail(vec2 p, float s, float f, inout float rough)`; needs K(), band() */
  readonly glsl: string;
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
`;

export function lower(root: Node): Lowered {
  const constants: number[] = [];
  const defs: string[] = [];
  let id = 0;
  // returns the GLSL expressions of a node's store part and its tail part
  const go = (n: Node, path: string): { store: string; tail: string } => {
    const nat = natives[n.kind];
    if (nat.pass) throw new FieldError(`${path}: ${nat.name} is a pass native; passes are not lowered yet`);
    const i = id++;
    if (n.kind === 'add') {
      const parts = n.kids.map((c, j) => go(c, `${path}/add[${j}]`));
      return { store: parts.map((p) => p.store).join(' + '), tail: parts.map((p) => p.tail).join(' + ') };
    }
    const b = constants.length;
    constants.push(n.k.length / 4, ...n.k); // the term count first: the loop reads it, so a new term is data
    if (n.kind === 'cone') {
      defs.push(`float C${i}(vec2 p) {
  float sum = 0.0;
  for (int j = 0, n = int(K(${b})); j < n; j++) {
    int o = ${b + 1} + 4 * j;
    sum += K(o + 2) * max(0.0, 1.0 - length(p - vec2(K(o), K(o + 1))) / K(o + 3));
  }
  return sum;
}`);
      return { store: `C${i}(p)`, tail: '0.0' };
    }
    // noise: banded, in additive position (only `add` is above it)
    defs.push(`
void N${i}(vec2 p, float s, float f, bool storePart, inout float rough, inout float sum) {
  for (int j = 0, nt = int(K(${b})); j < nt; j++) {
  int o = ${b + 1} + 4 * j;
  float scale = K(o); float amp = K(o + 1); int oct = int(K(o + 2)); uint seed = uint(K(o + 3));
  int lo = 0; int hi = oct - 1;
  if (storePart) { hi = min(oct - 1, int(floor(max(log2(scale / (2.0 * s)), -1.0)))); }
  else {
    lo = max(0, int(floor(log2(scale / (3.0 * s)))) + 1);
    hi = min(oct - 1, int(ceil(log2(scale / f))));
    // what is dropped past the finest band kept: the geometric sum of the bands left out, so the roughness is continuous as hi steps
    if (hi + 1 < oct) rough += 2.0 * amp * exp2(-float(hi + 1)) * (1.0 - exp2(-float(oct - hi - 1)));
  }
  for (int k = lo; k <= hi; k++) {
    float lambda = scale * exp2(-float(k)); float a = amp * exp2(-float(k));
    float ws = clamp(lambda / s - 2.0, 0.0, 1.0);
    float wt = storePart ? ws : (1.0 - ws) * clamp(lambda / f - 1.0, 0.0, 1.0);
    if (!storePart) rough += a * (1.0 - ws) * (1.0 - clamp(lambda / f - 1.0, 0.0, 1.0));
    if (wt > 0.0) sum += a * wt * band(p / lambda, seed * 64u + uint(k));
  }
  }
}
float N${i}_store(vec2 p, float s) { float sum = 0.0; float r = 0.0; N${i}(p, s, 1.0, true, r, sum); return sum; }
float N${i}_tail(vec2 p, float s, float f, inout float rough) { float sum = 0.0; N${i}(p, s, f, false, rough, sum); return sum; }`);
    return { store: `N${i}_store(p, s)`, tail: `N${i}_tail(p, s, f, rough)` };
  };
  const top = go(root, natives[root.kind].name);
  const glsl = `${defs.join('\n')}
float F_store(vec2 p, float s) { return ${top.store}; }
float F_tail(vec2 p, float s, float f, inout float rough) { return ${top.tail}; }
`;
  return { shape: shapeHash(root), value: valueHash(root), constants: Float32Array.from(constants), glsl };
}
