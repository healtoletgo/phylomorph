// gullies.glsl: our own. The page's `gullies` filter. Uniforms (uV, in the op's order): scale (widest gully, in L: the land's radius), octaves, gain, depth, slope
// (degrees, 0 = every slope), sharpness (0 cosine .. 1 triangle crests). uSlope converts metres per uv to tan(slope) (1 / the land's width in metres).
// Stripes run down the fall line; each finer octave follows the slope of the land plus the octaves before it.
uniform sampler2D uSrc; uniform float uSlope;
const float U0 = 396.0; // the height (m) the shaping below is tuned in: heights are read and written in metres, worked in these units
float H(vec2 p) { return texture(uSrc, p).x / U0; }
vec2 ghash(ivec2 c, int seed, int i) {
  uint h = uint(c.x) * 374761393u ^ uint(c.y) * 668265263u ^ uint(seed + 1) * 1442695041u ^ uint(i + 1) * 2246822519u;
  h = (h ^ (h >> 13)) * 1274126177u; h ^= h >> 16;
  uint k = h * 2654435761u; k = (k ^ (k >> 15)) * 2246822519u; k ^= k >> 13;
  return vec2(float(h) / 4294967296.0, float(k) / 4294967296.0);
}
void main() {
  vec2 p = gl_FragCoord.xy / uOutSize;
  float h = H(p);
  float e = 1.5 / uOutSize.x;
  vec2 g = vec2(H(p + vec2(e, 0.0)) - H(p - vec2(e, 0.0)), H(p + vec2(0.0, e)) - H(p - vec2(0.0, e))) / (2.0 * e);
  int oct = int(uV[1]), seed = int(uSeed);
  float gain = uV[2], angle = radians(uV[4]), sharp = uV[5], br = uV[6];
  float acc = 0.0, a = uV[3] / U0, f = 2.0 / uV[0]; // the lattice is land-centred: q0 = (p - 0.5) * f runs 1/uV[0] cells per L
  vec2 dacc = vec2(0.0);
  float mask = 1.0, prevF = clamp((h - 0.35) / 0.35, -1.0, 1.0); // the chained mask; what masked-out land falls toward (ridge up, valley down)
  float L = 0.7 * max(length(g), 0.5);                            // the fixed push length of the sign steer
  for (int i = 0; i < 8; i++) {
    if (i >= oct) break;
    vec2 G = g + dacc * (1.0 + 2.0 * br);
    float gl = length(g + dacc), sa = atan(gl * U0 * uSlope);
    float gate = uV[4] <= 0.0 ? 1.0 : smoothstep(angle - radians(8.0), angle + radians(8.0), sa);
    if (uV[4] <= 0.0 && i == 0) gate = smoothstep(0.0, 0.05, gl * U0 * uSlope);
    mask *= gate;
    float gn = length(G);
    vec2 dir = gn > 1e-6 ? G / gn : vec2(1.0, 0.0), perp = vec2(-dir.y, dir.x);
    vec2 q0 = (p - 0.5) * f + uOff * f * 0.5; ivec2 b = ivec2(floor(q0));
    float sv = 0.0, sdv = 0.0, sw = 0.0, sc = 0.0, ss = 0.0;
    for (int j = -1; j <= 2; j++) for (int k = -1; k <= 2; k++) {
      ivec2 c = b + ivec2(k, j);
      vec2 d = q0 - (vec2(c) + ghash(c, seed, i));
      float w = max(exp(-2.5 * dot(d, d)) - 0.01, 0.0), x = dot(d, perp), ph = 6.283185307 * x;
      float cs = cos(ph), sn = sin(ph), tr = 1.0 - 4.0 * abs(fract(x + 0.5) - 0.5);
      float dtr = -4.0 * sign(fract(x + 0.5) - 0.5);
      sv += w * mix(cs, tr, sharp); sdv += w * mix(-sn * 6.283185307, dtr, sharp) * f; sw += w; sc += w * cs; ss += w * sn;
    }
    sw = max(sw, 1e-6);
    float nrm = 1.0 / mix(1.0, max(length(vec2(sc, ss)) / sw, 0.3), 0.6); // partial normalisation of the phase vector
    float wave = sv / sw * nrm, slope = sdv / sw * nrm;
    float m = mix(1.0, mask, sharp);
    float fd = mix(prevF, wave, m); prevF = fd;
    acc += a * fd;
    dacc += mask * a * slope * perp * 1.0 + br * L * sign(slope) * perp;
    f *= 2.0; a *= gain;
  }
  outColor = vec4((h + acc) * U0, 0.0, 0.0, 1.0);
}
