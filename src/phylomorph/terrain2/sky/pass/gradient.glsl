  // ── The sky's color in this direction: gradient, magic hour, anti-twilight ──
  // Held display-encoded as disp rather than decoded straight away: every
  // overlay() below would only re-encode it. See the note on disp at the clouds.
  vec3 disp = skyBase(rd, el, h, sunDir, sunEl, dayF, sunsetF, wide);
  // kept as it is here, before the polarizer: the air in front of a tower
  // or a distant cumulus is this sky's own color (see their aerial perspective)
  vec3 airSky = disp;

  // overcast and severe weather
  disp = skyWeather(disp, dayF, gloom);

  // into linear light for the part of the sky that is added light
  vec3 sky = L(disp);

  // the cloud-stack pass (mode 1) writes only the clouds, so the night sky's
  // light below — the dearest of it, the star grids — is not drawn there
  bool skyLight = SKY_LIGHT;
