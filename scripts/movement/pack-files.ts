// The movement packs as a page's files: each by itself, so that a scene brings only those whose poses it names. Everything in them is made
// or learned, and in the repository already: no recording, and no one person's way (movement-library.md, “What is published”).
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { bodyDrawn, packsAlone } from './opening.ts';
import type { Packed } from './packs.ts';
import { body } from './rig.ts';

/** what a pack's files are called */
export const fileOf = (pack: string): string => pack.toLowerCase().replaceAll(' ', '-');

/** a link with the ways that may be published. One that people were recorded going is mixed in on this machine alone (library-files.ts), and stays here. */
export function published(link: Packed['links'][number]): Packed['links'][number] {
  const ways = link.ways.filter((way) => 'model' in way);
  if (!ways.length)
    throw new Error(
      `From ${link.from} to ${link.to} there are only recorded ways, which are not published. Run movement.ts generate.`,
    );
  return { ...link, ways };
}
export function writePacks(out: string): void {
  mkdirSync(`${out}/packs`, { recursive: true });
  // (what the movement data may be used for, and whose work it was learned from, goes wherever it goes)
  for (const name of ['LICENSE', 'LICENSE-SHAREALIKE', 'LICENSES.md'])
    copyFileSync(fileURLToPath(new URL(`./library/${name}`, import.meta.url)), `${out}/packs/${name}`);
  const all = packsAlone(body);
  for (const { name, told, stood } of all) {
    const packs = told.packs.map((pack) => ({ ...pack, links: pack.links.map(published) }));
    writeFileSync(`${out}/packs/${fileOf(name)}.bin`, gzipSync(JSON.stringify({ ...told, packs })));
    writeFileSync(`${out}/packs/${fileOf(name)}-stood.bin`, gzipSync(stood));
  }
  // (the smallest first: a pose is brought with as little as it can be)
  const index = all
    .map(({ name, told }) => ({ name, file: fileOf(name), poses: told.poses.map((one) => one.name) }))
    .sort((a, b) => a.poses.length - b.poses.length);
  writeFileSync(`${out}/packs/index.json`, JSON.stringify(index));
  const drawn = bodyDrawn(fileURLToPath(new URL('../phylomorph-body/body.bin', import.meta.url)));
  writeFileSync(`${out}/packs/body.bin`, gzipSync(drawn));
}
