// The shape of what wasm-bindgen writes for crates/bedrock (docs/phylomorph/bedrock/bedrock.js, built by npm run bedrock).
export class Bedrock {
  static create(canvas: HTMLCanvasElement, report: (message: string) => void): Promise<Bedrock>;
  resize(w: number, h: number): void;
  frame(timeS: number, yaw: number, pitch: number): void;
}
export default function init(): Promise<unknown>;
