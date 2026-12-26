//! Port of Landfall's `sky/when.ts` and `sky/sky/ephemeris.ts` at c3f410f.
//! The Meeus series comes from takustaqu/atmosphere, MIT, Copyright (c) 2026
//! Harada Moses Kiyohide. See src/arising/LICENSE-sky.
//! The displayed radii and visibility follow `src/bedrock/air.ts` at the same revision.

use std::f64::consts::PI;

use crate::sky::{self, angles};
use glam::Vec3;

const RAD: f64 = PI / 180.0;
const DAY_MS: f64 = 86_400_000.0;

#[derive(Clone)]
pub struct Orbit {
    /// Unit directions in east, up, north axes.
    pub sun: Vec3,
    pub moon: Vec3,
    /// The way of the Moon's north pole, which lies within 1.5 degrees of the ecliptic's: its face turns with it.
    pub moon_pole: Vec3,
    /// Drawn angular radii in radians, including Bedrock's magnification.
    pub sun_radius: f32,
    pub moon_radius: f32,
    /// Illuminated fraction of the visible lunar hemisphere before eclipse.
    pub phase: f32,
    /// Fraction of the lunar disc in Earth's umbra.
    pub eclipse: f32,
    /// Falloff of Bedrock's exponential solar core.
    pub sun_core: f32,
    /// Columns of the east/up/north to J2000 equatorial transform.
    pub eq: [Vec3; 3],
}

impl Orbit {
    pub fn with_sun(&self, sun: Vec3) -> Self {
        let (sun_radius, sun_core) = solar_shape(sun.y);
        Self {
            sun,
            sun_radius,
            sun_core,
            phase: (1. - sun.dot(self.moon)) * 0.5,
            eclipse: 0.,
            ..self.clone()
        }
    }
}

// Multipliers of lunar elongation, solar anomaly, lunar anomaly and latitude
// argument, followed by the longitude and distance coefficients or the latitude
// coefficient. These are the exact truncated series used by the reference.
const LR_TERMS: [[i32; 6]; 51] = [
    [0, 0, 1, 0, 6288774, -20905355],
    [2, 0, -1, 0, 1274027, -3699111],
    [2, 0, 0, 0, 658314, -2955968],
    [0, 0, 2, 0, 213618, -569925],
    [0, 1, 0, 0, -185116, 48888],
    [0, 0, 0, 2, -114332, -3149],
    [2, 0, -2, 0, 58793, 246158],
    [2, -1, -1, 0, 57066, -152138],
    [2, 0, 1, 0, 53322, -170733],
    [2, -1, 0, 0, 45758, -204586],
    [0, 1, -1, 0, -40923, -129620],
    [1, 0, 0, 0, -34720, 108743],
    [0, 1, 1, 0, -30383, 104755],
    [2, 0, 0, -2, 15327, 10321],
    [0, 0, 1, 2, -12528, 0],
    [0, 0, 1, -2, 10980, 79661],
    [4, 0, -1, 0, 10675, -34782],
    [0, 0, 3, 0, 10034, -23210],
    [4, 0, -2, 0, 8548, -21636],
    [2, 1, -1, 0, -7888, 24208],
    [2, 1, 0, 0, -6766, 30824],
    [1, 0, -1, 0, -5163, -8379],
    [1, 1, 0, 0, 4987, -16675],
    [2, -1, 1, 0, 4036, -12831],
    [2, 0, 2, 0, 3994, -10445],
    [4, 0, 0, 0, 3861, -11650],
    [2, 0, -3, 0, 3665, 14403],
    [0, 1, -2, 0, -2689, -7003],
    [2, 0, -1, 2, -2602, 0],
    [2, -1, -2, 0, 2390, 10056],
    [1, 0, 1, 0, -2348, 6322],
    [2, -2, 0, 0, 2236, -9884],
    [0, 1, 2, 0, -2120, 5751],
    [0, 2, 0, 0, -2069, 0],
    [2, -2, -1, 0, 2048, -4950],
    [2, 0, 1, -2, -1773, 4130],
    [2, 0, 0, 2, -1595, 0],
    [4, -1, -1, 0, 1215, -3958],
    [0, 0, 2, 2, -1110, 0],
    [3, 0, -1, 0, -892, 3258],
    [2, 1, 1, 0, -810, 2616],
    [4, -1, -2, 0, 759, -1897],
    [0, 2, -1, 0, -713, -2117],
    [2, 2, -1, 0, -700, 2354],
    [2, 1, -2, 0, 691, 0],
    [2, -1, 0, -2, 596, 0],
    [4, 0, 1, 0, 549, -1423],
    [0, 0, 4, 0, 537, -1117],
    [4, -1, 0, 0, 520, -1571],
    [1, 0, -2, 0, -487, -1739],
    [2, 0, -1, -2, 0, 8752],
];

