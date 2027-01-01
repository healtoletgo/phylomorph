use crate::{Arena, F};
pub fn lerp(a: &Arena, x: F, y: F, t: F) -> F {
    a.add(x, a.mul(a.sub(y, x), t))
}
/// Smooth noise on a lattice, 0 to 1: one step of a plan, as its WGSL hashes the four corners of a cell together (lower.rs).
pub fn noise(a: &Arena, x: F, y: F) -> F {
    a.noise(x, y)
}
/// A corner's own share of chance, 0 to 1 (`lattice_hash` in lower.rs, bit for bit).
pub(crate) fn hash(x: f32, y: f32) -> f32 {
    let mut n =
        (x as i32 as u32).wrapping_mul(0x9e3779b1) ^ (y as i32 as u32).wrapping_mul(0x85ebca77);
    n = (n ^ (n >> 16)).wrapping_mul(0x7feb352d);
    n = (n ^ (n >> 15)).wrapping_mul(0x846ca68b);
    ((n ^ (n >> 16)) >> 8) as f32 / 16777216.
}
/// `noise` on the CPU.
pub(crate) fn lattice(x: f32, y: f32) -> f32 {
    let (i, j) = (x.floor(), y.floor());
    let blend = |t: f32| {
        let t = t.clamp(0., 1.);
        t * t * (3. - 2. * t)
    };
    let between = |a: f32, b: f32, t: f32| a + (b - a) * t;
    let dx = blend(x - i);
    let row = |j| between(hash(i, j), hash(i + 1., j), dx);
    between(row(j), row(j + 1.), blend(y - j))
}
