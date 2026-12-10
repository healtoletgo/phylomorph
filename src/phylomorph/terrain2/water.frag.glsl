// The sea's colour: terrain/'s WATER_FS (itself the library's sea): swell and chop slopes at world positions, the reflection of the sky, Fresnel against
// the water's own dark green-blue, the key light's image, whitecaps. The reflection is a lookup of the sky cube at the ripple-bent reflected ray (no mirror camera);
// the stars are added per pixel at that ray by `stars` below, the library's main star grid reproduced (its shader cannot be called: stars sit inside its main()).
// Changed from terrain/: no planar mirror (the cube, plus the stars), haze and lightning as the land (haze.glsl).
in vec2 vXZ;
in float vA;
in vec3 vP;
uniform vec3 uSun, uSunCol;
uniform sampler2D uAmb;
uniform float uPxAng, u_t, u_wind, u_rain, u_cover, u_bortle, u_starF, u_day, u_sunVis;
out vec4 o;

vec2 waveSlope(vec2 p, vec2 k, float a, float w, float t) { return a * k * cos(dot(k, p) - w * t); }
vec3 waveSlopeHeight(vec2 p, vec2 k, float a, float w, float t) { float ph = dot(k, p) - w * t; return vec3(a * k * cos(ph), a * sin(ph)); }
float hash21w(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash21w(i), hash21w(i + vec2(1, 0)), f.x), mix(hash21w(i + vec2(0, 1)), hash21w(i + vec2(1, 1)), f.x), f.y); }

// the library's stars (sky/atmosphere.js, the main grid): rd is the library's direction (+Z north)
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 starGrid(vec3 d) {
  vec3 a = abs(d);
  if (a.x >= a.y && a.x >= a.z) return d.zy / a.x + vec2(d.x > 0.0 ? 11.0 : 23.0, 0.0);
  if (a.y >= a.z)               return d.xz / a.y + vec2(d.y > 0.0 ? 37.0 : 53.0, 0.0);
  return d.xy / a.z + vec2(d.z > 0.0 ? 71.0 : 97.0, 0.0);
}
float starDisc(float d, float r, float n, vec3 rd, float pxAng) {
  vec3 a = abs(rd);
  float m = max(a.x, max(a.y, a.z));
  float w = max(r, 0.7 * n * pxAng / (m * m));
  float k = r / w;
  return smoothstep(w, 0.0, d) * k * k;
}
vec3 stars(vec3 rd, float pxAng) {
  float gloom = clamp(max(u_rain, u_wind * 0.7), 0.0, 1.0);
  float gate = u_starF * clamp(1.0 - u_cover * 1.4, 0.0, 1.0) * (1.0 - gloom);
  if (gate <= 0.0) return vec3(0.0);
  vec2 sg = starGrid(rd) * 62.0;
  vec2 cell = floor(sg);
  float sr = hash12(cell);
  vec2 off = (vec2(hash12(cell + 7.7), hash12(cell + 3.3)) - 0.5) * 0.84;
  float d = length(fract(sg) - 0.5 - off);
  float darkness = (9.0 - u_bortle) / 8.0;
  float mag0 = pow(sr, 8.0);
  float cutoff = mix(0.002, 0.93, clamp((u_bortle - 1.0) / 8.0, 0.0, 1.0));
  float shows = smoothstep(cutoff * 0.75, cutoff * 1.9 + 0.004, mag0);
  float m = clamp((mag0 - cutoff) / max(1.0 - cutoff, 0.07), 0.0, 1.0);
  float radius = mix(0.030, 0.20, m * m);
  float amp = mix(0.05, 1.0, m * m * m);
  float star = starDisc(d, radius, 62.0, rd, pxAng) * amp * shows * (0.55 + 0.45 * darkness);
  float twinkle = 0.8 + 0.2 * sin(u_t * (1.0 + fract(sr * 13.0) * 2.0) + sr * 40.0);
  vec3 tint = mix(vec3(0.8, 0.88, 1.0), vec3(1.0, 0.93, 0.85), fract(sr * 71.0));
  tint = pow(tint, vec3(2.2)); // the library's L(): sRGB to linear
  float horizonGate = smoothstep(0.02, 0.16, rd.y);
  return tint * star * twinkle * horizonGate * gate * 2.5;
}

