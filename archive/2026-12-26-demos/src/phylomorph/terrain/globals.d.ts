declare module '*.glsl' {
  const text: string;
  export default text;
}
declare const __BUILT__: string; // the build's time (ISO), stamped by esbuild
declare const __COMMIT__: string; // the commit the sources last changed in (full hash), stamped by the build
declare const __DIRTY__: boolean; // the sources have edits since that commit
declare module '*.svg' {
  const text: string;
  export default text;
}
