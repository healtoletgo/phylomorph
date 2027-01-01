import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { type BuildOptions, build, type Plugin } from 'esbuild';
import { compiledScene } from './arising-scene.ts';
import { writePacks } from './movement/pack-files.ts';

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
// (it writes src/arising/bellstone-estuary.json too, which the page's scripts hold)
const scene = await compiledScene();
// the scene as it is written, for the page to show
copyFileSync(JSON.parse(scene.land).provenance.source, `${out}/scene.form`);
// and the language's library, for a line said to it (src/arising/saying.js)
copyFileSync(JSON.parse(scene.land).provenance.prelude, `${out}/prelude.form`);
const id = execFileSync('git', ['rev-parse', '--short=8', 'HEAD'], { encoding: 'utf8' }).trim();
const glue = `${out}/arising.js`;
writeFileSync(glue, readFileSync(glue, 'utf8').replace('arising_bg.wasm', `arising_bg.wasm?v=${id}`));
// The scripts of an earlier build are taken away: the page loads the few named below, joined, and not a file a module
// (78 of them, each found only when the one before it had come).
for (const name of readdirSync(out)) {
  if (name.endsWith('.js') && name !== 'arising.js') unlinkSync(`${out}/${name}`);
}
for (const name of readdirSync('src/arising')) {
  if (!/\.(html|css)$/.test(name)) continue;
  const text = readFileSync(`src/arising/${name}`, 'utf8').replaceAll('BUILD_ID', id);
  writeFileSync(`${out}/${name}`, text.replaceAll(/\.js(['"])/g, `.js?v=${id}$1`));
}
/** the kernel's own script lies where wasm-bindgen wrote it, some modules are TypeScript */
const modules: Plugin = {
  name: 'modules',
  setup(at) {
    at.onResolve({ filter: /^\.\/.*\.js$/ }, ({ path, resolveDir }) => {
      if (path === './arising.js') return { path: resolve(glue) };
      const js = resolve(resolveDir, path);
      return { path: existsSync(js) ? js : js.replace(/\.js$/, '.ts') };
    });
    at.onLoad({ filter: /src\/arising\/[^/]*\.js$/ }, ({ path }) => ({
      contents: readFileSync(path, 'utf8').replaceAll('BUILD_ID', id),
      loader: 'js',
    }));
  },
};
const joined: BuildOptions = {
  ...{ bundle: true, format: 'esm', outdir: out, logLevel: 'error', plugins: [modules] },
};
await Promise.all([
  // the page; what only some scenes load is in files of its own
  build({
    ...joined,
    entryPoints: ['src/arising/host.js', 'src/arising/level-trial.js', 'src/arising/level.js'],
    splitting: true,
    chunkNames: '[name]-[hash]',
  }),
  // the workers (worker.js, reading.js), and the renderer by itself, for the design document's live examples
  // (design/live.js)
  build({
    ...joined,
    entryPoints: [
      'src/arising/plant-pieces.ts',
      'src/arising/plant-rough.ts',
      'src/arising/painting-tile.js',
      'src/arising/reader-worker.js',
      'src/arising/flower-beds.ts',
      'src/arising/draw.js',
    ],
  }),
]);
writeFileSync(`${out}/things.json`, scene.things);
writeFileSync(`${out}/body.json`, scene.body);
writePacks(out);
// the moon's face, Landfall's (its moon.ts says where it is from), packed as the scene's own files are
writeFileSync(`${out}/moon.bin`, gzipSync(readFileSync('src/arising/moon.bin')));
for (const [name, bin] of Object.entries(scene.bins)) writeFileSync(`${out}/${name}.bin`, bin);
writeFileSync(`${out}/built.txt`, `${id}\n`);
