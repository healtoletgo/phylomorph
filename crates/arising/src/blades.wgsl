// The Eye's near grass, drawn as shapes: Landfall's blades (src/landfall/populations.ts, GRASS_VS) in WGSL. Each blade is
// a strip of triangles, placed by the world cell it stands in: its rank is its index and its own number over a cell's most
// blades, never the zoom; it is seen by its length on screen (`drawn_`: whole at 6 pixels, gone at 3) and comes and goes
// by narrowing to nothing. Its lean is the one wind (`bend_`), its light the land's own (`direct_`, `fill_`, `air_`,
// `expose_`), all written by the kernel from the picture's Arena; the stand's mean (grass.rs) is these blades' limit.
// Which blades stand is worked out once a view (blade_cs), and only those are drawn (blade_vs).
// Bindings: 0 the view, 1 the terrain's grid, 2 to 4 and 11 to 14 the kernel functions' values, 5 the rings,
// 7 and 8 the shadows, 9 the cover map, 10 the stones.
@group(0) @binding(0) var<uniform> view: array<vec4f, 13>;
@group(0) @binding(5) var<uniform> rings: array<vec4f, 42>;
@group(0) @binding(10) var stones: texture_2d<f32>; // x, z (south), half width (under 0: inside a rock; 0: none), height

const TUFT = 3u;
// the share of the blades that are last year's straw, and what multiplies their colour; the rest are greener by as much,
// so the stand's mean is the same (grass.rs)
const STRAW = 0.07;
const CLUMP = 0.45; // metres
const STRAW_TINT = vec3f(1.9, 1.45, 1.4);
const THIN_BAND = 0.25;
const DEAD = vec4f(2.0, 2.0, 2.0, 1.0);

fn pcg(v: u32) -> u32 {
    let s = v * 747796405u + 2891336453u;
    let w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u;
    return (w >> 22u) ^ w;
}
// four numbers in [0, 1) of a cell (i, j), a blade or tuft and a stream
fn numbers(i: i32, j: i32, n: u32, stream: u32) -> vec4f {
    var h = pcg(bitcast<u32>(i) + pcg(bitcast<u32>(j) + pcg(n + pcg(stream))));
    var r = vec4f(0.0);
    for (var k = 0u; k < 4u; k++) {
        h = pcg(h + k);
        r[k] = f32(h >> 8u) / 16777216.0;
    }
    return r;
}

const STONE_REACH = 44.0;
const STONE_CELL = 0.2;
/** the finest angle a pixel may span: the meadow's edge is as ragged at every zoom */
const FINE_PX = 0.0000873;
fn stoneIn(c: vec2i) -> vec4f { return textureLoad(stones, c & vec2i(511), 0); }
/** whether a small stone or a rock lies at a place (src/landfall/stones.ts underStone): no blade stands there */
fn underStone(at: vec2f) -> bool {
    let p = vec2f(at.x, -at.y);
    let c = vec2i(floor(p / STONE_CELL));
    if stoneIn(c).z < 0.0 { return true; }
    for (var k = 0; k < 9; k++) {
        let s = stoneIn(c + vec2i(k % 3, k / 3) - 1);
        if s.z > 0.0 && length(p - s.xy) < s.z + 0.006 { return true; }
    }
    return false;
}

// where a point (metres from the Eye) is on the canvas, in pixels, and 1 if the lens shows it, else 0: the kernel's `project_`,
// the same Arena expression the CPU's View::project evaluates (sky.rs lens_project)
fn project(p: vec3f) -> vec3f {
    return project_evaluate(vec3f(0.0), p);
}

/** What a vertex of the meadow hands its pixels: each pixel sums its light (Landfall's bladeShade) at its own height up
 * the blade. What is the same all over a blade is flat: only the first corner of each triangle works it out. */
