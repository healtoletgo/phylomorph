// Wind: a sway the vertex shader gives drops that stay on the GPU. A thing says how the wind moves it (`wind`, a few numbers
// that change every frame); each of its drops says where it sits (`sway`: its offset from the point it turns about, and the
// lag of its own swing). Nothing is laid out again for a breath: the whole thing leans with its height, and each drop swings
// about its pivot across the wind, so the sway is the ink core's and any drops may carry it (a tree, grass).
import type { Point3 } from './drops.ts';

/** How the air moves a thing now. */
export interface Wind {
  /** how far it leans and swings now, -1 to 1 */
  amount: number;
  /** where in the cycle the drops' own swings are (radians); each drop lags it by its own lag */
  phase: number;
  /** the height the lean starts at, and the height at which it is fully the thing's `lean` */
  base: number;
  height: number;
  /** how far (in the world's unit) a point at `height` leans, toward x, z (a direction) */
  lean: number;
  toward: readonly [number, number];
  /** the largest swing (radians) of a drop about its pivot, turning about the horizontal axis `across` */
  swing: number;
  across: Point3;
}
/** A drop's place in the sway: its offset from its pivot, and the lag (radians) of its own swing. */
export type Sway = readonly [number, number, number, number];

export const WIND_FLOATS = 12;
export function windUniforms(w: Wind | undefined, into: Float32Array = new Float32Array(WIND_FLOATS)): Float32Array {
  into.fill(0);
  if (!w) return into;
  into.set([w.amount, w.phase, w.base, 1 / w.height, w.lean, w.toward[0], w.toward[1], w.swing, ...w.across, 1]);
  return into;
}
/** A drop's sway for a leaning point: the drop's own place when nothing swings. */
export const NO_SWAY: Sway = [0, 0, 0, 0];

/** The sway in GLSL: `windPoint(p, b)` is where the point p (at rest) is now, `windNormal(n, b)` how its surface faces now. */
export const GLSL_SWAY = `uniform vec4 uWind[3];
float swayAngle(vec4 b){ return uWind[1].w*sin(uWind[0].y-b.w)*uWind[0].x; }
vec3 swayAbout(vec3 a, float t){
  vec3 k=uWind[2].xyz; float c=cos(t), s=sin(t);
  return a*c+cross(k,a)*s+k*dot(k,a)*(1.-c);
}
vec3 windPoint(vec3 p, vec4 b){
  if(uWind[2].w<.5) return p;
  float h=(p.y-uWind[0].z)*uWind[0].w; float k=h*h*uWind[1].x*uWind[0].x;
  vec3 r=b.xyz;
  return p+vec3(k*uWind[1].y, 0., k*uWind[1].z)+(swayAbout(r, swayAngle(b))-r);
}
vec3 windNormal(vec3 n, vec4 b){ return uWind[2].w<.5 ? n : swayAbout(n, swayAngle(b)); }`;
