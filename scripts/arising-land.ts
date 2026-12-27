// The estuary as the Eye's shaders read it (src/arising/bellstone-estuary.json), from the authored scene,
// src/arising/bellstone-estuary.form.
// `npm run arising` writes it anew each time: change the scene, never the JSON. Parameters and control geometry only.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { DU, NT, NU, R0 } from '../src/arising/grid.ts';
import { type Flower, lookup, type Obj, read, worldOf } from '../src/language/eval.ts';
import type { Node } from '../src/language/field.ts';
import { sceneOf } from '../src/language/read.ts';
import { forPage } from './arising-leaves.ts';
import { undrawnIn } from './arising-undrawn.ts';

const source = 'src/arising/bellstone-estuary.form';
const prelude = 'src/language/prelude.form';
const scene = sceneOf(readFileSync(source, 'utf8'), readFileSync(prelude, 'utf8'), 'bellstone-estuary.form');
/** the scene, read once for the land and for what stands on it */
export const world = worldOf(scene);
const span = { start: 0, end: 0, line: 1, col: 1 };

function object(parent: Obj, name: string) {
  const child = read(parent, name, span);
  if (child.t !== 'obj') throw new Error(`Expected object ${name}`);
  return child;
}

function groups(values: readonly number[], stride: number) {
  if (values.length % stride) throw new Error('Invalid control data length');
  return Array.from({ length: values.length / stride }, (_, i) => values.slice(i * stride, (i + 1) * stride));
}

function expect(node: Node | undefined, kind: Node['kind']) {
  if (node?.kind !== kind)
    throw new Error(
      `${source}: Arising can shape one ground only: the library's, with one river and two ranges in its masses. ` +
        `Where it needs "${kind}" this one has "${node?.kind ?? 'nothing'}". ` +
        "Write the ground's height, rivers and masses as they were.",
    );
  return node;
}

function range(node: Node, name: string, authored: Obj) {
  const [from, to, near, far, edge] = expect(node.kids[0], 'sector').k;
  const dilation = expect(node.kids[0]?.kids[0], 'dilate');
  const erosion = expect(dilation.kids[0], 'erode');
  const gullies = expect(erosion.kids[0], 'gullies');
  const curve = expect(gullies.kids[0], 'curve');
  const blur = expect(curve.kids[0], 'blur');
  const cones = expect(blur.kids[0]?.kids[1], 'peak');
  const crest = expect(node.kids[1], 'ridge');
  const [radius, raise, falloff] = crest.k;
  const [scale, octaves, gain, depth, sharpness, branching, slopeDegrees, seed] = gullies.k;
  const [power, contrast, referenceHeight] = curve.k;
  const scatter = Object.fromEntries(
    ['number', 'spacing', 'evenness', 'reachIn', 'reachOut', 'massRadius', 'massHeight'].map((key) => {
      const prop = read(authored, key, span);
      if (prop.t === 'num') return [key, prop.v];
      if (prop.t === 'range') return [key, [prop.lo, prop.hi]];
      throw new Error(`Invalid scatter property ${key}`);
    }),
  );
  return {
    name,
    sector: { from, to, near, far, edge },
    scatter,
    cones: groups(cones.k, 4),
    blur: blur.k[0],
    curve: { power, contrast, referenceHeight },
    gullies: { scale, octaves, gain, depth, sharpness, branching, slopeDegrees, seed },
    erosion: erosion.k[0],
    dilation: dilation.k[0],
    crest: { radius, height: raise, falloff, points: groups(crest.k.slice(3), 2) },
  };
}

const ground = object(scene, 'ground');
const alpine = object(ground, 'alpine');
const hills = object(ground, 'hills');
const rivers = read(ground, 'rivers', span);
const riverCount = rivers.t === 'list' ? rivers.items.length : 0;
if (riverCount !== 1)
  throw new Error(
    `${source}: Arising draws one river, and the ground has ${riverCount}. Write rivers = [river] in it.`,
  );
