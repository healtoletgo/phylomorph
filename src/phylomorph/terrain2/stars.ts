// The real stars: the HYG catalogue (stars.bin, made by scripts/stars.ts) drawn as points, in two ways from one vertex program.
//  - crisp: straight into the canvas at its own resolution after the sky is laid down, additive, each star a gaussian of sigma 0.5 pixel (the smallest that does not
//    shimmer as the view pans: its total light stays steady while its peak moves between pixels); brightness is the intensity, not the size; only the very
//    brightest (magnitude under 0) have a slight glow. The sky pass decides how much starlight gets through at each pixel (night, cloud, haze, the skyline: its target's alpha,
//    sky/stars.glsl `starKeep`); each fragment multiplies by that, sampled smoothly, so a star stays crisp while a cloud still hides it. The fine grain of the Milky Way
//    (sky/stars.glsl `starGrain`) is drawn the same way in a full-screen pass at the canvas's pixels.
//  - blurred: into a texture the size of the sky's target, linear light, for the sea's reflection (water.frag.glsl reads it at the reflected ray's place on screen,
//    through its own gates): a ripple blurs it anyway.
// The eye is `journey` light years from the Sun toward JOURNEY_TOWARD: each star is seen from there (its place and its brightness by distance), and the Sun is a star once the eye has left it.
// The matrix to the horizon (precession, sidereal time and latitude in one) comes from the sky's state (when.ts).
import { locations, program } from './gl.ts';
import { complete, problem } from './problems.ts';
import camera from './sky/camera.glsl';
import { basics, noise, stars as starsGlsl } from './sky/shader.ts';

// limiting magnitude by Bortle class 1..9
const LIMIT = [7.6, 7.1, 6.6, 6.1, 5.6, 5.1, 4.6, 4.1, 4.0];

/** the limiting magnitude of a sky of Bortle class `b` (1 to 9, between the classes as well) */
export const limitOf = (b: number) => {
  const x = Math.min(8, Math.max(0, b - 1));
  const i = Math.min(7, Math.floor(x));
  return (LIMIT[i] as number) + ((LIMIT[i + 1] as number) - (LIMIT[i] as number)) * (x - i);
};

/**
 * The way the journey goes: toward Capella (RA 5h 16.7m, Dec +46.0, J2000), 43 light years out, a pair of yellow giants as bright as any star in the
 * northern sky; the path is rich in near stars and no other direction tried (each catalogue star within 300 ly) passes many more bright ones.
 * A unit vector in the catalogue's frame (x to the vernal equinox, z to the north pole).
 */
export const JOURNEY_TOWARD: [number, number, number] = (() => {
  const ra = (5.2781 * Math.PI) / 12;
  const dec = (45.998 * Math.PI) / 180;
  return [Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)];
})();

const SUN_ABSOLUTE = 4.83; // the Sun's absolute magnitude (at 10 parsecs: 32.6156 light years)
const SUN_BV = 0.656;

