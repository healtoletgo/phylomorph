// Drops that stay in their own space (docs/phylomorph/design.html, drops on the GPU). A drop that has a z is in the world: its
// strips are cut once, at the picture's grain, and kept on the GPU; a vertex shader puts each piece on the page from the
// view's uniforms (view.ts), so a camera's move costs a few numbers, not the drops. One contract, whatever the kind of
// geometry: a static buffer in the thing's own space, one pass of the view's map, the instance records the field's
// shaders already read (the field, its texture and the ink pass are unchanged, so every size in px survives).
// Layout of a source piece, in the Drop's own order: a (x, y, z, mass per length), b (the same), drops per length at a and
// b, then each end's colour and weight, warmth, brightness, halo and back; the far ends of the pieces they meet; sections;
// and each end's normal.

import { EDGE_ON, GRAIN, halfWidthOf, KNOTS, radiusFor, reaches, STROKE_SPACING } from './drops.ts';
import { type Piece, strips } from './field.ts';
import type { PageDrop } from './gl.ts';
import type { Sway } from './sway.ts';
import { GLSL_SWAY, NO_SWAY } from './sway.ts';
import { facing, GLSL_FACING, GLSL_VIEW, place, type View } from './view.ts';

/** Floats a source piece, a source lone drop, and the instance records they become (gl.ts: PL and FL). */
export const SRC_PIECE = 56;
export const SRC_DROP = 24;
export const OUT_PIECE = 36;
export const OUT_DROP = 16;

const NOT = '-1.0e6';
/** how far the wind may move a drop beyond where it rests (the world's unit): the box round a bending thing is this much wider */
const SWAY_REACH = 0.6;
const GLSL_REACH = `uniform float uReach[16];
const float KN[16]=float[16](${KNOTS.map((k) => k.toFixed(3)).join(',')});
float between(float xs[16], float ys[16], float x){
  if(x<=xs[0]) return x/xs[0]*ys[0];
  for(int i=1;i<16;i++){
    if(x<=xs[i] || i==15){ float x0=xs[i-1]; return ys[i-1]+(x-x0)/(xs[i]-x0)*(ys[i]-ys[i-1]); }
  }
  return 0.;
}
float hwOf(float r){ return between(KN, uReach, r); }
float rOf(float hw){ return between(uReach, KN, hw); }
// how much a drop's radius is scaled when its surface turns by cosine c: the width the stroke draws, narrowed, as a radius
float turned(float c, float rg){ return rg>0. ? rOf(hwOf(rg)*max(${EDGE_ON}, abs(c)))/rg : 1.; }`;

