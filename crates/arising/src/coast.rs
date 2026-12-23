// West coast, local +Z points towards the June sunset. Distances in metres.
use crate::{
    day::{self, product, Daylight},
    input,
    moon::{self, Moons},
    night,
    noise::noise,
    orbit::{orbit, Orbit},
    ridge,
    sky::{angles, lens_ray, ray_at, Direction},
    Arena, Plan, F, V, VERTEX,
};
use glam::Vec3;
use wasm_bindgen::prelude::*;

const RIDGE: usize = day::SKY_INPUTS;
const OPTICS: usize = RIDGE + 1;
const MOONS: usize = night::END;
const EYE_RIDGE: usize = MOONS + moon::SLOTS;
const WEST: f32 = 301.;
const EXTINCTION: f32 = 0.00032;

pub(crate) fn transmission(a: &Arena, k: F, d: F) -> F {
    a.exp(a.mul(a.f(-1.), a.mul(k, d)))
}
pub(crate) fn through(a: &Arena, far: V, source: V, t: F) -> V {
    a.mix(source, far, t)
}

// Small angular perturbations to the reflected direction give the impression
// of stationary capillary waves without changing the actual plane encounter.
pub(crate) fn reflected(a: &Arena, ray: V, pixel: F) -> V {
    let x = a.x(ray);
    let y = a.y(ray);
    let z = a.z(ray);
    let c = |v| a.f(v);
    let swell = |fx, fy, fz| {
        let u = a.add(a.mul(x, c(fx)), a.mul(z, c(fz)));
        let v = a.mul(y, c(fy));
        let resolved = a.sub(c(1.), a.smooth(c(0.35), c(1.5), a.mul(pixel, c(fy))));
        a.mul(resolved, a.sub(noise(a, u, v), c(0.5)))
    };
    let swell_a = swell(26., 185., 17.);
    let swell_b = swell(-71., 510., 61.);
    let ripple = swell(137., 1040., -90.);
    let slope = a.add(
        a.mul(swell_a, c(0.065)),
        a.add(a.mul(swell_b, c(0.105)), a.mul(ripple, c(0.069))),
    );
    let sideways = a.sub(a.mul(swell_b, c(0.065)), a.mul(swell_a, c(0.045)));
    a.norm(a.vec(a.add(x, sideways), a.abs(a.sub(slope, y)), z))
}

pub(crate) fn ocean(a: &Arena, ray: V, reflected_light: V, daylight: F, tint: [f32; 3]) -> V {
    let c = |x| a.f(x);
    let grazing = a.pow(a.add(c(1.), a.y(ray)), c(5.));
    let fresnel = a.add(c(0.021), a.mul(c(0.979), grazing));
    let deep = a.scale(a.v([0.008, 0.033, 0.053]), a.add(c(0.15), daylight));
    a.mix(deep, product(a, reflected_light, a.v(tint)), fresnel)
}

// Translate directions between the ridge's local +Z and geographic north.
fn world_direction(a: &Arena, ray: V) -> V {
    let (s, c) = WEST.to_radians().sin_cos();
    a.vec(
        a.add(a.mul(a.x(ray), a.f(c)), a.mul(a.z(ray), a.f(s))),
        a.y(ray),
        a.sub(a.mul(a.z(ray), a.f(c)), a.mul(a.x(ray), a.f(s))),
    )
}

pub(crate) fn eye_background(a: &Arena, env: &Daylight, pixel: F, base: usize) -> V {
    let stars = night::sample(a, env.ray, pixel, true);
    let sky = env.moonlight(a, a.plus(env.light, stars));
    let bodies = moon::overlay(a, env.ray, env.light, sky, base);
    let above = a.clamp(
        a.add(a.f(0.5), a.div(a.y(env.ray), pixel)),
        a.f(0.),
        a.f(1.),
    );
    a.mix(env.light, bodies, above)
}

