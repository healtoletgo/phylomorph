// How far Arising is from the vision (design/vision.ts), in numbers that can only be argued with by changing the work.
// meta/review.md says how a review uses them, and meta/vision-log.md keeps them from one review to the next.
//   npm run vision [-- --static | --try lines.form]
// --try adds the lines in a file to the estuary, and says whether the language and the build accept them: a reviewer's
// way to ask for something new. --static counts the source only (no browser, under a second). The rest opens the built
// page twice in a headless Chrome that has never seen it: npm run arising and npm run build first. Prints a table;
// exits 1 with the reason if anything could not be counted, since a missing number must never read as a good one.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { plantDrawn, rockDrawn, wordsDrawn } from '../src/arising/drawn.ts';
import { DiagError, evaluate, worldOf } from '../src/landfall/form/eval.ts';
import { meetings, type Things } from './arising-meetings.ts';
import { undrawnIn } from './arising-undrawn.ts';

type World = ReturnType<typeof worldOf>;

const root = new URL('../', import.meta.url).pathname;
const fail = (message: string): never => {
  process.stderr.write(`vision: ${message}\n`);
  return process.exit(1);
};
const [option, given, ...rest] = process.argv.slice(2);
if (
  rest.length > 0 ||
  ![undefined, '--static', '--try'].includes(option) ||
  (option === '--try') !== (given !== undefined)
)
  fail(
    `cannot read "${process.argv.slice(2).join(' ')}". ` +
      'Write instead: npm run vision, with nothing after it or with -- --static or -- --try lines.form',
  );

const text = (path: string): string => readFileSync(join(root, path), 'utf8');
const files = (folder: string, end: RegExp): string[] =>
  readdirSync(join(root, folder))
    .filter((f) => end.test(f))
    .map((f) => `${folder}/${f}`);
const lines = (source: string): number => source.split('\n').filter((l) => l.trim() !== '').length;

const ESTUARY = text('src/landfall/scenes/bellstone-estuary.form');
const PRELUDE = text('src/landfall/prelude.form');
/** what the language, and then the build, say against a scene; nothing when both take it. `also` sees its world */
const against = (source: string, also?: (world: World) => void): string | undefined => {
  try {
    const scene = evaluate(source, {}, PRELUDE);
    const world = worldOf(scene);
    if (world.notDrawn.length > 0) return `nothing draws ${world.notDrawn.join(', ')}`;
    if (world.stands.length > 1) return `only the first of ${world.stands.length} meadows is drawn`;
    const { refused } = undrawnIn(scene);
    if (refused.length > 0) return refused.join('\n');
    also?.(world);
    return undefined;
  } catch (e) {
    if (!(e instanceof DiagError)) throw e;
    return `${e.diag.message} ${e.diag.help}`;
  }
};

/** Says what stands in something else, as the build does, on the scene's own land. */
async function met(world: World): Promise<void> {
  const { cover } = await import('./arising-cover.ts');
  const { land } = await cover({ rocks: [], plants: [], looks: [], people: [], seeds: [], strokes: world.whitewater });
  const things = {
    plants: world.plants.map((one) => ({ ...plantDrawn(one), written: true })),
    words: world.words.map(wordsDrawn),
    rocks: world.rocks.map(rockDrawn),
  };
  for (const line of meetings(things as unknown as Things, land)) process.stdout.write(`${line}\n`);
}

if (option === '--try') {
  const file = resolve(given as string);
  if (!existsSync(file)) fail(`there is no file ${file}`);
  const wish = readFileSync(file, 'utf8');
  // what a wish defines for itself (let) goes before the scene; its parts go in the world, whose brace ends the file
  const inside = wish.search(/^part /m);
  const lets = inside < 0 ? wish : wish.slice(0, inside);
  const parts = inside < 0 ? '' : wish.slice(inside);
  let made: World | undefined;
  const no = against(`${lets}\n${ESTUARY.slice(0, ESTUARY.lastIndexOf('}'))}\n${parts}\n}`, (world) => {
    made = world;
  });
  if (no !== undefined || !made) fail(`refused: ${no}`);
  else await met(made);
  process.stdout.write('The words are accepted. Whether the picture shows them was not checked.\n');
  process.exit(0);
}

// ---- what the source says
const EVAL = 'src/landfall/form/eval.ts';
/** the names in one of the evaluator's own lists of kinds */
const listed = (path: string, name: string): string[] => {
  const found = new RegExp(`^(?:export )?const ${name}\\b[^=]*= (\\[.*?\\]|[[{][\\s\\S]*?^[\\]}])`, 'm').exec(
    text(path),
  );
  if (!found?.[1])
    return fail(`${path} has no list called ${name} any more. Say in scripts/vision.ts what took its place`);
  const inside = found[1].replace(/\/\/.*$/gm, '');
  const names = inside.startsWith('{') ? [...inside.matchAll(/(\w+):/g)] : [...inside.matchAll(/'(\w+)'/g)];
  if (names.length === 0) fail(`nothing could be read from ${name} in ${path}`);
  return names.map((m) => m[1] as string);
};
const known = new Set([...['THINGS', 'LEAVES', 'NAMED'].flatMap((name) => listed(EVAL, name))]);

const words = (source: string): number => source.replace(/\/\/.*$/gm, '').match(/"[^"]*"|[\w@°.%/]+/g)?.length ?? 0;

