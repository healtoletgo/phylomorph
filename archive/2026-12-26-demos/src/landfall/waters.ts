// What kind of water each place holds, worked out once from the land about it: the land never changes while it is
// looked at, so nothing here is simulated. After Procedural Riverscapes (Peytavie et al. 2019, meta/papers.md), whose
// rivers are made of kinds of water laid where the land calls for them; the kinds are found here from the stores' own
// numbers (the bed, the level, the current, the rocks). Whitewater is painted separately by hand into the water
// store alongside level and current. Two further stores over the eye grid (grid.ts), the two
// layers of uPlaced:
//  - the sea's swell, followed in from the open sea. rg: how it is bent and shortened here against deep water
//    (the change of its wave vector, radians a metre); b: how far behind deep water's its phase is (radians); a: its
//    height (metres): none behind a headland, less up a river.
//  - the waves that stay where they are while a river runs through them. rg: their wave vector; b: their
//    phase; a: their steepness behind a rock, and, below 0, how much of a rapid the place is.
// Phases are stored unwrapped, so they are smooth, and a coarse texel carries waves much finer than itself.

import { FIELD_PRELUDE, type Lowered } from './field.ts';
import { FULL, GRID, HEAD, ROCK_STRIDE } from './shaders.ts';
import { GRAVITY } from './waves.ts';

export interface WhitewaterStroke {
  from: [number, number];
  to: [number, number];
  width: number;
  bend: number;
  cover: number;
}

const STROKE_STRIDE = 7;
export const strokeConstants = ({ from, to, width, bend, cover }: WhitewaterStroke): number[] => [
  ...from,
  ...to,
  width,
  bend,
  cover,
];

/** The painted cover, baked into the water's alpha channel once per world and eye. */
const WHITEWATER = /* glsl */ `
float paintedWater(vec2 p, float texel) {
  float cover = 0.0;
  for (int i = 0, n = int(fr_whitewater.y); i < n; i++) {
    int b = int(fr_whitewater.x) + ${STROKE_STRIDE} * i;
    vec2 a = vec2(K(b), K(b + 1)), d = vec2(K(b + 2), K(b + 3)) - a;
    float width = K(b + 4), bend = K(b + 5);
    vec2 q = p - a;
    float span = length(d), reach = span + abs(bend) + width + texel;
    if (dot(q, q) > reach * reach) continue;
    vec2 along = d / span, right = vec2(-along.y, along.x);
    float u = dot(q, along), t = clamp(u / span, 0.0, 1.0);
    float aside = dot(q, right) - 4.0 * bend * t * (1.0 - t);
    float dist = length(vec2(u - span * t, aside));
    float halfWidth = 0.5 * width * mix(1.0, 0.48, t);
    float soft = max(0.14, 0.56 * texel);
    float ink = (1.0 - smoothstep(max(halfWidth - soft, 0.0), halfWidth + soft, dist))
      * min(halfWidth / soft, 1.0) * mix(1.0, 0.66, t);
    cover = max(cover, K(b + 6) * ink);
  }
  return cover;
}
`;

/** The water's store: level (far below outside rivers), current in x/z, and painted foam cover. */
export const waterProgram = (l: Lowered) => ({
  vs: `${HEAD}${FULL}\nvoid main() { gl_Position = fullscreen(); }`,
  fs: `${HEAD}${FIELD_PRELUDE}${GRID}${WHITEWATER}${l.glsl}
out vec4 o;
void main() {
  ivec2 ij = ivec2(gl_FragCoord.xy);
  float u = float(ij.x) * DU; float th = float(ij.y) * DU;
  vec2 p = placeAt(u, th);
  float size = gridS(u);
  o = vec4(F_water(p, size), F_flow(p, size), paintedWater(p, size));
}`,
});

/** the swell: metres from crest to crest in deep water, its height there (m), and the way it goes (unit; x, z) */
const SWELL = { length: 34, height: 0.42, way: [0.94, -0.34] } as const;
const K0 = (2 * Math.PI) / SWELL.length;
/** a second train, a little shorter: the two beat, so the swell comes in sets */
const SECOND = 1.19;

/** the swell's row of the frame block: its way, and the two trains' phases at time t (s), wrapped */
export const swellRow = (t: number): number[] => {
  const turn = 2 * Math.PI;
  return [...SWELL.way, (Math.sqrt(GRAVITY * K0) * t) % turn, (Math.sqrt(GRAVITY * K0 * SECOND) * t) % turn];
};

