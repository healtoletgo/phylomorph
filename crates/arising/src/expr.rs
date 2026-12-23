use std::cell::{Cell, RefCell};
use std::panic::Location;
use std::sync::atomic::{AtomicUsize, Ordering};

static NEXT_ARENA: AtomicUsize = AtomicUsize::new(0);

pub(crate) type Id = usize;
pub(crate) type ScopeId = usize;
/// What a removed (unreachable) node's id is replaced by in a compiled plan.
pub(crate) const GONE: Id = usize::MAX;
const ESCAPED: &str = "sample escaped support scope";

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
    fn kind(self) -> &'static str {
        match self {
            Self::F(_) => "F",
            Self::V(_) => "V",
            Self::B(_) => "B",
        }
    }
}

/// What `when` carries: an F, a V, a B, or a tuple or array of them.
use sealed::Part;

pub trait Values: sealed::Sealed {}

/// The way a value is taken apart and put back is the crate's, not a caller's: only F, V, B and their tuples and arrays are `Values`.
mod sealed {
    use super::{Id, Value, B, F, V};

    /// One value of a `Values` bundle, with its handle.
    #[derive(Clone, Copy, Debug)]
    pub enum Part {
        F(F),
        V(V),
        B(B),
    }

    impl Part {
        pub(super) fn id(self) -> Id {
            match self {
                Self::F(x) => x.0,
                Self::V(x) => x.0,
                Self::B(x) => x.0,
            }
        }
        pub(super) fn arena(self) -> usize {
            match self {
                Self::F(x) => x.1,
                Self::V(x) => x.1,
                Self::B(x) => x.1,
            }
        }
        pub(super) fn zero(self) -> Value {
            match self {
                Self::F(_) => Value::F(0.),
                Self::V(_) => Value::V([0.; 3]),
                Self::B(_) => Value::B(false),
            }
        }
        pub(super) fn with(self, id: Id, arena: usize) -> Self {
            match self {
                Self::F(_) => Self::F(F(id, arena)),
                Self::V(_) => Self::V(V(id, arena)),
                Self::B(_) => Self::B(B(id, arena)),
            }
        }
    }

    pub trait Sealed: Sized {
        /// true for a lone F, V or B, which a plan returns as itself; a tuple or array is returned as a struct
        const BARE: bool = false;
        fn parts(&self, out: &mut Vec<Part>);
        fn build(parts: &mut std::vec::IntoIter<Part>) -> Self;
    }
}

macro_rules! single_value {
    ($type:ident) => {
        impl Values for $type {}
        impl sealed::Sealed for $type {
            const BARE: bool = true;
            fn parts(&self, out: &mut Vec<Part>) {
                out.push(Part::$type(*self));
            }
            fn build(parts: &mut std::vec::IntoIter<Part>) -> Self {
                match parts.next() {
                    Some(Part::$type(x)) => x,
                    other => panic!(
                        "Values::build: expected a {}, found {other:?}. Build a value from the parts `parts` gave, in order.",
                        stringify!($type)
                    ),
                }
            }
        }
    };
}
single_value!(F);
single_value!(V);
single_value!(B);

impl<T: Values, const N: usize> Values for [T; N] {}
impl<T: Values, const N: usize> sealed::Sealed for [T; N] {
    fn parts(&self, out: &mut Vec<Part>) {
        for item in self {
            item.parts(out);
        }
    }
    fn build(parts: &mut std::vec::IntoIter<Part>) -> Self {
        std::array::from_fn(|_| T::build(parts))
    }
}

macro_rules! tuple_values {
    ($($name:ident),+) => {
        impl<$($name: Values),+> Values for ($($name,)+) {}
        impl<$($name: Values),+> sealed::Sealed for ($($name,)+) {
            #[allow(non_snake_case)]
            fn parts(&self, out: &mut Vec<Part>) {
                let ($($name,)+) = self;
                $($name.parts(out);)+
            }
            fn build(parts: &mut std::vec::IntoIter<Part>) -> Self {
                ($($name::build(parts),)+)
            }
        }
    };
}
tuple_values!(A);
tuple_values!(A, B2);
tuple_values!(A, B2, C);
tuple_values!(A, B2, C, D);
tuple_values!(A, B2, C, D, E);
tuple_values!(A, B2, C, D, E, G);