pub(crate) struct Ephemeris {
    key: [f64; 3],
    natural: Orbit,
    manual: Option<Orbit>,
    /// how many times the orbit was worked out afresh
    pub(crate) evaluations: u32,
}

impl Default for Ephemeris {
    fn default() -> Self {
        let key = [Self::DAY, 0., Self::LATITUDE];
        Self {
            key,
            natural: orbit(key[0], key[1], key[2]),
            manual: None,
            evaluations: 0,
        }
    }
}

impl Ephemeris {
    /// The day (days since 2000 as the orbit counts them) and latitude every page opens on.
    pub(crate) const DAY: f64 = 20625.;
    pub(crate) const LATITUDE: f64 = 40.;
    pub(crate) fn current(&self) -> &Orbit {
        self.manual.as_ref().unwrap_or(&self.natural)
    }
    pub(crate) fn body(&self, index: u32) -> Result<Vec<f32>, wasm_bindgen::JsError> {
        let light = self.current();
        match index {
            0 => Ok(angles(light.sun)),
            1 => Ok(angles(light.moon)),
            _ => Err(wasm_bindgen::JsError::new(&format!(
                "body({index}) names no body here. Use 0 for the Sun or 1 for the Moon."
            ))),
        }
    }

    pub(crate) fn light(&mut self, key: [f64; 3], override_sun: Option<[f64; 2]>) -> &Orbit {
        if key != self.key {
            self.natural = orbit(key[0], key[1], key[2]);
            self.evaluations += 1;
            self.key = key;
            self.manual = None;
        }
        let sun = override_sun.map(|[az, alt]| Direction::degrees(az as f32, alt as f32).0);
        if sun != self.manual.as_ref().map(|light| light.sun) {
            self.manual = sun.map(|sun| self.natural.with_sun(sun));
        }
        self.manual.as_ref().unwrap_or(&self.natural)
    }
}

fn appearance(
    a: &Arena,
    direction: ridge::UnitDirection,
    height: F,
    encounter: ridge::Encounter,
    pixel: F,
    eye: bool,
) -> V {
    let ray = direction.0;
    let hit = encounter.0;
    let c = |x| a.f(x);
    let water = a.less(c(0.), hit);
    let land = a.less(hit, c(0.));
    let distance = a.abs(hit);
    let point = encounter.position(a, direction);
    let p = point.0;
    let properties = a.input3(
        if eye { EYE_RIDGE + 1 } else { OPTICS },
        "extinction, land albedo scale, daylight",
    );
    let sky_ray = a.when(water, ray, || reflected(a, ray, pixel));
    let env = Daylight::new(
        a,
        if eye {
            world_direction(a, sky_ray)
        } else {
            sky_ray
        },
    );
    let background = if eye {
        eye_background(a, &env, pixel, MOONS)
    } else {
        env.light
    };
    let sun = a.input3(4, "sun direction");
    let daylight = a.z(properties);
    // Directional Sun at infinity, unshadowed Lambert receiver and a fixed
    // hemisphere fill. The Eye's visibility never modulates illumination.
    let surface = a.when(land, background, || {
        let n = ridge::normal(a, point, height);
        let n = if eye { world_direction(a, n) } else { n };
        let cosine = a.clamp(a.dot(n, sun), c(0.), c(1.));
        let key = a.scale(a.v([1., 0.59, 0.34]), a.mul(cosine, daylight));
        let fill = a.scale(
            a.v([0.22, 0.27, 0.39]),
            a.add(c(0.18), a.mul(c(0.42), daylight)),
        );
        let strata = a.add(a.y(p), a.mul(a.x(p), c(0.18)));
        let seam = noise(a, a.mul(a.x(p), c(0.12)), a.mul(strata, c(0.34)));
        let stone = noise(a, a.mul(a.x(p), c(0.45)), a.mul(strata, c(0.13)));
        let rock = a.scale(
            a.v([0.084, 0.076, 0.089]),
            a.mul(
                a.y(properties),
                a.add(c(0.3), a.add(a.mul(c(0.6), seam), a.mul(c(0.8), stone))),
            ),
        );
        product(a, rock, a.plus(key, fill))
    });
    let far = a.when(water, surface, || {
        ocean(a, ray, background, daylight, [0.40, 0.59, 0.75])
    });
    // Sky misses have zero segment length. For a hit use the diffuse sky
    // (without the solar core) as a constant, diluted in-scattering source.
    let source = a.scale(env.air, c(0.24));
    let t = transmission(a, a.x(properties), distance);
    env.expose(a, through(a, far, source, t))
}

