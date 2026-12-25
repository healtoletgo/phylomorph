// The browser smoke test: every built page of docs/phylomorph loaded in one headless Chrome, in parallel tabs,
// and judged on what the
// browser and the page say. A page FAILS on: an uncaught exception or unhandled rejection;
// console.error or console.warn; any
// Chrome log entry of level error or warning (WebGL warnings are only there);
// a failed request or an HTTP status >= 400; a canvas
// that is blank (one colour); an error in the page's own messages log (Terrain:
// window.__messages; notes are printed, not failed).
// Terrain also gets a scripted tour (the sheet, every sky, land and place, the time strip in both modes, the tilt bar,
// a double tap,
// extreme latitude and dates), and fails on any new error during it. Its old addresses are loaded too:
// /terrain2/ (the redirect: it must land
// on /terrain/ with the hash and without the query) and the first page's links (?inpage,
// a hash in the first page's language, malformed hashes).
//   node scripts/smoke.ts [--only name] [--budget 9000] [--no-tour]
// Exits 1 on any failure, printing each. Part of `npm run quick`, which kills it at its own limit;
// Chrome dies with this script.

import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { launchChrome, portOf } from './browser.ts';
import { setInk } from './ink-pages.ts';
import { buildPhylomorph } from './phylomorph.ts';
import { decodePng } from './png.ts';

const CHROME = [
  process.env['CHROME'],
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].find((p) => p && existsSync(p));
// where the tour goes on: a cursor into its steps (random with no state), moved past the steps this run reached,
// so that over runs
// the tour covers every step whatever time it gets (gitignored)
const STATE = new URL('../.smoke-state', import.meta.url).pathname;
// ms: how long each step took when it last ran, so that a step starts only if it fits before the deadline (a late heavy
// step ran past the kill)
type TourState = { cursor?: number; resume?: Record<string, number>; ms?: Record<string, number> };
type Tour = { cursor?: number; resume: Record<string, number>; ms: Record<string, number> };
function readState(): Tour {
  if (!existsSync(STATE)) return { resume: {}, ms: {} };
  try {
    const s = JSON.parse(readFileSync(STATE, 'utf8')) as TourState;
    return {
      ...(Number.isInteger(s.cursor) ? { cursor: s.cursor as number } : {}),
      resume: s.resume ?? {},
      ms: s.ms ?? {},
    };
  } catch (e) {
    process.stderr.write(`smoke: ${STATE} is unreadable (${e}); the tour starts from a random step\n`);
    return { resume: {}, ms: {} };
  }
}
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
const built = args.includes('--build') ? Promise.all([buildPhylomorph(), setInk()]) : Promise.resolve();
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
if (only === 'arising' && !existsSync(join(DOCS, 'arising/index.html'))) die('run npm run arising first');
if (only !== 'arising' && !args.includes('--build') && !existsSync(join(DOCS, 'terrain/main.js')))
  die('the pages are not built (docs/phylomorph/*.html are generated): run npm run build, or pass --build');

