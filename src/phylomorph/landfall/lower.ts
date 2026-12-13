// lower.ts: what each catalog prototype lowers to. compile.ts runs STAGES in order, the graph of outputs
// (survey, base relief, relief, detail, course, ground, channel, material, margins, water, optics), and in each stage
// asks the lowering of the form's prototype (LOWERINGS, below, keyed by the prototype's name; the language's catalog does not
// know this file) for its part: Terrain `Land` steps, the water's sources, rocks, the sea. What a scene author means is an
// input of the prototype (form/catalog.ts), read here by name; Terrain's recipe settings are the constants below (meta/design/round6-review.md). There is no branch on a form's name or on its kind in the compiler (meta/design/engine-audit.md, round 6).
// The frame: the language is x east, y north, z up; Terrain's is Y up, -Z north, and its angle runs from +x toward +z, so a compass bearing b is angle (b + 270) mod 360.
import type { Disc, WaterSources as Sources } from '../terrain/sim.ts';
import type { Form } from './form/eval.ts';
import { pointOf } from './form/functions.ts';
import type { Forms } from './form/index.ts';
import type { SpaceNode, Value } from './form/values.ts';

export type Step = Record<string, unknown>;
export type Stage =
  | 'survey'
  | 'base'
  | 'relief'
  | 'detail'
  | 'course'
  | 'ground'
  | 'channel'
  | 'material'
  | 'margins'
  | 'water'
  | 'optics';
/** the dependency order: a stage reads only what earlier stages made */
export const STAGES: Stage[] = [
  'survey',
  'base',
  'relief',
  'detail',
  'course',
  'ground',
  'channel',
  'material',
  'margins',
  'water',
  'optics',
];
/** the stages whose contributions are Terrain `Land` steps, in the order the steps run */
export const LAND_STAGES: Stage[] = ['base', 'relief', 'detail', 'course', 'ground', 'channel', 'material', 'margins'];
export type Lowering = Partial<Record<Stage, (f: Form, path: string, c: Lowered) => void>>;

export type Polar = { distance: number; angle: number };
export type Rock = { x: number; z: number; height: number; width: number; number: number; path: string };
type Place = Polar & { h?: number | undefined };
type Peak = { p: Polar & { h: number }; crest: boolean; saddle: boolean };
type Section = { name: string; x: number; y: number; h: number; width: number; depth: number; valleyHalfWidth: number };

export const angleOf = (bearing: number) => (((bearing + 270) % 360) + 360) % 360;
export const round = (v: number, d = 1000) => Math.round(v * d) / d;
/** the one place the language's frame becomes Terrain's: x east, y north, h on the eye datum -> x, z (north is -z) and y up from the sea (h - seaLevel; undefined when h is) */
export const toTerrain = (x: number, y: number, h?: number, seaLevel = 0) => ({
  x,
  z: -y,
  y: h === undefined ? undefined : h - seaLevel,
});
const polarOf = (x: number, y: number): Polar => {
  const t = toTerrain(x, y);
  return {
    distance: round(Math.hypot(t.x, t.z)),
    angle: round(((((Math.atan2(t.z, t.x) * 180) / Math.PI) % 360) + 360) % 360, 1e4),
  };
};
/** Terrain's x, z of a place given by its distance and angle (the inverse of polarOf), through toTerrain */
const groundOf = (p: Polar) => {
  const b = ((p.angle - 270) * Math.PI) / 180;
  const t = toTerrain(p.distance * Math.sin(b), p.distance * Math.cos(b));
  return { x: t.x, z: t.z };
};
/** one number from a path: its characters' hash, as a real in [0, 1000). The fallback of a rock that writes no `number`: until parts have persistent ids, renaming or moving such a rock reshapes it (meta/design/engine-audit.md, round 2) */
const pathNumber = (path: string) => {
  let h = 2166136261;
  for (const c of path) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (h >>> 0) % 1000;
};
/** a disc written as expand(point, r): the point and the margin around it */
const discOf = (s: SpaceNode): { x: number; y: number; grow: number } | null => {
  if (s.kind === 'intersect') {
    for (const part of s.parts) {
      const d = discOf(part);
      if (d) return d;
    }
    return null;
  }
  if (s.kind !== 'expand') return null;
  const p = pointOf(s.of);
  return p ? { x: p.x, y: p.y, grow: s.by } : null;
};

