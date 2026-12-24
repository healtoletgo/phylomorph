// Bakes scripts/phylomorph-body/body.bin (read when Arising is built, and never served) from the Human Form
// explorer: the default body at rest (skin and clothes, with their skin weights and parts, and the face), the rig,
// every labelled pose and every route between two of them, as the explorer itself plays them.
// It serves docs/human-form on a local port, opens the explorer in headless Chrome with scripts/phylomorph-body/bake.js
// after
// its own script, and packs what that sends. Run it when the explorer's body, poses or routes change:
//   node scripts/phylomorph-body.ts
// docs/phylomorph/body.bin is an earlier bake, with fewer poses, kept as it is for the older pages that download it.
// The file: a little-endian u32 header length, a JSON header (names, counts, labels, each block's offset),
// then the blocks.

import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome } from './browser.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const HF = join(ROOT, 'docs/human-form');
const CHROME = process.env['CHROME'] ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

interface Baked {
  fps: number;
  bones: string[];
  parents: number[];
  rest: number[][];
  tail: number[][];
  nbody: number;
  pos: number[];
  skin_i: number[];
  skin_w: number[];
  part: number[];
  face: number[];
  parts: string[];
  tri: number[];
  breath?: number[];
  skinFits?: Record<string, { points: number[]; moves: number[] }>;
  cloth: {
    pos: number[];
    skin_i: number[];
    skin_w: number[];
    part: number[];
    tri: number[];
    breath?: number[];
    fits?: Record<string, number[]>;
    N: number;
  } | null;
  ageDefault?: number;
  ages?: Record<string, { pos: number[]; rest: number[]; tail: number[] }>;
  labels: Record<string, string>;
  poses: Record<string, number[]>;
  routes: Record<string, number[][]>;
}

// BAKE_CACHE names a file to keep the explorer's answer in (and to read it from, when it is there):
// packing again is then instant
const CACHE = process.env['BAKE_CACHE'];
type Said = Baked & { error?: string };
/** pages the routes are baked in at once, each in a Chrome of its own */
const PAGES = 4;
const text = (req: IncomingMessage, then: (body: string) => void): void => {
  const parts: Buffer[] = [];
  req.on('data', (c: Buffer) => parts.push(c));
  req.on('end', () => then(Buffer.concat(parts).toString('utf8')));
};
/** what one page says of its share: page 0 the body, the poses and its routes, the others their routes alone */
const bakePage = (part: number): Promise<Said> =>
  new Promise((resolve, reject) => {
    // the explorer's page ends with its script (no closing body tag): the bake runs after it
    const page = `${readFileSync(
      join(HF, 'explorer.html'),
      'utf8',
    )}\n<script>${readFileSync(join(ROOT, 'scripts/phylomorph-body/bake.js'), 'utf8')}</script>\n`;
    let chrome: ReturnType<typeof launchChrome> | null = null;
    const late = setTimeout(
      () => {
        chrome?.kill();
        server.close();
        reject(new Error(`the bake took too long (page ${part + 1} of ${PAGES})`));
      },
      Number(process.env['BAKE_MS'] ?? 600_000),
    );
    const server = createServer((req, res) => {
      if (req.method === 'POST' && req.url === '/log') {
        text(req, (said) => {
          res.end('ok');
          process.stdout.write(`  ${said}\n`);
        });
        return;
      }
      if (req.method === 'POST') {
        text(req, (said) => {
          res.end('ok');
          clearTimeout(late);
          server.close();
          chrome?.kill();
          resolve(JSON.parse(said) as Said);
        });
        return;
      }
      const name = (req.url ?? '/').split('?')[0]?.slice(1) ?? '';
      if (name === 'bake.html') {
        res.setHeader('content-type', 'text/html');
        res.end(page);
        return;
      }
      if (!/^[\w.-]+$/.test(name)) {
        res.statusCode = 404;
        res.end();
        return;
      }
      try {
        res.end(readFileSync(join(HF, name)));
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'ENOENT')
          // a missing file is the answer; anything else is reported
          process.stderr.write(`serve ${name}: ${e}; answered 404\n`);
        res.statusCode = 404;
        res.end();
      }
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      const profile = mkdtempSync(join(tmpdir(), 'bake-'));
      chrome = launchChrome(CHROME, [
        '--headless=new',
        '--mute-audio',
        '--use-angle=metal',
        `--user-data-dir=${profile}`,
        '--window-size=800,600',
        '--remote-debugging-port=0',
        `http://127.0.0.1:${port}/bake.html?part=${part}&parts=${PAGES}`,
      ]);
      chrome.on('error', reject);
    });
  });
