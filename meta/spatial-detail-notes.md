# Spatial detail, terrain representation, and rendering architecture (Shawn's session notes, 2026-12-10)

Background for the next wave of architectural work. Not a specification: established principles, existing implementation, and possibilities explored. The source is authoritative about current behaviour.

## 1. Context
- Terrain and land generation substantially rewritten; a forked, partly rewritten sky library incorporated; the explorer is visually compelling.
- The explorer manipulates time, compass direction, tilt and view direction. The normal subjective viewpoint does not translate through the landscape. The fixed viewpoint is an intentional, fundamental constraint, not a temporary limitation.
- Goal: visually spectacular, yet an extremely lightweight library that runs comfortably in a phone browser.
- Interest in much more sophisticated procedural generation (terrain, rocks, mountains, cliffs, fine surface detail). Cost is the concern; the subjective architecture offers unusual ways to control it.

## 2. Subjective reality as foundation
Phylomorph represents subjective reality, not a world a camera travels through. The observer is at the centre, can look around, does not ordinarily translate; when movement is represented, the world moves around the observer. A game engine must let a horizon mountain become one you stand on; Phylomorph need not. A distant mountain only needs the detail that supports seeing it from here. The world is organized around the observer, so space itself can be progressively less detailed with distance.

## 3. Progressive detail as a fundamental principle
Not an optimization each component reinvents, but a tenet everything participates in: nearer is richer. Applies to terrain sampling, vertex density, generation complexity, texture resolution, normals, materials, lighting and shadow, object density, vegetation, water, noise octaves, the choice of algorithm, memory, and computation in generation and rendering. The cost of representing a region should follow the observer's capacity to experience detail there, not its area. A mountain range of hundreds of km² may need less information than the ground around the observer. Aesthetic principle and performance strategy at once. Because the observer does not travel, this distribution can stay stable.

## 4. What exists
- 4.1 Nested height maps: ten levels (levels.ts), finest ~1 m per sample, coarsest km.
- 4.2 Log-polar mesh (mesh.ts): rings widen with distance; angular segments 384 (0–3 km), 192 (3–15), 96 (15–75), 48 (75–300 km); radius 300 km. Vertex heights baked by transform feedback.
- 4.3 Resolution-aware noise: octaves finer than the sampling are omitted (a real reduction in work).
- 4.4 Baked shading (shade.ts): normals and shadows baked at several resolutions.
- 4.5 Water (water.frag.glsl): same ring mesh; chop fades and is omitted with distance, swells fade farther, foam goes to averaged coverage. But not every faded effect stops computing.
- 4.6 Performance: a reduced 15 fps when only slow drift happens (now 0 for a still scene), an adaptive governor (renderer.ts, governor.ts).

## 5. What is missing
Not yet a universal contract. Some algorithms are resolution-aware, others not: e.g. gullies (land.ts) runs all its octaves, each an expensive neighbourhood calculation, though it receives the texel size. Three kinds of progressive detail:
- storage resolution (less information kept)
- representation complexity (fewer elements rendered)
- algorithmic complexity (less computation to generate)
One does not imply the others: an expensive calculation stored in a low-res texture; a shader that computes an effect then multiplies it by zero.

## 6. Missing foreground detail
On a summit the near ground is a smooth, featureless lump, the same character as the distance. 1 m sampling cannot show stones, cracks, gravel, fine rock, the ground under one's feet. Wanted: immediate foreground: stones, fractures, grains, material variation, protrusions; nearby: formations, larger irregularities, geology; distant: form, silhouettes, ridgelines, colour, light, atmosphere. The area within reach should have a richness and immediacy the horizon does not need.

## 7. Fine detail as more generation layers
Features at many scales (illustrative): continents 100 km, ranges 10 km, hills 1 km, cliffs 100 m, boulders 10 m, rocks 1 m, pebbles 10 cm, cracks and grains 1 mm. A fine-detail operation need only run where resolution can show it; centimetre fractures contribute nothing to a 100 m sample. Not free, but its geographic extent becomes manageable, so several more layers become practical.

## 8. Spatial footprint as a shared concept
Every sample represents some physical area. Knowing it lets an algorithm decide what is meaningful: omit octaves, omit unresolvable rocks, treat vegetation collectively, turn fractures into averaged roughness, ripples into aggregate reflection, use simplified variants. Several footprints: generation (a procedural sample), texture (a texel), geometry (a mesh element), screen (a fragment). Not identical: coarse geometry can carry fine material; fine tessellation can cover few pixels. A shared vocabulary of physical scale and footprint, without one sampling grid for all.

## 9. One phenomenon, many representations
A rocky hillside: close, individual geometric rocks with fractures; farther, displacement; farther, smooth geometry with normals giving ruggedness; farther, colour, roughness and broad shading. Same phenomenon; ideally shared parameters, spatial organization and seeds so the landscape stays coherent across boundaries. Perhaps the architecture chooses the representation, rather than each effect implementing its own distance policy, so new effects join progressive detail without reinventing it.

