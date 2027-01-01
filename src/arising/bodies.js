// The people's bodies as they are now: their bones, worked out once a picture from the poses they go through (moves.ts),
// which everything that shows them is laid over: their skin and clothes (people.js), what is within them (within.js),
// their drops (becoming.js), the light that goes down them (attending.js) and what a press finds (touched.js).
import { fk } from './body.ts';
import { createFollowing } from './follows.js';
import { allocator } from './gpu.js';
import { breathIn } from './light.js';
import { message } from './messages.js';
// biome-ignore lint/correctness/useImportExtensions: the page is served the bundled .js (scripts/arising.ts)
import { bodySum, breathing, FLESH, PLACES, played, skinned } from './playback.js';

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
/** how each joint is turned from the one that carries it, four numbers each, and where the hips are; the bearing they face
 * (degrees from north: 180 is toward the Eye, from north of it), and where it is, metres from the Eye's foot
 * @typedef {{p: [number, number, number], q: Float32Array, facing: number, where: {x: number, z: number, up: number}}} Turns */
/** where their own moves have them, breathing @param {any} one @param {number} breath */
function moved({ moves, follows, breathed, person: { round, x, z } }, breath) {
  const { bones, from, to, amount } = moves.at(follows.at());
  return { from, to, amount, bones: breathed(bones, breath, round[from], round[to], amount), where: { x, z, up: 0 } };
}
/** where the turns they are given have them. (Their flesh is as in standing: each pose's own comes with the packs.)
 * @param {any} one @param {Turns} given */
function turned({ frame, person: { round } }, { p, q, facing, where }) {
  const standing = round.indexOf('standing');
  const body = /** @type {any} */ ({ rest: frame.rest, h: { bones: frame.parents, parents: frame.parents } });
  return {
    from: standing,
    to: standing,
    amount: 0,
    bones: fk(body, { p, q }, Math.PI - (facing * Math.PI) / 180),
    where,
  };
}
/** @param {Turns|null} turns @param {number} joints */
function checkTurns(turns, joints) {
  if (!turns) return;
  if (turns.q.length !== 4 * joints)
    throw new Error(`Turns of ${turns.q.length} numbers were given; this body has ${joints} joints, 4 numbers each.`);
  const { x, z, up } = turns.where;
  if (![...turns.p, ...turns.q, turns.facing, x, z, up].every(Number.isFinite))
    throw new Error('Turns were given with something that is no number, in p, q, facing or where.');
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
      breathed: breathing(person.rig.bones, frame.parents, frame.rest),
      /** whether all of their moves has come */
      whole: false,
      bound: device.createBindGroup({ layout, entries: [{ binding: 0, resource: { buffer: uniform } }] }),
      values: new Float32Array(NUMBERS),
      /** where in their moves they are, on the way to the pose they were given */
      follows: createFollowing(person.round, moves.stretches),
      /** how long they have lived, seconds: they are placed again when it has gone on */
      lived: 0,
      hidden: false,
      /** what says where they are at a breath: their own moves, or the turns they were given (give) */
      goes: moved,
      now: /** @type {Now|null} */ (null),
    };
  });
  let land = /** @type {import('./ground.js').Ground|null} */ (null);
  let clock = NaN;

  /** @param {typeof all[number]} one */
  function place(one) {
    if (!land) throw new Error('Bodies: set the land (setLand) before they are drawn.');
    const { person } = one;
    const breath = breathIn(pictureValues());
    const { bones, from, to, amount, where: stands } = one.goes(one, breath);
    let [w, e, n, s, top, far] = [Infinity, -Infinity, -Infinity, Infinity, -Infinity, 0];
    for (const [x, y, z] of bones.wp) {
      [w, e, s, n] = [Math.min(w, x), Math.max(e, x), Math.min(s, -z), Math.max(n, -z)];
      top = Math.max(top, y);
    }
    const [a, b] = [person.shapes[from], person.shapes[to]];
    const [east, north] = [stands.x + (w + e) / 2, -stands.z + (s + n) / 2];
    const up = land.height(stands.x, -stands.z) - land.eye + stands.up;
    const height = top + FLESH;
    const foot = [stands.x, up, -stands.z];
    const middle = [east, up + height / 2, north];
    for (const [x, y, z] of bones.wp)
      far = Math.max(far, Math.hypot(foot[0] + x - east, foot[1] + y - middle[1], foot[2] - z - north));
    const old = one.now;
    const stirred =
      !old ||
      old.foot.some((x, i) => x !== foot[i]) ||
      old.breath !== breath ||
      old.dq.some((x, i) => x !== bones.dq[i]);
    one.now = {
      ...{ t: one.lived, foot, middle, reach: far + FLESH, height, width: Math.max(e - w, n - s) + 2 * FLESH },
      ...{ from: a, to: b, amount, breath, dq: bones.dq, turns: (old?.turns ?? 0) + Number(stirred) },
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
  /** the chakras' places on a body at rest, worked out when they are first asked for @type {any[]} */
  const chakras = [];
  const chakrasOf = (/** @type {number} */ i) => {
    const its = people[i].within.chakras;
    chakras[i] ??= {
      pos: Float32Array.from(its.flatMap((/** @type {any} */ one) => one.at)),
      skinI: Uint8Array.from(its.flatMap((/** @type {any} */ one) => one.joints)),
      skinW: Uint8Array.from(its.flatMap((/** @type {any} */ one) => one.shares)),
    };
    return chakras[i];
  };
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
    /** How one's joints are turned, in place of their own moves; null gives those back. @param {number} i @param {Turns|null} turns */
    give(i, turns) {
      const one = all[i];
      if (!one) throw new Error(`Bodies: there is no person ${i}, of ${all.length}.`);
      checkTurns(turns, one.frame.parents.length);
      one.goes = turns ? () => turned(one, turns) : moved;
      place(one);
    },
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
      const at = carry(i, chakrasOf(i));
      return people[i].within.chakras.map((/** @type {any} */ _, /** @type {number} */ k) => [
        ...at.subarray(3 * k, 3 * k + 3),
      ]);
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
