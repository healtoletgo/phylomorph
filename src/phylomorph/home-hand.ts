// The home page's hand column: the body study's own hand (studies/body.ts, the 'hand' detail), drawn by the library.

import { errors } from '../ink/diag.ts';
import { released, sampleMesh } from '../ink/divide.ts';
import type { FieldMesh } from '../ink/gl.ts';
import {
  type Drop,
  divide,
  type Frame,
  hex,
  type Material,
  occlusionOf,
  type Scene,
  thicknessOf,
} from '../ink/index.ts';
import { atAge, type Body, type Bones, fk, loadBones, poseOf, readBody, surfaceOf, type View } from './body.ts';
import { branchInk } from './home-branch.ts';
import { ageOf, beadSpots, breathing, demo, looks, matterOf, parting } from './home-kit.ts';
import { point } from './studies/study.ts';

let body: Body | undefined;
let scratch = new Float32Array(0);
let skinMask: Uint8Array | undefined;
let boneMask: Uint8Array | undefined;
let fingerMask: Uint8Array | undefined;
let bones: Bones | undefined;
let seenAt = NaN;
const kept = new Map<string, Made>();
/** the hand's ink at rest, measured once for each cell size: the beads hold the same mass however the fingers curl */
const atRest = new Map<string, Drop[]>();

/** the years the hand shows: the body's own, or (Growing) from the youngest baked to the oldest and back over its two breaths */
const YOUNGEST = 1;
const OLDEST = 90;
const BANDS = 24;
const yearsOf = (f: Frame): number => (looks.growing && !f.still ? YOUNGEST + (OLDEST - YOUNGEST) * ageOf(f) : NaN);
/** the age band the ink's mass is measured for: the beads keep the mass of the hand they were measured on */
const bandOf = (f: Frame): number => (looks.growing && !f.still ? Math.round(ageOf(f) * BANDS) : -1);

type Made = { drops: Drop[]; skin: FieldMesh; bones: FieldMesh | undefined };
type V3 = [number, number, number];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V3): V3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
/** the hand as the body sees it: the seated body (full lotus, hands on the knees), seen from its own eyes, the fingers
 * curling a little on the out-breath and opening on the in-breath */
