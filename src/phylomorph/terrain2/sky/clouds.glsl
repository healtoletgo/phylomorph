// ── Clouds ──────────────────────────────────────────────
// cloud field density and lit-ness (x=density 0..1, y=lit-ness -1..1, z=raw density value)
// the difference against a resample shifted slightly toward the sun becomes lit/shadowed
//
// clear is the raw density at or below which the caller draws nothing at all —
// the lower edge of whichever smoothstep its alpha is cut with. Below it the
// lit-ness is never looked at, so the resample is skipped; and where even the
// most the detail octaves could add would not lift the density past it, the
// detail is skipped too. Both are exact: fbm is a sum of texels in 0..1 under
// weights that total FBM_MAX, so that is a hard ceiling, not an estimate.
const float FBM_MAX = 0.96875;
vec3 cloudField(vec2 cuv, float churn, vec2 ldir, float edge, float ramp, float clear) {
  // shape evolution: the warp field itself drifts slowly, so the silhouette
  // crumbles and reassembles over time
  // (u_evo is integrated on the CPU side, so the offset doesn't jump even when the wind picks up)
  vec2 q = cuv + (0.30 + churn * 0.34) * vec2(
    fbm(cuv * 1.6 + u_evo),
    fbm(cuv * 1.6 - u_evo * 0.8)
  );
  // detail drifts at a different speed from the base, so edges erode and reform gradually.
  // rides u_evo rather than u_time: the CPU integrates it, so the phase
  // survives u_time's wrap, and the rate follows the wind like the rest of
  // the cloud motion (the factors reproduce the old u_time × 0.026 / 0.017
  // at light wind)
  vec2 drift = vec2(u_evo * 0.33, -u_evo * 0.21);
  float base = fbm(q);
  float dmax = (base * 0.72 + FBM_MAX * 0.28 - 0.5) * 2.2 + 0.5;
  if (dmax <= clear) return vec3(0.0, 0.0, dmax);
  float detail = fbm(q * 3.3 + 17.0 + drift);
  float dcomb = (base * 0.72 + detail * 0.28 - 0.5) * 2.2 + 0.5;
  float den = smoothstep(edge - 0.01, edge + ramp, dcomb);
  float lit = 0.0;
  if (dcomb > clear) {
    vec2 ql = q + ldir * 0.16;
    float dl = fbm(ql) * 0.72 + fbm(ql * 3.3 + 17.0 + drift) * 0.28;
    // ×4 saturates immediately into flat blocks of light and dark, so keep it gentle
    lit = clamp((dcomb - dl) * 2.5, -1.0, 1.0);
  }
  return vec3(den, lit, dcomb);
}

