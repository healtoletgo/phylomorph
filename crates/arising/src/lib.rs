mod coast;
mod day;
mod example;
mod expr;
mod filtered;
mod grass;
mod input;
mod lower;
mod moon;
mod mountains;
mod night;
mod noise;
mod observation;
mod orbit;
mod radial;
mod ridge;
mod scalar;
mod sky;
mod waves;
mod wind;
use day::{Daylight, DISPLAY, SKY_INPUTS};
pub use expr::*;
use glam::Vec3;
use sky::*;
use wasm_bindgen::prelude::*;

const VERTEX: &str = r#"
@vertex fn vs(@builtin(vertex_index) i:u32) -> @builtin(position) vec4f {
    let xy = array(vec2f(-1,-1),vec2f(3,-1),vec2f(-1,3));
    return vec4f(xy[i],0,1);
}
"#;
fn encode(light: [f32; 3]) -> Vec<u8> {
    day::display(light)
        .map(|v| (v * 255.).round() as u8)
        .to_vec()
}

#[cfg(target_arch = "wasm32")]
#[wasm_bindgen]
extern "C" {
    /// host.js keeps the text; its failure bar shows it instead of "unreachable".
    #[wasm_bindgen(js_namespace = window, js_name = arisingPanic)]
    fn arising_panic(text: &str);
}

/// A panic is a trap the page sees only as "unreachable"; hand it the panic's own words.
#[cfg(target_arch = "wasm32")]
#[wasm_bindgen(start)]
fn install_panic_hook() {
    std::panic::set_hook(Box::new(|info| arising_panic(&info.to_string())));
}

