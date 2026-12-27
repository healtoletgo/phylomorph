// Where recordings and what is made of them are kept on this machine: one folder for every worktree, which git ignores.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const git = (...words: string[]): string => execFileSync('git', ['-C', here, ...words], { encoding: 'utf8' }).trim();

let found = '';
export function kept(...names: string[]): string {
  if (!found) {
    const main = path.dirname(git('rev-parse', '--path-format=absolute', '--git-common-dir'));
    const folder = path.join(main, 'refs/mocap');
    fs.mkdirSync(folder, { recursive: true });
    // (it throws if git would not ignore a file there: recordings are never committed)
    execFileSync('git', ['-C', main, 'check-ignore', '-q', path.join(folder, 'any')]);
    found = folder;
  }
  return path.join(found, ...names);
}
