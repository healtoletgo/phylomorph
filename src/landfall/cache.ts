// A least-recently-used cache with counters: the program cache (keyed by the shape hash)
// and the bake cache (keyed by the value hash).
export class Cache<V> {
  hits = 0;
  misses = 0;
  private readonly map = new Map<string, V>();
  readonly name: string;
  readonly capacity: number;
  private readonly drop: (v: V) => void;
  private readonly held: (v: V, key: string) => boolean;
  /**
   * held: a value still in use (a texture the frame reads) is never dropped, however old;
   * the cache holds more than its capacity until it is let go
   */
  constructor(
    name: string,
    capacity: number,
    drop: (v: V) => void,
    held: (v: V, key: string) => boolean = () => false,
  ) {
    this.name = name;
    this.capacity = capacity;
    this.drop = drop;
    this.held = held;
  }
  has(key: string): boolean {
    return this.map.has(key);
  }
  get(key: string, make: () => V): V {
    const had = this.map.get(key);
    if (had !== undefined) {
      this.hits++;
      this.map.delete(key);
      this.map.set(key, had);
      return had;
    }
    this.misses++;
    const v = make();
    this.map.set(key, v);
    // the oldest first, passing over what is still held (a bake the frame reads:
    // dropping it deleted a texture still bound by name, which drew nothing, silently)
    let over = this.map.size - this.capacity;
    for (const [k, old] of this.map) {
      if (over <= 0) break;
      if (old === v || this.held(old, k)) continue;
      this.map.delete(k);
      this.drop(old);
      over--;
    }
    return v;
  }
  summary(): string {
    return `${this.name}: ${this.misses} made, ${this.hits} reused`;
  }
}
