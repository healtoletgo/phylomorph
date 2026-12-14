  // ── Rain ──
  // Rain is seen as depth more than as drops: a few long faint streaks close
  // by, coming down fast; shorter, finer, slower ones behind them, more and
  // more of them; and past those the rain that cannot be made out, which is
  // a greying of the view, deeper the lower one looks and where a heavier
  // curtain of it is passing.
  //
  // Laid out along the view ray, not the screen: columns stand at fixed
  // azimuths and the drops run down in elevation, so turning the camera
  // carries the rain with the sky instead of leaving it pasted on the glass.
  // A column of constant azimuth is exactly how a vertical line projects, so
  // looking up, the streaks converge on the zenith the way real rain does.
  // In a wind the drops still fall along parallel lines, only leaning ones,
  // and those converge on the point upwind that the rain comes from: so the
  // azimuths and elevations are taken about that point instead of the zenith.
  //
  // The scales are per radian of view — the default framing shows about
  // FALL_REF radians top to bottom — so zooming in magnifies the rain with the sky.

  // ── Snow ──
  // What reads as snow to the eye is not white discs coming down at an even
  // pace. It is flakes of every size at once, each a little different in
  // shape and in how light it is, swaying as they fall and swung about
  // together by the air; and behind them the snow that is too far off to
  // make out, which is only a whitening of the view, deeper the lower one
  // looks and where a thicker fall is passing.
  //
  // So the whitening goes on first and the flakes over it: laid on after
  // them, as it was, it took half their contrast with it.
  //
  // The flakes are in layers by distance, and a flake once there stays: it
  // comes down the sky from the point the snow comes from to the point it is
  // going to and is in view all the way. They used to live in a thin shell
  // of a lattice round the eye, which a flake moving along the ray left: off
  // the middle of the frame the small ones were there for a tenth of a
  // second, and the fall flickered.
  //
  // Seen from inside, snow that all moves one way comes out of one point of
  // the sky and goes into the point opposite, along the great circles
  // between (straight lines in the frame). So each layer is a lattice in the
  // longitude round that axis and the Mercator latitude along it, which
  // keeps its cells square everywhere, smaller toward the two points as the
  // snow there is further off. A flake moves down its column and nowhere
  // else; u_snowRun is how far, integrated on the CPU (snowVelocity).

  // back to linear light for the flash, which adds
  sky = L(disp);

  // lightning's glow reflected across the whole sky
  sky += flash * L(vec3(0.85, 0.9, 1.1)) * (0.18 + 0.3 * (1.0 - h)) * FLASH_LUM;
  // the blue-white of a flash already runs past 1.0 and gets clipped; in P3 more
  // of it survives. Claimed at the glow's own weight, so it covers the whole sky
  // during a flash and nothing between flashes
  wide = max(wide, clamp(flash * (0.18 + 0.3 * (1.0 - h)), 0.0, 1.0) * 0.7);
