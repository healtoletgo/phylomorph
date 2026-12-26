// Vendored from Terrain's sky/shader.ts (Terrain's sky, ported unchanged so Landfall owns its sky; since 2026-12-15 the only copy: Terrain's pages import it).
// The sky's shader, assembled: GLSL 300 es parts in the order the library's one shader had them (functions, then main's body), with the
// constants the tables and the shader share, and the weather class's #defines (a tier absent from the sky is a constant 0).

import { RESOLVED as resolved } from '../../hash.ts';
import aurora from './aurora.glsl';
import basics from './basics.glsl';
import camera from './camera.glsl';
import cloudlight from './cloudlight.glsl';
import clouds from './clouds.glsl';
import cumulonimbus from './cumulonimbus.glsl';
import genera from './genera.glsl';
import gradient from './gradient.glsl';
import halos from './halos.glsl';
import header from './header.glsl';
import light from './light.glsl';
import meteors from './meteors.glsl';
import noiseGlsl from './noise.glsl';
import { NOISE_SIZE } from './noise.ts';
import parhelia from './parhelia.glsl';
import bolt from './pass/bolt.glsl';
import cloudsPass from './pass/clouds.glsl';
import contrails from './pass/contrails.glsl';
import cb from './pass/cumulonimbus.glsl';
import fall from './pass/fall.glsl';
import gradientPass from './pass/gradient.glsl';
import hazePass from './pass/haze.glsl';
import horizon from './pass/horizon.glsl';
import lightning from './pass/lightning.glsl';
import low from './pass/low.glsl';
import meteorsPass from './pass/meteors.glsl';
import mid from './pass/mid.glsl';
import moon from './pass/moon.glsl';
import output from './pass/output.glsl';
import precipitation from './pass/precipitation.glsl';
import rainbowPass from './pass/rainbow.glsl';
import rays from './pass/rays.glsl';
import setup from './pass/setup.glsl';
import stack from './pass/stack.glsl';
import starsPass from './pass/stars.glsl';
import sun from './pass/sun.glsl';
import velum from './pass/velum.glsl';
import volume from './pass/volume.glsl';
import rainbow from './rainbow.glsl';
import shadow from './shadow.glsl';
import stars from './stars.glsl';
import { PROFILE_ROW, PROFILE_SAMPLES, SKIRT_TURRETS, TOWER_TURRETS, TURRET_ROWS, TURRET_SLOTS } from './turrets.ts';

export { basics, stars };
/** the value-noise functions (the water's Milky Way reads them too), with the lattice's size */
export const noise = `#define NOISE_INV ${(1 / NOISE_SIZE).toFixed(10)}\n${noiseGlsl}`;

/** one full-screen triangle from the vertex index */
export const VERT = `#version 300 es
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;

/** the tiers a weather class may leave out: [uniform, type, how many], in the order of the class mask */
const TIERS: [string, string, number][] = [
  ['u_high', 'vec3', 3],
  ['u_mid', 'vec3', 3],
  ['u_low', 'vec4', 4],
];
const f = (x: number, n = 10) => x.toFixed(n);
const TABLES = `#define TURRET_SLOTS ${f(TURRET_SLOTS, 1)}
#define TURRET_SLOTS_INV ${f(1 / TURRET_SLOTS)}
#define TURRET_ROWS_INV ${f(1 / TURRET_ROWS)}
#define PROFILE_ROW ${f(PROFILE_ROW, 1)}
#define PROFILE_SAMPLES ${f(PROFILE_SAMPLES, 1)}
#define TOWER_TURRETS ${f(TOWER_TURRETS, 1)}
#define SKIRT_TURRETS ${f(SKIRT_TURRETS, 1)}
`;

const BODY = [
  header,
  basics,
  light,
  noise,
  camera,
  stars,
  meteors,
  resolved,
  aurora,
  halos,
  rainbow,
  clouds,
  cumulonimbus,
  genera,
  parhelia,
  cloudlight,
  gradient,
  setup,
  gradientPass,
  starsPass,
  moon,
  meteorsPass,
  sun,
  lightning,
  cloudsPass,
  contrails,
  mid,
  cb,
  volume,
  velum,
  low,
  precipitation,
  stack,
  rays,
  horizon,
  fall,
  bolt,
  rainbowPass,
  hazePass,
  output,
].join('\n');

/**
 * The fragment shader for a weather class: `mask` is one character per cloud tier and effect (high ci cs cc, mid as ac ns, low st sc cu cb,
 * contrails, aurora), 1 live and 0 absent; null: every tier a uniform. `storm` defines the cumulonimbus (FEAT_CB, FEAT_CBVOL).
 */
export function fragment(mask: string | null, storm: boolean): string {
  let src = BODY;
  if (mask) {
    let i = 0;
    for (const [name, type, n] of TIERS) {
      const bits = [...mask.slice(i, i + n)];
      i += n;
      const parts = bits.map((b, k) => (b === '1' ? `${name}_.${'xyzw'[k]}` : '0.0'));
      const live = bits.includes('1') ? `uniform ${type} ${name}_;\n` : '';
      src = src.replace(
        new RegExp(`uniform ${type} +${name};[^\n]*`),
        `${live}#define ${name} ${type}(${parts.join(',')})`,
      );
    }
    for (const name of ['u_contrails', 'u_aurora']) {
      const on = mask[i++] === '1';
      src = src.replace(
        new RegExp(`uniform float +${name};[^\n]*`),
        on ? `uniform float ${name};` : `#define ${name} 0.0`,
      );
    }
  }
  return `#version 300 es\n${storm ? '#define FEAT_CB\n#define FEAT_CBVOL\n' : ''}${TABLES}${src}`;
}

/**
 * the clouds' light over the sun as it is drawn, which is many times its true width: the first layer's mean over the part
 * of the clouds that stands before the disc, seen from each place. u_disc: that part's axis toward the sun, as a step
 * in the map, and across it
 */
export const DISC_FRAGMENT = `#version 300 es
precision highp float;
uniform highp sampler2DArray u_light;
uniform vec4 u_disc;
uniform float u_side;   // this picture's, pixels
out vec4 o;
void main() {
  vec2 uv = gl_FragCoord.xy / u_side;
  float sum = 0.0, all = 0.0;
  for (int i = -12; i <= 12; i++)
    for (int j = -4; j <= 4; j++) {
      vec2 q = vec2(float(i) / 12.0, float(j) / 4.0);
      float w = max(1.0 - dot(q, q), 0.0);
      if (w <= 0.0) continue;
      sum += w * textureLod(u_light, vec3(uv + q.x * u_disc.xy + q.y * u_disc.zw, 0.0), 0.0).r;
      all += w;
    }
  o = vec4(sum / all);
}`;

/** the shadow map's fragment shader (shadow.glsl): the sky's own cloud functions and nothing of its lighting or passes */
export const SHADOW_FRAGMENT = `#version 300 es\n${[header, basics, noise, camera, clouds, genera, shadow].join('\n')}`;
