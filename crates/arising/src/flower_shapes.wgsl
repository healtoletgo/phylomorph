// The flowers near enough to see, as shapes (src/landfall/populations.ts, FLOWER_VS): each stands by the first blade of a
// tuft (blades.wgsl, standingAt), the first tufts by rank, so they thin with the grass. Which stand is worked out once a
// view (flower_cs), and only those are drawn. How finely one is drawn goes by its size on screen (blades.js): 0 a stem of
// two lengths, its petals and its middle; 1 a triangle each; 2 a stem and a square.
const FLOWER_CORNERS = array<u32, 3>(84u, 33u, 9u);

struct Flower {
    root: vec2u,    // packPlace, metres from the Eye
    own: u32,       // the ground's normal, east and north (9 bits each), then its kind (6) and how it leans (8)
    // four unorms: the share of a full blade's height the grass there grows to; how much of it is drawn; its size, its tone
    look: u32,
    more: u32,      // its height and bearing, two unorms
    s: u32,         // its sway and tilt, two unorms
    high: f32,      // how high the tallest blades of the grass there are, metres
}
@group(1) @binding(5) var<storage, read_write> flowersPicked: array<Flower>;
@group(1) @binding(6) var<storage, read> flowers: array<Flower>;

@compute @workgroup_size(64) fn flower_cs(@builtin(workgroup_id) group: vec3u, @builtin(local_invocation_index) local: u32) {
    let thing = thingOf(group, local);
    if thing >= job.blocks * job.many { return; }
    let cell = listed[job.first + thing / job.many];
    let nth = thing % job.many;
    // the nth flower of a block stands by the first blade of a tuft, round its sub-cells
    let across_ = 1u << (u32(cell.z) / 16u);
    let least = across_ * across_;
    let by = standingAt(TUFT * (nth / least) * least + nth % least, cell);
    if !by.alive || by.cover.z > 0.05 { return; }
    let band = by.keep / max(by.share, 1e-6);
    if by.rank >= flowerMost() * band { return; }
    let place = vec3f(by.root.x, by.surface.x, -by.root.z);
    let there = floweringAt(place, 0.0);
    let most = view[9].x * min(flowerThick(there) * band, by.keep);
    if most <= 0.0 || by.rank >= most { return; }
    let seen = flowerSeen(by.footprint) * clamp((most - by.rank) / (THIN_BAND * most), 0.0, 1.0);
    if seen <= 0.0 { return; }
    if !mayShow(by.root, by.footprint, max(0.8, 1.3 * by.high.y)) { return; }
    let more = numbers(i32(cell.x), i32(cell.y), by.key, 4u);
    let corners = FLOWER_CORNERS[job.shape];
    let at = roomFor(corners);
    if at == NO_ROOM { return; }
    let own = packNormal(by.surface.yz) | (u32(kindOf(there, place, more.x, more.y)) << 18u) | (min(u32(by.s.z * 256.0), 255u) << 24u);
    flowersPicked[at] = Flower(packPlace(by.root), own, pack4x8unorm(vec4f(by.tall, seen, by.r.xy)), pack2x16unorm(more.zw),
        pack2x16unorm(by.s.xy), by.high.y);
}

