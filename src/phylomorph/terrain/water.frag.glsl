// The sea's colour: the first terrain page's WATER_FS (itself the library's sea): swell and chop slopes at world positions, the reflection of the sky, Fresnel against
// the water's own dark green-blue, the key light's image, whitecaps. The reflection is a lookup of the sky cube at the ripple-bent reflected ray (no mirror camera);
// the stars are added per pixel at that ray by `stars` below: the sky's one star function.
// Changed from the first terrain page: no planar mirror (the cube, plus the stars), haze and lightning as the land (haze.glsl).
in vec2 vXZ;
in float vA;
in float vLvl; // the river's surface above the sea here (0: the sea or the window's)
in vec3 vP;
uniform sampler2D uStars; // the sky's stars as drawn this frame, at its target's pixels
uniform vec4 uStarCam; // that target's camera: yaw, pitch, fov, aspect
uniform vec4 uMoon; // the moon: its direction in the sky's frame (x east, y up, z north) and how much of its light there is (0 when it is down)
out vec4 o;
uniform vec4 uSimWin; // its window: the corner x, z, the side (metres) and the texels a side
uniform float uVis; // how far you see into the water, m (Secchi); 16 is the clear meadow river below
uniform float uSimOn; // 1 when there is a simulation
const float MIRROR_SLOPE = 0.4; // the share of the surface's slope that bends the reflection
const float SIM_GAIN = 1.0; // the simulation's slope as it shows
uniform sampler2D uMirror; // the land as the water mirrors it (mirror.ts): the view from the eye's image below the sea, premultiplied by the land's cover (alpha 1), at a fraction of the screen's pixels
uniform vec4 uMirrorOn; // 1 when there is a mirror; its view's scale relative to the screen's; a texel of it in screen pixels

