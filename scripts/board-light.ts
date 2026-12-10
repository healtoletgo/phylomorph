// Backlit translucency on the light board (docs/phylomorph/board.html): headless Chrome opens the built board, reads each cell's
// pixels, and checks what Shawn's references show when white matter is lit from behind (Day, Translucent):
//   1. the leaf is brighter lit from behind than from the front (mean at least 1.15x), blazing through its whole blade;
//   2. the hand's thinnest parts (its fingers) are at least 1.3x its thickest (the palm);
//   3. the leaf's veins, which are thicker, are 10 to 20% darker than the blade beside them.
// The Thickness view (a chooser value on the board) supplies the masks: it draws each thing's thickness as the shader reads it.
// Without Chrome it says so and passes.

import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launchChrome } from './browser.ts';

const CHROME = [
  process.env['CHROME'],
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].find((p) => p && existsSync(p));
const DOCS = new URL('../docs/phylomorph/', import.meta.url).pathname;
const TYPES: Record<string, string> = {
  html: 'text/html',
  js: 'text/javascript',
  map: 'application/json',
  bin: 'application/octet-stream',
  ico: 'image/x-icon',
};

/** run in the page: set the board's choosers, wait, and return each cell's luma (rows 0 sphere, 1 hand, 2 leaf; columns 0 behind, 1 in front) */
const READ = `(async (matter, background) => {
  const set = (id, v) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('change')); };
  set('matter', matter); set('background', background);
  await new Promise((r) => setTimeout(r, 3000));
  const out = {};
  for (const r of [1, 2]) for (const c of [0, 1]) {
    const cv = document.getElementById('b' + r + c);
    const w = cv.width, h = cv.height, t = document.createElement('canvas'); t.width = w; t.height = h;
    const x = t.getContext('2d', { willReadFrequently: true }); x.fillStyle = 'rgb(128,128,128)'; x.fillRect(0, 0, w, h); x.drawImage(cv, 0, 0);
    const d = x.getImageData(0, 0, w, h).data, L = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) L[i] = 0.3 * d[i * 4] + 0.59 * d[i * 4 + 1] + 0.11 * d[i * 4 + 2];
    out[r + '' + c] = { w, h, L: Array.from(L, (v) => Math.round(v * 10) / 10) };
  }
  return out;
})`;

type Cells = Record<string, { w: number; h: number; L: number[] }>;
const mean = (a: number[]): number => a.reduce((s, v) => s + v, 0) / Math.max(1, a.length);

function grow(m: boolean[], w: number, h: number, steps: number, out: boolean): boolean[] {
  // dilate (out) or erode (!out) a mask by steps pixels, 4-neighbour
  let cur = m;
  for (let s = 0; s < steps; s++) {
    const next = cur.slice();
    for (let y = 1; y < h - 1; y++)
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        const n = [cur[i - 1], cur[i + 1], cur[i - w], cur[i + w]];
        next[i] = out ? !!cur[i] || n.some(Boolean) : !!cur[i] && n.every(Boolean);
      }
    cur = next;
  }
  return cur;
}

export function measure(thick: Cells, behind: Cells) {
  const T = (k: string) => thick[k] as Cells[string];
  const B = (k: string) => behind[k] as Cells[string];
  const mask = (k: string) => {
    const t = T(k);
    return grow(
      t.L.map((v) => Math.abs(v - 128) >= 12),
      t.w,
      t.h,
      2,
      false,
    );
  };
  // leaf
  const lt = T('20');
  const lm = mask('20');
  const lb = B('20').L;
  const lf = B('21').L;
  const pick = (a: number[], m: boolean[]) => a.filter((_, i) => m[i]);
  const sheet = pick(lt.L, lm).sort((a, b) => a - b)[Math.floor(pick(lt.L, lm).length / 2)] ?? 0; // the blade's own thickness
  const vein = lm.map((m, i) => m && (lt.L[i] ?? 0) > sheet + 25);
  const near = grow(vein, lt.w, lt.h, 5, true);
  const touch = grow(vein, lt.w, lt.h, 1, true);
  const beside = near.map((m, i) => m && !touch[i] && !!lm[i] && (lt.L[i] ?? 0) < sheet + 12);
  // hand: the thinnest quarter (fingers) and the thickest 8% (palm) of the hand's own thickness
  const ht = T('10');
  const hm = mask('10');
  const hv = pick(ht.L, hm).sort((a, b) => a - b);
  const lo = hv[Math.floor(hv.length * 0.25)] ?? 0;
  const hi = hv[Math.floor(hv.length * 0.92)] ?? 255;
  const hb = B('10').L;
  return {
    leaf: mean(pick(lb, lm)) / mean(pick(lf, lm)),
    fingers:
      mean(
        pick(
          hb,
          hm.map((m, i) => m && (ht.L[i] ?? 0) <= lo),
        ),
      ) /
      mean(
        pick(
          hb,
          hm.map((m, i) => m && (ht.L[i] ?? 0) >= hi),
        ),
      ),
    veins: mean(pick(lb, vein)) / mean(pick(lb, beside)),
  };
}

