// The opening picture (src/arising/opening.js): what the Eye sees as Bellstone Estuary opens, square, everything drawn.
//   npm run opening              build Arising, draw it in headless Chrome, write the picture, build again with it
//   npm run opening -- --check   draw it from the last build and compare; exit 1 when they differ
// The pixels are read from the GPU, never from the page, where the picture itself may lie over the canvas.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const FILE = 'src/arising/bellstone-estuary-opening.webp';
const SIDE = 1600;
const QUALITY = 0.7;
const MOST_BYTES = 600_000;
/** the picture is compared in tiles, so that one tree moved is not lost in the mean of the whole */
const TILES = 32;
/** the most a tile's mean may differ, of 255: the same scene drawn again differs by 1.6, a quarter of an hour by 35 */
const MOST = 6;

const draw = `
while (!window.arisingRuntime) await new Promise((r) => setTimeout(r, 20));
const scene = window.arisingRuntime, side = ${SIDE};
await scene.furnished; await scene.idle();
window.requestAnimationFrame = () => 0;
document.querySelector('img.opening')?.remove(); // (no live picture will take its place now)
scene.windClock.held = 0;
const read = () => scene.target.pixels(scene.prepare(scene.opening, side, side), side, side);
await read(); // (the aurora, the clouds and the shade are laid for this size first)
const pixels = new ImageData(new Uint8ClampedArray(await read()), side, side);
const drawn = new OffscreenCanvas(side, side);
drawn.getContext('2d').putImageData(pixels, 0, 0);
`;
const save = `${draw}
const file = await drawn.convertToBlob({ type: 'image/webp', quality: ${QUALITY} });
const bytes = new Uint8Array(await file.arrayBuffer());
let text = '';
for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
return btoa(text);`;
const compare = `${draw}
const answer = await fetch('bellstone-estuary-opening.webp');
if (!answer.ok) throw new Error('The opening picture is not in the build: ' + answer.status);
const file = new OffscreenCanvas(side, side);
file.getContext('2d').drawImage(await createImageBitmap(await answer.blob()), 0, 0, side, side);
const old = file.getContext('2d').getImageData(0, 0, side, side).data, tile = side / ${TILES};
let worst = { by: -1, x: 0, y: 0 };
for (let y = 0; y < side; y += tile) for (let x = 0; x < side; x += tile) {
  const sums = [0, 0, 0];
  for (let v = y; v < y + tile; v++) for (let u = x; u < x + tile; u++) for (let c = 0; c < 3; c++)
    sums[c] += pixels.data[4 * (v * side + u) + c] - old[4 * (v * side + u) + c];
  const by = Math.max(...sums.map(Math.abs)) / tile ** 2;
  if (by > worst.by) worst = { by, x, y };
}
return worst;`;

function page(js: string): unknown {
  const folder = mkdtempSync(join(tmpdir(), 'opening-'));
  const result = join(folder, 'result.json');
  const args = ['arising/index.html?eye', '--size', '800x800', '--out', join(folder, 'page.png')];
  execFileSync(
    process.execPath,
    ['scripts/shot.ts', ...args, '--js', js, '--wait', '10', '--timeout', '40000', '--result', result],
    { stdio: ['ignore', 'ignore', 'inherit'] },
  );
  return JSON.parse(readFileSync(result, 'utf8'));
}

if (process.argv.includes('--check')) {
  const { by, x, y } = page(compare) as { by: number; x: number; y: number };
  const found = `the most a tile differs is ${by.toFixed(1)} of 255, at ${x}, ${y} (limit ${MOST})`;
  if (!(by <= MOST)) {
    process.stderr.write(
      `The opening picture is older than the scene: ${found}. Run npm run opening, look at ${FILE} and commit it.\n`,
    );
    process.exit(1);
  }
  process.stdout.write(`opening: ${found}\n`);
} else {
  const arising = () => execFileSync(process.execPath, ['scripts/arising.ts'], { stdio: 'inherit' });
  arising();
  const picture = Buffer.from(page(save) as string, 'base64');
  if (picture.length < 50_000 || picture.length > MOST_BYTES)
    throw new Error(
      `The opening picture came out at ${picture.length} bytes, not 50,000 to ${MOST_BYTES}. ${FILE} is unchanged.`,
    );
  writeFileSync(FILE, picture);
  arising();
  process.stdout.write(`${FILE}: ${Math.round(picture.length / 1000)} kB\n`);
}
