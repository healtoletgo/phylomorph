/**
 * One meteor from one independent stream. See meteorStreak for the rate maths.
 *
 * As real meteors go: each comes from a radiant (the shower's, or for a sporadic its own, somewhere above the horizon and more often high
 * than low) and runs along a great circle away from it. It lights some 110 km up and is gone by 80 km, so its trail is short near the
 * radiant and longest about 90 degrees from it (length by the sine of that angle): typically 5 to 30 degrees, most about 10 to 15. It
 * lasts 0.15 to 0.7 s. Near the horizon it is farther off: shorter, slower and dimmer. One in sixteen is a fireball: longer, slower,
 * brighter, with a train that lingers.
 */
vec3 meteorOne(vec3 rd, float t, float rate, float hasRadiant, vec2 radiant, float seed) {
  const float CELL = 1.6;                       // seconds per slot
  const float BURN_IN = 0.72;                   // the head keeps moving as it goes out: from here, in units of its flight
  const float BURN_OUT = 1.20;
  float slot = floor(t / CELL) + seed;
  float p = hash11(slot * 1.37);
  if (p > clamp(rate / 3600.0 * CELL, 0.0, 0.92)) return vec3(0.0);
  float fb = step(0.94, hash11(slot * 23.7));

  // where in the sky it is: anywhere above the horizon (a little up, so it is not lost behind the land)
  float a = hash11(slot * 3.11) * 6.2831;
  float e = asin(mix(0.08, 1.0, hash11(slot * 5.77)));   // even over the sky's area
  vec3 origin = dirFromAngles(e, a);
  // its radiant: the shower's, or a sporadic's own (above the horizon; denser high up, as the rate goes with its elevation's sine)
  // hasRadiant: the share of meteors that are the shower's, this one's by its hash
  vec3 rad = hash11(slot * 29.3) < hasRadiant
    ? dirFromAngles(radiant.x, radiant.y)
    : dirFromAngles(asin(sqrt(hash11(slot * 7.3))), hash11(slot * 9.13) * 6.2831);
  float cosD = clamp(dot(origin, rad), -0.999, 0.999);
  float sinD = sqrt(1.0 - cosD * cosD);          // the sine of its distance from the radiant
  if (sinD < 0.02) return vec3(0.0);             // at the radiant itself: a point, not a streak
  vec3 dir = normalize(origin * cosD - rad);     // along the great circle, away from the radiant
  dir = normalize(dir - origin * dot(dir, origin));

  // how far off it is: at the zenith about 100 km, toward the horizon several times that
  float near = mix(0.35, 1.0, sin(e));
  // its length on the sky, radians: 5 to 30 degrees, most short, by the sine of its distance from the radiant and its nearness
  float u = hash11(slot * 11.7);
  float span = radians(6.0 + 26.0 * u * u) * (0.3 + 0.7 * sinD) * near * (1.0 + 0.6 * fb);
  float dur = (0.15 + 0.45 * hash11(slot * 19.1)) * (1.0 + 0.5 * fb) / mix(0.7, 1.0, near); // seconds
  dur = min(dur, CELL * 0.98 / (BURN_OUT + 0.6 * fb));

  float ph = fract(t / CELL);
  float travel = ph * CELL / dur;                // 1.0 at the nominal end, keeps rising
  if (travel > BURN_OUT + 0.6 * fb) return vec3(0.0);

  float along = dot(rd, dir);
  float front = dot(rd, origin);
  if (front < cos(span + 0.05)) return vec3(0.0);
  float perp = length(rd - dir * along - origin * front);

  float head = travel * span;                    // never clamped: it never halts
  float back = head - along;
  if (back < 0.0) return vec3(0.0);
  // the trail marks where the head has been, so it grows out of nothing
  float trailLen = min(span * 0.88, head);
  if (back > trailLen) return vec3(0.0);
  float w01 = clamp(back / max(trailLen, 1e-4), 0.0, 1.0);

  // near-constant width, about a pixel: a taper reads as a comet. Brightness carries the shape
  float width = mix(0.0019, 0.0016, w01) * (1.0 + 0.8 * fb);
  float core = exp(-(perp * perp) / (width * width));
  float prof = smoothstep(0.0, 0.07, w01) * (1.0 - smoothstep(0.30, 1.0, w01));
  float age = back / max(span, 1e-4);            // in flights: the tail is left behind, not towed
  prof *= exp(-age * 3.2);
  prof = mix(prof, max(prof, exp(-age * 1.2) * 0.35), fb); // the fireball's train
  // it brightens as it goes deeper, then burns out over a smooth ramp while still moving
  float burn = 1.0 - smoothstep(BURN_IN, BURN_OUT + 0.6 * fb, travel);
  burn *= burn;
  float life = smoothstep(0.0, 0.035 * CELL / dur, ph) * burn * mix(0.6, 1.0, smoothstep(0.0, 0.7, travel));

  // most are white to pale yellow; some green (magnesium), a few orange (sodium)
  float hue = hash11(slot * 17.3);
  vec3 trailCol = hue < 0.55 ? vec3(1.00, 0.97, 0.88)
                : hue < 0.80 ? vec3(1.00, 0.88, 0.55)
                : hue < 0.93 ? vec3(0.66, 1.00, 0.72)
                             : vec3(1.00, 0.72, 0.45);
  vec3 col = mix(trailCol, vec3(1.0), (1.0 - smoothstep(0.0, 0.30, w01)) * 0.7);
  // dimmer toward the horizon: farther, through more air
  float bright = (0.7 + 0.5 * hash11(slot * 13.9)) * near * (1.0 + 5.0 * fb);
  return col * core * prof * life * bright;
}

/**
 * Meteors — the same event machinery as lightning: chop the clock into slots,
 * hash each one, and fire if it clears the threshold.
 *
 * Drawn in ray space, so a meteor stays where it is in the sky while the view
 * swings rather than being glued to the frame.
 *
 * zhr is a real ZHR, and a ZHR is defined for an observer watching the *whole
 * sky*. A 49-degree frame covers under a tenth of it, so an honest ZHR 100 puts
 * roughly one meteor in shot every few minutes — correct, and useless as a
 * control. What was actually wrong was the ceiling: one meteor per slot capped
 * the whole-sky rate no matter how high the number went. Several independent
 * streams run in parallel now, each carrying its share, so the rate means
 * something across the range and more than one can be in the air at once (which
 * is what shower photographs show anyway).
 */
vec3 meteorStreak(vec3 rd, float t, float zhr, float hasRadiant, vec2 radiant) {
  if (zhr < 0.01) return vec3(0.0);
  const int STREAMS = 24; // enough that the slider's top (some 14 a second over the whole sky) is met, not capped
  vec3 total = vec3(0.0);
  for (int k = 0; k < STREAMS; k++) {
    float fk = float(k);
    // offset each stream's clock and its hash, or all four fire together
    total += meteorOne(rd, t + fk * 0.31, zhr / float(STREAMS), hasRadiant, radiant, fk * 131.7 + u_seed.y);
  }
  return total;
}