/** what the lowerings share: the steps by stage, and the outputs earlier stages made for later ones */
export class Lowered {
  readonly steps = new Map<Stage, Step[]>();
  seaLevel: number | undefined;
  groundAtEye = 0;
  /** the sea's height above Terrain's sea (0) */
  sea = 0;
  sky: Record<string, unknown> | undefined;
  coast: Polar[] = [];
  coastAnchors: { x: number; y: number }[] = [];
  coastBank = 0;
  coastLevel = 0;
  /** the coast's trench, with the grass-free margin when one is asked */
  coastTrench: (bare?: number) => Step | undefined = () => undefined;
  controls: Place[] = [];
  peaks: Peak[] = [];
  pinRadius = new Map<Place, number>();
  sections: Section[] = [];
  course: (Polar & { width: number; depth: number; radius: number })[] = [];
  riverTrench: (bare?: number) => Step | undefined = () => undefined;
  rocks: (Rock & { form: Form })[] = [];
  sources: Sources = { rapids: [], calm: [], obstacles: [], river: [] };
  readonly F: Forms;
  readonly note: (s: string) => void;
  readonly state: { time: number; date: string; lat: number };
  constructor(F: Forms, note: (s: string) => void, state: { time: number; date: string; lat: number }) {
    this.F = F;
    this.note = note;
    this.state = state;
  }
  /** the height above Terrain's sea of a height on the eye datum */
  H = (h: number) => {
    if (this.seaLevel === undefined) throw new Error('landfall: the scene has no `world`');
    return h - this.seaLevel;
  };
  emit(stage: Stage, ...s: Step[]) {
    this.steps.set(stage, [...(this.steps.get(stage) ?? []), ...s]);
  }
  /** a member's value, or a thrown error carrying the form's path and the language's words */
  read(f: Form, name: string, path: string): Value {
    const r = this.F.get(f, name);
    if (!r.value)
      throw new Error(`landfall: ${path}.${name} could not be read: ${r.diagnostics.map((d) => d.message).join('; ')}`);
    return r.value;
  }
  num(f: Form, name: string, path: string): number {
    const v = this.read(f, name, path);
    if (v.t !== 'q') throw new Error(`landfall: ${path}.${name} is not a number`);
    return v.v;
  }
  /** the two ends of a range input (a plain number is a range of one value) */
  span(f: Form, name: string, path: string): [number, number] {
    const v = this.read(f, name, path);
    if (v.t === 'range') return [v.lo.v, v.hi.v];
    if (v.t !== 'q') throw new Error(`landfall: ${path}.${name} is not a number or a range`);
    return [v.v, v.v];
  }
  /** the place of a form, by its `where` (a point: its polar and height, or undefined) */
  placeOf(f: Form, path: string): Place | undefined {
    const w = this.read(f, 'where', path);
    const p = w.t === 'space' ? pointOf(w.s) : null;
    if (!p) return undefined;
    return { ...polarOf(p.x, p.y), h: p.h };
  }
}

// ---- Terrain's recipe settings: how the compiler cuts the land, not anything in a world (round6-review.md, finding 1)
const RECIPE = {
  // the mountains' masses: scattered, blurred, curved, gullied, rounded, then faded at the sector's edge
  massEvenness: 0.35,
  massReachIn: 1500,
  massReachOut: 3000,
  smoothing: 120,
  curvePower: 1.1,
  curveContrast: 1.1,
  gullyScale: 700,
  gullyOctaves: 6,
  gullyGain: 0.5,
  gullyDepth: 0.1,
  gullySharpness: 0.9,
  gullyBranching: 0.6,
  gullySlope: 3,
  roundRadius: 40,
  roundAmount: 1,
  edge: 600,
  ridgeScale: 600,
  ridgeFalloff: 0.8,
  // the ground's fine relief
  detailScale: 90,
  detailOctaves: 9,
  detailGain: 0.55,
  /** the fine relief fades out at this distance from the Eye. A fade by distance breaks the one-LOD rule (detail goes by footprint, round6-review.md finding 2): kept so the picture holds, to go when the bands land */
  detailReach: 6000,
  // the sea: a steep lip first so the mesh draws it, and the deepest sea Terrain's sea step holds
  seaLip: 30,
  seaDepthLimit: 500,
  // the river
  mouthRunout: 60,
  minSlope: 0.0005,
  minDepth: 0.2,
  wakeMinRadius: 0.5,
} as const;

