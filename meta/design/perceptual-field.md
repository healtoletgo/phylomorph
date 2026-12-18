# Persistent Perceptual Field Architecture

Shawn's architecture document of 2026-12-18, saved as he wrote it (below the line). It came from a
review of Bedrock. Handoff: [meta/history/2026-12-18-bedrock-sparse.md](../history/2026-12-18-bedrock-sparse.md).

## Decisions taken on it (Shawn, 2026-12-18)

- **Next: experiment 1, the persistent spherical pyramid, built into the Bedrock prototype** (not a
  new codebase). After it, experiment 2 aimed at the near field (grass, water), where the
  hypothesis is least proven. Experiments 3 (Form contract) and 4 (astronomy) are deferred: Bedrock has
  no forests or meadows to try a Form contract on, and astronomy is an independent research track.
- **A softer picture that sharpens is fine. It should feel like a camera's focus: smooth, never a
  snap.** "Human eyes work that way." This refines "never trade quality for speed": the soft picture
  is temporary and must converge to full detail when the view rests.
- **Not a crossfade.** The document's "crossfade between parent and child" conflicts with the standing
  no-crossfades rule. Sharpening is a focus pull: the sampling blur shrinks from the parent's scale
  to the child's (e.g. a level-of-detail bias that eases from coarse to fine over a few frames). It is
  never an alpha mix of two pictures. Seamless hand-offs still hold: parent and child must agree
  where one hands to the other.

## Experiment 1 in Bedrock: the design (designer, 2026-12-18 evening)

Baseline tagged `bedrock-baseline`. Prototype: the least that runs, then the phone's Bench.

1. **One resident level, one fixed coarse period** `COARSE` (16 tiles a turn: 2,048 samples around,
   ~0.18° a sample, ~4× a phone pixel at fov 50). It holds **responses** (depth, normal, albedo), so
   it survives every change of light and is shaded per pixel exactly like the fine response path.
   It covers the whole turn from the lowest elevation up to the top of the land (rows by
   `above_land`), laid out contiguously after the fine response pool, so it needs no directory:
   offset = base + (row × COARSE + column) × page size. Built once per bake (≈80 pages, ~11 MB),
   never evicted. A coarse cell that is sky reads as sky (depth 0), as now.
2. **Four levels an octave stay.** The fallback is by direction, not by parent key: a pixel whose
   fine page is missing samples the coarse level at its own direction. Nothing needs to nest, so
   ×2 levels buy nothing here. (Settles the open question.)
3. **A frame never waits.** `request()` makes at most a budget of pages a frame (a constant each for
   responses and colours, first guess 32 and 64), nearest the view's centre first. A page not yet
   made is marked missing in the directory; the fragment draws it from the coarse level. The window
   is asked again each frame until nothing is missing (the "same window" shortcut holds only when
   complete).
4. **Focus, not snap.** Each page records the frame it arrived; for `FOCUS` frames (~8) after, the
   fragment samples it with a blur whose width eases (smoothstep) from the coarse sample's size to
   zero, so detail comes in like a lens pulling focus. A blur, never an alpha mix of coarse and fine.
5. **Unchanged:** the colour atlas, the response pool sizes (shrinking them is the next step, once
   this is measured), the analytic sky and sea, the bench's existing phases.

No new word for users; inside, one new kind (the resident level).

**Orin's review, taken:** no new "missing" state: -1 in the field the mode reads (z responses, w colour)
means "not here, draw the coarse level", which also mends the out-of-window case (drew as sky); -2
keeps "above land". Over budget, `Pool::get` is not called at all (it hands out a slot on every call,
so a skipped page would count as made). Order by the existing `distance`; set `last` only when nothing
is missing. The focus blurs shaded colour, never responses (blurring depth across an edge invents a
surface), and lands in its own commit after the budget is measured.
document:
  title: "Phylomorph: Persistent Perceptual Field Architecture"
  date: "2026-12-18"
  status: exploratory_architecture
  purpose: >
    Capture architectural insights and performance hypotheses arising
    from a review of Bedrock and a reconsideration of the fundamental
    nature of Phylomorph rendering.

  intent:
    - Radically reduce computational requirements.
    - Radically reduce memory requirements.
    - Simplify the rendering architecture.
    - Exploit the fixed observer position as a fundamental constraint.
    - Support richly detailed, continuously animated experiences.
    - Support effectively unbounded procedural world complexity.
    - Make computation proportional to perceptual necessity.
    - Eliminate unnecessary computation by construction rather than
      through accumulating optimizations.

  status_notes:
    - These are architectural hypotheses, not finalized decisions.
    - Performance improvements have not yet been benchmarked.
    - Existing Bedrock implementation should be preserved as a baseline.
    - Original Landfall astronomical implementation and underlying
      sky libraries require further investigation.
    - Prefer small experiments over speculative framework development.


fundamental_insight:

  statement: >
    Phylomorph is a procedural, animated, omnidirectional image generator
    driven by a spatial and temporal model of a world.

  distinction:
    world: >
      A potentially enormous three-dimensional semantic and physical
      model containing Forms, relationships, materials, physical
      properties, procedural definitions and temporal behaviour.

    experience: >
      A two-dimensional, continuously evolving spherical field of
      visible light arriving at a particular point in space.

  implications:
    - The world does not need to be fully computationally realized.
    - The renderer does not necessarily need a conventional 3D scene.
    - The renderer maintains information sufficient to produce the
      experience of the world.
    - Distance is important to calculating an image but is not
      intrinsically necessary to displaying that image.
    - Camera orientation and magnification are primarily transformations
      of an existing perceptual representation.
    - World complexity and rendering complexity can be substantially
      decoupled.

  central_constraint:
    observer_position: fixed_during_ordinary_experience
    observer_orientation: variable
    magnification: variable
    time: variable
    world_configuration: editable
    observer_relocation: supported_but_exceptional

  conceptual_model: >
    Imagine sitting at the centre of a continuously evolving video
    sphere. Everything that can be seen is represented on that sphere.
    The sphere is generated by the world, but the world itself is not
    what is being displayed.

  important_qualification: >
    The video sphere is a conceptual model, not a requirement to
    generate or store complete video frames. The actual representation
    should exploit static information, procedural functions,
    transformations, sparse detail and independently animated elements.


design_principles:

  primary:
    - Never compute anything that does not meaningfully contribute
      to the experience.
    - Never recompute anything whose contribution has not changed.
    - Never require the display to wait for unnecessary computation.
    - Never realize world detail merely because it exists semantically.
    - Never allocate high-resolution storage without demonstrated need.
    - Prefer bounded approximation over unbounded exact computation.
    - Prefer architectural elimination of work over faster execution
      of unnecessary work.

  secondary:
    - Preserve useful information across changes.
    - Make approximation an ordinary property of the system.
    - Separate spatial complexity from temporal complexity.
    - Separate semantic existence from computational realization.
    - Separate world evaluation from presentation.
    - Prefer transformations over regeneration.
    - Prefer stable hierarchical representations.
    - Prefer deterministic procedural generation.
    - Prefer simple concrete representations over generalized
      execution frameworks.
    - Optimize for mobile GPU memory and sustained performance.