// Each channel is a whole signed encounter. Keep the two subpixel rays
// separate until both have been shaded. No filtering of depths or owners.
const PAIR: &str = "
const offset = vec2f(0.25,0.25);
";
const TRACE: &str = "
fn trace(p:vec4f)->vec2f {
 return vec2f(evaluate(vec3f(p.xy-offset,0.)).x,evaluate(vec3f(p.xy+offset,0.)).x);
}";
const VISIBILITY: &str = "
@fragment fn fs(@builtin(position) p:vec4f)->@location(0) vec2f {return trace(p);}";
const SHADE: &str = "
@fragment fn fs(@builtin(position) p:vec4f)->@location(0) vec4f {
 let hits=fetch(vec2i(p.xy));
 let left=evaluate(vec3f(p.xy-offset,hits.x));
 let right=evaluate(vec3f(p.xy+offset,hits.y));
 return vec4f(display((left+right)*0.5),1.);
}";
const LOAD: &str = "
@group(0) @binding(1) var saved:texture_2d<f32>;
fn fetch(p:vec2i)->vec2f{return textureLoad(saved,p,0).xy;}";
const DIRECT: &str = "fn fetch(p:vec2i)->vec2f{return vec2f(0.);}";

#[wasm_bindgen]
pub struct Coast {
    geometry: Plan,
    image: Plan,
    retained: bool,
    eye: bool,
    ephemeris: Ephemeris,
    moons: Moons,
    k: f32,
}

