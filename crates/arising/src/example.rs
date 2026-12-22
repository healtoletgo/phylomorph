// Small graphs exported to the browser, to show or test the runtime by itself. The agreement
// test draws `hills` and `disc` (field-test.js); the design document's runtime page runs
// `glow`, `night` and `meadow` live, so a reader can watch what the page describes: steps
// kept and dropped, what each picture redoes, the slots sent, and the processor and the chip
// agreeing. No scene uses them.
use crate::{Arena, Op, Plan, Value, F, V};
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub struct Example {
    plan: Plan,
    /// The page's names for some steps, and their place in the plan (None: dropped).
    names: Vec<(&'static str, Option<usize>)>,
    inputs: usize,
}

enum Step {
    F(F),
    V(V),
}
impl Step {
    fn id(&self) -> usize {
        match self {
            Self::F(x) => x.0,
            Self::V(x) => x.0,
        }
    }
}

impl Example {
    fn check(&self, inputs: &[f32]) -> Result<(), String> {
        if inputs.len() != self.inputs * 4 {
            return Err(format!(
                "Example.update expected {} numbers ({} inputs of four), received {}.",
                self.inputs * 4,
                self.inputs,
                inputs.len()
            ));
        }
        match inputs.iter().position(|x| !x.is_finite()) {
            Some(i) => Err(format!(
                "Example.update received {} at position {i}. Supply finite numbers.",
                inputs[i]
            )),
            None => Ok(()),
        }
    }
    fn new(a: &Arena, root: V, inputs: usize, named: Vec<(&'static str, Step)>) -> Self {
        let plan = a.compile(root);
        let names = named
            .into_iter()
            .map(|(name, step)| (name, plan.original_ids.binary_search(&step.id()).ok()))
            .collect();
        Self {
            plan,
            names,
            inputs,
        }
    }
}

/// The glow as the page prints it. `night` puts the per-pixel part inside a test, as day.rs does.
fn glow(night: bool) -> Example {
    let a = Arena::default();
    let sun = a.input3(0, "sun direction");
    let centre = a.input3(1, "where the Eye looks");
    let ray = a.norm(a.minus(centre, a.pixel()));
    let height = a.y(sun);
    let strength = a.mul(a.f(1.6), height);
    let clouds = a.input(2, "cloud cover");
    let sky = a.v([0.1, 0.2, 0.55]);
    let gold = a.v([1., 0.85, 0.55]);
    let (mut angle, mut glow) = (None, None);
    let mut colour = || {
        let t = a.acos(a.dot(ray, sun));
        let g = a.exp(a.mul(a.f(-4.), t));
        angle = Some(t);
        glow = Some(g);
        a.mix(sky, gold, a.mul(g, strength))
    };
    let root = if night {
        a.when(a.less(a.f(-0.2), height), sky, colour)
    } else {
        colour()
    };
    let (angle, glow) = (angle.unwrap(), glow.unwrap());
    Example::new(
        &a,
        root,
        3,
        vec![
            ("sun", Step::V(sun)),
            ("centre", Step::V(centre)),
            ("clouds", Step::F(clouds)),
            ("height", Step::F(height)),
            ("strength", Step::F(strength)),
            ("ray", Step::V(ray)),
            ("angle", Step::F(angle)),
            ("glow", Step::F(glow)),
            ("colour", Step::V(root)),
        ],
    )
}

/// The agreement test's fields: two smooth hills, or a soft disc that may move with time.
fn checkpoint(disc: bool, moving: bool) -> Example {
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
    Example::new(&a, result, 0, vec![])
}

#[wasm_bindgen]
impl Example {
    pub fn hills() -> Example {
        checkpoint(false, false)
    }
    pub fn disc(moving: bool) -> Example {
        checkpoint(true, moving)
    }
    pub fn glow() -> Example {
        glow(false)
    }
    pub fn night() -> Example {
        glow(true)
    }
    /// The language page's meadow line: height = 30cm * (1 - 0.5 * shade.depth). Across the
    /// picture the shade deepens from left to right; `fixed` makes it the number 0.
    pub fn meadow(fixed: bool) -> Example {
        let a = Arena::default();
        let depth = if fixed {
            a.f(0.)
        } else {
            a.mul(a.x(a.pixel()), a.f(1. / 480.))
        };
        let half = a.mul(a.f(0.5), depth);
        let rest = a.sub(a.f(1.), half);
        let height = a.mul(a.f(0.3), rest);
        let colour = a.scale(a.v([1.3, 3., 1.]), height);
        let named = vec![
            ("depth", Step::F(depth)),
            ("half", Step::F(half)),
            ("rest", Step::F(rest)),
            ("height", Step::F(height)),
            ("colour", Step::V(colour)),
        ];
        Example::new(&a, colour, 0, named)
    }

    /// Hand the example its inputs, four numbers each, and redo what changed.
    pub fn update(&mut self, inputs: &[f32]) -> Result<(), JsError> {
        self.check(inputs).map_err(|e| JsError::new(&e))?;
        let records: Vec<[f32; 4]> = inputs.chunks(4).map(|c| [c[0], c[1], c[2], c[3]]).collect();
        self.plan.update(&records);
        Ok(())
    }
    /// Steps kept, steps dropped, whole-picture steps worked out so far, pixel steps.
    pub fn stats(&self) -> Vec<u32> {
        self.plan.stats()
    }
    pub fn uniforms(&self) -> Vec<f32> {
        self.plan.uniforms().to_vec()
    }
    /// The named steps whose answer changed in the last update. Pixel steps have no single answer.
    pub fn changed(&self) -> Vec<String> {
        self.names
            .iter()
            .filter(|(_, id)| id.is_some_and(|id| self.plan.changed[id]))
            .map(|(name, _)| name.to_string())
            .collect()
    }
    /// The named steps that compiling dropped.
    pub fn dropped(&self) -> Vec<String> {
        self.names
            .iter()
            .filter(|(_, id)| id.is_none())
            .map(|(name, _)| name.to_string())
            .collect()
    }
    /// Pixel steps every pixel skips now, because the test around them is false.
    pub fn skipped(&self) -> u32 {
        let p = &self.plan;
        p.nodes
            .iter()
            .filter(|n| !matches!(n.op, Op::Pixel | Op::Attribute))
            .filter(|n| {
                n.guard
                    .is_some_and(|g| matches!(p.values[p.nodes[g].args[0]], Value::B(false)))
            })
            .count() as u32
    }
    /// A complete program for the graphics chip.
    pub fn code(&self) -> String {
        format!(
            "{}\nfn display(c: vec3f) -> vec3f {{ return clamp(c, vec3f(0.0), vec3f(1.0)); }}\n{}",
            crate::VERTEX,
            self.plan.wgsl()
        )
    }
    /// The program for a field: a picture made once, with no inputs, read back by the test.
    pub fn field(&self) -> Result<String, JsError> {
        match self.plan.slots.iter().any(Option::is_some) {
            true => Err(JsError::new(
                "Example.field: this example reads inputs, so it has no field program. Use code() and update().",
            )),
            false => Ok(self.plan.field()),
        }
    }
    /// One point worked out by the processor, as bytes of red, green and blue. The point is used
    /// exactly as given: a pixel's centre is x + 0.5, y + 0.5; a field takes 0 to 1 and a time.
    pub fn pixel(&self, x: f32, y: f32, time: f32) -> Vec<u8> {
        self.plan
            .texel([x, y, time])
            .map(|v| (v.clamp(0., 1.) * 255.).round() as u8)
            .to_vec()
    }
}

#[cfg(test)]
mod tests {
    use super::Example;

    #[test]
    fn glow_counts_match_the_page() {
        let mut e = Example::glow();
        let sun = [0., 0.5, 0.866, 0.];
        let eye = [120., 75., 120., 0.];
        let inputs =
            |sun: [f32; 4], eye: [f32; 4], clouds: f32| [sun, eye, [clouds, 0., 0., 0.]].concat();
        e.update(&inputs(sun, eye, 0.)).unwrap();
        let s = e.stats();
        assert_eq!(
            (s[1], s[2]),
            (1, 2),
            "one step dropped, two worked out: {s:?}"
        );
        assert_eq!(e.dropped(), ["clouds"]);
        let turned = [140., 75., 120., 0.];
        e.update(&inputs(sun, turned, 0.)).unwrap();
        assert_eq!(e.stats()[2], 2, "turning redoes nothing");
        assert_eq!(e.changed(), ["centre"]);
        e.update(&inputs([0., 0.4, 0.917, 0.], turned, 0.)).unwrap();
        assert_eq!(e.stats()[2], 4, "moving the Sun redoes two steps");
        assert_eq!(e.changed(), ["sun", "height", "strength"]);
        e.update(&inputs([0., 0.4, 0.917, 0.], turned, 0.9))
            .unwrap();
        assert_eq!(e.stats()[2], 4, "the clouds are never read");
    }

    #[test]
    fn pixel_keeps_time() {
        let moving = Example::disc(true);
        assert_ne!(
            moving.pixel(0.25, 0., 0.),
            moving.pixel(0.25, 0., 1.),
            "the disc moves with time"
        );
    }

    #[test]
    fn night_skips_the_glow_and_meadow_folds() {
        let mut e = Example::night();
        let eye = [120., 75., 120., 0., 0., 0., 0., 0.];
        e.update(&[&[0., 0.5, 0.866, 0.][..], &eye[..4], &[0.; 4]].concat())
            .unwrap();
        assert_eq!(e.skipped(), 0);
        e.update(&[&[0., -0.5, 0.866, 0.][..], &eye[..4], &[0.; 4]].concat())
            .unwrap();
        assert!(
            e.skipped() >= 4,
            "the glow is skipped at night: {}",
            e.skipped()
        );
        let fixed = Example::meadow(true);
        assert_eq!(fixed.stats()[3], 0, "nothing left for a pixel");
        assert!(Example::meadow(false).stats()[3] >= 4);
        assert!(Example::glow()
            .check(&[1.; 4])
            .unwrap_err()
            .contains("expected 12 numbers"));
        assert!(Example::glow()
            .check(&[f32::NAN; 12])
            .unwrap_err()
            .contains("finite"));
        assert_eq!(Example::hills().pixel(0.31, 0.46, 0.)[0], 255);
    }
}
