# Grass continuity: the brief (Shawn, 2026-12-11)

Filed from Shawn's notes on a side-by-side comparison: the meadow preset against a photographic version of the same composition. The pictures: `refs/meadow-side-by-side-2026-12-11.png` (ours, left, against the photographic version, right) and `refs/meadow-reference-2026-12-11.png` (the reference the meadow preset was built from). These are notes, not a spec. The longer-term items (mountains, hills, lighting, atmosphere, sun) are backlog.

**The one concern now:** the blades near the eye end abruptly, and the meadow beyond reads as a painted green surface ("artificial turf in front of a green-painted landscape"). The meadow should read as one continuous meadow from the feet to the horizon, with no place where the grass visibly ends.

**Approach B:** one meadow over the whole land, drawn at each distance by what can still be seen of it.
- **Near:** the blades (geometry).
- **Mid-distance:** the land shader's grass material. It carries the information too small to draw as blades: fine colour, small dark gaps between blades, lit tips, blade direction and normals. Every octave is filtered by its footprint (the detail contract's `resolved()`), so nothing shimmers.
- **Far:** the average colour and the patches.

**Experiments, in order:**
1. The material alone.
2. Matching the material to what the blades add up to.
3. The transition between them.
4. Shared variation: one patch field drives both the blades' height, density and colour and the material's colour.
5. More detail levels only if 1 to 4 are not enough.

**Done when:**
- The edge where the blades end is not noticed.
- The ground beyond it reads as grass.
- Nothing shimmers as the view turns.
- It holds under other light, not only midday.
- The cost stays small.
- The change is small.
