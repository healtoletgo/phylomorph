  // ── Light leaking in under the cloud base ──
  // Even under a thick deck covering the whole sky, right along the horizon
  // distant light having passed beneath the clouds breaks through and
  // brightens things. This single band is usually what sells a rain-cloud sky.
  float deck = max(u_mid.z, max(u_mid.x, u_low.x));
  if (deck > 0.01 && stack) {
    vec3 leak = mix(vec3(0.055, 0.058, 0.066), vec3(0.70, 0.70, 0.63), dayF);
    leak = mix(leak, vec3(0.86, 0.60, 0.40), sunsetF * 0.7);
    float band = smoothstep(0.22, 0.005, rd.y) * smoothstep(-0.02, 0.02, rd.y);
    OVERM(leak, band * deck * 0.88, vec2(0.0));
  }

  // ── Rain shafts (praecipitatio, and virga where it never lands) ──
  // A grey curtain hanging from a distant cloud base toward the ground: the
  // one sign that says it is raining over there. They hang in the band
  // between the horizon and the base, under whichever of two things is
  // raining — a cumulonimbus tower, or a cell of heavier rain in the
  // nimbostratus deck. A thunderstorm's tower rains whether or not it is
  // raining here, so thunder alone is enough to give it shafts.
  //
  // Laid after the light leaking in under the base, not before it: a
  // curtain stands in front of that bright distance and darkens it, and
  // under it the leak's band washed the shafts out to nothing. Before the
  // scud, though, which races by far nearer than any of this
  float shaftRain = max(u_rain, step(0.001, u_thunder) * step(0.05, u_low.w) * 0.5);
  // the tower's scale, as there: a nearer storm's base stands higher, and
  // its curtains hang from it
  float cbSS = cbScale(u_cbFeat.z);
  float shTop = max(0.20, sin(min(0.2025 / cbSS, 1.5)));
  if (shaftRain > 0.01 && stack && rd.y > -0.01 && rd.y < shTop) {
    // tilted with the wind: the air the rain falls through moves slower than
    // the cloud that drops it, so the curtain trails behind its cloud the
    // lower it hangs — sampled at the azimuth the rain left the base from
    float lean = 0.10 + 0.40 * u_wind;
    float azw = az + u_windOff * 0.15;
    // the tower's own thrust, read off the same field the cumulonimbus is cut
    // from (see that block), so the curtain hangs only where a tower stands.
    // Unrelated noise here would rain out of an empty sky. (Read as the
    // tower reads it, through vnoiseHQ: it rides the storm's clock, and the
    // curtain stepped with it, column by column)
    float cbP = 0.0, cbBase = 0.12;
#ifdef FEAT_CB
    if (u_low.w > 0.001) {
      float cbAmtS = max(u_low.w, 0.30) * (1.0 - gloom * 0.6);
      float azT = azw - lean * max(sin(0.1304 / cbSS) - rd.y, 0.0);
      float massS = cbMass(azT);
      float riseS = pow(max(massS - 0.42, 0.0) * 4.6, 1.5) * (1.05 + 1.35 * cbAmtS);
      // only a grown tower rains, and only from its core: the flanks of the
      // footprint, where the mass is thin, stay dry
      cbP = smoothstep(0.60, 1.40, riseS) * smoothstep(0.05, 0.30, u_low.w);
      // a bigger tower's base spreads wider and lower over the ground, so it
      // stands a little higher on screen (the tower's baseY, taken back
      // from the storm's own sky to the real one)
      cbBase = sin(asin(0.12 + 0.06 * smoothstep(0.6, 2.0, riseS)) / cbSS);
    }
#endif
    // the deck: rain falls from all of it, but heavier in cells, and only
    // the cells show as shafts against the lighter rain round them. The more
    // it rains the more of the deck is a cell
    float dkP = 0.0;
    if (u_mid.z > 0.02 && u_rain > 0.01) {
      float azD = azw - lean * max(0.18 - rd.y, 0.0);
      float cell = fbm2(vec2(sin(azD), cos(azD)) * 1.45 + vec2(13.0, u_evo * 0.05));
      float cut = 0.62 - 0.20 * u_rain;
      dkP = smoothstep(cut, cut + 0.18, cell) * smoothstep(0.05, 0.5, u_mid.z)
          * smoothstep(0.01, 0.30, u_rain);
    }
    float pres = max(cbP, dkP);
    if (pres > 0.002) {
      // where the curtain starts: just under the base it hangs from (the
      // deck's base is where the plane layers fade into the horizon)
      float base = (cbP * cbBase + dkP * 0.18) / (cbP + dkP);
      float t = rd.y / base;   // 0 at the horizon, 1 at the base
      // the grain, sheared by the same lean as the presence above
      float aS = azw - lean * max(base - rd.y, 0.0);
      vec2 gr = shaftGrain(aS, rd.y);
      float sheet = smoothstep(0.20, 0.80, gr.x);
      // how far down the rain gets before it evaporates. Heavy rain reaches
      // the ground; a light shower is virga, gone by mid-height. Not at one
      // height across the curtain, either — each sheet runs out at its own
      float reach = mix(0.45, 1.25, smoothstep(0.10, 0.65, shaftRain));
      reach *= 0.70 + 0.35 * sheet + 0.20 * gr.y;
      float fall = smoothstep(1.0 - reach, 1.0 - reach + 0.50, t);
      // densest just under the base, thinning as it falls; and soft into the
      // base itself, never a hard top edge
      float hang = fall * smoothstep(1.12, 0.70, t) * mix(0.65, 1.0, t);
      // the sheets and streaks modulate the curtain, they are not the
      // curtain: cut to lines it reads as a barcode
      float a = pres * hang * (0.50 + 0.50 * sheet) * (0.70 + 0.30 * smoothstep(0.25, 0.75, gr.y));
      // below the horizon is the ground; let the curtain meet it, not cross it
      a *= smoothstep(-0.01, 0.006, rd.y);
      // the air in front of a shaft kilometres off washes it toward the
      // horizon, as it does the tower's foot — but a heavy curtain still
      // shows down to the ground
      float air = 1.0 - exp(-(0.35 + 0.40 * u_haze) * 0.05 * mix(1.0, pow(cbSS, 0.6), cbP / (cbP + dkP)) / max(rd.y, 0.02));
      a *= 1.0 - air * 0.55;
      a *= 0.70 + 0.30 * smoothstep(0.05, 0.6, shaftRain);
      if (a > 0.002) {
        // a curtain of drops is lit like a thin cloud: mostly by the sky, so
        // the cloud palette's shade — greyer than the shade, though, since
        // what is above falling rain is the cloud, not blue sky. Left blue,
        // a typhoon's curtains came out a steel blue on a grey horizon
        vec3 ambient, glow, sunL, shade, moon, leaden;
        float diffuse;
        cloudLight(dayF, nightM, sunsetF, cloudSun, 0.0, ambient, glow, sunL, shade, moon, leaden, diffuse);
        vec3 col = mix(shade, ambient + glow, 0.15);
        col = mix(col, vec3(dot(col, vec3(0.30, 0.59, 0.11))), 0.40);
        // and from the side by a sun that is not behind the deck: drops
        // scatter forward, so the curtain is brightest toward the sun, but a
        // low sun across it still lights it — the orange curtains of an
        // evening shower. Toward the sunlit color, not added over the shade:
        // a lit curtain is the light it scatters, and the blue of the shade
        // under it turns an orange curtain a muddy pink
        vec2 hs = normalize(sunDir.xz + vec2(1e-5)), hr = normalize(rd.xz + vec2(1e-5));
        float fwd = 0.5 + 0.5 * dot(hs, hr);
        float side = (1.0 - diffuse) * (0.40 + 0.60 * fwd * fwd) * (0.80 + 0.40 * gr.y);
        col = mix(col, sunL * 1.15 + ambient * 0.10, clamp(side * 1.05, 0.0, 1.0));
        col = mix(col, leaden, gloom * 0.80 * (1.0 - side * 0.6));
        // and a lit curtain shows more than a shaded one: the drops scatter
        // the sun toward us against the shadow of the storm behind them
        a *= 1.0 + 0.60 * side * sunsetF;
        col += moon * 0.2;
        col += flash * vec3(0.75, 0.80, 1.0) * 0.40;
        OVERM(col, clamp(a, 0.0, 1.0), MV_AZ(0.15));
      }
    }
  }

  // ── Pannus (ragged scud beneath rain clouds) ──
  // Dark fragments racing fast beneath the cloud base. Layering dark shapes
  // over the bright leaking horizon reads as "there's another layer beneath
  // the thick deck", adding depth.
  // Near the horizon the cloud plane's projection diverges and high
  // frequency breaks down, so squeeze this into a band and stretch the
  // threshold's ramp wide to dissolve it into an outline-less haze instead.
  float fband = smoothstep(0.015, 0.075, rd.y) * smoothstep(0.42, 0.10, rd.y);
  if (u_mid.z > 0.02 && fband > 0.001 && stack) {
    vec2 fuv = planeUV(rd, rdY, ALT_LOW * 0.42, u_windOff * 2.4) + 77.0;
    float pedge = 0.90 - u_mid.z * 0.22;
    vec3 fr = cloudField(fuv, churn + 0.45, ldir, pedge, ramp * 2.2, pedge - 0.01);
    vec3 fcol = mix(vec3(0.030, 0.033, 0.040), vec3(0.26, 0.27, 0.29), dayF);
    OVERM(fcol, fr.x * u_mid.z * fband * 0.80, MV_PLANE(ALT_LOW * 0.42, 2.4));
  }
