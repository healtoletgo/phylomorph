// What the page uses of @mediapipe/tasks-vision 1.5.0, which esbuild gives this name (show.ts). The package's own types
// ask for @webgpu/types, which declares WebGPU a second time over TypeScript's DOM library.
declare module 'mediapipe-vision' {
  interface Found {
    x: number;
    y: number;
    z: number;
    visibility: number;
  }
  type Files = object;
  export const FilesetResolver: { forVisionTasks(path: string): Promise<Files> };
  export class PoseLandmarker {
    static readonly POSE_CONNECTIONS: { start: number; end: number }[];
    static createFromOptions(
      files: Files,
      options: { baseOptions: { modelAssetBuffer: Uint8Array; delegate: 'GPU' | 'CPU' }; runningMode: 'VIDEO' },
    ): Promise<PoseLandmarker>;
    detectForVideo(video: HTMLVideoElement, ms: number): { landmarks: Found[][]; worldLandmarks: Found[][] };
  }
}
