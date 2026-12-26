// GPU ms per frame of the water lab (/water2/), desktop and phone:
// node scripts/water-cost.ts [--scene boiling] [--frames 90] [--old] [--grid N] [--page water2/index.html] [--timeout
// 120000]
// One load per size (desktop 1280x720 dpr 1; phone 390x844 dpr 3, touch), the scene opened by its id,
// then a timer query (EXT_disjoint_timer_query_webgl2) round each animation frame's callback:
// the median and p10-p90 of the
// frames' GPU ms. The wave step alone: a second run with a query on each draw into a framebuffer of the page's own.
// --old runs the old step (globalThis.phyWaterStep = 'old'), for the before. Fails without the timer query.
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launchChrome, portOf } from './browser.ts';

const CHROME = [
  process.env['CHROME'],
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].find((p) => p && existsSync(p));
const DOCS = new URL('../docs/phylomorph/', import.meta.url).pathname;
const args = process.argv.slice(2);
const flag = (n: string, d: string): string => {
  const i = args.indexOf(`--${n}`);
  return i >= 0 ? (args[i + 1] ?? d) : d;
};
const page = flag('page', 'water2/index.html');
const scene = flag('scene', 'boiling');
const frames = Number(flag('frames', '90'));
const old = args.includes('--old');
const oldDraw = args.includes('--old-draw'); // the old marches with the new wave step
const grid = flag('grid', '');
const timeout = Number(flag('timeout', '120000'));
const fail = (m: string): never => {
  process.stderr.write(`water-cost: ${m}\n`);
  process.exit(1);
};
if (!CHROME) fail('no Chrome (set CHROME to its path)');
if (!existsSync(join(DOCS, 'water2/main.js'))) fail('the pages are not built: run npm run build first');

const INJECT = `(() => {
  ${old ? "globalThis.phyWaterStep = 'old'; globalThis.phyWaterDraw = 'old';" : ''}
  ${oldDraw ? "globalThis.phyWaterDraw = 'old';" : ''}
  ${grid ? `globalThis.phyWaterGrid = ${Number(grid)};` : ''}
  const W = (window.__cost = {
    partQs: [], parts: false, ctx: null, ext: null, qs: [], on: false, step: false, mine: [] });
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (...a) {
    const c = getContext.apply(this, a);
    if (c && a[0] === 'webgl2' && !W.ctx) { W.ctx = c; W.ext = c.getExtension('EXT_disjoint_timer_query_webgl2'); }
    return c;
  };
  // the wave step draws into framebuffers of its own (the figure's maps, which a scene without a person lacks,
  // are the only others): in W.step mode each such draw gets a query of its own,
  // and a frame's are summed (a query cannot nest in the frame's)
  const P = WebGL2RenderingContext.prototype;
  const draw = P.drawArrays;
  W.frames = [];
  P.drawArrays = function (...a) {
    if (!W.step || !W.on || !this.getParameter(this.FRAMEBUFFER_BINDING)) return draw.apply(this, a);
    const q = this.createQuery();
    this.beginQuery(W.ext.TIME_ELAPSED_EXT, q);
    const r = draw.apply(this, a);
    this.endQuery(W.ext.TIME_ELAPSED_EXT);
    W.mine.push(q);
    return r;
  };
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => raf((t) => {
    if (!W.on || !W.ext) return cb(t);
    if (W.parts) {
      // the frame's phases (engine.ts, phyWaterPhase), each with a query of its own:
      // the step's draws and the phases are summed by name
      W.cur = null; W.mine = [];
      globalThis.phyWaterPhase = (name) => {
        if (W.cur) W.ctx.endQuery(W.ext.TIME_ELAPSED_EXT);
        W.cur = null;
        if (name === 'end') return;
        const q = W.ctx.createQuery();
        W.ctx.beginQuery(W.ext.TIME_ELAPSED_EXT, q);
        W.cur = q; W.mine.push([name, q]);
      };
      cb(t);
      if (W.cur) { W.ctx.endQuery(W.ext.TIME_ELAPSED_EXT); W.cur = null; }
      W.partQs.push(W.mine);
      return;
    }
    if (W.step) {
      W.mine = [];
      cb(t);
      W.qs.push(W.mine);
      return;
    }
    const q = W.ctx.createQuery();
    W.ctx.beginQuery(W.ext.TIME_ELAPSED_EXT, q);
    cb(t);
    W.ctx.endQuery(W.ext.TIME_ELAPSED_EXT);
    W.qs.push([q]);
  });
  W.measureParts = async (n) => {
    W.partQs = []; W.parts = true; W.on = true;
    while (W.partQs.length < n) await new Promise((r) => setTimeout(r, 50));
    W.on = false; W.parts = false;
    await new Promise((r) => setTimeout(r, 300));
    const c = W.ctx;
    const sums = {};
    for (const f of W.partQs) for (const [name, q] of f) {
      for (let i = 0; i < 100 && !c.getQueryParameter(q, c.QUERY_RESULT_AVAILABLE);
        i++) await new Promise((r) => setTimeout(r, 20));
      (sums[name] ||= []).push(c.getQueryParameter(q, c.QUERY_RESULT) / 1e6);
    }
    return sums;
  };
  W.measure = async (n) => {
    W.qs = []; W.on = true;
    while (W.qs.length < n) await new Promise((r) => setTimeout(r, 50));
    W.on = false;
    await new Promise((r) => setTimeout(r, 300));
    const c = W.ctx;
    const out = [];
    for (const qs of W.qs) {
      let t = 0;
      for (const q of qs) {
        for (let i = 0; i < 100 && !c.getQueryParameter(q, c.QUERY_RESULT_AVAILABLE);
          i++) await new Promise((r) => setTimeout(r, 20));
        t += c.getQueryParameter(q, c.QUERY_RESULT) / 1e6;
      }
      out.push(t);
    }
    return { ms: out, disjoint: !!c.getParameter(W.ext.GPU_DISJOINT_EXT) };
  };
})();`;

