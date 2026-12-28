// A BVH file, read into a take.
import { createHash } from 'node:crypto';
import { plus, turned, type V } from '../../src/arising/turns.ts';
import { placed, readBvh } from './bvh.ts';
import type { Layout } from './layouts.ts';
import type { Point } from './points.ts';
import { checked, type Source, type Take } from './take.ts';

/** how many frames a second a take keeps: more than any pose or slow form needs, and enough for a strike */
export const KEEPS = 30;

export function takeOfBvh(
  bytes: Uint8Array,
  layout: Layout,
  about: { name: string; person: string; says: string; source: Omit<Source, 'sha256'> },
): Take {
  const bvh = readBvh(new TextDecoder().decode(bytes), about.name);
  const joints = bvh.joints.map((one) => one.name);
  const points = Object.keys(layout.at) as Point[];
  const places = points.map((point) => {
    const place = layout.at[point] as NonNullable<(typeof layout.at)[Point]>;
    const [name, off] = typeof place === 'string' ? [place, null] : [place.by, place.off];
    const joint = joints.indexOf(name);
    if (joint < 0)
      throw new Error(`${about.name} has no joint "${name}" for ${point}. Its joints: ${joints.join(', ')}.`);
    return { joint, off };
  });
  const every = Math.max(1, Math.round(1 / (KEEPS * bvh.step)));
  const [times, frames]: [number[], Take['frames']] = [[], []];
  for (let row = layout.skip; row < bvh.rows.length; row += every) {
    const { p, q } = placed(bvh, bvh.rows[row] as Float64Array);
    times.push((row - layout.skip) * bvh.step);
    frames.push(
      places.map(({ joint, off }) => {
        const at = off
          ? plus(p[joint] as V, turned(q[joint] as [number, number, number, number], [...off]))
          : (p[joint] as V);
        const [x, y, z] = at.map((one) => one * layout.unit) as V;
        return layout.up === 'y' ? [x, y, z] : [x, z, -y];
      }),
    );
  }
  return checked({
    ...{ format: 'take 1', name: about.name, person: about.person, says: about.says, sizes: 'measured' },
    source: { ...about.source, sha256: createHash('sha256').update(bytes).digest('hex') },
    worked: points.filter((point) => typeof layout.at[point] !== 'string'),
    ...{ points, times, frames },
  });
}
