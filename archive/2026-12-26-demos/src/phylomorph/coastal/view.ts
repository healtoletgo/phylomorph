// The viewer's drawing, in WebGL2: the camera of V8 (a fixed eye, pan/tilt/horizontal FOV, rectilinear, curvature dropped per vertex),
// the four nested grids as meshes (land and water), the sky, and the objects as instanced symbolic meshes. The colours, light and haze are
// those of render_phylomorph_v8.py (sample, objects, the water post-pass). Depth is logarithmic so that 5 cm and 400 km share one buffer.

import type { Grid, Thing, World } from './data.ts';
import { flatten, grassParts, rockParts, treeParts } from './meshes.ts';

export type Cam = { pan: number; tilt: number; fov: number };
export const EYE = 13.65;
const EARTH = 6371000;
const ASPECT = 16 / 9;

const COMMON = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform vec3 uRight, uFront, uUp; uniform vec2 uProj;
const float EYE = 13.65, EARTH = 6371000., NEAR = 0.05, FAR = 400000.;
vec4 project(vec3 v) {
  float vf = dot(v, uFront);
  float lz = 2. * log2(max(vf, NEAR) / NEAR) / log2(FAR / NEAR) - 1.;
  return vec4(dot(v, uRight) * uProj.x, dot(v, uUp) * uProj.y, lz * vf, vf);
}
vec3 haze(vec3 c, float r) { return mix(c, vec3(216., 232., 242.) / 255., 1. - exp(-r / 21000.)); }
vec3 rayAt(vec2 frag, vec2 size) {
  vec2 ndc = frag / size * 2. - 1.;
  return uFront + ndc.x / uProj.x * uRight + ndc.y / uProj.y * uUp;
}
`;

const VS_GRID = `${COMMON}
uniform sampler2D uTex; uniform int uN, uWater; uniform float uStep, uOrigin, uSink;
out vec2 vXY; out float vH; out vec2 vGrad; out vec2 vD; out float vWet, vRiver;
void main() {
  ivec2 q = ivec2(gl_VertexID % uN, gl_VertexID / uN);
  ivec2 hi = ivec2(uN - 1);
  vec4 t = texelFetch(uTex, q, 0);
  float gx = texelFetch(uTex, clamp(q + ivec2(1, 0), ivec2(0), hi), 0).r - texelFetch(uTex, clamp(q - ivec2(1, 0), ivec2(0), hi), 0).r;
  float gy = texelFetch(uTex, clamp(q + ivec2(0, 1), ivec2(0), hi), 0).r - texelFetch(uTex, clamp(q - ivec2(0, 1), ivec2(0), hi), 0).r;
  float x = uOrigin + float(q.x) * uStep, y = uOrigin + float(q.y) * uStep;
  vXY = vec2(x, y); vH = t.r; vGrad = vec2(gx, gy) / (2. * uStep); vD = t.ba;
  vWet = (t.b == 0. || t.a == 0.) ? 1. : 0.; vRiver = t.a == 0. ? 1. : 0.;
  float h = uWater == 1 ? t.g : t.r;
  gl_Position = project(vec3(x, y, h - uSink - EYE - (x * x + y * y) / (2. * EARTH)));
}`;

const FS_LAND = `${COMMON}
in vec2 vXY; in float vH; in vec2 vGrad; in vec2 vD; in float vWet, vRiver;
uniform float uShore;
out vec4 o;
void main() {
  float x = vXY.x, y = vXY.y, s = vH, sl = length(vGrad), r = length(vXY);
  vec3 c = vec3(119., 156., 84.) / 255.;
  c = mix(c, vec3(141., 126., 99.) / 255., clamp((sl - .32) / .9, 0., 1.));
  c = mix(c, vec3(118., 122., 113.) / 255., clamp((s - 450.) / 700., 0., 1.));
  c = mix(c, vec3(238., 243., 246.) / 255., clamp((s - 1620. - 260. * clamp(sl, 0., 1.) - 100. * sin(x / 400. + y / 580.)) / 420., 0., 1.));
  if (uShore > .5) c = mix(c, vec3(155., 146., 116.) / 255., max(clamp(1. - vD.x / 3., 0., 1.), clamp(1. - vD.y / 1.6, 0., 1.)) * .78);
  c *= .50 + .66 * clamp((.50 * vGrad.x - .40 * vGrad.y + .77) / sqrt(1. + sl * sl), 0., 1.);
  c *= 1. + .035 * sin(x * .12 + y * .17) * cos(y * .21 - x * .08) + .006 * cos(x * 2.1 - y * 1.3) * exp(-r / 40.);
  o = vec4(haze(c, r), 1.);
}`;

const FS_WATER = `${COMMON}
in vec2 vXY; in float vH; in vec2 vGrad; in vec2 vD; in float vWet, vRiver;
uniform vec2 uSize; uniform vec2 uRocks[8]; uniform int uRockCount;
out vec4 o;
void main() {
  if (vWet < .5) discard;
  float wx = vXY.x, wy = vXY.y, rr = length(vXY);
  bool ocean = vRiver < .5;
  vec3 ray = rayAt(gl_FragCoord.xy, uSize);
  float sinA = ray.z / length(ray);
  float amp = .065;
  float wave = amp * sin(wx * .37 + wy * .25 + .8 * sin(wy * .085)) + amp * .45 * sin(wx * .82 - wy * .63 + .6 * sin(wx * .12));
  for (int i = 0; i < 8; i++) {
    if (i >= uRockCount) break;
    float dx = wx - uRocks[i].x, dy = wy - uRocks[i].y;
    float along = -.85 * dx + .53 * dy, cross = .53 * dx + .85 * dy;
    if (along > 0.) wave += .17 * sin(8. * along - 5. * abs(cross)) * exp(-max(along, 0.) / 3.5 - pow(cross / (.55 + .24 * max(along, 0.)), 2.));
  }
  float fres = .025 + .65 * pow(1. - clamp(-sinA + wave * .025, 0., 1.), 5.);
  vec3 base = ocean ? vec3(46., 105., 137.) / 255. : vec3(62., 120., 130.) / 255.;
  vec3 v = mix(base, vec3(185., 214., 232.) / 255., fres);
  v *= 1. + wave * exp(-rr / (ocean ? 150. : 230.));
  o = vec4(haze(v, rr), 1.);
}`;

const VS_SKY = `${COMMON}
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.);
  gl_Position = vec4(p, 1., 1.);
}`;
const FS_SKY = `${COMMON}
uniform vec2 uSize; out vec4 o;
void main() {
  vec3 ray = rayAt(gl_FragCoord.xy, uSize);
  float t = clamp(atan(ray.z, length(ray.xy)) / .5, 0., 1.);
  o = vec4(mix(vec3(226., 239., 249.), vec3(145., 188., 229.), t) / 255., 1.);
}`;

const VS_OBJ = `${COMMON}
in vec3 aP0, aP1, aP2; in vec4 aCS; in vec3 aI0, aI1;
out vec3 vCol;
vec3 place(vec3 p) {
  float c = cos(aI1.z), s = sin(aI1.z);
  return vec3(vec2(p.x * c + p.y * s, -p.x * s + p.y * c) * aI1.y, p.z * aI1.x);
}
void main() {
  vec3 base = vec3(aI0.xy, aI0.z - EYE - dot(aI0.xy, aI0.xy) / (2. * EARTH));
  vec3 a = place(aP0), b = place(aP1), c = place(aP2);
  vec3 n = cross(b - a, c - a); n /= max(1e-10, length(n));
  float sh = .68 + .44 * max(0., dot(n, vec3(-.48, .40, .78)));
  vCol = clamp(haze(aCS.rgb * sh, length(aI0.xy)), 0., 1.);
  gl_Position = project(base + (aCS.w < .5 ? a : aCS.w < 1.5 ? b : c));
}`;
const FS_OBJ = `${COMMON}
in vec3 vCol; out vec4 o;
void main() { o = vec4(vCol, 1.); }`;

function compile(gl: WebGL2RenderingContext, type: number, src: string, name: string): WebGLShader {
  const s = gl.createShader(type);
  if (!s) throw new Error(`could not create the ${name} shader`);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
    throw new Error(`the ${name} shader does not compile: ${gl.getShaderInfoLog(s) ?? '(no log)'}`);
  return s;
}
function program(
  gl: WebGL2RenderingContext,
  vs: string,
  fs: string,
  name: string,
  attribs: string[] = [],
): WebGLProgram {
  const p = gl.createProgram();
  if (!p) throw new Error(`could not create the ${name} program`);
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs, `${name} vertex`));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs, `${name} fragment`));
  attribs.forEach((a, i) => {
    gl.bindAttribLocation(p, i, a);
  });
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS))
    throw new Error(`the ${name} program does not link: ${gl.getProgramInfoLog(p) ?? '(no log)'}`);
  return p;
}

type Mesh = {
  vao: WebGLVertexArrayObject;
  count: number;
  tex: WebGLTexture;
  land: number;
  water: number;
  grid: Grid;
  sink: number;
};
type Group = { vao: WebGLVertexArrayObject; inst: WebGLBuffer; verts: number };

const DECIDUOUS = ['riverside', 'hillside', 'coastal', 'far bank tree'];
type Kind = { type: 'tree' | 'rock' | 'grass'; deciduous: boolean };
const kindOf = (t: Thing): Kind => ({
  type: t.name.startsWith('grass') ? 'grass' : t.name.includes('rock') || t.name.includes('boulder') ? 'rock' : 'tree',
  deciduous: DECIDUOUS.some((k) => t.name.includes(k)),
});

export type Renderer = {
  draw(cam: Cam): void;
  resize(w: number, h: number): void;
  stats(): string;
  glInfo(): Record<string, unknown>;
};

export function createRenderer(canvas: HTMLCanvasElement, world: World, report: (msg: string) => void): Renderer {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, preserveDrawingBuffer: true });
  if (!gl) throw new Error('this browser gives no WebGL2 context, which the viewer needs');
  let lost = false;
  canvas.addEventListener('webglcontextlost', (e) => {
    lost = true;
    e.preventDefault();
    report('the WebGL context was lost; reload the page to draw again');
  });
  const pGrid = { land: program(gl, VS_GRID, FS_LAND, 'land'), water: program(gl, VS_GRID, FS_WATER, 'water') };
  const pSky = program(gl, VS_SKY, FS_SKY, 'sky');
  const pObj = program(gl, VS_OBJ, FS_OBJ, 'object', ['aP0', 'aP1', 'aP2', 'aCS', 'aI0', 'aI1']);

  // grids
  const meshes: Mesh[] = world.grids.map((g, k) => {
    const finer = world.grids[k - 1];
    const skip = finer ? finer.radius - 3 * finer.step : -1;
    const wet = (i: number) => (g.texels[i * 4 + 2] === 0 || g.texels[i * 4 + 3] === 0 ? 1 : 0);
    const landIdx: number[] = [];
    const waterIdx: number[] = [];
    for (let y = 0; y < g.n - 1; y++)
      for (let x = 0; x < g.n - 1; x++) {
        const c = [y * g.n + x, y * g.n + x + 1, (y + 1) * g.n + x, (y + 1) * g.n + x + 1] as const;
        if (c.some((i) => !g.valid[i])) continue;
        const inFiner = (xx: number, yy: number) => Math.hypot(g.origin + xx * g.step, g.origin + yy * g.step) < skip;
        if (inFiner(x, y) && inFiner(x + 1, y) && inFiner(x, y + 1) && inFiner(x + 1, y + 1)) continue;
        landIdx.push(c[0], c[1], c[3], c[0], c[3], c[2]);
        if (c.some((i) => wet(i))) waterIdx.push(c[0], c[1], c[3], c[0], c[3], c[2]);
      }
    const vao = gl.createVertexArray();
    const tex = gl.createTexture();
    const ib = gl.createBuffer();
    if (!vao || !tex || !ib) throw new Error('could not create GL objects for the grids');
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, g.n, g.n, 0, gl.RGBA, gl.FLOAT, g.texels);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    // land cells first, then the water cells' own list after them in one buffer
    const all = new Uint32Array(landIdx.length + waterIdx.length);
    all.set(landIdx);
    all.set(waterIdx, landIdx.length);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, all, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return {
      vao,
      count: landIdx.length,
      tex,
      land: landIdx.length,
      water: waterIdx.length,
      grid: g,
      sink: 0.03 * g.step,
    };
  });

  // objects: grouped by mesh (kind, crown base, simple); a group's mesh is built once, its instances each frame
  const groups = new Map<string, Group>();
  const groupFor = (key: string, kind: Kind, cb: number, simple: boolean): Group => {
    const have = groups.get(key);
    if (have) return have;
    const parts =
      kind.type === 'grass' ? grassParts() : kind.type === 'rock' ? rockParts() : treeParts(cb, kind.deciduous, simple);
    const data = flatten(parts);
    const vao = gl.createVertexArray();
    const mb = gl.createBuffer();
    const inst = gl.createBuffer();
    if (!vao || !mb || !inst) throw new Error('could not create GL objects for the objects');
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, mb);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    const stride = 13 * 4;
    [
      [0, 3, 0],
      [1, 3, 12],
      [2, 3, 24],
      [3, 4, 36],
    ].forEach(([loc, count, off]) => {
      gl.enableVertexAttribArray(loc as number);
      gl.vertexAttribPointer(loc as number, count as number, gl.FLOAT, false, stride, off as number);
    });
    gl.bindBuffer(gl.ARRAY_BUFFER, inst);
    [
      [4, 0],
      [5, 12],
    ].forEach(([loc, off]) => {
      gl.enableVertexAttribArray(loc as number);
      gl.vertexAttribPointer(loc as number, 3, gl.FLOAT, false, 24, off as number);
      gl.vertexAttribDivisor(loc as number, 1);
    });
    gl.bindVertexArray(null);
    const g = { vao, inst, verts: data.length / 13 };
    groups.set(key, g);
    return g;
  };
  const things = world.things.map((t) => {
    const x = t.x;
    const y = t.y;
    const a = (((x * 13.17 + y * 31.73) % 6.283185) + 6.283185) % 6.283185;
    return { t, kind: kindOf(t), d: Math.hypot(x, y), a, cb: t.cb / t.h };
  });
  const rocks = world.things.filter((t) => t.name.startsWith('stream rock')).slice(0, 8);

  let size = { w: 960, h: 540 };
  let last = '';
  return {
    resize(w, h) {
      size = { w, h };
      canvas.width = w;
      canvas.height = h;
    },
    stats: () => last,
    glInfo: () => {
      const d = gl.getExtension('WEBGL_debug_renderer_info');
      return {
        renderer: d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
        vendor: d ? gl.getParameter(d.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR),
        version: gl.getParameter(gl.VERSION),
        maxTextureSize: gl.getParameter(gl.MAX_TEXTURE_SIZE),
        contextLost: lost || gl.isContextLost(),
      };
    },
    draw(cam) {
      gl.viewport(0, 0, size.w, size.h);
      const pan = (cam.pan * Math.PI) / 180;
      const tilt = (cam.tilt * Math.PI) / 180;
      const right = [Math.cos(pan), -Math.sin(pan), 0] as const;
      const front = [Math.sin(pan) * Math.cos(tilt), Math.cos(pan) * Math.cos(tilt), Math.sin(tilt)] as const;
      const up = [
        right[1] * front[2] - right[2] * front[1],
        right[2] * front[0] - right[0] * front[2],
        right[0] * front[1] - right[1] * front[0],
      ] as const;
      const th = Math.tan((cam.fov * Math.PI) / 360);
      const camera = (p: WebGLProgram) => {
        gl.useProgram(p);
        gl.uniform3fv(gl.getUniformLocation(p, 'uRight'), right);
        gl.uniform3fv(gl.getUniformLocation(p, 'uFront'), front);
        gl.uniform3fv(gl.getUniformLocation(p, 'uUp'), up);
        gl.uniform2f(gl.getUniformLocation(p, 'uProj'), 1 / th, ASPECT / th);
        gl.uniform2f(gl.getUniformLocation(p, 'uSize'), size.w, size.h);
      };
      gl.clearColor(0.9, 0.93, 0.97, 1);
      gl.clearDepth(1);
      gl.depthMask(true);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.BLEND);
      // sky
      gl.disable(gl.DEPTH_TEST);
      camera(pSky);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      // land, coarse to fine; then water
      for (const pass of ['land', 'water'] as const) {
        const p = pGrid[pass];
        camera(p);
        const u = (n: string) => gl.getUniformLocation(p, n);
        if (pass === 'water') {
          gl.uniform1i(u('uRockCount'), rocks.length);
          gl.uniform2fv(
            u('uRocks'),
            new Float32Array([...rocks.flatMap((r) => [r.x, r.y]), ...new Array(16).fill(0)].slice(0, 16)),
          );
        }
        for (let k = meshes.length - 1; k >= 0; k--) {
          const m = meshes[k] as Mesh;
          gl.bindVertexArray(m.vao);
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, m.tex);
          gl.uniform1i(u('uTex'), 0);
          gl.uniform1i(u('uN'), m.grid.n);
          gl.uniform1i(u('uWater'), pass === 'water' ? 1 : 0);
          gl.uniform1f(u('uStep'), m.grid.step);
          gl.uniform1f(u('uOrigin'), m.grid.origin);
          gl.uniform1f(u('uSink'), m.sink);
          if (pass === 'land') gl.uniform1f(u('uShore'), m.grid.step <= 4 ? 1 : 0);
          const n = pass === 'land' ? m.land : m.water;
          gl.drawElements(gl.TRIANGLES, n, gl.UNSIGNED_INT, (pass === 'land' ? 0 : m.land) * 4);
        }
      }
      // objects, culled to the frustum and by size on screen (the thresholds of the original, in its 960 px width)
      const focal = 480 / th;
      const fx = th;
      const fy = th / ASPECT;
      const per = new Map<string, number[]>();
      let drawn = 0;
      for (const o of things) {
        const t = o.t;
        const cx = t.x;
        const cy = t.y;
        const cz = t.z - EYE + t.h / 2 - (o.d * o.d) / (2 * EARTH);
        const bound = Math.hypot(t.h / 2, t.w / 2);
        const zf = cx * front[0] + cy * front[1] + cz * front[2];
        const xr = cx * right[0] + cy * right[1];
        const yu = cx * up[0] + cy * up[1] + cz * up[2];
        if (
          zf + bound <= 0 ||
          Math.abs(xr) > Math.max(0, zf) * fx + bound * 2 ||
          Math.abs(yu) > Math.max(0, zf) * fy + bound * 2
        )
          continue;
        const flat = o.kind.type !== 'tree';
        if ((focal * Math.max(t.h, t.w)) / Math.max(o.d, 1) < (flat ? 0.4 : 1.15)) continue;
        const simple = o.kind.type === 'tree' && (focal * t.h) / Math.max(o.d, 1) < 9;
        const key = o.kind.type === 'tree' ? `tree|${o.kind.deciduous}|${simple}|${o.cb.toFixed(5)}` : o.kind.type;
        groupFor(key, o.kind, o.cb, simple);
        let arr = per.get(key);
        if (!arr) {
          arr = [];
          per.set(key, arr);
        }
        arr.push(t.x, t.y, t.z, t.h, t.w, o.a);
        drawn++;
      }
      camera(pObj);
      for (const [key, arr] of per) {
        const g = groups.get(key) as Group;
        gl.bindVertexArray(g.vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, g.inst);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.DYNAMIC_DRAW);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, g.verts, arr.length / 6);
      }
      gl.bindVertexArray(null);
      const err = gl.getError();
      if (err !== gl.NO_ERROR) report(`WebGL error 0x${err.toString(16)} while drawing`);
      last = `${drawn} objects`;
    },
  };
}
