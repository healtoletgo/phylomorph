// What the water mirrors of the land, worked out once for a place. The eye never moves, so the ray a level surface
// turns back from any point of it goes on straight away from the eye, along that point's own bearing: the land it meets
// is one profile, the same whatever the view or the hour. Two stores over the eye grid (grid.ts):
//  - uLandSeen: the land as a ray sees it: rgb its colour before the light (grass, rock, snow, stones, a bed under
//    water), a its top (the grass's and the stones' too), metres over the ground at the eye;
//  - uMirror: from each place, at the water's level there, looking outward: the steepest land ahead (its tangent: a ray
//    that climbs faster sees the sky), how far the land is at MIRROR_STEPS shares of that tangent, and the two
//    nearest trees that way (rows of uTreeStands, from 1; 0: none), whose pictures (trees.ts) stand over it.
// They hold no light: what the ray meets is lit in the frame that draws it, so a reflection never lags.
import { FIELD_PRELUDE } from './field.ts';
import { checkError, checkFramebuffer, type Prog, type Textures } from './gl.ts';
import { gpuHold, texBytes } from './gpumem.ts';
import { NT, NU } from './grid.ts';
import { FULL, GRID, HEAD, MATTER, ROCK_STRIDE, SNOW } from './shaders.ts';
import { STANDS } from './trees.ts';

