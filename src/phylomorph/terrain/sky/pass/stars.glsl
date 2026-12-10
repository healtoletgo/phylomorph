  // ── Stars (night, low cloud. Determined by direction, so they stay pinned to the celestial sphere as the view swings) ──
  // gate: where it is zero (all day, and under heavy cloud or gloom at night) the stars add nothing and are skipped. It is uniform across the frame.
  float starGate = starF * clamp(1.0 - u_cover * 1.4, 0.0, 1.0) * (1.0 - gloom);
  // what of a star's light this pixel lets through, for the crisp star pass (stars.ts) to multiply by: written to the alpha, thinned below by the clouds and the haze
  float starKeepA = 0.0;
  if (starGate > 0.0 && skyLight) {
    starKeepA = starKeep(h, starGate, u_sky.x);
    float starWide;
    float mwGate;
    sky += starLight(rd, vec3(0.0), h, starGate, u_sky.x, u_sky.y, u_time, PX_ANGLE(rd), false, starWide, mwGate);
    wide = max(wide, starWide);

    // ── Aurora ──
    // Light in the upper air, so it shares the stars' night and cloud — and
    // is drawn after them: the curtains hang in front of the star field
    if (u_aurora > 0.001) {
      vec3 au = aurora(rd, u_aurora) * mwGate * AURORA_LUM;
      sky += au;
      // its green and its red are both well outside sRGB
      wide = max(wide, min(max(max(au.r, au.g), au.b), 1.0) * 0.8);
    }
  }
