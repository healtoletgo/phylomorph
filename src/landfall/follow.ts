// The land under a finger. A frame is drawn from where the finger was and shown a frame or two later, when the finger
// has gone on, so what was grabbed trails behind it by its speed times that delay. So a frame is drawn for where the
// finger will be when it is shown: its last place, and on at the speed it has been going. A finger is never quite
// still, and looking ahead makes its trembling larger. So a slow one is not looked ahead of, and the land eases after
// it, where trailing a little does not show; the faster it goes the less of both, to none.

/** ms of the finger's path its speed is taken over: long enough to even out a touch screen's steps */
const OVER_MS = 50;
/**
 * ms since the last move at which the finger begins to count as stopped, and by which it has (a still finger sends
 * nothing)
 */
const STOPPING_MS = 25;
const STOPPED_MS = 60;
/** the most a frame is drawn ahead (ms): past it a turn of the finger would show as the land overshooting */
const MOST_MS = 60;

/** pixels a ms: up to the first a finger is slow, from the second on the land is exactly under it */
const SLOW = 0.03;
const FAST = 0.2;
/** how long the land takes to ease most of the way to a slow finger (ms), and how near is there (pixels) */
const EASE_MS = 32;
const THERE = 0.05;

type Point = [x: number, y: number];

export interface Follow {
  /** the finger is at p, at t (ms) */
  move(p: Point, t: number): void;
  /** how far the land goes now (pixels) to be under the finger `ahead` ms after `now` */
  step(now: number, ahead: number): Point;
}

/** follows a finger that comes down at p, at t (ms) */
export function follow(p: Point, t: number): Follow {
  let path = [{ p, t }];
  let shown = p; // where the land has been carried to
  let before = t; // when it last was
  return {
    move(q, at) {
      path = [...path.filter((s) => at - s.t <= OVER_MS && s.t < at), { p: q, t: at }];
    },
    step(now, ahead) {
      const first = path[0] as { p: Point; t: number };
      const last = path[path.length - 1] as { p: Point; t: number };
      const since = Math.max(0, now - last.t);
      const going = Math.min(1, Math.max(0, (STOPPED_MS - since) / (STOPPED_MS - STOPPING_MS)));
      // (over at least a frame, so that two moves together are no leap)
      const took = Math.max(16, last.t - first.t);
      const [dx, dy] = [last.p[0] - first.p[0], last.p[1] - first.p[1]];
      const k = Math.min(1, Math.max(0, ((going * Math.hypot(dx, dy)) / took - SLOW) / (FAST - SLOW)));
      const quick = k * k * (3 - 2 * k);
      const on = (quick * going * Math.min(MOST_MS, since + ahead)) / took;
      const left: Point = [last.p[0] + dx * on - shown[0], last.p[1] + dy * on - shown[1]];
      const eased = quick === 1 ? 1 : 1 - Math.exp(-Math.max(0, now - before) / (EASE_MS * (1 - quick)));
      before = now;
      const share = Math.hypot(...left) < THERE ? 1 : eased;
      const by: Point = [left[0] * share, left[1] * share];
      shown = [shown[0] + by[0], shown[1] + by[1]];
      return by;
    },
  };
}
