// How far a body is rolled back, so that it goes onto its shoulders and off them as people do: back and up, and down again the same way.
// The shorter turn from lying to having the feet behind the head is a somersault forward.
import type { Body, Skeleton } from '../../src/arising/body.ts';
import { cross, dot, long, plus, type Q, qmul, turned, UP, undo, unit, type V } from '../../src/arising/turns.ts';

/** On the shoulders the face looks up by so much (the height of a line of length 1), and the hips are so much higher than the neck, metres.
 * (All that rest on the back of the head have 0.7 or more, and headstands and what lies on its front 0.35 or less.) */
const [LOOKS_UP, HIPS_OVER] = [0.6, 0.1];
/** a body whose sides are above each other by more than this is rolled neither back nor forward */
const SIDEWAYS = 0.4;
/** a neck this near the floor, metres, has the upper back on it */
const BACK_DOWN = 0.32;
/** rolled back further than this, degrees, it has been lying on the way to where it is */
const LIES = 90;
const DEGREES = 180 / Math.PI;

export function rolling(body: Pick<Body, 'h'>, standing: Skeleton) {
  const [root, neck, head] = ['root', 'neck01', 'head'].map((name) => {
    const i = body.h.bones.indexOf(name);
    if (i < 0) throw new Error(`The body has no bone "${name}", which how far it is rolled back is told by.`);
    return i;
  }) as [number, number, number];
  const front = turned(undo(standing.wq[head] as Q), turned(standing.wq[root] as Q, [0, 0, 1]));
  const trunk = long(plus(standing.wp[neck] as V, standing.wp[root] as V, -1));
  /** the way the hips face along the floor, whether they are rolled back or not; null if they lie on one side */
  const ahead = (sk: Skeleton): V | null => {
    const side = turned(sk.wq[root] as Q, [1, 0, 0]);
    return Math.abs(side[1]) > SIDEWAYS ? null : unit(cross(side, UP));
  };
  /** how far up the face looks: 1 lying on the back, 0 upright, -1 lying on the front */
  const looksUp = (sk: Skeleton): number => turned(sk.wq[head] as Q, front)[1];
  const isOn = (sk: Skeleton): boolean =>
    (sk.wp[neck] as V)[1] < BACK_DOWN &&
    looksUp(sk) > LOOKS_UP &&
    (sk.wp[root] as V)[1] - (sk.wp[neck] as V)[1] > HIPS_OVER;
  /** how far the hips are rolled back, degrees: 0 upright, 90 lying, 150 with the legs up and 280 with the feet behind the head */
  const back = (sk: Skeleton): number | null => {
    const way = ahead(sk);
    if (!way) return null;
    const faces = turned(sk.wq[root] as Q, [0, 0, 1]);
    const rolled = Math.atan2(faces[1], dot(faces, way)) * DEGREES;
    return isOn(sk) && rolled < 0 ? rolled + 360 : rolled;
  };
  return {
    isOn,
    looksUp,
    ahead,
    /** whether a body goes down to the floor and up again on the way from the one to the other: from the shoulders to the feet, or back */
    goesDown(a: Skeleton, b: Skeleton): boolean {
      const [from, to] = [back(a), back(b)];
      return (isOn(a) || isOn(b)) && from !== null && to !== null && from > LIES !== to > LIES;
    },
    /** how far back a body rolls from one pose to another, degrees, where either is on the shoulders; null where neither is */
    between(a: Skeleton, b: Skeleton): number | null {
      if (!isOn(a) && !isOn(b)) return null;
      const [from, to] = [back(a), back(b)];
      return from === null || to === null ? null : to - from;
    },
    /** how far the hips have to go up and down between the two, metres */
    travels(a: Skeleton, b: Skeleton): number {
      const [from, to] = [a, b].map((sk) => (sk.wp[root] as V)[1]) as [number, number];
      return this.goesDown(a, b) ? from + to : Math.abs(to - from);
    },
    /** where the upper back is on the floor, or would be if the body lay down from where it sits; null if it is neither */
    shoulders(sk: Skeleton): V | null {
      const [hips, high] = [sk.wp[root] as V, sk.wp[neck] as V];
      if (high[1] < BACK_DOWN && (isOn(sk) || turned(sk.wq[root] as Q, [0, 0, 1])[1] > 0)) return [high[0], 0, high[2]];
      const way = ahead(sk);
      return way && hips[1] < BACK_DOWN ? plus([hips[0], 0, hips[2]], way, -trunk) : null;
    },
  };
}
export type Rolling = ReturnType<typeof rolling>;
/** how far back the hips turned from one look to the next, degrees */
export function rolledBy(was: Q, is: Q): number {
  const [x, , , w] = qmul(undo(was), is);
  return -2 * Math.atan2(w < 0 ? -x : x, Math.abs(w)) * DEGREES;
}
/** The turn from one to another that rolls back so far, a share of the way: the shorter one, or where that goes over the head the longer. */
export function rolledTo(was: Q, is: Q, back: number): (share: number) => Q {
  let by = qmul(undo(was), is);
  if (by[3] < 0) by = by.map((one) => -one) as Q;
  if (Math.abs(rolledBy(was, is) - back) > 180) by = by.map((one) => -one) as Q;
  const half = Math.acos(Math.max(-1, Math.min(1, by[3])));
  const axis = unit([by[0], by[1], by[2]]);
  return (share) => {
    const sin = Math.sin(half * share);
    return qmul(was, [axis[0] * sin, axis[1] * sin, axis[2] * sin, Math.cos(half * share)]);
  };
}
