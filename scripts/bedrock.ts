// Builds Bedrock (crates/bedrock, src/bedrock) into docs/phylomorph/bedrock: cargo -> wasm-bindgen -> esbuild.
// Not part of `npm run quick`: the Rust build is slow cold. Usage: npm run bedrock
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const out = join(root, 'docs/phylomorph/bedrock');
mkdirSync(out, { recursive: true });

const hash = spawnSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: root, encoding: 'utf8' });
if (hash.status !== 0) throw new Error(`could not read the git commit: ${hash.stderr}`);
const dirty = spawnSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' }).stdout.trim() !== '';
const commit = hash.stdout.trim() + (dirty ? '+edits' : '');
const full = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' });
if (full.status !== 0) throw new Error(`could not read the git commit: ${full.stderr}`);
const builtAt = new Date().toISOString(); // the build's stamp: in the page, and in built.txt for the new-version check

function step(name: string, cmd: string, args: string[]): void {
  const t = Date.now();
  const r = spawnSync(cmd, args, { cwd: root, stdio: 'inherit' });
  if (r.error) throw new Error(`${name}: could not run ${cmd}: ${r.error.message}`);
  if (r.status !== 0) {
    process.stderr.write(`bedrock: ${name} failed (exit ${r.status})\n`);
    process.exit(r.status ?? 1);
  }
  process.stdout.write(`bedrock: ${name} ${((Date.now() - t) / 1000).toFixed(1)} s\n`);
}

step('land', 'node', ['scripts/bedrock-land.ts']);
step('sky', 'node', ['scripts/bedrock-sky.ts']);
step('cargo', 'cargo', ['build', '--release', '--target', 'wasm32-unknown-unknown', '-p', 'bedrock']);
step('wasm-bindgen', 'wasm-bindgen', [
  '--target',
  'web',
  '--out-dir',
  out,
  '--no-typescript',
  join(root, 'target/wasm32-unknown-unknown/release/bedrock.wasm'),
]);
step('esbuild', join(root, 'node_modules/.bin/esbuild'), [
  join(root, 'src/bedrock/main.ts'),
  '--bundle',
  '--format=esm',
  '--sourcemap',
  `--outfile=${join(out, 'main.js')}`,
  '--external:./bedrock.js',
  `--define:BUILD_COMMIT=${JSON.stringify(commit)}`,
  `--define:BUILD_SHA=${JSON.stringify(full.stdout.trim())}`,
  `--define:BUILD_TIME_=${JSON.stringify(builtAt)}`,
  `--define:BUILD_DIRTY=${dirty}`,
]);
// every file carries the build's stamp (?v=), so a page never loads an older build's from the browser's cache
const v = encodeURIComponent(builtAt);
const page = readFileSync(join(root, 'src/bedrock/index.html'), 'utf8');
if (!page.includes('src="main.js"')) throw new Error('bedrock: index.html no longer loads main.js as src="main.js"');
writeFileSync(join(out, 'index.html'), page.replace('src="main.js"', `src="main.js?v=${v}"`));
const js = readFileSync(join(out, 'main.js'), 'utf8');
if (!js.includes('"./bedrock.js"')) throw new Error('bedrock: main.js no longer imports "./bedrock.js"');
writeFileSync(join(out, 'main.js'), js.replaceAll('"./bedrock.js"', `"./bedrock.js?v=${v}"`));
writeFileSync(join(out, 'built.txt'), `${builtAt}\n`);
