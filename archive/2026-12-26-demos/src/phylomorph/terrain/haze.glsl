// The weather on a surface, one function for land and water: the first terrain page's visibility law (HAZE_GLSL hazeAmt), the haze colour from the sky cube's
// colour of the clear sky's horizon in the view direction (so far land is the sky's own colour and leaves no band at the horizon), and the lightning on the library's clock and hash.
// Rain and snow do not fog: the visibility alone says how far one sees.
// the frame block (uT, uBeta, uThunder, uSeedL, uEyeY ...) is declared at the shader's head
// the haze lives low: even up to HAZE_TOP metres, thinning above it with a scale height of HAZE_SCALE. A path wholly below HAZE_TOP (every walking
// view) is hazed by its length, as before; a path down from high above (Above) only by the air it crosses.
const float HAZE_TOP = 3000.0, HAZE_SCALE = 1500.0;
float airBelow(float h) { return h < HAZE_TOP ? h : HAZE_TOP + HAZE_SCALE * (1.0 - exp(-(h - HAZE_TOP) / HAZE_SCALE)); }
float hazeLength(vec3 vP) {
  float d = length(vP), a = uEyeY, b = uEyeY + vP.y;
  if (abs(a - b) < 1.0) return d * (a < HAZE_TOP ? 1.0 : exp(-(a - HAZE_TOP) / HAZE_SCALE));
  return d * abs(airBelow(a) - airBelow(b)) / abs(a - b);
}
uniform samplerCube uCube; // the sky by bearing, display-encoded (the water's mirror)
uniform sampler2D uAmb; // the sky's light, linear, one row: sky, ground, horizon, the clear horizon, then the clear sky's colour at AIR_N bearings (sky.ts)
const int AIR_N = 32;
float hazeAmt(float d) { return 1.0 - exp(-uBeta * d); } // Koschmieder: the contrast left at the visibility V is 2% (beta = 3.912 / V; 0 for infinity), so the fade is exp(-beta d) at every distance
// The air's colour toward a bearing: the one colour the far land melts into. It is the clear sky's own colour at the horizon (brighter and warmer toward the sun), smooth round
// the compass and never the shape of a cloud; the cloud cover dims and greys it as it dims the day (the cloudy horizon's light over the clear horizon's).
vec3 airAt(vec3 d) {
  float u = atan(-d.z, d.x) / 6.2831853 * float(AIR_N) - 0.5, f = fract(u);
  int i0 = int(floor(u)), i1 = i0 + 1;
  i0 = (i0 % AIR_N + AIR_N) % AIR_N; i1 = (i1 % AIR_N + AIR_N) % AIR_N;
  vec3 clear = mix(texelFetch(uAmb, ivec2(4 + i0, 0), 0).rgb, texelFetch(uAmb, ivec2(4 + i1, 0), 0).rgb, f);
  vec3 cloudy = texelFetch(uAmb, ivec2(2, 0), 0).rgb, clearH = texelFetch(uAmb, ivec2(3, 0), 0).rgb;
  const vec3 L = vec3(0.2126, 0.7152, 0.0722);
  float dim = clamp(dot(cloudy, L) / max(dot(clearH, L), 1e-4), 0.0, 1.0);
  vec3 air = clear * dim;
  return mix(air, vec3(dot(air, L)), 0.6 * uCover); // greyed as the cover thickens
}
float hash11w(float n) { return fract(sin(n) * 43758.5453123); }
float flashOf() { float c = floor(uT * 0.55) + uSeedL, ph = fract(uT * 0.55), p1 = hash11w(c); return p1 > mix(1.05, 0.55, uThunder) ? exp(-ph * 9.0) * (0.65 + 0.35 * sin(ph * 70.0 + p1 * 30.0)) : 0.0; }
const vec3 FLASH = vec3(0.85, 0.9, 1.1);
// col: the lit surface; vP: metres from the eye; flashAdd: what a flash adds to this surface (the caller's: it lights land and water differently)
vec3 weathered(vec3 col, vec3 vP, vec3 flashAdd) {
  vec3 hor = airAt(vP);
  col += flashAdd;
  return mix(col, hor + FLASH * flashOf() * 0.35, hazeAmt(hazeLength(vP))); // a flash lights the air too
}
// The sun's direct light the clouds let through at a world point P (x, height, z), from the clouds' shadow map (sky/shadow.ts): 1 in the clear, less in a cloud's shadow.
// The key light's colour is already dimmed by the cover (sky/lights.ts, 1 - 0.75 cover: the mean of what a sky of that cover lets through), so the map's value is taken against
// that mean (`dim`): a gap in the clouds shows the sun at the clear sky's strength, a shadow dark, and the ground on the whole the mean as before. Outside the map it is the mean,
// so nothing steps at its edge, and under a full overcast (uSunVis 0) it is 1: the sky's dimming alone, no pattern.
uniform highp sampler2DArray uShadow;
float cloudSun(vec3 P) {
  if (uShadowN.w <= 0.0) return 1.0;
  vec2 q = P.xz - uSun.xz / max(uSun.y, 0.05) * (P.y - uEyeY); // along the sun's ray to the map's plane, the eye's level
  float dim = max(1.0 - 0.75 * uCover, 0.25);
  vec2 un = (q - uShadowN.xy) / uShadowN.z + 0.5, uf = (q - uShadowF.xy) / uShadowF.z + 0.5;
  float mn = max(abs(un.x - 0.5), abs(un.y - 0.5)), mf = max(abs(uf.x - 0.5), abs(uf.y - 0.5));
  float t = mix(dim, texture(uShadow, vec3(uf, 1.0)).r, 1.0 - smoothstep(0.38, 0.5, mf));
  if (mn < 0.5) t = mix(t, texture(uShadow, vec3(un, 0.0)).r, 1.0 - smoothstep(0.35, 0.5, mn));
  return mix(1.0, t / dim, uShadowN.w * uSunVis);
}