// ---- the lowerings, one per prototype that draws

const world: Lowering = {
  survey: (f, path, c) => {
    c.seaLevel = c.num(f, 'seaLevel', path);
    c.groundAtEye = c.num(f, 'groundAtEye', path);
  },
  base: (_f, _p, c) => c.emit('base', { op: 'flat', level: round(c.H(c.groundAtEye)) }),
  // the pins: the ground at the Eye, and every written height of the summits and controls, built from the survey and owned by the world, so a scene with summits and no coastalTerrain still meets them
  ground: (f, path, c) => {
    const pin = (pl: Place & { h: number }, radius: number) => ({
      distance: pl.distance,
      angle: pl.angle,
      height: round(c.H(pl.h)),
      radius,
    });
    c.emit('ground', {
      op: 'pin',
      points: [
        { distance: 0, angle: 0, height: round(c.H(c.groundAtEye)), radius: c.num(f, 'eyeRadius', path) },
        ...c.controls.map((p) => pin(p as Place & { h: number }, c.pinRadius.get(p) as number)),
        ...c.peaks.map((a) => pin(a.p, c.pinRadius.get(a.p) as number)),
      ],
      radius: c.num(f, 'pinRadius', path),
    });
  },
  optics: (_f, _p, c) =>
    c.note("landfall: heights are on the eye datum without the earth's curvature (it drops 8 m at 10 km)"),
};

const coastline: Lowering = {
  survey: (f, path, c) => {
    const cs = c.read(f, 'course', path);
    if (!(cs.t === 'space' && cs.s.kind === 'course'))
      c.note(`landfall: ${path}.course is not a course: no coast is cut`);
    c.coastAnchors = cs.t === 'space' && cs.s.kind === 'course' ? cs.s.anchors : [];
    c.coast = c.coastAnchors.map((a) => polarOf(a.x, a.y));
    c.coastBank = c.num(f, 'bank', path);
    c.coastLevel = -c.num(f, 'bedDepth', path);
    c.coastTrench = (bare) =>
      c.coast.length >= 2
        ? {
            op: 'trench',
            points: c.coast.map((p) => ({ ...p, width: 0.01, depth: 0, level: c.coastLevel, radius: c.coastBank })),
            width: 0.01,
            depth: 0,
            level: c.coastLevel,
            radius: c.coastBank,
            ...(bare === undefined ? {} : { bare }),
          }
        : undefined;
  },
  // the land comes down to sea level at the coast (a trench with no bed; it never raises), BEFORE the pins so a headland's pinned height is still met exactly
  course: (_f, _p, c) => {
    const t = c.coastTrench();
    if (t) c.emit('course', t);
  },
};

/** a leaf that pins the ground at its place to its height, over its `radius` */
const pinned = (kind: 'control' | 'peak', flags: { crest?: boolean; saddle?: boolean } = {}): Lowering => ({
  survey: (f, path, c) => {
    const p = c.placeOf(f, path);
    if (p?.h === undefined) {
      c.note(
        `landfall: ${path} has no height in its where (write @bearing/distance/elevation): its height is not held`,
      );
      return;
    }
    const place = p as Place & { h: number };
    c.pinRadius.set(place, c.num(f, 'radius', path));
    if (kind === 'control') c.controls.push(place);
    else c.peaks.push({ p: place, crest: flags.crest ?? false, saddle: flags.saddle ?? false });
  },
});
const lowerControl = pinned('control');
const lowerSaddle = pinned('peak', { saddle: true });
const lowerCrestPeak = pinned('peak', { crest: true });
const lowerRoundPeak = pinned('peak');

