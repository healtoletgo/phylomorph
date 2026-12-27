// Points of anybody's body, made turns of our own rig's bones. The way each limb goes is kept, not where its end was, so
// that a tall performer and a short one give the same pose (meta/design/movement-library.md). It runs over files in Node
// and on the webcam in the page.
import { type Body, fk, type Pose, type Skeleton } from '../../src/arising/body.ts';
import {
  cross,
  dot,
  ease,
  frameTo,
  less,
  long,
  mix,
  plus,
  type Q,
  qmul,
  slerp,
  turned,
  undo,
  unit,
  type V,
} from '../../src/arising/turns.ts';
import { middle, type Points, pointsOf, SIDES, type Side } from './points.ts';

const NONE: Q = [0, 0, 0, 1];
const X: V = [1, 0, 0];
/** a limb straighter than the first of these (as the sine of its bend) does not say which way its hinge goes; one more bent
 * than the second does */
const SAYS = [0.12, 0.35] as const;
/** how high an arm goes, as the sine of its angle over level, before and until the shoulder itself has risen with it, and by how much, radians */
const RISES = [-0.3, 0.95] as const;
const SHRUG = 0.42;
/** the farthest a hand is rolled from its elbow's hinge, radians: the forearm's and the upper arm's together */
const FARTHEST = 4.2;
const SPINE = ['spine05', 'spine04', 'spine03', 'spine02', 'spine01'];
const NECK = ['neck01', 'neck02', 'neck03'];

export interface Retargeted {
  pose: Pose;
  sk: Skeleton;
  /** what the source did not show, and so was kept as it was before */
  unseen: string[];
}
const turnAbout = (axis: V, angle: number): Q => {
  const s = Math.sin(angle / 2);
  return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(angle / 2)];
};