// Value noise with the blend done here rather than by the texture unit.
//
// vnoise lets the sampler's bilinear filter interpolate the lattice, and the
// filter's weights are not continuous: GPUs carry the position between two
// texels in a handful of bits (eight is common), so across one lattice cell
// the noise climbs in ~256 flat steps. Invisible in a cloud's texture — but
// the cumulonimbus raises its thrust, a function of azimuth alone, through a
// steep power, and each step became a jump in where the silhouette's edge
// sits: every column of the flank shifted on its own, and the edge broke up
// into vertical hairline streaks. Reading the four corners at their texel
// centers (vnoise of an integer point is exactly one texel) and mixing them
// in full float precision gives the same field without the staircase. The
// four corners come in one fetch, from a copy of the lattice with each
// texel's square of four in its channels (u_noiseQ, see noiseQuads) — the
// same 8-bit values the four reads of vnoise found.
//
// The staircase is in time as well. The storm's clock slides its reads
// along the lattice by a few thousandths of a cell a frame, so a filtered
// read sits still for several frames and then jumps a step — and the reads
// that ride the clock are the ones nothing else moves across a stretch of
// sky: a turret reads its thrust once, at its center, and the whole head
// jumped together, the crown rattling up in steps as it grew; the anvil's
// plate, fed by the same read, spread and shrank in steps a turret at a
// time; and the thrust per azimuth, its fine octaves crossing their steps
// fastest, flickered column by column down the flanks. So everything that
// rides the clock reads all four octaves here: across a frame the fine
// octaves' staircase hides under a pixel, but moving it is a jolt
float vnoiseHQ(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec4 q = NOISEQ_FETCH((i + 0.5) * NOISE_INV);
  return mix(mix(q.x, q.y, f.x), mix(q.z, q.w, f.x), f.y);
}
// The cumulus's own reading of the field: cloudField's, less one thing and
// with two more. x the raw density (dcomb), y the lit-ness, z the detail
// octaves as they stand, for the shading of the crown's florets.
// The detail is damped toward its mean inside a lump: added at full
// strength everywhere it frays the margins as it should, but where a lump
// is deep it also dug small pits through the middle of a sunlit crown,
// blue holes in the brightest part of the cloud. And no density is cut to
// an alpha here — the caller cuts the slab's two readings as one.
// Where even the most the detail could add leaves the density at or under
// clear, that most is returned instead (a bound: read it only as "at or
// under clear"), and the detail and lit-ness are not read
// The cumulus's lumps: one octave of the noise, coarse, cut soft — the
// one feature size a single octave has, placed as irregularly as noise is
// (see granular()). One texel read: a set of round blobs on a grid did the
// same at nine hashes a reading, the whole cost of the cumulus again
float cuLump(vec2 q) {
  return 0.28 + smoothstep(0.35, 0.80, vnoise(q * 0.9 + 31.7)) * 0.85;
}
// how much of the density the lumps carry, against the field's own
const float CU_ENV = 0.45;
// The cumulus's reading of the field. A noise field cut at one threshold
// meanders: it is sheets, streaks and fingers of cloud with blue lanes
// through them, and toward the horizon the perspective drew every one out
// into a streak pointing at the vanishing point. Real cumulus are separate
// lumps, each one rising bubble, with blue between them. So the density is
// part the field and part a set of lumps (cuLump), read on the field's own
// warped plane so their outlines are the field's and never smooth: where
// a lump stands the field is lifted into one compact cloud, between them
// it falls away to blue.
// x the raw density (cloudField's dcomb), y the lit-ness (only when lit is
// asked for: the base's reading needs none), z the detail octaves, for the
// florets the crown is shaded with. The detail is damped toward its mean
// inside a lump: at full strength everywhere it frays the margins as it
// should, but in a deep lump it also dug small pits through a sunlit
// crown, blue holes in the brightest part of the cloud.
// Where even the most the detail could add leaves the density at or under
// clear, that most is returned (a bound: read it only as "at or under
// clear"), and nothing more is read
// q is where on the warped plane this reading was taken, and w of the
// result the field's own part of the density (its estimate, the detail at
// its mean, where the early-out skipped the detail), for the readings the
// slab takes between its two planes.
// form is the broad shape of a backlit crown (see the cumulus), only when lit is
// asked for: the detail's coarse octaves, a few soft folds to a lump, and a little
// of the lump's own rise away from the sun. About zero on average.
vec4 cuField(vec2 cuv, float churn, vec2 ldir, float edge, float clear, bool lit, out vec2 q, out float form) {
  form = 0.0;
  q = cuv + (0.30 + churn * 0.34) * vec2(
    fbm4(cuv * 1.6 + u_evo),
    fbm4(cuv * 1.6 - u_evo * 0.8)
  );
  float lump = cuLump(q);
  float base = fbm(q);
  float fmid = (base * 0.64 + 0.47 * 0.36 - 0.5) * 2.2 + 0.5;
  float dmax = mix((base * 0.64 + FBM_MAX * 0.36 - 0.5) * 2.2 + 0.5, lump, CU_ENV);
  if (dmax <= clear) return vec4(dmax, 0.0, 0.47, fmid);
  float inner = smoothstep(edge + 0.08, edge + 0.30, mix(fmid, lump, CU_ENV)) * 0.8;
  vec2 drift = vec2(u_evo * 0.33, -u_evo * 0.21);
  float fold;
  float det = fbmCoarse(q * 3.3 + 17.0 + drift, fold);
  float field = (base * 0.64 + mix(det, 0.47, inner) * 0.36 - 0.5) * 2.2 + 0.5;
  float dcomb = mix(field, lump, CU_ENV);
  if (!lit || dcomb <= clear) return vec4(dcomb, 0.0, det, field);
  // the lit-ness: the field read again shifted toward the sun, and the
  // lumps' own slope that way (as the field's difference would have it)
  vec2 ql = q + ldir * 0.16;
  float dl = fbm(ql) * 0.64 + mix(fbm(ql * 3.3 + 17.0 + drift), 0.47, inner) * 0.36;
  float dfield = (base * 0.64 + mix(det, 0.47, inner) * 0.36) - dl;
  float lumpL = cuLump(ql);
  form = (fold - 0.5) * 2.3 + (lump - lumpL) * 0.8;
  return vec4(dcomb, clamp(mix(dfield * 2.2, lump - lumpL, CU_ENV) * 1.2, -1.0, 1.0), det, field);
}
// ── The fibres a thin margin comes apart into ──
// Cloud thinning into dry air under a shear is drawn out into fibres along
// the wind, and in the thinnest of it a ripple of cloudlets runs across them.
// This is their texture, for a cumulus's margin, in
// two steps, so that the stretches of a margin that do not fray cost one read.
// cuFrayBend at p, on the layer's plane (x along the wind): a slow noise, the
// bend the fibres take. cuFray from it: which stretches fray, 0 none (the
// outline as soft as its ramp left it) to 1. cuFibre then the rest, given that
// bend and a pixel's footprint on the plane (planeFoot): x the fibres (0 to 1,
// the mean 0.5), y how much of them the pixel can hold, z the ripple, if
// asked for and held (the mean 0.5).
// Read at full precision (vnoiseHQ) and not on the field's warped plane: on
// the warp, whose reads move in 8-bit steps, fibres this fine stair-stepped
// along their length and jittered as the warp moved. So they take a bend of
// their own: slow, turning them some tens of degrees over a lump and drawing
// them together and apart across the wind, with two waves along them whose
// phase it moves (no reads, so a strand curves within its own length).
// Straight, they were a comb, or a curtain. Three octaves, each at its own
// small angle and each the longer against its width the finer it is, so
// strands run long and cross a little. An octave is held only where the pixel
// can hold it, across its fibres and along them, from two pixels a fibre to
// five, and goes to its mean under that, so none is finer than a pixel to
// sparkle as it drifts; and what is left is scaled back up, so a wide view
// keeps its coarser fibres at full contrast rather than its margins going to a
// flat glow.
// The noise's long cells would end in lines straight across the fibres, a
// woven look, so its rows are slid along each other (CU_FLAT): they end staggered
#define CU_FLAT(v) (vec2((v).x + 0.38 * (v).y, (v).y))
float cuFrayBend(vec2 p) {
  return vnoiseHQ(vec2(p.x * 1.05, p.y * 1.25 - u_evo * 0.014) + vec2(23.1, 88.3)) - 0.5;
}
float cuFray(float bend) {
  return smoothstep(-0.08, 0.22, bend);
}
vec3 cuFibre(vec2 p, vec2 fw, float b2, bool ripple) {
  vec2 u = vec2(p.x, p.y + b2 * 1.45 + 0.05 * sin(p.x * 3.3 + p.y * 1.7 + b2 * 11.0) + 0.012 * sin(p.x * 9.1 - p.y * 4.3 + b2 * 23.0));
  const vec2 f0 = vec2(1.2, 17.0), f1 = vec2(2.0, 47.0), f2 = vec2(3.2, 125.0);
  float h0 = smoothstep(2.0, 5.0, min(1.0 / (f0.x * fw.x), 1.0 / (f0.y * fw.y)));
  float h1 = smoothstep(2.0, 5.0, min(1.0 / (f1.x * fw.x), 1.0 / (f1.y * fw.y)));
  float h2 = smoothstep(2.0, 5.0, min(1.0 / (f2.x * fw.x), 1.0 / (f2.y * fw.y)));
  vec3 w = vec3(0.26, 0.38, 0.46) * vec3(h0, h1, h2);
  float v = 0.0;
  if (h0 > 0.0) v += w.x * (vnoiseHQ(CU_FLAT(mat2(0.990, 0.139, -0.139, 0.990) * u * f0) + vec2(17.3, 9.1)) - 0.5);
  if (h1 > 0.0) v += w.y * (vnoiseHQ(CU_FLAT(mat2(0.994, -0.105, 0.105, 0.994) * u * f1) + vec2(34.6, 18.2)) - 0.5);
  if (h2 > 0.0) v += w.z * (vnoiseHQ(CU_FLAT(mat2(0.984, 0.176, -0.176, 0.984) * u * f2) + vec2(51.9, 27.3)) - 0.5);
  v *= 0.62 / sqrt(max(dot(w, w), 0.015));
  // the ripple: crests across the flow, long and bent along their own length,
  // turned off the fibres' square (a lattice on their axes drew square-ended
  // dashes along each fibre, and crests ruled straight a woven cloth)
  float r = 0.0;
  if (ripple) {
    const vec2 r0 = vec2(58.0, 5.0);
    float k0 = smoothstep(2.0, 5.0, min(1.0 / (r0.x * fw.x), 1.0 / (r0.y * fw.y)));
    if (k0 > 0.0) r = k0 * (vnoiseHQ(CU_FLAT(mat2(0.91, 0.42, -0.42, 0.91) * vec2(p.x + b2 * 0.7, u.y) * r0) + vec2(53.1, 29.7)) - 0.5);
  }
  return vec3(0.5 + v, smoothstep(0.0, 0.5, h0 + h1), 0.5 + r * 1.3);
}
// How far a ray looks into the sun, as a cloud's lighting sees it: 1 for a
// cloud standing in front of the disc, fading out by thirty-five degrees off
// it — past that the face turned to the eye is the sun's side or its flank.
// squash shrinks the vertical part of the separation before it is measured.
// A tall cloud with a low sun behind it is backlit all the way up, not just
// where it covers the disc: its head, thirty degrees above a sun on the
// horizon, still shows the eye its shadowed face. Only a sun that is up and
// not taken by an overcast can light anything from behind.
// sunApart is the angle that is reckoned in, backGate whether a sun can
// backlight at all; the tower reads both to carry its backlight further
// round the sky than a small cloud's (see the cumulonimbus)
float sunApart(vec3 rd, vec3 sunDir, float squash) {
  vec3 a = normalize(vec3(rd.x, rd.y * squash, rd.z));
  vec3 b = normalize(vec3(sunDir.x, sunDir.y * squash, sunDir.z));
  return acos(clamp(dot(a, b), -1.0, 1.0));
}
float backGate(vec3 sunDir) {
  return smoothstep(-0.05, 0.03, sunDir.y) * (1.0 - smoothstep(0.55, 0.95, u_cover));
}
float backlit(vec3 rd, vec3 sunDir, float squash) {
  return (1.0 - smoothstep(0.26, 0.60, sunApart(rd, sunDir, squash))) * backGate(sunDir);
}

