  // ── The night's integrated starlight (the cube only, u_probe): the eye sees the stars as points and grain, the land the radiance they sum to over the dome.
  // 0.05 is the gain the star pass gives the band's unresolved remainder (starLight, 0.050), here for the whole dome; gated as the stars are (night, cloud, gloom).
  // The city's glow is not here: it is drawn once, in the stack, and the eye and the cube both read it
  if (u_probe > 0.5 && skyLight) {
    float pgate = smoothstep(-0.02, 0.02, rd.y) * starF * clamp(1.0 - u_cover * 1.4, 0.0, 1.0) * (1.0 - gloom);
    sky += L(vec3(0.62, 0.70, 0.95)) * 0.05 * pgate * (0.6 + 0.4 * h);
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
  fragColor = vec4(sky, max(starKeepA, moonKeepA));
}
