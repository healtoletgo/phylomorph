// Oslo's recordings of people who only stand: a table of 20 markers, 200 times a second, in millimetres.
import { MARKS } from './layouts.ts';
import { type About, takeOf } from './read-c3d.ts';
import type { Take } from './take.ts';

/** a take is this much of the eight minutes, from there, seconds: long after they came to stand */
const FROM = 180;
const LONG = 60;
export interface Table {
  rate: number;
  labels: string[];
  /** x, y and z of each label in each frame, millimetres; none where it was not seen */
  data: Float32Array;
  frames: number;
}
export function tableOf(text: string, name: string): Table {
  const lines = text.split(/\r?\n/);
  const value = (key: string): string[] => {
    const line = lines.slice(0, 20).find((one) => one.startsWith(`${key}\t`));
    if (!line) throw new Error(`${name} has no ${key}.`);
    return line.split('\t').slice(1).filter(Boolean);
  };
  const rate = Number(value('FREQUENCY')[0]);
  const labels = value('MARKER_NAMES');
  const first = lines.findIndex((line) => /^-?\d/.test(line));
  const rows = lines.slice(first).filter(Boolean);
  if (!(rate > 0) || first < 0) throw new Error(`${name} has no rate or no rows.`);
  const data = new Float32Array(rows.length * labels.length * 3);
  rows.forEach((row, f) => {
    const cells = row.split('\t');
    // (some rows begin with their number and the time)
    const lead = cells.filter((x) => x !== '').length - labels.length * 3;
    if (lead !== 0 && lead !== 2)
      throw new Error(`${name}, row ${f + 1}: ${cells.length} numbers for ${labels.length} markers.`);
    for (let k = 0; k < labels.length; k++) {
      const at = [0, 1, 2].map((axis) => Number(cells[lead + 3 * k + axis]));
      // (where it lost a marker it says 0 0 0)
      const lost = at.every((x) => x === 0);
      data.set(lost ? [Number.NaN, Number.NaN, Number.NaN] : at, (f * labels.length + k) * 3);
    }
  });
  return { rate, labels, data, frames: rows.length };
}
export function takeOfStill(text: string, about: About): Take {
  const { rate, labels, data, frames } = tableOf(text, about.name);
  const [from, to] = [FROM * rate, (FROM + LONG) * rate];
  if (frames < to)
    throw new Error(`${about.name} is ${(frames / rate).toFixed(0)} s long, and ${FROM + LONG} are needed.`);
  const some = data.subarray(from * labels.length * 3, to * labels.length * 3);
  return takeOf({ name: about.name, rate, unit: 'mm', labels, frames: to - from }, some, MARKS.still, about);
}
