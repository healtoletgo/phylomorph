// the celestial frame: the sky's turn. u_toEq takes a horizon direction (x east, y up, z north) to the J2000 equatorial one (x toward RA 0, y RA 90, z the
// celestial pole): the transpose of the stars' horizon matrix (when.ts: precession, sidereal time and latitude in one). Every procedural layer (the Milky Way,
// the grain) is read in that frame, so it turns with the catalogue's stars. Each program that includes this sets it.
uniform mat3 u_toEq;
const float STAR_LUM = 2.5; // how much the display's headroom the stars' light is lifted by
vec2 starGrid(vec3 d) {
  vec3 a = abs(d);
  if (a.x >= a.y && a.x >= a.z) return d.zy / a.x + vec2(d.x > 0.0 ? 11.0 : 23.0, 0.0);
  if (a.y >= a.z)               return d.xz / a.y + vec2(d.y > 0.0 ? 37.0 : 53.0, 0.0);
  return d.xy / a.z + vec2(d.z > 0.0 ? 71.0 : 97.0, 0.0);
}

// A star's disc, never narrower than a pixel of the sky's target (drawn at a scale, then
// stretched to the screen): a disc under a pixel falls between pixel centres and blinks
// as the view turns (0.7 was not enough at the widest zoom). Wider by r'/r, so dimmer by (r/r')^2:
// the same total light. The pixel's size in cells needs no derivatives (WebGL1):
// the view's pixel angle, times the grid's cells per radian (n, stretched by 1/major^2
// towards a cube face's edge).
float starDisc(float d, float r, float n, vec3 rd, float pxAngle) {
  vec3 a = abs(rd);
  float m = max(a.x, max(a.y, a.z));
  float w = max(r, 1.0 * n * pxAngle / (m * m));
  float k = r / w;
  return smoothstep(w, 0.0, d) * k * k;
}


/**
 * The Milky Way, as a band along the real galactic plane, in the celestial frame (u_toEq), so it turns with the stars.
 *
 * The galactic pole is the North Galactic Pole (J2000 RA 192.859 deg, Dec +27.128), and the longitude runs from the Galactic Centre (RA 266.405 deg,
 * Dec -28.936, in Sagittarius): the bulge swells there. The profile, structure, rift and glow are the look this band always had.
 *
 * Returns additive light, which is only correct because the composite is linear
 * now: a faint band over a near-black sky is exactly the case where adding in
 * gamma-encoded values goes wrong.
 */
