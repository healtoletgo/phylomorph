// The ONE table of native prototypes. The checker, the Forms pane and compile.ts all read it:
// each prototype declares typed inputs (with defaults) and outputs, and which parts it accepts.
import { diag, fail } from './diagnostics.ts';
import type { Evaluator, Form } from './eval.ts';
import { pointOf } from './functions.ts';
import { q, space, type Value } from './values.ts';

export interface InputSpec {
  type: string; // "Length", "Spec<Length>", "List", ...
  required?: boolean;
  default?: (f: Form, ev: Evaluator) => Value;
  doc: string;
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
  inputs: Record<string, InputSpec>;
  outputs: Record<string, OutputSpec>;
}

const req = (type: string, doc: string): InputSpec => ({ type, required: true, doc });
const WHERE: InputSpec = req('Space', 'Where the form is.');
const entry = (
  name: string,
  doc: string,
  accepts: string[] | null,
  inputs: Record<string, InputSpec>,
  outputs: Record<string, OutputSpec> = {},
): Catalog => ({
  name,
  doc,
  accepts,
  inputs,
  outputs,
});
const leaf = (name: string, doc: string, extra: Record<string, InputSpec> = {}) =>
  entry(name, doc, [], { where: WHERE, ...extra });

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
      curvatureRadius: { type: 'Length', default: () => q(6371000, 'length'), doc: 'Radius of the reference surface.' },
      views: {
        type: 'List',
        default: () => ({ t: 'list', items: [] }),
        doc: 'Eye orientations: pan, tilt, fov. Never move the Eye.',
      },
    },
  ),
  entry(
    'coastline',
    'A coast: ordered anchors; land to the east, ocean to the west.',
    ['anchor'],
    {},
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
  ),
  leaf('anchor', 'One point on a coast.'),
  entry(
    'coastalTerrain',
    'Ground: relief parts, the coast, the river channel and the central constraint.',
    ['alpineRange', 'rollingHills', 'rockyHeadland', 'weatheredRock'],
    {
      where: WHERE,
      shoreline: req('Space', 'The coast course.'),
      channel: req('Space', 'The river channel.'),
      centralElevation: req('Length', 'Ground height at the Eye.'),
      offshoreSlope: req('Number', 'Seabed slope offshore.'),
      maxSeaDepth: req('Length', 'Deepest sea.'),
    },
    {
      surface: {
        type: 'Space',
        doc: 'The final supporting relief (symbolic until the compiled land).',
        compute: (f) => space({ kind: 'surface', owner: f.name }),
      },
    },
  ),
  entry(
    'alpineRange',
    'Mountains in a sector.',
    ['mountainSaddle', 'pointedSummit', 'layeredRidge', 'mountainSummit'],
    { where: WHERE },
  ),
  leaf('mountainSaddle', 'A pass between summits, at an authored height.'),
  leaf('pointedSummit', 'A pointed summit at an authored height.'),
  leaf('layeredRidge', 'A layered ridge crest at an authored height.'),
  leaf('mountainSummit', 'A rounded summit at an authored height.'),
  entry(
    'rollingHills',
    'Rolling relief shaped by controls and crests.',
    ['elevationControl', 'hillCrest', 'weatheredRock'],
    { where: WHERE },
  ),
  leaf('elevationControl', 'A sparse height constraint on relief.'),
  leaf('hillCrest', 'A hill crest at an authored height.'),
  entry('rockyHeadland', 'A rocky headland.', ['hillCrest', 'weatheredRock'], { where: WHERE }),
  leaf('weatheredRock', 'One rock.', { height: req('Length', 'Height.'), width: req('Length', 'Width.') }),
  entry(
    'riverForm',
    'A river: course, water, wake rocks.',
    ['riverCourse', 'weatheredRock', 'turbulentWater', 'stillness', 'rockWakes'],
    {
      where: WHERE,
      color: req('Color', 'Water colour.'),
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
  ),
  entry(
    'riverCourse',
    'Ordered sections, upstream to downstream.',
    ['riverSection'],
    {},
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
  ),
  leaf('riverSection', 'A cross-section of the river.', {
    width: req('Length', 'Full water width.'),
    depth: req('Length', 'Centre depth.'),
    valleyHalfWidth: req('Length', 'Half the valley width.'),
  }),
  leaf('turbulentWater', 'Fast, broken water.'),
  leaf('stillness', 'Calm water.'),
  leaf('rockWakes', 'Wakes behind obstacles.', { obstacles: req('List', 'The rocks that make wakes.') }),
  leaf('grass', 'Continuous grass.', {
    height: req('Spec<Length>', 'Blade height.'),
    tuftWidth: req('Spec<Length>', 'Tuft width.'),
    color: req('Color', 'Colour.'),
    number: req('Number', 'The one number of this procedural thing.'),
  }),
  leaf('oceanForm', 'The ocean.', { level: req('Length', 'Sea level.'), color: req('Color', 'Colour.') }),
  leaf('clearSky', 'A clear sky.', {
    horizonColor: req('Color', 'Colour at the horizon.'),
    zenithColor: req('Color', 'Colour overhead.'),
  }),
  entry(
    'woodlandForm',
    'Woodland: generated patches and particular trees (not drawn in this version).',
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
  ),
  leaf('woodlandPatch', 'A patch of generated trees.', {
    spacing: req('Length', 'Spacing.'),
    height: req('Spec<Length>', 'Tree height.'),
  }),
  leaf('pine', 'One pine.', {
    height: req('Length', 'Height.'),
    crownWidth: req('Length', 'Crown width.'),
    crownBase: req('Length', 'Crown base above ground.'),
  }),
  leaf('deciduousTree', 'One deciduous tree.', {
    height: req('Length', 'Height.'),
    crownWidth: req('Length', 'Crown width.'),
    crownBase: req('Length', 'Crown base above ground.'),
  }),
];

export const BY_NAME = new Map<string, Catalog>([
  [ROOT.name, ROOT],
  ...CATALOG.map((c): [string, Catalog] => [c.name, c]),
]);
