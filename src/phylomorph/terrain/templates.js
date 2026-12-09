// Hard-coded starting points for the page's config language (see debug / copy for the format). No saving in the page.
// config := { version: 2, land, sea, height, size, camera }; land := [ step, ... ] (the first step a source); step := { op, seed?, ...values, with?: land }
// Lengths are in L (the land's radius), angles in degrees; a cone or island is put by distance and angle.
const TEMPLATES = [
  { name: 'Shawn\'s favourite: scattered cones', config: {
    version: 2,
    land: [
      { op: 'flat', level: 0 },
      { op: 'scatter', seed: 1, spacing: 0.40667, evenness: 0, how: 'max', softness: 0.02, with: [{ op: 'cone', seed: 0, radius: [0.2, 0.28], height: [0.32, 1], distance: [0, 0.93], angle: [0, 360] }] },
      { op: 'blur', radius: 0.016 },
      { op: 'curve', power: 1.4, contrast: 1.1 },
      { op: 'gullies', seed: 0, scale: 0.2, octaves: 6, gain: 0.5, depth: 0.04, sharpness: 0.6, branching: 0.6, slope: 3 },
      { op: 'round', radius: 0.012, amount: 1 },
    ],
    sea: 0.08,
    height: 2.2,
    haze: 0.27,
    size: 1.5,
    camera: { mode: 'orbit', yaw: -324.24, pitch: 9.4538, distance: 2.2627 },
  } },
  { name: 'Gullies, soft', config: {
    version: 2,
    land: [
      { op: 'noise', seed: 0, type: 'gradient', scale: 0.41667, octaves: 2, gain: 0.5 },
      { op: 'gullies', seed: 0, scale: 0.2, octaves: 6, gain: 0.45, depth: 0.07, sharpness: 0.3, branching: 0, slope: 0 },
    ],
    sea: 0.3,
  } },
  { name: 'Gullies, branching', config: {
    version: 2,
    land: [
      { op: 'noise', seed: 0, type: 'gradient', scale: 0.2222, octaves: 3, gain: 0.1 },
      { op: 'gullies', seed: 0, scale: 0.2, octaves: 6, gain: 0.5, depth: 0.07, sharpness: 0.7, branching: 0.9, slope: 6 },
    ],
    sea: 0.38,
  } },
  { name: 'Gullies, sharp', config: {
    version: 2,
    land: [
      { op: 'noise', seed: 0, type: 'gradient', scale: 0.2222, octaves: 3, gain: 0.1 },
      { op: 'gullies', seed: 0, scale: 0.16, octaves: 6, gain: 0.5, depth: 0.1, sharpness: 0.8, branching: 0.7, slope: 4 },
    ],
    sea: 0.28,
  } },
  { name: 'Scatter: cones', config: {
    version: 2,
    land: [
      { op: 'flat', level: 0 },
      { op: 'scatter', seed: 1, spacing: 0.44, evenness: 0.6, how: 'max', softness: 0.02, with: [{ op: 'cone', seed: 0, radius: [0.4, 0.9], height: [0.4, 1], distance: [0, 0.8], angle: [0, 360] }] },
      { op: 'blur', radius: 0.024 },
      { op: 'curve', power: 1.4, contrast: 1.1 },
      { op: 'gullies', seed: 0, scale: 0.16, octaves: 6, gain: 0.5, depth: 0.1, sharpness: 0.8, branching: 0.7, slope: 4 },
      { op: 'round', radius: 0.012, amount: 1 },
    ],
    sea: 0.46,
    height: 1.5,
    haze: 0,
    size: 1,
  } },
  { name: 'Shawn: cones, blur, curve, gullies, round', config: {
    version: 2,
    land: [
      { op: 'cone', radius: 0.52, height: 1, distance: 0.31241, angle: 309.81 },
      { op: 'union', how: 'max', softness: 0.02, lands: [[{ op: 'cone', radius: 0.8, height: 0.75, distance: 0.5831, angle: 210.96 }], [{ op: 'cone', radius: 0.8, height: 0.7, distance: 0.6353, angle: 28.179 }], [{ op: 'cone', radius: 0.9, height: 0.65, distance: 0.44721, angle: 116.57 }], [{ op: 'cone', radius: 0.6, height: 0.5, distance: 0.77666, angle: 145.49 }], [{ op: 'cone', radius: 0.6, height: 0.55, distance: 0.78102, angle: 320.19 }], [{ op: 'cone', radius: 0.5, height: 0.4, distance: 0.76, angle: 90 }]] },
      { op: 'blur', radius: 0.024 },
      { op: 'curve', power: 1.4, contrast: 1.1 },
      { op: 'multiply', strength: 0.37, off: true, with: [{ op: 'noise', seed: 3, type: 'value', scale: 0.44, octaves: 2, gain: 0.5, ridge: 1 }] },
      { op: 'gullies', seed: 0, scale: 0.16, octaves: 6, gain: 0.5, depth: 0.1, sharpness: 0.8, branching: 0.7, slope: 4 },
      { op: 'round', radius: 0.012, amount: 1 },
    ],
    sea: 0.46,
    height: 1.5,
    haze: 0,
    size: 1,
  } },
  { name: 'Ref 3A + round', config: {
    version: 2,
    land: [
      { op: 'cone', radius: 1.1, height: 1, distance: 0.31241, angle: 309.81 },
      { op: 'union', how: 'max', softness: 0.02, lands: [[{ op: 'cone', radius: 0.8, height: 0.75, distance: 0.5831, angle: 210.96 }], [{ op: 'cone', radius: 0.8, height: 0.7, distance: 0.6353, angle: 28.179 }], [{ op: 'cone', radius: 0.9, height: 0.65, distance: 0.44721, angle: 116.57 }], [{ op: 'cone', radius: 0.6, height: 0.5, distance: 0.77666, angle: 145.49 }], [{ op: 'cone', radius: 0.6, height: 0.55, distance: 0.78102, angle: 320.19 }], [{ op: 'cone', radius: 0.5, height: 0.4, distance: 0.76, angle: 90 }]] },
      { op: 'warp', strength: 0.024, with: [{ op: 'noise', seed: 5, type: 'gradient', scale: 0.33333, octaves: 3, gain: 0.5, ridge: 0 }] },
      { op: 'curve', power: 1.3, contrast: 1 },
      { op: 'multiply', strength: 0.25, with: [{ op: 'noise', seed: 3, type: 'gradient', scale: 0.26667, octaves: 3, gain: 0.5, ridge: 1 }] },
      { op: 'gullies', seed: 0, scale: 0.2, octaves: 6, gain: 0.5, depth: 0.07, sharpness: 0.7, branching: 0.9, slope: 6 },
      { op: 'round', radius: 0.02, amount: 1 },
    ],
    sea: 0,
    height: 1.5,
    camera: { mode: 'orbit', yaw: 28.648, pitch: 34.377, distance: 2.1333 },
  } },
  { name: 'Ref 3A: spurs (warp + coarse ridged), sharp gullies', config: {
    version: 2,
    land: [
      { op: 'cone', radius: 1.1, height: 1, distance: 0.31241, angle: 309.81 },
      { op: 'union', how: 'max', softness: 0.02, lands: [[{ op: 'cone', radius: 0.8, height: 0.75, distance: 0.5831, angle: 210.96 }], [{ op: 'cone', radius: 0.8, height: 0.7, distance: 0.6353, angle: 28.179 }], [{ op: 'cone', radius: 0.9, height: 0.65, distance: 0.44721, angle: 116.57 }], [{ op: 'cone', radius: 0.6, height: 0.5, distance: 0.77666, angle: 145.49 }], [{ op: 'cone', radius: 0.6, height: 0.55, distance: 0.78102, angle: 320.19 }], [{ op: 'cone', radius: 0.5, height: 0.4, distance: 0.76, angle: 90 }]] },
      { op: 'warp', strength: 0.024, with: [{ op: 'noise', seed: 5, type: 'gradient', scale: 0.33333, octaves: 3, gain: 0.5, ridge: 0 }] },
      { op: 'curve', power: 1.3, contrast: 1 },
      { op: 'multiply', strength: 0.25, with: [{ op: 'noise', seed: 3, type: 'gradient', scale: 0.26667, octaves: 3, gain: 0.5, ridge: 1 }] },
      { op: 'gullies', seed: 0, scale: 0.2, octaves: 6, gain: 0.5, depth: 0.07, sharpness: 0.7, branching: 0.9, slope: 6 },
    ],
    sea: 0,
    height: 1.5,
    camera: { mode: 'orbit', yaw: 28.648, pitch: 34.377, distance: 2.1333 },
  } },
  { name: 'Ref 3B: spurs, droplets gullies', config: {
    version: 2,
    land: [
      { op: 'cone', radius: 1.1, height: 1, distance: 0.31241, angle: 309.81 },
      { op: 'union', how: 'max', softness: 0.02, lands: [[{ op: 'cone', radius: 0.8, height: 0.75, distance: 0.5831, angle: 210.96 }], [{ op: 'cone', radius: 0.8, height: 0.7, distance: 0.6353, angle: 28.179 }], [{ op: 'cone', radius: 0.9, height: 0.65, distance: 0.44721, angle: 116.57 }], [{ op: 'cone', radius: 0.6, height: 0.5, distance: 0.77666, angle: 145.49 }], [{ op: 'cone', radius: 0.6, height: 0.55, distance: 0.78102, angle: 320.19 }], [{ op: 'cone', radius: 0.5, height: 0.4, distance: 0.76, angle: 90 }]] },
      { op: 'warp', strength: 0.024, with: [{ op: 'noise', seed: 5, type: 'gradient', scale: 0.33333, octaves: 3, gain: 0.5, ridge: 0 }] },
      { op: 'curve', power: 1.3, contrast: 1 },
      { op: 'multiply', strength: 0.25, with: [{ op: 'noise', seed: 3, type: 'gradient', scale: 0.26667, octaves: 3, gain: 0.5, ridge: 1 }] },
      { op: 'droplets', seed: 0, drops: 300000, strength: 0.25, deposit: 0.3, inertia: 0.05 },
    ],
    sea: 0,
    height: 1.5,
    camera: { mode: 'orbit', yaw: 28.648, pitch: 34.377, distance: 2.1333 },
  } },
  { name: 'Ref 3C: spurs, weak gullies + droplets + fine grain', config: {
    version: 2,
    land: [
      { op: 'cone', radius: 1.1, height: 1, distance: 0.31241, angle: 309.81 },
      { op: 'union', how: 'max', softness: 0.02, lands: [[{ op: 'cone', radius: 0.8, height: 0.75, distance: 0.5831, angle: 210.96 }], [{ op: 'cone', radius: 0.8, height: 0.7, distance: 0.6353, angle: 28.179 }], [{ op: 'cone', radius: 0.9, height: 0.65, distance: 0.44721, angle: 116.57 }], [{ op: 'cone', radius: 0.6, height: 0.5, distance: 0.77666, angle: 145.49 }], [{ op: 'cone', radius: 0.6, height: 0.55, distance: 0.78102, angle: 320.19 }], [{ op: 'cone', radius: 0.5, height: 0.4, distance: 0.76, angle: 90 }]] },
      { op: 'warp', strength: 0.024, with: [{ op: 'noise', seed: 5, type: 'gradient', scale: 0.33333, octaves: 3, gain: 0.5, ridge: 0 }] },
      { op: 'curve', power: 1.3, contrast: 1 },
      { op: 'multiply', strength: 0.25, with: [{ op: 'noise', seed: 3, type: 'gradient', scale: 0.26667, octaves: 3, gain: 0.5, ridge: 1 }] },
      { op: 'gullies', seed: 0, scale: 0.16, octaves: 6, gain: 0.5, depth: 0.1, sharpness: 0.8, branching: 0.7, slope: 4 },
      { op: 'droplets', seed: 0, drops: 200000, strength: 0.2, deposit: 0.3, inertia: 0.05 },
    ],
    sea: 0,
    height: 1.5,
    camera: { mode: 'orbit', yaw: 28.648, pitch: 34.377, distance: 2.1333 },
  } },
  { name: 'Ref: cones, ridged multiply, erosion', config: {
    version: 2,
    land: [
      { op: 'cone', radius: 1.1, height: 1, distance: 0.31241, angle: 309.81 },
      { op: 'union', how: 'max', softness: 0.02, lands: [[{ op: 'cone', radius: 0.8, height: 0.75, distance: 0.5831, angle: 210.96 }], [{ op: 'cone', radius: 0.8, height: 0.7, distance: 0.6353, angle: 28.179 }], [{ op: 'cone', radius: 0.9, height: 0.65, distance: 0.44721, angle: 116.57 }], [{ op: 'cone', radius: 0.6, height: 0.5, distance: 0.77666, angle: 145.49 }], [{ op: 'cone', radius: 0.6, height: 0.55, distance: 0.78102, angle: 320.19 }], [{ op: 'cone', radius: 0.5, height: 0.4, distance: 0.76, angle: 90 }]] },
      { op: 'curve', power: 1.3, contrast: 1 },
      { op: 'multiply', strength: 0.25, with: [{ op: 'noise', seed: 3, type: 'gradient', scale: 0.4, octaves: 2, gain: 0.5, ridge: 1 }] },
      { op: 'gullies', seed: 0, scale: 0.16, octaves: 6, gain: 0.5, depth: 0.1, sharpness: 0.8, branching: 0.7, slope: 4 },
    ],
    sea: 0,
    height: 1.5,
    camera: { mode: 'orbit', yaw: 28.648, pitch: 34.377, distance: 2.1333 },
  } },
  { name: 'Ref: cells as peaks, erosion', config: {
    version: 2,
    land: [
      { op: 'cells', seed: 4, mode: 'peak', scale: 0.33333, jitter: 0.9, sharpness: 0.5 },
      { op: 'curve', power: 1.3, contrast: 1 },
      { op: 'multiply', strength: 0.25, with: [{ op: 'noise', seed: 3, type: 'gradient', scale: 0.4, octaves: 2, gain: 0.5, ridge: 1 }] },
      { op: 'gullies', seed: 0, scale: 0.16, octaves: 6, gain: 0.5, depth: 0.1, sharpness: 0.8, branching: 0.7, slope: 4 },
    ],
    sea: 0,
    height: 1.5,
    camera: { mode: 'orbit', yaw: 28.648, pitch: 34.377, distance: 2.1333 },
  } },
  { name: 'Ref: sharp cones, erosion', config: {
    version: 2,
    land: [
      { op: 'cone', radius: 1.1, height: 1, distance: 0.31241, angle: 309.81 },
      { op: 'union', how: 'max', softness: 0, lands: [[{ op: 'cone', radius: 0.8, height: 0.75, distance: 0.5831, angle: 210.96 }], [{ op: 'cone', radius: 0.8, height: 0.7, distance: 0.6353, angle: 28.179 }], [{ op: 'cone', radius: 0.9, height: 0.65, distance: 0.44721, angle: 116.57 }], [{ op: 'cone', radius: 0.6, height: 0.5, distance: 0.77666, angle: 145.49 }], [{ op: 'cone', radius: 0.6, height: 0.55, distance: 0.78102, angle: 320.19 }], [{ op: 'cone', radius: 0.5, height: 0.4, distance: 0.76, angle: 90 }]] },
      { op: 'curve', power: 1.5, contrast: 1 },
      { op: 'multiply', strength: 0, with: [{ op: 'noise', seed: 3, type: 'gradient', scale: 0.2, octaves: 2, gain: 0.5, ridge: 1 }] },
      { op: 'gullies', seed: 0, scale: 0.16, octaves: 6, gain: 0.5, depth: 0.1, sharpness: 0.8, branching: 0.7, slope: 4 },
    ],
    sea: 0,
    height: 1.5,
    camera: { mode: 'orbit', yaw: 28.648, pitch: 34.377, distance: 2.1333 },
  } },
  { name: 'Sharp massifs (reference)', config: {
    version: 2,
    land: [
      { op: 'noise', seed: 2, type: 'gradient', scale: 0.66667, octaves: 3, gain: 0.35, ridge: 1, damping: 1, peaks: 0.3 },
      { op: 'curve', power: 2.2, contrast: 1.3 },
      { op: 'gullies', seed: 0, scale: 0.16, octaves: 6, gain: 0.5, depth: 0.1, sharpness: 0.8, branching: 0.7, slope: 4 },
    ],
    sea: 0,
    height: 1.8,
    camera: { mode: 'orbit', yaw: 28.648, pitch: 34.377, distance: 2.1333 },
  } },
  { name: 'Elevated-style', config: {
    version: 2,
    land: [
      { op: 'noise', seed: 0, type: 'gradient', scale: 0.2778, octaves: 7, gain: 0.5, damping: 1 },
    ],
    sea: 0.32,
  } },
  { name: 'Elevated + sharp gullies', config: {
    version: 2,
    land: [
      { op: 'noise', seed: 0, type: 'gradient', scale: 0.2778, octaves: 7, gain: 0.5, damping: 1 },
      { op: 'gullies', seed: 0, scale: 0.16, octaves: 6, gain: 0.5, depth: 0.1, sharpness: 0.8, branching: 0.7, slope: 4 },
    ],
    sea: 0.3,
  } },
  { name: 'Branching gullies + soft detail', config: {
    version: 2,
    land: [
      { op: 'noise', seed: 0, type: 'gradient', scale: 0.2222, octaves: 3, gain: 0.1 },
      { op: 'gullies', seed: 0, scale: 0.2, octaves: 6, gain: 0.5, depth: 0.07, sharpness: 0.7, branching: 0.9, slope: 6 },
      { op: 'detail', cutoff: 0.033333, strength: 1, with: [{ op: 'noise', seed: 0, type: 'gradient', scale: 0.41667, octaves: 2, gain: 0.5 }, { op: 'gullies', seed: 0, scale: 0.2, octaves: 6, gain: 0.45, depth: 0.07, sharpness: 0.3, branching: 0, slope: 0 }] },
    ],
    sea: 0.35,
  } },
  { name: 'Elevated, sharp gullies, soft detail', config: {
    version: 2,
    land: [
      { op: 'noise', seed: 0, type: 'gradient', scale: 0.2778, octaves: 7, gain: 0.5, damping: 1 },
      { op: 'gullies', seed: 0, scale: 0.16, octaves: 6, gain: 0.5, depth: 0.1, sharpness: 0.8, branching: 0.7, slope: 4 },
      { op: 'detail', cutoff: 0.033333, strength: 1, with: [{ op: 'noise', seed: 0, type: 'gradient', scale: 0.41667, octaves: 2, gain: 0.5 }, { op: 'gullies', seed: 0, scale: 0.2, octaves: 6, gain: 0.45, depth: 0.07, sharpness: 0.3, branching: 0, slope: 0 }] },
    ],
    sea: 0.3,
  } },
  { name: 'Elevated + branching gullies', config: {
    version: 2,
    land: [
      { op: 'noise', seed: 0, type: 'gradient', scale: 0.2778, octaves: 7, gain: 0.5, damping: 1 },
      { op: 'gullies', seed: 0, scale: 0.2, octaves: 6, gain: 0.5, depth: 0.07, sharpness: 0.7, branching: 0.9, slope: 6 },
    ],
    sea: 0.3,
  } },
  { name: 'Ridged + sharp gullies + curve', config: {
    version: 2,
    land: [
      { op: 'noise', seed: 0, type: 'gradient', scale: 0.2222, octaves: 6, gain: 0.5, ridge: 1, peaks: 1, warp: 0.3 },
      { op: 'gullies', seed: 0, scale: 0.16, octaves: 6, gain: 0.5, depth: 0.1, sharpness: 0.8, branching: 0.7, slope: 4 },
      { op: 'curve', power: 1.4, contrast: 1.1 },
    ],
    sea: 0.3,
  } },
  { name: 'Gradient noise + soft gullies + branching detail', config: {
    version: 2,
    land: [
      { op: 'noise', seed: 0, type: 'gradient', scale: 0.2222, octaves: 3, gain: 0.1 },
      { op: 'gullies', seed: 0, scale: 0.2, octaves: 6, gain: 0.45, depth: 0.07, sharpness: 0.3, branching: 0, slope: 0 },
      { op: 'detail', cutoff: 0.033333, strength: 1, with: [{ op: 'noise', seed: 0, type: 'gradient', scale: 0.2222, octaves: 3, gain: 0.1 }, { op: 'gullies', seed: 0, scale: 0.2, octaves: 6, gain: 0.5, depth: 0.07, sharpness: 0.7, branching: 0.9, slope: 6 }] },
    ],
    sea: 0.3,
  } },
  { name: 'Cone + max, sharp gullies', config: {
    version: 2,
    land: [
      { op: 'cone', radius: 1.1, distance: 0.22361, angle: 153.43 },
      { op: 'union', how: 'max', softness: 0.12, lands: [[{ op: 'noise', seed: 2, type: 'gradient', scale: 0.23333, octaves: 5, gain: 0.5 }]] },
      { op: 'gullies', seed: 0, scale: 0.16, octaves: 6, gain: 0.5, depth: 0.1, sharpness: 0.8, branching: 0.7, slope: 4 },
    ],
    sea: 0.25,
  } },
  { name: 'Archipelago', config: {
    version: 2,
    land: [
      { op: 'noise', seed: 4, type: 'gradient', scale: 0.2, octaves: 6, gain: 0.5, ridge: 0.2 },
      { op: 'multiply', strength: 1, with: [{ op: 'island', radius: 0.95, falloff: 0.7 }] },
      { op: 'gullies', seed: 0, scale: 0.2, octaves: 6, gain: 0.45, depth: 0.07, sharpness: 0.3, branching: 0, slope: 0 },
    ],
    sea: 0.45,
  } },
  { name: 'Warped ridges', config: {
    version: 2,
    land: [
      { op: 'noise', seed: 0, type: 'gradient', scale: 0.2222, octaves: 6, gain: 0.5, ridge: 1, peaks: 1, warp: 0 },
      { op: 'warp', strength: 0.128, with: [{ op: 'noise', seed: 1, type: 'gradient', scale: 0.46667, octaves: 3, gain: 0.5 }] },
      { op: 'gullies', seed: 0, scale: 0.16, octaves: 6, gain: 0.5, depth: 0.1, sharpness: 0.8, branching: 0.7, slope: 4 },
    ],
    sea: 0.3,
  } },
  { name: 'Thermal ridges', config: {
    version: 2,
    land: [
      { op: 'noise', seed: 0, type: 'gradient', scale: 0.2222, octaves: 6, gain: 0.5, ridge: 1, peaks: 1, warp: 0.3 },
      { op: 'thermal', iterations: 80, slope: 28 },
    ],
    sea: 0.3,
  } },
  { name: 'DLA ridges + droplets', config: {
    version: 2,
    land: [
      { op: 'dla', seed: 0, branches: 0.4, reach: 0.5, sharpness: 0.5 },
      { op: 'droplets', seed: 0, drops: 300000, strength: 0.3, deposit: 0.3, inertia: 0.05 },
    ],
    sea: 0.3,
  } },
  { name: 'Cells F2-F1 + sharp gullies', config: {
    version: 2,
    land: [
      { op: 'cells', seed: 0, mode: 'F2-F1', scale: 0.2, jitter: 1, sharpness: 0.5 },
      { op: 'gullies', seed: 0, scale: 0.16, octaves: 6, gain: 0.5, depth: 0.1, sharpness: 0.8, branching: 0.7, slope: 4 },
    ],
    sea: 0.25,
  } },
  { name: 'Noise + carve with dla (canyons)', config: {
    version: 2,
    land: [
      { op: 'noise', seed: 0, type: 'gradient', scale: 0.2778, octaves: 7, gain: 0.5, damping: 1 },
      { op: 'carve', depth: 0.35, with: [{ op: 'dla', seed: 1, branches: 0.4, reach: 0.6, sharpness: 0.6 }] },
    ],
    sea: 0.25,
  } },
  { name: 'Ridged + replace by slope with cells (mesas)', config: {
    version: 2,
    land: [
      { op: 'noise', seed: 0, type: 'gradient', scale: 0.2222, octaves: 6, gain: 0.5, ridge: 1, peaks: 1, warp: 0.3 },
      { op: 'replace', by: 'slope', threshold: 0.4, softness: 0.3, with: [{ op: 'cells', seed: 2, mode: 'smooth', scale: 0.23333, jitter: 0.9, sharpness: 0.6 }] },
    ],
    sea: 0.2,
  } },
];
