import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { SpaceNode } from '../src/phylomorph/landfall/form/index.ts';
import { dim } from '../src/phylomorph/landfall/select.ts';

const polar = (b: [number, number] | null, d: [number, number] | null, e?: [number, number] | null): SpaceNode => ({
  kind: 'polar',
  bearing: b && { lo: b[0], hi: b[1] },
  distance: d && { lo: d[0], hi: d[1] },
  elevation: e === undefined ? undefined : e && { lo: e[0], hi: e[1] },
});
const point = polar([90, 90], [5, 5]);
const ray = polar([90, 90], [5, 50]);
const sector = polar([10, 80], [5, 50]);
const volume = polar([10, 80], [5, 50], [0, 20]);

test('dim of a polar literal counts its bounded, non-degenerate intervals', () => {
  assert.equal(dim(point), 0);
  assert.equal(dim(polar([90, 90], [5, 5], [3, 3])), 0);
  assert.equal(dim(polar(null, [5, 5])), 1); // a * bearing is the full turn: a circle
  assert.equal(dim(ray), 1);
  assert.equal(dim(polar([10, 80], [5, 5])), 1); // an arc
  assert.equal(dim(polar(null, [0, 50000], null)), 2); // a disc
  assert.equal(dim(polar(null, null, null)), 2);
  assert.equal(dim(sector), 2);
  assert.equal(dim(volume), 3);
  assert.equal(dim({ kind: 'ellipticColumn', center: point, rx: 10, ry: 15 }), 2); // no elevation range: its footprint
  assert.equal(dim({ kind: 'ellipticColumn', center: polar([10, 10], [5, 5], [0, 20]), rx: 10, ry: 15 }), 3); // a bounded elevation range: a volume
});

test('dim of each other kind of Space', () => {
  assert.equal(dim({ kind: 'course', anchors: [] }), 1);
  assert.equal(dim({ kind: 'riverCourse', sections: [] }), 1);
  assert.equal(dim({ kind: 'ellipticColumn', center: point, rx: 1, ry: 2 }), 2);
  assert.equal(dim({ kind: 'union', parts: [point, sector, ray] }), 2);
  assert.equal(dim({ kind: 'intersect', parts: [sector, point] }), 0);
  assert.equal(dim({ kind: 'intersect', parts: [sector, ray] }), 1);
  assert.equal(dim({ kind: 'expand', of: point, by: 3 }), 2);
  assert.equal(dim({ kind: 'expand', of: volume, by: 3 }), 3);
  assert.equal(dim({ kind: 'atDatum', of: ray, datum: 1 }), 1);
  const pred = { t: 'fn' as const, name: 'p', params: [] as string[] };
  assert.equal(dim({ kind: 'filter', of: sector, pred }), 2);
  assert.equal(dim({ kind: 'sideOf', course: { kind: 'course', anchors: [] }, direction: 0, extent: sector }), 2);
  assert.equal(dim({ kind: 'surface', owner: 'a' }), 2);
  assert.equal(dim({ kind: 'channel', owner: 'a' }), 2);
  assert.equal(dim({ kind: 'meanSurface', owner: 'a' }), 2);
});
