// Someone breathing: a drop of light comes from the seed's stone and hangs before the Eye; it swells on the breath in, and
// on each breath out it lays its share of a circle. When the last is laid the circle closes, turns once, gathers back into
// the drop, and the drop goes home (meta/design/brought-forward.md; docs/explorers/ten-breaths.html).
import { BREATHING, FLIGHT } from './breathing-wgsl.js';
import { ease } from './curves.js';
import { allocator, compileWGSL } from './gpu.js';
import { DROP as BREATHING_DROP } from './lengths.js';
import { focal, project } from './lens.js';
import { darkness } from './light.js';

const { comes: COMES, home: GOES_HOME } = BREATHING_DROP;
/** metres before the Eye, the circle's radius, and the drop's at rest and with all its ink */
export const AWAY = 3.2;
const RADIUS = 0.5;
const DROP = { small: 0.045, full: 0.1 };
/** how much larger a breath in makes it, so that it is seen to breathe with no word */
const SWELLS = 0.9;
/** how far over the middle of the view it hangs, radians, and how fast it comes after a turn, a second */
const OVER = 0.12;
const FOLLOWS = 5;
/** seconds it takes to come, to go home, and to gather when it is let go early */
const EARLY = 1.6;
/** what a breath out adds to the wind, and a breath in takes from it, m/s */
const AIR = { out: 3.2, in: 1.2 };
const GAP = 0.42;
const START = 0.16;

const clamp = (x) => Math.min(1, Math.max(0, x));
/** a place on the circle at a share of it, right and up from its middle (breathing-wgsl.js, stroke) */
export const onCircle = (u) => {
  const a = START + u * (2 * Math.PI - GAP);
  return [RADIUS * Math.sin(a), RADIUS * Math.cos(a)];
};
/** how full the brush is there */
export const brush = (u) => 0.42 + 0.58 * Math.max(0, Math.sin(Math.PI * Math.min(1, u * 1.05))) ** 0.7;

/**
 * @typedef {{count: number, inhale: number, exhale: number}} Breathing
 * Where the practice is at a time since it began (s): what is going on, which breath, and how far through it.
 * @typedef {{doing: 'coming' | 'in' | 'out' | 'closed' | 'gathering' | 'home' | 'over', breath: number, share: number}} Stage
 */
/** @param {Breathing} of @param {number} time @returns {Stage} */
export function stageAt({ count, inhale, exhale }, time) {
  if (time < COMES) return { doing: 'coming', breath: 0, share: time / COMES };
  const each = inhale + exhale;
  const t = time - COMES;
  const breath = Math.floor(t / each);
  const into = t - breath * each;
  if (breath < count)
    return into < inhale
      ? { doing: 'in', breath, share: into / inhale }
      : { doing: 'out', breath, share: (into - inhale) / exhale };
  const after = t - count * each;
  if (after < each) return { doing: 'closed', breath: count, share: after / each };
  if (after < each + exhale) return { doing: 'gathering', breath: count, share: (after - each) / exhale };
  const home = (after - each - exhale) / GOES_HOME;
  return home < 1 ? { doing: 'home', breath: count, share: home } : { doing: 'over', breath: count, share: 1 };
}

/** Where it hangs, and the picture's right and up there: it goes with the view, a little after it, as something light does.
 * @param {[number, number] | null} faced the bearing and the height it hung at, radians; null: it is there at once
 * @param {ArrayLike<number>} forward where one looks (east, up, north) @param {number} near the share of the way it comes, 0 to 1 */
export function hangs(faced, forward, near) {
  const [pan, tilt] = [Math.atan2(forward[0], forward[2]), Math.asin(Math.max(-1, Math.min(1, forward[1])))];
  const to = Math.min(1.4, tilt + OVER);
  const [was, high] = faced ?? [pan, to];
  // (the shorter way round)
  const turn = Math.atan2(Math.sin(pan - was), Math.cos(pan - was));
  const [a, b] = [was + turn * near, high + (to - high) * near];
  return {
    faces: /** @type {[number, number]} */ ([a, b]),
    at: [Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)].map((x) => AWAY * x),
    right: [Math.cos(a), 0, -Math.sin(a)],
    up: [-Math.sin(a) * Math.sin(b), Math.cos(b), -Math.cos(a) * Math.sin(b)],
  };
}

