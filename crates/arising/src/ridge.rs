//! A fixed eye looking along +z, with +y up and +x to the right. All coordinates
//! and distances are metres. The ridge is extruded along +z between two
//! oblique planes and each adjacent pair of profile points makes one top face.
use crate::{Arena, F, V};

pub const EYE: [f32; 3] = [0., 1.7, 0.];
const REACH: f32 = 32_768.;
const MISS: f32 = REACH + 1.;
const SHEAR: f32 = 0.2;
const FRONT: f32 = 650.;
const BACK: f32 = 840.;
const PROFILE: &[(f32, f32)] = &[
    (-650., 180.),
    (-450., 203.),
    (-335., 145.),
    (-280., 169.),
    (-198., 130.),
    (-153., 119.),
    (-114., 126.),
    (-101., 117.),
    (-96., 118.),
    (-81., 94.),
    (-73., 89.),
    (-69., 78.),
    (-52., 68.),
    (-44., 69.),
    (-32., 64.),
    (-21., 54.),
    (-15., 55.),
    (-7., 50.),
    (4., 47.),
    (14., 42.),
    (21., 39.),
    (23., 33.),
    (29., 32.),
    (38., 25.),
    (43., 24.),
    (51., 25.),
    (55., 21.),
    (68., 19.),
    (74., 16.),
    (81., 8.),
    (86., 9.),
    (98., 3.),
    (105., 3.),
    (110., 0.),
];

// Point and displacement are separate from direction. Only an encounter
// turns the latter into a displacement in world metres.
pub struct Point(pub V);
struct Displacement(V);
#[derive(Clone, Copy)]
pub struct UnitDirection(pub V);
#[derive(Clone, Copy)]
pub struct Encounter(pub F);

impl Encounter {
    pub fn position(self, a: &Arena, ray: UnitDirection) -> Point {
        let delta = Displacement(a.scale(ray.0, a.abs(self.0)));
        Point(a.plus(a.v(EYE), delta.0))
    }
}

#[derive(Clone, Copy)]
struct Metres(F);

#[derive(Clone, Copy)]
struct Span {
    lo: F,
    hi: F,
}

impl Span {
    fn bound(self, a: &Arena, value: F, candidate: Metres) -> Metres {
        let inside_upper = a.select(a.less(self.hi, value), a.f(MISS), candidate.0);
        Metres(a.select(a.less(value, self.lo), a.f(MISS), inside_upper))
    }
}

struct Ray {
    direction: V,
    dx: F,
    dy: F,
    dq: F,
}

impl Ray {
    fn new(a: &Arena, direction: V, shear: f32) -> Self {
        let dx = a.x(direction);
        Self {
            direction,
            dx,
            dy: a.y(direction),
            dq: a.add(a.z(direction), a.mul(a.f(shear), dx)),
        }
    }

    fn intersect(&self, a: &Arena, offset: F, rate: F) -> Metres {
        let distance = a.div(offset, rate);
        let bounded = a.select(a.less(a.f(REACH), distance), a.f(MISS), distance);
        // Div issues zero for a parallel ray. This comparison also rejects NaN.
        Metres(a.select(a.less(a.f(0.), distance), bounded, a.f(MISS)))
    }

    fn elevation(&self, a: &Arena, distance: Metres) -> F {
        a.add(a.f(EYE[1]), a.mul(distance.0, self.dy))
    }

    fn water(&self, a: &Arena) -> Metres {
        self.intersect(a, a.f(-EYE[1]), self.dy)
    }

    fn wall(&self, a: &Arena, depth: F, horizontal: Span, surface: impl FnOnce(F) -> F) -> Metres {
        let distance = self.intersect(a, depth, self.dq);
        let x = a.mul(self.dx, distance.0);
        let vertical = Span {
            lo: a.f(0.),
            hi: surface(x),
        };
        horizontal.bound(
            a,
            x,
            vertical.bound(a, self.elevation(a, distance), distance),
        )
    }

    fn nearest(&self, a: &Arena, land: Metres) -> F {
        let water = self.water(a).0;
        let signed = a.select(a.less(water, land.0), water, a.sub(a.f(0.), land.0));
        let supported = a.select(a.less(a.f(REACH), a.abs(signed)), a.f(0.), signed);
        let squared = a.dot(self.direction, self.direction);
        let unit = a.select(a.less(squared, a.f(1.001)), supported, a.f(0.));
        a.select(a.less(a.f(0.999), squared), unit, a.f(0.))
    }
}

