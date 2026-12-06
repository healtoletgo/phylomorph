// Drawing the vegetation study's recorded parts (growth.ts) through the ink core, and the study's backdrop: its sky,
// the sun ahead of you behind the plants, two hills in haze, and the ground. Parts that look alike and lie next to each
// other in the study's drawing order become one thing, so a plant is a few dozen things however many strokes it has.
import {
  drop,
  type Frame,
  hex,
  INK_TRANSLUCENCY,
  type Point,
  palettes,
  type Rgb,
  type Scene,
  stroke,
} from '../../ink/index.ts';
import { land, ridge } from '../nature.ts';
import { at, clamp } from '../plants.ts';

export const DAY = { top: hex('#4a84c4'), hor: hex('#d2e4ee'), sun: hex('#fff3d4'), amb: 0.6, ink: hex('#141c10') };
export const SUN = { u: 0.64, v: 0.34 };

/** the colour a face shows lit from the front by the sky (the study's ambient, a little of the sky's blue) */
const front = (c: readonly number[]): Rgb => {
  const sky = DAY.top.map((v) => v / 255);
  return [0, 1, 2].map((i) =>
    Math.min(255, (c[i] ?? 0) * DAY.amb * (1 + ((sky[i] ?? 1) - 1) * 0.22)),
  ) as unknown as Rgb;
};
const mixC = (a: readonly number[], b: readonly number[], t: number): number[] =>
  [0, 1, 2].map((i) => (a[i] ?? 0) + ((b[i] ?? 0) - (a[i] ?? 0)) * t);

/** the study's sky, sun and light, hills and ground (soil below it, for a view that shows what is under the ground) */
export function backdrop(s: Scene, ground: number, soil = false): void {
  s.canvas.style.background = `linear-gradient(rgb(${DAY.top.join(' ')}), rgb(${DAY.hor.join(' ')}) ${Math.round(ground * 100)}%)`;
  const p = palettes.gilded;
  s.set({ night: false, palette: { ...p, day: { ...p.day, ground: DAY.hor, light: DAY.sun, ink: DAY.ink } } });
  s.add({
    depth: -2.2,
    material: { colour: [255, 252, 240], glow: 1, translucency: INK_TRANSLUCENCY },
    drops: (f) => [drop(f.w * SUN.u, f.h * SUN.v, (Math.min(f.w, f.h) * 0.03 + 2) ** 2, { warmth: 1 })],
  });
  s.add({
    at: () => ({ box: [SUN.u, SUN.v] }),
    depth: -2,
    light: (f) => ({ radius: 0.55 * Math.max(f.w, f.h), strength: 1 }),
  });
  const HILL = [hex('#a6bdb0'), hex('#86a37e')];
  for (let i = 0; i < 2; i++)
    s.add({
      depth: -1.6 + i * 0.5,
      material: { colour: HILL[i] as Rgb, opacity: 0.8, translucency: INK_TRANSLUCENCY },
      drops: (f) =>
        land(ridge(4127, i + 7, f.w, f.h * (ground - 0.03 + i * 0.015), f.h * (0.04 - i * 0.015)), f.w, f.h),
    });
  s.add({
    depth: 0,
    material: { colour: soil ? hex('#3b3428') : hex('#4f6a3a'), translucency: INK_TRANSLUCENCY },
    drops: (f) => land(() => f.h * ground, f.w, f.h),
  });
}

// ---------------------------------------------------------------- parts to things
interface StudyPt {
  x: number;
  y: number;
  a: number;
}
/** a stroke as the study recorded it (the fields drawing reads) */
interface Recorded {
  P?: StudyPt[];
  hw?: (s: number) => number;
  hwL?: (s: number) => number;
  hwR?: (s: number) => number;
  col?: number[];
  T?: number[];
  through?: number;
  alpha?: number;
  soft?: number;
  line?: boolean;
  flat?: boolean;
  veins?: 'net' | 'parallel' | 'fan' | null;
  nv?: number;
  veinW?: number;
  z?: number;
  glow?: boolean;
  x?: number;
  y?: number;
  r?: number;
  a?: number;
}
interface Item {
  key: string;
  path: Point[];
  left: (s: number) => number;
  right: (s: number) => number;
  material: Record<string, unknown>;
  glow?: { x: number; y: number; r: number };
}
/** ink finer than a pixel breaks up: the study drew its hairlines with .8 px of soft edge each side */
const SEEN = 0.7;
const seen = (hw: (s: number) => number) => (s: number) => Math.max(SEEN, hw(s));
const q = (v: number, k: number): number => Math.round(v * k);