// Everything from here to the anvil's plate is the cumulonimbus's alone, and
// compiled only into the variants that draw one (FEAT_CB) — save the storm's
// scale and clock, which the rain shafts read as well
#ifdef FEAT_CB
// A cluster of round lobes read as a pack of bubbles as well as a sum (the
// mammatus's pouches; the tower's lobes are lobes of their own, lobeCell).
// blobs() adds its spheres up, which is what a silhouette wants: the edge of a
// sum is a chain of arcs. But a sum has no front or back, and shading it gives
// smoke, not cauliflower. Read the same spheres as a pack instead — at each
// point the dome standing tallest is the one on top — and every lobe gets a
// normal of its own, meeting its neighbors in a crease.
//   x   the same sum blobs() returns, so the silhouette is unchanged
//   yz  the sideways part of the top dome's unit normal
//   w   the top dome's height
vec4 blobPack(vec2 p, float radius) {
  vec2 ip = floor(p), fp = fract(p);
  float sum = 0.0;
  vec3 top = vec3(0.0);
  float wsum = 1e-6;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 o = vec2(hash12(ip + g), hash12(ip + g + 31.7));
      float r = radius * (0.60 + 0.70 * hash12(ip + g + 7.3));
      vec2 d = g + o - fp;
      float q = max(1.0 - dot(d, d) / (r * r), 0.0);
      sum += q * q;
      // not a hard max: weighting each dome by the square of its height
      // lets the tallest win while rounding the crease where two meet. A
      // hard max (or a steep power) cuts the pack into a polygonal net, and
      // the fine octave reads as hammered metal or reptile skin
      float h = r * sqrt(q);
      float wt = h * h;
      top += vec3(-d / r, h) * wt;
      wsum += wt;
    }
  }
  return vec4(sum, top / wsum);
}

