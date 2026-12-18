// The shape of what wasm-bindgen writes for crates/bedrock (docs/phylomorph/bedrock/bedrock.js, built by npm run bedrock).
export class Bedrock {
  static create(canvas: HTMLCanvasElement, report: (message: string) => void): Promise<Bedrock>;
  resize(w: number, h: number): void;
  set_air(sun: Float32Array, rows: Float32Array): void;
  /** False when the view was already drawn or the GPU or surface could not accept a frame. */
  frame(timeS: number, yaw: number, pitch: number, fov: number): boolean;
  /** [name, ms, name, ms, ...] of each pass's latest resolved GPU time; empty without a GPU timer */
  gpu_times(): (string | number)[];
  has_gpu_timer(): boolean;
  skipped(): number;
  set_cheap_march(on: boolean): void;
  set_bench(force: boolean): void;
  drawn(): number;
  /** whether a frame is still owed (the latest change is pending or the benchmark forces drawing) */
  wants_frame(): boolean;
  /** Stage mask: 1 no sky, 2 no fine relief, 4 no shading, 8 reference terrain, 16 solid color, 32 panorama texture. */
  set_skip(mask: number): void;
}
export default function init(options?: { module_or_path?: URL | string }): Promise<unknown>;