void main() {
  vec3 v = normalize(-vP); // toward the eye
  vec3 rd = -v;
  const float EYEH = 1.6; // the library's unit: the eye's height in metres
  vec2 wp = vXZ / EYEH;
  float dist = length(vP) / EYEH;
  float t = u_t;
  vec2 wdir = normalize(vec2(-1.0, -0.15));
  vec2 wperp = vec2(-wdir.y, wdir.x);
  vec2 slope = vec2(0.0);
  float sw = 0.4 * (1.0 - smoothstep(200.0, 600.0, dist));
  slope += waveSlope(wp, wdir * 0.157, 0.60 * sw, 0.9802, t);
  slope += waveSlope(wp, (wdir * 0.94 + wperp * 0.34) * 0.233, 0.30 * sw, 1.1996, t);
  slope += waveSlope(wp, (wdir * 0.88 - wperp * 0.48) * 0.105, 0.50 * sw, 0.8008, t);
  float chb = max(0.35 + 0.65 * u_wind, 0.35 + 0.9 * u_rain);
  float ch = chb * (1.0 - smoothstep(20.0, 60.0, dist));
  float crest = 0.0;
  if (ch > 0.001) {
    vec3 c = waveSlopeHeight(wp, (wdir * 0.62 + wperp * 0.78) * 2.09, 0.030 * ch, 3.580, t)
           + waveSlopeHeight(wp, (wdir * 0.71 - wperp * 0.71) * 3.14, 0.018 * ch, 4.390, t)
           + waveSlopeHeight(wp, (wdir * 0.97 + wperp * 0.26) * 1.40, 0.045 * ch, 2.930, t);
    slope += c.xy;
    float front = max(-dot(c.xy, wdir) / (0.140 * ch), 0.0);
    crest = (c.z / (0.093 * ch) + 0.5 * front) / 1.5 * (ch / chb);
  }
  vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y));
  vec3 r = reflect(rd, n);
  r.y = max(r.y, 0.01);
  vec3 rl = vec3(r.x, r.y, -r.z); // the land's -Z is the library's +Z
  vec3 mir = pow(textureLod(uCube, rl, 0.0).rgb, vec3(2.2)) + stars(rl, uPxAng);
  if (u_sunVis > 0.0) { // the key light's image, scattered into a path by the slopes
    float ang = acos(clamp(dot(r, uSun), -1.0, 1.0));
    float core = clamp(exp(-ang * ang * 9000.0) * 2.2, 0.0, 1.0);
    mir += uSunCol * (core * 1.2 + exp(-ang * 4.0) * 0.05) * u_sunVis;
  }
  float cosT = clamp(dot(v, n), 0.0, 1.0);
  float f1 = 1.0 - cosT, f2 = f1 * f1;
  float fres = 0.02 + 0.98 * f2 * f2 * f1;
  vec3 deep = mix(vec3(0.010, 0.016, 0.022), vec3(0.030, 0.105, 0.145), u_day);
  deep = mix(deep, mix(vec3(0.012, 0.014, 0.017), vec3(0.085, 0.095, 0.105), u_day), clamp(u_rain * 1.2, 0.0, 0.8));
  vec3 lin = mix(deep, mir, fres);
  float cov = min(3.84e-6 * pow(33.0 * pow(max(u_wind, 0.0), 1.25), 3.41), 0.45);
  if (cov > 0.0005) {
    const float FLECK = 5.0;
    vec2 fp = wp - wdir * (t * 0.6);
    float stretch = mix(1.6, 8.0, smoothstep(0.6, 0.95, u_wind));
    vec2 fq = vec2(dot(fp, wdir) / stretch, dot(fp, wperp)) * FLECK + 3.7;
    float fn = vnoise(fq) * 0.62 + vnoise(fq * 2.9 + 11.3) * 0.38;
    float body = 0.5 * crest + (fn - 0.5);
    float th = 0.625 - 0.88 * pow(cov, 0.3);
    float cap = smoothstep(th, th + 0.25, body) * (0.7 + 0.3 * smoothstep(th, th + 0.4, body));
    float spread = smoothstep(0.02, 0.3, cov);
    float strand = 1.0 - smoothstep(0.0, 0.02 + 0.06 * cov, abs(fn - 0.5));
    float fleck = max(cap, strand * smoothstep(th - 0.1 - 0.4 * spread, th - 0.05, body) * (0.25 + 0.35 * spread));
    float fpx = dist * uPxAng / max(-rd.y, 0.02) * EYEH * FLECK;
    float foam = mix(fleck, clamp(cov * (1.0 + 1.5 * crest), 0.0, 1.0), smoothstep(0.35, 1.4, fpx));
    vec3 foamCol = mix(vec3(0.10, 0.11, 0.13), vec3(0.90, 0.92, 0.94), u_day);
    foamCol = mix(foamCol, vec3(0.42, 0.45, 0.49) * (0.25 + 0.75 * u_day), 0.5 * u_rain);
    lin = mix(lin, foamCol, foam);
  }
  lin = weathered(lin, vP, texelFetch(uAmb, ivec2(0, 0), 0).rgb * FLASH * flashOf() * 0.3); // a flash lights the water
  o = vec4(pow(lin, vec3(1.0 / 2.2)), 1.0);
}
