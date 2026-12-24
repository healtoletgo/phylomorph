import { allocator } from './gpu.js';
// biome-ignore lint/correctness/useImportExtensions: the page is served the bundled .js (scripts/arising.ts)
import { FLESH, movesOf, skinned } from './moves.js';

// The people's bodies as they are now: their bones, worked out once a picture from the poses they go through (moves.ts),
// which everything that shows them is laid over: their skin and clothes (people.js), what is within them (within.js),
// their drops (becoming.js), the light that goes down them (attending.js) and what a press finds (touched.js).

const CIRCLE = 9; // seconds a breath takes
const ACROSS = 32; // places the ground they stand on is known at, each way
const FINE = 1e-5; // metres to one of the numbers a breath or a shape moves a corner by

/** @typedef {{t: number, foot: number[], middle: number[], reach: number, height: number, width: number, from: number,
 *   to: number, amount: number, breath: number, dq: Float32Array, turns: number}} Now `foot`: what a place of the body is over
 *   (east, up, north, from the Eye); `middle` and `reach`: a ball round them; `turns`: how often their bones have moved */

/** @param {number} bones how many a body has @returns {string} WGSL: `body`, and what lays a place at rest where it is now */
export const bodyWGSL = (bones) => /* wgsl */ `
struct Bodily {
  foot: vec4f,     // what a place of the body is over (east, up, north, from the Eye); w: how deep they have breathed
  middle: vec4f,   // of them as they are now, from the Eye, and metres from it to their furthest
  shapes: vec4f,   // x: how far from the pose they leave to the one they go to; y: metres their ground is across
  bones: array<mat2x4f, ${bones}>,
  land: array<vec4f, ${(ACROSS * ACROSS) / 4}>,    // their ground over the height at their place, a row (east) after a row (south)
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
fn landAt(x: i32, z: i32) -> f32 {
  let k = clamp(z, 0, ${ACROSS - 1}) * ${ACROSS} + clamp(x, 0, ${ACROSS - 1});
  return body.land[k / 4][k % 4];
}
/** how much higher the ground is there than at their place, metres east and south of it */
fn rise(p: vec2f) -> f32 {
  let on = (p / body.shapes.y + 0.5) * ${ACROSS - 1}.0;
  let i = vec2i(floor(on));
  let u = fract(on);
  return mix(mix(landAt(i.x, i.y), landAt(i.x + 1, i.y), u.x), mix(landAt(i.x, i.y + 1), landAt(i.x + 1, i.y + 1), u.x), u.y);
}
/** a place at rest where it is now, from the Eye. The bones were made standing on the ground (grounded.ts); flesh that
 *  would reach into it gives way */
fn carried(by: mat2x4f, p: vec3f) -> vec3f {
  let along = 2.0 * (by[0].w * by[1].xyz - by[1].w * by[0].xyz + cross(by[0].xyz, by[1].xyz));
  let at = turnedBy(by, p) + along * vec3f(1.0, 1.0, -1.0);
  return body.foot.xyz + vec3f(at.x, max(at.y, rise(vec2f(at.x, -at.z))), at.z);
}
`;

/** each pose's shaping of a person's corners, three numbers each, from people.bin's four (scripts/arising-people.ts)
 * @param {any} person @param {Int16Array} shapes */
function fitsOf(person, shapes) {
  return (/** @type {string} */ pose) => {
    const from = 4 * person.corners * person.shapes[person.poses.indexOf(pose)];
    return Int16Array.from({ length: 3 * person.corners }, (_, i) => shapes[from + 4 * Math.floor(i / 3) + (i % 3)]);
  };
}

/** a person's bones and skin as their moves are made from them, and where their first pose is
 * @param {any} person @param {(run: [number, number], Kind: any) => any} sized people.bin's numbers */
function madeOf(person, sized) {
  const { rig, runs, middle } = person;
  const clips = Object.entries(rig.clips).map(([key, { p, q }]) => {
    const places = sized(p, Float32Array);
    return /** @type {const} */ ([key, { p: places, q: sized(q, Int16Array), n: places.length / 3 }]);
  });
  // (the body looks along its own z, and its x is to its left; Landfall's axes, east, up and south)
  const yaw = Math.PI - (person.facing * Math.PI) / 180;
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
  const stands = { yaw, x: -middle[0] * c - middle[1] * s, z: -middle[1] * c + middle[0] * s };
  const body = {
    ...{ rest: sized(rig.rest, Float32Array), still: sized(rig.still, Int16Array), clips: new Map(clips) },
    ...{ lift: rig.lift, h: rig },
  };
  const flesh = {
    ...{ pos: sized(runs.places, Float32Array), skinI: sized(runs.joints, Uint8Array) },
    skinW: sized(runs.shares, Uint8Array),
    fit: fitsOf(person, sized(runs.shapes, Int16Array)),
  };
  return { body, flesh, stands };
}

