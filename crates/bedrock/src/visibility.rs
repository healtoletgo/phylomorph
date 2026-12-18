//! One directory per baked scene and fixed eye. The eye is at the origin of
//! the polar store, EYE_HEIGHT above node(0,0). A new bake owns fresh pools.
use std::{
    collections::HashMap,
    f32::consts::{FRAC_PI_2, TAU},
};

pub const TILE: u32 = 128;
const AREA: u32 = (TILE + 1) * (TILE + 1); // shared edge with right and upper neighbours
/// Pages the fine response pool holds; the resident coarse level takes the rest of the old 992 so the
/// response buffer stays under the 128 MB binding limit a phone reports.
const RESPONSES: u32 = 992 - COARSE_PAGES;
/// The resident coarse level: this many tiles a turn (2,048 samples around), rows from COARSE_Y0 up, never evicted.
pub const COARSE: i32 = 16; // bedrock.wgsl COARSE
pub const COARSE_Y0: i32 = -4;
const COARSE_ROWS: i32 = 6;
const COARSE_PAGES: u32 = (COARSE * COARSE_ROWS) as u32;
/// A frame makes at most this many pages, nearest the view's centre first; the rest draw from the coarse level.
const RESPONSE_BUDGET: u32 = 32;
const COLOR_BUDGET: u32 = 64;
/// A page just made is drawn with a blur that eases to nothing over this many frames (bedrock.wgsl FOCUS).
const FOCUS: u32 = 8;
/// Frame numbers wrap here, as the shader's do.
pub const FRAME_MASK: u32 = 0xFF_FFFF;
// The colour atlas holds a whole steady turn at phone size (1179 x 2013: about 1,730 pages).
pub const ATLAS_COLUMNS: u32 = 32;
pub const ATLAS_ROWS: u32 = 60;
const COLORS: u32 = ATLAS_COLUMNS * ATLAS_ROWS;
const RESPONSE_BYTES: u32 = 2 * (RESPONSES + COARSE_PAGES) * AREA * 4;
/// Word offset of the coarse level: contiguous after the fine pool.
const COARSE_BASE: u32 = 2 * RESPONSES * AREA;
/// Responses plus colour atlas.
pub const BYTES: u32 = RESPONSE_BYTES + COLORS * AREA * 4;
pub const LIST_BYTES: u64 = (2 * RESPONSES + COLORS) as u64 * 16;

type Key = [i32; 3]; // tiles per revolution, wrapped azimuth, signed elevation
type Page = [i32; 4]; // azimuth, elevation, response word offset and atlas slot

/// Where the eye looks: the window's tiles per revolution and centre page.
#[derive(Clone, Copy)]
struct View {
    period: i32,
    x: i32,
    y: i32,
}

/// Larger is farther: other detail levels first (farthest level first), then
/// wrapped azimuth as a share of the turn, then elevation.
fn distance([period, x, y]: Key, view: View) -> (bool, i32, i64, i32) {
    let level = (period - view.period).abs();
    let d = (x - view.x).rem_euclid(period);
    let az = d.min(period - d) as i64 * 1_000_000 / period as i64;
    (level != 0, level, az, (y - view.y).abs())
}

#[derive(Default)]
struct Pool {
    slots: HashMap<Key, usize>,
    ages: Vec<(Key, u64)>,
    /// the frame each slot's page was made, and the frame being drawn
    born: Vec<u32>,
    now: u32,
    hits: u32,
    evictions: u32,
}

impl Pool {
    fn clear(&mut self) {
        self.slots.clear();
        self.ages.clear();
        self.born.clear();
    }

    // Touch all visible residents before allocating misses so scrolling in
    // either direction cannot displace a page used later in the same draw.
    fn touch(&mut self, key: Key, tick: u64) {
        if let Some(&i) = self.slots.get(&key) {
            self.ages[i].1 = tick;
        }
    }

    // When full, evicts the resident not used this frame that is farthest
    // from where the eye looks (see `distance`), never the least recent: a
    // turn larger than the pool would then evict every page just before it
    // comes round again.
    fn get(&mut self, key: Key, tick: u64, capacity: u32, view: View) -> (u32, bool) {
        if let Some(&i) = self.slots.get(&key) {
            self.hits += 1;
            return (i as u32, false);
        }
        let i = if self.ages.len() < capacity as usize {
            self.ages.push((key, tick));
            self.born.push(self.now);
            self.ages.len() - 1
        } else {
            let (i, &(old, age)) = self
                .ages
                .iter()
                .enumerate()
                .filter(|(_, p)| p.1 < tick)
                .max_by_key(|(_, p)| distance(p.0, view))
                .expect("a pool holds at least one page the frame does not need");
            debug_assert!(age < tick);
            self.slots.remove(&old);
            self.evictions += 1;
            self.ages[i] = (key, tick);
            self.born[i] = self.now;
            i
        };
        self.slots.insert(key, i);
        (i as u32, true)
    }
}

