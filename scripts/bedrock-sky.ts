// Bedrock's sky from Landfall's sky GLSL (src/landfall/sky/sky/*.glsl, frozen), by naga: the gradient, magic hour,
// anti-twilight and weather's wash (gradient.glsl) and the stars, grain and Milky Way (stars.glsl), as functions
// of a direction and the sky's numbers. Writes crates/bedrock/src/generated/sky.wgsl (no entry point; the page's shader
// and the air's compute stage both include it). Run by scripts/bedrock.ts.
// Not here yet: clouds, aurora, meteors, the catalogue's named stars (`real`), the moon's disc face.
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { shaderTranslator, writeIfChanged } from './bedrock-shaders.ts';

const root = join(import.meta.dirname, '..');
const gen = join(root, 'crates/bedrock/src/generated');
mkdirSync(gen, { recursive: true });
const sky = (name: string): string => readFileSync(join(root, 'src/landfall/sky/sky', name), 'utf8');

// the value noise Landfall bakes into a texture (noise.ts), as the same arithmetic over hashed lattice corners
const noise = sky('noise.glsl').replace(/uniform sampler2D u_noise;[\s\S]*?\nfloat fbm\(/, 'float fbm(');
if (noise.includes('u_noise')) throw new Error('bedrock-sky: noise.glsl changed; teach this script');
const VNOISE = `
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec2 a = vec2(hash12(i), hash12(i + vec2(1.0, 0.0)));
  vec2 b = vec2(hash12(i + vec2(0.0, 1.0)), hash12(i + 1.0));
  return mix(mix(a.x, a.y, f.x), mix(b.x, b.y, f.x), f.y);
}
`;
// The Milky Way's dust and star-cloud noise (milkyWayBand's structure, lanes, mottling and the Great Rift)
// is the costly part and depends only on the direction in the sky's own frame, so it is baked once into a
// texture (galactic longitude by latitude, the band along the middle: no seam, and no pinch where the band
// is). The frame samples it and keeps the cheap smooth profile, the bulge, the amount and the gates. mwBake
// is milkyWayBand's noise terms as they stand, with the amount at 1; the rift's own fade with the amount
// (saturating at one half) stays per pixel.
const MW_BAKE = `
// the texture reaches this far (radians) either side of the plane; the band beyond is under 0.3% of its peak
const float MW_LAT = 1.25;
const vec3 MW_POLE = vec3(-0.867670, -0.198070, 0.455980);
const vec3 MW_E1 = vec3(-0.054878, -0.873439, -0.483831);
const vec3 MW_E2 = vec3(0.494103, -0.444829, 0.746987);
vec2 u_mwBaked = vec2(1.0, 0.0);
// where a direction is in the baked texture
vec2 mwUv(vec3 rd, vec3 e0, vec3 e1, vec3 e2) {
  vec3 eq = mat3(e0, e1, e2) * rd;
  float lat = asin(clamp(dot(eq, MW_POLE), -1.0, 1.0));
  float lon = atan(dot(eq, MW_E2), dot(eq, MW_E1));
  return vec2(lon / (2.0 * PI) + 0.5, clamp(lat / MW_LAT, -1.0, 1.0) * 0.5 + 0.5);
}
// x: the structure and dust as a multiplier on the smooth band; y: the Great Rift's depth at full amount
vec2 mwBake(float lon, float lat) {
  vec2 q = vec2(lon * 2.6, lat * 7.0);
  float structure = fbm4(q) * 0.62 + fbm(q * 3.4) * 0.38;
  float s = 0.30 + 1.25 * structure;
  float rift = 0.0;
  if (abs(lat) < 0.45) {
    float dl = 2.0 * sin(0.5 * lon);
    float bulge = exp(-dl * dl * 2.2);
    float riftPath = (fbm2(vec2(lon * 1.1, 2.7)) - 0.5) * 0.24 + (fbm2(vec2(lon * 6.3, 4.4)) - 0.5) * 0.055;
    float riftHalf = 0.035 + 0.060 * fbm2(vec2(lon * 1.7, 8.9));
    float rp = (lat - riftPath) / riftHalf;
    rift = exp(-rp * rp) * smoothstep(0.04, 0.50, bulge) * (0.45 + 0.55 * fbm2(vec2(lon * 2.3, 15.1)));
    float laneLat = lat + (fbm2(vec2(lon * 3.1, 7.7)) - 0.5) * 0.16;
    float dust = fbm(vec2(lon * 1.9, laneLat * 5.5) + 11.0);
    s *= 1.0 - 0.42 * smoothstep(0.40, 0.66, dust) * smoothstep(0.20, 0.02, abs(laneLat));
    float mott = smoothstep(0.46, 0.80, fbm(vec2(lon * 4.6 + lat * 2.2, lat * 14.0) + 31.0));
    s *= 1.0 - 0.50 * mott * smoothstep(0.28, 0.05, abs(lat));
  }
  return vec2(s, rift);
}
// milkyWayBand with its noise read from the baked texture (u_mwBaked, sampled at mwUv by the stage), same outputs
float milkyWayBaked(vec3 rd, float amt, out float bulgeOut, out float riftOut, out float glowOut, out float baseOut) {
  bulgeOut = 0.0;
  riftOut = 0.0;
  glowOut = 0.0;
  baseOut = 0.0;
  if (amt < 0.001) return 0.0;
  vec3 eq = u_toEq * rd;
  float lat = asin(clamp(dot(eq, MW_POLE), -1.0, 1.0));
  float lon = atan(dot(eq, MW_E2), dot(eq, MW_E1));
  float dl = 2.0 * sin(0.5 * lon);
  float bulge = exp(-dl * dl * 2.2);
  bulgeOut = bulge;
  float w = mix(1.45, 0.70, bulge);
  float band = exp(-lat * lat * 30.0 * w) * 0.62 + exp(-lat * lat * 6.0 * w) * 0.38;
  band *= 0.40 + 1.05 * bulge;
  baseOut = band * amt;
  riftOut = u_mwBaked.y * min(amt * 2.0, 1.0);
  band *= u_mwBaked.x * (1.0 - 0.85 * riftOut);
  glowOut = bulge * bulge * exp(-lat * lat * 7.0) * (1.0 - 0.75 * riftOut) * amt;
  return max(band, 0.0) * amt;
}
`;
const BAKED_CALL = 'milkyWayBand(rd, milkyWay, mwBulge, mwRift, mwGlow, mwBase, false)';
let stars = sky('stars.glsl').replace('uniform mat3 u_toEq;', 'mat3 u_toEq;');
if (!stars.includes(BAKED_CALL))
  throw new Error('bedrock-sky: starLight no longer calls milkyWayBand as expected; teach this script');
stars = stars.replace(BAKED_CALL, 'milkyWayBaked(rd, milkyWay, mwBulge, mwRift, mwGlow, mwBase)');
const MARK = '// real: the catalogue';
if (!stars.includes(MARK)) throw new Error('bedrock-sky: stars.glsl changed; teach this script where starLight starts');
stars = stars.replace(MARK, `${MW_BAKE}\n${MARK}`);
const basics = sky('basics.glsl');
const light = sky('light.glsl').replace(/u_headroom/g, '1.0');

const glsl = `#version 450
layout(local_size_x = 1) in;
${basics}
${light}
${VNOISE}
${noise}
vec2 u_sunset = vec2(1.0, 1.0);
float u_cover = 0.0;
${stars}
${sky('gradient.glsl')}

// the sky's colour in a direction, display-encoded: pass/gradient.glsl's, the weather's wash, and the plate below the
// horizon (pass/output.glsl's "Below the horizon")
vec3 airDisp(vec3 rd, vec3 sunDir, float dayF, float sunsetF, float cover, float gloom) {
  u_cover = cover;
  float el = asin(clamp(rd.y, -1.0, 1.0));
  float h = clamp(el / (PI * 0.5), 0.0, 1.0);
  float wide = 0.0;
  vec3 disp = skyBase(rd, el, h, sunDir, sunDir.y, dayF, sunsetF, wide);
  disp = skyWeather(disp, dayF, gloom);
  vec3 ground = mix(vec3(0.020, 0.022, 0.028), vec3(0.17, 0.165, 0.150), dayF);
  ground = mix(ground, ground * 0.6, gloom * 0.5);
  ground += vec3(0.06, 0.03, 0.015) * sunsetF * 0.5;
  return mix(disp, ground, smoothstep(0.0, -0.05, rd.y));
}
// the night's stars and Milky Way, linear (pass/stars.glsl's call), for the sky's frame toEq and these numbers
vec3 starsAt(vec3 rd, vec3 e0, vec3 e1, vec3 e2, float starF, float cover, float gloom, float bortle, float milkyWay,
             float px, float time, bool grain, vec2 baked) {
  u_toEq = mat3(e0, e1, e2);
  u_mwBaked = baked;
  float h = clamp(asin(clamp(rd.y, -1.0, 1.0)) / (PI * 0.5), 0.0, 1.0);
  float gate = starF * clamp(1.0 - cover * 1.4, 0.0, 1.0) * (1.0 - gloom);
  if (gate <= 0.0) return vec3(0.0);
  float wide;
  float mwGate;
  return starLight(rd, vec3(0.0), h, gate, bortle, milkyWay, time, px, grain, wide, mwGate);
}
vec3 decode(vec3 c) { return L(c); }
void main() {}
`;
writeIfChanged(join(gen, 'sky.glsl'), glsl);
const shaders = shaderTranslator(root, 'bedrock-sky');
// naga writes the empty main as a compute entry point; the sky is a library to the stages that include it
const wgsl = shaders.translate('sky', glsl).replace(/@compute[^\n]*\nfn main\(\) \{[\s\S]*?\n\}\n?/, '');
if (wgsl.includes('@compute')) throw new Error('bedrock-sky: the stub entry point was not found in the output');
writeIfChanged(join(gen, 'sky.wgsl'), wgsl);
process.stdout.write(`bedrock-sky: ${wgsl.split('\n').length} lines of WGSL, ${shaders.summary()}\n`);
