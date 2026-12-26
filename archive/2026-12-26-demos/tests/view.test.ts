// The view is one definition run twice (src/ink/view.ts): on the CPU and as GLSL. This reads probe points back from a
// vertex shader (transform feedback, headless Chrome's own WebGL2) and compares them with the CPU, for each variant.
// Without Chrome the GPU half says so and passes, as the other Chrome checks do.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import type { Camera } from '../src/ink/camera.ts';
import { project, type Zoom } from '../src/ink/space.ts';
import { cameraView, GLSL_VIEW, place, VIEW_FLOATS, type View, viewUniforms, zoomView } from '../src/ink/view.ts';

const FRAME = { t: 0, w: 900, h: 600, night: false, still: false, text: 1, number: 0, palette: 'gilded' } as never;
const CHROME = [
  process.env['CHROME'],
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].find((p) => p && existsSync(p));

const zoom: Zoom = { target: [300, 200], depth: 1, centre: [450, 300], Z: 3.2, k: 0.6 };
const persp: Camera = { at: [3, 2, 40], to: [0, 1, 0], fov: 0.9, near: 0.5 };
const ortho: Camera = { at: [0, 0, 50], to: [1, 2, 0], fov: 0, scale: 37, centre: [0.4, 0.6] };
const VIEWS: [string, View][] = [
  ['zoom', zoomView(zoom)],
  ['zoom at rest', zoomView({ ...zoom, k: 0 })],
  ['perspective', cameraView(persp, FRAME)],
  ['orthographic', cameraView(ortho, FRAME)],
];
const PROBES: [number, number, number][] = [
  [0, 0, 0],
  [120, 340, 1],
  [800, 50, -2],
  [450, 300, 3],
  [-4, 1.5, 6],
  [2.5, 0.2, -10],
  [1, 9, 38.5],
  [3, 2, 41],
];

test('the zoom variant is space.ts project, and a camera variant is its projection', () => {
  for (const [x, y, z] of PROBES) {
    const a = place(zoomView(zoom), [x, y, z], 2);
    const b = project(zoom, [x, y], 2);
    assert.ok(a && Math.abs(a.x - b[0]) < 1e-9 && Math.abs(a.y - b[1]) < 1e-9);
  }
  const behind = place(cameraView(persp, FRAME), [3, 2, 41], 0);
  assert.equal(behind, null, 'a point behind a perspective camera is not drawn');
});

const driver = (): string => `(()=>{
const gl=document.createElement('canvas').getContext('webgl2'); if(!gl) return 'no webgl2';
const vs=\`#version 300 es
${GLSL_VIEW}
in vec4 aP; out vec4 vOut;
void main(){ vOut=viewPoint(aP.xyz, aP.w); gl_Position=vec4(0.); }\`;
const fs='#version 300 es\\nprecision highp float; out vec4 o; void main(){ o=vec4(0.); }';
const mk=(t,s)=>{const x=gl.createShader(t);gl.shaderSource(x,s);gl.compileShader(x);if(!gl.getShaderParameter(x,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(x));return x;};
const p=gl.createProgram(); gl.attachShader(p,mk(gl.VERTEX_SHADER,vs)); gl.attachShader(p,mk(gl.FRAGMENT_SHADER,fs));
gl.transformFeedbackVaryings(p,['vOut'],gl.SEPARATE_ATTRIBS); gl.linkProgram(p);
if(!gl.getProgramParameter(p,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
gl.useProgram(p);
const probes=new Float32Array(${JSON.stringify(PROBES.flatMap(([x, y, z]) => [x, y, z, 2]))});
const n=probes.length/4;
const ib=gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER,ib); gl.bufferData(gl.ARRAY_BUFFER,probes,gl.STATIC_DRAW);
const loc=gl.getAttribLocation(p,'aP'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc,4,gl.FLOAT,false,0,0);
const ob=gl.createBuffer(); gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER,ob); gl.bufferData(gl.TRANSFORM_FEEDBACK_BUFFER,n*16,gl.STATIC_READ);
const tf=gl.createTransformFeedback(); gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK,tf); gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER,0,ob);
const out={};
for(const [name,u] of ${JSON.stringify(VIEWS.map(([n, v]) => [n, [...viewUniforms(v, new Float32Array(VIEW_FLOATS))]]))}){
  gl.uniform4fv(gl.getUniformLocation(p,'uView'),new Float32Array(u));
  gl.enable(gl.RASTERIZER_DISCARD); gl.beginTransformFeedback(gl.POINTS); gl.drawArrays(gl.POINTS,0,n); gl.endTransformFeedback();
  const r=new Float32Array(n*4); gl.getBufferSubData(gl.TRANSFORM_FEEDBACK_BUFFER,0,r); out[name]=[...r];
}
return JSON.stringify(out);})()`;

test('the GLSL view matches the CPU for every variant', { skip: !CHROME }, async (ctx) => {
  const port = 9800 + Math.floor(Math.random() * 90);
  const chrome = spawn(
    CHROME as string,
    [
      '--headless=new',
      '--mute-audio',
      '--ignore-gpu-blocklist',
      ...(process.env['CI'] ? ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : []),
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${join(mkdtempSync(join(tmpdir(), 'view-')), 'profile')}`,
      'about:blank',
    ],
    { stdio: 'ignore' },
  );
  try {
    let url = '';
    for (let i = 0; i < 300 && !url; i++) {
      try {
        const tabs = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()) as {
          type: string;
          webSocketDebuggerUrl: string;
        }[];
        url = tabs.find((t) => t.type === 'page')?.webSocketDebuggerUrl ?? '';
      } catch {}
      if (!url) await new Promise((r) => setTimeout(r, 30));
    }
    if (!url) {
      ctx.skip('headless Chrome did not start');
      return;
    }
    const ws = new WebSocket(url);
    await new Promise((r) => ws.addEventListener('open', r));
    const reply = new Promise<string>((resolve) =>
      ws.addEventListener('message', (m) => {
        const d = JSON.parse(String(m.data));
        if (d.id === 1) resolve(String(d.result?.result?.value ?? d.result?.exceptionDetails?.exception?.description));
      }),
    );
    ws.send(
      JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: driver(), returnByValue: true } }),
    );
    const got = JSON.parse(await reply) as Record<string, number[]>;
    for (const [name, v] of VIEWS)
      PROBES.forEach(([x, y, z], i) => {
        const g = (got[name] ?? []).slice(i * 4, i * 4 + 4);
        const c = place(v, [x, y, z], 2);
        const want = c ? [c.x, c.y, c.z, c.size] : [0, 0, 0, 0];
        want.forEach((w, j) => {
          const tol = 2e-3 * Math.max(1, Math.abs(w));
          assert.ok(Math.abs((g[j] ?? Number.NaN) - w) <= tol, `${name} probe ${i} [${j}]: gpu ${g[j]}, cpu ${w}`);
        });
      });
    ws.close();
  } finally {
    chrome.kill('SIGKILL');
  }
});
