use std::fmt::Write;

use crate::expr::{Id, Node, Op, Plan, ScopeId, Value};
use crate::scalar::{MIN_DIVISOR, MIN_LENGTH_SQUARED};

fn float(value: f32) -> String {
    if value.is_finite() && value.abs() < f32::MAX {
        format!("{value:?}f")
    } else {
        format!("bitcast<f32>({}u)", value.to_bits())
    }
}

fn literal(value: Value) -> String {
    match value {
        Value::F(x) => float(x),
        Value::V([x, y, z]) => format!("vec3f({}, {}, {})", float(x), float(y), float(z)),
        Value::B(x) => x.to_string(),
    }
}

fn wgsl_type(kind: Value) -> &'static str {
    match kind {
        Value::F(_) => "f32",
        Value::V(_) => "vec3f",
        Value::B(_) => "bool",
    }
}

fn describe(node: &Node) -> String {
    match node.op {
        Op::Input(index, label, _) => format!("input[{index}] {label:?} at {}", node.source),
        op => format!("{op:?} at {}", node.source),
    }
}

impl Plan {
    fn symbol(&self, id: Id) -> String {
        let node = &self.nodes[id];
        match node.op {
            Op::Literal(value) => literal(value),
            Op::Attribute => "sample_data".to_owned(),
            Op::Point => "sample_point".to_owned(),
            _ => format!("n{}", self.original_ids[id]),
        }
    }

    pub fn wgsl(&self) -> String {
        self.function()
            + "
@fragment fn fs(@builtin(position) p: vec4f) -> @location(0) vec4f {
 return vec4f(display(evaluate(vec3f(p.xy,0.0))),1.0);
}"
    }

