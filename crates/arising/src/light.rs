//! The light everything that stands on the land is lit by: the land's own sun, sky, air and exposure (mountains.rs), as
//! functions a hand-written stage calls (light.wgsl). Written once here, read by every layer of the picture.
use crate::{
    day::{self, Daylight, COVER, GLOOM},
    orbit::Orbit,
    sky::{lens_project, lens_ray},
    wind, Arena, Plan, F, V,
};
use glam::Vec3;

/// The rows of the scene's inputs these read.
pub(crate) struct Rows {
    pub weather: usize,
    pub wind: usize,
    pub eye: usize,
    pub light: usize,
}

/// The names the stage calls them by, in the order of `plans`: `<name>evaluate(point, place)`, without the place where
/// a function does not read it.
pub(crate) const NAMES: [&str; 8] = [
    "direct_", "fill_", "air_", "expose_", "project_", "wind_", "ray_", "sky_",
];

/// Places are metres from the Eye (east, up, north), read as the attribute. The point holds, for `fill_`, the way a
/// surface faces; for `expose_`, a colour; for `wind_`, the footprint in x; for `ray_`, the
/// pixel; for `sky_`, a direction.
/// `air_` gives two: the share of a light that arrives through the air from a place, and the light the air adds.
pub(crate) fn plans(a: &Arena, rows: &Rows, sea: f32) -> [(V, Option<V>); 8] {
    let c = |x| a.f(x);
    let place = a.attribute();
    let point = a.point();
    let ray = a.norm(place);
    let weather = a.input3(rows.weather, "extinction, daylight");
    let arriving = Arriving::new(a, rows.light);
    let (direct, fill) = (arriving.direct, arriving.fill(a, point));
    let horizon = Daylight::new(a, a.norm(a.vec(a.x(ray), c(0.012), a.z(ray)))).air;
    let eye = a.x(a.input3(rows.eye, "eye height above the sea"));
    let height = a.sub(a.add(eye, a.y(place)), c(sea));
    let distance = a.sqrt(a.dot(place, place));
    let arrives = arriving_share(a, a.x(weather), distance, height, arriving.night);
    let added = a.minus(horizon, day::product(a, horizon, arrives));
    let exposed = Daylight::new(a, a.v([0., 1., 0.])).expose(a, point);
    let w = wind::frame(a, rows.wind);
    let blown = wind::wind(a, &w, place, a.x(point));
    let clear = Daylight::new(a, point).air;
    [
        (direct, None),
        (fill, None),
        (arrives, Some(added)),
        (exposed, None),
        (lens_project(a), None),
        (blown, None),
        (lens_ray(a), None),
        (clear, None),
    ]
}

/// How much more or less than green the clear air scatters red and blue: by the fourth power of the wavelength, at 680,
/// 550 and 440 nm.
const CLEAR: [f32; 3] = [0.43, 1., 2.44];
/// How much thicker than the clear air the mist is at the sea's height; it thins upwards, and scatters all colours alike.
const MIST: f32 = 4.5;

/// What is seen of `far` through the air: the part of its light that arrives, and the horizon's light the air adds in
/// place of the rest, each colour by its own share.
pub(crate) fn aerial(a: &Arena, far: V, horizon: V, k: F, distance: F, height: F, night: F) -> V {
    let t = arriving_share(a, k, distance, height, night);
    a.plus(horizon, day::product(a, a.minus(far, horizon), t))
}
/// The share of each colour that arrives. A far shade turns blue first, and far snow a little warm. `k` is
/// the clear air's extinction of green (1/m), `height` the far place's above the sea (m). By night (`night`, 0 to 1) the eye
/// sees little colour in what the air takes, as it sees little in the land (`byNight`): far snow under the moon stays pale.
fn arriving_share(a: &Arena, k: F, distance: F, height: F, night: F) -> V {
    let c = |x| a.f(x);
    let mist = a.div(c(MIST), a.add(c(1.), a.mul(c(0.003), a.abs(height))));
    let depth = a.mul(k, distance);
    let left = |clear: f32| a.exp(a.mul(c(-1.), a.mul(depth, a.add(c(clear), mist))));
    let green = left(CLEAR[1]);
    a.mix(
        a.vec(left(CLEAR[0]), green, left(CLEAR[2])),
        a.vec(green, green, green),
        a.mul(c(0.75), night),
    )
}

/// How many rows of the scene's inputs the light takes (`Lamp::rows`).
pub(crate) const ROWS: usize = 7;