const trench = expect(world.height, 'trench');
const controls = expect(trench.kids[0]?.kids[0], 'bump');
const shore = expect(trench.kids[0]?.kids[1], 'shore');
const detail = expect(shore.kids[0]?.kids[0], 'noise');
const [wavelength, height, octaves, seed] = detail.k;
const [level, bank, beach, lip, depth, closed] = shore.k;
const high = expect(shore.kids[0]?.kids[1], 'high');
const groundAtEye = expect(high.kids[0], 'flat').k[0];
const masses = expect(high.kids[1]?.kids[1], 'high');
const course = (owner: Obj) => {
  const data = read(owner, 'course', span);
  if (data.t !== 'course') throw new Error('Expected authored course');
  return { knots: data.knots, closed: data.closed, sections: data.values };
};
const pinParts = [alpine, hills, ground].flatMap((part) => {
  const names = [...part.members.keys()];
  if (part !== ground) names.push('pass');
  return names.flatMap((name) => {
    if (!lookup(part, name)) return [];
    const child = read(part, name, span);
    if (child.t !== 'obj' || !lookup(child, 'where')) return [];
    const where = read(child, 'where', span);
    if (where.t !== 'place' || where.h === undefined) return [];
    const { x, z, h } = where;
    return [
      {
        name,
        x,
        z,
        height: h,
        bearing: ((Math.atan2(x, -z) * 180) / Math.PI + 360) % 360,
        radiusFromEye: Math.hypot(x, z),
      },
    ];
  });
});
const pins = groups(controls.k, 4).map(([x, z, correction, radius]) => {
  const authored = pinParts.find((pin) => pin.x === x && pin.z === z);
  if (!authored) throw new Error(`No authored pin at ${x}, ${z}`);
  return { ...authored, correction, radius };
});
const { weather, opening, growth, moons, notDrawn } = world;
const [first, ...others] = world.stands.map((one) => one.path);
if (others.length)
  throw new Error(
    `${source}: Arising draws one meadow, ${first}, and would leave out ${others.join(', ')}. ` +
      `Take out all but one, or change the height, flowers and where of ${first}.`,
  );
if (notDrawn.length)
  throw new Error(
    `${source}: nothing draws ${notDrawn.join(', ')}. Take it out, or make it from a form the prelude has.`,
  );
if (!weather) throw new Error(`${source}: the scene says no weather. Write part weather = weather { ... } in it.`);
if (!opening) throw new Error(`${source}: the scene says no opening. Write part opening = moment { ... } in it.`);
const [rock, snow] = world.matter.layers;
if (!rock || !snow || rock.by !== 'slope' || snow.by !== 'height' || !world.meadow)
  throw new Error(
    `${source}: Arising draws a ground of one matter, rock where it is steep and snow where it is high, ` +
      'and a meadow. Write its matter as higher(steeper(grass, rock, 52°, 0.2), snow, 1700m, 0.3).',
  );
const meadow = world.meadow;
const five = ({ color, transmission }: Flower['petals']) => ({
  color: color.map((c) => c.map((x) => Number(x.toPrecision(5)))),
  transmission,
});
const flowerOut = ({ petals, middle, ...shape }: Flower) => ({ ...shape, petals: five(petals), middle: five(middle) });
const fixture = {
  provenance: { source, prelude },
  units: {
    position: 'metres east and south',
    height: 'metres',
    bearing: 'degrees clockwise from north',
    windSpeed: 'metres per second',
    visibility: 'kilometres',
    materials: 'sRGB',
    flowers: 'linear light',
    rockAngle: 'radians',
  },
  grid: { columns: NT, rows: NU + 1, radialScale: R0, step: DU },
  sea: world.sea,
  groundAtEye,
  eyeHeight: world.eyeHeight,
  latitude: world.latitude,
  opening,
  growth,
  moons,
  poses: world.people.map(({ pose }) => pose),
  views: world.views,
  scores: { anywhere: world.scores.anywhere.map(forPage), here: world.scores.here.map(forPage) },
  playing: world.playing.map(forPage),
  materials: {
    rock: rock.matter.color,
    rockAt: [rock.at, rock.softness],
    snow: snow.matter.color,
    snowAt: [snow.at, snow.softness],
    soil: world.soil.color,
    pebbles: world.pebbles.color,
    meadow: meadow.matter.color,
  },
  weather: { ...weather, visibility: weather.visibility / 1000 },
  meadow: {
    seed: meadow.number,
    height: meadow.height,
    where: meadow.where,
    transmission: meadow.matter.transmission,
    flowers: meadow.flowers.map(flowerOut),
    beds: world.beds.map(({ flower, ...bed }) => ({ ...bed, ...flowerOut(flower) })),
  },
  primarySummit: 'summit',
  pins,
  detail: { wavelength, height, octaves, seed },
  ranges: [
    range(expect(masses.kids[0], 'high'), 'alpine', alpine),
    range(expect(masses.kids[1], 'high'), 'hills', hills),
  ],
  shore: {
    level,
    bank,
    beach,
    lip,
    depth,
    closed: Boolean(closed),
    points: groups(shore.k.slice(6), 2),
    authored: course(object(scene, 'coast')),
  },
  river: {
    implicit: trench.k[0] === 1,
    sections: groups(trench.k.slice(2), 6),
    authored: course(object(scene, 'river')),
  },
};
// (all that is drawn has been read now)
const { notes, refused } = undrawnIn(scene);
for (const one of notes) process.stderr.write(`${source}:${one}\n`);
if (refused.length) throw new Error(`${source} says what nothing draws:\n${refused.join('\n')}`);
/** bellstone-estuary.json's text */
export const landText = execFileSync(
  'node_modules/.bin/biome',
  ['format', '--stdin-file-path=src/arising/bellstone-estuary.json'],
  {
    input: JSON.stringify(fixture),
    encoding: 'utf8',
  },
);
