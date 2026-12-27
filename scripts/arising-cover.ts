// What covers the ground (src/arising/ground-cover.ts), worked out once when the scene is compiled and not at every
// load: cover.bin, whose runs are in things.json. It needs the land's heights, which the page's own shaping makes
// on a GPU (src/arising/shape.js); the build server has none, so they are kept in
// src/arising/bellstone-estuary-heights.bin with the hash of what they were made from (meta/design/compiled-scene.md).
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { buildSync } from 'esbuild';
// @ts-expect-error (the same)
import { ground } from '../src/arising/ground.js';
import { type Asked, groundCover, type Stones } from '../src/arising/ground-cover.ts';
// @ts-expect-error (Arising's own modules are JavaScript, checked by tsconfig.arising.json)
import { columns, readLayout, rings } from '../src/arising/radial.js';
// @ts-expect-error (the same)
import { estuary, shapeInputs } from '../src/arising/shape.js';
// @ts-expect-error (the same)
import { shaping } from '../src/arising/shaping-wgsl.js';
import type { Ground } from '../src/arising/standing.ts';
// @ts-expect-error (the same)
import { waterOf } from '../src/arising/water-store.js';
import type { WhitewaterStroke } from '../src/arising/whitewater.ts';

const OUT = 'docs/phylomorph/arising';
const HEIGHTS = 'src/arising/bellstone-estuary-heights.bin';
/** a hash's bytes, which each of these files starts with */
const HASH = 32;
/** metres kept clear of grass round a stone that opens into leaves */
const SEED_WIDTH = 0.55;

/** where each run starts in cover.bin, in bytes, and its numbers */
type Run = [number, number];
export interface Cover {
  /** what cover.bin starts with, so that one from another build is known */
  stamp: string;
  bytes: number;
  runs: Record<'map' | 'beds' | 'table' | 'corners' | 'indices' | 'stones', Run>;
  draws: Stones['draws'];
}

const bytesOf = (a: ArrayBufferView): Uint8Array => new Uint8Array(a.buffer, a.byteOffset, a.byteLength);

