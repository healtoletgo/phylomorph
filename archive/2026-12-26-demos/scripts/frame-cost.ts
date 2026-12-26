// Where the frame time goes (Land study). Drives headless Chrome with the GPU on, loads land.html,
// sweeps the sun slider, and reports
// load-to-first-frame, CPU ms per frame, and GPU ms per frame total and by part,
// at 1280x720 and at a phone's 390x844 at dpr 3.
//   npm run cost [-- --quick] [--frames 48] [--timeout 120000]          Landfall (landfall/index.html),
//   desktop and phone: GPU ms per frame, total and by program
//   npm run cost -- --page land.html [--shaders]                         the old Land study (abandoned):
//   the rest of this header is about it
// Steady by construction: one load per size, WARM frames dropped, then the median and p10-p90 of per-frame GPU ms over
// a fixed set of sun
// positions. Part differences run base and variant interleaved (A B A B ...)
// and report the median difference with its spread; a spread
// that spans zero is noise. --quick: totals only. --shaders: add the shader-edit rows (a reload each,
// so slower and not interleaved).
// The GPU by part: EXT_disjoint_timer_query_webgl2 on every draw, grouped by program (field, piece, mesh, contour,
// surface, light,
// ink, sky, tone). What no draw call separates (the air march, the moon's second march) is switched off in
// turn (uniform or shader source edited by a script injected before the page,
// so the page itself is untouched) and the GPU total is
// differenced. Needs the timer query: fails without it.

import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MEASURED } from '../src/landfall/ui/now.ts';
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
const pageFlag = flag('page', '');
// Landfall (the default) draws on their own and are timed as they come
const landfall = pageFlag === '' || pageFlag.startsWith('landfall/');
const page = pageFlag === '' ? 'landfall/index.html' : pageFlag;
const quick = args.includes('--quick');
// timed frames per measure: the sun cycles through 8 fixed positions
const frames = Number(flag('frames', quick ? '32' : '48'));
const WARM = 8; // frames dropped first: shaders compile, textures bake
const BLOCKS = 5; // A B A B ... blocks per interleaved difference
const BLOCK = 8; // frames per block (one full cycle of the 8 sun positions)
const shaders = args.includes('--shaders'); // the shader-edit rows: one page reload each, not interleaved
const timeout = Number(flag('timeout', '180000'));
const fail = (m: string): never => {
  process.stderr.write(`cost: ${m}\n`);
  process.exit(1);
};
if (!CHROME) fail('no Chrome (set CHROME to its path)');
if (
  !existsSync(
    join(DOCS, landfall ? (page.split('#')[0] ?? page).replace(/index\.html$/, 'main.js') : 'terrain/main.js'),
  )
)
  fail('the pages are not built (docs/phylomorph/*.html are generated): run npm run build first');

