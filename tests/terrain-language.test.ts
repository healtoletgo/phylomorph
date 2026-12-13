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
// version 7, the address as written until v8: the camera holds the place, the view, the time and the journey, `with` one land and `lands` several
const OLD7 = {
  version: 7,
  land: [
    { op: 'flat', level: 0 },
    { op: 'scatter', seed: 2, spacing: 300, with: [{ op: 'cone', seed: 0, radius: [150, 210], height: [126.7, 396] }] },
    {
      op: 'multiply',
      strength: 1,
      with: [{ op: 'island', distance: 0, angle: 0, radius: 1300, falloff: 1, height: 1 }],
    },
    {
      op: 'union',
      how: 'max',
      softness: 0.1,
      lands: [
        [
          { op: 'noise', seed: 3 },
          { op: 'blur', radius: 8 },
        ],
        [{ op: 'cone', seed: 1 }],
      ],
    },
  ],
  sea: -100,
  seed: 4,
  sky: { weather: 'Clear', celestial: 'Earth' },
  camera: {
    place: 'lake 2',
    yaw: 12.5,
    pitch: 3,
    fov: 41.5,
    time: 21.25,
    lat: 47.5,
    journey: 123.4,
    date: '2026-06-01',
  },
};
const OLD7D = {
  version: 7,
  land: [{ op: 'flat', level: 2 }],
  sea: 0,
  camera: {
    distance: 850.5,
    angle: 33,
    yaw: 1,
    pitch: -5,
    fov: 60,
    time: 5,
    lat: -33.9,
    journey: 0,
    date: '2026-12-21',
  },
};
// version 8: the same as OLD7 in the new words (`with` a list of lands for every merge, `place`, `view` with `zoom`, `when`, `journey`)
const V8 = {
  version: 8,
  land: [
    { op: 'flat', level: 0 },
    {
      op: 'scatter',
      seed: 2,
      spacing: 300,
      with: [[{ op: 'cone', seed: 0, radius: [150, 210], height: [126.7, 396] }]],
    },
    {
      op: 'multiply',
      strength: 1,
      with: [[{ op: 'island', distance: 0, angle: 0, radius: 1300, falloff: 1, height: 1 }]],
    },
    {
      op: 'union',
      how: 'max',
      softness: 0.1,
      with: [
        [
          { op: 'noise', seed: 3 },
          { op: 'blur', radius: 8 },
        ],
        [{ op: 'cone', seed: 1 }],
      ],
    },
  ],
  sea: -100,
  seed: 4,
  sky: { weather: 'Clear', celestial: 'Earth' },
  place: 'lake 2',
  view: { yaw: 12.5, pitch: 3, zoom: 41.5 },
  when: { date: '2026-06-01', time: 21.25, lat: 47.5 },
  journey: 123.4,
};
// version 8 with the stage 3 words: cells with octaves, gain and the mode blocks, replace with how sum (a tail), a wrong word for how
const V8ROCK = {
  version: 8,
  land: [
    { op: 'cells', scale: 80, height: 60 },
    { op: 'cells', mode: 'blocks', seed: 3, scale: 0.5, octaves: 6, gain: 0.4, height: 0.02, off: true },
    {
      op: 'replace',
      slope: 30,
      how: 'sum',
      with: [[{ op: 'cells', mode: 'blocks', seed: 3, scale: 1, sharpness: 0.6, octaves: 4, gain: 0.55, height: 0.3 }]],
    },
    { op: 'replace', slope: 20, how: 'plus', with: [[{ op: 'cells', scale: 0.1, height: 0.01 }]] },
  ],
  sea: -100,
};
const OLD: Record<string, unknown> = { OLD0, OLD3, OLD4, OLD5, OLD6, OLD0T, OLD7, OLD7D, V8, V8ROCK };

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

// a link made before version 8 loads to the same view: the same config, view and compiled land as its version 8 form
test('version 7 and its version 8 form read the same', () => {
  const a = m.toConfig(structuredClone(OLD7));
  const b = m.toConfig(structuredClone(V8));
  assert.deepEqual(a.config, b.config);
  assert.deepEqual(a.view, b.view);
  assert.deepEqual(a.notes, b.notes);
  assert.deepEqual(a.view, { yaw: 12.5, pitch: 3, zoom: 41.5 });
  assert.ok(Math.abs(a.config.journey - 123.4) < 1e-9);
  assert.equal(a.config.time, 21.25);
  assert.equal(sha(m.compile(a.config.land).passes), sha(m.compile(b.config.land).passes));
});
// a v7 link written with a distance and angle, and the journey of an old config, migrate to the same words
test('a version 7 walk place and a version 6 journey migrate', () => {
  assert.deepEqual(m.toConfig(structuredClone(OLD7D)).config.place, { distance: 850.5, angle: 33 });
  const six = m.toConfig(structuredClone(OLD6));
  assert.equal(six.config.journey, 0);
  assert.ok(six.notes.some((n: string) => n.includes('journey')));
});

