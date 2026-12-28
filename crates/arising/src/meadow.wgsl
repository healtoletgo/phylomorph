// The meadow, Landfall's (src/landfall/populations.ts, MEADOW and FLOWERS): its stands of cooler and warmer grass, how its
// blades thin, which flowers stand where, and their mean for wherever one is smaller than a pixel. What a flower loses by
// the size of the pixel (flowerSeen) the meadow's own colour takes up (flowersLost), so a hill keeps its colour. The
// drawn flowers, the blades and the picture all read this.
// Places are Landfall's: metres east of the Eye, height, metres south. Needs noise.js and MEADOW_SEED.
const FAR_PX_M = 0.02;
const PX_REF = 0.00104;
const PIXEL_BLADES = 0.5;
const FACING_REF = 0.25;
const DENSITY = 624.0; // blades a square metre: 195 * GRASS_DENSITY (3.2)
// WILD_SHARE: the share of the tufts with a wild flower, where they stand thickest and no population is; WILD_SCALE: the
// least and the most of their sizes
const STRAY = 1.3;
// The kinds of flower are the scene's (its population in drifts, written here by meadow.rs), SPECIES of them, a list for each thing
// one is told by: neighbours in it mingle, and their mixtures are colours too. PETALS: how many; WIDE: how wide one is for its
// length; CUP: how far they stand up from flat; ACROSS: the flower's size, of the mean one's (FLOWER_SIZE, metres); INNER: its
// middle's share of it; its colours, each from one to another. FLOWER_FACE: how much of its square one covers as it is seen.

