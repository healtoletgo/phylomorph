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

## orin's review
**Build with changes.**
1. Pin the angles to the world, not the look. Azimuth about world up, elevation from the horizon, screen = scale*(az-az0, el-el0). "From the look" gives curved horizons once tilted, and a yaw is then not a shift. Roll stays 0 (camera.ts:58 already forbids it).
2. Word: `angle` is a quantity, and the industry word is **equirectangular** (panoramas). Also `pinhole` and the view variant `perspective` (view.ts:73) are one meaning; use **rectilinear** or keep `perspective`, one word. Name collision: `Projection` (camera.ts:42) is the fitted camera, and `Projection.lens` is the Vec3. Put the choice on `Camera` as `lens: 'perspective' | 'equirectangular'`, and say so in the design.
3. Two functions are not enough. Add the third the passes need: `pxPerRad(screen)` (or size). Equirectangular stretches x by 1/cos(el), so drops, blur/shadow kernels and screen-space offsets are anisotropic off the horizon. Drop size is `scale/dist` on the horizon only; say that is accepted.
4. `uLens` is a full vec3 with focal 0 meaning orthographic (gl.ts:292, 601, 714, 872, 948). Add the mode as a 4th value (a vec4, as view.ts:73 already packs 4), and add it to both keys (camera.ts:66, scene.ts:331). Otherwise cached passes go stale across a switch.
5. Things that break unless rewritten through toScreen/toDir: the depth-to-distance maths `uAP.x - zd*uAP.x/uLens.x` (gl.ts:714, 872, 886) is pinhole-only, so depth must become ray distance; the back-face ray (292); `discAngle` (955), which becomes an ellipse rule. `size()` and `project()` return null for `d<near`, which is wrong past 90 degrees, so the visibility rule becomes the azimuth wrap.
6. Seam and poles: triangles that cross az=±pi, and elevation near ±pi/2, need dropping or splitting in `projectMesh`, with a test. Add a long-edge test for the land and sea meshes.
7. Compression (space.ts) is safe: it acts on distance, not on the screen map. Test it with the land at the horizon.
8. CPU twins: `project`, `size` and `viewRay` (view.ts) must share one table of test points with the GLSL pair (round trip toDir(toScreen(d))=d, in a test). Intention 4 stays open: angle becomes the screen, and depth stays its own channel, provided no pinhole depth is baked into it (see 5).

## Outcome
Built with orin's changes: `Camera.lens: 'perspective' | 'equirectangular'`; Projection and GLSL carry `toScreen`, `toDir`, `pxPerRad`; `uLens` is a vec4 (mode last) and the projection key holds the mode; depth is ray distance; `projectMesh`, resident pieces and `pageBoxOf` handle the seam, poles and curved box edges. The Eye view uses it; the Overview, Plant, Body and Ink pages are unchanged (Overview picture identical). Eye shift test: turn 0 to 5 degrees is dx 105 px (5 deg x 1212 px/rad), dy 0; tilt 0 to 10 is dy 212 px, dx 0. Drop sizes and kernels are isotropic (accepted, horizon-exact); the sun/moon disc takes the true angle. Open: pxPerRad is not yet read by blur and shadow kernels; the long-edge test for the land and sea meshes; a GLSL round-trip test beside tests/lens.test.ts.
