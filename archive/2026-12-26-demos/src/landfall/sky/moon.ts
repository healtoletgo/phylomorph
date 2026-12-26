// Vendored from Terrain's moon.ts (Terrain's sky, ported unchanged so Landfall owns its sky;
// since 2026-12-15 the only copy: Terrain's pages import it).
// The moon's disc, drawn crisp: at the canvas's own pixels, after the sky is laid down and the stars added,
// so it stays sharp however small the sky's target is.
// The sky's pass keeps what is soft (the moon's light on the clouds,
// its halo and bloom) and writes into its target's alpha how much of the disc the sky lets through
// at each pixel (cloud, haze, gloom); this pass multiplies by it, as the crisp stars do (stars.ts),
// so a cloud still hides it smoothly.
//  - the face is a real albedo map (moon.bin: 512 x 256 bytes, greyscale, equirectangular, longitude 0 at the middle,
//  north up), from NASA's Scientific Visualization
//    Studio, the CGI Moon Kit (https://svs.gsfc.nasa.gov/4720/, lroc_color_poles_2k.tif from the Lunar Reconnaissance
//    Orbiter Camera, public domain), made grey and
//    scaled down; fetched once beside the page, like stars.bin. The near side faces us (no libration).
//  - the disc is the near face of a sphere seen from the observer:
//  its north pole is where the ecliptic's lies in the sky (when.ts), so it turns with the latitude and the
//    hour, and in the south it stands on its head against the north;
//    the sun lights it from where the sun is, by Lommel-Seeliger (the regolith's law: no limb darkening at
//    full, a soft terminator), so the phase and the bright limb follow from the two places;
//    the night side holds earthshine; an eclipse tints it.
//  - its size is its angular radius, from the ephemeris's distance (the sky's pass reads the same number for its halo).
import { build, locations, made } from './gl.ts';
import { problem } from './problems.ts';

const W = 512;
const H = 256;

const VS = `#version 300 es
uniform vec4 uCam; // yaw, pitch, fov (radians), aspect: the sky's camera
uniform vec3 uMoon; // its direction, x east, y up, z north
uniform float uR; // its angular radius
uniform vec2 uSize; // the canvas's size
void main() {
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  float cy = cos(uCam.x), sy = sin(uCam.x);
  vec3 d = uMoon;
  vec3 v = vec3(d.x * cy - d.z * sy, d.y, d.x * sy + d.z * cy);
  float cp = cos(uCam.y), sp = sin(uCam.y);
  v = vec3(v.x, v.y * cp - v.z * sp, v.y * sp + v.z * cp);
  if (v.z <= 1e-3) return;
  float t = tan(uCam.z * 0.5);
  vec2 c = vec2(v.x / (v.z * t * uCam.w), v.y / (v.z * t));
  // a square round the disc, with three pixels to spare for its edge. Away from the view's middle the perspective
  // stretches the disc outward: its far edge is at tan(off + uR), off being the moon's angle from the middle
  float off = length(v.xy) / v.z, r = tan(uR);
  float half_ = r * (1.0 + off * off) / (max(1.0 - r * off, 0.1) * t) + 3.0 * 2.0 / uSize.y;
  vec2 corner = vec2(gl_VertexID & 1, (gl_VertexID >> 1) & 1) * 2.0 - 1.0;
  gl_Position = vec4(c + corner * half_ * vec2(1.0 / uCam.w, 1.0), 0.0, 1.0);
}`;

