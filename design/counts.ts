// How large Arising is, counted from its sources each time the document or the introduction is built, so that neither
// can go stale. status.ts and intro.ts read these. Nothing is run; a count that cannot be made stops the build.
import fs from 'node:fs';

const fail = (file: string, what: string, instead: string): never => {
  throw new Error(`${file}: ${what}. Write instead: ${instead}`);
};

const root = new URL('../', import.meta.url);

const read = (file: string): string => {
  try {
    return fs.readFileSync(new URL(file, root), 'utf8');
  } catch (cause) {
    throw new Error(
      `design/counts.ts: ${file} cannot be read, so it cannot be counted. Write instead: the path of a file that is there`,
      { cause },
    );
  }
};

/** every file under a folder */
const filesIn = (folder: string): string[] => {
  try {
    return fs
      .readdirSync(new URL(`${folder}/`, root), { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => `${entry.parentPath.replace(/\/$/, '')}/${entry.name}`.slice(root.pathname.length));
  } catch (cause) {
    throw new Error(
      `design/counts.ts: the folder ${folder} cannot be read. Write instead: the folder where Arising's sources are`,
      { cause },
    );
  }
};

const atLeastOne = (n: number, what: string): number =>
  n > 0 ? n : fail('design/counts.ts', `the count of ${what} is 0`, 'the place or pattern that finds them');

// (code only: data, pages and styles are other kinds of file, and nothing generated is kept in these folders)
const sources = [...filesIn('src/arising'), ...filesIn('crates/arising/src')];

const linesOf = (kind: RegExp, what: string): number =>
  atLeastOne(
    sources.filter((f) => kind.test(f)).reduce((n, f) => n + (read(f).match(/\n/g)?.length ?? 0), 0),
    `lines of ${what}`,
  );

const rust = linesOf(/\.rs$/, 'Rust');
const wgsl = linesOf(/\.wgsl$/, 'WGSL');
const script = linesOf(/\.[jt]s$/, 'JavaScript and TypeScript');

const scripts = (JSON.parse(read('package.json')) as { scripts?: Record<string, string> }).scripts;
const viewerFiles = scripts?.['test:arising']?.match(/\S+\.test\.[jt]s\b/g);
if (!viewerFiles)
  fail('package.json', 'the script "test:arising" names no test files', '"node --test tests/a.test.js"');

/** tests as written: one made in a loop counts once */
const viewer = (viewerFiles ?? []).reduce(
  (n, f) => n + atLeastOne(read(f).match(/^\s*(?:test|it)\(/gm)?.length ?? 0, `tests in ${f}`),
  0,
);
const kernel = atLeastOne(
  filesIn('crates/arising')
    .filter((f) => f.endsWith('.rs'))
    .reduce((n, f) => n + (read(f).match(/^\s*#\[test\]/gm)?.length ?? 0), 0),
  'tests in crates/arising',
);

const written = (n: number): string => n.toLocaleString('en-US');

export const RUST_LINES = written(rust);
export const WGSL_LINES = written(wgsl);
export const SCRIPT_LINES = written(script);
export const LINES = written(rust + wgsl + script);
export const VIEWER_TESTS = written(viewer);
export const KERNEL_TESTS = written(kernel);
export const TESTS = written(viewer + kernel);
