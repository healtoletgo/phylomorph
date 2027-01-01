// The movement viewer, at /movement/viewer/: the movement library's own page (scripts/movement/page/), with the published packs. Nothing of it is
// written twice: page/files.ts says where it reads from, and here its page is told that it is on the website.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildSync } from 'esbuild';

const page = (name: string): string => fileURLToPath(new URL(`../scripts/movement/page/${name}`, import.meta.url));
const CHANGES: [from: string, to: string][] = [
  ['<html lang="en">', '<html lang="en" class="published">'],
  [
    '<title>Movement library</title>',
    '<title>Movement viewer · Phylomorph</title>\n    <meta name="description" content="Pick a yoga pose and watch the body go there, from any side.">',
  ],
  ['<link rel="icon" href="data:,">', '<link rel="icon" href="../../img/mark.svg" type="image/svg+xml">'],
  ['href="body.bin" as="fetch"', 'href="/arising/packs/body.bin" as="fetch"'],
  ['<aside id="side">', '<aside id="side">\n      <a id="home" href="../">Human movement</a>'],
];
export function viewerFiles(): [name: string, content: string | Uint8Array][] {
  let html = fs.readFileSync(page('index.html'), 'utf8');
  for (const [from, to] of CHANGES) {
    if (html.split(from).length !== 2)
      throw new Error(`The movement page no longer has one "${from}". Change design/viewer.ts.`);
    html = html.replace(from, () => to);
  }
  const main = buildSync({
    entryPoints: [page('main.ts')],
    ...{ bundle: true, minify: true, write: false, format: 'esm', target: 'es2023' },
    external: ['/arising/*'],
    alias: { 'mediapipe-vision': '@mediapipe/tasks-vision' },
  }).outputFiles[0];
  if (!main) throw new Error('esbuild made nothing of the movement page.');
  return [
    ['index.html', html],
    ['style.css', fs.readFileSync(page('style.css'))],
    ['main.js', main.contents],
  ];
}
