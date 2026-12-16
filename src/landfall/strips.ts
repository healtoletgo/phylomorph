// The undergrowth as pictures (in place of the marched volume of populations.ts): strips of grass seen from the
// side, standing on the ground across the line of sight, each overlapping the next,
// drawn after the ground with premultiplied alpha. A picture holds material, never lit colour: per texel the
// blades' number (tint), the height up their own blade, and their coverage. Light, shadow,
// haze and wind are applied each frame. The pictures are made from the same top-view tiles as the volume (the
// volume's own coverage rules, marched across a slab of depth PIC_DEPTH, seen from the side).
import { FIELD_PRELUDE, type Lowered } from './field.ts';
import { BLADE_LIGHT, MEADOW, MEADOW_BEND, TILE_PX, TILES, VOLUME } from './populations.ts';
import { FULL, GRID, HEAD, HEIGHT, LAND, MATTER, SHADOW } from './shaders.ts';
import { WIND } from './wind.ts';

export const PIC_W = 1024; // texels across the picture
export const PIC_H = 512; // texels up it
export const THIN0 = 0.85; // the density (the share of blades by number) the pictures are baked at
export const PIC_LAYERS = 4; // pictures, each from its own line through the world
export const PIC_METRES = 2.0; // the picture's width, metres
export const PIC_DEPTH = 0.5; // the slab it shows, metres
export const RING_FIRST = 0.7; // metres: the nearest ring
export const RING_RATIO = 1.04; // a ring is this much farther than the one before (a band 4% deep)
export const RING_LAST = 600;
export const PLACE_W = 1024; // strips across a row of the placement texture (4 texels each)
export const STRIP_WIDTH = 1.6; // metres of a strip: the grass is its true size at every distance
export const STRIP_QUAD = 2.2; // metres a strip is drawn across: it overlaps the next in its ring by the difference

/** The rings, far to near (the draw order), each with the index of its first strip */
export const rings = (): { r: number; n: number; s: number; first: number }[] => {
  const out: { r: number; n: number; s: number; first: number }[] = [];
  let first = 0;
  for (let r = RING_FIRST; r < RING_LAST; r *= RING_RATIO) {
    const n = Math.ceil((2 * Math.PI * r) / STRIP_WIDTH);
    out.push({ r, n, s: r * (RING_RATIO - 1), first: 0 });
    first += n;
  }
  out.reverse();
  first = 0;
  for (const o of out) {
    o.first = first;
    first += o.n;
  }
  return out;
};
/** pixels: a strip shorter than this on screen is not drawn (stripTall) */
export const STRIP_LEAST_PX = 12;
export const RING_MAX = 512;
export const stripCount = (): number => rings().reduce((a, r) => a + r.n, 0);

/**
 * The numbers of the strips a view can hold, far to near: in its wedge of bearings (null: all round), and in the rings
 * near enough that a strip of the meadow's tallest stand passes stripTall's least height at px radians a pixel
 */
export function stripsSeen(
  w: readonly [number, number] | null,
  px: number,
  tallest: number,
  reach: number,
): Uint32Array<ArrayBuffer> {
  const out: number[] = [];
  const all = rings();
  const turn = 2 * Math.PI;
  for (const [i, { r, n, first }] of all.entries()) {
    const near = r * 0.95; // a strip stands up to 4% off its ring (placeProgram)
    if (tallest * 1.25 < STRIP_LEAST_PX * Math.max(near * px, 0.003)) continue;
    const shift = ((all.length - 1 - i) * 0.618034 + 0.5) % 1;
    const half = w ? 0.5 * (w[1] - w[0]) + Math.asin(Math.min(1, (reach + STRIP_QUAD) / near)) : Math.PI;
    if (!w || near < 3 || half >= Math.PI) {
      for (let j = 0; j < n; j++) out.push(first + j);
      continue;
    }
    // a bearing a is (sin a, -cos a) on the ground; a strip's angle runs from x toward z
    const mid = 0.5 * (w[0] + w[1]) - Math.PI / 2;
    const j0 = Math.floor(((mid - half) / turn) * n - shift);
    const j1 = Math.ceil(((mid + half) / turn) * n - shift);
    if (j1 - j0 >= n) for (let j = 0; j < n; j++) out.push(first + j);
    else for (let j = j0; j <= j1; j++) out.push(first + (((j % n) + n) % n));
  }
  return Uint32Array.from(out);
}

const MEADOW_SET = `${MEADOW_BEND}${MEADOW}${BLADE_LIGHT}`;