// runs in the page before anything else
const EDIT = flag('edit', '').split('=>');
const SCALE = flag('scale', '');
const INJECT = `(() => {
  ${SCALE ? `globalThis.phyScale = ${Number(SCALE)};` : ''}
  const P = WebGL2RenderingContext.prototype;
  const W = (window.__cost = {
    kind: 'sun', off: new Set(), edits: ${JSON.stringify(EDIT.length === 2 ? [EDIT] : [])}, first: 0, ctxs: [],
    draws: 0, timed: false, log: [], ext: null, renderer: '' });
  const wrap = (name, f) => { const o = P[name]; P[name] = function (...a) { return f.call(this, o, a); }; };
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (...a) {
    const c = getContext.apply(this, a);
    if (c && a[0] === 'webgl2' && !W.ctxs.includes(c)) {
      W.ctxs.push(c);
      const d = c.getExtension('WEBGL_debug_renderer_info');
      if (d) W.renderer = c.getParameter(d.UNMASKED_RENDERER_WEBGL);
      W.ext = c.getExtension('EXT_disjoint_timer_query_webgl2');
    }
    return c;
  };
  const nameOf = (p) => (p && p.label) || '?'; // the renderer names each program when it makes it (prog in ink/gl.ts)
  wrap('shaderSource', function (o, [s, src]) {
    for (const [from, to] of W.edits) src = src.split(from).join(to); return o.call(this, s, src); });
  wrap('useProgram', function (o, [p]) { this.__p = p; return o.call(this, p); });
  wrap('getUniformLocation', function (o, [p, n]) {
    const l = o.call(this, p, n); if (l) { l.__n = n; l.__p = nameOf(p); } return l; });
  wrap('generateMipmap', function (o, a) { if (W.off.has('mip')) return; return o.apply(this, a); });
  wrap('uniform4f', function (o, [l, x, y, z, w]) {
    if (W.off.has('air') && l && l.__n === 'uAP' && l.__p === 'ink') w = 0; return o.call(this, l, x, y, z, w); });
  for (const k of ['drawArrays', 'drawArraysInstanced', 'drawElements', 'drawElementsInstanced']) {
    wrap(k, function (o, a) {
      const n = nameOf(this.__p);
      if (!W.first) W.first = performance.now();
      W.draws++;
      if (W.off.has(n)) return;
      if (W.off.has('small') && this.isEnabled(this.SCISSOR_TEST)) {
        const b = this.getParameter(this.SCISSOR_BOX);
        if (Math.max(b[2], b[3]) < 300 && (n === 'ink' || (n === 'field' && !(a[3] > 1)))) return; }
      if (W.whole && W.ext) {
        if (!W.wq) { W.wq = [this, this.createQuery()]; this.beginQuery(W.ext.TIME_ELAPSED_EXT, W.wq[1]);
        } return o.apply(this, a); }
      if (!W.timed || !W.ext) return o.apply(this, a);
      const q = this.createQuery();
      this.beginQuery(W.ext.TIME_ELAPSED_EXT, q);
      const r = o.apply(this, a);
      this.endQuery(W.ext.TIME_ELAPSED_EXT);
      W.log.push([this, q, n,
        (n === 'ink' ? '' : n + ' ') +
          (this.isEnabled(this.SCISSOR_TEST) ? this.getParameter(this.SCISSOR_BOX).slice(2).join('x') : '') +
          (a[3] > 1 ? '*' + a[3] : ''), W.cur]);
      return r;
    });
  }
  W.gl = {}; W.glOn = false;
  for (const k of Object.getOwnPropertyNames(P)) {
    const d = Object.getOwnPropertyDescriptor(P, k);
    if (!d || typeof d.value !== 'function' || k === 'constructor') continue;
    const f = d.value;
    P[k] = function (...a) {
      if (!W.glOn) return f.apply(this, a); const t = performance.now(); const r = f.apply(this, a);
      const e = W.gl[k] ?? (W.gl[k] = [0, 0]); e[0] += performance.now() - t; e[1]++; return r; };
  }
  // gl.finish() returns at once on ANGLE Metal; reading one pixel back of the default framebuffer waits for the frame's
  // GPU work
  const px = new Uint8Array(4);
  W.finish = () => { for (const c of W.ctxs) {
    c.bindFramebuffer(c.FRAMEBUFFER, null); c.readPixels(0, 0, 1, 1, c.RGBA, c.UNSIGNED_BYTE, px); } };
  // the page draws in its animation frame: time each frame's callbacks, then wait for the GPU
  const raf = window.requestAnimationFrame.bind(window);
  W.samples = []; W.onframe = null; W.cur = 0;
  window.requestAnimationFrame = (cb) => raf((t) => {
    W.cur = W.samples.length;
    const d0 = W.draws, t0 = performance.now();
    cb(t);
    if (W.wq) { W.wq[0].endQuery(W.ext.TIME_ELAPSED_EXT); W.wl.push(W.wq); W.wq = null; }
    const t1 = performance.now();
    if (W.draws !== d0) { W.finish(); W.samples.push([t1 - t0, performance.now() - t0]); W.onframe?.(); }
  });
  W.wl = []; W.whole = false;
  // the frame's true GPU time: one query round the whole frame's draws (a query per draw splits the tiled GPU's passes
  // and costs more)
  W.sweepWhole = async (n) => {
    W.whole = true; W.wl = [];
    await W.sweep(n, false);
    W.whole = false;
    const v = W.wl.map(([c, q]) => c.getQueryParameter(q, c.QUERY_RESULT) / 1e6).sort((x, y) => x - y);
    return { med: v[Math.floor(v.length / 2)] ?? 0, p10: v[Math.floor(v.length * 0.1)] ?? 0,
      p90: v[Math.floor(v.length * 0.9)] ?? 0, n: v.length };
  };
  W.sweep = async (n, timed) => {
    W.timed = timed; W.log = []; W.draws = 0; W.samples = [];
    for (let i = 0; i < n; i++) {
      const got = new Promise((r) => { W.onframe = r; setTimeout(r, 1000); });
      const c = document.getElementById(W.kind === 'ozoom' ? 'land-view' : 'eye-view');
      if (W.kind === 'turn') {
        // a turn: drag one finger a step across (the pointer capture is not real here)
        c.setPointerCapture = () => {};
        const o = { pointerId: 7, pointerType: 'touch', bubbles: true, clientY: 300 };
        if (i === 0) c.dispatchEvent(new PointerEvent('pointerdown', { ...o, clientX: 400 }));
        c.dispatchEvent(new PointerEvent('pointermove', { ...o, clientX: 400 + (i % 16 < 8 ? 9 : -9) * (i % 8 + 1) }));
      } else if (W.kind === 'zoom' || W.kind === 'ozoom') {
        // a zoom: wheel in and out by turns
        c.dispatchEvent(new WheelEvent('wheel', { deltaY: i % 16 < 8 ? -40 : 40, bubbles: true, cancelable: true }));
      } else if (W.kind === 'idle') {
        // Landfall: the page draws every frame by itself (the water moves); nothing is driven
      } else {
        window.land.setSun((i % 8) / 8);
      }
      await got;
    }
    W.timed = false;
    if (W.kind === 'turn') document.getElementById('eye-view').dispatchEvent(new PointerEvent('pointerup', {
      pointerId: 7, pointerType: 'touch', bubbles: true }));
    const by = {}; let bad = false;
    const inks = {}; const gpuF = [];
    for (const [c, q, n2, box, fi] of W.log) {
      if (c.getParameter(W.ext.GPU_DISJOINT_EXT)) bad = true;
      const ms = c.getQueryParameter(q, c.QUERY_RESULT) / 1e6;
      by[n2] = (by[n2] ?? 0) + ms;
      gpuF[fi] = (gpuF[fi] ?? 0) + ms;
      if (box) inks[box] = (inks[box] ?? 0) + ms;
    }
    const k = Math.max(1, W.samples.length);
    for (const key in by) by[key] /= k;
    const mean = (i) => W.samples.reduce((x, y) => x + y[i], 0) / k;
    return { gpuF: Array.from(gpuF, (x) => x ?? 0), cpu: mean(0), wall: mean(1), by,
      inks: Object.fromEntries(Object.entries(inks).map(([a, b]) => [a, b / k])), drawsPerFrame: W.draws / k,
      frames: W.samples.length, bad };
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
    // a missing file is the answer; anything else is reported
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT') process.stderr.write(`serve ${name}: ${e}; answered 404\n`);
    res.writeHead(404).end();
  }
});
await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
const served = (server.address() as { port: number }).port;
const dir = mkdtempSync(join(tmpdir(), 'cost-'));
const chrome = launchChrome(
  CHROME as string,
  [
    '--headless=new',
    '--mute-audio',
    '--hide-scrollbars',
    ...(process.env['CHROME_FLAGS'] ? [process.env['CHROME_FLAGS']] : []),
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
  process.stderr.write(`cost: timed out after ${timeout} ms\n`);
  done(1);
}, timeout).unref();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type R = {
  gpuF: number[];
  inks: Record<string, number>;
  cpu: number;
  wall: number;
  by: Record<string, number>;
  drawsPerFrame: number;
  bad: boolean;
  frames: number;
};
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
  const pend = new Map<
    number,
    (v: { result?: { result?: { value?: unknown }; exceptionDetails?: unknown } }) => void
  >();
  ws.addEventListener('message', (m) => {
    const d = JSON.parse(String(m.data));
    if (d.id) pend.get(d.id)?.(d);
    if (d.method === 'Runtime.exceptionThrown')
      process.stderr.write(
        `page error: ${JSON.stringify(d.params.exceptionDetails?.exception?.description).slice(0, 600)}\n`,
      );
  });
  const send = (method: string, params = {}) =>
    new Promise<{ result?: { result?: { value?: unknown }; exceptionDetails?: unknown } }>((r) => {
      const i = ++id;
      pend.set(i, r);
      ws.send(JSON.stringify({ id: i, method, params }));
    });
  const ev = async (expr: string): Promise<unknown> => {
    const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.result?.exceptionDetails) fail(`page: ${JSON.stringify(r.result.exceptionDetails).slice(0, 400)}`);
    return r.result?.result?.value;
  };
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Page.addScriptToEvaluateOnNewDocument', { source: INJECT });

  const sizes: [string, number, number, number][] = [
    ['desktop 1280x720 dpr1', 1280, 720, 1],
    ['phone 390x844 dpr3', 390, 844, 3],
  ];
  const out: string[] = [];
  let gpu = '';
  for (const [label, w, h, dpr] of sizes) {
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: dpr, mobile: dpr > 1 });
    await send('Page.navigate', { url: 'about:blank' });
    await sleep(200);
    await send('Page.navigate', { url: `http://127.0.0.1:${served}/${page}` });
    let ready = false;
    for (let i = 0; i < 200 && !ready; i++) {
      await sleep(100);
      ready =
        (await ev(
          `!!(window.__cost && window.__cost.first${landfall ? '' : ' && document.getElementById("land-view")'})`,
        )) === true;
    }
    if (!ready) fail(`${label}: no frame drawn`);
    const first = Math.round(Number(await ev('window.__cost.first')));
    await sleep(500);
    gpu = String(await ev('window.__cost.renderer'));
    const hasTimer = (await ev('!!window.__cost.ext')) === true;
    const run = async (n = frames, withQueries = false): Promise<R> =>
      (await ev(`window.__cost.sweep(${n}, ${withQueries}).then(JSON.stringify)`).then((s) =>
        JSON.parse(String(s)),
      )) as R;
    if (landfall) {
      // Landfall draws on its own: wait for its first draw, say loudly when there is none,
      // then time its frames as they come
      // the canvas held at the base density (the page goes to the screen's own when still and fast:
      // a faster frame could switch it, and the numbers would not compare)
      const held = Math.min(dpr, 2);
      await ev(`window.__when(${JSON.stringify(MEASURED)})`);
      await ev(`window.__landfall.holdDensity(${held})`);
      await ev('window.__cost.kind="idle"');
      await run(WARM, false);
      await run(WARM, true);
      const hasT = (await ev('!!window.__cost.ext')) === true;
      if (!hasT) fail(`${label}: no EXT_disjoint_timer_query_webgl2 here`);
      gpu = String(await ev('window.__cost.renderer'));
      const k = await run(Math.min(frames, 32), true);
      if (k.frames === 0) fail(`${label}: Landfall drew no frame while measured`);
      out.push(
        `\nLandfall ${label} (canvas held at ${held}x): load to first draw ${first} ms; ${k.frames} frames ` +
          `timed${k.bad ? ' (disjoint, unreliable)' : ''}`,
      );
      // (one query round the whole frame is not possible: the page's own passes (passes.ts)
      // hold the one TIME_ELAPSED query; so this is the sum of one query per draw,
      // which on a tiled GPU reads a little high)
      const total = Object.values(k.by).reduce((x, y) => x + y, 0);
      // the truth is the frame to a pixel read-back (the GPU's work waited for);
      // the per-draw queries each split the tiled GPU's multisample pass,
      // so their sum reads several times too high and only ranks the programs
      const real = async (off: string[]) => {
        await ev(`window.__cost.off=new Set(${JSON.stringify(off)})`);
        const r = await run(24, false);
        await ev('window.__cost.off=new Set()');
        return r.wall;
      };
      const whole = await real([]);
      out.push(
        `  frame to pixel read-back (real GPU+CPU, no queries): ${whole.toFixed(1)} ms; sum of per-draw queries ` +
          `${total.toFixed(1)} ms (inflated: each query splits the multisample pass)`,
      );
      const none = await real(Object.keys(k.by));
      const saved: string[] = [];
      for (const n of Object.keys(k.by)) saved.push(`${n} ${(whole - (await real([n]))).toFixed(1)}`);
      out.push(
        `  ms saved per frame when a program's draws are skipped (no draws at all: ${none.toFixed(1)} ms, the CPU ` +
          `floor): ${saved.join(', ')}`,
      );
      out.push(
        `  CPU per frame ${k.cpu.toFixed(2)} ms; draws ${k.drawsPerFrame.toFixed(0)}; by program ms/frame: ` +
          `${Object.entries(k.by)
            .sort((x, y) => y[1] - x[1])
            .slice(0, 7)
            .map(([n, v]) => `${n} ${v.toFixed(2)}`)
            .join(', ')}`,
      );
      continue;
    }
    await run(WARM);
    await run(WARM, true);
    const base = await run(16);
    const set = async (off: string[], edits: [string, string][] = []) => {
      await ev(
        `(()=>{const W=window.__cost;W.off=new Set(${JSON.stringify(off)});W.edits=${JSON.stringify(edits)};})()`,
      );
    };
    out.push(`\n== ${label}: load to first draw ${first} ms; GPU timer query ${hasTimer ? 'yes' : 'no'}`);
    out.push(
      `CPU per frame (dispatch of the sun slider) ${base.cpu.toFixed(2)} ms; frame to gl.finish ` +
        `${base.wall.toFixed(2)} ms; draw calls per frame ${base.drawsPerFrame.toFixed(1)}`,
    );
    if (args.includes('--profile')) {
      await ev('window.__cost.gl={};window.__cost.glOn=true');
      await run(16);
      const g = (await ev('window.__cost.glOn=false;JSON.stringify(window.__cost.gl)').then((x) =>
        JSON.parse(String(x)),
      )) as Record<string, number[]>;
      out.push(
        'CPU in GL calls, ms per frame (calls): ' +
          Object.entries(g)
            .sort((x, y) => (y[1][0] ?? 0) - (x[1][0] ?? 0))
            .slice(0, 10)
            .map(([k, v]) => `${k} ${((v[0] ?? 0) / 16).toFixed(2)} (${((v[1] ?? 0) / 16).toFixed(0)})`)
            .join('; '),
      );
      await send('Profiler.enable', {});
      await send('Profiler.setSamplingInterval', { interval: 200 });
      await send('Profiler.start', {});
      await run(24);
      const prof = (await send('Profiler.stop', {})) as {
        result: {
          profile: {
            nodes: {
              id: number;
              children?: number[];
              callFrame: { functionName: string; lineNumber: number; columnNumber: number };
            }[];
            samples: number[];
            timeDeltas: number[];
          };
        };
      };
      const { nodes, samples, timeDeltas } = prof.result.profile;
      const own = new Map<number, number>();
      for (const [si, nid] of samples.entries()) own.set(nid, (own.get(nid) ?? 0) + (timeDeltas[si] ?? 0));
      const byName = new Map<string, number>();
      for (const nd of nodes)
        byName.set(
          `${nd.callFrame.functionName || '(anon)'}:${nd.callFrame.lineNumber}:${nd.callFrame.columnNumber}`,
          (byName.get(
            `${nd.callFrame.functionName || '(anon)'}:${nd.callFrame.lineNumber}:${nd.callFrame.columnNumber}`,
          ) ?? 0) + (own.get(nd.id) ?? 0),
        );
      const incl = new Map<number, number>();
      const byId = new Map(nodes.map((nd) => [nd.id, nd]));
      const subtree = (nid: number): number => {
        let t = own.get(nid) ?? 0;
        for (const c of byId.get(nid)?.children ?? []) t += subtree(c);
        incl.set(nid, t);
        return t;
      };
      subtree(nodes[0]?.id ?? 1);
      const inclBy = new Map<string, number>();
      for (const nd of nodes) {
        const k = `${nd.callFrame.functionName || '(anon)'}:${nd.callFrame.lineNumber}:${nd.callFrame.columnNumber}`;
        inclBy.set(k, Math.max(inclBy.get(k) ?? 0, incl.get(nd.id) ?? 0));
      }
      out.push(
        'CPU profile, inclusive ms over 24 frames: ' +
          [...inclBy]
            .sort((a, b) => b[1] - a[1])
            .slice(0, 22)
            .map(([k, v]) => `${k} ${(v / 1000).toFixed(0)}`)
            .join('; '),
      );
      out.push(
        'CPU profile, self ms over 24 frames: ' +
          [...byName]
            .sort((a, b) => b[1] - a[1])
            .slice(0, 14)
            .map(([k, v]) => `${k} ${(v / 1000).toFixed(0)}`)
            .join('; '),
      );
    }
    if (!quick) {
      await set([
        'field',
        'piece',
        'ink',
        'mesh',
        'contour',
        'surface',
        'light',
        'sky',
        'tone',
        'airvol',
        'shadow',
        'project-piece',
        'project-drop',
      ]);
      const bare = await run(16);
      out.push(`CPU per frame with every draw skipped (the page's own code, no GL draws) ${bare.cpu.toFixed(2)} ms`);
    }
    await set([]);
    if (!hasTimer) fail('no EXT_disjoint_timer_query_webgl2 here');
    const q = (xs: number[], p: number) => {
      const v = [...xs].sort((x, y) => x - y);
      return v[Math.min(v.length - 1, Math.floor(p * (v.length - 1) + 0.5))] ?? 0;
    };
    const spread = (xs: number[]) =>
      `median ${q(xs, 0.5).toFixed(2)} ms (p10 ${q(xs, 0.1).toFixed(2)} .. p90 ${q(xs, 0.9).toFixed(2)})`;
    const timed = async (n = frames): Promise<R> => {
      await run(2, true);
      return run(n, true);
    };
    await set(flag('off', '').split(',').filter(Boolean));
    const base0 = await timed();
    out.push(
      `GPU total ${spread(base0.gpuF)} over ${base0.gpuF.length} ` +
        `frames${base0.bad ? ' (disjoint, unreliable)' : ''}; ink draws (scissor box: ms per frame): ` +
        `${Object.entries(base0.inks)
          .map(([k, v]) => `${k}: ${v.toFixed(2)}`)
          .join(', ')}`,
    );
    // the GPU per pass for each kind of frame: a sun change (rebuilds the air), a turn, an eye zoom, an overview zoom
    for (const kind of ['sun', 'turn', 'zoom', 'ozoom']) {
      if (kind === 'ozoom') {
        await send('Page.navigate', { url: 'about:blank' });
        await sleep(200);
        await send('Page.navigate', { url: `http://127.0.0.1:${served}/${page}#view=overview` });
        for (
          let i = 0;
          i < 200 &&
          (await ev('!!(window.__cost && window.__cost.first && document.getElementById("land-view"))')) !== true;
          i++
        )
          await sleep(100);
        await sleep(500);
      }
      await ev(`window.__cost.kind=${JSON.stringify(kind)}`);
      if (process.env['COST_OFF'])
        await ev(`window.__cost.off=new Set(${JSON.stringify(process.env['COST_OFF'].split(','))})`);
      await run(WARM, true);
      const k = await timed(Math.min(frames, 32));
      const whole = (await ev('window.__cost.sweepWhole(32).then(JSON.stringify)').then((x) =>
        JSON.parse(String(x)),
      )) as {
        med: number;
        p10: number;
        p90: number;
      };
      out.push(
        `[${kind}] TRUE frame GPU (one query round the frame): median ${whole.med.toFixed(2)} ms (p10 ` +
          `${whole.p10.toFixed(2)} .. p90 ${whole.p90.toFixed(2)})`,
      );
      out.push(
        `[${kind}] GPU total ${spread(k.gpuF)}${k.bad ? ' (disjoint)' : ''}; per pass ms/frame: ${Object.entries(k.by)
          .sort((x, y) => y[1] - x[1])
          .slice(0, 6)
          .map(([n, v]) => `${n} ${v.toFixed(2)}`)
          .join(', ')}${
          kind === 'ozoom'
            ? ` | draws: ${(() => {
                const ranked = Object.entries(k.inks).sort((x, y) => y[1] - x[1]);
                return [
                  ...ranked.slice(0, 10).map(([a, b]) => `${a}: ${b.toFixed(2)}`),
                  ...(ranked.length > 10 ? [`(${ranked.length - 10} more)`] : []),
                ].join(', ');
              })()}`
            : ''
        }`,
      );
    }
    await ev('window.__cost.kind="sun"');
    if (!quick) {
      const rows: [number, string][] = Object.entries(base0.by).map(([k, v]) => [
        v,
        `${k} pass(es) (GPU, timer query, mean)`,
      ]);
      // base and variant in turn, so drift in the machine hits both alike; the difference is paired by block
      const diff = async (off: string[]): Promise<number[]> => {
        const d: number[] = [];
        const baseOff = flag('off', '').split(',').filter(Boolean);
        for (let b = 0; b < BLOCKS; b++) {
          await set(baseOff);
          const a = await run(BLOCK + 1, true);
          await set([...baseOff, ...off]);
          const v = await run(BLOCK + 1, true);
          for (let i = 1; i <= BLOCK; i++) d.push((a.gpuF[i] ?? 0) - (v.gpuF[i] ?? 0));
        }
        await set(baseOff);
        return d;
      };
      const list: [string, string[]][] = [
        ['air march in the ink pass (uAP.w = 0)', ['air']],
        ['the glow mipmaps (generateMipmap skipped)', ['mip']],
      ];
      const dr: [number, string][] = [];
      for (const [name, off] of list) {
        const d = await diff(off);
        dr.push([
          q(d, 0.5),
          `of which ${name}: ${spread(d)}${q(d, 0.1) < 0 && q(d, 0.9) > 0 ? '  [within noise]' : ''}`,
        ]);
      }
      if (shaders) {
        // shader edits apply when a program is made: a second injected script sets them, and the page is loaded again
        for (const [name, edits] of [
          [
            "moon's second light in the air march (airAll)",
            [['airMarch(uSun,GM,false,wm>0.,', 'airMarch(uSun,GM,false,false,']],
          ],
          ['ink: occlusion and shadow rays (8 taps x 3 loops)', [['if((key>0. || aoOn) && F>=1.){', 'if(false){']]],
          ['ink: light through the body (pathIn)', [['if(amount>0.){', 'if(false){']]],
          ['ink: the soft shadow (9 taps)', [['if(uShadow.z>0.){', 'if(false){']]],
        ] as [string, [string, string][]][]) {
          const sid = (await send('Page.addScriptToEvaluateOnNewDocument', {
            source: `window.__cost.edits=${JSON.stringify(edits)};`,
          })) as { result?: { identifier?: string } };
          await send('Page.navigate', { url: 'about:blank' });
          await sleep(200);
          await send('Page.navigate', { url: `http://127.0.0.1:${served}/${page}` });
          for (
            let i = 0;
            i < 200 &&
            (await ev('!!(window.__cost && window.__cost.first && document.getElementById("land-view"))')) !== true;
            i++
          )
            await sleep(100);
          await sleep(500);
          await run(WARM, true);
          const v = await timed();
          const m = q(base0.gpuF, 0.5) - q(v.gpuF, 0.5);
          dr.push([m, `of which ${name}: ${m.toFixed(2)} ms (variant ${spread(v.gpuF)}; separate load)`]);
          await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: sid.result?.identifier });
        }
      }
      out.push('GPU ms per frame by part (mean over the fixed frames), biggest first:');
      for (const [v, n] of rows.sort((a, b) => b[0] - a[0])) out.push(`  ${v.toFixed(2).padStart(7)}  ${n}`);
      out.push('GPU ms saved by switching a part off (median of paired differences, interleaved):');
      for (const [, n] of dr.sort((a, b) => b[0] - a[0])) out.push(`  ${n}`);
    }
  }
  process.stdout.write(`GPU: ${gpu}\n${out.join('\n')}\n`);
  done(0);
} catch (e) {
  fail(String(e));
}
