// How far the joints of a hand, a forearm, a foot and a neck go, and a pose kept to it. The ranges and the way they are measured are the
// explorer's (docs/human-form/explorer.html, ROM and computeAnatomy): from the arms hanging with the palms to the thighs, by the norms of
// the American Academy of Orthopaedic Surgeons, here as far as a very flexible person goes, since yoga and martial arts are in the
// library. A hand rolls by the forearm's two bones, one over the other: a wrist itself hardly turns about its length.
import type { Body, Pose } from '../../src/arising/body.ts';
import {
  cross,
  dot,
  less,
  long,
  plus,
  type Q,
  qmul,
  times,
  turned,
  undo,
  unit,
  type V,
} from '../../src/arising/turns.ts';
import { SIDES, type Side } from './points.ts';

const RADIANS = Math.PI / 180;
/** bent, straightened past its rest, to the first side, to the other, turned out, turned in: degrees */
type Range = readonly [number, number, number, number, number, number];
export const RANGES = {
  // (as far back as with the body's weight on the hand)
  wrist: [96, 112, 22, 33, 2, 2],
  knuckle: [99, 58, 22, 22, 5, 5],
  pip: [110, 4, 2, 2, 2, 2],
  dip: [99, 13, 2, 2, 2, 2],
  cmc: [55, 26, 77, 6, 22, 22],
  thumbKnuckle: [55, 13, 20, 20, 6, 6],
  thumbTip: [88, 26, 2, 2, 2, 2],
  // (a straight leg's own roll is seen poorly, and what is missed of it is in the foot: so further aside than an ankle goes)
  ankle: [40, 75, 35, 35, 18, 42],
  // (each of the four that a head is turned by, which share it evenly)
  neck: [16, 20, 13, 13, 21, 21],
} satisfies Record<string, Range>;
type Kind = keyof typeof RANGES;
/** each of the forearm's two halves turns so far each way, degrees */
const FOREARM = 45;
/** a joint that goes aside no further than this is a hinge, degrees */
const HINGE = 3;
/** a joint is slowed from this share of its range on, and never passes it */
const SOFT = 0.85;

const soft = (x: number): number => (x <= SOFT ? x : SOFT + (1 - SOFT) * Math.tanh((x - SOFT) / (1 - SOFT)));
const spun = (axis: V, angle: number): Q => {
  const s = Math.sin(angle / 2);
  return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(angle / 2)];
};
/** `x` kept between -`low` and `high`, degrees, in radians */
const within = (x: number, high: number, low: number): number => {
  const most = Math.max(1e-4, (x >= 0 ? high : low) * RADIANS);
  return Math.sign(x) * most * soft(Math.abs(x) / most);
};
const square = (v: V, way: V): V => plus(v, way, -dot(v, way));
/** the turn that takes a pair of ways, the second squared to the first, to another pair */
function pairTo(a: V, aside: V, b: V, bside: V): Q {
  const frame = (x: V, y: V): [V, V, V] => {
    const [u, v] = [unit(x), unit(square(y, unit(x)))];
    return [u, v, cross(u, v)];
  };
  const [p, q] = [frame(a, aside), frame(b, bside)];
  const m = (r: number, c: number): number =>
    [0, 1, 2].reduce((sum, k) => sum + (q[k]?.[r] as number) * (p[k]?.[c] as number), 0);
  // (the largest part first, so that none is divided by nearly nothing)
  const [xx, yy, zz] = [m(0, 0), m(1, 1), m(2, 2)];
  const parts = [xx - yy - zz, yy - xx - zz, zz - xx - yy, xx + yy + zz].map((x) => Math.sqrt(Math.max(0, 1 + x)) / 2);
  const most = parts.indexOf(Math.max(...parts));
  const by = 1 / (4 * (parts[most] as number));
  const [yx, xz, zy] = [m(1, 0), m(0, 2), m(2, 1)];
  const [xy, zx, yz] = [m(0, 1), m(2, 0), m(1, 2)];
  if (most === 3) return [(zy - yz) * by, (xz - zx) * by, (yx - xy) * by, parts[3] as number];
  if (most === 0) return [parts[0] as number, (xy + yx) * by, (xz + zx) * by, (zy - yz) * by];
  if (most === 1) return [(xy + yx) * by, parts[1] as number, (yz + zy) * by, (xz - zx) * by];
  return [(xz + zx) * by, (yz + zy) * by, parts[2] as number, (yx - xy) * by];
}
interface Joint {
  bone: number;
  kind: Kind;
  /** its own turn when the arms hang */
  hangs: Q;
  /** the axes it bends, goes aside and turns about, in its parent's frame */
  bends: V;
  aside: V;
  length: V;
  /** how bent it is already at rest, degrees: it straightens by that before it goes past straight */
  curled: number;
}
export interface Angles {
  bent: number;
  aside: number;
  turned: number;
}
export function anglesOf(joint: Joint, q: Q): Angles {
  const [x, y, z, w] = qmul(q, undo(joint.hangs));
  let t = 2 * Math.atan2(dot([x, y, z], joint.length), w);
  if (t > Math.PI) t -= 2 * Math.PI;
  if (t < -Math.PI) t += 2 * Math.PI;
  let swing = qmul([x, y, z, w], undo(spun(joint.length, t)));
  if (swing[3] < 0) swing = swing.map((one) => -one) as Q;
  const s: V = [swing[0], swing[1], swing[2]];
  const by = long(s) > 1e-9 ? (2 * Math.atan2(long(s), swing[3])) / long(s) : 0;
  return { bent: dot(s, joint.bends) * by, aside: dot(s, joint.aside) * by, turned: t };
}
/** the angle between two ways, degrees */
export const apart = (a: V, b: V): number =>
  (Math.acos(Math.min(1, Math.max(-1, dot(unit(a), unit(b))))) * 180) / Math.PI;
