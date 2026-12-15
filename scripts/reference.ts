// The reference pictures (docs/phylomorph/kernel.html, rule 5: "the originals are the reference pictures").
// The two explorations the
// ink core ports, the vegetation study as tagged before the port and the Human Form explorer,
// are drawn at a fixed time,
// sun and number, in every view and style, by Day and by Night, and kept as PNGs; a port's pictures are diffed against
// them, so "matched" is a number, not an opinion.
//
//   node scripts/reference.ts shoot [dir]      draw the originals into dir (default refs/look/originals)
//   node scripts/reference.ts shoot dir --only=hero   only the shots whose name contains "hero"
//   node scripts/reference.ts diff a b [out]   compare two folders of shots: changed pixels and the largest change per
//                                              shot; out (default refs/look/diff) gets a page showing a,
//                                              b and the change
//
// Each shot is drawn twice and must come out the same, or the rig says it is not a reference. Nothing here is
// published: refs/look/ is ignored by git.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { launchChrome, portOf } from './browser.ts';

const ROOT = resolve(import.meta.dirname, '..');
const STUDY_TAG = 'study-before-core-port';
/**
 * the core's own ink look as it was before light was rebuilt: its pages are originals too,
 * so the rebuild cannot lose it
 */
const INK_TAG = 'ink-look-before-light';
const CHROME = [
  process.env['CHROME'],
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].find((p) => p && existsSync(p));

// ---------------------------------------------------------------- the shots
interface Shot {
  /** its file name, without .png: what a port's shot of the same view is called too */
  name: string;
  /** the page and its address (the originals' own hash hooks set time, sun, number, style) */
  url: string;
  /** the element whose box is the picture */
  el: string;
  /** which of the matching elements */
  index?: number;
  /** at most this tall (px): a long page's first screens */
  most?: number;
  /** how long to let it settle after loading (ms) */
  wait?: number;
  /** what to hide: readouts that are not the picture (a frame's time) */
  hide?: string;
  /** a page that applies its address live: shots with the same page load it once and then only change the hash, each
   * naming every setting it depends on */
  page?: string;
}

// The study: the sun where its page puts it, at three times of day, behind you (light through) and ahead (front light);
// a fixed number, the air held at one moment, the moon at one phase, the workshops fully grown.
const TODS = ['day', 'dusk', 'night'] as const;
const SIDES = ['behind', 'ahead'] as const;
const STUDY_VIEWS: [string, string, number][] = [
  ['hero', '#vHero canvas', 0],
  ['air', '#vAir canvas[role=img]', 0],
  ['demo', '#vDemo canvas', 0],
  ['grass', '#w-grass canvas', 0],
  ['seedling', '#w-seedling canvas', 0],
];
const study = (): Shot[] => {
  const out: Shot[] = [];
  for (const tod of TODS)
    for (const side of SIDES) {
      const hash =
        `tod=${tod}&sun=0.64,${tod === 'dusk' ? 0.56 : tod === 'night' ? 0.3 : 0.34},` +
        `${side}&no=4127&t=12&grow=1&moon=0.42&theme=light`;
      for (const [view, el, index] of STUDY_VIEWS)
        out.push({
          name: `study-${view}-${tod}-${side}`,
          url: `/study/study.html#${hash}`,
          el,
          index,
          wait: 2500,
          // the frame's time, and the hints over a view: not the picture, and a port draws neither
          hide: '.ms, .cv > :not(canvas)',
        });
    }
  return out;
};

// The explorer: its five styles by Day and by Night, the skin and then the bones; its palettes in the Ink style.
const STYLES = ['silhouette', 'contour', 'transparent', 'ink', 'glow'] as const;
const PALETTES = ['board', 'gilded', 'water', 'ember', 'frost'] as const;
const explorer = (): Shot[] => {
  const out: Shot[] = [];
  const at = (name: string, hash: string): Shot => ({
    name,
    page: '/human-form/explorer.html',
    url:
      '/human-form/explorer.html#yaw=30&pitch=0&pose=standing&reduced=1&breath=0&handles=0&colour=none&scene=plain' +
      `&${hash}`,
    el: '#cvUi',
    wait: 4000,
    // the explorer's buttons and words over the figure: not the picture
    hide: '#stage > :not(canvas)',
  });
  for (const style of STYLES)
    for (const theme of ['day', 'night'])
      for (const layers of ['clothes,skin', 'skin,bones'])
        out.push(
          at(
            `body-${style}-${theme}-${layers.replace(',', '+')}`,
            `style=${style}&theme=${theme}&layers=${layers}&palette=board`,
          ),
        );
  for (const palette of PALETTES)
    out.push(at(`body-palette-${palette}`, `style=ink&theme=day&layers=clothes,skin&palette=${palette}`));
  return out;
};

