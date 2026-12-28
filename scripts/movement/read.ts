// Read the files of a source into takes, several at once. A file that cannot be read is named with its reason, the others go on, and
// the command fails.
import { execFileSync, fork } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { AT_ONCE } from './at-once.ts';
import { kept } from './kept.ts';
import { LAYOUTS, type Layout, MARKS } from './layouts.ts';
import { takeOfBvh } from './read-bvh.ts';
import { takesOfC3d } from './read-c3d.ts';
import { takeOfCsv } from './read-csv.ts';
import { takeOfSign } from './read-signs.ts';
import { takeOfStill } from './read-still.ts';
import { middleOf, styleSays } from './read-style.ts';
import { takeOfTalk, talkSays } from './read-talk.ts';
import { takeOfVideo } from './read-video.ts';
import { accadSays, acted, holdSays } from './says.ts';
import { DATABASES } from './sources.ts';
import { believable, type Source, type Take } from './take.ts';
import { wholeIn } from './zip.ts';

const SELF = fileURLToPath(import.meta.url);

type Read = { name: string; take?: Take; error?: Error };
interface Reader {
  /** one at a time: it uses the graphics chip, which is shared */
  alone?: true;
  /** the names of the takes there are */
  names: () => string[];
  read: (names: string[]) => AsyncIterable<Read> | Iterable<Read>;
}
const sumOf = (source: string, name: string): string => {
  const sum = (JSON.parse(fs.readFileSync(new URL('fetched.json', import.meta.url), 'utf8')) as Record<string, string>)[
    `${source}/${name}`
  ];
  if (!sum) throw new Error(`${source}/${name} is not fetched. Run movement.ts fetch ${source}.`);
  return sum;
};
/** the files in a zip, without what a Mac adds */
const inside = (zip: string): string[] =>
  execFileSync('unzip', ['-Z1', zip], { encoding: 'utf8', maxBuffer: 1 << 28 })
    .split('\n')
    .filter((name) => name && !name.endsWith('/') && !name.includes('__MACOSX'));