struct Shown {
    @builtin(position) at: vec4f,
    @location(0) colour: vec4f, // and the share of the sun that reaches it
    @location(1) how: vec3f,    // the height up it (0 to 1), how it faces the sun, the glow behind it
    // packed, as what a vertex hands on is most of what a blade costs: the sky's light on it and the sun's, as the air
    // between lets them through; the air's own light before it; the flowers too far to draw, their colour and share
    @location(2) @interpolate(flat) light: vec4u,
}
// a light in one word: 9 bits a channel under one power of two (as rgb9e5ufloat), true to 1 part in 256 of its brightest
fn packLight(light: vec3f) -> u32 {
    let most = max(max(light.x, light.y), max(light.z, 1e-6));
    let power = clamp(floor(log2(most)) + 1.0, -15.0, 16.0);
    let m = vec3u(clamp(light * exp2(9.0 - power) + 0.5, vec3f(0.0), vec3f(511.0)));
    return m.x | (m.y << 9u) | (m.z << 18u) | (u32(power + 15.0) << 27u);
}
fn unpackLight(word: u32) -> vec3f {
    let m = vec3f(vec3u(word, word >> 9u, word >> 18u) & vec3u(511u));
    return m * exp2(f32(word >> 27u) - 24.0);
}

/** Light a vertex of the meadow: height t up its own blade, facing n, `above` the ground at its root, on ground
 * that faces `normal`; `first`: it is the first corner of a triangle; `through`: the most of the sun it lets by. */
fn meadowLit(out: ptr<function, Shown>, first: bool, t: f32, n: vec3f, root: vec3f, above: f32, normal: vec3f, through: f32) {
    let sun = view[6].xyz;
    (*out).colour.w = groundPast(root, above);
    (*out).how = vec3f(t, dot(n, sun), through * pow(max(dot(normalize(root), sun), 0.0), 3.0));
    if !first { return; }
    let ground = smoothstep(0.0, 0.15, dot(normal, sun));
    let air = air_evaluate(vec3f(0.0), root);
    let clear = air_evaluate(vec3f(1.0), root) - air;
    (*out).light = vec4u(packLight(clear * fill_evaluate(n)), packLight(clear * direct_evaluate(vec3f(0.0)) * ground),
        packLight(air), (*out).light.w);
}
@fragment fn blade_fs(in: Shown) -> @location(0) vec4f {
    let t = in.how.x;
    let tip = 1.0 + t * t * t * t;
    let root = mix(0.5, 1.0, t);
    // the flowers stand at the top of the grass, so are lit as its tips are, whatever the height on this blade
    let flowers = unpack4x8unorm(in.light.w); // (its colour's square root)
    let colour = mix(in.colour.rgb, flowers.rgb * flowers.rgb / (tip * root), flowers.w);
    let light = unpackLight(in.light.x) * mix(0.4, 1.0, t) + unpackLight(in.light.y) * ((max(in.how.y, 0.0) + in.how.z * t) * root * in.colour.w);
    return vec4f(display(expose_evaluate(unpackLight(in.light.z) + byNight(tip * colour * light))), 1.0);
}

// the share of a blade the neighbours in front of it hide, `reach` of them between (grass.rs, HIDES)
fn hidden(reach: f32) -> f32 { return reach / (reach + MEADOW_HIDES); }
const BLADE_W_SEEN = 0.011 * 0.5 * 0.6366;