export const VS_PROJECT_PIECE = `#version 300 es
${GLSL_VIEW}
${GLSL_FACING}
${GLSL_SWAY}
${GLSL_REACH}
layout(location=0) in vec4 aA; layout(location=1) in vec4 aB; layout(location=2) in vec4 aN;
layout(location=3) in vec4 aCa; layout(location=4) in vec4 aCb; layout(location=5) in vec4 aWa; layout(location=6) in vec4 aWb;
layout(location=7) in vec4 aPrev; layout(location=8) in vec4 aNext; layout(location=9) in vec4 aSec;
layout(location=10) in vec4 aNa; layout(location=11) in vec4 aNb; layout(location=12) in vec4 aBa; layout(location=13) in vec4 aBb;
uniform float uHard;
out vec4 o0; out vec4 o1; out vec4 o2; out vec4 o3; out vec4 o4; out vec4 o5; out vec4 o6; out vec4 o7; out vec4 o8;
// one end: its place on the page, its mass and drops per length there (the world's, times the size, narrowed by the turn), and its back
void end(vec3 P0, float ma, float na, vec4 N, vec4 B, float back, out vec4 v, out float mp, out float np, out float bk){
  vec3 P=windPoint(P0, B); v=viewPoint(P, 0.); bk=back; float rho=1.;
  if(N.w>.5){ float c=viewCos(windNormal(N.xyz, B), P); if(c<0.) bk=1.; rho=turned(c, ${GRAIN.toFixed(1)}*sqrt(ma/max(na,1e-9))); }
  mp=ma*rho*v.w; np=na/rho/max(v.w,1e-9);
}
void main(){
  vec4 va, vb; float ma, mb, na, nb, ba, bb;
  end(aA.xyz, aA.w, aN.x, aNa, aBa, aWa.w, va, ma, na, ba);
  end(aB.xyz, aB.w, aN.y, aNb, aBb, aWb.w, vb, mb, nb, bb);
  if(va.w<=0. || vb.w<=0. || (uView[0].x>2.5 && abs(va.x-vb.x)>3.14159*uView[0].y)){ // (an equirectangular piece across the seam would span the picture)
    o0=vec4(${NOT},${NOT},${NOT},${NOT}); o1=vec4(0.,0.,1.,1.); o2=vec4(0.); o3=vec4(0.); o4=vec4(0.); o5=vec4(0.); o6=vec4(0.); o7=vec4(0.); o8=vec4(0.);
    gl_Position=vec4(0.); return;
  }
  bool hard=uHard>.5; bool endPiece=aSec.z>.5;
  float ha=hard ? hwOf(${STROKE_SPACING.toFixed(2)}*ma) : 0., hb=hard ? hwOf(${STROKE_SPACING.toFixed(2)}*mb) : 0.;
  vec2 d=vb.xy-va.xy; float L=max(length(d),1e-9); vec2 u=d/L;
  vec4 cut=vec4(u,0.,0.);
  if(hard){
    vec4 pv=viewPoint(windPoint(aPrev.xyz,aBa),0.), nx=viewPoint(windPoint(aNext.xyz,aBb),0.);
    if(aPrev.w>.5 && pv.w>0.){ vec2 o=normalize(pv.xy-va.xy); vec2 n=u-o; float l=length(n); cut.xy= l<1e-6 ? u : n/l; }
    if(aNext.w>.5 && nx.w>0.){ vec2 o=normalize(nx.xy-vb.xy); vec2 n=-u-o; float l=length(n); cut.zw= l<1e-6 ? -u : n/l; }
  } else cut=vec4(0.);
  o0=vec4(va.xy, vb.xy); o1=vec4(ma, mb, na, nb);
  o2=aCa; o3=aCb;
  o4=vec4(aWa.xyz, ha); o5=vec4(aWb.xyz, endPiece ? -hb : hb);
  o6=cut; o7=vec4(aN.z, aN.w, ba, bb); o8=vec4(aSec.xy, 0., 0.);
  gl_Position=vec4(0.);
}`;

export const VS_PROJECT_DROP = `#version 300 es
${GLSL_VIEW}
${GLSL_FACING}
${GLSL_SWAY}
${GLSL_REACH}
layout(location=0) in vec4 aP; layout(location=1) in vec4 aC; layout(location=2) in vec4 aW; layout(location=3) in vec4 aS; layout(location=4) in vec4 aNrm; layout(location=5) in vec4 aSway;
uniform float uHard;
out vec4 o0; out vec4 o1; out vec4 o2; out vec4 o3;
void main(){
  vec3 P=windPoint(aP.xyz, aSway); vec4 v=viewPoint(P, 0.); float mass=aP.w, back=aW.w;
  if(v.w<=0.){ o0=vec4(${NOT},${NOT},0.,0.); o1=vec4(0.); o2=vec4(0.); o3=vec4(0.); gl_Position=vec4(0.); return; }
  if(aNrm.w>.5){ float c=viewCos(windNormal(aNrm.xyz, aSway), P); if(c<0.) back=1.; float rho=turned(c, ${GRAIN.toFixed(1)}*sqrt(mass)); mass*=rho*rho; }
  float mp=mass*v.w*v.w;
  o0=vec4(v.xy, mp, back); o1=aC; o2=vec4(aW.xyz, uHard>.5 ? hwOf(sqrt(mp)) : 0.); o3=vec4(aS.x,0.,0.,0.);
  gl_Position=vec4(0.);
}`;
export const FS_NONE = `#version 300 es
precision highp float;
out vec4 o; void main(){ o=vec4(0.); }`;

/** The reach table the shaders read (drops.ts): how far a run of drops of each knot's radius reaches. */
export const reachTable = (): Float32Array => new Float32Array(reaches());