const alpineRange: Lowering = {
  // Terrain's mountain character (scattered, blurred, curved, gullied, rounded) inside the sector, the authored summits then pinned to their heights
  relief: (f, path, c) => {
    const aw = c.read(f, 'where', path);
    const sector =
      aw.t === 'space' && aw.s.kind === 'polar' && aw.s.bearing && aw.s.distance
        ? { from: aw.s.bearing.lo, to: aw.s.bearing.hi, near: aw.s.distance.lo, far: aw.s.distance.hi }
        : undefined;
    if (!sector) {
      c.note('landfall: the alpine range has no sector (bearings and distances), so no mountains are drawn');
      return;
    }
    const n = (name: string) => c.num(f, name, path);
    const tallest = Math.max(...c.peaks.map((a) => c.H(a.p.h)), 0);
    if (tallest <= 0)
      c.note(
        'landfall: the alpine range has no summit above the sea, so its masses have no height and no mountains are drawn',
      );
    // the masses stand where the authored summits do (their distances, widened), not out to the sector's edge
    const nearest = Math.min(...c.peaks.map((a) => a.p.distance), sector.far);
    const farthest = Math.max(...c.peaks.map((a) => a.p.distance), 0);
    const [radiusLo, radiusHi] = c.span(f, 'massRadius', path);
    const [heightLo, heightHi] = c.span(f, 'massHeight', path);
    const from = angleOf(sector.from);
    const to = angleOf(sector.to);
    c.emit('relief', {
      op: 'union',
      how: 'max',
      softness: 0,
      with: [
        [
          { op: 'flat', level: 0 },
          {
            op: 'scatter',
            seed: n('number'),
            spacing: n('massSpacing'),
            evenness: RECIPE.massEvenness,
            how: 'max',
            softness: 0.02,
            with: [
              [
                {
                  op: 'cone',
                  seed: 0,
                  distance: [
                    Math.max(sector.near, nearest - RECIPE.massReachIn),
                    Math.min(sector.far, farthest + RECIPE.massReachOut),
                  ],
                  angle: [from, to],
                  radius: [radiusLo, radiusHi],
                  height: [heightLo * tallest, heightHi * tallest],
                },
              ],
            ],
          },
          { op: 'blur', radius: RECIPE.smoothing },
          { op: 'curve', power: RECIPE.curvePower, contrast: RECIPE.curveContrast, height: tallest },
          {
            op: 'gullies',
            seed: 0,
            scale: RECIPE.gullyScale,
            octaves: RECIPE.gullyOctaves,
            gain: RECIPE.gullyGain,
            depth: RECIPE.gullyDepth * tallest,
            sharpness: RECIPE.gullySharpness,
            branching: RECIPE.gullyBranching,
            slope: RECIPE.gullySlope,
          },
          { op: 'round', radius: RECIPE.roundRadius, amount: RECIPE.roundAmount },
          {
            op: 'multiply',
            strength: 1,
            with: [
              [{ op: 'sector', distance: [sector.near, sector.far], angle: [from, to], edge: RECIPE.edge, height: 1 }],
            ],
          },
        ],
      ],
    });
    // the ridge: a continuous crest from the two neighbouring summits west to the saddle, at the lower summit's height, so the saddle (pinned low, after) is a dip in it and not a gap in nothing
    const summits = c.peaks.filter((a) => a.crest);
    const saddles = c.peaks.filter((a) => a.saddle);
    const saddle = saddles[0];
    if (saddles.length > 1)
      c.note(`landfall: the range has ${saddles.length} saddles; the ridge runs to the first one, "the" saddle`);
    if (saddle && summits.length >= 1)
      c.emit('relief', {
        op: 'union',
        how: 'max',
        softness: 0,
        with: [
          [
            {
              op: 'path',
              seed: 0,
              points: [...summits.map((a) => a.p).sort((p, q) => q.angle - p.angle), saddle.p].map((p) => ({
                distance: p.distance,
                angle: p.angle,
              })),
              radius: n('ridgeRadius'),
              scale: RECIPE.ridgeScale,
              amplitude: 0,
              height: Math.min(...summits.map((a) => c.H(a.p.h))),
              falloff: RECIPE.ridgeFalloff,
              fillet: 0,
            },
          ],
        ],
      });
  },
};

