# Design: the eye sees by angle (2026-12-07)

Shawn: "there's still some fisheye lensing. looking around should be like panning an image -- no warping at all."

## Today
The Eye view uses a pinhole lens: `lens: [focal, cx, cy]` (camera.ts:50), so a screen point is `focal * x/z`. Turning
the head under a pinhole lens moves things across the screen at different speeds, stretched at the edges: the warp
Shawn sees. A wide lens and the tilt make it worse.

## The change
The Eye view's screen is **angle**: x is the direction's bearing (azimuth) from the look, y its elevation, each times
one scale (px per radian). This is the equirectangular map that panoramas use, and the references are drawn that way.
- Turning is exactly a sideways shift of the picture, and tilting exactly a vertical one: panning an image.
- The horizon is a straight level line, and verticals stay vertical.
- It is intention 4's "angular position: direction from the experiencer" made the screen's own coordinates, and
  subjective depth can later stand beside it.
- Cost: the sky depends only on direction, so a pan could later shift a cached sky instead of drawing it again.

The camera keeps one lens with one more value: `lens` says how a direction becomes a screen point. It is either
`pinhole` (today; the Overview and the ink and page studies keep it) or `angle` (the Eye view). One word, `angle`,
not a second camera. Every place that projects or unprojects through `uLens` (gl.ts: 18 uses; camera.ts `projection`
and `projectMesh`; space.ts; view.ts; the CPU projection of drops) reads it. Two functions carry it, in GLSL and TS:
`toScreen(dir)` and `toDir(screen)`. Nothing else branches on it.

Long mesh edges are straight on screen between projected vertices. They are curved in angle space, so the land and
sea meshes need edges short enough on screen (they mostly are: rings). Far sea triangles are checked.

## Language check
- Words: `angle`, one value of the lens's projection. `lens` keeps its meaning (how directions meet the screen).
- Kinds: none new. Camera and lens can still be named, passed and overridden.
- Kernel: a projection is a map from direction to screen point; pinhole and angle are two such maps behind one pair
  of functions.
- Second paths: none, provided every projection goes through `toScreen` and `toDir`. A second hand-written pinhole
  divide left anywhere is a defect.
- Holes: opens subjective coordinates (angle now, depth later).