/** A blade that may stand: its place and what is kept of it at this view. The flowers stand by the same ones. */
struct Standing {
    alive: bool,
    key: u32,       // its number in its cell
    root: vec3f,    // metres from the Eye
    surface: vec3f, // the ground there: height, slope east and north
    cover: vec4f,   // coverAt
    tall: f32,      // the share of a full blade's height it grows to
    facing: f32,
    footprint: f32,
    drawn: f32,     // how much of it is drawn, by its length on screen
    share: f32,     // the share of the blades kept here, before and after the ring's own bands
    keep: f32,
    rank: f32,
    r: vec4f,       // its own numbers: jitter, cover, rank; facing, height, lean, width
    s: vec4f,
    grass: i32,     // which it is of (meadow.wgsl, grassOf)
    high: vec2f,    // the least and greatest height of that grass, metres
    clump: f32,     // -1 in a dip between the clumps to 1 in one, 0 where none can be told
}
/** the blade `blade` of a listed block: blades go round its sub-cells, that sub-cell's (n / w^2)th */
fn standingAt(blade: u32, cell: vec4f) -> Standing {
    var it: Standing;
    let packed = u32(cell.z);
    let ring = packed % 16u;
    let across_ = 1u << (packed / 16u);
    let corner_ = u32(cell.w);
    let r0 = rings[3u * ring];
    let r1 = rings[3u * ring + 1u];
    let band = rings[3u * ring + 2u];
    let ci = i32(cell.x);
    let cj = i32(cell.y);
    let subs = u32(r1.z);
    let least = across_ * across_;
    let local = blade % least;
    let sx = corner_ / 256u + local % across_;
    let sy = corner_ % 256u + local / across_;
    let nth = blade / least;
    it.key = (sy * subs + sx) * u32(r1.y) + nth;
    it.r = numbers(ci, cj, it.key, 1u);
    let tu = numbers(ci, cj, it.key / TUFT, 3u);
    let xz = (vec2f(f32(ci), f32(cj)) + (vec2f(f32(sx), f32(sy)) + tu.xy) / f32(subs)) * r0.x + (it.r.xy - 0.5) * 0.012;
    let dist = length(xz);
    let ringBand = select(1.0, smoothstep(band.x, band.y, dist), band.y > 0.0)
        * select(1.0, 1.0 - smoothstep(band.z, band.w, dist), band.w > 0.0);
    it.rank = (f32(nth) + it.r.w) / r1.y;
    // how many are kept and how much is drawn of each, at this footprint: the kernel's, the mean's own
    it.footprint = dist * length(view[1].xyz);
    let nearby = drawn_evaluate(vec3f(0.0), vec3f(it.footprint, 0.0, 0.0));
    let kept = nearby.z;
    it.drawn = nearby.x;
    if it.rank >= kept * ringBand || it.drawn <= 0.0 { return it; }
    // the ground under the root
    let radius = max(dist, 1e-3);
    it.surface = terrainSurface(radius, xz / radius, terrainAzimuth(xz));
    if it.surface.x <= terrainSea { return it; }
    let hg = it.surface.x - (grid[0] + terrainClearance);
    it.root = vec3f(xz.x, hg, xz.y);
    let grown = view[4].w / MEADOW_HIGH;
    if !mayBeSeen(it.root, it.footprint, max(max(view[4].w, grown * grassTexel(4, 0).y) * SEED_STALK, 0.8)) { return it; }
    let there = drawn_evaluate(vec3f(0.0), vec3f(it.footprint, it.surface.x - terrainSea, length(it.surface.yz)));
    // the meadow's own cover (cover.wgsl): fewer blades stand toward its edge, and shorter; rushes by the water stand taller
    it.cover = coverAt(xz);
    let stands = ragged(it.cover.x * there.y * meadowClear(it.surface.x - terrainSea, view[8].x), coverRag(xz, max(0.05, dist * FINE_PX)));
    if it.r.z > 1.1 * stands || (dist < STONE_REACH && underStone(xz)) { return it; }
    it.tall = mix(0.3, 1.0, smoothstep(0.05, 0.9, stands));
    // how much the ground faces the eye: its normal against the way to the eye (the listing reads the same, blades.js)
    let up = vec3f(-it.surface.y, 1.0, -it.surface.z);
    it.facing = clamp(dot(up, -it.root) / (length(up) * max(length(it.root), 0.1)), 0.0, 1.0);
    it.share = kept * meadowThin(it.facing, it.footprint, DENSITY * kept);
    it.keep = it.share * ringBand;
    it.alive = it.rank < it.keep;
    if it.alive {
        it.s = numbers(ci, cj, it.key, 2u);
        it.grass = -1;
        it.high = view[4].zw;
        if grassesMany() > 0 {
            it.grass = grassOf(grassesAt(xz), numbers(ci, cj, it.key / TUFT, 5u).x);
            if it.grass >= 0 { it.high = grown * grassTexel(it.grass, 1).xy; }
        }
        // grass grows in clumps: the blades of one stand taller together and take the light, over the dips between
        let clump = resolved(CLUMP, 4.0 * it.footprint);
        if clump > 0.0 {
            let v = vnoise(vec2f(it.root.x, -it.root.z) / CLUMP + 0.35 * tu.zw, streamSalt(MEADOW_SEED, S_MEADOW_PATCH));
            it.clump = clump * (2.0 * smoothstep(0.2, 0.8, v) - 1.1); // (the tall hide the short: so the mean stays)
            it.tall *= 1.0 + 0.4 * it.clump;
        }
    }
    return it;
}