float milkyWayBand(vec3 rd, float amt, out float bulgeOut, out float riftOut,
                   out float glowOut, out float baseOut, bool grainOnly) {
  bulgeOut = 0.0;
  riftOut = 0.0;
  glowOut = 0.0;
  baseOut = 0.0;
  if (amt < 0.001) return 0.0;
  vec3 eq = u_toEq * rd;
  // galactic axes in J2000 equatorial coordinates: the pole, the Galactic Centre's direction, and the one a quarter turn on (longitude 90)
  const vec3 POLE = vec3(-0.867670, -0.198070, 0.455980);
  const vec3 e1 = vec3(-0.054878, -0.873439, -0.483831);
  const vec3 e2 = vec3(0.494103, -0.444829, 0.746987);
  float lat = asin(clamp(dot(eq, POLE), -1.0, 1.0));

  // a coordinate running ALONG the band (galactic longitude), so structure can be stretched the way
  // a galaxy's is instead of being isotropic blobs
  float lon = atan(dot(eq, e2), dot(eq, e1));

  // The galactic-centre bulge: the band is not uniform along its length — one
  // stretch swells wide and bright, and the rest thins away from it. Chord
  // distance (2 sin(dl/2)) keeps the falloff periodic in lon with no seam.
  // the bulge is at galactic longitude 0: the Galactic Centre.
  float dl = 2.0 * sin(0.5 * lon);
  float bulge = exp(-dl * dl * 2.2);
  bulgeOut = bulge;

  // width swells around the bulge (smaller exponent = wider profile) and the
  // whole band brightens there
  float w = mix(1.45, 0.70, bulge);
  float band = exp(-lat * lat * 30.0 * w) * 0.62 + exp(-lat * lat * 6.0 * w) * 0.38;
  band *= 0.40 + 1.05 * bulge;
  // the SMOOTH band, before the star-cloud structure and the dust: the star
  // grain follows this. Real star density varies gently along the band — the
  // patchiness the eye sees is absorption, which the rift term carries — and
  // driving the grain off the structured value instead punches holes of
  // missing stars into every dip of the glow
  baseOut = band * amt;
  if (grainOnly && baseOut < 0.02) return 0.0; // the grain is nothing out here: skip the clouds and the dust

  // star clouds: two octaves, stretched along the band
  vec2 q = vec2(lon * 2.6, lat * 7.0);
  if (!grainOnly) {
    float structure = fbm4(q) * 0.62 + fbm(q * 3.4) * 0.38;
    band *= 0.30 + 1.25 * structure;
  }

  // Dust, three scales. All of it lives close to the plane, so skip the whole
  // stack for the wide faint skirts of the profile.
  if (abs(lat) < 0.45) {
    // the Great Rift: one long dark lane running along the band past the bulge,
    // wandering off-axis, its width and depth uneven along its length. This is
    // deliberately a path in (lon, lat), not a threshold on isotropic noise —
    // that is what keeps it reading as a rift and not as blobs. A second,
    // finer wobble roughens the shoulders so the edge reads torn, not drawn.
    float riftPath = (fbm2(vec2(lon * 1.1, 2.7)) - 0.5) * 0.24
                   + (fbm2(vec2(lon * 6.3, 4.4)) - 0.5) * 0.055;
    float riftHalf = 0.035 + 0.060 * fbm2(vec2(lon * 1.7, 8.9));
    float rp = (lat - riftPath) / riftHalf;
    float riftDepth = smoothstep(0.04, 0.50, bulge)
                    * (0.45 + 0.55 * fbm2(vec2(lon * 2.3, 15.1)));
    // exported: the dust sits in FRONT of the star field, so the star layers
    // multiply this in — a rift that only dims the glow floats behind the
    // stars. Faded with amt (saturating well below full) or the rift-hidden
    // stars would pop back the instant the Milky Way crosses zero
    riftOut = exp(-rp * rp) * riftDepth * min(amt * 2.0, 1.0);
    band *= 1.0 - 0.85 * riftOut;
    if (grainOnly) return 0.0; // the grain wants the smooth profile and the rift, nothing else

    // Several soft irregular mid-scale lanes, not one drawn line — and their
    // latitude sheared by a longer noise so they cross the band at shifting
    // angles instead of stacking into corduroy parallel to it
    float laneLat = lat + (fbm2(vec2(lon * 3.1, 7.7)) - 0.5) * 0.16;
    float dust = fbm(vec2(lon * 1.9, laneLat * 5.5) + 11.0);
    float lanes = smoothstep(0.40, 0.66, dust) * smoothstep(0.20, 0.02, abs(laneLat));
    band *= 1.0 - 0.42 * lanes;

    // small-scale mottling, sheared against the band axis for the same reason:
    // the patchiness that keeps the bright parts from reading as an airbrush
    float mott = smoothstep(0.46, 0.80, fbm(vec2(lon * 4.6 + lat * 2.2, lat * 14.0) + 31.0))
               * smoothstep(0.28, 0.05, abs(lat));
    band *= 1.0 - 0.50 * mott;
  }

  // the bulge as light, not only as width: a broad band-shaped swelling for the
  // glow pass to add in the core color. Rift-cut here so it cannot fill the
  // dark lane back in
  glowOut = bulge * bulge * exp(-lat * lat * 7.0) * (1.0 - 0.75 * riftOut) * amt;

  return max(band, 0.0) * amt;
}



