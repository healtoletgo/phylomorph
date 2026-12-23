// What a footprint shows: the mean of a function over the footprint around a place, and the variance, the part of
// its detail the footprint cannot resolve (meta/design/arising-grass.md, "One filter"). It lives in Rust: the kernel's
// values stay F, V and B, and the pair is never packed into a V.
use crate::{Arena, F, V};

pub(crate) struct Filtered<T> {
    pub mean: T,
    pub variance: F,
}

/// A value that can be averaged: a number or a vector.
pub(crate) trait Sample: Copy {
    fn plus(a: &Arena, x: Self, y: Self) -> Self;
    fn scale(a: &Arena, x: Self, k: F) -> Self;
    /// the squared size of the value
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

/// `f` seen through a box one footprint wide (in x and z) around `at`, by four taps. It is the general way, for a
/// function with no analytic filter of its own; a band of noise or a wave supplies its filter analytically and
/// returns the same pair. (Supersampling is a test control, not a way to draw.)
pub(crate) fn filtered<T: Sample>(
    a: &Arena,
    f: impl Fn(V) -> T,
    at: V,
    footprint: F,
) -> Filtered<T> {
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
