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
  turnTo,
  undo,
  unit,
  type V,
} from '../../src/arising/turns.ts';
import { kneeing } from './knees.ts';
import { fingerPointsOf, fingersOf, middle, type Point, type Points, pointsOf, SIDES, type Side } from './points.ts';
import { apart, ranging } from './ranges.ts';

export { apart };

const RADIANS = Math.PI / 180;
const NONE: Q = [0, 0, 0, 1];
const X: V = [1, 0, 0];
/** a limb straighter than the first of these (as the sine of its bend) does not say which way its hinge goes; one more bent
 * than the second does */
const SAYS = [0.12, 0.35] as const;
/** How an upper arm is rolled about its own length, degrees, from how it is on an arm straight out to the side: for one that is level, and
 * how much less for one straight up than for that. It is the middle of what people do, measured over the library and its takes; they go
 * so far to either side of it, and what is further than that by the second number nobody does. */
const [ROLLED, UPWARD] = [-33, -54];
const [EITHER, NOBODY] = [90, 20];
/** an arm less bent than the first of these (as the sine) may only look bent, as a camera sees depth poorly; one more bent than the second
 * is */
const SLIGHT = [0.75, 0.97] as const;
/** how high an arm goes, as the sine of its angle over level, before and until the shoulder itself has risen with it, and by how much, radians */
const RISES = [-0.3, 0.95] as const;
const SHRUG = 0.42;
/** the farthest a hand is rolled from its elbow's hinge, radians: the forearm's and the upper arm's together */
const FARTHEST = 4.2;
/** the most a limb rolls about its own length from one frame to the next, radians: 900 degrees a second */
const ROLLS = 0.52;
/** and the most a hand or foot turns on its limb while it is caught up with after it was not seen, radians */
const CATCHES = 0.35;
/** how much of the middle joint's bend a finger's last one has, where it is not seen */
const LAST = 0.65;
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

