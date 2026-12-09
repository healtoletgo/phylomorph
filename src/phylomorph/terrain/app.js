// Terrain lab: bakes each op's height pass into a height texture and draws one displaced grid.
// Everything the config says is in metres (angles in degrees); the world is in metres: the land is a disc `size` m across (centre 0,0; radius size/2), drawn `height` m tall.
// The height texture covers the square around the disc. The bake pipeline counts in DEMO (1000 m) units: the algorithms' own domain is one DEMO wide and a land is size/DEMO of them;
// a length in metres reaches the shaders as a fraction of the land's radius (toL), so a position never moves when `size` changes.
const DEMO = 1000;
const $ = (id) => document.getElementById(id);
const canvas = $('c');
const gl = canvas.getContext('webgl2', { antialias: true });
gl.getExtension('EXT_color_buffer_float');
const linearFloat = !!gl.getExtension('OES_texture_float_linear');

const PRELUDE = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform vec3 iResolution; uniform float iTime; uniform float iTimeDelta; uniform float iFrameRate; uniform int iFrame;
uniform vec4 iMouse; uniform vec3 iChannelResolution[4];
uniform sampler2D iChannel0; uniform sampler2D iChannel1; uniform sampler2D iChannel2; uniform sampler2D iChannel3;
uniform float uSeed, uSeedH, uP1, uP2, uP3, uSize, uPix; uniform float uV[8];
uniform vec2 uOutSize;
uniform sampler2D uChain; uniform float uChainOn, uBaseScale;
// A filter's input: the normalised land. Returns (b, db/dt) with b = (2*h01-1)*scale, t = 0..1 across the land.
vec3 chainB(vec2 t) {
  t /= uSize; // the demo's own coordinates run 0..size across the land; the land texture covers it once
  float e = 1.5 / float(textureSize(uChain, 0).x);
  float c = texture(uChain, t).x;
  float dx = (texture(uChain, t + vec2(e, 0.0)).x - texture(uChain, t - vec2(e, 0.0)).x) / (2.0 * e);
  float dy = (texture(uChain, t + vec2(0.0, e)).x - texture(uChain, t - vec2(0.0, e)).x) / (2.0 * e);
  return vec3(c * 2.0 - 1.0, 2.0 * dx / uSize, 2.0 * dy / uSize) * uBaseScale;
}
out vec4 outColor;
`;
const MAIN = `
void main() { vec4 c = vec4(0.0); mainImage(c, gl_FragCoord.xy * uPix); outColor = c; }
`;

// ---- the language: land = [ step, ... ]; a step is { op, seed?, ...values, with? }. Sources start a land from nothing, filters turn the land so far into
// another, merges take a second land (`with`) and combine the two. Values are flat on the step. ----
// Each piece is our own GLSL, reading our values as uniforms (uV, in params order).
const SRC = {
  noise: { res: 1024, file: 'noise.glsl', common: null },
  cone: { res: 1024, file: 'cone.glsl', common: null },
  flat: { res: 1024, file: 'flat.glsl', common: null },
  island: { res: 1024, file: 'island.glsl', common: null },
  cells: { res: 1024, file: 'cells.glsl', common: null },
};
const P = (n, label, def, min, max, step, polar) => ({ n, label, def, min, max, step, ...(polar ? { polar } : {}) }); // polar: 'ring' (a distance range is a ring) or 'sector' (an angle range runs counter-clockwise, so [350, 10] crosses 0)
const DISTANCE = P('distance', 'distance (from the middle, in L)', 0, 0, 1, 0.01, 'ring'), ANGLE = P('angle', 'angle (degrees, 0 along +x, toward +z)', 0, 0, 360, 1, 'sector');
const SEL = (n, label, def, options) => ({ n, label, def, options });
const OPS = {
  // ---- sources ----
  noise: { group: 'source', name: 'noise', src: 'noise', seeded: true, by: 'ours', link: '',
    help: 'Height noise. Value or gradient lattice; roughness is each octave\'s height; ridge sharpens crests; damping calms steep slopes (Elevated); warp bends the domain; peaks put the detail on the high ground.',
    params: [SEL('type', 'type', 'gradient', ['value', 'gradient']), P('scale', 'scale (feature size, in L)', 0.27, 0.03, 3, 0.005), P('octaves', 'octaves', 5, 1, 10, 1), P('gain', 'roughness', 0.5, 0.05, 0.9, 0.01),
      P('ridge', 'ridge', 0, 0, 1, 0.01), P('damping', 'slope damping', 0, 0, 4, 0.1), P('warp', 'warp', 0, 0, 1, 0.01), P('peaks', 'peaks', 0, 0, 1, 0.01)] },
  cone: { group: 'source', name: 'cone', src: 'cone', by: 'ours', link: '', help: 'One cone of land, put by its distance from the middle and its angle; the radius is in metres.',
    params: [DISTANCE, ANGLE, P('radius', 'radius (in L)', 0.9, 0.1, 2, 0.01), P('height', 'height', 1, 0.1, 1, 0.01)] },
  flat: { group: 'source', name: 'flat', src: 'flat', by: 'ours', link: '', help: 'A plain level land: a start for scatter.', params: [P('level', 'level', 0, 0, 1, 0.01)] },
  island: { group: 'source', name: 'island', src: 'island', by: 'ours', link: '', help: 'A round plateau that falls to nothing toward its edge; put by distance and angle like a cone. Multiply a land by an island to let it fall into the sea.',
    params: [DISTANCE, ANGLE, P('radius', 'radius (in L)', 0.8, 0.1, 2, 0.01), P('falloff', 'falloff', 0.5, 0.05, 1, 0.01)] },
  cells: { group: 'source', name: 'cells', src: 'cells', seeded: true, by: 'ours, after Worley and Quilez', link: 'https://iquilezles.org/articles/smoothvoronoi/',
    help: 'Cellular land (Worley). Basins ringed by ridges; sharp ridgelines between cells; or flat-topped mesas with soft cliffs.',
    params: [SEL('mode', 'mode', 'F2-F1', ['F1', 'F2-F1', 'smooth', 'peak']), P('scale', 'cell size (in L)', 0.2, 0.05, 2.5, 0.005), P('jitter', 'irregularity', 1, 0, 1, 0.01), P('sharpness', 'sharpness', 0.5, 0, 1, 0.01), P('branching', 'branching', 0.5, 0, 1, 0.01)] },
  dla: { group: 'source', name: 'dla', cpu: 'dla', seeded: true, by: 'ours, after Bharadwaj Raju and Josh\'s Channel', link: 'https://bharadwaj-raju.github.io/posts/angled-random-walk-mountains',
    help: 'Branching ridges grown by random walkers that stick to a tree (diffusion-limited aggregation), then blurred at several sizes: broad massifs plus sharper crests.',
    params: [P('branches', 'branches (density)', 0.4, 0.05, 1, 0.01), P('reach', 'reach (how straight)', 0.5, 0, 1, 0.01), P('sharpness', 'sharpness', 0.5, 0, 1, 0.01), P('branching', 'branching', 0.5, 0, 1, 0.01)] },
  // ---- filters ----
  gullies: { group: 'filter', name: 'gullies', own: 'gullies', seeded: true, by: 'ours', link: '', help: 'Gullies cut down the slopes: slope-aligned stripes, finer octaves following the coarser (branching), only on faces steeper than slope.',
    params: [P('scale', 'scale (widest gullies, in L)', 0.3, 0.06, 1, 0.005), P('octaves', 'octaves', 4, 1, 8, 1), P('gain', 'roughness', 0.5, 0.2, 0.8, 0.01), P('depth', 'depth', 0.05, 0, 0.3, 0.002), P('slope', 'slope (degrees)', 0, 0, 60, 1), P('sharpness', 'sharpness', 0.5, 0, 1, 0.01), P('branching', 'branching', 0.5, 0, 1, 0.01)] },
  curve: { group: 'filter', name: 'curve', own: 'curve', by: 'ours', link: '', help: 'Bend the heights: power lifts or sinks the middle, contrast stretches around it.',
    params: [P('power', 'power', 1, 0.3, 3, 0.05), P('contrast', 'contrast', 1, 0, 2.5, 0.05)] },
  terraces: { group: 'filter', name: 'terraces', own: 'terraces', by: 'ours', link: '', help: 'Cut the land into level steps; softness rounds the risers.',
    params: [P('steps', 'steps', 6, 2, 16, 1), P('softness', 'softness', 0.3, 0, 1, 0.01)] },
  thermal: { group: 'filter', name: 'thermal', by: 'ours', link: '', help: 'Thermal erosion: slopes steeper than the talus slope slump downhill, over a number of passes.',
    params: [P('slope', 'slope (talus, degrees)', 25, 5, 60, 1), P('iterations', 'iterations', 80, 1, 400, 1)] },
  droplets: { group: 'filter', name: 'droplets', cpu: 'droplets', seeded: true, by: 'ours, after Hans Beyer and Sebastian Lague', link: 'https://github.com/SebLague/Hydraulic-Erosion',
    help: 'Particle hydraulic erosion: drops roll downhill, pick up sediment, and set it down where they slow. Cuts channels and fans.',
    params: [P('drops', 'drops', 300000, 20000, 1000000, 10000), P('strength', 'strength (erosion)', 0.3, 0.05, 1, 0.01), P('deposit', 'deposit', 0.3, 0.02, 0.6, 0.01), P('inertia', 'inertia', 0.05, 0, 0.5, 0.01)] },
  blur: { group: 'filter', name: 'blur', by: 'ours', link: '', help: 'Smooth the land; radius is in metres.', params: [P('radius', 'radius (in L)', 0.02, 0.002, 0.4, 0.001)] },
  sharpen: { group: 'filter', name: 'sharpen', by: 'ours', link: '', help: 'Unsharp mask: add back what a blur of this radius takes away.',
    params: [P('radius', 'radius (in L)', 0.013, 0.002, 0.4, 0.001), P('amount', 'amount', 1, 0, 4, 0.05)] },
  round: { group: 'filter', name: 'round', by: 'ours (morphological opening)', link: '', help: 'Round over peaks and crests narrower than a rolling ball; everything else stays exactly as it is.',
    params: [P('radius', 'radius (in L)', 0.02, 0.004, 0.1, 0.001), P('amount', 'amount', 1, 0, 1, 0.01)] },
  // ---- merges (each takes `with`: another land) ----
  blend: { group: 'merge', name: 'blend', mode: 0, by: 'ours', link: '', help: 'Mix the two lands by weight.', params: [P('weight', 'weight', 0.5, 0, 1, 0.01)] },
  detail: { group: 'merge', name: 'detail', mode: 1, by: 'ours', link: '', help: "Keep this land's big shapes, add the fine detail of the other land.",
    params: [P('cutoff', 'cutoff (size, in L)', 0.033, 0.005, 0.4, 0.005), P('strength', 'strength', 1, 0, 3, 0.05)] },
  regions: { group: 'merge', name: 'regions', mode: 2, seeded: true, by: 'ours', link: '', help: 'Use one land in some areas and the other elsewhere, with a soft border.',
    params: [P('cell', 'region size (in L)', 0.8, 0.1, 5, 0.05), P('balance', 'balance', 0.5, 0, 1, 0.01), P('softness', 'edge softness', 0.05, 0.005, 0.3, 0.005)] },
  union: { group: 'merge', multi: true, name: 'union', mode: 3, by: 'ours', link: '', help: 'Join this land with several others: the highest wins (max), the lowest wins (min), or add or average them. Softness rounds the seam of max and min.',
    params: [SEL('how', 'how', 'max', ['max', 'min', 'sum', 'mean']), P('softness', 'softness', 0.1, 0, 0.5, 0.01)] },
  scatter: { group: 'merge', name: 'scatter', seeded: true, by: 'ours', link: '', defaultWith: [{ op: 'cone', seed: 0, distance: [0, 600], angle: [0, 360], radius: [300, 675], height: [0.4, 1] }],
    help: "Place copies of the other land, spread out by spacing (in m) inside the other land's own distance and angle ranges (the whole land if it has none; the same places at any size, a bigger land only adds more); a range of spacing gives each centre its own. Evenness 0 is plain random and gappy, 1 fills as evenly as spacing allows. Any other value of the other land may be a range, so each copy differs.",
    params: [P('spacing', 'spacing (in L)', 0.15, 0.02, 3, 0.005), P('evenness', 'evenness', 0.6, 0, 1, 0.01),
      SEL('how', 'how', 'max', ['max', 'sum']), P('softness', 'softness', 0.02, 0, 0.2, 0.005)] },
  multiply: { group: 'merge', name: 'multiply', mode: 4, by: 'ours', link: '', help: "Scale this land by the other: the other's low places pull it down.", params: [P('strength', 'strength', 1, 0, 1, 0.01)] },
  mask: { group: 'merge', name: 'mask', mode: 5, by: 'ours', link: '', help: "The other land decides where this land's relief shows; elsewhere it is smoothed flat.", params: [P('strength', 'strength', 1, 0, 1, 0.01)] },
  carve: { group: 'merge', name: 'carve', mode: 7, by: 'ours, after Génevaux et al.', link: '', help: "Cut the other land's shape down into this one (canyons, riverbeds); it only ever lowers the ground.", params: [P('depth', 'depth', 0.3, 0, 1, 0.01)] },
  replace: { group: 'merge', name: 'replace', mode: 8, by: 'ours', link: '', help: "Use the other land where this land is steep, or high (threshold 0..1: slope up to 60 degrees, or height), with a soft edge.",
    params: [SEL('by', 'by', 'slope', ['slope', 'height']), P('threshold', 'threshold', 0.45, 0, 1, 0.01), P('softness', 'softness', 0.2, 0.01, 1, 0.01)] },
  warp: { group: 'merge', name: 'warp', mode: 6, by: 'ours', link: '', help: "The other land's slopes bend this land's ground, like a flow; strength is the shift in metres for a slope of 1.", params: [P('strength', 'strength (in L)', 0.08, 0, 0.3, 0.005)] },
};
Object.entries(OPS).forEach(([k, d]) => { d.op = k; d.kind = k; });
// lengths: the ops above were written in L (the land's radius); here each becomes metres, with the default at L = 750 m (size 1500), the least at L = 500 and the most at L = 2500
const nice = (x) => { const e = 10 ** Math.floor(Math.log10(x)), m = x / e; return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * e; };
const LENGTHS = { noise: ['scale'], cells: ['scale'], gullies: ['scale'], cone: ['distance', 'radius'], island: ['distance', 'radius'], blur: ['radius'], sharpen: ['radius'], round: ['radius'], detail: ['cutoff'], regions: ['cell'], warp: ['strength'], scatter: ['spacing'] };
for (const [k, names] of Object.entries(LENGTHS)) for (const q of OPS[k].params) if (names.includes(q.n) && !q.m) {
  q.def = +(q.def * 750).toPrecision(4); q.min = Math.floor(q.min * 500 * 100) / 100; q.max = Math.round(q.max * 2500); q.step = Math.max(1, nice(q.step * 750)); q.label = q.label.replace(/\(in L\)/, '(m)').replace(/, in L\)/, ', m)');
  q.m = true; q.min = Math.min(q.min, q.def); q.max = Math.max(q.max, q.def);
}
const DEPTHS = { gullies: 'depth', carve: 'depth' }; // heights in metres (as drawn), kept in the land's own 0..1 range as depth / (0.18 * height)
for (const [k, n] of Object.entries(DEPTHS)) for (const q of OPS[k].params) if (q.n === n) { q.def = Math.round(q.def * 0.18 * 2200); q.min = 0; q.max = Math.round(q.max * 0.18 * 3000 * 1.2); q.step = 1; q.label = 'depth (m)'; q.depth = true; }
const GROUP_NAMES = { source: 'Sources', filter: 'Filters', merge: 'Merges' };

const text = (u) => Promise.resolve(window.SRC[u]);
function compile(type, src, label) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(s) || '';
    const m = /ERROR: \d+:(\d+)/.exec(log);
    console.error(label, log, m ? src.split('\n').slice(+m[1] - 3, +m[1] + 1).join('\n') : '');
    throw new Error(label + ': ' + log.slice(0, 300));
  }
  return s;
}
function program(vs, fs, label) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl.VERTEX_SHADER, vs, label + ' vs'));
  gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs, label + ' fs'));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(label + ' link: ' + gl.getProgramInfoLog(p));
  return p;
}
function tex(w, h, data, internal = gl.RGBA32F, fmt = gl.RGBA, type = gl.FLOAT) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, fmt, type, data);
  const f = linearFloat || type !== gl.FLOAT ? gl.LINEAR : gl.NEAREST;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return t;
}
const FULL_VS = `#version 300 es
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;
const dummy = { blank: tex(4, 4, new Float32Array(64)), keys: tex(256, 3, new Uint8Array(256 * 3 * 4), gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE) };
const emptyVao = gl.createVertexArray();

const MAXTEX = 4096;
const bakeRes = (res, size, cap = Infinity) => Math.min(MAXTEX, cap, Math.round(res * size)); // detail per mountain kept while the GPU allows
const EYE = 1.7; // a standing person's eyes above the ground, in metres
const gridOf = (size) => Math.min(2048, Math.max(1024, Math.round((512 * size) / 256) * 256)); // size in DEMO units

// bake: runs the piece's shader at iTime 0, frame 0 over a domain `size` times the demo's own, at the same feature scale.
// Returns { tex (raw heights, R32F), res, H }. Filters read `chainTex`, the normalised incoming land.
const progs = new Map();
async function bake(d, v, chainTex = null) {
  const S = SRC[d.src], R = bakeRes(S.res, v.size, v.cap), pix = (S.res * v.size) / R;
  let prog = progs.get(d.kind);
  if (!prog) {
    const common = S.common ? await text(S.common) : '';
    prog = program(FULL_VS, PRELUDE + common + '\n' + await text(S.file) + MAIN, d.kind);
    progs.set(d.kind, prog);
  }
  const t = tex(R, R, null, gl.R32F, gl.RED, gl.FLOAT);
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
  gl.viewport(0, 0, R, R);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.useProgram(prog);
  const U = (n) => gl.getUniformLocation(prog, n);
  gl.uniform3f(U('iResolution'), S.res, S.res, 1);
  gl.uniform1f(U('uSize'), v.size);
  gl.uniform1f(U('uPix'), pix);
  gl.uniform1f(U('iTime'), S.time ?? 0);
  gl.uniform1f(U('iTimeDelta'), 1 / 60);
  gl.uniform1f(U('iFrameRate'), 60);
  gl.uniform1i(U('iFrame'), 0);
  gl.uniform1f(U('uSeed'), v.seed);
  gl.uniform1f(U('uSeedH'), (v.seed * 0.6180339887) % 1);
  gl.uniform1f(U('uP1'), v.p[0] ?? 0);
  gl.uniform1f(U('uP2'), v.p[1] ?? 0);
  gl.uniform1f(U('uP3'), v.p[2] ?? 0);
  gl.uniform1fv(U('uV'), Float32Array.from({ length: 8 }, (_, i) => v.p[i] ?? 0));
  gl.uniform4f(U('iMouse'), 0, 0, 0, 0);
  gl.uniform1f(U('uChainOn'), chainTex ? 1 : 0);
  gl.uniform1f(U('uBaseScale'), v.scale ?? 1);
  gl.activeTexture(gl.TEXTURE4);
  gl.bindTexture(gl.TEXTURE_2D, chainTex ?? dummy.blank);
  gl.uniform1i(U('uChain'), 4);
  gl.uniform3fv(U('iChannelResolution'), new Float32Array(12).fill(S.res));
  for (let c = 0; c < 4; c++) {
    const want = S.in?.[c];
    gl.activeTexture(gl.TEXTURE0 + c);
    gl.bindTexture(gl.TEXTURE_2D, want ? dummy[want] : dummy.blank);
    gl.uniform1i(U('iChannel' + c), c);
  }
  gl.bindVertexArray(emptyVao);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  return { tex: t, res: R, fb };
}
function readBack(r, res) {
  const px = new Float32Array(res * res);
  gl.bindFramebuffer(gl.FRAMEBUFFER, r.fb);
  gl.readPixels(0, 0, res, res, gl.RED, gl.FLOAT, px);
  gl.deleteFramebuffer(r.fb);
  return px;
}

