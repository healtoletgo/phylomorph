// The meadow, Landfall's (src/landfall/populations.ts, MEADOW and FLOWERS): its stands of cooler and warmer grass, how its
// blades thin, which flowers stand where, and their mean for wherever one is smaller than a pixel. What a flower loses by
// the size of the pixel (flowerSeen) the meadow's own colour takes up (flowerCovers), so a hill keeps its colour. The
// drawn flowers, the blades and the picture all read this.
// Places are Landfall's: metres east of the Eye, height, metres south. Needs noise.js and MEADOW_SEED.
const FAR_PX_M = 0.02;
const PX_REF = 0.00104;
const PIXEL_BLADES = 0.5;
const FACING_REF = 0.25;
const DENSITY = 624.0; // blades a square metre: 195 * GRASS_DENSITY (3.2)
const FLOWER_SHARE = 0.6; // one tuft in so many has a flower, where they stand thickest
const FLOWER_SIZE = 0.066; // metres across, the mean
const FLOWER_FACE = 0.150; // how much of its square one covers as it is seen (measured: the far drifts as bright as drawn)
const STRAY = 1.3;
const SPECIES = 5;
// poppy, buttercup, ox-eye daisy, cornflower, mallow: neighbours in the row mingle, and their mixtures are colours too
const PETAL = array<vec3f, 5>(vec3f(0.80, 0.075, 0.02), vec3f(0.90, 0.56, 0.02), vec3f(0.78, 0.78, 0.72),
    vec3f(0.085, 0.13, 0.80), vec3f(0.62, 0.09, 0.50));
const MIDDLE = array<vec3f, 5>(vec3f(0.02, 0.015, 0.02), vec3f(0.60, 0.36, 0.01), vec3f(0.75, 0.42, 0.02),
    vec3f(0.09, 0.03, 0.32), vec3f(0.75, 0.55, 0.50));
// how many petals; how wide one is for its length; how far they stand up from flat; the flower's size; its middle's share
const PETALS = array<f32, 5>(4.0, 5.0, 10.0, 8.0, 5.0);
const WIDE = array<f32, 5>(1.25, 0.95, 0.34, 0.55, 0.85);
const CUP = array<f32, 5>(0.55, 0.50, 0.06, 0.45, 0.30);
const ACROSS = array<f32, 5>(1.35, 0.70, 1.05, 0.90, 1.0);
const INNER = array<f32, 5>(0.17, 0.24, 0.30, 0.24, 0.14);

/** the broad patches of warmer seed grass, 0 to 1, as far as a pixel of f metres shows them */
fn meadowGrain(xz: vec2f, f: f32) -> f32 {
    let seen = resolved(8.7, f);
    if seen <= 0.0 { return 0.5; }
    return mix(0.5, vnoise(xz * 0.115, streamSalt(MEADOW_SEED, S_MEADOW_PATCH)), seen);
}
/** what they multiply the grass's colour by: cool and blue to warm and rusty (land.rs has it for the CPU) */
fn meadowTint(grain: f32) -> vec3f {
    return mix(vec3f(0.73, 0.86, 1.12), vec3f(1.42, 1.1, 0.84), smoothstep(0.12, 0.93, grain));
}
/** the share of the grass that stands clear of the winter's snow, which lies deeper the higher the ground (metres over the sea) */
fn meadowClear(height: f32, snow: f32) -> f32 { return 1.0 - 0.8 * snow * smoothstep(22.0, 45.0, height); }
/** how many of the blades are listed at a footprint (populations.ts meadowCount; grass.rs, kept) */
fn meadowCount(f: f32) -> f32 {
    return 1.0 / (1.0 + max(0.0, f - 6.0 * PX_REF) / (5.0 * PX_REF)) / (1.0 + max(0.0, f - FAR_PX_M) / FAR_PX_M);
}
/** and of those, on ground that faces the eye by `facing`, n of them a square metre */
fn meadowThin(facing: f32, f: f32, n: f32) -> f32 {
    let by = mix(1.0, clamp(facing / FACING_REF, 0.1, 1.0), smoothstep(FAR_PX_M, 2.0 * FAR_PX_M, f));
    return min(by, PIXEL_BLADES * max(facing, 0.02) / max(n * f * f, 1e-9));
}

// petals' area and middle's, in squares of the flower's radius; its middle's share; its mean colour
fn petalsArea(kind: i32) -> f32 { return 0.45 * PETALS[kind] * WIDE[kind]; }
fn middleArea(kind: i32) -> f32 { return 2.6 * INNER[kind] * INNER[kind]; }
fn middleShare(kind: i32) -> f32 { return middleArea(kind) / (petalsArea(kind) + middleArea(kind)); }
fn flowerCol(kind: i32, tone: f32) -> vec3f { return mix(0.9 * tone * PETAL[kind], MIDDLE[kind], middleShare(kind)); }

