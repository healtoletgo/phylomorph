// The water lab's experiments: each a preset composition of the kernel's four kinds, with its main parameters as sliders.
// The channel runs along +x (60 m), from y = 0 to 20 (centre 10); the current flows toward +x.
import type { Composition, Feature } from './water-kernel.ts';

export interface Param {
  id: string;
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
}
export interface Experiment {
  id: string;
  label: string;
  note: string;
  params: Param[];
  build(p: Record<string, number>): Composition;
}
const P = (id: string, label: string, min: number, max: number, value: number, step = 0.01): Param => ({
  id,
  label,
  min,
  max,
  step,
  value,
});
const river = (speed: number, extra: Partial<Feature> = {}): Feature => ({
  kind: 'stream',
  x: 30,
  y: 10,
  width: 19,
  speed,
  ...extra,
});

export const EXPERIMENTS: Experiment[] = [
  {
    id: 'glide',
    label: 'Glide',
    note: 'smooth, fast, quiet water with a slow bend',
    params: [P('speed', 'speed m/s', 0.2, 3, 1.3), P('bend', 'bend m', 0, 4, 1.8)],
    build: (p) => ({
      features: [
        river(p['speed'] ?? 1.3, { bend: p['bend'] ?? 1.8, bendLength: 50 }),
        { kind: 'wave', x: 30, y: 10, length: 17, height: 0.05, speed: 1, radius: 40 },
      ],
    }),
  },
  {
    id: 'standing',
    label: 'Standing wave',
    note: 'water runs through crests that stay put',
    params: [
      P('height', 'height m', 0.05, 0.6, 0.32),
      P('length', 'length m', 2.5, 9, 5.2),
      P('speed', 'speed m/s', 0.5, 3, 1.7),
    ],
    build: (p) => ({
      features: [
        river(p['speed'] ?? 1.7),
        {
          kind: 'group',
          x: 20,
          y: 10,
          with: [
            {
              kind: 'wave',
              direction: 17,
              length: p['length'] ?? 5.2,
              height: p['height'] ?? 0.32,
              speed: 0,
              radius: 8,
              width: 12,
            },
            {
              kind: 'wave',
              direction: -17,
              length: p['length'] ?? 5.2,
              height: p['height'] ?? 0.32,
              speed: 0,
              radius: 8,
              width: 12,
            },
          ],
        },
      ],
    }),
  },
  {
    id: 'whirlpool',
    label: 'Whirlpool',
    note: 'a funnel that stays still while its water turns',
    params: [
      P('circulation', 'circulation m2/s', 2, 30, 16),
      P('radius', 'radius m', 0.8, 4, 2),
      P('rate', 'drain m2/s', -8, 2, -3),
      P('depth', 'dip m', 0.1, 1, 0.55),
    ],
    build: (p) => ({
      features: [
        river(0.7),
        {
          kind: 'vortex',
          x: 20,
          y: 10,
          radius: p['radius'] ?? 2,
          circulation: p['circulation'] ?? 16,
          rate: p['rate'] ?? -3,
          height: -(p['depth'] ?? 0.55),
        },
      ],
    }),
  },
  {
    id: 'boil',
    label: 'Upwelling boil',
    note: 'water wells up from below, spreads and drifts downstream; it comes again',
    params: [
      P('rate', 'rate m2/s', 1, 12, 6),
      P('height', 'height m', 0.05, 0.6, 0.3),
      P('period', 'period s', 4, 16, 10),
      P('radius', 'radius m', 0.8, 4, 2.2),
    ],
    build: (p) => ({
      features: [
        river(0.9),
        {
          kind: 'vortex',
          x: 16,
          y: 10,
          radius: p['radius'] ?? 2.2,
          circulation: 0,
          rate: p['rate'] ?? 6,
          height: p['height'] ?? 0.3,
          pulse: {
            period: p['period'] ?? 10,
            in: (p['period'] ?? 10) * 0.25,
            hold: (p['period'] ?? 10) * 0.2,
            out: (p['period'] ?? 10) * 0.4,
          },
          drift: true,
          repeat: { count: 3, spacing: 0 },
        },
      ],
    }),
  },
  {
    id: 'seam',
    label: 'Two currents',
    note: 'a fast current beside a slow one: a shear seam, eddies rolling along it',
    params: [
      P('fast', 'fast m/s', 1, 4, 2.4),
      P('slow', 'slow m/s', 0, 1.5, 0.35),
      P('circulation', 'eddies m2/s', 0, 12, 5),
      P('count', 'eddies', 1, 5, 4, 1),
    ],
    build: (p) => ({
      features: [
        { kind: 'stream', x: 30, y: 5.6, width: 11.2, speed: p['fast'] ?? 2.4 },
        { kind: 'stream', x: 30, y: 14.6, width: 9.6, speed: p['slow'] ?? 0.35 },
        {
          kind: 'vortex',
          x: 6,
          y: 10.1,
          radius: 1.6,
          circulation: p['circulation'] ?? 5,
          height: -0.1,
          drift: true,
          repeat: { count: Math.round(p['count'] ?? 4), spacing: 60 / Math.round(p['count'] ?? 4) },
        },
      ],
    }),
  },
  {
    id: 'train',
    label: 'Wave train',
    note: 'long glassy swells, crossing a little',
    params: [
      P('length', 'length m', 4, 14, 8),
      P('height', 'height m', 0.05, 0.7, 0.4),
      P('speed', 'speed m/s', -3, 4, 2.2),
    ],
    build: (p) => ({
      features: [
        river(0.8),
        {
          kind: 'wave',
          x: 30,
          y: 10,
          direction: 6,
          length: p['length'] ?? 8,
          height: p['height'] ?? 0.4,
          speed: p['speed'] ?? 2.2,
          radius: 38,
          width: 40,
        },
        {
          kind: 'wave',
          x: 30,
          y: 10,
          direction: -24,
          length: (p['length'] ?? 8) * 1.5,
          height: (p['height'] ?? 0.4) * 0.5,
          speed: (p['speed'] ?? 2.2) * 0.8,
          radius: 38,
          width: 40,
        },
      ],
    }),
  },
  {
    id: 'chute',
    label: 'Chute',
    note: 'the surface falls away and the water accelerates, smooth as glass; a tongue pointing downstream',
    params: [P('drop', 'drop m', 0.1, 1.2, 0.7), P('width', 'width m', 1.5, 8, 4.5), P('vee', 'V opening', 0, 1, 0.45)],
    build: (p) => ({
      features: [
        river(1),
        {
          kind: 'ramp',
          x: 17,
          y: 10,
          direction: 0,
          height: -(p['drop'] ?? 0.7),
          width: p['width'] ?? 4.5,
          vee: p['vee'] ?? 0.45,
          span: 9,
          length: 22,
        },
      ],
    }),
  },
  {
    id: 'ribbons',
    label: 'Ribbons',
    note: 'a rock sheds vortices; the turbulence is stretched into long ribbons and carried away',
    params: [
      P('circulation', 'circulation m2/s', 1, 12, 6),
      P('period', 'period s', 4, 14, 8),
      P('speed', 'speed m/s', 0.8, 3, 1.8),
    ],
    build: (p) => ({
      features: [
        river(p['speed'] ?? 1.8),
        {
          kind: 'group',
          x: 15.6,
          y: 10.5,
          repeat: { count: 3, spacing: 0 },
          pulse: { period: p['period'] ?? 8, in: 1.5, hold: (p['period'] ?? 8) * 0.3, out: (p['period'] ?? 8) * 0.4 },
          drift: true,
          with: [
            { kind: 'vortex', y: -1, radius: 0.9, circulation: p['circulation'] ?? 6, height: -0.12 },
            { kind: 'vortex', y: 1, radius: 0.9, circulation: -(p['circulation'] ?? 6), height: -0.12 },
          ],
        },
        // the rock's pillow: water piles against its upstream face
        { kind: 'ramp', x: 12.2, y: 10.5, direction: 0, height: 0.12, width: 0.9, span: 1.6, length: 3 },
      ],
    }),
  },
  {
    id: 'transition',
    label: 'Smooth to disturbed',
    note: 'glide, into a chute, into a hydraulic jump, into a wave train',
    params: [
      P('drop', 'drop m', 0.1, 1, 0.5),
      P('jump', 'jump m', 0.1, 0.9, 0.5),
      P('height', 'waves m', 0.05, 0.6, 0.3),
    ],
    build: (p) => ({
      features: [
        river(1.3),
        {
          kind: 'ramp',
          x: 14,
          y: 10,
          direction: 0,
          height: -(p['drop'] ?? 0.5),
          width: 5,
          vee: 0.35,
          span: 9,
          length: 12,
        },
        {
          kind: 'ramp',
          x: 29,
          y: 10,
          direction: 0,
          height: p['jump'] ?? 0.5,
          width: 0.7,
          vee: -0.25,
          span: 9.5,
          length: 22,
        },
        {
          kind: 'wave',
          x: 50,
          y: 10,
          direction: 4,
          length: 6,
          height: p['height'] ?? 0.3,
          speed: 1.4,
          radius: 11,
          width: 40,
        },
      ],
    }),
  },
];