// ---- terrain mesh: one grid over the square around the disc, displaced by the height texture; vertices outside the disc snap to the rim ----
const WS = 2048; // segments round the rim wall
const TERRAIN_VS = `#version 300 es
precision highp float;
uniform sampler2D uH; uniform vec4 uPost; uniform mat4 uView, uProj; uniform int uG; uniform float uBase, uSize, uHs;
out vec3 vPos; out vec2 vUV; out vec3 vWall;
float H(vec2 uv) {
  float r = texture(uH, uv).x;
  if (uPost.x > 0.5) { float v = clamp((r - uPost.y) / (uPost.z - uPost.y), 0.0, 1.12); return (pow(v, 1.4) - 0.35) * 0.4; }
  return r;
}
void main() {
  int n = (uG + 1) * (uG + 1);
  vWall = vec3(0.0);
  vec2 uv;
  float y;
  if (gl_VertexID < n) {
    int i = gl_VertexID % (uG + 1), j = gl_VertexID / (uG + 1);
    uv = vec2(float(i), float(j)) / float(uG);
    vec2 q = uv - 0.5; float l = length(q);
    if (l > 0.5) uv = 0.5 + q * (0.5 / l);
    y = H(uv) * uHs;
  } else {
    // the wall: each rim point twice, at the land's height and down at the base
    int w = gl_VertexID - n, k = w / 2;
    float a = 6.283185307 * float(k) / ${WS}.0;
    uv = 0.5 + 0.5 * vec2(cos(a), sin(a));
    vWall = vec3(cos(a), 0.0, sin(a));
    y = (w % 2 == 1) ? uBase : H(uv) * uHs;
  }
  vPos = vec3((uv.x - 0.5) * uSize, y, (uv.y - 0.5) * uSize);
  vUV = uv;
  gl_Position = uProj * uView * vec4(vPos, 1.0);
}`;
// the weather on the land: fog (extinction per land unit, from the eased haze, rain and snow), and the lightning, on the library's own clock and hash so a flash lands with the sky's
const WX_GLSL = `uniform float uFogK, uT, uThunder;
float hash11w(float n) { return fract(sin(n) * 43758.5453123); }
float flashOf() { float c = floor(uT * 0.55), ph = fract(uT * 0.55), p1 = hash11w(c); return p1 > mix(1.05, 0.55, uThunder) ? exp(-ph * 9.0) * (0.65 + 0.35 * sin(ph * 70.0 + p1 * 30.0)) : 0.0; }`;
const TERRAIN_FS = `#version 300 es
precision highp float;
${WX_GLSL}
in vec3 vPos; in vec2 vUV; in vec3 vWall; uniform sampler2D uH, uShade; uniform vec4 uPost; uniform float uRes, uHaze, uSize, uHs; uniform vec2 uHazeR; uniform vec3 uEye, uSun, uSunCol, uSkyCol, uGndCol, uHorCol; out vec4 o;
float H(vec2 uv) {
  float r = texture(uH, uv).x;
  if (uPost.x > 0.5) { float v = clamp((r - uPost.y) / (uPost.z - uPost.y), 0.0, 1.12); return (pow(v, 1.4) - 0.35) * 0.4; }
  return r;
}
void main() {
  float e = 1.0 / uRes;
  float dhdx = (H(vUV + vec2(e, 0.0)) - H(vUV - vec2(e, 0.0))) * uHs / (2.0 * e * uSize);
  float dhdz = (H(vUV + vec2(0.0, e)) - H(vUV - vec2(0.0, e))) * uHs / (2.0 * e * uSize);
  vec3 n = normalize(vec3(-dhdx, 1.0, -dhdz));
  vec3 alb = vec3(0.14);
  // the wall: darker, with faint layers like strata
  if (dot(vWall, vWall) > 0.5) { n = vWall; alb = vec3(0.09 + 0.02 * sin((H(vUV) * uHs - vPos.y) * 220.0)); } // strata run parallel to the surface above: depth below it
  // light that shows detail: a low raking sun, cast shadows marched through the height map, and a cavity term
  // (darker in hollows and gullies, lighter on ridges) from the height around this point
  // the cast shadow and the cavity term are baked once per land (see SHADE_FS) and read here
  vec2 sh = dot(vWall, vWall) < 0.5 ? texture(uShade, vUV).xy : vec2(1.0, 0.0);
  float sun = max(dot(n, uSun), 0.0) * sh.x, cav = sh.y;
  float sky = 0.5 + 0.5 * n.y, skyAO = 0.75 + 0.35 * cav; // the dome above and the ground below (the library's own light measure)
  // shadowed sides: more sky light, plus a soft fill from opposite the sun so their shape still reads
  vec3 fillDir = normalize(vec3(-uSun.x, 0.4, -uSun.z));
  float fill = max(dot(n, fillDir), 0.0);
  vec3 col = alb * (uSunCol * 2.4 * sun + mix(uGndCol, uSkyCol, sky) * 0.9 * skyAO + uHorCol * 0.45 * fill) * (0.85 + 0.25 * cav);
  float d = length(vPos - uEye);
  vec3 hor = uHorCol; // the sky's horizon colour (linear)
  // haze: none on the nearest land, the slider's full amount on the farthest (distances from the eye)
  col = mix(col, hor, uHaze * clamp((d - uHazeR.x) / max(uHazeR.y - uHazeR.x, 1e-4), 0.0, 1.0));
  float fl = flashOf(); vec3 fc = vec3(0.85, 0.9, 1.1) * fl;
  col += alb * fc * 4.0 * (0.4 + 0.6 * n.y); // a flash lights the land
  col = mix(col, hor + fc * 0.35, 1.0 - exp(-uFogK * d)); // the weather's fog toward the sky's own colour
  o = vec4(pow(col, vec3(1.0 / 2.2)), 1.0);
}`;
const tprog = program(TERRAIN_VS, TERRAIN_FS, 'terrain');
// the baked light: per height-map texel, the sun's cast shadow (marched through the height map) and the cavity term; redone only when the land, height or sun change
const SHADE_FS = `#version 300 es
precision highp float;
uniform sampler2D uH; uniform vec4 uPost; uniform float uRes, uSize, uHs, uOut; uniform vec3 uSun; out vec4 o;
float H(vec2 uv) {
  float r = texture(uH, uv).x;
  if (uPost.x > 0.5) { float v = clamp((r - uPost.y) / (uPost.z - uPost.y), 0.0, 1.12); return (pow(v, 1.4) - 0.35) * 0.4; }
  return r;
}
void main() {
  vec2 vUV = gl_FragCoord.xy / uOut;
  float py = H(vUV) * uHs;
  vec2 d2 = normalize(uSun.xz);
  float slope = uSun.y / length(uSun.xz), vis = 1.0, t = 2.0 / uRes;
  for (int k = 0; k < 40; k++) {
    vec2 p = vUV + d2 * t;
    if (length(p - 0.5) > 0.5) break;
    float above = py + slope * t * uSize + 2.0 - H(p) * uHs;
    vis = min(vis, clamp(above / (t * uSize * 0.25) + 0.5, 0.0, 1.0));
    if (vis <= 0.0) break;
    t *= 1.12;
  }
  float r = 6.0 / uRes, sum = 0.0;
  for (int k = 0; k < 8; k++) { float a = float(k) * 0.785398; sum += H(vUV + r * vec2(cos(a), sin(a))); }
  o = vec4(vis, clamp((py - sum / 8.0 * uHs) / (r * uSize * 0.6), -1.0, 1.0), 0.0, 1.0);
}`;
const sprog = program(FULL_VS, SHADE_FS, 'shade');
function ensureShade(b) {
  const key = cur.hs + '|' + cur.post.join(',') + '|' + SUNB.map((x) => x.toFixed(3)).join(',');
  if (b.shade?.key === key) return;
  const R = Math.min(b.res, 2048);
  if (!b.shade) b.shade = { tex: tex(R, R, null, gl.RG16F, gl.RG, gl.HALF_FLOAT), R, key: null };
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, b.shade.tex, 0);
  gl.viewport(0, 0, R, R);
  gl.disable(gl.DEPTH_TEST);
  gl.useProgram(sprog);
  const U = (n) => gl.getUniformLocation(sprog, n);
  gl.uniform4fv(U('uPost'), cur.post); gl.uniform1f(U('uRes'), b.res); gl.uniform1f(U('uSize'), cur.size); gl.uniform1f(U('uHs'), cur.hs); gl.uniform1f(U('uOut'), R); gl.uniform3f(U('uSun'), ...SUNB);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, b.tex); gl.uniform1i(U('uH'), 0);
  gl.bindVertexArray(emptyVao);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.deleteFramebuffer(fb);
  b.shade.key = key;
}
// the index buffer for a grid of G cells: cells touching the disc, then the wall; rebuilt only when G changes
let tvao = null, gridG = 0, gridCount = 0, gridTerrain = 0;
const grids = new Map(); // the index buffers built so far, by grid size (the coarse one serves while the view moves)
function ensureGrid(G) {
  if (G === gridG) return;
  gridG = G;
  const have = grids.get(G);
  if (have) { ({ vao: tvao, count: gridCount, terrain: gridTerrain } = have); return; }
  const NV = (G + 1) * (G + 1);
  const idx = new Uint32Array(G * G * 6 + WS * 6);
  let k = 0;
  const inside = (i, j) => Math.hypot(i / G - 0.5, j / G - 0.5) < 0.5;
  for (let j = 0; j < G; j++)
    for (let i = 0; i < G; i++) {
      if (!(inside(i, j) || inside(i + 1, j) || inside(i, j + 1) || inside(i + 1, j + 1))) continue;
      const a = j * (G + 1) + i, b = a + 1, c = a + G + 1, d = c + 1;
      idx[k++] = a; idx[k++] = c; idx[k++] = b; idx[k++] = b; idx[k++] = c; idx[k++] = d;
    }
  const terrain = k;
  for (let t = 0; t < WS; t++) {
    const a = NV + 2 * t, b = a + 1, c = a + 2, d = a + 3;
    idx[k++] = a; idx[k++] = b; idx[k++] = c; idx[k++] = c; idx[k++] = b; idx[k++] = d;
  }
  const vao = gl.createVertexArray(), ib = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx.subarray(0, k), gl.STATIC_DRAW);
  grids.set(G, { vao, ib, count: k, terrain });
  for (const [g, v] of grids) if (grids.size > 3 && g !== G) { gl.deleteVertexArray(v.vao); gl.deleteBuffer(v.ib); grids.delete(g); }
  ({ vao: tvao, count: gridCount, terrain: gridTerrain } = grids.get(G));
}

// ---- water: a dark blue cylinder, its top at the demo's water level, its wall down to the base ----
const WSEG = 192;
const WATER_VS = `#version 300 es
precision highp float;
uniform mat4 uView, uProj; uniform float uW, uBase, uSize; out vec3 vPos; out vec3 vN;
void main() {
  // vertices 0..3*WSEG-1: the top as a fan; then the wall as quads
  int id = gl_VertexID;
  vec2 xz = vec2(0.0); float y = uW; vec3 nn = vec3(0.0, 1.0, 0.0);
  if (id < 3 * ${WSEG}) {
    int t = id / 3, c = id % 3;
    if (c > 0) { float a = 6.283185307 * float(t + c - 1) / ${WSEG}.0; xz = 0.5 * uSize * vec2(cos(a), sin(a)); }
  } else {
    int w = id - 3 * ${WSEG}, t = w / 6, c = w % 6;
    int corner[6] = int[6](0, 1, 2, 2, 1, 3);
    int cc = corner[c];
    float a = 6.283185307 * float(t + (cc >> 1)) / ${WSEG}.0;
    xz = 0.5 * uSize * vec2(cos(a), sin(a));
    y = (cc & 1) == 1 ? uBase : uW;
    nn = vec3(cos(a), 0.0, sin(a));
  }
  vPos = vec3(xz.x, y, xz.y);
  vN = nn;
  gl_Position = uProj * uView * vec4(vPos, 1.0);
}`;
// The water's top is shaded as the library's sea is (ported from takustaqu/atmosphere, MIT, src/shaders/sky.ts "Sea": see LICENSES.md): a mirror of the live
// sky cubemap, Fresnel against the water's own dark green-blue, the key light's path scattered by the slopes of swell and wind chop, whitecaps in high wind.
// Changed: waves stand at world positions (metres / 1.6, the library's eye-height unit) so they do not follow the eye; the clouds are mirrored too (the
// cubemap holds them); the mirror's own sun/moon term is the key light from LIGHT; no cloud shadows, fog bend or polarizer; the wind's heading is the lab's axes.
const WATER_FS = `#version 300 es
precision highp float;
${WX_GLSL}
in vec3 vPos; in vec3 vN; uniform vec3 uEye, uSun, uSunCol, uSkyCol, uHorCol, uKey; uniform float uHaze, uWind, uRain, uDay, uSunVis, uPxAng, uHaveSky, uWalk; uniform vec2 uHazeR; uniform samplerCube uSkyC; out vec4 o;
vec2 waveSlope(vec2 p, vec2 k, float a, float w, float t) { return a * k * cos(dot(k, p) - w * t); }
vec3 waveSlopeHeight(vec2 p, vec2 k, float a, float w, float t) { float ph = dot(k, p) - w * t; return vec3(a * k * cos(ph), a * sin(ph)); }
float hash21w(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash21w(i), hash21w(i + vec2(1, 0)), f.x), mix(hash21w(i + vec2(0, 1)), hash21w(i + vec2(1, 1)), f.x), f.y); }
void main() {
  vec3 v = normalize(uEye - vPos);
  vec3 col;
  if (vN.y <= 0.5) { // the wall (orbit): as before
    float sun = max(dot(vN, uSun), 0.0);
    col = vec3(0.004, 0.015, 0.06) * (0.6 + 0.8 * sun * dot(uSunCol, vec3(0.33))) + uSkyCol * 0.025 * (1.0 - v.y) * vN.y;
  } else {
    vec3 rd = -v;
    const float EYEH = 1.6; // the library's unit: the eye's height in metres
    vec2 wp = vPos.xz / EYEH;
    float dist = length(uEye - vPos) / EYEH; // along the view (fades the waves before they fall under a pixel)
    float t = uT;
    vec2 wdir = normalize(vec2(1.0, -0.15)); // the wind's heading (the lab's +z is the library's -z)
    vec2 wperp = vec2(-wdir.y, wdir.x);
    vec2 slope = vec2(0.0);
    float sw = 0.4 * (1.0 - smoothstep(200.0, 600.0, dist)); // swell: fixed at the library's default
    slope += waveSlope(wp, wdir * 0.157, 0.60 * sw, 0.9802, t);
    slope += waveSlope(wp, (wdir * 0.94 + wperp * 0.34) * 0.233, 0.30 * sw, 1.1996, t);
    slope += waveSlope(wp, (wdir * 0.88 - wperp * 0.48) * 0.105, 0.50 * sw, 0.8008, t);
    float chb = max(0.35 + 0.65 * uWind, 0.35 + 0.9 * uRain); // chop follows the wind; rain roughens it
    float ch = chb * (1.0 - smoothstep(20.0, 60.0, dist));
    float crest = 0.0;
    if (ch > 0.001) {
      vec3 c = waveSlopeHeight(wp, (wdir * 0.62 + wperp * 0.78) * 2.09, 0.030 * ch, 3.580, t)
             + waveSlopeHeight(wp, (wdir * 0.71 - wperp * 0.71) * 3.14, 0.018 * ch, 4.390, t)
             + waveSlopeHeight(wp, (wdir * 0.97 + wperp * 0.26) * 1.40, 0.045 * ch, 2.930, t);
      slope += c.xy;
      float front = max(-dot(c.xy, wdir) / (0.140 * ch), 0.0);
      crest = (c.z / (0.093 * ch) + 0.5 * front) / 1.5 * (ch / chb);
    }
    vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y));
    vec3 r = reflect(rd, n);
    r.y = max(r.y, 0.01);
    vec3 mir = uHaveSky > 0.5 ? pow(texture(uSkyC, vec3(r.x, r.y, -r.z)).rgb, vec3(2.2)) : uHorCol;
    // the key light's image (sun or moon), scattered into a path by the slopes; wider than the disc, as the library draws it on the sea
    if (uSunVis > 0.0) {
      float ang = acos(clamp(dot(r, uKey), -1.0, 1.0));
      float core = clamp(exp(-ang * ang * 9000.0) * 2.2, 0.0, 1.0);
      mir += uSunCol * (core * 1.2 + exp(-ang * 4.0) * 0.05) * uSunVis;
    }
    float cosT = clamp(dot(v, n), 0.0, 1.0);
    float f1 = 1.0 - cosT, f2 = f1 * f1;
    float fres = 0.02 + 0.98 * f2 * f2 * f1;
    vec3 deep = mix(vec3(0.010, 0.016, 0.022), vec3(0.030, 0.105, 0.145), uDay);
    deep = mix(deep, mix(vec3(0.012, 0.014, 0.017), vec3(0.085, 0.095, 0.105), uDay), clamp(uRain * 1.2, 0.0, 0.8)); // murkier in rain
    vec3 lin = mix(deep, mir, fres);
    // whitecaps: the measured share of the sea (Monahan's), on the crests of the chop, torn into streaks in a gale
    float cov = min(3.84e-6 * pow(33.0 * pow(max(uWind, 0.0), 1.25), 3.41), 0.45);
    if (cov > 0.0005) {
      const float FLECK = 5.0;
      vec2 fp = wp - wdir * (t * 0.6);
      float stretch = mix(1.6, 8.0, smoothstep(0.6, 0.95, uWind));
      vec2 fq = vec2(dot(fp, wdir) / stretch, dot(fp, wperp)) * FLECK + 3.7;
      float fn = vnoise(fq) * 0.62 + vnoise(fq * 2.9 + 11.3) * 0.38;
      float body = 0.5 * crest + (fn - 0.5);
      float th = 0.625 - 0.88 * pow(cov, 0.3);
      float cap = smoothstep(th, th + 0.25, body) * (0.7 + 0.3 * smoothstep(th, th + 0.4, body));
      float spread = smoothstep(0.02, 0.3, cov);
      float strand = 1.0 - smoothstep(0.0, 0.02 + 0.06 * cov, abs(fn - 0.5));
      float fleck = max(cap, strand * smoothstep(th - 0.1 - 0.4 * spread, th - 0.05, body) * (0.25 + 0.35 * spread));
      float fpx = dist * uPxAng / max(-rd.y, 0.02) * EYEH * FLECK; // a fleck against a pixel's footprint on the water
      float foam = mix(fleck, clamp(cov * (1.0 + 1.5 * crest), 0.0, 1.0), smoothstep(0.35, 1.4, fpx));
      vec3 foamCol = mix(vec3(0.10, 0.11, 0.13), vec3(0.90, 0.92, 0.94), uDay);
      foamCol = mix(foamCol, vec3(0.42, 0.45, 0.49) * (0.25 + 0.75 * uDay), 0.5 * uRain);
      lin = mix(lin, foamCol, foam);
    }
    col = lin;
  }
  float d = length(vPos - uEye);
  col = mix(col, uHorCol, uHaze * clamp((d - uHazeR.x) / max(uHazeR.y - uHazeR.x, 1e-4), 0.0, 1.0));
  float fl = flashOf(); vec3 fc = vec3(0.85, 0.9, 1.1) * fl;
  col += uSkyCol * fc * 0.3;
  col = mix(col, uHorCol + fc * 0.35, 1.0 - exp(-uFogK * d));
  o = vec4(pow(col, vec3(1.0 / 2.2)), 1.0);
}`;
const wprog = program(WATER_VS, WATER_FS, 'water');
const wvao = gl.createVertexArray();

// the middle of each body of water: cells below the level inside the disc, joined 4-ways into bodies; a body's middle is the water cell
// farthest from any shore (so a crescent's middle stays on water). Bodies under 0.2% of the land are left out.
function waterSpots(H, R, toWorld, level, size, hs) {
  const S = 512, k = R / S;
  const wet = new Uint8Array(S * S);
  for (let j = 0; j < S; j++)
    for (let i = 0; i < S; i++) {
      const x = (i + 0.5) / S - 0.5, z = (j + 0.5) / S - 0.5;
      wet[j * S + i] = x * x + z * z < 0.25 && toWorld(H[Math.floor(j * k) * R + Math.floor(i * k)]) < level ? 1 : 0;
    }
  // distance to shore inside the water (chamfer, forward and back)
  const D = new Float32Array(S * S);
  for (let c = 0; c < S * S; c++) D[c] = wet[c] ? 1e9 : 0;
  const pass = (fw) => {
    for (let q = 0; q < S * S; q++) {
      const c = fw ? q : S * S - 1 - q, i = c % S, j = (c - i) / S;
      if (!wet[c]) continue;
      if (i === 0 || j === 0 || i === S - 1 || j === S - 1) { D[c] = Math.min(D[c], 1); }
      for (const [di, dj, w] of fw ? [[-1, 0, 1], [0, -1, 1], [-1, -1, 1.414], [1, -1, 1.414]] : [[1, 0, 1], [0, 1, 1], [1, 1, 1.414], [-1, 1, 1.414]]) {
        const x = i + di, y = j + dj;
        if (x >= 0 && y >= 0 && x < S && y < S) D[c] = Math.min(D[c], D[y * S + x] + w);
      }
    }
  };
  pass(true); pass(false);
  const seen = new Uint8Array(S * S), spots = [];
  for (let c0 = 0; c0 < S * S; c0++) {
    if (!wet[c0] || seen[c0]) continue;
    let n = 0, best = c0;
    const stack = [c0];
    seen[c0] = 1;
    while (stack.length) {
      const c = stack.pop(), i = c % S, j = (c - i) / S;
      n++;
      if (D[c] > D[best]) best = c;
      for (const [x, y] of [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]])
        if (x >= 0 && y >= 0 && x < S && y < S && wet[y * S + x] && !seen[y * S + x]) { seen[y * S + x] = 1; stack.push(y * S + x); }
    }
    if (n < 0.002 * S * S) continue;
    const bi = best % S, bj = (best - bi) / S;
    const x = ((bi + 0.5) / S - 0.5) * size, z = ((bj + 0.5) / S - 0.5) * size;
    spots.push({ eye: [x, level * hs + EYE, z], area: n, r: Math.hypot(x, z) });
  }
  spots.sort((a, b) => a.r - b.r);
  return spots.slice(0, 8).map((p, k) => ({ label: `lake ${k + 1}` + (k === 0 ? ' (nearest)' : ''), eye: p.eye, water: true }));
}
// the top of the peak nearest the centre: a cell higher than every cell within ~5% of the land, in the upper half of the heights above the water
function peakSpot(H, R, toWorld, level, size, hs) {
  const S = 256, k = R / S, h = new Float32Array(S * S), w = Math.max(2, Math.round(S * 0.05));
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) h[j * S + i] = toWorld(H[Math.floor(j * k) * R + Math.floor(i * k)]);
  let hmax = level;
  for (const v of h) hmax = Math.max(hmax, v);
  const floor = level + 0.5 * (hmax - level); // a real peak: in the upper half of the land above the water
  let best = null;
  for (let j = w; j < S - w; j++)
    for (let i = w; i < S - w; i++) {
      const x = (i + 0.5) / S - 0.5, z = (j + 0.5) / S - 0.5, v = h[j * S + i];
      if (x * x + z * z > 0.23 || v <= floor) continue;
      const r = Math.hypot(x, z);
      if (best && r >= best.r) continue;
      let top = true;
      for (let dj = -w; dj <= w && top; dj++) for (let di = -w; di <= w && top; di++) if (h[(j + dj) * S + i + di] > v) top = false;
      if (top) best = { r, eye: [x * size, v * hs + EYE, z * size] };
    }
  return best ? [{ label: 'peak (nearest)', eye: best.eye }] : [];
}
let spot = 0;
// the water level (a fraction of this demo's height range, from its slider) and the places to stand that follow from it:
// the centre, then the middle of each body of water, nearest the centre first
function applyWater(keep = spot, animate = true) {
  const { b, post, lo, hi } = cur, f = config.sea, size = cur.size, hs = cur.hs;
  cur.water = post[0] ? (f ** 1.4 - 0.35) * 0.4 : lo + f * (hi - lo);
  const toWorld = (v) => {
    if (!post[0]) return v;
    const t = Math.min(1.12, Math.max(0, (v - post[1]) / (post[2] - post[1])));
    return (t ** 1.4 - 0.35) * 0.4;
  };
  const centre = [0, Math.max(cur.centreH, cur.water) * hs + EYE, 0]; // stand above the water, never in it
  cur.spots = [{ label: 'centre', eye: centre }, ...peakSpot(b.S, b.Sres, toWorld, cur.water, size, hs), ...waterSpots(b.S, b.Sres, toWorld, cur.water, size, hs)];
  // standing on water when something changes: if the point under us is still water, stay put (only the height follows
  // the water); if land has come up under us, go to the nearest water by the shortest way; if no water is left, go to
  // the centre. The highlighted place is the body of water whose middle is nearest. Standing at the centre stays there.
  const here = eyeTo ?? eye;
  if (animate && cur.spots[keep]?.water) {
    const R = b.Sres, cell = (x, z) => toWorld(b.S[Math.min(R - 1, Math.max(0, Math.floor((z / size + 0.5) * R))) * R + Math.min(R - 1, Math.max(0, Math.floor((x / size + 0.5) * R)))]);
    let to = [here[0], cur.water * hs + EYE, here[2]];
    if (cell(here[0], here[2]) >= cur.water) {
      // land under us: the nearest water cell inside the disc, searched on a 512 grid
      const S = 512;
      let bd = Infinity;
      for (let j = 0; j < S; j++)
        for (let i = 0; i < S; i++) {
          const x = ((i + 0.5) / S - 0.5) * size, z = ((j + 0.5) / S - 0.5) * size;
          if (x * x + z * z > size * size / 4) continue;
          const dd = (x - here[0]) ** 2 + (z - here[2]) ** 2;
          if (dd < bd && cell(x, z) < cur.water) { bd = dd; to = [x, cur.water * hs + EYE, z]; }
        }
    }
    let best = cur.spots.findIndex((p) => p.water);
    for (let k = best + 1; k < cur.spots.length; k++)
      if (cur.spots[k].water && Math.hypot(cur.spots[k].eye[0] - to[0], cur.spots[k].eye[2] - to[2]) < Math.hypot(cur.spots[best].eye[0] - to[0], cur.spots[best].eye[2] - to[2])) best = k;
    spot = best;
    moveEye(to, animate);
  } else {
    spot = Math.min(keep, cur.spots.length - 1);
    moveEye(cur.spots[spot].eye, animate);
  }
  showSpots();
}
// the eye glides to a new place (about half a second, easing out) instead of jumping; a new target mid-glide takes over
let eyeTo = null, gliding = false;
function moveEye(to, animate) {
  eyeTo = to.slice();
  if (!animate) { eye = eyeTo.slice(); return; }
  if (gliding) return;
  gliding = true;
  let last = performance.now();
  const step = (now) => {
    const k = 1 - Math.exp(-(now - last) / 120);
    last = now;
    eye = eye.map((x, j) => x + (eyeTo[j] - x) * k);
    drawNow();
    if (Math.hypot(...eye.map((x, j) => x - eyeTo[j])) > 1e-4) requestAnimationFrame(step);
    else { eye = eyeTo.slice(); gliding = false; drawNow(); }
  };
  requestAnimationFrame(step);
}
const SUN = (() => { const v = [0.8, 0.32, 0.5], l = Math.hypot(...v); return v.map((x) => x / l); })(); // the key light's direction (lab axes: +x east, +z south); set from the sky each frame (updateLight), this is the default before it
// the light from the sky (library light API): key colour, and the dome's colours, linear; read from the live sky's eased state each frame (updateLight)
const LIGHT = { sun: [1, 0.93, 0.8], sky: [0.35, 0.45, 0.6], gnd: [0.1, 0.12, 0.15], hor: [0.25, 0.62, 0.82], rain: 0, snow: 0, wind: 0, thunder: 0, fogK: 0, day: 1, sunVis: 1, sunDir: [0.8, 0.32, -0.5] };
const SUNB = SUN.slice(); // the sun the shade was last baked for (the live sky moves it, the bake follows at most 5 times a second)
const setLightUniforms = (p, U) => {
  gl.uniform3f(U('uSunCol'), ...LIGHT.sun); gl.uniform3f(U('uSkyCol'), ...LIGHT.sky); gl.uniform3f(U('uGndCol'), ...LIGHT.gnd); gl.uniform3f(U('uHorCol'), ...LIGHT.hor);
  gl.uniform1f(U('uFogK'), pov === 'walk' ? LIGHT.fogK : 0); gl.uniform1f(U('uT'), SKY.T); gl.uniform1f(U('uThunder'), LIGHT.thunder); // the weather's fog (walk only) and the lightning's clock
};
const FOV = (50 * Math.PI) / 180; // vertical field of view: narrower than before, so the edges stretch less
function showSpots() {
  placeSel.innerHTML = '';
  if (!cur?.spots) return;
  placeSel.style.display = pov === 'walk' ? '' : 'none';
  cur.spots.forEach((p, k) => placeSel.append(Object.assign(el('option', '', p.label), { value: k })));
  placeSel.value = spot;
  placeSel.disabled = cur.spots.length < 2;
}

