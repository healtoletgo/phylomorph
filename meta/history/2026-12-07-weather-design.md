# Design 15: weather, the clouds and the air's mood (reviewed by orin, changes applied)

Builds on light-and-air v5 (one world in real metres; Hillaire air; horizon map; one radiance buffer, bounded exposure) and
on design 14 (celestial bodies). Prior art is summarised at the end.

Shawn, 2026-12-07:
- clouds that drift, shade the land, and are lit by the sun;
- many kinds from a handful of parameters plus randomness;
- more beautiful sunrises and sunsets;
- stars hidden by clouds;
- haze and the air itself varying, so the sky is always different;
- extremely cheap: real time on a phone.

## The idea
**A day's weather is one number.** Following "one number per procedural thing", the day's number gives a sub-stream per
part:
- the cloud layers' parameters;
- the wind;
- the air's dust and humidity.

Light, air and time never change the weather's shape. With the moon's age, every sky is different.

**Clouds are thin layers at real heights in the one world.** A ray from the eye meets each layer's plane at a real point.
The cloud is a density there, and the same density answers every question:
- how much of the sky behind it shows (stars, sun's disc, air);
- how it is lit;
- what shadow it casts on the land.

No volume march.

## Parts
1. **Layers.** Two cloud layers, with zero, one or any number allowed by the form:
   - a low one at about 1.5 km (cumulus, stratocumulus, stratus);
   - a high one at about 7 km (cirrus, altocumulus, mackerel sky).
   
   Each layer has:
   - `height` in metres;
   - `coverage` 0..1: the noise threshold, from a few clouds to overcast;
   - `form` 0..1: one continuous shape axis, stratus (flat, stretched) → cumulus (puffy cells) → altocumulus/mackerel
     (small cells). It sets the noise's scale, stretch and sharpness. It is a value, never a kind;
   - `density`: thickness, so dark bases, how much light gets through, shadow strength;
   - its own share of the `wind` (layers at different heights drift at different speeds and directions).
   
   The noise is one tileable 256² texture (built once). Each layer offsets it by its own sub-stream of the day's number.
   iq's trick: each octave drifts at its own speed, so clouds change shape as they move.
2. **Lighting**, in the sky pass and in radiance:
   - **Direct:** the sun (or moon) colour at the cloud's height from the transmittance table, times exp(−density
     along 2 taps toward the sun in the plane). This gives dark bases, bright edges and red undersides at sunset.
   - **Silver lining:** a forward lobe (Henyey–Greenstein) near the sun.
   - **Ambient:** the sky's irradiance at the cloud's height.
   - **The air in front:** the air between the eye and the layer, from the Hillaire tables (aerial perspective at the
     layer's distance).
   - **What is behind:** T_cloud = exp(−τ·density) multiplies the sky, the stars and the discs behind it. Stars hide
     behind clouds with no rule.
3. **Shadows on the land and in the air.** For a real point, intersect the ray toward each body with the low layer, then
   read its density. T_cloud multiplies that body's visible share (design 14's visible(p, body)). Cloud shadows thus
   compose with ridge shadows and eclipses in the one rule. The air samples use it too, which gives shafts of light
   through gaps at sunset. A cloud's distance sets a mip bias for a soft edge. Cost: 1 tap per land pixel.
4. **The air's mood.** `dust` (already a word in the air: Mie amount) and `humidity` (Mie amount and a thin haze near the
   ground). They come from the day's number and change the Hillaire tables, which are rebuilt only when the day changes.
5. **Cost.** About 8 texture taps per sky pixel for two layers, computed at half resolution and scaled up; 1 tap per land
   pixel. The budget is under 1 ms on a phone. The page's frame-cost tool (`npm run cost`) measures it.
6. **Controls.**
   - **Day**: the day's number, stepping to another day, as a number field with ‹ ›.
   - **Clouds**: one slider overriding the day's coverage, for looking.
   
   The rest are the day's. Time moves the wind's drift with the Sun slider.

## Not in this design
- Towering cumulonimbus and true parallax inside clouds; that would need a volume march (Nubis, Frostbite), 2–6 ms on a
  phone.
