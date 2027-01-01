// Poses by name, and the ways between them, from the movement packs (meta/design/library.md). A pack is a file and no more: it is brought when one
// of its poses is first named.
import { type Entry, type Links, type Poses, poseOf, traveller, type Way } from '../../scripts/movement/library.ts';
import { type Packed, packing } from '../../scripts/movement/packs.ts';
import type { Rules } from '../../scripts/movement/route.ts';
import { stoodFrom } from '../../scripts/movement/stood.ts';
import { posedOf } from '../../scripts/movement/take.ts';
import { type Body, type Pose, readBody } from './body.ts';

/** a file of the packs, unpacked */
type Bring = (name: string) => Promise<ArrayBuffer>;
interface Listed {
  name: string;
  file: string;
  poses: string[];
}
interface Told extends Pick<Poses, 'poses'> {
  rules: Rules;
  links: Links;
  packs: Packed[];
}
const said = async (bytes: Promise<ArrayBuffer>): Promise<unknown> => JSON.parse(new TextDecoder().decode(await bytes));

/** letters that one name has and another has not, in their order: how unlike they are */
function unlike(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++)
      next.push(
        Math.min(
          (next[j - 1] as number) + 1,
          (row[j] as number) + 1,
          (row[j - 1] as number) + Number(a[i - 1] !== b[j - 1]),
        ),
      );
    row = next;
  }
  return row[b.length] as number;
}
/** the pack to bring for these poses: the smallest that has all of them */
export function packFor(names: readonly string[], listed: readonly Listed[]): Listed {
  const poses = names.map((name) => posedOf(name).pose);
  const every = [...new Set(listed.flatMap((pack) => pack.poses))];
  const strange = poses.find((pose) => !every.includes(pose));
  if (strange !== undefined) {
    const near = every
      .toSorted(
        (a, b) => unlike(strange.toLowerCase(), a.toLowerCase()) - unlike(strange.toLowerCase(), b.toLowerCase()),
      )
      .slice(0, 3);
    throw new Error(`No pack has the pose "${strange}". Poses with names like it: ${near.join(', ')}.`);
  }
  const found = listed.find((pack) => poses.every((pose) => pack.poses.includes(pose)));
  if (!found) throw new Error(`No one pack has all of ${poses.join(', ')}. Name poses that one pack has.`);
  return found;
}

export interface OpenPack {
  name: string;
  poses: string[];
  /** one of them as it stands */
  pose: (name: string) => Pose;
  /** the way from where the body is, in `from`, to another of them, by the pack's own moves */
  way: (from: string, to: string, body?: Pose) => Way;
}
function opened(name: string, body: Body, told: Told, stood: ArrayBuffer): OpenPack {
  const { poses, rules, links } = told;
  const pack = packing(told.packs[0] as Packed, poses);
  const travel = traveller(body, rules, poses, links, stoodFrom(body, poses, stood));
  const at = (asked: string): { entry: number; otherSide: boolean } => {
    const { pose: of, otherSide } = posedOf(asked);
    const entry = poses.findIndex((one) => one.name === of);
    if (entry < 0)
      throw new Error(`The pack ${name} has no pose "${asked}". It has ${poses.map((one) => one.name).join(', ')}.`);
    return { entry, otherSide };
  };
  const pose = (of: string): Pose => {
    const { entry, otherSide } = at(of);
    return poseOf(body, poses[entry] as Entry, otherSide);
  };
  return {
    name,
    poses: poses.map((one) => one.name),
    pose,
    way(from, to, begins = pose(from)) {
      const [a, b] = [at(from), at(to)];
      if (a.otherSide || b.otherSide)
        throw new Error(`The packs' moves go to one side of a pose yet: leave out “, other side”.`);
      if (a.entry === b.entry) throw new Error(`There is no way from ${from} to itself.`);
      return travel.by(begins, pack.choose(a.entry, b.entry));
    },
  };
}
/** the pack that has these poses, its files brought @param bring a file of the packs by its name, unpacked */
export async function openPack(names: readonly string[], listed: readonly Listed[], bring: Bring): Promise<OpenPack> {
  const { name, file } = packFor(names, listed);
  const [body, told, stood] = await Promise.all([
    bring('body.bin').then(readBody),
    said(bring(`${file}.bin`)) as Promise<Told>,
    bring(`${file}-stood.bin`),
  ]);
  return opened(name, body, told, stood);
}