function turnOf(joint: Joint, { bent, aside, turned: t }: Angles): Q {
  const swing = plus(times(joint.bends, bent), joint.aside, aside);
  const far = long(swing);
  const q = far > 1e-9 ? spun(times(swing, 1 / far), far) : ([0, 0, 0, 1] as Q);
  return qmul(qmul(q, spun(joint.length, t)), joint.hangs);
}

/** The joints of a body that have a range here, by their bones' names. */
export function jointsOf(body: Body): Map<string, Joint> {
  const { bones, parents } = body.h;
  const at = (name: string): number => {
    const i = bones.indexOf(name);
    if (i < 0) throw new Error(`The body has no bone "${name}", whose range is known.`);
    return i;
  };
  const place = (list: ArrayLike<number>, i: number): V => [0, 1, 2].map((k) => list[3 * i + k] as number) as V;
  const rest = (name: string): V => place(body.rest, at(name));
  const Y: V = [0, 1, 0];
  const Z: V = [0, 0, 1];
  const out = new Map<string, Joint>();
  for (const name of ['neck01', 'neck02', 'neck03', 'head'])
    out.set(name, {
      ...{ bone: at(name), kind: 'neck', hangs: [0, 0, 0, 1], curled: 0 },
      ...{ bends: [1, 0, 0], aside: [0, 0, -1], length: [0, 1, 0] },
    });
  for (const side of SIDES) {
    // (the other side's is the same in a mirror)
    const sign = side === 'L' ? 1 : -1;
    const down: V = unit([0.07 * sign, -1, -0.015]);
    const palm = times(unit(cross(down, Z)), sign);
    const across = less(rest(`finger2-1.${side}`), rest(`finger5-1.${side}`));
    const fore = pairTo(less(rest(`wrist.${side}`), rest(`lowerarm01.${side}`)), across, down, Z);
    const hand = pairTo(less(rest(`finger3-1.${side}`), rest(`wrist.${side}`)), across, down, Z);
    const over = unit(turned(hand, less(rest(`finger5-1.${side}`), rest(`finger1-1.${side}`))));
    const add = (name: string, kind: Kind, own: Q, carrier: Q, toward: V, beside: V, before = '') => {
      const bone = at(`${name}.${side}`);
      const length = unit(turned(own, less(place(body.tail, bone), place(body.rest, bone))));
      const bend = unit(square(toward, length));
      const wide = unit(square(square(beside, length), bend));
      const back = undo(carrier);
      const from = before && place(body.rest, at(`${before}.${side}`));
      const mine = place(body.rest, bone);
      const curled = from ? apart(less(place(body.tail, bone), mine), less(mine, from)) : 0;
      out.set(`${name}.${side}`, {
        curled,
        ...{ bone, kind, hangs: qmul(back, own), bends: turned(back, unit(cross(length, bend))) },
        ...{ aside: turned(back, unit(cross(length, wide))), length: turned(back, times(length, sign)) },
      });
      if ((parents[bone] ?? -1) < 0) throw new Error(`"${name}" hangs from nothing, and a range needs a joint.`);
    };
    add('wrist', 'wrist', hand, fore, palm, Z);
    for (let finger = 1; finger <= 5; finger++) {
      const kinds = (finger === 1 ? ['cmc', 'thumbKnuckle', 'thumbTip'] : ['knuckle', 'pip', 'dip']) as Kind[];
      kinds.forEach((kind, k) => {
        const [toward, beside] = finger === 1 ? [over, palm] : [palm, Z];
        add(`finger${finger}-${k + 1}`, kind, hand, hand, toward, beside, k ? `finger${finger}-${k}` : '');
      });
    }
    add('foot', 'ankle', [0, 0, 0, 1], [0, 0, 0, 1], Y, [sign, 0, 0]);
  }
  return out;
}

