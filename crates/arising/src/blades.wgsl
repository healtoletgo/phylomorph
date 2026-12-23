// The Eye's near grass, drawn as shapes: Landfall's blades (src/landfall/populations.ts, GRASS_VS) in WGSL. Each blade is
// a strip of triangles, placed by the world cell it stands in: its rank is its index and its own number over a cell's most
// blades, never the zoom; it is seen by its length on screen (`drawn_`: whole at 6 pixels, gone at 3) and comes and goes
// by narrowing to nothing. Its lean is the one wind (`bend_`) and its colour the lit blade the stand's mean shows
// (`shade_`), both written by the kernel from the picture's Arena. This stage holds only the blade's shape and place.
// Bindings: 0 the view, 1 the terrain's grid, 2 to 4 the kernel functions' values, 5 the rings.
@group(0) @binding(0) var<uniform> view: array<vec4f, 6>;
@group(0) @binding(5) var<uniform> rings: array<vec4f, 42>;

const TUFT = 3u;
const FAR_PX_M = 0.02;
const PIXEL_BLADES = 0.5;
const FACING_REF = 0.25;
const DENSITY = 624.0; // blades a square metre: 195 * GRASS_DENSITY (3.2)
const THIN_BAND = 0.25;
const DEAD = vec4f(2.0, 2.0, 2.0, 1.0);

fn pcg(v: u32) -> u32 {
    let s = v * 747796405u + 2891336453u;
    let w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u;
    return (w >> 22u) ^ w;
}
// four numbers in [0, 1) of a cell (i, j), a blade or tuft and a stream
fn rand4(i: i32, j: i32, n: u32, stream: u32) -> vec4f {
    var h = pcg(bitcast<u32>(i) + pcg(bitcast<u32>(j) + pcg(n + pcg(stream))));
    var r = vec4f(0.0);
    for (var k = 0u; k < 4u; k++) {
        h = pcg(h + k);
        r[k] = f32(h >> 8u) / 16777216.0;
    }
    return r;
}

fn meadowThin(facing: f32, f: f32, n: f32) -> f32 {
    let by = mix(1.0, clamp(facing / FACING_REF, 0.1, 1.0), smoothstep(FAR_PX_M, 2.0 * FAR_PX_M, f));
    return min(by, PIXEL_BLADES * max(facing, 0.02) / max(n * f * f, 1e-9));
}

// where a point (metres from the Eye) is on the canvas, in pixels, and 0 for a point the lens cannot show
fn project(p: vec3f) -> vec3f {
    let focal = 1.0 / length(view[1].xyz);
    let right = view[1].xyz * focal;
    let up = view[2].xyz * focal;
    let mode = view[3].z;
    let centre = view[3].xy;
    let x = dot(right, p);
    let y = dot(up, p);
    let z = dot(view[0].xyz, p);
    if mode > 2.5 {
        let az = atan2(p.x, p.z) - atan2(view[0].x, view[0].z);
        let alt = atan2(p.y, length(p.xz));
        let drop = asin(clamp(view[0].y, -1.0, 1.0)) - alt;
        return vec3f(centre.x + focal * atan2(sin(az), cos(az)), centre.y + focal * drop, 1.0);
    }
    if mode < 0.5 {
        if z < 0.05 { return vec3f(0.0); }
        let s = focal / z;
        return vec3f(centre.x + x * s, centre.y - y * s, 1.0);
    }
    let radial = length(vec2f(x, y));
    let angle = atan2(radial, z);
    let radius = select(angle, 2.0 * tan(0.5 * angle), mode < 1.5);
    let s = select(0.0, focal * radius / radial, radial > 0.0);
    return vec3f(centre.x + x * s, centre.y - y * s, 1.0);
}

struct Shown {
    @builtin(position) at: vec4f,
    @location(0) colour: vec3f,
}

