use crate::expr::*;
use glam::Vec3;

#[derive(Clone, Copy)]
struct Radians(f32);
impl Radians {
    fn degrees(d: f32) -> Self {
        assert!(d.is_finite());
        Self(d.to_radians())
    }
    fn chord(self) -> f32 {
        4.0 * (self.0 * 0.5).sin().powi(2)
    }
}

pub(crate) struct Direction(pub(crate) Vec3);
impl Direction {
    fn new(v: Vec3) -> Self {
        Self(
            v.try_normalize()
                .expect("expected a finite nonzero direction"),
        )
    }
    fn bearing(yaw: Radians, pitch: Radians) -> Self {
        let (s, c) = yaw.0.sin_cos();
        let (u, h) = pitch.0.sin_cos();
        Self::new(Vec3::new(s * h, u, c * h))
    }

    pub(crate) fn degrees(bearing: f32, elevation: f32) -> Self {
        Self::bearing(Radians::degrees(bearing), Radians::degrees(elevation))
    }
}

pub fn sun_direction(angles: &[f32]) -> Option<Vec3> {
    match *angles {
        [] => None,
        [bearing, elevation] => Some(Direction::degrees(bearing, elevation).0),
        _ => panic!("invalid Sun direction"),
    }
}

pub fn angles(d: Vec3) -> Vec<f32> {
    vec![
        d.x.atan2(d.z).to_degrees(),
        d.y.atan2(d.x.hypot(d.z)).to_degrees(),
    ]
}

pub struct View {
    forward: Vec3,
    right: Vec3,
    up: Vec3,
    size: [f32; 2],
    focal: f32,
    projection: u8,
}
impl View {
    pub fn new(w: f32, h: f32, yaw: f32, pitch: f32) -> Self {
        assert!(w > 0. && h > 0. && w.is_finite() && h.is_finite());
        let y = Radians::degrees(yaw);
        let forward = Direction::bearing(y, Radians::degrees(pitch)).0;
        let right = Vec3::new(y.0.cos(), 0., -y.0.sin());
        let up = forward.cross(right);
        let focal = h * 0.5 / Radians::degrees(30.).0.tan();
        Self {
            forward,
            right,
            up,
            size: [w, h],
            focal,
            projection: 0,
        }
    }
    pub fn lens(&mut self, fov: f32) {
        self.focal = self.size[1] * 0.5 / (fov.to_radians() * 0.5).tan();
    }
    pub fn set_focal(&mut self, focal: f32) {
        self.focal = focal;
    }
    pub fn eye(&mut self, focal: f32, projection: f32) {
        assert!(focal > 0. && [0., 1., 2., 3.].contains(&projection));
        self.set_focal(focal);
        self.projection = projection as u8;
    }
    pub fn camera(&self) -> [[f32; 4]; 4] {
        [
            self.forward.extend(0.).to_array(),
            (self.right / self.focal).extend(0.).to_array(),
            (self.up / self.focal).extend(0.).to_array(),
            [
                self.size[0] * 0.5,
                self.size[1] * 0.5,
                self.projection.into(),
                0.,
            ],
        ]
    }
    pub fn turn(&self, dx: f32) -> f32 {
        (dx / self.focal).to_degrees()
    }
    pub fn drag_elevation(&self, y: f32) -> f32 {
        let tilt = self.forward.y.asin();
        let bearing_cos = self.right.x;
        let angle = tilt + ((self.size[1] * 0.5 - y) / self.focal).atan();
        (angle.tan() * bearing_cos)
            .atan()
            .to_degrees()
            .clamp(-12., 30.)
    }
    /// Where a direction falls on the canvas, in pixels: lens_project's one expression, evaluated here; empty when the lens
    /// does not show it.
    pub fn project(&self, d: Vec3) -> Vec<f32> {
        if !self.focal.is_finite() {
            return vec![];
        }
        thread_local! {
            static LENS: std::cell::RefCell<Plan> = std::cell::RefCell::new({
                let a = Arena::default();
                a.compile(lens_project(&a))
            });
        }
        let [x, y, shown] = LENS.with(|lens| {
            let mut lens = lens.borrow_mut();
            lens.update(&self.camera());
            lens.surface([0.; 3], d.to_array())
        });
        if shown > 0.5 {
            vec![x, y]
        } else {
            vec![]
        }
    }
    pub fn edge(&self) -> f32 {
        let radius = (0.5 / self.focal).max(5e-9);
        match self.projection {
            0 => radius.atan(),
            1 => 2. * (0.5 * radius).atan(),
            _ => radius,
        }
    }
}

pub fn disc_edges(radius: f32, edge: f32) -> [f32; 2] {
    [
        Radians((radius - edge).max(0.)).chord(),
        Radians(radius + edge).chord(),
    ]
}

pub fn disc_distance(a: &Arena, ray: V, centre: V) -> F {
    let delta = a.minus(ray, centre);
    a.dot(delta, delta)
}

pub fn disc_coverage(a: &Arena, inner: F, outer: F, distance: F) -> F {
    a.sub(a.f(1.), a.smooth(inner, outer, distance))
}

pub fn ray_at(a: &Arena) -> V {
    let p = a.point();
    let centre = a.input3(3, "centre");
    let offset = a.minus(p, centre);
    let east = a.scale(a.input3(1, "right per pixel"), a.x(offset));
    let north = a.input3(0, "forward");
    let up = a.scale(a.input3(2, "up per pixel"), a.y(offset));
    a.norm(a.minus(a.plus(north, east), up))
}

