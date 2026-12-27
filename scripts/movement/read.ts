// Read the files of a source into takes, several at once. A file that cannot be read is named with its reason, the others go on, and
// the command fails.
import { fork } from 'node:child_process';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { kept } from './kept.ts';
import { LAYOUTS } from './layouts.ts';
import { takeOfBvh } from './read-bvh.ts';
import { DATABASES } from './sources.ts';
import { believable, type Take } from './take.ts';

const AT_ONCE = 4;
const SELF = fileURLToPath(import.meta.url);

interface Reader {
  /** the names of the takes there are */
  names: () => string[];
  read: (name: string) => Take;
}
function cmu(): Reader {
  const { page, licence, credit, files } = DATABASES.cmu;
  const index = fs.readFileSync(kept('cmu', 'index.txt'), 'utf8');
  const says = new Map([...index.matchAll(/^(\d+_\d+)\s+(.+?)\s*$/gm)].map(([, id, words]) => [id, words]));
  return {
    names: () => files.map((file) => file.name).filter((name) => name.endsWith('.bvh')),
    read(name) {
      const id = name.replace('.bvh', '');
      return takeOfBvh(fs.readFileSync(kept('cmu', name)), LAYOUTS.cmu, {
        ...{ name: `cmu ${id}`, person: `cmu ${id.split('_')[0]}`, says: says.get(id) ?? '' },
        source: { url: page, licence, credit },
      });
    },
  };
}
const READERS: Record<string, () => Reader> = { cmu };
export const takeFile = (source: string, name: string): string =>
  kept('takes', source, `${name.replace(/\.\w+$/, '').replaceAll('/', ' ')}.json`);

export async function readAll(sources: string[]): Promise<void> {
  if (!sources.length) throw new Error(`read what? Write one or more of ${Object.keys(READERS).join(', ')}.`);
  for (const source of sources) {
    const reader = READERS[source];
    if (!reader)
      throw new Error(`Nothing reads "${source}" yet. These can be read: ${Object.keys(READERS).join(', ')}.`);
    fs.mkdirSync(kept('takes', source), { recursive: true });
    const names = reader().names();
    const ended = await Promise.all(
      Array.from(
        { length: AT_ONCE },
        (_, part) =>
          new Promise<number>((done, fail) => {
            const run = fork(SELF, [source, String(part)], { stdio: 'inherit' });
            run.on('error', fail);
            run.on('close', (code) => done(code ?? 1));
          }),
      ),
    );
    if (ended.some(Boolean)) throw new Error(`Some of ${source} could not be read. Each is named above.`);
    process.stdout.write(`${source}: ${names.length} takes\n`);
  }
}
if (process.argv[1] === SELF) {
  const [source, part] = process.argv.slice(2) as [string, string];
  const reader = (READERS[source] as () => Reader)();
  for (const [i, name] of reader.names().entries()) {
    if (i % AT_ONCE !== Number(part)) continue;
    try {
      const to = takeFile(source, name);
      const { take, out } = believable(reader.read(name));
      for (const [what, frames] of out)
        process.stdout.write(`${take.name}: ${what} not believed in ${frames} of ${take.times.length} frames\n`);
      fs.writeFileSync(
        `${to}.part`,
        JSON.stringify(take, (_, x) => (typeof x === 'number' ? Math.round(x * 1e5) / 1e5 : x)),
      );
      fs.renameSync(`${to}.part`, to);
    } catch (error) {
      process.stderr.write(`${source} ${name}: ${error instanceof Error ? error.message : String(error)}\n`);
      process.exitCode = 1;
    }
  }
}
