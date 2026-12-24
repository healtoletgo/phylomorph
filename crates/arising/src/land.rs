//! The land's own ground on the CPU: land.wgsl with every detail past what a pixel shows, which is its means. The page's
//! colour probe compares these with the picture drawn the same way (Mountains.setDetail).
use crate::{cover, Arena, F, V};
use glam::{Vec2, Vec3};
use std::cell::Cell;

/// The scene's own numbers for the land, as land.wgsl names them.
#[derive(Clone, Copy, Default)]
pub(crate) struct Ground {
    /// linear colours
    pub meadow: [f32; 3],
    pub rock: [f32; 3],
    pub snow: [f32; 3],
    pub soil: [f32; 3],
    pub pebbles: [f32; 3],
    /// the slope where rock takes over (radians) and how softly
    pub at: [f32; 2],
    /// how softly the snow begins
    pub blend: f32,
    pub seed: u32,
}
thread_local! {
    static GROUND: Cell<Ground> = Cell::default();
    static HERE: Cell<Land> = Cell::default();
}
#[derive(Clone, Copy, Default)]
struct Land {
    colour: Vec3,
    facing: Vec3,
    hollow: f32,
    stand: f32,
}

/// The scene's numbers for the CPU's reading: one land is shown at a time.
pub(crate) fn set(ground: Ground) {
    GROUND.set(ground);
}
/// The land's WGSL with the scene's numbers; it needs noise.js, the rock's skin (rocks.js), the terrain's constants and cover.wgsl beside it.
pub(crate) fn code(ground: &Ground) -> String {
    let v = |c: [f32; 3]| format!("vec3f({:?}, {:?}, {:?})", c[0], c[1], c[2]);
    format!(
        "const LAND_MEADOW = {};\nconst LAND_ROCK = {};\nconst LAND_SNOW = {};\nconst LAND_SOIL = {};\nconst LAND_PEBBLES = {};\nconst LAND_AT = vec2f({:?}, {:?});\nconst LAND_BLEND = {:?};\nconst LAND_SEED = {}u;\nconst LAND_WIND = vec2f(-0.989, 0.148); // the snow's drifts lie across the wind (bellstone-estuary.json, from 81.5 degrees)\n{}",
        v(ground.meadow), v(ground.rock), v(ground.snow), v(ground.soil), v(ground.pebbles), ground.at[0], ground.at[1], ground.blend, ground.seed,
        include_str!("land.wgsl")
    )
}

fn smooth(from: f32, to: f32, x: f32) -> f32 {
    let t = ((x - from) / (to - from)).clamp(0., 1.);
    t * t * (3. - 2. * t)
}

fn at(place: Vec3, slope: Vec2, snow: [f32; 3], ungrown: f32) -> Land {
    let of = GROUND.get();
    let [grass, needles, _, hollow] = cover::at(place.x, place.z);
    let hollow = hollow * 2. - 1.;
    let line = snow[0] * (1. - 0.5 * of.blend);
    let tilt = slope.length().atan();
    let above = if place.y < 0.35 * line {
        place.y
    } else {
        let north = -slope.y / slope.length().max(1e-3) * smooth(0.1, 0.6, tilt);
        let lies = place.y - line - 420. * hollow + 170. * north;
        let high = ((place.y - line) / 1400.).clamp(0., 1.);
        let holds = 1. - smooth(0.98, 1.3, tilt + 0.3 * hollow - 0.17 * high);
        line + 3. * lies.min(-260. + 960. * holds)
    };
    let steep = smooth(of.at[0] * (1. - of.at[1]), of.at[0] * (1. + of.at[1]), tilt);
    let white = snow[1] * smooth(snow[0] * (1. - of.blend), snow[0], above);
    let grassy = (1. - steep) * (1. - white) * smooth(0., 0.1, place.y);
    let thick = grass * grassy;
    let facing = Vec3::new(-slope.x, 1., -slope.y).normalize();
    let mut land = Land {
        colour: Vec3::from(of.meadow) * Vec3::ONE.lerp(Vec3::new(1.4, 1., 1.5), thick),
        facing,
        hollow,
        stand: thick,
    };
    let away = place.x.hypot(place.z);
    let open =
        grassy * (1. - smooth(0.2, 0.9, thick * (1. - ungrown))).max(1. - smooth(4., 11., away));
    if open > 0. {
        let soil = Vec3::from(of.soil).lerp(Vec3::new(0.125, 0.13, 0.05), 0.5);
        let duff = Vec3::new(0.138, 0.069, 0.026)
            .lerp(Vec3::new(0.065, 0.106, 0.019), smooth(0.32, 0.71, 0.5));
        let mut bed = soil.lerp(duff * 0.945, needles);
        for _ in 0..2 {
            bed = bed.lerp(
                Vec3::from(of.pebbles) * 0.8,
                0.05 * smooth(36., 44., away),
            );
        }
        land.colour = land
            .colour
            .lerp(bed * (1. - 0.3 * thick * (1. - ungrown)), open);
    }
    let bare = steep * (1. - white);
    if bare > 0.01 {
        let rock = Vec3::from(of.rock);
        let tone = Vec3::new(0.66, 0.63, 0.59).lerp(Vec3::new(1.14, 1.15, 1.16), 0.5);
        let lichen = 0.45 * smooth(0.48, 0.66, 0.5 + 0.16 * (facing.y - 0.45));
        let stone = (rock * tone).lerp(rock * Vec3::new(1.45, 1.52, 1.28), lichen);
        land.colour = land.colour.lerp(stone, bare);
    }
    // the season's snow lies wherever it is not too steep for it
    let fallen = snow[2] * (1. - smooth(0.85, 1.15, tilt)) * smooth(0., 0.4, place.y);
    let lies = (snow[1] * smooth(0., 1., (above - line) / 200.)).max(fallen);
    if lies > 0.01 {
        let tone =
            Vec3::new(0.70, 0.79, 0.90).lerp(Vec3::new(1.03, 1.02, 1.), smooth(0.25, 0.65, 0.5));
        land.colour = land.colour.lerp(Vec3::from(of.snow) * tone, lies);
    }
    land
}