async function main(): Promise<number> {
  if (!CHROME) {
    process.stdout.write('board light: skipped (no Chrome; set CHROME to its path)\n');
    return 0;
  }
  if (!existsSync(join(DOCS, 'board.js'))) {
    process.stderr.write(
      'board light: the pages are not built (docs/phylomorph/*.html are generated): run npm run build first\n',
    );
    return 1;
  }
  const dir = mkdtempSync(join(tmpdir(), 'board-light-'));
  // the hand's data is fetched, which a file page cannot do: serve the folder
  const server = createServer((req, res) => {
    const name = (req.url ?? '/').split('?')[0]?.replace(/^\/+/, '').replace(/\.\.+/g, '') || 'board.html';
    try {
      const body = readFileSync(join(DOCS, name));
      res.writeHead(200, { 'content-type': TYPES[name.split('.').pop() ?? ''] ?? 'application/octet-stream' });
      res.end(body);
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') process.stderr.write(`serve ${name}: ${e}; answered 404\n`); // a missing file is the answer; anything else is reported
      res.writeHead(404).end();
    }
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const served = (server.address() as { port: number }).port;
  const port = 9950 + Math.floor(Math.random() * 40);
  const chrome = launchChrome(
    CHROME,
    [
      '--headless=new',
      '--mute-audio',
      '--enable-unsafe-swiftshader',
      '--window-size=1500,900',
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${join(dir, 'profile')}`,
      'about:blank',
    ],
    { stdio: 'ignore' },
  );
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
  try {
    let url = '';
    let lastErr: unknown;
    for (let i = 0; i < 100 && !url; i++) {
      try {
        const tabs = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()) as {
          type: string;
          webSocketDebuggerUrl: string;
        }[];
        url = tabs.find((t) => t.type === 'page')?.webSocketDebuggerUrl ?? '';
      } catch (e) {
        lastErr = e; // kept: the next try may succeed; the last one is reported if none does
      }
      if (!url) await sleep(100);
    }
    if (!url) throw new Error('Chrome did not start: no page listed at /json', { cause: lastErr });
    const ws = new WebSocket(url);
    await new Promise((r) => ws.addEventListener('open', r));
    let id = 0;
    const pend = new Map<
      number,
      (v: { result?: { result?: { value?: unknown }; exceptionDetails?: unknown } }) => void
    >();
    ws.addEventListener('message', (m) => {
      const d = JSON.parse(String(m.data));
      if (d.id) pend.get(d.id)?.(d);
    });
    const send = (method: string, params = {}) =>
      new Promise<{ result?: { result?: { value?: unknown }; exceptionDetails?: unknown } }>((r) => {
        const i = ++id;
        pend.set(i, r);
        ws.send(JSON.stringify({ id: i, method, params }));
      });
    await send('Page.enable');
    // the render scale (half size while the view moves) is off: this check reads full-size pixels (ink-light does the same)
    await send('Page.addScriptToEvaluateOnNewDocument', { source: 'globalThis.phyScale = 1;' });
    await send('Emulation.setDeviceMetricsOverride', { width: 1500, height: 900, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: `http://127.0.0.1:${served}/board.html` });
    await sleep(1500);
    const read = async (matter: string, background: string): Promise<Cells | undefined> =>
      (
        await send('Runtime.evaluate', {
          expression: `${READ}(${JSON.stringify(matter)}, ${JSON.stringify(background)})`,
          awaitPromise: true,
          returnByValue: true,
        })
      ).result?.result?.value as Cells | undefined;
    const thick = await read('thickness', 'Studio');
    const lit = await read('translucent', 'Studio');
    ws.close();
    if (!thick || !lit) {
      process.stdout.write('FAIL board light: no pixels\n');
      return 1;
    }
    const got = measure(thick, lit);
    const checks: [string, boolean, string][] = [
      [
        'leaf',
        got.leaf >= 1.15,
        `lit from behind the leaf's mean is ${got.leaf.toFixed(2)}x its in-front mean (at least 1.15)`,
      ],
      [
        'hand',
        got.fingers >= 1.3,
        `lit from behind the hand's fingers are ${got.fingers.toFixed(2)}x its palm (at least 1.3)`,
      ],
      [
        'veins',
        got.veins >= 0.8 && got.veins <= 0.9,
        `lit from behind the leaf's veins are ${got.veins.toFixed(2)}x the blade beside them (0.80 to 0.90)`,
      ],
    ];
    for (const [name, ok, text] of checks) process.stdout.write(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${text}\n`);
    return checks.every(([, ok]) => ok) ? 0 : 1;
  } finally {
    chrome.kill();
    server.close();
  }
}
process.exit(await main());
