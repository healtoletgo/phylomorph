// language.js: the land language, as the page and the renderer share it: every op (its group, its values with their ranges, the piece that bakes it), and a few helpers. The page validates and
// edits with it; the renderer bakes from it. The values are metres (angles in degrees).
// ---- the language: land = [ step, ... ]; a step is { op, seed?, ...values, with? }. Sources start a land from nothing, filters turn the land so far into
// another, merges take a second land (`with`) and combine the two. Values are flat on the step. ----
// Each piece is our own GLSL, reading our values as uniforms (uV, in params order).
const P = (n, label, def, min, max, step, polar) => ({ n, label, def, min, max, step, ...(polar ? { polar } : {}) }); // polar: 'ring' (a distance range is a ring) or 'sector' (an angle range runs counter-clockwise, so [350, 10] crosses 0)
const DISTANCE = P('distance', 'distance (from the middle, in L)', 0, 0, 1, 0.01, 'ring'),
  ANGLE = P('angle', 'angle (degrees, 0 along +x, toward +z)', 0, 0, 360, 1, 'sector');
const SEL = (n, label, def, options) => ({ n, label, def, options });
const OPS = {
  // ---- sources ----
  noise: {
    group: 'source',
    name: 'noise',
    src: 'noise',
    seeded: true,
    by: 'ours',
    link: '',
    help: "Height noise, in metres: height is the amplitude of the first octave. Value or gradient lattice; roughness is each octave's height; ridge sharpens crests; damping calms steep slopes (Elevated); warp bends the domain; peaks put the detail on the high ground.",
    params: [
      SEL('type', 'type', 'gradient', ['value', 'gradient']),
      P('scale', 'scale (feature size, in L)', 0.27, 0.03, 3, 0.005),
      P('octaves', 'octaves', 5, 1, 10, 1),
      P('gain', 'roughness', 0.5, 0.05, 0.9, 0.01),
      P('ridge', 'ridge', 0, 0, 1, 0.01),
      P('damping', 'slope damping', 0, 0, 4, 0.1),
      P('warp', 'warp', 0, 0, 1, 0.01),
      P('peaks', 'peaks', 0, 0, 1, 0.01),
      P('height', 'height (m)', 250, 1, 4000, 1),
    ],
  },
  cone: {
    group: 'source',
    name: 'cone',
    src: 'cone',
    by: 'ours',
    link: '',
    help: 'One cone of land, put by its distance from the middle and its angle; the radius is in metres.',
    params: [
      DISTANCE,
      ANGLE,
      P('radius', 'radius (in L)', 0.9, 0.1, 2, 0.01),
      P('height', 'height (m)', 400, 1, 6000, 1),
    ],
  },
  flat: {
    group: 'source',
    name: 'flat',
    src: 'flat',
    by: 'ours',
    link: '',
    help: 'A plain level land: a start for scatter.',
    params: [P('level', 'level (m)', 0, -4000, 8000, 1)],
  },
  island: {
    group: 'source',
    name: 'island',
    src: 'island',
    by: 'ours',
    link: '',
    help: 'A round plateau that falls to nothing toward its edge; put by distance and angle like a cone. Multiply a land by an island of height 1 to let it fall into the sea.',
    params: [
      DISTANCE,
      ANGLE,
      P('radius', 'radius (in L)', 0.8, 0.1, 2, 0.01),
      P('falloff', 'falloff', 0.5, 0.05, 1, 0.01),
      P('height', 'height (m)', 1, 0.01, 6000, 0.01),
    ],
  },
  cells: {
    group: 'source',
    name: 'cells',
    src: 'cells',
    seeded: true,
    by: 'ours, after Worley and Quilez',
    link: 'https://iquilezles.org/articles/smoothvoronoi/',
    help: 'Cellular land (Worley). Basins ringed by ridges; sharp ridgelines between cells; or flat-topped mesas with soft cliffs.',
    params: [
      SEL('mode', 'mode', 'F2-F1', ['F1', 'F2-F1', 'smooth', 'peak']),
      P('scale', 'cell size (in L)', 0.2, 0.05, 2.5, 0.005),
      P('jitter', 'irregularity', 1, 0, 1, 0.01),
      P('sharpness', 'sharpness', 0.5, 0, 1, 0.01),
      P('branching', 'branching', 0.5, 0, 1, 0.01),
      P('height', 'height (m)', 200, 1, 4000, 1),
    ],
  },
  // ---- filters ----
  gullies: {
    group: 'filter',
    name: 'gullies',
    own: 'gullies',
    seeded: true,
    by: 'ours',
    link: '',
    help: 'Gullies cut down the slopes: slope-aligned stripes, finer octaves following the coarser (branching), only on faces steeper than slope.',
    params: [
      P('scale', 'scale (widest gullies, in L)', 0.3, 0.06, 1, 0.005),
      P('octaves', 'octaves', 4, 1, 8, 1),
      P('gain', 'roughness', 0.5, 0.2, 0.8, 0.01),
      P('depth', 'depth (m)', 20, 0, 200, 1),
      P('slope', 'slope (degrees)', 0, 0, 60, 1),
      P('sharpness', 'sharpness', 0.5, 0, 1, 0.01),
      P('branching', 'branching', 0.5, 0, 1, 0.01),
    ],
  },
  curve: {
    group: 'filter',
    name: 'curve',
    own: 'curve',
    by: 'ours',
    link: '',
    help: 'Bend the heights: power lifts or sinks the middle, contrast stretches around it. Both work on heights as a fraction of height (m), the height that stays where it is.',
    params: [
      P('power', 'power', 1, 0.3, 3, 0.05),
      P('contrast', 'contrast', 1, 0, 2.5, 0.05),
      P('height', 'height (m)', 400, 1, 4000, 1),
    ],
  },
  terraces: {
    group: 'filter',
    name: 'terraces',
    own: 'terraces',
    by: 'ours',
    link: '',
    help: 'Cut the land into level steps, each height (m) tall; softness rounds the risers.',
    params: [P('height', 'step height (m)', 60, 1, 1000, 1), P('softness', 'softness', 0.3, 0, 1, 0.01)],
  },
  blur: {
    group: 'filter',
    name: 'blur',
    by: 'ours',
    link: '',
    help: 'Smooth the land; radius is in metres.',
    params: [P('radius', 'radius (in L)', 0.02, 0.002, 0.4, 0.001)],
  },
  sharpen: {
    group: 'filter',
    name: 'sharpen',
    by: 'ours',
    link: '',
    help: 'Unsharp mask: add back what a blur of this radius takes away.',
    params: [P('radius', 'radius (in L)', 0.013, 0.002, 0.4, 0.001), P('amount', 'amount', 1, 0, 4, 0.05)],
  },
  round: {
    group: 'filter',
    name: 'round',
    by: 'ours (morphological opening)',
    link: '',
    help: 'Round over peaks and crests narrower than a rolling ball; everything else stays exactly as it is.',
    params: [P('radius', 'radius (in L)', 0.02, 0.004, 0.1, 0.001), P('amount', 'amount', 1, 0, 1, 0.01)],
  },
  // ---- merges (each takes `with`: another land) ----
  blend: {
    group: 'merge',
    name: 'blend',
    mode: 0,
    by: 'ours',
    link: '',
    help: 'Mix the two lands by weight.',
    params: [P('weight', 'weight', 0.5, 0, 1, 0.01)],
  },
  detail: {
    group: 'merge',
    name: 'detail',
    mode: 1,
    by: 'ours',
    link: '',
    help: "Keep this land's big shapes, add the fine detail of the other land.",
    params: [P('cutoff', 'cutoff (size, in L)', 0.033, 0.005, 0.4, 0.005), P('strength', 'strength', 1, 0, 3, 0.05)],
  },
  regions: {
    group: 'merge',
    name: 'regions',
    mode: 2,
    seeded: true,
    by: 'ours',
    link: '',
    help: 'Use one land in some areas and the other elsewhere, with a soft border.',
    params: [
      P('cell', 'region size (in L)', 0.8, 0.1, 5, 0.05),
      P('balance', 'balance', 0.5, 0, 1, 0.01),
      P('softness', 'edge softness', 0.05, 0.005, 0.3, 0.005),
    ],
  },
  union: {
    group: 'merge',
    multi: true,
    name: 'union',
    mode: 3,
    by: 'ours',
    link: '',
    help: 'Join this land with several others: the highest wins (max), the lowest wins (min), or add or average them. Softness rounds the seam of max and min.',
    params: [SEL('how', 'how', 'max', ['max', 'min', 'sum', 'mean']), P('softness', 'softness', 0.1, 0, 0.5, 0.01)],
  },
  scatter: {
    group: 'merge',
    name: 'scatter',
    seeded: true,
    by: 'ours',
    link: '',
    defaultWith: [{ op: 'cone', seed: 0, distance: [0, 600], angle: [0, 360], radius: [300, 675], height: [0.4, 1] }],
    help: "Place copies of the other land, spread out by spacing (in m) inside the other land's own distance and angle ranges (the whole land if it has none; the same places at any size, a bigger land only adds more); a range of spacing gives each centre its own. Evenness 0 is plain random and gappy, 1 fills as evenly as spacing allows. Any other value of the other land may be a range, so each copy differs.",
    params: [
      P('spacing', 'spacing (in L)', 0.15, 0.02, 3, 0.005),
      P('evenness', 'evenness', 0.6, 0, 1, 0.01),
      SEL('how', 'how', 'max', ['max', 'sum']),
      P('softness', 'softness', 0.02, 0, 0.2, 0.005),
    ],
  },
  multiply: {
    group: 'merge',
    name: 'multiply',
    mode: 4,
    by: 'ours',
    link: '',
    help: "Scale this land by the other, which counts as a plain factor (as a share of its own declared height (the height its first step gives: a plain factor 0..1, an island of height 1 is a mask): the other's low places pull it down.",
    params: [P('strength', 'strength', 1, 0, 1, 0.01)],
  },
  mask: {
    group: 'merge',
    name: 'mask',
    mode: 5,
    by: 'ours',
    link: '',
    help: "The other land, as a plain factor (1 m of height is 1), (a share of its own declared height) decides where this land's relief shows; elsewhere it is smoothed flat.",
    params: [P('strength', 'strength', 1, 0, 1, 0.01)],
  },
  carve: {
    group: 'merge',
    name: 'carve',
    mode: 7,
    by: 'ours, after Génevaux et al.',
    link: '',
    help: "Cut the other land's shape down into this one (canyons, riverbeds); it only ever lowers the ground. Depth is the share of the other land's height cut away (1 cuts all of it).",
    params: [P('depth', 'depth (share of the other land)', 0.3, 0, 1, 0.01)],
  },
  replace: {
    group: 'merge',
    name: 'replace',
    mode: 8,
    by: 'ours',
    link: '',
    help: 'Use the other land where this land is steeper than slope (degrees), or higher than height (metres), with a soft edge. 90 degrees and 8000 m turn a test off.',
    params: [
      P('slope', 'slope (degrees)', 27, 0, 90, 1),
      P('height', 'height (m)', 8000, -4000, 8000, 1),
      P('softness', 'softness', 0.2, 0.01, 1, 0.01),
    ],
  },
  warp: {
    group: 'merge',
    name: 'warp',
    mode: 6,
    by: 'ours',
    link: '',
    help: "The other land's slopes bend this land's ground, like a flow; strength is the shift in metres for a slope of 1.",
    params: [P('strength', 'strength (in L)', 0.08, 0, 0.3, 0.005)],
  },
};
Object.entries(OPS).forEach(([k, d]) => {
  d.op = k;
  d.kind = k;
});
// lengths: the ops above were written in L (the land's radius); here each becomes metres, with the default at L = 750 m (size 1500), the least at L = 500 and the most at L = 2500
const nice = (x) => {
  const e = 10 ** Math.floor(Math.log10(x)),
    m = x / e;
  return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * e;
};
const LENGTHS = {
  noise: ['scale'],
  cells: ['scale'],
  gullies: ['scale'],
  cone: ['distance', 'radius'],
  island: ['distance', 'radius'],
  blur: ['radius'],
  sharpen: ['radius'],
  round: ['radius'],
  detail: ['cutoff'],
  regions: ['cell'],
  warp: ['strength'],
  scatter: ['spacing'],
};
for (const [k, names] of Object.entries(LENGTHS))
  for (const q of OPS[k].params)
    if (names.includes(q.n) && !q.m) {
      q.def = +(q.def * 750).toPrecision(4);
      q.min = Math.floor(q.min * 500 * 100) / 100;
      q.max = Math.round(q.max * 2500);
      q.step = Math.max(1, nice(q.step * 750));
      q.label = q.label.replace(/\(in L\)/, '(m)').replace(/, in L\)/, ', m)');
      q.m = true;
      q.min = Math.min(q.min, q.def);
      q.max = Math.max(q.max, q.def);
    }
const GROUP_NAMES = { source: 'Sources', filter: 'Filters', merge: 'Merges' };
export const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
export const isRange = (x) => Array.isArray(x) && x.length === 2;
export const isNum = (x) => typeof x === 'number' && Number.isFinite(x);
export const stepParams = (st) => OPS[st.op].params;
// the numbers a piece reads, in its params order (a choice is its index)
export const vals = (params, st) => params.map((q) => (q.options ? q.options.indexOf(st[q.n]) : st[q.n]));
export const landName = (list) =>
  list
    .map(
      (st) =>
        OPS[st.op].name +
        (st.with ? ` (${landName(st.with)})` : st.lands ? ` (${st.lands.map(landName).join(' | ')})` : ''),
    )
    .join(' > ');
export const nameOf = (c) => landName(c.land);
export { ANGLE, DISTANCE, GROUP_NAMES, OPS };
