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
struct Linear(Vec3);
impl Linear {
    fn slot(self) -> [f32; 4] {
        assert!(self.0.is_finite() && self.0.min_element() >= 0.);
        self.0.extend(0.).to_array()
    }
}

pub struct View {
    forward: Vec3,
    right: Vec3,
    up: Vec3,
    size: [f32; 2],
    focal: f32,
    pub sun: Vec3,
}
impl View {
    pub fn new(w: f32, h: f32, yaw: f32, pitch: f32, elevation: f32) -> Self {
        assert!(w > 0. && h > 0. && w.is_finite() && h.is_finite());
        let y = Radians::degrees(yaw);
        let forward = Direction::bearing(y, Radians::degrees(pitch)).0;
        let right = Vec3::new(y.0.cos(), 0., -y.0.sin());
        let up = forward.cross(right);
        let focal = h * 0.5 / Radians::degrees(30.).0.tan();
        let sun = Direction::bearing(Radians(0.), Radians::degrees(elevation)).0;
        Self {
            forward,
            right,
            up,
            size: [w, h],
            focal,
            sun,
        }
    }
    pub fn lens(&mut self, fov: f32) {
        self.focal = self.size[1] * 0.5 / (fov.to_radians() * 0.5).tan();
    }
    pub fn camera(&self) -> [[f32; 4]; 4] {
        [
            self.forward.extend(0.).to_array(),
            (self.right / self.focal).extend(0.).to_array(),
            (self.up / self.focal).extend(0.).to_array(),
            [self.size[0] * 0.5, self.size[1] * 0.5, 0., 0.],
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
    pub fn project(&self, d: Vec3) -> Vec<f32> {
        let z = self.forward.dot(d);
        if z <= 0. {
            return vec![];
        }
        vec![
            self.size[0] * 0.5 + self.focal * self.right.dot(d) / z,
            self.size[1] * 0.5 - self.focal * self.up.dot(d) / z,
        ]
    }
    pub fn angles(&self, x: f32, y: f32) -> Vec<f32> {
        let ray = self.forward * self.focal
            + self.right * (x - self.size[0] * 0.5)
            + self.up * (self.size[1] * 0.5 - y);
        vec![
            ray.x.atan2(ray.z).to_degrees(),
            ray.y.atan2(ray.x.hypot(ray.z)).to_degrees(),
        ]
    }
    pub fn radius_pixels(&self, degrees: f32) -> f32 {
        self.focal * Radians::degrees(degrees).0.tan()
    }
    pub fn edge(&self) -> f32 {
        (0.5 / self.focal).atan()
    }
    pub fn inputs(&self, e: f32) -> [[f32; 4]; SKY_INPUTS] {
        let edge = self.edge();
        let radius = Radians::degrees(0.55).0;
        let ramp = |lo: f32, hi: f32| {
            let t = ((e - lo) / (hi - lo)).clamp(0., 1.);
            t * t * (3. - 2. * t)
        };
        let dawn = ramp(-12., 4.);
        let day = ramp(2., 30.);
        let palette = |night: Vec3, blue: Vec3, noon: Vec3| {
            Linear(night.lerp(blue, dawn).lerp(noon, day)).slot()
        };
        let v = |x: Vec3| x.extend(0.).to_array();
        let f = |x: f32| [x, 0., 0., 0.];
        [
            v(self.forward),
            v(self.right / self.focal),
            v(self.up / self.focal),
            [self.size[0] * 0.5, self.size[1] * 0.5, 0., 0.],
            v(self.sun),
            f(disc_edges(radius, edge)[0]),
            f(disc_edges(radius, edge)[1]),
            palette(
                Vec3::new(0.001, 0.003, 0.013),
                Vec3::new(0.006, 0.029, 0.123),
                Vec3::new(0.036, 0.22, 0.62),
            ),
            palette(
                Vec3::new(0.021, 0.036, 0.08),
                Vec3::new(0.16, 0.39, 0.73),
                Vec3::new(0.79, 1.19, 1.65),
            ),
            palette(
                Vec3::new(0.001, 0.002, 0.007),
                Vec3::new(0.004, 0.009, 0.026),
                Vec3::new(0.024, 0.06, 0.125),
            ),
            Linear(Vec3::new(1., 0.32 + 0.40 * day, 0.064 + 0.43 * day) * dawn).slot(),
            f(ramp(-0.55, 0.55)),
        ]
    }
}

pub const SKY_INPUTS: usize = 12;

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

pub struct Study {
    pub ray: V,
    pub light: V,
    #[cfg(test)]
    pub air: V,
    #[cfg(test)]
    pub fixture: V,
}
pub fn study(a: &Arena) -> Study {
    let ray = ray_at(a);
    let alt = a.y(ray);
    let sun = a.input3(4, "sun direction");
    let chord = disc_distance(a, ray, sun);
    let core = disc_coverage(a, a.input(5, "inner"), a.input(6, "outer"), chord);
    let glow = a.exp(a.mul(a.f(-18.), chord));
    let zenith = a.input3(7, "zenith");
    let horizon = a.input3(8, "horizon");
    let below = a.input3(9, "below");
    let warm = a.input3(10, "warm");
    let upper = a.mix(horizon, zenith, a.smooth(a.f(0.), a.f(0.64), alt));
    let air = a.mix(below, upper, a.smooth(a.f(-0.082), a.f(0.068), alt));
    let band = a.exp(a.mul(a.f(-15.), a.abs(alt)));
    let sky = a.smooth(a.f(-0.066), a.f(0.), alt);
    let haze = a.mul(
        sky,
        a.add(a.mul(band, a.f(1.10)), a.mul(a.mul(glow, glow), a.f(1.45))),
    );
    let direct = a.mul(core, a.mul(a.f(48.), a.input(11, "visibility")));
    let halo = a.mul(a.f(1.65), a.exp(a.mul(a.f(-550.), chord)));
    let light = a.plus(
        air,
        a.scale(warm, a.add(a.add(haze, a.mul(sky, halo)), direct)),
    );
    Study {
        ray,
        light,
        #[cfg(test)]
        air,
        #[cfg(test)]
        fixture: a.vec(chord, core, glow),
    }
}

pub fn ray_at(a: &Arena) -> V {
    let p = a.pixel();
    let centre = a.input3(3, "centre");
    let offset = a.minus(p, centre);
    let east = a.scale(a.input3(1, "right per pixel"), a.x(offset));
    let north = a.input3(0, "forward");
    let up = a.scale(a.input3(2, "up per pixel"), a.y(offset));
    a.norm(a.minus(a.plus(north, east), up))
}
