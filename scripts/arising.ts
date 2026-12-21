import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';

const out = 'docs/phylomorph/arising';
mkdirSync(out, { recursive: true });
execFileSync('cargo', ['build', '--locked', '--release', '--target', 'wasm32-unknown-unknown', '-p', 'arising'], {
  stdio: 'inherit',
});
execFileSync(
  'wasm-bindgen',
  ['--target', 'web', '--out-dir', out, 'target/wasm32-unknown-unknown/release/arising.wasm'],
  { stdio: 'inherit' },
);
execFileSync(process.execPath, ['scripts/arising-controls.ts', '--generate'], { stdio: 'inherit' });
const id = execFileSync('git', ['rev-parse', '--short=8', 'HEAD'], { encoding: 'utf8' }).trim();
for (const name of readdirSync('src/arising')) {
  const data = readFileSync(`src/arising/${name}`, 'utf8');
  writeFileSync(`${out}/${name}`, data.replaceAll('BUILD_ID', id).replaceAll(/\.js(['"])/g, `.js?v=${id}$1`));
}
const glue = `${out}/arising.js`;
writeFileSync(glue, readFileSync(glue, 'utf8').replace('arising_bg.wasm', `arising_bg.wasm?v=${id}`));
writeFileSync(`${out}/built.txt`, `${id}\n`);
