// The home page's hand column: the body study's own hand (studies/body.ts, the 'hand' detail), drawn by the library.

import { released, sampleMesh } from '../ink/divide.ts';
import type { FieldMesh } from '../ink/gl.ts';
import { type Drop, divide, type Frame, hex, type Material, type Point, type Scene } from '../ink/index.ts';
import { type Body, type Bones, boneEnd, fk, loadBones, poseOf, readBody, surfaceOf, type View } from './body.ts';
import { leafInk } from './home-forms.ts';
import { beadSpots, breathing, demo, parting, rainbow } from './home-kit.ts';
import { point, size } from './studies/study.ts';

const FLIP = Math.PI; // the other side of the hand to the viewer; set by looking
const PITCH = 0.4;
let body: Body | undefined;
let scratch = new Float32Array(0);
let skinMask: Uint8Array | undefined;
let boneMask: Uint8Array | undefined;
let bones: Bones | undefined;
let seenAt = NaN;
const kept = new Map<string, Made>();

type Made = { drops: Drop[]; skin: FieldMesh; bones: FieldMesh | undefined };
/** the hand and forearm of the body: fingers curling a little with the breath, held up in front of us (a camera turn) */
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
  const yaw = -0.46 - (Math.PI / 10) * 0.38 + FLIP;
  const sk = fk(b, p, 0);
  const view: View = { at: [0, 0], unit: size(f) * 4.9 * k, yaw };
  const p0 = boneEnd(b, sk, view, 'wrist.R', 'head');
  const target = point(f, 0.55, 1.0);
  view.at = [target[0] - p0[0], target[1] - p0[1]];
  const cp = Math.cos(PITCH);
  const sp = Math.sin(PITCH);
  const turn = (a: Float32Array, about: Point, flip: 1 | -1): void => {
    for (let i = 0; i < a.length; i += 3) {
      const x = -((a[i] ?? 0) - about[0]);
      const u = -(flip * (a[i + 1] ?? 0) - about[1] * flip);
      const z = a[i + 2] ?? 0;
      a[i] = about[0] + x;
      a[i + 1] = flip * (about[1] * flip + (u * cp + z * sp));
      a[i + 2] = -u * sp + z * cp;
    }
  };
  const meshFor = (which: 'skin' | Bones, tris: ArrayLike<number>, mask: Uint8Array | undefined): FieldMesh => {
    const m = which === 'skin' ? b.skin : which;
    if (scratch.length < m.pos.length) scratch = new Float32Array(m.pos.length);
    const s = surfaceOf(b, which, sk, view, scratch);
    turn(s.pos, target, -1);
    turn(s.nrm, [0, 0], 1);
    const tri: number[] = [];
    for (let i = 0; i + 2 < tris.length; i += 3) {
      const [x, y, z] = [tris[i] ?? 0, tris[i + 1] ?? 0, tris[i + 2] ?? 0];
      if (mask?.[x] && mask[y] && mask[z]) tri.push(x, y, z);
    }
    return { ...s, tri: Uint16Array.from(tri) } as unknown as FieldMesh;
  };
  const skin = meshFor('skin', b.triangles, skinMask);
  return {
    drops: [...sampleMesh(skin as never)],
    skin,
    bones: bones ? meshFor(bones, bones.tri, boneMask) : undefined,
  };
}

/** the hand, filling its cell as the leaf does; worked out once a frame for every cell of one size */
function hand(f: Frame): Made | undefined {
  if (!body) return undefined;
  if (f.t !== seenAt) {
    seenAt = f.t;
    kept.clear();
  }
  const k = `${f.w}|${f.h}`;
  let made = kept.get(k);
  if (!made) {
    made = surface(body, f, 1.45);
    kept.set(k, made);
  }
  return made;
}

/** the same mesh with flat normals: lit as the ink's own contour is, with none of its own relief */
const flat = (m: FieldMesh): FieldMesh => {
  const nrm = new Float32Array(m.nrm.length);
  for (let i = 2; i < nrm.length; i += 3) nrm[i] = 1;
  return { ...m, nrm };
};

