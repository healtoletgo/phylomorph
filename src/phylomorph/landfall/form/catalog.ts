// The ONE table of native prototypes. The checker, the Forms pane and compile.ts all read it:
// each prototype declares typed inputs (with defaults) and outputs, and which parts it accepts.

import {
  LOWERINGS,
  type Lowering,
  lowerCalm,
  lowerControl,
  lowerCrestPeak,
  lowerRapids,
  lowerRoundPeak,
  lowerSaddle,
} from '../lower.ts';
import { diag, fail } from './diagnostics.ts';
import type { Evaluator, Form } from './eval.ts';
import { pointOf } from './functions.ts';
import { q, space, type Value } from './values.ts';

export interface InputSpec {
  type: string; // "Length", "Spec<Length>", "List", ...
  required?: boolean;
  default?: (f: Form, ev: Evaluator) => Value;
  doc: string;
  /** false: the form language accepts it and nothing draws it yet (the checker warns when a source writes it) */
  drawn?: false;
}
export interface OutputSpec {
  type: string;
  doc: string;
  compute: (f: Form, ev: Evaluator) => Value;
}
export interface Catalog {
  name: string;
  doc: string;
  accepts: string[] | null; // names of prototypes accepted as parts; null = any
  /** true: the drawing reads exactly one form of this prototype, so a scene with two is a mistake the checker names */
  single?: true;
  /** false: the prototype is accepted and nothing draws it yet (the checker warns when a source uses it) */
  drawn?: false;
  /** what the prototype lowers to, stage by stage (lower.ts): its own part of the compiled world. Its numbers are its inputs, below */
  lower?: Lowering;
  inputs: Record<string, InputSpec>;
  outputs: Record<string, OutputSpec>;
}

type Flags = { single?: true; drawn?: false; lower?: Lowering };
/** a defaulted input: a number with its unit, which stays the unit of the number it replaced */
const def = (type: string, v: number, dim: 'length' | 'angle' | 'speed' | 'none', doc: string): InputSpec => ({
  type,
  default: () => q(v, dim),
  doc,
});
const length = (v: number, doc: string) => def('Length', v, 'length', doc);
const number = (v: number, doc: string) => def('Number', v, 'none', doc);
const angle = (v: number, doc: string) => def('Angle', v, 'angle', doc);
const rangeOf = (type: string, lo: number, hi: number, dim: 'length' | 'none', doc: string): InputSpec => ({
  type,
  default: () => ({ t: 'range', lo: q(lo, dim), hi: q(hi, dim) }),
  doc,
});
const req = (type: string, doc: string): InputSpec => ({ type, required: true, doc });
const WHERE: InputSpec = req('Space', 'Where the form is.');
const entry = (
  name: string,
  doc: string,
  accepts: string[] | null,
  inputs: Record<string, InputSpec>,
  outputs: Record<string, OutputSpec> = {},
  flags: Flags = {},
): Catalog => ({
  name,
  doc,
  accepts,
  inputs,
  outputs,
  ...flags,
});
/** a place that pins the ground to its authored height, over `radius` */
const PIN = (r: number): Record<string, InputSpec> => ({
  radius: length(r, 'The radius (m) over which the ground holds the height written at this place.'),
});
const NOT_DRAWN = { drawn: false } as const;
const lowers = (name: keyof typeof LOWERINGS, flags: Flags = {}): Flags => ({ ...flags, lower: LOWERINGS[name] });
const SINGLE = { single: true } as const;
const leaf = (name: string, doc: string, extra: Record<string, InputSpec> = {}, flags: Flags = {}) =>
  entry(name, doc, [], { where: WHERE, ...extra }, {}, flags);

function pointPart(ev: Evaluator, f: Form, owner: string) {
  const w = ev.input(f, 'where');
  const p = w.t === 'space' ? pointOf(w.s) : null;
  if (!p || p.h === undefined)
    fail(
      'not-a-point',
      f.span,
      `${owner} part "${f.name}" must be one point with a height.`,
      'Write where = atDatum(@bearing/distance/0m, level) or @bearing/distance/elevation.',
    );
  return { name: f.name.split('.').pop() ?? f.name, x: p.x, y: p.y, h: p.h };
}

export const ROOT: Catalog = entry('form', 'The empty root form; derive your own prototypes from it.', null, {});

