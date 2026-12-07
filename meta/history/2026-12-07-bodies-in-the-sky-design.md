# Design 14: celestial bodies (reviewed by orin, changes applied) (the moon as a lit sphere, phases, eclipses)

Builds on the light-and-air design (v5, same folder). Shawn, 2026-12-07: the moon should be a sphere with the real moon's surface, shaded by the real sun so it shows its phases. It needs a control for its place in its orbit, and enough controls to reconstruct at least a solar eclipse. Lunar too if possible. Drawn discs at 3 degrees (done, 4487700).

## Today
- The sun is a direction on one great circle, set by the Sun slider (`sunWay(phase)`).
- The moon is exactly opposite the sun, a flat disc 1/400,000 as bright: a full moon every night.
  - In a correct model that would be a total lunar eclipse every night, since opposite the sun is inside the Earth's
    shadow.
- The air already has a spherical Earth (6,371 km). Only the land is a flat 20 km patch on it.

## The design
**One idea:** the sky holds **bodies**: the sun, the moon and the Earth. Each is a sphere seen from the eye as a direction
and an angular radius.
- The sun gives light.
- The moon and the Earth only reflect it.

**One rule:** the light a body gives or reflects at a point is its radiance times **the share of its disc visible from
that point**. Whatever stands in front of the disc lowers the share: the land (the horizon map), the moon in front of the
sun, the Earth in front of the sun as seen from the moon.

So sunset behind a ridge, a solar eclipse and a lunar eclipse are one rule, with no eclipse code.

1. **Places.** Every body moves on its circle. Sun and moon stay directions (infinitely far): the moon's parallax across
   the land is 0.003 degrees.
   - **Sun** slider (as now): the sun's place in its day.
   - **Moon** slider: the moon's age, 0 to 29.5 days since new. Its direction is the sun's arc run back by its
     elongation, 12.2 degrees per day, so it rises later each day.
   - **Node** slider: where the moon's path crosses the sun's. The moon's path is tilted 5.1 degrees to the sun's, so its
     latitude is 5.1° · sin(the angle from the node). With the node at the new moon, a new moon covers the sun; with it at
     the full moon, the full moon passes through the Earth's shadow.