function surface(b0: Body, f: Frame, curl = f.still ? 0.4 : 1 - breathing(f), years = yearsOf(f)): Made {
  const b = Number.isNaN(years) ? b0 : atAge(b0, years);
  const p = poseOf(b, { kind: 'pose', key: 'lotus' }, 0);
  for (let i = 2; i <= 5; i++)
    for (let j = 1; j <= 3; j++) {
      const joint = b.bone[`finger${i}-${j}.R`];
      if (joint === undefined) continue;
      // a quaternion about y turns by twice this: each joint swings 0.54 rad (about 31 degrees) from open to curled
      const turn = (i === 2 ? 0.1 : 0.12) * (0.29 + j * 0.045) + 0.27 * curl;
      p.q.set([0, Math.sin(turn), 0, Math.cos(turn)], joint * 4);
    }
  for (const [name, joint] of Object.entries(b.bone)) {
    if (!/^thumb\S*\.R$/.test(name)) continue;
    const turn = 0.12 * curl; // the thumb a little too: about 14 degrees a joint
    p.q.set([0, Math.sin(turn), 0, Math.cos(turn)], joint * 4);
  }
  const sk = fk(b, p, 0);
  const at = (name: string): V3 => (sk.wp[b.bone[name] ?? 0] as V3 | undefined) ?? [0, 0, 0];
  const eyeL = at('eye.L');
  const eyeR = at('eye.R');
  const eye: V3 = [(eyeL[0] + eyeR[0]) / 2, (eyeL[1] + eyeR[1]) / 2, (eyeL[2] + eyeR[2]) / 2];
  // the world is y up; the surface below comes out in metres, y down: so the camera is worked out in that frame
  const flip = (v: V3): V3 => [v[0], -v[1], v[2]];
  const E = flip(eye);
  const hb = at('finger3-1.R');
  const T = flip(hb);
  const d = unit(sub(T, E));
  const R = unit(cross([0, -1, 0], d));
  const D = cross(R, d);
  const metres: View = { at: [0, 0], unit: b.height, yaw: 0 };
  const project = (a: Float32Array, isPoint: boolean): void => {
    for (let i = 0; i < a.length; i += 3) {
      const v: V3 = [a[i] ?? 0, a[i + 1] ?? 0, a[i + 2] ?? 0];
      if (!isPoint) {
        a[i] = dot(v, R);
        a[i + 1] = dot(v, D);
        a[i + 2] = -dot(v, d);
      } else {
        const w = sub(v, E);
        const z = dot(w, d) || 1e-6;
        a[i] = dot(w, R) / z;
        a[i + 1] = dot(w, D) / z;
        a[i + 2] = -z;
      }
    }
  };
  // seen once at unit focal length; then fitted so the hand (not the forearm) fills the cell with a margin
  const meshes = (which: 'skin' | Bones, tris: ArrayLike<number>, mask: Uint8Array | undefined): FieldMesh => {
    const m = which === 'skin' ? b.skin : which;
    if (scratch.length < m.pos.length) scratch = new Float32Array(m.pos.length);
    const s = surfaceOf(b, which, sk, metres, scratch);
    project(s.pos, true);
    for (let i = 1; i < s.nrm.length; i += 3) s.nrm[i] = -(s.nrm[i] ?? 0); // the normals are y up, like the world; the camera is worked out y down
    project(s.nrm, false);
    const tri: number[] = [];
    for (let i = 0; i + 2 < tris.length; i += 3) {
      const [x, y, z] = [tris[i] ?? 0, tris[i + 1] ?? 0, tris[i + 2] ?? 0];
      if (mask?.[x] && mask[y] && mask[z]) tri.push(x, y, z);
    }
    const mesh = { ...s, tri: Uint16Array.from(tri) } as unknown as FieldMesh;
    // enclosure comes from the hand's own 3-D shape, worked out once (on the first pose seen: posing barely changes it)
    let occlusion = occlusions.get(layerOf(which));
    if (!occlusion) {
      // the normals point y up, the positions y down: flip the one that makes the normals point out of the shape
      const nrm = Float32Array.from(s.nrm);
      for (let i = 1; i < nrm.length; i += 3) nrm[i] = -(nrm[i] ?? 0);
      occlusion = occlusionOf(s.pos, nrm, mesh.tri);
      occlusions.set(layerOf(which), occlusion);
      thicknesses.set(layerOf(which), thicknessOf(s.pos, nrm, mesh.tri));
    }
    mesh.occlusion = occlusion;
    const thickness = thicknesses.get(layerOf(which));
    if (thickness) mesh.thickness = thickness;
    return mesh;
  };
  const skin = meshes('skin', b.triangles, skinMask);
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < skin.pos.length / 3; i++)
    if (fingerMask?.[i]) {
      x0 = Math.min(x0, skin.pos[i * 3] ?? 0);
      x1 = Math.max(x1, skin.pos[i * 3] ?? 0);
      y0 = Math.min(y0, skin.pos[i * 3 + 1] ?? 0);
      y1 = Math.max(y1, skin.pos[i * 3 + 1] ?? 0);
    }
  const k = Math.min((f.w * 0.78) / (x1 - x0), (f.h * 0.78) / (y1 - y0));
  const [cx, cy] = point(f, 0.5, 0.5);
  const fit = (m: FieldMesh): FieldMesh => {
    for (let i = 0; i < m.pos.length; i += 3) {
      m.pos[i] = cx + ((m.pos[i] ?? 0) - (x0 + x1) / 2) * k;
      m.pos[i + 1] = cy + ((m.pos[i + 1] ?? 0) - (y0 + y1) / 2) * k;
      m.pos[i + 2] = (m.pos[i + 2] ?? 0) * k;
    }
    return m;
  };
  fit(skin);
  const bone = bones ? meshes(grown(bones, b0, b), bones.tri, boneMask) : undefined;
  if (bone) {
    for (let i = 0; i < bone.pos.length; i += 3) {
      bone.pos[i] = cx + ((bone.pos[i] ?? 0) - (x0 + x1) / 2) * k;
      bone.pos[i + 1] = cy + ((bone.pos[i + 1] ?? 0) - (y0 + y1) / 2) * k;
      bone.pos[i + 2] = (bone.pos[i + 2] ?? 0) * k;
    }
  }
  return {
    drops: [...sampleMesh(shown(skin) as never)].filter((o) => o.x > 0 && o.x < f.w && o.y > 0 && o.y < f.h),
    skin,
    bones: bone,
  };
}

