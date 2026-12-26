  // ── Rainbow ──
  // Sunlight sent back by the raindrops: a ring 42° from the point opposite
  // the sun, red on the outside, and a fainter second ring outside it with
  // the colors reversed; between the two the air sends back less and the
  // sky is a shade darker — Alexander's band. Needs the rain and the sun at
  // once, so a downpour under a full deck shows none; a shower with the sun
  // out behind the camera is the sky it was made for. Drawn after the
  // clouds: the rain falls beneath them
  if (u_bow > 0.01 && sunVis > 0.0) {
    float ang = acos(clamp(-dot(rd, sunDir), -1.0, 1.0));
    // a light shower is bow enough; what the gloom took from the sun's disc
    // it takes from the bow only in part — a bow stands against dark rain
    float amt = smoothstep(0.03, 0.25, u_bow) * sqrt(sunVis) * smoothstep(-0.02, 0.06, rd.y);
    float deg = ang * 57.2958;
    if (deg > 25.0 && deg < 64.0) {
      // A bow is only where there are drops in the sunlight, and a shower is
      // never an even curtain: it comes and goes along the arc, and is most
      // often strongest low down, in front of the rain, fading as the arc
      // climbs into the drier air above
      float along = fbm2(rd.xz * 2.2 + vec2(rd.y * 3.1, 7.3) + u_evo * 0.04);
      amt *= smoothstep(0.25, 0.65, along) * mix(1.0, 0.35, smoothstep(0.05, 0.65, rd.y));
      vec3 bows = bowLight(deg);
      // the colors are light added to the sky, and never pure: the drops
      // span sizes, and the sun is half a degree across
      float lum = dot(bows, vec3(0.2126, 0.7152, 0.0722));
      bows = mix(vec3(lum), bows, 0.72);
      float dark = smoothstep(0.73, 0.76, ang) * smoothstep(0.90, 0.87, ang);
      sky *= 1.0 - dark * amt * 0.12;
      // already linear: the colors are mixed as light, not as paint
      sky += bows * amt * 0.8;
      // how far the light strays from white is what needs the wide gamut
      float chroma = max(bows.r, max(bows.g, bows.b)) - min(bows.r, min(bows.g, bows.b));
      wide = max(wide, min(chroma * 3.0, 1.0) * amt * 0.6);
    }
  }
