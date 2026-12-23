// The shared sky uses the authored palette and light response of Bedrock c3f410f:
// skyAt in bedrock.wgsl, airDisp in scripts/bedrock-sky.ts, and airOf in src/bedrock/air.ts.
// The display-space gradient comes from Landfall's sky/gradient.glsl. All directional
// colour below is built with the same expressions that run in the scalar evaluator.
use crate::expr::{Arena, F, V};
use crate::orbit::Orbit;
use crate::sky::disc_distance;
use glam::Vec3;

pub const COVER: f32 = 0.112;
pub const GLOOM: f32 = 0.21;
const HAZE_BOTTOM: f32 = -0.05;
const SUN: usize = 4;
const SUN_SHAPE: usize = 5;
const PIXEL: usize = 6;
const MOON: usize = 7;
const MOON_SHAPE: usize = 8;
const SECOND: usize = 9;
const SECOND_SHAPE: usize = 10;
const COOL_TINT: [f32; 3] = [0.58, 0.76, 1.];
const WARM_TINT: [f32; 3] = [1., 0.47, 0.21];
pub const INPUTS: usize = SECOND_SHAPE + 1;
const SKY_INPUTS: usize = PIXEL + 1;

pub fn second_moon() -> Vec3 {
    crate::sky::Direction::degrees(208., 27.).0
}

fn sky_inputs(camera: [[f32; 4]; 4], sun: Vec3, core: f32, edge: f32) -> [[f32; 4]; SKY_INPUTS] {
    let mut rows = [[0.; 4]; SKY_INPUTS];
    rows[..SUN].copy_from_slice(&camera);
    rows[SUN] = sun.extend(0.).to_array();
    rows[SUN_SHAPE][0] = core;
    rows[PIXEL][0] = 2. * edge;
    rows
}

pub fn inputs(camera: [[f32; 4]; 4], orbit: &Orbit, edge: f32) -> [[f32; 4]; INPUTS] {
    let second = second_moon();
    let mut rows = [[0.; 4]; INPUTS];
    rows[..SKY_INPUTS].copy_from_slice(&sky_inputs(camera, orbit.sun, orbit.sun_core, edge));
    rows[MOON..].copy_from_slice(&[
        orbit.moon.extend(0.).to_array(),
        // Eclipse dims the whole face. The horizon clips individual rays below.
        [orbit.moon_radius, 1. - orbit.eclipse, orbit.phase, 0.],
        second.extend(0.).to_array(),
        [
            2_f32.to_radians(),
            1.,
            (1. - orbit.sun.dot(second)) * 0.5,
            0.,
        ],
    ]);
    rows
}

// Every study starts with the same sunlight and atmosphere. Insert the other
// bodies before applying horizon coverage and exposure once to the whole view.
pub struct Daylight {
    pub ray: V,
    pub light: V,
    pub air: V,
    sun: V,
    day: F,
    sunset: F,
    darkness: F,
}
impl Daylight {
    pub fn new(a: &Arena, ray: V) -> Self {
        let sun = a.input3(SUN, "sun direction");
        let sun_height = a.y(sun);
        let day = smooth(a, -0.17, 0.14, sun_height);
        let sunset = smooth(a, 0.35, 0.02, a.abs(sun_height));
        let darkness = inverse(a, day);
        let air = map(a, gradient(a, ray, sun, day, sunset), |x| decode(a, x));
        let light = solar(a, ray, sun, sunset, air);
        Self {
            ray,
            light,
            air,
            sun,
            day,
            sunset,
            darkness,
        }
    }

    pub fn moonlight(&self, a: &Arena, behind: V) -> V {
        lunar(
            a,
            self.ray,
            self.sun,
            self.darkness,
            behind,
            a.input3(MOON, "moon direction"),
            a.input3(MOON_SHAPE, "moon radius, visibility and phase"),
            a.v([1.; 3]),
        )
    }
    pub fn finish(&self, a: &Arena, light: V) -> V {
        let Self { ray, .. } = *self;
        // The Sun fades through the haze with the sky. Only the added
        // bodies and stars need a geometric horizon.
        let light = if light == self.light {
            light
        } else {
            let pixel = a.input(PIXEL, "pixel angular width");
            let above = unit(a, a.add(a.f(0.5), a.div(a.y(ray), pixel)));
            a.mix(self.light, light, above)
        };
        self.expose(a, light)
    }

