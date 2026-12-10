// ── Forms of the ten cloud genera ──────────────────────
// The ten genera reduce to "4 forms (filament/stratiform/granular/convective)
// × 3 altitudes". Altitude is handled by the cloud plane's projection scale;
// per-genus differences are the parameters passed to the functions below.
// Convective forms (cumulus/cumulonimbus) aren't a plane, so each is built
// inline in the body instead.

// intersection of the view ray with a cloud plane at altitude alt. Higher clouds make same-size lumps look smaller
vec2 planeUV(vec3 rd, float rdY, float alt, float wind) {
  return rd.xz / rdY * alt + vec2(wind, wind * 0.15);
}

// a pixel's footprint on a plane at alt, along its x and y: its own width,
// drawn out along the ray the lower it looks
vec2 planeFoot(vec3 rd, float rdY, float alt) {
  vec2 hd = normalize(rd.xz + vec2(1e-5));
  return PX_ANGLE(rd) * alt / rdY * sqrt(1.0 + (1.0 / (rdY * rdY) - 1.0) * hd * hd);
}

// Stratiform (cirrostratus / altostratus / nimbostratus / stratus) — sheet-like clouds.
//
// Higher clouds look flatter, but a thick low-hanging layer (nimbostratus)
// shows a belly of "boundary-less mass sagging and undulating". turb is
// that strength. Raising breakup opens up gaps. Return value: x=coverage,
// y=thickness (0=thin, 1=thick)
vec2 stratiform(vec2 uv, float breakup, float turb) {
  vec2 q = uv + vec2(u_evo * 0.15, 0.0);
  float d;
  if (turb > 0.001) {
    // domain-warp to let the mass sag, and add detail at another scale for a smoke-like skin
    q += turb * 1.15 * vec2(fbm4(uv * 0.60 + u_evo * 0.35),
                            fbm4(uv * 0.60 + 9.0 - u_evo * 0.28));
    float n = fbm(q);
    d = mix(n, n * 0.66 + fbm(q * 2.7 + 11.0) * 0.34, turb);
  } else {
    d = fbm4(q);
  }
  // fbm's values cluster toward the middle, so the thickness threshold needs
  // to be narrow or the shading goes dull
  return vec2(mix(1.0, smoothstep(0.34, 0.70, d), breakup),
              smoothstep(0.34, 0.68, d));
}

// Granular (stratocumulus) — roll clouds: large mottled masses. (The other two of
// the form, cirrocumulus and altocumulus, thin out grain by grain: see flocks().)
//
// What defines the look is "grains of a consistent size, placed
// irregularly". Arranging grains on a grid is too regular and reads as
// wallpaper; using fbm mixes large and small grains into cumulus instead.
// **Thresholding a single noise octave** is the sweet spot: one consistent
// feature size, with placement that's irregular the way noise is.
//
// Raising pack makes grains bigger and denser, merging into a mottled
// pattern. roll < 1 stretches them into rolls. Return value: x=coverage, y=lit-ness (-1..1)
vec2 granular(vec2 uv, float pack, float roll, float patchy, vec2 ldir) {
  // slowly reshuffle the arrangement of grains
  vec2 q = uv * vec2(1.0, roll)
         + 0.7 * vec2(vnoise(uv * 0.22 + u_evo * 0.20),
                      vnoise(uv * 0.22 + 17.0 - u_evo * 0.16));
  float n  = vnoise(q) * 0.72 + vnoise(q * 2.1 + 5.0) * 0.28;
  // fraying at the edge. Thresholding a single noise octave alone gives a
  // smooth curved boundary, reading as spilled milk rather than cloud.
  // Add high frequency at small amplitude to break it up.
  float fineN = fbm4(q * 5.0);
  n += (fineN - 0.47) * 0.17;

  // keep the threshold band narrow. Too wide and the edge bleeds endlessly
  // into a formless smudge
  float e0 = 0.62 - pack * 0.24;
  float cell = smoothstep(e0, e0 + 0.11, n);
  // between the grains there is nothing to shade: every caller draws with
  // g.x as its alpha, so the lit-ness there is never seen
  if (cell <= 0.0) return vec2(0.0);
  // grains gather sparsely into "flocks". Filling uniformly gives the whole
  // sky the same face everywhere. Raising patch merges the flocks into one
  // mottled sheet covering the sky (stratocumulus)
  float f = fbm4(uv * 0.16 + 21.0);
  cell *= smoothstep(mix(0.34, 0.02, patchy), mix(0.68, 0.38, patchy), f);
  if (cell <= 0.0) return vec2(0.0);

  // lit-ness: the difference against density resampled shifted toward the sun (per-grain shading)
  vec2 ql = q + ldir * 0.35;
  float nl = vnoise(ql) * 0.72 + vnoise(ql * 2.1 + 5.0) * 0.28;
  float lit = (n - nl) * 4.0;
  // and the thicker the brighter, by the same field that frays the edge. (A
  // difference of that field against itself shifted toward the sun read as an
  // embossed crust; this keeps the mottling, unrelieved)
  lit += (fineN - 0.47) * 1.8;
  return vec2(cell, clamp(lit, -1.0, 1.0));
}

