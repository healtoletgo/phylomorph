declare module '*.glsl' {
  const text: string;
  export default text;
}
declare const __BUILT__: string; // the build's time (ISO), stamped by esbuild
declare module '*.svg' {
  const text: string;
  export default text;
}
