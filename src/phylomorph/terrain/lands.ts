// The preset lands: the page's own. Each is a config in the land language
// (land, sea in metres; see config.ts); the first is the default. Shawn, 2026-12-10: these three only.

type Step = Record<string, unknown>;
export type Preset = { name: string; config: { version: number; land: Step[]; sea: number } };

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
const hillOn = (ground: Step[]): Step[] => [...ground, { op: 'union', how: 'sum', softness: 0, lands: HILL }];

export const LANDS: Preset[] = [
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
