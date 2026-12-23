use crate::{
    coast::Ephemeris,
    day, encode, input, moon, night,
    sky::{lens_ray, ray_at, View},
    Arena, Plan, V, VERTEX,
};
use glam::Vec3;
use wasm_bindgen::prelude::*;

const MOONS: usize = night::END;

#[wasm_bindgen]
pub struct DaySky {
    view: View,
    ray: V,
    rays: Plan,
    plan: Plan,
    tint_index: Option<usize>,
    eye: bool,
    ephemeris: Ephemeris,
    moons: Option<moon::Moons>,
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
        Self {
            view: View::new(1., 1., 0., 0.),
            ray,
            rays: a.compile(ray),
            plan,
            tint_index,
            eye,
            ephemeris: Ephemeris::default(),
            moons: eye.then(moon::Moons::default),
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
    /// Observe: `[width, height, yaw, pitch, fov, days, hour, latitude, brightness, seed]`;
    /// an eye's `fov` is a focal length in pixels, followed by a lens index, and may end with a sun bearing and elevation.
    pub fn observe(&mut self, args: &[f64]) -> Result<Vec<f32>, JsError> {
        const OP: &str = "DaySky.observe";
        let base = 10 + usize::from(self.eye);
        if args.len() != base && !(self.eye && args.len() == base + 2) {
            let expected = if self.eye { "11 or 13" } else { "10" };
            return Err(input::length(OP, expected, args.len()));
        }
        let mut fields = vec!["width", "height", "yaw", "pitch", input::lens(self.eye)];
        if self.eye {
            fields.push("projection");
        }
        fields.extend([
            "days",
            "hour",
            "latitude",
            "brightness",
            "seed",
            "sun bearing",
            "sun elevation",
        ]);
        input::check(OP, args, &fields)?;
        let (mode, rest) = if self.eye {
            (args[5], &args[6..])
        } else {
            (0., &args[5..])
        };
        let [days, hour, lat, brightness, seed, ref sun @ ..] = *rest else {
            unreachable!("the length was checked")
        };
        let [w, h, yaw, pitch, fov] = args[..5] else {
            unreachable!()
        };
        let view = input::view(self.eye, [w, h, yaw, pitch, fov, mode]);
        let sun = match *sun {
            [bearing, elevation] => Some([bearing, elevation]),
            _ => None,
        };
        let light = self.ephemeris.light([days, hour, lat], sun);
        self.view = view;
        let mut inputs = [[0.; 4]; MOONS + moon::SLOTS];
        inputs[..day::INPUTS].copy_from_slice(&day::inputs(
            self.view.camera(),
            light,
            self.view.edge(),
        ));
        self.rays.update(&inputs);
        inputs[night::BASE..MOONS].copy_from_slice(&night::inputs(
            light,
            seed as f32,
            brightness as f32,
        ));
        let inputs = if let Some(moons) = &mut self.moons {
            inputs[MOONS..].copy_from_slice(moons.bindings(self.view.edge(), light.sun));
            &inputs[..]
        } else {
            &inputs[..MOONS]
        };
        self.plan.update(inputs);
        Ok(self.plan.uniforms().to_vec())
    }
    #[wasm_bindgen(js_name=setMoons)]
    pub fn set_moons(&mut self, data: &[f32]) -> Result<(), JsError> {
        moon::set(self.moons.as_mut(), "DaySky.setMoons", data)
    }
    pub fn stats(&self) -> Vec<u32> {
        let mut stats = self.plan.stats();
        stats.extend([self.samples.get(), self.ephemeris.evaluations]);
        stats
    }
    pub fn body(&self, i: u32) -> Result<Vec<f32>, JsError> {
        match i {
            0 | 1 => self.ephemeris.body(i),
            2 if self.tint_index.is_some() => Ok(crate::sky::angles(day::second_moon())),
            2 => Err(JsError::new(
                "DaySky.body(2): this sky has no second moon. Build it with the second moon, or use 0 or 1.",
            )),
            _ => Err(JsError::new(&format!(
                "DaySky.body({i}) names no body. Use 0 for the Sun, 1 for the Moon or 2 for the second moon."
            ))),
        }
    }
    pub fn tint(&self) -> Result<Vec<f32>, JsError> {
        let i = self.tint_index.ok_or_else(|| {
            JsError::new("DaySky.tint(): this sky has no second moon, so no tint. Build it with the second moon.")
        })?;
        Ok(self.plan.values[i].slot()[..3].to_vec())
    }
    pub fn astronomy(&self) -> Vec<f32> {
        let sky = self.ephemeris.current();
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
    pub fn sample(&self, d: &[f32]) -> Result<Vec<f32>, JsError> {
        Ok(self
            .sample_at(crate::input::direction("DaySky.sample", d)?)
            .to_vec())
    }
    fn sample_at(&self, d: Vec3) -> [f32; 3] {
        self.samples.set(self.samples.get() + 1);
        self.plan.at(self.ray, d.to_array())
    }
    pub fn pixel(&self, x: f32, y: f32) -> Vec<u8> {
        self.samples.set(self.samples.get() + 1);
        encode(self.plan.sample([x + 0.5, y + 0.5, 0.]))
    }
    pub fn ambient(&self) -> Vec<f32> {
        let mut sum = Vec3::ZERO;
        for i in 0..16 {
            let h = (i as f32 + 0.5) / 16.;
            let (s, c) = (i as f32 * 2.399963).sin_cos();
            let r = (1. - h * h).sqrt();
            sum += Vec3::from_array(self.sample_at(Vec3::new(s * r, h, c * r).normalize()));
        }
        (sum / 16.).to_array().to_vec()
    }
}