function cmu(): Reader {
  const { page, licence, credit, files } = DATABASES.cmu;
  const index = fs.readFileSync(kept('cmu', 'index.txt'), 'utf8');
  const says = new Map([...index.matchAll(/^(\d+_\d+)\s+(.+?)\s*$/gm)].map(([, id, words]) => [id, words]));
  return {
    names: () => files.map((file) => file.name).filter((name) => name.endsWith('.bvh')),
    *read(names) {
      for (const name of names) {
        const id = name.replace('.bvh', '');
        try {
          const take = takeOfBvh(fs.readFileSync(kept('cmu', name)), LAYOUTS.cmu, {
            ...{ name: `cmu ${id}`, person: `cmu ${id.split('_')[0]}`, says: says.get(id) ?? '' },
            source: { url: page, licence, credit },
          });
          yield { name, take };
        } catch (error) {
          yield { name, error: error as Error };
        }
      }
    },
  };
}
/** takes of BVH files, one at a time */
function* bvhTakes(
  names: readonly string[],
  layout: Layout | ((text: string) => Layout),
  bytes: (name: string) => Buffer,
  about: (name: string) => { name: string; person: string; says: string; source: Omit<Source, 'sha256'> },
): Generator<Read> {
  for (const name of names)
    try {
      const file = bytes(name);
      const own = typeof layout === 'function' ? layout(file.toString('utf8')) : layout;
      yield { name, take: takeOfBvh(file, own, about(name)) };
    } catch (error) {
      yield { name, error: error as Error };
    }
}
function hold(): Reader {
  const { page, licence, credit, files } = DATABASES.hold;
  return {
    names: () => files.map((file) => file.name),
    read: (names) =>
      bvhTakes(
        names,
        (text) => (text.includes('LeftHandIndex1') ? LAYOUTS.holdFingers : LAYOUTS.hold),
        (name) => fs.readFileSync(kept('hold', name)),
        (file) => {
          const name = file.replace('.bvh', '');
          return { name: `hold ${name}`, person: 'hold', says: holdSays(name), source: { url: page, licence, credit } };
        },
      ),
  };
}
/** takes made one at a time, each file by itself */
function each(names: () => string[], one: (name: string) => Take): Reader {
  return {
    names,
    *read(mine) {
      for (const name of mine)
        try {
          yield { name, take: one(name) };
        } catch (error) {
          yield { name, error: error as Error };
        }
    },
  };
}
function beat(): Reader {
  const { page, licence, credit, files } = DATABASES.beat;
  return each(
    () => files.map((file) => file.name).filter((name) => name.endsWith('.bvh')),
    (file) => {
      const name = file.replace('.bvh', '');
      return takeOfTalk(fs.readFileSync(kept('beat', file)), fs.readFileSync(kept('beat', `${name}.json`), 'utf8'), {
        ...{ name: `beat ${name}`, person: `beat ${name.split('_')[0]}`, says: talkSays(name) },
        source: { url: page, licence, credit },
      });
    },
  );
}
/** of the words so many are taken, evenly through them, and every letter and number */
const WORDS = 300;
function signs(): Reader {
  const { page, licence, credit } = DATABASES.signs;
  const zip = kept('signs', 'signs.zip');
  const all = inside(zip).filter((name) => name.endsWith('.json'));
  const letters = all.filter((name) => name.includes('/Fingerspelling/'));
  const words = all.filter((name) => !letters.includes(name));
  const some = words.filter((_, i) => i % Math.ceil(words.length / WORDS) === 0);
  const saysOf = (name: string): string =>
    path
      .basename(name, '.json')
      .replace(/^SG ASL /, '')
      .replace(/ \d{4}-\d+-\d+ .*$/, '');
  return each(
    () => [...letters, ...some],
    (file) => {
      const kind = letters.includes(file) ? 'spells' : 'signs';
      return takeOfSign(execFileSync('unzip', ['-p', zip, file.replace(/[[\]*?]/g, '\\$&')], { maxBuffer: 1 << 28 }), {
        ...{ name: `signs ${path.basename(file, '.json').replace(' No Mesh Mixamo', '')}`, person: 'signs' },
        ...{ says: `${kind} “${saysOf(file)}” in American Sign Language`, source: { url: page, licence, credit } },
      });
    },
  );
}
function still(): Reader {
  const { page, licence, credit } = DATABASES.still;
  const zip = kept('still', 'HpSp.zip');
  return each(
    () => inside(zip).filter((name) => /mocap_data\/S\d+ (headphones|speakers)\d+\.tsv$/.test(name)),
    (file) => {
      const name = path.basename(file, '.tsv');
      return takeOfStill(execFileSync('unzip', ['-p', zip, file], { encoding: 'utf8', maxBuffer: 1 << 28 }), {
        ...{ name: `still ${name}`, person: `still ${name.split(' ')[0]}`, says: 'stands and listens to music' },
        source: { url: page, licence, credit, sha256: sumOf('still', 'HpSp.zip') },
      });
    },
  );
}
function accad(): Reader {
  const { page, licence, credit, files } = DATABASES.accad;
  const zipOf = new Map(
    files.flatMap(({ name: zip }) =>
      inside(kept('accad', zip))
        .filter((name) => name.endsWith('.bvh'))
        .map((name) => [name, kept('accad', zip)] as const),
    ),
  );
  return {
    names: () => [...zipOf.keys()],
    read: (names) =>
      bvhTakes(
        names,
        LAYOUTS.accad,
        (name) => execFileSync('unzip', ['-p', zipOf.get(name) as string, name], { maxBuffer: 1 << 28 }),
        (file) => {
          const name = path.basename(file, '.bvh');
          const person = `accad ${name.split('_')[0]}`;
          return { name: `accad ${name}`, person, says: accadSays(name), source: { url: page, licence, credit } };
        },
      ),
  };
}
/** what each number at the end of a name is, by the source's page */
const FEELINGS = ['happy', 'sad', 'surprised', 'angry', 'disgust', 'fearful', 'neutral'];
function korean(): Reader {
  const { page, licence, credit } = DATABASES.korean;
  const zip = kept('korean', 'motion.zip');
  return {
    // (`person_block_trial_feeling.csv`: the first trial of each of the four blocks, so everybody and all they act, a fifth as often)
    names: () => inside(zip).filter((name) => /(^|\/)\d+_\d_1_[1-7]\.csv$/.test(name) && !name.includes('__MACOSX')),
    read: function* (names) {
      for (const name of names)
        try {
          const own = path.basename(name, '.csv');
          const [person, , , feeling] = own.split('_');
          const about = {
            ...{
              name: `korean ${own}`,
              person: `korean ${person}`,
              says: acted(FEELINGS[Number(feeling) - 1] as string),
            },
            source: { url: page, licence, credit },
          };
          yield { name, take: takeOfCsv(execFileSync('unzip', ['-p', zip, name], { maxBuffer: 1 << 26 }), about) };
        } catch (error) {
          yield { name, error: error as Error };
        }
    },
  };
}
function style(): Reader {
  const { page, licence, credit } = DATABASES.style;
  const zip = kept('style', '100STYLE.zip');
  return {
    names: () => inside(zip).filter((name) => /_(ID|FW)\.bvh$/.test(name) && !name.includes('__MACOSX')),
    read: function* (names) {
      const read = bvhTakes(
        names,
        LAYOUTS.style,
        (name) => execFileSync('unzip', ['-p', zip, name], { maxBuffer: 1 << 28 }),
        (file) => {
          const name = path.basename(file, '.bvh');
          return {
            name: `style ${name}`,
            person: 'style',
            says: styleSays(name),
            source: { url: page, licence, credit },
          };
        },
      );
      for (const one of read)
        try {
          yield one.take ? { name: one.name, take: middleOf(one.take) } : one;
        } catch (error) {
          yield { name: one.name, error: error as Error };
        }
    },
  };
}
function mpi(): Reader {
  const { page, licence, credit } = DATABASES.mpi;
  const { files, broken } = wholeIn(fs.readFileSync(kept('mpi', 'bvh.zip')));
  return {
    names: () => {
      if (broken) process.stdout.write(`mpi: its zip breaks off in ${broken}, and what is before that is read\n`);
      return [...files.keys()].filter((name) => name.endsWith('.bvh'));
    },
    read: (names) =>
      bvhTakes(
        names,
        LAYOUTS.mpi,
        (name) => files.get(name) as Buffer,
        (file) => {
          const name = path.basename(file, '.bvh');
          const feeling = /anger|fear|joy|pride|sadness|surprise|relief|disgust|shame|amusement|neutral/i.exec(
            name,
          )?.[0];
          if (!feeling) throw new Error(`${name} does not name its feeling as the others do.`);
          const says = `${acted(feeling)}${name.includes('_ftf_') ? ', telling a story' : ''}`;
          return {
            name: `mpi ${name}`,
            person: `mpi ${name.split('_')[0]}`,
            says,
            source: { url: page, licence, credit },
          };
        },
      ),
  };
}
const STANCE: Record<string, string> = {
  ZEN: 'zenkutsu-dachi',
  KUK: 'kokutsu-dachi',
  KOK: 'kokutsu-dachi',
  KIB: 'kiba-dachi',
};
function stances(): Reader {
  const { page, licence, credit } = DATABASES.stances;
  const file = 'KDS_kinematic_raw_c3d.zip';
  const zip = kept('stances', file);
  const source = { url: page, licence, credit, sha256: sumOf('stances', file) };
  return {
    // (many trials are in the zip twice, in their own folder and in one of all)
    names: () => [
      ...new Map(
        inside(zip)
          .filter((name) => name.endsWith('_pose_filt_0.c3d'))
          .map((name) => [path.basename(name), name]),
      ).values(),
    ],
    read: (names) =>
      takesOfC3d(zip, names, MARKS.theia, (name) => {
        const [who, base, trial] = path.basename(name).split('_') as [string, string, string];
        const stance = STANCE[base];
        const says = stance ? `${stance}, gyaku-tsuki (reverse punch)` : 'standing still, for reference';
        return { name: `stances ${who} ${base} ${trial}`, person: `stances ${who}`, says, source };
      }),
  };
}
function umons(): Reader {
  const { page, licence, credit } = DATABASES.umons;
  const file = 'Segmented_C3D.zip';
  const zip = kept('umons', file);
  const source = { url: page, licence, credit, sha256: sumOf('umons', file) };
  return {
    names: () => inside(zip).filter((name) => name.endsWith('.c3d')),
    read: (names) =>
      takesOfC3d(zip, names, MARKS.umons, (name) => {
        const [, who, , , what, way] = /P(\d+)T(\d+)C(\d+)G(\d+)D(\d+)S\d+/.exec(name) ?? [];
        if (!what) throw new Error(`${name} is not named by person, take, class and technique as its database says.`);
        // (it numbers its techniques and does not name them)
        const says = `tai chi, technique ${Number(what)} of 13, way ${Number(way)}`;
        return { name: `umons ${path.basename(name, '.c3d')}`, person: `umons ${who}`, says, source };
      }),
  };
}
/** three files that their makers say are named wrongly, and what they are (its page, 2 March 2023) */
const MISNAMED: Record<string, string> = {
  'B0388-S05-E01-T02': 'B0388-S05-E02-T01',
  'B0388-S05-E02-T01': 'B0388-S05-E01-T02',
  'B0396-S03-E02-T01': 'B0396-S03-E01-T03',
};
function kyokushin(): Reader {
  const { page, licence, credit } = DATABASES.kyokushin;
  const file = 'Karate.zip';
  const zip = kept('kyokushin', file);
  const source = { url: page, licence, credit, sha256: sumOf('kyokushin', file) };
  return {
    names: () => inside(zip).filter((name) => name.endsWith('.c3d')),
    read: (names) =>
      takesOfC3d(zip, names, MARKS.gait, (name) => {
        const given = /B\d+-S\d+-E\d+-T\d+/.exec(path.basename(name))?.[0];
        if (!given) throw new Error(`${name} is not named by person, set, exercise and try as its database says.`);
        const id = MISNAMED[given] ?? given;
        const [who, set, exercise] = id.split('-') as [string, string, string];
        const says = `Kyokushin karate, punches and kicks (${set}, ${exercise})`;
        return { name: `kyokushin ${id}`, person: `kyokushin ${who}`, says, source };
      }),
  };
}
function videos(): Reader {
  const files = DATABASES.videos.files.filter((file) => file.own);
  const model = kept('videos', 'pose_landmarker_heavy.task');
  return {
    alone: true,
    names: () => files.map((file) => file.name),
    *read(names) {
      for (const file of files) {
        const { name, own } = file;
        if (!own || !names.includes(name)) continue;
        try {
          const { page, licence, credit, person, says } = own;
          const source = { url: page, licence, credit, sha256: sumOf('videos', name) };
          const about = { name: `videos ${name.replace(/\.\w+$/, '')}`, person: `videos ${person}`, says, source };
          yield { name, take: takeOfVideo(model, kept('videos', name), about) };
        } catch (error) {
          yield { name, error: error as Error };
        }
      }
    },
  };
}
const READERS: Record<string, () => Reader> = {
  ...{ cmu, stances, umons, kyokushin, videos, hold, accad, mpi, korean, style, beat, signs, still },
};
export const takeFile = (source: string, name: string): string =>
  kept('takes', source, `${name.replace(/\.\w+$/, '').replaceAll('/', ' ')}.json`);