/** how far past its range a forearm is asked to roll before it goes round the other way, and the most it rolls in a frame, radians */
const [GOES_ROUND, ROLLS] = [1, 0.35];
/** Keep a pose's hands, forearms and feet within what a body can do, in place. The wrists stay where they are. */
export function ranging(body: Body, inOrder = false): (pose: Pose) => void {
  /** each forearm's roll in the frame before */
  const rolls = new Map<number, number>();
  const joints = jointsOf(body);
  const own = (pose: Pose, i: number): Q => [...pose.q.subarray(4 * i, 4 * i + 4)] as unknown as Q;
  const forearms = SIDES.map((side: Side) => {
    const [near, far] = ['lowerarm01', 'lowerarm02'].map((name) => body.h.bones.indexOf(`${name}.${side}`));
    const wrist = joints.get(`wrist.${side}`) as Joint;
    const [a, b] = [near as number, wrist.bone].map((i) => [0, 1, 2].map((k) => body.rest[3 * i + k] as number) as V);
    return { near: near as number, far: far as number, wrist, along: unit(less(b as V, a as V)) };
  });
  const others = [...joints.values()].filter((joint) => joint.kind !== 'wrist');
  return (pose) => {
    for (const { far, wrist, along } of forearms) {
      // the roll that the wrist was given goes to the forearm, as far as that turns
      const seen = anglesOf(wrist, own(pose, wrist.bone));
      const [x, y, z, w] = own(pose, far);
      const had = 2 * Math.atan2(dot([x, y, z], along), w);
      const from = Math.atan2(Math.sin(had), Math.cos(had));
      // (the wrist's length and the forearm's are one line in the forearm's frame when the hand is straight)
      const sign = Math.sign(dot(wrist.length, along)) || 1;
      const roll = rolled(far, from + sign * seen.turned);
      pose.q.set(qmul(own(pose, far), spun(along, roll - from)), 4 * far);
      keep(pose, wrist, { ...seen, turned: 0 });
    }
    for (const joint of others) keep(pose, joint, anglesOf(joint, own(pose, joint.bone)));
  };
  /** A roll within what a forearm does. The same roll is a whole turn more or less: in order it is the one nearest to the frame before
   * unless no forearm goes so far, and then it goes round to the other in a few frames, not in one. */
  function rolled(far: number, asked: number): number {
    const last = inOrder ? rolls.get(far) : undefined;
    let roll = within(asked, 2 * FOREARM, 2 * FOREARM);
    if (last !== undefined) {
      const near = asked + 2 * Math.PI * Math.round((last - asked) / (2 * Math.PI));
      const kept = within(near, 2 * FOREARM, 2 * FOREARM);
      if (Math.abs(near - kept) < GOES_ROUND) roll = kept;
      roll = last + Math.max(-ROLLS, Math.min(ROLLS, roll - last));
    }
    rolls.set(far, roll);
    return roll;
  }
  function keep(pose: Pose, joint: Joint, { bent, aside, turned: t }: Angles): void {
    const [bend, past, one, other, outward, inward] = RANGES[joint.kind] as Range;
    const back = past + joint.curled;
    // (each way by itself first: a finger that lies a little askew still folds)
    const [f, a] = [within(bent, bend, back), within(aside, one, other)];
    // (a hinge goes one way; and a joint that goes both ways goes less far in both at once)
    const share =
      one > HINGE
        ? ((f / ((f >= 0 ? bend : back) * RADIANS)) ** 4 + (a / ((a >= 0 ? one : other) * RADIANS)) ** 4) ** 0.25
        : 0;
    const by = share > 1 ? 1 / share : 1;
    pose.q.set(turnOf(joint, { bent: f * by, aside: a * by, turned: within(t, outward, inward) }), 4 * joint.bone);
  }
}
