// language.ts: the land language, as the page and the renderer share it: every op (its group, its values with their ranges, the piece that bakes it), and a few helpers. The page validates and
// edits with it; the renderer bakes from it. The values are metres (angles in degrees): the table is written in them (a length first written in L, the land's radius, was converted once at 750 m, and its range
// at 500 and 2500 m; the numbers here are what that gave).
// ---- the language: land = [ step, ... ]; a step is { op, seed?, ...values, with? }. Sources start a land from nothing, filters turn the land so far into
// another, merges take a second land (`with`) and combine the two (`path` takes one too, and follows its low ground). Values are flat on the step. ----
// Each piece is our own GLSL, reading our values as uniforms (uV, in params order): the order of `params` is the uniform order.

/** a range: a value that may be drawn from between two (a distance range is a ring, an angle range runs counter-clockwise: polar) */
export type Range = readonly [number, number];
/** a number of the language; `length` marks a length (metres), which an older config measured in other units (migrate.ts); polar: 'ring' (a distance range is a ring) or 'sector' (an angle range runs counter-clockwise, so [350, 10] crosses 0) */
export type Num<N extends string = string> = {
  kind: 'num';
  n: N;
  label: string;
  def: number | Range;
  min: number;
  max: number;
  step: number;
  polar?: 'ring' | 'sector';
  length?: true;
  /** the value at which the test this number sets is off (a replace's 90 degrees and 8000 m): the page says "Off" there and the phrase leaves the test out */
  off?: number;
};
/** one of a few words; the piece reads its index in `options` */
export type Choice<N extends string = string, O extends string = string> = {
  kind: 'choice';
  n: N;
  label: string;
  def: O;
  options: readonly O[];
};
/** a list of places, each `{ distance, angle }` as a cone puts itself (checked against cone's own distance and angle); `count` is how many it may hold: [fewest, most] */
export type Points<N extends string = string> = {
  kind: 'points';
  n: N;
  label: string;
  count: readonly [number, number];
  def: readonly Point[];
};
/** a place: its distance and angle as a cone's; the optional values are what the step that reads the place wants of it (a pin: height, radius; a trench: width, depth, level, radius), the step's own value when it leaves one out */
export type Point = {
  distance: number;
  angle: number;
  height?: number;
  radius?: number;
  width?: number;
  depth?: number;
  level?: number;
};
/**
 * a course of a path: its own places, radius, height, falloff and wander; what it leaves out is the path's own (the step's values). A path's `points` may be a list of courses, joined by the path's `fillet` (m, a polynomial smooth minimum of the two nearest banks; 0 is the union of the courses).
 * `flare` (degrees, -90 to 90): past `flareFrom` (m along the course from its first place) its bed's half width grows by tan(flare) a metre (the edge at that angle to the course; 90: everything past it, on its side, is bed; negative: it narrows, to 0.3 m).
 */
export type Course = {
  points: readonly Point[];
  radius?: number;
  height?: number;
  falloff?: number;
  amplitude?: number;
  scale?: number;
  seed?: number;
  flare?: number;
  flareFrom?: number;
  /** a river bed (any of these four makes the path's courses beds, pathbeds.glsl; course.ts samples each curve once): the bed's width (m) across at its first and last place (one number: the same), how far it is cut below the land at each end (m), the banks' slope (degrees, both banks), and the flow the course adds at its first end (m3/s: carried, nothing reads it yet). Where two courses are joined (an end of one at a place of the other) their banks round into one, by the widths that meet: this replaces `fillet`, and `radius`, `height`, `falloff` and `flare` are not read. A one-place course is a round pool. */
  width?: number | readonly [number, number];
  depth?: number | readonly [number, number];
  slope?: number;
  /** a range [low, high] surges between its thumbs over time in the water lab (the flow's components, water/ranges.ts); everywhere else the flow is its middle */
  flow?: number | Range;
};
/** a course is a bed when it says any of the bed's values */
export const isBed = (c: Course): boolean =>
  c.width !== undefined || c.depth !== undefined || c.slope !== undefined || c.flow !== undefined;
