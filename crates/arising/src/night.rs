// Galactic axes, profile, grain scales and dust model adapted from the c3f410f
// stars.glsl study. A periodic noise domain keeps the longitude join continuous.
use crate::{day, expr::*};
use std::f32::consts::{PI, TAU};

use crate::noise::{lerp, noise};
/// The first of the four input rows night.rs reads: the rows after the day's.
pub const BASE: usize = day::INPUTS;
/// The first input row after night's four: where the moons' records begin.
pub const END: usize = BASE + 4;
fn max(a: &Arena, x: F, y: F) -> F {
    a.select(a.less(x, y), y, x)
}
fn sq(a: &Arena, x: F) -> F {
    a.mul(x, x)
}
fn fade(a: &Arena, x: F, k: f32) -> F {
    a.exp(a.mul(a.f(-k), sq(a, x)))
}
// Red is the dusty band, green the smooth stellar density and blue the central glow.
fn distribution(a: &Arena, point: V) -> V {
    let c = |v| a.f(v);
    let lon = a.mul(a.sub(a.x(point), c(0.5)), c(TAU));
    let lat = a.mul(a.sub(a.y(point), c(0.5)), c(PI));
    let bulge = fade(a, a.sin(a.mul(lon, c(0.5))), 8.8);
    let q = a.mul(lat, a.sqrt(lerp(a, c(1.45), c(0.70), bulge)));
    let profile = a.mul(
        lerp(a, fade(a, q, 6.), fade(a, q, 30.), c(0.62)),
        lerp(a, c(0.4), c(1.45), bulge),
    );
    let x = a.add(a.mul(a.sin(lon), c(3.1)), a.z(point));
    let y = a.add(
        a.mul(a.sin(a.add(lon, c(PI * 0.5))), c(3.1)),
        a.mul(lat, c(7.)),
    );
    let layer = |scale, shift| noise(a, a.mul(x, c(scale)), a.add(a.mul(y, c(scale)), c(shift)));
    let coarse = lerp(a, layer(1., 1.), layer(2.2, 11.), c(0.38));
    let fine = lerp(a, layer(5., 5.), layer(12., 9.), c(0.35));
    let structure = lerp(a, coarse, fine, c(0.4));
    let wander = a.add(
        a.mul(a.sub(layer(0.55, 3.), c(0.5)), c(0.16)),
        a.mul(a.sub(layer(2., 6.), c(0.5)), c(0.055)),
    );
    let rift = a.mul(
        a.smooth(c(0.04), c(0.5), bulge),
        fade(a, a.sub(lat, wander), 270.),
    );
    let dust = a.mul(
        a.sub(c(1.), a.mul(rift, c(0.78))),
        lerp(a, c(0.52), c(1.), a.smooth(c(0.27), c(0.72), fine)),
    );
    let band = a.mul(a.mul(profile, dust), lerp(a, c(0.25), c(1.52), structure));
    let glow = a.mul(
        a.mul(sq(a, bulge), fade(a, lat, 7.)),
        a.sub(c(1.), a.mul(c(0.75), rift)),
    );
    let clamp = |n| a.clamp(n, c(0.), c(1.));
    a.vec(clamp(band), clamp(a.mul(profile, dust)), clamp(glow))
}
fn source() -> Plan {
    let a = Arena::default();
    a.compile(distribution(&a, a.point()))
}
pub fn kernel() -> String {
    source().field()
}
pub const SIZE: [usize; 2] = [1024, 512];
fn filtered([u, v, seed]: [f32; 3]) -> [f32; 3] {
    thread_local! {static FIELD:Plan=source();}
    FIELD.with(|p| {
        let [w, h] = SIZE.map(|v| v as f32);
        let (x, y) = (u * w - 0.5, v * h - 0.5);
        let fetch = |i: f32, j: f32| {
            glam::Vec3::from(p.texel([
                (i.rem_euclid(w) + 0.5) / w,
                (j.clamp(0., h - 1.) + 0.5) / h,
                seed,
            ]))
        };
        let row = |j| fetch(x.floor(), j).lerp(fetch(x.floor() + 1., j), x - x.floor());
        row(y.floor())
            .lerp(row(y.floor() + 1.), y - y.floor())
            .to_array()
    })
}