// Flocks (cirrocumulus, altocumulus) — cloudlets gathered in patches.
//
// A patch of these is not a shape with a texture on it. It is many small soft
// elements, packed where the layer is thick, and toward its margin they shrink
// and part until sky shows between them and the last ones fade: nothing cuts
// the outline. So one number does most of it. T, a slow field, is how thick the
// layer is here; the grain noise g is compared with a threshold T lowers, so in
// the thick of a patch most of g clears it and the grains crowd together, and
// thinly only g's peaks do, as small separate grains. The band g is ramped over
// is wide, which keeps each grain a soft rise with no contour (narrow, these
// read as drops of liquid), and how far a grain clears it is how thick that
// grain is, so opacity follows thickness from one grain to the next, and T's
// own fade makes the thin parts nearly sky-coloured.
// The grains are the size the genus has in the sky: a cell of 1/grain on the
// plane is about 0.9 degrees overhead on the cirrocumulus's plane, about 1.5 on
// the altocumulus's. (Cells a whole unit of the plane wide, some 3 degrees and
// 14, cut around the noise's median merged into one solid flake, and the crust of
// a fine emboss was all that was left to read as grain.)
// A thresholded lattice shows its square at this size, as a zigzag weave: so
// the grain is two reads at much the same size on lattices turned 60 degrees
// apart, and one finer, for an irregular outline. Under them one long soft read,
// drawn out some four times along the wind and bent by the patch's own second
// octave, lines the grains up into combed streaks with sky between, as thin
// cloud under a shear is; it is also what is left of the grains far off.
// (The fibres of a cumulus's margin, cuFibre, did nothing here: on a margin this
// thin they were hardly to be seen, and strong enough to see they were scratches.)
// None of that is held below a pixel: each read goes to its mean as a pixel's
// footprint reaches it (the texture has no mips to do it), and the ramp widens
// by as much, so toward the horizon, drawn out along the ray, the grains
// sink into the bands of the coarser reads and then of T alone, with no sparkle.
//   grain  the grain noise's frequency on the plane
//   roll   < 1 stretches grains across the flow
//   flock  the frequency of the patches
//   amt    the layer's amount: it gathers more of the sky into patches (c) and
//          thickens them, a trace of a layer being few and faint
//   depth  how fast the amount turns into opacity
//   ldir   the sun's way on the plane, when shaded
//   fw     a pixel's footprint on the plane (planeFoot)
// x the opacity, y the lit-ness (0 unless shaded), z the thickness a grain has,
// w the patch's own thickness, smooth across the grains
vec4 flocks(vec2 uv, float grain, float roll, float flock, float amt, float depth, vec2 ldir, bool shaded, vec2 fw) {
  // (the same reading from any azimuth, where max(fw.x, fw.y) would be a ring
  // of grains ending nearer the zenith along the diagonals)
  float foot = length(fw) * 0.8;
  float c = smoothstep(0.0, 0.75, amt);
  vec2 fq = uv * flock + 21.0;
  float n0 = vnoise(fq);
  fq = fq * 2.03 + vec2(17.3, 9.1);
  float n1 = vnoise(fq);
  fq = fq * 2.03 + vec2(17.3, 9.1);
  float n2 = 0.5;
  float hf = 1.0 - smoothstep(0.25, 0.80, foot * flock * 4.12);
  if (hf > 0.0) n2 = mix(0.5, vnoise(fq), hf);
  float T = smoothstep(mix(0.40, 0.25, c), mix(0.70, 0.55, c), n0 * 0.5 + n1 * 0.25 + n2 * 0.1875);
  // (out in the open there are no grains to read)
  if (T <= 0.0) return vec4(0.0);
  float k = T * smoothstep(0.0, 0.25, T);

  // slowly reshuffle the arrangement of grains
  vec2 q = (uv * vec2(1.0, roll)
         + 0.7 * vec2(vnoise(uv * 0.22 + u_evo * 0.20),
                      vnoise(uv * 0.22 + 17.0 - u_evo * 0.16))) * grain;
  float px = foot * grain;
  float hc = 1.0 - smoothstep(0.25, 0.80, px * 0.55);
  float h0 = 1.0 - smoothstep(0.25, 0.80, px);
  float h1 = 1.0 - smoothstep(0.12, 0.32, px * 2.3);
  float g = 0.5, g0 = 0.5;
  vec2 q0 = mat2(0.966, 0.259, -0.259, 0.966) * q;
  if (hc > 0.0) g += (vnoise(CU_FLAT(vec2(q.x * 0.13, (q.y + (n1 - 0.5) * 0.5 * grain / flock) * 0.55)) + 3.0) - 0.5) * 0.44 * hc;
  if (h0 > 0.0) {
    g0 = vnoise(q0);
    g += (g0 - 0.5 + vnoise(mat2(0.407, 0.914, -0.914, 0.407) * q * 1.13 + 5.0) - 0.5) * 0.36 * h0;
  }
  if (h1 > 0.0) g += (vnoise(mat2(0.70, -0.71, 0.71, 0.70) * q * 2.3 + 9.0) - 0.5) * 0.24 * h1;
  // (more of a layer packs its grains closer; so does the patch's own third octave,
  // here and there, into clumps with sky between. Never so low that they merge into
  // a sheet with round holes through it: the thick of a patch is grains on a film)
  float th = mix(0.64, 0.38, T) - c * 0.06 + (n2 - 0.5) * 0.20;
  float s = (1.0 - h0) * 0.20;
  float puff = smoothstep(th - s, th + 0.40 + min(px * 1.6, 0.3) + s, g);
  // (a sky with a deck over it sees this layer only through the deck, where a
  // grain's small bright rise is a pockmark on the deck: it shows as a thickness)
  float deck = smoothstep(0.55, 0.85, u_cover);
  puff = mix(puff, 0.6 * smoothstep(0.0, 0.5, T), deck);
  // a thin film between the grains, more of it the more there is of the layer,
  // and none out at the margin, where it would draw the patch's outline after all
  float veil = (0.16 + 0.18 * c) * T;
  float a = k * (veil + (1.0 - veil) * puff) * (1.0 - exp(-amt * depth));
  // per-grain shading: the difference against the coarse grain resampled shifted
  // toward the sun. Soft, as it is one octave, and none on what the pixel can't hold
  float lit = 0.0;
  if (shaded && h0 > 0.0 && deck < 1.0) lit = clamp((g0 - vnoise(q0 + ldir * 0.5)) * 1.6 * h0 * (1.0 - deck), -1.0, 1.0);
  return vec4(a, lit, puff * k, k);
}

