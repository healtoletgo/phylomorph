// The sea's colour: the first terrain page's WATER_FS (itself the library's sea): swell and chop slopes at world positions, the reflection of the sky, Fresnel against
// the water's own dark green-blue, the key light's image, whitecaps. The reflection is a lookup of the sky cube at the ripple-bent reflected ray (no mirror camera);
// the stars are added per pixel at that ray by `stars` below: the sky's one star function.
// Changed from the first terrain page: no planar mirror (the cube, plus the stars), haze and lightning as the land (haze.glsl).
in vec2 vXZ;
in float vA;
in vec3 vP;
uniform sampler2D uStars; // the sky's stars as drawn this frame, at its target's pixels
uniform vec4 uStarCam; // that target's camera: yaw, pitch, fov, aspect
out vec4 o;

vec2 waveSlope(vec2 p, vec2 k, float a, float w, float t) { return a * k * cos(dot(k, p) - w * t); }
float hash21w(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoiseW(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash21w(i), hash21w(i + vec2(1, 0)), f.x), mix(hash21w(i + vec2(0, 1)), hash21w(i + vec2(1, 1)), f.x), f.y); }

// the stars of the sea: the sky's own star function (sky/stars.glsl) at the reflected ray, so a reflection shows what the sky does (the Milky Way and the finer layers too); rd is the sky's direction (+Z north)
vec3 stars(vec3 rd, float pxAng) {
  float gloom = clamp(max(uRain, uWind * 0.7), 0.0, 1.0);
  float gate = uStarF * clamp(1.0 - uCover * 1.4, 0.0, 1.0) * (1.0 - gloom);
  if (gate <= 0.0) return vec3(0.0);
  float h = clamp(asin(clamp(rd.y, -1.0, 1.0)) / (PI * 0.5), 0.0, 1.0);
  // the stars at the reflected ray's place on the screen (nothing where that is off it)
  float cy = cos(uStarCam.x), sy = sin(uStarCam.x);
  vec3 q = vec3(rd.x * cy - rd.z * sy, rd.y, rd.x * sy + rd.z * cy);
  float cp = cos(uStarCam.y), sp = sin(uStarCam.y);
  q = vec3(q.x, q.y * cp - q.z * sp, q.y * sp + q.z * cp);
  float tn = tan(uStarCam.z * 0.5);
  vec2 uv = q.z > 1e-3 ? vec2(q.x / (q.z * tn * uStarCam.w), q.y / (q.z * tn)) * 0.5 + 0.5 : vec2(-1.0);
  vec3 real = all(greaterThanEqual(uv, vec2(0.0))) && all(lessThanEqual(uv, vec2(1.0))) ? textureLod(uStars, uv, 0.0).rgb : vec3(0.0);
  float wide, mwGate;
  return starLight(rd, real, h, gate, uBortle, uMilkyWay, uT, pxAng, true, wide, mwGate);
}

// Capillary ripples: two octaves of value noise stretched across the wind, drifting downwind; the slope by differences. Each octave is shown only as far as the pixel's footprint (metres) resolves it
vec2 ripples(vec2 p, float t, vec2 wdir, vec2 wperp, float fpm, float amp, out float lost) {
  vec2 s = vec2(0.0);
  lost = 0.0;
  for (int o = 0; o < 2; o++) {
    float size = o == 0 ? 0.9 : 0.4, sp = 0.25 + 0.5 * uWind;
    vec2 st = vec2(size * 1.8, size);
    vec2 q = vec2(dot(p, wdir) - sp * t, dot(p, wperp)) / st + float(o) * 13.7;
    const float e = 0.3;
    float ga = (vnoiseW(q + vec2(e, 0)) - vnoiseW(q - vec2(e, 0))) / (2.0 * e * st.x);
    float gc = (vnoiseW(q + vec2(0, e)) - vnoiseW(q - vec2(0, e))) / (2.0 * e * st.y);
    float shown = 1.0 - smoothstep(0.3, 0.9, fpm / size), w = o == 0 ? 1.0 : 0.7;
    s += (wdir * ga + wperp * gc) * size * shown * w;
    lost += 0.12 * w * w * (1.0 - shown * shown); // about the octave's slope variance (its rms slope is about 0.35 of its amplitude), less what the pixel resolves
  }
  lost *= amp * amp;
  return s * amp;
}

