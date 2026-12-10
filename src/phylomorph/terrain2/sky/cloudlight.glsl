// ── The light the clouds are lit by ──
// Every cloud — the plane layers through cloudColor, and the cumulonimbus with
// its own lobe shading — takes its palette from these, so an hour, an overcast
// or a storm reaches them all through one door and two clouds side by side
// can never disagree about the color of the light. (The tower used to carry a
// hand-authored palette of its own, and read as a cream or a blue-grey mass
// against the cotton beside it.) Display-encoded, like the palette they feed.
//   ambient  the sky's own light on every face — all there is at night
//   glow     the afterglow on top of it: the pink of magic hour
//   sun      direct sunlight on top of both, already scaled by how much there is
//   shade    what reaches a face thick enough that only sky light gets in
//   moon     the faint silver on a night cloud
//   leaden   where severe weather drags everything
//   diffuse  0..1 how much of the sun the overcast has taken away
void cloudLight(float dayF, float nightF, float sunsetF, vec3 cloudSun, float alt,
                out vec3 ambient, out vec3 glow, out vec3 sun, out vec3 shade,
                out vec3 moon, out vec3 leaden, out float diffuse) {
  // under full overcast there's no direct sunlight, only diffuse light
  diffuse = smoothstep(0.55, 0.95, u_cover);
  // Whether the sun still reaches this layer: a cloud at 10 km is lit until
  // the sun is three degrees under, one at 1 km loses it as the sun touches
  // the horizon. That order — the low deck going grey while the high clouds
  // still burn — is most of what a sunset's clouds look like
  float sunEl = sin(u_sun.x);
  float sunUp = smoothstep(-0.035 - 0.07 * alt, 0.015 - 0.015 * alt, sunEl);
  ambient = mix(vec3(0.035, 0.045, 0.07), vec3(0.68, 0.73, 0.82), dayF);
  // the afterglow: a pink on the clouds once their direct sun has gone
  glow = vec3(0.30, 0.17, 0.13) * sunsetF * (1.0 - dayF) * (1.0 - sunUp * 0.7);
  // direct sun on the lit face, strongest and reddest at the horizon
  sun = cloudSun * max(dayF, sunsetF * 0.9) * sunUp;
  // not a flat grey: a blue-tinted shadow color (ambient light from the sky)
  shade = (ambient + glow) * vec3(0.50, 0.54, 0.64) + vec3(0.02, 0.03, 0.05);
  moon = vec3(0.10, 0.12, 0.18) * nightF;
  leaden = vec3(0.09, 0.10, 0.12) + vec3(0.10) * dayF;
}

// The moon's light carried on forward through a thin cloud in front of it,
// and the corona that light is colored with: set per pixel in main, before
// the cloud layers, from how far this ray is from the moon
float g_moonFwd = 0.0;
vec3 g_corona = vec3(1.0);
// and the sun's: how much of its light a thin water cloud this far from it
// sends on forward, the corona round it, and how far out from its limb this
// ray is, for the iridescence the cloud's own edges pick out
float g_sunFwd = 0.0;
vec3 g_sunCorona = vec3(1.0);
float g_sunLimb = 1.0;

// The corona: light diffracted round the moon by a water cloud's droplets —
// a bluish-white aureole, a red-brown ring a couple of degrees out, then
// fainter blue-green and red again, fading as it goes. Its size goes with
// the droplets; this is a middling one. Ice clouds give a halo instead
vec3 corona(float a) {
  float d = a * 57.2958;
  vec3 c = vec3(0.86, 0.92, 1.0);
  c = mix(c, vec3(1.10, 0.55, 0.32), smoothstep(1.3, 2.2, d) * (1.0 - smoothstep(2.6, 3.4, d)));
  c = mix(c, vec3(0.50, 0.95, 0.95), smoothstep(2.8, 3.5, d) * (1.0 - smoothstep(3.8, 4.4, d)));
  c = mix(c, vec3(1.05, 0.50, 0.60), smoothstep(4.0, 4.6, d) * (1.0 - smoothstep(5.0, 5.8, d)));
  return mix(vec3(1.0), c, exp(-d / 6.0));
}

// A small cloud drawn over the cumulonimbus (mask, tower and back are the
// tower's cbMask, cbCol and cbBack). Lit as if the tower were not there, a
// fragment over a tower dark against the sun came out a light chip pasted on
// it. But a cloud in front of a backlit tower is in the tower's shadow, and
// lit from behind like it: nearly the tower's own tone, a glow only at its
// thinnest margin. In front of a lit tower it is lit by the same sun, under
// less air, and differs from the mass behind it far less than from the sky
//   thin  how thin the cloud is here, 1 at its margin
//   glow  the lining's color
#ifdef FEAT_CB
vec3 overTower(vec3 c, float thin, float mask, vec3 tower, float back, vec3 glow) {
  vec3 b = mix(tower * 0.92, glow, thin * thin * 0.40);
  c = mix(c, b, mask * back);
  return mix(c, tower, mask * (1.0 - back) * 0.35);
}
#endif

