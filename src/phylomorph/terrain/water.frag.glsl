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
float hash21w(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); } // (Hoskins: no lattice in the noise at any distance from the origin)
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

// Capillary ripples: octaves of value noise stretched across the wind, drifting downwind; the slope by differences. Each octave is shown only as far as the pixel's footprint (metres) resolves it,
// and an octave that is not shown costs nothing (far water makes none of them)
vec2 ripples(vec2 p, float t, vec2 wdir, vec2 wperp, float fpm, float amp, out float lost) {
  vec2 s = vec2(0.0);
  lost = 0.0;
  for (int o = 0; o < 2; o++) {
    float size = o == 0 ? 0.9 : 0.4, w = o == 0 ? 1.0 : 0.7;
    float shown = 1.0 - smoothstep(0.3, 0.9, fpm / size);
    lost += 0.12 * w * w * (1.0 - shown * shown); // about the octave's slope variance (its rms slope is about 0.35 of its amplitude), less what the pixel resolves
    if (shown <= 0.0) continue;
    float sp = 0.25 + 0.5 * uWind;
    vec2 st = vec2(size * 1.8, size);
    vec2 q = vec2(dot(p, wdir) - sp * t, dot(p, wperp)) / st + float(o) * 13.7;
    const float e = 0.3;
    float ga = (vnoiseW(q + vec2(e, 0)) - vnoiseW(q - vec2(e, 0))) / (2.0 * e * st.x);
    float gc = (vnoiseW(q + vec2(0, e)) - vnoiseW(q - vec2(0, e))) / (2.0 * e * st.y);
    s += (wdir * ga + wperp * gc) * size * shown * w;
  }
  lost *= amp * amp;
  return s * amp;
}

// The second scale of detail: fine ripples (17 cm) the current carries at their own pace and in their own two phases (so they do not move in step with the larger water), as strong as the current is fast.
// Only near the eye (a pixel must see them), and only with the knob's better half
vec2 fineRipples(vec2 xz, vec2 fv, float t, float fpm, float amp, vec2 wdir, vec2 wperp) {
  float shown = 1.0 - smoothstep(0.3, 0.9, fpm / 0.17);
  if (shown <= 0.0 || amp <= 0.0) return vec2(0.0);
  const float P2 = 2.1;
  float c = t / P2 + 0.37 * windN(xz * 0.05 + 9.1);
  float c0 = floor(c), c1 = floor(c + 0.5), ph0 = c - c0, ph1 = fract(c + 0.5);
  float wA = 1.0 - abs(2.0 * ph0 - 1.0), wB = 1.0 - wA;
  vec2 pA = xz - 1.3 * fv * P2 * ph0 + 3.0 * vec2(fract(sin(c0 * 91.7) * 4375.5), fract(sin(c0 * 17.3) * 2463.6));
  vec2 pB = xz - 1.3 * fv * P2 * ph1 + 3.0 * vec2(fract(sin(c1 * 91.7 + 2.0) * 4375.5), fract(sin(c1 * 17.3 + 2.0) * 2463.6));
  vec2 st = vec2(0.17 * 1.8, 0.17);
  const float e = 0.3;
  vec2 sl = vec2(0.0);
  for (int k = 0; k < 2; k++) {
    vec2 p = k == 0 ? pA : pB;
    vec2 q = vec2(dot(p, wdir) - 0.3 * t, dot(p, wperp)) / st + 5.3;
    float ga = (vnoiseW(q + vec2(e, 0)) - vnoiseW(q - vec2(e, 0))) / (2.0 * e * st.x);
    float gc = (vnoiseW(q + vec2(0, e)) - vnoiseW(q - vec2(0, e))) / (2.0 * e * st.y);
    sl += (wdir * ga + wperp * gc) * (k == 0 ? wA : wB);
  }
  return sl * inversesqrt(wA * wA + wB * wB) * 0.17 * shown * amp;
}