/** the bones at the body's age: each bone keeps its place about its joint, scaled with the hand (the joint to the knuckle) */
const grown = (m: Bones, b0: Body, b: Body): Bones => {
  if (b === b0) return m;
  const reach = (x: Body): number => {
    const [w, k] = [x.bone['wrist.R'] as number, x.bone['finger3-1.R'] as number];
    return Math.hypot(...([0, 1, 2].map((c) => (x.rest[k * 3 + c] ?? 0) - (x.rest[w * 3 + c] ?? 0)) as V3));
  };
  const k = reach(b) / (reach(b0) || 1);
  const pos = new Float32Array(m.pos.length);
  for (let i = 0; i < m.size.length; i++) {
    const j = dominantOf(m, i);
    for (let c = 0; c < 3; c++) {
      const at = b.rest[j * 3 + c] ?? 0;
      pos[i * 3 + c] = at + ((m.pos[i * 3 + c] ?? 0) - (b0.rest[j * 3 + c] ?? 0)) * k;
    }
  }
  return { ...m, pos };
};

/** the mesh's own triangles only: the vertices nothing uses are put where the first used one is, so the ink sampled is the hand's */
const shown = (m: FieldMesh): FieldMesh => {
  const pos = new Float32Array(m.pos.length);
  const i0 = (m.tri[0] ?? 0) * 3;
  for (let i = 0; i < pos.length; i += 3) pos.set([m.pos[i0] ?? 0, m.pos[i0 + 1] ?? 0, m.pos[i0 + 2] ?? 0], i);
  for (const v of m.tri) pos.set(m.pos.subarray(v * 3, v * 3 + 3), v * 3);
  return { ...m, pos };
};

/** a mesh's key for what is worked out once about its shape: the bones are rebuilt for each age, but are one thing */
const layerOf = (which: 'skin' | Bones): string => (which === 'skin' ? 'skin' : 'bones');
const occlusions = new Map<string, Float32Array>();
const thicknesses = new Map<string, Float32Array>();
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
    made = surface(body, f);
    // the mass of the ink is measured once for each age band (the body at that age, at rest)
    const band = `${k}|${bandOf(f)}`;
    if (!atRest.has(band)) {
      const b = bandOf(f);
      atRest.set(band, surface(body, f, 0.4, b < 0 ? NaN : YOUNGEST + ((OLDEST - YOUNGEST) * b) / BANDS).drops);
    }
    made.drops = atRest.get(band) ?? made.drops;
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

export const make = (
  id: string,
  material: (f: Frame) => Material,
  parts = false,
  options?: Parameters<typeof demo>[2],
): Scene | undefined => {
  const s = demo(
    id,
    (sc) =>
      sc.add({
        material,
        mesh: (f) => {
          const h = hand(f);
          const u = parts && looks.divided ? parting(f, branchInk(f)).apart : 0;
          return h && released(u) < 1 ? { ...h.skin, release: released(u) } : null;
        },
        drops: (f) => {
          const h = hand(f);
          const u = parts && looks.divided ? parting(f, branchInk(f)).apart : 0;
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
    options,
  );
  if (s) hands.push(s);
  return s;
};
const hands: { draw: () => void }[] = [];
make('h-live', (f) => matterOf(f, 0, { colour: hex('#d9b49a'), tint: hex('#ffb27a') }), true);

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
  const s = demo(id, setup);
  if (s) hands.push(s);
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
const handOf = (
  b: Body,
  joint: (i: number) => number,
  only = /^(lowerarm|wrist|hand|metacarpal|finger|thumb)\S*\.R$/,
): Uint8Array => {
  const n = b.skin.size.length;
  const mask = new Uint8Array(n);
  for (let i = 0; i < n; i++) mask[i] = only.test(b.h.bones[joint(i)] ?? '') ? 1 : 0;
  return mask;
};
const dominantOf = (m: { skinI: Uint8Array; skinW: Uint8Array }, i: number): number => {
  let best = 0;
  for (let c = 1; c < 4; c++) if ((m.skinW[i * 4 + c] ?? 0) > (m.skinW[i * 4 + best] ?? 0)) best = c;
  return m.skinI[i * 4 + best] ?? 0;
};
const dominant = (m: { skinI: Uint8Array; skinW: Uint8Array }) => (i: number) => dominantOf(m, i);

fetch('body.bin')
  .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`body.bin: ${r.status}`))))
  .then(async (buf) => {
    const b = readBody(buf);
    skinMask = handOf(b, dominant(b.skin));
    fingerMask = handOf(b, dominant(b.skin), /^(hand|metacarpal|finger|thumb)\S*\.R$/);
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
  .catch((e: unknown) => {
    const why = `the hand's bones or skin failed to load (${e}); the hand stays as it was drawn`;
    errors.push(why);
  });