// the simulation's slope at xz: the gradient of a cubic B-spline of its heights (C2 surface, C1 tilt: a bilinear read of per-texel slopes leaves a crease at every texel's edge, which the reflection shows as scales)
vec2 simSlope(vec2 xz, float texel, int n) {
  vec2 q = (xz - uSimWin.xy) / texel - 0.5, f = fract(q), f2 = f * f, f3 = f2 * f;
  ivec2 b = ivec2(floor(q)), hi = ivec2(n - 1);
  vec2 w0 = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0, w1 = (3.0 * f3 - 6.0 * f2 + 4.0) / 6.0, w2 = (-3.0 * f3 + 3.0 * f2 + 3.0 * f + 1.0) / 6.0, w3 = f3 / 6.0;
  vec2 d0 = -(1.0 - f) * (1.0 - f) * 0.5, d1 = (9.0 * f2 - 12.0 * f) / 6.0, d2 = (-9.0 * f2 + 6.0 * f + 3.0) / 6.0, d3 = f2 * 0.5; // (their derivatives by f)
  vec2 acc = vec2(0.0);
  for (int j = 0; j < 4; j++) {
    float wy = j == 0 ? w0.y : j == 1 ? w1.y : j == 2 ? w2.y : w3.y;
    float dy = j == 0 ? d0.y : j == 1 ? d1.y : j == 2 ? d2.y : d3.y;
    for (int i = 0; i < 4; i++) {
      float wx = i == 0 ? w0.x : i == 1 ? w1.x : i == 2 ? w2.x : w3.x;
      float dx = i == 0 ? d0.x : i == 1 ? d1.x : i == 2 ? d2.x : d3.x;
      float h = texelFetch(uSim, clamp(b + ivec2(i - 1, j - 1), ivec2(0), hi), 0).x;
      acc += h * vec2(dx * wy, wx * dy);
    }
  }
  return acc / texel;
}
// the simulation's surface height above the sea at xz (bilinear)
float simEta(vec2 xz, float texel, int n) {
  vec2 q = (xz - uSimWin.xy) / texel - 0.5, f = fract(q);
  ivec2 b = ivec2(floor(q)), hi = ivec2(n - 1);
  float h00 = texelFetch(uSim, clamp(b, ivec2(0), hi), 0).x, h10 = texelFetch(uSim, clamp(b + ivec2(1, 0), ivec2(0), hi), 0).x;
  float h01 = texelFetch(uSim, clamp(b + ivec2(0, 1), ivec2(0), hi), 0).x, h11 = texelFetch(uSim, clamp(b + ivec2(1, 1), ivec2(0), hi), 0).x;
  return mix(mix(h00, h10, f.x), mix(h01, h11, f.x), f.y);
}
// the simulation's velocity at xz (m/s): a bilinear read of the faces' velocities, u across the east faces and w across the north faces
vec2 simVelocity(vec2 xz, float texel, int n) {
  vec2 pos = (xz - uSimWin.xy) / texel, hi = vec2(n - 1);
  vec2 qu = pos - vec2(1.0, 0.5), qw = pos - vec2(0.5, 1.0);
  vec2 bu = floor(qu), fu = qu - bu, bw = floor(qw), fw = qw - bw;
  ivec2 iu = ivec2(bu), iw = ivec2(bw), mx = ivec2(n - 1);
  float u00 = texelFetch(uSim, clamp(iu, ivec2(0), mx), 0).y, u10 = texelFetch(uSim, clamp(iu + ivec2(1, 0), ivec2(0), mx), 0).y;
  float u01 = texelFetch(uSim, clamp(iu + ivec2(0, 1), ivec2(0), mx), 0).y, u11 = texelFetch(uSim, clamp(iu + ivec2(1, 1), ivec2(0), mx), 0).y;
  float w00 = texelFetch(uSim, clamp(iw, ivec2(0), mx), 0).z, w10 = texelFetch(uSim, clamp(iw + ivec2(1, 0), ivec2(0), mx), 0).z;
  float w01 = texelFetch(uSim, clamp(iw + ivec2(0, 1), ivec2(0), mx), 0).z, w11 = texelFetch(uSim, clamp(iw + ivec2(1, 1), ivec2(0), mx), 0).z;
  return vec2(mix(mix(u00, u10, fu.x), mix(u01, u11, fu.x), fu.y), mix(mix(w00, w10, fw.x), mix(w01, w11, fw.x), fw.y));
}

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

// the gradient of the value noise at p (its smoothstep'd bilinear mix of four corner hashes, differentiated)
vec2 vnoiseGrad(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f), du = 6.0 * f * (1.0 - f);
  float a = hash21w(i), b = hash21w(i + vec2(1, 0)), c = hash21w(i + vec2(0, 1)), d = hash21w(i + vec2(1, 1));
  return du * vec2(mix(b - a, d - c, u.y), mix(c - a, d - b, u.x));
}

// Capillary ripples: octaves of value noise stretched across the wind, drifting downwind; the slope by differences. Each octave is shown only as far as the pixel's footprint (metres) resolves it,
// and an octave that is not shown costs nothing (far water makes none of them)
vec2 gFlow = vec2(0.0); // the water's velocity here, m/s (set in main from the simulation): the ripples are carried along it and drawn out into streaks
vec2 ripples(vec2 p, float t, vec2 wdir, vec2 wperp, float fpm, float amp, out float lost) {
  vec2 s = vec2(0.0);
  float size = 0.4;
  float shown = 1.0 - smoothstep(0.3, 0.9, fpm / size);
  lost = 0.12 * (1.0 - shown * shown) * amp * amp; // about the octave's slope variance, less what the pixel resolves
  if (shown <= 0.0) return s;
  float fl = length(gFlow), cf = smoothstep(0.15, 0.8, fl);
  vec2 fd = fl > 1e-3 ? gFlow / fl : wdir;
  vec2 dir = normalize(mix(wdir, fd, cf)), perp = vec2(-dir.y, dir.x);
  float sp = (0.25 + 0.5 * uWind) * (1.0 - cf); // the wind drifts them where the water is still; where it runs, the current carries them
  vec2 st = vec2(size * (1.8 + 2.5 * cf * min(fl, 4.0)), size); // streaks: the faster the water, the longer
  // two layers carried by the current and faded in turn (a flow map: the carried pattern is never stretched past a few seconds' shear)
  const float CYC = 2.5;
  for (int k = 0; k < 2; k++) {
    float ph = fract(t / CYC + 0.5 * float(k));
    float wk = 1.0 - abs(2.0 * ph - 1.0);
    if (cf <= 0.0 && k == 1) break;
    vec2 pk = p - gFlow * (ph * CYC) + float(k) * 7.31;
    vec2 q = vec2(dot(pk, dir) - sp * t, dot(pk, perp)) / st + 13.7;
    vec2 g = vnoiseGrad(q);
    float wt = cf > 0.0 ? wk : 1.0;
    s += (dir * (g.x / st.x) + perp * (g.y / st.y)) * size * shown * wt;
  }
  return s * amp;
}

