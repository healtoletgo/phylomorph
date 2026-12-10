// ── Ice halos ──
// What the ice crystals of a cirrostratus do with the sun and the moon: the
// 22° halo (refraction through the crystals, red on its inner edge) and a
// pillar of light standing on a sun at the horizon, off the flat faces of
// falling plates; and high over a sun below 32 degrees, the circumzenithal
// arc. The moon gets its halo too. Linear light to add; nothing without the
// veil. (The parhelia are drawn from any ice, veil or not: see parhelia().)
vec3 iceHalo(vec3 rd, float el, vec3 sunDir, float sunAng, float sunVis,
             vec3 moonDir, float moonAng, float moonVis, float nightF) {
  float ice = u_high.y;
  if (ice < 0.001 || rd.y < 0.0) return vec3(0.0);
  // The crystals are where the veil is. A halo drawn evenly round the sun is
  // a drawn circle; the real one is patchy and broken where the veil thins,
  // so everything here is weighted by the veil's own density along this ray
  vec2 vuv = rd.xz / max(rd.y, 0.03) * (3.2 * 0.5) + vec2(u_windOff * 0.3, u_windOff * 0.045);
  float veil = 0.35 + 0.65 * smoothstep(0.30, 0.72, fbm4(vuv + vec2(u_evo * 0.15, 0.0)));
  vec3 add = vec3(0.0);
  if (sunVis > 0.0) {
    float sunEl = sunDir.y;
    // the 22° halo: a sharp inner edge, red, and a long fade outward into a
    // faint brightening of the sky — the refraction has a minimum deviation
    // and no maximum. The inside of the ring is a shade darker than the sky
    float d = sunAng - 0.379;
    float ring = smoothstep(-0.014, 0.006, d) * exp(-max(d, 0.0) * 22.0);
    vec3 ringCol = mix(vec3(1.0, 0.62, 0.50), vec3(1.0, 0.96, 0.90), smoothstep(0.0, 0.035, d));
    add += L(ringCol) * ring * 0.16 * sunVis;
    // the pillar: a column above and below a sun near the horizon
    float lowP = smoothstep(0.20, 0.02, sunEl) * smoothstep(-0.08, 0.0, sunEl);
    if (lowP > 0.0) {
      vec2 hs = normalize(sunDir.xz + vec2(1e-5)), hr = normalize(rd.xz + vec2(1e-5));
      float dAz = acos(clamp(dot(hs, hr), -1.0, 1.0)) * sqrt(max(1.0 - rd.y * rd.y, 0.0));
      float dEl = el - u_sun.x;
      float column = exp(-dAz * dAz / 0.0008) * exp(-abs(dEl) * 12.0) * smoothstep(0.0, 0.02, abs(dEl));
      add += L(vec3(1.0, 0.70, 0.45)) * column * 0.25 * lowP * sunVis;
    }
    // the circumzenithal arc: light in through the top face of a flat plate
    // and out through a side, a 90 degree prism. The top face keeps the
    // horizontal part of the ray and the side face the vertical, which puts
    // the arc on a circle round the zenith at sin(altitude) = sqrt(n^2 -
    // cos^2(sun altitude)): 32 degrees from the zenith with the sun on the
    // horizon, closing to nothing at the zenith as the sun reaches 32.2.
    // Red bends least, so it is the lower edge, toward the sun, and the
    // violet the upper. Brightest with the sun near 22, and the most
    // saturated thing a veil does — the dispersion is not smeared out by
    // the spread of crystal tilts the way the 22 degree ring's is
    float czaSun = smoothstep(0.04, 0.26, sunEl) * smoothstep(0.532, 0.44, sunEl);
    if (czaSun > 0.0) {
      vec2 hs = normalize(sunDir.xz + vec2(1e-5)), hr = normalize(rd.xz + vec2(1e-5));
      float dAz = acos(clamp(dot(hs, hr), -1.0, 1.0));
      // a quarter turn of arc, its ends fading
      float span = smoothstep(0.92, 0.55, dAz);
      float c2 = 1.0 - sunEl * sunEl;
      float sRed = sqrt(max(1.307 * 1.307 - c2, 0.0));
      float sBlue = sqrt(max(1.317 * 1.317 - c2, 0.0));
      // 0 at the red edge, 1 at the violet, measured in the sine of the
      // altitude (the arc is only a couple of degrees wide, so that is near
      // enough even)
      float t = (rd.y - sRed) / max(sBlue - sRed, 1e-4);
      float band = smoothstep(-0.45, 0.10, t) * (1.0 - smoothstep(0.80, 1.45, t));
      vec3 czaCol = vec3(1.0, 0.25, 0.12);
      czaCol = mix(czaCol, vec3(1.0, 0.85, 0.20), smoothstep(0.05, 0.30, t));
      czaCol = mix(czaCol, vec3(0.30, 0.95, 0.45), smoothstep(0.30, 0.55, t));
      czaCol = mix(czaCol, vec3(0.25, 0.45, 1.0), smoothstep(0.55, 0.80, t));
      czaCol = mix(czaCol, vec3(0.50, 0.30, 1.0), smoothstep(0.80, 1.05, t));
      add += L(czaCol) * band * span * czaSun * 0.85 * sunVis;
    }
  }
  if (moonVis > 0.0) {
    // A moon's halo is soft: its light is a fraction of the sun's, and what
    // shows is less an edge than a band where the veil is a shade brighter,
    // over a veil already glowing round the moon itself (the aureole —
    // light the crystals send on almost straight). The ring's inside is only
    // a little darker than the ring; the glow keeps it from being a hole
    float d = moonAng - 0.379;
    float ring = smoothstep(-0.035, 0.012, d) * exp(-max(d, 0.0) * 11.0);
    float aureole = exp(-moonAng / 0.045) * 0.45 + exp(-moonAng / 0.24) * 0.16;
    // faintly colored, as the sun's is: red on the inner edge (red bends
    // least, so it reaches the smallest angle), through yellow to white, and
    // a trace of blue where the band fades outward
    vec3 ringCol = mix(vec3(1.0, 0.50, 0.36), vec3(1.0, 0.86, 0.62), smoothstep(-0.025, 0.012, d));
    ringCol = mix(ringCol, vec3(0.92, 0.95, 1.0), smoothstep(0.012, 0.05, d));
    ringCol = mix(ringCol, vec3(0.70, 0.82, 1.0), smoothstep(0.05, 0.13, d));
    add += (L(ringCol) * ring * 0.12 + L(vec3(0.92, 0.95, 1.0)) * aureole) * moonVis * u_moon.z * nightF;
  }
  return add * ice * veil;
}

// The grain of a rain shaft, seen from tens of kilometres off: x is the
// sheets a curtain gathers into, a few degrees across, and y the streaks
// within them. Both are noise stretched tall — most of the band high — so
// they read as falling rain and never as cloud. Sampled on a circle round
// the sky (the radius standing in for height, as the cumulonimbus does)
// rather than at the raw azimuth, which would tear a seam due south where
// atan wraps
