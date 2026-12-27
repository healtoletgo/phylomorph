import fs from 'node:fs';
import { partsOf } from '../../src/arising/apart.ts';
import { STANCES } from '../../src/arising/bearing.ts';
import { atAge, fk, poseOf, skinned } from '../../src/arising/body.ts';
import { movesOf, smooth } from '../../src/arising/moves.ts';
import { settled } from '../../src/arising/settles.ts';
import { body } from './rig.mjs';

const b = settled(body);
const rows = JSON.parse(fs.readFileSync(new URL('results/rows.json', import.meta.url), 'utf8'));
if (Object.keys(rows).length !== 15) throw new Error('results/rows.json must contain the 15 study poses');
for (const [id, [p, q]] of Object.entries(rows)) {
  const row = b.clips.get('poses');
  if (b.h.poses.includes(id) || Object.hasOwn(STANCES, id)) throw new Error(`Study pose already defined: ${id}`);
  if (
    p.length !== 3 ||
    !p.every(Number.isFinite) ||
    q.length !== 4 * b.h.moving.length ||
    !q.every((x) => Number.isInteger(x) && Math.abs(x) <= 32767)
  )
    throw new Error(`Invalid root or packed rotations for ${id}`);
  for (let i = 0; i < q.length; i += 4)
    if (Math.abs(Math.hypot(...q.slice(i, i + 4)) - 32767) > 2) throw new Error(`Invalid quaternion for ${id} at ${i}`);
  b.h.poses.push(id);
  b.clips.set('poses', { p: new Float32Array([...row.p, ...p]), q: new Int16Array([...row.q, ...q]), n: row.n + 1 });
  STANCES[id] = STANCES.standing;
}
printRow('id,age,grade,minSkinMM,leftFootMM,rightFootMM,floating,check,maxBendChangeDeg,joint');
for (const age of [25, 45, 70]) {
  const a = atAge(b, age),
    f = { ...a.skin, fit: (k) => a.fits.skin.get(k) },
    bars = partsOf(a, f);
  for (const id of ['standing', ...Object.keys(rows)])
    for (const grade of [0, 0.08]) {
      const ground = (x, _z) => x * grade;
      const m = movesOf(a, f, [id], 1, undefined, ground);
      const sk = m.at(0).bones,
        skin = skinned(a.skin, sk, new Float32Array(a.skin.pos.length));
      const gaps = [Infinity, Infinity, Infinity];
      for (let i = 0; i < skin.length; i += 3) {
        const h = 1000 * (skin[i + 1] - ground(skin[i], skin[i + 2]));
        gaps[0] = Math.min(gaps[0], h);
        for (const [k, s] of ['L', 'R'].entries()) {
          const p = sk.wp[a.h.bones.indexOf(`foot.${s}`)];
          if (Math.hypot(p[0] - skin[i], p[1] - skin[i + 1], p[2] - skin[i + 2]) < 0.14)
            gaps[k + 1] = Math.min(gaps[k + 1], h);
        }
      }
      const before = fk(a, poseOf(a, { kind: 'pose', key: id }, 0)).wp;
      const changes = [];
      for (const side of ['L', 'R'])
        for (const chain of [
          ['upperleg01', 'lowerleg01', 'foot'],
          ['upperarm01', 'lowerarm01', 'wrist'],
        ]) {
          function bend(points) {
            const [u, v, w] = chain.map((n) => points[a.h.bones.indexOf(`${n}.${side}`)]);
            const x = u.map((p, i) => p - v[i]),
              y = w.map((p, i) => p - v[i]);
            return (
              (Math.acos(
                Math.min(1, Math.max(-1, x.reduce((s, p, i) => s + p * y[i], 0) / Math.hypot(...x) / Math.hypot(...y))),
              ) *
                180) /
              Math.PI
            );
          }
          changes.push([Math.abs(bend(before) - bend(sk.wp)), `${chain[1]}.${side}`]);
        }
      const worst = changes.sort((x, y) => y[0] - x[0])[0];
      smooth(m, [id], bars);
      if (![...gaps, worst[0]].every(Number.isFinite)) throw new Error(`Invalid skin or angle measurement for ${id}`);
      printRow(
        [
          id,
          age,
          grade,
          ...gaps.map((x) => x.toFixed(2)),
          m.floating.length,
          '"pass"',
          worst[0].toFixed(2),
          worst[1],
        ].join(','),
      );
    }
}
function printRow(row) {
  process.stdout.write(`${row}\n`);
}