// ---- state, camera, UI ----
let cur = null;
const view = { yaw: 0, pitch: 0.05 };
let eye = [0, 100, 0];
// camera mode: 'walk' stands on the land and looks round; 'orbit' circles the land from above
let pov = 'walk';
const orbit = { yaw: 0.6, pitch: 0.55, dist: 3750, ty: 50, tx: 0, tz: 0 };
// fit the whole block in the window: aim at the middle of its bounding box, and stand back far enough that the box's
// bounding sphere fits the narrower of the two fields of view
// the nearest and farthest distance from the eye to the land (a disc of the land's size, at its middle height)
function hazeRange(e) {
  const R = (cur?.size ?? 1000) / 2, h = Math.hypot(e[0], e[2]);
  const y = ((cur?.top ?? 200) + (cur?.base ?? -200)) / 2, dy = e[1] - y;
  return [Math.hypot(Math.max(0, h - R), dy), Math.hypot(h + R, dy)];
}
function fitTarget() {
  const top = cur.top ?? 200, base = cur.base ?? -200;
  const ty = (top + base) / 2;
  const r = Math.hypot(cur.size / 2, (top - base) / 2); // the disc's bounding sphere
  const asp = canvas.clientWidth / canvas.clientHeight;
  const half = Math.min(FOV / 2, Math.atan(Math.tan(FOV / 2) * asp));
  return { ty, dist: (r / Math.sin(half)) * 0.92 }; // the sphere is loose round a flat block; 0.8 fills the window better
}
function fit() {
  if (!cur) return;
  const t = fitTarget();
  orbit.ty = t.ty; orbit.dist = t.dist;
}
// a live edit keeps the orbit's yaw, pitch and distance: the target glides to the new block's middle, and the distance grows only if the block would leave the frame
let orbitGliding = false, orbitTo = null;
function glideOrbit() {
  if (!cur || pov !== 'orbit') return;
  const t = fitTarget();
  orbitTo = { ty: t.ty, dist: Math.max(orbit.dist, t.dist) };
  if (orbitGliding) return;
  orbitGliding = true;
  let last = performance.now();
  const step = (now) => {
    const k = 1 - Math.exp(-(now - last) / 120);
    last = now;
    orbit.ty += (orbitTo.ty - orbit.ty) * k; orbit.dist += (orbitTo.dist - orbit.dist) * k;
    drawNow();
    if (Math.abs(orbitTo.ty - orbit.ty) + Math.abs(orbitTo.dist - orbit.dist) > 1e-4) requestAnimationFrame(step);
    else { orbit.ty = orbitTo.ty; orbit.dist = orbitTo.dist; orbitGliding = false; drawNow(); scheduleHash(); }
  };
  requestAnimationFrame(step);
}

const CFS = {
  range: `uniform sampler2D uSrc; void main() {
    ivec2 b = ivec2(gl_FragCoord.xy) * 16, sz = textureSize(uSrc, 0); float mn = 1e30, mx = -1e30;
    for (int j = 0; j < 16; j++) for (int i = 0; i < 16; i++) { ivec2 p = b + ivec2(i, j); if (p.x >= sz.x || p.y >= sz.y) continue; float v = texelFetch(uSrc, p, 0).x; if (v == v) { mn = min(mn, v); mx = max(mx, v); } }
    outColor = vec4(mn, mx, 0.0, 1.0); }`,
  small: `uniform sampler2D uSrc; uniform float uK; void main() { ivec2 sz = textureSize(uSrc, 0); ivec2 c = min(ivec2(floor((gl_FragCoord.xy - 0.5) * uK)), sz - 1); outColor = vec4(texelFetch(uSrc, c, 0).x, 0.0, 0.0, 1.0); }`,
  down: `uniform sampler2D uSrc; void main() { outColor = vec4(texture(uSrc, gl_FragCoord.xy / uOutSize).x, 0.0, 0.0, 1.0); }`,
  addDelta: `uniform sampler2D uSrc, uB; void main() { vec2 uv = gl_FragCoord.xy / uOutSize; outColor = vec4(texture(uSrc, uv).x + texture(uB, uv).x, 0.0, 0.0, 1.0); }`,
  norm: `uniform sampler2D uSrc; uniform vec2 uRange; void main() { float h = texture(uSrc, gl_FragCoord.xy / uOutSize).x; outColor = vec4((h - uRange.x) / (uRange.y - uRange.x), 0.0, 0.0, 1.0); }`,
  world: `uniform sampler2D uSrc; uniform vec2 uWorld; void main() { float h = texture(uSrc, gl_FragCoord.xy / uOutSize).x; outColor = vec4(uWorld.x + h * (uWorld.y - uWorld.x), 0.0, 0.0, 1.0); }`,
  blur: `uniform sampler2D uSrc; uniform vec2 uDir; uniform float uSigma; void main() {
    vec2 uv = gl_FragCoord.xy / uOutSize;
    float s = max(uSigma, 0.5), stride = max(1.0, s / 8.0);
    int n = int(ceil(3.0 * s / stride));
    float sum = 0.0, wt = 0.0;
    for (int k = -64; k <= 64; k++) {
      if (abs(k) > n) continue;
      float x = float(k) * stride, w = exp(-0.5 * x * x / (s * s));
      sum += w * texture(uSrc, uv + uDir * x / uOutSize.x).x; wt += w;
    }
    outColor = vec4(sum / wt, 0.0, 0.0, 1.0); }`,
  curve: `uniform sampler2D uSrc; uniform vec3 uP; void main() { float h = texture(uSrc, gl_FragCoord.xy / uOutSize).x;
    h = pow(max(h, 0.0), uP.x); outColor = vec4(0.5 + (h - 0.5) * uP.y, 0.0, 0.0, 1.0); }`,
  terraces: `uniform sampler2D uSrc; uniform vec3 uP; void main() { float h = texture(uSrc, gl_FragCoord.xy / uOutSize).x;
    float t = max(h, 0.0) * uP.x, w = 0.02 + 0.48 * uP.y;
    outColor = vec4((floor(t) + smoothstep(0.5 - w, 0.5 + w, fract(t))) / uP.x, 0.0, 0.0, 1.0); }`,
  islandmask: `uniform sampler2D uSrc; uniform vec3 uP; void main() { vec2 uv = gl_FragCoord.xy / uOutSize; float h = texture(uSrc, uv).x;
    float d = length(uv - 0.5) * 2.0, m = 1.0 - smoothstep(uP.x * (1.0 - uP.y), uP.x, d);
    outColor = vec4(h * m, 0.0, 0.0, 1.0); }`,
  thermal: `uniform sampler2D uSrc; uniform float uT;
    float hh(ivec2 p) { return texelFetch(uSrc, clamp(p, ivec2(0), ivec2(uOutSize) - 1), 0).x; }
    void main() {
      ivec2 c = ivec2(gl_FragCoord.xy);
      float h0 = hh(c), d = 0.0;
      for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
        if (i == 0 && j == 0) continue;
        float t = uT * ((i == 0 || j == 0) ? 1.0 : 1.41421), dh = hh(c + ivec2(i, j)) - h0;
        d += max(dh - t, 0.0) - max(-dh - t, 0.0);
      }
      outColor = vec4(h0 + 0.1 * d, 0.0, 0.0, 1.0); }`,
  up: `uniform sampler2D uSrc; // Catmull-Rom resample of a coarse grid to the output size
    vec4 cr(float t) { return vec4(-0.5 * t * t * t + t * t - 0.5 * t, 1.5 * t * t * t - 2.5 * t * t + 1.0, -1.5 * t * t * t + 2.0 * t * t + 0.5 * t, 0.5 * t * t * t - 0.5 * t * t); }
    void main() {
      ivec2 n = textureSize(uSrc, 0);
      vec2 q = gl_FragCoord.xy / uOutSize * vec2(n) - 0.5, f = fract(q); ivec2 b = ivec2(floor(q));
      vec4 wx = cr(f.x), wy = cr(f.y); float r = 0.0;
      for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++) r += wx[i] * wy[j] * texelFetch(uSrc, clamp(b + ivec2(i - 1, j - 1), ivec2(0), n - 1), 0).x;
      outColor = vec4(r, 0.0, 0.0, 1.0); }`,
  sharpen: `uniform sampler2D uSrc, uB; uniform float uAmount; void main() { vec2 uv = gl_FragCoord.xy / uOutSize; float h = texture(uSrc, uv).x;
    outColor = vec4(h + uAmount * (h - texture(uB, uv).x), 0.0, 0.0, 1.0); }`,
  // rolling ball: pass 0 erodes (min of h - g), pass 1 dilates (max of e + g) and mixes with the original; g = ball offset (<= 0), in height units
  round: `uniform sampler2D uSrc, uOrig; uniform float uR, uStride, uPxW, uAmount; uniform int uPass;
    void main() {
      ivec2 c = ivec2(gl_FragCoord.xy), hi = ivec2(uOutSize) - 1;
      float best = uPass == 0 ? 1e9 : -1e9;
      for (int j = -12; j <= 12; j++) for (int i = -12; i <= 12; i++) {
        vec2 d = vec2(i, j) * uStride; float r2 = dot(d, d);
        if (r2 > uR * uR) continue;
        float g = r2 == 0.0 ? 0.0 : (sqrt(uR * uR - r2) - uR) * uPxW, h = texelFetch(uSrc, clamp(c + ivec2(i, j) * int(uStride), ivec2(0), hi), 0).x;
        best = uPass == 0 ? min(best, h - g) : max(best, h + g);
      }
      if (uPass == 1) best = mix(texelFetch(uOrig, c, 0).x, best, uAmount);
      outColor = vec4(best, 0.0, 0.0, 1.0); }`,
  stamp: `uniform sampler2D uA, uB; uniform vec2 uOff; uniform float uVRes, uBase, uK; uniform int uMode;
    void main() {
      vec2 uv = gl_FragCoord.xy / uOutSize; float a = texture(uA, uv).x;
      ivec2 q = ivec2(floor(uv * uVRes)) - ivec2(uOff); int n = int(uVRes);
      float b = (q.x < 0 || q.y < 0 || q.x >= n || q.y >= n) ? uBase : texelFetch(uB, q, 0).x, r = a;
      if (uMode == 1) r = a + (b - uBase);
      else if (b > uBase) { float k = max(uK, 1e-4), h = clamp(0.5 + 0.5 * (a - b) / k, 0.0, 1.0); r = mix(b, a, h) + k * h * (1.0 - h); }
      outColor = vec4(r, 0.0, 0.0, 1.0);
    }`,
  mix: `uniform sampler2D uA, uB, uBA, uBB; uniform int uMode; uniform vec4 uP;
    uint pcg(uint v) { uint s = v * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
    float hash(vec2 p) { uvec2 u = uvec2(ivec2(floor(p))); return float(pcg(u.x + pcg(u.y))) / 4294967296.0; }
    float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
    void main() {
      vec2 uv = gl_FragCoord.xy / uOutSize;
      float a = texture(uA, uv).x, b = texture(uB, uv).x, r = b;
      if (uMode == 0) r = mix(a, b, uP.x);
      else if (uMode == 1) r = texture(uBA, uv).x + (b - texture(uBB, uv).x) * uP.y;
      else if (uMode == 2) {
        vec2 q = uv / uP.x * 3.0 + uP.w * vec2(7.13, 3.71); // uP.x: the region size in land widths
        float n = 0.6 * vnoise(q) + 0.3 * vnoise(q * 2.1 + 7.0) + 0.1 * vnoise(q * 4.3 + 3.0);
        float t = 0.5 + (0.5 - uP.y) * 0.4;
        r = mix(a, b, smoothstep(t - uP.z, t + uP.z, n));
      } else if (uMode == 3) {
        float k = max(uP.x, 1e-4), h = clamp(0.5 + 0.5 * (a - b) / k, 0.0, 1.0);
        r = mix(b, a, h) + k * h * (1.0 - h);
      } else if (uMode == 9) {
        float k = max(uP.x, 1e-4), h = clamp(0.5 - 0.5 * (a - b) / k, 0.0, 1.0);
        r = mix(b, a, h) - k * h * (1.0 - h);
      } else if (uMode == 10) r = a * uP.x + b * uP.y;
      else if (uMode == 4) r = a * mix(1.0, b, uP.x);
      else if (uMode == 5) { float s = texture(uBA, uv).x; r = s + (a - s) * mix(1.0, b, uP.x); }
      else if (uMode == 7) r = a - uP.x * max(b, 0.0);
      else if (uMode == 8) { // uBA: this land, lightly blurred, so gullies do not count as cliffs
        vec2 e = 1.0 / uOutSize; float t;
        if (uP.x < 0.5) {
          vec2 g = vec2(texture(uBA, uv + vec2(e.x, 0.0)).x - texture(uBA, uv - vec2(e.x, 0.0)).x, texture(uBA, uv + vec2(0.0, e.y)).x - texture(uBA, uv - vec2(0.0, e.y)).x) / (2.0 * e);
          float deg = degrees(atan(length(g) * 0.18 / uP.w)), thr = uP.y * 60.0, w = 1.0 + uP.z * 30.0; // 0.18: the world height span of a normalised land
          t = smoothstep(thr - w, thr + w, deg);
        } else { float w = 0.005 + uP.z * 0.3; t = smoothstep(uP.y - w, uP.y + w, texture(uBA, uv).x); }
        r = mix(a, b, t);
      }
      else if (uMode == 6) {
        vec2 e = 1.0 / uOutSize;
        vec2 g = vec2(texture(uB, uv + vec2(e.x, 0.0)).x - texture(uB, uv - vec2(e.x, 0.0)).x, texture(uB, uv + vec2(0.0, e.y)).x - texture(uB, uv - vec2(0.0, e.y)).x) / (2.0 * e);
        r = texture(uA, uv + uP.x * 0.25 * g).x; // strength is in L: a shift of strength * slope, and uv runs 0.5 per L
      }
      outColor = vec4(r, 0.0, 0.0, 1.0);
    }`,
};
const cprogs = {};
function cprog(k) { return (cprogs[k] ??= program(FULL_VS, PRELUDE + CFS[k], 'combine ' + k)); }
// one full-screen pass at res x res into a new R32F texture; textures bind in order to the named samplers
function cpass(k, samplers, set = () => {}, res = 1024) {
  const p = cprog(k), t = tex(res, res, null, gl.R32F, gl.RED, gl.FLOAT), fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
  gl.viewport(0, 0, res, res);
  gl.useProgram(p);
  const U = (n) => gl.getUniformLocation(p, n);
  Object.entries(samplers).forEach(([n, tx], c) => { gl.activeTexture(gl.TEXTURE0 + c); gl.bindTexture(gl.TEXTURE_2D, tx); gl.uniform1i(U(n), c); });
  gl.uniform2f(U('uOutSize'), res, res);
  set(U);
  gl.bindVertexArray(emptyVao);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  return { t, fb };
}
function blurFull(src, sigma, res) {
  const h = cpass('blur', { uSrc: src }, (U) => { gl.uniform2f(U('uDir'), 1, 0); gl.uniform1f(U('uSigma'), sigma); }, res);
  const v = cpass('blur', { uSrc: h.t }, (U) => { gl.uniform2f(U('uDir'), 0, 1); gl.uniform1f(U('uSigma'), sigma); }, res);
  gl.deleteFramebuffer(h.fb); gl.deleteTexture(h.t);
  return v;
}
function blurOf(src, sigma, res) {
  const h = cpass('blur', { uSrc: src }, (U) => { gl.uniform2f(U('uDir'), 1, 0); gl.uniform1f(U('uSigma'), sigma); }, res);
  const v = cpass('blur', { uSrc: h.t }, (U) => { gl.uniform2f(U('uDir'), 0, 1); gl.uniform1f(U('uSigma'), sigma); }, res);
  gl.deleteFramebuffer(h.fb); gl.deleteTexture(h.t); gl.deleteFramebuffer(v.fb);
  return v.t;
}

// ---- the config: one small language ----
// config := { version: 3, land, sea: 0..1, height, size, camera }
// land   := [ step, ... ]          the first step is a source; a land nests to any depth through `with`
// step   := { op, seed?, ...values, with?: land }
// camera := { mode: 'walk', spot, yaw, pitch } | { mode: 'orbit', yaw, pitch, distance }   (angles in degrees, lengths in metres)
// Everything is polar, centred on the land, in metres, and a bigger `size` shows more land at the same scale. `height` (m) is the vertical scale: the land's full relief is 0.18 * height.
// An older config (no `version`) is converted by migrateUnits (migrate.js) in `validate`.
// land_1 = the source; land_k = filter(land_{k-1}), or merge(land_{k-1}, with). Sea is a fraction of the final land's range; height stretches it.
const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const isRange = (x) => Array.isArray(x) && x.length === 2;
const isNum = (x) => typeof x === 'number' && Number.isFinite(x);
const stepParams = (st) => OPS[st.op].params;
// the numbers a piece reads, in its params order (a choice is its index)
const vals = (params, st) => params.map((q) => (q.options ? q.options.indexOf(st[q.n]) : st[q.n]));
function validStep(st, path, first, E, N) {
  if (!isObj(st)) { E.push(`${path}: a step is an object { op, ... }`); return null; }
  if (st.op === 'erosion') { // the old op `erosion` is now `gullies` (its old style and values are dropped; the defaults apply)
    st = { op: 'gullies', ...(st.seed !== undefined ? { seed: st.seed } : {}) }; N.push(`${path}: erosion is now gullies`);
  }
  const d = OPS[st.op];
  if (!d) { E.push(`${path}: unknown op '${st.op}'`); return null; }
  const where = `${path} (${st.op})`;
  if (st.op === 'scatter' && 'count' in st) { st = { ...st }; delete st.count; N.push(`${where}: scatter no longer has count; spacing decides it`); }
  if (first && d.group !== 'source') E.push(`${where}: a land starts with a source`);
  if (!first && d.group === 'source') E.push(`${where}: a source can only be the first step`);
  if (st.op === 'scatter' && Array.isArray(st.with) && isObj(st.with[0]) && OPS[st.with[0].op]?.params.includes(DISTANCE)) { // the copies go anywhere on the land unless the other land says where
    const kid = { ...st.with[0] };
    kid.distance ??= [0, DISTANCE.max]; kid.angle ??= [0, 360]; // no distance: the whole land, at whatever size it has (a scatter stops at the rim)
    st = { ...st, with: [kid, ...st.with.slice(1)] };
  }
  const params = d.params;
  const hasRange = params.some((q) => !q.options && isRange(st[q.n]));
  const allowed = new Set(['op', 'off', ...(d.seeded || hasRange ? ['seed'] : []), ...params.map((q) => q.n), ...(d.group === 'merge' ? [d.multi ? 'lands' : 'with'] : [])]);
  for (const k of Object.keys(st)) if (!allowed.has(k)) E.push(`${where}: unknown key '${k}'`);
  const out = { op: st.op };
  if (d.seeded || hasRange) {
    const v = st.seed ?? 0;
    if (!isNum(v)) { E.push(`${where}: seed must be a number`); out.seed = 0; }
    else { out.seed = Math.max(0, Math.floor(v)); if (v < 0) N.push(`${where}: seed ${v} clamped to 0`); }
  }
  for (const q of params) {
    const v = st[q.n] ?? q.def;
    if (q.options) {
      if (!q.options.includes(v)) { E.push(`${where}: ${q.n} must be one of ${q.options.join(', ')}`); out[q.n] = q.def; } else out[q.n] = v;
    } else if (isRange(v)) { // [min, max]: resolved by the step's seed when the land is made
      const fix = (x) => { if (!isNum(x)) { E.push(`${where}: ${q.n} range ends must be numbers`); return q.def; } const c = Math.min(q.max, Math.max(q.min, x)); if (c !== x) N.push(`${where}: ${q.n} ${x} clamped to ${c}`); return q.step >= 1 ? Math.round(c) : c; };
      out[q.n] = q.polar === 'sector' ? v.map(fix) : v.map(fix).sort((a, b) => a - b); // an angle range keeps its order: [350, 10] runs through 0
    } else if (!isNum(v)) { E.push(`${where}: ${q.n} must be a number or a [min, max] range`); out[q.n] = q.def; }
    else {
      const c = Math.min(q.max, Math.max(q.min, v));
      if (c !== v) N.push(`${where}: ${q.n} ${v} clamped to ${c}`);
      out[q.n] = q.step >= 1 ? Math.round(c) : c;
    }
  }
  if (d.multi) {
    if (!Array.isArray(st.lands) || !st.lands.length) { E.push(`${where}: a union needs 'lands' (a non-empty list of lands)`); out.lands = []; }
    else out.lands = st.lands.map((l, i) => validLand(l, `${path}.lands[${i}]`, E, N));
  } else if (d.group === 'merge') {
    if (st.with === undefined) E.push(`${where}: a merge needs 'with' (a land)`);
    else out.with = validLand(st.with, `${path}.with`, E, N);
  }
  // off: true leaves the step in the chain but skips it; the source that starts a land cannot be off
  if (st.off !== undefined && st.off !== false) {
    if (st.off !== true) E.push(`${where}: off must be true or false`);
    else if (first) E.push(`${where}: the source that starts a land cannot be off`);
    else out.off = true;
  }
  return out;
}
// old configs: a run of 'max' steps (each with one land) is one union step
function migrateMax(list, path, N) {
  const out = [];
  list.forEach((st, i) => {
    if (!isObj(st) || st.op !== 'max') { out.push(st); return; }
    const prev = out[out.length - 1], w = st.with === undefined ? [] : [st.with];
    if (prev && prev.op === 'union' && prev.migrated) { prev.lands.push(...w); if (st.softness !== undefined) prev.softness = st.softness; return; }
    N.push(`${path}[${i}]: op 'max' is now 'union' (how max)`);
    out.push({ op: 'union', how: 'max', softness: st.softness, lands: w, migrated: true, ...(st.off ? { off: true } : {}) });
  });
  for (const st of out) if (st.migrated) delete st.migrated;
  return out;
}
function validLand(list, path, E, N) {
  if (!Array.isArray(list) || !list.length) { E.push(`${path}: a land is a non-empty list of steps`); return []; }
  list = migrateMax(list, path, N);
  return list.map((st, i) => validStep(st, `${path}[${i}]`, i === 0, E, N)).filter(Boolean);
}
const rangeOf = (v, lo, hi, def, what, N) => {
  if (v === undefined) return def;
  if (!isNum(v)) { N.push(`${what} must be a number`); return def; }
  const c = Math.min(hi, Math.max(lo, v));
  if (c !== v) N.push(`${what} ${v} clamped to ${c}`);
  return c;
};
function validCamera(c, E, N) {
  if (c === undefined) return { mode: 'walk', spot: 1, yaw: 0, pitch: 3 };
  if (!isObj(c)) { E.push('camera: an object { mode, ... }'); return { mode: 'walk', spot: 1, yaw: 0, pitch: 3 }; }
  const keys = { walk: ['mode', 'spot', 'yaw', 'pitch'], orbit: ['mode', 'yaw', 'pitch', 'distance'] }[c.mode];
  if (!keys) { E.push(`camera: mode must be 'walk' or 'orbit'`); return { mode: 'walk', spot: 1, yaw: 0, pitch: 3 }; }
  for (const k of Object.keys(c)) if (!keys.includes(k)) E.push(`camera (${c.mode}): unknown key '${k}'`);
  const yaw = isNum(c.yaw) ? c.yaw : c.mode === 'walk' ? 0 : 34;
  if (c.mode === 'walk') return { mode: 'walk', spot: Math.max(0, Math.floor(isNum(c.spot) ? c.spot : 1)), yaw, pitch: rangeOf(c.pitch, -80, 80, 3, 'camera pitch', N) };
  const out = { mode: 'orbit', yaw, pitch: rangeOf(c.pitch, 3, 80, 31.5, 'camera pitch', N) };
  if (c.distance !== undefined) out.distance = rangeOf(c.distance, 50, 50000, 2000, 'camera distance', N);
  return out;
}
// the one place a config is read: fills every default, clamps values with a note, and reports every problem (nothing is dropped silently)
const WEATHERS = ['clear', 'fair', 'summer', 'dappled', 'overcast', 'fog', 'rain', 'thunderstorm', 'snow', 'typhoon']; // the library's weather names
// the weather: a preset's name, or an object in the library's own words (observation units)
const WX_RANGE = { cloudCover: [0, 1], precipitation: [0, 100], windSpeed: [0, 40], thunder: [0, 1], visibility: [0.05, 100] };
function validWeather(w, E, N) {
  if (w === undefined) return 'clear';
  if (typeof w === 'string') { if (!WEATHERS.includes(w)) E.push(`sky weather must be one of ${WEATHERS.join(', ')}, or an object { ${Object.keys(WX_RANGE).join(', ')}, precipitationType }`); return WEATHERS.includes(w) ? w : 'clear'; }
  if (!isObj(w)) { E.push('sky weather must be a preset name or an object'); return 'clear'; }
  const o = {};
  for (const k of Object.keys(w)) {
    if (k === 'precipitationType') { if (w[k] === 'rain' || w[k] === 'snow') o[k] = w[k]; else E.push("precipitationType must be 'rain' or 'snow'"); }
    else if (WX_RANGE[k]) o[k] = rangeOf(w[k], ...WX_RANGE[k], WX_RANGE[k][0], 'weather ' + k, N);
    else E.push(`unknown key '${k}' in sky weather`);
  }
  return o;
}
function validate(cfg) {
  const E = [], N = [];
  if (!isObj(cfg)) { E.push('config must be an object { land, sea, height, size, camera }'); cfg = {}; }
  if (cfg.version === undefined || cfg.version === 2) cfg = migrateConfig(cfg, N);
  else if (cfg.version !== 3) E.push(`unknown config version ${cfg.version}`);
  for (const k of Object.keys(cfg)) if (!['version', 'land', 'sea', 'height', 'haze', 'sky', 'size', 'camera'].includes(k)) E.push(`unknown key '${k}' in config`);
  const out = { version: 3, land: validLand(cfg.land, 'land', E, N) };
  out.sea = rangeOf(cfg.sea, 0, 1, 0.3, 'sea', N);
  out.height = rangeOf(cfg.height, 200, 3000, 2200, 'height', N);
  out.haze = rangeOf(cfg.haze, 0, 1, 0, 'haze', N);
  out.size = rangeOf(cfg.size, 1000, 5000, 1500, 'size', N);
  const sk = isObj(cfg.sky) ? cfg.sky : {};
  if (cfg.sky !== undefined && !isObj(cfg.sky)) E.push("'sky' must be an object { time, weather }");
  for (const k of Object.keys(sk)) if (!['time', 'weather'].includes(k)) E.push(`unknown key '${k}' in sky`);
  out.sky = { time: rangeOf(sk.time, 0, 24, 17.5, 'sky time', N), weather: validWeather(sk.weather, E, N) };
  out.camera = validCamera(cfg.camera, E, N);
  return { cfg: out, errors: E, notes: N };
}
const complete = (cfg) => validate(cfg).cfg;
// a step with every default filled (for the editor: a new step, or a step whose op or style has just changed)
function fillStep(raw) { const E = [], N = []; return validStep(raw, 'step', false, E, N); }
const DEFAULT_WITH = [{ op: 'noise', type: 'gradient', scale: 313, octaves: 2, gain: 0.5 }, { op: 'gullies' }];
function newStep(op, seed) {
  const raw = { op };
  if (OPS[op].multi) raw.lands = [structuredClone(DEFAULT_WITH)];
  else if (OPS[op].group === 'merge') raw.with = structuredClone(OPS[op].defaultWith ?? DEFAULT_WITH);
  if (seed !== undefined && OPS[op].seeded) raw.seed = seed;
  const st = fillStep(raw);
  if (st.with) st.with = validLand(st.with, 'with', [], []);
  if (st.lands) st.lands = st.lands.map((l) => validLand(l, 'lands', [], []));
  return st;
}
let problems = { errors: [], notes: [], built: new Set() }; // built: notes found while building the current config, cleared at each build
let config;
// loads a config the user (or a hash) gave: an invalid one shows its errors and leaves the first template on screen
function setConfig(raw) {
  const v = validate(raw);
  problems = { errors: v.errors, notes: v.notes, built: new Set() };
  config = v.errors.length ? complete(TEMPLATES[0].config) : v.cfg;
  window.__skyChanged?.();
  return v;
}
setConfig(TEMPLATES[0].config);
const landName = (list) => list.map((st) => OPS[st.op].name + (st.with ? ` (${landName(st.with)})` : st.lands ? ` (${st.lands.map(landName).join(' | ')})` : '')).join(' > ');
const nameOf = (c) => landName(c.land);

