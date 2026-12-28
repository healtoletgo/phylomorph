// The library as it is kept, a file for each licence: what is made of recordings whose licence asks for the same terms is by itself, by
// source, in `poses-SOURCE.json`, `rules-SOURCE.json` and `links-SOURCE.json` (library/LICENSES.md). Here they are read as one.
import fs from 'node:fs';
import { checkedPoses, type Entry, type Links, type Poses } from './library.ts';
import type { Rules, Way } from './route.ts';

const HERE = new URL('library/', import.meta.url);
/** a licence that asks for the same terms on what is made of it */
export const alike = (licence: string): boolean => /-SA\b/.test(licence);

function filesOf(kind: 'poses' | 'rules' | 'links', command: string): string[] {
  const files = fs.readdirSync(HERE).filter((name) => name === `${kind}.json` || name.startsWith(`${kind}-`));
  if (!files.includes(`${kind}.json`)) throw new Error(`There is no library/${kind}.json. Run movement.ts ${command}.`);
  return files.sort();
}
const read = (name: string): unknown => JSON.parse(fs.readFileSync(new URL(name, HERE), 'utf8'));
export const write = (name: string, text: string): void => fs.writeFileSync(new URL(name, HERE), text);

const posesIn = (name: string): Poses => checkedPoses(read(name) as Poses, `library/${name}`);
/** every pose of the library and all it is from, its files in the order of their names */
export function wholeLibrary(): Poses {
  const all = filesOf('poses', 'index').map(posesIn);
  return { format: 'poses 2', from: all.flatMap(({ from }) => from), poses: all.flatMap(({ poses }) => poses) };
}
export const everyPose = (): Entry[] => wholeLibrary().poses;
/** for each pose of the library, the source whose terms its file is under, or null for our own */
export const termsOfPoses = (): (string | null)[] =>
  filesOf('poses', 'index').flatMap((name) => {
    const source = /^poses-(.+)\.json$/.exec(name)?.[1] ?? null;
    return posesIn(name).poses.map(() => source);
  });

/** What was learned of the people of one source, whose terms are its own. */
export interface RulesOfSource {
  format: 'rules of a source 1';
  licence: string;
  sources: Record<string, Way>;
}
export function wholeRules(): Rules {
  const [own, ...others] = filesOf('rules', 'learn')
    .sort((a, b) => a.length - b.length)
    .map(read) as [Rules, ...RulesOfSource[]];
  return { ...own, sources: Object.assign({}, own.sources, ...others.map(({ sources }) => sources)) };
}
export function wholeLinks(): Links {
  const all = filesOf('links', 'link').map((name) => read(name) as Links);
  const { poses } = all[0] as Links;
  for (const one of all)
    if (one.poses.join('\n') !== poses.join('\n') || one.links.length !== poses.length)
      throw new Error('The files of links are of different libraries. Run movement.ts link.');
  return { format: 'links 1', poses, links: poses.map((_, k) => all.flatMap(({ links }) => links[k] ?? [])) };
}
