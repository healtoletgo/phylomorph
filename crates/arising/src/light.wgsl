// What every layer that stands on the land may call. Places are metres from the Eye: east, up, north.
// Bindings, all in group 0: 0 the view, 1 the terrain's grid, 2 to 9 the kernel functions' values (light.rs), 10 and 11 the
// shadows (shadow.wgsl: landPast, groundPast), 12 what covers the ground (cover.wgsl: coverAt).
@group(0) @binding(0) var<uniform> view: array<vec4f, 7>;

/** the way to the sun, as the sky shows it */
fn sunWay() -> vec3f { return view[5].xyz; }
/** the way to the light on the land: the sun and the moon as one (light.rs) */
fn lightWay() -> vec3f { return view[6].xyz; }
/** the light arriving at a surface that faces n: `lit` the share of the direct light it takes (its angle, its shadow),
 * `open` the share of the sky it sees */
fn lightOn(n: vec3f, lit: f32, open: f32, at: vec3f) -> vec3f {
    return direct_evaluate(vec3f(0.0)) * lit + fill_evaluate(n) * open;
}
/** the way a pixel looks */
fn rayOf(pixel: vec2f) -> vec3f { return normalize(ray_evaluate(vec3f(pixel, 0.0))); }
/** the clear sky in a direction, without the sun, the moon or the stars */
fn skyAt(way: vec3f) -> vec3f { return sky_evaluate(way); }
/** how fast the sun's drawn disc falls off with the angle from its middle, squared (day.rs) */
fn sunFalloff() -> f32 { return view[5].w; }
/** a colour at a place as the eye has it by night (light.rs byNight), seen through the air between. Of 0 it is the air's own
 * light, and of 1 that and the share the air lets by: a stage that works those out for each vertex calls byNight itself */
fn weathered(colour: vec3f, at: vec3f) -> vec3f { return air_evaluate(byNight(colour), at); }
/** the last step of a fragment: the eye's exposure and the screen's curve */
fn shown(colour: vec3f) -> vec3f { return display(expose_evaluate(colour)); }
/** the wind's velocity (m/s), as far as a footprint (m) resolves its gusts */
fn windAt(at: vec3f, footprint: f32) -> vec3f { return wind_evaluate(vec3f(footprint, 0.0, 0.0), at); }
/** the size of a pixel at a metre's distance, metres */
fn pixelSize() -> f32 { return length(view[1].xyz); }
/** the scene's clock, seconds */
fn clock() -> f32 { return view[4].y; }
/** where the lens shows a place, with the picture's own depth; outside the clip volume when it cannot */
fn clipOf(p: vec3f) -> vec4f {
    let screen = project_evaluate(vec3f(0.0), p);
    if screen.z == 0.0 { return vec4f(2.0, 2.0, 2.0, 1.0); }
    let d = length(p);
    return vec4f(screen.x / view[3].x - 1.0, 1.0 - screen.y / view[3].y, d / (d + 50.0), 1.0);
}
