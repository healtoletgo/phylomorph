// Bedrock's land from Landfall's Form: loads scenes/v8.form on the prelude through Landfall's own code, lowers the
// ground's height to GLSL (field.ts, frozen), turns each stage of its bake into a compute shader, and translates that
// to WGSL with naga (crates/glsl2wgsl). Writes crates/bedrock/src/generated/ (WGSL, constants, land.rs) and
// docs/phylomorph/bedrock/land.json (the scene's views). Run by `npm run bedrock`.
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { FIELD_PRELUDE, lower } from '../src/landfall/field.ts';
import { DU, NT, NU, R0 } from '../src/landfall/grid.ts';
import { world } from '../src/landfall/world.ts';

const root = join(import.meta.dirname, '..');
const gen = join(root, 'crates/bedrock/src/generated');
const out = join(root, 'docs/phylomorph/bedrock');
mkdirSync(gen, { recursive: true });
mkdirSync(out, { recursive: true });

const text = (name: string): string => readFileSync(join(root, 'src/landfall', name), 'utf8');
const w = world(text('scenes/v8.form'), text('prelude.form'), 'v8.form');
const l = lower(w.height);

const GRID = NT * (NU + 1); // floats in one stored grid: row u (NU + 1 of them), NT angles each
const slotOf = new Map<number, number>(); // pass id -> its grid's slot
let slots = 0;
for (const p of l.passes) if (p.course === undefined) slotOf.set(p.id, slots++);
const STORE = slots * GRID; // the final store follows the passes' grids
const LEVELS = STORE + GRID; // then the courses' levels
const levelAt = new Map<number, number>();
let levelEnd = LEVELS;
for (const p of l.passes)
  if (p.course !== undefined) {
    levelAt.set(p.id, levelEnd);
    levelEnd += p.course;
  }

/** the GLSL's reads of textures become reads of the one buffer of grids */
function buffered(glsl: string): string {
  const unknown = (what: string, id: string): never => {
    throw new Error(`bedrock-land: ${what} ${id} is read before its stage is baked`);
  };
  return glsl
    .replace(/uniform highp sampler2D uPass(\d+);\s*float PL\1\(vec2 p, float s\) \{[\s\S]*?\n\}/g, (_m, id: string) =>
      [
        `float PL${id}(vec2 p, float s) {`,
        '  float u = min(log(1.0 + length(p) / R0), float(NU) * DU);',
        `  return gridRead(${slotOf.get(Number(id)) ?? unknown('pass', id)} * GRID, u, atan(p.y, p.x)); }`,
      ].join('\n'),
    )
    .replace(
      /uniform highp sampler2D uLevel(\d+);\s*float LV\1\(int j\) \{[^\n]*\}/g,
      (_m, id: string) => `float LV${id}(int j) { return gg[${levelAt.get(Number(id)) ?? unknown('level', id)} + j]; }`,
    );
}

const PRELUDE = FIELD_PRELUDE.replace(
  /uniform highp sampler2D uConstants;\s*float K\(int i\) \{[^\n]*\}/,
  'float K(int i) { return kk[i]; }',
);
if (PRELUDE === FIELD_PRELUDE) throw new Error('bedrock-land: field.ts changed its constants read; update this script');

const HEAD = `#version 450
layout(local_size_x = 64) in;
layout(std430, set = 0, binding = 0) readonly buffer KB { float kk[]; };
layout(std430, set = 0, binding = 1) buffer GB { float gg[]; };
const float R0 = ${R0.toFixed(1)};
const float DU = ${DU.toFixed(10)};
const int NU = ${NU};
const int NT = ${NT};
const int GRID = ${GRID};
${PRELUDE}
float gridS(float u) { return R0 * exp(u) * DU; }
vec2 placeAt(float u, float th) { return R0 * (exp(u) - 1.0) * vec2(cos(th), sin(th)); }
float gridNode(int off, int i, int j) { return gg[off + i * NT + ((j % NT) + NT) % NT]; }
float gridRead(int off, float u, float th) {
  float x = u / DU; float y = th / DU;
  float fx = floor(x); float fy = floor(y); float tx = x - fx; float ty = y - fy;
  int i = int(fx); int j = int(fy); int i1 = min(i + 1, NU);
  float a = mix(gridNode(off, i, j), gridNode(off, i1, j), tx);
  float b = mix(gridNode(off, i, j + 1), gridNode(off, i1, j + 1), tx);
  return mix(a, b, ty);
}
`;
const gridBody = (call: string, at: number): string => `
void main() {
  int n = int(gl_GlobalInvocationID.x);
  if (n >= ${GRID}) return;
  int iu = n / NT; int ij = n - iu * NT;
  float u = float(iu) * DU; float th = float(ij) * DU;
  gg[${at} + n] = ${call};
}`;

const stages: { name: string; glsl: string; threads: number }[] = [];
for (const p of l.passes) {
  if (p.course !== undefined) {
    stages.push({
      name: `levels${p.id}`,
      glsl: `${HEAD}${buffered(p.glsl)}
void main() {
  int n = int(gl_GlobalInvocationID.x);
  if (n >= ${p.course}) return;
  gg[${levelAt.get(p.id)} + n] = LVX${p.id}(n);
}`,
      threads: p.course,
    });
  } else {
    const at = (slotOf.get(p.id) ?? 0) * GRID;
    stages.push({
      name: `pass${p.id}`,
      glsl: `${HEAD}${buffered(p.glsl)}${gridBody(`B${p.id}(placeAt(u, th), gridS(u))`, at)}`,
      threads: GRID,
    });
  }
}
stages.push({
  name: 'store',
  glsl: `${HEAD}${buffered(l.glsl)}${gridBody('F_store(placeAt(u, th), gridS(u))', STORE)}`,
  threads: GRID,
});