// the ground's own relief under the mountains, its pins, the sea, and its materials (grass everywhere, rock on steep ground, snow high up). Slope 90 and the height range are "everywhere".
const EVERYWHERE = { slope: 90, low: -4000, high: 8000 };
const coastalTerrain: Lowering = {
  detail: (f, path, c) => {
    const n = (name: string) => c.num(f, name, path);
    c.emit('detail', {
      op: 'union',
      how: 'sum',
      softness: 0,
      with: [
        [
          {
            op: 'noise',
            seed: n('detailNumber'),
            type: 'gradient',
            scale: RECIPE.detailScale,
            octaves: RECIPE.detailOctaves,
            gain: RECIPE.detailGain,
            height: n('detailHeight'),
          },
          {
            op: 'multiply',
            strength: 1,
            with: [[{ op: 'island', distance: 0, angle: 0, radius: RECIPE.detailReach, falloff: 1, height: 1 }]],
          },
        ],
      ],
    });
  },
  ground: (f, path, c) => {
    const n = (name: string) => c.num(f, name, path);
    if (c.coast.length >= 2) {
      const maxSeaDepth = n('maxSeaDepth');
      const limit = RECIPE.seaDepthLimit;
      if (maxSeaDepth > limit)
        c.note(`landfall: maxSeaDepth is ${maxSeaDepth} m, the sea step holds ${limit} m: used ${limit}`);
      const beach = round((Math.atan(n('offshoreSlope')) * 180) / Math.PI, 100);
      c.emit('ground', {
        op: 'union',
        how: 'sum',
        softness: 0,
        with: [
          // a lip first: the sea side of the coast is brought under the water, whatever the land there stood at (the beach's cut is measured from the land, and the land stood up to 17 m); gentle enough that the land mesh draws it without steps
          [{ op: 'sea', points: c.coast, depth: RECIPE.seaLip, slope: 60 }],
          [{ op: 'sea', points: c.coast, depth: Math.min(limit, maxSeaDepth), slope: beach }],
        ],
      });
    }
  },
  material: (f, path, c) => {
    const n = (name: string) => c.num(f, name, path);
    const cover = (material: string, slope: number, height: number, softness: number) =>
      c.emit('material', {
        op: 'replace',
        slope,
        height,
        softness,
        how: 'sum',
        with: [[{ op: 'flat', level: 0, material }]],
      });
    cover('grass', EVERYWHERE.slope, EVERYWHERE.low, 0.01);
    cover('rock', n('rockSlope'), EVERYWHERE.high, n('rockSoftness'));
    cover('snow', EVERYWHERE.slope, n('snowLine'), n('snowSoftness'));
  },
};

const weatheredRock: Lowering = {
  survey: (f, path, c) => {
    const p = c.placeOf(f, path);
    if (!p) {
      c.note(`landfall: ${path} (a rock) is not at one point: it is not drawn`);
      return;
    }
    const n = c.read(f, 'number', path);
    c.rocks.push({
      ...p,
      height: c.num(f, 'height', path),
      width: c.num(f, 'width', path),
      path,
      form: f,
      number: n.t === 'q' ? n.v : pathNumber(path),
      ...groundOf(p),
    });
  },
};

