// The preset lands: the page's own. Each is a config in the land language
// (land, sea in metres; see config.ts); the first is the default: the Meadow (Shawn, 2026-12-11), then the three hills of 2026-12-10.

import { toConfig } from './config.ts';

type Step = Record<string, unknown>;
/** a preset: a name and a partial config, any of land, sea, sky, when, view (config.ts); picking it sets the parts it holds */
export type Preset = {
  name: string;
  config: { version: number; land?: Step[]; sea?: number; sky?: unknown; when?: unknown; view?: unknown };
};

/** the hill at the middle: a knoll with a round top and flanks of about 20 degrees, and fine relief near the eye only */
const HILL: Step[][] = [
  [
    { op: 'cone', distance: 0, angle: 0, radius: 150, height: 70 },
    { op: 'blur', radius: 8 },
  ],
  [
    { op: 'noise', seed: 11, type: 'gradient', scale: 70, octaves: 10, gain: 0.65, height: 3 },
    {
      op: 'multiply',
      strength: 1,
      with: [{ op: 'island', distance: 0, angle: 0, radius: 1300, falloff: 1, height: 1 }],
    }, // 1 at the middle, 0 from 1.3 km out
  ],
];
/** Shawn's favourite mountains: scattered cones, blurred, curved, with gullies, rounded */
const MOUNTAINS: Step[] = [
  { op: 'flat', level: 0 },
  {
    op: 'scatter',
    seed: 1,
    spacing: 305,
    evenness: 0,
    how: 'max',
    softness: 0.02,
    with: [{ op: 'cone', seed: 0, radius: [150, 210], height: [126.7, 396] }],
  },
  { op: 'blur', radius: 12 },
  { op: 'curve', power: 1.4, contrast: 1.1, height: 396 },
  { op: 'gullies', seed: 0, scale: 150, octaves: 6, gain: 0.5, depth: 15.84, sharpness: 0.6, branching: 0.6, slope: 3 },
  { op: 'round', radius: 9, amount: 1 },
];
/** 0 at the middle, rising from about 0.4 km to 1 from 2.5 km out: the ring the mountains stand in */
const RING: Step[] = [
  { op: 'flat', level: 1 },
  { op: 'carve', depth: 1, with: [{ op: 'island', distance: 0, angle: 0, radius: 2500, falloff: 0.5, height: 1 }] },
];
/** rock on the steep ground: weathered blocks of a metre and a half, one octave of roughness, 0.8 m tall, summed in where the mountains are steeper than 30 degrees (the land's tail: they appear only near the eye) */
const ROCK: Step = {
  op: 'replace',
  slope: 30,
  height: 8000,
  softness: 0.2,
  how: 'sum',
  with: [
    {
      op: 'cells',
      mode: 'blocks',
      seed: 3,
      scale: 1.5,
      jitter: 1,
      sharpness: 0.9,
      octaves: 2,
      gain: 0.25,
      height: 0.8,
      material: 'rock',
    },
  ],
};
/** snow on the highest fifth of the ring by area: measured on the baked land (the ring 3 to 6 km out, sampled every 60 m), 20% of its surface stands above 118 m (the peaks reach 396 m, the hill at the middle is 73 m), so from 118 m up, with a soft edge. A land of snow at height 0 summed in by the height test (`replace`), written after the rock: the snow covers it */
const SNOW: Step = {
  op: 'replace',
  slope: 90,
  height: 118,
  softness: 0.2,
  how: 'sum',
  with: [{ op: 'flat', level: 0, material: 'snow' }],
};
/** a cone put by its compass-like place: the camera is at the middle facing yaw 0, which is -z; a cone's angle is 0 along +x toward +z, so ahead is 270 and azimuth az (+ to the right) is 270 + az */
const at = (m: number, az: number, radius: number, height: number): Step[] => [
  { op: 'cone', distance: m, angle: 270 + az, radius, height },
];
/** heights below are metres above the camera's ground; the meadow lies 9 m below it (the camera stands on a rise of 9 m, radius 40) */
const MEADOW = -9;
/** the jagged range: Shawn's mountains scaled up 8x in spacing and height, scattered 7 to 12 km out across 68 degrees (heights +2300 to +3500: the ridge at 3 km hides all below 14 degrees), with the three named peaks in it */
const RANGE: Step[] = [
  { op: 'flat', level: 0 },
  {
    op: 'scatter',
    seed: 1,
    spacing: 1300,
    evenness: 0.3,
    how: 'max',
    softness: 0.02,
    with: [
      {
        op: 'cone',
        seed: 0,
        distance: [7000, 13000],
        angle: [0, 360],
        radius: [1500, 2300],
        height: [2300, 3300],
      },
    ],
  },
  { op: 'blur', radius: 96 },
  { op: 'curve', power: 1.1, contrast: 1.1, height: 3300 },
  { op: 'gullies', seed: 0, scale: 700, octaves: 6, gain: 0.5, depth: 300, sharpness: 0.9, branching: 0.6, slope: 3 },
  { op: 'round', radius: 40, amount: 1 },
];
/** the forested ridge (bare here: trees cannot be drawn), 3 km ahead: cones along an arc from -39 to +39 degrees every 6, heights varied so the crest rises and falls (+650 to +800 after the blur), gullied down its face */
const RIDGE_TOPS = [740, 800, 760, 830, 770, 850, 790, 820, 750, 810, 770, 800, 730];
const RIDGE: Step[] = [
  { op: 'flat', level: MEADOW },
  {
    op: 'union',
    how: 'max',
    softness: 0,
    lands: Array.from({ length: 30 }, (_, i) =>
      at(3000, 12 * i, 900 + 150 * (i % 3), (RIDGE_TOPS[i % RIDGE_TOPS.length] as number) - MEADOW),
    ),
  },
  { op: 'blur', radius: 100 },
  { op: 'gullies', seed: 3, scale: 600, octaves: 4, gain: 0.45, depth: 40, sharpness: 0.5, branching: 0.6, slope: 0 },
];
/** the meadow: the knoll under the camera, six hillocks, eight hills; the whole rounded */
/** hills round the ring: distance, radius, height above the meadow (crests +74 to +96 above the camera) */
const HILLS: [number, number, number][] = [
  [600, 400, 83],
  [1000, 350, 87],
  [800, 380, 105],
  [700, 400, 90],
  [1000, 350, 97],
  [650, 380, 85],
  [900, 360, 100],
  [800, 400, 95],
];
const FIELD: Step[] = [
  { op: 'flat', level: MEADOW },
  {
    op: 'union',
    how: 'max',
    softness: 0,
    lands: [
      at(0, 0, 40, 9), // the rise: 0 m at the camera, 2.8 m lower 12 m ahead
      // six hillocks 65 to 90 m out all round, 5 to 7 m below the camera
      ...[0, 1, 2, 3, 4, 5].map((i) => at(i % 2 ? 65 : 90, 60 * i + 20, i % 2 ? 35 : 40, i % 2 ? 1.7 : 3.5)),
      // eight hills 600 to 1000 m out all round, crests +74 to +96 m above the camera
      ...HILLS.map((h, i) => at(h[0], 45 * i, h[1], h[2])),
    ],
  },
  { op: 'blur', radius: 8 },
];
/** snow on the peaks from 2300 m up: snowfields, not a cap */
const HIGH_SNOW: Step = { ...SNOW, height: 2300, softness: 0.5 };
/** the meadow's ground is grass: a land of grass at height 0 summed in by a height test that is true everywhere; the rock and the snow after it cover their own (one step: the land reads at most 16 earlier passes) */
const GRASS: Step = {
  op: 'replace',
  slope: 90,
  height: -4000,
  softness: 0.01,
  how: 'sum',
  with: [{ op: 'flat', level: 0, material: 'grass' }],
};
/** the meadow's rock: the rock of slopes steeper than 30 degrees, and of everything higher than 400 m above the camera (the grass stops there, softly; one pass, the land reads at most 16 earlier) */
const MEADOW_ROCK: Step = { ...ROCK, height: 400 };
/** the meadow's near relief: smooth swell, noise of 1 m at 220 m over four octaves, fading out by 1.3 km */
const FINE: Step = {
  op: 'union',
  how: 'sum',
  softness: 0,
  lands: [
    [
      { op: 'noise', seed: 11, type: 'gradient', scale: 120, octaves: 5, gain: 0.55, height: 1.2 },
      {
        op: 'multiply',
        strength: 1,
        with: [{ op: 'island', distance: 0, angle: 0, radius: 1300, falloff: 1, height: 1 }],
      },
    ],
    // tussocks: 0.4 m at 3 m, ridged, over two octaves, in the grass's reach (fading out by 800 m; finer than a level shows, they are the relief)
    [
      { op: 'noise', seed: 23, type: 'gradient', scale: 3, octaves: 2, gain: 0.5, ridge: 0.6, height: 0.4 },
      {
        op: 'multiply',
        strength: 1,
        with: [{ op: 'island', distance: 0, angle: 0, radius: 800, falloff: 1, height: 1 }],
      },
    ],
  ],
};
const hillOn = (ground: Step[]): Step[] => [...ground, { op: 'union', how: 'sum', softness: 0, lands: HILL }];