// the surface's slope at world place p (m): the simulation's where its window reaches (`sim`, its slope and the share of it that shows: 0 beyond the window, 1 within), the wind's waves (waves.glsl: the
// longest only beyond the window, the shorter ones everywhere, as far as the pixel resolves them) and the ripples; `lost` is the slope variance the pixel cannot resolve (it roughens the reflection)
vec2 surf(vec2 p, float t, float dist, vec2 fx, vec2 fy, float fpm, float U, float rippleAmp, vec2 wdir, vec2 wperp, vec2 sim, float wsim, out float lost) {
  const float EYEH = 1.6;
  vec2 wp = p / EYEH, slope = sim * wsim;
  float calm = smoothstep(0.0, 0.12, uWind); // the swell is the wind's: still air, a mirror (rain's drops roughen it below)
  float sw = 0.4 * (1.0 - smoothstep(200.0, 600.0, dist)) * calm * (1.0 - wsim);
  if (sw > 0.0) {
    slope += waveSlope(wp, wdir * 0.157, 0.60 * sw, 0.9802, t);
    slope += waveSlope(wp, (wdir * 0.94 + wperp * 0.34) * 0.233, 0.30 * sw, 1.1996, t);
    slope += waveSlope(wp, (wdir * 0.88 - wperp * 0.48) * 0.105, 0.50 * sw, 0.8008, t);
  }
  lost = 0.0;
  if (wsim < 0.999) slope += windWaves(p, t, U, fx, fy, 1.0 - wsim, lost).xy * (1.0 - wsim); // (within the window the ripples are the detail: the waves are not made at all)
  if (rippleAmp > 0.0 && dist < 160.0) {
    float rl;
    slope += ripples(p, t, wdir, wperp, fpm, rippleAmp, rl) * (1.0 - smoothstep(60.0, 160.0, dist));
    lost += rl;
  }
  return slope;
}

// rotations of the noise's grid (no two octaves share its axes: a value noise has square cells)
const mat2 R1 = mat2(0.8, -0.6, 0.6, 0.8), R2 = mat2(0.28, -0.96, 0.96, 0.28), R3 = mat2(-0.6, -0.8, 0.8, -0.6);

