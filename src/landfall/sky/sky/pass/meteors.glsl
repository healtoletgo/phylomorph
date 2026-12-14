  // ── Meteors ──
  float meteorVis = starF * clamp(1.0 - u_cover * 1.2, 0.0, 1.0) * (1.0 - gloom);
  if (meteorVis > 0.0 && skyLight) {
    vec3 m = meteorStreak(rd, u_time, u_sky.z, u_sky.w, u_radiant);
    float mi = max(max(m.r, m.g), m.b);
    if (mi > 0.0001) {
      float vis = meteorVis;
      // burns hot enough to claim gamut like the other light sources
      sky += L(m) * vis * STAR_LUM * 0.85;
      wide = max(wide, mi * vis * 0.85);
    }
  }