export async function readAll(sources: string[]): Promise<void> {
  if (!sources.length) throw new Error(`read what? Write one or more of ${Object.keys(READERS).join(', ')}.`);
  for (const asked of sources) {
    // (a source, or some of it: `videos/Alex` is those of its files with that in their names)
    const [source, only = ''] = asked.split('/') as [string, string?];
    const reader = READERS[source];
    if (!reader)
      throw new Error(`Nothing reads "${source}" yet. These can be read: ${Object.keys(READERS).join(', ')}.`);
    fs.mkdirSync(kept('takes', source), { recursive: true });
    const { alone, names: namesOf } = reader();
    const names = namesOf().filter((name) => name.includes(only));
    if (!names.length) throw new Error(`Nothing in ${source} has "${only}" in its name.`);
    const parts = alone ? 1 : AT_ONCE;
    const ended = await Promise.all(
      Array.from(
        { length: parts },
        (_, part) =>
          new Promise<number>((done, fail) => {
            const run = fork(SELF, [source, String(part), String(parts), only], { stdio: 'inherit' });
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
  const [source, part, parts, only] = process.argv.slice(2) as [string, string, string, string];
  const reader = (READERS[source] as () => Reader)();
  const mine = reader
    .names()
    .filter((name) => name.includes(only))
    .filter((_, i) => i % Number(parts) === Number(part));
  for await (const { name, take: whole, error } of reader.read(mine)) {
    if (!whole) {
      process.stderr.write(`${source} ${name}: ${error?.message}\n`);
      process.exitCode = 1;
      continue;
    }
    const to = takeFile(source, path.basename(name));
    const { take, out } = believable(whole);
    for (const [what, frames] of out)
      process.stdout.write(`${take.name}: ${what} not believed in ${frames} of ${take.times.length} frames\n`);
    const short = (_: string, x: unknown) => (typeof x === 'number' ? Math.round(x * 1e5) / 1e5 : x);
    fs.writeFileSync(`${to}.part`, JSON.stringify(take, short));
    fs.renameSync(`${to}.part`, to);
  }
}