/** pairs nobody has prepared, always the same five, so that the count can rise only by the language allowing more */
const UNPREPARED = [
  ['ocean', 'stars'],
  ['ground', 'flowers'],
  ['sky', 'words { text = "home" }'],
  ['moon', 'ocean'],
  ['words { text = "rain" }', 'weather'],
];
const MENU = 'menu { name = "Becoming"; contents = [';
if (ESTUARY.split(MENU).length !== 2) fail(`the estuary has no single place that begins ${MENU}`);
const becomes = UNPREPARED.filter(
  ([from, to]) =>
    against(ESTUARY.replace(MENU, `${MENU}becoming { name = "probe"; from = ${from}; to = ${to} },`)) === undefined,
).length;
const whole = against(ESTUARY);
if (whole !== undefined) fail(`the estuary itself is refused: ${whole}`);

const byHand =
  files('src/arising', /\.js$/).reduce((sum, path) => {
    const programs = [...text(path).matchAll(/\/\* wgsl \*\/\s*`([\s\S]*?)`/g)];
    return sum + programs.reduce((n, m) => n + lines(m[1] as string), 0);
  }, 0) + files('crates/arising/src', /\.wgsl$/).reduce((sum, path) => sum + lines(text(path)), 0);
if (byHand === 0) fail('the graphics programs could not be read');

const rows: [idea: string, what: string, value: string, better: string][] = [
  ['3', 'pairs nobody prepared that the language accepts', `${becomes} of ${UNPREPARED.length}`, 'all'],
  ['4', 'words that say the estuary, and its library', `${words(ESTUARY)} + ${words(PRELUDE)}`, 'fewer, for as much'],
  ['5', "names of things in four of the evaluator's lists (a floor)", String(known.size), '0'],
  [
    '5',
    'lines of the evaluator and parser',
    String(files('src/landfall/form', /\.ts$/).reduce((n, path) => n + lines(text(path)), 0)),
    'fewer',
  ],
  ['5', 'graphics lines written by hand (.wgsl, and in .js)', String(byHand), 'fewer: said in the language'],
];

// ---- what the built page does
type Seen = { opened: string; programs: number; bytes: number; drawn: number };
/** runs before the page: counts the graphics programs built and the pictures drawn */
const count = (reduced: boolean): string => `
  window.seen = { programs: 0, drawn: 0 };
  for (const kind of ['Render', 'Compute']) for (const end of ['', 'Async']) {
    const name = 'create' + kind + 'Pipeline' + end;
    const was = GPUDevice.prototype[name];
    GPUDevice.prototype[name] = function (...a) { window.seen.programs++; return was.apply(this, a); };
  }
  // (a page asks its canvas for a new texture once for each picture it shows)
  const next = GPUCanvasContext.prototype.getCurrentTexture;
  GPUCanvasContext.prototype.getCurrentTexture = function (...a) { window.seen.drawn++; return next.apply(this, a); };
  if (${reduced}) {
    const ask = window.matchMedia.bind(window);
    window.matchMedia = (q) => ask(/prefers-reduced-motion:\\s*reduce/.test(q) ? 'all' : q);
  }`;
const watch = `
  const opened = () => window.arisingMessages?.find((m) => m.label.startsWith('Opened: '))?.label;
  for (const from = performance.now(); !opened(); await new Promise((r) => setTimeout(r, 50)))
    if (performance.now() - from > 25000) throw new Error('the scene had not opened after 25 s');
  await new Promise((r) => setTimeout(r, 2000));
  if (!document.getElementById('problems').hidden)
    throw new Error('the page reported a problem: ' + window.arisingMessages.map((m) => m.label).join('; '));
  const before = window.seen.drawn;
  await new Promise((r) => setTimeout(r, 3000));
  const bytes = performance.getEntriesByType('resource').reduce((n, e) => n + e.encodedBodySize, 0);
  return { opened: opened(), programs: window.seen.programs, bytes, drawn: (window.seen.drawn - before) / 3 };`;

if (option !== '--static') {
  if (!existsSync(join(root, 'docs/phylomorph/arising/host.js')))
    fail('Arising is not built. Run npm run arising, then npm run build, or count the source only with --static');
  const dir = mkdtempSync(join(tmpdir(), 'vision-'));
  process.on('exit', () => rmSync(dir, { recursive: true, force: true }));
  const open = (reduced: boolean): Seen => {
    const result = join(dir, `${reduced}.json`);
    const shot = spawnSync(
      process.execPath,
      [
        ...[join(root, 'scripts/shot.ts'), 'arising/index.html?eye', '--pre', count(reduced), '--js', watch],
        ...['--result', result, '--out', join(dir, `${reduced}.png`), '--size', '1200x800', '--timeout', '45000'],
      ],
      { encoding: 'utf8' },
    );
    if (shot.status !== 0 || !existsSync(result))
      return fail(`the page could not be measured (shot exit ${shot.status}):\n${shot.stderr}`);
    return JSON.parse(readFileSync(result, 'utf8')) as Seen;
  };
  const moving = open(false);
  const still = open(true);
  const opening = /everything after ([\d.]+ s)/.exec(moving.opened)?.[1] ?? fail(`no time in "${moving.opened}"`);
  const size = (bytes: number): string => `${(bytes / 1e6).toFixed(1)} MB`;
  rows.push(
    ['6', 'opening it here, from disk, until everything stands', opening, 'instant'],
    ['6', 'graphics programs built at each opening', String(moving.programs), 'a few, for any scene'],
    ['6', 'loaded to open it', size(moving.bytes), 'less'],
    ['6', 'pictures drawn when nobody touches it', `${moving.drawn.toFixed(0)} a second`, 'only when something moves'],
    ['6', 'the same, with motion reduced', `${still.drawn.toFixed(1)} a second`, '0'],
  );
}

const wide = (i: 1 | 2) => Math.max(...rows.map((r) => r[i].length));
for (const [idea, what, value, better] of rows)
  process.stdout.write(`${idea}  ${what.padEnd(wide(1))}  ${value.padStart(wide(2))}   better: ${better}\n`);
