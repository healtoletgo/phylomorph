// The water lab's shaders. Three passes: FS_FIELD sums the features into the flow u and the relief h (a texture over the lab);
// FS_SKY draws the lab's world (sky, banks, rocks, bed) behind; VS_WATER and FS_WATER draw the water: a dense mesh displaced
// by h, normals from h plus the ripples, reflection and refraction raymarched against the lab's analytic banks and rocks.
const HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
const float LX = 60.0;
const float LY = 20.0;
const float PI = 3.14159265;
`;

export const VS_FULL = `${HEAD}
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

/** the features: a 3 x MAX RGBA32F texture, packed by pack() in water-kernel.ts. Output: h, ux, uy. */
export const FS_FIELD = `${HEAD}
uniform sampler2D uFeat;
uniform int uN;
uniform float uTime;
uniform vec2 uSize;
out vec4 o;
float wrapx(float d) { return mod(d + LX * 0.5, LX) - LX * 0.5; }
void main() {
  vec2 p = gl_FragCoord.xy / uSize * vec2(LX, LY);
  float h = 0.0;
  vec2 u = vec2(0.0);
  for (int i = 0; i < 32; i++) {
    if (i >= uN) break;
    vec4 t0 = texelFetch(uFeat, ivec2(0, i), 0);
    vec4 t1 = texelFetch(uFeat, ivec2(1, i), 0);
    vec4 t2 = texelFetch(uFeat, ivec2(2, i), 0);
    int kind = int(t0.x + 0.5) - 1;
    vec2 pos = t0.yz;
    float ang = t0.w;
    float env = t2.x;
    vec2 dir = vec2(cos(ang), sin(ang));
    vec2 perp = vec2(-dir.y, dir.x);
    vec2 d = p - pos;
    d.x = wrapx(d.x);
    if (kind == 0) { // stream: width, speed, bend, bendLength; from, to
      float along = dot(d, dir);
      float k = 2.0 * PI / t1.w;
      float across = dot(d, perp) - t1.z * sin(k * along);
      float slope = t1.z * k * cos(k * along);
      vec2 fd = normalize(dir + perp * slope);
      float w = exp(-pow(across / (0.5 * t1.x), 4.0));
      float ext = smoothstep(t2.y, t2.y + 4.0, p.x) * (1.0 - smoothstep(t2.z - 4.0, t2.z, p.x));
      u += fd * (t1.y * env * w * ext);
    } else if (kind == 1) { // vortex: radius, circulation, rate, height
      float r = length(d);
      float rc = t1.x;
      float f = 1.0 - exp(-r * r / (rc * rc));
      float inv = r > 1e-3 ? 1.0 / (2.0 * PI * r) : 0.0;
      u += (vec2(-d.y, d.x) * (t1.y * env) + d * (t1.z * env)) * (inv * f);
      h += t1.w * env * exp(-pow(r / (1.5 * rc), 2.0));
    } else if (kind == 2) { // wave: length, height, speed; radius, width
      float along = dot(d, dir);
      float across = dot(d, perp);
      float th = 2.0 * PI * (along - t1.z * uTime) / t1.x;
      float prof = 0.82 * (cos(th) + 0.2 * cos(2.0 * th - 0.6));
      float en = exp(-pow(across / max(t2.z, 0.1), 2.0));
      if (t1.w > 0.0) en *= exp(-pow(along / t1.w, 2.0));
      h += t1.y * env * prof * en;
    } else if (kind == 3) { // ramp: width, height, vee, span; length
      vec2 q = vec2(dot(d, dir), dot(d, perp));
      float s = q.x - t1.z * abs(q.y);
      float w = t1.x;
      float H = t1.y * env;
      float span = max(t1.w, 0.5);
      float se = 1.0 - smoothstep(0.7 * span, span, abs(q.y));
      float L = max(t2.y, 1.0);
      h += H * smoothstep(-w, w, s) * exp(-max(s, 0.0) / L) * se;
      if (H > 0.0) {
        float ud = exp(-max(s, 0.0) / (0.5 * L)) * smoothstep(0.0, 1.5 + w, s);
        h += H * 0.38 * ud * sin(2.0 * PI * s / (2.8 + 2.0 * w)) * se;
      }
      u += dir * (-H * 2.4 * exp(-pow(s / (0.9 * w + 0.4), 2.0)) * se);
    }
  }
  o = vec4(h, u, 1.0);
}`;

