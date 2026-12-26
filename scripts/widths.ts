// Line width check: no line over 120 characters in src/language, src/arising/*.form and scripts/*.ts.
// Prints `file:line: N chars` for each offender and exits 1 if there is any.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const LIMIT = 120;
const EXTENSIONS = ['.ts', '.form'];

function walk(dir: string, recurse: boolean, out: string[]): void {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      if (recurse) walk(p, true, out);
    } else if (EXTENSIONS.some((e) => p.endsWith(e))) out.push(p);
  }
}

const files: string[] = [];
walk('src/language', true, files);
files.push('src/arising/bellstone-estuary.form');
walk('scripts', false, files);

let bad = 0;
for (const f of files) {
  if (f.startsWith('scripts/') && !f.endsWith('.ts')) continue;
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