const VS = `#version 300 es
layout(location = 0) in vec3 a_p; // light years, equatorial (the Sun: the origin)
layout(location = 1) in vec2 a_mc; // apparent magnitude from the Sun, B-V
uniform vec3 uE, uU, uN; // rows of the equatorial -> horizon matrix: east, up, north
uniform vec3 uEye; // the eye's place, light years, equatorial
uniform vec4 uCam; // yaw, pitch, fov (radians), aspect: the target's camera (sky/camera.glsl projectDir)
uniform float uLimit; // the limiting magnitude
uniform float uCrisp; // 1: the canvas's pixels, with the skyline's reddening; 0: the sky target's, for the sea
uniform float uDeep; // how dark the site is, 0..1
out vec3 vCol;
out vec3 vHalo;
out vec3 vS; // sigma and the point's size in pixels, the glow's sigma
vec3 blackbody(float t) { // Tanner Helland's fit, kelvin -> sRGB 0..1
  t = clamp(t, 1000.0, 40000.0) / 100.0;
  float r = t <= 66.0 ? 255.0 : 329.7 * pow(t - 60.0, -0.1332);
  float g = t <= 66.0 ? 99.47 * log(t) - 161.1 : 288.1 * pow(t - 60.0, -0.0755);
  float b = t >= 66.0 ? 255.0 : (t <= 19.0 ? 0.0 : 138.5 * log(t - 10.0) - 305.04);
  return clamp(vec3(r, g, b) / 255.0, 0.0, 1.0);
}
void main() {
  vCol = vec3(0.0); vHalo = vec3(0.0); vS = vec3(1.0, 1.0, 1.0);
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0;
  vec3 rel = a_p - uEye; // seen from the eye
  float dist = length(rel);
  float home = length(a_p);
  float mag;
  if (home < 1e-3) { // the Sun, once the eye has left it
    if (dist < 1e-3) return;
    mag = ${SUN_ABSOLUTE.toFixed(2)} + 5.0 * log(dist / 32.6156) * 0.4342945;
  } else {
    mag = a_mc.x + 5.0 * log(dist / home) * 0.4342945; // brighter as it nears, by distance
  }
  vec3 e = rel / dist;
  vec3 d = vec3(dot(uE, e), dot(uU, e), dot(uN, e)); // x east, y up, z north
  float cy = cos(uCam.x), sy = sin(uCam.x);
  vec3 v = vec3(d.x * cy - d.z * sy, d.y, d.x * sy + d.z * cy);
  float cp = cos(uCam.y), sp = sin(uCam.y);
  v = vec3(v.x, v.y * cp - v.z * sp, v.y * sp + v.z * cp);
  float t = tan(uCam.z * 0.5);
  if (v.z <= 1e-3 || d.y < -0.05) return;
  gl_Position = vec4(v.x / (v.z * t * uCam.w), v.y / (v.z * t), 0.0, 1.0);
  float f = pow(10.0, -0.4 * (mag - uLimit)); // flux against the limit's: 1 at the limit
  float bv = home < 1e-3 ? ${SUN_BV.toFixed(3)} : a_mc.y;
  float T = 4600.0 * (1.0 / (0.92 * bv + 1.7) + 1.0 / (0.92 * bv + 0.62)); // Ballesteros
  vec3 c = pow(blackbody(T), vec3(2.2)); // linear
  c = mix(vec3(1.0), c / max(c.r, max(c.g, c.b)), 0.75); // the eye sees colour weakly
  if (uCrisp > 0.5) {
    float h = clamp(asin(clamp(d.y, -1.0, 1.0)) / 1.5707963, 0.0, 1.0);
    c *= mix(vec3(1.0), vec3(0.95, 0.72, 0.52), uDeep * smoothstep(0.30, 0.02, h)); // reddened near the skyline, as the sky's own
    float peak = min(0.075 * pow(f, 0.72), 1.2); // the intensity carries the brightness
    float glow = smoothstep(0.5, -2.0, mag); // only the very brightest (under magnitude 0) bloom, slightly
    vCol = c * peak;
    vHalo = c * 0.04 * glow;
    vS = vec3(0.5, glow > 0.0 ? 14.0 : 4.0, 2.0);
  } else {
    float sigma = 0.65 + 0.26 * log2(1.0 + f * 0.1); // pixels of the sky's target
    vCol = c * min(0.012 * pow(f, 0.72), 1.2);
    vS = vec3(sigma, min(ceil(sigma * 6.0) + 1.0, 48.0), 1.0);
  }
  gl_PointSize = vS.y;
}`;
const FS = `#version 300 es
precision highp float;
in vec3 vCol; in vec3 vHalo; in vec3 vS; out vec4 o;
uniform float uCrisp;
uniform sampler2D uGate; // the sky's target: alpha is what of a star's light gets through
uniform vec2 uSize; // the canvas's size
vec3 encodeSrgb(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
void main() {
  vec2 p = (gl_PointCoord - 0.5) * vS.y;
  float r2 = dot(p, p);
  vec3 c = vCol * exp(-r2 / (2.0 * vS.x * vS.x));
  if (uCrisp > 0.5) {
    c += vHalo * exp(-r2 / (2.0 * vS.z * vS.z));
    float keep = texture(uGate, gl_FragCoord.xy / uSize).a;
    c = encodeSrgb(c * keep * 2.5); // 2.5: the sky's STAR_LUM
  }
  o = vec4(c, 1.0);
}`;

