// The far grass: what a footprint of a grass stand shows, the blades' mean alone (meta/design/arising-grass.md, "The
// grass"). Landfall's meadow, ported (src/landfall/populations.ts): the blade colours MD_BASE to MD_TIP, bladeShade's
// light (tips brighter, the glow where the light is behind a blade, dimmed toward the root), and the share of the
// ground the blades hide from this angle (`hidden`, `seenSquare`). The blades bend by the filtered wind at the place,
// scaled by how little the stand damps it; the mean is the mean of the bent blades' lit colours, taken at three
// heights up a blade, never one blade lit with a mean bend.
use crate::{
    day::product,
    filtered::Filtered,
    wind::{wind, Frame},
    Arena, F, V,
};

const GRASS_LEAN: f32 = 0.0329; // blade lean for a metre a second of wind (populations.ts)
const BASE: [f32; 3] = [0.034, 0.064, 0.011]; // linear, before the light
const TIP: [f32; 3] = [0.15, 0.22, 0.038];
const BLADES_A_M2: f32 = 195. * 3.2; // GRASS_DENSITY, in the units of the first density
const BLADE_W_SEEN: f32 = 0.011 * 0.5 * 0.6366;

pub(crate) struct Stand {
    /// the lit colour the blades show, and its variance
    pub shown: Filtered<V>,
    /// the share of the ground the blades hide from this angle
    pub cover: F,
}

/// The stand `height` (metres: its low and high) seen along `ray` at `at` over ground of normal `normal`, through a
/// footprint of `footprint` metres across; `fill` is the sky's light and `warm` the sun's colour (as the land's own
/// light, mountains.rs), `damping` 0 to 1 how little the stand answers the wind.
#[allow(clippy::too_many_arguments)]
pub(crate) fn stand(
    a: &Arena,
    w: &Frame,
    ray: V,
    normal: V,
    at: V,
    footprint: F,
    height: [f32; 2],
    damping: F,
    sun: V,
    day: F,
    fill: V,
    warm: V,
) -> Stand {
    let c = |x| a.f(x);
    let h = 0.5 * (height[0] + height[1]);
    // tan of the look's elevation over the ground: the lower it is, the more of the blades one sees through
    let sin_e = a.clamp(a.sub(c(0.), a.dot(ray, normal)), c(0.03), c(1.));
    let tan_e = a.div(
        sin_e,
        a.sqrt(a.add(a.sub(c(1.), a.mul(sin_e, sin_e)), c(1e-4))),
    );
    let reach = a.div(c(BLADES_A_M2 * BLADE_W_SEEN * h), tan_e);
    let cover = a.sub(c(1.), a.exp(a.sub(c(0.), reach)));
    // the mean of height squared over what is seen of the blades: much of their length from above, the tips from low
    let seen = a.sub(c(1.), a.div(c(0.70), a.add(c(1.), a.mul(c(0.02), reach))));
    // the wind at the place, and the lean it gives a blade
    let gale = wind(a, w, at, footprint);
    let lean = a.scale(
        a.vec(a.x(gale.velocity), c(0.), a.z(gale.velocity)),
        a.mul(c(GRASS_LEAN), a.sub(c(1.), damping)),
    );
    let glow = a.mul(c(0.5), a.pow(a.clamp(a.dot(ray, sun), c(0.), c(1.)), c(3.)));
    let blade = |t: f32| {
        let albedo = a.scale(a.mix(a.v(BASE), a.v(TIP), c(t)), c(1. + t * t * t * t));
        // the broad face leans away from the way the blade is bent; the more so higher up
        let n = a.norm(a.plus(a.v([0., 1., 0.]), a.scale(lean, c(-2. * t))));
        let direct = a.mul(
            a.mul(
                a.add(a.clamp(a.dot(n, sun), c(0.), c(1.)), a.mul(glow, c(t))),
                c(0.5 + 0.5 * t),
            ),
            day,
        );
        product(
            a,
            albedo,
            a.plus(
                a.scale(fill, c(0.4 + 0.6 * t)),
                a.scale(warm, a.mul(c(1.5), direct)),
            ),
        )
    };
    let low = a.mul(c(0.4), a.sub(c(1.), seen));
    let high = a.add(c(0.2), a.mul(c(0.4), seen));
    let mid = a.sub(c(1.), a.add(low, high));
    Stand {
        shown: Filtered::over(
            a,
            &[(low, blade(0.25)), (mid, blade(0.6)), (high, blade(0.95))],
        ),
        cover,
    }
}
