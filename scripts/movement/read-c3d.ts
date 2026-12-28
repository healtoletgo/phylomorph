// C3D files in a zip, read into takes. c3d.py gives their numbers; which label is which point is said here (layouts.ts).
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import type { V } from '../../src/arising/turns.ts';
import type { Marks } from './layouts.ts';
import type { Point } from './points.ts';
import { checked, type Source, type Take } from './take.ts';

const KEEPS = 30;
const METRES: Record<string, number> = { m: 1, mm: 0.001, cm: 0.01 };
export interface Head {
  name: string;
  rate: number;
  unit: string;
  labels: string[];
  frames: number;
  error?: string;
}
export interface About {
  name: string;
  person: string;
  says: string;
  source: Source;
}

export function takeOf(head: Head, data: Float32Array, marks: Marks, about: About): Take {
  const metres = METRES[head.unit.trim().toLowerCase()];
  if (!metres)
    throw new Error(`${head.name} measures in "${head.unit}", and this knows ${Object.keys(METRES).join(', ')}.`);
  const points = Object.keys(marks.at) as Point[];
  const places = points.map((point) =>
    (marks.at[point] ?? []).map(([label, share]) => {
      // (with other things in the room, each label has whose it is before it: B0368:LTOE)
      const k = head.labels.findIndex((one) => one === label || one.endsWith(`:${label}`));
      if (k < 0)
        throw new Error(
          `${head.name} has no "${label}" for ${point}. It has ${head.labels.length} labels, first ${head.labels.slice(0, 12).join(', ')}.`,
        );
      return [k, share] as const;
    }),
  );
  const wide = head.labels.length;
  const every = Math.max(1, Math.round(head.rate / KEEPS));
  const [times, frames]: [number[], Take['frames']] = [[], []];
  for (let f = 0; f < head.frames; f += every) {
    times.push(f / head.rate);
    frames.push(
      places.map((place) => {
        const at: V = [0, 0, 0];
        for (const [k, share] of place)
          for (let axis = 0; axis < 3; axis++)
            at[axis] = (at[axis] as number) + share * (data[(f * wide + k) * 3 + axis] as number) * metres;
        if (!at.every(Number.isFinite)) return null;
        return marks.up === 'y' ? at : ([at[0], at[2], -at[1]] as V);
      }),
    );
  }
  return checked({
    ...{ format: 'take 1', name: about.name, person: about.person, says: about.says, source: about.source },
    ...{ sizes: 'measured', worked: [...marks.worked], points, times, frames },
  });
}

/** The takes of the named files in a zip, one at a time, each with its name; one that cannot be read comes as its error. */
export async function* takesOfC3d(
  zip: string,
  names: readonly string[],
  marks: Marks,
  about: (name: string) => About,
): AsyncGenerator<{ name: string; take?: Take; error?: Error }> {
  const run = spawn('uv', ['run', '--quiet', '--script', fileURLToPath(new URL('c3d.py', import.meta.url)), zip], {
    stdio: ['pipe', 'pipe', 'inherit'],
  });
  const ended = new Promise<number | null>((done, fail) => {
    run.on('error', fail);
    run.on('close', done);
  });
  // (it is waited for only at the end: until then a failure to start is kept, not lost)
  ended.catch(() => undefined);
  run.stdin.end(names.map((name) => `${name}\n`).join(''));
  let held: Buffer[] = [];
  let size = 0;
  let head: Head | null = null;
  let need = 0;
  let given = 0;
  for await (const chunk of run.stdout) {
    held.push(chunk as Buffer);
    size += (chunk as Buffer).length;
    // (joined only when there is enough: these are long)
    while (head ? size >= need : held.some((part) => part.includes(10))) {
      const all: Buffer = Buffer.concat(held);
      let rest: Buffer;
      if (head) {
        const data = new Float32Array(Uint8Array.from(all.subarray(0, need)).buffer);
        rest = all.subarray(need);
        const { name } = head;
        given++;
        try {
          yield { name, take: takeOf(head, data, marks, about(name)) };
        } catch (error) {
          yield { name, error: error as Error };
        }
        head = null;
      } else {
        const end = all.indexOf(10);
        const next = JSON.parse(all.subarray(0, end).toString()) as Head;
        rest = all.subarray(end + 1);
        if (next.error) {
          given++;
          yield { name: next.name, error: new Error(next.error) };
        } else {
          head = next;
          need = next.frames * next.labels.length * 12;
        }
      }
      held = [rest];
      size = rest.length;
    }
  }
  const code = await ended;
  if (code !== 0 || given !== names.length)
    throw new Error(
      `c3d.py ended with ${code} after ${given} of ${names.length} files of ${zip}. Its own words are above.`,
    );
}
