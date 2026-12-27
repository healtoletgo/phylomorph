# Orientation: the instrument on Arising's Orient button

Shawn, 2026-12-23: "the orientation widget could be much improved", with the specification below, his, verbatim. It
replaces the astrolabe drawn by `astrolabe()` in src/arising/eye.js on `#orient-toggle`.

**Decided by Shawn, 2026-12-23:** the button keeps the name **Orient** (as its panel is named), not the spec's
"Orientation". Built in e5fdcc7c; the sun dot and the pitch/fov aperture of the astrolabe are gone, as the spec shows three
values only. No explorer page.

```yaml
specification:
  name: Phylomorph Orientation Microvisualization
  version: 1.0.0
  status: ready_for_implementation
  project: Phylomorph
  target_demo: Arising
  component: Orientation
  source: consolidated_interactive_orientation_explorer

  intent: >
    Implement a small, immediately comprehensible circular
    instrument communicating orientation in subjective
    space and time.

    The instrument communicates compass heading, time of day,
    and time of year through a combination of bold geometry,
    angular extent, negative space, and luminous color.

    It is an ambient awareness instrument, not a precision
    measuring instrument.

    Activating it opens the richer orientation and navigation
    interface.

  design_philosophy:
    - Radical simplicity
    - Elegance
    - Expressiveness
    - Performance
    - Beauty
    - Immediate intuitive comprehension
    - Minimum necessary visual information
    - Geometry before decoration
    - Avoid computation rather than compensate through caching
    - No computational activity without a meaningful change

  implementation_guidance: >
    Inspect the existing Arising implementation before
    integrating this component.

    Reuse existing application state, navigation actions,
    interaction conventions, accessibility infrastructure,
    and component lifecycle mechanisms wherever appropriate.

    Do not introduce a separate orientation state model,
    independent clock, rendering loop, or general-purpose
    visualization framework solely for this instrument.


production_component:

  responsibility:
    - Display current compass heading
    - Display current time of day
    - Display current time of year
    - Provide access to orientation navigation
    - Remain visually legible across changing world scenes

  non_responsibilities:
    - Astronomical simulation
    - Calendar simulation
    - Advancing time independently
    - Computing sunrise and sunset
    - Computing the position of celestial objects
    - Rendering the world
    - Providing precise numerical readouts visually
    - Managing navigation state
    - Managing the orientation panel itself
    - Maintaining historical orientation values

  metaphor:
    description: >
      A tiny circular obsidian instrument containing luminous
      colored inlays and a single red directional triangle.

      It should feel like a small, elegant instrument belonging
      to the subjective world, rather than a miniature dashboard.

  placement:
    strategy: >
      Integrate into the existing Arising orientation affordance.

      Preserve the surrounding interface's positioning,
      interaction conventions, and responsive layout.

    visual_diameter_css_px: 42
    preferred_touch_target_css_px: 44

    touch_target:
      independent_of_visual_diameter: true
      minimum_preferred_width_css_px: 44
      minimum_preferred_height_css_px: 44
      visible_extra_padding: false

  dimensions:
    default_diameter_css_px: 42
    minimum_supported_diameter_css_px: 16
    maximum_explored_diameter_css_px: 64

    supported_reference_sizes_css_px:
      - 16
      - 24
      - 32
      - 42
      - 48
      - 64

  foundation:
    shape: circle
    background_color: "#080B0D"
    opacity: 1
    border: none
    border_radius: 50%
    material_metaphor: obsidian

    rationale: >
      The instrument supplies its own consistent background
      for meaningful graphical elements.

      Its readability should not depend on the color,
      brightness, complexity, or movement of the world
      behind it.

    prohibited:
      - Transparency
      - Translucency
      - Frosted glass
      - Backdrop filters
      - Blur
      - Texture
      - Decorative gradients
      - Decorative shadows
      - Decorative borders
      - Specular highlights
      - Simulated physical materials

  concentric_layers:
    outside_to_inside:
      - daily_ring
      - annual_ring
      - compass_face

    gap_between_layers_css_px: 0
    separator_thickness_css_px: 0

    rationale: >
      The rings directly abut one another.

      Do not add ornamental concentric outlines or
      decorative spacing.

      A minimal dark separator may be investigated later
      if actual-size accessibility testing establishes
      that it is necessary.

      It is deliberately absent from this implementation.


orientation_state:

  source_of_truth: existing_application_orientation_state

  values:

    heading:
      type: number
      unit: degrees
      convention: clockwise_from_north
      normalized_domain:
        minimum: 0
        maximum_exclusive: 360

      meaning: >
        The direction in which the observer is facing,
        relative to north.

      visualization: >
        Display the direction of north relative to
        the observer's current heading.

    daily_phase:
      type: number
      normalized_domain:
        minimum: 0
        maximum: 1

      meaning: elapsed_fraction_of_current_day

      reference_conversion: "hours / 24"

    annual_phase:
      type: number
      normalized_domain:
        minimum: 0
        maximum: 1

      meaning: elapsed_fraction_of_current_year

      reference_conversion: "day_index / days_in_year"

    calendar:
      source: existing_world_calendar
      explorer_reference_year: 2026
      explorer_reference_days_in_year: 365

  integration_rules:
    - Derive normalized phases from existing application state.
    - Do not create an independent calendar.
    - Do not create an independent clock.
    - Do not independently advance time.
    - Respect authored world time.
    - Respect navigation-driven changes in orientation.
    - Update only when relevant displayed state changes.
    - Preserve continuous values where available.
    - Do not quantize production values to explorer slider steps.

  cyclic_boundaries:
    daily:
      beginning: 0
      end: 1
      behavior: >
        The ring fills throughout the day and becomes empty
        at the beginning of the next day.

    annual:
      beginning: 0
      end: 1
      behavior: >
        The ring fills throughout the year and becomes empty
        at the beginning of the next year.

    heading:
      behavior: >
        Heading is cyclic. Zero and 360 degrees represent
        identical visual orientations.

    transitions:
      animation: none
      interpolation_over_time: none


daily_ring:

  purpose: >
    Communicate the elapsed portion of the current day,
    together with an intuitive impression of the progression
    from night through dawn, daylight, dusk, and night.

  position: outermost

  thickness:
    requested_default_css_px: 5
    configurable: true
    explored_minimum_css_px: 0.5
    explored_maximum_css_px: 6

  geometry:
    shape: annular_sector
    start_angle_degrees: 0
    start_position: twelve_oclock
    direction: clockwise

    angle_formula: "daily_phase * 360"

    outer_radius_formula: "instrument_diameter / 2"

    inner_radius_formula: >
      instrument_diameter / 2 - effective_daily_thickness

    cap_style: flat
    endpoint_marker: none

  elapsed_encoding:
    visible_region: elapsed_portion_only
    unelapsed_region: obsidian_foundation

    examples:
      midnight:
        hours: 0
        angle_degrees: 0
        appearance: empty

      sunrise_reference:
        hours: 6
        angle_degrees: 90
        appearance: quarter_circle

      noon:
        hours: 12
        angle_degrees: 180
        appearance: semicircle

      sunset_reference:
        hours: 18
        angle_degrees: 270
        appearance: three_quarter_circle

      end_of_day:
        hours: 24
        angle_degrees: 360
        appearance: full_circle

  palette:
    gradient_type: conic
    interpolation: continuous
    interpolation_color_space: srgb
    orientation: clockwise_from_twelve_oclock

    stops:
      - angle_degrees: 0
        hours: 0
        color: "#9996F5"
        meaning: midnight

      - angle_degrees: 60
        hours: 4
        color: "#9996F5"
        meaning: predawn

      - angle_degrees: 90
        hours: 6
        color: "#FFAA85"
        meaning: sunrise

      - angle_degrees: 112.5
        hours: 7.5
        color: "#FFE099"
        meaning: morning

      - angle_degrees: 135
        hours: 9
        color: "#87D6FF"
        meaning: daylight

      - angle_degrees: 240
        hours: 16
        color: "#87D6FF"
        meaning: daylight

      - angle_degrees: 270
        hours: 18
        color: "#FFAA85"
        meaning: sunset

      - angle_degrees: 292.5
        hours: 19.5
        color: "#DDA0E5"
        meaning: twilight

      - angle_degrees: 315
        hours: 21
        color: "#9996F5"
        meaning: night

      - angle_degrees: 360
        hours: 24
        color: "#9996F5"
        meaning: midnight

    rationale: >
      Luminous indigo represents night without sacrificing
      contrast against the obsidian foundation.

      Dawn and dusk share warm peach colors.

      Daylight uses luminous sky blue.

      Morning transitions through warm pale gold.

      Evening twilight transitions through lavender.

      The gradient is fixed in angular space. It is revealed
      progressively as time advances.

      Do not stretch the gradient over the currently visible
      portion of the ring.

    astronomical_accuracy: illustrative

    future_extension: >
      The authored world may eventually provide sunrise,
      sunset, twilight, and daylight boundaries.

      If this is introduced, derive the gradient definition
      from authored world state and update it only when
      those boundaries change.

      Do not introduce astronomical computation into
      this component.

  prohibited:
    - Visible unelapsed track
    - Moving dot
    - Endpoint marker
    - Tick marks
    - Numbers
    - Labels
    - Rounded arc caps
    - Pulsing
    - Animated gradients
    - Gradient rotation
    - Gradient stretching


annual_ring:

  purpose: >
    Communicate the elapsed portion of the current year
    and the succession of seasons.

  position: immediately_inside_daily_ring

  thickness:
    requested_default_css_px: 5
    configurable: true
    explored_minimum_css_px: 0.5
    explored_maximum_css_px: 6

  geometry:
    shape: annular_sector
    start_angle_degrees: 0
    start_position: twelve_oclock
    direction: clockwise

    angle_formula: "annual_phase * 360"

    outer_radius_formula: >
      instrument_diameter / 2 - effective_daily_thickness

    inner_radius_formula: >
      instrument_diameter / 2
      - effective_daily_thickness
      - effective_annual_thickness

    cap_style: flat
    endpoint_marker: none

  elapsed_encoding:
    visible_region: elapsed_portion_only
    unelapsed_region: obsidian_foundation

    examples:
      beginning_of_year:
        annual_phase: 0
        angle_degrees: 0
        appearance: empty

      quarter_year:
        annual_phase: 0.25
        angle_degrees: 90
        appearance: quarter_circle

      half_year:
        annual_phase: 0.5
        angle_degrees: 180
        appearance: semicircle

      three_quarter_year:
        annual_phase: 0.75
        angle_degrees: 270
        appearance: three_quarter_circle

      end_of_year:
        annual_phase: 1
        angle_degrees: 360
        appearance: full_circle

  palette:
    gradient_type: hard_stop_conic
    interpolation_between_seasons: none
    boundary_style: abrupt
    orientation: clockwise_from_twelve_oclock

    reference_calendar:
      year: 2026
      days_in_year: 365
      day_index_origin: zero
      convention: approximate_northern_hemisphere_seasons

    segments:

      - season: winter
        start_day_inclusive: 0
        end_day_exclusive: 79
        start_angle_degrees: 0
        end_angle_degrees: 77.917808
        color: "#B8DFFF"

      - season: spring
        start_day_inclusive: 79
        end_day_exclusive: 171
        start_angle_degrees: 77.917808
        end_angle_degrees: 168.657534
        color: "#D0ED9B"

      - season: summer
        start_day_inclusive: 171
        end_day_exclusive: 265
        start_angle_degrees: 168.657534
        end_angle_degrees: 261.369863
        color: "#72D49A"

      - season: autumn
        start_day_inclusive: 265
        end_day_exclusive: 355
        start_angle_degrees: 261.369863
        end_angle_degrees: 350.136986
        color: "#FFAA85"

      - season: winter
        start_day_inclusive: 355
        end_day_exclusive: 365
        start_angle_degrees: 350.136986
        end_angle_degrees: 360
        color: "#B8DFFF"

    angle_conversion: >
      day_index / days_in_year * 360

    rationale: >
      Seasonal boundaries are crisp and categorical.

      Winter uses luminous ice blue.

      Spring uses pale fresh green.

      Summer uses a deeper, richer green.

      Autumn uses warm peach.

      Winter appears on both sides of the calendar
      year boundary.

      The palette is fixed in angular space and is
      progressively revealed throughout the year.

    palette_relationship_to_daily_ring: >
      The two rings need not have mutually exclusive
      palettes.

      Radial position and angular extent distinguish
      their primary meanings.

      Reuse colors where semantically appropriate.

    future_extension: >
      Authored worlds may eventually define their own
      seasons, calendars, seasonal boundaries, and
      corresponding colors.

      Preserve the conceptual distinction between the
      calendar's progression and its visual presentation.

      Do not build a generalized calendar authoring system
      as part of this implementation.

  prohibited:
    - Interpolated seasonal gradients
    - Visible unelapsed track
    - Moving dot
    - Endpoint marker
    - Tick marks
    - Month labels
    - Numbers
    - Rounded arc caps
    - Gradient stretching
    - Decorative seasonal icons


compass_face:

  purpose: >
    Communicate the direction of north relative to
    the observer's current heading.

  position: central_circle
  background_color: "#080B0D"

  geometry:
    shape: circle

    diameter_formula: >
      instrument_diameter
      - 2 * effective_daily_thickness
      - 2 * effective_annual_thickness

    default_diameter_css_px: 22
    minimum_diameter_css_px: 10

  indicator:
    type: single_solid_triangle
    meaning: direction_of_north
    fill_color: "#FF7777"
    stroke: none

    geometry:
      normalized_coordinate_system:
        width: 100
        height: 100
        center_x: 50
        center_y: 50

      default_width_fraction: 0.40
      default_depth_fraction: 0.43

      width_fraction_explored_range:
        minimum: 0.20
        maximum: 0.66

      depth_fraction_explored_range:
        minimum: 0.20
        maximum: 0.50

      symmetry: bilateral

      vertices:
        tip:
          x: 50
          y: 0

        right_base:
          x: 70
          y: 43

        left_base:
          x: 30
          y: 43

      svg:
        view_box: "0 0 100 100"
        path: "M50 0 L70 43 L30 43 Z"

      parameterized_path:
        formula: >
          M50 0
          L(50 + width_percent / 2) depth_percent
          L(50 - width_percent / 2) depth_percent
          Z

    placement:
      tip_touches_compass_perimeter: true
      base_crosses_center: false
      opposite_hemisphere_empty: true
      rotation_origin: compass_center

    rationale: >
      The triangle must occupy only one hemisphere.

      Earlier experiments with a large centered triangle
      made its direction difficult to recognize without
      glasses or at very small display sizes.

      Anchoring the tip to the perimeter communicates
      direction through both shape and spatial position.

      Even when the observer cannot resolve the triangle
      precisely, the location of the red mass within the
      compass face indicates its direction.

      The empty opposite hemisphere is meaningful
      negative space.

      Do not fill it with another indicator.

    default_dimensions_at_42px:
      compass_diameter_css_px: 22
      triangle_base_width_css_px: 8.8
      triangle_depth_css_px: 9.46

    explored_width_presets:
      - name: Narrow
        width_percent: 33

      - name: Preferred
        width_percent: 40

      - name: Medium
        width_percent: 44

      - name: Broad
        width_percent: 66

    production_default:
      width_percent: 40
      depth_percent: 43

  heading_encoding:
    convention: clockwise_from_north
    rotation_formula: "-heading_degrees"

    examples:
      - heading_degrees: 0
        observer_faces: north
        triangle_points: up

      - heading_degrees: 90
        observer_faces: east
        triangle_points: left

      - heading_degrees: 180
        observer_faces: south
        triangle_points: down

      - heading_degrees: 270
        observer_faces: west
        triangle_points: right

    implementation: >
      Rotate the existing compass element rigidly
      around its center.

      Do not rotate the entire instrument.

      The temporal rings remain stationary.

      Do not regenerate SVG geometry when heading changes.

  prohibited:
    - Letter N
    - Other letters
    - Cardinal direction labels
    - Compass ticks
    - Compass rose
    - Central pivot
    - Opposing needle
    - Full-face triangle
    - Triangle outline
    - Decorative highlights
    - Decorative gradients
    - Drop shadows
    - Rotation animations
    - Spring animations
    - Heading interpolation


responsive_geometry:

  objective: >
    Preserve the recognizable compass indicator even
    when the instrument is very small.

    The temporal rings must never consume the compass face.

  configuration:
    instrument_diameter_css_px: 42
    requested_daily_thickness_css_px: 5
    requested_annual_thickness_css_px: 5
    minimum_compass_diameter_css_px: 10

  algorithm:
    available_radial_budget: >
      max(0, (instrument_diameter
      - minimum_compass_diameter) / 2)

    requested_radial_budget: >
      requested_daily_thickness
      + requested_annual_thickness

    scale: >
      min(1,
      available_radial_budget / requested_radial_budget)

    effective_daily_thickness: >
      requested_daily_thickness * scale

    effective_annual_thickness: >
      requested_annual_thickness * scale

    effective_compass_diameter: >
      instrument_diameter
      - 2 * effective_daily_thickness
      - 2 * effective_annual_thickness

  state:
    preserve_requested_thicknesses: true
    store_effective_thicknesses_separately: true

  behavior: >
    When the instrument becomes too small to accommodate
    the requested ring thicknesses, shrink both rings
    proportionally.

    Preserve their requested thickness ratio.

    Restore their requested thicknesses automatically
    when sufficient space becomes available.

  rounding:
    required: false
    optional_strategy: downward_quarter_pixel_rounding
    constraint: never_exceed_available_radial_budget

  triangle_scaling:
    strategy: proportional_to_compass_diameter
    implementation: svg_viewbox_scaling

  reference_geometry:
    assumptions:
      requested_daily_thickness_css_px: 5
      requested_annual_thickness_css_px: 5

    sizes:

      - instrument_diameter: 16
        effective_daily_thickness: 1.5
        effective_annual_thickness: 1.5
        compass_diameter: 10

      - instrument_diameter: 24
        effective_daily_thickness: 3.5
        effective_annual_thickness: 3.5
        compass_diameter: 10

      - instrument_diameter: 32
        effective_daily_thickness: 5
        effective_annual_thickness: 5
        compass_diameter: 12

      - instrument_diameter: 42
        effective_daily_thickness: 5
        effective_annual_thickness: 5
        compass_diameter: 22

      - instrument_diameter: 48
        effective_daily_thickness: 5
        effective_annual_thickness: 5
        compass_diameter: 28

      - instrument_diameter: 64
        effective_daily_thickness: 5
        effective_annual_thickness: 5
        compass_diameter: 44


implementation:

  architecture:
    preferred_technologies:
      - Native HTML
      - Native CSS
      - Minimal static SVG
      - Direct DOM property updates

    dependencies: none
    external_resources: none
    network_requests: none

    rationale: >
      The instrument is fundamentally a small composition
      of static geometry with three changing values.

      It does not warrant a rendering engine, reactive
      component subtree, canvas, or GPU scene.

      Integrate naturally with the existing application,
      but avoid routing frequent orientation updates
      through broad application re-rendering mechanisms.

  dom_structure:

    description: >
      Construct the instrument once.

      Its DOM structure remains constant throughout
      its lifetime.

    production_reference_html: |
      <button
        type="button"
        class="orientation-button"
        aria-label="Orientation"
        aria-describedby="orientation-description"
      >
        <span class="orientation-instrument"
              aria-hidden="true">
          <span class="orientation-daily-ring"></span>
          <span class="orientation-annual-ring"></span>
          <span class="orientation-compass">
            <svg viewBox="0 0 100 100"
                 aria-hidden="true"
                 focusable="false">
              <path
                fill="#FF7777"
                d="M50 0 L70 43 L30 43 Z"
              />
            </svg>
          </span>
        </span>
      </button>

      <span id="orientation-description"
            class="visually-hidden">
        Heading northeast, 35 degrees.
        Time 14:00. August 14.
      </span>

    production_notes:
      - Use unique description IDs for multiple instances.
      - Use existing accessible description utilities if available.
      - Do not create an aria-live region for orientation values.
      - Do not introduce nested interactive elements.
      - Use the existing orientation navigation activation action.
      - Use the existing tooltip system if appropriate.

  css_custom_properties:

    geometry:
      - name: "--diameter"
        default: "42px"

      - name: "--daily-thickness"
        default: "5px"

      - name: "--annual-thickness"
        default: "5px"

    temporal:
      - name: "--daily-angle"
        example: "210deg"

      - name: "--annual-angle"
        example: "221.917808deg"

    heading:
      - name: "--heading"
        optional: true
        note: >
          Directly assigning the compass transform is
          equally acceptable and was used in the explorer.

  reference_css: |
    .orientation-button {
      appearance: none;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 44px;
      min-height: 44px;
      padding: 0;
      border: 0;
      background: transparent;
      cursor: pointer;
      touch-action: manipulation;
    }

    .orientation-button:focus-visible {
      outline: 2px solid currentColor;
      outline-offset: 3px;
      border-radius: 50%;
    }

    .orientation-instrument {
      --diameter: 42px;
      --daily-thickness: 5px;
      --annual-thickness: 5px;
      --daily-angle: 0deg;
      --annual-angle: 0deg;

      display: block;
      position: relative;
      flex: none;

      width: var(--diameter);
      height: var(--diameter);

      border-radius: 50%;
      background: #080B0D;
      opacity: 1;

      pointer-events: none;
    }

    .orientation-daily-ring,
    .orientation-annual-ring {
      position: absolute;
      display: block;
      border-radius: 50%;
      pointer-events: none;
      mask-composite: intersect;
    }

    .orientation-daily-ring {
      inset: 0;

      background: conic-gradient(
        in srgb,
        #9996F5 0deg 60deg,
        #FFAA85 90deg,
        #FFE099 112.5deg,
        #87D6FF 135deg 240deg,
        #FFAA85 270deg,
        #DDA0E5 292.5deg,
        #9996F5 315deg 360deg
      );

      mask-image:
        radial-gradient(
          circle closest-side,
          transparent calc(100% - var(--daily-thickness)),
          black calc(100% - var(--daily-thickness))
        ),
        conic-gradient(
          black 0deg var(--daily-angle),
          transparent var(--daily-angle) 360deg
        );
    }

    .orientation-annual-ring {
      inset: var(--daily-thickness);

      background: conic-gradient(
        #B8DFFF 0deg 77.917808deg,
        #D0ED9B 77.917808deg 168.657534deg,
        #72D49A 168.657534deg 261.369863deg,
        #FFAA85 261.369863deg 350.136986deg,
        #B8DFFF 350.136986deg 360deg
      );

      mask-image:
        radial-gradient(
          circle closest-side,
          transparent calc(100% - var(--annual-thickness)),
          black calc(100% - var(--annual-thickness))
        ),
        conic-gradient(
          black 0deg var(--annual-angle),
          transparent var(--annual-angle) 360deg
        );
    }

    .orientation-compass {
      position: absolute;
      display: block;

      inset: calc(
        var(--daily-thickness)
        + var(--annual-thickness)
      );

      border-radius: 50%;
      overflow: hidden;
      transform-origin: center;
      transform: rotate(0deg);
    }

    .orientation-compass svg {
      display: block;
      width: 100%;
      height: 100%;
    }

    .visually-hidden {
      position: absolute;
      width: 1px;
      height: 1px;
      padding: 0;
      margin: -1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
      border: 0;
    }

  css_integration_notes:
    - >
      Adapt class names to existing project conventions.

    - >
      Integrate focus styling with the application's
      existing accessible focus treatment.

    - >
      Keep gradients static unless the authored
      temporal palette itself changes.

    - >
      Do not add CSS transitions to heading,
      masks, dimensions, or other frequently
      changing properties.

    - >
      Verify conic-gradient interpolation syntax and
      mask-composite support against the project's
      actual browser compatibility requirements.

    - >
      Verify exact zero-angle and full-circle rendering
      in supported browsers.

    - >
      If a browser exhibits a boundary artifact,
      explicitly hide the ring at zero and use an
      unmasked angular extent at one.

      Such handling must occur only when crossing
      those boundaries.

  rendering:

    daily_ring:
      background: static_conic_gradient

      radial_mask:
        purpose: restrict_to_outer_annular_band
        type: hard_edge_radial_gradient

      angular_mask:
        purpose: restrict_to_elapsed_daily_angle
        type: hard_edge_conic_gradient

      mask_composition: intersect

      changing_property: "--daily-angle"

    annual_ring:
      background: static_hard_stop_conic_gradient

      radial_mask:
        purpose: restrict_to_inner_annular_band
        type: hard_edge_radial_gradient

      angular_mask:
        purpose: restrict_to_elapsed_annual_angle
        type: hard_edge_conic_gradient

      mask_composition: intersect

      changing_property: "--annual-angle"

    compass:
      renderer: svg
      svg_element_count: 1
      svg_path_count: 1
      geometry: static
      changing_property: transform

      geometry_update_condition: >
        Only when the triangle's width or depth
        configuration changes.

  reference_update_functions:

    note: >
      These functions illustrate the intended update
      granularity. Adapt them to the existing Rust,
      WebAssembly, TypeScript, or JavaScript integration
      boundary used by Arising.

      Do not introduce a separate JavaScript application
      architecture merely to reproduce these functions.

    javascript: |
      function updateHeading(compass, headingDegrees) {
        compass.style.transform =
          `rotate(${-headingDegrees}deg)`;
      }

      function updateDailyPhase(instrument, phase) {
        const normalized = Math.max(0, Math.min(1, phase));

        instrument.style.setProperty(
          "--daily-angle",
          `${normalized * 360}deg`
        );
      }

      function updateAnnualPhase(instrument, phase) {
        const normalized = Math.max(0, Math.min(1, phase));

        instrument.style.setProperty(
          "--annual-angle",
          `${normalized * 360}deg`
        );
      }

      function updateGeometry(
        instrument,
        diameter,
        requestedDailyThickness,
        requestedAnnualThickness
      ) {
        const minimumCompassDiameter = 10;

        const availableBudget = Math.max(
          0,
          (diameter - minimumCompassDiameter) / 2
        );

        const requestedBudget =
          requestedDailyThickness +
          requestedAnnualThickness;

        const scale = requestedBudget > 0
          ? Math.min(1, availableBudget / requestedBudget)
          : 1;

        const effectiveDaily =
          requestedDailyThickness * scale;

        const effectiveAnnual =
          requestedAnnualThickness * scale;

        instrument.style.setProperty(
          "--diameter",
          `${diameter}px`
        );

        instrument.style.setProperty(
          "--daily-thickness",
          `${effectiveDaily}px`
        );

        instrument.style.setProperty(
          "--annual-thickness",
          `${effectiveAnnual}px`
        );
      }

      function updateTriangleGeometry(
        path,
        widthPercent,
        depthPercent
      ) {
        const halfWidth = widthPercent / 2;

        path.setAttribute(
          "d",
          `M50 0 ` +
          `L${50 + halfWidth} ${depthPercent} ` +
          `L${50 - halfWidth} ${depthPercent} Z`
        );
      }

  update_granularity:

    heading_changed:
      update:
        - Compass CSS transform
        - Accessible textual orientation description
      do_not_update:
        - Daily ring gradient
        - Daily ring mask
        - Annual ring gradient
        - Annual ring mask
        - SVG path
        - Instrument geometry

    daily_phase_changed:
      update:
        - Daily angular mask
        - Accessible textual orientation description
      do_not_update:
        - Compass transform
        - Compass geometry
        - Annual angular mask
        - Gradient definitions
        - Instrument geometry

    annual_phase_changed:
      update:
        - Annual angular mask
        - Accessible textual orientation description
      do_not_update:
        - Compass transform
        - Compass geometry
        - Daily angular mask
        - Gradient definitions
        - Instrument geometry

    geometry_changed:
      update:
        - Instrument diameter
        - Effective daily ring thickness
        - Effective annual ring thickness
      do_not_update:
        - Heading
        - Daily phase
        - Annual phase
        - Triangle path unless its proportions changed

    triangle_configuration_changed:
      update:
        - Existing SVG path attribute
      do_not_update:
        - Temporal ring gradients
        - Temporal ring masks
        - Instrument diameter
        - Heading

    palette_changed:
      condition: authored_palette_actually_changed
      update:
        - Affected static gradient or fill definition

    unrelated_world_state_changed:
      update: none

    identical_orientation_value_received:
      update: none

  lifecycle:
    initialization:
      - Construct DOM once.
      - Establish initial geometry.
      - Apply current orientation values.
      - Establish accessible semantics.
      - Connect to existing orientation state notifications.
      - Connect activation to existing navigation interface.

    active:
      - Respond to relevant orientation changes.
      - Perform narrowly scoped property mutations.
      - Avoid redundant mutations for unchanged values.

    idle:
      - Schedule no application work.
      - Maintain no independent clock.
      - Maintain no animation callbacks.

    destruction:
      - Remove application state subscriptions.
      - Remove owned event listeners where necessary.
      - Cancel any optional pending one-shot callback.
      - Release DOM references.
      - Retain no obsolete visualization instances.


performance:

  priority: critical

  philosophy: >
    The best optimization is not performing the
    computation in the first place.

    The instrument has constant-size geometry and
    should not require ongoing computational effort
    merely because it is visible.

  idle:
    target: zero_application_scheduled_work

    definition: >
      When relevant orientation state is unchanged
      and the user is not interacting with the component,
      the component schedules no work of its own.

    prohibited:
      - setInterval
      - Recurring setTimeout
      - Continuous requestAnimationFrame
      - Polling
      - Clock synchronization
      - Background calculations
      - Continuous accessibility auditing
      - Repeated reactive effects
      - Independent rendering loops

    qualification: >
      This requirement concerns application-scheduled
      work attributable to the instrument.

      Browser compositing, surrounding scene rendering,
      operating-system activity, and host application
      work are outside the instrument's direct control.

  interaction:
    desired_perceived_latency: instantaneous
    target_display_refresh_hz: 60
    reference_frame_budget_ms: 16.67

    note: >
      The entire frame budget is not available to this
      component. Its contribution should be negligible
      relative to the surrounding scene.

    heading:
      preferred_operation: existing_element_transform
      expected_behavior: compositor_friendly

      constraints:
        - Do not reconstruct SVG.
        - Do not change triangle coordinates.
        - Do not regenerate gradients.
        - Do not invalidate temporal ring geometry.
        - Do not measure layout.
        - Do not trigger unrelated component rendering.

    temporal:
      preferred_operation: angular_mask_property_update

      constraints:
        - Update only the affected ring.
        - Do not regenerate color stops.
        - Do not reconstruct DOM.
        - Do not recalculate compass geometry.

  scheduling:
    default: synchronous_direct_property_updates

    optional_coalescing:
      permitted_only_if_profiling_justifies_it: true
      mechanism: single_pending_requestAnimationFrame

      constraints:
        - At most one pending callback.
        - Apply the most recent pending value.
        - Do not schedule another callback automatically.
        - Stop scheduling immediately when updates cease.

  application_state:
    storage_complexity: constant
    dom_complexity: constant
    retained_history: none
    retained_render_objects: none

    permitted_retained_values:
      - Last applied heading
      - Last applied daily phase
      - Last applied annual phase
      - Requested geometry configuration
      - Effective geometry
      - Existing DOM references

    rationale: >
      Retaining the last applied scalar values is
      acceptable for change detection.

      This is not a general-purpose rendering cache.

  prohibited_implementation_patterns:
    - New visualization framework
    - New reactive application subtree
    - Virtual DOM reconstruction for heading updates
    - Repeated SVG serialization
    - Repeated innerHTML replacement
    - Canvas rendering loops
    - WebGL rendering
    - Per-degree SVG arc segments
    - Hundreds of SVG paths
    - Per-pixel application calculations
    - Forced synchronous layout measurements
    - CSS transitions during navigation
    - Backdrop filters
    - Unnecessary permanent compositor layer promotion
    - Unbounded event history
    - Accumulating visualization objects

  browser_rendering:
    will_change:
      default: absent

      rationale: >
        Do not permanently allocate additional compositor
        resources speculatively.

        Introduce will-change only if actual profiling
        demonstrates a meaningful benefit.

  profiling:
    required_before_performance_claims: true

    measure:
      - Heading update handler duration
      - Temporal update handler duration
      - Style recalculation cost
      - Layout invalidation
      - Paint cost
      - Compositor behavior
      - Frame latency during rapid navigation
      - Idle scheduled work
      - DOM count stability
      - Memory stability

    methodology:
      - Profile with the instrument disabled.
      - Profile with the instrument enabled.
      - Compare equivalent world scenes.
      - Compare equivalent navigation sequences.
      - Test on representative desktop and mobile hardware.
      - Inspect idle behavior with orientation unchanged.
      - Avoid adding permanent instrumentation overhead.

    verification_status:
      architecture: established_by_reference_implementation
      browser_frame_latency: not_independently_measured
      compositor_promotion: not_independently_verified
      browser_compatibility: requires_testing
      long_running_memory_stability: requires_testing


accessibility:

  objective: >
    The instrument should communicate meaningful orientation
    information at a glance, including to observers with
    reduced visual acuity or without corrective glasses.

  relevant_standards:
    - WCAG 2.2 SC 1.4.1 Use of Color
    - WCAG 2.2 SC 1.4.11 Non-text Contrast
    - WCAG 2.2 SC 2.1.1 Keyboard
    - WCAG 2.2 SC 2.4.7 Focus Visible
    - WCAG 2.2 SC 2.5.8 Target Size Minimum
    - WCAG 2.2 SC 4.1.2 Name, Role, Value

  graphical_contrast:
    background_color: "#080B0D"

    applicable_non_text_contrast_threshold: 3.0
    voluntary_project_target: 4.5

    rationale: >
      Adopt a stronger contrast target because the
      instrument is unusually small.

      High contrast alone does not establish legibility.

  foreground_palette:
    - name: Night
      hex: "#9996F5"

    - name: Dawn and dusk
      hex: "#FFAA85"

    - name: Morning
      hex: "#FFE099"

    - name: Daylight
      hex: "#87D6FF"

    - name: Twilight
      hex: "#DDA0E5"

    - name: Winter
      hex: "#B8DFFF"

    - name: Spring
      hex: "#D0ED9B"

    - name: Summer
      hex: "#72D49A"

    - name: North indicator
      hex: "#FF7777"

  contrast_calculation:

    standard: WCAG_sRGB_relative_luminance

    channel_normalization: "channel_8bit / 255"

    linearization:
      low_channel:
        condition: "channel <= 0.04045"
        formula: "channel / 12.92"

      high_channel:
        condition: "channel > 0.04045"
        formula: "((channel + 0.055) / 1.055) ^ 2.4"

    relative_luminance: >
      0.2126 * linear_red
      + 0.7152 * linear_green
      + 0.0722 * linear_blue

    contrast_ratio: >
      (max(luminance_a, luminance_b) + 0.05)
      / (min(luminance_a, luminance_b) + 0.05)

  audit:
    production_runtime_required: false
    preferred_location: development_tests

    explorer_behavior: calculate_once_at_initialization

    verify:
      - Every foreground color against obsidian.
      - Every interpolated daily gradient transition.
      - Contrast between adjacent annual season colors.
      - Contrast between the two temporal rings.
      - Contrast between the triangle and adjoining ring colors.
      - Actual-size legibility.

    gradient_validation:
      interpolation_space: srgb
      reference_sampling_intervals_per_segment: 256

      conservative_lower_bound: >
        For each gradient segment, construct an RGB color
        using the componentwise minimum of the two endpoint
        colors.

        Because linearized sRGB channel values and relative
        luminance are monotonic, this provides a conservative
        luminance lower bound for the interpolated segment.

        For this palette, whose foreground channels are
        lighter than the background channels, use that
        luminance to establish a conservative contrast
        lower bound against obsidian.

      rationale: >
        Passing contrast at gradient endpoints alone
        does not guarantee that every interpolated color
        passes.

    adjacent_ring_validation:
      strategy: >
        Compare daily and annual colors at corresponding
        angular positions.

        Account for the annual ring's abrupt seasonal
        boundaries.

        Sampling is useful for identifying problems but
        is not a mathematical proof of minimum contrast.

      additional_pairs:
        - Winter and spring
        - Spring and summer
        - Summer and autumn
        - Autumn and winter
        - North indicator and winter
        - North indicator and spring
        - North indicator and summer
        - North indicator and autumn

  color_independence:

    heading:
      primary_encoding: triangle_position_and_orientation
      secondary_encoding: red_color

    daily_time:
      primary_encoding: outer_arc_angular_extent
      secondary_encoding: continuous_daily_palette

    annual_time:
      primary_encoding: inner_arc_angular_extent
      secondary_encoding: categorical_seasonal_palette

    principle: >
      Color supplements geometry.

      Essential orientation information must not depend
      solely on distinguishing hues.

    qualification: >
      The specific seasonal boundaries and qualitative
      daylight categories are communicated through color.

      Exact date and time remain available through
      accessible textual descriptions and the richer
      orientation interface.

  known_adjacent_color_limitation:
    description: >
      Two foreground colors can individually contrast
      strongly against obsidian while having insufficient
      contrast against each other.

      The daily and annual rings directly abut one another.

      When both rings are visible at the same angular
      position, their boundary may be difficult to
      distinguish.

      Some adjacent colors may be nearly identical.

    decision: preserve_zero_gap_design

    rationale: >
      This is the selected visual design from the
      explorer.

      Do not silently alter it before evaluating
      actual-size usability.

    potential_future_remediation:
      - Minimal dark separator
      - Revised luminance relationships
      - Alternative radial geometry

    remediation_status: not_implemented

  accessible_semantics:
    element: native_button
    role: button
    accessible_name: Orientation

    accessible_description:
      includes:
        - Heading in degrees
        - Heading as cardinal or intercardinal direction
        - Time of day
        - Calendar date

      example: >
        Heading northeast, 35 degrees.
        Time 14:00. August 14.

      implementation: aria-describedby_or_equivalent

      update_policy: >
        Keep accessible values synchronized with
        meaningful orientation changes.

        Do not announce every change automatically.

        Avoid repeatedly formatting identical accessible
        values when their displayed precision is unchanged.

    visual_children:
      aria_hidden: true

    live_region: none

    expanded_state:
      use_aria_expanded_when_applicable: true
      use_aria_controls_when_applicable: true

    keyboard:
      focusable: true
      activation_keys:
        - Enter
        - Space
      visible_focus: required

    touch:
      preferred_target_css_px: 44
      visual_size_independent_of_target: true

    tooltip:
      optional: true
      preferred_content: Orientation
      must_not_be_only_accessible_name: true

  human_testing:
    required: true

    conditions:
      instrument_sizes_css_px:
        - 16
        - 24
        - 32
        - 42
        - 48
        - 64

      surroundings:
        - Bright sky
        - Dark sky
        - Snow
        - Grass
        - Forest
        - Water
        - Visually complex terrain
        - Pure black
        - Bright neutral background

      visual_conditions:
        - Normal viewing distance
        - Reduced visual acuity
        - Without corrective glasses where appropriate
        - Peripheral awareness
        - Color vision deficiency
        - Mobile display
        - High-density desktop display

    questions:
      - Is the triangle direction immediately recognizable?
      - Can the two temporal rings be distinguished?
      - Can elapsed angular extent be perceived?
      - Does the instrument remain recognizable on bright terrain?
      - Does it remain recognizable against darkness?
      - Is the instrument visually distracting?
      - Is activation easy without precise targeting?

  compliance_claim:
    full_wcag_compliance_established: false

    rationale: >
      Foreground contrast against obsidian is only one
      part of accessibility.

      Adjacent-color contrast, actual-size legibility,
      focus behavior, accessible semantics, and the
      surrounding application require evaluation.


interaction:

  default_behavior:
    action: open_orientation_navigation_interface

  activation:
    sources:
      - Pointer click
      - Touch
      - Keyboard activation

    implementation: >
      Delegate to the existing Arising orientation
      navigation action.

      Do not duplicate navigation panel state.

  hover:
    instrument_animation: none
    tooltip: optional

  focus:
    visible_indicator: required
    indicator_location: outside_instrument
    preserve_internal_geometry: true

  pressed:
    use_existing_application_button_conventions: true
    additional_instrument_animation: none

  dragging:
    production_microvisualization_supports_dragging: false

    rationale: >
      The instrument is an ambient display and an
      entry point into the richer navigation interface.

      Direct manipulation of orientation belongs to
      the navigation interface unless explicitly
      designed otherwise later.

  relationship_to_navigation:
    description: >
      The instrument reflects orientation state but
      does not own it.

      Navigation operations elsewhere in the application
      update the instrument through the existing
      application state mechanism.

      The instrument remains synchronized whether
      orientation changes through direct manipulation,
      authored events, navigation controls, or other
      application mechanisms.


explorer_reference:

  purpose: >
    Preserve the experimental environment used to
    establish and evaluate this design.

    This is reference material for a development
    playground or component test fixture.

    It is not required in the production Arising
    interface.

  implementation:
    framework: none
    native_html: true
    native_css: true
    static_svg: true
    direct_dom_manipulation: true
    independent_timers: none

  previews:
    count: 2
    arrangement: side_by_side

    actual_size:
      diameter: controlled_by_geometry_configuration

    magnified:
      visual_diameter_css_px: 176

      scale_formula: "176 / instrument_diameter"

      implementation: >
        Use the identical instrument geometry and
        uniformly scale the entire instrument using
        a CSS transform.

        Do not independently lay out a different
        magnified visualization.

    synchronization:
      heading: identical
      daily_phase: identical
      annual_phase: identical
      geometry: identical
      palette: identical

  preview_surroundings:
    default: dark

    options:

      dark:
        background: "#18272F"

      light:
        background: "#E5EBE1"

      black:
        background: "#000000"

      landscape:
        background: >
          linear-gradient(
            168deg,
            transparent 49%,
            #8D9D76 49% 67%,
            #647C53 67%
          ),
          linear-gradient(
            #91B8D4,
            #E0E6CF
          )

    implementation: static_css
    rendering_loop: none

  initial_state:
    heading_degrees: 35
    hours: 14
    day_index: 225
    reference_date: "2026-08-14"
    diameter_css_px: 42
    requested_daily_thickness_css_px: 5
    requested_annual_thickness_css_px: 5
    triangle_width_percent: 40
    triangle_depth_percent: 43

  controls:

    time_of_day:
      type: range
      minimum: 0
      maximum: 24
      step: 0.25
      default: 14
      readout_format: "HH:MM"

    time_of_year:
      type: range
      minimum: 0
      maximum: 365
      step: 1
      default: 225
      reference_year: 2026
      readout_format: month_and_day

      endpoint_label:
        day_index_365: "December 31 · end of year"

    heading:
      type: range
      minimum: 0
      maximum: 360
      step: 1
      default: 35
      readout_format: degrees_and_cardinal_direction

    diameter:
      type: range
      minimum: 16
      maximum: 64
      step: 1
      default: 42
      unit: css_px
      presets: [16, 24, 32, 42, 48, 64]

    daily_ring_thickness:
      type: range
      minimum: 0.5
      maximum: 6
      step: 0.25
      default: 5
      unit: css_px

    annual_ring_thickness:
      type: range
      minimum: 0.5
      maximum: 6
      step: 0.25
      default: 5
      unit: css_px

    triangle_width:
      type: range
      minimum: 20
      maximum: 66
      step: 1
      default: 40
      unit: percent_of_compass_diameter

      presets:
        Narrow: 33
        Preferred: 40
        Medium: 44
        Broad: 66

    triangle_depth:
      type: range
      minimum: 20
      maximum: 50
      step: 1
      default: 43
      unit: percent_of_compass_diameter

    reset_geometry:
      restores:
        diameter_css_px: 42
        requested_daily_thickness_css_px: 5
        requested_annual_thickness_css_px: 5
        triangle_width_percent: 40
        triangle_depth_percent: 43

  scene_presets:

    - name: Winter dawn
      hours: 6.5
      day_index: 25
      heading_degrees: 0

    - name: Spring morning
      hours: 9
      day_index: 115
      heading_degrees: 90

    - name: Summer noon
      hours: 12
      day_index: 195
      heading_degrees: 180

    - name: Autumn sunset
      hours: 18.5
      day_index: 290
      heading_degrees: 270

    - name: Winter night
      hours: 23
      day_index: 350
      heading_degrees: 315

  layout:
    - Actual-size and magnified previews
    - Surroundings selector
    - Time-of-day slider
    - Time-of-year slider
    - Heading slider
    - Scene presets
    - Collapsible geometry controls
    - Collapsible accessibility audit
    - Collapsible implementation information

  diagnostics:
    geometry:
      - Requested daily ring thickness
      - Requested annual ring thickness
      - Effective daily ring thickness
      - Effective annual ring thickness
      - Effective compass diameter
      - Whether proportional reduction is active

    accessibility:
      - Foreground color names
      - Hex values
      - Contrast against obsidian
      - Pass or fail against project target
      - Minimum sampled daily gradient contrast
      - Conservative gradient contrast lower bound
      - Adjacent color contrast ratios

    implementation:
      application_timers: 0
      scheduled_animation_frames: 0
      svg_triangle_paths: 2
      external_dependencies: 0
      network_requests: 0

    qualification: >
      These implementation counts describe the reference
      explorer's architecture.

      They are not measurements of browser internals,
      frame latency, or host application overhead.


acceptance_tests:

  default_geometry:
    - id: geometry_001
      given: default_configuration
      expect:
        instrument_diameter_css_px: 42
        daily_ring_thickness_css_px: 5
        annual_ring_thickness_css_px: 5
        compass_diameter_css_px: 22

    - id: geometry_002
      given: default_triangle_configuration
      expect:
        path: "M50 0 L70 43 L30 43 Z"
        tip_touches_perimeter: true
        base_crosses_center: false
        opposite_hemisphere_empty: true

    - id: geometry_003
      given:
        instrument_diameter_css_px: 16
        requested_daily_thickness_css_px: 5
        requested_annual_thickness_css_px: 5
      expect:
        effective_daily_thickness_css_px: 1.5
        effective_annual_thickness_css_px: 1.5
        compass_diameter_css_px: 10

    - id: geometry_004
      given: instrument_previously_reduced_to_16px
      when: instrument_restored_to_42px
      expect:
        daily_ring_thickness_css_px: 5
        annual_ring_thickness_css_px: 5
        compass_diameter_css_px: 22

    - id: geometry_005
      given: unequal_requested_ring_thicknesses
      when: insufficient_radial_budget
      expect:
        proportional_thickness_ratio_preserved: true
        minimum_compass_diameter_preserved: true

  heading:
    - heading_degrees: 0
      expected_rotation_degrees: 0
      expected_direction: up

    - heading_degrees: 90
      expected_rotation_degrees: -90
      expected_direction: left

    - heading_degrees: 180
      expected_rotation_degrees: -180
      expected_direction: down

    - heading_degrees: 270
      expected_rotation_degrees: -270
      expected_direction: right

    - heading_degrees: 360
      expected_visual_equivalence: heading_0

  daily:
    - hours: 0
      expected_angle_degrees: 0
      expected_visible_fraction: 0

    - hours: 6
      expected_angle_degrees: 90
      expected_visible_fraction: 0.25

    - hours: 12
      expected_angle_degrees: 180
      expected_visible_fraction: 0.5

    - hours: 18
      expected_angle_degrees: 270
      expected_visible_fraction: 0.75

    - hours: 24
      expected_angle_degrees: 360
      expected_visible_fraction: 1

  annual:
    - day_index: 0
      expected_angle_degrees: 0
      expected_visible_fraction: 0

    - day_index: 365
      expected_angle_degrees: 360
      expected_visible_fraction: 1

    - day_index: 79
      expected_boundary: winter_to_spring

    - day_index: 171
      expected_boundary: spring_to_summer

    - day_index: 265
      expected_boundary: summer_to_autumn

    - day_index: 355
      expected_boundary: autumn_to_winter

  visual:
    - Instrument is circular.
    - Foundation is opaque obsidian.
    - Both rings begin at twelve o'clock.
    - Both rings progress clockwise.
    - Only elapsed portions are visible.
    - Unelapsed portions remain obsidian.
    - Daily transitions are continuous.
    - Seasonal transitions are abrupt.
    - Gradient colors remain fixed in angular space.
    - No decorative ring outlines are visible.
    - No gap separates the temporal rings.
    - No lettering appears inside the instrument.
    - No endpoint markers appear.
    - Triangle remains confined to one hemisphere.
    - Triangle direction is recognizable at actual size.
    - Temporal rings remain stationary during heading changes.

  accessibility:
    - Every solid foreground meets the project contrast target.
    - Daily gradient interpolation is audited.
    - Adjacent-color limitations are reported.
    - Instrument has native button semantics.
    - Accessible name is Orientation.
    - Accessible description contains current orientation values.
    - Keyboard activation works.
    - Keyboard focus is visible.
    - Preferred touch target is at least 44 CSS px.
    - Orientation changes do not trigger live announcements.
    - No unsupported claim of complete WCAG compliance is made.

  update_isolation:
    - id: isolation_001
      when: heading_changes
      expect:
        compass_transform_changes: true
        svg_path_changes: false
        daily_mask_changes: false
        annual_mask_changes: false
        gradient_definitions_change: false

    - id: isolation_002
      when: daily_phase_changes
      expect:
        daily_mask_changes: true
        annual_mask_changes: false
        compass_transform_changes: false
        svg_path_changes: false

    - id: isolation_003
      when: annual_phase_changes
      expect:
        annual_mask_changes: true
        daily_mask_changes: false
        compass_transform_changes: false
        svg_path_changes: false

    - id: isolation_004
      when: unrelated_world_state_changes
      expect:
        instrument_dom_mutations: 0

    - id: isolation_005
      when: identical_orientation_values_received
      expect:
        redundant_visual_property_mutations: 0

  performance:
    - Rapid heading changes feel immediate.
    - Heading changes do not reconstruct SVG.
    - Temporal changes do not regenerate gradients.
    - No independent rendering loop exists.
    - No recurring timers exist.
    - No scheduled callbacks remain active while idle.
    - DOM element count remains constant.
    - Memory does not grow with repeated interaction.
    - Repeated interaction does not produce progressive slowdown.
    - Component destruction releases subscriptions and references.
    - Performance claims are supported by profiling.

  explorer_only:
    - Both previews remain synchronized.
    - Magnified preview uses uniform scaling.
    - Surroundings change without scene rendering.
    - Geometry controls preserve requested thicknesses.
    - Reset restores preferred geometry.
    - Contrast audit executes only once at initialization.
    - No explorer machinery enters production runtime.


integration_plan:

  step_1:
    name: Inspect existing Arising architecture

    tasks:
      - Locate the current orientation affordance.
      - Locate the orientation state source.
      - Locate heading conventions.
      - Locate world time and calendar representations.
      - Locate orientation navigation activation.
      - Locate existing DOM and WebAssembly integration boundaries.
      - Locate accessibility and focus conventions.

  step_2:
    name: Implement static instrument

    tasks:
      - Construct the minimal DOM structure.
      - Apply the obsidian foundation.
      - Implement static daily gradient.
      - Implement static annual hard-stop gradient.
      - Implement radial and angular masks.
      - Implement the single static SVG triangle.
      - Establish the preferred 42 px geometry.

  step_3:
    name: Connect orientation state

    tasks:
      - Derive heading from existing state.
      - Derive daily phase from existing world time.
      - Derive annual phase from existing calendar.
      - Connect narrowly scoped update paths.
      - Suppress redundant property mutations.
      - Preserve zero scheduled idle work.

  step_4:
    name: Integrate interaction and accessibility

    tasks:
      - Use native button semantics.
      - Connect existing orientation navigation activation.
      - Establish accessible textual orientation values.
      - Preserve keyboard focus visibility.
      - Establish the preferred touch target.
      - Avoid continuous announcements.

  step_5:
    name: Verify appearance

    tasks:
      - Compare with the reference geometry.
      - Test representative heading directions.
      - Test temporal boundaries.
      - Test seasonal boundaries.
      - Test small instrument sizes.
      - Test bright and dark world scenes.
      - Evaluate adjacent-ring distinguishability.

  step_6:
    name: Verify performance

    tasks:
      - Profile rapid heading changes.
      - Profile rapid time and date changes.
      - Verify no unnecessary layout work.
      - Verify no independent scheduling while idle.
      - Compare scene performance with and without the component.
      - Verify stable DOM and memory behavior.

  step_7:
    name: Document integration

    tasks:
      - Record final component location.
      - Record state integration points.
      - Record browser compatibility findings.
      - Record accessibility findings.
      - Record measured performance findings.
      - Document deviations from this specification.

    constraint: >
      Do not add permanent production diagnostics
      solely to document the component.


non_goals:
  - Full orientation navigation interface redesign
  - New global application state architecture
  - Astronomical simulation
  - Accurate local sunrise and sunset calculation
  - Generalized calendar implementation
  - Real-time clock operation
  - Live world rendering
  - Additional orientation dimensions
  - Animated transitions
  - Decorative instrument effects
  - Alternative compass designs
  - Multiple competing implementations
  - Production geometry adjustment controls
  - Production accessibility audit panel
  - Production magnified preview
  - Production scene presets


known_limitations:

  adjacent_color_contrast:
    status: unresolved
    description: >
      The zero-gap temporal rings may not always be
      sufficiently distinguishable from each other.

      Preserve the selected design pending actual-size
      accessibility evaluation.

  reduced_visual_acuity:
    status: requires_human_testing
    description: >
      The perimeter-anchored triangle is deliberately
      designed to improve directional recognition.

      Its effectiveness for particular visual impairments
      has not been independently established.

  browser_compatibility:
    status: requires_testing
    description: >
      The reference implementation uses modern CSS
      conic gradients and intersecting masks.

      Verify these features and their edge cases against
      the actual supported browser matrix.

  performance:
    status: architecture_established_measurement_pending
    description: >
      The explorer uses direct DOM updates, static geometry,
      and no application timers.

      Actual browser frame latency and compositor behavior
      have not been independently measured.

  calendar:
    status: illustrative_reference
    description: >
      The reference seasonal boundaries describe an
      approximate northern hemisphere year.

      The production component should derive elapsed
      phases from the existing authored world calendar.

  production_integration:
    status: pending
    description: >
      This specification has not been reconciled with
      the current Arising repository implementation.

      The coding agent must inspect the existing
      architecture and integrate without unnecessary
      duplication or architectural expansion.


final_directive: >
  Implement the smallest possible production component
  that faithfully realizes this specification.

  Preserve the preferred visual design:

    A 42 CSS pixel opaque obsidian circle.

    A 5 CSS pixel outer daily elapsed ring.

    A 5 CSS pixel inner annual elapsed ring.

    A 22 CSS pixel central compass face.

    A single luminous red triangle, anchored to the
    compass perimeter, with a width of 40 percent and
    a depth of 43 percent of the compass diameter.

    No decorative outlines, labels, separators,
    endpoint markers, or animations.

  The instrument should feel immediate, quiet, natural,
  and effortlessly comprehensible.

  It should consume no application-scheduled computation
  merely by existing.

  Do not build a system when a few static elements
  and three changing values will suffice.
```