#[wasm_bindgen]
pub struct Sky {
    view: View,
    sun: Vec3,
    plan: Plan,
    ray: V,
    rays: Plan,
    calls: std::cell::Cell<u32>,
    eye: bool,
    moons: Option<moon::Moons>,
}
impl Default for Sky {
    fn default() -> Self {
        Self::new()
    }
}
impl Sky {
    fn build(moons: Option<moon::Moons>, eye: bool) -> Self {
        let a = Arena::default();
        let ray = if eye {
            a.norm(lens_ray(&a))
        } else {
            ray_at(&a)
        };
        let s = Daylight::new(&a, ray);
        let light = if moons.is_some() {
            moon::compose(&a, &s)
        } else {
            s.light
        };
        Self {
            view: View::new(1., 1., 0., 0.),
            sun: Vec3::Z,
            plan: a.compile(s.finish(&a, light)),
            ray: s.ray,
            rays: a.compile(s.ray),
            calls: Default::default(),
            eye,
            moons,
        }
    }
}
#[wasm_bindgen]
impl Sky {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Self {
        Self::build(None, false)
    }
    pub fn moons() -> Self {
        Self::build(Some(moon::Moons::default()), false)
    }
    pub fn eye() -> Self {
        Self::build(Some(moon::Moons::default()), true)
    }
    #[wasm_bindgen(js_name=setMoons)]
    pub fn set_moons(&mut self, data: &[f32]) -> Result<(), JsError> {
        moon::set(self.moons.as_mut(), "Sky.setMoons", data)
    }
    pub fn bearing(&self, bearing: f32, elevation: f32) -> Result<Vec<f32>, JsError> {
        input::check(
            "Sky.bearing",
            &[bearing, elevation],
            &["bearing", "elevation angle"],
        )?;
        Ok(Direction::degrees(bearing, elevation).0.to_array().to_vec())
    }
    pub fn angles(&self, x: f32, y: f32) -> Vec<f32> {
        angles(Vec3::from_array(self.rays.sample([x, y, 0.])))
    }
    /// Observe: `[width, height, yaw, pitch, sun elevation]`; an eye takes
    /// `[width, height, yaw, pitch, focal, projection]` and may add a sun bearing and elevation.
    pub fn observe(&mut self, args: &[f64]) -> Result<Vec<f32>, JsError> {
        const OP: &str = "Sky.observe";
        let base = if self.eye { 6 } else { 5 };
        if args.len() != base && !(self.eye && args.len() == base + 2) {
            return Err(input::length(
                OP,
                if self.eye { "6 or 8" } else { "5" },
                args.len(),
            ));
        }
        let fields = if self.eye {
            [
                "width",
                "height",
                "yaw",
                "pitch",
                "focal",
                "projection",
                "sun bearing",
                "sun elevation",
            ]
        } else {
            [
                "width",
                "height",
                "yaw",
                "pitch",
                "sun elevation",
                "",
                "",
                "",
            ]
        };
        input::check(OP, args, &fields)?;
        if !self.eye {
            let view = View::new(
                args[0] as f32,
                args[1] as f32,
                args[2] as f32,
                args[3] as f32,
            );
            return Ok(self.observe_view(view, Direction::degrees(0., args[4] as f32).0));
        }
        let view = input::view(true, [args[0], args[1], args[2], args[3], args[4], args[5]]);
        let sun = (args.len() == 8).then(|| Direction::degrees(args[6] as f32, args[7] as f32).0);
        Ok(self.observe_view(view, sun.unwrap_or(Vec3::Z)))
    }
    fn observe_view(&mut self, view: View, sun: Vec3) -> Vec<f32> {
        self.view = view;
        self.sun = sun;
        let (_, core) = orbit::solar_shape(self.sun.y);
        let inputs = day::sky_inputs(self.view.camera(), self.sun, core, self.view.edge());
        self.rays.update(&inputs);
        if let Some(moons) = &mut self.moons {
            let mut combined = [[0.; 4]; moon::INPUTS];
            combined[..SKY_INPUTS].copy_from_slice(&inputs);
            combined[SKY_INPUTS..].copy_from_slice(moons.bindings(self.view.edge(), self.sun));
            self.plan.update(&combined);
        } else {
            self.plan.update(&inputs);
        }
        self.plan.uniforms().to_vec()
    }
    pub fn code(&self) -> String {
        format!("{VERTEX}{DISPLAY}{}", self.plan.wgsl())
    }
    pub fn dump(&self) -> String {
        self.plan.dump()
    }
    pub fn stats(&self) -> Vec<u32> {
        let mut stats = self.plan.stats();
        stats.push(self.calls.get());
        stats
    }
    pub fn pixel(&self, x: f32, y: f32) -> Vec<u8> {
        self.calls.set(self.calls.get() + 1);
        encode(self.plan.sample([x + 0.5, y + 0.5, 0.]))
    }
    pub fn direction(&self, x: f32, y: f32) -> Vec<f32> {
        self.calls.set(self.calls.get() + 1);
        self.rays.sample([x, y, 0.]).to_vec()
    }
    pub fn sample(&self, d: &[f32]) -> Result<Vec<f32>, JsError> {
        Ok(self
            .sample_at(crate::input::direction("Sky.sample", d)?)
            .to_vec())
    }
    fn sample_at(&self, d: Vec3) -> [f32; 3] {
        self.calls.set(self.calls.get() + 1);
        self.plan.at(self.ray, d.to_array())
    }
    pub fn colour(&self, d: &[f32]) -> Result<Vec<u8>, JsError> {
        Ok(encode(
            self.sample_at(crate::input::direction("Sky.colour", d)?),
        ))
    }
    pub fn project(&self, d: &[f32]) -> Result<Vec<f32>, JsError> {
        Ok(self
            .view
            .project(crate::input::direction("Sky.project", d)?))
    }
    pub fn elevation(&self, y: f32) -> f32 {
        self.view.drag_elevation(y)
    }
    pub fn turn(&self, dx: f32) -> f32 {
        self.view.turn(dx)
    }
    pub fn sun(&self) -> Vec<f32> {
        self.view.project(self.sun)
    }
}
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn moon_support_and_order_survive_record_edits() {
        let mut sky = Sky::moons();
        let observer = |sky: &mut Sky| sky.observe(&[1400., 900., 0., 10., -6.]).unwrap();
        let upper = sky.bearing(-6., 23.).unwrap();
        let lower = sky.bearing(-6., 19.65).unwrap();
        let outside = sky.bearing(-6., 18.5).unwrap();
        let shader = sky.code();
        let initial = observer(&mut sky);
        let bare = sky.sample(&outside).unwrap();
        let a = [-6., 23., 3.5, 1., 0.82, 0.58, -1.];
        let b = [-6., 23., 3.5, 0.58, 0.76, 1., -1.];

        sky.set_moons(&a).unwrap();
        assert_eq!(observer(&mut sky).len(), initial.len());
        assert_eq!(sky.sample(&outside).unwrap(), bare);
        let crescent = sky.colour(&lower).unwrap();
        assert!(crescent[0] > crescent[2] && crescent[0] > 215);
        assert!(sky.colour(&upper).unwrap()[0] < 50);

        sky.set_moons(&b).unwrap();
        observer(&mut sky);
        let top = sky.sample(&lower).unwrap();
        sky.set_moons(&[a, b].concat()).unwrap();
        observer(&mut sky);
        assert_eq!(sky.sample(&lower).unwrap(), top);

        for count in 3..=8 {
            sky.set_moons(&b.repeat(count)).unwrap();
            assert_eq!(observer(&mut sky).len(), initial.len());
            assert_eq!(sky.sample(&lower).unwrap(), top);
        }
        assert!(sky.moons.as_mut().unwrap().replace(&a.repeat(9)).is_err());
        observer(&mut sky);
        assert_eq!(sky.sample(&lower).unwrap(), top);
        assert_eq!(sky.code(), shader);

        let [x, y] = sky.project(&upper).unwrap().try_into().unwrap();
        let [bearing, elevation] = sky.angles(x, y).try_into().unwrap();
        assert!((bearing + 6.).abs() < 1e-4 && (elevation - 23.).abs() < 1e-4);
    }

    #[test]
    fn same_sun_from_dawn_to_day_across_all_three_studies() {
        let mut first = Sky::new();
        let mut moons = Sky::moons();
        let mut day = observation::DaySky::new(false, false, false);
        // Turn to the rising Sun. The manual studies keep it at bearing zero.
        for hour in [4.3, 4.5, 4.6, 4.7, 5., 6., 7.] {
            let sun = orbit::orbit(20625., hour, 40.).sun;
            let yaw = sun.x.atan2(sun.z).to_degrees();
            let elevation = sun.y.atan2(sun.x.hypot(sun.z)).to_degrees();
            first
                .observe(&[513., 513., 0., elevation.into(), elevation.into()])
                .unwrap();
            moons
                .observe(&[513., 513., 0., elevation.into(), elevation.into()])
                .unwrap();
            day.observe(&[
                513.,
                513.,
                yaw.into(),
                elevation.into(),
                60.,
                20625.,
                hour,
                40.,
                1.,
                23.,
            ])
            .unwrap();
            // Include disc, halo, and horizon on both sides of sunrise.
            for offset in -42..=42 {
                for (x, y) in [(256 + offset, 256), (256, 256 + offset)] {
                    let (x, y) = (x as f32, y as f32);
                    let expected = first.pixel(x, y);
                    assert_eq!(expected, moons.pixel(x, y));
                    let actual = day.pixel(x, y);
                    assert!(
                        expected
                            .iter()
                            .zip(&actual)
                            .all(|(a, b)| a.abs_diff(*b) <= 1),
                        "{hour} ({x},{y}): {expected:?} vs {actual:?}"
                    );
                }
            }
        }
    }

    #[test]
    fn north_then_east() {
        let mut sky = Sky::new();
        let mut pinned = vec![];
        let mut initial = vec![];
        for yaw in [0., 90.] {
            sky.observe(&[513., 513., yaw, 0., 0.]).unwrap();
            let ray = sky.direction(256.5, 256.5);
            if yaw == 0. {
                assert_eq!(ray, [0., 0., 1.]);
                pinned = ray;
                initial = sky.sample(&pinned).unwrap();
            } else {
                assert!((Vec3::from_slice(&ray) - Vec3::X).length() < 1e-6);
                assert!(sky.sample(&ray).unwrap()[0] < initial[0]);
                assert!(sky.project(&pinned).unwrap().is_empty());
            }
            assert_eq!(sky.sample(&pinned).unwrap(), initial);
        }
        assert!(!sky.rays.dump().contains("sun direction"));
        assert!(sky.rays.stats()[3] < sky.stats()[3]);
        println!("{}", sky.dump());
    }
}