// A sheet of altocumulus, the layer run together over the whole sky, where
// flocks() is patches of it with sky between. What makes one is three things at
// three scales. Broad and slow, how thick the layer is: thick it is a dark grey
// mass with hardly a mark on it, and thin it lets the light through and shows
// every cell. In the middle, the cells themselves, of a consistent size, each a
// soft rise with the light coming through the seams. And over them, here and
// there, the waves in the air (undulatus) that line the cells up in rows, which
// the perspective draws together into ribs toward the horizon.
//   uv, fw  the plane, and a pixel's footprint on it (planeFoot)
// x the opacity, y the lit-ness, z the thickness to shade by, w how thick the
// layer is here, smooth across the cells
vec4 acSheet(vec2 uv, vec2 fw, vec2 ldir, float rdy) {
  float foot = length(fw) * 0.8;
  vec2 wp = uv * 0.09 + vec2(u_evo * 0.05, -u_evo * 0.04);
  vec2 p = uv * 0.20 + 1.9 * vec2(vnoise(wp + 3.7), vnoise(wp + 11.3));
  // (and low in the sky it is seen edgewise, its thick and thin drawn into
  // streaks: it is left thin there, as the bright band under the mass)
  float D = smoothstep(0.30, 0.74, fbm4(p + 41.0)) * smoothstep(0.06, 0.28, rdy);

  const float CELLS = 7.5;
  vec2 q = (uv + 0.05 * vec2(vnoise(uv * 1.3 + 5.0), vnoise(uv * 1.3 + 15.0))) * CELLS;
  float px = foot * CELLS;
  float h0 = 1.0 - smoothstep(0.25, 0.80, px);
  float h1 = 1.0 - smoothstep(0.12, 0.32, px * 2.1);
  float h2 = 1.0 - smoothstep(0.12, 0.32, px * 4.4);
  float g = 0.5, g0 = 0.5;
  vec2 q0 = mat2(0.966, 0.259, -0.259, 0.966) * q;
  // (past what a pixel can hold the cells give way to the bands they draw
  // together into, which is how the layer reads toward the horizon)
  float hc = 1.0 - smoothstep(0.25, 0.80, px * 0.14);
  if (hc > 0.0 && h0 < 1.0) g += (vnoise(vec2(q.x * 0.10, q.y * 0.42) + 3.0) - 0.5) * 0.32 * hc * (1.0 - h0);
  if (h0 > 0.0) {
    g0 = vnoise(q0);
    g += (g0 + vnoise(mat2(0.407, 0.914, -0.914, 0.407) * q * 1.17 + 5.0) - 1.0) * 0.46 * h0;
  }
  if (h1 > 0.0) g += (vnoise(mat2(0.70, -0.71, 0.71, 0.70) * q * 2.1 + 9.0) - 0.5) * 0.20 * h1;
  // (the frayed, cottony edge of each)
  if (h2 > 0.0) g += (vnoise(mat2(0.31, 0.95, -0.95, 0.31) * q * 4.4 + 13.0) - 0.5) * 0.08 * h2;

  // the waves: rows across the wind, bent by a slow field and broken up, only
  // in places, and only as long as a pixel can hold one
  const float WAVES = 2.7;
  float hw = 1.0 - smoothstep(0.06, 0.20, foot * WAVES * 2.0);
  if (hw > 0.0) {
    float bend = vnoise(uv * 0.75 + 23.0) * 1.1 + vnoise(uv * 2.3 + 37.0) * 0.28;
    float rows = sin((uv.x * 0.42 + uv.y * 0.91 + bend) * WAVES * 6.2832);
    float where = smoothstep(0.46, 0.72, vnoise(uv * 0.30 + 57.0));
    g += rows * 0.10 * where * hw;
  }

  // seams open only where the layer is thin; thick, they close and only a
  // faint mottling is left of the cells
  float cell = smoothstep(0.18, 0.84, g);
  float a = mix(0.84 + 0.16 * cell, 0.99, smoothstep(0.1, 0.7, D));
  float thick = mix(0.05 + 0.46 * (1.0 - cell), 0.90 + 0.07 * (1.0 - cell), smoothstep(0.0, 0.8, D));
  float lit = 0.0;
  if (h0 > 0.0) lit = clamp((g0 - vnoise(q0 + ldir * 0.5)) * 1.2 * h0 * (1.0 - D), -1.0, 1.0);
  return vec4(a, lit, thick, D);
}