// ---- the stack: each land is cached by its steps so far (and size); a land is { tex: normalised 0..1, res, H: the same on the CPU } ----
const WORLD = { lo: 0.356, hi: 0.536 }; // medians of the five demos' own lows and spans: one common range for every land shown
window.__stats = [];
// raw bake -> normalised land (the 1% and 99.5% heights for damped noise as Elevated's own display does; min and max otherwise)
// A land stays on the GPU. Its exact range comes from a block reduction; a small CPU copy (S, up to 512 across, point-sampled) is read back only when
// something asks for it (the final land: water, places, centre).
function gpuRange(src, res) {
  const B = Math.ceil(res / 16), p = cprog('range'), t = tex(B, B, null), fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
  gl.viewport(0, 0, B, B);
  gl.useProgram(p);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src); gl.uniform1i(gl.getUniformLocation(p, 'uSrc'), 0);
  gl.uniform2f(gl.getUniformLocation(p, 'uOutSize'), B, B);
  gl.bindVertexArray(emptyVao);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  const px = new Float32Array(B * B * 4);
  gl.readPixels(0, 0, B, B, gl.RGBA, gl.FLOAT, px);
  gl.deleteFramebuffer(fb); gl.deleteTexture(t);
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < px.length; i += 4) { if (px[i] < lo) lo = px[i]; if (px[i + 1] > hi) hi = px[i + 1]; }
  return [lo, hi];
}
function smallOf(src, res, S, free) {
  const r = cpass('small', { uSrc: src }, (U) => gl.uniform1f(U('uK'), res / S), S), px = readBack(r, S);
  gl.deleteTexture(r.t);
  if (free) gl.deleteTexture(src);
  return px;
}
function lazyLand(t, res, lo, hi) {
  const Sres = Math.min(res, 512);
  let S = null;
  return { tex: t, res, lo, hi, Sres, get S() { return (S ??= smallOf(t, res, Sres, false)); } };
}
function dropLand(l) { gl.deleteTexture(l.tex); if (l.shade) gl.deleteTexture(l.shade.tex); }
// keep: the incoming land. Unit-preserving filters pass { keep: true } (no renormalising: the output stays in the incoming land's units);
// a filter that makes heights in its own units passes { match: land } (its 1% and 99.5% heights are mapped onto the incoming land's).
function pctOf(tex, res) { const s = smallOf(tex, res, Math.min(res, 1024), false); s.sort(); return [s[Math.floor(s.length * 0.01)], s[Math.floor(s.length * 0.995)]]; }
function finish(raw, pct, label, mode) {
  const res = raw.res, [rmin, rmax] = gpuRange(raw.tex, res);
  let lo = rmin, hi = rmax;
  if (mode && mode.keep) {
    if (raw.fb) gl.deleteFramebuffer(raw.fb);
    return lazyLand(raw.tex, res, rmin, rmax);
  }
  if (mode && mode.match) {
    const [il, ih] = pctOf(mode.match.tex, mode.match.res), [ol, oh] = pctOf(raw.tex, res), k = (oh - ol) / (ih - il || 1);
    lo = ol - il * k; hi = lo + k;
  } else if (pct) { const s = smallOf(raw.tex, res, Math.min(res, 1024), false); s.sort(); lo = s[Math.floor(s.length * 0.01)]; hi = s[Math.floor(s.length * 0.995)]; }
  const rs = window.__wantStats ? smallOf(raw.tex, res, Math.min(res, 512), false) : null;
  const n = cpass('norm', { uSrc: raw.tex }, (U) => gl.uniform2f(U('uRange'), lo, hi), res);
  if (raw.fb) gl.deleteFramebuffer(raw.fb);
  gl.deleteFramebuffer(n.fb); gl.deleteTexture(raw.tex);
  const k = 1 / (hi - lo || 1), land = lazyLand(n.t, res, (rmin - lo) * k, (rmax - lo) * k);
  if (rs) { // debug stats, from the small copy
    const nH = land.S, N = nH.length;
    let bad = 0, zeros = 0, empty = 0;
    for (let i = 0; i < N; i++) { if (rs[i] !== rs[i]) bad++; else if (rs[i] === 0) zeros++; }
    const bs = Math.floor(land.Sres / 16);
    for (let by = 0; by < 16; by++) for (let bx = 0; bx < 16; bx++) {
      if (Math.hypot((bx + 0.5) / 16 - 0.5, (by + 0.5) / 16 - 0.5) > 0.3) continue;
      let any = false;
      for (let y = by * bs; y < (by + 1) * bs && !any; y++) for (let x = bx * bs; x < (bx + 1) * bs; x++) if (rs[y * land.Sres + x] !== 0) { any = true; break; }
      if (!any) empty++;
    }
    const q = Array.from(nH).sort((a, b) => a - b);
    const mean = q.reduce((a, b) => a + b, 0) / q.length, sd = Math.sqrt(q.reduce((a, b) => a + (b - mean) ** 2, 0) / q.length), at = (f) => +q[Math.floor(q.length * f)].toFixed(3);
    window.__stats.push({ stage: label, res, lo: +lo.toFixed(4), hi: +hi.toFixed(4), nan: bad, zeroFrac: +(zeros / N).toFixed(4), emptyBlocks: empty, mean: +mean.toFixed(3), sd: +sd.toFixed(3), p10: at(0.1), p50: at(0.5), p90: at(0.9) });
  }
  return land;
}
// thermal erosion: ping-pong passes; each cell trades height with its 8 neighbours wherever the drop is steeper than the talus slope (conserves height)
function thermalLand(land, st, size, label) {
  const res = land.res, p = cprog('thermal'), U = (n) => gl.getUniformLocation(p, n);
  const talus = (Math.tan((st.slope * Math.PI) / 180) * (size / res)) / (WORLD.hi - WORLD.lo); // normalised height per cell
  const ts = [0, 1].map(() => tex(res, res, null, gl.R32F, gl.RED, gl.FLOAT));
  const fbs = ts.map((t) => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return f; });
  gl.viewport(0, 0, res, res);
  gl.useProgram(p);
  gl.uniform2f(U('uOutSize'), res, res);
  gl.uniform1f(U('uT'), talus);
  gl.uniform1i(U('uSrc'), 0);
  gl.bindVertexArray(emptyVao);
  let src = land.tex;
  for (let i = 0; i < st.iterations; i++) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbs[i % 2]);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, src);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    src = ts[i % 2];
  }
  const last = (st.iterations - 1) % 2;
  gl.deleteFramebuffer(fbs[1 - last]); gl.deleteTexture(ts[1 - last]);
  return finish({ tex: ts[last], res, fb: fbs[last] }, false, label, { keep: true });
}
// a small seeded generator for the CPU ops
function rngOf(seed) { let a = (seed * 2654435761 + 12345) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gaussBlur(src, G, sigma) {
  const r = Math.max(1, Math.ceil(3 * sigma)), w = new Float32Array(2 * r + 1);
  let sum = 0;
  for (let k = -r; k <= r; k++) { w[k + r] = Math.exp(-0.5 * (k * k) / (sigma * sigma)); sum += w[k + r]; }
  for (let k = 0; k < w.length; k++) w[k] /= sum;
  const tmp = new Float32Array(G * G), out = new Float32Array(G * G);
  for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) { let a = 0; for (let k = -r; k <= r; k++) a += w[k + r] * src[y * G + Math.min(G - 1, Math.max(0, x + k))]; tmp[y * G + x] = a; }
  for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) { let a = 0; for (let k = -r; k <= r; k++) a += w[k + r] * tmp[Math.min(G - 1, Math.max(0, y + k)) * G + x]; out[y * G + x] = a; }
  return out;
}
// dla: diffusion-limited aggregation by angled random walks (after Bharadwaj Raju's write-up of Josh's Channel's method). A few seed pixels; walkers
// start anywhere, set off at a random angle that wanders a little each step (less when `reach` is high), and stick where they touch the tree.
// Each tree pixel keeps its distance along the tree from a seed; the height is the tree's value (higher near the seeds) blurred at five sizes, finer sizes weighted by sharpness.
function dlaGrid(st, size) {
  const G = Math.min(384, Math.round(96 * size)), rnd = rngOf(st.seed ?? 0), depth = new Int32Array(G * G).fill(-1);
  const want = Math.round(st.branches * 0.08 * G * G), turn = 0.9 - 0.78 * st.reach;
  for (let k = 0; k < 5; k++) depth[Math.floor((0.2 + 0.6 * rnd()) * G) * G + Math.floor((0.2 + 0.6 * rnd()) * G)] = 0;
  let stuck = 0, steps = 0, maxDepth = 0;
  while (stuck < want && steps < 60e6) {
    let x = 1 + rnd() * (G - 3), y = 1 + rnd() * (G - 3), a = rnd() * 6.2831853;
    for (let s = 0; s < 3 * G; s++) {
      a += (rnd() - 0.5) * 2 * turn; x += Math.cos(a); y += Math.sin(a); steps++;
      if (x < 1 || y < 1 || x >= G - 1 || y >= G - 1) break;
      const ix = Math.round(x), iy = Math.round(y), c = iy * G + ix;
      if (depth[c] >= 0) break;
      let best = -1;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const d = depth[c + j * G + i]; if (d >= 0 && (best < 0 || d < best)) best = d; }
      if (best >= 0) { depth[c] = best + 1; if (best + 1 > maxDepth) maxDepth = best + 1; stuck++; break; }
    }
  }
  const T = new Float32Array(G * G);
  for (let i = 0; i < T.length; i++) if (depth[i] >= 0) T[i] = 0.25 + 0.75 * (1 - depth[i] / (maxDepth + 1));
  const H = new Float32Array(G * G), ratio = 0.5 + 0.8 * st.sharpness;
  for (let k = 0; k < 5; k++) {
    const sg = G * 0.06 * 0.5 ** k, b = gaussBlur(T, G, sg), wk = sg * ratio ** k;
    for (let i = 0; i < H.length; i++) H[i] += wk * b[i];
  }
  let mx = 1e-9;
  for (let i = 0; i < H.length; i++) if (H[i] > mx) mx = H[i];
  for (let i = 0; i < H.length; i++) H[i] = Math.sqrt(H[i] / mx); // lifts the broad flanks so the land is massifs, not spikes on a plain
  return { G, H, stuck, want, steps };
}
// the two CPU ops run in a worker so the page stays live; the previous land stays on screen until the new one arrives
let worker = null, workerJobs = new Map(), workerId = 0;
function work(fn, args) {
  if (!worker) {
    const src = [rngOf, gaussBlur, dlaGrid, dropletsRun].map((f) => f.toString()).join('\n') +
      "\nonmessage = (e) => { const { id, fn, args } = e.data; const r = fn === 'dla' ? dlaGrid(...args) : dropletsRun(...args); postMessage({ id, r }, r.H ? [r.H.buffer] : [r.buffer]); };";
    worker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
    worker.onmessage = (e) => { workerJobs.get(e.data.id)(e.data.r); workerJobs.delete(e.data.id); };
    worker.onerror = (e) => { for (const f of workerJobs.values()) f(null); workerJobs.clear(); console.error('worker', e.message); };
  }
  return new Promise((res, rej) => { const id = ++workerId; workerJobs.set(id, (r) => (r ? res(r) : rej(new Error('worker failed')))); worker.postMessage({ id, fn, args }); });
}
async function dlaLand(st, size, X) {
  $('status').textContent = 'growing...';
  const g = await work('dla', [st, size]), R = bakeRes(1024, size, X.cap), t = tex(g.G, g.G, g.H, gl.R32F, gl.RED, gl.FLOAT);
  const r = cpass('up', { uSrc: t }, () => {}, R);
  gl.deleteTexture(t);
  window.__dla = { G: g.G, stuck: g.stuck, want: g.want, steps: g.steps };
  return finish({ tex: r.t, res: R, fb: r.fb }, false, 'source dla');
}
// droplets: particle hydraulic erosion (after Hans Beyer's thesis and Sebastian Lague's write-up). Runs on a grid of at most 512 across; the change it
// makes (eroded minus before) is spread back over the full-size land, so fine detail stays. Heights are scaled so a cell's slope is about 0.1..1.
function dropletsRun(H0, E, st) {
  const HS = E * 0.6, h = new Float32Array(E * E), rnd = rngOf(st.seed ?? 0);
  for (let i = 0; i < h.length; i++) h[i] = H0[i] * HS;
  const R = 3, brush = [];
  let bw = 0;
  for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const d = Math.hypot(i, j); if (d < R) { brush.push([i, j, R - d]); bw += R - d; } }
  for (const b of brush) b[2] /= bw;
  const inertia = st.inertia, erode = st.strength, dep = st.deposit, evap = 0.01, grav = 4, capF = 4, minSlope = 0.01, life = 50;
  for (let n = 0; n < st.drops; n++) {
    let px = R + 1 + rnd() * (E - 2 * R - 4), py = R + 1 + rnd() * (E - 2 * R - 4), dx = 0, dy = 0, speed = 1, water = 1, sed = 0;
    for (let l = 0; l < life; l++) {
      const ix = Math.floor(px), iy = Math.floor(py), fx = px - ix, fy = py - iy, c = iy * E + ix;
      const a = h[c], b = h[c + 1], cc = h[c + E], d = h[c + E + 1];
      const gx = (b - a) * (1 - fy) + (d - cc) * fy, gy = (cc - a) * (1 - fx) + (d - b) * fx, hh = a * (1 - fx) * (1 - fy) + b * fx * (1 - fy) + cc * (1 - fx) * fy + d * fx * fy;
      dx = dx * inertia - gx * (1 - inertia); dy = dy * inertia - gy * (1 - inertia);
      const len = Math.hypot(dx, dy);
      if (len < 1e-9) break;
      dx /= len; dy /= len;
      px += dx; py += dy;
      if (px < R + 1 || py < R + 1 || px >= E - R - 2 || py >= E - R - 2) break;
      const jx = Math.floor(px), jy = Math.floor(py), gx2 = px - jx, gy2 = py - jy, k = jy * E + jx;
      const nh = h[k] * (1 - gx2) * (1 - gy2) + h[k + 1] * gx2 * (1 - gy2) + h[k + E] * (1 - gx2) * gy2 + h[k + E + 1] * gx2 * gy2, dh = nh - hh;
      const cap = Math.max(-dh, minSlope) * speed * water * capF;
      if (sed > cap || dh > 0) {
        const amt = dh > 0 ? Math.min(dh, sed) : (sed - cap) * dep;
        sed -= amt;
        h[c] += amt * (1 - fx) * (1 - fy); h[c + 1] += amt * fx * (1 - fy); h[c + E] += amt * (1 - fx) * fy; h[c + E + 1] += amt * fx * fy;
      } else {
        const amt = Math.min((cap - sed) * erode, -dh);
        for (const [i, j, w] of brush) h[c + j * E + i] -= amt * w;
        sed += amt;
      }
      speed = Math.sqrt(Math.max(speed * speed + dh * grav, 0)); water *= 1 - evap;
    }
  }
  const delta = new Float32Array(E * E);
  for (let i = 0; i < delta.length; i++) delta[i] = (h[i] - H0[i] * HS) / HS;
  return delta;
}
async function dropletsLand(land, st, size, label) {
  $('status').textContent = 'eroding...';
  const res = land.res, E = Math.min(512, res), t0 = performance.now();
  // the land at the erosion grid (bilinear, cell centres) is the only read-back; the change comes back as a small texture added on the GPU
  const d = cpass('down', { uSrc: land.tex }, () => {}, E), H0 = readBack(d, E);
  gl.deleteTexture(d.t);
  const delta = await work('droplets', [H0, E, st]);
  const dt = tex(E, E, delta, gl.R32F, gl.RED, gl.FLOAT), r = cpass('addDelta', { uSrc: land.tex, uB: dt }, () => {}, res);
  gl.deleteTexture(dt);
  let ds = 0; for (const v of delta) ds += v * v;
  window.__droplets = { ms: Math.round(performance.now() - t0), E, res, rmsChange: +Math.sqrt(ds / delta.length).toFixed(4) };
  return finish({ tex: r.t, res, fb: r.fb }, false, label, { keep: true });
}
async function sourceLand(st, size, X, ctx) {
  const d = OPS[st.op];
  if (d.cpu === 'dla') return dlaLand(st, size, X);
  if (ctx.raw && (st.op === 'cone' || st.op === 'island')) st = { ...st, distance: 0, angle: 0 }; // a scatter copy is centred; the stamp places it
  const raw = await bake(d, { size, seed: st.seed ?? 0, p: vals(d.params, st), cap: X.cap });
  // sources whose values say how tall they are keep those heights (a cone of height 0.5 is half as tall as one of
  // height 1); sources in arbitrary units (noise, cells, dla) are scaled to 0..1
  if (st.op === 'flat' || st.op === 'cone' || st.op === 'island') return finish(raw, false, 'source ' + st.op, { keep: true });
  return finish(raw, st.op === 'noise' && st.damping > 0, 'source ' + st.op);
}
// union: fold the members into the land so far with the two-land mix pass (max, min, a weighted sum; mean is a running mean)
async function unionLand(land, st, size, X, label, ctx) {
  const mode = { max: 3, min: 9, sum: 10, mean: 10 }[st.how];
  let acc = land;
  for (let i = 0; i < st.lands.length; i++) {
    const other = await landOf(st.lands[i], size, X, { salt: ctx.salt, raw: false }), res = Math.max(acc.res, other.res);
    const P4 = st.how === 'sum' ? [1, 1, 0, 0] : st.how === 'mean' ? [(i + 1) / (i + 2), 1 / (i + 2), 0, 0] : [st.softness, 0, 0, 0];
    const out = cpass('mix', { uA: acc.tex, uB: other.tex, uBA: acc.tex, uBB: acc.tex }, (U) => { gl.uniform1i(U('uMode'), mode); gl.uniform4f(U('uP'), ...P4); }, res);
    const next = { tex: out.t, res, fb: out.fb };
    if (acc !== land) { gl.deleteFramebuffer(acc.fb); gl.deleteTexture(acc.tex); }
    acc = next;
  }
  return finish(acc, false, label, { keep: true }); // a union keeps its members' heights: a lower cone stays lower
}
// round: stride keeps the lattice at most 25x25; the same lattice serves both passes, so it is a true opening (never raises, idempotent)
function roundLand(land, st, size, label) {
  const R = Math.max(1, (st.radius * land.res) / 2), stride = Math.max(1, Math.round(R / 12)), pxW = (size / land.res) / (config.height / 1000); // world per texel / drawn height per unit
  const set = (pass) => (U) => { gl.uniform1f(U('uR'), R); gl.uniform1f(U('uStride'), stride); gl.uniform1f(U('uPxW'), pxW); gl.uniform1f(U('uAmount'), st.amount); gl.uniform1i(U('uPass'), pass); };
  const e = cpass('round', { uSrc: land.tex, uOrig: land.tex }, set(0), land.res);
  const o = cpass('round', { uSrc: e.t, uOrig: land.tex }, set(1), land.res);
  gl.deleteFramebuffer(e.fb); gl.deleteTexture(e.t);
  return finish({ tex: o.t, res: land.res, fb: o.fb }, false, label, { keep: true });
}
// gullies: our own filter (gullies.glsl); slopes are read as thermal does (tan of the angle = height per land fraction * range / size)
async function gulliesProg() { return (cprogs.gullies ??= program(FULL_VS, PRELUDE + (await text('gullies.glsl')), 'combine gullies')); }
function gulliesLand(_prog, land, st, size, label) {
  const p = vals(OPS.gullies.params, st);
  const r = cpass('gullies', { uSrc: land.tex }, (U) => { gl.uniform1fv(U('uV'), [...p, 0, 0]); gl.uniform1f(U('uSeed'), st.seed ?? 0); gl.uniform1f(U('uSlope'), (WORLD.hi - WORLD.lo) / size); }, land.res);
  return finish({ tex: r.t, res: land.res, fb: r.fb }, false, label, { keep: true });
}
async function stepLand(land, st, size, X, label, ctx) {
  const d = OPS[st.op];
  if (d.group === 'filter') {
    if (d.src) return finish(await bake(d, { size, seed: st.seed ?? 0, p: vals(d.params, st), scale: d.scaleParam ? st[d.scaleParam] : 1, cap: X.cap }, land.tex), false, label, { match: land });
    if (d.own === 'gullies') return gulliesLand(await gulliesProg(), land, st, size, label);
    if (st.op === 'round') return roundLand(land, st, size, label);
    if (st.op === 'thermal') return thermalLand(land, st, size, label);
    if (d.cpu === 'droplets') return dropletsLand(land, st, size, label);
    if (st.op === 'blur' || st.op === 'sharpen') {
      const sigma = Math.max(0.5, (st.radius * land.res) / 2), b = blurFull(land.tex, sigma, land.res);
      if (st.op === 'blur') return finish({ tex: b.t, res: land.res, fb: b.fb }, false, label, { keep: true });
      const r = cpass('sharpen', { uSrc: land.tex, uB: b.t }, (U) => gl.uniform1f(U('uAmount'), st.amount), land.res);
      gl.deleteFramebuffer(b.fb); gl.deleteTexture(b.t);
      return finish({ tex: r.t, res: land.res, fb: r.fb }, false, label, { keep: true });
    }
    const p = vals(d.params, st), r = cpass(d.own, { uSrc: land.tex }, (U) => gl.uniform3f(U('uP'), p[0], p[1], 0), land.res);
    return finish({ tex: r.t, res: land.res, fb: r.fb }, false, label, { keep: true });
  }
  if (d.multi) return unionLand(land, st, size, X, label, ctx);
  if (st.op === 'scatter') return scatterLand(land, st, size, X, label, ctx);
  const other = await landOf(st.with, size, X, { salt: ctx.salt, raw: false });
  const res = Math.max(land.res, other.res), tmp = [];
  let bA = land.tex, bB = other.tex;
  if (st.op === 'detail') { // cutoff is in L: a blur of sigma cutoff * (texels per L)
    bA = blurOf(land.tex, (st.cutoff * land.res) / 2, land.res); bB = blurOf(other.tex, (st.cutoff * other.res) / 2, other.res); tmp.push(bA, bB);
  } else if (st.op === 'replace') { bA = blurOf(land.tex, (0.03 * land.res) / size, land.res); tmp.push(bA);
  } else if (st.op === 'mask') { bA = blurOf(land.tex, (0.05 * land.res) / size, land.res); tmp.push(bA); }
  const P4 = {
    blend: [st.weight, 0, 0, 0], detail: [0, st.strength, 0, 0], regions: [st.cell / 2, st.balance, st.softness, st.seed ?? 0],
    multiply: [st.strength, 0, 0, 0], carve: [st.depth, 0, 0, 0], replace: [vals(d.params, st)[0], st.threshold, st.softness, size], mask: [st.strength, 0, 0, 0], warp: [st.strength, 0, 0, 0],
  }[st.op];
  const out = cpass('mix', { uA: land.tex, uB: other.tex, uBA: bA, uBB: bB }, (U) => { gl.uniform1i(U('uMode'), d.mode); gl.uniform4f(U('uP'), ...P4); }, res);
  const raw = { tex: out.t, res, fb: out.fb };
  for (const t of tmp) gl.deleteTexture(t);
  return finish(raw, false, label);
}
// the value u (0..1) takes in a range: a distance range is a ring, so it is drawn by area; an angle range runs counter-clockwise from a to b
function drawIn(q, a, b, u) {
  if (q.polar === 'ring') return Math.sqrt(a * a + u * (b * b - a * a));
  const v = q.polar === 'sector' ? (a + u * (b >= a ? b - a : b + 360 - a)) % 360 : a + u * (b - a);
  return q.step >= 1 && !q.polar ? Math.round(v) : v;
}
// ranges: a [min, max] value is drawn from the step's own seed (and, inside a scatter copy, the copy's salt)
function resolveStep(st, salt, idx) {
  const ps = stepParams(st).filter((q) => !q.options && isRange(st[q.n]) && !(st.op === 'scatter' && q.n === 'spacing')); // a scatter's spacing range is drawn per centre
  if (!ps.length) return st;
  ps.sort((p, q) => !!p.polar - !!q.polar); // the placing values draw last, so the others draw as they always did
  const rnd = rngOf((st.seed ?? 0) * 1000003 + salt * 7919 + idx * 131 + 17), out = { ...st };
  for (const q of ps) { const [a, b] = st[q.n]; out[q.n] = drawIn(q, a, b, rnd()); }
  return out;
}
// scatter: the centres that fit the other land's distance and angle ranges at the spacing (metres; a range gives each centre its own; no distance range: the whole land),
// then a copy of the `with` land (8 variants, ranges drawn per variant) stamped at each, one pass per copy.
// The centres are laid in the world's own square cells (as wide as the widest spacing), the nearest the middle first, each cell drawn from its own seed and accepted
// when clear of the centres already laid; so a bigger land only adds cells beyond the ones it had, and every centre stays where it was.
const SCATTER_CAP = 400;
async function scatterLand(land, st, size, X, label, ctx) {
  const res = land.res, Lm = (size * DEMO) / 2, seed = (st.seed ?? 0) * 1000003 + ctx.salt * 7919 + 99;
  const [s0, s1] = isRange(st.spacing) ? st.spacing : [st.spacing, st.spacing], cs = Math.max(s0, s1);
  const kid = st.with[0], place = (n, whole) => { const v = kid[n]; return isRange(v) ? v : typeof v === 'number' ? [v, v] : whole; }; // a number is one place; a range a region
  const rKid = isRange(kid.radius) ? Math.max(...kid.radius) : typeof kid.radius === 'number' ? kid.radius : 0; // the whole land, inset so no copy is cut by the rim
  const [d0, d1] = place('distance', [0, Math.max(0, Lm - rKid)]).map((v) => Math.min(v, Lm)), [a0, a1] = place('angle', [0, 360]), span = a1 >= a0 ? a1 - a0 : a1 + 360 - a0, e = st.evenness, give = Math.round(5 + 295 * e);
  const need = 0.4 + 0.6 * e, slack = d1 - d0 < 1e-6 ? cs / 2 : 0; // evenness 0 lets centres crowd to 0.4 of the spacing, 1 holds the full spacing
  const reach = Math.ceil((d1 + slack) / cs) + 1, cells = [];
  for (let j = -reach; j <= reach; j++) for (let i = -reach; i <= reach; i++) cells.push([i, j, i * i + j * j]);
  cells.sort((p, q) => p[2] - q[2] || p[1] - q[1] || p[0] - q[0]);
  const pts = [], sp = [], vsel = [];
  let capped = false;
  for (const [ci, cj] of cells) {
    if (pts.length >= SCATTER_CAP) { capped = true; break; }
    const rnd = rngOf(seed + ci * 73856093 + cj * 19349663);
    let fails = 0;
    for (let t = 0; t < give * 4 + 10 && fails < give; t++) {
      const x = (ci + rnd()) * cs, z = (cj + rnd()) * cs, w = s0 + rnd() * (s1 - s0), pick = rnd(), r = Math.hypot(x, z);
      if (r < d0 - slack || r > d1 + slack) continue;
      if (span < 360 && ((((Math.atan2(z, x) * 180) / Math.PI - a0) % 360) + 360) % 360 > span) continue;
      let ok = true;
      for (let i = 0; i < pts.length && ok; i++) { const m = need * (w + sp[i]) / 2; ok = (x - pts[i][0]) ** 2 + (z - pts[i][1]) ** 2 >= m * m; }
      if (ok) { pts.push([x, z]); sp.push(w); vsel.push(pick); fails = 0; } else fails++;
    }
  }
  window.__scatterN = pts.length;
  const nV = 8, vars = [];
  for (let v = 0; v < nV; v++) vars.push(await landOf(st.with, size, X, { salt: ctx.salt * 16 + v + 1, raw: true }));
  let acc = land;
  for (const [pi, p] of pts.entries()) {
    const v = vars[Math.floor(vsel[pi] * nV)];
    const out = cpass('stamp', { uA: acc.tex, uB: v.tex }, (U) => {
      gl.uniform2f(U('uOff'), Math.round((p[0] / Lm / 2) * v.res), Math.round((p[1] / Lm / 2) * v.res)); gl.uniform1f(U('uVRes'), v.res); gl.uniform1f(U('uBase'), v.lo);
      gl.uniform1i(U('uMode'), st.how === 'sum' ? 1 : 0); gl.uniform1f(U('uK'), st.softness);
    }, res);
    if (acc !== land) { gl.deleteFramebuffer(acc.fb); gl.deleteTexture(acc.tex); }
    acc = { tex: out.t, res, fb: out.fb };
  }
  const out = finish(acc, false, label);
  if (capped) out.note = `scatter: capped at ${SCATTER_CAP} copies (raise spacing or narrow the distance)`;
  return out;
}
// a step as the pipeline reads it: lengths in metres become fractions of the land's radius (size is in DEMO units), depths a fraction of the land's relief
function toL(st, size) {
  const d = OPS[st.op], Lm = (size * DEMO) / 2;
  if (st.op === 'scatter') return st;
  const o = { ...st };
  for (const q of d.params) if (q.m || q.depth) { const k = q.depth ? 1 / (0.18 * config.height) : 1 / Lm; if (typeof o[q.n] === 'number' && !(q.n === 'distance' && q.polar === undefined)) o[q.n] = o[q.n] * k; }
  return o;
}
async function landOf(list, size, X, ctx = { salt: 0, raw: false }) {
  const keyOf = (k) => JSON.stringify([size, X.cap, list.some((s) => s.op === 'round' || s.op === 'gullies' || s.op === 'carve') ? config.height : 0, ctx.salt, ctx.raw, list.slice(0, k)]);
  const get = async (k, make) => {
    const key = keyOf(k);
    let l = X.cache.get(key);
    if (l) X.cache.delete(key); else l = await make();
    X.cache.set(key, l); X.used.add(key);
    if (l.note) problems.built.add(l.note);
    return l;
  };
  let land = await get(1, () => sourceLand(toL(resolveStep(list[0], ctx.salt, 0), size), size, X, ctx));
  for (let k = 2; k <= list.length; k++) {
    const prev = land, s = toL(resolveStep(list[k - 1], ctx.salt, k - 1), size);
    if (s.off) continue; // a step that is off passes the land through unchanged
    land = await get(k, () => stepLand(prev, s, size, X, 'step ' + k + ' ' + s.op, ctx));
  }
  return land;
}
// the land to show: a lone damped noise (Elevated-style) keeps its own look (its display curve in the mesh shader); every other land is mapped to the common range
async function buildFinal(c, X) {
  const land = await landOf(c.land, c.size / DEMO, X);
  if (c.land.length === 1 && c.land[0].op === 'noise' && c.land[0].damping > 0) return { b: land, post: [1, 0, 1, 0] };
  const key = 'W' + JSON.stringify([c.size, X.cap, c.land]);
  let w = X.cache.get(key);
  if (w) X.cache.delete(key);
  else {
    const r = cpass('world', { uSrc: land.tex }, (U) => gl.uniform2f(U('uWorld'), WORLD.lo, WORLD.hi), land.res);
    gl.deleteFramebuffer(r.fb);
    const sp = WORLD.hi - WORLD.lo, m = (v) => WORLD.lo + v * sp;
    w = lazyLand(r.t, land.res, m(land.lo), m(land.hi));
  }
  X.cache.set(key, w); X.used.add(key);
  return { b: w, post: [0, 0, 1, 0] };
}
const GX = { cache: new Map(), used: new Set(), cap: Infinity };
function trim(X, trash, cap = 8) {
  for (const [k, l] of X.cache) { if (X.cache.size <= cap) break; if (!X.used.has(k)) { X.cache.delete(k); trash.push(l); } }
}
function freeAll(X) { for (const l of X.cache.values()) dropLand(l); X.cache.clear(); }