    pub fn expose(&self, a: &Arena, light: V) -> V {
        let (day, darkness) = (self.day, self.darkness);
        // Bedrock sRGB-encodes and decodes the sky shoulder before adding glow.
        // Those inverse operations cancel, so the shoulder stays in linear light.
        let shoulder = map(a, light, |x| {
            let excess = positive(a, a.sub(x, a.f(0.8)));
            a.add(
                a.clamp(x, a.f(0.), a.f(0.8)),
                a.div(a.mul(a.f(0.2), excess), a.add(a.f(0.2), excess)),
            )
        });
        let open = a.mul(a.f(0.7 + 0.3 * (1. - COVER)), darkness);
        let glow = a.scale(a.v([0.09, 0.135, 0.22]), a.mul(a.f(0.014), open));
        a.scale(
            a.plus(shoulder, glow),
            a.sub(a.f(1.4), a.mul(a.f(0.4), day)),
        )
    }
}

pub fn compose(
    a: &Arena,
    ray: V,
    night: impl FnOnce(V) -> V,
    second: bool,
    moons: usize,
) -> (V, Option<V>) {
    let sky = Daylight::new(a, ray);
    let Daylight {
        sun,
        sunset,
        darkness,
        ..
    } = sky;
    let light = a.plus(sky.light, night(ray));
    let light = sky.moonlight(a, light);
    let second_tint = second.then(|| a.mix(a.v(COOL_TINT), a.v(WARM_TINT), sunset));
    let light = if let Some(tint) = second_tint {
        lunar(
            a,
            ray,
            sun,
            darkness,
            light,
            a.input3(SECOND, "second moon direction"),
            a.input3(SECOND_SHAPE, "second moon radius, visibility and phase"),
            tint,
        )
    } else {
        light
    };
    let light = crate::moon::overlay(a, ray, sky.light, light, moons);
    (sky.finish(a, light), second_tint)
}

fn gradient(a: &Arena, ray: V, sun: V, day: F, sunset: F) -> V {
    let height = a.y(ray);
    let sun_height = a.y(sun);
    let el = a.asin(height);
    let h = unit(a, a.mul(positive(a, el), a.f(2. / std::f32::consts::PI)));
    let zenith = a.mix(a.v([0.010, 0.018, 0.048]), a.v([0.10, 0.34, 0.74]), day);
    let horizon = a.mix(a.v([0.045, 0.065, 0.115]), a.v([0.66, 0.83, 0.96]), day);
    let base = a.mix(
        horizon,
        zenith,
        inverse(a, a.exp(a.mul(a.f(-2.6), positive(a, el)))),
    );
    let horizontal = |v| a.norm(a.plus(a.vec(a.x(v), a.f(0.), a.z(v)), a.v([1e-5; 3])));
    let toward = a.clamp(a.dot(horizontal(ray), horizontal(sun)), a.f(-1.), a.f(1.));
    let warmth = a.mul(
        smooth(a, 0.25, 0.03, sun_height),
        smooth(a, -0.16, -0.05, sun_height),
    );
    let warmed = a.when(a.less(a.f(0.001), warmth), base, || {
        let side = a.add(a.f(0.22), a.mul(a.f(0.78), smooth(a, -0.55, 0.85, toward)));
        let band_top = a.sub(
            a.add(
                a.f(0.22),
                a.mul(a.f(0.30), smooth(a, 0.10, -0.03, sun_height)),
            ),
            a.mul(a.f(0.34), smooth(a, -0.05, -0.15, sun_height)),
        );
        let y = a.div(h, a.add(a.f(0.05), positive(a, a.sub(band_top, a.f(0.05)))));
        let orange = a.v([1., 0.58, 0.22]);
        let warm = a.mix(
            a.mix(a.v([1., 0.36, 0.14]), orange, unit(a, a.div(y, a.f(0.35)))),
            a.v([1., 0.86, 0.50]),
            unit(a, a.div(a.sub(y, a.f(0.35)), a.f(0.65))),
        );
        let warm = a.mix(
            warm,
            product(a, warm, a.v([1., 0.72, 0.55])),
            a.mul(a.f(0.6), smooth(a, 0.03, -0.08, sun_height)),
        );
        let warm = a.mix(
            a.mix(warm, a.v([0.95, 0.62, 0.62]), a.f(0.5)),
            warm,
            smooth(a, -0.3, 0.6, toward),
        );
        let wedge = a.mul(a.mul(inverse(a, smooth(a, 0.45, 1., y)), side), warmth);
        let base = a.mix(base, warm, a.mul(a.f(0.85), wedge));
        let band = a.mul(
            a.mul(smooth(a, 0.6, 1.05, y), inverse(a, smooth(a, 1.3, 2., y))),
            warmth,
        );
        a.mix(
            base,
            a.v([0.60, 0.42, 0.62]),
            a.mul(band, a.add(a.f(0.12), a.mul(a.f(0.18), side))),
        )
    });
    let twilight = a.mul(
        smooth(a, 0.04, -0.01, sun_height),
        smooth(a, -0.14, -0.06, sun_height),
    );
    let amount = a.mul(twilight, smooth(a, 0.45, -0.55, toward));
    let twilit = a.when(a.less(a.f(0.001), amount), warmed, || {
        let edge = a.mul(
            positive(a, a.sub(a.f(0.), sun_height)),
            positive(a, a.sub(a.f(0.), toward)),
        );
        let shadow = inverse(
            a,
            a.smooth(a.sub(edge, a.f(0.025)), a.add(edge, a.f(0.035)), height),
        );
        let dark = a.mix(
            a.v([1.; 3]),
            a.v([0.72, 0.78, 0.94]),
            a.mul(a.f(0.8), a.mul(shadow, amount)),
        );
        let centre = a.add(edge, a.f(0.04));
        let width = a.select(a.less(centre, height), a.f(0.085), a.f(0.035));
        let d = a.div(a.sub(height, centre), width);
        let belt = a.mul(
            a.exp(a.mul(d, a.sub(a.f(0.), d))),
            smooth(a, -0.02, 0.01, height),
        );
        let rose = a.mix(
            a.v([0.60, 0.34, 0.42]),
            a.v([0.98, 0.62, 0.64]),
            smooth(a, -0.08, 0., sun_height),
        );
        a.mix(
            product(a, warmed, dark),
            rose,
            a.mul(a.f(0.36), a.mul(belt, amount)),
        )
    });
    // The fixed fair-weather cover is below the overcast wash threshold.
    let grey = a.scale(
        a.v([0.16, 0.18, 0.21]),
        a.add(a.f(0.25), a.mul(a.f(0.75), day)),
    );
    let washed = a.mix(twilit, grey, a.f(GLOOM * 0.75));
    let ground = a.scale(
        a.mix(a.v([0.020, 0.022, 0.028]), a.v([0.17, 0.165, 0.150]), day),
        a.f(1. - 0.2 * GLOOM),
    );
    let ground = a.plus(
        ground,
        a.scale(a.v([0.06, 0.03, 0.015]), a.mul(a.f(0.5), sunset)),
    );
    a.mix(washed, ground, smooth(a, 0., HAZE_BOTTOM, height))
}

