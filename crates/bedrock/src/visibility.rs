//! A moving window on a fixed angular lattice. Slots are addressed modulo the
//! window width, so panning replaces only the strips that come into view.
use std::f32::consts::{FRAC_PI_2, TAU};

pub const TILE: u32 = 128;
const SIDE: i32 = 24;
pub const CACHE_SIDE: u32 = TILE * SIDE as u32;
pub const BYTES: u32 = CACHE_SIDE * CACHE_SIDE * 4;
pub const SLOTS: usize = (SIDE * SIDE) as usize;

#[derive(PartialEq)]
pub enum Mode { Direct, Lit, Surface }

impl Mode {
    pub fn choose(flags: u32, last: Option<[f32; 3]>, view: [f32; 3], light_changed: bool) -> Self {
        if flags & (4 | 8 | 16 | 32 | 64) != 0 { return Self::Direct; }
        if flags & 512 != 0 { return Self::Surface; }
        if flags & (128 | 256) != 0 { return Self::Lit; }

        // Cache whatever will survive another frame of the current interaction.
        // Rebuilding either representation on every pinch or simultaneous
        // light and view change costs more than answering the rays directly.
        match last {
            Some(v) if light_changed && v == view => Self::Surface,
            Some(v) if light_changed || v[2] != view[2] => Self::Direct,
            _ => Self::Lit,
        }
    }
}

pub struct Visibility {
    footprint: f32,
    surface: Option<[f32; 4]>,
    pub builds: u32,
    resident: [Option<[i32; 2]>; SLOTS],
    pub pending: Vec<[i32; 2]>,
    pub filled: u32,
}

impl Visibility {
    pub fn new() -> Self {
        Self { footprint: 0.0, surface: None, builds: 0, resident: [None; SLOTS], pending: Vec::with_capacity(SLOTS), filled: 0 }
    }

    // Both representations occupy the same bytes. A surface is tied to
    // the exact projection. A lit tile survives turns, but not a light edit.
    pub fn relight(&mut self) { self.footprint = 0.0; }

    pub fn resize(&mut self) {
        self.surface = None;
        self.relight();
    }

    // Called only after acquiring a frame. Every pending tile will be written
    // before any fragment reads it, in the same command buffer.
    pub fn request(&mut self, look: [f32; 4], pixel: f32, size: [u32; 2], mode: Mode) -> [f32; 4] {
        self.pending.clear();
        if mode == Mode::Direct { return [0.0; 4]; }
        if mode == Mode::Surface {
            let [w, h] = size;
            if w * h > BYTES / 8 { return [0.0; 4]; }
            if self.surface != Some(look) {
                self.surface = Some(look);
                self.footprint = 0.0;
                self.builds += 1;
            }
            return [0.0, h as f32, 2.0, w as f32];
        }
        let [yaw, pitch, half_height, aspect] = look;
        let half_fov = half_height.atan();
        if pitch.abs() + half_fov >= FRAC_PI_2 {
            return [0.0; 4];
        }
        // Whole revolutions must wrap to the same physical slot. Keep samples
        // at least as dense as the centre pixel, with no per-frame rescaling.
        let periods = (TAU / (pixel * CACHE_SIDE as f32)).ceil() as i32;
        let columns = periods * CACHE_SIDE as i32;
        let scale = columns as f32 / TAU;
        let width = half_height * aspect;
        let span = width.atan2(pitch.cos() - pitch.sin().abs() * half_height);
        // The upper and lower edges reach their extreme latitude either at
        // the centre or at a corner, where elevation bends towards the equator.
        let corner = |e: f32| (e.sin() / (1.0 + (width * half_fov.cos()).powi(2)).sqrt()).asin();
        let top = pitch + half_fov;
        let bottom = pitch - half_fov;
        let yaw = yaw.rem_euclid(TAU);
        let tile = |angle: f32, guard: f32| ((angle * scale + guard) / TILE as f32).floor() as i32;
        let x0 = tile(yaw - span, -2.0);
        let x1 = tile(yaw + span, 2.0);
        let y0 = tile(bottom.min(corner(bottom)), -2.0);
        let y1 = tile(top.max(corner(top)), 2.0);
        // A larger request would alias two visible tiles. Use the direct
        // solver instead, preserving the last useful window for the return.
        if x1 - x0 >= SIDE || y1 - y0 >= SIDE {
            return [0.0; 4];
        }
        if self.footprint != pixel {
            self.surface = None;
            self.footprint = pixel;
            self.resident.fill(None);
        }
        for y in y0..=y1 {
            for x in x0..=x1 {
                let key = [x.rem_euclid(columns / TILE as i32), y];
                let slot = (y.rem_euclid(SIDE) * SIDE + x.rem_euclid(SIDE)) as usize;
                if self.resident[slot] != Some(key) {
                    self.resident[slot] = Some(key);
                    self.pending.push(key);
                }
            }
        }
        self.filled += self.pending.len() as u32;
        [scale, columns as f32, 1.0, 0.0]
    }
}
