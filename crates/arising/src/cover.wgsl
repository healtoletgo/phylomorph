// What covers the ground (src/arising/ground-cover.ts makes the map, cover.js holds it), one texel to a point of the
// terrain's grid: the share that is grass, the needles under the pines, the rushes, and how the land
// hollows there (a half: level; under it: a hollow). Read by hand,
// not by a sampler, so the CPU's copy (cover.rs) gives the same numbers. COVER_SALT is the meadow's own number, hashed.
fn coverAt(at: vec2f) -> vec4f { return groundMap(at, 0); }
/** how whole each population of flowers is at a place, 0 to 1 */
fn bedsAt(at: vec2f) -> vec4f { return groundMap(at, i32(MAP_COLUMNS)); }
/** and each sown grass */
fn grassesWhole(at: vec2f) -> vec4f { return groundMap(at, 2 * i32(MAP_COLUMNS)); }
fn groundMap(at: vec2f, first: i32) -> vec4f {
    let row = min(log(1.0 + length(at) / MAP_R0) / MAP_DU, MAP_RINGS - 0.001);
    // (at the Eye's own place every bearing is the same place)
    let column = select(atan2(-at.y, at.x), 0.0, dot(at, at) == 0.0) / MAP_DU;
    let i = i32(row);
    let j = i32(floor(column));
    let n = i32(MAP_COLUMNS);
    let j0 = first + (j + n) % n;
    let j1 = first + (j + 1 + n) % n;
    let w = column - floor(column);
    let near = mix(textureLoad(cover_map, vec2i(i, j0), 0), textureLoad(cover_map, vec2i(i, j1), 0), w);
    let far = mix(textureLoad(cover_map, vec2i(i + 1, j0), 0), textureLoad(cover_map, vec2i(i + 1, j1), 0), w);
    return mix(near, far, row - f32(i));
}
fn coverHash(i: i32, j: i32) -> f32 {
    var h = (bitcast<u32>(i) * 0x27d4eb2fu) ^ (bitcast<u32>(j) * 0x165667b1u) ^ (COVER_SALT * 0x9e3779b1u);
    h ^= h >> 15u; h *= 0x85ebca6bu; h ^= h >> 13u; h *= 0xc2b2ae35u; h ^= h >> 16u;
    return f32(h >> 8u) / 16777216.0;
}
fn coverNoise(p: vec2f) -> f32 {
    let c = floor(p);
    let f = p - c;
    let u = f * f * (3.0 - 2.0 * f);
    let i = i32(c.x);
    let j = i32(c.y);
    return mix(mix(coverHash(i, j), coverHash(i + 1, j), u.x), mix(coverHash(i, j + 1), coverHash(i + 1, j + 1), u.x), u.y);
}
/** how far the meadow's edge runs out or in at a place (Landfall's raggedCover): tongues of grass into the bare ground */
fn coverRag(at: vec2f, footprint: f32) -> f32 {
    let p = vec2f(at.x, -at.y); // (Landfall's z runs south)
    return (0.6 * coverNoise(p * 0.9) + 0.4 * coverNoise(p * 3.1) - 0.5) * (1.0 - smoothstep(0.5, 1.0, footprint / 0.8));
}
fn ragged(cover: f32, rag: f32) -> f32 { return clamp(cover + 4.5 * cover * (1.0 - cover) * rag, 0.0, 1.0); }