// The fine star grain (the second and third grids: the resolved crowd and the sand of the star clouds), ungated, linear: the band's own
// grain only. deep (0..1) is how dark the site is, mwBase and mwRift the band's smooth profile and its rift (milkyWayBand). The water's
// reflection takes it through starLight; the sky takes it in its own target, at that target's pixels (the points of the catalogue are the crisp ones, stars.ts).
vec3 starGrain(vec3 rd, float deep, float mwBase, float mwRift, float pxAngle) {
  vec3 light = vec3(0.0);
  if (deep <= 0.0 || mwBase < 0.02) return light; // out of the band there is none (both layers' amplitudes are zero below 0.02)
  rd = u_toEq * rd; // the celestial frame: the grain turns with the sky
  vec2 sg2 = starGrid(rd) * 158.0;
  vec2 cell2 = floor(sg2);
  float sr2 = hash12(cell2 + 19.19);
  vec2 off2 = (vec2(hash12(cell2 + 5.1), hash12(cell2 + 9.7)) - 0.5) * 0.88;
  float d2 = length(fract(sg2) - 0.5 - off2);
  float mag2 = pow(sr2, 6.0);
  // how far down the population this site+direction reaches: the band shows
  // most of it, the dark sky beside it a decent fraction
  // in-band reach tops out near half the cells: any denser and the grains
  // sit inside each other's contrast radius and fuse into a plateau
  // the band term starts a little above the profile's skirt, so the deep
  // wings do not smear the band's density gain over the whole sky
  float reach = deep * (0.16 + 0.46 * clamp(mwBase * 1.2 - 0.10, 0.0, 1.0))
              * (1.0 - 0.60 * mwRift);
  float c2 = pow(1.0 - 0.88 * reach, 6.0);
  float shows2 = smoothstep(c2 * 0.6, c2 * 1.9 + 0.003, mag2);
  float m2 = clamp((mag2 - c2) / max(1.0 - c2, 0.2), 0.0, 1.0);
  // small and dim on purpose: these read as texture between the resolved
  // stars, not as a second population of discs
  // radius floor: cells are ~6px, so anything under ~0.12 cell radius
  // starts skipping pixel centers and the population thins out unseen
  float radius2 = mix(0.15, 0.26, m2);
  // brightened inside the band — the cutoff has no depth left to give at a
  // dark site, so the density contrast is carried by amplitude — and cut
  // by the Rift, which stands in front of these stars too. The boost is
  // moderate on purpose: pushed harder, the grains merge into a texture
  // and stop reading as stars at all
  float amp2 = mix(0.06, 0.42, m2 * m2) * deep
             * (1.0 + 1.6 * clamp(mwBase - 0.08, 0.0, 1.2)) * (1.0 - 0.75 * mwRift)
             * smoothstep(0.02, 0.2, mwBase); // the band's own grain only: no invented stars elsewhere
  float star2 = starDisc(d2, radius2, 158.0, rd, pxAngle) * amp2 * shows2;
  vec3 tint2 = L(mix(vec3(0.84, 0.89, 1.0), vec3(1.0, 0.93, 0.87), fract(sr2 * 53.0)));
  light += tint2 * star2 * STAR_LUM;

  // Third grid, band-only: the near-continuous sand of the star clouds.
  // One dim, half-resolved star per finer cell; the sky outside the band
  // never evaluates it, and the default sky never reaches here at all
  float band3 = deep * clamp(mwBase * 1.1 - 0.12, 0.0, 1.0) * (1.0 - 0.85 * mwRift);
  if (band3 > 0.0) {
    vec2 sg3 = starGrid(rd) * 258.0;
    vec2 cell3 = floor(sg3);
    float sr3 = hash12(cell3 + 41.7);
    vec2 off3 = (vec2(hash12(cell3 + 13.1), hash12(cell3 + 27.9)) - 0.5) * 0.86;
    float d3 = length(fract(sg3) - 0.5 - off3);
    float mag3 = pow(sr3, 4.0);
    // visible fraction is 0.30*band3 exactly (the pow4 cancels against the
    // mag3 distribution): a third of the cells lit keeps the grains
    // separable — at 90% they fuse into a plateau and stop reading as stars
    float c3 = pow(1.0 - 0.40 * min(band3, 1.0), 4.0);
    float shows3 = smoothstep(c3 * 0.6, c3 * 1.9 + 0.003, mag3);
    float m3 = clamp((mag3 - c3) / max(1.0 - c3, 0.25), 0.0, 1.0);
    // radius floor matters: these cells are ~3.6px, so a disc under ~0.2
    // cell radius falls between pixel centers and never draws at all
    // deliberately just under the eye's "one star" threshold: this layer is
    // the sand between the countable stars, not a third countable class
    float star3 = starDisc(d3, mix(0.22, 0.36, m3), 258.0, rd, pxAngle)
                * mix(0.10, 0.25, m3 * m3) * band3 * shows3
                * (1.0 - 0.78 * mwRift);
    vec3 tint3 = L(mix(vec3(0.86, 0.90, 1.0), vec3(1.0, 0.94, 0.88), fract(sr3 * 37.0)));
    light += tint3 * star3 * STAR_LUM;
  }
  return light;
}

// How much of a star's light gets through at a pixel of elevation h (0 horizon, 1 zenith), as the sky lets it: the night, cloud and gloom
// (gate) and the skyline's swallowing of the lowest ones. The sky writes it into its target's alpha; the crisp star pass multiplies by it.
float starKeep(float h, float gate, float bortle) {
  float deep = clamp((6.0 - bortle) / 5.0, 0.0, 1.0);
  return gate * smoothstep(mix(0.02, -0.02, deep), mix(0.16, 0.05, deep), h);
}

