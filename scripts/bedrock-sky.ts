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
const stars = sky('stars.glsl').replace('uniform mat3 u_toEq;', 'mat3 u_toEq;');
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
             float px, float time, bool grain) {
  u_toEq = mat3(e0, e1, e2);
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
