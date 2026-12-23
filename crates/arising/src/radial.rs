use wasm_bindgen::prelude::*;

const COLUMNS: usize = 556;
const RINGS: usize = 912;
const DU: f64 = std::f64::consts::TAU / COLUMNS as f64;
const R0: f64 = 2.0;
const NEAR: f64 = 0.3;
const FAR: f64 = 60_000.0;
const SEA: f64 = -13.65;
const CLEARANCE: f64 = 1.7;

/// The terrain's layout, which radial.js packs and its shaders read: columns, rings, R0, sea level, the Eye's clearance.
#[wasm_bindgen(js_name=terrainLayout)]
pub fn terrain_layout() -> Vec<f64> {
    vec![COLUMNS as f64, RINGS as f64, R0, SEA, CLEARANCE]
}

#[derive(Clone, Copy)]
struct Azimuth {
    first: usize,
    next: usize,
    weight: f64,
    east: f64,
    north: f64,
}

impl Azimuth {
    fn new(east: f64, north: f64) -> Self {
        let column = (-north).atan2(east) / DU;
        let first = (column.floor() as isize).rem_euclid(COLUMNS as isize) as usize;
        Self {
            first,
            next: (first + 1) % COLUMNS,
            weight: column - column.floor(),
            east,
            north,
        }
    }
}

fn lerp(a: f64, b: f64, t: f64) -> f64 {
    a + (b - a) * t
}

#[derive(Clone, Copy)]
struct Ring {
    radius: f64,
    height: f64,
    azimuth_slope: f64,
}

struct Cell {
    inner: Ring,
    outer: Ring,
    logarithmic: bool,
}

impl Cell {
    fn fraction(&self, radius: f64) -> f64 {
        let offset = radius - self.inner.radius;
        if self.logarithmic {
            (offset / (self.inner.radius + R0)).ln_1p() / DU
        } else {
            offset / (self.outer.radius - self.inner.radius)
        }
    }

    fn first_contact(&self, eye: f64, slope: f64, lo: f64, hi: f64) -> Option<f64> {
        let rise = self.outer.height - self.inner.height;
        let gap = |r: f64| slope.mul_add(r, eye - self.inner.height - rise * self.fraction(r));
        let low_gap = gap(lo);
        if low_gap <= 0.0 {
            return Some(lo);
        }
        let high_gap = gap(hi);
        if !self.logarithmic {
            return (high_gap <= 0.0).then(|| lerp(lo, hi, low_gap / (low_gap - high_gap)));
        }
        // A rising log curve can touch and leave the ray between two positive
        // endpoint gaps. Check the only possible interior minimum before bisecting.
        let mut upper = hi;
        if high_gap > 0.0 {
            if rise <= 0.0 || slope <= 0.0 {
                return None;
            }
            upper = rise / (DU * slope) - R0;
            if upper <= lo || upper >= hi || gap(upper) > 0.0 {
                return None;
            }
        }
        let mut lower = lo;
        for _ in 0..32 {
            let mid = 0.5 * (lower + upper);
            if gap(mid) <= 0.0 {
                upper = mid;
            } else {
                lower = mid;
            }
        }
        Some(upper)
    }
}

fn flat_contact(eye: f64, slope: f64, height: f64, lo: f64, hi: f64) -> Option<f64> {
    if slope.mul_add(lo, eye - height) <= 0.0 {
        return Some(lo);
    }
    if slope < 0.0 {
        let r = (height - eye) / slope;
        if r <= hi {
            return Some(r);
        }
    }
    None
}

#[wasm_bindgen]
pub struct Terrain {
    heights: Vec<f32>,
    radii: Vec<f64>,
    eye: f64,
}

#[wasm_bindgen]
impl Terrain {
    #[wasm_bindgen(constructor)]
    pub fn new(heights: &[f32]) -> Result<Self, JsError> {
        let count = COLUMNS * (RINGS + 1);
        if heights.len() != count {
            return Err(crate::input::length(
                "Terrain heights",
                &count.to_string(),
                heights.len(),
            ));
        }
        if let Some(i) = heights.iter().position(|h| !h.is_finite()) {
            return Err(JsError::new(&format!(
                "Terrain height[{i}] is {}. Supply a finite height in metres.",
                heights[i]
            )));
        }
        Ok(Self {
            heights: heights.to_vec(),
            radii: (0..=RINGS).map(|i| R0 * (i as f64 * DU).exp_m1()).collect(),
            eye: heights[0] as f64 + CLEARANCE,
        })
    }

    // Diagnostic copy on demand for comparing observation strategies.
    pub fn samples(&self) -> Vec<f32> {
        self.heights.clone()
    }

