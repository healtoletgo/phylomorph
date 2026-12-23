use crate::expr::{Id, Op, Plan, ScopeId, Value, GONE, V};

pub(crate) const MIN_DIVISOR: f32 = 1e-20;
pub(crate) const MIN_LENGTH_SQUARED: f32 = 1e-20;

impl Value {
    fn f(self) -> f32 {
        match self {
            Self::F(value) => value,
            _ => unreachable!("the operation expects a scalar"),
        }
    }

    fn v(self) -> [f32; 3] {
        match self {
            Self::V(value) => value,
            _ => unreachable!("the operation expects a vector"),
        }
    }
}

fn dot(a: [f32; 3], b: [f32; 3]) -> f32 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

pub(crate) fn eval(op: Op, arg: impl Fn(usize) -> Value) -> Value {
    let f = |i| arg(i).f();
    let v = |i| arg(i).v();
    match op {
        Op::Literal(value) => value,
        Op::Input(..) | Op::Point | Op::Attribute => unreachable!("inputs are supplied separately"),
        Op::Index(_) | Op::State(..) | Op::Fold(_) | Op::Final(..) | Op::Done(_) => {
            unreachable!("a fold's values are supplied by the fold")
        }
        Op::Component(i) => Value::F(v(0)[i]),
        Op::Vector => Value::V([f(0), f(1), f(2)]),
        Op::Add => Value::F(f(0) + f(1)),
        Op::Sub => Value::F(f(0) - f(1)),
        Op::Mul => Value::F(f(0) * f(1)),
        Op::Div => Value::F(if f(1).abs() > MIN_DIVISOR {
            f(0) / f(1)
        } else {
            0.
        }),
        Op::Plus => {
            let b = v(1);
            Value::V(std::array::from_fn(|i| v(0)[i] + b[i]))
        }
        Op::Minus => {
            let b = v(1);
            Value::V(std::array::from_fn(|i| v(0)[i] - b[i]))
        }
        Op::Scale => Value::V(v(0).map(|x| x * f(1))),
        Op::Dot => Value::F(dot(v(0), v(1))),
        Op::Norm => {
            let a = v(0);
            let length_squared = dot(a, a);
            Value::V(
                if length_squared > MIN_LENGTH_SQUARED && length_squared.is_finite() {
                    a.map(|x| x / length_squared.sqrt())
                } else {
                    [0.; 3]
                },
            )
        }
        Op::Clamp => Value::F(f(0).max(f(1)).min(f(2))),
        Op::Smooth => {
            let (lo, hi, x) = (f(0), f(1), f(2));
            let t = if hi > lo {
                ((x - lo) / (hi - lo)).clamp(0., 1.)
            } else {
                (x >= lo) as u8 as f32
            };
            Value::F(t * t * (3. - 2. * t))
        }
        Op::Mix => {
            let (a, b, t) = (v(0), v(1), f(2));
            Value::V(std::array::from_fn(|i| a[i] * (1. - t) + b[i] * t))
        }
        Op::Abs => Value::F(f(0).abs()),
        Op::Exp => Value::F(f(0).exp()),
        Op::Asin => Value::F(f(0).clamp(-1., 1.).asin()),
        Op::Acos => Value::F(f(0).clamp(-1., 1.).acos()),
        Op::Atan2 => Value::F(f(0).atan2(f(1))),
        Op::Pow => Value::F(f(0).max(0.).powf(f(1))),
        Op::Sin => Value::F(f(0).sin()),
        Op::Floor => Value::F(f(0).floor()),
        Op::Lookup(read) => Value::V(read(v(0))),
        Op::Hash => {
            let mut n = (f(0) as i32 as u32).wrapping_mul(0x9e3779b1)
                ^ (f(1) as i32 as u32).wrapping_mul(0x85ebca77);
            n = (n ^ (n >> 16)).wrapping_mul(0x7feb352d);
            n = (n ^ (n >> 15)).wrapping_mul(0x846ca68b);
            Value::F(((n ^ (n >> 16)) >> 8) as f32 / 16777216.)
        }
        Op::Sqrt => Value::F(f(0).max(0.).sqrt()),
        Op::Less => Value::B(f(0) < f(1)),
        Op::Select | Op::When(..) => match arg(0) {
            Value::B(true) => arg(1),
            Value::B(false) => arg(2),
            _ => unreachable!("the operation expects a Boolean"),
        },
    }
}

/// What a point supplies to the nodes that depend on it.
struct Point {
    pixel: [f32; 3],
    data: [f32; 3],
    substitution: Option<(Id, [f32; 3])>,
}

impl Plan {
    /// Store a node's new value, and tell the program its slot if the value changed.
    fn commit(&mut self, id: Id, value: Value) {
        let old = self.values[id];
        let slot = value.slot();
        self.changed[id] =
            !self.initialized || slot.map(f32::to_bits) != old.slot().map(f32::to_bits);
        self.values[id] = value;
        if let Some(index) = self.slots[id].filter(|_| self.changed[id]) {
            self.uniforms[index * 4..index * 4 + 4].copy_from_slice(&slot);
        }
    }

