import { createBending, PIECES } from './bending.js';
import { AWAY, brush, onCircle } from './breathing.js';
import { body, outOfSight } from './clock.js';
import { ease } from './curves.js';
import { allocator, compileWGSL } from './gpu.js';
import { DROPS as DROPS_LAST } from './lengths.js';
import { direction, focal, project } from './lens.js';
import { darkness } from './light.js';
import { message } from './messages.js';
import { crest, isOf, nearIn } from './regions.js';
import { estuary } from './shape.js';

// One thing becoming another: it gives itself up as drops, which leave it from their places on it, travel, and settle at
// places on the other; after a while they go home and it is whole again (meta/design/brought-forward.md). A thing takes
// part by saying where its drops are, how large, of what colour, and with how many petals (none: a round drop): THINGS.

const DROPS = 2200;
const ROW = 8; // numbers a drop: its place from the Eye (east, up, north) and radius, metres; its colour and its petals
const { out: OUT, stay: STAY, read: READ, grows: GROWS } = DROPS_LAST;
const LATE = 0.45; // the share of the going that the last drop waits before it leaves
const FAR = 60; // metres to where the things of the sky are laid: past what stands near, before the land beyond
const rad = Math.PI / 180;
const SEA = estuary.sea;
/** @typedef {import('./regions.js').Region} Region */

const BECOMING = /* wgsl */ `
// grows: -1 where the source parts in drop order, 1 where nothing in the world gives the drops, so they grow there and go; grown: how much of them has grown
struct Going { share: f32, night: f32, grows: f32, grown: f32 }
@group(1) @binding(0) var<uniform> going: Going;
struct Drop {
  @builtin(position) clip: vec4f,
  @location(0) p: vec2f,
  @location(1) @interpolate(flat) colour: vec3f,
  @location(2) @interpolate(flat) how: vec4f,   // its petals, how open they are, how it is turned, how much of it there is
}
fn chance(n: f32) -> f32 { return fract(sin(n * 12.9898) * 43758.5453); }
@vertex fn drop_vs(@builtin(vertex_index) vertex: u32, @builtin(instance_index) index: u32,
  @location(0) a: vec4f, @location(1) from_: vec4f, @location(2) b: vec4f, @location(3) to: vec4f) -> Drop {
  var out: Drop;
  let own = chance(f32(index) + 0.5);
  // (they are laid with the nearest to its new place first, and it goes first unless they leave along a crest)
  let part = clamp((going.share - ${LATE} * f32(index) / ${DROPS}.0) / ${1 - LATE}, 0.0, 1.0);
  let t = part * part * (3.0 - 2.0 * part);
  // by direction and by distance, so nothing on its way to the sky passes through the Eye
  let far = vec2f(length(a.xyz), length(b.xyz));
  var way = normalize(mix(a.xyz / far.x, b.xyz / far.y, t));
  let away = far.x * pow(far.y / far.x, t);
  // on the way they stream together a little, rise, and are stirred
  let air = sin(3.14159 * t);
  let beat = clock() * 0.9 + 6.28 * own;
  way = normalize(way + air * vec3f(0.05 * sin(beat + 3.0 * t), 0.09 + 0.05 * own, 0.05 * cos(1.3 * beat)));
  let settled = 0.004 * vec3f(sin(beat), cos(1.2 * beat), sin(0.8 * beat));
  let at = way * away + settled * min(away, 6.0) * (1.0 - air);
  let px = pixelSize() * away;
  let radius = mix(a.w, b.w, t) * mix(1.0, 0.8, air) * select(1.0, going.grown, going.grows > 0.5);
  let petals = max(from_.w, to.w);
  let open = mix(step(0.5, from_.w), step(0.5, to.w), t);
  let wide = max(radius, 0.75 * px);
  // room for its glow
  let reach = wide * mix(2.6, 1.25, open);
  let corner = vec2f(f32(vertex & 1u), f32(vertex >> 1u)) * 2.0 - 1.0;
  let middle = clipOf(at * max(1.0 - 0.3 / away, 0.1));
  let here = clipOf(at);
  out.clip = vec4f(here.xy + corner * (reach / px) / view[3].xy * here.w, middle.z / middle.w * here.w, here.w);
  // (nothing is drawn of a thing that is still whole)
  if going.grows < 0.5 && (going.share <= 0.0 || (part <= 0.0 && (going.grows < 0.0 || (from_.w < 0.5 && a.w < 0.02)))) { out.clip = vec4f(2.0, 2.0, 2.0, 1.0); }
  out.p = corner * reach / wide;
  out.colour = mix(from_.rgb, to.rgb, t);
  out.how = vec4f(petals, open, own * 6.28 + 0.3 * sin(0.7 * beat), min(1.0, radius * radius / (wide * wide) * 1.3));
  return out;
}
@fragment fn drop_fs(d: Drop) -> @location(0) vec4f {
  let r = length(d.p);
  let turn = atan2(d.p.y, d.p.x) + d.how.z;
  // a round drop opens into a flower: its edge is drawn in between the petals
  let petal = 0.34 + 0.66 * pow(abs(cos(0.5 * d.how.x * turn)), 0.55);
  let edge = mix(1.0, petal, d.how.y);
  let soft = fwidth(r) + 0.01;
  let there = (1.0 - smoothstep(edge - soft, edge + soft, r)) * d.how.w;
  let stand = sqrt(max(1.0 - r * r, 0.0));
  let bead = d.colour * (0.45 + 0.65 * stand) + vec3f(0.9) * pow(max(dot(normalize(vec3f(d.p, stand + 0.01)), normalize(vec3f(-0.45, 0.6, 0.7))), 0.0), 24.0);
  let vein = 0.72 + 0.28 * smoothstep(0.1, 0.9, r) + 0.12 * cos(d.how.x * turn);
  let heart = 1.0 - smoothstep(0.17, 0.27, r);
  let flower = mix(d.colour * vein, vec3f(1.0, 0.78, 0.18), heart);
  let own = mix(bead, flower, d.how.y) * mix(1.0, 0.8, going.night * d.how.y);
  let halo = exp(-2.6 * max(r - 0.6, 0.0)) * (1.0 - smoothstep(1.8, 2.6, r)) * (1.0 - d.how.y) * mix(0.10, 0.34, going.night) * d.how.w;
  return vec4f(own * there + d.colour * halo * (1.0 - there), there);
}
`;