// cloud color (lighting shared by every plane layer)
vec3 cloudColor(float den, float lit, float thick, float dayF, float nightF, float sunsetF,
                float flash, float gloom, float darkMul, vec3 cloudSun, float alt) {
  vec3 ambient, glow, sun, shade, moon, leaden;
  float diffuse;
  cloudLight(dayF, nightF, sunsetF, cloudSun, alt, ambient, glow, sun, shade, moon, leaden, diffuse);
  // under overcast, weaken the lit/shadow contrast, the base shadow, and the
  // silver lining together
  float litE = lit * (1.0 - diffuse * 0.75);
  // the lit face
  vec3 c = ambient + glow + sun * (0.42 + 0.45 * litE);
  // shadow from thickness: sink smoothly into the shade as thickness increases
  float sh = thick * (0.62 - diffuse * 0.28) * darkMul;
  sh *= 0.75 + 0.25 * (1.0 - litE);   // the sun-facing side has a shallower shadow
  c = mix(c, shade, clamp(sh, 0.0, 0.85));
  // night: a faint glow from moonlight
  c += moon * (0.3 + 0.4 * litE);
  // and near the moon, a thin cloud lit through from behind: the moon turns
  // the cloud in front of it into a lamp, bright at its thin edges while
  // the thick cores stand dark against it — colored by the corona on a
  // water cloud, plain on an ice one (alt 1)
  // (each compiled only into the variants with a light there to carry —
  // see FEATURE.MOONLIT and FEATURE.IRIDESCENCE)
  float through = (1.0 - clamp(thick, 0.0, 1.0) * 0.85) * (1.0 - den * 0.45);
  c += vec3(0.80, 0.84, 0.92) * mix(g_corona, vec3(1.0), alt) * g_moonFwd * through;
  // and near the sun, iridescence: the same diffraction by the droplets,
  // but where the moon's corona is rings round the moon, the sun's shows as
  // pastel pinks and greens laid along a thin cloud's edges. The droplets at
  // a cloud's margin are small and freshly made, and smaller droplets throw
  // the colors wider, so the band a patch shows follows how thin it is more
  // than how far it is from the sun. Strongest on a mid-level water cloud,
  // weaker on a low one, none on ice (alt 1), which gives a halo instead.
  // Kept modest: what makes it vivid in a photograph is the sun hidden
  // behind a roof, and here the sun is in the frame
  float iriW = clamp(min(0.6 + 0.8 * alt, 2.0 - 2.0 * alt), 0.0, 1.0);
  float sunFwd = g_sunFwd * iriW * (1.0 - gloom);
  if (sunFwd > 0.0) {
    // a fringe: neither the clear sky nor the cloud's thick core
    float fringe = smoothstep(0.04, 0.30, den) * (1.0 - smoothstep(0.55, 0.95, den))
                 * (1.0 - clamp(thick, 0.0, 1.0) * 0.6);
    // the lookup angle swings with the density, back and forth through the
    // corona's colored rings rather than wrapping, so no band ends in a seam
    float phase = g_sunLimb * 1.5 + (1.0 - den) * 3.4 + thick * 0.8;
    float dEff = 1.5 + 4.2 * abs(fract(phase) * 2.0 - 1.0);
    vec3 iri = corona(dEff / 57.2958);
    // right by the sun, the corona's own rings round it
    iri = mix(g_sunCorona, iri, smoothstep(0.015, 0.05, g_sunLimb));
    // and the cloud there is lit through from behind, as bright as the
    // display goes: so the color goes in as a mix toward a bright pastel,
    // not as light added on top, which only clips back to white. The
    // corona's colors are already faded at these angles; the departure from
    // white is drawn out again, normalized to keep the brightness
    vec3 tint = iri / max(dot(iri, vec3(0.30, 0.59, 0.11)), 0.1);
    tint = max(mix(vec3(1.0), tint, 2.2), 0.0);
    float amt = clamp(sunFwd * fringe * through * 1.7, 0.0, 0.85);
    c = mix(c, cloudSun * 0.94 * tint, amt);
  }
  // silver lining (the edge glows on the sun side — only with direct light)
  float rim = den * (1.0 - den) * 4.0 * max(litE, 0.0) * (1.0 - diffuse);
  c += cloudSun * rim * 0.35 * max(dayF, sunsetF * 0.5);
  // severe-weather clouds: a torn, leaden grey
  c = mix(c, leaden, gloom * 0.85);
  // lightning flickers inside the cloud
  c += flash * vec3(0.75, 0.8, 1.0) * (0.35 + den * 0.65);
  return c;
}
