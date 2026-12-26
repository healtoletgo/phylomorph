// a .bin file, bundled by esbuild's binary loader (scripts/phylomorph.ts) as its bytes
declare module '*.bin' {
  const bytes: Uint8Array;
  export default bytes;
}
