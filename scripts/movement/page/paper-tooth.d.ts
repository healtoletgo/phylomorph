// What Arising's tile of paint is (src/arising/paper-tooth.js), which has its types in its comments.
declare module '*/paper-tooth.js' {
  export const TOOTH: number;
  /** the tile and its smaller copies, 4 bytes a pixel */
  export function toothed(): Uint8Array<ArrayBuffer>[];
}
