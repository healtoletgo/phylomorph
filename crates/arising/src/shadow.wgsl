// Where the sun's light reaches: the shadow map (shadow.js makes it), one texel to a point of the terrain's grid. It holds
// how far over the ground a point must stand to see the sun, and half the width of the shadow's soft edge (metres; under
// zero the ground itself is lit); then the share of the light that what stands on the land leaves the ground there, and
// the share the clouds let by (clouds.js). The people have a finer picture each, of how far the light goes to them
// (people.js draws it), as a texel of the map is wider than their arms.
fn shadowAt(at: vec2f) -> vec4f {
    let row = log(1.0 + length(at) / MAP_R0) / MAP_DU;
    // (at the Eye's own place every bearing is the same place)
    let column = select(atan2(-at.y, at.x), 0.0, dot(at, at) == 0.0) / MAP_DU;
    let uv = vec2f((min(row, MAP_RINGS) + 0.5) / (MAP_RINGS + 1.0), (column + 0.5) / MAP_COLUMNS);
    return textureSampleLevel(shadow_map, shadow_filter, uv, 0.0);
}
/** the share of the sun the land and the clouds let past to a place (metres from the Eye: east, up, north) so far over its ground */
fn landPast(at: vec3f, above: f32) -> f32 {
    let s = shadowAt(at.xz);
    return smoothstep(-s.y, s.y, above - s.x) * s.w;
}
/** where a place is in the light's picture of a person: across and up it, 0 to 1, and how far along the light. `middle`: a ball
 * round them, its middle from the Eye and its radius; `l`: the way to the light */
fn lightsPlace(at: vec3f, middle: vec4f, l: vec3f) -> vec3f {
    let across = normalize(vec3f(l.z, 0.0, -l.x) + vec3f(1e-6, 0.0, 0.0));
    let p = (at - middle.xyz) / middle.w;
    return vec3f(dot(p, across), dot(p, cross(l, across)), -dot(p, l)) * 0.5 + 0.5;
}
/** the share of the sun a person lets by to a place */
fn personPast(at: vec3f, person: i32) -> f32 {
    let light = textureLoad(lit_people, vec2i(1, person), 0);   // the way to it, and how much of them is there to shade
    if light.w <= 0.0 { return 1.0; }
    let on = lightsPlace(at, textureLoad(lit_people, vec2i(0, person), 0), light.xyz);
    if any(on < vec3f(0.0)) || any(on.xy > vec2f(1.0)) { return 1.0; }
    // (the edge softens with the way behind them, by the sun's width, and is never sharper than the picture)
    let size = f32(textureDimensions(people_light).x);
    let wide = max(1.2 / size, 0.0047 * (on.z - 0.5));
    // (four of the picture's softened points, on a turned square, no two in a row or a column)
    let uv = vec2f(on.x, 1.0 - on.y);
    let far = min(on.z, 0.9999);
    let a = vec2f(0.9, 0.35) * wide;
    let b = vec2f(-a.y, a.x);
    let free = textureSampleCompareLevel(people_light, light_nearer, uv + a, person, far)
        + textureSampleCompareLevel(people_light, light_nearer, uv - a, person, far)
        + textureSampleCompareLevel(people_light, light_nearer, uv + b, person, far)
        + textureSampleCompareLevel(people_light, light_nearer, uv - b, person, far);
    return 1.0 - light.w * (1.0 - free / 4.0);
}
fn peoplePast(at: vec3f) -> f32 {
    var past = 1.0;
    for (var i = 0; i < i32(textureDimensions(lit_people).y); i++) { past *= personPast(at, i); }
    return past;
}
/** the same on the ground and low over it, where the shade of what stands on the land and of the people falls too */
fn groundPast(at: vec3f, above: f32) -> f32 { return shadowed(at, vec3f(above)).x; }
/** the same at three heights over one place, for the kernel */
fn shadowed(place: vec3f, above: vec3f) -> vec3f {
    let s = shadowAt(place.xz);
    return smoothstep(vec3f(-s.y), vec3f(s.y), above - s.x) * (s.z * s.w * peoplePast(place));
}