fn nearest(a: &Arena, first: Metres, second: Metres) -> Metres {
    Metres(a.select(a.less(first.0, second.0), first.0, second.0))
}

#[derive(Clone, Copy)]
struct Slope {
    first: (f32, f32),
    last: (f32, f32),
}

impl Slope {
    fn rise(self) -> f32 {
        (self.last.1 - self.first.1) / (self.last.0 - self.first.0)
    }

    fn elevation(self, a: &Arena, x: F) -> F {
        a.add(
            a.f(self.first.1),
            a.mul(a.f(self.rise()), a.sub(x, a.f(self.first.0))),
        )
    }

    fn span(self, a: &Arena) -> Span {
        Span {
            lo: a.f(self.first.0),
            hi: a.f(self.last.0),
        }
    }
}

fn slopes() -> impl DoubleEndedIterator<Item = Slope> {
    PROFILE.windows(2).map(|points| Slope {
        first: points[0],
        last: points[1],
    })
}

fn surface(a: &Arena, x: F, height: F) -> (F, F) {
    let mut slope = a.f(0.);
    let mut elevation = a.f(0.);
    for face in slopes().rev() {
        let left = a.less(x, a.f(face.last.0));
        elevation = a.select(left, face.elevation(a, x), elevation);
        slope = a.select(left, a.f(face.rise()), slope);
    }
    (a.mul(height, elevation), a.mul(height, slope))
}

/// The signed nearest hit distance for a unit ray from EYE. Negative is land,
/// positive is water, and zero is a miss. A tie belongs to land.
pub fn encounter(a: &Arena, direction: UnitDirection, height: F) -> Encounter {
    let ray = Ray::new(a, direction.0, SHEAR);
    let left = PROFILE[0];
    let right = PROFILE[PROFILE.len() - 1];
    let horizontal = Span {
        lo: a.f(left.0),
        hi: a.f(right.0),
    };
    let depth = Span {
        lo: a.f(FRONT),
        hi: a.f(BACK),
    };
    let wall = |z| ray.wall(a, a.f(z), horizontal, |x| surface(a, x, height).0);
    let mut land = nearest(a, wall(FRONT), wall(BACK));
    // Vertical end walls. A zero-height endpoint belongs to the adjacent top.
    for (x, y) in [left, right].into_iter().filter(|(_, y)| *y > 0.) {
        let distance = ray.intersect(a, a.f(x), ray.dx);
        let vertical = Span {
            lo: a.f(0.),
            hi: a.mul(a.f(y), height),
        };
        let hit = vertical.bound(a, ray.elevation(a, distance), distance);
        land = nearest(a, land, depth.bound(a, a.mul(ray.dq, distance.0), hit));
    }
    for face in slopes() {
        let offset = a.sub(a.mul(height, face.elevation(a, a.f(0.))), a.f(EYE[1]));
        let rate = a.sub(ray.dy, a.mul(a.mul(height, a.f(face.rise())), ray.dx));
        let distance = ray.intersect(a, offset, rate);
        let hit = face.span(a).bound(a, a.mul(ray.dx, distance.0), distance);
        land = nearest(a, land, depth.bound(a, a.mul(ray.dq, distance.0), hit));
    }
    Encounter(ray.nearest(a, land))
}

/// Outward unit normal of the ridge face at a hit reconstructed in metres.
pub fn normal(a: &Arena, Point(position): Point, height: F) -> V {
    let x = a.x(position);
    let (top, slope) = surface(a, x, height);
    let q = a.add(a.z(position), a.mul(a.f(SHEAR), x));
    let mut distance = a.abs(a.sub(a.y(position), top));
    let mut n = a.vec(a.sub(a.f(0.), slope), a.f(1.), a.f(0.));
    for (plane_distance, outward) in [
        (a.abs(a.sub(x, a.f(PROFILE[0].0))), [-1., 0., 0.]),
        (a.abs(a.sub(q, a.f(FRONT))), [-SHEAR, 0., -1.]),
        (a.abs(a.sub(q, a.f(BACK))), [SHEAR, 0., 1.]),
    ] {
        let closer = a.less(plane_distance, distance);
        distance = a.select(closer, plane_distance, distance);
        n = a.vec(
            a.select(closer, a.f(outward[0]), a.x(n)),
            a.select(closer, a.f(outward[1]), a.y(n)),
            a.select(closer, a.f(outward[2]), a.z(n)),
        );
    }
    a.norm(n)
}

