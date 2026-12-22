use std::cell::RefCell;
use std::panic::Location;
use std::sync::atomic::{AtomicUsize, Ordering};

static NEXT_ARENA: AtomicUsize = AtomicUsize::new(0);

pub(crate) type Id = usize;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct F(pub(crate) Id, pub(crate) usize);
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct V(pub(crate) Id, pub(crate) usize);
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct B(Id, usize);

#[derive(Clone, Copy, Debug)]
pub(crate) enum Value {
    F(f32),
    V([f32; 3]),
    B(bool),
}

impl Value {
    pub(crate) fn slot(self) -> [f32; 4] {
        match self {
            Self::F(x) => [x, 0., 0., 0.],
            Self::V([x, y, z]) => [x, y, z, 0.],
            Self::B(x) => [u8::from(x) as f32, 0., 0., 0.],
        }
    }
}

#[derive(Clone, Copy, Debug)]
pub(crate) enum Op {
    Literal(Value),
    Input(usize, &'static str, Value),
    Pixel,
    Attribute,
    Component(usize),
    Vector,
    Add,
    Sub,
    Mul,
    Div,
    Plus,
    Minus,
    Scale,
    Dot,
    Norm,
    Clamp,
    Smooth,
    Mix,
    Abs,
    Exp,
    Sqrt,
    Asin,
    Acos,
    Atan2,
    Sin,
    Pow,
    Floor,
    Hash,
    Lookup(fn([f32; 3]) -> [f32; 3]),
    Less,
    Select,
    When,
}

impl Op {
    pub(crate) fn initial_value(self) -> Value {
        match self {
            Self::Literal(value) | Self::Input(_, _, value) => value,
            Self::Pixel
            | Self::Attribute
            | Self::Vector
            | Self::Plus
            | Self::Minus
            | Self::Scale
            | Self::Norm
            | Self::Mix
            | Self::Lookup(_)
            | Self::When => Value::V([0.; 3]),
            Self::Less => Value::B(false),
            _ => Value::F(0.),
        }
    }
}

#[derive(Clone, Debug)]
pub(crate) struct Node {
    pub(crate) op: Op,
    pub(crate) args: [Id; 3],
    pub(crate) count: usize,
    pub(crate) sample: bool,
    pub(crate) guard: Option<Id>,
    pub(crate) source: &'static Location<'static>,
}

impl Node {
    pub(crate) fn dependencies(&self) -> &[Id] {
        &self.args[..self.count]
    }
}

pub struct Arena {
    id: usize,
    nodes: RefCell<Vec<Node>>,
}

impl Default for Arena {
    fn default() -> Self {
        Self {
            id: NEXT_ARENA.fetch_add(1, Ordering::Relaxed),
            nodes: RefCell::default(),
        }
    }
}

macro_rules! operations {
    ($($name:ident($($arg:ident: $arg_type:ident),+) -> $result:ident = $op:expr;)*) => {
        $(
            #[track_caller]
            pub fn $name(&self, $($arg: $arg_type),+) -> $result {
                $(self.check($arg.1);)+
                $result(self.push($op, &[$($arg.0),+]), self.id)
            }
        )*
    };
}

impl Arena {
    #[track_caller]
    fn check(&self, arena: usize) {
        assert_eq!(arena, self.id, "expression belongs to a different arena");
    }

    #[track_caller]
    fn push(&self, mut op: Op, deps: &[Id]) -> Id {
        let mut nodes = self.nodes.borrow_mut();
        // Guards are assigned when the closure returns. Later consumers must
        // use the conditional result, never a local from its true branch.
        assert!(
            deps.iter().all(|&id| nodes[id].guard.is_none()),
            "sample escaped support scope"
        );
        let mut count = deps.len();
        let mut args = [0; 3];
        args[..count].copy_from_slice(deps);
        if count > 0
            && deps
                .iter()
                .all(|&id| matches!(nodes[id].op, Op::Literal(_)))
        {
            op = Op::Literal(crate::scalar::eval(op, |i| match nodes[args[i]].op {
                Op::Literal(value) => value,
                _ => unreachable!(),
            }));
            count = 0;
        }
        let sample = matches!(op, Op::Pixel | Op::Attribute)
            || args[..count].iter().any(|&id| nodes[id].sample);
        let id = nodes.len();
        nodes.push(Node {
            op,
            args,
            count,
            sample,
            guard: None,
            source: Location::caller(),
        });
        id
    }

