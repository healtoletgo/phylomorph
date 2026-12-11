// Grass blades near the eye (instanced: a cell of the grid is a tuft of blades, a blade a strip of 2 * segments - 1 triangles ending in a point: thin and long near the eye, a single triangle far). Compiled with BAKE and NOMAIN: the height stack's Hat comes from land.vert.glsl, whose main is left out.
// The blade's taper, its lean bent along a curve, the wind as a moving noise field that sets the lean's direction and amount, its base-to-tip colour and the thickening of an edge-on blade
// toward the camera are after Quick_Grass by SimonDev (MIT), public/shaders/grass-lighting-model-vsh.glsl; rewritten here for the frame block, the level stack and the land's own light (see LICENSES.md).
uniform highp sampler2DArray uM; // the material: A is the grass's coverage
uniform float uCell, uW, uSegs; // a ring's: its cell (metres), its block's width in cells, its blade's segments
uniform vec2 uC0; // the block's first cell (world cell indices)
uniform vec3 uWedge; // the view's wedge on the ground: its axis (x, z) and the cosine of its half angle (below -1: all round)
uniform vec3 uRing; // the ring's near and far end (metres), and its candidate blades a square metre over the blades' full density
uniform vec4 uBand; // where the ring's blades come in (from, to) and go out (from, to), the next ring's coming in as they go out
uniform vec3 uGrass; // the scene's grass albedo (materials.ts)
out vec3 vCol; out vec3 vN; out vec3 vP; out float vT; out float vF;
const int TUFT = 3; // blades to a tuft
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
  int V = (2 * int(uSegs) - 1) * 3; // a blade's vertices: its strip's triangles (rows of two, the last a point)
  int blade = gl_VertexID / V, k = gl_VertexID - blade * V;
  int w = int(uW);
  ivec2 c = ivec2(uC0) + ivec2(gl_InstanceID % w, gl_InstanceID / w);
  // the cheap rejections first, from the cell alone: outside the view's wedge, or outside this ring's distances
  vec2 cc = (vec2(c) + 0.5) * uCell - uEyeXZ;
  float cd = length(cc);
  float slack = 1.5 * uCell;
  if (cd - slack > uRing.y || cd + slack < uRing.x || (cd > 2.0 * slack + 3.0 && dot(cc, uWedge.xy) < uWedge.z * cd)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec4 r = vec4(pcg4(uvec4(uvec2(c), uint(blade), 17u))) / 4294967295.0; // jitter x, z; rank; shade
  vec4 s = vec4(pcg4(uvec4(uvec2(c), uint(blade), 91u))) / 4294967295.0; // facing, height, lean, width
  // blades grow in tufts of TUFT: a tuft's blades share one base point (its own number), a hand's breadth round it at most, and splay out from it
  vec4 tu = vec4(pcg4(uvec4(uvec2(c), uint(blade / TUFT), 5u))) / 4294967295.0;
  vec2 xz = (vec2(c) + tu.xy) * uCell + (r.xy - 0.5) * 0.012;
  vec2 rel = xz - uEyeXZ;
  float dist = length(rel);
  float share = meadowShare(dist); // the share of blades drawn at this distance: a blade stays while its rank is under it
  float ring = (uBand.y > 0.0 ? smoothstep(uBand.x, uBand.y, dist) : 1.0) * (uBand.w > 0.0 ? 1.0 - smoothstep(uBand.z, uBand.w, dist) : 1.0); // this ring's part of the blades, the rings' parts sum to one
  float cov = coverAt(xz);
  float hg = Hat(xz, 0.05);
  vec3 eye = vec3(uEyeXZ.x, uEyeY, uEyeXZ.y);
  vec3 base = vec3(xz.x, hg - 0.05, xz.y); // sunk a hand's width: no base edge meets the ground in a line
  vec3 pe = base - eye;
  float dens = grassDensity(dist); // more, thinner blades near the eye
  if (r.w >= share * dens * ring / uRing.z || r.z > cov * 1.1 || hg < uSea || dot(pe, uFwd) < -3.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  int tri = k / 3, corner = k - tri * 3; // triangle j of the strip: (j, j+1, j+2) when j is even, (j, j+2, j+1) when odd
  int v = tri + (((tri & 1) == 0) ? corner : (corner == 0 ? 0 : 3 - corner));
  float row = float(v / 2), side = float(v & 1), t = row / uSegs;
  vec3 pat = meadowPatch(xz);
  float tall = pat.z; // meadows are taller in places; a blade's height comes from this and its own number, never from its distance
  float H = (0.29 + 0.52 * s.y) * tall; // long, about 1.3 times the first blades
  float px = uPx * dist; // metres a pixel spans here
  // narrow at the foot, widest a quarter to a third of the way up, then tapering to the tip
  float foot = uSegs > 2.5 ? 0.3 : (uSegs > 1.5 ? 0.6 : 1.0); // a coarse blade keeps a wider foot, to keep its area
  float taperW = v == 2 * int(uSegs) ? 0.0 : (t < 0.3 ? mix(foot, 1.0, t / 0.3) : 1.0 - 0.8 * (t - 0.3) / 0.7);
  // near the eye a blade is thin and long (a slenderness, height over width, of 15 to 30); the survivors of the thinning are widened to keep the coverage of the blades thinned away,
  // as far as a blade stays thin: its height over a slenderness that relaxes from 15 at 3 m to 6 at 12 m, and a pixel and a half
  float W = 0.032 * (0.7 + 0.6 * s.w) / max(share, 1e-3);
  W = min(W, 1.5 * px + 0.03 * (1.0 - smoothstep(4.0, 16.0, dist)));
  W = min(max(W, px), H / mix(15.0, 6.0, smoothstep(3.0, 12.0, dist))) * taperW;
  float a = 6.2831853 * s.x;
  vec2 face = vec2(cos(a), sin(a)), across = vec2(-face.y, face.x);
  // wind: a direction that drifts slowly and gusts that travel across the meadow
  float wd = 6.2831853 * vnoise(xz * 0.02 + vec2(0.03, 0.01) * uT);
  vec2 wdir = vec2(cos(wd), sin(wd));
  float gust = vnoise(xz * 0.18 - wdir * uT * (0.6 + 2.0 * uWind));
  float lenF = clamp(H / 0.45, 0.6, 1.7); // longer blades lean and arch more
  float lean = lenF * (0.12 + 0.5 * s.z) * 0.8 + (0.1 + 0.7 * uWind) * (0.35 + gust) + 0.04 * sin(uT * 3.1 + 40.0 * s.x) * (0.3 + uWind);
  vec2 ldir = normalize(mix(face, wdir, 0.4) + 1e-4); // each blade of a tuft leans its own way, the wind's a part of it
  vec2 vd = normalize(-rel + 1e-4);
  float vdn = abs(dot(face, vd));
  float thick = pow(1.0 - vdn, 4.0) * smoothstep(0.0, 0.2, vdn); // an edge-on blade is widened toward the camera, as Quick_Grass does
  float tt = t * t;
  vec3 p = base;
  p.xz += across * (side - 0.5) * W * (1.0 + 1.5 * thick) + ldir * (H * lean * (0.45 * t + 0.55 * tt));
  p.y += H * t * (1.0 - 0.25 * lean * lean * tt);
  vec3 n = normalize(vec3(face.x, lean * t * 0.8, face.y));
  vec3 q = p - eye;
  if (dot(n, q) > 0.0) n = -n; // two-sided: the face turned to the eye
  vN = normalize(mix(vec3(0.0, 1.0, 0.0), n, 0.4));
  vec3 baseCol = MD_BASE, tipCol = MD_TIP; // yellow green, lighter at the tip (meadow.glsl)
  float tone = (0.75 + 0.45 * r.w) * (0.8 + 0.4 * vnoise(xz * 0.35));
  float tm = mix(0.33, t * t, smoothstep(0.0, 1.0, share)); // thinned out, a blade is the aggregate's colour all along: its tip is no brighter than the land's material there
  vec3 green = mix(baseCol, tipCol, tm);
  vec3 bc = mix(green, mix(baseCol * vec3(2.0, 1.4, 1.7), tipCol * vec3(2.0, 1.15, 1.7), tm), 0.4 * pat.y) * tone; // the dry patches of the land's colour (meadow.glsl)
  vF = 1.0;
  vCol = bc;
  vT = t;
  vP = q;
  float d = dot(q, uFwd);
  gl_Position = vec4(dot(q, uRight) * uScale.x, dot(q, uUp) * uScale.y, (log2(max(1e-6, 1.0 + d)) * uFc - 1.0) * d, d);
}