2. **The moon's surface.**
   - Its disc is drawn as a sphere: each pixel gets the sphere's normal, and the sun's direction gives its light.
   - Lommel–Seeliger reflectance (the moon's real law: a full moon looks flat, not shaded like a ball).
   - Albedo from the real moon: a NASA public-domain map (CGI Moon Kit / LROC, 1024×512), near side toward Earth, credited
     in ASSETS.md.
   - The dark side gets earthshine: the Earth's reflected light, about 1e-4 of the sun's light at its full, scaled by the
     Earth's phase seen from the moon. It is the ashen glow on a crescent.
3. **The moon's light** on the land and in the air is its full-moon amount times its phase law. This replaces "always
   full, opposite".
   - Nights without a moon are lit only by starlight and the air's faint glow. The bounded exposure keeps them above 0.
   - The starlight and air glow therefore come back as a real (small) sky radiance.
4. **Eclipses, from the rule.**
   - *Solar:* the share of the sun's disc the moon leaves uncovered scales the sun's light everywhere: on the land, in the
     air's single scattering, and in the sky tables. At totality the sky falls to twilight and the stars show. A faint
     corona is drawn only while the sun's share is 0.
   - *Lunar:* a point on the moon inside the Earth's shadow sees the sun only through the ring of the Earth's air, so its
     light is the sun's × the air's transmittance at grazing, both ways (the transmittance table already has it). That
     turns it red. The umbra is 0.70° in radius and the penumbra 1.25° at the moon's distance. The moon's distance
     (384,400 km) is used only for this.
5. **Drawn size.**
   - Discs are drawn magnified about their own centres, by k = drawn / true (3° / 0.53°).
   - Overlaps between discs are drawn in the same magnified frame (separation × k). So the picture and the light agree on
     *when* an eclipse happens, while the light uses true sizes.
   - The magnification applies only to drawing, as the compression does.
6. **Overview.** The moon marker is the same lit sphere at marker size. Space and the overview get no corona.

## Not in this design
- Latitude and season for the sun's path (a tilted daily circle). It would add a Day-of-year and a Latitude control
  later.
- Refraction near the horizon (the flattened setting sun).
- The moon's libration.

## Language check
- **Words:**
  - **body** (the astronomy domain word): the sun, moon or Earth, a sphere in the sky. It replaces "source" for the sun
    and moon in v5; "key" stays the role of the brightest body lighting the land.
  - **Moon** (slider): the moon's age in days.
  - **Node** (slider; the astronomy word): where the moon's path crosses the sun's.
  - **share of its disc**: one meaning, "visible fraction", and it extends v5's visible(p, source) to visible(p, body).
- **Kinds:** body, with every verb for every body: placed on a circle, drawn as a lit sphere (the sun as an emitting one),
  occluding, and occluded.
- **Kernel:** light at p = Σ bodies (radiance × visible share from p). Sunset, ridge shadows and both eclipses reduce to
  it, and no eclipse kind is added.
- **Second paths:** the drawn size (×k) against the true size. Drawing alone uses k, overlaps included; the light uses the
  true size.
- **Holes:**
  - The Earth is a body for occlusion and for earthshine, but it is not drawn from the eye; it is the ground. That is
    stated, not a hole.
  - The corona is a drawn-only term, kept with the grade.

## Changes after orin's review (2026-12-07, verdict ACCRETING close to KERNEL)
- **Word:** "body" is taken (the person's body, in 19 files). It becomes **celestial body** (code `CelestialBody`), which
  replaces v5's "source". The key stays the role.
- **One record:** a celestial body is (direction, angular radius, radiance, albedo), with one set of verbs: place, draw,
  visible. Stated holes:
  - the Earth is not drawn from the eye (it is the ground);
  - the moon does not emit;
  - the sun is not lit.
- **visible(p, body) returns a colour (an RGB share).** The lunar eclipse is no longer a special case: from a point on the
  moon, the Earth occludes the sun, and the part of the sun seen through the ring of the Earth's air comes through
  coloured by the air's grazing transmittance. A solar eclipse gives a grey share, a lunar one a red share. There is one
  rule.
- **Controls:** Sun (time of day), **Moon age** (days since new), **Moon latitude** (degrees above or below the sun's
  path, ±5.1; 0 lets an eclipse happen). Node is cut: age and latitude are the smallest set that reconstructs an eclipse.
  Labels give units.
- **Corona:** cut.
- **Magnification:** one named constant (the drawn / true size, k), applied in one place.
- **Overlap rule:** the light uses true sizes and true separations; the picture draws overlaps at separation × k about the
  bodies' centres. So both agree on when an eclipse happens. A test covers a separation between the true and the drawn
  radius.

## Moonlight is symbolic (Shawn, 2026-12-07)
The night is always viewable. The moon is always the night's key light and lights the land; its phase changes the night
only a little.
- **At night the key is the moon's light.** It comes from the moon's direction when the moon is up. When the moon is
  below the horizon (around new moon, it is down at night), it comes from high in the sky on the moon's side, so the land
  is still lit and shaded. A night is never lit by the sky's light alone.
- **The phase sets the night's level,** a stated departure from physics. The full moon gives the night's brightest
  level. The new moon gives a level a fixed number of stops lower (start with 1 stop: noticeably darker, never
  unreadable). The levels in between follow the lit fraction.
- **Where it lives:** the eye's bounded exposure (NIGHT_STOPS) plus one more taste number, the phase's range in stops,
  kept with the grade. The air and the moon's own disc stay physical; only the eye's level at night is symbolic.
