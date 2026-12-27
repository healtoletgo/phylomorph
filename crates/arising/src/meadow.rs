//! What the scene says of its meadow (`grass` in the prelude): how high its blades are, their matter, and its flowers. The
//! picture's mean of it (grass.rs) and the shaders that draw it (meadow.wgsl) are both told here.
use wasm_bindgen::JsError;

/// A blade is darker at its root and lighter at its tip than the grass's matter, by these: Landfall's blades to their mean
/// four tenths of the way up (populations.ts, MD_BASE and MD_TIP).
const ROOT: [f32; 3] = [0.4229, 0.5063, 0.5046];
const TIP: [f32; 3] = [1.8657, 1.7405, 1.7431];
/// How many blades (`reach`) hide the lower half of one behind them; `reach` of them hide reach / (reach + this) of it. The
/// form is the one blades that taper have: their thin tips hide little, so one sees farther down into a stand than between
/// straight blades. The sum for the taper blade_vs draws gives 6.3; measured, 4.2 holds sixteen patches nearest their
/// colour at 4 degrees, out to 50, for real blades differ in height and the tall ones show more.
pub(crate) const HIDES: f32 = 4.2;
/// How much of its square a flower covers as it is seen, for each part of it its petals and middle are (measured: the far
/// drifts as bright as drawn, for the prelude's five; how far their petals stand up is not told apart).
const FACES: f32 = 0.0682327;

/// the numbers a flower is, in order (src/arising/flowers.js, flowersIn)
const FIELDS: [&str; 19] = [
    "petalCount", "petalWidth", "cup", "width", "middleWidth",
    "petals red, from", "petals green, from", "petals blue, from",
    "petals red, to", "petals green, to", "petals blue, to", "petals transmission",
    "middle red, from", "middle green, from", "middle blue, from",
    "middle red, to", "middle green, to", "middle blue, to", "middle transmission",
];
/// With more kinds the patches of each are finer than a far pixel, whose colour would shimmer (flowerMean takes no
/// footprint). A flower's record has room for 64 (flower_shapes.wgsl, Flower.own).
const MOST: usize = 12;

#[derive(Clone, Copy)]
struct Flower([f32; FIELDS.len()]);
impl Flower {
    /// petals' area and middle's, in squares of the flower's radius
    fn areas(&self) -> [f32; 2] {
        let [count, wide, _, _, middle, ..] = self.0;
        [0.45 * count * wide, 2.6 * middle * middle]
    }
}

pub(crate) struct Meadow {
    /// a blade's height, the least and the most (m)
    pub height: [f32; 2],
    /// the scene's own grass, linear; and what a blade of any grass is of its colour at its root and its tip
    pub colour: [f32; 3],
    pub root: [f32; 3],
    pub tip: [f32; 3],
    /// the most of the sun that comes through a blade, and through the flowers in the mean
    pub through: f32,
    pub flowers_through: f32,
    /// the wild flowers' share of the tufts where they are thickest, and the least and the most of their sizes
    wild: [f32; 3],
    flowers: Vec<Flower>,
}

