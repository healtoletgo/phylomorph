// The encounter supplies signed distance plus one surface attribute (height
// and east/north slopes). Pigment and relief never enter the height provider.
use crate::{
    coast::{eye_background, ocean, reflected, Ephemeris},
    cover,
    day::{self, product, Daylight},
    grass, land, light, night, season,
    noise::noise,
    sky::{lens_project, lens_ray},
    waves, wind, Arena, Plan, F, V, VERTEX,
};
use wasm_bindgen::prelude::*;

const WEATHER: usize = night::END;
// after the weather's two rows: the wind's (time, speed, bearing; gust amount)
const WIND: usize = WEATHER + 2;

// after the weather's rows and the wind's: the Eye's height above the sea (m), for the blades' light and haze
const EYE: usize = WIND + wind::ROWS;
// after the Eye's: the season (season.rs), then the light on the land (light.rs)
const SEASON: usize = EYE + 1;
const LIGHT: usize = SEASON + season::ROWS;
/// the rows of the view the stages read (light.wgsl, blades.wgsl)
/// the camera and the lights (7 rows), the season, and the moon
const VIEW_MOON: usize = 7 + season::ROWS;
const VIEW_ROWS: usize = VIEW_MOON + 3;

/// The meadow's broad warmer and cooler patches at the place `p` (metres from the Eye): the coast's, where no
/// blade is drawn.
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

/// The share of ground of this slope (east and north) that steep rock leaves to the meadow (shaders.ts, grassCover).
fn level_share(a: &Arena, slope: [F; 2], angle: f32, width: f32) -> F {
    let c = |x| a.f(x);
    let g = a.add(a.mul(slope[0], slope[0]), a.mul(slope[1], slope[1]));
    let slope = a.acos(a.div(c(1.), a.sqrt(a.add(c(1.), g))));
    a.sub(
        c(1.),
        a.smooth(c(angle * (1. - width)), c(angle * (1. + width)), slope),
    )
}
/// What a bench's picture is built with (true as the page ships it): `grass` is all of the Eye's grass, wind and waves
/// (the stand's mean, its wind, light and hand-off to the blades, and the sea's waves). Off is not built: the code is
/// not there, which is as near as the kernel gets to the picture before the grass.
#[derive(Clone, Copy, PartialEq)]
struct Switches {
    grass: bool,
}
const ALL: Switches = Switches { grass: true };

