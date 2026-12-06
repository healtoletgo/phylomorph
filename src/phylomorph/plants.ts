// The vegetation study's plant rules, carried over as they were (git tag study-before-core-port, docs/vegetation/study.html),
// drawn through the ink core instead of the study's own renderer. A rule returns parts: strokes with what each is made
// of. Nothing here is new design: where the numbers look arbitrary, they are the study's, and the reference pictures
// (scripts/reference.ts) are what they answer to.
import type { Point, Rgb } from '../ink/index.ts';

const PI = Math.PI;
export const clamp = (t: number, a = 0, b = 1): number => Math.min(b, Math.max(a, t));
export const smooth = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const mixC = (a: Rgb, b: Rgb, t: number): Rgb => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
const mul = (a: Rgb, k: number): Rgb => [a[0] * k, a[1] * k, a[2] * k];
const hex = (s: string): Rgb => [1, 3, 5].map((i) => Number.parseInt(s.slice(i, i + 2), 16)) as unknown as Rgb;
function hueRot(c: Rgb, deg: number): Rgb {
  const a = (deg * PI) / 180;
  const co = Math.cos(a);
  const si = Math.sin(a);
  const k = (1 - co) / 3;
  const q = Math.sqrt(1 / 3) * si;
  return [
    c[0] * (co + k) + c[1] * (k - q) + c[2] * (k + q),
    c[0] * (k + q) + c[1] * (co + k) + c[2] * (k - q),
    c[0] * (k - q) + c[1] * (k + q) + c[2] * (co + k),
  ];
}

// ---------------------------------------------------------------- the study's number streams (one number, a stream per part)
export function partNo(no: number, name: string): number {
  let h = Math.imul((no >>> 0) ^ 0x9e3779b9, 0x85ebca6b);
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 0x01000193);
  h ^= h >>> 15;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 13;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 16;
  return h >>> 0;
}
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const stream = (no: number, name: string): (() => number) => mulberry32(partNo(no, name));

// ---------------------------------------------------------------- colours and the colour light takes through them
export const C = {
  leaf: hex('#4b7932'),
  young: hex('#a9c455'),
  under: hex('#a8bc9e'),
  grass: hex('#5b8737'),
  grassY: hex('#a2c05a'),
  straw: hex('#dbc791'),
  fox: hex('#8ea44d'),
  stem: hex('#587e37'),
  wood: hex('#5f4d3e'),
};
/** the colour light takes through each tissue (0..1, as the study kept it) */
export const TR: Record<string, readonly [number, number, number]> = {
  leaf: [0.58, 0.88, 0.26],
  young: [0.84, 0.97, 0.42],
  grass: [0.7, 0.9, 0.3],
  straw: [1, 0.92, 0.62],
  wood: [0.5, 0.4, 0.3],
};

// ---------------------------------------------------------------- shapes
interface Shape {
  p: number;
  q: number;
  r: number;
  nv?: number;
  serr?: number;
}
export const SHAPES: Record<string, Shape> = {
  lance: { p: 0.6, q: 1.15, r: 0.15, nv: 8 },
  oval: { p: 0.5, q: 0.85, r: 0.3, nv: 6 },
  toothed: { p: 0.55, q: 0.95, r: 0.26, nv: 7, serr: 0.17 },
  round: { p: 0.42, q: 0.42, r: 0.42, nv: 0 },
};
/** each shape's profile: its half-width along it, 1 at its widest */
export const PF: Record<string, (s: number) => number> = {};
for (const [k, sh] of Object.entries(SHAPES)) {
  const { p, q } = sh;
  const m = p / (p + q);
  const nrm = 1 / (m ** p * (1 - m) ** q);
  PF[k] = (s0) => {
    const s = clamp(s0);
    let v = nrm * s ** p * (1 - s) ** q;
    if (sh.serr) {
      const t = (s * 10) % 1;
      const d = sh.serr * smooth(0.12, 0.3, s) * (1 - smooth(0.8, 0.96, s));
      v *= 1 - d + d * t;
    }
    return v;
  };
}

// ---------------------------------------------------------------- paths
export interface Pt {
  x: number;
  y: number;
  a: number;
}
/** a path grown from (x, y), n steps of len/n, heading head(s) */
export function spine(x0: number, y0: number, len: number, n: number, head: (s: number) => number): Pt[] {
  let x = x0;
  let y = y0;
  const P: Pt[] = [{ x, y, a: head(0) }];
  const ds = len / n;
  for (let i = 1; i <= n; i++) {
    const a = head((i - 0.5) / n);
    x += Math.cos(a) * ds;
    y += Math.sin(a) * ds;
    P.push({ x, y, a: head(i / n) });
  }
  return P;
}
export function at(P: readonly Pt[], s: number): Pt {
  const n = P.length - 1;
  const x = clamp(s) * n;
  const i = Math.min(n - 1, Math.floor(x));
  const f = x - i;
  const p = P[i] as Pt;
  const q = P[i + 1] as Pt;
  return { x: p.x + (q.x - p.x) * f, y: p.y + (q.y - p.y) * f, a: p.a + (q.a - p.a) * f };
}
const quadPts = (x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, n = 5): Point[] => {
  const o: Point[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const u = 1 - t;
    o.push([u * u * x0 + 2 * u * t * cx + t * t * x1, u * u * y0 + 2 * u * t * cy + t * t * y1]);
  }
  return o;
};

