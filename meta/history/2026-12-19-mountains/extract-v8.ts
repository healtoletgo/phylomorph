// Run from the repo root with node meta/history/2026-12-19-mountains/extract-v8.ts.
// Evaluate the authored Form once. Export parameters and control geometry only.
import { readFileSync, writeFileSync } from 'node:fs';
import type { Node } from '../../../src/landfall/field.ts';
import { lookup, type Obj, read, worldOf } from '../../../src/landfall/form/eval.ts';
import { DU, NT, NU, R0 } from '../../../src/landfall/grid.ts';
import { sceneOf } from '../../../src/landfall/world.ts';

const source = 'src/landfall/scenes/v8.form';
const prelude = 'src/landfall/prelude.form';
const scene = sceneOf(readFileSync(source, 'utf8'), readFileSync(prelude, 'utf8'));
const world = worldOf(scene);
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
  if (node?.kind !== kind) throw new Error(`Expected ${kind}, found ${node?.kind}`);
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
    return [{ name, x, z, height: h, bearing: ((Math.atan2(x, -z) * 180) / Math.PI + 360) % 360, radiusFromEye: Math.hypot(x, z) }];
  });
});
const pins = groups(controls.k, 4).map(([x, z, correction, radius]) => {
  const authored = pinParts.find((pin) => pin.x === x && pin.z === z);
  if (!authored) throw new Error(`No authored pin at ${x}, ${z}`);
  return { ...authored, correction, radius };
});
const bedrockWeather = {
  clouds: { cumulus: 0.28 },
  windSpeed: 33 * 0.3 ** 1.25,
  windFrom: 81.5,
  windGust: 0.75,
  visibility: 300,
};
const [rock, snow] = world.matter.layers;
if (!rock || !snow || rock.by !== 'slope' || snow.by !== 'height' || !world.meadow) throw new Error('Unexpected materials');
const meadow = world.meadow;
const fixture = {
  provenance: { source, prelude, weather: 'src/bedrock/air.ts' },
  units: { position: 'metres east and south', height: 'metres', bearing: 'degrees clockwise from north', windSpeed: 'metres per second', visibility: 'kilometres', materials: 'sRGB', rockAngle: 'radians' },
  grid: { columns: NT, rows: NU + 1, radialScale: R0, step: DU },
  sea: world.sea,
  groundAtEye,
  eyeClearance: 1.7,
  views: world.views,
  materials: {
    base: world.matter.color,
    rock: rock.matter.color,
    rockAt: [rock.at, rock.softness],
    snow: snow.matter.color,
    snowAt: [snow.at, snow.softness],
    meadow: meadow.matter.color,
    water: world.ocean.color,
    sky: { air: world.air.color, horizon: world.horizon, zenith: world.zenith },
  },
  weather: bedrockWeather,
  meadow: { seed: meadow.number, height: meadow.height, tuftWidth: meadow.tuftWidth, where: meadow.where,
    damping: meadow.damping, lean: meadow.lean },
  primarySummit: 'summit',
  pins,
  detail: { wavelength, height, octaves, seed },
  ranges: [range(expect(masses.kids[0], 'high'), 'alpine', alpine), range(expect(masses.kids[1], 'high'), 'hills', hills)],
  shore: { level, bank, beach, lip, depth, closed: Boolean(closed), points: groups(shore.k.slice(6), 2), authored: course(object(scene, 'coast')) },
  river: { implicit: trench.k[0] === 1, sections: groups(trench.k.slice(2), 6), authored: course(object(scene, 'river')) },
  runningMinimum: { before: [70, 58, 64, 42, 47], beforeLevels: [70, 58, 58, 42, 42],
    after: [70, 63, 64, 42, 47], afterLevels: [70, 63, 63, 42, 42], changed: [1, 2] },
};
writeFileSync('src/arising/v8.json', `${JSON.stringify(fixture, null, 2)}\n`);
