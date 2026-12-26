import { MEADOW } from './populations.ts';
import { GRID, HEAD, LAND } from './shaders.ts';
import { WIND } from './wind.ts';

const CELL = 3;
const SIDE = 17;
const EACH = 3; // of each kind to a cell
export const AIRBORNE_POINTS = 2 * EACH * SIDE * SIDE;

/** A few procedural points of each kind to a cell. The eye only selects cells, so a turn or zoom never moves a seed. */
export const airborneProgram = () => ({
  vs: `${HEAD}${GRID}${WIND}${MEADOW}
/* uPixelScale projects a metre to screen pixels at a metre from the eye. */
uniform float uPixelScale;
uniform sampler2D uMeadow;
flat out vec3 vTo;
// x opacity, y firefly, zw a seed's turning axis in the point, or a firefly's body in its glow and how gold it is
flat out vec4 vInk;
void main() {
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  gl_PointSize = 1.0;
  int id = gl_VertexID / ${2 * EACH}, which = (gl_VertexID / 2) % ${EACH};
  bool fly = (gl_VertexID & 1) != 0;
  float sun = fr_sunAt.y;
  float dusk = smoothstep(-0.27, -0.13, sun) * (1.0 - smoothstep(-0.09, 0.01, sun))
             * (1.0 - smoothstep(-0.06, 0.0, fr_sunAt.x));
  float light = fly ? dusk : smoothstep(-0.09, 0.07, sun);
  light *= 1.0 - smoothstep(0.04, 0.65, fr_weather.w);
  if (light <= 0.0) return;

  ivec2 cell = ivec2(floor(fr_origin.xy / ${CELL}.0))
             + ivec2(id % ${SIDE}, id / ${SIDE}) - ${Math.floor(SIDE / 2)};
  uint salt = streamSalt(uint(fr_meadow.x), fly ? S_FIREFLY : S_AIRBORNE_SEED);
  vec4 traits = rand4(salt, ivec3(cell, which));
  float clock = uT / (fly ? mix(4.5, 7.0, traits.x) : mix(5.0, 8.0, traits.x)) + traits.y;
  float life = fract(clock);
  float spark = smoothstep(0.06, 0.18, life) * (1.0 - smoothstep(0.20, 0.66, life)); // lit quickly, and slow to go out;
  float flicker = fly ? spark : smoothstep(0.0, 0.18, life) * (1.0 - smoothstep(0.65, 1.0, life));
  if (flicker <= 0.0) return;
  vec4 r = rand4(salt, ivec3(cell, ${EACH} * (int(floor(clock)) + 1) + which));
  vec2 root = (vec2(cell) + r.xy) * ${CELL}.0;
  vec2 polar = polarOf(root);
  float cover = textureLod(uMeadow, gridUV(polar.x, polar.y), 0.0).x;
  float grown = meadowGrown(root);
  float mature = fly ? smoothstep(0.20, 0.62, grown) : smoothstep(0.65, 0.95, grown);
  float opacity = light * flicker * mature * smoothstep(0.07, 0.48, cover);
  if (opacity <= 0.0) return;

  float height = fly ? mix(0.65, 2.3, r.z) : grown * fr_stand.w * mix(0.85, 1.55, r.z);
  float lost;
  vec2 air = wind(root, height, 0.0, lost);
  // A bounded drift keeps each flight in range of its source cell. A fly makes its own turns against the air.
  float turn = 6.2831853 * r.w + life * (fly ? 6.0 : 11.0);
  vec2 axis = vec2(cos(turn), sin(turn));
  vec2 drift = air * life * (fly ? 0.09 : 0.72) / (1.0 + length(air) * 0.22);
  drift += axis * (fly ? 0.55 : 0.14);
  height += fly ? 0.18 * sin(2.0 * turn) : 0.35 * sin(3.14159265 * life) - 0.32 * life;
  vec2 p = root + drift;
  vec3 at = vec3(p.x, storeH(polar.x, polar.y) + height, p.y);
  vec3 to = at - fr_eye.xyz;
  float distance_ = length(to);
  opacity *= smoothstep(0.65, 1.5, distance_) * (1.0 - smoothstep(14.0, 23.0, distance_));
  vec4 clip = fr_viewProj * vec4(at, 1.0);
  if (opacity <= 0.0 || clip.w <= 0.3) return;
  float diameter = (fly ? 0.62 : 0.05) * uPixelScale / clip.w;
  if (diameter < 0.32) return;
  // Retain faint subpixel seeds while keeping the nearest points small.
  // (a firefly's glow is never too small on the screen to see, whatever the screen's density)
  if (fly) diameter = clamp(diameter, 0.034 * uPixelScale, 0.16 * uPixelScale);
  gl_PointSize = fly ? diameter : clamp(diameter, 1.8, 16.0);
  gl_Position = clip;
  vTo = to;
  // its body: 2 cm across, or as small as can still be made out
  float body = max(0.02 / clip.w, 0.0036) * uPixelScale / diameter;
  vInk = vec4(opacity * min(1.0, diameter / 1.8), float(fly), fly ? vec2(body, traits.z) : axis);
}
`,
  fs: `${HEAD}${LAND}
flat in vec3 vTo;
flat in vec4 vInk;
out vec4 o;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float radius = length(p);
  if (vInk.y < 0.5) {
    vec2 axis = vInk.zw;
    radius = length(vec2(dot(p, axis), 2.1 * dot(p, vec2(-axis.y, axis.x))));
  }
  // a seed is its down, as wide as a thistle's; a firefly is a small bright body, the glow close round it, and a faint
  // wide one as a lens or an eye sees round a light: both add to what is behind them
  float edge = max(0.0, 1.0 - radius);
  float body = 1.0 - smoothstep(0.5, 1.15, radius / max(vInk.z, 1e-3));
  float near = exp(-pow(radius / max(2.2 * vInk.z, 1e-3), 2.0));
  float halo = 0.5 * near + 0.17 * edge * edge * edge;
  float down = 1.0 - smoothstep(0.35, 1.0, radius);
  float opacity = vInk.x * mix(down, max(body, halo), vInk.y);
  if (fr_fog.x > 0.0) {
    float far = length(vTo);
    vec3 direction = vTo / far;
    opacity *= 1.0 - fogAt(direction, clearingAt(direction, far)).w;
  }
  vec3 seed = vec3(0.92, 0.87, 0.76) * (texelFetch(uAmb, ivec2(0), 0).rgb + 0.32 * fr_light.rgb);
  // green to gold, each its own, and nearly white where it is brightest
  vec3 glow = mix(mix(vec3(0.80, 1.30, 0.12), vec3(1.40, 1.00, 0.14), vInk.w), vec3(1.9, 1.9, 1.0), body);
  vec3 ink = output_(mix(seed, glow, vInk.y), fr_sun.w);
  o = vec4(ink * opacity, opacity * mix(1.0, body, vInk.y));
}
`,
});