    /// Let a caller choose the sample lattice, reduction and output representation.
    pub(crate) fn function(&self) -> String {
        self.emit(false, "", 0, 0)
    }
    pub(crate) fn function_with(&self, prefix: &str, binding: usize, extra: usize) -> String {
        self.emit(false, prefix, binding, extra)
    }
    pub(crate) fn field(&self) -> String {
        assert!(self.slots.iter().all(Option::is_none));
        self.emit(true, "", 0, 0)
    }
    fn emit(&self, field: bool, prefix: &str, binding: usize, extra: usize) -> String {
        let mut code = String::new();
        if !field {
            writeln!(
                code,
                "@group(0) @binding({binding}) var<uniform> {prefix}bindings: array<vec4f, {}>;",
                self.uniforms.len() / 4 + extra
            )
            .unwrap();
        }
        let needs = |check: fn(Op) -> bool| {
            self.nodes
                .iter()
                .enumerate()
                .any(|(id, node)| self.emitted[id] && check(node.op))
        };
        if needs(|op| matches!(op, Op::Hash)) {
            code.push_str(&format!(
                "fn {prefix}lattice_hash(x:f32,y:f32)->f32 {{
 var h=(bitcast<u32>(i32(x))*0x9e3779b1u) ^ (bitcast<u32>(i32(y))*0x85ebca77u);
 h=(h^(h>>16u))*0x7feb352du;
 h=(h^(h>>15u))*0x846ca68bu;
 return f32((h^(h>>16u))>>8u)/16777216.0;
}}\n",
            ));
        }
        if needs(|op| matches!(op, Op::Lookup(_))) {
            code.push_str("@group(0) @binding(1) var image_field: texture_2d<f32>;\n@group(0) @binding(2) var field_filter:sampler;\n");
        }
        if needs(|op| matches!(op, Op::Div)) {
            writeln!(
                code,
                "fn {prefix}guarded_div(a: f32, b: f32) -> f32 {{
  if abs(b) > {} {{ return a / b; }}
  return 0.0;
}}",
                float(MIN_DIVISOR)
            )
            .unwrap();
        }
        if needs(|op| matches!(op, Op::Norm)) {
            writeln!(
                code,
                "fn {prefix}safe_normalize(a: vec3f) -> vec3f {{
  let length_squared = dot(a, a);
  if length_squared > {} && length_squared <= {} {{ return a * inverseSqrt(length_squared); }}
  return vec3f(0.0);
}}",
                float(MIN_LENGTH_SQUARED),
                float(f32::MAX)
            )
            .unwrap();
        }
        if needs(|op| matches!(op, Op::Smooth)) {
            writeln!(
                code,
                "fn {prefix}safe_smooth(lo: f32, hi: f32, x: f32) -> f32 {{
  if hi > lo {{ return smoothstep(lo, hi, x); }}
  return select(0.0, 1.0, x >= lo);
}}",
            )
            .unwrap();
        }
        assert!(
            !field || (self.bare && matches!(self.kinds[0], Value::V(_))),
            "a field is one V. Compile a V, not an F, a B, a tuple or an array."
        );
        let returns = if self.bare {
            wgsl_type(self.kinds[0]).to_owned()
        } else {
            let fields: Vec<String> = self
                .kinds
                .iter()
                .enumerate()
                .map(|(k, &kind)| match self.names.get(k) {
                    Some(name) => format!("{name}: {}", wgsl_type(kind)),
                    None => format!("p{k}: {}", wgsl_type(kind)),
                })
                .collect();
            writeln!(code, "struct {prefix}Result {{ {} }}", fields.join(", ")).unwrap();
            format!("{prefix}Result")
        };
        if field {
            code.push_str(
                "fn field(uv:vec2f, seed:f32)->vec4f {\n let sample_point=vec3f(uv,seed);\n",
            );
        } else if needs(|op| matches!(op, Op::Attribute)) {
            writeln!(
                code,
                "fn {prefix}evaluate(sample_point:vec3f, sample_data:vec3f)->{returns} {{"
            )
            .unwrap();
        } else {
            writeln!(
                code,
                "fn {prefix}evaluate(sample_point: vec3f) -> {returns} {{"
            )
            .unwrap();
        }
        let mut opened = vec![false; self.scopes.len()];
        self.emit_scope(&mut code, None, field, prefix, &mut opened);
        let outputs: Vec<String> = self.roots.iter().map(|&id| self.symbol(id)).collect();
        if field {
            writeln!(code, "  return vec4f({}, 1.0);\n}}", outputs[0]).unwrap();
        } else if self.bare {
            writeln!(code, "  return {};\n}}", outputs[0]).unwrap();
        } else {
            writeln!(code, "  return {prefix}Result({});\n}}", outputs.join(", ")).unwrap();
        }
        code
    }

    /// The nodes of one scope in order, a `when`'s block or a fold's loop where it is first needed.
    fn emit_scope(
        &self,
        code: &mut String,
        scope: Option<ScopeId>,
        field: bool,
        prefix: &str,
        opened: &mut Vec<bool>,
    ) {
        for &id in &self.members[scope.map_or(0, |s| s + 1)] {
            let node = &self.nodes[id];
            let arg = |i: usize| self.symbol(node.args[i]);
            let expression = if let Some(slot) = self.slots[id] {
                match node.op.initial_value() {
                    Value::F(_) => format!("{prefix}bindings[{slot}].x"),
                    Value::V(_) => format!("{prefix}bindings[{slot}].xyz"),
                    Value::B(_) => format!("{prefix}bindings[{slot}].x != 0.0"),
                }
            } else if self.emitted[id] {
                match node.op {
                    Op::Point | Op::Attribute | Op::Index(_) | Op::State(..) => continue,
                    Op::Literal(_) | Op::Input(..) => unreachable!(),
                    Op::Fold(f) => {
                        self.emit_fold(code, f, field, prefix, opened);
                        continue;
                    }
                    Op::When(s, _) => {
                        if !opened[s] {
                            opened[s] = true;
                            self.emit_when(code, s, field, prefix, opened);
                        }
                        continue;
                    }
                    Op::Final(f, k, _) => self.symbol(self.folds[f].states[k]),
                    Op::Done(f) => format!("d{f}"),
                    Op::Component(i) => format!("{}[{}]", arg(0), i),
                    Op::Vector => format!("vec3f({}, {}, {})", arg(0), arg(1), arg(2)),
                    Op::Add | Op::Plus => format!("{} + {}", arg(0), arg(1)),
                    Op::Sub | Op::Minus => format!("{} - {}", arg(0), arg(1)),
                    Op::Mul | Op::Scale => format!("{} * {}", arg(0), arg(1)),
                    Op::Div => format!("{prefix}guarded_div({}, {})", arg(0), arg(1)),
                    Op::Dot => format!("dot({}, {})", arg(0), arg(1)),
                    Op::Norm => format!("{prefix}safe_normalize({})", arg(0)),
                    Op::Clamp => format!("min(max({}, {}), {})", arg(0), arg(1), arg(2)),
                    Op::Smooth => {
                        format!("{prefix}safe_smooth({}, {}, {})", arg(0), arg(1), arg(2))
                    }
                    Op::Mix => format!("mix({}, {}, {})", arg(0), arg(1), arg(2)),
                    Op::Abs => format!("abs({})", arg(0)),
                    Op::Exp => format!("exp({})", arg(0)),
                    Op::Asin => format!("asin(clamp({},-1.0,1.0))", arg(0)),
                    Op::Acos => format!("acos(clamp({},-1.0,1.0))", arg(0)),
                    Op::Sin => format!("sin({})", arg(0)),
                    Op::Pow => format!("pow(max(0.0,{}),{})", arg(0), arg(1)),
                    Op::Atan2 => format!("atan2({},{})", arg(0), arg(1)),
                    Op::Floor => format!("floor({})", arg(0)),
                    Op::Hash => format!("{prefix}lattice_hash({},{})", arg(0), arg(1)),
                    Op::Lookup(_) => format!(
                        "textureSampleLevel(image_field,field_filter,{}.xy,0.0).xyz",
                        arg(0)
                    ),
                    Op::Sqrt => format!("sqrt(max(0.0, {}))", arg(0)),
                    Op::Less => format!("{} < {}", arg(0), arg(1)),
                    Op::Select => format!("select({}, {}, {})", arg(2), arg(1), arg(0)),
                }
            } else {
                continue;
            };
            writeln!(
                code,
                "  let {} = {expression}; // {}",
                self.symbol(id),
                describe(node)
            )
            .unwrap();
        }
    }

    /// `var w = outside; if test { the scope; w = inside; }` for every value the `when` makes.
    fn emit_when(
        &self,
        code: &mut String,
        scope: ScopeId,
        field: bool,
        prefix: &str,
        opened: &mut Vec<bool>,
    ) {
        let whens: Vec<_> = self.when_nodes[scope]
            .iter()
            .copied()
            .filter(|&w| self.emitted[w] && self.slots[w].is_none())
            .collect();
        for &w in &whens {
            writeln!(
                code,
                "  var {} = {};",
                self.symbol(w),
                self.symbol(self.nodes[w].args[2])
            )
            .unwrap();
        }
        writeln!(code, "  if {} {{", self.symbol(self.scopes[scope].test)).unwrap();
        self.emit_scope(code, Some(scope), field, prefix, opened);
        for &w in &whens {
            writeln!(
                code,
                "    {} = {};",
                self.symbol(w),
                self.symbol(self.nodes[w].args[1])
            )
            .unwrap();
        }
        writeln!(code, "  }}").unwrap();
    }

    /// A bounded loop: the state in variables, the step's nodes in the body, the end where `done` is true.
    fn emit_fold(
        &self,
        code: &mut String,
        f: usize,
        field: bool,
        prefix: &str,
        opened: &mut Vec<bool>,
    ) {
        let fold = &self.folds[f];
        for (&state, &initial) in fold.states.iter().zip(&fold.initial) {
            writeln!(
                code,
                "  var {} = {};",
                self.symbol(state),
                self.symbol(initial)
            )
            .unwrap();
        }
        writeln!(code, "  var d{f} = false;").unwrap();
        writeln!(
            code,
            "  for (var i{f}: u32 = 0u; i{f} < {}u; i{f}++) {{",
            fold.limit
        )
        .unwrap();
        writeln!(code, "  let {} = f32(i{f});", self.symbol(fold.index)).unwrap();
        self.emit_scope(code, Some(fold.scope), field, prefix, opened);
        for (k, &next) in fold.next.iter().enumerate() {
            writeln!(code, "  let t{f}_{k} = {};", self.symbol(next)).unwrap();
        }
        for (k, &state) in fold.states.iter().enumerate() {
            writeln!(code, "  {} = t{f}_{k};", self.symbol(state)).unwrap();
        }
        writeln!(
            code,
            "  if {} {{ d{f} = true; break; }}\n  }}",
            self.symbol(fold.done)
        )
        .unwrap();
    }

    pub fn dump(&self) -> String {
        let mut dump = String::new();
        for (id, node) in self.nodes.iter().enumerate() {
            if let Some(slot) = self.slots[id] {
                writeln!(dump, "slot {slot}: {} {}", self.symbol(id), describe(node)).unwrap();
            }
        }
        dump.push_str(&self.wgsl());
        dump
    }
}