// the surface's slope at world place p (m): the swell, the wind's waves (waves.glsl: 5 cm to a few metres, as far as the pixel resolves them) and the ripples at `pr`; `crest` is the waves' foam signal,
// `lost` the slope variance the pixel cannot resolve (it roughens the reflection)
vec2 surf(vec2 p, vec2 pr, float t, float dist, vec2 fx, vec2 fy, int drop, float fpm, float U, float rippleAmp, vec2 wdir, vec2 wperp, out float crest, out float lost) {
  const float EYEH = 1.6;
  vec2 wp = p / EYEH, slope = vec2(0.0);
  float calm = smoothstep(0.0, 0.12, uWind); // the swell is the wind's: still air, a mirror (rain's drops roughen it below)
  float sw = 0.4 * (1.0 - smoothstep(200.0, 600.0, dist)) * calm;
  if (sw > 0.0) {
    slope += waveSlope(wp, wdir * 0.157, 0.60 * sw, 0.9802, t);
    slope += waveSlope(wp, (wdir * 0.94 + wperp * 0.34) * 0.233, 0.30 * sw, 1.1996, t);
    slope += waveSlope(wp, (wdir * 0.88 - wperp * 0.48) * 0.105, 0.50 * sw, 0.8008, t);
  }
  slope += windWaves(p, t, U, fx, fy, drop, lost, crest).xy;
  if (rippleAmp > 0.0 && dist < 160.0) {
    float rl;
    slope += ripples(pr, t, wdir, wperp, fpm, rippleAmp, rl) * (1.0 - smoothstep(60.0, 160.0, dist));
    lost += rl;
  }
  return slope;
}

// rotations of the noise's grid (no two octaves share its axes: a value noise has square cells)
const mat2 R1 = mat2(0.8, -0.6, 0.6, 0.8), R2 = mat2(0.28, -0.96, 0.96, 0.28), R3 = mat2(-0.6, -0.8, 0.8, -0.6);

// patches of the water that break (a noise of ten metres and one of three, mean one half)
float patches(vec2 q) { return windN(q * 0.11 + 17.0) * 0.64 + windN(q * 0.4 + 3.0) * 0.36; }

// the foam's low body: broad streaks and clots stretched along its drift (`fd`, a unit vector), two octaves, about 0 to 1, mean one half: where the foam is denser and where it is thin
float foamBody(vec2 p, vec2 fd) {
  vec2 fq = vec2(dot(p, fd) / 2.6, dot(p, vec2(-fd.y, fd.x))) * 2.4;
  return vnoiseW(R1 * fq) * 0.6 + vnoiseW(R2 * fq * 2.3 + 7.1) * 0.4;
}

// one scale of the foam's lace: bubbles (the cells of a jittered grid, `cs` metres along the drift by 0.36 of that across, streaks), 0 to 1. `D` is how dense the foam is here (0: none, 1 and more: solid white):
// a cell is filled when its own number is under D, so a little foam is sparse clots joined by a web of bubble walls, and a lot is dense white with only holes left; the walls are bright, the cell's middle a little dimmer.
// Past what the pixel resolves (a cell is a few pixels) the lace goes to its mean, a soft tint.
float laceCells(vec2 p, vec2 fd, float fpm, float D, float cs, float seed) {
  float mean = clamp(D, 0.0, 1.0) * 0.8;
  float res = 1.0 - smoothstep(0.35, 0.9, fpm / (0.36 * cs));
  if (res <= 0.0) return mean;
  p += 0.45 * cs * (vec2(vnoiseW(p / (cs * 1.7) + seed), vnoiseW(p / (cs * 1.7) + seed + 19.3)) - 0.5); // warped: no cell is a straight-edged polygon
  vec2 q = vec2(dot(p, fd) / cs, dot(p, vec2(-fd.y, fd.x)) / (0.36 * cs)) + seed, ip = floor(q), fp = fract(q);
  float d1 = 9.0, d2 = 9.0, id = 0.0;
  for (int j = -1; j <= 1; j++)
    for (int i = -1; i <= 1; i++) {
      vec2 c = vec2(float(i), float(j));
      vec2 h = vec2(hash21w(ip + c + 5.1), hash21w(ip + c + 23.7));
      float d = length(c + h - fp);
      if (d < d1) { d2 = d1; d1 = d; id = h.x; } else d2 = min(d2, d);
    }
  float wall = 1.0 - smoothstep(0.0, 0.25, d2 - d1);
  float R = clamp(D, 0.0, 1.4) * (0.55 + 0.45 * id) * 0.85; // a clot grows from its cell's middle with the density
  float fill = 1.0 - smoothstep(R - 0.2, R + 0.08, d1);
  float web = wall * smoothstep(0.1, 0.7, D) * 0.9;
  float F = max(fill * (0.78 + 0.22 * smoothstep(0.0, 0.55, d1)), web);
  return mix(mean, F, res);
}

