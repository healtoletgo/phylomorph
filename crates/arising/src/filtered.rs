// What a footprint shows: the mean of a function over the footprint around a place, and the variance, the part of
// its detail the footprint cannot resolve (meta/design/arising-grass.md, "One filter"). It lives in Rust: the kernel's
// values stay F, V and B, and the pair is never packed into a V. Each form supplies its filter analytically, as a
// band (below); supersampling is a test control only.
use crate::{Arena, F, V};

pub(crate) struct Filtered<T> {
    pub mean: T,
    pub variance: F,
}

/// A value that can be averaged: a number or a vector.
pub(crate) trait Sample: Copy {
    fn plus(a: &Arena, x: Self, y: Self) -> Self;
    fn scale(a: &Arena, x: Self, k: F) -> Self;
    /// the squared size of the value (the variance's measure, and the supersampled control's)
    fn energy(a: &Arena, x: Self) -> F;
}
impl Sample for F {
    fn plus(a: &Arena, x: Self, y: Self) -> Self {
        a.add(x, y)
    }
    fn scale(a: &Arena, x: Self, k: F) -> Self {
        a.mul(x, k)
    }
    fn energy(a: &Arena, x: Self) -> F {
        a.mul(x, x)
    }
}
impl Sample for V {
    fn plus(a: &Arena, x: Self, y: Self) -> Self {
        a.plus(x, y)
    }
    fn scale(a: &Arena, x: Self, k: F) -> Self {
        a.scale(x, k)
    }
    fn energy(a: &Arena, x: Self) -> F {
        a.dot(x, x)
    }
}

impl<T: Sample> Filtered<T> {
    /// A band of detail seen through a footprint: it adds `swing` to its `centre` while the footprint resolves it
    /// (`share`, 1 resolved to 0 lost), and the amplitude it drops, `amplitude * (1 - share)`, adds to the variance
    /// as `spread` times its square (the mean square of the band's unit shape: 1/2 of a sine, 1/12 of a noise).
    pub fn band(a: &Arena, centre: T, swing: T, share: F, amplitude: F, spread: f32) -> Self {
        let lost = a.mul(amplitude, a.sub(a.f(1.), share));
        Filtered {
            mean: T::plus(a, centre, T::scale(a, swing, share)),
            variance: a.mul(a.f(spread), a.mul(lost, lost)),
        }
    }
    /// What a footprint holds of things drawn one by one, each seen as `taps` (a share `weight` of the footprint, and
    /// what it shows; the shares sum to 1): the mean of what they show, and how much they differ from it. This is the
    /// mean of the things' results, never one thing drawn with mean inputs (the grass's blades are such taps).
    pub fn over(a: &Arena, taps: &[(F, T)]) -> Self {
        let (first, rest) = taps.split_first().expect("a footprint holds something");
        let mut mean = T::scale(a, first.1, first.0);
        let mut spread = a.mul(first.0, T::energy(a, first.1));
        for &(weight, shown) in rest {
            mean = T::plus(a, mean, T::scale(a, shown, weight));
            spread = a.add(spread, a.mul(weight, T::energy(a, shown)));
        }
        Filtered {
            mean,
            variance: a.clamp(a.sub(spread, T::energy(a, mean)), a.f(0.), a.f(1e9)),
        }
    }
    /// Bands laid one on another: the means add, and so do the variances, as the bands are independent.
    pub fn plus(self, a: &Arena, other: Self) -> Self {
        Filtered {
            mean: T::plus(a, self.mean, other.mean),
            variance: a.add(self.variance, other.variance),
        }
    }
}

/// The test control: `f` seen through a box one footprint wide (in x and z) around `at`, by four taps. Not a way to
/// draw; the analytic bands are checked against it.
#[cfg(test)]
fn supersampled<T: Sample>(a: &Arena, f: impl Fn(V) -> T, at: V, footprint: F) -> Filtered<T> {
    let half = a.mul(footprint, a.f(0.5));
    let shift = |dx: f32, dz: f32| {
        a.plus(
            at,
            a.vec(a.mul(half, a.f(dx)), a.f(0.), a.mul(half, a.f(dz))),
        )
    };
    let taps = [
        f(shift(1., 0.)),
        f(shift(-1., 0.)),
        f(shift(0., 1.)),
        f(shift(0., -1.)),
    ];
    let quarter = a.f(0.25);
    let mut sum = taps[0];
    for &t in &taps[1..] {
        sum = T::plus(a, sum, t);
    }
    let mean = T::scale(a, sum, quarter);
    let mut spread = T::energy(a, taps[0]);
    for &t in &taps[1..] {
        spread = a.add(spread, T::energy(a, t));
    }
    let variance = a.clamp(
        a.sub(a.mul(spread, quarter), T::energy(a, mean)),
        a.f(0.),
        a.f(1e9),
    );
    Filtered { mean, variance }
}

#[cfg(test)]
mod tests {
    use super::*;

    // A sine of amplitude 1 and length `length`, as a band, against four taps of the same sine, over the phases.
    // Resolved, both give the sine and no variance; lost (a footprint of one length), both give no mean and the
    // sine's half-square as variance, averaged over the phase.
    fn both(length: f32, footprint: f32, phase: f32) -> ([f32; 2], [f32; 2]) {
        let a = Arena::default();
        let k = std::f32::consts::TAU / length;
        let at = a.point();
        let wave = |p: V| a.sin(a.add(a.mul(a.x(p), a.f(k)), a.f(phase)));
        let share = a.sub(
            a.f(1.),
            a.smooth(a.f(0.12 * length), a.f(0.45 * length), a.f(footprint)),
        );
        let sine = Filtered::band(&a, a.f(0.), wave(at), share, a.f(1.), 0.5);
        let taps = supersampled(&a, wave, at, a.f(footprint));
        let plan = a.compile(a.vec(sine.mean, sine.variance, a.f(0.)));
        let control = a.compile(a.vec(taps.mean, taps.variance, a.f(0.)));
        let place = [0., 0., 0.];
        let (x, y) = (plan.at(at, place), control.at(at, place));
        ([x[0], x[1]], [y[0], y[1]])
    }

    #[test]
    fn a_resolved_band_matches_four_taps() {
        let (band, taps) = both(10., 0.05, 0.7);
        assert!((band[0] - taps[0]).abs() < 1e-3, "{band:?} {taps:?}");
        assert!(band[1] < 1e-6 && taps[1] < 1e-3);
    }

    #[test]
    fn a_lost_band_matches_four_taps_over_the_phase() {
        let phases = 64;
        let mut variance = [0., 0.];
        for i in 0..phases {
            let (band, taps) = both(10., 10., i as f32 / phases as f32 * std::f32::consts::TAU);
            assert!(
                band[0].abs() < 1e-4 && taps[0].abs() < 1e-4,
                "{band:?} {taps:?}"
            );
            variance[0] += band[1] / phases as f32;
            variance[1] += taps[1] / phases as f32;
        }
        assert!((variance[0] - 0.5).abs() < 1e-4, "{variance:?}");
        assert!((variance[0] - variance[1]).abs() < 1e-3, "{variance:?}");
    }
}