fn solar(a: &Arena, ray: V, sun: V, sunset: F, air: V) -> V {
    const CLEAR: f32 = 1. - COVER * 0.75 - GLOOM * 0.95;
    let h = a.y(sun);
    let vis = a.mul(a.f(CLEAR), smooth(a, -0.06, 0.06, h));
    let radius_falloff = a.input(SUN_SHAPE, "sun lobe falloff");
    a.when(a.less(a.f(-0.2), h), air, || {
        let angle = a.acos(a.dot(ray, sun));
        let core = unit(
            a,
            a.mul(
                a.f(2.2),
                a.exp(a.mul(a.f(-1.), a.mul(a.mul(angle, angle), radius_falloff))),
            ),
        );
        let low = smooth(a, 0.14, -0.02, h);
        let disc = a.scale(
            a.mix(
                a.v([1.; 3]),
                a.scale(linear(a, [1., 0.86, 0.62]), a.f(0.7)),
                low,
            ),
            a.f(12.),
        );
        let halo_col = map(
            a,
            a.mix(a.v([1., 0.98, 0.92]), a.v([1.05, 0.6, 0.3]), sunset),
            |x| decode(a, x),
        );
        let halo = a.mul(a.mul(a.f(0.22 * 1.6), vis), a.exp(a.mul(a.f(-4.), angle)));
        let sunlight = a.plus(a.mix(air, disc, a.mul(core, vis)), a.scale(halo_col, halo));
        // Fade across the twilight band before the bright core saturates.
        let transmission = smooth(a, HAZE_BOTTOM, 0.035, a.y(ray));
        a.mix(air, sunlight, a.mul(transmission, transmission))
    })
}