/** The page's own shaping, run once in headless Chrome. */
function shaped(): Uint8Array {
  const code = buildSync({
    stdin: { contents: "export { createShape } from './src/arising/shape.js';", resolveDir: process.cwd() },
    ...{ bundle: true, format: 'iife', globalName: 'Shape', write: false, logLevel: 'error' },
  }).outputFiles[0]?.text;
  const dir = mkdtempSync(join(tmpdir(), 'heights-'));
  try {
    const js = `${code}
      const adapter = await navigator.gpu?.requestAdapter();
      if (!adapter) throw new Error('This Chrome has no WebGPU.');
      const device = await adapter.requestDevice();
      // (WebGPU does not throw what it refuses: it is asked)
      const kinds = ['validation', 'out-of-memory', 'internal'];
      for (const kind of kinds) device.pushErrorScope(kind);
      const shape = await Shape.createShape(device);
      const all = [await shape.bake(0), Float32Array.from(shape.stats.courseLevels)];
      for (const _ of kinds) {
        const error = await device.popErrorScope();
        if (error) throw new Error('The GPU refused the shaping: ' + error.message);
      }
      let text = '';
      for (const a of all)
        for (let i = 0; i < a.byteLength; i += 8192)
          text += String.fromCharCode(...new Uint8Array(a.buffer, a.byteOffset).subarray(i, i + 8192));
      return btoa(text);`;
    const result = join(dir, 'heights.json');
    const args = ['scripts/shot.ts', 'matter.html', '--js', js, '--result', result, '--out', join(dir, 'page.png')];
    const ran = spawnSync(process.execPath, args, { encoding: 'utf8' });
    if (ran.status !== 0) throw new Error(`${HEIGHTS}: the land's heights could not be made again.\n${ran.stderr}`);
    if (ran.stderr) process.stderr.write(ran.stderr);
    return Buffer.from(JSON.parse(readFileSync(result, 'utf8')), 'base64');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

interface Land {
  heights: Float32Array;
  courseLevels: Float32Array;
}
/** The heights and levels after the hash, once they are seen to be a land's. */
function numbersOf(kept: Buffer): Land {
  const nodes = columns * (rings + 1);
  const count = nodes + estuary.river.sections.length;
  if (kept.length !== HASH + 4 * count)
    throw new Error(`${HEIGHTS} holds ${kept.length} bytes; the land's grid and river need ${HASH + 4 * count}.`);
  const all = new Float32Array(Uint8Array.from(kept.subarray(HASH)).buffer);
  const bad = all.findIndex((x) => !Number.isFinite(x));
  if (bad >= 0) throw new Error(`${HEIGHTS}: number ${bad} of ${count} is ${all[bad]}, not a height in metres.`);
  if (all.every((x) => x === all[0])) throw new Error(`${HEIGHTS}: all ${count} heights are ${all[0]} m: no land.`);
  return { heights: all.slice(0, nodes), courseLevels: all.slice(nodes) };
}

/** The land's heights at the grid's points and the river's level at each section, as the page has them. */
function land(): Land {
  const { data, code } = shapeInputs();
  const hash = createHash('sha256').update(code).update(bytesOf(data)).update(shaping);
  const from = hash.update(readFileSync('src/arising/shape.js')).digest();
  let kept = existsSync(HEIGHTS) ? gunzipSync(readFileSync(HEIGHTS)) : null;
  if (!kept?.subarray(0, HASH).equals(from)) {
    if (process.env['CI'])
      throw new Error(`${HEIGHTS} is older than the land. Run npm run arising on a machine with a GPU, and commit it.`);
    process.stderr.write(`${HEIGHTS} is older than the land: making it again. Commit it with the change.\n`);
    kept = Buffer.concat([from, shaped()]);
    const made = numbersOf(kept); // (checked before it is kept)
    writeFileSync(HEIGHTS, gzipSync(kept, { level: 9 }));
    return made;
  }
  return numbersOf(kept);
}

/** The land as the page will have it, on the kernel's grid. */
async function grid(): Promise<Land> {
  const kernel = await import(join(process.cwd(), OUT, 'arising.js'));
  kernel.initSync({ module: readFileSync(`${OUT}/arising_bg.wasm`) });
  readLayout(kernel.terrainLayout());
  return land();
}
/** How high the land stands at a place, as the page asks its own (ground.js). */
export async function heightOf(): Promise<(east: number, north: number) => number> {
  const { heights } = await grid();
  return ground(heights, (heights[0] as number) + estuary.eyeHeight).height;
}

export async function cover(given: {
  rocks: unknown[];
  plants: unknown[];
  looks: unknown[];
  people: { x: number; z: number; width: number }[];
  seeds: { x: number; z: number }[];
  strokes: WhitewaterStroke[];
}): Promise<{ cover: Cover; bin: Uint8Array; land: Ground }> {
  const { heights, courseLevels } = await grid();
  const { levels } = waterOf({ sections: estuary.river.sections, levels: [...courseLevels], strokes: given.strokes });
  const { map, beds, stones, table } = groundCover({
    ...{ heights, eye: (heights[0] as number) + estuary.eyeHeight, water: levels },
    ...{ where: estuary.meadow.where, seed: estuary.meadow.seed, beds: estuary.meadow.beds },
    rockAt: estuary.materials.rockAt[0],
    ...{ rocks: given.rocks as Asked['rocks'], plants: given.plants as Asked['plants'] },
    looks: given.looks as Asked['looks'],
    // (they clear as much as they go over)
    people: [
      ...given.people.map(({ x, z, width }) => ({ x, z, width: width / 2 })),
      ...given.seeds.map(({ x, z }) => ({ x, z, width: SEED_WIDTH })),
    ],
  });
  let bytes = HASH;
  const parts: [Run, Uint8Array][] = [];
  const put = (numbers: Uint8Array | Uint16Array | Float32Array): Run => {
    const run: Run = [bytes, numbers.length];
    parts.push([run, bytesOf(numbers)]);
    bytes += 4 * Math.ceil(numbers.byteLength / 4);
    return run;
  };
  const { corners, indices, stones: lying, draws } = stones;
  const [grass, flowers, squares] = [put(map), put(beds), put(table)];
  const runs = {
    map: grass,
    beds: flowers,
    table: squares,
    corners: put(corners),
    indices: put(indices),
    stones: put(lying),
  };
  const bin = new Uint8Array(bytes);
  for (const [[at], data] of parts) bin.set(data, at);
  const stamp = createHash('sha256').update(bin.subarray(HASH)).digest();
  bin.set(stamp);
  return {
    cover: { stamp: stamp.toString('hex'), bytes, runs, draws },
    bin,
    land: ground(heights, (heights[0] as number) + estuary.eyeHeight, levels),
  };
}