architecture:

  layers:

    semantic_world:
      question: "What exists?"

      responsibilities:
        - Form definitions.
        - Situated Forms.
        - Spatial relationships.
        - Semantic containment.
        - Procedural archetypes.
        - Material properties.
        - Stable identities and random seeds.
        - Physical and environmental rules.
        - Astronomical models.
        - Temporal behaviour.
        - World editing.

      characteristics:
        - Potentially unbounded complexity.
        - Declarative where practical.
        - Independent of display resolution.
        - Independent of camera orientation.
        - Not necessarily fully instantiated.
        - Authoritative source of world information.

    perceptual_field:
      question: "What can be experienced from here?"

      responsibilities:
        - Maintain a spherical representation around the observer.
        - Maintain coarse coverage of the entire visible world.
        - Progressively refine perceptible detail.
        - Represent static visibility.
        - Represent lighting responses.
        - Represent animated components.
        - Track dependencies and validity.
        - Schedule necessary world evaluation.
        - Manage bounded computational resources.

      characteristics:
        - Observer-relative.
        - Persistent across frames.
        - Persistent across camera rotations.
        - Hierarchical.
        - Sparse where appropriate.
        - Incrementally evaluated.
        - Potentially heterogeneous in representation.
        - Temporally evolving.
        - Disposable and reconstructable from the semantic world.

    presentation:
      question: "What is being experienced right now?"

      responsibilities:
        - Camera orientation.
        - Field of view.
        - Magnification.
        - Screen projection.
        - Sampling the perceptual field.
        - Evaluating inexpensive dynamic functions.
        - Compositing independent components.
        - Displaying the final image.

      characteristics:
        - Extremely inexpensive where possible.
        - Independent of expensive world generation.
        - Responsive even when refinement is incomplete.
        - Operates at display refresh rate.
        - Does not normally trigger synchronous world evaluation.

  conceptual_pipeline:
    - semantic_world
    - demand_driven_evaluation
    - persistent_perceptual_field
    - presentation
    - subjective_experience

  architectural_goal: >
    Most frames should require little more than sampling existing
    information, evaluating inexpensive temporal functions and
    compositing the resulting image.


spherical_perceptual_field:

  definition: >
    A representation of the visible contribution of the world in every
    direction from a particular observer position.

  conceptual_signature:
    inputs:
      - observer_position
      - direction
      - time
      - desired_precision
    output: perceived_radiance_or_colour

  mathematical_interpretation: >
    The final image can be understood as a function over spherical
    direction and time, parameterized by the world and observer
    position.

  not_required:
    - A fully materialized spherical framebuffer.
    - A complete image at maximum resolution.
    - A uniform representation for every direction.
    - A uniform update frequency.
    - A conventional scene graph containing all visible objects.
    - A complete representation of hidden geometry.

  possible_representations:
    - Static colour textures.
    - Material property textures.
    - Surface normal fields.
    - Depth or distance fields.
    - Directional lighting response fields.
    - Visibility masks.
    - Analytic functions.
    - Procedural texture functions.
    - Animated layers.
    - Sparse dynamic geometry.
    - Astronomical background assets.

  design_caution: >
    Heterogeneity is useful, but a generalized polymorphic spherical
    execution engine could introduce more complexity than it removes.
    Begin with a small number of concrete representations and extract
    abstractions only after their usefulness is demonstrated.


persistent_coarse_world:

  insight: >
    A complete low-resolution representation of the world should
    always be available once initial world evaluation has completed.

  properties:
    - Covers the entire sphere.
    - Has predictable and small memory requirements.
    - Remains resident.
    - Is independent of current viewing direction.
    - Provides a fallback for all missing finer detail.
    - Is never evicted merely to make room for refinement.

  user_experience:
    opening_world: >
      Display a complete approximate world as soon as its coarse
      representation is available.

    turning: >
      Immediately sample existing information in the new direction.

    zooming: >
      Immediately magnify existing information while requesting
      additional detail.

    remaining_still: >
      Progressively improve the visible region until sufficient
      fidelity has been achieved.

    resource_pressure: >
      Remove fine detail without creating holes or blocking display.

  important_distinction: >
    Coarse coverage need not mean a single baked colour image.
    Independent components may each have their own coarse
    representation or inexpensive analytic fallback.


hierarchical_refinement:

  objective: >
    Represent detail as incremental refinement of persistent
    lower-resolution information.

  candidate_structure:
    type: sparse_nested_image_pyramid
    spatial_domain: sphere
    refinement_ratio: 2
    root_coverage: complete
    fine_coverage: demand_driven

  possible_spherical_parameterizations:
    - Equirectangular coordinates.
    - Cube map faces.
    - Octahedral mapping.
    - Other hierarchical spherical partitions.

  selection_criteria:
    - Simple parent-child relationships.
    - Predictable memory usage.
    - Efficient GPU sampling.
    - Minimal seam artifacts.
    - Reasonable behaviour near poles.
    - Compatibility with existing Bedrock code.
    - Straightforward page addressing.

  invariants:
    - Every direction has a valid fallback.
    - Missing refinement never prevents rendering.
    - Parent information remains useful after children are generated.
    - Refinement does not change the underlying identity of the world.
    - Eviction reduces fidelity rather than availability.
    - Expensive refinement occurs asynchronously or incrementally.
    - Refinement work is bounded by explicit budgets.

  parent_fallback:
    behaviour: >
      If the desired page is unavailable, sample the closest available
      ancestor or an appropriate analytic fallback.

  transitions:
    concerns:
      - Visible popping.
      - Spatial seams.
      - Temporal flickering.
      - Inconsistent silhouettes.
      - Inconsistent material appearance.

    candidate_solutions:
      - Crossfade between parent and child representations.
      - Stable deterministic sampling.
      - Conservative coarse silhouettes.
      - Consistent filtering across levels.
      - Shared edge samples where useful.

  important_caveat: >
    Refinement may reveal objects or details absent from the coarse
    representation. Coarse information need not be exact, but it must
    remain consistent enough to avoid distracting changes.