/** The first place on dry land of the dozen `draw` gives; with none of them dry (one looks over the water), the last is
 * brought toward the Eye until it is ashore.
 * @param {() => number[]} draw @param {import('./ground.js').Ground} land */
function dryPlace(draw, land) {
  const dry = ([east, north]) => land.height(east, north) > land.water(east, north) + 0.05;
  let place = draw();
  for (let i = 0; i < 12 && !dry(place); i++) place = draw();
  while (!dry(place) && Math.hypot(...place) > 1) place = place.map((x) => 0.8 * x);
  return place;
}
/** a run of chance, the same every time */
function chanceFrom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
const wayOf = (pan, tilt) => [Math.sin(pan) * Math.cos(tilt), Math.sin(tilt), Math.cos(pan) * Math.cos(tilt)];
/** the way one looks, and what is right and up of it */
const before = ({ pan: bearing, tilt: rise }) => {
  const [pan, tilt] = [bearing * rad, rise * rad];
  const up = [-Math.sin(pan) * Math.sin(tilt), Math.cos(tilt), -Math.cos(pan) * Math.sin(tilt)];
  return { way: wayOf(pan, tilt), right: [Math.cos(pan), 0, -Math.sin(pan)], up };
};
/** places spread over a disc, `turn` golden angles round: right and up, within 1 */
const onDisc = (i) => {
  const [r, a] = [Math.sqrt((i + 0.5) / DROPS), i * 2.399963229728653];
  return [r * Math.cos(a), r * Math.sin(a)];
};
const { flowers: FLOWERS } = estuary.meadow;
/** a linear light as the screen is given it (these drops are not lit) */
const encoded = (x) => (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055);
/** a flower of the meadow's: its colour, somewhere between its petals' two, and how many petals */
function flowerFrom(chance) {
  const { petals, petalCount } = FLOWERS[Math.floor(chance() * FLOWERS.length)];
  const [from, to] = petals.color;
  const own = chance();
  return [...from.map((x, i) => encoded(x + own * (to[i] - x))), petalCount];
}

/** A disc in the sky, facing the Eye: a light's drops. */
const lightOf = (index, size, colour) => ({
  view: (_, v) => {
    const [bearing, up] = body(v, index);
    return { pan: bearing, tilt: Math.max(0, 0.72 * up), fov: 78 };
  },
  hidden: (v) => outOfSight(v, index),
  places(v) {
    const [pan, tilt] = body(v, index).map((x) => x * rad);
    const way = wayOf(pan, tilt);
    const right = [Math.cos(pan), 0, -Math.sin(pan)];
    const up = [-Math.sin(pan) * Math.sin(tilt), Math.cos(tilt), -Math.cos(pan) * Math.sin(tilt)];
    const wide = FAR * Math.tan(size);
    return Array.from({ length: DROPS }, (_, i) => {
      const [x, y] = onDisc(i).map((n) => n * wide);
      return [...way.map((w, k) => w * FAR + right[k] * x + up[k] * y), wide * 0.034, ...colour, 0];
    });
  },
});

