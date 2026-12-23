// The encounter supplies signed distance plus one surface attribute (height
// and east/north slopes). Pigment and relief never enter the height provider.
use crate::{
    coast::{eye_background, ocean, reflected, through, transmission, Ephemeris},
    day::{self, product, Daylight},
    grass,
    moon::{self, Moons},
    night,
    noise::noise,
    sky::{lens_ray, ray_at, View},
    waves, wind, Arena, Plan, F, V, VERTEX,
};
use wasm_bindgen::prelude::*;

const MOONS: usize = day::INPUTS + 4;
const WEATHER: usize = MOONS + moon::SLOTS;
// after the weather's three rows: the wind's (time, speed, bearing; gust amount)
const WIND: usize = WEATHER + 3;

// after the weather's rows and the wind's: the Eye's height above the sea (m), for the blades' light and haze
const EYE: usize = WIND + wind::ROWS;

/// The meadow's broad warmer and cooler patches at the place `p` (metres from the Eye): the mean keeps them and every
/// drawn blade carries them too.
fn grain_at(a: &Arena, p: V, height: F, footprint: F, size: f32, shift: f32) -> F {
    let c = |x| a.f(x);
    let u = a.add(c(shift), a.div(a.x(p), c(size)));
    let v = a.div(a.add(a.z(p), a.mul(height, c(0.43))), c(size));
    let resolved = a.sub(c(1.), a.smooth(c(0.25 * size), c(size), footprint));
    a.mul(resolved, a.sub(noise(a, u, v), c(0.5)))
}
fn patches_at(a: &Arena, p: V, height: F, footprint: F) -> F {
    let c = |x| a.f(x);
    a.add(
        c(1.),
        a.add(
            a.mul(c(0.29), grain_at(a, p, height, footprint, 76., 0.)),
            a.mul(c(0.07), grain_at(a, p, height, footprint, 1.8, 7.)),
        ),
    )
}

/// Which of the Eye's costs a bench's picture is built with (all true as the page ships it): the wind, the sea's
/// waves, the grass mean's three taps. A switch off is not built: the branch is not in the code.
#[derive(Clone, Copy, PartialEq)]
struct Switches {
    wind: bool,
    waves: bool,
    filtered: bool,
}
const ALL: Switches = Switches {
    wind: true,
    waves: true,
    filtered: true,
};

