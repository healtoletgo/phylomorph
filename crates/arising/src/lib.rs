mod coast;
mod cover;
mod day;
mod example;
mod expr;
mod filtered;
mod grass;
mod input;
mod land;
mod light;
mod lower;
mod mountains;
mod night;
mod noise;
mod observation;
mod orbit;
mod radial;
mod ridge;
mod scalar;
mod season;
mod sky;
mod waves;
mod wind;
pub use expr::*;
#[cfg(target_arch = "wasm32")]
use wasm_bindgen::prelude::*;

const VERTEX: &str = r#"
@vertex fn vs(@builtin(vertex_index) i:u32) -> @builtin(position) vec4f {
    let xy = array(vec2f(-1,-1),vec2f(3,-1),vec2f(-1,3));
    return vec4f(xy[i],0,1);
}
"#;
fn encode(light: [f32; 3]) -> Vec<u8> {
    day::display(light)
        .map(|v| (v * 255.).round() as u8)
        .to_vec()
}

#[cfg(target_arch = "wasm32")]
#[wasm_bindgen]
extern "C" {
    /// host.js keeps the text; its failure bar shows it instead of "unreachable".
    #[wasm_bindgen(js_namespace = window, js_name = arisingPanic)]
    fn arising_panic(text: &str);
}

/// A panic is a trap the page sees only as "unreachable"; hand it the panic's own words.
#[cfg(target_arch = "wasm32")]
#[wasm_bindgen(start)]
fn install_panic_hook() {
    std::panic::set_hook(Box::new(|info| arising_panic(&info.to_string())));
}
