# Design: the eye as one value (2026-12-07)

From meta/intention.md, constraint 1: the perceptual origin is implicit. Shawn: "do the perceptual origin".

## Today
The experiencer's eye is hard-coded at (0, 1.87, 0), metres, in world space, in six places:
- `EYE` in src/ink/space.ts:58, which `compress` uses to pull points toward it;
- `EYE_HEIGHT` in air.ts:20 (the air starts at the planet's radius plus it);
- in gl.ts:
  - `EYE_M` (:375), at :622 and :712, for the cloud shade at the eye;
  - `EYEH` (:439), at :452, :474, :479 and :497: the air march, ridge visibility and `realDist`, which undoes the
    compression.

The camera's `at` is already a parameter (camera.ts:10). The Land study sets it to `[0, EYE, 0]` in the Eye view, and
elsewhere in the Overview. So the camera and the experiencer are two places, and only the camera is a value.

## The change
- One value, **the eye**: `Eye = { at: Vec3, up: Vec3 }` (camera.ts's `Vec3`). `at` is the experiencer's position in
  world space, in metres, with default (0, 1.87, 0). `up` defaults to (0, 1, 0). No facing: turning the head is the
  camera's look, which already has `to` (orin 1).
  - It is where the world is perceived from: compression is centred on it, the air's path starts at it, and distance
    is measured from it.
  - It is not the camera. In the Eye view the camera sits at the eye; in the Overview it looks at the eye's world from
    outside.
- The scene holds it, with the light and the air. A page sets it once; it reaches every map and pass as an argument and
  one uniform, `uEye`.
  - `compress(x, y, z, A, t, eye)` centres on it in all three axes, not only in height.
  - The air takes its height from `eye.at` and the planet's up from `eye.up`. This covers the shader and the CPU twins
    in air.ts: `sunTransmittance`, the sky radiance, the light and the exposure (air.ts:239, 377) (orin 2).
  - Every `vec3(0., EYEH, 0.)` becomes `uEye`, and the up becomes `uEyeUp`.
  - `EYE`, `EYE_HEIGHT`, `EYE_M` and `EYEH` go. One default eye stays, in space.ts.
- **Up:** `worldUp` (passed today on its own) derives from `eye.up`, so there is one source of up (orin 1).
- **The Eye view:** the Eye view's camera stands at the eye through one helper, e.g. `cameraAtEye(eye, to)`, never a
  second hand-written coordinate (orin 3).
- **Not in this change:**
  - the left eye (an offset of the eye in the head, decided with the first-person body);
  - two experiencers (each renders with its own eye, and this makes that possible);
  - subjective depth.

The picture must not change: the default eye gives identical pixels. The test moves the eye to (40, 1.87, -25) and
checks that:
- the land's compression centres on the new place;
- the air and the shadows agree;
- the CPU twins (light, exposure, sun transmittance) agree with the shader;
- nothing is drawn as if the eye were still at the origin (orin 5).

## Language check
- **Words:** "eye" already means the experiencer's view in the page ("Eye" view, `EYE`, "the eye of a person"). This
  makes it one value with one meaning: where experience is perceived from. "Perceptual origin" (intention.md) is its
  description, not a second word. "Camera" keeps its meaning, the drawing's viewpoint.
- **Kinds:** one, `Eye`: a place and an up, like a camera without its look (orin 4).
- **Kernel:** compression, the air and the shadows each reduce to "distance and direction from the eye".
- **Second paths closed:** four constants for one meaning become one value.
- **Holes:** opens the eye as something that can be named, passed, moved and synchronised (two experiencers, tracking).

orin reviewed this page (build with changes); its five changes are applied above.

## Outcome
Built: Eye {at, up} in space.ts; compress, the air (shader and CPU twins), the light, worldUp and the Eye camera (`cameraAtEye`) take it; `#eye=x,z` moves it on Land. The first build drew black at a moved eye because gl.ts still tested the camera against the origin (`eyeSky`) and the mesh shader measured distance from (0,1.87,0); both now read the eye. The overview camera looks at the eye.
Left as is: sun and moon directions are read in the eye's frame (y along `eye.up`), so `up` other than (0,1,0) is not yet carried through the CPU key direction; clouds.ts still reads its decks from 1.87 m.
Checked: default eye within 0.01 of main (Land 0.25 within 0.06, animation noise), ink/plant/body < 0.004; eye=40,-25 lit at sun 0.25 and 0.5.

orin's after-build review: four second sources removed (2497216); the clouds' 1.87 literals remain (clouds.ts:146, 176, 185).