/**
 * What can become, or be become. `places(view, view, land, chance)`: DROPS rows; `view`: where to look to see it, if not
 * where one looked; `hidden`: why it is out of sight, or null. `keeps`:
 * that what comes to it keeps its own petals and colour, and its size up to so many times the place's. `waits`: seconds
 * before its drops leave. `grows`: that its drops grow where they start, and nothing in the world leaves as they go.
 */
const THINGS = {
  sun: lightOf(0, 0.021, [1, 0.8, 0.42]),
  moon: lightOf(1, 0.045, [0.86, 0.9, 1]),
  stars: {
    grows: true,
    view: (view) => ({ ...view, tilt: Math.max(view.tilt, 24), fov: Math.max(view.fov, 74) }),
    places(_, view, __, chance) {
      return Array.from({ length: DROPS }, () => {
        const way = wayOf((view.pan + 150 * (chance() - 0.5)) * rad, Math.asin(0.1 + 0.88 * chance()));
        const size = 0.045 + 0.12 * chance() ** 5;
        const hue = chance();
        return [...way.map((x) => x * FAR), size, 1, 0.86 + 0.14 * hue, 0.7 + 0.3 * hue, 0];
      });
    },
  },
  flowers: {
    grows: true,
    hidden: () => (FLOWERS.length ? null : 'No flowers grow in this meadow.'),
    places(_, view, land, chance) {
      return Array.from({ length: DROPS }, () => {
        // (as many to a piece of what one sees, not of the ground)
        const [east, north] = dryPlace(() => {
          const away = 3.2 + 26 * chance() ** 1.7;
          const pan = (view.pan + 74 * (chance() - 0.5)) * rad;
          return [away * Math.sin(pan), away * Math.cos(pan)];
        }, land);
        const away = Math.hypot(east, north);
        const flower = flowerFrom(chance);
        const up = land.height(east, north) - land.eye + 0.34 + 0.4 * chance();
        return [east, up, north, 0.022 + 0.022 * chance() + 0.0012 * away, ...flower];
      });
    },
  },
  circle: {
    keeps: Infinity,
    grows: true,
    view: (view) => ({ ...view, tilt: Math.min(10, Math.max(4, view.tilt)), fov: Math.max(view.fov, 48) }),
    places(_, view, __, chance) {
      const { way, right, up } = before(view);
      return Array.from({ length: DROPS }, (_unused, i) => {
        // the breathing's circle, a little open, its places spread as wide as the brush is full
        const u = (i + chance()) / DROPS;
        const full = brush(u);
        const wide = 1 + 0.15 * full * (chance() + chance() - 1);
        const [x, y] = onCircle(u).map((n) => n * wide);
        const place = way.map((w, k) => w * (AWAY + 0.1 * (chance() - 0.5)) + right[k] * x + up[k] * y);
        return [...place, 0.011 + 0.012 * full * chance(), 1, 0.7, 0.28, 0];
      });
    },
  },
};

