  // ── Crepuscular rays ──
  // Sunlight through the gaps in a cloud deck lights the air it crosses, and
  // the lit air between the shadows reads as shafts fanning out from the
  // sun. The cloud stack's alpha is the deck's transmittance, pixel by pixel,
  // so a march along the line toward the sun's place on screen, summing what
  // gets through, is how much sunlit air stands between this pixel and the
  // sun — the shadow-volume integral in screen space. Only here, in the
  // composite, where that stack exists to be read; jittered per pixel so the
  // march's steps do not band
  if (u_cloudMode > 1.5 && u_rays > 0.001 && sunVis > 0.0) {
    vec3 proj = projectDir(sunDir, u_cam.x, u_cam.y, u_cam.z, aspect);
    float near = proj.z > 0.0 ? smoothstep(2.4, 1.2, max(abs(proj.x), abs(proj.y))) : 0.0;
    if (near > 0.0) {
      vec2 sunPos = proj.xy * 0.5 + 0.5;
      vec2 dp = sunPos - p;
      const int N = 24;
      float jitter = fract(52.9829189 * fract(0.06711056 * gl_FragCoord.x + 0.00583715 * gl_FragCoord.y));
      float lit = 0.0, wsum = 0.0;
      for (int i = 0; i < N; i++) {
        float f = (float(i) + jitter) / float(N);
        vec2 q = clamp(p + dp * f, 0.0, 1.0);
        float wgt = 1.0 - f * 0.5;
        lit += CLOUD_FETCH(q).a * wgt;
        wsum += wgt;
      }
      // squared: a line half in cloud is a shadow, not half a shaft
      float shaft = lit / wsum;
      shaft *= shaft;
      // the shafts show against the sky near the sun, and most when the sun
      // is low and the air it crosses is long
      float glow = exp(-sunAng * 1.5) * near * sunVis * u_rays
                 * (0.35 + 0.65 * smoothstep(0.6, 0.05, sunDir.y));
      vec3 shaftCol = L(mix(vec3(1.0, 0.95, 0.85), vec3(1.05, 0.62, 0.35), sunsetF));
      disp = encodeSrgb(L(disp) + shaftCol * shaft * glow * 1.2);
    }
  }
