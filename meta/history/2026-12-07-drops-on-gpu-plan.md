# Plan: a turn costs only uniforms (drops in their own space, projected on the GPU)

Opus investigation, 2026-12-07, read-only. Not yet approved by Shawn and not reviewed by orin.

## What forces page space today
- scene.ts:305-340 `layout` evaluates every thing's drops and builds new page drops: the camera projection is done in JS.
- scene.ts:438-457 builds a second object per drop for the field.
- field.ts:40-60 keys `keptStrips` on page x,y, so every turn reruns `strips()`.
- gl.ts:
  - 1419 `upload` uses STREAM_DRAW every frame;
  - 1630 and 1664 work out each piece's half-width in px;
  - 2190 `cutsOf` is 2D;
  - 1427 and 1556 `boxOf` loops over drops.
  - The VS_FIELD and VS_PIECE shaders take px.
- Meshes: scene.ts:257 `seen` is keyed on the camera, and gl.ts:2124-2142 re-uploads every frame.
- land.ts:248 keys its cache on camera.at, because leaves narrow and turn against the eye (271-286). Stars and discs are
  projected in the study.

## Change
- Drops stay in their own space: a thing's frame for flat things, the compressed world for z-drops. Strips are cut once
  per drop array, with a `unit` for the px thresholds.
- Buffers stay on the GPU per field (STATIC_DRAW), re-uploaded only when shape or colour changes. Each drop is 16 floats:
  xyz, mass, rgb, weight, warmth, back, section, thing, normal; each piece also gets its neighbours' ends.
- The vertex shader projects with the camera uniforms and a per-thing table:
  - masses by (focal/d)², and pieces by foreshortening;
  - leaf narrowing and back faces from the normal;
  - half-width from a 16-knot table;
  - cuts from the projected neighbours.
- The field texture, FS_FIELD and FS_INK stay as they are, so sizes in px survive.
- Detail by size comes from each thing's cached world bounding box, projected.
- Compression stays a change of shape on the CPU, since a turn doesn't change it.

## Migrations
- The Canvas fallback keeps today's projection.
- Hit testing projects lazily.
- Meshes get the same treatment (a static VBO, projected in VS_MESH).
- Other pages: `npm run check` gates their look.
- Approximations: mass per length is linear under perspective, so cap piece length.
- land.ts drops camera.at from its key, passes leaf normals, and puts stars and discs in the world.
- Sway (breathStep, 15 rebuilds a second) should later become a per-thing bend uniform.

## Expected
Turn-frame CPU about 1–2 ms on desktop and 3–5 ms on a phone, against 27 and 47 ms today.

## Steps
1. bench.ts per-stage timing.
2. field.ts: strips keyed by the array.
3. gl.ts: resident buffers, the new vertex shaders, the GLSL half-width and cuts, the box scissor.
4. scene.ts: local drops, size from the box, page space only for the Canvas fallback and hits.
5. The mesh path.
6. land.ts.
7. `npm run check`, turn shots, phone timing.

## Changes after orin's review (2026-12-07, verdict ACCRETING); Shawn approved the direction
1. **One projection, written once.** A small pure definition: the uniform struct plus the math for each point, with two
   explicit variants, zoom (`project`/`scaleAt`, space.ts) and perspective (`projection`, camera.ts). It is chosen by a
   variant field, never by `k<=0` or `fov<=0` checks. The CPU (Canvas fallback, hit testing) and the GLSL both run it.
   - **A parity test, first:** the CPU function against the GPU, on probe drops read back, for both variants.
2. **Space is decided in one place.** `Drop.z?` stays the only rule: with z it is the world, without it flat. It is one
   `space` field per thing. Compression is applied on the CPU before upload, so the shader never sees it.
3. **Words:**
   - not `unit` (taken): use `grain`, or drops.ts's own term for "pixels to the world's unit";
   - the per-thing row extends `Xf` (places.ts) with depth, lift and narrowing; there is no "table";
   - "piece" and "strip" stay field.ts words;
   - the GPU layout is written as the `Drop` fields in order, saying where `grey` and `colour` go.
4. **One resident-geometry contract** for every kind: a static buffer, a thing index, the shared projection. Drops,
   strokes, meshes, stars and discs, and leaves are each one instance of it, built against the contract, not migrated
   after.
5. **Holes:**
   - Sway rebuilds at 15 Hz and re-uploads that thing's buffer until a bend uniform exists.
   - Capping a piece's world length must not change the look; the full check and turn shots show it.
   - Re-upload triggers are exactly shape, colour, and the compression's t.

## Steps (reordered)
1. The shared projection and its parity test.
2. The drops path.
3. The resident contract for meshes, then for the land's things.
4. land.ts.
5. `npm run check`, turn shots in both views, and phone timing.

## Next after this plan (Shawn, 2026-12-07): Land's tree drawn by the originals' code
Land draws its own substitute for the tree (land.ts:277-308: 5-point leaf strokes, one flat colour, plain taper, one global
sway). The look must be the originals': growth.ts `leaf()` (:196: species shape, spine, veins, fold, curl, petiole, rim,
per-leaf variation) and the bough drawing (about :925: taper, flare at nodes, air chains per stroke). The world acts on
it: leaf tones are the leaf's matter, lit by the key and ambient; ridge shadow through visible(p, body); the air in front;
wind through the air chains. It is a port, not a new design: Land calls the same functions the vegetation study calls,
placing each leaf's drops in 3-D by its at, dir and n. It starts once the GPU-drops builder has finished land.ts.
