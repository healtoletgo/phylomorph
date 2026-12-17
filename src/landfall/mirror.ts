// What the water mirrors of the land, worked out once for a place. The eye never moves, so the ray a level surface
// turns back from any point of it goes on straight away from the eye, along that point's own bearing: the land it meets
// is one profile, the same whatever the view or the hour. Two stores over the eye grid (grid.ts):
//  - uLandSeen: the land as a ray sees it: rgb its colour before the light (grass, rock, snow, stones, a bed under
//    water), a its top (the grass's and the stones' too), metres over the ground at the eye;
//  - uMirror: from each place, at the water's level there, looking outward: the steepest land ahead (its tangent: a ray
//    that climbs faster sees the sky), how far the land is at MIRROR_STEPS shares of that tangent, and a separate
//    band for the nearest broadleaf crown above it.
// They hold no light: what the ray meets is lit in the frame that draws it, so a reflection never lags.
import { FIELD_PRELUDE } from './field.ts';
import { checkError, checkFramebuffer, type Prog, type Textures } from './gl.ts';
import { gpuHold, texBytes } from './gpumem.ts';
import { NT, NU } from './grid.ts';
import { FULL, GRID, HEAD, MATTER, ROCK_STRIDE, SNOW } from './shaders.ts';
import type { Tree } from './trees.ts';

const MIRROR_STEPS = 12;
/** a texel to every second node outward (the profile is smooth that way), one to each bearing */
const MIRROR_W = NU / 2 + 1;
const MIRROR_LAYERS = MIRROR_STEPS / 4 + 1;
export const CROWN_STRIDE = 5;

export const crownConstants = ({ x, z, height, crownBase, crownWidth }: Tree): number[] => [
  x,
  z,
  0.5 * crownWidth,
  0.5 * (height + crownBase),
  0.5 * (height - crownBase),
];

/** `meadow`: the blades' colours (populations.ts MEADOW) */
export const landSeenProgram = (meadow: string) => ({
  vs: `${HEAD}${FULL}\nvoid main() { gl_Position = fullscreen(); }`,
  fs: `${HEAD}${FIELD_PRELUDE}${GRID}${MATTER}${SNOW}${meadow}
uniform sampler2D uShade, uMeadow;
uniform highp sampler2D uWater;
out vec4 o;
// a bed under water, linear: gravel and silt. (The scene has no word for a bed's matter yet.)
const vec3 BED = vec3(0.155, 0.125, 0.085);
void main() {
  ivec2 ij = ivec2(gl_FragCoord.xy);
  float u = float(ij.x) * DU, th = float(ij.y) * DU;
  vec2 p = placeAt(u, th);
  float h = storeNode(ij.x, ij.y), above = h - fr_sea.x;
  float level = max(fr_sea.x, texelFetch(uWater, ij, 0).x);
  vec4 sh = texelFetch(uShade, ij, 0);
  float slope = atan(length(sh.xy));
  // the snow where the ground draws it
  vec2 g = sh.x * vec2(cos(th), sin(th)) + sh.y * vec2(-sin(th), cos(th));
  above = snowHeight(g, above, sh.z, vec3(p.x, h, p.y), gridS(u));
  vec3 col = matterAt(slope, above).color;
  float cover = meadowCoverAt(texelFetch(uMeadow, ij, 0).x, slope, above) ;
  float blades = 0.5 * (fr_stand.z + fr_stand.w);   // the meadow's height, metres (0: no meadow)
  float stands = cover * step(1e-3, blades);
  cover = stands * meadowGrown(p);
  if (blades > 0.0) col = mix(col, BARE_MEAN, grassCover(slope, above) * (1.0 - smoothstep(0.2, 0.75, cover)));
  col = mix(col, meadowBladeCol(0.8), cover);
  col = mix(col, flowerMean(p), flowerCovers(p, 1.0, 0.2) * stands);
  float top = h + cover * blades;
  col = mix(col, BED, smoothstep(-0.05, 0.15, level - h));
  // the stones, each half an ellipsoid on its ground
  for (int i = 0, n = int(fr_stand.y); i < n; i++) {
    int b = int(fr_stand.x) + ${ROCK_STRIDE} * i;
    float w = 0.5 * K(b + 3), d = length(p - vec2(K(b), K(b + 1))) / w;
    if (d >= 1.0 || w < 0.5 * gridS(u)) continue;
    float t = h + K(b + 2) * sqrt(1.0 - d * d);
    if (t > top) { top = t; col = pow(vec3(K(b + 8), K(b + 9), K(b + 10)), vec3(2.2)); }
  }
  o = vec4(col, top - fr_origin.z);
}`,
});