const B_TERMS: [[i32; 5]; 30] = [
    [0, 0, 0, 1, 5128122],
    [0, 0, 1, 1, 280602],
    [0, 0, 1, -1, 277693],
    [2, 0, 0, -1, 173237],
    [2, 0, -1, 1, 55413],
    [2, 0, -1, -1, 46271],
    [2, 0, 0, 1, 32573],
    [0, 0, 2, 1, 17198],
    [2, 0, 1, -1, 9266],
    [0, 0, 2, -1, 8822],
    [2, -1, 0, -1, 8216],
    [2, 0, -2, -1, 4324],
    [2, 0, 1, 1, 4200],
    [2, 1, 0, -1, -3359],
    [2, -1, -1, 1, 2463],
    [2, -1, 0, 1, 2211],
    [2, -1, -1, -1, 2065],
    [0, 1, -1, -1, -1870],
    [4, 0, -1, -1, 1828],
    [0, 1, 0, 1, -1794],
    [0, 0, 0, 3, -1749],
    [0, 1, -1, 1, -1565],
    [1, 0, 0, 1, -1491],
    [0, 1, 1, 1, -1475],
    [0, 1, 1, -1, -1410],
    [0, 1, 0, -1, -1344],
    [1, 0, 0, -1, -1335],
    [0, 0, 3, 1, 1107],
    [4, 0, 0, -1, 1021],
    [4, 0, -1, 1, 833],
];

struct Ecliptic {
    longitude: f64,
    latitude: f64,
    distance: f64,
}

fn angle(degrees: f64) -> f64 {
    degrees.rem_euclid(360.0) * RAD
}

fn solar_ecliptic(t: f64) -> Ecliptic {
    let t2 = t * t;
    let mean_longitude = 280.46646 + 36000.76983 * t + 3032e-7 * t2;
    let anomaly = angle(357.52911 + 35999.05029 * t - 1537e-7 * t2);
    let center = (1.914602 - 4817e-6 * t - 14e-6 * t2) * anomaly.sin()
        + (0.019993 - 101e-6 * t) * (2.0 * anomaly).sin()
        + 289e-6 * (3.0 * anomaly).sin();
    let eccentricity = 0.016708634 - 42037e-9 * t;
    let distance = 1.000001018 * (1.0 - eccentricity * eccentricity)
        / (1.0 + eccentricity * (anomaly + RAD * center).cos());
    Ecliptic {
        longitude: angle(mean_longitude + center - 5691611e-9 / distance),
        latitude: 0.0,
        distance,
    }
}

fn lunar_ecliptic(t: f64) -> Ecliptic {
    let t2 = t * t;
    let t3 = t2 * t;
    let t4 = t3 * t;
    let mean_longitude =
        angle(218.3164477 + 481267.88123421 * t - 15786e-7 * t2 + t3 / 538841.0 - t4 / 65194e3);
    let elongation =
        angle(297.8501921 + 445267.1114034 * t - 18819e-7 * t2 + t3 / 545868.0 - t4 / 113065e3);
    let solar_anomaly = angle(357.5291092 + 35999.0502909 * t - 1536e-7 * t2 + t3 / 2449e4);
    let lunar_anomaly =
        angle(134.9633964 + 477198.8675055 * t + 87414e-7 * t2 + t3 / 69699.0 - t4 / 14712e3);
    let latitude_argument =
        angle(93.272095 + 483202.0175233 * t - 36539e-7 * t2 - t3 / 3526e3 + t4 / 86331e4);
    let a1 = angle(119.75 + 131.849 * t);
    let a2 = angle(53.09 + 479264.29 * t);
    let a3 = angle(313.45 + 481266.484 * t);
    let eccentricity = 1.0 - 2516e-6 * t - 74e-7 * t2;
    let e_factor =
        |m: i32| [1.0, eccentricity, eccentricity * eccentricity][m.unsigned_abs() as usize];
    let argument = |d, m, mp, f| {
        f64::from(d) * elongation
            + f64::from(m) * solar_anomaly
            + f64::from(mp) * lunar_anomaly
            + f64::from(f) * latitude_argument
    };
    let mut longitude = 0.0;
    let mut distance = 0.0;
    for [d, m, mp, f, l, r] in LR_TERMS {
        let (sin_arg, cos_arg) = argument(d, m, mp, f).sin_cos();
        let e = e_factor(m);
        longitude += f64::from(l) * e * sin_arg;
        distance += f64::from(r) * e * cos_arg;
    }
    let mut latitude = 0.0;
    for [d, m, mp, f, b] in B_TERMS {
        latitude += f64::from(b) * e_factor(m) * argument(d, m, mp, f).sin();
    }
    longitude +=
        3958.0 * a1.sin() + 1962.0 * (mean_longitude - latitude_argument).sin() + 318.0 * a2.sin();
    latitude += -2235.0 * mean_longitude.sin()
        + 382.0 * a3.sin()
        + 175.0 * (a1 - latitude_argument).sin()
        + 175.0 * (a1 + latitude_argument).sin()
        + 127.0 * (mean_longitude - lunar_anomaly).sin()
        - 115.0 * (mean_longitude + lunar_anomaly).sin();
    Ecliptic {
        longitude: angle(mean_longitude / RAD + longitude / 1e6),
        latitude: RAD * latitude / 1e6,
        distance: 385000.56 + distance / 1e3,
    }
}

