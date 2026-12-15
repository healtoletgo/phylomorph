// Vendored from Terrain's sky.ts (Terrain's sky, ported unchanged so Landfall owns its sky;
// since 2026-12-15 the only copy: Terrain's pages import it).
// The sky: the library's renderer (sky/renderer.ts, ours to change) drawing into our own WebGL2 context,
// as the first pass of a frame.
// It draws into an offscreen target at scale k of the canvas (the frame's own camera and clock),
// and one pass lays that behind the land (linear upsample).
// One small cube (CUBE_PX a face, mipped) is redrawn by the library from the sky's state (skystate.ts), all six faces,
// only when the state has moved (its dirty flag); a second cube is drawn of the same sky without its clouds (the air's
// colour: smooth round the horizon, never a cloud's shape); a float texture (sky, ground, horizon light,
// the clear horizon's light, then the clear air's colour at AIR_N bearings;
// linear) is made from their mips on the GPU then. The land reads those, and the cube by bearing (haze, reflection).
// State: the sky leaves its program, buffers and flags set; `draw` sets ours it needs before (no VAO,
// depth/blend/cull/scissor off) and
// restores the few things it changes that other passes read without setting (UNPACK_ALIGNMENT at construction);
// every later pass of ours sets its own state in full.

import { OUTPUT } from '../output.ts';
import { arrived, build, locations, made } from './gl.ts';
import { R_EARTH } from './math.ts';
import { createMoon } from './moon.ts';
import { complete } from './problems.ts';
import { CUBE_FACE_CAMERAS } from './sky/camera.ts';
import { createSkyRenderer } from './sky/renderer.ts';
import { createCloudShadow } from './sky/shadow.ts';
import { createSkyState, type SkyConfig, type SkyState } from './skystate.ts';
import { createStars } from './stars.ts';

const CUBE_PX = 128;
/** the mesh is the sea's bed, 60 km out and some hundreds of metres down: its edge is under the horizon by less */
const FAR_EDGE = 0.02;
/**
 * the air's colour round the horizon: this many bearings in the ambient texture after its four colours (haze.glsl reads
 * them back and mixes neighbours)
 */
/**
 * the checks' hook (main.ts): a page begun with window.__pin set draws at a fixed clock; it redraws the cube whole,
 * so its frames repeat exactly
 */
export const PINNED = typeof (globalThis as Record<string, unknown>)['__pin'] === 'number';
const AIR_N = 32;
const AMB_W = 4 + AIR_N;

const CLOUD_CLOCK_WRAP = 4096;

