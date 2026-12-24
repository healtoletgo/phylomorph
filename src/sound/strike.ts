// One stroke of a bell of Bell & Silence, worked out a slice at a time so that it holds up no frame.
import { compile } from './bells/engine.ts';
import { BUILT_IN } from './bells/presets.ts';
import { createRenderer } from './bells/render.ts';
import { slices } from './slices.ts';

/** numbers a second: the first is enough for every bell but the highest, in half the memory of the second */
const RATES = [24_000, 48_000];
/** numbers worked out between looks at the clock */
const BLOCK = 2048;

export interface Stroke {
  rate: number;
  /** left and right, or the one channel */
  channels: Float32Array<ArrayBuffer>[];
}

/** The stroke of a bell, by its name in Bell & Silence ("Earth"), until it is 60 dB down, as loud as it is there. */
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
  const rest = slices();
  while (!renderer.done) {
    const [from, to] = [renderer.position, Math.min(plan.length, renderer.position + BLOCK)];
    renderer.next(left.subarray(from, to), right?.subarray(from, to) ?? null);
    await rest();
  }
  return { rate: plan.sampleRate, channels };
}
