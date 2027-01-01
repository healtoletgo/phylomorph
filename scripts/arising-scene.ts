// The compiled scene: the land's numbers, what stands there, and their .bin files. It takes some 3 s to work out, so
// it is kept until something it is made from changes. Nobody lists what that is: esbuild says which modules take part,
// and each file they read is noted, with a hash of what was in it, as it is read.
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { join, relative } from 'node:path';
import { deserialize, serialize } from 'node:v8';
import { gzipSync } from 'node:zlib';
import { bytesOf, clear, hashOf, keep, modulesOf, sealed, unsealed } from './arising-kept.ts';

export interface Compiled {
  /** bellstone-estuary.json's text */
  land: string;
  /** things.json's text */
  things: string;
  /** body.json's text: the body that any scene's people have (its numbers are in bins.body) */
  body: string;
  /** by the name of the file each is, gzipped (GitHub Pages sends a .bin as it is: mountains.js, unpacked) */
  bins: Record<string, Uint8Array>;
}

const LAND = 'src/arising/bellstone-estuary.json';
const OUT = 'docs/phylomorph/arising';
const KEPT = 'node_modules/.cache/arising-scene';
/** how many compiled scenes are kept, some 3 MB each: a few checkouts share the folder */
const MOST = 8;
const FROM = ['scripts/arising-land.ts', 'scripts/arising-things.ts', 'scripts/arising-body.ts'];

/** The code the scene is compiled by, and what else decides it but is no file it reads. */
async function codeHash(): Promise<string> {
  const modules = modulesOf(FROM).filter((name) => name !== LAND);
  // (of the kernel, only its grid takes part: arising-cover.ts)
  const kernel = await import(join(process.cwd(), OUT, 'arising.js'));
  kernel.initSync({ module: fs.readFileSync(`${OUT}/arising_bg.wasm`) });
  const others = ['scripts/arising-scene.ts', 'biome.json', 'package-lock.json'];
  return hashOf(
    process.version,
    JSON.stringify([...kernel.terrainLayout()]),
    ...[...modules, ...others].flatMap((name) => [name, fs.readFileSync(name)]),
  );
}

/** Run `work`, and say which of the project's files it read, each with the hash of what it was given. */
async function reading<T>(work: () => Promise<T>): Promise<{ made: T; read: Record<string, string> }> {
  const read: Record<string, string> = {};
  const plain = fs.readFileSync;
  const made = ['node_modules/', `${OUT}/`, LAND, '..', '/'];
  fs.readFileSync = ((file: fs.PathOrFileDescriptor, ...rest: [undefined]) => {
    const got = plain(file, ...rest);
    const name = typeof file === 'string' ? relative(process.cwd(), file) : '';
    if (name && !made.some((start) => name.startsWith(start))) read[name] ??= hashOf(plain(file));
    return got;
  }) as typeof fs.readFileSync;
  syncBuiltinESMExports();
  try {
    return { made: await work(), read };
  } finally {
    fs.readFileSync = plain;
    syncBuiltinESMExports();
  }
}

async function compile(): Promise<Compiled> {
  const { landText } = await import('./arising-land.ts');
  fs.writeFileSync(LAND, landText);
  const { things } = await import('./arising-things.ts'); // (it reads the land written above)
  const { json, bins } = await things();
  const { body } = await import('./arising-body.ts');
  const any = body();
  const packed = Object.entries({ ...bins, body: any.bin }).map(([name, bin]) => [name, gzipSync(bin)] as const);
  return {
    land: landText,
    things: JSON.stringify(json),
    body: JSON.stringify(any.shown),
    bins: Object.fromEntries(packed),
  };
}

/** The scene, as kept if it was made from the very same things; else compiled now, and kept. */
export async function compiledScene(): Promise<Compiled> {
  const code = await codeHash();
  const names = bytesOf(`${KEPT}/${code}.json`);
  if (names) {
    const now = (JSON.parse(names.toString()) as string[]).map((name) => [name, bytesOf(name)] as const);
    if (now.every(([, bytes]) => bytes)) {
      const file = `${hashOf(code, ...now.flatMap(([name, bytes]) => [name, hashOf(bytes as Buffer)]))}.scene`;
      const body = unsealed(`${KEPT}/${file}`);
      if (body) {
        const scene = deserialize(body) as Compiled;
        fs.writeFileSync(LAND, scene.land);
        return scene;
      }
    }
  }
  const { made, read } = await reading(compile);
  // (code that was changed meanwhile did not make this)
  if ((await codeHash()) !== code) return made;
  const files = Object.keys(read).sort();
  const body = serialize(made);
  const file = hashOf(code, ...files.flatMap((name) => [name, read[name] as string]));
  keep(KEPT, `${file}.scene`, sealed(body));
  keep(KEPT, `${code}.json`, Buffer.from(JSON.stringify(files)));
  clear(KEPT, ['.scene', '.json'], MOST);
  return made;
}
