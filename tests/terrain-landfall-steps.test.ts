// The general steps Landfall lowers to (pin, sector, trench), the point texture (any number of places), and levels' one way in (a Compiled).
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { build } from 'esbuild';
import type { Land, Point } from '../src/phylomorph/terrain/language.ts';

// the terrain modules read .glsl as text: bundle them as the language test does
const root = new URL('../', import.meta.url).pathname;
const built = await build({
  stdin: {
    contents: `export * from './src/phylomorph/terrain/course.ts'; export * from './src/phylomorph/terrain/land.ts'; export * from './src/phylomorph/terrain/shapes.ts';`,
    resolveDir: root,
    loader: 'ts',
  },
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
  target: 'es2022',
  loader: { '.glsl': 'text', '.svg': 'text' },
  define: { __BUILT__: '"test"' },
  logLevel: 'silent',
});
const file = join(tmpdir(), `terrain-landfall-${process.pid}.mjs`);
writeFileSync(file, built.outputFiles[0]?.text ?? '');
// biome-ignore lint/suspicious/noExplicitAny: the bundle is the code under test, imported by path
const { sampleCourse, xzOf, compile, pinned, sectorFactor, trenched }: any = await import(file);

const many = (k: number): Point[] => Array.from({ length: k }, (_, i) => ({ distance: 100 + 10 * i, angle: 7 * i }));

test('a path, a sea, a pin and a trench hold any number of places: 26 and 40 are texels, not uniforms', () => {
  for (const op of ['path', 'pin', 'trench'] as const) {
    const c = compile([{ op, points: many(26) } as Land[number]]);
    const tex = c.beds.find((b: { n: number }) => b.n === 0);
    assert.ok(tex, `${op} makes a texture`);
    assert.ok((c.uniforms[0]?.[1][0] ?? 0) >= 26, `${op} says how many`);
    assert.equal(c.notes.filter((n: string) => /at most/.test(n)).length, 0);
  }
  const p = compile([{ op: 'path', points: many(40) }]);
  assert.equal(p.beds[0]?.w, 40);
  assert.equal(p.uniforms[0]?.[1].length, 16);
  const s = compile([{ op: 'sea', points: many(26) }]);
  assert.ok((s.uniforms[0]?.[1][0] ?? 0) > 26);
});

test('a course of 20 places is sampled whole, and carries each place its own values along the span', () => {
  const places = many(20).map(xzOf);
  const { verts } = sampleCourse(
    places,
    { amplitude: 0, scale: 30, seed: 0 },
    [0, 0],
    [0, 0],
    places.map((_, i) => [i, 2 * i]),
  );
  assert.ok(verts.length > 20 && verts.length <= 256);
  assert.deepEqual(verts[0]?.v, [0, 0]);
  const last = verts[verts.length - 1]?.v as number[];
  assert.ok(Math.abs((last[0] as number) - 19) < 1e-9 && Math.abs((last[1] as number) - 38) < 1e-9);
});

test('pin meets each height exactly at its place, leaves the land beyond its radius, and keeps the land between', () => {
  const base = (x: number, z: number) => 5 * Math.sin(x / 40) + 0.01 * z;
  const pins = [
    { x: 0, z: 0, height: 100, radius: 200 },
    { x: 60, z: 30, height: -20, radius: 100 },
    { x: 1000, z: 0, height: 700, radius: 300 },
  ];
  for (const p of pins) assert.ok(Math.abs(pinned(pins, base, p.x, p.z) - p.height) < 0.05, `met at ${p.x}, ${p.z}`);
  assert.equal(pinned(pins, base, 5000, 5000), base(5000, 5000));
});

test('sector is 1 well inside, 0 outside the angles and the band, and wraps through 0 degrees', () => {
  const s = { from: 330, to: 30, near: 100, far: 1000, softness: 50, height: 1 };
  assert.equal(sectorFactor(s, 500, 0), 1);
  assert.equal(sectorFactor(s, -500, 0), 0);
  assert.equal(sectorFactor(s, 50, 0), 0);
  assert.equal(sectorFactor(s, 2000, 0), 0);
  assert.ok(sectorFactor(s, 500, 500 * Math.tan(0.5)) > 0);
  assert.equal(sectorFactor({ ...s, from: 0, to: 0 }, -500, 0), 1);
});

test('trench: the floor is level minus depth in the bed, the ground beyond the valley is untouched, and it never raises', () => {
  const places = [
    [0, 0],
    [200, 0],
  ] as [number, number][];
  const { verts } = sampleCourse(
    places,
    { amplitude: 0, scale: 30, seed: 0 },
    [0, 0],
    [0, 0],
    [
      [10, 50, 8, 2],
      [10, 50, 8, 2],
    ],
  );
  const v = verts.map((q: object) => ({ ...q, w: 8, d: 2 }));
  assert.equal(trenched(v, 40, 100, 0), 8);
  assert.equal(trenched(v, 40, 100, 80), 40);
  assert.equal(trenched(v, 3, 100, 0), 3);
  const mid = trenched(v, 40, 100, 20);
  assert.ok(mid > 8 && mid < 40);
});

test('compile of pin, sector and trench makes shaders that name their texture and read the land so far', () => {
  const land: Land = [
    { op: 'noise', height: 100 },
    { op: 'pin', points: [{ distance: 0, angle: 0, height: 50 }] },
    { op: 'trench', points: many(3), level: 5 },
    { op: 'multiply', with: [[{ op: 'sector', from: 0, to: 90 }]] },
  ];
  const c = compile(land);
  const text = c.passes.map((p: { glsl: string }) => p.glsl).join('\n');
  assert.match(text, /float pin_\d+\(/);
  assert.match(text, /float tr_\d+\(/);
  assert.match(text, /TH_\d+\(q\.xy\)/);
  assert.equal(c.beds.length, 2);
});