/** One group of the listing (blades.js): its first block, its blocks, how many things of a kind a block may hold, their
 * shape, and where the ones that stand are kept, with room for how many of that shape; the first of the 64s its things
 * are looked at in, and how many jobs there are. */
struct Job { first: u32, blocks: u32, many: u32, shape: u32, base: u32, room: u32, start: u32, jobs: u32 }
struct Draw { vertices: atomic<u32>, instances: u32, first: u32, from_: u32 }
@group(1) @binding(0) var<storage, read> jobs: array<Job>;
var<private> job: Job;
@group(1) @binding(1) var<storage, read> listed: array<vec4f>;
/** All the jobs are one dispatch: a dispatch each, and there are a hundred, waits for the one before. Finds the job that
 * the 64 numbered `group` is of, and says which of its things the `local`th is. */
fn thingOf(group: vec3u, local: u32) -> u32 {
    let nth = group.x + ROW * group.y;
    var low = 0u;
    var high = jobs[0].jobs;
    while high - low > 1u {
        let mid = (low + high) / 2u;
        if jobs[mid].start <= nth { low = mid; } else { high = mid; }
    }
    job = jobs[low];
    return (nth - job.start) * 64u + local;
}
const ROW = 1024u; // (picked.js)
struct Drawn { draws: array<Draw, 3>, left_out: array<atomic<u32>, 3> }
@group(1) @binding(2) var<storage, read_write> drawn: Drawn;
const NO_ROOM = 0xffffffffu;
/** Where the next thing of this job's shape, drawn with so many corners, is kept. With no room left it is not drawn but
 * counted: picked.js reads the count, says so and makes room. */
fn roomFor(corners: u32) -> u32 {
    let before = atomicAdd(&drawn.draws[job.shape].vertices, corners) / corners;
    if before < job.room { return job.base + before; }
    atomicSub(&drawn.draws[job.shape].vertices, corners);
    atomicAdd(&drawn.left_out[job.shape], 1u);
    return NO_ROOM;
}

/** whether what stands `tall` metres high at a root can show on the canvas, bent any way */
fn mayShow(root: vec3f, footprint: f32, tall: f32) -> bool {
    let screen = project(root);
    if screen.z == 0.0 { return length(root) < 3.0; }
    let reach = vec2f(1.5 * tall / footprint + 2.0);
    return all(screen.xy > -reach) && all(screen.xy < 2.0 * view[3].xy + reach);
}

@group(1) @binding(9) var hits: texture_2d<f32>; // hits.js: under 0 the land's distance, over 0 the sea's
/** Whether what stands `tall` metres high at a root, bent any way, may be on the canvas and over the land before it. What is
 * under a hidden place is hidden too, so its top is asked of, and as far to each side as it may lean. */