// Project to the dominant cube face. Distinct offsets keep opposite faces independent.
fn grid(a: &Arena, d: V) -> (F, F, F) {
    let [x, y, z] = [a.x(d), a.y(d), a.z(d)];
    let [ax, ay, az] = [x, y, z].map(|n| a.abs(n));
    let m = max(a, max(a, ax, ay), az);
    let pick = |u, v, w| a.select(a.less(ax, m), a.select(a.less(ay, m), w, v), u);
    let side = |s, l, r| a.select(a.less(s, a.f(0.)), a.f(l), a.f(r));
    let offset = pick(side(x, 23., 11.), side(y, 53., 37.), side(z, 97., 71.));
    (
        a.add(offset, a.div(pick(z, x, x), m)),
        a.div(pick(y, z, y), m),
        m,
    )
}
fn grain(a: &Arena, coords: (F, F, F), width: F, n: f32, density: F) -> V {
    let (x, y, m) = coords;
    let c = |f| a.f(f);
    let (u, v) = (a.mul(x, c(n)), a.mul(y, c(n)));
    let (i, j) = (a.floor(u), a.floor(v));
    let hash = |salt| a.hash(a.add(i, c(salt)), j);
    let delta = |s, cell, salt| a.sub(a.sub(s, cell), lerp(a, c(0.12), c(0.88), hash(salt)));
    let distance = a.sqrt(a.add(sq(a, delta(u, i, 5.)), sq(a, delta(v, j, 17.))));
    let mag = a.pow(hash(31.), c(6.));
    let radius = lerp(a, c(0.13), c(0.26), mag);
    let size = max(a, radius, a.div(a.mul(width, c(n)), sq(a, m)));
    let disc = a.mul(
        a.sub(c(1.), a.smooth(c(0.), size, distance)),
        sq(a, a.div(radius, size)),
    );
    let tint = a.mix(a.v([0.67, 0.78, 1.]), a.v([1., 0.85, 0.7]), hash(13.));
    a.scale(tint, a.mul(disc, a.mul(sq(a, mag), density)))
}
pub fn light(a: &Arena, ray: V, dx: V, dy: V) -> V {
    let footprint = a.sqrt(max(a, a.dot(dx, dx), a.dot(dy, dy)));
    sample(a, ray, footprint, false)
}
/// `direct` works the galaxy out at every pixel, for the scenes that hold no picture of it.
pub fn sample(a: &Arena, ray: V, footprint: F, direct: bool) -> V {
    let c = |n| a.f(n);
    let params = a.input3(BASE + 3, "night gate, seed, brightness");
    let gain = a.mul(a.x(params), a.z(params));
    let horizon = a.smooth(c(-0.02), c(0.114), a.y(ray));
    let visible = a.mul(gain, horizon);
    a.when(a.less(c(0.), visible), a.v([0.; 3]), || {
        let col = |i, s| a.scale(a.input3(i, "horizon to equatorial"), s);
        let eq = a.plus(
            a.plus(col(BASE, a.x(ray)), col(BASE + 1, a.y(ray))),
            col(BASE + 2, a.z(ray)),
        );
        let dot = |row| a.dot(eq, a.v(row));
        let lon = a.atan2(
            dot([0.494103, -0.444829, 0.746987]),
            dot([-0.054878, -0.873439, -0.483831]),
        );
        let lat = a.asin(dot([-0.867670, -0.198070, 0.455980]));
        let uv = a.vec(
            a.add(a.div(lon, c(TAU)), c(0.5)),
            a.add(a.div(lat, c(PI)), c(0.5)),
            a.y(params),
        );
        let field = if direct {
            distribution(a, uv)
        } else {
            a.lookup(uv, filtered)
        };
        let band = a.x(field);
        let density = a.y(field);
        let glow = a.z(field);
        let colour = a.mix(
            a.v([0.13, 0.23, 1.]),
            a.v([0.55, 0.28, 0.82]),
            a.smooth(c(0.03), c(0.4), band),
        );
        let diffuse = a.plus(
            a.scale(
                colour,
                a.mul(c(0.05), a.mul(band, lerp(a, c(0.3), c(1.), band))),
            ),
            a.scale(a.v([0.047, 0.016, 0.028]), glow),
        );

        let g = grid(a, eq);
        let crowd = a.smooth(c(0.02), c(0.25), density);
        let broad = grain(a, g, footprint, 158., a.mul(crowd, a.add(c(0.6), density)));
        let sand = grain(
            a,
            g,
            footprint,
            258.,
            a.mul(c(0.48), a.smooth(c(0.12), c(1.), density)),
        );
        a.scale(a.plus(diffuse, a.plus(broad, sand)), visible)
    })
}

pub fn inputs(sky: &crate::orbit::Orbit, seed: f32, brightness: f32) -> [[f32; 4]; 4] {
    let mut inputs = [[0.; 4]; 4];
    inputs[0..3].copy_from_slice(&sky.eq.map(|v| v.extend(0.).to_array()));
    let t = ((-sky.sun.y - 0.08) / 0.14).clamp(0., 1.);
    let gate = t * t * (3. - 2. * t) * (1. - 1.4 * day::COVER) * (1. - day::GLOOM);
    inputs[3] = [gate, seed, brightness, 0.];
    inputs
}
