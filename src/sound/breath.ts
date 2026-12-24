// The breath of Bell & Silence, as its ocean: the sea heard in a shell, which swells and brightens on the breath in, settles on
// the breath out, and is silent where no air moves. Ported from that app's src/physio/sound.ts, number for number, with two
// changes: what it sounds from is worked out in slices, and its loudness is worked out ahead of the time it is heard. The body
// that breathes is body/engine.ts. Under that project's licence, the Peer Production License.
import { type Random, rng } from './bells/math.ts';
import { ROOMS } from './bells/room.ts';
import { Body, DT } from './body/engine.ts';
import { slices } from './slices.ts';

const SEED = 1;
/** how loud it is beside the bell, as in Bell & Silence: 6 dB under it, in a fade of 0.9 */
const LEVEL = 0.9 * 10 ** (-6 / 20);
/** the flow heard at the reference loudness, the most that counts, and seconds its grain wanders in */
const AIR = { full: 2, top: 2.6, grain: 0.12 };
const OCEAN = { level: 0.85, law: 1.6, inhale: 1.1, grain: 0.06, dry: 0.85, wet: 0.25 };
/** the low-pass (Hz) from an empty chest to a full one, and the stereo width (side against middle) */
const SEA = { dark: 400, bright: 1500, width: 0.35 };
/** the room it is heard in: the hall's impulse made to die in `t60` s, after `pre` s */
const ROOM = { hall: ROOMS.hall, t60: 1.2, pre: 0.03 };
/** seconds of the sea before it comes round again, and seconds its end runs into its start */
const LOOP = 11;
const SEAM = 0.5;
/** steps of the body between two loudnesses, and numbers between looks at the clock */
const EVERY = 2;
const BLOCK = 2048;
/** seconds a breath in, or out, may take: what a body can do */
export const BREATHS = { least: 0.5, most: 30 };

type Pair = [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>];

/** The hall's impulse, as bells/room.ts makes it, dying faster, in unit energy. */
export async function room(rate: number): Promise<Pair> {
  const { t60, pre: before, bright, early } = ROOM.hall;
  const rest = slices();
  const n = Math.round((t60 * 1.1 + before) * rate);
  const both = rng('room/hall');
  const fade = Math.log(1000) / t60 / rate;
  const pre = Math.round(before * rate);
  const sooner = Math.log(1000) * (1 / ROOM.t60 - 1 / t60);
  const kept = Math.round(ROOM.t60 * 1.2 * rate);
  const sides: Float32Array<ArrayBuffer>[] = [];
  for (const c of [0, 1]) {
    const own = rng(`room/hall/${c}`);
    const side = new Float32Array(n);
    let [low, lower] = [0, 0];
    for (let i = pre; i < n; i++) {
      if (i % BLOCK === 0) await rest();
      const cut = bright * Math.exp(-(i - pre) / rate / (t60 * 0.35)) + 400;
      const a = 1 - Math.exp((-2 * Math.PI * cut) / rate);
      low += a * (0.7 * both.signed() + 0.3 * own.signed() - low);
      lower += a * (low - lower);
      side[i] = lower * Math.exp(-fade * (i - pre)) * Math.min(1, (i - pre) / (0.01 * rate));
    }
    const first = rng(`room/hall/early/${c}`);
    for (let k = 0; k < early; k++) {
      const at = pre + Math.round(first() * before * 3 * rate);
      if (at < n) side[at] = (side[at] ?? 0) + (first.signed() > 0 ? 1 : -1) * 0.5 * Math.exp(-k * 0.25);
    }
    let energy = 0;
    const heard = side.slice(0, kept);
    for (let i = 0; i < kept; i++) {
      heard[i] = (heard[i] ?? 0) * Math.exp((-sooner * i) / rate);
      energy += (heard[i] ?? 0) ** 2;
    }
    for (let i = 0; i < kept; i++) heard[i] = (heard[i] ?? 0) / Math.sqrt(energy);
    sides.push(heard);
  }
  return sides as Pair;
}

/** Pink noise, a little wide, whose end runs into its start. */
async function sea(rate: number, random: Random): Promise<Pair> {
  const rest = slices();
  const [n, seam] = [Math.floor(LOOP * rate), Math.floor(SEAM * rate)];
  const make = async () => {
    const sound = new Float32Array(n + seam);
    let [a, b, c] = [0, 0, 0];
    for (let i = 0; i < sound.length; i++) {
      if (i % BLOCK === 0) await rest();
      const white = random.signed();
      a = 0.99765 * a + white * 0.099;
      b = 0.963 * b + white * 0.2965;
      c = 0.57 * c + white * 1.0526;
      sound[i] = 0.25 * (a + b + c + white * 0.1848);
    }
    for (let i = 0; i < seam; i++) {
      const u = (Math.PI / 2) * (i / seam);
      sound[i] = (sound[i] ?? 0) * Math.sin(u) + (sound[n + i] ?? 0) * Math.cos(u);
    }
    return sound;
  };
  const [left, side] = [await make(), await make()];
  const right = new Float32Array(n);
  const whole = Math.sqrt(1 + SEA.width ** 2);
  for (let i = 0; i < n; i++) {
    if (i % BLOCK === 0) await rest();
    const [m, s] = [left[i] ?? 0, SEA.width * (side[i] ?? 0)];
    left[i] = (m + s) / whole;
    right[i] = (m - s) / whole;
  }
  return [left.slice(0, n), right];
}