/** the uniform vectors a step may take of the 224 a WebGL2 fragment shader is guaranteed (its other uniforms take the rest): a path's courses are blocks of 28 after 16 */
export const UNIFORM_VECTORS = 200;
/** the most courses a path joins, from the uniform budget */
export const MAX_COURSES = Math.floor((UNIFORM_VECTORS - 16) / 28);
/** a path's value `points` is a list of courses, not of places */
export const isCourses = (x: unknown): x is readonly Course[] =>
  Array.isArray(x) && x.length > 0 && x.every((c) => Array.isArray((c as Course | null)?.points));
/** a list that is some courses and some places: read as places (the caller says so) */
export const mixesCourses = (x: unknown): boolean =>
  Array.isArray(x) && !isCourses(x) && (x as unknown[]).some((c) => Array.isArray((c as Course | null)?.points));
export type Param = Num | Choice | Points;

export const num = <N extends string>(
  n: N,
  label: string,
  def: number | Range,
  min: number,
  max: number,
  step: number,
  polar?: 'ring' | 'sector',
): Num<N> => ({ kind: 'num', n, label, def, min, max, step, ...(polar ? { polar } : {}) });
export const metres = <N extends string>(
  n: N,
  label: string,
  def: number | Range,
  min: number,
  max: number,
  step: number,
  polar?: 'ring' | 'sector',
): Num<N> => ({ ...num(n, label, def, min, max, step, polar), length: true });
const points = <N extends string>(n: N, label: string, min: number, max: number, def: readonly Point[]): Points<N> => ({
  kind: 'points',
  n,
  label,
  count: [min, max],
  def,
});
const choice = <N extends string, const O extends string>(
  n: N,
  label: string,
  def: O,
  options: readonly O[],
): Choice<N, O> => ({ kind: 'choice', n, label, def, options });

export type OpDef = {
  group: 'source' | 'filter' | 'merge';
  name: string;
  help: string;
  by: string;
  link: string;
  seeded?: true;
  /** a merge of several lands (a union), not of one: its `with` is a list of lands that may grow */
  multi?: true;
  params: readonly Param[];
};