// the view as the config keeps it
function snapshot() {
  const r = (x) => +x.toFixed(3), deg = (x) => +((x * 180) / Math.PI).toFixed(2);
  const camera = pov === 'walk' ? { mode: 'walk', spot, yaw: deg(view.yaw), pitch: deg(view.pitch) } : { mode: 'orbit', yaw: deg(orbit.yaw), pitch: deg(orbit.pitch), distance: Math.round(orbit.dist) };
  return { version: 3, land: config.land, sea: config.sea, height: config.height, haze: config.haze, sky: config.sky, size: config.size, camera };
}
let hashTimer = 0;
function scheduleHash() {
  clearTimeout(hashTimer);
  hashTimer = setTimeout(() => { try { history.replaceState(null, '', '#c=' + encodeURIComponent(JSON.stringify(snapshot()))); } catch {} }, 300);
}

async function build(live = false) {
  const c = structuredClone(config);
  const keepSpot = live ? spot : c.camera.mode === 'walk' ? c.camera.spot : 1;
  if (!live) { $('status').textContent = 'baking ' + nameOf(c) + '...'; await new Promise((r) => setTimeout(r, 20)); }
  const trash = [];
  GX.used = new Set(); GX.cap = resCap; problems.built = new Set();
  const { b, post } = await buildFinal(c, GX);
  trim(GX, trash);
  const R = b.Sres, mid = Math.floor(R / 2);
  let h = b.S[mid * R + mid];
  if (post[0]) {
    const v = Math.min(1.12, Math.max(0, (h - post[1]) / (post[2] - post[1])));
    h = (v ** 1.4 - 0.35) * 0.4;
  }
  const centreH = h;
  if (!live) eye = [0, h * c.height + EYE, 0];
  const hs = c.height;
  cur = { b, post, size: c.size, hs };
  $('status').textContent = ''; showNotes();
  const lo = b.lo, hi = b.hi;
  cur.base = (post[0] ? -0.18 : lo - 0.08 * (hi - lo)) * hs;
  cur.top = (post[0] ? (1.12 ** 1.4 - 0.35) * 0.4 : hi) * hs;
  const tw = (v) => (post[0] ? (Math.min(1.12, Math.max(0, (v - post[1]) / (post[2] - post[1]))) ** 1.4 - 0.35) * 0.4 : v);
  Object.assign(cur, { lo, hi, centreH, drawnLo: tw(lo) * hs, drawnHi: tw(hi) * hs });
  if (!live) {
    const cm = c.camera, w = cm.mode === 'walk';
    const rad = (x) => (x * Math.PI) / 180;
    pov = cm.mode; view.yaw = w ? rad(cm.yaw) : 0; view.pitch = w ? rad(cm.pitch) : 0.05;
    fit();
    orbit.yaw = w ? 0.6 : rad(cm.yaw); orbit.pitch = w ? 0.55 : rad(cm.pitch);
    if (cm.distance != null) orbit.dist = cm.distance;
    povLabel(); updateBar();
  } else if (needFit) {
    const full = needFit === 'full'; needFit = false;
    if (full) fit(); else glideOrbit();
  }
  applyWater(keepSpot, live); // a live change glides to the new place; a new config starts at its place (default: the nearest water, or the centre if none)
  for (const t of trash) dropLand(t);
  window.__ready = c.land[0].op + ':' + c.land.length;
  frame();
}
// builds one at a time, the latest config winning; `fresh` also resets the camera and eye to the config's view
let needFit = false, building = false, again = false, againFresh = false, queuedBake = false, lastError = null;
function showNotes() { const bn = document.getElementById('bnotes'); if (bn) bn.replaceChildren(...[...problems.notes, ...problems.built].map((n) => el('div', 'help warn', 'note: ' + n))); }
async function rebuild(fresh = false) {
  if (building) { again = true; againFresh ||= fresh; return; }
  building = true;
  try {
    let f = fresh;
    do { again = false; const ff = f || againFresh; againFresh = false; f = false; if (ff) resCap = Infinity; await build(!ff); } while (again);
  } catch (e) {
    lastError = String(e);
    $('status').textContent = lastError;
    window.__ready = 'error: ' + e;
  } finally { building = false; }
}
// while a land edit is under the pointer the changed step and those above it rebuild at a lower resolution; the full one follows 150 ms after the last change
let resCap = Infinity, refineTimer = 0, lastInteract = 0;
const LIVE_RES = 768;
function changed(coarse = true) {
  scheduleHash();
  lastInteract = performance.now();
  if (coarse) {
    resCap = LIVE_RES;
    clearTimeout(refineTimer);
    refineTimer = setTimeout(() => { resCap = Infinity; rebuild(false); }, 150);
  }
  if (queuedBake) return;
  queuedBake = true;
  requestAnimationFrame(() => { queuedBake = false; rebuild(false); });
}
for (const ev of ['pointerdown', 'pointermove', 'input', 'wheel', 'keydown']) addEventListener(ev, () => { lastInteract = performance.now(); }, true);

// ---- the interface: a slim bar, an editor drawer, two pickers ----
function mk(tag, css, text) { const e = document.createElement(tag); if (css) e.style.cssText = css; if (text != null) e.textContent = text; return e; }
function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
const bar = $('bar'), drawer = $('drawer'), hint = $('hint');
{ // the sky row, bottom left: time (hours), the weather preset, and the weather in the library's own words
  const row = el('div', 'glass'); row.id = 'skybar';
  const tl = el('label', '', 'time'), t = document.createElement('input'), tv = el('output', '', '');
  t.type = 'range'; t.min = 0; t.max = 24; t.step = 0.25;
  const wl = el('label', '', 'weather'), w = document.createElement('select');
  for (const id of [...WEATHERS, 'custom']) { const o = el('option', '', id); o.value = id; w.append(o); }
  const wx = el('div', 'wx'), ctl = {};
  const slider = (label, key, lo, hi, step) => { const l = el('label', '', label), i = document.createElement('input'); i.type = 'range'; i.min = lo; i.max = hi; i.step = step; ctl[key] = i; wx.append(l, i); return i; };
  slider('clouds', 'cloudCover', 0, 1, 0.01); slider('precipitation mm/h', 'precipitation', 0, 50, 0.5);
  const ty = document.createElement('select'); for (const id of ['rain', 'snow']) { const o = el('option', '', id); o.value = id; ty.append(o); } wx.append(ty);
  slider('wind m/s', 'windSpeed', 0, 30, 0.5); slider('visibility km', 'visibility', 0.3, 45, 0.1);
  const valuesOf = () => { // the weather's values: an object's own, or a preset's
    const wv = config.sky.weather, p = typeof wv === 'object' ? wv : window.__atmo?.WEATHER_PRESETS?.[wv] ?? {};
    return { cloudCover: p.cloudCover ?? 0.5, precipitation: p.precipitation ?? 0, precipitationType: p.precipitationType ?? 'rain', windSpeed: p.windSpeed ?? 2, visibility: p.visibility ?? 30, thunder: p.thunder ?? 0 };
  };
  const sync = () => {
    t.value = config.sky.time; tv.textContent = config.sky.time.toFixed(2).replace(/\.?0+$/, '') + ' h';
    w.value = typeof config.sky.weather === 'string' ? config.sky.weather : 'custom';
    const v = valuesOf(); for (const k of Object.keys(ctl)) ctl[k].value = v[k]; ty.value = v.precipitationType;
  };
  const moved = () => { // a slider moved: the weather is now an object, from every slider's value
    const v = valuesOf(), o = { ...v, thunder: v.thunder };
    for (const k of Object.keys(ctl)) o[k] = +ctl[k].value; o.precipitationType = ty.value;
    config.sky.weather = validWeather(o, [], []); window.__skyChanged(); scheduleHash();
  };
  for (const i of Object.values(ctl)) i.oninput = moved; ty.onchange = moved;
  t.oninput = () => { config.sky.time = +t.value; window.__skyChanged(); scheduleHash(); };
  w.onchange = () => { if (w.value === 'custom') return sync(); config.sky.weather = w.value; window.__skyChanged(); scheduleHash(); };
  window.__syncSky = sync; sync();
  row.append(tl, t, tv, wl, w, wx);
  document.body.append(row);
}
const tmplB = el('button', 'btn name');
tmplB.onclick = () => openGallery();
const seg = el('div', 'seg');
// view icons: from above (a block of land seen from over it), then first person (an eye); the place menu sits
// joined to the first-person icon and shows only in first person
const ICONS = {
  orbit: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M3 9l9-5 9 5-9 5-9-5z"/><path d="M3 9v6l9 5 9-5V9"/><path d="M8 9.5l2.5-2 2 1.5 3-2.5"/></svg>',
  walk: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="2.8"/></svg>',
};
const firstGrp = el('div', 'grp'); // the eye and the place menu are one segment
const povBtns = [['orbit', 'orbit'], ['walk', 'walk']].map(([id, t]) => {
  const b = el('button', 'icon'); b.innerHTML = ICONS[id]; b.title = t; b.setAttribute('aria-label', t); b.onclick = () => setPov(id);
  if (id === 'walk') { firstGrp.append(b); seg.append(firstGrp); } else seg.append(b);
  return [id, b];
});
let dragged = false;
function povLabel() { povBtns.forEach(([id, b]) => b.classList.toggle('on', id === pov)); firstGrp.classList.toggle('on', pov === 'walk'); hint.textContent = pov === 'orbit' ? 'drag to turn the land' : 'drag to look around'; }
function setPov(id) { if (pov === id) return; pov = id; if (pov === 'orbit') fit(); povLabel(); showSpots(); draw(); scheduleHash(); }
const placeSel = el('select', 'sel');
placeSel.title = 'where to stand';
placeSel.onchange = () => { spot = +placeSel.value; moveEye(cur.spots[spot].eye, true); scheduleHash(); };
const editB = el('button', 'btn', 'edit');
editB.onclick = () => toggleDrawer();
firstGrp.append(placeSel);
// zoom to fit: frame the whole land (from above), or stand back to the centre's view in first person
const fitB = el('button', 'btn icon');
fitB.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/></svg>';
fitB.title = 'zoom to fit (or double-click the land)'; fitB.setAttribute('aria-label', 'zoom to fit');
fitB.onclick = () => { if (pov !== 'orbit') setPov('orbit'); fit(); draw(); scheduleHash(); };
bar.append(tmplB, seg, fitB, editB);
function toggleDrawer(open = !document.body.classList.contains('edit')) { document.body.classList.toggle('edit', open); editB.classList.toggle('on', open); }
function templateName() {
  const k = JSON.stringify({ ...config, camera: undefined, size: undefined });
  return TEMPLATES.find((t) => JSON.stringify({ ...complete(t.config), camera: undefined, size: undefined }) === k)?.name ?? null;
}
function updateBar() {
  tmplB.textContent = '';
  tmplB.append(el('span', 'nm', templateName() ?? 'custom config'), el('span', 'car', '▾'));
  tmplB.title = nameOf(config);
}
function copyConfig(btn) {
  if (!cur) return;
  const t = debugText(), done = () => { btn.innerHTML = ICON_CHECK; setTimeout(() => { btn.innerHTML = ICON_COPY; }, 1000); };
  if (navigator.clipboard?.writeText) navigator.clipboard.writeText(t).then(done, openDebug); else openDebug();
}