async function bakeAll(): Promise<Said> {
  const pages = await Promise.all(Array.from({ length: PAGES }, (_, part) => bakePage(part)));
  for (const { error } of pages) if (error) throw new Error(`the explorer said: ${error}`);
  const [first] = pages as [Said, ...Said[]];
  // (in the order one page would bake them)
  const all: Baked['routes'] = Object.assign({}, ...pages.map((one) => one.routes));
  const names = Object.keys(first.poses).flatMap((a) =>
    Object.keys(first.poses).flatMap((b) => (a === b ? [] : [`${a}>${b}`])),
  );
  const routes = Object.fromEntries(
    names.map((name) => {
      const frames = all[name];
      if (!frames) throw new Error(`no page baked the route ${name}`);
      return [name, frames];
    }),
  );
  return { ...first, routes };
}
const baked: Said = CACHE && existsSync(CACHE) ? (JSON.parse(readFileSync(CACHE, 'utf8')) as Said) : await bakeAll();
if (baked.error) throw new Error(`the explorer said: ${baked.error}`);
if (CACHE && !existsSync(CACHE)) writeFileSync(CACHE, JSON.stringify(baked));
// ---- pack: positions as f32, weights and parts as u8, bone indices u8, triangles u16;
// poses and frames as f32 (place) and
// i16 quaternions (×32767)
const blocks: { name: string; type: string; data: ArrayBufferView }[] = [];
const block = (name: string, type: string, data: ArrayBufferView): void => {
  blocks.push({ name, type, data });
};
block('pos', 'f32', Float32Array.from(baked.pos));
block('skin_i', 'u8', Uint8Array.from(baked.skin_i));
block('skin_w', 'u8', Uint8Array.from(baked.skin_w));
// the body's regions, which only touch one another (docs/ink/human-form.html):
// the trunk with the neck and head, and each
// upper limb with its hand and each lower limb with its foot (anatomy's words).
// Each point's region is decided here, once,
// from the explorer's part of the body it lies on (a point's part is 1 + its index in parts).
const REGIONS = ['trunk', 'lower limb.L', 'lower limb.R', 'upper limb.L', 'upper limb.R'];
const regionOf = (part: number): number => {
  const name = baked.parts[part - 1] ?? 'torso';
  const side = name.endsWith('.L') ? 'L' : name.endsWith('.R') ? 'R' : '';
  if (!side) return 0;
  return REGIONS.indexOf(`${/^(thigh|shin|foot)/.test(name) ? 'lower' : 'upper'} limb.${side}`);
};
block('region', 'u8', Uint8Array.from(baked.part, regionOf));
// each point's part in the face: how much it is a socket, a brow and a lip, and what it is
// (0 skin, 1 an eye, 4 inside the mouth)
block('face', 'u8', Uint8Array.from(baked.face));
block('tri', 'u16', Uint16Array.from(baked.tri));
const packMoves = (moves: number[]): Int16Array => Int16Array.from(moves, (m) => Math.round(m * 100_000));
if (baked.breath) block('breath', 'i16', packMoves(baked.breath));
if (baked.skinFits)
  for (const [pose, { points, moves }] of Object.entries(baked.skinFits)) {
    block(`skin_fit:${pose}:points`, 'u16', Uint16Array.from(points));
    block(`skin_fit:${pose}:moves`, 'i16', packMoves(moves));
  }
// the body at other ages (the explorer's own age blend and joint fitting):
// per age, the skin's places and the rig's joints as moves from
// the default body's (BAKE_AGES, comma-separated, keeps only some of those baked)
const AGE_STEP = 5e-5;
const wanted = process.env['BAKE_AGES']?.split(',').map(Number);
const ages = Object.keys(baked.ages ?? {})
  .map(Number)
  .filter((y) => !wanted || wanted.includes(y))
  .sort((a, b) => a - b);