@vertex fn blade_vs(@builtin(vertex_index) vertex: u32, @location(0) cell: vec4f) -> Shown {
    var out: Shown;
    out.at = DEAD;
    out.colour = vec3f(0.0);
    // a block of w x w sub-cells of a cell (blades.js): its ring and size in z, its corner in w
    let packed = u32(cell.z);
    let ring = packed % 16u;
    let across_ = 1u << (packed / 16u);
    let corner_ = u32(cell.w);
    let r0 = rings[3u * ring];
    let r1 = rings[3u * ring + 1u];
    let band = rings[3u * ring + 2u];
    let size = r0.x;
    let segs = u32(r1.x);
    let corners = (2u * segs - 1u) * 3u;
    let blade = vertex / corners;
    let k = vertex - blade * corners;
    let ci = i32(cell.x);
    let cj = i32(cell.y);
    // the blade is the nth of a block: sub-cell n mod w^2 of it, that sub-cell's (n / w^2)th, whatever the block
    let subs = u32(r1.z);
    let least = across_ * across_;
    let local = blade % least;
    let sx = corner_ / 256u + local % across_;
    let sy = corner_ % 256u + local / across_;
    let nth = blade / least;
    let key = (sy * subs + sx) * u32(r1.y) + nth;
    // the blade's own numbers: r (jitter, cover, rank), s (facing, height, lean, width), and its root in its tuft
    let r = rand4(ci, cj, key, 1u);
    let s = rand4(ci, cj, key, 2u);
    let tu = rand4(ci, cj, key / TUFT, 3u);
    let xz = (vec2f(f32(ci), f32(cj)) + (vec2f(f32(sx), f32(sy)) + tu.xy) / f32(subs)) * size + (r.xy - 0.5) * 0.012;
    let dist = length(xz);
    let px = length(view[1].xyz);
    let ringBand = select(1.0, smoothstep(band.x, band.y, dist), band.y > 0.0)
        * select(1.0, 1.0 - smoothstep(band.z, band.w, dist), band.w > 0.0);
    let rank = (f32(nth) + r.w) / r1.y;
    // how many are listed and how much is seen of each, at this footprint: the kernel's, the mean's own
    let footprint = dist * px;
    let nearby = drawn_evaluate(vec3f(0.0), vec3f(footprint, 0.0, 0.0));
    let listed = nearby.p2;
    let seen = nearby.p0;
    if rank >= listed * ringBand || seen <= 0.0 { return out; }
    let H = mix(view[4].z, view[4].w, s.y);
    // the ground under the root
    let logarithmic = view[4].x > 0.5;
    let radius = max(length(xz), 1e-3);
    let surface = terrainSurface(radius, xz / radius, terrainAzimuth(xz), logarithmic);
    if surface.x <= terrainSea { return out; }
    let eye = grid[0] + terrainClearance;
    let hg = surface.x - eye;
    let root = vec3f(xz.x, hg, xz.y);
    let kept = drawn_evaluate(vec3f(0.0), vec3f(footprint, surface.x - terrainSea, length(surface.yz)));
    if r.z >= kept.p1 { return out; }
    // how much the ground faces the eye: its normal against the way to the eye (the listing reads the same, blades.js)
    let toEye = vec3f(-xz.x, -hg, -xz.y);
    let facing = clamp(dot(vec3f(-surface.y, 1.0, -surface.z), toEye) / (length(vec3f(-surface.y, 1.0, -surface.z)) * max(length(toEye), 0.1)), 0.0, 1.0);
    let share = listed * meadowThin(facing, footprint, DENSITY * listed);
    let keep = share * ringBand;
    if rank >= keep { return out; }
    // the strip's corner: row up the blade and side
    let tri = k / 3u;
    let corner = k - tri * 3u;
    let v = tri + select(select(3u - corner, 0u, corner == 0u), corner, (tri & 1u) == 0u);
    let side = f32(v & 1u);
    let t = f32(v / 2u) / f32(segs);
    let foot = select(select(1.0, 0.6, segs > 1u), 0.3, segs > 2u);
    let taperW = select(select(1.0 - 0.92 * (t - 0.1) / 0.9, mix(foot, 1.0, t / 0.1), t < 0.1), 0.0, v == 2u * segs);
    let pxm = px * dist;
    var W = 0.011 * (0.7 + 0.6 * s.w) / max(share, 1e-3);
    W = min(max(W, pxm), H / mix(15.0, 6.0, smoothstep(3.0, 12.0, dist))) * taperW;
    W *= seen * clamp((keep - rank) / (THIN_BAND * keep), 0.0, 1.0) / (1.0 - 0.5 * THIN_BAND);
    let a = 6.2831853 * s.x;
    let face = vec2f(cos(a), sin(a));
    let across = vec2f(-face.y, face.x);
    let bend = bend_evaluate(vec3f(0.0), root).xz;
    let lenF = clamp(H / 0.45, 0.6, 1.7);
    let own = lenF * (0.12 + 0.5 * s.z) * 0.8;
    let windy = smoothstep(0.0, 0.25, 30.0 * length(bend));
    let Lv = mix(face * own, bend * lenF + face * (0.25 * own), 0.8 * windy);
    let flutter = 0.04 * sin(view[4].y * 3.1 + 40.0 * s.x) * (0.3 + windy);
    let lean = length(Lv) + flutter;
    let ldir = normalize(Lv + 1e-4);
    let vd = normalize(-xz + 1e-4);
    let vdn = abs(dot(face, vd));
    let thick = pow(1.0 - vdn, 4.0) * smoothstep(0.0, 0.2, vdn);
    let tt = t * t;
    var p = vec3f(xz.x, hg - 0.05, xz.y);
    p.x += across.x * (side - 0.5) * W * (1.0 + 1.5 * thick) + ldir.x * (H * lean * (0.45 * t + 0.55 * tt));
    p.z += across.y * (side - 0.5) * W * (1.0 + 1.5 * thick) + ldir.y * (H * lean * (0.45 * t + 0.55 * tt));
    p.y += H * t * (1.0 - 0.25 * lean * lean * tt);
    let screen = project(p);
    if screen.z == 0.0 { return out; }
    let d = length(p);
    out.at = vec4f(screen.x / view[3].x - 1.0, 1.0 - screen.y / view[3].y, d / (d + 50.0), 1.0);
    out.colour = shade_evaluate(vec3f(t, surface.y, surface.z), root) * (0.8 + 0.4 * fract(r.w * 61.7));
    return out;
}

@fragment fn blade_fs(@location(0) colour: vec3f) -> @location(0) vec4f {
    return vec4f(display(colour), 1.0);
}