/** the broad patches of warmer seed grass, 0 to 1, as far as a pixel of f metres shows them */
fn meadowGrain(xz: vec2f, f: f32) -> f32 {
    let seen = resolved(8.7, f);
    if seen <= 0.0 { return 0.5; }
    return mix(0.5, vnoise(xz * 0.115, streamSalt(MEADOW_SEED, S_MEADOW_PATCH)), seen);
}
/** what they multiply a grass's colour by: cool and blue to warm and rusty (land.rs has it for the CPU) */
fn meadowTint(grain: f32) -> vec3f {
    return mix(vec3f(0.73, 0.86, 1.12), vec3f(1.42, 1.1, 0.84), smoothstep(0.12, 0.93, grain));
}
// The sown grasses, up to 4, beside the flowers' populations: a row each, its colour and the share of the tufts it takes; its
// blades' least and greatest height; then how many there are. A tuft is of one of them, or (-1) of the scene's own.
fn grassTexel(grass: i32, i: i32) -> vec4f { return textureLoad(stirs, vec2i(10 + i, grass), 0); }
fn grassesMany() -> i32 { return i32(grassTexel(4, 0).x); }
/** the share of the tufts that are of each at a place (east, north) */
fn grassesAt(at: vec2f) -> vec4f {
    var it = vec4f(0.0);
    let many = grassesMany();
    if many == 0 { return it; }
    let whole = grassesWhole(at);
    for (var i = 0; i < many; i++) { if whole[i] > 0.0 { it[i] = whole[i] * grassTexel(i, 0).w; } }
    return it;
}
/** which one a tuft is of, by a number of its own */
fn grassOf(shares: vec4f, own: f32) -> i32 {
    var left = own;
    for (var i = 0; i < 4; i++) {
        left -= shares[i];
        if left < 0.0 { return i; }
    }
    return -1;
}
fn grassCol(grass: i32) -> vec3f {
    if grass < 0 { return MEADOW_COLOUR; }
    return grassTexel(grass, 0).xyz;
}
/** their mean colour at a place, where a blade is too small to see: each by how many there are and how high it stands */
fn grassMean(at: vec2f) -> vec3f {
    let shares = grassesAt(at);
    let sown = dot(shares, vec4f(1.0));
    if sown <= 0.0 { return MEADOW_COLOUR; }
    var sum = max(1.0 - sown, 0.0) * vec4f(MEADOW_COLOUR, 1.0);
    for (var i = 0; i < 4; i++) {
        if shares[i] > 0.0 { sum += shares[i] * grassTexel(i, 1).z * vec4f(grassTexel(i, 0).xyz, 1.0); }
    }
    return sum.xyz / sum.w;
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

/** a kind of flower: the names are the lists' above; its colours each from one to another; its least and greatest scale */
struct Kind {
    petals: f32, wide: f32, cup: f32, across: f32, inner: f32, through: f32, middleThrough: f32,
    petalFrom: vec3f, petalTo: vec3f, middleFrom: vec3f, middleTo: vec3f, scale: vec2f,
}
fn wildKind(i: i32) -> Kind {
    return Kind(PETALS[i], WIDE[i], CUP[i], ACROSS[i], INNER[i], PETAL_THROUGH[i], MIDDLE_THROUGH[i],
        PETAL_FROM[i], PETAL_TO[i], MIDDLE_FROM[i], MIDDLE_TO[i], WILD_SCALE);
}
// The populations' are numbers beside the stirs' (stirs.js, setBeds), so that one can come while the scene runs: a row each,
// then how many there are and the most of the tufts that may have a flower.
fn bedTexel(bed: i32, i: i32) -> vec4f { return textureLoad(stirs, vec2i(4 + i, bed), 0); }
fn bedKind(bed: i32) -> Kind {
    let a = bedTexel(bed, 0);
    let b = bedTexel(bed, 1);
    let c = bedTexel(bed, 2);
    let d = bedTexel(bed, 3);
    return Kind(a.x, a.y, a.z, a.w / FLOWER_SIZE, b.x, b.y, b.z,
        c.xyz, d.xyz, bedTexel(bed, 4).xyz, bedTexel(bed, 5).xyz, vec2f(c.w, d.w));
}
fn bedShare(bed: i32) -> f32 { return bedTexel(bed, 1).w; }
fn bedsMany() -> i32 { return i32(bedTexel(4, 0).x); }
fn flowerMost() -> f32 { return max(bedTexel(4, 0).y, WILD_SHARE); }
/** a kind by its number: the wild ones, then the populations' */
fn kindAt(i: i32) -> Kind {
    if i < SPECIES { return wildKind(i); }
    return bedKind(i - SPECIES);
}
// petals' area and middle's, in squares of the flower's radius; its middle's share; its mean colour
fn petalsArea(kind: Kind) -> f32 { return 0.45 * kind.petals * kind.wide; }
fn middleArea(kind: Kind) -> f32 { return 2.6 * kind.inner * kind.inner; }
fn middleShare(kind: Kind) -> f32 { return middleArea(kind) / (petalsArea(kind) + middleArea(kind)); }
/** how much of the mean flower's square one of a population's covers as it is seen */
fn bedFace(kind: Kind) -> f32 {
    let square = dot(kind.scale, kind.scale) + kind.scale.x * kind.scale.y;
    let wild = dot(WILD_SCALE, WILD_SCALE) + WILD_SCALE.x * WILD_SCALE.y;
    return FACES * kind.across * kind.across * (petalsArea(kind) + middleArea(kind)) * square / wild;
}
/** a flower's petals and its middle, `own` of the way from one of their colours to the other */
fn petalCol(kind: Kind, own: f32) -> vec3f { return mix(kind.petalFrom, kind.petalTo, own); }
fn middleCol(kind: Kind, own: f32) -> vec3f { return mix(kind.middleFrom, kind.middleTo, own); }
fn flowerCol(kind: Kind, tone: f32, own: f32) -> vec3f {
    return mix(0.9 * tone * petalCol(kind, own), middleCol(kind, own), middleShare(kind));
}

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
// the kind that leads at a place (the noise goes round the whole list, and on, so that each kind leads somewhere); a flower strays from it by its own number
fn flowerLead(g: vec3f) -> f32 {
    let salt = streamSalt(MEADOW_SEED, S_FLOWER_KIND);
    var lead = 1.4 * f32(SPECIES) * vnoise(g.xz * 0.018, salt);
    let out_ = flowerOut(g);
    if out_ > 0.0 {
        let one = 1.8 * f32(SPECIES) * vnoise(g.xz * 0.009 + 11.0, salt);
        lead = mix(lead, floor(one) + smoothstep(0.85, 1.0, fract(one)) - 0.2, out_);
    }
    return max(lead, 0.0) + mix(0.8, 0.6, out_) * vnoise(g.xz * 0.31, salt);
}
fn flowerKind(g: vec3f, own: f32) -> i32 { return i32(flowerLead(g) + STRAY * own) % SPECIES; }
// What flowers at a place: here alone the populations (population { of = poppy }) and the wild kinds share the tufts out.
/** the share of the tufts at a flower: of each population's, and of the wild ones, which take what those leave */
struct Flowering { beds: vec4f, wild: f32 }
fn floweringAt(g: vec3f, f: f32) -> Flowering {
    var it = Flowering(vec4f(0.0), 0.0);
    let many = bedsMany();
    if many > 0 {
        let whole = bedsAt(vec2f(g.x, -g.z));
        for (var i = 0; i < many; i++) { if whole[i] > 0.0 { it.beds[i] = whole[i] * bedShare(i); } }
    }
    it.wild = WILD_SHARE * flowerDrift(g, f) * max(1.0 - dot(it.beds, vec4f(1.0)), 0.0);
    return it;
}
fn flowerThick(it: Flowering) -> f32 { return it.wild + dot(it.beds, vec4f(1.0)); }
/** the kind of one that stands there, by two numbers of its own */
fn kindOf(it: Flowering, g: vec3f, whose: f32, own: f32) -> i32 {
    var left = whose * flowerThick(it);
    var last = 0;
    for (var i = 0; i < 4; i++) {
        if it.beds[i] <= 0.0 { continue; }
        left -= it.beds[i];
        last = SPECIES + i;
        if left < 0.0 { return last; }
    }
    // (a last step of rounding, where there are no wild ones)
    if WILD_SHARE == 0.0 { return last; }
    return flowerKind(g, own);
}
/** what the populations' flowers there cover, as a sum over them (w), and their colours' by it */
fn flowersOver(it: Flowering) -> vec4f {
    var sum = vec4f(0.0);
    for (var i = 0; i < 4; i++) {
        if it.beds[i] <= 0.0 { continue; }
        let kind = bedKind(i);
        sum += it.beds[i] * bedFace(kind) * vec4f(flowerCol(kind, 1.0, 0.5), 1.0);
    }
    return sum;
}
/** the mean colour of the flowers there (`it`; `over`, what the populations' cover): each by how many there are, and by
 * what one covers */
fn flowerMean(g: vec3f, it: Flowering, over: vec4f) -> vec3f {
    if bedsMany() == 0 { return wildMean(g); }
    var sum = over;
    if it.wild > 0.0 { sum += it.wild * FLOWER_FACE * vec4f(wildMean(g), 1.0); }
    return sum.xyz / max(sum.w, 1e-9);
}
/** and of the wild ones: each kind by the share of the numbers that choose it, and by its size */
fn wildMean(g: vec3f) -> vec3f {
    if WILD_SHARE == 0.0 { return vec3f(0.0); }
    let from_ = flowerLead(g);
    var sum = vec3f(0.0);
    var all_ = 0.0;
    for (var i = 0; i < 4; i++) {
        let k = floor(from_) + f32(i);
        let kind = wildKind(i32(k) % SPECIES);
        let part = max(0.0, min(from_ + STRAY, k + 1.0) - max(from_, k)) * kind.across * kind.across
            * (petalsArea(kind) + middleArea(kind));
        all_ += part;
        sum += part * flowerCol(kind, 1.0, 0.5);
    }
    return sum / all_;
}
/** how much of a flower is drawn as one, at f metres a pixel */
fn flowerSeen(f: f32) -> f32 { return resolved(0.7 * FLOWER_SIZE, f); }
/** the flowers not drawn, too small or thinned with the blades they stand by: their mean colour, and the share of the
 * meadow's colour that is theirs (w), what they cover of the ground there seen at the sine `facing`. Where that is no more
 * than `least` there are none. */
fn flowersLost(g: vec3f, f: f32, facing: f32, least: f32) -> vec4f {
    if f < 0.01 { return vec4f(0.0); }
    let it = floweringAt(g, f);
    let thick = flowerThick(it);
    if thick <= 0.0 { return vec4f(0.0); }
    var kept = meadowCount(f);
    kept *= meadowThin(facing, f, DENSITY * kept);
    let seen = flowerSeen(f);
    let lost = 1.0 - seen * seen * min(1.0, kept / thick); // (seen narrows it both ways)
    let over = flowersOver(it);
    let faces = DENSITY / 3.0 * (it.wild * FLOWER_FACE + over.w);
    let covers = lost * (1.0 - exp(-faces * FLOWER_SIZE * FLOWER_SIZE / clamp(facing, 0.25, 1.0)));
    if covers <= least { return vec4f(0.0); }
    return vec4f(flowerMean(g, it, over), covers);
}