const make = (id: string, material: (f: Frame) => Material, parts = false): void => {
  const s = demo(id, (sc) =>
    sc.add({
      material,
      mesh: (f) => {
        const h = hand(f);
        const u = parts ? parting(f, leafInk(f)).apart : 0;
        return h && released(u) < 1 ? { ...h.skin, release: released(u) } : null;
      },
      drops: (f) => {
        const h = hand(f);
        const u = parts ? parting(f, leafInk(f)).apart : 0;
        return h && u > 0
          ? divide(
              h.drops.filter((d) => d.y < f.h),
              beadSpots(f),
              u,
              f,
              0,
            )
          : [];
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

/** one layer of the hand, as a thing of its own */
const layer = (
  sc: Scene,
  which: 'skin' | 'bones',
  material: Material | ((f: Frame) => Material),
  shape: (m: FieldMesh) => FieldMesh = (m) => m,
  depth = 0,
): void => {
  sc.add({
    depth,
    material,
    mesh: (f) => {
      const m = hand(f)?.[which];
      return m ? shape(m) : null;
    },
  });
};
const build = (id: string, setup: (sc: Scene) => void): void => {
  hands.push(demo(id, setup));
};
// A hand, step by step
build('hb1', (s) => layer(s, 'bones', { colour: hex('#9aa190') }));
build('hb2', (s) => layer(s, 'skin', { colour: hex('#c9c6b8') }, flat));
build('hb3', (s) => layer(s, 'skin', { colour: hex('#d9b49a') }, flat));
build('hb4', (s) => layer(s, 'skin', { colour: hex('#d9b49a'), translucency: 0.3, tint: hex('#ffb27a') }, flat));
build('hb5', (s) => layer(s, 'skin', { colour: hex('#d9b49a'), translucency: 0.3, tint: hex('#ffb27a') }));
// Form: the body, its bones read through the skin
build('f-body', (s) => {
  layer(s, 'bones', { colour: hex('#f2c45e') }, (m) => m, -0.1);
  layer(
    s,
    'skin',
    (f) => ({ colour: hex('#d2a688'), opacity: 0.4 + 0.15 * breathing(f) }),
    (m) => m,
    0,
  );
});
/** the hand's own part of a mesh: whatever is moved by the right forearm, wrist and fingers */
const handOf = (b: Body, joint: (i: number) => number): Uint8Array => {
  const n = b.skin.size.length;
  const mask = new Uint8Array(n);
  for (let i = 0; i < n; i++)
    mask[i] = /^(lowerarm|wrist|hand|metacarpal|finger|thumb)\S*\.R$/.test(b.h.bones[joint(i)] ?? '') ? 1 : 0;
  return mask;
};
const dominant = (m: { skinI: Uint8Array; skinW: Uint8Array }) => (i: number) => {
  let best = 0;
  for (let c = 1; c < 4; c++) if ((m.skinW[i * 4 + c] ?? 0) > (m.skinW[i * 4 + best] ?? 0)) best = c;
  return m.skinI[i * 4 + best] ?? 0;
};

fetch('body.bin')
  .then((r) => r.arrayBuffer())
  .then(async (buf) => {
    const b = readBody(buf);
    skinMask = handOf(b, dominant(b.skin));
    body = b;
    for (const s of hands) s.draw();
    bones = await loadBones(b);
    boneMask = new Uint8Array(bones.size.length);
    const pick = dominant(bones);
    for (let i = 0; i < boneMask.length; i++)
      boneMask[i] = /^(lowerarm|wrist|hand|metacarpal|finger|thumb)\S*\.R$/.test(b.h.bones[pick(i)] ?? '') ? 1 : 0;
    kept.clear();
    seenAt = NaN;
    for (const s of hands) s.draw();
  })
  .catch(() => undefined);