fn mayBeSeen(root: vec3f, footprint: f32, tall: f32) -> bool {
    let top = root + vec3f(0.0, tall, 0.0);
    let at = project(top);
    if at.z == 0.0 { return true; }
    // (its foot is within twice its height of its top, as mayShow has it from the foot)
    let size = 2.0 * view[3].xy;
    let reach = vec2f(3.0 * tall / footprint + 2.0);
    if any(at.xy < -reach) || any(at.xy > size + reach) { return false; }
    let last = vec2i(textureDimensions(hits)) - 1;
    let far = 0.998 * length(top) - 0.5;
    for (var side = -1.0; side < 1.5; side += 1.0) {
        let land = textureLoad(hits, clamp(vec2i(at.xy + vec2f(side * tall / footprint, 0.0)), vec2i(0), last), 0).x;
        if land >= 0.0 || -land > far { return true; }
    }
    return false;
}

// A place in two words: 19 bits a coordinate under one power of two, so it is true to 4 parts in a million of its distance,
// a twentieth of a pixel in the narrowest view.
fn packPlace(at: vec3f) -> vec2u {
    let most = max(max(abs(at.x), abs(at.y)), max(abs(at.z), 1e-6));
    let power = floor(log2(most)) + 1.0;
    let m = vec3u(clamp(vec3i(round(at * exp2(18.0 - power))), vec3i(-262143), vec3i(262143)) + 262144);
    return vec2u(m.x | (m.y << 19u), (m.y >> 13u) | (m.z << 6u) | (u32(power + 64.0) << 25u));
}
fn unpackPlace(words: vec2u) -> vec3f {
    let m = vec3u(words.x, (words.x >> 19u) | (words.y << 13u), words.y >> 6u) & vec3u(524287u);
    return vec3f(vec3i(m) - 262144) * exp2(f32(words.y >> 25u) - 82.0);
}

// the way ground of a slope faces, in the low 18 bits of a word
fn packNormal(slope: vec2f) -> u32 {
    let m = vec2u(round((normalize(vec3f(-slope.x, 1.0, -slope.y)).xz * 0.5 + 0.5) * 511.0));
    return m.x | (m.y << 9u);
}
fn unpackNormal(word: u32) -> vec3f {
    let level = vec2f(vec2u(word, word >> 9u) & vec2u(511u)) / 255.5 - 1.0;
    return vec3f(level.x, sqrt(max(1.0 - dot(level, level), 0.0)), level.y);
}

/** A blade that stands in this view, as blade_cs leaves it for its corners. Kept small: a view may hold a million. */
struct Blade {
    root: vec2u,    // packPlace, metres from the Eye
    own: u32,       // the ground's normal, east and north (9 bits each), then its bearing (8) and how it leans (6)
    size: u32,      // its height and width, two halves
    shown: u32,     // four unorms: the height it is seen from; its colour's mean, and how far its own height tells; rush
    tone: u32,      // packLight
    flowers: u32,   // the flowers too far to draw: their colour's square root and their share
}
@group(1) @binding(3) var<storage, read_write> bladesPicked: array<Blade>;
@group(1) @binding(4) var<storage, read> blades: array<Blade>;
// corners of a blade of 3, 2 and 1 lengths, three a triangle
const BLADE_CORNERS = array<u32, 3>(15u, 9u, 3u);

/** the ground's normal under a blade, its bearing and its lean, in a word (Blade.own) */
fn packOwn(it: Standing) -> u32 {
    return packNormal(it.surface.yz) | (min(u32(it.s.x * 256.0), 255u) << 18u) | (min(u32(it.s.z * 64.0), 63u) << 26u);
}
fn unpackOwn(own: u32) -> vec2f { return (vec2f(f32((own >> 18u) & 255u), f32(own >> 26u)) + 0.5) / vec2f(256.0, 64.0); }

