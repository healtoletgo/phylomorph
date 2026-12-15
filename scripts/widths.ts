// Line width check: no line over 120 characters in src/landfall/** and scripts/*.ts.
// Prints `file:line: N chars` for each offender and exits 1 if any is outside EXEMPT.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const LIMIT = 120;
const EXTENSIONS = ['.ts', '.glsl', '.form'];

// Each entry is a path (a trailing slash means a folder). Remove an entry when its file is wrapped.
const EXEMPT = [
  // backlog section 1 rewrites these three; each comes off the list when wrapped
  'src/landfall/populations.ts',
  'src/landfall/water.ts',
  'src/landfall/scene.ts',
  // vendored library, ported unchanged
  'src/landfall/sky/sky/',
];

function walk(dir: string, recurse: boolean, out: string[]): void {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      if (recurse) walk(p, true, out);
    } else if (EXTENSIONS.some((e) => p.endsWith(e))) out.push(p);
  }
}

const missing = EXEMPT.filter((e) => !existsSync(e));
if (missing.length > 0) {
  process.stderr.write(
    `widths: EXEMPT paths no longer exist, remove them from scripts/widths.ts: ${missing.join(', ')}\n`,
  );
  process.exit(1);
}

const files: string[] = [];
walk('src/landfall', true, files);
walk('scripts', false, files);

let bad = 0;
for (const f of files) {
  if (f.startsWith('scripts/') && !f.endsWith('.ts')) continue;
  if (EXEMPT.some((e) => f === e || (e.endsWith('/') && f.startsWith(e)))) continue;
  const lines = readFileSync(f, 'utf8').split('\n');
  lines.forEach((line, i) => {
    if (line.length > LIMIT) {
      process.stdout.write(`${f}:${i + 1}: ${line.length} chars\n`);
      bad++;
    }
  });
}
if (bad > 0) {
  process.stderr.write(`widths: ${bad} lines over ${LIMIT} characters\n`);
  process.exit(1);
}
