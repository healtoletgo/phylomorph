use crate::day::{Daylight, SKY_INPUTS};
use crate::expr::*;
use crate::sky::{disc_coverage, disc_distance, disc_edges, Direction};
use glam::Vec3;

const CAPACITY: usize = 8;
const RECORD_WIDTH: usize = 7;
const BINDINGS: usize = 6;
pub const SLOTS: usize = CAPACITY * BINDINGS;
pub const INPUTS: usize = SKY_INPUTS + SLOTS;

#[derive(Clone, Copy)]
struct Moon {
    bearing: f32,
    elevation: f32,
    centre: Vec3,
    right: Vec3,
    up: Vec3,
    radius: f32,
    inverse_scale: f32,
    tint: Vec3,
    source: Option<usize>,
    filter_edge: Option<f32>,
    source_direction: Option<Vec3>,
}

pub struct Moons {
    records: Vec<Moon>,
    cached: [[f32; 4]; CAPACITY * BINDINGS],
    observation: Option<(f32, Vec3)>,
}

impl Default for Moons {
    fn default() -> Self {
        Self {
            records: Vec::new(),
            cached: [[0.; 4]; CAPACITY * BINDINGS],
            observation: None,
        }
    }
}

/// `setMoons` for every class: a sky built without moons says so; a bad record says which.
pub fn set(
    moons: Option<&mut Moons>,
    operation: &str,
    data: &[f32],
) -> Result<(), wasm_bindgen::JsError> {
    let Some(moons) = moons else {
        return Err(wasm_bindgen::JsError::new(&format!(
            "{operation} was built without moons. Build it with its moons or eye constructor."
        )));
    };
    moons
        .replace(data)
        .map_err(|e| wasm_bindgen::JsError::new(&format!("{operation}: {e}")))
}

impl Moons {
    /// Replace every moon record; on a bad record nothing changes and the error says which and why.
    pub fn replace(&mut self, data: &[f32]) -> Result<(), String> {
        const FIX: &str = "Send records of [bearing, elevation, radius, red, green, blue, source].";
        let (records_input, remainder) = data.as_chunks::<RECORD_WIDTH>();
        let count = records_input.len();
        if count > CAPACITY || !remainder.is_empty() {
            return Err(format!(
                "moon records hold {} numbers; expected a multiple of {RECORD_WIDTH} making at most {CAPACITY} moons. {FIX}",
                data.len()
            ));
        }
        let mut records = Vec::with_capacity(count);
        for (index, record) in records_input.iter().enumerate() {
            let [bearing, elevation, radius, r, g, b, source] = *record;
            let tint = Vec3::new(r, g, b);
            let bad = |field: &str, rule: &str, value: f32| {
                Err(format!(
                    "moon record {index}: {field} = {value}, expected {rule}. {FIX}"
                ))
            };
            for (field, value) in [
                "bearing",
                "elevation",
                "radius",
                "red",
                "green",
                "blue",
                "source",
            ]
            .into_iter()
            .zip(*record)
            {
                if !value.is_finite() {
                    return bad(field, "a finite number", value);
                }
            }
            if radius <= 0. || radius >= 90. {
                return bad("radius", "degrees above 0 and below 90", radius);
            }
            for (field, value) in [("red", r), ("green", g), ("blue", b)] {
                if value < 0. {
                    return bad(field, "0 or more", value);
                }
            }
            if source != -1. && (source.fract() != 0. || source < 0. || source >= count as f32) {
                return bad("source", "-1 or the index of another record", source);
            }
            let previous = self.records.get(index);
            let same_basis =
                previous.filter(|old| old.bearing == bearing && old.elevation == elevation);
            let (centre, right, up) = if let Some(old) = same_basis {
                (old.centre, old.right, old.up)
            } else {
                let centre = Direction::degrees(bearing, elevation).0;
                let axis = if centre.y.abs() < 0.99 {
                    Vec3::Y
                } else {
                    Vec3::Z
                };
                let right = axis.cross(centre).normalize();
                (centre, right, centre.cross(right))
            };
            let radius = radius.to_radians();
            let same_radius = previous.filter(|old| old.radius == radius);
            let inverse_scale =
                same_radius.map_or_else(|| radius.sin().recip(), |old| old.inverse_scale);
            if !inverse_scale.is_finite() {
                return bad(
                    "radius",
                    "a radius whose sine is finite",
                    radius.to_degrees(),
                );
            }
            records.push(Moon {
                bearing,
                elevation,
                centre,
                right,
                up,
                radius,
                inverse_scale,
                tint,
                source: (source >= 0.).then_some(source as usize),
                filter_edge: same_radius.and_then(|old| old.filter_edge),
                source_direction: same_basis.and_then(|old| old.source_direction),
            });
        }
        self.records = records;
        self.observation = None;
        Ok(())
    }

