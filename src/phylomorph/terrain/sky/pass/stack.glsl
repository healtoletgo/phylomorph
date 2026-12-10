  // ── Applying the stack (the split variant) ──
  if (u_cloudMode > 1.5) {
    // Composite: the stack was drawn at its own resolution in mode 1. The 22°
    // halo goes beneath all of it here rather than between the cirrostratus
    // and the layers above — the one place the split departs from one pass
    vec3 halo = iceHalo(rd, el, sunDir, sunAng, sunVis, moonDir, moonAng, moonVis, nightF);
    if (halo.r + halo.g + halo.b > 0.0) disp = encodeSrgb(L(disp) + halo);
    // sampled where this pixel's ray was cast — after any lens droplet bent
    // it — since mode 1 drew the stack for the undistorted rays over the same
    // 0..1 frame
    vec4 ct = CLOUD_FETCH(p);
    cC = ct.rgb;
    cT = ct.a;
  } else if (u_cloudMode > 0.5) {
    fragColor = vec4(cC, cT);
    return;
  }
  disp = disp * cT + cC;
  // The city's light on the cloud's underside, which the land below is lit by as well as the eye: the cloud the stack drew (1 - cT) sends the Bortle class's
  // sodium/LED orange back down, less where the cloud is far from the city (a base ~1.5 km up, seen at elevation el, lies 1.5 km / tan(el) off; the glow's reach ~6 km)
  float cityK = pow(clamp((u_sky.x - 2.0) / 6.0, 0.0, 1.0), 1.5);
  if (cityK > 0.0 && starF > 0.0 && skyLight) {
    float cot = sqrt(max(1.0 - rd.y * rd.y, 0.0)) / max(rd.y, 0.03);
    float cityCloud = 0.18 * cityK * (1.0 - cT) * exp(-0.25 * cot) * smoothstep(-0.02, 0.02, rd.y) * starF * (1.0 - gloom * 0.5);
    // The dome: the same light on the clear air, a grey-orange skyglow brightest at the horizon and falling with altitude (e-fold ~16 degrees), through whatever cloud lies
    // in front (cT). The config names no city direction, so it is all round the horizon. The probe reads this pass too, so the land and the sea are lit by it as well
    float dome = 0.07 * cityK * cT * exp(-3.5 * max(el, 0.0)) * smoothstep(-0.02, 0.02, rd.y) * starF * (1.0 - gloom * 0.5);
    disp = encodeSrgb(L(disp) + L(vec3(1.0, 0.62, 0.30)) * cityCloud + L(vec3(0.85, 0.62, 0.45)) * dome);
  }
  starKeepA *= cT;
  moonKeepA *= cT;
  // The stack here is all its layers as one, and the ice that makes the parhelion is
  // in it: laid under, as the halo is, the parhelion would go dim just where its
  // cloud is thick. So it goes over, through what lies in front of it, which is
  // what the stack lets through less what the ice takes
  if (u_cloudMode > 1.5) {
    float parheliaT;
    vec4 parhelion = parhelia(rd, el, rdY, horizonFade, sunDir, sunVis, cloudSun, gloom, parheliaT);
    if (parhelion.a > 0.0) {
      disp = encodeSrgb(mix(L(disp), parhelion.rgb, parhelion.a * min(cT / max(parheliaT, 0.01), 1.0)));
    }
  }
