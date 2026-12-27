// How a person sits with their weight given to the earth. The Human Form's lotus is held up: its chest leans behind its
// hips, its shoulders are raised, and its hands point out sideways, past the knees, at the ends of straight arms. Here its
// joints are let down once, when the body is read, and the ways to and from it with it: nothing is worked out as it plays.
import { type Body, fk, poseOf, type Skeleton } from './body.ts';
import { bend } from './limbs.ts';
import {
  cross,
  dot,
  frameTo,
  less,
  long,
  plus,
  type Q,
  qmul,
  slerp,
  times,
  turnTo,
  undo,
  unit,
  type V,
} from './turns.ts';

const POSE = 'lotus';
/** degrees a joint turns in the body's own axes: bowing forward, turning to its left, leaning to its right. The two sides
 * are not quite alike, as nobody's are. */
const TURNS: Record<string, V> = {
  spine05: [4.5, 0, 0.6],
  spine02: [0, 0, -0.3],
  spine01: [4, 0, -0.4],
  neck01: [-1, 0, 0.6],
  head: [-4, 1, 0.8],
  'clavicle.L': [0, -4, -6],
  'clavicle.R': [0, 4, 7],
};
/** metres a wrist goes in, up and back from where the pose has it: from past the knee to the thigh */
const HANDS: Record<'L' | 'R', V> = { L: [0.085, 0.014, -0.085], R: [0.078, 0.014, -0.07] };
/** the way an elbow hangs from the line between shoulder and wrist: down, a little out and back */
const HANGS: V = [0.45, -1, -0.35];
/** how a hand lies, palm up: degrees back from its forearm's line */
const LIES = 20;
/** the share of a way over which it comes to sit so, or leaves it */
const OVER = 0.45;

const NONE: Q = [0, 0, 0, 1];
const quat = (from: Float32Array, i: number): Q => [...from.subarray(4 * i, 4 * i + 4)] as Q;
const axis = (degrees: number, along: V): Q => {
  const half = (degrees * Math.PI) / 360;
  return [...along.map((x) => x * Math.sin(half)), Math.cos(half)] as Q;
};
const turnOf = ([bows, turns, leans]: V): Q =>
  qmul(axis(bows, [1, 0, 0]), qmul(axis(turns, [0, 1, 0]), axis(leans, [0, 0, 1])));

/** what each joint turns by, in its parent's frame, to sit so */
function lettingDown(body: Body): Map<number, Q> {
  const { bone, h } = body;
  const at = (name: string): number => {
    const i = bone[name];
    if (i === undefined) throw new Error(`The body has no bone "${name}", which sitting at rest turns.`);
    return i;
  };
  const pose = poseOf(body, { kind: 'pose', key: POSE }, 0);
  const was = fk(body, pose);
  const by = new Map<number, Q>();
  /** turn a joint, given in the body's axes as its parent stands in `sk` */
  const turn = (i: number, whole: Q, sk: Skeleton) => {
    const parent = sk.wq[h.parents[i] as number] as Q;
    const own = qmul(undo(parent), qmul(whole, parent));
    by.set(i, qmul(own, by.get(i) ?? NONE));
    pose.q.set(qmul(own, quat(pose.q, i)), 4 * i);
  };
  for (const [name, degrees] of Object.entries(TURNS)) turn(at(name), turnOf(degrees), fk(body, pose));
  for (const side of ['L', 'R'] as const) {
    const [upper, lower, wrist] = ['upperarm01', 'lowerarm01', 'wrist'].map((name) => at(`${name}.${side}`)) as [
      number,
      number,
      number,
    ];
    const out = side === 'L' ? 1 : -1;
    const [x, y, z] = HANDS[side];
    let sk = fk(body, pose);
    const [shoulder, elbow, hand] = [upper, lower, wrist].map((i) => sk.wp[i] as V) as [V, V, V];
    const goes = plus(was.wp[wrist] as V, [-out * x, y, z]);
    const hinge = unit(cross(less(goes, shoulder), [out * HANGS[0], HANGS[1], HANGS[2]]));
    const laid = bend(shoulder, goes, long(less(elbow, shoulder)), long(less(hand, elbow)), hinge);
    turn(upper, turnTo(unit(less(elbow, shoulder)), unit(less(laid.mid, shoulder))), sk);
    sk = fk(body, pose);
    turn(lower, turnTo(unit(less(sk.wp[wrist] as V, sk.wp[lower] as V)), unit(less(goes, sk.wp[lower] as V))), sk);
    // the back of the hand lies on the thigh: its palm on the side of its forearm that its shoulder is
    sk = fk(body, pose);
    const [root, mid, end, first, last] = [upper, lower, wrist, at(`finger2-1.${side}`), at(`finger5-1.${side}`)].map(
      (i) => sk.wp[i] as V,
    ) as [V, V, V, V, V];
    const along = unit(less(end, mid));
    const back = less(root, mid);
    const up = unit(plus(back, along, -dot(back, along)));
    const [c, s] = [Math.cos((LIES * Math.PI) / 180), Math.sin((LIES * Math.PI) / 180)];
    const points = unit(plus(less(first, end), less(last, end)));
    const palm = times(unit(cross(points, less(first, last))), out);
    turn(wrist, frameTo(points, palm, plus(times(along, c), up, s), plus(times(up, c), along, -s)), sk);
  }
  return by;
}

/** The body, sitting at rest: its own numbers are left as they are. */
export function settled(body: Body): Body {
  if (!body.h.poses.includes(POSE)) return body;
  const by = lettingDown(body);
  const clips = new Map(body.clips);
  const { moving } = body.h;
  for (const [key, clip] of body.clips) {
    const [from, to] = key.split('>');
    const how = (frame: number): number => {
      if (key === 'poses') return Number(body.h.poses[frame] === POSE);
      const along = frame / (clip.n - 1);
      const left = from === POSE ? along : to === POSE ? 1 - along : 1;
      const x = Math.max(0, 1 - left / OVER);
      return x * x * (3 - 2 * x);
    };
    const q = clip.q.slice();
    for (let frame = 0; frame < clip.n; frame++) {
      const share = how(frame);
      if (share <= 0) continue;
      for (const [i, whole] of by) {
        const m = moving.indexOf(i);
        if (m < 0) throw new Error(`The bone "${body.h.bones[i]}" does not move in the body's file.`);
        const n = 4 * (frame * moving.length + m);
        const now = qmul(slerp(NONE, whole, share), [...q.subarray(n, n + 4)].map((x) => x / 32767) as Q);
        q.set(
          now.map((x) => Math.round(32767 * x)),
          n,
        );
      }
    }
    clips.set(key, { ...clip, q });
  }
  return { ...body, clips };
}