#[wasm_bindgen]
impl Coast {
    #[wasm_bindgen(constructor)]
    pub fn new(retained: bool) -> Self {
        Self::build(retained, false)
    }
    pub fn eye(retained: bool) -> Self {
        Self::build(retained, true)
    }
    #[wasm_bindgen(js_name=setMoons)]
    pub fn set_moons(&mut self, records: &[f32]) -> Result<(), wasm_bindgen::JsError> {
        moon::set(
            self.eye.then_some(&mut self.moons),
            "Coast.setMoons",
            records,
        )
    }
    pub fn body(&self, index: u32) -> Result<Vec<f32>, wasm_bindgen::JsError> {
        self.ephemeris.body(index)
    }
    fn build(retained: bool, eye: bool) -> Self {
        let a = Arena::default();
        let (ray, pixel) = if eye {
            let v = lens_ray(&a);
            (a.norm(v), a.div(a.f(1.), a.sqrt(a.dot(v, v))))
        } else {
            (ray_at(&a), a.input(6, "pixel angular width"))
        };
        let ray = ridge::UnitDirection(ray);
        let height = a.input(if eye { EYE_RIDGE } else { RIDGE }, "ridge height");
        let d = ridge::encounter(&a, ray, height);
        let geometry = a.compile(a.vec(d.0, a.f(0.), a.f(0.)));
        let hit = if retained {
            ridge::Encounter(a.z(a.point()))
        } else {
            d
        };
        let image = a.compile(appearance(&a, ray, height, hit, pixel, eye));
        Self {
            geometry,
            image,
            retained,
            eye,
            ephemeris: Ephemeris::default(),
            moons: Moons::default(),
            k: 0.,
        }
    }
    pub fn code(&self) -> String {
        let fetch = if self.retained { LOAD } else { DIRECT };
        format!(
            "{VERTEX}{}{PAIR}{fetch}{}{SHADE}",
            day::DISPLAY,
            self.image.function()
        )
    }
    #[wasm_bindgen(js_name=hitsCode)]
    pub fn hits_code(&self) -> String {
        format!(
            "{VERTEX}{PAIR}{}{TRACE}{VISIBILITY}",
            self.geometry.function()
        )
    }
    #[wasm_bindgen(js_name=coverageCode)]
    pub fn coverage_code(&self) -> String {
        let (source, read) = if self.retained {
            (LOAD.to_owned(), "fetch(vec2i(p.xy))")
        } else {
            (self.geometry.function() + TRACE, "trace(p)")
        };
        format!(
            "{VERTEX}{PAIR}{source}
        @fragment fn fs(@builtin(position) p:vec4f)->@location(0) vec4f {{
            let d={read};
            return vec4f(0.5+0.5*sign(d),0.,1.);
        }}"
        )
    }
    // Independent demand without an astronomy update, material or display.
    pub fn locate(&mut self, camera: &[f32], x: f32, y: f32) -> Result<f32, wasm_bindgen::JsError> {
        let [w, h, yaw, pitch, fov, height, ref settings @ ..] = *camera else {
            return Err(input::length(
                "Coast.locate",
                if self.eye { "7" } else { "6" },
                camera.len(),
            ));
        };
        let mut rows = [[0.; 4]; EYE_RIDGE + 1];
        input::check(
            "Coast.locate",
            camera,
            &[
                "width",
                "height",
                "yaw",
                "pitch",
                input::lens(self.eye),
                "ridge",
                "projection",
            ],
        )?;
        let (view, ridge_slot) = match settings {
            [mode] if self.eye => (
                input::view(true, [w, h, yaw - WEST, pitch, fov, *mode].map(f64::from)),
                EYE_RIDGE,
            ),
            [] if !self.eye => (
                input::view(false, [w, h, yaw, pitch, fov, 0.].map(f64::from)),
                RIDGE,
            ),
            _ => {
                return Err(input::length(
                    "Coast.locate",
                    if self.eye { "7" } else { "6" },
                    camera.len(),
                ))
            }
        };
        rows[..4].copy_from_slice(&view.camera());
        rows[ridge_slot][0] = height;
        self.geometry.update(&rows);
        Ok(self.hit(x, y))
    }
    pub fn observe(&mut self, values: &[f64]) -> Result<Vec<f32>, wasm_bindgen::JsError> {
        let [w, h, yaw, pitch, fov, hour, ridge, haze, tint, ref settings @ ..] = *values else {
            return Err(input::length(
                "Coast.observe",
                if self.eye { "12 or 14" } else { "9" },
                values.len(),
            ));
        };
        let (mode, days, latitude, sun) = match settings {
            &[mode, days, latitude, bearing, elevation] if self.eye => {
                (mode, days, latitude, Some([bearing, elevation]))
            }
            &[mode, days, latitude] if self.eye => (mode, days, latitude, None),
            [] if !self.eye => (0., Ephemeris::DAY, Ephemeris::LATITUDE, None),
            _ => {
                return Err(input::length(
                    "Coast.observe",
                    if self.eye { "12 or 14" } else { "9" },
                    values.len(),
                ))
            }
        };
        input::check(
            "Coast.observe",
            values,
            &[
                "width",
                "height",
                "yaw",
                "pitch",
                input::lens(self.eye),
                "hour",
                "ridge",
                "haze",
                "tint",
                "projection",
                "days",
                "latitude",
            ],
        )?;
        if let Some(angles) = sun {
            input::sun("Coast.observe", &angles)?;
        }
        let yaw = if self.eye { yaw - f64::from(WEST) } else { yaw };
        let view = input::view(self.eye, [w, h, yaw.rem_euclid(360.), pitch, fov, mode]);
        let light = self.ephemeris.light([days, hour, latitude], sun);
        let mut sun = light.sun;
        let mut rows = [[0.; 4]; EYE_RIDGE + 2];
        let ridge_slot = if self.eye {
            rows[..day::INPUTS].copy_from_slice(&day::inputs(view.camera(), light, view.edge()));
            rows[night::BASE..MOONS].copy_from_slice(&night::inputs(light, 23., 1.));
            rows[MOONS..EYE_RIDGE].copy_from_slice(self.moons.bindings(view.edge(), sun));
            EYE_RIDGE
        } else {
            sun = glam::Quat::from_rotation_y(-WEST.to_radians()) * sun;
            rows[..RIDGE].copy_from_slice(&day::sky_inputs(
                view.camera(),
                sun,
                light.sun_core,
                view.edge(),
            ));
            RIDGE
        };
        rows[ridge_slot][0] = ridge as f32;
        self.k = haze as f32 * EXTINCTION;
        rows[ridge_slot + 1] = [self.k, tint as f32, ((sun.y + 0.12) * 4.).clamp(0., 1.), 0.];
        self.geometry.update(&rows);
        self.image.update(&rows);
        Ok(self.image.uniforms().to_vec())
    }
    pub fn hits(&self) -> Vec<f32> {
        self.geometry.uniforms().to_vec()
    }
    pub fn stats(&self) -> Vec<u32> {
        [self.geometry.stats(), self.image.stats()].concat()
    }
    pub fn hit(&self, x: f32, y: f32) -> f32 {
        self.geometry.sample([x, y, 0.])[0]
    }
    pub fn probe(&self, x: f32, y: f32) -> Vec<f32> {
        let (x, y) = (x.floor() + 0.5, y.floor() + 0.5);
        let d = self.hit(x, y);
        let mut light = Vec3::ZERO;
        for offset in [-0.25, 0.25] {
            let (u, v) = (x + offset, y + offset);
            light += Vec3::from(self.image.texel([u, v, self.hit(u, v)])) * 0.5;
        }
        let mut answer = vec![d, (-self.k * d.abs()).exp()];
        answer.extend(crate::encode(light.to_array()).into_iter().map(f32::from));
        answer
    }
}

