// ── The sky's own color, by direction ──
// The gradient, the magic hour and the anti-twilight: what the sky is before
// the polarizer, the overcast and the gloom act on it, and before any light is
// added to it. A function of direction rather than a stretch of main() so the
// sea can ask what it mirrors. Display-encoded (see the note at disp in
// main); wide collects the gamut claim the way main's does.
vec3 skyBase(vec3 rd, float el, float h, vec3 sunDir, float sunEl,
             float dayF, float sunsetF, inout float wide) {
  // ── Base sky gradient ──
  // These four and the two ramps below stay display-encoded: the gradient was
  // hand-tuned as a straight line in that space, and a straight line in linear
  // light is a different curve (measurably ~+28/255 brighter at the midpoint).
  // Interpolate where it was authored, then decode once into the scene.
  vec3 dayZen  = vec3(0.10, 0.34, 0.74);      // deep summer blue
  vec3 dayHor  = vec3(0.66, 0.83, 0.96);
  vec3 nightZen = vec3(0.010, 0.018, 0.048);
  vec3 nightHor = vec3(0.045, 0.065, 0.115);
  vec3 zen = mix(nightZen, dayZen, dayF);
  vec3 hor = mix(nightHor, dayHor, dayF);
  // the approach to zenith color should look like scattering: saturate it
  // exponentially against elevation
  // (the top of the screen isn't the zenith, so holding this in screen
  // coordinates would make the blue shallower depending on framing)
  vec3 disp = mix(hor, zen, 1.0 - exp(-max(el, 0.0) * 2.6));

  // ── Magic hour ──
  // Toward the sun the horizon goes red, then orange, then yellow up into
  // the blue: the sunlight's own color after its long path through the air,
  // scattered back by the air near the horizon. The band climbs as the sun
  // sinks and shrinks to a rim once the sun is well under; away from the
  // sun the horizon stays cool — the Earth's shadow and the Belt of Venus
  // are what is there, below. The zenith keeps its blue all along: a sunset
  // sky is blue overhead, not mauve. (This used to be one orange laid over
  // the whole lower sky, the far side included, with a mauve over the rest;
  // every sunset came out the same salmon.)
  float towardSun = clamp(dot(normalize(vec3(rd.x, 0.0, rd.z) + 1e-5),
                              normalize(vec3(sunDir.x, 0.0, sunDir.z) + 1e-5)), -1.0, 1.0);
  // not zero on the far side: at magic hour the whole lower air is lit by
  // the reddened sun and takes a cast of its own, fainter and pinker than
  // the band — the glow the hour is named for, which a far side left cold
  // lost
  float side = 0.22 * u_sunset.y + (1.0 - 0.22 * u_sunset.y) * smoothstep(-0.55, 0.85, towardSun);
  // how much of the sun's warmth there is: golden hour in from 14° up, full
  // from the horizon to 3° under, gone by 9° under
  float warmth = smoothstep(0.25, 0.03, sunEl) * smoothstep(-0.16, -0.05, sunEl);
  if (warmth > 0.001) {
    // the band's height in h: climbs as the sun goes down, then collapses
    float bandTop = 0.22 + 0.30 * smoothstep(0.10, -0.03, sunEl) - 0.34 * smoothstep(-0.05, -0.15, sunEl);
    // a harder sunset climbs higher and goes redder
    bandTop *= 0.75 + 0.25 * u_sunset.x;
    float y = h / max(bandTop, 0.05);
    vec3 red = vec3(1.0, 0.36, 0.14), orange = vec3(1.0, 0.58, 0.22), yellow = vec3(1.0, 0.86, 0.50);
    vec3 warmCol = y < 0.35 ? mix(red, orange, y / 0.35) : mix(orange, yellow, min((y - 0.35) / 0.65, 1.0));
    // redder the lower the sun: the light has farther to come
    warmCol = mix(warmCol, warmCol * vec3(1.0, 0.72, 0.55), smoothstep(0.03, -0.08, sunEl) * 0.6);
    warmCol = mix(warmCol, warmCol * vec3(1.0, 0.70, 0.55), clamp(u_sunset.x - 1.0, 0.0, 1.0) * 0.6);
    // the far side's share is pinker: it is lit light, not the sun's own
    warmCol = mix(mix(warmCol, vec3(0.95, 0.62, 0.62), 0.5), warmCol, smoothstep(-0.3, 0.6, towardSun));
    float wedge = (1.0 - smoothstep(0.45, 1.0, y)) * side * warmth;
    disp = mix(disp, warmCol, min(wedge * 0.85 * u_sunset.x, 1.0));
    // a lavender wash where the band meets the blue: faint all round, more
    // on the sun's side
    vec3 mauve = vec3(0.60, 0.42, 0.62);
    float band = smoothstep(0.6, 1.05, y) * (1.0 - smoothstep(1.3, 2.0, y)) * warmth;
    disp = mix(disp, mauve, min(band * (0.12 * u_sunset.y + 0.18 * side), 1.0));
    wide = max(wide, wedge * 0.5);
  }

  // ── Anti-twilight: the Earth's shadow and the Belt of Venus ──
  // Opposite a sun just under the horizon, the Earth's own shadow climbs the
  // sky as a band of blue-grey, and above it the air still in sunlight sends
  // back reddened light as a band of rose — the anti-twilight arch. The
  // shadow's edge stands about as high as the sun is deep, arching down away
  // from the antisolar point; the belt rides a few degrees above it. In by
  // sundown, gone by civil dusk, and the same again before sunrise. Without
  // it the far horizon at magic hour was only the amber's leftover, a beige
  // where the real sky goes cool.
  float twi = smoothstep(0.04, -0.01, sunEl) * smoothstep(-0.14, -0.06, sunEl);
  float away = smoothstep(0.45, -0.55, towardSun);
  float amt = twi * away;
  if (amt > 0.001) {
    float edge = max(-sunEl, 0.0) * max(-towardSun, 0.0);
    // the shadow: cooler and darker than the lit air above it, and it
    // takes back the amber the far horizon was given above
    float shadow = smoothstep(edge + 0.035, edge - 0.025, rd.y);
    disp *= mix(vec3(1.0), vec3(0.72, 0.78, 0.94), shadow * amt * 0.8);
    // the belt: a soft band of rose, brightest right above the shadow's
    // edge and fading away upward into the blue — a sharp foot, a long head
    float c = edge + 0.04;
    float d = (rd.y - c) / (rd.y > c ? 0.085 : 0.035);
    float belt = exp(-d * d) * smoothstep(-0.02, 0.01, rd.y);
    // dimmer the deeper the sun: the sky it sits in is dimming too
    vec3 rose = mix(vec3(0.60, 0.34, 0.42), vec3(0.98, 0.62, 0.64), smoothstep(-0.08, 0.0, sunEl));
    disp = mix(disp, rose, belt * amt * 0.36);
    wide = max(wide, belt * amt * 0.36 * 0.5);
  }
  return disp;
}

