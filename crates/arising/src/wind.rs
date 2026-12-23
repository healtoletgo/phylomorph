// The one wind, written once: a velocity (m/s) at a place and time, read by the sea now and by the grass later.
// Ported from Landfall's `wind()` (src/landfall/wind.ts): the mean wind, and gusts, three octaves of frozen turbulence
// the wind carries along at its own speed, each octave as far as the footprint resolves it. What it drops goes to the
// variance. Position is metres east and north of the Eye; the wind blows toward -(sin from, cos from).
// Differences from the GLSL: the noise is Arising's own lattice noise (no per-stream salts: each octave has its own
// lattice offset), and time is an f32 input, so the carry keeps its bits for minutes, not days.
use crate::{filtered::Filtered, noise::noise, Arena, B, F, V};

/// The input rows the wind reads: [time (s), mean speed (m/s), bearing it comes from (rad)] [gust amount, grass damping], and [1 as normal, 0 for a bench's calm].
pub(crate) const ROWS: usize = 3;

pub(crate) struct Frame {
    pub time: F,
    pub speed: F,
    pub toward_x: F,
    pub toward_z: F,
    pub amount: F,
    /// a bench switch: false leaves the air still, and the wind is not evaluated
    pub moving: B,
}

/// What the page tells the kernel once a picture, and everything below that reads nothing else.
pub(crate) fn frame(a: &Arena, first: usize) -> Frame {
    let own = a.input3(first, "wind: time, mean speed, bearing it comes from");
    let amount = a.input(first + 1, "wind: gust amount");
    let from = a.z(own);
    let quarter_turn = a.f(std::f32::consts::FRAC_PI_2);
    Frame {
        time: a.x(own),
        speed: a.y(own),
        toward_x: a.sub(a.f(0.), a.sin(from)),
        toward_z: a.sub(a.f(0.), a.sin(a.add(from, quarter_turn))),
        amount,
        moving: a.less(a.f(0.5), a.x(a.input3(first + 2, "wind: on"))),
    }
}

// the velocity and the variance are read by the grass (step 2 of meta/design/arising-grass.md)
#[allow(dead_code)]
pub(crate) struct Wind {
    /// the velocity, east in x and north in z (y is 0)
    pub velocity: V,
    /// the speed in m/s
    pub speed: F,
    /// the share of the gusts' swing the footprint dropped, as a variance of the unit gust
    pub variance: F,
}

// (size along the wind, size across it, lattice offset, weight) as GUSTS in wind.ts
const GUSTS: [(f32, f32, f32, f32); 3] = [
    (21., 44., 0., 0.48),
    (6., 12., 3., 0.34),
    (2.2, 4.4, 5., 0.18),
];

pub(crate) fn wind(a: &Arena, w: &Frame, at: V, footprint: F) -> Wind {
    // the still air (a bench switch) is no velocity at the mean speed, and the real wind is evaluated only where it moves
    let (velocity, speed, variance) = a.when(w.moving, (a.v([0., 0., 0.]), w.speed, a.f(0.)), || {
        let wind = gusty(a, w, at, footprint);
        (wind.velocity, wind.speed, wind.variance)
    });
    Wind {
        velocity,
        speed,
        variance,
    }
}

fn gusty(a: &Arena, w: &Frame, at: V, footprint: F) -> Wind {
    let c = |x| a.f(x);
    let (x, z) = (a.x(at), a.z(at));
    // the veer: a slow turn of the direction, 125 m cells drifting 0.01 cell a second
    let veer_at = |p: V| {
        let u = a.add(a.mul(a.x(p), c(0.008)), a.mul(w.time, c(0.01)));
        let v = a.add(a.mul(a.z(p), c(0.008)), c(41.));
        a.mul(c(0.8), a.sub(noise(a, u, v), c(0.5)))
    };
    // the veer's cells are 125 m: a footprint under a few tens of metres sees all of it
    let veer_share = a.sub(c(1.), a.smooth(c(30.), c(125.), footprint));
    let veer = Filtered::band(a, c(0.), veer_at(at), veer_share, c(0.8), 1. / 12.).mean;
    let (cv, sv) = (
        a.sin(a.add(veer, c(std::f32::consts::FRAC_PI_2))),
        a.sin(veer),
    );
    let (dx, dz) = (w.toward_x, w.toward_z);
    let dir = a.vec(
        a.sub(a.mul(dx, cv), a.mul(dz, sv)),
        c(0.),
        a.add(a.mul(dx, sv), a.mul(dz, cv)),
    );
    // along the wind and across it
    let along = a.add(a.mul(x, dx), a.mul(z, dz));
    let across = a.sub(a.mul(x, a.sub(c(0.), dz)), a.mul(z, a.sub(c(0.), dx)));
    let mut gusts = c(0.);
    let mut variance = c(0.);
    for (i, &(size, wide, k, weight)) in GUSTS.iter().enumerate() {
        let carried = a.div(a.mul(w.speed, w.time), c(size));
        let u = a.sub(a.add(a.div(along, c(size)), c(k)), carried);
        let v = a.add(a.div(across, c(wide)), c(k + 17. * (i as f32 + 1.)));
        let n = noise(a, u, v);
        let fade = |len: f32| a.sub(c(1.), a.smooth(c(0.5), c(1.), a.div(footprint, c(len))));
        let share = a.mul(fade(size), fade(wide));
        let octave = Filtered::band(
            a,
            c(0.5 * weight),
            a.mul(c(weight), a.sub(n, c(0.5))),
            share,
            c(weight),
            1. / 12.,
        );
        gusts = a.add(gusts, octave.mean);
        variance = a.add(variance, octave.variance);
    }
    let g = a.clamp(
        a.add(c(0.5), a.mul(c(1.35), a.sub(gusts, c(0.5)))),
        c(0.),
        c(1.),
    );
    let speed = a.mul(
        w.speed,
        a.add(a.sub(c(1.), w.amount), a.mul(a.mul(c(2.), w.amount), g)),
    );
    Wind {
        velocity: a.scale(dir, speed),
        speed,
        variance,
    }
}