// real: the catalogue's stars at this pixel (stars.ts draws them into a texture each frame; linear light, tinted by B-V, before the gates)
// THE star function: the sky draws it and the water reflects it (water.frag.glsl), so a reflection shows every star, the finer layers and the Milky Way.
// rd: the direction (x east, y up, z north); h: its elevation over the quarter turn (0 horizon, 1 zenith); gate: the night, cloud and gloom
// that let stars through (0 none); bortle and milkyWay: the site's sky and the band's strength; time: seconds; pxAngle: radians a pixel spans.
// Returns linear light; wide is how far it reaches past sRGB, mwGate the gate the Milky Way and the aurora share.
vec3 starLight(vec3 rd, vec3 real, float h, float gate, float bortle, float milkyWay, float time, float pxAngle, bool grain, out float wide, out float mwGate) {
  vec3 light = vec3(0.0);
  wide = 0.0;
  // The Milky Way is a star cloud, not luminous fog: it reaches deeper into the
  // field where the band runs, and most of its brightness arrives as resolved
  // stars. The diffuse term below is only the unresolved remainder.
  // how far below the suburban default this site sits: gates every
  // dark-sky-only term, so Bortle 6 and up stay exactly the sky this has
  // always drawn
  float deep = clamp((6.0 - bortle) / 5.0, 0.0, 1.0);
  float mwBulge; float mwRift; float mwGlow; float mwBase;
  float mwHere = milkyWayBand(rd, milkyWay, mwBulge, mwRift, mwGlow, mwBase, false);

  // atmospheric extinction: near the skyline stars redden and dim rather
  // than switching off (the suburban horizon keeps its old hard fade)
  vec3 tint = mix(vec3(1.0), vec3(0.95, 0.72, 0.52), deep * smoothstep(0.30, 0.02, h));
  // stars reach the skyline at a dark site; under light pollution the
  // horizon dome still swallows the lowest ones (0.16 is the old suburban
  // behavior, kept exactly)
  // the lower edge dips below the horizon at a dark site, so the grain meets
  // the skyline instead of stopping on a visible line just above it
  float horizonGate = smoothstep(mix(0.02, -0.02, deep), mix(0.16, 0.05, deep), h);
  vec3 seen = real * tint * gate * horizonGate;
  light += seen * STAR_LUM;
  // a star's blue or amber is genuinely outside sRGB — the strongest claim here
  wide = max(wide, min(max(seen.r, max(seen.g, seen.b)), 1.0) * 0.9);

  // the Milky Way shares the star field's occlusion exactly — same night, same
  // cloud, same gloom — so it is gated here rather than duplicating all of it
  mwGate = gate * horizonGate;
  float mw = mwHere * mwGate;

  // ── Second, finer star layer: the unresolved-into-resolved crowd ──
  // One star per cell tops out the density the main grid can reach, and a real
  // dark-sky band is grain, not a ceiling. A denser grid of small faint stars
  // fills in underneath: thickest inside the band, spreading over the whole
  // sky as the site darkens. Scaled by deep so it is *exactly* zero at Bortle
  // 6 and up — the default sky never pays for it or shows it — and fades in
  // continuously below.
  if (grain) light += starGrain(rd, deep, mwBase, mwRift, pxAngle) * mwGate;

  if (mw > 0.0001) {
    // Colour follows the band's own structure: lavender through the body of
    // the band, pink-magenta where the bulge swells (reddened by its own
    // dust), blue out along the thin reaches — the hue map of a long-exposure
    // photograph, carried well below photographic saturation. Light pollution
    // then does what it does to everything — washes the colour out and pulls
    // it toward the sky glow — so the same slider that thins the stars also
    // drains the band.
    vec3 core = vec3(1.00, 0.62, 0.80);        // the bulge, reddened by its own dust
    vec3 body = vec3(0.63, 0.54, 0.94);        // the band's lavender midriff
    vec3 edge = vec3(0.38, 0.52, 1.00);        // hot young stars out along the arms
    float dens = clamp(mwHere / max(milkyWay, 1e-4), 0.0, 1.0);
    vec3 mwCol = mix(edge, body, smoothstep(0.03, 0.40, dens));
    mwCol = mix(mwCol, core, mwBulge * smoothstep(0.20, 0.75, dens));
    float wash = clamp((bortle - 2.0) / 5.0, 0.0, 1.0);
    mwCol = mix(mwCol, vec3(0.74, 0.75, 0.70), wash * 0.8);
    // Only the unresolved remainder — the stars carry the rest. Kept low, and
    // weighted toward the dense parts, so it does not flatten into fog.
    light += L(mwCol) * mw * (0.30 + 0.70 * dens) * 0.050;
    // the bulge carried as luminance too, so the swelling reads as light and
    // not only as width (rift-cut inside milkyWayBand)
    light += L(mix(core, vec3(0.74, 0.75, 0.70), wash * 0.8)) * mwGlow * mwGate * 0.047;
    wide = max(wide, mw * 0.22);
  }
  return light;
}