// The core's own pages: the scene at three times of day and divided onto the plants at night, and the top of the ink
// pages (their figures), as the tag drew them.
const ink = (): Shot[] => {
  const page = (name: string, url: string, el: string, most?: number): Shot => ({
    name: `ink-${name}`,
    url: `/ink-look/${url}`,
    el,
    wait: 3000,
    ...(most ? { most } : {}),
  });
  return [
    page('scene-day', 'phylomorph/scene.html?day&t=6700', 'html', 2400),
    page('scene-dusk', 'phylomorph/scene.html?dusk&t=6700', 'html', 2400),
    page('scene-night', 'phylomorph/scene.html?night&t=6700', 'html', 2400),
    page('scene-onto', 'phylomorph/scene.html?night&t=5040&scope=person&onto=plants&drops=1', 'html', 2400),
    page('studies', 'phylomorph/ink.html', 'html', 2600),
    page('core', 'ink/core.html', 'html', 2600),
    page('ten-breaths', 'explorers/ten-breaths.html', 'html', 2400),
  ];
};

// The port: the same views, drawn by the pages on the ink core (docs/ as built), under the same names,
// so diff lines them
// up. A view is listed here once it is ported.
const ported = (): Shot[] => [
  { name: 'body-ink-day-clothes+skin', url: '/port/phylomorph/body.html', el: '#body-view', wait: 3000 },
  { name: 'ink-core', url: '/port/ink/core.html', el: 'html', wait: 3000, most: 2600 },
  ...['grass', 'seedling', 'shrub', 'branch', 'flower', 'head'].map((id) => ({
    name: `study-${id}-day-ahead`,
    url: '/port/phylomorph/plant.html',
    el: `#${({ grass: 'grass-seeds', branch: 'spring', head: 'seedhead' } as Record<string, string>)[id] ?? id}`,
    wait: 2500,
  })),
  {
    name: 'study-hero-day-ahead',
    url: '/port/phylomorph/plant.html',
    el: '#backlight',
    wait: 2500,
  },
];

