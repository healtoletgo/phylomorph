// Compiles every shader of the ink renderer (src/ink/gl.ts SHADERS) and links its programs, in headless Chrome's own WebGL2 (the real
// compiler, no page, no scene), so a shader that does not compile fails `npm run quick`, not the page. Prints the first error.

import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launchChrome } from './browser.ts';
import { shaderVerdict, shaderTest as test } from './shader-test.ts';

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
  const v = shaderVerdict(d.result?.result?.value ?? d.result?.exceptionDetails?.text);
  (v.ok ? process.stdout : process.stderr).write(`${v.text}\n`);
  done(v.ok ? 0 : 1);
});
ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: test, returnByValue: true } }));
