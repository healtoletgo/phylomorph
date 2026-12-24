// The season, from the date and the latitude alone: what the grass, the flowers, the leaves and the ground look like then.
// On a midsummer day of the north it changes nothing: the meadow's own colours are what they were painted for.
use glam::Vec3;

/// The rows the kernel and the layers read (light.wgsl: seasonOf...).
pub(crate) const ROWS: usize = 3;

fn smooth(from: f32, to: f32, x: f32) -> f32 {
    let t = ((x - from) / (to - from)).clamp(0., 1.);
    t * t * (3. - 2. * t)
}

/// What the grass's colour is multiplied by; then [how much snow lies on level ground, the share of the leaves that are
/// out, how far they have turned, how young they are], each 0 to 1; then the share of the flowers that stand.
/// (its second number is the growth: `grown` below)
pub(crate) fn rows(days: f64, latitude: f64) -> [[f32; 4]; ROWS] {
    const YEAR: f64 = 365.2425;
    // (the south has its summer in January)
    let south = if latitude < 0. { YEAR / 2. } else { 0. };
    let day = (days + south).rem_euclid(YEAR) as f32;
    // toward the equator the year has no winter
    let felt = smooth(18., 40., latitude.abs() as f32);
    let between = |up: [f32; 2], down: [f32; 2]| {
        smooth(up[0], up[1], day) * (1. - smooth(down[0], down[1], day))
    };
    // (a winter lies over the year's end)
    let over = |from: [f32; 2], to: [f32; 2]| {
        smooth(from[0], from[1], day).max(1. - smooth(to[0], to[1], day)) * felt
    };
    let leaf = 1. - felt * (1. - between([108., 142.], [288., 318.]));
    let young = felt * between([108., 118.], [128., 166.]);
    let turned = felt * smooth(252., 284., day);
    let bloom = 1. - felt * (1. - between([112., 158.], [226., 276.]));
    let straw = over([222., 300.], [84., 128.]);
    let snow = over([326., 346.], [58., 86.]);
    let grass = Vec3::ONE
        .lerp(Vec3::new(0.95, 1.12, 0.8), young)
        .lerp(Vec3::new(2.05, 1.02, 1.5), straw)
        .lerp(Vec3::new(4.2, 3.0, 17.), 0.55 * snow);
    [
        [grass.x, grass.y, grass.z, 0.],
        [snow, leaf, turned, young],
        [bloom, 1., 1., 0.],
    ]
}

/// The rows when everything living has so much of its growth, 0 to 1: the grass comes first, and the flowers once it
/// stands. Its height is the third number of the last row.
pub(crate) fn grown(mut rows: [[f32; 4]; ROWS], grown: f32) -> [[f32; 4]; ROWS] {
    rows[2][0] *= smooth(0.42, 0.7, grown);
    rows[2][1] = grown;
    rows[2][2] = smooth(0., 0.55, grown);
    rows
}

#[cfg(test)]
mod tests {
    use super::rows;
    const JUNE_21_2026: f64 = 20625.;
    #[test]
    fn midsummer_changes_nothing() {
        assert_eq!(rows(JUNE_21_2026, 46.), [[1., 1., 1., 0.], [0., 1., 0., 0.], [1., 1., 1., 0.]]);
    }
    #[test]
    fn the_south_and_the_tropics_have_their_own_year() {
        let snow = |days, latitude| rows(days, latitude)[1][0];
        assert_eq!(snow(JUNE_21_2026 + 183., 46.), 1.);
        assert_eq!(snow(JUNE_21_2026 + 183., -46.), 0.);
        assert_eq!(snow(JUNE_21_2026, -46.), 1.);
        assert_eq!(rows(JUNE_21_2026 + 183., 5.), rows(JUNE_21_2026, 46.));
    }
}
