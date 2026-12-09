// Terrain lab: the land as far as you can see. Each op's height pass is baked into a height texture; the same land is baked at nested extents (levels, centred on the eye, 1 km to 600 km
// across, 1024 texels each) and drawn on log-polar rings round the eye, every point lowered by the Earth's curve. Everything the config says is in metres (angles in degrees).
// The bake pipeline counts in DEMO (1000 m) units: the algorithms' own domain is one DEMO wide and a level is its extent/DEMO of them; a length in metres reaches the shaders as a
// fraction of the level's radius (toL), so a position never moves from one level to the next.
const DEMO = 1000;
const $ = (id) => document.getElementById(id);
const canvas = $('c');
// a phone: touch and a small screen. It starts a tier lower (see the governor, QUALITY) and its canvas has no multisampled back buffer
const T0 = performance.now();
const PHONE = (navigator.maxTouchPoints > 0 || matchMedia('(pointer: coarse)').matches) && Math.min(screen.width, screen.height) <= 820;
// main-thread blocks (the Long Tasks API: 50 ms and over) and the phases timed by ph(), for window.__long / window.__ph (the bake must never block the page)
window.__long = []; window.__ph = {};
try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__long.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ type: 'longtask', buffered: true }); } catch {}
window.__gaps = []; { let last = performance.now(); const tick = (t) => { if (t - last > 40) window.__gaps.push([Math.round(last), Math.round(t - last)]); last = t; requestAnimationFrame(tick); }; requestAnimationFrame(tick); }
const ph = (n, f) => { const a = performance.now(); try { return f(); } finally { const d = performance.now() - a, o = (window.__ph[n] ??= { n: 0, max: 0, sum: 0 }); o.n++; o.sum = +(o.sum + d).toFixed(1); o.max = +Math.max(o.max, d).toFixed(1); } };
const gl = canvas.getContext('webgl2', { antialias: !PHONE });
gl.getExtension('EXT_color_buffer_float');
const linearFloat = !!gl.getExtension('OES_texture_float_linear');

const PRELUDE = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform vec3 iResolution; uniform float iTime; uniform float iTimeDelta; uniform float iFrameRate; uniform int iFrame;
uniform vec4 iMouse; uniform vec3 iChannelResolution[4];
uniform sampler2D iChannel0; uniform sampler2D iChannel1; uniform sampler2D iChannel2; uniform sampler2D iChannel3;
uniform float uSeed, uSeedH, uP1, uP2, uP3, uSize, uPix; uniform float uV[10];
uniform vec2 uOutSize, uOff; // uOff: the bake's centre from the world's origin, in L (the land's radius), so a land is the same land wherever it is baked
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
    help: 'Height noise, in metres: height is the amplitude of the first octave. Value or gradient lattice; roughness is each octave\'s height; ridge sharpens crests; damping calms steep slopes (Elevated); warp bends the domain; peaks put the detail on the high ground.',
    params: [SEL('type', 'type', 'gradient', ['value', 'gradient']), P('scale', 'scale (feature size, in L)', 0.27, 0.03, 3, 0.005), P('octaves', 'octaves', 5, 1, 10, 1), P('gain', 'roughness', 0.5, 0.05, 0.9, 0.01),
      P('ridge', 'ridge', 0, 0, 1, 0.01), P('damping', 'slope damping', 0, 0, 4, 0.1), P('warp', 'warp', 0, 0, 1, 0.01), P('peaks', 'peaks', 0, 0, 1, 0.01), P('height', 'height (m)', 250, 1, 4000, 1)] },
  cone: { group: 'source', name: 'cone', src: 'cone', by: 'ours', link: '', help: 'One cone of land, put by its distance from the middle and its angle; the radius is in metres.',
    params: [DISTANCE, ANGLE, P('radius', 'radius (in L)', 0.9, 0.1, 2, 0.01), P('height', 'height (m)', 400, 1, 6000, 1)] },
  flat: { group: 'source', name: 'flat', src: 'flat', by: 'ours', link: '', help: 'A plain level land: a start for scatter.', params: [P('level', 'level (m)', 0, -4000, 8000, 1)] },
  island: { group: 'source', name: 'island', src: 'island', by: 'ours', link: '', help: 'A round plateau that falls to nothing toward its edge; put by distance and angle like a cone. Multiply a land by an island of height 1 to let it fall into the sea.',
    params: [DISTANCE, ANGLE, P('radius', 'radius (in L)', 0.8, 0.1, 2, 0.01), P('falloff', 'falloff', 0.5, 0.05, 1, 0.01), P('height', 'height (m)', 1, 0.01, 6000, 0.01)] },
  cells: { group: 'source', name: 'cells', src: 'cells', seeded: true, by: 'ours, after Worley and Quilez', link: 'https://iquilezles.org/articles/smoothvoronoi/',
    help: 'Cellular land (Worley). Basins ringed by ridges; sharp ridgelines between cells; or flat-topped mesas with soft cliffs.',
    params: [SEL('mode', 'mode', 'F2-F1', ['F1', 'F2-F1', 'smooth', 'peak']), P('scale', 'cell size (in L)', 0.2, 0.05, 2.5, 0.005), P('jitter', 'irregularity', 1, 0, 1, 0.01), P('sharpness', 'sharpness', 0.5, 0, 1, 0.01), P('branching', 'branching', 0.5, 0, 1, 0.01), P('height', 'height (m)', 200, 1, 4000, 1)] },
  // ---- filters ----
  gullies: { group: 'filter', name: 'gullies', own: 'gullies', seeded: true, by: 'ours', link: '', help: 'Gullies cut down the slopes: slope-aligned stripes, finer octaves following the coarser (branching), only on faces steeper than slope.',
    params: [P('scale', 'scale (widest gullies, in L)', 0.3, 0.06, 1, 0.005), P('octaves', 'octaves', 4, 1, 8, 1), P('gain', 'roughness', 0.5, 0.2, 0.8, 0.01), P('depth', 'depth (m)', 20, 0, 200, 1), P('slope', 'slope (degrees)', 0, 0, 60, 1), P('sharpness', 'sharpness', 0.5, 0, 1, 0.01), P('branching', 'branching', 0.5, 0, 1, 0.01)] },
  curve: { group: 'filter', name: 'curve', own: 'curve', by: 'ours', link: '', help: 'Bend the heights: power lifts or sinks the middle, contrast stretches around it. Both work on heights as a fraction of height (m), the height that stays where it is.',
    params: [P('power', 'power', 1, 0.3, 3, 0.05), P('contrast', 'contrast', 1, 0, 2.5, 0.05), P('height', 'height (m)', 400, 1, 4000, 1)] },
  terraces: { group: 'filter', name: 'terraces', own: 'terraces', by: 'ours', link: '', help: 'Cut the land into level steps, each height (m) tall; softness rounds the risers.',
    params: [P('height', 'step height (m)', 60, 1, 1000, 1), P('softness', 'softness', 0.3, 0, 1, 0.01)] },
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
  multiply: { group: 'merge', name: 'multiply', mode: 4, by: 'ours', link: '', help: "Scale this land by the other, which counts as a plain factor (as a share of its own declared height (the height its first step gives: a plain factor 0..1, an island of height 1 is a mask): the other's low places pull it down.", params: [P('strength', 'strength', 1, 0, 1, 0.01)] },
  mask: { group: 'merge', name: 'mask', mode: 5, by: 'ours', link: '', help: "The other land, as a plain factor (1 m of height is 1), (a share of its own declared height) decides where this land's relief shows; elsewhere it is smoothed flat.", params: [P('strength', 'strength', 1, 0, 1, 0.01)] },
  carve: { group: 'merge', name: 'carve', mode: 7, by: 'ours, after Génevaux et al.', link: '', help: "Cut the other land's shape down into this one (canyons, riverbeds); it only ever lowers the ground. Depth is the share of the other land's height cut away (1 cuts all of it).", params: [P('depth', 'depth (share of the other land)', 0.3, 0, 1, 0.01)] },
  replace: { group: 'merge', name: 'replace', mode: 8, by: 'ours', link: '', help: "Use the other land where this land is steeper than slope (degrees), or higher than height (metres), with a soft edge. 90 degrees and 8000 m turn a test off.",
    params: [P('slope', 'slope (degrees)', 27, 0, 90, 1), P('height', 'height (m)', 8000, -4000, 8000, 1), P('softness', 'softness', 0.2, 0.01, 1, 0.01)] },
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
const GROUP_NAMES = { source: 'Sources', filter: 'Filters', merge: 'Merges' };

const text = (u) => Promise.resolve(window.SRC[u]);
// Shader compiles never block the page: with KHR_parallel_shader_compile a program is compiled and linked off the main thread and checked only once it reports complete (ready/readyAll);
// without it they are checked at once.
const PAR = gl.getExtension('KHR_parallel_shader_compile');
const PENDING = new Set();
function compile(type, src, label) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  s.src = src; s.label = label;
  return s;
}
function verify(p, label) {
  for (const s of gl.getAttachedShaders(p)) {
    if (gl.getShaderParameter(s, gl.COMPILE_STATUS)) continue;
    const log = gl.getShaderInfoLog(s) || '';
    const m = /ERROR: \d+:(\d+)/.exec(log);
    console.error(s.label, log, m ? s.src.split('\n').slice(+m[1] - 3, +m[1] + 1).join('\n') : '');
    throw new Error(s.label + ': ' + log.slice(0, 300));
  }
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(label + ' link: ' + gl.getProgramInfoLog(p));
}
function link(p, label) { gl.linkProgram(p); if (PAR) { p.label = label; PENDING.add(p); } else verify(p, label); return p; }
async function ready(p) {
  if (!PENDING.has(p)) return;
  while (!gl.getProgramParameter(p, PAR.COMPLETION_STATUS_KHR)) await new Promise((r) => setTimeout(r, 4));
  PENDING.delete(p); verify(p, p.label);
}
const readyAll = () => Promise.all([...PENDING].map(ready));
function program(vs, fs, label) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl.VERTEX_SHADER, vs, label + ' vs'));
  gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs, label + ' fs'));
  return link(p, label);
}
// the GPU's work so far is done: polled without waiting (a fence), and always after at least one trip round the event loop, so a long bake is slices between which input and drawing run
function fenced() {
  const f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  return new Promise((res) => { const poll = () => { if (gl.clientWaitSync(f, 0, 0) === gl.TIMEOUT_EXPIRED) setTimeout(poll, 4); else { gl.deleteSync(f); res(); } }; setTimeout(poll, 0); });
}
const yieldMain = () => new Promise((r) => setTimeout(r, 0));
// pixels from the bound framebuffer without stalling: read into a pixel buffer, fenced, then copied once the GPU is done
async function readAsync(w, h, fmt, type, Arr, ch) {
  const px = new Arr(w * h * ch), pbo = gl.createBuffer();
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pbo);
  gl.bufferData(gl.PIXEL_PACK_BUFFER, px.byteLength, gl.STREAM_READ);
  gl.readPixels(0, 0, w, h, fmt, type, 0);
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
  await fenced();
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pbo);
  gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, px);
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
  gl.deleteBuffer(pbo);
  return px;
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
const EYE = 1.7; // a standing person's eyes above the ground, in metres
// the world: land is built to a fixed radius, as nested square levels of the same land centred on the eye (clipmap-like), each LRES across: 1 m a texel at the finest, ~590 m at the coarsest
const R_MAX = 300000, R_EARTH = 6371000, NL = 10, LRES = 1024, MAP_M = 4000;
// the world is only as big as can be seen from the eye: R_VIS (m), eased toward rGoal (the horizon from the eye over the land's highest point, the visibility, 300 km at most, 2 km at least)
let R_VIS = R_MAX, rGoal = R_MAX, rSnap = true, rLast = 0;
const LEVELS_M = [1000, 2000, 4000, 8000, 16000, 32000, 64000, 128000, 256000, 600000];