impl Meadow {
    /// `matter`: the grass's colour, display-encoded; `grass`: its blades' height, least and most, and its transmission, then
    /// the wild flowers' share of the tufts and the range of their sizes;
    /// `flowers`: FIELDS of each kind.
    pub fn new(matter: [f32; 3], grass: &[f32], flowers: &[f32]) -> Result<Self, JsError> {
        let &[low, high, through, share, least, most] = grass else {
            return Err(crate::input::length("Mountains grass", "6", grass.len()));
        };
        crate::input::check(
            "Mountains",
            grass,
            &[
                "grass height, low", "grass height, high", "grass transmission",
                "wild flowers' share", "wild flowers' least size", "wild flowers' greatest size",
            ],
        )?;
        let n = FIELDS.len();
        if !flowers.len().is_multiple_of(n) || flowers.len() > n * MOST {
            return Err(crate::input::length(
                "Mountains flowers",
                &format!("{n} for each of at most {MOST} kinds, in"),
                flowers.len(),
            ));
        }
        let flowers = flowers
            .chunks_exact(n)
            .map(|row| {
                crate::input::check("Mountains flower", row, &FIELDS)?;
                Ok(Flower(std::array::from_fn(|i| row[i])))
            })
            .collect::<Result<Vec<_>, JsError>>()?;
        let linear = matter.map(|x| match x <= 0.04045 {
            true => x / 12.92,
            false => ((x + 0.055) / 1.055).powf(2.4),
        });
        // (each kind by what it covers)
        let (mut lets, mut all) = (0., 0.);
        for one in &flowers {
            let [petals, middle] = one.areas().map(|area| area * one.0[3] * one.0[3]);
            lets += petals * one.0[11] + middle * one.0[18];
            all += petals + middle;
        }
        Ok(Self {
            height: [low, high],
            colour: linear,
            root: ROOT,
            tip: TIP,
            through,
            flowers_through: if all > 0. { lets / all } else { 0.9 },
            wild: [share, least, most],
            flowers,
        })
    }

    /// meadow.wgsl with the meadow's number, its blades and its flowers.
    pub fn code(&self, seed: u32) -> String {
        let v = |c: &[f32]| format!("vec3f({:?}, {:?}, {:?})", c[0], c[1], c[2]);
        let any = !self.flowers.is_empty();
        // (WGSL has no empty list: a meadow without flowers has one that is never asked for)
        let kinds = if any { self.flowers.clone() } else { vec![Flower([1.; FIELDS.len()])] };
        let many = kinds.len();
        let mean = |of: &dyn Fn(&Flower) -> f32| kinds.iter().map(of).sum::<f32>() / many as f32;
        // (with none, the populations' are handed on to the grass's colour as the prelude's five would be)
        let size = if any { mean(&|k| k.0[3]) } else { 0.0644 };
        let covers = mean(&|k| (k.0[3] / size).powi(2) * k.areas().iter().sum::<f32>());
        let list = |name: &str, kind: &str, of: &dyn Fn(&Flower) -> String| {
            let all: Vec<_> = kinds.iter().map(of).collect();
            format!("const {name} = array<{kind}, {many}>({});\n", all.join(", "))
        };
        let number = |name: &str, at: usize| list(name, "f32", &|k| format!("{:?}", k.0[at]));
        let colour = |name: &str, at: usize| list(name, "vec3f", &|k| v(&k.0[at..at + 3]));
        [
            format!("const MEADOW_SEED = {seed}u;\nconst MEADOW_ROOT = {};\nconst MEADOW_TIP = {};\n", v(&self.root), v(&self.tip)),
            format!("const MEADOW_COLOUR = {};\nconst MEADOW_HIGH = {:?};\n", v(&self.colour), self.height[1]),
            format!("const MEADOW_THROUGH = {:?};\nconst MEADOW_HIDES = {HIDES:?};\nconst FLOWERS_THROUGH = {:?};\n", self.through, self.flowers_through),
            format!("const SPECIES = {many};\nconst WILD_SHARE = {:?};\n", if any { self.wild[0] } else { 0. }),
            format!("const WILD_SCALE = vec2f({:?}, {:?});\n", self.wild[1], self.wild[2]),
            format!("const FLOWER_SIZE = {size:?};\nconst FLOWER_FACE = {:?};\nconst FACES = {FACES:?};\n", FACES * covers),
            number("PETALS", 0),
            number("WIDE", 1),
            number("CUP", 2),
            list("ACROSS", "f32", &|k| format!("{:?}", k.0[3] / size)),
            number("INNER", 4),
            colour("PETAL_FROM", 5),
            colour("PETAL_TO", 8),
            number("PETAL_THROUGH", 11),
            colour("MIDDLE_FROM", 12),
            colour("MIDDLE_TO", 15),
            number("MIDDLE_THROUGH", 18),
            include_str!("meadow.wgsl").into(),
        ]
        .concat()
    }
}
