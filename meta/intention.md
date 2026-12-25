# Intention: consciousness, not a world

Shawn's statement of Phylomorph's purpose and direction (2026-12-07, from a discussion with ChatGPT). It is reconciled
here with the design and the code as they stand. These are overarching intentions, not a work order: no rewrite is
asked for. Each new design is judged against this page.

> Phylomorph is not primarily a world in which consciousness resides. It is a representation of consciousness within
> which worlds, bodies, thoughts and other forms arise, transform and dissolve.

## The intentions

1. **Consciousness, not a world.** Phylomorph represents subjective experience, not an objective world. The experiencer
   is not inside the world. It is what the world appears in (as in the Headless Way). A landscape is one manifestation.
   Thoughts, words, sensations, emotions, imagined objects and interactive elements are equally manifestations. This
   should be built into the architecture, not only described.
2. **The subjective body.** The body is at the centre of the perceptual landscape.
   - The first-person view is from the left eye, the receiving eye.
   - The body can take any transparency and material.
   - Body, pose and hand tracking (e.g. Google's) can drive its skeleton.
   - Turning the head is the world turning around the experiencer.
   - The body is itself something appearing.
   - Inner experience to develop: heartbeat, breath, warmth, pressure, tension, emotion, the felt boundary.
3. **One experiential space.** There is no fundamental line between a heads-up display and the landscape. Words in a
   Bell & Silence meditation are thoughts or voices in immediate awareness, in the same space as mountains, stars and
   hands. A flower may appear because a thought arises, carry a label, and grow more flowers, and not all of them in
   front of the experiencer. An interface element differs by its properties and behaviour, not by living in a separate
   rendering universe.
4. **Subjective coordinates.** Separate:
   - angular position: direction from the experiencer;
   - subjective depth: perhaps bounded, from 0 (immediate awareness, the near boundary, where angles still mean
     something) to 1 (perceptual infinity);
   - apparent size: independent of depth when wanted;
   - form: what organises the matter now.

   Centred text has angles 0, 0 and depth 0, and text elsewhere has other angles at the same depth. Forms keep whatever
   local coordinates suit their geometry. Perspective makes a convincing outer world, but it isn't a law during
   subjective transformations. The landscape's compression already expresses this, and bounded depth is a proposed
   generalisation of it.
5. **Matter, ink and universal transformation.** Ink is the substance of dreams: manifestations rise from it and
   dissolve back into it. An ink drop can become a world, and a thought a flower that takes root and returns to ink.
   Everything that appears should be able to transform:
   - bodies and their parts;
   - plants;
   - terrain;
   - water and air;
   - sun, moon and stars;
   - text and interface.

   Forms organise matter differently, and any form can surrender its matter to another. The motion is mercury-like:
   flowing, necking, joining, parting. Never a crossfade.

   Shawn, 2026-12-21: this went too far. Things are not made of ink. Ink is one look and one manner of becoming; that
   anything can become anything still holds ([the vision](../design/vision.ts), idea 3).
6. **Across subjective distance.** The sun at perceptual infinity can become a sentence at depth 0, continuously, keeping
   its angular size if wanted. Its radiance, material, shape and form change independently. It need not fly at the
   viewer as a huge object; it simply becomes a thought, as things do in dreams.
7. **Light.** There is a light of consciousness, distinct from the simulated light of the sun and moon: even in
   darkness, experience is lit. Thoughts and other manifestations may give light. Lighting depends on matter's
   properties and circumstances, never on whether a thing is a plant, a body, land or interface. How the light of
   consciousness renders is open.
8. **Natural beauty without physical literalism.** Compelling, beautiful, hyperreal: not necessarily photoreal or exact.
   Clouds look like clouds, and the moon like the moon. Sunsets, auroras and other phenomena are procedural where
   practical, and cheap to render. Physical simulation serves the experience; it does not set its limits. Optimised
   representations are fine. The common transformation machinery can wake only when it's needed.
9. **The code** (Shawn's observations, checked below).
10. **More than one experiencer.** Two people over a network, each with a screen, a body and a viewpoint. The
    compression is centred on one experiencer. Two models, not yet chosen:
    - entering another's subjective reality: seeing their compression from another vantage;
    - sharing across realities: each has their own origin and compression, and the network shares forms, relations,
      states and transformations, each rendered independently.

    Make the perceptual origin explicit, so neither is excluded.

    Shawn, 2026-12-25, for some day and not now: he leans to the second. Each person has their own reality, with one main
    person whose point of view it is, and one may visit another's, seeing its forms from their own point of view
    ([the vision](../design/vision.ts), "What is still open").
11. **Direction: continuity.**
    - One experiential space.
    - One conception of matter and form.
    - No division between interface and environment.
    - One transformation mechanism.
    - Perception-centred geometry that permits physical realism without being bound by it.
    - Specialised representations that stay composable.

## Established: already decided or built

- **One record for every thing.** `Thing` (src/ink/scene.ts:49-83): "a thing is one record whatever its form"
  (docs/ink/core.html:203). Matter is its `material`, form its `drops` or `mesh`. Body, plants, terrain, the sun and the
  stars all use it.
- **Divide and gather.** The original scene divides and gathers the person, plants, land and sun (scene.ts:68-73,
  201-226; verbs in src/ink/verbs.ts). Merging, necking and parting live in the ink field. No crossfades: transitions
  happen in the ink (memory: no-crossfade, ink-least-work).
- **Detail by distance from consciousness:** hands, face, body, world, universe, with ink as the primitive beneath them
  (memory: phylomorph-continuum).
- **One space of planes.** The interface is ink at the camera plane, and ink merges within its own depth (memory:
  one-space-of-planes). Page things are ordered by an unbounded `depth` (scene.ts:55).
- **Compression centred on the eye.** `compress` (src/ink/space.ts:50-73) brings far land toward the eye: the first
  expression of subjective distance.
- **Light by values, not kinds.** One light: key x visibility x reach + ambient x openness x colour. Mesh and drops
  share the shadows and the sky at their own points (meta/history/2026-12-07-one-light-one-pass-design.md, built today).
  This is intention 7's second half.
- **Physical light serves the look.** Physical air and transmittance are the source of the colours. Where literal values
  fail the experience, the look wins: the moon is drawn at its own screen level, and since 440dbe8 the sun too.

## Open questions
- Bounded subjective depth: its definition, and whether `compress` becomes the map from metres to it.
- Which multi-experiencer model, or both.
- How the light of consciousness renders: a floor of light that every manifestation keeps? Manifestations that emit?
- The first-person body: the left eye, tracking, how much of the body shows, and inner sensations.
- How a flower that follows a thought, a label, and a word in a meditation are made as things.
- Whether words in the world have a voice of their own, or are the experiencer's thoughts:
  [a world that answers](design/world-that-answers.md).

## Where the code constrains the direction (found 2026-12-07)

Each item says what keeps the door open, without a rewrite.

1. **The perceptual origin is implicit.** The eye is hard-coded at (0, 1.87, 0):
   - `EYE` in space.ts:58, `EYE_HEIGHT` in air.ts:20;
   - in the shaders: `vec3(0.,EYE_M,0.)` in gl.ts:622 and :712, and `vec3(0.,EYEH,0.)` at :474, :479 and :497.

   `compress` and the air assume it too. Only the camera's `at` is a parameter. *Door:* one origin value (the
   experiencer's place and up), passed to compression, the air and the shaders. It's small, and it's needed by both
   multi-experiencer models and by a body-centred view.
2. **Transformation is 2-D.** `divide` and `sampleMesh` work on projected x/y area and ignore z (src/ink/divide.ts:6-133).
   `settle`/`move` pair 2-D places with matching counts. There is no transformation between two arbitrary 3-D forms.
   The Land study never uses divide or gather. *Door:* define the verbs on the thing's own space (world or page) and
   extend them to 3-D when a 3-D transformation is designed. Nothing new should assume 2-D.
3. **The Land study's sun and moon aren't things with matter.** They're directions, drawn as discs in the sky shader
   (gl.ts FS_SKY); the overview draws them as single drops. So they can't divide, gather or become a thought. *Door:*
   make the disc a specialised representation of a `Thing` at depth infinity, as intention 8 allows. The thing exists;
   the shader draws it cheaply until a transformation wakes its drops.
4. **The interface is outside the ink.** Interface marks are HTML elements that `sit` on a thing (core.html:164). They
   aren't things, and the Land page's buttons and dock are plain HTML. This is a second rendering universe for the
   interface, against intention 3 and the planes memory. *Door:* the HTML stays for access and input, but each visible
   mark should be able to be a thing at depth 0.
5. **Depth is metres, unbounded.** World things are in metres and page things in an unbounded `depth`. These are two
   depth scales with no shared subjective one. *Door:* bounded subjective depth, if adopted, is the one scale that
   both map into.
6. **The body is absent in first person.** In the Land study the person is drawn only in the overview
   (studies/land.ts:377-379).
7. **Physical radiance leaks into the look.** Night needs an exposure of about 300,000, so any leak shows: today's white
   night sky. Each look that departs from the physics (the moon, the sun, the night lift) is a rule of its own today.
   *Door:* one stated rule ("the look is drawn at the eye's level, from physical colours") instead of one per body.

## Words this page brings
"experiencer", "perceptual origin", "subjective depth", "manifestation" and "light of consciousness" are Shawn's words
for intentions, not yet words in the code. When a design adopts one, it goes through orin like any new word. Check it
against the registry first: "eye", "camera", "depth", "thing" and "compression" already exist.