## 10. Physical versus apparent size
A pebble in the hand needs geometry; the same pebble metres away is ground material. Physical scale determines what it is; perceptual scale how it is represented. Perceptual scale may include projected size, viewing angle, display resolution, field of view, whether it affects a silhouette, and whether it is within reach or interacted with. The area of immediate interaction may deserve more richness than an equally distant but inaccessible area. Unresolved.

## 11. Mechanisms for surface detail
Explicit geometry (silhouettes, occlusion, interaction; costly for many small features); vertex displacement (limited by vertex density); parallax (apparent depth and self-occlusion, no silhouette, can be costly per fragment); normal perturbation (lighting without silhouette; stored, derived from height, or procedural); material variation (albedo, roughness, reflectivity, specular, AO: cheap when baked); aggregate colour and shading (cheapest). Costs qualitative; real cost depends on hardware, coverage, bandwidth.

## 12–14. Shaders, textures, geometry
Vertex shaders place and displace; fragment shaders run per covered pixel. A texture is "locational RAM for shaders": data, not pictures: height, water depth, vegetation density, masks, material classes, shadow, intermediate results. GPU sampling hardware filters and interpolates. Separate: the underlying spatial information; how it is generated; how stored or cached; how interpreted. One procedural height field might drive displacement at one scale, normals at another, aggregate roughness at another.

## 15. Procedural versus bitmap
Bitmaps repeat, stretch, seam, pixelate. Procedural materials give detail across scales with no assets, but are not inherently cheaper: costly if evaluated every fragment every frame. A hybrid is interesting.

## 16. Baking: computation versus memory
Bake expensive procedures once into textures; the fixed observer makes this attractive. Static spatial properties once; dynamic ones (light, time, weather, water) live. Live: less data, repeated computation, naturally dynamic, continuous detail, costly per frame. Baked: more data, upfront computation, regenerate on change, limited by resolution, cheap per frame. Phones limit memory and bandwidth; observer-centred resolution helps control the memory side.

## 17. Mipmaps
GPU-supported multiresolution of one texture domain; related but not the same as observer-centred sampling, which gives different regions different physical densities. Both can coexist.

## 18. Log-polar spatial information
Observer-centred information density could apply beyond geometry: height, normals, colour, roughness, vegetation, water, environmental fields. The storage could be literal log-polar textures, nested Cartesian levels, or other; open. Today: a log-polar mesh and nested Cartesian height levels.

## 19. Spatial compression is not enough
Coarse storage does not reduce generation cost if every fine layer is still computed. Footprint-aware evaluation omits or approximates unresolvable work: real savings. But fine detail cannot always be discarded: tiny irregularities shape a distant surface's roughness; grass vanishes but its colour remains. So aggregate representations, linked to section 9.

## 20. Geometry cost and fragment cost are separate budgets
A distant mountain: many triangles, few pixels. Nearby ground: two triangles, the whole screen. An expensive near fragment shader can cost more than the mountain. Budgets: generation, vertex, fragment, texture memory, bandwidth, frequency, power and heat. Making distance cheap must not imply expensive near fragments are affordable; baking near detail helps.

## 21. Advantages of the fixed observer
Stable spatial allocation (the finest region stays centred); stable representation choices (decided at generation); reusable bakes across view, time and environment; fewer LOD transitions (still needed for zoom, world config, place changes, interactive objects); a highly asymmetric budget, most of it near the observer, consistent with subjective experience.

## 22. Future terrain algorithms
Dramatic rugged rock: geological shaping, erosion-like processes, fracturing, faceting, displacement, fine surface. An algorithm could declare its feature scales, receive its evaluation resolution, omit fine work, have variants per resolution, output information interpreted as geometry, normals, displacement or material, be baked, and be represented statistically when coarse. Complication: neighbourhood algorithms (erosion, blur, morphology) need surrounding information and earlier stages; the compiler already knows reach and intermediate passes.

## 23. Vocabulary (conceptual, not class names)
Phenomenon; physical scale; spatial footprint; perceptual scale; representation; evaluation; baking; aggregation; progressive detail. Rockiness is not geometry, texture or shader: it is a characteristic of the experienced landscape expressible through any combination.

## 24. Open questions
A common footprint abstraction across operations, materials, geometry and rendering? How operations declare their scales? Representation choice central or per phenomenon? Are the nested levels enough for very fine foreground, or are near-observer domains needed? Log-polar for more kinds of information? Shared procedural definitions for geometry, normals, displacement and material? Deterministic coherence across representations? Baking without excessive memory? Aggregating unresolved detail into materials? Fixed distance thresholds versus projected size and device? The governor's interaction with detail policy? Keeping it lightweight? Consider all in light of the actual code; no new general framework assumed.

## 25. Synthesis
The subjective architecture can unify normally separate techniques (fixed observer, log-polar geometry, nested sampling, procedural generation, baking, materials, distance-dependent algorithmic complexity) under one principle: the world only needs to contain the information necessary to support the observer's experience of it. Nearby reality can be extraordinarily rich; distant reality extraordinarily economical. A world whose very organization determines where detail belongs.

Scope: from discussion and a source reading; no code changed, no phone benchmarks; scales and diagrams illustrative.