export const OPS = {
  // ---- sources ----
  noise: {
    group: 'source',
    name: 'noise',
    seeded: true,
    by: 'ours',
    link: '',
    help: "Height noise, in metres: height is the amplitude of the first octave. Value or gradient lattice; roughness is each octave's height; ridge sharpens crests; damping calms steep slopes (Elevated); warp bends the domain; peaks put the detail on the high ground.",
    params: [
      choice('type', 'type', 'gradient', ['value', 'gradient']),
      metres('scale', 'scale (feature size, m)', 202.5, 15, 7500, 5),
      num('octaves', 'octaves', 5, 1, 10, 1),
      num('gain', 'roughness', 0.5, 0.05, 0.9, 0.01),
      num('ridge', 'ridge', 0, 0, 1, 0.01),
      num('damping', 'slope damping', 0, 0, 4, 0.1),
      num('warp', 'warp', 0, 0, 1, 0.01),
      num('peaks', 'peaks', 0, 0, 1, 0.01),
      num('height', 'height (m)', 250, 1, 4000, 1),
    ],
  },
  cone: {
    group: 'source',
    name: 'cone',
    by: 'ours',
    link: '',
    help: 'One cone of land, put by its distance from the middle and its angle; the radius is in metres.',
    params: [
      metres('distance', 'distance (from the middle, m)', 0, 0, 2500, 10, 'ring'),
      num('angle', 'angle (degrees, 0 along +x, toward +z)', 0, 0, 360, 1, 'sector'),
      metres('radius', 'radius (m)', 675, 0.3, 5000, 0.1),
      num('height', 'height (m)', 400, 1, 6000, 1),
    ],
  },
  flat: {
    group: 'source',
    name: 'flat',
    by: 'ours',
    link: '',
    help: 'A plain level land: a start for scatter. A slope tilts it, rising toward angle: a beach, a ramp.',
    params: [
      num('level', 'level (m)', 0, -4000, 8000, 1),
      num('slope', 'slope (degrees)', 0, 0, 60, 0.5),
      num('angle', 'angle (degrees, 0 along +x, toward +z; the way it rises)', 0, 0, 360, 1, 'sector'),
    ],
  },
  island: {
    group: 'source',
    name: 'island',
    by: 'ours',
    link: '',
    help: 'A round plateau that falls to nothing toward its edge; put by distance and angle like a cone. Multiply a land by an island of height 1 to let it fall into the sea.',
    params: [
      metres('distance', 'distance (from the middle, m)', 0, 0, 2500, 10, 'ring'),
      num('angle', 'angle (degrees, 0 along +x, toward +z)', 0, 0, 360, 1, 'sector'),
      metres('radius', 'radius (m)', 600, 0.3, 5000, 0.1),
      num('falloff', 'falloff', 0.5, 0.05, 1, 0.01),
      num('height', 'height (m)', 1, 0.01, 6000, 0.01),
    ],
  },
  path: {
    group: 'source',
    name: 'path',
    seeded: true,
    by: 'ours, after Catmull and Rom',
    link: '',
    help: "A smooth curve through the places you give (2 or more, each by distance and angle like a cone), height (m) along it and falling to 0 at radius (m) from it, the fall taking falloff of the radius (as an island's): a river's course, or the pass it runs through. Between the places it wanders sideways by amplitude (m), in bends scale (m) long, and not at all at a place: the places pin the course. Carve it to cut a valley. Given a land (with), between the places it follows that land's low ground, round its hills, not over them (the cheapest way over a coarse height grid of it, then smoothed, at most 64 points); it wanders only where the ground stays low.",
    params: [
      points('points', 'points (2 or more)', 2, Number.POSITIVE_INFINITY, [
        { distance: 0, angle: 0 },
        { distance: 500, angle: 0 },
      ]),
      metres('radius', 'radius (m)', 100, 0.3, 5000, 0.1),
      metres('scale', 'scale (length of a bend, m)', 600, 10, 5000, 10),
      metres('amplitude', 'amplitude (sideways wander, m)', 0, 0, 1000, 5),
      num('height', 'height (m)', 1, 0.01, 6000, 0.01),
      num('falloff', 'falloff', 1, 0.05, 1, 0.01),
      metres('fillet', 'fillet (round the joins of courses, m)', 0, 0, 50, 0.5),
    ],
  },
  sea: {
    group: 'source',
    name: 'sea',
    by: 'ours',
    link: '',
    help: "A sea: the water beyond a coast, a smooth curve through the places you give (2 or more, each by distance and angle like a cone) whose two ends are on the world's edge. The sea lies to the RIGHT of the coast's direction. From the coast the land falls at the beach slope (degrees) down to the sea's depth (m below the land there) and is level after that. The sea's level is the land's `sea`. Its tide and its swell are carried for the water lab (nothing in Terrain's picture moves): the tide rises and falls by its range (m) in its period (s); the swell comes in across the sea's stretch of the world's edge, its height (m), period (s) and the direction it travels (degrees).",
    params: [
      points('points', 'coast (2 or more places, the sea to the right)', 2, Number.POSITIVE_INFINITY, [
        { distance: 40, angle: 90 },
        { distance: 40, angle: 270 },
      ]),
      metres('depth', 'depth (m)', 3, 0.1, 500, 0.1),
      num('slope', 'beach slope (degrees)', 10, 1, 60, 1),
      metres('tideRange', 'tide range (m)', 0, 0, 20, 0.05),
      num('tidePeriod', 'tide period (s)', 30, 2, 3600, 1),
      metres('swellHeight', 'swell height (m)', 0, 0, 10, 0.05),
      num('swellPeriod', 'swell period (s)', 6, 1, 30, 0.5),
      num('swellDirection', 'swell direction (degrees)', 0, -180, 180, 1),
    ],
  },
  cells: {
    group: 'source',
    name: 'cells',
    seeded: true,
    by: 'ours, after Worley and Quilez',
    link: 'https://iquilezles.org/articles/smoothvoronoi/',
    help: 'Cellular land (Worley). Basins ringed by ridges; sharp ridgelines between cells; flat-topped mesas with soft cliffs; or blocks, each cell a flat face with its own height and tilt and a crack between (weathered granite). Octaves add finer cells, each smaller by half and gain as high.',
    params: [
      choice('mode', 'mode', 'F2-F1', ['F1', 'F2-F1', 'smooth', 'peak', 'blocks']),
      metres('scale', 'cell size (m)', 150, 0.1, 6250, 0.05),
      num('jitter', 'irregularity', 1, 0, 1, 0.01),
      num('sharpness', 'sharpness', 0.5, 0, 1, 0.01),
      num('branching', 'branching', 0.5, 0, 1, 0.01),
      num('height', 'height (m)', 200, 0.01, 4000, 0.01),
      num('octaves', 'octaves', 1, 1, 8, 1),
      num('gain', 'roughness', 0.5, 0.05, 0.9, 0.01),
    ],
  },
  sector: {
    group: 'source',
    name: 'sector',
    by: 'ours',
    link: '',
    help: 'A plain factor in a compass sector and a radial band: height (1: a mask) inside the angle range (counter-clockwise from the first angle to the second, 0 along +x toward +z; equal angles are all the way round) and the distance range (m from the middle), rising from 0 at its edge over edge metres. Multiply a land by it to keep that land in the sector (a mountain range on one side). Its distance and angle are the band itself, not a value drawn from it.',
    params: [
      metres('distance', 'distance (from the middle, m)', [0, 2500], 0, 50000, 10, 'ring'),
      num(
        'angle',
        'angle (degrees, 0 along +x, toward +z; counter-clockwise from the first to the second)',
        [0, 90],
        0,
        360,
        1,
        'sector',
      ),
      metres('edge', 'edge (m)', 100, 0.1, 10000, 1),
      num('height', 'height (m)', 1, 0.01, 6000, 0.01),
    ],
  },
  // ---- filters ----
  pin: {
    group: 'filter',
    name: 'pin',
    by: 'ours, after Shepard',
    link: '',
    help: "Bend the land so it meets a height at each place: each place (by distance and angle, as many as you like) has its own height (m) and, if it says, its own radius (m); between them the land keeps its own shape (its mountains, ridges and noise), shifted by the weighted gap at the places, and the shift fades to nothing over the outer half of the radius (m) from the nearest place. A place's height is met exactly there.",
    params: [
      points('points', 'places (each with a height, m)', 1, Number.POSITIVE_INFINITY, [
        { distance: 0, angle: 0, height: 0 },
      ]),
      metres('radius', 'radius (reach, m)', 100, 1, 50000, 1),
    ],
  },
  trench: {
    group: 'filter',
    name: 'trench',
    by: 'ours',
    link: '',
    help: "Cut the ground down to a level bed along a course (2 or more places, by distance and angle, as many as you like, smooth between): the bed is width (m) across with its floor depth (m) below its water level, and the ground rises from the bed's edge to its own height over radius (m) from the course. Depth is below the water level (level), so the floor is level minus depth. Each place may say its own width, depth, level and radius; between places they change smoothly. It only ever lowers the ground.",
    params: [
      points('points', 'course (places, each with width, depth, level, radius)', 2, Number.POSITIVE_INFINITY, [
        { distance: 0, angle: 0 },
        { distance: 500, angle: 0 },
      ]),
      metres('width', 'width (m)', 6, 0.1, 1000, 0.1),
      metres('depth', 'depth (m, below the water level)', 1, 0.01, 500, 0.01),
      num('level', 'level (m, the water)', 0, -4000, 8000, 0.01),
      metres('radius', 'radius (m, the ground rises to its own height by here)', 30, 0.5, 5000, 0.5),
      metres('bare', 'no grass within (m) of the bed', 0, 0, 100, 0.01),
    ],
  },
  gullies: {
    group: 'filter',
    name: 'gullies',
    seeded: true,
    by: 'ours',
    link: '',
    help: 'Gullies cut down the slopes: slope-aligned stripes, finer octaves following the coarser (branching), only on faces steeper than slope.',
    params: [
      metres('scale', 'scale (widest gullies, m)', 225, 30, 2500, 5),
      num('octaves', 'octaves', 4, 1, 8, 1),
      num('gain', 'roughness', 0.5, 0.2, 0.8, 0.01),
      num('depth', 'depth (m)', 20, 0, 200, 1),
      num('slope', 'slope (degrees)', 0, 0, 60, 1),
      num('sharpness', 'sharpness', 0.5, 0, 1, 0.01),
      num('branching', 'branching', 0.5, 0, 1, 0.01),
    ],
  },
  curve: {
    group: 'filter',
    name: 'curve',
    by: 'ours',
    link: '',
    help: 'Bend the heights: power lifts or sinks the middle, contrast stretches around it. Both work on heights as a fraction of height (m), the height that stays where it is.',
    params: [
      num('power', 'power', 1, 0.3, 3, 0.05),
      num('contrast', 'contrast', 1, 0, 2.5, 0.05),
      num('height', 'height (m)', 400, 1, 4000, 1),
    ],
  },
  terraces: {
    group: 'filter',
    name: 'terraces',
    by: 'ours',
    link: '',
    help: 'Cut the land into level steps, each height (m) tall; softness rounds the risers.',
    params: [num('height', 'step height (m)', 60, 1, 1000, 1), num('softness', 'softness', 0.3, 0, 1, 0.01)],
  },
  blur: {
    group: 'filter',
    name: 'blur',
    by: 'ours',
    link: '',
    help: 'Smooth the land; radius is in metres.',
    params: [metres('radius', 'radius (m)', 15, 1, 1000, 1)],
  },
  sharpen: {
    group: 'filter',
    name: 'sharpen',
    by: 'ours',
    link: '',
    help: 'Unsharp mask: add back what a blur of this radius takes away.',
    params: [metres('radius', 'radius (m)', 9.75, 1, 1000, 1), num('amount', 'amount', 1, 0, 4, 0.05)],
  },
  round: {
    group: 'filter',
    name: 'round',
    by: 'ours (morphological opening)',
    link: '',
    help: 'Round over peaks and crests narrower than a rolling ball; everything else stays exactly as it is.',
    params: [metres('radius', 'radius (m)', 15, 0.3, 250, 0.1), num('amount', 'amount', 1, 0, 1, 0.01)],
  },
  // ---- merges ----
  blend: {
    group: 'merge',
    name: 'blend',
    by: 'ours',
    link: '',
    help: 'Mix the two lands by weight.',
    params: [num('weight', 'weight', 0.5, 0, 1, 0.01)],
  },
  detail: {
    group: 'merge',
    name: 'detail',
    by: 'ours',
    link: '',
    help: "Keep this land's big shapes, add the fine detail of the other land.",
    params: [metres('cutoff', 'cutoff (size, m)', 24.75, 2.5, 1000, 5), num('strength', 'strength', 1, 0, 3, 0.05)],
  },
  regions: {
    group: 'merge',
    name: 'regions',
    seeded: true,
    by: 'ours',
    link: '',
    help: 'Use one land in some areas and the other elsewhere, with a soft border.',
    params: [
      metres('cell', 'region size (m)', 600, 50, 12500, 50),
      num('balance', 'balance', 0.5, 0, 1, 0.01),
      num('softness', 'edge softness', 0.05, 0.005, 0.3, 0.005),
    ],
  },
  union: {
    group: 'merge',
    name: 'union',
    multi: true,
    by: 'ours',
    link: '',
    help: 'Join this land with several others: the highest wins (max), the lowest wins (min), or add or average them. Softness rounds the seam of max and min.',
    params: [
      choice('how', 'how', 'max', ['max', 'min', 'sum', 'mean']),
      num('softness', 'softness', 0.1, 0, 0.5, 0.01),
    ],
  },
  scatter: {
    group: 'merge',
    name: 'scatter',
    seeded: true,
    by: 'ours',
    link: '',
    help: "Place copies of the other land, spread out by spacing (in m) inside the other land's own distance and angle ranges (the whole land if it has none; the same places at any size, a bigger land only adds more); a range of spacing gives each centre its own. Evenness 0 is plain random and gappy, 1 fills as evenly as spacing allows. Any other value of the other land may be a range, so each copy differs.",
    params: [
      metres('spacing', 'spacing (m)', 112.5, 10, 7500, 5),
      num('evenness', 'evenness', 0.6, 0, 1, 0.01),
      choice('how', 'how', 'max', ['max', 'sum']),
      num('softness', 'softness', 0.02, 0, 0.2, 0.005),
    ],
  },
  multiply: {
    group: 'merge',
    name: 'multiply',
    by: 'ours',
    link: '',
    help: "Scale this land by the other, which counts as a plain factor (as a share of its own declared height (the height its first step gives: a plain factor 0..1, an island of height 1 is a mask): the other's low places pull it down.",
    params: [num('strength', 'strength', 1, 0, 1, 0.01)],
  },
  mask: {
    group: 'merge',
    name: 'mask',
    by: 'ours',
    link: '',
    help: "The other land, as a plain factor (1 m of height is 1), (a share of its own declared height) decides where this land's relief shows; elsewhere it is smoothed flat.",
    params: [num('strength', 'strength', 1, 0, 1, 0.01)],
  },
  carve: {
    group: 'merge',
    name: 'carve',
    by: 'ours, after Génevaux et al.',
    link: '',
    help: "Cut the other land's shape down into this one (canyons, riverbeds); it only ever lowers the ground. Depth is the share of the other land's height cut away (1 cuts all of it).",
    params: [num('depth', 'depth (share of the other land)', 0.3, 0, 1, 0.01)],
  },
  replace: {
    group: 'merge',
    name: 'replace',
    by: 'ours',
    link: '',
    help: 'Use the other land where this land is steeper than slope (degrees), or higher than height (metres), with a soft edge (how mix), or add the other land there (how sum). 90 degrees and 8000 m turn a test off.',
    params: [
      { ...num('slope', 'slope (degrees)', 27, 0, 90, 1), off: 90 },
      { ...num('height', 'height (m)', 8000, -4000, 8000, 1), off: 8000 },
      num('softness', 'softness', 0.2, 0.01, 1, 0.01),
      choice('how', 'how', 'mix', ['mix', 'sum']),
    ],
  },
  warp: {
    group: 'merge',
    name: 'warp',
    by: 'ours',
    link: '',
    help: "The other land's slopes bend this land's ground, like a flow; strength is the shift in metres for a slope of 1.",
    params: [metres('strength', 'strength (m)', 60, 0, 750, 5)],
  },
} as const satisfies Record<string, OpDef>;

