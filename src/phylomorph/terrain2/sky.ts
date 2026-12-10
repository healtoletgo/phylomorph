// The sky: the library's renderer (sky/atmosphere.js, ours to change) drawing into our own WebGL2 context, as the first pass of a frame.
// It draws into an offscreen target at scale k of the canvas (the frame's own camera and clock), and one pass lays that behind the land (linear upsample).
// One small cube (CUBE_PX a face, mipped) is redrawn by the library from the eased sky state, all six faces, only when the state has moved (a signature to the
// thousandth); a 3x1 float texture (sky, ground, horizon light, linear) is made from its mips on the GPU then. The land reads those, and the cube by bearing (haze, reflection).
// State: the sky leaves its program, buffers and flags set; `draw` sets ours it needs before (no VAO, depth/blend/cull/scissor off) and
// restores the few things it changes that other passes read without setting (UNPACK_ALIGNMENT at construction); every later pass of ours sets its own state in full.
import { locations, program } from './gl.ts';
import { complete } from './problems.ts';
import * as A from './sky/atmosphere.js';

const CUBE_PX = 128;
const R_EARTH = 6371000;
const RAINBOW_TRACE = 2.5; // as terrain/: the sky is drawn dry, but with the sun up and rain falling it is given a trace of rain, the least that shows the whole bow

type Weather = string | Record<string, unknown> | undefined;
type SkyConfig = { weather?: Weather; celestial?: unknown; contrails?: unknown; rays?: number } | undefined;

const wx = (w: Weather) => (typeof w === 'string' ? A.WEATHER_PRESETS[w] : w);

/** the library's conditions for a config and an hour: terrain/'s skyConditions, with its dry weather and rainbow trace */
function conditions(sky: SkyConfig, hours: number) {
  const p = wx(sky?.weather);
  const dry = p ? { ...p, precipitation: 0 } : sky?.weather;
  let weather = dry;
  if (p && p.precipitationType !== 'snow' && p.precipitation > 0.05) {
    const sun = A.celestialLights(A.resolveConditions({ time: hours, weather: dry }), A.DEFAULT_CAMERA, 1).sun;
    if (sun.direction[1] > 0) weather = { ...dry, precipitation: RAINBOW_TRACE };
  }
  return A.resolveConditions({
    time: hours,
    weather,
    celestial: sky?.celestial,
    particles: { precipitation: false, contrails: sky?.contrails },
    lens: { droplets: false, flare: false, vignette: false },
  });
}