function veinsOf(
  o: Recorded,
  hl: (s: number) => number,
  hr: (s: number) => number,
): { path: Point[]; hw: (s: number) => number }[] {
  const P = o.P as StudyPt[];
  const n = P.length - 1;
  const z = o.z ?? 1;
  const vw = Math.max(0.45, (o.veinW ?? 0.7) * (0.6 + 0.4 * z));
  const end = o.veins === 'fan' ? 0.78 : 0.9;
  const nrm = (p: StudyPt, sd: number): Point => [-Math.sin(p.a) * sd, Math.cos(p.a) * sd];
  const quad = (x0: number, y0: number, cx: number, cy: number, x1: number, y1: number): Point[] =>
    Array.from({ length: 6 }, (_, i) => {
      const t = i / 5;
      const u = 1 - t;
      return [u * u * x0 + 2 * u * t * cx + t * t * x1, u * u * y0 + 2 * u * t * cy + t * t * y1] as Point;
    });
  const out: { path: Point[]; hw: (s: number) => number }[] = [];
  if (o.veins !== 'fan') {
    const mid: Point[] = [];
    for (let i = 0; i <= n; i++) {
      if (i / n > end) {
        const e = at(P, end);
        mid.push([e.x, e.y]);
        break;
      }
      const p = P[i] as StudyPt;
      mid.push([p.x, p.y]);
    }
    out.push({ path: mid, hw: (s) => vw * 0.5 * (1.3 - 0.85 * s) });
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
        const nA = nrm(A, sd);
        const nB = nrm(B, sd);
        out.push({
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
      const pts: Point[] = [];
      for (let i = 0; i <= n; i++) {
        const s = i / n;
        if (s > 0.85) break;
        const p = P[i] as StudyPt;
        const hf = f > 0 ? hl : hr;
        const nn = nrm(p, 1);
        pts.push([p.x + nn[0] * hf(s) * f, p.y + nn[1] * hf(s) * f]);
      }
      out.push({ path: pts, hw: (s) => vw * 0.3 * (1 - 0.6 * s) });
    }
  } else if (o.veins === 'fan') {
    const B = at(P, end);
    const m = at(P, 0.45);
    const p0 = P[0] as StudyPt;
    for (const f of [-0.6, -0.28, 0, 0.28, 0.6]) {
      const hf = f > 0 ? hl : hr;
      const nn = nrm(B, 1);
      const h = hf(end) * f;
      const hm = hf(0.45) * f * 0.8;
      const nm = nrm(m, 1);
      out.push({
        path: quad(p0.x, p0.y, m.x + nm[0] * hm, m.y + nm[1] * hm, B.x + nn[0] * h, B.y + nn[1] * h),
        hw: (s) => vw * 0.32 * (1 - 0.6 * s),
      });
    }
  }
  return out;
}

/** each recorded part as the things it draws: its tissue, and its veins on it */
function itemsOf(parts: readonly Recorded[]): Item[] {
  const out: Item[] = [];
  for (const o of parts) {
    if (o.glow) continue;
    if (o.glow) {
      out.push({
        key: `glow|${q(o.a ?? 0, 20)}`,
        path: [],
        left: () => 0,
        right: () => 0,
        material: { colour: DAY.sun, glow: 0.35, opacity: clamp((o.a ?? 0) * 0.35), translucency: INK_TRANSLUCENCY },
        glow: { x: o.x ?? 0, y: o.y ?? 0, r: o.r ?? 0 },
      });
      continue;
    }
    if (!o.P || o.P.length < 2) continue;
    const hl = o.hwL ?? o.hw ?? (() => 1);
    const hr = o.hwR ?? o.hw ?? (() => 1);
    const thin = o.line ? seen : (f: (s: number) => number) => f;
    const col = o.col ?? [90, 120, 60];
    const through = o.flat ? 0 : (o.through ?? 0.5);
    const alpha = o.alpha ?? 1;
    const soft = (o.soft ?? 0) > 0.5;
    const T = o.T ? (o.T.map((v) => v * 255) as unknown as Rgb) : undefined;
    const c = front(col);
    const path = o.P.map((p) => [p.x, p.y] as Point);
    out.push({
      key: `${q(c[0], 0.25)},${q(c[1], 0.25)},${q(c[2], 0.25)}|${q(through, 20)}|${q(alpha, 20)}|${soft}|${T ? T.map((v) => q(v, 0.1)).join(',') : ''}`,
      path,
      left: thin(hr),
      right: thin(hl),
      material: {
        colour: c,
        merge: soft ? 1 : 0,
        translucency: through,
        opacity: alpha,
        ...(T ? { tint: T } : {}),
      },
    });
    if (o.veins) {
      const vc = front(mixC(col, DAY.ink, 0.45));
      for (const v of veinsOf(o, hl, hr))
        out.push({
          key: `vein|${q(vc[0], 0.25)},${q(vc[1], 0.25)},${q(vc[2], 0.25)}`,
          path: v.path,
          left: seen(v.hw),
          right: seen(v.hw),
          material: { colour: vc, merge: 0, translucency: 0.05, opacity: 0.35 },
        });
    }
  }
  return out;
}

/** runs of items alike in the drawing order, at most n (past n, alike items join wherever they lie) */
function runsOf(items: readonly Item[], n: number): Item[][] {
  const runs: Item[][] = [];
  for (const it of items) {
    const last = runs[runs.length - 1];
    if (last && last[0]?.key === it.key) last.push(it);
    else runs.push([it]);
  }
  if (runs.length <= n) return runs;
  const byKey = new Map<string, Item[]>();
  for (const it of items) {
    const r = byKey.get(it.key);
    if (r) r.push(it);
    else byKey.set(it.key, [it]);
  }
  return [...byKey.values()].slice(0, n);
}

/** draw what record(f) returns, in the study's order, as at most n things at depth about z */
export function grown(s: Scene, record: (f: Frame) => readonly unknown[], z = 0.9, n = 140): void {
  let kept: { f: Frame; runs: Item[][] } | null = null;
  const runsAt = (f: Frame): Item[][] => {
    if (kept?.f !== f) kept = { f, runs: runsOf(itemsOf(record(f) as Recorded[]), n) };
    return kept.runs;
  };
  for (let i = 0; i < n; i++)
    s.add({
      depth: z + i * 1e-4,
      material: (f) => (runsAt(f)[i]?.[0]?.material ?? {}) as never,
      drops: (f) => {
        const run = runsAt(f)[i];
        if (!run) return [];
        return run.flatMap((it) =>
          it.glow
            ? [drop(it.glow.x, it.glow.y, it.glow.r * it.glow.r * 0.25)]
            : stroke(it.path, { left: it.left, right: it.right }),
        );
      },
    });
}
