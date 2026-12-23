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

pub(crate) const GRASS_LEAN: f32 = 0.0329; // blade lean for a metre a second of wind (populations.ts)
const BASE: [f32; 3] = [0.034, 0.064, 0.011]; // linear, before the light
const TIP: [f32; 3] = [0.15, 0.22, 0.038];
const BLADES_A_M2: f32 = 195. * 3.2; // GRASS_DENSITY, in the units of the first density
const BLADE_W_SEEN: f32 = 0.011 * 0.5 * std::f32::consts::FRAC_2_PI;

pub(crate) struct Stand {
    /// the lit colour the blades show, and its variance
    pub shown: Filtered<V>,
    /// the share of the ground the blades hide from this angle
    pub cover: F,
    /// the full share the blades could hide (before the drawn ones are taken out), as a reach: cover = 1 - exp(-reach)
    pub reach: F,
    /// the glow where the light is behind a blade
    pub glow: F,
}

/// Landfall's bladeShade at the fraction `t` up a blade bent by `lean` (the broad face leans away from the bend, more
/// so higher up): the colour the stand's mean and every drawn blade share.
#[allow(clippy::too_many_arguments)]
pub(crate) fn lit_blade(a: &Arena, t: F, lean: V, glow: F, sun: V, day: F, fill: V, warm: V) -> V {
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
    product(
        a,
        albedo,
        a.plus(
            a.scale(fill, a.add(c(0.4), a.mul(c(0.6), t))),
            a.scale(warm, a.mul(c(1.5), direct)),
        ),
    )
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
    let blade = |t: f32| lit_blade(a, c(t), lean, glow, sun, day, fill, warm);
    let low = a.mul(c(0.4), a.sub(c(1.), seen));
    let high = a.add(c(0.2), a.mul(c(0.4), seen));
    let mid = a.sub(c(1.), a.add(low, high));
    Stand {
        glow,
        reach,
        shown: Filtered::over(
            a,
            &[(low, blade(0.25)), (mid, blade(0.6)), (high, blade(0.95))],
        ),
        cover,
    }
}

/// The step cap: how many steps a pixel's walk through the grass layer may take (meta/design/arising-grass.md, "The
/// step cap"). A limit of the graphics chip, set by measurement, here and nowhere else. A pixel that reaches it with no
/// opaque blade found is counted (`Near::capped`), never clipped silently.
pub(crate) const STEPS: usize = 24;
/// A pixel's walk is done when no more than this share of the view through the blades is still open.
const OPEN_ENOUGH: f32 = 0.01;
/// the side of a hash cell, metres: `PER_CELL` blades each give the stand's density (625 / m^2)
const PER_CELL: usize = 2;
const CELL: f32 = 0.0566;
/// the ground run (in fine cells) after which the walk's cell doubles; after three times it, it doubles again
const LEVEL_AT: f32 = 10.;
/// the widest a blade is, at its root (populations.ts)
const WIDTH: f32 = 0.011;
/// the most a blade's tip curves of itself, metres, either way along its broad face's normal. With the wind's bend
/// taken out of the lattice (below), this is all the reach a blade needs from the four cells tested: a blade rooted
/// outside them is at least half a cell (0.02 m) from the ray, so a blade never leans out of them and is never clipped.
const OWN_REACH: f32 = 0.018;

/// The share of the stand's blades drawn one by one (rank below it) at a footprint: all of them while a pixel is
/// narrower than a blade, none once it is a blade wide. The rest are in the mean.
pub(crate) fn share(a: &Arena, footprint: F) -> F {
    a.sub(
        a.f(1.),
        a.smooth(a.f(0.5 * WIDTH), a.f(1.0 * WIDTH), footprint),
    )
}

/// What the walk through the layer found: the colour of the blades it hit (already weighted by what they cover),
/// how much of the pixel is left open behind them, and 1 where the cap made the walk coarse and found nothing.
pub(crate) struct Near {
    pub colour: V,
    pub open: F,
    /// the share of the layer the cap kept a fine walk from (the steps were spread over it, coarser)
    pub lost: F,
    pub capped: F,
}

/// What a ray needs to be walked through a stand's layer.
pub(crate) struct Walk<'a> {
    /// the one wind, read at the blades
    pub wind: &'a Frame,
    /// lean per m/s of wind (GRASS_LEAN, less the stand's damping)
    pub lean_per_ms: F,
    pub ray: V,
    /// the ground's normal where the ray meets it
    pub normal: V,
    /// the distance along the ray to the ground
    pub distance: F,
    /// metres across a pixel there
    pub footprint: F,
    /// the stand's height, low and high (metres)
    pub height: [f32; 2],
    /// the stand's share of the ground (a blade exists where a hash of its own is below it)
    pub stand: F,
    /// `share` at this footprint
    pub share: F,
    /// the broad colour patches the mean carries, which every blade carries too
    pub patches: F,
}

