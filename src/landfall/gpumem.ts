// The bytes Landfall holds on the GPU, by owner: a running total kept as textures, buffers and renderbuffers are made
// and deleted (a number each, no walk per frame), so the trail can say with each frame how much was held.
// iPhone report 2026-12-15: a tab stopped in "drawing the ground"; the total tells a memory kill from a long draw.
// Sizes are the data's own (width x height x layers x texel size, mips as 4/3); a driver may round up.

export type Owner = 'store' | 'bakes' | 'blade pool' | 'water tiles' | 'ground cache' | 'other';

const BYTES: Record<string, number> = { R32F: 4, RG32F: 8, RGBA32F: 16, RGBA16F: 8, RGBA8: 4, DEPTH24: 4 };

/** Bytes of a texture: format name, size, layers, and whether it has a full mip chain. */
export function texBytes(format: string, w: number, h: number, layers = 1, mips = false): number {
  const px = BYTES[format];
  if (px === undefined) throw new Error(`gpumem: no texel size for format ${format}`);
  return Math.ceil(w * h * layers * px * (mips ? 4 / 3 : 1));
}

const held = new Map<object, { owner: Owner; bytes: number }>();
const byOwner = new Map<Owner, number>();
let total = 0;
let peak = 0;

/** An object holds `bytes` (made, or made again at another size: the old size is let go). */
export function gpuHold(owner: Owner, obj: object, bytes: number): void {
  gpuFree(obj);
  held.set(obj, { owner, bytes });
  byOwner.set(owner, (byOwner.get(owner) ?? 0) + bytes);
  total += bytes;
  if (total > peak) peak = total;
}

/** An object was deleted. */
export function gpuFree(obj: object): void {
  const h = held.get(obj);
  if (!h) return;
  held.delete(obj);
  byOwner.set(h.owner, (byOwner.get(h.owner) ?? 0) - h.bytes);
  total -= h.bytes;
}

const mb = (n: number): string => (n / 1048576).toFixed(1);

/** "GPU 123.4 MB (peak 150.0): ground cache 80.1, bakes 30.2, ..." */
export function gpuSummary(top = 3): string {
  const owners = [...byOwner.entries()]
    .filter(([, b]) => b > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, top)
    .map(([o, b]) => `${o} ${mb(b)}`);
  return `GPU ${mb(total)} MB (peak ${mb(peak)}): ${owners.join(', ')}`;
}
