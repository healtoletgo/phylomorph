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
const BLADE_W_SEEN: f32 = 0.011 * 0.5 * std::f32::consts::FRAC_2_PI;

pub(crate) struct Stand {
    /// the lit colour the blades show, and its variance
    pub shown: Filtered<V>,
}

/// Landfall's bladeShade at the fraction `t` up a blade bent by `lean` (the broad face leans away from the bend, more
/// so higher up): the colour the stand's mean and every drawn blade share.
#[allow(clippy::too_many_arguments)]
pub(crate) fn lit_blade(
    a: &Arena,
    t: F,
    lean: V,
    glow: F,
    sun: V,
    day: F,
    sunlit: F,
    fill: V,
    warm: V,
) -> V {
    let c = |x| a.f(x);
    let albedo = a.scale(
        a.mix(a.v(BASE), a.v(TIP), t),
        a.add(c(1.), a.mul(a.mul(t, t), a.mul(t, t))),
    );
    let n = a.norm(a.plus(a.v([0., 1., 0.]), a.scale(lean, a.mul(c(-2.), t))));
    let half = a.add(c(0.5), a.mul(c(0.5), t));
    let direct = a.mul(
        a.mul(
            a.add(a.clamp(a.dot(n, sun), c(0.), c(1.)), a.mul(glow, t)),
            half,
        ),
        day,
    );
    let direct = a.mul(direct, sunlit);
    product(
        a,
        albedo,
        a.plus(
            a.scale(fill, a.add(c(0.4), a.mul(c(0.6), t))),
            a.scale(warm, a.mul(c(1.5), direct)),
        ),
    )
}

/// How much of the sun the ground at a place receives: the land's own light's terminator, from the ground's slope
/// (`slope` east and north), so a hillside turned from the sun shades its blades as it shades itself. The stand's mean
/// and every drawn blade read this one function.
pub(crate) fn sunlit(a: &Arena, slope: [F; 2], sun: V) -> F {
    let n = a.norm(a.vec(a.sub(a.f(0.), slope[0]), a.f(1.), a.sub(a.f(0.), slope[1])));
    a.smooth(a.f(0.), a.f(0.15), a.dot(n, sun))
}

/// The lean the wind gives a blade rooted at `at` (x east, z north): the one wind, for the stand's mean and for every
/// drawn blade (the Eye's `bend_`).
pub(crate) fn lean(a: &Arena, w: &Frame, at: V, footprint: F) -> V {
    let c = |x| a.f(x);
    let gale = wind(a, w, at, footprint);
    a.scale(
        a.vec(a.x(gale.velocity), c(0.), a.z(gale.velocity)),
        c(GRASS_LEAN),
    )
}

/// A blade is lost when its length spans this many pixels, whole at twice that (populations.ts BLADE_PX).
const BLADE_PX: f32 = 3.;

/// The share of a stand that is drawn blade by blade, at `ratio` metres a pixel over the blade's height: whole at 6
/// pixels on screen, gone at 3 (populations.ts `resolved(H / BLADE_PX, d * px)`). The blades' own width reads it, and the
/// per-pixel mean reads its complement, so the hand-off is one function.
pub(crate) fn drawn(a: &Arena, ratio: F) -> F {
    a.sub(
        a.f(1.),
        a.smooth(a.f(0.5), a.f(1.), a.mul(a.f(BLADE_PX), ratio)),
    )
}

/// The share of a stand's blades that are listed at a footprint of `footprint` metres a pixel (populations.ts
/// `meadowCount`): all of them up to six reference pixels, thinning past it; each kept blade widens to keep the cover.
/// Where it is under 1 the blades leave gaps the stand's own mean fills, not soil.
pub(crate) fn kept(a: &Arena, footprint: F) -> F {
    let c = |x| a.f(x);
    let past = |from: f32, scale: f32| {
        a.add(
            c(1.),
            a.div(
                a.select(a.less(c(from), footprint), a.sub(footprint, c(from)), c(0.)),
                c(scale),
            ),
        )
    };
    a.div(
        a.div(c(1.), past(6. * 0.00104, 5. * 0.00104)),
        past(0.02, 0.02),
    )
}

/// How much of the stand's cover the drawn blades keep, `tall` metres high on ground that faces the Eye by `facing`: the
/// draw lists the share `kept`, fewer on far ground seen edge on and half a blade a pixel at most (blades.wgsl, meadowThin), and widens each to make up for the
/// rest, up to a share of its height.
pub(crate) fn whole(a: &Arena, footprint: F, facing: F, distance: F, tall: f32) -> F {
    let c = |x| a.f(x);
    let kept = kept(a, footprint);
    let pixels = a.mul(c(BLADES_A_M2), a.mul(footprint, footprint));
    let facing = a.clamp(facing, c(0.02), c(1.));
    let most = a.div(a.mul(c(0.5), facing), a.add(pixels, c(1e-9)));
    let edge_on = a.add(
        c(1.),
        a.mul(
            a.smooth(c(0.02), c(0.04), footprint),
            a.sub(a.clamp(a.div(facing, c(0.25)), c(0.1), c(1.)), c(1.)),
        ),
    );
    let kept = a.mul(kept, edge_on);
    let listed = a.select(a.less(most, kept), most, kept);
    let slim = a.mix(
        a.v([15.; 3]),
        a.v([6.; 3]),
        a.smooth(c(3.), c(12.), distance),
    );
    let widest = a.div(c(tall / 0.011), a.x(slim));
    a.clamp(a.mul(listed, widest), c(0.), c(1.))
}