    pub fn bindings(&mut self, edge: f32, sun: Vec3) -> &[[f32; 4]] {
        if self.observation == Some((edge, sun)) {
            return &self.cached;
        }
        self.observation = Some((edge, sun));
        let centres: [Vec3; CAPACITY] = std::array::from_fn(|index| {
            self.records
                .get(index)
                .map_or(Vec3::ZERO, |moon| moon.centre)
        });
        for (index, slots) in self
            .cached
            .as_chunks_mut::<BINDINGS>()
            .0
            .iter_mut()
            .enumerate()
        {
            let Some(moon) = self.records.get_mut(index) else {
                slots.fill([0.; 4]);
                continue;
            };
            slots[0] = moon.centre.extend(0.).to_array();
            slots[1] = (moon.right * moon.inverse_scale).extend(0.).to_array();
            slots[2] = (moon.up * moon.inverse_scale).extend(0.).to_array();
            slots[4] = moon.tint.extend(0.).to_array();
            let source = moon.source.map_or(sun, |i| centres[i]);
            if moon.source_direction != Some(source) {
                moon.source_direction = Some(source);
                slots[3] = [
                    moon.right.dot(source),
                    moon.up.dot(source),
                    -moon.centre.dot(source),
                    0.,
                ];
            }
            if moon.filter_edge != Some(edge) {
                moon.filter_edge = Some(edge);
                let [inner, outer] = disc_edges(moon.radius, edge);
                slots[5] = [inner, outer, 0., 0.];
            }
        }
        &self.cached
    }
}

pub fn compose(a: &Arena, study: &Daylight) -> V {
    overlay(a, study.ray, study.light, study.light, SKY_INPUTS)
}

pub fn overlay(a: &Arena, ray: V, air: V, behind: V, base: usize) -> V {
    // Each record covers the sky and every earlier record beneath it.
    (0..CAPACITY).fold(behind, |behind, index| {
        moon(a, ray, air, behind, base + index * BINDINGS)
    })
}

fn moon(a: &Arena, ray: V, study_air: V, behind: V, base: usize) -> V {
    let centre = a.input3(base, "moon direction");
    let horizontal = a.input3(base + 1, "moon scaled horizontal");
    let vertical = a.input3(base + 2, "moon scaled vertical");
    let light = a.input3(base + 3, "moon light in tangent basis");
    let tint = a.input3(base + 4, "moon tint");
    let earthshine = a.mix(a.v([0.015, 0.025, 0.046]), tint, a.f(0.006));
    let lit = a.scale(tint, a.f(0.82));
    let edges = a.input3(base + 5, "moon disc edges");
    let distance = disc_distance(a, ray, centre);
    let outer = a.y(edges);
    a.when(a.less(distance, outer), behind, || {
        let x = a.dot(ray, horizontal);
        let y = a.dot(ray, vertical);
        let radial_squared = a.add(a.mul(x, x), a.mul(y, y));
        let facing = a.sqrt(a.clamp(a.sub(a.f(1.), radial_squared), a.f(0.), a.f(1.)));
        // Soften the terminator and open the crescent a little at study scale.
        let normal = a.vec(x, y, a.mul(a.f(0.52), facing));
        let direct = a.smooth(a.f(-0.065), a.f(0.16), a.dot(normal, light));
        // A little scattered sky at the limb keeps the unlit face legible at twilight.
        let rim = a.mul(a.f(0.18), a.sub(a.f(1.), facing));
        let shade = a.mix(earthshine, study_air, rim);
        let face = a.mix(shade, lit, direct);
        a.mix(behind, face, disc_coverage(a, a.x(edges), outer, distance))
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_tint_is_local_but_both_lights_follow_the_sun() {
        let mut moons = Moons::default();
        let mut records = [
            -6., 23., 3.5, 1., 0.84, 0.59, -1., 6., 17., 2.7, 0.58, 0.76, 1., -1.,
        ];
        let edge = crate::sky::View::new(1179., 2013., 0., 10.).edge();
        let dusk = Direction::degrees(0., -6.).0;
        let dawn = Direction::degrees(0., 10.).0;
        moons.replace(&records).unwrap();
        let original = moons.bindings(edge, dusk).to_vec();
        records[10] = 0.25;
        moons.replace(&records).unwrap();
        let tinted = moons.bindings(edge, dusk).to_vec();
        let changes = |left: &[[f32; 4]], right: &[[f32; 4]]| {
            left.iter()
                .zip(right)
                .enumerate()
                .filter_map(|(i, (a, b))| (a != b).then_some(i))
                .collect::<Vec<_>>()
        };
        assert_eq!(changes(&original, &tinted), [BINDINGS + 4]);
        assert_eq!(
            changes(&tinted, moons.bindings(edge, dawn)),
            [3, BINDINGS + 3]
        );
    }
}
