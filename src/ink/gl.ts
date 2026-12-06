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
  shadowShift,
} from './light.ts';
import { BACK_THROUGH, type Colours, type Drawn, INK_TRANSLUCENCY, type Rgb, termsOf } from './material.ts';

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
}
/** One field to ink: its drops, its depth, and its depth cues. */
export interface Field {
  /** what it is drawn for (its root thing): its strips are kept under it while its drops do not change */
  key: object;
  drops: PageDrop[];
  depth: number;
  /** its palette's ink, the contrast colour its outline is drawn in */
  ink: Rgb;
  /** how much of its depth is a lift (interaction states): the ground is measured from below it */
  lift: number;
  /** how it is drawn: its material's axes (docs/ink/core.html, section 13), and whether it has a colour of its own */
  drawn: Drawn;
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
export interface FieldMesh {
  pos: Float32Array;
  nrm: Float32Array;
  tri: Uint16Array | Uint32Array;
  rgb: Rgb;
  /** its warmth, brightness and halo (0..1), as a drop's are */
  warmth?: number;
  bright?: number;
  halo?: number;
  release?: number;
  occludedBy?: Pick<FieldMesh, 'pos' | 'tri'>;
  /** per vertex, how shut in it is (0 open, up to 1 in a crease), worked out once from the mesh's shape */
  occlusion?: Float32Array;
  /** per vertex, how thick it is (0 thin, 1 thick), worked out once from the mesh's shape */
  thickness?: Float32Array;
}
export type Item = { field: Field } | { light: Light };

/** How many lights each inking pass reads; the rest give way, weakest first (the budget). */
export const LIGHTS = 8;
/** How many halvings of the ink buffer a glow softens through (level 1: 2 texels, 4 CSS px, to a texel). */
const GLOW_LEVELS = 1;
/** Field texels per CSS px: half a texel on a large scene, up to one on a small one (a phone), within one budget of texels,
    so a thin stroke on a small screen is still wider than a texel and does not break up and shimmer as it moves. The
    shadow's and the glow's reach are said in CSS px (at half a texel), so they look the same at any scale. */
const FS_BUDGET = 1280 * 800 * 0.25;
const fieldScale = (w: number, h: number): number =>
  Math.min(1, Math.max(0.5, Math.sqrt(FS_BUDGET / Math.max(1, w * h))));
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
    float sr=clamp((vP-vAB.xy).x*0.+dot(vP-vAB.xy,normalize(vAB.zw-vAB.xy))/max(length(vAB.zw-vAB.xy),1e-4),0.,1.);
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
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in float aOcclusion; layout(location=3) in float aThick;
uniform vec2 uRes; uniform vec2 uZ;
out vec3 vN; out float vZ, vO, vT;
void main(){ vN=aNrm; vO=aOcclusion; vT=aThick; vZ=aPos.z-uZ.x;
  gl_Position=vec4(aPos.x/uRes.x*2.-1., 1.-aPos.y/uRes.y*2., 1.-2.*(aPos.z-uZ.x)/max(uZ.y-uZ.x,1e-3)*.98-.01, 1.); }`;
const FS_MESH = `#version 300 es
precision highp float;
in vec3 vN; in float vZ, vO, vT; uniform vec3 uCol, uMore; // uMore: its warmth, brightness and halo, as a drop writes them
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2; layout(location=3) out vec4 o3;
void main(){ float v=${MESH_F}.; vec3 n=normalize(vN); if(n.z<0.) n=normalize(vec3(n.xy,.02));
  o0=vec4(v, v*uCol); o1=vec4(v, v*uMore); o2=vec4(v*vO, v*vT, v, 0.); o3=v*vec4(n.xy, vZ, 1.); }`;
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
/** taps each side of the subsurface blur, and its reach as a share of the thing's size at full translucency */
const SSS_TAPS = 10;
const SSS_REACH = 0.16;
/**
 * Subsurface scattering (Jimenez et al., Separable Subsurface Scattering): the diffuse light of translucent matter, blurred
 * in two separable passes, each colour by its own width (the tint's), never across a gap in depth or off the matter.
 */
const FS_BLUR = `#version 300 es
precision highp float;
uniform sampler2D uA, uB, uC; uniform vec2 uDir; uniform vec3 uReach; // direction (device px); radius (px) of translucent light, depth gap kept
layout(location=0) out vec4 o; layout(location=1) out vec4 o1;
void main(){
  ivec2 q=ivec2(gl_FragCoord.xy); vec4 a=texelFetch(uA,q,0), b=texelFetch(uB,q,0), cc=texelFetch(uC,q,0);
  if(b.w<.5){ o=a; o1=cc; return; }
  vec3 acc=a.rgb, wsum=vec3(1.); vec4 accC=cc; vec4 wC=vec4(1.); ivec2 sz=textureSize(uA,0);
  for(int i=1;i<=${SSS_TAPS};i++) for(int sg=-1;sg<=1;sg+=2){
    float u=float(i)/${SSS_TAPS.toFixed(1)};
    vec3 r=uReach.x*(.3+1.1*clamp(b.rgb,0.,1.)); // light that travels far inside is the tint's colour
    float w=exp(-2.*u*u); // the same shape in u for each colour, scaled by its own reach
    for(int c=0;c<3;c++){
      ivec2 p=q+ivec2(floor(uDir*float(sg)*u*r[c]+.5));
      if(p.x<0||p.y<0||p.x>=sz.x||p.y>=sz.y) continue;
      vec4 sa=texelFetch(uA,p,0), sb=texelFetch(uB,p,0);
      float ok=sb.w>.5 && abs(sa.w-a.w)<uReach.y ? 1. : 0.;
      acc[c]+=sa[c]*w*ok; wsum[c]+=w*ok;
      vec4 sc=texelFetch(uC,p,0); accC[c]+=sc[c]*w*ok; wC[c]+=w*ok;
      if(c==1){ accC.w+=sc.w*w*ok; wC.w+=w*ok; }
    }
  }
  o=vec4(acc/wsum, a.w); o1=accC/wC;
}`;
/** Exposure: a matte surface lit full-on peaks at its colour times this, leaving range above it for gloss (sheen). */
const EXPOSURE = 0.85;
/** Translucency's transmission: the distortion d, power p and scale s of t = s * pow(clamp(dot(V, -(L + N d))), p) */
const TRANS_D = 0.2;
const TRANS_P = 2;
const TRANS_S = 2;
/** Beer-Lambert: light through thickness x takes exp(-sigma x), sigma = -ln(tint) per colour, x = THICK_X * (floor + thickness) */
const THICK_X = 2.5;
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

const FS_INK = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uF0, uF1, uF2, uF3, uRel; uniform vec2 uRes, uTexel, uSpan; uniform float uDepth, uFade, uSoft, uNight, uAmb;
uniform vec3 uHorizon, uLight, uEdgeInk; uniform float uLightA;
uniform vec4 uDrawn; uniform vec3 uMat; uniform vec4 uBox; uniform int uPN; uniform vec4 uPatA[4], uPatB[4], uPatC[4]; // sheen, (unused), the thing's number; terms: source curve at width / period axis amount toward-set / toward
uniform vec2 uLine; // opacity, translucency, glow, coloured (a contrast colour is never lit); outline, coloured
uniform int uN; uniform vec4 uL[${LIGHTS}]; uniform vec2 uLs[${LIGHTS}];
uniform vec4 uShadow;
uniform float uHard, uRaster; // uRaster: its edge is where triangles end (a solid mesh), not a field's contour
uniform vec3 uSurface; // depth bias and reach in CSS px, followed by the height used to scale the shade
uniform vec4 uKey, uTint; // light direction and strength; transmitted colour and whether it is set
uniform int uPass; uniform sampler2D uBl, uBt; // uPass 1: write the diffuse light itself (for the subsurface blur); uBl: that light, blurred
layout(location=0) out vec4 o; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2;
// every read of the ink buffer stays in this scene's part of it (other scenes' ink, or nothing, lies past it), as the
// texture's own edge clamps at the other two sides
vec4 f0(vec2 q){ return texture(uF0, clamp(q, .5*uTexel, uSpan-.5*uTexel)); }
float lum(vec3 c){ return dot(c, vec3(${LUMA.join(',')})); }
vec3 tint(vec3 c){ return mix(c/max(max(c.r,max(c.g,c.b)),1e-3), vec3(1.), .25); }
float vh(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(vh(i),vh(i+vec2(1.,0.)),f.x), mix(vh(i+vec2(0.,1.)),vh(i+vec2(1.,1.)),f.x), f.y); }
// one pattern term's value, 0..1, at a place of the surface
float patV(int k, vec2 uq){
  vec2 pp=vec2(uq.x/uSpan.x, 1.-uq.y/uSpan.y)*uRes, rest=(pp-uBox.xy)/max(uBox.zw,vec2(1.));
  float sc=uPatA[k].x, per=uPatB[k].x, src;
  if(sc<.5){
    vec2 q=per>0. ? rest/per+uMat.z*37. : (uq/uSpan)*uRes*.5+uMat.z*37.;
    src=(vnoise(q)+.6*vnoise(q*2.3+11.))/1.6;
  } else {
    vec4 g=texture(uF2,clamp(uq,.5*uTexel,uSpan-.5*uTexel));
    if(sc<1.5) src=g.x/max(g.z,1e-4);
    else if(sc<2.5) src=g.z>0. ? clamp(g.y/max(g.z,1e-4),0.,1.) : clamp(inversesqrt(max(f0(uq).x,1.)),0.,1.);
    else src=rest.x;
    if(per>0.) src=mod(src,per);
  }
  float at=uPatA[k].z, w=max(uPatA[k].w,1e-3);
  return uPatA[k].y<.5 ? exp(-pow((src-at)/w,2.)) : smoothstep(at-w,at+w,src);
}
// Transmission (the fast translucency of real-time rendering): light L reaches the viewer V=(0,0,1) through the body, its direction bent by the normal
// N times a distortion; sharpened by a power, scaled. Beer-Lambert then takes it through the thickness, colour by colour.
float trans(vec3 L, vec3 N){ return min(1., ${TRANS_S.toFixed(1)}*pow(clamp(-normalize(L+N*${TRANS_D.toFixed(2)}).z,0.,1.), ${TRANS_P.toFixed(1)})); }
float thick(float F){ return F<=1. ? 0. : (F-1.)/(F+1.); }
float hgt(float F){ return F<=1. ? 0. : 1.-inversesqrt(F); }
// Front depth in CSS pixels and whether there is a surface here. A triangle writes its own depth; the field has height.
vec2 surfaceAt(vec2 uv){
  vec4 data=texture(uF3,clamp(uv,.5*uTexel,uSpan-.5*uTexel));
  if(data.w>.5) return vec2(data.z/data.w,1.);
  float field=f0(uv).x;
  return vec2(hgt(field)*${SLOPE.toFixed(1)}, step(1.,field));
}
// a light behind, as tissue feels it: smooth all the way in (no core, no ring), so the light's own shape never shows
// through (the vegetation study's glowS)
float glowS(float d){ return d>=1. ? 0. : .95*exp(-4.2*d)*(1.-d*d); }
${FALL}
${ADD}
void main(){
  // the scene's part of the ink buffer is its lower-left uSpan; its top row is the page's top
  vec2 uv=vUv*uSpan, p=vec2(vUv.x, 1.-vUv.y)*uRes, tp=uTexel*uRes/uSpan; // tp: CSS px a texel
  vec4 a=f0(uv), b=texture(uF1,clamp(uv,.5*uTexel,uSpan-.5*uTexel));
  float F=a.x;
  // the soft edge (LO..HI of the field), never wider than about 1.5 px on screen, so a large drop is as crisp as a small one
  float gF=length(vec2(f0(uv+vec2(uTexel.x,0.)).x-f0(uv-vec2(uTexel.x,0.)).x, f0(uv+vec2(0.,uTexel.y)).x-f0(uv-vec2(0.,uTexel.y)).x))/(2.*tp.x);
  float lo=1.-min(${(1 - LO).toFixed(2)}, .75*gF)-.5*uSoft, hi=1.+min(${(HI - 1).toFixed(2)}, .75*gF)+uSoft;
  float Fs=0.; // nearer ink takes light from what is behind it: the field a little away from the light, softened
  if(uShadow.z>0.){ for(int i=-2;i<=2;i++) for(int j=-2;j<=2;j++) Fs+=min(2.,f0( uv+(uShadow.xy+vec2(i,j)*uShadow.w)*uTexel).x); Fs/=25.; }
  float sa=uShadow.z*uDrawn.w*smoothstep(.15,1.2,Fs);
  float rim=smoothstep(.12,lo,F);
  if(F<.12 && sa<.002 && uDrawn.z<=0.) discard;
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
  float cov=full*max(line*uLine.x,uDrawn.x);
  // the light it gives: its warmth and its material's glow add; a glow is its own hue, or the palette's light if uncoloured
  float glow=uDrawn.z, give=clamp(warm+glow,0.,1.);
  vec3 glowC=uLine.y>.5 ? tint(col) : uLight;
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
    float sec=texture(uF3,clamp(uv,.5*uTexel,uSpan-.5*uTexel)).z/max(F,1e-4); // this stroke's cross-section: 1 folded, -1 grooved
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
      float xr=min(r0.x,1.), prof=.5+.5*cos(3.14159*xr);
      float tb=clamp((r0.x-${RELIEF_REACH.toFixed(1)})/${(BULGE_REACH - RELIEF_REACH).toFixed(1)},0.,1.);
      float rise=${RIDGE.toFixed(2)}*sin(3.14159*xr)*step(r0.x,${RELIEF_REACH.toFixed(1)})+${BULGE.toFixed(2)}*sin(3.14159*tb);
      n=normalize(vec3(n.xy-outward*rise, n.z));
      if(r0.x<${RELIEF_REACH.toFixed(1)}) col=mix(col, mix(col,vec3(1.),.5), .45*prof); }
  }
  float vein=0.; // how far a raised stroke (a vein) is here: it stands darker against light from behind
  { vec2 rc=clamp(uv,.5*uTexel,uSpan-.5*uTexel); float r0=texture(uRel,rc).x; vein=r0<${RELIEF_REACH.toFixed(1)} ? .5+.5*cos(3.14159*min(r0,1.)) : 0.; }
  // a surface that knows its normal (a mesh) gives it here (x right, y up); the field's own slope is for drops and strokes
  vec4 g3=texture(uF3,clamp(uv,.5*uTexel,uSpan-.5*uTexel));
  float meshed=smoothstep(.35,1.6,g3.w);
  float mound=(1.-uHard)*(1.-meshed); // how much of this is a mound of ink: it takes light and shade more fully
  vec2 nxy=g3.xy/max(g3.w,1e-4); vec3 Nm=vec3(nxy, sqrt(max(0.,1.-dot(nxy,nxy))));
  // In the same depth units for every surface, take off the local slope so a smooth surface does not shade itself.
  float sh=0., ksh=0., ao=0.;
  float key=uKey.w*uDrawn.w;
  // ambient occlusion: once a scene sets ambient or adds a light, ambient reaches less of what nearby surfaces enclose
  bool aoOn=uAmb<.999 || uN>0;
  if((key>0. || aoOn) && F>=1.){
    float z=surfaceAt(uv).x;
    vec2 px=uSpan/uRes;
    float za=surfaceAt(uv+vec2(4.,0.)*px).x, zb=surfaceAt(uv-vec2(4.,0.)*px).x;
    float zc=surfaceAt(uv+vec2(0.,4.)*px).x, zd=surfaceAt(uv-vec2(0.,4.)*px).x;
    vec2 sl=vec2(za-zb, zc-zd)*.125; // the surface's own slope, per pixel: a rise counts only beyond what it gives
    for(int k=0;k<8;k++){
      float ang=float(k)*.7854;
      vec2 ray=vec2(cos(ang),sin(ang));
      vec2 o=ray*uSurface.y, gn=surfaceAt(uv+o*px);
      float dz=gn.x-z-dot(sl,o), thr=2.5*uSurface.x;
      sh+=gn.y*smoothstep(thr,thr+2.*uSurface.x,dz)*(1.-smoothstep(12.*uSurface.x,40.*uSurface.x,dz));
      o=ray*uSurface.y*.4; gn=surfaceAt(uv+o*px); dz=gn.x-z-dot(sl,o);
      ao+=gn.y*smoothstep(.0045*uSurface.z,.015*uSurface.z,dz)*(1.-smoothstep(.04*uSurface.z,.08*uSurface.z,dz))*(1.-smoothstep(.5,1.,dz/(.4*uSurface.y))); // a step steeper than the way across to it is a silhouette (one part before another), not an enclosure: light and shade show it, not a line
    }
    sh=clamp(sh/4.,0.,1.); ao=clamp((ao-.5)/3.5,0.,1.); // enclosure takes several directions: a thin ridge beside a point blocks only one or two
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
    }
  }
  vec4 g2=texture(uF2,clamp(uv,.5*uTexel,uSpan-.5*uTexel)); float sAl=g2.x/max(g2.z,1e-4), back=g2.w/max(g2.z,1e-4), eAc=clamp(g2.y/max(g2.z,1e-4),0.,1.);
  if(meshed>0.) { n=normalize(mix(n, vec3(Nm.x,-Nm.y,Nm.z), meshed)); t=mix(t,eAc,meshed); eAc=mix(eAc,0.,meshed); } // a mesh carries its own thickness where a drop's edge-share goes
  float kthT=0., keep=1., lit=0., through=0., spec=0.; vec3 thr=vec3(0.);
  // the matter's colour as it comes through its own thickness: blazing and pale where thin (past the matte peak), deeper and more
  // saturated the thicker it is (the light is absorbed in it, colour by colour)
  vec3 Tk=uTint.w>.5 ? uTint.rgb : tint(col);
  float tisT=smoothstep(${INK_TRANSLUCENCY.toFixed(2)},1.,uDrawn.y)*clamp(texture(uF3,clamp(uv,.5*uTexel,uSpan-.5*uTexel)).z/max(F,1e-4),0.,1.)*(1.-meshed); // a folded cross-section (a leaf, a petal) is a thin sheet: its thickness a small share of the field's; veins thicker
  float tB=clamp(t,0.,1.)*(1.-.9*tisT)+(.3+.5*vein)*tisT;
  vec3 Tth=exp(log(clamp(Tk,.02,1.))*${THICK_X.toFixed(1)}*(.2+tB)); // Beer-Lambert: the tint's own absorption through the thickness
  // tissue (a hard-edged material: a leaf, a blade, a petal), lit as the vegetation study lit it: where on its stroke this
  // is (along it, and the share of the way out to its edge), the light behind it as tissue feels it, and the glow of
  // that light through it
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
  float tissue=smoothstep(${INK_TRANSLUCENCY.toFixed(2)},1.,uDrawn.y); // matter that light passes through its body, not only where thin: a leaf, a petal
  float zT=clamp(uDepth,0.,1.), thT=uDrawn.y*.85*(.45+.55*zT)*mix(.74,1.14,eAc)*mix(.88,1.06,g3.w>0. ? 0. : sAl);
  float blT=0., blrT=0., glTint=0., glWhite=0.;
  for(int i=0;i<${LIGHTS};i++){ if(i>=uN) break;
    vec4 L=uL[i]; vec2 s=uLs[i]; vec3 d=vec3(L.xy-p, (L.z-uDepth)*${DEPTH_PX.toFixed(1)}); float a=s.x*fall(length(d.xy)/L.w);
    if(a<=0.) continue;
    if(s.y<0.) continue; // a light only adds light: a shade light has nothing to add
    vec3 Lv=normalize(d); float behind=smoothstep(0.,.6,-Lv.z);
    { float dist=max(length(d.xy),1.), b=s.x*glowS(dist/L.w)*behind, dd=dist/(L.w*.7);
      blrT=max(blrT,b); blT+=b*thT;
      float g=glowS(dd)*s.x*behind, k=.5*(1.-smoothstep(0.,.3,dd)); glTint+=g*(1.-k); glWhite+=g*k; }
    // translucency: up to ink's own (${INK_TRANSLUCENCY}) light comes through only where the ink is thin; past it, through the
    // whole body too (a leaf, a petal), less where it is thick, and the body no longer darkens against the light
    lit+=${FACING.toFixed(2)}*a*max(0.,(dot(n,Lv)+.5*uDrawn.y)/(1.+.5*uDrawn.y)); // wrap diffuse: translucent matter takes light past its terminator
    if(uMat.x>0.) spec+=a*pow(max(dot(n,normalize(Lv+vec3(0.,0.,1.))),0.), mix(8.,90.,uMat.x));
    float th=a*uDrawn.y*trans(Lv,n*(1.-tisT))*(1.+${(BACK_THROUGH - 1).toFixed(2)}*back); through+=th; thr+=th*uLight*Tth;
  }
  float rch=(aoOn && g3.w>0.) ? 1.-clamp(sAl,0.,1.) : 1.; // a mesh's own enclosure, worked out from its shape
  keep=uAmb*rch*(aoOn ? (1.-.5*ao)*(1.-.14*(1.-clamp(n.z,0.,1.))) : 1.)+lit; // the thing's look: its colour x (ambient + the light that reaches it)
  keep=mix(1.,keep,uDrawn.w); // a contrast colour (uncoloured ink) is never lit: one tone
  vec3 c=col*${EXPOSURE.toFixed(2)}*keep+uLight*uMat.x*min(spec,1.)*uDrawn.w; through=clamp(through,0.,1.);
  float eS=keep; // the diffuse light this point takes (ambient, point lights, key), before the matter's colour
  if(key>0.){
    float lam=dot(vec3(n.x,-n.y,n.z),uKey.xyz);
    // the same law as a point light's: light wraps past the terminator, and passes through the body (in its own tint) by
    // how directly the light is behind it, most where it is thin
    float bz0=pow(max(-uKey.z,0.),3.);
    float lamR=lam; lam=(lam+.5*uDrawn.y)/(1.+.5*uDrawn.y);
    { float kth=key*uDrawn.y*trans(uKey.xyz,vec3(n.x,-n.y,n.z)*(1.-tisT))*(1.-.6*clamp(.42*ksh+.12*sh,0.,.8));
      kthT=kth; through=clamp(through+kth,0.,1.); thr+=kth*uLight*Tth; }
    // the key adds its light on what faces it; what it cannot reach keeps the ambient; shadows are light that does not arrive
    float cmE=(uAmb*rch+(1.-uAmb)*smoothstep(-.1,.9,(.5*lam+.5))*(1.-clamp(.42*ksh+.12*sh,0.,.8)))*(1.-.3*ao);
    vec3 cm=col*${EXPOSURE.toFixed(2)}*cmE;
    if(uLine.y<.5) cm=mix(cm, uHorizon, .25);
    c=mix(c, cm*mix(1.,keep/max(uAmb,.05),.35), key);
    eS=mix(keep, cmE*mix(1.,keep/max(uAmb,.05),.35), key);
    c=mix(c, c*(1.-.45*vein*uDrawn.y*kthT), 1.); // a raised stroke stands darker against light through the body
    // sheen: the light's mirror image, where the normal halves the way to the light and the viewer; the light's own colour
    if(uMat.x>0.){
      vec3 hv=normalize(normalize(uKey.xyz)+vec3(0.,0.,1.));
      float sp=pow(max(dot(vec3(n.x,-n.y,n.z),hv),0.), mix(8.,90.,uMat.x));
      c+=uLight*sp*uMat.x*key*(1.-clamp(.5*ksh,0.,1.));
    }
  }
  if(uPass==1){ // the light pass: the light that reaches this point, its depth, the matter's tint, whether it is here
    o=vec4(eS,eS,eS,surfaceAt(uv).x); o1=vec4(Tk, full); o2=vec4(thr, through); return; }
  // subsurface scattering: light that enters translucent matter diffuses inside, so the light at a point is the light round it
  // (blurred, wider in the colours the matter's tint lets travel); translucency 0 keeps the sharp light
  if(uDrawn.y>0.){ vec4 bt=texelFetch(uBt, ivec2(gl_FragCoord.xy), 0); thr=mix(thr, bt.rgb, uDrawn.y); through=mix(through, bt.w, uDrawn.y); } // the light through the body diffuses too
  if(uDrawn.y>0.){ vec3 eB=texelFetch(uBl, ivec2(gl_FragCoord.xy), 0).rgb; c+=col*${EXPOSURE.toFixed(2)}*(mix(vec3(eS), eB, uDrawn.y)-eS); }
  if(uHard*tissue>0.){
    // the study's law: its own colour where little light passes, what lies behind it tinted where much does, and the
    // glow of the light through it, whiter with distance, yellower toward the thin margin
    vec3 T=uTint.w>.5 ? uTint.rgb : tint(col); 
    float face=1.-min(.86, blT*1.15);
    vec3 seen=mix(uHorizon, uLight, clamp(blrT*1.4,0.,1.));
    vec3 cT=c*face + seen*mix(vec3(1.),T,smoothstep(.004,.03,blT))*(1.-face);
    cT+=smoothstep(0.,.04,blT)*uLight*T*(glTint+glWhite)*min(1.,thT*.8)*mix(1.,2.4,uNight);
    c=mix(mix(c, thr/max(through,1e-4), through), cT, uHard*tissue);
  } else c=mix(c, thr/max(through,1e-4), through);
  // a hard-edged body's own law replaces the point lights' through-light above; the key's passes through it the same way
  if(uHard*tissue>0.) c=mix(c, uLight*Tth, uHard*tissue*kthT);
  // a glowing thing's fill is lifted toward its glow; uncoloured ink by Day glows only around it, since its fill lifted
  // toward the light would look warmed (a meaning), and a glow is the medium
  c=mix(c, glowC, glow*max(uLine.y,uNight));
  // the outline: ink (not light), drawn only as its material's outline asks
  c=mix(c, uEdgeInk, uLine.x*line);
  // far ink fades into the horizon; the light it gives does not (a far sun is still bright)
  c=mix(c, uHorizon, uFade*(1.-give));
  float lu=dot(c,vec3(.3,.59,.11)); c=mix(c, clamp(c+(c-lu)*.5+.06,0.,1.), bright);
  // around the ink: the light it gives, its halo in interaction (its own hue), and its shadow
  float ring=rim*(1.-full);
  float ga=ring*clamp(give*uLightA*1.2+halo*.55,0.,1.);
  vec3 gc=mix(mix(col, tint(col), clamp(warm*2.,0.,1.)), glowC, glow/max(warm+glow,1e-3));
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
  float under=(1.-cov)*sa*(1.-ga);
  // Night adds the glow (as light, over the ground); Day lays it over. Either way the colour stays premultiplied.
  vec4 g=uNight>.5 ? added(gc, ga, uHorizon) : vec4(gc*ga, ga);
  float alpha=min(1., cov+under+g.a);
  o=vec4(min(c*cov+g.rgb, vec3(alpha)), alpha);
}`;
const FS_LIGHT = `#version 300 es
precision highp float;
in vec2 vP; flat in vec4 vDrop; flat in vec4 vCol; flat in float vWarm;
uniform vec2 uRes;
out vec4 o;
${FALL}
void main(){ float a=vWarm*fall(length(vP-vDrop.xy)/(sqrt(vDrop.z)*${CUT.toFixed(1)}));
  // light has no edge, and the scene's border must not give it one: what a light shows fades out before the border
  vec2 q=(vP-.5*uRes)/(.5*uRes); a*=1.-smoothstep(.55,1.,length(q));
  if(a<=.002) discard;
  // vCol.a: 1 added (Night), 0 laid over (Day). Both are blended by the coverage already there (a light falls only on matter);
  // added light raises alpha by its brightest channel so its colour never passes its alpha (premultiplied)
  o=vCol.a<.5 ? vec4(vCol.rgb*a, a) : vec4(vCol.rgb*a, max(vCol.r, max(vCol.g, vCol.b))*a); }`;

interface Gl {
  gl: WebGL2RenderingContext;
  field: WebGLProgram;
  piece: WebGLProgram;
  ink: WebGLProgram;
  light: WebGLProgram;
  blur: WebGLProgram;
  /** the subsurface targets: light and depth (two, blurred across then down), the tint and presence, and their frame buffers */
  sss: {
    t: [WebGLTexture, WebGLTexture, WebGLTexture, WebGLTexture, WebGLTexture];
    f: [WebGLFramebuffer, WebGLFramebuffer, WebGLFramebuffer];
    w: number;
    h: number;
  } | null;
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
  tex: [WebGLTexture, WebGLTexture, WebGLTexture, WebGLTexture];
  /** the mesh path: its program, vertex array, points and triangles (and which list they hold), the depth buffer */
  mesh: WebGLProgram;
  mvao: WebGLVertexArrayObject;
  mbuf: WebGLBuffer;
  mtri: WebGLBuffer;
  mtriOf: Uint16Array | Uint32Array | null;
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
    draw(items, w, h, dpr0, p, night, key, ambient) {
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
      const field = fieldSize(G, w, h);
      if (!field) {
        S.G = null;
        S.last = null;
        g2.globalCompositeOperation = 'source-over';
        drawCanvas(g2, items, w, h, Math.min(W / w, H / h), p);
        back(S);
        return;
      }
      drawGl(G, field, items, w, h, W, H, p, night, key, ambient);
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

function setUp(gl: WebGL2RenderingContext): Gl {
  // extensions go with a lost context: ask again on every set-up, or the float ink buffer cannot be drawn into
  gl.getExtension('EXT_color_buffer_float');
  const sh = (type: number, src: string): WebGLShader => {
    const s = gl.createShader(type);
    if (!s) throw new Error('no shader');
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost())
      throw new Error(`ink shader: ${gl.getShaderInfoLog(s) ?? ''}`);
    return s;
  };
  const prog = (vs: string, fs: string): WebGLProgram => {
    const p = gl.createProgram();
    if (!p) throw new Error('no program');
    const vertex = sh(gl.VERTEX_SHADER, vs);
    const fragment = sh(gl.FRAGMENT_SHADER, fs);
    gl.attachShader(p, vertex);
    gl.attachShader(p, fragment);
    gl.linkProgram(p);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost())
      throw new Error(`ink program: ${gl.getProgramInfoLog(p) ?? ''}`);
    return p;
  };
  const field = prog(VS_FIELD, FS_FIELD);
  const piece = prog(VS_PIECE, FS_PIECE);
  const ink = prog(VS_FULL, FS_INK);
  const mesh = prog(VS_MESH, FS_MESH);
  const contour = prog(VS_FULL, FS_CONTOUR);
  const surface = prog(VS_FULL, FS_SURFACE);
  const light = prog(VS_FIELD, FS_LIGHT);
  const blur = prog(VS_FULL, FS_BLUR);
  const U: Record<string, WebGLUniformLocation | null> = {};
  for (const n of ['uA', 'uB', 'uC', 'uDir', 'uReach']) U[`blur:${n}`] = gl.getUniformLocation(blur, n);
  for (const [k, p] of [
    ['f', field],
    ['p', piece],
    ['l', light],
  ] as const)
    U[`${k}Res`] = gl.getUniformLocation(p, 'uRes');
  U['lGround'] = gl.getUniformLocation(light, 'uGround');
  U['mRes'] = gl.getUniformLocation(mesh, 'uRes');
  U['mZ'] = gl.getUniformLocation(mesh, 'uZ');
  U['mCol'] = gl.getUniformLocation(mesh, 'uCol');
  U['mMore'] = gl.getUniformLocation(mesh, 'uMore');
  for (const n of ['uSource', 'uBox', 'uStep']) U[`contour:${n}`] = gl.getUniformLocation(contour, n);
  for (const n of ['uContour', 'uSurface', 'uPixels', 'uRetreat', 'uWidth', 'uColour'])
    U[`surface:${n}`] = gl.getUniformLocation(surface, n);
  U['fMerge'] = gl.getUniformLocation(field, 'uMerge');
  U['pMerge'] = gl.getUniformLocation(piece, 'uMerge');
  U['pRelief'] = gl.getUniformLocation(piece, 'uRelief');
  for (const n of 'uF0 uF1 uF2 uF3 uRel uRes uTexel uSpan uDepth uFade uSoft uNight uAmb uHorizon uLight uEdgeInk uLightA uDrawn uMat uBox uPN uPatA uPatB uPatC uLine uN uL uLs uShadow uHard uRaster uSurface uKey uTint uPass uBl uBt'.split(
    ' ',
  ))
    U[n] = gl.getUniformLocation(ink, n);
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
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 32, 12);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 32, 24);
  gl.enableVertexAttribArray(3);
  gl.vertexAttribPointer(3, 1, gl.FLOAT, false, 32, 28);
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
    gl,
    field,
    piece,
    ink,
    light,
    blur,
    sss: null,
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
    mtriOf: null,
    depth,
    contour,
    surface,
    contourBuffer: null,
    fw: 0,
    fh: 0,
    most,
    buf: new Float32Array(FL * 256),
    counts: { pieces: 0, drops: 0 },
  };
}

