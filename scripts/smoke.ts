// The browser smoke test: every page the build writes, loaded in one headless Chrome, and judged on what the browser
// and the page say. A page FAILS on: an uncaught exception or unhandled rejection; console.error or console.warn; any
// Chrome log entry of level error or warning (WebGL warnings are only there); a failed request or an HTTP status
// >= 400; a canvas that is blank (one colour); and, in Arising, anything the page itself says failed.
// The older demos are not tested (Shawn, 2026-12-28): they are frozen, and git keeps them, while it ignores what the
// build writes. That is how the two are told apart. --only opens any page by its name, an older one too.
//   node scripts/smoke.ts [--only name] [--budget 9000]
// Exits 1 on any failure, printing each. Part of `npm run quick`, which kills it at its own limit;
// Chrome dies with this script.

import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { launchChrome, portOf } from './browser.ts';
import { decodePng } from './png.ts';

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
  json: 'application/json',
  wasm: 'application/wasm',
  map: 'application/json',
  png: 'image/png',
  ico: 'image/x-icon',
  svg: 'image/svg+xml',
  css: 'text/css',
  webmanifest: 'application/manifest+json',
  txt: 'text/plain',
};
const args = process.argv.slice(2);
const flag = (name: string, fallback = ''): string => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? (args[i + 1] ?? fallback) : fallback;
};
const only = flag('only');
const budget = Number(flag('budget', '9000'));
const t0 = performance.now();
const since = () => Math.round(performance.now() - t0);
// biome-ignore lint/suspicious/noExplicitAny: Chrome's debugging messages are untyped JSON
type Any = any;
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

const die = (msg: string): never => {
  process.stderr.write(`smoke: ${msg}\n`);
  process.exit(1);
};
if (!CHROME) die('no Chrome (set CHROME to its path)');
if ('arising/'.startsWith(only || 'arising/') && !existsSync(join(DOCS, 'arising/index.html')))
  die('run npm run arising first');
if (!only && !existsSync(join(DOCS, 'index.html'))) die('the home page is not built: run npm run build');