const riverCourse: Lowering = {
  survey: (f, path, c) => {
    const rv = c.read(f, 'course', path);
    if (!(rv.t === 'space' && rv.s.kind === 'riverCourse'))
      c.note(`landfall: ${path}.course is not a river course: no river is cut`);
    c.sections = rv.t === 'space' && rv.s.kind === 'riverCourse' ? rv.s.sections : [];
    const reach = c.sections.map((s) => ({
      ...polarOf(s.x, s.y),
      width: s.width,
      depth: s.depth,
      radius: s.valleyHalfWidth,
    }));
    // the bed runs on out under the sea, one more place `mouthRunout` m on along the last reach at the mouth's own width and depth, so the beach the coast leaves at sea level on both sides of the mouth is cut through to the bed and no flat or islet stands in the water
    const last = c.sections[c.sections.length - 1];
    const prev = c.sections[c.sections.length - 2];
    const run = last && prev ? Math.hypot(last.x - prev.x, last.y - prev.y) : 0;
    const runout = RECIPE.mouthRunout;
    c.course =
      last && prev && run > 0
        ? [
            ...reach,
            {
              ...polarOf(last.x + ((last.x - prev.x) / run) * runout, last.y + ((last.y - prev.y) / run) * runout),
              width: last.width,
              depth: last.depth,
              radius: last.valleyHalfWidth,
            },
          ]
        : reach;
    // the river's discharge (m3/s), the trench's input: the flow that holds the first reach at its written level, by Manning's law (roughness n, the depth for the hydraulic radius, the slope of the first two sections), over the bed's area (2/3 width depth)
    const n = c.num(f, 'manningN', path);
    const { minSlope, minDepth } = RECIPE;
    const discharge = () => {
      const [head, next] = c.sections;
      if (!head || !next) return 0;
      const slope = Math.max(
        minSlope,
        (c.H(head.h) - c.H(next.h)) / Math.max(1, Math.hypot(next.x - head.x, next.y - head.y)),
      );
      const d = Math.max(head.depth, minDepth);
      return round((2 / 3) * head.width * d * ((d ** (2 / 3) * Math.sqrt(slope)) / n), 2);
    };
    c.riverTrench = (bare) =>
      c.course.length >= 2
        ? {
            op: 'trench',
            points: c.course,
            // the trench's own width, depth and radius are read from each place of the course; these only fill the step's required fields
            width: 10,
            depth: 1,
            radius: 30,
            ...(bare === undefined ? {} : { bare }),
            discharge: discharge(),
          }
        : undefined;
  },
  channel: (_f, _p, c) => {
    // a check, not a level: within the coast's bank band the coast's trench cuts the land down to its bed, so a section standing above that has banks lower than its level (the water would stand over its banks); it is named, nothing is changed
    const toCoast = (x: number, y: number) => {
      let best = Number.POSITIVE_INFINITY;
      for (let i = 0; i + 1 < c.coastAnchors.length; i++) {
        const a = c.coastAnchors[i] as { x: number; y: number };
        const b = c.coastAnchors[i + 1] as { x: number; y: number };
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const l2 = dx * dx + dy * dy;
        const t = l2 > 0 ? Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / l2)) : 0;
        best = Math.min(best, Math.hypot(x - (a.x + t * dx), y - (a.y + t * dy)));
      }
      return best;
    };
    for (const s of c.sections)
      if (c.H(s.h) > c.coastLevel && toCoast(s.x, s.y) < c.coastBank + s.width / 2)
        c.note(
          `landfall: river section "${s.name}" is at level ${round(c.H(s.h))} m but stands within the coast's bank band, where the land is cut to ${c.coastLevel} m: its banks are lower than its water`,
        );
    const t = c.riverTrench();
    if (t) c.emit('channel', t);
  },
  // the river's water: its sections' places, the level its surface stands at (above Terrain's sea) and half its width and a margin of the bank over which the surface runs on at that level, under the land (the shore is cut by the land, per fragment)
  water: (f, path, c) => {
    const margin = c.num(f, 'bankMargin', path);
    c.sources.river = c.course.map((p) => ({
      ...groundOf(p),
      level: 0, // the ground's, once the land is baked (groundRiver)
      half: p.width / 2 + margin,
      w: p.width / 2,
      depth: p.depth,
    }));
  },
};

