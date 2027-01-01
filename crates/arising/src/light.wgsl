// What every layer that stands on the land may call. Places are metres from the Eye: east, up, north.
// Bindings, all in group 0: 0 the view, 1 the terrain's grid, 2 to 9 the kernel functions' values (light.rs), 10 and 11 the
// shadows (shadow.wgsl: landPast, groundPast), 12 what covers the ground (cover.wgsl: coverAt).
@group(0) @binding(0) var<uniform> view: array<vec4f, 13>;

/** the way to the sun, as the sky shows it */
fn sunWay() -> vec3f { return view[5].xyz; }
/** the way to the light on the land: the sun and the moon as one (light.rs) */
fn lightWay() -> vec3f { return view[6].xyz; }
/** the light arriving at a surface that faces n: `lit` the share of the direct light it takes (its angle, its shadow),
 * `open` the share of the sky it sees */
fn lightOn(n: vec3f, lit: f32, open: f32, at: vec3f) -> vec3f {
    return direct_evaluate(vec3f(0.0)) * lit + fill_evaluate(n) * open;
}
/** the sunlight that grass and earth in the open give back to what stands on them, on a surface that faces n: most from
 * below, none from above. `fill_` has the sky's light alone */
fn returned(n: vec3f) -> vec3f {
    let falls = direct_evaluate(vec3f(0.0)) * max(lightWay().y, 0.0);
    return falls * vec3f(0.16, 0.15, 0.07) * (0.5 - 0.5 * n.y);
}
/** the way a pixel looks */
fn rayOf(pixel: vec2f) -> vec3f { return normalize(ray_evaluate(vec3f(pixel, 0.0))); }
/** a fragment's place in the picture, by its place in what it is drawn on: a picture made in parts has each in a texture of
 * its own, and view[11].z is where the part begins (parts.js) */
fn pictureAt(at: vec2f) -> vec2f { return at + vec2f(0.0, view[11].z); }
/** the clear sky in a direction, without the sun, the moon or the stars */
fn skyAt(way: vec3f) -> vec3f { return sky_evaluate(way); }
/** how fast the sun's drawn disc falls off with the angle from its middle, squared (day.rs) */
fn sunFalloff() -> f32 { return view[5].w; }
/** how wide the disc is now, as a share of its own width: 1, but while the sun is becoming something else (becoming.js) */
fn sunDisc() -> f32 { return view[9].w; }
/** the way to the moon, as the sky shows it */
fn moonWay() -> vec3f { return view[10].xyz; }
/** how much of the moon's face is lit, 0 to 1, less what the earth's shadow takes; 0 on a night with no moon */
fn moonPhase() -> f32 { return view[10].w; }
/** how wide the moon is drawn: its radius, radians */
fn moonRadius() -> f32 { return view[11].x; }
/** how full the breath of the scene is, 0 to 1: the one breath, which all that breathes follows (breath.js) */
fn breathNow() -> f32 { return view[11].y; }
/** how dark it is, 0 by day to 1 a little after sunset (light.js, darkness) */
fn nightNow() -> f32 { return 1.0 - smoothstep(-0.06, 0.1, sunWay().y); }
/** the way of the moon's north pole, by which its face turns; and how much of it is in the earth's shadow, 0 to 1 */
fn moonPole() -> vec3f { return view[12].xyz; }
fn moonEclipse() -> f32 { return view[12].w; }
/** the air between the eye and a place: the share of a light that arrives through it, and the light it adds. It is dear, so a
 * stage that needs it more than once for a place asks once */
struct Haze { arrives: vec3f, adds: vec3f }
fn hazeAt(at: vec3f) -> Haze { let air = air_evaluate(vec3f(0.0), at); return Haze(air.first, air.second); }
fn hazed(haze: Haze, colour: vec3f) -> vec3f { return colour * haze.arrives + haze.adds; }
/** a colour at a place as the eye has it by night (light.rs byNight), seen through the air between */
fn weathered(colour: vec3f, at: vec3f) -> vec3f { return hazed(hazeAt(at), byNight(colour)); }
/** the last step of a fragment: the eye's exposure and the screen's curve */
fn shown(colour: vec3f) -> vec3f { return display(expose_evaluate(colour)); }
/** the wind's velocity (m/s), as far as a footprint (m) resolves its gusts */
fn windAt(at: vec3f, footprint: f32) -> vec3f { return wind_evaluate(vec3f(footprint, 0.0, 0.0), at); }
/** all that pushes what stands there (m/s): the wind, and what is painted there (stirs.wgsl), whose waves push it down their
 * faces as they lean the grass (grass.rs, GRASS_LEAN) */
fn pushAt(at: vec3f, footprint: f32) -> vec3f {
    // (a stem feels every wave at its foot, however short)
    let stirred = stirredAt(at.xz, 0.0);
    let push = stirred.flow - stirred.slope / GRASS_LEAN;
    return windAt(at, footprint) * stirred.left + vec3f(push.x, 0.0, push.y);
}
/** the season (season.rs), each 0 to 1: how much snow lies on level ground, the share of the leaves that are out, how far
 * they have turned, how young they are */
struct Season { snow: f32, leaf: f32, turned: f32, young: f32 }
fn seasonNow() -> Season { return Season(view[8].x, view[8].y, view[8].z, view[8].w); }
/** a colour under the snow that has settled on it: `up` how much it faces the sky, `own` its own share of chance */
fn snowedOn(colour: vec3f, up: f32, own: f32) -> vec3f {
    let lies = view[8].x * smoothstep(0.45, 0.72, up + 0.25 * (own - 0.5));
    return mix(colour, vec3f(0.80, 0.84, 0.90), lies);
}
/** the size of a pixel at a metre's distance, metres */
fn pixelSize() -> f32 { return length(view[1].xyz); }
/** the scene's clock, seconds */
fn clock() -> f32 { return view[4].y; }
/** how far the wind has blown since the scene opened, metres */
fn windGone() -> f32 { return view[4].x; }
/** how much mist lies on the land, 0 to 1 (mist.js) */
fn mistNow() -> f32 { return view[7].w; }
/** where the lens shows a place, with the picture's own depth; outside the clip volume when it cannot */
fn clipOf(p: vec3f) -> vec4f {
    let screen = project_evaluate(vec3f(0.0), p);
    if screen.z == 0.0 { return vec4f(2.0, 2.0, 2.0, 1.0); }
    let d = length(p);
    return vec4f(screen.x / view[3].x - 1.0, 1.0 - screen.y / view[3].y, d / (d + 50.0), 1.0);
}
