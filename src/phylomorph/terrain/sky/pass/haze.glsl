  // ── Haze/mist (the shorter the visibility, the further out — toward the horizon — it crushes white) ──
  if (u_haze > 0.001) {
    vec3 hazeCol = mix(vec3(0.10, 0.11, 0.13), vec3(0.78, 0.80, 0.83), dayF);
    hazeCol = mix(hazeCol, hazeCol * vec3(1.10, 0.98, 0.90), sunsetF * 0.7);
    hazeCol = mix(hazeCol, hazeCol * vec3(0.38, 0.40, 0.45), gloom);
    // thin haze only crushes the horizon; the thicker it gets, the higher it climbs toward the zenith, covering the whole sky
    float reach = mix(0.22, 1.0, u_haze * u_haze);
    // measured from the horizon either way: the ground and the water close
    // below the eye sit behind as little air as the sky high above it
    float hh = clamp(abs(el) / (PI * 0.5), 0.0, 1.0);
    float hz = u_haze * mix(1.0, reach, smoothstep(0.0, 0.45, hh));
    // cutting haze is half the reason to carry the filter — by as much as
    // the filter actually took from this pixel's sky, so a ring turned to
    // brighten the band leaves the haze alone
    sky = overlay(sky, hazeCol, clamp(hz, 0.0, 0.96));
    starKeepA *= 1.0 - clamp(hz, 0.0, 0.96);
    moonKeepA *= 1.0 - clamp(hz, 0.0, 0.96);
  }
