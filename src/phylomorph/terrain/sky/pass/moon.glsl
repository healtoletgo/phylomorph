  // ── Moon ──
  // Where the ephemeris puts it. The disc itself (its face, phase, earthshine
  // and the eclipse) is not drawn here: it is drawn at the canvas's own pixels
  // by moon.ts after this target is laid down, so it stays sharp at any tier.
  // This pass keeps what is soft: the light the moon puts on the clouds, its
  // halo, the bloom round its limb, and in the alpha how much of the disc the
  // sky lets through at this pixel (moonKeepA, as starKeepA is for the stars)
  vec3 moonDir = dirFromAngles(u_moon.x, u_moon.y);
  float moonUp = smoothstep(-0.03, 0.03, moonDir.y);
  float moonVis = moonUp * clamp(1.0 - u_cover * 0.9 - gloom, 0.0, 1.0);
  // how much moonlight there is for the clouds and the night: a full moon
  // high up gives all of it, a crescent a sliver, a set moon none — with a
  // floor for the starlight and airglow a night keeps regardless. u_moon.z
  // already carries an eclipse (see bind), so a moon in the Earth's shadow
  // leaves the night nearly as dark as a new one
  float nightM = nightF * mix(0.3, 1.0, moonUp * u_moon.z);
  float moonAng = acos(clamp(dot(rd, moonDir), -1.0, 1.0));
  // for the clouds: how much of the moon's light a thin cloud this far from
  // it carries on forward — not cut by the cover, since the cloud is the
  // thing in front — and the corona it is colored with
  // Measured from the limb, not the centre, so a glow peaking at the centre
  // puts no hot spot inside a moon behind a cloud, nor the corona's rings
  float moonLimb = max(moonAng - u_moonRad, 0.0);
  g_moonFwd = moonUp * u_moon.z * nightF
            * (exp(-moonLimb / 0.03) * 1.6 + exp(-moonLimb / 0.13) * 0.65 + exp(-moonLimb / 0.40) * 0.12);
  g_corona = corona(moonLimb);
  // the sun's, likewise from its limb (the drawn disc's flat core reaches
  // about 0.035 rad out at the default size, u_sunLook.w as drawn) and not
  // cut by the cover. Within ten degrees or so; past fifteen there is
  // nothing a thin cloud makes of it
  float sunLimb = max(acos(clamp(dot(rd, sunDir), -1.0, 1.0)) - u_sunLook.w, 0.0);
  g_sunLimb = sunLimb;
  g_sunFwd = dayF * smoothstep(-0.02, 0.08, sunEl)
           * (exp(-sunLimb / 0.10) + exp(-sunLimb / 0.20) * 0.40)
           * smoothstep(0.30, 0.18, sunLimb);
  g_sunCorona = corona(sunLimb);
  // what of the disc this pixel lets through, for the crisp disc to multiply by: only near the moon (the stars' own is the other half of this alpha)
  float moonKeepA = 0.0;
  if (moonVis > 0.0 && skyLight) {
    float ang = moonAng;
    moonKeepA = moonVis * smoothstep(u_moonRad * 6.0, u_moonRad * 3.0, ang);
    vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), moonDir) + vec3(1e-6, 0.0, 0.0));
    vec3 up = cross(moonDir, right);
    float vis = moonVis;
    vec2 muv = vec2(dot(rd, right), dot(rd, up)) / max(u_moonRad, 1e-4);
    // Bloom: a little scatter around the lit limb, warm like the light that
    // causes it, growing with the phase. Kept small — a wide halo is what a
    // camera sees, not an eye, and it swallowed the disc
    vec2 litDir = normalize(vec2(dot(sunDir, right), dot(sunDir, up)) + vec2(1e-5, 0.0));
    float sideW = 0.5 + 0.5 * dot(muv, litDir) / max(length(muv), 1e-3);
    sideW = 0.12 + 0.88 * sideW;
    float rim = exp(-max(ang - u_moonRad, 0.0) * 55.0) * (0.1 + 0.9 * u_moon.z)
              * (1.0 - 0.85 * u_moonEclipse);
    sky += L(vec3(1.0, 0.95, 0.87)) * rim * sideW * 0.10 * vis * nightF;
    // a whisper of scattered moonlight haze just past the limb, all around
    sky += L(vec3(0.45, 0.55, 0.75)) * exp(-max(ang - u_moonRad, 0.0) * 11.0)
         * 0.025 * vis * u_moon.z * nightF;
    wide = max(wide, rim * sideW * 0.10 * vis * 0.7);
  }