const TRI = `#version 300 es
uniform float uFlip; out vec2 v;
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); v = vec2(p.x, mix(p.y, 1.0 - p.y, uFlip)); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;
const BLIT = `#version 300 es
precision highp float; uniform sampler2D uT; in vec2 v; out vec4 o;
void main() { o = vec4(texture(uT, v).rgb, 1.0); }`;
// sky, ground, horizon light (linear) from the cube's coarse mips: the top and bottom faces' averages, and the ring just above the horizon
const AMB = `#version 300 es
precision highp float; uniform samplerCube uC; out vec4 o;
vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }
void main() {
  int i = int(gl_FragCoord.x);
  if (i == 0) o = vec4(lin(textureLod(uC, vec3(0.0, 1.0, 0.0), 7.0).rgb), 1.0);
  else if (i == 1) o = vec4(lin(textureLod(uC, vec3(0.0, -1.0, 0.0), 7.0).rgb), 1.0);
  else {
    vec3 c = vec3(0.0);
    for (int k = 0; k < 8; k++) { float a = float(k) * 0.7853982; c += lin(textureLod(uC, vec3(cos(a), 0.14, sin(a)), 4.0).rgb); }
    o = vec4(c / 8.0, 1.0);
  }
}`;

const smooth01 = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function createSky(gl: WebGL2RenderingContext, canvas: HTMLCanvasElement, onReady: (ok: boolean) => void) {
  const rays = 0;
  const created = performance.now();
  let compileMs = 0; // from here to the library's program linked (the first frame's wait)
  const r = new A.AtmosphereRenderer(canvas, {
    gl,
    colorSpace: 'srgb',
    cloudScale: 1,
    rays,
    onReady: (ok: boolean) => {
      compileMs = Math.round(performance.now() - created);
      onReady(ok);
    },
  });
  const size = { width: 1, height: 1 }; // the library reads its drawing size from its canvas: it draws into targets of ours, so this is theirs
  r.canvas = size;
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); // the library sets 1 for its noise textures
  let key = '';
  let target = conditions(undefined, 12); // the state the animator eases to
  let anim = new A.StateAnimator(target);
  let clock = 0; // the frame's own seconds, as draw is given them
  const blit = program(gl, TRI, BLIT, 'sky blit');
  const blitU = locations(gl, blit);
  const amb = program(gl, TRI, AMB, 'ambient');
  const ambU = locations(gl, amb);

  const target2d = (w: number, h: number) => {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    complete(gl, 'sky target');
    return { tex: tex as WebGLTexture, fbo: fbo as WebGLFramebuffer, w, h };
  };
  let band = target2d(1, 1);
  const face = target2d(CUBE_PX, CUBE_PX); // a face is drawn here, then flipped into the cube (the cube's rows run from the top)

  const cube = gl.createTexture() as WebGLTexture;
  gl.bindTexture(gl.TEXTURE_CUBE_MAP, cube);
  gl.texStorage2D(gl.TEXTURE_CUBE_MAP, Math.log2(CUBE_PX) + 1, gl.RGBA8, CUBE_PX, CUBE_PX);
  gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const cubeFbo = gl.createFramebuffer() as WebGLFramebuffer;
  const ambient = gl.createTexture() as WebGLTexture; // 3x1: sky, ground, horizon (linear)
  gl.bindTexture(gl.TEXTURE_2D, ambient);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, 3, 1);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  const ambFbo = gl.createFramebuffer() as WebGLFramebuffer;
  gl.bindFramebuffer(gl.FRAMEBUFFER, ambFbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, ambient, 0);
  complete(gl, 'sky ambient');

  let sig = '';
  let scale = 1; // the share of the canvas the sky is drawn at, before the night floor; the governor's to set
  const st = { k: 1, w: 0, h: 0, cubeDraws: 0, cubeMs: 0, cubeAt: [] as number[] };

  const flat = () => {
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.SCISSOR_TEST);
    gl.depthMask(false);
    gl.colorMask(true, true, true, true);
    gl.bindVertexArray(null);
  };
  const render = (cam: { yaw: number; pitch: number; fov: number }, w: number, h: number, into: WebGLFramebuffer) => {
    r.target = into;
    gl.bindFramebuffer(gl.FRAMEBUFFER, into);
    r.resize(w, h);
    r.render(clock % 4096, anim.current, cam, anim.wind, anim.evolution);
    r.target = null;
  };

  /** the cube from the eased state, only if the state has moved (to the thousandth); true if drawn */
  const cubeFrom = (): boolean => {
    const s = anim.current;
    const sg = [
      s.sunElevation,
      s.sunAzimuth,
      s.moonElevation,
      s.moonAzimuth,
      s.moonPhase,
      s.cloudCover,
      s.rain,
      s.snow,
      s.haze,
      s.wind,
      s.thunder,
    ]
      .map((x: number) => x.toFixed(3))
      .join();
    if (sg === sig || !r.ready) return false;
    sig = sg;
    const t0 = performance.now();
    flat();
    A.CUBE_FACE_CAMERAS.forEach((cam: { yaw: number; pitch: number; fov: number }, i: number) => {
      render(cam, CUBE_PX, CUBE_PX, face.fbo);
      gl.bindFramebuffer(gl.FRAMEBUFFER, cubeFbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, cube, 0);
      if (i === 0 && !st.cubeDraws) complete(gl, 'sky cube');
      gl.viewport(0, 0, CUBE_PX, CUBE_PX);
      gl.useProgram(blit);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, face.tex);
      gl.uniform1i(blitU('uT'), 0);
      gl.uniform1f(blitU('uFlip'), 1);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, cube);
    gl.generateMipmap(gl.TEXTURE_CUBE_MAP);
    gl.bindFramebuffer(gl.FRAMEBUFFER, ambFbo);
    gl.viewport(0, 0, 3, 1);
    gl.useProgram(amb);
    gl.uniform1i(ambU('uC'), 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    st.cubeDraws++;
    st.cubeAt.push(performance.now());
    if (st.cubeAt.length > 64) st.cubeAt.shift();
    st.cubeMs = performance.now() - t0; // CPU side; `cubeCost` reads the GPU's
    return true;
  };

  return {
    get ready(): boolean {
      return r.ready;
    },
    cube,
    ambient,
    /** the sky for a config and an hour: a new state is the animator's from the start (no easing yet) */
    set(sky: SkyConfig, hours: number) {
      const k = JSON.stringify([sky, hours]);
      if (k === key) return;
      key = k;
      target = conditions(sky, hours);
      anim = new A.StateAnimator(target);
      r.rays = (sky?.rays ?? 0) as number;
    },
    /** the share of the canvas the sky is drawn at (before the night floor) */
    get scale() {
      return scale;
    },
    set scale(k: number) {
      scale = k;
    },
    /** draws the sky (at the frame's time `t`, seconds) at its scale into its target (the eye's view, degrees; the horizon is lowered to the true one at height `eyeAbove`), then the target behind everything into the default framebuffer, the whole of it */
    draw(view: { yaw: number; pitch: number; fov: number }, eyeAbove: number, t = clock) {
      anim.step(target, Math.min(0.1, Math.max(0, t - clock))); // the clouds drift and evolve by the frame's clock
      clock = t;
      const rad = Math.PI / 180;
      const dip = Math.sqrt((2 * Math.max(1, eyeAbove)) / R_EARTH);
      const cam = { yaw: view.yaw * rad, pitch: view.pitch * rad + dip, fov: view.fov * rad };
      const cw = canvas.width;
      const ch = canvas.height;
      flat();
      cubeFrom();
      // at night never under half a pixel to a CSS pixel: the stars would sparkle as the view turns
      const night = anim.current.sunElevation < (-6 * Math.PI) / 180;
      const k = Math.min(1, night ? Math.max(scale, 0.5) : scale);
      const w = Math.max(1, Math.round(cw * k));
      const h = Math.max(1, Math.round(ch * k));
      if (band.w !== w || band.h !== h) {
        gl.deleteTexture(band.tex);
        gl.deleteFramebuffer(band.fbo);
        band = target2d(w, h);
      }
      st.k = k;
      st.w = w;
      st.h = h;
      render(cam, w, h, band.fbo);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, cw, ch);
      gl.useProgram(blit);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, band.tex);
      gl.uniform1i(blitU('uT'), 0);
      gl.uniform1f(blitU('uFlip'), 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.depthMask(true);
    },
    /** what the sea reads of the sky: the clock, wind, rain, cloud cover, the star field's gate (deep night) and the sun's visibility */
    water(): Record<string, number> {
      const s = anim.current;
      const se = Math.sin(s.sunElevation);
      return {
        t: (performance.now() / 1000) % 4096,
        wind: s.wind,
        rain: s.rain,
        cover: s.cloudCover,
        bortle: s.celestial?.bortle ?? 6,
        starF: 1 - smooth01(-0.22, -0.08, se),
        day: smooth01(-0.17, 0.14, se),
        sunVis: 1 - smooth01(0.55, 0.95, s.cloudCover),
      };
    },
    /** the sky's day (0 night, 1 day), as the land's colours use it */
    day: () => smooth01(-0.17, 0.14, Math.sin(anim.current.sunElevation)),
    state() {
      const t = st.cubeAt;
      const span = t.length > 1 ? ((t[t.length - 1] as number) - (t[0] as number)) / 1000 : 0;
      return {
        compileMs,
        k: Number(st.k.toFixed(3)),
        size: [st.w, st.h],
        cubeDraws: st.cubeDraws,
        cubePerSecond: span > 0 ? Number(((t.length - 1) / span).toFixed(2)) : 0,
      };
    },
    /** ms to redraw the cube (all six faces, mips, light), the GPU finished */
    cubeCost(): number {
      const px = new Uint8Array(4);
      sig = '';
      const a = performance.now();
      cubeFrom();
      gl.bindFramebuffer(gl.FRAMEBUFFER, ambFbo);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.HALF_FLOAT, new Uint16Array(4));
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      void px;
      return Number((performance.now() - a).toFixed(1));
    },
    /** the three ambient colours, linear (a read for checks only) */
    ambientColours(): number[][] {
      const out = new Float32Array(12);
      gl.bindFramebuffer(gl.FRAMEBUFFER, ambFbo);
      gl.readPixels(0, 0, 3, 1, gl.RGBA, gl.FLOAT, out);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return [0, 1, 2].map((i) => [...out.slice(i * 4, i * 4 + 3)].map((x) => Number(x.toFixed(3))));
    },
  };
}
