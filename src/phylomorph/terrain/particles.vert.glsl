// Rain and snow as particles only, ported from the first terrain page (PART_VS, SPL_VS): instanced billboards in boxes round the eye (near, middle, far shells), and
// ring splashes on the water. World positions are absolute (the eye is at uOrg, uEyeY); the ground is hidden by the height stack and the land's depth.
// Compiled with BAKE and NOMAIN: the height stack's tap and Hat come from land.vert.glsl, whose main is left out.
#define uEye vec3(uOrg.x, uEyeY, uOrg.y)
uniform float uRainMode, uFar;
vec3 h3(float n) { vec3 p3 = fract(vec3(n) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xxy + p3.yzz) * p3.zyx); }
float lean() { return mix(0.06, 1.2, smoothstep(0.3, 1.0, uWind)); } // the library's rain lean (tan), snow leans the same way, less
vec4 project(vec3 w) { // the land's own projection and log depth
  vec3 p = w - uEye;
  float d = dot(p, uFwd);
  return vec4(dot(p, uRight) * uScale.x, dot(p, uUp) * uScale.y, (log2(max(1e-6, 1.0 + d)) * uFc - 1.0) * d, d);
}
out vec2 vQ; out float vA; out float vS;
#ifdef SPLASH
void main() {
  int i = gl_InstanceID; bool near = (i & 1) == 0; float B = near ? 36.0 : 110.0;
  vec2 c = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2.0 - 1.0; vQ = c;
  vec3 s = h3(float(i) * 2.3 + 0.7);
  float cyc = uT / (0.35 + 0.5 * s.y) + s.z * 40.0, id = floor(cyc), ph = cyc - id;
  vec3 hv = h3(float(i) * 3.1 + id * 7.7 + 1.3);
  vec2 rel = mod(hv.xy * B - uEye.xz, B) - 0.5 * B;
  vec2 xz = uEye.xz + rel;
  float hl = Hat(xz, 1.0);
  float d = length(vec3(rel.x, uSea - uEye.y, rel.y));
  vA = (1.0 - smoothstep(0.38 * B, 0.5 * B, max(abs(rel.x), abs(rel.y)))) * pow(1.0 - ph, 1.5) * 0.9;
  if (hl > uSea - 0.05 || d < 0.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float r = (0.05 + 0.4 * ph) * (0.7 + 0.6 * hv.z);
  vec3 pos = vec3(xz.x + c.x * r * 1.2, uSea + 0.01 + 0.0008 * d, xz.y + c.y * r * 1.2);
  vA *= exp(-uFogK * d);
  gl_Position = project(pos);
}
#else
void main() {
  int i = gl_InstanceID; int cls = i % 10; float B = cls < 1 ? 8.0 : (cls < 4 ? 26.0 : 120.0); // 10% in the near box (close blur), 30% at 26 m, 60% at 120 m: the middle is the bulk
  vec2 c = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2.0 - 1.0; vQ = c;
  vec3 s = h3(float(i) * 1.7 + 0.3);
  if (uFar > 0.5) { // far shells: 120 m to 3 km, distance log-uniform (a dot's screen density stays even), direction across the view's lower sky, fixed in the world
    vec3 s2 = h3(float(i) * 2.9 + 5.1);
    float r = 120.0 * pow(25.0, s.x), az = s2.x * 6.28318, ey = mix(-0.55, 0.35, s2.y);
    vec3 dir = vec3(cos(az) * sqrt(1.0 - ey * ey), ey, sin(az) * sqrt(1.0 - ey * ey));
    float fl = uRainMode > 0.5 ? 9.0 : 1.1, H = 80.0 + 0.12 * r;
    vec3 w = uEye + dir * r; w.y += H * (0.5 - fract(s.y + fl * uT / H)) ;
    vA = exp(-uFogK * r); float px = uPx * r;
    vec3 pos;
    if (uRainMode > 0.5) { float wu = 0.8 * px, L = 7.0 * px, u = c.y * 0.5 + 0.5; pos = w + vec3(WIND_DIR.x * lean() * 0.3, -1.0, WIND_DIR.y * lean() * 0.3) * (L * u) + uRight * c.x * wu; vA *= 0.5 * (1.0 - 0.7 * u); vQ = vec2(c.x, 0.0); }
    else { pos = w + (uRight * c.x + uUp * c.y) * 1.1 * px; vA *= 0.8; vS = 0.0; }
    gl_Position = project(pos); return;
  }
  float fall = uRainMode > 0.5 ? 9.0 * (0.85 + 0.3 * s.z) : 0.9 + 0.7 * s.z;
  float ln = uRainMode > 0.5 ? lean() : 1.4 * pow(clamp(uWind, 0.0, 1.0), 1.3);
  vec3 vel = vec3(WIND_DIR.x * fall * ln, -fall, WIND_DIR.y * fall * ln); // the rain and snow fall downwind (wind.glsl), as the clouds drift
  vec3 p = s * B + vel * uT;
  if (uRainMode < 0.5) { float ph = uT * (0.5 + s.x) + s.y * 6.2832; p.x += 0.5 * sin(ph); p.z += 0.5 * cos(ph * 0.83 + s.z * 6.2832); p.y += 0.12 * sin(ph * 2.1); }
  vec3 rel = mod(p - uEye, B) - 0.5 * B;
  vec3 w = uEye + rel;
  float hl = Hat(w.xz, 1.0);
  float edge = 1.0 - smoothstep(0.38 * B, 0.5 * B, max(max(abs(rel.x), abs(rel.y)), abs(rel.z)));
  float d = length(rel);
  vA = edge;
  float nf = 1.0 - smoothstep(3.0, 12.0, d); vS = nf; // near: out of focus, fainter
  if (w.y < max(hl, uSea) + 0.02 || d < 0.25) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float px = uPx * d;
  vec3 pos;
  if (uRainMode > 0.5) {
    vec3 ax = normalize(vel), te = normalize(uEye - w), side = normalize(cross(ax, te));
    float wid = 0.005 + 0.004 * s.x, wu = max(wid, 0.9 * px), L = fall / 40.0 * (0.8 + 0.4 * s.y), al = 0.5 * (c.y * 0.5 + 0.5);
    pos = w - ax * (L * (c.y * 0.5 + 0.5)) + side * c.x * wu;
    vA *= min(1.0, wid / wu) * (1.0 - 0.75 * (c.y * 0.5 + 0.5)) * 1.3 * (1.0 - 0.7 * nf);
    vQ = vec2(c.x, 0.0);
  } else {
    float r = 0.015 + 0.02 * s.x * s.x, ru = max(r, 1.3 * px) * (1.0 + 1.5 * nf); // a flake is 3-7 cm across; its screen size is that over its distance
    pos = w + (uRight * c.x + uUp * c.y) * ru * 1.25;
    vA *= min(1.0, (r * r) / (ru * ru) * 4.0 * (1.0 - 0.8 * nf));
  }
  vA *= exp(-uFogK * d);
  gl_Position = project(pos);
}
#endif
