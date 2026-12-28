// The views from near: a face as in a mirror, and each hand as the person whose it is sees it.
import type { Body, Skeleton } from '../../../src/arising/body.ts';
import {
  cross,
  dot,
  ease,
  less,
  long,
  mix,
  plus,
  type Q,
  times,
  turned,
  UP,
  unit,
  type V,
} from '../../../src/arising/turns.ts';

/** A view from near: the part of an element that it is drawn in, from its left, as shares of its width. */
export interface Closeup {
  within: 'near-face' | 'near-hands';
  from: number;
  to: number;
  looking: Looking;
}
export interface Looking {
  eye: V;
  at: V;
  /** what is up in the picture, as near as may be */
  up: V;
  /** how far from the middle of the picture to its edge, at what is looked at, metres */
  wide: number;
  mirrored: boolean;
  /** where in the picture that is which is looked at: 0 in the middle, 1 at its right edge, -1 at its left */
  across: number;
}
/** Where a person's eyes come to when they bend their neck to look at their hands, from the base of the neck: so far ahead of the
 * chest, for a hand that is low and for one held up before the face, and so far up, metres. It goes by the chest, wherever the head
 * is, so that both are behind what is seen. */
const AHEAD = { low: 0.36, high: 0.17 };
const ABOVE = 0.12;
/** a hand is looked at from no nearer than this, metres */
const NEAREST = 0.18;
/** hands nearer to each other than the first are in one picture, and further than the second each in its own, metres */
const TOGETHER = [0.28, 0.46] as const;

/** The views from near. The hands have one element, in halves: each half follows its own hand, and as the hands come together its camera
 * goes over to being that half of one camera's picture of both, so that there is one picture when they meet.
 * `together` is how far they have, 0 to 1. */
export function closeupsOf(body: Body): (sk: Skeleton) => { views: Closeup[]; together: number } {
  const bone = (name: string): number => {
    const i = body.h.bones.indexOf(name);
    if (i < 0) throw new Error(`The body has no bone "${name}", which a close-up looks at.`);
    return i;
  };
  const [head, chest, neck] = [bone('head'), bone('spine01'), bone('neck01')];
  const eyes = [bone('eye.L'), bone('eye.R')] as const;
  const palms = { L: [bone('wrist.L'), bone('finger3-2.L')], R: [bone('wrist.R'), bone('finger3-2.R')] } as const;
  const ways = (sk: Skeleton, of: number): [V, V, V] =>
    [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ].map((axis) => turned(sk.wq[of] as Q, axis as V)) as [V, V, V];
  /** a place that hands are at, as their own person sees it */
  function handsAt(sk: Skeleton, at: V): Looking {
    const [left, up, ahead] = ways(sk, chest);
    const middle = less(at, sk.wp[chest] as V);
    // (a hand behind the back is looked at round the body's side: that which it is nearer to)
    const behind = ease(0.08, 0.3, -dot(middle, ahead));
    const aside = Math.max(-1, Math.min(1, dot(middle, left) / 0.1));
    const low = ease(0.15, 0.4, dot(less(sk.wp[neck] as V, at), up) + ABOVE);
    const out = AHEAD.high + (AHEAD.low - AHEAD.high) * low;
    const from = plus(plus(sk.wp[neck] as V, ahead, out * (1 - 2 * behind)), left, 0.5 * aside * behind);
    // (and one held up where the eyes would be, from further above)
    const off = plus(less(from, at), up, ABOVE);
    const rise = dot(off, up);
    const wants = NEAREST ** 2 - (dot(off, off) - rise * rise);
    const more = Math.max(0, Math.sqrt(Math.max(0, wants)) - Math.abs(rise));
    const eye = plus(at, plus(off, up, rise < 0 ? -more : more));
    // (looking down, what is ahead of a person is up in what they see)
    return { eye, at, up: plus(up, ahead), wide: 0.15, mirrored: false, across: 0 };
  }
  return (sk) => {
    const between = (a: number, b: number, share: number): V => mix(sk.wp[a] as V, sk.wp[b] as V, share);
    const [, up, ahead] = ways(sk, head);
    const face = plus(between(eyes[0], eyes[1], 0.5), up, -0.03);
    // (the mirror hangs level, so that a head that tilts is seen to; only over a face that looks up or down is there no level)
    const level = mix(UP, up, ease(0.75, 0.95, Math.abs(ahead[1])));
    const looking = { eye: plus(face, ahead, 0.8), at: face, up: level, wide: 0.15, mirrored: true, across: 0 };
    const [left, right] = [between(...palms.L, 0.6), between(...palms.R, 0.6)];
    const together = 1 - ease(TOGETHER[0], TOGETHER[1], long(less(left, right)));
    const both = handsAt(sk, mix(left, right, 0.5));
    const half = (hand: V, k: 0 | 1): Closeup => {
      const own = handsAt(sk, hand);
      const [eye, at] = [mix(own.eye, both.eye, together), mix(own.at, both.at, together)];
      const seen = { ...own, eye, at, across: k ? -together : together };
      return { within: 'near-hands', from: k / 2, to: (k + 1) / 2, looking: seen };
    };
    return { views: [{ within: 'near-face', from: 0, to: 1, looking }, half(left, 0), half(right, 1)], together };
  };
}
/** what takes a place to the picture, column by column, and the way back to the eye */
export function lookedAt(
  { eye, at, up, wide, mirrored, across }: Looking,
  aspect: number,
): { view: Float32Array; eye: V } {
  const back = unit(less(eye, at));
  const right = unit(cross(up, back));
  const over = cross(back, right);
  const f = long(less(eye, at)) / wide;
  const [near, end] = [0.05, 30];
  const row = (axis: V, by: number): number[] => [...times(axis, by), -dot(axis, eye) * by];
  const far = row(back, -1);
  const rows = [
    row(right, ((mirrored ? -1 : 1) * f) / Math.max(1, aspect)).map((x, i) => x + across * (far[i] as number)),
    row(over, f * Math.min(1, aspect)),
    row(back, -(end + near) / (end - near)).map((x, i) => x - (i === 3 ? (2 * end * near) / (end - near) : 0)),
    far,
  ];
  return { view: Float32Array.from({ length: 16 }, (_, k) => rows[k % 4]?.[k >> 2] as number), eye: back };
}