export interface Moment {
  /** seconds since the first breath began */
  t: number;
  /** how loud, and the low-pass, Hz */
  loud: number;
  bright: number;
}
export interface Breaths {
  count: number;
  inhale: number;
  exhale: number;
}

/** How a body's breaths are heard, moment by moment. `until(t)`: the moments not yet told, up to t seconds. */
export function moments({ count, inhale, exhale }: Breaths): (t: number) => Moment[] {
  // (its heart is not used, so that needs no measuring out: `scale`)
  const body = new Body(SEED, { given: { timing: [inhale, 0, exhale, 0] }, scale: 1 });
  const random = rng(SEED, 'breathAcoustic/grain');
  const end = count * (inhale + exhale);
  let [step, texture, fullest] = [0, 0, 0];
  return (until) => {
    const told: Moment[] = [];
    const last = Math.min(until, end);
    while ((step + EVERY) * DT <= last + 1e-9) {
      step += EVERY;
      const t = step * DT;
      body.advanceTo(t);
      for (let i = 0; i < EVERY; i++)
        texture += (-texture * DT) / AIR.grain + Math.sqrt((2 * DT) / AIR.grain) * random.normal();
      const { airflow, expansion } = body.frame().breath;
      const flow = Math.min(AIR.top, Math.abs(airflow));
      const loud = (flow / AIR.full) ** OCEAN.law * (airflow > 0 ? OCEAN.inhale : 1);
      const grain = 1 + OCEAN.grain * Math.min(2, Math.max(-2, texture));
      fullest = Math.max(expansion, fullest * Math.exp((-EVERY * DT) / 20), 0.05);
      const fill = Math.min(1, Math.max(0, expansion / fullest));
      told.push({
        t,
        loud: OCEAN.level * (0.6 + 0.6 * body.effort) * loud * grain,
        bright: SEA.dark * (SEA.bright / SEA.dark) ** fill,
      });
    }
    return told;
  };
}

/** The air of the same breaths, for a heart that follows them: how it flows at t seconds, or null when they are over. */
export function airOf({ count, inhale, exhale }: Breaths): (t: number) => number | null {
  const breathes = () => new Body(SEED, { given: { timing: [inhale, 0, exhale, 0] }, scale: 1 });
  let body = breathes();
  return (t) => {
    if (t < 0 || t >= count * (inhale + exhale)) return null;
    if (t < body.t) body = breathes(); // (a body only goes on: one that begins to follow later is told from the first)
    body.advanceTo(t);
    return body.frame().breath.airflow;
  };
}

/** What the breath sounds from, made for one context. */
export async function breathOf(context: BaseAudioContext): Promise<{ sea: AudioBuffer; room: AudioBuffer }> {
  const rate = context.sampleRate;
  const held = (sides: Pair) => {
    const buffer = context.createBuffer(2, sides[0].length, rate);
    for (const [i, side] of sides.entries()) buffer.copyToChannel(side, i);
    return buffer;
  };
  return { sea: held(await sea(rate, rng(SEED, 'breathAcoustic'))), room: held(await room(rate)) };
}

/** The sea in its room, playing silently into `out` until `loud` and the two low-passes `bright` are moved. */
export function ocean(context: BaseAudioContext, made: { sea: AudioBuffer; room: AudioBuffer }, out: AudioNode) {
  const source = new AudioBufferSourceNode(context, { buffer: made.sea, loop: true });
  const high = new BiquadFilterNode(context, { type: 'highpass', frequency: 60, Q: 0.6 });
  const low = [0.6, 0.5].map((Q) => new BiquadFilterNode(context, { type: 'lowpass', frequency: SEA.dark, Q }));
  const loud = new GainNode(context, { gain: 0 });
  const whole = new GainNode(context, { gain: LEVEL });
  const dry = new GainNode(context, { gain: OCEAN.dry });
  const wet = new GainNode(context, { gain: OCEAN.wet });
  const later = new DelayNode(context, { delayTime: ROOM.pre, maxDelayTime: 0.1 });
  const around = new ConvolverNode(context, { buffer: made.room, disableNormalization: true });
  [high, ...low, loud].reduce<AudioNode>((from, to) => from.connect(to), source);
  loud.connect(dry).connect(whole);
  loud.connect(wet).connect(later).connect(around).connect(whole);
  whole.connect(out);
  source.start();
  return {
    loud: loud.gain,
    bright: low.map(({ frequency }) => frequency),
    stop(at: number) {
      source.onended = () => whole.disconnect();
      source.stop(at);
    },
  };
}
