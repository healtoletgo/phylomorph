// Vendored from Terrain's sky/camera.ts (Terrain's sky, ported unchanged so Landfall owns its sky; since 2026-12-15 the only copy: Terrain's pages import it).
// the default view, the cube's six faces.
// From takustaqu/atmosphere (MIT, see LICENSE): the model verbatim, only moved into a module. Left untyped on purpose (it is the library's own arithmetic).
// @ts-nocheck


export var DEFAULT_CAMERA = {
  yaw: Math.PI,
  pitch: 0.46,
  fov: 0.86
};
export var CUBE_FACE_CAMERAS = [
  { yaw: Math.PI / 2, pitch: 0, fov: Math.PI / 2 },
  // +X east
  { yaw: -Math.PI / 2, pitch: 0, fov: Math.PI / 2 },
  // -X west
  { yaw: 0, pitch: Math.PI / 2, fov: Math.PI / 2 },
  // +Y zenith
  { yaw: 0, pitch: -Math.PI / 2, fov: Math.PI / 2 },
  // -Y nadir
  { yaw: 0, pitch: 0, fov: Math.PI / 2 },
  // +Z north
  { yaw: Math.PI, pitch: 0, fov: Math.PI / 2 }
  // -Z south
];
