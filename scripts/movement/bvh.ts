// BVH, the commonest file of recorded motion: joints, how far each is from the one before it, and its turns at each time.
import { plus, type Q, qmul, turned, type V } from '../../src/arising/turns.ts';

interface Joint {
  name: string;
  parent: number;
  offset: V;
  channels: string[];
}
export interface Bvh {
  joints: Joint[];
  /** seconds from one frame to the next */
  step: number;
  /** how many frames it says that it has and has not, at its end */
  lacks: number;
  rows: Float64Array[];
}
export interface Placed {
  p: V[];
  q: Q[];
}
const AXES: Record<string, V> = { X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] };

/** @param name what to call the file in an error */
/** a file may end this share of its frames before it says, as some of BEAT's do */
const SHORT = 0.02;
export function readBvh(text: string, name: string): Bvh {
  const wrong = (line: number, what: string): never => {
    throw new Error(`${name}, line ${line}: ${what}`);
  };
  const lines = text.split(/\r?\n/);
  const joints: Joint[] = [];
  const open: number[] = [];
  let i = 0;
  for (; i < lines.length; i++) {
    const words = (lines[i] as string).trim().split(/\s+/);
    const [word, second] = words;
    if (!word || word === 'HIERARCHY' || word === '{') continue;
    if (word === 'MOTION') break;
    if (word === 'ROOT' || word === 'JOINT' || word === 'End') {
      const parent = open.at(-1) ?? -1;
      if (word === 'ROOT' && joints.length) wrong(i + 1, 'a second ROOT, and this reads one body to a file');
      if (word !== 'ROOT' && parent < 0) wrong(i + 1, `${word} stands outside every joint`);
      // (a joint may end in several places)
      const ends = joints.filter((one) => one.parent === parent && one.name.includes(' end')).length;
      const named =
        word === 'End' ? `${joints[parent]?.name} end${ends ? ` ${ends + 1}` : ''}` : words.slice(1).join(' ');
      if (joints.some((one) => one.name === named)) wrong(i + 1, `a second joint named "${named}"`);
      joints.push({ name: named, parent, offset: [0, 0, 0], channels: [] });
      open.push(joints.length - 1);
    } else if (word === '}') {
      if (open.pop() === undefined) wrong(i + 1, 'a } that closes nothing');
    } else if (word === 'OFFSET') {
      const offset = words.slice(1).map(Number);
      if (offset.length !== 3 || !offset.every(Number.isFinite)) wrong(i + 1, 'OFFSET needs three numbers');
      (joints[open.at(-1) ?? -1] ?? wrong(i + 1, 'OFFSET outside a joint')).offset = offset as V;
    } else if (word === 'CHANNELS') {
      const channels = words.slice(2);
      if (channels.length !== Number(second)) wrong(i + 1, `CHANNELS says ${second} and names ${channels.length}`);
      for (const one of channels) if (!/^[XYZ](position|rotation)$/.test(one)) wrong(i + 1, `no channel is "${one}"`);
      (joints[open.at(-1) ?? -1] ?? wrong(i + 1, 'CHANNELS outside a joint')).channels = channels;
    } else wrong(i + 1, `cannot read "${word}"`);
  }
  if (i === lines.length) wrong(i, 'no MOTION');
  if (open.length) wrong(i + 1, `${open.length} joints are not closed`);
  const frames = Number(/^\s*Frames:\s*(\d+)\s*$/.exec(lines[i + 1] ?? '')?.[1]);
  const step = Number(/^\s*Frame Time:\s*(\S+)\s*$/.exec(lines[i + 2] ?? '')?.[1]);
  if (!Number.isInteger(frames)) wrong(i + 2, 'expected "Frames:" and a number');
  if (!(step > 0)) wrong(i + 3, 'expected "Frame Time:" and seconds');
  const wide = joints.reduce((sum, one) => sum + one.channels.length, 0);
  const rows: Float64Array[] = [];
  for (let k = i + 3; k < lines.length; k++) {
    const line = (lines[k] as string).trim();
    if (!line) continue;
    const row = Float64Array.from(line.split(/\s+/), Number);
    if (row.length !== wide || !row.every(Number.isFinite))
      wrong(k + 1, `expected ${wide} numbers, found ${row.length}`);
    rows.push(row);
  }
  const lacks = frames - rows.length;
  if (lacks < 0 || lacks > SHORT * frames) wrong(lines.length, `it says ${frames} frames and has ${rows.length}`);
  return { joints, step, rows, lacks };
}
/** where each joint is in a row, in the file's own units */
export function placed(bvh: Bvh, row: Float64Array): Placed {
  const p: V[] = [];
  const q: Q[] = [];
  let at = 0;
  for (const { parent, offset, channels } of bvh.joints) {
    const from: V = [...offset];
    let turn: Q = [0, 0, 0, 1];
    let moved = false;
    for (const one of channels) {
      const value = row[at++] as number;
      const axis = AXES[one[0] as string] as V;
      if (one.endsWith('position')) {
        // (a joint that says its place says it instead of its offset)
        if (!moved) from.fill(0);
        moved = true;
        from['XYZ'.indexOf(one[0] as string)] = value;
      } else {
        const half = (value * Math.PI) / 360;
        const s = Math.sin(half);
        turn = qmul(turn, [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(half)]);
      }
    }
    const [pp, pq] = [p[parent], q[parent]];
    p.push(pp && pq ? plus(pp, turned(pq, from)) : from);
    q.push(pq ? qmul(pq, turn) : turn);
  }
  return { p, q };
}
