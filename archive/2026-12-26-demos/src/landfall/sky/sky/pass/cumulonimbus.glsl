  // ── Cumulonimbus Cb (thunderhead) ──
  //
  // "Pick one height per azimuth, fill below it" — a 1D height profile — can
  // only ever produce a triangular hill. It can't give cauliflower-shaped
  // round bulges, or lateral overhang. Solve it as a 2D field over azimuth
  // and elevation instead.
  //
  // To connect around the full azimuth loop, embed a cylindrical surface
  // ("radius = height") as a 2D noise field. Higher up, the circumference is
  // longer so the mass also spreads wider — which happens to match how a
  // real tower actually spreads.
  float cbAmt = u_low.w * (1.0 - gloom * 0.6);
  // how much of this pixel the tower covers — later layers use it to avoid
  // dragging their translucent fringes across the bright mass
  float cbMask = 0.0;
  // and what it shows there, and how far it stands against the sun (its
  // backT): a small cloud drawn in front of it takes its tone from these
  vec3 cbCol = vec3(0.0);
  float cbBack = 0.0;
  // (a sky with no tower in it is compiled without any of this — see
  // FEATURE.CB — and the layers below see an empty cbMask)
#ifdef FEAT_CB
  // (and only where it can stand at all: see cbCanStand)
  if (cbAmt > 0.001 && stack
      && cbCanStand(rd, cbScale(u_cbFeat.z), 0.44 + 0.11 * max(u_low.w, 0.30) * (1.0 - gloom * 0.6))) {
    // how much of the storm stands (see cbLive, and the skyline below)
    float stand = cbLive();
    // and how big a storm it is. The towers' thrust grows with the amount,
    // but only over the amounts a storm is drawn at: below a third it is
    // held there, and what is left of the amount says how much of that
    // storm still stands (stand). Raised by the amount right down to
    // nothing, the thrust let each tower fall under its cut at an amount of
    // its own, a weak one at a tenth and a strong one not until the gate —
    // and an eased amount crosses a tenth in a second or two: a tower that
    // collapsed while its neighbor stood whole, then went at a stroke
    cbAmt = max(u_low.w, 0.30) * (1.0 - gloom * 0.6);
    float azw = az + u_windOff * 0.15;
    vec2 dirc = vec2(sin(azw), cos(azw));
    // ── How far off it stands ──
    // The storm's distance is how much of the sky it takes: nearer, the
    // same towers stand taller and wider; further, smaller, the base sunk
    // toward the horizon. Everything below reasons in the sky the storm
    // fills from the middle distance it was drawn at — elevations
    // stretched by cbS (ty is the view ray's height there), azimuths by
    // reading the noise round the horizon cbS times as finely — and only
    // what is seen through the air (the haze, the anvil's plane, the
    // lining against the sun) goes back to the real sky. At the middle
    // distance cbS is 1 and nothing moves
    float cbS = cbScale(u_cbFeat.z);
    float ty = sin(clamp(asin(clamp(rd.y, -1.0, 1.0)) * cbS, -1.5707, 1.5707));
    // "2–3 towers across the whole sky" is a fine distribution. A large
    // radius adds features along the circumference and produces a forest of
    // small towers, so pull this one at a deliberately low frequency only.
    // this also sets a tower's width-to-height proportion: at 1.4 the towers
    // come out as narrow totem-pole pillars — a real cumulonimbus is a
    // mountain about as wide as it is tall
    vec2 acir = dirc * (0.85 * cbS);
    // the noise must advance the same amount vertically as horizontally *on
    // screen*, or every stroke of texture stretches vertically. Per screen
    // radian, azimuth advances the noise by r/cosθ but elevation only by
    // r'·cosθ (rd.y = sinθ) — so isotropy needs r'/r = 1/cos²θ = 1/(1−rd.y²),
    // whose solution is r = r0·√((1+y)/(1−y)). Anything less (linear,
    // exponential) leaves a residual 1/cos²θ vertical smear that reads as
    // the cloud being painted with a vertical brush
    // (in the real sky's elevation, scaled as a whole: the map from the
    // sphere stays conformal, so a lobe stays round however near the storm)
    vec2 cyl = dirc * (2.6 * cbS * sqrt((1.0 + rd.y) / max(1.0 - rd.y, 0.045)));

    // which azimuth a tower stands at. Keep the cutoff high for a "stands
    // here and there" distribution (too low connects into a band along the horizon).
    // growth/decay rides on the integrated offset u_evo, not u_time —
    // that lets growth speed be set externally (via StateAnimator's evo
    // speed), and keeps the phase from jumping when the weather changes
    float mass = cbMass(azw);
    // fbm maxima are sometimes knife-ridges crossing the azimuth circle at a
    // steep angle. Raised to a height they become tall needle towers — the
    // most common failure shape. Erode narrow peaks morphologically: clamp
    // to the taller of the two neighbors, which shaves any peak thinner
    // than ~2×0.08 rad and leaves broad mountains untouched
    //
    // The rings are read on the CPU, once a frame round the whole sky, and
    // the eroded thrust is looked up beside the thrust itself (stormProfile)
    float massE = cbProfile(azw, 1.0).x;
    // the tower's thrust. Whether this is peaked or not decides how boxy it looks.
    // left as a gentle hill, a wide range of azimuths reach the same height
    // and the top becomes a flat slab.
    // peaking it makes height drop off sharply across azimuth, so it can
    // stay tall while still narrowing upward
    float env = pow(max(massE - 0.42, 0.0) * 4.6, 1.5);
    // the tropopause. Give it a slight undulation across azimuth (perfectly
    // flat reads as a slab cutting across the sky).
    // if a tower grows past this, its top gets sliced perfectly flat and
    // reads as a slab. Leave the roundness to the tower's own tapering, and
    // place the tropopause at the height "only the tallest tower's tip reaches"
    //
    // A quarter to a third of the way up the sky: a cumulonimbus is 12 km
    // tall and stands a few tens of kilometres off, and placed higher it
    // read as a column leaning over the eye rather than a mountain on the
    // horizon. ceilN is its height without the undulation, for what must
    // agree across azimuths (the crown's shape, the anvil's plane)
    float ceilN = 0.44 + 0.11 * cbAmt;
    // (the undulation is read only where a tower or its skirt can stand:
    // under a thinner mass nothing below asks where the tropopause is)
    float anvilTop = ceilN;
    if (mass > 0.20) anvilTop += (fbm4(acir * 1.6 + 11.0) - 0.5) * 0.07;

    // The silhouette is decided by one formula: "thrust − height".
    //
    // Multiplying a cut by azimuth (a vertical flank) with a cut by height
    // (a flat ceiling) produces a mesa no matter what noise rides on top. If
    // thrust is a gentle hill across azimuth, subtracting height alone
    // naturally narrows it upward, with the top becoming a parabola — a
    // round head. Making the height term quadratic accelerates the tapering
    // higher up, giving a cumulonimbus with a wide base and a round top.
    float rise = env * (1.05 + 1.35 * cbAmt);
    // how strongly this azimuth's tower feeds an anvil: the same test the
    // plate makes upwind (anvilPlate). Where it does, the ceiling is the
    // plate's top — one level, not the tropopause's undulation, or the
    // column's flat top stood proud of the plate in places and sank under
    // it in others
    float feed = smoothstep(1.7, 2.3, rise) * ANVIL_AMOUNT;
    anvilTop = mix(anvilTop, ceilN, feed);
    // ── The tower's life ──
    // Where the thrust stood a while ago (CB_LAG) against where it stands
    // now says what stage this tower is at. Climbing, it is young: the
    // hard, crisp cauliflower of a towering cumulus, and the anvil comes
    // only once it reaches the tropopause (feed). Sinking, it is dying —
    // the updraft gone out of it — and its lobes slump and go soft as the
    // cloud glaciates and wastes away, while the anvil it fed is cut loose
    // (see anvilPlate). Read off the thrust before the erosion, as the
    // past is: a peak the erosion shaved would read as dying. And faded
    // out toward the thrust's cut, so it ends where the reading does
    // (read below, only where the tower is drawn)
    float decay = 0.0, growth = 0.0;
    // ── The base ──
    // A tower's base is flat: it is the condensation level, one height across
    // the whole cloud, and from tens of kilometres off it sits a few degrees
    // over the horizon. The middle of a tower is nearer than its flanks, so
    // the line bows up a little across it, and a bigger (nearer) tower's
    // stands higher. The same line the rain shafts hang from (see there, and
    // read off the same raw thrust), so a curtain starts where the cloud ends
    float baseY = 0.12 + 0.06 * smoothstep(0.6, 2.0, rise);
    // how far this azimuth's tower reaches (cbShape). Used for shading and
    // the companion forms' attachment height
    float towerTop = cbShape(cbReach(rise), ceilN);
    // ── Backlit ──
    // how far this tower stands between the eye and the sun. Squashed
    // vertically while the sun is low, so a tower over it is dark to the
    // top; a high sun lights the heads from above, and then only what
    // actually crowds the disc is
    // (a sky where no sun can light anything from behind is compiled
    // without any of it, the four below held at nothing — FEATURE.BACKLIT)
    float apart = sunApart(rd, sunDir, mix(0.35, 1.0, smoothstep(0.15, 0.60, sunEl)));
    float gateB = backGate(sunDir);
    float back = (1.0 - smoothstep(0.26, 0.60, apart)) * gateB;
    // ── Side-lit ──
    // Under a low sun the backlight does not stop at a third of a radian.
    // A tower thirty or forty degrees round from a setting sun still shows
    // the eye mostly its shaded side — the sun is behind it more than
    // beside it — and photographs of one are all contrast: the flank
    // toward the sun lit gold, the body a blue-violet shade, the lining
    // only along the sunward edge. Ending the backlight where it ended for
    // a small cloud left that band to the front-lit shading, its face and
    // shade both half-lit, and then to the bright air: a flat pale
    // lavender, neither one thing nor the other. So the tower's own
    // backlight (backT) reaches on round to the sun's side while the
    // sun is low, and as it goes round (side) its lining narrows to the
    // sunward edge and the sunward flank takes the sun — all of the face
    // by the time the sun is square to one side, where the front-lit
    // shading takes over. A high sun lights the heads from above, and
    // keeps the narrow reach. The anvil's plate and the cap have no flank
    // to turn to the sun, only ice that is thick or thin, and theirs
    // (backI) ends where the tower's flank has taken most of it
    float lowS = 1.0 - smoothstep(0.20, 0.55, sunEl);
    float backT = (1.0 - smoothstep(mix(0.26, 0.90, lowS), mix(0.60, 1.65, lowS), apart)) * gateB;
    float backI = (1.0 - smoothstep(mix(0.26, 0.42, lowS), mix(0.60, 1.10, lowS), apart)) * gateB;
    float side = smoothstep(0.24, 0.72, apart) * lowS;
    // the lining's color: the sun's own, run hot — at dusk past the orange
    // of the light itself toward gold, as anything blown out goes
    vec3 rimC = mix(cloudSun, vec3(1.0, 0.86, 0.58), 0.35 * sunsetF);

    // ── Competing turrets ──
    // One thrust per azimuth makes one hill per tower, and a hill read as a
    // height is a cone — or, where its top is broad, a plateau. A real
    // cumulonimbus is a cluster: a few turrets shouldering each other at
    // different heights, the tallest leading, over a body they share. So the
    // thrust only sets how high a turret may go, and a row of them
    // (turretRow) stands on a body half the thrust's height: a few to a
    // tower's span, the tallest where the thrust is.
    //
    // The heights are the thrust's with a quarter added: the noise used to
    // ride on the envelope with a bias that carried every tower's head that
    // much past it, and the lobes are laid on evenly now (see lobeLayer) —
    // without it a storm's smaller towers sank into their own skirts.
    //
    // ── Congestus skirt ──
    // A cumulonimbus does not stand alone on the horizon: it rises out of a
    // field of towering cumulus, the cells that have not made it yet, which
    // crowd its foot on either side. A second row of turrets, smaller and
    // closer together, stands on the same base line wherever the thrust is
    // near a tower's — the same mass read with a lower cut, so it reaches
    // out past the tower's flanks.
    //
    // Both rows are only read where a tower or its skirt can stand, and
    // never under the base, where there is nothing to draw.
    float topV = cbShape(cbReach(rise + 0.25), ceilN);
    float skirt = smoothstep(0.35, 0.47, mass);
    float skGain = 0.20 * (0.6 + 0.4 * cbAmt) * smoothstep(0.02, 0.20, cbAmt);
    float headY = topV * 0.5;
    float skTop = baseY + skirt * skGain * 0.3;
    // a radian of azimuth spans cosθ on screen, so the caps would come out
    // squeezed sideways the higher they stand — but taken at this pixel's
    // elevation it makes a turret's skyline change from one row to the next,
    // and a cap whose skyline drops as the rows climb leaves a gap under its
    // head. Taken at the head's own height instead
    float cosEl = sqrt(1.0 - min(topV * topV * 0.5, 0.5));
    float azT = azw;
    // height, with a quadratic term that tapers the tower as it climbs:
    // too strong, it pinches the upper half into a needle — a real tower's
    // head is still about half the base's width
    float hgt = ty + ty * ty * 0.6;
    // the cap the turrets' skyline is eased under (see the lobe stack)
    float capV = anvilTop + 0.01 + 0.05 * smoothstep(anvilTop, anvilTop + 0.25, topV);
    // ── Over the top ──
    // However the turrets fall, their skyline is eased under that cap (it
    // can overshoot it by no more than 0.005), and the skirt stands no higher
    // than its gain and the shoulders its turrets lean together with. What the
    // lobes lay on can lift the surface only where it is already near the
    // edge. So a ray well over both meets no cloud, and the turrets and the
    // whole lobe stack are skipped there — exactly: well over is where the
    // envelope has fallen far enough for nothing to show, nor the tower's
    // decay to be read, nor the glow round a backlit rim to reach (auraW:
    // the most of it there can be, at the envelope's own value — see aura)
    float auraW = back * exp(-sunAng * 3.0) * stand;
    float hiY = capV + 0.005;
    float skMax = baseY + skGain + 0.03;
    float overF = max(hiY + 0.6 * hiY * hiY - hgt, (skMax - ty) * 2.5 - 0.03);
    bool over = overF <= -0.15 && ty >= skMax && auraW * smoothstep(-0.90, -0.11, overF) <= 0.001;
    if (mass > 0.20 && ty > baseY - 0.03 && !over) {
      // A flank read at one azimuth all the way up rules a straight line up
      // the sky, so the rows are read at an azimuth that wanders a little
      // with height — a flank leans out and tucks in as it climbs — by a 2D
      // noise, which cannot step (the lobes' own bulges come later)
      float wob = (vnoise(cyl * 1.3 + vec2(7.1, u_evo * 0.20)) - 0.5) * 0.50
                + (vnoise(cyl * 3.1 + vec2(3.3, 1.9 - u_evo * 0.3)) - 0.5) * 0.50;
      // (only down the flanks: up at the heads a cap's skyline drops fast
      // to either side, and read at a wandering azimuth it rises and falls
      // from row to row — scraps of the head left hanging over gaps, and
      // where a turret stood clear of its neighbors, its head on a thin
      // neck: a finger poking up out of the crown. So it dies out well
      // below the heads)
      azT = azw + wob * 0.08 / (cosEl * cbS) * smoothstep(0.70, 0.40, ty / max(topV, 0.05));
      headY = max(turretRow(azT, TOWER_TURRETS, 1.0, cosEl, cbS), headY);
      skTop = max(baseY + turretRow(azT, SKIRT_TURRETS, 2.0, cosEl, cbS), skTop);
    }
    // ── Going, and coming ──
    // As the storm runs out (stand, see cbLive) its skyline sinks into the
    // base, the towers and their skirt alike, all of a piece: each turret
    // keeps its place and its shape, only lower, and the low remnant thins
    // away (the alpha, below) as the heads come down onto the base line —
    // all of it before the amount reaches the gate, so nothing is left
    // there to vanish. Rising, they climb out of it the same way
    headY = min(headY, mix(baseY, headY, stand));
    float skStood = skTop - baseY;
    skTop = min(skTop, mix(baseY, skTop, stand));
    // (and the shading reasons in the tower as it stands, sunk or not)
    float topL = min(topV, mix(baseY, topV, stand));

    // ── Anvil (incus) ──
    // A tower with nowhere left to go at the tropopause spreads out under it:
    // a thin, flat plate of ice, the tower's head blown downwind for two or
    // three times the tower's own width and only a little way upwind. Built
    // as a widening of the tower's own silhouette it came out a mushroom —
    // as thick as the head and as lumpy, the same both ways. It is a plate
    // of its own instead, laid on a level plane at the tropopause
    // (anvilPlate): a few degrees thick over its tower and thinner as it
    // spreads, flat on top, its far reaches a translucent veil of ice
    // drawn out in strands.
    vec3 anvCol = vec3(0.0);
    float anvA = 0.0, anvNear = 1.0;
#ifdef FEAT_CBVOL
    // (whether the plate was laid on here at all: see the crossfade, below)
    float anvSeen = 0.0;
#endif
    if (ANVIL_AMOUNT > 0.001 && u_anvilFed > 0.5 && rd.y > 0.0) {
      float hor = length(rd.xz);
      float tE = rd.y / max(hor, 1e-4);
      // The plate is measured in the towers' own size, so it stays theirs
      // however near the storm. From the middle distance their tops stand
      // on a ring of radius D0; from where it stands now, at the elevation
      // its scale puts them, which is a ring pS·cbS·D0 out — so in the
      // towers' measure the ring is cbS·D0 away and the plane 1/pS up
      float D0 = sqrt(1.0 - ceilN * ceilN) / ceilN;
      float elC = asin(ceilN) / cbS;
      float pS = cos(elC) / (sin(elC) * cbS * D0);
      float D = D0 * cbS;
      float th0 = 0.16;
      // how far downwind it reaches: about the ring's radius when mature,
      // which carries a plate from a tower upwind out over the eye
      float L = D0 * (0.50 + 0.75 * ANVIL_AMOUNT);
      // (nothing of it lies lower in the sky than its far end, read four
      // times as deep: see below)
      if (tE * pS * (D + 0.25 * (1.5 * L + 0.3 + 0.45 * D)) > 0.85) {
        vec2 hdir = rd.xz / max(hor, 1e-4);
        // the plane a little under the top, so the band's upper edge is
        // level with the tower's flattened crown; and not quite level. Its
        // edges seen side-on are the plume's near and far margins, and
        // there the plane's depth barely moves them on screen: whatever
        // the plate does in its own plane, a band seen that way came out
        // ruled. So the plane itself is ruffled, in the sky's own angles —
        // a lumpy margin along the band, as the real one's ice billows
        float und = (vnoise(vec2(azw * 9.0 * cbS, ty * 14.0) + 3.0) - 0.5) * 0.6
                  + (vnoise(vec2(azw * 23.0 * cbS, ty * 36.0) + 8.0) - 0.5) * 0.4;
        float rX = (0.90 + 0.07 * und) / (tE * pS);
        // Past the ring the plate is beyond its towers, and there the plane
        // is read four times as deep. Taken at its true depth, a plate
        // spreading away from the eye sank toward the horizon as fast as it
        // spread — half the height by the time it had gone a tower's
        // distance further — and hid behind the towers that fed it; the
        // towers stand at their angular size the way a distant one would,
        // and the plate behind them now keeps to it too: a level shelf at
        // their tops, widening as it goes. Toward the eye it is left alone,
        // so a plate blown this way still comes out overhead
        // (eased in over the first stretch past the ring: a sudden change
        // of scale there put a jog in the band's edges)
        float xD = max(rX - D, 0.0), wD = 0.3 * D;
        float rP = rX + 3.0 * (xD < wD ? xD * xD / (2.0 * wD) : xD - 0.5 * wD);
        vec2 X = hdir * rP;
        float fib = anvilFibre(X);
        float orphan;
        vec4 pl = anvilPlate(X, tE, D, 1.05 + 1.35 * cbAmt, L, th0, fib, cbS, orphan);
        if (pl.x > 0.002) {
          float sP = pl.y;
          float spread = smoothstep(0.30, 0.95, sP / L);
          // Over its tower the plate is the tower's head spread flat, and
          // still billows like it; out along the wind it is ice drawn into
          // strands. Both as how much of it lies across the ray
          float billow = fbm4(X * 5.5 + vec2(u_evo * 0.06, 0.0));
          // How much of the plate hangs over the eye: on the eye's side of
          // its towers (inside the ring), or running toward the eye from a
          // tower upwind — its underside in view, the eye looking up into
          // the plume rather than across it. Seen from under it a plate is
          // a few kilometres of ice spread over tens, and most of what is
          // overhead is its spreading reach: a veil the sky shows through,
          // drawn into strands. Taken as thick as its root, the whole of it
          // came out a flat grey ceiling over the frame. Side-on from afar
          // the eye looks along the plume, through all of it, and there it
          // keeps most of the weight it has
          float upw = dot(hdir, vec2(0.9889, 0.1483));
          float ovh = max(smoothstep(0.95 * D, 0.40 * D, rX),
                          smoothstep(0.25, 0.85, upw) * smoothstep(1.20 * D, 0.85 * D, rX));
          float dens = mix(0.85 + 0.40 * billow, (0.55 + 0.80 * fib) * (0.70 + 0.60 * billow), max(max(spread, orphan), 0.7 * ovh));
          // ice, and thin: where little of it lies across the ray the sky
          // shows through. The path through it is its thickness over the
          // sine of the elevation. And it thins faster than it narrows —
          // the ice that spreads is the same ice, over more sky — the more
          // so overhead
          float thick = pl.x * pl.z;
          float tau = 60.0 * th0 * thick * mix(1.0, thick, 0.6 + 0.4 * ovh) / max(rd.y, 0.15) * dens * mix(1.0, 0.30, ovh);
          // Side-on, the eye looks along the plume through all of it, and
          // read that way the whole band came out solid: one smooth grey
          // sash across the top of the frame. But a plate seen edge-on is
          // thick only through its middle; toward its upper and lower
          // margins the ray grazes it, and downwind the ice is drawn into
          // strands with sky between them. So, side-on, the depth the ray
          // crosses falls off toward the band's margins and comes and goes
          // with the fibres out along the plume. (Side-on is what the eye
          // gets low in the sky as well, whichever side of its towers the
          // plate lies: at forty degrees up a plate spreading this way is
          // still seen more across than from under)
          float sideA = max(1.0 - ovh, 1.0 - smoothstep(0.45, 0.95, rd.y));
          tau *= mix(1.0, (0.35 + 1.30 * fib) * (0.55 + 0.45 * billow), sideA * spread)
               * mix(1.0, smoothstep(0.0, 0.85, pl.x), sideA);
          // (and its margins fade out over the last of its thickness, or
          // the plate's sides come out cut from card)
          anvA = (1.0 - exp(-tau)) * smoothstep(0.0, mix(0.30, 0.55, sideA), pl.x) * smoothstep(0.0, 0.08, rd.y);
          // Past the ring the plate runs on away from the eye, beyond the
          // towers — tens of kilometres off, read four times as deep as it
          // is (above), and that depth is what it should look: thinner and
          // further into the air the further it runs. A plume spreading
          // away behind its tower is a faint shelf over it, not a grey bar
          float beyond = smoothstep(D, D + 1.5 * L, rP);
          anvA *= 1.0 - 0.55 * beyond;
          // which face: the underside — most of what is seen of a plate
          // overhead, and the lower part of the band seen side-on — or the
          // near edge, the band's top: only what lies nearer than the
          // plume's middle, where a ray comes in through the plate's side
          // (side-on the two meet at a crease along the band, not in a grey
          // gradient down it: a bright edge over a flat dark underside)
          float under = smoothstep(mix(-0.45, -0.20, sideA), mix(0.25, 0.10, sideA), pl.w);
          float thin = 1.0 - smoothstep(0.15, 0.70, thick);

          // ── The anvil's light ──
          // The plate is at 10–12 km, the tower's crowns at a few: lit by
          // the same light (cloudLight), but at its own height, so it keeps
          // the sun for minutes after the tower has lost it — the orange or
          // pink plate over a grey tower of a summer sunset
          vec3 ambient, glow, sunL, shade, moon, leaden;
          float diffuse;
          cloudLight(dayF, nightM, sunsetF, cloudSun, 1.0, ambient, glow, sunL, shade, moon, leaden, diffuse);
          float gainA = mix(1.0, 0.82, dayF);
          float lz = -dot(sunDir.xz, hdir);
          // the near edge: a wall facing the eye, lit like a crown
          vec3 edgeC = (ambient + glow + sunL * (0.38 + 0.08 * smoothstep(-0.6, 0.6, lz)) + moon * 0.7) * gainA;
          // Side-on, the edge is the plate's billowing upper margin, turned
          // up toward the sun: the brightest of it is the ice the sun falls
          // on square, which a sun above the plate's level does. The
          // billows say which parts stand up into it
          edgeC += sunL * sideA * smoothstep(-0.05, 0.35, sunDir.y) * (0.10 + 0.30 * billow) * gainA;
          // the underside faces the ground, and sees only the sky's light
          // round the horizon and what comes up off the ground and the
          // clouds below: a grey under a white edge. Thin, the light
          // through it from above brightens it — the ice is translucent.
          // And a sun near or under the horizon (as the plate sees it,
          // from 10 km) shines up under it: the underside of a sunset anvil
          // (side-on, flat and in its own shadow: darker under a bright edge)
          vec3 underC = (mix(ambient + glow, shade, mix(0.55, 0.72, sideA)) + moon * 0.3) * gainA;
          // (thin as the ray finds it, fibre by fibre, so the underside is
          // streaked light and dark rather than one even grey)
          underC = mix(underC, edgeC * 0.92, max(thin, exp(-tau * 0.35)) * mix(0.60, 0.40, sideA));
          // and thin ice toward the sun carries its light on through it, so
          // the plate is brighter on the side the sun is on
          underC += sunL * exp(-tau * 0.5) * smoothstep(-0.1, 0.8, -lz) * 0.30 * gainA;
          float lowSun = smoothstep(0.16, -0.02, sunEl);
          underC += sunL * lowSun * 0.30;

          // ── Mammatus ──
          // Under the downwind spread of a mature anvil the cold air sinking
          // out of it bulges the underside down into pouches, a field of
          // them hanging side by side. Round domes on the underside
          // (blobPack, read on the plate's plane), each lit from below and
          // beside: bright where it bulges lowest, dark up in the necks
          // between, and the flank toward a low sun glowing in its light —
          // the orange pouches of a sunset storm.
          //
          // Each a dome hanging on its own: a sparse pack, so the pouches
          // stand apart in a net of the plate's own underside. Packed close
          // the gaps between them were what showed — isolated, and dark: a
          // field of spots, not of bulges
          // (a plate cut loose has no sinking air left under it to hang them)
          float mam = smoothstep(0.55, 0.85, ANVIL_AMOUNT) * (1.0 - orphan)
                    * smoothstep(0.12, 0.35, sP / L) * (1.0 - smoothstep(0.75, 1.0, sP / L))
                    * smoothstep(0.15, 0.40, thick) * under;
          if (mam > 0.001) {
            // (how far each bulges is read off the pack's sum, which falls
            // away smoothly between its spheres: read off the top dome's
            // height the necks came out as a net of cracks, a tortoise shell)
            vec4 pk = blobPack(X * 8.0 + vec2(u_evo * 0.05, 31.0), 0.60);
            // how far down the pouch hangs here: for a lone sphere the sum
            // is the square of 1 − d²/r², and the dome's height its root;
            // the pouch's bottom faces the eye and the ground's light, its
            // sides curve up into the plate's shade
            float bulge = sqrt(sqrt(clamp(pk.x, 0.0, 1.0)));
            vec3 nP = vec3(pk.y * 0.7, -sqrt(max(1.0 - 0.49 * dot(pk.yz, pk.yz), 0.0)), pk.z * 0.7);
            float sunP = (max(dot(nP, sunDir), 0.0) + 0.35 * lowSun) * bulge;
            vec3 pouch = underC * mix(0.74, 1.18, bulge * bulge) + sunL * sunP * 0.55;
            // (in fields, not evenly over the whole underside)
            underC = mix(underC, pouch, mam * smoothstep(0.30, 0.55, billow));
          }
          anvCol = mix(edgeC, underC, under);
          // the billows and the fibres, as grain
          // (not over the pouches, which hang below the strands)
          anvCol *= mix(0.86 + 0.28 * billow, mix(0.90 + 0.20 * fib, 0.80 + 0.40 * fib, sideA), spread * (1.0 - 0.8 * mam));
          // Against the sun the plate is what the tower's rim is: where it
          // is thick, over its tower, the light has kilometres of ice to
          // cross and it goes dark; where it is thin — and most of it is —
          // it glows with the sun's light carried on forward through it.
          // Further round the sky than a small cloud's (backI), or round to
          // the side of a low sun the plate was a pale lit veil laid over a
          // tower gone dark
          float backA = backI;
          if (backA > 0.0) {
            float fwd = exp(-sunAng * 5.0);
            // (as dark as the tower's own heart where it is thick, over the
            // tower, so the two read as one silhouette)
            vec3 dark = (shade * mix(0.80, 0.55, smoothstep(0.30, 0.80, thick)) + moon * 0.3) * gainA;
            vec3 rimA = mix(cloudSun, vec3(1.0, 0.86, 0.58), 0.35 * sunsetF);
            // Thin as the eye sees it: how much ice the ray itself crosses,
            // not how thick the plate is there — a plate crossed near its
            // edge, or far out where it is a veil, lets the light through.
            // Thin ice in front of the sun glows, and goes on glowing well
            // into the depth at which it would hide a disc; only thick ice
            // goes dark. Read as a straight blend between the two (and
            // floored by the plate's own thinness), a plate of middling
            // depth over the tower's crown came out a half-lit grey-brown
            // band: neither the anvil's dark nor its lining
            float thinB = smoothstep(0.05, 0.55, exp(-tau * 0.35));
            // (round to the side the ice scatters less of the light on
            // toward the eye: the glow is fainter, and keeps to the thinnest
            // of it, or the plate laid a pale lit band across a tower gone
            // dark)
            thinB *= mix(1.0, thinB, side);
            vec3 bcol = mix(dark, rimA * (1.25 + 0.9 * fwd) * mix(1.0, 0.60, side), thinB * mix(0.65, 1.0, fwd));
            anvCol = mix(anvCol, bcol, backA);
            // and a dark veil is no veil: ice the light does not come through
            // stands as solid as the tower, and where it is too little to be
            // solid it is too little to darken the sky — a half-covering of
            // dark ice laid a grey film over the crown and its lining
            anvA *= mix(1.0, smoothstep(0.30, 0.80, anvA), (1.0 - thinB) * backA);
          }
          anvCol = mix(anvCol, leaden, gloom * 0.85);
          anvCol += flash * vec3(0.75, 0.80, 1.0) * 0.45;
          // the air in front of it, as for the tower — thin up there, so
          // the sky as it stands behind the plate will do for its color
          float airA = 1.0 - exp(-(0.35 + 0.40 * u_haze) * 0.12 * (1.0 + 2.0 * beyond) / max(rd.y, 0.02));
          anvCol = mix(anvCol, disp, airA);
          // What of it stands in front of the tower and what behind: the
          // plate past the ring is beyond the tower's head, and the head
          // covers it; this side of the ring it hangs over the head. And
          // right over the tower the head itself stands in front: the plate
          // comes out from behind its crown rather than lying on it like a lid
          anvNear = smoothstep(D + 0.03, D - 0.06, rX) * smoothstep(0.06, 0.40, abs(sP));
          // (and a plate needs a tower under it: as the towers sink it thins
          // away, gone before they are)
          anvA *= smoothstep(0.20, 0.80, stand);
#ifdef FEAT_CBVOL
          // The volumetric tower's crowns stand in front of all of it. The
          // near side is laid over the head for the 2D tower, which reaches
          // the plate's plane only where it feeds it, and there the plate
          // comes out from behind its crown (sP). The march's turrets are
          // eased under the same cap but round, wide, a dome on each and the
          // lobes on that, and they stand up into the band of the plate's
          // near edge all along the row, not only at the root: laid over
          // them, the plate's lower margin cut each one off flat half way up
          // its head under a translucent grey slab, ruled along the wind by
          // its fibres. A plate nearer the eye than the ring stands higher
          // in the sky than its towers' tops, at the plane's height, and
          // where it hangs overhead there is no tower in front of it — so
          // behind the turrets, all of it
          anvSeen = 1.0;
          OVERM(anvCol, anvA, MV_AZ(0.15));
          anvA = 0.0;
#else
          OVERM(anvCol, anvA * (1.0 - anvNear), MV_AZ(0.15));
#endif
        }
      }
    }

#ifdef FEAT_CBVOL