/** what the ground is: a step's `material` is one of these words (an empty land is soil); the scene's `materials` table (materials.ts) gives each its colour */
export const MATERIALS = ['soil', 'rock', 'snow', 'grass'] as const;
export type MaterialName = (typeof MATERIALS)[number];
export const isMaterial = (x: unknown): x is MaterialName => MATERIALS.includes(x as MaterialName);

export type Op = keyof typeof OPS;
type ParamOf<K extends Op> = (typeof OPS)[K]['params'][number];
type ValueOf<P> =
  P extends Choice<string, infer O>
    ? O
    : P extends Points
      ? readonly Point[] | readonly Course[]
      : P extends Num
        ? number | Range
        : never;
/** a step of op K: its values are flat on it, each by its name; a merge takes `with`, a list of lands (one for most, several for a union) */
type StepOf<K extends Op> = {
  op: K;
  seed?: number;
  off?: boolean;
  /** what the step's result is made of (any op): see MATERIALS */
  material?: MaterialName;
  with?: Land[];
} & { [P in ParamOf<K> as P['n']]?: ValueOf<P> };
/** a step: one shape for each op, told apart by its `op` */
export type Step = { [K in Op]: StepOf<K> }[Op];
export type Land = Step[];
export type Value = number | Range | string | readonly Point[] | readonly Course[];