fn landscape(
    a: &Arena,
    palette: &[f32],
    sea: f32,
    windy: bool,
    grass: [f32; 2],
    on: Switches,
) -> V {
    let c = |x| a.f(x);
    let (ray, pixel) = {
        let v = lens_ray(a);
        (a.norm(v), a.div(c(1.), a.sqrt(a.dot(v, v))))
    };
    let hit = a.z(a.point());
    let distance = a.abs(hit);
    let water = a.less(c(0.), hit);
    let sky_ray = a.when(water, ray, || {
        let calm = reflected(a, ray, pixel);
        if !windy || !on.grass {
            return calm;
        }
        // The Eye's sea takes the wind: the waves at the place the look meets the sea, as far as the footprint
        // resolves them.
        let frame = wind::frame(a, WIND);
        // A look that meets the sea at a grazing angle covers a stretch 1/sin(grazing) longer than it is wide (the
        // sea is flat, so sin(grazing) is the ray's height over its length); a footprint of the width alone lets
        // waves shorter than the stretch alias into rings about the Eye.
        let at = a.scale(ray, distance);
        let stretch = a.div(c(1.), a.clamp(a.abs(a.y(ray)), c(0.01), c(1.)));
        let footprint = a.mul(a.mul(distance, pixel), stretch);
        waves::turned(a, calm, &waves::slope(a, &frame, at, footprint))
    });
    let sky = Daylight::new(a, sky_ray);
    let arriving = light::Arriving::new(a, LIGHT);
    let (way, direct) = (arriving.way, arriving.direct);
    let weather = a.input3(WEATHER, "extinction, daylight");
    let day = a.y(weather);
    let attr = a.attribute();
    let height = a.sub(a.x(attr), c(sea));
    let horizon = Daylight::new(a, a.norm(a.vec(a.x(ray), c(0.012), a.z(ray)))).air;
    let background = eye_background(a, &sky, pixel);
    let surface = a.when(a.less(hit, c(0.)), background, || {
        let [r, g, b, rr, rg, rb, mr, mg, mb, sr, sg, sb, _, _, _, _, _, _, angle, width, blend] =
        *palette
    else {
            panic!("invalid landscape palette")
        };
        let p = a.scale(ray, distance);
        let footprint = a.mul(distance, pixel);
        // the ground: its colour, the way it faces, and (`open`) the share of the sky's light it takes, the share that is
        // meadow and the share of the sun's its own shape lets by
        let (albedo, n, open) = if windy {
            let plain = a.y(a.input3(EYE, "eye height above the sea; 1: the ground's means alone"));
            let seen = a.add(footprint, a.mul(plain, c(1e6)));
            let paint = a.input3(WEATHER + 1, "snow line, cover");
            let snow = a.x(a.input3(SEASON + 1, "season: snow, leaves out, turned"));
            // where the grass has not come up yet the ground under it is bare
            let high = a.z(a.input3(SEASON + 2, "season: flowers, growth, the grass's height"));
            let ungrown = a.sub(c(1.), high);
            let land = land::shown(
                a,
                a.vec(a.x(p), height, a.z(p)),
                a.vec(a.y(attr), a.z(attr), seen),
                a.vec(a.x(paint), a.add(a.mul(c(2.), a.y(paint)), ungrown), snow),
                way,
            );
            (land.colour, land.facing, land.open)
        } else {
            let grain = |size: f32, shift: f32| grain_at(a, p, height, footprint, size, shift);
            let detail = |s| a.add(a.mul(c(0.32), grain(45., s)), a.mul(c(0.23), grain(3., s)));
            let n = a.norm(a.vec(
                a.sub(detail(9.), a.y(attr)),
                c(1.),
                a.sub(detail(-13.), a.z(attr)),
            ));
            let slope = a.acos(a.clamp(a.y(n), c(0.), c(1.)));
            let wr = a.smooth(c(angle * (1. - width)), c(angle * (1. + width)), slope);
            let paint = a.input3(WEATHER + 1, "snow line, cover");
            let snow = a.x(paint);
            let ws = a.mul(
                a.y(paint),
                a.smooth(
                    a.mul(snow, c(1. - blend)),
                    snow,
                    a.add(height, a.mul(c(170.), grain(97., 22.))),
                ),
            );
            // its patches: broad warmer and cooler stands
            let patches = patches_at(a, p, height, footprint);
            let meadow = a.scale(a.v([1.2 * mr, 1.14 * mg, 1.24 * mb]), patches);
            let ground = a.mix(
                a.v([r, g, b]),
                meadow,
                a.sub(c(1.), a.smooth(c(250.), c(1050.), height)),
            );
            let colour = a.mix(a.mix(ground, a.v([rr, rg, rb]), wr), a.v([sr, sg, sb]), ws);
            let lin = |x| a.pow(x, c(2.2));
            let albedo = a.vec(lin(a.x(colour)), lin(a.y(colour)), lin(a.z(colour)));
            (albedo, n, a.v([1., 0., 1.]))
        };
        // the Eye's shadows: the share of the sun that reaches a place so far over its ground
        let past = |above: f32| match windy {
            true => a.x(a.lookup("shadowed", &[p, a.v([above, 0., 0.])], unshadowed)),
            false => c(1.),
        };
        let lit = a.mul(a.clamp(a.dot(n, way), c(0.), c(1.)), past(0.));
        let lit = a.mul(lit, a.z(open));
        let fill = arriving.fill(a, n);
        let lit = product(
            a,
            albedo,
            a.plus(a.scale(fill, a.x(open)), a.scale(direct, lit)),
        );
        // The Eye's far grass: the blades' mean over the stand's share of the ground.
        let seen = if windy && on.grass {
            let stand = a.y(open);
            // (the stand stands on the ground's slope, not on its crumbs)
            let n = a.norm(a.vec(a.sub(c(0.), a.y(attr)), c(1.), a.sub(c(0.), a.z(attr))));
            let frame = wind::frame(a, WIND);
            let stretch = a.div(c(1.), a.clamp(a.abs(a.dot(ray, n)), c(0.05), c(1.)));
            let wide = a.mul(footprint, stretch);
            let sunlit = a.mul(
                grass::sunlit(a, [a.y(attr), a.z(attr)], way),
                past(0.25 * (grass[0] + grass[1])),
            );
            let reach = grass::reach(a, ray, n, grass);
            // (grass still coming up is so much of its height)
            let high = a.z(a.input3(SEASON + 2, "season: flowers, growth, the grass's height"));
            let reach = a.mul(reach, a.add(high, c(1e-3)));
            let cover = a.sub(c(1.), a.exp(a.sub(c(0.), reach)));
            // The blades drawn as shapes (blades.wgsl) are the share `drawn`, a function of how long they are on screen.
            // Fewer are listed farther off, each wider, so together they hide as much ground, and what shows between them
            // is the ground itself. Past the widest a blade may be they leave gaps: the mean fills those (`whole` under 1).
            let tall = 0.5 * (grass[0] + grass[1]);
            let drawn = grass::drawn(a, a.div(footprint, a.mul(c(tall), a.add(high, c(1e-3)))));
            let facing = a.sub(c(0.), a.dot(ray, n));
            let whole = a.mul(drawn, grass::whole(a, footprint, facing, distance, tall));
            let shaded = a.scale(lit, a.sub(c(1.), a.mul(c(0.5), a.mul(stand, cover))));
            // the mean's walk (the wind, three lit blades) is paid only where the mean shows: not on rock and snow, and
            // not under drawn blades, where it shows in a few gaps: there the same lit blades in the wind's mean
            // the grass hides the share `grass_share` of the ground, the drawn blades `whole` of that: so between them
            // the mean is the rest of it, over the ground they leave
            let grass_share = a.mul(stand, cover);
            let share = a.div(
                a.mul(grass_share, a.sub(c(1.), whole)),
                a.sub(c(1.001), a.mul(grass_share, whole)),
            );
            let open = a.sub(c(1.), drawn);
            let plain = a.y(a.input3(EYE, "eye height above the sea; 1: the ground's means alone"));
            let seen = a.add(footprint, a.mul(plain, c(1e6)));
            let tint = product(
                a,
                land::tint(a, p, seen),
                a.input3(SEASON, "season: the grass's colour"),
            );
            let shown = |lean| grass::stand(a, ray, reach, lean, tint, way, sunlit, fill, direct);
            let steady = shown(grass::steady(a, &frame));
            let walks = a.mul(share, open);
            let mean = a.when(a.less(c(0.01), walks), steady, || {
                a.mix(steady, shown(grass::lean(a, &frame, p, wide)), open)
            });
            // the flowers too small to draw colour the grass they stand in, lit as its tips are
            let bloom = a.when(a.less(c(0.01), share), a.v([0.; 3]), || {
                let (colour, part) = land::flowers(
                    a,
                    a.vec(a.x(p), height, a.z(p)),
                    a.vec(
                        footprint,
                        a.clamp(facing, c(0.), c(1.)),
                        a.sub(c(1.), plain),
                    ),
                );
                let glow = grass::glow(a, ray, way);
                let high = a.add(land::flowers_face(a, ray, way), glow);
                let light = a.plus(fill, a.scale(direct, a.mul(sunlit, high)));

                let part = a.mul(a.x(part), a.input(SEASON + 2, "season: flowers"));
                a.scale(a.minus(product(a, colour, light), mean), part)
            });
            a.mix(shaded, a.plus(mean, bloom), share)
        } else {
            lit
        };
        arriving.by_night(a, seen)
    });
    let far = a.when(water, surface, || {
        ocean(a, ray, background, day, [0.94, 0.99, 1.])
    });
    let seen = light::aerial(a, far, horizon, a.x(weather), distance, height);
    sky.expose(a, seen)
}

