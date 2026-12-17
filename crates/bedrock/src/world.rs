//! The land and its rocks: pure, no GPU. Everything is made from numbers: one number per rock, a sub-stream per part.
use glam::Vec3;

#[derive(Clone, Copy, bytemuck::Pod, bytemuck::Zeroable)]
#[repr(C)]
pub struct Vertex {
    pub pos: [f32; 3],
    pub normal: [f32; 3],
    pub color: [f32; 3],
}

fn mix(mut x: u64) -> u64 {
    x = x.wrapping_add(0x9E37_79B9_7F4A_7C15);
    x = (x ^ (x >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
    x = (x ^ (x >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
    x ^ (x >> 31)
}

/// A sub-stream of a thing's number: part `part`, draw `i`, in [0, 1).
fn stream(number: u64, part: u64, i: u64) -> f32 {
    let h = mix(mix(number ^ mix(part)) ^ i);
    (h >> 40) as f32 / (1u64 << 24) as f32
}

fn lattice(x: i32, y: i32, z: i32, seed: u64) -> f32 {
    let h = mix(seed ^ mix(x as u32 as u64 | (y as u32 as u64) << 21 ^ (z as u32 as u64) << 42));
    (h >> 40) as f32 / (1u64 << 24) as f32
}

/// Smooth value noise in [0, 1).
fn noise3(p: Vec3, seed: u64) -> f32 {
    let i = p.floor();
    let f = p - i;
    let u = f * f * (Vec3::splat(3.0) - 2.0 * f);
    let (x, y, z) = (i.x as i32, i.y as i32, i.z as i32);
    let c = |dx, dy, dz| lattice(x + dx, y + dy, z + dz, seed);
    let l = |a: f32, b: f32, t: f32| a + (b - a) * t;
    let x0 = l(l(c(0, 0, 0), c(1, 0, 0), u.x), l(c(0, 1, 0), c(1, 1, 0), u.x), u.y);
    let x1 = l(l(c(0, 0, 1), c(1, 0, 1), u.x), l(c(0, 1, 1), c(1, 1, 1), u.x), u.y);
    l(x0, x1, u.z)
}

/// The ground's height at (x, z): one hill ahead (toward -z), a gentle swell everywhere.
pub fn ground(x: f32, z: f32) -> f32 {
    let (hx, hz) = (x - 40.0, z + 380.0);
    let r2 = (hx * hx + hz * hz) / (230.0 * 230.0);
    let hill = 90.0 * (-r2).exp();
    let swell = (noise3(Vec3::new(x, 0.0, z) / 90.0, 1) - 0.5) * 14.0
        + (noise3(Vec3::new(x, 0.0, z) / 30.0, 2) - 0.5) * 3.0;
    hill + swell
}

fn normal_at(x: f32, z: f32) -> Vec3 {
    let e = 1.0;
    Vec3::new(ground(x - e, z) - ground(x + e, z), 2.0 * e, ground(x, z - e) - ground(x, z + e)).normalize()
}

fn grass(x: f32, z: f32, n: Vec3) -> [f32; 3] {
    let patch = noise3(Vec3::new(x, 0.0, z) / 18.0, 3);
    let fine = noise3(Vec3::new(x, 0.0, z) / 3.0, 4);
    let green = Vec3::new(0.060, 0.115, 0.030);
    let gold = Vec3::new(0.150, 0.150, 0.045);
    let mut c = green.lerp(gold, patch) * (0.85 + 0.3 * fine);
    let bare = ((1.0 - n.y - 0.18) * 4.0).clamp(0.0, 1.0);
    c = c.lerp(Vec3::new(0.12, 0.10, 0.08), bare);
    c.to_array()
}

/// The land as a grid of triangles over x in [-600, 600], z in [-900, 300].
pub fn land() -> (Vec<Vertex>, Vec<u32>) {
    let (nx, nz) = (300usize, 450usize);
    let (x0, x1, z0, z1) = (-600.0f32, 600.0f32, -900.0f32, 300.0f32);
    let mut v = Vec::with_capacity((nx + 1) * (nz + 1));
    for j in 0..=nz {
        for i in 0..=nx {
            let x = x0 + (x1 - x0) * i as f32 / nx as f32;
            let z = z0 + (z1 - z0) * j as f32 / nz as f32;
            let n = normal_at(x, z);
            v.push(Vertex { pos: [x, ground(x, z), z], normal: n.to_array(), color: grass(x, z, n) });
        }
    }
    let mut idx = Vec::with_capacity(nx * nz * 6);
    for j in 0..nz {
        for i in 0..nx {
            let a = (j * (nx + 1) + i) as u32;
            let (b, c, d) = (a + 1, a + (nx + 1) as u32, a + (nx + 1) as u32 + 1);
            idx.extend_from_slice(&[a, c, b, b, c, d]);
        }
    }
    (v, idx)
}

fn octahedron_face(a: Vec3, b: Vec3, c: Vec3, depth: u32, out: &mut Vec<[Vec3; 3]>) {
    if depth == 0 {
        out.push([a, b, c]);
        return;
    }
    let (ab, bc, ca) = ((a + b).normalize(), (b + c).normalize(), (c + a).normalize());
    octahedron_face(a, ab, ca, depth - 1, out);
    octahedron_face(ab, b, bc, depth - 1, out);
    octahedron_face(ca, bc, c, depth - 1, out);
    octahedron_face(ab, bc, ca, depth - 1, out);
}

/// One rock, from its number: size, squash, roughness and placement each draw from their own sub-stream.
/// Faceted: every triangle has its own normal.
pub fn rock(number: u64) -> Vec<Vertex> {
    let size = 0.4 + 2.2 * stream(number, 0, 0).powi(2);
    let squash = 0.45 + 0.4 * stream(number, 1, 0);
    let rough = 0.12 + 0.2 * stream(number, 2, 0);
    let spin = stream(number, 3, 0) * std::f32::consts::TAU;
    // placement: spread over the meadow and the hill's near flank
    let x = (stream(number, 4, 0) - 0.5) * 120.0 * (1.0 + stream(number, 4, 1) * 2.0);
    let z = -10.0 - stream(number, 4, 1).powi(2) * 520.0;
    let tone = 0.75 + 0.5 * stream(number, 5, 0);
    let warm = stream(number, 5, 1);

    let mut tris = Vec::new();
    let axes = [Vec3::X, Vec3::Y, Vec3::Z];
    for (sx, sy, sz) in [(1., 1., 1.), (-1., 1., 1.), (1., -1., 1.), (-1., -1., 1.), (1., 1., -1.), (-1., 1., -1.), (1., -1., -1.), (-1., -1., -1.)] {
        octahedron_face(axes[0] * sx, axes[1] * sy, axes[2] * sz, 3, &mut tris);
    }
    let (sin, cos) = spin.sin_cos();
    let shape = |d: Vec3| -> Vec3 {
        let r = 1.0 + rough * (noise3(d * 1.7 + Vec3::splat(number as f32 * 0.37), number) * 2.0 - 1.0)
            + rough * 0.5 * (noise3(d * 4.0, number ^ 77) * 2.0 - 1.0);
        let p = d * r * size;
        let p = Vec3::new(p.x * cos - p.z * sin, p.y * squash, p.x * sin + p.z * cos);
        p
    };
    // sit on the ground: the lowest of the footprint's ground heights, minus a little sink
    let base = ground(x, z) + 0.2 * size * squash - size * squash * 0.55 + size * squash * 0.45;
    let grey = Vec3::new(0.17, 0.16, 0.15).lerp(Vec3::new(0.20, 0.16, 0.12), warm) * tone;
    let mut out = Vec::with_capacity(tris.len() * 3);
    for t in tris {
        let p = [shape(t[0]), shape(t[1]), shape(t[2])];
        let mut n = (p[1] - p[0]).cross(p[2] - p[0]).normalize();
        if n.dot(p[0] + p[1] + p[2]) < 0.0 {
            n = -n; // the octants wind both ways; the normal points out of the rock
        }
        for q in p {
            let pos = q + Vec3::new(x, base, z);
            out.push(Vertex { pos: pos.to_array(), normal: n.to_array(), color: grey.to_array() });
        }
    }
    out
}

pub fn rocks(count: u64) -> Vec<Vertex> {
    (1..=count).flat_map(rock).collect()
}