// ---- the server: the folder, nothing else ----
const server = createServer((req, res) => {
  const name = decodeURIComponent((req.url ?? '/').split(/[?#]/)[0] ?? '')
    .replace(/^\/+/, '')
    .replace(/\.\.+/g, '')
    .replace(/(^|\/)$/, '$1index.html');
  try {
    const body = readFileSync(join(DOCS, name));
    res.writeHead(200, { 'content-type': TYPES[name.split('.').pop() ?? ''] ?? 'application/octet-stream' });
    res.end(body);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT')
      process.stderr.write(`smoke: serve ${name}: ${e}; answered 404\n`);
    // the page asked for a file the build does not make: the browser reports the 404, which fails the page
    res.writeHead(404).end();
  }
});
await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
const served = (server.address() as { port: number }).port;

// ---- Chrome ----
const chrome = launchChrome(
  CHROME as string,
  [
    '--headless=new',
    '--mute-audio',
    '--enable-unsafe-swiftshader',
    // WebGPU for Arising, headless (as scripts/shot.ts)
    '--enable-unsafe-webgpu',
    '--enable-features=Vulkan',
    '--use-angle=metal',
    '--hide-scrollbars',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    '--remote-debugging-port=0',
    'about:blank',
  ],
  { stdio: 'ignore' },
);
const finish = (code: number): never => {
  chrome.kill('SIGKILL');
  server.close();
  process.exit(code);
};
setTimeout(() => {
  process.stderr.write(`smoke: over its own budget of ${budget} ms: killed\n`);
  finish(1);
}, budget).unref();

let ws: WebSocket | null = null;
let lastErr: unknown;
for (let i = 0; i < 100 && !ws; i++) {
  try {
    const v = (await (await fetch(`http://127.0.0.1:${portOf(chrome)}/json/version`)).json()) as {
      webSocketDebuggerUrl: string;
    };
    ws = new WebSocket(v.webSocketDebuggerUrl);
  } catch (e) {
    lastErr = e; // Chrome is not up yet: tried again; the last error is reported if it never comes
    await sleep(50);
  }
}
if (!ws) die(`Chrome did not start: ${lastErr}`);
const sock = ws as WebSocket;
await new Promise<void>((r, j) => {
  sock.addEventListener('open', () => r());
  sock.addEventListener('error', () => j(new Error('the debugging socket failed to open')));
});

type Msg = {
  id?: number;
  method?: string;
  params?: Record<string, Any>;
  result?: Record<string, Any>;
  error?: { message: string };
  sessionId?: string;
};
let nextId = 0;
const pending = new Map<number, (m: Msg) => void>();
const handlers = new Map<string, (m: Msg) => void>(); // by session id
sock.addEventListener('message', (e) => {
  const m = JSON.parse(String(e.data)) as Msg;
  if (m.id !== undefined) pending.get(m.id)?.(m);
  else if (m.sessionId) handlers.get(m.sessionId)?.(m);
});
const call = (method: string, params: Record<string, unknown> = {}, sessionId?: string) =>
  new Promise<Record<string, Any>>((resolve, reject) => {
    const id = ++nextId;
    pending.set(id, (m) => {
      pending.delete(id);
      if (m.error) reject(new Error(`${method}: ${m.error.message}`));
      else resolve(m.result ?? {});
    });
    sock.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
  });

// ---- the pages ----
const built = [
  ...readdirSync(DOCS).filter((f) => f.endsWith('.html')),
  ...readdirSync(DOCS, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(join(DOCS, d.name, 'index.html')))
    .map((d) => `${d.name}/index.html`),
  // (the one that is inside another)
  'movement/viewer/index.html',
];
/** the pages that git keeps: the older demos */
const frozen = () => new Set(execFileSync('git', ['ls-files', '.'], { cwd: DOCS, encoding: 'utf8' }).split('\n'));
const older = only ? new Set<string>() : frozen();
const pages = built.filter((p) => (only ? p.includes(only) : !older.has(p)));
if (!pages.length) die(`no page matches "${only}" in ${DOCS}`);
if (!only) process.stdout.write(`smoke: ${built.length - pages.length} older pages are not tested\n`);

// ---- one page ----
type Result = { page: string; fails: string[]; notes: string[]; ms: number };

async function smokePage(name: string): Promise<Result> {
  const start = since();
  const fails: string[] = [];
  const notes: string[] = [];
  const seen = new Set<string>();
  let step = 'load';
  const fail = (what: string) => {
    const msg = `[${step}] ${what}`.slice(0, 400);
    if (!seen.has(msg)) {
      seen.add(msg);
      fails.push(msg);
    }
  };
  const [vw, vh] = [480, 640]; // small: the cost goes with the pixels
  const { targetId } = await call('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await call('Target.attachToTarget', { targetId, flatten: true });
  const sid = sessionId as string;
  const send = (method: string, params: Record<string, unknown> = {}) => call(method, params, sid);
  const urls = new Map<string, string>();
  let loaded: () => void = () => {};
  const loadedP = new Promise<void>((r) => {
    loaded = r;
  });
  handlers.set(sid, (m) => {
    const p = m.params ?? {};
    switch (m.method) {
      case 'Runtime.exceptionThrown':
        fail(`uncaught: ${p['exceptionDetails']?.exception?.description ?? p['exceptionDetails']?.text}`);
        break;
      case 'Runtime.consoleAPICalled':
        if (p['type'] === 'error' || p['type'] === 'warning' || p['type'] === 'assert')
          fail(`console.${p['type']}: ${(p['args'] ?? []).map((a: Any) => a.value ?? a.description).join(' ')}`);
        break;
      case 'Log.entryAdded':
        if (p['entry']?.level === 'error' || p['entry']?.level === 'warning')
          fail(
            `Chrome log ${p['entry'].level} (${p['entry'].source}): ` +
              `${p['entry'].text}${p['entry'].url ? ` ${p['entry'].url}` : ''}`,
          );
        break;
      case 'Network.requestWillBeSent':
        urls.set(p['requestId'], p['request']?.url);
        break;
      case 'Network.responseReceived':
        if (p['response']?.status >= 400) fail(`HTTP ${p['response'].status}: ${p['response'].url}`);
        break;
      case 'Network.loadingFailed':
        if (!p['canceled']) fail(`request failed (${p['errorText']}): ${urls.get(p['requestId']) ?? p['requestId']}`);
        break;
      case 'Inspector.targetCrashed':
        fail('the page crashed');
        break;
      case 'Page.loadEventFired':
        loaded();
        break;
      default:
        break; // the other events are not judged
    }
  });
  await Promise.all(['Page', 'Runtime', 'Log', 'Network', 'Inspector'].map((d) => send(`${d}.enable`)));
  await send('Emulation.setDeviceMetricsOverride', { width: vw, height: vh, deviceScaleFactor: 1, mobile: false });
  await send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await send('Page.navigate', { url: `http://127.0.0.1:${served}/${name}` });
  await loadedP;
  const evaluate = async (expression: string): Promise<Any> => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r['exceptionDetails'])
      throw new Error(`in the page: ${r['exceptionDetails'].exception?.description ?? r['exceptionDetails'].text}`);
    return r['result']?.value;
  };
  if (name === 'arising/index.html') {
    // what the page itself caught and shows: its Review errors button, and the messages behind it (host.js, fail)
    const problem = `const problem=()=>{
      const button=document.getElementById('problems');
      if(!button)return new Error('the page has no #problems button, so its failures cannot be seen');
      if(button.hidden)return null;
      const told=window.arisingMessages.filter((m)=>/ failed: /.test(m.label)).map((m)=>m.label+'\\n'+(m.more??''));
      return new Error('the page shows a problem: '+told.join('\\n'));
    };`;
    await evaluate(`${problem} new Promise((ok,no)=>{
      const start=performance.now();
      const check=()=>{try{look()}catch(error){no(error)}};
      function look(){
        const wrong=problem();
        if(wrong)return no(wrong);
        if(window.arising?.diagnostics().submissions>0){
          if(window.arising.study!=='eye')return no(new Error('the page opened '+window.arising.study+', not eye'));
          return ok();
        }
        if(performance.now()-start>4500)return no(new Error(document.getElementById('status').textContent));
        setTimeout(check,30);
      }
      check();
    }).then(async()=>{
      // the Scene sheet: the scene as it is written, or the settings of a study that has no scene file
      const sheet=document.getElementById('description'),source=document.getElementById('source');
      const {written}=window.arisingRuntime;
      document.getElementById('inspect').click();
      const whole=()=>written?/^world \\{$/m.test(source.textContent):source.textContent.includes('"title"');
      for(let i=0;i<60&&!whole();i++)await new Promise((r)=>setTimeout(r,30));
      const [shown,rows]=[source.textContent,sheet.querySelectorAll('dt').length];
      sheet.close();
      if(!whole()||!rows)throw new Error('the Scene sheet has '+rows+' rows, and shows: '+shown.slice(0,200));
      // what stands on the land comes after the first picture: it must be made, and drawn once, without a failure
      await window.arisingRuntime.furnished;
      await new Promise((r)=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      await window.arisingRuntime.idle?.();
      if(window.arising.study==='eye'){
        // a press and a look each add a pass to the picture: draw a few of each
        const frames=async(n)=>{for(let i=0;i<n;i++)await new Promise((r)=>requestAnimationFrame(r))};
        const canvas=document.querySelector('canvas');
        const at={clientX:innerWidth*.5,clientY:innerHeight*.75,pointerId:1,isPrimary:true,bubbles:true,button:0};
        canvas.dispatchEvent(new PointerEvent('pointerdown',{...at,buttons:1}));
        canvas.dispatchEvent(new PointerEvent('pointerup',{...at,buttons:0}));
        await frames(4);
        await window.arising.setObservation({look:'painted'});
        await frames(4);
        await window.arising.setObservation({look:'realistic'});
        await frames(2);
        await window.arisingRuntime.idle?.();
        // a note is written, saved and listed
        // (what the scene can't read may be kept as a note: say-field.js)
        const form=document.querySelector('#say'),keep=form.querySelector('.say-keep');
        form.querySelector('textarea').value='smoke';
        form.requestSubmit();
        // (the scene is read again to find out: 2.8 s while the tests run beside this)
        for(let i=0;i<400&&keep.hidden;i++)await new Promise((r)=>setTimeout(r,20));
        if(keep.hidden)throw new Error('a line the scene cannot read is not offered as a note');
        keep.click();
        for(let i=0;i<100&&form.classList.contains('asking');i++)await new Promise((r)=>setTimeout(r,20));
        await frames(4);
        if(document.querySelectorAll('.thought-timeline [data-note]').length!==1)
          throw new Error('a saved note is not listed in Messages');
        if(form.querySelector('textarea').value)throw new Error('the note was saved but its words were not cleared');
      }
      const wrong=problem();
      if(wrong)throw wrong;
    })`).catch((e) => fail(String(e)));
  } else if (name === 'design/index.html') {
    // the Runtime page's live examples: each starts when it is scrolled to, and must draw and say what it did
    await evaluate(`(async()=>{
      const until=async(what,done)=>{
        for(const from=performance.now();!done();await new Promise((r)=>setTimeout(r,30)))
          if(performance.now()-from>5000)throw new Error(what+' did not come within 5 s');
      };
      location.hash='#runtime';
      const boxes=[...document.querySelectorAll('.live')];
      if(!boxes.length)throw new Error('the Runtime page has no live examples (.live)');
      for(const box of boxes){
        const name='the live example "'+box.dataset.example+'"',out=box.querySelector('.live-out');
        const said=()=>out.textContent.trim();
        const fine=()=>{if(out.classList.contains('bad'))throw new Error(name+' shows: '+said())};
        await until('the Runtime page',()=>box.offsetParent);
        box.scrollIntoView({behavior:'instant'});
        const picture=box.querySelector('[data-k="cpu"]');
        const drawn=()=>{
          fine();
          const copy=new OffscreenCanvas(picture.width,picture.height).getContext('2d',{willReadFrequently:true});
          copy.drawImage(picture,0,0);
          const {data}=copy.getImageData(0,0,picture.width,picture.height);
          return data.some((x,i)=>x!==data[i%4]);
        };
        await until(name+': its picture',drawn);
        const note=box.querySelector('.live-note');
        if(note)throw new Error(name+' drew nothing on the graphics chip: '+note.textContent);
        // (the chip's picture is read back and set beside the processor's)
        const compare=box.querySelector('[data-k="compare"]');
        if(!compare)continue;
        compare.click();
        await until(name+': the comparison',()=>{fine();return said().includes('Largest difference')});
      }
      // (the blank canvas test below takes its pictures from the page's top)
      scrollTo({top:0,behavior:'instant'});
    })()`).catch((e) => fail(String(e)));
  } else await sleep(200);

  // blank canvases: a picture of each big canvas in view, its pixels judged
  step = 'canvas';
  // only the canvases are shown (the page's other layers, drawn over them, must not make a blank one look drawn)
  await evaluate(
    `(()=>{const s=document.createElement('style');s.id='smoke-only-canvases';s.textContent='*{` +
      `visibility:hidden!important}canvas{visibility:visible!important}';document.head.append(s)})()`,
  );
  const boxes = (await evaluate(
    `JSON.stringify([...document.querySelectorAll('canvas')].map((c)=>{const b=c.getBoundingClientRect();const ` +
      `s=getComputedStyle(c);return {x:b.x,y:b.y,w:b.width,h:b.height,id:c.id||c.className||'canvas',` +
      `hide:s.visibility==='hidden'||s.display==='none'||+s.opacity===0}}).filter((b)=>!b.hide&&Math.min(b.x+b.w,` +
      'innerWidth)-Math.max(b.x,0)>=100&&Math.min(b.y+b.h,innerHeight)-Math.max(b.y,0)>=100))',
  )) as string;
  for (const b of JSON.parse(boxes) as { x: number; y: number; w: number; h: number; id: string }[]) {
    const x = Math.max(0, b.x);
    const y = Math.max(0, b.y);
    // a canvas may draw late (on screen, when its data arrives, or out of an opening mist, one colour for its
    // first seconds): a blank one is looked at again, seven times over 2.5 s, before it fails
    let blank = true as boolean;
    for (let look = 0; look < 8 && blank; look++) {
      if (look > 0) await sleep(350);
      const shot = await send('Page.captureScreenshot', {
        format: 'png',
        clip: { x, y, width: Math.min(b.w, vw - x), height: Math.min(b.h, vh - y), scale: 0.25 },
      });
      const png = Buffer.from(shot['data'], 'base64');
      if (process.env['SMOKE_DUMP'])
        writeFileSync(`${process.env['SMOKE_DUMP']}/${name.replace(/\W/g, '_')}-${b.id}.png`, png);
      const { px } = decodePng(png);
      // blank: all but a sliver (a torn frame, a few specks: under 2%) is one colour,
      // the commonest one (to within 3 of each channel)
      const count = new Map<number, number>();
      const key = (i: number) => (((px[i] ?? 0) >> 3) << 10) | (((px[i + 1] ?? 0) >> 3) << 5) | ((px[i + 2] ?? 0) >> 3);
      for (let i = 0; i < px.length; i += 4) count.set(key(i), (count.get(key(i)) ?? 0) + 1);
      blank = Math.max(...count.values()) >= 0.98 * (px.length / 4);
    }
    if (blank) fail(`canvas "${b.id}" (${Math.round(b.w)}x${Math.round(b.h)}) is blank: one colour`);
  }

  await evaluate(`document.getElementById('smoke-only-canvases')?.remove()`);
  if (process.env['SMOKE_VERBOSE']) process.stdout.write(`  ${name} canvases done at ${since()} ms\n`);
  handlers.delete(sid);
  await call('Target.closeTarget', { targetId }).catch((e) => notes.push(`could not close the tab: ${e}`));
  return { page: name, fails, notes, ms: since() - start };
}

// ---- run ----
const smoke = (p: string): Promise<Result> =>
  smokePage(p).catch(
    (e): Result => ({
      page: p,
      fails: [`the smoke test itself failed: ${e instanceof Error ? (e.stack ?? e.message) : e}`],
      notes: [],
      ms: since(),
    }),
  );
// Arising first, by itself, as it makes a whole world; then the rest together
const results: Result[] = [];
for (const p of pages.filter((one) => one.startsWith('arising'))) results.push(await smoke(p));
results.push(...(await Promise.all(pages.filter((one) => !one.startsWith('arising')).map(smoke))));
let bad = 0 as number;
for (const r of results.sort((a, b) => a.page.localeCompare(b.page))) {
  process.stdout.write(`  ${r.fails.length ? 'FAIL' : 'ok  '} ${r.page} ${r.ms} ms\n`);
  for (const f of r.fails.slice(0, 6)) process.stdout.write(`       ${f}\n`);
  if (r.fails.length > 6) process.stdout.write(`       ... and ${r.fails.length - 6} more\n`);
  for (const n of r.notes.slice(0, 5)) process.stdout.write(`       note: ${n.slice(0, 200)}\n`);
  if (r.fails.length) bad++;
}
process.stdout.write(`smoke: ${results.length - bad}/${results.length} pages clean in ${since()} ms\n`);
finish(bad ? 1 : 0);
