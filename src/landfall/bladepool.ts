// The blade table's pool (populations.ts BLADE_COMMON): rows of RG32F, one block of rows a subcell instance, kept while the place lasts.
// Blocks are powers of two; a block asked to hold more is allocated again and baked whole, the old one freed to its class; asked for fewer or the same, it is reused (the draw reads a prefix).

/** where a subcell's block stands: its first row, its size in rows, and whether it was just allocated (the caller bakes it) */
export interface Block {
  base: number;
  size: number;
  fresh: boolean;
}

export class BladePool {
  private bump = 0;
  private readonly free = new Map<number, number[]>();
  private readonly blocks = new Map<number, { base: number; size: number }>();
  readonly capacity: number;
  constructor(capacity: number) {
    this.capacity = capacity;
  }
  /** the block of a subcell (any number that names it), at least slots rows (a power of two); null when the pool is full */
  block(key: number, slots: number): Block | null {
    const had = this.blocks.get(key);
    if (had && had.size >= slots) return { base: had.base, size: had.size, fresh: false };
    let base = this.free.get(slots)?.pop();
    if (base === undefined) {
      const at = Math.ceil(this.bump / slots) * slots; // aligned to its size
      if (at + slots > this.capacity) return null;
      base = at;
      this.bump = at + slots;
    }
    if (had) {
      const list = this.free.get(had.size);
      if (list) list.push(had.base);
      else this.free.set(had.size, [had.base]);
    }
    this.blocks.set(key, { base, size: slots });
    return { base, size: slots, fresh: true };
  }
  /** forget every block (the place changed, or the pool is full) */
  reset(): void {
    this.bump = 0;
    this.free.clear();
    this.blocks.clear();
  }
  get used(): number {
    return this.bump;
  }
}