// The Eye uses pixel offsets in focal lengths. Return an unnormalised ray
// whose reciprocal length is the larger angular differential, radians/pixel.
// This one graph feeds terrain visibility, colour and scalar probes.
pub fn lens_ray(a: &Arena) -> V {
    let centre = a.input3(3, "centre and projection");
    let offset = a.minus(a.point(), centre);
    let mode = a.z(centre);
    let right = a.input3(1, "right per pixel");
    let q = a.minus(
        a.scale(right, a.x(offset)),
        a.scale(a.input3(2, "up per pixel"), a.y(offset)),
    );
    let r2 = a.dot(q, q);
    let axis = a.input3(0, "forward");
    let axial = a.select(
        a.less(mode, a.f(0.5)),
        a.f(1.),
        a.sub(a.f(1.), a.mul(a.f(0.25), r2)),
    );
    let ray = a.when(
        a.less(a.abs(a.sub(mode, a.f(2.))), a.f(0.5)),
        a.plus(q, a.scale(axis, axial)),
        || {
            let r = a.sqrt(r2);
            let sinc = a.select(a.less(r, a.f(0.0001)), a.f(1.), a.div(a.sin(r), r));
            a.plus(
                a.scale(q, sinc),
                a.scale(axis, a.sin(a.add(a.f(std::f32::consts::FRAC_PI_2), r))),
            )
        },
    );
    let step = a.sqrt(a.dot(right, right));
    // Canvas translates a fixed longitude/latitude map. The centre angles
    // and angular step are uniform, so only the offsets vary per pixel.
    let ray = a.when(a.less(a.f(2.5), mode), ray, || {
        let az = a.add(a.atan2(a.x(axis), a.z(axis)), a.mul(a.x(offset), step));
        let alt = a.sub(a.asin(a.y(axis)), a.mul(a.y(offset), step));
        let cos = |x| a.sin(a.add(x, a.f(std::f32::consts::FRAC_PI_2)));
        let h = cos(alt);
        a.vec(a.mul(h, a.sin(az)), a.sin(alt), a.mul(h, cos(az)))
    });
    // At 0° the focal length is infinite. Every pixel asks about the
    // same direction. Keep a finite filter width for the single ray.
    a.scale(ray, a.div(a.f(1.), a.clamp(step, a.f(1e-8), a.f(f32::MAX))))
}

/// Where a direction (the attribute, metres or unit, from the Eye) falls on the canvas: (x, y, 1) in pixels, or z = 0 where
/// the lens does not show it. One expression for the CPU (View::project) and the blades' WGSL (`project_`). The near limit
/// is the one the blades had: a rectilinear lens shows z > 0.05 along the axis; the fisheyes show everything but the point
/// straight behind. Inputs as lens_ray: forward, right and up per pixel, then the centre and the lens index.
pub fn lens_project(a: &Arena) -> V {
    let c = |x| a.f(x);
    let p = a.attribute();
    let centre = a.input3(3, "centre and projection");
    let (cx, cy, mode) = (a.x(centre), a.y(centre), a.z(centre));
    let axis = a.input3(0, "forward");
    let right = a.input3(1, "right per pixel");
    let up = a.input3(2, "up per pixel");
    let focal = a.div(c(1.), a.sqrt(a.dot(right, right)));
    let x = a.mul(a.dot(right, p), focal);
    let y = a.mul(a.dot(up, p), focal);
    let z = a.dot(axis, p);
    let radial = a.sqrt(a.add(a.mul(x, x), a.mul(y, y)));
    let angle = a.atan2(radial, z);
    let half = a.mul(c(0.5), angle);
    let radius = a.select(
        a.less(mode, c(1.5)),
        a.mul(
            c(2.),
            a.div(
                a.sin(half),
                a.sin(a.add(half, c(std::f32::consts::FRAC_PI_2))),
            ),
        ),
        angle,
    );
    let ahead = a.less(c(0.), z);
    let scale = a.select(
        a.less(mode, c(0.5)),
        a.div(focal, z),
        a.select(
            a.less(c(0.), radial),
            a.div(a.mul(focal, radius), radial),
            c(0.),
        ),
    );
    let shown = a.select(
        a.less(mode, c(0.5)),
        a.select(a.less(c(0.05), z), c(1.), c(0.)),
        a.select(ahead, c(1.), a.select(a.less(c(0.), radial), c(1.), c(0.))),
    );
    let planar = a.vec(
        a.add(cx, a.mul(x, scale)),
        a.sub(cy, a.mul(y, scale)),
        shown,
    );
    a.when(a.less(c(2.5), mode), planar, || {
        let wrap = |az: F| a.atan2(a.sin(az), a.sin(a.add(az, c(std::f32::consts::FRAC_PI_2))));
        let azimuth = a.sub(a.atan2(a.x(p), a.z(p)), a.atan2(a.x(axis), a.z(axis)));
        let altitude = a.atan2(
            a.y(p),
            a.sqrt(a.add(a.mul(a.x(p), a.x(p)), a.mul(a.z(p), a.z(p)))),
        );
        let drop = a.sub(a.asin(a.y(axis)), altitude);
        a.vec(
            a.add(cx, a.mul(focal, wrap(azimuth))),
            a.add(cy, a.mul(focal, drop)),
            c(1.),
        )
    })
}