// version 10 -> 11: a path with a bed (width, depth, slope) is the path without it and a trench along the same places
test('a version 10 path with a bed migrates to the path and a trench', () => {
  const place = (distance: number, angle: number) => ({ distance, angle });
  const old = {
    version: 10,
    land: [
      { op: 'flat', level: 0 },
      {
        op: 'path',
        points: [{ points: [place(0, 0), place(100, 0), place(200, 0)], width: [10, 30], depth: 3, slope: 45 }],
      },
    ],
  };
  const t = m.toConfig(structuredClone(old));
  const land = t.config.land as {
    op: string;
    points?: { points?: unknown[]; width?: unknown }[] & { width?: number }[];
    radius?: number;
    depth?: number;
  }[];
  assert.deepEqual(
    land.map((st) => st.op),
    ['flat', 'path', 'trench'],
  );
  assert.equal(land[1]?.points?.[0]?.width, undefined);
  const trench = land[2] as unknown as { points: { width: number; depth: number }[]; radius: number; level: number };
  assert.deepEqual(
    trench.points.map((p) => p.width),
    [10, 20, 30],
  );
  assert.deepEqual(
    trench.points.map((p) => p.depth),
    [3, 3, 3],
  );
  assert.equal(trench.level, 0);
  assert.ok(Math.abs(trench.radius - (15 + 4.5)) < 1e-3, String(trench.radius));
  assert.ok(t.notes.some((n: string) => n.includes('path beds are retired')));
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

// material: a step's value on every op. A land that names none compiles as before (the goldens above); one that does carries coverage.
const cone = { op: 'cone', radius: 300, height: 100 };
test('material on a merge: the other land is mixed in by the weight that chooses it', () => {
  const land = [
    { op: 'flat', level: 0 },
    { op: 'blend', strength: 0.5, with: [[{ ...cone, material: 'rock' }]] },
    { op: 'replace', slope: 90, height: 50, how: 'mix', with: [[{ op: 'flat', level: 0, material: 'snow' }]] },
    { op: 'union', how: 'max', softness: 5, with: [[{ ...cone, material: 'rock' }]] },
    { op: 'union', how: 'sum', with: [[{ ...cone, material: 'snow' }]] },
  ];
  const c = m.compile(land);
  assert.equal(c.material, true);
  assert.deepEqual(c.notes, []);
  const text = c.passes.map((p: { glsl: string }) => p.glsl).join('\n');
  assert.match(text, /gMat = mix\(m0, gMat, /); // blend and replace mix by their weight
  assert.match(text, /gMat = mix\(gMat, m0, s\)/); // union max by the soft winner's share
  assert.match(text, /vec3 m0 = gMat; h = h \+ f_\d+\(xz\); gMat = m0;/); // sum keeps this land's
  assert.match(text, /if \(xz == gMP\) gMat = TM_\d+\(xz\);/); // a baked pass hands the material on
  assert.match(text, /gMat = vec3\(1\.0, 0\.0, 0\.0\)/); // rock
  assert.match(text, /gMat = vec3\(0\.0, 1\.0, 0\.0\)/); // snow
});
test('a land that names no material compiles without one', () => {
  const c = m.compile([{ op: 'flat', level: 0 }]);
  assert.equal(c.material, false);
  assert.ok(!c.passes.some((p: { glsl: string }) => p.glsl.includes('gMat')));
});
test('a material word that is not in the list is noted at the step and read as soil', () => {
  const c = m.compile([{ op: 'cone', radius: 300, height: 100, material: 'granite' }]);
  assert.deepEqual(c.notes, ["cone: material 'granite' is not one of soil, rock, snow, grass: used soil"]);
  assert.match(c.passes.map((p: { glsl: string }) => p.glsl).join('\n'), /gMat = vec3\(0\.0, 0\.0, 0\.0\)/);
});
test('the reader keeps a step material, and the mountains preset has rock on its steep ground and snow on its highest fifth', () => {
  const t = m.toConfig({ version: 8, land: [{ op: 'cone', material: 'rock', radius: 100, height: 10 }], sea: -100 });
  assert.equal(t.config.land[0].material, 'rock');
  const preset = (name: string) => {
    const p = m.LANDS.find((l: { name: string }) => l.name === name);
    assert.ok(p, `no preset named ${name}`);
    return p.config;
  };
  const land = preset('Hill in the middle of mountains');
  const t2 = m.toConfig(structuredClone(land));
  const text = JSON.stringify(t2.config.land);
  assert.match(text, /"material":"rock"/);
  assert.match(text, /"height":118,"softness":0\.2,"how":"sum".*"material":"snow"/s);
  assert.ok(!JSON.stringify(preset('Hill in the middle of an ocean')).includes('material'));
  assert.ok(!JSON.stringify(preset('Hill in the middle of a plain')).includes('material'));
  assert.deepEqual(
    m.compile(t2.config.land).notes.filter((n: string) => n.includes('material')),
    [],
  );
});

// path courses: a path's points may be a list of courses (own places, radius, height, flare), joined by the path's fillet
const pts = (...a: [number, number][]) => a.map(([distance, angle]) => ({ distance, angle }));
const courseLand = (fillet: number, flare = 0) => [
  {
    op: 'path',
    fillet,
    points: [
      { points: pts([0, 0], [40, 180]), radius: 3, falloff: 0.5, height: 1.5, seed: 1 },
      { points: pts([0, 0], [40, 0]), radius: 4, falloff: 0.5, height: 6, flare, flareFrom: 8 },
    ],
  },
];
test('a path of two courses, with fillet 0 and with fillet 8: a block each, the fillet in uV[6], no notes', () => {
  for (const fillet of [0, 8]) {
    const c = m.compile(courseLand(fillet, 90));
    assert.deepEqual(c.notes, []);
    const v = c.uniforms[0][1];
    assert.equal(v.length, 16 + 28 * 6);
    assert.equal(v[12], 2);
    assert.equal(v[6], fillet);
    assert.equal(v[16], 2); // course 1: two places, radius 3, height 1.5, falloff 0.5, seed 1
    assert.equal(v[17], 3);
    assert.equal(v[20], 1.5);
    assert.equal(v[22], 1);
    assert.equal(v[16 + 28 + 4], 6); // course 2's own height
    assert.ok(Math.abs(v[16 + 28 + 7] - Math.PI / 2) < 1e-9); // flare 90 degrees, in radians
    assert.equal(v[16 + 28 + 8], 8);
    assert.ok(Math.abs(v[16 + 28 + 14] - 40) < 1e-9); // its last place (40 m, 0 degrees): x = 40
  }
});
test('a flare past 90 degrees is clamped, a course with one place is left out and said, a single plain path is as it was', () => {
  const c = m.compile([
    { op: 'path', points: [{ points: pts([0, 0]) }, { points: pts([0, 0], [10, 0]), flare: 200 }] },
  ]);
  const v = c.uniforms[0][1];
  assert.equal(v[16], 0);
  assert.ok(Math.abs(v[16 + 28 + 7] - Math.PI / 2) < 1e-9);
  assert.ok(c.notes.some((n: string) => n.includes('course 1 holds 1 place')));
  const plain = m.compile([{ op: 'path', points: pts([0, 0], [100, 0]) }]);
  assert.equal(plain.uniforms[0][1].length, 16); // its places are a texture now, not uniforms
  assert.equal(plain.uniforms[0][1][12], 0);
  assert.deepEqual([...plain.beds[0].data], [0, 0, 0, 0, 100, 0, 0, 0]);
});

// the profile of a course is path.glsl's, in metres from the edge of its bed: read from the sources and evaluated here, with the uniforms the compile makes
const glsl = (f: string) => readFileSync(new URL(`../src/phylomorph/terrain/${f}`, import.meta.url), 'utf8');
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
test('the sources: a course falls by path.glsl profile, and fillet 0 is the highest of the courses', () => {
  assert.match(glsl('path.glsl'), /smoothstep\(uV\[1\] \* \(1\.0 - uV\[5\]\), uV\[1\], best\)\) \* uV\[4\]/);
  const c = glsl('pathcourses.glsl');
  assert.match(c, /1\.0 - smoothstep\(0\.0, fws\[c\], es\[c\]\)\) \* hts\[c\]/);
  assert.match(c, /hmax = max\(hmax,/);
  assert.match(c, /if \(k <= 1e-4 \|\| nc < 2\) \{ fragColor = vec4\(hmax/);
});
test('one course is the plain path: the same height at every distance, any slope (falloff)', () => {
  for (const falloff of [0.1, 0.5, 1]) {
    const plain = m.compile([{ op: 'path', points: pts([0, 0], [100, 0]), radius: 20, height: 3, falloff }])
      .uniforms[0][1];
    const one = m.compile([{ op: 'path', points: [{ points: pts([0, 0], [100, 0]) }], radius: 20, height: 3, falloff }])
      .uniforms[0][1];
    const R = one[17],
      f = one[21],
      ht = one[20];
    for (const dist of [0, 5, 12, 16, 18, 20, 30]) {
      const path = (1 - smooth(plain[1] * (1 - plain[5]), plain[1], dist)) * plain[4];
      const hw = R * (1 - f);
      const course = (1 - smooth(0, R * f, dist - hw)) * ht;
      assert.ok(Math.abs(path - course) < 1e-9, `falloff ${falloff} at ${dist} m: ${path} vs ${course}`);
    }
  }
});
test('two courses of different height at fillet 0 are each their own carve, the highest (a union)', () => {
  const c = m.compile([
    {
      op: 'path',
      fillet: 0,
      points: [
        { points: pts([0, 0], [40, 0]), radius: 5, height: 2 },
        { points: pts([0, 0], [40, 90]), radius: 9, height: 5 },
      ],
    },
  ]);
  const v = c.uniforms[0][1];
  assert.equal(v[6], 0);
  assert.equal(v[12], 2);
  assert.equal(v[20], 2);
  assert.equal(v[48], 5);
  assert.deepEqual(c.notes, []);
});
