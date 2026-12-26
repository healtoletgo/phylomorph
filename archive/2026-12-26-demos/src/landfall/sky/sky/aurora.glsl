// ── Aurora ──
// Curtains of light standing in the upper air toward the north, folding along
// wavy lines that run east to west and shimmering in vertical rays. A curtain
// is a vertical sheet between two altitudes, so a ray crosses it along some
// length of the sheet — which is what makes the folds: seen edge-on the sheet
// is a bright rib, seen face-on a faint veil. Marched in a few steps of
// altitude; each step projects the ray onto that altitude's plane, the way the
// cloud planes do, and asks how close it lands to the curtain's line. The
// curtains come overhead as the activity rises.
//
// Linear light; the caller gates it on night and cloud and scales it.
vec3 aurora(vec3 rd, float amt) {
  if (amt < 0.001 || rd.y < 0.02) return vec3(0.0);
  int STEPS = int(u_auroraSteps);
  const float A_LO = 1.0;     // the lower edge, ~100 km up: the bright green rim
  const float A_HI = 2.8;     // the top, where the red has faded
  float stand = mix(3.2, 0.3, amt);
  float t = u_time;
  // the march is coarse, and a coarse march through a thin sheet draws the
  // sheet once per step, as a stack of bands. Starting each pixel's march at
  // its own fraction of a step turns the stack into grain, which the eye
  // reads as the curtain's own shimmer; the sheet also thickens with height
  // (the top of a curtain is a diffuse glow, not a rib), so the upper steps
  // overlap into one. The fraction is interleaved gradient noise rather than
  // a hash — evenly spread over any few neighbouring pixels, so the grain
  // stays fine instead of clumping — stepped along the golden ratio each
  // frame so it never settles into a pattern
  // the target is small on a phone (a pixel is a few arc-minutes of curtain), where
  // a grain that changed each frame was a crawling moiré against the upscale: the
  // grain is fixed to the pixel, and what it would stripe — features finer than
  // the pixel — is averaged below by resolved(), so it has nothing left to beat
  float jitter = fract(52.9829189 * fract(0.06711056 * gl_FragCoord.x + 0.00583715 * gl_FragCoord.y));
  // a pixel's width on the plane of altitude a (the long way: along the ray's
  // flattening, which is the wider)
  float pxPlane = PX_ANGLE(rd) / (rd.y * rd.y);
  // how far the sheet's line moves between two steps: a sheet thinner than
  // that is drawn as separate bands, so it is widened to meet them, by as much
  // dimmer — the same mean, with no stack to stripe
  float stepX = abs(rd.x) / rd.y * (A_HI - A_LO) / u_auroraSteps;
  float stepY = abs(rd.z) / rd.y * (A_HI - A_LO) / u_auroraSteps;
  vec3 sum = vec3(0.0);
  for (int i = 0; i < STEPS; i++) {
    float k = (float(i) + jitter) / u_auroraSteps;
    float a = mix(A_LO, A_HI, k);
    vec2 p = rd.xz / rd.y * a;          // where the ray crosses this altitude
    // the main curtain's line across the sky: a slow, drifting wander
    float wander = (fbm2(vec2(p.x * 0.22 + t * 0.012, 3.1)) - 0.5) * 2.2
                 + (fbm2(vec2(p.x * 0.9 - t * 0.02, 7.7)) - 0.5) * 0.5;
    float fp = pxPlane * a;
    float d = p.y - (stand + wander);
    // the sheet's thickness varies along its length — folds bunch and
    // spread — and grows with height
    float w = (0.10 + 0.16 * fbm2(vec2(p.x * 0.5 + 11.0, t * 0.01))) * (1.0 + 2.2 * k);
    // a sheet thinner than the pixel is its mean over the pixel: wider, and by as much dimmer
    float we = sqrt(w * w + fp * fp * 0.25 + stepY * stepY * 0.3);
    float band = (w / we) * exp(-d * d / (we * we));
    // a second, fainter curtain further north
    float d2 = p.y - (stand + 1.4 + (fbm2(vec2(p.x * 0.3 - t * 0.009, 19.0)) - 0.5) * 2.0);
    float w2 = 0.25 * (1.0 + 2.2 * k);
    float we2 = sqrt(w2 * w2 + fp * fp * 0.25 + stepY * stepY * 0.3);
    band += 0.5 * (w2 / we2) * exp(-d2 * d2 / (we2 * we2));
    // rays: vertical striations along the curtain, shimmering, softer up top
    // each octave fades to the noise's mean (0.5) where it is finer than the pixel,
    // and where the phase still jumps more than a period between two steps (the
    // steep march, at the lowest tiers) to the same, so a stack of steps cannot hatch
    float ray = mix(0.5, vnoise(vec2(p.x * 7.0 + t * 0.35, 1.3)), resolved(1.0 / 7.0, max(fp, stepX * 12.0 / u_auroraSteps))) * 0.6
              + mix(0.5, vnoise(vec2(p.x * 19.0 - t * 0.6, 5.1)), resolved(1.0 / 19.0, max(fp, stepX * 12.0 / u_auroraSteps))) * 0.4;
    ray = mix(ray * ray * 1.6 + 0.15, 0.75, k * 0.7);
    // bright at the lower edge, thinning upward
    float prof = exp(-k * 2.2);
    // green at the foot, red up top; at high activity a purple fringe below the green
    vec3 col = mix(vec3(0.20, 1.00, 0.45), vec3(0.95, 0.25, 0.40), smoothstep(0.25, 1.0, k));
    col = mix(col, vec3(0.70, 0.35, 1.00), smoothstep(0.2, 0.0, k) * amt * 0.6);
    sum += col * band * ray * prof;
  }
  // the path through the slab lengthens as the ray flattens toward the
  // horizon. Brightness rises faster than the amount: a quiet night's arc is
  // faint, a storm's curtains are not
  return sum * (1.0 / u_auroraSteps) * amt * (0.35 + 0.65 * amt)
       * min(1.0 / max(rd.y, 0.15), 3.0) * 0.35;
}