/** The ink buffer grown to hold a scene of w × h CSS px; gives the scene's part of it, in texels. */
function fieldSize(G: Gl, w: number, h: number): [number, number] | null {
  const fs = Math.min(fieldScale(w, h), G.most / w, G.most / h);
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

/** The box round a field's ink, its glow and shadow, in CSS px, or null when it is empty. */
function boxOf(f: Pick<Field, 'mesh' | 'drops'>, margin: number): [number, number, number, number] | null {
  let x0 = Number.POSITIVE_INFINITY;
  let y0 = Number.POSITIVE_INFINITY;
  let x1 = Number.NEGATIVE_INFINITY;
  let y1 = Number.NEGATIVE_INFINITY;
  const P = f.mesh?.pos;
  if (P)
    for (let i = 0; i + 2 < P.length; i += 3) {
      const x = P[i] ?? 0;
      const y = P[i + 1] ?? 0;
      x0 = Math.min(x0, x - margin);
      y0 = Math.min(y0, y - margin);
      x1 = Math.max(x1, x + margin);
      y1 = Math.max(y1, y + margin);
    }
  for (const d of f.drops) {
    const r = Math.sqrt(d.mass) * 2.2 + margin;
    x0 = Math.min(x0, d.x - r);
    y0 = Math.min(y0, d.y - r);
    x1 = Math.max(x1, d.x + r);
    y1 = Math.max(y1, d.y + r);
  }
  return x0 < x1 ? [x0, y0, x1, y1] : null;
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
): void {
  const { gl } = G;
  G.counts = { pieces: 0, drops: 0 };
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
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
  const light: Rgb = [p.light[0] / 255, p.light[1] / 255, p.light[2] / 255];
  const [right, up, front] = key?.direction ?? [0, 0, 0];
  const length = Math.hypot(right, up, front);
  const strength = length > 0 ? Math.min(1, Math.max(0, key?.strength ?? 1)) : 0;
  const direction = [right / (length || 1), up / (length || 1), front / (length || 1), strength];
  for (const it of items) {
    if ('light' in it) {
      const l = it.light;
      const c = l.sign < 0 ? p.shade : p.light;
      const a = (l.sign < 0 ? p.shadeA : p.lightA) * l.strength;
      if (a <= 0.002 || l.radius <= 0) continue;
      gl.useProgram(G.light);
      gl.uniform2f(G.U['lRes'] ?? null, w, h);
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
    const margin = f.drawn.glow > 0 ? 64 : 48;
    const box = boxOf(f, margin);
    if (!box || !(f.drops.length || f.mesh)) continue;
    // 1. the field, summed into the ink buffer (only over this field's box)
    gl.bindFramebuffer(gl.FRAMEBUFFER, G.fbo);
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
    gl.clearColor(99, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.clearColor(0, 0, 0, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, G.fbo);
    const fluid = f.mesh && ((f.mesh.release ?? 0) > 0 || f.drops.length > 0);
    if (f.mesh) {
      if (fluid) {
        drawMeshField(G, f.mesh, w, h, fw, fh);
        gl.scissor(...scissor);
      } else drawMesh(G, f.mesh, w, h);
    }
    gl.blendFunc(gl.ONE, gl.ONE);
    // the mesh path: each close run of drops as its strip's pieces; the rest as drops
    // a hard edge follows each stroke as one run, and needs its exact half-width (drops.ts) and the cuts between its
    // pieces; ink that merges fully does not
    const hard = f.drawn.merge < 1;
    const { pieces, lone } = keptStrips(f.key, f.drops, hard);
    const cuts = hard ? cutsOf(pieces) : null;
    G.counts.pieces += pieces.length;
    G.counts.drops += lone.length;
    if (pieces.length) {
      gl.useProgram(G.piece);
      gl.uniform2f(G.U['pRes'] ?? null, w, h);
      gl.uniform1f(G.U['pMerge'] ?? null, f.drawn.merge);
      upload(
        G,
        pieces.length,
        (b, o) => {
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
        },
        PL,
        G.pinst,
      );
      gl.bindVertexArray(G.pvao);
      gl.uniform1f(G.U['pRelief'] ?? null, 0);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, pieces.length);
      if (f.drops.some((d) => d.section === 2)) {
        // raised strokes: the relief layer only, the nearest stroke kept (min blending)
        gl.bindFramebuffer(gl.FRAMEBUFFER, G.rfbo);
        gl.blendEquation(gl.MIN);
        gl.uniform1f(G.U['pRelief'] ?? null, 1);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, pieces.length);
        gl.uniform1f(G.U['pRelief'] ?? null, 0);
        gl.blendEquation(gl.FUNC_ADD);
        gl.bindFramebuffer(gl.FRAMEBUFFER, G.fbo);
      }
      gl.bindVertexArray(G.vao);
    }
    gl.useProgram(G.field);
    gl.uniform2f(G.U['fRes'] ?? null, w, h);
    gl.uniform1f(G.U['fMerge'] ?? null, f.drawn.merge);
    upload(G, lone.length, (b, o) => {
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
    if (lone.length) gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, lone.length);
    if (f.drawn.glow > 0) {
      gl.bindTexture(gl.TEXTURE_2D, G.tex[0]);
      gl.generateMipmap(gl.TEXTURE_2D);
    }
    // 2. inked and lit, over what is already drawn
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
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
    gl.uniform1f(U['uFade'] ?? null, f.fade);
    gl.uniform1f(U['uSoft'] ?? null, f.soft);
    gl.uniform1f(U['uNight'] ?? null, night ? 1 : 0);
    gl.uniform1f(U['uAmb'] ?? null, ambient);
    gl.uniform3f(U['uHorizon'] ?? null, p.ground[0] / 255, p.ground[1] / 255, p.ground[2] / 255);
    gl.uniform3f(U['uEdgeInk'] ?? null, f.ink[0] / 255, f.ink[1] / 255, f.ink[2] / 255);
    gl.uniform3f(U['uLight'] ?? null, light[0], light[1], light[2]);
    gl.uniform1f(U['uLightA'] ?? null, p.lightA);
    gl.uniform4f(U['uDrawn'] ?? null, f.drawn.opacity, f.drawn.translucency, f.drawn.glow, f.coloured ? 1 : 0);
    gl.uniform3f(U['uMat'] ?? null, f.drawn.sheen, 0, f.number);
    const terms = termsOf(f.drawn).slice(0, 4);
    const rb = boxOf(f, 0) ?? [0, 0, 1, 1];
    gl.uniform4f(U['uBox'] ?? null, rb[0], rb[1], rb[2] - rb[0], rb[3] - rb[1]);
    gl.uniform1i(U['uPN'] ?? null, terms.length);
    const SRC = { noise: 0, along: 1, edge: 2, rest: 3 };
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
    if (f.drawn.translucency > 0) scatter(G, W, H, k, scale * SSS_REACH * f.drawn.translucency, 0.04 * scale);
    gl.useProgram(G.ink);
    gl.uniform1i(U['uPass'] ?? null, 0);
    gl.activeTexture(gl.TEXTURE1); // the blur used these two units: the ink buffer returns
    gl.bindTexture(gl.TEXTURE_2D, G.tex[1]);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, G.tex[0]);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, G.tex[2]);
    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D, G.sss?.t[0] ?? null);
    gl.uniform1i(U['uBl'] ?? null, 5);
    gl.activeTexture(gl.TEXTURE6);
    gl.bindTexture(gl.TEXTURE_2D, G.sss?.t[3] ?? null);
    gl.uniform1i(U['uBt'] ?? null, 6);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, W, H);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.SCISSOR_TEST);
  }
  gl.bindVertexArray(null);
}

