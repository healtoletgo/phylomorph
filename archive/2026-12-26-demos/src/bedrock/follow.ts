// The land under a finger. What the finger came down on stays under it, wherever on the screen it goes: each frame the
// view is turned so that it is (`turnedTo`), with no easing, so the land answers as a thing in the hand does.
// A frame is drawn from where the finger was and shown later, so a quick finger's frame is drawn for where the finger
// will be a frame on. A slow one's is not: that would make its trembling larger, and it trails by nothing that shows.
// A finger that stops dead leaves the land those few pixels ahead: it is never drawn back, and takes them up unseen as
// the finger goes on.

/** ms of the finger's path its speed is taken over */
const OVER_MS = 40;
/** ms after its last move by which a finger has stopped (a still finger sends nothing) */
const STOPPED_MS = 50;
/** the most a frame is drawn ahead, ms */
const MOST_MS = 34;
/** pixels a ms: up to the first a finger is slow, from the second on its frame is drawn for a whole frame on */
const SLOW = 0.1;
const FAST = 0.6;
/** pixels of the finger's path over which the land takes up most of what it was left ahead */
const TAKEN_UP = 60;
/** pixels a ms: a finger let go slower than this leaves the land where it is */
const FLUNG = 0.12;

export type Point = readonly [x: number, y: number];

export interface Follow {
  /** the finger is at p, at t (ms) */
  move(p: Point, t: number): void;
  /** where on the screen what it holds is drawn now, for a frame shown `ahead` ms on */
  at(ahead: number): Point;
  /** how fast the finger is going when it is let go now: pixels a ms */
  flung(now: number): Point;
}

/** follows a finger that comes down at p, at t (ms) */
export function follow(p: Point, t: number): Follow {
  let path = [{ p, t }];
  let finger = p; // where it was when the land was last drawn
  let drawn = p; // where the land was drawn then
  let left: Point = [0, 0]; // how far ahead of it the land was left
  const speed = (): Point => {
    const first = path[0] as { p: Point; t: number };
    const last = path[path.length - 1] as { p: Point; t: number };
    const took = Math.max(16, last.t - first.t); // (over at least a frame, so that two moves together are no leap)
    return [(last.p[0] - first.p[0]) / took, (last.p[1] - first.p[1]) / took];
  };
  return {
    move(q, at) {
      // the last OVER_MS of the path, and always the move before (on a phone the moves come once a frame, and a slow
      // frame is longer than OVER_MS: without it the path is one point and a flick has no speed)
      const before = path.filter((s) => s.t < at);
      const recent = before.filter((s) => at - s.t <= OVER_MS);
      const kept = recent.length ? recent : before.slice(-1);
      path = [...kept, { p: q, t: at }];
    },
    at(ahead) {
      const last = (path[path.length - 1] as { p: Point }).p;
      const went: Point = [last[0] - finger[0], last[1] - finger[1]];
      const far = Math.hypot(...went);
      finger = last;
      if (far === 0) return drawn;
      const v = speed();
      const k = Math.min(1, Math.max(0, (Math.hypot(...v) - SLOW) / (FAST - SLOW)));
      const on = k * k * (3 - 2 * k) * Math.min(MOST_MS, ahead);
      const taken = Math.exp(-far / TAKEN_UP);
      left = [left[0] * taken, left[1] * taken];
      const to: Point = [last[0] + v[0] * on + left[0], last[1] + v[1] * on + left[1]];
      // against the way the finger went?
      const way: Point = [went[0] / far, went[1] / far];
      const back = Math.max(0, (drawn[0] - to[0]) * way[0] + (drawn[1] - to[1]) * way[1]);
      left = [left[0] + back * way[0], left[1] + back * way[1]];
      drawn = [to[0] + back * way[0], to[1] + back * way[1]];
      return drawn;
    },
    flung(now) {
      const last = path[path.length - 1] as { t: number };
      const v = speed();
      // stopped: no move for STOPPED_MS, or for longer than the moves came apart (a slow frame's moves are far apart)
      const prev = path[path.length - 2] as { t: number } | undefined;
      const stopped = Math.max(STOPPED_MS, prev ? 1.5 * (last.t - prev.t) : 0);
      return now - last.t > stopped || Math.hypot(...v) < FLUNG ? [0, 0] : v;
    },
  };
}

/** where the view looks, in radians: yaw to the right, pitch up */
export interface Look {
  yaw: number;
  pitch: number;
}
/** a place on the screen, right and up from its middle, as shares of the distance to the picture's plane */
export type Spot = Point;

/** the way to what is seen at a spot: how far round (to the right) and how far up, radians */
export function seenAt({ yaw, pitch }: Look, [x, y]: Spot): Look {
  const on = Math.cos(pitch) - y * Math.sin(pitch);
  return { yaw: yaw + Math.atan2(x, on), pitch: Math.atan2(Math.sin(pitch) + y * Math.cos(pitch), Math.hypot(x, on)) };
}
/**
 * the look, the nearest to `from`, that has what lies that way at the spot; where none has (a thing near straight up
 * cannot be at the screen's side), the one that comes nearest to it
 */
export function turnedTo(what: Look, [x, y]: Spot, from: Look): Look {
  const high = (Math.sin(what.pitch) * Math.hypot(1, x, y)) / Math.hypot(1, y);
  const a = Math.asin(Math.min(1, Math.max(-1, high)));
  const turn = Math.atan(y);
  const near = [a - turn, Math.sign(a || 1) * Math.PI - a - turn].sort(
    (p, q) => Math.abs(p - from.pitch) - Math.abs(q - from.pitch),
  );
  const most = (89 * Math.PI) / 180;
  const pitch = Math.min(most, Math.max(-most, near[0] as number));
  const yaw = what.yaw - Math.atan2(x, Math.cos(pitch) - y * Math.sin(pitch));
  const round = 2 * Math.PI;
  return { yaw: yaw - round * Math.round((yaw - from.yaw) / round), pitch };
}