// The tower's lobes are not spheres. Read off a sum of perfect circles, every
// lobe was shaded as one: its outline a clean arc, and its rim drawn as a
// line — a sphere's term q² climbs straight out of nothing at its rim, so the
// face's tilt changed its rate there in a step, and the pack's normal
// (blobDome's) swung from flat to its full outward lean over the last few
// hundredths of the radius, a pixel or two. Up close, and wherever a big lobe
// overhung the one behind, the eye saw balls pressed into one another: a
// clean circular seam, stair-stepped on the pixels, a dark crescent along it
// where the rim leaned away from the sun, a smooth dome inside. A real lobe is
// a cauliflower's floret: its rim swells into smaller bulges and tucks in
// between them, no two alike, and its light dies away over its margin with no
// edge anywhere.
//
// So each lobe's outline is pushed in and out round its middle — two, three
// and five swellings at once (the second, third and fifth harmonics of the
// bearing, each turned by a phase of its own, together at most a quarter of
// the radius), so no two lobes are alike and none is round. The swellings
// are the rim's: faded in from nothing at the middle, where a bearing has no
// meaning — swelling there too, a lobe's crown came to a point the light
// picked out as a pinwheel. The face's slope, which is all the shading reads,
// is taken off q³ rather than q², and leaves the rim with neither a value nor
// a turn of the face to show: it dies away into the margin, and the lobe is
// modelled by the light alone.
//
// The lobes stand where the spheres stood: the tower's outline was shaped
// round them over many rounds, and laid out afresh the same envelope came
// up with new peaks. Their swellings must keep inside the 3×3 cells read —
// a lobe reaching past a whole cell from its middle is cut off along the
// cell two away — so no lobe is drawn wider than 0.795 (its widest bulge
// then reaches 0.99). The few largest are drawn that much smaller: left
// round instead, they were the very discs this is rid of, and big ones
// most of all. The sum is brought back to the mean and spread the spheres'
// had (lobeNorm, measured over the plane at the sizes the tower reads),
// so every threshold that reads it keeps its meaning.
//   x   q, how far inside the lobe (0 outside)
//   yz  q's gradient in p, uphill toward the middle
//   w   the lobe's radius along this bearing
vec4 lobeCell(vec2 c, vec2 g, vec2 fp, float radius, out vec2 d) {
  vec3 h = vec3(hash12(c), hash12(c + 31.7), hash12(c + 7.3));
  d = g + h.xy - fp;
  float r = min(radius * (0.60 + 0.70 * h.z), 0.795);
  float r2 = r * r;
  float dd = dot(d, d);
  // (the swellings reach out to 1.283 of the radius at most — the three
  // harmonics' weights against phases of at most a half each way — so the
  // lobe is let go only past that. Let go at 1.245, as it was, the widest
  // swellings were cut off along a circle: a step in the sum, which the
  // shading drew as a hard, stair-stepped arc across the face)
  if (dd >= r2 * 1.65) return vec4(0.0);
  // (the swellings' phases, stirred out of the three hashes the lobe has)
  vec3 a = fract(h * vec3(41.31, 27.17, 33.71) + h.zxy * 13.7) - 0.5;
  float ir = inversesqrt(dd + 1e-12);
  float rho = dd * ir;
  vec2 u = d * ir;
  // (cos kθ, sin kθ) for k = 2, 3, 5, by complex products of the bearing
  vec2 e2 = vec2(u.x * u.x - u.y * u.y, 2.0 * u.x * u.y);
  vec2 e3 = vec2(e2.x * u.x - e2.y * u.y, e2.x * u.y + e2.y * u.x);
  vec2 e5 = vec2(e3.x * e2.x - e3.y * e2.y, e3.x * e2.y + e3.y * e2.x);
  float b = 0.12 * dot(e2, a.xy) + 0.18 * dot(e3, a.yz) + 0.10 * dot(e5, a.zx);
  // and how it turns along the bearing, for the slope
  float db = 0.24 * dot(vec2(-e2.y, e2.x), a.xy) + 0.54 * dot(vec2(-e3.y, e3.x), a.yz)
           + 0.50 * dot(vec2(-e5.y, e5.x), a.zx);
  float k2 = 0.16 * r2;
  float iK = 1.0 / (dd + k2);
  float sF = dd * iK;
  float R = r * (1.0 + b * sF);
  float iR = 1.0 / R;
  float iR2 = iR * iR;
  float q = 1.0 - dd * iR2;
  if (q <= 0.0) return vec4(0.0);
  // q's gradient: the radius's turn along the bearing and its growth out
  // from the middle each lean the slope off the straight line to it
  float dRa = r * db * sF;
  float dRr = r * b * 2.0 * rho * k2 * iK * iK;
  vec2 gq = 2.0 * iR2 * (u * (rho - dd * dRr * iR) - vec2(-u.y, u.x) * (rho * dRa * iR));
  return vec4(q, gq, R);
}
// The sum's gain and offset (x, y) at a scale of this radius, and its
// slope's gain (z), which brings the slopes back to the spheres' spread so
// the faces lean as far as they did
vec3 lobeNorm(float radius) {
  float x = radius - 0.72;
  float k = 0.7086 + 0.4381 * radius;
  return vec3(k, 0.0206 + x * (0.40 + 1.78 * x), k * 3.20 / radius);
}
// The sum of a scale's lobes, as blobs() is of its spheres (what the outline
// is cut from, and what the shadows and the cut against floating pieces read)
float lobesS(vec2 p, float radius) {
  vec2 ip = floor(p), fp = fract(p);
  float sum = 0.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 d;
      float q = lobeCell(ip + g, g, fp, radius, d).x;
      sum += q * q;
    }
  }
  vec3 nm = lobeNorm(radius);
  return sum * nm.x + nm.y;
}
// ── The lobes as a pack ──
// Read as a sum, the lobes are a smooth surface: it swells over each lobe
// and dips into a soft valley where two meet, and its slope turns the face
// toward or away from the sun. Shaded that way the tower was putty — a few
// big, smooth lumps under airbrushed gradients, the lobes' boundaries
// showing only as the soft valleys between them, nothing at all smaller
// than the finest octave a pixel or two across, and that octave far from a
// pixel across once the tower stood large on the screen. A cumulus head is
// not that. It is a cauliflower: florets on florets, each crowding the
// next, and where one meets the one beside it there is no valley but a
// fold, its light changing all at once — the bright top of a floret laid
// against the shaded underside of the one above it, a crisp line drawn by
// the light alone, at every scale down to what the eye can separate.
//
// So the same lobes are read as a pack as well: at each point the lobe in
// front wins, and lends the face its own normal (a sphere's, -d/R, flattened
// a little — a floret is a bulge, not a ball), so where one lobe gives way
// to the next the face turns over at once. Which lobe is in front is a
// score: how far inside it the point is (R·q, which climbs out of its rim
// at a finite slope, so the change-over between two lobes has a width that
// can be set), raised on a lobe's upper half and lowered on its lower one
// (PACK_TILT). A cauliflower's flank leans back as it climbs, so the lower
// floret stands in front of the one above it and its rounded top cuts
// across that one's shaded underside: the folds come out as arcs bowed
// upward, scallop over scallop, not as the straight creases between equal
// circles that read as a tortoise shell. And the change-over is a softmax
// whose width kc is a pixel or so on the screen, passed in by the caller in
// p's own units: the fold is as crisp as the screen can draw it, and
// antialiased — never a step that falls between two pixels.
//
// Where no lobe stands — a gap between them, or past a lobe's rim — the
// floor of the pack wins: the cloud deeper in, seen through the gap, facing
// the eye. How deep the point lies in the pack (z: 1 in a gap, falling from
// a lobe's rim to nothing at its middle as (1 − q)²) is how much of it is a
// recess, which sees less of the sky and less of the sun. Only gently
// inside a lobe: darkened hard round every rim, the lobes came out as balls
// each ringed in grey.
//   x   (lobePack's return) the sum lobesS reads, for the silhouette
//   pack.xy  the sideways part of the front lobe's normal, in p's axes
//   pack.z   how deep in the pack: 1 in a gap, 0 at a lobe's middle
//   pack.w   how high the front lobe stands there, as a sphere's height
//            (0 in a gap), where its shadow ray starts (lobeShadow)
// up is the screen's up in p's axes (the tower's dirc), for the tilt
const float PACK_TILT = 0.55;
const float PACK_FLAT = 0.82;
// one lobe into the softmax, kept relative to the best score so far. Its
// weight is also eased in from nothing over its first three folds' worth
// of score: at its rim a lobe's score meets the floor's, and taken at full
// weight there it went from half the say to none at all as the rim passed —
// its lean dropped by half in a pixel, a step in the light the folds'
// width did not smooth, and as the lobes drift it crawled, a pixel at a time
void packAdd(inout vec4 acc, inout float ws, inout float mx, float sc, vec4 v, float kc) {
  float s = min(sc / (3.0 * kc), 1.0);
  if (sc > mx) {
    float e = exp((mx - sc) / kc);
    acc = acc * e + v * s;
    ws = ws * e + s;
    mx = sc;
  } else {
    float e = exp((sc - mx) / kc) * s;
    acc += v * e;
    ws += e;
  }
}
float lobePack(vec2 p, float radius, float kc, vec2 up, out vec4 pack) {
  vec2 ip = floor(p), fp = fract(p);
  float sum = 0.0, mx = 0.0, ws = 1.0;
  vec4 acc = vec4(0.0, 0.0, 1.0, 0.0);
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 d;
      vec4 l = lobeCell(ip + g, g, fp, radius, d);
      sum += l.x * l.x;
      if (l.x > 0.0) {
        float iR = 1.0 / l.w;
        packAdd(acc, ws, mx, l.w * l.x * (1.0 + PACK_TILT * clamp(-dot(d, up) * iR, -1.0, 1.0)),
                vec4(-d * (iR * PACK_FLAT), (1.0 - l.x) * (1.0 - l.x), l.w * sqrt(l.x)), kc);
      }
    }
  }
  pack = acc / ws;
  vec3 nm = lobeNorm(radius);
  return sum * nm.x + nm.y;
}
// The florets below the finest lobes: the same pack, of round buds, one to
// a cell anywhere in it and up to a cell across (so the 3×3 cells round the
// point are all that can reach it). Kept as loose as that: held near their
// cells' middles, and four cells read instead of nine, the buds stood on a
// lattice, and the face came out quilted — a waffle of rows and columns.
// Shading only — the silhouette has its grain — and only as many octaves of
// them as the screen can hold (see the caller): a tower drawn large gets
// more of them, not bigger ones.
vec3 budPack(vec2 p, float kc, vec2 up) {
  vec2 ip = floor(p), fp = fract(p);
  float mx = 0.0, ws = 1.0;
  vec4 acc = vec4(0.0, 0.0, 1.0, 0.0);
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec3 h = hash32(ip + g);
      vec2 d = g + h.xy - fp;
      float R = 0.70 + 0.30 * h.z;
      float iR = 1.0 / R;
      float q = 1.0 - dot(d, d) * iR * iR;
      if (q > 0.0) {
        packAdd(acc, ws, mx, R * q * (1.0 + PACK_TILT * clamp(-dot(d, up) * iR, -1.0, 1.0)),
                vec4(-d * (iR * PACK_FLAT), (1.0 - q) * (1.0 - q), 0.0), kc);
      }
    }
  }
  return acc.xyz / ws;
}