    /// Refresh bindings after an observation changes. Input indices address four-float records.
    pub fn update(&mut self, inputs: &[[f32; 4]]) {
        // Check the supplied records before modifying any cached results.
        for node in &self.nodes {
            if let Op::Input(index, label, _) = node.op {
                assert!(
                    index < inputs.len(),
                    "missing input {label:?} at {} (index {index})",
                    node.source
                );
            }
        }
        for id in 0..self.nodes.len() {
            if self.emitted[id] || self.home[id].is_some() {
                continue;
            }
            let node = &self.nodes[id];
            let value = match node.op {
                Op::Literal(_) | Op::Final(..) | Op::Done(_) => continue,
                Op::Input(index, _, kind) => {
                    let [x, y, z, _] = inputs[index];
                    match kind {
                        Value::F(_) => Value::F(x),
                        Value::V(_) => Value::V([x, y, z]),
                        Value::B(_) => Value::B(x != 0.),
                    }
                }
                Op::Fold(f) => {
                    // a fold is one unit: it runs again when what it starts from or reads outside its step changes
                    let fold = &self.folds[f];
                    if self.initialized && !fold.outer.iter().any(|&d| self.changed[d]) {
                        for &done in fold.finals.iter().filter(|&&x| x != GONE) {
                            self.changed[done] = false;
                        }
                        continue;
                    }
                    self.frame_evaluations = self.frame_evaluations.saturating_add(1);
                    let mut values = self.values.clone();
                    self.run_fold(f, &mut values, &Point::none());
                    let finals = self.folds[f].finals.clone();
                    for done in finals.into_iter().filter(|&x| x != GONE) {
                        self.commit(done, values[done]);
                    }
                    continue;
                }
                op => {
                    if self.initialized
                        && !node.dependencies(&self.folds).any(|dep| self.changed[dep])
                    {
                        self.changed[id] = false;
                        continue;
                    }
                    self.frame_evaluations = self.frame_evaluations.saturating_add(1);
                    eval(op, |i| self.values[node.args[i]])
                }
            };
            self.commit(id, value);
        }
        self.initialized = true;
    }

    /// Evaluate at a physical raster pixel centre.
    pub fn sample(&self, pixel: [f32; 3]) -> [f32; 3] {
        self.evaluate([pixel[0], pixel[1], 0.], [0.; 3], None)
    }
    pub(crate) fn texel(&self, uv_seed: [f32; 3]) -> [f32; 3] {
        self.evaluate(uv_seed, [0.; 3], None)
    }

    /// Substitute a world direction for an expression such as the projected sample ray.
    #[track_caller]
    pub fn at(&self, ray: V, direction: [f32; 3]) -> [f32; 3] {
        assert_eq!(
            ray.1, self.arena,
            "direction expression belongs to a different arena"
        );
        let id = self
            .original_ids
            .binary_search(&ray.0)
            .expect("direction expression is outside this plan");
        assert!(
            self.nodes[id].sample,
            "direction expression must be sample-dependent"
        );
        self.evaluate([0.; 3], [0.; 3], Some((id, direction)))
    }

    pub(crate) fn surface(&self, p: [f32; 3], data: [f32; 3]) -> [f32; 3] {
        self.evaluate(p, data, None)
    }
    fn evaluate(
        &self,
        pixel: [f32; 3],
        data: [f32; 3],
        substitution: Option<(Id, [f32; 3])>,
    ) -> [f32; 3] {
        let mut values = self.values.clone();
        let point = Point {
            pixel,
            data,
            substitution,
        };
        self.run_scope(None, &mut values, &point, true);
        values[self.roots[0]].v()
    }

    /// Evaluate at a pixel and give every part of the result, in the order they were compiled.
    #[cfg(test)]
    pub(crate) fn sample_parts(&self, pixel: [f32; 3]) -> Vec<Value> {
        let mut values = self.values.clone();
        let point = Point {
            pixel,
            data: [0.; 3],
            substitution: None,
        };
        self.run_scope(None, &mut values, &point, true);
        self.roots.iter().map(|&id| values[id]).collect()
    }