/** the sky with clouds and a sun (shared by the pool, water-pool-glsl.ts) */
export const SKY_LIB = `
uniform float uTime;
const vec3 SUN = vec3(0.72, 0.64, 0.30);
float hash(vec2 p) {
  p = fract(p * vec2(0.1031, 0.1030));
  p += dot(p, p.yx + 33.33);
  return fract((p.x + p.y) * p.x) * 2.0 - 1.0;
}
vec3 noised(vec2 x) {
  vec2 i = floor(x);
  vec2 f = fract(x);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  vec2 du = 30.0 * f * f * (f * (f - 2.0) + 1.0);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  float k1 = b - a;
  float k2 = c - a;
  float k4 = a - b - c + d;
  return vec3(a + k1 * u.x + k2 * u.y + k4 * u.x * u.y, du * vec2(k1 + k4 * u.y, k2 + k4 * u.x));
}
float fbm(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) {
    s += a * noised(p).x;
    p = p * 2.03 + vec2(17.1, 9.2);
    a *= 0.5;
  }
  return s;
}
vec3 sky(vec3 rd) {
  float h = max(rd.z, 0.0);
  vec3 col = mix(vec3(0.98, 0.94, 0.86), vec3(0.04, 0.16, 0.50), pow(h, 0.3));
  vec2 uv = rd.xy / (h + 0.28) * 0.42 + vec2(uTime * 0.01, 0.0);
  float c = fbm(uv) * 0.5 + 0.5;
  float cl = smoothstep(0.55, 0.68, c) * smoothstep(0.0, 0.08, rd.z);
  float lit = clamp(0.5 + 0.9 * (fbm(uv + SUN.xy * 0.12) - fbm(uv)), 0.0, 1.0);
  vec3 cc = mix(vec3(0.34, 0.40, 0.52), vec3(1.15, 1.08, 1.0), lit);
  col = mix(col, cc, cl * 0.9);
  float sd = max(dot(rd, normalize(SUN)), 0.0);
  col += vec3(1.0, 0.92, 0.78) * (pow(sd, 700.0) * 14.0 + pow(sd, 90.0) * 1.4 + pow(sd, 14.0) * 0.45) * (1.0 - cl * 0.8);
  return col;
}
`;

/** part one's world, in common: the sky, banks, rocks, and a ray against them */
const WORLD = `${SKY_LIB}
const vec4 ROCKS[4] = vec4[4](vec4(14.0, 10.5, -0.8, 1.1), vec4(33.0, 6.5, -1.55, 1.0), vec4(46.0, 13.5, -1.45, 0.9), vec4(24.0, 15.0, -1.25, 0.8));
float terr(vec2 p) {
  float a = abs(p.y - 10.0);
  if (a < 10.0) {
    float c = a / 10.0;
    return -(0.6 + 1.2 * (1.0 - c * c));
  }
  float d = a - 10.0;
  float side = p.y < 10.0 ? 0.0 : 1.7;
  return -0.6 + 0.2 * d + 0.014 * d * d + 0.12 * d * sin(p.x * 0.11 + side) + 0.25 * noised(p * 0.08 + side).x * min(d, 5.0);
}
vec3 terrNormal(vec2 p) {
  vec2 e = vec2(0.15, 0.0);
  return normalize(vec3(terr(p - e.xy) - terr(p + e.xy), terr(p - e.yx) - terr(p + e.yx), 2.0 * e.x));
}
// the nearest hit of a ray on the world: t, and which thing (1 bank or bed, 2 a rock); -1 for none
float hit(vec3 ro, vec3 rd, float tmax, out int what, out vec3 n) {
  float best = tmax;
  what = -1;
  n = vec3(0.0, 0.0, 1.0);
  for (int i = 0; i < 4; i++) {
    vec3 oc = ro - ROCKS[i].xyz;
    float b = dot(oc, rd);
    float c = dot(oc, oc) - ROCKS[i].w * ROCKS[i].w;
    float disc = b * b - c;
    if (disc > 0.0) {
      float t = -b - sqrt(disc);
      if (t > 0.0 && t < best) {
        best = t;
        what = 2;
        n = normalize(oc + rd * t);
      }
    }
  }
  float t = 0.05;
  float pt = 0.0;
  float prevAbove = 1.0;
  for (int i = 0; i < 110; i++) {
    vec3 p = ro + rd * t;
    if (t > best) break;
    if (p.z > 16.0 && rd.z > 0.0) break;
    float g = p.z - terr(p.xy);
    if (g < 0.0) {
      float lo = pt;
      float hi = t;
      for (int k = 0; k < 6; k++) {
        float m = 0.5 * (lo + hi);
        vec3 q = ro + rd * m;
        if (q.z - terr(q.xy) < 0.0) hi = m; else lo = m;
      }
      if (hi < best) {
        best = hi;
        what = 1;
        n = terrNormal((ro + rd * hi).xy);
      }
      break;
    }
    pt = t;
    t += max(0.08, min(0.02 * t, 2.5) + 0.3 * g * 0.35);
  }
  return best;
}
vec3 shadeWorld(vec3 ro, vec3 rd, float t, int what, vec3 n) {
  vec3 horizon = vec3(0.80, 0.84, 0.88);
  if (what < 0) return sky(rd);
  vec3 p = ro + rd * t;
  float lit = 0.30 + 0.70 * max(dot(n, normalize(SUN)), 0.0);
  float tex = 0.5 + 0.5 * noised(p.xy * 0.9).x * 0.5 + 0.25 * noised(p.xy * 3.1).x;
  vec3 base = what == 2 ? vec3(0.26, 0.26, 0.27) : vec3(0.19, 0.19, 0.20) * (0.8 + 0.4 * tex);
  float wet = 1.0 - smoothstep(0.0, 0.45, p.z);
  base *= 1.0 - 0.35 * wet;
  vec3 c = base * (lit * vec3(1.0, 0.97, 0.93) + 0.10 * sky(n) * 1.2);
  float fog = 1.0 - exp(-t * 0.0012);
  return mix(c, horizon * 0.95, fog);
}
`;

