// The blade table's pool (populations.ts BLADE_COMMON): rows of RG32F, one block of rows a subcell instance,
// kept while the place lasts.
// A buddy allocator: blocks are powers of two, aligned to their size;
// a free block splits to give a smaller one and merges with its free twin when freed, so space freed at one size serves
// every other. A block asked to hold more is allocated again and baked whole, the old one freed;
// asked for fewer or the same, it is reused (the draw reads a prefix). When the pool is full,
// the blocks the current listing has not asked for are evicted, the least recently asked first,
// until the new block fits: a turn back to a recent view still finds its rows.

/**
 * where a subcell's block stands: its first row, its size in rows,
 * and whether it was just allocated (the caller bakes it)
 */
export interface Block {
  base: number;
  size: number;
  fresh: boolean;
}

export class BladePool {
  /** free blocks by size: their first rows */
  private readonly free = new Map<number, Set<number>>();
  private readonly blocks = new Map<number, { base: number; size: number; asked: number }>();
  /** the current listing's number (begin) */
  private listing = 0;
  readonly capacity: number;
  constructor(capacity: number) {
    if (capacity < 1 || (capacity & (capacity - 1)) !== 0)
      throw new Error(`the blade pool's capacity ${capacity} is not a power of two`);
    this.capacity = capacity;
    this.reset();
  }
  /** a new listing: the blocks it asks for are kept when the pool is full */
  begin(): void {
    this.listing++;
  }
  /**
   * the block of a subcell (any number that names it), at least slots rows (a power of two);
   * null when even evicting every block of earlier listings leaves no room
   */
  block(key: number, slots: number): Block | null {
    if (slots < 1 || (slots & (slots - 1)) !== 0)
      throw new Error(`a blade block of ${slots} rows is not a power of two`);
    const had = this.blocks.get(key);
    if (had && had.size >= slots) {
      had.asked = this.listing;
      return { base: had.base, size: had.size, fresh: false };
    }
    if (had) {
      this.blocks.delete(key);
      this.release(had.base, had.size);
    }
    let base = this.take(slots);
    if (base === null) {
      // evict the least recently asked blocks of earlier listings until it fits
      const stale = [...this.blocks].filter(([, b]) => b.asked < this.listing).sort((x, y) => x[1].asked - y[1].asked);
      for (const [k, b] of stale) {
        this.blocks.delete(k);
        this.release(b.base, b.size);
        base = this.take(slots);
        if (base !== null) break;
      }
      if (base === null) return null;
    }
    this.blocks.set(key, { base, size: slots, asked: this.listing });
    return { base, size: slots, fresh: true };
  }
  /** give back a block just made fresh and not baked, so a later listing makes it again */
  discard(key: number): void {
    const b = this.blocks.get(key);
    if (!b) return;
    this.blocks.delete(key);
    this.release(b.base, b.size);
  }
  /** forget every block (the place changed, the footprint changed, or the pool is full of this listing's own) */
  reset(): void {
    this.free.clear();
    this.blocks.clear();
    this.free.set(this.capacity, new Set([0]));
  }
  /** rows held by blocks */
  get used(): number {
    let n = 0;
    for (const b of this.blocks.values()) n += b.size;
    return n;
  }
  /** a free block of size rows, split from the smallest bigger one; null when none */
  private take(size: number): number | null {
    let s = size;
    while (s <= this.capacity && !this.free.get(s)?.size) s *= 2;
    if (s > this.capacity) return null;
    const set = this.free.get(s) as Set<number>;
    const base = set.values().next().value as number;
    set.delete(base);
    while (s > size) {
      s /= 2;
      this.freeSet(s).add(base + s); // the upper half stays free
    }
    return base;
  }
  /** free a block, merged with its twin while the twin is free */
  private release(base: number, size: number): void {
    let b = base;
    let s = size;
    while (s < this.capacity) {
      const twin = b ^ s;
      const set = this.free.get(s);
      if (!set?.has(twin)) break;
      set.delete(twin);
      b = Math.min(b, twin);
      s *= 2;
    }
    this.freeSet(s).add(b);
  }
  private freeSet(size: number): Set<number> {
    let set = this.free.get(size);
    if (!set) {
      set = new Set();
      this.free.set(size, set);
    }
    return set;
  }
}