/** what a scatter copies when it is given nothing to copy */
export const DEFAULT_WITH_OF: Partial<Record<Op, Land>> = {
  scatter: [{ op: 'cone', seed: 0, distance: [0, 600], angle: [0, 360], radius: [300, 675], height: [0.4, 1] }],
};

export const GROUP_NAMES: Record<OpDef['group'], string> = { source: 'Sources', filter: 'Filters', merge: 'Merges' };
/** the op's definition, or undefined for a word that is no op (a config from outside may hold any) */
export const opOf = (op: string): OpDef | undefined => (OPS as Record<string, OpDef>)[op];
/** a word that is an op */
export const isOp = (x: string): x is Op => Object.hasOwn(OPS, x);
export const isRange = (x: unknown): x is Range => Array.isArray(x) && x.length === 2;
/** the step's params, in uniform order (none for a word that is no op) */
export const stepParams = (st: { op: string }): readonly Param[] => opOf(st.op)?.params ?? [];
/** the step's value by its name (what it holds, or nothing: the default is the param's); the name is read at run time, so the type is the language's own, not a step's field */
export const valueAt = (st: Step, name: string): Value | undefined => Reflect.get(st, name);
export function valueIn(st: Step, q: Num): number | Range | undefined;
export function valueIn(st: Step, q: Choice): string | undefined;
export function valueIn(st: Step, q: Param): Value | undefined;
export function valueIn(st: Step, q: Param): Value | undefined {
  return valueAt(st, q.n);
}
/** a step of this op with nothing else on it: the values are set by name, after, from the op's params (a union is built from a key at run time, so this is the one place the type is asserted) */
export const blank = (op: Op): Step => ({ op }) as Step;
export const setValue = (st: Step, q: Param, v: Value): void => {
  Reflect.set(st, q.n, v);
};
export const landName = (list: Land): string =>
  list.map((st) => st.op + (st.with ? ` (${st.with.map(landName).join(' | ')})` : '')).join(' > ');