const MIRROR_STEPS = 12;
/** a texel to every second node outward (the profile is smooth that way), one to each bearing */
const MIRROR_W = NU / 2 + 1;
const MIRROR_LAYERS = MIRROR_STEPS / 4 + 1;
/** beside the last layer, three columns: uTreeStands again, a row a tree (the water's shader has no unit to spare) */
const MIRROR_WIDE = MIRROR_W + STANDS;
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
  col = mix(col, flowerMean(vec3(p.x, h, p.y)), flowerCovers(vec3(p.x, h, p.y), 1.0, 0.2) * stands);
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
uniform highp sampler2D uTreeStands;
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
  // the two nearest trees whose picture stands across this bearing (a little wider: a ripple turns the ray)
  vec2 trees = vec2(0.0), treeFar = vec2(FARTHEST);
  for (int i = 0, n = textureSize(uTreeStands, 0).y; i < n; i++) {
    vec4 stand = texelFetch(uTreeStands, ivec2(0, i), 0);
    if (stand.w <= 0.0) continue;
    vec2 t = stand.xz + fr_eye.xz - fr_origin.xy;
    float s = dot(t, out_) - r;
    if (s <= 0.0 || abs(dot(t, across)) > stand.w + 0.06 * s) continue;
    if (s < treeFar.x) { treeFar = vec2(s, treeFar.x); trees = vec2(float(i + 1), trees.x); }
    else if (s < treeFar.y) { treeFar.y = s; trees.y = float(i + 1); }
  }
  float tans[TAPS];
  float rim = 0.0, s = first;
  for (int k = 0; k < TAPS; k++) {
    float up = min(log(1.0 + (r + s) / R0), float(NU) * DU);
    tans[k] = (textureLod(uLandSeen, gridUV(up, th), 0.0).a - level) / s;
    rim = max(rim, tans[k]);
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
  o3 = vec4(rim, trees, 1.0);
}`,
});

/** The reads (they need GRID, LAND and SHADOW). */
export const MIRROR = /* glsl */ `
uniform sampler2D uLandSeen;
uniform highp sampler2DArray uMirror;
uniform highp sampler2DArray uTreeSeen;
vec4 treeStands(int i, int k) { return texelFetch(uMirror, ivec3(${MIRROR_W} + k, i, 3), 0); }
uniform bool uTreesShown;
vec2 mirrorUV(float up, float th) {
  return vec2((up / (2.0 * DU) + 0.5) / ${MIRROR_WIDE}.0, (th / DU + 0.5) / float(NT));
}
float mirrorFar(vec2 uv, float share) {   // how far the land is at a share of the steepest tangent ahead
  float x = clamp(share * ${MIRROR_STEPS}.0 - 0.5, 0.0, ${MIRROR_STEPS - 1}.0);
  int a = int(x), b = min(a + 1, ${MIRROR_STEPS - 1});
  vec4 va = textureLod(uMirror, vec3(uv, float(a / 4)), 0.0);
  vec4 vb = a / 4 == b / 4 ? va : textureLod(uMirror, vec3(uv, float(b / 4)), 0.0);
  return exp2(mix(va[a % 4], vb[b % 4], x - float(a))) - 1.0;
}
vec2 mirrorTrees(float up, float th) {
  ivec2 at = ivec2(up / (2.0 * DU) + 0.5, int(floor(th / DU + 0.5)));
  return texelFetch(uMirror, ivec3(min(at.x, ${MIRROR_W - 1}), (at.y + 2 * NT) % NT, 3), 0).yz;
}
// The tree of a row (from 1; 0: none) as the ray meets it: its lit colour times the share it covers, and that share;
// s: how far it is.
vec4 treeMirrored(float row, vec2 p, float level, vec2 way, float tanE, float spread, out float s) {
  s = 40000.0;
  if (row < 0.5 || !uTreesShown) return vec4(0.0);
  int i = int(row + 0.5) - 1;
  vec4 stand = treeStands(i, 0), crown = treeStands(i, 1);
  float size = treeStands(i, 2).x;   // how tall it is now, as a share of full grown
  if (size <= 0.0) return vec4(0.0);
  vec2 foot = stand.xz + fr_eye.xz, away = normalize(stand.xz), across = vec2(-away.y, away.x);
  float far = dot(foot - p, away) / max(dot(way, away), 0.2);
  if (far <= 0.0) return vec4(0.0);
  vec3 ray = vec3(way.x, tanE, way.y) * far;
  vec2 at = vec2(dot(p + ray.xz - foot, across), level + ray.y - fr_eye.y - stand.y) / size;
  vec2 uv = vec2(0.5 + 0.5 * at.x / stand.w, at.y / crown.x);
  if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return vec4(0.0);
  float texel = min(2.0 * stand.w, crown.x) * size / float(textureSize(uTreeSeen, 0).x);
  vec4 seen = textureLod(uTreeSeen, vec3(uv, float(i)), log2(max(0.5 * spread * far / texel, 1.0)));
  if (seen.a < 0.004) return vec4(0.0);
  s = far;
  vec3 col = seen.rgb / seen.a;
  // its crown is round to the light
  vec2 e = clamp(vec2(at.x, at.y - crown.y) / crown.zw, -1.0, 1.0);
  float front = sqrt(max(1.0 - dot(e, e), 0.0));
  vec3 n = normalize(vec3(across.x * e.x - away.x * front, e.y + 0.15, across.y * e.x - away.y * front));
  float sun = smoothstep(-0.35, 0.8, dot(n, fr_sun.xyz)) * cloudsAt(vec3(p.x, level, p.y) + ray);
  return vec4(weathered(col * col * lightOn(n, sun, 0.8, skyLight()), ray), 1.0) * seen.a;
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
  float rim = textureLod(uMirror, vec3(uv, 3.0), 0.0).x;
  float soft = 2.0 * spread + 0.004;
  bool landAhead = rim > 0.0 && tanE <= 1.5 * rim + soft;
  vec2 rows = mirrorTrees(up, th + 0.5 * turn);
  if (!landAhead && rows.x < 0.5) return vec4(0.0);   // open water, or a ray well over the land
  float s = 40000.0, beyond = 40000.0;
  if (rows.x > 0.5) s = length(treeStands(int(rows.x + 0.5) - 1, 0).xz) - R;
  if (landAhead) s = min(max(s, 0.0), mirrorFar(uv, clamp(tanE / max(rim, 1e-4), 0.0, 1.0)));
  float bearing = th + turn * s / (R + s);
  uv = mirrorUV(up, bearing);
  rim = textureLod(uMirror, vec3(uv, 3.0), 0.0).x;
  float share = clamp((rim - tanE) / soft + 0.5, 0.0, 1.0) * smoothstep(0.0, 0.004, rim);
  rows = mirrorTrees(up, bearing);
  float tree;
  vec4 trees = treeMirrored(rows.x, p, level, way, tanE, spread, tree);
  if (trees.a < 0.99) trees += (1.0 - trees.a) * treeMirrored(rows.y, p, level, way, tanE, spread, beyond);
  tree = min(tree, beyond);
  if (share <= 0.0) return vec4(trees.rgb / max(trees.a, 1e-4), trees.a);
  s = mirrorFar(uv, clamp(tanE / max(rim, 1e-4), 0.0, 1.0));
  if (tree < s && trees.a >= 0.99) return vec4(trees.rgb / trees.a, trees.a);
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
  // whichever is nearer stands before the other
  float ground = tree < s ? share * (1.0 - trees.a) : share;
  if (tree >= s) trees *= 1.0 - share;
  float covered = ground + trees.a;
  return vec4((col * ground + trees.rgb) / max(covered, 1e-4), covered);
}
`;

/** the trees' rows (Trees.stands) beside the mirror's store: again whenever they have grown */
export function mirrorStands(gl: WebGL2RenderingContext, t: WebGLTexture, stands: Float32Array): void {
  const rows = stands.length / 4 / STANDS;
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, t);
  gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, MIRROR_W, 0, 3, STANDS, rows, 1, gl.RGBA, gl.FLOAT, stands);
}
/** the mirror's store, made whole (its four layers at once); `uLandSeen` and `uWater` are read by name */
export function makeMirror(
  gl: WebGL2RenderingContext,
  textures: Textures,
  prog: Prog,
  stands: Float32Array,
): WebGLTexture {
  const t = gl.createTexture();
  const fbo = gl.createFramebuffer();
  if (!t || !fbo) throw new Error('the water mirror: could not create a texture and a framebuffer (context lost?)');
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, t);
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA16F, MIRROR_WIDE, NT, MIRROR_LAYERS);
  mirrorStands(gl, t, stands);
  gpuHold('bakes', t, texBytes('RGBA16F', MIRROR_WIDE, NT, MIRROR_LAYERS));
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
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    checkError(gl, 'the water mirror');
  } finally {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(fbo);
  }
  return t;
}
