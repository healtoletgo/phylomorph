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
        self.emit("", 0)
    }
    pub(crate) fn function_with(&self, prefix: &str, binding: usize) -> String {
        self.emit(prefix, binding)
    }
    fn emit(&self, prefix: &str, binding: usize) -> String {
        let mut code = String::new();
        writeln!(
            code,
            "@group(0) @binding({binding}) var<uniform> {prefix}bindings: array<vec4f, {}>;",
            self.uniforms.len() / 4
        )
        .unwrap();
        let needs = |check: fn(Op) -> bool| {
            self.nodes
                .iter()
                .enumerate()
                .any(|(id, node)| self.nodes[id].sample && check(node.op))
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
        if needs(|op| matches!(op, Op::Noise)) {
            // noise.rs, `lattice`: the corners of a cell at once, itself, the next east, the next north and both
            code.push_str(&format!(
                "fn {prefix}lattice_noise(x:f32,y:f32)->f32 {{
 let i=floor(vec2f(x,y)); let t=smoothstep(vec2f(0.0),vec2f(1.0),vec2f(x,y)-i);
 let a=vec2u(vec2i(vec2f(i.x,i.x+1.0)))*0x9e3779b1u; let b=vec2u(vec2i(vec2f(i.y,i.y+1.0)))*0x85ebca77u;
 var h=a.xyxy ^ b.xxyy;
 h=(h^(h>>vec4u(16u)))*0x7feb352du;
 h=(h^(h>>vec4u(15u)))*0x846ca68bu;
 let c=vec4f((h^(h>>vec4u(16u)))>>vec4u(8u))/16777216.0;
 let row=c.xz+(c.yw-c.xz)*t.x;
 return row.x+(row.y-row.x)*t.y;
}}\n",
            ));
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
        let gives = if self.second.is_some() {
            writeln!(code, "struct {prefix}Two {{ first: vec3f, second: vec3f }}").unwrap();
            format!("{prefix}Two")
        } else {
            "vec3f".to_owned()
        };
        let data = if needs(|op| matches!(op, Op::Attribute)) {
            ", sample_data: vec3f"
        } else {
            ""
        };
        writeln!(
            code,
            "fn {prefix}evaluate(sample_point: vec3f{data}) -> {gives} {{"
        )
        .unwrap();
        let mut opened = vec![false; self.scopes.len()];
        self.emit_scope(&mut code, None, prefix, &mut opened);
        let mut output = self.symbol(self.root);
        if let Some(second) = self.second {
            output = format!("{gives}({output}, {})", self.symbol(second));
        }
        writeln!(code, "  return {output};\n}}").unwrap();
        code
    }

    /// The nodes of one scope in order, a `when`'s block where it is first needed.
    fn emit_scope(
        &self,
        code: &mut String,
        scope: Option<ScopeId>,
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
            } else if self.nodes[id].sample {
                match node.op {
                    Op::Point | Op::Attribute => continue,
                    Op::Literal(_) | Op::Input(..) => unreachable!(),
                    Op::When(s, _) => {
                        if !opened[s] {
                            opened[s] = true;
                            self.emit_when(code, s, prefix, opened);
                        }
                        continue;
                    }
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
                    Op::Noise => format!("{prefix}lattice_noise({},{})", arg(0), arg(1)),
                    Op::Lookup(name, count, _) => {
                        let args: Vec<String> = (0..count).map(arg).collect();
                        format!("{name}({})", args.join(", "))
                    }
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

    /// `var w = outside; if test { the scope; w = inside; }`; where the outside has work of its own that is done in an
    /// `else`, and the value set there.
    fn emit_when(&self, code: &mut String, scope: ScopeId, prefix: &str, opened: &mut Vec<bool>) {
        let whens: Vec<_> = self.when_nodes[scope]
            .iter()
            .copied()
            .filter(|&w| self.nodes[w].sample && self.slots[w].is_none())
            .collect();
        let outside = self.otherwise(scope);
        let lazy = !self.members[outside + 1].is_empty();
        for &w in &whens {
            let first = if lazy {
                "vec3f()".to_owned()
            } else {
                self.symbol(self.nodes[w].args[2])
            };
            writeln!(code, "  var {} = {first};", self.symbol(w)).unwrap();
        }
        writeln!(code, "  if {} {{", self.symbol(self.scopes[scope].test)).unwrap();
        self.emit_scope(code, Some(scope), prefix, opened);
        for &w in &whens {
            writeln!(
                code,
                "    {} = {};",
                self.symbol(w),
                self.symbol(self.nodes[w].args[1])
            )
            .unwrap();
        }
        if lazy {
            writeln!(code, "  }} else {{").unwrap();
            self.emit_scope(code, Some(outside), prefix, opened);
            for &w in &whens {
                let value = self.symbol(self.nodes[w].args[2]);
                writeln!(code, "    {} = {value};", self.symbol(w)).unwrap();
            }
        }
        writeln!(code, "  }}").unwrap();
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