// ---------------------------------------------------------------- serving the originals
const TYPES: Record<string, string> = {
  '.html': 'text/html',
  '.json': 'application/json',
  '.txt': 'text/plain',
  '.bin': 'application/octet-stream',
  '.js': 'text/javascript',
};
function serve(studyDir: string, inkDir: string): Promise<{ server: Server; port: number }> {
  const roots: Record<string, string> = {
    study: studyDir,
    'human-form': join(ROOT, 'docs/human-form'),
    'ink-look': join(inkDir, 'docs'),
    port: join(ROOT, 'docs'),
  };
  const server = createServer((req, res) => {
    const path = decodeURIComponent((req.url ?? '/').split(/[?#]/)[0] ?? '/');
    const [, top = '', ...rest] = path.split('/');
    const base = roots[top];
    const file = base ? resolve(base, rest.join('/')) : '';
    if (!base || !file.startsWith(base) || !existsSync(file)) {
      res.statusCode = 404;
      res.end();
      return;
    }
    res.setHeader('content-type', TYPES[extname(file)] ?? 'application/octet-stream');
    res.end(readFileSync(file));
  });
  return new Promise((r) =>
    server.listen(0, '127.0.0.1', () => {
      const a = server.address();
      r({ server, port: typeof a === 'object' && a ? a.port : 0 });
    }),
  );
}

// ---------------------------------------------------------------- one headless Chrome, driven over its debugging port
interface Cdp {
  send(method: string, params?: object): Promise<{ result?: Record<string, unknown>; error?: { message: string } }>;
  /** the next time Chrome sends this event */
  once(method: string): Promise<void>;
  /** every time Chrome sends this event */
  on(method: string, f: (params: Record<string, unknown>) => void): void;
  close(): void;
}
async function chrome(): Promise<Cdp> {
  if (!CHROME) throw new Error('no Chrome found (set CHROME)');
  const profile = mkdtempSync(join(tmpdir(), 'reference-'));
  const proc = launchChrome(
    CHROME,
    [
      '--headless=new',
      '--mute-audio',
      '--use-angle=metal',
      '--hide-scrollbars',
      '--force-color-profile=srgb',
      '--remote-debugging-port=0',
      `--user-data-dir=${profile}`,
      'about:blank',
    ],
    { stdio: 'ignore' },
  );
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
  let url = '';
  let lastErr: unknown;
  for (let i = 0; i < 100 && !url; i++) {
    try {
      const tabs = (await (await fetch(`http://127.0.0.1:${portOf(proc)}/json`)).json()) as {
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
  const pend = new Map<number, (v: never) => void>();
  const waiting = new Map<string, (() => void)[]>();
  const always = new Map<string, ((p: Record<string, unknown>) => void)[]>();
  ws.addEventListener('message', (m) => {
    const d = JSON.parse(String(m.data));
    if (d.id) pend.get(d.id)?.(d as never);
    else if (d.method) {
      for (const f of always.get(d.method) ?? []) f(d.params ?? {});
      for (const f of waiting.get(d.method) ?? []) f();
      waiting.delete(d.method);
    }
  });
  return {
    on: (method, f) => always.set(method, [...(always.get(method) ?? []), f]),
    once: (method) => new Promise((r) => waiting.set(method, [...(waiting.get(method) ?? []), r])),
    send: (method, params = {}) =>
      new Promise((r) => {
        const i = ++id;
        pend.set(i, r);
        ws.send(JSON.stringify({ id: i, method, params }));
      }),
    close: () => {
      ws.close();
      proc.kill();
    },
  };
}

/** Load a page afresh (a hash change alone would not reload it) and let it settle. */
async function load(c: Cdp, port: number, s: Shot): Promise<void> {
  await c.send('Page.navigate', { url: 'about:blank' });
  // virtual time: the page's clock runs only as far as the budget, the same on every load, so what still eases under
  // reduced motion (a glow settling, a drop arriving) is at one moment
  await c.send('Emulation.setVirtualTimePolicy', { policy: 'pause' });
  await c.send('Page.navigate', { url: `http://127.0.0.1:${port}${s.url}` });
  const done = c.once('Emulation.virtualTimeBudgetExpired');
  await c.send('Emulation.setVirtualTimePolicy', {
    policy: 'pauseIfNetworkFetchesPending',
    budget: s.wait ?? 2000,
  });
  await done;
}
/** One shot of the page as loaded (or, on a page that applies its address live, after setting this shot's). */
async function picture(c: Cdp, s: Shot): Promise<Buffer> {
  if (s.page) {
    await c.send('Runtime.evaluate', { expression: `location.hash = ${JSON.stringify(s.url.split('#')[1] ?? '')}` });
    const ran = c.once('Emulation.virtualTimeBudgetExpired');
    await c.send('Emulation.setVirtualTimePolicy', { policy: 'pauseIfNetworkFetchesPending', budget: 900 });
    await ran;
  }
  const box = await c.send('Runtime.evaluate', {
    returnByValue: true,
    awaitPromise: true,
    expression: `(async () => { await document.fonts.ready;
      if (${JSON.stringify(s.hide ?? '')}) {
        const st = document.createElement('style');
        st.textContent = ${JSON.stringify(s.hide ?? '')} + '{visibility:hidden!important}'; document.head.append(st); }
      const e = document.querySelectorAll(${JSON.stringify(s.el)})[${s.index ?? 0}]; if (!e) return null;
      e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect();
      return { x: r.left + scrollX, y: r.top + scrollY, width: r.width, height: Math.min(r.height, ${s.most ?? 1e9}) };
        })()`,
  });
  type Box = { x: number; y: number; width: number; height: number };
  const found = box.result?.['result'] as { value: Box | null } | undefined;
  const clip = found ? found.value : null;
  if (!clip || clip.width < 4 || clip.height < 4) throw new Error(`${s.name}: no ${s.el} on ${s.url}`);
  // frames after scrolling it into view (views draw only on screen): virtual time runs on for a moment
  const ran = c.once('Emulation.virtualTimeBudgetExpired');
  await c.send('Emulation.setVirtualTimePolicy', { policy: 'pauseIfNetworkFetchesPending', budget: 600 });
  await ran;
  const shot = await c.send('Page.captureScreenshot', {
    format: 'png',
    captureBeyondViewport: true,
    clip: { ...clip, scale: 1 },
  });
  if (shot.error) throw new Error(`${s.name}: ${shot.error.message}`);
  return Buffer.from(String(shot.result?.['data']), 'base64');
}

async function shoot(dir: string, only: string, isPort = false): Promise<void> {
  const studyDir = mkdtempSync(join(tmpdir(), 'study-'));
  writeFileSync(
    join(studyDir, 'study.html'),
    execFileSync('git', ['show', `${STUDY_TAG}:docs/vegetation/study.html`], { cwd: ROOT, maxBuffer: 1 << 26 }),
  );
  const inkDir = mkdtempSync(join(tmpdir(), 'ink-look-'));
  execFileSync('sh', ['-c', `git archive ${INK_TAG} docs | tar -x -C "${inkDir}"`], { cwd: ROOT });
  mkdirSync(dir, { recursive: true });
  const { server, port } = await serve(studyDir, inkDir);
  const c = await chrome();
  const t0 = performance.now();
  const unsteady: string[] = [];
  try {
    await c.send('Page.enable');
    // tall enough that every view is on screen at load (views draw only on screen, and time runs only while loading)
    await c.send('Emulation.setDeviceMetricsOverride', {
      width: 1280,
      height: 7000,
      deviceScaleFactor: 1,
      mobile: false,
    });
    // reduced motion: the originals' own still mode (nothing flutters;
    // the air is held at t), so a picture is one moment
    await c.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    // what the pages say went wrong, said here
    await c.send('Runtime.enable');
    c.on('Runtime.consoleAPICalled', (p) => {
      if (p['type'] !== 'error' && p['type'] !== 'warning') return;
      const args = (p['args'] as { value?: unknown; description?: string }[] | undefined) ?? [];
      process.stdout.write(
        `page ${String(p['type'])}: ${args.map((x) => x.description ?? String(x.value)).join(' ')}\n`,
      );
    });
    c.on('Runtime.exceptionThrown', (p) => {
      const d = p['exceptionDetails'] as { exception?: { description?: string }; text?: string } | undefined;
      process.stdout.write(`page error: ${d?.exception?.description ?? d?.text ?? '?'}\n`);
    });
    const shots = (isPort ? ported() : [...study(), ...explorer(), ...ink()]).filter((s) => s.name.includes(only));
    // each page is loaded twice, and each of its shots taken from both: a shot is a reference only if the two agree to
    // within a level (the GPU's rounding)
    const pages = new Map<string, Shot[]>();
    for (const s of shots) pages.set(s.page ?? s.url, [...(pages.get(s.page ?? s.url) ?? []), s]);
    for (const group of pages.values()) {
      const first = group[0] as Shot;
      const taken: Buffer[][] = [];
      for (let k = 0; k < 2; k++) {
        await load(c, port, first);
        const row: Buffer[] = [];
        for (const s of group) row.push(await picture(c, s));
        if (k === 0 && process.env['REF_EVAL']) {
          const r = await c.send('Runtime.evaluate', {
            expression: process.env['REF_EVAL'],
            returnByValue: true,
            awaitPromise: true,
          });
          process.stdout.write(`eval: ${JSON.stringify(r.result?.['result'] ?? r.result)}\n`);
        }
        taken.push(row);
      }
      for (const [i, s] of group.entries()) {
        const a = taken[0]?.[i] as Buffer;
        const b = taken[1]?.[i] as Buffer;
        const same = a.equals(b) || (await compare(c, a, b)).max <= 1;
        if (!same) {
          unsteady.push(s.name);
          mkdirSync(join(dir, 'again'), { recursive: true });
          writeFileSync(join(dir, 'again', `${s.name}.png`), b);
        }
        writeFileSync(join(dir, `${s.name}.png`), a);
        process.stdout.write(`${same ? 'ok  ' : 'MOVES'} ${s.name}\n`);
      }
    }
    process.stdout.write(`${shots.length} shots in ${((performance.now() - t0) / 1000).toFixed(1)} s, into ${dir}\n`);
    if (unsteady.length)
      process.stdout.write(
        `not the same twice (not yet references; pixels are compared with the diff): ${unsteady.join(', ')}\n`,
      );
  } finally {
    c.close();
    server.close();
  }
}

// ---------------------------------------------------------------- the diff, done in the browser (it reads PNGs;
// node alone does not)
interface Compared {
  /** pixels whose largest channel changed by more than 8 */
  changed: number;
  /** the largest change of any channel */
  max: number;
  total: number;
  mean: number;
  /** the change as a picture (data: URL) */
  png: string;
}
async function compare(c: Cdp, a: Buffer, b: Buffer): Promise<Compared> {
  const ua = `data:image/png;base64,${a.toString('base64')}`;
  const ub = `data:image/png;base64,${b.toString('base64')}`;
  const r = await c.send('Runtime.evaluate', {
    awaitPromise: true,
    returnByValue: true,
    expression: `(async () => {
      const load = (u) => new Promise((ok, no) => {
        const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = u; });
      const [A, B] = await Promise.all([load(${JSON.stringify(ua)}), load(${JSON.stringify(ub)})]);
      const w = Math.min(A.width, B.width), h = Math.min(A.height, B.height);
      const px = (I) => { const c = new OffscreenCanvas(w, h), g = c.getContext('2d'); g.drawImage(I, 0, 0);
        return g.getImageData(0, 0, w, h).data; };
      const p = px(A), q = px(B), c = new OffscreenCanvas(w, h), g = c.getContext('2d'), d = g.createImageData(w, h);
      let changed = 0, max = 0, sum = 0;
      for (let i = 0; i < p.length; i += 4) {
        const e = Math.max(Math.abs(p[i] - q[i]), Math.abs(p[i + 1] - q[i + 1]), Math.abs(p[i + 2] - q[i + 2]));
        if (e > 8) changed++; if (e > max) max = e; sum += e;
        const v = Math.min(255, e * 4); d.data[i] = v; d.data[i + 1] = v * 0.35; d.data[i + 2] = 0; d.data[i + 3] = 255;
      }
      g.putImageData(d, 0, 0);
      const blob = await c.convertToBlob({ type: 'image/png' });
      const u = await new Promise((ok) => {
        const f = new FileReader(); f.onload = () => ok(f.result); f.readAsDataURL(blob); });
      return { changed, max, total: w * h, mean: sum / (w * h), png: u };
    })()`,
  });
  const x = (r.result?.['result'] as { value?: Compared } | undefined)?.value;
  if (!x) throw new Error(`the diff failed: ${JSON.stringify(r.result?.['exceptionDetails'] ?? r.error)}`);
  return x;
}

async function diff(a: string, b: string, out: string): Promise<void> {
  const names = readdirSync(a).filter((f) => f.endsWith('.png') && existsSync(join(b, f)));
  if (!names.length) throw new Error(`no shot is in both ${a} and ${b}`);
  mkdirSync(out, { recursive: true });
  const c = await chrome();
  const rows: { name: string; changed: number; max: number; total: number; mean: number }[] = [];
  try {
    await c.send('Page.enable');
    for (const n of names) {
      const x = await compare(c, readFileSync(join(a, n)), readFileSync(join(b, n)));
      writeFileSync(join(out, n), Buffer.from(x.png.split(',')[1] ?? '', 'base64'));
      rows.push({ name: n.replace(/\.png$/, ''), changed: x.changed, max: x.max, total: x.total, mean: x.mean });
    }
  } finally {
    c.close();
  }
  const rel = (d: string, n: string) => join(resolve(d), `${n}.png`);
  writeFileSync(
    join(out, 'index.html'),
    `<!DOCTYPE html><meta charset="utf-8"><title>Reference diff</title><style>body{font:14px ` +
      `system-ui;margin:16px;background:#111;color:#ddd}
    img{max-width:32vw;height:auto;margin-right:6px}h3{margin:18px 0 6px}</style><h1>${a} vs ${b}</h1>${rows
      .map(
        (r) =>
          `<h3>${r.name}: ${((100 * r.changed) / r.total).toFixed(2)}% changed, largest ${r.max},
            mean ${r.mean.toFixed(2)}</h3><img src="file://${rel(a, r.name)}"><img src="file://${rel(
              b,
              r.name,
            )}"><img src="${r.name}.png">`,
      )
      .join('')}`,
  );
  for (const r of rows.sort((p, q) => q.changed - p.changed))
    process.stdout.write(
      `${r.name.padEnd(44)} ${((100 * r.changed) / r.total).toFixed(2).padStart(6)}% changed  largest ` +
        `${String(r.max).padStart(3)}  mean ${r.mean.toFixed(2)}\n`,
    );
  process.stdout.write(`the pictures side by side: ${join(resolve(out), 'index.html')}\n`);
}

const [cmd, ...args] = process.argv.slice(2);
const flags = Object.fromEntries(args.filter((x) => x.startsWith('--')).map((x) => x.slice(2).split('=')));
const pos = args.filter((x) => !x.startsWith('--'));
if (cmd === 'shoot') await shoot(pos[0] ?? join(ROOT, 'refs/look/originals'), String(flags['only'] ?? ''));
else if (cmd === 'port') await shoot(pos[0] ?? join(ROOT, 'refs/look/port'), String(flags['only'] ?? ''), true);
else if (cmd === 'diff' && pos[0] && pos[1]) await diff(pos[0], pos[1], pos[2] ?? join(ROOT, 'refs/look/diff'));
else {
  process.stdout.write('node scripts/reference.ts shoot|port [dir] [--only=name] | diff a b [out]\n');
  process.exitCode = 1;
}