export const mirrorProgram = () => ({
  vs: `${HEAD}${FULL}\nvoid main() { gl_Position = fullscreen(); }`,
  fs: `${HEAD}${FIELD_PRELUDE}${GRID}
uniform sampler2D uLandSeen;
uniform highp sampler2D uWater;
uniform ivec2 uCrownRange; // first constant, number of crowns
layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1; layout(location = 2) out vec4 o2;
layout(location = 3) out vec4 o3;
const int TAPS = 112;
const float FARTHEST = 40000.0;
void main() {
  ivec2 ij = ivec2(int(gl_FragCoord.x) * 2, int(gl_FragCoord.y));
  float u = float(ij.x) * DU, th = float(ij.y) * DU;
  float r = R0 * (exp(u) - 1.0);
  // the water's level there, or the land's own top where it is dry: a near bank's texels then see past its grass, as
  // the water beside them does, and lend that water no bank of their own
  float level = max(max(fr_sea.x, texelFetch(uWater, ij, 0).x) - fr_origin.z, texelFetch(uLandSeen, ij, 0).a);
  float first = 0.5 * gridS(u), grow = pow(FARTHEST / first, 1.0 / float(TAPS - 1));
  vec2 out_ = vec2(cos(th), sin(th)), across = vec2(-out_.y, out_.x);
  float crownFar = FARTHEST, crownMid = 0.0, crownHalf = 0.0;
  for (int i = 0; i < uCrownRange.y; i++) {
    int k = uCrownRange.x + i * ${CROWN_STRIDE};
    vec2 t = vec2(K(k), K(k + 1)) - fr_origin.xy;
    float width = K(k + 2), s = dot(t, out_) - r, side = dot(t, across) / max(width, 1e-4);
    if (s <= width || s >= crownFar || abs(side) >= 1.0) continue;
    vec2 tp = polarOf(t + fr_origin.xy);
    float foot = textureLod(uLandSeen, gridUV(min(tp.x, float(NU) * DU), tp.y), 0.0).a;
    crownFar = s;
    crownMid = (foot + K(k + 3) - level) / s;
    // A few overlapping lobes break up the outline before the ripples scatter it.
    float lobes = 0.94 + 0.09 * sin(12.0 * side + t.x) + 0.055 * sin(25.0 * side + t.y);
    crownHalf = K(k + 4) * sqrt(1.0 - side * side) * lobes / s;
  }
  float tans[TAPS];
  float rim = 0.0, bank = 0.0, s = first;
  for (int k = 0; k < TAPS; k++) {
    float up = min(log(1.0 + (r + s) / R0), float(NU) * DU);
    tans[k] = (textureLod(uLandSeen, gridUV(up, th), 0.0).a - level) / s;
    rim = max(rim, tans[k]);
    if (crownHalf > 0.0 && s < crownFar) bank = max(bank, tans[k]);
    s *= grow;
  }
  float far[${MIRROR_STEPS}];
  int j = 0;
  float before = 0.0;
  s = first;
  for (int k = 0; k < TAPS && j < ${MIRROR_STEPS}; k++) {
    for (int g = 0; g < ${MIRROR_STEPS}; g++) {
      if (j >= ${MIRROR_STEPS}) break;
      float want = rim * (float(j) + 0.5) / ${MIRROR_STEPS}.0;
      if (tans[k] < want) break;
      float part = k == 0 ? 1.0 : clamp((want - before) / max(tans[k] - before, 1e-6), 0.0, 1.0);
      far[j] = log2(1.0 + s * pow(grow, part - 1.0));
      j++;
    }
    before = tans[k];
    s *= grow;
  }
  for (; j < ${MIRROR_STEPS}; j++) far[j] = log2(1.0 + FARTHEST);
  o0 = vec4(far[0], far[1], far[2], far[3]); o1 = vec4(far[4], far[5], far[6], far[7]);
  o2 = vec4(far[8], far[9], far[10], far[11]);
  float top = crownMid + crownHalf, low = max(bank, crownMid - crownHalf);
  // An inverted empty interval keeps filtering at the sides from dragging the crown down to the bank.
  o3 = crownHalf > 0.0 && top > low ? vec4(rim, top, low, log2(1.0 + crownFar)) : vec4(rim, 0.0, 1.0, 0.0);
}`,
});

