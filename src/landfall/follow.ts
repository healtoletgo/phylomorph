// The land under a finger. A frame is drawn from where the finger was and shown a frame or two later, when the finger
// has gone on, so what was grabbed trails behind it by its speed times that delay. So a frame is drawn for where the
// finger will be when it is shown: its last place, and on at the speed it has been going. A finger is never quite
// still, and looking ahead makes its trembling larger. So a slow one is not looked ahead of, and the land eases after
// it, where trailing a little does not show; the faster it goes the less of both, to none.
// Looking ahead can go too far, as when the finger stops. The land is never drawn back for that: it goes against the
// finger's way no more than the finger itself does, and is held from then on by where it has come to.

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
/** what share of a finger's own way the land goes at the least, while it gives up what it was ahead */
const LEAST = 0.4;
/** pixels a ms: a finger let go slower than this leaves the land where it is */
const FLUNG = 0.12;

type Point = [x: number, y: number];

export interface Follow {
  /** the finger is at p, at t (ms) */
  move(p: Point, t: number): void;
  /** how far the land goes now (pixels) to be under the finger `ahead` ms after `now` */
  step(now: number, ahead: number): Point;
  /** how fast the land goes on by itself when the finger is let go now: pixels a ms */
  flung(now: number): Point;
}

/** follows a finger that comes down at p, at t (ms) */
export function follow(p: Point, t: number): Follow {
  let path = [{ p, t }];
  let shown = p; // where the land has been carried to
  let before = t; // when it last was
  let seen = p; // where the finger was then
  let way: Point = [0, 0]; // the way it has been going, of length 1
  /** how far it went over the last moves, in how long, and how far it can still be said to be going: 1 to 0 */
  const pace = (now: number): { dx: number; dy: number; took: number; since: number; going: number } => {
    const first = path[0] as { p: Point; t: number };
    const last = path[path.length - 1] as { p: Point; t: number };
    const since = Math.max(0, now - last.t);
    return {
      dx: last.p[0] - first.p[0],
      dy: last.p[1] - first.p[1],
      took: Math.max(16, last.t - first.t), // (over at least a frame, so that two moves together are no leap)
      since,
      going: Math.min(1, Math.max(0, (STOPPED_MS - since) / (STOPPED_MS - STOPPING_MS))),
    };
  };
  return {
    move(q, at) {
      path = [...path.filter((s) => at - s.t <= OVER_MS && s.t < at), { p: q, t: at }];
    },
    step(now, ahead) {
      const last = (path[path.length - 1] as { p: Point }).p;
      const { dx, dy, took, since, going } = pace(now);
      const far = Math.hypot(dx, dy);
      if (far > 0) way = [dx / far, dy / far];
      const k = Math.min(1, Math.max(0, ((going * far) / took - SLOW) / (FAST - SLOW)));
      const quick = k * k * (3 - 2 * k);
      const on = (quick * going * Math.min(MOST_MS, since + ahead)) / took;
      const left: Point = [last[0] + dx * on - shown[0], last[1] + dy * on - shown[1]];
      const eased = quick === 1 ? 1 : 1 - Math.exp(-Math.max(0, now - before) / (EASE_MS * (1 - quick)));
      const share = Math.hypot(...left) < THERE ? 1 : eased;
      const went = (last[0] - seen[0]) * way[0] + (last[1] - seen[1]) * way[1];
      const least = went > 0 ? LEAST * went : went;
      const along = share * (left[0] * way[0] + left[1] * way[1]);
      const kept = Math.max(0, least - along); // what would have been drawn back
      const by: Point = [left[0] * share + kept * way[0], left[1] * share + kept * way[1]];
      // (held by where it has come to: from here on that is where the finger has it)
      shown = [shown[0] + by[0] - kept * way[0], shown[1] + by[1] - kept * way[1]];
      before = now;
      seen = last;
      return by;
    },
    flung(now) {
      const { dx, dy, took, going } = pace(now);
      const v: Point = [(going * dx) / took, (going * dy) / took];
      return Math.hypot(...v) < FLUNG ? [0, 0] : v;
    },
  };
}
