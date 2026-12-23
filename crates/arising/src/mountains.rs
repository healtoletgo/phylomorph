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
    waves, wind, Arena, Plan, V, VERTEX,
};
use wasm_bindgen::prelude::*;

const MOONS: usize = day::INPUTS + 4;
const WEATHER: usize = MOONS + moon::SLOTS;
// after the weather's three rows: the wind's (time, speed, bearing; gust amount)
const WIND: usize = WEATHER + 3;

fn landscape(a: &Arena, palette: &[f32], sea: f32, eye: bool, windy: bool, grass: [f32; 2]) -> V {
    let c = |x| a.f(x);
    let (ray, pixel) = if eye {
        let v = lens_ray(a);
        (a.norm(v), a.div(c(1.), a.sqrt(a.dot(v, v))))
    } else {
        (ray_at(a), a.input(6, "pixel angular width"))
    };
    let hit = a.z(a.pixel());
    let distance = a.abs(hit);
    let water = a.less(c(0.), hit);
    let sky_ray = a.when(water, ray, || {
        let calm = reflected(a, ray, pixel);
        if !windy {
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
        let grain = |size: f32, shift: f32| {
            let u = a.add(c(shift), a.div(a.x(p), c(size)));
            let v = a.div(a.add(a.z(p), a.mul(height, c(0.43))), c(size));
            let resolved = a.sub(c(1.), a.smooth(c(0.25 * size), c(size), footprint));
            a.mul(resolved, a.sub(noise(a, u, v), c(0.5)))
        };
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
        let patches = a.add(
            c(1.),
            a.add(
                a.mul(c(0.29), grain(76., 0.)),
                a.mul(c(0.07), grain(1.8, 7.)),
            ),
        );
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
            let frame = wind::frame(a, WIND);
            let damping = a.clamp(a.y(a.input3(WIND + 1, "grass damping")), c(0.), c(1.));
            let stretch = a.div(c(1.), a.clamp(a.abs(a.dot(ray, n)), c(0.05), c(1.)));
            let wide = a.mul(footprint, stretch);
            let blades = grass::stand(
                a, &frame, ray, n, p, wide, grass, damping, sun, day, fill, warm,
            );
            // Blades whose rank is below the share are drawn one by one; the rest stay in the mean, whose reach
            // leaves them out. The ground under the grass is in its shade.
            let mode = a.z(a.input3(WIND + 1, "grass debug"));
            let walk_off = a.select(a.less(c(1.5), mode), c(1.), c(0.));
            let drawn = a.mul(grass::share(a, footprint), a.sub(c(1.), walk_off));
            let rest = a.sub(
                c(1.),
                a.exp(a.sub(c(0.), a.mul(blades.reach, a.sub(c(1.), drawn)))),
            );
            // Where the blades are drawn one by one the ground between them is soil, not the meadow's green.
            let light = a.plus(fill, a.scale(warm, a.mul(c(1.5), direct)));
            let soil = product(a, a.v([0.075, 0.048, 0.03]), light);
            let ground = a.mix(lit, soil, a.mul(stand, drawn));
            let shaded = a.scale(ground, a.sub(c(1.), a.mul(c(0.5), a.mul(stand, blades.cover))));
            let mean = a.mix(
                shaded,
                a.scale(blades.shown.mean, patches),
                a.mul(stand, rest),
            );
            let glow = blades.glow;
            let found = grass::near(
                a,
                &grass::Walk {
                    ray,
                    normal: a.norm(a.vec(a.sub(c(0.), a.y(attr)), c(1.), a.sub(c(0.), a.z(attr)))),
                    distance,
                    footprint,
                    height: grass,
                    wind: &frame,
                    lean_per_ms: a.mul(c(grass::GRASS_LEAN), a.sub(c(1.), damping)),
                    stand,
                    share: drawn,
                    patches,
                },
                &|t, bent| grass::lit_blade(a, t, bent, glow, sun, day, fill, warm),
            );
            let debug = a.select(a.less(mode, c(1.5)), mode, c(0.));
            // where the cap spread the steps, the blades the walk could not see one by one are in the mean again
            let full = a.mix(
                shaded,
                a.scale(blades.shown.mean, patches),
                a.mul(stand, blades.cover),
            );
            let behind = a.mix(mean, full, found.lost);
            let painted = a.plus(found.colour, a.scale(behind, found.open));
            a.mix(
                painted,
                a.v([40., 0., 40.]),
                a.mul(a.mul(debug, found.capped), c(1.)),
            )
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

#[wasm_bindgen]
pub struct Mountains {
    eye: bool,
    ephemeris: Ephemeris,
    moons: Moons,
    flags: [f32; 4],
    wind: [f32; 4],
    damping: f32,
    cap_map: f32,
    walk_off: f32,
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
            cap_map: 0.,
            walk_off: 0.,
            image: a.compile(landscape(&a, palette, sea, eye, windy, [low, high])),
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
    /// Paint the pixels whose walk through the grass reached the step cap with nothing found (magenta), so a page can
    /// count them (the count is shown with the timings; they are never clipped silently).
    #[wasm_bindgen(js_name=setCapMap)]
    pub fn set_cap_map(&mut self, on: bool) {
        self.cap_map = f32::from(u8::from(on));
    }
    /// Bench only: leave the grass walk out, so the far grass's mean alone is drawn and timed (what the walk costs is the
    /// difference). Takes the place of the cap map while on.
    #[wasm_bindgen(js_name=setGrassWalkOff)]
    pub fn set_grass_walk_off(&mut self, off: bool) {
        self.walk_off = f32::from(u8::from(off));
    }
    /// Reachable nodes, eliminated nodes, cumulative frame evaluations and sample arithmetic of the picture.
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
        let mut rows = [[0.; 4]; WIND + wind::ROWS];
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
        rows[WIND + 1] = [self.wind[3], self.damping, if self.walk_off > 0. { 2. } else { self.cap_map }, 0.];
        self.rays.update(&self.camera);
        self.image.update(&rows);
        Ok(self.image.uniforms().to_vec())
    }
    pub fn depth(&self) -> Vec<f32> {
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
        let (source, fetch) = if direct {
            (self.resolve_code(2), "resolve(p)")
        } else {
            (
                "@group(0) @binding(1) var saved:texture_2d<f32>;".to_owned(),
                "textureLoad(saved,vec2i(p.xy),0)",
            )
        };
        format!(
            "{VERTEX}{}{}{source}
        @fragment fn fs(@builtin(position) p:vec4f)->@location(0) vec4f {{
            let h={fetch};
            return vec4f(display(evaluate(vec3f(p.xy,h.x),h.yzw)),1.);
        }}",
            day::DISPLAY,
            self.image.function()
        )
    }
    #[wasm_bindgen(js_name=depthCode)]
    pub fn depth_code(&self) -> String {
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
                let ray=depth_evaluate(vec3f(p.xy,0.));
                let flags=depth_bindings[{flags}];
                return encounter(ray*inverseSqrt(dot(ray,ray)),1./length(ray),flags.y>0.,flags.x>0.);
            }}",
                self.rays.function_with("depth_", binding, 1)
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
