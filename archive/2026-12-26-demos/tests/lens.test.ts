import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Camera, projection, projectMesh } from '../src/ink/camera.ts';

const FRAME = { w: 1400, h: 900 } as never;
const base: Camera = { at: [0, 1.7, 0], to: [-0.3, 2.2, -1], fov: 1.0, near: 0.4 };
const DIRS: [number, number, number][] = [
  [0, 0, -1],
  [0.4, 0.2, -1],
  [-1, 0.3, -0.2],
  [0.1, -0.5, -1],
  [0.7, 0.05, -0.6],
];
for (const lens of ['perspective', 'equirectangular'] as const) {
  test(`${lens}: toDir(toScreen(d)) = d`, () => {
    const p = projection({ ...base, lens }, FRAME);
    for (const d of DIRS) {
      const u = d.map((c) => c / Math.hypot(...d));
      const s = p.toScreen(d as never);
      assert.ok(s);
      const back = p.toDir(s[0], s[1]);
      for (let i = 0; i < 3; i++) assert.ok(Math.abs((back[i] ?? 0) - (u[i] ?? 0)) < 1e-9, `${lens} ${d}`);
    }
  });
}
test('equirectangular: a turn is a pure sideways shift, a tilt a vertical one', () => {
  const at = (yaw: number, tilt: number) => {
    const look: [number, number, number] = [
      -Math.sin(yaw) * Math.cos(tilt),
      Math.sin(tilt),
      -Math.cos(yaw) * Math.cos(tilt),
    ];
    return projection({ ...base, to: [look[0], 1.7 + look[1], look[2]], lens: 'equirectangular' }, FRAME);
  };
  const d: [number, number, number] = [0.3, 0.6, -1];
  const [a, b, c] = [at(0, 0.1).toScreen(d), at(0.2, 0.1).toScreen(d), at(0, 0.3).toScreen(d)];
  assert.ok(a && b && c);
  assert.ok(Math.abs(a[1] - b[1]) < 1e-6, 'turn: no vertical change');
  assert.ok(Math.abs(a[0] - c[0]) < 1e-6, 'tilt: no sideways change');
});
test('equirectangular: triangles across the seam are dropped', () => {
  const p = projection({ ...base, lens: 'equirectangular' }, FRAME);
  const pos = new Float32Array([-1, 1.7, 5, 1, 1.7, 5, 0, 1.7, -5, -1, 1.7, 5, 1, 1.7, 5, 0, 2.7, 5]);
  const out = projectMesh(p, pos, undefined, new Uint32Array([0, 1, 2, 3, 4, 5]));
  assert.deepEqual(
    [...(out.tri ?? [])],
    [3, 4, 5].map((i) => i),
  ); // behind: small but across no seam? checked below
});