#[derive(Clone, Copy, PartialEq)]
struct Window {
    period: i32,
    pages: [i32; 4],
    resolved: bool,
}

impl Window {
    fn new(look: [f32; 4], pixel: f32, resolve: bool) -> Option<Self> {
        let [yaw, pitch, half_height, aspect] = look;
        let half_fov = half_height.atan();
        if pitch.abs() + half_fov >= FRAC_PI_2 {
            return None;
        }
        // Four levels per octave. Round up so even the coarsest request
        // within a level has at least one sample per centre pixel.
        let demand = TAU / (pixel * TILE as f32);
        let period = ((demand.log2() * 4.0).ceil() * 0.25).exp2().ceil() as i32;
        let scale = (period * TILE as i32) as f32 / TAU;
        let width = half_height * aspect;
        let span = width.atan2(pitch.cos() - pitch.sin().abs() * half_height);
        let corner = |e: f32| (e.sin() / (1.0 + (width * half_fov.cos()).powi(2)).sqrt()).asin();
        let top = pitch + half_fov;
        let bottom = pitch - half_fov;
        let yaw = yaw.rem_euclid(TAU);
        let tile = |angle: f32, guard: f32| ((angle * scale + guard) / TILE as f32).floor() as i32;
        let x0 = tile(yaw - span, -2.0);
        let y0 = tile(bottom.min(corner(bottom)), -2.0);
        let w = tile(yaw + span, 2.0) - x0 + 1;
        let h = tile(top.max(corner(top)), 2.0) - y0 + 1;
        if w > period || w * h > RESPONSES as i32 {
            return None;
        }
        Some(Self {
            period,
            pages: [x0, y0, w, h],
            resolved: resolve && w * h <= COLORS as i32,
        })
    }
}

#[derive(Default)]
pub struct Visibility {
    horizon: Vec<f32>,
    analytic: u32,
    skipped: u32,
    response: Pool,
    color: Pool,
    tick: u64,
    last: Option<Window>,
    /// rows of the coarse level that hold land (the rest is sky), and how many the land reaches in all
    coarse_rows: i32,
    pub coarse_wanted: i32,
    /// pages left undrawn at full detail by the last request: the frame must be asked again
    pub incomplete: bool,
    /// the frame being drawn, and the frame after which no page is still coming into focus
    pub frame: u32,
    focus_until: u32,
    pub settling: bool,
    pub list: Vec<Page>,
    pub jobs: [u32; 4],
    pub pages: [i32; 4],
    pub filled: u32,
    pub builds: u32,
    invalidated: u32,
    frames: [u32; 3],
}

impl Visibility {
    pub fn response_bytes(&self) -> u32 {
        RESPONSE_BYTES
    }

    pub fn set_horizon(&mut self, slopes: &[f32]) {
        self.horizon = slopes.iter().map(|s| s.atan() / TAU).collect();
        // rows up to the highest one with a cell not wholly above the land
        let top = (COARSE_Y0..COARSE_Y0 + 2 * COARSE)
            .rev()
            .find(|&y| (0..COARSE).any(|x| !self.above_land([COARSE, x, y])))
            .unwrap_or(COARSE_Y0);
        self.coarse_wanted = top - COARSE_Y0 + 1;
        self.coarse_rows = self.coarse_wanted.min(COARSE_ROWS);
    }

    /// The coarse level's pages to build once, as directory entries: azimuth, elevation, word offset.
    pub fn coarse_list(&self) -> Vec<Page> {
        (0..self.coarse_rows * COARSE)
            .map(|i| [i % COARSE, COARSE_Y0 + i / COARSE, (COARSE_BASE + i as u32 * 2 * AREA) as i32, -1])
            .collect()
    }

    /// For the shader: where the coarse level starts (words), its rows, its lowest row.
    pub fn coarse(&self) -> [i32; 4] {
        [COARSE_BASE as i32, self.coarse_rows, COARSE_Y0, 0]
    }

    // Polar store angles start at east. The camera starts at north.
    // Include the right gutter and guard rounding at both azimuth endpoints.
    fn above_land(&self, [period, x, y]: Key) -> bool {
        let n = self.horizon.len() as i32;
        let column = |i: i32| (i as f32 / period as f32 - 0.25) * n as f32;
        let lo = (column(x) - 0.001).floor() as i32;
        let hi = (column(x + 1) + 0.001).floor() as i32;
        let bottom = y as f32 / period as f32;
        (lo..=hi).all(|j| self.horizon[j.rem_euclid(n) as usize] + 0.00001 < bottom)
    }

    pub fn clear(&mut self) {
        self.relight();
        self.response.clear();
        self.last = None;
    }

    pub fn relight(&mut self) {
        self.invalidated += self.color.slots.len() as u32;
        self.color.clear();
        if self.last.is_some_and(|w| w.resolved) {
            self.last = None;
        }
    }

