  // ── The night's light for the land (the cube only, u_probe): the stars and the glow of the sky that the eye sees as points and a horizon rim, as the radiance
  // they sum to over the dome, added over the clouds (cloud lit from below sends the city's light back down). Starlight is gated as the stars are (night, cloud,
  // gloom). The city's glow is the Bortle class's, orange, brightest low; it needs no clear sky, and a dark site has none to send
  if (u_probe > 0.5 && skyLight) {
    float pgate = smoothstep(-0.02, 0.02, rd.y) * starF * clamp(1.0 - u_cover * 1.4, 0.0, 1.0) * (1.0 - gloom);
    sky += L(vec3(0.62, 0.70, 0.95)) * 0.05 * pgate * (0.6 + 0.4 * h);
    float city = pow(clamp((u_sky.x - 2.0) / 6.0, 0.0, 1.0), 1.5) * smoothstep(-0.02, 0.02, rd.y);
    sky += L(vec3(1.0, 0.62, 0.30)) * 0.06 * city * starF * (1.0 + 2.0 * u_cover) * (0.4 + 0.6 * exp(-h * 1.5)) * (1.0 - gloom * 0.5);
  }

  // ── Linear light → display ──
  // Everything above this line is linear scene light and may run far past 1.0
  // (the sun's core, a lightning flash). Everything below is display-referred:
  // the film grade, the gamut conversion and the dither all keep their original
  // meaning only in encoded values, so they stay on this side of the encode.
  sky = encodeSrgb(tonemap(max(sky, 0.0)));

  // dither (to prevent banding). Last, so it lands in whatever space the 8-bit
  // drawing buffer actually quantizes
  sky += (hash12(gl_FragCoord.xy + fract(u_time)) - 0.5) * (2.0 / 255.0);
  fragColor = vec4(sky, starKeepA);
}