#ifdef FEAT_CBVOL
// (The volumetric tower's florets: the same pack, its buds' places and sizes
// read out of the lattice's squares of four rather than hashed — three of
// one texel's four corners, the texel taken two cells apart so no two
// buds share one. A third of the arithmetic of hash32, nine times a pixel
// for each octave; the 8-bit places are fixed for a bud, so nothing steps)
vec3 budPackQ(vec2 p, float kc, vec2 up) {
  vec2 ip = floor(p), fp = fract(p);
  float mx = 0.0, ws = 1.0;
  vec4 acc = vec4(0.0, 0.0, 1.0, 0.0);
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec3 h = NOISEQ_FETCH(((ip + g) * 2.0 + 0.5) * NOISE_INV).xyz;
      vec2 d = g + h.xy - fp;
      float R = 0.70 + 0.30 * h.z;
      float iR = 1.0 / R;
      float q = 1.0 - dot(d, d) * iR * iR;
      if (q > 0.0) {
        packAdd(acc, ws, mx, R * q * (1.0 + PACK_TILT * clamp(-dot(d, up) * iR, -1.0, 1.0)),
                vec4(-d * (iR * PACK_FLAT), (1.0 - q) * (1.0 - q), 0.0), kc);
      }
    }
  }
  return acc.xyz / ws;
}
#endif

