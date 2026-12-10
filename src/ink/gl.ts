// The renderer (WebGL2). For each field (a thing and the parts grown from it), far to near: its drops are summed into the
// ink buffer on the GPU (the same sums as field.ts), then one inking pass reads only that buffer and draws the ink, lit by
// every light within reach (light.ts's model), with its soft shadow on what is behind and its glow. Lights also show where
// they are, edgeless. A lost context is rebuilt from nothing kept on the GPU. With no WebGL2 (or no float targets), a plain
// Canvas fallback draws the same field on the CPU, unlit.
//
// One context for every scene on the page (docs/ink/core.html, section 10, stage 3): a canvas never in the document holds
// it and the ink buffer, both as large as the largest scene drawn so far. Each scene is drawn in its lower-left corner at
// its own size, then copied at once into the scene's own canvas (2D, drawImage). A lost context is lost for every scene at
// once; each canvas keeps its last picture until it is back.
//
// The ink buffer is written down once, in docs/ink/core.html section 4. Drops fill it by summing their shares; the mesh
// path fills it with triangles (a close run of drops as its strip, field.ts), so light, edge, shadow and focus never
// need to know which.

import { AIR_GLSL, airTables, MS_H, MS_W, RIDGE_GLSL, RIDGE_SHADOW_FS, TR_H, TR_W } from './air.ts';
import {
  DRAW_K,
  drawnMoon,
  EARTH_RADIUS_FROM_MOON,
  EARTHSHINE,
  loadMoonMap,
  MOON_RADIUS,
  moonMapReady,
  ringLight,
  SUN_RADIUS,
} from './bodies.ts';
import { CLOUD_FIELD, CLOUD_NAMES, type CloudSky, cloudSky, setClouds } from './clouds.ts';
import { formats, shaderLogs } from './diag.ts';
import { halfWidthOf, STROKE_SPACING } from './drops.ts';
import { CUT, coverage, HI, keptStrips, LO, PEAK, type Piece, pieceAt, SOFT2, shareAt, thickness } from './field.ts';
import {
  ambientShadow,
  DEPTH_PX,
  FACING,
  GROUND_GAP,
  type KeyLight,
  LIFT_DEPTH,
  type Light,
  LUMA,
  MOUND_FLAT,
  SHADOW,
  SLOPE,
  SSS,
  shadowShift,
} from './light.ts';
import { BACK_THROUGH, type Colours, type Drawn, type Rgb, termsOf } from './material.ts';
import {
  FS_NONE,
  OUT_DROP,
  OUT_PIECE,
  pageBoxOf,
  type Resident,
  reachTable,
  residentOf,
  SRC_DROP,
  SRC_PIECE,
  VS_PROJECT_DROP,
  VS_PROJECT_PIECE,
  worldToPage,
} from './resident.ts';
import { DEFAULT_EYE, type Eye } from './space.ts';
import { type Sway, WIND_FLOATS } from './sway.ts';
import type { View } from './view.ts';

/** A drop on the page: its place and radius in CSS px, its colour (its thing's material, warmed and greyed), weight, warmth. */
export interface PageDrop {
  x: number;
  y: number;
  mass: number;
  rgb: Rgb;
  weight: number;
  warmth: number;
  /** its grey, and which thing it came from (a strip never crosses from one thing to another) */
  grey: number;
  of: number;
  /** its thing's interaction, eased: how much it brightens, and its halo in its own hue (0..1) */
  bright: number;
  halo: number;
  /** it shows its thing's back face */
  back?: boolean;
  /** how its surface rounds across it: 1 folded (a leaf), -1 grooved (a vein), 0 round */
  section?: number;
  /** in the world (see Field.world): its place's depth, and how its surface faces, when it says */
  z?: number;
  normal?: readonly [number, number, number];
  /** its place in its thing's wind (sway.ts) */
  sway?: Sway;
}
/** Drops left in the world, in their own space, with the view that puts them on the page: the GPU does that, so a camera's move is the view's uniforms. */
export interface WorldDrops {
  drops: PageDrop[];
  view: View;
  /** the view as its uniforms (view.ts) */
  uniforms: Float32Array;
  /** the wind that bends them now (sway.ts windUniforms); drops carrying a sway lean and swing by it, with nothing laid out again */
  wind?: Float32Array;
}
/** One field to ink: its drops, its depth, and its depth cues. */
export interface Field {
  /** what it is drawn for (its root thing): its strips are kept under it while its drops do not change */
  key: object;
  drops: PageDrop[];
  /** or, in place of drops, the field's one thing's drops in the world (its drops are then empty) */
  world?: WorldDrops;
  depth: number;
  /** its palette's ink, the contrast colour its outline is drawn in */
  ink: Rgb;
  /** how much of its depth is a lift (interaction states): the ground is measured from below it */
  lift: number;
  /** how it is drawn: its material's axes (docs/ink/core.html, section 13), and whether it has a colour of its own */
  drawn: Drawn;
  /** how its back face is drawn (where its surface faces away from the eye), if it says anything */
  back?: Drawn | undefined;
  coloured: boolean;
  /** its number, 0..1: the one random number of the thing, for its relief */
  number: number;
  fade: number;
  soft: number;
  /** a surface given as triangles: its points on the page (x, y in CSS px, z nearer larger), their normals (x right,
   *  y up, z toward the viewer), its triangles, and its colour. It fills the ink buffer as it covers the page, nearest
   *  surface first, and carries its own normals, so light models its form as the mesh is, not as the field is. */
  mesh?: FieldMesh;
}
/** a mesh's place in the world (real metres): per vertex position, normal, and the land's horizon toward sunrise's and sunset's bearings */
export interface WorldMesh {
  pos: Float32Array;
  nrm: Float32Array;
  horizon: Float32Array;
}
export interface FieldMesh {
  world?: WorldMesh;
  pos: Float32Array;
  nrm: Float32Array;
  tri: Uint16Array | Uint32Array;
  rgb: Rgb;
  /** its warmth, brightness and halo (0..1), as a drop's are */
  warmth?: number;
  bright?: number;
  halo?: number;
  release?: number;
  /** whether its front and its back face show nothing (1): such a face is not drawn, and hides nothing behind it */
  clear?: [number, number];
  occludedBy?: Pick<FieldMesh, 'pos' | 'tri'>;
  /** per vertex, how shut in it is (0 open, up to 1 in a crease), worked out once from the mesh's shape */
  occlusion?: Float32Array;
  /** per vertex, how thick it is (0 thin, 1 thick), worked out once from the mesh's shape */
  thickness?: Float32Array;
  /** per vertex, its own colour (r, g, b, 0..1), in place of rgb */
  colour?: Float32Array;
}
export type Item = { field: Field } | { light: Light };

/** How many lights each inking pass reads; the rest give way, weakest first (the budget). */
/** a study switch: 1 halves the aerial haze on things with a depth (set by the page from `shape=1`); 0 is the shared air model unchanged */
export const study: { shape: number } = { shape: 0 };
export const LIGHTS = 8;
/** How many halvings of the ink buffer a glow softens through (level 1: 2 texels, 4 CSS px, to a texel). */
const GLOW_LEVELS = 1;
/** Field texels per CSS px: half a texel on a large scene, up to one on a small one, and on a high-DPR screen up to the DPR (at most 2: a mesh's edge is cut in these texels, so one per CSS px on a phone's 3x screen is stairs), within one budget of texels,
    so a thin stroke on a small screen is still wider than a texel and does not break up and shimmer as it moves. The
    shadow's and the glow's reach are said in CSS px (at half a texel), so they look the same at any scale. */
const FS_BUDGET = 1280 * 800 * 0.25;
const fieldScale = (w: number, h: number, dpr = 1): number =>
  Math.min(Math.max(1, Math.min(2, dpr)), Math.max(0.5, Math.sqrt(FS_BUDGET / Math.max(1, w * h))));
const FL = 16; // floats a drop (the last four: its cross-section, then padding)

/**
 * The hard edge (a material's merge below 1): a field that is 1 exactly at a stroke's half-width, rising inward to 1 +
 * HARD_IN at its path (so the inking pass reads it thin at its margin, thick down its middle) and falling to 0 within
 * HARD_OUT px outside it, linearly, so the edge's place survives the ink buffer's coarser texels and the inking pass can
 * cut it at the screen's own pixels. Hard strokes that overlap add: thicker where they lie over one another.
 */
const HARD_IN = 3;
const HARD_OUT = 2.5;
const RIDGE = 0.3; // the steepest lean of a raised stroke's flank
const BULGE_REACH = 14; // how far out, in a vein's half-widths, the panel between veins bulges (the relief is written this far)
const BULGE = 0.5; // the steepest lean of that bulge
const RELIEF_REACH = 1.3; // how far out, in its half-widths, a raised stroke's relief is written
const HARD = `float hard(float d, float hw){ return d<hw ? 1.+${HARD_IN.toFixed(1)}*(1.-d/max(hw,1e-3)) : max(0., 1.-(d-hw)/${HARD_OUT.toFixed(1)}); }`;
const VS_FIELD = `#version 300 es
layout(location=0) in vec2 aCorner; layout(location=1) in vec4 aDrop; layout(location=2) in vec4 aCol; layout(location=3) in vec4 aMore; layout(location=4) in float aSec;
uniform vec2 uRes;
out vec2 vP; flat out float vSec; flat out vec4 vDrop; flat out vec4 vCol; flat out float vWarm; flat out vec2 vAns; flat out float vHw;
void main(){
  float cut=max(sqrt(aDrop.z)*${CUT.toFixed(1)}, aMore.w+${HARD_OUT.toFixed(1)}+1.);
  vec2 p=aDrop.xy+aCorner*cut; vP=p; vDrop=aDrop; vCol=aCol; vWarm=aMore.x; vAns=aMore.yz; vHw=aMore.w; vSec=aSec;
  gl_Position=vec4(p.x/uRes.x*2.-1., 1.-p.y/uRes.y*2., 0., 1.);
}`;
const FS_FIELD = `#version 300 es
precision highp float;
in vec2 vP; flat in vec4 vDrop; flat in vec4 vCol; flat in float vWarm; flat in vec2 vAns; flat in float vHw; flat in float vSec;
uniform float uMerge;
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2; layout(location=3) out vec4 o3;
${HARD}
void main(){
  vec2 d=vP-vDrop.xy; float v=max(0., min(${PEAK.toFixed(1)}, vDrop.z/(dot(d,d)+${SOFT2.toFixed(3)}))-${(1 / (CUT * CUT)).toFixed(6)});
  v=mix(hard(length(d), vHw), v, uMerge);
  if(v<=0. || (vSec>1.5 && uMerge<1.)) discard; // a raised stroke is drawn by its pieces
  o0=vec4(v, v*vCol.rgb); o1=vec4(v*vCol.a, v*vWarm, v*vAns.x, v*vAns.y);
  // where on its stroke: along it (a lone drop: its start), and the share of the way out to its edge
  o2=v*vec4(0., vHw>0. ? min(1.,length(d)/vHw) : 0., 1., vDrop.w); o3=vec4(0., 0., vSec>1.5 ? 0. : v*vSec, 0.);
}`;
// the mesh path (field.ts, strips): a piece of a strip is one rectangle round it, as wide as its field reaches, and every
// pixel of it writes the piece's field there, exact (the drops' kernel integrated along the piece), never interpolated
const PL = 36; // floats a piece (the last four: its two ends' cross-sections, then padding)
const VS_PIECE = `#version 300 es
layout(location=0) in vec2 aCorner; layout(location=1) in vec4 aAB; layout(location=2) in vec4 aM;
layout(location=3) in vec4 aCa; layout(location=4) in vec4 aCb; layout(location=5) in vec4 aWa; layout(location=6) in vec4 aWb;
layout(location=7) in vec4 aCut; layout(location=8) in vec4 aAl; layout(location=9) in vec2 aSec;
uniform vec2 uRes;
out vec2 vP; flat out vec2 vSec; flat out vec4 vAB; flat out vec4 vM; flat out vec4 vCa; flat out vec4 vCb; flat out vec4 vWa; flat out vec4 vWb; flat out vec4 vCut; flat out vec4 vAl;
void main(){
  vec2 a=aAB.xy, d=aAB.zw-a; float L=max(length(d),1e-4); vec2 u=d/L, n=vec2(-u.y,u.x);
  float R=max(${CUT.toFixed(1)}*sqrt(max(aM.x/aM.z, aM.y/aM.w)), max(aWa.w, abs(aWb.w))+${HARD_OUT.toFixed(1)}+1.);
  vec2 p=a+u*mix(-R, L+R, .5*aCorner.x+.5)+n*aCorner.y*R;
  vP=p; vAB=aAB; vM=aM; vCa=aCa; vCb=aCb; vWa=aWa; vWb=aWb; vCut=aCut; vAl=aAl; vSec=aSec;
  gl_Position=vec4(p.x/uRes.x*2.-1., 1.-p.y/uRes.y*2., 0., 1.);
}`;
const FS_PIECE = `#version 300 es
precision highp float;
in vec2 vP; flat in vec4 vAB; flat in vec4 vM; flat in vec4 vCa; flat in vec4 vCb; flat in vec4 vWa; flat in vec4 vWb;
flat in vec4 vCut; flat in vec4 vAl; flat in vec2 vSec;
uniform float uMerge; uniform float uRelief;
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2; layout(location=3) out vec4 o3;
${HARD}
void main(){
  // the relief layer (a raised or grooved stroke): no field, only how far out across its width a point lies, the nearest stroke winning (min blending)
  if(uRelief>.5){
    float sr=clamp(dot(vP-vAB.xy,normalize(vAB.zw-vAB.xy))/max(length(vAB.zw-vAB.xy),1e-4),0.,1.);
    if(mix(vSec.x, vSec.y, sr)<1.5) discard;
    vec2 dr=vAB.zw-vAB.xy; float Lr=length(dr); vec2 ur=dr/Lr, qr=vP-vAB.xy; float tr=dot(qr,ur);
    float hr=max(mix(vWa.w, abs(vWb.w), sr),1.2), dd=(vWb.w<0. && tr>Lr) ? length(qr-ur*Lr) : abs(dot(qr,vec2(-ur.y,ur.x)));
    if(dd/hr>${BULGE_REACH.toFixed(1)}) discard;
    o0=vec4(dd/hr, hr, 0., 0.); return;
  }
  // field.ts's pieceAt, the same sums
  vec2 a=vAB.xy, d=vAB.zw-a; float L=length(d); vec2 u=d/L, q=vP-a;
  float t=dot(q,u), c=dot(q,vec2(-u.y,u.x)), rho2=c*c+${SOFT2.toFixed(3)}, r=sqrt(rho2), s=clamp(t/L,0.,1.);
  float v=0., hw0=mix(vWa.w, abs(vWb.w), s);
  if(uMerge>0.){
    float qf=mix(vM.x,vM.y,s)/mix(vM.z,vM.w,s), X2=${(CUT * CUT).toFixed(1)}*qf-rho2;
    float X=sqrt(max(X2,0.)), lo=max(-t,-X), hi=min(L-t,X);
    if(X2>0. && hi>lo){
      float al=vM.x+(vM.y-vM.x)*t/L, be=(vM.y-vM.x)/L, nu=vM.z+(vM.w-vM.z)*t/L, nup=(vM.w-vM.z)/L;
      v=max(0., al/r*(atan(hi/r)-atan(lo/r))+be*.5*log((rho2+hi*hi)/(rho2+lo*lo))-(nu*(hi-lo)+nup*.5*(hi*hi-lo*lo))/${(CUT * CUT).toFixed(1)});
    }
  }
  if(uMerge<1.){
    // the hard edge: each piece holds what lies between the cuts at its ends, each cut the bisector of the joint there (a
    // mitre), so the pieces of a bending run neither overlap nor leave a gap; a run's end piece (its far half-width
    // negative) rounds off past its far end, which has no cut
    bool end=vWb.w<0.; float hw=mix(vWa.w, abs(vWb.w), s), h=0.;
    bool own=dot(q, vCut.xy)>=0. && (dot(vCut.zw,vCut.zw)==0. || dot(vP-vAB.zw, vCut.zw)>0.);
    if(own) h=hard(end && t>L ? length(q-u*L) : abs(c), hw);
    v=mix(h, v, uMerge);
  }
  if(v<=0.) discard;
  if(mix(vSec.x, vSec.y, s)>1.5) discard; // a raised stroke has no field: it writes the relief layer
  vec4 col=mix(vCa,vCb,s); vec3 w=mix(vWa.xyz,vWb.xyz,s);
  o0=vec4(v, v*col.rgb); o1=vec4(v*col.a, v*w.x, v*w.y, v*w.z);
  // where on its stroke: along it, and the share of the way from its path out to its edge
  float hwE=mix(vWa.w, abs(vWb.w), s), cE=(vWb.w<0. && t>L) ? length(q-u*L) : abs(c);
  o2=v*vec4(mix(vAl.x, vAl.y, s), hwE>0. ? min(1.,cE/hwE) : 0., 1., mix(vAl.z, vAl.w, s)); float sc=mix(vSec.x, vSec.y, s);
  o3=vec4(0., 0., v*sc, 0.);
}`;
// the mesh: each triangle on the page, the nearest surface kept (a depth test), writing the field full (2: past its
// edge's range) with its colour and its own normal; blending off, so a surface seen through another is not summed
const MESH_F = 2;
const VS_MESH = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in float aOcclusion; layout(location=3) in float aThick; layout(location=4) in vec3 aCol; layout(location=5) in vec3 aWP; layout(location=6) in vec3 aWN; layout(location=7) in vec2 aHz;
uniform vec2 uRes; uniform vec2 uZ;
out vec3 vN, vC, vP, vWP, vWN; out vec2 vHz; out float vZ, vO, vT;
void main(){ vN=aNrm; vWP=aWP; vWN=aWN; vHz=aHz; vP=aPos; vC=aCol; vO=aOcclusion; vT=aThick; vZ=aPos.z-uZ.x;
  gl_Position=vec4(aPos.x/uRes.x*2.-1., 1.-aPos.y/uRes.y*2., 1.-2.*(aPos.z-uZ.x)/max(uZ.y-uZ.x,1e-3)*.98-.01, 1.); }`;
/** Debug: #debug=N in a page's hash paints one term of a pixel as its colour. 1 albedo, 2 key x vis, 3 reach, 4 ambient, 5 open, 6 ridge and deck vis, 7 air (T, S, distance), 8 mesh coverage and key visibility, 9 raster, sheen, hard; 10 land lit with no deck shadow, 11 with no ridge shadow, 12 the mesh's key visibility, 13 its height */
const DBG = typeof location !== 'undefined' ? +(/debug=(\d+)/.exec(location.hash)?.[1] ?? 0) : 0;
/** The lens, as the camera's two maps and one scale (camera.ts, Projection: toScreen, toDir, pxPerRad); every pass reads the lens through these. uLens: focal (CSS px per
 *  radian, or per unit), centre x, centre y, and the mode (0 rectilinear, 1 equirectangular). Directions are in the camera's axes (x right, y up, z toward the camera). Equirectangular
 *  angles are pinned to the world, not the look: bearing about its up, elevation from the horizon, so a turn is a sideways shift and a tilt a vertical one. Needs uCr, uCu, uCo. */
const LENS_GLSL = `float lensAz0(){ return atan(-uCo.x,uCo.z); }
float lensEl0(){ return asin(clamp(-uCo.y,-1.,1.)); }
vec3 toDir(vec2 p){
  if(uLens.w>.5){ float az=lensAz0()+(p.x-uLens.y)/uLens.x, el=lensEl0()-(p.y-uLens.z)/uLens.x;
    vec3 w=vec3(sin(az)*cos(el), sin(el), -cos(az)*cos(el)); return vec3(dot(w,uCr),dot(w,uCu),dot(w,uCo)); }
  return normalize(vec3((p.x-uLens.y)/uLens.x, -(p.y-uLens.z)/uLens.x, -1.)); }
vec2 toScreen(vec3 d){
  if(uLens.w>.5){ vec3 w=normalize(uCr*d.x+uCu*d.y+uCo*d.z); float da=atan(w.x,-w.z)-lensAz0(); da-=6.2831853*floor(da/6.2831853+.5);
    return vec2(uLens.y+uLens.x*da, uLens.z-uLens.x*(asin(clamp(w.y,-1.,1.))-lensEl0())); }
  return vec2(uLens.y+uLens.x*d.x/(-d.z), uLens.z-uLens.x*d.y/(-d.z)); }
vec2 pxPerRad(vec2 p){ return vec2(uLens.w>.5 ? uLens.x/max(cos(lensEl0()-(p.y-uLens.z)/uLens.x),1e-3) : uLens.x, uLens.x); }
`;
const FS_MESH = `#version 300 es
precision highp float;
#define DBG ${DBG}
in vec3 vN, vC, vP, vWP, vWN; in vec2 vHz; in float vZ, vO, vT; uniform vec3 uCol, uMore, uCr, uCu, uCo, uSun, uMoonKey, uEye, uEyeUp; uniform vec4 uLens; uniform float uWorld; uniform vec2 uClear; uniform float uOwn;
${CLOUD_FIELD}
${LENS_GLSL}
// uClear: a face that shows nothing (front, back) writes nothing, so it hides nothing behind it
 // uOwn: colour per vertex // uMore: its warmth, brightness and halo, as a drop writes them
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2; layout(location=3) out vec4 o3;
void main(){ float v=${MESH_F}.;
  // a mesh with a place in the world: its page normal is the real normal turned by the camera's axes, its distance the real one from
  // the eye, and its light's visibility the key's elevation against the land's horizon toward the key's bearing (soft over about a degree: the sun's disc and the ridge's own roughness)
  vec3 nP=vN; float dist=vZ, kv=0.;
  if(uWorld>.5){ vec3 wn=normalize(vWN); /* a crease: where the smooth vertex normal leans well off this triangle's own face, shade the face, so the two sides split at the triangle and not across it */ vec3 gn=cross(dFdx(vWP),dFdy(vWP)); if(dot(gn,gn)>1e-12){ gn=normalize(gn); if(dot(gn,wn)<0.) gn=-gn; wn=normalize(mix(gn,wn,smoothstep(.9,.985,dot(gn,wn)))); } nP=vec3(dot(wn,uCr),dot(wn,uCu),dot(wn,uCo)); dist=length(vWP-uEye)*1e-3;
    vec3 src=uSun.y>-.026 ? uSun : uMoonKey; float el=asin(clamp(src.y,-1.,1.)), hz=(src.x*.6+src.z*.8)>0. ? vHz.x : vHz.y;
    float cs0=uSun.y>-.026 ? cloudShade(vWP,src,2.*length(fwidth(vWP.xz))) : 1.; /* the moon's key is not shadowed by the deck: a drop never was (its moon is no real direction), and one light reads the same on a mesh */ /* no shadow edge sharper than 2 texels of ground */ float rg=.05+.95*smoothstep(-.03,.10,el-hz); if(DBG==10) cs0=1.; if(DBG==11) rg=1.; kv=vis(rg,0.,cs0); // the deck takes the key (what it takes comes back as the dome's light, below)
    kv=max(kv,.03); } // g2v reads a visibility under .025 as 'this surface has no key' and lights it in full: a deep shadow must stay a shadow
  vec3 ray=uLens.x>0. ? toDir(vP.xy) : vec3(0.,0.,-1.); bool bk=uWorld<.5 && dot(nP,ray)>0.; // a face is a back face when the eye is behind it: by the ray to it, not by the normal's z (a camera inside a sphere sees its inside, whose outward normals face the near side too)
   if((bk?uClear.y:uClear.x)>.5) discard; vec3 n=normalize(nP); if(bk) n=normalize(vec3(n.xy,.02));
  o0=vec4(v, v*mix(uCol, vC, uOwn)); if(DBG==12) o0=vec4(v, v*vec3(clamp(kv,0.,1.))); if(DBG==13) o0=vec4(v, v*vec3(clamp(vWP.y/40.,0.,1.), clamp(-vWP.y/40.,0.,1.), 0.)); o1=vec4(v, v*uMore); float wf=float(uWorld>.5 && nP.z<0.); // the world flag also rides on o3's weight: an antialiased pixel averages that to a share, which the bits in o2.w would not survive
  o2=vec4(v*vO, v*vT, v, v*(float(bk)+2.*float(uWorld<.5 && nP.z<0.)+4.*wf+.45*kv)); o3=v*(1.+wf)*vec4(normalize(nP).xy, dist, 1.); }`;
const VS_FULL = `#version 300 es
out vec2 vUv;
void main(){ vec2 p=vec2((gl_VertexID<<1)&2, gl_VertexID&2); vUv=p; gl_Position=vec4(p*2.-1., 0., 1.); }`;

// Find the closest point on the rasterized contour. Store the inside texel there too, for the surface normal and depth.
const FS_CONTOUR = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uSource;
uniform ivec4 uBox;
uniform int uStep;
out vec4 o;
bool has(ivec2 p){ return texelFetch(uSource,p,0).w>.5; }
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  o=vec4(-1.);
  if(uStep==0){
    bool inShape=has(p);
    for(int i=0;i<4;i++){
      ivec2 d=i<2 ? ivec2(2*i-1,0) : ivec2(0,2*i-5);
      ivec2 q=p+d;
      if(any(lessThan(q,uBox.xy))||any(greaterThanEqual(q,uBox.zw))) continue;
      if(has(q)!=inShape){ o=vec4(vec2(p)+.5*vec2(d),vec2(inShape?p:q)); break; }
    }
  } else {
    float best=1e20;
    for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
      ivec2 q=p+ivec2(x,y)*uStep;
      if(any(lessThan(q,uBox.xy))||any(greaterThanEqual(q,uBox.zw))) continue;
      vec4 c=texelFetch(uSource,q,0);
      if(c.z<0.) continue;
      vec2 d=c.xy-vec2(p); float d2=dot(d,d);
      if(d2<best){ best=d2; o=c; }
    }
  }
}`;