    #[track_caller]
    pub fn input(&self, index: usize, label: &'static str) -> F {
        F(
            self.push(Op::Input(index, label, Value::F(0.)), &[]),
            self.id,
        )
    }

    #[track_caller]
    pub fn input3(&self, index: usize, label: &'static str) -> V {
        V(
            self.push(Op::Input(index, label, Value::V([0.; 3])), &[]),
            self.id,
        )
    }

    #[track_caller]
    pub fn input_bool(&self, index: usize, label: &'static str) -> B {
        B(
            self.push(Op::Input(index, label, Value::B(false)), &[]),
            self.id,
        )
    }

    #[track_caller]
    pub(crate) fn attribute(&self) -> V {
        V(self.push(Op::Attribute, &[]), self.id)
    }
    #[track_caller]
    pub fn pixel(&self) -> V {
        V(self.push(Op::Pixel, &[]), self.id)
    }

    #[track_caller]
    pub fn f(&self, x: f32) -> F {
        F(self.push(Op::Literal(Value::F(x)), &[]), self.id)
    }

    #[track_caller]
    pub fn v(&self, x: [f32; 3]) -> V {
        V(self.push(Op::Literal(Value::V(x)), &[]), self.id)
    }

    #[track_caller]
    pub fn b(&self, x: bool) -> B {
        B(self.push(Op::Literal(Value::B(x)), &[]), self.id)
    }

    operations! {
        x(v: V) -> F = Op::Component(0);
        y(v: V) -> F = Op::Component(1);
        z(v: V) -> F = Op::Component(2);
        vec(x: F, y: F, z: F) -> V = Op::Vector;
        add(a: F, b: F) -> F = Op::Add;
        sub(a: F, b: F) -> F = Op::Sub;
        mul(a: F, b: F) -> F = Op::Mul;
        div(a: F, b: F) -> F = Op::Div;
        plus(a: V, b: V) -> V = Op::Plus;
        minus(a: V, b: V) -> V = Op::Minus;
        scale(a: V, b: F) -> V = Op::Scale;
        dot(a: V, b: V) -> F = Op::Dot;
        norm(a: V) -> V = Op::Norm;
        clamp(x: F, lo: F, hi: F) -> F = Op::Clamp;
        smooth(lo: F, hi: F, x: F) -> F = Op::Smooth;
        mix(a: V, b: V, t: F) -> V = Op::Mix;
        abs(a: F) -> F = Op::Abs;
        exp(a: F) -> F = Op::Exp;
        asin(a: F) -> F = Op::Asin;
        acos(a: F) -> F = Op::Acos;
        sin(a: F) -> F = Op::Sin;
        pow(a:F,b:F) -> F = Op::Pow;
        atan2(y:F,x:F) -> F = Op::Atan2;
        floor(a:F) -> F = Op::Floor;
        hash(x:F,y:F) -> F = Op::Hash;
        sqrt(a: F) -> F = Op::Sqrt;
        less(a: F, b: F) -> B = Op::Less;
        select(test: B, yes: F, no: F) -> F = Op::Select;
    }

    pub(crate) fn lookup(&self, uv: V, read: fn([f32; 3]) -> [f32; 3]) -> V {
        self.check(uv.1);
        V(self.push(Op::Lookup(read), &[uv.0]), self.id)
    }

    /// Evaluate a sample expression only where its support test passes.
    pub(crate) fn when(&self, test: B, outside: V, inside: impl FnOnce() -> V) -> V {
        self.check(test.1);
        self.check(outside.1);
        let start = self.nodes.borrow().len();
        let inside = inside();
        self.check(inside.1);
        let end = self.nodes.borrow().len();
        assert!(
            !self.nodes.borrow()[start..end]
                .iter()
                .any(|n| matches!(n.op, Op::When)),
            "sample support scopes cannot nest"
        );
        let result = self.push(Op::When, &[test.0, inside.0, outside.0]);
        for node in &mut self.nodes.borrow_mut()[start..end] {
            if node.sample {
                assert!(node.guard.is_none(), "sample support scopes cannot nest");
                node.guard = Some(result);
            }
        }
        V(result, self.id)
    }