export const CATALOG: Catalog[] = [
  entry(
    'world',
    'The whole scene around the fixed Eye.',
    ['coastline', 'coastalTerrain', 'riverForm', 'woodlandForm', 'grass', 'oceanForm', 'clearSky'],
    {
      where: WHERE,
      groundAtEye: req('Length', 'Supporting ground at the Eye, in the eye datum.'),
      seaLevel: req('Length', 'Sea level in the eye datum.'),
      curvatureRadius: {
        type: 'Length',
        default: () => q(6371000, 'length'),
        doc: 'Radius of the reference surface.',
        ...NOT_DRAWN,
      },
      views: {
        type: 'List',
        default: () => ({ t: 'list', items: [] }),
        doc: 'Eye orientations: pan, tilt, fov. Never move the Eye.',
      },
    },
    {},
    lowers('world', SINGLE),
  ),
  entry(
    'coastline',
    'A coast: ordered anchors; land to the east, ocean to the west.',
    ['anchor'],
    {
      bank: length(40, 'The land falls to sea level over this many metres each side of the coast.'),
      bedDepth: length(
        2,
        "The shore's trench bed lies this far under the sea, so the bank crosses sea level at about 1:20, not tangentially.",
      ),
    },
    {
      course: {
        type: 'Space',
        doc: 'The ordered coast curve: anchors south to north (x east, y north, h datum).',
        compute: (f, ev) =>
          space({
            kind: 'course',
            anchors: ev
              .partsOf(f)
              .filter((p) => p.native.name === 'anchor')
              .map((p) => pointPart(ev, p, 'A coastline')),
          }),
      },
    },
    lowers('coastline', SINGLE),
  ),
  leaf('anchor', 'One point on a coast.'),
  entry(
    'coastalTerrain',
    'Ground: relief parts, the coast, the river channel and the central constraint.',
    ['alpineRange', 'rollingHills', 'rockyHeadland', 'weatheredRock'],
    {
      where: WHERE,
      shoreline: { ...req('Space', 'The coast course.'), ...NOT_DRAWN },
      channel: { ...req('Space', 'The river channel.'), ...NOT_DRAWN },
      centralElevation: { ...req('Length', 'Ground height at the Eye.'), ...NOT_DRAWN },
      offshoreSlope: req('Number', 'Seabed slope offshore.'),
      maxSeaDepth: req('Length', 'Deepest sea.'),
      seaLip: length(
        30,
        "The sea side of the coast's first drop, steep: the land that stood there is under the water at once.",
      ),
      seaDepthLimit: length(500, "The deepest sea Terrain's sea step holds; maxSeaDepth is cut to it, with a note."),
      eyeRadius: length(12, 'The radius over which the ground at the Eye holds its height.'),
      pinRadius: length(150, 'The radius over which the pinned heights blend into the land around them.'),
      detailNumber: number(11, "The one number of the ground's fine relief (its noise)."),
      detailScale: length(90, 'Size of the finest relief: the noise features.'),
      detailOctaves: number(9, 'Octaves of the fine relief.'),
      detailGain: number(0.55, 'Gain from one octave of the fine relief to the next.'),
      detailHeight: length(5, 'Height of the fine relief.'),
      detailReach: length(6000, 'The fine relief fades out at this distance from the Eye.'),
      rockSlope: angle(32, 'Slope from which the ground is rock, not grass.'),
      rockSoftness: number(0.2, 'How gradually grass gives way to rock over the slope (0 sharp, 1 widest).'),
      snowLine: length(1700, 'Height (on the sea datum) from which the ground is snow.'),
      snowSoftness: number(0.3, 'How gradually the ground turns to snow over the height (0 sharp, 1 widest).'),
    },
    {
      surface: {
        type: 'Space',
        doc: 'The final supporting relief (symbolic until the compiled land).',
        compute: (f) => space({ kind: 'surface', owner: f.name }),
      },
    },
    lowers('coastalTerrain', SINGLE),
  ),
  entry(
    'alpineRange',
    'Mountains in a sector.',
    ['mountainSaddle', 'pointedSummit', 'layeredRidge', 'mountainSummit'],
    {
      where: WHERE,
      number: number(4, 'The one number of this procedural thing: where its masses stand (a sub-stream per part).'),
      massSpacing: length(2600, "Mean distance between the range's masses."),
      massEvenness: number(0.35, 'How evenly the masses are spaced (0 at random, 1 on a grid).'),
      massRadius: rangeOf('Spec<Length>', 1800, 3200, 'length', 'Radius of a mass at its foot.'),
      massHeight: rangeOf('Spec<Number>', 0.55, 1.05, 'none', 'Height of a mass, as a share of the tallest summit.'),
      massReachIn: length(1500, 'Masses stand this much nearer the Eye than the nearest summit.'),
      massReachOut: length(3000, 'Masses stand this much farther from the Eye than the farthest summit.'),
      smoothing: length(120, 'Radius the masses are blurred over.'),
      curvePower: number(1.1, 'Power of the height curve: above 1 flattens the foothills.'),
      curveContrast: number(1.1, 'Contrast of the height curve.'),
      gullyScale: length(700, 'Size of the largest gullies.'),
      gullyOctaves: number(6, 'Octaves of gullies.'),
      gullyGain: number(0.5, 'Gain from one octave of gullies to the next.'),
      gullyDepth: number(0.1, 'Depth of the gullies, as a share of the tallest summit.'),
      gullySharpness: number(0.9, 'Sharpness of the gully edges.'),
      gullyBranching: number(0.6, 'How much the gullies branch.'),
      gullySlope: number(3, 'How steeply the gullies fall.'),
      roundRadius: length(40, 'Radius the gullied relief is rounded by.'),
      roundAmount: number(1, 'How much of the rounding is applied.'),
      edge: length(600, "Width over which the range's sector fades out at its edges."),
      ridgeRadius: length(1800, 'Radius of the crest that joins the summits to the saddle.'),
      ridgeScale: length(600, "Size of the crest's own variation."),
      ridgeFalloff: number(0.8, "How the crest's height falls off from its line."),
    },
    {},
    lowers('alpineRange', SINGLE),
  ),
  leaf('mountainSaddle', 'A pass between summits, at an authored height.', PIN(1200), { lower: lowerSaddle }),
  leaf('pointedSummit', 'A pointed summit at an authored height.', PIN(1200), { lower: lowerCrestPeak }),
  leaf('layeredRidge', 'A layered ridge crest at an authored height.', PIN(1200), { lower: lowerCrestPeak }),
  leaf('mountainSummit', 'A rounded summit at an authored height.', PIN(1200), { lower: lowerRoundPeak }),
  entry(
    'rollingHills',
    'Rolling relief shaped by controls and crests.',
    ['elevationControl', 'hillCrest', 'weatheredRock'],
    { where: WHERE },
  ),
  leaf('elevationControl', 'A sparse height constraint on relief.', PIN(40), { lower: lowerControl }),
  leaf('hillCrest', 'A hill crest at an authored height.', PIN(40), { lower: lowerControl }),
  entry('rockyHeadland', 'A rocky headland.', ['hillCrest', 'weatheredRock'], { where: WHERE }),
  leaf(
    'weatheredRock',
    'One rock.',
    {
      height: req('Length', 'Height.'),
      width: req('Length', 'Width.'),
      number: {
        type: 'Number',
        default: () => ({ t: 'unset' }),
        doc: "The one number of this procedural thing, which fixes its shape. Unwritten, the shape follows the rock's path (renaming a part reshapes it until parts have ids).",
      },
    },
    lowers('weatheredRock'),
  ),
  entry(
    'riverForm',
    'A river: course, water, wake rocks.',
    ['riverCourse', 'weatheredRock', 'turbulentWater', 'stillness', 'rockWakes'],
    {
      where: WHERE,
      color: { ...req('Color', 'Water colour.'), ...NOT_DRAWN },
      wakeMinRadius: length(0.5, 'The least radius (m) of the wake a rock makes, however narrow the rock.'),
    },
    {
      channel: {
        type: 'Space',
        doc: 'Channel cut by the course and sections only.',
        compute: (f) => space({ kind: 'channel', owner: f.name }),
      },
      meanSurface: {
        type: 'Space',
        doc: 'Baseline water surface.',
        compute: (f) => space({ kind: 'meanSurface', owner: f.name }),
      },
      wakeObstacles: {
        type: 'List',
        doc: 'Direct river-owned rocks (contact with water is decided by the compiled land).',
        compute: (f, ev) => ({
          t: 'list',
          items: ev
            .partsOf(f)
            .filter((p) => p.native.name === 'weatheredRock')
            .map((p) => ({ t: 'form', f: p })),
        }),
      },
    },
    lowers('riverForm'),
  ),
  entry(
    'riverCourse',
    'Ordered sections, upstream to downstream.',
    ['riverSection'],
    {
      mouthRunout: length(
        60,
        "The bed runs on out under the sea this many metres past the mouth, at the mouth's own width and depth, so the beach is cut through to the bed.",
      ),
      reachWidth: length(10, "The trench's width where a place gives none."),
      reachDepth: length(1, "The trench's depth where a place gives none."),
      reachRadius: length(30, "The trench's bank radius where a place gives none."),
      manningN: number(
        0.04,
        "Manning's roughness of the bed, for the discharge that holds the first reach at its level.",
      ),
      minSlope: number(0.0005, 'The least slope the discharge is figured on.'),
      minDepth: length(0.2, 'The least depth the discharge is figured on.'),
      bankMargin: length(
        12,
        'Margin of the bank (m) over which the water surface runs on at its level, under the land.',
      ),
    },
    {
      course: {
        type: 'Space',
        doc: 'The ordered river sections (x east, y north, h water level).',
        compute: (f, ev) =>
          space({
            kind: 'riverCourse',
            sections: ev
              .partsOf(f)
              .filter((p) => p.native.name === 'riverSection')
              .map((p, i, all) => {
                const s = {
                  ...pointPart(ev, p, 'A river course'),
                  width: (ev.input(p, 'width') as { v: number }).v,
                  depth: (ev.input(p, 'depth') as { v: number }).v,
                  valleyHalfWidth: (ev.input(p, 'valleyHalfWidth') as { v: number }).v,
                };
                // a river runs downhill: a level that rises downstream is the author's mistake (reported here, never clamped)
                const before = i > 0 ? all[i - 1] : undefined;
                if (before) {
                  const up = pointPart(ev, before, 'A river course').h;
                  if (s.h > up)
                    ev.report(
                      diag(
                        'level-rises',
                        p.span,
                        `River section "${s.name}" is at ${s.h} m, above the section upstream of it (${up} m): the river would run uphill.`,
                        'Write a level at or below the one before it; sections run upstream to downstream. A bed may rise (a shallower depth), the level may not.',
                      ),
                    );
                }
                return s;
              }),
          }),
      },
    },
    lowers('riverCourse', SINGLE),
  ),
  leaf('riverSection', 'A cross-section of the river.', {
    width: req('Length', 'Full water width.'),
    depth: req('Length', 'Centre depth.'),
    valleyHalfWidth: req('Length', 'Half the valley width.'),
  }),
  leaf('turbulentWater', 'Fast, broken water.', {}, { lower: lowerRapids }),
  leaf('stillness', 'Calm water.', {}, { lower: lowerCalm }),
  leaf('rockWakes', 'Wakes behind obstacles.', { obstacles: req('List', 'The rocks that make wakes.') }, NOT_DRAWN),
  leaf(
    'grass',
    'Continuous grass.',
    {
      height: req('Spec<Length>', 'Blade height.'),
      tuftWidth: { ...req('Spec<Length>', 'Tuft width.'), ...NOT_DRAWN },
      color: { ...req('Color', 'Colour.'), ...NOT_DRAWN },
      number: req('Number', 'The one number of this procedural thing.'),
    },
    lowers('grass', SINGLE),
  ),
  leaf(
    'oceanForm',
    'The ocean.',
    {
      level: {
        type: 'Length',
        default: (_f, ev) => ev.rootSeaLevel(),
        doc: "Sea level; the world's seaLevel when unwritten (writing a different one is a mistake the checker names).",
      },
      color: { ...req('Color', 'Colour.'), ...NOT_DRAWN },
    },
    lowers('oceanForm', SINGLE),
  ),
  leaf(
    'clearSky',
    'A clear sky.',
    {
      horizonColor: { ...req('Color', 'Colour at the horizon.'), ...NOT_DRAWN },
      zenithColor: { ...req('Color', 'Colour overhead.'), ...NOT_DRAWN },
      cumulus: number(0.12, 'Cover of cumulus cloud, 0 clear to 1 overcast.'),
      windSpeed: def('Speed', 3, 'speed', 'Wind speed (m/s).'),
      visibility: number(300, 'Visibility through the air, in km: how far haze veils the land.'),
    },
    lowers('clearSky', SINGLE),
  ),
  entry(
    'woodlandForm',
    'Woodland: generated patches and particular trees (not drawn yet).',
    ['woodlandPatch', 'pine', 'deciduousTree', 'weatheredRock'],
    {
      where: WHERE,
      number: req('Number', 'The one number of this procedural thing.'),
      crownRatio: req('Spec<Number>', 'Crown width over height.'),
      crownBaseRatio: req('Number', 'Crown base over height.'),
      generationSpace: {
        type: 'Space',
        default: (f, ev) => ev.input(f, 'where'),
        doc: 'Where generated trees may stand.',
      },
    },
    {},
    NOT_DRAWN,
  ),
  leaf(
    'woodlandPatch',
    'A patch of generated trees.',
    {
      spacing: req('Length', 'Spacing.'),
      height: req('Spec<Length>', 'Tree height.'),
    },
    NOT_DRAWN,
  ),
  leaf(
    'pine',
    'One pine.',
    {
      height: req('Length', 'Height.'),
      crownWidth: req('Length', 'Crown width.'),
      crownBase: req('Length', 'Crown base above ground.'),
    },
    NOT_DRAWN,
  ),
  leaf(
    'deciduousTree',
    'One deciduous tree.',
    {
      height: req('Length', 'Height.'),
      crownWidth: req('Length', 'Crown width.'),
      crownBase: req('Length', 'Crown base above ground.'),
    },
    NOT_DRAWN,
  ),
];

export const BY_NAME = new Map<string, Catalog>([
  [ROOT.name, ROOT],
  ...CATALOG.map((c): [string, Catalog] => [c.name, c]),
]);