const restFlat = [...baked.rest.flat(), ...baked.tail.flat()];
for (const y of ages) {
  const a = baked.ages?.[String(y)];
  if (!a) continue;
  block(
    `age:${y}:pos`,
    'i16',
    Int16Array.from(a.pos, (v, i) => Math.round((v - (baked.pos[i] ?? 0)) / AGE_STEP)),
  );
  block(
    `age:${y}:joints`,
    'f32',
    Float32Array.from([...a.rest, ...a.tail], (v, i) => v - (restFlat[i] ?? 0)),
  );
}
block('rest', 'f32', Float32Array.from(baked.rest.flat()));
block('tail', 'f32', Float32Array.from(baked.tail.flat()));
if (baked.cloth) {
  block('cloth_pos', 'f32', Float32Array.from(baked.cloth.pos));
  block('cloth_i', 'u8', Uint8Array.from(baked.cloth.skin_i));
  block('cloth_w', 'u8', Uint8Array.from(baked.cloth.skin_w));
  block('cloth_region', 'u8', Uint8Array.from(baked.cloth.part, regionOf));
  // the garments' triangles, as the explorer joins them (each garment's own, into the one list of cloth points)
  block('cloth_tri', 'u16', Uint16Array.from(baked.cloth.tri));
  if (baked.cloth.breath) block('cloth_breath', 'i16', packMoves(baked.cloth.breath));
  if (baked.cloth.fits) {
    for (const [pose, fit] of Object.entries(baked.cloth.fits)) block(`cloth_fit:${pose}`, 'i16', packMoves(fit));
  }
}
const NB = baked.bones.length;
// a bone that turns the same in every pose and every frame (the face's, most fingers' and toes') is kept once,
// in 'still'; a
// frame keeps only the bones that move ('moving' lists them)
const all = [...Object.values(baked.poses), ...Object.values(baked.routes).flat()];
const first = all[0] ?? [];
const moving: number[] = [];
for (let i = 0; i < NB; i++) {
  const o = 3 + i * 4;
  if (all.some((f) => [0, 1, 2, 3].some((k) => Math.abs((f[o + k] ?? 0) - (first[o + k] ?? 0)) > 2e-4))) moving.push(i);
}
const q16 = (x: number): number => Math.round(x * 32767);
block('still', 'i16', Int16Array.from(first.slice(3, 3 + NB * 4), q16));
/** a run of poses: places as f32 (3 each), the moving bones' turns as i16 (4 each) */
const posesBlock = (name: string, list: number[][]): void => {
  const P = new Float32Array(list.length * 3);
  const Q = new Int16Array(list.length * moving.length * 4);
  list.forEach((f, n) => {
    P.set(f.slice(0, 3), n * 3);
    moving.forEach((i, m) => {
      for (let k = 0; k < 4; k++) Q[(n * moving.length + m) * 4 + k] = q16(f[3 + i * 4 + k] ?? 0);
    });
  });
  block(`${name}:p`, 'f32', P);
  block(`${name}:q`, 'i16', Q);
};
const keys = Object.keys(baked.poses);
posesBlock(
  'poses',
  keys.map((k) => baked.poses[k] ?? []),
);
const routes: Record<string, number> = {};
for (const [k, frames] of Object.entries(baked.routes)) {
  posesBlock(`route:${k}`, frames);
  routes[k] = frames.length;
}
let off = 0;
const table = blocks.map((b) => {
  const pad = (4 - (off % 4)) % 4;
  off += pad;
  const e = { name: b.name, type: b.type, off, n: b.data.byteLength };
  off += b.data.byteLength;
  return e;
});
const header = Buffer.from(
  JSON.stringify({
    fps: baked.fps,
    bones: baked.bones,
    parents: baked.parents,
    regions: REGIONS,
    ages,
    ageDefault: baked.ageDefault ?? 30,
    ageStep: AGE_STEP,
    nbody: baked.nbody,
    ncloth: baked.cloth?.N ?? 0,
    labels: baked.labels,
    poses: keys,
    routes,
    moving,
    blocks: table,
  }),
);
const hl = header.length + ((4 - ((4 + header.length) % 4)) % 4);
const out = Buffer.alloc(4 + hl + off, 0);
out.writeUInt32LE(hl, 0);
header.copy(out, 4);
blocks.forEach((b, i) => {
  const t = table[i];
  if (t) Buffer.from(b.data.buffer, b.data.byteOffset, b.data.byteLength).copy(out, 4 + hl + t.off);
});
writeFileSync(join(ROOT, 'scripts/phylomorph-body/body.bin'), out);
const frames = Object.values(routes).reduce((a, b) => a + b, 0);
process.stdout.write(
  `scripts/phylomorph-body/body.bin ${(out.length / 1024).toFixed(0)} KB: ${baked.nbody} skin points, ` +
    `${baked.cloth?.N ?? 0} cloth points, ${NB} bones (${moving.length} move), ${keys.length} poses ` +
    `(${keys.join(', ')}), ${Object.keys(routes).length} routes, ${frames} frames\n`,
);
process.exit(0);