fn disc_covered(r: f64, shadow: f64, separation: f64) -> f64 {
    if separation >= r + shadow {
        return 0.0;
    }
    if separation <= shadow - r {
        return 1.0;
    }
    if separation <= r - shadow {
        return (shadow / r).powi(2);
    }
    let d = separation;
    let a = ((d * d + r * r - shadow * shadow) / (2.0 * d * r))
        .clamp(-1.0, 1.0)
        .acos();
    let b = ((d * d + shadow * shadow - r * r) / (2.0 * d * shadow))
        .clamp(-1.0, 1.0)
        .acos();
    let lens = r * r * a + shadow * shadow * b
        - 0.5
            * ((-d + r + shadow) * (d + r - shadow) * (d - r + shadow) * (d + r + shadow))
                .max(0.0)
                .sqrt();
    (lens / (PI * r * r)).clamp(0.0, 1.0)
}

fn lunar_umbra(sun: &Ecliptic, moon: &Ecliptic) -> f64 {
    let cos_separation = moon.latitude.cos() * (moon.longitude - sun.longitude - PI).cos();
    let separation = cos_separation.clamp(-1.0, 1.0).acos() / RAD;
    let parallax = (6378.14 / moon.distance).asin() / RAD;
    let sun_radius = 0.266563 / sun.distance;
    let sun_parallax = 244e-5 / sun.distance;
    let moon_radius = 0.272481 * parallax;
    let shadow_radius = 1.02 * (0.99834 * parallax - sun_radius + sun_parallax);
    disc_covered(moon_radius, shadow_radius, separation)
}

// The reference's delta T uses only the clamped year. Find its boundary using
// the number of Gregorian leap days before January 1.
fn delta_t(day: f64) -> f64 {
    fn jan_1(year: i32) -> f64 {
        let leap_days = |y: i32| y / 4 - y / 100 + y / 400;
        f64::from(365 * (year - 1970) + leap_days(year - 1) - leap_days(1969))
    }
    let mut year = (1970.0 + day / 365.2425).floor().clamp(1950.0, 2050.0) as i32;
    if year > 1950 && day < jan_1(year) {
        year -= 1;
    } else if year < 2050 && day >= jan_1(year + 1) {
        year += 1;
    }
    if year < 2000 {
        29.0 + f64::from(year - 1950) * 0.68
    } else {
        64.0 + f64::from(year - 2000) * 0.2
    }
}

type Direction = [f64; 3];

fn dot([ax, ay, az]: Direction, [bx, by, bz]: Direction) -> f64 {
    ax * bx + ay * by + az * bz
}

fn vec3([x, y, z]: Direction) -> Vec3 {
    Vec3::new(x as f32, y as f32, z as f32)
}

// Columns of the IAU 1976 rotation from J2000 to equator of date.
fn precession(t: f64) -> [Direction; 3] {
    let arcsec = RAD / 3600.0;
    let t2 = t * t;
    let t3 = t2 * t;
    let zeta = (2306.2181 * t + 0.30188 * t2 + 0.017998 * t3) * arcsec;
    let z = (2306.2181 * t + 1.09468 * t2 + 0.018203 * t3) * arcsec;
    let theta = (2004.3109 * t - 0.42665 * t2 - 0.041833 * t3) * arcsec;
    let (szeta, czeta) = zeta.sin_cos();
    let (sz, cz) = z.sin_cos();
    let (st, ct) = theta.sin_cos();
    [
        [
            czeta * ct * cz - szeta * sz,
            czeta * ct * sz + szeta * cz,
            czeta * st,
        ],
        [
            -szeta * ct * cz - czeta * sz,
            -szeta * ct * sz + czeta * cz,
            -szeta * st,
        ],
        [-st * cz, -st * sz, ct],
    ]
}