/** A retargeter for one performer in one take: what is not seen stays as it was in the frame before, so frames are given in order. */
export function retargeter(body: Body) {
  const { bones, parents } = body.h;
  const bone = (name: string): number => {
    const i = bones.indexOf(name);
    if (i < 0) throw new Error(`The body has no bone "${name}", which retargeting turns.`);
    return i;
  };
  const still = new Float32Array(bones.length * 4);
  for (let i = 0; i < bones.length; i++) still[4 * i + 3] = 1;
  const atRest = fk(body, { p: [0, 0, 0], q: still });
  const rest = pointsOf(body, atRest) as Required<Points>;
  const [restHips, restChest] = [middle(rest, 'hip') as V, middle(rest, 'shoulder') as V];
  /** which way each limb's hinge goes, as its trunk stands, when last it was seen */
  const hinges = new Map<string, V>();
  const rolls = new Map<Side, number>();
  let before: Map<number, Q> | null = null;

  return function retarget(points: Points): Retargeted {
    const unseen: string[] = [];
    const whole = new Map<number, Q>();
    /** each bone's turn from rest, in the world: its own if it was given one, else what carries it */
    const of = (i: number): Q => {
      const own = whole.get(i);
      if (own) return own;
      const parent = parents[i] as number;
      return parent < 0 ? NONE : of(parent);
    };
    const give = (name: string, turn: Q) => whole.set(bone(name), turn);
    const missing = (what: string, ...names: string[]) => {
      unseen.push(what);
      for (const name of names) {
        const last = before?.get(bone(name));
        if (last) give(name, last);
      }
    };

    // the trunk: the hips by the line between them, the chest by the line between the shoulders, the spine between
    const [hips, chest] = [middle(points, 'hip'), middle(points, 'shoulder')];
    if (hips && chest && points['hip.L'] && points['hip.R'] && points['shoulder.L'] && points['shoulder.R']) {
      const up = unit(less(chest, hips));
      const restUp = unit(less(restChest, restHips));
      const low = frameTo(restUp, X, up, less(points['hip.L'], points['hip.R']));
      const high = frameTo(restUp, X, up, less(points['shoulder.L'], points['shoulder.R']));
      give('root', low);
      SPINE.forEach((name, i) => {
        give(name, slerp(low, high, (i + 1) / SPINE.length));
      });
    } else missing('trunk', 'root', ...SPINE);
    const [low, high] = [of(bone('root')), of(bone('spine01'))];

    // the head
    const [nose, ears, neck] = [points.nose, middle(points, 'ear'), points.neck ?? chest];
    let head: Q | null = null;
    if (nose && ears && points['ear.L'] && points['ear.R']) {
      // (a nose is a little under the ears when the head is level)
      head = frameTo(X, unit([0, -0.12, 1]), unit(less(points['ear.L'], points['ear.R'])), less(nose, ears));
    } else if (points.head && neck && points.neck) {
      const was = unit(less(rest.head, rest.neck));
      head = frameTo(was, X, unit(less(points.head, points.neck)), turned(high, X));
    }
    if (head) {
      const to = head;
      NECK.forEach((name, i) => {
        give(name, slerp(high, to, (i + 1) / (NECK.length + 1)));
      });
      give('head', to);
    } else missing('head', ...NECK, 'head');

    const hingeOf = (limb: string, carrier: Q, first: V, second: V, usual: V): V => {
      const seen = cross(first, second);
      const says = ease(SAYS[0], SAYS[1], long(seen));
      const was = turned(carrier, hinges.get(limb) ?? usual);
      const now = unit(mix(was, long(seen) > 1e-6 ? unit(seen) : was, says));
      hinges.set(limb, turned(undo(carrier), now));
      return now;
    };
    for (const side of SIDES) {
      arm(side);
      leg(side);
    }
    function arm(side: Side): void {
      const [shoulder, elbow, wrist] = [points[`shoulder.${side}`], points[`elbow.${side}`], points[`wrist.${side}`]];
      const names = [
        `clavicle.${side}`,
        `upperarm01.${side}`,
        `lowerarm01.${side}`,
        `lowerarm02.${side}`,
        `wrist.${side}`,
      ];
      if (!shoulder || !elbow || !wrist) {
        missing(`arm.${side}`, ...names);
        return;
      }
      const [upper, fore] = [unit(less(elbow, shoulder)), unit(less(wrist, elbow))];
      const [restUpper, restFore] = [
        unit(less(rest[`elbow.${side}`], rest[`shoulder.${side}`])),
        unit(less(rest[`wrist.${side}`], rest[`elbow.${side}`])),
      ];
      // (the shoulder rises with an arm that is raised: a joint that only turned would fold the skin over it)
      const lift = SHRUG * ease(RISES[0], RISES[1], dot(upper, turned(high, [0, 1, 0])));
      give(`clavicle.${side}`, qmul(high, turnAbout([0, 0, 1], side === 'L' ? lift : -lift)));
      const usual = unit(cross(restUpper, restFore));
      const hinge = hingeOf(`arm.${side}`, high, upper, fore, usual);
      give(`upperarm01.${side}`, frameTo(restUpper, usual, upper, hinge));
      const turn = frameTo(restFore, usual, fore, hinge);
      give(`lowerarm01.${side}`, turn);
      give(`lowerarm02.${side}`, turn);
      const [index, little] = [points[`knuckle.index.${side}`], points[`knuckle.little.${side}`]];
      if (!index || !little) {
        unseen.push(`hand.${side}`);
        return;
      }
      const [restIndex, restLittle, restWrist] = [
        rest[`knuckle.index.${side}`],
        rest[`knuckle.little.${side}`],
        rest[`wrist.${side}`],
      ];
      const palm = frameTo(
        unit(less(mix(restIndex, restLittle, 0.5), restWrist)),
        less(restIndex, restLittle),
        unit(less(mix(index, little, 0.5), wrist)),
        less(index, little),
      );
      give(`wrist.${side}`, palm);
      // (the hand is rolled by the forearm's two bones, one over the other: the half of it by the wrist goes half way)
      const [x, y, z, w] = qmul(undo(turn), palm);
      const measured = 2 * Math.atan2(dot([x, y, z], restFore), w);
      // (the same roll is a whole turn more or less: the one nearest to the frame before, unless no forearm goes so far)
      const near = measured + 2 * Math.PI * Math.round(((rolls.get(side) ?? 0) - measured) / (2 * Math.PI));
      const roll = Math.abs(near) > FARTHEST ? measured : near;
      rolls.set(side, roll);
      give(`lowerarm02.${side}`, qmul(turnAbout(fore, roll / 2), turn));
    }
    function leg(side: Side): void {
      const [hip, knee, ankle] = [points[`hip.${side}`], points[`knee.${side}`], points[`ankle.${side}`]];
      if (!hip || !knee || !ankle) {
        missing(`leg.${side}`, `upperleg01.${side}`, `lowerleg01.${side}`, `foot.${side}`);
        return;
      }
      const [thigh, shin] = [unit(less(knee, hip)), unit(less(ankle, knee))];
      const restThigh = unit(less(rest[`knee.${side}`], rest[`hip.${side}`]));
      const restShin = unit(less(rest[`ankle.${side}`], rest[`knee.${side}`]));
      const hinge = hingeOf(`leg.${side}`, low, thigh, shin, X);
      give(`upperleg01.${side}`, frameTo(restThigh, X, thigh, hinge));
      const turn = frameTo(restShin, X, shin, hinge);
      give(`lowerleg01.${side}`, turn);
      const toe = points[`toe.${side}`];
      if (!toe) {
        unseen.push(`foot.${side}`);
        return;
      }
      const restFoot = unit(less(rest[`toe.${side}`], rest[`ankle.${side}`]));
      give(`foot.${side}`, frameTo(restFoot, X, unit(less(toe, ankle)), turned(turn, X)));
    }

    const q = new Float32Array(bones.length * 4);
    for (let i = 0; i < bones.length; i++) {
      const parent = parents[i] as number;
      q.set(parent < 0 ? of(i) : qmul(undo(of(parent)), of(i)), 4 * i);
    }
    before = whole;
    // (the middle of the hips goes where it was seen: how big the performer was, and the ground, are for what comes after)
    const placed = fk(body, { p: [0, 0, 0], q });
    const at = hips ? less(hips, middle(pointsOf(body, placed), 'hip') as V) : ([0, body.rest[1] ?? 0, 0] as V);
    const pose: Pose = { p: plus(at, [0, 0, 0]), q };
    return { pose, sk: fk(body, pose), unseen };
  };
}

/** the angle between two ways, degrees */
export const apart = (a: V, b: V): number =>
  (Math.acos(Math.min(1, Math.max(-1, dot(unit(a), unit(b))))) * 180) / Math.PI;
/** how far each limb of `is` goes another way than in `was`, degrees; only what both have */
export function errors(was: Points, is: Points): Map<string, number> {
  const out = new Map<string, number>();
  for (const side of SIDES)
    for (const [name, a, b] of [
      ['upper arm', 'shoulder', 'elbow'],
      ['forearm', 'elbow', 'wrist'],
      ['hand', 'wrist', 'knuckle.index'],
      ['thigh', 'hip', 'knee'],
      ['shin', 'knee', 'ankle'],
      ['foot', 'ankle', 'toe'],
    ] as const) {
      const [a0, b0, a1, b1] = [was[`${a}.${side}`], was[`${b}.${side}`], is[`${a}.${side}`], is[`${b}.${side}`]];
      if (a0 && b0 && a1 && b1) out.set(`${name}.${side}`, apart(less(b0, a0), less(b1, a1)));
    }
  return out;
}
