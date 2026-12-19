// Small non-sky definitions for the browser replay. Both evaluation paths share the graph.
use crate::{Arena, Plan};
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub struct Checkpoint(Plan);

#[wasm_bindgen]
impl Checkpoint {
    #[wasm_bindgen(constructor)]
    pub fn new(disc: bool, moving: bool) -> Self {
        let a = Arena::default();
        let p = a.pixel();
        let (x, y, time) = (a.x(p), a.y(p), a.z(p));
        let c = |v| a.f(v);
        let square = |v| a.mul(v, v);
        let result = if disc {
            let center = if moving {
                a.add(c(0.25), a.mul(c(0.42), time))
            } else {
                c(0.25)
            };
            let r = a.sqrt(a.add(square(a.sub(x, center)), square(y)));
            let brush = a.sub(c(1.), a.smooth(c(0.07), c(0.085), r));
            a.vec(c(0.), c(0.), brush)
        } else {
            let bump = |u, v, w, h| {
                let dx = a.div(a.sub(x, c(u)), c(w));
                let dy = a.div(a.sub(y, c(v)), c(h));
                a.exp(a.sub(c(0.), a.add(square(dx), square(dy))))
            };
            let first = bump(0.31, 0.46, 0.19, 0.27);
            let second = a.mul(c(0.85), bump(0.68, 0.63, 0.23, 0.19));
            a.vec(
                first,
                second,
                a.select(a.less(first, second), second, first),
            )
        };
        Self(a.compile(result))
    }
    pub fn code(&self) -> String {
        self.0.field()
    }
    pub fn sample(&self, x: f32, y: f32, time: f32) -> Vec<u8> {
        self.0
            .texel([x, y, time])
            .map(|v| (v * 255.).round() as u8)
            .to_vec()
    }
}