#[allow(clippy::too_many_arguments)]
fn lunar(a: &Arena, ray: V, sun: V, darkness: F, behind: V, moon: V, shape: V, tint: V) -> V {
    let radius = a.x(shape);
    let keep = a.mul(a.y(shape), a.f(1. - COVER * 0.9 - GLOOM));
    let phase = a.z(shape);
    let support = a.mul(radius, a.f(1.6));
    let distance = disc_distance(a, ray, moon);
    let pixel = a.input(PIXEL, "pixel angular width");
    let right = a.norm(a.vec(
        a.add(a.z(moon), a.f(1e-6)),
        a.f(0.),
        a.sub(a.f(0.), a.x(moon)),
    ));
    let up = a.vec(
        a.mul(a.y(moon), a.z(right)),
        a.sub(a.mul(a.z(moon), a.x(right)), a.mul(a.x(moon), a.z(right))),
        a.mul(a.f(-1.), a.mul(a.y(moon), a.x(right))),
    );
    a.when(a.less(distance, a.mul(support, support)), behind, || {
        let x = a.div(a.dot(ray, right), radius);
        let y = a.div(a.dot(ray, up), radius);
        let r = a.sqrt(a.add(a.mul(x, x), a.mul(y, y)));
        let cov = unit(
            a,
            a.add(
                a.div(
                    a.mul(inverse(a, r), radius),
                    a.clamp(pixel, a.f(1e-5), a.f(f32::MAX)),
                ),
                a.f(0.5),
            ),
        );
        let rc = unit(a, r);
        let mu = a.sqrt(inverse(a, a.mul(rc, rc)));
        let scale = a.div(rc, a.clamp(r, a.f(1e-4), a.f(f32::MAX)));
        let n = a.minus(
            a.scale(a.plus(a.scale(right, x), a.scale(up, y)), scale),
            a.scale(moon, mu),
        );
        let mu0 = a.dot(n, sun);
        let ls = a.div(
            a.mul(a.f(2.), positive(a, mu0)),
            a.clamp(a.add(mu0, mu), a.f(1e-3), a.f(f32::MAX)),
        );
        let ls = a.mul(
            ls,
            a.add(a.f(1.), a.mul(a.f(0.5), smooth(a, 0.7, 1., phase))),
        );
        let shine = a.scale(
            linear(a, [0.62, 0.68, 0.78]),
            a.mul(a.f(0.012 * 2.6), a.mul(a.sub(a.f(1.4), phase), darkness)),
        );
        let face = a.scale(
            linear(a, [1., 0.97, 0.90]),
            a.mul(
                a.f(2.6 * 0.34),
                a.mul(ls, a.add(a.f(0.55), a.mul(a.f(0.45), darkness))),
            ),
        );
        a.plus(
            behind,
            a.scale(product(a, tint, a.plus(shine, face)), a.mul(cov, keep)),
        )
    })
}

fn smooth(a: &Arena, lo: f32, hi: f32, x: F) -> F {
    if lo < hi {
        a.smooth(a.f(lo), a.f(hi), x)
    } else {
        inverse(a, a.smooth(a.f(hi), a.f(lo), x))
    }
}

fn inverse(a: &Arena, x: F) -> F {
    a.sub(a.f(1.), x)
}
fn unit(a: &Arena, x: F) -> F {
    a.clamp(x, a.f(0.), a.f(1.))
}
fn positive(a: &Arena, x: F) -> F {
    a.clamp(x, a.f(0.), a.f(f32::MAX))
}

fn map(a: &Arena, v: V, f: impl Fn(F) -> F) -> V {
    a.vec(f(a.x(v)), f(a.y(v)), f(a.z(v)))
}

pub(crate) fn product(a: &Arena, x: V, y: V) -> V {
    a.vec(
        a.mul(a.x(x), a.x(y)),
        a.mul(a.y(x), a.y(y)),
        a.mul(a.z(x), a.z(y)),
    )
}

fn decode(a: &Arena, x: F) -> F {
    a.select(
        a.less(x, a.f(0.04045)),
        a.div(x, a.f(12.92)),
        a.pow(a.div(a.add(x, a.f(0.055)), a.f(1.055)), a.f(2.4)),
    )
}

fn linear(a: &Arena, rgb: [f32; 3]) -> V {
    map(a, a.v(rgb), |x| decode(a, x))
}

pub fn display(rgb: [f32; 3]) -> [f32; 3] {
    rgb.map(|x| {
        let excess = (x - 0.6).max(0.);
        let c = x.clamp(0., 0.6) + 0.4 * excess / (0.4 + excess);
        if c < 0.0031308 {
            12.92 * c
        } else {
            1.055 * c.powf(1. / 2.4) - 0.055
        }
    })
}

