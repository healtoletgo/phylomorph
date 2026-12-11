// Grass blades near the eye (instanced: a cell of the grid is a tuft of BLADES blades, a blade 5 triangles). Compiled with BAKE and NOMAIN: the height stack's Hat comes from land.vert.glsl, whose main is left out.
// The blade's taper, its lean bent along a curve, the wind as a moving noise field that sets the lean's direction and amount, its base-to-tip colour and the thickening of an edge-on blade
// toward the camera are after Quick_Grass by SimonDev (MIT), public/shaders/grass-lighting-model-vsh.glsl; rewritten here for the frame block, the level stack and the land's own light (see LICENSES.md).
uniform highp sampler2DArray uM; // the material: A is the grass's coverage
uniform float uGrid, uCell, uRange;
uniform vec4 uTier; // a tier's: where its blades begin to shrink (a fraction of its range), where they have grown in (metres, 0 for the near tier), their width and height scale
uniform vec3 uGrass; // the scene's grass albedo (materials.ts), which the last blades take on // cells a side, a cell's metres, where the blades have shrunk to nothing
out vec3 vCol; out vec3 vN; out vec3 vP; out float vT; out float vF;
const int BLADES = 5;
const int TRI[15] = int[15](0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4, 4, 5, 6);
uvec4 pcg4(uvec4 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.w; v.y += v.z * v.x; v.z += v.x * v.y; v.w += v.y * v.z;
  v ^= v >> 16u;
  v.x += v.y * v.w; v.y += v.z * v.x; v.z += v.x * v.y; v.w += v.y * v.z;
  return v;
}
float hv(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(hv(i), hv(i + vec2(1, 0)), f.x), mix(hv(i + vec2(0, 1)), hv(i + vec2(1)), f.x), f.y); }
// the grass's coverage at a place: the finest material level that holds it
float coverAt(vec2 xz) {
  vec2 d = abs(xz - uOrg);
  float m = max(d.x, d.y);
  int k = NL - 1;
  for (int i = NL - 2; i >= 0; i--) if (m <= 0.45 * EXT[i]) k = i;
  return textureLod(uM, vec3((xz - uOrg) / EXT[k] + 0.5, float(k)), 0.0).w;
}
void main() {
  int blade = gl_VertexID / 15, k = gl_VertexID - blade * 15;
  int g = int(uGrid);
  ivec2 c = ivec2(floor(uEyeXZ / uCell)) - g / 2 + ivec2(gl_InstanceID % g, gl_InstanceID / g);
  bool far = uTier.y > 0.0; // the far tier's cell is one tuft: its blades fan out from one base, and share its place, thinning, shade and size
  vec4 r = vec4(pcg4(uvec4(uvec2(c), far ? 0u : uint(blade), 17u))) / 4294967295.0; // jitter x, z; thinning; shade
  vec4 s = vec4(pcg4(uvec4(uvec2(c), uint(blade), 91u))) / 4294967295.0; // facing, height, lean, width
  vec4 o4 = vec4(pcg4(uvec4(uvec2(c), uint(blade), 33u))) / 4294967295.0; // a far blade's offset from the tuft's heart, its height share
  vec2 off = (o4.xy - 0.5) * 2.0;
  float spread = far ? 0.4 * (0.7 + 0.6 * r.z) : 0.0; // metres; the tuft's width follows its thinning draw, which also gates it, so a tuft's size and its keep are tied: wide ones are the commoner
  vec2 xz = (vec2(c) + r.xy) * uCell + off * spread;
  vec2 rel = xz - uEyeXZ;
  float dist = length(rel);
  float cov = coverAt(xz);
  float hg = Hat(xz, 0.05);
  float fade = pow(1.0 - smoothstep(uTier.x * uRange, uRange, dist), 1.5); // height and count run down over the range
  float grow = uTier.y > 0.0 ? smoothstep(0.4 * uTier.y, uTier.y, dist) : 1.0; // the far tier grows in from nothing as the near one shrinks
  vec3 eye = vec3(uEyeXZ.x, uEyeY, uEyeXZ.y);
  vec3 base = vec3(xz.x, hg - 0.02, xz.y);
  vec3 pe = base - eye;
  float keep = min(fade, grow) * 1.25; // the count thins toward the range's end, as the height shrinks
  if (r.z > cov * 1.1 || r.w > keep || hg < uSea || fade * grow <= 0.0 || dot(pe, uFwd) < -3.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  int v = TRI[k];
  float row = float(v / 2), side = float(v & 1), t = row / 3.0;
  vec3 pat = meadowPatch(xz);
  float tall = pat.z; // meadows are taller in places
  float size = far ? 0.7 + 0.6 * r.w : 1.0; // tufts differ in height
  float H = (0.22 + 0.4 * s.y) * tall * fade * grow * uTier.w * size * (far ? 1.0 - 0.35 * length(off) : 1.0); // a far tuft is tallest at its heart
  float px = uPx * dist; // metres a pixel spans here
  float taperW = (v == 6 ? 0.0 : 1.0 - 0.75 * t);
  float W0 = 0.052 * (0.7 + 0.6 * s.w) * uTier.z * mix(0.4, 1.0, grow);
  float W = far ? min(max(0.04 * (0.7 + 0.6 * s.w), 1.5 * px), H * (1.0 / 6.0)) * taperW // thin, a pixel and a half at the base when far, never wider than a sixth of its height
    : W0 * taperW * (0.5 + 0.5 * fade);
  float a = 6.2831853 * s.x;
  vec2 face = vec2(cos(a), sin(a)), across = vec2(-face.y, face.x);
  // wind: a direction that drifts slowly and gusts that travel across the meadow
  float wd = 6.2831853 * vnoise(xz * 0.02 + vec2(0.03, 0.01) * uT);
  vec2 wdir = vec2(cos(wd), sin(wd));
  float gust = vnoise(xz * 0.18 - wdir * uT * (0.6 + 2.0 * uWind));
  float lean = (0.12 + 0.5 * s.z) * (far ? 0.4 + 0.5 * length(off) : 0.4) + (0.1 + 0.7 * uWind) * (0.35 + gust) + 0.04 * sin(uT * 3.1 + 40.0 * s.x) * (0.3 + uWind);
  vec2 ldir = normalize(mix(far ? off + 1e-3 : face * (s.z - 0.5), wdir, far ? 0.55 : 0.75) + 1e-4);
  vec2 vd = normalize(-rel + 1e-4);
  float vdn = abs(dot(face, vd));
  float thick = pow(1.0 - vdn, 4.0) * smoothstep(0.0, 0.2, vdn); // an edge-on blade is widened toward the camera, as Quick_Grass does
  float tt = t * t;
  vec3 p = base;
  p.xz += across * (side - 0.5) * W * (1.0 + 1.5 * thick) + ldir * (H * lean * tt);
  p.y += H * t * (1.0 - 0.35 * lean * lean * tt);
  vec3 n = normalize(vec3(face.x, lean * t * 0.8, face.y));
  vec3 q = p - eye;
  if (dot(n, q) > 0.0) n = -n; // two-sided: the face turned to the eye
  vN = normalize(mix(vec3(0.0, 1.0, 0.0), n, 0.4));
  vec3 baseCol = MD_BASE, tipCol = MD_TIP; // yellow green, lighter at the tip (meadow.glsl)
  float tone = (0.75 + 0.45 * r.w) * (0.8 + 0.4 * vnoise(xz * 0.35)) * (far ? mix(1.0, 0.65, pat.x * smoothstep(0.3, 0.9, r.w)) : 1.0); // a far tuft darkens in the patch's darker tussocks
  vec3 green = mix(baseCol, tipCol, t * t);
  vec3 bc = mix(green, mix(baseCol * vec3(2.0, 1.4, 1.7), tipCol * vec3(2.0, 1.15, 1.7), t * t), 0.4 * pat.y) * tone; // the dry patches of the land's colour (meadow.glsl)
  // as the blades shrink with distance they take on what the land shows beyond them (its colour, and no root shade)
  vF = smoothstep(0.0, 0.7, fade);
  vCol = mix(meadowTone(pat, uGrass) * (0.8 + 0.4 * vnoise(xz * 0.35)), bc, vF);
  vT = t;
  vP = q;
  float d = dot(q, uFwd);
  gl_Position = vec4(dot(q, uRight) * uScale.x, dot(q, uUp) * uScale.y, (log2(max(1e-6, 1.0 + d)) * uFc - 1.0) * d, d);
}
