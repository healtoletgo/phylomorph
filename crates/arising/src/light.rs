//! The light everything that stands on the land is lit by: the land's own sun, sky, air and exposure (mountains.rs), as
//! functions a hand-written stage calls (light.wgsl). Written once here, read by every layer of the picture.
use crate::{
    coast::{through, transmission},
    day::Daylight,
    sky::{lens_project, lens_ray},
    wind, Arena, V,
};

/// The rows of the scene's inputs these read.
pub(crate) struct Rows {
    pub weather: usize,
    pub wind: usize,
    pub eye: usize,
}

/// The names the stage calls them by, in the order of `plans`: `<name>evaluate(point, place)`, without the place where
/// a function does not read it.
pub(crate) const NAMES: [&str; 8] = [
    "direct_", "fill_", "air_", "expose_", "project_", "wind_", "ray_", "sky_",
];

/// Places are metres from the Eye (east, up, north), read as the attribute. The point holds, for `fill_`, the way a
/// surface faces; for `air_` and `expose_`, a colour; for `wind_`, the footprint in x; for `ray_`, the
/// pixel; for `sky_`, a direction.
pub(crate) fn plans(a: &Arena, rows: &Rows, sea: f32) -> [V; 8] {
    let c = |x| a.f(x);
    let place = a.attribute();
    let point = a.point();
    let ray = a.norm(place);
    let sun = a.input3(4, "sun direction");
    let weather = a.input3(rows.weather, "extinction, daylight");
    let warm = a.mix(
        a.v([1., 0.4, 0.16]),
        a.v([1., 0.97, 0.92]),
        a.smooth(c(0.), c(0.42), a.y(sun)),
    );
    let direct = a.scale(warm, a.mul(c(1.5), a.y(weather)));
    let zenith = Daylight::new(a, a.v([0., 1., 0.])).air;
    let horizon = Daylight::new(a, a.norm(a.vec(a.x(ray), c(0.012), a.z(ray)))).air;
    let fill = a.plus(
        a.scale(zenith, c(0.35)),
        a.scale(horizon, a.add(c(0.35), a.mul(c(0.12), a.y(point)))),
    );
    let eye = a.x(a.input3(rows.eye, "eye height above the sea"));
    let height = a.sub(a.add(eye, a.y(place)), c(sea));
    let mist = a.div(c(4.5), a.add(c(1.), a.mul(c(0.003), a.abs(height))));
    let path = a.mul(a.sqrt(a.dot(place, place)), a.add(c(1.), mist));
    let air = through(a, point, horizon, transmission(a, a.x(weather), path));
    let exposed = Daylight::new(a, a.v([0., 1., 0.])).expose(a, point);
    let w = wind::frame(a, rows.wind);
    let blown = wind::wind(a, &w, place, a.x(point)).velocity;
    let clear = Daylight::new(a, point).air;
    [
        direct,
        fill,
        air,
        exposed,
        lens_project(a),
        blown,
        lens_ray(a),
        clear,
    ]
}