    #[track_caller]
    pub fn compile(&self, root: V) -> Plan {
        self.check(root.1);
        let nodes = self.nodes.borrow();
        assert!(
            nodes[root.0].guard.is_none(),
            "sample escaped support scope"
        );
        let mut reachable = vec![false; nodes.len()];
        let mut pending = vec![root.0];
        while let Some(id) = pending.pop() {
            if !reachable[id] {
                reachable[id] = true;
                pending.extend(nodes[id].dependencies());
            }
        }
        let original_ids: Vec<_> = (0..nodes.len()).filter(|&id| reachable[id]).collect();
        let mut indices = vec![0; nodes.len()];
        for (index, &id) in original_ids.iter().enumerate() {
            indices[id] = index;
        }
        let program: Vec<_> = original_ids
            .iter()
            .map(|&id| {
                let mut node = nodes[id].clone();
                for dep in &mut node.args[..node.count] {
                    *dep = indices[*dep];
                }
                node.guard = node.guard.map(|guard| indices[guard]);
                node
            })
            .collect();
        let mut boundaries = vec![false; program.len()];
        let mut sample_ops = 0;
        for node in &program {
            if node.sample {
                sample_ops += usize::from(!matches!(node.op, Op::Pixel | Op::Attribute));
                for &dep in node.dependencies() {
                    boundaries[dep] = !program[dep].sample;
                }
            }
        }
        boundaries[indices[root.0]] = !program[indices[root.0]].sample;
        let mut next_slot = 0;
        let slots = boundaries
            .iter()
            .zip(&program)
            .map(|(&boundary, node)| {
                if boundary && !matches!(node.op, Op::Literal(_)) {
                    let slot = next_slot;
                    next_slot += 1;
                    Some(slot)
                } else {
                    None
                }
            })
            .collect();
        let values = program.iter().map(|node| node.op.initial_value()).collect();
        Plan {
            arena: self.id,
            root: indices[root.0],
            eliminated: nodes.len() - program.len(),
            changed: vec![false; program.len()],
            nodes: program,
            original_ids,
            values,
            slots,
            uniforms: vec![0.; 4 * next_slot.max(1)],
            initialized: false,
            frame_evaluations: 0,
            sample_ops,
        }
    }
}

pub struct Plan {
    pub(crate) arena: usize,
    pub(crate) nodes: Vec<Node>,
    pub(crate) root: Id,
    pub(crate) original_ids: Vec<Id>,
    pub(crate) values: Vec<Value>,
    pub(crate) slots: Vec<Option<usize>>,
    pub(crate) uniforms: Vec<f32>,
    pub(crate) initialized: bool,
    pub(crate) changed: Vec<bool>,
    pub(crate) frame_evaluations: u32,
    eliminated: usize,
    sample_ops: usize,
}

impl Plan {
    pub fn uniforms(&self) -> &[f32] {
        &self.uniforms
    }

    /// Reachable nodes, eliminated nodes, cumulative frame arithmetic, and emitted sample arithmetic.
    pub fn stats(&self) -> Vec<u32> {
        vec![
            self.nodes.len() as u32,
            self.eliminated as u32,
            self.frame_evaluations,
            self.sample_ops as u32,
        ]
    }
}

#[cfg(test)]
mod support_tests {
    use super::*;

    #[test]
    #[should_panic(expected = "sample escaped support scope")]
    fn guarded_local_cannot_escape() {
        let a = Arena::default();
        let p = a.pixel();
        let mut local = p;
        a.when(a.b(false), p, || {
            local = a.plus(p, p);
            local
        });
        a.compile(local);
    }
    #[test]
    #[should_panic(expected = "sample support scopes cannot nest")]
    fn nested_support_is_rejected() {
        let a = Arena::default();
        let p = a.pixel();
        a.when(a.b(true), p, || a.when(a.b(false), p, || a.plus(p, p)));
    }
}
