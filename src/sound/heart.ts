// The heartbeat of Bell & Silence: its two sounds, as with an ear against the chest. The heart that beats is in body/engine.ts;
// how it sounds is ported from that app's src/physio/sound.ts, number for number. Under its licence, the Peer Production License.
import { clamp, rng } from './bells/math.ts';
import { Body } from './body/engine.ts';
import type { Breaths } from './breath.ts';

const SEED = 1;
/** how loud it is beside the bell, as in Bell & Silence: 12 dB under it, in a fade of 0.9 */
const LEVEL = 0.9 * 10 ** (-12 / 20);
/** each sound's modes: frequency (Hz), decay (s), level, delay (s). The first is two closures a little apart. */
type Modes = readonly (readonly [number, number, number, number])[];
const FIRST: Modes = [
  [46, 0.038, 1, 0],
  [74, 0.03, 0.75, 0],
  [135, 0.016, 0.45, 0],
  [60, 0.03, 0.55, 0.022],
  [105, 0.02, 0.4, 0.022],
];
const SECOND: Modes = [
  [62, 0.028, 0.5, 0],
  [100, 0.022, 0.5, 0],
  [165, 0.014, 0.35, 0],
];
const CHEST = { lowpass: 300, attack: 0.009, noise: 0.3, noiseTop: 420 };
/** a small speaker cannot sound the heart's own pitch: it is raised, and leans on the modes above `lean` (Hz) */
const SMALL = { pitch: 2.3, lowpass: 2.6, lean: 70 };

/** as a scene says it, in seconds */
export interface Heart {
  interval: number;
  variability: number;
  coherence: number;
}
export interface Beat {
  /** seconds since the heart began */
  t: number;
  first: boolean;
  strength: number;
}

const timing = ({ inhale, exhale }: Breaths): [number, number, number, number] => [inhale, 0, exhale, 0];

/** A heart, beat by beat. `until(t)`: the sounds not yet told, up to t seconds. `air` is asked for the flow of the breath it follows,
 * null for its own; `breaths`, and then `follow`, say how that breath is written, by which the variability is measured out. */
export function heartbeat(
  { interval, variability, coherence }: Heart,
  air: (t: number) => number | null,
  breaths: Breaths | null,
) {
  const given = {
    meanRate: 60 / interval,
    rmssd: 1000 * variability,
    coherence,
    ...(breaths && { timing: timing(breaths) }),
  };
  const body = new Body(SEED, { given, air });
  return {
    until(t: number): Beat[] {
      body.advanceTo(t);
      return body
        .drain()
        .filter(({ type }) => type === 'heartS1' || type === 'heartS2')
        .map(({ type, t: at, strength }) => ({ t: at, first: type === 'heartS1', strength: strength ?? 0.5 }));
    },
    follow: (next: Breaths | null) => body.set({ timing: next && timing(next) }),
  };
}

/** A sound's envelope: a rise over `attack`, a decay of `tau`, and a soft end. */
function envelope(long: number, attack: number, tau: number, level: number): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(64);
  for (let i = 0; i < 63; i++) {
    const s = (i / 63) * long;
    let v = s < attack ? Math.sin(((Math.PI / 2) * s) / attack) ** 2 : Math.exp(-(s - attack) / tau);
    const tail = (s / long - 0.75) / 0.25;
    if (tail > 0) v *= 0.5 + 0.5 * Math.cos(Math.PI * tail);
    curve[i] = v * level;
  }
  return curve;
}

/** The chest it is heard through, playing into `out`. `small`: a phone's speaker. */
export function chest(context: BaseAudioContext, out: AudioNode, small: boolean) {
  const random = rng(SEED, 'cardiacAcoustic');
  const noise = context.createBuffer(1, 2 * context.sampleRate, context.sampleRate);
  const numbers = noise.getChannelData(0);
  for (let i = 0; i < numbers.length; i++) numbers[i] = random.signed();
  const through = CHEST.lowpass * (small ? SMALL.lowpass : 1);
  const body = new BiquadFilterNode(context, { type: 'lowpass', frequency: through, Q: 0.6 });
  body.connect(new GainNode(context, { gain: LEVEL })).connect(out);
  const snap = new BiquadFilterNode(context, { type: 'lowpass', frequency: CHEST.noiseTop, Q: 0.7 });
  snap.connect(body);
  /** One sound of a beat, at a time of the context's. Gives what takes it back. */
  return function sound({ first, strength }: Beat, at: number): () => void {
    const pitch = (small ? SMALL.pitch : 1) * (1 + 0.02 * clamp(random.normal(), -2, 2));
    const sources: AudioScheduledSourceNode[] = [];
    const begin = (source: AudioScheduledSourceNode, curve: Float32Array<ArrayBuffer>, t: number, long: number) => {
      const loud = new GainNode(context, { gain: 0 });
      loud.gain.setValueCurveAtTime(curve, t, long);
      source.connect(loud);
      source.onended = () => loud.disconnect();
      sources.push(source);
      return loud;
    };
    for (const [frequency, tau, level, delay] of first ? FIRST : SECOND) {
      const long = CHEST.attack + 6 * tau;
      const lean = small ? clamp(frequency / SMALL.lean, 0.6, 1.3) : 1;
      const tone = new OscillatorNode(context, { frequency: frequency * pitch });
      begin(tone, envelope(long, CHEST.attack, tau, level * lean * strength * 0.42), at + delay, long).connect(body);
      tone.start(at + delay);
      tone.stop(at + delay + long + 0.02);
    }
    const valves = new AudioBufferSourceNode(context, { buffer: noise });
    begin(valves, envelope(0.07, 0.012, 0.012, CHEST.noise * strength), at, 0.07).connect(snap);
    valves.start(at, random() * 1.8, 0.09);
    return () => {
      for (const source of sources) source.stop();
    };
  };
}
