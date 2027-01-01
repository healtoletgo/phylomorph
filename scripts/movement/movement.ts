// The movement library's one command (meta/design/movement-library.md).
import { fetchAll } from './fetch.ts';
import { generateAll } from './generate.ts';
import { indexAll } from './index.ts';
import { learnAll } from './learn.ts';
import { linkAll } from './link.ts';
import { readAll } from './read.ts';
import { show } from './show.ts';
import { DATABASES, type Database } from './sources.ts';

const databases: Record<string, Database> = DATABASES;
const VERBS: Record<string, { does: string; run: (words: string[]) => Promise<void> }> = {
  fetch: {
    does: `fetch a source's files: ${Object.keys(databases).join(', ')}`,
    async run(words) {
      if (!words.length) throw new Error(`fetch what? Write one or more of ${Object.keys(databases).join(', ')}.`);
      for (const id of words)
        if (!databases[id]) throw new Error(`No source is "${id}". They are ${Object.keys(databases).join(', ')}.`);
      for (const id of words) await fetchAll(id, databases[id] as Database);
    },
  },
  read: {
    does: 'read a source’s files into takes: cmu, stances, umons, kyokushin, videos, hold, accad, mpi, korean, style, beat, signs, still',
    run: readAll,
  },
  index: {
    does: 'find the poses that the takes share, and write the library',
    run: indexAll,
  },
  learn: {
    does: 'learn from the takes how people move, and try it on people left out',
    run: learnAll,
  },
  link: {
    does: 'find which poses go well to which, after index and learn; or with a pack’s name, who was recorded going its links',
    run: linkAll,
  },
  generate: {
    does: 'have Kimodo go into each pose that has a way it is taught, and out of it, and keep the ways with nothing wrong; or with a pack’s name, go its links',
    run: generateAll,
  },
  show: {
    does: 'serve the library’s page to this machine: show [port] [lan]; with lan to your network, to look at only',
    run: show,
  },
};
const [verb, ...rest] = process.argv.slice(2);
const chosen = VERBS[verb ?? ''];
if (!chosen) {
  const list = Object.entries(VERBS).map(([name, { does }]) => `  ${name}  ${does}`);
  process.stderr.write(
    `${verb ? `No verb is "${verb}". ` : ''}node scripts/movement/movement.ts\n${list.join('\n')}\n`,
  );
  process.exitCode = 1;
} else
  await chosen.run(rest).catch((error: unknown) => {
    process.stderr.write(`${error instanceof Error ? error.stack : String(error)}\n`);
    process.exitCode = 1;
  });