// custom range: label | slider (min and max faint at its ends) | value
function sliderRow(q, get, set, toggle) {
  const row = el('div', 'row'), box = el('div'), dec = (String(q.step).split('.')[1] || '').length, f = (v) => (+v).toFixed(dec);
  const out = el('output', '', ''), sc = el('div', 'scale'), lab = el('label', '', q.label);
  sc.append(el('span', '', f(q.min)), el('span', '', f(q.max)));
  const mk = () => { const r = document.createElement('input'); r.type = 'range'; r.min = q.min; r.max = q.max; r.step = q.step; return r; };
  const pc = (v) => ((v - q.min) / (q.max - q.min)) * 100 + '%';
  let sync;
  if (isRange(get())) { // two thumbs: the value is drawn between them, per the step's seed
    const wrap = el('div', 'dual'), a = mk(), b = mk();
    wrap.append(a, b);
    sync = () => {
      const [lo, hi] = get(); a.value = lo; b.value = hi; out.textContent = `${f(lo)}–${f(hi)}`;
      wrap.style.setProperty('--a', pc(lo)); wrap.style.setProperty('--b', pc(hi));
    };
    a.oninput = () => { set([Math.min(+a.value, +b.value), Math.max(+a.value, +b.value)]); sync(); };
    b.oninput = a.oninput;
    box.append(wrap, sc);
  } else {
    const r = mk();
    sync = () => { r.value = get(); out.textContent = f(get()); r.style.setProperty('--p', pc(get())); };
    r.oninput = () => { set(+r.value); sync(); };
    box.append(r, sc);
  }
  sync();
  if (toggle) {
    const t = el('button', 'rtog' + (isRange(get()) ? ' on' : ''), '↔'); t.title = isRange(get()) ? 'back to one value' : 'make this a random range'; t.setAttribute('aria-label', t.title);
    t.onclick = toggle; lab.append(t);
  }
  row.append(lab, box, out);
  return { row, sync };
}
let waterSync = () => {};
function syncWater() { waterSync(); }
const pv = el('div'); pv.id = 'pv';
const pvImg = el('img'), pvTxt = el('div');
pv.append(pvImg, pvTxt);
document.body.append(pv);

function modal(title) {
  const ov = el('div', 'ov'), box = el('div', 'mbox'), h = el('div', 'mhead'), grid = el('div', 'grid');
  const x = el('button', 'ico', '✕'); x.title = 'close'; x.setAttribute('aria-label', 'close');
  const close = () => { pv.style.display = 'none'; ov.remove(); removeEventListener('keydown', key); };
  const key = (e) => { if (e.key === 'Escape') close(); };
  x.onclick = close; ov.onclick = (e) => { if (e.target === ov) close(); };
  addEventListener('keydown', key);
  h.append(el('h2', '', title), x);
  box.append(h, grid); ov.append(box); document.body.append(ov);
  return { grid, close };
}

// thumbnails: our own render, made one at a time in the background, cached by the config's JSON; <img>s wait on them by key
const thumbs = new Map(), thumbImgs = new Map();
const thumbKey = (cfg) => 'mtn-tpl6-' + JSON.stringify({ ...complete(cfg), camera: undefined });
const tplKey = (t) => thumbKey(t.config);
// an op's thumbnail: a source alone; a filter or merge on an Elevated-style land (a merge with its default `with`)
const ELEV_NOISE = { op: 'noise', type: 'gradient', scale: 0.278, octaves: 7, gain: 0.5, damping: 1 };
const opThumb = (d) => ({ version: 3, size: 3000, height: 1000, land: d.group === 'source' ? [{ op: d.op }] : [ELEV_NOISE, { op: d.op, ...(d.multi ? { lands: [DEFAULT_WITH] } : d.group === 'merge' ? { with: DEFAULT_WITH } : {}) }], sea: 0.3 });
function bindThumb(im, cfg) {
  const key = thumbKey(cfg), u = thumbs.get(key);
  if (u) im.src = u; else { if (!thumbImgs.has(key)) thumbImgs.set(key, new Set()); thumbImgs.get(key).add(im); }
}
function setThumb(key, url) { thumbs.set(key, url); for (const im of thumbImgs.get(key) ?? []) im.src = url; thumbImgs.delete(key); }
// ---- the step catalog: lives in the drawer column; the land stays visible and highlighting a step tries it on the real land ----
const tryTag = el('div'); tryTag.id = 'trying'; document.body.append(tryTag);
const valueLine = (q) => q.options ? `${q.label}: ${q.options.join(' / ')} (default ${q.def})` : `${q.label}: default ${q.def}, range ${q.min} to ${q.max}`;
// `list` is the land the step belongs to; k the step to replace, or undefined to append one
function openCatalog(groups, current, list, k) {
  const replacing = k !== undefined, st = replacing ? list[k] : null, saved = replacing ? structuredClone(st) : null;
  let tried = false, hi = null, timer = 0, tab = groups.includes(OPS[current]?.group) ? OPS[current].group : groups[0], query = '', shown = [];
  const root = el('div', 'cat');
  const hd = el('div', 'dhead'), x = el('button', 'ico', '✕'); x.title = 'cancel'; x.setAttribute('aria-label', 'cancel');
  const acts = el('div', 'acts'); acts.append(x);
  hd.append(el('h2', '', replacing ? `Change step ${k + 1}` : 'Add a step'), acts);
  const search = el('input', 'csearch'); search.type = 'search'; search.placeholder = 'search steps'; search.setAttribute('aria-label', 'search steps');
  const tabs = el('div', 'ctabs'), body = el('div', 'cbody'), listEl = el('div', 'clist'), det = el('div', 'cdet');
  body.append(listEl, det); root.append(hd, search, tabs, body);
  const undo = () => { if (!tried) return false; if (replacing) replaceStep(st, structuredClone(saved)); else list.pop(); tried = false; return true; };
  const rebuildAt = (cap) => { resCap = cap; clearTimeout(refineTimer); rebuild(false); };
  const applyTry = (op) => {
    if (replacing && op === current) { if (undo()) rebuildAt(Infinity); tryTag.style.display = 'none'; return; }
    undo();
    const next = newStep(op, replacing ? saved.seed : undefined);
    if (replacing) replaceStep(st, next); else list.push(next);
    tried = true; tryTag.textContent = 'trying: ' + OPS[op].name; tryTag.style.display = 'block';
    rebuildAt(LIVE_RES);
  };
  const end = (op) => {
    clearTimeout(timer); removeEventListener('keydown', key, true); tryTag.style.display = 'none';
    document.body.classList.remove('catalog');
    const was = undo();
    if (op) edit(() => { if (replacing) replaceStep(st, newStep(op, st.seed)); else list.push(newStep(op)); })();
    else { if (was) rebuildAt(Infinity); renderPanel(); }
  };
  const key = (e) => { if (e.key === 'Escape') { e.preventDefault(); end(null); } };
  addEventListener('keydown', key, true);
  x.onclick = () => end(null);
  function detail(d) {
    det.innerHTML = '';
    const im = el('img', 'big'); im.alt = ''; im.style.aspectRatio = '2'; bindThumb(im, opThumb(d));
    det.append(im, el('h3', 'dn', d.name), el('div', 'help', GROUP_NAMES[d.group].slice(0, -1) + ' · ' + d.help));
    const vals = el('div', 'vals');
    for (const q of d.params ?? []) vals.append(el('div', '', valueLine(q)));
    if (d.seeded) vals.append(el('div', '', 'seed: a number that moves the random choices'));
    det.append(el('div', 'vh', 'Values'), vals);
    const use = el('button', 'btn use', 'use ' + d.name); use.onclick = () => end(d.op);
    det.append(use);
  }
  function setHi(op, now) {
    hi = op;
    for (const b of listEl.children) b.classList.toggle('hi', b.dataset.op === op);
    detail(OPS[op]);
    clearTimeout(timer);
    if (now) applyTry(op); else timer = setTimeout(() => applyTry(op), 120);
  }
  function fill() {
    listEl.innerHTML = ''; shown = [];
    const q = query.trim().toLowerCase();
    for (const d of Object.values(OPS)) {
      if (d.group !== tab || !groups.includes(d.group)) continue;
      if (q && !(d.name + ' ' + d.help).toLowerCase().includes(q)) continue;
      shown.push(d.op);
      const b = el('div', 'item' + (d.op === current ? ' cur' : '') + (d.op === hi ? ' hi' : '')); b.dataset.op = d.op; b.setAttribute('role', 'button');
      const im = el('img'); im.alt = ''; im.draggable = false; bindThumb(im, opThumb(d));
      const tx = el('div', 'tx'); tx.append(el('div', 'nm', d.name), el('div', 'one', d.help));
      b.append(im, tx);
      let wasHi = false;
      b.onmouseenter = () => { if (hi !== d.op) setHi(d.op); };
      b.onpointerdown = () => { wasHi = hi === d.op; };
      b.onclick = (e) => { if (e.pointerType !== 'touch' || wasHi) end(d.op); else setHi(d.op, true); };
      listEl.append(b);
    }
    if (!shown.length) listEl.append(el('div', 'help', 'no step matches'));
  }
  function move(by) {
    if (!shown.length) return;
    const i = shown.indexOf(hi), n = shown[(i < 0 ? (by > 0 ? 0 : shown.length - 1) : (i + by + shown.length) % shown.length)];
    setHi(n); listEl.querySelector('[data-op="' + n + '"]')?.scrollIntoView({ block: 'nearest' });
  }
  search.oninput = () => { query = search.value; fill(); if (shown.length && !shown.includes(hi)) setHi(shown[0]); };
  search.onkeydown = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); move(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
    else if (e.key === 'Enter') { e.preventDefault(); if (hi) end(hi); }
  };
  function drawTabs() {
    tabs.innerHTML = '';
    for (const g of groups) {
      const b = el('button', 'tab' + (g === tab ? ' on' : ''), GROUP_NAMES[g]);
      b.onclick = () => { tab = g; drawTabs(); fill(); if (shown.length && !shown.includes(hi)) setHi(shown[0]); search.focus(); };
      tabs.append(b);
    }
  }
  drawTabs(); fill();
  drawer.innerHTML = ''; drawer.append(root);
  document.body.classList.add('catalog');
  detail(OPS[shown.includes(current) ? current : shown[0]]);
  search.focus();
}
function openGallery() {
  const m = modal('Templates'), here = templateName();
  TEMPLATES.forEach((t) => {
    const tile = el('div', 'tile' + (t.name === here ? ' on' : '')); tile.tabIndex = 0; tile.setAttribute('role', 'button');
    const im = el('img', 'pic'); im.alt = ''; im.draggable = false; im.style.aspectRatio = '2';
    bindThumb(im, t.config);
    tile.append(im, el('div', 'nm', t.name));
    const pick = () => { m.close(); setConfig({ ...t.config, size: config.size, haze: config.haze, sky: config.sky }); /* size, haze and sky are the viewer's, not the template's */ renderPanel(); syncWater(); rebuild(true); scheduleHash(); };
    tile.onclick = pick; tile.onkeydown = (e) => { if (e.key === 'Enter') pick(); };
    m.grid.append(tile);
  });
}

async function renderPreview(cfg) {
  const c = complete(cfg), trash = [], X = { cache: new Map(), used: new Set(), cap: Infinity };
  const { b, post } = await buildFinal(c, X);
  const lo = b.lo, hi = b.hi;
  const hs = c.height;
  const info = { b, post, size: c.size, hs, lo, hi, base: (post[0] ? -0.18 : lo - 0.08 * (hi - lo)) * hs, top: (post[0] ? (1.12 ** 1.4 - 0.35) * 0.4 : hi) * hs };
  info.water = post[0] ? (c.sea ** 1.4 - 0.35) * 0.4 : lo + c.sea * (hi - lo);
  const saved = { cur, pov, orbit: { ...orbit }, eye, vy: view.yaw, vp: view.pitch };
  // a tile is two squares side by side: an overview from above (aimed at the highest peak, the sun across the view) and a first-person view
  // (a high, visible target whose face to us is lit, looked at across the sun, never into it)
  const size = c.size, R = b.Sres, toWorld = (v) => {
    if (!post[0]) return v;
    const t = Math.min(1.12, Math.max(0, (v - post[1]) / (post[2] - post[1])));
    return (t ** 1.4 - 0.35) * 0.4;
  };
  const cx = (i) => ((i + 0.5) / R - 0.5) * size;
  const inDisc = (x, z) => x * x + z * z < (size * size) / 4;
  let pk = 0;
  for (let k = 1; k < b.S.length; k++) if (b.S[k] > b.S[pk] && inDisc(cx(k % R), cx(Math.floor(k / R)))) pk = k;
  const peak = [cx(pk % R), toWorld(b.S[pk]) * hs, cx(Math.floor(pk / R))];
  const lake = waterSpots(b.S, R, toWorld, info.water, size, hs)[0];
  const ci = Math.floor(R / 2), ch = toWorld(b.S[ci * R + ci]);
  const ex = lake ? lake.eye : [0, Math.max(ch, info.water) * hs + EYE, 0];
  const sl = Math.hypot(SUN[0], SUN[2]), sx = SUN[0] / sl, sz = SUN[2] / sl; // the sun's azimuth
  const span = Math.max(1e-6, toWorld(hi) - toWorld(lo)), cell = size / R, step = 4;
  let bs = -1e9, tx = peak[0], tz = peak[2];
  for (let j = step; j < R - step; j += step) for (let i = step; i < R - step; i += step) {
    const x = cx(i), z = cx(j), dd = Math.hypot(x - ex[0], z - ex[2]);
    if (dd < 0.02 * size || !inDisc(x, z)) continue;
    const hN = (toWorld(b.S[j * R + i]) - toWorld(lo)) / span;
    const gx = (toWorld(b.S[j * R + i + 1]) - toWorld(b.S[j * R + i - 1])) / (2 * cell), gz = (toWorld(b.S[(j + 1) * R + i]) - toWorld(b.S[(j - 1) * R + i])) / (2 * cell);
    const lit = (-gx * SUN[0] + SUN[1] - gz * SUN[2]) / Math.hypot(gx, 1, gz);
    const fx = (x - ex[0]) / dd, fz = (z - ex[2]) / dd;
    const side = Math.abs(fx * sz - fz * sx) - 0.5 * Math.max(0, fx * sx + fz * sz); // across the sun, not into it
    const sc = hN - (1.5 * dd) / size + 0.8 * side + 0.8 * Math.min(1, Math.max(0, (lit - 0.3) / 0.4));
    if (sc > bs) { bs = sc; tx = x; tz = z; }
  }
  const c2 = mk('canvas'); c2.width = 640; c2.height = 320;
  const g2 = c2.getContext('2d');
  const half = (k) => { // the middle square of the page canvas
    drawNow();
    const w = canvas.width, h = canvas.height, sw = Math.min(w, h);
    g2.drawImage(canvas, (w - sw) / 2, (h - sw) / 2, sw, sw, k * 320, 0, 320, 320);
  };
  cur = info; pov = 'orbit';
  const oy = Math.atan2(-sz * 0.94 - sx * 0.34, -(sx * 0.94 - sz * 0.34)); // looks across the sun, a little away from it
  fit(); orbit.dist *= 0.45 * Math.min(1, 1.6 / (size / DEMO)); Object.assign(orbit, { yaw: oy, pitch: 0.6, tx: peak[0], ty: peak[1], tz: peak[2] });
  half(0);
  pov = 'walk'; eye = ex; view.yaw = Math.atan2(tx - ex[0], -(tz - ex[2])); view.pitch = 0;
  half(1);
  const url = c2.toDataURL('image/jpeg', 0.82);
  cur = saved.cur; pov = saved.pov; Object.assign(orbit, saved.orbit); eye = saved.eye; view.yaw = saved.vy; view.pitch = saved.vp;
  draw();
  for (const t of trash) gl.deleteTexture(t);
  freeAll(X);
  return url;
}

async function previewLoop() {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const all = [...TEMPLATES.map((t) => t.config), ...Object.values(OPS).map(opThumb)];
  for (const cfg of all) {
    const key = thumbKey(cfg);
    let url = null;
    try { url = localStorage.getItem(key); } catch {}
    if (!url) {
      while (building || performance.now() - lastInteract < 1000) await sleep(300);
      await sleep(400);
      try { url = await renderPreview(cfg); } catch (e) { console.error('preview', key.slice(0, 80), e); continue; }
      try { localStorage.setItem(key, url); } catch {}
    }
    setThumb(key, url);
  }
}

