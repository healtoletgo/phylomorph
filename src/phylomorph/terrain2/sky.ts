// The sky: the library's renderer (sky/atmosphere.js, ours to change) drawing into our own WebGL2 context, as the first pass of a frame.
// State: the sky leaves its program, buffers and flags set; `draw` sets ours it needs before (no VAO, depth/blend/cull/scissor off) and
// restores the few things it changes that other passes read without setting (UNPACK_ALIGNMENT at construction); every later pass of ours sets its own state in full.
import * as A from './sky/atmosphere.js';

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

export function createSky(gl: WebGL2RenderingContext, canvas: HTMLCanvasElement, onReady: () => void) {
  const rays = 0;
  const r = new A.AtmosphereRenderer(canvas, { gl, colorSpace: 'srgb', cloudScale: 1, rays, onReady });
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); // the library sets 1 for its noise textures
  let anim = new A.StateAnimator(conditions(undefined, 12));
  let key = '';
  return {
    get ready(): boolean {
      return r.ready;
    },
    /** the sky for a config and an hour: a new state is the animator's from the start (no easing yet) */
    set(sky: SkyConfig, hours: number) {
      const k = JSON.stringify([sky, hours]);
      if (k === key) return;
      key = k;
      anim = new A.StateAnimator(conditions(sky, hours));
      r.rays = (sky?.rays ?? 0) as number;
    },
    /** draws into the default framebuffer, the whole of it, from the eye's view (degrees); the horizon is lowered to the true one at height `eyeAbove` */
    draw(view: { yaw: number; pitch: number; fov: number }, eyeAbove: number) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.bindVertexArray(null);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.disable(gl.CULL_FACE);
      gl.disable(gl.SCISSOR_TEST);
      gl.depthMask(false);
      gl.colorMask(true, true, true, true);
      const rad = Math.PI / 180;
      const dip = Math.sqrt((2 * Math.max(1, eyeAbove)) / R_EARTH);
      const cam = { yaw: view.yaw * rad, pitch: view.pitch * rad + dip, fov: view.fov * rad };
      r.render((performance.now() / 1000) % 4096, anim.current, cam, anim.wind, anim.evolution);
      gl.depthMask(true);
    },
  };
}