/// Diagnostic rays crossing the same bounded wall and water solver as the ridge.
pub fn fixture(a: &Arena, index: F) -> V {
    let index = a.floor(index);
    let dz = 0.99_f32.sqrt();
    let direction = a.vec(
        a.f(0.),
        a.select(
            a.less(index, a.f(4.)),
            a.f(-0.1),
            a.select(a.less(index, a.f(5.)), a.f(0.1), a.f(0.)),
        ),
        a.select(a.less(index, a.f(5.)), a.f(dz), a.f(1.)),
    );
    let depth = a.select(
        a.less(index, a.f(1.)),
        a.f(MISS),
        a.select(
            a.less(index, a.f(2.)),
            a.f(12. * dz),
            a.select(a.less(index, a.f(3.)), a.f(21. * dz), a.f(17. * dz)),
        ),
    );
    let depth = a.select(a.less(index, a.f(4.)), depth, a.f(MISS));
    let ray = Ray::new(a, direction, 0.);
    let hit = ray.wall(
        a,
        depth,
        Span {
            lo: a.f(-1.),
            hi: a.f(1.),
        },
        |_| a.f(EYE[1]),
    );
    a.vec(ray.nearest(a, hit), a.f(0.), a.f(0.))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn nearest_fixture() {
        let a = Arena::default();
        let mut plan = a.compile(fixture(&a, a.x(a.pixel())));
        plan.update(&[]);
        for (index, expected) in [17., -12., 17., -17., 0., 0.].into_iter().enumerate() {
            let actual = plan.sample([index as f32 + 0.5, 0., 0.])[0];
            assert!(
                (actual - expected).abs() < 0.00001,
                "{index}: {actual} != {expected}"
            );
        }
    }

    #[test]
    fn finite_face_and_sea_bounds() {
        let a = Arena::default();
        let ray = a.input3(0, "unit direction");
        let hit = encounter(&a, UnitDirection(ray), a.f(1.));
        let pos = hit.position(&a, UnitDirection(ray));
        let mut distances = a.compile(a.vec(hit.0, a.f(0.), a.f(0.)));
        let mut normals = a.compile(normal(&a, pos, a.f(1.)));
        let mut cast = |direction: [f32; 3]| {
            let [x, y, z] = direction;
            let input = [[x, y, z, 0.]];
            distances.update(&input);
            normals.update(&input);
            (distances.sample([0.; 3])[0], normals.sample([0.; 3]))
        };
        let (land, wall) = cast([0., 0., 1.]);
        assert_eq!(land, -650.);
        assert!(wall[0] < 0. && wall[2] < -0.95);
        let (slope, top) = cast(glam::Vec3::new(-0.48, 0.21, 1.).normalize().to_array());
        assert!(slope < -700. && top[1] > 0.6, "{slope} {top:?}");
        let mut side = a.compile(normal(&a, Point(a.v([-650., 50., 900.])), a.f(1.)));
        side.update(&[]);
        assert_eq!(side.sample([0.; 3]), [-1., 0., 0.]);
        assert_eq!(cast([0., 1., 0.]).0, 0.);
        assert_eq!(cast([1., 0., 0.]).0, 0.);
        assert_eq!(cast([1., -1e-8, 0.]).0, 0.);
        assert!(cast([1., -0.0001, 0.]).0 > 16_999.);
        assert_eq!(cast([0., -1., 0.]).0, 1.7);
        assert_eq!(cast([0., 0., 0.]).0, 0.);
        assert_eq!(cast([0., -2., 0.]).0, 0.);
        assert_eq!(cast([f32::INFINITY, 0., 0.]).0, 0.);
        assert_eq!(cast([f32::NAN, 0., 0.]).0, 0.);
    }
}
