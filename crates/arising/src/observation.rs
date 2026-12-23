use crate::{
    coast::Ephemeris,
    day, encode, input, moon, night,
    sky::{lens_ray, View},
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
    ephemeris: Ephemeris,
    moons: moon::Moons,
    samples: std::cell::Cell<u32>,
}
#[wasm_bindgen]
impl DaySky {
    #[wasm_bindgen(constructor)]
    pub fn new(second: bool, daylight: bool) -> Self {
        let a = Arena::default();
        let lens = lens_ray(&a);
        let ray = a.norm(lens);
        let night = |d| {
            if daylight {
                return a.v([0.; 3]);
            }
            night::sample(&a, d, a.div(a.f(1.), a.sqrt(a.dot(lens, lens))), false)
        };
        let (light, tint) = day::compose(&a, ray, night, second, MOONS);
        let plan = a.compile(light);
        let tint_index = tint.map(|v| plan.original_ids.binary_search(&v.0).unwrap());
        Self {
            view: View::new(1., 1., 0., 0.),
            ray,
            rays: a.compile(ray),
            plan,
            tint_index,
            ephemeris: Ephemeris::default(),
            moons: moon::Moons::default(),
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
    /// Observe: `[width, height, yaw, pitch, focal, lens index, days, hour, latitude, brightness, seed]`, the focal length
    /// in pixels; a sun bearing and elevation may follow.
    pub fn observe(&mut self, args: &[f64]) -> Result<Vec<f32>, JsError> {
        const OP: &str = "DaySky.observe";
        let &[w, h, yaw, pitch, focal, mode, days, hour, lat, brightness, seed, ref sun @ ..] =
            args
        else {
            return Err(input::length(OP, "11 or 13", args.len()));
        };
        let sun = match *sun {
            [] => None,
            [bearing, elevation] => Some([bearing, elevation]),
            _ => return Err(input::length(OP, "11 or 13", args.len())),
        };
        input::check(
            OP,
            args,
            &[
                "width",
                "height",
                "yaw",
                "pitch",
                "focal",
                "projection",
                "days",
                "hour",
                "latitude",
                "brightness",
                "seed",
                "sun bearing",
                "sun elevation",
            ],
        )?;
        self.view = input::view([w, h, yaw, pitch, focal, mode]);
        let light = self.ephemeris.light([days, hour, lat], sun);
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
        inputs[MOONS..].copy_from_slice(self.moons.bindings(self.view.edge(), light.sun));
        self.plan.update(&inputs);
        Ok(self.plan.uniforms().to_vec())
    }
    #[wasm_bindgen(js_name=setMoons)]
    pub fn set_moons(&mut self, data: &[f32]) -> Result<(), JsError> {
        moon::set(&mut self.moons, "DaySky.setMoons", data)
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

#[cfg(test)]
mod tests {
    use super::*;
    use crate::sky::Direction;

    const FOCAL: f64 = 779.422_863_4;
    /// A view at a yaw and pitch, with the Sun due north at an elevation.
    fn look(sky: &mut DaySky, [w, h]: [f64; 2], [yaw, pitch]: [f64; 2], sun: f64) -> Vec<f32> {
        sky.observe(&[
            w, h, yaw, pitch, FOCAL, 0., 20625., 12., 40., 1., 23., 0., sun,
        ])
        .unwrap()
    }

    #[test]
    fn moon_support_and_order_survive_record_edits() {
        let mut sky = DaySky::new(false, false);
        let observer = |sky: &mut DaySky| look(sky, [1400., 900.], [0., 10.], -6.);
        let at = |elevation| Direction::degrees(-6., elevation).0;
        let (upper, lower, outside) = (at(23.), at(19.65), at(18.5));
        let shader = sky.code();
        let initial = observer(&mut sky);
        let bare = sky.sample_at(outside);
        let a = [-6., 23., 3.5, 1., 0.82, 0.58, -1.];
        let b = [-6., 23., 3.5, 0.58, 0.76, 1., -1.];

        sky.set_moons(&a).unwrap();
        assert_eq!(observer(&mut sky).len(), initial.len());
        assert_eq!(sky.sample_at(outside), bare);
        let crescent = encode(sky.sample_at(lower));
        assert!(crescent[0] > crescent[2] && crescent[0] > 215);
        assert!(encode(sky.sample_at(upper))[0] < 50);

        sky.set_moons(&b).unwrap();
        observer(&mut sky);
        let top = sky.sample_at(lower);
        sky.set_moons(&[a, b].concat()).unwrap();
        observer(&mut sky);
        assert_eq!(sky.sample_at(lower), top);

        for count in 3..=8 {
            sky.set_moons(&b.repeat(count)).unwrap();
            assert_eq!(observer(&mut sky).len(), initial.len());
            assert_eq!(sky.sample_at(lower), top);
        }
        assert!(sky.moons.replace(&a.repeat(9)).is_err());
        observer(&mut sky);
        assert_eq!(sky.sample_at(lower), top);
        assert_eq!(sky.code(), shader);
    }

    #[test]
    fn north_then_east() {
        let mut sky = DaySky::new(false, false);
        look(&mut sky, [513., 513.], [0., 0.], 0.);
        assert_eq!(sky.direction(256.5, 256.5), [0., 0., 1.]);
        let initial = sky.sample_at(Vec3::Z);
        look(&mut sky, [513., 513.], [90., 0.], 0.);
        let ray = Vec3::from_slice(&sky.direction(256.5, 256.5));
        assert!((ray - Vec3::X).length() < 1e-6);
        assert!(sky.sample_at(ray)[0] < initial[0]);
        assert_eq!(sky.sample_at(Vec3::Z), initial);
    }
}