fn landscape(
    a: &Arena,
    palette: &[f32],
    sea: f32,
    eye: bool,
    windy: bool,
    grass: [f32; 2],
    on: Switches,
) -> V {
    let c = |x| a.f(x);
    let (ray, pixel) = if eye {
        let v = lens_ray(a);
        (a.norm(v), a.div(c(1.), a.sqrt(a.dot(v, v))))
    } else {
        (ray_at(a), a.input(6, "pixel angular width"))
    };
    let hit = a.z(a.point());
    let distance = a.abs(hit);
    let water = a.less(c(0.), hit);
    let sky_ray = a.when(water, ray, || {
        let calm = reflected(a, ray, pixel);
        if !windy || !on.waves {
            return calm;
        }
        // The Eye's sea takes the wind: the waves at the place the look meets the sea, as far as the footprint
        // resolves them.
        let frame = wind::frame_with(a, WIND, !on.wind);
        // A look that meets the sea at a grazing angle covers a stretch 1/sin(grazing) longer than it is wide (the
        // sea is flat, so sin(grazing) is the ray's height over its length); a footprint of the width alone lets
        // waves shorter than the stretch alias into rings about the Eye.
        let at = a.scale(ray, distance);
        let stretch = a.div(c(1.), a.clamp(a.abs(a.y(ray)), c(0.01), c(1.)));
        let footprint = a.mul(a.mul(distance, pixel), stretch);
        waves::turned(a, calm, &waves::slope(a, &frame, at, footprint))
    });
    let sky = Daylight::new(a, sky_ray);
    let sun = a.input3(4, "sun direction");
    let weather = a.input3(WEATHER, "extinction, luminous band, daylight");
    let day = a.z(weather);
    let attr = a.attribute();
    let height = a.sub(a.x(attr), c(sea));
    let zenith = Daylight::new(a, a.v([0., 1., 0.])).air;
    let horizon = Daylight::new(a, a.norm(a.vec(a.x(ray), c(0.012), a.z(ray)))).air;
    let background = if eye {
        eye_background(a, &sky, pixel, MOONS)
    } else {
        sky.light
    };
    let surface = a.when(a.less(hit, c(0.)), background, || {
        let [r, g, b, rr, rg, rb, mr, mg, mb, angle, width, blend] = *palette else {
            panic!("invalid landscape palette")
        };
        let p = a.scale(ray, distance);
        let footprint = a.mul(distance, pixel);
        let grain = |size: f32, shift: f32| grain_at(a, p, height, footprint, size, shift);
        let detail = |s| a.add(a.mul(c(0.32), grain(45., s)), a.mul(c(0.23), grain(3., s)));
        let n = a.norm(a.vec(
            a.sub(detail(9.), a.y(attr)),
            c(1.),
            a.sub(detail(-13.), a.z(attr)),
        ));
        let slope = a.acos(a.clamp(a.y(n), c(0.), c(1.)));
        let wr = a.smooth(c(angle * (1. - width)), c(angle * (1. + width)), slope);
        let paint = a.input3(WEATHER + 1, "snow line, cover, band centre");
        let snow = a.x(paint);
        let ws = a.mul(
            a.y(paint),
            a.smooth(
                a.mul(snow, c(1. - blend)),
                snow,
                a.add(height, a.mul(c(170.), grain(97., 22.))),
            ),
        );
        // the meadow's patches: broad warmer and cooler stands, which the grass's mean keeps
        let patches = patches_at(a, p, height, footprint);
        let meadow = a.scale(a.v([1.2 * mr, 1.14 * mg, 1.24 * mb]), patches);
        let ground = a.mix(
            a.v([r, g, b]),
            meadow,
            a.sub(c(1.), a.smooth(c(250.), c(1050.), height)),
        );
        let colour = a.mix(
            a.mix(ground, a.v([rr, rg, rb]), wr),
            a.input3(WEATHER + 2, "snow tint"),
            ws,
        );
        let lin = |x| a.pow(x, c(2.2));
        let albedo = a.vec(lin(a.x(colour)), lin(a.y(colour)), lin(a.z(colour)));
        let direct = a.mul(a.clamp(a.dot(n, sun), c(0.), c(1.)), day);
        let warm = a.mix(
            a.v([1., 0.4, 0.16]),
            a.v([1., 0.97, 0.92]),
            a.smooth(c(0.), c(0.42), a.y(sun)),
        );
        let fill = a.plus(
            a.scale(zenith, c(0.35)),
            a.scale(horizon, a.add(c(0.35), a.mul(c(0.12), a.y(n)))),
        );
        let lit = product(
            a,
            albedo,
            a.plus(fill, a.scale(warm, a.mul(c(1.5), direct))),
        );
        // The Eye's far grass: the blades' mean over the stand's share of the ground. The stand is the meadow the ground
        // already shows (above the sea, below the rock and the snow), where it is not too steep.
        let lit = if windy && eye {
            let stand = a.mul(
                a.mul(
                    a.sub(c(1.), a.smooth(c(250.), c(1050.), height)),
                    a.smooth(c(0.), c(2.), height),
                ),
                a.mul(
                    a.mul(a.sub(c(1.), wr), a.sub(c(1.), ws)),
                    a.sub(c(1.), a.smooth(c(0.5), c(0.8), slope)),
                ),
            );
            let frame = wind::frame_with(a, WIND, !on.wind);
            let damping = a.clamp(a.y(a.input3(WIND + 1, "grass damping")), c(0.), c(1.));
            let stretch = a.div(c(1.), a.clamp(a.abs(a.dot(ray, n)), c(0.05), c(1.)));
            let wide = a.mul(footprint, stretch);
            let sunlit = grass::sunlit(a, [a.y(attr), a.z(attr)], sun);
            let reach = grass::reach(a, ray, n, grass);
            let cover = a.sub(c(1.), a.exp(a.sub(c(0.), reach)));
            // The blades drawn as shapes (blades.wgsl) are the share `drawn`, a function of how long they are on screen;
            // the mean keeps the rest, whose reach leaves them out. Where they are drawn the ground between them is soil.
            let drawn = grass::drawn(a, a.div(footprint, c(0.5 * (grass[0] + grass[1]))));
            let rest = a.sub(
                c(1.),
                a.exp(a.sub(c(0.), a.mul(reach, a.sub(c(1.), drawn)))),
            );
            let light = a.plus(fill, a.scale(warm, a.mul(c(1.5), direct)));
            let soil = product(a, a.v([0.075, 0.048, 0.03]), light);
            let ground = a.mix(
                lit,
                soil,
                a.mul(a.mul(stand, drawn), grass::kept(a, footprint)),
            );
            let shaded = a.scale(ground, a.sub(c(1.), a.mul(c(0.5), a.mul(stand, cover))));
            // the mean's walk (the wind, three lit blades) is paid only where the mean shows: not on rock and snow, nor
            // where every blade is drawn
            let share = a.mul(stand, rest);
            let mean = a.when(a.less(c(0.002), share), a.v([0., 0., 0.]), || {
                grass::stand(
                    a,
                    &frame,
                    ray,
                    n,
                    p,
                    wide,
                    grass,
                    damping,
                    sun,
                    day,
                    sunlit,
                    fill,
                    warm,
                    on.filtered,
                )
                .shown
                .mean
            });
            a.mix(shaded, a.scale(mean, patches), share)
        } else {
            lit
        };
        let band = a.sub(
            c(1.),
            a.smooth(c(40.), c(60.), a.abs(a.sub(height, a.z(paint)))),
        );
        a.plus(
            lit,
            a.scale(a.v([1.6, 0.41, 0.055]), a.mul(band, a.y(weather))),
        )
    });
    let far = a.when(water, surface, || {
        ocean(a, ray, background, day, [0.94, 0.99, 1.])
    });
    let mist = a.div(c(4.5), a.add(c(1.), a.mul(c(0.003), a.abs(height))));
    let path = a.mul(distance, a.add(c(1.), mist));
    sky.expose(
        a,
        through(a, far, horizon, transmission(a, a.x(weather), path)),
    )
}