// ---- the ground layer: the meadow's dropped share as pictures of the meadow from above, at a series of scales and
// angles, under the strips ----
export const GP_SIZE = 512; // texels across a picture
// metres a finest picture spans (a multiple of the tiles' cells, so it repeats); each scale four times wider
export const GP_S0 = 6.6;
export const GP_SCALES = 4;
export const GP_ANGLES_DEG = [10, 25, 45, 80]; // angles of the line of sight to the surface the pictures are baked at
export const GP_LAYERS = GP_SCALES * GP_ANGLES_DEG.length;

/**
 * A strip's overlap with its neighbours on screen: the strip's height seen from the eye, over the spacing to the
 * next ring on that slope (0 where the strips leave gaps, 1 where they cover)
 */
export const STRIP_OVERLAP = /* glsl */ `
// how far a strip of height H still reads as standing grass, at f metres a pixel: none under 12 pixels tall, whole
// from 30. Below that the pictures on the ground carry the grass
float stripTall(float H, float f) { return smoothstep(${STRIP_LEAST_PX.toFixed(1)}, 30.0, H / f); }
float stripOverlap(float dist, vec3 rdv, vec3 gn, float H) {
  float sinE = clamp(-dot(rdv, gn), 0.03, 1.0);
  float cosEl = sqrt(max(0.0, 1.0 - rdv.y * rdv.y));
  float seen = H * cosEl, gap = dist * ${(RING_RATIO - 1).toFixed(3)} * sinE;
  return smoothstep(0.7, 1.6, seen / max(gap, 1e-4));
}
`;

/**
 * The ground layer's bake: a layer a draw. A texel is the meadow's material seen at one angle from a fixed side:
 * the volume's rules (the tiles' cover marched through the canopy), canopy growth off, wind off,
 * the tiles read as periodic cells so the picture repeats. Out: height up the blade, number, height squared (each
 * weighted by what the ray meets) and the coverage. */
export const groundPictureProgram = () => ({
  vs: `${HEAD}${FULL}\nvoid main() { gl_Position = fullscreen(); }`,
  fs: `${HEAD}${FIELD_PRELUDE}${GRID}${LAND}${SHADOW}${WIND}${MEADOW_SET}${VOLUME}
uniform float uScale, uElev;
out vec4 o;
float pnoise(vec2 p, float per, uint salt) {
  vec2 fl = floor(p), f = p - fl; f = f * f * (3.0 - 2.0 * f);
  ivec2 P = ivec2(per), i = ivec2(fl);
  ivec2 a = ((i % P) + P) % P, b = (((i + ivec2(1)) % P) + P) % P;
  return mix(mix(rand01(salt, ivec3(a, 0)), rand01(salt, ivec3(b.x, a.y, 0)), f.x), mix(rand01(salt, ivec3(a.x,
    b.y, 0)), rand01(salt, ivec3(b, 0)), f.x), f.y);
}
// a tile read through a periodic lattice of cells (a cell about cell0 wide, a whole number across the picture),
// borders wobbled by periodic noise
vec4 tileRep(float layer, vec2 xz, vec2 wob, float size, float cell0, float seed, float lod) {
  float S = uScale, nc = max(1.0, floor(S / cell0 + 0.5)), cs = S / nc;
  vec2 q = xz / cs + 0.6 * wob;
  vec2 fl = floor(q);
  ivec2 N = ivec2(nc), id = ((ivec2(fl) % N) + N) % N;
  vec4 r = rand4(streamSalt(uint(fr_meadow.x) * 64u + uint(seed), S_TILE_CELL), ivec3(id, 0));
  float a = 6.2831853 * r.x, c = cos(a), s = sin(a);
  mat2 R = mat2(c, s, -s, c) / size;
  vec2 rel = xz - (fl + 0.5 - 0.6 * wob) * cs;
  return textureLod(uTiles, vec3(R * rel + r.yz, layer), lod);
}
void main() {
  vec2 uv = gl_FragCoord.xy / ${GP_SIZE}.0;
  float S = uScale, texel = S / ${GP_SIZE}.0;
  vec2 P = uv * S;
  float Hs = fr_stand.w;
  float cot = cos(uElev) / sin(uElev);
  vec2 slope = vec2(0.0, -cot);
  const int N = 12;
  float nf = float(N);
  float ds = cot * Hs / nf;
  float jit = rand01(streamSalt(MEADOW_NO, S_MEADOW_JITTER), ivec3(ivec2(gl_FragCoord.xy), 7));
  float fp = 1.5 * texel;
  float lodA = clamp(log2(fp * TILE_PX / TILE_A), 0.0, 10.0), lodB = clamp(log2(fp * TILE_PX / TILE_B), 0.0, 10.0);
  float coarse = smoothstep(0.5, 2.5, 0.5 * (lodA + lodB));
  float per = max(1.0, floor(S * 0.31 + 0.5));
  vec2 wob = vec2(pnoise(P / S * per, per, streamSalt(MEADOW_NO, S_TILE_WOBBLE_X)), pnoise(P / S * per, per,
    streamSalt(MEADOW_NO, S_TILE_WOBBLE_Y))) - 0.5;
  float T = 1.0, num = 0.0, zrs = 0.0, zr2 = 0.0;
  for (int i = 0; i < N; i++) {
    float z = Hs * (1.0 - (float(i) + jit) / nf);
    vec2 root = P + slope * z;
    vec2 wr = vec2(pnoise(root / S * per, per, streamSalt(MEADOW_NO, S_TILE_WOBBLE_X)), pnoise(root / S * per, per,
      streamSalt(MEADOW_NO, S_TILE_WOBBLE_Y))) - 0.5;
    vec4 a = tileRep(0.0, root, wr, TILE_A, 2.0, 0.0, lodA);
    vec4 b = tileRep(1.0, root, wr, TILE_B, 3.3, 41.0, lodB);
    float c = a.w + b.w - a.w * b.w;
    if (c < 0.003) continue;
    vec3 q = mix(b.xyz / max(b.w, 1e-3), a.xyz / max(a.w, 1e-3), a.w / (a.w + b.w + 1e-5));
    float H = q.x * Hs;
    float vis = smoothstep(H + 0.015, H - 0.015, z);
    float tw = 1.0 - 0.8 * clamp(z / max(H, 1e-3), 0.0, 1.0);
    float inside = mix(smoothstep(tw + 0.12, tw - 0.12, q.z), tw, coarse);
    float thin = mix(smoothstep(${THIN0.toFixed(2)} + 0.08, ${THIN0.toFixed(2)} - 0.08, q.y), ${THIN0.toFixed(2)},
      coarse);
    float cov = c * vis * inside * thin;
    float alpha = 1.0 - pow(1.0 - min(cov, 0.99), clamp(ds / BLADE_W, 1.0, 12.0));
    float zr = clamp(z / max(H, 1e-3), 0.0, 1.0);
    float w = T * alpha;
    num += w * q.y; zrs += w * zr; zr2 += w * zr * zr;
    T *= 1.0 - alpha;
  }
  float A = 1.0 - T;
  o = A < 1e-4 ? vec4(0.0) : vec4(zrs / A, num / A, zr2 / A, A);
}`,
});