/** @param {import('./light.js').LayerContext} context @param {import('./layers.js').Scene} scene */
export async function createBreathing(
  { device, code, layout, group, formats, depth, stats, pictureValues },
  { still, wind, breathSound, volume },
) {
  const gpu = allocator(device, stats);
  const module = await compileWGSL(device, 'Arising breathing', code + BREATHING);
  const { VERTEX, FRAGMENT } = GPUShaderStage;
  const own = device.createBindGroupLayout({
    label: 'Arising breathing',
    entries: [{ binding: 0, visibility: VERTEX | FRAGMENT, buffer: {} }],
  });
  const over = /** @type {const} */ ({ srcFactor: 'one', dstFactor: 'one-minus-src-alpha' });
  const pipelines = new Map();
  for (const format of formats) {
    pipelines.set(
      format,
      await device.createRenderPipelineAsync({
        label: `Arising breathing ${format}`,
        layout: device.createPipelineLayout({ bindGroupLayouts: [layout, own] }),
        vertex: { module, entryPoint: 'ink_vs' },
        fragment: { module, entryPoint: 'ink_fs', targets: [{ format, blend: { color: over, alpha: over } }] },
        primitive: { topology: 'triangle-strip' },
        // (it is of the view, so nothing in the world stands before it)
        depthStencil: { ...depth.blended, depthCompare: 'always' },
      }),
    );
    stats.pipelineBuilds++;
  }
  const values = new Float32Array(20 + 4 * FLIGHT);
  const uniform = gpu.buffer({
    label: 'Arising breathing',
    size: values.byteLength,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });
  const bound = device.createBindGroup({ layout: own, entries: [{ binding: 0, resource: { buffer: uniform } }] });

  /** the one going on: what it is, where it hangs and where its stone is
   * @type {{of: Breathing, faces: [number, number] | null, home: number[],
   *   let: ({at: number} & typeof drawn) | null, time: import('./time.js').Time, sound: import('./breath-sound.js').Sounding, alone: (work: () => void) => void} | null} */
  let now = null;
  let drop = /** @type {number[]|null} */ (null);
  /** as last drawn: the share of the circle laid, how far the drop is on its way from the stone, how far the circle has
   * turned, how warm it glows, how full the breath is */
  let drawn = { laid: 0, way: 0, turn: 0, warm: 0, swell: 0 };
  /** the drop's radius, metres, and when it was last drawn */
  let size = 0;
  let then = 0;

  /** the stage, when it may have been let go early */
  function stage() {
    if (!now) return null;
    if (!now.let) return stageAt(now.of, now.time.now());
    // (with nothing laid there is nothing to gather)
    const gathers = now.let.laid > 0 ? EARLY : 0;
    const t = now.time.now() - now.let.at;
    if (t < gathers) return { doing: /** @type {const} */ ('gathering'), breath: 0, share: t / gathers };
    const home = (t - gathers) / GOES_HOME;
    return { doing: /** @type {'home' | 'over'} */ (home < 1 ? 'home' : 'over'), breath: 0, share: home };
  }
  function laidAt({ doing, breath, share }) {
    if (!now) return 0;
    // (with nothing to move, a breath's arc is there when the breath is done)
    const out = still() ? Number(share > 0.95) : ease((share - 0.25) / 0.75);
    if (doing === 'out') return (breath + out) / now.of.count;
    if (doing === 'in') return breath / now.of.count;
    if (doing === 'gathering') return now.let ? now.let.laid : 1;
    return doing === 'closed' ? 1 : 0;
  }

  function end() {
    now = null;
    drop = null;
    wind.breath = 0;
  }
  function prepare() {
    const s = stage();
    if (!now || !s || s.doing === 'over') return end();
    const { doing, breath, share } = s;
    const { count } = now.of;
    const quiet = still();
    const before = now.let;
    const laid = laidAt(s);
    const thick = doing === 'gathering' ? 1 - ease(share / 0.7) : 1;
    let [swell, warm, turn, blows] = [0, 0, before?.turn ?? 0, 0];
    if (doing === 'in') {
      swell = ease(share);
      blows = -AIR.in * Math.sin(Math.PI * share);
    } else if (doing === 'out') {
      swell = 1 - ease(share);
      blows = AIR.out * Math.sin(Math.PI * share);
    } else if (doing === 'closed') {
      swell = Math.sin(Math.PI * share);
      warm = ease(3 * share);
      if (!quiet) turn = 2 * Math.PI * ease(share);
    } else if (doing === 'gathering') {
      swell = (before?.swell ?? 0) * (1 - ease(share));
      warm = (before?.warm ?? 1) * (1 - ease(share));
    }
    // (the wind takes a moment to follow, so letting go never stops it at once)
    const passed = Math.min(0.1, Math.max(0, wind.at - then));
    then = wind.at;
    wind.breath += ((quiet || now.time.paused() ? 0 : blows) - wind.breath) * Math.min(1, passed * 8);

    const ink = DROP.full ** 2 * (1 - 0.8 * (doing === 'home' || doing === 'coming' ? 0 : laid * thick));
    // it comes in an arc from the stone, and goes home the same way
    let way = before?.way ?? 1;
    if (doing === 'coming') way = ease(share);
    else if (doing === 'home') way *= 1 - ease(share);
    const along = quiet ? 1 : way;
    const lift = 0.5 * Math.sin(Math.PI * along);
    const { at, right, up, faces } = hangs(now.faces, pictureValues(), quiet ? 1 : 1 - Math.exp(-FOLLOWS * passed));
    now.faces = faces;
    drop = at.map((x, i) => now.home[i] + (x - now.home[i]) * along + (i === 1 ? lift : 0));
    size = Math.max(DROP.small, Math.sqrt(ink)) * (1 + SWELLS * (quiet ? 0 : swell)) * (0.2 + 0.8 * way);
    drawn = { laid, way, turn, warm, swell };
    const night = darkness(pictureValues());

    values.fill(0);
    values.set([...drop, size, ...right, night, ...up, swell]);
    values.set([RADIUS, laid, turn, thick, 0, 0, warm, 1.55 * RADIUS], 12);
    // what is in flight: on a breath out from the drop to its places, one after another; gathering, the other way
    if (!quiet && (doing === 'out' || doing === 'gathering'))
      for (let i = 0; i < FLIGHT; i++) {
        const u = (i + 0.5) / FLIGHT;
        const place = doing === 'out' ? (breath + u) / count : u * laid;
        const start = doing === 'out' ? 0.7 * u : 0.4 * u;
        const t = clamp((share - start) / (doing === 'out' ? 0.3 : 0.6));
        if (t <= 0 || t >= 1) continue;
        const far = doing === 'out' ? ease(t) : 1 - ease(t);
        const [x, y] = onCircle(place);
        const wide = 0.115 * RADIUS * brush(place) * (doing === 'out' ? 0.75 : 0.9 * Math.min(1, 6 * t));
        values.set([x * far, y * far, wide], 20 + 4 * i);
      }
    device.queue.writeBuffer(uniform, 0, values);
  }

  /** Whether a point of the picture is on the drop; `finger` is its least reach, pixels. */
  function find(v, w, h, x, y, finger) {
    const at = drop && project(v, /** @type {[number, number, number]} */ (drop), w, h);
    if (!drop || !at) return false;
    const wide = (size * focal(v, w, h)) / Math.hypot(...drop);
    return Math.hypot(x - at[0], y - at[1]) < Math.max(finger, 1.2 * wide);
  }

  return {
    name: 'breathing',
    /** what one takes when it begins (processes.js) */
    ...{ needs: ['breath'], uses: ['view'], controls: [volume] },
    moving: () => Boolean(stage()) && !now?.time.paused(),
    prepare: () => (now ? now.alone(prepare) : end()),
    blended(pass, format) {
      if (!now) return;
      pass.setPipeline(pipelines.get(format));
      pass.setBindGroup(0, group);
      pass.setBindGroup(1, bound);
      pass.draw(4);
    },
    destroy: () => gpu.free(uniform),
    /** Begin. The drop hangs before whoever breathes, wherever they turn; the view comes level at first, and wide enough for the
     * circle.
     * @param {Breathing} of @param {any} _state @param {{pan: number, tilt: number, fov: number}} view
     * @param {import('./processes.js').With} with_ @returns {import('./processes.js').Playing | {hidden: string}} */
    begin(of, _state, { pan, tilt, fov }, with_) {
      const { time, alone, home } = with_;
      const view = { pan, tilt: Math.min(12, Math.max(4, tilt)), fov: Math.max(45, fov) };
      const mine = {
        ...{ time, alone, of, faces: null, home: home(), let: null },
        sound: breathSound.begin(of, COMES, with_),
      };
      now = mine;
      drawn = { laid: 0, way: 0, turn: 0, warm: 0, swell: 0 };
      const going = () => {
        const s = now === mine ? stage() : null;
        return s && s.doing !== 'over' ? { ...s, count: of.count } : null;
      };
      return {
        view,
        moving: () => going() !== null,
        /** (what is laid gathers, and the drop goes home) */
        stop() {
          mine.sound.end(); // (also when another has taken its place)
          const doing = going()?.doing;
          if (!now || !doing || ['gathering', 'home'].includes(doing)) return;
          now.let = { at: time.now(), ...drawn };
        },
        end() {
          mine.sound.end();
          if (now === mine) end();
        },
        pause: mine.sound.pause,
        resume: mine.sound.resume,
        stage: going,
        progress() {
          const at = going();
          return at && at.breath < of.count ? `breath ${at.breath + 1} of ${of.count}` : '';
        },
        find: (...at) => now === mine && find(...at),
      };
    },
  };
}
