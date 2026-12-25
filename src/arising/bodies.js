// The people's bodies as they are now: their bones, worked out once a picture from the poses they go through (moves.ts),
// which everything that shows them is laid over: their skin and clothes (people.js), what is within them (within.js),
// their drops (becoming.js), the light that goes down them (attending.js) and what a press finds (touched.js).
import { createFollowing } from './follows.js';
import { allocator } from './gpu.js';
import { message } from './messages.js';
// biome-ignore lint/correctness/useImportExtensions: the page is served the bundled .js (scripts/arising.ts)
import { bodySum, FLESH, PLACES, played, skinned } from './playback.js';

const CIRCLE = 9; // seconds a breath takes
const FINE = 1e-5; // metres to one of the numbers a breath or a shape moves a corner by

/** @typedef {{t: number, foot: number[], middle: number[], reach: number, height: number, width: number, from: number,
 *   to: number, amount: number, breath: number, dq: Float32Array, turns: number}} Now `foot`: what a place of the body is over
 *   (east, up, north, from the Eye); `middle` and `reach`: a ball round them; `turns`: how often their bones have moved */

/** @param {number} bones how many a body has @returns {string} WGSL: `body`, and what lays a place at rest where it is now */
export const bodyWGSL = (bones) => /* wgsl */ `
struct Bodily {
  foot: vec4f,     // what a place of the body is over (east, up, north, from the Eye); w: how deep they have breathed
  middle: vec4f,   // of them as they are now, from the Eye, and metres from it to their furthest
  shapes: vec4f,   // x: how far from the pose they leave to the one they go to
  bones: array<mat2x4f, ${bones}>,
}
@group(1) @binding(0) var<uniform> body: Bodily;
/** what carries a place: its four joints' turns and moves, by their shares (as dual quaternions; body.ts, skinned) */
fn carrier(joints: vec4u, shares: vec4f) -> mat2x4f {
  let first = body.bones[joints.x];
  var all = first * shares.x;
  for (var k = 1u; k < 4u; k++) {
    let one = body.bones[joints[k]];
    all += one * select(shares[k], -shares[k], dot(one[0], first[0]) < 0.0);
  }
  return all * (1.0 / length(all[0]));
}
fn turnedBy(by: mat2x4f, v: vec3f) -> vec3f {
  let c = cross(by[0].xyz, cross(by[0].xyz, v) + by[0].w * v);
  return (v + 2.0 * c) * vec3f(1.0, 1.0, -1.0);
}
/** a place at rest where it is now, from the Eye. The bones were made standing on the ground (grounded.ts), and they
 *  are all that says where the flesh is */
fn carried(by: mat2x4f, p: vec3f) -> vec3f {
  let along = 2.0 * (by[0].w * by[1].xyz - by[1].w * by[0].xyz + cross(by[0].xyz, by[1].xyz));
  let at = turnedBy(by, p) + along * vec3f(1.0, 1.0, -1.0);
  return body.foot.xyz + at;
}
`;

/** what keeps a motion from being theirs: made for another person or round, another body, or other ground
 * @param {any} person @param {any} made playback.ts's `Made` @param {Float32Array} rest
 * @param {(east: number, south: number) => number} surface */
function otherwise(person, made, rest, surface) {
  const round = (/** @type {any} */ of) => JSON.stringify([of.x, of.z, of.facing, of.round]);
  if (round(made) !== round(person)) return 'another person or round';
  if (Math.abs(made.body - bodySum(rest)) > 2) return 'another body';
  const off = Math.max(...PLACES.map(([east, south], i) => Math.abs(surface(east, south) - made.ground[i])));
  return off < 0.005 ? '' : `ground up to ${(100 * off).toFixed(1)} cm from this`;
}

/** what keeps a person from standing as their poses say, where they are: parts that do not reach the ground (found when
 * their motion was made), and rocks and water, which the ground they are made on knows nothing of
 * @param {any} person @param {any[]} floating @param {import('./ground.js').Ground} given
 * @param {(east: number, south: number) => number} surface @param {any[]} rocks */
function said(person, floating, given, surface, rocks) {
  const { x, z, width } = person;
  const who = `The person at ${x.toFixed(1)} m east, ${(-z).toFixed(1)} m north`;
  for (const { pose, bearer, gap } of floating)
    message(
      `${who}: in ${pose} their ${bearer} is ${(100 * gap).toFixed(1)} cm off ${bearer.startsWith('hand') ? 'their knee' : 'the ground'}.`,
    );
  const rock = rocks.find((r) => Math.hypot(r.x - x, r.z - z) < (width + r.width) / 2);
  if (rock)
    message(
      `${who} stands where a rock is (${rock.width.toFixed(1)} m wide): their body is not laid on it. Move them.`,
    );
  const wet = [-0.5, 0, 0.5].some((east) =>
    [-0.5, 0, 0.5].some(
      (south) =>
        given.water(x + east * width, -z - south * width) > given.height(x, -z) + surface(east * width, south * width),
    ),
  );
  if (wet) message(`${who} stands in water: their body is laid on the ground under it. Move them.`);
}
/** the ground about a person, in their own place (ground.js's height, from theirs)
 * @param {import('./ground.js').Ground|null} given @param {any} person */
