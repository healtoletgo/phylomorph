import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { columns, du, r0, readLayout, rings } from '../src/arising/radial.js';
import { NO_WATER, waterOf } from '../src/arising/water-store.js';
import { riverLevelAt } from '../src/landfall/field.ts';

const v8 = JSON.parse(readFileSync('src/arising/v8.json', 'utf8'));
readLayout([556, 912, 2, v8.sea, 1.7]);
const { sections } = v8.river;
const levels = sections.map((_, i) => -i / 10);
const stroke = { from: [15, 36], to: [12, 36], width: 2, bend: 0, cover: 0.9 };
const { store, levels: flat } = waterOf({ sections, levels, strokes: [stroke] });
const texel = (ring, column) => 4 * (column * (rings + 1) + ring);

test('the river is as high as Landfall has it, wherever Landfall has a river', () => {
  // Landfall's own trench: the levels written, then each section
  const k = [
    0,
    sections.length,
    ...sections.flatMap(([x, z, half, deep, valley], i) => [x, z, half, deep, valley, levels[i]]),
  ];
  const trench = { kind: 'trench', k, kids: [] };
  let wet = 0;
  for (let ring = 0; ring <= rings; ring += 3)
    for (let column = 0; column < columns; column += 5) {
      const r = r0 * Math.expm1(ring * du);
      const level = riverLevelAt(trench, [r * Math.cos(column * du), r * Math.sin(column * du)]);
      if (Number.isNaN(level)) continue;
      wet++;
      assert.ok(Math.abs(store[texel(ring, column)] - level) < 1e-3, `ring ${ring}, column ${column}`);
      assert.equal(flat[ring * columns + column], store[texel(ring, column)]);
    }
  assert.ok(wet > 100, `only ${wet} places in the river`);
});

test('there is no river on the hills, and its current runs down its course', () => {
  assert.equal(store[texel(600, 0)], NO_WATER);
  const [a, b] = [sections[50], sections[51]];
  const ring = Math.round(Math.log1p(Math.hypot(a[0], a[1]) / r0) / du);
  const column = (Math.round(Math.atan2(a[1], a[0]) / du) + columns) % columns;
  const [, x, z] = store.subarray(texel(ring, column));
  assert.ok(x * (b[0] - a[0]) + z * (b[1] - a[1]) > 0);
});

test('whitewater lies where it is painted, and nowhere past it', () => {
  const at = (x, z) => {
    const ring = Math.round(Math.log1p(Math.hypot(x, z) / r0) / du);
    return store[texel(ring, (Math.round(Math.atan2(z, x) / du) + columns) % columns) + 3];
  };
  assert.ok(at(14.5, 36) > 0.6);
  assert.equal(at(14.5, 42), 0);
});

test('a course without a level for each section is refused', () => {
  assert.throws(() => waterOf({ sections, levels: [0], strokes: [] }), /81 sections of its course, but 1 levels/);
});
