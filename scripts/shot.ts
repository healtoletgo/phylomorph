// One picture of a built page (docs/phylomorph): serves the folder, drives headless Chrome, writes a PNG,
// prints its path.
//   npm run shot -- land.html#turn=180&sun=0.3 --out /path/x.png [--el id] [--wait 3000] [--size 1400x900] [--dpr 1]
//   [--phone (390x844, dpr 3, touch)] [--js code] [--cpu N: throttle the CPU N times] [--result file:
//   the JSON the --js code returns] [--pre code] [--timeout 60000]
// A hard timeout kills Chrome and exits 1 (headless Chrome can hang on WebGL pages).
// --el crops to the element with that id (or a
// CSS selector); page errors, console errors and warnings, and Chrome's own log entries (Log.entryAdded) go to stderr.
// --js runs in the page before the shot, at most 1.5 s after it was opened (the rest of --wait passes after it): code
// that needs a later moment waits for it itself. --result keeps what it returns.

import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { launchChrome, portOf } from './browser.ts';

const CHROME = [
  process.env['CHROME'],
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].find((p) => p && existsSync(p));
const DOCS = new URL('../docs/phylomorph/', import.meta.url).pathname;
const TYPES: Record<string, string> = {
  html: 'text/html',
  css: 'text/css',
  js: 'text/javascript',
  json: 'application/json',
  wasm: 'application/wasm',
  map: 'application/json',
  png: 'image/png',
  svg: 'image/svg+xml',
  webp: 'image/webp',
  ico: 'image/x-icon',
};

