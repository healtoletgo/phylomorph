// What the page uses of @mediapipe/tasks-vision 1.5.0, which esbuild gives this name (show.ts). The package's own types
// ask for @webgpu/types, which declares WebGPU a second time over TypeScript's DOM library.
declare module 'mediapipe-vision' {
  export interface Found {
    x: number;
    y: number;
    z: number;
    visibility: number;
  }
  type Files = object;
  type Lines = { start: number; end: number }[];
  export interface Options {
    baseOptions: { modelAssetBuffer: Uint8Array; delegate: 'GPU' | 'CPU' };
    runningMode: 'VIDEO';
  }
  export const FilesetResolver: { forVisionTasks(path: string): Promise<Files> };
  export class PoseLandmarker {
    static readonly POSE_CONNECTIONS: Lines;
    static createFromOptions(files: Files, options: Options): Promise<PoseLandmarker>;
    detectForVideo(video: HTMLVideoElement, ms: number): { landmarks: Found[][]; worldLandmarks: Found[][] };
  }
  export class HandLandmarker {
    static readonly HAND_CONNECTIONS: Lines;
    static createFromOptions(files: Files, options: Options & { numHands: number }): Promise<HandLandmarker>;
    detectForVideo(
      video: HTMLVideoElement,
      ms: number,
    ): { landmarks: Found[][]; worldLandmarks: Found[][]; handedness: { categoryName: string }[][] };
  }
  export class FaceLandmarker {
    static readonly FACE_LANDMARKS_CONTOURS: Lines;
    static createFromOptions(
      files: Files,
      options: Options & { outputFaceBlendshapes: boolean },
    ): Promise<FaceLandmarker>;
    detectForVideo(
      video: HTMLVideoElement,
      ms: number,
    ): { faceLandmarks: Found[][]; faceBlendshapes: { categories: { categoryName: string; score: number }[] }[] };
  }
}