    /// Height of the upper surface at metres east and north from the eye.
    pub fn height(&self, x: f32, z: f32, logarithmic: bool) -> f32 {
        let (x, z) = (x as f64, z as f64);
        let radius = x.hypot(z);
        if radius == 0.0 {
            return (self.heights[0] as f64).max(SEA) as f32;
        }
        let a = Azimuth::new(x / radius, z / radius);
        self.surface(radius, a, logarithmic)[0] as f32
    }

    /// Signed ray distance (land negative, sea positive, sky zero), height and east/north slopes.
    pub fn hit(&self, direction: &[f32], logarithmic: bool) -> Result<Vec<f32>, JsError> {
        let &[x, y, z] = direction else {
            return Err(crate::input::length(
                "Terrain.hit direction",
                "3",
                direction.len(),
            ));
        };
        let (x, y, z) = (x as f64, y as f64, z as f64);
        let horizontal = x.hypot(z);
        let length = horizontal.hypot(y);
        if length == 0.0 || !length.is_finite() {
            return Err(JsError::new(&format!(
                "Terrain.hit received [{x}, {y}, {z}]. Supply a finite nonzero direction."
            )));
        }
        Ok(self.trace(x, y, z, horizontal, length, logarithmic))
    }
    fn trace(
        &self,
        x: f64,
        y: f64,
        z: f64,
        horizontal: f64,
        length: f64,
        logarithmic: bool,
    ) -> Vec<f32> {
        if horizontal == 0.0 {
            let ground = self.heights[0] as f64;
            let height = ground.max(SEA);
            return flat_contact(self.eye, y / length, height, NEAR, FAR)
                .map_or_else(|| vec![0.0; 4], |t| Self::record(t, [height, 0.0, 0.0]));
        }

        let a = Azimuth::new(x / horizontal, z / horizontal);
        let horizontal = horizontal / length;
        let slope = (y / length) / horizontal;
        let near = NEAR * horizontal;
        let far = FAR * horizontal;
        let sea = flat_contact(self.eye, slope, SEA, near, far);
        let limit = sea.unwrap_or(far);
        let base = self.index(near);
        let mut inner = self.ring(base, a);
        for i in base..RINGS {
            let outer = self.ring(i + 1, a);
            let lo = near.max(inner.radius);
            let hi = limit.min(outer.radius);
            if hi < lo {
                break;
            }
            let cell = Cell {
                inner,
                outer,
                logarithmic,
            };
            if let Some(r) = cell.first_contact(self.eye, slope, lo, hi) {
                return Self::record(r / horizontal, self.surface(r, a, logarithmic));
            }
            inner = outer;
        }
        let end = self.ring(RINGS, a);
        let lo = near.max(end.radius);
        if lo <= limit {
            if let Some(r) = flat_contact(self.eye, slope, end.height, lo, limit) {
                return Self::record(r / horizontal, self.surface(r, a, logarithmic));
            }
        }
        sea.map_or_else(
            || vec![0.0; 4],
            |r| Self::record(r / horizontal, [SEA, 0.0, 0.0]),
        )
    }
}

impl Terrain {
    fn record(t: f64, [h, sx, sz]: [f64; 3]) -> Vec<f32> {
        let distance = if h as f32 > SEA as f32 { -t } else { t };
        vec![distance as f32, h as f32, sx as f32, sz as f32]
    }

    fn index(&self, radius: f64) -> usize {
        (self.radii.partition_point(|r| *r <= radius) - 1).min(RINGS)
    }

    fn ring(&self, i: usize, a: Azimuth) -> Ring {
        let row = i * COLUMNS;
        let first = self.heights[row + a.first] as f64;
        let next = self.heights[row + a.next] as f64;
        Ring {
            radius: self.radii[i],
            height: lerp(first, next, a.weight),
            azimuth_slope: (next - first) / DU,
        }
    }