/**
 * The subsurface light of the thing whose uniforms the ink program holds: draw its diffuse light and depth into the
 * targets, blur across then down (reach in CSS px, k device px each; gap the depth difference past which light does not cross).
 * The scissor is the thing's box; the caller draws the final pass.
 */
function scatter(G: Gl, W: number, H: number, k: number, reach: number, gap: number): void {
  const { gl, U } = G;
  if (!G.sss || G.sss.w < W || G.sss.h < H) {
    const w = Math.max(W, G.sss?.w ?? 0);
    const h = Math.max(H, G.sss?.h ?? 0);
    const t: [WebGLTexture, WebGLTexture, WebGLTexture, WebGLTexture, WebGLTexture] = [
      gl.createTexture(),
      gl.createTexture(),
      gl.createTexture(),
      gl.createTexture(),
      gl.createTexture(),
    ];
    for (const tex of t) {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }
    const f: [WebGLFramebuffer, WebGLFramebuffer, WebGLFramebuffer] = [
      gl.createFramebuffer(),
      gl.createFramebuffer(),
      gl.createFramebuffer(),
    ];
    const attach = (fb: WebGLFramebuffer, ...ts: WebGLTexture[]): void => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      for (const [i, tx] of ts.entries())
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, tx, 0);
      gl.drawBuffers(ts.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
    };
    attach(f[0], t[0], t[2], t[3]); // light and depth; the tint and whether the matter is here; the light through the body
    attach(f[1], t[1], t[4]);
    attach(f[2], t[0], t[3]);
    G.sss = { t, f, w, h };
    gl.bindTexture(gl.TEXTURE_2D, G.tex[0]); // unit 0 holds the ink buffer again
  }
  const { t, f } = G.sss;
  for (const unit of [gl.TEXTURE5, gl.TEXTURE6]) {
    // the blurred light is read by the final pass only: not while it is drawn into
    gl.activeTexture(unit);
    gl.bindTexture(gl.TEXTURE_2D, null);
  }
  gl.activeTexture(gl.TEXTURE0);
  gl.disable(gl.BLEND);
  gl.bindFramebuffer(gl.FRAMEBUFFER, f[0]);
  gl.disable(gl.SCISSOR_TEST); // all of it, so no stale light from another scene is blurred in
  gl.clearColor(0, 0, 0, -1e4);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.enable(gl.SCISSOR_TEST);
  gl.uniform1i(U['uPass'] ?? null, 1);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.clearColor(0, 0, 0, 0);
  gl.useProgram(G.blur);
  gl.uniform1i(U['blur:uA'] ?? null, 0);
  gl.uniform1i(U['blur:uB'] ?? null, 1);
  gl.uniform1i(U['blur:uC'] ?? null, 2);
  gl.uniform3f(U['blur:uReach'] ?? null, reach * k, gap, 0);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, t[2]);
  const pass = (a: WebGLTexture, c: WebGLTexture, to: WebGLFramebuffer, x: number, y: number): void => {
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, c);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, a);
    gl.bindFramebuffer(gl.FRAMEBUFFER, to);
    gl.uniform2f(U['blur:uDir'] ?? null, x, y);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  pass(t[0], t[3], f[1], 1, 0);
  pass(t[1], t[4], f[2], 0, 1);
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
function drawMesh(G: Gl, m: FieldMesh, w: number, h: number): void {
  const { gl } = G;
  let z0 = Number.POSITIVE_INFINITY;
  let z1 = Number.NEGATIVE_INFINITY;
  for (const { pos } of m.occludedBy ? [m, m.occludedBy] : [m]) {
    for (let i = 2; i < pos.length; i += 3) {
      const z = pos[i] ?? 0;
      z0 = Math.min(z0, z);
      z1 = Math.max(z1, z);
    }
  }
  const draw = (
    pos: Float32Array,
    tri: FieldMesh['tri'],
    nrm?: Float32Array,
    occlusion?: Float32Array,
    thick?: Float32Array,
  ): void => {
    const v = new Float32Array((pos.length / 3) * 8);
    for (let i = 0, j = 0; i < pos.length; i += 3, j += 8) {
      v[j] = pos[i] ?? 0;
      v[j + 1] = pos[i + 1] ?? 0;
      v[j + 2] = pos[i + 2] ?? 0;
      v[j + 3] = nrm?.[i] ?? 0;
      v[j + 4] = nrm?.[i + 1] ?? 0;
      v[j + 5] = nrm?.[i + 2] ?? 1;
      v[j + 6] = occlusion?.[i / 3] ?? 0;
      v[j + 7] = thick?.[i / 3] ?? 1;
    }
    gl.bufferData(gl.ARRAY_BUFFER, v, gl.STREAM_DRAW);
    if (G.mtriOf !== tri) {
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, tri, gl.STATIC_DRAW);
      G.mtriOf = tri;
    }
    gl.drawElements(gl.TRIANGLES, tri.length, tri instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, 0);
  };
  gl.useProgram(G.mesh);
  gl.uniform2f(G.U['mRes'] ?? null, w, h);
  gl.uniform2f(G.U['mZ'] ?? null, z0, z1 + 1e-3);
  gl.uniform3f(G.U['mCol'] ?? null, m.rgb[0] / 255, m.rgb[1] / 255, m.rgb[2] / 255);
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
  draw(m.pos, m.tri, m.nrm, m.occlusion, m.thickness);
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
    const { drops: ds, mesh } = it.field;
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
