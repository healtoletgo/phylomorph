use std::cell::{Cell, RefCell};
use std::panic::Location;
use std::sync::atomic::{AtomicUsize, Ordering};

static NEXT_ARENA: AtomicUsize = AtomicUsize::new(0);

pub(crate) type Id = usize;
pub(crate) type ScopeId = usize;
/// What a removed (unreachable) node's id is replaced by in a compiled plan.
pub(crate) const GONE: Id = usize::MAX;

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

/// What `when` and `fold` carry: an F, a V, a B, or a tuple or array of them. It is the one trait both forms share.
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
    /// A fold's step index, as an F.
    Index(usize),
    /// The fold's state part `k`, as the step sees it.
    State(usize, Value),
    /// The fold itself: the loop. It holds no value; its `Final`s do.
    Fold(usize),
    /// The fold's final state part `k`.
    Final(usize, usize, Value),
    /// The fold's final `done`: true when the loop finished before its limit.
    Done(usize),
}

impl Op {
    pub(crate) fn initial_value(self) -> Value {
        match self {
            Self::Literal(value)
            | Self::Input(_, _, value)
            | Self::When(_, value)
            | Self::State(_, value)
            | Self::Final(_, _, value) => value,
            Self::Done(_) => Value::B(false),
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
    /// Depends on a fold's step index or state.
    pub(crate) looped: bool,
    /// The scope the node was built in.
    pub(crate) scope: Option<ScopeId>,
    pub(crate) source: &'static Location<'static>,
}

impl Node {
    /// What the node reads. A fold node reads what its `FoldInfo` lists (the one table of it), and nothing else does.
    pub(crate) fn dependencies<'a>(
        &'a self,
        folds: &'a [FoldInfo],
    ) -> impl Iterator<Item = Id> + 'a {
        let fold = match self.op {
            Op::Fold(f) => Some(&folds[f]),
            _ => None,
        };
        self.args[..self.count]
            .iter()
            .chain(fold.into_iter().flat_map(|f| {
                f.initial
                    .iter()
                    .chain(&f.next)
                    .chain(std::iter::once(&f.done))
                    .chain(&f.states)
                    .chain(std::iter::once(&f.index))
            }))
            .copied()
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum ScopeKind {
    When,
    Fold(usize),
}

/// A region of the program that runs only sometimes (a `when`'s inside) or repeatedly (a fold's step).
#[derive(Clone, Debug)]
pub(crate) struct Scope {
    pub(crate) kind: ScopeKind,
    pub(crate) parent: Option<ScopeId>,
    /// the `when`'s test (`GONE` for a fold)
    pub(crate) test: Id,
}

/// Where a value is worked out: once a picture (and read as an input), once a step of a loop, or at every pixel.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Level {
    Whole,
    Loop,
    Pixel,
}

#[derive(Clone, Debug)]
pub(crate) struct FoldInfo {
    pub(crate) limit: u32,
    pub(crate) scope: ScopeId,
    pub(crate) node: Id,
    pub(crate) index: Id,
    pub(crate) states: Vec<Id>,
    pub(crate) initial: Vec<Id>,
    pub(crate) next: Vec<Id>,
    pub(crate) done: Id,
    /// the states' finals, then `done`'s
    pub(crate) finals: Vec<Id>,
    /// set by `compile`: some pixel can take a different number of steps or end in a different state
    pub(crate) varying: bool,
    /// set by `compile`: what the loop reads from outside its step
    pub(crate) outer: Vec<Id>,
}

pub struct Arena {
    id: usize,
    nodes: RefCell<Vec<Node>>,
    scopes: RefCell<Vec<Scope>>,
    folds: RefCell<Vec<FoldInfo>>,
    current: Cell<Option<ScopeId>>,
}

impl Default for Arena {
    fn default() -> Self {
        Self {
            id: NEXT_ARENA.fetch_add(1, Ordering::Relaxed),
            nodes: RefCell::default(),
            scopes: RefCell::default(),
            folds: RefCell::default(),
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

    pub(crate) fn escape_message(scopes: &[Scope], scope: ScopeId) -> &'static str {
        match scopes[scope].kind {
            ScopeKind::When => "sample escaped support scope",
            ScopeKind::Fold(_) => {
                "fold step node escaped its step: only a fold's result leaves the loop, so carry the value in its state"
            }
        }
    }

    /// A value built inside a scope can be read only inside it. The values that are the same everywhere (neither
    /// sample nor looped) belong to no scope.
    #[track_caller]
    fn see(&self, id: Id) {
        let nodes = self.nodes.borrow();
        let node = &nodes[id];
        if !(node.sample || node.looped) {
            return;
        }
        let scopes = self.scopes.borrow();
        if let Some(scope) = node.scope {
            assert!(
                Self::encloses(&scopes, Some(scope), self.current.get()),
                "{}",
                Self::escape_message(&scopes, scope)
            );
        }
    }

    #[track_caller]
    fn push(&self, op: Op, deps: &[Id]) -> Id {
        for &dep in deps {
            self.see(dep);
        }
        self.push_raw(op, deps, None)
    }

    /// Add a node. `flags` gives (sample, looped) when they are not simply what the dependencies say.
    #[track_caller]
    fn push_raw(&self, mut op: Op, deps: &[Id], flags: Option<(bool, bool)>) -> Id {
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
        let (sample, looped) = flags.unwrap_or_else(|| {
            (
                matches!(op, Op::Point | Op::Attribute)
                    || args[..count].iter().any(|&id| nodes[id].sample),
                args[..count].iter().any(|&id| nodes[id].looped),
            )
        });
        let id = nodes.len();
        nodes.push(Node {
            op,
            args,
            count,
            sample,
            looped,
            scope: self.current.get(),
            source: Location::caller(),
        });
        id
    }

    fn new_scope(&self, kind: ScopeKind, test: Id) -> ScopeId {
        let mut scopes = self.scopes.borrow_mut();
        scopes.push(Scope {
            kind,
            parent: self.current.get(),
            test,
        });
        scopes.len() - 1
    }

    fn flags(&self, id: Id) -> (bool, bool) {
        let nodes = self.nodes.borrow();
        (nodes[id].sample, nodes[id].looped)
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

    /// Evaluate `inside` only where `test` is true; elsewhere the value is `outside`. A scope may hold another `when`
    /// or a `fold`. A node built inside is readable only inside; only the returned value leaves.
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
        let scope = self.new_scope(ScopeKind::When, test.0);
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
                let (is, il) = self.flags(i.id());
                let (os, ol) = self.flags(o.id());
                let (ts, tl) = self.flags(test.0);
                let id = self.push_raw(
                    Op::When(scope, o.zero()),
                    &[test.0, i.id(), o.id()],
                    Some((is || os || ts, il || ol || tl)),
                );
                o.with(id, self.id)
            })
            .collect();
        S::build(&mut made.into_iter())
    }