export const swellProgram = () => ({
  vs: `${HEAD}${FULL}\nvoid main() { gl_Position = fullscreen(); }`,
  fs: `${HEAD}${GRID}
uniform sampler2D uShade;   // w: the ground's height over the eye's
uniform highp sampler2D uWater;
out vec4 o;
const vec2 WAY = vec2(${SWELL.way.join(', ')});
const float K0 = ${K0.toFixed(5)}, TALL = ${SWELL.height.toFixed(2)}, FROM = 2500.0;
const int TAPS = 40;
float depthAt(vec2 p) {
  vec2 q = polarOf(p);
  return fr_sea.x - fr_origin.z - texture(uShade, gridUV(min(q.x, float(NU) * DU), q.y)).w;
}
// a wave's number (radians a metre) in water so deep, met by a current running against it (m/s): shorter in both
float number(float depth, float against) {
  float k = K0 / sqrt(tanh(K0 * max(depth, 0.25)));
  float speed = sqrt(${GRAVITY.toFixed(2)} * K0) / k;
  return k / clamp(1.0 - against / speed, 0.45, 1.5);
}
float behind(vec2 p, float first, float grow) {   // the phase gathered on the way in, past what deep water gives
  float s = 0.0, next = first, sum = 0.0;
  for (int i = 0; i < TAPS; i++) {
    float mid = 0.5 * (s + next);
    sum += (number(depthAt(p - WAY * mid), 0.0) - K0) * (next - s);
    s = next; next *= grow;
  }
  return sum;
}
void main() {
  ivec2 ij = ivec2(gl_FragCoord.xy);
  float u = float(ij.x) * DU, th = float(ij.y) * DU;
  vec2 p = placeAt(u, th);
  o = vec4(0.0);
  vec4 water = texelFetch(uWater, ij, 0);
  if (depthAt(p) < -1.0 || water.x > fr_sea.x + 1.5) return;   // dry land, or a river over the sea's reach
  float first = max(0.5 * gridS(u), 0.5), grow = pow(FROM / first, 1.0 / float(TAPS - 1));
  float here = behind(p, first, grow), e = max(gridS(u), 1.0);
  vec2 bend = (vec2(behind(p + vec2(e, 0.0), first, grow), behind(p + vec2(0.0, e), first, grow)) - here) / e;
  // what of it gets here: rays fanned about its way, each stopped by land; so it spreads a little round a headland
  float open = 0.0;
  for (int r = -3; r <= 3; r++) {
    float a = float(r) * 0.13, clear = 1.0, s = first;
    vec2 way = mat2(cos(a), sin(a), -sin(a), cos(a)) * WAY;
    for (int i = 0; i < TAPS; i += 2) {
      clear = min(clear, smoothstep(-0.2, 0.5, depthAt(p - way * s)));
      s *= grow * grow;
    }
    open += clear / 7.0;
  }
  // it stands taller as it shortens, and against a river's current, till the bed takes it down
  float against = max(-dot(water.yz, WAY), 0.0) * step(0.0, depthAt(p));
  float k = number(depthAt(p), against);
  bend += normalize(K0 * WAY + bend) * (k - number(depthAt(p), 0.0));
  float tall = TALL * open * min(sqrt(k / K0), 1.7);
  tall = min(tall, 0.3 * max(depthAt(p), 0.0));
  o = vec4(bend, here, tall);
}`,
});

