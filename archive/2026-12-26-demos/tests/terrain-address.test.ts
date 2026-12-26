// The address reader: every odd or old address of Terrain (they were once loaded as pages by the smoke) must read to a config
// and say, in notes, what it did not understand.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { readAddress } from '../src/phylomorph/terrain/address.ts';
import { LANDS } from '../src/phylomorph/terrain/lands.ts';
import { deviceKind, lifeSize } from '../src/phylomorph/terrain/zoom.ts';

const fallback = { ...LANDS[0]?.config, camera: { mode: 'walk', yaw: 0, pitch: 3 } };
const read = (hash: string) => readAddress(hash, fallback);
const q = (v: unknown) => `#c=${encodeURIComponent(JSON.stringify(v))}`;
const dflt = read('').config;
const firstTemplates = new Function(
  `${readFileSync(new URL('../archive/terrain-v1/templates.js', import.meta.url), 'utf8')}; return TEMPLATES;`,
)() as { config: unknown }[];

test('no config in the address: the default, and no notes', () => {
  const r = read('');
  assert.deepEqual(r.notes, []);
  assert.ok(Array.isArray(r.config.land) && r.config.land.length > 0);
  assert.deepEqual(read('#orbit=1&t=9'), r); // a hash that is not #c= is not a config
});

test('a config in the address is kept', () => {
  const r = read(q({ version: 8, land: [], sea: 3, seed: 5 }));
  assert.deepEqual(r.notes, []);
  assert.equal(r.config.sea, 3);
  assert.equal(r.config.seed, 5);
});

test('a config in the earlier language (steps, base): the default, with a note', () => {
  for (const c of [{ version: 6, steps: [{ op: 'noise' }] }, { base: 'x' }]) {
    const r = read(q(c));
    assert.ok(
      r.notes.some((n) => n.includes('earlier language')),
      JSON.stringify(r.notes),
    );
    assert.deepEqual(r.config, dflt);
  }
});

test("the first page's template config reads as it is: its land kept, no notes", () => {
  const t = firstTemplates[0]?.config as { land: unknown[] };
  const r = read(q(t));
  assert.deepEqual(r.notes, []);
  assert.equal(r.config.land.length, t.land.length);
});

test('unreadable json or escapes: the default, with the parse error in a note', () => {
  for (const h of ['#c=%7Bnot-json', '#c=%E0%A4%A']) {
    const r = read(h);
    assert.equal(r.notes.length, 1, h);
    assert.match(r.notes[0] as string, /could not be read, so the page starts from the default: /);
    assert.deepEqual(r.config, dflt);
  }
});

test('json that is not a config (null, a number, odd fields): reads, and says what it replaced', () => {
  assert.deepEqual(read('#c=null').config, dflt);
  assert.deepEqual(read('#c=null').notes, []);
  const n = read('#c=5');
  assert.ok(Array.isArray(n.config.land), 'a number: a land that is a list');
  const odd = read(q({ land: 'x', sea: 'y', camera: 7, sky: [] }));
  assert.ok(
    odd.notes.some((m) => m.includes('no land')),
    JSON.stringify(odd.notes),
  );
  assert.ok(
    odd.notes.some((m) => m.includes('the sky')),
    JSON.stringify(odd.notes),
  );
  assert.deepEqual(odd.config.land, []);
  assert.equal(odd.config.sky, undefined);
});

test('the sky magnification: missing is the default, a number from 1 is kept, anything else is noted and the default', () => {
  const sky = (magnification: unknown) => read(q({ ...fallback, sky: { magnification } }));
  const mag = (r: ReturnType<typeof read>) =>
    (r.config.sky as { magnification?: Record<string, number> } | undefined)?.magnification;
  assert.equal(mag(read('')), undefined);
  const ok = sky({ sun: 1, moon: 20.5 });
  assert.deepEqual(mag(ok), { sun: 1, moon: 20.5 });
  assert.ok(!ok.notes.some((n) => /magnification/.test(n)));
  const bad = sky({ sun: 0.5, moon: 'big' });
  assert.deepEqual(mag(bad), {});
  assert.equal(bad.notes.filter((n) => /magnification/.test(n)).length, 2);
  assert.ok(sky(3).notes.some((n) => /magnification/.test(n)));
});

test('view.zoom: a number, the word "life", or neither; another word is a note and the default', () => {
  const zoomOf = (zoom: unknown) => read(q({ version: 8, land: [], view: { yaw: 1, pitch: 2, zoom } }));
  assert.equal(zoomOf(41.5).view.zoom, 41.5);
  assert.equal(zoomOf('life').view.zoom, 'life');
  assert.deepEqual(zoomOf('life').notes, []);
  const bad = zoomOf('huge');
  assert.equal(bad.view.zoom, undefined);
  assert.ok(
    bad.notes.some((n) => n.includes('view.zoom')),
    JSON.stringify(bad.notes),
  );
  assert.equal(read(q({ version: 8, land: [] })).view.zoom, undefined); // 1x is left out of the address
});

test('life size: the window subtends the angle its real length makes at the guessed distance', () => {
  const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 0.05, `${a} vs ${b}`);
  near(lifeSize(390, 'phone'), 11.8);
  near(lifeSize(900, 'desktop'), 22.4);
  assert.equal(deviceKind(true, 390), 'phone');
  assert.equal(deviceKind(true, 820), 'tablet');
  assert.equal(deviceKind(false, 1080), 'desktop');
});
