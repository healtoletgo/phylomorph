// The land compiler: config.land (pointwise steps) -> one GLSL function `float land(vec2 xz)`, in metres (-Z north, xz in metres from the origin).
// Structure makes the text; values are uniforms (u_N[16] per step instance: the step's values in params order, the seed at 10, extras at 11+), so a slider
// re-uploads and never recompiles. The sources are the first terrain page's own step files, each copy renamed per instance (functions, uniforms) by this file.

import cells from './cells.glsl';
import { coastOf, SEA_DEFAULTS } from './coast.ts';
import cone from './cone.glsl';
import { BED_VERTS, MAX_BEDS, sampleCourse, xzOf } from './course.ts';
import flat from './flat.glsl';
import island from './island.glsl';
import {
  type Course,
  isCourses,
  isMaterial,
  isRange,
  type Land,
  MATERIALS,
  MAX_COURSES,
  mixesCourses,
  type Num,
  opOf,
  type Point,
  type Range,
  type Step,
  setValue,
  stepParams,
  valueAt,
  valueIn,
} from './language.ts';
import { rngOf } from './math.ts';
import noise from './noise.glsl';
import path from './path.glsl';
import pathcourses from './pathcourses.glsl';
import resolved from './resolved.glsl';
import { ROUTES, routeKey } from './route.ts';
import { bin, centres, SCATTER_CAP, type Scatter, VARIANTS } from './scatter.ts';
import sea from './sea.glsl';
import sector from './sector.glsl';

/** uniforms: how many of the land's uniforms (from the first) this pass declares, and so is given */
export type Pass = {
  glsl: string;
  reads: number[];
  final: boolean;
  scatters: number[];
  beds?: number[];
  uniforms: number;
  /** a pass that is no part of the land: the land before a trench with no written level, which levels.ts bakes once over the trench's own frame to find the trench's levels */
  level?: boolean;
};
/** a sea's or a trench's polyline (course.ts) as the texture its shader reads: one texel a vertex (x, z, width, depth) */
export type BedTexture = {
  n: number;
  w: number;
  h: number;
  data: Float32Array;
  /** a trench with no written level: its level at each vertex is the ground's (the land before it, found by pass `pass`), a running minimum down the course, written into row 1 `.x` by levels.ts; `verts` how many vertices */
  ground?: { pass: number; verts: number };
};
/** a land as passes in order (the last is the land itself; the others bake a texture the later ones read); reach: metres a neighbourhood step looks to the side */
export type Compiled = {
  passes: Pass[];
  uniforms: [string, number[]][];
  notes: string[];
  reach: number;
  scatters: Scatter[];
  /** the polyline textures, one a sea or a trench */
  beds: BedTexture[];
  /** each blur and ball (the step, its metres): a level whose texel is wider widens it to the texel */
  scales: Scale[];
  /** the fine levels' program: `land(xz)` is the land's tail, its octaves a sample `footprint` wide shows and one `footprintAbove` wide did not; `names` the land's uniforms it declares */
  fine: { glsl: string; names: string[]; frag: { glsl: string; names: string[] } };
  /** the land says a material somewhere: its passes carry the coverage (a rock and a snow share, in zw of each baked texture) and the final pass writes it */
  material: boolean;
};
export type Scale = { op: string; m: number };
/** how many copies the scatter's shader reads for one point (its loop's end) */
const MAX_COPIES_READ = 4096;
/** the most places a course of a path of plain courses holds (a block of uniforms each); a path, a pin and a trench hold as many as they are given, in a texture */
const MAX_COURSE_POINTS = 8;
/** the longest list of places a shader loop will read (the loop's bound; the texture is as wide as the list) */
export const POINT_LIMIT = 4096;

/** the material's side of the prelude, only for a land that names a material (the others compile to exactly what they did): gMat is the coverage (rock, snow, grass) of the land being evaluated at gMP; every write is where xz == gMP, as the relief's are where xz == gXZ */
export const MAT_PRELUDE = `vec3 gMat = vec3(0.0); vec2 gMP = vec2(1e30);
`;
const usesMaterial = (land: Land): boolean =>
  land.some((st) => !st.off && (st.material !== undefined || (st.with ?? []).some(usesMaterial)));

/** how many straight pieces a path's span between two places is drawn in (Terrain's 10; the water lab asks for finer, so its bends are smooth) */
let pathPieces = 10;
const SOURCES: Record<string, string> = { cells, cone, flat, island, noise, path, pathcourses, sea, sector };
// what the shared pieces of a step file read (the page's own prelude, as constants: a bake is over metres, its footprint is one texel of them)
export const PRELUDE = `${resolved}// relief: the slope variance (m/m squared) the octaves a sample leaves out stand for. gRoughness gathers it over one place (gXZ, the place being baked: a tap at another place adds none);
// a source sets gRough for its own evaluation; gMax is how many octaves of a band a fragment may add (the governor's)
const float ROUGHNESS_K = 1.5;
float gWater = 0.0; // the water's level above the sea at gXZ (a trench's river; 0 over the sea): what the levels bake as the water channel
vec2 gFlow = vec2(0.0); // the water's velocity at gXZ, m/s (x, z): a trench's current down its bed and the plume past its mouth; what the levels bake as the flow channel
float gRoughness = 0.0, gRough = 0.0, gPix = 0.0, gPixRough = 0.0; vec2 gXZ = vec2(1e30); int gMax = 1000000;
// the level above's grid in a fine level (origin x, z; extent; texels a side), as that level is read (Catmull-Rom, weights crWeights); z 0 where there is none
vec4 gUp = vec4(0.0);
vec4 crWeights(float f) { float f2 = f * f, f3 = f2 * f; return vec4(-0.5 * f3 + f2 - 0.5 * f, 1.5 * f3 - 2.5 * f2 + 1.0, -1.5 * f3 + 2.0 * f2 + 0.5 * f, 0.5 * f3 - 0.5 * f2); }
const vec3 iResolution = vec3(1.0); const float uSize = 1.0; const vec2 uOff = vec2(0.0);
float hashM(vec2 p) { uvec2 u = uvec2(ivec2(floor(p)));
  uint a = u.y * 747796405u + 2891336453u; a = ((a >> ((a >> 28u) + 4u)) ^ a) * 277803737u; a = (a >> 22u) ^ a;
  uint v = u.x + a; uint b = v * 747796405u + 2891336453u; b = ((b >> ((b >> 28u) + 4u)) ^ b) * 277803737u; b = (b >> 22u) ^ b; return float(b) / 4294967296.0; }
float vnoiseM(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hashM(i), hashM(i + vec2(1, 0)), f.x), mix(hashM(i + vec2(0, 1)), hashM(i + vec2(1, 1)), f.x), f.y); }
float softMax(float a, float b, float k) { k = max(k, 1e-4); float h = clamp(0.5 + 0.5 * (a - b) / k, 0.0, 1.0); return mix(b, a, h) + k * h * (1.0 - h); }
float softMin(float a, float b, float k) { k = max(k, 1e-4); float h = clamp(0.5 - 0.5 * (a - b) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }
`;

// where u (0..1) falls in a range: a distance range is a ring (drawn by area), an angle range runs counter-clockwise from a to b
const drawIn = (q: Num, a: number, b: number, u: number): number => {
  if (q.polar === 'ring') return Math.sqrt(a * a + u * (b * b - a * a));
  const v = q.polar === 'sector' ? (a + u * (b >= a ? b - a : b + 360 - a)) % 360 : a + u * (b - a);
  return q.step >= 1 && !q.polar ? Math.round(v) : v;
};
// ranged values are drawn from the step's own seed and its place (index) in its list; the placing values (polar) draw last
function drawRanges(st: Step, idx: number, salt = 0): Step {
  const ps = stepParams(st).filter((q): q is Num => q.kind === 'num' && isRange(valueIn(st, q)));
  if (!ps.length) return st;
  ps.sort((p, q) => Number(!!p.polar) - Number(!!q.polar));
  const rnd = rngOf((st.seed ?? 0) * 1000003 + idx * 131 + salt * 7919 + 17);
  const out = { ...st };
  for (const q of ps) {
    const r = valueIn(st, q);
    if (isRange(r)) setValue(out, q, drawIn(q, r[0], r[1], rnd()));
  }
  return out;
}

