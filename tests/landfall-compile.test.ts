// The compiled world of v8.form (Terrain's land steps and config, the water's sources, the rocks, the sections) is the same as the snapshot taken before compile.ts became the graph of per-prototype lowerings (engine-audit, round 6). WRITE_SNAPSHOT=1 rewrites the snapshot.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { test } from 'node:test';
import { compile } from '../src/phylomorph/landfall/compile.ts';
import { check, type Forms } from '../src/phylomorph/landfall/form/index.ts';

const source = readFileSync('src/phylomorph/landfall/v8.form', 'utf8');
const state = { time: 10, date: '2026-06-21', lat: 49 };

// numbers to 9 significant figures: Math's functions differ in the last place between machines (this Mac's ARM and the deploy's x86)
const round = (v: unknown): unknown =>
  typeof v === 'number'
    ? Number(v.toPrecision(9))
    : Array.isArray(v)
      ? v.map(round)
      : v && typeof v === 'object'
        ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, round(x)]))
        : v;

test('v8.form compiles to the snapshot', () => {
  const world = compile(check(source).forms as Forms, state);
  const got = JSON.parse(JSON.stringify(world));
  if (process.env['WRITE_SNAPSHOT']) {
    writeFileSync('tests/landfall-compile-snapshot.json', `${JSON.stringify(got, null, 1)}\n`);
    return;
  }
  const want = JSON.parse(readFileSync('tests/landfall-compile-snapshot.json', 'utf8'));
  assert.deepEqual(round(got), round(want));
});
