// compile.ts: the evaluated forms -> Terrain's land (steps) -> the renderer's config. Every number drawn is read from the forms (form/index.ts): coast anchors, relief controls, crests, summits and the saddle, the
// alpine sector, the river's sections, the rocks, the ocean's level, the views. The frame: the language is x east, y north, z up; Terrain's is Y up, -Z north, and its angle runs from +x toward +z, so a compass bearing b is angle (b + 270) mod 360.
// Heights: Terrain's sea is 0, so a height h of the scene (eye-relative datum) is h - seaLevel.
import type { Config } from '../terrain/config.ts';
import { toConfig } from '../terrain/config.ts';
import { note } from '../terrain/problems.ts';
import type { Disc, WaterSources as Sources } from '../terrain/sim.ts';
import { type Form, type Forms, pointOf, type SpaceNode, type Value } from './form/index.ts';

/** the sea lies to the right of the coast's direction (south to north): the order is reversed so it lies west (the sea is the language's west) */
/** the land falls to sea level over this many metres each side of the coast */
const COAST_BANK = 40;
// the shore's trench bed lies this far under the sea, so the 40 m bank crosses sea level at about 1:20, not tangentially
const COAST_LEVEL = -2;
/** the sea side's first drop (m), steep: the land that stood there is under the water at once */
const COAST_LIP = 30;
const COAST_REVERSED = false as boolean;
type Step = Record<string, unknown>;
const angleOf = (bearing: number) => (((bearing + 270) % 360) + 360) % 360;
const round = (v: number, d = 1000) => Math.round(v * d) / d;
const polarOf = (x: number, y: number) => {
  const t = toTerrain(x, y);
  return {
    distance: round(Math.hypot(t.x, t.z)),
    angle: round(((((Math.atan2(t.z, t.x) * 180) / Math.PI) % 360) + 360) % 360, 1e4),
  };
};
/** Terrain's x, z of a place given by its distance and angle (the inverse of polarOf), through toTerrain */
const groundOf = (p: { distance: number; angle: number }) => {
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
export type View = { name: string; pan: number; tilt: number; fov: number };
export type Rock = { x: number; z: number; height: number; width: number; number: number; path: string };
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
export type World = {
  config: unknown;
  stats: string;
  views: View[];
  sources: Sources;
  rocks: Rock[];
  /** the scene's sea level on the eye datum (Terrain's sea is 0) */
  seaLevel: number;
  /** the river's sections as written (Terrain's x, z), for the note where the ground's level differs from the written one */
  sections: { name: string; x: number; z: number; written: number }[];
};

/** the one place the language's frame becomes Terrain's: x east, y north, h on the eye datum -> x, z (north is -z) and y up from the sea (h - seaLevel; undefined when h is) */
export const toTerrain = (x: number, y: number, h?: number, seaLevel = 0) => ({
  x,
  z: -y,
  y: h === undefined ? undefined : h - seaLevel,
});

/** a member's value, or a thrown error carrying the form's path and the language's words */
function read(F: Forms, f: Form, name: string, path: string): Value {
  const r = F.get(f, name);
  if (!r.value)
    throw new Error(`landfall: ${path}.${name} could not be read: ${r.diagnostics.map((d) => d.message).join('; ')}`);
  return r.value;
}
const num = (v: Value, what: string): number => {
  if (v.t !== 'q') throw new Error(`landfall: ${what} is not a number`);
  return v.v;
};
const rangeMid = (v: Value, what: string): number => (v.t === 'range' ? (v.lo.v + v.hi.v) / 2 : num(v, what));

export function viewsOf(F: Forms): View[] {
  const w = F.kind(F.root) === 'world' ? F.root : undefined;
  if (!w) return [];
  const got = F.get(w, 'views');
  const v = got.value;
  if (v?.t !== 'list') {
    note(
      `landfall: the world's views are not a list (${got.diagnostics.map((d) => d.message).join('; ') || 'not written'}): no views`,
    );
    return [];
  }
  const out: View[] = [];
  for (const it of v.items) {
    if (it.t !== 'rec') continue;
    const f = (k: string) => it.fields.get(k);
    const name = f('name');
    const [pan, tilt, fov] = ['pan', 'tilt', 'fov'].map((k) => f(k));
    if (name?.t === 'text' && pan?.t === 'q' && tilt?.t === 'q' && fov?.t === 'q')
      out.push({ name: name.v, pan: pan.v, tilt: tilt.v, fov: fov.v });
    else note('landfall: a view of the scene is missing its name, pan, tilt or fov and is left out');
  }
  return out;
}

const MOUTH_RUNOUT = 60;

export function compile(F: Forms, state: { time: number; date: string; lat: number }): World {
  const all: { f: Form; path: string; kind: string }[] = [];
  F.walk((f, path) => all.push({ f, path, kind: F.kind(f) }));
  const ofKind = (...kinds: string[]) => all.filter((a) => kinds.includes(a.kind));
  /** the one form of a kind the drawing reads one of (the checker's `too-many` says when a scene has two) */
  const only = (kind: string) => ofKind(kind)[0];
  const world = only('world')?.f;
  if (!world) throw new Error('landfall: the scene has no `world`');
  const seaLevel = num(read(F, world, 'seaLevel', 'world'), 'world.seaLevel');
  const groundAtEye = num(read(F, world, 'groundAtEye', 'world'), 'world.groundAtEye');
  const H = (h: number) => h - seaLevel;
  /** the place of a form, by its `where` (a point: its polar and height, or undefined) */
  const placeOf = (a: { f: Form; path: string }) => {
    const w = read(F, a.f, 'where', a.path);
    const p = w.t === 'space' ? pointOf(w.s) : null;
    if (!p) return undefined;
    return { ...polarOf(p.x, p.y), h: p.h };
  };

  // ---- the coast: anchors in order (south to north), the sea to the west
  const coastForm = only('coastline');
  const cs = coastForm ? read(F, coastForm.f, 'course', coastForm.path) : undefined;
  const anchors = cs?.t === 'space' && cs.s.kind === 'course' ? cs.s.anchors : [];
  const coast = anchors.map((a) => polarOf(a.x, a.y));
  if (COAST_REVERSED) coast.reverse();

  // ---- the ground's own particulars
  const controls = ofKind('elevationControl', 'hillCrest')
    .map((a) => placeOf(a))
    .filter((p): p is NonNullable<typeof p> & { h: number } => p?.h !== undefined);
  const peaks = ofKind('mountainSaddle', 'pointedSummit', 'layeredRidge', 'mountainSummit')
    .map((a) => ({ name: a.f.name, kind: a.kind, p: placeOf(a) }))
    .filter((a): a is typeof a & { p: NonNullable<typeof a.p> & { h: number } } => a.p?.h !== undefined);
  const rocks = ofKind('weatheredRock').flatMap((a) => {
    const p = placeOf(a);
    if (!p) return [];
    const h = num(read(F, a.f, 'height', a.path), `${a.path}.height`);
    const w = num(read(F, a.f, 'width', a.path), `${a.path}.width`);
    const n = read(F, a.f, 'number', a.path);
    return [
      {
        ...p,
        height: h,
        width: w,
        path: a.path,
        form: a.f,
        number: n.t === 'q' ? n.v : pathNumber(a.path),
        ...groundOf(p),
      },
    ];
  });

  // ---- the alpine sector
  const alp = only('alpineRange');
  const aw = alp ? read(F, alp.f, 'where', alp.path) : undefined;
  const sector =
    aw?.t === 'space' && aw.s.kind === 'polar' && aw.s.bearing && aw.s.distance
      ? { from: aw.s.bearing.lo, to: aw.s.bearing.hi, near: aw.s.distance.lo, far: aw.s.distance.hi }
      : undefined;
  if (!sector) note('landfall: the alpine range has no sector (bearings and distances), so no mountains are drawn');

  // ---- the river
  const rc = only('riverCourse');
  const rv = rc ? read(F, rc.f, 'course', rc.path) : undefined;
  const sections = rv?.t === 'space' && rv.s.kind === 'riverCourse' ? rv.s.sections : [];
  // a check, not a level: within the coast's bank band the coast's trench cuts the land down to COAST_LEVEL, so a section standing above that has banks lower than its level (the water would stand over its banks); it is named, nothing is changed
  const toCoast = (x: number, y: number) => {
    let best = Number.POSITIVE_INFINITY;
    for (let i = 0; i + 1 < anchors.length; i++) {
      const a = anchors[i] as { x: number; y: number };
      const b = anchors[i + 1] as { x: number; y: number };
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const l2 = dx * dx + dy * dy;
      const t = l2 > 0 ? Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / l2)) : 0;
      best = Math.min(best, Math.hypot(x - (a.x + t * dx), y - (a.y + t * dy)));
    }
    return best;
  };
  for (const s of sections)
    if (H(s.h) > COAST_LEVEL && toCoast(s.x, s.y) < COAST_BANK + s.width / 2)
      note(
        `landfall: river section "${s.name}" is at level ${round(H(s.h))} m but stands within the coast's bank band, where the land is cut to ${COAST_LEVEL} m: its banks are lower than its water`,
      );
  const reach = sections.map((s) => ({
    ...polarOf(s.x, s.y),
    width: s.width,
    depth: s.depth,
    radius: s.valleyHalfWidth,
  }));
  // the bed runs on out under the sea, one more place MOUTH_RUNOUT m on along the last reach at the mouth's own width and depth, so the beach the coast leaves at sea level on both sides of the mouth is cut through to the bed and no flat or islet stands in the water
  const last = sections[sections.length - 1];
  const prev = sections[sections.length - 2];
  const run = last && prev ? Math.hypot(last.x - prev.x, last.y - prev.y) : 0;
  const course =
    last && prev && run > 0
      ? [
          ...reach,
          {
            ...polarOf(
              last.x + ((last.x - prev.x) / run) * MOUTH_RUNOUT,
              last.y + ((last.y - prev.y) / run) * MOUTH_RUNOUT,
            ),
            width: last.width,
            depth: last.depth,
            radius: last.valleyHalfWidth,
          },
        ]
      : reach;
  // the river's discharge (m3/s), the trench's input: the flow that holds the first reach at its written level, by Manning's law (n 0.04, the depth for the hydraulic radius, the slope of the first two sections), over the bed's area (2/3 width depth)
  const [head, next] = sections;
  const slope =
    head && next
      ? Math.max(0.0005, (H(head.h) - H(next.h)) / Math.max(1, Math.hypot(next.x - head.x, next.y - head.y)))
      : 0;
  const discharge =
    head && next
      ? round(
          (2 / 3) *
            head.width *
            Math.max(head.depth, 0.2) *
            ((Math.max(head.depth, 0.2) ** (2 / 3) * Math.sqrt(slope)) / 0.04),
          2,
        )
      : 0;

  // the near water's sources: each turbulentWater (rapids) and stillness (calm) form's own `where`, a disc written expand(point, r); the disc grows by the width of the river section at that place
  const discs = (kind: string): Disc[] =>
    ofKind(kind).flatMap((a) => {
      const w = read(F, a.f, 'where', a.path);
      const d = w.t === 'space' ? discOf(w.s) : null;
      if (!d) {
        note(
          `landfall: ${a.path} (${kind}) has no disc in its where (write intersect(.., expand(point, radius))): it is not drawn`,
        );
        return [];
      }
      const p = polarOf(d.x, d.y);
      const sec = course.find((c) => Math.abs(c.distance - p.distance) < 0.5 && Math.abs(c.angle - p.angle) < 0.01);
      return [{ ...groundOf(p), r: d.grow + (sec?.width ?? 0) / 2 }];
    });
  // the rocks the rivers own (a riverForm's wakeObstacles output)
  const wakeRocks = new Set<Form>();
  for (const rf of ofKind('riverForm')) {
    const wo = read(F, rf.f, 'wakeObstacles', rf.path);
    if (wo.t === 'list') for (const it of wo.items) if (it.t === 'form') wakeRocks.add(it.f);
  }
  const sources: Sources = {
    rapids: discs('turbulentWater'),
    calm: discs('stillness'),
    obstacles: rocks
      .filter((r) => wakeRocks.has(r.form))
      .map((r) => ({ x: r.x, z: r.z, r: Math.max(0.5, r.width / 2) })),
    // the river's water: its sections' places, the level its surface stands at (above Terrain's sea) and half its width and a margin of the bank over which the surface runs on at that level, under the land (the shore is cut by the land, per fragment)
    river: course.map((c) => {
      return {
        ...groundOf(c),
        level: 0, // the ground's, once the land is baked (groundRiver)
        half: c.width / 2 + 12,
        w: c.width / 2,
        depth: c.depth,
      };
    }),
  };

  // ---- the meadow's grass keeps off the water: its `where` asks inlandDistance(coast) > a and wetEdgeDistance(river) > b, so the grass is taken out of the material within a / b of the coast / the river's edge
  const meadow = only('grass');
  const mw = meadow ? read(F, meadow.f, 'where', meadow.path) : undefined;
  const limits = mw?.t === 'space' && mw.s.kind === 'filter' && meadow ? F.limits(mw.s.pred, meadow.f.span) : [];
  const limit = (fn: string) => limits.find((l) => l.fn === fn)?.bound ?? 0;
  const bareCoast = limit('inlandDistance');
  const bareRiver = limit('wetEdgeDistance');

  // ---- the ground
  const ground = only('coastalTerrain');
  const offshoreSlope = ground ? num(read(F, ground.f, 'offshoreSlope', ground.path), 'offshoreSlope') : 0.075;
  const maxSeaDepth = ground ? num(read(F, ground.f, 'maxSeaDepth', ground.path), 'maxSeaDepth') : 1200;
  const SEA_MAX = 500; // Terrain's sea step holds depths to 500 m
  if (maxSeaDepth > SEA_MAX)
    note(`landfall: maxSeaDepth is ${maxSeaDepth} m, the sea step holds ${SEA_MAX} m: used ${SEA_MAX}`);
  const beach = round((Math.atan(offshoreSlope) * 180) / Math.PI, 100);

  const pins = [
    { distance: 0, angle: 0, height: round(H(groundAtEye)), radius: 12 },
    ...controls.map((c) => ({ distance: c.distance, angle: c.angle, height: round(H(c.h)), radius: 40 })),
    ...peaks.map((a) => ({ distance: a.p.distance, angle: a.p.angle, height: round(H(a.p.h)), radius: 1200 })),
  ];

  // the mountains: Terrain's mountain character (scattered, blurred, curved, gullied, rounded; as the meadow's range) inside the alpine sector, the authored summits then pinned to their heights
  const tallest = Math.max(...peaks.map((a) => H(a.p.h)), 0);
  // the masses stand where the authored summits do (their distances, widened), not out to the sector's edge
  const nearest = Math.min(...peaks.map((a) => a.p.distance), sector?.far ?? 0);
  const farthest = Math.max(...peaks.map((a) => a.p.distance), 0);
  const mountains: Step[] = sector
    ? [
        {
          op: 'union',
          how: 'max',
          softness: 0,
          with: [
            [
              { op: 'flat', level: 0 },
              {
                op: 'scatter',
                seed: 4,
                spacing: 2600,
                evenness: 0.35,
                how: 'max',
                softness: 0.02,
                with: [
                  [
                    {
                      op: 'cone',
                      seed: 0,
                      distance: [Math.max(sector.near, nearest - 1500), Math.min(sector.far, farthest + 3000)],
                      angle: [angleOf(sector.from), angleOf(sector.to)],
                      radius: [1800, 3200],
                      height: [0.55 * tallest, 1.05 * tallest],
                    },
                  ],
                ],
              },
              { op: 'blur', radius: 120 },
              { op: 'curve', power: 1.1, contrast: 1.1, height: tallest },
              {
                op: 'gullies',
                seed: 0,
                scale: 700,
                octaves: 6,
                gain: 0.5,
                depth: 0.1 * tallest,
                sharpness: 0.9,
                branching: 0.6,
                slope: 3,
              },
              { op: 'round', radius: 40, amount: 1 },
              {
                op: 'multiply',
                strength: 1,
                with: [
                  [
                    {
                      op: 'sector',
                      distance: [sector.near, sector.far],
                      angle: [angleOf(sector.from), angleOf(sector.to)],
                      edge: 600,
                      height: 1,
                    },
                  ],
                ],
              },
            ],
          ],
        },
      ]
    : [];
  // the ridge: a continuous crest from the two neighbouring summits west to the saddle, at the lower summit's height, so the saddle (pinned low, after) is a dip in it and not a gap in nothing
  const summits = peaks.filter((a) => a.kind === 'pointedSummit' || a.kind === 'layeredRidge');
  const saddle = peaks.find((a) => a.kind === 'mountainSaddle');
  const ridge: Step[] =
    sector && saddle && summits.length >= 1
      ? [
          {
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
                  radius: 1800,
                  scale: 600,
                  amplitude: 0,
                  height: Math.min(...summits.map((a) => H(a.p.h))),
                  falloff: 0.8,
                  fillet: 0,
                },
              ],
            ],
          },
        ]
      : [];
  const land: Step[] = [
    { op: 'flat', level: round(H(groundAtEye)) },
    ...mountains,
    ...ridge,
    {
      op: 'union',
      how: 'sum',
      softness: 0,
      with: [
        [
          { op: 'noise', seed: 11, type: 'gradient', scale: 90, octaves: 9, gain: 0.55, height: 5 },
          {
            op: 'multiply',
            strength: 1,
            with: [[{ op: 'island', distance: 0, angle: 0, radius: 6000, falloff: 1, height: 1 }]],
          },
        ],
      ],
    },
    // the land comes down to sea level at the coast (a trench with no bed, 40 m of bank each side; it never raises), BEFORE the pins so a headland's pinned height is still met exactly
    ...(coast.length >= 2
      ? [
          {
            op: 'trench',
            points: coast.map((c) => ({ ...c, width: 0.01, depth: 0, level: COAST_LEVEL, radius: COAST_BANK })),
            width: 0.01,
            depth: 0,
            level: COAST_LEVEL,
            radius: COAST_BANK,
          },
        ]
      : []),
    { op: 'pin', points: pins, radius: 150 },
    ...(coast.length >= 2
      ? [
          {
            op: 'union',
            how: 'sum',
            softness: 0,
            with: [
              // a lip first: the sea side of the coast is brought under the water, whatever the land there stood at (the beach's cut is measured from the land, and the land stood up to 17 m); gentle enough that the land mesh draws it without steps
              [{ op: 'sea', points: coast, depth: COAST_LIP, slope: 60 }],
              [{ op: 'sea', points: coast, depth: Math.min(SEA_MAX, maxSeaDepth), slope: beach }],
            ],
          },
        ]
      : []),
    ...(course.length >= 2 ? [{ op: 'trench', points: course, width: 10, depth: 1, radius: 30, discharge }] : []),
    // the ground's material: grass everywhere, rock on steep ground, snow high up (then the grass is taken off the water's edges)
    {
      op: 'replace',
      slope: 90,
      height: -4000,
      softness: 0.01,
      how: 'sum',
      with: [[{ op: 'flat', level: 0, material: 'grass' }]],
    },
    {
      op: 'replace',
      slope: 32,
      height: 8000,
      softness: 0.2,
      how: 'sum',
      with: [[{ op: 'flat', level: 0, material: 'rock' }]],
    },
    {
      op: 'replace',
      slope: 90,
      height: 1700,
      softness: 0.3,
      how: 'sum',
      with: [[{ op: 'flat', level: 0, material: 'snow' }]],
    },
    // the water's own margins, last so nothing after them grows grass back: the same courses again (the cut is idempotent) with no grass within `bare` of the bed's edge
    ...(course.length >= 2 && bareRiver > 0
      ? [{ op: 'trench', points: course, width: 10, depth: 1, radius: 30, bare: bareRiver, discharge }]
      : []),
    ...(coast.length >= 2 && bareCoast > 0
      ? [
          {
            op: 'trench',
            points: coast.map((c) => ({ ...c, width: 0.01, depth: 0, level: COAST_LEVEL, radius: COAST_BANK })),
            width: 0.01,
            depth: 0,
            level: COAST_LEVEL,
            radius: COAST_BANK,
            bare: bareCoast,
          },
        ]
      : []),
  ];

  // ---- the ocean and the sky
  const oc = only('oceanForm');
  const oceanLevel = oc ? num(read(F, oc.f, 'level', oc.path), 'ocean.level') : seaLevel;
  if (meadow) {
    const hgt = rangeMid(read(F, meadow.f, 'height', meadow.path), 'meadow.height');
    note(
      `landfall: the meadow's grass (height ${round(hgt * 100, 1)} cm, number ${num(read(F, meadow.f, 'number', meadow.path), 'number')}) is Terrain's own grass for now: its heights and colour are not set from the scene`,
    );
  }
  note("landfall: heights are on the eye datum without the earth's curvature (it drops 8 m at 10 km)");

  const raw = {
    version: 12,
    land,
    sea: round(H(oceanLevel)),
    sky: { weather: { clouds: { cumulus: 0.12 }, windSpeed: 3, visibility: 300 } }, // the meadow's weather: the default's haze is what veiled the near hills
    place: { distance: 0, angle: 0 },
    view: { yaw: 0, pitch: 3 },
    when: { date: state.date, time: state.time, lat: state.lat },
    journey: 0,
  };
  const made = toConfig(raw);
  for (const n of made.notes) note(n);
  return {
    config: made.config as Config,
    views: viewsOf(F),
    sources,
    seaLevel,
    sections: sections.map((q) => ({ name: q.name, ...toTerrain(q.x, q.y), written: round(H(q.h)) })),
    rocks: rocks.map((r) => ({
      x: r.x,
      z: r.z,
      height: r.height,
      width: r.width,
      number: r.number,
      path: r.path,
    })),
    stats: `${coast.length} coast places, ${peaks.length} summits, ${controls.length} relief controls, ${rocks.length} rocks, ${course.length} river sections`,
  };
}

