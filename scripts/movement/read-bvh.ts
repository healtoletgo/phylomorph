// A BVH file, read into a take.
import { createHash } from 'node:crypto';
import { cross, dot, less, plus, times as scaled, turned, unit, type V } from '../../src/arising/turns.ts';
import { placed, readBvh } from './bvh.ts';
import type { Layout } from './layouts.ts';
import type { Point } from './points.ts';
import { checked, type Source, type Take } from './take.ts';

/** how many frames a second a take keeps: more than any pose or slow form needs, and enough for a strike */
export const KEEPS = 30;

/** the axis, either way along it, that a way is nearest to */
function nearestAxis(way: V): V {
  const most = Math.max(...way.map(Math.abs));
  return way.map((x) => (Math.abs(x) === most ? Math.sign(x) : 0)) as V;
}
export function takeOfBvh(
  bytes: Uint8Array,
  layout: Layout,
  about: { name: string; person: string; says: string; source: Omit<Source, 'sha256'> },
): Take {
  const bvh = readBvh(new TextDecoder().decode(bytes), about.name);
  if (bvh.lacks) process.stdout.write(`${about.name}: ends ${bvh.lacks} frames before it says\n`);
  const joints = bvh.joints.map((one) => one.name);
  const points = Object.keys(layout.at) as Point[];
  const places = points.map((point) => {
    const place = layout.at[point] as NonNullable<(typeof layout.at)[Point]>;
    const [name, off] = typeof place === 'string' ? [place, null] : [place.by, place.off];
    const joint = joints.indexOf(name);
    if (joint < 0)
      throw new Error(`${about.name} has no joint "${name}" for ${point}. Its joints: ${joints.join(', ')}.`);
    return { joint, off: off && facing(joint, [...off]) };
  });
  /** A place beside a joint, for a file whose joint is turned half round: some have a right arm that goes from joint to joint along
   * the same axis as the left, and a hand built the usual way would point back up its own arm. The file says where the hand ends. */
  function facing(joint: number, off: V): V {
    const ends = bvh.joints.find((one) => one.parent === joint && one.channels.length === 0)?.offset;
    if (ends && joints[joint] === 'Head') return onHead([...ends], off);
    if (!ends || !/Hand$|Wrist$/.test(joints[joint] as string) || dot([...ends], off) >= 0) return off;
    return layout.up === 'y' ? [-off[0], off[1], -off[2]] : [-off[0], -off[1], off[2]];
  }
  /** A place on the head, for a file whose head does not stand up along the axis that is up: some have every joint's own bone along x.
   * Up is where the head ends, and ahead is the way it ends off that: a head goes up and a little on. */
  function onHead(ends: V, off: V): V {
    const high: V = layout.up === 'y' ? [0, 1, 0] : [0, 0, 1];
    if (dot(unit(ends), high) > 0.7) return off;
    const up = nearestAxis(ends);
    const ahead = nearestAxis(less(ends, scaled(up, dot(ends, up))));
    // (the layout's own places are for a head that faces +z, or -y where z is up)
    const [out, rise, on] = layout.up === 'y' ? off : [off[0], off[2], -off[1]];
    return plus(plus(scaled(cross(up, ahead), out), up, rise), ahead, on);
  }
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
