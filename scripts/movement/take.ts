// A take: one recording of a body, whatever it came from (meta/design/movement-library.md).
import { dot, frameTo, less, type Q, turned, undo, unit, type V } from '../../src/arising/turns.ts';
import { POINTS, type Point, type Points, SIDES } from './points.ts';

export interface Source {
  /** the page or file it came from */
  url: string;
  /** the licence, in the source's own words */
  licence: string;
  credit: string;
  /** of the file that was read */
  sha256: string;
}
export interface Take {
  format: 'take 1';
  name: string;
  source: Source;
  /** who moves, where the source tells one performer from another */
  person: string;
  /** what the source says they do, in its own words */
  says: string;
  /** motion capture knows its metres; one camera guesses them, and how far the body travels */
  sizes: 'measured' | 'estimated';
  /** the points the reader worked out, and did not read */
  worked: Point[];
  points: Point[];
  /** seconds */
  times: number[];
  /** for each time, each point's x, y, z in metres, y up, or null where it was not seen */
  frames: (readonly [number, number, number] | null)[][];
}

/** Refuse a take that is not whole: every reader's result goes through here before anything uses it. */
export function checked(take: Take): Take {
  const wrong = (what: string): never => {
    throw new Error(`The take "${take.name}" is not whole: ${what}.`);
  };
  if (take.format !== 'take 1') wrong(`its format is ${JSON.stringify(take.format)}, and this reads "take 1"`);
  for (const key of ['url', 'licence', 'credit', 'sha256'] as const)
    if (!take.source[key]) wrong(`its source has no ${key}`);
  if (take.sizes !== 'measured' && take.sizes !== 'estimated')
    wrong('its sizes are neither "measured" nor "estimated"');
  for (const point of take.points) if (!POINTS.includes(point)) wrong(`"${point}" is no point of a body`);
  if (new Set(take.points).size !== take.points.length) wrong('it names a point twice');
  if (!take.times.length) wrong('it has no frames');
  if (take.times.length !== take.frames.length)
    wrong(`it has ${take.times.length} times for ${take.frames.length} frames`);
  let last = -Infinity;
  take.times.forEach((t, i) => {
    if (!(t > last)) wrong(`time ${i} is ${t}, after ${last}`);
    last = t;
    const frame = take.frames[i] ?? [];
    if (frame.length !== take.points.length) wrong(`frame ${i} has ${frame.length} points of ${take.points.length}`);
    for (const [k, at] of frame.entries())
      if (at && !(at.length === 3 && at.every(Number.isFinite)))
        wrong(`frame ${i} has no true place for ${take.points[k]}`);
  });
  return take;
}
export function pointsAt(take: Take, frame: number): Points {
  const out: Points = {};
  take.frames[frame]?.forEach((at, k) => {
    if (at) out[take.points[k] as Point] = [...at];
  });
  return out;
}

/** the fastest a foot turns on its shin or a hand on its forearm, degrees a second, with room to spare: past it the file is wrong,
 * and not the person */
const FASTEST = 1800;
/** how near to where it was, degrees, a foot or hand must come back to be believed again, and after how long it is believed anyway,
 * seconds */
const BACK = 60;
const ANYWAY = 1.5;

/** Take out the feet and hands that no body could have: recordings have some that turn right over in one frame. What is taken out is
 * not seen, and how much it was is returned. */
export function believable(take: Take): { take: Take; out: Map<string, number> } {
  const out = new Map<string, number>();
  const frames = take.frames.map((frame) => [...frame]);
  for (const side of SIDES)
    for (const [what, root, joint, ends] of [
      ['foot', 'knee', 'ankle', ['toe', 'heel']],
      ['hand', 'elbow', 'wrist', ['knuckle.index', 'knuckle.little']],
    ] as const) {
      const at = (name: string) => take.points.indexOf(`${name}.${side}` as Point);
      const other = at(what === 'foot' ? 'hip' : 'shoulder');
      const [a, b, tips] = [at(root), at(joint), ends.map(at).filter((k) => k >= 0)];
      if (a < 0 || b < 0 || other < 0 || !tips.length) continue;
      let last: { way: V; across: V | null; t: number } | null = null;
      take.times.forEach((t, i) => {
        const frame = frames[i] as (V | null)[];
        const [p, q, o] = [frame[a], frame[b], frame[other]];
        const [tip, second] = [frame[tips[0] as number], frame[tips[1] ?? -1]];
        if (!p || !q || !o || !tip) return;
        // (as the limb above it stands, so that a whole body that spins is no fault)
        const along = unit(less(q, p));
        const carried: Q = undo(frameTo([0, -1, 0], [1, 0, 0], along, less(o, p)));
        const way = turned(carried, unit(less(tip, q)));
        const across = second && what === 'hand' ? turned(carried, unit(less(tip, second))) : null;
        if (last) {
          const off = (x: V, y: V) => (Math.acos(Math.max(-1, Math.min(1, dot(x, y)))) * 180) / Math.PI;
          const far = Math.max(off(way, last.way), across && last.across ? off(across, last.across) : 0);
          const gone = t - last.t;
          const steps = take.times[i - 1] === last.t;
          if (gone < ANYWAY && far > (steps ? FASTEST * gone : BACK)) {
            for (const k of tips) frame[k] = null;
            out.set(`${what}.${side}`, (out.get(`${what}.${side}`) ?? 0) + 1);
            return;
          }
        }
        last = { way, across, t };
      });
    }
  return { take: { ...take, frames }, out };
}
