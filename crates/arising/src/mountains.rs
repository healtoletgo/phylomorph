// The encounter supplies signed distance plus one surface attribute (height
// and east/north slopes). Pigment and relief never enter the height provider.
use crate::{
    cover,
    day::{self, product, Daylight},
    grass, land, light,
    meadow::Meadow,
    night::{self, eye_background},
    orbit::Ephemeris,
    season,
    sky::{lens_project, lens_ray},
    wind, Arena, Plan, F, V, VERTEX,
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
/// What a bench's picture is built with (true as the page ships it): `grass` is all of the Eye's grass and wind
/// (the stand's mean, its wind, light and hand-off to the blades). Off is not built: the code is
/// not there, which is as near as the kernel gets to the picture before the grass.
#[derive(Clone, Copy, PartialEq)]
struct Switches {
    grass: bool,
}
const ALL: Switches = Switches { grass: true };

fn landscape(a: &Arena, sea: f32, meadow: &Meadow, on: Switches) -> V {
    let grass = meadow.height;
    let c = |x| a.f(x);
    let (ray, pixel) = {
        let v = lens_ray(a);
        (a.norm(v), a.div(c(1.), a.sqrt(a.dot(v, v))))
    };
    let hit = a.z(a.point());
    let distance = a.abs(hit);
    // (the Eye's own water is laid over its sea, water.js: the sea here shows only until that has come)
    let sky = Daylight::new(a, ray);
    let arriving = light::Arriving::new(a, LIGHT);
    let (way, direct) = (arriving.way, arriving.direct);
    let weather = a.input3(WEATHER, "extinction, daylight");
    let day = a.y(weather);
    let attr = a.attribute();
    let height = a.sub(a.x(attr), c(sea));
    let horizon = Daylight::new(a, a.norm(a.vec(a.x(ray), c(0.012), a.z(ray)))).air;
    let background = eye_background(a, &sky, pixel);
    let ocean = ocean(a, ray, horizon, day, [0.94, 0.99, 1.]);
    let surface = a.when(a.less(hit, c(0.)), ocean, || {
        let p = a.scale(ray, distance);
        let footprint = a.mul(distance, pixel);
        // the ground: its colour, the way it faces, and (`open`) the share of the sky's light it takes, the share that is
        // meadow and the share of the sun's its own shape lets by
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
        let (albedo, n, open) = (land.colour, land.facing, land.open);
        // the Eye's shadows: the share of the sun that reaches a place so far over its ground
        // (asked once, on it and at half the grass's height)
        let past = a.lookup(
            "shadowed",
            &[p, a.v([0., 0.25 * (grass[0] + grass[1]), 0.])],
            unshadowed,
        );
        let lit = a.mul(a.clamp(a.dot(n, way), c(0.), c(1.)), a.x(past));
        let lit = a.mul(lit, a.z(open));
        let fill = arriving.fill(a, n);
        let lit = product(
            a,
            albedo,
            a.plus(a.scale(fill, a.x(open)), a.scale(direct, lit)),
        );
        // The Eye's far grass: the blades' mean over the stand's share of the ground.
        let seen = if on.grass {
            let stand = a.y(open);
            // (the stand stands on the ground's slope, not on its crumbs)
            let n = a.norm(a.vec(a.sub(c(0.), a.y(attr)), c(1.), a.sub(c(0.), a.z(attr))));
            let frame = wind::frame(a, WIND);
            let stretch = a.div(c(1.), a.clamp(a.abs(a.dot(ray, n)), c(0.05), c(1.)));
            let wide = a.mul(footprint, stretch);
            let sunlit = a.mul(grass::sunlit(a, [a.y(attr), a.z(attr)], way), a.y(past));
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
                land::tint(a, meadow.colour, p, seen),
                a.input3(SEASON, "season: the grass's colour"),
            );
            let slope = grass::slope(a, p, wide);
            let shown = |lean| {
                grass::stand(
                    a, meadow, ray, reach, lean, slope, tint, way, sunlit, fill, direct,
                )
            };
            let steady = shown(grass::steady(a, &frame, p, wide));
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
                let glow = grass::glow(a, ray, way, meadow.flowers_through);
                let high = a.add(land::flowers_face(a, ray, way), glow);
                let light = a.plus(fill, a.scale(direct, a.mul(sunlit, high)));

                let part = a.mul(a.x(part), a.input(SEASON + 2, "season: flowers"));
                a.scale(a.minus(product(a, colour, light), mean), part)
            });
            // (nothing of the mean is worked out on rock and snow, nor where the drawn blades hide all of it)
            a.when(a.less(c(0.), share), shaded, || {
                a.mix(shaded, a.plus(mean, bloom), share)
            })
        } else {
            lit
        };
        arriving.by_night(a, seen)
    });
    // (the air before the sky is the sky's own)
    let seen = a.when(a.less(c(0.), distance), background, || {
        light::aerial(
            a,
            surface,
            horizon,
            a.x(weather),
            distance,
            height,
            arriving.night,
        )
    });
    sky.expose(a, seen)
}

