#version 300 es
precision highp float;
uniform sampler2D uCol, uDep;
uniform vec2 uRes;
//#frame
uniform vec3 uSnowVel, uSunTone, uK; // the sun's colour as a tone (its strongest channel 1); uK: the view's half-extents
#define uT vT
#define uRain vRain
#define uSnow vSnow
#define uWind vWind
#define uDay vDay
#define uSunVis vSunVis
uniform float vT, vRain, vSnow, vWind, vDay, vSunVis; // the clock and the weather stay loose here: read from the block they move 29 pixels of the rain by one level (another compile of the same sums)
uniform float uPxAng, uSnowRun; // uPxAng: a pixel of the sky the library draws
out vec4 o;
const float TAU = 6.2831853;
const float RAIN_FAINT = 0.55; // the library's keyframes are read back blurred over a few pixels: its streaks are wider and far fainter than a hairline drawn here
float h12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 hash21(float p) { vec3 p3 = fract(vec3(p) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
vec3 hash32(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yxz + 33.33); return fract((p3.xxy + p3.yzz) * p3.zyx); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h12(i), h12(i + vec2(1, 0)), f.x), mix(h12(i + vec2(0, 1)), h12(i + vec2(1, 1)), f.x), f.y); }
vec3 lib(vec3 v) { return vec3(v.x, v.y, -v.z); } // the library's +Z is north, the lab's -Z

vec2 snowFlake(vec2 f, vec2 ch, float want, vec4 k, float drawn) {
  vec3 hv = hash32(ch);
  float pick = hv.z - (1.0 - want);
  if (pick < 0.0) return vec2(0.0);
  vec2 q = f - (0.2 + 0.6 * hv.xy);
  float size = mix(0.50, 1.0, min(pick / want, 1.0));
  float rad0 = min(k.x * size, 0.45 / drawn);
  float rad = max(rad0, k.w);
  float reach = rad * drawn * 1.13 + 0.08 * k.y;
  if (dot(q, q) > reach * reach) return vec2(0.0);
  vec3 hs = hash32(ch + 5.3);
  if (k.y > 0.0) {
    float ph = uT * (0.9 + 1.5 * hs.x) + hs.y * 6.2832;
    q += vec2(sin(ph), 0.35 * cos(ph * 0.73 + hs.z * 6.2832)) * (0.08 * k.y);
  }
  float th = hs.z * 6.2832 + uT * (hs.y - 0.5) * 2.6;
  vec2 turn = vec2(cos(th), sin(th));
  q.y /= drawn;
  vec2 qr = vec2(turn.x * q.x + turn.y * q.y, (turn.x * q.y - turn.y * q.x) * (1.0 + 0.5 * hs.x));
  float d = length(qr);
  float edge = rad * (1.0 + 0.12 * k.y * (qr.x * qr.x * qr.x - 3.0 * qr.x * qr.y * qr.y) / (d * d * d + 1e-7));
  float a = smoothstep(edge, edge * k.z * (rad0 / rad), d);
  a *= (rad0 * rad0) / (rad * rad) * mix(1.0, 1.0 / drawn, 0.3) * smoothstep(0.0, 0.06, pick);
  vec2 e = min(f, 1.0 - f);
  a *= smoothstep(0.0, 0.07, min(e.x, e.y));
  return vec2(a, a * (0.88 + 0.26 * hs.y));
}
vec2 snowLayer(vec2 g, float n, float run, float kk, float on, vec4 k, float drawn) {
  float y = g.y - run;
  float row = floor(y);
  float x = g.x + hash21(row * 1.37 + kk * 13.0).x * 4.0;
  float col = floor(x);
  vec2 f = vec2(x - col, y - row);
  vec2 ch = vec2(mod(col, n), row) + kk * vec2(37.1, 91.7);
  vec2 c = snowFlake(f, ch, min(on, 1.0), k, drawn);
  if (on > 1.0) c += snowFlake(f, ch + vec2(19.7, 53.1), on - 1.0, k, drawn);
  return c;
}

