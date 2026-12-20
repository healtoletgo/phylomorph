// From the repository root: node meta/history/2026-12-19-mountains/reference-capture.mjs /tmp/ref5
// Uses the locally built frozen Bedrock package. If absent, build it at 70b19e17 in a separate checkout.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const out = resolve(process.argv[2] ?? '/tmp/ref5');
const built = resolve(process.argv[3] ?? join(root, 'docs/phylomorph/bedrock'));
const temp = mkdtempSync(join(tmpdir(), 'ref5-driver-'));
const page = join(temp, 'bedrock');
const width = 320;
const height = 200;
const when = { time: 10, date: '2026-06-21', lat: 40 };

try {
  mkdirSync(out, { recursive: true });
  mkdirSync(page);
  for (const file of ['bedrock.js', 'bedrock_bg.wasm', 'land.json']) {
    copyFileSync(join(built, file), join(page, file));
  }

  // Use shot's Chrome flags, CDP driver and lifecycle with a temporary document root.
  const shot = readFileSync(join(root, 'scripts/shot.ts'), 'utf8')
    .replace("from './browser.ts'", `from ${JSON.stringify(join(root, 'scripts/browser.ts'))}`)
    .replace("new URL('../docs/phylomorph/', import.meta.url).pathname", JSON.stringify(temp))
    .replace("join(DOCS, 'terrain/main.js')", "join(DOCS, 'bedrock/bedrock.js')");
  writeFileSync(join(temp, 'shot.ts'), shot);
  writeFileSync(
    join(page, 'index.html'),
    `<!doctype html><meta charset="utf-8"><title>Bedrock reference</title><link rel="icon" href="data:,"><style>body { margin: 0 }</style>
    <canvas width="${width}" height="${height}"></canvas>`,
  );
  execFileSync(join(root, 'node_modules/.bin/esbuild'), [
    join(root, 'src/bedrock/air.ts'), '--bundle', '--format=esm', `--outfile=${join(page, 'air.js')}`,
  ], { stdio: 'inherit' });

  const capture = async (when) => {
    const counters = { shader: 0, blades: 0 };
    const createShader = GPUDevice.prototype.createShaderModule;
    const anchor = '    if (t >= 0.0) {\n      if ((flags & 4u)';
    GPUDevice.prototype.createShaderModule = function (description) {
      if (description.label !== 'bedrock') return createShader.call(this, description);
      if (!description.code.includes(anchor)) throw Error('Frozen direct fragment shader was not found');
      counters.shader++;
      const owner = `
    if ((flags & 8192u) != 0u) {
      if (t < 0.0) { return vec4<f32>(0.0, 0.0, 0.0, 1.0); }
      if (isSea((d * t).xz)) { return vec4<f32>(0.0, 0.0, 1.0, 1.0); }
      return vec4<f32>(1.0, 0.0, 0.0, 1.0);
    }
`;
      return createShader.call(this, { ...description, code: description.code.replace(anchor, owner + anchor) });
    };

    const drawIndirect = GPURenderPassEncoder.prototype.drawIndirect;
    GPURenderPassEncoder.prototype.drawIndirect = function (...args) {
      if (this.label !== 'blades') return drawIndirect.apply(this, args);
      counters.blades++;
    };

    const { default: init, Bedrock } = await import('/bedrock/bedrock.js');
    const { airOf } = await import('/bedrock/air.js');
    const { views } = await (await fetch('/bedrock/land.json')).json();
    if (views.length !== 20) throw Error(`Expected 20 authored views, got ${views.length}`);
    await init({ module_or_path: '/bedrock/bedrock_bg.wasm' });
    const canvas = document.querySelector('canvas');
    const errors = [];
    const engine = await Bedrock.create(canvas, (message) => errors.push(message));
    const { sun, rows } = airOf(when);
    engine.set_air(sun, rows);
    const rad = Math.PI / 180;
    const widest = 2 * Math.atan(Math.tan(25 * rad) * canvas.height / canvas.width) / rad;
    const images = [];
    for (const view of views) {
      const verticalFovDeg = Math.min(widest, Math.max(5, view.fov));
      // Keep the snapshot in the same callback as submission, while the swap texture is live.
      const snapshot = (mask) => new Promise((resolve, reject) => {
        engine.set_skip(64 | (mask ? 8192 : 0));
        function frame() {
          try {
            if (!engine.frame(when.time * 3600, view.pan * rad, view.tilt * rad, verticalFovDeg * rad)) {
              requestAnimationFrame(frame);
            } else {
              resolve(canvas.toDataURL('image/png').split(',')[1]);
            }
          } catch (error) {
            reject(error);
          }
        }
        requestAnimationFrame(frame);
      });
      images.push({ ...view, verticalFovDeg, rgb: await snapshot(false), mask: await snapshot(true) });
    }
    if (errors.length) throw Error(errors.join('\n'));
    if (counters.shader !== 1 || counters.blades === 0) throw Error(JSON.stringify(counters));
    return { images, sunLand: [...sun], sunSky: [...rows.slice(16, 19)], counters };
  };

  const resultPath = join(temp, 'result.json');
  execFileSync(process.execPath, [
    join(temp, 'shot.ts'), 'bedrock/index.html', '--size', `${width}x${height}`,
    '--dpr', '1', '--wait', '1000', '--timeout', '90000',
    '--js', `return (${capture.toString()})(${JSON.stringify(when)});`,
    '--result', resultPath, '--out', join(temp, 'last.png'),
  ], { stdio: 'inherit' });

  const { images, ...details } = JSON.parse(readFileSync(resultPath, 'utf8'));
  const sha256 = createHash('sha256').update(readFileSync(join(page, 'bedrock_bg.wasm'))).digest('hex');
  const fixtures = images.map(({ rgb, mask, ...view }, index) => {
    const stem = String(index).padStart(2, '0');
    const colorFile = `${stem}.png`;
    const maskFile = `${stem}.mask.png`;
    writeFileSync(join(out, colorFile), Buffer.from(rgb, 'base64'));
    writeFileSync(join(out, maskFile), Buffer.from(mask, 'base64'));
    return { ...view, colorFile, maskFile };
  });
  const metadata = {
    width, height, when, frozenRevision: '70b19e17', sha256, ...details,
    owners: { sky: [0, 0, 0], terrain: [255, 0, 0], sea: [0, 0, 255] },
    fixtures,
  };
  writeFileSync(join(out, 'reference.json'), `${JSON.stringify(metadata, null, 2)}\n`);
  console.log(`Wrote ${fixtures.length} Bedrock pairs to ${out}`);
} finally {
  rmSync(temp, { recursive: true, force: true });
}