// bake: runs the piece's shader at iTime 0, frame 0 over a domain `size` times the demo's own, at the same feature scale.
// Returns { tex (raw heights, R32F), res, H }. Filters read `chainTex`, the normalised incoming land.
let OFFV = [0, 0]; // the centre of the bake being run, in L of its own land (set by landOf)
const progs = new Map();
async function bake(d, v) {
  const S = SRC[d.src], R = v.res, pix = (S.res * v.size) / R;
  let prog = progs.get(d.kind);
  if (!prog) {
    const common = S.common ? await text(S.common) : '';
    prog = program(FULL_VS, PRELUDE + common + '\n' + await text(S.file) + MAIN, d.kind);
    progs.set(d.kind, prog);
  }
  await ready(prog);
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
  gl.uniform2f(U('uOff'), ...OFFV);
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
  gl.uniform1fv(U('uV'), Float32Array.from({ length: 10 }, (_, i) => v.p[i] ?? 0));
  gl.uniform4f(U('iMouse'), 0, 0, 0, 0);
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
// ---- terrain mesh: log-polar rings centred on the eye (walk) or the target (orbit), the heights read from the nested levels, every point lowered by the Earth's curve ----
// Rings grow with distance (1 m a ring near the centre, then 0.9% of the distance), so each cell subtends about the same angle from the centre; the vertex shader places every vertex by its
// world position and reads the finest level that covers it (blending into the next one near the edge of a level).
// the mesh density is a tier of the governor: NA segments round in the first band. Going outward each band halves the segments of the one inside it (down to MIN_NA) and its rings
// are spaced so a cell is as wide as it is deep; a band ends near the next BAND_EDGES radius (the last goes on to R_MAX), where its cells are wider than the pixel by 2x a band
let NA = 720, BANDS = [], BLOCKS = 1;
const BAND_EDGES = [3000, 15000, 75000], MIN_NA = 96;
function setDensity(na) {
  NA = na; BANDS = [];
  let n = na, start = 0;
  for (let b = 0; ; b++) {
    const q = 1 + (2 * Math.PI) / n, last = b >= BAND_EDGES.length || n % 2 !== 0 || n >> 1 < MIN_NA || (n >> 1) % 4 !== 0, edge = last ? R_MAX : BAND_EDGES[b];
    let il = 0, rs = start, nb;
    if (b === 0) { il = Math.round(n / (2 * Math.PI)); rs = il; nb = il + Math.ceil(Math.log(edge / il) / Math.log(q)); } else nb = Math.ceil(Math.log(edge / start) / Math.log(q));
    const end = rs * q ** (nb - il);
    BANDS.push({ n, q, il, rs, nb, r0: start, end });
    if (last) break;
    start = end; n >>= 1;
  }
  BLOCKS = BANDS[BANDS.length - 1].n / 4; // angular blocks, the same in every band
  for (const B of BANDS) B.bs = B.n / BLOCKS;
}
setDensity(NA);
// the radius of ring i of a band, and how many of a band's rings reach R (0 when the band starts beyond it)
const ringR = (B, i) => Math.min(i < B.il ? i : B.rs * B.q ** (i - B.il), R_VIS);
const bandRings = (B, R) => (R >= B.end ? B.nb : R <= B.r0 ? 0 : B.il > 0 ? (R <= B.il ? Math.ceil(R) : B.il + Math.ceil(Math.log(R / B.il) / Math.log(B.q))) : Math.ceil(Math.log(R / B.rs) / Math.log(B.q)));

// ---- the quality governor: the page holds ~16.7 ms a frame by stepping through TIERS (0 the best). A tier sets the mesh density (segments round), the
// pixel ratio, the multisampling of the precipitation target, the library sky (resolution factor, cloud scale, frames a second), the cube faces the water
// and dome mirror (size, and how often one is redrawn), and how many particles fall. Phones start at tier 2. It measures the frames that did work
// (rAF intervals, so a still picture counts for nothing) and, where the browser has EXT_disjoint_timer_query_webgl2, our own GPU ms; it steps down at
// once on a slow median, and up only after seconds of headroom, never into a tier that failed in the last 90 s.
const TIERS = [
  { rays: 1, na: 720, lres: 1024, dpr: 1.5, msaa: 4, skyRes: 1, skyFps: 30, cloud: 1, faceW: 256, faceO: 384, faceMs: 120, faceOMs: 100, part: 10000, spl: 1200 },
  { rays: 1, na: 528, lres: 1024, dpr: 1.25, msaa: 4, skyRes: 0.85, skyFps: 30, cloud: 0.75, faceW: 256, faceO: 256, faceMs: 160, faceOMs: 150, part: 7000, spl: 800 },
  { rays: 1, na: 384, lres: 512, dpr: 1, msaa: 2, skyRes: 0.7, skyFps: 30, cloud: 0.75, faceW: 192, faceO: 256, faceMs: 220, faceOMs: 220, part: 5000, spl: 600 },
  { rays: 0, na: 288, lres: 512, dpr: 1, msaa: 0, skyRes: 0.55, skyFps: 24, cloud: 0.5, faceW: 128, faceO: 192, faceMs: 300, faceOMs: 300, part: 3000, spl: 400 },
  { rays: 0, na: 192, lres: 512, dpr: 0.75, msaa: 0, skyRes: 0.45, skyFps: 20, cloud: 0.5, faceW: 128, faceO: 128, faceMs: 450, faceOMs: 450, part: 1500, spl: 200 },
];
// a phone, and every tier from the third down, is held to what a phone's memory carries: levels 512, no multisampled target, small mirror cubes, few particles, a small sky
for (let i = 0; i < TIERS.length; i++) if (PHONE || i >= 2) { const t = TIERS[i]; t.lres = 512; t.msaa = 0; t.faceW = Math.min(t.faceW, 128); t.faceO = Math.min(t.faceO, 128); t.part = Math.min(t.part, 3000); t.skyRes = Math.min(t.skyRes, 0.5); t.skyFps = Math.min(t.skyFps, 30); }
const GOV = { log: [], rebakeAt: 0, rebakeTimer: 0, tier: PHONE ? 2 : 0, pinned: false, ms: [], since: 0, lastBusy: 0, drawn: 0, skyDrew: false, failUntil: [], gpu: null, gpuSky: null, q: [], raf: 0, shown: '', fpsAt: 0 };
let QT = TIERS[GOV.tier], LVRES = QT.lres; // LVRES: the texels across a level (512 at the lower tiers)
setDensity(QT.na);
function applyTier(i) {
  GOV.tier = i; QT = TIERS[i];
  GOV.log.push(`${((performance.now() - T0) / 1000).toFixed(1)}s tier ${i}`); if (GOV.log.length > 40) GOV.log.shift();
  setDensity(QT.na); // the mesh is rebuilt on the next draw
  settleLevels();
  PART_MAX = QT.part; SPLASH_MAX = QT.spl;
  if (SKY.r) { SKY.size = ''; SKY.fresh = true; SKY.r.cloudScale = QT.cloud; applyRays(); }
  frame();
}
// the levels are baked again at a new resolution only when the tier's differs from the one on show, and not more than once in 10 s (a later tier change settles it then)
function settleLevels() {
  if (QT.lres === LVRES) return;
  const wait = GOV.rebakeAt + 10000 - performance.now();
  if (wait > 0) { if (!GOV.rebakeTimer) GOV.rebakeTimer = setTimeout(() => { GOV.rebakeTimer = 0; settleLevels(); }, wait + 20); return; }
  GOV.rebakeAt = performance.now(); GOV.log.push(`${((performance.now() - T0) / 1000).toFixed(1)}s levels ${LVRES} -> ${QT.lres}`);
  LVRES = QT.lres; GX.res = LVRES; freeAll(GX);
  if (LV) { dropLevels(LV); LV = null; }
  rebuild(false);
}
// iOS kills a WebGL context under memory pressure: say so, and start afresh when it can be had again (every texture and buffer went with it)
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); window.__ctxLost = (window.__ctxLost ?? 0) + 1; const st = $('status'); if (st) st.textContent = 'graphics context lost, restoring...'; });
canvas.addEventListener('webglcontextrestored', () => { window.__ctxRestored = true; location.reload(); });
window.__tris = () => ({ tris: TRI.last, calls: TRI.calls, frames: TRI.frames });
// a test stand: walk at place k looking yaw/pitch (radians), or orbit
window.__stand = (k = 0, yaw = 0, pitch = 0.05, mode = 'walk') => { if (mode !== pov) setPov(mode); if (mode === 'walk') { spot = k; moveEye(cur.spots[k].eye, false); view.yaw = yaw; view.pitch = pitch; showSpots(); } frame(); return cur.spots.map((p) => p.label); };
window.__tier = (i) => { GOV.pinned = i != null; applyTier(i ?? GOV.tier); return GOV.tier; };
const median = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1];
function govTick(now) { // each animation frame: note how long the last one took if it did any work, and step the tier
  const dt = now - GOV.raf; GOV.raf = now;
  const worked = GOV.drawn > 0 || GOV.skyDrew; GOV.drawn = 0; GOV.skyDrew = false;
  if (document.hidden || dt > 250 || dt <= 0 || !worked || building) return; // a stall (a bake, a hidden tab) is not the cost of drawing
  GOV.lastBusy = now; GOV.ms.push(dt); if (GOV.ms.length > 40) GOV.ms.shift();
  if (GOV.pinned || GOV.ms.length < 30 || now - GOV.since < 1500) return;
  const med = median(GOV.ms), p90 = GOV.ms.slice().sort((a, b) => a - b)[Math.floor(GOV.ms.length * 0.9)], gpu = GOV.gpu == null ? null : GOV.gpu + (GOV.gpuSky ?? 0) * QT.skyFps / 60;
  const p10 = GOV.ms.slice().sort((a, b) => a - b)[Math.floor(GOV.ms.length * 0.1)];
  // iOS low-power mode caps the animation frame at 30 Hz: frames steady at ~33 ms are the cap, not overload, unless the GPU time (where we can read it) says otherwise
  const capped = med > 31 && med < 36 && p10 > 30 && p90 < 37 && (gpu == null || gpu < 14);
  const slow = capped ? false : med > 20.5 || (gpu != null && gpu > 14);
  if (slow && GOV.tier < TIERS.length - 1) {
    if (now - GOV.since < 20000) GOV.failUntil[GOV.tier] = now + 90000; // a tier we only just climbed into did not hold
    GOV.since = now; GOV.ms = []; applyTier(GOV.tier + 1);
  } else if (!slow && GOV.tier > 0 && now - GOV.since > 6000 && med < 17.6 && p90 < 19.5 && !capped && (gpu == null || gpu < 6.5) && !(GOV.failUntil[GOV.tier - 1] > now)) {
    GOV.since = now; GOV.ms = []; applyTier(GOV.tier - 1);
  }
}
// our draw's GPU ms, where the browser lets us time it
const TQ = { ext: gl.getExtension('EXT_disjoint_timer_query_webgl2'), open: [] };
function tqBegin() { if (!TQ.ext || TQ.open.length > 3) return null; const q = gl.createQuery(); gl.beginQuery(TQ.ext.TIME_ELAPSED_EXT, q); return q; }
function tqEnd(q) { if (q) { gl.endQuery(TQ.ext.TIME_ELAPSED_EXT); TQ.open.push(q); } }
function tqPoll() {
  while (TQ.open.length && gl.getQueryParameter(TQ.open[0], gl.QUERY_RESULT_AVAILABLE)) {
    const q = TQ.open.shift();
    if (!gl.getParameter(TQ.ext.GPU_DISJOINT_EXT)) { const ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; GOV.gpu = GOV.gpu == null ? ms : GOV.gpu + (ms - GOV.gpu) * 0.1; }
    gl.deleteQuery(q);
  }
}
window.__gov = () => ({ tier: GOV.tier, na: NA, gpu: GOV.gpu && +GOV.gpu.toFixed(2), gpuSky: GOV.gpuSky && +GOV.gpuSky.toFixed(2), med: GOV.ms.length ? +median(GOV.ms).toFixed(1) : null, n: GOV.ms.length, phone: PHONE });
const HEIGHT_GLSL = `uniform highp sampler2DArray uHA; uniform vec2 uOrg; uniform float uExt[${NL}], uRes; uniform int uN;
float lvl(vec2 xz, int k, float fp) { return textureLod(uHA, vec3((xz - uOrg) / uExt[k] + 0.5, float(k)), max(0.0, log2(fp * uRes / uExt[k]))).x; } // fp: the footprint (m) this sample stands for, so the level is filtered to it
float Hat(vec2 xz, float fp, out int kk) { // the height (m) at a world position: the finest level that covers it, blended into the next near its edge
  vec2 d = abs(xz - uOrg); float m = max(d.x, d.y);
  int k = uN - 1;
  for (int i = ${NL - 2}; i >= 0; i--) if (i < uN - 1 && m <= 0.45 * uExt[i]) k = i;
  kk = k;
  float h = lvl(xz, k, fp);
  if (k < uN - 1) { float w = smoothstep(0.3 * uExt[k], 0.45 * uExt[k], m); if (w > 0.0) h = mix(h, lvl(xz, k + 1, fp), w); }
  return h;
}`;
const HAZE_GLSL = `uniform float uVis; // the weather's visibility (m): the land is wholly the sky's colour by then
float hazeAmt(float d) { return 1.0 - exp(-3.912 * d / uVis); } // the standard visibility law: 98% of the contrast gone at the visibility
uniform samplerCube uSkyC; uniform samplerCube uSkyF; uniform float uFogSky; // walking: the sky's own colour in the view direction, so far fogged land is the sky and leaves no band against it
vec3 fogCol(vec3 p, vec3 eye, vec3 hor) {
  if (uFogSky < 0.5) return hor;
  vec3 d = normalize(p - eye); d.y = max(d.y, 0.014); d = normalize(d); // just above the horizon (half a 64 px texel: lower and the filtering pulls in the library's dark ground): the sky's own colour at its edge (a higher clamp left the live sky's darker horizon band as a strip above the fogged land); the library's ground is not the sky
  vec3 c = vec3(0.0); // averaged across 9 bearings, ±12 degrees: the sky's grain (the library's dither, varying with bearing) would streak the haze vertically
  for (int i = -4; i <= 4; i++) { float a = float(i) * 0.052, ca = cos(a), sa = sin(a); vec3 q = vec3(d.x * ca - d.z * sa, d.y, d.x * sa + d.z * ca); c += texture(uSkyF, vec3(q.x, q.y, -q.z)).rgb; }
  return pow(c / 9.0, vec3(2.2)); // the fog cube: a tiny cube of the same sky, all six faces redrawn with every sky frame from the same eased state, so the haze is the sky's broad colour and never lags it
}`;
// where the mesh's vertices stand: band b has rows of NA segments, row 0 and the last a skirt (the same ring hung below the surface, to close the seam with the next band), the rows between rings 0..nb
const RING_GLSL = `uniform int uNA, uNb; uniform float uRs, uIL, uQ, uRB;
vec3 ringAt(int vid, vec2 mid, out float r) { // xy: the ground position; z: how far this vertex hangs below the surface
  int ri = vid / uNA, j = vid - ri * uNA, ring = clamp(ri - 1, 0, uNb);
  float fi = float(ring); r = min(fi < uIL ? fi : uRs * pow(uQ, fi - uIL), uRB);
  float a = 6.283185307 * float(j) / float(uNA);
  return vec3(mid + r * vec2(cos(a), sin(a)), (ri == 0 || ri == uNb + 2) ? 0.012 * r + 1.0 : 0.0);
}`;
// the heights of the mesh (the Earth's curve in), read from the levels once for each eye position and land into a buffer (transform feedback); the draw reads them as an attribute
const BAKE_VS = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DArray;
${HEIGHT_GLSL}
uniform vec2 uMid; uniform float uFp; // uFp: the footprint a vertex stands for, per metre of distance, that of the finest band in every band: a blurred far height would lift the plain above the water
${RING_GLSL}
out float vH;
void main() {
  float r; vec3 p = ringAt(gl_VertexID, uMid, r);
  int k; float h = Hat(p.xy, max(1.0, uFp * r), k); // a cell of the finest band is about this wide (0.0105 r at 720 segments)
  vH = h - r * r / ${2 * R_EARTH}.0; // the Earth's curve: lowered by d^2 / 2R
  gl_Position = vec4(0.0); gl_PointSize = 1.0;
}`;
const TERRAIN_VS = `#version 300 es
precision highp float; precision highp int;
layout(location = 0) in float aH;
uniform mat4 uView, uProj; uniform vec2 uMid;
${RING_GLSL}
out vec3 vPos; out vec2 vXZ;
void main() {
  float r; vec3 p = ringAt(gl_VertexID, uMid, r);
  vPos = vec3(p.x, aH - p.z, p.y);
  vXZ = p.xy;
  gl_Position = uProj * uView * vec4(vPos, 1.0);
}`;
// the weather on the land: fog (extinction per land unit, from the eased haze, rain and snow), and the lightning, on the library's own clock and hash so a flash lands with the sky's
const WX_GLSL = `uniform float uFogK, uT, uThunder;
float hash11w(float n) { return fract(sin(n) * 43758.5453123); }
float flashOf() { float c = floor(uT * 0.55), ph = fract(uT * 0.55), p1 = hash11w(c); return p1 > mix(1.05, 0.55, uThunder) ? exp(-ph * 9.0) * (0.65 + 0.35 * sin(ph * 70.0 + p1 * 30.0)) : 0.0; }`;
const TERRAIN_FS = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DArray;
${WX_GLSL}
${HEIGHT_GLSL}
${HAZE_GLSL}
in vec3 vPos; in vec2 vXZ; uniform sampler2DArray uSA; uniform vec2 uMid; uniform vec3 uEye, uSun, uSunCol, uSkyCol, uGndCol, uHorCol; out vec4 o;
void main() {
  int k, k2; float fw = length(fwidth(vXZ));
  Hat(vXZ, 0.0, k);
  float e = max(uExt[k] / uRes, fw); // the step of the slope: a texel, or a pixel's footprint when that is wider
  float dhdx = (Hat(vXZ + vec2(e, 0.0), e, k2) - Hat(vXZ - vec2(e, 0.0), e, k2)) / (2.0 * e) - (vXZ.x - uMid.x) / ${R_EARTH}.0; // the surface as drawn: the curve tilts it away from the centre
  float dhdz = (Hat(vXZ + vec2(0.0, e), e, k2) - Hat(vXZ - vec2(0.0, e), e, k2)) / (2.0 * e) - (vXZ.y - uMid.y) / ${R_EARTH}.0;
  vec3 n = normalize(vec3(-dhdx, 1.0, -dhdz));
  vec3 alb = vec3(0.14);
  // light that shows detail: a low raking sun, cast shadows marched through the height map, and a cavity term
  // (darker in hollows and gullies, lighter on ridges) from the height around this point; both baked per level (see SHADE_FS)
  vec2 sh = textureLod(uSA, vec3((vXZ - uOrg) / uExt[k] + 0.5, float(k)), max(0.0, log2(fw * uRes / uExt[k]))).xy;
  float sun = max(dot(n, uSun), 0.0) * sh.x, cav = sh.y;
  float sky = 0.5 + 0.5 * n.y, skyAO = 0.75 + 0.35 * cav; // the dome above and the ground below (the library's own light measure)
  // shadowed sides: more sky light, plus a soft fill from opposite the sun so their shape still reads
  vec3 fillDir = normalize(vec3(-uSun.x, 0.4, -uSun.z));
  float fill = max(dot(n, fillDir), 0.0);
  vec3 col = alb * (uSunCol * 2.4 * sun + mix(uGndCol, uSkyCol, sky) * 0.9 * skyAO + uHorCol * 0.45 * fill) * (0.85 + 0.25 * cav);
  float d = length(vPos - uEye);
  vec3 hor = fogCol(vPos, uEye, uHorCol); // the sky's colour in this direction (linear)
  col = mix(col, hor, hazeAmt(d)); // the slider's haze, and the visibility
  float fl = flashOf(); vec3 fc = vec3(0.85, 0.9, 1.1) * fl;
  col += alb * fc * 4.0 * (0.4 + 0.6 * n.y); // a flash lights the land
  col = mix(col, hor + fc * 0.35, 1.0 - exp(-uFogK * d)); // the weather's fog toward the sky's own colour
  o = vec4(pow(col, vec3(1.0 / 2.2)), 1.0);
}`;
const tprog = program(TERRAIN_VS, TERRAIN_FS, 'terrain');
// the baked light: per height texel of each level, the sun's cast shadow (marched through the height map) and the cavity term; redone only when the land or sun change
const SHADE_FS = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DArray;
uniform sampler2DArray uHA; uniform float uL, uSize, uOut; uniform vec3 uSun; out vec4 o;
float H(vec2 uv) { return textureLod(uHA, vec3(uv, uL), 0.0).x; }
void main() {
  vec2 vUV = gl_FragCoord.xy / uOut;
  float py = H(vUV), res = uOut;
  vec2 d2 = normalize(uSun.xz);
  float slope = uSun.y / length(uSun.xz), vis = 1.0, t = 2.0 / res;
  for (int k = 0; k < 40; k++) {
    vec2 p = vUV + d2 * t;
    if (max(abs(p.x - 0.5), abs(p.y - 0.5)) > 0.5) break;
    float above = py + slope * t * uSize + 2.0 - H(p);
    vis = min(vis, clamp(above / (t * uSize * 0.25) + 0.5, 0.0, 1.0));
    if (vis <= 0.0) break;
    t *= 1.12;
  }
  float r = 6.0 / res, sum = 0.0;
  for (int k = 0; k < 8; k++) { float a = float(k) * 0.785398; sum += H(vUV + r * vec2(cos(a), sin(a))); }
  o = vec4(vis, clamp((py - sum / 8.0) / (r * uSize * 0.6), -1.0, 1.0), 0.0, 1.0);
}`;
const sprog = program(FULL_VS, SHADE_FS, 'shade');
// a set of levels: the heights and the light of each, as layers of two array textures, centred on `org` (world metres)
let LSID = 0;
function levelSet(depth) {
  const mkArr = (internal) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, t);
    const mips = internal === gl.R32F ? Math.log2(LVRES) + 1 : 1; // the heights are filtered down to the footprint of a mesh cell
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, mips, internal, LVRES, LVRES, depth);
    const f = linearFloat ? gl.LINEAR : gl.NEAREST;
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, internal !== gl.R32F ? gl.LINEAR : linearFloat ? gl.LINEAR_MIPMAP_LINEAR : gl.NEAREST_MIPMAP_NEAREST);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, internal === gl.R32F ? f : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };
  return { h: mkArr(gl.R32F), sh: mkArr(gl.RG16F), n: 0, org: [0, 0], key: null, id: ++LSID, ver: 0 };
}
function dropLevels(L) { gl.deleteTexture(L.h); gl.deleteTexture(L.sh); }
// a baked land into layer k of the height array (resampled to LRES when it was baked coarser, while a slider is moving)
function toLayer(L, k, land) {
  L.ver++;
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, L.h, 0, k);
  gl.viewport(0, 0, LVRES, LVRES);
  const p = cprog('down');
  gl.useProgram(p);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, land.tex); gl.uniform1i(gl.getUniformLocation(p, 'uSrc'), 0);
  gl.uniform2f(gl.getUniformLocation(p, 'uOutSize'), LVRES, LVRES);
  gl.bindVertexArray(emptyVao);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.deleteFramebuffer(fb);
}
function ensureShade(L) { return ph('ensureShade', () => ensureShade1(L)); }
function ensureShade1(L) {
  const key = SUNB.map((x) => x.toFixed(3)).join(',') + '|' + L.n + '|' + L.org;
  if (L.key === key) return;
  gl.disable(gl.DEPTH_TEST);
  gl.useProgram(sprog);
  const U = (n) => gl.getUniformLocation(sprog, n);
  gl.uniform1f(U('uOut'), LVRES); gl.uniform3f(U('uSun'), ...SUNB);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, L.h); gl.uniform1i(U('uHA'), 0);
  gl.bindVertexArray(emptyVao);
  gl.viewport(0, 0, LVRES, LVRES);
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  for (let k = 0; k < L.n; k++) {
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, L.sh, 0, k);
    gl.uniform1f(U('uL'), k); gl.uniform1f(U('uSize'), LEVELS_M[k]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  gl.deleteFramebuffer(fb);
  L.key = key;
}
// the mesh: each band is (nb + 3) rows of its n vertices (indexed once, in BLOCKS blocks of angle, each ring by ring: the rings out to R_VIS are one range of a block, and a view that sees part of the circle draws only its blocks)
const MESH = { bands: null, ib: null, key: '', vis: null }, TRI = { n: 0, last: 0, calls: 0, frames: 0 }; // TRI: what the last frame drew (a debug count)
function ensureMesh() {
  if (MESH.bands === BANDS) return;
  if (MESH.bands) { for (const B of MESH.bands) { gl.deleteVertexArray(B.vao); gl.deleteBuffer(B.hbuf); } gl.deleteBuffer(MESH.ib); }
  MESH.bands = BANDS; MESH.key = ''; MESH.vis = null;
  let total = 0;
  for (const B of BANDS) { B.stride = (B.nb + 2) * B.bs * 6; B.ioff = total; total += B.stride * BLOCKS; }
  const idx = new Uint32Array(total);
  for (const B of BANDS) {
    const n = B.n;
    for (let blk = 0; blk < BLOCKS; blk++) {
      let k = B.ioff + blk * B.stride;
      for (let r = 0; r < B.nb + 2; r++)
        for (let jj = 0; jj < B.bs; jj++) {
          const j = blk * B.bs + jj, j1 = (j + 1) % n, a = r * n + j, bb = r * n + j1, c = (r + 1) * n + j, d = (r + 1) * n + j1;
          idx[k++] = a; idx[k++] = c; idx[k++] = bb; idx[k++] = bb; idx[k++] = c; idx[k++] = d;
        }
    }
  }
  MESH.ib = gl.createBuffer();
  gl.bindVertexArray(null);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, MESH.ib);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
  for (const B of BANDS) {
    B.hbuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, B.hbuf);
    gl.bufferData(gl.ARRAY_BUFFER, (B.nb + 3) * B.n * 4, gl.STATIC_COPY);
    B.vao = gl.createVertexArray();
    gl.bindVertexArray(B.vao);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, MESH.ib);
    gl.bindBuffer(gl.ARRAY_BUFFER, B.hbuf);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 1, gl.FLOAT, false, 0, 0);
  }
  gl.bindVertexArray(null);
}
const hprog = (() => { // the height bake: transform feedback of vH, nothing drawn
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl.VERTEX_SHADER, BAKE_VS, 'bake vs'));
  gl.attachShader(p, compile(gl.FRAGMENT_SHADER, '#version 300 es\nprecision highp float; out vec4 o; void main() { o = vec4(0.0); }', 'bake fs'));
  gl.transformFeedbackVaryings(p, ['vH'], gl.SEPARATE_ATTRIBS);
  return link(p, 'bake');
})();
const TFO = gl.createTransformFeedback();
// the heights of every mesh vertex, once for each centre, extent of the land and levels (not every frame)
function bakeMesh(mid, L) { return ph('bakeMesh', () => bakeMesh1(mid, L)); }
function bakeMesh1(mid, L) {
  const key = [mid[0], mid[1], R_VIS, NA, L.id, L.ver, L.n, L.org[0], L.org[1], LVRES].join();
  if (key === MESH.key) return;
  MESH.key = key; MESH.vis = null;
  gl.bindVertexArray(null);
  gl.bindBuffer(gl.ARRAY_BUFFER, null); // a buffer bound as transform feedback output cannot also be bound as ARRAY_BUFFER (the last band's was, left by ensureMesh or ensureVis: its heights were never written, so the far land stayed flat at 0 above the curved water)
  gl.useProgram(hprog);
  setMesh(hprog, mid, L);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, L.h); gl.uniform1i(gl.getUniformLocation(hprog, 'uHA'), 0);
  gl.enable(gl.RASTERIZER_DISCARD);
  gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, TFO);
  for (const B of BANDS) {
    setBand(hprog, B);
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, B.hbuf);
    gl.beginTransformFeedback(gl.POINTS);
    gl.drawArrays(gl.POINTS, 0, (B.nb + 3) * B.n);
    gl.endTransformFeedback();
  }
  gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null);
  gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null);
  gl.disable(gl.RASTERIZER_DISCARD);
}
// (pure, so it can run in the worker) bands: [{ n, nb, bs, r: the ring radii, a: the baked heights }]
function visCompute(bandsIn, B0n, eyeY, water, BLOCKS, VIS_CH, VIS_MARGIN, R_EARTH) {
  const H = new Float32Array(B0n).fill(-1e9), bands = [];
  for (const B of bandsIn) {
    const n = B.n, a = B.a, T = new Float32Array((B.nb + 1) * n), s = B0n / n;
    for (let i = 0; i <= B.nb; i++) {
      const r = B.r[i], wl = water - (r * r) / (2 * R_EARTH);
      for (let j = 0; j < n; j++) T[i * n + j] = r > 0 ? (Math.max(a[(i + 1) * n + j], wl) - eyeY) / r : -1e9;
    }
    const blocks = Array.from({ length: BLOCKS }, () => []);
    for (let c0 = 0; c0 < B.nb; c0 += VIS_CH) {
      const c1 = Math.min(B.nb, c0 + VIS_CH);
      for (let blk = 0; blk < BLOCKS; blk++) {
        const j0 = blk * B.bs;
        let mx = -1e9, mn = 1e9;
        for (let i = c0; i <= c1; i++) for (let jj = 0; jj <= B.bs; jj++) mx = Math.max(mx, T[i * n + ((j0 + jj) % n)]);
        for (let q = j0 * s; q <= (j0 + B.bs) * s; q++) mn = Math.min(mn, H[q % B0n]);
        if (mx < mn - VIS_MARGIN) continue;
        const l = blocks[blk], last = l[l.length - 1];
        if (last && last[1] === c0) last[1] = c1; else l.push([c0, c1]);
      }
      for (let i = c0; i < c1; i++)
        for (let j = 0; j < n; j++) { const t = Math.min(T[i * n + j], T[i * n + ((j + 1) % n)]); for (let q = j * s; q < (j + 1) * s; q++) if (t > H[q]) H[q] = t; }
    }
    bands.push(blocks);
  }
  return bands;
}
// the worker: the horizon tables and the places, off the main thread (the functions are sent as source; they are pure)
const WK = (() => {
  const src = `const visCompute = (${visCompute}); const waterSpots = (${waterSpots}); const peakSpot = (${peakSpot});