void main() {
  ivec2 ip = ivec2(gl_FragCoord.xy);
  vec4 sc = texelFetch(uCol, ip, 0);
  float dep = texelFetch(uDep, ip, 0).r;
  vec2 nd = gl_FragCoord.xy / uRes * 2.0 - 1.0;
  vec3 dv = uFwd + uRight * (nd.x * uK.x) + uUp * (nd.y * uK.y);
  float dl = length(dv); vec3 rn = dv / dl;
  float distC = 1e9; // along this ray, to the land
  if (dep < 0.99999) distC = (exp2((dep * 2.0) / uFc) - 1.0) * dl; // the log depth undone: the distance along the view, then along this ray
  vec3 rl = lib(rn);
  vec3 disp = sc.rgb; // what is behind: the picture, the sky's included
  vec3 rgb = sc.rgb;

  if (uRain > 0.001) {
    float rain = 0.0;
    float sheetAt = 0.0;
    for (int i = 0; i < 4; i++) {
      float fi = float(i), far = fi / 3.0;
      float t = 60.0 * pow(2.4, fi);
      float vis = (1.0 - smoothstep(distC * 0.97, distC, t)) * smoothstep(100.0, 140.0, t); // the land in front of this layer hides it; walking, only the thin far layers (those are fine); the near streaks are particles
      if (vis <= 0.0) continue;
      vec3 q = rl; float pxA = uPxAng;
      float lean = atan(mix(0.06, 1.2, smoothstep(0.3, 1.0, uWind)));
      vec3 from = vec3(sin(lean), cos(lean), 0.0);
      float fromY = dot(q, from);
      float rAz = atan(q.x * from.y - q.y * from.x, q.z);
      float rEl = asin(clamp(fromY, -1.0, 1.0));
      float cosEl = sqrt(max(0.0, 1.0 - fromY * fromY));
      float sheet = vnoise(vec2(rAz * 2.6 + uT * 0.13, rEl * 0.8 + uT * 0.35));
      float colsV = 60.0 * pow(1.9, fi), dropsV = 1.2 * pow(1.6, fi), speed = 2.6 * pow(1.28, fi), len = 0.45 * pow(0.85, fi), wide = 2.2 * pow(0.78, fi);
      float cols = floor(TAU / 0.88 * colsV);
      float gx = rAz / TAU * cols;
      float colId = mod(floor(gx), cols) + fi * 57.0;
      vec2 hc = hash21(colId * 1.37 + fi * 91.0);
      float cyc = rEl / 0.88 * dropsV + uT * speed * (0.8 + 0.4 * hc.x) + hc.y * 13.0;
      float drop = fract(cyc);
      vec2 hp = hash21(colId * 2.71 + floor(cyc) * 7.31 + fi * 3.1);
      float there = step(1.0 - min((0.10 + 0.72 * uRain) * mix(0.55, 1.0, far), 0.55), hp.x);
      there *= step(fract(hc.x * 23.7 + hc.y * 5.1), cosEl);
      float colA = TAU / cols * max(cosEl, 0.3);
      float hw = max(wide * (0.86 / 720.0), pxA * 2.5) * 0.5 / colA;
      float x = abs(fract(gx) - 0.5 - (hp.y - 0.5) * (1.0 - 2.0 * hw));
      float line = smoothstep(hw, hw * 0.15, x);
      float l = len * (0.6 + 0.8 * fract(hp.x * 17.3));
      float streak = smoothstep(l, 0.0, drop) * smoothstep(0.0, 0.012, drop);
      rain += vis * there * line * streak * RAIN_FAINT * mix(0.40, 0.80, far) * (0.35 + 1.0 * fract(hp.y * 31.7)) * mix(1.0, 0.5 + sheet, far);
    }
    vec3 glint = mix(vec3(0.26, 0.29, 0.36), vec3(0.80, 0.84, 0.90), uDay);
    float over = smoothstep(-0.06, 0.06, dot(disp - glint, vec3(0.30, 0.59, 0.11)));
    vec3 c = mix(max(glint, disp), disp * 0.84, over);
    float w = clamp(rain, 0.0, 1.0) * (0.28 + 0.32 * uRain) * smoothstep(0.0, 0.02, uRain);
    rgb = rgb * (1.0 - w) + c * w;
  }

  if (uSnow > 0.001) {
    vec2 sq = rl.xz / (1.0 + max(rl.y, -0.4));
    vec2 gp = sq * 2.0 + vec2(uT * 0.45, uT * 0.12);
    float airA = vnoise(gp) - 0.5;
    float airB = vnoise(gp * 1.13 + vec2(31.7, 11.3)) - 0.5;
    float squall = vnoise(sq * 1.3 + vec2(uT * 0.045 + 5.0, 2.0 - uT * 0.011));
    float spd = length(uSnowVel);
    vec3 vd = uSnowVel / spd;
    vec3 tone = mix(vec3(0.52, 0.55, 0.62), vec3(0.97, 0.98, 1.0), uDay) * mix(1.0, 0.92, smoothstep(0.02, 0.80, rl.y));
    vec2 acc = vec2(0.0);
    float radius = 0.20 * mix(0.70, 1.0, uSnow);
    float fill = (0.08 + 0.90 * uSnow + uSnow * uSnow * uSnow) * mix(1.30, 0.65, uSnow);
    float swing = (0.14 + 0.08 * uWind) / TAU;
    for (int i = 0; i < 6; i++) {
      float fi = float(i);
      vec3 q = rl; float pxA = uPxAng, t;
      float along = clamp(dot(q, vd), -0.9998, 0.9998);
      float off = sqrt(1.0 - along * along);
      vec2 mp = vec2(atan(q.x * vd.y - q.y * vd.x, q.z), 0.5 * log((1.0 + along) / (1.0 - along))) / TAU;
      float lod = 0.5 - 2.4067 * log(off);
      float lodI = min(floor(lod), 4.0), lodF = lod - lodI;
      float across = spd * pow(off, 0.4);
      float drawn = 1.0 + 0.20 * across + 0.90 * max(across - 1.15, 0.0);
      float cols = 84.0 * pow(1.5152, fi - lodI);
      float vA = 0.34 * pow(0.78, fi - lodI);
      float px = pxA / (TAU * off);
      float open = smoothstep(0.02, 0.05, off);
      float kk = fi - lodI, at = fi + lodF;
      float far = clamp((at - 0.5) * 0.2, 0.0, 1.0);
      float n = floor(cols + 0.5);
      float cellPx = px * n;
      float wt = smoothstep(0.0, 0.5, at) * smoothstep(6.0, 5.5, at) * smoothstep(0.26, 0.12, cellPx) * open;
      t = 45.0 * pow(1.6, at);
      wt *= 1.0 - smoothstep(distC * 0.97, distC, t); // the land in front of this layer hides it
      float rad = radius;
      { wt *= smoothstep(40.0, 60.0, t); rad *= min(1.0, max(0.05 / t, 1.2 * uPxAng) / (2.0 * radius * TAU / n)); } // walking, only beyond 40 m, and each flake no larger than a particle's 5 cm at that distance (or about a pixel): fine distant snow, same density
      if (wt > 0.0) {
        float cs = cos(kk * 1.9), sn = sin(kk * 1.9);
        vec2 g = mp * n + kk * vec2(0.37, 0.61) + vec2(airA * cs + airB * sn, 0.35 * (airB * cs - airA * sn)) * (swing * vA * n);
        float shape = i < 3 ? 1.0 - smoothstep(2.0, 3.0, at) : 0.0;
        vec4 k = vec4(rad, shape, mix(0.30, 0.65, far), min(1.1 * cellPx, 0.20));
        float on = min(fill * mix(0.8, 1.4, sqrt(far)), 1.0 + smoothstep(2.5, 3.5, at));
        wt *= mix(1.0, 1.0, far) * mix(1.0, 0.9 + 0.9 * squall, far);
        acc += snowLayer(g, n, uSnowRun * vA * n / TAU, kk, on, k, drawn) * wt;
      }
    }
    float cov = acc.x, lum = acc.y;
    vec3 flake = tone * (lum / max(cov, 1e-4));
    flake += uSunTone * (0.30 * uSunVis * uDay * exp(-acos(clamp(dot(rn, uSun), -1.0, 1.0)) * 2.5));
    float w = clamp(cov, 0.0, 1.0) * 0.92 * smoothstep(0.0, 0.06, uSnow);
    rgb = rgb * (1.0 - w) + flake * w;
  }
  o = vec4(rgb, 1.0);

}