/// The CPU knows no shadows: its colours are what the picture shows with the shadow map cleared.
fn unshadowed(_: [[f32; 3]; 3]) -> [f32; 3] {
    [1.; 3]
}

/// The shadow map's readers (shadow.wgsl), their texture and sampler at these bindings; the people's light pictures are
/// at the same three for everyone (src/arising/shadow.js, PEOPLE).
fn shadow_code(texture: usize) -> String {
    format!(
        "@group(0) @binding({texture}) var shadow_map: texture_2d<f32>;\n@group(0) @binding({}) var shadow_filter: sampler;\n\
         @group(0) @binding(20) var people_light: texture_depth_2d_array;\n\
         @group(0) @binding(21) var light_nearer: sampler_comparison;\n\
         @group(0) @binding(22) var lit_people: texture_2d<f32>;\n{}{}",
        texture + 1,
        crate::radial::constants(),
        include_str!("shadow.wgsl")
    )
}

/// The kernel functions the blades' hand-written stage calls (blades.wgsl), compiled from the same Arena as the
/// picture: `bend_` the one wind's lean at a root, `drawn_` (a vec3f: x the share seen, y the stand's share of the ground, z the share listed), and `project_` (the lens, sky.rs lens_project). The root reaches them through
/// the attribute (metres from the Eye: east, up, north), never through the pixel.
fn blade_plans(a: &Arena, palette: &[f32], grass: [f32; 2]) -> (V, V) {
    let c = |x| a.f(x);
    let w = wind::frame(a, WIND);
    let bend = a.attribute();
    let bend = grass::lean(a, &w, bend, c(0.));
    // the share of the ground that rock, snow and sea leave the meadow, as the picture's
    let q = a.attribute();
    let (footprint, above, steep) = (a.x(q), a.y(q), a.z(q));
    let &[.., angle, width, blend] = palette else {
        unreachable!()
    };
    let paint = a.input3(WEATHER + 1, "snow line, cover");
    let snow = a.x(paint);
    let ws = a.mul(
        a.y(paint),
        a.smooth(a.mul(snow, c(1. - blend)), snow, above),
    );
    let stand = a.mul(
        a.mul(
            level_share(a, [steep, c(0.)], angle, width),
            a.sub(c(1.), ws),
        ),
        a.smooth(c(0.), c(0.1), above),
    );
    let high = a.z(a.input3(SEASON + 2, "season: flowers, growth, the grass's height"));
    let tall = a.mul(c(0.5 * (grass[0] + grass[1])), a.add(high, c(1e-3)));
    let ratio = a.div(footprint, tall);
    let drawn = a.vec(grass::drawn(a, ratio), stand, grass::kept(a, footprint));
    (bend, drawn)
}

