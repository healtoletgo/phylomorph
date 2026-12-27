// A take: one recording of a body, whatever it came from (meta/design/movement-library.md).
import { POINTS, type Point, type Points } from './points.ts';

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