export const standingProgram = () => ({
  vs: `${HEAD}${FULL}\nvoid main() { gl_Position = fullscreen(); }`,
  fs: `${HEAD}${FIELD_PRELUDE}${GRID}
uniform highp sampler2D uWater;
out vec4 o;
void main() {
  ivec2 ij = ivec2(gl_FragCoord.xy);
  float u = float(ij.x) * DU, th = float(ij.y) * DU;
  vec2 p = placeAt(u, th);
  vec4 water = texelFetch(uWater, ij, 0);
  o = vec4(0.0);
  float depth = water.x - storeNode(ij.x, ij.y);
  if (water.x < -1e4 || depth < -0.5) return;
  // the waves a rock in a current makes: those whose own speed is the water's stand still over the bed, their crests
  // bowed about the rock. Only the strongest rock's are kept, and none where two are equal: phases cannot be mixed
  float most = 0.0, second = 0.0;
  for (int i = 0, n = int(fr_stand.y); i < n; i++) {
    int b = int(fr_stand.x) + ${ROCK_STRIDE} * i;
    vec2 at = vec2(K(b), K(b + 1)), d = p - at;
    float half_ = 0.5 * K(b + 3);
    if (dot(d, d) > 1600.0) continue;
    vec2 q = polarOf(at);
    if (q.y < 0.0) q.y += 6.2831853;
    vec4 there = gridRead4(uWater, q.x, q.y);
    float speed = length(there.yz);
    if (there.x < -1e4 || speed < 0.3 || there.x < storeH(q.x, q.y)) continue;   // not standing in running water
    vec2 way = there.yz / speed;
    float along = dot(d, way), aside = way.x * d.y - way.y * d.x;
    float len = max(6.2831853 * speed * speed / ${GRAVITY.toFixed(2)}, 0.45), k = 6.2831853 / len;
    float wide = half_ + 0.4 * max(along, 0.0);
    float strong = min(0.2 * speed, 0.26) * exp(-aside * aside / (wide * wide))
      * smoothstep(-1.8 * half_, -0.8 * half_, along) * exp(-max(along, 0.0) / (5.0 * len + 4.0 * half_));
    if (strong > most) {
      second = most; most = strong;
      vec2 bow = vec2(along, 0.6 * aside);
      float far = max(length(bow), 0.05);
      o.xy = k * (way * bow.x + 0.6 * vec2(-way.y, way.x) * bow.y) / far;
      o.z = k * far;
    } else second = max(second, strong);
  }
  o.w = most - second;
  if (o.w < 0.004) {
    // fast for its depth (Froude's number): the bed throws up waves that stay put over it
    float fast = smoothstep(0.35, 0.8, length(water.yz) / sqrt(${GRAVITY.toFixed(2)} * max(depth, 0.08)));
    o = vec4(0.0, 0.0, 0.0, -fast);
  }
}`,
});

/** the read (it needs GRID, RESOLVED, and the frame block) */
export const WATERS = /* glsl */ `
uniform highp sampler2DArray uPlaced;   // the two stores, a layer each: the swell, the standing waves
float breaker(vec2 p) {
  float phase = dot(p, fr_swell.xy) * ${K0.toFixed(5)};
  return sin(phase - fr_swell.z) + 0.5 * sin(${SECOND.toFixed(2)} * phase - fr_swell.w);
}
// a train of waves, its crests sharper than its troughs: its slope along its own way, for a steepness and a phase
float train(float steep, float a) { return steep * 1.5 * cos(a) * exp(sin(a) - 1.0); }
// The slope the swell and the standing waves give the surface at p, what a pixel fp wide cannot see of them going to
// rough. sea: how open the water is to the sea, 0 to 1; rapid: how much of a rapid it is, 0 to 1
vec2 placedWaves(vec2 p, float fp, out float sea, out float rapid, inout float rough) {
  vec2 q = polarOf(p), at = gridUV(min(q.x, float(NU) * DU), q.y), s = vec2(0.0);
  vec4 w = textureLod(uPlaced, vec3(at, 0.0), 0.0);
  sea = smoothstep(0.02, ${(SWELL.height * 0.6).toFixed(3)}, w.a);
  if (w.a > 0.005) {
    vec2 k = ${K0.toFixed(5)} * fr_swell.xy + w.xy;
    float n = length(k), deep = ${K0.toFixed(5)} * dot(p, fr_swell.xy) + w.z;
    float steep = min(w.a * n, 0.3), shown = resolved(6.2832 / n, fp);
    float other = ${SECOND.toFixed(2)} * deep - fr_swell.w;
    s += k / n * shown * (train(0.6 * steep, deep - fr_swell.z) + train(0.5 * steep, other));
    dropped(rough, 0.25 * steep * steep, shown);
  }
  vec4 f = textureLod(uPlaced, vec3(at, 1.0), 0.0);
  rapid = max(-f.a, 0.0);
  if (f.a > 0.004) {
    float n = max(length(f.xy), 1e-3), shown = resolved(6.2832 / n, fp);
    s += f.xy / n * shown * train(f.a, f.z);
    dropped(rough, 0.5 * f.a * f.a, shown);
  }
  return s;
}
`;