## The bar the button opens

Shawn, 2026-12-24: the sliders "should be attached to the edge of the screen, not floating above the icons; they should push the screen in, and slide in and out"; from one to another "they should slide left and right"; the year in the ring's colours, and the day in the same ones; the date over the day's slider, the year and the time over the date's, each a way to the other; the axis button round.

- The bar lies along the bottom edge. The icons ride up with it by its height and the picture by half of that, so that its middle stays in the middle of what shows. The picture is moved, never drawn anew for it.
- Another axis comes in from the side it lies on in the grid of axes, as the last one goes out at the other. With Still it is there at once.
- The day's colours and the year's are said once (orient.css, `--day-colours`, `--year-colours`), from one midnight, or New Year, to the next: the rings and the sliders both read them.
- Over the day's slider, at its right end, is the date; over the date's, the year at the left and the time at the right. Pressing the date goes to the date's slider and the time to the day's: the grid of axes does the same.

Language check
- Words: none new. Date and time are the axes' own names.
- Kinds: none. The small date and time are buttons for an axis, as the grid's are.
- Second paths: the date and the time are a second way to select an axis, asked for by Shawn; both call the one `setMode`.
- Holes: January's label was the year; it is "Jan" now that the year is always there.

## The sliders' Now and Here (Shawn, 2026-12-27)

