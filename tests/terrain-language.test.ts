// The land language and its migration, pinned: every preset land and a set of old-version configs go through toConfig (migrate) and the compiler, and the result must equal the
// golden file made from the code before language.ts and migrate.js became TypeScript. Regenerate on purpose with UPDATE_GOLDEN=1.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { build } from 'esbuild';

const root = new URL('../', import.meta.url);
const GOLDEN = new URL('terrain-language.golden.json', import.meta.url);

// the terrain modules import GLSL as text, so they are bundled the way the page's build does it
const entry = `
export { toConfig } from ${JSON.stringify(new URL('src/phylomorph/terrain/config.ts', root).pathname)};
export { compile } from ${JSON.stringify(new URL('src/phylomorph/terrain/land.ts', root).pathname)};
export { LANDS } from ${JSON.stringify(new URL('src/phylomorph/terrain/lands.ts', root).pathname)};
export * as language from ${JSON.stringify(new URL('src/phylomorph/terrain/language.ts', root).pathname)};
`;
const built = await build({
  stdin: { contents: entry, resolveDir: new URL('.', root).pathname, loader: 'ts' },
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
  target: 'es2022',
  loader: { '.glsl': 'text', '.svg': 'text' },
  define: { __BUILT__: '"test"' },
  logLevel: 'silent',
});
const file = join(tmpdir(), `terrain-language-${process.pid}.mjs`);
writeFileSync(file, built.outputFiles[0]?.text ?? '');
// biome-ignore lint/suspicious/noExplicitAny: the bundle is the code under test, imported by path
const m: any = await import(file);

// configs in the earlier versions: 0 (no version: widths, radians, x and z, area), 3, 4 and 5, each with the steps it knew
const OLD0 = {
  size: 3,
  sea: 0.3,
  land: [
    { op: 'noise', seed: 2, type: 'gradient', height: 0.8 },
    { op: 'cells', scale: 0.5 },
    { op: 'gullies', angle: 20, depth: 0.1 },
    { op: 'cone', x: [0.2, 0.4], z: -0.3, radius: [0.3, 0.5], height: 0.7 },
    { op: 'blur' },
    { op: 'sharpen', radius: 0.05 },
    { op: 'round' },
    { op: 'island-mask', radius: 0.7, off: true },
    { op: 'terraces', steps: 4 },
    { op: 'curve', power: 1.5 },
    { op: 'replace', by: 'height', threshold: 0.5 },
    { op: 'replace' },
    { op: 'carve', with: [{ op: 'flat', level: 0.2 }] },
    { op: 'multiply', with: [{ op: 'noise' }] },
    { op: 'detail', with: [{ op: 'noise', scale: 0.1 }] },
    { op: 'regions', cell: 0.3, with: [{ op: 'cone' }] },
    { op: 'warp', with: [{ op: 'noise' }] },
    { op: 'scatter', area: 0.5, spacing: 0.3, with: [{ op: 'cone', radius: 0.2, height: 0.5 }] },
    { op: 'scatter', with: [{ op: 'noise' }] },
    { op: 'union', how: 'max', lands: [[{ op: 'noise' }, { op: 'blur' }], [{ op: 'cone', x: 0.1, z: 0.1 }]] },
  ],
  camera: { mode: 'orbit', yaw: 1, pitch: 0.5, distance: 2 },
  sky: { time: 12, cloud: 0.4 },
};
const OLD3 = {
  version: 3,
  size: 3000,
  height: 2000,
  sea: 0.4,
  land: [
    { op: 'noise', height: 1 },
    { op: 'gullies', depth: 0.1 },
    { op: 'terraces', steps: 5 },
    { op: 'multiply', with: [{ op: 'island', radius: 800 }] },
    { op: 'replace', by: 'slope', threshold: 20 },
  ],
  camera: { mode: 'walk', distance: 100, angle: 40, yaw: 10, pitch: 2 },
};
const OLD4 = {
  version: 4,
  sea: 12,
  land: [
    { op: 'cone', distance: 0, angle: 0, radius: 300, height: 200 },
    { op: 'replace', by: 'height', threshold: 150 },
  ],
  camera: { mode: 'orbit', yaw: 5, pitch: 20, distance: 900 },
};
const OLD5 = {
  version: 5,
  sea: 5,
  land: [
    { op: 'flat', level: 3 },
    { op: 'noise', scale: 400, height: 50 },
  ],
  sky: { time: 9, cloud: 0.2 },
};
// the step the language never had (thermal): migrate renames its angle, and the compiler does not meet it
const OLD0T = { size: 2, land: [{ op: 'noise' }, { op: 'thermal', angle: 30 }] };
const OLD6 = { version: 6, land: [{ op: 'flat', level: 3 }], sea: 1, camera: { mode: 'walk', time: 7, journey: 500 } };
const OLD: Record<string, unknown> = { OLD0, OLD3, OLD4, OLD5, OLD6, OLD0T };

const sha = (x: unknown) => createHash('sha1').update(JSON.stringify(x)).digest('hex');

function snapshot() {
  const out: Record<string, unknown> = {};
  const one = (name: string, config: unknown) => {
    const t = m.toConfig(structuredClone(config));
    const c =
      name === 'OLD0T' ? { notes: [], reach: 0, passes: [], uniforms: [], scatters: [] } : m.compile(t.config.land);
    out[name] = {
      config: t.config,
      view: t.view,
      notes: t.notes,
      compile: {
        notes: c.notes,
        reach: c.reach,
        passes: c.passes.length,
        hash: sha([c.passes, c.uniforms, c.scatters]),
      },
    };
  };
  for (const p of m.LANDS) one(`preset: ${p.name}`, p.config);
  for (const [k, v] of Object.entries(OLD)) one(k, v);
  return out;
}

test('the preset lands and the old-version configs give the same configs and compiled lands as before', () => {
  const now = JSON.parse(JSON.stringify(snapshot()));
  if (process.env['UPDATE_GOLDEN']) writeFileSync(GOLDEN, `${JSON.stringify(now, null, 1)}\n`);
  assert.deepEqual(now, JSON.parse(readFileSync(GOLDEN, 'utf8')));
});

// the table's values in metres, params in the uniform order the shaders read (uV[i]): the conversion to metres is written out in the table now, and must give today's numbers
test('the language table: every op, its group and its params in uniform order, with the values in metres', () => {
  type Q = {
    n: string;
    label: string;
    def: number | string;
    min?: number;
    max?: number;
    step?: number;
    options?: string[];
    polar?: string;
  };
  const table = Object.fromEntries(
    Object.entries(m.language.OPS as Record<string, { group: string; name: string; params: Q[] }>).map(([k, d]) => [
      k,
      {
        group: d.group,
        name: d.name,
        params: d.params.map(({ n, label, def, min, max, step, options, polar }) => ({
          n,
          label,
          def,
          min,
          max,
          step,
          options,
          polar,
        })),
      },
    ]),
  );
  const now = JSON.parse(JSON.stringify(table));
  const path = new URL('terrain-language.ops.json', import.meta.url);
  if (process.env['UPDATE_GOLDEN']) writeFileSync(path, `${JSON.stringify(now, null, 1)}\n`);
  assert.deepEqual(now, JSON.parse(readFileSync(path, 'utf8')));
});