const naga = join(root, 'target/release/glsl2wgsl');
const built = spawnSync('cargo', ['build', '--release', '-q', '-p', 'glsl2wgsl'], { cwd: root, stdio: 'inherit' });
if (built.status !== 0) throw new Error(`bedrock-land: cargo build of glsl2wgsl failed (exit ${built.status})`);
const rows: string[] = [];
// the ground's tail, the bands finer than a store texel (F_tail3), for the page's shader to call per pixel at its
// footprint:
// the same GLSL as the stages, with the constants at binding 3 (the page binds them there) and no entry point
const tailHead = HEAD.replace('binding = 0) readonly buffer KB', 'binding = 3) readonly buffer KB').replace(
  'binding = 1) buffer GB',
  'binding = 4) buffer GB',
);
const tailGlsl = `${tailHead}${buffered(l.glsl)}
vec4 groundTail(vec2 p, float s, float f) { float r = 0.0; vec3 t = F_tail3(p, s, f, r); return vec4(t, r); }
void main() {}
`;
const tailR = spawnSync(naga, [], { input: tailGlsl, encoding: 'utf8', maxBuffer: 1 << 28 });
if (tailR.status !== 0) throw new Error(`bedrock-land: naga failed on the tail:\n${tailR.stderr}${tailR.error ?? ''}`);
const tailWgsl = tailR.stdout
  .replace(/@compute[^\n]*\nfn main\(\) \{[\s\S]*?\n\}\n?/, '')
  .replace(/^const (R0|DU|NU|NT|GRID): [^\n]*\n/gm, ''); // the page's shader has them
// WGSL has no overloading and the page's shader has names of its own (vnoise, hash...): the tail's are prefixed
const tailNames = new Set<string>();
for (const m of tailWgsl.matchAll(/^(?:fn|const|struct|var<[^>]*>) (\w+)/gm))
  if (m[1] !== 'groundTail') tailNames.add(m[1] as string);
const tailPrefixed = tailWgsl.replace(new RegExp(`\\b(${[...tailNames].join('|')})\\b`, 'g'), 'tail_$1');
if (tailWgsl.includes('@compute')) throw new Error("bedrock-land: the tail's stub entry point was not found");
writeFileSync(join(gen, 'tail.wgsl'), tailPrefixed);
for (const s of stages) {
  writeFileSync(join(gen, `${s.name}.glsl`), s.glsl);
  const r = spawnSync(naga, [], { input: s.glsl, encoding: 'utf8', maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error(`bedrock-land: naga failed on stage ${s.name}:\n${r.stderr}${r.error ?? ''}`);
  writeFileSync(join(gen, `${s.name}.wgsl`), r.stdout);
  rows.push(`    Stage { name: "${s.name}", wgsl: include_str!("${s.name}.wgsl"), threads: ${s.threads} },`);
}
writeFileSync(
  join(gen, 'constants.bin'),
  Buffer.from(l.constants.buffer, l.constants.byteOffset, l.constants.byteLength),
);

// the ground's matter: the base, then a layer by slope and a layer by height, as the scene says (display-encoded sRGB)
const [bySlope, byHeight] = w.matter.layers;
if (w.matter.layers.length !== 2 || bySlope?.by !== 'slope' || byHeight?.by !== 'height')
  throw new Error('bedrock-land: the ground matter is no longer a slope layer then a height layer; teach this script');
const f = (n: number): string => (Number.isInteger(n) ? n.toFixed(1) : String(n));
const arr = (a: readonly number[]): string => `[${a.map(f).join(', ')}]`;
writeFileSync(
  join(gen, 'land.rs'),
  `// generated by scripts/bedrock-land.ts from src/landfall/scenes/v8.form: do not edit
pub struct Stage { pub name: &'static str, pub wgsl: &'static str, pub threads: u32 }
pub const STAGES: &[Stage] = &[
${rows.join('\n')}
];
pub const CONSTANTS: &[u8] = include_bytes!("constants.bin");
pub const STORE_OFFSET: u32 = ${STORE};
pub const BUFFER_FLOATS: u64 = ${levelEnd};
pub const R0: f32 = ${f(R0)};
pub const DU: f32 = ${DU};
pub const NU: u32 = ${NU};
pub const NT: u32 = ${NT};
pub const SEA: f32 = ${f(w.sea)};
pub const BASE: [f32; 3] = ${arr(w.matter.color)};
pub const ROCK: [f32; 3] = ${arr(bySlope.matter.color)};
pub const ROCK_AT: [f32; 2] = ${arr([bySlope.at, bySlope.softness])};
pub const SNOW: [f32; 3] = ${arr(byHeight.matter.color)};
pub const SNOW_AT: [f32; 2] = ${arr([byHeight.at, byHeight.softness])};
`,
);
writeFileSync(join(out, 'land.json'), JSON.stringify({ views: w.views, sea: w.sea }));
process.stdout.write(
  `bedrock-land: ${stages.length} stages, ${l.constants.length} constants, ${w.views.length} views\n`,
);
