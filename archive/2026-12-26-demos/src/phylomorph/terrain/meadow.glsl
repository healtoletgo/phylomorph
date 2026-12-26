// The meadow's patches, one field for the blades (grass.vert.glsl) and the land's material (land.frag.glsl), so both agree where it is lush, dry and tall.
// x: lush (0 to 1, tens of metres), y: dry (0 to 1, the straw patches), z: tall (a height multiplier, 0.6 to 1.4).
float mdH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float mdN(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(mdH(i), mdH(i + vec2(1, 0)), f.x), mix(mdH(i + vec2(0, 1)), mdH(i + vec2(1)), f.x), f.y); }
vec3 meadowPatch(vec2 xz) {
  return vec3(smoothstep(0.3, 0.7, mdN(xz * 0.031)), smoothstep(0.62, 0.85, mdN(xz * 0.0113 + 7.3)), 0.6 + 0.8 * mdN(xz * 0.07));
}
// The blades' response to the wind (wind.glsl): where their tips are pushed, as a vector (direction times amount; 0 in calm air), one field for the blades (grass.vert.glsl), the canopy march (below) and the land's material (land.frag.glsl).
// `fw` is the footprint in metres along x and z (windGust; 0 for a blade).
vec2 meadowBend(vec2 xz, vec2 fw) { return windDir(xz) * (uWind * (0.2 + 1.2 * windGust(xz, fw))); }
// the fine grain of the blades' tone (a few blades to a few metres), averaged to its mean as the footprint grows
float meadowGrain(vec2 xz, float fp) { return mix(mdN(xz * 0.35), 0.5, smoothstep(0.5, 3.0, fp)); }
// the colour of the grass ground for the patches `p` and the scene's grass albedo: two greens and a straw tint
vec3 meadowTone(vec3 p, vec3 grass) {
  vec3 gGreen = mix(grass * vec3(1.0, 1.05, 0.85), grass * vec3(0.8, 1.25, 0.75), p.x);
  return mix(gGreen, grass * vec3(2.0, 1.15, 1.7), 0.4 * p.y);
}
// The blades' two colours (grass.vert.glsl draws them; the land's material is their average, so it takes them from here).
// lightened toward the reference photo (Shawn, 2026-12-11): by its mid-meadow mean over ours, about (2.2, 1.75, 1.4)
const vec3 MD_BASE = vec3(0.154, 0.2, 0.028), MD_TIP = vec3(0.66, 0.665, 0.098);
// how much lighter the tips are than the blades' average colour: what a grazing view sees
const vec3 MD_TIP_LIFT = MD_TIP / mix(MD_BASE, MD_TIP, 0.33);
// a blade's colour at height share `tm` (0 base, 1 tip) with the straw patch `dry`: the one place the blades' green and straw are mixed (grass.vert.glsl and the canopy march)
vec3 meadowBladeCol(float tm, float dry) {
  return mix(mix(MD_BASE, MD_TIP, tm), mix(MD_BASE * vec3(2.0, 1.4, 1.7), MD_TIP * vec3(2.0, 1.15, 1.7), tm), 0.4 * dry);
}
// The blades' light averaged over their azimuths, the blades leaning by `bend` (meadowBend), for ground normal `up`, sun `sun`, direction to the eye `v`. As grass.vert.glsl has it: vN = normalize(mix(up, bladeNormal, 0.4)),
// the blade normal two-sided (the face turned to the eye) and tilted up 0.3 by the blades' own lean plus 0.45 per unit of the wind's (lean * t * 0.8 at the blade's middle), whichever way a face points.
float meadowSun(vec3 up, vec3 sun, vec3 v, vec2 bend) {
  vec3 t1 = normalize(cross(up, abs(up.z) < 0.9 ? vec3(0, 0, 1) : vec3(1, 0, 0))), t2 = cross(up, t1);
  float acc = 0.0;
  for (int i = 0; i < 6; i++) {
    float a = 1.0471976 * float(i);
    vec3 ring = cos(a) * t1 + sin(a) * t2;
    vec3 bn = normalize(ring + up * (0.3 + 0.45 * length(bend)));
    if (dot(bn, v) < 0.0) bn = -bn;
    acc += max(dot(normalize(mix(up, bn, 0.4)), sun), 0.0);
  }
  return acc / 6.0;
}
// How much of the meadow's blades are drawn as geometry at distance `d` (0 to 1): the share of blades kept, a law of the pixel's footprint there, not of metres. `f` is the footprint (the distance times the pixel's angle, times the governor's detail bias: a
// coarser tier sees the meadow as a coarser pixel would). Whole while a blade is wider than a pixel (the first 6 m at a 50 degree view), then it falls as the blades widen to keep the coverage (meadowCount), and each blade is gone when its own length
// no longer shows (bladeSeen: a blade is a line, seen by its length, not its width; the land counts a blade of the mean length): the land's material (the meadow's mean colour and roughness) is what the blades not drawn would have been. One function for the blades (grass.vert.glsl keeps a blade whose random rank is under it) and the land (land.frag.glsl).
// How many times the blades of the first density are drawn at distance `d` (grass.ts: D0): thin blades near the eye are more numerous so their coverage holds, 2.2 times out to 2 m, one by 7 m.
float grassDensity(float d) { return 1.0 + 2.2 * (1.0 - smoothstep(2.5, 8.0, d)); }
uniform float uGrassS, uGrassDetail; // the grass as drawn, 0 (none) to 1 (it eases in and out with the land's material); the governor's detail bias (1 as it is, more is coarser)
const float BLADE_PX = 6.0; // a blade is lost when its length spans this many pixels, whole at twice that (grass.ts's)
const float BLADE_MEAN = 0.55; // metres: a blade's mean length (grass.vert.glsl's H at the patches' mean), what the land counts
const float PX_REF = 0.00104; // radians a pixel spans at a 50 degree view on 900 pixels: where the thinning began (6 m) and its scale (5 m) were measured
float meadowCount(float d) { float f = d * uPx * uGrassDetail; return uGrassS / (1.0 + max(0.0, f - 6.0 * PX_REF) / (5.0 * PX_REF)); }
// how much of a blade `h` metres long at distance `d` shows: whole while it is 2 * BLADE_PX pixels long, gone at BLADE_PX
float bladeSeen(float h, float d) { return resolved(h / BLADE_PX, d * uPx * uGrassDetail); }
float meadowShare(float d) { return meadowCount(d) * bladeSeen(BLADE_MEAN, d); }
// the canopy's mean colour (measured: the march's own mean on a flat patch, seen at grazing to steep angles), what the march fades to and what a miss is, a little darker
const vec3 CANOPY_AVG = vec3(0.075, 0.1, 0.04);
// The canopy's inside, for the land where the blades are not all drawn (or between those that are): the view ray marched through a world-fixed field of thin blades (three to a 7 cm cell, each its own height under the patches' tall,
// its section a thin ribbon narrowing to nothing at its tip, so a ray meets a blade's side, never a top), leaning along a smooth field. A gap between near blades shows more blades lower and darker, never the earth.
// `xz` is where the ray meets the ground, `dir` the ray's direction (eye to ground), `up` the ground's normal, `pat` the patches, `bend` the wind's bend here (meadowBend), `res` how much of a blade's width the pixel resolves, `steps` the march's longest (the governor's tier; 0: the average).
// A blade is coloured by the hit's height over its own height, shaded by the canopy above; the footprint's average is `avg`, the deepest canopy. A ray that reaches the ground between the blades
// meets the earth (`earth`, the scene's soil: clods and a little straw litter, in the canopy's shade), but only looking nearly straight down (within about 20 to 40 degrees); at any other angle
// the blades hide it, so there the miss is the deepest canopy, as before. The march itself is resolved only a few metres from the eye, so the earth is seen only there.
vec3 meadowCanopy(vec2 xz, vec3 dir, vec3 up, vec3 pat, vec2 bend, float res, int steps, vec3 avg, vec3 earth) {
  if (steps <= 0 || res <= 0.0) return avg;
  float top = 0.62 * pat.z;
  float tPer = 1.0 / max(-dot(dir, up), 0.12); // ray length per metre of height over the plane
  vec2 lean = bend + (vec2(mdN(xz * 1.7 + 3.1), mdN(xz * 1.7 + 11.7)) - 0.5) * 0.9; // the lean field: how far a tip stands off its base, per metre of height at its square: the wind's bend (`bend`, meadowBend) and a static jitter
  float travel = length(dir.xz) * tPer * top; // the ray's horizontal run through the canopy: stepped by a fraction of the blade spacing
  int n = min(steps, 4 + int(travel / 0.01));
  float down = smoothstep(0.75, 0.95, -dot(dir, up)); // how straight down the eye looks
  vec3 ground = earth * (0.55 + 0.7 * mdN(xz * 40.0)) * (0.75 + 0.5 * mdN(xz * 9.0 + 4.1)); // clods of a couple of centimetres on lumps of ten
  ground = mix(ground, meadowBladeCol(0.2, 1.0) * 0.8, step(0.82, mdN(xz * 25.0 + 9.7)) * 0.7); // straw litter: old blades lying on the earth
  vec3 col = mix(avg * 0.8, ground * 0.5, down); // the canopy's shade on the earth
  for (int i = 0; i < 16; i++) {
    if (i >= n) break;
    float u = 1.0 - (float(i) + 0.5) / float(n); // height in the canopy (1 top, 0 ground)
    float h = top * u;
    vec2 q = xz - dir.xz * (h * tPer) - lean * (h * h / pat.z);
    vec2 c = floor(q / 0.07);
    bool hit = false;
    for (int j = 0; j < 3; j++) {
      vec2 o = c + float(j) * 13.7;
      vec4 r = vec4(mdH(o + 0.1), mdH(o + 7.7), mdH(o + 19.3), mdH(o + 41.9));
      float Hb = (0.22 + 0.4 * r.z) * pat.z, ub = h / Hb;
      if (ub >= 1.0) continue;
      float ang = 6.2831853 * r.w;
      vec2 d = q - (c + 0.15 + 0.7 * r.xy) * 0.07, face = vec2(cos(ang), sin(ang));
      float k = 1.0 - ub;
      vec2 e = vec2(dot(d, face) / (0.016 * k + 1e-4), dot(d, vec2(-face.y, face.x)) / (0.004 * k + 1e-4));
      if (dot(e, e) < 1.0) {
        vec3 g = meadowBladeCol(ub * ub, pat.y) * (0.75 + 0.45 * r.x);
        col = g * exp(-1.6 * (1.0 - u)); // the canopy's own shade above it
        hit = true;
        break;
      }
    }
    if (hit) break;
  }
  return mix(avg, col, res);
}
