// A least-recently-used cache with counters: the program cache (keyed by the shape hash) and the bake cache (keyed by the value hash).
export class Cache<V> {
  hits = 0;
  misses = 0;
  private readonly map = new Map<string, V>();
  readonly name: string;
  readonly capacity: number;
  private readonly drop: (v: V) => void;
  constructor(name: string, capacity: number, drop: (v: V) => void) {
    this.name = name;
    this.capacity = capacity;
    this.drop = drop;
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
    while (this.map.size > this.capacity) {
      const oldest = this.map.keys().next();
      if (oldest.done) break;
      const gone = this.map.get(oldest.value);
      this.map.delete(oldest.value);
      if (gone !== undefined) this.drop(gone);
    }
    return v;
  }
  summary(): string {
    return `${this.name}: ${this.misses} made, ${this.hits} reused`;
  }
}