onmessage = (e) => { const m = e.data; let r; try { r = m.k === 'vis' ? visCompute(...m.a) : { w: waterSpots(...m.a), p: peakSpot(...m.a) }; } catch (x) { r = { error: String(x) }; } postMessage({ id: m.id, r }); };`;
  let w = null, id = 0; const pend = new Map();
  try { w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' }))); w.onmessage = (e) => { pend.get(e.data.id)?.(e.data.r); pend.delete(e.data.id); }; } catch { w = null; }
  return { run(k, a, tr = []) { return new Promise((res) => { if (!w) { res(k === 'vis' ? visCompute(...a) : { w: waterSpots(...a), p: peakSpot(...a) }); return; } const i = ++id; pend.set(i, res); w.postMessage({ id: i, k, a }, tr); }); } };
})();
// what the eye can see, once for each eye and land (walk): going outward ring by ring, the highest elevation (as a tangent from the eye) seen so far in each direction; a piece of mesh (a block of angle, VIS_CH rings)
// whose own highest point is below that is behind nearer land or water, and is not drawn. The surface is the land or the water, whichever is higher. The ranges of rings to draw for each band and block are made
// in the worker: until they arrive the last ones stand (or, after a new mesh, everything is drawn).
const VIS_CH = 12, VIS_MARGIN = 0.003, VIS = { busy: false };
function ensureVis(eyeY, water) {
  const key = MESH.key + '|' + eyeY + '|' + water;
  if (MESH.vis?.key === key) return MESH.vis;
  if (!VIS.busy && MESH.bands) visJob(key, eyeY, water);
  return MESH.vis;
}
async function visJob(key, eyeY, water) {
  VIS.busy = true;
  const mk = MESH.key;
  try {
    await fenced();
    if (MESH.key !== mk) return;
    gl.bindVertexArray(null);
    const bands = [];
    for (const B of BANDS) {
      const a = new Float32Array((B.nb + 3) * B.n), r = new Float64Array(B.nb + 1);
      gl.bindBuffer(gl.ARRAY_BUFFER, B.hbuf);
      gl.getBufferSubData(gl.ARRAY_BUFFER, 0, a);
      for (let i = 0; i <= B.nb; i++) r[i] = ringR(B, i);
      bands.push({ n: B.n, nb: B.nb, bs: B.bs, r, a });
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    const out = await WK.run('vis', [bands, BANDS[0].n, eyeY, water, BLOCKS, VIS_CH, VIS_MARGIN, R_EARTH], bands.map((b) => b.a.buffer));
    if (MESH.key === mk && !out.error) { MESH.vis = { key, bands: out }; frame(); }
  } finally { VIS.busy = false; }
}
// draw the bands out to R_VIS (with the program's own uniforms set by setBand); `view` (walk: the eye is the centre) is the heading and half the horizontal field in radians, so blocks wholly outside it are skipped;
// `vis` the ranges to draw from ensureVis
function drawRings(p, view, vis) {
  const hb = Math.PI / BLOCKS;
  BANDS.forEach((B, bi) => {
    const nr = bandRings(B, R_VIS);
    if (nr <= 0) return;
    setBand(p, B);
    gl.bindVertexArray(B.vao);
    const sz = B.bs * 6;
    for (let blk = 0; blk < BLOCKS; blk++) {
      if (view) { const d = Math.abs(((((blk + 0.5) * 2 * hb - view.a) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI); if (d > view.half + hb + 0.03) continue; }
      for (const [c0, c1] of vis ? vis.bands[bi][blk] : [[0, B.nb]]) {
        const e = Math.min(c1, nr);
        if (c0 >= e) continue;
        const from = c0 === 0 && bi > 0 ? 0 : 1 + c0, to = 1 + e + (e === B.nb ? 1 : 0); // strips: 0 the inner skirt, 1.. the rings, the last the outer skirt
        gl.drawElements(gl.TRIANGLES, (to - from) * sz, gl.UNSIGNED_INT, (B.ioff + blk * B.stride + from * sz) * 4);
        TRI.n += ((to - from) * sz) / 3; TRI.calls++;
      }
    }
  });
}
// the uniforms every program that draws on the mesh shares, and those of one band
function setMesh(p, mid, L) {
  const U = (n) => gl.getUniformLocation(p, n);
  gl.uniform1f(U('uRB'), R_VIS);
  gl.uniform2f(U('uMid'), ...mid);
  if (L) { gl.uniform2f(U('uOrg'), ...L.org); gl.uniform1fv(U('uExt'), LEVELS_M); gl.uniform1i(U('uN'), L.n); gl.uniform1f(U('uRes'), LVRES); }
}
function setBand(p, B) {
  const U = (n) => gl.getUniformLocation(p, n);
  gl.uniform1i(U('uNA'), B.n); gl.uniform1i(U('uNb'), B.nb); gl.uniform1f(U('uRs'), B.rs); gl.uniform1f(U('uIL'), B.il); gl.uniform1f(U('uQ'), B.q); gl.uniform1f(U('uFp'), 7.56 / BANDS[0].n);
}

// ---- water: a dark blue cylinder, its top at the demo's water level, its wall down to the base ----
const WATER_VS = `#version 300 es
precision highp float;
uniform mat4 uView, uProj; uniform vec2 uMid; uniform float uW; out vec3 vPos; out vec3 vN;
${RING_GLSL}
void main() { // the same rings as the land, flat at the water level and lowered by the same curve
  float r; vec3 p = ringAt(gl_VertexID, uMid, r);
  vPos = vec3(p.x, uW - r * r / ${2 * R_EARTH}.0, p.y);
  vN = vec3(0.0, 1.0, 0.0);
  gl_Position = uProj * uView * vec4(vPos, 1.0);
}`;
// The water's top is shaded as the library's sea is (ported from takustaqu/atmosphere, MIT, src/shaders/sky.ts "Sea": see LICENSES.md): a mirror of the live
// sky cubemap, Fresnel against the water's own dark green-blue, the key light's path scattered by the slopes of swell and wind chop, whitecaps in high wind.
// Changed: waves stand at world positions (metres / 1.6, the library's eye-height unit) so they do not follow the eye; the clouds are mirrored too (the
// cubemap holds them); the mirror's own sun/moon term is the key light from LIGHT; no cloud shadows, fog bend or polarizer; the wind's heading is the lab's axes.
const WATER_FS = `#version 300 es
precision highp float;
${WX_GLSL}
${HAZE_GLSL}
in vec3 vPos; in vec3 vN; uniform vec3 uEye, uSun, uSunCol, uSkyCol, uHorCol, uKey; uniform float uWind, uRain, uDay, uSunVis, uPxAng, uHaveSky, uWalk, uMurk; out vec4 o;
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
    vec2 wdir = normalize(vec2(-1.0, -0.15)); // the wind's heading: toward the west (-x), as the library's clouds and snow go; waves travel along it (phase k.p - w.t)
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
      foamCol = mix(foamCol, vec3(dot(uHorCol, vec3(0.333))) * 1.1, uMurk); // under a grey sky (clouds over the sun, thick air) the foam is only as bright as the grey air around it
      lin = mix(lin, foamCol, foam);
    }
    col = lin;
  }
  float d = length(vPos - uEye);
  vec3 hor = fogCol(vPos, uEye, uHorCol);
  col = mix(col, hor, hazeAmt(d));
  float fl = flashOf(); vec3 fc = vec3(0.85, 0.9, 1.1) * fl;
  col += uSkyCol * fc * 0.3;
  col = mix(col, hor + fc * 0.35, 1.0 - exp(-uFogK * d));
  o = vec4(pow(col, vec3(1.0 / 2.2)), 1.0);
}`;
const wprog = program(WATER_VS, WATER_FS, 'water');

// the middle of each body of water: cells below the level inside the disc, joined 4-ways into bodies; a body's middle is the water cell
// farthest from any shore (so a crescent's middle stays on water). Bodies under 0.2% of the land are left out.
function waterSpots(H, R, level, size, EYE) {
  const S = 512, k = R / S;
  const wet = new Uint8Array(S * S);
  for (let j = 0; j < S; j++)
    for (let i = 0; i < S; i++) {
      const x = (i + 0.5) / S - 0.5, z = (j + 0.5) / S - 0.5;
      wet[j * S + i] = x * x + z * z < 0.25 && H[Math.floor(j * k) * R + Math.floor(i * k)] < level ? 1 : 0;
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
    spots.push({ eye: [x, level + EYE, z], area: n, r: Math.hypot(x, z) });
  }
  spots.sort((a, b) => a.r - b.r);
  return spots.slice(0, 8).map((p, k) => ({ label: `lake ${k + 1}` + (k === 0 ? ' (nearest)' : ''), eye: p.eye, water: true }));
}
// the top of the peak nearest the centre: a cell higher than every cell within ~5% of the land, in the upper half of the heights above the water
function peakSpot(H, R, level, size, EYE) {
  const S = 256, k = R / S, h = new Float32Array(S * S), w = Math.max(2, Math.round(S * 0.05));
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) h[j * S + i] = H[Math.floor(j * k) * R + Math.floor(i * k)];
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
      if (top) best = { r, eye: [x * size, v + EYE, z * size] };
    }
  return best ? [{ label: 'peak (nearest)', eye: best.eye }] : [];
}
let spot = 0; // the place list's choice (an index into cur.spots, -1 when the eye is somewhere else): a shortcut that writes the camera's distance and angle
// the water level (the config's `sea`, in metres) and the places to stand that follow from it: the centre, the nearest peak, then the middle of each
// body of water, nearest the centre first. `at` ([distance, angle] from the camera) stands there (a new config); otherwise the eye stays where it is.
let waterSeq = 0;
async function applyWater(keep = spot, animate = true, at = null) {
  const { b } = cur, size = cur.size, seq = ++waterSeq;
  cur.water = config.sea;
  const cell = (x, z) => b.S[Math.min(b.Sres - 1, Math.max(0, Math.floor((z / size + 0.5) * b.Sres))) * b.Sres + Math.min(b.Sres - 1, Math.max(0, Math.floor((x / size + 0.5) * b.Sres)))];
  const standAt = (x, z) => [x, Math.max(cell(x, z), cur.water) + EYE, z]; // above the water, never in it
  const centre = [0, Math.max(cur.centreH, cur.water) + EYE, 0];
  const sp = await WK.run('spots', [b.S.slice(), b.Sres, cur.water, size, EYE]); // a newer call (the slider moved on) takes over
  if (seq !== waterSeq) return;
  cur.spots = [{ label: 'centre', eye: centre }, ...sp.p, ...sp.w];
  // standing on water when something changes: if the point under us is still water, stay put (only the height follows
  // the water); if land has come up under us, go to the nearest water by the shortest way; if no water is left, go to
  // the centre. The highlighted place is the body of water whose middle is nearest. Standing at the centre stays there.
  const here = eyeTo ?? eye;
  if (at) {
    const a = (at[1] * Math.PI) / 180;
    moveEye(standAt(at[0] * Math.cos(a), at[0] * Math.sin(a)), false);
    spot = cur.spots.findIndex((p) => Math.hypot(p.eye[0] - eye[0], p.eye[2] - eye[2]) < 1);
  } else if (keep < 0) {
    moveEye(standAt(here[0], here[2]), animate);
  } else if (animate && cur.spots[keep]?.water) {
    let to = [here[0], cur.water + EYE, here[2]];
    if (cell(here[0], here[2]) >= cur.water) {
      // land under us: the nearest water cell inside the disc, searched on a 512 grid
      const S = 512;
      let bd = Infinity;
      for (let j = 0; j < S; j++)
        for (let i = 0; i < S; i++) {
          const x = ((i + 0.5) / S - 0.5) * size, z = ((j + 0.5) / S - 0.5) * size;
          if (x * x + z * z > size * size / 4) continue;
          const dd = (x - here[0]) ** 2 + (z - here[2]) ** 2;
          if (dd < bd && cell(x, z) < cur.water) { bd = dd; to = [x, cur.water + EYE, z]; }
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
  if (!animate) { eye = eyeTo.slice(); relevel(); return; }
  if (gliding) return;
  gliding = true;
  let last = performance.now();
  const step = (now) => {
    const k = 1 - Math.exp(-(now - last) / 120);
    last = now;
    eye = eye.map((x, j) => x + (eyeTo[j] - x) * k);
    drawNow();
    if (Math.hypot(...eye.map((x, j) => x - eyeTo[j])) > 1e-4) requestAnimationFrame(step);
    else { eye = eyeTo.slice(); gliding = false; drawNow(); relevel(); }
  };
  requestAnimationFrame(step);
}
const SUN = (() => { const v = [0.8, 0.32, 0.5], l = Math.hypot(...v); return v.map((x) => x / l); })(); // the key light's direction (lab axes: +x east, +z south); set from the sky each frame (updateLight), this is the default before it
// the light from the sky (library light API): key colour, and the dome's colours, linear; read from the live sky's eased state each frame (updateLight)
const LIGHT = { sun: [1, 0.93, 0.8], sky: [0.35, 0.45, 0.6], gnd: [0.1, 0.12, 0.15], hor: [0.25, 0.62, 0.82], rain: 0, snow: 0, wind: 0, thunder: 0, fogK: 0, day: 1, sunVis: 1, sunDir: [0.8, 0.32, -0.5], sunPos: [0, -1, 0], moonPos: [0, -1, 0], sunSeen: 1, moonSeen: 1, sunBody: [1, 0.95, 0.8] };
const SUNB = SUN.slice(); // the sun the shade was last baked for (the live sky moves it, the bake follows at most 5 times a second)
const setLightUniforms = (p, U) => {
  gl.uniform3f(U('uSunCol'), ...LIGHT.sun); gl.uniform3f(U('uSkyCol'), ...LIGHT.sky); gl.uniform3f(U('uGndCol'), ...LIGHT.gnd); gl.uniform3f(U('uHorCol'), ...LIGHT.hor);
  gl.uniform1f(U('uFogSky'), pov === 'walk' && skyReady ? 1 : 0); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_CUBE_MAP, skyTex); gl.uniform1i(U('uSkyC'), 2); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_CUBE_MAP, fogTex); gl.uniform1i(U('uSkyF'), 3); gl.activeTexture(gl.TEXTURE0);
  gl.uniform1f(U('uFogK'), 0); gl.uniform1f(U('uT'), SKY.T); gl.uniform1f(U('uThunder'), LIGHT.thunder); // the weather's fog (walk only) and the lightning's clock
};
const FOV0 = (50 * Math.PI) / 180, FOV_MIN = (24 * Math.PI) / 180, FOV_MAX = (85 * Math.PI) / 180; // vertical field of view: narrower than before, so the edges stretch less
let FOV = FOV0; // a pinch or the wheel changes it within limits (first person)
// from above, a long lens: a wide one stretches anything near the window's edge (a ball into an egg) by 1/cos of its angle off the middle
const FOV_ORBIT = (20 * Math.PI) / 180;
function showSpots() {
  placeSel.innerHTML = '';
  if (!cur?.spots) return;
  placeSel.hidden = pov !== 'walk';
  if (spot < 0) placeSel.append(Object.assign(el('option', '', 'here'), { value: -1 }));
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
// the weather's visibility in metres, as the library gives it (km: from its preset or the config's object), eased with the sky's own state (its haze runs from 20 km down); none from above
function visibilityM() { return pov !== 'walk' ? 1e12 : walkVisM(); }
function walkVisM() {
  const w = config.sky.weather, pres = typeof w === 'string' ? window.__atmo?.WEATHER_PRESETS?.[w] : w;
  return (pres?.visibility ?? 30) * 1000; // visibility alone sets how far one sees; precipitation only makes rain or snow
}
function fitTarget() {
  const rim = (cur.water ?? 0) - R_VIS ** 2 / (2 * R_EARTH), ty = rim + 0.4 * R_VIS; // the middle of the dome
  const asp = canvas.clientWidth / canvas.clientHeight;
  const half = Math.min(FOV_ORBIT / 2, Math.atan(Math.tan(FOV_ORBIT / 2) * asp));
  return { ty, dist: (R_VIS / Math.sin(half)) * 1.3 }; // the whole dome in the window, with room for its dimensions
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
  curve: `uniform sampler2D uSrc; uniform vec3 uP; void main() { float h = texture(uSrc, gl_FragCoord.xy / uOutSize).x / uP.z; // uP.z: the height (m) the curve works around
    h = pow(max(h, 0.0), uP.x); outColor = vec4((0.5 + (h - 0.5) * uP.y) * uP.z, 0.0, 0.0, 1.0); }`,
  terraces: `uniform sampler2D uSrc; uniform vec3 uP; void main() { float h = texture(uSrc, gl_FragCoord.xy / uOutSize).x;
    float t = h / uP.x, w = 0.02 + 0.48 * uP.y; // uP.x: the height of a step (m)
    outColor = vec4((floor(t) + smoothstep(0.5 - w, 0.5 + w, fract(t))) * uP.x, 0.0, 0.0, 1.0); }`,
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
  stamp: `uniform sampler2D uA, uB; uniform vec2 uShift; uniform float uVRes, uBase, uK; uniform int uMode;
    void main() {
      vec2 uv = gl_FragCoord.xy / uOutSize; float a = texture(uA, uv).x;
      ivec2 q = ivec2(floor(uv * uVRes)) - ivec2(uShift); int n = int(uVRes);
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
        vec2 q = (uv - 0.5 + 0.5 * uOff) / uP.x * 3.0 + uP.w * vec2(7.13, 3.71); // uP.x: the region size in land widths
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
      else if (uMode == 4) r = a * mix(1.0, b * uP.y, uP.x); // uP.y: 1 / the other land's declared height
      else if (uMode == 5) { float s = texture(uBA, uv).x; r = s + (a - s) * mix(1.0, b * uP.y, uP.x); }
      else if (uMode == 7) r = a - uP.x * max(b, 0.0);
      else if (uMode == 8) { // uBA: this land, lightly blurred, so gullies do not count as cliffs; uP: slope (degrees), height (m), softness, the land's width (m)
        vec2 e = 1.0 / uOutSize, g = vec2(texture(uBA, uv + vec2(e.x, 0.0)).x - texture(uBA, uv - vec2(e.x, 0.0)).x, texture(uBA, uv + vec2(0.0, e.y)).x - texture(uBA, uv - vec2(0.0, e.y)).x) / (2.0 * e);
        float deg = degrees(atan(length(g) / uP.w)), ws = 1.0 + uP.z * 30.0, wh = 1.0 + uP.z * 120.0;
        float ts = uP.x >= 90.0 ? 0.0 : smoothstep(uP.x - ws, uP.x + ws, deg), th = uP.y >= 8000.0 ? 0.0 : smoothstep(uP.y - wh, uP.y + wh, texture(uBA, uv).x);
        r = mix(a, b, max(ts, th)); // g: metres per uv
      }
      else if (uMode == 6) {
        vec2 e = 1.0 / uOutSize;
        vec2 g = vec2(texture(uB, uv + vec2(e.x, 0.0)).x - texture(uB, uv - vec2(e.x, 0.0)).x, texture(uB, uv + vec2(0.0, e.y)).x - texture(uB, uv - vec2(0.0, e.y)).x) / (2.0 * e);
        r = texture(uA, uv + uP.x * g).x; // g: metres per uv; uP.x: strength / width / width (a shift of strength metres for a slope of 1, in uv)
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
  gl.uniform2f(U('uOff'), ...OFFV);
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
// config := { version: 6, land, sea, sky: { weather }, camera: walk { distance, angle, yaw, pitch, time } | orbit { yaw, pitch, range, time } }
// land   := [ step, ... ]          the first step is a source; a land nests to any depth through `with`
// step   := { op, seed?, ...values, with?: land }
// camera := { mode: 'walk', distance, angle, yaw, pitch } | { mode: 'orbit', yaw, pitch, range }   (angles in degrees, lengths in metres; a walk stands `distance` from the centre at `angle`, like a cone)
// Everything is polar, centred on the land, in metres; the land is built to a fixed radius (R_VIS). Every height is in metres; `sea` is the water level in metres.
// An older config (no `version`) is converted by migrateUnits (migrate.js) in `validate`.
// land_1 = the source; land_k = filter(land_{k-1}), or merge(land_{k-1}, with). No step rescales the land.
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
const TIME0 = 17.5; // the default time of day (hours)
const WALK0 = { mode: 'walk', distance: 0, angle: 0, yaw: 0, pitch: 3, time: TIME0 };
function validCamera(c, E, N) {
  if (c === undefined) return { ...WALK0 };
  if (!isObj(c)) { E.push('camera: an object { mode, ... }'); return { ...WALK0 }; }
  const keys = { walk: ['mode', 'distance', 'angle', 'yaw', 'pitch', 'time'], orbit: ['mode', 'yaw', 'pitch', 'range', 'time'] }[c.mode];
  if (!keys) { E.push(`camera: mode must be 'walk' or 'orbit'`); return { ...WALK0 }; }
  for (const k of Object.keys(c)) if (!keys.includes(k)) E.push(`camera (${c.mode}): unknown key '${k}'`);
  const yaw = isNum(c.yaw) ? c.yaw : c.mode === 'walk' ? 0 : 34;
  const time = rangeOf(c.time, 0, 24, TIME0, 'camera time', N);
  if (c.mode === 'walk') return { mode: 'walk', distance: rangeOf(c.distance, 0, 100000, 0, 'camera distance', N), angle: rangeOf(c.angle, 0, 360, 0, 'camera angle', N), yaw, pitch: rangeOf(c.pitch, -80, 80, 3, 'camera pitch', N), time };
  const out = { mode: 'orbit', yaw, pitch: rangeOf(c.pitch, 0, 80, 31.5, 'camera pitch', N), time };
  if (c.range !== undefined) out.range = rangeOf(c.range, 200, 5000000, 2000, 'camera range', N);
  return out;
}
// the one place a config is read: fills every default, clamps values with a note, and reports every problem (nothing is dropped silently)
const WEATHERS = ['clear', 'fair', 'summer', 'dappled', 'overcast', 'fog', 'rain', 'thunderstorm', 'snow', 'typhoon']; // the library's weather names
// the weather: a preset's name, or an object in the library's own words (observation units)
const WX_RANGE = { cloudCover: [0, 1], precipitation: [0, 100], windSpeed: [0, 40], thunder: [0, 1], visibility: [0.05, 300] };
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
// the night sky and the rest of what the sky shows: one defaults table (the panel's switches write 0 or these; the config's absent keys read these)
// meteors are a ZHR in the thousands: a ZHR counts the whole sky and a view covers a fraction of it, so a watchable rate is not a real shower's
const CELESTIALS = ['dark-sky', 'rural', 'suburban', 'city', 'perseids', 'geminids', 'aurora']; // the library's celestial names
const SKY_DEFAULT = { celestial: { bortle: 2, meteors: 3000, radiant: null, aurora: 0.5 }, rays: 1, contrails: 0.15 };
const CEL_RANGE = { bortle: [1, 9], meteors: [0, 20000], aurora: [0, 1] };
function validCelestial(c, E, N) {
  if (c === undefined) return { ...SKY_DEFAULT.celestial };
  if (typeof c === 'string') { if (!CELESTIALS.includes(c)) E.push(`sky celestial must be one of ${CELESTIALS.join(', ')}, or an object { bortle, meteors, radiant, aurora }`); return CELESTIALS.includes(c) ? c : { ...SKY_DEFAULT.celestial }; }
  if (!isObj(c)) { E.push('sky celestial must be a preset name or an object'); return { ...SKY_DEFAULT.celestial }; }
  const o = { ...SKY_DEFAULT.celestial };
  for (const k of Object.keys(c)) {
    if (k === 'radiant') { if (c[k] === null || (Array.isArray(c[k]) && c[k].length === 2 && c[k].every(Number.isFinite))) o[k] = c[k]; else E.push('radiant must be null or [elevation, azimuth] in radians'); }
    else if (CEL_RANGE[k]) o[k] = rangeOf(c[k], ...CEL_RANGE[k], SKY_DEFAULT.celestial[k], 'celestial ' + k, N);
    else E.push(`unknown key '${k}' in sky celestial`);
  }
  return o;
}
function validate(cfg) {
  const E = [], N = [];
  if (!isObj(cfg)) { E.push('config must be an object { land, sea, sky, camera }'); cfg = {}; }
  if (cfg.version === undefined || cfg.version === 2 || cfg.version === 3 || cfg.version === 4 || cfg.version === 5) cfg = migrateConfig(cfg, N);
  else if (cfg.version !== 6) E.push(`unknown config version ${cfg.version}`);
  if ('haze' in cfg) { N.push('haze is gone: visibility (in the sky) sets how far one sees'); cfg = { ...cfg }; delete cfg.haze; }
  for (const k of Object.keys(cfg)) if (!['version', 'land', 'sea', 'sky', 'camera'].includes(k)) E.push(`unknown key '${k}' in config`);
  const out = { version: 6, land: validLand(cfg.land, 'land', E, N) };
  out.sea = rangeOf(cfg.sea, -4000, 8000, 0, 'sea', N);
  const sk = isObj(cfg.sky) ? cfg.sky : {};
  if (cfg.sky !== undefined && !isObj(cfg.sky)) E.push("'sky' must be an object { weather, celestial, rays, contrails }");
  for (const k of Object.keys(sk)) if (!['weather', 'celestial', 'rays', 'contrails'].includes(k)) E.push(`unknown key '${k}' in sky` + (k === 'time' ? ' (time is in camera)' : ''));
  out.sky = { weather: validWeather(sk.weather, E, N), celestial: validCelestial(sk.celestial, E, N), rays: rangeOf(sk.rays, 0, 1, SKY_DEFAULT.rays, 'sky rays', N), contrails: rangeOf(sk.contrails, 0, 1, SKY_DEFAULT.contrails, 'sky contrails', N) };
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
function setConfig(raw) { // (the ribbon and sliders follow, once they exist)
  const v = validate(raw);
  problems = { errors: v.errors, notes: v.notes, built: new Set() };
  config = v.errors.length ? complete(TEMPLATES[0].config) : v.cfg;
  window.__skyChanged?.(); window.__syncSky?.();
  return v;
}
setConfig(TEMPLATES[0].config);
const landName = (list) => list.map((st) => OPS[st.op].name + (st.with ? ` (${landName(st.with)})` : st.lands ? ` (${st.lands.map(landName).join(' | ')})` : '')).join(' > ');
const nameOf = (c) => landName(c.land);

// ---- the stack: each land is cached by its steps so far (and size); a land is { tex: heights in metres, res }. No step rescales: a step's output is in metres. ----
// A land stays on the GPU. Its height range (a block reduction) and a small CPU copy (S, up to 512 across, point-sampled) are read back only when
// something asks for it (the final land: walls, water, places, centre).
async function gpuRange(src, res) {
  const B = Math.ceil(res / 16), p = cprog('range'), t = tex(B, B, null), fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
  gl.viewport(0, 0, B, B);
  gl.useProgram(p);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src); gl.uniform1i(gl.getUniformLocation(p, 'uSrc'), 0);
  gl.uniform2f(gl.getUniformLocation(p, 'uOutSize'), B, B);
  gl.bindVertexArray(emptyVao);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  const px = await readAsync(B, B, gl.RGBA, gl.FLOAT, Float32Array, 4);
  gl.deleteFramebuffer(fb); gl.deleteTexture(t);
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < px.length; i += 4) { if (px[i] < lo) lo = px[i]; if (px[i + 1] > hi) hi = px[i + 1]; }
  return [lo, hi];
}
async function smallOf(src, res, S) {
  const r = cpass('small', { uSrc: src }, (U) => gl.uniform1f(U('uK'), res / S), S), px = await readAsync(S, S, gl.RED, gl.FLOAT, Float32Array, 1);
  gl.deleteFramebuffer(r.fb); gl.deleteTexture(r.t);
  return px;
}
// a land stays on the GPU; load() reads its small copy S and its range lo..hi back (asynchronously), once
function lazyLand(t, res) {
  const Sres = Math.min(res, 512);
  return { tex: t, res, Sres, S: null, lo: 0, hi: 0, async load() { if (this.S) return; this.S = await smallOf(t, res, Sres); [this.lo, this.hi] = await gpuRange(t, res); } };
}
// a step's raw bake becomes a land; nothing is rescaled
function finish(raw) { if (raw.fb) gl.deleteFramebuffer(raw.fb); return lazyLand(raw.tex, raw.res); }
function dropLand(l) { gl.deleteTexture(l.tex); if (l.shade) gl.deleteTexture(l.shade.tex); }
// a small seeded generator
function rngOf(seed) { let a = (seed * 2654435761 + 12345) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
async function sourceLand(st, size, X, ctx) {
  const d = OPS[st.op];
  if (ctx.raw && (st.op === 'cone' || st.op === 'island')) st = { ...st, distance: 0, angle: 0 }; // a scatter copy is centred; the stamp places it
  const raw = await bake(d, { size, seed: st.seed ?? 0, p: vals(d.params, st), res: X.res ?? LRES });
  return finish(raw); // every source gives metres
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
  return finish(acc);
}
// round: stride keeps the lattice at most 25x25; the same lattice serves both passes, so it is a true opening (never raises, idempotent)
function roundLand(land, st, size, label) {
  const R = Math.max(1, (st.radius * land.res) / 2), stride = Math.max(1, Math.round(R / 12)), pxW = (size * DEMO) / land.res; // metres per texel
  const set = (pass) => (U) => { gl.uniform1f(U('uR'), R); gl.uniform1f(U('uStride'), stride); gl.uniform1f(U('uPxW'), pxW); gl.uniform1f(U('uAmount'), st.amount); gl.uniform1i(U('uPass'), pass); };
  const e = cpass('round', { uSrc: land.tex, uOrig: land.tex }, set(0), land.res);
  const o = cpass('round', { uSrc: e.t, uOrig: land.tex }, set(1), land.res);
  gl.deleteFramebuffer(e.fb); gl.deleteTexture(e.t);
  return finish({ tex: o.t, res: land.res, fb: o.fb });
}
// gullies: our own filter (gullies.glsl); uSlope converts metres per uv to tan of the slope (1 / the land's width in metres)
async function gulliesProg() { const p = (cprogs.gullies ??= program(FULL_VS, PRELUDE + (await text('gullies.glsl')), 'combine gullies')); await ready(p); return p; }
function gulliesLand(_prog, land, st, size, label) {
  const p = vals(OPS.gullies.params, st);
  const r = cpass('gullies', { uSrc: land.tex }, (U) => { gl.uniform1fv(U('uV'), [...p, 0, 0]); gl.uniform1f(U('uSeed'), st.seed ?? 0); gl.uniform1f(U('uSlope'), 1 / (size * DEMO)); }, land.res);
  return finish({ tex: r.t, res: land.res, fb: r.fb });
}
// the height a land declares: its source's `height` (the largest of a range); a land without one counts as 1
function declaredHeight(list) {
  const h = list?.[0]?.height, v = isRange(h) ? Math.max(...h) : h;
  return isNum(v) && v > 0 ? v : 1;
}
async function stepLand(land, st, size, X, label, ctx) {
  const d = OPS[st.op];
  if (d.group === 'filter') {
    if (d.own === 'gullies') return gulliesLand(await gulliesProg(), land, st, size, label);
    if (st.op === 'round') return roundLand(land, st, size, label);
    if (st.op === 'blur' || st.op === 'sharpen') {
      const sigma = Math.max(0.5, (st.radius * land.res) / 2), b = blurFull(land.tex, sigma, land.res);
      if (st.op === 'blur') return finish({ tex: b.t, res: land.res, fb: b.fb });
      const r = cpass('sharpen', { uSrc: land.tex, uB: b.t }, (U) => gl.uniform1f(U('uAmount'), st.amount), land.res);
      gl.deleteFramebuffer(b.fb); gl.deleteTexture(b.t);
      return finish({ tex: r.t, res: land.res, fb: r.fb });
    }
    const p = vals(d.params, st), r = cpass(d.own, { uSrc: land.tex }, (U) => gl.uniform3f(U('uP'), p[0], p[1], p[2] ?? 0), land.res);
    return finish({ tex: r.t, res: land.res, fb: r.fb });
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
    multiply: [st.strength, 1 / declaredHeight(st.with), 0, 0], carve: [st.depth, 0, 0, 0], replace: [st.slope, st.height, st.softness, size * DEMO], mask: [st.strength, 1 / declaredHeight(st.with), 0, 0],
    warp: [(st.strength * 0.5) / (size * DEMO), 0, 0, 0], // strength arrives as a fraction of the land's radius (toL)
  }[st.op];
  const out = cpass('mix', { uA: land.tex, uB: other.tex, uBA: bA, uBB: bB }, (U) => { gl.uniform1i(U('uMode'), d.mode); gl.uniform4f(U('uP'), ...P4); }, res);
  const raw = { tex: out.t, res, fb: out.fb };
  for (const t of tmp) gl.deleteTexture(t);
  return finish(raw);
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
const SCATTER_CAP = 2000;
async function scatterLand(land, st, size, X, label, ctx) {
  const res = land.res, Lm = (size * DEMO) / 2, seed = (st.seed ?? 0) * 1000003 + ctx.salt * 7919 + 99;
  const [s0, s1] = isRange(st.spacing) ? st.spacing : [st.spacing, st.spacing], cs = Math.max(s0, s1);
  const kid = st.with[0], place = (n, whole) => { const v = kid[n]; return isRange(v) ? v : typeof v === 'number' ? [v, v] : whole; }; // a number is one place; a range a region
  const rKid = isRange(kid.radius) ? Math.max(...kid.radius) : typeof kid.radius === 'number' ? kid.radius : 0; // the whole land, inset so no copy is cut by the rim
  const [d0, d1] = place('distance', [0, 40 * cs]), [a0, a1] = place('angle', [0, 360]), span = a1 >= a0 ? a1 - a0 : a1 + 360 - a0, e = st.evenness, give = Math.round(5 + 295 * e);
  const need = 0.4 + 0.6 * e, slack = d1 - d0 < 1e-6 ? cs / 2 : 0; // evenness 0 lets centres crowd to 0.4 of the spacing, 1 holds the full spacing
  const reach = Math.min(40, Math.ceil((d1 + slack) / cs) + 1), cells = [];
  for (let j = -reach; j <= reach; j++) for (let i = -reach; i <= reach; i++) cells.push([i, j, i * i + j * j]);
  cells.sort((p, q) => p[2] - q[2] || p[1] - q[1] || p[0] - q[0]);
  const pts = [], sp = [], vsel = [];
  let capped = false;
  let tSlice = performance.now();
  for (const [ci, cj] of cells) {
    if (performance.now() - tSlice > 8) { await yieldMain(); tSlice = performance.now(); }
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
  const [ox, oz] = X.off;
  for (const [pi, p] of pts.entries()) {
    if (Math.abs(p[0] - ox) > Lm + rKid || Math.abs(p[1] - oz) > Lm + rKid) continue; // a copy wholly outside this bake
    const v = vars[Math.floor(vsel[pi] * nV)];
    if (pi % 8 === 7) await fenced();
    const out = cpass('stamp', { uA: acc.tex, uB: v.tex }, (U) => {
      gl.uniform2f(U('uShift'), Math.round(((p[0] - ox) / Lm / 2) * v.res), Math.round(((p[1] - oz) / Lm / 2) * v.res)); gl.uniform1f(U('uVRes'), v.res); gl.uniform1f(U('uBase'), 0);
      gl.uniform1i(U('uMode'), st.how === 'sum' ? 1 : 0); gl.uniform1f(U('uK'), st.softness);
    }, res);
    if (acc !== land) { gl.deleteFramebuffer(acc.fb); gl.deleteTexture(acc.tex); }
    acc = { tex: out.t, res, fb: out.fb };
  }
  const out = finish(acc);
  if (capped && isRange(kid.distance) && kid.distance[1] < 40 * cs) out.note = `scatter: capped at ${SCATTER_CAP} copies (raise spacing or narrow the distance)`; // on the whole plane the copies simply end where the nearest ones do
  return out;
}
// a step as the pipeline reads it: lengths in metres become fractions of the land's radius (size is in DEMO units); heights stay in metres
function toL(st, size) {
  const d = OPS[st.op], Lm = (size * DEMO) / 2;
  if (st.op === 'scatter') return st;
  const o = { ...st };
  for (const q of d.params) if (q.m && typeof o[q.n] === 'number' && !(q.n === 'distance' && q.polar === undefined)) o[q.n] /= Lm;
  return o;
}
async function landOf(list, size, X, ctx = { salt: 0, raw: false }) {
  const prevOff = OFFV, Lm0 = (size * DEMO) / 2;
  OFFV = ctx.raw ? [0, 0] : [X.off[0] / Lm0, X.off[1] / Lm0]; // a scatter copy is baked centred; the stamp places it
  try { return await landOf1(list, size, X, ctx); } finally { OFFV = prevOff; }
}
async function landOf1(list, size, X, ctx) {
  const keyOf = (k) => JSON.stringify([size, X.res, X.off, ctx.salt, ctx.raw, list.slice(0, k)]);
  const get = async (k, make) => {
    const key = keyOf(k);
    let l = X.cache.get(key);
    if (l) X.cache.delete(key); else { l = await make(); await fenced(); }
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
// the land to show: the final land, in metres
const buildFinal = (c, X) => landOf(c.land, MAP_M / DEMO, { res: LRES, ...X, off: [0, 0] }); // the map: the land round the centre, for places
const GX = { cache: new Map(), used: new Set(), res: LVRES, off: [0, 0] };
function trim(X, trash, cap = 8) {
  for (const [k, l] of X.cache) { if (X.cache.size <= cap) break; if (!X.used.has(k)) { X.cache.delete(k); trash.push(l); } }
}
function freeAll(X) { for (const l of X.cache.values()) dropLand(l); X.cache.clear(); }

// the view as the config keeps it
function snapshot() {
  const r = (x) => +x.toFixed(3), deg = (x) => +((x * 180) / Math.PI).toFixed(2);
  const e = eyeTo ?? eye;
  const camera = pov === 'walk' ? { mode: 'walk', distance: +Math.hypot(e[0], e[2]).toFixed(1), angle: +((((Math.atan2(e[2], e[0]) * 180) / Math.PI) + 360) % 360).toFixed(2), yaw: deg(view.yaw), pitch: deg(view.pitch) } : { mode: 'orbit', yaw: deg(orbit.yaw), pitch: deg(orbit.pitch), range: Math.round(orbit.dist) };
  return { version: 6, land: config.land, sea: config.sea, sky: config.sky, camera: { ...camera, time: +config.camera.time.toFixed(3) } };
}
let hashTimer = 0;
function scheduleHash() {
  clearTimeout(hashTimer);
  hashTimer = setTimeout(() => { try { history.replaceState(null, '', '#c=' + encodeURIComponent(JSON.stringify(snapshot()))); } catch {} }, 300);
}

// the levels on show: the same land at nested extents, centred on `org` (the eye in walk, the target from above); the outer ones are baked from nothing each time (their lands are not kept)
let LV = null;
const originNow = () => (pov === 'walk' ? [(eyeTo ?? eye)[0], (eyeTo ?? eye)[2]] : [orbit.tx, orbit.tz]);
async function bakeLevels(c, L, org, n, X0 = GX, from = 0) {
  const X = { ...X0, off: org }, t0 = performance.now();
  for (let k = from; k < n; k++) {
    const Xk = k >= 4 ? { ...X, cache: new Map(), used: new Set() } : X;
    const land = await landOf(c.land, LEVELS_M[k] / DEMO, Xk);
    toLayer(L, k, land);
    if (k >= 4) freeAll(Xk);
    await fenced();
    if (k === 3 && n > 4 && !L.n) { // the first build shows the near levels as soon as they are baked, and the rest arrive after
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, L.h); gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
      Object.assign(L, { n: 4, org, key: null, ver: L.ver + 1 }); frame();
    }
  }
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, L.h);
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  await fenced();
  Object.assign(L, { n, org, key: null, ver: L.ver + 1 });
  window.__bake = { levels: n, from, ms: Math.round(performance.now() - t0) };
}
// the levels R needs (each reaches half its extent from the centre), and how many the next bake makes
const levelsFor = (R) => { for (let n = 1; n < NL; n++) if (0.5 * LEVELS_M[n - 1] >= R + 200) return Math.max(n, 4); return NL; };
const nBake = () => (resCap === Infinity ? levelsFor(rGoal) : 4);
function radiusGoal() {
  const sea = cur.water ?? config.sea ?? 0, hEye = Math.max(EYE, eye[1] - sea), H = Math.max(0, cur.top - sea);
  rGoal = Math.max(2000, Math.min(R_MAX, 3570 * (Math.sqrt(hEye) + Math.sqrt(H))));
}
// ease R_VIS toward its goal (about 0.6 s), held to what is baked; true while it is still moving
function easeRadius() {
  radiusGoal();
  const now = performance.now(), dt = Math.min(100, now - rLast); rLast = now;
  const cap = resCap !== Infinity || LV.n >= NL ? R_MAX : 0.5 * LEVELS_M[LV.n - 1] - 200, to = Math.min(rGoal, cap);
  if (rSnap) { rSnap = false; R_VIS = to; return false; }
  R_VIS += (to - R_VIS) * (1 - Math.exp(-dt / 200));
  if (Math.abs(to - R_VIS) < 0.003 * to) { R_VIS = to; return false; }
  return true;
}
// the eye or target has moved far from the levels' centre: bake them again round the new one
let releveling = false;
async function relevel() {
  if (!cur || !LV || releveling) return;
  const o = originNow();
  if (building) return; // the build in progress ends with the right centre
  const moved = Math.max(Math.abs(o[0] - LV.org[0]), Math.abs(o[1] - LV.org[1])) >= (pov === 'walk' ? 100 : 1), n = nBake(), more = n > LV.n; // moved far, or R has reached a level not yet baked
  if (!moved && !more) return;
  releveling = true; building = true;
  try { await bakeLevels(structuredClone(config), LV, moved ? o : LV.org, Math.max(n, moved ? 0 : LV.n), GX, moved ? 0 : LV.n); } catch (e) { lastError = String(e); } finally { building = false; releveling = false; }
  frame();
}
async function build(live = false) {
  const c = structuredClone(config);
  if (!live) { $('status').textContent = 'baking ' + nameOf(c) + '...'; await new Promise((r) => setTimeout(r, 20)); }
  for (const k of Object.keys(CFS)) cprog(k);
  await readyAll();
  const trash = [];
  GX.used = new Set(); GX.res = Math.min(LVRES, resCap); problems.built = new Set();
  const b = await buildFinal(c, GX);
  await b.load();
  const R = b.Sres, mid = Math.floor(R / 2), centreH = b.S[mid * R + mid];
  cur = { b, size: MAP_M };
  $('status').textContent = ''; showNotes();
  const lo = b.lo, hi = b.hi;
  cur.base = Math.min(lo, c.sea) - 0.08 * Math.max(1, hi - lo);
  cur.top = Math.max(hi, c.sea);
  Object.assign(cur, { lo, hi, centreH });
  cur.water = c.sea; radiusGoal(); if (!live) rSnap = true; // a new world stands at its size; a live change eases
  if (!live) {
    const cm = c.camera, w = cm.mode === 'walk';
    const rad = (x) => (x * Math.PI) / 180;
    pov = cm.mode; view.yaw = w ? rad(cm.yaw) : 0; view.pitch = w ? rad(cm.pitch) : 0.05;
    fit();
    orbit.yaw = w ? 0.6 : rad(cm.yaw); orbit.pitch = w ? 0.55 : rad(cm.pitch);
    if (cm.range != null) { orbit.dist = cm.range; orbit.ty = (lo + hi) / 2; } // a saved range frames the land itself (fit's target is the dome's middle, far above it)
    povLabel(); updateBar();
  } else if (needFit) {
    const full = needFit === 'full'; needFit = false;
    if (full) fit(); else glideOrbit();
  }
  await applyWater(spot, live, live ? null : c.camera.mode === 'walk' ? [c.camera.distance, c.camera.angle] : [0, 0]); // a live change glides to the new place; a new config stands where its camera says (an orbit stands at the centre)
  LV ??= levelSet(NL);
  await bakeLevels(c, LV, originNow(), nBake());
  trim(GX, trash);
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

// ---- the interface: one glass panel (land, camera, sky), a compass strip, an editor drawer, a step catalogue ----
function mk(tag, css, text) { const e = document.createElement(tag); if (css) e.style.cssText = css; if (text != null) e.textContent = text; return e; }
function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
const drawer = $('drawer'), hint = $('hint');
const DEG = Math.PI / 180, clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const svg = (d, n = 18) => `<svg width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const IC = { // one icon set: 24 grid, 1.8 stroke, round
  clouds: svg('<path d="M7 18a4 4 0 0 1-.5-7.97A5.5 5.5 0 0 1 17 8.5 4.5 4.5 0 0 1 17.5 18z"/>'),
  wind: svg('<path d="M3 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h7"/>'),
  visibility: svg('<path d="M4 7h16M2 12h14M6 17h14"/>'),
  rain: svg('<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>'),
  snow: svg('<path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9M9.5 4.5L12 7l2.5-2.5M9.5 19.5L12 17l2.5 2.5"/>'),
  aurora: svg('<path d="M4 20c1-6 1-10 4-14M9 20c1-5 2-9 6-13M15 20c0-5 2-8 5-10"/>'),
  meteors: svg('<path d="M20 4L7 17M20 4l-6 1M20 4l-1 6M5 12l-2 2M10 19l-2 2"/>'),
  rays: svg('<circle cx="12" cy="12" r="3.2"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>'),
  contrails: svg('<path d="M3 17c6 0 9-1 13-5M16 12l5-2.5M16 12l2.5 5"/>'),
  stars: svg('<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.7 1.8L21.5 18.5l-1.8.7L19 21l-.7-1.8-1.8-.7 1.8-.7z"/>'),
  orbit: svg('<path d="M3 9l9-5 9 5-9 5-9-5z"/><path d="M3 9v6l9 5 9-5V9"/>'),
  walk: svg('<path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="2.8"/>'),
  fit: svg('<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>'),
  edit: svg('<path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4"/>'),
  down: svg('<path d="M6 9l6 6 6-6"/>'),
  panel: svg('<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>'),
  grip: svg('<circle cx="9" cy="6" r="1.2"/><circle cx="15" cy="6" r="1.2"/><circle cx="9" cy="12" r="1.2"/><circle cx="15" cy="12" r="1.2"/><circle cx="9" cy="18" r="1.2"/><circle cx="15" cy="18" r="1.2"/>'),
  more: svg('<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>'),
  trash: svg('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
  up2: svg('<path d="M12 19V5M6 11l6-6 6 6"/>'),
  down2: svg('<path d="M12 5v14M6 13l6 6 6-6"/>'),
  power: svg('<path d="M12 3v8M6.4 6.6a8 8 0 1 0 11.2 0"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  close: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  sun: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
  copy: svg('<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/>'),
};
const iconBtn = (icon, label, cls = '') => { const b = el('button', 'ico ' + cls); b.type = 'button'; b.innerHTML = icon; b.title = label; b.setAttribute('aria-label', label); return b; };
const skyParts = {}; // the sky block's controls: the time ribbon, the preset select, the four weather sliders
{
  const grp = (icon, word, ...rest) => { // an icon with its slider and value: one row, never wrapped apart
    const g = el('div', 'srow'), i = icon instanceof Node ? icon : el('span', 'gi'); if (!(icon instanceof Node)) i.innerHTML = icon;
    i.title = word; i.setAttribute('aria-label', word); g.append(i, ...rest); return g;
  };
  // time: a ribbon of hours that slides under a fixed mark (the land study's sun control): drag or scroll either way, it wraps round midnight
  const clock = (h, short) => {
    const m = Math.round(((h % 24) + 24) % 24 * 60) % 1440;
    if (!short && m === 0) return 'midnight'; if (!short && m === 720) return 'noon';
    const hr = Math.floor(m / 60) % 12 || 12;
    return `${hr}${m % 60 ? ':' + String(m % 60).padStart(2, '0') : ''} ${m < 720 ? 'am' : 'pm'}`;
  };
  const cv = el('canvas', 'ribbon'); cv.setAttribute('role', 'slider'); cv.setAttribute('aria-label', 'time of day'); cv.title = 'time of day: drag or scroll';
  const PER = 420, RISE = 5.5, SET = 18.5; // pixels to one day; the hours of sunrise and sunset the ribbon's light turns at
  const setTime = (h) => { config.camera.time = ((h % 24) + 24) % 24; window.__skyChanged(true); scheduleHash(); };
  const drawRibbon = () => {
    const dpr = devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight; if (!w) return;
    if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
    const at = config.camera.time / 24, n = 24, ink = '#f3f6f9', gold = '#f2c46d', edge = (x) => Math.max(0, Math.min(1, (Math.min(x, w - x) - 18) / 30)); // a label fades out toward the ends before it can reach them
    // day white, night black, under the hours: the light at each hour along the ribbon (dawn and dusk soft, about an hour)
    for (let x = 0; x < w; x += 2) {
      const hr = ((((at + (x - w / 2) / PER) * 24) % 24) + 24) % 24, day = Math.min(1, Math.max(0, Math.min(hr - RISE, SET - hr) / 1.2 + 0.5));
      const g = Math.round(14 + day * 226); c.fillStyle = `rgb(${g},${g},${g})`; c.fillRect(x, 0, 2, h);
    }
    c.globalCompositeOperation = 'difference'; // the hours stay legible on white and black alike
    c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.font = '12px system-ui, sans-serif'; c.fillStyle = ink; c.strokeStyle = ink; c.lineWidth = 1;
    for (let k = Math.floor((at - w / 2 / PER - 1) * n); k <= (at + w / 2 / PER + 1) * n; k++) {
      const x = w / 2 + (k / n - at) * PER; if (x < -30 || x > w + 30) continue;
      const major = ((k % 3) + 3) % 3 === 0, e = edge(x);
      c.globalAlpha = (major ? 0.9 : 0.45) * (0.3 + 0.7 * e); c.beginPath(); c.moveTo(x, h - 3); c.lineTo(x, h - (major ? 11 : 7)); c.stroke();
      const mid = clamp((Math.abs(x - w / 2) - 12) / 18, 0, 1); // and out of the mark's way
      if (major && e * mid > 0.03) { c.globalAlpha = 0.9 * e * mid; c.fillText(clock(k, true), x, h - 15); }
    }
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    // sunrise and sunset: small marks at the top edge, pointing the way the sun goes
    c.fillStyle = gold;
    for (let d = -1; d <= 1; d++) for (const [hr, up] of [[RISE, true], [SET, false]]) {
      const x = w / 2 + ((hr / 24 + d) - at) * PER; if (x < 8 || x > w - 8) continue;
      c.globalAlpha = 0.95 * edge(x) ** 0.5; c.beginPath();
      if (up) { c.moveTo(x - 4, 9); c.lineTo(x + 4, 9); c.lineTo(x, 3); } else { c.moveTo(x - 4, 3); c.lineTo(x + 4, 3); c.lineTo(x, 9); }
      c.fill();
    }
    c.globalAlpha = 1;
    c.strokeStyle = gold; c.lineWidth = 2.5; c.beginPath(); c.moveTo(w / 2, 11); c.lineTo(w / 2, h - 1); c.stroke();
  };
  let glide = 0, drag = null;
  cv.addEventListener('pointerdown', (e) => { cancelAnimationFrame(glide); cv.setPointerCapture(e.pointerId); drag = { x: e.clientX, v: config.camera.time, last: e.clientX, at: performance.now(), speed: 0 }; });
  cv.addEventListener('pointermove', (e) => {
    if (!drag) return; const now = performance.now(), dt = Math.max(1, now - drag.at);
    drag.speed = 0.7 * drag.speed + 0.3 * (-(e.clientX - drag.last) / PER / dt); drag.last = e.clientX; drag.at = now; // dragging right: the mark reads earlier
    setTime(drag.v - ((e.clientX - drag.x) / PER) * 24);
  });
  cv.addEventListener('pointerup', () => {
    const d = drag; drag = null; if (!d || performance.now() - d.at > 80 || Math.abs(d.speed) < 1e-5) return;
    let speed = d.speed * 24, t = performance.now();
    const go = (now) => { const dt = now - t; t = now; setTime(config.camera.time + speed * dt); speed *= Math.exp(-dt / 320); if (Math.abs(speed) > 5e-5) glide = requestAnimationFrame(go); };
    glide = requestAnimationFrame(go);
  });
  cv.addEventListener('pointercancel', () => { drag = null; });
  cv.addEventListener('wheel', (e) => { e.preventDefault(); setTime(config.camera.time + (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) / 60); }, { passive: false });
  const w = el('select', 'sel'); w.title = 'weather preset'; w.setAttribute('aria-label', 'weather preset');
  for (const id of [...WEATHERS, 'custom']) { const o = el('option', '', id); o.value = id; w.append(o); }
  const wx = el('div', 'wx'), ctl = {}, outs = {};
  const slider = (key, lo, hi, step) => { const i = document.createElement('input'); i.type = 'range'; i.min = lo; i.max = hi; i.step = step; i.setAttribute('aria-label', key); ctl[key] = i; outs[key] = el('output', '', ''); return i; };
  const paint = (i) => i.style.setProperty('--p', ((i.value - i.min) / (i.max - i.min)) * 100 + '%');
  // the precipitation slider is logarithmic: 0 at the far left, then 0.1 to 100 mm/h over the rest (config keeps mm/h)
  const mmOf = (pos) => (pos <= 0 ? 0 : 0.1 * 1000 ** ((pos - 1) / 99)), posOf = (mm) => (mm < 0.05 ? 0 : 1 + 99 * Math.log10(Math.min(mm, 100) / 0.1) / 3);
  // the visibility slider is logarithmic too: 50 m to 300 km (config keeps km)
  const kmOf = (pos) => 0.05 * 6000 ** (pos / 100), posOfKm = (km) => (100 * Math.log10(Math.max(0.05, Math.min(km, 300)) / 0.05)) / Math.log10(6000);
  const fmt = {
    cloudCover: (x) => Math.round(x * 100) + '%',
    precipitation: (mm) => (mm < 1 ? mm.toFixed(2) : mm < 10 ? mm.toFixed(1) : Math.round(mm)) + ' mm/h',
    windSpeed: (x) => x.toFixed(x % 1 ? 1 : 0) + ' m/s',
    visibility: (km) => (km < 1 ? Math.round(km * 1000) + ' m' : (km < 10 ? km.toFixed(1) : Math.round(km)) + ' km'),
  };
  slider('cloudCover', 0, 1, 0.01); slider('precipitation', 0, 100, 1); slider('windSpeed', 0, 30, 0.5); slider('visibility', 0, 100, 1);
  // rain or snow: the precipitation icon is the toggle
  let ptype = 'rain';
  const tg = el('button', 'gi tog'); tg.type = 'button';
  const showType = () => { tg.innerHTML = IC[ptype]; tg.title = `precipitation: ${ptype} (tap for ${ptype === 'rain' ? 'snow' : 'rain'})`; tg.setAttribute('aria-label', tg.title); };
  const toPos = { precipitation: posOf, visibility: posOfKm }, fromPos = { precipitation: (x) => +mmOf(x).toPrecision(2), visibility: (x) => +kmOf(x).toPrecision(2) };
  wx.append(
    grp(IC.clouds, 'clouds', ctl.cloudCover, outs.cloudCover),
    grp(tg, 'precipitation', ctl.precipitation, outs.precipitation),
    grp(IC.wind, 'wind', ctl.windSpeed, outs.windSpeed),
    grp(IC.visibility, 'visibility', ctl.visibility, outs.visibility),
  );
  const valuesOf = () => { // the weather's values: an object's own, or a preset's
    const wv = config.sky.weather, p = typeof wv === 'object' ? wv : window.__atmo?.WEATHER_PRESETS?.[wv] ?? {};
    return { cloudCover: p.cloudCover ?? 0.5, precipitation: p.precipitation ?? 0, precipitationType: p.precipitationType ?? 'rain', windSpeed: p.windSpeed ?? 2, visibility: p.visibility ?? 30, thunder: p.thunder ?? 0 };
  };
  const shown = (v) => { for (const k of Object.keys(fmt)) outs[k].textContent = fmt[k](v[k]); };
  const sync = () => {
    cv.setAttribute('aria-valuetext', clock(config.camera.time)); drawRibbon();
    w.value = typeof config.sky.weather === 'string' ? config.sky.weather : 'custom';
    const v = valuesOf(); for (const k of Object.keys(ctl)) { ctl[k].value = toPos[k] ? toPos[k](v[k]) : v[k]; paint(ctl[k]); } shown(v); ptype = v.precipitationType; showType();
  };
  const moved = () => { // a slider moved: the weather is now an object, from every slider's value
    const o = { ...valuesOf() };
    for (const k of Object.keys(ctl)) { o[k] = fromPos[k] ? fromPos[k](+ctl[k].value) : +ctl[k].value; paint(ctl[k]); } shown(o); o.precipitationType = ptype;
    config.sky.weather = validWeather(o, [], []); window.__skyChanged(); scheduleHash();
  };
  // more of the sky: aurora, meteors, rays, contrails, dark sky. A switch (the icon) writes 0 or the default from SKY_DEFAULT; a celestial preset's name reads through the library's presets
  const nx = el('div', 'wx nx'), sctl = {}, souts = {};
  const sfmt = { aurora: (x) => Math.round(x * 100) + '%', meteors: (x) => Math.round(x) + ' ZHR', rays: (x) => Math.round(x * 100) + '%', contrails: (x) => Math.round(x * 100) + '%', bortle: (x) => 'Bortle ' + x.toFixed(x % 1 ? 1 : 0) };
  const srng = { aurora: [0, 1, 0.01], meteors: [0, 10000, 50], rays: [0, 1, 0.01], contrails: [0, 1, 0.01], bortle: [1, 9, 0.5] };
  const celOf = () => { const c = config.sky.celestial, p = typeof c === 'string' ? window.__atmo?.CELESTIAL_PRESETS?.[c] : c; return { ...SKY_DEFAULT.celestial, ...p }; };
  const getS = { aurora: () => celOf().aurora, meteors: () => celOf().meteors, bortle: () => celOf().bortle, rays: () => config.sky.rays, contrails: () => config.sky.contrails };
  const setS = (k, v) => {
    if (k === 'rays' || k === 'contrails') config.sky[k] = v; else config.sky.celestial = { ...celOf(), [k]: v };
  };
  const addS = (k, icon, word, canOff) => {
    const [lo, hi, st] = srng[k], i = document.createElement('input'); i.type = 'range'; i.min = lo; i.max = hi; i.step = st; i.setAttribute('aria-label', word); sctl[k] = i; souts[k] = el('output', '', '');
    let g;
    if (canOff) {
      const b = el('button', 'gi tog'); b.type = 'button'; b.innerHTML = icon; b.title = word + ' (tap: off, or the default)'; b.setAttribute('aria-label', word);
      b.onclick = () => { const d = k === 'rays' || k === 'contrails' ? SKY_DEFAULT[k] : SKY_DEFAULT.celestial[k]; setS(k, getS[k]() > 0 ? 0 : d); syncMore(); window.__skyChanged(); scheduleHash(); };
      g = grp(b, word, i, souts[k]);
    } else g = grp(icon, word, i, souts[k]);
    i.oninput = () => { setS(k, +i.value); syncMore(); window.__skyChanged(); scheduleHash(); };
    nx.append(g);
  };
  addS('bortle', IC.stars, 'dark sky (Bortle scale: 1 darkest)', false); addS('aurora', IC.aurora, 'aurora', true); addS('meteors', IC.meteors, 'meteors (ZHR, a watchable rate, not a real shower)', true);
  addS('rays', IC.rays, 'sunbeams through cloud', true); addS('contrails', IC.contrails, 'contrails', true);
  const syncMore = () => { for (const k of Object.keys(sctl)) { const v = getS[k](); sctl[k].value = v; paint(sctl[k]); souts[k].textContent = sfmt[k](v); } };
  const moreB = el('button', 'btn more'); moreB.type = 'button'; moreB.innerHTML = IC.more + '<span>more sky</span>'; moreB.setAttribute('aria-expanded', 'false');
  nx.hidden = true; moreB.onclick = () => { nx.hidden = !nx.hidden; moreB.setAttribute('aria-expanded', String(!nx.hidden)); };
  for (const i of Object.values(ctl)) i.oninput = moved;
  tg.onclick = () => { ptype = ptype === 'rain' ? 'snow' : 'rain'; showType(); moved(); };
  w.onchange = () => { if (w.value === 'custom') return sync(); config.sky.weather = w.value; window.__skyChanged(); window.__syncSky(); scheduleHash(); };
  window.__syncSky = () => { sync(); syncMore(); }; sync(); syncMore();
  new ResizeObserver(drawRibbon).observe(cv);
  Object.assign(skyParts, { ribbon: cv, preset: w, wx, more: [moreB, nx] });
}
// ---- the panel: Land (the template, edit), Camera (walk or orbit, the place or fit, the time), Sky (the weather); a footer with the build and the frame rate ----
const panel = el('div', 'glass'); panel.id = 'panel';
const psec = (title, ...kids) => { const s = el('section', 'psec'); s.append(el('h2', 'pt', title), ...kids); return s; };
const prow = (...kids) => { const r = el('div', 'prow'); r.append(...kids); return r; };
const tmplB = el('button', 'btn name'); tmplB.type = 'button';
tmplB.onclick = () => openGallery();
const editB = el('button', 'btn'); editB.type = 'button'; editB.innerHTML = IC.edit + '<span>Edit</span>'; editB.title = 'edit the land'; editB.setAttribute('aria-pressed', 'false');
editB.onclick = () => toggleDrawer();
const seg = el('div', 'seg'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'camera');
const povBtns = [['walk', 'Walk', 'stand on the land and look around'], ['orbit', 'Orbit', 'circle the land from above']].map(([id, t, tip]) => {
  const b = el('button'); b.type = 'button'; b.innerHTML = IC[id] + `<span>${t}</span>`; b.title = tip; b.onclick = () => setPov(id); seg.append(b);
  return [id, b];
});
const placeSel = el('select', 'sel place'); placeSel.title = 'where to stand'; placeSel.setAttribute('aria-label', 'where to stand');
placeSel.onchange = () => { spot = +placeSel.value; moveEye(cur.spots[spot].eye, true); scheduleHash(); };
const fitB = el('button', 'btn fit'); fitB.type = 'button'; fitB.innerHTML = IC.fit + '<span>Fit</span>'; fitB.title = 'frame the whole land (or double-tap the view)'; fitB.setAttribute('aria-label', 'fit the land in the view');
fitB.onclick = () => { if (pov !== 'orbit') setPov('orbit'); const t = fitTarget(); animateTo({ dist: t.dist, ty: t.ty }); };
const ver = el('span', 'ver'), perfEl = el('span', 'perf');
const foot = el('div', 'pfoot'); foot.append(ver, perfEl);
const ptog = iconBtn(IC.down, 'hide the controls', 'ptog'); ptog.setAttribute('aria-expanded', 'true');
const pbody = el('div', 'pbody');
const skySec = el('section', 'psec'), skyHead = prow(el('h2', 'pt', 'Sky'), skyParts.preset); skyHead.classList.add('shead'); skySec.append(skyHead, skyParts.wx, ...skyParts.more); // the preset sits on the section's own row
pbody.append(psec('Land', prow(tmplB, editB)), psec('Camera', prow(seg, placeSel, fitB), skyParts.ribbon), skySec, foot);
panel.append(ptog, pbody); document.body.append(panel);
let collapsed = false; try { collapsed = localStorage.getItem('terrain-panel') === 'closed'; } catch {}
function setCollapsed(c) {
  collapsed = c; panel.classList.toggle('collapsed', c);
  ptog.innerHTML = c ? IC.panel : IC.down; ptog.title = c ? 'show the controls' : 'hide the controls'; ptog.setAttribute('aria-label', ptog.title); ptog.setAttribute('aria-expanded', String(!c));
  try { localStorage.setItem('terrain-panel', c ? 'closed' : 'open'); } catch {}
}
ptog.onclick = () => { setCollapsed(!collapsed); window.__syncSky(); };
setCollapsed(collapsed);
new ResizeObserver(() => document.documentElement.style.setProperty('--ph', panel.offsetHeight + 'px')).observe(panel);
// the hint: right for the mode, shown until the first gesture (or its close button), then not again
const hintText = el('span', 'htext'), hintX = iconBtn(IC.close, 'dismiss the hint', 'hx'); hint.append(hintText, hintX);
const COARSE = matchMedia('(pointer: coarse)').matches;
const HINTS = COARSE
  ? { walk: 'drag to look · pinch to zoom · double-tap to face the sun', orbit: 'drag to rotate · pinch to zoom · double-tap to fit' }
  : { walk: 'drag to look · scroll to zoom · double-click to face the sun', orbit: 'drag to rotate · scroll to zoom · double-click to fit' };
let dragged = false;
try { if (localStorage.getItem('terrain-hint')) { dragged = true; hint.classList.add('gone'); } } catch {}
function hideHint() { dragged = true; hint.classList.add('fade'); setTimeout(() => hint.classList.add('gone'), 900); try { localStorage.setItem('terrain-hint', '1'); } catch {} }
hintX.onclick = hideHint;
const markGesture = () => { if (!dragged) hideHint(); };
function povLabel() {
  povBtns.forEach(([id, b]) => { b.classList.toggle('on', id === pov); b.setAttribute('aria-pressed', String(id === pov)); });
  placeSel.hidden = pov !== 'walk'; fitB.hidden = pov !== 'orbit';
  hintText.textContent = HINTS[pov]; showCompass();
}
// the build line: when this page was built (the viewer's own time), a spinner while the site is deploying a newer one (GitHub's public Actions list:
// 60 requests an hour without a login, so it asks sparingly), and a reload link (it lights once the server has a newer build; the site lets browsers keep files ~10 minutes)
const fmtWhen = (d) => d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const BUILT_AT = window.BUILT ? new Date(window.BUILT.at) : null;
const verState = { deploying: false, newer: null };
// the frame rate of the frames that did work (a still picture draws none: 'still'), and the governor's tier, once a second
setInterval(() => {
  const busy = GOV.ms.length && performance.now() - GOV.lastBusy < 1500, t = busy ? Math.round(1000 / median(GOV.ms.slice(-30))) + ' fps' : 'still', txt = `${t} · tier ${GOV.tier}${GOV.pinned ? ' (held)' : ''}`;
  if (txt !== GOV.shown) { GOV.shown = txt; perfEl.textContent = txt; }
}, 1000);
function showVer() {
  ver.replaceChildren(el('span', 'built', BUILT_AT ? 'Built ' + fmtWhen(BUILT_AT) : 'Local, unbuilt'));
  if (verState.deploying) { const d = el('span', 'deploy'); d.title = 'the site is deploying a newer build'; d.append(el('span', 'spin'), 'deploying'); ver.append(d); }
  const go = el('button', 'reload' + (verState.newer ? ' newer' : ''), verState.newer ? `Reload: newer build ${fmtWhen(verState.newer)}` : 'Reload');
  go.type = 'button'; go.onclick = () => location.reload(); ver.append(go);
}
async function checkVer() {
  if (!BUILT_AT || document.hidden) return;
  try {
    const t = await (await fetch('built.js?' + Date.now(), { cache: 'no-store' })).text(), m = t.match(/"at":"([^"]+)"/);
    if (m && m[1] !== window.BUILT.at) verState.newer = new Date(m[1]);
  } catch {}
  try {
    const r = await fetch('https://api.github.com/repos/healtoletgo/phylomorph/actions/runs?per_page=5', { headers: { Accept: 'application/vnd.github+json' } });
    if (r.ok) {
      const runs = (await r.json()).workflow_runs ?? [];
      verState.deploying = runs.some((w) => w.status !== 'completed' && new Date(w.created_at) > BUILT_AT);
    }
  } catch {}
  showVer();
  clearTimeout(checkVer.t);
  checkVer.t = setTimeout(checkVer, verState.deploying ? 15000 : 120000);
}
showVer();
checkVer();
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkVer(); });
function setPov(id) { if (pov === id) return; pov = id; if (pov === 'orbit') fit(); povLabel(); showSpots(); draw(); scheduleHash(); relevel(); }
// the editor drawer: a side column on a wide screen; on a phone a bottom sheet (a handle, half or full height) and the view is framed in the space above it
const phoneMQ = matchMedia('(max-width: 699px)');
let sheetFrac = 0.5, insetNow = 0;
const sheetPx = () => Math.round(innerHeight * sheetFrac);
function applyInset() {
  drawer.style.setProperty('--sh', sheetPx() + 'px');
  const inset = document.body.classList.contains('edit') && phoneMQ.matches ? Math.round(innerHeight * 0.5) : 0;
  if (inset === insetNow) return;
  insetNow = inset; document.documentElement.style.setProperty('--inset', inset + 'px');
  void canvas.offsetHeight;
  if (pov === 'orbit' && cur) { const t = fitTarget(); animateTo({ dist: t.dist, ty: t.ty }, 350); } // from above: the whole land in what is left
  frame(); // first person: the horizon is the middle of what is left, so it stays in sight
}
function makeGrab() {
  const g = el('div', 'grab'); g.append(el('i')); g.setAttribute('role', 'separator'); g.setAttribute('aria-label', 'drag to resize; tap to switch between half and full');
  let y0 = 0, h0 = 0, moved = false;
  g.onpointerdown = (e) => { g.setPointerCapture(e.pointerId); y0 = e.clientY; h0 = drawer.offsetHeight; moved = false; drawer.classList.add('dragging'); };
  g.onpointermove = (e) => {
    if (!g.hasPointerCapture(e.pointerId)) return;
    if (Math.abs(e.clientY - y0) > 4) moved = true;
    drawer.style.setProperty('--sh', Math.max(80, Math.min(innerHeight * 0.94, h0 - (e.clientY - y0))) + 'px');
  };
  g.onpointerup = () => {
    const frac = (parseFloat(drawer.style.getPropertyValue('--sh')) || sheetPx()) / innerHeight; // the dragged height (read before the transition comes back)
    drawer.classList.remove('dragging');
    if (!moved) sheetFrac = sheetFrac > 0.7 ? 0.5 : 0.92;
    else if (frac < 0.28) { sheetFrac = 0.5; toggleDrawer(false); } else sheetFrac = frac > 0.71 ? 0.92 : 0.5;
    drawer.style.setProperty('--sh', sheetPx() + 'px');
  };
  g.onpointercancel = () => { drawer.classList.remove('dragging'); drawer.style.setProperty('--sh', sheetPx() + 'px'); };
  return g;
}
function toggleDrawer(open = !document.body.classList.contains('edit')) {
  document.body.classList.toggle('edit', open); editB.classList.toggle('on', open); editB.setAttribute('aria-pressed', String(open));
  applyInset();
}
addEventListener('resize', applyInset);
// a short message with one action (the undo of a delete)
let toastTimer = 0;
function toast(text, action, fn) {
  document.getElementById('toast')?.remove(); clearTimeout(toastTimer);
  const t = el('div', 'glass'); t.id = 'toast'; t.setAttribute('role', 'status'); t.append(el('span', '', text));
  if (action) { const b = el('button', 'btn', action); b.type = 'button'; b.onclick = () => { t.remove(); fn(); }; t.append(b); }
  document.body.append(t); toastTimer = setTimeout(() => t.remove(), 7000);
}
function templateName() {
  const k = JSON.stringify({ ...config, camera: undefined, sky: undefined });
  return TEMPLATES.find((t) => JSON.stringify({ ...complete(t.config), camera: undefined, sky: undefined }) === k)?.name ?? null;
}
function updateBar() {
  tmplB.textContent = '';
  const nm = el('span', 'nm', templateName() ?? 'Custom config'), car = el('span', 'car'); car.innerHTML = IC.down; tmplB.append(nm, car);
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

function modal(title) {
  const ov = el('div', 'ov'), box = el('div', 'mbox'), h = el('div', 'mhead'), grid = el('div', 'grid');
  const x = el('button', 'ico', '✕'); x.title = 'close'; x.setAttribute('aria-label', 'close');
  const close = () => { ov.remove(); removeEventListener('keydown', key); };
  const key = (e) => { if (e.key === 'Escape') close(); };
  x.onclick = close; ov.onclick = (e) => { if (e.target === ov) close(); };
  addEventListener('keydown', key);
  h.append(el('h2', '', title), x);
  box.append(h, grid); ov.append(box); document.body.append(ov);
  return { grid, close };
}

// ---- the step catalog: lives in the drawer column; the land stays visible and highlighting a step tries it on the real land ----
const tryTag = el('div'); tryTag.id = 'trying'; document.body.append(tryTag);
const valueLine = (q) => q.options ? `${q.label}: ${q.options.join(' / ')} (default ${q.def})` : `${q.label}: default ${q.def}, range ${q.min} to ${q.max}`;
// `list` is the land the step belongs to; k the step to replace, or undefined to append one
function openCatalog(groups, current, list, k) {
  const replacing = k !== undefined, st = replacing ? list[k] : null, saved = replacing ? structuredClone(st) : null;
  let tried = false, hi = null, timer = 0, tab = groups.includes(OPS[current]?.group) ? OPS[current].group : groups[0], query = '', shown = [];
  const root = el('div', 'cat');
  const hd = el('div', 'dhead'), x = iconBtn(IC.close, 'cancel');
  const acts = el('div', 'acts'); acts.append(x);
  hd.append(el('h2', '', replacing ? `Change step ${k + 1}` : 'Add a step'), acts);
  const search = el('input', 'csearch'); search.type = 'search'; search.placeholder = 'Search steps'; search.setAttribute('aria-label', 'search steps');
  const tabs = el('div', 'ctabs'), listEl = el('div', 'clist');
  root.append(hd, search, tabs, listEl);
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
  // a mouse resting on a row tries it on the real land (the land shows beside the catalogue on a wide screen); a touch or a click adds it
  function setHi(op, now) {
    hi = op;
    for (const b of listEl.children) b.classList.toggle('hi', b.dataset.op === op);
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
      const b = el('div', 'item' + (d.op === current ? ' cur' : '') + (d.op === hi ? ' hi' : '')); b.dataset.op = d.op; b.setAttribute('role', 'button'); b.tabIndex = -1; b.title = d.help;
      const tx = el('div', 'tx'); tx.append(el('div', 'nm', d.name), el('div', 'one', d.help));
      const add = iconBtn(replacing ? IC.check : IC.plus, `${replacing ? 'use' : 'add'} ${d.name}`, 'addb');
      b.append(tx, add);
      b.onpointerenter = (e) => { if (e.pointerType === 'mouse' && hi !== d.op) setHi(d.op); };
      b.onclick = () => end(d.op);
      listEl.append(b);
    }
    if (!shown.length) listEl.append(el('div', 'help', 'No step matches'));
  }
  function move(by) {
    if (!shown.length) return;
    const i = shown.indexOf(hi), n = shown[(i < 0 ? (by > 0 ? 0 : shown.length - 1) : (i + by + shown.length) % shown.length)];
    setHi(n); listEl.querySelector('[data-op="' + n + '"]')?.scrollIntoView({ block: 'nearest' });
  }
  search.oninput = () => { query = search.value; fill(); if (shown.length && !shown.includes(hi) && !COARSE) setHi(shown[0]); };
  search.onkeydown = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); move(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
    else if (e.key === 'Enter') { e.preventDefault(); if (hi) end(hi); }
  };
  function drawTabs() {
    tabs.innerHTML = '';
    for (const g of groups) {
      const b = el('button', 'tab' + (g === tab ? ' on' : ''), GROUP_NAMES[g]); b.type = 'button'; b.setAttribute('aria-pressed', String(g === tab));
      b.onclick = () => { tab = g; drawTabs(); fill(); if (shown.length && !shown.includes(hi) && !COARSE) setHi(shown[0]); search.focus(); };
      tabs.append(b);
    }
  }
  drawTabs(); fill();
  drawer.innerHTML = ''; drawer.append(root);
  document.body.classList.add('catalog');
  if (!COARSE) search.focus();
}
function openGallery() {
  const m = modal('Templates'), here = templateName();
  TEMPLATES.forEach((t) => {
    const tile = el('div', 'tile' + (t.name === here ? ' on' : '')); tile.tabIndex = 0; tile.setAttribute('role', 'button');
    tile.append(el('div', 'nm', t.name));
    const pick = () => { m.close(); setConfig({ ...t.config, sky: config.sky, camera: { mode: 'walk', ...t.config.camera, time: config.camera.time } }); /* the weather and the time are the viewer's, not the template's */ renderPanel(); syncWater(); rebuild(true); scheduleHash(); };
    tile.onclick = pick; tile.onkeydown = (e) => { if (e.key === 'Enter') pick(); };
    m.grid.append(tile);
  });
}

// the drawer: the whole config, live
const ICON_COPY = IC.copy;
const ICON_CHECK = IC.check;
let panelScroll = 0, openKeys = new Set();
function renderPanel() {
  const fk = document.activeElement?.dataset?.f; // refocus the same control after the rebuild
  drawer.innerHTML = '';
  const hd = el('div', 'dhead'), x = iconBtn(IC.close, 'close the editor'), cp = iconBtn(ICON_COPY, 'copy the config');
  x.onclick = () => toggleDrawer(false); cp.onclick = () => copyConfig(cp);
  const acts = el('div', 'acts'); acts.append(cp, x);
  hd.append(el('h2', '', 'Edit land'), acts);
  const bd = el('div', 'dbody');
  for (const e of problems.errors) bd.append(el('div', 'err', 'error: ' + e));
  const bn = el('div'); bn.id = 'bnotes'; bd.append(bn); showNotes();
  // sea: the land's own setting
  const lc = el('section', 'card'), lh = el('div', 'chead');
  lh.append(el('h3', '', 'Land'));
  const sea = sliderRow({ label: 'sea (m)', min: -500, max: 1500, step: 5 }, () => config.sea, (v) => { config.sea = v; if (cur) applyWater().then(draw); scheduleHash(); updateBar(); });
  waterSync = sea.sync;
  lc.append(lh, sea.row);
  bd.append(lc, ...landEditor(config.land, 0, ''));
  drawer.append(makeGrab(), hd, bd);
  bd.scrollTop = panelScroll; bd.onscroll = () => { panelScroll = bd.scrollTop; };
  if (fk) drawer.querySelector(`[data-f="${CSS.escape(fk)}"]`)?.focus({ preventScroll: true });
  updateBar();
}
const edit = (f) => () => { f(); config = complete(config); needFit = true; renderPanel(); changed(); };
const ico = (t, label, fn, dis, f) => { const b = iconBtn(t, label); if (f) b.dataset.f = f; b.disabled = !!dis; b.onclick = fn; return b; };
// a land: a card per step, and the "+ step" button (a source only starts a land: later steps are filters or merges)
function landEditor(list, depth, path) {
  const out = list.map((st, k) => stepCard(list, k, path));
  const add = el('button', 'btn add'); add.type = 'button'; add.innerHTML = IC.plus + '<span>Add step</span>';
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
// the step's menu: a small popover on its card; it closes on any press outside it
function openMenu(box, anchor, items) {
  closeMenus();
  const m = el('div', 'menu glass'); m.setAttribute('role', 'menu');
  for (const [label, icon, fn, off] of items) { const b = el('button', 'mi'); b.type = 'button'; b.setAttribute('role', 'menuitem'); b.innerHTML = icon + `<span>${label}</span>`; b.disabled = off; b.onclick = () => { closeMenus(); fn(); }; m.append(b); }
  box.append(m); m.querySelector('button:not(:disabled)')?.focus();
}
const closeMenus = () => { for (const m of document.querySelectorAll('.menu')) m.remove(); };
addEventListener('pointerdown', (e) => { if (!e.target.closest?.('.menu, .more')) closeMenus(); }, true);
addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenus(); });
// drag a step by its grip to another place in its own land: the others slide aside while it moves, and it drops where it is
function dragGrip(grip, box, k, mv) {
  let y0 = 0, sibs = [], rects = [], to = k;
  grip.onpointerdown = (e) => {
    if (e.button) return;
    e.preventDefault(); grip.setPointerCapture(e.pointerId); closeMenus();
    sibs = [...box.parentElement.children].filter((c) => c.classList.contains('step')); rects = sibs.map((c) => c.getBoundingClientRect());
    y0 = e.clientY; to = k; box.classList.add('lift'); document.body.classList.add('reordering');
  };
  grip.onpointermove = (e) => {
    if (!grip.hasPointerCapture(e.pointerId)) return;
    const dy = e.clientY - y0, mid = rects[k].top + rects[k].height / 2 + dy, gap = 10, H = rects[k].height + gap;
    to = 1 + sibs.reduce((n, _, j) => n + (j !== k && j > 0 && rects[j].top + rects[j].height / 2 < mid ? 1 : 0), 0); // after every other step whose middle is above this one's (the source is always first)
    box.style.transform = `translateY(${dy}px)`;
    sibs.forEach((c, j) => { if (j !== k) c.style.transform = k < to && j > k && j <= to ? `translateY(${-H}px)` : k > to && j >= to && j < k ? `translateY(${H}px)` : ''; });
  };
  const end = (commit) => {
    box.classList.remove('lift'); document.body.classList.remove('reordering');
    box.style.transform = ''; sibs.forEach((c) => { c.style.transform = ''; });
    if (commit && to !== k) mv(to)();
  };
  grip.onpointerup = () => end(true);
  grip.onpointercancel = () => end(false);
}
function stepCard(list, k, path) {
  const st = list[k], d = OPS[st.op], key = `${path}${k + 1}`, box = el('section', 'card step');
  box.dataset.key = key; if (openKeys.has(key)) box.classList.add('open');
  const hd = el('div', 'chead');
  const tog = el('button', 'tog');
  tog.type = 'button'; tog.dataset.f = key + 'toggle'; tog.setAttribute('aria-label', `step ${key}: show or hide its values`);
  const sum = el('div', 'sumtxt'), l1 = el('div', 'l1'), l2 = el('div', 'l2');
  l1.append(el('span', 'idx', key), el('span', 'nm', d.name));
  const digest = () => {
    const dg = d.params.map((q) => `${q.label} ${fmtV(st[q.n])}`);
    if (d.seeded || st.seed !== undefined) dg.push(`seed ${st.seed}`);
    if (st.lands) { l2.textContent = `${st.how}${st.how === 'max' || st.how === 'min' ? ' ' + fmtV(st.softness) : ''} · ${st.lands.length} land${st.lands.length === 1 ? '' : 's'}: ${st.lands.map(landSum).join(', ')}`; return; }
    l2.textContent = dg.join(' · ') + (st.with ? `${dg.length ? ' · ' : ''}with: ${withNames(st.with)}` : '');
  };
  digest();
  sum.append(l1, l2); tog.append(sum);
  tog.onclick = () => toggleOpen(key);
  const mv = (to) => edit(() => { const [s] = list.splice(k, 1); list.splice(to, 0, s); });
  if (st.off) box.classList.add('off');
  // a grip to drag the row to another place, and a menu for the rest; the first step (the source) stays where it is and cannot be turned off or removed
  const grip = iconBtn(IC.grip, k === 0 ? 'the source stays first' : 'drag to move the step', 'grip'); grip.disabled = k === 0; grip.dataset.f = key + 'grip';
  if (k > 0) dragGrip(grip, box, k, mv);
  hd.append(grip, tog);
  if (k > 0) {
    const more = iconBtn(IC.more, 'step actions', 'more'); more.dataset.f = key + 'more'; more.setAttribute('aria-haspopup', 'menu');
    more.onclick = (e) => { e.stopPropagation(); openMenu(box, more, [
      [st.off ? 'Turn on' : 'Turn off', IC.power, edit(() => { if (st.off) delete st.off; else st.off = true; }), false],
      ['Move up', IC.up2, mv(k - 1), k <= 1],
      ['Move down', IC.down2, mv(k + 1), k === list.length - 1],
      ['Delete', IC.trash, () => { const before = structuredClone(config.land); edit(() => { list.splice(k, 1); })(); toast(`Removed ${d.name}`, 'Undo', edit(() => { config.land = before; })); }, false],
    ]); };
    hd.append(more);
  } else hd.append(el('span', 'ico spacer'));
  box.append(hd);
  const bod = el('div', 'cbod');
  const chip = el('button', 'chip');
  chip.type = 'button'; chip.append(el('span', 'nm', d.name), el('span', 'car', 'Change'));
  chip.onclick = () => openCatalog(k === 0 ? ['source'] : ['filter', 'merge'], st.op, list, k);
  bod.append(chip, el('div', 'help', d.help));
  if (d.seeded || st.seed !== undefined) {
    const sr = el('div', 'row seed'), sb = el('div', 'seedbox'), ni = el('input', 'num');
    ni.type = 'number'; ni.min = 0; ni.step = 1; ni.value = st.seed;
    const setSeed = (v) => { st.seed = Math.max(0, Math.floor(v) || 0); digest(); changed(); updateBar(); };
    ni.oninput = () => setSeed(+ni.value);
    const dice = iconBtn(svg('<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9" r="1.1"/><circle cx="15" cy="15" r="1.1"/><circle cx="15" cy="9" r="1.1"/><circle cx="9" cy="15" r="1.1"/>'), 'random seed');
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
      const rm = ico(IC.trash, 'remove this land', edit(() => { st.lands.splice(i, 1); }), st.lands.length <= 1, lk + 'rm'); rm.classList.add('rmland');
      sub.append(h, rm, ...landEditor(land, 0, lk + '.'));
      bod.append(sub);
    });
    const addL = el('button', 'btn add'); addL.type = 'button'; addL.innerHTML = IC.plus + '<span>Add land</span>'; addL.dataset.f = `${path}${k + 1}.addland`;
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
  if (window.BUILT) lines.push('// built: ' + new Date(window.BUILT.at).toLocaleString());
  for (const e of problems.errors) lines.push('// ERROR: ' + e);
  for (const n of [...problems.notes, ...problems.built]) lines.push('// note: ' + n);
  lines.push(`// land height range (m): ${f(cur.lo)} .. ${f(cur.hi)}`);
  lines.push(`// sea level (m): ${f(cur.water)}`);
  lines.push(`// eye (first person): ${v3(eye)}`);
  lines.push('// places:');
  cur.spots.forEach((p, k) => lines.push(`//   ${k}${k === spot ? '*' : ' '} ${p.label} ${v3(p.eye)}`));
  lines.push(`// frame ms: ${measureFrame()}`);
  lines.push(`// edit sheet open: ${document.body.classList.contains('edit')}, inset ${insetNow}px, innerHeight ${innerHeight}, sky canvas ${SKY.canvas.width}x${SKY.canvas.height}`);
  { const m = window.__mem(); lines.push(`// gpu memory (est. MB): ${m.total} (${Object.entries(m).filter(([k]) => k !== 'total').map(([k, v]) => k + ' ' + v).join(', ')})`); }
  lines.push(`// graphics context: ${gl.isContextLost() ? 'LOST' : 'ok'}, losses ${window.__ctxLost ?? 0}, restored ${window.__ctxRestored ? 'yes' : 'no'}`);
  lines.push(`// tier changes: ${GOV.log.join('; ') || 'none'}`);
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

// ---- looking round: drag looks (first person) or turns the land (from above); a pinch or the wheel zooms; a double tap faces the sun (or fits the land) ----
// dragging has inertia: on release the view keeps turning with the release velocity and decays (about 0.6 s); a new press stops it
let drag = null, spin = null, lastT = 0, vel = [0, 0];
const rig = () => (pov === 'orbit' ? orbit : view);
function stopSpin() { if (spin) { cancelAnimationFrame(spin); spin = null; scheduleHash(); } }
function turn(c, dyaw, dpitch) {
  c.yaw = Math.atan2(Math.sin(c.yaw + dyaw), Math.cos(c.yaw + dyaw)); // keep the turn within one revolution
  c.pitch = pov === 'orbit' ? Math.max(0, Math.min(1.4, c.pitch + dpitch)) : Math.atan(Math.max(-3, Math.min(3, Math.tan(c.pitch + dpitch))));
}
// an animated move of the view toward a goal { yaw, pitch, fov, dist, ty } (the shortest way round for yaw); any press stops it
let animId = 0;
function animateTo(goal, ms = 450) {
  cancelAnimationFrame(animId);
  const r = rig(), from = { yaw: r.yaw, pitch: r.pitch, fov: FOV, dist: orbit.dist, ty: orbit.ty }, t0 = performance.now();
  const dyaw = goal.yaw === undefined ? 0 : Math.atan2(Math.sin(goal.yaw - r.yaw), Math.cos(goal.yaw - r.yaw));
  const to = (k, key) => (goal[key] === undefined ? undefined : from[key] + (goal[key] - from[key]) * k);
  const step = (now) => {
    const t = Math.min(1, (now - t0) / ms), k = 1 - (1 - t) ** 3;
    if (goal.yaw !== undefined) r.yaw = Math.atan2(Math.sin(from.yaw + dyaw * k), Math.cos(from.yaw + dyaw * k));
    if (goal.pitch !== undefined) r.pitch = to(k, 'pitch');
    if (goal.fov !== undefined) FOV = to(k, 'fov');
    if (goal.dist !== undefined) orbit.dist = to(k, 'dist');
    if (goal.ty !== undefined) orbit.ty = to(k, 'ty');
    drawNow();
    if (t < 1) animId = requestAnimationFrame(step); else scheduleHash();
  };
  animId = requestAnimationFrame(step);
}
const bearingOf = (p) => Math.atan2(p[0], -p[2]); // a direction in the lab's axes (+x east, -z north) as a compass bearing, clockwise from north
const elevOf = (p) => Math.asin(clamp(p[1] / (Math.hypot(...p) || 1), -1, 1)) / DEG;
// the way to face: the sun while it is up, else the moon while it is up, else the brightest part of the sky (the glow at the sun's bearing)
function faceBearing() {
  if (elevOf(LIGHT.sunPos) > 0) return bearingOf(LIGHT.sunPos);
  if (LIGHT.moonPos && elevOf(LIGHT.moonPos) > 0) return bearingOf(LIGHT.moonPos);
  return bearingOf(LIGHT.sunPos);
}
function resetView() {
  if (!cur) return;
  if (pov === 'orbit') { const t = fitTarget(); animateTo({ dist: t.dist, ty: t.ty }); return; }
  animateTo({ yaw: faceBearing(), pitch: 0, fov: FOV0 });
}
const ptrs = new Map(); // the pointers down on the view (two make a pinch)
let pinch = null, down = null, tapAt = 0, tapXY = null, tapTimer = 0;
function onTap(x, y) { // two taps close together reset the view; one tap, with the panel hidden, only brings the compass up
  const now = performance.now();
  if (tapXY && now - tapAt < 320 && Math.hypot(x - tapXY[0], y - tapXY[1]) < 32) { clearTimeout(tapTimer); tapXY = null; markGesture(); resetView(); return; }
  tapAt = now; tapXY = [x, y];
  tapTimer = setTimeout(() => { tapXY = null; if (collapsed) { compass.classList.toggle('prom'); wake(); } }, 330);
}
canvas.addEventListener('pointerdown', (e) => {
  cancelAnimationFrame(animId); stopSpin(); wake();
  ptrs.set(e.pointerId, [e.clientX, e.clientY]); canvas.setPointerCapture(e.pointerId);
  if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; drag = null; down = null; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, fov: FOV, dist: orbit.dist }; return; }
  vel = [0, 0]; lastT = performance.now(); drag = [e.clientX, e.clientY]; down = { x: e.clientX, y: e.clientY, t: lastT, moved: false }; canvas.style.cursor = 'grabbing';
});
canvas.addEventListener('pointerup', (e) => {
  ptrs.delete(e.pointerId);
  if (pinch) { if (ptrs.size < 2) { pinch = null; drag = ptrs.size ? [...[...ptrs.values()][0]] : null; vel = [0, 0]; down = null; scheduleHash(); frame(); } return; }
  const was = down; drag = null; down = null; canvas.style.cursor = 'grab';
  if (was && !was.moved && performance.now() - was.t < 350) { onTap(was.x, was.y); return; }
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
canvas.addEventListener('pointercancel', (e) => { ptrs.delete(e.pointerId); pinch = null; drag = null; down = null; canvas.style.cursor = 'grab'; });
canvas.addEventListener('pointermove', (e) => {
  if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, [e.clientX, e.clientY]);
  if (pinch && ptrs.size === 2) { // from above a pinch sets the distance; in first person the field of view (within limits)
    const [a, b] = [...ptrs.values()], s = (Math.hypot(a[0] - b[0], a[1] - b[1]) || 1) / pinch.d;
    if (pov === 'orbit') orbit.dist = clamp(pinch.dist / s, 300, fitTarget().dist * 1.3); else FOV = clamp(pinch.fov / s, FOV_MIN, FOV_MAX);
    markGesture(); frame(); return;
  }
  if (!drag) return;
  if (down && !down.moved && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) down.moved = true;
  if (down && !down.moved) return; // a tap is not yet a drag
  markGesture();
  const c = rig(), y0 = c.yaw, p0 = c.pitch;
  // from above the land turns with the drag (grab and spin it); in first person the view turns
  if (pov === 'orbit') {
    c.yaw += (e.clientX - drag[0]) * 0.005;
    c.pitch = Math.max(0, Math.min(1.4, c.pitch + (e.clientY - drag[1]) * 0.005));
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
canvas.addEventListener('wheel', (e) => { // zoom: from above the distance (a few hundred metres to the whole cap), in first person the field of view
  e.preventDefault(); markGesture(); wake();
  const k = e.deltaY * (e.ctrlKey ? 0.01 : 0.0012); // a trackpad pinch arrives as a wheel with ctrl held
  if (pov === 'orbit') orbit.dist = Math.min(fitTarget().dist * 1.3, Math.max(300, orbit.dist * Math.exp(k)));
  else FOV = clamp(FOV * Math.exp(k), FOV_MIN, FOV_MAX);
  frame(); scheduleHash();
}, { passive: false });
addEventListener('resize', frame);
new ResizeObserver(() => frame()).observe(canvas);

// ---- the compass: a thin strip along the top of the view; the heading in the middle, ticks and N E S W either side, the sun and the moon at their bearings ----
const compass = el('canvas'); compass.id = 'compass'; compass.setAttribute('aria-label', 'compass: drag to turn, tap the sun or the moon to face it');
document.body.append(compass);
let cMarks = [], cQueued = false, cIdle = 0;
const compassFrame = () => { if (cQueued) return; cQueued = true; requestAnimationFrame(() => { cQueued = false; drawCompass(); }); };
const showCompass = compassFrame;
function wake(ms = 2800) { compass.classList.add('awake'); clearTimeout(cIdle); cIdle = setTimeout(() => compass.classList.remove('awake'), ms); }
const wrapDeg = (d) => ((((d + 180) % 360) + 360) % 360) - 180; // -180 to 180
function drawCompass() {
  const dpr = devicePixelRatio || 1, w = compass.clientWidth, h = compass.clientHeight; if (!w) return;
  if (compass.width !== Math.round(w * dpr) || compass.height !== Math.round(h * dpr)) { compass.width = Math.round(w * dpr); compass.height = Math.round(h * dpr); }
  const c = compass.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
  const hd = rig().yaw / DEG, ppd = w / 180, fade = (x) => clamp((Math.min(x, w - x) - 14) / 36, 0, 1);
  c.shadowColor = 'rgba(0,0,0,.55)'; c.shadowBlur = 3; c.lineCap = 'round'; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  c.strokeStyle = '#fff'; c.fillStyle = '#fff'; c.lineWidth = 1.4;
  for (let d = Math.floor((hd - 92) / 5) * 5; d <= hd + 92; d += 5) {
    const x = w / 2 + (d - hd) * ppd, e = fade(x); if (e <= 0) continue;
    const n = ((d % 360) + 360) % 360, card = n % 90 === 0, inter = n % 45 === 0, ten = n % 15 === 0;
    c.globalAlpha = e * (card ? 0.95 : ten ? 0.8 : 0.45);
    c.beginPath(); c.moveTo(x, 1); c.lineTo(x, card ? 11 : inter ? 9 : ten ? 7 : 4); c.stroke();
    if (inter) { c.font = card ? '600 14px system-ui, sans-serif' : '12px system-ui, sans-serif'; c.globalAlpha = e * (card ? 1 : 0.75); c.fillText(['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][n / 45], x, 26); }
  }
  c.globalAlpha = 1; c.fillStyle = '#f2c46d'; c.beginPath(); c.moveTo(w / 2 - 4, 0); c.lineTo(w / 2 + 4, 0); c.lineTo(w / 2, 6); c.fill(); // the heading
  cMarks = [];
  for (const [kind, p] of [['sun', LIGHT.sunPos], ['moon', LIGHT.moonPos]]) {
    if (!p) continue;
    const elev = elevOf(p), a = elev >= 0 ? 1 : elev > -18 ? 0.35 : 0; // up: full; just below the horizon: dim (it is about to rise or has just set); deep below: not shown
    if (!a) continue;
    const b = bearingOf(p) / DEG, dx = wrapDeg(b - hd), x = clamp(w / 2 + dx * ppd, 18, w - 18), y = 35, edge = Math.abs(dx * ppd) > w / 2 - 18;
    cMarks.push({ x, y, b });
    c.globalAlpha = a; c.shadowBlur = kind === 'sun' ? 8 : 4; c.shadowColor = kind === 'sun' ? 'rgba(242,196,109,.9)' : 'rgba(180,200,230,.7)';
    if (kind === 'sun') { c.fillStyle = '#f2c46d'; c.beginPath(); c.arc(x, y, 5.5, 0, 7); c.fill(); }
    else { c.fillStyle = '#e4ebf5'; c.beginPath(); c.arc(x, y, 6, 0, 7); c.arc(x + 3, y - 1.6, 5, 0, 7, true); c.fill('evenodd'); }
    if (edge) { c.shadowBlur = 0; c.strokeStyle = '#fff'; c.lineWidth = 1.6; c.beginPath(); const s = dx > 0 ? 1 : -1; c.moveTo(x + s * 11, y - 4); c.lineTo(x + s * 15, y); c.lineTo(x + s * 11, y + 4); c.stroke(); }
  }
  c.globalAlpha = 1; c.shadowBlur = 0;
}
{
  let cd = null;
  compass.addEventListener('pointerdown', (e) => { cancelAnimationFrame(animId); stopSpin(); compass.setPointerCapture(e.pointerId); wake(6000); cd = { x: e.clientX, t: performance.now(), moved: false, yaw: rig().yaw, px: e.clientX, py: e.clientY }; });
  compass.addEventListener('pointermove', (e) => {
    if (!cd) return;
    const dx = e.clientX - cd.x; if (Math.abs(dx) > 5) cd.moved = true;
    if (!cd.moved) return;
    markGesture(); rig().yaw = Math.atan2(Math.sin(cd.yaw - (dx / (compass.clientWidth / 180)) * DEG), Math.cos(cd.yaw - (dx / (compass.clientWidth / 180)) * DEG)); // grab the strip: it follows the pointer
    frame(); compassFrame();
  });
  const up = (e) => {
    const d = cd; cd = null; if (!d) return;
    scheduleHash();
    if (d.moved || performance.now() - d.t > 400) return;
    const r = compass.getBoundingClientRect(), px = e.clientX - r.left;
    let best = null; for (const m of cMarks) if (Math.abs(m.x - px) < 24 && (!best || Math.abs(m.x - px) < Math.abs(best.x - px))) best = m;
    if (best) { markGesture(); animateTo({ yaw: best.b * DEG }); }
  };
  compass.addEventListener('pointerup', up);
  compass.addEventListener('pointercancel', () => { cd = null; });
  compass.addEventListener('wheel', (e) => { e.preventDefault(); wake(); const r = rig(); r.yaw += (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * 0.1 * DEG; frame(); compassFrame(); scheduleHash(); }, { passive: false });
  compass.addEventListener('pointerenter', () => wake(4000));
  addEventListener('resize', compassFrame);
  wake(5000);
}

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
void main() { vec3 d = normalize(vDir); d.y = max(d.y, 0.012); d = normalize(d); o = vec4(texture(uSky, vec3(d.x, d.y, -d.z)).rgb, 1.0); }`; // never below the horizon (the library's ground colour would show as a band where the land meets the dome) // the library's +Z is north, the lab's -Z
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
// the sun and the moon from above: spheres on the dome where the library's discs are, each exactly covering its disc as seen from the dome's centre (its angular radius).
// The sun glows; the moon is lit by the sun, so its phase shows.
const BODY_VS = `#version 300 es
precision highp float;
uniform mat4 uView, uProj; uniform vec3 uC, uR; layout(location = 0) in vec3 aDir; out vec3 vN, vP;
void main() { vN = aDir; vP = uC + aDir * uR; gl_Position = uProj * uView * vec4(vP, 1.0); }`;
const BODY_FS = `#version 300 es
precision highp float;
in vec3 vN, vP; uniform vec3 uCol, uSunD, uEye; uniform int uMoon; uniform float uGlow; out vec4 o;
void main() {
  vec3 c = uCol;
  float mu = max(dot(normalize(vN), normalize(uEye - vP)), 0.0); // towards the viewer: 1 at the middle, 0 at the limb
  if (uGlow > 0.0) { o = vec4(uCol * uGlow * pow(mu, 4.0), 1.0); return; } // a faint glow round the sun: a larger shell, added
  if (uMoon == 0) c *= 0.82 + 0.18 * pow(mu, 0.6); // a slight limb darkening, so the white sun reads as a ball
  if (uMoon == 1) c *= 0.03 + 0.97 * smoothstep(-0.04, 0.12, dot(normalize(vN), uSunD));
  o = vec4(pow(c, vec3(1.0 / 2.2)), 1.0);
}`;
const bprog = program(BODY_VS, BODY_FS, 'body');
const bvao = gl.createVertexArray();
let bodyCount = 0;
{
  const v = [], ix = [], LA = 16, LO = 32;
  for (let i = 0; i <= LA; i++) for (let j = 0; j <= LO; j++) { const el = (i / LA - 0.5) * Math.PI, az = (j / LO) * Math.PI * 2; v.push(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)); }
  for (let i = 0; i < LA; i++) for (let j = 0; j < LO; j++) { const a = i * (LO + 1) + j, b = a + 1, c = a + LO + 1, d = c + 1; ix.push(a, c, b, b, c, d); }
  bodyCount = ix.length;
  gl.bindVertexArray(bvao);
  const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW);
  gl.bindVertexArray(null);
}
// the discs as the library draws them, not the real bodies: the moon's disc is 0.046 rad across its radius (sky.ts), the sun's
// blown core is DEFAULT_SUN_DISC (3.39 degrees) across and reads white to nearly twice that (README "The sun")
const SUN_ANG = ((3.39 / 2) * 1.8 * Math.PI) / 180, MOON_ANG = 0.046;
// the person at their true height (1.7 m), beside the first-person spot: a fixed size in the world, depth-tested
function drawPerson(V, P, camW, mid) {
  const d2 = (eye[0] - mid[0]) ** 2 + (eye[2] - mid[1]) ** 2, g = [eye[0], eye[1] - EYE - d2 / (2 * R_EARTH), eye[2]]; // the ground under the eye, on the drawn curve
  gl.useProgram(bprog);
  const B = (n) => gl.getUniformLocation(bprog, n);
  gl.uniformMatrix4fv(B('uView'), false, V); gl.uniformMatrix4fv(B('uProj'), false, P);
  gl.uniform3f(B('uEye'), ...camW); gl.uniform1i(B('uMoon'), 0); gl.uniform3f(B('uCol'), 1.0, 0.85, 0.2);
  gl.bindVertexArray(bvao);
  gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
  gl.uniform3f(B('uC'), g[0] + 1.2, g[1] + 0.85, g[2]); gl.uniform3f(B('uR'), 0.25, 0.85, 0.25);
  gl.drawElements(gl.TRIANGLES, bodyCount, gl.UNSIGNED_SHORT, 0);
}
function drawBodies(V, P, c, eyeW) { // c: the dome's centre; eyeW: the camera
  gl.useProgram(bprog);
  const B = (n) => gl.getUniformLocation(bprog, n);
  gl.uniformMatrix4fv(B('uView'), false, V); gl.uniformMatrix4fv(B('uProj'), false, P);
  gl.uniform3f(B('uC'), ...c);
  gl.uniform3f(B('uSunD'), ...LIGHT.sunPos); gl.uniform3f(B('uEye'), ...eyeW);
  gl.bindVertexArray(bvao);
  for (const [dir, ang, col, moon, vis] of [[LIGHT.sunPos, SUN_ANG, [1, 1, 1], 0, LIGHT.sunSeen], [LIGHT.moonPos, MOON_ANG, [0.8, 0.82, 0.88], 1, LIGHT.moonSeen]]) {
    if (dir[1] <= 0 || vis < 0.05) continue; // below the cap's horizon, or hidden by the weather
    gl.uniform3f(B('uCol'), ...col); gl.uniform1i(B('uMoon'), moon);
    const D = R_VIS; // centred on the dome's surface, so the dome cuts the ball through its middle, along the disc's own circle
    gl.uniform3f(B('uC'), c[0] + dir[0] * D, c[1] + dir[1] * D, c[2] + dir[2] * D); // the sphere's centre
    const r = D * Math.sin(ang); gl.uniform3f(B('uR'), r, r, r);
    gl.uniform1f(B('uGlow'), 0);
    gl.drawElements(gl.TRIANGLES, bodyCount, gl.UNSIGNED_SHORT, 0);
    if (!moon) { // the glow: a shell a third larger, its near faces added over what is behind, brightest at the sun's edge
      gl.uniform3f(B('uR'), r * 1.35, r * 1.35, r * 1.35); gl.uniform1f(B('uGlow'), 0.6);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
      gl.drawElements(gl.TRIANGLES, bodyCount, gl.UNSIGNED_SHORT, 0);
      gl.disable(gl.BLEND); gl.depthMask(true); gl.disable(gl.CULL_FACE); gl.uniform1f(B('uGlow'), 0);
    }
  }
}
// ---- orbit view: the ground grid in the void, and the dimensions of the cap (read R_VIS each frame, never cached) ----
const dc0 = (mid) => [mid[0], (cur.water ?? 0) - R_VIS ** 2 / (2 * R_EARTH), mid[1]]; // the rim's drawn sea level, under the cap's centre
const GRID_VS = `#version 300 es
precision highp float;
uniform mat4 uView, uProj; uniform float uY, uHalf; out vec2 vXZ;
void main() {
  vec2 c = vec2(float(gl_VertexID & 1), float((gl_VertexID >> 1) & 1)) * 2.0 - 1.0; // a strip of four corners
  vXZ = c * uHalf; gl_Position = uProj * uView * vec4(vXZ.x, uY, vXZ.y, 1.0);
}`;
const GRID_FS = `#version 300 es
precision highp float;
in vec2 vXZ; uniform float uHalf; uniform vec3 uEye; out vec4 o;
float lines(float s, float strength) { // antialiased lines every s metres; gone when the cells are under a few pixels
  vec2 p = vXZ / s, fw = max(fwidth(p), vec2(1e-9));
  vec2 g = abs(fract(p - 0.5) - 0.5) / fw;
  float line = 1.0 - min(min(g.x, g.y), 1.0);
  float cell = 1.0 / max(fw.x, fw.y); // the cell's size in pixels
  return line * strength * smoothstep(3.0, 14.0, cell);
}
void main() {
  float v = lines(1000.0, 0.10) + lines(10000.0, 0.17) + lines(100000.0, 0.26) + lines(1000000.0, 0.36);
  float d = length(vXZ - uEye.xz);
  v *= 1.0 - smoothstep(0.25 * uHalf, 0.95 * uHalf, length(vXZ)); // toward the horizon
  v *= 1.0 / (1.0 + d / 3.0e6);
  o = vec4(vec3(min(v, 0.4)), 1.0); // the lines are drawn as the display value: subtle grey on black
}`;
const gprog = program(GRID_VS, GRID_FS, 'grid');
const evao = gl.createVertexArray();
function drawGrid(V, P, e, c) {
  gl.useProgram(gprog);
  const G = (n) => gl.getUniformLocation(gprog, n);
  gl.uniformMatrix4fv(G('uView'), false, V); gl.uniformMatrix4fv(G('uProj'), false, P);
  gl.uniform1f(G('uY'), c[1]); gl.uniform1f(G('uHalf'), 6e6); gl.uniform3f(G('uEye'), ...e);
  gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(2, 2); // behind the land where the rim meets the plane
  gl.bindVertexArray(evao);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  gl.disable(gl.POLYGON_OFFSET_FILL);
}
const NS = 'http://www.w3.org/2000/svg';
const dimSvg = document.createElementNS(NS, 'svg');
dimSvg.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;overflow:hidden';
const dimPath = document.createElementNS(NS, 'path'), dimArrows = document.createElementNS(NS, 'path');
dimPath.setAttribute('stroke', 'rgba(225,230,240,.75)'); dimPath.setAttribute('stroke-width', '1'); dimPath.setAttribute('fill', 'none');
dimArrows.setAttribute('fill', 'rgba(225,230,240,.85)');
const dimLabels = [0, 1].map(() => { const t = document.createElementNS(NS, 'text'); t.setAttribute('fill', 'rgba(235,238,245,.9)'); t.setAttribute('font-size', '12'); t.setAttribute('font-family', 'system-ui, sans-serif'); t.setAttribute('paint-order', 'stroke'); t.setAttribute('stroke', '#000'); t.setAttribute('stroke-width', '3'); return t; });
dimSvg.append(dimPath, dimArrows, ...dimLabels);
document.body.appendChild(dimSvg);
const dimHide = () => { dimSvg.style.display = 'none'; };
const fmtLen = (m) => (m < 1000 ? Math.round(m) + ' m' : +(m / 1000).toPrecision(3) + ' km');
function dimensions(V, P, w, h, c) {
  const cw = canvas.clientWidth, ch = canvas.clientHeight;
  const proj = (p) => { // world -> CSS pixels, or null behind the camera
    const x = V[0] * p[0] + V[4] * p[1] + V[8] * p[2] + V[12], y = V[1] * p[0] + V[5] * p[1] + V[9] * p[2] + V[13], z = V[2] * p[0] + V[6] * p[1] + V[10] * p[2] + V[14];
    const cx = P[0] * x, cy = P[5] * y + P[9] * z, cwv = P[11] * z; // P[9] is the lens shift (0 in orbit)
    if (cwv <= 0) return null;
    return [(cx / cwv * 0.5 + 0.5) * cw, (0.5 - cy / cwv * 0.5) * ch];
  };
  const R = R_VIS, rt = [Math.cos(orbit.yaw), 0, Math.sin(orbit.yaw)];
  let fh = [Math.sin(orbit.yaw), 0, -Math.cos(orbit.yaw)];
  { const p1 = proj([c[0] + fh[0] * R, c[1], c[2] + fh[2] * R]), p2 = proj([c[0] - fh[0] * R, c[1], c[2] - fh[2] * R]); if (p1 && p2 && p1[1] > p2[1]) fh = [-fh[0], 0, -fh[2]]; } // so that -fh points at the camera: the near rim
  const at = (dx, dy, dz) => proj([c[0] + dx, c[1] + dy, c[2] + dz]);
  const off = 1.12 * R, v0 = 1.1 * R; // the diameter line runs in front of the near rim
  const pts = {
    A: at(-rt[0] * R, 0, -rt[2] * R), B: at(rt[0] * R, 0, rt[2] * R),
    A2: at(-rt[0] * R - fh[0] * off, 0, -rt[2] * R - fh[2] * off), B2: at(rt[0] * R - fh[0] * off, 0, rt[2] * R - fh[2] * off),
    V0: at(rt[0] * v0, 0, rt[2] * v0), V1: at(rt[0] * v0, R, rt[2] * v0), T: at(0, R, 0),
  };
  const inside = (p) => p && p[0] > 0 && p[0] < cw && p[1] > 0 && p[1] < ch;
  const showD = inside(pts.A) && inside(pts.B) && inside(pts.A2) && inside(pts.B2), showH = inside(pts.V0) && inside(pts.V1) && inside(pts.T) && inside(pts.A);
  if (!showD && !showH) { dimHide(); return; }
  dimSvg.style.display = '';
  let d = '', ar = '';
  const seg = (p, q) => { d += `M${p[0].toFixed(1)} ${p[1].toFixed(1)}L${q[0].toFixed(1)} ${q[1].toFixed(1)}`; };
  const arrow = (tip, from) => { // a small head at tip, pointing away from `from`
    const dx = tip[0] - from[0], dy = tip[1] - from[1], l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l, s = 8, wd = 2.6;
    ar += `M${tip[0].toFixed(1)} ${tip[1].toFixed(1)}L${(tip[0] - ux * s + uy * wd).toFixed(1)} ${(tip[1] - uy * s - ux * wd).toFixed(1)}L${(tip[0] - ux * s - uy * wd).toFixed(1)} ${(tip[1] - uy * s + ux * wd).toFixed(1)}Z`;
  };
  const label = (t, text, x, y, anchor) => { t.textContent = text; t.setAttribute('x', x.toFixed(1)); t.setAttribute('y', y.toFixed(1)); t.setAttribute('text-anchor', anchor); t.style.display = ''; };
  dimLabels.forEach((t) => (t.style.display = 'none'));
  if (showD) {
    seg(pts.A, pts.A2); seg(pts.B, pts.B2); seg(pts.A2, pts.B2); arrow(pts.A2, pts.B2); arrow(pts.B2, pts.A2);
    label(dimLabels[0], fmtLen(2 * R), (pts.A2[0] + pts.B2[0]) / 2, (pts.A2[1] + pts.B2[1]) / 2 + 15, 'middle');
  }
  if (showH) {
    seg(pts.B, pts.V0); seg(pts.T, pts.V1); seg(pts.V0, pts.V1); arrow(pts.V0, pts.V1); arrow(pts.V1, pts.V0);
    label(dimLabels[1], fmtLen(R), pts.V0[0] + 8, (pts.V0[1] + pts.V1[1]) / 2 + 4, 'start');
  }
  dimPath.setAttribute('d', d); dimArrows.setAttribute('d', ar);
}
// ---- the live sky: one persistent library renderer, its state eased by the library's own StateAnimator, everything we derive read from that state each frame ----
const WRAP = 4096; // the library's clock wrap (seconds)
const SKY = {
  r: null, anim: null, target: null, gov: null, ok: false, canvas: $('sky'), T: 0, t0: performance.now(), last: performance.now(), lastDraw: 0,
  size: '', scale: 1, faceI: 0, lastFace: 0, fresh: true, lastProbe: -1e9, sigAt: -1e9, probed: false, snowRun: 0, sig: '', lastShade: 0, mode: '', S: null,
};
// how far the true horizon (the sea's edge on the curved Earth) sits below level, seen from the eye: sqrt(2h / R)
const horizonDip = () => Math.sqrt((2 * Math.max(1, eye[1] - (cur?.water ?? 0))) / R_EARTH);
const skyTex = gl.createTexture();
const fogTex = gl.createTexture(); // the haze's own small cube (FOG_PX a side), all faces every sky frame
const FOG_PX = 64;
// the cube's mip chain (the haze reads a coarse level): only when all six faces share a size, else plain filtering until they do
function cubeMips() {
  const f = SKY.faceSz ?? [], ok = f.length === 6 && f.every((x) => x === f[0]);
  if (ok) gl.generateMipmap(gl.TEXTURE_CUBE_MAP);
  gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, ok ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
}
let skyReady = false;
// the sky is drawn dry: falling rain or snow is ours (particles), and greys nothing; the clouds slider sets how overcast it is, visibility how thick the air
const wxOf = (w) => (typeof w === 'string' ? window.__atmo?.WEATHER_PRESETS?.[w] : w);
const dryWeather = () => { const p = wxOf(config.sky.weather); return p ? { ...p, precipitation: 0 } : config.sky.weather; };
// The rainbow adapter: the library draws a rainbow only from rain in its own state (u_rain > 0.01, full from 0.25), and we draw the sky dry. So while our rain falls
// with the sun up, the sky is given a trace of rain: 2.5 mm/h is rain 0.25 there, the least that shows the whole bow (it adds a little haze, nothing else we read). Snow and night get none.
const RAINBOW_TRACE = 2.5;
function rainbowTrace(dry) {
  const A = window.__atmo, p = wxOf(config.sky.weather);
  if (!A || !p || p.precipitationType === 'snow' || !(p.precipitation > 0.05)) return dry;
  const sun = A.celestialLights(A.resolveConditions({ time: config.camera.time, weather: dry }), A.DEFAULT_CAMERA, 1).sun;
  return sun.direction[1] > 0 ? { ...dry, precipitation: RAINBOW_TRACE } : dry;
}
const skyConditions = () => ({ time: config.camera.time, weather: rainbowTrace(dryWeather()), celestial: config.sky.celestial, particles: { precipitation: false, contrails: config.sky.contrails }, lens: { droplets: false, flare: false, vignette: false } });
// the rays: the sky's own setting, dropped by the governor's lower tiers (the cloudy frame's two passes are the cost)
const applyRays = () => { if (SKY.r) SKY.r.rays = config.sky.rays * QT.rays; };
function initSky() { return ph('initSky', initSky1); }
function initSky1() {
  const A = window.__atmo;
  if (SKY.r || !A || !config?.sky) return;
  const r = new A.AtmosphereRenderer(SKY.canvas, { timing: true, cloudScale: QT.cloud, rays: config.sky.rays * QT.rays, onReady: (ok) => { SKY.ok = ok; frame(); } });
  SKY.r = r;
  SKY.target = A.resolveConditions(skyConditions());
  SKY.anim = new A.StateAnimator(SKY.target);
  SKY.gov = new A.ResolutionGovernor({ budget: 0.75 * (1000 / 30), min: 0.5 });
  gl.bindTexture(gl.TEXTURE_CUBE_MAP, skyTex);
  gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.bindTexture(gl.TEXTURE_CUBE_MAP, fogTex);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_CUBE_MAP, k, v);
  SKY.ok = r.ready;
  requestAnimationFrame(skyTick);
}
window.addEventListener('atmo', initSky);
// a change of time or weather (a slider, a template, a hash): the target moves, the animator eases the state toward it
window.__skyChanged = (scrub = false) => {
  window.__syncSky?.();
  if (!SKY.anim) return;
  SKY.target = window.__atmo.resolveConditions(skyConditions());
  applyRays();
  SKY.wet = null; // re-read how hard it falls
  if (scrub) { // dragging the time: the sun, moon and stars go straight there (the weather still eases)
    const c = SKY.anim.current;
    for (const [k, v] of Object.entries(SKY.target)) if (typeof v === 'number' && /time|sun|moon|star|night|day|twilight|lunar|solar|celestial|milky/i.test(k)) c[k] = v;
  }
  frame();
};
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
  for (const [name, b] of [['sun', Ls.sun], ['moon', Ls.moon]]) if (b) { LIGHT[name + 'Pos'] = [b.direction[0], b.direction[1], -b.direction[2]]; LIGHT[name + 'Seen'] = b.visibility; }
  if (Ls.sun) LIGHT.sunBody = Ls.sun.color.map((x) => x / Math.max(...Ls.sun.color, 1e-4));
  const m = r.ready && now - SKY.lastProbe > 100 ? r.probe(0, S, undefined, 0, 0, { grid: [2, 2], environment: true }) : null;
  if (m?.environment) {
    SKY.lastProbe = now;
    const e = m.environment, k = SKY.probed ? 1 - Math.exp(-0.1 / 0.25) : 1; SKY.probed = true; // (eased per measurement, ~0.25 s)
    const mixTo = (a, b) => a.map((x, i) => x + (b[i] - x) * k);
    LIGHT.sky = mixTo(LIGHT.sky, e.sky.linear); LIGHT.gnd = mixTo(LIGHT.gnd, e.ground.linear); LIGHT.hor = mixTo(LIGHT.hor, e.horizon.linear);
  }
  { // how hard it rains or snows: from the config's weather (the sky is drawn dry), eased like the sky's own state
    const wp = wxOf(config.sky.weather) ?? {}, amt = Math.log10(1 + (wp.precipitation ?? 0)) / Math.log10(101), snowy = wp.precipitationType === 'snow'; // our own amount from mm/h, changing over the whole range: 0.2 a few flakes, 2 steady, 20 heavy, 100 a blizzard
    const wet = { rain: snowy ? 0 : amt, snow: snowy ? amt : 0 };
    const k = 0.04;
    LIGHT.rain = (LIGHT.rain ?? wet.rain) + (wet.rain - (LIGHT.rain ?? wet.rain)) * k;
    LIGHT.snow = (LIGHT.snow ?? wet.snow) + (wet.snow - (LIGHT.snow ?? wet.snow)) * k;
  }
  LIGHT.wind = S.wind; LIGHT.thunder = S.thunder;
  LIGHT.fogK = (S.haze * 8 + S.rain * 2 + S.snow * 4) / FOG_M; // the weather's haze on the land: visibility, and what the rain and snow take from the view
}
let skyDrew = false;
function skyTick(now) {
  requestAnimationFrame(skyTick);
  ph('skyTick', () => skyTick1(now));
}
function skyTick1(now) {
  govTick(now);
  skyDrew = false;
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
      if (now - SKY.lastDraw >= 1000 / QT.skyFps - 2) { // thirty a second (the tier's rate), the camera ours
        SKY.lastDraw = now; skyDrew = true; GOV.skyDrew = true;
        const times = r.takeGpuTimes();
        if (times.length) GOV.gpuSky = times.reduce((a, b) => a + b, 0) / times.length;
        const sc = Math.min(devicePixelRatio || 1, 1.5) * 0.55 * QT.skyRes, cw = SKY.canvas.clientWidth, ch = SKY.canvas.clientHeight;
        if (times.length) { const before = SKY.gov.scale; if (SKY.gov.update(times, Math.round(cw * sc) * Math.round(ch * sc), now) !== before) SKY.scale = SKY.gov.scale; }
        // the haze: the fog cube, all six faces from the eased state, every sky frame
        r.resize(FOG_PX, FOG_PX);
        gl.bindTexture(gl.TEXTURE_CUBE_MAP, fogTex);
        for (let i = 0; i < 6; i++) {
          r.render(SKY.T, S, A.CUBE_FACE_CAMERAS[i], SKY.anim.wind, SKY.anim.evolution);
          gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, SKY.canvas);
        }
        SKY.size = '';
        // the water mirrors the sky: one cube face at a time when settled (all six when the view comes in or the sky has just settled); while the sky changes, all six each frame at half size
        const chg = now - SKY.sigAt < 1500;
        if (chg) SKY.wasChg = true; else if (SKY.wasChg) { SKY.wasChg = false; SKY.fresh = true; }
        let n = SKY.fresh ? 6 : chg && cur?.water != null ? 6 : now - SKY.lastFace >= QT.faceMs && cur?.water != null ? 1 : 0;
        if (n) {
          const px = chg && !SKY.fresh ? QT.faceW >> 1 : QT.faceW;
          SKY.fresh = false; SKY.lastFace = now;
          r.resize(px, px);
          gl.bindTexture(gl.TEXTURE_CUBE_MAP, skyTex);
          while (n--) {
            r.render(SKY.T, S, A.CUBE_FACE_CAMERAS[SKY.faceI], SKY.anim.wind, SKY.anim.evolution);
            gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + SKY.faceI, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, SKY.canvas);
            (SKY.faceSz ??= [])[SKY.faceI] = SKY.canvas.width;
            SKY.faceI = (SKY.faceI + 1) % 6;
          }
          cubeMips();
          skyReady = true;
          SKY.size = '';
        }
        const w = Math.max(1, Math.round(cw * sc * SKY.scale)), h = Math.max(1, Math.round(ch * sc * SKY.scale));
        if (SKY.size !== w + 'x' + h) { r.resize(w, h); SKY.size = w + 'x' + h; }
        r.render(SKY.T, S, { yaw: view.yaw, pitch: view.pitch + horizonDip(), fov: FOV }, SKY.anim.wind, SKY.anim.evolution); // the sky's horizon lowered to the true one: from a height the sea's edge dips below level, and the library's dark ground would show in the gap
      }
    } else {
      // the dome shows these faces only when we draw, and in orbit we draw when the light or weather moves (or something falls or flashes): so they are redrawn for a second and a half after a change, and not while all is still
      const moving = now - SKY.sigAt < 1500 || LIGHT.rain > 0.001 || LIGHT.snow > 0.001 || LIGHT.thunder > 0.001;
      if (SKY.size !== 'cube') { r.resize(QT.faceO, QT.faceO); SKY.size = 'cube'; }
      let n = SKY.fresh ? 6 : moving && now - SKY.lastFace >= QT.faceOMs ? 1 : 0; // one face per frame; all six when the view comes in
      if (n) {
        SKY.fresh = false; SKY.lastFace = now;
        gl.bindTexture(gl.TEXTURE_CUBE_MAP, skyTex);
        while (n--) {
          r.render(SKY.T, S, A.CUBE_FACE_CAMERAS[SKY.faceI], SKY.anim.wind, SKY.anim.evolution);
          gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + SKY.faceI, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, SKY.canvas);
          (SKY.faceSz ??= [])[SKY.faceI] = SKY.canvas.width;
          SKY.faceI = (SKY.faceI + 1) % 6;
        }
        cubeMips();
        skyReady = true;
      }
    }
  }
  // our picture follows the sky: a redraw when the light or weather moved, every frame while something falls or flashes, and with each sky frame in walk
  const sig = [...SUN, ...LIGHT.sun, ...LIGHT.sky, ...LIGHT.hor, S.rain, S.snow, S.haze, S.wind, S.thunder].map((x) => x.toFixed(3)).join(); // to the thousandth: the 4th decimal of a slow drift is noise, and drew the idle orbit 4 to 14 times a second
  if (sig !== SKY.sig) SKY.sigAt = now;
  if (sig !== SKY.sig || LIGHT.rain > 0.001 || LIGHT.snow > 0.001 || LIGHT.thunder > 0.001) { SKY.sig = sig; frame(); }
  else if (pov === 'walk' && skyReady && skyDrew) frame(); // the water moves with the sky's clock: drawn with each sky frame, not between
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
window.__ms = (n = 30) => { const px = new Uint8Array(4), t = []; for (let i = 0; i < n; i++) { const a = performance.now(); drawNow(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); t.push(performance.now() - a); } t.sort((x, y) => x - y); return +t[t.length >> 1].toFixed(2); };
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
const float RAIN_FAINT = 0.55; // the library's keyframes are read back blurred over a few pixels: its streaks are wider and far fainter than a hairline drawn here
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
  float distC = distD; // the true depth: walking, the near air is the particles' (drawn into the picture), and these layers are the far part only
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
      float vis = (1.0 - smoothstep(distC * 0.97, distC, t)) * (uOrbit == 1 ? 1.0 : smoothstep(100.0, 140.0, t)); // the land in front of this layer hides it; walking, only the thin far layers (those are fine); the near streaks are particles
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
      wt *= 1.0 - smoothstep(distC * 0.97, distC, t); // the land in front of this layer hides it
      float rad = radius;
      if (uOrbit == 0) { wt *= smoothstep(40.0, 60.0, t); rad *= min(1.0, max(0.05 / t, 1.2 * uPxAng) / (2.0 * radius * TAU / n)); } // walking, only beyond 40 m, and each flake no larger than a particle's 5 cm at that distance (or about a pixel): fine distant snow, same density
      if (wt > 0.0) {
        float cs = cos(kk * 1.9), sn = sin(kk * 1.9);
        vec2 g = mp * n + kk * vec2(0.37, 0.61) + vec2(airA * cs + airB * sn, 0.35 * (airB * cs - airA * sn)) * (swing * vA * n);
        float shape = i < 3 ? 1.0 - smoothstep(2.0, 3.0, at) : 0.0;
        vec4 k = vec4(rad, shape, mix(0.30, 0.65, far), min(1.1 * cellPx, 0.20));
        float on = min(fill * mix(0.8, 1.4, sqrt(far)), 1.0 + smoothstep(2.5, 3.5, at));
        wt *= mix(1.0, 1.0, far) * mix(1.0, 0.9 + 0.9 * squall, far);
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
// ---- near rain and snow in walk: real particles in boxes round the eye (a near one 28 m, a far one 120 m), each placed in the vertex shader from its seed and the clock; wrapping as the eye moves ----
// a particle is drawn only above the land and the water; rain also makes rings on the water. Drawn into the scene's target, depth-tested against it.
const PART_GLSL = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DArray;
${HEIGHT_GLSL}
uniform mat4 uView, uProj; uniform vec3 uEye, uR, uUp; uniform float uTm, uWater, uWind, uPx, uRainMode, uFogK, uFar;
vec3 h3(float n) { vec3 p3 = fract(vec3(n) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xxy + p3.yzz) * p3.zyx); }
float lean() { return mix(0.06, 1.2, smoothstep(0.3, 1.0, uWind)); } // the library's rain lean (tan), snow leans the same way, less
out vec3 vC; out vec2 vQ; out float vA; out float vS;
`;
const PART_VS = PART_GLSL + `
void main() {
  int i = gl_InstanceID; int cls = i % 10; float B = cls < 1 ? 8.0 : (cls < 4 ? 26.0 : 120.0); // 10% in the near box (close blur), 30% at 26 m, 60% at 120 m: the middle is the bulk
  vec2 c = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2.0 - 1.0; vQ = c;
  vec3 s = h3(float(i) * 1.7 + 0.3);
  if (uFar > 0.5) { // far shells: 120 m to 3 km, distance log-uniform (a dot's screen density stays even), direction across the view's lower sky, fixed in the world
    vec3 s2 = h3(float(i) * 2.9 + 5.1);
    float r = 120.0 * pow(25.0, s.x), az = s2.x * 6.28318, ey = mix(-0.55, 0.35, s2.y);
    vec3 dir = vec3(cos(az) * sqrt(1.0 - ey * ey), ey, sin(az) * sqrt(1.0 - ey * ey));
    float fl = uRainMode > 0.5 ? 9.0 : 1.1, H = 80.0 + 0.12 * r;
    vec3 w = uEye + dir * r; w.y += H * (0.5 - fract(s.y + fl * uTm / H)) ;
    vA = exp(-uFogK * r); float px = uPx * r;
    vec3 pos;
    if (uRainMode > 0.5) { float wu = 0.8 * px, L = 7.0 * px, u = c.y * 0.5 + 0.5; pos = w - vec3(lean() * 0.3, 1.0, 0.0) * (L * u) + uR * c.x * wu; vA *= 0.5 * (1.0 - 0.7 * u); vQ = vec2(c.x, 0.0); }
    else { pos = w + (uR * c.x + uUp * c.y) * 1.1 * px; vA *= 0.8; vS = 0.0; }
    gl_Position = uProj * uView * vec4(pos, 1.0); return;
  }
  float fall = uRainMode > 0.5 ? 9.0 * (0.85 + 0.3 * s.z) : 0.9 + 0.7 * s.z;
  float ln = uRainMode > 0.5 ? lean() : 1.4 * pow(clamp(uWind, 0.0, 1.0), 1.3);
  vec3 vel = vec3(-fall * ln, -fall, 0.0);
  vec3 p = s * B + vel * uTm;
  if (uRainMode < 0.5) { float ph = uTm * (0.5 + s.x) + s.y * 6.2832; p.x += 0.5 * sin(ph); p.z += 0.5 * cos(ph * 0.83 + s.z * 6.2832); p.y += 0.12 * sin(ph * 2.1); }
  vec3 rel = mod(p - uEye, B) - 0.5 * B;
  vec3 w = uEye + rel;
  int k; float hl = Hat(w.xz, 1.0, k);
  float edge = 1.0 - smoothstep(0.38 * B, 0.5 * B, max(max(abs(rel.x), abs(rel.y)), abs(rel.z)));
  float d = length(rel);
  vA = edge;
  float nf = 1.0 - smoothstep(3.0, 12.0, d); vS = nf; // near: out of focus, fainter
  if (w.y < max(hl, uWater) + 0.02 || d < 0.25) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float px = uPx * d;
  vec3 pos;
  if (uRainMode > 0.5) {
    vec3 ax = normalize(vel), te = normalize(uEye - w), side = normalize(cross(ax, te));
    float wid = 0.005 + 0.004 * s.x, wu = max(wid, 0.9 * px), L = fall / 40.0 * (0.8 + 0.4 * s.y), al = 0.5 * (c.y * 0.5 + 0.5);
    pos = w - ax * (L * (c.y * 0.5 + 0.5)) + side * c.x * wu;
    vA *= min(1.0, wid / wu) * (1.0 - 0.75 * (c.y * 0.5 + 0.5)) * 1.3 * (1.0 - 0.7 * nf);
    vQ = vec2(c.x, 0.0);
  } else {
    float r = 0.015 + 0.02 * s.x * s.x, ru = max(r, 1.3 * px) * (1.0 + 1.5 * nf); // a flake is 3-7 cm across; its screen size is that over its distance
    pos = w + (uR * c.x + uUp * c.y) * ru * 1.25;
    vA *= min(1.0, (r * r) / (ru * ru) * 4.0 * (1.0 - 0.8 * nf));
  }
  vA *= exp(-uFogK * d);
  gl_Position = uProj * uView * vec4(pos, 1.0);
}`;
const PART_FS = `#version 300 es
precision highp float; uniform vec3 uTone; uniform float uRainMode; in vec2 vQ; in float vA; in float vS; out vec4 o;
void main() {
  float d = length(vQ);
  float a = uRainMode > 0.5 ? smoothstep(1.0, 0.2, abs(vQ.x)) : smoothstep(1.0, mix(0.35, 0.0, vS), d);
  a *= vA; o = vec4(uTone * a, a);
}`;
const SPL_VS = PART_GLSL + `
void main() {
  int i = gl_InstanceID; bool near = (i & 1) == 0; float B = near ? 36.0 : 110.0;
  vec2 c = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2.0 - 1.0; vQ = c;
  vec3 s = h3(float(i) * 2.3 + 0.7);
  float cyc = uTm / (0.35 + 0.5 * s.y) + s.z * 40.0, id = floor(cyc), ph = cyc - id;
  vec3 hv = h3(float(i) * 3.1 + id * 7.7 + 1.3);
  vec2 rel = mod(hv.xy * B - uEye.xz, B) - 0.5 * B;
  vec2 xz = uEye.xz + rel;
  int k; float hl = Hat(xz, 1.0, k);
  float d = length(vec3(rel.x, uWater - uEye.y, rel.y));
  vA = (1.0 - smoothstep(0.38 * B, 0.5 * B, max(abs(rel.x), abs(rel.y)))) * pow(1.0 - ph, 1.5) * 0.9;
  if (hl > uWater - 0.05 || d < 0.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float r = (0.05 + 0.4 * ph) * (0.7 + 0.6 * hv.z);
  vec3 pos = vec3(xz.x + c.x * r * 1.2, uWater + 0.01 + 0.0008 * d, xz.y + c.y * r * 1.2);
  vA *= exp(-uFogK * d);
  gl_Position = uProj * uView * vec4(pos, 1.0);
}`;
const SPL_FS = `#version 300 es
precision highp float; uniform vec3 uTone; in vec2 vQ; in float vA; out vec4 o;
void main() { float d = length(vQ) * 1.2; float a = smoothstep(0.16, 0.0, abs(d - 0.85)) * vA * 0.35; o = vec4(uTone * a, a); }`;
const partProg = program(PART_VS, PART_FS, 'particles'), splProg = program(SPL_VS, SPL_FS, 'splashes');
function drawParticles(V, P, e, h) { // rain, snow and ring splashes near the eye, into the target that is bound
  const T = (performance.now() / 1000) % 20000, day = LIGHT.day;
  const snowTone = [0.52, 0.55, 0.62].map((x, k) => x + (0.97 + [0, 0.01, 0.03][k] - x) * day), rainTone = [0.26, 0.29, 0.36].map((x, k) => x + ([0.8, 0.84, 0.9][k] - x) * day);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, LV.h);
  gl.bindVertexArray(emptyVao);
  const run = (prog, n, tone, rainMode, far = 0) => {
    gl.useProgram(prog);
    const Q = (nm) => gl.getUniformLocation(prog, nm);
    gl.uniform1i(Q('uHA'), 0); gl.uniform2f(Q('uOrg'), ...LV.org); gl.uniform1fv(Q('uExt'), LEVELS_M); gl.uniform1i(Q('uN'), LV.n); gl.uniform1f(Q('uRes'), LVRES);
    gl.uniformMatrix4fv(Q('uView'), false, V); gl.uniformMatrix4fv(Q('uProj'), false, P);
    gl.uniform3f(Q('uEye'), ...e); gl.uniform3f(Q('uR'), V[0], V[4], V[8]); gl.uniform3f(Q('uUp'), V[1], V[5], V[9]);
    gl.uniform1f(Q('uTm'), T); gl.uniform1f(Q('uWater'), cur.water ?? 0); gl.uniform1f(Q('uWind'), LIGHT.wind); gl.uniform1f(Q('uPx'), FOV / h);
    gl.uniform1f(Q('uRainMode'), rainMode); gl.uniform1f(Q('uFar'), far); gl.uniform1f(Q('uFogK'), LIGHT.fogK); gl.uniform3f(Q('uTone'), ...tone);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
  };
  if (LIGHT.snow > 0.001) { const q = Math.min(1, LIGHT.snow) ** 1.3; run(partProg, Math.round(PART_MAX * q), snowTone, 0); run(partProg, Math.round(PART_MAX * 0.4 * q), snowTone, 0, 1); }
  if (LIGHT.rain > 0.001) { const q = Math.min(1, LIGHT.rain) ** 1.3; run(partProg, Math.round(PART_MAX * q), rainTone, 1); run(partProg, Math.round(PART_MAX * 0.4 * q), rainTone, 1, 1); run(splProg, Math.round(SPLASH_MAX * q), rainTone, 1); }
  gl.depthMask(true); gl.disable(gl.BLEND);
}
let PART_MAX = QT.part, SPLASH_MAX = QT.spl;
window.__partMax = (a, b) => { PART_MAX = a; SPLASH_MAX = b; };

const PT = { w: 0, h: 0, ms: null, res: null }; // a multisampled target for the scene, and its resolve (colour and depth textures)
function ensureTarget(w, h) {
  const S = Math.min(QT.msaa, gl.getParameter(gl.MAX_SAMPLES));
  if (PT.w === w && PT.h === h && PT.s === S) return;
  if (PT.ms) { gl.deleteFramebuffer(PT.ms.fb); gl.deleteRenderbuffer(PT.ms.c); gl.deleteRenderbuffer(PT.ms.d); gl.deleteFramebuffer(PT.res.fb); gl.deleteTexture(PT.res.c); gl.deleteTexture(PT.res.d); }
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
  Object.assign(PT, { w, h, s: S, ms, res });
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
  const y0 = (cur.water ?? 0) - R_VIS ** 2 / (2 * R_EARTH), size = 2 * R_VIS;
  gl.uniform3f(Q('uC'), orbit.tx, y0, orbit.tz); gl.uniform1f(Q('uR'), R_VIS); gl.uniform1f(Q('uY0'), y0); gl.uniform1f(Q('uSize'), size);
  gl.uniform1i(Q('uOrbit'), orbitV ? 1 : 0);
  gl.uniform1f(Q('uPxAng'), FOV / (canvas.clientHeight * Math.min(devicePixelRatio || 1, 1.5) * 0.55 * QT.skyRes * SKY.scale)); // a pixel of the sky the library draws, in radians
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
function drawNow() { ph('drawNow', drawNow1); }
function drawNow1() {
  if (!cur || !LV || !LV.n) return;
  dirty = false; GOV.drawn++;
  tqPoll();
  const tq = tqBegin();
  try { drawScene(); } finally { tqEnd(tq); }
}
function drawScene() {
  TRI.n = 0; TRI.calls = 0; TRI.frames++; window.__t1 ??= Math.round(performance.now());
  if (easeRadius()) frame();
  if (nBake() > LV.n && !building) relevel();
  ensureShade(LV);
  const dpr = Math.min(devicePixelRatio || 1, QT.dpr);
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
  const fov = pov === 'orbit' ? FOV_ORBIT : FOV, ft = 1 / Math.tan(fov / 2), asp = w / h, nr = pov === 'orbit' ? Math.max(1, orbit.dist * 0.002) : 0.5, fr = pov === 'orbit' ? Math.max(2.2 * R_VIS + orbit.dist, 6e6) : 2.2 * R_VIS;
  const mid = pov === 'orbit' ? [orbit.tx, orbit.tz] : [e[0], e[2]]; // the rings' centre and the curve's: the eye, or the target
  const P = [ft / asp, 0, 0, 0, 0, ft, 0, 0, 0, 0, (fr + nr) / (nr - fr), -1, 0, 0, (2 * fr * nr) / (nr - fr), 0];
  if (pov !== 'orbit') P[9] = ft * Math.tan(view.pitch); // shift lens: slide the picture instead of tilting
  if (pov === 'orbit') drawGrid(V, P, e, dc0(mid));
  gl.useProgram(tprog);
  const U = (n) => gl.getUniformLocation(tprog, n);
  gl.uniformMatrix4fv(U('uView'), false, V);
  gl.uniformMatrix4fv(U('uProj'), false, P);
  gl.uniform3f(U('uEye'), ...e);
  gl.uniform3f(U('uSun'), ...SUN);
  setLightUniforms(tprog, U);
  ensureMesh();
  bakeMesh(mid, LV);
  const vis = pov === 'walk' ? ensureVis(e[1], cur.water ?? 0) : null;
  gl.useProgram(tprog);
  const halfH = Math.atan(asp / ft), seen = pov === 'walk' && halfH < 1.5 ? { a: Math.atan2(f[2], f[0]), half: halfH } : null; // walk: the eye is the centre, the pitch only shifts the picture up and down
  setMesh(tprog, mid, LV);
  gl.uniform1f(U('uVis'), visibilityM());
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, LV.h); gl.uniform1i(U('uHA'), 0);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D_ARRAY, LV.sh); gl.uniform1i(U('uSA'), 1);
  gl.activeTexture(gl.TEXTURE0);
  drawRings(tprog, seen, vis);
  // water after the land (no depth offset: at a grazing angle a slope-scaled offset would push the far water behind the land)
  gl.useProgram(wprog);
  const W = (n) => gl.getUniformLocation(wprog, n);
  gl.uniformMatrix4fv(W('uView'), false, V);
  gl.uniformMatrix4fv(W('uProj'), false, P);
  gl.uniform3f(W('uEye'), ...e);
  gl.uniform3f(W('uSun'), ...SUN);
  setLightUniforms(wprog, W);
  setMesh(wprog, mid, null);
  gl.uniform1f(W('uW'), (cur.water ?? 0));
  gl.uniform1f(W('uVis'), visibilityM());
  gl.uniform3f(W('uKey'), ...LIGHT.sunDir); gl.uniform1f(W('uWind'), LIGHT.wind); gl.uniform1f(W('uRain'), LIGHT.rain); gl.uniform1f(W('uDay'), LIGHT.day);
  gl.uniform1f(W('uMurk'), Math.max(1 - LIGHT.sunVis, 1 - Math.exp((-3.912 * 2000) / Math.max(1, walkVisM())))); gl.uniform1f(W('uSunVis'), LIGHT.sunVis); gl.uniform1f(W('uPxAng'), FOV / h); gl.uniform1f(W('uHaveSky'), skyReady ? 1 : 0);
  gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_CUBE_MAP, skyTex); gl.uniform1i(W('uSkyC'), 2); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_CUBE_MAP, fogTex); gl.uniform1i(W('uSkyF'), 3); gl.activeTexture(gl.TEXTURE0);
  drawRings(wprog, seen, vis);
  if (skyReady && pov === 'orbit') { // the dome last: the land occludes it; its far inside shows behind the land; no haze
    gl.useProgram(dprog);
    const D = (n) => gl.getUniformLocation(dprog, n);
    gl.uniformMatrix4fv(D('uView'), false, V);
    gl.uniformMatrix4fv(D('uProj'), false, P);
    const dc = dc0(mid); // the dome rests on the cap's rim, at the rim's drawn sea level
    drawBodies(V, P, dc, e);
    gl.useProgram(dprog);
    gl.uniform3f(D('uC'), ...dc);
    gl.uniform1f(D('uR'), R_VIS);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, skyTex);
    gl.uniform1i(D('uSky'), 2);
    gl.activeTexture(gl.TEXTURE0);
    gl.enable(gl.CULL_FACE); gl.cullFace(gl.FRONT);
    gl.bindVertexArray(dvao);
    gl.drawElements(gl.TRIANGLES, domeCount, gl.UNSIGNED_SHORT, 0);
    gl.disable(gl.CULL_FACE);
  }
  if (pov === 'orbit') { drawPerson(V, P, e, mid); dimensions(V, P, w, h, dc0(mid)); } else dimHide();
  if (precip && pov === 'walk') drawParticles(V, P, e, h);
  if (precip) drawPrecip(V, P, e, w, h);
  TRI.last = TRI.n;
  compassFrame();
}



// headless check: builds each config, reads the debug text back as JSON
window.__cur = () => cur;
// an estimate of the graphics memory we hold, in MB (levels with mips, the mesh heights, the scene targets, the sky's cubes and its own canvas)
window.__mem = () => {
  const mb = (b) => +(b / 1048576).toFixed(1), m = {}, N = LV ? NL : 0;
  m.levels = mb(N * LVRES * LVRES * 4 * (4 / 3) + N * LVRES * LVRES * 4);
  m.lands = mb(GX.cache.size * GX.res * GX.res * 4);
  m.mesh = mb(BANDS.reduce((a, B) => a + (B.nb + 3) * B.n * 4, 0));
  m.canvas = mb(canvas.width * canvas.height * 8);
  m.target = PT.ms ? mb(PT.w * PT.h * 8 * (PT.s + 1)) : 0;
  const fw = (SKY.faceSz ?? []).reduce((a, x) => a + (x || 0) ** 2, 0) * 4 * (4 / 3);
  m.skyCube = mb(fw); m.fogCube = mb(6 * FOG_PX * FOG_PX * 4 * (4 / 3));
  m.skyCanvas = mb(SKY.canvas.width * SKY.canvas.height * 4 * 3);
  m.total = +Object.values(m).reduce((a, b) => a + b, 0).toFixed(1);
  return m;
};
window.__radius = () => ({ R: Math.round(R_VIS), goal: Math.round(rGoal), levels: LV?.n, vis: Math.round(walkVisM()), hEye: +(eye[1] - (cur.water ?? 0)).toFixed(1), top: Math.round(cur.top - (cur.water ?? 0)) });
window.__test = async (cases) => {
  const out = [];
  for (const [name, cfg] of cases ?? TEMPLATES.map((t) => [t.name, t.config])) {
    lastError = null;
    freeAll(GX);
    const v = setConfig(cfg);
    renderPanel(); syncWater();
    await rebuild(true);
    const r = { name, error: lastError, errors: v.errors, notes: [...v.notes, ...problems.built] };
    if (!lastError) {
      let parsed = null;
      try { parsed = parseDebug(debugText()); } catch (e) { r.parseError = String(e); }
      r.roundtrip = parsed != null && JSON.stringify(parsed) === JSON.stringify(snapshot());
      r.range = [+cur.lo.toFixed(3), +cur.hi.toFixed(3)];
      r.finite = Number.isFinite(cur.lo) && Number.isFinite(cur.hi) && cur.hi > cur.lo;
      r.eyeY = +eye[1].toFixed(3); r.seaY = +cur.water.toFixed(3); r.eyeAboveSea = eye[1] >= cur.water;
      r.places = cur.spots.length;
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
  } catch (e) { $('status').textContent = String(e); window.__ready = 'error: ' + e; }
})();
window.__edit = (f) => { f(config); changed(); }; // (a test hook: change the config as a slider would)
