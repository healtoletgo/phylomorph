// The blade table's pool (populations.ts BLADE_COMMON): rows of RG32F, one block of rows a subcell instance,
// kept while the place lasts.
// A buddy allocator: blocks are powers of two, aligned to their size;
// a free block splits to give a smaller one and merges with its free twin when freed, so space freed at one size serves
// every other. A block asked to hold more is allocated again and baked whole, the old one freed;
// asked for fewer or the same, it is reused (the draw reads a prefix). When the pool is full,
// the blocks the current listing has not asked for are evicted, the least recently asked first,
// until the new block fits: a turn back to a recent view still finds its rows.
// The blocks map is kept in asked order (a stamped block moves to the end), so eviction reads from the front
// with no scan or sort; the caller touch()es every block a listing will use before it allocates, so none is evicted.

/**
 * where a subcell's block stands: its first row, its size in rows,
 * and whether it was just allocated (the caller bakes it)
 */
export interface Block {
  base: number;
  size: number;
  fresh: boolean;
}

interface Held {
  key: number;
  base: number;
  size: number;
  asked: number;
  older: Held | null;
  newer: Held | null;
}

export class BladePool {
  /** free blocks by size: their first rows */
  private readonly free = new Map<number, Set<number>>();
  private readonly blocks = new Map<number, Held>();
  /** least and most recently asked: a doubly linked list (a Map's front slows as entries are deleted from it) */
  private oldest: Held | null = null;
  private newest: Held | null = null;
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
  /** stamp a block the listing will use (if it has one), so allocating for the others never evicts it */
  touch(key: number): void {
    const had = this.blocks.get(key);
    if (had && had.asked !== this.listing) {
      had.asked = this.listing;
      this.unlink(had);
      this.link(had);
    }
  }
  block(key: number, slots: number): Block | null {
    if (slots < 1 || (slots & (slots - 1)) !== 0)
      throw new Error(`a blade block of ${slots} rows is not a power of two`);
    const had = this.blocks.get(key);
    if (had && had.size >= slots) {
      this.touch(key);
      return { base: had.base, size: had.size, fresh: false };
    }
    if (had) {
      this.drop(had);
    }
    let base = this.take(slots);
    if (base === null) {
      // evict from the front (least recently asked) until it fits; stop at this listing's own blocks
      while (this.oldest && this.oldest.asked < this.listing) {
        this.drop(this.oldest);
        base = this.take(slots);
        if (base !== null) break;
      }
      if (base === null) return null;
    }
    const held: Held = { key, base, size: slots, asked: this.listing, older: null, newer: null };
    this.blocks.set(key, held);
    this.link(held);
    return { base, size: slots, fresh: true };
  }
  /** forget every block (the place changed, the footprint changed, or the pool is full of this listing's own) */
  reset(): void {
    this.free.clear();
    this.blocks.clear();
    this.oldest = this.newest = null;
    this.free.set(this.capacity, new Set([0]));
  }
  /** rows held by blocks */
  get used(): number {
    let n = 0;
    for (const b of this.blocks.values()) n += b.size;
    return n;
  }
  private drop(b: Held): void {
    this.blocks.delete(b.key);
    this.unlink(b);
    this.release(b.base, b.size);
  }
  private link(b: Held): void {
    b.older = this.newest;
    b.newer = null;
    if (this.newest) this.newest.newer = b;
    else this.oldest = b;
    this.newest = b;
  }
  private unlink(b: Held): void {
    if (b.older) b.older.newer = b.newer;
    else this.oldest = b.newer;
    if (b.newer) b.newer.older = b.older;
    else this.newest = b.older;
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
