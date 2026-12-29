// The library as it is kept: poses, rules and links, all under CC BY-SA 4.0 (library/LICENSES.md).
import fs from 'node:fs';
import { checkedPoses, type Entry, type Links, type Poses } from './library.ts';
import type { Rules } from './route.ts';

const HERE = new URL('library/', import.meta.url);
type File = 'poses.json' | 'rules.json' | 'links.json';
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
export const wholeLinks = (): Links => read('links.json', 'link') as Links;

/** Refuse a source whose terms what is made from it could not be given on under CC BY-SA 4.0: not for sale, not changed, or private. */
export function fits(licence: string, name: string): void {
  if (/\bNC\b|non-?commercial|\bND\b|no-?deriv|^private/i.test(licence))
    throw new Error(
      `${name} is under "${licence}", and the library is CC BY-SA 4.0, which cannot take it. Remove its takes.`,
    );
}