lazy_form_evaluation:

  insight: >
    Semantic existence does not imply computational realization.

  form_model:
    form: >
      An abstract definition of a kind of thing, including its
      properties, behaviour and potential structure.

    situated_form: >
      A concrete occurrence of a Form within the semantic world.

    realization: >
      Computational information produced to answer a particular
      question about a Form at a particular precision.

  proposed_evaluation_contract:
    illustrative_signature: >
      evaluate(form, region, requested_properties,
      spatial_precision, temporal_precision, context)

    possible_requested_properties:
      - Bounds.
      - Silhouette.
      - Coverage.
      - Aggregate colour.
      - Material distribution.
      - Surface position.
      - Surface normal.
      - Distance.
      - Lighting response.
      - Shadow contribution.
      - Reflection contribution.
      - Child Forms.
      - Detailed geometry.

  principles:
    - A Form should answer inexpensive questions inexpensively.
    - Evaluating a Form must not imply evaluating all its children.
    - Requested properties should determine necessary computation.
    - Precision should determine necessary computation.
    - Child identities should remain stable across refinements.
    - Different representations should describe the same underlying
      semantic entity.
    - Procedural details should be deterministic where appropriate.

  examples:

    mountain:
      coarse:
        - Approximate bounds.
        - Silhouette.
        - Dominant colour.
        - Broad atmospheric contribution.
      intermediate:
        - Major ridges.
        - Valleys.
        - Cliffs.
        - Vegetation distributions.
      fine:
        - Individual rocks.
        - Surface cracks.
        - Small plants.
        - Detailed material structure.

    forest:
      coarse:
        - Canopy silhouette.
        - Aggregate colour.
        - Approximate coverage.
      intermediate:
        - Canopy texture.
        - Tree density.
        - Groups of trees.
      fine:
        - Individual trees.
        - Branches.
        - Leaves where perceptible.

    meadow:
      coarse:
        - Coverage.
        - Colour.
        - Aggregate wind response.
      intermediate:
        - Grass patches.
        - Variation in density and height.
      fine:
        - Individual blades.
        - Flowers.
        - Local deformation.

  complementary_hierarchies:
    semantic_hierarchy: >
      Describes what exists and how Forms relate to one another.

    perceptual_hierarchy: >
      Describes which directions and spatial frequencies have
      sufficient perceptual information.

    relationship: >
      Perceptual demand determines which portions of the semantic
      hierarchy must be evaluated and at what precision.

  desired_result: >
    A world containing millions or billions of potential entities
    may require realization of only a tiny fraction of them.


occlusion:

  insight: >
    The fixed observer position makes static occlusion unusually
    valuable. Hidden geometry does not normally become visible
    through camera rotation or magnification.

  opportunities:
    - Reject permanently hidden regions.
    - Avoid generating occluded surface details.
    - Avoid instantiating hidden child Forms.
    - Avoid allocating perceptual storage for hidden surfaces.
    - Reuse static visibility across frames.
    - Reuse visibility across lighting changes.

  candidate_techniques:
    - Hierarchical angular bounds.
    - Conservative horizon tests.
    - Observer-relative depth fields.
    - Front-to-back Form evaluation.
    - Hierarchical occlusion masks.
    - Early termination when opaque coverage is established.

  distinction:
    direct_visibility: >
      Whether a Form contributes directly to light reaching the
      observer.

    indirect_contribution: >
      Whether a Form affects another visible Form through shadows,
      reflections, illumination or environmental behaviour.

  exceptions:
    - Hidden objects casting visible shadows.
    - Hidden objects appearing in water reflections.
    - Hidden objects contributing indirect illumination.
    - Moving occluders exposing previously hidden regions.
    - Transparent or partially transparent materials.
    - Changes to observer position.
    - World edits changing visibility.

  rule: >
    Do not equate invisibility with irrelevance. Evaluate hidden
    Forms only to the precision required by their actual indirect
    contributions.

  potential_result: >
    Entire portions of the semantic world may remain unrealized
    throughout the lifetime of an ordinary experience.


spatial_and_temporal_independence:

  insight: >
    Spatial complexity, temporal complexity and presentation
    frequency are independent dimensions.

  examples:
    mountain:
      spatial_complexity: potentially_high
      temporal_complexity: extremely_low
      primary_changes:
        - Lighting.
        - Atmospheric conditions.

    sun:
      spatial_complexity: low
      temporal_complexity: continuously_changing
      representation: analytic_position_and_appearance

    distant_grass:
      spatial_complexity: low_to_medium
      temporal_complexity: moderate
      representation: aggregate_animated_field

    nearby_grass:
      spatial_complexity: potentially_high
      temporal_complexity: high
      representation: local_procedural_deformation

    milky_way:
      spatial_complexity: high
      intrinsic_temporal_complexity: extremely_low
      apparent_motion: coordinate_transformation

    water:
      spatial_complexity: variable
      temporal_complexity: high
      representation: static_properties_plus_dynamic_surface_function

    clouds:
      spatial_complexity: variable
      temporal_complexity: moderate
      representation: evolving_procedural_field

  principle: >
    A 120 Hz display does not require a 120 Hz simulation of the
    universe.

  candidate_update_strategies:
    - Evaluate once and retain indefinitely.
    - Evaluate only when dependencies change.
    - Evaluate periodically.
    - Evaluate when an error threshold is exceeded.
    - Interpolate between infrequent evaluations.
    - Evaluate inexpensive functions every frame.
    - Evaluate only when visible.
    - Evaluate only when indirectly contributing.

  temporal_precision:
    possible_inputs:
      - Apparent speed.
      - Current magnification.
      - Spatial frequency.
      - Contrast.
      - Visibility.
      - Expected perceptual error.
      - Current computational budget.


animation:

  overarching_strategy: >
    Prefer transformations of persistent information over
    regeneration of information.

  categories:

    coordinate_transformation:
      description: >
        Existing information is sampled using changing coordinates.

      examples:
        - Celestial rotation.
        - Cloud translation.
        - Moving procedural wind patterns.
        - Animated texture coordinates.

    parameterized_appearance:
      description: >
        Persistent information is combined with changing parameters
        to produce the current appearance.

      examples:
        - Terrain lighting.
        - Atmospheric colour.
        - Water ripples.
        - Vegetation movement.
        - Stellar scintillation.

    local_geometric_deformation:
      description: >
        A small amount of geometry or projected structure is
        dynamically deformed.

      examples:
        - Nearby grass blades.
        - Tree branches.
        - Flowers.
        - Leaves.

    independent_transient_objects:
      description: >
        Temporary phenomena are evaluated and composited without
        invalidating unrelated persistent information.

      examples:
        - Shooting stars.
        - Birds.
        - Falling leaves.
        - Insects.
        - Floating debris.

    structural_change:
      description: >
        A change genuinely alters the underlying world or its
        visibility and requires localized reevaluation.

      examples:
        - Editing terrain.
        - Moving an opaque object.
        - Changing observer position.
        - Altering a Form's structure.

  goal: >
    Most ordinary animation should fall into the first four
    categories rather than structural change.


lighting:

  insight: >
    Cache what a surface is and how it responds to illumination,
    rather than exclusively caching its current final colour.

  candidate_persistent_information:
    - Surface coverage.
    - Material identity.
    - Base colour or albedo.
    - Surface normal.
    - Surface distance.
    - Roughness.
    - Ambient occlusion.
    - Directional visibility.
    - Atmospheric parameters.
    - Other compact lighting response coefficients.

  dynamic_inputs:
    - Solar direction.
    - Solar intensity.
    - Solar colour.
    - Lunar direction and intensity.
    - Sky illumination.
    - Atmospheric conditions.
    - Local dynamic lights.

  desired_behaviour:
    - Time changes do not invalidate static geometry.
    - Solar motion does not invalidate material information.
    - Lighting evaluation is independent of terrain realization.
    - Lighting resolution can differ from material resolution.
    - Lighting update frequency can differ from display frequency.

  possible_strategies:

    analytic_relighting:
      description: >
        Evaluate inexpensive lighting functions using persistent
        surface information.

    compact_response_fields:
      description: >
        Store compressed representations of how surfaces respond
        to illumination from different directions.

    hierarchical_lighting:
      description: >
        Evaluate broad lighting at coarse resolution and refine
        only where visible differences justify the expense.

    hybrid_colour_baking:
      description: >
        Retain final colour where lighting is stable, but preserve
        enough response information to support inexpensive changes
        when necessary.

  open_questions:
    - What information is already encoded in Bedrock response pages?
    - Can response precision be reduced without visible degradation?
    - Can response information be represented in fewer channels?
    - Can some responses be evaluated analytically instead of stored?
    - When is a final colour cache actually beneficial?
    - Can lighting and material information share a hierarchy without
      requiring identical resolution?