// the drawer: the whole config, live
const ICON_COPY = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="5.5" y="5.5" width="8" height="8" rx="1.5"/><path d="M10.5 3.5v-.5a1.5 1.5 0 0 0-1.5-1.5H4A1.5 1.5 0 0 0 2.5 3v5A1.5 1.5 0 0 0 4 9.5h.5"/></svg>';
const ICON_CHECK = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 8.5l3.2 3.2L13 4.5"/></svg>';
let panelScroll = 0, openKeys = new Set();
function renderPanel() {
  const fk = document.activeElement?.dataset?.f; // refocus the same control after the rebuild
  drawer.innerHTML = '';
  const hd = el('div', 'dhead'), x = el('button', 'ico', '✕'), cp = el('button', 'ico');
  x.title = 'close'; x.setAttribute('aria-label', 'close'); x.onclick = () => toggleDrawer(false);
  cp.title = 'copy config'; cp.setAttribute('aria-label', 'copy config'); cp.innerHTML = ICON_COPY; cp.onclick = () => copyConfig(cp);
  const acts = el('div', 'acts'); acts.append(cp, x);
  hd.append(el('h2', '', 'Edit land'), acts);
  const bd = el('div', 'dbody');
  for (const e of problems.errors) bd.append(el('div', 'err', 'error: ' + e));
  const bn = el('div'); bn.id = 'bnotes'; bd.append(bn); showNotes();
  // size, sea and height: the land's own settings; size is kept when a template is loaded
  const lc = el('section', 'card'), lh = el('div', 'chead');
  lh.append(el('h3', '', 'Land'));
  const sea = sliderRow({ label: 'sea', min: 0, max: 1, step: 0.01 }, () => config.sea, (v) => { config.sea = v; if (cur) { applyWater(); draw(); } scheduleHash(); updateBar(); });
  waterSync = sea.sync;
  lc.append(lh,
    sliderRow({ label: 'size (m)', min: 1000, max: 5000, step: 100 }, () => config.size, (v) => { config.size = v; needFit = 'full'; changed(); updateBar(); }).row,
    sea.row,
    sliderRow({ label: 'height (m)', min: 200, max: 3000, step: 50 }, () => config.height, (v) => { config.height = v; needFit = true; changed(false); updateBar(); }).row,
    sliderRow({ label: 'haze', min: 0, max: 1, step: 0.01 }, () => config.haze, (v) => { config.haze = v; draw(); scheduleHash(); }).row);
  bd.append(lc, ...landEditor(config.land, 0, ''));
  drawer.append(hd, bd);
  bd.scrollTop = panelScroll; bd.onscroll = () => { panelScroll = bd.scrollTop; };
  if (fk) drawer.querySelector(`[data-f="${CSS.escape(fk)}"]`)?.focus({ preventScroll: true });
  updateBar();
}
const edit = (f) => () => { f(); config = complete(config); needFit = true; renderPanel(); changed(); };
const ico = (t, label, fn, dis, f) => { const b = el('button', 'ico', t); if (f) b.dataset.f = f; b.title = label; b.setAttribute('aria-label', label); b.disabled = !!dis; b.onclick = fn; return b; };
// a land: a card per step, and the "+ step" button (a source only starts a land: later steps are filters or merges)
function landEditor(list, depth, path) {
  const out = list.map((st, k) => stepCard(list, k, path));
  const add = el('button', 'btn add', '+ step');
  add.onclick = () => openCatalog(['filter', 'merge'], null, list);
  out.push(add);
  return out;
}
const replaceStep = (st, next) => { for (const k of Object.keys(st)) delete st[k]; Object.assign(st, next); };
// one card type for every step: its op (a chip that opens the picker), its credit, its values, and for a merge the land it takes
const fmtV = (v) => typeof v === 'number' ? +v.toFixed(2) : isRange(v) ? `${+v[0].toFixed(2)}–${+v[1].toFixed(2)}` : v;
function toggleOpen(key) {
  if (openKeys.has(key)) { for (const o of [...openKeys]) if (o === key || o.startsWith(key + '.')) openKeys.delete(o); }
  else { for (const o of [...openKeys]) if (!key.startsWith(o + '.')) openKeys.delete(o); openKeys.add(key); }
  for (const c of drawer.querySelectorAll('.card.step')) c.classList.toggle('open', openKeys.has(c.dataset.key));
}
const withNames = (l) => l.map((x) => OPS[x.op].name + (x.with ? `(${withNames(x.with)})` : x.lands ? `(${x.lands.map(withNames).join(' | ')})` : '')).join(', ');
const landSum = (l) => withNames(l.slice(0, 1)).replace(/\(.*$/, '');
function stepCard(list, k, path) {
  const st = list[k], d = OPS[st.op], key = `${path}${k + 1}`, box = el('section', 'card step');
  box.dataset.key = key; if (openKeys.has(key)) box.classList.add('open');
  const hd = el('div', 'chead'), acts = el('div', 'acts');
  const tog = el('button', 'tog'), im = el('img'); im.alt = ''; bindThumb(im, opThumb(d));
  tog.dataset.f = key + 'toggle'; tog.setAttribute('aria-label', `step ${key}: expand or collapse`);
  const sum = el('div', 'sumtxt'), l1 = el('div', 'l1'), l2 = el('div', 'l2');
  l1.append(el('span', 'idx', key), el('span', 'nm', d.name));
  const digest = () => {
    const dg = d.params.map((q) => `${q.label} ${fmtV(st[q.n])}`);
    if (d.seeded || st.seed !== undefined) dg.push(`seed ${st.seed}`);
    if (st.lands) { l2.textContent = `${st.how}${st.how === 'max' || st.how === 'min' ? ' ' + fmtV(st.softness) : ''} · ${st.lands.length} land${st.lands.length === 1 ? '' : 's'}: ${st.lands.map(landSum).join(', ')}`; return; }
    l2.textContent = dg.join(' · ') + (st.with ? `${dg.length ? ' · ' : ''}with: ${withNames(st.with)}` : '');
  };
  digest();
  sum.append(l1, l2); tog.append(el('span', 'car', '▸'), im, sum);
  tog.onclick = () => toggleOpen(key);
  hd.append(tog);
  const mv = (to) => edit(() => { const [s] = list.splice(k, 1); list.splice(to, 0, s); });
  if (st.off) box.classList.add('off');
  acts.append(ico(st.off ? '○' : '●', st.off ? 'turn step on' : 'turn step off', edit(() => { if (st.off) delete st.off; else st.off = true; }), k === 0, key + 'dot'),
    ico('↑', 'move up', mv(k - 1), k <= 1, key + 'up'), ico('↓', 'move down', mv(k + 1), k === 0 || k === list.length - 1, key + 'down'), ico('✕', 'remove step', edit(() => { list.splice(k, 1); }), k === 0, key + 'rm'));
  hd.append(acts); box.append(hd);
  const bod = el('div', 'cbod');
  const chip = el('button', 'chip'), im2 = el('img'); im2.alt = ''; bindThumb(im2, opThumb(d));
  chip.append(im2, el('span', 'nm', d.name), el('span', 'car', 'change'));
  chip.onclick = () => openCatalog(k === 0 ? ['source'] : ['filter', 'merge'], st.op, list, k);
  bod.append(chip, el('div', 'help', d.help));
  if (d.seeded || st.seed !== undefined) {
    const sr = el('div', 'row seed'), sb = el('div', 'seedbox'), ni = el('input', 'num');
    ni.type = 'number'; ni.min = 0; ni.step = 1; ni.value = st.seed;
    const setSeed = (v) => { st.seed = Math.max(0, Math.floor(v) || 0); digest(); changed(); updateBar(); };
    ni.oninput = () => setSeed(+ni.value);
    const dice = el('button', 'ico', '⚄'); dice.title = 'random seed'; dice.setAttribute('aria-label', 'random seed');
    dice.style.fontSize = '18px';
    dice.onclick = () => { const v = Math.floor(Math.random() * 1000); ni.value = v; setSeed(v); };
    sb.append(ni, dice); sr.append(el('label', '', 'seed'), sb);
    bod.append(sr);
  }
  const ch = () => { digest(); changed(); updateBar(); };
  for (const q of d.params) {
    if (q.options) bod.append(selectRow(q, () => st[q.n], (v) => { st[q.n] = v; ch(); }));
    else bod.append(sliderRow(q, () => st[q.n], (v) => { st[q.n] = v; ch(); },
      edit(() => { const v = st[q.n]; if (isRange(v)) st[q.n] = (v[0] + v[1]) / 2; else { const w = (q.max - q.min) * 0.1; st[q.n] = [Math.max(q.min, v - w), Math.min(q.max, v + w)]; if (st.seed === undefined) st.seed = 0; } })).row);
  }
  if (st.lands) {
    st.lands.forEach((land, i) => {
      const lk = `${path}${k + 1}.${i + 1}`, sub = el('div', 'sub'), h = el('h3', 'subh', `Land ${i + 1}: ${landSum(land)}`);
      const rm = ico('✕', 'remove land', edit(() => { st.lands.splice(i, 1); }), st.lands.length <= 1, lk + 'rm');
      sub.append(h, rm, ...landEditor(land, 0, lk + '.'));
      bod.append(sub);
    });
    const addL = el('button', 'btn add', '+ land'); addL.dataset.f = `${path}${k + 1}.addland`;
    addL.onclick = edit(() => { st.lands.push(validLand([{ op: 'cone' }], 'land', [], [])); });
    bod.append(addL);
  }
  if (st.with) {
    const sub = el('div', 'sub');
    sub.append(el('h3', 'subh', 'With'), ...landEditor(st.with, 0, `${path}${k + 1}.`));
    bod.append(sub);
  }
  box.append(bod);
  return box;
}
function selectRow(q, get, set) {
  const row = el('div', 'row'), s = el('select', 'sel');
  for (const o of q.options) s.append(Object.assign(el('option', '', o), { value: o }));
  s.value = get(); s.onchange = () => set(s.value);
  row.style.gridTemplateColumns = '96px 1fr';
  row.append(el('label', '', q.label), s);
  return row;
}

// ---- debug / copy ----
function measureFrame() {
  const n = 5, t0 = performance.now();
  for (let i = 0; i < n; i++) { drawNow(); gl.finish(); }
  return +((performance.now() - t0) / n).toFixed(2);
}
function debugText() {
  const f = (x) => (+x).toFixed(4), v3 = (a) => '[' + a.map(f).join(', ') + ']';
  const lines = ['// mountain-shaders: config (paste the JSON below into templates.js as { name, config })'];
  if (window.BUILT) lines.push('// built: ' + window.BUILT);
  for (const e of problems.errors) lines.push('// ERROR: ' + e);
  for (const n of [...problems.notes, ...problems.built]) lines.push('// note: ' + n);
  lines.push(`// land height range (as drawn, height ${f(cur.hs)} applied): ${f(cur.drawnLo)} .. ${f(cur.drawnHi)}`);
  lines.push(`// sea height (as drawn): ${f(cur.water * cur.hs)}`);
  lines.push(`// eye (first person): ${v3(eye)}`);
  lines.push('// places:');
  cur.spots.forEach((p, k) => lines.push(`//   ${k}${k === spot ? '*' : ' '} ${p.label} ${v3(p.eye)}`));
  lines.push(`// frame ms: ${measureFrame()}`);
  lines.push(`// canvas: ${canvas.width}x${canvas.height} (css ${canvas.clientWidth}x${canvas.clientHeight}, dpr ${devicePixelRatio})`);
  return lines.join('\n') + '\n' + JSON.stringify(snapshot(), null, 2);
}
const parseDebug = (t) => JSON.parse(t.split('\n').filter((l) => !l.startsWith('//')).join('\n'));
function openDebug() {
  if (!cur) return;
  const ov = mk('div'); ov.id = 'dbg';
  const box = mk('div');
  const ta = mk('textarea'); ta.readOnly = true; ta.value = debugText(); ta.spellcheck = false;
  const bar = mk('div', 'display:flex;gap:8px;margin-top:6px');
  const cp = mk('button', '', 'copy'), cl = mk('button', '', 'close'), msg = mk('span', 'align-self:center');
  cp.onclick = () => {
    const fallback = () => { ta.select(); try { document.execCommand('copy'); msg.textContent = 'copied'; } catch { msg.textContent = 'select and copy by hand'; } };
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(ta.value).then(() => { msg.textContent = 'copied'; }, fallback); else fallback();
  };
  cl.onclick = () => ov.remove();
  bar.append(cp, cl, msg);
  box.append(ta, bar);
  ov.append(box);
  document.body.append(ov);
}

// dragging has inertia: on release the view keeps turning with the release velocity and decays (about 0.6 s); a new press stops it
let drag = null, spin = null, lastT = 0, vel = [0, 0];
const rig = () => (pov === 'orbit' ? orbit : view);
function stopSpin() { if (spin) { cancelAnimationFrame(spin); spin = null; scheduleHash(); } }
function turn(c, dyaw, dpitch) {
  c.yaw = Math.atan2(Math.sin(c.yaw + dyaw), Math.cos(c.yaw + dyaw)); // keep the turn within one revolution
  c.pitch = pov === 'orbit' ? Math.max(0.05, Math.min(1.4, c.pitch + dpitch)) : Math.atan(Math.max(-3, Math.min(3, Math.tan(c.pitch + dpitch))));
}
canvas.addEventListener('pointerdown', (e) => { stopSpin(); vel = [0, 0]; lastT = performance.now(); drag = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); canvas.style.cursor = 'grabbing'; });
canvas.addEventListener('pointerup', () => {
  drag = null; canvas.style.cursor = 'grab';
  if (performance.now() - lastT > 80 || Math.hypot(...vel) < 2e-5) { scheduleHash(); frame(); return; }
  let last = performance.now();
  const step = (now) => {
    const dt = Math.min(50, now - last); last = now;
    turn(rig(), vel[0] * dt, vel[1] * dt);
    const k = Math.exp(-dt / 220); vel = [vel[0] * k, vel[1] * k];
    drawNow();
    if (Math.hypot(...vel) > 1e-6) spin = requestAnimationFrame(step); else { spin = null; scheduleHash(); frame(); }
  };
  spin = requestAnimationFrame(step);
});
canvas.addEventListener('pointermove', (e) => {
  if (!drag) return;
  if (!dragged) { dragged = true; hint.classList.add('gone'); }
  const c = rig(), y0 = c.yaw, p0 = c.pitch;
  // from above the land turns with the drag (grab and spin it); in first person the view turns
  if (pov === 'orbit') {
    c.yaw += (e.clientX - drag[0]) * 0.005;
    c.pitch = Math.max(0.05, Math.min(1.4, c.pitch + (e.clientY - drag[1]) * 0.005));
  } else {
    // first person: the point under the pointer stays under it (grab the view and drag it): the angle each pointer
    // position subtends from the screen's centre, through the lens's focal length in pixels
    const r = canvas.getBoundingClientRect(), f = r.height / 2 / Math.tan(FOV / 2);
    const ang = (p, c0) => Math.atan((p - c0) / f);
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    c.yaw -= 2.5 * (ang(e.clientX, cx) - ang(drag[0], cx)); // turning runs 2.5x the pointer, for more turn per drag
    // tilt is a shift lens: the camera stays level and the picture slides, so slopes never lean; the slide follows
    // the pointer exactly (tan of the pitch is the picture's offset in focal lengths)
    const t = Math.tan(c.pitch) + (e.clientY - drag[1]) / f;
    c.pitch = Math.atan(Math.max(-3, Math.min(3, t)));
  }
  const now = performance.now(), dt = Math.max(1, now - lastT);
  // the release speed, capped so a fast flick coasts at most about a quarter turn instead of spinning away
  const cap = (v) => Math.max(-0.006, Math.min(0.006, v));
  vel = [cap(0.6 * ((c.yaw - y0) / dt) + 0.4 * vel[0]), cap(0.6 * ((c.pitch - p0) / dt) + 0.4 * vel[1])];
  lastT = now;
  drag = [e.clientX, e.clientY];
  frame();
});
addEventListener('resize', frame);

function lookAt(e, f) {
  const up = [0, 1, 0];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (a) => { const l = Math.hypot(...a); return a.map((x) => x / l); };
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const s = norm(cross(f, up)), u = cross(s, f);
  return [s[0], u[0], -f[0], 0, s[1], u[1], -f[1], 0, s[2], u[2], -f[2], 0, -dot(s, e), -dot(u, e), dot(f, e), 1];
}
// the sky dome (orbit view): a hemisphere over the land, its inside the live sky's cubemap, refreshed a face at a time (see skyTick)
const DOME_VS = `#version 300 es
precision highp float;
uniform mat4 uView, uProj; uniform vec3 uC; uniform float uR; layout(location = 0) in vec3 aDir; out vec3 vDir;
void main() { vDir = aDir; gl_Position = uProj * uView * vec4(uC + aDir * uR, 1.0); }`;
const DOME_FS = `#version 300 es
precision highp float;
in vec3 vDir; uniform samplerCube uSky; out vec4 o;
void main() { vec3 d = normalize(vDir); o = vec4(texture(uSky, vec3(d.x, d.y, -d.z)).rgb, 1.0); }`; // the library's +Z is north, the lab's -Z
const dprog = program(DOME_VS, DOME_FS, 'dome');
const DLAT = 24, DLON = 64;
const dvao = gl.createVertexArray();
let domeCount = 0;
{
  const v = [], ix = [];
  for (let i = 0; i <= DLAT; i++) for (let j = 0; j <= DLON; j++) {
    const el = (i / DLAT) * Math.PI / 2, az = (j / DLON) * Math.PI * 2;
    v.push(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az));
  }
  for (let i = 0; i < DLAT; i++) for (let j = 0; j < DLON; j++) {
    const a = i * (DLON + 1) + j, b = a + 1, c = a + DLON + 1, d = c + 1;
    ix.push(a, c, b, b, c, d);
  }
  domeCount = ix.length;
  gl.bindVertexArray(dvao);
  const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW);
  gl.bindVertexArray(null);
}
// ---- the live sky: one persistent library renderer, its state eased by the library's own StateAnimator, everything we derive read from that state each frame ----
const WRAP = 4096; // the library's clock wrap (seconds)
const SKY = {
  r: null, anim: null, target: null, gov: null, ok: false, canvas: $('sky'), T: 0, t0: performance.now(), last: performance.now(), lastDraw: 0,
  size: '', scale: 1, faceI: 0, lastFace: 0, fresh: true, lastProbe: -1e9, probed: false, snowRun: 0, sig: '', lastShade: 0, mode: '', S: null,
};
const skyTex = gl.createTexture();
let skyReady = false;
const skyConditions = () => ({ time: config.sky.time, weather: config.sky.weather, particles: { precipitation: false }, lens: { droplets: false, flare: false, vignette: false } });
function initSky() {
  const A = window.__atmo;
  if (SKY.r || !A || !config?.sky) return;
  const r = new A.AtmosphereRenderer(SKY.canvas, { timing: true, onReady: (ok) => { SKY.ok = ok; frame(); } });
  SKY.r = r;
  SKY.target = A.resolveConditions(skyConditions());
  SKY.anim = new A.StateAnimator(SKY.target);
  SKY.gov = new A.ResolutionGovernor({ budget: 0.75 * (1000 / 30), min: 0.5 });
  gl.bindTexture(gl.TEXTURE_CUBE_MAP, skyTex);
  gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  SKY.ok = r.ready;
  requestAnimationFrame(skyTick);
}
window.addEventListener('atmo', initSky);
// a change of time or weather (a slider, a template, a hash): the target moves, the animator eases the state toward it
window.__skyChanged = () => { window.__syncSky?.(); if (SKY.anim) SKY.target = window.__atmo.resolveConditions(skyConditions()); };
const smooth01 = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const FOG_M = 1500; // metres: the length the weather's fog extinction is counted over (visibility, as the library gives it, scales it)
function updateLight(S, dt, now) { // the key light from the eased state (exact, every frame); the dome's colours from the library's probe (10 per second), eased between
  const A = window.__atmo, r = SKY.r;
  const Ls = A.celestialLights(S, A.DEFAULT_CAMERA, 1), key = Ls.key ? Ls[Ls.key] : null;
  const d = key ? key.direction : [0, 1, 0];
  const v = [d[0], Math.max(d[1], 0.03), -d[2]], l = Math.hypot(...v); // library +Z is north, the lab's -Z; kept a little above the horizon so the shadow march ends
  SUN[0] = v[0] / l; SUN[1] = v[1] / l; SUN[2] = v[2] / l;
  LIGHT.sun = key ? key.color.map((x) => x * key.intensity) : [0, 0, 0];
  LIGHT.sunVis = key ? key.visibility : 0;
  LIGHT.sunDir = [d[0], d[1], -d[2]];
  LIGHT.day = smooth01(-0.17, 0.14, Ls.sun.direction[1]);
  const m = r.ready && now - SKY.lastProbe > 100 ? r.probe(0, S, undefined, 0, 0, { grid: [2, 2], environment: true }) : null;
  if (m?.environment) {
    SKY.lastProbe = now;
    const e = m.environment, k = SKY.probed ? 1 - Math.exp(-0.1 / 0.25) : 1; SKY.probed = true; // (eased per measurement, ~0.25 s)
    const mixTo = (a, b) => a.map((x, i) => x + (b[i] - x) * k);
    LIGHT.sky = mixTo(LIGHT.sky, e.sky.linear); LIGHT.gnd = mixTo(LIGHT.gnd, e.ground.linear); LIGHT.hor = mixTo(LIGHT.hor, e.horizon.linear);
  }
  LIGHT.rain = S.rain; LIGHT.snow = S.snow; LIGHT.wind = S.wind; LIGHT.thunder = S.thunder;
  LIGHT.fogK = (S.haze * 8 + S.rain * 2 + S.snow * 4) / FOG_M; // the weather's haze on the land: visibility, and what the rain and snow take from the view
}
function skyTick(now) {
  requestAnimationFrame(skyTick);
  const A = window.__atmo, r = SKY.r;
  if (!r || document.hidden) { SKY.last = now; return; } // a hidden tab: nothing drawn, no clock
  const dt = Math.min(0.2, (now - SKY.last) / 1000); SKY.last = now;
  SKY.anim.step(SKY.target, dt);
  const S = SKY.S = SKY.anim.current;
  SKY.T = ((now - SKY.t0) / 1000) % WRAP;
  updateLight(S, dt, now);
  const wind = Math.min(Math.max(S.wind, 0), 1);
  SKY.snowRun += Math.hypot(3.4 * wind ** 1.3, 1) * dt; // how far the snow has come, along the library's snowVelocity
  // the shade (cast shadows, cavity) is baked for the sun at most 5 times a second while it moves, and once more when it stops
  if (now - SKY.lastShade > 200 && SUN.some((x, i) => Math.abs(x - SUNB[i]) > 1e-4)) { SKY.lastShade = now; SUNB[0] = SUN[0]; SUNB[1] = SUN[1]; SUNB[2] = SUN[2]; frame(); }
  const mode = pov === 'walk' ? 'walk' : 'orbit';
  if (mode !== SKY.mode) { SKY.mode = mode; SKY.size = ''; SKY.fresh = true; SKY.canvas.style.display = mode === 'walk' ? '' : 'none'; }
  if (r.ready) {
    if (mode === 'walk') {
      if (now - SKY.lastDraw >= 1000 / 30 - 2) { // thirty a second, the camera ours
        SKY.lastDraw = now;
        const times = r.takeGpuTimes();
        const sc = Math.min(devicePixelRatio || 1, 1.5) * 0.55, cw = SKY.canvas.clientWidth, ch = SKY.canvas.clientHeight;
        if (times.length) { const before = SKY.gov.scale; if (SKY.gov.update(times, Math.round(cw * sc) * Math.round(ch * sc), now) !== before) SKY.scale = SKY.gov.scale; }
        // the water mirrors the sky: one cube face at a time (all six when the view comes in), then the walk picture again
        let n = SKY.fresh ? 6 : now - SKY.lastFace >= 120 && cur?.water != null ? 1 : 0;
        if (n) {
          SKY.fresh = false; SKY.lastFace = now;
          r.resize(256, 256);
          gl.bindTexture(gl.TEXTURE_CUBE_MAP, skyTex);
          while (n--) {
            r.render(SKY.T, S, A.CUBE_FACE_CAMERAS[SKY.faceI], SKY.anim.wind, SKY.anim.evolution);
            gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + SKY.faceI, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, SKY.canvas);
            SKY.faceI = (SKY.faceI + 1) % 6;
          }
          skyReady = true;
          SKY.size = '';
        }
        const w = Math.max(1, Math.round(cw * sc * SKY.scale)), h = Math.max(1, Math.round(ch * sc * SKY.scale));
        if (SKY.size !== w + 'x' + h) { r.resize(w, h); SKY.size = w + 'x' + h; }
        r.render(SKY.T, S, { yaw: view.yaw, pitch: view.pitch, fov: FOV }, SKY.anim.wind, SKY.anim.evolution);
      }
    } else {
      if (SKY.size !== 'cube') { r.resize(384, 384); SKY.size = 'cube'; }
      let n = SKY.fresh ? 6 : now - SKY.lastFace >= 100 ? 1 : 0; // one face per frame, ten a second; all six when the view comes in
      if (n) {
        SKY.fresh = false; SKY.lastFace = now;
        gl.bindTexture(gl.TEXTURE_CUBE_MAP, skyTex);
        while (n--) {
          r.render(SKY.T, S, A.CUBE_FACE_CAMERAS[SKY.faceI], SKY.anim.wind, SKY.anim.evolution);
          gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + SKY.faceI, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, SKY.canvas);
          SKY.faceI = (SKY.faceI + 1) % 6;
        }
        skyReady = true;
      }
    }
  }
  // our picture follows the sky: a redraw when the light or weather moved, every frame while something falls or flashes, and with each sky frame in walk
  const sig = [...SUN, ...LIGHT.sun, ...LIGHT.sky, ...LIGHT.hor, S.rain, S.snow, S.haze, S.wind, S.thunder].map((x) => x.toFixed(4)).join();
  if (sig !== SKY.sig || LIGHT.rain > 0.001 || LIGHT.snow > 0.001 || LIGHT.thunder > 0.001) { SKY.sig = sig; frame(); }
  else if (pov === 'walk' && skyReady) frame(); // the water moves with the sky's clock
}
window.__perf = async (n = 30) => { // ms per our frame (drawNow, read back), and per sky frame, median of n
  const px = new Uint8Array(4), med = (a) => a.sort((x, y) => x - y)[a.length >> 1], out = {};
  const t = [];
  for (let i = 0; i < n; i++) { const a = performance.now(); drawNow(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); t.push(performance.now() - a); }
  out.draw = +med(t).toFixed(1);
  if (SKY.r?.ready && SKY.S) {
    const g = SKY.canvas.getContext('webgl'), s = [], cams = pov === 'walk' ? [{ yaw: view.yaw, pitch: view.pitch, fov: FOV }] : window.__atmo.CUBE_FACE_CAMERAS;
    for (let i = 0; i < n; i++) { const a = performance.now(); SKY.r.render(SKY.T, SKY.S, cams[i % cams.length], SKY.anim.wind, SKY.anim.evolution); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); s.push(performance.now() - a); }
    out.sky = +med(s).toFixed(1);
  }
  return out;
};
window.__skyState = () => ({ ok: SKY.ok, settled: SKY.r?.isSettled(SKY.target), scale: SKY.scale, S: SKY.S && { rain: SKY.S.rain, snow: SKY.S.snow, haze: SKY.S.haze, wind: SKY.S.wind, thunder: SKY.S.thunder } });

