// The shape of what wasm-bindgen writes for crates/bedrock (docs/phylomorph/bedrock/bedrock.js, built by npm run bedrock).
export class Bedrock {
  static create(canvas: HTMLCanvasElement, report: (message: string) => void): Promise<Bedrock>;
  resize(w: number, h: number): void;
  set_air(sun: Float32Array, rows: Float32Array): void;
  /** false when nothing was drawn because the last frame was still on the GPU */
  frame(timeS: number, yaw: number, pitch: number, fov: number): boolean;
  /** [name, ms, name, ms, ...] of each pass's latest resolved GPU time; empty without a GPU timer */
  gpu_times(): (string | number)[];
  has_gpu_timer(): boolean;
  skipped(): number;
  set_cheap_march(on: boolean): void;
  set_bench(force: boolean, full: boolean): void;
  drawn(): number;
  /** whether a frame is still owed (something changed, a settling full march is due, or two are on the GPU) */
  wants_frame(): boolean;
  /** the benchmark's stage skip: bit 1 no sky, 2 no fine relief, 4 no shading */
  set_skip(mask: number): void;
}
export default function init(options?: { module_or_path?: URL | string }): Promise<unknown>;