// ---------------------------------------------------------------- parts
/** what a part is: tissue (a leaf's blade, a stem), or a vein drawn on its tissue */
export type Kind = 'tissue' | 'midrib' | 'vein';
export interface Part {
  kind: Kind;
  path: Point[];
  /** half-width to the study's left (+ normal) and right of the path, as s goes 0..1 along it */
  left: (s: number) => number;
  right: (s: number) => number;
  colour: Rgb;
  /** the colour light takes through it, 0..1 */
  T: readonly [number, number, number];
  /** how much light its tissue lets through (the study's `through`) */
  through: number;
  /** depth, 0 far .. 1 near */
  z: number;
  /** how its surface rounds across it, when not round: a leaf's tissue is folded */
  section?: 'folded' | 'grooved' | 'round';
}
const pts = (P: readonly Pt[]): Point[] => P.map((p) => [p.x, p.y]);

/** The study's stroke(o) for o.P with o.hw or o.hwL/o.hwR: one tissue part, and its veins if it has them. */
function tissue(
  out: Part[],
  o: {
    P: Pt[];
    hl: (s: number) => number;
    hr: (s: number) => number;
    col: Rgb;
    T: readonly [number, number, number];
    through: number;
    z: number;
    veins?: 'net' | 'parallel';
    nv?: number;
    veinW?: number;
    folded?: boolean;
  },
): void {
  out.push({
    kind: 'tissue',
    path: pts(o.P),
    left: o.hl,
    right: o.hr,
    colour: o.col,
    T: o.T,
    through: o.through,
    z: o.z,
    ...(o.folded ? { section: 'folded' as const } : {}),
  });
  if (!o.veins) return;
  // the study drew veins as anti-aliased lines with .8 px of soft edge each side; ink finer than a pixel breaks up, so
  // a vein is never drawn narrower than that line was seen
  for (const v of veinPaths(o)) {
    const hw = (s: number) => Math.max(0.9, 1.6 * v.hw(s));
    out.push({
      kind: v.kind,
      path: v.path,
      left: hw,
      right: hw,
      colour: o.col,
      T: o.T,
      through: o.through,
      z: o.z,
      section: 'round' as const,
    });
  }
}
/** The study's veins(): a midrib that tapers from base to tip, side veins thinner and fading before the margin. */
export function veinPaths(o: {
  P: readonly Pt[];
  hl: (s: number) => number;
  hr: (s: number) => number;
  veins?: 'net' | 'parallel' | 'fan' | null;
  nv?: number;
  veinW?: number;
  z?: number;
}): { kind: Kind; path: Point[]; hw: (s: number) => number }[] {
  const { P, hl, hr } = o;
  const n = P.length - 1;
  const z = o.z ?? 1;
  const vw = Math.max(0.45, (o.veinW ?? 0.7) * (0.6 + 0.4 * z));
  const end = o.veins === 'fan' ? 0.78 : 0.9;
  const nrm = (p: Pt, sd: number): Point => [-Math.sin(p.a) * sd, Math.cos(p.a) * sd];
  const quad = quadPts;
  const out: { kind: Kind; path: Point[]; hw: (s: number) => number }[] = [];
  if (o.veins !== 'fan') {
    const mid: Point[] = [];
    for (let i = 0; i <= n; i++) {
      if (i / n > end) {
        const e = at(P, end);
        mid.push([e.x, e.y]);
        break;
      }
      const p = P[i] as Pt;
      mid.push([p.x, p.y]);
    }
    out.push({ kind: 'midrib', path: mid, hw: (s) => vw * 0.5 * (1.3 - 0.85 * s) });
  }
  if (o.veins === 'net') {
    const nv = o.nv ? o.nv : 6;
    for (let k = 1; k <= nv; k++) {
      const s0 = 0.05 + (0.8 * k) / (nv + 1);
      const s1 = Math.min(0.96, s0 + 0.14);
      const A = at(P, s0);
      const B = at(P, s1);
      for (const sd of [1, -1]) {
        const hf = sd > 0 ? hl : hr;
        const h0 = hf(s0);
        const h1 = hf(s1);
        if (h1 < 2.2) continue;
        // as the study drew it: out from the midrib and on toward the tip, ending short of the margin
        const nA = nrm(A, sd);
        const nB = nrm(B, sd);
        out.push({
          kind: 'vein',
          path: quad(
            A.x,
            A.y,
            A.x + nA[0] * h0 * 0.5 + Math.cos(A.a) * h0 * 0.2,
            A.y + nA[1] * h0 * 0.5 + Math.sin(A.a) * h0 * 0.2,
            B.x + nB[0] * h1 * 0.78,
            B.y + nB[1] * h1 * 0.78,
          ),
          hw: (s) => vw * 0.3 * (1 - 0.7 * s),
        });
      }
    }
  } else if (o.veins === 'parallel') {
    for (const f of [0.5, -0.5]) {
      const line: Point[] = [];
      for (let i = 0; i <= n; i++) {
        const s = i / n;
        if (s > 0.85) break;
        const p = P[i] as Pt;
        const hf = f > 0 ? hl : hr;
        const nn = nrm(p, 1);
        line.push([p.x + nn[0] * hf(s) * f, p.y + nn[1] * hf(s) * f]);
      }
      out.push({ kind: 'vein', path: line, hw: (s) => vw * 0.3 * (1 - 0.6 * s) });
    }
  } else if (o.veins === 'fan') {
    const B = at(P, end);
    const m = at(P, 0.45);
    const p0 = P[0] as Pt;
    for (const f of [-0.6, -0.28, 0, 0.28, 0.6]) {
      const hf = f > 0 ? hl : hr;
      const nn = nrm(B, 1);
      const h = hf(end) * f;
      const hm = hf(0.45) * f * 0.8;
      const nm = nrm(m, 1);
      out.push({
        kind: 'vein',
        path: quad(p0.x, p0.y, m.x + nm[0] * hm, m.y + nm[1] * hm, B.x + nn[0] * h, B.y + nn[1] * h),
        hw: (s) => vw * 0.32 * (1 - 0.6 * s),
      });
    }
  }
  return out;
}

