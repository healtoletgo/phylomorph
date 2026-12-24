import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { buildSync } from 'esbuild';
import { landText } from './arising-land.ts';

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
writeFileSync('src/arising/v8.json', landText); // the scene's land, from v8.form
const id = execFileSync('git', ['rev-parse', '--short=8', 'HEAD'], { encoding: 'utf8' }).trim();
for (const name of readdirSync('src/arising')) {
  if (name.endsWith('.ts')) continue; // bundled below
  const data = readFileSync(`src/arising/${name}`, 'utf8');
  writeFileSync(`${out}/${name}`, data.replaceAll('BUILD_ID', id).replaceAll(/\.js(['"])/g, `.js?v=${id}$1`));
}
// What is ported from Landfall by running its own code (the plants' shapes) is bundled with that code.
buildSync({
  entryPoints: readdirSync('src/arising')
    .filter((name) => name.endsWith('.ts'))
    .map((name) => `src/arising/${name}`),
  bundle: true,
  format: 'esm',
  outdir: out,
  logLevel: 'error',
});
const { things } = await import('./arising-things.ts'); // (it reads the v8.json written above)
const { json, bin, inside } = await things();
writeFileSync(`${out}/things.json`, JSON.stringify(json));
writeFileSync(`${out}/people.bin`, bin);
writeFileSync(`${out}/within.bin`, inside);
const glue = `${out}/arising.js`;
writeFileSync(glue, readFileSync(glue, 'utf8').replace('arising_bg.wasm', `arising_bg.wasm?v=${id}`));
writeFileSync(`${out}/built.txt`, `${id}\n`);