/**
 * The ground layer, read: in the ground's shader, the dropped share of the meadow as its lit colour (premultiplied)
 * and what it leaves. Cells of the pictures are placed round the fixed eye (a ring, a
 * sector), each turned to face the eye, so strokes stand up the screen; a cell's place in the picture is a hash of
 * the cell, so no cell repeats its neighbour. */
export const GROUND_LAYER = /* glsl */ `
precision highp sampler2DArray;
uniform sampler2DArray uGP;
// the pictures' mean height read through the blade's light comes out lighter than the blades themselves: brought to
// the meadow's colour seen close (landfall-zoom.ts)
const float LAYER_TONE = 0.75;
const float GP_T0 = ${GP_S0} / ${GP_SIZE}.0;
struct GpCell { vec2 uv; vec2 gx; vec2 gy; vec2 lat; vec2 dir; float S; };
GpCell gpCell(int si, vec2 relP, vec2 across, vec2 along) {
  float S = ${GP_S0} * pow(4.0, float(si)), C = 0.5 * S;
  vec2 P = fr_eye.xz + relP;
  float r = length(relP);
  vec2 w = vec2(vnoise(P / (1.5 * C), streamSalt(MEADOW_NO, S_GROUND_WOBBLE_X)), vnoise(P / (1.5 * C),
    streamSalt(MEADOW_NO, S_GROUND_WOBBLE_Y))) - 0.5;
  float kr = floor(r / C + 0.6 * w.x);
  float n = max(3.0, ceil(6.2831853 * (kr + 0.5) * C / C));
  float th = fract(atan(relP.y, relP.x) / 6.2831853 + 1.0);
  float j = floor(th * n + 0.6 * w.y);
  float jm = mod(j, n);
  float az = 6.2831853 * (jm + 0.5) / n;
  vec2 dir = vec2(cos(az), sin(az)), lat = vec2(-dir.y, dir.x);
  vec2 h = rand4(streamSalt(MEADOW_NO, S_GROUND_CELL), ivec3(int(kr) + 7919 * si, int(jm), 0)).xy;
  GpCell c;
  c.S = S; c.lat = lat; c.dir = dir;
  c.uv = vec2(dot(relP, lat), dot(relP, dir)) / S + h;
  c.gx = vec2(dot(across, lat), dot(across, dir)) / S;
  c.gy = vec2(dot(along, lat), dot(along, dir)) / S;
  return c;
}
// the material of one scale at one angle (ap 0 to 3 across the baked angles), the wind's shift (metres) applied to
// the read
vec4 gpTex(GpCell c, int si, vec2 shiftW, float ap) {
  vec2 uv = c.uv - vec2(dot(shiftW, c.lat), dot(shiftW, c.dir)) / c.S;
  float a0 = min(floor(ap), 2.0), wa = ap - a0;
  vec4 m0 = textureGrad(uGP, vec3(uv, float(si * ${GP_ANGLES_DEG.length} + int(a0))), c.gx, c.gy);
  vec4 m1 = textureGrad(uGP, vec3(uv, float(si * ${GP_ANGLES_DEG.length} + int(a0) + 1)), c.gx, c.gy);
  return mix(m0, m1, wa);
}
vec4 groundLayer(vec2 P, vec3 rdv, vec3 gn, float f, float dist, Shadow shadow) {
  float grown = meadowGrown(P), Hm = fr_stand.w * grown;
  if (Hm <= 0.0) return vec4(0.0, 0.0, 0.0, 1.0);
  float kept = meadowCount(f, 1.0);
  kept *= meadowThin(max(-dot(rdv, gn), 0.0), f, 195.0 * GRASS_DENSITY * kept);
  float dropped = 1.0 - kept;
  if (dropped < 0.002) return vec4(0.0, 0.0, 0.0, 1.0);
  float hs = 0.75 + 0.5 * (0.6 * vnoise(P * 0.12, streamSalt(MEADOW_NO, S_MEADOW_HEIGHT_A)) + 0.4 * vnoise(P * 0.3,
    streamSalt(MEADOW_NO, S_MEADOW_HEIGHT_B)));
  // the strips hide the ground underfoot; farther off they lean on it: past a crest the gaps between them would
  // show bare earth
  float ov = stripOverlap(dist, rdv, gn, fr_stand.w * hs) * stripTall(Hm * hs, f) * (1.0 - smoothstep(8.0, 20.0, dist));
  if (ov > 0.995) return vec4(0.0, 0.0, 0.0, 1.0);   // the strips cover the ground here
  float sinE = clamp(-dot(rdv, gn), 0.03, 1.0);
  float eDeg = degrees(asin(sinE));
  float ap = eDeg < 25.0 ? (eDeg - 10.0) / 15.0 : (eDeg < 45.0 ? 1.0 + (eDeg - 25.0) / 20.0 : 2.0 +
    (eDeg - 45.0) / 35.0);
  ap = clamp(ap, 0.0, 3.0);
  float sf = clamp(log2(f / GP_T0) * 0.5, 0.0, ${GP_SCALES - 1}.0 - 1e-3);
  int s0 = int(floor(sf));
  float ws = smoothstep(0.0, 1.0, sf - float(s0));
  vec2 relP = P - fr_eye.xz;
  vec2 rd2 = normalize(rdv.xz + vec2(1e-5));
  vec2 across = vec2(-rd2.y, rd2.x) * f, along = rd2 * (f / sinE);
  GpCell c0 = gpCell(s0, relP, across, along), c1 = gpCell(s0 + 1, relP, across, along);
  float dw = 0.5 + 0.7 * (0.6 * vnoise(P * 0.2, streamSalt(MEADOW_NO, S_MEADOW_DENSITY_A)) + 0.4 * vnoise(P * 0.08,
    streamSalt(MEADOW_NO, S_MEADOW_DENSITY_B)));
  // the wind: a blade leans by meadowBend, more toward its tip; the picture is read where the blade's root is, by
  // height up it
  vec2 bend = meadowBend(P);
  float Hg = 0.8 * Hm * hs, lenF = clamp(Hg / 0.45, 0.6, 1.7);
  vec4 m0 = gpTex(c0, s0, vec2(0.0), ap);
  float tt0 = clamp(m0.r, 0.0, 1.0);
  vec2 sh = bend * (Hg * lenF * (0.45 * tt0 + 0.55 * tt0 * tt0));
  if (s0 < 2) m0 = gpTex(c0, s0, sh, ap);
  vec4 m1 = gpTex(c1, s0 + 1, s0 + 1 < 2 ? sh : vec2(0.0), ap);
  vec4 m = mix(m0, m1, ws);
  float A = m.a;
  float many = dropped * clamp(dw / ${THIN0.toFixed(2)}, 0.0, 1.4) * hs * grown * (1.0 - ov);
  float Ae = 1.0 - pow(1.0 - min(A, 0.995), many);
  if (Ae < 0.002) return vec4(0.0, 0.0, 0.0, 1.0);
  float zr = clamp(m.r, 0.0, 1.0);
  // the meadow's own variation, all of it the world's: tall and thick stands lighter, thin ones darker, and tufts
  // and clumps as fine as a pixel of ground still shows
  float run = f / sinE, mott = 0.0;
  mott += (vnoise(P / 0.5, streamSalt(MEADOW_NO, S_MEADOW_MOTTLE_A)) - 0.5) * smoothstep(0.5, 0.17, run);
  mott += (vnoise(P / 1.7, streamSalt(MEADOW_NO, S_MEADOW_MOTTLE_B)) - 0.5) * smoothstep(1.7, 0.6, run);
  mott += (vnoise(P / 6.0, streamSalt(MEADOW_NO, S_MEADOW_MOTTLE_A)) - 0.5) * smoothstep(6.0, 2.0, run);
  float stand = LAYER_TONE * max(0.3, 1.0 + 0.5 * (hs - 1.0) + 0.35 * (dw - 0.85) + 0.5 * mott);
  float lod = log2(1.5 * f * ${TILE_PX}.0 / ${TILES[0].size});
  float coarse = smoothstep(0.5, 2.5, lod);
  float tone = mix(0.8 + 0.4 * fract(m.g * 61.7), 1.0, coarse) * (0.8 + 0.4 * meadowGrain(P));
  vec3 eyeDir = normalize(vec3(-rdv.x, 0.0, -rdv.z) + vec3(1e-4, 0.0, 0.0));
  vec3 bn = normalize(vec3(eyeDir.x, length(bend) * lenF * zr * 0.8, eyeDir.z));
  bn = normalize(mix(vec3(0.0, 1.0, 0.0), bn, 0.4));
  vec3 bc = bladeShade(meadowBladeCol(sqrt(zr)) * mix(2.0, 1.0, zr * zr) * tone * stand, zr, bn, bladeGlow(rdv),
    lightPast(shadow, zr * 0.6 * Hm * hs), skyLight());
  return vec4(bc * Ae, 1.0 - Ae);
}
`;