fn smoothstep(a: f64, b: f64, x: f64) -> f64 {
    let t = ((x - a) / (b - a)).clamp(0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}

fn horizon(
    unix_days: f64,
    hour: f64,
    latitude: f64,
) -> (f64, f64, [Direction; 3], impl Fn(&Ecliptic) -> Direction) {
    let day = unix_days + hour / 24.0;
    let ut_days = day - 10957.5;
    let ut_centuries = ut_days / 36525.0;
    // JavaScript Date truncates to integer milliseconds. The reference uses
    // that instant for TT and retains the fractional hour for sidereal time.
    let date_day = (day * DAY_MS).trunc() / DAY_MS;
    let tt = (date_day - 0.5 + 2440588.0 - 2451545.0 + delta_t(date_day) / 86400.0) / 36525.0;
    let eps = RAD * (23.4392911 - 0.0130042 * tt);
    let (sin_eps, cos_eps) = eps.sin_cos();
    let sidereal =
        RAD * (280.46061837 + 360.98564736629 * ut_days + 0.000387933 * ut_centuries.powi(2));
    let (sin_lst, cos_lst) = sidereal.sin_cos();
    let (sin_lat, cos_lat) = (latitude * RAD).sin_cos();
    let h = [
        [-sin_lst, cos_lst, 0.0],
        [cos_lat * cos_lst, cos_lat * sin_lst, sin_lat],
        [-sin_lat * cos_lst, -sin_lat * sin_lst, cos_lat],
    ];
    let place = move |body: &Ecliptic| {
        let (sin_lon, cos_lon) = body.longitude.sin_cos();
        let (sin_b, cos_b) = body.latitude.sin_cos();
        // Rotate the ecliptic unit vector to the equator of date before
        // projecting onto the local frame.
        let x = cos_b * cos_lon;
        let y = cos_b * sin_lon;
        let at_date = [
            x,
            y * cos_eps - sin_b * sin_eps,
            sin_b * cos_eps + y * sin_eps,
        ];
        h.map(|row| dot(row, at_date))
    };
    (tt, ut_centuries, h, place)
}

#[wasm_bindgen::prelude::wasm_bindgen]
pub fn sun_direction(unix_days: f64, hour: f64, latitude: f64) -> Vec<f32> {
    let (tt, _, _, place) = horizon(unix_days, hour, latitude);
    vec3(place(&solar_ecliptic(tt))).to_array().to_vec()
}

#[wasm_bindgen::prelude::wasm_bindgen]
pub fn moon_direction(unix_days: f64, hour: f64, latitude: f64) -> Vec<f32> {
    let (tt, _, _, place) = horizon(unix_days, hour, latitude);
    vec3(place(&lunar_ecliptic(tt))).to_array().to_vec()
}

/// Apparent angular radius and light falloff for a Sun at this vertical direction cosine.
pub fn solar_shape(height: f32) -> (f32, f32) {
    let height = f64::from(height);
    let glare = 0.44 + (0.70 - 0.44) * smoothstep(0.14, -0.02, height);
    let sun_radius = 0.5334 * RAD * 10.0 * glare / 2.0;
    let sun_core = 2.2_f64.ln() / sun_radius.powi(2);
    (sun_radius as f32, sun_core as f32)
}

/// `unix_days` is the integer day since 1970-01-01, `hour` is local mean solar
/// time treated as UT at longitude zero, and `latitude` is degrees north.
/// Hours carry across dates, so the caller can use continuous astronomy time.
pub fn orbit(unix_days: f64, hour: f64, latitude: f64) -> Orbit {
    let (tt, ut_centuries, h, place) = horizon(unix_days, hour, latitude);
    let sun_body = solar_ecliptic(tt);
    let moon_body = lunar_ecliptic(tt);
    let sun = place(&sun_body);
    let moon = place(&moon_body);
    let phase = (1.0 - dot(sun, moon)) / 2.0;
    let eclipse = lunar_umbra(&sun_body, &moon_body);
    let moon_radius = (1737.4 / moon_body.distance).asin() * 10.0;
    let (sun_radius, sun_core) = solar_shape(sun[1] as f32);
    let [px, py, pz] = precession(ut_centuries);
    let eq = h.map(|row| vec3([dot(row, px), dot(row, py), dot(row, pz)]));
    Orbit {
        sun: vec3(sun),
        moon: vec3(moon),
        moon_pole: vec3(place(&Ecliptic {
            latitude: PI / 2.,
            ..moon_body
        })),
        sun_radius,
        moon_radius: moon_radius as f32,
        phase: phase as f32,
        eclipse: eclipse as f32,
        sun_core,
        eq,
    }
}

/// The Sun and Moon as they stand now: worked out again only when the time or place changes, or a hand moves the Sun.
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
        let sun = override_sun.map(|[az, alt]| sky::Direction::degrees(az as f32, alt as f32).0);
        if sun != self.manual.as_ref().map(|light| light.sun) {
            self.manual = sun.map(|sun| self.natural.with_sun(sun));
        }
        self.manual.as_ref().unwrap_or(&self.natural)
    }
}

