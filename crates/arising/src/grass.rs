// The far grass: what a footprint of a grass stand shows, the blades' mean alone (meta/design/arising-grass.md, "The
// grass"). Landfall's meadow, ported (src/landfall/populations.ts): the blade colours MD_BASE to MD_TIP, bladeShade's
// light (tips brighter, the glow where the light is behind a blade, dimmed toward the root), and the share of the
// ground the blades hide from this angle (`hidden`, `seenSquare`). The blades bend by the filtered wind at the place.
use crate::{
    day::product,
    wind::{wind, Frame},
    Arena, F, V,
};

const GRASS_LEAN: f32 = 0.0329; // blade lean for a metre a second of wind (populations.ts)
/// a blade at its root and its tip, linear, before the light (MEADOW_ROOT and MEADOW_TIP in the WGSL)
pub(crate) const BASE: [f32; 3] = [0.034, 0.064, 0.011];
pub(crate) const TIP: [f32; 3] = [0.15, 0.22, 0.038];
/// the most of the sun that comes through a thin blade or petal (MEADOW_THROUGH)
pub(crate) const THROUGH: f32 = 0.9;
/// How many blades (`reach`) hide the lower half of one behind them; `reach` of them hide reach / (reach + this) of it. The
/// form is the one blades that taper have: their thin tips hide little, so one sees farther down into a stand than between
/// straight blades. The sum for the taper blade_vs draws gives 6.3; measured, 4.2 holds sixteen patches nearest their
/// colour at 4 degrees, out to 50, for real blades differ in height and the tall ones show more.
pub(crate) const HIDES: f32 = 4.2;
const BLADES_A_M2: f32 = 195. * 3.2; // GRASS_DENSITY, in the units of the first density
/// the share of the blades still drawn where the mean begins to take over: `kept` at 0.07 m a pixel, 6 pixels to a blade
/// of 0.4 m
const HANDED_ON: f32 = 0.022;
const BLADE_W_SEEN: f32 = 0.011 * 0.5 * std::f32::consts::FRAC_2_PI;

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

/// What a stand of the meadow shows where its blades are too small or too many to draw, before the haze: Landfall's blades
/// at the limit where each stands for all its neighbours (blades.wgsl draws the same ones as they thin). Their colour is
/// the mean over what is seen of a blade (`seenSquare`), their light bladeShade's from the height the neighbours leave
/// clear (`hidden`) to the tip, weighed by the blade's taper. `reach` is `reach()`'s, `lean` the wind's, `tint` the stand's.
#[allow(clippy::too_many_arguments)]
pub(crate) fn stand(
    a: &Arena,
    ray: V,
    reach: F,
    lean: V,
    tint: V,
    way: V,
    sunlit: F,
    fill: V,
    direct: V,
) -> V {
    let c = |x| a.f(x);
    let square = a.sub(c(1.), a.div(c(0.7), a.add(c(1.), a.mul(c(0.02), reach))));
    let albedo = product(a, tint, a.mix(a.v(BASE), a.v(TIP), square));
    // what the neighbours hide of a blade, less what the few still drawn at the hand-off hide of each other
    let hides = |reach: F| a.div(reach, a.add(reach, c(HIDES)));
    let hidden = a.sub(hides(reach), hides(a.mul(reach, c(HANDED_ON))));
    let glow = glow(a, ray, way);
    // Blades face every way, each seen from its lit or its dark side: on the mean toward the Eye by 2/pi. Bent by the
    // wind they face up a little too, more so higher up.
    let level = a.norm(a.vec(a.sub(c(0.), a.x(ray)), c(0.), a.sub(c(0.), a.z(ray))));
    let bent = a.mul(c(0.8), a.sqrt(a.dot(lean, lean)));
    let one = |t: f32| {
        let up = a.mul(bent, c(t));
        let face = a.scale(
            a.plus(
                a.scale(level, c(std::f32::consts::FRAC_2_PI)),
                a.vec(c(0.), up, c(0.)),
            ),
            a.div(c(1.), a.sqrt(a.add(c(1.), a.mul(up, up)))),
        );
        let n = a.plus(a.v([0., 0.6, 0.]), a.scale(face, c(0.4)));
        let long = a.sqrt(a.add(c(0.52), a.mul(c(0.48), a.y(face))));
        let faced = a.clamp(a.div(a.dot(n, way), long), c(0.), c(1.));
        let t = a.add(hidden, a.mul(a.sub(c(1.), hidden), c(t)));
        let lit = a.mul(
            a.mul(
                a.add(faced, a.mul(glow, t)),
                a.add(c(0.5), a.mul(c(0.5), t)),
            ),
            sunlit,
        );
        a.scale(
            a.plus(
                a.scale(fill, a.add(c(0.4), a.mul(c(0.6), t))),
                a.scale(direct, lit),
            ),
            a.add(c(1.), a.mul(a.mul(t, t), a.mul(t, t))),
        )
    };
    let light = a.plus(
        a.plus(a.scale(one(1. / 6.), c(0.525)), a.scale(one(0.5), c(0.333))),
        a.scale(one(5. / 6.), c(0.142)),
    );
    product(a, albedo, light)
}
/// How much of the sun comes through the grass and its flowers toward the Eye: the most where they stand before it.
pub(crate) fn glow(a: &Arena, ray: V, way: V) -> F {
    let c = |x| a.f(x);
    a.mul(
        c(THROUGH),
        a.pow(a.clamp(a.dot(ray, way), c(0.), c(1.)), c(3.)),
    )
}
/// The lean of the wind's mean, without its gusts: where the blades are drawn the mean shows only in their gaps and needs
/// no walk of the wind.
pub(crate) fn steady(a: &Arena, w: &Frame) -> V {
    a.scale(
        a.vec(w.toward_x, a.f(0.), w.toward_z),
        a.mul(w.speed, a.f(GRASS_LEAN)),
    )
}
