// The compiled scene: the land's numbers, what stands there, and their .bin files. It takes some 3 s to work out, so
// it is kept until something it is made from changes. Nobody lists what that is: esbuild says which modules take part,
// and each file they read is noted, with a hash of what was in it, as it is read.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { join, relative } from 'node:path';
import { deserialize, serialize } from 'node:v8';
import { gzipSync } from 'node:zlib';
import { buildSync } from 'esbuild';

export interface Compiled {
  /** bellstone-estuary.json's text */
  land: string;
  /** things.json's text */
  things: string;
  /** by the name of the file each is, gzipped (GitHub Pages sends a .bin as it is: mountains.js, unpacked) */
  bins: Record<string, Uint8Array>;
}

const LAND = 'src/arising/bellstone-estuary.json';
const OUT = 'docs/phylomorph/arising';
const KEPT = 'node_modules/.cache/arising-scene';
/** how many compiled scenes are kept, some 3 MB each: a few checkouts share the folder */
const MOST = 8;
const FROM = ['scripts/arising-land.ts', 'scripts/arising-things.ts'];

const hashOf = (...parts: (string | Uint8Array)[]): string => {
  const hash = createHash('sha256');
  // (each with its length, so that no two lists of parts read alike)
  for (const part of parts) hash.update(`${part.length}:`).update(part);
  return hash.digest('hex');
};
/** a file's bytes, or nothing where there is no such file */
function bytesOf(file: string): Buffer | null {
  try {
    return fs.readFileSync(file);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
}

/** The code the scene is compiled by, and what else decides it but is no file it reads. */
async function codeHash(): Promise<string> {
  const { metafile } = buildSync({
    ...{ entryPoints: FROM, bundle: true, write: false, metafile: true, outdir: 'none', logLevel: 'error' },
    ...{ platform: 'node', format: 'esm', packages: 'external' },
  });
  const modules = Object.keys(metafile.inputs).filter((name) => name !== LAND);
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
  const packed = Object.entries(bins).map(([name, bin]) => [name, gzipSync(bin)] as const);
  return { land: landText, things: JSON.stringify(json), bins: Object.fromEntries(packed) };
}

/** Whole or not at all: two builds may run at once. */
function keep(name: string, bytes: Uint8Array): void {
  fs.mkdirSync(KEPT, { recursive: true });
  fs.writeFileSync(`${KEPT}/${name}.${process.pid}`, bytes);
  fs.renameSync(`${KEPT}/${name}.${process.pid}`, `${KEPT}/${name}`);
}
/** Only the newest of each kind stay. */
function clear(): void {
  // (another build may have taken one away in between)
  const age = (name: string) => fs.statSync(`${KEPT}/${name}`, { throwIfNoEntry: false })?.mtimeMs ?? 0;
  for (const kind of ['.scene', '.json']) {
    const kept = fs.readdirSync(KEPT).filter((name) => name.endsWith(kind));
    const old = kept.map((name) => ({ name, at: age(name) })).sort((one, other) => other.at - one.at);
    for (const { name } of old.slice(MOST)) fs.rmSync(`${KEPT}/${name}`, { force: true });
  }
}

/** The scene, as kept if it was made from the very same things; else compiled now, and kept. */
export async function compiledScene(): Promise<Compiled> {
  const code = await codeHash();
  const names = bytesOf(`${KEPT}/${code}.json`);
  if (names) {
    const now = (JSON.parse(names.toString()) as string[]).map((name) => [name, bytesOf(name)] as const);
    if (now.every(([, bytes]) => bytes)) {
      const file = `${hashOf(code, ...now.flatMap(([name, bytes]) => [name, hashOf(bytes as Buffer)]))}.scene`;
      const kept = bytesOf(`${KEPT}/${file}`);
      if (kept) {
        const body = kept.subarray(64);
        if (kept.subarray(0, 64).toString() !== hashOf(body))
          throw new Error(`${KEPT}/${file} is damaged. Delete it, and the scene is compiled again.`);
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
  keep(`${file}.scene`, Buffer.concat([Buffer.from(hashOf(body)), body]));
  keep(`${code}.json`, Buffer.from(JSON.stringify(files)));
  clear();
  return made;
}
