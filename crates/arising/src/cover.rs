//! What covers the ground, on the CPU: the same map and the same reading as cover.wgsl, for the page's colour probe.
use crate::radial::{COLUMNS, DU, R0, RINGS};
use std::cell::RefCell;
use wasm_bindgen::prelude::*;

const CHANNELS: usize = 4;

thread_local! {
    /// four shares a point, 0 to 255; empty until the page has the map: grass everywhere
    static COVER: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
}

fn hash3(a: u32, b: u32, c: u32) -> u32 {
    let mut h =
        a.wrapping_mul(0x27d4_eb2f) ^ b.wrapping_mul(0x1656_67b1) ^ c.wrapping_mul(0x9e37_79b1);
    h = (h ^ (h >> 15)).wrapping_mul(0x85eb_ca6b);
    h = (h ^ (h >> 13)).wrapping_mul(0xc2b2_ae35);
    h ^ (h >> 16)
}
/// Landfall's stream of the meadow's patches (src/landfall/hash.ts, streamSalt and MEADOW_PATCH).
fn salt(seed: u32) -> u32 {
    hash3(seed, 11, 0x68e3_1da4)
}
fn mix(a: f32, b: f32, t: f32) -> f32 {
    a * (1. - t) + b * t
}

/// The map's readers (cover.wgsl), its texture at this binding.
pub(crate) fn code(texture: usize, seed: u32) -> String {
    format!(
        "@group(0) @binding({texture}) var cover_map: texture_2d<f32>;\nconst COVER_SALT = {}u;\n{}",
        salt(seed),
        include_str!("cover.wgsl")
    )
}

/// The map ground-cover.ts made of the land now shown.
#[wasm_bindgen(js_name=setCover)]
pub fn set_cover(map: Vec<u8>) -> Result<(), JsError> {
    let count = (RINGS + 1) * COLUMNS * CHANNELS;
    if map.len() != count {
        return Err(crate::input::length(
            "setCover map",
            &count.to_string(),
            map.len(),
        ));
    }
    COVER.set(map);
    Ok(())
}

/// The map at a place, metres east and north of the Eye: grass, needles, rushes, and how the land hollows there.
pub(crate) fn at(east: f32, north: f32) -> [f32; CHANNELS] {
    COVER.with_borrow(|map| {
        if map.is_empty() {
            return [1., 0., 0., 128. / 255.];
        }
        let row = ((1. + east.hypot(north) / R0 as f32).ln() / DU as f32).min(RINGS as f32 - 0.001);
        let column = if east == 0. && north == 0. {
            0.
        } else {
            (-north).atan2(east) / DU as f32
        };
        let (i, w) = (row as usize, column - column.floor());
        let j = (column.floor() as isize).rem_euclid(COLUMNS as isize) as usize;
        std::array::from_fn(|channel| {
            let at = |ring: usize, column: usize| {
                let texel = (column % COLUMNS) * (RINGS + 1) + ring;
                f32::from(map[texel * CHANNELS + channel]) / 255.
            };
            let ring = |i| mix(at(i, j), at(i, j + 1), w);
            mix(ring(i), ring(i + 1), row - i as f32)
        })
    })
}
