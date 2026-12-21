// Hard-coded starting points for the page's config language (see debug / copy for the format). No saving in the page.
// config := { version: 6, land, sea, haze, sky, camera }; land := [ step, ... ] (the first step a source); step := { op, seed?, ...values, with?: land }
// Lengths and heights are in metres (sea is the water level), angles in degrees; a cone or island is put by distance and angle.
const FAR = [{ op: 'flat', level: 1 }, { op: 'carve', depth: 1, with: [{ op: 'island', distance: 0, angle: 0, radius: 20000, falloff: 1, height: 1 }] }]; // 0 at the middle, 1 from 20 km out
const MID = [{ op: 'flat', level: 1 }, { op: 'carve', depth: 1, with: [{ op: 'island', distance: 0, angle: 0, radius: 11000, falloff: 1, height: 1 }] }]; // 0 at the middle, 1 from 11 km out
const NEAR = [{ op: 'flat', level: 1 }, { op: 'carve', depth: 1, with: [{ op: 'island', distance: 0, angle: 0, radius: 2500, falloff: 0.5, height: 1 }] }]; // 0 at the middle, rising from about 0.4 km to 1 from 2.5 km out
const TEMPLATES = [
  { name: 'Hill in a ring of mountains', config: {
    version: 6,
    land: [
      { op: 'noise', seed: 7, type: 'gradient', scale: 600, octaves: 4, gain: 0.5, height: 200 },
      { op: 'multiply', strength: 1, with: NEAR },
      { op: 'union', how: 'sum', softness: 0, lands: [
        [{ op: 'cone', distance: 0, angle: 0, radius: 150, height: 70 }, { op: 'blur', radius: 8 }], // the knoll: a round top, flanks of about 20 degrees
        [
          { op: 'noise', seed: 11, type: 'gradient', scale: 70, octaves: 5, gain: 0.65, height: 3 },
          { op: 'multiply', strength: 1, with: [{ op: 'island', distance: 0, angle: 0, radius: 1300, falloff: 1, height: 1 }] }, // 1 at the middle, 0 from 1.3 km out
        ], // fine relief near the eye only
        [
          { op: 'noise', seed: 5, type: 'gradient', scale: 1800, octaves: 5, gain: 0.5, ridge: 0.4, height: 450 },
          { op: 'multiply', strength: 1, with: MID },
        ],
        [
          { op: 'noise', seed: 3, type: 'gradient', scale: 5000, octaves: 6, gain: 0.5, ridge: 0.8, peaks: 0.3, height: 2600 },
          { op: 'gullies', seed: 0, scale: 400, octaves: 5, gain: 0.5, depth: 90, sharpness: 0.7, branching: 0.8, slope: 8 },
          { op: 'multiply', strength: 1, with: FAR },
          { op: 'multiply', strength: 1, with: FAR },
        ],
      ] },
    ],
    sea: -100,
    sky: { weather: { cloudCover: 0, windSpeed: 2, visibility: 100 } },
    camera: { mode: 'walk', yaw: 0, pitch: 0, time: 17.5, place: 'centre' },
  } },
  { name: 'Shawn\'s favourite: scattered cones', config: {
    version: 6,
    land: [
      { op: 'flat', level: 0 },
      { op: 'scatter', seed: 1, spacing: 305, evenness: 0, how: 'max', softness: 0.02, with: [{ op: 'cone', seed: 0, radius: [150, 210], height: [126.7, 396] }] },
      { op: 'blur', radius: 12 },
      { op: 'curve', power: 1.4, contrast: 1.1, height: 396 },
      { op: 'gullies', seed: 0, scale: 150, octaves: 6, gain: 0.5, depth: 15.84, sharpness: 0.6, branching: 0.6, slope: 3 },
      { op: 'round', radius: 9, amount: 1 },
    ],
    sea: 31.68,
    camera: { mode: 'orbit', yaw: -324.24, pitch: 9.4538, range: 1697 },
  } },
  { name: 'Gullies, soft', config: {
    version: 6,
    land: [
      { op: 'noise', seed: 0, type: 'gradient', scale: 625, octaves: 2, gain: 0.5, height: 72 },
      { op: 'gullies', seed: 0, scale: 300, octaves: 6, gain: 0.45, depth: 12.6, sharpness: 0.3, branching: 0, slope: 0 },
    ],
    sea: -36,
  } },
  { name: 'Gullies, branching', config: {
    version: 6,
    land: [
      { op: 'noise', seed: 0, type: 'gradient', scale: 333.3, octaves: 3, gain: 0.1, height: 72 },
      { op: 'gullies', seed: 0, scale: 300, octaves: 6, gain: 0.5, depth: 12.6, sharpness: 0.7, branching: 0.9, slope: 6 },
    ],
    sea: -21.6,
  } },
  { name: 'Gullies, sharp', config: {
    version: 6,
    land: [
      { op: 'noise', seed: 0, type: 'gradient', scale: 333.3, octaves: 3, gain: 0.1, height: 72 },
      { op: 'gullies', seed: 0, scale: 240, octaves: 6, gain: 0.5, depth: 18, sharpness: 0.8, branching: 0.7, slope: 4 },
    ],
    sea: -39.6,
  } },
  { name: 'Scatter: cones', config: {
    version: 6,
    land: [
      { op: 'flat', level: 0 },
      { op: 'scatter', seed: 1, spacing: 220, evenness: 0.6, how: 'max', softness: 0.02, with: [{ op: 'cone', seed: 0, radius: [200, 450], height: [108, 270], distance: [0, 400], angle: [0, 360] }] },
      { op: 'blur', radius: 12 },
      { op: 'curve', power: 1.4, contrast: 1.1, height: 270 },
      { op: 'gullies', seed: 0, scale: 80, octaves: 6, gain: 0.5, depth: 27, sharpness: 0.8, branching: 0.7, slope: 4 },
      { op: 'round', radius: 6, amount: 1 },
    ],
    sea: 124.2,
  } },
  { name: 'Shawn: cones, blur, curve, gullies, round', config: {
    version: 6,
    land: [
      { op: 'cone', radius: 260, height: 270, distance: 156.2, angle: 309.81 },
      { op: 'union', how: 'max', softness: 0.02, lands: [[{ op: 'cone', radius: 400, height: 202.5, distance: 291.5, angle: 210.96 }], [{ op: 'cone', radius: 400, height: 189, distance: 317.6, angle: 28.179 }], [{ op: 'cone', radius: 450, height: 175.5, distance: 223.6, angle: 116.57 }], [{ op: 'cone', radius: 300, height: 135, distance: 388.3, angle: 145.49 }], [{ op: 'cone', radius: 300, height: 148.5, distance: 390.5, angle: 320.19 }], [{ op: 'cone', radius: 250, height: 108, distance: 380, angle: 90 }]] },
      { op: 'blur', radius: 12 },
      { op: 'curve', power: 1.4, contrast: 1.1, height: 270 },
      { op: 'multiply', strength: 0.37, off: true, with: [{ op: 'noise', seed: 3, type: 'value', scale: 220, octaves: 2, gain: 0.5, ridge: 1, height: 1 }] },
      { op: 'gullies', seed: 0, scale: 80, octaves: 6, gain: 0.5, depth: 27, sharpness: 0.8, branching: 0.7, slope: 4 },
      { op: 'round', radius: 6, amount: 1 },
    ],
    sea: 124.2,
  } },
  { name: 'Ref 3A + round', config: {
    version: 6,
    land: [
      { op: 'cone', radius: 1650, height: 270, distance: 468.6, angle: 309.81 },
      { op: 'union', how: 'max', softness: 0.02, lands: [[{ op: 'cone', radius: 1200, height: 202.5, distance: 874.6, angle: 210.96 }], [{ op: 'cone', radius: 1200, height: 189, distance: 952.9, angle: 28.179 }], [{ op: 'cone', radius: 1350, height: 175.5, distance: 670.8, angle: 116.57 }], [{ op: 'cone', radius: 900, height: 135, distance: 1165, angle: 145.49 }], [{ op: 'cone', radius: 900, height: 148.5, distance: 1172, angle: 320.19 }], [{ op: 'cone', radius: 750, height: 108, distance: 1140, angle: 90 }]] },
      { op: 'warp', strength: 36, with: [{ op: 'noise', seed: 5, type: 'gradient', scale: 500, octaves: 3, gain: 0.5, ridge: 0, height: 108 }] },
      { op: 'curve', power: 1.3, contrast: 1, height: 270 },
      { op: 'multiply', strength: 0.25, with: [{ op: 'noise', seed: 3, type: 'gradient', scale: 400, octaves: 3, gain: 0.5, ridge: 1, height: 1 }] },
      { op: 'gullies', seed: 0, scale: 300, octaves: 6, gain: 0.5, depth: 18.9, sharpness: 0.7, branching: 0.9, slope: 6 },
      { op: 'round', radius: 30, amount: 1 },
    ],
    sea: 0,
    camera: { mode: 'orbit', yaw: 28.648, pitch: 34.377, range: 3200 },
  } },
  { name: 'Ref 3A: spurs (warp + coarse ridged), sharp gullies', config: {
    version: 6,
    land: [
      { op: 'cone', radius: 1650, height: 270, distance: 468.6, angle: 309.81 },
      { op: 'union', how: 'max', softness: 0.02, lands: [[{ op: 'cone', radius: 1200, height: 202.5, distance: 874.6, angle: 210.96 }], [{ op: 'cone', radius: 1200, height: 189, distance: 952.9, angle: 28.179 }], [{ op: 'cone', radius: 1350, height: 175.5, distance: 670.8, angle: 116.57 }], [{ op: 'cone', radius: 900, height: 135, distance: 1165, angle: 145.49 }], [{ op: 'cone', radius: 900, height: 148.5, distance: 1172, angle: 320.19 }], [{ op: 'cone', radius: 750, height: 108, distance: 1140, angle: 90 }]] },
      { op: 'warp', strength: 36, with: [{ op: 'noise', seed: 5, type: 'gradient', scale: 500, octaves: 3, gain: 0.5, ridge: 0, height: 108 }] },
      { op: 'curve', power: 1.3, contrast: 1, height: 270 },
      { op: 'multiply', strength: 0.25, with: [{ op: 'noise', seed: 3, type: 'gradient', scale: 400, octaves: 3, gain: 0.5, ridge: 1, height: 1 }] },
      { op: 'gullies', seed: 0, scale: 300, octaves: 6, gain: 0.5, depth: 18.9, sharpness: 0.7, branching: 0.9, slope: 6 },
    ],
    sea: 0,
    camera: { mode: 'orbit', yaw: 28.648, pitch: 34.377, range: 3200 },
  } },
  { name: 'Ref 3B: spurs, soft gullies', config: {
    version: 6,
    land: [
      { op: 'cone', radius: 1650, height: 270, distance: 468.6, angle: 309.81 },
      { op: 'union', how: 'max', softness: 0.02, lands: [[{ op: 'cone', radius: 1200, height: 202.5, distance: 874.6, angle: 210.96 }], [{ op: 'cone', radius: 1200, height: 189, distance: 952.9, angle: 28.179 }], [{ op: 'cone', radius: 1350, height: 175.5, distance: 670.8, angle: 116.57 }], [{ op: 'cone', radius: 900, height: 135, distance: 1165, angle: 145.49 }], [{ op: 'cone', radius: 900, height: 148.5, distance: 1172, angle: 320.19 }], [{ op: 'cone', radius: 750, height: 108, distance: 1140, angle: 90 }]] },
      { op: 'warp', strength: 36, with: [{ op: 'noise', seed: 5, type: 'gradient', scale: 500, octaves: 3, gain: 0.5, ridge: 0, height: 108 }] },
      { op: 'curve', power: 1.3, contrast: 1, height: 270 },
      { op: 'multiply', strength: 0.25, with: [{ op: 'noise', seed: 3, type: 'gradient', scale: 400, octaves: 3, gain: 0.5, ridge: 1, height: 1 }] },
      { op: 'gullies', seed: 0, scale: 300, octaves: 6, gain: 0.5, depth: 12.6, sharpness: 0.3, branching: 0.3, slope: 0 },
    ],
    sea: 0,
    camera: { mode: 'orbit', yaw: 28.648, pitch: 34.377, range: 3200 },
  } },
  { name: 'Ref 3C: spurs, gullies + fine grain', config: {
    version: 6,
    land: [
      { op: 'cone', radius: 1650, height: 270, distance: 468.6, angle: 309.81 },
      { op: 'union', how: 'max', softness: 0.02, lands: [[{ op: 'cone', radius: 1200, height: 202.5, distance: 874.6, angle: 210.96 }], [{ op: 'cone', radius: 1200, height: 189, distance: 952.9, angle: 28.179 }], [{ op: 'cone', radius: 1350, height: 175.5, distance: 670.8, angle: 116.57 }], [{ op: 'cone', radius: 900, height: 135, distance: 1165, angle: 145.49 }], [{ op: 'cone', radius: 900, height: 148.5, distance: 1172, angle: 320.19 }], [{ op: 'cone', radius: 750, height: 108, distance: 1140, angle: 90 }]] },
      { op: 'warp', strength: 36, with: [{ op: 'noise', seed: 5, type: 'gradient', scale: 500, octaves: 3, gain: 0.5, ridge: 0, height: 108 }] },
      { op: 'curve', power: 1.3, contrast: 1, height: 270 },
      { op: 'multiply', strength: 0.25, with: [{ op: 'noise', seed: 3, type: 'gradient', scale: 400, octaves: 3, gain: 0.5, ridge: 1, height: 1 }] },
      { op: 'gullies', seed: 0, scale: 240, octaves: 6, gain: 0.5, depth: 27, sharpness: 0.8, branching: 0.7, slope: 4 },
    ],
    sea: 0,
    camera: { mode: 'orbit', yaw: 28.648, pitch: 34.377, range: 3200 },
  } },
  { name: 'Ref: cones, ridged multiply, erosion', config: {
    version: 6,
    land: [
      { op: 'cone', radius: 1650, height: 270, distance: 468.6, angle: 309.81 },
      { op: 'union', how: 'max', softness: 0.02, lands: [[{ op: 'cone', radius: 1200, height: 202.5, distance: 874.6, angle: 210.96 }], [{ op: 'cone', radius: 1200, height: 189, distance: 952.9, angle: 28.179 }], [{ op: 'cone', radius: 1350, height: 175.5, distance: 670.8, angle: 116.57 }], [{ op: 'cone', radius: 900, height: 135, distance: 1165, angle: 145.49 }], [{ op: 'cone', radius: 900, height: 148.5, distance: 1172, angle: 320.19 }], [{ op: 'cone', radius: 750, height: 108, distance: 1140, angle: 90 }]] },
      { op: 'curve', power: 1.3, contrast: 1, height: 270 },
      { op: 'multiply', strength: 0.25, with: [{ op: 'noise', seed: 3, type: 'gradient', scale: 600, octaves: 2, gain: 0.5, ridge: 1, height: 1 }] },
      { op: 'gullies', seed: 0, scale: 240, octaves: 6, gain: 0.5, depth: 27, sharpness: 0.8, branching: 0.7, slope: 4 },
    ],
    sea: 0,
    camera: { mode: 'orbit', yaw: 28.648, pitch: 34.377, range: 3200 },
  } },
  { name: 'Ref: cells as peaks, erosion', config: {
    version: 6,
    land: [
      { op: 'cells', seed: 4, mode: 'peak', scale: 500, jitter: 0.9, sharpness: 0.5, height: 270 },
      { op: 'curve', power: 1.3, contrast: 1, height: 270 },
      { op: 'multiply', strength: 0.25, with: [{ op: 'noise', seed: 3, type: 'gradient', scale: 600, octaves: 2, gain: 0.5, ridge: 1, height: 1 }] },
      { op: 'gullies', seed: 0, scale: 240, octaves: 6, gain: 0.5, depth: 27, sharpness: 0.8, branching: 0.7, slope: 4 },
    ],
    sea: 0,
    camera: { mode: 'orbit', yaw: 28.648, pitch: 34.377, range: 3200 },
  } },
  { name: 'Ref: sharp cones, erosion', config: {
    version: 6,
    land: [
      { op: 'cone', radius: 1650, height: 270, distance: 468.6, angle: 309.81 },
      { op: 'union', how: 'max', softness: 0, lands: [[{ op: 'cone', radius: 1200, height: 202.5, distance: 874.6, angle: 210.96 }], [{ op: 'cone', radius: 1200, height: 189, distance: 952.9, angle: 28.179 }], [{ op: 'cone', radius: 1350, height: 175.5, distance: 670.8, angle: 116.57 }], [{ op: 'cone', radius: 900, height: 135, distance: 1165, angle: 145.49 }], [{ op: 'cone', radius: 900, height: 148.5, distance: 1172, angle: 320.19 }], [{ op: 'cone', radius: 750, height: 108, distance: 1140, angle: 90 }]] },
      { op: 'curve', power: 1.5, contrast: 1, height: 270 },
      { op: 'multiply', strength: 0, with: [{ op: 'noise', seed: 3, type: 'gradient', scale: 300, octaves: 2, gain: 0.5, ridge: 1, height: 1 }] },
      { op: 'gullies', seed: 0, scale: 240, octaves: 6, gain: 0.5, depth: 27, sharpness: 0.8, branching: 0.7, slope: 4 },
    ],
    sea: 0,
    camera: { mode: 'orbit', yaw: 28.648, pitch: 34.377, range: 3200 },
  } },
  { name: 'Sharp massifs (reference)', config: {
    version: 6,
    land: [
      { op: 'noise', seed: 2, type: 'gradient', scale: 1000, octaves: 3, gain: 0.35, ridge: 1, damping: 1, peaks: 0.3, height: 129.6 },
      { op: 'curve', power: 2.2, contrast: 1.3, height: 324 },
      { op: 'gullies', seed: 0, scale: 240, octaves: 6, gain: 0.5, depth: 32.4, sharpness: 0.8, branching: 0.7, slope: 4 },
    ],
    sea: -162,
    camera: { mode: 'orbit', yaw: 28.648, pitch: 34.377, range: 3200 },
  } },
  { name: 'Elevated-style', config: {
    version: 6,
    land: [
      { op: 'noise', seed: 0, type: 'gradient', scale: 416.7, octaves: 7, gain: 0.5, damping: 1, height: 72 },
    ],
    sea: -32.4,
  } },
  { name: 'Elevated + sharp gullies', config: {
    version: 6,
    land: [
      { op: 'noise', seed: 0, type: 'gradient', scale: 416.7, octaves: 7, gain: 0.5, damping: 1, height: 72 },
      { op: 'gullies', seed: 0, scale: 240, octaves: 6, gain: 0.5, depth: 18, sharpness: 0.8, branching: 0.7, slope: 4 },
    ],
    sea: -36,
  } },
  { name: 'Branching gullies + soft detail', config: {
    version: 6,
    land: [
      { op: 'noise', seed: 0, type: 'gradient', scale: 333.3, octaves: 3, gain: 0.1, height: 72 },
      { op: 'gullies', seed: 0, scale: 300, octaves: 6, gain: 0.5, depth: 12.6, sharpness: 0.7, branching: 0.9, slope: 6 },
      { op: 'detail', cutoff: 50, strength: 1, with: [{ op: 'noise', seed: 0, type: 'gradient', scale: 625, octaves: 2, gain: 0.5, height: 72 }, { op: 'gullies', seed: 0, scale: 300, octaves: 6, gain: 0.45, depth: 12.6, sharpness: 0.3, branching: 0, slope: 0 }] },
    ],
    sea: -27,
  } },
  { name: 'Elevated, sharp gullies, soft detail', config: {
    version: 6,
    land: [
      { op: 'noise', seed: 0, type: 'gradient', scale: 416.7, octaves: 7, gain: 0.5, damping: 1, height: 72 },
      { op: 'gullies', seed: 0, scale: 240, octaves: 6, gain: 0.5, depth: 18, sharpness: 0.8, branching: 0.7, slope: 4 },
      { op: 'detail', cutoff: 50, strength: 1, with: [{ op: 'noise', seed: 0, type: 'gradient', scale: 625, octaves: 2, gain: 0.5, height: 72 }, { op: 'gullies', seed: 0, scale: 300, octaves: 6, gain: 0.45, depth: 12.6, sharpness: 0.3, branching: 0, slope: 0 }] },
    ],
    sea: -36,
  } },
  { name: 'Elevated + branching gullies', config: {
    version: 6,
    land: [
      { op: 'noise', seed: 0, type: 'gradient', scale: 416.7, octaves: 7, gain: 0.5, damping: 1, height: 72 },
      { op: 'gullies', seed: 0, scale: 300, octaves: 6, gain: 0.5, depth: 12.6, sharpness: 0.7, branching: 0.9, slope: 6 },
    ],
    sea: -36,
  } },
  { name: 'Ridged + sharp gullies + curve', config: {
    version: 6,
    land: [
      { op: 'noise', seed: 0, type: 'gradient', scale: 333.3, octaves: 6, gain: 0.5, ridge: 1, peaks: 1, warp: 0.3, height: 72 },
      { op: 'gullies', seed: 0, scale: 240, octaves: 6, gain: 0.5, depth: 18, sharpness: 0.8, branching: 0.7, slope: 4 },
      { op: 'curve', power: 1.4, contrast: 1.1, height: 180 },
    ],
    sea: -36,
  } },
  { name: 'Gradient noise + soft gullies + branching detail', config: {
    version: 6,
    land: [
      { op: 'noise', seed: 0, type: 'gradient', scale: 333.3, octaves: 3, gain: 0.1, height: 72 },
      { op: 'gullies', seed: 0, scale: 300, octaves: 6, gain: 0.45, depth: 12.6, sharpness: 0.3, branching: 0, slope: 0 },
      { op: 'detail', cutoff: 50, strength: 1, with: [{ op: 'noise', seed: 0, type: 'gradient', scale: 333.3, octaves: 3, gain: 0.1, height: 72 }, { op: 'gullies', seed: 0, scale: 300, octaves: 6, gain: 0.5, depth: 12.6, sharpness: 0.7, branching: 0.9, slope: 6 }] },
    ],
    sea: -36,
  } },
  { name: 'Cone + max, sharp gullies', config: {
    version: 6,
    land: [
      { op: 'cone', radius: 1650, distance: 335.4, angle: 153.43, height: 180 },
      { op: 'union', how: 'max', softness: 0.12, lands: [[{ op: 'noise', seed: 2, type: 'gradient', scale: 350, octaves: 5, gain: 0.5, height: 72 }]] },
      { op: 'gullies', seed: 0, scale: 240, octaves: 6, gain: 0.5, depth: 18, sharpness: 0.8, branching: 0.7, slope: 4 },
    ],
    sea: 45,
  } },
  { name: 'Archipelago', config: {
    version: 6,
    land: [
      { op: 'noise', seed: 4, type: 'gradient', scale: 300, octaves: 6, gain: 0.5, ridge: 0.2, height: 72 },
      { op: 'multiply', strength: 1, with: [{ op: 'island', radius: 1425, falloff: 0.7, distance: 0, height: 1 }] },
      { op: 'gullies', seed: 0, scale: 300, octaves: 6, gain: 0.45, depth: 12.6, sharpness: 0.3, branching: 0, slope: 0 },
    ],
    sea: -9,
  } },
  { name: 'Warped ridges', config: {
    version: 6,
    land: [
      { op: 'noise', seed: 0, type: 'gradient', scale: 333.3, octaves: 6, gain: 0.5, ridge: 1, peaks: 1, warp: 0, height: 72 },
      { op: 'warp', strength: 192, with: [{ op: 'noise', seed: 1, type: 'gradient', scale: 700, octaves: 3, gain: 0.5, height: 72 }] },
      { op: 'gullies', seed: 0, scale: 240, octaves: 6, gain: 0.5, depth: 18, sharpness: 0.8, branching: 0.7, slope: 4 },
    ],
    sea: -36,
  } },
  { name: 'Ridges, soft gullies', config: {
    version: 6,
    land: [
      { op: 'noise', seed: 0, type: 'gradient', scale: 333.3, octaves: 6, gain: 0.5, ridge: 1, peaks: 1, warp: 0.3, height: 72 },
      { op: 'gullies', seed: 0, scale: 300, octaves: 4, gain: 0.5, depth: 12.6, sharpness: 0.3, branching: 0.3, slope: 0 },
    ],
    sea: -36,
  } },
  { name: 'Cells ridges + gullies', config: {
    version: 6,
    land: [
      { op: 'cells', seed: 0, mode: 'F2-F1', scale: 300, jitter: 1, sharpness: 0.5, height: 180 },
      { op: 'gullies', seed: 0, scale: 300, octaves: 6, gain: 0.5, depth: 12.6, sharpness: 0.3, branching: 0.3, slope: 0 },
    ],
    sea: 54,
  } },
  { name: 'Cells F2-F1 + sharp gullies', config: {
    version: 6,
    land: [
      { op: 'cells', seed: 0, mode: 'F2-F1', scale: 300, jitter: 1, sharpness: 0.5, height: 180 },
      { op: 'gullies', seed: 0, scale: 240, octaves: 6, gain: 0.5, depth: 18, sharpness: 0.8, branching: 0.7, slope: 4 },
    ],
    sea: 45,
  } },
  { name: 'Noise + carve with cells (canyons)', config: {
    version: 6,
    land: [
      { op: 'noise', seed: 0, type: 'gradient', scale: 416.7, octaves: 7, gain: 0.5, damping: 1, height: 72 },
      { op: 'carve', depth: 0.35, with: [{ op: 'cells', seed: 1, mode: 'F2-F1', scale: 300, jitter: 1, sharpness: 0.6, height: 180 }] },
    ],
    sea: -45,
  } },
  { name: 'Ridged + replace by slope with cells (mesas)', config: {
    version: 6,
    land: [
      { op: 'noise', seed: 0, type: 'gradient', scale: 333.3, octaves: 6, gain: 0.5, ridge: 1, peaks: 1, warp: 0.3, height: 72 },
      { op: 'replace', slope: 24, height: 8000, softness: 0.3, with: [{ op: 'cells', seed: 2, mode: 'smooth', scale: 350, jitter: 0.9, sharpness: 0.6, height: 180 }] },
    ],
    sea: -54,
  } },
];