// one copy of a source file: functions and uniforms renamed with the instance's number
function instance(op: string, n: number): string {
  const text = SOURCES[op] ?? '';
  let out = text
    .replaceAll('PATH_PIECES', String(pathPieces))
    .replaceAll('POINT_LIMIT', String(POINT_LIMIT))
    .replaceAll('MAX_COURSES', String(MAX_COURSES))
    .replaceAll('BED_VERTS', String(BED_VERTS))
    .replaceAll('MAX_BEDS', String(MAX_BEDS))
    .replaceAll('BEDS', `bd_${n}`);
  for (const f of definedIn(text)) out = out.replace(new RegExp(`\\b${f}\\b`, 'g'), `${f}_${n}`);
  return `#define uV u_${n}\n#define uSeed u_${n}[10]\n${out}\n#undef uV\n#undef uSeed\nfloat src_${n}(vec2 xz) { vec4 c = vec4(0.0); gRough = 0.0; mainImage_${n}(c, xz * 0.5 + 0.5); if (xz == gXZ) gRoughness += gRough; return c.x; }\n`;
}

const GHASH = `vec2 ghash(ivec2 c, int seed, int i) {
  uint h = uint(c.x) * 374761393u ^ uint(c.y) * 668265263u ^ uint(seed + 1) * 1442695041u ^ uint(i + 1) * 2246822519u;
  h = (h ^ (h >> 13)) * 1274126177u; h ^= h >> 16;
  uint k = h * 2654435761u; k = (k ^ (k >> 15)) * 2246822519u; k ^= k >> 13;
  return vec2(float(h) / 4294967296.0, float(k) / 4294967296.0); }
`;

// gullies from taps: the slope is four more evaluations of `pre` (the land so far), metres throughout; R0 is the width the shaping was tuned at
const gullies = (n: number, u: string, pre: string) => `float gu_${n}(vec2 xz) {
  const float U0 = 396.0, R0 = 1500.0;
  float e = 1.5 * footprint;
  vec2 g = vec2(${pre}(xz + vec2(e, 0.0)) - ${pre}(xz - vec2(e, 0.0)), ${pre}(xz + vec2(0.0, e)) - ${pre}(xz - vec2(0.0, e))) / (2.0 * e) * (R0 / U0);
  float h = ${pre}(xz) / U0;
  int oct = int(${u}[1]), seed = int(${u}[10]);
  float gain = ${u}[2], angle = radians(${u}[4]), sharp = ${u}[5], br = ${u}[6];
  float acc = 0.0, a = ${u}[3] / U0, f = 1.0 / ${u}[0];
  vec2 dacc = vec2(0.0);
  float mask = 1.0, prevF = clamp((h - 0.35) / 0.35, -1.0, 1.0), L = 0.7 * max(length(g), 0.5);
  for (int i = 0; i < 8; i++) {
    if (i >= oct) break;
    if (resolved(1.0 / f, footprint) < 1.0) { // this octave and the finer are not whole at this footprint: they are relief (the slope of a wave a metres high every 1/f)
      float va = 0.0;
      for (int j = 0; j < 8; j++) { if (j >= oct - i) break; float sl = ROUGHNESS_K * a * U0 * f * exp2(float(j)) * pow(gain, float(j)); dropped(va, sl * sl, 0.0); }
      if (xz == gXZ) gRoughness += va;
      break;
    }
    vec2 G = g + dacc * (1.0 + 2.0 * br);
    float gl = length(g + dacc), sa = atan(gl * U0 / R0);
    float gate = ${u}[4] <= 0.0 ? 1.0 : smoothstep(angle - radians(8.0), angle + radians(8.0), sa);
    if (${u}[4] <= 0.0 && i == 0) gate = smoothstep(0.0, 0.05, gl * U0 / R0);
    mask *= gate;
    float gn = length(G);
    vec2 dir = gn > 1e-6 ? G / gn : vec2(1.0, 0.0), perp = vec2(-dir.y, dir.x);
    vec2 q0 = xz * f; ivec2 b = ivec2(floor(q0));
    float sv = 0.0, sdv = 0.0, sw = 0.0, sc = 0.0, ss = 0.0;
    for (int j = -1; j <= 2; j++) for (int k = -1; k <= 2; k++) {
      ivec2 c = b + ivec2(k, j);
      vec2 d = q0 - (vec2(c) + ghash(c, seed, i));
      float w = max(exp(-2.5 * dot(d, d)) - 0.01, 0.0), x = dot(d, perp), ph = 6.283185307 * x;
      float cs = cos(ph), sn = sin(ph), tr = 1.0 - 4.0 * abs(fract(x + 0.5) - 0.5), dtr = -4.0 * sign(fract(x + 0.5) - 0.5);
      sv += w * mix(cs, tr, sharp); sdv += w * mix(-sn * 6.283185307, dtr, sharp) * f * R0; sw += w; sc += w * cs; ss += w * sn;
    }
    sw = max(sw, 1e-6);
    float nrm = 1.0 / mix(1.0, max(length(vec2(sc, ss)) / sw, 0.3), 0.6);
    float wave = sv / sw * nrm, slope = sdv / sw * nrm;
    float fd = mix(prevF, wave, mix(1.0, mask, sharp)); prevF = fd;
    acc += a * fd;
    dacc += mask * a * slope * perp + br * L * sign(slope) * perp;
    f *= 2.0; a *= gain;
  }
  return (h + acc) * U0;
}
`;

// a Gaussian blur of the texture of pass `src` along `dir`, sigma in metres (an expression)
const blur1 = (name: string, src: number, dir: string, sigma: string) => `float ${name}(vec2 xz) {
  float s = (${sigma}) / footprint;
  if (s < 0.5) return TH_${src}(xz); // narrower than half a footprint: nothing at this level for it to remove, the identity
  float stride = max(1.0, s / 8.0);
  int n = int(ceil(3.0 * s / stride)); float sum = 0.0, wt = 0.0;
  for (int k = -64; k <= 64; k++) { if (abs(k) > n) continue; float x = float(k) * stride, w = exp(-0.5 * x * x / (s * s)); sum += w * TH_${src}(xz + ${dir} * x * footprint); wt += w; }
  return sum / wt; }
`;
// the rolling ball: pass 0 erodes (min of h - ball), pass 1 dilates (max of h + ball); r in metres
const ball = (name: string, src: number, up: boolean, r: string) => `float ${name}(vec2 xz) {
  float R = ${r} / footprint;
  if (R < 0.5) return TH_${src}(xz); // narrower than half a footprint: the identity
  R = max(R, 1.0); float stride = max(1.0, floor(R / 12.0 + 0.5)); float best = ${up ? '-1e9' : '1e9'};
  for (int j = -12; j <= 12; j++) for (int i = -12; i <= 12; i++) {
    vec2 d = vec2(i, j) * stride; float r2 = dot(d, d); if (r2 > R * R) continue;
    float g = r2 == 0.0 ? 0.0 : (sqrt(R * R - r2) - R) * footprint, h = TH_${src}(xz + d * footprint);
    best = ${up ? 'max(best, h + g)' : 'min(best, h - g)'}; }
  return best; }
`;