function surfaceOf(given, { x, z }) {
  if (!given) throw new Error('Bodies: set the land (setLand) before their moves are given (play).');
  const floor = given.height(x, -z);
  return (/** @type {number} */ east, /** @type {number} */ south) => given.height(x + east, -z - south) - floor;
}
/** metres from the Eye past which a person is not moved: they are a few dots there */
const FAR = 150;

/**
 * @param {{device: GPUDevice, stats: any, view: () => Float32Array}} context
 * @param {{people: any[], bin: ArrayBuffer, still: () => boolean, rocks: any[],
 *   state: () => {poses: string[]}}} given things.json's
 *   and people.bin; all stop where they are with Still, and one while `stopped` says so
 */
export function createBodies({ device, stats, pictureValues }, { people, bin, still, rocks, state }) {
  /** for each person: how much of them has left as drops, 0 to 1, and whether they stop for it (becoming.js says both) */
  const left = people.map(() => 0);
  const stopped = people.map(() => false);
  const gpu = allocator(device, stats);
  const layout = device.createBindGroupLayout({
    entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: {} }],
  });
  const sized = (/** @type {[number, number]} */ [start, count], /** @type {any} */ Kind) => {
    if (start + count * Kind.BYTES_PER_ELEMENT > bin.byteLength)
      throw new Error(
        `people.bin holds ${bin.byteLength} bytes, too few for things.json's people. Run npm run arising.`,
      );
    return new Kind(bin, start, count);
  };
  const joints = Math.max(1, ...people.map((one) => one.rig.parents.length));
  const NUMBERS = 12 + 8 * joints; // a body's: where it is, then each joint's turn and move
  const all = people.map((person) => {
    const { runs } = person;
    const frame = { rest: sized(person.rig.rest, Float32Array), parents: person.rig.parents };
    /** until the rest of their moves has come, the pose they open in */
    const moves = played(frame, sized(person.opens, Uint8Array));
    const uniform = gpu.buffer({
      label: 'Arising body',
      size: 4 * NUMBERS,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    return {
      ...{ person, runs, uniform, frame, moves },
      /** whether all of their moves has come */
      whole: false,
      bound: device.createBindGroup({ layout, entries: [{ binding: 0, resource: { buffer: uniform } }] }),
      values: new Float32Array(NUMBERS),
      /** where in their moves they are, on the way to the pose they were given */
      follows: createFollowing(person.round, moves.stretches),
      /** how long they have lived, which their breath goes by, seconds */
      lived: 0,
      hidden: false,
      now: /** @type {Now|null} */ (null),
    };
  });
  let land = /** @type {import('./ground.js').Ground|null} */ (null);
  let clock = NaN;

  /** @param {typeof all[number]} one */
  function place(one) {
    if (!land) throw new Error('Bodies: set the land (setLand) before they are drawn.');
    const { person } = one;
    const { bones, from, to, amount } = one.moves.at(one.follows.at());
    let [w, e, n, s, top, far] = [Infinity, -Infinity, -Infinity, Infinity, -Infinity, 0];
    for (const [x, y, z] of bones.wp) {
      [w, e, s, n] = [Math.min(w, x), Math.max(e, x), Math.min(s, -z), Math.max(n, -z)];
      top = Math.max(top, y);
    }
    const [a, b] = [person.shapes[from], person.shapes[to]];
    const [east, north] = [person.x + (w + e) / 2, -person.z + (s + n) / 2];
    const up = land.height(person.x, -person.z) - land.eye;
    const height = top + FLESH;
    const foot = [person.x, up, -person.z];
    const middle = [east, up + height / 2, north];
    for (const [x, y, z] of bones.wp)
      far = Math.max(far, Math.hypot(foot[0] + x - east, foot[1] + y - middle[1], foot[2] - z - north));
    const old = one.now;
    const moved = !old || old.dq.some((x, i) => x !== bones.dq[i]);
    const breath = 0.5 - 0.5 * Math.cos((2 * Math.PI * one.lived) / CIRCLE);
    one.now = {
      ...{ t: one.lived, foot, middle, reach: far + FLESH, height, width: Math.max(e - w, n - s) + 2 * FLESH },
      ...{ from: a, to: b, amount, breath, dq: bones.dq, turns: (old?.turns ?? 0) + Number(moved) },
    };
    one.values.set([...foot, breath, ...middle, far + FLESH, amount]);
    one.values.set(bones.dq, 12);
    device.queue.writeBuffer(one.uniform, 0, one.values);
    stats.uploadedBytes += one.values.byteLength;
  }
  /** where they were when last seen @param {number} i @returns {Now} */
  function last(i) {
    const found = all[i]?.now;
    if (!found) throw new Error(`Bodies: person ${i} is asked for before they were placed.`);
    return found;
  }
  /** where they are now, seen or not @param {number} i @returns {Now} */
  function now(i) {
    const one = all[i];
    if (one && one.now?.t !== one.lived) place(one);
    return last(i);
  }
  /** one place of the body at rest where it is now, from the Eye @param {number} i */
  function carry(i, mesh) {
    const { foot, dq } = now(i);
    const out = skinned(mesh, /** @type {any} */ ({ dq }), new Float32Array(mesh.pos.length), 0);
    for (let k = 0; k < out.length; k += 3) {
      out[k + 1] += foot[1];
      out[k] += foot[0];
      out[k + 2] = foot[2] - out[k + 2];
    }
    return out;
  }
  const chakras = people.map(({ within }) => ({
    pos: Float32Array.from(within.chakras.flatMap((/** @type {any} */ one) => one.at)),
    skinI: Uint8Array.from(within.chakras.flatMap((/** @type {any} */ one) => one.joints)),
    skinW: Uint8Array.from(within.chakras.flatMap((/** @type {any} */ one) => one.shares)),
  }));
  return {
    layout,
    code: bodyWGSL(joints),
    bound: (/** @type {number} */ i) => all[i].bound,
    now,
    last,
    /** Whether nearer land hides all they go over. */
    hidden: (/** @type {number} */ i) => all[i].hidden,
    /** Where they are at this picture. @param {(i: number) => boolean} seen whether a person shows; one who does not is left
     * as they were, and is where they should be when they next show */
    step(seen) {
      const { 17: at } = pictureValues();
      const gone = Number.isNaN(clock) ? 0 : Math.max(0, at - clock);
      clock = at;
      const { poses } = state();
      all.forEach((one, i) => {
        const { x, z } = one.person;
        one.follows.take(poses[i]);
        if (!still() && !stopped[i] && Math.hypot(x, z) <= FAR) {
          one.lived += gone;
          // (till their moves have come they stay in the pose they open in)
          if (one.whole) one.follows.go(gone);
        }
        if (seen(i)) now(i);
      });
    },
    left,
    stopped,
    /** The land they stand on. @param {import('./ground.js').Ground} given */
    setLand(given) {
      land = given;
      for (const one of all) {
        const { x, z, width, height } = one.person;
        one.hidden = given.hides(x, -z, width / 2, given.height(x, -z) - given.eye + height);
        const surface = surfaceOf(given, one.person);
        const other = otherwise(one.person, one.moves.made, one.frame.rest, surface);
        if (other)
          message(`The motion of the person at ${x.toFixed(1)} m east was made for ${other}. Run npm run arising.`);
        said(one.person, one.moves.floating, given, surface, rocks);
        place(one);
      }
    },
    /** All of their moves, motion.bin's, once it has come. @param {ArrayBuffer} motion */
    play(motion) {
      for (const one of all) {
        const [start, count] = one.person.motion;
        if (start + count > motion.byteLength)
          throw new Error(`motion.bin holds ${motion.byteLength} bytes, too few. Run npm run arising.`);
        const moves = played(one.frame, new Uint8Array(motion, start, count));
        const made = moves.made.key === one.moves.made.key ? '' : 'another build of the scene';
        const other = otherwise(one.person, moves.made, one.frame.rest, surfaceOf(land, one.person)) || made;
        if (other) {
          message(`motion.bin was made for ${other}: they stay in the pose they open in. Run npm run arising.`);
          continue;
        }
        one.moves = moves;
        one.whole = true;
      }
    },
    /** Their chakras' places, the lowest first. @param {number} i @returns {number[][]} */
    chakras(i) {
      const at = carry(i, chakras[i]);
      return people[i].within.chakras.map((/** @type {any} */ _, /** @type {number} */ k) => [
        ...at.subarray(3 * k, 3 * k + 3),
      ]);
    },
    /** Their whole surface: each corner's place, the triangles, and which corners are clothes. @param {number} i */
    surface(i) {
      const { runs, person } = all[i];
      const { from, to, amount, breath } = now(i);
      const pos = sized(runs.places, Float32Array).slice();
      const [breaths, shapes] = [sized(runs.breath, Int16Array), sized(runs.shapes, Int16Array)];
      const [a, b] = [from, to].map((shape) => 4 * person.corners * shape);
      for (let v = 0; v < person.corners; v++)
        for (let k = 0; k < 3; k++) {
          const at = 4 * v + k;
          pos[3 * v + k] += FINE * (breath * breaths[at] + (1 - amount) * shapes[a + at] + amount * shapes[b + at]);
        }
      const facings = sized(runs.facings, Int8Array);
      return {
        at: carry(i, { pos, skinI: sized(runs.joints, Uint8Array), skinW: sized(runs.shares, Uint8Array) }),
        triangles: sized(runs.triangles, Uint16Array),
        cloth: (/** @type {number} */ v) => facings[4 * v + 3] < 0,
      };
    },
    /** Where each of them is, as touched.js takes it: Landfall's coordinates, how tall they are now and how wide. */
    stand: () =>
      all.map(({ now: is }) => {
        if (!is) throw new Error('Bodies: they are asked for before they were placed.');
        return { x: is.middle[0], z: -is.middle[2], height: is.height, width: is.width };
      }),
    destroy() {
      for (const { uniform } of all) gpu.free(uniform);
    },
  };
}