    pub fn stats(&self) -> Vec<u32> {
        let used = 2 * self.response.slots.len() + self.color.slots.len();
        vec![
            self.response.hits,
            self.color.hits,
            self.response.evictions,
            self.color.evictions,
            self.invalidated,
            used as u32 * AREA * 4,
            self.frames[0],
            self.frames[1],
            self.frames[2],
            self.analytic,
        ]
    }

    // Only after acquiring a frame. A directory upload is needed only when
    // the visible rectangle or its representation changes.
    pub fn request(&mut self, look: [f32; 4], pixel: f32, flags: u32, changing: bool) -> [f32; 4] {
        self.list.clear();
        self.jobs = [0; 4];
        self.incomplete = false;
        self.frame = (self.frame + 1) & FRAME_MASK;
        self.response.now = self.frame;
        self.settling = self.frame.wrapping_sub(self.focus_until) & FRAME_MASK > FRAME_MASK / 2;
        if flags & (4 | 8 | 16 | 32 | 64) != 0 {
            return [0.0; 4];
        }
        let resolve = flags & 512 == 0 && (flags & 256 != 0 || !changing);
        let Some(window) = Window::new(look, pixel, resolve) else {
            self.frames[2] += 1;
            return [0.0; 4];
        };
        let Window {
            period,
            pages,
            resolved,
        } = window;
        let [x0, y0, w, h] = pages;
        let count = (w * h) as u32;
        if count > RESPONSES {
            self.frames[2] += 1;
            return [0.0; 4];
        }
        let columns = (period * TILE as i32) as f32;
        let mode = if resolved { 1 } else { 2 };
        self.frames[mode - 1] += 1;
        let cache = [columns / TAU, columns, mode as f32, 0.0];
        if self.last == Some(window) {
            if resolved {
                self.color.hits += count;
            } else {
                self.analytic += self.skipped;
                self.response.hits += count - self.skipped;
            }
            return cache;
        }
        self.skipped = 0;
        self.last = None;
        self.pages = pages;
        self.tick += 1;
        let view = View {
            period,
            x: x0 + w / 2,
            y: y0 + h / 2,
        };
        let keys: Vec<Key> = (y0..y0 + h)
            .flat_map(|y| (x0..x0 + w).map(move |x| [period, x.rem_euclid(period), y]))
            .collect();
        for &key in &keys {
            if resolved {
                self.color.touch(key, self.tick);
            }
            self.response.touch(key, self.tick);
        }
        // Directory first, then the two compact dispatch lists. A colour
        // hit can outlive its source and never needs that source rebuilt.
        // Nearest the view's centre first; a page past the frame's budget is
        // marked -1 and drawn from the coarse level, and the window is asked again.
        let mut order: Vec<usize> = (0..keys.len()).collect();
        order.sort_by_key(|&i| distance(keys[i], view));
        self.list.resize(count as usize, [0; 4]);
        let (mut made_responses, mut made_colors, mut missing) = (0, 0, 0);
        for i in order {
            let key = keys[i];
            let [_, x, y] = key;
            let mut page = [x, y, -1, -1];
            let land = !self.above_land(key);
            if resolved {
                if self.color.slots.contains_key(&key) {
                    page[3] = self.color.get(key, self.tick, COLORS, view).0 as i32;
                    self.list[i] = page;
                    continue;
                }
                let needs_response = land && !self.response.slots.contains_key(&key);
                if made_colors >= COLOR_BUDGET || (needs_response && made_responses >= RESPONSE_BUDGET) {
                    missing += 1;
                    self.list[i] = page;
                    continue;
                }
                page[3] = self.color.get(key, self.tick, COLORS, view).0 as i32;
                made_colors += 1;
            }
            if !land {
                page[2] = -2;
                self.list[i] = page;
                self.skipped += 1;
                continue;
            }
            if !resolved && !self.response.slots.contains_key(&key) && made_responses >= RESPONSE_BUDGET {
                missing += 1;
                self.list[i] = page;
                continue;
            }
            let (slot, fresh) = self.response.get(key, self.tick, RESPONSES, view);
            page[2] = (slot * 2 * AREA) as i32;
            if !resolved {
                // the frame this page was made, for the shader's focus
                page[3] = self.response.born[slot as usize] as i32;
            }
            self.list[i] = page;
            if fresh {
                made_responses += 1;
                self.focus_until = (self.frame + FOCUS) & FRAME_MASK;
                self.list.push(page);
            }
        }
        self.incomplete = missing > 0;
        self.settling = self.frame.wrapping_sub(self.focus_until) & FRAME_MASK > FRAME_MASK / 2;
        if missing == 0 {
            self.last = Some(window);
        }
        self.analytic += self.skipped;
        let start = self.list.len() as u32;
        if resolved {
            for i in 0..count as usize {
                let page = self.list[i];
                if page[2] != -1 {
                    self.list.push(page);
                }
            }
        }
        self.jobs = [count, start, start - count, self.list.len() as u32 - start];
        self.filled += self.jobs[2];
        self.builds += self.jobs[3];
        cache
    }
}
