// The Korean recordings of acted feelings: a row for each moment, and where each of 19 joints is in it, in metres, y up.
import { createHash } from 'node:crypto';
import type { V } from '../../src/arising/turns.ts';
import { type Point, SIDES } from './points.ts';
import { checked, type Source, type Take } from './take.ts';

/** Its arms have each other's names. Bodies face +z, by their knees, so that their left is +x: the legs are named so and the arms the
 * other way about, in every file looked at but one of 596; and of 26 people, 19 move the hand called left the most, as only 1 in 10 are
 * left-handed. So an arm is taken to be of the side it hangs on. */
const PLACES: Partial<Record<Point, string>> = { neck: 'Neck', head: 'Head' };
for (const side of SIDES) {
  const [leg, arm] = side === 'L' ? ['Left', 'Right'] : ['Right', 'Left'];
  PLACES[`shoulder.${side}`] = `${arm}Arm`;
  PLACES[`elbow.${side}`] = `${arm}ForeArm`;
  PLACES[`wrist.${side}`] = `${arm}Hand`;
  PLACES[`hip.${side}`] = `${leg}UpLeg`;
  PLACES[`knee.${side}`] = `${leg}Leg`;
  PLACES[`ankle.${side}`] = `${leg}Foot`;
}
const A_SECOND = 30;
export function takeOfCsv(
  bytes: Uint8Array,
  about: Pick<Take, 'name' | 'person' | 'says'> & { source: Omit<Source, 'sha256'> },
): Take {
  const [head = '', ...rows] = new TextDecoder().decode(bytes).trim().split(/\r?\n/);
  const columns = head.split(',');
  const points = Object.keys(PLACES) as Point[];
  const places = points.map((point) =>
    ['x', 'y', 'z'].map((axis) => {
      const at = columns.indexOf(`${PLACES[point]}.${axis}`);
      if (at < 0) throw new Error(`${about.name} has no column "${PLACES[point]}.${axis}" for ${point}: ${head}`);
      return at;
    }),
  );
  const frames = rows.map((row, i) => {
    const values = row.split(',');
    if (values.length !== columns.length)
      throw new Error(`${about.name}, row ${i + 2}: ${values.length} values for ${columns.length} columns.`);
    // (an empty one is no number, and would be read as 0)
    return places.map((at) => at.map((k) => (values[k] ? Number(values[k]) : Number.NaN)) as V);
  });
  return checked({
    ...{ format: 'take 1', ...about, sizes: 'measured', worked: [], points, frames },
    source: { ...about.source, sha256: createHash('sha256').update(bytes).digest('hex') },
    times: frames.map((_, i) => i / A_SECOND),
  });
}
