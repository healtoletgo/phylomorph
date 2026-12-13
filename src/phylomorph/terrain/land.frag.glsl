// The land's colour: the first terrain page's TERRAIN_FS formulas (albedo, sun, cast shadow, cavity, sky/ground/horizon light, fill), reading the baked
// shade (normal x, z, shadow, cavity) of the finest level that covers the pixel, blended into the next near its edge. The ambient light is the sky's own (its cube's mips). Haze, fog and lightning: haze.glsl.
in vec2 vXZ;
in float vA;
in vec3 vP;
uniform vec2 uOrg;
uniform vec3 uMats[4]; // the scene's materials as linear albedo: soil, rock, snow, grass (materials.ts)
out vec4 o;
uniform float uBelow; // how far below the sea's level the land is still drawn, metres (0 in the water's mirror: no bed there)

vec4 grab(int k, vec2 xz, float fp) {
  return lv(k, (xz - uOrg) / EXT[k] + 0.5, max(0.0, log2(fp * SRES[k] / EXT[k])));
}
// the material texture: x the relief (the slope variance of the bumps the level could not show, a fourth root), y the rock's coverage, z the snow's, w the grass's (soil the rest); mips average them.
// Blended between levels as the shade is
vec4 materialAt(int k, vec2 xz, float fp, float m) {
  vec4 r = textureLod(uM, vec3((xz - uOrg) / EXT[k] + 0.5, float(k)), max(0.0, log2(fp * MAT_RES / EXT[k])));
  if (k < NL - 1) {
    float w = smoothstep(0.3 * EXT[k], 0.45 * EXT[k], m);
    if (w > 0.0) r = mix(r, textureLod(uM, vec3((xz - uOrg) / EXT[k + 1] + 0.5, float(k + 1)), max(0.0, log2(fp * MAT_RES / EXT[k + 1]))), w);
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
  if (vA < uBelow) discard; // under the water's surface (lowered by the same curve): the water covers it (a hand's breadth below the sea still shows: the water's surface falls and rises by about that, and a gap must not open under it)
  float fp = footprint(vXZ); // the pixel's footprint on the ground (footprint.glsl)
  vec2 d = abs(vXZ - uOrg);
  float m = max(d.x, d.y);
  int k = NL - 1;
  for (int i = NL - 2; i >= 0; i--) if (m <= 0.45 * EXT[i]) k = i;
  vec4 s = grab(k, vXZ, fp);
  if (k < NL - 1) {
    float w = smoothstep(0.3 * EXT[k], 0.45 * EXT[k], m);
    if (w > 0.0) s = mix(s, grab(k + 1, vXZ, fp), w);
  }
  vec3 n = vec3(s.x, sqrt(max(0.0, 1.0 - s.x * s.x - s.y * s.y)), s.y);
  n = normalize(n);
  vec4 mt = materialAt(k, vXZ, fp, m);
  float rel = 4.0 * mt.x * mt.x * mt.x * mt.x;
  // the land's bands finer than the level's texel, at any distance: the world holds them down to what a pixel at the maximum zoom could ask here, and this pixel filters them by its own footprint
  // (tailAt, mesh.ts); a texel of the level is where they begin, and what they show is no longer roughness
  {
    float texel = EXT[k] / SRES[k];
    if (k < NL - 1) texel = mix(texel, EXT[k + 1] / SRES[k + 1], smoothstep(0.3 * EXT[k], 0.45 * EXT[k], m));
    if (fp < 2.0 * texel) {
      float pxNow = length(fwidth(vP)) / max(length(vP), 1e-3);
      float finest = min(fp, fp * PX_MAX / max(pxNow, 1e-9));
      float dr;
      vec3 t = tailAt(vXZ, fp, finest, texel, dr);
      n = normalize(vec3(n.x - t.y * n.y, n.y, n.z - t.z * n.y));
      rel = max(rel + dr, 0.0);
    }
  }
  vec3 cov = clamp(mt.yzw, 0.0, 1.0); cov /= max(1.0, cov.x + cov.y + cov.z);
  // a meadow is not one green: lush and dry patches of tens of metres (two greens and a straw tint), a little darker in the hollows, a fine grain of a few metres that the distance averages away
  float gf = meadowGrain(vXZ, fp);
  vec3 pat = meadowPatch(vXZ);
  vec3 grassTone = meadowTone(pat, uMats[3]) * (0.9 + 0.2 * gf) * (0.75 + 0.25 * clamp(s.w, 0.0, 1.0));
  vec3 vv = normalize(-vP);
  vec2 bend = vec2(0.0); // the wind's bend of the blades here (meadow.glsl), as the blades and the canopy have it; set where there is grass
  float nv = clamp(dot(normalize(n), vv), 0.0, 1.0); // how much ground the view can see between the blades: grazing hides the gaps
  float trans = 0.0;
  vec3 floorCol = CANOPY_AVG; // below the blades: the canopy's inside (meadow.glsl), never the earth
  float open = 1.0 - meadowShare(length(vP)); // the share of the blades not drawn as geometry here: the material is what they would have been, and below the drawn ones it is the dark ground between them
  if (cov.z > 0.0) {
    bend = meadowBend(vXZ, fwidth(vXZ));
    // tussocks: the gradient (both axes) of two isotropic bump octaves, 1.5 m and 4 m, each shown only as far as the footprint resolves it: hummocks with a lit and a shaded side
    vec2 tg = vec2(0.0);
    for (int i = 0; i < 2; i++) {
      float size = i == 0 ? 1.5 : 4.0, e = 0.25 * size;
      vec2 q = vXZ / size + float(i) * 31.0;
      vec2 g = vec2(vtone(q + vec2(0.25, 0)) - vtone(q - vec2(0.25, 0)), vtone(q + vec2(0, 0.25)) - vtone(q - vec2(0, 0.25))) / (2.0 * e);
      tg += g * resolved(size, fp) * size * (i == 0 ? 0.7 : 1.0);
    }
    n = normalize(n - vec3(tg.x, 0.0, tg.y) * 0.4 * cov.z);
    // the grass's fine detail, each octave (12 cm to 12 m) shown only as far as the footprint resolves it: isotropic cells (a flat texture stretched at a grazing view would smear); it averages out with distance
    float gr = 0.0;
    for (int i = 0; i < 6; i++) {
      float size = 0.12 * pow(2.4, float(i));
      gr += (vtone(vXZ / size + float(i) * 17.0) - 0.5) * resolved(size, fp) * (i >= 3 ? 0.2 : 0.5 + 0.2 * float(i)); // the mid octaves (1 to 10 m) are quiet: a fine low-contrast texture, not mottling
    }
    gr /= 2.4;
    if (gr < 0.0) gr *= mix(0.2, 1.0, nv * nv); // dark gaps show only where the view looks down into them
    grassTone *= max(0.7, 1.0 + 1.4 * gr) * vec3(0.9, 0.96, 1.08); // and the blades' aggregate, a little less red and gold than the colour alone
    grassTone = mix(grassTone, grassTone * vec3(1.3, 1.3, 1.0), smoothstep(0.1, 0.35, gr) * 0.5); // lit tips
    float nvb = clamp(nv - 0.35 * dot(vec3(bend.x, 0.0, bend.y), vv), 0.0, 1.0); // blades bent toward the eye show their tips more, bent away less
    // a gust is seen in the colour, as in the blades: pressed over, a patch shows the blades' long, pale sides; standing up in a lull, more of the dark canopy between them. `pg` is the gust
    // read back from the bend (meadowBend: uWind * (0.2 + 1.2 * gust)), -1 (lull) to 1 (gust), strongest at a grazing view, where the blades' sides fill the view
    float pg = uWind > 0.01 ? clamp((length(bend) / uWind - 0.8) / 0.6, -1.0, 1.0) * smoothstep(0.05, 0.4, uWind) * (0.4 + 0.6 * (1.0 - nv)) : 0.0;
    grassTone *= mix(vec3(1.0), MD_TIP_LIFT, clamp(0.4 * pow(1.0 - nvb, 2.0) + 0.5 * max(pg, 0.0), 0.0, 1.0)); // a grazing view sees the upper blades: the tip colour (meadow.glsl), and more of it in a gust
    grassTone *= 1.0 + 0.25 * max(pg, 0.0) - 0.3 * max(-pg, 0.0);
    int msteps = int(mix(0.0, 16.0, smoothstep(0.35, 0.9, uGrassS)) + 0.5);
    floorCol = meadowCanopy(vXZ, normalize(vP), n, pat, bend, resolved(0.015, fp), msteps, CANOPY_AVG, uMats[0]);
    trans = 0.5 * pow(max(dot(-vv, uSun), 0.0), 3.0) * (1.0 - nv) * cov.z * open; // the sun through the blades, toward the eye, as the blades have it
  }
  vec3 alb = uMats[0] * (1.0 - cov.x - cov.y - cov.z) + uMats[1] * cov.x + uMats[2] * cov.y + mix(floorCol, grassTone, open) * cov.z; // what the ground is: coverage times the scene's colours
  // the wet bank: the soil just above the water line is dark and a little browner with the water in it, to a height that wanders along the bank (a few to thirty centimetres, higher where the water laps)
  if (vA < 0.5) {
    float wetH = 0.06 + 0.26 * windN(vXZ * 1.7 + 5.5) + 0.06 * windN(vXZ * 6.3);
    float wet = 1.0 - smoothstep(0.0, wetH, vA);
    alb *= mix(vec3(1.0), vec3(0.50, 0.46, 0.42), wet);
  }
  float sunGround = lit(n, uSun, vv, rel);
  if (cov.z > 0.0) sunGround = mix(sunGround, meadowSun(n, uSun, vv, bend) * 1.25, cov.z); // the grass is the blades, lit as the blades are, averaged over their azimuths
  float sun = (sunGround * s.z + trans * s.z) * cloudSun(vec3(vXZ.x, uEyeY + vP.y, vXZ.y)), cav = s.w; // and the sun the clouds let through
  float sky = 0.5 + 0.5 * n.y, skyAO = 0.75 + 0.35 * cav;
  vec3 fillDir = normalize(vec3(-uSun.x, 0.4, -uSun.z));
  float fill = max(dot(n, fillDir), 0.0);
  vec3 uSkyCol = texelFetch(uAmb, ivec2(0, 0), 0).rgb, uGndCol = texelFetch(uAmb, ivec2(1, 0), 0).rgb, uHorCol = texelFetch(uAmb, ivec2(2, 0), 0).rgb;
  vec3 col = alb * (uSunCol * 2.4 * sun + mix(uGndCol, uSkyCol, sky) * 0.9 * skyAO + uHorCol * 0.45 * fill) * (0.85 + 0.25 * cav);
  col = weathered(col, vP, alb * FLASH * flashOf() * 4.0 * (0.4 + 0.6 * n.y)); // a flash lights the land
  o = vec4(pow(col, vec3(1.0 / 2.2)), 1.0);
}