#[derive(Clone, Copy, Debug)]
pub(crate) enum Op {
    Literal(Value),
    Input(usize, &'static str, Value),
    Point,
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
    /// One value of a `when`: its scope, and the kind of value (a zero of it).
    When(ScopeId, Value),
}

impl Op {
    pub(crate) fn initial_value(self) -> Value {
        match self {
            Self::Literal(value) | Self::Input(_, _, value) | Self::When(_, value) => value,
            Self::Point
            | Self::Attribute
            | Self::Vector
            | Self::Plus
            | Self::Minus
            | Self::Scale
            | Self::Norm
            | Self::Mix
            | Self::Lookup(_) => Value::V([0.; 3]),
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
    /// Depends on the pixel or attribute. Final after `compile`; at `push` it is a first guess, enough to check scopes.
    pub(crate) sample: bool,
    /// The scope the node was built in.
    pub(crate) scope: Option<ScopeId>,
    pub(crate) source: &'static Location<'static>,
}

impl Node {
    /// What the node reads.
    pub(crate) fn dependencies(&self) -> impl Iterator<Item = Id> + '_ {
        self.args[..self.count].iter().copied()
    }
}

/// A region of the program that runs only sometimes: a `when`'s inside.
#[derive(Clone, Debug)]
pub(crate) struct Scope {
    pub(crate) parent: Option<ScopeId>,
    /// the `when`'s test
    pub(crate) test: Id,
}

pub struct Arena {
    id: usize,
    nodes: RefCell<Vec<Node>>,
    scopes: RefCell<Vec<Scope>>,
    current: Cell<Option<ScopeId>>,
}

impl Default for Arena {
    fn default() -> Self {
        Self {
            id: NEXT_ARENA.fetch_add(1, Ordering::Relaxed),
            nodes: RefCell::default(),
            scopes: RefCell::default(),
            current: Cell::new(None),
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

    /// Whether `target` is `from` or one of its parents (`None` is the whole picture, the parent of all).
    fn encloses(scopes: &[Scope], target: Option<ScopeId>, from: Option<ScopeId>) -> bool {
        let Some(target) = target else { return true };
        let mut at = from;
        while let Some(s) = at {
            if s == target {
                return true;
            }
            at = scopes[s].parent;
        }
        false
    }

    /// A value built inside a scope can be read only inside it. The values that are the same everywhere (neither
    /// sample) belong to no scope.
    #[track_caller]
    fn see(&self, id: Id) {
        let nodes = self.nodes.borrow();
        let node = &nodes[id];
        if !node.sample {
            return;
        }
        let scopes = self.scopes.borrow();
        if let Some(scope) = node.scope {
            assert!(
                Self::encloses(&scopes, Some(scope), self.current.get()),
                "{ESCAPED}"
            );
        }
    }

    #[track_caller]
    fn push(&self, op: Op, deps: &[Id]) -> Id {
        for &dep in deps {
            self.see(dep);
        }
        self.push_raw(op, deps)
    }

    /// Add a node.
    #[track_caller]
    fn push_raw(&self, mut op: Op, deps: &[Id]) -> Id {
        let mut nodes = self.nodes.borrow_mut();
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
        let sample = matches!(op, Op::Point | Op::Attribute)
            || args[..count].iter().any(|&id| nodes[id].sample);
        let id = nodes.len();
        nodes.push(Node {
            op,
            args,
            count,
            sample,
            scope: self.current.get(),
            source: Location::caller(),
        });
        id
    }

    fn new_scope(&self, test: Id) -> ScopeId {
        let mut scopes = self.scopes.borrow_mut();
        scopes.push(Scope {
            parent: self.current.get(),
            test,
        });
        scopes.len() - 1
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
    pub fn point(&self) -> V {
        V(self.push(Op::Point, &[]), self.id)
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

    /// Evaluate `inside` only where `test` is true; elsewhere the value is `outside`. A scope may hold another `when`.
    /// A node built inside is readable only inside; only the returned value leaves.
    #[track_caller]
    pub fn when<S: Values>(&self, test: B, outside: S, inside: impl FnOnce() -> S) -> S {
        self.check(test.1);
        self.see(test.0);
        let mut out = Vec::new();
        outside.parts(&mut out);
        for part in &out {
            self.check(part.arena());
            self.see(part.id());
        }
        let parent = self.current.get();
        let scope = self.new_scope(test.0);
        self.current.set(Some(scope));
        let inner = inside();
        let mut ins = Vec::new();
        inner.parts(&mut ins);
        assert_eq!(
            ins.len(),
            out.len(),
            "when: the inside returned {} values but the outside has {}. Return the same shape from both.",
            ins.len(),
            out.len()
        );
        for (k, (i, o)) in ins.iter().zip(&out).enumerate() {
            self.check(i.arena());
            assert_eq!(
                i.zero().kind(),
                o.zero().kind(),
                "when: part {k} is a {} inside but a {} outside. Return the same kinds from both.",
                i.zero().kind(),
                o.zero().kind()
            );
            self.see(i.id());
        }
        self.current.set(parent);
        let made: Vec<Part> = ins
            .iter()
            .zip(&out)
            .map(|(i, o)| {
                let id = self.push_raw(Op::When(scope, o.zero()), &[test.0, i.id(), o.id()]);
                o.with(id, self.id)
            })
            .collect();
        S::build(&mut made.into_iter())
    }

    /// Lower a value to a plan: a V as a vec3f, an F as an f32, a B as a bool, and a tuple or array as a struct with one
    /// field per part (`p0`, `p1`, ...), in order.
    #[track_caller]
    pub fn compile<S: Values>(&self, root: S) -> Plan {
        let mut parts = Vec::new();
        root.parts(&mut parts);
        assert!(
            !parts.is_empty(),
            "compile: the value has no parts. Give an F, a V, a B, or a tuple or array of them."
        );
        for part in &parts {
            self.check(part.arena());
        }
        let roots: Vec<Id> = parts.iter().map(|part| part.id()).collect();
        let kinds: Vec<Value> = parts.iter().map(|part| part.zero()).collect();
        let nodes = self.nodes.borrow();
        let scopes = self.scopes.borrow();
        for &id in &roots {
            let root_node = &nodes[id];
            assert!(!root_node.sample || root_node.scope.is_none(), "{ESCAPED}");
        }
        let mut reachable = vec![false; nodes.len()];
        let mut pending = roots.clone();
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
        let remap = |id: Id| {
            if id != GONE && reachable[id] {
                indices[id]
            } else {
                GONE
            }
        };
        let program: Vec<_> = original_ids
            .iter()
            .map(|&id| {
                let mut node = nodes[id].clone();
                for dep in &mut node.args[..node.count] {
                    *dep = indices[*dep];
                }
                node
            })
            .collect();
        let mut plan = Plan {
            arena: self.id,
            roots: roots.iter().map(|&id| indices[id]).collect(),
            kinds,
            names: Vec::new(),
            bare: S::BARE,
            eliminated: nodes.len() - program.len(),
            changed: vec![false; program.len()],
            values: program.iter().map(|node| node.op.initial_value()).collect(),
            nodes: program,
            original_ids,
            slots: Vec::new(),
            uniforms: Vec::new(),
            initialized: false,
            frame_evaluations: 0,
            sample_ops: 0,
            scopes: scopes
                .iter()
                .map(|s| Scope {
                    parent: s.parent,
                    test: remap(s.test),
                })
                .collect(),
            home: Vec::new(),
            emitted: Vec::new(),
            members: Vec::new(),
            when_nodes: Vec::new(),
            first_when: Vec::new(),
        };
        plan.analyze();
        plan
    }
}

pub struct Plan {
    pub(crate) arena: usize,
    pub(crate) nodes: Vec<Node>,
    /// the plan's result: one node per part, and the kind of each
    pub(crate) roots: Vec<Id>,
    pub(crate) kinds: Vec<Value>,
    /// the names of the parts, for the WGSL struct (empty: p0, p1, ...)
    pub(crate) names: Vec<&'static str>,
    /// the result is one F, V or B, not a tuple or array
    pub(crate) bare: bool,
    pub(crate) original_ids: Vec<Id>,
    pub(crate) values: Vec<Value>,
    pub(crate) slots: Vec<Option<usize>>,
    pub(crate) uniforms: Vec<f32>,
    pub(crate) initialized: bool,
    pub(crate) changed: Vec<bool>,
    pub(crate) frame_evaluations: u32,
    pub(crate) scopes: Vec<Scope>,
    /// the innermost scope each node is worked out in: its scope, or an outer one when it is the same in every step
    pub(crate) home: Vec<Option<ScopeId>>,
    /// the node goes into the graphics chip's program (a pixel's, or inside a loop the pixels differ in)
    pub(crate) emitted: Vec<bool>,
    /// the nodes homed in each scope, in order: index 0 is the whole picture, then scope `s` at `s + 1`
    pub(crate) members: Vec<Vec<Id>>,
    /// the `When` nodes of each scope
    pub(crate) when_nodes: Vec<Vec<Id>>,
    /// the `When` that runs each scope's block
    pub(crate) first_when: Vec<Id>,
    eliminated: usize,
    sample_ops: usize,
}

impl Plan {
    pub fn uniforms(&self) -> &[f32] {
        &self.uniforms
    }
    /// Name the parts of a tuple result: the lowered WGSL struct has these fields instead of p0, p1, ...
    pub fn named(mut self, names: &[&'static str]) -> Self {
        assert_eq!(names.len(), self.kinds.len(), "named: a name for each part");
        self.names = names.to_vec();
        self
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

    /// Work out, once the graph is whole: which nodes depend on the pixel, the scope each is worked out in, and the
    /// values the program reads from the frame.
    fn analyze(&mut self) {
        let count = self.nodes.len();
        for id in 0..count {
            let node = &self.nodes[id];
            let sample = matches!(node.op, Op::Point | Op::Attribute)
                || node.dependencies().any(|d| self.nodes[d].sample);
            self.nodes[id].sample = sample;
        }

        let scopes = &self.scopes;
        let deeper = |a: Option<ScopeId>, b: Option<ScopeId>, at: &Node| {
            match (a, b) {
            (None, x) | (x, None) => x,
            (Some(x), Some(y)) if Arena::encloses(scopes, Some(x), Some(y)) => Some(y),
            (Some(x), Some(y)) if Arena::encloses(scopes, Some(y), Some(x)) => Some(x),
            (Some(x), Some(y)) => panic!(
                "{ESCAPED} (at {}): a value built inside scope {x} met a value built inside scope {y}",
                at.source
            ),
        }
        };
        let mut home: Vec<Option<ScopeId>> = vec![None; count];
        #[allow(clippy::needless_range_loop)]
        for id in 0..count {
            let node = &self.nodes[id];
            let mut h = match node.op {
                Op::When(..) => deeper(home[node.args[0]], home[node.args[2]], node),
                _ => node
                    .dependencies()
                    .fold(None, |h, d| deeper(h, home[d], node)),
            };
            h = if node.sample || h.is_some() {
                deeper(h, node.scope, node)
            } else {
                None
            };
            if let Some(s) = h {
                assert!(
                    Arena::encloses(scopes, Some(s), node.scope),
                    "{ESCAPED} (at {})",
                    node.source
                );
            }
            home[id] = h;
        }
        self.emitted = self.nodes.iter().map(|node| node.sample).collect();
        self.members = vec![Vec::new(); self.scopes.len() + 1];
        self.when_nodes = vec![Vec::new(); self.scopes.len()];
        #[allow(clippy::needless_range_loop)]
        for id in 0..count {
            self.members[home[id].map_or(0, |s| s + 1)].push(id);
            if let Op::When(s, _) = self.nodes[id].op {
                self.when_nodes[s].push(id);
            }
        }
        self.first_when = self
            .when_nodes
            .iter()
            .map(|ids| {
                ids.iter()
                    .copied()
                    .find(|&id| self.emitted[id])
                    .or(ids.first().copied())
                    .unwrap_or(GONE)
            })
            .collect();
        self.home = home;

        let mut boundaries = vec![false; count];
        for (id, node) in self.nodes.iter().enumerate() {
            if self.emitted[id] && !matches!(node.op, Op::Point | Op::Attribute) {
                self.sample_ops += 1;
                for dep in node.dependencies() {
                    boundaries[dep] |= !self.emitted[dep];
                }
            }
        }
        for &root in &self.roots {
            boundaries[root] |= !self.emitted[root];
        }
        let mut next_slot = 0;
        self.slots = boundaries
            .iter()
            .zip(&self.nodes)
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
        for (id, slot) in self.slots.iter().enumerate() {
            assert!(slot.is_none() || self.home[id].is_none(), "{ESCAPED}");
        }
        self.uniforms = vec![0.; 4 * next_slot.max(1)];
    }

    /// Whether a `when` around the node is false now, so the node is skipped.
    pub(crate) fn skipped(&self, id: Id) -> bool {
        let mut at = self.home[id];
        while let Some(s) = at {
            if matches!(self.values[self.scopes[s].test], Value::B(false)) {
                return true;
            }
            at = self.scopes[s].parent;
        }
        false
    }
}

#[cfg(test)]
mod support_tests {
    use super::*;

    #[test]
    #[should_panic(expected = "sample escaped support scope")]
    fn guarded_local_cannot_escape() {
        let a = Arena::default();
        let p = a.point();
        let mut local = p;
        a.when(a.b(false), p, || {
            local = a.plus(p, p);
            local
        });
        a.compile(local);
    }

    #[test]
    fn scopes_nest_and_a_when_carries_any_values() {
        let a = Arena::default();
        let p = a.point();
        let x = a.x(p);
        let (f, v, b) = a.when(
            a.less(a.f(0.), x),
            (a.f(1.), a.v([1., 2., 3.]), a.b(false)),
            || {
                a.when(
                    a.less(a.f(5.), x),
                    (a.f(2.), a.v([4., 5., 6.]), a.b(false)),
                    || (a.mul(x, x), a.scale(p, x), a.less(x, a.f(100.))),
                )
            },
        );
        let root = a.plus(
            a.scale(v, f),
            a.vec(a.select(b, a.f(10.), a.f(20.)), a.f(0.), a.f(0.)),
        );
        let plan = a.compile(root);
        // outside both: the first value; between: the inner outside; past 5: the product
        assert_eq!(plan.sample([-1., 0., 0.]), [1. + 20., 2., 3.]);
        assert_eq!(plan.sample([3., 0., 0.]), [4. * 2. + 20., 5. * 2., 6. * 2.]);
        assert_eq!(plan.sample([6., 0., 0.]), [6. * 6. * 36. + 10., 0., 0.]);
        let shader = plan.wgsl();
        assert_eq!(shader.matches("  if ").count(), 2, "{shader}");
    }

    #[test]
    fn compile_takes_an_f_a_b_or_a_tuple() {
        let a = Arena::default();
        let x = a.x(a.point());
        // a lone F lowers as f32, and a lone B as bool
        let lone = a.compile(a.mul(x, a.f(3.)));
        let shader = lone.function();
        assert!(
            shader.contains("fn evaluate(sample_point: vec3f) -> f32 {"),
            "{shader}"
        );
        assert!(matches!(lone.sample_parts([2., 0., 0.])[..], [Value::F(v)] if v == 6.));
        let flag = a.compile(a.less(x, a.f(1.)));
        assert!(flag.function().contains("-> bool {"));
        assert!(matches!(
            flag.sample_parts([2., 0., 0.])[..],
            [Value::B(false)]
        ));
        // a tuple lowers as a struct, one field per part, and the CPU returns the parts in the same order
        let both = a.compile((x, a.scale(a.point(), a.f(2.)), a.less(x, a.f(1.))));
        let shader = both.function();
        assert!(
            shader.contains("struct Result { p0: f32, p1: vec3f, p2: bool }"),
            "{shader}"
        );
        assert!(
            shader.contains("-> Result {") && shader.contains("return Result("),
            "{shader}"
        );
        let parts = both.sample_parts([2., 4., 6.]);
        assert!(
            matches!(parts[..], [Value::F(f), Value::V(v), Value::B(false)] if f == 2. && v == [4., 8., 12.])
        );
        // the same plan as a V compiles unchanged: the one vec3f it always had
        let single = a.compile(a.point());
        assert!(single.function().contains("-> vec3f {"));
        assert_eq!(single.sample([1., 2., 3.]), [1., 2., 0.]);
    }

    #[test]
    #[should_panic(expected = "compile: the value has no parts")]
    fn compile_needs_a_part() {
        let a = Arena::default();
        a.compile([] as [F; 0]);
    }
}
