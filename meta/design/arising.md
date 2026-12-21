# Arising · A compiler for subjective experience

[Phylomorph — The experience](experience.md) is the UX canon for all worlds and Arising studies.

Describe what an Eye can experience. A visual demand asks for the appearance
in a direction, over a footprint, given a world and time. A turn changes the
directions, a zoom changes the footprint, and a probe asks one question.
The fixed Eye lets us settle some questions of visibility once per landscape.
Each expression can specialize as soon as its own inputs are known.

## Eight design criteria

- **Radical simplicity.** Count concepts and moving parts. Remove each one we can do without.
- **Radical elegance.** Find the common operation in seemingly different phenomena.
- **Radical performance.** Eliminate unnecessary work before tuning what remains.
- **Radical expressive power.** Compose new experiences from existing operations.
- **Philosophical alignment.** Let phenomena arise relative to the observing Eye.
- **Artistic sovereignty.** Inference supplies editable defaults. An authored occurrence and an inferred one with identical values have identical semantics.
- **Radical beauty.** Judge the image, its composition, light, colour and motion alongside the timings.
- **Radical continuity.** Inspect turns, zoom, edits and transitions in motion. Preserve identity and quality throughout.

Keep descriptions independent of hardware. The evaluator derives dependencies,
support and precision needs. Execution supplies concrete representations and
their costs. A phenomenon may contribute by emitting, obscuring, attenuating
or transforming an appearance. The same phenomenon can have several useful
representations. Demand, perceptual contribution and measured reuse should
justify any retained result.

Try to express each extension with values, expressions, domains, demands,
contributions, representations and evaluation. These are design questions,
not seven new runtime types. Keep natural knowledge in libraries.

## Sequence of experiments

6. **The Invisible Mountain.** What can fixed-Eye visibility eliminate while preserving the familiar terrain? Measure error, memory and time together.
7. **The Unchanging World.** Can expression dependencies drive reuse and nested demand across the existing studies? Change light, snow paint, shape and view separately.
8. **The Painted World.** Compose alpenglow, mist, corona, sea foam, glitter and a luminous band. Test placement, modification and suppression through the same descriptions.
9. **The Living Meadow.** Preserve identity and aggregate appearance through continuous zoom into grass, flowers and stones.
10. **The Forest.** Test recursive forms from groves to individual leaves.
11. **The River.** Test relationships among banks, water, rocks, wakes and reflections.

Keep each study playable. Record counterexamples, controls and device evidence
before carrying a strategy into the next study.

## The Eye · field of view and viewing distance

**Navigation preference · 2026-12-20.** Shawn prefers rectilinear perspective
for everyday navigation, with zoom normally limited to Detail (5°) through Expansive.
The Eye retains its full range for experimentation.

A rectilinear (pinhole) camera matches a physical window when its field
across each axis is 2 atan(screen span / (2 × viewing distance)). Use the
visible viewport for the span. The angle covered by human peripheral vision
is a different quantity. Compressing a whole panorama into a phone makes
the edges conspicuous, especially in motion.

Illustrative full-screen estimates in degrees, with assumed viewing distances.
Actual display sizes, browser chrome and posture matter.

| Display | Distance | Horizontal | Vertical |
|---|---:|---:|---:|
| 6.1″ phone, portrait | 35 cm | 11° | 23° |
| Same phone, landscape | 35 cm | 23° | 11° |
| 14″ laptop | 55 cm | 31° | 19° |
| 16″ laptop | 55 cm | 35° | 22° |
| 27″ desktop | 65 cm | 49° | 29° |

[The Eye](https://phylomorph.healtoletgo.com/arising/?eye) uses the longer
viewport dimension. For rectilinear projection the short field is
2 atan(tan(long field / 2) × short side / long side). Rotation exchanges
the axes. Window approximates a phone at 23° for a coarse primary pointer
and a laptop at 32° otherwise. These are starting points without physical
calibration. Comfortable opens at 57° and Expansive tries 90°. Landfall
used a 50° cap. Choose the lens beside Zoom. Tap a named mark on the strip to use that
field with the chosen lens. Pinches and wheel zoom stay between Detail and
Expansive. The strip stops there too. Pull again past the stop to explore
the red range.

At 0° the whole frame samples the central direction. A pinhole approaches
a singularity at 180°, stereographic at 360°. Stop a degree short in each
case. Equidistant limits the diagonal to 359° so the corners stay inside
the antipode. Canvas limits longitude to 360° and latitude to 180°.
The latter two limits depend on aspect ratio and round down to whole
degrees. Switching lenses or resizing can narrow the field. At extreme
angles expect stretching. Compare pans, tilts and pinch gestures with
the same landscape, clock and screen geometry.
