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
    /// a blade at its root and its tip, linear, before the light
    pub root: [f32; 3],
    pub tip: [f32; 3],
    /// the most of the sun that comes through a blade, and through the flowers in the mean
    pub through: f32,
    pub flowers_through: f32,
    flowers: Vec<Flower>,
    beds: Vec<Bed>,
    /// the most of the tufts that may have a flower (beds.ts)
    most: f32,
}
/// A population of flowers: its kind, its share of the tufts, its least and greatest scale.
#[derive(Clone, Copy)]
struct Bed {
    flower: Flower,
    share: f32,
    scale: [f32; 2],
}
/// A wild flower's least and greatest scale
const WILD: [f32; 2] = [0.8, 1.2];
/// the mean of the square of a scale
fn square([low, high]: [f32; 2]) -> f32 {
    (low * low + low * high + high * high) / 3.
}

impl Meadow {
    /// `matter`: the grass's colour, display-encoded; `grass`: its blades' height, least and most, and its transmission;
    /// `flowers`: FIELDS of each kind; `beds`: the most of the tufts with a flower, then FIELDS, share and scales of each.
    pub fn new(matter: [f32; 3], grass: &[f32], flowers: &[f32], beds: &[f32]) -> Result<Self, JsError> {
        let &[low, high, through] = grass else {
            return Err(crate::input::length("Mountains grass", "3", grass.len()));
        };
        crate::input::check(
            "Mountains",
            &[low, high, through],
            &["grass height, low", "grass height, high", "grass transmission"],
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
        let Some((&most, rows)) = beds.split_first() else {
            return Err(crate::input::length("Mountains beds", "1 or more", 0));
        };
        crate::input::check("Mountains beds", &[most], &["the most of the tufts"])?;
        if !rows.len().is_multiple_of(n + 3) {
            return Err(crate::input::length("Mountains beds", &format!("1 and {} for each", n + 3), beds.len()));
        }
        let beds = rows
            .chunks_exact(n + 3)
            .map(|row| {
                crate::input::check("Mountains bed", &row[..n], &FIELDS)?;
                crate::input::check("Mountains bed", &row[n..], &["share", "least scale", "greatest scale"])?;
                Ok(Bed { flower: Flower(std::array::from_fn(|i| row[i])), share: row[n], scale: [row[n + 1], row[n + 2]] })
            })
            .collect::<Result<Vec<_>, JsError>>()?;
        let linear = matter.map(|x| match x <= 0.04045 {
            true => x / 12.92,
            false => ((x + 0.055) / 1.055).powf(2.4),
        });
        let times = |by: [f32; 3]| std::array::from_fn(|i| linear[i] * by[i]);
        // (each kind by what it covers)
        let (mut lets, mut all) = (0., 0.);
        let planted: Vec<_> = beds.iter().map(|bed| bed.flower).collect();
        for one in if flowers.is_empty() { &planted } else { &flowers } {
            let [petals, middle] = one.areas().map(|area| area * one.0[3] * one.0[3]);
            lets += petals * one.0[11] + middle * one.0[18];
            all += petals + middle;
        }
        Ok(Self {
            height: [low, high],
            root: times(ROOT),
            tip: times(TIP),
            through,
            flowers_through: if all > 0. { lets / all } else { 0. },
            flowers,
            beds,
            most,
        })
    }

    /// meadow.wgsl with the meadow's number, its blades and its flowers.
    pub fn code(&self, seed: u32) -> String {
        let v = |c: &[f32]| format!("vec3f({:?}, {:?}, {:?})", c[0], c[1], c[2]);
        let (wild, any) = (!self.flowers.is_empty(), !self.flowers.is_empty() || !self.beds.is_empty());
        // The wild kinds, then the populations' own. What is a mean is the wild ones', so a population changes none of them.
        // (WGSL has no empty list: with no wild flowers there is one that is never asked for)
        let first = if wild { self.flowers.clone() } else { vec![Flower([1.; FIELDS.len()])] };
        let many = first.len();
        let planted = self.beds.iter().map(|bed| bed.flower);
        let kinds: Vec<_> = first.iter().copied().chain(planted.clone()).collect();
        let means = if wild || !any { first } else { planted.collect() };
        let mean = |of: &dyn Fn(&Flower) -> f32| means.iter().map(of).sum::<f32>() / means.len() as f32;
        let size = mean(&|k| k.0[3]);
        let covers = mean(&|k| (k.0[3] / size).powi(2) * k.areas().iter().sum::<f32>());
        let beds = self.beds.len();
        let four = |of: &dyn Fn(&Bed) -> f32| {
            let all: Vec<_> = (0..4).map(|i| format!("{:?}", self.beds.get(i).map_or(0., of))).collect();
            format!("vec4f({})", all.join(", "))
        };
        // how much of its square one of each covers as it is seen, its square the mean flower's
        let faces = four(&|bed| {
            FACES * (bed.flower.0[3] / size).powi(2) * bed.flower.areas().iter().sum::<f32>() * square(bed.scale) / square(WILD)
        });
        let scale = |at: usize| {
            let all = (0..kinds.len()).map(|i| if i < many { WILD[at] } else { self.beds[i - many].scale[at] });
            let all: Vec<_> = all.map(|x| format!("{x:?}")).collect();
            format!("array<f32, {}>({})", kinds.len(), all.join(", "))
        };
        let list = |name: &str, kind: &str, of: &dyn Fn(&Flower) -> String| {
            let all: Vec<_> = kinds.iter().map(of).collect();
            format!("const {name} = array<{kind}, {}>({});\n", all.len(), all.join(", "))
        };
        let number = |name: &str, at: usize| list(name, "f32", &|k| format!("{:?}", k.0[at]));
        let colour = |name: &str, at: usize| list(name, "vec3f", &|k| v(&k.0[at..at + 3]));
        [
            format!("const MEADOW_SEED = {seed}u;\nconst MEADOW_ROOT = {};\nconst MEADOW_TIP = {};\n", v(&self.root), v(&self.tip)),
            format!("const MEADOW_THROUGH = {:?};\nconst MEADOW_HIDES = {HIDES:?};\nconst FLOWERS_THROUGH = {:?};\n", self.through, self.flowers_through),
            format!("const FLOWERS_ANY = {any};\nconst SPECIES = {many};\n"),
            format!("const FLOWER_MOST = {:?};\nconst WILD_SHARE = {:?};\n", self.most, if wild { 0.6 } else { 0. }),
            format!("const BEDS = {beds};\nconst BED_SHARES = {};\nconst BED_FACES = {faces};\n", four(&|bed| bed.share)),
            format!("const SMALLEST = {};\nconst LARGEST = {};\n", scale(0), scale(1)),
            format!("const FLOWER_SIZE = {size:?};\nconst FLOWER_FACE = {:?};\n", FACES * covers),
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
