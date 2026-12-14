// ── Parhelia ──
// Plates falling flat in any thin ice cloud, on the parhelic line level with
// the sun and either side of it: a compact spot with the spectrum drawn out
// along the line, red toward the sun, and a pale tail trailing away. They are
// where the ice is, read at the parhelion from the very layers the stack draws here
// (the cirrus's strands, the veil, the cirrocumulus's grains), so one comes
// and goes as the cloud drifts through it, and open sky shows none.
// Brightest with the sun low, gone above 45° or so, and only where the plates
// have settled at all, which few skies' have (parheliaPlates).
//
// Linear light, and how much of the pixel it takes (0: off the parhelion). Laid over
// rather than added: added alone, an orange on a blue sky comes out pink, and
// on a bright pale one, where the channels have no headroom, hardly shows.
// The photographs show it plainly colored on either, the sky's blue falling
// away inside the spot by as much as a third. iceT is what the ice layers let
// through here (for the composite, which has them only baked into the stack).
vec4 parhelia(vec3 rd, float el, float rdY, float horizonFade, vec3 sunDir, float sunVis,
            vec3 cloudSun, float gloom, out float iceT) {
  iceT = 1.0;
  float dEl = el - u_sun.x;
  if (abs(dEl) > 0.045 || sunVis <= 0.0 || rd.y <= 0.0) return vec4(0.0);
  vec2 hs = normalize(sunDir.xz + vec2(1e-5)), hr = normalize(rd.xz + vec2(1e-5));
  // this side's own, the plates being settled more on one side than the other
  float bright = hr.x * hs.y - hr.y * hs.x > 0.0 ? u_parhelia.w : u_parhelia.z;
  if (bright <= 0.0) return vec4(0.0);
  // azimuth from the sun, either way, against the red's (u_parhelia.x, see
  // parheliaShape); in sky radians along the parhelic line, a circle smaller
  // than the horizon by cos e
  float x = (acos(clamp(dot(hr, hs), -1.0, 1.0)) - u_parhelia.x) * sqrt(1.0 - sunDir.y * sunDir.y);
  if (x < -0.03 || x > 0.16) return vec4(0.0);

  float t = x / u_parhelia.y;
  // spread up and down the line by the plates' tilt; the tail is the thinner
  float sigma = 0.017 * (1.0 - 0.50 * smoothstep(0.0, 0.08, x));
  float across = exp(-dEl * dEl / (sigma * sigma));
  // soft on the sun's side too, and past the colors a tail fading to nothing
  float tt = max(t - 0.35, 0.0);
  float along = smoothstep(-0.60, 0.25, t) * mix(0.20, 1.0, exp(-tt * tt / 0.30))
              * exp(-max(x - u_parhelia.y, 0.0) / 0.05) * smoothstep(0.16, 0.09, x);
  if (across * along < 0.002) return vec4(0.0);

  // how much ice is here. Thin cloud makes the parhelion, so this climbs fast and
  // levels off: a cirrus of a quarter is nearly enough, a trace of one faint
  float ci = 0.0, ciP = 0.0, cc = 0.0, ccP = 0.0, veil = 0.0, sx = 0.0;
  if (u_high.x > 0.001) {
    vec2 uv = planeUV(rd, rdY, 3.2, u_windOff * 0.3) + vec2(u_windOff * 0.14, 0.0);
    ci = filament(uv);
    // (most of it from the patch the strands are gathered in, its own noise:
    // the ice between them too thin to see still throws light, and a parhelion is a
    // smooth spot in a thin patch, not cut out in the strands' stripes)
    ciP = (ci * 0.4 + 0.6 * smoothstep(0.32, 0.62, fbm4(uv * 0.20 + 13.0))) * u_high.x;
    ci *= u_high.x;
  }
  if (u_high.y > 0.001) {
    // (the one fbm the veil's stratiform and the halo's patchiness both read)
    float d = fbm4(planeUV(rd, rdY, 3.2 * 0.5, u_windOff * 0.3) + vec2(u_evo * 0.15, 0.0));
    veil = u_high.y * (0.35 + 0.65 * smoothstep(0.30, 0.72, d));
    sx = mix(1.0, smoothstep(0.34, 0.70, d), 0.35) * u_high.y;
  }
  if (u_high.z > 0.001) {
    vec2 uv = planeUV(rd, rdY, 3.2 * 5.5, u_windOff * 0.3);
    vec4 g = flocks(uv, 3.6, 1.0, 0.16, u_high.z, 3.0, vec2(0.0), false, planeFoot(rd, rdY, 3.2 * 5.5));
    cc = g.x;
    // (and the flock the grains are gathered in, likewise)
    ccP = (g.z * 0.3 + g.w * 0.7) * u_high.z;
  }
  iceT = (1.0 - ci * 0.72 * horizonFade * (1.0 - gloom * 0.8))
       * (1.0 - sx * 0.45 * horizonFade)
       * (1.0 - cc * horizonFade);
  float ice = 1.0 - exp(-(ciP * 8.0 + veil * 3.0 + ccP * 6.0));
  // (seen long through the layer, near the horizon, it holds up better than
  // the cloud's own fade to haze)
  float amt = across * along * ice * bright * sunVis * sqrt(horizonFade);
  if (amt <= 0.0) return vec4(0.0);

  vec3 hue = vec3(1.0, 0.45, 0.32);
  hue = mix(hue, vec3(1.0, 0.68, 0.30), smoothstep(-0.20, 0.16, t));
  hue = mix(hue, vec3(1.0, 0.92, 0.42), smoothstep(0.14, 0.42, t));
  hue = mix(hue, vec3(0.80, 0.97, 0.66), smoothstep(0.40, 0.68, t));
  hue = mix(hue, vec3(0.66, 0.82, 0.98), smoothstep(0.66, 0.96, t));
  hue = mix(hue, vec3(0.96, 0.96, 0.98), smoothstep(0.92, 1.40, t));
  // the low sun's own color: a parhelion beside a red sun is a redder one
  return vec4(L(hue) * mix(vec3(1.0), L(cloudSun), 0.6), min(amt * 0.9, 0.8));
}

// A cluster of round lobes (the cauliflower texture of cumulus/cumulonimbus).
//
// As long as noise is cut with a threshold, the boundary is fractal at every
// scale. Dropping octaves smooths it, but never makes it round (it just
// becomes a formless, meandering shape). Cutting a sum of jittered spheres
// on a grid, on the other hand, always gives a boundary made of overlapping
// circular arcs. Real cumulus silhouettes look like "arcs joined together"
// precisely because they *are* a cluster of risen bubbles — this construction
// mirrors that origin directly.
#ifdef FEAT_CB
float blobs(vec2 p, float radius) {
  vec2 ip = floor(p), fp = fract(p);
  float sum = 0.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 o = vec2(hash12(ip + g), hash12(ip + g + 31.7));
      float r = radius * (0.60 + 0.70 * hash12(ip + g + 7.3));
      vec2 d = g + o - fp;
      float q = max(1.0 - dot(d, d) / (r * r), 0.0);
      sum += q * q;   // squaring smooths the falloff at the edge
    }
  }
  return sum;
}
#endif

// lens-flare ghost (a soft disc)
float ghost(vec2 p, vec2 pos, float r, float aspect) {
  float d = length((p - pos) * vec2(aspect, 1.0));
  return smoothstep(r, r * 0.4, d);
}