// Give the contour a shoulder below the ink threshold. A bead close enough adds to it and pulls the edge outward.
const FS_SURFACE = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uContour, uSurface;
uniform vec2 uPixels; // CSS pixels per texel
uniform float uRetreat, uWidth;
uniform vec3 uColour;
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
layout(location=2) out vec4 o2; layout(location=3) out vec4 o3;
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  vec4 m=texelFetch(uSurface,p,0), edge=texelFetch(uContour,p,0);
  bool inside=m.w>.5;
  vec2 ray=(vec2(p)-edge.xy)*uPixels;
  float span=length(ray);
  float d=edge.z<0. ? (inside?1e4:-1e4) : (inside?span:-span);
  float margin=d-uRetreat;
  float f=clamp(1.+margin/uWidth,0.,2.);
  if(f>0. && !inside) m=texelFetch(uSurface,ivec2(edge.zw),0);
  vec2 normal=m.xy/max(m.w,1e-4);
  if(edge.z>=0. && span>1e-4){
    vec2 outward=ray/span*(inside?-1.:1.);
    normal=mix(normal,.78*outward,.42*(1.-smoothstep(0.,uWidth,margin)));
  }
  o0=vec4(f,f*uColour);
  o1=vec4(f,0.,0.,0.);
  o2=vec4(0.,0.,f,0.);
  o3=vec4(f*normal,f*m.z/max(m.w,1e-4),f);
}`;
/** Fresnel's reflectance at normal incidence for glass-like matter, the reflection's strength, the tight highlight's strength and power */
const F0 = 0.04;
/** Schlick's power is 5; a sphere's normals leave the view only at its very rim, so the silhouette band is widened to read */
const FRESNEL_POWER = 2;
const REFLECT = 1.2;
const GLINT = 0.5;
const GLOSS = 120;
/** Exposure: a matte surface lit full-on peaks at its colour times this, leaving range above it for gloss (sheen). */
const EXPOSURE = 0.85;
/** the sun's radiance against the exposure's unit: the disc, its glint on water, its glare in the air */
const SUN_RADIANCE = 14700;
/** the sun's height under which the moon is the key (the sun's disc has set) */
const SUN_SET = -0.026;
/** Depth-based translucency's constants are light.ts's (SSS): the shader marches the path, light.ts holds the law. */
const {
  SIGMA: SSS_SIGMA,
  TINT: SSS_TINT,
  THICK: SSS_THICK,
  STEPS: SSS_STEPS,
  REACH: SSS_REACH,
  TAIL: SSS_TAIL,
  SPLIT: SSS_SPLIT,
  GAIN: SSS_GAIN,
  GRAZE: SSS_GRAZE,
  BACK: SSS_BACK,
  FLOOR: SSS_FLOOR,
  BEHIND: SSS_BEHIND,
  G: SSS_G,
  BOOST: SSS_BOOST,
} = SSS;
/** light.ts's falloff, in the shaders */
const FALL = 'float fall(float u){ return u>=1. ? 0. : pow(1.-max(u,0.), 1.5); }';

/**
 * Light added (Night) on a canvas the page shows over its ground. The canvas must hold valid premultiplied colour (no
 * channel above its alpha): a compositor may clamp, add or drop any other, so a glow written with no alpha is soft in
 * one browser and a hard-edged disc in another. Where the canvas is clear, added light is the ground with alpha α plus
 * the light, α the least that keeps it valid, so it shows as exactly the ground plus the light: g(1 − α) + g α + c a.
 */
const ADD = `vec4 added(vec3 c, float a, vec3 g){
  vec3 need=c*a/max(vec3(1e-3), 1.-g);
  float al=clamp(max(need.r, max(need.g, need.b)), 0., 1.);
  return vec4(min(g*al+c*a, vec3(al)), al); }`;

/** The air (docs/phylomorph/design.html, Air): O'Neil's single scattering (GPU Gems 2, ch. 16), marched along the view ray in the
 * scene as drawn; each sample is taken to its real place by the compression's inverse, and density and length are real metres. */
/** The ink's lit colour (0..1) in the air's physical units: the surface's radiance is its colour times this, then it crosses the air
 * with the same transmittance and sits under the same in-scattered light and exposure as the sky. */
const SURF_LIGHT = 2.2;
/** what is beyond the air (the stars) is faint: its light is added under the air's, so daylight hides it and a dark sky shows it */
const STAR_LIGHT = 0.2;
/** the moon's light against the sun's (air.ts MOON) */
const MOON_SHARE = 2.5e-6;
/** radiance buffer (Land): a star's radiance, and the sky's faint glow with no sun or moon, in units of the sun's irradiance */
const STAR_RAD = 3e-5;
const SKY_GLOW = 3e-8;
/** the tone pass: the brightest channel is linear to .7 then rolls off to 1; the night vision (Purkinje) blue-grey, and how much of its pull at the full gain */
const PURKINJE = 0.7;
/** the dark eye lifts dim values (a gain of 0.005 to the power -DARK_LIFT at the full gain: one scale, so shading keeps its ratio) */
const DARK_LIFT = 0.3;
/** the air in eye directions (buildAir): azimuth x elevation x distance, and the sky's table; the eye's own horizon dip centres the elevation */
const SHADE_N = 256; // the ridges' shadow map's side
const AV_W = 128;
const AV_H = 64;
const AV_D = 32;
const SK_W = 256;
const SK_H = 128;
const AV_FAR = 20000;
const AV_D0 = 2;
const AV_L = Math.log(1 + AV_FAR / AV_D0);
const AIR_HEAD = `
uniform vec3 uCam, uCr, uCu, uCo, uSun; uniform vec4 uMoon; uniform vec4 uAP; uniform vec2 uRad; uniform float uE; // uRad: 1 when the radiance buffer is drawn, the exposure; uE: the light on a level surface at the eye
#define PI 3.14159265 // the camera and its axes, the sun's direction; range, dust, sun strength, 1 the eye / 2 the overview
uniform vec3 uEye, uEyeUp; // the eye: its place in the world (m) and the planet's up there
const float KC=10., RPL=6371000., HTOP=100000.;
// the sun's height above the point's own horizon (which dips below level by acos(R/r)), against a penumbra the sun's width (.0046 rad): one formula, continuous through the sun at the level
float sunAbove(float cz, float r){ return smoothstep(-.0046,.0046,asin(clamp(cz,-1.,1.))+acos(clamp(RPL/r,0.,1.))); }
float eyeDip(){ float h=dot(uEye,uEyeUp); return -atan(sqrt(h*(2.*RPL+h))/RPL); } // the horizon's elevation at the eye's height
// the sun's and moon's discs as drawn: 3 degrees across (radius in radians), larger than their true 0.53, as they look to the eye
// beside a land drawn nearer than it is; their light, shadows and glow keep the true size
const float DISC=.02618;
`;
const AIR_MARCH = `${AIR_GLSL}
// Earth's air along a real ray from the eye (Hillaire 2020: Rayleigh, Mie, ozone, the sun's transmittance and the multiple scattering
// from tables, the ridges' shadow in the air). w: the direction; dist: the real distance of the surface that stops it, or negative for
// the sky (the ray runs to the top of the air, or to the curved ground if it points below the horizon).
// S: the light scattered in; T: the share that crosses; Ts: the sun's share that reaches the end; G: 1 where the ray ends on the ground.
// two: a second light (the moon's) is scattered in the same steps, into S2 (the extinction, the steps and T are the air's, not the light's)
void airMarch(vec3 sun, float gm, bool moon, bool two, vec3 sun2, out vec3 S2, vec3 w, float dist, out vec3 S, out vec3 T, out vec3 Ts, out float G){
  S2=vec3(0.); S=vec3(0.); T=vec3(1.); Ts=vec3(1.); G=0.;
  float EH=dot(uEye,uEyeUp), wy=dot(w,uEyeUp), sy=dot(sun,uEyeUp), sy2=dot(sun2,uEyeUp);
  float Ro=RPL+EH, c0=EH*(2.*RPL+EH), b=Ro*wy, wxz=max(dot(w,w)-wy*wy,0.);
  float dT=(RPL+HTOP)*(RPL+HTOP)-Ro*Ro*wxz, tout=-b+sqrt(max(dT,0.));
  float dG=RPL*RPL-Ro*Ro*wxz;
  if(b<0. && dG>=0.){ float tg=-b-sqrt(dG); if(tg>0. && tg<tout){ tout=tg; G=1.; } }
  if(dist>0. && dist<tout){ tout=dist; G=0.; }
  if(tout<=0.) return;
  int N=tout<100. ? 4 : (tout<1500. ? 8 : 16); // a short ray crosses air of one density: fewer steps
  vec3 od=vec3(0.), sum=vec3(0.);
  float ta=0., cs=dot(w,sun), phR=.0597*(1.+cs*cs);
  float phM=.1193*(1.-gm*gm)/(2.+gm*gm)*(1.+cs*cs)/pow(1.+gm*gm-2.*gm*cs,1.5); // Cornette-Shanks; gm the dust's forward peak
  float cs2=dot(w,sun2), phR2=.0597*(1.+cs2*cs2), phM2=.05965*(1.+cs2*cs2); // the moon: gm 0
  vec3 sum2=vec3(0.);
  for(int i=0;i<16;i++){ if(i>=N) break;
    float tb=tout*pow(float(i+1)/float(N),3.), tm=.5*(ta+tb), len=tb-ta;
    float X=c0+2.*b*tm+tm*tm, ql=sqrt(RPL*RPL+X), h=max(X/(ql+RPL),0.);
    float cz=(Ro*sy+tm*cs)/ql;
    float lit=sunAbove(cz,ql); // the planet's shadow, with a penumbra the sun's width, as in air.ts
    float dR=exp(-h/HR)*len, dM=exp(-h/HM)*len*uAP.y;
    vec3 ext=BR*dR+vec3(MEX)*dM+BO*ozone(h)*len;
    vec3 tv=exp(-(od+.5*ext));
    vec3 sct=BR*dR+vec3(MSC)*dM;
    float vis=lit*((dist<0. && wy<0.) ? 1. : ridgeVis(uEye+w*tm, sun, moon)); // the sky table's rays that end on the ground are never seen as air: they read no ridge
    vec3 ts=trans(RPL+h,min(cz,1.))*vis;
    sum+=tv*(ts*(BR*dR*phR+vec3(MSC)*dM*phM)+multi(h,cz)*sct);
    if(two){ float cz2=(Ro*sy2+tm*cs2)/ql;
      float lit2=sunAbove(cz2,ql);
      float vis2=lit2*((dist<0. && wy<0.) ? 1. : ridgeVis(uEye+w*tm, sun2, true));
      vec3 ts2=trans(RPL+h,min(cz2,1.))*vis2;
      sum2+=tv*(ts2*(BR*dR*phR2+vec3(MSC)*dM*phM2)+multi(h,cz2)*sct); }
    od+=ext; ta=tb;
  }
  S=uAP.z*sum; S2=uAP.z*sum2; T=exp(-od);
  { float X=c0+2.*b*tout+tout*tout, ql=sqrt(RPL*RPL+X); float hh=max(X/(ql+RPL),0.); float cz=(Ro*sy+tout*cs)/ql; // the sun's light at the end reddens as it climbs through the air
    Ts=sunAbove(cz,ql)*trans(RPL+hh,min(cz,1.)); }
}
void airAlong(vec3 w, float dist, out vec3 S, out vec3 T, out vec3 Ts, out float G){ vec3 S2; airMarch(uSun,GM,false,false,uSun,S2,w,dist,S,T,Ts,G); }
// the radiance buffer's air: the sun's light and, when it is below the sky, the moon's (its share of the sun's) scattered in
void airAll(vec3 w, float dist, out vec3 S, out vec3 T, out vec3 Ts, out float G){
  float wm=(uMoon.w>0. && uMoon.y>-.3) ? 1.-smoothstep(-.12,-.06,uSun.y) : 0.; // no march for the moon while the sun's light is millions of times the moon's, or the moon is well below the horizon
  // (the moon is a plain disc: gm 0, no forward glow) its light fades in as the sun's gets small beside it; one march, two lights
  vec3 S2; airMarch(uSun,GM,false,wm>0.,uMoon.xyz,S2,w,dist,S,T,Ts,G); S+=wm*${MOON_SHARE.toExponential(1)}*uMoon.w*S2; }
`;
const AIR_TAIL = `vec3 airRay(vec3 v){ return normalize(uCr*v.x+uCu*v.y+uCo*v.z); }
// a surface at the compressed point P: its real distance from the eye (the compression undone) and the direction there
float realDist(vec3 P, out vec3 dir){ vec3 d=P-uEye; float r=max(length(d),1e-4); dir=d/r; return KC*(exp(min(r/KC,18.))-1.); }`;
const AIR_LOOK = `
// the air in eye directions, built on the GPU once for each light (buildAir): the light scattered in and the share that crosses, at a
// direction and a real distance, or to the top of the air (the sky). The elevation is centred on the eye's own horizon, the distance
// is log-spaced from the eye to AV_FAR.
precision highp sampler3D;
uniform sampler3D uAV, uAVT; uniform sampler2D uSK, uSKT, uSKS;
const float AVL=${AV_L.toFixed(6)}, AVD0=${AV_D0.toFixed(1)}, AVN=${AV_D.toFixed(1)};
vec4 lin3(sampler3D t, vec3 q){ ivec3 n=textureSize(t,0); vec3 x=q*vec3(n)-.5; ivec3 i=ivec3(floor(x)); vec3 f=x-vec3(i); vec4 r=vec4(0.);
  for(int c=0;c<8;c++){ ivec3 d=ivec3(c&1,(c>>1)&1,(c>>2)&1); ivec3 j=i+d; j.x=(j.x+n.x)%n.x; j=clamp(j,ivec3(0,0,0),n-1); j.x=(i.x+d.x+n.x)%n.x;
    vec3 wt=mix(1.-f,f,vec3(d)); r+=texelFetch(t,j,0)*(wt.x*wt.y*wt.z); } return r; }
vec4 lin2(sampler2D t, vec2 q){ ivec2 n=textureSize(t,0); vec2 x=q*vec2(n)-.5; ivec2 i=ivec2(floor(x)); vec2 f=x-vec2(i); vec4 r=vec4(0.);
  for(int c=0;c<4;c++){ ivec2 d=ivec2(c&1,c>>1); ivec2 j=i+d; j.x=(j.x+n.x)%n.x; j.y=clamp(j.y,0,n.y-1); vec2 wt=mix(1.-f,f,vec2(d)); r+=texelFetch(t,j,0)*(wt.x*wt.y); } return r; }
vec2 airUV(vec3 w){ float d=asin(clamp(w.y,-1.,1.))-eyeDip(); return vec2((abs(w.x)+abs(w.z)<1e-9 ? 0. : atan(w.x,w.z))*(.5/PI)+.5, .5+.5*sign(d)*sqrt(abs(d)/(PI/2.-eyeDip()))); }
void airSky(vec3 w, out vec3 S, out vec3 T, out vec3 Ts, out float G){ vec2 q=airUV(w); vec4 a=lin2(uSK,q); S=a.rgb; G=a.a; T=lin2(uSKT,q).rgb; Ts=lin2(uSKS,q).rgb; }
void airLook(vec3 w, float dist, out vec3 S, out vec3 T, out vec3 Ts, out float G){
  Ts=vec3(1.); G=0.;
  if(dist<0.){ airSky(w,S,T,Ts,G); return; }
  float k=min(log(1.+dist/AVD0)/AVL,1.)*(AVN-1.)/AVN+.5/AVN;
  vec2 q=airUV(w); S=lin3(uAV,vec3(q,k)).rgb; T=lin3(uAVT,vec3(q,k)).rgb; }
`;
/** the whole air, marching (the build's shader) */
const AIR = AIR_HEAD + AIR_MARCH + AIR_TAIL;
/** the air as the ink and sky passes read it */
const AIR_READ = AIR_HEAD + AIR_LOOK + AIR_TAIL;

const FS_INK = `#version 300 es
precision highp float;
#define DBG ${DBG}
in vec2 vUv;
${AIR_READ}
${RIDGE_GLSL}
${CLOUD_FIELD}
${cloudSky(MOON_SHARE, `${SKY_GLOW.toExponential(1)}*vec3(.5,.7,1.)`)}
uniform float uAZ, uBeyond;
// the ink buffer's glow levels (mip 1) are filled only for a glowing field: a plain read must stay on level 0, or a texel density near 1 a px blends in the empty level
vec4 tex0(sampler2D s, vec2 q){ return textureLod(s, q, 0.); }
uniform sampler2D uF0, uF1, uF2, uF3, uRel; uniform vec2 uRes, uTexel, uSpan; uniform float uDepth, uFade, uSoft, uNight, uAmb, uView, uShape;
uniform vec3 uHorizon, uLight, uEdgeInk, uKeyC; uniform float uLightA; uniform vec4 uAC; // uAC: the flat dome's colour (brightest channel 1) and whether the page set one of its own
// sheen, (unused), the thing's number; terms: source curve at width / period axis amount toward-set / toward
uniform vec4 uDrawn, uDrawnB; uniform vec3 uMat; uniform vec4 uBox; uniform int uPN; uniform vec4 uPatA[4], uPatB[4], uPatC[4];
uniform vec2 uLine; // opacity, translucency, glow, coloured (a contrast colour is never lit); outline, coloured
uniform int uN; uniform vec4 uL[${LIGHTS}]; uniform vec2 uLs[${LIGHTS}];
uniform vec4 uShadow;
uniform float uHard, uRaster; // uRaster: its edge is where triangles end (a solid mesh), not a field's contour
uniform vec3 uSurface; // depth bias and reach in CSS px, followed by the height used to scale the shade
uniform vec4 uLens, uKey, uTint; // light direction and strength; transmitted colour and whether it is set
layout(location=0) out vec4 o; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2;
// every read of the ink buffer stays in this scene's part of it (other scenes' ink, or nothing, lies past it), as the
// texture's own edge clamps at the other two sides
vec4 f0(vec2 q){ return tex0(uF0, clamp(q, .5*uTexel, uSpan-.5*uTexel)); }
float lum(vec3 c){ return dot(c, vec3(${LUMA.join(',')})); }
vec3 tint(vec3 c){ return mix(c/max(max(c.r,max(c.g,c.b)),1e-3), vec3(1.), .25); }
float vh(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(vh(i),vh(i+vec2(1.,0.)),f.x), mix(vh(i+vec2(0.,1.)),vh(i+vec2(1.,1.)),f.x), f.y); }
// one pattern term's value, 0..1, at a place of the surface
// the share of a pixel's mesh samples whose page normal leans from the camera (o3's weight carries it: 1 each, 2 where flagged)
float g2w(vec2 uq){ vec2 c=clamp(uq,.5*uTexel,uSpan-.5*uTexel); return clamp(tex0(uF3,c).w/max(tex0(uF2,c).z,1e-4)-1.,0.,1.); }
float g2f(vec2 uq){ vec4 g=tex0(uF2,clamp(uq,.5*uTexel,uSpan-.5*uTexel)); float w=g2w(uq); return floor(g.w/max(g.z,1e-4)-4.*w+.5)+4.*step(.5,w); } // the mesh's face flags: 1 back, 2 its outward normal faces away, 4 a place in the world whose page normal leans from the camera
float g2b(vec2 uq){ return mod(g2f(uq),2.); }
// a world mesh's visibility of its key (only a mesh writes one: the mean of drops' and pieces' flags where they overlap is not), or -1 for a surface that has none
float g2v(vec2 uq){ vec4 g=tex0(uF2,clamp(uq,.5*uTexel,uSpan-.5*uTexel)); float r=g.w/max(g.z,1e-4)-4.*g2w(uq); float fr=(r-floor(r+.5))/.45;
  return (fr>.025 && tex0(uF3,clamp(uq,.5*uTexel,uSpan-.5*uTexel)).w>.35) ? clamp((fr-.05)/.95,0.,1.) : -1.; }
float patV(int k, vec2 uq){
  vec2 pp=vec2(uq.x/uSpan.x, 1.-uq.y/uSpan.y)*uRes, rest=(pp-uBox.xy)/max(uBox.zw,vec2(1.));
  float sc=uPatA[k].x, per=uPatB[k].x, src;
  if(sc<.5){
    vec2 q=per>0. ? rest/per+uMat.z*37. : (uq/uSpan)*uRes*.5+uMat.z*37.;
    src=(vnoise(q)+.6*vnoise(q*2.3+11.))/1.6;
  } else {
    vec4 g=tex0(uF2,clamp(uq,.5*uTexel,uSpan-.5*uTexel));
    if(sc<1.5) src=g.x/max(g.z,1e-4);
    else if(sc<2.5) src=g.z>0. ? clamp(g.y/max(g.z,1e-4),0.,1.) : clamp(inversesqrt(max(f0(uq).x,1.)),0.,1.);
    else if(sc<3.5) src=rest.x;
    else { // up: how much the surface faces up in the world, (1+cos)/2 of the angle between its outward normal and world up
      vec4 g3=tex0(uF3,clamp(uq,.5*uTexel,uSpan-.5*uTexel)); vec2 nx=g3.xy/max(g3.w,1e-4); float nz=sqrt(max(0.,1.-dot(nx,nx)))*(g2f(uq)>1.5?-1.:1.);
      src=.5+.5*dot(vec3(nx.x,-nx.y,nz),vec3(dot(uEyeUp,uCr),dot(uEyeUp,uCu),dot(uEyeUp,uCo))); }
    if(per>0.) src=mod(src,per);
  }
  float at=uPatA[k].z, w=max(uPatA[k].w,1e-3);
  return uPatA[k].y<.5 ? exp(-pow((src-at)/w,2.)) : smoothstep(at-w,at+w,src);
}
// Depth-based translucency: the distance light has travelled inside the matter to reach this point. From the point, march
// toward the light L (x right, y up, z toward the viewer) through the thing's own coverage; the body is a slab of half-thickness H0
// (px). The march starts on the midplane where the light crosses the body, on the face where it comes straight in or goes
// straight out (z0 = H0 |L.z|), and ends where it leaves by a face (the slab) or by the margin (the coverage).
// past the frame the march has left the body: a clamped edge texel would read as more of it, and cut a seam where a limb crosses the edge;
// an explicit level, since the march runs in divergent flow
float coverIn(vec2 q){ if(any(lessThan(q,vec2(0.))) || any(greaterThan(q,uSpan))) return 0.;
  return smoothstep(.9,1.3,textureLod(uF0, clamp(q, .5*uTexel, uSpan-.5*uTexel), 0.).x); }