/** What a world drop is, to be put on the page. */
interface Worldly {
  x: number;
  y: number;
  z?: number;
  mass: number;
  back?: boolean;
  normal?: readonly [number, number, number];
  sway?: Sway;
}
/** World drops' place and mass on the page, narrowed and turned by how each faces the view: the CPU's run of what the vertex shader does (the Canvas fallback, hit testing). */
export function worldToPage<D extends Worldly>(ds: readonly D[], view: View): D[] {
  const out: D[] = [];
  for (const d of ds) {
    const w: [number, number, number] = [d.x, d.y, d.z ?? 0];
    const q = place(view, w, 0);
    if (!q || q.size <= 0) continue;
    let mass = d.mass;
    let back = d.back ?? false;
    if (d.normal) {
      const c = facing(view, d.normal, w);
      if (c < 0) back = true;
      const rg = GRAIN * Math.sqrt(mass);
      if (rg > 0) {
        const rho = radiusFor(halfWidthOf(rg) * Math.max(EDGE_ON, Math.abs(c))) / rg;
        mass *= rho * rho;
      }
    }
    const o: D = { ...d, x: q.x, y: q.y, mass: mass * q.size * q.size };
    delete o.z;
    delete o.normal;
    if (back) o.back = true;
    out.push(o);
  }
  return out;
}

/** The world box round some drops: x0 y0 z0 x1 y1 z1, and the largest radius. */
export interface Bounds {
  box: [number, number, number, number, number, number];
  reach: number;
}
const bounded = new WeakMap<readonly Worldly[], Bounds>();
export function boundsOf(drops: readonly Worldly[]): Bounds {
  let b = bounded.get(drops);
  if (!b) {
    b = boundsFor(drops);
    bounded.set(drops, b);
  }
  return b;
}
function boundsFor(drops: readonly Worldly[]): Bounds {
  const box: Bounds['box'] = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  let reach = 0;
  let lean = false;
  for (const d of drops) {
    box[0] = Math.min(box[0], d.x);
    box[1] = Math.min(box[1], d.y);
    box[2] = Math.min(box[2], d.z ?? 0);
    box[3] = Math.max(box[3], d.x);
    box[4] = Math.max(box[4], d.y);
    box[5] = Math.max(box[5], d.z ?? 0);
    reach = Math.max(reach, Math.sqrt(d.mass));
    if (d.sway) lean = true;
  }
  if (lean) reach += SWAY_REACH;
  return { box, reach };
}

