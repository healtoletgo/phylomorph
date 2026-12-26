  // ── Sun (an overexposed blowout. The core saturates flat, the edge falls off steeply) ──
  // the disc goes down behind the horizon whole: only weather dims it. Its glow in the air goes with the sun's height
  float sunClear = clamp(1.0 - u_cover * 0.75 - gloom * 0.95, 0.0, 1.0);
  float sunVis = smoothstep(-0.06, 0.06, sunEl) * sunClear;
  float sunAng = acos(clamp(dot(rd, sunDir), -1.0, 1.0));
  if (sunClear > 0.0 && sunEl > -0.2) {
    vec3 sunCol = L(mix(vec3(1.0, 0.98, 0.92), vec3(1.05, 0.6, 0.3), sunsetF));
    // gain the core and clamp → produces a flat, saturated white patch at the
    // center. Its falloff (900 by default) sets how wide it is drawn
    float core = clamp(exp(-sunAng * sunAng * u_sunLook.x) * 2.2, 0.0, 1.0);
    // the cube the water mirrors is redrawn a face a frame: the disc in it would lag, so the water draws its own
    if (u_probe > 0.5) core = 0.0;
    // Near the horizon the air warms the disc, but it stays far brighter than the sky round it: it goes out by going
    // down, never by fading
    float low = smoothstep(0.14, -0.02, sunEl);
    vec3 disc = SUN_LUM * mix(vec3(1.0), L(vec3(1.0, 0.86, 0.62)) * 0.7, low);
    sky = mix(sky, disc, core * sunClear);
    // keep the surrounding bleed subtle (a scattering halo), as strong as the glare asks
    float halo = exp(-sunAng * 4.0) * u_sunLook.z;
    sky += sunCol * halo * 0.22 * sunVis * HALO_LUM;
    // no sunsetF gate: at midday sunCol is near-white and the widening is
    // self-cancelling, so this only bites once the halo has turned orange.
    // halo carries the same 0.22 as its bleed — see the invariant above
    wide = max(wide, max(core * sunClear, halo * 0.22 * sunVis) * 0.6);
  }

  // night city lights (a warm glow along the horizon — a Tokyo-like sky)
  // 0.4 at Bortle 6, which is what this has always drawn; nothing at Bortle 1
  sky += L(vec3(0.26, 0.16, 0.09)) * exp(-h * 8.0) * starF
       * (0.4 * (u_sky.x - 1.0) / 5.0) * (1.0 - gloom * 0.6);

  // airglow: at a truly dark site the horizon carries a faint green-grey rim of
  // atmospheric chemiluminescence instead of city light. A thin rim — a fat
  // scale height reads as haze and swallows the lowest stars. Shares the second
  // star layer's gate, so it is exactly absent at Bortle 6 and up.
  float agDeep = clamp((6.0 - u_sky.x) / 5.0, 0.0, 1.0);
  if (agDeep * starF > 0.0 && skyLight) {
    // rippled around the compass — real airglow hangs in uneven waves, and a
    // uniform rim reads as a printed strip. Seeded off the horizontal ray
    // components, so it is seamless in azimuth and pinned as the view swings
    float agN = fbm2(vec2(rd.x, rd.z) * 2.5 + 31.0);
    sky += L(vec3(0.30, 0.52, 0.38)) * exp(-h * (9.0 + 7.0 * agN)) * starF
         * (0.07 * (0.55 + 0.90 * agN) * agDeep)
         * clamp(1.0 - u_cover * 1.2, 0.0, 1.0) * (1.0 - gloom);

    // ── Zodiacal light ──
    // Sunlight off the dust that lies in the plane of the planets: at a dark
    // site, once twilight has gone, a faint cone leans up from where the sun
    // went down (and, before dawn, from where it will rise), along the
    // ecliptic. The ecliptic is taken as the sun's own path across the sky —
    // its daily arc about the pole — which is what sets the cone's lean.
    // Gone again once the sun is far enough down that the dust near it has set
    float zl = smoothstep(-0.16, -0.28, sunEl) * smoothstep(-0.60, -0.40, sunEl);
    if (zl > 0.0) {
      const vec3 POLE = vec3(0.0, 0.695, 0.719);     // a mid-northern latitude's celestial pole
      vec3 along = normalize(cross(sunDir, POLE) + vec3(1e-6));
      if (along.y < 0.0) along = -along;              // the branch that rises
      vec3 off = normalize(cross(sunDir, along));
      float u = atan(dot(rd, along), dot(rd, sunDir));   // up the ecliptic from the sun
      float v = dot(rd, off);                            // off the plane
      float halfW = 0.40 * (1.0 - clamp(u, 0.0, 1.4) / 1.8);
      float cone = exp(-max(u, 0.0) * 1.4) * exp(-v * v / (halfW * halfW)) * smoothstep(0.0, 0.15, u);
      sky += L(vec3(0.72, 0.75, 0.86)) * cone * 0.075 * zl * agDeep * starF
           * smoothstep(0.0, 0.03, h) * clamp(1.0 - u_cover * 1.2, 0.0, 1.0) * (1.0 - gloom);
    }
  }
