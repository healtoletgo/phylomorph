// The real stars: the HYG catalogue (stars.bin, made by scripts/stars.ts) drawn each frame as points into a texture the size of the sky's target,
// additive, before the sky pass. The sky's shader reads that texture at its own pixel (sky/pass/stars.glsl) and the water at the reflected ray's
// place on screen (water.frag.glsl), through the gates they already had. A star is a small gaussian disc never narrower than a pixel, so it does not shimmer as the view pans.
// The matrix to the horizon (precession, sidereal time and latitude in one) comes from the sky's state (when.ts).
import { locations, program } from './gl.ts';
import { complete, problem } from './problems.ts';

// limiting magnitude by Bortle class 1..9
const LIMIT = [7.6, 7.1, 6.6, 6.1, 5.6, 5.1, 4.6, 4.1, 4.0];

/** the limiting magnitude of a sky of Bortle class `b` (1 to 9, between the classes as well) */
export const limitOf = (b: number) => {
  const x = Math.min(8, Math.max(0, b - 1));
  const i = Math.min(7, Math.floor(x));
  return (LIMIT[i] as number) + ((LIMIT[i + 1] as number) - (LIMIT[i] as number)) * (x - i);
};

const VS = `#version 300 es
layout(location = 0) in vec3 a_p; // light years, equatorial
layout(location = 1) in vec2 a_mc; // apparent magnitude, B-V
uniform vec3 uE, uU, uN; // rows of the equatorial -> horizon matrix: east, up, north
uniform vec4 uCam; // yaw, pitch, fov (radians), aspect: the sky target's camera (sky/camera.glsl projectDir)
uniform vec2 uSize; // the target's size in pixels
uniform float uLimit; // the limiting magnitude
out vec3 vCol;
out vec2 vS; // sigma in pixels, point size
vec3 blackbody(float t) { // Tanner Helland's fit, kelvin -> sRGB 0..1
  t = clamp(t, 1000.0, 40000.0) / 100.0;
  float r = t <= 66.0 ? 255.0 : 329.7 * pow(t - 60.0, -0.1332);
  float g = t <= 66.0 ? 99.47 * log(t) - 161.1 : 288.1 * pow(t - 60.0, -0.0755);
  float b = t >= 66.0 ? 255.0 : (t <= 19.0 ? 0.0 : 138.5 * log(t - 10.0) - 305.04);
  return clamp(vec3(r, g, b) / 255.0, 0.0, 1.0);
}
void main() {
  vec3 e = normalize(a_p);
  vec3 d = vec3(dot(uE, e), dot(uU, e), dot(uN, e)); // x east, y up, z north
  float cy = cos(uCam.x), sy = sin(uCam.x);
  vec3 v = vec3(d.x * cy - d.z * sy, d.y, d.x * sy + d.z * cy);
  float cp = cos(uCam.y), sp = sin(uCam.y);
  v = vec3(v.x, v.y * cp - v.z * sp, v.y * sp + v.z * cp);
  float t = tan(uCam.z * 0.5);
  if (v.z <= 1e-3 || d.y < -0.05) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vCol = vec3(0.0); vS = vec2(1.0); return; }
  gl_Position = vec4(v.x / (v.z * t * uCam.w), v.y / (v.z * t), 0.0, 1.0);
  float f = pow(10.0, -0.4 * (a_mc.x - uLimit)); // flux against the limit's: 1 at the limit
  float T = 4600.0 * (1.0 / (0.92 * a_mc.y + 1.7) + 1.0 / (0.92 * a_mc.y + 0.62)); // Ballesteros
  vec3 c = pow(blackbody(T), vec3(2.2)); // linear
  c = mix(vec3(1.0), c / max(c.r, max(c.g, c.b)), 0.75); // the eye sees colour weakly
  float sigma = 0.65 + 0.26 * log2(1.0 + f * 0.1); // pixels: never under a pixel's reach
  float peak = min(0.012 * pow(f, 0.72), 1.2);
  vCol = c * peak;
  vS = vec2(sigma, min(ceil(sigma * 6.0) + 1.0, 48.0));
  gl_PointSize = vS.y;
}`;
const FS = `#version 300 es
precision highp float;
in vec3 vCol; in vec2 vS; out vec4 o;
void main() {
  vec2 p = (gl_PointCoord - 0.5) * vS.y;
  o = vec4(vCol * exp(-dot(p, p) / (2.0 * vS.x * vS.x)), 1.0);
}`;

/** the catalogue's file (830 KB, too big for the bundle), fetched once */
async function load(): Promise<Float32Array> {
  const res = await fetch('stars.bin'); // beside the page, as built.txt
  if (!res.ok) throw new Error(`stars.bin: ${res.status}`);
  return new Float32Array(await res.arrayBuffer());
}

export function createStars(gl: WebGL2RenderingContext, ready: () => void) {
  const prog = program(gl, VS, FS, 'stars');
  const u = locations(gl, prog);
  const vao = gl.createVertexArray() as WebGLVertexArrayObject;
  const buf = gl.createBuffer() as WebGLBuffer;
  let count = 0;
  const fbo = gl.createFramebuffer() as WebGLFramebuffer;
  let tex: WebGLTexture | null = null;
  let size = [0, 0];

  load().then(
    (data) => {
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 12);
      gl.bindVertexArray(null);
      gl.bindBuffer(gl.ARRAY_BUFFER, null);
      count = data.length / 5;
      ready();
    },
    (e) => problem(`the star catalogue did not load: ${e}`),
  );

  return {
    /** the star texture (as of the last draw) */
    get texture(): WebGLTexture | null {
      return tex;
    },
    get count() {
      return count;
    },
    /** draws the stars into the texture of w x h pixels for this camera, the horizon matrix and sky (the Bortle class) */
    draw(cam: { yaw: number; pitch: number; fov: number }, w: number, h: number, horizon: number[], bortle: number) {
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
      const m = horizon;
      gl.useProgram(prog);
      gl.uniform3f(u('uE'), m[0] as number, m[1] as number, m[2] as number);
      gl.uniform3f(u('uU'), m[3] as number, m[4] as number, m[5] as number);
      gl.uniform3f(u('uN'), m[6] as number, m[7] as number, m[8] as number);
      gl.uniform4f(u('uCam'), cam.yaw, cam.pitch, cam.fov, w / h);
      gl.uniform2f(u('uSize'), w, h);
      gl.uniform1f(u('uLimit'), limitOf(bortle));
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.bindVertexArray(vao);
      gl.drawArrays(gl.POINTS, 0, count);
      gl.bindVertexArray(null);
      gl.disable(gl.BLEND);
    },
  };
}