/** The reads (they need GRID, LAND and SHADOW). */
export const MIRROR = /* glsl */ `
uniform sampler2D uLandSeen;
uniform highp sampler2DArray uMirror;
uniform float uCrownGrowth;
vec2 mirrorUV(float up, float th) {
  return vec2((up / (2.0 * DU) + 0.5) / ${MIRROR_W}.0, (th / DU + 0.5) / float(NT));
}
float mirrorFar(vec2 uv, float share) {   // how far the land is at a share of the steepest tangent ahead
  float x = clamp(share * ${MIRROR_STEPS}.0 - 0.5, 0.0, ${MIRROR_STEPS - 1}.0);
  int a = int(x), b = min(a + 1, ${MIRROR_STEPS - 1});
  vec4 va = textureLod(uMirror, vec3(uv, float(a / 4)), 0.0);
  vec4 vb = a / 4 == b / 4 ? va : textureLod(uMirror, vec3(uv, float(b / 4)), 0.0);
  return exp2(mix(va[a % 4], vb[b % 4], x - float(a))) - 1.0;
}
float crownSeen(vec3 crown, float tanE, float soft) {
  float height = crown.x - crown.y;
  if (uCrownGrowth <= 0.0 || height <= 0.0) return 0.0;
  // As the tree grows, the crown rises and deepens. The gap takes shape with the trunk.
  float low = crown.y - 0.45 * height * (1.0 - uCrownGrowth);
  float top = low + height * uCrownGrowth;
  float edge = max(0.001, min(soft, 0.45 * (top - low)));
  return smoothstep(0.0, soft, height)
    * smoothstep(low - edge, low + edge, tanE) * (1.0 - smoothstep(top - edge, top + edge, tanE));
}
// The land a ray r leaving the water at p (world; level its height) meets: its lit colour, hazed over the ray's way,
// and in a the share of the ray's spread (radians) that meets land and not sky.
vec4 landMirrored(vec2 p, float level, vec3 r, float spread) {
  vec2 d = p - fr_origin.xy;
  float R = length(d), flat_ = max(length(r.xz), 1e-4), tanE = r.y / flat_;
  vec2 out_ = d / max(R, 1e-4), way = r.xz / flat_;
  float turn = clamp(atan(out_.x * way.y - out_.y * way.x, dot(out_, way)), -0.9, 0.9);
  float up = min(log(1.0 + R / R0), float(NU) * DU), th = atan(d.y, d.x);
  // the bearing of what it meets, seen from the eye, not of the water: twice round settles it
  vec2 uv = mirrorUV(up, th + 0.5 * turn);
  vec4 profile = textureLod(uMirror, vec3(uv, 3.0), 0.0);
  float rim = profile.x;
  float soft = 2.0 * spread + 0.004;
  bool landAhead = rim > 0.0 && tanE <= 1.5 * rim + soft;
  bool crownAhead = uCrownGrowth > 0.0 && profile.w > 0.0 && tanE < profile.y + soft;
  if (!landAhead && !crownAhead) return vec4(0.0);
  float s = landAhead ? mirrorFar(uv, clamp(tanE / max(rim, 1e-4), 0.0, 1.0)) : 40000.0;
  if (crownAhead) s = min(s, exp2(profile.w) - 1.0);
  uv = mirrorUV(up, th + turn * s / (R + s));
  profile = textureLod(uMirror, vec3(uv, 3.0), 0.0);
  rim = profile.x;
  float share = clamp((rim - tanE) / soft + 0.5, 0.0, 1.0) * smoothstep(0.0, 0.004, rim);
  float crown = crownSeen(profile.yzw, tanE, soft);
  if (share > 0.0) s = mirrorFar(uv, clamp(tanE / max(rim, 1e-4), 0.0, 1.0));
  vec4 foliage = vec4(0.0);
  if (crown > 0.0) {
    float tree = exp2(profile.w) - 1.0;
    if (share <= 0.0 || tree < s) {
      vec3 n = normalize(vec3(-way.x, 0.4, -way.y));
      vec3 ray = vec3(way.x, tanE, way.y) * tree;
      float sun = max(dot(n, fr_sun.xyz), 0.0) * cloudsAt(vec3(p.x, level, p.y) + ray);
      vec3 leaves = vec3(0.088, 0.17, 0.026) * lightOn(n, sun, 0.9, skyLight());
      foliage = vec4(weathered(leaves, ray), crown);
      if (share <= 0.0 || crown >= 1.0) return foliage;
    }
  }
  if (share <= 0.0) return vec4(0.0);
  vec2 q = p + way * s, pq = polarOf(q);
  vec2 at = gridUV(min(pq.x, float(NU) * DU), pq.y);
  vec4 seen = textureLod(uLandSeen, at, 0.0), sh = textureLod(uShade, at, 0.0);
  float c = cos(pq.y), sn = sin(pq.y);
  vec3 n = normalize(vec3(-(sh.x * c - sh.y * sn), 1.0, -(sh.x * sn + sh.y * c)));
  vec3 shadow = textureLod(uShadow, at, 0.0).xyz;
  float past = smoothstep(-shadow.y, shadow.y, seen.a - sh.w - shadow.x) * shadow.z
    * cloudsAt(vec3(q.x, level + s * tanE, q.y));
  vec3 col = seen.rgb * lightOn(n, max(dot(n, fr_sun.xyz), 0.0) * past, 0.85, skyLight());
  col = weathered(col, vec3(way.x, tanE, way.y) * s);
  if (foliage.a <= 0.0) return vec4(col, share);
  float ground = share * (1.0 - foliage.a), covered = ground + foliage.a;
  return vec4((col * ground + foliage.rgb * foliage.a) / covered, covered);
}
`;

