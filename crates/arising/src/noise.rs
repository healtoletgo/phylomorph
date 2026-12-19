use crate::{Arena, F};
pub fn lerp(a: &Arena, x: F, y: F, t: F) -> F {
    a.add(x, a.mul(a.sub(y, x), t))
}
pub fn noise(a: &Arena, x: F, y: F) -> F {
    let (i, j) = (a.floor(x), a.floor(y));
    let blend = |v| a.smooth(a.f(0.), a.f(1.), v);
    let dx = blend(a.sub(x, i));
    let row = |iy| lerp(a, a.hash(i, iy), a.hash(a.add(i, a.f(1.)), iy), dx);
    lerp(a, row(j), row(a.add(j, a.f(1.))), blend(a.sub(y, j)))
}