// the bed's colour at bp: soil and sand in soft, warped mottling and, in the shallows near the eye, pebbles (cellular, round, each its own tint); no cell edge of a grid shows
vec3 bedAlbedo(vec2 bp, float depth, float dist, float fpm) {
  vec2 q = bp;
  float soil = vnoiseW(R1 * q * 1.3) * 0.7 + vnoiseW(R2 * q * 4.1 + 9.0) * 0.3; // soft mottling, two octaves (this is drawn under every pixel of the shallows)
  vec3 alb = mix(vec3(0.085, 0.064, 0.045), vec3(0.27, 0.23, 0.18), smoothstep(0.38, 0.72, soil)); // dark silty soil, to pale sand
  if (uWater > 0.5 && depth < 1.2 && fpm < 0.12 && dist < 20.0) {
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
    alb = mix(alb, pc, rock * (1.0 - smoothstep(8.0, 20.0, dist)));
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
  float gust = windGustCoarse(xz, abs(fx) + abs(fy)); // the same gusts the meadow shows as sheen: cat's paws, patches of rougher water running downwind
  vec2 wperp = vec2(-wdir.y, wdir.x);
  float simLevel = vLvl; // the surface's height above the sea here (the simulation's: a river stands above it, where the mirror, in the sea's plane, is not its image)
  float winShare = 0.0; // how much of the simulation's window this pixel is in
  float depth = max(vLvl - vA, 0.0); // how deep the water is here (its level over the land's height under it, from the vertices: vA)

  if (uSimOn > 1.5) {
    float share;
    vec4 st = simPolar(xz, share); // the grid: height above the sea, velocity, depth
    gFlow = st.yz;
    winShare = share;
    simLevel = st.x * share;
    depth = mix(depth, max(st.x - vA, 0.0), share);
    if (share > 0.5 && st.x - vA <= 0.0) discard;
  } else if (uSimOn > 0.5) {
    gFlow = simVelocity(xz, uSimWin.z / uSimWin.w, int(uSimWin.w)); // the water's velocity here, from the simulation (it runs round the bends and in eddies)
    // the depth here is the simulation's surface (above the sea too: a flood) over the land under the pixel
    vec2 c = (xz - uSimWin.xy) / uSimWin.z;
    float share = smoothstep(0.02, 0.1, min(min(c.x, 1.0 - c.x), min(c.y, 1.0 - c.y)));
    float eta = simEta(xz, uSimWin.z / uSimWin.w, int(uSimWin.w));
    winShare = share;
    simLevel = eta * share;
    depth = mix(depth, max(eta - vA, 0.0), share);
    if (share > 0.5 && eta - vA <= 0.0) discard; // the land stands above the surface here: the edge is the land's own contour, not the water mesh's triangles
  }
  simLevel = max(simLevel, vLvl); // a river stands above the sea's plane, where the mirror is not its image
  if (vLvl > 0.03 && vA >= vLvl && winShare < 0.5) discard; // a river's edge is the land's contour, cut per pixel (the surface runs on under the bank, so its vertices do not sag)
  // the wind's roughness
  float windy = smoothstep(0.0, 0.25, uWind);
  float U = seaSpeed(gust); // the wind's speed here, m/s: the waves' spectrum (waves.glsl)
  float catspaw = 0.15 + 0.85 * smoothstep(0.3, 0.75, gust); // the gusts' patches are rough, the lulls between them nearly smooth
  float rippleAmp = (0.22 + 0.5 * clamp(uWind, 0.0, 1.0)) * max(windy * catspaw, 0.5 * uRain + 0.5 * smoothstep(0.3, 2.0, length(gFlow)));

  // the simulation's slope here (its texels are read bilinearly), and how much of it shows: not at the window's edge (the analytic waves take over there), not where a pixel covers several texels (it would shimmer)
  vec2 sim = vec2(0.0);
  float wsim = 0.0, simLost = 0.0;
  if (uSimOn > 1.5) {
    float share, texel = simCell(xz);
    simPolar(xz, share);
    sim = simSlopePolar(xz) * SIM_GAIN;
    float seen = 1.0 - smoothstep(1.5, 4.0, fpm / texel);
    wsim = 0.5 * share * seen; // (half: the wind's chop, which the grid does not make, stays on the water)
    simLost = 0.5 * dot(sim, sim) * share * (1.0 - seen);
  } else if (uSimOn > 0.5) {
    float side = uSimWin.z, n = uSimWin.w, texel = side / n;
    sim = simSlope(xz, texel, int(n)) * SIM_GAIN;
    vec2 c = (xz - uSimWin.xy) / side;
    float inside = smoothstep(0.03, 0.2, min(min(c.x, 1.0 - c.x), min(c.y, 1.0 - c.y)));
    float seen = 1.0 - smoothstep(1.5, 4.0, fpm / texel);
    wsim = inside * seen;
    simLost = 0.5 * dot(sim, sim) * inside * (1.0 - seen); // what the pixel cannot make out of the simulation's ripples is roughness
  }
  float lost;
  vec2 slope = surf(xz, t, dist, fx, fy, fpm, U, rippleAmp, wdir, wperp, sim, wsim, lost);
  lost += simLost;

  vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y));
  vec3 r = reflect(rd, normalize(vec3(-MIRROR_SLOPE * slope.x, 1.0, -MIRROR_SLOPE * slope.y))); // (the reflection bends by a part of the slope: at a grazing view the whole of it tears the picture to noise)
  r.y = max(r.y, 0.01);
  vec3 rl = vec3(r.x, r.y, -r.z); // the land's -Z is the library's +Z
  // what the pixel cannot see of the waves (`lost`, a slope variance) spreads its reflection: the reflected ray's angular spread (about twice the slope's, less at a grazing view),
  // read as the sky cube's mip (a texel of the 128 px face is 0.0123 rad) and as the width of the sun's lobe; far water goes to a soft sheen, not a shimmer
  float angSd = 1.0 * sqrt(lost) * (0.2 + 0.8 * v.y);
  float lod = clamp(log2(max(angSd / 0.01227, 1.0)), 0.0, 4.0); // (a clouds' edge is a few degrees: the mip is the spread's own, never wider)
  vec3 mir = pow(textureLod(uCube, rl, lod).rgb, vec3(2.2)) + stars(rl, max(uPx, angSd));
  float land = 0.0; // how much of the reflection is the land (the mirror's cover): it hides the sky's sun and stars
  if (uMirrorOn.x > 0.5 && simLevel < 0.3) {
    // the reflected ray as the mirror's camera sees it: the eye's image has the forward and up turned over, the right level
    vec3 fwdM = vec3(uFwd.x, -uFwd.y, uFwd.z), upM = vec3(uUp.x, -uUp.y, uUp.z);
    float wz = dot(r, fwdM);
    if (wz > 0.02) {
      vec2 uv = 0.5 + 0.5 * vec2(dot(r, uRight), dot(r, upM)) / wz * uScale * uMirrorOn.y;
      vec2 e2 = min(uv, 1.0 - uv);
      float edge = smoothstep(0.0, 0.03, min(e2.x, e2.y));
      if (edge > 0.0) {
        float mlod = clamp(log2(max(angSd / (uPx * uMirrorOn.z), 1.0)), 0.0, 6.0);
        vec4 m = textureLod(uMirror, uv, mlod); // (premultiplied: the rgb is the land's colour times its cover)
        land = m.a * edge;
        mir = mix(mir, pow(m.rgb / max(m.a, 1e-3), vec3(2.2)), land);
      }
    }
  }
  float cs = cloudSun(vec3(xz.x, uEyeY + vP.y, xz.y)); // the sun the clouds let through here
  if (uSunVis > 0.0) { // the key light's image: a lobe as wide as the sun's disc and the roughness together, scattered into a path by the slopes
    float ang = acos(clamp(dot(r, uSun), -1.0, 1.0));
    const float S0 = 1.0 / 18000.0; // the disc's own lobe: exp(-ang^2 9000)
    float ss = S0 + angSd * angSd;
    float core = clamp(2.2 * (S0 / ss) * exp(-ang * ang / (2.0 * ss)), 0.0, 1.0);
    mir += uSunCol * (core * 1.2 + exp(-ang * 4.0) * 0.05) * uSunVis * cs * (1.0 - land);
  }
  if (uMoon.w > 0.0) { // the moon's image, as the sun's: a lobe as wide as its disc and the roughness together, a path of glitter (not under the land, nor through cloud or storm)
    float ang = acos(clamp(dot(rl, uMoon.xyz), -1.0, 1.0));
    const float M0 = 1.0 / 18000.0;
    float ss = M0 + angSd * angSd;
    float core = clamp(2.2 * (M0 / ss) * exp(-ang * ang / (2.0 * ss)), 0.0, 1.0);
    float clear = clamp(1.0 - uCover * 1.4, 0.0, 1.0) * (1.0 - clamp(max(uRain, uWind * 0.7), 0.0, 1.0));
    mir += vec3(0.78, 0.84, 1.0) * core * 0.6 * uMoon.w * clear * (1.0 - land);
  }
  float cosT = clamp(dot(v, normalize(vec3(-0.15 * slope.x, 1.0, -0.15 * slope.y))), 0.0, 1.0); // (the macro tilt: the Fresnel of the whole reflection, not of every facet: a grazing view swings from dim to bright with each ripple's tilt otherwise)
  float f1 = 1.0 - cosT, f2 = f1 * f1;
  float fres = 0.06 + (0.94 - 0.3 * clamp(3.0 * angSd, 0.0, 1.0)) * sqrt(f1) * (0.5 + 0.5 * f1); // rougher water reflects a little less at the grazing angle (shadowing)
  // The water's light: Beer-Lambert per channel. a (1/m) at red, green and blue (about 630, 550, 460 nm): pure water's absorption (Pope and Fry 1997: 0.30, 0.0565, 0.0105; 600 nm 0.222, 650 nm 0.340)
  // plus the dissolved and suspended matter of a clear meadow river (0.02, 0.03, 0.05, taking the blue first), and bb (1/m) the backscatter of its sediment, which gives the green-turquoise body.
  // Seen from above, an optically deep water returns R = 0.33 bb / (a + bb) of the light (Gordon), here as a reflectance of the light that falls on it (the sun the clouds let through, and the sky).
  vec3 skyAmb = texelFetch(uAmb, ivec2(0, 0), 0).rgb;
  // the water takes light plainly, the same at every colour (no tint; Shawn: no colour effects yet): the bed fades with depth by the Secchi relation, about 1.7 / visibility a metre
  vec3 wa = vec3(1.7 / max(uVis, 0.05)) + 0.35 * clamp(uRain * 1.2, 0.0, 0.8); // rain stirs the river up
  vec3 bb = vec3(0.012 * 16.0 / max(uVis, 0.05));
  vec3 rinf = vec3(0.03); // what deep water gives back of the light: a plain dark, no colour
  vec3 eSun = uSunCol * 2.4 * max(uSun.y, 0.0) * cs * 0.7;
  vec3 eAll = eSun + skyAmb * 0.9;
  vec3 deepCol = rinf * eAll;
  // below the surface: the bed (soil and stones, seen through the ripples), dimmed by the water along the light's path, and the water's own scatter over it, growing with depth:
  // shallow water is clear and shows the bed, deep water is its colour
  vec3 below = deepCol;
  if (depth < 7.0) { // (the deeper water is its own colour: the bed does not show)
    vec2 bent = slope * depth * 0.4;
    bent *= min(1.0, 0.08 * depth / max(length(bent), 1e-4)); // never a long way: a steep ripple would tear the bed
    vec2 bp = xz + bent - v.xz / max(v.y, 0.15) * depth * 0.75; // where the bed is seen: through a surface bent by the ripples, along the slant of the view
    vec3 alb = bedAlbedo(bp, depth, dist, fpm);
    float caustic = 1.0;
    if (depth < 1.5 && dist < 25.0) { // the light's net on the bed, in the shallows, drifting
      vec2 cd = vec2(t * 0.35, -t * 0.2);
      float cc = vnoiseW(R1 * bp * 2.3 + cd) * 1.6;
      caustic = mix(1.0, 0.55 + 1.1 * cc * cc, (1.0 - smoothstep(0.6, 1.5, depth)) * (1.0 - smoothstep(10.0, 25.0, dist)));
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
  lin = weathered(lin, vP, texelFetch(uAmb, ivec2(0, 0), 0).rgb * FLASH * flashOf() * 0.3); // a flash lights the water
  o = vec4(pow(lin, vec3(1.0 / 2.2)), 1.0);
}
