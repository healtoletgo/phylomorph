// What a breath does to a person's joints, as the Human Form explorer has it (docs/human-form/explorer.html, breathJoints):
// the upper back opens a little, the collarbones rise, and the head follows, one after another up the body. The skin's own
// swelling, over the chest, the ribs and the belly, is laid on in the drawing (people.js, shaped). A hand that
// lies on a knee or bears them stays where it is, and the arm makes up for it; any other arm hangs from its shoulder.

import { bearerOf, type Hand, stanceOf } from './bearing.ts';
import type { Skeleton } from './body.ts';

type Q = [number, number, number, number];
type V = [number, number, number];

/** joint; how full the breath is when it begins, of 1; degrees it opens back; degrees it rises on its side */
const TURNS: [string, number, number, number][] = [
  ['spine03', 0.2, 0.85, 0],
  ['spine02', 0.3, 1.35, 0],
  ['spine01', 0.35, 1.35, 0],
  ['clavicle.L', 0.4, 0, 4.5],
  ['clavicle.R', 0.4, 0, -4.5],
  ['neck01', 0.5, -1, 0],
  ['head', 0.55, 2, 0],
];

const minus = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** a, and so much of b */
const and = (a: V, b: V, share = 1): V => [a[0] + share * b[0], a[1] + share * b[1], a[2] + share * b[2]];
const dot = (a: V, b: V): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const long = (a: V): number => Math.hypot(a[0], a[1], a[2]);
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const times = (a: Q, b: Q): Q => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
const turned = (q: Q, v: V): V => {
  const axis: V = [q[0], q[1], q[2]];
  return and(v, cross(axis, and(cross(axis, v), v, q[3])), 2);
};
/** the least turn that takes one way to another */
function from(a: V, b: V): Q {
  const c = cross(a, b);
  const w = long(a) * long(b) + dot(a, b);
  const size = Math.hypot(...c, w);
  return size > 1e-9 ? [c[0] / size, c[1] / size, c[2] / size, w / size] : [0, 0, 0, 1];
}

/** whether a pose keeps a hand where it is: on a knee, or on the ground */
const keeps = (pose: string, hand: Hand): number => {
  const stance = stanceOf(pose);
  return Number(bearerOf(stance, hand) !== null || ('rests' in stance && stance.rests?.[hand] !== undefined));
};
/** how much of a pose's hold on a hand is left, so far into the way from it: it is in the air a quarter of the way on */
const near = (amount: number): number => {
  const x = Math.min(1, 4 * amount);
  return 1 - x * x * (3 - 2 * x);
};
/** What a breath does to a body with these bones.
 * @param names each bone's name @param rest where each is at rest, by threes */
export function breathing(names: readonly string[], parents: readonly number[], rest: Float32Array) {
  const at = (name: string): number => {
    const found = names.indexOf(name);
    if (found < 0) throw new Error(`The body has no bone "${name}", which a breath moves (breathes.ts).`);
    return found;
  };
  /** a bone and all it carries */
  const carries = (bone: number): number[] => {
    const all = [bone];
    parents.forEach((parent, i) => {
      if (all.includes(parent)) all.push(i);
    });
    return all;
  };
  const turns = TURNS.map(([name, begins, back, rises]) => {
    const bone = at(name);
    return { bone, begins, back, rises, all: carries(bone) };
  });
  const arms = (['L', 'R'] as const).map((side) => {
    const [upper, lower, wrist] = ['upperarm01', 'lowerarm01', 'wrist'].map((name) => at(`${name}.${side}`)) as V;
    const hand = carries(wrist);
    const fore = carries(lower).filter((i) => !hand.includes(i));
    const above = carries(upper).filter((i) => !hand.includes(i) && !fore.includes(i));
    return { name: `hand.${side}` as const, upper, lower, wrist, hand, fore, above };
  });
  const root = parents.indexOf(-1);

  /** The bones with so much of a breath in them, `full` 0 to 1, so far, `amount`, from one pose to another. */
  return (bones: Skeleton, full: number, leaves: string, goes: string, amount: number): Skeleton => {
    // (lying or on their hands, the back stays where the ground has it)
    const upright = Math.min(1, Math.max(0, (turned(bones.wq[root] as Q, [0, 1, 0])[1] - 0.25) / 0.5));
    if (!(full * upright > 0)) return bones;
    const wq = bones.wq.slice() as Q[];
    const wp = bones.wp.slice() as V[];
    const turn = (all: readonly number[], by: Q, about: V, to: V) => {
      for (const i of all) {
        wp[i] = and(to, turned(by, minus(wp[i] as V, about)));
        wq[i] = times(by, wq[i] as Q);
      }
    };
    for (const { bone, begins, back, rises, all } of turns) {
      const x = Math.max(0, (full - begins) / (1 - begins));
      const half = (x * x * (3 - 2 * x) * upright * Math.PI) / 360;
      const [open, rise] = [Math.sin(-back * half), Math.sin(rises * half)];
      const axis = turned(wq[parents[bone] as number] as Q, [open, 0, rise]);
      const pivot = wp[bone] as V;
      turn(all, [...axis, Math.sqrt(1 - dot(axis, axis))], pivot, pivot);
    }
    for (const { name, upper, lower, wrist, hand, fore, above } of arms) {
      // an arm hangs as it did from where its shoulder is now
      const shoulder = wp[upper] as V;
      const moved = minus(shoulder, bones.wp[upper] as V);
      for (const i of [...above, ...fore, ...hand]) {
        wq[i] = bones.wq[i] as Q;
        wp[i] = and(bones.wp[i] as V, moved);
      }
      const [was, will] = [keeps(leaves, name), keeps(goes, name)];
      const kept = was && will ? 1 : was * near(amount) + will * near(1 - amount);
      if (!kept) continue;
      const [elbow, end] = [wp[lower], wp[wrist]] as [V, V];
      const [a, b] = [long(minus(elbow, shoulder)), long(minus(end, elbow))];
      const reach = minus(and(end, moved, -kept), shoulder);
      const far = Math.min(long(reach), a + b);
      const way = and([0, 0, 0], reach, 1 / long(reach));
      // the elbow keeps to its side of the line from shoulder to hand
      const along = (a * a - b * b + far * far) / (2 * far);
      const off = minus(elbow, shoulder);
      // (one nearly straight has none to speak of: it goes the way an elbow folds)
      const folds = and(off, turned(wq[upper] as Q, [0, 0, -1]), 0.03);
      const side = and(folds, way, -dot(folds, way));
      const out = Math.sqrt(Math.max(0, a * a - along * along)) / Math.max(long(side), 1e-6);
      const bend = and(and(shoulder, way, along), side, out);
      const holds = and(shoulder, way, far);
      turn(above, from(off, minus(bend, shoulder)), shoulder, shoulder);
      turn(fore, from(minus(end, elbow), minus(holds, bend)), elbow, bend);
      for (const i of hand) wp[i] = and(wp[i] as V, minus(holds, end));
    }
    // what carries the skin: the turn, and where it leaves the bone's place at rest (body.ts, fk)
    const dq = new Float32Array(8 * wq.length);
    wq.forEach((q, i) => {
      const place: V = [rest[3 * i] as number, rest[3 * i + 1] as number, rest[3 * i + 2] as number];
      const [x, y, z] = minus(wp[i] as V, turned(q, place));
      dq.set([...q, ...times([x / 2, y / 2, z / 2, 0], q)], 8 * i);
    });
    return { wp, wq, dq };
  };
}