vec3 through(vec3 sig, float d){ return ${(1 - SSS_TAIL).toFixed(2)}*exp(-sig*d)+${SSS_TAIL.toFixed(2)}*exp(-.25*sig*d); }
float KNEE(float t){ return t<.2 ? t : .2+.8*(t-.2); }
float pathIn(vec2 uv, vec3 L, float H0, float jit, float size){
  vec2 px=uSpan/uRes; float ds=${SSS_REACH.toFixed(1)}*size/${SSS_STEPS.toFixed(1)};
  float sz=H0*(1.-L.z)/length(vec2(L.z,${SSS_GRAZE.toFixed(2)})), d=0.;
  for(int k=0;k<${SSS_STEPS};k++){ float s=(float(k)+jit)*ds; float w=clamp((sz-s)/ds,0.,1.);
    d+=ds*w*coverIn(uv+L.xy*s*px); }
  return d/size;
}
// Forward scattering: light passing through translucent matter mostly keeps its direction, so the viewer sees the glow gathered where
// the light sits behind. Henyey-Greenstein on the angle between the view ray and the direction toward the light, scaled from 0 (the
// light straight in front, where nothing comes forward) to 1 (straight behind); the transmitted light is 1 + BOOST of that.
float hg(float c){ float g=${SSS_G.toFixed(2)}; return (1.-g*g)/pow(1.+g*g-2.*g*c,1.5); }
float fwd(vec3 D, vec3 W){ float lo=hg(-1.), hi=hg(1.); return 1.+${SSS_BOOST.toFixed(2)}*(hg(clamp(dot(D,W),-1.,1.))-lo)/(hi-lo); }
// the view ray through a pixel, in the camera's axes (x right, y up, z toward the camera): from the lens the scene is drawn through (focal length
// and centre in CSS px, uLens). With no lens named, the frame is taken as a wide view (x, and y over 1.6, are the direction's x and y),
// which the light board's translucency is tuned to. The light's angle to it is how far the pixel is from the light's disc.
${LENS_GLSL}
// the ray's length from the depth a drop or mesh wrote (ray distance in equirectangular; along the axis, then to the ray, in rectilinear)
float rayDist(vec3 w, float zd){ float d=uAP.x-zd*uAP.x/uLens.x; return uLens.w>.5 ? d : d/max(-dot(w,uCo),1e-3); }
vec3 viewRay(vec2 p){ if(uLens.x>0.) return toDir(p);
  vec2 q=vec2(2.*(p.x/uRes.x-.5), 2.*(.5-p.y/uRes.y)/1.6); return normalize(vec3(q,-sqrt(max(1.-dot(q,q),.04)))); }
float thick(float F){ return F<=1. ? 0. : (F-1.)/(F+1.); }
float hgt(float F){ return F<=1. ? 0. : 1.-inversesqrt(F); }
// Front depth in CSS pixels and whether there is a surface here. A triangle writes its own depth; the field has height.
vec2 surfaceAt(vec2 uv){
  vec4 data=tex0(uF3,clamp(uv,.5*uTexel,uSpan-.5*uTexel));
  if(data.w>.5) return vec2(data.z/data.w,1.);
  float field=f0(uv).x;
  return vec2(hgt(field)*${SLOPE.toFixed(1)}, step(1.,field));
}
// a light behind, as tissue feels it: smooth all the way in (no core, no ring), so the light's own shape never shows
// through (the vegetation study's glowS)
float glowS(float d){ return d>=1. ? 0. : .95*exp(-4.2*d)*(1.-d*d); }
${FALL}
${ADD}
// the light from the whole sky, by the normal N (page space), as the colour that, lit as the key is, reads as the dome's radiance. A page with no sky has a flat dome: its colour
// (uAC) and amount (uAmb), the same in every direction.
vec3 ambient(vec3 N, bool sky){
  if(!sky) return uAC.rgb*uAmb;
  vec3 wn=normalize(N.x*uCr+N.y*uCu+N.z*uCo); vec3 Sz,Tz,Tsz,Sh,Th,Tsh; float Gz,Gh; airSky(uEyeUp,Sz,Tz,Tsz,Gz); airSky(normalize(vec3(uSun.x,.25,uSun.z)),Sh,Th,Tsh,Gh);
  // csk is the direct share of the key; a deck scatters a quarter of what it takes through as grey dome light (the rest it absorbs)
  float csk=cloudShade(uEye,uSun.y>${SUN_SET} ? uSun : uMoon.xyz); vec3 dome=(.5*Sz+.5*Sh)*(1.+.25*(1.-csk)*min((1.-uAmb)/max(uAmb,.05),4.)); dome=mix(dome,vec3(dot(dome,vec3(.3,.59,.11))),.85*(1.-csk));
  return pow(max(dome*(.5+.5*wn.y)*PI/max(uE,1e-9),vec3(0.)),vec3(1./2.2))/${EXPOSURE.toFixed(2)}; }
void main(){
  // the scene's part of the ink buffer is its lower-left uSpan; its top row is the page's top
  vec2 uv=vUv*uSpan, p=vec2(vUv.x, 1.-vUv.y)*uRes, tp=uTexel*uRes/uSpan; // tp: CSS px a texel
  vec4 a=f0(uv), b=tex0(uF1,clamp(uv,.5*uTexel,uSpan-.5*uTexel));
  float F=a.x; vec3 dA=vec3(0.), dB=vec3(0.), dC=vec3(0.), dD=vec3(0.);
  // where its surface faces away from the eye, its back face's axes show (a mesh and a turned-over stroke alike)
  vec4 dr=mix(uDrawn,uDrawnB,g2b(uv));
  float Fs=0.; // nearer ink takes light from what is behind it: the field a little away from the light, softened
  if(uShadow.z>0.){ for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++) Fs+=min(2.,f0( uv+(uShadow.xy+vec2(i,j)*uShadow.w*1.67)*uTexel).x); Fs/=9.; }
  float sa=uShadow.z*dr.w*smoothstep(.15,1.2,Fs);
  if(F<.12 && sa<.002 && dr.z<=0.) discard;
  // the soft edge (LO..HI of the field), never wider than about 1.5 px on screen, so a large drop is as crisp as a small one
  float gF=length(vec2(f0(uv+vec2(uTexel.x,0.)).x-f0(uv-vec2(uTexel.x,0.)).x, f0(uv+vec2(0.,uTexel.y)).x-f0(uv-vec2(0.,uTexel.y)).x))/(2.*tp.x);
  float lo=1.-min(${(1 - LO).toFixed(2)}, .75*gF)-.5*uSoft, hi=1.+min(${(HI - 1).toFixed(2)}, .75*gF)+uSoft;
  float rim=smoothstep(.12,lo,F);
  vec3 col=a.yzw/max(F,1e-4); float wt=b.x/max(F,1e-4), warm=b.y/max(F,1e-4), bright=b.z/max(F,1e-4), halo=b.w/max(F,1e-4);
  // a hard edge is cut at the screen's own pixels: the field there is a distance, linear across the edge
  float full=mix(smoothstep(lo,hi,F), clamp((F-1.)/max(fwidth(F),1e-4)+.5,0.,1.), uHard)*min(1.,wt);
  // a mesh's edge is where its triangles end, rasterised in the ink buffer's texels: its coverage is smoothed over a
  // texel round each pixel (the explorer's 3 × 3 tap), so the edge is soft and even, not stepped
  float edgeD=(F-1.)/max(gF,1e-3); // the surface record's distance to its edge, in px (a field's: its contour's slope)
  if(uRaster>.5){ float gc=0.; for(int k=0;k<9;k++){ vec2 q=vec2(float(k-(k/3)*3-1),float(k/3-1));
      gc+=min(1.,f0(uv+q*uTexel*1.1).x/${MESH_F}.)*(k==4?.25:(k-(k/2)*2==1?.125:.0625)); }
    full=smoothstep(.12,.88,gc); }
  // its outline, about 2 px inside its edge, is drawn as its material asks; its fill hides what is behind as much as its opacity
  // (only near the edge, where the field is thin: inside, where drops overlap, the field is steep but no edge)
  float line=(1.-smoothstep(1.4,2.6,edgeD))*(1.-smoothstep(1.6,2.6,F));
  if(uRaster>.5){
    vec2 px=2.*uSpan/uRes;
    float inside=min(min(f0(uv+vec2(px.x,0.)).x,f0(uv-vec2(px.x,0.)).x),
                     min(f0(uv+vec2(0.,px.y)).x,f0(uv-vec2(0.,px.y)).x));
    edgeD=2.*clamp(inside/${MESH_F}.,0.,1.);
    line=uLine.x>0. ? 1.-smoothstep(.25,${MESH_F}.,inside) : line;
  }
  float cov=full*max(line*uLine.x,dr.x);
  // the light it gives: its warmth and its material's glow add; a glow is its own hue, or the palette's light if uncoloured
  float glow=dr.z, give=clamp(warm+glow,0.,1.);
  float t=thick(F);
  float gx=(hgt(f0(uv+vec2(uTexel.x,0.)).x)-hgt(f0(uv-vec2(uTexel.x,0.)).x))/(2.*tp.x);
  float gy=-(hgt(f0(uv+vec2(0.,uTexel.y)).x)-hgt(f0(uv-vec2(0.,uTexel.y)).x))/(2.*tp.y);
  vec3 n=normalize(vec3(-gx*${SLOPE.toFixed(1)},-gy*${SLOPE.toFixed(1)},1.));
  // Soft ink is a mound (a bead of mercury): a drop's field is q/r², so 1/√F is how far out its radius a point lies, and a sphere
  // there leans that far to the side. The lean points down the field's slope; where the slope fails (the saddle between drops
  // that merge, a drop's top) the mound lies flat. A hard edge (a stroke's distance) and a mesh keep the slope above.
  { vec2 gv=vec2(f0(uv+vec2(uTexel.x,0.)).x-f0(uv-vec2(uTexel.x,0.)).x, -(f0(uv+vec2(0.,uTexel.y)).x-f0(uv-vec2(0.,uTexel.y)).x))/(2.*tp);
    vec2 lean=-gv/sqrt(dot(gv,gv)+${(MOUND_FLAT * MOUND_FLAT).toFixed(5)}*F*F)*inversesqrt(max(F,1.));
    vec3 nm=vec3(lean, sqrt(max(0.,1.-dot(lean,lean))));
    n=mix(n, nm, 1.-uHard);
    // A hard stroke is a long mound too: its field is 1 at the edge, rising linearly in to the centre line, so how far out
    // from the centre a point lies is 1-(F-1)/HARD_IN, and a round profile there leans that far, down the field's slope.
    float off=clamp(1.-(F-1.)/${HARD_IN.toFixed(1)}, 0., .96);
    vec2 lh=-gv/max(length(gv),1e-4)*off;
    // a folded stroke (a leaf): a slight valley down the midrib, each half arching up and out, the margin turning down
    float lf=.95*pow(off,1.6)-.3*(1.-smoothstep(0.,.4,off));
    vec2 lhf=-gv/max(length(gv),1e-4)*lf;
    float sec=tex0(uF3,clamp(uv,.5*uTexel,uSpan-.5*uTexel)).z/max(F,1e-4); // this stroke's cross-section: 1 folded, -1 grooved
    lh=mix(mix(lh, lhf, clamp(sec,0.,1.)), -.8*lh, clamp(-sec,0.,1.));
    vec3 nh=vec3(lh, sqrt(max(0.,1.-dot(lh,lh))));
    n=mix(n, nh, uHard); }
  // a raised stroke's tilt (a vein): added to the surface it lies on, in the same frame as the lean above
  // (a raised stroke, a vein: no ink of its own, so no edge; the layer holds how far out across its width a point lies, the nearest
  // stroke's. The surface rises there as a raised cosine: it leans outward by the profile's slope, and takes a paler tint.)
  { vec2 rc=clamp(uv,.5*uTexel,uSpan-.5*uTexel); vec2 rd=1.5*uTexel;
    vec4 r0=texture(uRel,rc);
    if(r0.x<${BULGE_REACH.toFixed(1)}){
      vec2 rg=vec2(texture(uRel,rc+vec2(rd.x,0.)).x-texture(uRel,rc-vec2(rd.x,0.)).x, texture(uRel,rc+vec2(0.,rd.y)).x-texture(uRel,rc-vec2(0.,rd.y)).x);
      vec2 outward=rg/max(length(rg),1e-4)*smoothstep(0.,.08,length(rg));
      // a vein lies in a groove (the surface falls toward it), and the panel between veins bulges: it rises with distance from the nearest vein and settles flat midway
      float xr=min(r0.x,1.), prof=.5+.5*cos(PI*xr);
      float tb=clamp((r0.x-${RELIEF_REACH.toFixed(1)})/${(BULGE_REACH - RELIEF_REACH).toFixed(1)},0.,1.);
      float rise=${RIDGE.toFixed(2)}*sin(PI*xr)*step(r0.x,${RELIEF_REACH.toFixed(1)})+${BULGE.toFixed(2)}*sin(PI*tb);
      n=normalize(vec3(n.xy-outward*rise, n.z));
      if(r0.x<${RELIEF_REACH.toFixed(1)}) col=mix(col, mix(col,vec3(1.),.5), .45*prof); }
  }
  float vein=0.; // how far a raised stroke (a vein) is here: it stands darker against light from behind
  { vec2 rc=clamp(uv,.5*uTexel,uSpan-.5*uTexel); float r0=texture(uRel,rc).x; vein=r0<${RELIEF_REACH.toFixed(1)} ? .5+.5*cos(PI*min(r0,1.)) : 0.; }
  // a surface that knows its normal (a mesh) gives it here (x right, y up); the field's own slope is for drops and strokes
  vec4 g3=tex0(uF3,clamp(uv,.5*uTexel,uSpan-.5*uTexel));
  float meshed=smoothstep(.35,1.6,g3.w);
  float mound=(1.-uHard)*(1.-meshed); // how much of this is a mound of ink: it takes light and shade more fully
  vec2 nxy=g3.xy/max(g3.w,1e-4); vec3 Nm=vec3(nxy, sqrt(max(0.,1.-dot(nxy,nxy)))*(g2f(uv)>3.5?-1.:1.)); /* a place in the world keeps the sign of its page z: a slope leaning from the camera is not the one leaning toward it, and a turn changes which is which */ if(g2b(uv)>.5) Nm=normalize(vec3(nxy,.02)); // a back face shades as edge-on
  // In the same depth units for every surface, take off the local slope so a smooth surface does not shade itself.
  float sh=0., ksh=0., ao=0.;
  float key=uKey.w*dr.w; float kS=uRad.x>.5 ? 1.-uAmb : 1.; float mvis=g2v(uv); // in the air the key counts by its share of the light, so a key with none draws nothing and its direction may change unseen
  // one route for every thing: vis takes the ridge (a mesh's horizon map, which already holds the deck), the ink's shadow (below) and the deck (cloudShade, which takes the key and gives back DECK_KEEP of it as dome light); one that does not apply is 1
  float ridgeV=mvis>=0. ? mvis : 1.;
  float deckV=1.;
  if(mvis<0. && uRad.x>.5){ // a drop is in the world: its point is the view ray to its depth, as the air march reads it; the deck reads the key there, as a mesh does
    vec3 srcD=uSun.y>${SUN_SET} ? uSun : uMoon.xyz; vec3 Pd=uEye;
    if(g3.w>.5 && uLens.x>0.){ vec3 wd=airRay(viewRay(p)); float zd=g3.z/g3.w+uAZ; Pd=uCam+wd*rayDist(wd,zd); }
    deckV=cloudShade(Pd,srcD); ridgeV=ridgeVis(Pd,srcD,!(uSun.y>${SUN_SET})); }
  key*=vis(ridgeV,0.,deckV);
  // ambient occlusion: once a scene sets ambient or adds a light, ambient reaches less of what nearby surfaces enclose
  // in the air the enclosure fades in as the ambient's share falls away from all of the light (a switch at one share showed as a step)
  float aoW=uN>0 ? 1. : (uRad.x>.5 ? 1.-smoothstep(.9,1.,uAmb) : float(uAmb<.999));
  bool aoOn=aoW>0.;
  if((key>0. || aoOn) && F>=1.){
    float z=surfaceAt(uv).x;
    vec2 px=uSpan/uRes;
    float za=surfaceAt(uv+vec2(4.,0.)*px).x, zb=surfaceAt(uv-vec2(4.,0.)*px).x;
    float zc=surfaceAt(uv+vec2(0.,4.)*px).x, zd=surfaceAt(uv-vec2(0.,4.)*px).x;
    vec2 sl=vec2(za-zb, zc-zd)*.125; // the surface's own slope, per pixel: a rise counts only beyond what it gives
    // four of the eight directions, the set alternating by pixel (a checkerboard): half the taps, the same sum, a grain finer than the eye
    float par=mod(floor(gl_FragCoord.x)+floor(gl_FragCoord.y),2.);
    for(int k=0;k<4;k++){
      float ang=(float(k)*2.+par)*.7854;
      vec2 ray=vec2(cos(ang),sin(ang));
      vec2 o=ray*uSurface.y, gn=surfaceAt(uv+o*px);
      float dz=gn.x-z-dot(sl,o), thr=2.5*uSurface.x;
      sh+=gn.y*smoothstep(thr,thr+2.*uSurface.x,dz)*(1.-smoothstep(12.*uSurface.x,40.*uSurface.x,dz));
      o=ray*uSurface.y*.4; gn=surfaceAt(uv+o*px); dz=gn.x-z-dot(sl,o);
      // a step steeper than the way across to it is a silhouette (one part before another), not an enclosure: light and shade show it, not a line
      ao+=gn.y*smoothstep(.0045*uSurface.z,.015*uSurface.z,dz)*(1.-smoothstep(.04*uSurface.z,.08*uSurface.z,dz))*(1.-smoothstep(.5,1.,dz/(.4*uSurface.y)));
    }
    sh=clamp(sh/2.,0.,1.); ao=aoW*clamp((ao*2.-.5)/3.5,0.,1.); // enclosure takes several directions: a thin ridge beside a point blocks only one or two
    // A surface above a ray toward the light shades this point. Three rays give the shadow a soft edge.
    float along=length(uKey.xy);
    if(along>1e-3){
      vec2 dl=uKey.xy/along, sd=vec2(-dl.y,dl.x);
      float tl=uKey.z/along, reach=clamp(.07*uSurface.z,6.,32.);
      for(int w=-1;w<=1;w++){ float hz=-1e3;
        for(int k=0;k<8;k++){
          float t=(float(k)+.5)/8., d=reach*t*t+1.5;
          vec2 o=dl*d+sd*float(w)*(1.+.18*d), gn=surfaceAt(uv+o*px);
          if(gn.y>.5) hz=max(hz,(gn.x-z-.008*uSurface.z)/d-.5*t);
        }
        ksh+=smoothstep(tl-.5,tl+1.,hz)/3.;
      }
      ksh*=1.-step(0.,mvis); // a thing with its own horizon shadow (a mesh) takes that one; the ink's ray shadow would double it
    }
  }
  vec4 g2=tex0(uF2,clamp(uv,.5*uTexel,uSpan-.5*uTexel)); float sAl=g2.x/max(g2.z,1e-4), back=g2.w/max(g2.z,1e-4), eAc=clamp(g2.y/max(g2.z,1e-4),0.,1.);
  if(meshed>0.) { n=normalize(mix(n, vec3(Nm.x,-Nm.y,Nm.z), meshed)); t=mix(t,eAc,meshed); eAc=mix(eAc,0.,meshed); } // a mesh carries its own thickness where a drop's edge-share goes
  float lit=0., spec=0., reflT=0., glossT=0.; vec3 scat=vec3(0.), scatBack=vec3(0.); // reflT, glossT: the light each light mirrors off the surface (Fresnel's reflection, its tight highlight)
  float mir=clamp(uMat.x/.9,0.,1.)*smoothstep(0.,.15,1.-dr.x); // the mirror's share: sheen, and how clear the matter is (continuous in both)
  col*=1.-mir*(.02+.98*pow(1.-clamp(n.z,0.,1.),5.)); // a glossy surface's diffuse keeps what Fresnel's reflection leaves (the mirrored sky takes F)
  vec3 Tk=uTint.w>.5 ? uTint.rgb : tint(col);
  // thickness: the record's (a drop's from its field, a mesh's own); a folded cross-section (a leaf, a petal) is a thin sheet, its veins thicker
  float sheet=clamp(tex0(uF3,clamp(uv,.5*uTexel,uSpan-.5*uTexel)).z/max(F,1e-4),0.,1.)*(1.-meshed);
  float size=max(uSurface.z,1.), H0=${SSS_THICK.toFixed(2)}*size*(${SSS_FLOOR.toFixed(2)}+mix(KNEE(clamp(t,0.,1.)), .12+.34*vein, .9*sheet));
  // the march starts at a different fraction of a step at each pixel (interleaved gradient noise): a fixed start made every pixel cross the
  // body's edge in the same step, so the path read as bands the width of a step, parallel to the silhouette; now they are fine, even grain
  float jit=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  vec3 sig=${SSS_SIGMA.toFixed(2)}*(2.-dr.y)*(1.+${SSS_TINT.toFixed(2)}*(1.-Tk))*vec3(.92,1.,1.15); // per colour: the tint's own absorption, gently; blue dies first, so deep light is warm
  float into=dr.y*dr.w*${SSS_SPLIT.toFixed(2)}; // the share of each light that enters the body
  float amount=into*(1.+${(BACK_THROUGH - 1).toFixed(2)}*back);
  // pattern: each term reads a place (or the number), shapes it with a curve, and lays it on its axis. On the colour it
  // tints; on the normal it bends it (bumps for light to read, never the edge), by the curve's slope over about a pixel.
  for(int k=0;k<4;k++){ if(k>=uPN) break;
    float am=uPatB[k].z;
    if(uPatB[k].y<.5){
      col=mix(col, uPatB[k].w>.5 ? uPatC[k].rgb : mix(col,vec3(1.),.6), clamp(am*patV(k,uv),0.,1.));
    } else {
      vec2 d=1.4*uSpan/uRes; vec2 gr=vec2(patV(k,uv+vec2(d.x,0.))-patV(k,uv-vec2(d.x,0.)), patV(k,uv+vec2(0.,d.y))-patV(k,uv-vec2(0.,d.y)));
      n=normalize(n+vec3(gr.x,-gr.y,0.)*am*1.5);
    }
  }
  vec3 glowC=uLine.y>.5 ? tint(col) : uLight; // its glow is its colour as patterned, not before
  for(int i=0;i<${LIGHTS};i++){ if(i>=uN) break;
    vec4 L=uL[i]; vec2 s=uLs[i]; vec3 d=vec3(L.xy-p, (L.z-uDepth)*${DEPTH_PX.toFixed(1)}); float a=s.x*fall(length(d.xy)/L.w);
    if(a<=0.) continue;
    if(s.y<0.) continue; // a light only adds light: a shade light has nothing to add
    vec3 Lv=normalize(d);
    lit+=${FACING.toFixed(2)}*a*(1.-into)*max(0.,(dot(n,Lv)+.5*dr.y)/(1.+.5*dr.y)); // wrap diffuse: translucent matter takes light past its terminator
    spec+=a*pow(max(dot(n,normalize(Lv-viewRay(p))),0.), mix(8.,90.,uMat.x));
    reflT+=a*max(dot(n,Lv),0.); glossT+=a*pow(max(dot(n,normalize(Lv-viewRay(p))),0.),${GLOSS.toFixed(0)}.);
    // light that enters where it falls and travels through
    if(amount>0.){ vec3 th=a*(1.+${SSS_GAIN.toFixed(2)}*(1.-max(Lv.z,0.)))
      *fwd(Lv,vec3(0.,0.,-1.))*through(sig,pathIn(uv,vec3(Lv.x,-Lv.y,Lv.z),H0,jit,size));
      scat+=th; scatBack+=th*clamp(-${SSS_BACK.toFixed(2)}*Lv.z,0.,1.); }
  }
  float rch=(aoOn && g3.w>0.) ? 1.-aoW*clamp(sAl,0.,1.) : 1.; // a mesh's own enclosure, worked out from its shape
  // ONE FILL (meshes and drops alike, by the thing's own normal; ao scales it below): a thing lit in the sky's world (land) is filled by
  // the sky alone: the table's dome (the sun's and the moon's light in it, the cloud deck as the sky under cloud), as radiance, by how
  // open the thing is to the sky; no flat ambient
 
  bool sky=uRad.x>.5 && uAP.w>.5; // every thing takes the sky dome; a glossy one's diffuse keeps (1 - F) of it, the mirrored sky takes F (below)
  vec3 amb=ambient(mix(vec3(n.x,-n.y,n.z),Nm,meshed), sky); float ambS=max(amb.r,max(amb.g,amb.b)); vec3 ambV=ambS>1e-6 ? amb/ambS : vec3(1.);
  float keep=ambS*rch*(aoOn ? (1.-.5*ao)*(1.-aoW*.14*(1.-clamp(n.z,0.,1.))) : 1.)+lit; // the thing's look: its colour x (ambient + the light that reaches it)
  keep=mix(1.,keep,dr.w); // a contrast colour (uncoloured ink) is never lit: one tone
  vec3 c=col*${EXPOSURE.toFixed(2)}*keep+uLight*uMat.x*min(spec,1.)*dr.w;
  dA=vec3(key); dB=vec3(0.);
  float wk=0.; // the share of the light at this pixel that is the key's
  if(key>0.){
    float lam=dot(vec3(n.x,-n.y,n.z),uKey.xyz);
    // the same law as a point light's: light wraps past the terminator, and travels through the body
    lam=(lam+.5*dr.y)/(1.+.5*dr.y);
    float shade=clamp(.42*ksh+.12*sh,0.,.8), keyVis=vis(1.,shade,1.); // the key's shadow here, and what the shadow leaves of it
    if(amount>0.){ float kz=uKey.z/max(length(uKey.xyz),1e-3); vec3 kd=uKey.xyz/max(length(uKey.xyz),1e-3);
      vec3 th=key*mix(1.-uAmb,${SSS_BEHIND.toFixed(2)},clamp(-kz,0.,1.))*vis(1.,.6*shade,1.)*(1.+${SSS_GAIN.toFixed(2)}*(1.-max(kz,0.)))
        *fwd(kd,viewRay(p))*through(sig,pathIn(uv,kd,H0,jit,size));
      scat+=th; scatBack+=th*clamp(-${SSS_BACK.toFixed(2)}*kz,0.,1.); }
    // THE LIGHT: key x vis x reach + ambient x open x colour. The key's share (1-uAmb) reaches what faces it; its vis is the shadow
    // that does not arrive; the ambient is the dome (ambS) in the share that is open to it (rch: its own enclosure; ao: its neighbours').
    float reach=(1.-uAmb)*(1.-into)*mix(smoothstep(-.05,.55,lam), smoothstep(-.1,.9,.5*lam+.5), dr.y), open=ambS*rch*(1.-.3*ao);
    float cmE=reach*keyVis*(1.-.3*ao)+open; dA=vec3(key*keyVis, reach, open); dB=vec3(ambS, ridgeV, deckV); dC=col;
    wk=1.-clamp(open/max(cmE,1e-3),0.,1.);
    vec3 cm=col*${EXPOSURE.toFixed(2)}*cmE;
    if(uLine.y<.5) cm=mix(cm, uHorizon, .25);
    c=mix(c, cm*mix(1.,keep/max(ambS,.05),.35), key);
    if(uAC.w<.5){ float kI=max(uKeyC.r,max(uKeyC.g,uKeyC.b)); // no ambient colour of the page's own: the light's dimness lowers the matter it reaches, by how it faces the light
      c*=mix(1.,kI,key*mix(smoothstep(-.05,.55,lam), smoothstep(-.1,.9,.5*lam+.5), dr.y)); }
    // sheen: the light's mirror image, where the normal halves the way to the light and the viewer; the light's own colour
    vec3 nk=vec3(n.x,-n.y,n.z), hk=normalize(normalize(uKey.xyz)-viewRay(p)); float lk=key*kS*vis(1.,clamp(.5*ksh,0.,1.),1.);
    reflT+=lk*max(dot(nk,uKey.xyz),0.); glossT+=lk*pow(max(dot(nk,hk),0.),${GLOSS.toFixed(0)}.);
    c+=uLight*uMat.x*lk*pow(max(dot(nk,hk),0.),mix(8.,90.,uMat.x)); // gloss: by sheen, on every thing
  }
  // the dome's colour and the key's: the key tints only its own share of the light, shadow keeps the dome's (applied once)
  c*=mix(ambV,vec3(1.),wk*key)*mix(vec3(1.), uKeyC/max(max(uKeyC.r,max(uKeyC.g,uKeyC.b)),1e-3), wk*key);
  // the light that travelled through the body adds to the matter's own lighting, in its light's colour and its tint's; it
  // may pass the matte peak, but never to white: past 0.9 the brightest colour is eased in, hue kept
  vec3 sc=scat*amount*${EXPOSURE.toFixed(2)}*mix(vec3(1.),uLight,.5)*mix(vec3(1.),Tk,.5);
  { vec3 cs=c+sc; float mx=max(cs.r,max(cs.g,cs.b)); float eased=mx>.9 ? .9+.2*(1.-exp(-(mx-.9)/.2)) : mx; c=cs*(eased/max(mx,1e-4)); }
  // a glowing thing's fill is lifted toward its glow; uncoloured ink by Day glows only around it, since its fill lifted
  // toward the light would look warmed (a meaning), and a glow is the medium
  c=mix(c, glowC, glow*max(uLine.y,uNight));
  // the outline: ink (not light), drawn only as its material's outline asks
  c=mix(c, uEdgeInk, uLine.x*line);
  // far ink fades into the horizon; the light it gives does not (a far sun is still bright)
  c=mix(c, uHorizon, uFade*(1.-give));
  float lu=lum(c); c=mix(c, clamp(c+(c-lu)*.5+.06,0.,1.), bright);
  // around the ink: the light it gives, its halo in interaction (its own hue), and its shadow
  float ring=rim*(1.-full);
  float ga=ring*clamp(give*uLightA*1.2+halo*.55,0.,1.); float over=0.; // over: a ring of the body's own light, laid over, never added
  vec3 gc=mix(mix(col, tint(col), clamp(warm*2.,0.,1.)), glowC, glow/max(warm+glow,1e-3));
  // light through the body reaches just past its margin
  { float gs=ring*clamp(lum(scatBack*amount*${EXPOSURE.toFixed(2)}*mix(vec3(1.),uLight,.5)*mix(vec3(1.),Tk,.5))*.9,0.,1.); if(gs>ga){ ga=gs; gc=c; over=1.; } } // the body's lit colour, at its own level: light through matter is not a light added to the ground, so at night it never rims the ink lighter than its body
  // a glow also lights the ground well past the edge: wider and stronger than warmth's ring, so that uncoloured ink by
  // Day (whose fill keeps its tone) still reads as glowing
  // (the ink softened over about 30 px, as the shadow is, so even a thin stroke lights a wide band of ground)
  // (its colour is the softened ink's too, since past the ink's own field there is no colour to read)
  // read from the ink buffer already averaged over 2 texels (its first mip level), so a stroke thinner than the taps are
  // apart is still seen by every tap: no streaks, no grain
  if(glow>0.){ float Fg=0., W=0.; vec4 Cg=vec4(0.);
    for(int i=-4;i<=4;i++) for(int j=-4;j<=4;j++){ vec2 d=vec2(i,j)*2.5; float w=exp(-dot(d,d)/50.);
      vec4 q=textureLod(uF0, clamp(uv+d*uTexel*(2./tp), uTexel, uSpan-uTexel), ${GLOW_LEVELS}.); Fg+=min(1.,q.x)*w; Cg+=q*w; W+=w; }
    Fg/=W; float k=glow*pow(smoothstep(0.,.4,Fg),.8)*(1.-full)*mix(.9,.6,uNight);
    if(k>ga){ ga=k; gc=uLine.y>.5 ? tint(Cg.yzw/max(Cg.x,1e-4)) : uLight; } }
  // Fresnel (Schlick): matter with opacity below 1 is clear where it faces the viewer and whiter and more opaque toward its
  // silhouette; each light shows mirrored on the side that faces it, and in a tight highlight. The world behind keeps (1 - cover).
  float clr=1.-dr.x, fr=${F0.toFixed(2)}+${(1 - F0).toFixed(2)}*pow(1.-clamp(n.z,0.,1.),${FRESNEL_POWER.toFixed(1)});
  cov=full*max(line*uLine.x, mix(dr.x,1.,fr));
  c=mix(c, mix(uHorizon,uLight,.6), clr*fr);
  vec3 shine=mix(uLight,vec3(1.),.6)*clr*(reflT*fr*${REFLECT.toFixed(1)}+glossT*${GLINT.toFixed(1)})*full;
  float under=(1.-cov)*sa*(1.-ga);
  // Night adds the glow (as light, over the ground); Day lays it over. Either way the colour stays premultiplied.
  vec4 g=(uNight>.5 && over<.5) ? added(gc, ga, uHorizon) : vec4(gc*ga, ga);
  float alpha=min(1., cov+under+g.a+max(shine.r,max(shine.g,shine.b)));
  o=vec4(min(c*cov+g.rgb+shine, vec3(alpha)), alpha);
  if(uRad.x<.5 && uAP.w>.5 && uLens.x>0.){
    vec3 w=airRay(viewRay(p)); float dist=-1.; bool surf=false; vec3 dir=w;
    if(uBeyond<.5){ vec4 da=tex0(uF3,clamp(uv,.5*uTexel,uSpan-.5*uTexel));
      if(da.w>.5){ surf=true; if(g2v(uv)>=0.) dist=da.z/da.w*1000.;
        else { float z=da.z/da.w+uAZ; float t=rayDist(w,z); dist=realDist(uCam+w*t,dir); } } }
    if(surf || (uBeyond>.5 && uAP.w<1.5)){ vec3 S,T,Ts; float G; airLook(dir,dist,S,T,Ts,G);
      vec3 rad=o.rgb/max(o.a,1e-3)*${SURF_LIGHT.toFixed(1)}*T
      *(uBeyond>.5?${STAR_LIGHT.toFixed(2)}*exp(-12.*max(S.r,max(S.g,S.b))):1.); o.rgb=o.a*(1.-exp(-(rad+S))); }
  }
  if(uRad.x>.5){ // the radiance buffer: the ink's colour is its albedo, lit by the light at the eye, through the air, exposed
    vec3 c0=max(o.rgb/max(o.a,1e-3),vec3(0.)); vec3 rad=pow(c0,vec3(2.2))*uE/PI; vec3 S=vec3(0.);
    vec3 w=airRay(viewRay(p)); vec3 dir=w; float dist=-1.; bool surf=false;
    if(uBeyond<.5){ vec4 da=tex0(uF3,clamp(uv,.5*uTexel,uSpan-.5*uTexel));
      if(da.w>.5){ surf=true; if(g2v(uv)>=0.) dist=da.z/da.w*1000.;
        else { float z=da.z/da.w+uAZ; float t=rayDist(w,z); dist=realDist(uCam+w*t,dir); } } }
    if(uBeyond>.5){ // a star is a point: the glow round it is not star-light, so only the core (what is near full coverage) is drawn
      // added light: it leaves the buffer's coverage alone
      vec3 S0,T,Ts; float G; airLook(dir,dist,S0,T,Ts,G); float k=smoothstep(.7,.98,max(o.r,max(o.g,o.b)))*(1.-G)*(1.-smoothstep(3e-4,3e-3,max(S0.r,max(S0.g,S0.b))));
        o=vec4(c0*${STAR_RAD.toExponential(1)}*T*cloudT(w)*k*uRad.y, 0.); }
    else {
      if(surf){ vec3 S0,T,Ts; float G; airLook(dir,dist,S0,T,Ts,G); dD=vec3(T.g,S0.g,dist*.0001);
        // WATER LOOK: a clear mesh with a sheen (the sea) mirrors the sky above it, clouds and all, Fresnel's share, and the sun's glitter where its facets turn the sun to the eye
        if(mir>0. && dist>0. && dot(n,n)>1e-6){
          // the sea's surface is a function of the world: a few wind waves summed at the pixel's own place and the time, not a mesh's tilt; each octave fades out where its wavelength is under about 2 px of footprint, and the variance it had widens the glint (Toksvig)
          vec2 q=(uEye+w*dist).xz; float fp=length(fwidth(q)); float lost=0.;
          vec2 wd0=uCW[0].xy; wd0=dot(wd0,wd0)>1e-6 ? normalize(wd0) : normalize(vec2(1.,.3)); vec2 sl=vec2(0.);
          for(int k=0;k<6;k++){ float fk=float(k), L=30./pow(2.35,fk), kk=6.2832/L, vis=smoothstep(2.*fp,4.*fp,L), amp=mix(.03,.1,fk/5.);
            for(int m=0;m<2;m++){ float ang=(m==0?1.:-1.)*(.25+.28*fk)+.4*sin(fk*3.7); vec2 d=vec2(wd0.x*cos(ang)-wd0.y*sin(ang), wd0.x*sin(ang)+wd0.y*cos(ang));
              float ph=kk*dot(d,q)-sqrt(9.81*kk)*uCS.y+fk*2.1+float(m)*4.3;
              sl+=d*amp*cos(ph)*vis; lost+=amp*amp*(1.-vis*vis); } }
          vec3 wn=normalize(vec3(-sl.x,1.,-sl.y)); float fw=sqrt(lost); vec3 rf=reflect(w,wn); rf.y=max(rf.y,.004); rf=normalize(rf);
          vec3 Sr,Tr,Tsr; float Gr; airSky(rf,Sr,Tr,Tsr,Gr); Sr=cloudsOver(rf,Sr); float cz=clamp(dot(-w,wn),0.,1.), Fw=.02+.98*pow(1.-cz,5.);
          float as=acos(clamp(dot(rf,uSun),-1.,1.)); vec3 gl=vis(ridgeV,0.,cloudShade(dist>0. ? uEye+w*dist : uEye,uSun))*Tr*${SUN_RADIANCE}.*vec3(1.,.9,.7)*.08*exp(-as*as/(.0016+2.*fw*fw))*.0016/(.0016+2.*fw*fw)*smoothstep(-.02,.06,uSun.y);
            float gm=max(gl.r,max(gl.g,gl.b))*uRad.y; gl*=gm>1e-6 ? 3.*(1.-exp(-gm/3.))/gm : 1.;
          rad=mix(rad, Sr+gl, Fw*mir); }
        rad*=pow(T,vec3(mix(1.,.5,uShape))); S=S0*mix(1.,.5,uShape); }
      o.rgb=o.a*min((rad+S)*uRad.y, vec3(6e4)); }
  }
  if(DBG>0 && DBG<10 && o.a>.01){ vec3 g3q=vec3(g3.w*.1, mvis, g2.w/max(g2.z,1e-4)*.1); vec3 v= DBG==1?dC : DBG==2?vec3(dA.x) : DBG==3?vec3(dA.y) : DBG==4?vec3(dB.x) : DBG==5?vec3(dA.z) : DBG==6?vec3(dB.y,dB.z,0.) : DBG==7?dD : DBG==8?g3q : vec3(uRaster, uMat.x, uHard); o=vec4(v,1.); }
  if(uView>.5) o=vec4(vec3(H0/(${SSS_THICK.toFixed(2)}*size))*alpha, alpha); // debug view: the thickness the translucency term reads, 0 thin to 1 thick
}`;
/** NaN and Inf made harmless (the bits tell, so a fast-math compiler cannot fold the test away): NaN is 0, Inf the largest half float. Debug: #nan in the page's hash paints NaN magenta and Inf cyan in the tone pass. */
const SAFE = `
bool nonFinite(float x){ return (floatBitsToUint(x)&0x7f800000u)==0x7f800000u; }
float finite(float x){ return nonFinite(x) ? ((floatBitsToUint(x)&0x007fffffu)!=0u || x<0. ? 0. : 65504.) : x; }
vec3 finite(vec3 x){ return vec3(finite(x.r),finite(x.g),finite(x.b)); }`;
/** The moon as a lit sphere (design 14), drawn at its drawn place: each pixel of its disc is a point on a sphere with the real moon's
 * albedo (NASA map, near side to us), lit by the sun with Lommel-Seeliger reflectance (the moon's own law: a full moon looks flat),
 * the sun's share at that point (the Earth's shadow, with the red ring of its air, in a lunar eclipse), and the Earth's light on the
 * dark side. rgb: the radiance against the full moon's centre (1); a: the disc's coverage. */
const MOON_DISC = MOON_SHARE * SUN_RADIANCE * 0.12;
/** the brightest the moon's lit face is drawn, on the screen (before the tone pass), so its surface and phase stay readable at night */
const MOON_SCREEN = 0.9;
/** the brightest the sun's disc is drawn, on the screen: it keeps its hue and sits here once over (the same rule as the moon), so the tone pass never bleaches it; the glow and sky round it carry the brightness */
const SUN_SCREEN = 2.5;
const MOON_GLSL = `
uniform vec3 uMoonD, uRing; uniform sampler2D uMoonMap;
const float MDISC=${(DRAW_K * MOON_RADIUS).toFixed(5)}; // the moon's drawn radius: its true radius magnified by the one DRAW_K
float lensArea(float r, float R, float d){ if(d>=r+R) return 0.; if(d<=abs(r-R)) return PI*min(r,R)*min(r,R);
  float a=r*r*acos(clamp((d*d+r*r-R*R)/(2.*d*r),-1.,1.)), b=R*R*acos(clamp((d*d+R*R-r*r)/(2.*d*R),-1.,1.));
  return a+b-.5*sqrt(max((-d+r+R)*(d+r-R)*(d-r+R)*(d+r+R),0.)); }