shadows:

  challenge: >
    A fixed observer does not imply fixed illumination visibility.
    Moving sunlight changes which visible surfaces are shadowed.

  candidate_approach:
    static_directional_visibility: >
      Precompute compact information about the directions from
      which each relevant surface receives unobstructed light.

    local_horizon: >
      Represent surrounding occluding geometry as a directional
      horizon where this is sufficient to determine direct
      sunlight visibility.

    dynamic_evaluation: >
      Evaluate the current solar direction against persistent
      visibility information.

  potential_representations:
    - Horizon elevation as a function of azimuth.
    - Directional visibility bitfields.
    - Low-resolution angular samples.
    - Compressed directional response coefficients.
    - Hierarchical shadow fields.
    - Local dynamic shadow maps where necessary.

  optimizations:
    - Shadow resolution need not match colour resolution.
    - Shadow updates need not occur every frame.
    - Broad shadow movement may be interpolated.
    - Distant shadows may tolerate substantial approximation.
    - Refine shadow boundaries where contrast makes errors visible.

  limitations:
    - A simple horizon function cannot represent every kind of
      occluder or overhang.
    - Vegetation may produce complicated directional visibility.
    - Dynamic occluders require additional handling.
    - Accurate soft shadows may require richer information.
    - Hidden Forms may still need coarse evaluation as shadow casters.

  research_goal: >
    Determine the smallest persistent representation that permits
    convincing continuous changes in illumination without repeatedly
    evaluating static terrain geometry.


water:

  insight: >
    Separate the persistent properties of a body of water from
    its instantaneous optical appearance.

  persistent_information:
    - Water coverage.
    - Mean surface elevation.
    - Depth.
    - Shoreline.
    - Underlying terrain.
    - Base optical properties.
    - Flow direction where applicable.

  dynamic_information:
    - Wave phase.
    - Surface displacement.
    - Surface normals.
    - Ripples.
    - Reflections.
    - Refraction.
    - Specular highlights.
    - Foam where appropriate.

  candidate_approach:
    - Evaluate inexpensive procedural wave functions.
    - Derive instantaneous surface normals.
    - Sample celestial illumination.
    - Approximate surrounding terrain reflections.
    - Refine reflection information only where perceptible.
    - Composite water independently from static terrain.

  distance_dependent_representation:
    distant:
      - Aggregate roughness.
      - Broad reflection.
      - Animated specular variation.

    intermediate:
      - Procedural wave normals.
      - More detailed reflections.
      - Shoreline effects.

    near:
      - Local displacement.
      - Refraction.
      - Detailed surface interactions.

  important_limitation: >
    The observer-centred perceptual sphere is not generally an exact
    reflection environment for every water surface point. Accurate
    reflections may require additional spatial information, local
    probes, geometry queries or other approximations.

  goal: >
    Water should appear continuously alive without requiring
    regeneration of unrelated static terrain information.


vegetation:

  insight: >
    Vegetation animation should be represented at the level at
    which its movement is perceptible.

  persistent_information:
    - Plant identity.
    - Placement.
    - Density.
    - Height distribution.
    - Material properties.
    - Canopy structure.
    - Wind responsiveness.

  dynamic_information:
    - Wind direction.
    - Wind intensity.
    - Gusts.
    - Local deformation.
    - Moving highlights.
    - Moving silhouettes.

  levels:

    distant:
      representation: aggregate_field
      possible_effects:
        - Moving colour patterns.
        - Changing highlights.
        - Broad canopy motion.
      avoid:
        - Individual plant instantiation.
        - Individual leaf geometry.

    intermediate:
      representation: clustered_procedural_structure
      possible_effects:
        - Moving tree crowns.
        - Grass clump deformation.
        - Local silhouette changes.

    near:
      representation: individual_procedural_forms
      possible_effects:
        - Blade movement.
        - Branch movement.
        - Leaf movement.
        - Detailed occlusion.

  wind_field:
    description: >
      A shared spatially and temporally varying environmental
      function that vegetation samples according to its location
      and responsiveness.

    benefits:
      - Coherent movement across the landscape.
      - Minimal per-object simulation state.
      - Deterministic evaluation.
      - Natural spatial variation.
      - Compatibility with lazy realization.


atmosphere_and_clouds:

  atmosphere:
    candidate_strategy: >
      Evaluate atmospheric appearance independently of static
      terrain, using persistent distance information and changing
      environmental parameters where appropriate.

    dynamic_inputs:
      - Solar position.
      - Atmospheric density.
      - Haze.
      - Weather.
      - Time of day.

    considerations:
      - Atmospheric scattering may affect both sky and terrain.
      - Distant terrain appearance can be dominated by atmosphere.
      - Atmospheric resolution need not equal terrain resolution.

  clouds:
    candidate_strategy: >
      Maintain independently evolving cloud fields or layers,
      using coordinate transformations and procedural evolution
      rather than rebaking the complete sky.

    possible_representations:
      - Procedural density fields.
      - Layered cloud textures.
      - Sparse volumetric representations.
      - Analytic cloud approximations.

    indirect_contributions:
      - Cloud shadows.
      - Changes to diffuse illumination.
      - Changes to reflected sky appearance.

    principle: >
      Cloud movement should not invalidate unrelated celestial
      or terrain geometry information.