const BOX = { wide: 1.9, high: 1 }; // metres before the Eye that words fill, one way or the other
const FINE = 0.1; // metres a line of words must be tall, for drops to say it
const SIDE = 640; // pixels across, where their shape is read
/** Words as a thing: places all over their letters, hung before the Eye. @param {string} text */
function wordsAs(text) {
  const lines = text.split('\n').map((line) => line.trim());
  const canvas = document.createElement('canvas');
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  if (!pen) throw new Error('Becoming: this browser gave no 2D canvas to shape the words on.');
  const font = (size) => `500 ${size}px "Avenir Next", Avenir, "Segoe UI", system-ui, sans-serif`;
  pen.font = font(100);
  const longest = Math.max(...lines.map((line) => pen.measureText(line).width)) / 100; // of a line's height
  const tall = Math.min(BOX.wide / longest, BOX.high / (1.25 * lines.length)); // metres
  const scale = SIDE / (BOX.wide * 1.1);
  [canvas.width, canvas.height] = [SIDE, Math.ceil(1.1 * BOX.high * scale)];
  pen.font = font(tall * scale);
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  for (const [i, line] of lines.entries())
    pen.fillText(line, SIDE / 2, canvas.height / 2 + (i - (lines.length - 1) / 2) * 1.25 * tall * scale);
  const { data } = pen.getImageData(0, 0, SIDE, canvas.height);
  const inked = [];
  for (let i = 0; i < data.length / 4; i++) if (data[4 * i + 3] > 127) inked.push(i);
  return {
    keeps: 1.5, // (a flower no wider than the letters can bear)
    grows: true,
    waits: READ,
    says: text,
    hidden: () =>
      inked.length === 0
        ? 'These words have no letters to show.'
        : tall < FINE
          ? 'There are too many words here to lay with drops.'
          : null,
    view: THINGS.circle.view,
    places(_, view, __, chance) {
      const { way, right, up } = before(view);
      const wide = (1.15 * Math.sqrt(inked.length / (Math.PI * DROPS))) / scale;
      return Array.from({ length: DROPS }, (_unused, i) => {
        const at = inked[Math.floor(((i + chance()) / DROPS) * inked.length)];
        const x = ((at % SIDE) + chance() - SIDE / 2) / scale;
        const y = (canvas.height / 2 - Math.floor(at / SIDE) - chance()) / scale;
        const place = way.map((w, k) => w * AWAY + right[k] * x + up[k] * y);
        return [...place, wide * (0.85 + 0.3 * chance()), 1, 0.8, 0.46, 0];
      });
    },
  };
}

/** One of the people as a thing: places on what shows of them, as many to a piece of it wherever it is.
 * @param {any} person things.json's @param {number} who their number @param {import('./people.js').Bodies} bodies */