/** Which way each limb's hinge goes, remembered from frame to frame as its trunk stands. */
function hinging() {
  const hinges = new Map<string, { way: V; hinge: V }>();
  /** The way a limb's hinge goes: as its bend shows, or for a straight one as it was, carried along by the limb.
   * @param more what else shows it, for a limb too straight to, and how surely, 0 to 1; and by the way the limb goes, in its carrier, the
   * middle of how its hinge can be: a slight bend that would need the limb rolled as nobody's is, is not believed
   * @returns the hinge, and how little the bend is believed, 0 to 1 */
  return (
    limb: string,
    carrier: Q,
    first: V,
    second: V,
    start: [V, V],
    { hint, sure = 0, usual }: { hint?: V | undefined; sure?: number; usual?: (way: V) => V } = {},
  ): { hinge: V; doubt: number } => {
    const back = undo(carrier);
    const way = turned(back, first);
    const last = hinges.get(limb) ?? { way: start[0], hinge: start[1] };
    const square = (v: V): V => unit(plus(v, way, -dot(v, way)));
    const was = square(turned(turnTo(last.way, way), last.hinge));
    const seen = cross(first, second);
    const about = (a: V, b: V): number => Math.atan2(dot(cross(a, b), way), dot(a, b));
    const mid = usual && square(usual(way));
    const slight = 1 - ease(SLIGHT[0], SLIGHT[1], long(seen));
    const most = EITHER * RADIANS;
    const past = mid && long(seen) > 1e-6 ? Math.abs(about(mid, square(turned(back, seen)))) - most : 0;
    const doubt = slight * ease(0, NOBODY * RADIANS, past);
    const says = ease(SAYS[0], SAYS[1], long(seen)) * (1 - doubt);
    let to = hint && sure > 0 ? unit(mix(was, square(turned(back, hint)), sure)) : was;
    if (says > 0) to = unit(mix(to, square(turned(back, seen)), says));
    if (mid) {
      const rolled = about(mid, to);
      const over = rolled - Math.max(-most, Math.min(most, rolled));
      to = turned(turnAbout(way, -over * slight), to);
    }
    // (turned about the limb, never through it, and no faster than a limb rolls)
    const angle = about(was, to);
    const hinge = square(turned(turnAbout(way, Math.max(-ROLLS, Math.min(ROLLS, angle))), was));
    hinges.set(limb, { way, hinge });
    return { hinge: turned(carrier, hinge), doubt };
  };
}
/** by the way an upper arm goes from its chest, the middle of how people's elbows have their hinge there */
function elbowHinge(side: Side, restUpper: V, restHinge: V): (way: V) => V {
  const out: V = [side === 'L' ? 1 : -1, 0, 0];
  const level = turned(turnTo(restUpper, out), restHinge);
  return (way) => {
    const rolled = out[0] * (ROLLED + UPWARD * way[1]) * RADIANS;
    return turned(turnAbout(way, rolled), turned(turnTo(out, way), level));
  };
}
/** the way a forearm goes, as far as an elbow could do it about its hinge: not back past straight, nor aside */
function bentBy(upper: V, fore: V, hinge: V): V {
  const by = Math.atan2(dot(cross(upper, fore), hinge), dot(upper, fore));
  return turned(turnAbout(hinge, Math.max(0, by)), upper);
}
/** Hands and feet as they are on their limbs: one that is not seen stays as it was, and one that comes back is caught up with. */
function ending() {
  const last = new Map<string, Q>();
  const behind = new Set<string>();
  return (name: string, limb: Q, seen: Q | null): Q | null => {
    const was = last.get(name);
    let own = seen ? qmul(undo(limb), seen) : was;
    if (!own) return null;
    if (!seen) behind.add(name);
    else if (was && behind.has(name)) {
      const near = Math.abs(was[0] * own[0] + was[1] * own[1] + was[2] * own[2] + was[3] * own[3]);
      const far = 2 * Math.acos(Math.min(1, near));
      if (far > CATCHES) own = slerp(was, own, CATCHES / far);
      else behind.delete(name);
    }
    last.set(name, own);
    return qmul(limb, own);
  };
}
/** The rig as it is at rest: its bones by name, and where its points are. */
function resting(body: Body) {
  const { bones } = body.h;
  const bone = (name: string): number => {
    const i = bones.indexOf(name);
    if (i < 0) throw new Error(`The body has no bone "${name}", which retargeting turns.`);
    return i;
  };
  const still = new Float32Array(bones.length * 4);
  for (let i = 0; i < bones.length; i++) still[4 * i + 3] = 1;
  const atRest = fk(body, { p: [0, 0, 0], q: still });
  const rest = { ...pointsOf(body, atRest), ...fingerPointsOf(body, atRest) } as Required<Points>;
  return { bone, rest };
}
/** the turn that takes a hand to another, each by its first and last knuckles and its wrist */
function palmTo([index, little, wrist]: [V, V, V], [toIndex, toLittle, toWrist]: [V, V, V]): Q {
  return frameTo(
    ...([unit(less(mix(index, little, 0.5), wrist)), less(index, little)] as const),
    ...([unit(less(mix(toIndex, toLittle, 0.5), toWrist)), less(toIndex, toLittle)] as const),
  );
}
/** each finger's bones the way its joints go, carried by the bone before; those that are not seen are as the hand has them */
function* fingers(points: Points, rest: Required<Points>, side: Side, hand: Q): Generator<[string, Q]> {
  for (const [finger, joints] of fingersOf(side).entries()) {
    let turn = hand;
    let before = hand;
    for (let k = 0; k < 3; k++) {
      const [from, to] = [joints[k] as Point, joints[k + 1] as Point];
      const [a, b] = [points[from], points[to]];
      if (a && !b && k === 2 && finger > 0) {
        // (nobody bends the middle joint of a finger and keeps the last one straight)
        yield [`finger${finger + 1}-3.${side}`, qmul(turn, slerp(NONE, qmul(undo(before), turn), LAST))];
      }
      if (!a || !b) break;
      before = turn;
      turn = qmul(turnTo(turned(turn, unit(less(rest[to], rest[from]))), unit(less(b, a))), turn);
      yield [`finger${finger + 1}-${k + 1}.${side}`, turn];
    }
  }
}
/** A retargeter for one performer in one take: what is not seen stays as it was in the frame before, so frames are given in order. */
export function retargeter(body: Body) {
  const { bones, parents } = body.h;
  const { bone, rest } = resting(body);
  const [restHips, restChest] = [middle(rest, 'hip') as V, middle(rest, 'shoulder') as V];
  const hingeOf = hinging();
  const rolls = new Map<Side, number>();
  const endOf = ending();
  const range = ranging(body, true);
  const knees = kneeing(body);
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
    /** a hand or a foot on its limb, which goes by `turn` */
    const end = (name: string, turn: Q, seen: Q | null) => {
      const now = endOf(name, turn, seen);
      if (now) give(name, now);
    };
    const missing = (what: string, ...names: string[]) => {
      unseen.push(what);
      for (const name of names) {
        const last = before?.get(bone(name));
        if (last) give(name, last);
      }
    };

    /** a limb seen only as far as its middle: what is past that stays as it was on it */
    const half = (limb: string, joint: 'elbow' | 'knee', upper: string, way: V, past: readonly string[]) => {
      unseen.push(`${limb} past the ${joint}`);
      const side = limb.slice(-1) as Side;
      const root = joint === 'elbow' ? 'shoulder' : 'hip';
      const carrier = joint === 'elbow' ? high : low;
      const start = before?.get(bone(upper)) ?? carrier;
      const was = turned(start, unit(less(rest[`${joint}.${side}`], rest[`${root}.${side}`])));
      const turn = turnTo(was, way);
      give(upper, qmul(turn, start));
      for (const name of past) {
        const last = before?.get(bone(name));
        give(name, qmul(turn, last ?? start));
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
      if (!shoulder || !elbow) {
        missing(`arm.${side}`, ...names);
        return;
      }
      if (!wrist) {
        half(`arm.${side}`, 'elbow', `upperarm01.${side}`, unit(less(elbow, shoulder)), names.slice(2));
        return;
      }
      const [upper, seenFore] = [unit(less(elbow, shoulder)), unit(less(wrist, elbow))];
      const [restUpper, restFore] = [
        unit(less(rest[`elbow.${side}`], rest[`shoulder.${side}`])),
        unit(less(rest[`wrist.${side}`], rest[`elbow.${side}`])),
      ];
      // (the shoulder rises with an arm that is raised: a joint that only turned would fold the skin over it)
      const lift = SHRUG * ease(RISES[0], RISES[1], dot(upper, turned(high, [0, 1, 0])));
      give(`clavicle.${side}`, qmul(high, turnAbout([0, 0, 1], side === 'L' ? lift : -lift)));
      const usual = unit(cross(restUpper, restFore));
      const { hinge, doubt } = hingeOf(`arm.${side}`, high, upper, seenFore, [restUpper, usual], {
        usual: elbowHinge(side, restUpper, usual),
      });
      const fore = doubt > 0 ? unit(mix(seenFore, bentBy(upper, seenFore, hinge), doubt)) : seenFore;
      give(`upperarm01.${side}`, frameTo(restUpper, usual, upper, hinge));
      const turn = frameTo(restFore, usual, fore, hinge);
      give(`lowerarm01.${side}`, turn);
      give(`lowerarm02.${side}`, turn);
      const [index, little] = [points[`knuckle.index.${side}`], points[`knuckle.little.${side}`]];
      if (!index || !little) {
        unseen.push(`hand.${side}`);
        end(`lowerarm02.${side}`, turn, null);
        end(`wrist.${side}`, turn, null);
        return;
      }
      const palm = palmTo(
        [rest[`knuckle.index.${side}`], rest[`knuckle.little.${side}`], rest[`wrist.${side}`]],
        [index, little, wrist],
      );
      end(`wrist.${side}`, turn, palm);
      // (the hand is rolled by the forearm's two bones, one over the other: the half of it by the wrist goes half way)
      const [x, y, z, w] = qmul(undo(turn), palm);
      const measured = 2 * Math.atan2(dot([x, y, z], restFore), w);
      // (the same roll is a whole turn more or less: the one nearest to the frame before, unless no forearm goes so far)
      const near = measured + 2 * Math.PI * Math.round(((rolls.get(side) ?? 0) - measured) / (2 * Math.PI));
      const had = rolls.get(side);
      const to = Math.abs(near) > FARTHEST ? measured : near;
      const roll = had === undefined ? to : had + Math.max(-ROLLS, Math.min(ROLLS, to - had));
      rolls.set(side, roll);
      end(`lowerarm02.${side}`, turn, qmul(turnAbout(fore, roll / 2), turn));
      for (const [name, bent] of fingers(points, rest, side, of(bone(`wrist.${side}`)))) give(name, bent);
    }
    function leg(side: Side): void {
      const [hip, knee, ankle] = [points[`hip.${side}`], points[`knee.${side}`], points[`ankle.${side}`]];
      if (!hip || !knee) {
        missing(`leg.${side}`, `upperleg01.${side}`, `lowerleg01.${side}`, `foot.${side}`);
        return;
      }
      if (!ankle) {
        half(`leg.${side}`, 'knee', `upperleg01.${side}`, unit(less(knee, hip)), [
          `lowerleg01.${side}`,
          `foot.${side}`,
        ]);
        return;
      }
      const [thigh, shin] = [unit(less(knee, hip)), unit(less(ankle, knee))];
      const restThigh = unit(less(rest[`knee.${side}`], rest[`hip.${side}`]));
      const restShin = unit(less(rest[`ankle.${side}`], rest[`knee.${side}`]));
      // (a knee points where its foot does, unless the foot is stretched along the shin)
      const toe = points[`toe.${side}`];
      const across = toe ? cross(unit(less(toe, ankle)), shin) : undefined;
      const sure = across ? ease(0.3, 0.7, long(across)) : 0;
      const { hinge } = hingeOf(`leg.${side}`, low, thigh, shin, [restThigh, X], { hint: across, sure });
      give(`upperleg01.${side}`, frameTo(restThigh, X, thigh, hinge));
      const turn = frameTo(restShin, X, shin, hinge);
      give(`lowerleg01.${side}`, turn);
      if (!toe) {
        unseen.push(`foot.${side}`);
        end(`foot.${side}`, turn, null);
        return;
      }
      const restFoot = unit(less(rest[`toe.${side}`], rest[`ankle.${side}`]));
      end(`foot.${side}`, turn, qmul(turnTo(turned(turn, restFoot), unit(less(toe, ankle))), turn));
    }

    const q = new Float32Array(bones.length * 4);
    for (let i = 0; i < bones.length; i++) {
      const parent = parents[i] as number;
      q.set(parent < 0 ? of(i) : qmul(undo(of(parent)), of(i)), 4 * i);
    }
    before = whole;
    knees({ p: [0, 0, 0], q });
    range({ p: [0, 0, 0], q });
    // (the middle of the hips goes where it was seen: how big the performer was, and the ground, are for what comes after)
    const placed = fk(body, { p: [0, 0, 0], q });
    const at = hips ? less(hips, middle(pointsOf(body, placed), 'hip') as V) : ([0, body.rest[1] ?? 0, 0] as V);
    return { pose: { p: at, q }, sk: fk(body, { p: at, q }), unseen };
  };
}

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