    fn surface(&self, radius: f64, a: Azimuth, logarithmic: bool) -> [f64; 3] {
        let i = self.index(radius);
        let inner = self.ring(i, a);
        let outer = self.ring((i + 1).min(RINGS), a);
        let (height, radial, azimuth) = if i == RINGS {
            (inner.height, 0.0, inner.azimuth_slope / radius)
        } else {
            let t = Cell {
                inner,
                outer,
                logarithmic,
            }
            .fraction(radius);
            let spacing = if logarithmic {
                DU * (radius + R0)
            } else {
                outer.radius - inner.radius
            };
            (
                lerp(inner.height, outer.height, t),
                (outer.height - inner.height) / spacing,
                lerp(inner.azimuth_slope, outer.azimuth_slope, t) / radius,
            )
        };
        if height as f32 <= SEA as f32 {
            [SEA, 0.0, 0.0]
        } else {
            // Columns increase clockwise from east toward south.
            [
                height,
                radial * a.east + azimuth * a.north,
                radial * a.north - azimuth * a.east,
            ]
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn flat(height: f32) -> Vec<f32> {
        vec![height; COLUMNS * (RINGS + 1)]
    }

    #[test]
    fn intersects_both_reconstructions_at_their_own_height() {
        let mut heights = flat(0.0);
        for i in 101..=RINGS {
            heights[i * COLUMNS..(i + 1) * COLUMNS].fill(3.4);
        }
        let terrain = Terrain::new(&heights).unwrap();
        let linear = terrain.hit(&[1.0, 0.0, 0.0], false).unwrap();
        let log = terrain.hit(&[1.0, 0.0, 0.0], true).unwrap();
        let ri = terrain.radii[100];
        let ro = terrain.radii[101];
        assert!((f64::from(-linear[0]) - (ri + ro) / 2.0).abs() < 1.0e-6);
        assert!((f64::from(-log[0]) - (((ri + R0) * (ro + R0)).sqrt() - R0)).abs() < 1.0e-6);
        assert!(log[0] > linear[0]);
        assert!((terrain.height(-linear[0], 0.0, false) - 1.7).abs() < 1.0e-5);
        assert!((terrain.height(-log[0], 0.0, true) - 1.7).abs() < 1.0e-5);
    }

    #[test]
    fn checks_interior_log_minimum_before_skipping_cell() {
        let inner = Ring {
            radius: 10.0,
            height: 0.0,
            azimuth_slope: 0.0,
        };
        let end = (inner.radius + R0) * DU.exp() - R0;
        let middle = (inner.radius + end) / 2.0;
        let slope = 0.5;
        let height = DU * slope * (middle + R0);
        let outer = Ring {
            radius: end,
            height,
            azimuth_slope: 0.0,
        };
        let log = Cell {
            inner,
            outer,
            logarithmic: true,
        };
        let linear = Cell {
            inner,
            outer,
            logarithmic: false,
        };
        let tangent = height * log.fraction(middle) - slope * middle;
        let eye = tangent - 0.00002;
        let hit = log.first_contact(eye, slope, inner.radius, end).unwrap();
        assert!(hit > inner.radius && hit < middle);
        assert!(linear
            .first_contact(eye, slope, inner.radius, end)
            .is_none());
        let tangent_hit = log
            .first_contact(tangent, slope, inner.radius, end)
            .unwrap();
        assert!((tangent_hit - middle).abs() < 1e-6);
    }

    #[test]
    fn wraps_azimuth_and_points_slopes_north() {
        let mut heights = flat(0.0);
        for row in heights.as_chunks_mut::<COLUMNS>().0.iter_mut().skip(1) {
            row[1] = -1.0;
            row[COLUMNS - 1] = 1.0;
        }
        let terrain = Terrain::new(&heights).unwrap();
        for logarithmic in [true, false] {
            assert_eq!(terrain.height(1.0, 0.0, logarithmic), 0.0);
            let hits =
                [-0.00001, 0.00001].map(|z| terrain.hit(&[1.0, -1.0, z], logarithmic).unwrap());
            assert!(hits[0][1] < 0.0 && hits[1][1] > 0.0);
            assert!(hits.iter().all(|h| h[0] < 0.0 && h[3] > 0.0));
        }
    }

    #[test]
    fn handles_clips_vertical_rays_and_sea_ties() {
        let mut heights = flat(0.0);
        let terrain = Terrain::new(&heights).unwrap();
        assert_eq!(
            terrain.hit(&[0.0, -3.0, 0.0], true).unwrap(),
            [-1.7, 0.0, 0.0, 0.0]
        );
        assert_eq!(terrain.hit(&[0.0, 3.0, 0.0], true).unwrap(), [0.0; 4]);
        assert_eq!(
            terrain.hit(&[1.0, -0.000001, 0.0], false).unwrap(),
            [0.0; 4]
        );
        let hit = terrain.hit(&[1.0, -0.0000284, 0.0], false).unwrap();
        assert!(hit[0] < -(terrain.radii[RINGS] as f32) && hit[0] > -(FAR as f32));

        heights[COLUMNS..].fill(SEA as f32);
        let terrain = Terrain::new(&heights).unwrap();
        let hit = terrain.hit(&[1.0, -0.1, 0.0], true).unwrap();
        assert!(hit[0] > 150.0);
        assert_eq!(hit[1..], [SEA as f32, 0.0, 0.0]);

        heights[COLUMNS..].fill(2.0);
        let terrain = Terrain::new(&heights).unwrap();
        assert_eq!(
            terrain.hit(&[1.0, 0.0, 0.0], true).unwrap(),
            [-0.3, 2.0, 0.0, 0.0]
        );
    }
}