/** the functions a piece of GLSL defines at the left margin */
const definedIn = (text: string): string[] =>
  [...text.matchAll(/^(?:float|vec[234]|mat[234]|uint|int|bool|void)\s+(\w+)\s*\(/gm)].map((m) => m[1] as string);

/** `pieces`: the straight pieces of a path's span (10 for Terrain). `texel`: the texel of the finest level that bakes the whole land; the levels finer than it add only the land's tail */
export function compile(land: Land, texel = 1000 / 1024, pieces = 10): Compiled {
  pathPieces = pieces;
  const fns: string[] = [];
  const uniforms: [string, number[]][] = [];
  const notes: string[] = [];
  const marks: { entry: string; nfns: number; nuni: number }[] = [];
  let count = 0;
  let reach = 0;
  let ghash = false;
  let salt = 0; // the land's own, inside a scatter's copy: which variant
  let raw = false; // the next land's first step is a copy: centred
  let depth = 0; // how deep in lands within lands: 1 is the land itself
  const bandable = new Map<string, number>(); // a land that is one noise under masks: its function, and the noise's number (the tail's pieces)
  /** the lands the land's last steps sum in: a union's sum adds its land whole; a replace's sum adds it by the slope and height test (`test`: the step's uniforms), which the fine levels read from the level above */
  const tailPieces: { f: string; test?: string }[] = [];
  const noises: { n: number; op: string; scale: number; finest: number; seed: number }[] = []; // every noise or cells source made
  const scatters: Scatter[] = [];
  const bedTextures: BedTexture[] = [];
  const levelPasses = new Set<number>(); // the passes that find a trench's ground levels
  const groundOf = new Map<string, number>(); // a course (its places) -> the pass that found its levels: the same course again (the bare trench) takes the same levels
  const note = (s: string) => {
    if (!notes.includes(s)) notes.push(s);
  };
  const mat = usesMaterial(land);
  const prelude = mat ? PRELUDE + MAT_PRELUDE : PRELUDE;
  /** a statement that evaluates another land (which leaves its own material in gMat) keeps this land's material */
  const keep = (code: string): string => (mat ? `{ vec3 m0 = gMat; ${code} gMat = m0; }` : code);
  const scales: Scale[] = []; // the blurs and balls: their metres, for the levels to say where a texel is wider
  /** a number (a range's middle); an absent one is the default, a present one that is not a number is said, with `what` */
  const num = (x: unknown, dflt: number, what: string): number => {
    const v = isRange(x) ? x[0] / 2 + x[1] / 2 : x;
    if (typeof v === 'number' && Number.isFinite(v)) return v;
    if (x !== undefined) note(`${what} is ${JSON.stringify(x)}, not a number: used ${dflt}`);
    return dflt;
  };
  const uniformsOf = (st: Step, extra: number[] = []): [string, string] => {
    const n = count++;
    const op = opOf(st.op);
    const followed = st.op === 'path' && (st.with?.[0]?.length ?? 0) > 0; // a path that follows the low ground of a land
    const route = followed ? ROUTES.get(routeKey(st)) : undefined;
    if (followed && !route)
      note(
        'path: it follows the low ground of a land, but no course was found for it (needs the GPU): drawn as the smooth curve through its places',
      );
    const courses = st.op === 'path' ? valueAt(st, 'points') : undefined;
    const v: number[] = new Array(isCourses(courses) ? 16 + 28 * MAX_COURSES : 16).fill(0);
    if (st.op === 'sea') {
      // a sea: its coast is sampled once by coast.ts into a one-row texture (bd_N); the uniforms are how many vertices, the depth and the tangent of the beach slope (sea.glsl)
      const pts = valueAt(st, 'points');
      const list = Array.isArray(pts) ? (pts as readonly Point[]) : [];
      if (!Array.isArray(pts)) note(`sea: coast is ${JSON.stringify(pts)}, not a list of places: the sea is left out`);
      else if (list.length > BED_VERTS)
        note(`sea: the coast holds ${list.length} places, at most ${BED_VERTS} (its polyline's vertices) are used`);
      const coast = coastOf(
        {
          points: list,
          depth: num(valueAt(st, 'depth'), SEA_DEFAULTS.depth, 'sea: depth'),
          slope: num(valueAt(st, 'slope'), SEA_DEFAULTS.slope, 'sea: slope'),
        },
        note,
      );
      if (!coast && Array.isArray(pts))
        note(
          `sea: the coast holds ${list.length} place${list.length === 1 ? '' : 's'}, at least 2 are needed: the sea is left out`,
        );
      const data = new Float32Array(4 * BED_VERTS * MAX_BEDS); // (a sea left out has no vertices: the shader cuts nothing)
      if (coast) {
        v[0] = coast.verts.length;
        v[1] = coast.depth;
        v[2] = coast.tan;
        coast.verts.forEach((q, i) => {
          data.set([q.x, q.z, 0, 0], 4 * i);
        });
      }
      bedTextures.push({ n, w: BED_VERTS, h: MAX_BEDS, data });
      uniforms.push([`u_${n}`, v]);
      return [`u_${n}`, String(n)];
    }
    if (st.op === 'trench') {
      // a trench: its course is sampled once (course.ts) into a two-row texture (bd_N): row 0 x, z, width, depth; row 1 level, radius (trench in shapes.ts is this)
      const pts = valueAt(st, 'points');
      const list = Array.isArray(pts) && !isCourses(pts) ? (pts as readonly Point[]) : [];
      if (list.length < 2)
        note(
          `trench: the course holds ${list.length} place${list.length === 1 ? '' : 's'}, at least 2 are needed: nothing is cut`,
        );
      if (list.length > BED_VERTS)
        note(`trench: the course holds ${list.length} places, at most ${BED_VERTS} (its polyline's vertices) are used`);
      const own = (k: 'width' | 'depth' | 'level' | 'radius', dflt: number) =>
        num(valueAt(st, k), dflt, `trench: ${k}`);
      const [w0, d0, l0, y0] = [own('width', 6), own('depth', 1), own('level', 0), own('radius', 30)];
      const at = (k: 'width' | 'depth' | 'level' | 'radius', i: number, dflt: number) =>
        num(list[i]?.[k], dflt, `trench: place ${i + 1} ${k}`);
      const used = list.slice(0, BED_VERTS);
      const { verts } = sampleCourse(
        used.map(xzOf),
        { amplitude: 0, scale: 30, seed: 0 },
        [0, 0],
        [0, 0],
        used.map((_, i) => [at('level', i, l0), at('radius', i, y0), at('width', i, w0), at('depth', i, d0)]),
      );
      const data = new Float32Array(4 * BED_VERTS * 2);
      if (list.length >= 2) {
        v[0] = verts.length;
        verts.forEach((q, i) => {
          const c = q.v as number[];
          data.set([q.x, q.z, c[2] as number, c[3] as number], 4 * i);
          data.set([c[0] as number, c[1] as number, 0, 0], 4 * (BED_VERTS + i));
        });
      }
      v[1] = num(valueAt(st, 'bare'), 0, 'trench: bare');
      v[2] = num(valueAt(st, 'discharge'), 0, 'trench: discharge');
      bedTextures.push({ n, w: BED_VERTS, h: 2, data });
      uniforms.push([`u_${n}`, v]);
      return [`u_${n}`, String(n)];
    }
    if (isCourses(courses)) {
      // a path of courses: a block of 28 each (path.glsl); the step's own values are what a course leaves out
      if (followed) note('path: courses do not follow the low ground of a land (`with`): drawn as their own curves');
      if (courses.length > MAX_COURSES)
        note(
          `path: ${courses.length} courses, at most ${MAX_COURSES} are joined: only the first ${MAX_COURSES} are used`,
        );
      if (
        courses.some((c) =>
          ['width', 'depth', 'slope', 'flow'].some((k) => (c as Record<string, unknown>)[k] !== undefined),
        )
      )
        note(
          "path: a course with width, depth, slope or flow is a river bed, and path beds are retired (a bed is a `trench`; Landfall's rivers are trenches): those values are not read",
        );
      const own = (k: string, dflt: number) => num(valueAt(st, k), dflt, `path: ${k}`);
      const used = courses.slice(0, MAX_COURSES);
      used.forEach((c, k) => {
        const b = 16 + 28 * k;
        const pts = c.points.slice(0, MAX_COURSE_POINTS);
        if (c.points.length > MAX_COURSE_POINTS)
          note(`path: course ${k + 1} holds ${c.points.length} places, only the first ${MAX_COURSE_POINTS} are used`);
        if (pts.length < 2)
          note(
            `path: course ${k + 1} holds ${pts.length} place${pts.length === 1 ? '' : 's'}, at least 2 are needed: it is left out`,
          );
        const get = (key: keyof Course, dflt: number) =>
          num(c[key] ?? valueAt(st, key), dflt, `path: course ${k + 1} ${key}`);
        v[b] = pts.length < 2 ? 0 : pts.length;
        v[b + 1] = get('radius', 100);
        v[b + 2] = get('scale', 600);
        v[b + 3] = get('amplitude', 0);
        v[b + 4] = get('height', 1);
        v[b + 5] = get('falloff', 1);
        v[b + 6] = c.seed === undefined ? own('seed', 0) : num(c.seed, 0, `path: course ${k + 1} seed`);
        const flareIn = num(c.flare, 0, `path: course ${k + 1} flare`);
        const flare = Math.max(-90, Math.min(90, flareIn));
        if (flare !== flareIn)
          note(`path: course ${k + 1} flare is ${flareIn} degrees, between -90 and 90: used ${flare}`);
        v[b + 7] = (flare * Math.PI) / 180;
        v[b + 8] = num(c.flareFrom, 0, `path: course ${k + 1} flareFrom`);
        pts.forEach((pt, j) => {
          const d = num(pt?.distance, 0, `path: course ${k + 1} place ${j + 1} distance`);
          const a = (num(pt?.angle, 0, `path: course ${k + 1} place ${j + 1} angle`) * Math.PI) / 180;
          v[b + 12 + 2 * j] = d * Math.cos(a);
          v[b + 13 + 2 * j] = d * Math.sin(a);
        });
      });
      v[12] = used.length;
      const filletIn = own('fillet', 0);
      v[6] = Math.max(0, filletIn);
      if (v[6] !== filletIn) note(`path: fillet is ${filletIn} m, not below 0: used 0`);
      if (op?.seeded || st.seed !== undefined) v[10] = num(st.seed, 0, `${st.op}: seed`);
      uniforms.push([`u_${n}`, v]);
      return [`u_${n}`, String(n)];
    }
    let pointData: number[] | null = null; // the step's list of places, as a texture's texels: x, z, height, radius
    stepParams(st).forEach((q, i) => {
      const x = valueIn(st, q);
      if (q.kind === 'points') {
        // the list's places, as metres x, z from 16 on, two each; v[i] is how many
        const given = Array.isArray(x) ? (x as readonly Point[]) : []; // a list of two places is a list, not a range
        if (!Array.isArray(x)) note(`${st.op}: ${q.n} is ${JSON.stringify(x)}, not a list of places: used the default`);
        else if (mixesCourses(x))
          note(
            `${st.op}: ${q.n} mixes courses and places: read as places (the courses have none of their own to give)`,
          );
        const list = Array.isArray(x) ? given : q.def;
        if (list.length > q.count[1])
          note(
            `${st.op}: ${q.n} holds ${list.length} places, at most ${q.count[1]} are allowed: only the first ${q.count[1]} are used`,
          );
        if (list.length < q.count[0])
          note(
            `${st.op}: ${q.n} holds ${list.length} place${list.length === 1 ? '' : 's'}, at least ${q.count[0]} are needed: used the default`,
          );
        const use = (list.length < q.count[0] ? q.def : list).slice(0, q.count[1]);
        pointData = [];
        use.slice(0, POINT_LIMIT).forEach((pt, k) => {
          const d = num(pt?.distance, 0, `${st.op}: ${q.n} ${k + 1} distance`);
          const a = (num(pt?.angle, 0, `${st.op}: ${q.n} ${k + 1} angle`) * Math.PI) / 180;
          if (st.op === 'pin' && pt?.height === undefined)
            note(`pin: place ${k + 1} has no height: the land is bent to meet 0 m there`);
          pointData?.push(
            d * Math.cos(a),
            d * Math.sin(a),
            num(pt?.height, 0, `${st.op}: ${q.n} ${k + 1} height`),
            num(pt?.radius, 0, `${st.op}: ${q.n} ${k + 1} radius`),
          );
        });
        if (use.length > POINT_LIMIT)
          note(`${st.op}: ${q.n} holds ${use.length} places, at most ${POINT_LIMIT} are used`);
        v[i] = Math.min(use.length, POINT_LIMIT);
        return;
      }
      if (q.kind === 'choice') {
        const at = q.options.indexOf(String(x));
        if (x !== undefined && at < 0)
          note(`${st.op}: ${q.n} is "${String(x)}", not one of ${q.options.join(', ')}: used ${q.options[0]}`);
        v[i] = Math.max(0, at);
      } else {
        v[i] = num(x, isRange(q.def) ? q.def[0] / 2 + q.def[1] / 2 : q.def, `${st.op}: ${q.n}`);
      }
    });
    if (st.op === 'sector') {
      // distance and angle are ranges (a polar ring and sector): uV is angle low and high, distance low and high, edge, height (sector.glsl)
      const band = (q: string, dflt: Range): Range => {
        const x = valueAt(st, q);
        if (isRange(x) && x.every(Number.isFinite)) return x;
        note(`sector: ${q} is ${JSON.stringify(x)}, not a range [low, high]: used ${JSON.stringify(dflt)}`);
        return dflt;
      };
      const [d0, d1] = band('distance', [0, 2500]);
      const [a0, a1] = band('angle', [0, 90]);
      v[0] = a0;
      v[1] = a1;
      v[2] = d0;
      v[3] = d1;
    }
    if (route) {
      pointData = route.flatMap((pt) => [pt[0], pt[1], 0, 0]);
      v[0] = route.length;
      v[11] = 1;
    }
    if (op?.seeded || st.seed !== undefined) v[10] = num(st.seed, 0, `${st.op}: seed`);
    extra.forEach((e, i) => {
      v[11 + i] = e;
    });
    if (pointData)
      bedTextures.push({
        n,
        w: Math.max(1, pointData.length / 4),
        h: 1,
        data: new Float32Array(pointData.length ? pointData : [0, 0, 0, 0]),
      });
    uniforms.push([`u_${n}`, v]);
    return [`u_${n}`, String(n)];
  };
  /** a pass bakes `entry` (a function of xz) to a texture over the level's frame; later functions read it as T_id(xz) */
  const bake = (entry: string): number => marks.push({ entry, nfns: fns.length, nuni: uniforms.length }) - 1;
  const blurred = (src: number, sigma: string, metres: number): string => {
    const k = fns.length;
    fns.push(blur1(`bh_${k}`, src, 'vec2(1.0, 0.0)', sigma));
    const id = bake(`bh_${k}`);
    fns.push(blur1(`bv_${k}`, id, 'vec2(0.0, 1.0)', sigma));
    reach += 3 * metres;
    return `bv_${k}`;
  };
  const landFn = (list: Step[]): string => {
    depth++;
    let body: string[] = ['float h = 0.0;', ...(mat ? ['if (xz == gMP) gMat = vec3(0.0);'] : [])]; // an empty land is soil
    let bandNoise = -1; // this land is one noise or cells under masks (its tail): the source's number
    let bandOk = true;
    // the land's tail (the top land only): its last live steps that add a land by sum (a union's, or a replace's by its test); the fine levels compute these alone
    let tailFrom = list.length;
    for (let i = list.length - 1; i >= 0; i--) {
      const x = list[i] as Step;
      if (x.off || !opOf(x.op)) continue;
      if ((x.op === 'union' || x.op === 'replace') && x.how === 'sum') tailFrom = i;
      else break;
    }
    const centred = raw;
    raw = false;
    const close = (): string => {
      const name = `f_${fns.length}`;
      fns.push(`float ${name}(vec2 xz) {\n  ${body.join('\n  ')}\n  return h;\n}\n`);
      body = [`float h = ${name}(xz);`];
      return name;
    };
    // the land so far, baked: later steps read it as T_id
    const baked = (): number => {
      const id = bake(close());
      body = [`float h = T_${id}(xz);`, ...(mat ? [`if (xz == gMP) gMat = TM_${id}(xz);`] : [])];
      return id;
    };
    list.forEach((st0, k) => {
      let st = st0.op === 'sector' ? st0 : drawRanges(st0, k, salt); // a sector's distance and angle are the band itself, not a value drawn from it
      if (centred && k === 0 && (st.op === 'cone' || st.op === 'island')) st = { ...st, distance: 0, angle: 0 };
      const def = opOf(st.op);
      if (!def) {
        note(`unknown step ${st.op}: passed through`);
        return;
      }
      if (st.off) return;
      const g = def.group;
      // a step after the source that is not a product with a plain shape makes this land not a tail: its octaves are not a sum
      const mask =
        (st.with?.[0] ?? []).length > 0 && (st.with?.[0] ?? []).every((w) => ['cone', 'island', 'flat'].includes(w.op));
      if (k > 0 && !(st.op === 'multiply' && mask)) bandOk = false;
      if (g === 'source' && k === 0) {
        const [u, n] = uniformsOf(st);
        const pts = valueAt(st, 'points');
        fns.push(instance(st.op === 'path' && isCourses(pts) ? 'pathcourses' : st.op, Number(n)));
        body.push(`h = src_${n}(xz);`);
        if (st.op === 'noise' || st.op === 'cells') {
          bandNoise = Number(n);
          const q = uniforms.find(([nm]) => nm === u)?.[1] ?? [];
          const octaves = q[stepParams(st).findIndex((p) => p.n === 'octaves')] ?? 1;
          noises.push({
            n: bandNoise,
            op: st.op,
            scale: q[1] ?? 0,
            finest: (q[1] ?? 0) / 2 ** Math.max(0, octaves - 1),
            seed: q[10] ?? 0,
          });
        }
      } else if (g === 'source') note(`${st.op} after the first step is not a step: passed through`);
      else if (st.op === 'scatter') {
        const [u, n] = uniformsOf(st);
        const kids = st.with?.[0] ?? [];
        const kid = kids[0];
        const kr = kid && valueAt(kid, 'radius');
        const rKid = isRange(kr) ? Math.max(...kr) : typeof kr === 'number' ? kr : 0;
        const lone = kids.length === 1 && (kid?.op === 'cone' || kid?.op === 'island') && rKid > 0;
        const own = valueAt(st0, 'spacing');
        const spacing = isRange(own) ? own : num(st.spacing, 112.5, 'scatter: spacing');
        const widest = isRange(spacing) ? Math.max(...spacing) : spacing;
        const reachC = lone ? rKid : Math.min(5000, 4 * widest);
        if (!kids.length || salt !== 0)
          note('scatter: needs a land to copy, and not inside another scatter: passed through');
        else {
          if (!lone) note(`scatter: copies of this land reach ${Math.round(reachC)} m`);
          const c = centres(
            num(st.seed, 0, `${st.op}: seed`),
            spacing,
            num(st.evenness, 0.6, 'scatter: evenness'),
            kid,
            salt,
          );
          if (c.capped) note(`scatter: capped at ${SCATTER_CAP} copies`);
          const bn = bin(Number(n), c.pts, c.vsel, reachC);
          scatters.push(bn);
          let crowd = 0; // the most copies in any 2 by 2 bins: the shader's loop reads at most MAX_COPIES_READ
          for (let by = 0; by < Math.max(1, bn.gz - 1); by++)
            for (let bx = 0; bx < Math.max(1, bn.gx - 1); bx++) {
              let sum = 0;
              for (let q = 0; q < 4; q++) {
                const cx = bx + (q & 1);
                const cy = by + (q >> 1);
                if (cx < bn.gx && cy < bn.gz) sum += bn.bins[(cy * bn.gx + cx) * 2 + 1] as number;
              }
              crowd = Math.max(crowd, sum);
            }
          if (crowd > MAX_COPIES_READ)
            note(
              `scatter: up to ${crowd} copies lie within reach of one point; only the first ${MAX_COPIES_READ} are drawn`,
            );
          // the copy's land, once per variant: the structure is the same, only the values differ (drawn with the variant's salt)
          const c0 = count;
          const ub = uniforms.length;
          const m0 = marks.length;
          raw = true;
          salt = 1;
          const wl = landFn(kids);
          const f1 = fns.length;
          const first = uniforms.splice(ub);
          const all: number[][] = first.map(([, v]) => [...v]);
          for (let v = 1; v < VARIANTS; v++) {
            count = c0;
            raw = true;
            salt = v + 1;
            landFn(kids);
            fns.length = f1;
            uniforms.splice(ub).forEach(([, vals], i) => {
              all[i]?.push(...vals);
            });
          }
          salt = 0;
          if (marks.length !== m0) note('scatter: a copy that needs a neighbourhood step is not supported');
          const names = first.map(([nm]) => nm);
          names.forEach((nm, i) => {
            uniforms.push([`U_${nm}`, all[i] as number[]]);
          });
          fns.push(
            `void setv_${n}(int v) {${names.map((nm) => ` for (int i = 0; i < 16; i++) ${nm}[i] = U_${nm}[v * 16 + i];`).join('')} }\n` +
              `float sc_${n}(float a, vec2 xz) {
  float reach = uSc_${n}.w, B = uSc_${n}.z; ivec2 lo = ivec2(floor((xz - reach - uSc_${n}.xy) / B));
  int s[4], e[4];
  for (int k = 0; k < 4; k++) { ivec2 b = lo + ivec2(k & 1, k >> 1); s[k] = 0; e[k] = 0;
    if (b.x >= 0 && b.y >= 0 && b.x < int(uScG_${n}.x) && b.y < int(uScG_${n}.y)) { vec2 t = texelFetch(scb_${n}, b, 0).xy; s[k] = int(t.x); e[k] = s[k] + int(t.y); } }
  for (int it = 0; it < ${MAX_COPIES_READ}; it++) {
    int best = -1; float bi = 1e9;
    for (int k = 0; k < 4; k++) if (s[k] < e[k]) { float id = texelFetch(sct_${n}, ivec2(s[k], 0), 0).w; if (id < bi) { bi = id; best = k; } }
    if (best < 0) break;
    vec4 c = texelFetch(sct_${n}, ivec2(s[best], 0), 0); s[best]++;
    vec2 d = xz - c.xy; if (dot(d, d) > reach * reach) continue;
    setv_${n}(int(c.z));${
      mat
        ? `
    vec3 cur = gMat; vec2 sp = gMP; if (xz == gMP) gMP = d;
    float b = ${wl}(d);
    vec3 cm = gMat; gMP = sp; gMat = cur;
    if (${u}[2] > 0.5) a += b; else if (b > 0.0) { if (xz == gMP) gMat = mix(gMat, cm, 1.0 - clamp(0.5 + 0.5 * (a - b) / max(${u}[3], 1e-4), 0.0, 1.0)); a = softMax(a, b, ${u}[3]); }`
        : `
    float b = ${wl}(d);
    if (${u}[2] > 0.5) a += b; else if (b > 0.0) a = softMax(a, b, ${u}[3]);`
    }
  }
  return a; }
`,
          );
          body.push(`h = sc_${n}(h, xz);`);
        }
      } else if (st.op === 'pin') {
        // the land so far is baked; each place's correction is its height less that baked land there (shapes.ts `pinned` is this)
        const [u, n] = uniformsOf(st);
        const a = baked();
        fns.push(`float pin_${n}(vec2 xz, float h) {
  int n = int(${u}[0]);
  float sw = 0.0, sd = 0.0, near = 0.0;
  for (int i = 0; i < ${POINT_LIMIT}; i++) {
    if (i >= n) break;
    vec4 q = texelFetch(bd_${n}, ivec2(i, 0), 0);
    float R = q.w > 0.0 ? q.w : ${u}[1], r = length(xz - q.xy);
    if (r >= R) continue;
    float w = pow(1.0 / max(r, 1e-3) - 1.0 / R, 2.0);
    sw += w; sd += w * (q.z - TH_${a}(q.xy)); near = max(near, 1.0 - r / R);
  }
  return sw <= 0.0 ? h : h + sd / sw * smoothstep(0.0, 0.5, near);
}
`);
        body.push(`h = pin_${n}(xz, h);`);
      } else if (st.op === 'trench') {
        // a trench with no written level takes the ground's: the land before it, over the course's own frame (levels.ts), the running minimum down the course; the same course again takes the same levels, not the ground this trench has cut
        const written = (st as Record<string, unknown>)['level'] !== undefined;
        const course = valueAt(st, 'points');
        const places = Array.isArray(course) && !isCourses(course) ? (course as readonly Point[]) : [];
        const fromGround = !written && places.length >= 2 && places.every((q) => q?.level === undefined);
        let lp: number | undefined;
        if (fromGround && depth > 1)
          note('trench: a trench in a land within a land has no ground level to take: its level is 0');
        else if (fromGround) {
          const key = JSON.stringify(places);
          lp = groundOf.get(key);
          if (lp === undefined) {
            lp = bake(close());
            levelPasses.add(lp);
            groundOf.set(key, lp);
          }
        }
        const [u, n] = uniformsOf(st);
        const bd = bedTextures[bedTextures.length - 1];
        if (lp !== undefined && bd) bd.ground = { pass: lp, verts: uniforms.find(([nm]) => nm === u)?.[1][0] ?? 0 };
        fns.push(`float tr_${n}(vec2 xz, float h) {
  int n = int(${u}[0]);
  if (n < 2) return h;
  vec4 a = texelFetch(bd_${n}, ivec2(0, 0), 0), av = texelFetch(bd_${n}, ivec2(0, 1), 0);
  float best = 1e9, hw = 0.0, flr = 0.0, dp = 0.0, valley = 1.0, tu = 0.0, sl = 1.0; vec2 sd = vec2(1.0, 0.0), rr = vec2(0.0); bool lastSeg = false;
  float texel = uExt / uRes; // one texel of the level being baked
  float hw0 = max(0.5 * a.z, 1e-3); // the head's half width: the river gathers water as it widens (hydraulic geometry), so its discharge at a place is the head's times the width over the head's
  for (int i = 1; i < ${BED_VERTS}; i++) {
    if (i >= n) break;
    vec4 q = texelFetch(bd_${n}, ivec2(i, 0), 0), qv = texelFetch(bd_${n}, ivec2(i, 1), 0);
    vec2 d = q.xy - a.xy, r = xz - a.xy;
    float t = clamp(dot(r, d) / max(dot(d, d), 1e-6), 0.0, 1.0), e = length(r - d * t);
    if (e < best) { best = e; hw = 0.5 * mix(a.z, q.z, t); dp = mix(a.w, q.w, t); flr = mix(av.x, qv.x, t) - dp; valley = mix(av.y, qv.y, t); sl = length(d); sd = d / max(sl, 1e-6); tu = dot(r, d) / max(dot(d, d), 1e-6); rr = r; lastSeg = i == n - 1; }
    a = q; av = qv;
  }
${mat ? `  if (xz == gMP && ${u}[1] > 0.0) gMat.z *= smoothstep(hw + ${u}[1], hw + ${u}[1] + 0.1, best);\n` : ''}  if (xz == gXZ && ${u}[2] > 0.0) { // the river's current (meta/design/water-bands.md, 1): the segment's direction, head to mouth, at the speed continuity gives, v = discharge / A with A = (2/3) width depth (the round bed), across the bed as 1 - (e/hw)^2
    float v = ${u}[2] * (hw / hw0) / max(0.6667 * 2.0 * hw * dp, 1e-3);
    float hwf = max(hw, texel); // (a far level draws the river a texel wide at least: its current is that wide too)
    vec2 f = best < hwf ? sd * v * (1.0 - best * best / (hwf * hwf)) : vec2(0.0);
    if (lastSeg && tu > 1.0) { // past the last vertex the current carries on as a plane jet (the river's plume): its centre line v sqrt(b0 / b), b = b0 + 0.2 s, across it exp(-(e/b)^2); a decay, not a cut
      float s = (tu - 1.0) * sl, lat = length(rr - sd * dot(rr, sd)), b0 = max(hwf, 1e-3), b = b0 + 0.2 * s;
      f = sd * v * sqrt(b0 / b) * exp(-lat * lat / (b * b));
    }
    if (dot(f, f) > dot(gFlow, gFlow)) gFlow = f;
  }
  hw = max(hw, texel); // a far level's texels are wider than the bed: the river is drawn one texel wide at least, so it never vanishes from a distance
  float lv = flr + dp; // the water's level; the bed is a round channel, deepest in the middle, its water edge at the half width; the bank climbs from the water's level there to the ground over the radius
  if (xz == gXZ) gWater = max(gWater, best < hw ? lv : (best < valley && h >= lv ? lv : 0.0)); // the river's water: its level in the bed, carried out over the banks (where the ground stands above it) so the water's vertices do not sag at the shore
  return min(h, best < hw ? lv - dp * (1.0 - best * best / max(hw * hw, 1e-6)) : mix(lv, h, smoothstep(hw, max(valley, hw + 1e-3), best)));
}
`);
        body.push(`h = tr_${n}(xz, h);`);
      } else if (st.op === 'curve') {
        const [u] = uniformsOf(st);
        body.push(`{ float t = pow(max(h / ${u}[2], 0.0), ${u}[0]); h = (0.5 + (t - 0.5) * ${u}[1]) * ${u}[2]; }`);
      } else if (st.op === 'terraces') {
        const [u] = uniformsOf(st);
        body.push(
          `{ float t = h / ${u}[0], w = 0.02 + 0.48 * ${u}[1]; h = (floor(t) + smoothstep(0.5 - w, 0.5 + w, fract(t))) * ${u}[0]; }`,
        );
      } else if (st.op === 'gullies') {
        const [u, n] = uniformsOf(st);
        const pre = close();
        if (!ghash) fns.push(GHASH);
        ghash = true;
        fns.push(gullies(Number(n), u, pre));
        body = [`float h = gu_${n}(xz);`];
      } else if (st.op === 'blur' || st.op === 'sharpen') {
        const [u] = uniformsOf(st);
        const a = baked();
        const m = num(st.radius, 1, `${st.op}: radius`);
        scales.push({ op: st.op, m });
        const v = blurred(a, `${u}[0]`, m);
        body.push(
          st.op === 'blur' ? `h = ${v}(xz); gRoughness = 0.0;` : `{ float b = ${v}(xz); h = h + ${u}[1] * (h - b); }`,
        );
      } else if (st.op === 'round') {
        const [u] = uniformsOf(st);
        const a = baked();
        const rm = num(st.radius, 1, 'round: radius');
        const k2 = fns.length;
        fns.push(ball(`er_${k2}`, a, false, `${u}[0]`));
        const e = bake(`er_${k2}`);
        fns.push(ball(`di_${k2}`, e, true, `${u}[0]`));
        body.push(`h = mix(h, di_${k2}(xz), ${u}[1]);`);
        reach += 2 * rm;
        scales.push({ op: 'round', m: rm });
      } else if (st.op === 'union') {
        const [u] = uniformsOf(st);
        (st.with ?? []).forEach((other, i) => {
          const f = landFn(other);
          const how = st.how;
          if (depth === 1 && how === 'sum') tailPieces.push({ f }); // a sum of a noise or cells under masks, wherever it stands in the land: what the level cannot show of it is a band added at the pixel (later steps, pins and trenches, shape the stored level, not this detail)
          const chooses = how === 'min' || how === 'max' || how === undefined; // the soft winner's share of the other land is the weight of its material
          if (mat && chooses) {
            const sign = how === 'min' ? '-' : '+';
            body.push(
              `{ vec3 m0 = gMat; float ho = ${f}(xz); float s = clamp(0.5 ${sign} 0.5 * (h - ho) / max(${u}[1], 1e-4), 0.0, 1.0); gMat = mix(gMat, m0, s); h = ${how === 'min' ? 'softMin' : 'softMax'}(h, ho, ${u}[1]); }`,
            );
          } else
            body.push(
              keep(
                how === 'min'
                  ? `h = softMin(h, ${f}(xz), ${u}[1]);`
                  : how === 'sum'
                    ? `h = h + ${f}(xz);`
                    : how === 'mean'
                      ? `h = h * ${(i + 1) / (i + 2)} + ${f}(xz) * ${1 / (i + 2)};`
                      : `h = softMax(h, ${f}(xz), ${u}[1]);`,
              ),
            );
        });
      } else if (['blend', 'regions', 'multiply', 'mask'].includes(st.op)) {
        const w0 = st.with?.[0]?.[0];
        const dh = w0 ? num(valueAt(drawRanges(w0, 0, salt), 'height'), 1, 'height') : 1;
        const f = landFn(st.with?.[0] ?? []);
        const [u] = uniformsOf(st, [dh > 0 ? dh : 1]);
        if (st.op === 'blend')
          body.push(
            mat
              ? `{ vec3 m0 = gMat; float ho = ${f}(xz); gMat = mix(m0, gMat, ${u}[0]); h = mix(h, ho, ${u}[0]); }`
              : `h = mix(h, ${f}(xz), ${u}[0]);`,
          );
        else if (st.op === 'multiply') body.push(keep(`h = h * mix(1.0, ${f}(xz) / ${u}[11], ${u}[0]);`));
        else if (st.op === 'mask') {
          const a = baked();
          const v = blurred(a, '50.0', 50);
          body.push(keep(`{ float s = ${v}(xz); h = s + (h - s) * mix(1.0, ${f}(xz) / ${u}[11], ${u}[0]); }`));
        } else
          body.push(
            `{ vec2 q = xz / ${u}[0] * 3.0 + ${u}[10] * vec2(7.13, 3.71); float n = 0.6 * vnoiseM(q) + 0.3 * vnoiseM(q * 2.1 + 7.0) + 0.1 * vnoiseM(q * 4.3 + 3.0);` +
              ` float t = 0.5 + (0.5 - ${u}[1]) * 0.4;` +
              (mat
                ? ` float w = smoothstep(t - ${u}[2], t + ${u}[2], n); vec3 m0 = gMat; float ho = ${f}(xz); gMat = mix(m0, gMat, w); h = mix(h, ho, w); }`
                : ` h = mix(h, ${f}(xz), smoothstep(t - ${u}[2], t + ${u}[2], n)); }`),
          );
      } else if (st.op === 'carve') {
        const f = landFn(st.with?.[0] ?? []);
        const [u] = uniformsOf(st);
        body.push(keep(`h = h - ${u}[0] * max(${f}(xz), 0.0);`));
      } else if (st.op === 'warp') {
        // taps: the other land's slope is four evaluations, the land so far one, at the shifted place
        const f = landFn(st.with?.[0] ?? []);
        const [u] = uniformsOf(st);
        const preFn = close();
        body = [
          `float e = footprint; vec2 g = vec2(${f}(xz + vec2(e, 0.0)) - ${f}(xz - vec2(e, 0.0)), ${f}(xz + vec2(0.0, e)) - ${f}(xz - vec2(0.0, e))) / (2.0 * e);`,
          ...(mat
            ? [
                `vec2 sp = xz + ${u}[0] * g, mp = gMP; if (xz == gMP) gMP = sp;`, // the land so far is read at the shifted place: its material is there
                `float h = ${preFn}(sp); gMP = mp;`,
              ]
            : [`float h = ${preFn}(xz + ${u}[0] * g);`]),
        ];
      } else if (st.op === 'detail') {
        const f = landFn(st.with?.[0] ?? []);
        const [u] = uniformsOf(st);
        const a = baked();
        const m = num(st.cutoff, 1, `${st.op}: cutoff`);
        const va = blurred(a, `${u}[0]`, m);
        const bsrc = bake(f);
        const vb = blurred(bsrc, `${u}[0]`, m);
        body = [
          `float h = ${va}(xz) + (T_${bsrc}(xz) - ${vb}(xz)) * ${u}[1];`,
          ...(mat ? [`if (xz == gMP) gMat = TM_${a}(xz);`] : []), // this land's material
        ];
      } else if (st.op === 'replace') {
        const f = landFn(st.with?.[0] ?? []);
        const [u] = uniformsOf(st);
        if (depth === 1 && k >= tailFrom && st.how === 'sum') tailPieces.push({ f, test: u });
        const a = baked();
        const v = blurred(a, '2.0', 2); // the slope is judged over 2 m (a bank of 5 m is steep; a blur of 30 m flattened it under the test)
        body.push(
          `{ float e = footprint; vec2 g = vec2(${v}(xz + vec2(e, 0.0)) - ${v}(xz - vec2(e, 0.0)), ${v}(xz + vec2(0.0, e)) - ${v}(xz - vec2(0.0, e))) / (2.0 * e);`,
          `  float deg = degrees(atan(length(g))), ws = 1.0 + ${u}[2] * 30.0, wh = 1.0 + ${u}[2] * 120.0;`,
          `  float ts = ${u}[0] >= 90.0 ? 0.0 : smoothstep(${u}[0] - ws, ${u}[0] + ws, deg), th = ${u}[1] >= 8000.0 ? 0.0 : smoothstep(${u}[1] - wh, ${u}[1] + wh, ${v}(xz));`,
          st.how === 'sum'
            ? `  float w = max(ts, th); if (w > 0.0) { float r0 = gRoughness; gRoughness = 0.0; ${mat ? 'vec3 m0 = gMat; ' : ''}h += w * ${f}(xz); gRoughness = r0 + w * gRoughness;${mat ? ' gMat = mix(m0, gMat, w);' : ''} } }`
            : `  float w = max(ts, th); float r0 = gRoughness; gRoughness = 0.0; ${mat ? `vec3 m0 = gMat; float ho = ${f}(xz); gMat = mix(m0, gMat, w); h = mix(h, ho, w);` : `h = mix(h, ${f}(xz), w);`} gRoughness = mix(r0, gRoughness, w); }`,
        );
      }
      // what the step makes: its result is that material (written last, over whatever a merge mixed in)
      if (st.material !== undefined) {
        const word = isMaterial(st.material) ? st.material : 'soil';
        if (word !== st.material)
          note(`${st.op}: material '${String(st.material)}' is not one of ${MATERIALS.join(', ')}: used soil`);
        body.push(
          `if (xz == gMP) gMat = vec3(${word === 'rock' ? 1 : 0}.0, ${word === 'snow' ? 1 : 0}.0, ${word === 'grass' ? 1 : 0}.0);`,
        );
      }
    });
    const name = close();
    if (bandNoise >= 0 && bandOk) bandable.set(name, bandNoise);
    depth--;
    return name;
  };
  const top = landFn(land);
  const last = bake(top);
  /** the fine levels' program: the tail's pieces (each a noise or cells under masks) with the source's octaves chosen by the footprint and the one above, and only the functions they reach */
  const finePass = (forFrag = false): { glsl: string; names: string[] } => {
    const tail = tailPieces
      .map((t) => ({ ...t, n: bandable.get(t.f) }))
      .filter(
        (t): t is { f: string; test?: string; n: number } => t.n !== undefined && !(forFrag && t.test !== undefined),
      ); // the fragment has no height to read a test from: a masked piece is only in the baked levels
    const own = new Set(tail.map((t) => t.n));
    const opOfN = (n: number) => noises.find((y) => y.n === n)?.op;
    const bandOf = (n: number) =>
      opOfN(n) === 'cells'
        ? `float srcb_${n}(vec2 xz) { return cellsOctaves_${n}(xz, footprint, footprintAbove); }`
        : `float srcb_${n}(vec2 xz) { return noiseOctaves_${n}(xz, footprint, footprintAbove) * u_${n}[8]; }`;
    // a replace's test (slope in degrees, height in metres, softness) read from the level above, as the shadow reads it: the slope over a stretch of eight of its texels, which is
    // wide enough that the tail's own blocks, already in that level at the coarser octaves, do not move it
    const testOf = (u: string) => `float rw_${u}(vec2 xz) {
  float e = 8.0 * footprintAbove; vec2 g = vec2(prevAt(xz + vec2(e, 0.0)) - prevAt(xz - vec2(e, 0.0)), prevAt(xz + vec2(0.0, e)) - prevAt(xz - vec2(0.0, e))) / (2.0 * e);
  float deg = degrees(atan(length(g))), ws = 1.0 + ${u}[2] * 30.0, wh = 1.0 + ${u}[2] * 120.0;
  float ts = ${u}[0] >= 90.0 ? 0.0 : smoothstep(${u}[0] - ws, ${u}[0] + ws, deg), th = ${u}[1] >= 8000.0 ? 0.0 : smoothstep(${u}[1] - wh, ${u}[1] + wh, prevAt(xz));
  return max(ts, th); }`;
    const tests = [...new Set(tail.map((t) => t.test).filter((x): x is string => x !== undefined))];
    const seeds = [
      ...[...own].map(bandOf), // before the pieces that call them
      ...tests.map(testOf),
      ...tail.map((t) => {
        const text = fns.find((x) => new RegExp(`^float ${t.f}\\(`, 'm').test(x)) ?? '';
        return text
          .replace(`float ${t.f}(`, `float ${t.f}_b(`)
          .replace(new RegExp(`\\bsrc_${t.n}\\(`, 'g'), `srcb_${t.n}(`);
      }),
    ];
    const defs = fns.map(definedIn);
    const chosen = new Set<number>();
    const take = (text: string) =>
      defs.forEach((names, i) => {
        if (!chosen.has(i) && names.some((nm) => new RegExp(`\\b${nm}\\b`).test(text))) {
          chosen.add(i);
          take(fns[i] as string);
        }
      });
    for (const t of seeds) take(t);
    // relief: the piece's octaves finer than the level above's texel and coarser than this one's become shape, so the relief they were drops by their share (the level above's relief is read, in levels.ts)
    const dr = (t: { n: number }, w: string) =>
      `if (xz == gXZ) gRoughness += ${w} * (${opOfN(t.n)}Roughness_${t.n}(footprint) - ${opOfN(t.n)}Roughness_${t.n}(footprintAbove));`;
    const sum = tail
      .map((t) =>
        t.test
          ? `{ float w = rw_${t.test}(xz); if (w > 0.0) { h += w * ${t.f}_b(xz); ${dr(t, 'w')} } }`
          : `{ h += ${t.f}_b(xz); ${dr(t, '1.0')} }`,
      )
      .join(' ');
    const code = `${fns.filter((_, i) => chosen.has(i)).join('\n')}\n${seeds.join('\n')}\nfloat land(vec2 xz) { float h = 0.0; ${sum} return h; }\n`;
    const used = [...new Set([...code.matchAll(/\bu_(\d+)\b/g)].map((x) => x[1]))];
    const decl = used
      .map((n) => `uniform float u_${n}[${uniforms.find(([nm]) => nm === `u_${n}`)?.[1].length ?? 16}];`)
      .join('\n');
    const m = (v: number) => Number(v.toPrecision(3));
    for (const t of forFrag ? [] : tail) {
      const x = noises.find((y) => y.n === t.n);
      if (x)
        note(
          t.test
            ? `tail: the ${x.op} of seed ${x.seed} (${m(x.scale)} m down to ${m(x.finest)} m) is summed where the land is steep or high: the levels finer than ${m(texel)} m add the octaves the level above could not show (sizes under ${m(2 * texel)} m), where the level above is steep or high`
            : `tail: the ${x.op} of seed ${x.seed} (${m(x.scale)} m down to ${m(x.finest)} m) is the land's last step summed under a mask: the levels finer than ${m(texel)} m add the octaves the level above could not show (sizes under ${m(2 * texel)} m)`,
        );
    }
    for (const x of forFrag ? [] : noises)
      if (!own.has(x.n) && x.finest < 2 * texel)
        note(
          `the ${x.op} of seed ${x.seed} makes sizes down to ${Number(x.finest.toPrecision(3))} m, but it is not in the land's tail (a sum of ${x.op} under a mask or a test as the last steps): below ${Number((2 * texel).toPrecision(3))} m it is not drawn`,
        );
    if (forFrag)
      return {
        // the land's fragment reads its own footprint(); the tail's two widths are plain globals there (set by tailAt), the shared helpers are the page's own
        glsl: `${prelude.replace(resolved, '')}float tFine = 0.0, tAbove = 0.0;\n${decl}\n${code.replace(/\bfootprintAbove\b/g, 'tAbove').replace(/\bfootprint\b(?!\()/g, 'tFine')}`,
        names: used.map((n) => `u_${n}`),
      };
    return {
      glsl: `${prelude}uniform float footprint, footprintAbove;\n${tests.length ? 'float prevAt(vec2 xz);\n' : ''}${decl}\n${code}`,
      names: used.map((n) => `u_${n}`),
    };
  };
  /** the functions a pass needs: the pieces of `fns` (each defines some functions) that `entry` calls, and those they call, in their order. A pass reads only the earlier passes and scatters its own entry reaches, not every one the land has baked
   * before it (the device has 16 texture units: a land of fifteen passes and two scatters would not fit if each pass counted all the rest) */
  const reachable = (all: string[], entry: string): string[] => {
    const defs = new Map<string, number>();
    all.forEach((t, k) => {
      for (const d of definedIn(t)) defs.set(d, k);
    });
    const wanted = new Set<number>();
    const todo = [defs.get(entry)];
    while (todo.length) {
      const k = todo.pop();
      if (k === undefined || wanted.has(k)) continue;
      wanted.add(k);
      for (const c of (all[k] as string).matchAll(/\b(\w+)\s*\(/g)) {
        const j = defs.get(c[1] as string);
        if (j !== undefined && !wanted.has(j)) todo.push(j);
      }
    }
    return all.filter((_, k) => wanted.has(k));
  };
  const passes: Pass[] = marks.map((m, i) => {
    const text = `${prelude}uniform float footprint; uniform vec3 uTF;\n${uniforms
      .slice(0, m.nuni)
      .map(([n, v]) =>
        n.startsWith('U_') ? `uniform float ${n}[128]; float ${n.slice(2)}[16];` : `uniform float ${n}[${v.length}];`,
      )
      .join('\n')}\n`;
    const code = `${reachable(fns.slice(0, m.nfns), m.entry).join('\n')}\nfloat land(vec2 xz) { return ${m.entry}(xz); }\n`;
    const reads = [...new Set([...code.matchAll(/\bTH?_(\d+)\(/g)].map((x) => Number(x[1])))].filter((x) => x < i);
    const used = scatters.filter((x) => code.includes(`sc_${x.n}(`));
    const bedsUsed = bedTextures.filter((x) => new RegExp(`\\bbd_${x.n}\\b`).test(code));
    const scs = used.map(
      (x) => `uniform sampler2D sct_${x.n}, scb_${x.n}; uniform vec4 uSc_${x.n}; uniform vec2 uScG_${x.n};`,
    );
    for (const x of bedsUsed) scs.push(`uniform highp sampler2D bd_${x.n};`);
    const samplers = reads.map(
      (r) =>
        `uniform sampler2D t_${r}; float TH_${r}(vec2 xz) { return texture(t_${r}, (xz - uTF.xy) / uTF.z + 0.5).x; }
float T_${r}(vec2 xz) { vec2 t = texture(t_${r}, (xz - uTF.xy) / uTF.z + 0.5).xy; if (xz == gXZ) gRoughness += t.y; return t.x; }${
          mat
            ? `\nvec3 TM_${r}(vec2 xz) { vec4 t = texture(t_${r}, (xz - uTF.xy) / uTF.z + 0.5); return vec3(t.z, floor(t.w / 4096.0) / 4095.0, mod(t.w, 4096.0) / 4095.0); } // w packs snow and grass, 12 bits each`
            : ''
        }`,
    );
    return {
      glsl: `${text}${scs.join('\n')}\n${samplers.join('\n')}\n${code}`,
      reads,
      final: i === last,
      ...(levelPasses.has(i) ? { level: true } : {}),
      scatters: used.map((x) => x.n),
      ...(bedsUsed.length ? { beds: bedsUsed.map((x) => x.n) } : {}),
      uniforms: m.nuni,
    };
  });
  return {
    passes,
    uniforms,
    notes,
    reach,
    scatters,
    beds: bedTextures,
    scales,
    fine: { ...finePass(), frag: finePass(true) },
    material: mat,
  };
}