/// The three kernel functions the blades' hand-written stage calls (blades.wgsl), compiled from the same Arena as the
/// picture: `bend_` the one wind's lean at a root, `shade_` the lit blade the stand's mean also shows (with the haze and
/// the exposure), `drawn_` (a struct: p0 the share seen, p1 the stand's share of the ground, p2 the share listed). The root reaches them through
/// the attribute (metres from the Eye: east, up, north), never through the pixel.
fn blade_plans(a: &Arena, palette: &[f32], sea: f32, grass: [f32; 2]) -> (V, V, (F, F, F)) {
    let c = |x| a.f(x);
    let w = wind::frame(a, WIND);
    let damping = a.clamp(a.y(a.input3(WIND + 1, "grass damping")), c(0.), c(1.));
    let bend = a.attribute();
    let bend = grass::lean(a, &w, bend, c(0.), damping);
    // the lit blade at the fraction `t` up it (the pixel's x), rooted at the attribute
    let root = a.attribute();
    let t = a.x(a.point());
    // the ground's slope under the root, which the land's own light reads
    let sunlit = grass::sunlit(
        a,
        [a.y(a.point()), a.z(a.point())],
        a.input3(4, "sun direction"),
    );
    let eye = a.x(a.input3(EYE, "eye height above the sea"));
    let height = a.sub(a.add(eye, a.y(root)), c(sea));
    let ray = a.norm(root);
    let sky = Daylight::new(a, ray);
    let sun = a.input3(4, "sun direction");
    let weather = a.input3(WEATHER, "extinction, luminous band, daylight");
    let day = a.z(weather);
    let zenith = Daylight::new(a, a.v([0., 1., 0.])).air;
    let horizon = Daylight::new(a, a.norm(a.vec(a.x(ray), c(0.012), a.z(ray)))).air;
    let warm = a.mix(
        a.v([1., 0.4, 0.16]),
        a.v([1., 0.97, 0.92]),
        a.smooth(c(0.), c(0.42), a.y(sun)),
    );
    let fill = a.plus(a.scale(zenith, c(0.35)), a.scale(horizon, c(0.47)));
    let lean = grass::lean(a, &w, root, c(0.), damping);
    let glow = a.mul(c(0.5), a.pow(a.clamp(a.dot(ray, sun), c(0.), c(1.)), c(3.)));
    let lit = grass::lit_blade(a, t, lean, glow, sun, day, sunlit, fill, warm);
    let lit = a.scale(lit, patches_at(a, root, height, c(0.)));
    let mist = a.div(c(4.5), a.add(c(1.), a.mul(c(0.003), a.abs(height))));
    let path = a.mul(a.sqrt(a.dot(root, root)), a.add(c(1.), mist));
    let shade = sky.expose(
        a,
        through(a, lit, horizon, transmission(a, a.x(weather), path)),
    );
    // the stand: where the meadow is, as the picture's (above the sea, below the rock and the snow, not too steep)
    let q = a.attribute();
    let (footprint, above, steep) = (a.x(q), a.y(q), a.z(q));
    let slope = a.acos(a.div(c(1.), a.sqrt(a.add(c(1.), a.mul(steep, steep)))));
    let &[.., angle, width, blend] = palette else {
        unreachable!()
    };
    let wr = a.smooth(c(angle * (1. - width)), c(angle * (1. + width)), slope);
    let paint = a.input3(WEATHER + 1, "snow line, cover, band centre");
    let snow = a.x(paint);
    let ws = a.mul(
        a.y(paint),
        a.smooth(a.mul(snow, c(1. - blend)), snow, above),
    );
    let stand = a.mul(
        a.mul(
            a.sub(c(1.), a.smooth(c(250.), c(1050.), above)),
            a.smooth(c(0.), c(2.), above),
        ),
        a.mul(
            a.mul(a.sub(c(1.), wr), a.sub(c(1.), ws)),
            a.sub(c(1.), a.smooth(c(0.5), c(0.8), slope)),
        ),
    );
    let ratio = a.div(footprint, c(0.5 * (grass[0] + grass[1])));
    let drawn = (grass::drawn(a, ratio), stand, grass::kept(a, footprint));
    (bend, shade, drawn)
}