/**
 * The pictures' bake: one layer a draw. Each texel marches the slab's depth at that height, the volume's coverage
 * rules at one height and a horizontal view.
 */
export const pictureProgram = () => ({
  vs: `${HEAD}${FULL}\nvoid main() { gl_Position = fullscreen(); }`,
  fs: `${HEAD}${FIELD_PRELUDE}${GRID}${LAND}${SHADOW}${WIND}${MEADOW_SET}${VOLUME}
uniform float uLayer;
out vec4 o;
void main() {
  vec2 uv = gl_FragCoord.xy / vec2(${PIC_W}.0, ${PIC_H}.0);
  float Hm = fr_stand.w;
  float z = uv.y * Hm;
  float a = 2.399963 * (uLayer + 1.0);
  vec2 ax = vec2(cos(a), sin(a)), dr = vec2(-ax.y, ax.x);
  vec2 org = vec2(37.7, 91.3) * (uLayer + 1.0);
  vec2 x0 = org + ax * (uv.x * ${PIC_METRES.toFixed(1)});
  vec2 wob = tileWobble(x0 + dr * ${(PIC_DEPTH / 2).toFixed(2)});
  const int N = 48;
  float ds = ${PIC_DEPTH.toFixed(2)} / float(N);
  float T = 1.0, num = 0.0, zr = 0.0;
  for (int i = 0; i < N; i++) {
    vec2 xz = x0 + dr * ((float(i) + 0.5) * ds);
    vec4 ta = tileRead(0.0, xz, wob, TILE_A, 2.0, 0.0, 0.0);
    vec4 tb = tileRead(1.0, xz, wob, TILE_B, 3.3, 41.0, 0.0);
    float c = ta.w + tb.w - ta.w * tb.w;
    if (c < 0.003) continue;
    vec3 q = mix(tb.xyz / max(tb.w, 1e-3), ta.xyz / max(ta.w, 1e-3), ta.w / (ta.w + tb.w + 1e-5));
    float H = q.x * Hm;
    float vis = smoothstep(H + 0.015, H - 0.015, z);
    float tw = 1.0 - 0.8 * clamp(z / max(H, 1e-3), 0.0, 1.0);
    float inside = smoothstep(tw + 0.12, tw - 0.12, q.z);
    // the blades the picture keeps are the ones the volume keeps at the nominal density; a strip's own density only
    // scales the rest (a mean of blade numbers is no blade's)
    float thin = smoothstep(${THIN0.toFixed(2)} + 0.08, ${THIN0.toFixed(2)} - 0.08, q.y);
    float cov = c * vis * inside * thin;
    float alpha = 1.0 - pow(1.0 - min(cov, 0.99), ds / BLADE_W);
    num += T * alpha * q.y;
    zr += T * alpha * clamp(z / max(H, 1e-3), 0.0, 1.0);
    T *= 1.0 - alpha;
  }
  o = vec4(num, zr, 0.0, 1.0 - T);
}`,
});

