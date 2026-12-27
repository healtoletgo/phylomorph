// What plays a `circle`: a drop of light comes from a stone and hangs before the Eye; it swells with the breath, and on each breath
// out it lays its share of a circle. When the last is laid the circle closes, turns once, gathers back into the drop, and the drop
// goes home, after its score as a bell's ring is (meta/design/leaves-made-of-less.md; docs/explorers/ten-breaths.html).
import { BREATHING, FLIGHT } from './breathing-wgsl.js';
import { ease } from './curves.js';
import { allocator, compileWGSL } from './gpu.js';
import { DROP as BREATHING_DROP } from './lengths.js';
import { comfortable, focal, project } from './lens.js';
import { breathIn, darkness } from './light.js';

const { comes: COMES, home: GOES_HOME } = BREATHING_DROP;
/** metres before the Eye, the circle's radius, and the drop's at rest and with all its ink, as a comfortable view shows them */
export const AWAY = 3.2;
const RADIUS = 0.5;
const DROP = { small: 0.045, full: 0.1 };
/** how much larger a breath in makes it, so that it is seen to breathe with no word */
const SWELLS = 0.9;
/** how far over the middle of the view it hangs, radians */
const OVER = 0.12;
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
 * The breaths that lay it: `from` seconds after it begins, or before.
 * @typedef {{count: number, inhale: number, exhale: number, from: number}} Breaths
 * Where the practice is at a time since it began (s): what is going on, which breath, and how far through it.
 * @typedef {{doing: 'coming' | 'in' | 'out' | 'closed' | 'gathering' | 'home' | 'over', breath: number, share: number}} Stage
 */