/// The light that arrives on the land, from the rows at `first`: Landfall's (src/landfall/shaders.ts, skyLight and
/// lightOn).
pub(crate) struct Arriving {
    /// the way to it: the sun and the moon as one
    pub way: V,
    /// what a surface square to it takes
    pub direct: V,
    above: V,
    below: V,
    horizon: V,
    horizon_way: V,
    /// how far the eye sees by night, 0 to 1
    pub night: F,
}
impl Arriving {
    pub fn new(a: &Arena, first: usize) -> Self {
        Self {
            way: a.input3(first, "way to the light"),
            direct: a.input3(first + 1, "direct light"),
            above: a.input3(first + 2, "skylight from above"),
            below: a.input3(first + 3, "light from the ground"),
            horizon: a.input3(first + 4, "light from the horizon"),
            horizon_way: a.input3(first + 5, "way to the horizon's light"),
            night: a.input(first + 6, "night"),
        }
    }
    /// the sky's share on a surface that faces n
    pub fn fill(&self, a: &Arena, n: V) -> V {
        let c = |x| a.f(x);
        let up: F = a.add(c(0.5), a.mul(c(0.5), a.y(n)));
        let level = a.clamp(a.dot(n, self.horizon_way), c(0.), c(1.));
        a.plus(
            a.mix(self.below, self.above, up),
            a.scale(self.horizon, level),
        )
    }
}

/// The eye in the dark (Landfall's `byNight`): its colour vision fades with the light that reaches it, and what is left
/// leans blue. It goes by each place's own brightness, so a lit place keeps its colours at midnight.
pub(crate) const BY_NIGHT: &str = "
fn byNight(colour: vec3f) -> vec3f {
    let night = view[6].w;
    if night <= 0.0 { return colour; }
    let bright = dot(colour, vec3f(0.2126, 0.7152, 0.0722));
    let dark = night * (1.0 - smoothstep(0.03, 0.3, bright));
    return mix(colour, bright * vec3f(0.6, 0.98, 1.8), 0.75 * dark);
}
";
impl Arriving {
    /// the same, for the kernel's own picture
    pub fn by_night(&self, a: &Arena, colour: V) -> V {
        let c = |x| a.f(x);
        a.when(a.less(c(0.), self.night), colour, || {
            let bright = a.dot(colour, a.v([0.2126, 0.7152, 0.0722]));
            let lit = a.smooth(c(0.03), c(0.3), bright);
            let dark = a.mul(self.night, a.sub(c(1.), lit));
            a.mix(
                colour,
                a.scale(a.v([0.6, 0.98, 1.8]), bright),
                a.mul(c(0.75), dark),
            )
        })
    }
}

/// Works the light on the land out from where the sun and the moon stand, once a moment: Landfall's `lightAt`
/// (src/landfall/sky/sun.ts, with the bodies' strengths of sky/lights.ts) and its three ambient colours (sky.ts, AMB),
/// read from the Eye's own sky.
pub(crate) struct Lamp {
    sky: Plan,
    ray: V,
    made: Option<([Vec3; 2], [f32; 2])>,
    rows: [[f32; 4]; ROWS],
}

// (src/landfall/sky/sun.ts: what each is for is told there)
const DISC: f32 = 0.27 * std::f32::consts::PI / 180.;
const SUN_DIMS: f32 = 0.122;
const MOON_DIMS: f32 = 0.07;
const MOON_COMES: f32 = 0.14;
const NIGHT_GLOW: Vec3 = Vec3::new(0.09, 0.135, 0.22);
const NIGHT_FLOOR: f32 = 0.7;
const MOONLIGHT: Vec3 = Vec3::new(2.25, 2.68, 3.21);
const MOON_RELATIVE: f32 = 0.15;

fn smooth(lo: f32, hi: f32, x: f32) -> f32 {
    let t = ((x - lo) / (hi - lo)).clamp(0., 1.);
    t * t * (3. - 2. * t)
}
/// a display colour as linear light, its brightest channel 1 (lights.ts, normalizedColor)
fn pure(display: Vec3) -> Vec3 {
    let light = Vec3::from(display.to_array().map(|x| {
        if x <= 0.04045 {
            x / 12.92
        } else {
            ((x + 0.055) / 1.055).powf(2.4)
        }
    }));
    light / light.max_element()
}

impl Lamp {
    pub fn new(a: &Arena) -> Self {
        let ray = a.norm(a.point());
        Self {
            sky: a.compile(Daylight::new(a, ray).light),
            ray,
            made: None,
            rows: [[0.; 4]; ROWS],
        }
    }