vec4 moonSphere(vec3 w){
  vec3 m=uMoonD; float c=dot(w,m), r=acos(clamp(c,-1.,1.)), cov=1.-smoothstep(MDISC-.0007,MDISC,r);
  if(cov<=0.) return vec4(0.);
  vec3 up0=abs(m.y)>.99 ? vec3(1.,0.,0.) : vec3(0.,1.,0.), e1=normalize(cross(m,up0)), e2=cross(e1,m);
  vec3 d=w-m*c; vec2 q=vec2(dot(d,e1),dot(d,e2))/sin(MDISC); float rr=min(length(q),1.); q*=rr/max(length(q),1e-6);
  float z=sqrt(1.-rr*rr); vec3 n=e1*q.x+e2*q.y-m*z;
  float alb=dot(texture(uMoonMap, vec2(.5+atan(q.x,z)/(2.*PI), .5-asin(clamp(q.y,-1.,1.))/PI)).rgb, vec3(.3,.59,.11))/.6;
  float mu0=max(dot(n,uSun),0.);
  vec3 P=normalize(uMoon.xyz+(q.x*e1+q.y*e2)*${MOON_RADIUS});
  float sep=acos(clamp(dot(P,-uSun),-1.,1.)), clear=1.-lensArea(${SUN_RADIUS},${EARTH_RADIUS_FROM_MOON},sep)/(PI*${SUN_RADIUS}*${SUN_RADIUS});
  vec3 sunAt=vec3(clear)+(1.-clear)*uRing; // the sun's share at this point of the moon: visible(sun, Earth)
  float earth=(1.+dot(uSun,uMoon.xyz))*.5; // the Earth's phase seen from the moon: full at the new moon
  return vec4(alb*(2.*mu0/max(mu0+z,1e-4)*sunAt+${EARTHSHINE.toExponential(1)}*earth)*vec3(.85,.9,1.), cov); }