// The place's work, done once for the eye: where each strip stands, the ground under its feet, the meadow's cover
// there and the share the geometry blades leave (the world's, not the view's)
const STRIP_PLACE = /* glsl */ `
uniform sampler2D uMeadow;
uniform sampler2D uShade;
float coverAt(vec2 xz, float hg) {
  vec2 pq = polarOf(xz); float up = pq.x, th = pq.y;
  float above = hg - fr_sea.x;
  if (above < 0.0) return 0.0;
  if (up > 0.2 && up < float(NU) * DU - 2.0 * DU) {
    vec2 guv = gridUV(up, th);
    float slope = atan(length(texture(uShade, guv).xy));
    return meadowCoverAt(texture(uMeadow, guv).x, slope, above);
  }
  return grassCover(0.0, above);
}
`;

/**
 * The placement bake: a texel a datum, four a strip. (c, ground left and right) (cover left and right, -, height
 * scale) (density, picture, offset, grain) (ring's depth, overlap, rank, the sine the eye sees the ground at).
 * Nothing here depends on the zoom
 */
export const placeProgram = (ground: Lowered) => ({
  vs: `${HEAD}${FULL}\nvoid main() { gl_Position = fullscreen(); }`,
  fs: `${HEAD}${FIELD_PRELUDE}${GRID}${MATTER}${ground.glsl}${HEIGHT}${WIND}${MEADOW_BEND}${MEADOW}${STRIP_PLACE}
    ${STRIP_OVERLAP}
uniform vec4 uRings[${RING_MAX}];   // far to near: radius, strips round it, first strip, depth
uniform float uFinePx;
uniform float uTotal;
uniform float uNr;
out vec4 o;
void main() {
  ivec2 ij = ivec2(gl_FragCoord.xy);
  int kk = ij.x & 3;
  int s = ij.y * ${PLACE_W} + (ij.x >> 2);
  o = vec4(0.0);
  if (float(s) >= uTotal) return;
  int ring = 0;
  for (int i = 0; i < ${RING_MAX}; i++) { if (uRings[i].x > 0.0 && float(s) >= uRings[i].z) ring = i; }
  vec4 R = uRings[ring];
  int j = s - int(R.z);
  float k = uNr - 1.0 - float(ring);
  float r = R.x, n = R.y;
  vec4 h = rand4(streamSalt(MEADOW_NO, S_STRIP), ivec3(int(k), j, 0));
  float ang = 6.2831853 * (float(j) + fract(k * 0.618034 + 0.5)) / n;
  vec2 c = fr_eye.xz + r * (1.0 + 0.08 * (h.x - 0.5)) * vec2(cos(ang), sin(ang));
  vec2 rel = c - fr_eye.xz;
  float dist = length(rel);
  float w = ${STRIP_QUAD.toFixed(1)};
  vec2 lat = normalize(vec2(-rel.y, rel.x));
  float fpx = max(0.05, dist * uFinePx), rr;
  vec2 pL = c - lat * (0.5 * w), pR = c + lat * (0.5 * w);
  float hgL = storeAt(pL) + tailAt(pL, fpx, rr), hgR = storeAt(pR) + tailAt(pR, fpx, rr);
  if (kk == 0) { o = vec4(c, hgL, hgR); return; }
  float hgC = 0.5 * (hgL + hgR);
  vec3 rdv = normalize(vec3(rel.x, hgC - fr_eye.y, rel.y));
  vec2 pqc = polarOf(c);
  vec2 g = pqc.x < float(NU) * DU - 2.0 * DU && pqc.x > 0.2 ? texture(uShade, gridUV(pqc.x, pqc.y)).xy : vec2(0.0);
  vec3 gn = normalize(vec3(-g.x, 1.0, -g.y));
  float cL = coverAt(pL, hgL), cR = coverAt(pR, hgR);
  float hs = 0.75 + 0.5 * (0.6 * vnoise(c * 0.12, streamSalt(MEADOW_NO, S_MEADOW_HEIGHT_A)) + 0.4 * vnoise(c * 0.3,
    streamSalt(MEADOW_NO, S_MEADOW_HEIGHT_B)));
  hs *= shortened(0.5 * (cL + cR));
  float ov = stripOverlap(dist, rdv, gn, fr_stand.w * hs);
  if (kk == 3) { o = vec4(R.w, ov, h.w, max(-dot(rdv, gn), 0.0)); return; }
  if (kk == 1) { o = vec4(cL, cR, 0.0, hs); return; }
  float dw = 0.5 + 0.7 * (0.6 * vnoise(c * 0.2, streamSalt(MEADOW_NO, S_MEADOW_DENSITY_A)) + 0.4 * vnoise(c * 0.08,
    streamSalt(MEADOW_NO, S_MEADOW_DENSITY_B)));
  o = vec4(dw, floor(4.0 * h.y), h.z, 0.8 + 0.4 * meadowGrain(c));
}`,
});