    /// Run `step` up to `limit` times, carrying a state: it is given the step's index (0 to limit - 1) and the state, and
    /// returns the next state and `done`. When `done` is true the loop ends, with that state. The result is the final
    /// state and the final `done`, which is false when the loop ran `limit` times without finishing.
    #[track_caller]
    pub fn fold<S: Values>(
        &self,
        limit: u32,
        initial: S,
        step: impl FnOnce(&Arena, F, S) -> (S, B),
    ) -> (S, B) {
        assert!(
            limit >= 1,
            "fold: the limit is {limit}. Give a limit of at least 1: the most times the step may run."
        );
        let mut init = Vec::new();
        initial.parts(&mut init);
        for part in &init {
            self.check(part.arena());
            self.see(part.id());
        }
        // the fold's number is reserved now, so that a fold in its step is numbered after it
        let index_of = self.folds.borrow().len();
        let outer = self.current.get();
        let scope = self.new_scope(ScopeKind::Fold(index_of), GONE);
        self.folds.borrow_mut().push(FoldInfo {
            limit,
            scope,
            node: GONE,
            index: GONE,
            states: Vec::new(),
            initial: Vec::new(),
            next: Vec::new(),
            done: GONE,
            finals: Vec::new(),
            varying: false,
            outer: Vec::new(),
        });
        let first = self.nodes.borrow().len();
        self.current.set(Some(scope));
        let index = self.push_raw(Op::Index(index_of), &[], Some((false, true)));
        let states: Vec<Id> = init
            .iter()
            .map(|part| {
                let sample = self.flags(part.id()).0;
                self.push_raw(Op::State(index_of, part.zero()), &[], Some((sample, true)))
            })
            .collect();
        let state = S::build(
            &mut init
                .iter()
                .zip(&states)
                .map(|(p, &id)| p.with(id, self.id))
                .collect::<Vec<_>>()
                .into_iter(),
        );
        let (next, done) = step(self, F(index, self.id), state);
        self.check(done.1);
        let mut nx = Vec::new();
        next.parts(&mut nx);
        assert_eq!(
            nx.len(),
            init.len(),
            "fold: the step returned {} state values but the initial state has {}. Return the same shape.",
            nx.len(),
            init.len()
        );
        for (k, (n, i)) in nx.iter().zip(&init).enumerate() {
            self.check(n.arena());
            assert_eq!(
                n.zero().kind(),
                i.zero().kind(),
                "fold: state part {k} is a {} in the step's result but a {} initially. Return the same kinds.",
                n.zero().kind(),
                i.zero().kind()
            );
            self.see(n.id());
        }
        self.see(done.0);
        self.current.set(outer);
        let last = self.nodes.borrow().len();
        // the fold is looped when it reads, from outside its step, anything that is
        let mut looped = init.iter().any(|p| self.flags(p.id()).1);
        let mut sample = init.iter().any(|p| self.flags(p.id()).0)
            || nx.iter().any(|p| self.flags(p.id()).0)
            || self.flags(done.0).0;
        {
            let nodes = self.nodes.borrow();
            let folds = self.folds.borrow();
            for node in &nodes[first..last] {
                looped |= node
                    .dependencies(&folds)
                    .any(|d| d < first && nodes[d].looped);
                sample |= node
                    .dependencies(&folds)
                    .any(|d| d < first && nodes[d].sample);
            }
        }
        let initial_ids: Vec<Id> = init.iter().map(|p| p.id()).collect();
        let next_ids: Vec<Id> = nx.iter().map(|p| p.id()).collect();
        {
            let mut folds = self.folds.borrow_mut();
            let info = &mut folds[index_of];
            info.states = states;
            info.initial = initial_ids;
            info.next = next_ids;
            info.done = done.0;
            info.index = index;
        }
        let node = self.push_raw(Op::Fold(index_of), &[], Some((sample, looped)));
        let mut finals = Vec::new();
        for (k, part) in init.iter().enumerate() {
            finals.push(self.push_raw(
                Op::Final(index_of, k, part.zero()),
                &[node],
                Some((sample, looped)),
            ));
        }
        finals.push(self.push_raw(Op::Done(index_of), &[node], Some((sample, looped))));
        let result = S::build(
            &mut init
                .iter()
                .zip(&finals)
                .map(|(p, &id)| p.with(id, self.id))
                .collect::<Vec<_>>()
                .into_iter(),
        );
        let done_final = *finals.last().expect("a fold has its done");
        {
            let mut folds = self.folds.borrow_mut();
            folds[index_of].node = node;
            folds[index_of].finals = finals;
        }
        (result, B(done_final, self.id))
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
        let folds = self.folds.borrow();
        for &id in &roots {
            let root_node = &nodes[id];
            assert!(
                !(root_node.sample || root_node.looped) || root_node.scope.is_none(),
                "{}",
                Self::escape_message(
                    &scopes,
                    root_node
                        .scope
                        .expect("a node that escapes its scope was built in one")
                )
            );
        }
        let mut reachable = vec![false; nodes.len()];
        let mut pending = roots.clone();
        while let Some(id) = pending.pop() {
            if !reachable[id] {
                reachable[id] = true;
                pending.extend(nodes[id].dependencies(&folds));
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
        let each = |ids: &[Id]| ids.iter().map(|&id| remap(id)).collect::<Vec<_>>();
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
                    kind: s.kind,
                    parent: s.parent,
                    test: remap(s.test),
                })
                .collect(),
            folds: folds
                .iter()
                .map(|f| FoldInfo {
                    limit: f.limit,
                    scope: f.scope,
                    node: remap(f.node),
                    index: remap(f.index),
                    states: each(&f.states),
                    initial: each(&f.initial),
                    next: each(&f.next),
                    done: remap(f.done),
                    finals: each(&f.finals),
                    varying: false,
                    outer: Vec::new(),
                })
                .collect(),
            home: Vec::new(),
            level: Vec::new(),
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
    pub(crate) folds: Vec<FoldInfo>,
    /// the innermost scope each node is worked out in: its scope, or an outer one when it is the same in every step
    pub(crate) home: Vec<Option<ScopeId>>,
    pub(crate) level: Vec<Level>,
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

    /// Work out, once the graph is whole: which nodes depend on the pixel (a loop that does makes all its state do),
    /// the scope each node is worked out in, its level, and the values the program reads from the frame.
    fn analyze(&mut self) {
        let count = self.nodes.len();
        for node in &mut self.nodes {
            node.sample = matches!(node.op, Op::Point | Op::Attribute);
        }
        loop {
            let mut changed = false;
            for id in 0..count {
                let node = &self.nodes[id];
                let sample = match node.op {
                    Op::Point | Op::Attribute => true,
                    Op::State(f, _) | Op::Fold(f) => self.folds[f].varying,
                    _ => node.dependencies(&self.folds).any(|d| self.nodes[d].sample),
                };
                if sample && !node.sample {
                    self.nodes[id].sample = true;
                    changed = true;
                }
            }
            for f in 0..self.folds.len() {
                let fold = &self.folds[f];
                if fold.node == GONE || fold.varying {
                    continue;
                }
                let sample = |&d: &Id| self.nodes[d].sample;
                if fold.initial.iter().any(sample)
                    || fold.next.iter().any(sample)
                    || sample(&fold.done)
                {
                    self.folds[f].varying = true;
                    changed = true;
                }
            }
            if !changed {
                break;
            }
        }

        let scopes = &self.scopes;
        let deeper = |a: Option<ScopeId>, b: Option<ScopeId>, at: &Node| match (a, b) {
            (None, x) | (x, None) => x,
            (Some(x), Some(y)) if Arena::encloses(scopes, Some(x), Some(y)) => Some(y),
            (Some(x), Some(y)) if Arena::encloses(scopes, Some(y), Some(x)) => Some(x),
            (Some(x), Some(y)) => panic!(
                "{} (at {}): a value built inside scope {x} met a value built inside scope {y}",
                Arena::escape_message(scopes, x),
                at.source
            ),
        };
        let pin = |node: &Node| {
            let mut at = node.scope;
            while let Some(s) = at {
                if scopes[s].kind == ScopeKind::When {
                    return Some(s);
                }
                at = scopes[s].parent;
            }
            None
        };
        let mut home: Vec<Option<ScopeId>> = vec![None; count];
        let mut outers = vec![Vec::new(); self.folds.len()];
        #[allow(clippy::needless_range_loop)]
        for id in 0..count {
            let node = &self.nodes[id];
            let mut h = match node.op {
                Op::Index(f) | Op::State(f, _) => Some(self.folds[f].scope),
                Op::Fold(f) => {
                    let step = Some(self.folds[f].scope);
                    let mut h = None;
                    let mut outer = Vec::new();
                    let reads = node.dependencies(&self.folds).chain(
                        (0..id)
                            .filter(|&m| Arena::encloses(scopes, step, self.nodes[m].scope))
                            .flat_map(|m| {
                                self.nodes[m].dependencies(&self.folds).collect::<Vec<_>>()
                            }),
                    );
                    for d in reads {
                        if !Arena::encloses(scopes, step, home[d]) && !outer.contains(&d) {
                            outer.push(d);
                            h = deeper(h, home[d], node);
                        }
                    }
                    outers[f] = outer;
                    h
                }
                Op::When(..) => deeper(home[node.args[0]], home[node.args[2]], node),
                _ => node
                    .dependencies(&self.folds)
                    .fold(None, |h, d| deeper(h, home[d], node)),
            };
            h = if node.sample || h.is_some() {
                deeper(h, pin(node), node)
            } else {
                None
            };
            if let Some(s) = h {
                assert!(
                    Arena::encloses(scopes, Some(s), node.scope),
                    "{} (at {})",
                    Arena::escape_message(scopes, s),
                    node.source
                );
            }
            home[id] = h;
        }
        for (f, outer) in outers.into_iter().enumerate() {
            self.folds[f].outer = outer;
        }
        let varying_chain = |home: Option<ScopeId>| {
            let mut at = home;
            while let Some(s) = at {
                if let ScopeKind::Fold(f) = self.scopes[s].kind {
                    if self.folds[f].varying {
                        return true;
                    }
                }
                at = self.scopes[s].parent;
            }
            false
        };
        self.emitted = (0..count)
            .map(|id| self.nodes[id].sample || varying_chain(home[id]))
            .collect();
        self.level = (0..count)
            .map(|id| {
                if self.nodes[id].sample {
                    Level::Pixel
                } else if home[id].is_some() {
                    Level::Loop
                } else {
                    Level::Whole
                }
            })
            .collect();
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
                self.sample_ops += usize::from(!matches!(
                    node.op,
                    Op::Index(_) | Op::State(..) | Op::Fold(_) | Op::Final(..) | Op::Done(_)
                ));
                for dep in node.dependencies(&self.folds) {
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
            assert!(
                slot.is_none() || self.home[id].is_none(),
                "{}",
                Arena::escape_message(
                    &self.scopes,
                    self.home[id].expect("a slot that fails this check is homed in a scope")
                )
            );
        }
        self.uniforms = vec![0.; 4 * next_slot.max(1)];
    }

    /// Whether a `when` around the node is false now, so the node is skipped.
    pub(crate) fn skipped(&self, id: Id) -> bool {
        let mut at = self.home[id];
        while let Some(s) = at {
            if self.scopes[s].kind == ScopeKind::When
                && matches!(self.values[self.scopes[s].test], Value::B(false))
            {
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

    /// acc grows by `index * rate`; done once it reaches 10. Returns (acc, done).
    fn whole_fold(a: &Arena, limit: u32) -> V {
        let rate = a.input(0, "rate");
        let ((acc, steps), done) = a.fold(limit, (a.f(0.), a.f(0.)), |a, i, (acc, steps)| {
            let next = a.add(acc, a.mul(i, rate));
            ((next, a.add(steps, a.f(1.))), a.less(a.f(9.99), next))
        });
        a.vec(acc, steps, a.select(done, a.f(1.), a.f(0.)))
    }

    #[test]
    fn a_whole_picture_fold_runs_once_per_input_change_and_exits_early() {
        let a = Arena::default();
        let mut plan = a.compile(whole_fold(&a, 8));
        // 0, 1, 3, 6, 10: done at index 4, after 5 steps
        plan.update(&[[1.; 4]]);
        assert_eq!(plan.sample([0.; 3]), [10., 5., 1.]);
        let runs = plan.stats()[2];
        plan.update(&[[1.; 4]]);
        assert_eq!(plan.stats()[2], runs, "an unchanged fold is not run again");
        // 0.1 * (0 + ... + 7) = 2.8: the limit is reached, done is false
        plan.update(&[[0.1, 0., 0., 0.]]);
        let [acc, steps, done] = plan.sample([0.; 3]);
        assert!(
            (acc - 2.8).abs() < 1e-5 && steps == 8. && done == 0.,
            "{acc} {steps} {done}"
        );
        assert!(plan.stats()[2] > runs);
        // nothing is emitted for a whole-picture fold: its result is one slot
        assert!(!plan.wgsl().contains("for ("));
    }

    /// acc grows by the pixel's x each step; done past 5. Returns (acc, steps, done).
    fn sample_fold(a: &Arena, limit: u32) -> V {
        let x = a.x(a.point());
        let ((acc, steps), done) = a.fold(limit, (a.f(0.), a.f(0.)), |a, _, (acc, steps)| {
            let next = a.add(acc, x);
            ((next, a.add(steps, a.f(1.))), a.less(a.f(5.), next))
        });
        a.vec(acc, steps, a.select(done, a.f(1.), a.f(0.)))
    }

    #[test]
    fn a_fold_reading_the_pixel_exits_per_pixel_and_lowers_to_one_loop() {
        let a = Arena::default();
        let plan = a.compile(sample_fold(&a, 4));
        // x = 2: 2, 4, 6 done after 3 steps; x = 100: done at once; x = 0.5: four steps reach 2, done false
        assert_eq!(plan.sample([2., 0., 0.]), [6., 3., 1.]);
        assert_eq!(plan.sample([100., 0., 0.]), [100., 1., 1.]);
        assert_eq!(plan.sample([0.5, 0., 0.]), [2., 4., 0.]);
        // the same graph whatever the limit: one step's nodes
        let big = a.compile(sample_fold(&a, 64));
        assert_eq!(big.stats()[0], plan.stats()[0]);
        let shader = plan.wgsl();
        assert_eq!(
            shader
                .matches("for (var i0: u32 = 0u; i0 < 4u; i0++)")
                .count(),
            1,
            "{shader}"
        );
        assert_eq!(shader.matches("break;").count(), 1);
        assert_eq!(
            shader.matches(" + ").count(),
            2,
            "one step, not four: {shader}"
        );
        assert!(shader.contains("var d0 = false;"));
    }

    #[test]
    fn folds_nest_and_carry_whens_and_each_other() {
        let a = Arena::default();
        let x = a.x(a.point());
        // an inner fold in the step: adds (outer index * x) three times, so the outer sums 3 * x * (0 + 1 + 2)
        let (nested, _) = a.fold(3, a.f(0.), |a, i, acc| {
            let (inner, _) = a.fold(3, a.f(0.), |a, _, s| (a.add(s, a.mul(i, x)), a.b(false)));
            (a.add(acc, inner), a.b(false))
        });
        // a `when` in the step: only the first two steps add x
        let (guarded, _) = a.fold(5, a.f(0.), |a, i, acc| {
            let next = a.when(a.less(i, a.f(2.)), acc, || a.add(acc, x));
            (next, a.b(false))
        });
        // a fold's result as another fold's initial state: doubles three times
        let (doubled, _) = a.fold(3, guarded, |a, _, s| (a.mul(s, a.f(2.)), a.b(false)));
        let plan = a.compile(a.vec(nested, guarded, doubled));
        assert_eq!(plan.sample([2., 0., 0.]), [18., 4., 32.]);
        let shader = plan.wgsl();
        assert_eq!(shader.matches("for (").count(), 4, "{shader}");
    }

    #[test]
    #[should_panic(expected = "fold step node escaped its step")]
    fn a_step_local_node_cannot_be_read_after_the_loop() {
        let a = Arena::default();
        let mut local = a.f(0.);
        a.fold(3, a.f(0.), |a, i, acc| {
            local = a.mul(i, a.f(2.));
            (a.add(acc, local), a.b(false))
        });
        a.add(local, a.f(1.));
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

    #[test]
    #[should_panic(expected = "fold: the limit is 0")]
    fn a_fold_needs_a_limit() {
        let a = Arena::default();
        a.fold(0, a.f(0.), |_, _, s| (s, a.b(true)));
    }
}
