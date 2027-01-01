// The library as it is kept: poses, rules and links, not for commercial use (library/LICENSES.md says on what terms).
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { kept } from './kept.ts';
import { checkedPoses, type Entry, type Links, type Poses } from './library.ts';
import { checkedPack, type Pack, type Packed, shapedPack, withRequired } from './packs.ts';
import { body } from './rig.ts';
import type { Rules } from './route.ts';
import type { Between } from './take.ts';
import { bonesOf, type Told, type Went } from './went.ts';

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

const PACKS = new URL('packs/', import.meta.url);
/** what the files of a pack are called */
const packFileName = ({ name }: Pack): string => `${name.toLowerCase().replaceAll(' ', '-')}.json`;
export const everyPack = (): Pack[] => {
  const poses = everyPose();
  const files = fs.readdirSync(PACKS).filter((file) => file.endsWith('.json'));
  const all = files.map((file) =>
    shapedPack(JSON.parse(fs.readFileSync(new URL(file, PACKS), 'utf8')), `packs/${file}`),
  );
  return all.map((pack, i) => {
    const [is, file] = [files[i], packFileName(pack)];
    if (is !== file) throw new Error(`packs/${is} has the pack ${pack.name}, so it is to be called ${file}.`);
    return checkedPack(pack, poses, `packs/${file}`, all);
  });
};
export function packNamed(name: string): Pack {
  const packs = everyPack();
  const pack = packs.find((one) => one.name === name);
  if (!pack) throw new Error(`No pack is called "${name}". They are ${packs.map((one) => one.name).join(', ')}.`);
  return pack;
}
/** the ways that a model generated for a pack's links, which are published */
const packFile = (pack: Pack): URL => new URL(`packs/${packFileName(pack)}`, HERE);
export function writePackWays(pack: Pack, { ways, ...rest }: GeneratedWays): void {
  fs.mkdirSync(new URL('.', packFile(pack)), { recursive: true });
  const head = JSON.stringify(rest).slice(1, -1);
  fs.writeFileSync(packFile(pack), `{${head},"ways":[\n${ways.map((way) => JSON.stringify(way)).join(',\n')}\n]}\n`);
}
/** The ways that one person each was recorded going for a pack's links (passages.ts). They are that person's own, so they stay on this
 * machine, where git ignores them. */
export interface Recorded {
  format: 'recorded 1';
  ways: { from: string; to: string; of: [from: string, to: string]; take: string; went: Went }[];
}
export const recordedFile = (pack: Pack): string => kept('packs', packFileName(pack));
/** each pack, and all that it requires, with every way there is for the links: what a model generated first, then what was recorded */
export const wholePacks = (): Packed[] => {
  const poses = new Map(everyPose().map((entry) => [entry.name, digestOf(entry)]));
  const all = everyPack();
  const linksOf = (pack: Pack): Packed['links'] => {
    if (!fs.existsSync(packFile(pack)))
      throw new Error(`The pack ${pack.name} has no ways yet. Run movement.ts generate "${pack.name}".`);
    const { model, bones, ways } = JSON.parse(fs.readFileSync(packFile(pack), 'utf8')) as GeneratedWays;
    if (JSON.stringify(bones) !== JSON.stringify(bonesOf(body)))
      throw new Error(
        `The pack ${pack.name} is told by other bones than the body has. Run movement.ts generate "${pack.name}".`,
      );
    const file = recordedFile(pack);
    const recorded = fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, 'utf8')) as Recorded).ways : [];
    const now = (from: string, to: string, of: readonly string[]): boolean =>
      poses.get(from) === of[0] && poses.get(to) === of[1];
    return pack.links.map(([from, to]) => {
      const made = ways.find(
        ({ between, of }) => between.from.pose === from && between.to.pose === to && now(from, to, of),
      );
      if (!made)
        throw new Error(
          `The pack ${pack.name} has no way ${from} → ${to}, or its poses have changed. Run movement.ts generate "${pack.name}".`,
        );
      const theirs = recorded.filter((one) => one.from === from && one.to === to && now(from, to, one.of));
      return { from, to, ways: [{ model, ...made.went } as Went, ...theirs.map(({ went }) => went)] };
    });
  };
  const links = new Map(all.map((pack) => [pack, linksOf(pack)]));
  return all.map((pack) => {
    const whole = withRequired(pack, all);
    return {
      name: pack.name,
      requires: whole.slice(0, -1).map(({ name }) => name),
      poses: whole.flatMap((one) => one.poses),
      links: whole.flatMap((one) => links.get(one) as Packed['links']),
    };
  });
};

/** Refuse a source whose terms what is made from it could not be shared: it may not be changed or given on, or is private. One that is not for commercial use may be, as the library is not. */
export function fits(licence: string, name: string): void {
  if (/\bND\b|no-?deriv|^private|research (use )?only|no redistribution/i.test(licence))
    throw new Error(
      `${name} is under "${licence}", and what is made from it could not be shared in the library (library/LICENSES.md). Remove its takes.`,
    );
}
