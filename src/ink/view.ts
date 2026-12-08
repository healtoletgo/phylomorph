// The view: where a drop or a point is drawn, from one definition run in two places, on the CPU (the Canvas fallback, hit
// testing) and as GLSL (the vertex shaders). A view has three variants, named by a field and never found by a test on k or
// fov: the zoom (space.ts: the camera's one move, over the flat page), the perspective camera and the orthographic one
// (camera.ts: a world seen through a lens). Each is a handful of uniforms, so a camera move costs a few numbers, not the drops.
import { type Camera, type Projection, projection } from './camera.ts';
import type { Frame } from './frame.ts';
import { PARALLAX, project, scaleAt, type Zoom } from './space.ts';

/** Which map a view is: the zoom over the flat page, or a camera, perspective or orthographic. */
export type View =
  | { variant: 'zoom'; zoom: Zoom }
  | { variant: 'perspective' | 'equirectangular' | 'orthographic'; camera: Camera; lens: Projection };

/** The view of a camera on a frame: perspective when it has a field of view, else orthographic. */
export const cameraView = (camera: Camera, f: Frame): View => ({
  variant: camera.fov <= 0 ? 'orthographic' : camera.lens === 'equirectangular' ? 'equirectangular' : 'perspective',
  camera,
  lens: projection(camera, f),
});
export const zoomView = (zoom: Zoom): View => ({ variant: 'zoom', zoom });

/** Where a point is drawn: its place on the page, its depth (nearer larger), and how large a unit is there against the page's. */
export interface Placed {
  x: number;
  y: number;
  z: number;
  size: number;
}

/**
 * A point through a view. For a zoom, p is a place on the page and `depth` is its thing's; for a camera, p is in the world
 * (depth is not read). Null when a perspective camera has the point not ahead of it.
 */
export function place(v: View, p: readonly [number, number, number], depth: number): Placed | null {
  if (v.variant === 'zoom') {
    const q = project(v.zoom, [p[0], p[1]], depth);
    return { x: q[0], y: q[1], z: depth, size: v.zoom.k <= 0 || v.zoom.Z === 1 ? 1 : scaleAt(v.zoom, depth) };
  }
  const q = v.lens.project([p[0], p[1], p[2]]);
  if (!q) return null;
  return { x: q[0], y: q[1], z: q[2], size: v.lens.size([p[0], p[1], p[2]]) };
}

/**
 * How a surface at p facing n (in the world) faces the camera: the cosine of its turn from it, 1 square on, negative with
 * its back to it. A perspective camera looks from where it is, an orthographic one along its axis; a zoom has no
 * world, so every surface faces it.
 */
export function facing(v: View, n: readonly [number, number, number], p: readonly [number, number, number]): number {
  if (v.variant === 'zoom') return 1;
  const c = v.camera;
  const e: [number, number, number] =
    v.variant !== 'orthographic'
      ? [c.at[0] - p[0], c.at[1] - p[1], c.at[2] - p[2]]
      : [v.lens.out[0], v.lens.out[1], v.lens.out[2]];
  const l = Math.hypot(e[0], e[1], e[2]) || 1;
  return Math.max(-1, Math.min(1, (n[0] * e[0] + n[1] * e[1] + n[2] * e[2]) / l));
}

/** The uniforms' length, in floats: six vec4. */
export const VIEW_FLOATS = 24;
/** A view as its uniforms (`uView[6]`, see GLSL_VIEW for the layout). */
export function viewUniforms(v: View, into: Float32Array = new Float32Array(VIEW_FLOATS)): Float32Array {
  into.fill(0);
  if (v.variant === 'zoom') {
    const z = v.zoom;
    into.set([0, z.k, z.Z, z.depth, z.target[0], z.target[1], z.centre[0], z.centre[1]]);
    return into;
  }
  const c = v.camera;
  const l = v.lens;
  const range = Math.hypot(c.at[0] - c.to[0], c.at[1] - c.to[1], c.at[2] - c.to[2]) || 1;
  into.set(
    [v.variant === 'perspective' ? 1 : v.variant === 'orthographic' ? 2 : 3, l.lens[0], l.lens[1], l.lens[2]],
    0,
  );
  into.set([...l.right, c.scale ?? 1], 4);
  into.set([...l.up, c.near ?? 0.05], 8);
  into.set([...l.out, range], 12);
  into.set(c.at, 16);
  into.set(c.to, 20);
  return into;
}

/**
 * The same map in GLSL: `viewPoint(p, depth)` returns (x, y, z, size) as `place` does, with size 0 where a perspective
 * camera has the point not ahead of it. Layout of uView: [0] variant (0 zoom, 1 perspective, 2 orthographic, 3 equirectangular), then
 * zoom: k, Z, focal depth; [1] zoom: target xy, centre xy; camera: [0] focal, centre x, centre y, [1] right and scale,
 * [2] up and near, [3] out and range, [4] at, [5] to.
 */
export const GLSL_VIEW = `uniform vec4 uView[6];
vec4 viewPoint(vec3 p, float depth){
  int v=int(uView[0].x);
  if(v==0){
    float k=uView[0].y, Z=uView[0].z;
    if(k<=0. || Z==1.) return vec4(p.xy, depth, 1.);
    float s=pow(Z, k*exp((depth-uView[0].w)*${PARALLAX}));
    vec2 c=mix(uView[1].xy, uView[1].zw, clamp(k,0.,1.));
    return vec4(c+(p.xy-uView[1].xy)*s, depth, s);
  }
  vec3 right=uView[1].xyz, up=uView[2].xyz, out_=uView[3].xyz;
  float focal=uView[0].y; vec2 c=uView[0].zw;
  if(v==2){
    vec3 q=p-uView[5].xyz;
    return vec4(c.x+uView[1].w*dot(q,right), c.y-uView[1].w*dot(q,up), uView[1].w*dot(q,out_), uView[1].w);
  }
  vec3 q=p-uView[4].xyz;
  if(v==3){ // equirectangular: bearing about the world's up and elevation from the horizon (the look's own, from its out axis), each times the scale; the depth is the ray's length
    float r=length(q); if(r<uView[2].w || abs(q.y)>.9995*r) return vec4(0., 0., 0., 0.);
    float az0=atan(-out_.x, out_.z), el0=asin(clamp(-out_.y,-1.,1.)), da=atan(q.x,-q.z)-az0; da-=6.2831853*floor(da/6.2831853+.5);
    return vec4(c.x+focal*da, c.y-focal*(asin(clamp(q.y/r,-1.,1.))-el0), -(r-uView[3].w)*focal/uView[3].w, focal/r);
  }
  float d=-dot(q,out_);
  if(d<uView[2].w) return vec4(0., 0., 0., 0.);
  return vec4(c.x+focal*dot(q,right)/d, c.y-focal*dot(q,up)/d, -(d-uView[3].w)*focal/uView[3].w, focal/d);
}`;

/** `viewCos(n, p)`: `facing` in GLSL (needs viewPoint's uView). */
export const GLSL_FACING = `float viewCos(vec3 n, vec3 p){
  int v=int(uView[0].x);
  if(v==0) return 1.;
  vec3 e=v!=2 ? uView[4].xyz-p : uView[3].xyz;
  float l=length(e); if(l<=0.) l=1.;
  return clamp(dot(n,e)/l,-1.,1.);
}`;