// The middle lobes' folds wander at the florets' scale. A fold between two
// lobes is where one's rim passes in front of the other, and drawn off the
// lobes alone it was the arc of a circle a hundred pixels long when the
// tower stood near — a smooth, ruled seam across the face. A real lobe's rim
// is its florets' outlines, so the point the middle lobes are read at is
// pushed about by two octaves of noise at about the florets' sizes, a
// twentieth of a lobe at most: the fold, and the outline the same lobes cut,
// come out bumpy. Read in the lobes' own drifting frame (wq), so the bumps
// travel with them rather than the lobes sliding through a fixed ripple
vec2 lobeWobble(vec2 wq) {
  return (vec2(vnoise(wq * 7.0 + 3.1), vnoise(wq * 7.0 + 41.7)) - 0.5) * 0.06
       + (vec2(vnoise(wq * 15.0 + 9.3), vnoise(wq * 15.0 + 27.1)) - 0.5) * 0.03;
}

// The shadows the lobes cast on one another. The pack's normals say which
// way each lobe faces, but a cauliflower in the sun is modelled as much by
// what each floret throws on the one under it: a high sun leaves a pool of
// shade under every bulge, a raking one a crescent in its lee. So a ray is
// sent from the point toward the sun — from the height the front lobe stands
// to there (h0, from lobePack; nothing in a gap) — and tried against the
// lobes round it as the spheres they nearly are (their middles and radii as
// lobeCell lays them, without the swellings, which a shadow does not need).
// A lobe the ray starts inside or on is the one it stands on, whose own
// turn the normal has already taken; one it passes through, ahead of it,
// hides the sun. How deep the ray goes into a lobe softens the shadow's
// edge, over about a twelfth of the lobe's radius — a crisp edge, but never
// one a pixel can fall between on the lobes this is read for.
//   L  the sun in p's axes: across the face (xy) and out of it (z)
float lobeShadow(vec2 p, float radius, float h0, vec3 L) {
  vec2 ip = floor(p), fp = fract(p);
  float sh = 0.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 c = ip + g;
      vec3 h = vec3(hash12(c), hash12(c + 31.7), hash12(c + 7.3));
      float r = min(radius * (0.60 + 0.70 * h.z), 0.795);
      vec3 oc = vec3(fp - g - h.xy, h0);
      float b = dot(oc, L);
      float cc = dot(oc, oc) - r * r;
      float ir2 = 1.0 / (r * r);
      if (b < 0.0 && cc > 0.05 * r * r) {
        sh = max(sh, smoothstep(0.0, 0.45, (b * b - cc) * ir2) * smoothstep(0.05, 0.40, cc * ir2));
      }
    }
  }
  return sh;
}

#endif