// Flowers lie as the land does, but for the meadow round the Eye, which keeps its own beds: how far out of it, 0 to 1
fn flowerOut(g: vec3f) -> f32 { return smoothstep(75.0, 125.0, length(g.xz)); }
// in a drift they stand in clumps, a stride across and several, as far as a pixel of f metres shows them
fn flowerClumps(xz: vec2f, f: f32) -> f32 {
    let salt = streamSalt(MEADOW_SEED, S_FLOWER_DRIFT);
    var small = 0.0;
    var large = 0.0;
    if resolved(1.1, f) > 0.0 { small = (vnoise(xz * 0.9, salt) - 0.5) * resolved(1.1, f); }
    if resolved(3.7, f) > 0.0 { large = (vnoise(xz * 0.27 + 5.0, salt) - 0.5) * resolved(3.7, f); }
    return clamp(0.84 + 1.2 * small + 1.2 * large, 0.05, 1.0);
}
// out there: swathes along the contours, a few metres of climb each, broken into drifts with ragged edges
fn landDrift(g: vec3f, f: f32) -> f32 {
    let salt = streamSalt(MEADOW_SEED, S_FLOWER_DRIFT);
    let climb = g.y / 7.0 + 2.0 * vnoise(g.xz * 0.013 + 31.0, salt);
    var v = 0.5 * vnoise(vec2f(climb, 7.5), salt) + 0.5 * vnoise(g.xz * 0.021 + 57.0, salt);
    // (the two finer ones move it 0.14 at most: where that cannot reach the edge of a drift they are not asked)
    if abs(v - 0.54) < 0.17 { v += 0.16 * (vnoise(g.xz * 0.11, salt) - 0.5) + 0.12 * (vnoise(g.xz * 0.42, salt) - 0.5); }
    return mix(0.012, 1.0, smoothstep(0.51, 0.57, v)) * flowerClumps(g.xz, f);
}
// here: dense stands at the peaks of the drift, small colonies across it, a few strays between
fn meadowDrift(xz: vec2f) -> f32 {
    let salt = streamSalt(MEADOW_SEED, S_FLOWER_DRIFT);
    let across = mat2x2f(0.8, 0.6, -0.6, 0.8) * xz;
    let v = 0.55 * vnoise(xz * 0.047, salt) + 0.45 * vnoise(across * vec2f(0.14, 0.24), salt);
    return mix(0.018, 1.0, smoothstep(0.49, 0.67, v));
}
fn flowerDrift(g: vec3f, f: f32) -> f32 {
    let out_ = flowerOut(g);
    if out_ <= 0.0 { return meadowDrift(g.xz); }
    if out_ >= 1.0 { return landDrift(g, f); }
    return mix(meadowDrift(g.xz), landDrift(g, f), out_);
}
// the kind that leads at a place; a flower strays from it by its own number
fn flowerLead(g: vec3f) -> f32 {
    let salt = streamSalt(MEADOW_SEED, S_FLOWER_KIND);
    var lead = 7.0 * vnoise(g.xz * 0.018, salt);
    let out_ = flowerOut(g);
    if out_ > 0.0 {
        let one = 9.0 * vnoise(g.xz * 0.009 + 11.0, salt);
        lead = mix(lead, floor(one) + smoothstep(0.85, 1.0, fract(one)) - 0.2, out_);
    }
    return max(lead, 0.0) + mix(0.8, 0.6, out_) * vnoise(g.xz * 0.31, salt);
}
fn flowerKind(g: vec3f, own: f32) -> i32 { return i32(flowerLead(g) + STRAY * own) % SPECIES; }
/** the mean colour of the flowers there: each kind by the share of the numbers that choose it, and by its size */
fn flowerMean(g: vec3f) -> vec3f {
    let from_ = flowerLead(g);
    var sum = vec3f(0.0);
    var all_ = 0.0;
    for (var i = 0; i < 4; i++) {
        let k = floor(from_) + f32(i);
        let kind = i32(k) % SPECIES;
        let part = max(0.0, min(from_ + STRAY, k + 1.0) - max(from_, k)) * ACROSS[kind] * ACROSS[kind]
            * (petalsArea(kind) + middleArea(kind));
        all_ += part;
        sum += part * flowerCol(kind, 1.0);
    }
    return sum / all_;
}
/** how much of a flower is drawn as one, at f metres a pixel */
fn flowerSeen(f: f32) -> f32 { return resolved(0.7 * FLOWER_SIZE, f); }
/** the share of the meadow's colour that is flowers not drawn, too small or thinned with the blades they stand by: what
 * they cover of the ground there, seen at the sine `facing` */
fn flowerCovers(g: vec3f, f: f32, facing: f32) -> f32 {
    if f < 0.01 { return 0.0; }
    let thick = FLOWER_SHARE * flowerDrift(g, f);
    var kept = meadowCount(f);
    kept *= meadowThin(facing, f, DENSITY * kept);
    let seen = flowerSeen(f);
    let lost = 1.0 - seen * seen * min(1.0, kept / thick); // (seen narrows it both ways)
    let many = DENSITY / 3.0 * thick;
    return lost * (1.0 - exp(-many * FLOWER_FACE * FLOWER_SIZE * FLOWER_SIZE / clamp(facing, 0.25, 1.0)));
}