/** the mirror's store, made whole (its four layers at once); `uLandSeen` and `uWater` are read by name */
export function makeMirror(
  gl: WebGL2RenderingContext,
  textures: Textures,
  prog: Prog,
  crownRange: readonly [number, number],
): WebGLTexture {
  const t = gl.createTexture();
  const fbo = gl.createFramebuffer();
  if (!t || !fbo) throw new Error('the water mirror: could not create a texture and a framebuffer (context lost?)');
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, t);
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA16F, MIRROR_W, NT, MIRROR_LAYERS);
  gpuHold('bakes', t, texBytes('RGBA16F', MIRROR_W, NT, MIRROR_LAYERS));
  for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, f, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.REPEAT);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  try {
    const all = Array.from({ length: MIRROR_LAYERS }, (_, i) => gl.COLOR_ATTACHMENT0 + i);
    for (const [i, a] of all.entries()) gl.framebufferTextureLayer(gl.FRAMEBUFFER, a, t, 0, i);
    gl.drawBuffers(all);
    checkFramebuffer(gl, 'the water mirror');
    gl.viewport(0, 0, MIRROR_W, NT);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    textures.use(prog);
    gl.uniform2i(gl.getUniformLocation(prog.program, 'uCrownRange'), ...crownRange);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    checkError(gl, 'the water mirror');
  } finally {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(fbo);
  }
  return t;
}