The bar opens on the time. Two fingers scroll a slider as a drag moves it. On the zoom a scroll stops at the red,
as it does on the view: only a drag goes in. A turn of the compass is always wider than its slider (720 pixels at least),
so no direction is on it twice. What stands over a slider begins at its left end.

A red dot marks where the person at the page really is: the day and the time by their own clock, and their latitude.
While the slider is elsewhere, a link at the right end points the way, and pressing it slides there: **Now ›** on the time
and the date, **Here ›** on the latitude. Now is one moment from either slider, day and time together. Direction, tilt and
zoom have no such place. From further than a day or a year it sets out from that near, as days would flicker by; any touch
stops it. The code is `src/arising/present.js` and `slide` in `eye.js`.

The browser is asked for the location only when Here is pressed, and it is kept to a tenth of a degree, in the page. Once
someone goes there it is the scene's latitude like any other, so a saved note or a copied report has it.

Orin reviewed the design before it was built; "Today" for the date slider was put aside for Shawn's own word.

## The views are a slider too (Shawn, 2026-12-27)

All the scene's views lie side by side in one loop, and one is always selected: the nearest, when the eye was turned by
hand. The eye turns with the slider from each to the next, and let go it rests at the nearest. The order is the shortest
loop through them all, worked out from where they look (`src/arising/view-loop.js`), going round to the right as the
compass does. So a scene's views may be written in any order. The Sun and the Moon are among them while they are up, each
between the views it is nearest to, and resting there follows it. "Opening" (the menu has Reset) and "Midnight" (the
menu's day has it) are no longer in the list.

## The foot of the picture (Shawn, 2026-12-27)

Two icons, and between them the line one writes on, are always there. Pressing Orient brings its bar up under all three, and the
picture rises with them. Pressing the line closes the bar and opens the writing in its place; pressing Orient puts the bar
back.