/** @param {Breaths} of @param {number} time @returns {Stage} */
export function stageAt({ count, inhale, exhale, from }, time) {
  if (time < from) return { doing: 'coming', breath: 0, share: 1 };
  const each = inhale + exhale;
  const t = time - from;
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

/** Where it hangs, and the picture's right and up there. It is at the camera and not in the world: always at the same place of
 * the picture and as large in it, wherever one looks and however far one zooms. `grows` is how much larger it is there for
 * that than in a comfortable view.
 * @param {ArrayLike<number>} v the picture's values: where one looks (east, up, north), a pixel's right, half its size */
export function hangs(v) {
  const a = Math.atan2(v[0], v[2]);
  const b = Math.asin(Math.max(-1, Math.min(1, v[1])));
  const up = [-Math.sin(a) * Math.sin(b), Math.cos(b), -Math.cos(a) * Math.sin(b)];
  const half = Math.hypot(v[4], v[5], v[6]) * Math.max(v[12], v[13]);
  const grows = half / Math.tan((comfortable * Math.PI) / 360);
  return {
    at: up.map((x, i) => AWAY * (v[i] + Math.tan(OVER) * grows * x)),
    right: [Math.cos(a), 0, -Math.sin(a)],
    up,
    grows,
  };
}

/** One circle: what draws it, and what it is asked. Another may begin while it still closes.
 * @param {{device: GPUDevice, gpu: ReturnType<typeof allocator>, own: GPUBindGroupLayout, pictureValues: () => ArrayLike<number>, still: () => boolean}} given */
function createOne({ device, gpu, own, pictureValues, still }) {
  const values = new Float32Array(20 + 4 * FLIGHT);
  const uniform = gpu.buffer({
    label: 'Arising circle',
    size: values.byteLength,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });
  const bound = device.createBindGroup({ layout: own, entries: [{ binding: 0, resource: { buffer: uniform } }] });

  /** the one going on: what it is, where it hangs and where its stone is
   * @type {{of: Breaths, home: number[],
   *   let: ({at: number} & typeof drawn) | null, time: import('./time.js').Time, alone: (work: () => void) => void} | null} */
  let now = null;
  let drop = /** @type {number[]|null} */ (null);
  /** as last drawn: the share of the circle laid, how far the drop is on its way from the stone, how far the circle has
   * turned, how warm it glows */
  let drawn = { laid: 0, way: 0, turn: 0, warm: 0 };
  /** the drop's radius, metres */
  let size = 0;
  /** what its breath adds to the wind, m/s */
  let blows = 0;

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
    blows = 0;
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
    // (it is the one breath that is seen in it)
    let swell = breathIn(pictureValues());
    let [warm, turn] = [0, before?.turn ?? 0];
    blows = 0;
    if (doing === 'in') {
      blows = -AIR.in * Math.sin(Math.PI * share);
    } else if (doing === 'out') {
      blows = AIR.out * Math.sin(Math.PI * share);
    } else if (doing === 'closed') {
      warm = ease(3 * share);
      if (!quiet) turn = 2 * Math.PI * ease(share);
    } else if (doing === 'gathering') {
      swell *= 1 - ease(share);
      warm = (before?.warm ?? 1) * (1 - ease(share));
    } else if (doing === 'home') swell *= before?.laid === 0 ? 1 - ease(share) : 0; // (gathered, it is small already)

    const ink = DROP.full ** 2 * (1 - 0.8 * (doing === 'home' || doing === 'coming' ? 0 : laid * thick));
    // it comes in an arc from the stone, and goes home the same way
    let way = before?.way ?? ease(clamp(now.time.now() / COMES));
    if (doing === 'home') way *= 1 - ease(share);
    const along = quiet ? 1 : way;
    const lift = 0.5 * Math.sin(Math.PI * along);
    const { at, right, up, grows } = hangs(pictureValues());
    // (it leaves the world's size for the picture's on its way)
    const scale = 1 + (grows - 1) * along;
    drop = at.map((x, i) => now.home[i] + (x - now.home[i]) * along + (i === 1 ? lift : 0));
    const broad = Math.max(DROP.small, Math.sqrt(ink)) * (1 + SWELLS * (quiet ? 0 : swell)) * (0.2 + 0.8 * way);
    size = broad * scale;
    drawn = { laid, way, turn, warm };
    const night = darkness(pictureValues());

    values.fill(0);
    const [across, upward] = [right, up].map((axis) => axis.map((x) => x * scale));
    values.set([...drop, broad, ...across, night, ...upward, swell]);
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

  function begin(of, _state, { pan, tilt, fov }, with_) {
    const { time, alone, home } = with_;
    const view = { pan, tilt: Math.min(12, Math.max(4, tilt)), fov };
    const mine = { time, alone, of, home: home(), let: null };
    now = mine;
    drawn = { laid: 0, way: 0, turn: 0, warm: 0 };
    const going = () => {
      const s = now === mine ? stage() : null;
      return s && s.doing !== 'over' ? { ...s, count: of.count, drop: true } : null;
    };
    return {
      view,
      moving: () => going() !== null,
      /** (what is laid gathers, and the drop goes home) */
      stop() {
        const doing = going()?.doing;
        if (!now || !doing || ['gathering', 'home'].includes(doing)) return;
        now.let = { at: time.now(), ...drawn };
      },
      end() {
        if (now === mine) end();
      },
      // (its score is over: it closes, and goes home by itself)
      finish() {},
      stage: going,
      progress() {
        const at = going();
        return at && at.breath < of.count ? `breath ${at.breath + 1} of ${of.count}` : '';
      },
      find: (...at) => now === mine && find(...at),
    };
  }

  return {
    going: () => Boolean(now && stage()?.doing !== 'over'),
    moves: () => Boolean(stage()) && !now?.time.paused(),
    prepare: () => now?.alone(prepare),
    blows: () => (now && !still() && !now.time.paused() ? blows : 0),
    /** @param {GPURenderPassEncoder} pass */
    draw(pass) {
      if (!now) return;
      pass.setBindGroup(1, bound);
      pass.draw(4);
    },
    free: () => gpu.free(uniform),
    begin,
  };
}

/** @param {import('./light.js').LayerContext} context @param {import('./layers.js').Scene} scene */
export async function createBreathing(
  { device, code, layout, group, formats, depth, stats, pictureValues },
  { still, wind },
) {
  const gpu = allocator(device, stats);
  const module = await compileWGSL(device, 'Arising circle', code + BREATHING);
  const { VERTEX, FRAGMENT } = GPUShaderStage;
  const own = device.createBindGroupLayout({
    label: 'Arising circle',
    entries: [{ binding: 0, visibility: VERTEX | FRAGMENT, buffer: {} }],
  });
  const over = /** @type {const} */ ({ srcFactor: 'one', dstFactor: 'one-minus-src-alpha' });
  const pipelines = new Map();
  for (const format of formats) {
    pipelines.set(
      format,
      await device.createRenderPipelineAsync({
        label: `Arising circle ${format}`,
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
  const given = { device, gpu, own, pictureValues, still };
  /** those there are, the newest last: each is used again once it is home @type {ReturnType<typeof createOne>[]} */
  const all = [createOne(given)];
  /** when they were last drawn */
  let then = 0;

  return {
    name: 'circle',
    /** what one takes when it begins (processes.js) */
    ...{ needs: ['breath'], uses: ['view'], rings: true },
    moving: () => all.some((one) => one.moves()),
    prepare() {
      for (const one of all) one.prepare();
      // (the wind is of the newest breath, and takes a moment to follow, so letting go never stops it at once)
      const passed = Math.min(0.1, Math.max(0, wind.at - then));
      then = wind.at;
      const blows = all.at(-1)?.blows() ?? 0;
      wind.breath += (blows - wind.breath) * Math.min(1, passed * 8);
    },
    blended(pass, format) {
      if (!all.some((one) => one.going())) return;
      pass.setPipeline(pipelines.get(format));
      pass.setBindGroup(0, group);
      for (const one of all) one.draw(pass);
    },
    destroy() {
      for (const one of all) one.free();
    },
    /** Begin. The drop hangs before whoever breathes, wherever they turn and however they zoom; the view comes level at first.
     * @param {Breaths} of @param {any} _state @param {{pan: number, tilt: number, fov: number}} view
     * @param {import('./processes.js').With} with_ @returns {import('./processes.js').Playing | {hidden: string}} */
    begin(...args) {
      const home = all.findIndex((other) => !other.going());
      const one = home < 0 ? createOne(given) : all.splice(home, 1)[0];
      all.push(one);
      return one.begin(...args);
    },
  };
}
