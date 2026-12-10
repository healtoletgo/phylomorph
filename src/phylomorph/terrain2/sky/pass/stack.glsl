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
  starKeepA *= cT;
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
