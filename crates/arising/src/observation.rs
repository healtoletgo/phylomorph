use crate::{
    day, night,
    orbit::{orbit, Orbit},
    sky::{ray_at, View},
    Arena, Plan, V, VERTEX,
};
use glam::Vec3;
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub struct DaySky {
    view: View,
    ray: V,
    rays: Plan,
    plan: Plan,
    tint_index: Option<usize>,
    key: [f64; 3],
    sky: Orbit,
    evaluations: u32,
    samples: std::cell::Cell<u32>,
}
fn encode(light: [f32; 3]) -> Vec<u8> {
    day::display(light)
        .map(|v| (v * 255.).round() as u8)
        .to_vec()
}
#[wasm_bindgen]
impl DaySky {
    #[wasm_bindgen(constructor)]
    pub fn new(second: bool, direct: bool, daylight: bool) -> Self {
        let a = Arena::default();
        let ray = ray_at(&a);
        let night = |d| {
            if daylight {
                return a.v([0.; 3]);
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
        let (light, tint) = day::compose(&a, ray, night, second);
        let plan = a.compile(light);
        let tint_index = tint.map(|v| plan.original_ids.binary_search(&v.0).unwrap());
        let key = [0., 0., 0.];
        Self {
            view: View::new(1., 1., 0., 0., 0.),
            ray,
            rays: a.compile(ray),
            plan,
            tint_index,
            key,
            sky: orbit(0., 0., 0.),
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
        let key = [days, hour, lat];
        if key != self.key {
            self.sky = orbit(days, hour, lat);
            self.evaluations += 1;
            self.key = key;
        }
        let sky = &self.sky;
        self.view = View::new(w as f32, h as f32, yaw as f32, pitch as f32, 0.);
        self.view.lens(fov as f32);
        let mut inputs = self.view.camera().to_vec();
        self.rays.update(&inputs);
        inputs.extend(day::inputs(sky, self.view.edge()));
        debug_assert_eq!(inputs.len(), 4 + day::INPUTS);
        inputs.extend(sky.eq.map(|v| v.extend(0.).to_array()));
        let t = ((-sky.sun.y - 0.08) / 0.14).clamp(0., 1.);
        let gate = t * t * (3. - 2. * t) * (1. - 1.4 * day::COVER) * (1. - day::GLOOM);
        inputs.push([gate, seed as f32, brightness as f32, 0.]);
        self.plan.update(&inputs);
        self.plan.uniforms().to_vec()
    }
    pub fn stats(&self) -> Vec<u32> {
        let mut stats = self.plan.stats();
        stats.extend([self.samples.get(), self.evaluations]);
        stats
    }
    pub fn body(&self, i: u32) -> Vec<f32> {
        let d = match i {
            0 => self.sky.sun,
            1 => self.sky.moon,
            _ => day::second_moon(),
        };
        vec![
            d.x.atan2(d.z).to_degrees(),
            d.y.atan2(d.x.hypot(d.z)).to_degrees(),
        ]
    }
    pub fn tint(&self) -> Vec<f32> {
        self.tint_index
            .map(|i| self.plan.values[i].slot()[..3].to_vec())
            .unwrap_or_default()
    }
    pub fn astronomy(&self) -> Vec<f32> {
        vec![
            self.sky.sun_radius,
            self.sky.moon_radius,
            self.sky.phase,
            self.sky.eclipse,
            self.sky.moon_visible,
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