astronomy:

  vision: >
    The stars should be real stars. The Milky Way should be the
    real Milky Way to the extent that available astronomical
    knowledge permits. The observer should be able to travel
    through astronomical space and experience the corresponding
    changes in the sky.

  requirements:
    - Accurate familiar terrestrial night sky.
    - Real stellar positions where known.
    - Realistic stellar brightness and colour.
    - Astronomically meaningful coordinate systems.
    - Correct celestial rotation.
    - Meaningful changes with observer location.
    - Stellar parallax during astronomical travel.
    - Realistic galactic structure.
    - Efficient ordinary terrestrial rendering.
    - Support for exceptional changes in galactic position.

  research_required:
    - Investigate original Landfall sky implementation.
    - Identify the original astronomical libraries and datasets.
    - Determine what existing Phylomorph code already supports.
    - Investigate Gaia and other stellar catalogues.
    - Investigate observational all-sky imagery.
    - Investigate three-dimensional galactic dust maps.
    - Investigate scientifically informed galactic models.
    - Investigate dataset licensing and redistribution constraints.

  representations:

    stellar_catalogue:
      role: authoritative_discrete_stellar_information

      possible_properties:
        - Stable stellar identity.
        - Three-dimensional position where known.
        - Apparent magnitude.
        - Intrinsic luminosity where known.
        - Colour or spectral information.
        - Proper motion.
        - Distance uncertainty.

      candidate_sources:
        - Gaia.
        - Hipparcos.
        - Other astronomical catalogues.

      rendering_strategy: >
        Represent individually perceptible stars as sparse
        astronomical objects rather than necessarily baking
        every star into a background texture.

    galactic_structure:
      role: extended_astronomical_environment

      components:
        - Stellar density.
        - Galactic disk.
        - Galactic bulge.
        - Spiral structure.
        - Interstellar dust.
        - Nebulae.
        - Unresolved stellar populations.

      representation: >
        A combination of observational data and scientifically
        informed procedural reconstruction.

    celestial_background:
      role: observer_relative_derived_asset

      description: >
        A baked or progressively generated representation of
        diffuse astronomical appearance from a particular
        position in astronomical space.

      characteristics:
        - Not the authoritative astronomical model.
        - Reusable across ordinary camera movement.
        - Reusable across celestial rotation.
        - Potentially persistent across application sessions.
        - Potentially downloadable.
        - Hierarchically refinable where useful.

  earth_default:

    strategy: >
      Provide a high-quality observationally derived celestial
      background corresponding to the ordinary position of Earth.

    properties:
      - Precomputed.
      - Downloadable or bundled depending on size.
      - Highly reusable.
      - Independent of terrestrial camera orientation.
      - Independent of ordinary terrestrial time progression.

    dynamic_evaluation:
      - Rotate celestial coordinates according to time and location.
      - Evaluate sun and moon positions.
      - Evaluate planetary positions where supported.
      - Apply atmospheric appearance.
      - Composite individual astronomical objects.

    goal: >
      Ordinary astronomical rendering from Earth should require
      almost no expensive world evaluation.

  astronomical_travel:

    insight: >
      Changing galactic position is expected to be extremely
      infrequent compared with ordinary camera movement and
      terrestrial time progression.

    strategy:
      - Treat observer relocation as a distinct operation.
      - Reuse astronomical information that remains valid.
      - Recalculate individually positioned nearby stars.
      - Preserve distant background information where approximation
        remains acceptable.
      - Progressively regenerate diffuse galactic appearance.
      - Cache or persist generated celestial assets.

    parallax:
      nearby_stars: potentially_large_apparent_motion
      distant_stars: relatively_small_apparent_motion
      diffuse_background: location_dependent_regeneration

    possible_optimization: >
      Determine whether an existing astronomical background remains
      perceptually adequate at the new observer position before
      generating a replacement.

    transitional_behaviour:
      - Maintain a usable celestial representation during travel.
      - Progressively improve location-specific appearance.
      - Avoid requiring a complete high-resolution regeneration
        before displaying the new location.

  astronomical_asset_distribution:

    candidate_model:
      - Bundle a minimal astronomical representation.
      - Download high-quality Earth assets when required.
      - Download other predefined location assets when available.
      - Generate arbitrary location assets locally where feasible.
      - Optionally support external generation of expensive assets.
      - Persist useful generated assets locally.

    asset_identity:
      candidate_dependencies:
        - Astronomical observer position.
        - Dataset version.
        - Galactic model version.
        - Requested resolution.
        - Generation algorithm version.
        - Relevant physical parameters.

    considerations:
      - Asset size.
      - Compression.
      - GPU texture format support.
      - Offline operation.
      - Browser storage limits.
      - Native application storage.
      - Deterministic generation.
      - Avoiding duplication of individually rendered stars.

  scientific_accuracy:

    distinction:
      earth_sky: observationally_constrained
      nearby_stellar_space: partially_observationally_constrained
      arbitrary_galactic_viewpoints: necessarily_reconstructed

    limitation: >
      Humanity does not possess a complete and precise
      three-dimensional catalogue of every star, dust cloud
      and luminous structure in the Milky Way.

    requirement: >
      Preserve the distinction between observed astronomical
      information and procedurally reconstructed information.


transient_phenomena:

  insight: >
    Temporary phenomena should be independent contributors to
    the perceptual field.

  examples:
    shooting_star:
      properties:
        - Start time.
        - Duration.
        - Trajectory.
        - Brightness.
        - Colour.
        - Trail evolution.

    bird:
      properties:
        - Position or angular trajectory.
        - Appearance.
        - Motion.
        - Distance.
        - Occlusion relationship.

    falling_leaf:
      properties:
        - Local trajectory.
        - Rotation.
        - Appearance.
        - Wind response.
        - Depth.

  requirements:
    - Cheap creation and removal.
    - No unrelated cache invalidation.
    - Correct or convincing compositing.
    - Appropriate depth and occlusion.
    - Evaluation only during relevant time intervals.
    - Support for deterministic or stochastic event generation.

  implementation_options:
    - Analytic angular trajectories.
    - Sparse sprites.
    - Small local geometry.
    - Procedural trails.
    - Lightweight particle systems.

  principle: >
    A shooting star should not cause the sky, terrain or
    astronomical background to be regenerated.


dependency_driven_invalidation:

  insight: >
    Validity belongs to individual pieces of information and
    their dependencies, not necessarily to complete image pages
    or complete frames.

  examples:

    camera_rotation:
      remains_valid:
        - Semantic world.
        - Static visibility.
        - Existing spherical refinement.
        - Materials.
        - Astronomical background.
      required_work:
        - Change presentation coordinates.
        - Request missing detail if useful.

    zoom:
      remains_valid:
        - Existing coarse information.
        - Existing fine information.
        - Semantic identities.
      required_work:
        - Request finer information where necessary.

    time_change:
      remains_valid:
        - Static geometry.
        - Material properties.
        - Static Form identities.
        - Static visibility.
        - Intrinsic astronomical background.
      required_work:
        - Evaluate changed temporal functions.
        - Update affected dynamic contributions.

    wind_change:
      remains_valid:
        - Terrain.
        - Plant identity.
        - Plant placement.
        - Static material properties.
      required_work:
        - Evaluate changed deformation and appearance.

    solar_position_change:
      remains_valid:
        - Static geometry.
        - Materials.
        - Static directional visibility.
      required_work:
        - Evaluate changed illumination.
        - Evaluate changed shadow coverage.

    mountain_edit:
      remains_valid:
        - Unrelated Forms.
        - Independent astronomical information.
        - Unaffected perceptual regions.
      required_work:
        - Reevaluate affected visibility.
        - Reevaluate affected perceptual regions.
        - Reevaluate dependent shadows and reflections.

    observer_relocation:
      remains_valid:
        - Semantic world.
        - Observer-independent procedural identities.
        - Observer-independent material information.
      required_work:
        - Reevaluate observer-relative visibility.
        - Reevaluate projected information.
        - Reuse compatible information where possible.

    galactic_relocation:
      remains_valid:
        - Local landscape if unchanged.
        - Stellar catalogue.
        - Galactic semantic model.
      required_work:
        - Update astronomical observer coordinates.
        - Update stellar projections.
        - Regenerate or load celestial background if necessary.

  candidate_implementation:
    - Explicit dependency categories.
    - Stable content identities.
    - Versioned world regions.
    - Small dependency keys.
    - Deterministic procedural evaluation.
    - Localized invalidation.
    - Separate representations for independently changing information.

  caution: >
    A comprehensive fine-grained reactive dependency graph could
    become expensive and difficult to reason about. Prefer simple
    explicit dependencies until more elaborate tracking is
    demonstrated to be necessary.


