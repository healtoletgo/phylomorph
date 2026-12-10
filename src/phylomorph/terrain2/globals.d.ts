declare module '*.glsl' {
  const text: string;
  export default text;
}
declare const __BUILT__: string; // the build's time (ISO), stamped by esbuild
declare module '*/atmosphere.js' {
  // biome-ignore lint/suspicious/noExplicitAny: the library is plain JS; only these three words are used
  export const resolveConditions: (c: any) => any;
  // biome-ignore lint/suspicious/noExplicitAny: as above
  export const celestialLights: (s: any, cam: any, n: number) => any;
  export const DEFAULT_CAMERA: unknown;
  export const CUBE_FACE_CAMERAS: { yaw: number; pitch: number; fov: number }[];
  // biome-ignore lint/suspicious/noExplicitAny: as above
  export const WEATHER_PRESETS: Record<string, any>;
  // biome-ignore lint/suspicious/noExplicitAny: as above
  export const AtmosphereRenderer: any;
  // biome-ignore lint/suspicious/noExplicitAny: as above
  export const StateAnimator: any;
}
