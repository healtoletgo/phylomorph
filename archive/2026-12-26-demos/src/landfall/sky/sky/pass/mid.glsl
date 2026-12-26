  // ── Mid layer, 2000–7000m ───────────────────────────
  // Altostratus As (grey veil) — a translucent sheet.
  // Not one uniform film but "torn membranes overlapping in patches", with
  // the sun showing through broadly, outline-less, as if through frosted
  // glass. These two things are altostratus's face.
  if (u_mid.x > 0.001 && above && stack) {
    vec2 uv = planeUV(rd, rdY, ALT_MID * 0.55, u_windOff * 0.6);
    vec2 s = stratiform(uv, 0.50, 0.35);
    // mottling from overlapping membranes. Stretched along the flow, it lines up into bands converging on the horizon
    float fleck = smoothstep(0.40, 0.74, fbm4(uv * vec2(2.4, 4.8) + 41.0));
    float thick = clamp(s.y * 0.62 + fleck * 0.38, 0.0, 1.0);

    vec3 shade  = mix(vec3(0.055, 0.062, 0.078), vec3(0.40, 0.43, 0.51), dayF);
    vec3 bright = mix(vec3(0.10, 0.11, 0.14), vec3(0.90, 0.91, 0.92), dayF);
    bright = mix(bright, bright * vec3(1.12, 0.92, 0.76), sunsetF * 0.8);
    vec3 col = mix(bright, shade, thick);

    // the sun through frosted glass: light wraps around more the closer to
    // the sun's direction and the thinner the membrane. The sun's disc is
    // hidden by the membrane, leaving only a broad, outline-less bloom
    float through = exp(-sunAng * 1.7) * max(dayF, sunsetF * 0.6);
    col += mix(vec3(1.0, 0.98, 0.92), vec3(1.05, 0.72, 0.45), sunsetF)
         * through * (1.0 - thick * 0.75) * 0.85;
    col += flash * vec3(0.75, 0.80, 1.0) * 0.5;

    OVERM(col, s.x * u_mid.x * 0.95 * horizonFade, MV_STRAT(ALT_MID * 0.55, 0.6));
  }
  // Altocumulus Ac (sheep cloud) — larger than cirrocumulus, with grains shaded individually
  // (and under a sheet of it lights the strip of clear air along the horizon:
  // down to where the ground takes over, so no line of blue is left between)
