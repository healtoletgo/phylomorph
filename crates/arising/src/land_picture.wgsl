// The land for the picture's kernel, which takes three numbers at a time: `landColour` works the place out, and the two
// below give the rest of it. Each is handed the colour, so it can only run after it.
@group(0) @binding(5) var land_stones: texture_2d<f32>; // the small stones' table (cover.js)
var<private> land_here: Land;
var<private> land_place: vec3f; // east, north, footprint

/** what the small stones leave of the light toward the sun (x), and how open to the sky it is (y): stones.ts stonesPast */
fn stonesPast(at: vec2f, sun: vec3f, fp: f32) -> vec2f {
    let p = vec2f(at.x, -at.y);
    let l = normalize(vec3f(sun.x, max(sun.y, 0.35), -sun.z));
    let c = vec2i(floor((p + 0.05 * l.xz / l.y) / 0.2));
    var left = vec2f(1.0);
    for (var k = 0; k < 9; k++) {
        let s = textureLoad(land_stones, (c + vec2i(k % 3, k / 3) - 1) & vec2i(511), 0);
        if s.z <= 0.0 { continue; }
        let size = vec3f(s.z, s.w, s.z);
        let d = vec3f(s.x - p.x, 0.2 * s.w, s.y - p.y) / size;
        let q = l / size;
        let off = length(d - q * max(dot(d, q) / dot(q, q), 0.0));
        let seen = 1.0 - smoothstep(0.4, 1.5, fp / s.z);
        left.x *= 1.0 - seen * (1.0 - smoothstep(0.75, 1.0, off));
        left.y *= 1.0 - 0.5 * seen * (1.0 - smoothstep(0.9, 1.7, length(d.xz)));
    }
    return left;
}
/** at: as landAt's; how: the slope east and north, the footprint; what: the snow line; twice its share
 * (0 or 1), and how bare the ground under the grass is; the season's snow */
fn landColour(at: vec3f, how: vec3f, what: vec3f) -> vec3f {
    let cover = step(1.5, what.y);
    land_here = landAt(at, how.xy, how.z, vec3f(what.x, cover, what.z), what.y - 2.0 * cover);
    land_place = vec3f(at.xz, how.z);
    return land_here.colour;
}
fn landFacing(colour: vec3f) -> vec3f { return land_here.facing; }
/** the share of the sky's light it takes, the share that is meadow, and the share of the sun's its own shape lets by */
fn landOpen(colour: vec3f, sun: vec3f) -> vec3f {
    var left = vec2f(1.0);
    if land_place.z < 0.1 && length(land_place.xy) < 44.0 { left = stonesPast(land_place.xy, sun, land_place.z); }
    let hollow = land_here.hollow - 0.9 * (1.0 - left.y);
    let whole = 0.85 + 0.25 * hollow;
    return vec3f((0.75 + 0.35 * hollow) * whole, land_here.stand, left.x * whole);
}

/** (`own`, the scene's own grass's, is for the CPU, which knows no other) the colour of the grass at a place (east, up, north), seen at how.x metres a pixel */
fn tintAt(at: vec3f, how: vec3f, own: vec3f) -> vec3f { return meadowTint(meadowGrain(vec2f(at.x, -at.z), how.x)) * grassMean(at.xz); }
var<private> flowers_there: f32;
/** The flowers too far to draw, their mean colour (meadow.wgsl). at: east, height over the sea, north; how: the
 * footprint, how much the ground faces the Eye, 0 when the ground's means alone are drawn */
fn flowersAt(at: vec3f, how: vec3f) -> vec3f {
    let place = vec3f(at.x, at.y + terrainSea, -at.z);
    flowers_there = 0.0;
    if how.z > 0.5 && coverAt(at.xz).z <= 0.05 { flowers_there = flowerCovers(place, how.x, how.y); }
    // (so few change no colour by a step)
    if flowers_there <= 0.002 { flowers_there = 0.0; return vec3f(0.0); }
    return flowerMean(place, how.x);
}
/** the share of the grass they cover */
fn flowersShare(colour: vec3f) -> vec3f { return vec3f(flowers_there); }
