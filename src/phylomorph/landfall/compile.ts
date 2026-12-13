// compile.ts: the forms -> Terrain's land (steps) -> the renderer's config. Stage 2's first cut works from stub.ts (the scene's text scanned), not from evaluated forms; when form/index.ts lands
// it reads the forms' outputs instead. The frame: the language is x east, y north, z up; Terrain's is Y up, -Z north, and its angle runs from +x toward +z, so a compass bearing b is angle (b + 270) mod 360.
// Heights: Terrain's sea is 0, so a height h of the scene (eye-relative datum) is h - seaLevel.
import type { Config } from '../terrain/config.ts';
import { toConfig } from '../terrain/config.ts';
import { note } from '../terrain/problems.ts';
import type { Checked, Form, Polar } from './stub.ts';

export const SEA_LEVEL = -13.65;
export const GROUND_AT_EYE = -1.65;
/** the sea lies to the right of the coast's direction (south to north): if a picture shows it on the land's side this flips */
const COAST_REVERSED = true as boolean;
type Step = Record<string, unknown>;
const angleOf = (bearing: number) => (bearing + 270) % 360;
const place = (p: Polar, extra: Record<string, number> = {}) => ({
  distance: Math.round(p.distance * 1000) / 1000,
  angle: Math.round(angleOf(p.bearing) * 1e4) / 1e4,
  ...extra,
});
const H = (h: number) => h - SEA_LEVEL;

export type World = { config: unknown; stats: string };

export function compile(c: Checked, state: { time: number; date: string; lat: number }): World {
  const by = (proto: string[]) => c.forms.filter((f) => proto.includes(f.proto) && f.where);
  const anchors = by(['anchor']).filter((f) => f.path.includes('.coast.'));
  const coast = anchors.map((f) => place(f.where as Polar));
  if (COAST_REVERSED) coast.reverse();
  const peaks = by(['mountainSaddle', 'pointedSummit', 'layeredRidge', 'mountainSummit']).filter(
    (f) => (f.where as Polar).height !== undefined,
  );
  const controls = by(['elevationControl', 'hillCrest']).filter((f) => (f.where as Polar).height !== undefined);
  const sections = c.forms.filter((f) => f.proto === 'riverSection');
  const mouth = anchors.find((f) => f.name === 'mouth');
  const course = sections
    .map((f: Form) => {
      const w = f.where ?? mouth?.where; // the mouth section's `where` is the coast's mouth anchor
      if (!w) return null;
      const z = w.height ?? SEA_LEVEL;
      return place(w, {
        width: f.width ?? 10,
        depth: f.depth_ ?? 1,
        level: H(z),
        valley: f.valley ?? 30,
      });
    })
    .filter((p): p is NonNullable<typeof p> => p !== null);
  if (!peaks.length) note('landfall: no summits found in the scene, so no mountains are drawn');
  const mountains: Step[][] = peaks.map((f) => {
    const p = f.where as Polar;
    return [place(p, { radius: 2.2 * Math.max(2000, p.height ?? 0), height: H(p.height as number) - 20 })].map(
      (pl) => ({
        op: 'cone',
        ...pl,
      }),
    );
  });
  const pins = [
    { distance: 0, angle: 0, height: H(GROUND_AT_EYE), radius: 12 },
    ...controls.map((f) => place(f.where as Polar, { height: H((f.where as Polar).height as number), radius: 40 })),
    ...peaks.map((f) => place(f.where as Polar, { height: H((f.where as Polar).height as number), radius: 900 })),
  ];
  const land: Step[] = [
    { op: 'flat', level: 12 },
    ...(mountains.length ? [{ op: 'union', how: 'max', softness: 0, lands: mountains }] : []),
    {
      op: 'union',
      how: 'sum',
      softness: 0,
      lands: [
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
    { op: 'pin', points: pins, radius: 150 },
    ...(coast.length >= 2
      ? [{ op: 'union', how: 'sum', softness: 0, lands: [[{ op: 'sea', points: coast, depth: 400, slope: 6 }]] }]
      : []),
    ...(course.length >= 2 ? [{ op: 'trench', points: course, width: 10, depth: 1, level: 0, valley: 30 }] : []),
    // the ground's material: grass everywhere (the compile adds no condition the source does not write; the sea covers its own), rock on steep ground, snow high up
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
  ];
  const raw = {
    version: 9,
    land,
    sea: 0,
    flow: 0, // the river is a trench, not a followed path yet: no water runs along it (stage 3)
    surge: 0,
    sky: {},
    place: { distance: 0, angle: 0 },
    view: { yaw: 0, pitch: 3 },
    when: { date: state.date, time: state.time, lat: state.lat },
    journey: 0,
  };
  const made = toConfig(raw);
  for (const n of made.notes) note(n);
  return {
    config: made.config as Config,
    stats: `${coast.length} coast places, ${peaks.length} summits and crests, ${controls.length} relief controls, ${course.length} river sections`,
  };
}