// ---- the server: the folder, nothing else ----
const server = createServer((req, res) => {
  const name = decodeURIComponent((req.url ?? '/').split(/[?#]/)[0] ?? '')
    .replace(/^\/+/, '')
    .replace(/\.\.+/g, '')
    .replace(/(^|\/)$/, '$1index.html');
  try {
    // the site is docs/phylomorph at the root with the other design folders beside it (.github/workflows/pages.yml)
    const sibling = /^(ink|vegetation|human-form|explorers|landscape)\//.test(name) && !existsSync(join(DOCS, name));
    const body = readFileSync(join(sibling ? new URL('../docs/', import.meta.url).pathname : DOCS, name));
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
const shaderLib = import('./shader-test.ts'); // bundles gl.ts while Chrome starts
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

// the build (--build): made while Chrome starts, so the gate does not wait for one and then the other
await built;
if (process.env['SMOKE_VERBOSE']) process.stdout.write(`  built at ${since()} ms\n`);
// ---- the pages: every built page, found in the output folder (not listed here) ----
const pages = [
  ...readdirSync(DOCS)
    .filter((f) => f.endsWith('.html'))
    .sort(),
  ...readdirSync(DOCS, { withFileTypes: true })
    // (terrain2 is the redirect: loaded below, with an address to keep)
    .filter((d) => d.isDirectory() && d.name !== 'terrain2' && existsSync(join(DOCS, d.name, 'index.html')))
    .map((d) => `${d.name}/index.html`),
  // the oldest demos, in the folders the site puts beside docs/phylomorph
  ...['ink', 'vegetation', 'human-form', 'explorers', 'landscape'].flatMap((d) =>
    readdirSync(join(DOCS, '..', d))
      .filter((f) => f.endsWith('.html'))
      .map((f) => `${d}/${f}`),
  ),
].filter((p) => (only ? p.includes(only) : !p.startsWith('bedrock/')));
if (pages.includes('arising/index.html')) {
  // @ts-expect-error (Arising's own modules are JavaScript, checked by tsconfig.arising.json)
  const { scenes } = await import('../src/arising/scenes.js');
  for (const id of Object.keys(scenes)) {
    if (id !== 'day') pages.push(`arising/index.html?${id}`);
  }
}
// the old addresses of Terrain: how the page reads them is tested without a browser (tests/terrain-address.test.ts);
// the redirect is a page's work
const q = (v: unknown) => `#c=${encodeURIComponent(JSON.stringify(v))}`;
// the water lab with one of every water kind in its address: their detail pages and the step are built on load,
// which the empty default scene never reaches
// (2026-12-12: a Wave's skew note called a const declared further down, and the page died on load)
const WATER_KINDS = ['calm', 'turbulent', 'ripple', 'wave', 'cascade', 'whirlpool', 'boil', 'wavemaker'];
const OLD_ALL: [string, string][] = [
  ['terrain2 redirect', `terrain2/index.html?x=1${q({ version: 7, land: [] })}`],
  [
    'water, every kind',
    `water/index.html${q({ version: 9, water: WATER_KINDS.map((kind, i) => ({ kind, distance: 6, angle: i * 45 })) })}`,
  ],
  // /water2/: its scene is Terrain's land with a path of river beds, so this address has a river, a confluence's join,
  // a pool and one of every water kind
  [
    'water2, every kind',
    `water2/index.html${q({
      version: 9,
      land: [
        { op: 'flat', level: 1.5 },
        {
          op: 'union',
          how: 'sum',
          softness: 0,
          with: [
            [
              {
                op: 'path',
                points: [
                  {
                    points: [
                      { distance: 40, angle: 180 },
                      { distance: 0, angle: 0 },
                    ],
                    width: [8, 5],
                    depth: 1.5,
                    flow: 4,
                  },
                  {
                    points: [
                      { distance: 40, angle: 0 },
                      { distance: 0, angle: 0 },
                    ],
                    width: 6,
                    depth: 1.5,
                    flow: 2,
                  },
                  { points: [{ distance: 8, angle: 90 }], width: 8, depth: 1.5 },
                ],
              },
            ],
          ],
        },
      ],
      sea: 0.5,
      water: WATER_KINDS.map((kind, i) => ({ kind, distance: 6, angle: i * 45 })),
    })}`,
  ],
  // /water2/ with a sea: a river that runs out into it, a breakwater,
  // the tide and the swell from the sea's stretch of the edge (the sea step compiles,
  // the rim mask and the tide are uploaded, the step runs)
  [
    'water2, a sea',
    `water2/index.html${q({
      version: 9,
      land: [
        { op: 'flat', level: 1.5 },
        {
          op: 'union',
          how: 'sum',
          softness: 0,
          with: [
            [
              {
                op: 'path',
                points: [
                  {
                    points: [
                      { distance: 40, angle: 98 },
                      { distance: 10, angle: 90 },
                      { distance: 6, angle: 288 },
                    ],
                    width: [5, 9],
                    depth: 1.5,
                    flow: 5,
                  },
                  {
                    points: [
                      { distance: 14, angle: 250 },
                      { distance: 12, angle: 290 },
                    ],
                    width: 3,
                    depth: -4,
                    slope: 70,
                  },
                ],
              },
            ],
          ],
        },
        {
          op: 'union',
          how: 'sum',
          softness: 0,
          with: [
            [
              {
                op: 'sea',
                points: [
                  { distance: 40, angle: 171 },
                  { distance: 16, angle: 147 },
                  { distance: 40, angle: 11 },
                ],
                depth: 3,
                slope: 10,
                tideRange: 0.9,
                tidePeriod: 30,
                swellHeight: 0.4,
                swellPeriod: 5,
                swellDirection: 90,
              },
            ],
          ],
        },
      ],
      sea: 0.5,
    })}`,
  ],
];
const OLD_LINKS = OLD_ALL.filter(([label, url]) => !only || label.includes(only) || url.includes(only));
const labels = new Map(OLD_LINKS.map(([label, url]) => [url, label]));
pages.push(...OLD_LINKS.map(([, url]) => url));
if (!pages.length) die(`no page matches "${only}" in ${DOCS}`);

// ---- one page ----
type Result = { page: string; fails: string[]; notes: string[]; ms: number; steps: string };

async function smokePage(name: string): Promise<Result> {
  const base = name.split(/[?#]/)[0] ?? name; // the file; `name` is the address
  const label = labels.get(name) ?? name;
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
  // small windows: the software renderer's cost goes with the pixels;
  // Terrain's is a phone-width one (the sheet is then a bottom sheet)
  const [vw, vh] = base.startsWith('terrain') ? [640, 400] : [480, 640];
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
  const isT2 = base.startsWith('terrain/');
  // the coastal viewer keeps Terrain's two conventions: window.__ready once its first frame is drawn,
  // and window.__messages
  const isCoastal = base.startsWith('coastal/') || base.startsWith('landfall/');
  let steps = '';
  if (base.startsWith('terrain2/')) {
    // the redirect: the page it replaces itself with is the one judged,
    // at the address it must reach (the page then writes its own
    // config into the hash, so what is kept is seen in the config: the one asked for had an empty land)
    let got = '';
    let last: unknown;
    for (let i = 0; i < 100 && !got.startsWith('/terrain/'); i++) {
      await sleep(50);
      try {
        got = (await evaluate('location.pathname + location.search + location.hash')) as string;
      } catch (e) {
        last = e; // the document is changing: tried again; reported if it never settles
      }
    }
    if (!got.startsWith('/terrain/')) fail(`the redirect did not reach /terrain/ (at "${got}"; ${last})`);
    else if (got.includes('?') || !got.includes('%22land%22%3A%5B%5D'))
      fail(`the redirect kept the query or lost the hash: ${got.slice(0, 120)}`);
  }
  if (base.startsWith('arising/')) {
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
          const expected=location.search.slice(1)||'day';
          const menu=document.getElementById('studies');
          if(window.arising.study!==expected||menu.value!==expected)
            return no(new Error('the page opened '+window.arising.study+' / '+menu.value+', not '+expected));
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
      if(location.search==='?eye'){
        // a press and a look each add a pass to the picture: draw a few of each
        const frames=async(n)=>{for(let i=0;i<n;i++)await new Promise((r)=>requestAnimationFrame(r))};
        const canvas=document.querySelector('canvas');
        const at={clientX:innerWidth*.5,clientY:innerHeight*.75,pointerId:1,isPrimary:true,bubbles:true,button:0};
        canvas.dispatchEvent(new PointerEvent('pointerdown',{...at,buttons:1}));
        canvas.dispatchEvent(new PointerEvent('pointerup',{...at,buttons:0}));
        await frames(4);
        await window.arising.setObservation({look:'ink'});
        await frames(4);
        await window.arising.setObservation({look:'none'});
        await frames(2);
        await window.arisingRuntime.idle?.();
        // a note is written, saved and listed
        // (what the scene can't read may be kept as a note: say-field.js)
        const form=document.querySelector('#say'),keep=form.querySelector('.say-keep');
        form.querySelector('textarea').value='smoke';
        form.requestSubmit();
        for(let i=0;i<100&&keep.hidden;i++)await new Promise((r)=>setTimeout(r,20));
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
  } else if (base === 'design/index.html') {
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
  } else if (isT2 || isCoastal) {
    await evaluate(
      `new Promise((ok,no)=>{const t0=performance.now();(function w(){if(window.__ready==='ready')ok();else ` +
        `if(performance.now()-t0>5000)no(new Error('the page is not ready after 5 s'));else setTimeout(w,30)})()})`,
    ).catch((e) => fail(String(e)));
    await sleep(100);
  } else await sleep(200);

  // what the page itself reported (Terrain): errors fail, notes are printed
  let reported = 0;
  const messages = async () => {
    if (!isT2 && !isCoastal) return;
    const all = (await evaluate('JSON.stringify(window.__messages ?? null)')) as string;
    const log = JSON.parse(all) as { lv: string; msg: string; n: number }[] | null;
    if (!log) return fail('the page does not expose window.__messages');
    for (const e of log.slice(reported)) {
      if (e.lv === 'err') fail(`the page reported an error: ${e.msg}`);
      else if (!notes.includes(e.msg)) notes.push(e.msg);
    }
    reported = log.length;
  };
  await messages().catch((e) => fail(`reading the page's messages: ${e}`));
  if (base.startsWith('landfall/')) {
    // the CPU body and the GLSL body of the field agree (the design:
    // a rock placed on the CPU must not float over the GPU's ground)
    const r = (await evaluate('JSON.stringify(window.__landfall.probe())').catch((e) =>
      fail(`the field probe: ${e}`),
    )) as string | undefined;
    const p = JSON.parse(r ?? 'null') as { n: number; maxDiff: number; worst: string } | null;
    if (!p) fail('the field probe returned nothing');
    else if (!(p.maxDiff < 0.01)) fail(`the CPU and GPU fields differ by ${p.maxDiff} m ${p.worst}`);
  }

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
    // a canvas may draw late (on screen, when its data arrives, or out of Landfall's opening fog, one colour for its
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
  if (name === 'terrain/index.html' && !args.includes('--no-tour')) {
    steps = await tour(send, evaluate, fail, messages, (s) => {
      step = s;
    });
  }
  handlers.delete(sid);
  await call('Target.closeTarget', { targetId }).catch((e) => notes.push(`could not close the tab: ${e}`));
  return { page: label, fails, notes, ms: since() - start, steps };
}

// ---- the Terrain tour ----
// the first point on the page, below its top third, where the land canvas is the topmost element
const LAND_POINT =
  '(()=>{for(let y=0.3;y<0.95;y+=0.05)for(let x=0.05;x<0.95;x+=0.05){const ' +
  `e=document.elementFromPoint(x*innerWidth,y*innerHeight);if(e&&e.tagName==='CANVAS')return ` +
  '[Math.round(x*innerWidth),Math.round(y*innerHeight)]}return null})()';
// the view pushed to both poles and a wide field
const EXTREME_VIEWS =
  'window.__view({tilt: 90, fov: 0.0005}); window.__view({tilt: -90, fov: 170}); window.__view({tilt: 3, ' +
  'fov: 50})';
type Send = (method: string, params?: Record<string, unknown>) => Promise<Record<string, Any>>;
async function tour(
  send: Send,
  evaluate: (e: string) => Promise<Any>,
  fail: (s: string) => void,
  messages: () => Promise<void>,
  setStep: (s: string) => void,
): Promise<string> {
  const SLICE_MS = 700; // the most one picker's presets take of a run
  // the tour stops starting steps 2.5 s short of the budget: a step's planned time is its last run's,
  // and on a loaded machine (other builds, load 15) the last
  // step ran long and the smoke was killed past 7.5 s. Every step is still covered, round-robin over runs,
  // a few fewer each run
  const deadline = budget - 2500;
  const state = readState();
  const partial: string[] = [];
  const plan: [string, () => Promise<void>][] = [];
  const setup: [string, () => Promise<void>][] = []; // what the steps stand on: always run, first, and not counted
  const step = (name: string, f: () => Promise<void>) => {
    plan.push([name, f]);
  };
  const mouse = (type: string, x: number, y: number, clickCount = 0) =>
    send('Input.dispatchMouseEvent', {
      type,
      x,
      y,
      button: 'left',
      buttons: type === 'mouseReleased' ? 0 : 1,
      clickCount,
    });
  const rect = async (sel: string): Promise<{ x: number; y: number; w: number; h: number }> => {
    const r = await evaluate(
      `(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return null;const ` +
        'b=e.getBoundingClientRect();return {x:b.x,y:b.y,w:b.width,h:b.height}})()',
    );
    if (!r) throw new Error(`no element ${sel}`);
    return r;
  };
  const tap = async (sel: string) => {
    const r = await rect(sel);
    await mouse('mousePressed', r.x + r.w / 2, r.y + r.h / 2, 1);
    await mouse('mouseReleased', r.x + r.w / 2, r.y + r.h / 2, 1);
  };
  const drag = async (x: number, y: number, dx: number, dy: number, n = 4) => {
    await mouse('mouseMoved', x, y);
    await mouse('mousePressed', x, y, 1);
    for (let i = 1; i <= n; i++) await mouse('mouseMoved', x + (dx * i) / n, y + (dy * i) / n);
    await mouse('mouseReleased', x + dx, y + dy, 1);
  };
  const settle = (ms = 60) => sleep(ms);
  /** opens a preset row's picker (by its label) and picks each item in turn by index */
  const pickAll = async (label: string, all = true) => {
    const open =
      `[...document.querySelectorAll('.row')].find((r)=>r.querySelector('.lab')?.textContent==='${label}')` +
      `?.querySelector('button.name')`;
    const count = async () => {
      await evaluate(`(()=>{const b=${open};if(!b)throw new Error('no ${label} row');b.click()})()`);
      return evaluate(`document.querySelectorAll('.picker:not(.going) .item').length`) as Promise<number>;
    };
    const n = await count();
    if (!n) throw new Error(`the ${label} picker lists nothing`);
    await evaluate(`document.querySelector('.picker:not(.going) button[aria-label=close]').click()`);
    // a picker may list hundreds (Place: 700+): each run takes a slice of it, from where the last run stopped,
    // so that every step runs
    // every time and the presets are covered over runs
    const from = all ? (state.resume[label] ?? 0) % n : 0;
    const until = Math.min(deadline, since() + SLICE_MS);
    delete state.resume[label];
    const began = since();
    for (let k = 0; k < (all ? n : 1); k++) {
      const i = (from + k) % n;
      // stop when the next one would run past the slice (judged by the mean so far), not after it has:
      // a place takes ~300 ms
      if (k > 0 && since() + (since() - began) / k > until) {
        // at least one each run, however late: a step that starts past the deadline still moves forward
        state.resume[label] = i;
        partial.push(`${label} ${k} of ${n}`);
        return;
      }
      // open, pick: one round trip (the page's work blocks the next one, so no waiting between)
      await evaluate(`(()=>{${open}.click();document.querySelectorAll('.picker:not(.going) .item')[${i}].click()})()`);
      if (i === n - 1 || label === 'Change place') await settle(60);
      await messages();
    }
  };

  step('the toast keeps its lines, and its timeout resets', async () => {
    // a hint (200 ms), 100 ms later another: the first must stay (the toast's end moves to 200 ms after the latest),
    // then both go
    // together; a line with no timeout pins the toast and goes only by its handle; one x closes all
    const r = (await evaluate(`(async()=>{
      const n = window.__notice, w = window.__withdraw, sleep = (m) => new Promise((ok) => setTimeout(ok, m));
      const count = () => document.querySelectorAll('#notices .notice').length;
      // the page's own lines (Building, the first hint) go first
      document.querySelector('#notices [aria-label=dismiss]')?.click();
      const seen = [];
      n('hint', 'smoke first', { ms: 200 });
      await sleep(100);
      n('hint', 'smoke second', { ms: 200 });
      seen.push(count());
      await sleep(125);
      seen.push(count());
      await sleep(150);
      seen.push(count());
      const run = n('hint', 'smoke process', { ms: 0 });
      n('hint', 'smoke other', { ms: 100 });
      n('hint', 'smoke other', { ms: 100 });
      seen.push(count());
      await sleep(150);
      seen.push(count());
      w(run);
      seen.push(count());
      document.querySelector('#notices [aria-label=dismiss]').click();
      seen.push(count());
      return seen;
    })()`)) as number[];
    if (r.join() !== '2,2,0,2,2,1,0') fail(`the toast's line counts were ${r.join()}, not 2,2,0,2,2,1,0`);
  });

  setup.push([
    'open the sheet',
    async () => {
      await tap('#sheetbtn');
      await settle(120);
    },
  ]);
  step('every sky preset', () => pickAll('Sky'));
  step('every scene preset', () => pickAll('Scene'));
  step('every place, Above included', async () => {
    // Change place is a debug function, in About's Debug block: open About, go through the places, come back
    await evaluate(`document.querySelector('button[aria-label="About details"]').click()`);
    await settle(320);
    await pickAll('Change place');
    await evaluate(`document.querySelector('.page.detail .back').click()`);
  });
  step('scrub the time strip', async () => {
    const s = await rect('#strip canvas');
    await drag(s.x + s.w / 2, s.y + s.h / 2, -220, 0);
    await drag(s.x + s.w / 2, s.y + s.h / 2, 300, 0);
    await evaluate('window.__time(0); window.__time(24); window.__time(12.5)');
    await settle();
  });
  step('strip in date mode and back', async () => {
    await tap('#strip .modebtn');
    const s = await rect('#strip canvas');
    await drag(s.x + s.w / 2, s.y + s.h / 2, -260, 0);
    await settle();
    await tap('#strip .modebtn');
    await settle();
  });
  step('zoom and tilt with the band', async () => {
    const t = await rect('#tilt canvas');
    await drag(t.x + 6, t.y + t.h / 2, 0, -70);
    await drag(t.x + 6, t.y + t.h * 0.3, 0, 50);
    await drag(t.x + 6, t.y + t.h * 0.8, 0, -90);
    await settle();
  });
  step('look about: drag, wheel, keys', async () => {
    await drag(300, 300, 120, 40);
    await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 300, y: 300, deltaX: 0, deltaY: -300 });
    await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 300, y: 300, deltaX: 0, deltaY: 900 });
    for (const key of ['ArrowLeft', 'ArrowUp', '+', '-'])
      await send('Input.dispatchKeyEvent', {
        type: 'keyDown',
        key,
        text: key === '+' || key === '-' ? key : undefined,
      });
    await settle();
  });
  step('double-tap to go home', async () => {
    // on the land itself: the sheet is open (setup), and a tap on it could follow one of its links away from the page
    const at = (await evaluate(LAND_POINT)) as [number, number] | null;
    if (!at) throw new Error('no point on the page where the land canvas is on top');
    const [x, y] = at;
    await mouse('mousePressed', x, y, 1);
    await mouse('mouseReleased', x, y, 1);
    await mouse('mousePressed', x, y, 2);
    await mouse('mouseReleased', x, y, 2);
    await settle(250); // the glide home goes on into the next step; an error in it is found there
  });
  step('extreme latitude and a date far in the past', async () => {
    for (const p of [
      { lat: 90 },
      { lat: -90 },
      { date: '-004713-01-01' },
      { lat: 90, date: '-004713-06-21' },
      { lat: 0, date: '+009999-12-31' },
      { lat: 40, date: '2026-03-21' },
    ]) {
      await evaluate(`window.__when(${JSON.stringify(p)})`);
      await settle(50);
    }
    await evaluate(EXTREME_VIEWS);
    await settle();
  });
  // the sheet is opened first (the pickers need it open); then the steps from the cursor, round and round
  const count = plan.length;
  const start = (state.cursor ?? Math.floor(Math.random() * count)) % count;
  const order = [...plan.slice(start), ...plan.slice(0, start)];
  let ran = 0;
  let reached = 0;
  for (const [name, f] of setup) {
    setStep(`tour: ${name}`);
    try {
      await f();
    } catch (e) {
      fail(`the step failed: ${e instanceof Error ? e.message : e}`);
    }
  }
  for (const [name, f] of order) {
    // the first step always runs (so the cursor moves); a later one only if its last time fits before the deadline
    if (reached > 0 && since() + (state.ms[name] ?? 0) > deadline) break;
    reached++;
    setStep(`tour: ${name}`);
    const t = since();
    try {
      await f();
      state.ms[name] = since() - t;
      if (process.env['SMOKE_VERBOSE']) process.stdout.write(`    tour ${name}: ${since() - t} ms\n`);
      await messages();
      ran++;
    } catch (e) {
      fail(`the step failed: ${e instanceof Error ? e.message : e}`);
    }
  }
  // the next run starts at the first step this one did not reach (when all were run, one on,
  // so that the start still moves)
  state.cursor = (start + (reached < count ? reached : 1)) % count;
  writeFileSync(STATE, JSON.stringify(state));
  const part = partial.length ? `; part only: ${partial.join(', ')}` : '';
  const next = reached < count ? `; next run starts at "${plan[state.cursor]?.[0]}"` : '';
  return `${ran} of ${count} steps, from #${start} "${plan[start]?.[0]}"${part}${next}`;
}

// ---- the shaders: compiled and linked in a tab of this Chrome (no second browser for it) ----
async function shaderPage(): Promise<Result> {
  const start = since();
  const fails: string[] = [];
  const notes: string[] = [];
  const { targetId } = await call('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await call('Target.attachToTarget', { targetId, flatten: true });
  const { shaderTest, shaderVerdict } = await shaderLib;
  const r = await call('Runtime.evaluate', { expression: shaderTest, returnByValue: true }, sessionId as string);
  const v = shaderVerdict(r['result']?.value ?? r['exceptionDetails']?.text);
  if (v.ok) notes.push(v.text);
  else fails.push(v.text);
  await call('Target.closeTarget', { targetId }).catch((e) => notes.push(`could not close the tab: ${e}`));
  return { page: 'shaders', fails, notes, ms: since() - start, steps: '' };
}

// ---- run ----
const smoke = (p: string): Promise<Result> =>
  (p === 'shaders' ? shaderPage() : smokePage(p)).catch(
    (e): Result => ({
      page: p,
      fails: [`the smoke test itself failed: ${e instanceof Error ? (e.stack ?? e.message) : e}`],
      notes: [],
      ms: since(),
      steps: '',
    }),
  );
// Beside the tour (which runs on to the budget) the pages that make a whole world open first, one after the other (they
// share the GPU and its one compiler), then the rest, so many at a time: all 46 at once passed their own 5 s wait now
// and then, with nothing wrong in them.
const LANES = 8;
const TOUR = 'terrain/index.html';
// (land.html too: in four checks of 2026-12-23 and 24 the GPU hung and was reset while it was open among seven others,
// it was the only page to fail, and the reset took the GPU from every other program on the Mac)
const WORLDS = ['landfall/index.html', 'arising/index.html?eye', 'land.html'];
const results: Result[] = [];
const inLanes = (names: string[], lanes = LANES) =>
  Promise.all(
    Array.from({ length: lanes }, async () => {
      for (let p = names.shift(); p; p = names.shift()) results.push(await smoke(p));
    }),
  );
const toured = inLanes(pages.filter((p) => p === TOUR));
await inLanes(
  pages.filter((p) => WORLDS.includes(p)),
  1,
);
await inLanes([...(only ? [] : ['shaders']), ...pages.filter((p) => p !== TOUR && !WORLDS.includes(p))]);
await toured;
let bad = 0 as number;
for (const r of results.sort((a, b) => a.page.localeCompare(b.page))) {
  process.stdout.write(`  ${r.fails.length ? 'FAIL' : 'ok  '} ${r.page} ${r.ms} ms\n`);
  if (r.steps) process.stdout.write(`smoke: tour ran ${r.steps}\n`); // always said, so that a short tour is seen
  for (const f of r.fails.slice(0, 6)) process.stdout.write(`       ${f}\n`);
  if (r.fails.length > 6) process.stdout.write(`       ... and ${r.fails.length - 6} more\n`);
  for (const n of r.notes.slice(0, 5)) process.stdout.write(`       note: ${n.slice(0, 200)}\n`);
  if (r.fails.length) bad++;
}
process.stdout.write(`smoke: ${results.length - bad}/${results.length} pages clean in ${since()} ms\n`);
finish(bad ? 1 : 0);
