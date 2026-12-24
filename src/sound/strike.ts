// One stroke of a bell of Bell & Silence, worked out a slice at a time so that it holds up no frame.
import { compile } from './bells/engine.ts';
import { BUILT_IN } from './bells/presets.ts';
import { createRenderer } from './bells/render.ts';

/** numbers a second: the first is enough for every bell but the highest, in half the memory of the second */
const RATES = [24_000, 48_000];
/** milliseconds a slice may take, and numbers worked out between looks at the clock */
const SLICE = 4;
const BLOCK = 2048;
/** how loud the loudest moment is, of 1 */
const PEAK = 0.8;

export interface Stroke {
  rate: number;
  /** left and right, or the one channel */
  channels: Float32Array<ArrayBuffer>[];
}

/** The stroke of a bell, by its name in Bell & Silence ("Earth"), until it is 60 dB down. */
export async function strike(name: string): Promise<Stroke> {
  const patch = BUILT_IN.find(({ bell }) => bell.name === name);
  if (!patch)
    throw new Error(
      `There is no bell named "${name}". Use one of ${BUILT_IN.map(({ bell }) => bell.name).join(', ')}.`,
    );
  const plans = RATES.map((rate) => compile({ ...patch, render: { tailThresholdDb: -60 } }, rate));
  const plan = plans.find(({ warnings }) => warnings.length === 0);
  if (!plan) throw new Error(`The bell "${name}": ${plans.at(-1)?.warnings.join('; ')}`);
  const channels = Array.from({ length: plan.channels }, () => new Float32Array(plan.length));
  const [left, right] = channels as [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>?];
  const renderer = createRenderer(plan);
  let until = performance.now() + SLICE;
  while (!renderer.done) {
    const [from, to] = [renderer.position, Math.min(plan.length, renderer.position + BLOCK)];
    renderer.next(left.subarray(from, to), right?.subarray(from, to) ?? null);
    if (performance.now() < until) continue;
    await new Promise((resolve) => setTimeout(resolve));
    until = performance.now() + SLICE;
  }
  let loudest = 0;
  for (const channel of channels) for (const x of channel) loudest = Math.max(loudest, Math.abs(x));
  for (const channel of channels)
    for (let i = 0; i < channel.length; i++) channel[i] = ((channel[i] ?? 0) * PEAK) / loudest;
  return { rate: plan.sampleRate, channels };
}