// precipitation (our canvas's picture in, rain and snow over it out): a pass over the whole picture, with the land's depth to cut each layer where the land is nearer
// The falling rain and snow of takustaqu/atmosphere (MIT, https://github.com/takustaqu/atmosphere), src/shaders/sky.ts: the rain's four layers of streaks, the snow's six
// layers of flakes (snowFlake, snowLayer), their constants and how they are laid over the picture, ported to run as a pass over ours. What differs: each layer stands at a
// distance along the view ray and is cut off where the land is nearer; in the orbit view the layers stand between where the ray enters the dome and where it leaves it,
// with the lattice read from the dome's centre; the greying of the sky behind the rain and the whitening behind the snow stay in the sky the library draws (the land has
// its own: uFogK in the land shader).
const PRECIP_FS = `#version 300 es
precision highp float;
uniform sampler2D uCol, uDep;
uniform vec2 uRes;
uniform vec3 uEye, uS, uU, uF, uC, uSnowVel, uSunDir, uSunCol, uHor, uZen, uK;
uniform float uP10, uP14, uSize, uR, uY0, uPxAng, uT, uRain, uSnow, uWind, uSnowRun, uDay, uSunVis;
uniform int uOrbit;
out vec4 o;
const float TAU = 6.2831853;
const float RAIN_FAINT = 0.30; // the library's keyframes are read back blurred over a few pixels: its streaks are wider and far fainter than a hairline drawn here
float h12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 hash21(float p) { vec3 p3 = fract(vec3(p) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
vec3 hash32(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yxz + 33.33); return fract((p3.xxy + p3.yzz) * p3.zyx); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h12(i), h12(i + vec2(1, 0)), f.x), mix(h12(i + vec2(0, 1)), h12(i + vec2(1, 1)), f.x), f.y); }
vec3 lib(vec3 v) { return vec3(v.x, v.y, -v.z); } // the library's +Z is north, the lab's -Z

vec2 snowFlake(vec2 f, vec2 ch, float want, vec4 k, float drawn) {
  vec3 hv = hash32(ch);
  float pick = hv.z - (1.0 - want);
  if (pick < 0.0) return vec2(0.0);
  vec2 q = f - (0.2 + 0.6 * hv.xy);
  float size = mix(0.50, 1.0, min(pick / want, 1.0));
  float rad0 = min(k.x * size, 0.45 / drawn);
  float rad = max(rad0, k.w);
  float reach = rad * drawn * 1.13 + 0.08 * k.y;
  if (dot(q, q) > reach * reach) return vec2(0.0);
  vec3 hs = hash32(ch + 5.3);
  if (k.y > 0.0) {
    float ph = uT * (0.9 + 1.5 * hs.x) + hs.y * 6.2832;
    q += vec2(sin(ph), 0.35 * cos(ph * 0.73 + hs.z * 6.2832)) * (0.08 * k.y);
  }
  float th = hs.z * 6.2832 + uT * (hs.y - 0.5) * 2.6;
  vec2 turn = vec2(cos(th), sin(th));
  q.y /= drawn;
  vec2 qr = vec2(turn.x * q.x + turn.y * q.y, (turn.x * q.y - turn.y * q.x) * (1.0 + 0.5 * hs.x));
  float d = length(qr);
  float edge = rad * (1.0 + 0.12 * k.y * (qr.x * qr.x * qr.x - 3.0 * qr.x * qr.y * qr.y) / (d * d * d + 1e-7));
  float a = smoothstep(edge, edge * k.z * (rad0 / rad), d);
  a *= (rad0 * rad0) / (rad * rad) * mix(1.0, 1.0 / drawn, 0.3) * smoothstep(0.0, 0.06, pick);
  vec2 e = min(f, 1.0 - f);
  a *= smoothstep(0.0, 0.07, min(e.x, e.y));
  return vec2(a, a * (0.88 + 0.26 * hs.y));
}
vec2 snowLayer(vec2 g, float n, float run, float kk, float on, vec4 k, float drawn) {
  float y = g.y - run;
  float row = floor(y);
  float x = g.x + hash21(row * 1.37 + kk * 13.0).x * 4.0;
  float col = floor(x);
  vec2 f = vec2(x - col, y - row);
  vec2 ch = vec2(mod(col, n), row) + kk * vec2(37.1, 91.7);
  vec2 c = snowFlake(f, ch, min(on, 1.0), k, drawn);
  if (on > 1.0) c += snowFlake(f, ch + vec2(19.7, 53.1), on - 1.0, k, drawn);
  return c;
}

void main() {
  ivec2 ip = ivec2(gl_FragCoord.xy);
  vec4 sc = texelFetch(uCol, ip, 0);
  float dep = texelFetch(uDep, ip, 0).r;
  vec2 nd = gl_FragCoord.xy / uRes * 2.0 - 1.0;
  vec3 dv = uF + uS * (nd.x * uK.x) + uU * ((nd.y + uK.z) * uK.y);
  float dl = length(dv); vec3 rn = dv / dl;
  float distD = 1e9; // along this ray, to the land (or the dome's inside)
  if (dep < 0.99999) { float z = -uP14 / (dep * 2.0 - 1.0 + uP10); distD = -z * dl; }
  float t0 = 0.0, t1 = 1e9; bool live = true;
  if (uOrbit == 1) { // the stretch of the ray inside the dome (a hemisphere standing on the sea level)
    vec3 oc = uEye - uC; float b = dot(oc, rn), c = dot(oc, oc) - uR * uR, disc = b * b - c;
    if (disc < 0.0) live = false;
    else {
      float sq = sqrt(disc); t0 = max(-b - sq, 0.0); t1 = -b + sq;
      if (rn.y > 1e-5) t0 = max(t0, (uY0 - uEye.y) / rn.y); else if (rn.y < -1e-5) t1 = min(t1, (uY0 - uEye.y) / rn.y); else if (uEye.y < uY0) live = false;
      if (t1 <= t0) live = false;
    }
  }
  if (!live) { o = sc; return; }
  vec3 rl = lib(rn);
  vec3 disp = sc.a > 0.5 ? sc.rgb : mix(uHor, uZen, smoothstep(0.0, 0.6, rl.y)); // what is behind: our picture, or the sky's colour where there is none
  vec3 rgb = sc.rgb; float a = sc.a;

  if (uRain > 0.001) {
    float rain = 0.0;
    float sheetAt = 0.0;
    for (int i = 0; i < 4; i++) {
      float fi = float(i), far = fi / 3.0;
      float t = uOrbit == 1 ? mix(t0, t1, (fi + 0.5) / 4.0) : 60.0 * pow(2.4, fi);
      float vis = 1.0 - smoothstep(distD * 0.97, distD, t); // the land in front of this layer hides it
      if (vis <= 0.0) continue;
      vec3 q = rl; float pxA = uPxAng;
      if (uOrbit == 1) { vec3 dq = uEye + rn * t - uC; float rq = length(dq); q = lib(dq / rq); pxA = uPxAng * t / rq; }
      float lean = atan(mix(0.06, 1.2, smoothstep(0.3, 1.0, uWind)));
      vec3 from = vec3(sin(lean), cos(lean), 0.0);
      float fromY = dot(q, from);
      float rAz = atan(q.x * from.y - q.y * from.x, q.z);
      float rEl = asin(clamp(fromY, -1.0, 1.0));
      float cosEl = sqrt(max(0.0, 1.0 - fromY * fromY));
      float sheet = vnoise(vec2(rAz * 2.6 + uT * 0.13, rEl * 0.8 + uT * 0.35));
      float colsV = 60.0 * pow(1.9, fi), dropsV = 1.2 * pow(1.6, fi), speed = 2.6 * pow(1.28, fi), len = 0.45 * pow(0.85, fi), wide = 2.2 * pow(0.78, fi);
      float cols = floor(TAU / 0.88 * colsV);
      float gx = rAz / TAU * cols;
      float colId = mod(floor(gx), cols) + fi * 57.0;
      vec2 hc = hash21(colId * 1.37 + fi * 91.0);
      float cyc = rEl / 0.88 * dropsV + uT * speed * (0.8 + 0.4 * hc.x) + hc.y * 13.0;
      float drop = fract(cyc);
      vec2 hp = hash21(colId * 2.71 + floor(cyc) * 7.31 + fi * 3.1);
      float there = step(1.0 - min((0.10 + 0.72 * uRain) * mix(0.55, 1.0, far), 0.55), hp.x);
      there *= step(fract(hc.x * 23.7 + hc.y * 5.1), cosEl);
      float colA = TAU / cols * max(cosEl, 0.3);
      float hw = max(wide * (0.86 / 720.0), pxA * 2.5) * 0.5 / colA;
      float x = abs(fract(gx) - 0.5 - (hp.y - 0.5) * (1.0 - 2.0 * hw));
      float line = smoothstep(hw, hw * 0.15, x);
      float l = len * (0.6 + 0.8 * fract(hp.x * 17.3));
      float streak = smoothstep(l, 0.0, drop) * smoothstep(0.0, 0.012, drop);
      rain += vis * there * line * streak * RAIN_FAINT * mix(0.40, 0.80, far) * (0.35 + 1.0 * fract(hp.y * 31.7)) * mix(1.0, 0.5 + sheet, far);
    }
    vec3 glint = mix(vec3(0.26, 0.29, 0.36), vec3(0.80, 0.84, 0.90), uDay);
    float over = smoothstep(-0.06, 0.06, dot(disp - glint, vec3(0.30, 0.59, 0.11)));
    vec3 c = mix(max(glint, disp), disp * 0.84, over);
    float w = clamp(rain, 0.0, 1.0) * (0.28 + 0.32 * uRain) * smoothstep(0.0, 0.02, uRain);
    rgb = rgb * (1.0 - w) + c * w; a = a + w * (1.0 - a);
  }

  if (uSnow > 0.001) {
    vec2 sq = rl.xz / (1.0 + max(rl.y, -0.4));
    vec2 gp = sq * 2.0 + vec2(uT * 0.45, uT * 0.12);
    float airA = vnoise(gp) - 0.5;
    float airB = vnoise(gp * 1.13 + vec2(31.7, 11.3)) - 0.5;
    float squall = vnoise(sq * 1.3 + vec2(uT * 0.045 + 5.0, 2.0 - uT * 0.011));
    float spd = length(uSnowVel);
    vec3 vd = uSnowVel / spd;
    vec3 tone = mix(vec3(0.52, 0.55, 0.62), vec3(0.97, 0.98, 1.0), uDay) * mix(1.0, 0.92, smoothstep(0.02, 0.80, rl.y));
    vec2 acc = vec2(0.0);
    float radius = 0.20 * mix(0.70, 1.0, uSnow);
    float fill = (0.08 + 0.90 * uSnow + uSnow * uSnow * uSnow) * mix(1.30, 0.65, uSnow);
    float swing = (0.14 + 0.08 * uWind) / TAU;
    for (int i = 0; i < 6; i++) {
      float fi = float(i);
      vec3 q = rl; float pxA = uPxAng, t;
      if (uOrbit == 1) { t = mix(t0, t1, (fi + 0.5) / 6.0); vec3 dq = uEye + rn * t - uC; float rq = length(dq); q = lib(dq / rq); pxA = uPxAng * t / rq; }
      float along = clamp(dot(q, vd), -0.9998, 0.9998);
      float off = sqrt(1.0 - along * along);
      vec2 mp = vec2(atan(q.x * vd.y - q.y * vd.x, q.z), 0.5 * log((1.0 + along) / (1.0 - along))) / TAU;
      float lod = uOrbit == 1 ? 0.5 : 0.5 - 2.4067 * log(off);
      float lodI = min(floor(lod), 4.0), lodF = lod - lodI;
      float across = spd * pow(off, 0.4);
      float drawn = 1.0 + 0.20 * across + 0.90 * max(across - 1.15, 0.0);
      float cols = 84.0 * pow(1.5152, fi - lodI);
      float vA = 0.34 * pow(0.78, fi - lodI);
      float px = pxA / (TAU * off);
      float open = smoothstep(0.02, 0.05, off);
      float kk = fi - lodI, at = fi + lodF;
      float far = clamp((at - 0.5) * 0.2, 0.0, 1.0);
      float n = floor(cols + 0.5);
      float cellPx = px * n;
      float wt = smoothstep(0.0, 0.5, at) * smoothstep(6.0, 5.5, at) * smoothstep(0.26, 0.12, cellPx) * open;
      if (uOrbit == 0) t = 45.0 * pow(1.6, at);
      wt *= 1.0 - smoothstep(distD * 0.97, distD, t); // the land in front of this layer hides it
      if (wt > 0.0) {
        float cs = cos(kk * 1.9), sn = sin(kk * 1.9);
        vec2 g = mp * n + kk * vec2(0.37, 0.61) + vec2(airA * cs + airB * sn, 0.35 * (airB * cs - airA * sn)) * (swing * vA * n);
        float shape = i < 3 ? 1.0 - smoothstep(2.0, 3.0, at) : 0.0;
        vec4 k = vec4(radius, shape, mix(0.30, 0.65, far), min(1.1 * cellPx, 0.20));
        float on = min(fill * mix(0.22, 1.0, sqrt(far)), 1.0 + smoothstep(2.5, 3.5, at));
        wt *= mix(0.95, 0.85, far) * mix(1.0, 0.55 + 0.90 * squall, far);
        acc += snowLayer(g, n, uSnowRun * vA * n / TAU, kk, on, k, drawn) * wt;
      }
    }
    float cov = acc.x, lum = acc.y;
    vec3 flake = tone * (lum / max(cov, 1e-4));
    flake += uSunCol * (0.30 * uSunVis * uDay * exp(-acos(clamp(dot(rn, uSunDir), -1.0, 1.0)) * 2.5));
    float w = clamp(cov, 0.0, 1.0) * 0.92 * smoothstep(0.0, 0.06, uSnow);
    rgb = rgb * (1.0 - w) + flake * w; a = a + w * (1.0 - a);
  }
  o = vec4(rgb, a);
}`;
const pprog = program(FULL_VS, PRECIP_FS, 'precip');
const PT = { w: 0, h: 0, ms: null, res: null }; // a multisampled target for the scene, and its resolve (colour and depth textures)
function ensureTarget(w, h) {
  if (PT.w === w && PT.h === h) return;
  if (PT.ms) { gl.deleteFramebuffer(PT.ms.fb); gl.deleteRenderbuffer(PT.ms.c); gl.deleteRenderbuffer(PT.ms.d); gl.deleteFramebuffer(PT.res.fb); gl.deleteTexture(PT.res.c); gl.deleteTexture(PT.res.d); }
  const S = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
  const mk = (internal) => { const rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, S, internal, w, h); return rb; };
  const ms = { fb: gl.createFramebuffer(), c: mk(gl.RGBA8), d: mk(gl.DEPTH_COMPONENT24) };
  gl.bindFramebuffer(gl.FRAMEBUFFER, ms.fb);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, ms.c);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, ms.d);
  const t2 = (internal, fmt, type) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, fmt, type, null); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); return t; };
  const res = { fb: gl.createFramebuffer(), c: t2(gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE), d: t2(gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT) };
  gl.bindFramebuffer(gl.FRAMEBUFFER, res.fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, res.c, 0);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, res.d, 0);
  Object.assign(PT, { w, h, ms, res });
}
const precipOn = () => SKY.ok && (LIGHT.rain > 0.001 || LIGHT.snow > 0.001) && (pov === 'walk' || skyReady);
function drawPrecip(V, P, e, w, h) { // the resolved scene to the screen with rain and snow over it
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, PT.ms.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, PT.res.fb);
  gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
  gl.useProgram(pprog);
  const Q = (n) => gl.getUniformLocation(pprog, n), orbitV = pov === 'orbit', ft = P[5], asp = ft / P[0];
  gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, PT.res.c); gl.uniform1i(Q('uCol'), 4);
  gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, PT.res.d); gl.uniform1i(Q('uDep'), 5);
  gl.activeTexture(gl.TEXTURE0);
  gl.uniform2f(Q('uRes'), w, h);
  gl.uniform3f(Q('uEye'), ...e); gl.uniform3f(Q('uS'), V[0], V[4], V[8]); gl.uniform3f(Q('uU'), V[1], V[5], V[9]); gl.uniform3f(Q('uF'), -V[2], -V[6], -V[10]);
  gl.uniform3f(Q('uK'), asp / ft, 1 / ft, P[9]);
  gl.uniform1f(Q('uP10'), P[10]); gl.uniform1f(Q('uP14'), P[14]);
  const y0 = (cur.water ?? 0) * (cur.hs ?? 1), size = cur.size ?? 1;
  gl.uniform3f(Q('uC'), 0, y0, 0); gl.uniform1f(Q('uR'), size * 0.5); gl.uniform1f(Q('uY0'), y0); gl.uniform1f(Q('uSize'), size);
  gl.uniform1i(Q('uOrbit'), orbitV ? 1 : 0);
  gl.uniform1f(Q('uPxAng'), FOV / h / (0.55 * SKY.scale)); // a pixel of the sky the library draws, in radians
  gl.uniform1f(Q('uT'), SKY.T); gl.uniform1f(Q('uRain'), LIGHT.rain); gl.uniform1f(Q('uSnow'), LIGHT.snow); gl.uniform1f(Q('uWind'), LIGHT.wind);
  gl.uniform1f(Q('uSnowRun'), SKY.snowRun); gl.uniform3f(Q('uSnowVel'), -3.4 * Math.min(Math.max(LIGHT.wind, 0), 1) ** 1.3, -1, 0);
  gl.uniform1f(Q('uDay'), LIGHT.day); gl.uniform1f(Q('uSunVis'), LIGHT.sunVis);
  gl.uniform3f(Q('uSunDir'), ...LIGHT.sunDir);
  const sm = Math.max(...LIGHT.sun, 1e-4); gl.uniform3f(Q('uSunCol'), ...LIGHT.sun.map((x) => x / sm));
  const disp = (c) => c.map((x) => Math.min(1, x ** (1 / 2.2)));
  gl.uniform3f(Q('uHor'), ...disp(LIGHT.hor)); gl.uniform3f(Q('uZen'), ...disp(LIGHT.sky));
  gl.bindVertexArray(emptyVao);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}
// every redraw request goes through one requestAnimationFrame (the latest state wins); drawNow is for loops already inside a frame and for reading the canvas
let queued = false, dirty = false;
function frame() {
  dirty = true;
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => { queued = false; if (dirty) drawNow(); });
}
const draw = frame;
function drawNow() {
  if (!cur) return;
  dirty = false;
  ensureShade(cur.b);
  const dpr = Math.min(devicePixelRatio || 1, 1.5);
  const w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  const precip = precipOn(); // with rain or snow the picture goes to a target first, then to the screen with them laid over it
  if (precip) { ensureTarget(w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, PT.ms.fb); } else gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, w, h);
  // outside the dome (orbit) black; in walk nothing (the library's own sky shows behind this canvas), or the horizon's colour until it is there
  const live = pov === 'walk' && SKY.ok, bg = (pov === 'orbit' ? [0, 0, 0] : LIGHT.hor).map((x) => x ** (1 / 2.2));
  if (live) gl.clearColor(0, 0, 0, 0); else gl.clearColor(bg[0], bg[1], bg[2], 1); // premultiplied: a see-through clear must be all zero, or its colour shows at antialiased edges
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.DEPTH_TEST);
  let f, e;
  if (pov === 'orbit') {
    const cp = Math.cos(orbit.pitch);
    f = [Math.sin(orbit.yaw) * cp, -Math.sin(orbit.pitch), -Math.cos(orbit.yaw) * cp];
    e = f.map((x, k) => [orbit.tx, orbit.ty, orbit.tz][k] - x * orbit.dist);
  } else {
    f = [Math.sin(view.yaw), 0, -Math.cos(view.yaw)]; // always level: tilt is the lens shift below
    e = eye;
  }
  const V = lookAt(e, f);
  const fov = FOV, ft = 1 / Math.tan(fov / 2), asp = w / h, nr = pov === 'orbit' ? 2 : 0.3, fr = 2000 + 2 * (cur.size ?? 1000) + (pov === 'orbit' ? orbit.dist : 0);
  const P = [ft / asp, 0, 0, 0, 0, ft, 0, 0, 0, 0, (fr + nr) / (nr - fr), -1, 0, 0, (2 * fr * nr) / (nr - fr), 0];
  if (pov !== 'orbit') P[9] = ft * Math.tan(view.pitch); // shift lens: slide the picture instead of tilting
  gl.useProgram(tprog);
  const U = (n) => gl.getUniformLocation(tprog, n);
  gl.uniformMatrix4fv(U('uView'), false, V);
  gl.uniformMatrix4fv(U('uProj'), false, P);
  gl.uniform3f(U('uEye'), ...e);
  gl.uniform3f(U('uSun'), ...SUN);
  setLightUniforms(tprog, U);
  gl.uniform4fv(U('uPost'), cur.post);
  const G = drag || spin ? Math.min(1024, gridOf(cur.size / DEMO)) : gridOf(cur.size / DEMO); // a coarser grid while the view is moving
  ensureGrid(G);
  gl.uniform1i(U('uG'), G);
  gl.uniform1f(U('uSize'), cur.size);
  gl.uniform1f(U('uBase'), cur.base ?? -0.2);
  gl.uniform1f(U('uHs'), cur.hs ?? 1);
  gl.uniform1f(U('uHaze'), config.haze ?? 0);
  gl.uniform2f(U('uHazeR'), ...hazeRange(e));
  gl.uniform1f(U('uRes'), cur.b.res);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, cur.b.tex);
  gl.uniform1i(U('uH'), 0);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, cur.b.shade.tex);
  gl.uniform1i(U('uShade'), 1);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindVertexArray(tvao);
  gl.drawElements(gl.TRIANGLES, pov === 'orbit' ? gridCount : gridTerrain, gl.UNSIGNED_INT, 0);
  // water after the land; pushed back a little in depth so the land's own sides win where they coincide
  gl.useProgram(wprog);
  const W = (n) => gl.getUniformLocation(wprog, n);
  gl.uniformMatrix4fv(W('uView'), false, V);
  gl.uniformMatrix4fv(W('uProj'), false, P);
  gl.uniform3f(W('uEye'), ...e);
  gl.uniform3f(W('uSun'), ...SUN);
  setLightUniforms(wprog, W);
  gl.uniform1f(W('uSize'), cur.size);
  gl.uniform1f(W('uW'), (cur.water ?? 0) * (cur.hs ?? 1));
  gl.uniform1f(W('uBase'), cur.base ?? -0.2);
  gl.uniform3f(W('uKey'), ...LIGHT.sunDir); gl.uniform1f(W('uWind'), LIGHT.wind); gl.uniform1f(W('uRain'), LIGHT.rain); gl.uniform1f(W('uDay'), LIGHT.day);
  gl.uniform1f(W('uSunVis'), LIGHT.sunVis); gl.uniform1f(W('uPxAng'), FOV / h); gl.uniform1f(W('uHaveSky'), skyReady ? 1 : 0);
  gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_CUBE_MAP, skyTex); gl.uniform1i(W('uSkyC'), 2); gl.activeTexture(gl.TEXTURE0);
  gl.uniform1f(W('uHaze'), config.haze ?? 0);
  gl.uniform2f(W('uHazeR'), ...hazeRange(e));
  gl.enable(gl.POLYGON_OFFSET_FILL);
  gl.polygonOffset(2, 2);
  gl.bindVertexArray(wvao);
  gl.drawArrays(gl.TRIANGLES, 0, pov === 'orbit' ? 9 * WSEG : 3 * WSEG);
  gl.disable(gl.POLYGON_OFFSET_FILL);
  if (skyReady && pov === 'orbit') { // the dome last: the land occludes it; its far inside shows behind the land; no haze
    gl.useProgram(dprog);
    const D = (n) => gl.getUniformLocation(dprog, n);
    gl.uniformMatrix4fv(D('uView'), false, V);
    gl.uniformMatrix4fv(D('uProj'), false, P);
    gl.uniform3f(D('uC'), 0, (cur.water ?? 0) * (cur.hs ?? 1), 0); // the dome rests on the land's rim at the drawn sea level
    gl.uniform1f(D('uR'), (cur.size ?? 1) * 0.5);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, skyTex);
    gl.uniform1i(D('uSky'), 2);
    gl.activeTexture(gl.TEXTURE0);
    gl.enable(gl.CULL_FACE); gl.cullFace(gl.FRONT);
    gl.bindVertexArray(dvao);
    gl.drawElements(gl.TRIANGLES, domeCount, gl.UNSIGNED_SHORT, 0);
    gl.disable(gl.CULL_FACE);
  }
  if (precip) drawPrecip(V, P, e, w, h);
}

canvas.addEventListener('dblclick', () => { if (pov === 'orbit') { fit(); draw(); scheduleHash(); } });


// headless check: builds each config, reads the debug text back as JSON
window.__preview = renderPreview;
window.__cur = () => cur;
window.__test = async (cases) => {
  const out = [];
  for (const [name, cfg] of cases ?? TEMPLATES.map((t) => [t.name, t.config])) {
    lastError = null;
    window.__stats = []; window.__wantStats = true;
    freeAll(GX);
    const v = setConfig(cfg);
    renderPanel(); syncWater();
    await rebuild(true);
    const r = { name, error: lastError, errors: v.errors, notes: [...v.notes, ...problems.built] };
    if (!lastError) {
      let parsed = null;
      try { parsed = parseDebug(debugText()); } catch (e) { r.parseError = String(e); }
      r.roundtrip = parsed != null && JSON.stringify(parsed) === JSON.stringify(snapshot());
      r.range = [+cur.drawnLo.toFixed(3), +cur.drawnHi.toFixed(3)];
      r.finite = Number.isFinite(cur.drawnLo) && Number.isFinite(cur.drawnHi) && cur.drawnHi > cur.drawnLo;
      r.eyeY = +eye[1].toFixed(3); r.seaY = +(cur.water * cur.hs).toFixed(3); r.eyeAboveSea = eye[1] >= cur.water * cur.hs;
      r.places = cur.spots.length;
      r.stats = window.__stats;
      r.final = window.__stats.at(-1);
    }
    out.push(r);
  }
  return out;
};

(async () => {
  try {
    const m = /^#c=(.*)$/.exec(location.hash);
    let c = null;
    if (m) { try { c = JSON.parse(decodeURIComponent(m[1])); } catch {} }
    if (c && (c.base || c.steps)) c = null; // an old hash (the earlier language) is ignored
    setConfig(c ?? TEMPLATES[0].config);
    renderPanel(); syncWater(); povLabel();
    if (problems.errors.length) toggleDrawer(true);
    await rebuild(true);
    if (!/[?&]test/.test(location.search)) setTimeout(previewLoop, 1500);
  } catch (e) { $('status').textContent = String(e); window.__ready = 'error: ' + e; }
})();