const STRIP_VS = /* glsl */ `
layout(location = 0) in uint aStrip;   // the strip's number: only those the view can hold are listed (stripsSeen)
uniform vec4 uWedge;
uniform sampler2D uPlace;
out vec2 vUV;          // across the strip in pictures, up it 0 to 1
out float vMc;         // the meadow's cover at this place along the strip's foot
out vec3 vShd;         // the shadow's land.x, land.y and clouds there
out vec3 vRel;         // from the eye
flat out float vStays; // the share of its blades it keeps
out float vEnd;        // from 0 at a strip's end to 1 where its neighbour ends
flat out vec4 vA;      // dropped (the share the geometry blades leave), height scale, density, grain
// picture layer, canopy scale, the wind's lateral shift in pictures at full height, the strip's height (m)
flat out vec4 vB;
flat out vec4 vC;      // eye direction (x, z), the wind's lean, depth exponent
const vec4 OFF = vec4(2.0, 2.0, 2.0, 1.0);
void main() {
  int s = int(aStrip), corner = gl_VertexID;
  ivec2 at = ivec2((s % ${PLACE_W}) * 4, s / ${PLACE_W});
  vec4 t0 = texelFetch(uPlace, at, 0);
  vec2 cn = vec2(corner == 1 || corner == 4 || corner == 5 ? 0.5 : -0.5, corner == 2 || corner == 3 || corner ==
    5 ? 1.0 : 0.0);
  vec2 c = t0.xy;
  vec2 rel = c - fr_eye.xz;
  float dist = length(rel);
  float w = ${STRIP_QUAD.toFixed(1)};
  float Hm = fr_stand.w;
  if (Hm <= 0.0) { gl_Position = OFF; return; }
  float along = dot(rel, uWedge.xy), aside = abs(rel.x * uWedge.y - rel.y * uWedge.x);
  if (uWedge.z < 3.0 && dist > 3.0 && (along < 0.0 || aside > along * tan(uWedge.z) + (uWedge.w +
    w) / cos(uWedge.z))) { gl_Position = OFF; return; }
  Hm *= meadowGrown(c);
  if (Hm <= 0.0) { gl_Position = OFF; return; }
  vec4 t1 = texelFetch(uPlace, at + ivec2(1, 0), 0);
  vec4 t2 = texelFetch(uPlace, at + ivec2(2, 0), 0);
  vec4 t3 = texelFetch(uPlace, at + ivec2(3, 0), 0);
  float f = max(dist * fr_view.x, 0.003);
  float kept = meadowCount(f, 1.0);
  kept *= meadowThin(t3.w, f, 195.0 * GRASS_DENSITY * kept);
  // the share of its blades a strip keeps: where strips overlap on screen (t3.y) and stand tall enough there. They
  // go by number, blade by blade, so no strip leaves a block
  float stays = t3.y * stripTall(Hm * t1.w, f), dropped = 1.0 - kept;
  if (dropped * stays < 0.002) { gl_Position = OFF; return; }
  vec2 lat = normalize(vec2(-rel.y, rel.x));
  vec2 pL = c - lat * (0.5 * w), pR = c + lat * (0.5 * w);
  float hs = t1.w;
  float Hg = 0.8 * Hm * hs, lenF = clamp(Hg / 0.45, 0.6, 1.7);
  vec2 bend = meadowBend(c);
  float lean = length(bend) * lenF;
  float hg = corner == 0 || corner == 2 || corner == 3 ? t0.z : t0.w;
  float side = cn.x > 0.0 ? 1.0 : 0.0;
  vec2 pv = c + lat * (cn.x * w);
  float top = Hm * hs;
  vec3 P = vec3(pv.x, hg - 0.05 + (top + 0.05) * cn.y, pv.y);
  vMc = mix(t1.x, t1.y, side);
  Shadow sL = shadowAt(vec3(pL.x, t0.z, pL.y)), sR = shadowAt(vec3(pR.x, t0.w, pR.y));
  vShd = mix(vec3(sL.land, sL.clouds * sL.trees), vec3(sR.land, sR.clouds * sR.trees), side);
  vUV = vec2(t2.z + (cn.x * w) / ${PIC_METRES.toFixed(1)}, cn.y);
  vRel = P - fr_eye.xyz;
  vEnd = cn.x; vStays = stays;
  vA = vec4(dropped, hs, t2.x, t2.w);
  vB = vec4(t2.y, 1.0, -dot(bend, lat) * Hg * lenF / ${PIC_METRES.toFixed(1)}, top);
  vec3 ed = normalize(vec3(-rel.x, 0.0, -rel.y) + vec3(1e-4, 0.0, 0.0));
  vC = vec4(ed.x, ed.z, lean, t3.x / ${PIC_DEPTH.toFixed(2)});
  gl_Position = fr_viewProj * vec4(P, 1.0);
}`;