    /// Work out the nodes of one scope in order. At the whole picture only the pixel's nodes are worked out here.
    fn run_scope(
        &self,
        scope: Option<ScopeId>,
        values: &mut [Value],
        point: &Point,
        pixel_only: bool,
    ) {
        for &id in &self.members[scope.map_or(0, |s| s + 1)] {
            if pixel_only && !self.emitted[id] {
                continue;
            }
            let node = &self.nodes[id];
            if let Some((_, direction)) = point.substitution.filter(|&(ray, _)| ray == id) {
                values[id] = Value::V(direction);
                continue;
            }
            match node.op {
                Op::Point => values[id] = Value::V(point.pixel),
                Op::Attribute => values[id] = Value::V(point.data),
                Op::Literal(_)
                | Op::Input(..)
                | Op::Index(_)
                | Op::State(..)
                | Op::Final(..)
                | Op::Done(_) => {}
                Op::Fold(f) => self.run_fold(f, values, point),
                Op::When(s, _) => {
                    if self.first_when[s] == id && matches!(values[node.args[0]], Value::B(true)) {
                        self.run_scope(Some(s), values, point, false);
                    }
                    values[id] = eval(node.op, |i| values[node.args[i]]);
                }
                op => values[id] = eval(op, |i| values[node.args[i]]),
            }
        }
    }

    /// Run a fold's loop, and leave its final state and `done` in its `Final` nodes.
    fn run_fold(&self, f: usize, values: &mut [Value], point: &Point) {
        let fold = &self.folds[f];
        let mut state: Vec<Value> = fold.initial.iter().map(|&d| values[d]).collect();
        let mut done = false;
        for i in 0..fold.limit {
            values[fold.index] = Value::F(i as f32);
            for (&node, &value) in fold.states.iter().zip(&state) {
                values[node] = value;
            }
            self.run_scope(Some(fold.scope), values, point, false);
            for (value, &next) in state.iter_mut().zip(&fold.next) {
                *value = values[next];
            }
            done = matches!(values[fold.done], Value::B(true));
            if done {
                break;
            }
        }
        for (k, &node) in fold.finals.iter().enumerate() {
            if node != GONE {
                values[node] = state.get(k).copied().unwrap_or(Value::B(done));
            }
        }
    }
}

impl Point {
    fn none() -> Self {
        Self {
            pixel: [0.; 3],
            data: [0.; 3],
            substitution: None,
        }
    }
}

#[cfg(test)]
mod tests {
    use crate::expr::Arena;

    #[test]
    fn reuses_frame_arithmetic_and_shares_sample_values() {
        let arena = Arena::default();
        let frame = arena.scale(arena.input3(0, "vector"), arena.input(1, "scale"));
        let pixel = arena.point();
        let shared = arena.plus(pixel, frame);
        let root = arena.plus(shared, shared);
        let _unused = arena.input(2, "unreachable");
        let mut plan = arena.compile(root);
        let shader = plan.wgsl();
        assert!(!plan.dump().contains("unreachable"));
        assert_eq!(plan.stats(), [6, 1, 0, 2]);
        assert_eq!(shader.matches(" + ").count(), 2);

        let mut inputs = [[1., 2., 3., 0.], [2., 0., 0., 0.]];
        plan.update(&inputs);
        assert_eq!(plan.uniforms(), [2., 4., 6., 0.]);
        assert_eq!(plan.sample([4., 5., 100.]), [12., 18., 12.]);
        assert_eq!(plan.at(pixel, [0., 1., 2.]), [4., 10., 16.]);
        assert_eq!(plan.stats()[2], 1);
        inputs[1][1] = 99.;
        plan.update(&inputs);
        assert_eq!(plan.stats()[2], 1);
        inputs[1][0] = 4.;
        plan.update(&inputs);
        assert_eq!(plan.uniforms(), [4., 8., 12., 0.]);
        assert_eq!(plan.stats()[2], 2);
        assert_eq!(plan.wgsl(), shader);
    }

    #[test]
    fn guards_zero_inputs_and_folds_literals() {
        let arena = Arena::default();
        let zero = arena.f(0.);
        let one = arena.f(1.);
        let vector = arena.vec(
            arena.div(one, zero),
            arena.smooth(zero, zero, zero),
            arena.clamp(arena.z(arena.v([0., 0., 2.])), zero, one),
        );
        let folded = arena.compile(vector);
        assert_eq!(folded.sample([0.; 3]), [0., 1., 1.]);
        assert_eq!(folded.stats()[0], 1);
        assert_eq!(folded.stats()[3], 0);

        let pixel = arena.point();
        let predicate = arena.input_bool(0, "include");
        let root = arena.scale(
            arena.norm(pixel),
            arena.select(predicate, one, arena.select(arena.b(false), one, zero)),
        );
        let mut plan = arena.compile(root);
        plan.update(&[[1.; 4]]);
        assert_eq!(plan.sample([0.; 3]), [0.; 3]);
        assert_eq!(plan.sample([0., 2., 0.]), [0., 1., 0.]);
        plan.update(&[[0.; 4]]);
        assert_eq!(plan.sample([0., 2., 0.]), [0.; 3]);
    }

    #[test]
    #[should_panic(expected = "expression belongs to a different arena")]
    fn rejects_handles_from_another_arena() {
        let first = Arena::default();
        let second = Arena::default();
        second.norm(first.point());
    }
}