// ---- saying a land in plain words (the sheet's rows; pure) ----
const unitOf = (q: Param): string => (/\bm\)/.test(q.label) ? ' m' : /degrees/.test(q.label) ? '°' : '');
const digits = (q: Num) => (String(q.step).split('.')[1] ?? '').length;
const minus = (x: number, q: Num) => String(+x.toFixed(Math.max(2, digits(q)))).replace('-', '−');
const numQ = (op: Op, n: string): Num => {
  const q = OPS[op].params.find((p) => p.n === n);
  if (q?.kind !== 'num') throw new Error(`language: ${op} has no number ${n}`);
  return q;
};
const pointsOf = (st: Step, q: Points): readonly Point[] => {
  const v = valueIn(st, q);
  return typeof v === 'object' && !isRange(v) && !isCourses(v) ? v : [];
};
const sayPoints = (st: Step): string => {
  const v = valueAt(st, 'points');
  if (isCourses(v)) return `${v.length} course${v.length === 1 ? '' : 's'}`;
  const k = pointsOf(st, OPS.path.params[0]).length;
  return `${k} point${k === 1 ? '' : 's'}`;
};
const choiceQ = (op: Op, n: string): Choice => {
  const q = OPS[op].params.find((p) => p.n === n);
  if (q?.kind !== 'choice') throw new Error(`language: ${op} has no choice ${n}`);
  return q;
};
/** a number of a step with its unit, the param's default when the step holds none: "150–210 m", "30°", "0.5" */
const sayNum = (st: Step, q: Num): string => {
  const v = valueIn(st, q) ?? q.def;
  return (isRange(v) ? `${minus(v[0], q)}–${minus(v[1], q)}` : minus(v, q)) + unitOf(q);
};
const HOW: Record<string, string> = { max: 'highest wins', min: 'lowest wins', sum: 'added', mean: 'averaged' };

