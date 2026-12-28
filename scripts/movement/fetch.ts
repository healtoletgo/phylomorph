// Fetch the files of a source, and hold them to what they should be. A fetch that was cut off goes on from where it was.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { kept } from './kept.ts';
import type { Database, File } from './sources.ts';

const SUMS = new URL('fetched.json', import.meta.url);
type Sums = Record<string, string>;
const readSums = (): Sums => (fs.existsSync(SUMS) ? (JSON.parse(fs.readFileSync(SUMS, 'utf8')) as Sums) : {});

async function sums(file: string): Promise<{ md5: string; sha1: string; sha256: string }> {
  const [md5, sha1, sha256] = [createHash('md5'), createHash('sha1'), createHash('sha256')];
  for await (const chunk of fs.createReadStream(file, { highWaterMark: 1 << 20 })) {
    md5.update(chunk as Buffer);
    sha1.update(chunk as Buffer);
    sha256.update(chunk as Buffer);
  }
  return { md5: md5.digest('hex'), sha1: sha1.digest('hex'), sha256: sha256.digest('hex') };
}
const curl = (url: string, to: string): Promise<void> =>
  new Promise((done, fail) => {
    const run = spawn(
      'curl',
      [
        '-fL',
        '-sS',
        '-A',
        'movement-research/1.0',
        '--retry',
        '4',
        '--connect-timeout',
        '20',
        '-C',
        '-',
        '-o',
        to,
        url,
      ],
      {
        stdio: ['ignore', 'inherit', 'inherit'],
      },
    );
    run.on('error', fail);
    run.on('close', (code) => (code ? fail(new Error(`curl ended with ${code} fetching ${url}`)) : done()));
  });

/** One file: true if it was fetched now, false if it was already here and whole. */
async function one(id: string, file: File): Promise<{ name: string; sha256: string; now: boolean }> {
  const to = kept(id, file.name);
  const now = !fs.existsSync(to);
  if (now) {
    await curl(file.url, `${to}.part`);
    fs.renameSync(`${to}.part`, to);
  }
  const size: number = fs.statSync(to).size;
  if (file.bytes !== undefined && size !== file.bytes)
    throw new Error(`${to} is ${size} bytes, and ${id} says ${file.bytes}. Move it away and fetch again.`);
  const sum = await sums(to);
  const known = readSums()[`${id}/${file.name}`];
  for (const kind of ['md5', 'sha1', 'sha256'] as const)
    if (file[kind] && sum[kind] !== file[kind])
      throw new Error(
        `${to} has ${kind.toUpperCase()} ${sum[kind]}, and ${id} says ${file[kind]}. Move it away and fetch again.`,
      );
  if (known && known !== sum.sha256)
    throw new Error(
      `${to} has SHA-256 ${sum.sha256}, and fetched.json says ${known}. The source changed, or the file did.`,
    );
  return { name: file.name, sha256: sum.sha256, now };
}
export async function fetchAll(id: string, database: Database): Promise<void> {
  fs.mkdirSync(kept(id), { recursive: true });
  const got: { name: string; sha256: string; now: boolean }[] = [];
  const left = [...database.files];
  // (a few at once, for the many small ones)
  const worker = async () => {
    for (let file = left.shift(); file; file = left.shift()) got.push(await one(id, file));
  };
  await Promise.all(Array.from({ length: 4 }, worker));
  const all = readSums();
  for (const { name, sha256 } of got) all[`${id}/${name}`] = sha256;
  const sorted = Object.fromEntries(Object.entries(all).sort(([a], [b]) => (a < b ? -1 : 1)));
  fs.writeFileSync(SUMS, `${JSON.stringify(sorted, null, 2)}\n`);
  process.stdout.write(`${id}: ${got.length} files whole, ${got.filter((x) => x.now).length} of them fetched now\n`);
}
