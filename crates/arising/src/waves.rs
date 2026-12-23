// The sea's waves, ported from Landfall (src/landfall/waves.ts, water.ts): a band at each of a few lengths, running
// with the wind, its slope from Terrain's spectrum and its speed from the water's own dispersion. A band is drawn
// while the footprint resolves it; one it cannot resolve adds its mean-square slope to the variance, which the
// water's roughness reads. The ripples rise and fall with the gusts, as in water.ts.
use crate::{
    filtered::Filtered,
    wind::{wind, Frame},
    Arena, F, V,
};

const GRAVITY: f32 = 9.81;
const TENSION: f32 = 7.4e-5; // surface tension over density, m3/s2
                             // (length m, angle off the wind, rad): the swell and chop of waves.ts's open tile, then its ripples
const BANDS: [(f32, f32); 8] = [
    (16., 0.32),
    (8., -0.49),
    (4., 0.15),
    (2., -0.3),
    (1., 0.5),
    (0.5, -0.7),
    (0.25, 0.9),
    (0.12, -1.0),
];

/// The surface's slope (east in x, north in z) at `at`, and the variance of what the footprint cannot see.
pub(crate) fn slope(a: &Arena, w: &Frame, at: V, footprint: F) -> Filtered<V> {
    let c = |x| a.f(x);
    let u = a.clamp(w.speed, c(0.), c(40.));
    // as Terrain's spectrum: a wave carries a slope up to the longest the wind has had room to raise
    let steep = a.mul(
        a.mul(
            a.add(c(0.035), a.mul(c(0.0045), u)),
            a.add(c(1.), a.mul(c(0.025), u)),
        ),
        a.clamp(a.div(u, c(1.5)), c(0.), c(1.)),
    );
    let peak = a.mul(c(1.6), a.add(a.mul(c(0.09), a.mul(u, u)), c(0.4)));
    // the cat's paws: the short waves rise and fall with the gusts
    let local = wind(a, w, at, footprint);
    let gust = a.clamp(
        a.add(
            c(0.25),
            a.mul(c(0.75), a.div(local.speed, a.add(w.speed, c(1e-3)))),
        ),
        c(0.3),
        c(1.8),
    );
    let mut total = a.v([0., 0., 0.]);
    let mut variance = c(0.);
    for (i, &(length, angle)) in BANDS.iter().enumerate() {
        let k = std::f32::consts::TAU / length;
        let omega = (GRAVITY * k + TENSION * k * k * k).sqrt();
        let (s, co) = angle.sin_cos();
        let (dx, dz) = (
            a.sub(a.mul(w.toward_x, c(co)), a.mul(w.toward_z, c(s))),
            a.add(a.mul(w.toward_x, c(s)), a.mul(w.toward_z, c(co))),
        );
        let mut amp = a.div(
            a.mul(c(0.34), steep),
            a.add(c(1.), a.pow(a.div(c(length), peak), c(3.))),
        );
        if length < 3. {
            amp = a.mul(amp, gust);
        }
        let along = a.add(a.mul(a.x(at), dx), a.mul(a.z(at), dz));
        let phase = a.sub(
            a.add(a.mul(along, c(k)), c(2.399 * (i as f32 + 1.))),
            a.mul(w.time, c(omega)),
        );
        // the crests sharper than the troughs
        let shape = a.mul(
            a.mul(
                c(2.155),
                a.sin(a.add(phase, c(std::f32::consts::FRAC_PI_2))),
            ),
            a.exp(a.sub(a.sin(phase), c(1.))),
        );
        let share = a.sub(
            c(1.),
            a.smooth(c(0.12 * length), c(0.45 * length), footprint),
        );
        total = a.plus(
            total,
            a.scale(a.vec(dx, c(0.), dz), a.mul(a.mul(amp, share), shape)),
        );
        // the mean square of the slope it drops
        let lost = a.mul(amp, a.sub(c(1.), share));
        variance = a.add(variance, a.mul(c(0.5), a.mul(lost, lost)));
    }
    Filtered {
        mean: total,
        variance,
    }
}

/// The direction the sea turns a look back, from the calm direction `r` (up, already perturbed) through the waves'
/// slope `s`; `sd` is the width of what the footprint cannot see, which lifts it as a rough sea does.
pub(crate) fn turned(a: &Arena, r: V, s: &Filtered<V>) -> V {
    let c = |x| a.f(x);
    let incoming = a.vec(a.x(r), a.sub(c(0.), a.y(r)), a.z(r));
    let n = a.norm(a.vec(a.sub(c(0.), a.x(s.mean)), c(1.), a.sub(c(0.), a.z(s.mean))));
    let out = a.minus(incoming, a.scale(n, a.mul(c(2.), a.dot(incoming, n))));
    let sd = a.sqrt(s.variance);
    let lift = a.mul(sd, a.exp(a.div(a.sub(c(0.), a.y(r)), a.add(sd, c(0.02)))));
    a.norm(a.vec(a.x(out), a.add(a.abs(a.y(out)), lift), a.z(out)))
}