pub const DISPLAY: &str = "
fn display(rgb: vec3f) -> vec3f {
    let excess = max(rgb - vec3f(0.6), vec3f(0.0));
    let c = clamp(rgb, vec3f(0.0), vec3f(0.6)) + 0.4 * excess / (vec3f(0.4) + excess);
    return select(c * 12.92, 1.055 * pow(c, vec3f(1.0 / 2.4)) - vec3f(0.055), c >= vec3f(0.0031308));
}
";

#[cfg(test)]
mod tests {
    use super::*;
    use crate::orbit::orbit;
    use crate::sky::Direction;

    /// The day's rows, then night's and the moons' left at zero: no stars and no moon records.
    fn without_moons(
        day: [[f32; 4]; INPUTS],
    ) -> [[f32; 4]; crate::night::END + crate::moon::SLOTS] {
        let mut rows = [[0.; 4]; crate::night::END + crate::moon::SLOTS];
        rows[..INPUTS].copy_from_slice(&day);
        rows
    }

    #[test]
    fn sun_fades_through_twilight_while_moon_sets_behind_horizon() {
        let a = Arena::default();
        let ray = a.norm(a.point());
        let (root, _) = compose(&a, ray, |_| a.v([0.; 3]), false, crate::night::END);
        let mut plan = a.compile(root);
        for solar in [true, false] {
            let mut state = orbit(20625., if solar { 19.5 } else { 0. }, 40.);
            let centre = Direction::degrees(0., -0.8).0;
            if solar {
                state.sun = centre;
            } else {
                state.moon = centre;
                state.sun = -Vec3::Z;
                state.phase = 1.;
                state.eclipse = 0.;
                state.moon_visible = 0.;
            }
            let mut rows = without_moons(inputs([[0.; 4]; 4], &state, 0.0005));
            plan.update(&rows);
            let sample = |plan: &crate::Plan, pitch| {
                plan.at(ray, Direction::degrees(0., pitch).0.to_array())[0]
            };
            let below = sample(&plan, -0.75);
            let bottom = sample(&plan, -3.);
            let horizon = sample(&plan, 0.);
            let lower = sample(&plan, -1.5);
            let above = sample(&plan, 0.5);
            // Compare the same rays with just the disc removed. The sky itself
            // changes with bearing, so another direction is not a baseline.
            if solar {
                rows[SUN_SHAPE][0] = 1e9;
                assert!(below > 0.05);
            } else {
                rows[MOON_SHAPE][1] = 0.;
            }
            plan.update(&rows);
            assert!((bottom - sample(&plan, -3.)).abs() < 1e-5);
            if solar {
                let contribution = below - sample(&plan, -0.75);
                let lower_light = lower - sample(&plan, -1.5);
                assert!(horizon - sample(&plan, 0.) > contribution);
                assert!(contribution > lower_light && lower_light > 0.);
            } else {
                assert!((below - sample(&plan, -0.75)).abs() < 1e-5);
            }
            assert!(above > sample(&plan, 0.5) + 0.05);
        }
    }

    #[test]
    fn noon_and_twilight_match_bedrock_sky_samples() {
        // Reference pixels from Bedrock c3f410f, 640 × 640, 50° vertical field
        // of view, latitude 40 on 2026-06-21. Dither is a one-code tolerance.
        let a = Arena::default();
        let ray = a.norm(a.point());
        let (root, _) = compose(&a, ray, |_| a.v([0.; 3]), false, crate::night::END);
        let mut plan = a.compile(root);
        let focal = 320. / 25_f32.to_radians().tan();
        for (hour, yaw, pitch, y, expected) in [
            (12., 180_f32, 60., 180, [230, 230, 230]),
            (12., 180., 60., 320, [95, 121, 185]),
            (19.5, 301., 18., 100, [97, 95, 112]),
            (19.5, 301., 18., 320, [212, 133, 70]),
        ] {
            let state = orbit(20625., hour, 40.);
            let rows = without_moons(inputs([[0.; 4]; 4], &state, (0.5_f32 / focal).atan()));
            plan.update(&rows);
            let forward = Direction::degrees(yaw, pitch).0;
            let (sin, cos) = yaw.to_radians().sin_cos();
            let right = Vec3::new(cos, 0., -sin);
            let up = forward.cross(right);
            let ray_direction =
                (forward + right * (0.5 / focal) + up * ((319.5 - y as f32) / focal)).normalize();
            let rgb = display(plan.at(ray, ray_direction.to_array()));
            for (x, target) in rgb.into_iter().zip(expected) {
                assert!(
                    ((x * 255.).round() as i32 - target).abs() <= 1,
                    "hour {hour}: {rgb:?}"
                );
            }
        }
    }
}