/**
 * @param {{device: GPUDevice, stats: any, view: () => Float32Array}} context
 * @param {{people: any[], bin: ArrayBuffer, still: () => boolean}} given things.json's
 *   and people.bin; all stop where they are with Still, and one while `stopped` says so
 */
export function createBodies({ device, stats, pictureValues }, { people, bin, still }) {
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
  const LAND = 12 + 8 * joints; // where among a body's numbers its ground begins
  const all = people.map((person) => {
    const { runs } = person;
    const { body, flesh, stands } = madeOf(person, sized);
    const uniform = gpu.buffer({
      label: 'Arising body',
      size: 4 * (LAND + ACROSS * ACROSS),
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    return {
      ...{ person, runs, uniform, body, flesh, stands },
      /** their moves on the land they are on, once it is known @type {ReturnType<typeof movesOf>|null} */
      moves: null,
      bound: device.createBindGroup({ layout, entries: [{ binding: 0, resource: { buffer: uniform } }] }),
      values: new Float32Array(LAND + ACROSS * ACROSS),
      /** how long the clock ran while they were stopped, seconds */
      lost: 0,
      /** where in their moves they should be, seconds */
      due: 0,
      hidden: false,
      now: /** @type {Now|null} */ (null),
    };
  });
  /** how much higher the ground is there than at their place, as the shader's @param {typeof all[number]} one
   * @param {number} x metres east of it @param {number} z and south */
  function rise({ values }, x, z) {
    const [a, b] = [x, z].map((p) => Math.min(Math.max((p / values[9] + 0.5) * (ACROSS - 1), 0), ACROSS - 1.001));
    const [i, j] = [Math.floor(a), Math.floor(b)];
    const at = (/** @type {number} */ k) => values[LAND + k] * (1 - (a - i)) + values[LAND + k + 1] * (a - i);
    return at(j * ACROSS + i) * (1 - (b - j)) + at((j + 1) * ACROSS + i) * (b - j);
  }
  let land = /** @type {import('./ground.js').Ground|null} */ (null);
  let clock = NaN;

  /** @param {typeof all[number]} one @param {number} t */
  function place(one, t) {
    if (!land || !one.moves) throw new Error('Bodies: set the land (setLand) before they are drawn.');
    const { person } = one;
    const { bones, from, to, amount } = one.moves.at(t);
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
      far = Math.max(
        far,
        Math.hypot(foot[0] + x - east, foot[1] + Math.max(y, rise(one, x, z)) - middle[1], foot[2] - z - north),
      );
    const old = one.now;
    const moved = !old || old.dq.some((x, i) => x !== bones.dq[i]);
    const breath = 0.5 - 0.5 * Math.cos((2 * Math.PI * t) / CIRCLE);
    one.now = {
      ...{ t, foot, middle, reach: far + FLESH, height, width: Math.max(e - w, n - s) + 2 * FLESH },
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
    if (one && one.now?.t !== one.due) place(one, one.due);
    return last(i);
  }
  /** one place of the body at rest where it is now, from the Eye @param {number} i */
  function carry(i, mesh) {
    const { foot, dq } = now(i);
    const out = skinned(mesh, /** @type {any} */ ({ dq }), new Float32Array(mesh.pos.length), 0);
    for (let k = 0; k < out.length; k += 3) {
      out[k + 1] = Math.max(out[k + 1], rise(all[i], out[k], out[k + 2])) + foot[1];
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
      const gone = Number.isNaN(clock) ? 0 : at - clock;
      if (Number.isNaN(clock)) for (const one of all) one.lost = at;
      clock = at;
      all.forEach((one, i) => {
        if (still() || stopped[i]) one.lost += gone;
        one.due = Math.max(0, at - one.lost);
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
        const floor = given.height(x, -z);
        one.values[9] = width;
        for (let k = 0; k < ACROSS * ACROSS; k++) {
          const [across, out] = [k % ACROSS, Math.floor(k / ACROSS)].map((n) => (n / (ACROSS - 1) - 0.5) * width);
          one.values[LAND + k] = given.height(x + across, -z - out) - floor;
        }
        const surface = (/** @type {number} */ east, /** @type {number} */ south) =>
          given.height(x + east, -z - south) - floor;
        one.moves = movesOf(one.body, one.flesh, one.person.poses, one.person.hold, one.stands, surface);
        one.hidden = given.hides(x, -z, width / 2, given.height(x, -z) - given.eye + height);
        place(one, one.due);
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