// the lace at two scales: clots and their web (1.6 m), and inside them the finer bubbles (0.4 m) that pierce them with holes and thin them to filaments at their edges
float lace(vec2 p, vec2 fd, float fpm, float D) {
  float big = laceCells(p, fd, fpm, D, 1.6, 0.0);
  if (big <= 0.0) return 0.0;
  float fine = laceCells(p, fd, fpm, D * 0.85 + 0.15 * big, 0.4, 31.7);
  return big * (0.3 + 0.7 * fine) + 0.25 * fine * (1.0 - big) * smoothstep(0.1, 0.5, D);
}

// the bed's colour at bp: soil and sand in soft, warped mottling and, in the shallows near the eye, pebbles (cellular, round, each its own tint); no cell edge of a grid shows
vec3 bedAlbedo(vec2 bp, float depth, float dist, float fpm) {
  float soil;
  vec2 q = bp;
  if (depth < 2.5 && fpm < 0.3) { // near and shallow: warped, three octaves
    vec2 w = vec2(vnoiseW(bp * 0.9 + 3.1), vnoiseW(bp * 0.9 + 17.3)) - 0.5;
    q = bp + 0.45 * w;
    soil = vnoiseW(R1 * q * 1.3) * 0.55 + vnoiseW(R2 * q * 4.1 + 9.0) * 0.30 + vnoiseW(R3 * q * 11.0) * 0.15;
  } else {
    soil = vnoiseW(R1 * q * 1.3) * 0.7 + vnoiseW(R2 * q * 4.1 + 9.0) * 0.3; // the deeper bed is dimmer: two octaves
  }
  vec3 alb = mix(vec3(0.085, 0.064, 0.045), vec3(0.27, 0.23, 0.18), smoothstep(0.38, 0.72, soil)); // dark silty soil, to pale sand
  if (uWater > 0.5 && depth < 2.0 && fpm < 0.12) {
    vec2 pq = R2 * q * 3.0, ip = floor(pq), fp = fract(pq);
    float d1 = 9.0, id = 0.0;
    for (int j = -1; j <= 1; j++)
      for (int i = -1; i <= 1; i++) {
        vec2 c = vec2(float(i), float(j));
        float hx = hash21w(ip + c + 3.7), hy = hash21w(ip + c + 41.3);
        float d = length(c + 0.1 + 0.8 * vec2(hx, hy) - fp) * (0.8 + 0.5 * hy);
        if (d < d1) { d1 = d; id = hx * 7.0 + hy; }
      }
    float rock = (1.0 - smoothstep(0.15, 0.25, d1)) * (1.0 - smoothstep(0.04, 0.12, fpm)); // a stone is 10 cm: not seen past what the pixel can resolve
    vec3 pc = mix(vec3(0.20, 0.17, 0.14), vec3(0.34, 0.31, 0.27), fract(id * 3.17)) * (0.8 + 0.4 * fract(id * 7.3));
    pc *= 0.65 + 0.35 * smoothstep(0.0, 0.2, 0.27 - d1); // each stone shaded round, darker at its rim
    alb = mix(alb, pc, rock * (1.0 - smoothstep(60.0, 120.0, dist)));
  }
  return alb;
}

