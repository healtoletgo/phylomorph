// The land's colour: the first terrain page's TERRAIN_FS formulas (albedo, sun, cast shadow, cavity, sky/ground/horizon light, fill), reading the baked
// shade (normal x, z, shadow, cavity) of the finest level that covers the pixel, blended into the next near its edge. The ambient light is the sky's own (its cube's mips). Haze, fog and lightning: haze.glsl.
in vec2 vXZ;
in float vA;
in vec3 vP;
uniform vec2 uOrg;
uniform sampler2D uAmb; // the sky's light, 3x1 linear: sky, ground, horizon (from the sky cube's coarse mips)
uniform vec3 uMats[4]; // the scene's materials as linear albedo: soil, rock, snow, grass (materials.ts)
out vec4 o;

vec4 grab(int k, vec2 xz, float footprint) {
  return lv(k, (xz - uOrg) / EXT[k] + 0.5, max(0.0, log2(footprint * SRES[k] / EXT[k])));
}
// the material texture: x the relief (the slope variance of the bumps the level could not show, a fourth root), y the rock's coverage, z the snow's, w the grass's (soil the rest); mips average them.
// Blended between levels as the shade is
vec4 materialAt(int k, vec2 xz, float footprint, float m) {
  vec4 r = textureLod(uM, vec3((xz - uOrg) / EXT[k] + 0.5, float(k)), max(0.0, log2(footprint * MAT_RES / EXT[k])));
  if (k < NL - 1) {
    float w = smoothstep(0.3 * EXT[k], 0.45 * EXT[k], m);
    if (w > 0.0) r = mix(r, textureLod(uM, vec3((xz - uOrg) / EXT[k + 1] + 0.5, float(k + 1)), max(0.0, log2(footprint * MAT_RES / EXT[k + 1]))), w);
  }
  return r;
}
// the sun on ground whose bumps (slope variance `var`) are too small to draw: Oren-Nayar's diffuse (the bumps flatten the light: darker on the lit side of a low sun, brighter where the view looks
// back toward it) and the bumps' own shadow on each other, which grows as the sun nears the ground's plane. With no variance it is Lambert's max(n.l, 0), as before; the sun and the sky decide how much of it shows.
float lit(vec3 n, vec3 l, vec3 v, float var) {
  float ci = dot(n, l), cr = max(dot(n, v), 0.01);
  if (ci <= 0.0) return 0.0;
  if (var <= 1e-6) return ci;
  var = 0.4 * (1.0 - exp(-var / 0.4)); // soft ceiling: slopes past about 30 degrees (rms) are faces the geometry shows, and the model is for bumps
  float A = 1.0 - 0.5 * var / (var + 0.33), B = 0.45 * var / (var + 0.09);
  float si = sqrt(max(0.0, 1.0 - ci * ci)), sr = sqrt(max(0.0, 1.0 - cr * cr));
  float sinA = ci < cr ? si : sr, tanB = ci < cr ? sr / cr : si / max(ci, 0.01);
  vec3 lp = l - n * ci, vp = v - n * cr;
  float cosPhi = dot(lp, vp) / max(length(lp) * length(vp), 1e-4);
  float diff = ci * (A + B * max(cosPhi, 0.0) * sinA * tanB);
  float te = ci / max(si, 1e-3); // tan of the sun's height over the mean surface, against the bumps' slope
  float shadow = 0.4 * exp(-te * te / (var + 1e-3));
  return diff * (1.0 - shadow);
}
float vh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vtone(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(vh(i), vh(i + vec2(1, 0)), f.x), mix(vh(i + vec2(0, 1)), vh(i + vec2(1)), f.x), f.y); }
void main() {
  if (vA < 0.0) discard; // under the water's surface (lowered by the same curve): the water covers it
  float footprint = length(fwidth(vXZ));
  vec2 d = abs(vXZ - uOrg);
  float m = max(d.x, d.y);
  int k = NL - 1;
  for (int i = NL - 2; i >= 0; i--) if (m <= 0.45 * EXT[i]) k = i;
  vec4 s = grab(k, vXZ, footprint);
  if (k < NL - 1) {
    float w = smoothstep(0.3 * EXT[k], 0.45 * EXT[k], m);
    if (w > 0.0) s = mix(s, grab(k + 1, vXZ, footprint), w);
  }
  vec3 n = vec3(s.x, sqrt(max(0.0, 1.0 - s.x * s.x - s.y * s.y)), s.y);
  n = normalize(n);
  vec4 mt = materialAt(k, vXZ, footprint, m);
  float rel = 4.0 * mt.x * mt.x * mt.x * mt.x;
  vec3 cov = clamp(mt.yzw, 0.0, 1.0); cov /= max(1.0, cov.x + cov.y + cov.z);
  // a meadow is not one green: lush and dry patches of tens of metres (two greens and a straw tint), a little darker in the hollows, a fine grain of a few metres that the distance averages away
  float gl = vtone(vXZ * 0.031), gd = vtone(vXZ * 0.0113 + 7.3), gf = mix(vtone(vXZ * 0.35), 0.5, smoothstep(0.5, 3.0, footprint));
  vec3 gGreen = mix(uMats[3] * vec3(1.0, 1.05, 0.85), uMats[3] * vec3(0.8, 1.25, 0.75), smoothstep(0.3, 0.7, gl));
  vec3 grassTone = mix(gGreen, uMats[3] * vec3(2.0, 1.15, 1.7), 0.6 * smoothstep(0.62, 0.85, gd)) * (0.8 + 0.4 * gf) * (0.75 + 0.25 * clamp(s.w, 0.0, 1.0));
  // the grass's fine detail, each octave (4 cm to 1.5 m) shown only as far as the footprint resolves it: grain along the lean of the blades, dark gaps between them, lit tips; it averages out with distance
  float gr = 0.0;
  if (cov.z > 0.0) {
    // world-fixed, in the frame of the lean (one fixed direction: a frame that turned with place would swirl the noise): cells longer along the lean than across; each octave, 12 cm to 4 m, whole only where the footprint shows it
    vec2 wdir = vec2(0.825, 0.565), across = vec2(-wdir.y, wdir.x);
    vec2 q = vec2(dot(vXZ, across), dot(vXZ, wdir));
    vec2 gx = dFdx(vXZ), gy = dFdy(vXZ);
    float fa = abs(dot(gx, across)) + abs(dot(gy, across)), fw = abs(dot(gx, wdir)) + abs(dot(gy, wdir)); // the pixel's reach across and along the lean (anisotropic: a far meadow is still resolved across the view)
    for (int i = 0; i < 6; i++) {
      float size = 0.12 * pow(2.4, float(i));
      float rs = resolved(size, fa) * resolved(size * 2.5, fw);
      gr += (vtone(q / vec2(size, size * 2.5) + float(i) * 17.0) - 0.5) * rs * (0.5 + 0.2 * float(i));
    }
    gr /= 2.4;
    n = normalize(n + vec3(across.x, 0.0, across.y) * gr * 0.5 * cov.z);
  }
  grassTone *= (1.0 + 1.8 * gr) * vec3(0.9, 0.96, 1.08); // and the blades' aggregate, a little less red and gold than the colour alone // light and dark
  grassTone = mix(grassTone, grassTone * vec3(1.5, 1.4, 0.9), smoothstep(0.1, 0.35, gr) * 0.6); // lit tips
  vec3 alb = uMats[0] * (1.0 - cov.x - cov.y - cov.z) + uMats[1] * cov.x + uMats[2] * cov.y + grassTone * cov.z; // what the ground is: coverage times the scene's colours
  float sun = lit(n, uSun, normalize(-vP), rel) * s.z, cav = s.w;
  float sky = 0.5 + 0.5 * n.y, skyAO = 0.75 + 0.35 * cav;
  vec3 fillDir = normalize(vec3(-uSun.x, 0.4, -uSun.z));
  float fill = max(dot(n, fillDir), 0.0);
  vec3 uSkyCol = texelFetch(uAmb, ivec2(0, 0), 0).rgb, uGndCol = texelFetch(uAmb, ivec2(1, 0), 0).rgb, uHorCol = texelFetch(uAmb, ivec2(2, 0), 0).rgb;
  vec3 col = alb * (uSunCol * 2.4 * sun + mix(uGndCol, uSkyCol, sky) * 0.9 * skyAO + uHorCol * 0.45 * fill) * (0.85 + 0.25 * cav);
  col = weathered(col, vP, alb * FLASH * flashOf() * 4.0 * (0.4 + 0.6 * n.y)); // a flash lights the land
  o = vec4(pow(col, vec3(1.0 / 2.2)), 1.0);
}