#define ACLOW (dayF * (1.0 - smoothstep(0.12, 0.55, sunEl)))
#define ACSUN mix(vec3(1.0, 0.93, 0.76), cloudSun, sunsetF * 0.35)
  if (u_mid.y > 0.72 && stack && rd.y > -0.06) {
    float strip = (1.0 - smoothstep(0.02, 0.26, rd.y)) * mix(0.42, 1.0, exp(-sunAng * 0.75))
                * ACLOW * smoothstep(0.72, 0.95, u_mid.y);
    if (strip > 0.0) OVER(ACSUN, strip * 0.9);
  }
  if (u_mid.y > 0.001 && above && stack) {
    vec2 acUV = planeUV(rd, rdY, ALT_MID * 2.2, u_windOff * 0.6), acFw = planeFoot(rd, rdY, ALT_MID * 2.2);
    // (past the most a sky of its own makes of it, the layer runs together
    // into a sheet: below that, what it always was, to the pixel)
    float sheet = smoothstep(0.72, 0.95, u_mid.y);
    vec3 col = vec3(0.0);
    float acA = 0.0;
    if (sheet < 1.0) {
      vec4 g = flocks(acUV, 10.0, 0.85, 0.40, u_mid.y, 2.4, ldir, true, acFw);
      col = cloudColor(g.w, g.y, 0.15 + 0.3 * g.z, dayF, nightM, sunsetF, flash, gloom, 0.9, cloudSun, 0.5);
      acA = g.x * horizonFade;
    }
    if (sheet > 0.0) {
      vec4 g = acSheet(acUV, acFw, ldir, rd.y);
      vec3 sc = cloudColor(g.x, g.y, g.z, dayF, nightM, sunsetF, flash, gloom, 1.3, cloudSun, 0.5);
      // a low sun comes through the thin of the layer pale
      sc = sc * 0.93 + ACSUN * exp(-sunAng * 1.3) * (1.0 - g.w) * ACLOW * 0.26;
      // (the mass overhead is a plain grey; the blue is the air's)
      sc = mix(sc, vec3(dot(sc, vec3(0.3333))), 0.45 * g.w);
      col = mix(col, sc, sheet);
      // (it thins out before the horizon, leaving that strip)
      acA = mix(acA, g.x * smoothstep(0.02, 0.26, rd.y), sheet);
    }
    OVERM(col, acA, MV_PLANE(ALT_MID * 2.2, 0.6));
  }
  // Lenticular banks — long smooth lenses low over the horizon, each a dark
  // flat shape against the bright sky, sharp along the top and soft beneath.
  // Laid out round the sky rather than on a plane, where they'd crowd into
  // the horizon's vanishing point instead of lying along it
  if (LENT_AMOUNT > 0.001 && above && stack && rd.y < 0.42) {
    float lentA = 0.0;
    vec2 ld = vec2(sin(az + u_windOff * 0.02), cos(az + u_windOff * 0.02));
    for (int k = 0; k < 3; k++) {
      float fk = float(k);
      float base = 0.055 + fk * 0.052 + (vnoise(ld * 1.1 + 70.0 + fk * 9.0) - 0.5) * 0.05;
      float n = vnoise(ld * (1.7 + fk * 0.7) + vec2(13.0 + fk * 7.0, u_evo * 0.03)) * 0.72
              + vnoise(ld * (6.0 + fk * 1.7) + vec2(fk * 3.0, 31.0)) * 0.28;
      float h = smoothstep(mix(0.60, 0.42, LENT_AMOUNT), 0.82, n) * (0.042 - fk * 0.008);
      if (h <= 0.0) continue;
      float ragged = (vnoise(ld * 42.0 + fk) - 0.5) * 0.006;
      float y = rd.y - base + ragged;
      float top = 1.0 - smoothstep(h * 0.62 - 0.002, h * 0.62 + 0.003, y);
      float bot = smoothstep(-h * 0.5 - 0.009, -h * 0.5 + 0.004, y);
      lentA = max(lentA, top * bot * smoothstep(0.0, 0.010, h));
    }
    if (lentA > 0.0) {
      vec3 lc = cloudColor(lentA, 0.0, 1.0, dayF, nightM, sunsetF, flash, gloom, 1.4, cloudSun, 0.3);
      lc = mix(lc, vec3(dot(lc, vec3(0.3333))), 0.5) * 0.92;
      OVER(lc, lentA * smoothstep(0.0, 0.25, LENT_AMOUNT) * 0.95);
    }
  }
  // Nimbostratus Ns (rain cloud) — the rain-bearing cloud. Its undulating base's thickness variation becomes the light/dark directly
  if (u_mid.z > 0.001 && above && stack) {
    vec2 s = stratiform(planeUV(rd, rdY, ALT_MID * 0.30, u_windOff * 0.6), 0.10, 1.0);
    // no direct sunlight reaches it at all, so color can be one-dimensional: "thickness → shade".
    // cloudColor's shadow blending caps at 0.85 and never sinks to the photo's charcoal
    vec3 lit = mix(vec3(0.050, 0.055, 0.068), vec3(0.74, 0.75, 0.76), dayF);
    lit += vec3(0.12, 0.06, 0.03) * sunsetF;
    // real rain clouds sit between "charcoal and mid-grey", never pure black or white.
    // the thicker the cloud, the lower the dark end sinks
    vec3 col = lit * mix(0.74, mix(0.40, 0.20, u_mid.z), s.y);
    col += flash * vec3(0.75, 0.80, 1.0) * 0.6;
    OVERM(col, s.x * u_mid.z * 0.99 * horizonFade, MV_STRAT(ALT_MID * 0.30, 0.6));
  }