// the fine grain, full screen at the canvas's pixels: the sky's own star grain functions on the same rays, gated by the sky target's alpha
const TRI = `#version 300 es
out vec2 vUv;
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); vUv = p; gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;
const GRAIN = `#version 300 es
precision highp float; precision highp sampler2D;
in vec2 vUv; out vec4 o;
uniform sampler2D uGate;
uniform vec4 uCam; // yaw, pitch, fov (radians), aspect
uniform vec2 uSize; // the canvas's size
uniform vec2 uSky; // bortle, milky way
${basics}
${noise}
${camera}
${starsGlsl}
vec3 encodeSrgb(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
void main() {
  o = vec4(0.0, 0.0, 0.0, 1.0);
  float keep = texture(uGate, vUv).a;
  float deep = clamp((6.0 - uSky.x) / 5.0, 0.0, 1.0);
  if (keep <= 0.0 || deep <= 0.0 || uSky.y < 0.001) return;
  vec3 rd = viewRay(vUv * 2.0 - 1.0, uCam.x, uCam.y, uCam.z, uCam.w);
  float bulge, rift, glow, base;
  milkyWayBand(rd, uSky.y, bulge, rift, glow, base, true);
  if (base < 0.02) return;
  o = vec4(encodeSrgb(starGrain(rd, deep, base, rift, uCam.z / uSize.y) * keep), 1.0);
}`;

/** the catalogue's file (830 KB, too big for the bundle), fetched once */
async function load(): Promise<Float32Array> {
  const res = await fetch('stars.bin'); // beside the page, as built.txt
  if (!res.ok) throw new Error(`stars.bin: ${res.status}`);
  return new Float32Array(await res.arrayBuffer());
}

export function createStars(gl: WebGL2RenderingContext, noiseTex: WebGLTexture, ready: () => void) {
  const prog = program(gl, VS, FS, 'stars');
  const u = locations(gl, prog);
  const grain = program(gl, TRI, GRAIN, 'star grain');
  const ug = locations(gl, grain);
  const vao = gl.createVertexArray() as WebGLVertexArrayObject;
  const buf = gl.createBuffer() as WebGLBuffer;
  let count = 0;
  const fbo = gl.createFramebuffer() as WebGLFramebuffer;
  let tex: WebGLTexture | null = null;
  let size = [0, 0];

  load().then(
    (data) => {
      const all = new Float32Array(data.length + 5); // the Sun last: the origin (it shows only once the eye has left it)
      all.set(data);
      all.set([0, 0, 0, 0, 0], data.length);
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, all, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 12);
      gl.bindVertexArray(null);
      gl.bindBuffer(gl.ARRAY_BUFFER, null);
      count = all.length / 5;
      ready();
    },
    (e) => problem(`the star catalogue did not load: ${e}`),
  );

  /** the uniforms both draws share */
  const common = (
    cam: { yaw: number; pitch: number; fov: number },
    aspect: number,
    horizon: number[],
    bortle: number,
    journey: number,
    crisp: boolean,
  ) => {
    const m = horizon;
    gl.useProgram(prog);
    gl.uniform3f(u('uE'), m[0] as number, m[1] as number, m[2] as number);
    gl.uniform3f(u('uU'), m[3] as number, m[4] as number, m[5] as number);
    gl.uniform3f(u('uN'), m[6] as number, m[7] as number, m[8] as number);
    gl.uniform3f(u('uEye'), JOURNEY_TOWARD[0] * journey, JOURNEY_TOWARD[1] * journey, JOURNEY_TOWARD[2] * journey);
    gl.uniform4f(u('uCam'), cam.yaw, cam.pitch, cam.fov, aspect);
    gl.uniform1f(u('uLimit'), limitOf(bortle));
    gl.uniform1f(u('uCrisp'), crisp ? 1 : 0);
    gl.uniform1f(u('uDeep'), Math.min(1, Math.max(0, (6 - bortle) / 5)));
  };

  return {
    /** the blurred star texture (as of the last draw), for the sea */
    get texture(): WebGLTexture | null {
      return tex;
    },
    get count() {
      return count;
    },
    /** draws the stars into the texture of w x h pixels for this camera, the horizon matrix, sky (the Bortle class) and journey (light years) */
    draw(
      cam: { yaw: number; pitch: number; fov: number },
      w: number,
      h: number,
      horizon: number[],
      bortle: number,
      journey: number,
    ) {
      if (!tex || size[0] !== w || size[1] !== h) {
        if (tex) gl.deleteTexture(tex);
        tex = gl.createTexture() as WebGLTexture;
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, w, h);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
        complete(gl, 'star target');
        size = [w, h];
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.viewport(0, 0, w, h);
      gl.disable(gl.SCISSOR_TEST);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.CULL_FACE);
      gl.colorMask(true, true, true, true);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      if (!count) return;
      common(cam, w / h, horizon, bortle, journey, false);
      // this pass reads no gate, but the sampler still names a unit: point it at an empty one, or it can name this very target (a feedback loop)
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.uniform1i(u('uGate'), 0);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.bindVertexArray(vao);
      gl.drawArrays(gl.POINTS, 0, count);
      gl.bindVertexArray(null);
      gl.disable(gl.BLEND);
    },
    /**
     * adds the crisp stars and the fine grain to the framebuffer bound now (the canvas, cw x ch pixels, the sky just laid in it), each light multiplied by the
     * alpha of `gate` (the sky's target) at its pixel: the camera, horizon matrix, sky (Bortle class, Milky Way) and journey as the sky was drawn with
     */
    drawCrisp(
      cam: { yaw: number; pitch: number; fov: number },
      cw: number,
      ch: number,
      horizon: number[],
      bortle: number,
      milkyWay: number,
      journey: number,
      gate: WebGLTexture,
    ) {
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, gate);
      if (bortle < 6 && milkyWay > 0.001) {
        gl.useProgram(grain);
        gl.uniform1i(ug('uGate'), 0);
        gl.uniform1i(ug('u_noise'), 1);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, noiseTex);
        gl.activeTexture(gl.TEXTURE0);
        gl.uniform4f(ug('uCam'), cam.yaw, cam.pitch, cam.fov, cw / ch);
        gl.uniform2f(ug('uSize'), cw, ch);
        gl.uniform2f(ug('uSky'), bortle, milkyWay);
        gl.uniformMatrix3fv(ug('u_toEq'), false, horizon); // the rows east, up, north are the columns of horizon -> equatorial
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      if (count) {
        common(cam, cw / ch, horizon, bortle, journey, true);
        gl.uniform1i(u('uGate'), 0);
        gl.uniform2f(u('uSize'), cw, ch);
        gl.bindVertexArray(vao);
        gl.drawArrays(gl.POINTS, 0, count);
        gl.bindVertexArray(null);
      }
      gl.disable(gl.BLEND);
    },
  };
}
