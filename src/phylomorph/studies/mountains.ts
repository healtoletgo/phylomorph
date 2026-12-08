// mountains.html: background mountains the cheap way, as layered ridgelines (the backdrop method of many games and paintings).
// No geometry: one pass over the screen. Each pixel's direction gives an azimuth and an elevation; each layer is a ridgeline
// round the whole horizon (ridged noise sampled on a circle, so it closes on itself), nearer layers lower and darker, farther
// layers taller and paler with haze. A pixel belongs to the nearest layer whose crest stands above it. Its light comes from
// the ridgeline's own slope, read a little to the side the lower it lies (so the lit and shaded faces split down diagonal
// ridges from each summit), plus faint gully streaks. Values come from the hash and redraw at once.
import { compile } from '../terrain.ts';

const num = (k: string, d: number): number => {
  const v = new URLSearchParams(location.hash.slice(1)).get(k);
  return v === null || v === '' || Number.isNaN(Number(v)) ? d : Number(v);
};
/** the look's values, from the hash */
const LOOK = { height: 1, layers: 4, peaks: 1, sharp: 1, gullies: 1, haze: 1, sun: 0.3, seed: 0 };

const canvas = document.getElementById('view') as HTMLCanvasElement;
const gl = canvas.getContext('webgl2', { antialias: false, alpha: false }) as WebGL2RenderingContext;