const FS = `#version 300 es
precision highp float;
uniform sampler2D uGate; // the sky's target: alpha is what of the disc gets through
uniform sampler2D uMap;
uniform vec2 uSize;
uniform vec4 uCam;
uniform vec3 uMoon, uPole, uSun;
uniform float uR, uEclipse;
out vec4 o;
const float MOON_LUM = 2.6; // sky/light.glsl
const float PI = 3.14159265;
vec3 L(vec3 c) {
  c = max(c, 0.0);
  return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
}
vec3 encodeSrgb(vec3 c) {
  c = max(c, 0.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
vec3 tonemap(vec3 c) { // sky/light.glsl at headroom 1
  c = max(c, 0.0);
  vec3 hi = max(c - 0.8, 0.0);
  return min(c, 0.8) + 0.2 * (hi / (0.2 + hi));
}
void main() {
  vec2 uv = gl_FragCoord.xy / uSize;
  // this pixel's ray, in the sky's frame (the camera's turn undone)
  float t = tan(uCam.z * 0.5);
  vec2 ndc = uv * 2.0 - 1.0;
  vec3 w = normalize(vec3(ndc.x * t * uCam.w, ndc.y * t, 1.0));
  float cp = cos(uCam.y), sp = sin(uCam.y);
  vec3 v = vec3(w.x, w.y * cp + w.z * sp, -w.y * sp + w.z * cp);
  float cy = cos(uCam.x), sy = sin(uCam.x);
  vec3 rd = vec3(v.x * cy + v.z * sy, v.y, -v.x * sy + v.z * cy);

  // the disc's own frame: up is the moon's north, right the way the sky's right is
  vec3 n = normalize(uPole - uMoon * dot(uPole, uMoon));
  vec3 right = normalize(cross(n, uMoon));
  vec3 up = cross(uMoon, right);
  vec2 muv = vec2(dot(rd, right), dot(rd, up)) / uR; // in disc radii
  float pxR = 2.0 * t / uSize.y / uR; // a pixel, in disc radii
  float r = length(muv);
  float cover = clamp((1.0 - r) / pxR + 0.5, 0.0, 1.0);
  vec4 gate = texture(uGate, uv);
  float keep = gate.a;
  if (cover * keep <= 0.0) discard;

  float rc = min(r, 1.0);
  float mu = sqrt(max(1.0 - rc * rc, 0.0));
  vec2 m = muv * (rc / max(r, 1e-4)); // on the disc even where the edge's pixel is just outside
  vec3 nrm = right * m.x + up * m.y - uMoon * mu;
  float mu0 = dot(nrm, uSun);
  float phase = (1.0 - dot(uSun, uMoon)) * 0.5; // the lit fraction of the disc
  float nightF = 1.0 - smoothstep(-0.17, 0.14, uSun.y);

  // the surface under this pixel: its selenographic longitude and latitude (the near side faces us), the map read there
  vec2 mp = vec2(0.5 + atan(m.x, mu) / (2.0 * PI), 0.5 - asin(clamp(m.y, -1.0, 1.0)) / PI);
  // the highlands about 1, the seas a third (the map is stretched for looking at)
  float albedo = pow(texture(uMap, mp).r / 0.62, 1.6);

  // Lommel-Seeliger: flat across a full moon, nothing at the terminator, softly; and the surge about opposition
  float ls = max(mu0, 0.0) * 2.0 / max(mu0 + mu, 1e-3);
  ls *= 1.0 + 0.5 * smoothstep(0.7, 1.0, phase);

  // the Earth's shadow: a circle near three times the moon's width, its centre the point opposite the sun,
  // biting in from the limb the moon moves toward
  float umbra = 0.0, deep = 0.0, penDim = 0.0;
  if (uEclipse > 0.0) {
    vec2 toShadow = normalize(-vec2(dot(uSun, right), dot(uSun, up)) + vec2(1e-7, 0.0));
    const float UMBRA_R = 2.7;
    float k = pow(max(1.0 - uEclipse, 1e-6), 0.6667) - pow(max(uEclipse, 1e-6), 0.6667);
    float edge = -0.0633 + 0.9666 * k + 0.0601 * k * k - 0.35 * smoothstep(0.96, 1.0, uEclipse);
    float dist = length(m - toShadow * (UMBRA_R + edge));
    umbra = smoothstep(UMBRA_R + 0.2, UMBRA_R - 0.2, dist);
    deep = clamp((UMBRA_R - dist) / 1.8, 0.0, 1.0);
    penDim = smoothstep(UMBRA_R + 1.8, UMBRA_R, dist) * smoothstep(0.0, 0.05, uEclipse);
  }

  // the sky's own light, as the sky pass left it (linear, without the stars, which come in their own pass):
  // the air between us and the moon glows in front of
  // its dark face as it does in front of far mountains, so the dark face shows the sky's colour, never black;
  // it hides only the stars behind it. By night the
  // rock adds its earthshine on top
  vec3 back = L(gate.rgb);
  vec3 shine = L(vec3(0.62, 0.68, 0.78)) * albedo * 0.012 * (1.4 - phase) * MOON_LUM;
  vec3 sky = back + shine * (1.0 - umbra) * nightF;
  float face = 0.34 * mix(0.55, 1.0, nightF);
  vec3 copper = mix(vec3(0.70, 0.17, 0.04) * 1.3, vec3(0.50, 0.07, 0.02) * 0.6, deep)
              * 0.16 * mix(0.3, 1.0, smoothstep(0.9, 1.0, uEclipse));
  vec3 faceCol = L(vec3(1.0, 0.97, 0.90)) * ls * (1.0 - 0.4 * penDim);
  sky += mix(faceCol, copper, umbra) * albedo * MOON_LUM * face;
  o = vec4(encodeSrgb(tonemap(sky)), cover * keep);
}`;