/** the world behind the water: the sky, the banks, the rocks */
export const FS_SKY = `${HEAD}
uniform vec3 uEye;
uniform vec3 uF;
uniform vec3 uR;
uniform vec3 uU;
uniform vec2 uTan;
uniform vec2 uRes;
out vec4 o;
${WORLD}
void main() {
  vec2 q = (gl_FragCoord.xy / uRes) * 2.0 - 1.0;
  vec3 rd = normalize(uF + uR * (q.x * uTan.x) + uU * (q.y * uTan.y));
  int what;
  vec3 n;
  float t = hit(uEye, rd, 600.0, what, n);
  vec3 c = shadeWorld(uEye, rd, t, what, n);
  o = vec4(pow(c / (1.0 + 0.12 * c), vec3(1.0 / 2.2)), 1.0);
}`;

export const VS_WATER = `${HEAD}
uniform mat4 uVP;
uniform sampler2D uField;
uniform vec4 uMesh; // x0, y0, cell, columns
out vec3 vP;
void main() {
  int q = gl_VertexID / 6;
  int c = gl_VertexID - q * 6;
  int cx = int(uMesh.w);
  int ix = q - (q / cx) * cx;
  int iy = q / cx;
  vec2 corner = c == 0 ? vec2(0.0, 0.0) : c == 1 ? vec2(1.0, 0.0) : c == 2 ? vec2(0.0, 1.0) : c == 3 ? vec2(0.0, 1.0) : c == 4 ? vec2(1.0, 0.0) : vec2(1.0, 1.0);
  vec2 p = uMesh.xy + (vec2(float(ix), float(iy)) + corner) * uMesh.z;
  float h = textureLod(uField, clamp(p / vec2(LX, LY), 0.0, 1.0), 0.0).x;
  vP = vec3(p, h);
  gl_Position = uVP * vec4(vP, 1.0);
}`;

