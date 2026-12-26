// One picture of a built page in WebKit (Playwright's WebKit, the engine under iOS Chrome/Safari).
//   node scripts/shot-webkit.ts land.html#sun=0.54&turn=20 --out /path/x.png [--size 393x662] [--dpr 3] [--wait 4000]
//   [--el id] [--info] [--strict]
// Prints the PNG path, then (with --info) the WebGL renderer and extensions. Needs playwright-core:
// set PLAYWRIGHT_CORE to its folder
// if it is not found beside this repo or in ~/projects/glyphrunner/node_modules.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

const core = [
  process.env['PLAYWRIGHT_CORE'],
  join(homedir(), 'projects/glyphrunner/node_modules/playwright-core'),
].find((p) => p && existsSync(p));
if (!core) throw new Error('shot-webkit: no playwright-core (set PLAYWRIGHT_CORE)');
const { webkit } = (await import(join(core, 'index.mjs'))).default as { webkit: { launch(): Promise<Browser> } };

interface Page {
  on(ev: string, f: (x: never) => void): void;
  goto(u: string): Promise<unknown>;
  waitForTimeout(n: number): Promise<void>;
  screenshot(): Promise<Buffer>;
  locator(s: string): { scrollIntoViewIfNeeded(): Promise<void>; screenshot(): Promise<Buffer> };
  evaluate<T>(f: () => T): Promise<T>;
}
interface Browser {
  newContext(o: object): Promise<{ newPage(): Promise<Page> }>;
  close(): Promise<void>;
}
const DOCS = new URL('../docs/phylomorph/', import.meta.url).pathname;
const TYPES: Record<string, string> = {
  html: 'text/html',
  js: 'text/javascript',
  json: 'application/json',
  png: 'image/png',
};
const args = process.argv.slice(2);
const flag = (n: string, d = '') => {
  const i = args.indexOf(`--${n}`);
  return i >= 0 ? (args[i + 1] ?? d) : d;
};
const page = args.find((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--')) ?? 'index.html';
const out = resolve(flag('out', 'shot-webkit.png'));
const [W, H] = flag('size', '393x662').split('x').map(Number) as [number, number];
const dpr = Number(flag('dpr', '3'));
const seen = { errors: 0 };
const wait = Number(flag('wait', '4000'));

const server = createServer((req, res) => {
  const name =
    decodeURIComponent((req.url ?? '/').split(/[?#]/)[0] ?? '')
      .replace(/^\/+/, '')
      .replace(/\.\.+/g, '') || 'index.html';
  try {
    res.writeHead(200, { 'content-type': TYPES[name.split('.').pop() ?? ''] ?? 'application/octet-stream' });
    res.end(readFileSync(join(DOCS, name)));
  } catch (e) {
    // a missing file is the answer; anything else is reported
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT') process.stderr.write(`serve ${name}: ${e}; answered 404\n`);
    res.writeHead(404).end();
  }
});
await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
const port = (server.address() as { port: number }).port;
const browser = await webkit.launch();
const timer = setTimeout(() => process.exit(1), Number(flag('timeout', '90000')));
try {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: dpr });
  const p = await ctx.newPage();
  p.on('pageerror', (e: unknown) => process.stderr.write(`page error: ${String(e).slice(0, 800)}\n`));
  p.on('console', (m: { type(): string; text(): string }) => {
    if (m.type() !== 'error' && m.type() !== 'warning') return;
    seen.errors++;
    process.stderr.write(`console ${m.type()}: ${m.text().slice(0, 800)}\n`);
  });
  await p.goto(`http://127.0.0.1:${port}/${page}`);
  await p.waitForTimeout(wait);
  const el = flag('el');
  if (el) await p.locator(`#${el}`).scrollIntoViewIfNeeded();
  writeFileSync(out, el ? await p.locator(`#${el}`).screenshot() : await p.screenshot());
  process.stdout.write(`${out}\n`);
  if (args.includes('--info'))
    process.stdout.write(
      `${await p.evaluate(() => {
        const gl = document.createElement('canvas').getContext('webgl2') as WebGL2RenderingContext | null;
        if (!gl) return 'no webgl2';
        const d = gl.getExtension('WEBGL_debug_renderer_info');
        return JSON.stringify({
          renderer: d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
          version: gl.getParameter(gl.VERSION),
          extensions: gl.getSupportedExtensions(),
        });
      })}\n`,
    );
} finally {
  clearTimeout(timer);
  await browser.close();
  if (seen.errors > 0 && args.includes('--strict')) process.exitCode = 1; // WebGL errors fail the check
  server.close();
}