fn fixture() -> Plan {
    let a = Arena::default();
    let index = a.floor(a.x(a.point()));
    let hit = ridge::fixture(&a, index);
    let k = a.input(0, "extinction");
    let t = transmission(&a, k, index);
    let black = through(&a, a.v([0.; 3]), a.v([1.; 3]), t);
    a.compile(a.vec(a.div(a.add(a.f(32.), a.x(hit)), a.f(255.)), t, a.x(black)))
}
#[wasm_bindgen]
pub fn fixture_code() -> String {
    format!(
        "{VERTEX}fn display(rgb:vec3f)->vec3f{{return rgb;}}{}",
        fixture().wgsl()
    )
}
#[wasm_bindgen]
pub fn fixture_samples() -> Vec<f32> {
    let mut plan = fixture();
    plan.update(&[[0.4, 0., 0., 0.]]);
    (0..6)
        .flat_map(|x| plan.sample([x as f32 + 0.5, 0.5, 0.]))
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn segments_compose() {
        let a = Arena::default();
        let k = a.x(a.point());
        let d = a.y(a.point());
        let apply = |l, d| through(&a, l, a.v([0.12, 0.32, 0.73]), transmission(&a, k, d));
        let black = a.v([0.; 3]);
        let whole = a.compile(apply(black, d));
        let half = a.mul(d, a.f(0.5));
        let split = a.compile(apply(apply(black, half), half));
        for pair in [
            [0., 30., 0.],
            [0.2, 0., 0.],
            [0.1, 1., 0.],
            [0.1, 10., 0.],
            [0.1, 1e8, 0.],
        ] {
            let rgb = whole.sample(pair);
            let expected = 0.73 * (1. - (-pair[0] * pair[1]).exp());
            assert!((rgb[2] - expected).abs() < 1e-6);
            assert!((rgb[2] - split.sample(pair)[2]).abs() < 1e-6);
        }
    }
}
