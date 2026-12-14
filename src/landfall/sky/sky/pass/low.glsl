  // ── Low layer, under 2000m ──────────────────────────
  // Stratocumulus Sc (roll cloud) — large mottled masses, arranged as rolls
  if (u_low.y > 0.001 && above && stack) {
    vec2 g = granular(planeUV(rd, rdY, ALT_LOW * 1.9, u_windOff * 1.2), 1.22, 0.5, 0.78, ldir);
    vec3 col = cloudColor(g.x, g.y, 0.48, dayF, nightM, sunsetF, flash, gloom, 1.05, cloudSun, 0.0);
    float scA = g.x * u_low.y * 0.95 * horizonFade;
    // Over a tower, as the cumulus's fringes (below): only what is nearly
    // opaque crosses it, in the tower's own tone. Here it is the amount
    // that makes a grain translucent, not its edge — a trace of the layer
    // is a few percent of cloud in every grain — and toward the horizon,
    // where the towers stand, its rolls are drawn out flat: laid across the
    // tower as they were, a sky with a trace of it in had the mass ruled
    // with faint pale and grey streaks, a smear across the cauliflower
    // (the volumetric tower's smooth shaded faces showed it most)
#ifdef FEAT_CB
    if (cbMask > 0.001) {
      scA *= 1.0 - cbMask * (1.0 - smoothstep(0.60, 0.97, scA)) * 0.92;
      col = overTower(col, 1.0 - g.x, cbMask, cbCol, cbBack, mix(cloudSun, vec3(1.0, 0.86, 0.58), 0.35 * sunsetF));
    }
#endif
    OVERM(col, scA, MV_PLANE(ALT_LOW * 1.9, 1.2));
  }
  // Cumulus Cu (cotton cloud) — dome-shaped billowing lumps. The heaviest layer, so skip it at tiny amounts
  if (u_low.z > 0.02 && above && stack) {
    // ── Cumulus as a slab: a base and the climb above it ──
    // A cumulus is a column standing on a flat base, all its lumps on the
    // one level (where the rising air reaches its dew point), and seen from
    // below it is two things: a flat underside in its own shade, and a
    // sunlit body that shows past it. So the field is read on two planes —
    // the base's, and one the slab's depth over it — and a ray is followed
    // up through the slab between them (see the climb, below). Where it is
    // already inside a lump at the base it sees the underside; where it
    // passed in front of the lump at the base and gets in further up, the
    // flank and the crown. The base's lower edge is the far rim of its
    // footprint, and a footprint on a level plane, seen ever more edge-on
    // with distance, draws a ruler-flat line — the flat bottoms a
    // photograph's cumulus stack up toward the horizon in.
    //
    // The two do not take one light. The base is the underside: a smooth
    // blue-grey with nothing of its own to model. The flank turns from that
    // grey to white by how high up it the ray gets in: just over the base's
    // near edge, at the lump's foot, in the shade of the body above it; a
    // little higher, where the sun is on it. So the line between grey and
    // white follows each lump's own form, a fairly sudden turn rather than a
    // shading laid over the whole layer. (Shaded instead by the field's own
    // light, the slab came out a uniform grey-white with grey blotches
    // scattered through it at random, a camouflage print.) Against the sun
    // a lump is lit from behind instead: its core dark, its margin glowing.
    //
    // during high wind the whole sky wobbles slightly.
    // driven by u_windOff (which only advances in wind) so the phase is
    // continuous across u_time's wrap; at full gust its rate matches the
    // old u_time * 2.3 / 1.7 frequencies
    vec2 wob = u_wind * 0.01 * vec2(
      sin(u_windOff * 10.0 + rd.y * 8.0),
      cos(u_windOff * 7.4 + rd.x * 6.0)
    );
    // the smaller the amount, the higher the threshold — sparse clouds only sprout here and there
    float edge = 0.88 - u_low.z * 0.52;
    // and fewer of them round a thunderstorm: the air a towering cloud lifts
    // comes down again around it, warmed as it sinks, and the small cumulus
    // in that ring are suppressed — the clear sky a tower stands in, rather
    // than a field of lumps laid over its foot
    edge += 0.12 * smoothstep(0.10, 0.60, u_low.w);
    // The amount sets how much of the sky the lumps cover (the threshold
    // above), not how solid each one is: scaled by it as well, a fair sky's
    // grey bases came out at 60% and the blue showed through them in muddy
    // patches. A lump is opaque; only a trace of cumulus fades in
    float solid = smoothstep(0.02, 0.30, u_low.z);
    // A cumulus edge is soft: the ramp the other layers use cut each lump out
    // of the blue like paper overhead, where it is narrowest. Widened about
    // the same threshold, so the lumps keep their size and lose the outline.
    // (Taken back by four tenths for the field read CU_L times coarser: a
    // ramp in density spans that many times the pixels, and at the full
    // width the margins smeared out into a blur)
    float cuRamp = (ramp + 0.14) * 0.6;
    float cuSoft = 0.07;
    // Locality: a real sky's clouds gather — a flock here, a bare stretch
    // there, a street downwind — where a noise field cut at one threshold
    // is evenly peppered everywhere. A much coarser field moves the
    // threshold around the sky, denser in some quarters and sparser in
    // others; it fades out as the cover closes, since a full deck is a deck
    {
      vec2 puv = planeUV(rd, rdY, ALT_LOW * 2.5, u_windOff * 0.7);
      float patchy = fbm2(puv * 0.045 + 61.0) - 0.5;
      edge += patchy * 0.34 * (1.0 - smoothstep(0.55, 0.9, u_low.z));
    }

    // the tower's lining color, for a lump in front of it (overTower)
#ifdef FEAT_CB
    vec3 cbGlow = mix(cloudSun, vec3(1.0, 0.86, 0.58), 0.35 * sunsetF);
#endif
    // ── The base and the top of the slab ──
    vec2 cuStr = vec2(1.0 / CU_STR, 1.0);
    // the slab's depth as the top plane is set over the base's, held to
    // CU_KF of shift where the base is crossed further off than that allows
    // (see CU_K): xb is how far off, in field units
    float xb = length(rd.xz) / rdY * CU_ALT;
    float cuK = min(CU_K, CU_KF / max(xb, 1e-3));
    vec2 cuv = (planeUV(rd, rdY, CU_ALT, u_windOff / CU_L) + wob) * cuStr;
    vec2 tuv = (planeUV(rd, rdY, CU_ALT * (1.0 + cuK), u_windOff / CU_L) + wob
              + vec2(CU_LEAN * cuK * CU_ALT, 0.0)) * cuStr;
    // The base is read down to CU_M under the threshold (the fractus's gate
    // reads it there), the crown only to the lumps' soft margin and a little
    // more: past what the early-out spares, the climb below takes the field
    // at its estimate (w) and the lumps as they are
    vec2 q0, q1;
    float formT, formB;
    vec4 dl = cuField(cuv, churn, ldir, edge, edge - CU_M - 0.01, false, q0, formB);
    vec4 tl = cuField(tuv, churn, ldir, edge, edge - cuSoft - 0.05, true, q1, formT);
    float dlz = max(dl.x, edge - CU_M);
    // ── One lump, not two pictures ──
    // Cut each plane at the threshold and lay one over the other, and a
    // lump was two soft copies of itself shifted along the line of sight:
    // seen from thirty degrees up and more, a streak pointing at the
    // horizon's vanishing point rather than a cumulus. So the slab is read
    // as the density along the ray as it climbs through it, u 0 at the base
    // and 1 at the crown's plane, and the lump as a dome on its base: at
    // height u it reaches only as far as the density stands CU_W u² over
    // the threshold, wide and flat at the foot, narrowing to its crown. One
    // question then decides the pixel: does the ray, anywhere on its climb,
    // get inside the dome? Its deepest reach, hmax, sets the alpha —
    // one outline, one soft margin — and where it first gets in, uHit, sets
    // the light. The flat base is the dome's foot: below its far rim the ray
    // passes under the lump.
    // The climb is read at four heights. Its two ends are the planes' full
    // readings; between them the field is taken straight across (the warp's
    // place on the plane too) and only the lumps — one texel each — read
    // afresh: with the ends alone, a ray that passed in front of a lump at
    // the base and over it at the crown never met its side, and a lump seen
    // low in the sky split into a crown floating over its base
    float f0 = dl.w, f1 = tl.w;
    float h0 = dlz - edge;
    float hmax = h0, lm = 0.0, lt = 0.0; // (lm: the lumps at a third of the climb, for the margin's fibres; lt: at its top)
    for (int k = 1; k < 4; k++) {
      float u = float(k) / 3.0;
      float lk = cuLump(mix(q0, q1, u));
      if (k == 1) lm = lk;
      lt = lk;
      float hk = mix(mix(f0, f1, u), lk, CU_ENV) - edge - CU_W * u * u;
      hmax = max(hmax, hk);
    }
    // How high up the lump the ray gets in, as a share of its way from the
    // foot to where it reaches deepest: 0 at the foot, 1 for a ray that only
    // grazes the dome. Taken off the climb's straight line rather than found
    // as where it first crosses — among four heights the first crossing
    // jumps from one to the next as an earlier bump comes up, and the light
    // jumped with it, a flicker along lines through the lumps
    float uHit = clamp(-h0 / max(hmax - h0, 0.02), 0.0, 1.0);
    // Against the sun a lump is lit from behind, like the tower: a thick
    // core shows the eye its shadowed face and goes a blue-grey (violet at
    // dusk), while a thin lump and every lump's margin glow with the light
    // coming through them. The thin ones carry the day here — a fair sky's
    // small cotton round the sun stays bright, only real cores darken.
    // Reaching out to CU_BACK from the sun, not the tower's thirty-five
    // degrees: a lump fifty degrees off a high sun still shows the eye its
    // far, shaded side (the sunward cumulus of a photograph, dark-cored with
    // a bright fringe, stand well out from the sun), and with the reach that
    // short they came out flat white cut-outs. backlitInView's gate for the
    // cumulus reads the same reach. (Read only near a lump: the fibres, the
    // lump and the fractus are all within CU_FR and a little of its margin)
    float cuDayW = smoothstep(0.30, 0.50, sunEl), cuBack = 0.0, cuBackD = 0.0;
    vec3 cuShade = vec3(0.0), cuRim = vec3(0.0);
    if (hmax > -CU_FR - 0.05) {
      float cuApart = sunApart(rd, sunDir, mix(0.5, 1.0, smoothstep(0.15, 0.60, sunEl)));
      float cuGate = backGate(sunDir);
      cuBack = (1.0 - smoothstep(0.30, mix(CU_BACK, CU_BACK_DAY, cuDayW), cuApart)) * cuGate;
      cuBackD = (1.0 - smoothstep(0.70, mix(CU_BACK, CU_BACK_DAY, cuDayW), cuApart)) * cuGate;
    }
    if (cuBack > 0.0) {
      vec3 ambient, glow, sunL, shade, moon, leaden;
      float diffuse;
      cloudLight(dayF, nightM, sunsetF, cloudSun, 0.0, ambient, glow, sunL, shade, moon, leaden, diffuse);
      // lighter than the tower's: a lump is a few hundred metres through, not kilometres
      cuShade = mix(shade, ambient + glow, 0.40) + moon * 0.3;
      cuRim = mix(cloudSun, vec3(1.0, 0.86, 0.58), 0.35 * sunsetF) * (1.45 + 0.6 * exp(-sunAng * 5.0));
      // a lump hanging in front of a tower that hides the sun is in the
      // tower's shadow: nothing comes through it to glow
      cuRim = mix(cuRim, cuShade, cbMask);
    }
    float den = smoothstep(-cuSoft - 0.01, cuRamp - cuSoft, hmax);
    // ── The margin comes apart ──
    // Past the soft ramp above a lump's margin thins out into fibres combed
    // along the wind (cuFibre), fading to nothing. Nothing is cut here: a level
    // cut through noise draws shards and brush strokes, each with an outline,
    // so the alpha only ever follows the fibres smoothly, and the haze the
    // ramp gave stays under them. Two parts. The ramp's own margin is thinned
    // along the fibres, the more the thinner it is, nothing at all in the body.
    // And past the ramp a thin veil (env, off the same depth into the dome)
    // trails out: its haze, some fifth of it, and the rest the fibres, only
    // their crests far out, with the ripple running through them the thinner
    // it gets. It reaches further on a lump's downwind side, where the lumps'
    // coarse octave falls away downwind (lDown: higher a little upwind of here
    // than here), and frays less on its upwind side, and on some stretches of
    // any side not at all. Lit as the ramp's thin margin is, white through and
    // glowing toward the sun, so it is brightest there and its brightness is
    // the fibres' own, and a pale haze away from the sun; a little thicker
    // toward the sun, a little thinner off it. (Read only in the band it can
    // show in; the
    // lumps at a third of the climb are the climb's own reading, lm)
    if (hmax > -CU_FR - 0.05 && den < 0.97 && gloom < 1.0) {
      vec2 fp = mix(cuv, tuv, 1.0 / 3.0);
      float bend = cuFrayBend(fp);
      float fray = cuFray(bend);
      if (fray > 0.0) {
        float lDown = cuLump(mix(q0, q1, 1.0 / 3.0) - vec2(0.40, 0.06)) - lm;
        float env = smoothstep(-CU_FR, 0.02, hmax + CU_FTAIL * max(lDown, 0.0));
        if (env > 0.14) {
          vec3 fb = cuFibre(fp, planeFoot(rd, rdY, CU_ALT * (1.0 + cuK / 3.0)), bend, env < 0.7);
          float rp = 0.70 * (1.0 - smoothstep(0.25, 0.70, env));
          float tex = fb.x * mix(1.0, 0.72 + 0.56 * fb.z, rp);
          float hold = fb.y * fray * mix(0.55, 1.0, smoothstep(-0.20, 0.12, lDown));
          float thin = max(0.97 - den, 0.0) * (1.0 - smoothstep(0.0, 0.16, hmax));
          float lo = 0.56 - 0.50 * env;
          float veil = max(env * sqrt(env) - 0.05, 0.0) * (0.18 + 0.82 * smoothstep(lo, lo + 0.48, tex))
                     * CU_FV * mix(0.8, 1.2, cuBack) * hold * (1.0 - gloom);
          den = 1.0 - (1.0 - den * mix(1.0, 0.12 + 0.88 * smoothstep(0.08, 0.92, tex), thin * hold)) * (1.0 - veil);
        }
      }
    }
    // the air between: a distant lump takes on the horizon's color and its
    // shading goes flat with it, and only the last degrees fade it out —
    // where horizonFade had every lump turning translucent from fourteen
    // degrees down, and the rows of flat bottoms receding to the horizon
    // dissolved into the blue before they could form. (Under three degrees
    // the plane's crossing is held at rdY's floor and its picture smears
    // into vertical streaks: there it must go)
    float cuAir = 0.0, cuFadeH = 0.0;
    vec3 airCu = vec3(0.0);
    if (hmax > -CU_FR - 0.05) {
      cuAir = 1.0 - exp(-(0.35 + 0.40 * u_haze) * 0.05 / rdY);
      airCu = skyWeather(airSky, dayF, gloom);
      cuFadeH = smoothstep(0.03, 0.12, rd.y);
    }
    if (den > 0.0) {
      // Which flank the eye sees. With the sun off to the side a lump has a
      // lit flank and a shaded one, so the lit-ness swing is widest there;
      // with the sun behind the eye every face in view is lit, and toward the
      // sun every face in view is the far one. Only a lump seen side-on —
      // low in the sky, under a sun low enough to light it from the side —
      // shows its flanks at all; overhead it is all crown and base
      float cuAz = dot(normalize(rd.xz + vec2(1e-5)), ldir);
      float cuSide = (1.0 - smoothstep(0.35, 0.85, sunEl)) * (1.0 - smoothstep(0.15, 0.65, rd.y));
      // how far the flank swings the lit-ness, and which way the whole lump leans
      float cuFlank = 1.6 * (1.0 - cuAz * cuAz) * cuSide;
      float cuBias = -cuAz * 0.30 * cuSide;
      float alpha = den * solid * cuFadeH;
      alpha *= 1.0 - cbMask * (1.0 - smoothstep(0.60, 0.97, den)) * 0.92;
      // and over a tower, the lumps low in the sky go: there they are far
      // off, flattened into plates by the distance, and laid across the
      // tower's foot each was a grey disc with a lit rim, a clutter over the
      // mass. (They faded out there before, with every lump near the
      // horizon; a tower's own skirt of cumulus is its own)
      alpha *= 1.0 - cbMask * (1.0 - smoothstep(0.08, 0.30, rd.y)) * 0.9;
      // the underside, eased in over the last few hundredths of density so
      // its flat grey and the flank's light meet without a drawn line
      // (under a sun well up the two meet over the whole width the base's
      // reading has: a sharp turn there is the line along the near edge of a
      // flat grey base, in the old look that a lump eases into away from the sun)
      float undW = cuDayW * backGate(sunDir);
      float undF = smoothstep(-0.02 - 0.13 * undW, 0.04 + 0.10 * undW, h0);
      // how much of a lump this is: its deepest reach into the dome
      float thick = smoothstep(0.0, 0.40, hmax);
      // ── against the sun ──
      // Seen toward the sun a lump shows its shaded side, and what light
      // reaches the eye has come through it: a thick core lets almost none
      // through and goes a dark blue-grey, while a thin margin, a tuft, a
      // fragment — an optical depth about one — sends the sun's light on
      // forward and glows, a silver lining hugging the outline, the
      // brighter the nearer the sun. The depth is the dome's: how far the
      // ray gets into it. The glow is the light scattered once forward,
      // tau·e^-tau of it, by a Henyey–Greenstein phase (g 0.6) toward the
      // sun — strong only within some tens of degrees of it — so as the
      // view turns from side-lit to backlit the glow grows out of the lit
      // flank continuously, and the darkening of the core rides cuBack
      // (zero away from the sun) the same way
      // (its florets show in it, as the thicker and thinner parts of a core
      // a backlit lump is all but black and grey through)
      float tau = (14.0 * max(hmax + cuSoft, 0.0) + 0.2) * (1.0 + (tl.z - 0.47) * 1.6 * thick);
      float cosS = cos(sunAng);
      float hg = 0.64 / pow(1.36 - 1.2 * cosS, 1.5);
      float fwd = tau * exp(-tau) * hg * backGate(sunDir) * (1.0 - gloom);
      float deep = 1.0 - exp(-tau / 2.6);
      // (how much of the light from behind: under a sun well up, a plateau
      // some forty degrees out from it, then easing out to the reach)
      float wBack = mix(cuBack * cuBack * mix(0.7, 1.0, deep), cuBackD, cuDayW);
      // ── its light, side- and front-lit ──
      // The flank turns from the base's grey to white by how high up it the
      // ray gets in: low on it, in the shade of the body above; higher, in
      // the sun. A fairly sudden turn, following each lump's own form — the
      // line between the lit crown and the shaded foot. A thin margin is lit
      // through, a white over the blue, never a translucent grey. The crown
      // carries its florets: the field's lit-ness toward the sun, and soft
      // soft grey folds where the detail octaves run low
      float opq = smoothstep(0.25, 0.85, den);
      float rel = uHit;
      // (with the sun behind the eye the flank in view faces it, lit to its
      // foot, and only the underside is left in shade)
      float shadeF = (1.0 - smoothstep(0.12, 0.55, rel)) * mix(0.20, 0.90, thick) * opq
                   * (1.0 - 0.6 * max(-cuAz, 0.0) * smoothstep(0.05, 0.25, sunEl));
      // (the florets soft grey where the detail sits low: a fold between them)
      float crease = (1.0 - smoothstep(0.30, 0.50, tl.z)) * smoothstep(0.4, 0.8, rel) * thick;
      float tgrad = clamp(tl.y * 3.0, -1.0, 1.0);
      float wlit = (tl.y * 1.0 + tgrad * cuFlank * 0.5) * smoothstep(edge - cuSoft - 0.05, edge - cuSoft + 0.02, tl.x) + cuBias + 0.30 - crease * 0.45;
      wlit = mix(wlit, -0.35, shadeF);
      // the underside: a smooth blue-grey, darker only under a big lump,
      // with nothing of its own to shade; a sun low enough gets under it
      float thickB = smoothstep(0.10, 0.55, h0) * mix(0.50, 0.90, smoothstep(0.35, 0.75, u_low.z));
      float under = smoothstep(0.30, 0.02, sunEl);
      float blit = mix(0.30, mix(-0.35, 0.45, under), opq);
      float bsh = mix(0.15, 1.0, thickB) * (1.0 - 0.8 * under) * opq;
      vec3 c = cloudColor(den, mix(wlit, blit, undF),
                          mix(shadeF * 0.95 + thick * 0.12 + crease * 0.25, bsh, undF),
                          dayF, nightM, sunsetF, flash, gloom, 1.0, cloudSun, 0.0);
      if (cuBack > 0.0) {
        // ── against a sun well up ──
        // From some twenty degrees up the sun stands above and beyond the
        // lump and the face the eye sees is not one shade: it is the dark
        // core and bright fringe below only at a sunset, whose look is left
        // as it is (cuDayW is exactly 0 there). The tone (T) is laid out from
        // smooth things only, so that grey comes as broad shading:
        //   The belly: where the lumps stand higher a third of the way up the
        //   climb than at its top (lm against lt), the ray enters low on the
        //   dome. Those are one octave of noise each, so near flank and underside
        //   turn into the crown across a wide soft band, with no line at the
        //   base's near rim, darkest under the lump's own middle (lm), and lighten
        //   toward the thin far rim as the depth gives out (hmax, its slope kept
        //   gentle: taken steeply, its level sets were dark tongues of their own).
        //   The crown: bright, a little less so the deeper the lump (thick), so
        //   its top and margins are its brightest, with broad folds across it
        //   (form, see cuField). Those also move the belly's edge about, so a
        //   dark mass runs up into the crown; on the crown's own upper part a
        //   fold darkens half as far, so grey there stays a soft shading.
        // Nothing finer goes into the tone. It once took the detail's fine
        // octaves and the field's sunward difference through a steep curve, on a
        // crown whose depth alone sat near the dark end, so the noise decided
        // what was white and level sets of it came out as dark stains and
        // specks, at their worst on the lumps high in a wide view; a relief of the
        // finest octaves on top of that crumpled the lumps near the sun.
        // The tone works out as a share of each light, two numbers, not as
        // colors. Weigh any addition here against a timing: with one more number
        // kept alive past the climb's reads this program has been measured to go
        // some 17% over (an M2 Max, a fair sky), a step and not a slope, as if it
        // sat just under some limit of what the GPU holds at once
        float dA = 0.0, dB = 0.0;
        float dayW = cuDayW;
        if (dayW * cuBackD > 0.0) {
          // (the crown's reading is good as far as it was read)
          float tW = smoothstep(edge - cuSoft - 0.05, edge - cuSoft + 0.02, tl.x);
          // (the air flattens a far lump's darks)
          float cuNear = smoothstep(0.10, 0.40, rdY);
          float form = formT * tW;
          float low = smoothstep(-0.6, 0.1, lm - lt + form * 0.25);
          float foot = low * smoothstep(-0.02, 0.50, hmax + form * 0.06);
          float Tc = 0.83 + 0.45 * max(form, form * mix(0.5, 1.0, low)) - 0.14 * thick;
          float Tb = mix(0.42, 0.08, smoothstep(0.45, 1.1, lm));
          float T = clamp(mix(Tc, Tb, foot * mix(0.55, 1.0, cuNear)), 0.0, 1.0);
          float M = mix(0.86, 1.0, T) * deep;
          // (the thin margin stays the rim's, as below)
          dA = 0.62 * (1.0 - deep) + 0.60 * T * M;
          dB = mix(mix(1.0, 0.70, cuNear), 0.52, T) * M;
        }
        vec3 bc = mix(cuRim * 0.62, cuShade * mix(1.05, 0.88, thick), deep);
        bc = mix(bc, cuRim * dA + cuShade * dB, dayW);
        // (strongest against the sun itself, easing in from the reach)
        c = mix(c, bc, wBack);
      }
      c += mix(cloudSun, cuRim, cuBack * 0.5) * fwd * 0.22 * max(dayF, sunsetF) * (1.0 - cbMask);
#ifdef FEAT_CB
      if (cbMask > 0.001) c = overTower(c, 1.0 - thick, cbMask, cbCol, cbBack, cbGlow);
#endif
      c = mix(c, airCu, cuAir);
      float hAlt = CU_ALT * (1.0 + uHit * 0.5 * cuK);
      OVERM(c, alpha * 0.97, MV_PLANE(hAlt, 1.0 / CU_L) + MV_WOB(hAlt));
    }
    // ── Fractus: the ragged fragments round the lumps ──
    // A growing cumulus sheds small ragged pieces about its margin and a
    // dying one leaves them behind: tufts at its own base, drifting with it.
    // So they are read on the base's plane, at a finer scale than the lumps,
    // and only near a lump — within a band of the base's density under its
    // threshold — and none out in the open blue, where a fair sky's flecks
    // read as a second, smaller cloud layer. (The band's low end is where
    // the base's early-out leaves its density unread, so the gate is exact,
    // and it skips the fragments' own field wherever no lump is near)
    float fgate = smoothstep(edge - CU_M, edge - 0.07, dlz) * (1.0 - smoothstep(edge - 0.01, edge + 0.08, dlz));
    if (fgate > 0.0) {
      vec2 fuv = cuv * 2.4 + 51.7;
      float fedge = 0.80 - u_low.z * 0.20;
      vec3 fl = cloudField(fuv, churn * 1.2, ldir, fedge - cuSoft, cuRamp, fedge - cuSoft - 0.01);
      float falpha = fl.x * fgate * solid * cuFadeH * (1.0 - cbMask * 0.6);
      if (falpha > 0.0) {
        // thin: lit through, a soft white with only a little grey
        vec3 fc = cloudColor(fl.x, fl.y * 0.6 + 0.2, smoothstep(fedge, fedge + 0.35, fl.z) * 0.4, dayF, nightM, sunsetF, flash, gloom, 1.0, cloudSun, 0.0);
        if (cuBack > 0.0) fc = mix(fc, cuRim * mix(1.0, 0.85, fl.x), cuBack);
#ifdef FEAT_CB
        if (cbMask > 0.001) fc = overTower(fc, 1.0 - smoothstep(fedge, fedge + 0.30, fl.z), cbMask, cbCol, cbBack, cbGlow);
#endif
        fc = mix(fc, airCu, cuAir);
        OVERM(fc, falpha * 0.9, MV_PLANE(CU_ALT, 1.0 / CU_L) + MV_WOB(CU_ALT));
      }
    }
  }
  // Stratus St (fog cloud) — hangs low. Denser toward the horizon
  if (u_low.x > 0.001 && above && stack) {
    vec2 s = stratiform(planeUV(rd, rdY, ALT_LOW * 0.5, u_windOff * 1.2), 0.45, 0.45);
    vec3 col = cloudColor(0.95, -0.25, 0.60,
                          dayF, nightM, sunsetF, flash, gloom, 1.2, cloudSun, 0.0) * 0.86;
    float lowBias = mix(1.0, 0.40, smoothstep(0.05, 0.55, rd.y));
    OVERM(col, s.x * u_low.x * lowBias * 0.95 * horizonFade, MV_STRAT(ALT_LOW * 0.5, 1.2));
  }