const SEED_EVERY = 5u * TUFT; // the first blade of every fifth tuft may bear seed
const SEED_STALK = 1.3; // the tallest stalk that does, as a multiple of the tallest blade
/** Some of the grass, in patches, has gone to seed: how far, 0 to 1, for the `nth` blade of a sub-cell. */
fn seeding(it: Standing, nth: u32) -> f32 {
    if nth % SEED_EVERY != 0u { return 0.0; }
    let patch_ = vnoise(vec2f(it.root.x, -it.root.z) * 0.22, streamSalt(MEADOW_SEED, S_MEADOW_PATCH));
    return smoothstep(0.25, 0.5, patch_ + 0.5 * (fract(it.r.w * 97.3) - 0.5));
}
/** how high a blade stands: one that bears seed (`head` over 0) stands above the rest */
fn stalk(it: Standing, head: f32) -> f32 {
    let H = mix(mix(it.high.x, it.high.y, it.s.y), it.high.y * mix(0.8, SEED_STALK, it.s.y), head);
    return min(H * it.tall * (1.0 + 0.8 * it.cover.z), it.high.y * SEED_STALK);
}
/** how many neighbours stand in front of a blade so high */
fn neighbours(it: Standing, H: f32) -> f32 {
    return DENSITY * BLADE_W_SEEN * H / max(it.facing / sqrt(1.0001 - it.facing * it.facing), 0.03);
}
/** the height a blade is seen from: the neighbours the dropped ranks would have been hide its base */
fn seenFrom(it: Standing, reach: f32) -> f32 { return max(hidden(reach) - hidden(reach * it.share), 0.0); }

/** How a blade H high bends, by its own numbers and the wind. */
struct Curve { high: f32, face: vec2f, toward: vec2f, lean: f32 }
fn curveOf(root: vec3f, H: f32, s: vec2f, rush: f32) -> Curve {
    let a = 6.2831853 * s.x;
    let face = vec2f(cos(a), sin(a));
    let bend = bend_evaluate(vec3f(0.0), root).xz;
    let lenF = clamp(H / 0.45, 0.6, 1.7);
    let own = lenF * (0.12 + 0.5 * s.y) * 0.8;
    let windy = smoothstep(0.0, 0.25, 30.0 * length(bend));
    let Lv = mix(face * own, bend * lenF + face * (0.25 * own), 0.8 * windy);
    let flutter = 0.04 * sin(view[4].y * 3.1 + 40.0 * s.x) * (0.3 + windy);
    return Curve(H, face, normalize(Lv + 1e-4), (length(Lv) + flutter) * (1.0 - 0.63 * rush));
}
/** the place t of the way up it */
fn alongCurve(root: vec3f, c: Curve, t: f32) -> vec3f {
    let out_ = c.toward * (c.high * c.lean * (0.45 * t + 0.55 * t * t));
    return root + vec3f(out_.x, c.high * t * (1.0 - 0.25 * c.lean * c.lean * t * t) - 0.05, out_.y);
}

@compute @workgroup_size(64) fn blade_cs(@builtin(workgroup_id) group: vec3u, @builtin(local_invocation_index) local: u32) {
    let own = thingOf(group, local);
    if own >= job.blocks * job.many { return; }
    let cell = listed[job.first + own / job.many];
    let it = standingAt(own % job.many, cell);
    if !it.alive { return; }
    let H = stalk(it, seeding(it, (own % job.many) >> (2u * (u32(cell.z) / 16u))));
    if !mayShow(it.root, it.footprint, H) { return; }
    let dist = length(it.root.xz);
    var W = 0.011 * (0.7 + 0.6 * it.s.w) / max(it.share, 1e-3);
    W = min(max(W, it.footprint), H / mix(15.0, 6.0, smoothstep(3.0, 12.0, dist)));
    W *= it.drawn * clamp((it.keep - it.rank) / (THIN_BAND * it.keep), 0.0, 1.0) / (1.0 - 0.5 * THIN_BAND);
    // the neighbours the dropped ranks would have been hide the base: a thinned blade is seen from t0 up, its colour the
    // mean of that part
    let place = vec3f(it.root.x, it.surface.x, -it.root.z);
    let reach = neighbours(it, H);
    let t0 = seenFrom(it, reach);
    let square = 1.0 - 0.7 / (1.0 + 0.02 * reach);
    let straw = fract(it.r.w * 23.9) < STRAW;
    let tone = (0.8 + 0.4 * fract(it.r.w * 61.7)) * (1.0 + 0.3 * it.clump) * select((1.0 - STRAW * STRAW_TINT) / (1.0 - STRAW), STRAW_TINT, straw)
        * meadowTint(meadowGrain(place.xz, 0.0)) * grassCol(it.grass) * view[7].xyz;
    // the flowers too far to draw colour the grass they stand in
    var flowers = 0u;
    if it.cover.z <= 0.05 {
        let lost = flowersLost(place, it.footprint, it.facing, 0.0);
        let covers = lost.w * view[9].x;
        if covers > 0.0 { flowers = pack4x8unorm(vec4f(sqrt(lost.xyz), covers)); }
    }
    let corners = BLADE_CORNERS[job.shape];
    let at = roomFor(corners);
    if at == NO_ROOM { return; }
    bladesPicked[at] = Blade(packPlace(it.root), packOwn(it), pack2x16float(vec2f(H, W)), pack4x8unorm(vec4f(t0, square, smoothstep(0.0, 1.0, it.share), it.cover.z)),
        packLight(tone), flowers);
}

