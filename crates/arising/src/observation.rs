use crate::{
    day, encode, moon, night,
    orbit::{orbit, Orbit},
    sky::{angles, lens_ray, ray_at, sun_direction, View},
    Arena, Plan, V, VERTEX,
};
use glam::Vec3;
use wasm_bindgen::prelude::*;

const MOONS: usize = day::INPUTS + 4;

#[wasm_bindgen]
pub struct DaySky {
    view: View,
    ray: V,
    rays: Plan,
    plan: Plan,
    tint_index: Option<usize>,
    key: [f64; 3],
    sky: Orbit,
    manual: Option<Orbit>,
    moons: Option<moon::Moons>,
    evaluations: u32,
    samples: std::cell::Cell<u32>,
}
#[wasm_bindgen]
impl DaySky {
    #[wasm_bindgen(constructor)]
    pub fn new(second: bool, direct: bool, daylight: bool) -> Self {
        Self::build(second, direct, daylight, false)
    }

    pub fn eye(second: bool, direct: bool, daylight: bool) -> Self {
        Self::build(second, direct, daylight, true)
    }

    fn build(second: bool, direct: bool, daylight: bool, eye: bool) -> Self {
        let a = Arena::default();
        let lens = eye.then(|| lens_ray(&a));
        let ray = lens.map_or_else(|| ray_at(&a), |v| a.norm(v));
        let night = |d| {
            if daylight {
                return a.v([0.; 3]);
            }
            if let Some(v) = lens {
                return night::sample(&a, d, a.div(a.f(1.), a.sqrt(a.dot(v, v))), direct);
            }
            // A pixel step in each raster axis, projected back onto the unit sphere.
            let z = a.dot(d, a.input3(0, "forward"));
            let differential =
                |i| a.minus(a.norm(a.plus(d, a.scale(a.input3(i, "pixel step"), z))), d);
            let dx = differential(1);
            let dy = a.minus(
                a.norm(a.minus(d, a.scale(a.input3(2, "vertical step"), z))),
                d,
            );
            night::light(&a, d, dx, dy, direct)
        };
        let (light, tint) = day::compose(&a, ray, night, second, eye.then_some(MOONS));
        let plan = a.compile(light);
        let tint_index = tint.map(|v| plan.original_ids.binary_search(&v.0).unwrap());
        let key = [0., 0., 0.];
        Self {
            view: View::new(1., 1., 0., 0.),
            ray,
            rays: a.compile(ray),
            plan,
            tint_index,
            key,
            sky: orbit(0., 0., 0.),
            manual: None,
            moons: eye.then(moon::Moons::default),
            evaluations: 0,
            samples: Default::default(),
        }
    }
    pub fn field() -> String {
        night::kernel()
    }
    pub fn resolution() -> Vec<u32> {
        night::SIZE.map(|v| v as u32).to_vec()
    }
    pub fn code(&self) -> String {
        format!("{VERTEX}{}{}", day::DISPLAY, self.plan.wgsl())
    }
    pub fn observe(&mut self, args: &[f64]) -> Vec<f32> {
        let [w, h, yaw, pitch, fov, days, hour, lat, brightness, seed] = *args else {
            panic!("Invalid observation")
        };
        let mut view = View::new(w as f32, h as f32, yaw as f32, pitch as f32);
        view.lens(fov as f32);
        self.observe_view(
            view,
            [days, hour, lat],
            brightness as f32,
            seed as f32,
            None,
        )
    }
    pub fn records(&mut self, data: &[f32]) -> bool {
        self.moons.as_mut().is_some_and(|moons| moons.replace(data))
    }
    pub fn observe_eye(&mut self, args: &[f64]) -> Vec<f32> {
        let [w, h, yaw, pitch, focal, projection, days, hour, lat, brightness, seed, ref sun @ ..] =
            *args
        else {
            panic!("invalid observation")
        };
        let mut view = View::new(w as f32, h as f32, yaw as f32, pitch as f32);
        view.eye(focal as f32, projection as f32);
        let sun = match sun {
            [] => None,
            [bearing, elevation] => sun_direction(&[*bearing as f32, *elevation as f32]),
            _ => panic!("invalid Sun direction"),
        };
        self.observe_view(view, [days, hour, lat], brightness as f32, seed as f32, sun)
    }
    fn observe_view(
        &mut self,
        view: View,
        key: [f64; 3],
        brightness: f32,
        seed: f32,
        sun: Option<Vec3>,
    ) -> Vec<f32> {
        if key != self.key {
            let [days, hour, lat] = key;
            self.sky = orbit(days, hour, lat);
            self.evaluations += 1;
            self.key = key;
        }
        self.manual = sun.map(|sun| self.sky.with_sun(sun));
        let sky = self.manual.as_ref().unwrap_or(&self.sky);
        self.view = view;
        let mut inputs = [[0.; 4]; MOONS + moon::SLOTS];
        inputs[..day::INPUTS].copy_from_slice(&day::inputs(
            self.view.camera(),
            sky,
            self.view.edge(),
        ));
        self.rays.update(&inputs);
        inputs[day::INPUTS..MOONS].copy_from_slice(&night::inputs(sky, seed, brightness));
        let inputs = if let Some(moons) = &mut self.moons {
            inputs[MOONS..].copy_from_slice(moons.bindings(self.view.edge(), sky.sun));
            &inputs[..]
        } else {
            &inputs[..MOONS]
        };
        self.plan.update(inputs);
        self.plan.uniforms().to_vec()
    }
    pub fn stats(&self) -> Vec<u32> {
        let mut stats = self.plan.stats();
        stats.extend([self.samples.get(), self.evaluations]);
        stats
    }
    pub fn body(&self, i: u32) -> Vec<f32> {
        let sky = self.manual.as_ref().unwrap_or(&self.sky);
        let d = match i {
            0 => sky.sun,
            1 => sky.moon,
            _ => day::second_moon(),
        };
        angles(d)
    }
    pub fn tint(&self) -> Vec<f32> {
        self.tint_index
            .map(|i| self.plan.values[i].slot()[..3].to_vec())
            .unwrap_or_default()
    }
    pub fn astronomy(&self) -> Vec<f32> {
        let sky = self.manual.as_ref().unwrap_or(&self.sky);
        vec![
            sky.sun_radius,
            sky.moon_radius,
            sky.phase,
            sky.eclipse,
            sky.moon_visible,
        ]
    }
    pub fn direction(&self, x: f32, y: f32) -> Vec<f32> {
        self.rays.sample([x, y, 0.]).to_vec()
    }
    pub fn project(&self, d: &[f32]) -> Vec<f32> {
        self.view.project(Vec3::from_slice(d))
    }
    pub fn sample(&self, d: &[f32]) -> Vec<f32> {
        self.samples.set(self.samples.get() + 1);
        self.plan
            .at(self.ray, Vec3::from_slice(d).normalize().to_array())
            .to_vec()
    }
    pub fn pixel(&self, x: f32, y: f32) -> Vec<u8> {
        self.samples.set(self.samples.get() + 1);
        encode(self.plan.sample([x + 0.5, y + 0.5, 0.]))
    }
    pub fn colour(&self, d: &[f32]) -> Vec<u8> {
        encode(self.sample(d).try_into().unwrap())
    }
    pub fn ambient(&self) -> Vec<f32> {
        let mut sum = Vec3::ZERO;
        for i in 0..16 {
            let h = (i as f32 + 0.5) / 16.;
            let (s, c) = (i as f32 * 2.399963).sin_cos();
            let r = (1. - h * h).sqrt();
            sum += Vec3::from_slice(&self.sample(&[s * r, h, c * r]));
        }
        (sum / 16.).to_array().to_vec()
    }
}