    /// `rows`: the scene's own, with its sky's already in them.
    pub fn rows(&mut self, orbit: &Orbit, rows: &[[f32; 4]]) -> [[f32; 4]; ROWS] {
        let now = ([orbit.sun, orbit.moon], [orbit.phase, orbit.eclipse]);
        if self.made != Some(now) {
            self.rows = self.work_out(orbit, rows);
            self.made = Some(now);
        }
        self.rows
    }

    fn work_out(&mut self, orbit: &Orbit, rows: &[[f32; 4]]) -> [[f32; 4]; ROWS] {
        let (sun, moon) = (orbit.sun, orbit.moon);
        let day = smooth(-0.17, 0.14, sun.y);
        let night = 1. - day;
        let sunset = 1. - smooth(0.02, 0.35, sun.y.abs());
        // each body's colour and strength; the one gives way to the other while both are faint
        let amber = 1. - smooth(0.05, 0.39, sun.y);
        let sunlight = pure(Vec3::new(1., 0.98, 0.92).lerp(Vec3::new(1.05, 0.6, 0.3), sunset))
            * Vec3::new(1. + 0.26 * amber, 1. + 0.035 * amber, 1. - 0.21 * amber)
            * (1. - COVER * 0.75 - GLOOM * 0.95)
            * smooth(-orbit.sun_radius, SUN_DIMS, sun.y);
        let moonlight = pure(Vec3::new(
            1.,
            0.96 - 0.5 * orbit.eclipse,
            0.88 - 0.62 * orbit.eclipse,
        )) * MOONLIGHT
            * (1. - COVER * 0.9 - GLOOM)
            * (MOON_RELATIVE * orbit.phase * (0.4 + 0.6 * night) * (1. - 0.9 * orbit.eclipse))
            * smooth(-DISC, MOON_DIMS, moon.y)
            * smooth(0., MOON_COMES, -sun.y);
        // Summed as one light, exact for diffuse light on a face that sees both: a channel's strength is the length of
        // its own sum. (Landfall's way is weighed by strength alone; the greenest channel's is within a degree of it.)
        let channel = |k: usize| sun * sunlight[k] + moon * moonlight[k];
        let way = channel(1).try_normalize().unwrap_or(sun);
        let direct = 2.4
            * Vec3::new(
                channel(0).length(),
                channel(1).length(),
                channel(2).length(),
            );

        // the sky's light without the sun's own disc, which is the direct light
        let mut clear = rows.to_vec();
        clear[day::SUN_SHAPE][0] = 1e9;
        self.sky.update(&clear);
        let toward = |height: f32, turn: f32| {
            let (sin, cos) = (turn * std::f32::consts::FRAC_PI_4).sin_cos();
            let level = (1. - height * height).sqrt();
            let seen = self.sky.at(self.ray, [level * cos, height, level * sin]);
            Vec3::from(seen).min(Vec3::ONE)
        };
        // bands by 8 bearings, every other band turned by half a step
        let mean = |heights: &[f32]| {
            let mut sum = Vec3::ZERO;
            for (j, &height) in heights.iter().enumerate() {
                for k in 0..8 {
                    sum += toward(height, k as f32 + 0.5 * (j % 2) as f32);
                }
            }
            sum / (8 * heights.len()) as f32
        };
        let equal: [f32; 6] = std::array::from_fn(|j| (j as f32 + 0.5) / 6.);
        let low: [f32; 3] = std::array::from_fn(|j| ((j as f32 + 0.5) * 5_f32.to_radians()).sin());
        let glow = NIGHT_GLOW * (night * (NIGHT_FLOOR + (1. - NIGHT_FLOOR) * (1. - COVER)));
        // soft violet skylight in the shade while the low sun picks out warm edges
        let twilight = 1. - smooth(0.04, 0.33, sun.y.abs());
        let above = mean(&equal) * Vec3::ONE.lerp(Vec3::new(1.025, 0.925, 1.16), twilight) + glow;
        let below = mean(&equal.map(|y| -y)) + 0.5 * glow;
        let horizon = mean(&low) + 0.5 * glow;
        let away = -sun.lerp(moon, night);
        let horizon_way = Vec3::new(away.x, 0.4, away.z).normalize();
        [
            way,
            direct,
            0.9 * above,
            0.9 * below,
            0.45 * horizon,
            horizon_way,
            Vec3::new(night, 0., 0.),
        ]
        .map(|v| v.extend(0.).to_array())
    }
}
