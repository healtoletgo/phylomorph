declare module '*.glsl' {
  const text: string;
  export default text;
}
declare const __BUILT__: string; // the build's time (ISO), stamped by esbuild
declare module '*/atmosphere.js' {
  // biome-ignore lint/suspicious/noExplicitAny: the library is plain JS; only these words are used
  export const celestialLights: (s: any, cam: any, n: number) => any;
  // biome-ignore lint/suspicious/noExplicitAny: as above
  export const resolveWeather: (w: any) => any;
  // biome-ignore lint/suspicious/noExplicitAny: as above
  export const resolveCelestial: (c: any) => any;
  export const nominalSolarPosition: (hours: number) => { elevation: number; azimuth: number };
  export const nominalLunarPosition: (hours: number) => { elevation: number; azimuth: number; phase: number };
  export const CLOUD_GENERA_IDS: string[];
  export const CUBE_FACE_CAMERAS: { yaw: number; pitch: number; fov: number }[];
  // biome-ignore lint/suspicious/noExplicitAny: as above
  export const WEATHER_PRESETS: Record<string, any>;
  // biome-ignore lint/suspicious/noExplicitAny: as above
  export const CELESTIAL_PRESETS: Record<string, any>;
  // biome-ignore lint/suspicious/noExplicitAny: as above
  export const AtmosphereRenderer: any;
}