const types: Record<string, string> = {
  html: 'text/html',
  js: 'text/javascript',
  json: 'application/json',
  map: 'application/json',
  png: 'image/png',
};
const server = createServer((req, res) => {
  const name =
    decodeURIComponent((req.url ?? '/').split(/[?#]/)[0] ?? '')
      .replace(/^\/+/, '')
      .replace(/\.\.+/g, '') || 'index.html';
  try {
    res.writeHead(200, { 'content-type': types[name.split('.').pop() ?? ''] ?? 'application/octet-stream' });
    res.end(readFileSync(join(DOCS, name)));
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT') process.stderr.write(`serve ${name}: ${e}; answered 404\n`);
    res.writeHead(404).end();
  }
});
await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
const served = (server.address() as { port: number }).port;
const dir = mkdtempSync(join(tmpdir(), 'water-cost-'));
const chrome = launchChrome(
  CHROME as string,
  [
    '--headless=new',
    '--mute-audio',
    '--hide-scrollbars',
    '--ignore-gpu-blocklist',
    '--remote-debugging-port=0',
    `--user-data-dir=${join(dir, 'profile')}`,
    'about:blank',
  ],
  { stdio: 'ignore' },
);
const done = (code: number): never => {
  chrome.kill('SIGKILL');
  server.close();
  process.exit(code);
};
setTimeout(() => {
  process.stderr.write(`water-cost: timed out after ${timeout} ms\n`);
  done(1);
}, timeout).unref();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
try {
  let url = '';
  let lastErr: unknown;
  for (let i = 0; i < 200 && !url; i++) {
    try {
      const tabs = (await (await fetch(`http://127.0.0.1:${portOf(chrome)}/json`)).json()) as {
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
  type Reply = { result?: { result?: { value?: unknown }; exceptionDetails?: unknown }; error?: unknown };
  const pend = new Map<number, (v: Reply) => void>();
  ws.addEventListener('message', (m) => {
    const d = JSON.parse(String(m.data));
    if (d.id) pend.get(d.id)?.(d);
    if (d.method === 'Runtime.exceptionThrown')
      process.stderr.write(
        `page error: ${JSON.stringify(d.params.exceptionDetails?.exception?.description).slice(0, 600)}\n`,
      );
  });
  const send = (method: string, params = {}) =>
    new Promise<Reply>((r) => {
      const i = ++id;
      pend.set(i, r);
      ws.send(JSON.stringify({ id: i, method, params }));
    });
  const ev = async (expr: string): Promise<unknown> => {
    const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.result?.exceptionDetails || r.error)
      fail(`page: ${JSON.stringify(r.result?.exceptionDetails ?? r.error).slice(0, 400)}`);
    return r.result?.result?.value;
  };
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Page.addScriptToEvaluateOnNewDocument', { source: INJECT });
  const q = (xs: number[], p: number) =>
    [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(p * (xs.length - 1) + 0.5))] ?? 0;
  const spread = (xs: number[]) =>
    `${q(xs, 0.5).toFixed(2)} ms (p10 ${q(xs, 0.1).toFixed(2)}, p90 ${q(xs, 0.9).toFixed(2)})`;
  for (const [label, w, h, dpr, mobile] of [
    ['desktop 1280x720 dpr1', 1280, 720, 1, false],
    ['phone 390x844 dpr3', 390, 844, 3, true],
  ] as const) {
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: dpr, mobile });
    await send('Emulation.setTouchEmulationEnabled', { enabled: mobile });
    await send('Page.navigate', { url: 'about:blank' });
    await sleep(200);
    await send('Page.navigate', { url: `http://127.0.0.1:${served}/${page}` });
    for (let i = 0; i < 300 && (await ev('window.__ready === "ready"')) !== true; i++) await sleep(100);
    if ((await ev('window.__ready === "ready"')) !== true) fail(`${label}: the page did not become ready`);
    if ((await ev('!!window.__cost.ext')) !== true) fail('no EXT_disjoint_timer_query_webgl2 here');
    await ev(`window.__open(${JSON.stringify(scene)})`);
    await sleep(1500);
    const touch = await ev('matchMedia("(pointer: coarse)").matches');
    const measure = async (step: boolean) => {
      await ev(`window.__cost.step = ${step}`);
      await sleep(500);
      const r = JSON.parse(String(await ev(`window.__cost.measure(${frames}).then(JSON.stringify)`))) as {
        ms: number[];
        disjoint: boolean;
      };
      if (r.disjoint)
        process.stderr.write(`water-cost: ${label}: the GPU timer was disjoint; the numbers are unreliable\n`);
      return r.ms;
    };
    const run = await measure(false);
    const still = await measure(true);
    await ev('window.__cost.step = false');
    if (!old && !oldDraw) {
      const sums = JSON.parse(String(await ev(`window.__cost.measureParts(${frames}).then(JSON.stringify)`))) as Record<
        string,
        number[]
      >;
      const mesh = JSON.stringify(await ev('window.__mesh()'));
      process.stdout.write(
        `  parts (median ms): ${Object.entries(sums)
          .map(([k, v]) => `${k} ${q(v, 0.5).toFixed(2)}`)
          .join(', ')}; last frame's water tiles ${mesh}\n`,
      );
    }
    process.stdout.write(
      `${label} (pointer coarse: ${touch}; ${old ? 'old step' : 'fast step'}${grid ? `, grid ${grid}` : ''}; scene ` +
        `${scene}): frame GPU ${spread(run)} over ${run.length} frames; the wave step's own draws ` +
        `${spread(still)}\n`,
    );
  }
  done(0);
} catch (e) {
  process.stderr.write(`water-cost: ${e instanceof Error ? (e.stack ?? e.message) : e}\n`);
  done(1);
}