`;
const FS_SKY = `#version 300 es
precision highp float;
in vec2 vUv; uniform vec2 uRes; uniform vec4 uLens;
${SAFE}
${AIR_READ}
${CLOUD_FIELD}
${cloudSky(MOON_SHARE, `${SKY_GLOW.toExponential(1)}*vec3(.5,.7,1.)`)}
${MOON_GLSL}
out vec4 o;
${LENS_GLSL}
vec3 viewRay(vec2 p){ return toDir(p); }
// A body's disc is a circle on the screen, not on the sphere: a rectilinear lens stretches angles toward its edges, and a disc
// drawn by angle is an ellipse there. The angle used for a disc (and the sun's glow) is the pixel's distance from the body's
// projected centre, as the angle that distance subtends at the view's centre: one rule for every body.
float discAngle(vec2 p, vec3 s){
  if(uLens.w>.5) return acos(clamp(dot(airRay(toDir(p)),s),-1.,1.)); // equirectangular: the true angle (a disc is stretched along x off the horizon, as in any panorama)
  vec3 v=vec3(dot(s,uCr), dot(s,uCu), dot(s,uCo));
  if(v.z>=-1e-4) return 3.2;
  vec2 c=toScreen(v);
  return atan(length(p-c)/uLens.x);
}
// the ray turned about the body so that its angle from it is the screen's (blended away from it, where the sky's own gradient rules)
vec3 roundAbout(vec3 w, vec3 s, vec2 p){
  float ds=acos(clamp(dot(w,s),-1.,1.)), d2=mix(discAngle(p,s), ds, smoothstep(.2,.6,ds));
  vec3 t=w-s*dot(w,s); float l=length(t); if(l<1e-5) return w;
  return normalize(s*cos(d2)+t/l*sin(d2));
}
void main(){ vec2 p=vec2(vUv.x, 1.-vUv.y)*uRes; vec3 w=airRay(viewRay(p)); vec3 S,T,Ts; float G;
  if(uRad.x>.5){ // the radiance buffer: the air's light in units of the sun's irradiance, the sea a dark albedo under the light at the eye, then the exposure
    airSky(roundAbout(w,uSun,p),S,T,Ts,G);
    float ds=discAngle(p,uSun); vec4 mn=moonSphere(roundAbout(w,uMoonD,p));
    // SUN LOOK: the disc keeps its colour through the exposure (a hue-preserving soft cap: gold to orange-red as the air reddens it, white only when little air reddens it), and a glow of its own round it
    float ew=.0012; float dk=1.-smoothstep(DISC-ew,DISC+.2*ew,ds); vec3 Dx=(1.-G)*T*${SUN_RADIANCE}.*vec3(1.,.96,.85)*dk*(1.-mn.a); float Dm=max(Dx.r,max(Dx.g,Dx.b))*uRad.y; Dx=pow(Dx/max(max(Dx.r,max(Dx.g,Dx.b)),1e-9),vec3(2.2))*Dm/max(uRad.y,1e-9); Dx*=Dm>${SUN_SCREEN.toFixed(2)} ? ${SUN_SCREEN.toFixed(2)}/Dm : 1.; // the disc is drawn at its own level, like the moon: its brightest channel never passes SUN_SCREEN, so the tone pass does not bleach the hue
    vec3 Hx=(1.-G)*T*${SUN_RADIANCE}.*vec3(1.,.8,.5)*(.00005*exp(-ds/.04)+.000004*exp(-ds/.2))*(1.-mn.a)*smoothstep(-.02,.06,uSun.y); float Hm=max(Hx.r,max(Hx.g,Hx.b))*uRad.y; vec3 Dd=Dx; Dx+=Hx*(Hm>1e-6 ? .8*(1.-exp(-Hm/.8))/Hm : 1.); // the glow is the sun disc scattered: none while the sun is below the horizon (the exposure at night would lift it to white)
    float dm=dk*(1.-mn.a)*(1.-G); vec3 X=S*(1.-dm)+Dx+G*vec3(.04,.055,.07)*uE/PI*T+(1.-G)*T*(${SKY_GLOW.toExponential(1)}*(1.+5.*pow(1.-max(w.y,0.),4.))*vec3(.5,.7,1.)
      +min(${MOON_DISC.toExponential(1)}, ${MOON_SCREEN.toFixed(2)}/max(uRad.y,1e-6))*mn.rgb*mn.a); // the moon is drawn at its own level: the eye adapted to the dark would burn it flat white, so its lit face never passes MOON_SCREEN
    X=cloudsOver(w,X);
    o=vec4(min(finite(X)*uRad.y,vec3(2e4)),1.); return; }
  airSky(roundAbout(w,uSun,p),S,T,Ts,G); vec3 X=S+G*vec3(.04,.055,.07)*${SURF_LIGHT.toFixed(1)}*T*Ts;
  // the sun's and moon's discs (.53 degrees across) at their true directions, through the air's transmittance: red and dim near the horizon
  float ds=discAngle(p,uSun); vec4 mn=moonSphere(roundAbout(w,uMoonD,p));
  X+=(1.-G)*T*(60.*vec3(1.,.96,.85)*(1.-smoothstep(DISC-.0007,DISC,ds))*(1.-mn.a)+1.5*mn.rgb*mn.a);
  o=vec4(1.-exp(-X),1.); }`;
/** The air built in eye directions: one draw per distance slice (and one for the sky), each texel the march along that direction to that distance. */
const FS_AIRVOL = `#version 300 es
precision highp float;
in vec2 vUv; uniform vec4 uSlice; // x: the real distance (negative: to the top of the air), y: 1 for the radiance buffer's air (the moon's light too)
${AIR}
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2;
void main(){ float az=(vUv.x-.5)*2.*PI, d=sign(vUv.y-.5)*pow(2.*abs(vUv.y-.5),2.)*(PI/2.-eyeDip()), e=d+eyeDip();
  vec3 w=vec3(cos(e)*sin(az), sin(e), cos(e)*cos(az)); vec3 S,T,Ts; float G;
  if(uSlice.y>.5) airAll(w,uSlice.x,S,T,Ts,G); else airAlong(w,uSlice.x,S,T,Ts,G);
  o0=vec4(S,G); o1=vec4(T,1.); o2=vec4(Ts,1.); }`;
/** The tone pass (Land): the radiance buffer's exposed light to the screen. A curve on luminance (linear to KNEE, then easing to 1);
 * a colour still above 1 is desaturated toward its luminance until it fits, so a bright blue stays blue; as the exposure rises past
 * the day's (uRad.y is the gain against the day's), vision shifts toward a blue-grey with less colour (Purkinje); then to the screen's encoding. */
const DEBUG_NAN = typeof location !== 'undefined' && /nan/.test(location.hash);
const FS_TONE = `#version 300 es
precision highp float;
in vec2 vUv; uniform sampler2D uT; uniform float uPur; out vec4 o;
${SAFE}
void main(){ vec4 t=texture(uT,vUv);
  ${DEBUG_NAN ? 'bool nn=false, ii=false; for(int k=0;k<4;k++){ float x=t[k]; if(nonFinite(x)){ if((floatBitsToUint(x)&0x007fffffu)!=0u) nn=true; else ii=true; } } if(nn){ o=vec4(1.,0.,1.,1.); return; } if(ii){ o=vec4(0.,1.,1.,1.); return; }' : ''}
  t=vec4(finite(t.rgb),finite(t.a)); float a=clamp(t.a,0.,1.); vec3 c=min(t.rgb,vec3(65504.))/max(t.a,1e-4);
  float Y=dot(c,vec3(.2126,.7152,.0722));
  vec3 night=vec3(.62,.82,1.15); // the blue-grey the dark eye sees
  c=mix(c, mix(vec3(Y),night*Y/dot(night,vec3(.2126,.7152,.0722)),.8), uPur*${PURKINJE.toFixed(2)});
  Y=dot(c,vec3(.2126,.7152,.0722));
  float lift=pow(.005,-uPur*${DARK_LIFT.toFixed(2)}); lift*=1.+.3*uPur; c*=lift; Y*=lift; // the dark eye is more sensitive: dim values rise by one gain (the typical night level to the middle), so the light and shade keep their ratio
  float Yt=Y;
  float mx=max(c.r,max(c.g,c.b));
  if(mx>.7){ float x=(mx-.7)/.3; float m2=.7+.3*x/(1.+x); // (Y above the knee is not compressed first: the shoulder on the brightest channel is the one roll-off)
   c=mix(c*(m2/mx), vec3(m2), smoothstep(1.2,16.,mx)); } // the brightest channel rolls off from .7 (Reinhard shoulder: 1 to 3 stay distinct below the maximum), the colour scaled with it (hue kept), whitening only far over
  { float Yg=dot(c,vec3(.2126,.7152,.0722)); float mx0=max(c.r,max(c.g,c.b)), sat0=(mx0-min(c.r,min(c.g,c.b)))/max(mx0,.001); c=max(vec3(Yg)+(c-Yg)*(1.3+.9*uPur)*(1.-.45*sat0),0.); } // the grade: clean colour, saturation about the luminance (a vibrance curve: the already-saturated are boosted less, so no neon; more in the dark, where the eye sees blue and green, not grey)
  c=pow(clamp(c,0.,1.),vec3(1./2.2));
  c=mix(c,c*c*(3.-2.*c),.3+.5*uPur); // a gentle S-curve, once on every pixel
  o=vec4(c*a,a); }`;
const FS_LIGHT = `#version 300 es
precision highp float;
in vec2 vP; flat in vec4 vDrop; flat in vec4 vCol; flat in float vWarm;
uniform vec2 uRes; uniform float uRadL; // uRadL: in the radiance buffer, the light's colour as radiance (the light at the eye over pi, exposed); 0 otherwise
out vec4 o;
${FALL}
void main(){ float a=vWarm*fall(length(vP-vDrop.xy)/(sqrt(vDrop.z)*${CUT.toFixed(1)}));
  // light has no edge, and the scene's border must not give it one: what a light shows fades out before the border
  vec2 q=(vP-.5*uRes)/(.5*uRes); a*=1.-smoothstep(.55,1.,length(q));
  if(a<=.002) discard;
  // vCol.a: 1 added (Night), 0 laid over (Day). Both are blended by the coverage already there (a light falls only on matter);
  // added light raises alpha by its brightest channel so its colour never passes its alpha (premultiplied)
  vec3 lc=uRadL>0. ? pow(vCol.rgb,vec3(2.2))*uRadL : vCol.rgb;
  o=vCol.a<.5 ? vec4(lc*a, a) : vec4(lc*a, max(vCol.r, max(vCol.g, vCol.b))*a); }`;

/** The air as one camera sees it (all in the scene as drawn): the camera, its axes, the lens range, the sun's direction, dust and strength */
export interface AirView {
  at: readonly [number, number, number];
  right: readonly [number, number, number];
  up: readonly [number, number, number];
  out: readonly [number, number, number];
  range: number;
  /** the eye: where the air starts and the planet's up there */
  eye: Eye;
  sun: readonly [number, number, number];
  dust: number;
  strength: number;
  /** weather: the cloud layers and the time they have drifted (Land) */
  clouds?: CloudSky;
  /** Land's one radiance buffer: the light on a level surface at the eye (units of the sun's irradiance), the exposure, and how far the eye has adapted to the dark (0 day, 1 the most) */
  radiance?: { light: number; exposure: number; night: number };
  /** the moon (bodies.ts): its true direction, the key's direction at night (air.ts moonKey), and how much its light is against the full moon's */
  moon?: { dir: readonly [number, number, number]; key: readonly [number, number, number]; shine: number };
  /** the real land's heights (metres above where the person stands) on a square grid, size x size, about the eye: for the ridges' shadow in the air */
  land?: LandHeights;
}
/** the land's heights over [-extent, extent] in x (east) and z (north) */
export interface LandHeights {
  size: number;
  extent: number;
  data: Float32Array;
}
let MESH_Z0 = 0;
const AIR_NAMES = [
  ...CLOUD_NAMES,
  'uCam',
  'uEye',
  'uEyeUp',
  'uCr',
  'uCu',
  'uCo',
  'uSun',
  'uMoon',
  'uMoonD',
  'uMoonKey',
  'uRing',
  'uMoonMap',
  'uAP',
  'uRad',
  'uE',
  'uLP',
  'uAV',
  'uAVT',
  'uSK',
  'uSKT',
  'uSKS',
] as const;

interface Gl {
  sky: WebGLProgram;
  /** the lens the scene is drawn through, for the mesh pass's back faces */
  lens: readonly [number, number, number, number];
  /** the frame's air, for the mesh pass's world normals */
  air: AirView | null;
  gl: WebGL2RenderingContext;
  field: WebGLProgram;
  piece: WebGLProgram;
  /** the world's drops put on the page (transform feedback into the instance buffers) */
  project: { piece: WebGLProgram; drop: WebGLProgram; tf: WebGLTransformFeedback };
  ink: WebGLProgram;
  light: WebGLProgram;
  U: Record<string, WebGLUniformLocation | null>;
  vao: WebGLVertexArrayObject;
  inst: WebGLBuffer;
  /** the pieces' vertex array and instance buffer */
  pvao: WebGLVertexArrayObject;
  pinst: WebGLBuffer;
  fbo: WebGLFramebuffer;
  /** the relief layer: raised and grooved strokes' nearest distance across their width, one target of its own */
  relief: WebGLTexture;
  rfbo: WebGLFramebuffer;
  /** the tone pass's program, and the radiance buffer (a half-float target the size of the canvas) it reads */
  tone: WebGLProgram;
  /** builds the air in eye directions */
  airvol: WebGLProgram;
  shadow: WebGLProgram;
  shadowFbo: WebGLFramebuffer;
  /** the land the air in eye directions was built for */
  airLand?: LandHeights | undefined;
  shade: (WebGLTexture | null)[];
  shadeKey: string[];
  shadeLand: unknown[];
  rad: { tex: WebGLTexture; fbo: WebGLFramebuffer; w: number; h: number } | null;
  tex: [WebGLTexture, WebGLTexture, WebGLTexture, WebGLTexture];
  /** the mesh path: its program, vertex array, points and triangles (and which list they hold), the depth buffer */
  mesh: WebGLProgram;
  mvao: WebGLVertexArrayObject;
  mbuf: WebGLBuffer;
  mtri: WebGLBuffer;
  depth: WebGLRenderbuffer;
  contour: WebGLProgram;
  surface: WebGLProgram;
  contourBuffer: {
    raw: WebGLTexture;
    targets: readonly [WebGLTexture, WebGLTexture];
    fbo: WebGLFramebuffer;
    w: number;
    h: number;
  } | null;
  /** the ground's own draw, multisampled so its edge is cut finer than a texel, then resolved into the field */
  msaa: { fbo: WebGLFramebuffer; rbs: WebGLRenderbuffer[]; depth: WebGLRenderbuffer; w: number; h: number } | null;
  /** the ink buffer's size in texels (as large as the largest scene's) */
  fw: number;
  fh: number;
  /** the GPU's largest viewport, in device px */
  most: number;
  buf: Float32Array;
  /** what the last frame drew: pieces of strips, and drops on their own */
  counts: { pieces: number; drops: number };
}

/** The renderer on one canvas. */
export interface Renderer {
  destroy(): void;
  /** draw these, far to near, on a canvas of w × h CSS px at dpr */
  draw(
    items: readonly Item[],
    w: number,
    h: number,
    dpr: number,
    p: Colours,
    night: boolean,
    key: KeyLight | null,
    ambient: number,
    thicknessView: boolean,
    lens: readonly [number, number, number, number],
    air?: AirView | null,
    ambientColour?: Rgb | null,
  ): void;
  /** for the bench: wait until the GPU has finished this canvas's last frame, its copy included (the first call makes the
   * bench's own small context, to read the canvas through) */
  finish(): void;
  /** what this canvas's last frame drew, premultiplied RGBA, top row first: call straight after draw */
  pixels(): { width: number; height: number; data: Uint8Array };
  /** what its last frame drew: pieces of strips, and drops on their own */
  readonly counts: { pieces: number; drops: number };
  readonly kind: 'webgl2' | 'canvas' | 'lost';
}

/** The one context: a canvas never in the document, its renderer state, and what to tell when it comes back. */
interface Shared {
  cv: HTMLCanvasElement;
  G: Gl | null;
  lost: boolean;
  /** the renderer that drew last, whose picture is in the lower-left corner */
  last: object | null;
  backs: Set<() => void>;
}
let one: Shared | null = null;

/** Where a scene's w × h device px picture is in the hidden canvas of height H0: its source rectangle for drawImage. */
export const sourceOf = (W: number, H: number, H0: number): [number, number, number, number] => [0, H0 - H, W, H];
/** The size the hidden canvas or ink buffer must be to hold a scene: it only grows. */
export const grown = (now: number, need: number): number => Math.max(now, need);
/** The DPR a scene draws at: no more than it asks, and its canvas no larger than the GPU's largest viewport. */
export const dprFit = (w: number, h: number, dpr: number, most: number): number =>
  Math.min(dpr, most / Math.max(1, w), most / Math.max(1, h));

function shared(): Shared {
  if (one) return one;
  const S: Shared = { cv: make(), G: null, lost: false, last: null, backs: new Set() };
  one = S;
  start(S);
  return S;
}
function back(S: Shared): void {
  for (const f of S.backs) f();
}
function setupOrCanvas(gl: WebGL2RenderingContext | null): Gl | null {
  try {
    if (!gl?.getExtension('EXT_color_buffer_float')) return null;
    const G = setUp(gl);
    return fieldSize(G, 16, 16) ? G : null;
  } catch (error) {
    // biome-ignore lint/suspicious/noConsole: report the graphics setup failure before taking the Canvas path
    console.warn('ink: WebGL setup failed; drawing with Canvas', error);
    return null;
  }
}
function make(): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 1;
  return cv;
}
/** A context on a hidden canvas; with no WebGL2 or no float targets, every scene draws by the Canvas fallback. */
function start(S: Shared): void {
  const cv = S.cv;
  S.lost = false;
  S.last = null;
  const gl = cv.getContext('webgl2', { premultipliedAlpha: true, alpha: true, antialias: false });
  S.G = setupOrCanvas(gl);
  // a context no scene draws with is not watched: its loss would only stop the fallback
  if (!(gl && S.G)) return;
  cv.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    S.lost = true;
    S.G = null;
    // a context the browser never gives back: a new one on a new hidden canvas
    setTimeout(() => {
      if (S.cv !== cv || !S.lost) return;
      S.cv = make();
      start(S);
      back(S);
    }, 1500);
  });
  cv.addEventListener('webglcontextrestored', () => {
    if (S.cv !== cv) return;
    S.lost = false;
    S.G = setupOrCanvas(gl);
    back(S);
  });
}
/** For checks: lose the one context (every scene's); it comes back by itself. */
export function loseShared(): boolean {
  const x = one?.G?.gl.getExtension('WEBGL_lose_context');
  if (!x) return false;
  x.loseContext();
  setTimeout(() => x.restoreContext(), 300);
  return true;
}
/** After a bench: let the hidden canvas and the ink buffer grow again only to what the page draws. */
export function shrinkShared(): void {
  const S = one;
  if (!S?.G) return;
  S.cv.width = S.cv.height = 1;
  S.G.fw = S.G.fh = 0;
}

// the bench's wait for a canvas's copy: read it through a small context of its own (a 2D read would move the canvas off
// the GPU)
let fence: { gl: WebGL2RenderingContext; t: WebGLTexture } | null | undefined;
function waitFor(cv: HTMLCanvasElement): void {
  if (fence === undefined) {
    const gl = document.createElement('canvas').getContext('webgl2');
    fence = gl ? { gl, t: gl.createTexture() } : null;
  }
  if (!fence) return;
  const { gl, t } = fence;
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv);
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
}

export function renderer(cv: HTMLCanvasElement, onBack: () => void): Renderer {
  const g2 = cv.getContext('2d');
  if (!g2) throw new Error("ink: a scene draws through its canvas's 2D context; this canvas already has another kind");
  const S = shared();
  S.backs.add(onBack);
  // a 2D canvas the browser cleared to save memory: draw it again
  cv.addEventListener('contextrestored', onBack);
  const me = {};
  let W = 1;
  let H = 1;
  return {
    destroy() {
      S.backs.delete(onBack);
      cv.removeEventListener('contextrestored', onBack);
      if (S.last === me) S.last = null;
    },
    get kind() {
      return S.lost ? 'lost' : S.G ? 'webgl2' : 'canvas';
    },
    get counts() {
      return S.G?.counts ?? { pieces: 0, drops: 0 };
    },
    draw(items, w, h, dpr0, p, night, key, ambient, thicknessView, lens, air, ambientColour) {
      const G = S.G;
      const dpr = G ? dprFit(w, h, dpr0, G.most) : dpr0;
      W = Math.max(1, Math.round(w * dpr));
      H = Math.max(1, Math.round(h * dpr));
      if (S.lost) return; // each canvas keeps its last picture until the context is back
      if (cv.width !== W || cv.height !== H) {
        cv.width = W;
        cv.height = H;
      }
      if (!G) {
        g2.globalCompositeOperation = 'source-over';
        drawCanvas(g2, items, w, h, dpr, p);
        return;
      }
      const cw = grown(S.cv.width, W);
      const ch = grown(S.cv.height, H);
      if (S.cv.width !== cw || S.cv.height !== ch) {
        S.cv.width = cw;
        S.cv.height = ch;
      }
      // the browser may give a smaller drawing buffer than asked (memory): then the scene draws at a DPR that fits it
      const { drawingBufferWidth: bw, drawingBufferHeight: bh } = G.gl;
      if (W > bw || H > bh) {
        const k = Math.min(bw / W, bh / H);
        W = Math.max(1, Math.floor(W * k));
        H = Math.max(1, Math.floor(H * k));
        cv.width = W;
        cv.height = H;
      }
      const field = fieldSize(G, w, h, dpr);
      if (!field) {
        S.G = null;
        S.last = null;
        g2.globalCompositeOperation = 'source-over';
        drawCanvas(g2, items, w, h, Math.min(W / w, H / h), p);
        back(S);
        return;
      }
      drawGl(
        G,
        field,
        items,
        w,
        h,
        W,
        H,
        p,
        night,
        key,
        ambient,
        thicknessView,
        lens,
        air ?? null,
        ambientColour ?? null,
      );
      S.last = me;
      g2.setTransform(1, 0, 0, 1, 0, 0);
      g2.globalCompositeOperation = 'copy';
      const [sx, sy, sw, sh] = sourceOf(W, H, bh);
      g2.drawImage(S.cv, sx, sy, sw, sh, 0, 0, W, H);
    },
    finish() {
      const G = S.G;
      if (G) G.gl.readPixels(0, 0, 1, 1, G.gl.RGBA, G.gl.UNSIGNED_BYTE, new Uint8Array(4));
      waitFor(cv);
    },
    pixels() {
      const px = new Uint8Array(W * H * 4);
      const G = S.G;
      if (G && S.last === me) {
        G.gl.bindFramebuffer(G.gl.FRAMEBUFFER, null);
        G.gl.readPixels(0, 0, W, H, G.gl.RGBA, G.gl.UNSIGNED_BYTE, px);
        // rows come bottom first
        const row = W * 4;
        const tmp = new Uint8Array(row);
        for (let y = 0; y < H / 2; y++) {
          const a = y * row;
          const b = (H - 1 - y) * row;
          tmp.set(px.subarray(a, a + row));
          px.copyWithin(a, b, b + row);
          px.set(tmp, b);
        }
      } else if (g2 && cv.width === W && cv.height === H) {
        const d = g2.getImageData(0, 0, W, H).data;
        for (let i = 0; i < d.length; i += 4) {
          const a = (d[i + 3] ?? 0) / 255;
          for (let k = 0; k < 3; k++) px[i + k] = Math.round((d[i + k] ?? 0) * a);
          px[i + 3] = d[i + 3] ?? 0;
        }
      }
      return { width: W, height: H, data: px };
    },
  };
}

/** every shader's source, for scripts/shaders.ts (the quick check compiles them all) */
export const SHADERS = {
  VS_FIELD,
  FS_FIELD,
  VS_PIECE,
  FS_PIECE,
  VS_PROJECT_PIECE,
  VS_PROJECT_DROP,
  FS_NONE,
  VS_MESH,
  FS_MESH,
  VS_FULL,
  FS_CONTOUR,
  FS_SURFACE,
  FS_INK,
  FS_SKY,
  FS_AIRVOL,
  FS_TONE,
  FS_LIGHT,
};

function setUp(gl: WebGL2RenderingContext): Gl {
  // extensions go with a lost context: ask again on every set-up, or the float ink buffer cannot be drawn into
  gl.getExtension('EXT_color_buffer_float');
  const sh = (type: number, src: string): WebGLShader => {
    const s = gl.createShader(type);
    if (!s) throw new Error('no shader');
    gl.shaderSource(s, src);
    gl.compileShader(s);
    const log = gl.getShaderInfoLog(s);
    if (log) shaderLogs.push(`shader: ${log}`);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost())
      throw new Error(`ink shader: ${gl.getShaderInfoLog(s) ?? ''}`);
    return s;
  };
  const prog = (name: string, vs: string, fs: string, record?: string[]): WebGLProgram => {
    const p = gl.createProgram();
    if (!p) throw new Error('no program');
    (p as WebGLProgram & { label?: string }).label = name; // the cost tool names each draw by this
    const vertex = sh(gl.VERTEX_SHADER, vs);
    const fragment = sh(gl.FRAGMENT_SHADER, fs);
    gl.attachShader(p, vertex);
    gl.attachShader(p, fragment);
    if (record) gl.transformFeedbackVaryings(p, record, gl.INTERLEAVED_ATTRIBS);
    gl.linkProgram(p);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    const log = gl.getProgramInfoLog(p);
    if (log) shaderLogs.push(`program: ${log}`);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost())
      throw new Error(`ink program: ${gl.getProgramInfoLog(p) ?? ''}`);
    return p;
  };
  const field = prog('field', VS_FIELD, FS_FIELD);
  const piece = prog('piece', VS_PIECE, FS_PIECE);
  const ink = prog('ink', VS_FULL, FS_INK);
  const project = {
    piece: prog('project-piece', VS_PROJECT_PIECE, FS_NONE, ['o0', 'o1', 'o2', 'o3', 'o4', 'o5', 'o6', 'o7', 'o8']),
    drop: prog('project-drop', VS_PROJECT_DROP, FS_NONE, ['o0', 'o1', 'o2', 'o3']),
    tf: gl.createTransformFeedback(),
  };
  const mesh = prog('mesh', VS_MESH, FS_MESH);
  const contour = prog('contour', VS_FULL, FS_CONTOUR);
  const surface = prog('surface', VS_FULL, FS_SURFACE);
  const light = prog('light', VS_FIELD, FS_LIGHT);
  const sky = prog('sky', VS_FULL, FS_SKY);
  const tone = prog('tone', VS_FULL, FS_TONE);
  const airvol = prog('airvol', VS_FULL, FS_AIRVOL);
  const shadow = prog('shadow', VS_FULL, RIDGE_SHADOW_FS);
  const U: Record<string, WebGLUniformLocation | null> = {};
  for (const [k, p] of [
    ['f', field],
    ['p', piece],
    ['l', light],
  ] as const)
    U[`${k}Res`] = gl.getUniformLocation(p, 'uRes');
  U['lGround'] = gl.getUniformLocation(light, 'uGround');
  U['lRadL'] = gl.getUniformLocation(light, 'uRadL');
  U['mRes'] = gl.getUniformLocation(mesh, 'uRes');
  U['mZ'] = gl.getUniformLocation(mesh, 'uZ');
  U['mCol'] = gl.getUniformLocation(mesh, 'uCol');
  U['mMore'] = gl.getUniformLocation(mesh, 'uMore');
  U['mOwn'] = gl.getUniformLocation(mesh, 'uOwn');
  U['mClear'] = gl.getUniformLocation(mesh, 'uClear');
  U['mLens'] = gl.getUniformLocation(mesh, 'uLens');
  for (const n of ['uCr', 'uCu', 'uCo', 'uSun', 'uMoonKey', 'uEye', 'uWorld', ...CLOUD_NAMES])
    U[`m${n.slice(1)}`] = gl.getUniformLocation(mesh, n);
  for (const n of ['uSource', 'uBox', 'uStep']) U[`contour:${n}`] = gl.getUniformLocation(contour, n);
  for (const n of ['uContour', 'uSurface', 'uPixels', 'uRetreat', 'uWidth', 'uColour'])
    U[`surface:${n}`] = gl.getUniformLocation(surface, n);
  for (const [k, p] of [
    ['jp', project.piece],
    ['jd', project.drop],
  ] as const)
    for (const n of ['uView', 'uWind', 'uHard', 'uReach']) U[`${k}${n.slice(1)}`] = gl.getUniformLocation(p, n);
  U['fMerge'] = gl.getUniformLocation(field, 'uMerge');
  U['pMerge'] = gl.getUniformLocation(piece, 'uMerge');
  U['pRelief'] = gl.getUniformLocation(piece, 'uRelief');
  for (const n of 'uF0 uF1 uF2 uF3 uRel uRes uTexel uSpan uDepth uFade uSoft uNight uAmb uView uShape uHorizon uLight uEdgeInk uKeyC uLightA uAC uDrawn uDrawnB uMat uBox uPN uPatA uPatB uPatC uLine uN uL uLs uShadow uHard uRaster uSurface uKey uTint uLens uCam uEye uEyeUp uCr uCu uCo uSun uAP uRad uE uLP uShX uShM uAV uAVT uSK uSKT uSKS uAZ uBeyond uCN uCL uCW uCS uCT uCU'.split(
    ' ',
  ))
    U[n] = gl.getUniformLocation(ink, n);
  for (const n of ['uRes', 'uLens', ...AIR_NAMES]) U[`sky:${n}`] = gl.getUniformLocation(sky, n);
  U['tone:uT'] = gl.getUniformLocation(tone, 'uT');
  U['tone:uPur'] = gl.getUniformLocation(tone, 'uPur');
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const inst = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, inst);
  for (let i = 0; i < 4; i++) {
    gl.enableVertexAttribArray(1 + i);
    gl.vertexAttribPointer(1 + i, i < 3 ? 4 : 1, gl.FLOAT, false, FL * 4, i * 16);
    gl.vertexAttribDivisor(1 + i, 1);
  }
  const pvao = gl.createVertexArray();
  gl.bindVertexArray(pvao);
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const pinst = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, pinst);
  for (let i = 0; i < PL / 4; i++) {
    gl.enableVertexAttribArray(1 + i);
    gl.vertexAttribPointer(1 + i, i < 8 ? 4 : 2, gl.FLOAT, false, PL * 4, i * 16);
    gl.vertexAttribDivisor(1 + i, 1);
  }
  gl.bindVertexArray(null);
  const mvao = gl.createVertexArray();
  gl.bindVertexArray(mvao);
  const mbuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, mbuf);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 80, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 80, 12);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 80, 24);
  gl.enableVertexAttribArray(3);
  gl.vertexAttribPointer(3, 1, gl.FLOAT, false, 80, 28);
  gl.enableVertexAttribArray(4);
  gl.vertexAttribPointer(4, 3, gl.FLOAT, false, 80, 32);
  gl.enableVertexAttribArray(5);
  gl.vertexAttribPointer(5, 3, gl.FLOAT, false, 80, 44);
  gl.enableVertexAttribArray(6);
  gl.vertexAttribPointer(6, 3, gl.FLOAT, false, 80, 56);
  gl.enableVertexAttribArray(7);
  gl.vertexAttribPointer(7, 2, gl.FLOAT, false, 80, 68);
  const mtri = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mtri);
  gl.bindVertexArray(null);
  const fbo = gl.createFramebuffer();
  const depth = gl.createRenderbuffer();
  const tex: [WebGLTexture, WebGLTexture, WebGLTexture, WebGLTexture] = [
    gl.createTexture(),
    gl.createTexture(),
    gl.createTexture(),
    gl.createTexture(),
  ];
  const most = Math.min(
    ...(gl.getParameter(gl.MAX_VIEWPORT_DIMS) as Int32Array),
    gl.getParameter(gl.MAX_TEXTURE_SIZE) as number,
  );
  return {
    lens: [0, 0, 0, 0],
    air: null,
    gl,
    field,
    piece,
    project,
    ink,
    sky,
    tone,
    airvol,
    shadow,
    shadowFbo: gl.createFramebuffer() as WebGLFramebuffer,
    shade: [],
    shadeKey: [],
    shadeLand: [],
    rad: null,
    light,
    U,
    vao,
    inst,
    pvao,
    pinst,
    fbo,
    relief: gl.createTexture(),
    rfbo: gl.createFramebuffer(),
    tex,
    mesh,
    mvao,
    mbuf,
    mtri,
    depth,
    contour,
    surface,
    contourBuffer: null,
    msaa: null,
    fw: 0,
    fh: 0,
    most,
    buf: new Float32Array(FL * 256),
    counts: { pieces: 0, drops: 0 },
  };
}

/** The ink buffer grown to hold a scene of w × h CSS px; gives the scene's part of it, in texels. */
function fieldSize(G: Gl, w: number, h: number, dpr = 1): [number, number] | null {
  const fs = Math.min(fieldScale(w, h, dpr), G.most / w, G.most / h);
  const need: [number, number] = [Math.max(1, Math.ceil(w * fs)), Math.max(1, Math.ceil(h * fs))];
  const fw = grown(G.fw, need[0]);
  const fh = grown(G.fh, need[1]);
  if (fw === G.fw && fh === G.fh) return need;
  const { gl } = G;
  G.fw = fw;
  G.fh = fh;
  gl.bindFramebuffer(gl.FRAMEBUFFER, G.fbo);
  G.tex.forEach((t, i) => {
    gl.bindTexture(gl.TEXTURE_2D, t);
    // levels below the first, for the glow's softened ink (filled only for a glowing field, by generateMipmap)
    for (let l = 0; l <= GLOW_LEVELS; l++)
      gl.texImage2D(
        gl.TEXTURE_2D,
        l,
        gl.RGBA16F,
        Math.max(1, fw >> l),
        Math.max(1, fh >> l),
        0,
        gl.RGBA,
        gl.HALF_FLOAT,
        null,
      );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, GLOW_LEVELS);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0);
  });
  gl.bindFramebuffer(gl.FRAMEBUFFER, G.rfbo);
  gl.bindTexture(gl.TEXTURE_2D, G.relief);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, fw, fh, 0, gl.RGBA, gl.HALF_FLOAT, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, G.relief, 0);
  gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
  gl.bindFramebuffer(gl.FRAMEBUFFER, G.fbo);
  gl.bindRenderbuffer(gl.RENDERBUFFER, G.depth);
  gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, fw, fh);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, G.depth);
  gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1, gl.COLOR_ATTACHMENT2, gl.COLOR_ATTACHMENT3]);
  const ready = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return ready ? need : null;
}

function upload(G: Gl, n: number, fill: (b: Float32Array, i: number) => void, per = FL, into = G.inst): void {
  if (G.buf.length < n * per) G.buf = new Float32Array(n * per * 2);
  for (let i = 0; i < n; i++) fill(G.buf, i * per);
  const { gl } = G;
  gl.bindBuffer(gl.ARRAY_BUFFER, into);
  gl.bufferData(gl.ARRAY_BUFFER, G.buf.subarray(0, n * per), gl.STREAM_DRAW);
}

/** Upload floats already packed. */
function uploadData(G: Gl, data: Float32Array, into: WebGLBuffer): void {
  const { gl } = G;
  gl.bindBuffer(gl.ARRAY_BUFFER, into);
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STREAM_DRAW);
}

/** Pack n records of `per` floats, each written by fill, into a new array. */
function packFloats(n: number, per: number, fill: (b: Float32Array, i: number) => void): Float32Array {
  const b = new Float32Array(n * per);
  for (let i = 0; i < n; i++) fill(b, i * per);
  return b;
}

/**
 * What a field's drops come to for the renderer (their strips, packed instances, the extent they cover): the same drops (the
 * same array, as the scene keeps it while the camera and the thing's own time have not moved) are not made again for a frame
 * that only changes the light.
 */
interface Kept {
  drops: readonly PageDrop[];
  hard: boolean;
  ext: [number, number, number, number] | null;
  pieces: Piece[];
  lone: number[];
  cuts: Float32Array | null;
  pdata: Float32Array | null;
  ldata: Float32Array | null;
  relief: boolean;
}
const keptDrops = new WeakMap<object, Kept>();
/** The extent of the drops with no margin; a margin widens it. */
const dropExtents = new WeakMap<readonly PageDrop[], [number, number, number, number] | null>();
function dropsExtent(drops: readonly PageDrop[]): [number, number, number, number] | null {
  if (dropExtents.has(drops)) return dropExtents.get(drops) ?? null;
  const e = dropsExtentOf(drops);
  dropExtents.set(drops, e);
  return e;
}
function dropsExtentOf(drops: readonly PageDrop[]): [number, number, number, number] | null {
  let x0 = Number.POSITIVE_INFINITY;
  let y0 = Number.POSITIVE_INFINITY;
  let x1 = Number.NEGATIVE_INFINITY;
  let y1 = Number.NEGATIVE_INFINITY;
  for (const d of drops) {
    const r = Math.sqrt(d.mass) * 2.2;
    x0 = Math.min(x0, d.x - r);
    y0 = Math.min(y0, d.y - r);
    x1 = Math.max(x1, d.x + r);
    y1 = Math.max(y1, d.y + r);
  }
  return x0 <= x1 ? [x0, y0, x1, y1] : null;
}
const meshExtents = new WeakMap<Float32Array, [number, number, number, number] | null>();
function meshExtent(P: Float32Array): [number, number, number, number] | null {
  if (meshExtents.has(P)) return meshExtents.get(P) ?? null;
  let x0 = Number.POSITIVE_INFINITY;
  let y0 = Number.POSITIVE_INFINITY;
  let x1 = Number.NEGATIVE_INFINITY;
  let y1 = Number.NEGATIVE_INFINITY;
  for (let i = 0; i + 2 < P.length; i += 3) {
    const x = P[i] ?? 0;
    const y = P[i + 1] ?? 0;
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  }
  const e: [number, number, number, number] | null = x0 <= x1 ? [x0, y0, x1, y1] : null;
  meshExtents.set(P, e);
  return e;
}

/** The box round a field's ink, its glow and shadow, in CSS px, or null when it is empty. */
function boxOf(f: Pick<Field, 'mesh' | 'drops'>, margin: number): [number, number, number, number] | null {
  const m = f.mesh?.pos ? meshExtent(f.mesh.pos) : null;
  const d = f.drops.length ? dropsExtent(f.drops) : null;
  return unionBox(m, d, margin);
}
function unionBox(
  m: readonly number[] | null,
  d: readonly number[] | null,
  margin: number,
): [number, number, number, number] | null {
  if (!m && !d) return null;
  const x0 = Math.min(m ? (m[0] as number) : Infinity, d ? (d[0] as number) : Infinity) - margin;
  const y0 = Math.min(m ? (m[1] as number) : Infinity, d ? (d[1] as number) : Infinity) - margin;
  const x1 = Math.max(m ? (m[2] as number) : -Infinity, d ? (d[2] as number) : -Infinity) + margin;
  const y1 = Math.max(m ? (m[3] as number) : -Infinity, d ? (d[3] as number) : -Infinity) + margin;
  return x0 < x1 ? [x0, y0, x1, y1] : null;
}

/** What the GPU holds of a field's world drops (resident.ts): static buffers of source pieces and drops, made again only when the drops (shape or colour) or the edge's hardness change. */
interface Held extends Resident {
  gl: WebGL2RenderingContext;
  drops: readonly PageDrop[];
  hard: boolean;
  pbuf: WebGLBuffer | null;
  lbuf: WebGLBuffer | null;
  pvao: WebGLVertexArrayObject | null;
  lvao: WebGLVertexArrayObject | null;
}
const held = new WeakMap<object, Held>();
function attribs(
  gl: WebGL2RenderingContext,
  buf: WebGLBuffer | null,
  n: number,
  per: number,
): WebGLVertexArrayObject | null {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  for (let i = 0; i < n; i++) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, 4, gl.FLOAT, false, per * 4, i * 16);
  }
  gl.bindVertexArray(null);
  return vao;
}
function residentFor(G: Gl, w: WorldDrops, hard: boolean): Held {
  const { gl } = G;
  let h = held.get(w.drops);
  if (h && h.gl === gl && h.hard === hard) return h;
  if (h) {
    gl.deleteBuffer(h.pbuf);
    gl.deleteBuffer(h.lbuf);
    gl.deleteVertexArray(h.pvao);
    gl.deleteVertexArray(h.lvao);
  }
  const r = residentOf(w.drops, hard);
  const pbuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, pbuf);
  gl.bufferData(gl.ARRAY_BUFFER, r.pieces, gl.STATIC_DRAW);
  const lbuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, lbuf);
  gl.bufferData(gl.ARRAY_BUFFER, r.lone, gl.STATIC_DRAW);
  h = {
    ...r,
    gl,
    drops: w.drops,
    hard,
    pbuf,
    lbuf,
    pvao: attribs(gl, pbuf, 14, SRC_PIECE),
    lvao: attribs(gl, lbuf, 6, SRC_DROP),
  };
  held.set(w.drops, h);
  return h;
}
/** The box round a world field's ink, glow and shadow on the page (the whole canvas when a corner of its world box is not ahead of the camera). */
function worldBoxOf(
  r: Resident,
  view: View,
  margin: number,
  w: number,
  h: number,
): [number, number, number, number] | null {
  if (!r.np && !r.nl) return null;
  const b = pageBoxOf(r, view);
  return b ? [b[0] - margin, b[1] - margin, b[2] + margin, b[3] + margin] : [0, 0, w, h];
}
let reachKept: Float32Array | null = null;
const NO_WIND = new Float32Array(WIND_FLOATS);
/** The world's drops put on the page by the vertex shaders, into the instance buffers the field's shaders read (transform feedback): the view's uniforms are all that changes. */
function projectResident(G: Gl, r: Held, view: Float32Array, hard: boolean, wind: Float32Array): void {
  const { gl, U } = G;
  reachKept ??= reachTable();
  gl.enable(gl.RASTERIZER_DISCARD);
  gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, G.project.tf);
  const pass = (
    prog: WebGLProgram,
    k: 'jp' | 'jd',
    vao: WebGLVertexArrayObject | null,
    into: WebGLBuffer,
    n: number,
    per: number,
  ): void => {
    if (!n) return;
    gl.useProgram(prog);
    gl.uniform4fv(U[`${k}View`] ?? null, view);
    gl.uniform4fv(U[`${k}Wind`] ?? null, wind);
    gl.uniform1f(U[`${k}Hard`] ?? null, hard ? 1 : 0);
    gl.uniform1fv(U[`${k}Reach`] ?? null, reachKept as Float32Array);
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER, into);
    gl.bufferData(gl.TRANSFORM_FEEDBACK_BUFFER, n * per * 4, gl.STREAM_COPY);
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, into);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    gl.beginTransformFeedback(gl.POINTS);
    gl.drawArrays(gl.POINTS, 0, n);
    gl.endTransformFeedback();
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null);
    gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER, null);
  };
  pass(G.project.piece, 'jp', r.pvao, G.pinst, r.np, OUT_PIECE);
  pass(G.project.drop, 'jd', r.lvao, G.inst, r.nl, OUT_DROP);
  gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null);
  gl.bindVertexArray(G.vao);
  gl.disable(gl.RASTERIZER_DISCARD);
}

function contourOf(mesh: FieldMesh) {
  const bounds = boxOf({ mesh, drops: [] }, 0);
  if (!bounds) return null;
  const [x0, y0, x1, y1] = bounds;
  const span = Math.min(x1 - x0, y1 - y0);
  const release = Math.max(0, Math.min(1, mesh.release ?? 0));
  return {
    bounds,
    width: Math.max(2, Math.min(6, span * 0.06)),
    retreat: span * release * (0.08 + 0.42 * release * release),
  };
}

/** One scene of w × h CSS px, drawn into the lower-left W × H device px of the one context. */
function drawGl(
  G: Gl,
  [fw, fh]: readonly [number, number],
  items: readonly Item[],
  w: number,
  h: number,
  W: number,
  H: number,
  p: Colours,
  night: boolean,
  key: KeyLight | null,
  ambient: number,
  thicknessView: boolean,
  lens: readonly [number, number, number, number],
  air: AirView | null,
  ambientColour: Rgb | null,
): void {
  const { gl } = G;
  G.counts = { pieces: 0, drops: 0 };
  G.air = air;
  const eyeSky =
    !!air &&
    lens[0] > 0 &&
    Math.hypot(air.at[0] - air.eye.at[0], air.at[1] - air.eye.at[1], air.at[2] - air.eye.at[2]) < 0.01;
  if (air && lens[0] > 0) buildAir(G, air, !!(air.radiance && eyeSky));
  const rad = air?.radiance && eyeSky ? radianceOf(G, W, H) : null;
  const target = rad?.fbo ?? null;
  gl.bindFramebuffer(gl.FRAMEBUFFER, target);
  gl.viewport(0, 0, W, H);
  gl.enable(gl.SCISSOR_TEST);
  gl.scissor(0, 0, W, H);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.disable(gl.SCISSOR_TEST);
  gl.enable(gl.BLEND);
  gl.bindVertexArray(G.vao);
  const lights = items.flatMap((it) => ('light' in it ? [it.light] : []));
  const farthest = Math.min(...items.flatMap((it) => ('field' in it ? [it.field.depth - it.field.lift] : [])));
  // a key light may bring its own colour (moonlight is cool and dim): it tints the matter, and its hue at full strength is the
  // colour of the light that glows and shines
  const kc = key?.colour ?? [1, 1, 1];
  const kmax = Math.max(kc[0], kc[1], kc[2], 1e-3);
  const light: Rgb = key?.colour
    ? [kc[0] / kmax, kc[1] / kmax, kc[2] / kmax]
    : [p.light[0] / 255, p.light[1] / 255, p.light[2] / 255];
  const [right, up, front] = key?.direction ?? [0, 0, 0];
  const length = Math.hypot(right, up, front);
  const strength = length > 0 ? Math.min(1, Math.max(0, key?.strength ?? 1)) : 0;
  const direction = [right / (length || 1), up / (length || 1), front / (length || 1), strength];
  // the stars (beyond the air) are drawn last, as light added only where the sky shows: land drawn before them covers them, whatever its alpha
  const beyond = (it: Item): boolean => 'field' in it && it.field.depth <= -3;
  for (const it of [...items.filter((x) => !beyond(x)), ...items.filter(beyond)]) {
    if ('light' in it) {
      const l = it.light;
      const c = l.sign < 0 ? p.shade : p.light;
      const a = (l.sign < 0 ? p.shadeA : p.lightA) * l.strength;
      if (a <= 0.002 || l.radius <= 0) continue;
      gl.useProgram(G.light);
      gl.uniform2f(G.U['lRes'] ?? null, w, h);
      gl.uniform1f(
        G.U['lRadL'] ?? null,
        rad && air?.radiance ? (air.radiance.light / Math.PI) * air.radiance.exposure : 0,
      );
      gl.uniform3f(G.U['lGround'] ?? null, p.ground[0] / 255, p.ground[1] / 255, p.ground[2] / 255);
      upload(G, 1, (b, o) => {
        b.set(
          [
            l.x,
            l.y,
            (l.radius / CUT) ** 2,
            0,
            c[0] / 255,
            c[1] / 255,
            c[2] / 255,
            l.sign > 0 && p.add ? 1 : 0,
            a,
            0,
            0,
            0,
          ],
          o,
        );
      });
      // a light falls only on matter: where the canvas is still clear (no ink there) it lights nothing, so there is no patch or
      // haze of light on empty ground; where ink is, it adds (Night) or lies over (Day) as before
      const over = p.add && l.sign > 0 ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA;
      gl.blendFuncSeparate(gl.DST_ALPHA, over, gl.DST_ALPHA, over);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 1);
      continue;
    }
    const f = it.field;
    // (a glow lights the ground farther out than a shadow falls)
    const margin = f.drawn.glow > 0 ? 128 : 48; // the glow fades out smoothly to about 100 px past the ink
    const hard = f.drawn.merge < 1;
    const resident = f.world ? residentFor(G, f.world, hard) : null;
    const box = resident && f.world ? worldBoxOf(resident, f.world.view, margin, w, h) : boxOf(f, margin);
    if (!box || !(f.drops.length || f.mesh || resident?.np || resident?.nl)) continue;
    // 1. the field, summed into the ink buffer (only over this field's box)
    gl.bindFramebuffer(gl.FRAMEBUFFER, G.fbo);
    // nothing of the last field is wanted: a tiled GPU need not reload it (only the cleared box below is read)
    gl.invalidateFramebuffer(gl.FRAMEBUFFER, [
      gl.COLOR_ATTACHMENT0,
      gl.COLOR_ATTACHMENT1,
      gl.COLOR_ATTACHMENT2,
      gl.COLOR_ATTACHMENT3,
      gl.DEPTH_ATTACHMENT,
    ]);
    gl.viewport(0, 0, fw, fh);
    gl.enable(gl.SCISSOR_TEST);
    const kx = fw / w;
    const ky = fh / h;
    // cleared wider than the inking pass reads (its slope, edge and shadow taps reach past its box), so no texel from an
    // earlier frame is read
    const m = 100;
    const scissor = [
      Math.floor((box[0] - m) * kx),
      Math.floor((h - box[3] - m) * ky),
      Math.ceil((box[2] - box[0] + 2 * m) * kx) + 2,
      Math.ceil((box[3] - box[1] + 2 * m) * ky) + 2,
    ] as const;
    gl.scissor(...scissor);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    // the relief layer, cleared to 'far from any stroke' over the same texels
    gl.bindFramebuffer(gl.FRAMEBUFFER, G.rfbo);
    gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.COLOR_ATTACHMENT0]);
    gl.clearColor(99, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.clearColor(0, 0, 0, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, G.fbo);
    const fluid = f.mesh && ((f.mesh.release ?? 0) > 0 || f.drops.length > 0);
    if (f.mesh) {
      if (fluid) {
        drawMeshField(G, f.mesh, w, h, fw, fh);
        gl.scissor(...scissor);
      } else drawMeshResolved(G, f.mesh, w, h, scissor);
    }
    gl.blendFunc(gl.ONE, gl.ONE);
    // the mesh path: each close run of drops as its strip's pieces; the rest as drops
    // a hard edge follows each stroke as one run, and needs its exact half-width (drops.ts) and the cuts between its
    // pieces; ink that merges fully does not
    let K = keptDrops.get(f.key);
    if (resident) K = undefined;
    else if (!K || K.drops !== f.drops || K.hard !== hard) {
      const { pieces, lone } = keptStrips(f.key, f.drops, hard);
      K = {
        drops: f.drops,
        hard,
        ext: null,
        pieces,
        lone,
        cuts: hard ? cutsOf(pieces) : null,
        pdata: null,
        ldata: null,
        relief: f.drops.some((d) => d.section === 2),
      };
      keptDrops.set(f.key, K);
    }
    if (resident && f.world) projectResident(G, resident, f.world.uniforms, hard, f.world.wind ?? NO_WIND);
    const { pieces, lone, cuts } = K ?? { pieces: [] as Piece[], lone: [] as number[], cuts: null };
    const np = resident ? resident.np : pieces.length;
    const nl = resident ? resident.nl : lone.length;
    G.counts.pieces += np;
    G.counts.drops += nl;
    if (np) {
      gl.useProgram(G.piece);
      gl.uniform2f(G.U['pRes'] ?? null, w, h);
      gl.uniform1f(G.U['pMerge'] ?? null, f.drawn.merge);
      if (K)
        K.pdata ??= packFloats(pieces.length, PL, (b, o) => {
          const pc = pieces[o / PL] as Piece;
          const a = f.drops[pc.i] as PageDrop;
          const c = f.drops[pc.j] as PageDrop;
          b.set(
            [
              pc.ax,
              pc.ay,
              pc.bx,
              pc.by,
              pc.ma,
              pc.mb,
              pc.na,
              pc.nb,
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
              hard ? halfWidthOf(STROKE_SPACING * pc.ma) : 0,
              c.warmth,
              c.bright,
              c.halo,
              // a run's end piece says so by its far half-width's sign
              hard ? (pc.i === pc.j ? -1 : 1) * halfWidthOf(STROKE_SPACING * pc.mb) : 0,
              ...(cuts ? cuts.subarray((o / PL) * 4, (o / PL) * 4 + 4) : [0, 0, 0, 0]),
              pc.sa,
              pc.sb,
              a.back ? 1 : 0,
              c.back ? 1 : 0,
              a.section ?? 0,
              c.section ?? 0,
              0,
              0,
            ],
            o,
          );
        });
      if (K?.pdata) uploadData(G, K.pdata, G.pinst);
      gl.bindVertexArray(G.pvao);
      gl.uniform1f(G.U['pRelief'] ?? null, 0);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, np);
      if (K ? K.relief : resident?.relief) {
        // raised strokes: the relief layer only, the nearest stroke kept (min blending)
        gl.bindFramebuffer(gl.FRAMEBUFFER, G.rfbo);
        gl.blendEquation(gl.MIN);
        gl.uniform1f(G.U['pRelief'] ?? null, 1);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, np);
        gl.uniform1f(G.U['pRelief'] ?? null, 0);
        gl.blendEquation(gl.FUNC_ADD);
        gl.bindFramebuffer(gl.FRAMEBUFFER, G.fbo);
      }
      gl.bindVertexArray(G.vao);
    }
    gl.useProgram(G.field);
    gl.uniform2f(G.U['fRes'] ?? null, w, h);
    gl.uniform1f(G.U['fMerge'] ?? null, f.drawn.merge);
    if (K)
      K.ldata ??= packFloats(lone.length, FL, (b, o) => {
        const d = f.drops[lone[o / FL] ?? -1];
        if (d)
          b.set(
            [
              d.x,
              d.y,
              d.mass,
              d.back ? 1 : 0,
              d.rgb[0] / 255,
              d.rgb[1] / 255,
              d.rgb[2] / 255,
              d.weight,
              d.warmth,
              d.bright,
              d.halo,
              hard ? halfWidthOf(Math.sqrt(d.mass)) : 0,
              d.section ?? 0,
              0,
              0,
              0,
            ],
            o,
          );
      });
    if (K?.ldata) uploadData(G, K.ldata, G.inst);
    if (nl) gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, nl);
    if (f.drawn.glow > 0) {
      gl.bindTexture(gl.TEXTURE_2D, G.tex[0]);
      gl.generateMipmap(gl.TEXTURE_2D);
    }
    // 2. inked and lit, over what is already drawn
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.viewport(0, 0, W, H);
    const k = W / w;
    gl.scissor(
      Math.floor(box[0] * k),
      Math.floor((h - box[3]) * k),
      Math.ceil((box[2] - box[0]) * k) + 2,
      Math.ceil((box[3] - box[1]) * k) + 2,
    );
    gl.useProgram(G.ink);
    const U = G.U;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, G.tex[0]);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, G.tex[1]);
    gl.uniform1i(U['uF0'] ?? null, 0);
    gl.uniform1i(U['uF1'] ?? null, 1);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, G.tex[2]);
    gl.uniform1i(U['uF2'] ?? null, 2);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, G.tex[3]);
    gl.uniform1i(U['uF3'] ?? null, 3);
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, G.relief);
    gl.uniform1i(U['uRel'] ?? null, 4);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform2f(U['uRes'] ?? null, w, h);
    gl.uniform2f(U['uTexel'] ?? null, 1 / G.fw, 1 / G.fh);
    gl.uniform2f(U['uSpan'] ?? null, fw / G.fw, fh / G.fh);
    gl.uniform1f(U['uDepth'] ?? null, f.depth);
    gl.uniform1f(U['uFade'] ?? null, air ? 0 : f.fade);
    gl.uniform1f(U['uAZ'] ?? null, MESH_Z0);
    gl.uniform1f(U['uBeyond'] ?? null, f.depth <= -3 ? 1 : 0);
    if (air) {
      setAir(gl, U, '', air, lens[0]);
      for (const i of [0, 1]) {
        gl.activeTexture(gl.TEXTURE13 + i); // the ridges' baked shadow, the sun's and the moon's (buildAir bakes them)
        gl.bindTexture(gl.TEXTURE_2D, G.shade[i] ?? null);
        gl.uniform1i(U[i ? 'uShM' : 'uShX'] ?? null, 13 + i);
      }
      gl.activeTexture(gl.TEXTURE0);
    } else {
      gl.uniform4f(U['uAP'] ?? null, 0, 0, 0, 0);
      const home = DEFAULT_EYE.up; // no air, no camera: the eye's up in the screen's own axes
      gl.uniform3f(U['uEyeUp'] ?? null, home[0], home[1], home[2]);
      gl.uniform3f(U['uCr'] ?? null, 1, 0, 0);
      gl.uniform3f(U['uCu'] ?? null, 0, 1, 0);
      gl.uniform3f(U['uCo'] ?? null, 0, 0, 1);
      // a sampler3D left at its default unit 0 shares it with a sampler2D, which Chrome rejects (INVALID_OPERATION on every draw)
      gl.uniform1i(U['uAV'] ?? null, 5);
      gl.uniform1i(U['uAVT'] ?? null, 6);
    }
    gl.uniform1f(U['uSoft'] ?? null, f.soft);
    gl.uniform1f(U['uNight'] ?? null, night ? 1 : 0);
    gl.uniform1f(U['uAmb'] ?? null, ambient);
    gl.uniform1f(U['uShape'] ?? null, study.shape);
    gl.uniform1f(U['uView'] ?? null, thicknessView ? 1 : 0);
    G.lens = lens;
    gl.uniform4f(U['uLens'] ?? null, lens[0], lens[1], lens[2], lens[3]);
    gl.uniform3f(U['uHorizon'] ?? null, p.ground[0] / 255, p.ground[1] / 255, p.ground[2] / 255);
    gl.uniform3f(U['uEdgeInk'] ?? null, f.ink[0] / 255, f.ink[1] / 255, f.ink[2] / 255);
    gl.uniform3f(U['uLight'] ?? null, light[0], light[1], light[2]);
    gl.uniform3f(U['uKeyC'] ?? null, kc[0], kc[1], kc[2]);
    const dome = ambientColour ?? [kc[0] / kmax, kc[1] / kmax, kc[2] / kmax]; // no colour of its own: the key's tints it too
    gl.uniform4f(U['uAC'] ?? null, dome[0], dome[1], dome[2], ambientColour ? 1 : 0);
    gl.uniform1f(U['uLightA'] ?? null, p.lightA);
    gl.uniform4f(U['uDrawn'] ?? null, f.drawn.opacity, f.drawn.translucency, f.drawn.glow, f.coloured ? 1 : 0);
    const bd = f.back ?? f.drawn;
    gl.uniform4f(U['uDrawnB'] ?? null, bd.opacity, bd.translucency, bd.glow, f.coloured ? 1 : 0);
    gl.uniform3f(U['uMat'] ?? null, f.drawn.sheen, 0, f.number);
    const terms = termsOf(f.drawn).slice(0, 4);
    const rb = boxOf(f, 0) ?? [0, 0, 1, 1];
    gl.uniform4f(U['uBox'] ?? null, rb[0], rb[1], rb[2] - rb[0], rb[3] - rb[1]);
    gl.uniform1i(U['uPN'] ?? null, terms.length);
    const SRC = { noise: 0, along: 1, edge: 2, rest: 3, up: 4 };
    const pack = (row: (t: (typeof terms)[number]) => number[]): number[] =>
      [...terms.flatMap(row), ...new Array(16).fill(0)].slice(0, 16);
    gl.uniform4fv(
      U['uPatA[0]'] ?? U['uPatA'] ?? null,
      pack((t) => [SRC[t.source], t.curve === 'band' ? 0 : 1, t.at, t.width]),
    );
    gl.uniform4fv(
      U['uPatB[0]'] ?? U['uPatB'] ?? null,
      pack((t) => [t.period ?? 0, t.axis === 'colour' ? 0 : 1, t.amount, t.toward ? 1 : 0]),
    );
    gl.uniform4fv(
      U['uPatC[0]'] ?? U['uPatC'] ?? null,
      pack((t) => [(t.toward?.[0] ?? 0) / 255, (t.toward?.[1] ?? 0) / 255, (t.toward?.[2] ?? 0) / 255, 0]),
    );
    gl.uniform2f(U['uLine'] ?? null, f.drawn.outline, f.coloured ? 1 : 0);
    gl.uniform1f(U['uHard'] ?? null, 1 - f.drawn.merge);
    gl.uniform1f(U['uRaster'] ?? null, f.mesh && !fluid ? 1 : 0);
    gl.uniform4fv(U['uKey'] ?? null, direction);
    // the occlusion pass reads it whenever it runs (a key light, or an ambient or lights), so it is always set
    const scale = Math.max(10, Math.min(h, box[3] - box[1] - 2 * margin)) / 1.75;
    gl.uniform3f(U['uSurface'] ?? null, 0.012 * scale, Math.min(22, Math.max(3, 0.03 * scale)), scale);
    const tn = f.drawn.tint;
    gl.uniform4f(U['uTint'] ?? null, (tn?.[0] ?? 0) / 255, (tn?.[1] ?? 0) / 255, (tn?.[2] ?? 0) / 255, tn ? 1 : 0);
    const reach = lightsFor(lights, box);
    const L = new Float32Array(LIGHTS * 4);
    const Ls = new Float32Array(LIGHTS * 2);
    reach.forEach((l, i) => {
      L.set([l.x, l.y, l.depth, l.radius], i * 4);
      Ls.set([l.strength, l.sign], i * 2);
    });
    gl.uniform1i(U['uN'] ?? null, reach.length);
    gl.uniform4fv(U['uL'] ?? null, L);
    gl.uniform2fv(U['uLs'] ?? null, Ls);
    const sh = shadowOf(reach, f, box, f.depth - farthest + GROUND_GAP);
    // the shadow at a point is the ink a shift back toward the light: sample there (the texture's v runs up the page)
    gl.uniform4f(U['uShadow'] ?? null, (-sh[0] * fw) / w, (sh[1] * fh) / h, sh[2], sh[3] * (fw / w / 0.5));
    gl.useProgram(G.ink);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.viewport(0, 0, W, H);
    gl.enable(gl.BLEND);
    // a star is light added only where the sky shows (what land has drawn already covers it)
    if (f.depth <= -3 && rad) gl.blendFunc(gl.ONE_MINUS_DST_ALPHA, gl.ONE);
    else gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.SCISSOR_TEST);
  }
  if (
    air &&
    lens[0] > 0 &&
    Math.hypot(air.at[0] - air.eye.at[0], air.at[1] - air.eye.at[1], air.at[2] - air.eye.at[2]) < 0.01
  ) {
    // the air's own light, under everything drawn: it fills what is still clear
    gl.useProgram(G.sky);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.viewport(0, 0, W, H);
    gl.disable(gl.SCISSOR_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE_MINUS_DST_ALPHA, gl.ONE);
    gl.uniform2f(G.U['sky:uRes'] ?? null, w, h);
    gl.uniform4f(G.U['sky:uLens'] ?? null, lens[0], lens[1], lens[2], lens[3]);
    setAir(gl, G.U, 'sky:', air, lens[0]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  if (rad && air?.radiance) {
    // the one tone pass: the radiance buffer to the screen
    gl.useProgram(G.tone);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, W, H);
    gl.disable(gl.SCISSOR_TEST);
    gl.disable(gl.BLEND);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, rad.tex);
    gl.uniform1i(G.U['tone:uT'] ?? null, 0);
    gl.uniform1f(G.U['tone:uPur'] ?? null, air.radiance.night);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.BLEND);
  }
  gl.bindVertexArray(null);
}

/** the radiance buffer: half-float, premultiplied, the canvas's size (made again when the canvas changes) */
function radianceOf(G: Gl, W: number, H: number): NonNullable<Gl['rad']> {
  const { gl } = G;
  if (G.rad && G.rad.w === W && G.rad.h === H) return G.rad;
  if (G.rad) {
    gl.deleteTexture(G.rad.tex);
    gl.deleteFramebuffer(G.rad.fbo);
  }
  const tex = gl.createTexture();
  const fbo = gl.createFramebuffer();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, W, H, 0, gl.RGBA, gl.HALF_FLOAT, null);
  formats['radiance'] = 'RGBA16F / HALF_FLOAT, NEAREST, NEAREST';
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  G.rad = { tex, fbo, w: W, h: H };
  return G.rad;
}

/** the moon's albedo map as a texture, on a unit of its own (11): a grey pixel until the image has loaded */
const MOON_TEX = new WeakMap<WebGL2RenderingContext, { tex: WebGLTexture; loaded: boolean }>();
function moonMap(gl: WebGL2RenderingContext, where: WebGLUniformLocation | null): void {
  let m = MOON_TEX.get(gl);
  if (!m) {
    const tex = gl.createTexture() as WebGLTexture;
    m = { tex, loaded: false };
    MOON_TEX.set(gl, m);
    gl.activeTexture(gl.TEXTURE11);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([150, 150, 150, 255]));
    for (const [k, v] of [
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
      [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.REPEAT],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    ] as const)
      gl.texParameteri(gl.TEXTURE_2D, k, v);
  }
  if (!m.loaded) {
    const img = moonMapReady();
    if (img) {
      gl.activeTexture(gl.TEXTURE11);
      gl.bindTexture(gl.TEXTURE_2D, m.tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      m.loaded = true;
    } else void loadMoonMap();
  }
  gl.activeTexture(gl.TEXTURE11);
  gl.bindTexture(gl.TEXTURE_2D, m.tex);
  gl.uniform1i(where, 11);
  gl.activeTexture(gl.TEXTURE0);
}
function setAir(
  gl: WebGL2RenderingContext,
  U: Record<string, WebGLUniformLocation | null>,
  prefix: string,
  a: AirView,
  focal: number,
): void {
  const at = (n: string) => U[`${prefix}${n}`] ?? null;
  gl.uniform3f(at('uCam'), a.at[0], a.at[1], a.at[2]);
  gl.uniform3f(at('uEye'), a.eye.at[0], a.eye.at[1], a.eye.at[2]);
  gl.uniform3f(at('uEyeUp'), a.eye.up[0], a.eye.up[1], a.eye.up[2]);
  gl.uniform3f(at('uCr'), a.right[0], a.right[1], a.right[2]);
  gl.uniform3f(at('uCu'), a.up[0], a.up[1], a.up[2]);
  gl.uniform3f(at('uCo'), a.out[0], a.out[1], a.out[2]);
  gl.uniform3f(at('uSun'), a.sun[0], a.sun[1], a.sun[2]);
  const sunV: [number, number, number] = [a.sun[0], a.sun[1], a.sun[2]];
  const moon = a.moon?.dir ?? [-a.sun[0], -a.sun[1], -a.sun[2]];
  const drawn = drawnMoon(sunV, [moon[0], moon[1], moon[2]]);
  gl.uniform4f(at('uMoon'), moon[0], moon[1], moon[2], a.moon?.shine ?? 1);
  gl.uniform3f(at('uMoonD'), drawn[0], drawn[1], drawn[2]);
  const key = a.moon?.key ?? moon;
  gl.uniform3f(at('uMoonKey'), key[0], key[1], key[2]);
  const ring = ringLight();
  gl.uniform3f(at('uRing'), ring[0], ring[1], ring[2]);
  moonMap(gl, at('uMoonMap'));
  const eye = Math.hypot(a.at[0] - a.eye.at[0], a.at[1] - a.eye.at[1], a.at[2] - a.eye.at[2]) < 0.01;
  gl.uniform4f(at('uAP'), a.range, a.dust, a.strength, focal > 0 ? (eye ? 1 : 2) : 0);
  const v = AIR_VOL.get(gl);
  const rad = !!(a.radiance && eye && focal > 0);
  gl.uniform2f(at('uRad'), rad ? 1 : 0, a.radiance?.exposure ?? 1);
  gl.uniform1f(at('uE'), a.radiance?.light ?? 1);
  if (v) {
    [v.vol[0], v.vol[1]].forEach((t, i) => {
      gl.activeTexture(gl.TEXTURE5 + i);
      gl.bindTexture(gl.TEXTURE_3D, t);
    });
    v.sky.forEach((t, i) => {
      gl.activeTexture(gl.TEXTURE7 + i);
      gl.bindTexture(gl.TEXTURE_2D, t);
    });
    gl.activeTexture(gl.TEXTURE0);
  }
  gl.uniform1i(at('uAV'), 5);
  gl.uniform1i(at('uAVT'), 6);
  gl.uniform1i(at('uSK'), 7);
  gl.uniform1i(at('uSKT'), 8);
  gl.uniform1i(at('uSKS'), 9);
  setClouds(gl, at, a.clouds, a.sun);
  gl.uniform4f(at('uLP'), a.land?.extent ?? 1, a.land ? 1 : 0, 0, 0);
}

interface AirVol {
  key: string;
  vol: [WebGLTexture, WebGLTexture];
  sky: [WebGLTexture, WebGLTexture, WebGLTexture];
  fbo: WebGLFramebuffer;
}
const AIR_VOL = new WeakMap<WebGL2RenderingContext, AirVol>();
/**
 * The air in eye directions, built on the GPU when the light changes (the sun's height, the dust, the land), never for a turn: the
 * eye only turns, so the light along every direction at every distance is the same from frame to frame. One draw for each of the
 * distance slices and one for the sky, each texel the march (airMarch) along its direction to its distance; the ink and the sky
 * read it with one look. `rad` is the radiance buffer's air (the moon's light added), otherwise the sun's alone.
 */
function buildAir(G: Gl, a: AirView, rad: boolean): void {
  const { gl } = G;
  const key = `${rad}|${a.sun.join(',')}|${a.moon ? `${a.moon.dir.join(',')},${a.moon.shine}` : ''}|${a.dust}|${a.strength}|${a.land ? a.land.size : 0}|${a.eye.at}|${a.eye.up}`;
  let v = AIR_VOL.get(gl);
  if (v?.key === key && (!a.land || G.airLand === a.land)) return;
  G.airLand = a.land;
  gl.activeTexture(gl.TEXTURE10); // a texture made here binds on a unit the frame does not use
  const tex = (target: number, w: number, h: number, d: number): WebGLTexture => {
    const t = gl.createTexture() as WebGLTexture;
    gl.bindTexture(target, t);
    if (target === gl.TEXTURE_3D) gl.texImage3D(target, 0, gl.RGBA32F, w, h, d, 0, gl.RGBA, gl.FLOAT, null);
    else gl.texImage2D(target, 0, gl.RGBA32F, w, h, 0, gl.RGBA, gl.FLOAT, null);
    formats[target === gl.TEXTURE_3D ? 'air volume' : 'sky table'] = 'RGBA32F / FLOAT, NEAREST, NEAREST';
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    return t;
  };
  if (!v) {
    v = {
      key: '',
      vol: [tex(gl.TEXTURE_3D, AV_W, AV_H, AV_D), tex(gl.TEXTURE_3D, AV_W, AV_H, AV_D)],
      sky: [tex(gl.TEXTURE_2D, SK_W, SK_H, 0), tex(gl.TEXTURE_2D, SK_W, SK_H, 0), tex(gl.TEXTURE_2D, SK_W, SK_H, 0)],
      fbo: gl.createFramebuffer() as WebGLFramebuffer,
    };
    AIR_VOL.set(gl, v);
  }
  v.key = key;
  const tb = airTextures(gl, a.land);
  const p = G.airvol;
  const at = (n: string) => gl.getUniformLocation(p, n);
  gl.useProgram(p);
  gl.activeTexture(gl.TEXTURE5);
  gl.bindTexture(gl.TEXTURE_2D, tb.tr);
  gl.activeTexture(gl.TEXTURE6);
  gl.bindTexture(gl.TEXTURE_2D, tb.ms);
  gl.activeTexture(gl.TEXTURE7);
  gl.bindTexture(gl.TEXTURE_2D, tb.land);
  const shade = (dir: readonly [number, number, number], unit: number): void => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, G.shade[unit - 11] ?? null);
    if (!a.land) return;
    const k = `${dir.join(',')}|${a.land.size}`;
    if (G.shadeKey[unit - 11] === k && G.shadeLand[unit - 11] === a.land) return; // the light has not moved: the baked map stands
    G.shadeKey[unit - 11] = k;
    G.shadeLand[unit - 11] = a.land;
    const n = Math.min(a.land.size, SHADE_N);
    const t = G.shade[unit - 11] ?? (gl.createTexture() as WebGLTexture);
    G.shade[unit - 11] = t;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, n, n, 0, gl.RG, gl.HALF_FLOAT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    // the bake: one pass over the cells, the same march the shader did
    gl.bindFramebuffer(gl.FRAMEBUFFER, G.shadowFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
    gl.viewport(0, 0, n, n);
    gl.disable(gl.BLEND);
    gl.disable(gl.SCISSOR_TEST);
    gl.useProgram(G.shadow);
    gl.activeTexture(gl.TEXTURE7);
    gl.bindTexture(gl.TEXTURE_2D, tb.land);
    gl.uniform1i(gl.getUniformLocation(G.shadow, 'uLand'), 7);
    gl.uniform3f(gl.getUniformLocation(G.shadow, 'uDir'), dir[0], dir[1], dir[2]);
    gl.uniform1f(gl.getUniformLocation(G.shadow, 'uExt'), a.land.extent);
    gl.uniform1f(gl.getUniformLocation(G.shadow, 'uN'), n);
    gl.bindVertexArray(G.vao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.useProgram(p);
  };
  shade(a.sun, 11);
  shade(rad ? (a.moon?.dir ?? [-a.sun[0], -a.sun[1], -a.sun[2]]) : a.sun, 12);
  gl.activeTexture(gl.TEXTURE0);
  gl.uniform1i(at('uTr'), 5);
  gl.uniform1i(at('uMs'), 6);
  gl.uniform1i(at('uLand'), 7);
  gl.uniform1i(at('uShX'), 11);
  gl.uniform1i(at('uShM'), 12);
  gl.uniform3f(at('uSun'), a.sun[0], a.sun[1], a.sun[2]);
  const mdir = a.moon?.dir ?? [-a.sun[0], -a.sun[1], -a.sun[2]];
  gl.uniform4f(at('uMoon'), mdir[0], mdir[1], mdir[2], a.moon?.shine ?? 1);
  gl.uniform4f(at('uAP'), a.range, a.dust, a.strength, 1);
  gl.uniform3f(at('uEye'), a.eye.at[0], a.eye.at[1], a.eye.at[2]);
  gl.uniform3f(at('uEyeUp'), a.eye.up[0], a.eye.up[1], a.eye.up[2]);
  gl.uniform4f(at('uLP'), a.land?.extent ?? 1, a.land ? 1 : 0, 0, 0);
  gl.uniform2f(at('uRad'), rad ? 1 : 0, 1);
  const slice = at('uSlice');
  gl.bindFramebuffer(gl.FRAMEBUFFER, v.fbo);
  gl.disable(gl.BLEND);
  gl.disable(gl.SCISSOR_TEST);
  gl.bindVertexArray(G.vao);
  gl.viewport(0, 0, AV_W, AV_H);
  // The sky pass leaves a sky-sized texture on attachment 2; WebKit calls the frame buffer incomplete (sizes differ) even though
  // attachment 2 is not drawn, so the draws failed and the view went white. Detach it.
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT2, gl.TEXTURE_2D, null, 0);
  gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1, gl.NONE]);
  for (let i = 0; i < AV_D; i++) {
    const dist = i === 0 ? 1e-4 : AV_D0 * (Math.exp((AV_L * i) / (AV_D - 1)) - 1);
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, v.vol[0], 0, i);
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, v.vol[1], 0, i);
    gl.uniform4f(slice, dist, rad ? 1 : 0, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  gl.viewport(0, 0, SK_W, SK_H);
  for (const [i, t] of v.sky.entries())
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0);
  gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1, gl.COLOR_ATTACHMENT2]);
  gl.uniform4f(slice, -1, rad ? 1 : 0, 0, 0);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
}

interface AirTex {
  tr: WebGLTexture | null;
  ms: WebGLTexture | null;
  land: WebGLTexture | null;
  kept?: LandHeights;
}
const AIR_TEX = new WeakMap<WebGL2RenderingContext, AirTex>();
/** the transmittance and multiple-scattering tables, built once per context, and the land's heights as the scene gives them */
function airTextures(gl: WebGL2RenderingContext, land: LandHeights | undefined): AirTex {
  let t = AIR_TEX.get(gl);
  const makeTex = (internal: number, format: number, w: number, h: number, data: Float32Array): WebGLTexture | null => {
    const tx = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tx);
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, gl.FLOAT, data);
    formats[w === TR_W ? 'transmittance' : w === MS_W ? 'multiple scattering' : 'land heights (irradiance table)'] =
      `${internal === gl.RGBA16F ? 'RGBA16F' : 'R16F'} / uploaded as FLOAT, LINEAR, LINEAR`;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tx;
  };
  if (!t) {
    const tb = airTables();
    t = {
      tr: makeTex(gl.RGBA16F, gl.RGBA, TR_W, TR_H, tb.tr),
      ms: makeTex(gl.RGBA16F, gl.RGBA, MS_W, MS_H, tb.ms),
      land: makeTex(gl.R16F, gl.RED, 1, 1, new Float32Array(1)),
    };
    AIR_TEX.set(gl, t);
  }
  if (land && t.kept !== land) {
    t.kept = land;
    gl.deleteTexture(t.land);
    t.land = makeTex(
      gl.R16F,
      gl.RED,
      land.size,
      land.size,
      land.data.map((v) => v / 1000),
    );
  }
  return t;
}

/** Write the mesh's distance from the contour back as ink, before drops add their own shares. */
function drawMeshField(G: Gl, m: FieldMesh, w: number, h: number, fw: number, fh: number): void {
  const { gl, U } = G;
  const profile = contourOf(m);
  if (!profile) return;
  const { bounds, width, retreat } = profile;
  const [x0, y0, x1, y1] = bounds;
  const sx = fw / w;
  const sy = fh / h;
  const pad = width + 4;
  const left = Math.max(0, Math.floor((x0 - pad) * sx));
  const bottom = Math.max(0, Math.floor((h - y1 - pad) * sy));
  const right = Math.min(fw, Math.ceil((x1 + pad) * sx));
  const top = Math.min(fh, Math.ceil((h - y0 + pad) * sy));
  if (left >= right || bottom >= top) return;
  gl.scissor(left, bottom, right - left, top - bottom);
  G.contourBuffer ??= {
    raw: gl.createTexture(),
    targets: [gl.createTexture(), gl.createTexture()],
    fbo: gl.createFramebuffer(),
    w: 0,
    h: 0,
  };
  const c = G.contourBuffer;
  gl.activeTexture(gl.TEXTURE0);
  if (c.w !== G.fw || c.h !== G.fh) {
    c.w = G.fw;
    c.h = G.fh;
    for (const tex of [c.raw, ...c.targets]) {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, c.w, c.h, 0, gl.RGBA, gl.HALF_FLOAT, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    }
  }
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT3, gl.TEXTURE_2D, c.raw, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  drawMesh(G, m, w, h);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT3, gl.TEXTURE_2D, G.tex[3], 0);

  gl.disable(gl.BLEND);
  gl.bindFramebuffer(gl.FRAMEBUFFER, c.fbo);
  gl.useProgram(G.contour);
  gl.uniform4i(U['contour:uBox'] ?? null, left, bottom, right, top);
  gl.uniform1i(U['contour:uSource'] ?? null, 0);
  let a = c.targets[0];
  let b = c.targets[1];
  const jump = (from: WebGLTexture, to: WebGLTexture, step: number): void => {
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, to, 0);
    gl.bindTexture(gl.TEXTURE_2D, from);
    gl.uniform1i(U['contour:uStep'] ?? null, step);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  jump(c.raw, a, 0);
  const reach = (retreat + width) * Math.max(sx, sy) + 2;
  for (let step = 2 ** Math.floor(Math.log2(reach)); step >= 1; step /= 2) {
    jump(a, b, step);
    [a, b] = [b, a];
  }
  // A last one-texel step picks up the nearest site on thin or diagonal contours.
  jump(a, b, 1);

  gl.bindFramebuffer(gl.FRAMEBUFFER, G.fbo);
  gl.useProgram(G.surface);
  gl.bindTexture(gl.TEXTURE_2D, b);
  gl.uniform1i(U['surface:uContour'] ?? null, 0);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, c.raw);
  gl.uniform1i(U['surface:uSurface'] ?? null, 1);
  gl.uniform2f(U['surface:uPixels'] ?? null, 1 / sx, 1 / sy);
  gl.uniform1f(U['surface:uRetreat'] ?? null, retreat);
  gl.uniform1f(U['surface:uWidth'] ?? null, width);
  gl.uniform3f(U['surface:uColour'] ?? null, m.rgb[0] / 255, m.rgb[1] / 255, m.rgb[2] / 255);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.activeTexture(gl.TEXTURE0);
  gl.enable(gl.BLEND);
}

/** A field's mesh into the ink buffer: the nearest surface at each texel, its colour and its normal. */
interface MeshGl {
  gl: WebGL2RenderingContext;
  vao: WebGLVertexArrayObject;
  buf: WebGLBuffer;
  pos: Float32Array | null;
  nrm: Float32Array | undefined;
  occlusion: Float32Array | undefined;
  thick: Float32Array | undefined;
  colour: Float32Array | undefined;
  world: WorldMesh | undefined;
}
/** a mesh's own buffers, kept by its triangles (they are the mesh's, and do not change with the view) */
const meshGl = new WeakMap<object, MeshGl>();
function meshAttribs(gl: WebGL2RenderingContext): void {
  const at = (i: number, n: number, o: number): void => {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, n, gl.FLOAT, false, 80, o);
  };
  at(0, 3, 0);
  at(1, 3, 12);
  at(2, 1, 24);
  at(3, 1, 28);
  at(4, 3, 32);
  at(5, 3, 44);
  at(6, 3, 56);
  at(7, 2, 68);
}
const zRanges = new WeakMap<Float32Array, [number, number]>();

/** A mesh drawn with 4 samples a texel and resolved into the field: its edge, a coverage of 0 to 1 at the texels it cuts, is then smooth under the field's linear read, not stairs of whole texels. */
function drawMeshResolved(
  G: Gl,
  m: FieldMesh,
  w: number,
  h: number,
  scissor: readonly [number, number, number, number],
): void {
  const { gl } = G;
  let ms = G.msaa;
  if (!ms || ms.w !== G.fw || ms.h !== G.fh) {
    if (ms) {
      gl.deleteFramebuffer(ms.fbo);
      for (const r of [...ms.rbs, ms.depth]) gl.deleteRenderbuffer(r);
    }
    const fbo = gl.createFramebuffer();
    const rbs = [0, 1, 2, 3].map(() => gl.createRenderbuffer());
    const depth = gl.createRenderbuffer();
    ms = { fbo, rbs, depth, w: G.fw, h: G.fh };
    G.msaa = ms;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    rbs.forEach((r, i) => {
      gl.bindRenderbuffer(gl.RENDERBUFFER, r);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, 4, gl.RGBA16F, G.fw, G.fh);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.RENDERBUFFER, r);
    });
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, 4, gl.DEPTH_COMPONENT16, G.fw, G.fh);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1, gl.COLOR_ATTACHMENT2, gl.COLOR_ATTACHMENT3]);
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, ms.fbo);
  gl.scissor(...scissor);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  drawMesh(G, m, w, h);
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, ms.fbo);
  gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, G.fbo);
  const [sx, sy, sw, sh] = scissor;
  for (let i = 0; i < 4; i++) {
    gl.readBuffer(gl.COLOR_ATTACHMENT0 + i);
    gl.drawBuffers([0, 1, 2, 3].map((j) => (j === i ? gl.COLOR_ATTACHMENT0 + i : gl.NONE)));
    gl.blitFramebuffer(
      sx,
      sy,
      sx + sw,
      sy + sh,
      sx,
      sy,
      sx + sw,
      sy + sh,
      gl.COLOR_BUFFER_BIT | (i === 0 ? gl.DEPTH_BUFFER_BIT : 0),
      gl.NEAREST,
    );
  }
  gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1, gl.COLOR_ATTACHMENT2, gl.COLOR_ATTACHMENT3]);
  gl.bindFramebuffer(gl.FRAMEBUFFER, G.fbo);
}

function drawMesh(G: Gl, m: FieldMesh, w: number, h: number): void {
  const { gl } = G;
  let z0 = Number.POSITIVE_INFINITY;
  let z1 = Number.NEGATIVE_INFINITY;
  for (const { pos } of m.occludedBy ? [m, m.occludedBy] : [m]) {
    let r = zRanges.get(pos);
    if (!r) {
      r = [Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY];
      for (let i = 2; i < pos.length; i += 3) {
        const z = pos[i] ?? 0;
        r[0] = Math.min(r[0], z);
        r[1] = Math.max(r[1], z);
      }
      zRanges.set(pos, r);
    }
    z0 = Math.min(z0, r[0]);
    z1 = Math.max(z1, r[1]);
  }
  const draw = (
    pos: Float32Array,
    tri: FieldMesh['tri'],
    nrm?: Float32Array,
    occlusion?: Float32Array,
    thick?: Float32Array,
    colour?: Float32Array,
    world?: WorldMesh,
  ): void => {
    // a mesh's vertices are packed and uploaded again only when its points or what it carries change (the sun does not)
    let e = meshGl.get(tri);
    if (e && e.gl !== gl) e = undefined;
    if (!e) {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      meshAttribs(gl);
      const tbuf = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, tbuf);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, tri, gl.STATIC_DRAW);
      e = { gl, vao, buf, pos: null, nrm, occlusion, thick, colour, world };
      meshGl.set(tri, e);
    } else {
      gl.bindVertexArray(e.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, e.buf);
    }
    if (
      e.pos !== pos ||
      e.nrm !== nrm ||
      e.occlusion !== occlusion ||
      e.thick !== thick ||
      e.colour !== colour ||
      e.world !== world
    ) {
      const v = new Float32Array((pos.length / 3) * 20);
      for (let i = 0, j = 0; i < pos.length; i += 3, j += 20) {
        v[j] = pos[i] ?? 0;
        v[j + 1] = pos[i + 1] ?? 0;
        v[j + 2] = pos[i + 2] ?? 0;
        v[j + 3] = nrm?.[i] ?? 0;
        v[j + 4] = nrm?.[i + 1] ?? 0;
        v[j + 5] = nrm?.[i + 2] ?? 1;
        v[j + 6] = occlusion?.[i / 3] ?? 0;
        v[j + 7] = thick?.[i / 3] ?? 1;
        v[j + 8] = colour?.[i] ?? 0;
        v[j + 9] = colour?.[i + 1] ?? 0;
        v[j + 10] = colour?.[i + 2] ?? 0;
        v[j + 11] = world?.pos[i] ?? 0;
        v[j + 12] = world?.pos[i + 1] ?? 0;
        v[j + 13] = world?.pos[i + 2] ?? 0;
        v[j + 14] = world?.nrm[i] ?? 0;
        v[j + 15] = world?.nrm[i + 1] ?? 1;
        v[j + 16] = world?.nrm[i + 2] ?? 0;
        v[j + 17] = world?.horizon[(i / 3) * 2] ?? 0;
        v[j + 18] = world?.horizon[(i / 3) * 2 + 1] ?? 0;
      }
      gl.bufferData(gl.ARRAY_BUFFER, v, gl.STREAM_DRAW);
      Object.assign(e, { pos, nrm, occlusion, thick, colour, world });
    }
    gl.drawElements(gl.TRIANGLES, tri.length, tri instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, 0);
  };
  gl.useProgram(G.mesh);
  gl.uniform2f(G.U['mRes'] ?? null, w, h);
  MESH_Z0 = z0;
  gl.uniform2f(G.U['mZ'] ?? null, z0, z1 + 1e-3);
  gl.uniform3f(G.U['mCol'] ?? null, m.rgb[0] / 255, m.rgb[1] / 255, m.rgb[2] / 255);
  gl.uniform1f(G.U['mOwn'] ?? null, m.colour ? 1 : 0);
  gl.uniform4f(G.U['mLens'] ?? null, G.lens[0], G.lens[1], G.lens[2], G.lens[3]);
  gl.uniform2f(G.U['mClear'] ?? null, m.clear?.[0] ?? 0, m.clear?.[1] ?? 0);
  gl.uniform3f(G.U['mMore'] ?? null, m.warmth ?? 0, m.bright ?? 0, m.halo ?? 0);
  gl.bindVertexArray(G.mvao);
  gl.bindBuffer(gl.ARRAY_BUFFER, G.mbuf);
  gl.disable(gl.BLEND);
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LESS);
  gl.clearDepth(1);
  gl.clear(gl.DEPTH_BUFFER_BIT);
  if (m.occludedBy) {
    gl.colorMask(false, false, false, false);
    draw(m.occludedBy.pos, m.occludedBy.tri);
    gl.colorMask(true, true, true, true);
  }
  const air = G.air;
  const placed = !!(m.world && air);
  gl.uniform1f(G.U['mWorld'] ?? null, placed ? 1 : 0);
  if (air) {
    gl.uniform3f(G.U['mCr'] ?? null, air.right[0], air.right[1], air.right[2]);
    gl.uniform3f(G.U['mCu'] ?? null, air.up[0], air.up[1], air.up[2]);
    gl.uniform3f(G.U['mCo'] ?? null, air.out[0], air.out[1], air.out[2]);
    gl.uniform3f(G.U['mSun'] ?? null, air.sun[0], air.sun[1], air.sun[2]);
    gl.uniform3f(G.U['mEye'] ?? null, air.eye.at[0], air.eye.at[1], air.eye.at[2]);
    setClouds(gl, (n) => G.U[`m${n.slice(1)}`] ?? null, air.clouds, air.sun);
    const mk = air.moon?.key ?? [-air.sun[0], -air.sun[1], -air.sun[2]];
    gl.uniform3f(G.U['mMoonKey'] ?? null, mk[0], mk[1], mk[2]);
  } else {
    // the cloud samplers left on unit 0 would read the ink buffer this pass draws into (a feedback loop: Chrome rejects the draw)
    gl.uniform1i(G.U['mCN'] ?? null, 11);
    gl.uniform1i(G.U['mCT'] ?? null, 12);
  }
  draw(m.pos, m.tri, m.nrm, m.occlusion, m.thickness, m.colour, placed ? m.world : undefined);
  gl.disable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  gl.bindVertexArray(G.vao);
}

/**
 * Where each piece of a strip stops and the next begins, for a hard edge: at each joint (two pieces ending on one drop),
 * the bisector of the two, as a normal pointing into each piece; four numbers a piece, its a end then its b end. An end
 * that meets no other piece is cut square at a (its own direction) and not at all at b (a run's rounded end).
 */
function cutsOf(pieces: readonly Piece[]): Float32Array {
  const out = new Float32Array(pieces.length * 4);
  const at = new Map<number, { k: number; end: 0 | 1; dx: number; dy: number }[]>();
  pieces.forEach((pc, k) => {
    const L = Math.hypot(pc.bx - pc.ax, pc.by - pc.ay) || 1;
    const ux = (pc.bx - pc.ax) / L;
    const uy = (pc.by - pc.ay) / L;
    out[k * 4] = ux;
    out[k * 4 + 1] = uy;
    // which end lies on a drop: a always (on drop i); b on drop j, unless it is a run's end piece (i = j)
    const ends: [number, 0 | 1, number, number][] = [[pc.i, 0, ux, uy]];
    if (pc.i !== pc.j) ends.push([pc.j, 1, -ux, -uy]);
    for (const [drop, end, dx, dy] of ends) {
      const list = at.get(drop) ?? [];
      list.push({ k, end, dx, dy });
      at.set(drop, list);
    }
  });
  for (const list of at.values()) {
    const [x, y] = list;
    if (!x || !y || list.length !== 2) continue;
    for (const [me, other] of [
      [x, y],
      [y, x],
    ] as const) {
      let nx = me.dx - other.dx;
      let ny = me.dy - other.dy;
      const l = Math.hypot(nx, ny);
      if (l < 1e-6) {
        nx = me.dx;
        ny = me.dy;
      } else {
        nx /= l;
        ny /= l;
      }
      out[me.k * 4 + me.end * 2] = nx;
      out[me.k * 4 + me.end * 2 + 1] = ny;
    }
  }
  return out;
}

/** The lights that reach a field, strongest first, as many as the pass reads; shade included. */
function lightsFor(lights: readonly Light[], box: readonly number[]): Light[] {
  const cx = ((box[0] ?? 0) + (box[2] ?? 0)) / 2;
  const cy = ((box[1] ?? 0) + (box[3] ?? 0)) / 2;
  const half = Math.hypot((box[2] ?? 0) - cx, (box[3] ?? 0) - cy);
  // a light falls only on nearer ink, or ink at its own depth that it is not part of (a warm drop's own light lights others)
  return lights
    .filter((l) => l.strength > 0 && l.radius > 0 && Math.hypot(l.x - cx, l.y - cy) < l.radius + half)
    .map((l) => ({ l, s: l.strength * (1 - Math.min(1, Math.hypot(l.x - cx, l.y - cy) / (l.radius + half))) }))
    .sort((a, b) => b.s - a.s)
    .slice(0, LIGHTS)
    .map((x) => x.l);
}

/** Where a field's soft shadow falls (in CSS px, away from its strongest light in front), and how dark it is. */
function shadowOf(
  reach: readonly Light[],
  f: Field,
  box: readonly number[],
  gap: number,
): [number, number, number, number] {
  const cx = ((box[0] ?? 0) + (box[2] ?? 0)) / 2;
  const cy = ((box[1] ?? 0) + (box[3] ?? 0)) / 2;
  const amb = ambientShadow(f.lift);
  const key = reach.find((l) => l.sign > 0 && l.depth > f.depth);
  // with no light in front, a lifted thing still shadows the ground just beneath it (the ambient shadow)
  if (!key) return [0, amb.offset, amb.strength, amb.blur];
  const dz = (key.depth - f.depth) * DEPTH_PX;
  const dx = key.x - cx;
  const dy = key.y - cy;
  const n = Math.hypot(dx, dy, dz) || 1;
  const [sx, sy] = shadowShift([dx / n, dy / n, dz / n], gap + LIFT_DEPTH * f.lift);
  const a = key.strength * Math.max(0, 1 - Math.hypot(dx, dy) / key.radius);
  // the key moves the shadow as much as it is felt here, so a light coming within reach never makes it jump
  const k = Math.min(1, a * 1.5);
  return [sx * k, amb.offset + (sy - amb.offset) * k, Math.max(SHADOW * k, amb.strength), amb.blur];
}

/** A union of triangles in Canvas. Put each triangle in the same winding so overlaps stay filled. */
function meshPath(mesh: FieldMesh): Path2D {
  const path = new Path2D();
  const { pos, tri } = mesh;
  for (let i = 0; i + 2 < tri.length; i += 3) {
    const a = (tri[i] ?? 0) * 3;
    let b = (tri[i + 1] ?? 0) * 3;
    let c = (tri[i + 2] ?? 0) * 3;
    const x = pos[a] ?? 0;
    const y = pos[a + 1] ?? 0;
    const area = ((pos[b] ?? 0) - x) * ((pos[c + 1] ?? 0) - y) - ((pos[b + 1] ?? 0) - y) * ((pos[c] ?? 0) - x);
    if (area < 0) [b, c] = [c, b];
    path.moveTo(x, y);
    path.lineTo(pos[b] ?? 0, pos[b + 1] ?? 0);
    path.lineTo(pos[c] ?? 0, pos[c + 1] ?? 0);
    path.closePath();
  }
  return path;
}

/** Coarse distance from the contour for the Canvas render path. */
function canvasMeshField(
  g: CanvasRenderingContext2D,
  mesh: FieldMesh,
  nx: number,
  ny: number,
  cell: number,
): Float32Array {
  const field = new Float32Array(nx * ny);
  const profile = contourOf(mesh);
  if (!profile) return field;
  g.clearRect(0, 0, nx, ny);
  g.setTransform(1 / cell, 0, 0, 1 / cell, 0, 0);
  g.fillStyle = '#fff';
  g.fill(meshPath(mesh));
  g.resetTransform();
  const data = g.getImageData(0, 0, nx, ny).data;
  const inside = (i: number): boolean => (data[i * 4 + 3] ?? 0) >= 128;
  field.fill(Infinity);
  for (let y = 0; y < ny; y++)
    for (let x = 0; x < nx; x++) {
      const i = y * nx + x;
      const mark = inside(i);
      if (
        (x > 0 && inside(i - 1) !== mark) ||
        (x + 1 < nx && inside(i + 1) !== mark) ||
        (y > 0 && inside(i - nx) !== mark) ||
        (y + 1 < ny && inside(i + nx) !== mark)
      )
        field[i] = 0.5;
    }
  for (const d of [1, -1]) {
    for (let j = 0; j < field.length; j++) {
      const i = d > 0 ? j : field.length - 1 - j;
      const x = i % nx;
      let best = field[i] ?? Infinity;
      if (x - d >= 0 && x - d < nx) best = Math.min(best, (field[i - d] ?? Infinity) + 1);
      const row = i - d * nx;
      if (row >= 0 && row < field.length) {
        best = Math.min(best, (field[row] ?? Infinity) + 1);
        if (x > 0) best = Math.min(best, (field[row - 1] ?? Infinity) + Math.SQRT2);
        if (x + 1 < nx) best = Math.min(best, (field[row + 1] ?? Infinity) + Math.SQRT2);
      }
      field[i] = best;
    }
  }
  for (let i = 0; i < field.length; i++) {
    const distance = (field[i] ?? Infinity) * (inside(i) ? cell : -cell);
    field[i] = Math.max(0, Math.min(2, 1 + (distance - profile.retreat) / profile.width));
  }
  return field;
}

function drawFlatMesh(g: CanvasRenderingContext2D, field: Field, mesh: FieldMesh, ground: Rgb): void {
  const colour = mesh.rgb.map((c, i) => c + ((ground[i] ?? 0) - c) * field.fade);
  g.fillStyle = `rgb(${colour.join(' ')})`;
  g.globalAlpha = Math.max(field.drawn.opacity, field.drawn.outline * 0.35);
  g.fill(meshPath(mesh));
  g.globalAlpha = 1;
}

/** No WebGL2: the same field on the CPU, on a coarse grid, unlit. */
function drawCanvas(
  g: CanvasRenderingContext2D,
  items: readonly Item[],
  w: number,
  h: number,
  dpr: number,
  p: Colours,
): void {
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  const cell = 3;
  const nx = Math.ceil(w / cell);
  const ny = Math.ceil(h / cell);
  const off = document.createElement('canvas');
  off.width = nx;
  off.height = ny;
  const og = off.getContext('2d');
  if (!og) return;
  for (const it of items) {
    if ('light' in it) continue;
    const { mesh } = it.field;
    const ds = it.field.world ? worldToPage(it.field.world.drops, it.field.world.view) : it.field.drops;
    const fluid = mesh && ((mesh.release ?? 0) > 0 || ds.length > 0) ? canvasMeshField(og, mesh, nx, ny, cell) : null;
    if (mesh && !fluid) drawFlatMesh(g, it.field, mesh, p.ground);
    if (!ds.length && !fluid) continue;
    const { pieces, lone } = keptStrips(it.field.key, ds);
    const img = og.createImageData(nx, ny);
    const px = img.data;
    for (let gy = 0; gy < ny; gy++)
      for (let gx = 0; gx < nx; gx++) {
        const x = (gx + 0.5) * cell;
        const y = (gy + 0.5) * cell;
        let F = fluid?.[gy * nx + gx] ?? 0;
        let r = F * (mesh?.rgb[0] ?? 0);
        let gg = F * (mesh?.rgb[1] ?? 0);
        let b = F * (mesh?.rgb[2] ?? 0);
        let wt = F;
        let wm = 0;
        // the same field the GPU draws: strips' pieces, and drops on their own
        for (const k of lone) {
          const d = ds[k] as PageDrop;
          const v = shareAt(d, x, y);
          if (!v) continue;
          F += v;
          r += v * d.rgb[0];
          gg += v * d.rgb[1];
          b += v * d.rgb[2];
          wt += v * d.weight;
          wm += v * d.warmth;
        }
        for (const pc of pieces) {
          const { v, s } = pieceAt(pc, x, y);
          if (!v) continue;
          const a = ds[pc.i] as PageDrop;
          const c = ds[pc.j] as PageDrop;
          F += v;
          r += v * (a.rgb[0] + (c.rgb[0] - a.rgb[0]) * s);
          gg += v * (a.rgb[1] + (c.rgb[1] - a.rgb[1]) * s);
          b += v * (a.rgb[2] + (c.rgb[2] - a.rgb[2]) * s);
          wt += v * (a.weight + (c.weight - a.weight) * s);
          wm += v * (a.warmth + (c.warmth - a.warmth) * s);
        }
        // its outline: a band of thin ink at its edge, in the field's ink (cruder than the WebGL2 path's 2 px line)
        const line = it.field.drawn.outline * (1 - Math.min(1, Math.max(0, (thickness(F) - 0.08) / 0.2)));
        const a =
          coverage({ F, weight: F > 0 ? wt / F : 0, warmth: 0, grey: 0 }) * Math.max(it.field.drawn.opacity, line);
        if (a <= 0) continue;
        const j = (gy * nx + gx) * 4;
        const ink = it.field.ink;
        // far ink fades into the horizon; the light it gives does not (as the WebGL2 path)
        const give = Math.min(1, Math.max(0, wm / F + it.field.drawn.glow));
        [r / F, gg / F, b / F].forEach((v, k) => {
          const c = v + ((ink[k] ?? 0) - v) * line;
          px[j + k] = c + ((p.ground[k] ?? 0) - c) * it.field.fade * (1 - give);
        });
        px[j + 3] = 255 * a;
      }
    og.putImageData(img, 0, 0);
    g.imageSmoothingEnabled = true;
    g.drawImage(off, 0, 0, w, h);
  }
}
