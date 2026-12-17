// Builds Bedrock (crates/bedrock, src/bedrock) into docs/phylomorph/bedrock: cargo -> wasm-bindgen -> esbuild.
// Not part of `npm run quick`: the Rust build is slow cold. Usage: npm run bedrock
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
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
  `--define:BUILD_TIME=${JSON.stringify(builtAt)}`,
  `--define:BUILD_DIRTY=${dirty}`,
]);
copyFileSync(join(root, 'src/bedrock/index.html'), join(out, 'index.html'));
writeFileSync(join(out, 'built.txt'), `${builtAt}\n`);