#[cfg(test)]
mod tests {
    use super::orbit;

    const FIXTURES: &str = include_str!("../../../meta/history/2026-12-19-day/orbit.csv");
    const FIELDS: [&str; 20] = [
        "sun_e",
        "sun_u",
        "sun_n",
        "moon_e",
        "moon_u",
        "moon_n",
        "sun_radius_rad",
        "moon_radius_rad",
        "phase",
        "umbra",
        "sun_core",
        "eq_e_x",
        "eq_e_y",
        "eq_e_z",
        "eq_u_x",
        "eq_u_y",
        "eq_u_z",
        "eq_n_x",
        "eq_n_y",
        "eq_n_z",
    ];

    fn values(orbit: super::Orbit) -> [f32; 20] {
        let [sun_e, sun_u, sun_n] = orbit.sun.to_array();
        let [moon_e, moon_u, moon_n] = orbit.moon.to_array();
        let [east, up, north] = orbit.eq.map(|axis| axis.to_array());
        [
            sun_e,
            sun_u,
            sun_n,
            moon_e,
            moon_u,
            moon_n,
            orbit.sun_radius,
            orbit.moon_radius,
            orbit.phase,
            orbit.eclipse,
            orbit.sun_core,
            east[0],
            east[1],
            east[2],
            up[0],
            up[1],
            up[2],
            north[0],
            north[1],
            north[2],
        ]
    }

    #[test]
    fn orbit_matches_bedrock_reference() {
        let mut max_direction_delta = 0.0_f64;
        let mut max_radius_delta = 0.0_f64;
        let mut max_other_delta = 0.0_f64;
        for line in FIXTURES.lines().skip(1) {
            let mut fields = line.split(',');
            let name = fields.next().unwrap();
            let _date = fields.next().unwrap();
            let numbers: Vec<f64> = fields.map(|field| field.parse().unwrap()).collect();
            // (the reference also says whether the Moon shows, which nothing here asks)
            assert_eq!(numbers.len(), 4 + FIELDS.len());
            let got = values(orbit(numbers[0], numbers[1], numbers[2]));
            let reference = &[&numbers[3..13], &numbers[14..]].concat();
            for ((actual, &expected), field) in got.into_iter().zip(reference).zip(FIELDS) {
                let error = (f64::from(actual) - expected).abs() / expected.abs().max(1.0);
                assert!(error < 2e-7, "{name} {field}: {actual} vs {expected}");
                if field != "sun_core" {
                    max_other_delta = max_other_delta.max(error);
                }
            }
            for first in [0, 3] {
                let squared_error: f64 = (first..first + 3)
                    .map(|i| (f64::from(got[i]) - reference[i]).powi(2))
                    .sum();
                max_direction_delta = max_direction_delta.max(squared_error.sqrt());
            }
            // Centre each body on a 2013-pixel view at the maximum 10× zoom.
            let focal = 1006.5 / 2.6_f64.to_radians().tan();
            assert!(max_direction_delta * focal < 0.5);
            for i in 6..8 {
                assert!((f64::from(got[i]).tan() - reference[i].tan()).abs() * focal < 0.5);
                max_radius_delta = max_radius_delta.max((f64::from(got[i]) - reference[i]).abs());
            }
        }
        println!(
            "maximum direction chord {max_direction_delta:.3e}, radius radians {max_radius_delta:.3e}, component delta {max_other_delta:.3e}"
        );
    }

    #[test]
    fn orbit_carries_hours_across_dates() {
        let day = 20_818.0; // 2026-12-31
        assert_eq!(
            values(orbit(day, 24.25, 40.0)),
            values(orbit(day + 1.0, 0.25, 40.0))
        );
        assert_eq!(
            values(orbit(day, -0.25, 40.0)),
            values(orbit(day - 1.0, 23.75, 40.0))
        );
    }
}