// Filament (cirrus) — a stroke swept by a brush.
// Stretch strongly along the wind direction (uv's x-axis), and bend it with
// low frequency across the perpendicular direction for a flowing look
float filament(vec2 uv) {
  float bend = fbm4(uv * vec2(0.30, 0.85)) - 0.5;
  vec2 q = uv + vec2(0.0, bend * 1.5);
  float f = smoothstep(0.46, 0.76, fbm(q * vec2(0.30, 3.2)));
  float sparse = smoothstep(0.32, 0.62, fbm4(uv * 0.20 + 13.0));   // sparseness of the strands
  // Mare's tails: a cirrus is not strands all of one weight but tufts — a
  // dense head where the ice forms, with a fibrous tail streaming away from
  // it downwind as the crystals fall into slower air. The heads are knots
  // of a coarser noise; the tails are the strands, kept only where the
  // same noise, read a little upwind, says a head is there to stream from
  float head = smoothstep(0.56, 0.74, fbm4(uv * 0.42 + 7.0));
  float tail = smoothstep(0.42, 0.64, fbm4((uv + vec2(1.1, 0.0)) * 0.42 + 7.0));
  float strands = f * sparse * (0.30 + 0.70 * max(head, tail * 0.8));
  // the heads themselves: denser knots, with a little of the strand texture through them
  return min(strands + head * sparse * (0.45 + 0.35 * f), 1.0);
}