perceptual_error_and_scheduling:

  insight: >
    Computation should be allocated according to the expected
    improvement in subjective experience.

  candidate_priority_factors:
    - Current visibility.
    - Current magnification.
    - Projected size.
    - Existing approximation error.
    - Contrast.
    - Silhouette importance.
    - Motion.
    - Distance from current viewing direction.
    - Likelihood of imminent visibility.
    - Cost of refinement.
    - Available memory.
    - Available computational budget.

  conceptual_priority: >
    Expected perceptual improvement divided by the cost of
    producing that improvement.

  scheduling:
    - Maintain complete coarse coverage.
    - Prioritize visible regions.
    - Prioritize high-error regions.
    - Refine progressively.
    - Cancel or deprioritize obsolete requests.
    - Avoid blocking presentation.
    - Respect explicit resource budgets.
    - Stop when further refinement is not meaningfully useful.

  speculative_prefetch:
    possible_inputs:
      - Camera angular velocity.
      - Zoom direction.
      - Nearby spherical regions.
      - Previously visited regions.
      - Likely navigation behaviour.

    constraint: >
      Prefetching must not displace more valuable currently
      visible information or create excessive speculative work.

  temporal_scheduling:
    - Update fast-changing inexpensive functions continuously.
    - Update expensive slow-changing fields infrequently.
    - Interpolate where appropriate.
    - Suspend invisible dynamic work when safe.
    - Resume from current time rather than simulating every
      missed intermediate frame where possible.

  desired_idle_behaviour: >
    Once sufficient fidelity has been achieved, expensive world
    evaluation should cease. Only inexpensive ongoing animation
    and presentation should remain.


memory_architecture:

  objective: >
    Make memory usage proportional to perceptually useful
    information rather than potential world complexity.

  existing_bedrock_baseline:

    context: >
      Figures from the preceding repository review. They describe
      the reviewed implementation and are not new measurements
      performed for this document.

    response_atlas:
      approximate_size_mib: 126
      page_count: 992
      bytes_per_sample: 8

    colour_atlas:
      approximate_size_mib: 122
      page_count: 1920
      bytes_per_sample: 4

    milky_way_texture:
      approximate_size_mib: 72
      dimensions:
        width: 8192
        height: 2304
      format: rg16float

    combined_approximate_size_mib: 320

    observations:
      - Large fixed allocations dominate memory consumption.
      - Warm-cache performance is already promising.
      - Wide views and zoom changes can create page churn.
      - Current eviction improvements reduce but do not eliminate
        regeneration.
      - Astronomical texture storage is a significant independent
        memory cost.

  candidate_changes:

    persistent_coarse_coverage:
      description: >
        Reserve a small amount of memory for complete coarse
        coverage and allocate remaining memory to sparse refinement.

    terrain_only_storage:
      description: >
        Avoid allocating terrain response or colour pages for
        regions whose appearance can be produced analytically
        or by independent sky representations.

    compact_response_encoding:
      description: >
        Investigate lower-precision or more specialized encodings
        for persistent lighting response information.

    independent_component_resolution:
      description: >
        Avoid requiring geometry, material, lighting, shadows
        and final colour to occupy identically sized representations.

    optional_final_colour_storage:
      description: >
        Retain final colour only where it demonstrably improves
        performance enough to justify the memory cost.

    compressed_astronomical_assets:
      description: >
        Investigate lower precision, reduced resolution and
        GPU-native texture compression for diffuse astronomical
        backgrounds.

      caution: >
        Compression must preserve subtle low-light gradients,
        dynamic range and astronomical appearance. GPU format
        availability varies by platform.

    bounded_refinement_pool:
      description: >
        Use explicit memory budgets for fine information, with
        parent fallback when pages are evicted.

  illustrative_target:
    gpu_memory_mib: 100
    status: aspirational
    qualification: >
      A useful experimental target rather than a demonstrated
      requirement or prediction.

  eviction_principles:
    - Never evict essential coarse coverage.
    - Prefer evicting low-value refinement.
    - Account for current perceptual relevance.
    - Account for regeneration cost.
    - Avoid unnecessary duplication.
    - Avoid scanning large structures for every allocation
      if simpler bounded structures are sufficient.

  persistent_storage:
    candidates:
      - Astronomical background assets.
      - Expensive deterministic world evaluations.
      - Coarse world representations.
      - Frequently reused procedural assets.

    caution: >
      Persistent disk caching should be introduced only where
      regeneration cost justifies serialization, versioning
      and storage complexity.


cache_reconsideration:

  current_conceptual_pipeline:
    - World.
    - Response cache.
    - Colour cache.
    - Display.

  proposed_conceptual_pipeline:
    - Semantic world.
    - Persistent perceptual representation.
    - Presentation.

  insight: >
    The distinction between multiple caches may be an artifact
    of the current rendering pipeline rather than an essential
    property of the problem.

  possible_direction: >
    Treat retained information as progressively materialized
    parts of the perceptual field, with representations selected
    according to their dependencies and computational value.

  clarification: >
    This does not mean eliminating caching as a computational
    technique. It means reconsidering whether multiple large,
    uniform, independently managed caches are the simplest
    expression of the architecture.

  questions:
    - Which retained information is genuinely necessary?
    - Which information can be reconstructed cheaply?
    - Which information remains useful across lighting changes?
    - Which information is duplicated between representations?
    - Which representations should be sparse?
    - Which representations should be hierarchical?
    - Which representations should be analytic?
    - Which representations should remain independently managed?

  simplicity_constraint: >
    Do not replace two straightforward caches with an elaborate
    generalized representation framework unless experiments
    demonstrate a substantial benefit.


performance_model:

  ordinary_frame:
    expected_operations:
      - Determine presentation coordinates.
      - Sample available perceptual information.
      - Evaluate inexpensive temporal functions.
      - Evaluate necessary lighting.
      - Composite independent contributions.
      - Display.

    operations_to_avoid:
      - Rebuilding the semantic world.
      - Reinstantiating static Forms.
      - Recalculating static visibility.
      - Regenerating unchanged terrain.
      - Regenerating astronomical backgrounds.
      - Synchronous refinement.
      - Unbounded page generation.
      - Unnecessary CPU-GPU synchronization.

  camera_rotation:
    ideal_cost: approximately_constant_per_display_pixel
    additional_work: optional_asynchronous_refinement

  zoom:
    ideal_immediate_cost: approximately_constant_per_display_pixel
    additional_work: budgeted_hierarchical_refinement

  ordinary_time_progression:
    ideal_cost: inexpensive_dynamic_evaluation
    avoid: wholesale_static_world_regeneration

  world_edit:
    ideal_cost: proportional_to_affected_information
    avoid: global_invalidation_when_unnecessary

  observer_relocation:
    expected_cost: potentially_significant
    strategy: progressive_reconstruction_and_reuse

  astronomical_relocation:
    expected_cost: potentially_significant
    strategy: load_or_generate_location_dependent_assets

  important_distinction: >
    Rare expensive operations are acceptable when ordinary
    continuous interaction remains inexpensive and responsive.


