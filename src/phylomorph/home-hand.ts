// The home page's hand column: the body study's own hand (studies/body.ts, the 'hand' detail), drawn by the library.

import { released, sampleMesh } from '../ink/divide.ts';
import type { FieldMesh } from '../ink/gl.ts';
import { type Drop, divide, type Frame, type Material } from '../ink/index.ts';
import { type Body, boneEnd, fk, poseOf, readBody, surfaceOf, type View } from './body.ts';
import { leafInk } from './home-forms.ts';
import { beadSpots, breathing, demo, parting, rainbow } from './home-kit.ts';
import { point, size } from './studies/study.ts';

let body: Body | undefined;
let scratch = new Float32Array(0);
let mask: Uint8Array | undefined;
let key = '';
let kept: Made | undefined;

type Made = { drops: Drop[]; mesh: FieldMesh };
/** the hand's surface, its fingers curling a little with the breath; `k` scales the whole view, `down` lowers it in the cell */
function surface(b: Body, f: Frame, k: number): Made {
  const bend = f.still ? 0.15 : 0.3 * breathing(f);
  const p = poseOf(b, { kind: 'pose', key: 'standing' }, 0);
  for (let i = 2; i <= 5; i++)
    for (let j = 1; j <= 3; j++) {
      const joint = b.bone[`finger${i}-${j}.R`];
      if (joint === undefined) continue;
      const turn = bend * (0.29 + j * 0.045);
      p.q.set([0, Math.sin(turn), 0, Math.cos(turn)], joint * 4);
    }
  const yaw = -0.46 - (Math.PI / 10) * 0.38;
  const sk = fk(b, p, 0);
  const view: View = { at: [0, 0], unit: size(f) * 4.9 * k, yaw };
  const p0 = boneEnd(b, sk, view, 'wrist.R', 'head');
  const p1 = boneEnd(b, sk, view, 'finger3-2.R', 'tail');
  const target = point(f, 0.5, 0.52);
  view.at = [target[0] - p0[0] * 0.44 - p1[0] * 0.56, target[1] - p0[1] * 0.44 - p1[1] * 0.56];
  if (scratch.length < b.skin.pos.length) scratch = new Float32Array(b.skin.pos.length);
  const s = surfaceOf(b, 'skin', sk, view, scratch);
  const tri: number[] = [];
  for (let i = 0; i + 2 < b.triangles.length; i += 3) {
    const [x, y, z] = [b.triangles[i] ?? 0, b.triangles[i + 1] ?? 0, b.triangles[i + 2] ?? 0];
    if (mask?.[x] && mask[y] && mask[z]) tri.push(x, y, z);
  }
  const mesh = { ...s, tri: Uint16Array.from(tri) } as unknown as FieldMesh;
  return { drops: [...sampleMesh(mesh as never)], mesh };
}

/** the hand, filling its cell as the leaf does */
function hand(f: Frame): Made | undefined {
  if (!body) return undefined;
  const k = `${f.w}|${f.h}|${f.t}`;
  if (k === key && kept) return kept;
  key = k;
  kept = surface(body, f, 1.7);
  return kept;
}

const make = (id: string, material: (f: Frame) => Material, parts = false): void => {
  const s = demo(id, (sc) =>
    sc.add({
      material,
      mesh: (f) => {
        const h = hand(f);
        const u = parts ? parting(f, leafInk(f)).apart : 0;
        return h && released(u) < 1 ? { ...h.mesh, release: released(u) } : null;
      },
      drops: (f) => {
        const h = hand(f);
        const u = parts ? parting(f, leafInk(f)).apart : 0;
        return h && u > 0 ? divide(h.drops, beadSpots(f), u, f, 0) : [];
      },
    }),
  );
  hands.push(s);
};
const hands: { draw: () => void }[] = [];
make('h-plain', (f: Frame) => ({ colour: rainbow(f), glow: 0 }));
make('h-glow', (f: Frame) => ({ colour: rainbow(f), glow: 0.3 + 0.7 * breathing(f) }));
make('h-lit', (f: Frame) => ({ colour: rainbow(f), tint: rainbow(f, 0.5), translucency: 1 }));
make('h-parts', (f: Frame) => ({ colour: rainbow(f), glow: 0 }), true);

fetch('body.bin')
  .then((r) => r.arrayBuffer())
  .then((buf) => {
    const b = readBody(buf);
    // the hand alone: the skin past the wrist, within reach of the fingers
    const at = (n: string): number[] => {
      const i = b.h.bones.indexOf(n);
      return [b.rest[i * 3] ?? 0, b.rest[i * 3 + 1] ?? 0, b.rest[i * 3 + 2] ?? 0];
    };
    const w = at('wrist.R');
    const m = at('finger3-2.R');
    const e = [0, 1, 2].map((j) => (w[j] ?? 0) + ((m[j] ?? 0) - (w[j] ?? 0)) * 1.45);
    const a = [0, 1, 2].map((j) => (e[j] ?? 0) - (w[j] ?? 0));
    const len2 = a.reduce((s, x) => s + x * x, 0);
    mask = new Uint8Array(b.skin.size.length);
    for (let i = 0; i < mask.length; i++) {
      const v = [0, 1, 2].map((j) => (b.skin.pos[i * 3 + j] ?? 0) - (w[j] ?? 0));
      const along = ((v[0] ?? 0) * (a[0] ?? 0) + (v[1] ?? 0) * (a[1] ?? 0) + (v[2] ?? 0) * (a[2] ?? 0)) / len2;
      const out = Math.hypot(v[0] ?? 0, v[1] ?? 0, v[2] ?? 0) ** 2 / len2;
      mask[i] = along > -0.08 && out < 1.5 ? 1 : 0;
    }
    body = b;
    for (const s of hands) s.draw();
  })
  .catch(() => undefined);
