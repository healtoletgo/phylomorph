// Compiles every shader of the ink renderer (src/ink/gl.ts SHADERS) and links its programs, in headless Chrome's own WebGL2 (the real
// compiler, no page, no scene), so a shader that does not compile fails `npm run quick`, not the page. Prints the first error.

import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'esbuild';
import { launchChrome } from './browser.ts';

const CHROME = [
  process.env['CHROME'],
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].find((p) => p && existsSync(p));
if (!CHROME) {
  process.stderr.write('shaders: no Chrome (set CHROME to its path)\n');
  process.exit(1);
}
const bundle = await build({
  entryPoints: [new URL('../src/ink/gl.ts', import.meta.url).pathname],
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
  logLevel: 'silent',
});
const code = bundle.outputFiles[0]?.text ?? '';
const { SHADERS } = (await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`)) as {
  SHADERS: Record<string, string>;
};
// the programs gl.ts makes: [vertex, fragment]
const PAIRS: [string, string][] = [
  ['VS_FIELD', 'FS_FIELD'],
  ['VS_PIECE', 'FS_PIECE'],
  ['VS_PROJECT_PIECE', 'FS_NONE'],
  ['VS_PROJECT_DROP', 'FS_NONE'],
  ['VS_FULL', 'FS_INK'],
  ['VS_MESH', 'FS_MESH'],
  ['VS_FULL', 'FS_CONTOUR'],
  ['VS_FULL', 'FS_SURFACE'],
  ['VS_FIELD', 'FS_LIGHT'],
  ['VS_FULL', 'FS_SKY'],
  ['VS_FULL', 'FS_TONE'],
];
const test = `(()=>{const S=${JSON.stringify(SHADERS)};const P=${JSON.stringify(PAIRS)};
const gl=document.createElement('canvas').getContext('webgl2');if(!gl)return 'no webgl2';
const sh=(t,n)=>{const s=gl.createShader(t);gl.shaderSource(s,S[n]);gl.compileShader(s);return gl.getShaderParameter(s,gl.COMPILE_STATUS)?s:null;};
const bad=[];const logs={};
for(const [v,f] of P){const a=sh(gl.VERTEX_SHADER,v),b=sh(gl.FRAGMENT_SHADER,f);
 if(!a||!b){bad.push(f);continue;}
 const p=gl.createProgram();gl.attachShader(p,a);gl.attachShader(p,b);gl.linkProgram(p);
 if(!gl.getProgramParameter(p,gl.LINK_STATUS))bad.push(f+' (link: '+gl.getProgramInfoLog(p)+')');}
if(bad.length){for(const n of Object.keys(S)){const s=gl.createShader(n.startsWith('VS')?gl.VERTEX_SHADER:gl.FRAGMENT_SHADER);gl.shaderSource(s,S[n]);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))logs[n]=gl.getShaderInfoLog(s);}}
return JSON.stringify({bad,logs});})()`;
const port = 9700 + Math.floor(Math.random() * 90);
const chrome = launchChrome(
  CHROME,
  [
    '--headless=new',
    '--mute-audio',
    '--ignore-gpu-blocklist',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${join(mkdtempSync(join(tmpdir(), 'shaders-')), 'profile')}`,
    'about:blank',
  ],
  { stdio: 'ignore' },
);
const done = (status: number): never => {
  chrome.kill('SIGKILL');
  process.exit(status);
};
setTimeout(() => {
  process.stderr.write('shaders: timed out\n');
  done(1);
}, 20000).unref();
let url = '';
let lastErr: unknown;
for (let i = 0; i < 300 && !url; i++) {
  try {
    const tabs = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()) as {
      type: string;
      webSocketDebuggerUrl: string;
    }[];
    url = tabs.find((t) => t.type === 'page')?.webSocketDebuggerUrl ?? '';
  } catch (e) {
    lastErr = e; // kept: the next try may succeed; the last one is reported if none does
  }
  if (!url) await new Promise((r) => setTimeout(r, 30));
}
if (!url) throw new Error('Chrome did not start: no page listed at /json', { cause: lastErr });
const ws = new WebSocket(url);
await new Promise((r) => ws.addEventListener('open', r));
ws.addEventListener('message', (m) => {
  const d = JSON.parse(String(m.data));
  if (d.id !== 1) return;
  const v = String(d.result?.result?.value ?? d.result?.exceptionDetails?.text);
  let r: { bad: string[]; logs: Record<string, string> } | null = null;
  try {
    r = JSON.parse(v);
  } catch (e) {
    process.stderr.write(`shaders: the page's answer is not JSON (${e})\n`);
  }
  if (r && r.bad.length === 0) {
    process.stdout.write(`shaders: ${Object.keys(SHADERS).length} compile, ${PAIRS.length} programs link\n`);
    done(0);
  }
  process.stderr.write(`shaders: FAILED ${r ? r.bad.join(', ') : v}\n`);
  for (const [n, l] of Object.entries(r?.logs ?? {}))
    process.stderr.write(`${n}: ${l.split('\n').slice(0, 4).join('\n')}\n`);
  done(1);
});
ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: test, returnByValue: true } }));
