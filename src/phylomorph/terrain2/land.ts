// The land compiler: config.land (pointwise steps) -> one GLSL function `float land(vec2 xz)`, in metres (-Z north, xz in metres from the origin).
// Structure makes the text; values are uniforms (u_N[16] per step instance: the step's values in params order, the seed at 10, extras at 11+), so a slider
// re-uploads and never recompiles. The sources are terrain/'s own step files, each copy renamed per instance (functions, uniforms) by this file.

import cells from '../terrain/cells.glsl';
import cone from '../terrain/cone.glsl';
import flat from '../terrain/flat.glsl';
import island from '../terrain/island.glsl';
import { isRange, OPS, stepParams } from '../terrain/language.js';
import noise from '../terrain/noise.glsl';

type Step = { op: string; seed?: number; off?: boolean; with?: Step[]; lands?: Step[][]; [k: string]: unknown };
export type Compiled = { glsl: string; uniforms: [string, number[]][]; notes: string[] };

const SOURCES: Record<string, string> = { cells, cone, flat, island, noise };
const UNSUPPORTED = new Set([
  'gullies',
  'blur',
  'sharpen',
  'round',
  'detail',
  'warp',
  'carve',
  'replace',
  'mask',
  'scatter',
]);
// what the shared pieces of a step file read (the page's own prelude, as constants: a bake is over metres, one texel is uPix * 2 of them)
export const PRELUDE = `const vec3 iResolution = vec3(1.0); const float uSize = 1.0; const vec2 uOff = vec2(0.0); uniform float uPix;
float hashM(vec2 p) { uvec2 u = uvec2(ivec2(floor(p)));
  uint a = u.y * 747796405u + 2891336453u; a = ((a >> ((a >> 28u) + 4u)) ^ a) * 277803737u; a = (a >> 22u) ^ a;
  uint v = u.x + a; uint b = v * 747796405u + 2891336453u; b = ((b >> ((b >> 28u) + 4u)) ^ b) * 277803737u; b = (b >> 22u) ^ b; return float(b) / 4294967296.0; }
float vnoiseM(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hashM(i), hashM(i + vec2(1, 0)), f.x), mix(hashM(i + vec2(0, 1)), hashM(i + vec2(1, 1)), f.x), f.y); }
float softMax(float a, float b, float k) { k = max(k, 1e-4); float h = clamp(0.5 + 0.5 * (a - b) / k, 0.0, 1.0); return mix(b, a, h) + k * h * (1.0 - h); }
float softMin(float a, float b, float k) { k = max(k, 1e-4); float h = clamp(0.5 - 0.5 * (a - b) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }
`;