/** one plain phrase for a step, its values in words: one template per op; a test that is off is left out; the step's material is shown beside it by the row */
export function say(st: Step): string {
  const q = (k: string) => numQ(st.op, k);
  const n = (k: string) => sayNum(st, q(k));
  const w = (k: string) => valueIn(st, choiceQ(st.op, k)) ?? choiceQ(st.op, k).def;
  const how = () => HOW[w('how')] ?? w('how');
  const out = () => `${n('distance')} out at ${n('angle')}`;
  const val = (k: string) => Number(valueIn(st, q(k)) ?? q(k).def);
  switch (st.op) {
    case 'noise': {
      const extra = ['ridge', 'damping', 'warp', 'peaks'].filter((k) => val(k) > 0).map((k) => `, ${k} ${n(k)}`);
      return `Noise ${n('height')} high, ${n('scale')} features, ${n('octaves')} octaves, ${w('type')}${extra.join('')}`;
    }
    case 'cone':
      return `Cone ${n('radius')} radius, ${n('height')} high, ${out()}`;
    case 'flat':
      return `Flat at ${n('level')}`;
    case 'island':
      return `Island ${n('radius')} radius, ${n('height')} high, falloff ${n('falloff')}, ${out()}`;
    case 'path': {
      return `Path through ${sayPoints(st)}${st.with?.[0]?.length ? ` along the low ground of ${landName(st.with[0])}` : ''}, ${n('radius')} radius, ${n('height')} high${val('falloff') < 1 ? `, falloff ${n('falloff')}` : ''}, wandering ${n('amplitude')} in bends of ${n('scale')}`;
    }
    case 'sea':
      return `Sea beyond a coast of ${sayPoints(st)}, ${n('depth')} deep, beaches at ${n('slope')}${val('tideRange') > 0 ? `, tide ${n('tideRange')} in ${n('tidePeriod')} s` : ''}${val('swellHeight') > 0 ? `, swell ${n('swellHeight')} every ${n('swellPeriod')} s from ${n('swellDirection')}` : ''}`;
    case 'sector':
      return `Sector ${n('angle')}, ${n('distance')} out, edge ${n('edge')}`;
    case 'pin':
      return `Pin the land to ${sayPoints(st)}, reach ${n('radius')}`;
    case 'trench':
      return `Trench along ${sayPoints(st)}, ${n('width')} wide, ${n('depth')} deep at level ${n('level')}, radius ${n('radius')} each side`;
    case 'cells':
      return `Cells (${w('mode')}) ${n('scale')} across, ${n('height')} high${val('octaves') > 1 ? `, ${n('octaves')} octaves` : ''}`;
    case 'gullies':
      return `Gullies ${n('depth')} deep, widest ${n('scale')}${val('slope') > 0 ? `, on slopes over ${n('slope')}` : ''}`;
    case 'curve':
      return `Curve: power ${n('power')}, contrast ${n('contrast')}, about ${n('height')}`;
    case 'terraces':
      return `Terraces ${n('height')} tall, softness ${n('softness')}`;
    case 'blur':
      return `Blur ${n('radius')}`;
    case 'sharpen':
      return `Sharpen ${n('radius')}, amount ${n('amount')}`;
    case 'round':
      return `Round off peaks narrower than ${n('radius')}, amount ${n('amount')}`;
    case 'blend':
      return `Blend with the other land, weight ${n('weight')}`;
    case 'detail':
      return `Detail from the other land, finer than ${n('cutoff')}, strength ${n('strength')}`;
    case 'regions':
      return `Regions of ${n('cell')}, balance ${n('balance')}, edge softness ${n('softness')}`;
    case 'union': {
      const count = st.with?.length ?? 0;
      return `Union of ${count} ${count === 1 ? 'land' : 'lands'}, ${how()}`;
    }
    case 'scatter':
      return `Scatter copies of the other land ${n('spacing')} apart, evenness ${n('evenness')}, ${how()}`;
    case 'multiply':
      return `Multiply by the other land, strength ${n('strength')}`;
    case 'mask':
      return `Mask by the other land, strength ${n('strength')}`;
    case 'carve':
      return `Carve in the other land, depth ${n('depth')}`;
    case 'replace': {
      const tests = [
        ...(val('slope') === q('slope').off ? [] : [`steeper than ${n('slope')}`]),
        ...(val('height') === q('height').off ? [] : [`above ${n('height')}`]),
      ];
      return tests.length
        ? `Replace where ${tests.join(' or ')}${w('how') === 'sum' ? ', added' : ''}`
        : 'Replace nowhere (both tests off)';
    }
    case 'warp':
      return `Warp by the other land's slopes, ${n('strength')}`;
  }
}

/** a summary of several lands (a union's or a scatter's): "15 lands: cones, 0–1000 m out, 1.7–105 m high" */
export function sayLands(lands: readonly Land[]): string {
  const firsts = lands.map((l) => l[0]).filter((s): s is Step => !!s);
  const ops = [...new Set(firsts.map((s) => s.op))];
  const head = `${lands.length} land${lands.length === 1 ? '' : 's'}`;
  const op = ops[0];
  if (ops.length !== 1 || (op !== 'cone' && op !== 'island')) return `${head}: ${ops.join(', ')}`;
  const span = (k: string): string => {
    const q = numQ(op, k);
    const xs = firsts.flatMap((s) => {
      const v = valueIn(s, q) ?? q.def;
      return isRange(v) ? [...v] : [v];
    });
    const lo = Math.min(...xs);
    const hi = Math.max(...xs);
    return (lo === hi ? minus(lo, q) : `${minus(lo, q)}–${minus(hi, q)}`) + unitOf(q);
  };
  return `${head}: ${op}s, ${span('distance')} out, ${span('height')} high`;
}