/** the river's course: in from the far end through a pass (157.5 degrees, 9 km out), across the meadow and through the gap between the hills at 900 m (the hills stand every 45 degrees from 0: the gaps are at 22.5 + 45 k), round the front of the hill the view stands on at 190 m (outside the foot of the hill and the hillocks), and out through the next gap and the pass at the other end (337.5 degrees); it follows the low ground of the hills between these places, wandering up to 60 m either side while the ground stays low, in bends of 1300 m, and not at all at a place */
const RIVER: Step = {
  op: 'path',
  seed: 5,
  points: [
    { distance: 9000, angle: 157.5 },
    { distance: 4500, angle: 160 },
    { distance: 900, angle: 157.5 },
    { distance: 190, angle: 200 },
    { distance: 82, angle: 265 }, // nearly straight ahead of the view (yaw 0 looks along 270): the near bank cuts into the foot of the view's hill (a cone of 40 m radius), the water's edge some 36 m out
    { distance: 190, angle: 290 },
    { distance: 900, angle: 337.5 },
    { distance: 9000, angle: 337.5 },
  ],
  scale: 1300,
  amplitude: 60,
  with: FIELD, // it follows the low ground of the hills (before the passes and the range), between these places
};
/** the passes: the ridge and the range cut away along the river's course (a valley 1.5 km either side at its widest), down to the meadow's level, which the ground never goes below */
const passed = (land: Step[]): Step[] => [
  ...land,
  { op: 'carve', depth: 1, with: [{ ...RIVER, radius: 1500, height: 4000 }] },
  { op: 'union', how: 'max', softness: 0, lands: [[{ op: 'flat', level: MEADOW }]] },
];
/** the channel: a trench cut into the meadow along the course, not laid on it, to a level bed (a river's water is level, so its trench is cut to a level, not to a depth under the ground).
 * The land is the lowest of itself and a channel land: a level bed 4 m below the meadow's 0 out to 42 m either side of the course, walls rising from it over 14 m to 4 m (about 50 degrees (radius 50.4 m, falloff 0.167)
 * at the water, 51 where they meet the meadow: bare, the meadow's rock takes slopes over 30), and outside the corridor a land rising to 8 km (inside it 10 m down, under the bed), so nothing but
 * the channel is cut; softly (1 m), for a rounded lip. The sea, 2.2 m below the meadow, stands in it some 92 m wide (Shawn: wider again), under banks about 2 m high */
