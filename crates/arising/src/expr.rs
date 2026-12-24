use std::cell::{Cell, RefCell};
use std::panic::Location;
use std::sync::atomic::{AtomicUsize, Ordering};

static NEXT_ARENA: AtomicUsize = AtomicUsize::new(0);

pub(crate) type Id = usize;
pub(crate) type ScopeId = usize;
/// A hand-written function's CPU side: up to three vectors in (zero where it takes fewer), one out.
pub(crate) type Read = fn([[f32; 3]; 3]) -> [f32; 3];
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
}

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
    /// A function written by hand: its WGSL name, how many vectors it takes, and the same on the CPU.
    Lookup(&'static str, usize, Read),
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
            | Self::Lookup(..) => Value::V([0.; 3]),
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

    /// `name(at)` in the WGSL, `read(at)` on the CPU. `image` is the retained field (lower.rs writes it); the stage that
    /// holds the code declares any other.
    pub(crate) fn lookup(&self, name: &'static str, at: &[V], read: Read) -> V {
        let args: Vec<Id> = at
            .iter()
            .map(|v| {
                self.check(v.1);
                v.0
            })
            .collect();
        V(
            self.push(Op::Lookup(name, args.len(), read), &args),
            self.id,
        )
    }

    /// Evaluate `inside` only where `test` is true; elsewhere the value is `outside`. A scope may hold another `when`.
    /// A node built inside is readable only inside; only the returned value leaves.
    #[track_caller]
    pub fn when(&self, test: B, outside: V, inside: impl FnOnce() -> V) -> V {
        self.check(test.1);
        self.check(outside.1);
        self.see(test.0);
        self.see(outside.0);
        let parent = self.current.get();
        let scope = self.new_scope(test.0);
        self.current.set(Some(scope));
        let inner = inside();
        self.check(inner.1);
        self.see(inner.0);
        self.current.set(parent);
        V(
            self.push_raw(
                Op::When(scope, Value::V([0.; 3])),
                &[test.0, inner.0, outside.0],
            ),
            self.id,
        )
    }

    /// Lower a V to a plan: one vec3f.
    #[track_caller]
    pub fn compile(&self, root: V) -> Plan {
        self.check(root.1);
        let root = root.0;
        let nodes = self.nodes.borrow();
        let scopes = self.scopes.borrow();
        let root_node = &nodes[root];
        assert!(!root_node.sample || root_node.scope.is_none(), "{ESCAPED}");
        let mut reachable = vec![false; nodes.len()];
        let mut pending = vec![root];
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
            root: indices[root],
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
    /// the plan's result: one V
    pub(crate) root: Id,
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
                    .find(|&id| self.nodes[id].sample)
                    .or(ids.first().copied())
                    .unwrap_or(GONE)
            })
            .collect();
        self.home = home;

        let mut boundaries = vec![false; count];
        for (id, node) in self.nodes.iter().enumerate() {
            if self.nodes[id].sample && !matches!(node.op, Op::Point | Op::Attribute) {
                self.sample_ops += 1;
                for dep in node.dependencies() {
                    boundaries[dep] |= !self.nodes[dep].sample;
                }
            }
        }
        boundaries[self.root] |= !self.nodes[self.root].sample;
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
        a.when(a.less(a.f(1.), a.f(0.)), p, || {
            local = a.plus(p, p);
            local
        });
        a.compile(local);
    }

    #[test]
    fn scopes_nest() {
        let a = Arena::default();
        let p = a.point();
        let x = a.x(p);
        let plan = a.compile(a.when(a.less(a.f(0.), x), a.v([1., 2., 3.]), || {
            a.when(a.less(a.f(5.), x), a.v([4., 5., 6.]), || a.scale(p, x))
        }));
        // outside both: the first value; between: the inner outside; past 5: the product
        assert_eq!(plan.sample([-1., 0., 0.]), [1., 2., 3.]);
        assert_eq!(plan.sample([3., 0., 0.]), [4., 5., 6.]);
        assert_eq!(plan.sample([6., 0., 0.]), [6. * 6., 0., 0.]);
        let shader = plan.wgsl();
        assert_eq!(shader.matches("  if ").count(), 2, "{shader}");
    }
}
