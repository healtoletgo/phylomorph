// ── The shadow of the sky's clouds on the ground ──
// One layer of the shadow map (shadow.ts): for each ground texel, the share of the sun's light the clouds let through (1 clear, 0 none). A
// texel's sun ray climbs to each cloud layer's height and reads that layer's cloud THERE, from the same functions and the same drift
// (u_windOff, u_evo) the sky draws it with, so every shadow belongs to a cloud the sky shows and moves with it. Only the cloud's density
// is read: no light, no march. The layers' heights are the world's scale for the sky's planes (uv = metres over height, times the plane's alt).
// The cumulus's constants repeat pass/clouds.glsl (CU_*) and its reading, pass/low.glsl: change them together.
uniform vec4 u_map; // the map's centre (land axes: x east, z south, metres from the eye), its extent, and a texel's size, metres

// the plane at height h (m over the eye) where the sun ray from the ground point d (sky axes, metres from the eye) crosses it, in the sky's own plane coordinates (genera.glsl planeUV)
vec2 planeAt(vec2 d, vec2 sunH, float h, float alt, float wind) {
  return (d + sunH * h) / h * alt + vec2(wind, wind * 0.15);
}

const float H_ST = 600.0, H_SC = 1300.0, H_CU = 1500.0, H_NS = 2500.0, H_AS = 4500.0, H_AC = 5500.0;
const float ALT_HIGH = 3.2, ALT_MID = 1.8, ALT_LOW = 0.95;
const float CU_L = 2.0;
const float CU_ALT = ALT_LOW * 2.5 / CU_L;
const float CU_STR = 1.15, CU_K = 1.0, CU_LEAN = 0.35, CU_M = 0.15, CU_W = 0.06;

void main() {
  vec2 uv = gl_FragCoord.xy / u_frame.zw;
  vec2 land = u_map.xy + (uv - 0.5) * u_map.z;
  vec2 d = vec2(land.x, -land.y); // the sky's z runs the other way
  vec3 sunDir = dirFromAngles(u_sun.x, u_sun.y);
  vec2 sunH = sunDir.xz / max(sunDir.y, 0.05);
  float T = 1.0;
  float churn = clamp(u_wind * 0.9, 0.0, 1.0);
  float texel = u_map.w;

  if (u_low.z > 0.02) { // Cumulus, as pass/low.glsl reads it: the base plane, the crown's, the lumps between
    float edge = 0.88 - u_low.z * 0.52 + 0.12 * smoothstep(0.10, 0.60, u_low.w);
    float solid = smoothstep(0.02, 0.30, u_low.z);
    float cuRamp = (0.08 + 0.14) * 0.6; // (overhead: the sky's ramp widens toward the horizon)
    float cuSoft = 0.07;
    {
      vec2 puv = planeAt(d, sunH, H_CU, ALT_LOW * 2.5, u_windOff * 0.7);
      float patchy = fbm2(puv * 0.045 + 61.0) - 0.5;
      edge += patchy * 0.34 * (1.0 - smoothstep(0.55, 0.9, u_low.z));
    }
    vec2 cuStr = vec2(1.0 / CU_STR, 1.0);
    vec2 cuv = planeAt(d, sunH, H_CU, CU_ALT, u_windOff / CU_L) * cuStr;
    vec2 tuv = (planeAt(d, sunH, H_CU * (1.0 + CU_K), CU_ALT * (1.0 + CU_K), u_windOff / CU_L) + vec2(CU_LEAN * CU_K * CU_ALT, 0.0)) * cuStr;
    vec2 q0, q1;
    float fb, ft;
    vec4 dl = cuField(cuv, churn, vec2(0.0, 1.0), edge, edge - CU_M - 0.01, false, q0, fb);
    vec4 tl = cuField(tuv, churn, vec2(0.0, 1.0), edge, edge - cuSoft - 0.05, false, q1, ft);
    float f0 = dl.w, f1 = tl.w;
    float hmax = max(dl.x, edge - CU_M) - edge;
    for (int k = 1; k < 4; k++) {
      float u = float(k) / 3.0;
      float lk = cuLump(mix(q0, q1, u));
      hmax = max(hmax, mix(mix(f0, f1, u), lk, CU_ENV) - edge - CU_W * u * u);
    }
    float den = smoothstep(-cuSoft - 0.01, cuRamp - cuSoft, hmax) * solid;
    T *= 1.0 - 0.92 * den;
  }
  if (u_low.y > 0.001) { // Stratocumulus
    vec2 g = granular(planeAt(d, sunH, H_SC, ALT_LOW * 1.9, u_windOff * 1.2), 1.22, 0.5, 0.78, vec2(0.0, 1.0));
    T *= 1.0 - 0.85 * g.x * u_low.y * 0.95;
  }
  if (u_low.x > 0.001) { // Stratus
    vec2 s = stratiform(planeAt(d, sunH, H_ST, ALT_LOW * 0.5, u_windOff * 1.2), 0.45, 0.45);
    float lowBias = mix(1.0, 0.40, smoothstep(0.05, 0.55, sunDir.y));
    T *= 1.0 - 0.8 * s.x * u_low.x * lowBias * 0.95;
  }
  if (u_mid.z > 0.001) { // Nimbostratus
    vec2 s = stratiform(planeAt(d, sunH, H_NS, ALT_MID * 0.30, u_windOff * 0.6), 0.10, 1.0);
    T *= 1.0 - 0.95 * s.x * u_mid.z * 0.99;
  }
  if (u_mid.x > 0.001) { // Altostratus: a veil, the sun through frosted glass
    vec2 s = stratiform(planeAt(d, sunH, H_AS, ALT_MID * 0.55, u_windOff * 0.6), 0.50, 0.35);
    T *= 1.0 - 0.6 * s.x * u_mid.x * 0.95;
  }
  if (u_mid.y > 0.001) { // Altocumulus, the grains
    vec2 uvA = planeAt(d, sunH, H_AC, ALT_MID * 2.2, u_windOff * 0.6);
    vec4 g = flocks(uvA, 10.0, 0.85, 0.40, u_mid.y, 2.4, vec2(0.0, 1.0), false, vec2(texel / H_AC * ALT_MID * 2.2));
    T *= 1.0 - 0.7 * g.x;
  }
  fragColor = vec4(T, 0.0, 0.0, 1.0);
}