/** the albedo map, fetched once (moon.bin, 512 x 256 bytes) */
async function load(file: string): Promise<Uint8Array> {
  const res = await fetch(file, { signal: AbortSignal.timeout(15000) }); // beside the page, as stars.bin
  if (!res.ok) throw new Error(`${file}: ${res.status}`);
  const data = new Uint8Array(await res.arrayBuffer());
  if (data.length !== W * H) throw new Error(`${file}: ${data.length} bytes, expected ${W * H}`);
  return data;
}

export function createMoon(gl: WebGL2RenderingContext, ready: () => void) {
  const built = build(gl, VS, FS, 'moon');
  const prog = built.prog;
  const u = locations(gl, prog);
  let map: WebGLTexture | null = null;
  let loading = true;
  load('moon.bin').then(
    (data) => {
      loading = false;
      map = made(gl.createTexture(), 'texture');
      gl.bindTexture(gl.TEXTURE_2D, map);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, W, H, 0, gl.RED, gl.UNSIGNED_BYTE, data);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      ready();
    },
    (e) => {
      loading = false;
      problem(`the moon's map moon.bin did not load, so no moon is drawn: ${e}`);
    },
  );
  const dir = (elevation: number, azimuth: number): [number, number, number] => {
    const ce = Math.cos(elevation);
    return [ce * Math.sin(azimuth), Math.sin(elevation), ce * Math.cos(azimuth)];
  };
  return {
    /** the map is still on its way */
    built,
    get pending(): boolean {
      return loading;
    },
    /**
     * adds the moon to the framebuffer bound now (the canvas, cw x ch pixels, the sky and stars just laid in it):
     * `gate` is the sky's target, its alpha what of
     * the disc gets through. The state's moon and sun (elevations radians, bearings degrees),
     * the camera as the sky was drawn with.
     */
    draw(
      cam: { yaw: number; pitch: number; fov: number },
      cw: number,
      ch: number,
      s: {
        moonElevation: number;
        moonBearing: number;
        moonRadius: number;
        moonPole: [number, number, number];
        moonEclipse: number;
        sunElevation: number;
        sunBearing: number;
      },
      gate: WebGLTexture,
    ) {
      if (!map || s.moonElevation < -0.05) return;
      const rad = Math.PI / 180;
      gl.useProgram(prog);
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, gate);
      gl.uniform1i(u('uGate'), 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, map);
      gl.uniform1i(u('uMap'), 1);
      gl.activeTexture(gl.TEXTURE0);
      const m = dir(s.moonElevation, s.moonBearing * rad);
      const sun = dir(s.sunElevation, s.sunBearing * rad);
      gl.uniform4f(u('uCam'), cam.yaw, cam.pitch, cam.fov, cw / ch);
      gl.uniform2f(u('uSize'), cw, ch);
      gl.uniform3f(u('uMoon'), m[0], m[1], m[2]);
      gl.uniform3f(u('uSun'), sun[0], sun[1], sun[2]);
      gl.uniform3f(u('uPole'), s.moonPole[0], s.moonPole[1], s.moonPole[2]);
      gl.uniform1f(u('uR'), s.moonRadius);
      gl.uniform1f(u('uEclipse'), Math.min(1, Math.max(0, s.moonEclipse)));
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.disable(gl.BLEND);
    },
  };
}