@vertex fn flower_vs(@builtin(vertex_index) vertex: u32) -> Shown {
    var out: Shown;
    out.at = DEAD;
    let level = vertex >> 28u;
    let corners = FLOWER_CORNERS[level];
    let near = level == 0u;
    let index = vertex & 0xfffffffu;
    let nth = index / corners;
    let k = index - nth * corners;
    let by = flowers[nth];
    let root = unpackPlace(by.root);
    let kind = kindAt(i32((by.own >> 18u) & 63u));
    let leaning = (f32(by.own >> 24u) + 0.5) / 256.0;
    let look = unpack4x8unorm(by.look);
    let seen = look.y;
    let more = unpack2x16unorm(by.more);
    let s = unpack2x16unorm(by.s);
    let xz = root.xz;
    let f = length(xz) * length(view[1].xyz);
    // it stands a little over the grass
    let H = by.high * mix(0.9, 1.22, more.x) * mix(0.7, 1.0, look.x) + 0.03;
    let a = 6.2831853 * more.y;
    let lenF = clamp(H / 0.45, 0.3, 1.7);
    let face = vec2f(cos(a), sin(a));
    let bend = bend_evaluate(vec3f(0.0), root).xz;
    var lean = bend * lenF + face * (0.10 + 0.12 * leaning) * lenF;
    lean += face.yx * 0.03 * sin(view[4].y * 2.3 + 40.0 * s.x) * (0.3 + smoothstep(0.0, 0.25, 30.0 * length(bend)));
    let base = root - vec3f(0.0, 0.05, 0.0);
    let top = base + vec3f(lean.x * H, H * (1.0 - 0.25 * dot(lean, lean)), lean.y * H);
    let vd = normalize(-xz + 1e-4);
    var p: vec3f;
    var n: vec3f;
    var col: vec3f;
    var t = 1.0;
    var through = MEADOW_THROUGH;
    let stem = select(3u, 12u, near);
    if k < stem {
        // the stem: up to the head, narrowing
        let c = k % 6u;
        let left = c == 0u || c == 2u || c == 3u;
        let upper = c == 2u || c == 3u || c == 5u;
        var up = 0.5 * f32(k / 6u) + select(0.0, 0.5, upper);
        var side = select(1.0, -1.0, left);
        if !near {
            up = select(0.0, 1.0, k == 2u);
            side = select(select(0.0, 1.0, k == 1u), -1.0, k == 0u);
        }
        let wide = max(0.0022 * (1.2 - 0.5 * up), 0.6 * f) * seen;
        let along = H * (0.45 * up + 0.55 * up * up);
        p = vec3f(base.x + lean.x * along - vd.y * side * wide, mix(base.y, top.y, up), base.z + lean.y * along + vd.x * side * wide);
        n = normalize(vec3f(vd.x, 0.3, vd.y));
        col = mix(MEADOW_ROOT, MEADOW_TIP, 0.75) * MEADOW_COLOUR;
        t = up;
    } else {
        // the head: it looks up, a little its own way, and toward the sun
        let sun = view[6].xyz;
        let axis = normalize(vec3f(lean.x, 1.0, lean.y) + 1.1 * vec3f(face.x, 0.0, face.y) * s.y
            + 0.5 * sun * smoothstep(0.0, 0.25, sun.y));
        let ax = normalize(cross(axis, vec3f(face.y, 0.0, -face.x)));
        let ay = cross(axis, ax);
        // (a blade of grass is never drawn under a pixel wide, and hides more of a small flower than it would)
        let R = 0.5 * FLOWER_SIZE * kind.across * mix(kind.scale.x, kind.scale.y, look.z) * seen * (1.0 + 0.3 * smoothstep(0.05, 0.3, f / FLOWER_SIZE));
        let many = kind.petals;
        let each = select(6u, 3u, level == 1u);
        let e = (k - stem) / each;
        let c = (k - stem) % each;
        let tone = 0.85 + 0.3 * look.w;
        // where it is between its kind's two colours
        let between = fract(61.0 * more.y);
        let petal = petalCol(kind, between);
        let middle = middleCol(kind, between);
        through = kind.through;
        if level == 2u {
            let q = vec2f(select(1.0, -1.0, c == 0u || c == 2u || c == 3u), select(-1.0, 1.0, c == 2u || c == 3u || c == 5u));
            p = top + 0.5 * sqrt(petalsArea(kind) + middleArea(kind)) * R * (ax * q.x + ay * q.y);
            n = axis;
            col = flowerCol(kind, tone, between);
            through = mix(through, kind.middleThrough, middleShare(kind));
        } else if near && k >= 72u {
            // the middle: four triangles, a little raised
            let v = k - 72u;
            let w = v % 3u;
            let q = 1.0471976 * f32(select(v / 3u + w, 0u, w == 0u));
            p = top + R * kind.inner * (ax * cos(q) + ay * sin(q) + axis * 0.5);
            n = axis;
            col = middle;
            through = kind.middleThrough;
        } else if f32(e) < many {
            // a petal: a kite from the middle; its corners the root, the two sides, the end
            let q = 6.2831853 * (f32(e) + 0.25 * (fract(more.y * f32(7u + 3u * e)) - 0.5)) / many;
            let rise = kind.cup;
            let out_ = ax * cos(q) + ay * sin(q);
            let lat = -ax * sin(q) + ay * cos(q);
            var at = vec2f(1.0, 0.0);
            if c == 0u { at = vec2f(0.1, 0.0); }
            else if c == 1u || c == 3u { at = vec2f(0.68, -0.5); }
            else if c == 2u || c == 4u { at = vec2f(0.68, 0.5); }
            if !near && c > 0u { at = vec2f(0.86, select(0.59, -0.59, c == 1u)); } // (as large as the kite)
            p = top + R * ((out_ * cos(rise) + axis * sin(rise)) * at.x + lat * at.y * kind.wide);
            n = normalize(axis * cos(rise) - out_ * sin(rise) + 0.35 * lat * at.y);
            col = petal * tone * mix(0.6, 1.05, at.x);
            // one triangle for the petal and its part of the middle: a corner is a third of its colour
            if !near { col = 0.9 * tone * petal; }
            if !near && c == 0u { col = mix(col, middle, min(1.0, 3.0 * middleShare(kind))); }
        } else { return out; }
    }
    if k >= stem { col *= 0.5; } // (a tip's is doubled by the light)
    let screen = project(p);
    if screen.z == 0.0 { return out; }
    if dot(n, p) > 0.0 { n = -n; }
    n = normalize(mix(vec3f(0.0, 1.0, 0.0), n, select(0.45, 0.4, k < stem)));
    let d = length(p);
    out.at = vec4f(screen.x / view[3].x - 1.0, 1.0 - screen.y / view[3].y, d / (d + 50.0), 1.0);
    out.colour = vec4f(col, 0.0);
    meadowLit(&out, k % 3u == 0u, t, n, root, p.y - root.y, unpackNormal(by.own), through);
    return out;
}
