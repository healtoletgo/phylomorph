// The shape of what wasm-bindgen writes for crates/bedrock (docs/phylomorph/bedrock/bedrock.js, built by npm run bedrock).
export class Bedrock {
  static create(canvas: HTMLCanvasElement, report: (message: string) => void): Promise<Bedrock>;
  resize(w: number, h: number): void;
  set_air(sun: Float32Array, rows: Float32Array): void;
  /** False when the view was already drawn or the GPU or surface could not accept a frame. */
  frame(timeS: number, yaw: number, pitch: number, fov: number): boolean;
  /** [name, ms, name, ms, ...] of each pass's latest resolved GPU time; empty without a GPU timer */
  gpu_times(): (string | number)[];
  /** Increments when a GPU timing sample becomes available. */
  gpu_sample(): number;
  has_gpu_timer(): boolean;
  skipped(): number;
  /** Cumulative number of 128 × 128 directional cache tiles computed. */
  response_tiles(): number;
  /** Cumulative number of resolved radiance tiles computed. */
  resolved_tiles(): number;
  /** Bytes currently allocated for the shared cache. */
  cache_bytes(): number;
  /** Response hits, radiance hits, response evictions, radiance evictions, radiance invalidations,
   * bytes occupied, resolved frames, response frames, capacity bypass frames. */
  cache_stats(): Uint32Array;
  clear_cache(): void;
  set_bench(force: boolean, measure: boolean): void;
  drawn(): number;
  /** whether a frame is still owed (the latest change is pending or the benchmark forces drawing) */
  wants_frame(): boolean;
  /** Stage mask: 1 no sky, 2 no relief, 4 no shading, 8 reference, 16 solid, 32 panorama, 64 direct, 128 fallback, 256 resolved radiance, 512 directional response. */
  set_skip(mask: number): void;
}
export default function init(options?: { module_or_path?: URL | string }): Promise<unknown>;