const STRIP_FS = /* glsl */ `
precision highp sampler2DArray;
uniform sampler2DArray uPics;
uniform float uCount;
in vec2 vUV; in float vMc; in vec3 vShd; in vec3 vRel; in float vEnd; flat in float vStays;
flat in vec4 vA; flat in vec4 vB; flat in vec4 vC;
out vec4 o;
void main() {
  float v = vUV.y;
  float tt = clamp(v / 0.8, 0.0, 1.0);
  float u = vUV.x + vB.z * (0.45 * tt + 0.55 * tt * tt);
  vec4 p = texture(uPics, vec3(u, v, vB.x));
  float A = p.a;
  if (A < 0.003) discard;
  float num = p.r / A, zr = p.g / A;
  float fp = max(length(vec2(dFdx(u), dFdy(u))) * ${PIC_W}.0, length(vec2(dFdx(v), dFdy(v))) * ${PIC_H}.0);
  float coarse = smoothstep(0.5, 2.5, log2(max(fp, 1.0)));
  float dw = vA.z;
  float thin = clamp(dw / ${THIN0.toFixed(2)}, 0.0, 1.4);
  // neighbours in a ring overlap at their ends, each giving up its blades by number as the other takes them up: no
  // strip ends at a line
  float e = clamp((0.5 - abs(vEnd)) / ${(1 - STRIP_WIDTH / STRIP_QUAD).toFixed(3)}, 0.0, 1.0) * vStays;
  thin *= mix(smoothstep(num - 0.1, num + 0.1, 1.2 * e - 0.1), e, coarse);
  float alpha = (1.0 - pow(1.0 - min(A, 0.995), max(vC.w * vA.x * thin, 0.0))) * clamp(vMc, 0.0, 1.0);
  float z = v * vB.w;
  float tone = mix(0.8 + 0.4 * fract(num * 61.7), 1.0, coarse) * vA.w;
  vec3 bn = normalize(vec3(vC.x, vC.z * zr * 0.8, vC.y));
  bn = normalize(mix(vec3(0.0, 1.0, 0.0), bn, 0.4));
  Shadow sh = Shadow(vShd.xy, vShd.z, 1.0);
  vec3 col = bladeShade(meadowBladeCol(sqrt(zr)) * mix(2.0, 1.0, zr * zr) * tone, zr, bn,
    bladeGlow(normalize(vRel)), lightPast(sh, z), skyLight());
  col = weathered(col, vRel);
  o = uCount > 0.5 ? vec4(1.0 / 255.0, 0.0, 0.0, 0.0) : vec4(output_(col, fr_sun.w) * alpha, alpha);
}`;

/** The strips' draw: after the ground, premultiplied. The ground's field (its height) is in the vertex shader. */
export const stripProgram = (ground: Lowered) => ({
  vs: `${HEAD}${FIELD_PRELUDE}${GRID}${MATTER}${ground.glsl}${HEIGHT}${SHADOW}${WIND}${MEADOW_BEND}${MEADOW}
    ${STRIP_OVERLAP}
${STRIP_VS}`,
  fs: `${HEAD}${GRID}${LAND}${SHADOW}${WIND}${MEADOW_SET}${STRIP_FS}`,
});
