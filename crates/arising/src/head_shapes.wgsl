// The seed heads (src/landfall/populations.ts, GRASS_VS with uHeads): each sits on the tip of its blade, where the grass
// has gone to seed (blades.wgsl, seeding). Which stand is worked out once a view (head_cs), and only those are drawn.
const HEAD_CORNERS = 12u;
const HEAD_LONG = 0.055; // metres
// a spindle over the blade's tip: up it and across, six corners in a strip of four triangles
const HEAD_AT = array<vec2f, 6>(vec2f(0.0, 0.0), vec2f(0.28, -1.0), vec2f(0.34, 1.0), vec2f(0.66, -0.8), vec2f(0.7, 0.8), vec2f(1.0, 0.0));

struct Head {
    root: vec2u,    // packPlace, metres from the Eye
    own: u32,       // the ground's normal, the bearing and the lean, as a Blade's
    size: u32,      // its stalk's height and its own length, two halves
    wide: u32,      // half its width, a half
    look: u32,      // four unorms: the height the stalk is seen from; how purple its straw is; rush
}
@group(1) @binding(7) var<storage, read_write> headsPicked: array<Head>;
@group(1) @binding(8) var<storage, read> heads: array<Head>;

@compute @workgroup_size(64) fn head_cs(@builtin(workgroup_id) group: vec3u, @builtin(local_invocation_index) local: u32) {
    let thing = thingOf(group, local);
    if thing >= job.blocks * job.many { return; }
    let cell = listed[job.first + thing / job.many];
    let nth = thing % job.many;
    // the nth that may bear seed in a block, round its sub-cells
    let across_ = 1u << (u32(cell.z) / 16u);
    let least = across_ * across_;
    let blade = SEED_EVERY * (nth / least);
    let it = standingAt(blade * least + nth % least, cell);
    if !it.alive { return; }
    let head = seeding(it, blade);
    if head <= 0.0 { return; }
    let long = HEAD_LONG * (0.75 + 0.5 * it.s.w) * head;
    // round, so as wide from every side; one under a pixel is drawn a pixel wide while it can be seen at all
    let wide = max(0.0036 * (0.8 + 0.4 * it.r.x) * head, 0.5 * it.footprint) * resolved(long / 3.0, it.footprint)
        * clamp((it.keep - it.rank) / (THIN_BAND * it.keep), 0.0, 1.0);
    if wide <= 0.0 { return; }
    let H = stalk(it, head);
    if !mayShow(it.root, it.footprint, H) { return; }
    let at = roomFor(HEAD_CORNERS);
    if at == NO_ROOM { return; }
    headsPicked[at] = Head(packPlace(it.root), packOwn(it), pack2x16float(vec2f(H, long)), pack2x16float(vec2f(wide, 0.0)),
        pack4x8unorm(vec4f(seenFrom(it, neighbours(it, H)), fract(it.r.w * 31.1), it.cover.z, 0.0)));
}

@vertex fn head_vs(@builtin(vertex_index) vertex: u32) -> Shown {
    var out: Shown;
    let k = vertex % HEAD_CORNERS;
    let it = heads[vertex / HEAD_CORNERS];
    let corner = HEAD_AT[k / 3u + k % 3u];
    let root = unpackPlace(it.root);
    let size = unpack2x16float(it.size);
    let wide = unpack2x16float(it.wide).x;
    let look = unpack4x8unorm(it.look);
    let t = 1.0 - (1.0 - corner.x) * min(size.y / size.x, 0.5);
    let curve = curveOf(root, size.x, unpackOwn(it.own), look.z);
    let vd = normalize(-root.xz + 1e-4);
    let aside = vec3f(-vd.y, 0.0, vd.x) * corner.y;
    let p = alongCurve(root, curve, t) + aside * wide;
    let screen = project(p);
    if screen.z == 0.0 { out.at = DEAD; return out; }
    let d = length(p);
    out.at = vec4f(screen.x / view[3].x - 1.0, 1.0 - screen.y / view[3].y, d / (d + 50.0), 1.0);
    var n = normalize(vec3f(vd.x, 0.5, vd.y) + 0.5 * aside);
    if dot(n, p) > 0.0 { n = -n; }
    n = normalize(mix(vec3f(0.0, 1.0, 0.0), n, 0.4));
    // straw, some of them purple (half, as the light doubles a tip's)
    out.colour = vec4f(mix(vec3f(0.17, 0.125, 0.052), vec3f(0.125, 0.085, 0.062), look.y) * (0.75 + 0.5 * corner.x), 0.0);
    out.light.w = 0u;
    meadowLit(&out, k % 3u == 0u, look.x + (1.0 - look.x) * t, n, root, p.y - root.y, unpackNormal(it.own), MEADOW_THROUGH);
    return out;
}
