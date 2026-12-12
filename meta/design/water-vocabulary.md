# The water lab: a vocabulary of water phenomena (design, 2026-12-12)

Shawn rejected the shallow-water simulation. Water becomes a composable language of phenomena, built and judged in a lab: the study page `water-study`, rewritten.

## The lab
- One fixed riverbed, about 60 m long and 20 m wide, under 1 to 2 m of water. The bed has two or three rounded grey rocks.
- Neutral grey banks, and a sky with a few soft clouds.
- An excellent reflective water material: Fresnel, the sky and the banks reflected exactly (raymarched against the lab's analytic banks and rocks), and refraction to the bed where it is shallow.
- A fixed camera on the bank, with one control for the viewing angle (pitch) and one for height.
- Nothing else: no vegetation, no foam.
- It runs on the phone.

## The four layers, kept apart
1. **Flow field** u(x, t): where the water goes. It is a sum of potential-flow primitives, so it is real superposition.
2. **Surface relief** h(x, t): the big shape. Each feature adds its own; relief is not derived from u.
3. **Detail:** fine ripples and ribbons carried along u (flow noise, two-phase). Their strength and stretch come from u's own strain and convergence, so they need no separate word. Ribbons form along shear and convergence, and the surface goes smooth where the flow accelerates.
4. **Optics:** reflection, refraction and depth, read from h and the detail.

## Kernel: a river is a list of features over a base current
The kinds of feature, each with a place (x along the river, y across, metres), a size (m), a strength, and a direction where it has one:
- `current`: a stream of water with a path, a width and a speed. The base flow is one current. Two side by side make a shear seam, two meeting make a convergence.
  - Flow: along the path. Relief: none.
- `vortex`: a circulation (signed) with a core radius.
  - Flow: rotation. Relief: a dip at the centre (Rankine), with spiral detail.
- `source`: a signed rate. Positive wells up (a boil: a mound spreading outward); negative draws in (convergence, a scar).
  - Flow: divergence. Relief: a mound or a hollow.
- `wave`: a wavelength, a height, a crest direction and a phase speed over the ground. Phase speed 0 is a standing wave: the water runs through a crest that stays put.
  - Flow: none of its own. Relief: the crests.
- `step`: a change in the surface level across a line or a V, with a drop (signed) and a width.
  - A drop is a chute or tongue: the flow accelerates, the surface is smooth.
  - A rise is a hydraulic jump.
  - Flow: acceleration or deceleration. Relief: the ramp.

## Forms (every kind takes all of them)
- `repeat`: a count, a spacing and a direction, with `alternate` flipping the sign of every other copy.
  - Examples: a wave train (repeated waves), a vortex street (repeated vortices, alternating), a riffle (many small standing waves).
- `drift`: the feature is carried by the flow at its place. A boil drifts while it spreads; vortices are shed downstream. Without drift, a feature stays put.
- `life`: a feature is born, grows, holds and dissolves over a period, with a seeded phase. Repeated with drift, this gives a stream of boils or a street being shed.
- `breathe`: a slow rhythm on the strength (period, depth), for example "a standing wave that breathes slowly".

## Derived phenomena (presets, not kinds)
Each of these is a composition of the kernel:
- glide; riffle; standing wave; wave train; hydraulic jump; tongue; pillow (a wave crest against a rock); chute; eddy (a vortex beside the main current, plus the shear seam); vortex; boil; shear seam; vortex street; convergence; divergence; surface scar (an elongated negative source that drifts); capillary waves (the detail alone).

## Lab controls
- A list of experiments: Shawn's eight, plus glide.
  1. One beautiful standing wave.
  2. One beautiful whirlpool.
  3. One beautiful upwelling boil.
  4. Two interacting currents.
  5. A train of large glassy waves.
  6. A smooth accelerating chute.
  7. Turbulence stretched into long ribbons.
  8. Transitions from smooth to disturbed water.
- Each experiment's main parameters as sliders.
- The camera's angle and height.
- Pause.
- The address holds the experiment and its parameters as JSON, so a look can be shared.

## After Orin's review (these changes supersede the sections above where they differ)
- **Kinds (4):**
  - `stream`: path, width, speed. The base flow is one stream in the list; nothing is special about it.
  - `vortex`: signed `circulation` and a signed `rate` (the classical vortex-source). Circulation 0 is a boil (rate > 0) or a convergence (rate < 0); both non-zero is a spiral drain.
  - `wave`: `length`, `height`, crest direction, speed over the ground.
  - `ramp`: a line or a V, with a signed `height` (negative: a chute or tongue; positive: a hydraulic jump) and a `width`.
- **One word per meaning:**
  - `height`: relief, in metres.
  - `radius`: round features.
  - `width`: lines and streams.
  - `length`: a wave's wavelength.
  - `circulation` and `rate`: the vortex's flow.
  - `speed`: m/s.
  - Place is x, y in the lab, in metres. A rule for Terrain's distance/angle form is still owed before water joins Terrain.
- **The layers:** layer 3 is called **ripples** (not "detail": that is a Terrain op).
- **Forms:**
  - `group` (`with`: a list of features). A group is a feature, so it can be named, repeated, pulsed and drifted. An eddy, a pillow or a rock's wake is a group.
  - `repeat` (count, spacing, direction, alternate) takes `with`, as Terrain's scatter does.
  - `pulse` (period, in, hold, out, depth, phase) is the one envelope on a feature's strengths, after ink's `breath` (movers.ts). It replaces life and breathe. Terrain's surge may later reduce to it.
  - `drift`: carried by the flow from its place. With a pulse, it is re-emitted at its place every period. Without one, it wraps along the lab's length.
- **Honesty:** the flow is a sum of the features' fields. It is not strict potential flow (stream and ramp are not).
