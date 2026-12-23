// The Eye's benchmark on this desktop: opens the built page through shot.ts, runs the page's own benchmark (measured
// in src/arising/eye-test.js; nothing is measured here) and prints the report its Copy report button copies.
//   npm run bench [-- --size 1179x2013]
// The size is the canvas in pixels; the default is Shawn's iPhone's. Build first: npm run arising, then npm run build.
// What the page and Chrome complain of goes to stderr as it comes. Exit 1, with the reason, when the page is not built
// or has an error, when the run fails, times out or is stopped, when a row has no GPU time, and when a correctness
// probe finds the wrong owner. Over the page's own time budget, or with its probes skipped, it warns.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PAGE = 'docs/phylomorph/arising';
const TIMEOUT = 90_000; // the page's budget is 30 s; the rest is for loading and a slow machine

const say = (message: string): void => {
  process.stderr.write(`bench: ${message}\n`);
};
const fail = (message: string): never => {
  say(message);
  return process.exit(1);
};

const [option, given, ...rest] = process.argv.slice(2);
if (option !== undefined && (option !== '--size' || rest.length > 0))
  fail(`cannot read "${process.argv.slice(2).join(' ')}". Write instead: npm run bench -- --size 1179x2013`);
const size = option === undefined ? '1179x2013' : (given ?? '');
if (!/^[1-9]\d*x[1-9]\d*$/.test(size))
  fail(`--size is "${size}". Write instead: WIDTHxHEIGHT in whole pixels, such as 1179x2013`);

const root = new URL('../', import.meta.url).pathname;
for (const file of ['index.html', 'eye-test.js', 'arising_bg.wasm'])
  if (!existsSync(join(root, PAGE, file)))
    fail(`${PAGE}/${file} is not built. Run npm run arising, then npm run build`);

const dir = mkdtempSync(join(tmpdir(), 'bench-'));
process.on('exit', () => rmSync(dir, { recursive: true, force: true }));
const file = join(dir, 'result.json');
// The page tells a failure only to its own Messages and its Review errors button, so a watcher reads both, all through
// the run: whatever fails (opening, a GPU error, a lost device) ends the run with the page's whole story of it.
const run = `
  const problem = async () => {
    if (document.getElementById('problems').hidden) return;
    const module = performance.getEntriesByType('resource').find((r) => r.name.includes('/arising/messages.js'));
    const { messages } = await import(module.name);
    throw new Error('the page reported a problem. Its messages:\\n' + messages.map((m) => m.label).join('\\n'));
  };
  const pause = () => new Promise((r) => setTimeout(r, 100));
  let done = false;
  const watch = async () => { while (!done) { await problem(); await pause(); } };
  const measure = async () => {
    for (const from = performance.now(); !window.arising?.benchmark; await pause())
      if (performance.now() - from > 30000) throw new Error('The Eye was not ready to benchmark after 30 s');
    return window.arising.benchmark();
  };
  const { stopped, over, seconds, probes, ownerErrors, results } = await Promise.race([measure(), watch()]);
  done = true;
  await problem();
  const untimed = results.filter((r) => !r.gpu).length;
  const report = window.arising.report();
  return { stopped, over, seconds, probes, ownerErrors, untimed, rows: results.length, report };`;
const shot = spawn(
  process.execPath,
  [
    join(root, 'scripts/shot.ts'),
    'arising/index.html?eye',
    ...['--js', run, '--result', file, '--out', join(dir, 'picture.png')],
    ...['--size', size, '--dpr', '1', '--timeout', String(TIMEOUT)],
  ],
  { stdio: ['ignore', 'ignore', 'pipe'] }, // its stdout is only the path of the picture, which is thrown away
);
let complaints = '';
shot.stderr.setEncoding('utf8').on('data', (text: string) => {
  complaints += text;
  process.stderr.write(text);
});
const code = await new Promise<number | null>((done, no) => {
  shot.on('error', no);
  shot.on('close', done);
});
if (!existsSync(file)) fail(`the benchmark did not finish (shot exit ${code}); the reason is above`);

const result = JSON.parse(readFileSync(file, 'utf8')) as {
  stopped: number | null;
  over: boolean;
  seconds: number;
  probes: number;
  ownerErrors: number;
  untimed: number;
  rows: number;
  report: string;
};
process.stdout.write(`${result.report}\n`);
if (result.over) say(`warning: took ${result.seconds.toFixed(1)} s, over the page's budget`);
if (result.probes === 0) say('warning: the correctness probes did not run, so correctness was not checked');
const wrong = [
  code !== 0 && `shot exit ${code}; the reason is above`,
  /^page error:/m.test(complaints) && 'the page had an error; it is above',
  result.stopped !== null && `stopped at row ${result.stopped}`,
  result.rows === 0 && 'no row was measured',
  result.untimed > 0 && `${result.untimed} of ${result.rows} rows have no GPU time`,
  result.ownerErrors > 0 && `${result.ownerErrors} of ${result.probes} correctness probes found the wrong owner`,
].filter((x) => x !== false);
if (wrong.length > 0) fail(wrong.join('; '));