const said = new Set<string>();
/** the river's water as the land has it: the trench's vertices (x, z, width, depth) with the ground's level at each (levels.ts read it back), in place of the sections' written elevations; a section whose written level differs from the ground's by more than 2 m is named once */
export function groundRiver(
  world: World,
  bed: { count: number; row0: Float32Array; levels: Float32Array },
): World['sources']['river'] {
  const river: World['sources']['river'] = [];
  for (let i = 0; i < bed.count; i++) {
    const w = (bed.row0[4 * i + 2] as number) / 2;
    river.push({
      x: bed.row0[4 * i] as number,
      z: bed.row0[4 * i + 1] as number,
      level: bed.levels[i] as number,
      half: w + 12,
      w,
      depth: bed.row0[4 * i + 3] as number,
    });
  }
  for (const s of world.sections) {
    let at = 0;
    let best = Number.POSITIVE_INFINITY;
    river.forEach((v, i) => {
      const d = Math.hypot(v.x - s.x, v.z - s.z);
      if (d < best) {
        best = d;
        at = i;
      }
    });
    const level = round((river[at] as { level: number }).level);
    if (Math.abs(level - s.written) > 2) {
      const text = `landfall: river section "${s.name}" is written at level ${s.written} m; the ground's level there is ${level} m, which is the level used`;
      if (!said.has(text)) {
        said.add(text);
        note(text);
      }
    }
  }
  return river;
}
