// Where the sun's light reaches: the shadow map (shadow.js makes it), one texel to a point of the terrain's grid. It holds
// how far over the ground a point must stand to see the sun, and half the width of the shadow's soft edge (metres; under
// zero the ground itself is lit); then the share of the light that what stands on the land leaves the ground there, and
// the share the clouds let by (clouds.js).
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
/** the same on the ground and low over it, where the shade of what stands on the land falls too */
fn groundPast(at: vec3f, above: f32) -> f32 {
    let s = shadowAt(at.xz);
    return smoothstep(-s.y, s.y, above - s.x) * s.z * s.w;
}
/** for the kernel: a place's east and north, and between them how far over its ground */
fn shadowed(place: vec3f) -> vec3f { return vec3f(groundPast(place, place.y)); }