// the surface's slope at world place p (m): the swell, the wind's waves (waves.glsl: 5 cm to a few metres, as far as the pixel resolves them) and the ripples at `pr`; `crest` is the waves' foam signal,
// `lost` the slope variance the pixel cannot resolve (it roughens the reflection)
vec2 surf(vec2 p, vec2 pr, float t, float dist, float fpm, float U, float rippleAmp, vec2 wdir, vec2 wperp, out float crest, out float lost) {
  const float EYEH = 1.6;
  vec2 wp = p / EYEH, slope = vec2(0.0);
  float calm = smoothstep(0.0, 0.12, uWind); // the swell is the wind's: still air, a mirror (rain's drops roughen it below)
  float sw = 0.4 * (1.0 - smoothstep(200.0, 600.0, dist)) * calm;
  slope += waveSlope(wp, wdir * 0.157, 0.60 * sw, 0.9802, t);
  slope += waveSlope(wp, (wdir * 0.94 + wperp * 0.34) * 0.233, 0.30 * sw, 1.1996, t);
  slope += waveSlope(wp, (wdir * 0.88 - wperp * 0.48) * 0.105, 0.50 * sw, 0.8008, t);
  slope += windWaves(p, t, U, fpm, lost, crest).xy;
  if (rippleAmp > 0.0) {
    float rl;
    slope += ripples(pr, t, wdir, wperp, fpm, rippleAmp, rl) * (1.0 - smoothstep(60.0, 160.0, dist));
    lost += rl;
  }
  return slope;
}

float fleckNoise(vec2 fp, vec2 wdir, vec2 wperp, float stretch) {
  const float FLECK = 5.0;
  vec2 fq = vec2(dot(fp, wdir) / stretch, dot(fp, wperp)) * FLECK + 3.7;
  return vnoiseW(fq) * 0.62 + vnoiseW(fq * 2.9 + 11.3) * 0.38;
}