experimental_plan:

  methodology:
    - Preserve Bedrock as a reference implementation.
    - Establish reproducible visual and performance baselines.
    - Build narrowly scoped experimental implementations.
    - Prefer experiments that remove entire classes of work.
    - Compare complexity as well as runtime performance.
    - Test on mobile hardware early.
    - Avoid committing to abstractions before experiments succeed.

  experiment_1:

    name: persistent_spherical_pyramid

    priority: highest

    hypothesis: >
      Complete coarse coverage with nested sparse refinement
      can eliminate blocking page generation, substantially
      reduce cache churn and enable much smaller memory budgets.

    implementation:
      - Generate a complete coarse terrain representation.
      - Introduce strictly nested refinement levels.
      - Keep coarse coverage permanently resident.
      - Sample ancestors when finer pages are missing.
      - Refine within a fixed per-frame or time budget.
      - Implement simple bounded eviction.
      - Test continuous rotation and aggressive zooming.

    measurements:
      - Time to first complete image.
      - Frame time p50.
      - Frame time p95.
      - Frame time p99.
      - Peak GPU memory.
      - Steady-state GPU memory.
      - Pages generated.
      - Pages regenerated.
      - Evictions.
      - Time to sufficient fidelity.
      - Visible refinement artifacts.
      - Implementation complexity.

    success_criteria:
      - Camera movement never waits for fine detail.
      - Eviction never creates missing imagery.
      - Memory can be substantially reduced.
      - Zooming remains responsive.
      - Static views converge and cease expensive evaluation.

  experiment_2:

    name: independently_animated_sphere

    priority: high

    hypothesis: >
      A visually rich animated landscape can be produced by
      independently evolving representations without repeatedly
      regenerating static terrain information.

    implementation:
      - Persistent static terrain representation.
      - Independent astronomical background.
      - Analytically moving sun.
      - Continuously changing terrain illumination.
      - Procedural animated water.
      - Aggregate wind-driven vegetation.
      - Independent transient shooting stars.

    measurements:
      - Terrain reevaluation count.
      - Lighting evaluation cost.
      - Water evaluation cost.
      - Animation evaluation cost.
      - Memory consumption by component.
      - CPU frame cost.
      - GPU frame cost.
      - Visual quality during continuous time progression.

    success_criteria:
      - Static terrain geometry is not regenerated during
        ordinary animation.
      - Components evolve independently.
      - Continuous time progression remains inexpensive.
      - Memory is not dominated by redundant representations.

  experiment_3:

    name: demand_driven_forms

    priority: high

    hypothesis: >
      Explicit precision and property requests can prevent
      realization of most potential world complexity.

    implementation:
      - Define a procedural mountain.
      - Define a procedural forest.
      - Define a procedural meadow.
      - Support coarse aggregate evaluation.
      - Support intermediate structural evaluation.
      - Support fine child realization.
      - Add a permanently occluded region.
      - Instrument all realization operations.

    measurements:
      - Potential semantic entity count.
      - Actual realized entity count.
      - Form evaluation count.
      - Child realization count.
      - Memory per level.
      - Computation per level.
      - Occlusion rejection rate.
      - Stability across refinement.

    success_criteria:
      - Distant forests do not instantiate individual trees.
      - Distant grass does not instantiate individual blades.
      - Hidden regions remain unrealized unless indirectly needed.
      - Refinement preserves stable identities.
      - Computational cost scales with perceptual demand.

  experiment_4:

    name: astronomical_reconstruction_and_assets

    priority: independent_research_track

    hypothesis: >
      Real astronomical information can support both an accurate
      terrestrial sky and meaningful astronomical travel while
      keeping ordinary sky rendering extremely inexpensive.

    implementation:
      - Investigate existing Landfall and Phylomorph code.
      - Identify reusable astronomical datasets.
      - Render individually positioned stars.
      - Load an observational Earth background.
      - Separate celestial rotation from background generation.
      - Test relocation through nearby stellar space.
      - Investigate diffuse galactic background generation.
      - Compare asset encodings and compression.

    measurements:
      - Astronomical asset size.
      - GPU memory consumption.
      - Download size.
      - Ordinary frame cost.
      - Relocation computation cost.
      - Positional accuracy.
      - Visual fidelity.
      - Asset generation time.

    success_criteria:
      - Familiar Earth sky is convincingly accurate.
      - Nearby stars exhibit meaningful parallax.
      - Ordinary celestial rotation requires no background rebake.
      - Astronomical assets are reusable and distributable.
      - Scientific limitations are explicitly understood.

  experiment_5:

    name: compact_dynamic_lighting

    priority: high

    hypothesis: >
      A compact persistent lighting response representation can
      support changing solar illumination with substantially less
      memory and regeneration than full colour rebaking.

    implementation:
      - Inspect existing Bedrock response encodings.
      - Establish current relighting costs.
      - Test reduced response precision.
      - Test analytic reconstruction of selected properties.
      - Test compact directional visibility.
      - Test independently resolved shadow fields.
      - Compare continuous solar motion.

    measurements:
      - Bytes per sample.
      - Total GPU memory.
      - Relighting cost.
      - Shadow evaluation cost.
      - Visual error.
      - Temporal artifacts.
      - Shader complexity.

    success_criteria:
      - Significant reduction in persistent response storage.
      - Convincing continuous solar movement.
      - No unnecessary static geometry evaluation.
      - Acceptable shadow quality.
      - Simpler or comparably simple implementation.


benchmarking:

  workloads:
    - Cold world startup.
    - Stationary daylight scene.
    - Stationary night scene.
    - Full 360-degree rotation.
    - Repeated full rotation.
    - Wide-angle low-elevation view.
    - Continuous zoom in.
    - Continuous zoom out.
    - Rapid alternating zoom.
    - Continuous time progression.
    - Sunrise and sunset.
    - Animated water.
    - Animated vegetation.
    - Local world edit.
    - Observer relocation.
    - Astronomical relocation.
    - Artificially constrained memory budget.

  platforms:
    - Desktop browser.
    - Mobile browser.
    - iPhone.
    - Native implementations when available.

  performance_metrics:
    - CPU frame time.
    - GPU frame time.
    - End-to-end frame time.
    - Frame time percentiles.
    - Peak memory.
    - Resident memory.
    - GPU allocation count.
    - GPU upload volume.
    - World evaluation count.
    - Form realization count.
    - Page generation count.
    - Page regeneration count.
    - Cache or refinement hit rate.
    - Time to first useful image.
    - Time to perceptual convergence.
    - Energy consumption where measurable.

  simplicity_metrics:
    - Number of independent storage structures.
    - Number of invalidation mechanisms.
    - Number of special cases.
    - Number of required synchronization points.
    - Amount of mutable state.
    - Number of distinct rendering paths.
    - Code size.
    - Ease of explaining the architecture.
    - Ease of verifying correctness.

  visual_metrics:
    - Silhouette stability.
    - Refinement popping.
    - Texture seams.
    - Temporal flicker.
    - Lighting continuity.
    - Shadow continuity.
    - Astronomical fidelity.
    - Water appearance.
    - Vegetation coherence.

  principle: >
    A performance improvement that substantially increases
    architectural complexity should be evaluated against simpler
    alternatives, not accepted solely because it improves a
    microbenchmark.