const VS = `#version 300 es
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;

const FS = `#version 300 es
precision highp float;
uniform vec2 uSize; uniform float uTurn, uTilt, uFov;
uniform float uHeight, uLayers, uPeaks, uSharp, uGullies, uHaze, uSun, uSeed;
out vec4 o;
const float TAU = 6.2831853;
vec2 hash2(vec2 p) { p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453) * 2.0 - 1.0; }
float gnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(dot(hash2(i), f), dot(hash2(i + vec2(1, 0)), f - vec2(1, 0)), u.x),
             mix(dot(hash2(i + vec2(0, 1)), f - vec2(0, 1)), dot(hash2(i + vec2(1, 1)), f - vec2(1, 1)), u.x), u.y);
}
float h1(float x) { return fract(sin(x * 12.9898 + uSeed * 78.233) * 43758.5453); }
// a layer's crest is the highest of placed peaks: each cell round the horizon holds one main peak and one lower shoulder
// beside it, each a cone with a concave fall and its own reach to each side. Returns the crest and, through pk, the winning
// peak: (apex azimuth, apex height, reach, lean of the ridge that runs down its front).
float crest(float az, float i, float n, out vec4 pk) {
  float far = 1.0 - i / max(n - 1.0, 1.0); // 1 farthest, 0 nearest
  float top = uHeight * (0.05 + 0.17 * far);
  float N = max(3.0, floor((20.0 + 7.0 * i) * uPeaks));
  float W = TAU / N;
  float x = az / W, c = floor(x);
  float best = 0.0; pk = vec4(az, 0.0, W, 0.0);
  float pw = 1.15 + 0.5 * uSharp; // >1: concave slopes, steep near the top
  for (int j = -2; j <= 2; j++) {
    float cc = c + float(j);
    float id = mod(cc, N) + 97.0 * i;
    for (int k = 0; k < 2; k++) {
      float s0 = id * 7.31 + float(k) * 3.17;
      float H = top * (0.5 + 0.5 * h1(s0 + 0.1));
      float ap = (cc + 0.5 + 0.6 * (h1(s0 + 0.2) - 0.5)) * W;
      float wl = W * (0.8 + 0.7 * h1(s0 + 0.3)), wr = W * (0.8 + 0.7 * h1(s0 + 0.4));
      if (k == 1) { // the shoulder: lower, to one side of the main peak
        float side = h1(s0 + 0.5) < 0.5 ? -1.0 : 1.0;
        H *= 0.55 + 0.2 * h1(s0 + 0.6);
        ap += side * W * (0.35 + 0.25 * h1(s0 + 0.7));
        wl *= 0.7; wr *= 0.7;
      }
      float d = az - ap;
      float w = d < 0.0 ? wl : wr;
      float v = H * pow(max(0.0, 1.0 - abs(d) / w), pw);
      if (v > best) { best = v; pk = vec4(ap, H, w, 0.7 * (h1(s0 + 0.8) - 0.5)); }
    }
  }
  // a little jag along the crest, less toward the valleys
  best += top * 0.025 * gnoise(vec2(az * 90.0, i * 5.0)) * smoothstep(0.0, top * 0.5, best);
  return best;
}
void main() {
  vec2 uv = (gl_FragCoord.xy / uSize) * 2.0 - 1.0;
  float t = tan(radians(uFov) * 0.5);
  vec3 d = normalize(vec3(uv.x * t * uSize.x / uSize.y, uv.y * t, 1.0));
  float ct = cos(radians(uTilt)), st = sin(radians(uTilt));
  d = vec3(d.x, d.y * ct + d.z * st, -d.y * st + d.z * ct);
  float az = atan(d.x, d.z) + radians(uTurn), el = asin(clamp(d.y, -1.0, 1.0));
  vec3 zen = vec3(0.24, 0.42, 0.78), hor = vec3(0.70, 0.80, 0.90);
  vec3 sky = mix(hor, zen, pow(clamp(el / 0.9, 0.0, 1.0), 0.6));
  float sunAz = TAU * uSun;
  vec3 col = sky;
  if (el < 0.0) {
    // the plain: green, hazing toward the horizon
    float far = exp(el * 9.0);
    col = mix(vec3(0.33, 0.48, 0.20), hor * 0.92, far * 0.75 * uHaze);
  } else {
    float n = clamp(floor(uLayers + 0.5), 1.0, 8.0);
    for (float i = n - 1.0; i >= 0.0; i -= 1.0) { // nearest first: the first crest above the pixel hides the rest
      vec4 pk;
      float c = crest(az, i, n, pk);
      if (el > c) continue;
      float far = 1.0 - i / max(n - 1.0, 1.0);
      float depth = c - el; // radians below the crest
      // the peak's front ridge runs down from its apex, leaning; it splits the face to its left from the face to its right
      float drop = max(pk.y - el, 0.0) / max(pk.y, 1e-4);
      float sd = (az - pk.x - pk.w * pk.z * drop) >= 0.0 ? 1.0 : -1.0;
      float edge = smoothstep(0.0, 0.004, abs(az - pk.x - pk.w * pk.z * drop)); // a soft edge one pixel wide or so
      float toward = cos(az - sunAz); // the sun behind the viewer lights both faces
      float lit = 0.5 + 0.38 * sd * sin(sunAz - az) * edge + 0.18 * toward;
      lit += 0.12 * (1.0 - drop); // lighter toward the summit
      // gullies: faint streaks down the fall line of each face
      float g = gnoise(vec2((az - pk.x) / pk.z * 14.0 + drop * 4.0 * sd, i * 7.0 + 0.5));
      lit += uGullies * 0.07 * g * smoothstep(0.0, 0.2, drop);
      lit = clamp(lit, 0.0, 1.0);
      vec3 shade = vec3(0.17, 0.21, 0.30), light = vec3(0.74, 0.75, 0.77);
      vec3 rock = mix(shade, light, smoothstep(0.1, 0.9, lit));
      float h = uHaze * (0.04 + 0.6 * pow(far, 1.6));
      col = mix(rock, hor, clamp(h, 0.0, 0.92));
      // the foot of each layer fades into the haze
      col = mix(col, hor, uHaze * 0.35 * smoothstep(0.03, 0.0, el) * (0.4 + 0.6 * far));
      break;
    }
  }
  o = vec4(pow(col, vec3(1.0 / 1.1)), 1.0);
}`;

const prog = compile(gl, VS, FS);
const U = (k: string): WebGLUniformLocation | null => gl.getUniformLocation(prog, k);
const state = { turn: num('turn', 0), tilt: num('tilt', 6), fov: num('fov', 40) };
const fromHash = (): void => {
  state.turn = num('turn', state.turn);
  state.tilt = num('tilt', state.tilt);
  state.fov = num('fov', state.fov);
};

function frame(): void {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const w = Math.round(canvas.clientWidth * dpr);
  const h = Math.round(canvas.clientHeight * dpr);
  if (canvas.width !== w || canvas.height !== h) [canvas.width, canvas.height] = [w, h];
  gl.viewport(0, 0, w, h);
  gl.useProgram(prog);
  gl.uniform2f(U('uSize'), w, h);
  gl.uniform1f(U('uTurn'), state.turn);
  gl.uniform1f(U('uTilt'), state.tilt);
  gl.uniform1f(U('uFov'), state.fov);
  for (const k of Object.keys(LOOK) as (keyof typeof LOOK)[])
    gl.uniform1f(U(`u${k.charAt(0).toUpperCase()}${k.slice(1)}`), num(k, LOOK[k]));
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

let queued = false;
const draw = (): void => {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    frame();
  });
};
addEventListener('resize', draw);
addEventListener('hashchange', () => {
  fromHash();
  draw();
});
let last: [number, number] | null = null;
canvas.addEventListener('pointerdown', (e) => {
  last = [e.clientX, e.clientY];
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  if (!last) return;
  state.turn -= (e.clientX - last[0]) * 0.12;
  state.tilt = Math.max(-20, Math.min(60, state.tilt + (e.clientY - last[1]) * 0.12));
  last = [e.clientX, e.clientY];
  draw();
});
canvas.addEventListener('pointerup', () => {
  last = null;
});
draw();

// the frame's cost once: ten frames, then a read to wait for them
requestAnimationFrame(() =>
  requestAnimationFrame(() => {
    const t0 = performance.now();
    for (let i = 0; i < 10; i++) frame();
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    const ms = (performance.now() - t0) / 10;
    document.title = `frame ${ms.toFixed(1)} ms`;
    (window as unknown as { __frameMs: number }).__frameMs = ms;
  }),
);