@vertex fn blade_vs(@builtin(vertex_index) vertex: u32) -> Shown {
    var out: Shown;
    let shape = vertex >> 28u;
    let corners = BLADE_CORNERS[shape];
    let index = vertex & 0xfffffffu;
    let it = blades[index / corners];
    // a strip of 2 segs - 1 triangles, turned alternately
    let segs = 3u - shape;
    let k = index % corners;
    let tri = k / 3u;
    let v = tri + select(select(3u - k % 3u, 0u, k % 3u == 0u), k % 3u, tri % 2u == 0u);
    let root = unpackPlace(it.root);
    let xz = root.xz;
    let normal = unpackNormal(it.own);
    let size = unpack2x16float(it.size);
    let H = size.x;
    let shown = unpack4x8unorm(it.shown);
    // the strip's corner: row up the blade and side
    let side = f32(v & 1u);
    let t = f32(v / 2u) / f32(segs);
    let foot = select(select(1.0, 0.6, segs > 1u), 0.3, segs > 2u);
    let W = size.y * select(select(1.0 - 0.92 * (t - 0.1) / 0.9, mix(foot, 1.0, t / 0.1), t < 0.1), 0.0, v == 2u * segs);
    let curve = curveOf(root, H, unpackOwn(it.own), shown.w);
    let face = curve.face;
    let across = vec2f(-face.y, face.x);
    let vdn = abs(dot(face, normalize(-xz + 1e-4)));
    let thick = pow(1.0 - vdn, 4.0) * smoothstep(0.0, 0.2, vdn);
    let aside = across * ((side - 0.5) * W * (1.0 + 1.5 * thick));
    let p = alongCurve(root, curve, t) + vec3f(aside.x, 0.0, aside.y);
    let screen = project(p);
    if screen.z == 0.0 { out.at = DEAD; return out; }
    let d = length(p);
    out.at = vec4f(screen.x / view[3].x - 1.0, 1.0 - screen.y / view[3].y, d / (d + 50.0), 1.0);
    var n = normalize(vec3f(face.x, curve.lean * t * 0.8, face.y));
    if dot(n, p) > 0.0 { n = -n; }
    let wave = GRASS_SHEEN * stirredAt(xz, 0.0).slope;
    n = normalize(mix(vec3f(-wave.x, 1.0, -wave.y), n, 0.4));
    let up = shown.x + (1.0 - shown.x) * t;
    let colour = mix(MEADOW_ROOT, MEADOW_TIP, mix(shown.y, t * t, shown.z)) * mix(vec3f(1.0), vec3f(0.65, 0.9, 1.3), shown.w);
    out.colour = vec4f(colour * unpackLight(it.tone), 0.0);
    out.light.w = it.flowers;
    let through = mix(MEADOW_THROUGH, FLOWERS_THROUGH, unpack4x8unorm(it.flowers).w);
    meadowLit(&out, k % 3u == 0u, up, n, root, p.y - root.y, normal, through);
    return out;
}
