// The library as it is kept: poses, rules and links, not for commercial use (library/LICENSES.md says on what terms).
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { checkedPoses, type Entry, type Links, type Poses } from './library.ts';
import type { Rules } from './route.ts';
import type { Between } from './take.ts';
import type { Told } from './went.ts';

const HERE = new URL('library/', import.meta.url);
type File = 'poses.json' | 'rules.json' | 'links.json' | 'generated.json';
function read(name: File, command: string): unknown {
  const file = new URL(name, HERE);
  if (!fs.existsSync(file)) throw new Error(`There is no library/${name}. Run movement.ts ${command}.`);
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}
export function write(name: File, text: string): void {
  fs.mkdirSync(HERE, { recursive: true });
  fs.writeFileSync(new URL(name, HERE), text);
}
export const wholeLibrary = (): Poses => checkedPoses(read('poses.json', 'index') as Poses, 'library/poses.json');
export function writePoses(poses: Poses): void {
  checkedPoses(poses, 'library/poses.json');
  const lines = (all: readonly object[]): string => all.map((one) => `    ${JSON.stringify(one)}`).join(',\n');
  write(
    'poses.json',
    `{\n  "format": "${poses.format}",\n  "from": [\n${lines(poses.from)}\n  ],\n  "poses": [\n${lines(poses.poses)}\n  ]\n}\n`,
  );
}
export const everyPose = (): Entry[] => wholeLibrary().poses;
export const wholeRules = (): Rules => read('rules.json', 'learn') as Rules;
/** the links without the ways that a model generated */
export const recordedLinks = (): Links => read('links.json', 'link') as Links;

/** The ways between poses that a model generated (generate.ts). */
export interface GeneratedWays {
  format: 'generated 1';
  model: string;
  /** the bones they are told by, as in `Links` */
  bones: string[];
  /** each with its two poses, the first never on its other side, and what those were when it was made */
  ways: { between: Between; of: [from: string, to: string]; went: Told }[];
}
/** what a pose is, in a few letters: another if the pose is changed, though its name is the same */
export const digestOf = ({ root, turns }: Entry): string =>
  createHash('sha256')
    .update(JSON.stringify([root, turns]))
    .digest('hex')
    .slice(0, 12);
export function writeGenerated({ ways, ...rest }: GeneratedWays): void {
  const { format, model, bones } = rest;
  const rows = ways.map((way) => `    ${JSON.stringify(way)}`).join(',\n');
  write(
    'generated.json',
    `{\n  "format": "${format}",\n  "model": ${JSON.stringify(model)},\n  "bones": ${JSON.stringify(bones)},\n  "ways": [\n${rows}\n  ]\n}\n`,
  );
}
const AGAIN = 'Run movement.ts generate.';
/** The links with the ways a model generated among them. Where people were recorded going, theirs is the way. One between poses that have
 * changed since is left out, and that is said on stderr. */
export function withGenerated(links: Links, { format, model, bones, ways }: GeneratedWays): Links {
  if (format !== 'generated 1') throw new Error(`library/generated.json is "${format}", not "generated 1". ${AGAIN}`);
  if (JSON.stringify(bones) !== JSON.stringify(links.bones))
    throw new Error(`The ways in library/generated.json are told by other bones than those in links.json. ${AGAIN}`);
  const places = new Map(everyPose().map((entry, i) => [entry.name, { i, digest: digestOf(entry) }]));
  const went = links.went.map((list) => [...list]);
  const [old, recorded]: [string[], string[]] = [[], []];
  for (const { between, of, went: told } of ways) {
    const said = `${between.from.pose} → ${between.to.pose}`;
    if (between.from.otherSide) throw new Error(`The generated way ${said} begins on an other side. ${AGAIN}`);
    const [from, to] = [places.get(between.from.pose), places.get(between.to.pose)];
    if (!from || !to || from.digest !== of[0] || to.digest !== of[1]) {
      old.push(said);
      continue;
    }
    const at = 2 * to.i + (between.to.otherSide ? 1 : 0);
    if (went[from.i]?.some(([other]) => other === at)) recorded.push(said);
    else went[from.i]?.push([at, { model, ...told }]);
  }
  const tell = (list: string[], what: string): void => {
    if (list.length) process.stderr.write(`library/generated.json: ${list.length} ${what}: ${list.join(', ')}\n`);
  };
  tell(old, `ways left out, as their poses have changed (${AGAIN})`);
  tell(recorded, 'ways left out, as people were recorded going there');
  return { ...links, went };
}
export const wholeLinks = (): Links =>
  withGenerated(recordedLinks(), read('generated.json', 'generate') as GeneratedWays);

/** Refuse a source whose terms what is made from it could not be shared: it may not be changed or given on, or is private. One that is not for commercial use may be, as the library is not. */
export function fits(licence: string, name: string): void {
  if (/\bND\b|no-?deriv|^private|research (use )?only|no redistribution/i.test(licence))
    throw new Error(
      `${name} is under "${licence}", and what is made from it could not be shared in the library (library/LICENSES.md). Remove its takes.`,
    );
}