// what the weather does to the sky's color, wherever it is looked at
vec3 skyWeather(vec3 disp, float dayF, float gloom) {
  // overcast: the sky's blue drains toward a bright grey (including the sky peeking through gaps)
  float overcastSky = smoothstep(0.5, 0.95, u_cover);
  disp = mix(disp, mix(vec3(0.050, 0.055, 0.070), vec3(0.70, 0.73, 0.76), dayF), overcastSky * 0.85);
  // severe weather: darken the whole sky to a leaden grey
  disp = mix(disp, vec3(0.16, 0.18, 0.21) * (0.25 + 0.75 * dayF), gloom * 0.75);
  return disp;
}


// One layer of the cloud stack: a display-space wash, disp = mix(disp, col, a).
//
// The split variant (CLOUD_SPLIT, compiled only when cloudScale is asked for)
// uses that a run of such washes composes to a single affine map
// disp -> disp * cT + cC — cT what the stack lets through, cC what it adds —
// and accumulates the map instead, which is what lets the stack be drawn on
// its own at a lower resolution and laid over the sky afterwards
// (u_cloudMode). Mathematically identical to washing disp layer by layer.
//
// Without it, every macro below reduces to the one-pass shader as it always
// was. That matters for more than tidiness: carrying the split's unused
// branches and sampler cost the one pass 6-16% even with no clouds at all
// (an M2 Max, paired GPU timer queries), a whole-program effect of their mere
// presence.
#define OVER(col, a) { float a_ = (a); cC = mix(cC, (col), a_); cT *= 1.0 - a_; }
#define CLOUD_STACK (u_cloudMode < 1.5)
#define SKY_LIGHT (u_cloudMode < 0.5 || u_cloudMode > 1.5)

// A layer's wash, and how the layer moves: v, the velocity across the cloud
// plane (rd.xz / rdY) at which a point of its pattern drifts, per unit of
// u_windOff (it moves by -v·dw). Everywhere but a sky cache's keyframe the
// motion is dropped unread and this is OVER. In the keyframe the texel's
// one velocity is taken from its layers, for the composite to move its
// picture by (see cacheFetch). One picture of several layers can only move
// one way: where layers cross, whichever is followed, the rest are moved
// wrongly and dissolve where they belong, or worse, a faint fast layer
// over a slow textured one drags the texture along with it and snaps it
// back each keyframe, a shimmer in the grain. So each layer counts by the
// square of how much of the texel it is, behind what lies in front of it
// (mvW the sum; the whole wash, as the colour is, so a layer in front
// scales every one behind it by (1 - a)²), and by how slowly it moves: the
// most of the texel wins, and between two alike the slower — a fast faint
// scud over a cirrocumulus sheet dissolves as the cache always drew it
// rather than dragging the sheet
#define OVERM(col, a, v) OVER(col, a)
