// What a build has worked out, kept beside the packages until something it was made from changes.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { buildSync } from 'esbuild';

export const hashOf = (...parts: (string | Uint8Array)[]): string => {
  const hash = createHash('sha256');
  // (each with its length, so that no two lists of parts read alike)
  for (const part of parts) hash.update(`${part.length}:`).update(part);
  return hash.digest('hex');
};
/** a file's bytes, or nothing where there is no such file */
export function bytesOf(file: string): Buffer | null {
  try {
    return fs.readFileSync(file);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
}
/** every module of the project that takes part in these */
export function modulesOf(entryPoints: string[]): string[] {
  const { metafile } = buildSync({
    ...{ entryPoints, bundle: true, write: false, metafile: true, outdir: 'none', logLevel: 'error' },
    ...{ platform: 'node', format: 'esm', packages: 'external' },
  });
  return Object.keys(metafile.inputs);
}
/** Whole or not at all: two builds may run at once. */
export function keep(folder: string, name: string, bytes: Uint8Array): void {
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(`${folder}/${name}.${process.pid}`, bytes);
  fs.renameSync(`${folder}/${name}.${process.pid}`, `${folder}/${name}`);
}
/** bytes with their own hash before them */
export const sealed = (body: Uint8Array): Buffer => Buffer.concat([Buffer.from(hashOf(body)), body]);
/** what was sealed in a kept file, or nothing where there is none; a damaged one is refused by name */
export function unsealed(file: string): Buffer | null {
  const kept = bytesOf(file);
  if (!kept) return null;
  const body = kept.subarray(64);
  if (kept.subarray(0, 64).toString() !== hashOf(body))
    throw new Error(`${file} is damaged. Delete it, and it is made again.`);
  return body;
}
/** Only the newest of each kind stay. */
export function clear(folder: string, kinds: string[], most: number): void {
  // (another build may have taken one away in between)
  const age = (name: string) => fs.statSync(`${folder}/${name}`, { throwIfNoEntry: false })?.mtimeMs ?? 0;
  for (const kind of kinds) {
    const kept = fs.readdirSync(folder).filter((name) => name.endsWith(kind));
    const old = kept.map((name) => ({ name, at: age(name) })).sort((one, other) => other.at - one.at);
    for (const { name } of old.slice(most)) fs.rmSync(`${folder}/${name}`, { force: true });
  }
}