/// The share of the ground the blades could hide, as a reach (cover = 1 - exp(-reach)): the lower the look over the
/// ground, the more of the blades one sees through. Cheap, so the picture reads it before deciding to walk the mean.
pub(crate) fn reach(a: &Arena, ray: V, normal: V, height: [f32; 2]) -> F {
    let c = |x| a.f(x);
    let h = 0.5 * (height[0] + height[1]);
    let sin_e = a.clamp(a.sub(c(0.), a.dot(ray, normal)), c(0.03), c(1.));
    let tan_e = a.div(
        sin_e,
        a.sqrt(a.add(a.sub(c(1.), a.mul(sin_e, sin_e)), c(1e-4))),
    );
    a.div(c(BLADES_A_M2 * BLADE_W_SEEN * h), tan_e)
}

/// The stand `height` (metres: its low and high) seen along `ray` at `at` over ground of normal `normal`, through a
/// footprint of `footprint` metres across; `fill` is the sky's light and `warm` the sun's colour (as the land's own
/// light, mountains.rs).
#[allow(clippy::too_many_arguments)]
pub(crate) fn stand(
    a: &Arena,
    w: &Frame,
    ray: V,
    normal: V,
    at: V,
    footprint: F,
    distance: F,
    height: [f32; 2],
    sun: V,
    day: F,
    sunlit: F,
    fill: V,
    warm: V,
    filtered: bool,
) -> Stand {
    let lean = lean(a, w, at, footprint);
    stand_leaning(
        a, ray, normal, distance, height, lean, sun, day, sunlit, fill, warm, filtered,
    )
}

/// The stand in the wind's mean, without its gusts: where the blades are drawn the mean shows only in their gaps and
/// needs no walk of the wind. The mean lean stays, because it turns the blades' faces to or from the sun: a stand lit as
/// if the air were still is another colour.
#[allow(clippy::too_many_arguments)]
pub(crate) fn steady(
    a: &Arena,
    w: &Frame,
    ray: V,
    normal: V,
    distance: F,
    height: [f32; 2],
    sun: V,
    day: F,
    sunlit: F,
    fill: V,
    warm: V,
) -> Stand {
    let lean = a.scale(
        a.vec(w.toward_x, a.f(0.), w.toward_z),
        a.mul(w.speed, a.f(GRASS_LEAN)),
    );
    stand_leaning(
        a, ray, normal, distance, height, lean, sun, day, sunlit, fill, warm, true,
    )
}

#[allow(clippy::too_many_arguments)]
fn stand_leaning(
    a: &Arena,
    ray: V,
    normal: V,
    distance: F,
    height: [f32; 2],
    lean: V,
    sun: V,
    day: F,
    sunlit: F,
    fill: V,
    warm: V,
    filtered: bool,
) -> Stand {
    let c = |x| a.f(x);
    let reach = reach(a, ray, normal, height);
    // where along a blade the first blade a ray meets is hit: the ray loses `reach` of the stand's cover down the whole
    // height, and a blade narrows to its tip, so the chance it is still unhit at a depth `d` below the tips is
    // exp(-reach * d * d); the three samples
    // (t = 0.25, 0.6, 0.95) share what each third of the height holds of that, over all the stand holds. A low look
    // (a long reach) sees almost only tips; a look from above sees the whole length.
    let glow = a.mul(c(0.5), a.pow(a.clamp(a.dot(ray, sun), c(0.), c(1.)), c(3.)));
    // A drawn blade is lit at its corners and its colour runs straight between them (blades.wgsl), so the mean's does
    // too: two pieces near the Eye, one from the ring that starts at 6 m (blades.js SEGS, its blades in from 4.8 m).
    let lit = |t: f32| lit_blade(a, c(t), lean, glow, sun, day, sunlit, fill, warm);
    let (root, tip) = (lit(0.), lit(1.));
    let one_piece = a.smooth(c(4.8), c(6.), distance);
    let middle = a.mix(lit(0.5), a.mix(root, tip, c(0.5)), one_piece);
    let blade = |t: f32| {
        if t < 0.5 {
            a.mix(root, middle, c(2. * t))
        } else {
            a.mix(middle, tip, c(2. * t - 1.))
        }
    };
    let unhit = |depth: f32| a.exp(a.mul(c(-depth * depth), reach));
    let all = a.sub(c(1.), unhit(1.));
    let high = a.div(a.sub(c(1.), unhit(0.22)), all);
    let low = a.div(unhit(0.58), all);
    let low = a.sub(low, a.div(unhit(1.), all));
    let mid = a.sub(c(1.), a.add(low, high));
    // a bench's variant without the filtering shows one blade, the middle one, with no variance
    if !filtered {
        return Stand {
            shown: Filtered {
                mean: blade(0.6),
                variance: a.f(0.),
            },
        };
    }
    Stand {
        shown: Filtered::over(
            a,
            &[(low, blade(0.25)), (mid, blade(0.6)), (high, blade(0.95))],
        ),
    }
}