adversarial_review:

  risks:

    overgeneralization:
      concern: >
        The perceptual field becomes an elaborate abstract
        framework supporting arbitrary node types, execution
        strategies and dependency graphs.
      mitigation: >
        Implement concrete experiments first. Generalize only
        demonstrated common requirements.

    false_independence:
      concern: >
        Lighting, shadows, reflections, atmosphere and moving
        objects interact. Treating them as completely independent
        could produce incorrect or incoherent imagery.
      mitigation: >
        Represent necessary dependencies explicitly while
        preserving independence wherever it genuinely exists.

    reflection_complexity:
      concern: >
        An observer-relative spherical image cannot answer every
        reflection query originating elsewhere in the world.
      mitigation: >
        Use approximations, local probes or targeted spatial
        evaluation where needed.

    dynamic_occlusion:
      concern: >
        Moving vegetation and objects can reveal surfaces that
        were previously hidden.
      mitigation: >
        Distinguish permanent static occlusion from temporary
        occlusion. Maintain appropriate fallback information.

    refinement_inconsistency:
      concern: >
        Different levels of procedural realization could produce
        visibly different worlds.
      mitigation: >
        Use deterministic identities, nested procedural structure
        and consistent approximation rules.

    coarse_world_cost:
      concern: >
        Generating complete coarse coverage could still be
        expensive for complex worlds.
      mitigation: >
        Require inexpensive coarse Form evaluation and permit
        extremely coarse initial representations.

    temporal_aliasing:
      concern: >
        Infrequent updates can cause flicker, discontinuity or
        incorrect apparent motion.
      mitigation: >
        Use interpolation, temporal error bounds and analytic
        evaluation where appropriate.

    memory_duplication:
      concern: >
        Independent representations could collectively consume
        more memory than the current two-atlas architecture.
      mitigation: >
        Measure every representation independently and eliminate
        redundant information.

    shader_complexity:
      concern: >
        Moving computation from generation into per-pixel
        presentation could increase steady-state GPU cost.
      mitigation: >
        Compare analytic evaluation, cached results and hybrid
        strategies on actual mobile hardware.

    astronomical_data_scale:
      concern: >
        Real astronomical catalogues and galactic models can
        become enormous.
      mitigation: >
        Use perceptual filtering, spatial indexing, magnitude
        thresholds, hierarchical aggregates and downloadable assets.

    scientific_overclaiming:
      concern: >
        Procedurally reconstructed astronomical viewpoints may
        be mistaken for directly observed reality.
      mitigation: >
        Distinguish observational data from reconstruction.

    dependency_tracking_overhead:
      concern: >
        Fine-grained invalidation machinery may consume more
        resources than occasional coarse regeneration.
      mitigation: >
        Begin with simple dependency categories and measure
        whether finer tracking is justified.

    premature_rewrite:
      concern: >
        Replacing Bedrock before validating these hypotheses
        discards a useful and already performant implementation.
      mitigation: >
        Preserve Bedrock and compare narrowly scoped experiments.


open_questions:

  representation:
    - What is the simplest spherical parameterization for a
      persistent hierarchical perceptual field?
    - Which components actually need texture storage?
    - Which components can remain analytic?
    - Which components benefit from sparse geometry?
    - Is a shared hierarchy useful or unnecessarily restrictive?
    - How much coarse information is sufficient for immediate
      presentation?

  forms:
    - What is the minimal useful Form evaluation contract?
    - How should precision be expressed?
    - How should aggregate properties be requested?
    - How can stable identities survive arbitrary refinement?
    - How can procedural structure guarantee consistency between
      aggregate and individual representations?
    - How should indirect contributions be requested?

  lighting:
    - What is the minimum useful lighting response representation?
    - Can existing Bedrock response data be substantially compressed?
    - Can static shadow visibility be represented compactly?
    - Which lighting effects justify persistent storage?
    - When should final colour be retained?

  astronomy:
    - What did Landfall already implement?
    - Which astronomical libraries can be reused?
    - Which real stellar datasets are practical?
    - What observational background is appropriate for Earth?
    - How should diffuse galactic structure be reconstructed?
    - How should arbitrary astronomical positions be represented?
    - Which assets should be bundled, downloaded or generated?

  scheduling:
    - How can perceptual error be estimated cheaply?
    - How should spatial and temporal refinement compete for budget?
    - What information should remain resident?
    - What information should be discarded first?
    - How much speculative refinement is worthwhile?

  architecture:
    - Can the existing response and colour caches be simplified
      into a more direct representation?
    - Can the perceptual field be implemented without introducing
      a generalized framework?
    - Which changes provide the largest improvement for the
      smallest implementation effort?
    - Which existing Bedrock mechanisms become unnecessary?
    - How much computation can disappear by construction?


non_goals:

  - Building a conventional general-purpose 3D game engine.
  - Fully simulating every object in the semantic world.
  - Realizing all Forms before rendering.
  - Maintaining maximum-resolution information in every direction.
  - Updating every component at display refresh rate.
  - Achieving physically exact rendering at arbitrary cost.
  - Requiring continuous network connectivity.
  - Introducing server infrastructure without demonstrated need.
  - Designing a universal reactive rendering framework prematurely.
  - Rewriting working software merely for conceptual elegance.


ultimate_vision:

  statement: >
    Phylomorph should maintain a lazily evaluated, progressively
    refined, temporally evolving representation of everything
    that could be experienced from a particular point in space.

  properties:
    - The semantic world can be effectively unbounded.
    - Computational realization remains finite.
    - Memory consumption remains explicitly bounded.
    - Presentation remains continuously responsive.
    - Detail emerges where attention demands it.
    - Static information persists.
    - Dynamic information evolves independently where possible.
    - Occluded information remains unrealized unless needed.
    - Rare expensive operations are separated from ordinary
      inexpensive experience.
    - Astronomical space is meaningful rather than decorative.
    - The architecture exploits the fixed observer position
      throughout its design.

  architectural_philosophy: >
    Do not construct a universe and then determine which parts
    of it to render. Construct only the information necessary
    for the universe to be experienced.

  desired_end_state: >
    A system in which enormous apparent complexity emerges from
    a surprisingly small amount of persistent information and
    computation, and in which most performance optimizations
    are consequences of the architecture rather than additional
    mechanisms layered upon it.

  guiding_question: >
    What is the least amount of information and computation
    necessary to produce this experience convincingly?

  guiding_rule: >
    Never compute anything that does not contribute meaningfully
    to the experience, and never recompute anything whose
    contribution has not changed.
```