- Rain and fog banks.
- Clouds lit by the land (the city glow).

## Language check
- **Words:**
  - **weather**: the day's conditions;
  - **Day** (control): the day's number;
  - **cloud layer** (one form; any number of layers);
  - `height`, `coverage`, `form`, `density`;
  - **wind**: reused from design 13, where it was named but not built;
  - **dust**: reused from the air;
  - **humidity**: new.
  
  Check `form` against existing uses, `density` against the ink's, and Day against the Sun and Moon controls.
- **Kinds:** cloud layer, with every verb: placed (height), drawn, occluding (visible share), lit, and drifting.
- **Kernel:** clouds reduce to a density on a real plane. Light, occlusion and shadow all reduce to design 14's
  visible(p, body) times T_cloud. No cloud-only lighting path.
- **Second paths:** the old painted haze cue is already off where the air exists; humidity must not bring it back.
- **Holes:** clouds are not lit by the moon's phase until design 14 lands; they read the key.

## Prior art (Sonnet research, 2026-12-07; links unverified beyond search snippets)
- iq, dynamic clouds: https://iquilezles.org/articles/dynclouds.
- Schneider, Nubis (Horizon Zero Dawn, 2015; Nubis Cubed, 2023): the weather map and the type-to-height profile. That is
  the parameterisation used here, without the march.
- Hillaire, Frostbite sky and clouds (2016): cloud lighting from the atmosphere's tables, and the ambient.
- Takram three-clouds: aerial perspective onto clouds by mean depth.

## Changes after orin's review (2026-12-07, verdict ACCRETING close to KERNEL)
- **`form` → `shape`.** `form` is the kernel's word for a thing (design.html). Shape stays one continuous axis, never a
  kind.
- **The control is Weather**, not Day: a number field with ‹ ›, like the others. It is the day's **number** (the
  established word; no "seed").
- **Layers are a list of any length.** The low layer (1.5 km) and the high one (7 km) are only the default data.
- **One density function**, `cloudAt(p)`. It gives a real point's cloud density, summed over the layers at their wind
  offsets for the time. The sky pass (what is drawn, its light, what it hides) and the land and air (shadows, through
  visible(p, body)) all call it; there is no second copy of the layers.
- **One aerial-perspective lookup**, the same Hillaire function, for the air in front of a cloud and in front of the land.
- **Humidity is cut.** `dust` alone carries the air's mood (the Mie amount), set by the day's number. The day's number sets
  only dust and the layers.
- **The Clouds slider** replaces the day's coverage on every layer while it is moved off its "the day's" position.
- **Wind** is a real velocity in metres per second. nature.ts has a `wind` that means a gust in px: that is a second
  meaning, logged to be unified (one wind, real, read by the stems too, as design 13 R6 intended), not left as it is.

## Round 2 (Shawn, 2026-12-07): natural, not mechanical
Shawn likes the clouds. Two layers moving independently is good, but:
- they look regular and mechanical;
- two similar layers moving in near-opposite directions right above each other doesn't read right.

The layers must be clearly different, or there must be one.

- **The weather number decides how many layers there are** (zero, one or two) and what each is like. Two layers come
  only when they are clearly different in kind:
  - low: big, fluffy, irregular cumulus, or flat stratocumulus;
  - high: thin wispy cirrus streaks, or small fine mackerel cells, much fainter.
- **Wind as in nature.** It is faster aloft: the high layer moves about 2–4× the low one. The high wind's direction
  differs from the low one's by at most about 45°, never opposite. Drift is slow enough to read as weather, not as
  scrolling.
- **Not mechanical:**
  - no visible repeat of the tile;
  - a large-scale coverage that varies across the sky (clear patches and banks);
  - cells that vary in size;
  - domain warp so the edges billow and tear;
  - per-octave drift that changes shape over time, without one rigid slide.
- The other open items from round 1 are included:
  - the clouds near the sun gold and orange;
  - soft high cells, not hard flecks;
  - the ambient from the sky at the cloud's height;
  - weather numbers that give distinct skies;
  - earthshine at a faint ashen level;
  - the sky's cloud term at half resolution.