export interface LeafOptions {
  len: number;
  shape?: string;
  z?: number;
  droop?: number;
  /** which way the leaf curls and droops (+1 or -1); by default read from the heading, so a swaying leaf passes its heading at rest */
  side?: 1 | -1;
  pet?: number;
  petW?: number;
  n?: number;
  open?: number;
  flip?: number;
  wf?: number;
  tw?: number;
}
/** The study's leaf(): a petiole, then the blade (two unequal halves, a gentle twist), with its net of veins. */
export function leaf(x0: number, y0: number, a: number, o: LeafOptions): Part[] {
  const out: Part[] = [];
  let x = x0;
  let y = y0;
  const z = o.z ?? 1;
  const gs = o.side ?? (Math.cos(a) >= 0 ? 1 : -1);
  const op = o.open ?? 1;
  const name = o.shape ? o.shape : 'oval';
  const sh = SHAPES[name] as Shape;
  const pf = PF[name] as (s: number) => number;
  const vr = o.n != null ? stream(o.n, 'look') : null;
  const hueD = vr ? (vr() - 0.5) * 8 : 0;
  const litD = vr ? 1 + (vr() - 0.5) * 0.12 : 1;
  const sizeK = vr ? 1 + (vr() - 0.5) * 0.3 : 1;
  const cup = vr ? (vr() - 0.5) * 0.24 : 0;
  const nvD = vr ? Math.round((vr() - 0.5) * 2.2) : 0;
  const tw = vr ? (vr() - 0.5) * 1.2 : 0;
  if ((o.pet ?? 0) > 0.5) {
    const PP = spine(x, y, o.pet ?? 0, 3, (s) => a + 0.2 * gs * s);
    const w = o.petW ? o.petW : 0.9;
    tissue(out, { P: PP, hl: () => w, hr: () => w, col: C.stem, T: TR['leaf'] as never, through: 0.3, z: z - 0.001 });
    const end = PP[3] as Pt;
    x = end.x;
    y = end.y;
  }
  const len = o.len * sizeK;
  if (len < 1) return out;
  const curl = (1 - op) * 2.6;
  const cs = gs;
  const P = spine(
    x,
    y,
    len,
    sh.serr ? 34 : 48,
    (s) => a + (o.droop ?? 0.3) * gs * s ** 1.6 + cs * curl * s ** 2.4 + (o.tw ?? 0) * s,
  );
  const W = len * sh.r * (o.wf ?? 1);
  const twK = (s: number): number => Math.max(0.4, Math.abs(Math.cos(tw * s)));
  const L0 = op >= 1 ? (s: number) => W * pf(s) : (s: number) => W * pf(s) * clamp(op * 1.8 - s * 0.8, 0.07, 1);
  const hl = (s: number): number => L0(s) * (1 + cup) * twK(s);
  const hr = (s: number): number => L0(s) * (1 - cup) * twK(s);
  const col = mul(hueRot(C.leaf, hueD), litD);
  tissue(out, {
    P,
    hl,
    hr,
    col,
    T: TR['leaf'] as never,
    through: 0.84,
    folded: true,
    veins: 'net',
    nv: Math.max(3, (sh.nv ?? 0) + nvD),
    z,
  });
  return out;
}

/** The study's twig: a tapering stroke of wood. */
export function twig(P: Pt[], M: number, z: number): Part[] {
  const hw = (s: number): number => M * 0.007 * (1 - 0.5 * s) + 0.5;
  return [
    { kind: 'tissue', path: pts(P), left: hw, right: hw, colour: C.wood, T: TR['wood'] as never, through: 0.05, z },
  ];
}

export { mixC, PI };