/// The walk: front to back over the ground's hash cells along the ray's ground track, from where the ray enters the
/// layer (the tallest blade over the ground's plane) to the ground; one step is one cell crossing, and in it each
/// blade rooted in the cell, and in the three cells behind it (a blade leans out of its cell by less than half a cell,
/// so these are all a ray in the cell can meet), is met by solving the ray's crossing of its ribbon, exactly, then
/// tested against the blade's outline there. Nothing is sampled, so no blade is cut into pieces. One fold: a pixel stops
/// when the blades it has found are opaque or the ground is passed, and pays only for the cells it crossed.
pub(crate) fn near(a: &Arena, k: &Walk<'_>, shade: &dyn Fn(F, V) -> V) -> Near {
    let c = |x| a.f(x);
    let is = |x: F, y: F| a.select(a.less(x, y), c(1.), c(0.));
    let low = |x: F, y: F| a.select(a.less(x, y), x, y);
    let top = k.height[1];
    let hmean = 0.5 * (k.height[0] + k.height[1]);
    let (rx, rz) = (a.x(k.ray), a.z(k.ray));
    let hz = a.clamp(a.sqrt(a.add(a.mul(rx, rx), a.mul(rz, rz))), c(0.05), c(1.));
    // how fast the ray drops toward the ground's plane, per metre of its length
    let down = a.clamp(
        a.div(
            a.sub(c(0.), a.dot(k.ray, k.normal)),
            a.clamp(a.y(k.normal), c(0.2), c(1.)),
        ),
        c(0.02),
        c(10.),
    );
    let path = a.div(c(top), down);
    let pix = a.mul(c(0.5), k.footprint);
    // no blade here is drawn one by one (no stand, or the footprint is past the share): nothing to find, so one step only
    let wanted = a.mul(is(c(0.5), k.stand), is(c(0.02), k.share));
    let ((colour, open, at), done) = a.fold(
        STEPS as u32,
        (a.v([0., 0., 0.]), c(1.), c(0.)),
        |a, _i, (colour, open, at)| {
            // thin by rank: the cell grows by powers of two with how far the ray has run over the ground inside the layer,
            // so a grazing ray crosses a few cells at each size. A coarser cell keeps the 2 lowest-ranked of the 4^level
            // fine blades it covers, and widens them 4^level times, so the stand's share of the ground is the same.
            let run = a.mul(at, hz);
            let lvl = a.add(is(c(LEVEL_AT * CELL), run), is(c(3. * LEVEL_AT * CELL), run));
            let ws = a.select(a.less(c(1.5), lvl), c(16.), a.select(a.less(c(0.5), lvl), c(4.), c(1.)));
            let cs = a.mul(c(CELL), a.select(a.less(c(1.5), lvl), c(4.), a.select(a.less(c(0.5), lvl), c(2.), c(1.))));
            let salt = a.mul(lvl, c(1_000_003.));
            let margin = a.div(a.add(c(0.022), a.mul(c(0.5 * WIDTH), a.sub(ws, c(1.)))), hz);
            // the wind at the step's place only picks which cells to test (the lattice is swayed to find the blades);
            // each blade's own bend is its root's wind, below
            let reach0 = a.add(a.sub(k.distance, path), at);
            let gale = wind(a, k.wind, a.vec(a.mul(rx, reach0), c(0.), a.mul(rz, reach0)), c(0.5));
            let (wx, wz) = (
                a.mul(a.x(gale.velocity), k.lean_per_ms),
                a.mul(a.z(gale.velocity), k.lean_per_ms),
            );
            // the ground track's cell at the step's start, in the lattice the wind has swayed (as the mean height does)
            let place = |u: F| {
                let g = a.mul(a.sub(path, u), down);
                let reach = a.add(a.sub(k.distance, path), u);
                let sway = a.div(a.mul(g, g), c(hmean));
                (
                    a.sub(a.mul(rx, reach), a.mul(sway, wx)),
                    a.sub(a.mul(rz, reach), a.mul(sway, wz)),
                )
            };
            let (qx, qz) = place(at);
            let (fx, fz) = (a.div(qx, cs), a.div(qz, cs));
            let (ci, cj) = (a.floor(fx), a.floor(fz));
            let (ex, ez) = (a.sub(fx, ci), a.sub(fz, cj));
            // the ray's speed over the lattice per metre of its length (the sway's change included)
            let g0 = a.mul(a.sub(path, at), down);
            let (vx, vz) = (
                a.div(a.add(rx, a.mul(a.mul(c(2.), a.mul(g0, down)), a.mul(wx, c(1. / hmean)))), cs),
                a.div(a.add(rz, a.mul(a.mul(c(2.), a.mul(g0, down)), a.mul(wz, c(1. / hmean)))), cs),
            );
            // the length to the cell's far wall along each axis
            let wall = |e: F, v: F| {
                let sp = a.select(a.less(c(0.), v), v, a.sub(c(0.), v));
                let to = a.select(a.less(c(0.), v), a.sub(c(1.), e), e);
                a.div(to, a.add(sp, c(1e-6)))
            };
            let (tx, tz) = (wall(ex, vx), wall(ez, vz));
            let len = a.add(low(tx, tz), c(2e-5));
            let end = low(a.add(at, len), path);
            // a ray that crosses most of the cell along an axis meets the cell behind it; one that stays near a place in
            // it, the neighbour on the nearer side
            let mid = |e: F, v: F| {
                let span = a.mul(a.sub(end, at), v);
                let m = a.add(e, a.mul(c(0.5), span));
                let back = a.select(a.less(c(0.), v), c(0.), c(1.));
                let near_side = a.select(a.less(m, c(0.5)), c(0.), c(1.));
                a.select(a.less(c(0.4), a.abs(span)), back, near_side)
            };
            let (side_x, side_z) = (mid(ex, vx), mid(ez, vz));
            let (lo_u, hi_u) = (a.select(a.less(a.sub(at, margin), c(0.)), c(0.), a.sub(at, margin)), end);
            let pick = |s: F| a.sub(a.mul(c(2.), s), c(1.));
            let cells = [
                (ci, cj),
                (a.add(ci, pick(side_x)), cj),
                (ci, a.add(cj, pick(side_z))),
                (a.add(ci, pick(side_x)), a.add(cj, pick(side_z))),
            ];
            // the nearest blade met so far: how far along the ray, its height up it, tint and lean
            let (mut best, mut t, mut tint, mut lx, mut lz) = (c(1e9), c(0.), c(0.), c(0.), c(0.));
            let mut found = c(0.);
            for &(i, j) in &cells {
                // each blade bends by the wind at its own root: the same for every pixel that meets it
                let here = wind(
                    a,
                    k.wind,
                    a.vec(a.mul(a.add(i, c(0.5)), cs), c(0.), a.mul(a.add(j, c(0.5)), cs)),
                    c(0.5),
                );
                let (cwx, cwz) = (
                    a.mul(a.x(here.velocity), k.lean_per_ms),
                    a.mul(a.z(here.velocity), k.lean_per_ms),
                );
                for b in 0..PER_CELL {
                    let stream = |n: f32| a.hash(i, a.add(a.add(j, c((n + 16. * b as f32) * 100003.)), salt));
                    let (rank, keep, ju, jv) = (stream(1.), stream(2.), stream(3.), stream(4.));
                    let (hh, lean_k, facing, colour_k) =
                        (stream(5.), stream(6.), stream(7.), stream(8.));
                    let height = a.add(c(k.height[0]), a.mul(c(k.height[1] - k.height[0]), hh));
                    let psi = a.mul(c(std::f32::consts::TAU), facing);
                    let (al_x, al_z) = (
                        a.sin(a.add(psi, c(std::f32::consts::FRAC_PI_2))),
                        a.sin(psi),
                    );
                    let (nx, nz) = (a.sub(c(0.), al_z), al_x);
                    let own = a.div(a.mul(c(OWN_REACH), a.sub(a.mul(c(2.), lean_k), c(1.))), height);
                    let (lean_x, lean_z) = (a.add(cwx, a.mul(own, nx)), a.add(cwz, a.mul(own, nz)));
                    let (root_x, root_z) = (a.mul(a.add(i, ju), cs), a.mul(a.add(j, jv), cs));
                    // where the blade's bent ribbon is, at the ray's distance u into the layer
                    let rel = |u: F| {
                        let g = a.mul(a.sub(path, u), down);
                        let reach = a.add(a.sub(k.distance, path), u);
                        let bend = a.div(a.mul(g, g), height);
                        (
                            a.sub(a.sub(a.mul(rx, reach), root_x), a.mul(bend, lean_x)),
                            a.sub(a.sub(a.mul(rz, reach), root_z), a.mul(bend, lean_z)),
                            g,
                        )
                    };
                    let across = |u: F| {
                        let (x, z, _) = rel(u);
                        a.add(a.mul(x, nx), a.mul(z, nz))
                    };
                    // the ribbon's distance from the ray is a quadratic in the ray's length (the bend is g squared), so
                    // three samples give it exactly, and its first root along the segment is the crossing
                    let (f0, fm, f1) = (
                        across(lo_u),
                        across(a.mul(c(0.5), a.add(lo_u, hi_u))),
                        across(hi_u),
                    );
                    let c2 = a.mul(c(2.), a.sub(a.add(f0, f1), a.mul(c(2.), fm)));
                    let c1 = a.sub(a.sub(f1, f0), c2);
                    let disc = a.sub(a.mul(c1, c1), a.mul(c(4.), a.mul(c2, f0)));
                    let sq = a.sqrt(a.select(a.less(disc, c(0.)), c(0.), disc));
                    let q = a.mul(
                        c(-0.5),
                        a.add(c1, a.select(a.less(c1, c(0.)), a.sub(c(0.), sq), sq)),
                    );
                    let q = a.select(a.less(a.abs(q), c(1e-12)), c(1e-12), q);
                    let c2s = a.select(a.less(a.abs(c2), c(1e-12)), c(1e-12), c2);
                    let (r1, r2) = (a.div(q, c2s), a.div(f0, q));
                    let live = a.select(a.less(disc, c(0.)), c(0.), c(1.));
                    let inside = |r: F| a.mul(is(c(-1e-4), r), is(r, c(1.0001)));
                    let (ok1, ok2) = (a.mul(inside(r1), live), a.mul(inside(r2), live));
                    let crosses = a.select(a.less(c(0.5), a.add(ok1, ok2)), c(1.), c(0.));
                    let first = a.select(
                        a.less(c(0.5), a.mul(ok1, ok2)),
                        low(r1, r2),
                        a.select(a.less(c(0.5), ok1), r1, r2),
                    );
                    let u = a.add(lo_u, a.mul(first, a.sub(hi_u, lo_u)));
                    let (rx_, rz_, g) = rel(u);
                    let along = a.add(a.mul(rx_, al_x), a.mul(rz_, al_z));
                    let t_here = a.div(g, height);
                    let widen = a.clamp(a.mul(c(20.), a.sub(k.share, rank)), c(0.), c(1.));
                    // a blade is narrower at the root, widest a tenth up, and tapers to a point over its upper half
                    let taper = a.clamp(a.div(a.sub(c(1.), t_here), c(0.5)), c(0.), c(1.));
                    let root = a.add(c(0.7), a.mul(c(0.3), a.clamp(a.mul(c(10.), t_here), c(0.), c(1.))));
                    let width = a.mul(a.mul(a.mul(c(WIDTH), ws), a.mul(taper, root)), widen);
                    let reach_w = a.add(a.mul(c(0.5), width), a.mul(pix, widen));
                    let m = a.mul(
                        a.mul(crosses, is(a.abs(along), reach_w)),
                        a.mul(
                            a.mul(is(rank, k.share), is(keep, k.stand)),
                            a.mul(is(t_here, c(1.)), is(c(0.), g)),
                        ),
                    );
                    // the nearest hit wins
                    let nearer = a.mul(m, is(u, best));
                    let keepit = a.sub(c(1.), nearer);
                    best = a.add(a.mul(keepit, best), a.mul(nearer, u));
                    t = a.add(a.mul(keepit, t), a.mul(nearer, t_here));
                    // a lighter midrib down the blade
                    let rib = a.clamp(a.sub(c(1.), a.div(a.abs(along), a.add(a.mul(c(0.15), width), c(0.0003)))), c(0.), c(1.));
                    let base = a.add(c(0.8), a.mul(c(0.4), colour_k));
                    let this_tint = a.mul(base, a.add(c(1.), a.mul(c(0.3), rib)));
                    tint = a.add(a.mul(keepit, tint), a.mul(nearer, this_tint));
                    lx = a.add(a.mul(keepit, lx), a.mul(nearer, lean_x));
                    lz = a.add(a.mul(keepit, lz), a.mul(nearer, lean_z));
                    found = a.add(a.mul(keepit, found), nearer);
                }
            }
            let shown = a.scale(shade(t, a.vec(lx, c(0.), lz)), a.mul(tint, k.patches));
            let colour = a.plus(colour, a.scale(shown, a.mul(open, found)));
            let open = a.mul(open, a.sub(c(1.), found));
            // the walk ends where the blades are opaque, or the ground is passed
            let past = is(path, end);
            let done = a.less(c(0.5), a.add(a.add(is(open, c(OPEN_ENOUGH)), past), a.sub(c(1.), wanted)));
            ((colour, open, end), done)
        },
    );
    // the cap was reached with the layer not all walked: what is left of it is in the mean again, by its length
    let lost = a.mul(
        a.select(done, c(0.), c(1.)),
        a.clamp(a.sub(c(1.), a.div(at, path)), c(0.), c(1.)),
    );
    Near {
        colour,
        open,
        lost,
        capped: a.mul(a.mul(open, a.select(done, c(0.), c(1.))), wanted),
    }
}