void main() {
  vec3 v = normalize(-vP); // toward the eye
  vec3 rd = -v;
  const float EYEH = 1.6; // the library's unit: the eye's height in metres
  vec2 wp = vXZ / EYEH;
  float dist = length(vP) / EYEH;
  float t = uT;
  float fpm = length(fwidth(vXZ)); // the pixel's footprint on the water, metres
  vec2 wdir = WIND_DIR; // the scene's wind (wind.glsl): the way the clouds drift
  float gust = windGust(vXZ, fwidth(vXZ)); // the same gusts the meadow shows as sheen: cat's paws, patches of rougher water running downwind
  float gk = 1.0 + 1.6 * (gust - 0.5) * smoothstep(0.0, 0.3, uWind);
  vec2 wperp = vec2(-wdir.y, wdir.x);

  // the bank: how deep the water is here (the land's height under it, from the vertices: vA), the bank's direction (the land's gradient in the world) and the distance to it
  float depth = max(-vA, 0.0);
  vec2 ga = dFdx(vXZ), gb = dFdy(vXZ);
  float det = ga.x * gb.y - ga.y * gb.x;
  vec2 gv = vec2(dFdx(vA), dFdy(vA));
  vec2 grad = abs(det) > 1e-9 ? vec2(gb.y * gv.x - ga.y * gv.y, -gb.x * gv.x + ga.x * gv.y) / det : vec2(0.0);
  float gl = length(grad);
  vec2 nb = gl > 1e-4 ? grad / gl : vec2(1.0, 0.0); // toward the bank (uphill)
  float sdist = depth / max(gl, 0.08); // the distance from the bank, metres (by the bed's slope under the water)
  float bank = exp(-sdist / 6.0) * smoothstep(0.03, 0.12, gl) * (1.0 - smoothstep(80.0, 200.0, dist));

  // the wind's roughness and the current
  float windy = smoothstep(0.0, 0.25, uWind);
  float U = seaSpeed(gust); // the wind's speed here, m/s: the waves' spectrum (waves.glsl)
  float catspaw = 0.15 + 0.85 * smoothstep(0.3, 0.75, gust); // the gusts' patches are rough, the lulls between them nearly smooth
  float rippleAmp = 0.22 * max(windy * catspaw, 0.5 * uRain);
  vec2 fv = uCurrent > 0.0 ? flowAt(vXZ) : vec2(0.0);
  float fl = length(fv);
  fv *= mix(0.2, 1.0, smoothstep(0.0, 8.0, sdist)); // the bank holds the water back
  float shed = bank * smoothstep(0.0, 0.6, fl); // eddies and the bank's wake grow with the current
  float into = fl > 0.0 ? max(dot(fv / max(fl, 1e-4), nb), 0.0) : 0.0; // where it runs onto the bank
  rippleAmp *= 1.0 + 1.5 * shed + 2.0 * shed * into;
  rippleAmp = max(rippleAmp, 0.03 * smoothstep(0.0, 0.5, fl)); // a current alone ruffles the water a little

  float crest = 0.0, crestB = 0.0, lost = 0.0, lostB = 0.0;
  vec2 slope;
  float wA = 1.0, wB = 0.0; // the two phases of the flow map (a pattern carried by a field that changes with place stretches, so it is carried a short way, twice, half a period apart, and faded across the reset)
  const float PERIOD = 3.0;
  float eddy = 6.2832 * vnoiseW(vXZ * 0.15 + t * 0.07);
  vec2 boil = shed * 0.9 * vec2(cos(eddy), sin(eddy)); // the eddy's slow turning of the ripples near the bank
  vec2 offA = vec2(0.0), offB = vec2(0.0);
  if (fl > 0.0) {
    float ph0 = fract(t / PERIOD), ph1 = fract(t / PERIOD + 0.5);
    wA = 1.0 - abs(2.0 * ph0 - 1.0);
    wB = 1.0 - wA;
    offA = fv * PERIOD * ph0;
    offB = fv * PERIOD * ph1;
    slope = surf(vXZ - offA, vXZ - offA + boil, t, dist, fpm, U, rippleAmp, wdir, wperp, crest, lost);
    vec2 slopeB = surf(vXZ - offB, vXZ - offB + boil, t, dist, fpm, U, rippleAmp, wdir, wperp, crestB, lostB);
    float norm = inversesqrt(wA * wA + wB * wB); // two unrelated patterns blended: restore the contrast the blend takes
    slope = (slope * wA + slopeB * wB) * norm;
    crest = (crest * wA + crestB * wB) * norm;
    lost = (lost * wA * wA + lostB * wB * wB) * norm * norm; // variances of unrelated patterns blended add
  } else {
    slope = surf(vXZ, vXZ + boil, t, dist, fpm, U, rippleAmp, wdir, wperp, crest, lost);
  }

  // waves reflected from the bank: standing ripples along it (waves running onto it come back, and the two cross), the stronger the more the wind blows onto the bank
  if (bank > 0.0) {
    float waves = max(windy * (0.4 + 0.6 * gust), 0.6 * uRain) * (0.35 + 0.65 * max(dot(wdir, nb), 0.0));
    float along = vnoiseW(vec2(dot(vXZ, vec2(-nb.y, nb.x)) * 0.3, t * 0.1)); // the reflection is uneven along the bank
    float standing = 0.10 * sin(4.83 * sdist) * cos(6.9 * t) + 0.06 * sin(11.4 * sdist + 1.3) * cos(10.6 * t); // 1.3 m and 0.55 m waves
    slope += nb * standing * waves * bank * (0.4 + 1.2 * along);
  }

  vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y));
  vec3 r = reflect(rd, n);
  r.y = max(r.y, 0.01);
  vec3 rl = vec3(r.x, r.y, -r.z); // the land's -Z is the library's +Z
  // what the pixel cannot see of the waves (`lost`, a slope variance) spreads its reflection: the reflected ray's angular spread (about twice the slope's, less at a grazing view),
  // read as the sky cube's mip (a texel of the 128 px face is 0.0123 rad) and as the width of the sun's lobe; far water goes to a soft sheen, not a shimmer
  float angSd = 2.0 * sqrt(lost) * (0.35 + 0.65 * v.y);
  float lod = clamp(log2(max(angSd * 2.0 / 0.01227, 1.0)), 0.0, 5.0);
  vec3 mir = pow(textureLod(uCube, rl, lod).rgb, vec3(2.2)) + stars(rl, max(uPx, angSd));
  float cs = cloudSun(vec3(vXZ.x, uEyeY + vP.y, vXZ.y)); // the sun the clouds let through here
  if (uSunVis > 0.0) { // the key light's image: a lobe as wide as the sun's disc and the roughness together, scattered into a path by the slopes
    float ang = acos(clamp(dot(r, uSun), -1.0, 1.0));
    const float S0 = 1.0 / 18000.0; // the disc's own lobe: exp(-ang^2 9000)
    float ss = S0 + angSd * angSd;
    float core = clamp(2.2 * (S0 / ss) * exp(-ang * ang / (2.0 * ss)), 0.0, 1.0);
    mir += uSunCol * (core * 1.2 + exp(-ang * 4.0) * 0.05) * uSunVis * cs;
  }
  float cosT = clamp(dot(v, n), 0.0, 1.0);
  float f1 = 1.0 - cosT, f2 = f1 * f1;
  float fres = 0.02 + (0.98 - 0.4 * clamp(3.0 * angSd, 0.0, 1.0)) * f2 * f2 * f1; // rougher water reflects a little less at the grazing angle (shadowing)
  // The water's light: Beer-Lambert per channel. a (1/m) at red, green and blue (about 630, 550, 460 nm): pure water's absorption (Pope and Fry 1997: 0.30, 0.0565, 0.0105; 600 nm 0.222, 650 nm 0.340)
  // plus the dissolved and suspended matter of a clear meadow river (0.02, 0.03, 0.05, taking the blue first), and bb (1/m) the backscatter of its sediment, which gives the green-turquoise body.
  // Seen from above, an optically deep water returns R = 0.33 bb / (a + bb) of the light (Gordon), here as a reflectance of the light that falls on it (the sun the clouds let through, and the sky).
  vec3 skyAmb = texelFetch(uAmb, ivec2(0, 0), 0).rgb;
  vec3 wa = vec3(0.32, 0.085, 0.060) + 0.35 * clamp(uRain * 1.2, 0.0, 0.8); // rain stirs the river up
  vec3 bb = vec3(0.010, 0.017, 0.012);
  vec3 rinf = 0.33 * bb / (wa + bb);
  rinf = mix(rinf, vec3(0.040, 0.045, 0.042), clamp(uRain * 1.2, 0.0, 0.8));
  vec3 eSun = uSunCol * 2.4 * max(uSun.y, 0.0) * cs * 0.7;
  vec3 eAll = eSun + skyAmb * 0.9;
  // looking toward the sun through a wave's crest the light comes through it: the scatter brightens and turns green (the crests facing the light)
  float lit = clamp(crest, 0.0, 1.0) * pow(max(dot(rd, uSun), 0.0), 3.0) * uSunVis * cs;
  vec3 deepCol = rinf * (eAll + eSun * 2.5 * lit * vec3(0.5, 1.3, 1.0));
  // below the surface: the bed (soil and stones, seen through the ripples), dimmed by the water along the light's path, and the water's own scatter over it, growing with depth:
  // shallow water is clear and shows the bed, deep water is its colour
  vec3 below = deepCol;
  if (depth < 12.0) {
    vec2 bent = slope * depth * 0.4;
    bent *= min(1.0, 0.08 * depth / max(length(bent), 1e-4)); // never a long way: the bed's texture is cells, and a steep ripple would tear it
    vec2 bp = vXZ + bent - v.xz / max(v.y, 0.15) * depth * 0.75; // where the bed is seen: through a surface bent by the ripples, along the slant of the view
    float stones = vnoiseW(bp * 1.7) * 0.6 + vnoiseW(bp * 6.0 + 4.1) * 0.4;
    vec3 alb = mix(vec3(0.11, 0.085, 0.060), vec3(0.30, 0.26, 0.22), smoothstep(0.35, 0.7, stones));
    float caustic = 0.55 + 1.1 * pow(vnoiseW(bp * 2.6 + vec2(t * 0.35, -t * 0.2)) * vnoiseW(bp * 3.9 - vec2(t * 0.25, t * 0.3)) * 2.0, 2.0);
    vec3 bedLit = alb * (eSun * caustic + skyAmb * 0.9);
    float cr = sqrt(max(1.0 - (1.0 - cosT * cosT) / 1.78, 0.05)); // the refracted ray's cosine (water's index 1.33)
    float path = depth * (1.0 / cr + 1.0); // down to the bed and back up
    below = bedLit * exp(-wa * path) + deepCol * (1.0 - exp(-(wa + bb) * path));
  }
  vec3 lin = mix(below, mir, fres);
  float cov = min(3.84e-6 * pow(33.0 * pow(max(uWind, 0.0), 1.25), 3.41) * gk, 0.45);
  if (cov > 0.0005) {
    const float FLECK = 5.0;
    float stretch = mix(1.6, 8.0, smoothstep(0.6, 0.95, uWind));
    vec2 fp = wp - wdir * (t * 0.6);
    float fn = fleckNoise(fp - offA / EYEH, wdir, wperp, stretch) * wA + (wB > 0.0 ? fleckNoise(fp - offB / EYEH, wdir, wperp, stretch) * wB : 0.0);
    float body = 0.5 * crest + (fn - 0.5);
    float th = 0.625 - 0.88 * pow(cov, 0.3);
    float cap = smoothstep(th, th + 0.25, body) * (0.7 + 0.3 * smoothstep(th, th + 0.4, body));
    float spread = smoothstep(0.02, 0.3, cov);
    float strand = 1.0 - smoothstep(0.0, 0.02 + 0.06 * cov, abs(fn - 0.5));
    float fleck = max(cap, strand * smoothstep(th - 0.1 - 0.4 * spread, th - 0.05, body) * (0.25 + 0.35 * spread));
    float fpx = dist * uPx / max(-rd.y, 0.02) * EYEH * FLECK;
    float foam = mix(fleck, clamp(cov * (1.0 + 1.5 * crest), 0.0, 1.0), smoothstep(0.35, 1.4, fpx));
    vec3 foamCol = mix(vec3(0.10, 0.11, 0.13), vec3(0.90, 0.92, 0.94), uDay);
    foamCol = mix(foamCol, vec3(0.42, 0.45, 0.49) * (0.25 + 0.75 * uDay), 0.5 * uRain);
    lin = mix(lin, foamCol, foam);
  }
  lin = weathered(lin, vP, texelFetch(uAmb, ivec2(0, 0), 0).rgb * FLASH * flashOf() * 0.3); // a flash lights the water
  o = vec4(pow(lin, vec3(1.0 / 2.2)), 1.0);
}