/// `what`: the snow line; twice its share (0 or 1), and how bare the ground under the grass is; the season's snow
fn colour([place, how, what]: [[f32; 3]; 3]) -> [f32; 3] {
    let cover = f32::from(what[1] >= 1.5);
    let land = at(
        Vec3::from(place),
        Vec2::new(how[0], how[1]),
        [what[0], cover, what[2]],
        what[1] - 2. * cover,
    );
    HERE.set(land);
    land.colour.to_array()
}
fn facing(_: [[f32; 3]; 3]) -> [f32; 3] {
    HERE.get().facing.to_array()
}
fn open(_: [[f32; 3]; 3]) -> [f32; 3] {
    let land = HERE.get();
    let whole = 0.85 + 0.25 * land.hollow;
    [(0.75 + 0.35 * land.hollow) * whole, land.stand, whole]
}

/// The ground of the picture's kernel (land_picture.wgsl).
pub(crate) struct Shown {
    pub colour: V,
    pub facing: V,
    /// the share of the sky's light it takes, the share that is meadow, the share of the sun's its own shape lets by
    pub open: V,
}
pub(crate) fn shown(a: &Arena, place: V, how: V, what: V, sun: V) -> Shown {
    let paint = a.lookup("landColour", &[place, how, what], colour);
    Shown {
        colour: paint,
        facing: a.lookup("landFacing", &[paint], facing),
        open: a.lookup("landOpen", &[paint, sun], open),
    }
}

/// The meadow's cooler and warmer stands: what they multiply the grass's colour by. The CPU knows their mean.
pub(crate) fn tint(a: &Arena, place: V, footprint: F) -> V {
    a.lookup(
        "tintAt",
        &[place, a.vec(footprint, a.f(0.), a.f(0.))],
        |_| {
            let warm = smooth(0.12, 0.93, 0.5);
            Vec3::new(0.73, 0.86, 1.12)
                .lerp(Vec3::new(1.42, 1.1, 0.84), warm)
                .to_array()
        },
    )
}
/// The flowers too far to draw: their mean colour, and (x) the share of the grass they cover. The CPU knows none, as it
/// knows none of the ground's detail: `how.z` is 0 where the two are compared.
pub(crate) fn flowers(a: &Arena, place: V, how: V) -> (V, V) {
    let colour = a.lookup("flowersAt", &[place, how], |_| [0.; 3]);
    (colour, a.lookup("flowersShare", &[colour], |_| [0.; 3]))
}
/// How far the flowers too far to draw face the light from `way`, seen along `ray`. A flower looks up and a little toward the
/// sun, and of its petals one sees those that face the Eye: so a low sun behind the Eye lights them well, and one before it
/// hardly. Fitted to the mean over the petals flower_vs draws, for suns from 5 to 75 degrees high, to 0.1 (0.15 before the Eye).
pub(crate) fn flowers_face(a: &Arena, ray: V, way: V) -> F {
    let up = a.add(a.f(0.1), a.mul(a.f(0.7), a.y(way)));
    a.clamp(a.sub(up, a.mul(a.f(0.33), a.dot(ray, way))), a.f(0.), a.f(1.))
}
/// meadow.wgsl with the meadow's number and its blades' colours (grass.rs).
pub(crate) fn meadow_code(seed: u32) -> String {
    use crate::grass::{BASE, HIDES, THROUGH, TIP};
    let v = |c: [f32; 3]| format!("vec3f({:?}, {:?}, {:?})", c[0], c[1], c[2]);
    format!(
        "const MEADOW_SEED = {seed}u;\nconst MEADOW_ROOT = {};\nconst MEADOW_TIP = {};\nconst MEADOW_THROUGH = {THROUGH:?};\nconst MEADOW_HIDES = {HIDES:?};\n{}",
        v(BASE), v(TIP),
        include_str!("meadow.wgsl")
    )
}