export const FS_WATER = `${HEAD}
in vec3 vP;
uniform vec3 uEye;
uniform sampler2D uField;
uniform vec2 uTexel;
uniform float uRipple;
out vec4 o;
${WORLD}
vec4 F(vec2 p) { return textureLod(uField, clamp(p / vec2(LX, LY), 0.0, 1.0), 0.0); }

// the ripples: noise carried along u in two phases, stretched along the flow by the flow's own strain and convergence
vec2 ripples(vec2 p, vec2 u, float amp, float stretch, vec2 dir, float dist) {
  vec2 perp = vec2(-dir.y, dir.x);
  const float T = 2.4;
  float fa = fract(uTime / T);
  float fb = fract(uTime / T + 0.5);
  float wa = 1.0 - abs(2.0 * fa - 1.0);
  float wb = 1.0 - wa;
  vec2 g = vec2(0.0);
  for (int ph = 0; ph < 2; ph++) {
    float f = ph == 0 ? fa : fb;
    float w = ph == 0 ? wa : wb;
    vec2 pa = p - u * (f * T) + vec2(float(ph) * 7.3, float(ph) * 3.1);
    vec2 q = vec2(dot(pa, dir) / stretch, dot(pa, perp));
    vec3 n1 = noised(q * 0.9);
    vec3 n2 = noised(q * 2.2 + 11.0);
    vec2 gq = n1.yz * 1.0 + n2.yz * 0.45; // slope in the stretched frame, per unit q
    gq.x /= stretch;
    g += w * (dir * gq.x + perp * gq.y);
  }
  return g * amp * uRipple;
}

void main() {
  vec3 P = vP;
  vec3 V = P - uEye;
  float dist = length(V);
  vec3 rd = V / dist;
  // the water ends at the bank, and a rock in front hides it
  if (P.z < terr(P.xy) + 0.01) discard;
  for (int i = 0; i < 4; i++) {
    vec3 oc = uEye - ROCKS[i].xyz;
    float b = dot(oc, rd);
    float c = dot(oc, oc) - ROCKS[i].w * ROCKS[i].w;
    float disc = b * b - c;
    if (disc > 0.0 && -b - sqrt(disc) > 0.0 && -b - sqrt(disc) < dist - 0.02) discard;
  }
  vec2 p = P.xy;
  float e = 0.22;
  float hx = (F(p + vec2(e, 0.0)).x - F(p - vec2(e, 0.0)).x) / (2.0 * e);
  float hy = (F(p + vec2(0.0, e)).x - F(p - vec2(0.0, e)).x) / (2.0 * e);
  vec2 u = F(p).yz;
  // the flow's own strain, shear and convergence decide the ripples
  float e2 = 0.5;
  vec2 uxp = F(p + vec2(e2, 0.0)).yz;
  vec2 uxm = F(p - vec2(e2, 0.0)).yz;
  vec2 uyp = F(p + vec2(0.0, e2)).yz;
  vec2 uym = F(p - vec2(0.0, e2)).yz;
  float dudx = (uxp.x - uxm.x) / (2.0 * e2);
  float dvdx = (uxp.y - uxm.y) / (2.0 * e2);
  float dudy = (uyp.x - uym.x) / (2.0 * e2);
  float dvdy = (uyp.y - uym.y) / (2.0 * e2);
  float div = dudx + dvdy;
  float vort = dvdx - dudy;
  float strain = 0.5 * length(vec2(dudx - dvdy, dvdx + dudy));
  float sp = length(u);
  vec2 dir = sp > 0.02 ? u / sp : vec2(1.0, 0.0);
  float dsp = (length(uxp) - length(uxm)) / (2.0 * e2) * dir.x + (length(uyp) - length(uym)) / (2.0 * e2) * dir.y;
  float shear = abs(vort) + strain;
  float conv = max(-div, 0.0);
  float activity = 0.12 * smoothstep(0.1, 1.6, sp) + 0.9 * smoothstep(0.08, 0.9, shear) + 0.8 * smoothstep(0.0, 0.6, conv);
  float calm = 1.0 - smoothstep(0.06, 0.30, dsp); // smooth where the flow accelerates
  float amp = 0.07 * activity * calm * (1.0 - smoothstep(40.0, 130.0, dist));
  float stretch = 1.0 + 6.0 * smoothstep(0.1, 1.0, shear + conv) + 2.0 * smoothstep(0.4, 2.5, sp);
  vec2 rip = ripples(p, u, amp, stretch, dir, dist);
  vec3 N = normalize(vec3(-hx - rip.x, -hy - rip.y, 1.0));
  N = normalize(mix(N, vec3(0.0, 0.0, 1.0), smoothstep(50.0, 220.0, dist)));
  float cosi = clamp(dot(-rd, N), 0.001, 1.0);
  float fres = 0.02 + 0.98 * pow(1.0 - cosi, 5.0);
  // reflection
  vec3 rl = reflect(rd, N);
  rl.z = max(rl.z, 0.015);
  rl = normalize(rl);
  int w1;
  vec3 n1;
  float t1 = hit(P + N * 0.02, rl, 500.0, w1, n1);
  vec3 refl = shadeWorld(P, rl, t1, w1, n1);
  // refraction down to the bed
  vec3 rf = refract(rd, N, 1.0 / 1.33);
  int w2;
  vec3 n2;
  float t2 = hit(P - N * 0.02, rf, 12.0, w2, n2);
  vec3 bed = w2 == 2 ? vec3(0.44) : vec3(0.36, 0.35, 0.32);
  float lit = 0.35 + 0.55 * max(dot(w2 < 0 ? vec3(0.0, 0.0, 1.0) : n2, normalize(SUN)), 0.0);
  vec3 tint = vec3(0.55, 0.80, 0.78);
  vec3 absorb = exp(-vec3(0.55, 0.20, 0.16) * t2);
  vec3 deep = vec3(0.006, 0.030, 0.034);
  vec3 refr = bed * lit * 0.8 * absorb + deep * (1.0 - absorb) * 1.6 + deep * 0.5 * tint;
  vec3 c = mix(refr, refl, clamp(fres * 1.25 + 0.03, 0.0, 1.0));
  float fog = 1.0 - exp(-dist * 0.0022);
  c = mix(c, vec3(0.76, 0.80, 0.84), fog);
  o = vec4(pow(c / (1.0 + 0.12 * c), vec3(1.0 / 2.2)), 1.0);
}`;
