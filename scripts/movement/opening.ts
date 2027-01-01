// What the page opens with. A phone waits for all of it, so it is given no more than it uses: of the body what is drawn, and of the
// library, where it opens on a pack, that pack alone.
import fs from 'node:fs';
import type { Body } from '../../src/arising/body.ts';
import type { Links, Poses } from './library.ts';
import { wholeLibrary, wholePacks, wholeRules } from './library-files.ts';
import type { Packed } from './packs.ts';
import type { Rules } from './route.ts';
import { bytesOf, stoodOf } from './stood.ts';
import { bonesOf } from './went.ts';

/** a pack, with all that the body needs to go between its poses: they are in the pack's own order */
export interface PackAlone extends Pick<Poses, 'poses' | 'from'> {
  rules: Rules;
  /** none: in a pack the body goes only by its own */
  links: Links;
  packs: Packed[];
  /** every pack there is, to pick from */
  offers: Pick<Packed, 'name' | 'requires' | 'poses'>[];
}
export function packsAlone(body: Body): { name: string; told: PackAlone; stood: Uint8Array }[] {
  const [{ poses: all, from }, packs, rules] = [wholeLibrary(), wholePacks(), wholeRules()];
  const offers = packs.map(({ name, requires, poses }) => ({ name, requires, poses }));
  return packs.map((pack) => {
    const poses = pack.poses.map((name) => {
      const entry = all.find((one) => one.name === name);
      if (!entry) throw new Error(`The pack ${pack.name} has the pose "${name}", which the library has not.`);
      return entry;
    });
    const none = (): [] => [];
    const links: Links = {
      ...{ format: 'links 2', poses: pack.poses, links: poses.map(none), went: poses.map(none) },
      bones: bonesOf(body),
    };
    return {
      name: pack.name,
      told: { poses, from, rules, links, packs: [pack], offers },
      stood: bytesOf(stoodOf(body, poses)),
    };
  });
}
/** The body's file without the moves between its first twelve poses, and without its other ages: nine tenths of it, and the page uses neither. */
export function bodyDrawn(file: string): Buffer {
  const whole = fs.readFileSync(file);
  const long = whole.readUInt32LE(0);
  const head = JSON.parse(
    whole
      .subarray(4, 4 + long)
      .toString()
      .replace(/\0+$/, ''),
  ) as {
    blocks: { name: string; type: string; n: number; off: number }[];
  };
  const even = (n: number): number => Math.ceil(n / 4) * 4;
  let off = 0;
  const parts: Buffer[] = [];
  const blocks = head.blocks
    .filter(({ name }) => !/^(route|age):/.test(name))
    .map((block) => {
      const part = Buffer.alloc(even(block.n));
      whole.copy(part, 0, 4 + long + block.off, 4 + long + block.off + block.n);
      parts.push(part);
      const moved = { ...block, off };
      off += part.length;
      return moved;
    });
  const said = Buffer.from(JSON.stringify({ ...head, routes: {}, ages: [], blocks }));
  const first = Buffer.alloc(4 + even(said.length));
  first.writeUInt32LE(even(said.length), 0);
  said.copy(first, 4);
  return Buffer.concat([first, ...parts]);
}
