// What moves at a place because someone painted it there (stirs.js): swirls, waves, calm. Worked out here once for all that
// lies there; the grass, the plants and the water each answer in their own way, and nothing here knows of them.
// Places are metres from the Eye: east, up, north.
struct Stir {
    place: vec4f,   // its middle, east and north; its radius; the share of what moves there already that it takes away
    flow: vec4f,    // round its middle, clockwise from above, and out from it, m/s; how far it has turned, radians; how far out its waves have run
    wave: vec4f,    // the way its crests face, east and north (0, 0: rings round its middle); radians a metre; how steep
    beat: vec4f,    // the waves' phase; how broken they are, 0 to 1; a slow clock for that, radians;
                    // how wide the band of waves is that runs out, 0 where they fill the place
}
// (a picture of numbers, and not a uniform block: a stage may have twelve of those, and the plants' has all twelve). Its first
// row holds how many there are; then a row each.
@group(0) @binding(23) var stirs: texture_2d<f32>;
fn stirOf(row: i32) -> Stir {
    return Stir(textureLoad(stirs, vec2i(0, row), 0), textureLoad(stirs, vec2i(1, row), 0),
        textureLoad(stirs, vec2i(2, row), 0), textureLoad(stirs, vec2i(3, row), 0));
}
/** the flow it adds, east and north (m/s); the share left of what moved there; the slope of the waves, up east and north, and
 * the variance of the slopes that a footprint is too wide to see */
struct Stirred { flow: vec2f, left: f32, slope: vec2f, unseen: f32 }
/** the slope of a train of waves along its way, its crests sharper than its troughs */
fn stirTrain(a: f32) -> f32 { return 1.5 * cos(a) * exp(sin(a) - 1.0); }
fn stirredAt(at: vec2f, footprint: f32) -> Stirred {
    var all_ = Stirred(vec2f(0.0), 1.0, vec2f(0.0), 0.0);
    let many = i32(textureLoad(stirs, vec2i(0, 0), 0).x);
    for (var i = 1; i <= many; i++) {
        let one = stirOf(i);
        let d = at - one.place.xy;
        let s2 = dot(d, d) / (one.place.z * one.place.z);
        if s2 >= 1.0 { continue; }
        let s = sqrt(s2);
        let r = max(s * one.place.z, 1e-3);
        let out_ = d / r;
        let round_ = vec2f(out_.y, -out_.x);
        let seen = 1.0 - smoothstep(0.5, 1.0, footprint / one.place.z);
        let edge = 1.0 - smoothstep(0.55, 1.0, s);
        all_.left *= 1.0 - one.place.w * edge * seen;
        if any(one.flow.xy != vec2f(0.0)) {
            // nothing in the middle and at the edge, and fastest between them (at 0.45 of the way out)
            let fast = 3.494 * s * (1.0 - s2) * (1.0 - s2) * seen;
            // arms, carried round: a flow that never changed would hold the grass still
            let turned = atan2(d.x, d.y) - one.flow.z;
            let arms = 0.75 + 0.35 * sin(3.0 * turned + 5.0 * s) + 0.2 * sin(2.0 * turned + 0.8 * one.flow.z - 3.0 * s);
            all_.flow += (round_ * one.flow.x + out_ * one.flow.y) * fast * arms;
            // the hollow in the middle of what turns
            all_.slope += out_ * min(pow(one.flow.x * fast, 2.0) / (9.81 * r), 0.5);
        }
        if one.wave.w > 0.0 {
            let rings = all(one.wave.xy == vec2f(0.0));
            // a touch's few rings run out as one band, clean and round (stirs.js, createTouches)
            let band = one.beat.w > 0.0;
            let off = select(0.0, (r - one.flow.w) / max(one.beat.w, 1e-3), band);
            if abs(off) > 3.0 { continue; }
            let uneven = select(1.0, 0.0, band);
            let way = select(one.wave.xy, out_, rings);
            let across = dot(d, vec2f(one.wave.y, -one.wave.x));
            // no crest is straight or as high all along; broken, they bend and part more, and two shorter trains cross them
            let broken = one.beat.y;
            let k = one.wave.z;
            let along = dot(d, way);
            let sway = one.beat.z;
            let bent = (0.9 + 0.5 * broken) * sin(0.17 * k * across + 0.11 * k * along + sway)
                + (0.5 + 0.5 * broken) * sin(0.43 * k * across - 0.07 * k * along - 2.0 * sway + 1.7);
            let phase = k * along - one.beat.x + uneven * bent;
            let steep = one.wave.w * edge * exp(-off * off);
            let shows = 1.0 - smoothstep(0.5, 1.0, footprint * k / 6.2831853);
            let high = sin(0.31 * k * across + 0.19 * k * along - sway) + sin(0.23 * k * across - 0.37 * k * along + sway + 2.4);
            let whole = mix(1.0, 0.65 + (0.25 + 0.1 * broken) * high, uneven);
            all_.slope += way * steep * shows * whole * stirTrain(phase);
            if broken > 0.0 {
                let a = vec2f(0.8 * way.x - 0.6 * way.y, 0.6 * way.x + 0.8 * way.y);
                let b = vec2f(0.75 * way.x + 0.66 * way.y, -0.66 * way.x + 0.75 * way.y);
                let small = 0.45 * broken * steep * (1.0 - smoothstep(0.5, 1.0, footprint * 1.9 * k / 6.2831853));
                all_.slope += small * (a * stirTrain(1.6 * k * dot(d, a) - 3.0 * one.beat.z) + b * stirTrain(1.9 * k * dot(d, b) + 2.0 * one.beat.z));
            }
            all_.unseen += 0.4 * steep * steep * (1.0 - shows * shows);
        }
    }
    return all_;
}
/** the last place and footprint the kernel asked of, and what moves there: it asks for the parts one by one */
var<private> stir_asked: vec3f = vec3f(1e30);
var<private> stir_there: Stirred;
fn stirredOnce(at: vec2f, footprint: f32) -> Stirred {
    let asked = vec3f(at, footprint);
    if any(asked != stir_asked) {
        stir_asked = asked;
        stir_there = stirredAt(at, footprint);
    }
    return stir_there;
}
/** for the kernel, which takes three numbers at a time: the flow, the share left between its two */
fn stir_flow(place: vec3f, footprint: vec3f) -> vec3f {
    let s = stirredOnce(place.xz, footprint.x);
    return vec3f(s.flow.x, s.left, s.flow.y);
}
/** and the slope, the unseen variance between its two */
fn stir_slope(place: vec3f, footprint: vec3f) -> vec3f {
    let s = stirredOnce(place.xz, footprint.x);
    return vec3f(s.slope.x, s.unseen, s.slope.y);
}