const CHANNEL: Step = {
  op: 'union',
  how: 'min',
  softness: 1,
  lands: [
    [
      { op: 'flat', level: 4 },
      { op: 'carve', depth: 1, with: [{ ...RIVER, radius: 50.4, falloff: 0.167, height: 8 }] },
      {
        op: 'union',
        how: 'max',
        softness: 0,
        lands: [
          [
            { op: 'flat', level: 8000 },
            { op: 'carve', depth: 1, with: [{ ...RIVER, radius: 130, falloff: 0.55, height: 8010 }] },
          ],
        ],
      },
      // boulders in the bed: one to a cell of 32 m, 3.5 to 6 m across the foot and 2.6 to 4.2 m high (their tops from 1.4 m under the sea to 0.2 m above the meadow's grass: at a full river they stand in the flow, at low water they stand out);
      // summed onto the channel's land, so only the trench shows them (the bank's wall, past the bed, takes them half buried)
      {
        op: 'scatter',
        seed: 17,
        spacing: 32,
        evenness: 0.5,
        how: 'sum',
        softness: 0.02,
        with: [{ op: 'cone', seed: 0, radius: [3.5, 6], height: [2.6, 4.2] }],
      },
    ],
  ],
};

/** the meadow: a reference alpine scene rebuilt from its measured angles (Shawn, 2026-12-10) */
const MEADOW_PRESET: Preset = {
  name: 'Meadow below the peaks',
  config: {
    version: 6,
    land: [
      ...FIELD,
      { op: 'union', how: 'max', softness: 0.05, lands: [passed(RIDGE), passed(RANGE)] },
      FINE,
      GRASS,
      CHANNEL, // after the grass: where the channel wins its soil does, so the river's bed, banks and lip are earth, not grass (Shawn)
      MEADOW_ROCK,
      HIGH_SNOW,
    ],
    sea: -2.2, // 2.2 m below the meadow (which stands at 0 once the grass is summed in): only the river's trench reaches it
    // sun 10 degrees right of ahead at 36 degrees up, a few cumulus, 300 km visibility, the view tilted up 12 degrees
    sky: { weather: { clouds: { cumulus: 0.12 }, windSpeed: 3, visibility: 300 } },
    when: { time: 11.44, date: '2026-06-21', lat: -30 },
    view: { yaw: 0, pitch: 4 },
  },
};
/** the meadow without its river: the channel left out and the sea far below (Shawn, 2026-12-12: the default, without the water, to show) */
const DRY_MEADOW_PRESET: Preset = {
  name: 'Meadow below the peaks',
  config: {
    ...MEADOW_PRESET.config,
    land: (MEADOW_PRESET.config.land ?? []).filter((s) => s !== CHANNEL),
    sea: -100,
  },
};
export const LANDS: Preset[] = [
  DRY_MEADOW_PRESET, // the default (Shawn, 2026-12-12: the meadow, without the water)
  { ...MEADOW_PRESET, name: 'Meadow with the river' },
  {
    name: 'Hill in the middle of mountains',
    config: {
      version: 6,
      land: [...hillOn([...MOUNTAINS, { op: 'multiply', strength: 1, with: RING }]), ROCK, SNOW],
      sea: -100,
    },
  },
  { name: 'Hill in the middle of an ocean', config: { version: 6, land: hillOn([{ op: 'flat', level: 0 }]), sea: 25 } },
  {
    name: 'Hill in the middle of a plain',
    config: {
      version: 6,
      land: hillOn([{ op: 'noise', seed: 7, type: 'gradient', scale: 2000, octaves: 4, gain: 0.5, height: 12 }]), // a plain: a few metres of swell
      sea: -100,
    },
  },
];

/** the preset now current: the one whose land and sea (the parts a preset holds that stay put; not when or view, which drift) the config has */
export const presetOf = (land: unknown, sea: number): Preset | undefined => {
  const here = JSON.stringify({ land, sea });
  return LANDS.find((p) => {
    const c = toConfig(p.config).config;
    return here === JSON.stringify({ land: 'land' in p.config ? c.land : land, sea: 'sea' in p.config ? c.sea : sea });
  });
};
