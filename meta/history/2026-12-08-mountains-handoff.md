# Mountains study: handoff (2026-12-08)

Start a fresh session here. Token frugality comes before everything (Shawn, 2026-12-08). Follow the token rules in
working.html: Opus judges, a Sonnet `builder` makes each round in prototype mode (one picture it opens itself, under 80
words back), and I open only a half-scale crop to judge. Run `npm run quick` before every commit.

## Where it stands

- Page: https://phylomorph.healtoletgo.com/mountains.html. Source: src/phylomorph/studies/mountains.ts and mountains.html.
  The last commit is 755d629.
- Method: a height map from the eroded fBm of Inigo Quilez's *Elevated* (value noise with derivatives; each octave is
  damped by 1/(1+|sum of gradients|²)). It is computed once on the CPU (256² grid), becomes one static mesh, and each
  frame is one draw with sun, sky light and distance haze. Grass on gentle ground, grey rock where steep or high.
- Eye: 0.42 from the centre, lifted 0.025 above the ground (at least 0.07). Drag to turn and tilt. A hash change reloads.
- Hash values: height, scale (5), seed, sun, haze, lift, grid, turn, tilt, fov.

## What Shawn asked for

"Ignore my look... just a lot of mountains with a pleasing shape", natural and not geometric. Don't worry about
composition. It must be cheap on his iPhone.

## What failed before (don't repeat)

- Land's polar mesh plus the ink blur: sawtooth combs and blur.
- A 1024² mesh evaluating the heavy terrainHeight: it stalled the iPhone.
- Full-screen layered ridgelines (ridged noise, then placed cones): too geometric.

## Next

- Wait for Shawn's verdict on the phone. Likely changes: sharper ridges, deeper valleys, more peaks.
- Not yet checked: frame time on the phone.
- If he likes it, consider bringing it into Land as the backdrop.
- Log the designer's /usage row at the end of the session.