const TRI = `#version 300 es
uniform float uFlip; out vec2 v;
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  v = vec2(p.x, mix(p.y, 1.0 - p.y, uFlip)); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;
// the sky on the screen: display-coded sRGB in, through the same output transform the land ends with
const SCREEN = `#version 300 es
precision highp float; uniform sampler2D uT; uniform float uExposure; uniform vec3 uGlow; in vec2 v; out vec4 o;
${OUTPUT}
void main() {
  vec3 c = texture(uT, v).rgb;
  c = mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
  o = vec4(output_(c + glowSeen(uGlow), uExposure), 1.0);
}`;
const BLIT = `#version 300 es
precision highp float; uniform sampler2D uT; in vec2 v; out vec4 o;
void main() { o = vec4(texture(uT, v).rgb, 1.0); }`;
// sky, ground, horizon light (linear) from the cube's coarse mips, as the first terrain page's probe measured them:
// the sky is the whole upper hemisphere's average (equal-area taps, so the sunset glow counts, not the zenith alone),
// the ground the lower's, the horizon the band 0 to 15 degrees up
const AMB = `#version 300 es
precision highp float; uniform samplerCube uC, uK; out vec4 o;
vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }
void main() {
  int i = int(gl_FragCoord.x);
  vec3 c = vec3(0.0);
  if (i < 2) {
    float sg = i == 0 ? 1.0 : -1.0; // 6 bands of equal height (equal area) by 8 bearings
    for (int j = 0; j < 6; j++) for (int k = 0; k < 8; k++) {
      float y = (float(j) + 0.5) / 6.0, r = sqrt(1.0 - y * y), a = (float(k) + 0.5 * float(j & 1)) * 0.7853982;
      c += lin(textureLod(uC, vec3(r * cos(a), sg * y, r * sin(a)), 3.0).rgb);
    }
    o = vec4(c / 48.0, 1.0);
  } else if (i == 2) {
    for (int j = 0; j < 3; j++) for (int k = 0; k < 8; k++) {
      // 2.5, 7.5, 12.5 degrees up
      float e = (float(j) + 0.5) * 0.0872665, a = (float(k) + 0.5 * float(j & 1)) * 0.7853982;
      c += lin(textureLod(uC, vec3(cos(e) * cos(a), sin(e), cos(e) * sin(a)), 4.0).rgb);
    }
    o = vec4(c / 24.0, 1.0);
  // the same band of the sky without its clouds: what the cloud cover does to the horizon's light is the ratio of the
  // two
  } else if (i == 3) {
    for (int j = 0; j < 3; j++) for (int k = 0; k < 8; k++) {
      float e = (float(j) + 0.5) * 0.0872665, a = (float(k) + 0.5 * float(j & 1)) * 0.7853982;
      c += lin(textureLod(uK, vec3(cos(e) * cos(a), sin(e), cos(e) * sin(a)), 4.0).rgb);
    }
    o = vec4(c / 24.0, 1.0);
  // the air: the clear sky's colour 2 degrees up round the horizon,
  // AIR_N bearings from the cube's +X turning to +Z (the shader's hazeAt reads it back)
  } else {
    float a = (float(i - 4) + 0.5) * 6.2831853 / float(AIR_N), e = 0.035;
    o = vec4(lin(textureLod(uK, vec3(cos(e) * cos(a), sin(e), cos(e) * sin(a)), 2.0).rgb), 1.0);
  }
}`.replaceAll('AIR_N', String(AIR_N));

/**
 * the sky as it would be without a cloud, rain or snow: the air's colour is of the sky's light alone (its other parts,
 * the sun, the haze and the time, stay)
 */
const clearOf = (s: SkyState): SkyState => ({
  ...s,
  cloudCover: 0,
  clouds: Object.fromEntries(Object.keys(s.clouds).map((k) => [k, 0])) as SkyState['clouds'],
  features: { anvil: 0, velum: 0, lenticular: 0, distance: 0, softness: 0 },
  rain: 0,
  snow: 0,
  thunder: 0,
  contrails: 0,
  icePlates: 0,
});

// vendored from Terrain's sky;
// to be split when the sky is worked on
// biome-ignore lint/complexity/noExcessiveLinesPerFunction: the reason is in the comment above
export function createSky(
  gl: WebGL2RenderingContext,
  canvas: HTMLCanvasElement,
  onReady: (ok: boolean) => void,
  onStars: () => void, // the stars', the moon's or a weather class's own program or map arrived: the caller draws again
  part: <T>(name: string, f: () => T) => T = (_, f) => f(), // the bench's timing of the night sky's parts
) {
  const created = performance.now();
  let compileMs = 0; // from here to the library's program linked (the first frame's wait)
  const r = createSkyRenderer(
    gl,
    (ok: boolean) => {
      compileMs = Math.round(performance.now() - created);
      onReady(ok);
    },
    () => onStars(), // a weather class's own program linked: draw again with it
  );
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); // the library sets 1 for its noise textures
  const state = createSkyState(); // resolved once in set()
  const shadow = createCloudShadow(gl, r.noise); // the clouds' shadows on the ground (sky/shadow.ts)
  const stars = createStars(gl, onStars, part);
  const moon = createMoon(gl, onStars); // its map arriving asks for a frame as a catalogue does
  const moonLight = [0, 1, 0, 0];
  // yaw, pitch, fov, aspect of the last frame's sky target: the water projects the reflected ray with it
  const starCam = [0, 0, 1, 1];
  let travelled = 0; // the journey, degrees round the loop: where the stars are seen from
  let clock = 0; // the frame's own seconds, as draw is given them
  const blitBuilt = build(gl, TRI, BLIT, 'sky blit');
  const blit = blitBuilt.prog;
  const blitU = locations(gl, blit);
  const screenBuilt = build(gl, TRI, SCREEN, 'sky screen');
  const screen = screenBuilt.prog;
  const screenU = locations(gl, screen);
  const ambBuilt = build(gl, TRI, AMB, 'ambient');
  const amb = ambBuilt.prog;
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
  let target = target2d(1, 1);
  // a face is drawn here, then flipped into the cube (the cube's rows run from the top)
  const face = target2d(CUBE_PX, CUBE_PX);

  const makeCube = () => {
    const t = made(gl.createTexture(), 'texture');
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, t);
    gl.texStorage2D(gl.TEXTURE_CUBE_MAP, Math.log2(CUBE_PX) + 1, gl.RGBA8, CUBE_PX, CUBE_PX);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };
  // the cube the land reads, and the same sky without its clouds; a redraw is made in the other pair, a face at a time,
  // and the pairs swap when it is whole
  let live = { cube: makeCube(), clear: makeCube() };
  let back = { cube: makeCube(), clear: makeCube() };
  const cubeFbo = made(gl.createFramebuffer(), 'framebuffer');
  // AMB_W x 1 (linear): sky, ground, horizon, the clear horizon, then the clear air round the horizon
  const ambient = made(gl.createTexture(), 'texture');
  gl.bindTexture(gl.TEXTURE_2D, ambient);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, AMB_W, 1);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  const ambFbo = made(gl.createFramebuffer(), 'framebuffer');
  gl.bindFramebuffer(gl.FRAMEBUFFER, ambFbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, ambient, 0);
  complete(gl, 'sky ambient');

  let glow: [number, number, number] = [0, 0, 0]; // the night's own light (sun.ts), from the frame
  let exposure = 1; // the output transform's, from the frame (the land's own)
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
  const render = (
    cam: { yaw: number; pitch: number; fov: number },
    w: number,
    h: number,
    into: WebGLFramebuffer,
    probe = false,
    from: SkyState = state.current,
    at = clock,
    drift = state.drift,
  ) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, into);
    r.render(w, h, at % CLOUD_CLOCK_WRAP, from, cam, drift.wind, drift.evolution, into, probe);
  };

  /**
   * a redraw of the cube in progress: the sky as it was when it began (so a redraw is the same however it is spread),
   * and the steps done: a face of the cloudy cube (0 to 5), of the clear one (6 to 11),
   * then the mips and the ambient light (12)
   */
  let job: {
    from: SkyState;
    clear: SkyState;
    at: number;
    drift: { wind: number; evolution: number };
    step: number;
  } | null = null;
  const stepMs = { worst: 0 };

  const faceInto = (into: WebGLTexture, from: SkyState, i: number, j: NonNullable<typeof job>) => {
    const cam = CUBE_FACE_CAMERAS[i] as { yaw: number; pitch: number; fov: number };
    render(cam, CUBE_PX, CUBE_PX, face.fbo, true, from, j.at, j.drift);
    gl.bindFramebuffer(gl.FRAMEBUFFER, cubeFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, into, 0);
    if (i === 0 && !st.cubeDraws) complete(gl, 'sky cube');
    gl.viewport(0, 0, CUBE_PX, CUBE_PX);
    gl.useProgram(blit);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, face.tex);
    gl.uniform1i(blitU('uT'), 0);
    gl.uniform1f(blitU('uFlip'), 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const finish = () => {
    for (const t of [back.cube, back.clear]) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.bindTexture(gl.TEXTURE_CUBE_MAP, t);
      gl.generateMipmap(gl.TEXTURE_CUBE_MAP);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, ambFbo);
    gl.viewport(0, 0, AMB_W, 1);
    gl.useProgram(amb);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, back.cube);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, back.clear);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(ambU('uC'), 0);
    gl.uniform1i(ambU('uK'), 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    [live, back] = [back, live];
    job = null;
    st.cubeDraws++;
    st.cubeAt.push(performance.now());
    if (st.cubeAt.length > 64) st.cubeAt.shift();
  };

  /**
   * the cube from the state: when the state has moved a redraw begins, and each call does one step of it (a face),
   * so no frame pays for all six faces twice; the first redraw, and `whole`, do every step at once.
   * True if a step was done
   */
  const cubeFrom = (whole = false): boolean => {
    const ready: boolean = r.ready;
    if (!ready) return false;
    if (!job) {
      if (!state.moved()) return false;
      job = {
        from: structuredClone(state.current),
        clear: clearOf(state.current),
        at: clock,
        drift: { ...state.drift },
        step: 0,
      };
    }
    const j = job;
    flat();
    const all = whole || !st.cubeDraws;
    const t0 = performance.now();
    do {
      const s = j.step++;
      if (s < 6) faceInto(back.cube, j.from, s, j);
      else if (s < 12) faceInto(back.clear, j.clear, s - 6, j);
      else finish();
    } while (all && job);
    if (!all) stepMs.worst = Math.max(stepMs.worst, performance.now() - t0);
    st.cubeMs = performance.now() - t0; // CPU side; `cubeCost` reads the GPU's
    return true;
  };

  return {
    get cube() {
      return live.cube;
    },
    ambient,
    /** whether every program a frame's sky needs has come (draw it only then) */
    get ready(): boolean {
      const own = [blitBuilt, screenBuilt, ambBuilt, stars.built, moon.built].filter((b) => !arrived(gl, b));
      return r.ready && own.length === 0;
    },
    /** a redraw of the cube is part-way: the page keeps drawing until it is whole */
    get busy(): boolean {
      return job !== null;
    },
    /** the sky's value-noise lattice (the water's Milky Way reads it) */
    noise: r.noise,
    /**
     * the stars as drawn in the last frame, in the sky target's pixels, and the camera they were drawn for (yaw, pitch,
     * fov, aspect): the water reads both
     */
    /**
     * something the sky draws with is still arriving (a program compiling, a star catalogue loading):
     * a picture taken now would differ from one a moment later
     */
    get pending(): boolean {
      return r.pending || stars.pending || moon.pending;
    },
    get stars(): WebGLTexture | null {
      return stars.texture;
    },
    /** the stars' horizon matrix (rows east, up, north) as of the state now: the water turns its band with it */
    get horizon(): number[] {
      return state.current.horizon;
    },
    get starCam(): number[] {
      return starCam;
    },
    /**
     * the moon as the sea mirrors it: its direction (x east, y up, z north)
     * and how much of its light there is (the lit fraction of its disc, none below the horizon, less the eclipse)
     */
    get moonLight(): number[] {
      const s = state.current;
      const rad = Math.PI / 180;
      const dir = (e: number, a: number) =>
        [Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)] as const;
      const m = dir(s.moonElevation, s.moonBearing * rad);
      const u = dir(s.sunElevation, s.sunBearing * rad);
      const lit = (1 - (m[0] * u[0] + m[1] * u[1] + m[2] * u[2])) * 0.5;
      const up = Math.min(1, Math.max(0, (s.moonElevation + 0.02) / 0.1));
      moonLight[0] = m[0];
      moonLight[1] = m[1];
      moonLight[2] = m[2];
      moonLight[3] = lit * up * (1 - Math.min(1, Math.max(0, s.moonEclipse)));
      return moonLight;
    },
    /**
     * the clouds' shadow map for this frame's eye (made again if the clouds, sun or eye moved enough),
     * its layers' numbers into `out`, bound for the land, water and blades (sky/shadow.ts)
     */
    shadow(eye: [number, number, number], above: number, out: number[]) {
      shadow.update(state.current, state.drift.wind, state.drift.evolution, eye, above, out);
    },
    /** the map itself: the light the clouds let through, two layers */
    cloudShadow: shadow.texture,
    /** how many times the shadow map has been made, and the CPU ms of the last (for checks) */
    shadowStats: () => ({ made: shadow.made, ms: shadow.ms }),
    /** the shadow map's layer, 256 x 256 bytes (a read for checks only) */
    shadowMap: (k: number) => shadow.read(k),
    /** ms to make the clouds' shadow map once, the GPU finished (0: none wanted now) */
    shadowCost: (eye: [number, number, number], above: number) =>
      shadow.cost(state.current, state.drift.wind, state.drift.evolution, eye, above),
    /** the state, as it is now: the sun's light and the water read it */
    current: state.current,
    /** a new sky or hour (call when either changed): resolved here once, and there at once */
    set(w: {
      sky: SkyConfig;
      hours: number;
      seed?: number;
      date?: string | undefined;
      lat?: number | undefined;
      journey?: number | undefined;
      auroraSteps?: number | undefined;
    }) {
      state.set(w.sky, w.hours, w.seed ?? 0, w.date, w.lat);
      travelled = w.journey ?? 0;
      r.rays = w.sky?.rays ?? 0;
      r.auroraSteps = w.auroraSteps ?? 12;
    },
    /** the journey alone moved (it drifts every frame): only the stars' eye changes, nothing is resolved again */
    setJourney(journey: number) {
      travelled = journey;
    },
    /** the share of the canvas the sky is drawn at (before the night floor) */
    get exposure() {
      return exposure;
    },
    set exposure(e: number) {
      exposure = e;
    },
    set glow(g: [number, number, number]) {
      glow = g;
    },
    get scale() {
      return scale;
    },
    set scale(k: number) {
      scale = k;
    },
    /**
     * `show` false: only the sky's light is made (the cube) and the stars the water reads;
     * nothing is drawn to the canvas. Draws the sky (at the frame's time `t`,
     * seconds) at its scale into its target (the eye's view, degrees;
     * the horizon is lowered to the true one at height `eyeAbove`), then the target behind everything into the default
     * framebuffer, the whole of it
     */
    draw(view: { yaw: number; pitch: number; fov: number }, eyeAbove: number, t = clock, show = true) {
      state.step(Math.min(0.1, Math.max(0, t - clock))); // the clouds drift by the frame's clock
      clock = t;
      const rad = Math.PI / 180;
      const dip = Math.sqrt((2 * Math.max(1, eyeAbove)) / R_EARTH);
      const cam = { yaw: view.yaw * rad, pitch: view.pitch * rad + dip, fov: view.fov * rad };
      const cw = canvas.width;
      const ch = canvas.height;
      flat();
      cubeFrom(PINNED); // the checks' pinned page draws each redraw whole, so a picture never catches the cube part-way
      // the stars are deep-night light: from the sun's sine under -0.08 (the sky's own starF turns on there)
      const night = Math.sin(state.current.sunElevation) < -0.08;
      const k = Math.min(1, scale);
      const w = Math.max(1, Math.round(cw * k));
      const h = Math.max(1, Math.round(ch * k));
      if (target.w !== w || target.h !== h) {
        gl.deleteTexture(target.tex);
        gl.deleteFramebuffer(target.fbo);
        target = target2d(w, h);
      }
      st.k = k;
      st.w = w;
      st.h = h;
      starCam[0] = cam.yaw;
      starCam[1] = cam.pitch;
      starCam[2] = cam.fov;
      starCam[3] = w / h;
      const ce = state.current.celestial;
      if (!show) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.depthMask(true);
        return;
      }
      // only above the horizon: it is a level row of the picture (the view never rolls), and the land and the sea cover
      // everything under it. FAR_EDGE: how far under it (radians) the sea's far edge may lie, where the sky still shows
      const row = 0.5 - Math.tan(view.pitch * rad + dip + FAR_EDGE) / Math.tan(cam.fov / 2) / 2 - 0.01;
      const above = (full: number) => Math.min(full, Math.max(0, Math.floor(full * row)));
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(0, above(h), w, h - above(h));
      part('sky.target', () => render(cam, w, h, target.fbo));
      gl.scissor(0, above(ch), cw, ch - above(ch));
      part('sky.blit', () => {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, cw, ch);
        gl.useProgram(screen);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, target.tex);
        gl.uniform1i(screenU('uT'), 0);
        gl.uniform1f(screenU('uFlip'), 0);
        gl.uniform1f(screenU('uExposure'), exposure);
        gl.uniform3f(screenU('uGlow'), ...glow);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      });
      gl.disable(gl.SCISSOR_TEST);
      // the crisp stars at the canvas's pixels, each as much as the sky's alpha lets through
      if (night) stars.drawCrisp(cam, cw, ch, state.current.horizon, ce.bortle, travelled, target.tex);
      part('sky.moon', () => moon.draw(cam, cw, ch, state.current, target.tex));
      gl.depthMask(true);
    },
    state() {
      const t = st.cubeAt;
      const span = t.length > 1 ? ((t[t.length - 1] as number) - (t[0] as number)) / 1000 : 0;
      return {
        compileMs,
        k: Number(st.k.toFixed(3)),
        size: [st.w, st.h],
        cubeDraws: st.cubeDraws,
        cubeStepMs: Number(stepMs.worst.toFixed(2)),
        cubePerSecond: span > 0 ? Number(((t.length - 1) / span).toFixed(2)) : 0,
      };
    },
    /** ms to redraw the cube (all six faces, mips, light), the GPU finished */
    cubeCost(): number {
      state.touch();
      const a = performance.now();
      if (job) cubeFrom(true); // the one in progress, whole, then a fresh one
      state.touch();
      cubeFrom(true);
      gl.bindFramebuffer(gl.FRAMEBUFFER, ambFbo);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.HALF_FLOAT, new Uint16Array(4));
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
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