void main() {
  vec3 v = normalize(-vP); // toward the eye
  vec3 rd = -v;
  const float EYEH = 1.6; // the library's unit: the eye's height in metres
  float dist = length(vP) / EYEH;
  float t = uT;
  vec2 xz = vXZ; // the place on the water
  vec2 fx = dFdx(xz), fy = dFdy(xz); // the pixel's steps on the water, metres
  float fpm = length(abs(fx) + abs(fy)); // its footprint, metres
  vec2 wdir = WIND_DIR; // the scene's wind (wind.glsl): the way the clouds drift
  float gust = windGust(xz, abs(fx) + abs(fy)); // the same gusts the meadow shows as sheen: cat's paws, patches of rougher water running downwind
  float gk = 1.0 + 1.6 * (gust - 0.5) * smoothstep(0.0, 0.3, uWind);
  vec2 wperp = vec2(-wdir.y, wdir.x);

  // the bank: how deep the water is here (the land's height under it, from the vertices: vA), the bank's direction (the land's gradient in the world) and the distance to it
  float depth = max(-vA, 0.0);
  vec2 gv = vec2(dFdx(vA), dFdy(vA));
  float det = fx.x * fy.y - fx.y * fy.x;
  vec2 grad = abs(det) > 1e-9 ? vec2(fy.y * gv.x - fx.y * gv.y, -fy.x * gv.x + fx.x * gv.y) / det : vec2(0.0);
  float gl = length(grad);
  vec2 nb = gl > 1e-4 ? grad / gl : vec2(1.0, 0.0); // toward the bank (uphill)
  float sdist = depth / max(gl, 0.08); // the distance from the bank, metres (by the bed's slope under the water)
  float bank = exp(-sdist / 6.0) * smoothstep(0.03, 0.12, gl) * (1.0 - smoothstep(80.0, 200.0, dist));

  // the wind's roughness and the current
  float windy = smoothstep(0.0, 0.25, uWind);
  float U = seaSpeed(gust); // the wind's speed here, m/s: the waves' spectrum (waves.glsl)
  float catspaw = 0.15 + 0.85 * smoothstep(0.3, 0.75, gust); // the gusts' patches are rough, the lulls between them nearly smooth
  float rippleAmp = 0.22 * max(windy * catspaw, 0.5 * uRain);
  vec2 fv = uCurrent > 0.0 ? flowAt(xz) : vec2(0.0);
  float fl = length(fv);
  float sprof = clamp(sdist / 12.0, 0.0, 1.0);
  fv *= 0.15 + (1.0 - (1.0 - sprof) * (1.0 - sprof)); // the current's profile across the channel: slow at the bank (it holds the water back), fastest in mid-channel
  float flv = length(fv);
  float shed = bank * smoothstep(0.0, 0.6, fl); // eddies and the bank's wake grow with the current
  float into = fl > 0.0 ? max(dot(fv / max(flv, 1e-4), nb), 0.0) : 0.0; // where it runs onto the bank
  rippleAmp *= 1.0 + 1.5 * shed + 2.0 * shed * into;
  rippleAmp *= 1.0 + 1.2 * smoothstep(0.0, 3.0, flv); // faster water, rougher ripples
  rippleAmp = max(rippleAmp, 0.03 * smoothstep(0.0, 0.5, flv)); // a current alone ruffles the water a little

  float crest = 0.0, crestB = 0.0, lost = 0.0, lostB = 0.0;
  vec2 slope;
  float wA = 1.0, wB = 0.0, norm = 1.0; // the two phases of the flow map (waves.glsl flowPhases), blended
  float eddy = 6.2832 * vnoiseW(xz * 0.15 + t * 0.07);
  vec2 boil = shed * 0.9 * vec2(cos(eddy), sin(eddy)); // the eddy's slow turning of the ripples near the bank
  vec2 offA = vec2(0.0), offB = vec2(0.0);
  if (fl > 0.0) {
    float ph0, ph1;
    vec2 jA, jB;
    flowPhases(xz, t, ph0, ph1, wA, wB, jA, jB);
    offA = fv * PERIOD * ph0 - jA;
    offB = fv * PERIOD * ph1 - jB;
    slope = surf(xz - offA, xz - offA + boil, t, dist, fx, fy, 0, fpm, U, rippleAmp, wdir, wperp, crest, lost);
    vec2 slopeB = surf(xz - offB, xz - offB + boil, t, dist, fx, fy, 2, fpm, U, rippleAmp, wdir, wperp, crestB, lostB);
    norm = inversesqrt(wA * wA + wB * wB); // two unrelated patterns blended: restore the contrast the blend takes
    slope = (slope * wA + slopeB * wB) * norm;
    crest = (crest * wA + crestB * wB) * norm;
    lost = (lost * wA * wA + lostB * wB * wB) * norm * norm; // variances of unrelated patterns blended add
    if (uWater > 0.55 && dist < 50.0) slope += fineRipples(xz, fv, t, fpm, 0.18 * smoothstep(0.2, 2.5, flv) * (1.0 - smoothstep(25.0, 50.0, dist)), wdir, wperp);
  } else {
    slope = surf(xz, xz + boil, t, dist, fx, fy, 0, fpm, U, rippleAmp, wdir, wperp, crest, lost);
  }

  // waves reflected from the bank: standing ripples along it (waves running onto it come back, and the two cross), the stronger the more the wind blows onto the bank
  if (bank > 0.0) {
    float waves = max(windy * (0.4 + 0.6 * gust), 0.6 * uRain) * (0.35 + 0.65 * max(dot(wdir, nb), 0.0));
    float along = vnoiseW(vec2(dot(xz, vec2(-nb.y, nb.x)) * 0.3, t * 0.1)); // the reflection is uneven along the bank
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
  float cs = cloudSun(vec3(xz.x, uEyeY + vP.y, xz.y)); // the sun the clouds let through here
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
  if (depth < 7.0) { // (the deeper water is its own colour: the bed does not show)
    vec2 bent = slope * depth * 0.4;
    bent *= min(1.0, 0.08 * depth / max(length(bent), 1e-4)); // never a long way: a steep ripple would tear the bed
    vec2 bp = xz + bent - v.xz / max(v.y, 0.15) * depth * 0.75; // where the bed is seen: through a surface bent by the ripples, along the slant of the view
    vec3 alb = bedAlbedo(bp, depth, dist, fpm);
    float caustic = 1.0;
    if (depth < 2.5 && dist < 120.0) { // the light's net on the bed, in the shallows, drifting
      vec2 cd = vec2(t * 0.35, -t * 0.2);
      float cc = vnoiseW(R1 * bp * 2.3 + cd) * vnoiseW(R2 * bp * 3.3 - cd.yx * 0.8) * 2.0;
      caustic = mix(1.0, 0.55 + 1.1 * cc * cc, (1.0 - smoothstep(1.0, 2.5, depth)) * (1.0 - smoothstep(60.0, 120.0, dist)));
    }
    vec3 bedLit = alb * (eSun * caustic + skyAmb * 0.9);
    float cr = sqrt(max(1.0 - (1.0 - cosT * cosT) / 1.78, 0.05)); // the refracted ray's cosine (water's index 1.33)
    // the bed's depth is the land's, piecewise linear between the mesh's vertices: where it is steep, the light's path through it (an exponential) shows each facet as a flat tile. So the path
    // is compressed (a 2 m path at most), and the deeper water goes to its own colour by a smooth step of depth, which no facet shows through
    float dpc = 2.0 * tanh(0.5 * depth);
    float path = dpc * (1.0 / cr + 1.0); // down to the bed and back up
    below = mix(bedLit * exp(-wa * path) + deepCol * (1.0 - exp(-(wa + bb) * path)), deepCol, smoothstep(2.0, 6.5, depth));
  }
  vec3 lin = mix(below, mir, fres);

  // FOAM: white where the waves break (the whitecaps), where the water meets its bank (a line at the edge, lapping, and where the current runs onto it) and in fast shallows.
  // `amt` (0 to 1) is how much foam is made here; its body (lacy streaks along the drift) says where it shows. The foam is carried by the water as the waves are (the flow map's phases) and, past that,
  // by the wind's own drift; whitecaps leave a trail: the crest signal read at the earlier times and places a bit of foam would have come from, fading over seconds (no memory of the frames is kept)
  float cov = min(3.84e-6 * pow(33.0 * pow(max(uWind, 0.0), 1.25), 3.41) * gk, 0.45); // the whitecaps' coverage by the wind (Monahan)
  bool caps = cov > 0.0005 && fpm < 3.0;
  bool shore = depth < 0.6 || (sdist < 8.0 && flv > 0.3);
  if (caps || shore) {
    float amt = 0.0, mean = 0.0;
    vec2 wdr = wdir * (0.045 * U); // the wind's drift of the foam, m/s
    if (caps) {
      // whitecaps come in patches (a few metres to ten across), carried with the water and the wind's drift, not in the rows the waves make: a patch lowers the crest's threshold
      float blotch = patches(xz - offA - wdr * t);
      if (fl > 0.0) blotch = ((blotch * wA + patches(xz - offB - wdr * t) * wB) - 0.5) * norm + 0.5;
      float thC = 0.66 - 0.95 * sqrt(cov) + (0.5 - blotch);
      float seed = fpm < 0.45 ? smoothstep(thC, thC + 0.28, crest) : 0.0; // (far, only the longest waves are left in the signal, as columns: the foam there is a mean)
      if (uWater > 0.5 && fpm < 0.3) {
        // the trail: the same place as the foam is carried (pattern coordinates), a second and a few before, a little upwind
        float tauA = 1.6;
        vec2 offT = wB > wA ? offB : offA; // (the heavier phase's trail stands for both)
        float c1 = crestAt(xz - offT - wdr * tauA, t - tauA, U, fx, fy);
        seed = max(seed, 0.72 * smoothstep(thC, thC + 0.28, c1));
      }
      amt = seed;
      mean = 0.7 * cov * smoothstep(0.35, 0.7, blotch);
    }
    if (shore) {
      float swash = 0.5 + 0.5 * sin(t * 0.8 + 5.0 * vnoiseW(xz * 0.25)); // the water's edge laps back and forth
      float edge = 1.0 - smoothstep(0.0, 0.10 + 0.05 + 0.25 * swash, depth);
      float kick = 0.12 + 0.88 * clamp(max(U / 9.0, flv / 1.5), 0.0, 1.0); // calm water keeps a thin scum at its edge, rough or fast water a band
      float hit = exp(-sdist / 2.5) * into * smoothstep(0.3, 2.0, flv) * smoothstep(0.03, 0.12, gl); // the current runs onto the bank
      float rapid = smoothstep(0.7, 2.5, flv) * (1.0 - smoothstep(0.1, 0.7, depth)); // fast, shallow water
      float sh = max(edge * kick, max(0.9 * hit, 0.6 * rapid));
      amt = max(amt, sh);
      mean = max(mean, 0.5 * sh);
    }
    if (fpm >= 0.45 ? mean > 0.0 : (amt > 0.04 || mean > 0.0)) {
      vec2 fd = wdir; // (the lattice keeps the wind's axes: turned by the current's direction, a place hundreds of metres from the origin swirls into rings)
      vec2 pf = -wdr * t;
      float F = mean;
      float body = 0.5;
      if (fpm < 0.45) {
        body = fl > 0.0 ? (foamBody(xz - offA + pf, fd) * wA + foamBody(xz - offB + pf, fd) * wB) : foamBody(xz + pf, fd);
        body = (body - 0.5) * norm + 0.5;
        float D = amt * 0.72 + (body - 0.5) * 0.9;
        float L = fl > 0.0 ? (lace(xz - offA + pf, fd, fpm, D) * wA + lace(xz - offB + pf, fd, fpm, D) * wB) * norm : lace(xz + pf, fd, fpm, D);
        F = mix(mean, clamp(L, 0.0, 1.0), 1.0 - smoothstep(0.35, 0.45, fpm));
      }
      // foam is a rough white material: the sun the clouds let through and the sky light it, so it is white by day and dim at dusk and night
      vec3 fl3 = eSun * 0.95 + skyAmb * 0.95;
      float luma = max(dot(fl3, vec3(0.3, 0.59, 0.11)), 0.8 * uDay); // white stays white in the shade of a cloud by day (the eye reads it so), and falls with the light at dusk and night
      vec3 foamCol = 0.95 * mix(vec3(luma), fl3, 0.3) * (0.85 + 0.3 * body);
      foamCol *= 1.0 - 0.35 * clamp(uRain * 1.2, 0.0, 0.8);
      lin = mix(lin, foamCol, F);
    }
  }
  lin = weathered(lin, vP, texelFetch(uAmb, ivec2(0, 0), 0).rgb * FLASH * flashOf() * 0.3); // a flash lights the water
  o = vec4(pow(lin, vec3(1.0 / 2.2)), 1.0);
}