function personAs(person, who, bodies) {
  return {
    // (they are seen whole, with the land about them)
    view(view, _, land) {
      const [east, north] = [person.x, -person.z];
      const away = Math.hypot(east, north);
      const up = land.height(east, north) - land.eye + 0.5;
      const fov = Math.min(60, Math.max(40, (Math.atan(1.5 / away) * 2) / rad));
      return { ...view, pan: Math.atan2(east, north) / rad, tilt: Math.atan2(up, away) / rad + 4, fov };
    },
    places(_, __, ___, chance) {
      const { at, triangles, cloth } = bodies.surface(who);
      const many = triangles.length / 3;
      const corner = (t, c) => at.subarray(3 * triangles[3 * t + c], 3 * triangles[3 * t + c] + 3);
      const sums = new Float64Array(many);
      let sum = 0;
      for (let t = 0; t < many; t++) {
        const [a, b, c] = [corner(t, 0), corner(t, 1), corner(t, 2)];
        const [px, py, pz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
        const [qx, qy, qz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
        sum += Math.hypot(py * qz - pz * qy, pz * qx - px * qz, px * qy - py * qx);
        sums[t] = sum;
      }
      const { skin, clothes } = person;
      return Array.from({ length: DROPS }, () => {
        const wanted = chance() * sums[many - 1];
        let [low, high] = [0, many - 1];
        while (low < high) {
          const middle = (low + high) >> 1;
          if (sums[middle] < wanted) low = middle + 1;
          else high = middle;
        }
        let [u, w] = [chance(), chance()];
        if (u + w > 1) [u, w] = [1 - u, 1 - w];
        const [a, b, c] = [0, 1, 2].map((k) => corner(low, k));
        const place = [0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * u + (c[k] - a[k]) * w);
        return [...place, 0.014, ...(cloth(triangles[3 * low]) ? clothes : skin), 0];
      });
    },
  };
}

/**
 * Anything that shows in the picture as a thing: its places are the points of it one sees, in the colours they have there. So
 * nothing has to be known of it but where in the world it is. @param {Region[]} regions
 */
function shownAs(regions) {
  const near = nearIn(regions);
  /** where to look for it: the places of it no land hides, east, up, north, and how large each looks */
  const inSight = (land) =>
    regions
      .flatMap((one) => {
        // (what is everywhere is looked for all round)
        if (one.r < 1e6) return [one];
        return Array.from({ length: 108 }, (_, i) => {
          const [away, a] = [[120, 400, 1500][i % 3], (Math.floor(i / 3) * Math.PI) / 18];
          return { ...one, x: away * Math.sin(a), z: away * Math.cos(a), r: away / 6 };
        });
      })
      .flatMap((one) => {
        const [east, north] = [one.x, -one.z];
        const [ground, level] = [land.height(east, north), land.water(east, north)];
        const wet = one.on === 'water' || one.on === 'sea';
        if (wet && !(level > ground && (one.on === 'water' || level === SEA))) return [];
        const half = typeof one.on === 'number' ? 0.5 * one.on : 0;
        const up = (wet ? level : ground + half) - land.eye;
        const away = Math.hypot(east, north);
        if (away > 6000 || land.hides(east, north, one.r, up + half)) return [];
        // (how much of the view it fills: what lies flat is seen aslant)
        const tall = half || (one.r * Math.abs(up)) / away;
        const size = Math.min(1, one.r / away) * Math.min(1, tall / away);
        return [{ pan: Math.atan2(east, north) / rad, tilt: Math.atan2(up, away) / rad, size }];
      });
  const off = (a, b) => Math.abs(((((a - b + 180) % 360) + 360) % 360) - 180);
  return {
    grows: true,
    waits: READ, // (till one has turned to it, and has seen it)
    hidden: (_, land) => (inSight(land).length ? null : 'It is out of sight from here.'),
    /** toward where most of it is */
    view(view, _, land) {
      const all = inSight(land);
      const around = (way) => all.filter((one) => off(one.pan, way) < 24);
      const sum = (some) => some.reduce((n, one) => n + one.size, 0);
      const ways = Array.from({ length: 60 }, (_way, i) => ({ pan: 6 * i, much: sum(around(6 * i)) }));
      const { pan } = ways.reduce((a, b) => (b.much > a.much ? b : a));
      const those = around(pan);
      const tilt = those.reduce((n, one) => n + one.tilt * one.size, 0) / sum(those);
      return { ...view, pan, tilt, fov: 57 };
    },
    /** @param {any} v the scene, looked at so @param {import('./ground.js').Ground} land @param {() => number} chance
     * @param {import('./layers.js').Scene['picture']} picture @returns {Promise<number[][]>} none, when none of it shows */
    async seen(v, land, chance, picture) {
      const { width, height, colours, far } = await picture(v);
      const found = [];
      for (let i = 0; i < far.length; i++) {
        const away = far[i];
        if (away === Number.POSITIVE_INFINITY) continue;
        const way = direction(v, (i % width) + 0.5, Math.floor(i / width) + 0.5, width, height);
        const [east, up, north] = way.map((x) => x * away);
        const here = near(east, -north);
        if (here.length === 0) continue;
        const [ground, level] = [land.height(east, north), land.water(east, north)];
        const slack = 0.15 + 0.01 * away;
        if (here.some((one) => isOf(one, up + land.eye, ground, level, SEA, slack))) found.push(i);
      }
      if (found.length < 40) return [];
      // (as wide as it takes for all of them to cover it)
      const pixel = 1 / focal(v, width, height);
      const wide = 0.62 * pixel * Math.sqrt(found.length / DROPS);
      return Array.from({ length: DROPS }, (_, n) => {
        const i = found[Math.floor(((n + chance()) / DROPS) * found.length)];
        const [x, y] = [(i % width) + chance(), Math.floor(i / width) + chance()];
        const colour = [0, 1, 2].map((k) => colours[4 * i + k] / 255);
        return [...direction(v, x, y, width, height).map((w) => w * far[i] * 0.995), wide * far[i], ...colour, 0];
      });
    },
  };
}

/** The drops of two things paired, so that few paths cross, `keeps` telling which side keeps what comes to it: both are laid from left to right, then the shortest way first unless the surface parts along a crest. */
function paired(a, b, keeps, takes) {
  const across = ([east, , north]) => Math.atan2(east, north);
  const middle = across(a[0]);
  const from = (one) => {
    const off = across(one) - middle;
    return off - 2 * Math.PI * Math.round(off / (2 * Math.PI));
  };
  const [left, right] = [a, b].map((all) => all.map((row) => [from(row), row]).sort((p, q) => p[0] - q[0]));
  const angle = (p, q) => {
    const [m, n] = [p, q].map((one) => Math.hypot(one[0], one[1], one[2]));
    return Math.acos(Math.min(1, (p[0] * q[0] + p[1] * q[1] + p[2] * q[2]) / (m * n)));
  };
  const pairs = left.map(([, one], i) => ({
    one,
    other: right[i][1],
    far: takes ? -crest(one) : angle(one, right[i][1]),
  }));
  const keep = (to, own, most) =>
    own[7] > 0 ? [...to.slice(0, 3), Math.min(own[3], most * to[3]), ...own.slice(4)] : to;
  return Float32Array.from(
    pairs
      .sort((p, q) => p.far - q.far)
      .flatMap(({ one, other }) => [
        ...(keeps[0] ? keep(one, other, keeps[0]) : one),
        ...(keeps[1] ? keep(other, one, keeps[1]) : other),
      ]),
  );
}

/** @typedef {{began: number, from: any, to: any, stones: Set<any> | undefined, river: boolean, drops: Float32Array | null, grows: boolean, waits: number,
 *   home: number, most: number, time: import('./time.js').Time, alone: (work: () => void) => void}} Going one going on: when it began and when it goes home (s), and
 *   how far out it is by then (1: all the way) */

/** a thing's places; of a form, what shows of it where one will look, or else where it shows best */
async function placesOf(one, v, looks, land, chance, picture) {
  if (one.places) return one.places(v, looks, land, chance);
  const at = await one.seen({ ...v, ...looks }, land, chance, picture);
  return at.length ? at : one.seen({ ...v, ...one.view(looks, v, land) }, land, chance, picture);
}
/** why one side of a becoming can't be seen, or null; for a form of the scene, which side it is */
function unseen(one, side, v, land) {
  const why = one.hidden?.(v, land) ?? null;
  return why && one.seen ? `What it ${side} is out of sight from here.` : why;
}
function thingsOf(people, bodies) {
  const persons = people.map((one, i) => personAs(one, i, bodies));
  /** @param {string | {person: number} | {words: string} | {shown: Region[]}} name */
  function thing(name) {
    if (typeof name === 'object' && 'words' in name) return wordsAs(name.words);
    if (typeof name === 'object' && 'shown' in name) return shownAs(name.shown);
    const found = typeof name === 'string' ? THINGS[name] : persons[name.person];
    if (!found)
      throw new Error(
        `Becoming: nothing here is ${JSON.stringify(name)}. Use ${Object.keys(THINGS).join(', ')} or a person.`,
      );
    return found;
  }

  return thing;
}

/** What goes itself when these regions become something: which rocks, and whether they are `only` that; and the river, of
 * which it may be a `part`: the water layer draws one course, and a reach of it can't take the rest.
 * @param {Region[]} regions @param {any[]} rocks @param {any[]} words @param {any[]} plants */
function goneFrom(regions, rocks, words, plants) {
  const sources = new Set(regions.map((r) => [r.x, r.z, r.on].join()));
  const those = (/** @type {any[]} */ all) => new Set(all.filter((r) => sources.has([r.x, r.z, r.height].join())));
  const [stones, letters, trees] = [those(rocks), those(words), those(plants)];
  const water = regions.filter((r) => r.on === 'water');
  const river = water.length > 0;
  const whole = () =>
    estuary.river.authored.knots.every(([x, z]) => water.some((r) => Math.hypot(x - r.x, z - r.z) < r.r));
  return {
    ...{ stones, letters, trees, river, takes: river || stones.size + letters.size + trees.size > 0 },
    only: stones.size > 0 && stones.size === regions.length,
    part: river && !whole(),
  };
}

/** @param {import('./light.js').LayerContext} context */
async function dropPipelines(context) {
  const { device, code, layout, formats, depth, stats } = context;
  const gpu = allocator(device, stats);
  const { VERTEX, FRAGMENT } = GPUShaderStage;
  const own = device.createBindGroupLayout({ entries: [{ binding: 0, visibility: VERTEX | FRAGMENT, buffer: {} }] });
  const module = await compileWGSL(device, 'Arising becoming', code + BECOMING);
  const over = /** @type {const} */ ({ srcFactor: 'one', dstFactor: 'one-minus-src-alpha' });
  const pipelines = new Map();
  const rows = {
    ...{ arrayStride: 8 * ROW, stepMode: /** @type {const} */ ('instance') },
    attributes: [0, 1, 2, 3].map((i) => ({
      ...{ shaderLocation: i, offset: 16 * i },
      format: /** @type {const} */ ('float32x4'),
    })),
  };
  for (const format of formats) {
    const pipeline = await device.createRenderPipelineAsync({
      label: `Arising becoming ${format}`,
      layout: device.createPipelineLayout({ bindGroupLayouts: [layout, own] }),
      vertex: { module, entryPoint: 'drop_vs', buffers: [rows] },
      fragment: { module, entryPoint: 'drop_fs', targets: [{ format, blend: { color: over, alpha: over } }] },
      primitive: { topology: 'triangle-strip' },
      depthStencil: depth.blended,
    });
    pipelines.set(format, pipeline);
    stats.pipelineBuilds++;
  }
  const { UNIFORM, VERTEX: ROWS, COPY_DST } = GPUBufferUsage;
  const drops = gpu.buffer({ label: 'Arising drops', size: 8 * ROW * DROPS, usage: ROWS | COPY_DST });
  const uniform = gpu.buffer({ label: 'Arising becoming', size: 16, usage: UNIFORM | COPY_DST });
  const bound = device.createBindGroup({ layout: own, entries: [{ binding: 0, resource: { buffer: uniform } }] });
  return { gpu, drops, uniform, bound, pipelines };
}

/** What a becoming says as it begins: to those who can't see it, and to all when its stones are too many to bend into the
 * words, and go as drops. @param {any} a @param {any} b @param {number} stones those that would bend */
const saidOf = (a, b, stones) => ({
  says: [a.says, b.says].filter(Boolean).join(', then '),
  passed: stones > PIECES ? `${stones} stones go as drops: up to ${PIECES} can bend into the words themselves.` : '',
});
/** @param {import('./light.js').LayerContext} context @param {import('./layers.js').Scene} scene */
export async function createBecoming(
  context,
  { things: { people, rocks, words, plants }, layer, bodies, still, picture, fail },
) {
  const { device, group, pictureValues } = context;
  const { gpu, drops, uniform, bound, pipelines } = await dropPipelines(context);
  const bending = await createBending(context, layer);
  const thing = thingsOf(people, bodies);
  let land = /** @type {import('./ground.js').Ground|null} */ (null);
  let now = /** @type {Going|null} */ (null);
  let share = 0;
  /** how much of `now.from` has left; and whether the last picture showed that */
  let left = 0;
  let shows = false;
  /** the one to begin when this one is home */
  let next = /** @type {Going|null} */ (null);
  /** how many times as fast as usual this one goes home */
  let haste = 1;
  /** Tell the bodies who stops: whoever is becoming something, or something them, now or next. */
  function tellBodies() {
    const within = [now, next].flatMap((one) => (one ? [one.from.person, one.to.person] : []));
    for (const i of bodies.stopped.keys()) bodies.stopped[i] = within.includes(i);
  }
  /** one is over, and `going` begins, if any */
  function begin(going) {
    if (now?.river) layer('water').leave(2);
    if (now?.bends) bending.end();
    else if (now?.stones?.size) layer('rocks').leave(null, 2);
    if (now?.letters?.size) layer('words').leave(now.letters, 3, 0);
    if (now?.trees?.size) layer('plants').leave(null, 0);
    if (now?.from.person !== undefined) bodies.left[now.from.person] = 0;
    now = going;
    next = null;
    tellBodies();
    share = 0;
    left = 0;
    haste = 1;
    if (now?.bends) bending.begin(now.stones, now.to.words, land);
    if (now?.drops) start(now.drops);
  }
  /** its drops are laid, and it goes */
  function start(laid) {
    if (laid.length > 0) device.queue.writeBuffer(drops, 0, laid);
    now.began = now.time.now();
    now.home = now.began + now.waits + OUT + STAY;
  }
  const home = () => {
    if (!now || now.time.now() > now.home) return false;
    now.home = now.time.now();
    now.most = share;
    return true;
  };
  function prepare() {
    if (!now?.drops) return;
    const t = now.time.now() - now.began - now.waits;
    const held = now.most - (haste * Math.max(0, now.time.now() - now.home)) / OUT;
    share = Math.max(0, Math.min(held, t / OUT));
    // (with nothing to travel, the drops are at the one place, and then at the other)
    if (still()) share = Number(t >= 0 && now.time.now() < now.home);
    const after = -held * OUT; // seconds since they came home
    if (after >= 0 && (still() || !now.grows || after > GROWS)) return begin(next);
    const grown = still() ? 1 : ease((t + now.waits) / GROWS) * (1 - ease(after / GROWS));
    left = ease(share / LATE);
    if (now.from.person !== undefined) bodies.left[now.from.person] = left;
    if (now.bends) return bending.set(share);
    if (now.takes) {
      const i = Math.ceil((share * DROPS) / LATE);
      const height = i === 0 ? 2 : i >= DROPS ? -2 : crest([...now.drops.subarray(i * 2 * ROW, i * 2 * ROW + 3)]);
      if (now.river) layer('water').leave(height);
      if (now.stones?.size) layer('rocks').leave(now.stones, height);
      if (now.letters?.size) layer('words').leave(now.letters, height, left);
      if (now.trees?.size) layer('plants').leave(now.trees, Math.min(1, i / DROPS));
    }
    const night = darkness(pictureValues());
    device.queue.writeBuffer(uniform, 0, Float32Array.of(share, night, now.takes ? -1 : Number(now.grows), grown));
  }
  /** Whether a point of the picture is on the drops; `finger` is their least reach, pixels. */
  function find(v, w, h, x, y, finger) {
    if (!now?.drops || (share <= 0 && !now.grows)) return false;
    if (now.bends) return bending.at(v, w, h, x, y, finger);
    const side = share > 0.5 ? ROW : 0;
    for (let i = side; i < now.drops.length; i += 2 * ROW * 5) {
      const at = project(v, /** @type {[number, number, number]} */ ([...now.drops.subarray(i, i + 3)]), w, h);
      if (at && Math.hypot(x - at[0], y - at[1]) < 0.6 * finger) return true;
    }
    return false;
  }
  return {
    name: 'becoming',
    /** what one takes when it begins (processes.js) */
    ...{ needs: ['drops'], uses: ['view'] },
    prepare() {
      // (a picture has been drawn since it was whole again)
      shows = now !== null;
      now?.alone(prepare);
    },
    blended(pass, format) {
      if (!now?.drops || now.bends || (share <= 0 && !now.grows)) return;
      pass.setBindGroup(0, group);
      pass.setBindGroup(1, bound);
      pass.setPipeline(pipelines.get(format));
      pass.setVertexBuffer(0, drops);
      pass.draw(4, DROPS);
    },
    solid: bending.solid,
    shade: bending.shade,
    setLand(given) {
      land = given;
    },
    destroy() {
      bending.destroy();
      for (const one of [drops, uniform]) gpu.free(one);
    },
    /** Begin. @param {{from: any, to: any}} of @param {any} v the scene as it is @param {{pan: number, tilt: number, fov: number}} view
     *   where one looked before @param {import('./processes.js').With} with_ @returns {import('./processes.js').Playing | {hidden: string}} */
    begin({ from, to }, v, view, { time, alone }) {
      if (!land) throw new Error('Becoming: set the land (setLand) before it starts.');
      const [a, b] = [thing(from), thing(to)];
      const hidden = unseen(a, 'comes from', v, land) ?? unseen(b, 'becomes', v, land);
      if (hidden) return { hidden };
      const looks = [a, b].reduce((at, one) => one.view?.(at, v, land) ?? at, view);
      const chance = chanceFrom(20261224);
      const both = [a, b];
      const { only, part, ...gone } = goneFrom(from.shown ?? [], rocks, words, plants);
      const { stones, takes } = gone;
      if (part) return { hidden: 'Only the whole river can leave its bed. Write from = river.' };
      // (a stone has a shape to bend: the words come out of it, and it needs no drops)
      const bends = to.words !== undefined && only && bending.can(stones, land);
      const pair = ([one, other]) => paired(one, other, [a.keeps, b.keeps], takes);
      const known = bends || both.every((one) => one.places);
      const atOnce = bends
        ? new Float32Array(0)
        : known
          ? pair(both.map((one) => one.places(v, looks, land, chance)))
          : null;
      const grows = !takes && a.grows === true;
      const going = {
        ...{ from, to, bends, ...gone },
        drops: atOnce,
        grows,
        waits: a.waits ?? 0,
        ...{ began: 0, home: 0, most: 1, time, alone },
      };
      const drop = () => {
        if (next === going) next = null;
        else if (now === going) begin(next);
      };
      if (!known)
        Promise.all(both.map((one) => placesOf(one, v, looks, land, chance, picture)))
          .then((laid) => {
            if (laid.some((all) => all.length === 0)) {
              const side = laid[0].length === 0 ? 'comes from' : 'becomes';
              message(`Nothing shows from here of what it ${side}, so it did not begin.`);
              return drop();
            }
            going.drops = pair(laid);
            if (now === going) start(going.drops);
          })
          .catch((error) => {
            drop();
            fail(error, 'Finding what shows of it');
          });
      // (one that is going on goes home first, and quickly)
      if (now) {
        now.time.resume();
        home();
        haste = 4;
        next = going;
        tellBodies();
      } else begin(going);
      return {
        ...{ view: looks, ...saidOf(a, b, to.words && only ? stones.size : 0) },
        moving: () => now === going || next === going,
        /** (the drops are sent home early) */
        stop() {
          if (next === going) {
            next = null;
            tellBodies();
          } else if (now === going && !going.drops) begin(next);
          else if (now === going) home();
        },
        end() {
          if (now === going) begin(next);
        },
        find: (...at) => now === going && find(...at),
      };
    },
    /** Whether one is going on. */
    moving: () => (now ? !now.time.paused() : shows),
    /** How much of a light of the sky has left it, 0 to 1 (of a person: bodies.left). @param {'sun' | 'moon'} name */
    left: (name) => (now?.from === name ? left : 0),
  };
}
