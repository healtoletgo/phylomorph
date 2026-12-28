// A body that stays in a pose is not still: it breathes, and one that stands sways. The numbers are the middle of 79 recordings of
// people who were only standing (Oslo's standstill, sources.ts), and for the breath of the 41 whose every marker was seen.
import { type Body, fk, type Pose } from '../../src/arising/body.ts';
import { less, mix, plus, type Q, qmul, turned, undo, type V } from '../../src/arising/turns.ts';
import { hash3 } from '../../src/language/hash.ts';
import { SIDES } from './points.ts';
import { facing } from './shape.ts';

/** People sway as one rod on their ankles, the head twice as far as the hips: by so much ahead and to the side, radians, as the root
 * of the mean square. */
const SWAYS = { ahead: 0.005, aside: 0.0019 };
/** what of its square is at each speed, in turns a second: most is slower than a breath */
const SPEEDS: readonly (readonly [speed: number, ahead: number, aside: number])[] = [
  ...([
    [0.012, 0.33, 0.35],
    [0.035, 0.23, 0.19],
    [0.071, 0.23, 0.19],
    [0.143, 0.11, 0.1],
    [0.271, 0.08, 0.12],
  ] as const),
  [0.553, 0.017, 0.05],
];
/** breaths a second, standing and at ease; and the share of each that is breathing in */
const BREATHS = 0.28;
const IN = 0.48;
/** how far a breath lifts each shoulder on its collarbone, and straightens the back, radians: 2 mm at the shoulders from out to in */
const LIFTS = 0.0062;
const STRAIGHTENS = 0.004;
/** a foot with its toes under this is on the floor, and a hand under this bears the body, metres; and hips over this are standing */
const [DOWN, BEARS, STANDS] = [0.055, 0.12, 0.5];

/** how full the lungs are at a time, -1 to 1 */
export function breathAt(seconds: number): number {
  const x = (seconds * BREATHS) % 1;
  return x < IN ? -Math.cos((Math.PI * x) / IN) : Math.cos((Math.PI * (x - IN)) / (1 - IN));
}
const spun = (axis: V, angle: number): Q => {
  const s = Math.sin(angle / 2);
  return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(angle / 2)];
};
/** The body alive in a pose. The seed is the person: each sways in their own time.
 * @returns the pose at a time, with so much of its sway: a body that moves has none of it */
export function resting(body: Body, seed: number): (pose: Pose, seconds: number, breath: number, sway: number) => Pose {
  const bone = (name: string): number => {
    const i = body.h.bones.indexOf(name);
    if (i < 0) throw new Error(`The body has no bone "${name}", which it breathes or sways by.`);
    return i;
  };
  const root = body.h.parents.indexOf(-1);
  const backs = ['spine01', 'spine02', 'spine03'].map(bone);
  const sides = SIDES.map((side) => ({
    ...{ foot: bone(`foot.${side}`), toe: bone(`toe2-1.${side}`), wrist: bone(`wrist.${side}`) },
    ...{ collar: bone(`clavicle.${side}`), up: side === 'L' ? 1 : -1 },
  }));
  const strays = (seconds: number, way: 1 | 2): number =>
    SPEEDS.reduce(
      (sum, one, k) =>
        sum + Math.sqrt(2 * one[way]) * Math.sin(2 * Math.PI * (one[0] * seconds + hash3(seed, k, way) / 2 ** 32)),
      0,
    );
  return (pose, seconds, breath, sway) => {
    const q = Float32Array.from(pose.q);
    const own = (i: number): Q => [...q.subarray(4 * i, 4 * i + 4)] as unknown as Q;
    for (const i of backs) q.set(qmul(own(i), spun([1, 0, 0], (-STRAIGHTENS * breath) / backs.length)), 4 * i);
    for (const { collar, up } of sides) q.set(qmul(own(collar), spun([0, 0, 1], up * LIFTS * breath)), 4 * collar);
    const sk = fk(body, pose);
    const low = sides.filter(({ toe }) => (sk.wp[toe] as V)[1] < DOWN);
    const bears = sides.some(({ wrist }) => (sk.wp[wrist] as V)[1] < BEARS);
    if (!sway || !low.length || bears || (sk.wp[root] as V)[1] < STANDS) return { p: pose.p, q };
    // (it leans about the ankles it stands on, and its feet stay flat)
    const ankles = low.map(({ foot }) => sk.wp[foot] as V);
    const about = mix(ankles[0] as V, ankles.at(-1) as V, 0.5);
    const yaw = facing(body, sk);
    const ahead = SWAYS.ahead * sway * strays(seconds, 1);
    const aside = SWAYS.aside * sway * strays(seconds, 2);
    const lean = qmul(spun([Math.cos(yaw), 0, -Math.sin(yaw)], ahead), spun([Math.sin(yaw), 0, Math.cos(yaw)], aside));
    q.set(qmul(lean, own(root)), 4 * root);
    for (const { foot } of low) {
      const shin = sk.wq[body.h.parents[foot] as number] as Q;
      q.set(qmul(undo(qmul(lean, shin)), sk.wq[foot] as Q), 4 * foot);
    }
    const hips = plus(about, turned(lean, less(sk.wp[root] as V, about)));
    return { p: plus(pose.p, less(hips, sk.wp[root] as V)), q };
  };
}