/** a form that disturbs the near water, a disc written expand(point, r) in its own `where`; the disc grows by the width of the river section at that place */
const disturbs = (target: 'rapids' | 'calm', kind: string): Lowering => ({
  water: (f, path, c) => {
    const w = c.read(f, 'where', path);
    const d = w.t === 'space' ? discOf(w.s) : null;
    if (!d) {
      c.note(
        `landfall: ${path} (${kind}) has no disc in its where (write intersect(.., expand(point, radius))): it is not drawn`,
      );
      return;
    }
    const p = polarOf(d.x, d.y);
    const sec = c.course.find((s) => Math.abs(s.distance - p.distance) < 0.5 && Math.abs(s.angle - p.angle) < 0.01);
    (c.sources[target] as Disc[]).push({ ...groundOf(p), r: d.grow + (sec?.width ?? 0) / 2 });
  },
});
const lowerRapids = disturbs('rapids', 'turbulentWater');
const lowerCalm = disturbs('calm', 'stillness');

const riverForm: Lowering = {
  // the rocks the river owns (its wakeObstacles output) make wakes
  water: (f, path, c) => {
    const wo = c.read(f, 'wakeObstacles', path);
    const min = RECIPE.wakeMinRadius;
    if (wo.t === 'list')
      for (const it of wo.items)
        if (it.t === 'form') {
          const r = c.rocks.find((x) => x.form === it.f);
          if (r) c.sources.obstacles.push({ x: r.x, z: r.z, r: Math.max(min, r.width / 2) });
          else c.note(`landfall: a rock of ${path} makes no wake: it stands at no place of its own`);
        }
  },
};

const grass: Lowering = {
  // the meadow's grass keeps off the water: its `where` asks inlandDistance(coast) > a and wetEdgeDistance(river) > b, so the grass is taken out of the material within a / b of the coast / the river's edge; last, so nothing after them grows grass back
  margins: (f, path, c) => {
    const mw = c.read(f, 'where', path);
    const limits = mw.t === 'space' && mw.s.kind === 'filter' ? c.F.limits(mw.s.pred, f.span) : [];
    if (mw.t === 'space' && mw.s.kind !== 'filter')
      c.note(`landfall: ${path}.where is not a filter, so the grass keeps no margin from the coast or the river`);
    const limit = (fn: string) => {
      const l = limits.find((x) => x.fn === fn);
      if (!l && mw.t === 'space' && mw.s.kind === 'filter')
        c.note(`landfall: ${path}.where writes no ${fn} limit, so the grass keeps no margin there`);
      return l?.bound ?? 0;
    };
    const river = limit('wetEdgeDistance');
    const coast = limit('inlandDistance');
    const r = river > 0 ? c.riverTrench(river) : undefined;
    if (r) c.emit('margins', r);
    const s = coast > 0 ? c.coastTrench(coast) : undefined;
    if (s) c.emit('margins', s);
  },
  optics: (f, path, c) => {
    const [lo, hi] = c.span(f, 'height', path);
    c.note(
      `landfall: the meadow's grass (height ${round(((lo + hi) / 2) * 100, 1)} cm, number ${c.num(f, 'number', path)}) is Terrain's own grass for now: its heights and colour are not set from the scene`,
    );
  },
};

const oceanForm: Lowering = {
  optics: (f, path, c) => {
    c.sea = round(c.H(c.num(f, 'level', path)));
  },
};

const clearSky: Lowering = {
  // the meadow's weather: the default's haze is what veiled the near hills
  optics: (f, path, c) => {
    c.sky = {
      weather: {
        clouds: { cumulus: c.num(f, 'cumulus', path) },
        windSpeed: c.num(f, 'windSpeed', path),
        visibility: c.num(f, 'visibility', path),
      },
    };
  },
};

/** the lowering of each prototype that draws, by the prototype's name (compile.ts looks a form's kind up here) */
export const LOWERINGS: Record<string, Lowering> = {
  world,
  coastline,
  alpineRange,
  coastalTerrain,
  weatheredRock,
  riverCourse,
  riverForm,
  grass,
  oceanForm,
  clearSky,
  mountainSaddle: lowerSaddle,
  pointedSummit: lowerCrestPeak,
  layeredRidge: lowerCrestPeak,
  mountainSummit: lowerRoundPeak,
  elevationControl: lowerControl,
  hillCrest: lowerControl,
  turbulentWater: lowerRapids,
  stillness: lowerCalm,
};