/** What the GPU holds of some world drops: their strips cut once at the grain, as source records, and the box round them. */
export interface Resident extends Bounds {
  pieces: Float32Array;
  lone: Float32Array;
  np: number;
  nl: number;
  /** some stroke is raised (the relief layer is drawn) */
  relief: boolean;
}
export function residentOf(drops: readonly PageDrop[], hard: boolean): Resident {
  const G = GRAIN;
  const scaled = drops.map((d) => ({
    x: d.x * G,
    y: d.y * G,
    z: (d.z ?? 0) * G,
    mass: d.mass * G * G,
    weight: d.weight,
    warmth: d.warmth,
    grey: d.grey,
    of: d.of,
  }));
  const { pieces, lone } = strips(scaled, hard);
  // each end's neighbour: the far end of the one other piece that meets it (a hard edge is cut by the bisector there)
  const meets = new Map<number, { k: number; end: 0 | 1 }[]>();
  pieces.forEach((pc: Piece, k) => {
    for (const [drop, end] of [[pc.i, 0], ...(pc.i !== pc.j ? [[pc.j, 1]] : [])] as [number, 0 | 1][])
      meets.set(drop, [...(meets.get(drop) ?? []), { k, end }]);
  });
  const far = (k: number, end: 0 | 1): [number, number, number, number] => {
    const list = meets.get(end === 0 ? (pieces[k] as Piece).i : (pieces[k] as Piece).j) ?? [];
    if (list.length !== 2) return [0, 0, 0, 0];
    const o = list.find((e) => e.k !== k || e.end !== end);
    if (!o) return [0, 0, 0, 0];
    const q = pieces[o.k] as Piece;
    return o.end === 0 ? [q.bx / G, q.by / G, q.bz / G, 1] : [q.ax / G, q.ay / G, q.az / G, 1];
  };
  const src = new Float32Array(pieces.length * SRC_PIECE);
  pieces.forEach((pc, k) => {
    const a = drops[pc.i] as PageDrop;
    const c = drops[pc.j] as PageDrop;
    const nrm = (d: PageDrop): number[] => (d.normal ? [d.normal[0], d.normal[1], d.normal[2], 1] : [0, 0, 0, 0]);
    src.set(
      [
        pc.ax / G,
        pc.ay / G,
        pc.az / G,
        pc.ma / G,
        pc.bx / G,
        pc.by / G,
        pc.bz / G,
        pc.mb / G,
        pc.na * G,
        pc.nb * G,
        pc.sa,
        pc.sb,
        a.rgb[0] / 255,
        a.rgb[1] / 255,
        a.rgb[2] / 255,
        a.weight,
        c.rgb[0] / 255,
        c.rgb[1] / 255,
        c.rgb[2] / 255,
        c.weight,
        a.warmth,
        a.bright,
        a.halo,
        a.back ? 1 : 0,
        c.warmth,
        c.bright,
        c.halo,
        c.back ? 1 : 0,
        ...far(k, 0),
        ...(pc.i === pc.j ? [0, 0, 0, 0] : far(k, 1)),
        a.section ?? 0,
        c.section ?? 0,
        pc.i === pc.j ? 1 : 0,
        0,
        ...nrm(a),
        ...nrm(c),
        ...(a.sway ?? NO_SWAY),
        ...(c.sway ?? NO_SWAY),
      ],
      k * SRC_PIECE,
    );
  });
  const ls = new Float32Array(lone.length * SRC_DROP);
  lone.forEach((i, k) => {
    const d = drops[i] as PageDrop;
    ls.set(
      [
        d.x,
        d.y,
        d.z ?? 0,
        d.mass,
        d.rgb[0] / 255,
        d.rgb[1] / 255,
        d.rgb[2] / 255,
        d.weight,
        d.warmth,
        d.bright,
        d.halo,
        d.back ? 1 : 0,
        d.section ?? 0,
        0,
        0,
        0,
        ...(d.normal ? [d.normal[0], d.normal[1], d.normal[2], 1] : [0, 0, 0, 0]),
        ...(d.sway ?? NO_SWAY),
      ],
      k * SRC_DROP,
    );
  });
  const { box, reach } = boundsOf(drops);
  return {
    pieces: src,
    lone: ls,
    np: pieces.length,
    nl: lone.length,
    box,
    reach,
    relief: drops.some((d) => d.section === 2),
  };
}

/** The box a resident thing covers on the page, [x0, y0, x1, y1], from the view of its world box's corners; null when a corner is not ahead of the camera (the whole canvas then). */
export function pageBoxOf(r: Bounds, view: View, margin = 2.2): [number, number, number, number] | null {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  let size = 0;
  // a straight edge of the box is a curve on an equirectangular screen, so more of the box is sampled than its corners
  const n = view.variant === 'equirectangular' ? 5 : 2;
  for (let c = 0; c < n * n * n; c++) {
    const [i, j, k] = [c % n, Math.floor(c / n) % n, Math.floor(c / (n * n))];
    const at = (lo: number, hi: number, t: number): number => lo + ((hi - lo) * t) / (n - 1);
    const q = place(view, [at(r.box[0], r.box[3], i), at(r.box[1], r.box[4], j), at(r.box[2], r.box[5], k)], 0);
    if (!q || q.size <= 0) return null;
    x0 = Math.min(x0, q.x);
    y0 = Math.min(y0, q.y);
    x1 = Math.max(x1, q.x);
    y1 = Math.max(y1, q.y);
    size = Math.max(size, q.size);
  }
  if (view.variant === 'equirectangular' && x1 - x0 > Math.PI * view.lens.lens[0]) return null; // across the seam
  const m = r.reach * size * margin;
  return [x0 - m, y0 - m, x1 + m, y1 + m];
}