// a small seeded generator (the same numbers terrain/ draws from, so a ranged land is the same land)
const rngOf = (seed: number) => {
  let a = (seed * 2654435761 + 12345) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
type Param = { n: string; step?: number; polar?: string; options?: string[]; def: number };
// where u (0..1) falls in a range: a distance range is a ring (drawn by area), an angle range runs counter-clockwise from a to b
const drawIn = (q: Param, a: number, b: number, u: number): number => {
  if (q.polar === 'ring') return Math.sqrt(a * a + u * (b * b - a * a));
  const v = q.polar === 'sector' ? (a + u * (b >= a ? b - a : b + 360 - a)) % 360 : a + u * (b - a);
  return (q.step ?? 0) >= 1 && !q.polar ? Math.round(v) : v;
};
// ranged values are drawn from the step's own seed and its place (index) in its list; the placing values (polar) draw last
function resolve(st: Step, idx: number): Step {
  const ps = (stepParams(st) as Param[]).filter((q) => !q.options && isRange(st[q.n]));
  if (!ps.length) return st;
  ps.sort((p, q) => Number(!!p.polar) - Number(!!q.polar));
  const rnd = rngOf(((st.seed as number | undefined) ?? 0) * 1000003 + idx * 131 + 17);
  const out = { ...st };
  for (const q of ps) {
    const [a, b] = st[q.n] as [number, number];
    out[q.n] = drawIn(q, a, b, rnd());
  }
  return out;
}

const num = (x: unknown, dflt: number): number => {
  const v = isRange(x) ? ((x as number[])[0] ?? 0) / 2 + ((x as number[])[1] ?? 0) / 2 : x;
  return typeof v === 'number' && Number.isFinite(v) ? v : dflt;
};

// one copy of a source file: functions and uniforms renamed with the instance's number
function instance(op: string, n: number): string {
  const text = SOURCES[op] ?? '';
  let out = text;
  const names = [...text.matchAll(/^(?:float|vec2|vec3|vec4|uint|int|bool|void)\s+(\w+)\s*\(/gm)].map(
    (m) => m[1] as string,
  );
  for (const f of names) out = out.replace(new RegExp(`\\b${f}\\b`, 'g'), `${f}_${n}`);
  return `#define uV u_${n}\n#define uSeed u_${n}[10]\n${out}\n#undef uV\n#undef uSeed\nfloat src_${n}(vec2 xz) { vec4 c = vec4(0.0); mainImage_${n}(c, xz * 0.5 + 0.5); return c.x; }\n`;
}

export function compile(land: unknown): Compiled {
  const fns: string[] = [];
  const uniforms: [string, number[]][] = [];
  const notes: string[] = [];
  let count = 0;
  const note = (s: string) => {
    if (!notes.includes(s)) notes.push(s);
  };
  const values = (st: Step, extra: number[] = []): [string, string] => {
    const n = count++;
    const op = OPS[st.op];
    const v: number[] = new Array(16).fill(0);
    stepParams(st).forEach((q: { n: string; def: number; options?: string[] }, i: number) => {
      v[i] = q.options ? Math.max(0, q.options.indexOf(st[q.n] as string)) : num(st[q.n], q.def);
    });
    if (op?.seeded || st.seed !== undefined) v[10] = num(st.seed, 0);
    extra.forEach((e, i) => {
      v[11 + i] = e;
    });
    uniforms.push([`u_${n}`, v]);
    return [`u_${n}`, String(n)];
  };
  const landFn = (list: Step[]): string => {
    const name = `land_${fns.length}`;
    const slot = fns.length;
    fns.push('');
    const body: string[] = ['float h = 0.0;'];
    list.forEach((st0, k) => {
      const st = resolve(st0, k);
      const def = OPS[st.op];
      if (!def) {
        note(`unknown step ${st.op}: passed through`);
        return;
      }
      if (st.off) return;
      const g = def.group;
      if (g === 'source' && k === 0) {
        const [, n] = values(st);
        fns.push(instance(st.op, Number(n)));
        body.push(`h = src_${n}(xz);`);
      } else if (g === 'source') note(`${st.op} after the first step is not a step: passed through`);
      else if (UNSUPPORTED.has(st.op)) note(`${st.op}: not supported yet, passed through`);
      else if (st.op === 'curve') {
        const [u] = values(st);
        body.push(`{ float t = pow(max(h / ${u}[2], 0.0), ${u}[0]); h = (0.5 + (t - 0.5) * ${u}[1]) * ${u}[2]; }`);
      } else if (st.op === 'terraces') {
        const [u] = values(st);
        body.push(
          `{ float t = h / ${u}[0], w = 0.02 + 0.48 * ${u}[1]; h = (floor(t) + smoothstep(0.5 - w, 0.5 + w, fract(t))) * ${u}[0]; }`,
        );
      } else if (st.op === 'union') {
        const [u] = values(st);
        (st.lands ?? []).forEach((other, i) => {
          const f = landFn(other);
          const how = st['how'] as string;
          body.push(
            how === 'min'
              ? `h = softMin(h, ${f}(xz), ${u}[1]);`
              : how === 'sum'
                ? `h = h + ${f}(xz);`
                : how === 'mean'
                  ? `h = h * ${(i + 1) / (i + 2)} + ${f}(xz) * ${1 / (i + 2)};`
                  : `h = softMax(h, ${f}(xz), ${u}[1]);`,
          );
        });
      } else if (['blend', 'regions', 'multiply'].includes(st.op)) {
        const f = landFn(st.with ?? []);
        const w0 = st.with?.[0];
        const dh = w0 ? num(resolve(w0, 0)['height'], 1) : 1;
        const [u] = values(st, [dh > 0 ? dh : 1]);
        if (st.op === 'blend') body.push(`h = mix(h, ${f}(xz), ${u}[0]);`);
        else if (st.op === 'multiply') body.push(`h = h * mix(1.0, ${f}(xz) / ${u}[11], ${u}[0]);`);
        else
          body.push(
            `{ vec2 q = xz / ${u}[0] * 3.0 + ${u}[10] * vec2(7.13, 3.71); float n = 0.6 * vnoiseM(q) + 0.3 * vnoiseM(q * 2.1 + 7.0) + 0.1 * vnoiseM(q * 4.3 + 3.0);` +
              ` float t = 0.5 + (0.5 - ${u}[1]) * 0.4; h = mix(h, ${f}(xz), smoothstep(t - ${u}[2], t + ${u}[2], n)); }`,
          );
      }
    });
    fns[slot] = `float ${name}(vec2 xz) {\n  ${body.join('\n  ')}\n  return h;\n}\n`;
    return name;
  };
  const top = landFn(Array.isArray(land) ? (land as Step[]) : []);
  // the first function is the outermost; nested ones are defined before use, so emit in reverse order of creation
  const order = [...fns].reverse().join('\n');
  const decls = uniforms.map(([n]) => `uniform float ${n}[16];`).join('\n');
  return { glsl: `${PRELUDE}${decls}\n${order}\nfloat land(vec2 xz) { return ${top}(xz); }\n`, uniforms, notes };
}