/// The sea: the sky it sends back over the water's own colour.
fn ocean(a: &Arena, ray: V, reflected_light: V, daylight: F, tint: [f32; 3]) -> V {
    let c = |x| a.f(x);
    let grazing = a.pow(a.add(c(1.), a.y(ray)), c(5.));
    let fresnel = a.add(c(0.021), a.mul(c(0.979), grazing));
    let deep = a.scale(a.v([0.008, 0.033, 0.053]), a.add(c(0.15), daylight));
    a.mix(deep, product(a, reflected_light, a.v(tint)), fresnel)
}

/// The CPU knows no shadows: its colours are what the picture shows with the shadow map cleared.
fn unshadowed(_: [[f32; 3]; 3]) -> [f32; 3] {
    [1.; 3]
}

/// The shadow map's readers (shadow.wgsl), their texture and sampler at these bindings; the people's light pictures are
/// at the same three for everyone (src/arising/shadow.js, PEOPLE).
fn shadow_code(texture: usize) -> String {
    // (the stirs are at one binding for everyone too: src/arising/stirs.js)
    format!(
        "@group(0) @binding({texture}) var shadow_map: texture_2d<f32>;\n@group(0) @binding({}) var shadow_filter: sampler;\n\
         @group(0) @binding(20) var people_light: texture_depth_2d_array;\n\
         @group(0) @binding(21) var light_nearer: sampler_comparison;\n\
         @group(0) @binding(22) var lit_people: texture_2d<f32>;\n{}{}",
        texture + 1,
        crate::radial::constants(),
        [include_str!("shadow.wgsl"), include_str!("stirs.wgsl")].concat()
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
    /// how full the scene's one breath is, 0 to 1 (breath.js)
    breath: f32,
    /// whether the night has its moon
    moon: bool,
    meadow: Meadow,
    /// the land's own colours and number (land.rs)
    ground: land::Ground,
    /// the ground's detail is drawn (a bench compares the CPU's means with the picture's, without it)
    detail: bool,
    /// the Eye's blades, drawn as shapes: `bend_`, `drawn_` and the lens
    blades: [Plan; 3],
    /// a bench's variants of the picture (see `Switches`), built by `addVariant`; the page builds none
    variants: Vec<(Switches, Plan)>,
    /// the sea's level (m), which the variants are built from
    sea: f32,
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
        grass: &[f32],
        seed: u32,
        flowers: &[f32],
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
                "other soil red",
                "other soil green",
                "other soil blue",
                "pebbles red",
                "pebbles green",
                "pebbles blue",
                "angle",
                "width",
                "blend",
            ],
        )?;
        crate::input::check("Mountains", &[sea], &["sea level"])?;
        let meadow = Meadow::new([palette[3], palette[4], palette[5]], grass, flowers)?;
        let ground = {
            let &[rr, rg, rb, mr, mg, mb, sr, sg, sb, er, eg, eb, tr, tg, tb, pr, pg, pb, angle, width, blend] =
                palette
            else {
                unreachable!()
            };
            let linear = |c: [f32; 3]| c.map(|x| x.powf(2.2));
            land::Ground {
                meadow: linear([mr, mg, mb]),
                rock: linear([rr, rg, rb]),
                snow: linear([sr, sg, sb]),
                soil: linear([er, eg, eb]),
                soil_to: linear([tr, tg, tb]),
                pebbles: linear([pr, pg, pb]),
                at: [angle, width],
                blend,
                seed,
            }
        };
        land::set(ground);
        let a = Arena::default();
        let (bend, drawn) = blade_plans(&a, palette, meadow.height);
        let rows = light::Rows {
            weather: WEATHER,
            wind: WIND,
            eye: EYE,
            light: LIGHT,
        };
        Ok(Self {
            ephemeris: Ephemeris::default(),
            wind: [0.; 5],
            eye_height: 0.,
            grown: 1.,
            left: [0.; 2],
            mist: 0.,
            breath: 0.,
            moon: true,
            ground,
            detail: true,
            blades: [
                a.compile(bend),
                a.compile(drawn),
                a.compile(lens_project(&a)),
            ],
            variants: Vec::new(),
            sea,
            blade_view: [[0.; 4]; VIEW_ROWS],
            lights: light::plans(&a, &rows, sea)
                .map(|(one, second)| a.compile_with(one, second))
                .into(),
            image: a.compile(landscape(&a, sea, &meadow, ALL)),
            meadow,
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
        crate::input::check(
            "Mountains.setLeft",
            &[sun, moon],
            &["share of the sun", "share of the moon"],
        )?;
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
    /// How full the breath of the scene is, 0 to 1.
    #[wasm_bindgen(js_name=setBreath)]
    pub fn set_breath(&mut self, breath: f64) -> Result<(), JsError> {
        crate::input::check("Mountains.setBreath", &[breath], &["breath"])?;
        self.breath = breath as f32;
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
        let [bend, drawn, lens] = &self.blades;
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
            self.meadow.code(self.ground.seed)
                + &format!("const GRASS_SHEEN = {:?};\n", grass::SHEEN),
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
        let [bend, drawn, lens] = &self.blades;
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
        let [bend, drawn, lens] = &self.blades;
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
    /// The WGSL a layer that stands on the land is written on (light.wgsl), over the kernel's functions.
    /// Its bindings, in group 0: 0 the view, 1 the terrain's grid, from 2 the functions' values.
    #[wasm_bindgen(js_name=lightCode)]
    pub fn light_code(&self) -> String {
        let functions: String = (2..)
            .zip(self.lights.iter().zip(light::NAMES))
            .map(|(binding, (plan, name))| plan.function_with(name, binding))
            .collect();
        functions
            + &shadow_code(2 + light::NAMES.len())
            + &cover::code(4 + light::NAMES.len(), self.ground.seed)
            + day::DISPLAY
            + light::BY_NIGHT
            + &format!("const GRASS_LEAN = {:?};\n", grass::GRASS_LEAN)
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
    /// Bench only: compile one more picture without the grass and wind (when false), once, before the timing. Its code is `variantCode`.
    #[wasm_bindgen(js_name=addVariant)]
    pub fn add_variant(&mut self, grass: bool) -> Result<(), JsError> {
        let on = Switches { grass };
        if on == ALL || self.variants.iter().any(|(known, _)| *known == on) {
            return Ok(());
        }
        let a = Arena::default();
        let plan = a.compile(landscape(&a, self.sea, &self.meadow, on));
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
            moonless = crate::orbit::Orbit {
                phase: 0.,
                eclipse: 1.,
                ..light.clone()
            };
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
        // (the Eye's moon has its face, and is a layer: moons.js)
        rows[day::MOON_SHAPE][..2].fill(0.);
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
        for plan in &mut self.blades {
            plan.update(&rows);
        }
        self.blade_view[..4].copy_from_slice(&self.camera);
        self.blade_view[5] = [light.sun.x, light.sun.y, light.sun.z, falloff];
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
        self.blade_view[VIEW_MOON + 1][1] = self.breath;
        self.blade_view[VIEW_MOON + 2] = light.moon_pole.extend(light.eclipse).to_array();
        let high = season[2][2].max(0.01);
        self.blade_view[4] = [
            self.wind[4],
            self.wind[0],
            high * self.meadow.height[0],
            high * self.meadow.height[1],
        ];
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
        land::code(&self.ground) + &self.meadow.code(self.ground.seed)
    }
    pub fn code(&self) -> String {
        self.code_with(&self.image)
    }
    fn code_with(&self, image: &Plan) -> String {
        let fs = "@fragment fn fs(@builtin(position) p:vec4f)->@location(0) vec4f {
            let at=p.xy+part.xy;
            let h=textureLoad(saved,vec2i(at),0);
            return vec4f(display(evaluate(vec3f(at,h.x),h.yzw)),1.);
        }";
        format!(
            "{VERTEX}{}{}{}@group(0) @binding(1) var saved:texture_2d<f32>;@group(0) @binding(6) var<uniform> part:vec4f;{fs}",
            day::DISPLAY,
            image.function(),
            shadow_code(2)
                + &cover::code(4, self.ground.seed)
                + &self.land_code()
                + include_str!("land_picture.wgsl")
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
