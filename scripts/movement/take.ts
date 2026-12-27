// A take: one recording of a body, whatever it came from (meta/design/movement-library.md).
import { dot, frameTo, less, type Q, turned, turnTo, undo, unit, type V } from '../../src/arising/turns.ts';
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
const FASTEST = 3000;
/** how near to where it was, degrees, a foot or hand must come back to be believed again, and after how long it is believed anyway,
 * seconds */
const BACK = 60;
const ANYWAY = 1.5;

/** Take out the feet and hands that no body could have: recordings have some that turn right over in one frame. What is taken out is
 * not seen, and how much it was is returned. */
export function believable(take: Take): { take: Take; out: Map<string, number> } {
  const out = new Map<string, number>();
  const frames = take.frames.map((frame): (V | null)[] => frame.map((at) => at && ([...at] as V)));
  const turnedOver = overturned(take, frames);
  if (turnedOver) out.set('body', turnedOver);
  for (const [limb, count] of flung(take, frames)) out.set(limb, count);
  for (const side of SIDES)
    for (const [what, root, joint, ends] of [
      ['foot', 'knee', 'ankle', ['toe', 'heel']],
      ['hand', 'elbow', 'wrist', ['knuckle.index', 'knuckle.little']],
    ] as const) {
      const at = (name: string) => take.points.indexOf(`${name}.${side}` as Point);
      const other = at(what === 'foot' ? 'hip' : 'shoulder');
      const [a, b, tips] = [at(root), at(joint), ends.map(at).filter((k) => k >= 0)];
      if (a < 0 || b < 0 || other < 0 || !tips.length) continue;
      let last: { way: V; across: V | null; t: number; shin: V; tip: V; over: V | null } | null = null;
      take.times.forEach((t, i) => {
        const frame = frames[i] as (V | null)[];
        const [p, q, o] = [frame[a], frame[b], frame[other]];
        const [tip, second] = [frame[tips[0] as number], frame[tips[1] ?? -1]];
        if (!p || !q || !o || !tip) return;
        // (as the limb above it stands, so that a whole body that spins is no fault)
        const along = unit(less(q, p));
        const carried: Q = undo(frameTo([0, -1, 0], [1, 0, 0], along, less(o, p)));
        const way = turned(carried, unit(less(tip, q)));
        const over = second && what === 'hand' ? unit(less(tip, second)) : null;
        const across = over && turned(carried, over);
        const now = { way, across, t, shin: along, tip: unit(less(tip, q)), over };
        if (last) {
          const off = (x: V, y: V) => (Math.acos(Math.max(-1, Math.min(1, dot(x, y)))) * 180) / Math.PI;
          // (a straight limb does not say which way it is turned, so its foot or hand is also taken along the shortest way from
          // where the limb was: what is wrong is far off both ways)
          const brought = turnTo(last.shin, along);
          const far = Math.min(
            Math.max(off(way, last.way), across && last.across ? off(across, last.across) : 0),
            Math.max(
              off(now.tip, turned(brought, last.tip)),
              over && last.over ? off(over, turned(brought, last.over)) : 0,
            ),
          );
          const gone = t - last.t;
          const steps = take.times[i - 1] === last.t;
          if (gone < ANYWAY && far > (steps ? FASTEST * gone : BACK)) {
            for (const k of tips) frame[k] = null;
            out.set(`${what}.${side}`, (out.get(`${what}.${side}`) ?? 0) + 1);
            return;
          }
        }
        last = now;
      });
    }
  return { take: { ...take, frames }, out };
}

/** the fastest a part of a limb turns, degrees a second: a hard kick or punch is near 2000 */
const FLINGS = 2600;
/** Take out the parts of limbs that go another way from one frame to the next than any limb can, and all beyond them, till they are
 * back: seen from the side, a camera's model takes one leg for the other. */
function flung(take: Take, frames: (V | null)[][]): Map<string, number> {
  const out = new Map<string, number>();
  for (const side of SIDES)
    for (const chain of [
      ['hip', 'knee', 'ankle', 'toe', 'heel'],
      ['shoulder', 'elbow', 'wrist', 'knuckle.index', 'knuckle.little'],
    ])
      for (const joint of [1, 2]) {
        const at = chain.map((name) => take.points.indexOf(`${name}.${side}` as Point));
        const [a, b] = [at[joint - 1] as number, at[joint] as number];
        if (a < 0 || b < 0) continue;
        let last: { way: V; t: number } | null = null;
        take.times.forEach((t, i) => {
          const frame = frames[i] as (V | null)[];
          const [p, q] = [frame[a], frame[b]];
          if (!p || !q) return;
          const way = unit(less(q, p));
          if (last) {
            const far = (Math.acos(Math.max(-1, Math.min(1, dot(way, last.way)))) * 180) / Math.PI;
            const gone = t - last.t;
            if (gone < ANYWAY && far > (take.times[i - 1] === last.t ? FLINGS * gone : BACK)) {
              for (const k of at.slice(joint)) if (k >= 0) frame[k] = null;
              const name = `${chain[joint]}.${side}`;
              out.set(name, (out.get(name) ?? 0) + 1);
              return;
            }
          }
          last = { way, t };
        });
      }
  return out;
}
/** the fastest a trunk turns, degrees a second: a skater's spin is near 1500 */
const SPINS = 1500;
/** Take out the frames whose trunk has turned over in one step, as a camera's model does when it takes left for right, till it is
 * back; how many there were. */
function overturned(take: Take, frames: (V | null)[][]): number {
  const at = (name: Point) => take.points.indexOf(name);
  const pairs = (['hip', 'shoulder'] as const).map((name) => [at(`${name}.L`), at(`${name}.R`)] as const);
  if (pairs.some(([a, b]) => a < 0 || b < 0)) return 0;
  let last: { ways: V[]; t: number } | null = null;
  let count = 0;
  take.times.forEach((t, i) => {
    const frame = frames[i] as (V | null)[];
    const ends = pairs.map(([a, b]) => [frame[a], frame[b]] as const);
    if (!ends.every(([a, b]) => a && b)) return;
    const ways = ends.map(([a, b]) => unit(less(a as V, b as V)));
    if (last) {
      const { ways: were, t: when } = last;
      const far = Math.max(
        ...ways.map((way, k) => (Math.acos(Math.max(-1, Math.min(1, dot(way, were[k] as V)))) * 180) / Math.PI),
      );
      const gone = t - when;
      if (gone < ANYWAY && far > (take.times[i - 1] === when ? SPINS * gone : BACK)) {
        frame.fill(null);
        count++;
        return;
      }
    }
    last = { ways, t };
  });
  return count;
}
/** Points not seen for a moment, between two times at which they were: put on the line between. Longer gaps stay. */
export function bridged(take: Take, most = 0.25): Take {
  const frames = take.frames.map((frame) => [...frame]);
  for (let k = 0; k < take.points.length; k++) {
    let last = -1;
    for (let i = 0; i < frames.length; i++) {
      const now = frames[i]?.[k];
      if (!now) continue;
      const [from, to] = [take.times[last] ?? -Infinity, take.times[i] as number];
      const was = frames[last]?.[k];
      if (was && i - last > 1 && to - from <= most)
        for (let j = last + 1; j < i; j++) {
          const share = ((take.times[j] as number) - from) / (to - from);
          (frames[j] as (V | null)[])[k] = [0, 1, 2].map(
            (x) => (was[x] as number) * (1 - share) + (now[x] as number) * share,
          ) as V;
        }
      last = i;
    }
  }
  return { ...take, frames };
}
