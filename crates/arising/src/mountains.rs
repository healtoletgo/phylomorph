// The encounter supplies signed distance plus one surface attribute (height
// and east/north slopes). Pigment and relief never enter the height provider.
use crate::{
    coast::{ocean, reflected, through, transmission},
    day::{self, product, Daylight},
    noise::noise,
    orbit::{orbit, Orbit},
    sky::{lens_ray, ray_at, View},
    Arena, Plan, V, VERTEX,
};
use wasm_bindgen::prelude::*;

const WEATHER: usize = day::INPUTS + 4;

fn landscape(a: &Arena, palette: &[f32], sea: f32, eye: bool) -> V {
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
    let sky_ray = a.when(water, ray, || reflected(a, ray));
    let sky = Daylight::new(a, sky_ray);
    let sun = a.input3(4, "sun direction");
    let weather = a.input3(WEATHER, "extinction, luminous band, daylight");
    let day = a.z(weather);
    let attr = a.attribute();
    let height = a.sub(a.x(attr), c(sea));
    let zenith = Daylight::new(a, a.v([0., 1., 0.])).air;
    let horizon = Daylight::new(a, a.norm(a.vec(a.x(ray), c(0.012), a.z(ray)))).air;
    let background = if eye {
        let stars = crate::night::sample(a, sky_ray, pixel, true);
        sky.moonlight(a, a.plus(sky.light, stars))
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
        let meadow = a.scale(
            a.v([1.2 * mr, 1.14 * mg, 1.24 * mb]),
            a.add(
                c(1.),
                a.add(
                    a.mul(c(0.29), grain(76., 0.)),
                    a.mul(c(0.07), grain(1.8, 7.)),
                ),
            ),
        );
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
    time: f64,
    orbit: Orbit,
    image: Plan,
    rays: Plan,
    camera: [[f32; 4]; 4],
}
#[wasm_bindgen]
impl Mountains {
    #[wasm_bindgen(constructor)]
    pub fn new(palette: &[f32], sea: f32, eye: bool) -> Self {
        let a = Arena::default();
        Self {
            eye,
            time: 0.,
            orbit: orbit(20625., 0., 40.),
            image: a.compile(landscape(&a, palette, sea, eye)),
            rays: a.compile(if eye { lens_ray(&a) } else { ray_at(&a) }),
            camera: [[0.; 4]; 4],
        }
    }
    pub fn observe(&mut self, values: &[f64]) -> Vec<f32> {
        let [w, h, yaw, pitch, fov, hour, k, band, snow, cover, centre, r, g, b, mode] = *values
        else {
            panic!("invalid observation")
        };
        let mut view = View::new(
            w as f32,
            h as f32,
            yaw.rem_euclid(360.) as f32,
            pitch as f32,
        );
        if self.eye {
            view.set_focal(fov as f32);
        } else {
            view.lens(fov as f32);
        }
        self.camera = view.camera();
        self.camera[3][2] = mode as f32;
        if self.time != hour {
            self.time = hour;
            self.orbit = orbit(20625., hour, 40.);
        }
        let light = &self.orbit;
        let mut rows = [[0.; 4]; WEATHER + 3];
        rows[..day::INPUTS].copy_from_slice(&day::inputs(self.camera, light, view.edge()));
        if self.eye {
            rows[day::INPUTS..WEATHER].copy_from_slice(&crate::night::inputs(light, 23., 1.));
        }
        rows[WEATHER] = [
            k as f32,
            band as f32,
            ((light.sun.y + 0.035) * 7.).clamp(0., 1.),
            0.,
        ];
        rows[WEATHER + 1] = [snow as f32, cover as f32, centre as f32, 0.];
        rows[WEATHER + 2] = [r as f32, g as f32, b as f32, 0.];
        self.rays.update(&self.camera);
        self.image.update(&rows);
        self.image.uniforms().to_vec()
    }
    pub fn depth(&self) -> Vec<f32> {
        if self.eye {
            self.rays.uniforms().to_vec()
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
    pub fn shade(&self, x: f32, y: f32, hit: &[f32]) -> Vec<u8> {
        crate::encode(self.image.surface([x, y, hit[0]], [hit[1], hit[2], hit[3]]))
    }
    pub fn code(&self, direct: bool) -> String {
        assert!(!self.eye || !direct);
        let (source, fetch) = if direct {
            (
                format!("@group(0) @binding(2) var<uniform> camera:array<vec4f,4>;{PERSPECTIVE}{RESOLVE}"),
                "resolve(p)",
            )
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
        let sample = if self.eye {
            format!(
                "{} fn resolve(p:vec4f)->vec4f {{
                let ray=evaluate(vec3f(p.xy,0.));
                return encounter(ray*inverseSqrt(dot(ray,ray)),1./length(ray),true,true);
            }}",
                self.rays.function()
            )
        } else {
            format!("@group(0) @binding(0) var<uniform> camera:array<vec4f,4>;{PERSPECTIVE}")
        };
        format!(
            "{VERTEX}{sample}
        {RESOLVE}
        @fragment fn fs(@builtin(position) p:vec4f)->@location(0) vec4f {{return resolve(p);}}"
        )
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