const args = process.argv.slice(2);
const flag = (name: string, fallback = ''): string => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? (args[i + 1] ?? fallback) : fallback;
};
const page = args.find((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--')) ?? 'index.html';
const out = resolve(flag('out', 'shot.png'));
const wait = Number(flag('wait', '3000'));
const timeout = Number(flag('timeout', '60000'));
const phone = args.includes('--phone'); // preset: 390x844, device scale 3, touch, mobile
const [W, H] = flag('size', phone ? '390x844' : '1400x900')
  .split('x')
  .map(Number) as [number, number];
const el = flag('el');
const js = flag('js');
const cpu = Number(flag('cpu', '1')); // CPU throttling (slowdown factor) for the page
const resultFile = flag('result'); // write what --js returns (JSON) to this file
const pre = flag('pre'); // runs before the page's own scripts (e.g. to remove WebGL extensions)

const fail = (msg: string): never => {
  process.stderr.write(`shot: ${msg}\n`);
  process.exit(1);
};
if (!CHROME) fail('no Chrome (set CHROME to its path)');
if (!existsSync(join(DOCS, 'terrain/main.js')))
  fail('the pages are not built (docs/phylomorph/*.html are generated): run npm run build first');

const server = createServer((req, res) => {
  const name =
    decodeURIComponent((req.url ?? '/').split(/[?#]/)[0] ?? '')
      .replace(/^\/+/, '')
      .replace(/\.\.+/g, '') || 'index.html';
  try {
    const body = readFileSync(join(DOCS, name));
    res.writeHead(200, { 'content-type': TYPES[name.split('.').pop() ?? ''] ?? 'application/octet-stream' });
    res.end(body);
  } catch (e) {
    // a missing file is the answer; anything else is reported
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT') process.stderr.write(`serve ${name}: ${e}; answered 404\n`);
    res.writeHead(404).end();
  }
});
await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
const served = (server.address() as { port: number }).port;
// port 0: Chrome picks a free one and writes it to DevToolsActivePort in the profile (a random port in a small range
// collided between shots running at once, and a shot then drove another shot's Chrome)
const dir = mkdtempSync(join(tmpdir(), 'shot-'));
const chrome = launchChrome(
  CHROME as string,
  [
    '--headless=new',
    '--mute-audio',
    '--enable-unsafe-swiftshader',
    ...(page.startsWith('bedrock/') ? ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-angle=metal'] : []),
    ...(process.env['SHOT_FLAGS'] ?? '').split(' ').filter(Boolean),
    '--hide-scrollbars',
    `--window-size=${W},${H}`,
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
  process.stderr.write(`shot: timed out after ${timeout} ms\n`);
  done(1);
}, timeout).unref();

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
try {
  let url = '';
  let lastErr: unknown;
  for (let i = 0; i < 200 && !url; i++) {
    try {
      const port = portOf(chrome);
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
  type Reply = {
    result?: {
      result?: { value?: unknown };
      data?: string;
      exceptionDetails?: { text?: string; exception?: { description?: string; value?: unknown } };
    };
    error?: { message: string };
  };
  const pend = new Map<number, (v: Reply) => void>();
  ws.addEventListener('message', (m) => {
    const d = JSON.parse(String(m.data));
    if (d.id) pend.get(d.id)?.(d);
    if (d.method === 'Runtime.exceptionThrown')
      process.stderr.write(
        `page error: ${JSON.stringify(
          d.params.exceptionDetails?.exception?.description ?? d.params.exceptionDetails?.text,
        ).slice(0, 1500)}\n`,
      );
    // Chrome's own log: WebGL warnings (INVALID_OPERATION and the like) appear only here
    if (d.method === 'Log.entryAdded' && (d.params.entry?.level === 'error' || d.params.entry?.level === 'warning'))
      process.stderr.write(
        `chrome log ${d.params.entry.level} (${d.params.entry.source}): ${JSON.stringify(d.params.entry.text).slice(
          0,
          1500,
        )}${d.params.entry.url ? ` ${d.params.entry.url}` : ''}\n`,
      );
    if (d.method === 'Runtime.consoleAPICalled' && (d.params.type === 'error' || d.params.type === 'warning'))
      process.stderr.write(
        `console error: ${JSON.stringify(d.params.args?.[0]?.value ?? d.params.args?.[0]?.description).slice(
          0,
          1500,
        )}\n`,
      );
  });
  const send = (method: string, params = {}) =>
    new Promise<Reply>((r) => {
      const i = ++id;
      pend.set(i, r);
      ws.send(JSON.stringify({ id: i, method, params }));
    });
  const evaluate = async (expression: string): Promise<unknown> => {
    const { result, error } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    const thrown = result?.exceptionDetails;
    if (error) fail(`the code could not be run: ${error.message}`);
    if (thrown) fail(`the code failed: ${thrown.exception?.description ?? thrown.exception?.value ?? thrown.text}`);
    return result?.result?.value;
  };
  await send('Page.enable');
  if (pre) await send('Page.addScriptToEvaluateOnNewDocument', { source: pre });
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Emulation.setDeviceMetricsOverride', {
    width: W,
    height: H,
    deviceScaleFactor: Number(flag('dpr', '') || process.env['DPR'] || (phone ? 3 : 1)),
    mobile: phone,
  });
  if (phone) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await send('Page.navigate', { url: `http://127.0.0.1:${served}/${page}` });
  await sleep(Math.min(wait, 1500));
  if (cpu > 1) await send('Emulation.setCPUThrottlingRate', { rate: cpu });
  if (js) {
    // a --js that reloads the page (the Bedrock bench does) loses its context: run it again on the new page
    let r: unknown;
    for (let attempt = 0; ; attempt++) {
      const { result, error } = await send('Runtime.evaluate', {
        expression: `(async()=>{${js}\n})()`,
        awaitPromise: true,
        returnByValue: true,
      });
      const ex = result?.exceptionDetails;
      const lost = `${error?.message ?? ''} ${ex?.exception?.description ?? ''} ${ex?.text ?? ''}`;
      if (/context was destroyed|navigated|Cannot find context/i.test(lost) && attempt < 5) {
        process.stderr.write(
          `shot: the page reloaded during --js; running it again on the new page (${attempt + 1})\n`,
        );
        await sleep(1500);
        continue;
      }
      if (error) fail(`the code could not be run: ${error.message}`);
      const thrown = result?.exceptionDetails;
      if (thrown) fail(`the code failed: ${thrown.exception?.description ?? thrown.exception?.value ?? thrown.text}`);
      r = result?.result?.value;
      break;
    }
    if (resultFile) writeFileSync(resultFile, JSON.stringify(r ?? null));
  }
  await sleep(Math.max(wait - 1500, 500));
  const shot: Record<string, unknown> = { format: 'png' };
  if (el) {
    const r = (await evaluate(
      `(()=>{const e=document.getElementById(${JSON.stringify(el)})||document.querySelector(${JSON.stringify(el)});` +
        `if(!e)return null;e.scrollIntoView({block:'center',inline:'center'});const b=e.getBoundingClientRect();` +
        'return {x:b.x,y:b.y,width:b.width,height:b.height}})()',
    )) as { x: number; y: number; width: number; height: number } | null;
    if (!r) fail(`no element ${el}`);
    await sleep(1500); // a canvas draws only once it is on screen (IntersectionObserver): give it time to wake
    shot['clip'] = { ...r, scale: 1 };
  }
  if (await evaluate("!!document.querySelector('img.opening')"))
    fail(
      "this is Arising's stored opening picture, not the live scene. Add --js 'while " +
        "(!window.arisingRuntime) await new Promise((r) => setTimeout(r, 20)); await arisingRuntime.furnished'.",
    );
  const png = (await send('Page.captureScreenshot', shot)).result?.data;
  if (!png) fail('no screenshot');
  writeFileSync(out, Buffer.from(png as string, 'base64'));
  process.stdout.write(`${out}\n`);
  done(0);
} catch (e) {
  fail(String(e));
}
