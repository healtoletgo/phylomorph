mod expr;
mod lower;
mod scalar;
mod sky;
pub use expr::*;
use glam::Vec3;
use sky::*;
use wasm_bindgen::prelude::*;

const SCREEN: &str = r#"
@vertex fn vs(@builtin(vertex_index) i:u32) -> @builtin(position) vec4f {
    let xy = array(vec2f(-1,-1),vec2f(3,-1),vec2f(-1,3));
    return vec4f(xy[i],0,1);
}
fn display(rgb:vec3f)->vec3f {
    return sqrt(max(vec3f(0),vec3f(1)-exp(-rgb)));
}
"#;
fn encode(light: [f32; 3]) -> Vec<u8> {
    light
        .map(|v| ((1. - (-v).exp()).max(0.).sqrt() * 255.).round() as u8)
        .to_vec()
}

#[wasm_bindgen]
pub struct Sky {
    view: View,
    plan: Plan,
    ray: V,
    rays: Plan,
    calls: std::cell::Cell<u32>,
}
impl Default for Sky {
    fn default() -> Self {
        Self::new()
    }
}
#[wasm_bindgen]
impl Sky {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Self {
        let a = Arena::default();
        let s = study(&a);
        Self {
            view: View::new(1., 1., 0., 0., 0.),
            plan: a.compile(s.light),
            ray: s.ray,
            rays: a.compile(s.ray),
            calls: Default::default(),
        }
    }
    pub fn observe(&mut self, w: f32, h: f32, yaw: f32, pitch: f32, e: f32) -> Vec<f32> {
        self.view = View::new(w, h, yaw, pitch, e);
        let inputs = self.view.inputs(e);
        self.plan.update(&inputs);
        self.rays.update(&inputs);
        self.plan.uniforms().to_vec()
    }
    pub fn code(&self) -> String {
        format!("{SCREEN}{}", self.plan.wgsl())
    }
    pub fn dump(&self) -> String {
        self.plan.dump()
    }
    pub fn stats(&self) -> Vec<u32> {
        let mut stats = self.plan.stats();
        stats.push(self.calls.get());
        stats
    }
    pub fn pixel(&self, x: f32, y: f32) -> Vec<u8> {
        self.calls.set(self.calls.get() + 1);
        encode(self.plan.sample([x + 0.5, y + 0.5, 0.]))
    }
    pub fn direction(&self, x: f32, y: f32) -> Vec<f32> {
        self.calls.set(self.calls.get() + 1);
        self.rays.sample([x, y, 0.]).to_vec()
    }
    pub fn sample(&self, d: &[f32]) -> Vec<f32> {
        self.calls.set(self.calls.get() + 1);
        self.plan
            .at(self.ray, Vec3::from_slice(d).normalize().to_array())
            .to_vec()
    }
    pub fn colour(&self, d: &[f32]) -> Vec<u8> {
        encode(self.sample(d).try_into().unwrap())
    }
    pub fn project(&self, d: &[f32]) -> Vec<f32> {
        self.view.project(Vec3::from_slice(d))
    }
    pub fn elevation(&self, y: f32) -> f32 {
        self.view.drag_elevation(y)
    }
    pub fn turn(&self, dx: f32) -> f32 {
        self.view.turn(dx)
    }
    pub fn sun(&self) -> Vec<f32> {
        self.view.project(self.view.sun)
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn north_then_east() {
        let a = Arena::default();
        let s = study(&a);
        let mut fixture = a.compile(s.fixture);
        let mut sky = Sky::new();
        let mut pinned = vec![];
        let mut initial = vec![];
        for yaw in [0., 90.] {
            sky.observe(513., 513., yaw, 0., 0.);
            fixture.update(&sky.view.inputs(0.));
            let [chord, core, glow] = fixture.sample([256.5, 256.5, 0.]);
            let ray = sky.direction(256.5, 256.5);
            if yaw == 0. {
                assert_eq!(ray, [0., 0., 1.]);
                assert_eq!([chord, core, glow], [0., 1., 1.]);
                pinned = ray;
                initial = sky.sample(&pinned);
            } else {
                assert!((Vec3::from_slice(&ray) - Vec3::X).length() < 1e-6);
                assert!((chord - 2.).abs() < 1e-6 && core == 0.);
                assert!((glow / (-36f32).exp() - 1.).abs() < 1e-5);
                assert!(sky.project(&pinned).is_empty());
            }
            assert_eq!(sky.sample(&pinned), initial);
        }
        let air = a.compile(s.air);
        assert!(!air.dump().contains("sun direction"));
        assert!(air.stats()[3] < sky.stats()[3]);
        println!("{}", sky.dump());
    }
}
