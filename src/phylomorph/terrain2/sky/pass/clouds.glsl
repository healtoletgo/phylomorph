  // ── Clouds, precipitation: back to display space ──
  // From here to the snow, every step is an overlay() — a wash authored as a
  // display-space blend — save the one halo marked below. overlay() pays an
  // encode and a decode (six pow()s) per call, per pixel, and back to back the
  // decode of one only feeds the encode of the next. So this whole stretch
  // stays encoded as disp and pays the pair once. That is exact, not an
  // approximation: encodeSrgb(L(x)) is x for any x >= 0, and a mix() of
  // non-negative colors with a weight in 0..1 cannot leave that range — every
  // alpha below is within 0..1 and every color non-negative.
  disp = encodeSrgb(sky);

  // ── Shared setup for the cloud layers (intersection of view ray × cloud plane) ──
  float rdY = max(rd.y, 0.03);
  float horizonFade = smoothstep(0.0, 0.24, rd.y);
  float az = atan(rd.x, rd.z);
  // the cloud plane's coordinate system is world xz; fold the sun direction onto the same plane
  vec2 ldir = normalize(sunDir.xz + vec2(1e-4, 1e-4));
  // display-encoded: this tints the cloud palette, which is authored there
  vec3 cloudSun = mix(vec3(1.05, 1.0, 0.95), vec3(1.15, 0.50, 0.22), sunsetF * min(u_sunset.x, 1.0));
  cloudSun = mix(cloudSun, cloudSun * vec3(1.0, 0.78, 0.62), sunsetF * clamp(u_sunset.x - 1.0, 0.0, 1.0) * 0.6);
  // and redder still once the sun is under: what still reaches the high clouds has come the long way
  cloudSun *= mix(vec3(1.0), vec3(1.0, 0.72, 0.58), smoothstep(0.02, -0.06, sunEl));

  // the cloud plane's projection scale (= altitude). Higher layers are larger, so the same lump looks smaller
  const float ALT_HIGH = 3.2;
  const float ALT_MID = 1.8;
  const float ALT_LOW = 0.95;
  // The cumulus's base plane, and the size of its lumps. A plane's alt sets
  // both how far off a lump at a given elevation is and, the field being one
  // unit to a feature, how big it is against that distance — so read at
  // ALT_LOW × 2.5 with the field at its own size, a lump was a fifth of the
  // base's height across and a fair sky came out a scatter of white flecks,
  // an altocumulus. A fair-weather cumulus is about as wide as its base is
  // high or more (a base a kilometre and a half up, lumps one to three
  // across), so the field is read CU_L times coarser: the plane at alt / CU_L
  // and the wind's offset with it, which leaves the lumps where they were in
  // the world and moving across the sky at the same rate, only CU_L times
  // larger (and the motion a sky cache reads, k / alt, unchanged)
  const float CU_L = 2.0;
  const float CU_ALT = ALT_LOW * 2.5 / CU_L;
  // drawn out along the wind (x on the plane), a lump a little longer than
  // it is broad, as the shear drags its turrets out
  const float CU_STR = 1.15;
  // the top of the slab over the base, as a fraction of the base's height:
  // as deep again, a mediocris about as tall as it is wide. The climb
  // between the planes is read at four heights (see the cumulus), and once
  // the shift between two of them outgrows a lump the climb steps over it —
  // a crown floating clear above its base. So the depth is held to at most
  // CU_KF field units of shift in all, a lump and a half, which takes over
  // from some forty degrees down: the far lumps are drawn shallower than
  // they stand, still one cloud each
  const float CU_K = 1.0;
  const float CU_KF = 2.0;
  // how far the crown is carried downwind over its base, per unit of the
  // slab's depth: the wind aloft is the stronger, so a lump leans with it
  const float CU_LEAN = 0.35;
  // how far under the threshold the base's density is read (its early-out
  // set below that), for the climb and the fractus's gate
  const float CU_M = 0.15;
  // how the lump narrows as it climbs: at height u (of the slab) it
  // reaches as far as the density stands CU_W u² over the threshold
  const float CU_W = 0.06;
  // how far from the sun a lump is lit from behind (keep backlitInView's
  // cumulus gate at the same reach): CU_BACK under a low sun, out to
  // CU_BACK_DAY under one well up, which models a lump's far side wherever
  // the eye looks across the lump toward it
  const float CU_BACK = 1.0;
  const float CU_BACK_DAY = 1.3;
  // the veil of fibres round a lump: how far out it reaches (in depth under
  // the dome), how much further per unit of the lumps' fall downwind, and its
  // alpha at its thickest
  const float CU_FR = 0.16;
  const float CU_FTAIL = 0.10;
  const float CU_FV = 0.36;
  // a cloud genus with amount 0 is skipped entirely — a clear sky costs almost nothing.
  // So is every plane layer below the horizon: each one's alpha carries
  // horizonFade, which is exactly zero there (half of every skybox bake)
  bool above = horizonFade > 0.0;
  float ramp = 0.08 + 0.14 * (1.0 - rdY);   // widen near the horizon to suppress aliasing

  // In the split variant the stack accumulates as one wash (see OVER). Mode 0
  // evaluates it here and applies it below; mode 1 evaluates it and stops
  // there, writing it out for a later composite; mode 2 skips it and reads
  // that composite instead — which is why every layer's gate carries stack.
  vec3 cC = vec3(0.0);
  float cT = 1.0;
  bool stack = CLOUD_STACK;

  // ── High layer, 5000–13000m ─────────────────────────
  // Cirrus Ci (mare's tail) — the first to blush pink at magic hour
  if (u_high.x > 0.001 && above && stack) {
    // the extra x-crawl rides u_windOff too (see cloudField): 0.14 matches
    // the old u_time × 0.004 at light wind, and speeds up when it blows
    float f = filament(planeUV(rd, rdY, ALT_HIGH, u_windOff * 0.3) + vec2(u_windOff * 0.14, 0.0));
    vec3 col = mix(vec3(1.0), vec3(1.05, 0.62, 0.55), sunsetF);
    col = mix(vec3(0.25, 0.30, 0.45), col, max(dayF, sunsetF));
    OVERM(col, f * u_high.x * 0.72 * horizonFade * (1.0 - gloom * 0.8), vec2(0.44, 0.045) / ALT_HIGH);
  }