#[wasm_bindgen]
pub struct Mountains {
    ephemeris: Ephemeris,
    wind: [f32; 5],
    eye_height: f32,
    /// how much of its growth everything living has, 0 to 1
    grown: f32,
    /// how much of the sun and of the moon is not in the sky, having left it as drops (becoming.js), each 0 to 1
    left: [f32; 2],
    mist: f32,
    /// whether the night has its moon
    moon: bool,
    grass: [f32; 2],
    /// the land's own colours and number (land.rs)
    ground: land::Ground,
    /// the ground's detail is drawn (a bench compares the CPU's means with the picture's, without it)
    detail: bool,
    /// the Eye's blades, drawn as shapes: `bend_`, `drawn_` and the lens
    blades: Option<[Plan; 3]>,
    /// a bench's variants of the picture (see `Switches`), built by `addVariant`; the page builds none
    variants: Vec<(Switches, Plan)>,
    /// what the picture is built from, kept for the variants
    made: (Vec<f32>, f32, bool),
    /// the light on the land, worked out when the sun or the moon has moved
    lamp: light::Lamp,
    blade_view: [[f32; 4]; VIEW_ROWS],
    /// what stands on the land is lit by (light.rs), in the order of light::NAMES; the Eye's only
    lights: Vec<Plan>,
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
        windy: bool,
        grass: &[f32],
        seed: u32,
    ) -> Result<Self, JsError> {
        if palette.len() != 21 {
            return Err(crate::input::length(
                "Mountain palette",
                "21",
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
                "snow red",
                "snow green",
                "snow blue",
                "soil red",
                "soil green",
                "soil blue",
                "pebbles red",
                "pebbles green",
                "pebbles blue",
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
        let ground = {
            let &[_, _, _, rr, rg, rb, mr, mg, mb, sr, sg, sb, er, eg, eb, pr, pg, pb, angle, width, blend] = palette
            else {
                unreachable!()
            };
            let linear = |c: [f32; 3]| c.map(|x| x.powf(2.2));
            land::Ground {
                meadow: linear([mr, mg, mb]),
                rock: linear([rr, rg, rb]),
                snow: linear([sr, sg, sb]),
                soil: linear([er, eg, eb]),
                pebbles: linear([pr, pg, pb]),
                at: [angle, width],
                blend,
                seed,
            }
        };
        if windy {
            land::set(ground);
        }
        let a = Arena::default();
        Ok(Self {
            ephemeris: Ephemeris::default(),
            wind: [0.; 5],
            eye_height: 0.,
            grown: 1.,
            left: [0.; 2],
            mist: 0.,
            moon: true,
            grass: [low, high],
            ground,
            detail: true,
            blades: windy.then(|| {
                let (bend, drawn) = blade_plans(&a, palette, [low, high]);
                [
                    a.compile(bend),
                    a.compile(drawn),
                    a.compile(lens_project(&a)),
                ]
            }),
            variants: Vec::new(),
            made: (palette.to_vec(), sea, windy),
            blade_view: [[0.; 4]; VIEW_ROWS],
            lights: if windy {
                let rows = light::Rows {
                    weather: WEATHER,
                    wind: WIND,
                    eye: EYE,
                    light: LIGHT,
                };
                light::plans(&a, &rows, sea).map(|v| a.compile(v)).into()
            } else {
                Vec::new()
            },
            image: a.compile(landscape(&a, palette, sea, windy, [low, high], ALL)),
            rays: a.compile(lens_ray(&a)),
            lamp: light::Lamp::new(&a),
            camera: [[0.; 4]; 4],
        })
    }
    /// The wind of the next pictures: the clock (s), the mean speed (m/s), the bearing it comes from (degrees clockwise
    /// from north), the gust amount (0 to 1) and how far it has blown since the scene opened (m).
    #[wasm_bindgen(js_name=setWind)]
    pub fn set_wind(
        &mut self,
        time: f64,
        speed: f64,
        from: f64,
        gust: f64,
        gone: f64,
    ) -> Result<(), JsError> {
        crate::input::check(
            "Mountains.setWind",
            &[time, speed, from, gust, gone],
            &[
                "time",
                "wind speed",
                "wind bearing",
                "gust amount",
                "way blown",
            ],
        )?;
        self.wind = [
            time as f32,
            speed as f32,
            from.to_radians() as f32,
            gust as f32,
            gone as f32,
        ];
        Ok(())
    }
    /// Bench only: draw the ground's detail, or its means alone, which are what the CPU knows of it (land.rs).
    #[wasm_bindgen(js_name=setDetail)]
    pub fn set_detail(&mut self, on: bool) {
        self.detail = on;
    }
    /// How much of its growth everything living has, 0 (bare earth) to 1.
    #[wasm_bindgen(js_name=setGrown)]
    pub fn set_grown(&mut self, grown: f64) -> Result<(), JsError> {
        crate::input::check("Mountains.setGrown", &[grown], &["share grown"])?;
        self.grown = grown as f32;
        Ok(())
    }
    /// How much of the sun and of the moon has left the sky, 0 (whole) to 1. Their discs shrink; their light on the land
    /// stays.
    #[wasm_bindgen(js_name=setLeft)]
    pub fn set_left(&mut self, sun: f64, moon: f64) -> Result<(), JsError> {
        crate::input::check("Mountains.setLeft", &[sun, moon], &["share of the sun", "share of the moon"])?;
        self.left = [sun as f32, moon as f32];
        Ok(())
    }
    /// Whether the night has its moon, and the moon's light.
    #[wasm_bindgen(js_name=setMoon)]
    pub fn set_moon(&mut self, moon: bool) {
        self.moon = moon;
    }
    /// How much mist lies on the land, 0 to 1.
    #[wasm_bindgen(js_name=setMist)]
    pub fn set_mist(&mut self, mist: f64) -> Result<(), JsError> {
        crate::input::check("Mountains.setMist", &[mist], &["mist"])?;
        self.mist = mist as f32;
        Ok(())
    }
    /// The Eye's height above the sea (m), which the blades' light and haze read.
    #[wasm_bindgen(js_name=setEyeHeight)]
    pub fn set_eye_height(&mut self, height: f64) -> Result<(), JsError> {
        crate::input::check("Mountains.setEyeHeight", &[height], &["eye height"])?;
        self.eye_height = height as f32;
        Ok(())
    }
    /// The WGSL of the blades' pass: `bend_`, `drawn_`, the lens (bindings 2 to 4) and the light (11 to 14), kernel-written, under the
    /// hand-written stage in blades.wgsl; empty when this scene draws none. Its bindings: 0 the view, 1 the terrain's
    /// grid, 5 the rings.
    #[wasm_bindgen(js_name=bladeCode)]
    pub fn blade_code(&self) -> String {
        let Some([bend, drawn, lens]) = &self.blades else {
            return String::new();
        };
        // the meadow's light: the land's own (light.rs)
        let lights: String = (11..)
            .zip(self.meadow_lights())
            .map(|(binding, (plan, name))| plan.function_with(name, binding))
            .collect();
        format!(
            "{}{}{}{}{}{}{lights}{}{}",
            shadow_code(7),
            cover::code(9, self.ground.seed),
            bend.function_with("bend_", 2),
            drawn.function_with("drawn_", 3),
            lens.function_with("project_", 4),
            [day::DISPLAY, light::BY_NIGHT].concat(),
            land::meadow_code(self.ground.seed),
            concat!(
                include_str!("blades.wgsl"),
                include_str!("flower_shapes.wgsl"),
                include_str!("head_shapes.wgsl")
            )
        )
    }
    fn meadow_lights(&self) -> impl Iterator<Item = (&Plan, &'static str)> {
        self.lights
            .iter()
            .zip(light::NAMES)
            .filter(|(_, name)| ["direct_", "fill_", "air_", "expose_"].contains(name))
    }
    /// What the blades' pass reads this picture: the view (camera, then [spare, clock, grass height low, high]
    /// the way to the sun, and the way to the light on the land), then `bend_`'s, `drawn_`'s, the lens's and the meadow's light's values; their lengths are `bladeLengths`.
    #[wasm_bindgen(js_name=bladeValues)]
    pub fn blade_values(&self) -> Vec<f32> {
        let Some([bend, drawn, lens]) = &self.blades else {
            return vec![];
        };
        self.blade_view
            .concat()
            .into_iter()
            .chain(bend.uniforms().iter().copied())
            .chain(drawn.uniforms().iter().copied())
            .chain(lens.uniforms().iter().copied())
            .chain(
                self.meadow_lights()
                    .flat_map(|(plan, _)| plan.uniforms().iter().copied()),
            )
            .collect()
    }
    #[wasm_bindgen(js_name=bladeLengths)]
    pub fn blade_lengths(&self) -> Vec<u32> {
        let Some([bend, drawn, lens]) = &self.blades else {
            return vec![];
        };
        [
            4 * VIEW_ROWS,
            bend.uniforms().len(),
            drawn.uniforms().len(),
            lens.uniforms().len(),
        ]
        .into_iter()
        .chain(self.meadow_lights().map(|(plan, _)| plan.uniforms().len()))
        .map(|n| n as u32)
        .collect()
    }
    /// The WGSL a layer that stands on the land is written on (light.wgsl), over the kernel's functions; empty when the
    /// scene has none. Its bindings, in group 0: 0 the view, 1 the terrain's grid, from 2 the functions' values.
    #[wasm_bindgen(js_name=lightCode)]
    pub fn light_code(&self) -> String {
        if self.lights.is_empty() {
            return String::new();
        }
        let functions: String = (2..)
            .zip(self.lights.iter().zip(light::NAMES))
            .map(|(binding, (plan, name))| plan.function_with(name, binding))
            .collect();
        functions
            + &shadow_code(2 + light::NAMES.len())
            + &cover::code(4 + light::NAMES.len(), self.ground.seed)
            + day::DISPLAY
            + light::BY_NIGHT
            + include_str!("light.wgsl")
    }
    /// What `lightCode` reads this picture: the view, then each function's values, one block a binding.
    #[wasm_bindgen(js_name=lightValues)]
    pub fn light_values(&self) -> Vec<f32> {
        let mut values = self.blade_view.concat();
        for plan in &self.lights {
            values.extend_from_slice(plan.uniforms());
        }
        values
    }
    #[wasm_bindgen(js_name=lightLengths)]
    pub fn light_lengths(&self) -> Vec<u32> {
        std::iter::once(4 * VIEW_ROWS as u32)
            .chain(self.lights.iter().map(|plan| plan.uniforms().len() as u32))
            .collect()
    }
    /// Bench only: compile one more picture without the grass, wind and waves (when false), once, before the timing. The Eye's windy picture only. Its code is `variantCode`.
    #[wasm_bindgen(js_name=addVariant)]
    pub fn add_variant(&mut self, grass: bool) -> Result<(), JsError> {
        let on = Switches { grass };
        let (palette, sea, windy) = &self.made;
        if !*windy {
            return Err(JsError::new(
                "Mountains.addVariant: only the Eye's windy picture has switches. Open the Eye scene.",
            ));
        }
        if on == ALL || self.variants.iter().any(|(known, _)| *known == on) {
            return Ok(());
        }
        let a = Arena::default();
        let plan = a.compile(landscape(&a, palette, *sea, *windy, self.grass, on));
        self.variants.push((on, plan));
        Ok(())
    }
    /// The uniform values a variant reads (its own list: the kernel precomputes what its code needs), for the picture
    /// last observed.
    #[wasm_bindgen(js_name=variantUniforms)]
    pub fn variant_uniforms(&self, grass: bool) -> Result<Vec<f32>, JsError> {
        self.variant(grass).map(|plan| plan.uniforms().to_vec())
    }
    fn variant(&self, grass: bool) -> Result<&Plan, JsError> {
        let on = Switches { grass };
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
    pub fn variant_code(&self, grass: bool) -> Result<String, JsError> {
        let plan = self.variant(grass)?;
        Ok(self.code_with(plan))
    }
    /// Reachable nodes, eliminated nodes, cumulative frame evaluations and sample arithmetic of the picture.
    pub fn stats(&self) -> Vec<u32> {
        self.image.stats()
    }
    pub fn body(&self, index: u32) -> Result<Vec<f32>, wasm_bindgen::JsError> {
        self.ephemeris.body(index)
    }
    pub fn observe(&mut self, values: &[f64]) -> Result<Vec<f32>, wasm_bindgen::JsError> {
        let &[w, h, yaw, pitch, fov, hour, k, snow, cover, mode, ref settings @ ..] = values else {
            return Err(crate::input::length(
                "Mountains.observe",
                "12 or 14",
                values.len(),
            ));
        };
        let (days, latitude, sun) = match *settings {
            [days, latitude, bearing, elevation] => (days, latitude, Some([bearing, elevation])),
            [days, latitude] => (days, latitude, None),
            _ => {
                return Err(crate::input::length(
                    "Mountains.observe",
                    "12 or 14",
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
                "snow line",
                "snow cover",
                "projection",
                "days",
                "latitude",
            ],
        )?;
        if let Some(angles) = sun {
            crate::input::sun("Mountains.observe", &angles)?;
        }
        let view = crate::input::view([w, h, yaw.rem_euclid(360.), pitch, fov, mode]);
        self.camera = view.camera();
        let light = self.ephemeris.light([days, hour, latitude], sun);
        // (a night with no moon has no moonlight either: one that is all in the shadow, and new)
        let moonless;
        let light = if self.moon {
            light
        } else {
            moonless = crate::orbit::Orbit { phase: 0., eclipse: 1., ..light.clone() };
            &moonless
        };
        let mut rows = [[0.; 4]; LIGHT + light::ROWS];
        rows[..day::INPUTS].copy_from_slice(&day::inputs(self.camera, light, view.edge()));
        // (a disc of no size at all has no edge to work out)
        let [sun_disc, moon_disc] = self.left.map(|left| (1. - left).max(0.02));
        let falloff = rows[day::SUN_SHAPE][0];
        rows[day::SUN_SHAPE][0] /= sun_disc * sun_disc;
        rows[day::MOON_SHAPE][0] *= moon_disc;
        let moon_radius = rows[day::MOON_SHAPE][0];
        if self.blades.is_some() {
            // (the Eye's moon has its face, and is a layer: moons.js)
            rows[day::MOON_SHAPE][..2].fill(0.);
        }
        rows[night::BASE..WEATHER].copy_from_slice(&night::inputs(light, 23., 1.));
        rows[WEATHER] = [k as f32, ((light.sun.y + 0.035) * 7.).clamp(0., 1.), 0., 0.];
        rows[WEATHER + 1] = [snow as f32, cover as f32, 0., 0.];
        rows[WIND] = [self.wind[0], self.wind[1], self.wind[2], 0.];
        rows[WIND + 1] = [self.wind[3], self.wind[4], 0., 0.];
        let season = season::grown(season::rows(days, latitude), self.grown);
        rows[SEASON..LIGHT].copy_from_slice(&season);
        rows[EYE] = [self.eye_height, f32::from(!self.detail), 0., 0.];
        let arriving = self.lamp.rows(light, &rows);
        rows[LIGHT..].copy_from_slice(&arriving);
        self.rays.update(&self.camera);
        self.image.update(&rows);
        for (_, plan) in &mut self.variants {
            plan.update(&rows);
        }
        for plan in &mut self.lights {
            plan.update(&rows);
        }
        if let Some(blades) = &mut self.blades {
            for plan in blades {
                plan.update(&rows);
            }
            self.blade_view[..4].copy_from_slice(&self.camera);
            self.blade_view[5] = [
                light.sun.x,
                light.sun.y,
                light.sun.z,
                falloff,
            ];
            // the way to the light, and how far the eye sees by night
            self.blade_view[6] = rows[LIGHT];
            self.blade_view[6][3] = rows[LIGHT + light::ROWS - 1][0];
            self.blade_view[7..VIEW_MOON].copy_from_slice(&season);
            // (the sun's light stays as it is while its disc shrinks)
            self.blade_view[9][3] = sun_disc;
            self.blade_view[7][3] = self.mist;
            let lit = light.phase * (1. - 0.9 * light.eclipse);
            self.blade_view[VIEW_MOON] = light.moon.extend(lit).to_array();
            self.blade_view[VIEW_MOON + 1][0] = moon_radius;
            self.blade_view[VIEW_MOON + 2] = light.moon_pole.extend(light.eclipse).to_array();
            let high = season[2][2].max(0.01);
            self.blade_view[4] = [self.wind[4], self.wind[0], high * self.grass[0], high * self.grass[1]];
        }
        Ok(self.image.uniforms().to_vec())
    }
    pub fn hits(&self) -> Vec<f32> {
        self.rays.uniforms().to_vec()
    }
    pub fn ray(&self, x: f32, y: f32) -> Vec<f32> {
        let d = glam::Vec3::from_array(self.rays.sample([x, y, 0.]));
        d.normalize().extend(1. / d.length()).to_array().to_vec()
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
    /// The land's own colours in WGSL (land.wgsl, meadow.wgsl), for the picture and for what mirrors it (mirror.js). It wants
    /// noise.js, the rock's skin and cover.wgsl beside it.
    #[wasm_bindgen(js_name=landCode)]
    pub fn land_code(&self) -> String {
        land::code(&self.ground) + &land::meadow_code(self.ground.seed)
    }
    pub fn code(&self) -> String {
        self.code_with(&self.image)
    }
    fn code_with(&self, image: &Plan) -> String {
        let fs = "@fragment fn fs(@builtin(position) p:vec4f)->@location(0) vec4f {
            let h=textureLoad(saved,vec2i(p.xy),0);
            return vec4f(display(evaluate(vec3f(p.xy,h.x),h.yzw)),1.);
        }";
        format!(
            "{VERTEX}{}{}{}@group(0) @binding(1) var saved:texture_2d<f32>;{fs}",
            day::DISPLAY,
            image.function(),
            if self.blades.is_some() {
                shadow_code(2)
                    + &cover::code(4, self.ground.seed)
                    + &self.land_code()
                    + include_str!("land_picture.wgsl")
            } else {
                String::new()
            }
        )
    }
    #[wasm_bindgen(js_name=hitsCode)]
    pub fn hits_code(&self) -> String {
        format!(
            "{VERTEX}{}{RESOLVE}
        @fragment fn fs(@builtin(position) p:vec4f)->@location(0) vec4f {{
            let ray=hits_evaluate(vec3f(p.xy,0.));
            return encounter(ray*inverseSqrt(dot(ray,ray)),1./length(ray));
        }}",
            self.rays.function_with("hits_", 0)
        )
    }
}
const RESOLVE: &str = "
fn encounter(d:vec3f,pixel:f32)->vec4f {
            let hit=terrainHit(d);
            if hit.x>=0. {return hit;}
            let q=d.xz*(-hit.x);
            let w=max(-hit.x*pixel*1.5,0.9*(length(q)+terrainR0)*terrainDu);
            return vec4f(hit.xy,terrainSlope(q,w));
}";