#[wasm_bindgen]
pub struct Mountains {
    eye: bool,
    ephemeris: Ephemeris,
    moons: Moons,
    flags: [f32; 4],
    wind: [f32; 4],
    damping: f32,
    eye_height: f32,
    grass: [f32; 2],
    /// the Eye's blades, drawn as shapes: `bend_`, `shade_`, `drawn_` and the view's own values
    blades: Option<[Plan; 3]>,
    /// a bench's variants of the picture (see `Switches`), built by `addVariant`; the page builds none
    variants: Vec<(Switches, Plan)>,
    /// what the picture is built from, kept for the variants
    made: (Vec<f32>, f32, bool, bool),
    blade_view: [[f32; 4]; 6],
    image: Plan,
    rays: Plan,
    camera: [[f32; 4]; 4],
}
#[wasm_bindgen]
impl Mountains {
    #[wasm_bindgen(constructor)]
    pub fn new(
        palette: &[f32],
        sea: f32,
        eye: bool,
        windy: bool,
        grass: &[f32],
    ) -> Result<Self, JsError> {
        if palette.len() != 12 {
            return Err(crate::input::length(
                "Mountain palette",
                "12",
                palette.len(),
            ));
        }
        crate::input::check(
            "Mountain palette",
            palette,
            &[
                "base red",
                "base green",
                "base blue",
                "rock red",
                "rock green",
                "rock blue",
                "meadow red",
                "meadow green",
                "meadow blue",
                "angle",
                "width",
                "blend",
            ],
        )?;
        crate::input::check("Mountains", &[sea], &["sea level"])?;
        let &[low, high] = grass else {
            return Err(crate::input::length(
                "Mountains grass height",
                "2",
                grass.len(),
            ));
        };
        crate::input::check(
            "Mountains",
            &[low, high],
            &["grass height, low", "grass height, high"],
        )?;
        let a = Arena::default();
        Ok(Self {
            eye,
            ephemeris: Ephemeris::default(),
            moons: Moons::default(),
            flags: [1., 1., 0., 0.],
            wind: [0., 0., 0., 0.],
            damping: 0.,
            eye_height: 0.,
            grass: [low, high],
            blades: (eye && windy).then(|| {
                let (bend, shade, drawn) = blade_plans(&a, palette, sea, [low, high]);
                [a.compile(bend), a.compile(shade), a.compile(drawn)]
            }),
            variants: Vec::new(),
            made: (palette.to_vec(), sea, eye, windy),
            blade_view: [[0.; 4]; 6],
            image: a.compile(landscape(&a, palette, sea, eye, windy, [low, high], ALL)),
            rays: a.compile(if eye { lens_ray(&a) } else { ray_at(&a) }),
            camera: [[0.; 4]; 4],
        })
    }
    /// The wind of the next pictures: the clock (s), the mean speed (m/s), the bearing it comes from (degrees clockwise
    /// from north) and the gust amount (0 to 1). Read by The Eye's sea.
    #[wasm_bindgen(js_name=setWind)]
    pub fn set_wind(&mut self, time: f64, speed: f64, from: f64, gust: f64) -> Result<(), JsError> {
        crate::input::check(
            "Mountains.setWind",
            &[time, speed, from, gust],
            &["time", "wind speed", "wind bearing", "gust amount"],
        )?;
        self.wind = [
            time as f32,
            speed as f32,
            from.to_radians() as f32,
            gust as f32,
        ];
        Ok(())
    }
    /// How little the grass answers the wind (0 as Landfall's grass, 1 not at all). Read by The Eye's far grass.
    #[wasm_bindgen(js_name=setGrassDamping)]
    pub fn set_grass_damping(&mut self, damping: f64) -> Result<(), JsError> {
        crate::input::check("Mountains.setGrassDamping", &[damping], &["damping"])?;
        if !(0. ..=1.).contains(&damping) {
            return Err(JsError::new(&format!(
                "Mountains.setGrassDamping: damping {damping} is outside 0 to 1. Write instead: a number from 0 (as Landfall's grass) to 1 (the grass does not move)."
            )));
        }
        self.damping = damping as f32;
        Ok(())
    }
    /// The Eye's height above the sea (m), which the blades' light and haze read.
    #[wasm_bindgen(js_name=setEyeHeight)]
    pub fn set_eye_height(&mut self, height: f64) -> Result<(), JsError> {
        crate::input::check("Mountains.setEyeHeight", &[height], &["eye height"])?;
        self.eye_height = height as f32;
        Ok(())
    }
    /// The WGSL of the blades' pass: `bend_`, `shade_` and `drawn_` (kernel-written, bindings 2, 3 and 4) under the
    /// hand-written stage in blades.wgsl; empty when this scene draws none. Its bindings: 0 the view, 1 the terrain's
    /// grid, 5 the rings.
    #[wasm_bindgen(js_name=bladeCode)]
    pub fn blade_code(&self) -> String {
        let Some([bend, shade, drawn]) = &self.blades else {
            return String::new();
        };
        format!(
            "{}{}{}{}{}",
            bend.function_with("bend_", 2, 0),
            shade.function_with("shade_", 3, 0),
            drawn.function_with("drawn_", 4, 0),
            day::DISPLAY,
            include_str!("blades.wgsl")
        )
    }
    /// What the blades' pass reads this picture: the view (camera, then [logarithmic, clock, grass height low, high]
    /// and a spare row), then `bend_`'s, `shade_`'s and `drawn_`'s values; their lengths are `bladeLengths`.
    #[wasm_bindgen(js_name=bladeValues)]
    pub fn blade_values(&self) -> Vec<f32> {
        let Some([bend, shade, drawn]) = &self.blades else {
            return vec![];
        };
        self.blade_view
            .concat()
            .into_iter()
            .chain(bend.uniforms().iter().copied())
            .chain(shade.uniforms().iter().copied())
            .chain(drawn.uniforms().iter().copied())
            .collect()
    }
    #[wasm_bindgen(js_name=bladeLengths)]
    pub fn blade_lengths(&self) -> Vec<u32> {
        let Some([bend, shade, drawn]) = &self.blades else {
            return vec![];
        };
        [
            24,
            bend.uniforms().len(),
            shade.uniforms().len(),
            drawn.uniforms().len(),
        ]
        .map(|n| n as u32)
        .to_vec()
    }
    /// Reachable nodes, eliminated nodes, cumulative frame evaluations and sample arithmetic of the picture.
    /// Bench only: compile one more picture without the switches that are false (the wind, the sea's waves, the grass
    /// mean's three taps), once, before the timing. The Eye's windy picture only. Its code is `variantCode`.
    #[wasm_bindgen(js_name=addVariant)]
    pub fn add_variant(&mut self, wind: bool, waves: bool, filtered: bool) -> Result<(), JsError> {
        let on = Switches {
            wind,
            waves,
            filtered,
        };
        let (palette, sea, eye, windy) = &self.made;
        if !(*eye && *windy) {
            return Err(JsError::new(
                "Mountains.addVariant: only the Eye's windy picture has switches. Open the Eye scene.",
            ));
        }
        if on == ALL || self.variants.iter().any(|(known, _)| *known == on) {
            return Ok(());
        }
        let a = Arena::default();
        let plan = a.compile(landscape(&a, palette, *sea, *eye, *windy, self.grass, on));
        self.variants.push((on, plan));
        Ok(())
    }
    /// The uniform values a variant reads (its own list: the kernel precomputes what its code needs), for the picture
    /// last observed.
    #[wasm_bindgen(js_name=variantUniforms)]
    pub fn variant_uniforms(
        &self,
        wind: bool,
        waves: bool,
        filtered: bool,
    ) -> Result<Vec<f32>, JsError> {
        self.variant(wind, waves, filtered)
            .map(|plan| plan.uniforms().to_vec())
    }
    fn variant(&self, wind: bool, waves: bool, filtered: bool) -> Result<&Plan, JsError> {
        let on = Switches {
            wind,
            waves,
            filtered,
        };
        self.variants
            .iter()
            .find(|(known, _)| *known == on)
            .map(|(_, plan)| plan)
            .ok_or_else(|| {
                JsError::new(
                    "Mountains: that variant was not built. Call addVariant with the same switches first.",
                )
            })
    }
    /// The WGSL of a variant built by `addVariant` (as `code`, with its picture).
    #[wasm_bindgen(js_name=variantCode)]
    pub fn variant_code(
        &self,
        direct: bool,
        wind: bool,
        waves: bool,
        filtered: bool,
    ) -> Result<String, JsError> {
        let plan = self.variant(wind, waves, filtered)?;
        Ok(self.code_with(direct, plan))
    }
    pub fn stats(&self) -> Vec<u32> {
        self.image.stats()
    }
    #[wasm_bindgen(js_name=setMoons)]
    pub fn set_moons(&mut self, records: &[f32]) -> bool {
        self.moons.replace(records)
    }
    pub fn body(&self, index: u32) -> Vec<f32> {
        self.ephemeris.body(index)
    }
    pub fn observe(&mut self, values: &[f64]) -> Result<Vec<f32>, wasm_bindgen::JsError> {
        let &[w, h, yaw, pitch, fov, hour, k, band, snow, cover, centre, r, g, b, mode, ref settings @ ..] =
            values
        else {
            return Err(crate::input::length(
                "Mountains.observe",
                if self.eye { "15, 19 or 21" } else { "15" },
                values.len(),
            ));
        };
        let (days, latitude, sun, indexed, logarithmic) = match settings {
            &[days, latitude, bearing, elevation, indexed, logarithmic] if self.eye => (
                days,
                latitude,
                Some([bearing, elevation]),
                indexed,
                logarithmic,
            ),
            &[days, latitude, indexed, logarithmic] if self.eye => {
                (days, latitude, None, indexed, logarithmic)
            }
            [] => (20625., 40., None, 1., 1.),
            _ => {
                return Err(crate::input::length(
                    "Mountains.observe",
                    if self.eye { "15, 19 or 21" } else { "15" },
                    values.len(),
                ))
            }
        };
        crate::input::check(
            "Mountains.observe",
            values,
            &[
                "width",
                "height",
                "yaw",
                "pitch",
                "focal",
                "hour",
                "haze",
                "band",
                "snow line",
                "snow cover",
                "band height",
                "red",
                "green",
                "blue",
                "projection",
                "days",
                "latitude",
            ],
        )?;
        if let Some(angles) = sun {
            crate::input::sun("Mountains.observe", &angles)?;
        }
        crate::input::check(
            "Mountains.observe",
            &[indexed, logarithmic],
            &["indexed", "logarithmic"],
        )?;
        let mut view = View::new(
            w as f32,
            h as f32,
            yaw.rem_euclid(360.) as f32,
            pitch as f32,
        );
        if self.eye {
            view.eye(fov as f32, mode as f32);
        } else {
            view.lens(fov as f32);
        }
        self.camera = view.camera();
        self.flags = [indexed as f32, logarithmic as f32, 0., 0.];
        let light = self.ephemeris.light([days, hour, latitude], sun);
        let mut rows = [[0.; 4]; EYE + 1];
        rows[..day::INPUTS].copy_from_slice(&day::inputs(self.camera, light, view.edge()));
        if self.eye {
            rows[day::INPUTS..MOONS].copy_from_slice(&night::inputs(light, 23., 1.));
            rows[MOONS..WEATHER].copy_from_slice(self.moons.bindings(view.edge(), light.sun));
        }
        rows[WEATHER] = [
            k as f32,
            band as f32,
            ((light.sun.y + 0.035) * 7.).clamp(0., 1.),
            0.,
        ];
        rows[WEATHER + 1] = [snow as f32, cover as f32, centre as f32, 0.];
        rows[WEATHER + 2] = [r as f32, g as f32, b as f32, 0.];
        rows[WIND] = [self.wind[0], self.wind[1], self.wind[2], 0.];
        rows[WIND + 1] = [self.wind[3], self.damping, 0., 0.];
        rows[EYE] = [self.eye_height, 0., 0., 0.];
        self.rays.update(&self.camera);
        self.image.update(&rows);
        for (_, plan) in &mut self.variants {
            plan.update(&rows);
        }
        if let Some(blades) = &mut self.blades {
            for plan in blades {
                plan.update(&rows);
            }
            self.blade_view[..4].copy_from_slice(&self.camera);
            self.blade_view[4] = [
                logarithmic as f32,
                self.wind[0],
                self.grass[0],
                self.grass[1],
            ];
        }
        Ok(self.image.uniforms().to_vec())
    }
    pub fn hits(&self) -> Vec<f32> {
        if self.eye {
            self.rays
                .uniforms()
                .iter()
                .chain(&self.flags)
                .copied()
                .collect()
        } else {
            self.camera.concat()
        }
    }
    pub fn ray(&self, x: f32, y: f32) -> Vec<f32> {
        let d = glam::Vec3::from_array(self.rays.sample([x, y, 0.]));
        if self.eye {
            d.normalize().extend(1. / d.length()).to_array().to_vec()
        } else {
            d.to_array().to_vec()
        }
    }
    pub fn shade(&self, x: f32, y: f32, hit: &[f32]) -> Result<Vec<u8>, JsError> {
        if hit.len() != 4 {
            return Err(crate::input::length("Mountains.shade hit", "4", hit.len()));
        }
        crate::input::check(
            "Mountains.shade",
            hit,
            &["distance", "elevation", "east slope", "north slope"],
        )?;
        Ok(crate::encode(
            self.image.surface([x, y, hit[0]], [hit[1], hit[2], hit[3]]),
        ))
    }
    pub fn code(&self, direct: bool) -> String {
        self.code_with(direct, &self.image)
    }
    fn code_with(&self, direct: bool, image: &Plan) -> String {
        let (source, fetch) = if direct {
            (self.resolve_code(2), "resolve(p)")
        } else {
            (
                "@group(0) @binding(1) var saved:texture_2d<f32>;".to_owned(),
                "textureLoad(saved,vec2i(p.xy),0)",
            )
        };
        // with blades drawn over it the picture also writes its depth (the distance, d / (d + 50): 1 for the sky), which
        // the blades are tested against
        let fs = if self.blades.is_some() {
            format!(
                "struct Shown {{ @location(0) colour:vec4f, @builtin(frag_depth) depth:f32 }}
        @fragment fn fs(@builtin(position) p:vec4f)->Shown {{
            let h={fetch};
            let d=abs(h.x);
            return Shown(vec4f(display(evaluate(vec3f(p.xy,h.x),h.yzw)),1.),select(d/(d+50.),1.,h.x==0.));
        }}"
            )
        } else {
            format!(
                "@fragment fn fs(@builtin(position) p:vec4f)->@location(0) vec4f {{
            let h={fetch};
            return vec4f(display(evaluate(vec3f(p.xy,h.x),h.yzw)),1.);
        }}"
            )
        };
        format!("{VERTEX}{}{}{source}{fs}", day::DISPLAY, image.function())
    }
    #[wasm_bindgen(js_name=hitsCode)]
    pub fn hits_code(&self) -> String {
        let resolve = self.resolve_code(0);
        format!(
            "{VERTEX}{resolve}
        @fragment fn fs(@builtin(position) p:vec4f)->@location(0) vec4f {{return resolve(p);}}"
        )
    }
    fn resolve_code(&self, binding: usize) -> String {
        let sample = if self.eye {
            let flags = self.rays.uniforms().len() / 4;
            format!(
                "{} fn resolve(p:vec4f)->vec4f {{
                let ray=hits_evaluate(vec3f(p.xy,0.));
                let flags=hits_bindings[{flags}];
                return encounter(ray*inverseSqrt(dot(ray,ray)),1./length(ray),flags.y>0.,flags.x>0.);
            }}",
                self.rays.function_with("hits_", binding, 1)
            )
        } else {
            format!(
                "@group(0) @binding({binding}) var<uniform> camera:array<vec4f,4>;{PERSPECTIVE}"
            )
        };
        format!("{sample}{RESOLVE}")
    }
}
const PERSPECTIVE: &str = "
fn resolve(p:vec4f)->vec4f {
            let xy=p.xy-camera[3].xy;
            let d=normalize(camera[0].xyz+xy.x*camera[1].xyz-xy.y*camera[2].xyz);
            return encounter(d,length(camera[1].xyz),camera[3].w>0.,camera[3].z>0.);
}";
const RESOLVE: &str = "
fn encounter(d:vec3f,pixel:f32,logRadius:bool,indexed:bool)->vec4f {
            let hit=terrainHit(d,logRadius,indexed);
            if hit.x>=0. {return hit;}
            let q=d.xz*(-hit.x);
            let w=max(-hit.x*pixel*1.5,0.9*(length(q)+terrainR0)*terrainDu);
            let dx=vec2f(w,0.);
            let sx=terrainHeight(q+dx,logRadius)-terrainHeight(q-dx,logRadius);
            let sz=terrainHeight(q+dx.yx,logRadius)-terrainHeight(q-dx.yx,logRadius);
            return vec4f(hit.xy,vec2f(sx,sz)/(2.*w));
}";
