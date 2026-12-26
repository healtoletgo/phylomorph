import {
  createOwners
} from "./chunk-6SQBLJ76.js";
import {
  LUMP,
  Mountains,
  NOISE,
  RING,
  STREAM,
  Terrain,
  allocator,
  bellstone_estuary_default,
  body,
  clearance,
  clockIn,
  columns,
  compileWGSL,
  createDraw,
  createShape,
  darkness,
  drawBoxes,
  du,
  ease,
  flowersIn,
  frustum,
  gridBytes,
  ground,
  moonUp,
  outOfSight,
  packGrid,
  r0,
  radial,
  readCover,
  rings,
  sea,
  seasonIn,
  setCover,
  smooth,
  sunAngles,
  sunUp,
  terrainLayout,
  validate
} from "./chunk-FDUFX2RY.js";
import {
  aboveGround,
  direction,
  focal,
  lenses,
  project,
  wrap
} from "./chunk-76DNJUL3.js";
import {
  DROP,
  DROPS
} from "./chunk-22VXUAN2.js";
import {
  BODY_LAYERS,
  LOOKS
} from "./chunk-775O4PGK.js";
import {
  Mistake
} from "./chunk-IVYYABCI.js";
import {
  message,
  waitFor
} from "./chunk-4IKX3TAF.js";

// src/arising/follows.js
var INSIDE = 0.1;
function createFollowing(round, stretches) {
  const long = stretches.reduce((sum, one) => sum + one.long, 0);
  const stays = (
    /** @type {number[]} */
    []
  );
  let ends = 0;
  for (const one of stretches) {
    ends += one.long;
    if (!one.route) stays[one.from] = ends - INSIDE;
  }
  if (stays.length !== round.length)
    throw new Error(`The solved round has ${stays.length} poses, and the person ${round.length}. Run npm run arising.`);
  const when = (k) => Math.floor(k / round.length) * long + (stays[k % round.length] ?? 0);
  let to = 0;
  let come = 0;
  return {
    /** Give it a pose. @param {string} pose */
    take(pose) {
      if (!round.includes(pose))
        throw new Error(`They have no way to the pose "${pose}". Theirs are ${[...new Set(round)].join(", ")}.`);
      while (round[to % round.length] !== pose) to++;
      while (to >= round.length && when(to - round.length) >= come) to -= round.length;
    },
    /** Go on for some seconds. @param {number} seconds */
    go(seconds) {
      come = Math.max(come, Math.min(come + seconds, when(to)));
    },
    /** seconds till it is there */
    behind: () => Math.max(0, when(to) - come),
    /** where it is in the round, seconds */
    at: () => come % long
  };
}

// src/engine/math.ts
var LN1000 = Math.log(1e3);

// src/ink/time.ts
var TAU = Math.PI * 2;

// src/ink/space.ts
var PARALLAX = 0.3;
var COMPRESSION_SCALE = 10;
var HORIZON = 2e4;
var COMPRESSION_RADIUS = COMPRESSION_SCALE * Math.log1p(HORIZON / COMPRESSION_SCALE);

// src/ink/air.ts
var PLANET = 6371e3;
var TOP = 1e5;
var RAYLEIGH_H = 8e3;
var MIE_H = 1200;
var RAYLEIGH = [5802e-9, 13558e-9, 331e-7];
var MIE_SCATTER = 3996e-9;
var MIE_EXTINCT = 444e-8;
var OZONE = [65e-8, 1881e-9, 85e-9];
var MIE_G = 0.8;
var R_TOP = PLANET + TOP;
var H_TOP = Math.sqrt(R_TOP * R_TOP - PLANET * PLANET);
var RIDGE_GLSL = `
uniform vec4 uLP; // the land's heights: extent (m), 1 if there is one
// how much of the light a point in the air keeps past the ridges: one look at the baked shadow map (ridgeShadow): per ground cell the height
// below which the light is blocked, and the width of its soft edge
uniform sampler2D uShX, uShM; // the sun's, the moon's
float ridgeVis(vec3 P, vec3 sun, bool moon){
  if(uLP.y<.5 || P.y>2400. || sun.y>.6) return 1.;
  vec2 uv=P.xz/uLP.x*.5+.5;
  if(uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.) return 1.;
  vec2 s=moon ? texture(uShM,uv).rg : texture(uShX,uv).rg;
  return smoothstep(-1.,1.,(P.y-s.x)/s.y); }
`;
var AIR_GLSL = `
const float PL=${PLANET.toFixed(1)}, TOPH=${TOP.toFixed(1)}, RTOP=${R_TOP.toFixed(1)}, HTOPR=${H_TOP.toFixed(1)};
const vec3 BR=vec3(${RAYLEIGH.map((v) => v.toExponential(3)).join(",")}), BO=vec3(${OZONE.map((v) => v.toExponential(3)).join(",")});
const float HR=${RAYLEIGH_H.toFixed(1)}, HM=${MIE_H.toFixed(1)}, MSC=${MIE_SCATTER.toExponential(3)}, MEX=${MIE_EXTINCT.toExponential(3)}, GM=${MIE_G.toFixed(2)};
uniform sampler2D uTr, uMs, uLand; // the tables; the land's heights
${RIDGE_GLSL}
float ozone(float h){ return max(h<25000.? h/15000.-.6667 : -h/15000.+2.6667, 0.); }
// the sun's transmittance from radius r, cosine mu to the up (Hillaire's parameterisation)
vec3 trans(float r, float mu){
  float rho=sqrt(max(r*r-PL*PL,0.)); float d=max(0.,-r*mu+sqrt(max(r*r*mu*mu-r*r+RTOP*RTOP,0.))); float dmin=RTOP-r, dmax=rho+HTOPR;
  return texture(uTr, vec2((d-dmin)/(dmax-dmin), rho/HTOPR)).rgb; }
vec3 multi(float h, float cz){ return texture(uMs, vec2(clamp(cz,-1.,1.)*.5+.5, clamp(h/TOPH,0.,1.))).rgb; }
`;
var MOON = 1 / 4e5;
var SUN_DOWN = -(1.5 * Math.PI) / 180;
var HIGH_KEY = 55 * Math.PI / 180;
var RIDGE_SHADOW_FS = `#version 300 es
precision highp float;
uniform sampler2D uLand; uniform vec3 uDir; uniform float uExt, uN;
out vec2 o;
void main(){
  vec2 p=((gl_FragCoord.xy)/uN-.5)*uExt;
  float bestY=-1e4, bestW=1., bestTop=-1e30;
  for(int k=0;k<12;k++){
    float s=60.*pow(400., float(k)/11.);
    vec2 q=p+uDir.xz*s; vec2 uv=q/uExt+.5;
    if(uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.) break;
    float Y=texture(uLand,uv).r*1000.-dot(q,q)/(2.*${PLANET.toFixed(1)})-uDir.y*s;
    float W=s*.0046+6.;
    if(Y+W>bestTop){ bestTop=Y+W; bestY=Y; bestW=W; }
  }
  o=vec2(bestY,bestW); }`;

// src/ink/bodies.ts
var SUN_RADIUS = 465e-5;
var MOON_RADIUS = 48e-4;
var EARTH_RADIUS_FROM_MOON = 0.01657;
var DRAW_RADIUS = 0.02618;
var DRAW_K = DRAW_RADIUS / SUN_RADIUS;
var EARTHSHINE = 8e-3;
var RAD = Math.PI / 180;
var NEAR = 1 * RAD;
var FAR = 10 * RAD;

// src/ink/clouds.ts
var MAX_LAYERS = 4;
var kind = (cover, shape, density) => ({ cover, shape, density });
var CIRRUS = kind([0.4, 0.6], [0.52, 0.62], [8e-3, 0.016]);
var SKIES = [
  [kind([0.35, 0.5], [0.12, 0.2], [1, 1.3]), null],
  [null, null],
  [null, CIRRUS],
  [kind([0.36, 0.48], [0.15, 0.25], [1, 1.3]), kind([0.3, 0.5], [0.52, 0.62], [7e-3, 0.014])],
  [kind([0.5, 0.62], [0.35, 0.42], [0.9, 1.2]), kind([0.5, 0.65], [0.85, 0.95], [0.012, 0.022])],
  [null, kind([0.6, 0.75], [0.85, 0.95], [0.015, 0.028])],
  [kind([0.65, 0.8], [0.04, 0.12], [1.2, 1.5]), kind([0.3, 0.4], [0.52, 0.62], [7e-3, 0.012])],
  [kind([0.85, 0.95], [0.36, 0.44], [1, 1.3]), null],
  [kind([1, 1], [0, 0.04], [1.4, 1.6]), null],
  [kind([0.5, 0.6], [0.2, 0.3], [0.9, 1.2]), kind([0.4, 0.5], [0.85, 0.95], [8e-3, 0.012])]
];
var CLOUD_FIELD = `
uniform sampler2D uCN; uniform vec4 uCL[${MAX_LAYERS}], uCW[${MAX_LAYERS}], uCF[${MAX_LAYERS}], uCS; uniform sampler2D uCT; uniform vec3 uCU[${MAX_LAYERS}];
// the cloud at a real point q (metres, in the layer's plane): 0 clear .. 1 dense. Nothing repeats and nothing slides rigidly: each octave
// is turned and scaled by its own (irrational) amount and drifts at its own speed while it circles slowly, so clouds change shape as
// they move; a slow read gives banks and clear patches and a warp read bends the edges so they billow and tear.
vec2 cloudRot(vec2 v, float a){ float c=cos(a), s=sin(a); return vec2(c*v.x-s*v.y, s*v.x+c*v.y); }
float cloudDens(vec2 q, int i, float bias, float wide){
  vec4 L=uCL[i], W=uCW[i]; float s=L.z, t=uCS.y;
  float cell=8000.*pow(.0625,pow(s,.8))*mix(.16,1.,smoothstep(.3,.55,s)), tile=8.*cell; // low clouds are heaps a few hundred metres to a few km across, not banks of a hundred km
  float stretch=uCF[i].x, fib=uCF[i].y; // cells longer along the wind; fibres combed across it
  vec2 wd=W.xy/max(length(W.xy),1e-3), pp=vec2(-wd.y,wd.x);
  vec2 base=q-W.xy*t+W.zw;
  vec2 rb=vec2(dot(base,wd)/stretch,dot(base,pp))/tile;
  // the bank: a very slow, very large read that moves with the wind and turns clear patches and thick banks
  vec2 rbank=cloudRot(rb,.7)*.19+vec2(.31,.57);
  float bank=texture(uCN,rbank,bias+2.).r*.65+texture(uCN,cloudRot(rb,-1.1)*.43,bias+2.).g*.35;
  // the warp: bends every octave's read
  vec2 wp=vec2(texture(uCN,cloudRot(rb,2.1)*.8+vec2(t*2e-6,0.),bias+1.).b,texture(uCN,cloudRot(rb,-.4)*.8+vec2(.5,t*2e-6),bias+1.).a)-.5;
  float fw=fib>0.?(texture(uCN,vec2(rb.x*.7,rb.y*9.)+vec2(.37,.11),bias).g-.5)*fib*.7:0.; // fibres: the fine octaves are pulled apart across the wind by a quick read along it
  float n=0.; float wt=0.; float a=.5;
  for(int k=0;k<4;k++){
    float fk=float(k);
    float sc=exp2(fk)*(1.+.13*sin(fk*2.3+1.)); // a size that is not an exact doubling
    vec2 r=cloudRot((rb+vec2(0.,fw*step(1.5,fk)))*(1.+.3*fk*mix(1.,bank,.5))*sc*.5+wp*(.09-.015*fk)*mix(.35,1.,smoothstep(.3,.55,s)),(.9*fk+.35*fk*fk)*(1.-.9*fib));
    r+=vec2(.07*sin(t*5e-4*(1.+fk)+fk*1.7),.07*cos(t*4e-4*(1.+.7*fk)+fk))+vec2(fk*.173,fk*.311);
    vec4 tx=texture(uCN,r,bias); n+=a*(k==0?tx.r:k==1?tx.g:k==2?tx.b:tx.a); wt+=a; a*=.5; }
  n/=wt;
  n=clamp(.5+(n-.5)*2.4,0.,1.); // the octaves average toward .5: spread them, so a coverage threshold finds clouds and gaps (they had stayed under it)
  float th=mix(.8,.12,L.y)+(.5-bank)*.4*(1.-smoothstep(.85,1.,L.y))-.6*smoothstep(.85,1.,L.y), edge=mix(.19,.1,smoothstep(0.,.5,s))+.1*smoothstep(.5,1.,s)+.12*smoothstep(.45,.8,s); // the high cells are soft
  return smoothstep(th,th+edge*wide,n)*(.55+.45*n);
}
float cloudAt(vec2 q, int i, float bias){ return cloudDens(q,i,bias,1.); }
float cloudDepth(vec2 q, int i, float bias){ return cloudDens(q,i,bias,2.2); } // the body's depth toward the light: the coverage cut is nearly a step, so the surface density says in or out; this reads the same noise with a wide edge, so the thickness keeps growing inside the body
const float CLOUD_K=6.;
// the share of what lies behind a direction w that crosses the layers (stars, discs): exp of the optical depth in each layer's plane
float cloudT(vec3 w){
  float T=1.; int n=int(uCS.x); if(w.y<.01) return 1.;
  for(int i=0;i<${MAX_LAYERS};i++){ if(i>=n) break; vec4 L=uCL[i]; vec2 q=uEye.xz+w.xz*(L.x-dot(uEye,uEyeUp))/w.y;
    T*=mix(1.,exp(-3.*CLOUD_K*L.w*cloudAt(q,i,0.)),smoothstep(.01,.05,w.y)); } // a point of light needs far less cloud to vanish than a surface
  return T; }
// the share of the light from a body's direction l that reaches the real point p through the low layers (one tap each)
float cloudShade(vec3 p, vec3 l, float fp){
  float T=1.; int n=int(uCS.x); if(l.y<.03) return 1.;
  for(int i=0;i<${MAX_LAYERS};i++){ if(i>=n) break; vec4 L=uCL[i]; if(L.x>4000.||L.x<=p.y) continue; float d=(L.x-p.y)/l.y; vec3 q=p+l*d; float r=max(.15*d,fp); // the shadow's edge softens with the distance to the cloud (an extended light, a deep cloud): four taps about the point, a seventh of the way up
    float cv=.25*(cloudAt(q.xz+vec2(r,0.),i,2.)+cloudAt(q.xz-vec2(r,0.),i,2.)+cloudAt(q.xz+vec2(0.,r),i,2.)+cloudAt(q.xz-vec2(0.,r),i,2.));
    T*=exp(-CLOUD_K*L.w*cv); } // the DIRECT share: a thick deck leaves none (no shading, no shadows); the quarter it scatters through is the dome's, below
  return T; }
float cloudShade(vec3 p, vec3 l){ return cloudShade(p,l,0.); }
// everything that hides the key from a point, multiplied: ridge (the share of the key the land's horizon lets through), ink (the share the ink's own shadow takes), deck (cloudShade)
float vis(float ridge, float ink, float deck){ return ridge*(1.-ink)*deck; }
`;
var cloudSky = (moonk, glow) => `
const float MOONK=${moonk.toExponential(1)};
// the sun's light at a real point of a layer: the transmittance at that point's height and the sun's angle from that point's own up (the planet curves away under a far cloud), cut by the planet's shadow with its penumbra; one row per layer, by sqrt-spaced cosine
vec3 sunAtCloud(vec2 q, float h, int i){
  vec3 up=normalize(vec3(q.x,h+RPL,q.y)); float mu=clamp(dot(uSun,up),-1.,1.);
  return texture(uCT,vec2((sign(mu)*sqrt(abs(mu))+1.)*.5,(float(i)+.5)/${MAX_LAYERS}.)).rgb; }
float cloudHG(float c, float g){ return (1.-g*g)/(12.566*pow(1.+g*g-2.*g*c,1.5)); }
// X: the light from behind the clouds (the air, stars, discs); the clouds are laid over it from the highest layer down
vec3 cloudsOver(vec3 w, vec3 X){
  int n=int(uCS.x); if(n==0 || w.y<.01) return X;
  vec3 S0,T0,Ts0; float G0; airSky(uEyeUp,S0,T0,Ts0,G0);
  vec3 Sd,Td,Tsd; float Gd; airSky(w,Sd,Td,Tsd,Gd); // at dusk the far side has only the dome above; the band weighs in as the sun climbs
  vec3 amb=mix(S0,Sd,.7*smoothstep(.1,.4,uSun.y))+${glow};
  float cs=dot(w,uSun), wm=1.-smoothstep(.06,.1,uSun.y), cm=dot(w,-uSun);
  vec2 sx=uSun.xz/max(uSun.y,.12); sx+=normalize(uSun.xz+1e-4)*.6; sx*=min(1.,1.5/max(length(sx),1e-3)); // the light's slant, never less than a heap's own: even a noon sun is read from its side of the body
  for(int i=${MAX_LAYERS}-1;i>=0;i--){ if(i>=n) continue; vec4 L=uCL[i];
    float eh=dot(uEye,uEyeUp); float t=(L.x-eh)/w.y; float wl=w.y+.16*(1.-smoothstep(.3,.55,L.z)); vec2 q=uEye.xz+w.xz*(L.x-eh)/wl; // a heap has height: seen low, its sides do not flatten to a sheet
    float mb=clamp(-log2(w.y),0.,2.5)+(L.z>.5?.7:0.); // far and fine cells are read blurred, not as flecks
    float d=cloudAt(q,i,mb); float tau=CLOUD_K*L.w*d; float Tc=exp(-tau);
    Tc=mix(1.,Tc,smoothstep(.01,.05,w.y)); float fwT=fwidth(Tc); if(Tc-2.*fwT>.999) continue; // skip only where the whole 2x2 quad is clear: a branch that splits a quad leaves the texture reads after it without derivatives, and the edge dots
    float d1=cloudAt(q+sx*150.,i,mb), d2=cloudAt(q+sx*450.,i,mb);
    float d3=cloudAt(q+sx*1500.,i,mb), d4=cloudAt(q-sx*1200.+vec2(900.,0.),i,mb), cov=smoothstep(.15,1.,.5*(d3+d4+d)*min(L.w,1.)); // the deck: cloud far toward the sun and all around
    float e1=cloudDepth(q+sx*100.,i,mb), e2=cloudDepth(q+sx*300.,i,mb), e3=cloudDepth(q+sx*800.,i,mb), e4=cloudDepth(q+sx*1500.,i,mb), e5=cloudDepth(q+sx*3000.,i,mb); float od=1.3*(.3*e1+.3*e2+.3*e3+.25*e4+.15*e5); float s1=.04+.96*exp(-CLOUD_K*L.w*1.6*od)*(1.+.6*clamp(d-.5*(d1+d2),-.3,.3)*2.); // Beer on the sun's path (three taps toward it) and the thickness lost toward the sun: the sunward side is bright, the base and far side are in the body's shade
    float hg=cloudHG(cs,.72); float thin=1.-smoothstep(.02,.3,L.w); s1=mix(s1,1.,thin); // a thin layer scarcely shadows itself: its own optical depth scales the shade
    vec2 gr=vec2(cloudAt(q+vec2(90.,0.),i,mb)-d,cloudAt(q+vec2(0.,90.),i,mb)-d)/90.; vec3 nf=normalize(vec3(-gr.x*900.,.5+.5*(1.-min(d,1.)),-gr.y*900.)); float fc=mix(.45,1.,clamp(.5*(dot(nf,uSun)+1.),0.,1.)); fc=mix(1.,fc,smoothstep(.1,.6,d)*smoothstep(.02,.3,L.w)); // the face's turn to the sun, read from the density's slope: faces toward the sun stay bright, faces away fall to the shade, and the thin edge keeps its silver
    float mm=clamp(uMoon.y,-1.,1.); vec3 ma=texture(uCT,vec2((sign(mm)*sqrt(abs(mm))+1.)*.5,(float(i)+.5)/${MAX_LAYERS}.)).rgb; // the moon's light at this height, by its own height and phase (uMoon.w)
    float hh=(L.x-eh)*(2.*RPL+L.x+eh), rb=(RPL+eh)*w.y, tc=hh/(rb+sqrt(rb*rb+hh)); // where the ray meets the curved layer: the sun's reach is read there, not on the flat sheet (which puts a far cloud hundreds of km too far toward the sun)
    vec3 sa=sunAtCloud(w.xz*tc,L.x,i); sa=pow(max(sa,vec3(1e-6)),vec3(1.+.6*(1.-smoothstep(0.,.4,uSun.y)))); // the low sun's light is gold and orange: deepened, then the forward glow is eased so it does not burn to white
    float lo=1.-smoothstep(.0,.4,uSun.y); float sh=mix(s1,s1*s1,.8*lo); float lit=sh*fc*(1.2+3.*hg*(1.-.7*d)); float hi=smoothstep(.35,.7,uSun.y); lit=mix(.5,1.,hi)*lit/(1.+lit*.75*(1.-hi)); // a low sun raises the eye's exposure, so the lit term is halved and soft-capped there to keep the faces under the tone's shoulder (they read flat otherwise); a high sun leaves it whole, so the rims stay white
    vec3 C=sa*lit/PI + ma*MOONK*uMoon.w*wm*.12/PI + amb*(.55+.45*exp(-L.x/6000.))*(.85-.3*d)*1.2*(1.-.5*cov)*(1.-.6*wm); // the body takes the moon's light and the sky's, the edge no more (no term brightens thin cloud); at night the cloud is darker than the sky it hides // the sky's light at the cloud's height: thinner air aloft
    vec3 Sf,Tf,Tsf; float Gf; airLook(w,min(t,20000.),Sf,Tf,Tsf,Gf);
    X=Tc*X+(1.-Tc)*(Sf+Tf*C); }
  return X; }
`;
var CLOUD_NAMES = ["uCN", "uCL", "uCW", "uCF", "uCS", "uCT", "uCU"];

// src/ink/diag.ts
var errors = [];
if (typeof window !== "undefined") {
  window.addEventListener("error", (e) => {
    errors.push(`${e.message} (${e.filename ?? ""}:${e.lineno ?? 0})`);
  });
  window.addEventListener("unhandledrejection", (e) => {
    errors.push(`unhandledrejection: ${e.reason instanceof Error ? e.reason.message : String(e.reason)}`);
  });
}

// src/ink/field.ts
var LO = 0.8;
var HI = 1.25;
var CUT = 8;
var SOFT2 = 0.25;
var PEAK = 1024;

// src/ink/drops.ts
var GRAIN = 100;
var EDGE_ON = 0.12;
var STROKE_SPACING = 0.35;
var KNOTS = [0.1, 0.15, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 0.95, 1, 1.5, 2, 4, 8];

// src/ink/light.ts
var LUMA = [0.3, 0.59, 0.11];
var DEPTH_PX = 240;
var FACING = 1;
var SSS = {
  SIGMA: 5.5,
  TINT: 0.8,
  THICK: 0.4,
  STEPS: 32,
  REACH: 1.7,
  TAIL: 0.35,
  SPLIT: 0.8,
  GAIN: 1,
  GRAZE: 0.06,
  FLOOR: 0.1,
  BACK: 1.5,
  BEHIND: 0.55,
  G: 0.8,
  BOOST: 5
};
var SLOPE = 26;
var MOUND_FLAT = 0.03;

// src/ink/material.ts
var hex = (s) => [
  Number.parseInt(s.slice(1, 3), 16),
  Number.parseInt(s.slice(3, 5), 16),
  Number.parseInt(s.slice(5, 7), 16)
];
var pal = ([ground2, ink, gold, light, lost, shade, lightA, shadeA], add) => ({
  ground: hex(ground2),
  ink: hex(ink),
  gold: hex(gold),
  light: hex(light),
  lost: hex(lost),
  shade: hex(shade),
  lightA,
  shadeA,
  add
});
var palette = (name, day2, night2) => ({
  name,
  day: pal(day2, false),
  night: pal(night2, true)
});
var palettes = {
  gilded: palette(
    "Gilded glow",
    ["#fbf9f4", "#2b3527", "#bf861a", "#efc65a", "#6d7364", "#2b3527", 0.55, 0.22],
    ["#1d241b", "#f3eee4", "#f2c45e", "#fbe3a4", "#a9b09d", "#050704", 0.5, 0.8]
  ),
  water: palette(
    "Ink in water",
    ["#f4f5f2", "#1d2530", "#1d5596", "#7fb6e6", "#6e7780", "#1d2530", 0.5, 0.22],
    ["#0f151c", "#e2e8ee", "#9ccbfa", "#d0e8ff", "#8b96a1", "#010203", 0.45, 0.8]
  ),
  ember: palette(
    "Ember",
    ["#f8f2ec", "#2a2320", "#c0431a", "#f2944f", "#776c66", "#2a2320", 0.5, 0.22],
    ["#17110e", "#f0e5db", "#ff8b4a", "#ffc28c", "#a29286", "#030201", 0.5, 0.8]
  ),
  frost: palette(
    "Frost",
    ["#f2f6f7", "#22303a", "#1b76a0", "#86cfe9", "#6a7880", "#22303a", 0.5, 0.22],
    ["#0e181d", "#e4eef2", "#b6ebfd", "#e2f8ff", "#8ea0a8", "#010304", 0.42, 0.8]
  )
};
var BACK_THROUGH = 1.15;

// src/ink/sway.ts
var WIND_FLOATS = 12;
var GLSL_SWAY = `uniform vec4 uWind[3];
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

// src/ink/camera.ts
var TAU2 = Math.PI * 2;

// src/ink/view.ts
var GLSL_VIEW = `uniform vec4 uView[6];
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
var GLSL_FACING = `float viewCos(vec3 n, vec3 p){
  int v=int(uView[0].x);
  if(v==0) return 1.;
  vec3 e=v!=2 ? uView[4].xyz-p : uView[3].xyz;
  float l=length(e); if(l<=0.) l=1.;
  return clamp(dot(n,e)/l,-1.,1.);
}`;

// src/ink/resident.ts
var NOT = "-1.0e6";
var GLSL_REACH = `uniform float uReach[16];
const float KN[16]=float[16](${KNOTS.map((k) => k.toFixed(3)).join(",")});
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
var VS_PROJECT_PIECE = `#version 300 es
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
var VS_PROJECT_DROP = `#version 300 es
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

// src/ink/gl.ts
var LIGHTS = 8;
var GLOW_LEVELS = 1;
var FS_BUDGET = 1280 * 800 * 0.25;
var HARD_IN = 3;
var HARD_OUT = 2.5;
var RIDGE = 0.3;
var BULGE_REACH = 14;
var BULGE = 0.5;
var RELIEF_REACH = 1.3;
var HARD = `float hard(float d, float hw){ return d<hw ? 1.+${HARD_IN.toFixed(1)}*(1.-d/max(hw,1e-3)) : max(0., 1.-(d-hw)/${HARD_OUT.toFixed(1)}); }`;
var VS_FIELD = `#version 300 es
layout(location=0) in vec2 aCorner; layout(location=1) in vec4 aDrop; layout(location=2) in vec4 aCol; layout(location=3) in vec4 aMore; layout(location=4) in float aSec;
uniform vec2 uRes;
out vec2 vP; flat out float vSec; flat out vec4 vDrop; flat out vec4 vCol; flat out float vWarm; flat out vec2 vAns; flat out float vHw;
void main(){
  float cut=max(sqrt(aDrop.z)*${CUT.toFixed(1)}, aMore.w+${HARD_OUT.toFixed(1)}+1.);
  vec2 p=aDrop.xy+aCorner*cut; vP=p; vDrop=aDrop; vCol=aCol; vWarm=aMore.x; vAns=aMore.yz; vHw=aMore.w; vSec=aSec;
  gl_Position=vec4(p.x/uRes.x*2.-1., 1.-p.y/uRes.y*2., 0., 1.);
}`;
var FS_FIELD = `#version 300 es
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
var VS_PIECE = `#version 300 es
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
var FS_PIECE = `#version 300 es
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
var MESH_F = 2;
var DBG = typeof location !== "undefined" ? +(/debug=(\d+)/.exec(location.hash)?.[1] ?? 0) : 0;
var LENS_GLSL = `float lensAz0(){ return atan(-uCo.x,uCo.z); }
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
var FS_MESH = `#version 300 es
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
var F0 = 0.04;
var FRESNEL_POWER = 2;
var REFLECT = 1.2;
var GLINT = 0.5;
var GLOSS = 120;
var EXPOSURE = 0.85;
var SUN_RADIANCE = 14700;
var SUN_SET = -0.026;
var {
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
  BOOST: SSS_BOOST
} = SSS;
var FALL = "float fall(float u){ return u>=1. ? 0. : pow(1.-max(u,0.), 1.5); }";
var ADD = `vec4 added(vec3 c, float a, vec3 g){
  vec3 need=c*a/max(vec3(1e-3), 1.-g);
  float al=clamp(max(need.r, max(need.g, need.b)), 0., 1.);
  return vec4(min(g*al+c*a, vec3(al)), al); }`;
var SURF_LIGHT = 2.2;
var STAR_LIGHT = 0.2;
var MOON_SHARE = 25e-7;
var STAR_RAD = 3e-5;
var SKY_GLOW = 3e-8;
var PURKINJE = 0.7;
var DARK_LIFT = 0.3;
var AV_D = 32;
var AV_FAR = 2e4;
var AV_D0 = 2;
var AV_L = Math.log(1 + AV_FAR / AV_D0);
var AIR_HEAD = `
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
var AIR_MARCH = `${AIR_GLSL}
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
var AIR_TAIL = `vec3 airRay(vec3 v){ return normalize(uCr*v.x+uCu*v.y+uCo*v.z); }
// a surface at the compressed point P: its real distance from the eye (the compression undone) and the direction there
float realDist(vec3 P, out vec3 dir){ vec3 d=P-uEye; float r=max(length(d),1e-4); dir=d/r; return KC*(exp(min(r/KC,18.))-1.); }`;
var AIR_LOOK = `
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
var AIR = AIR_HEAD + AIR_MARCH + AIR_TAIL;
var AIR_READ = AIR_HEAD + AIR_LOOK + AIR_TAIL;
var FS_INK = `#version 300 es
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
float lum(vec3 c){ return dot(c, vec3(${LUMA.join(",")})); }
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
  // texel round each pixel (the explorer's 3 \xD7 3 tap), so the edge is soft and even, not stepped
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
  // Soft ink is a mound (a bead of mercury): a drop's field is q/r\xB2, so 1/\u221AF is how far out its radius a point lies, and a sphere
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
var SAFE = `
bool nonFinite(float x){ return (floatBitsToUint(x)&0x7f800000u)==0x7f800000u; }
float finite(float x){ return nonFinite(x) ? ((floatBitsToUint(x)&0x007fffffu)!=0u || x<0. ? 0. : 65504.) : x; }
vec3 finite(vec3 x){ return vec3(finite(x.r),finite(x.g),finite(x.b)); }`;
var MOON_DISC = MOON_SHARE * SUN_RADIANCE * 0.12;
var MOON_SCREEN = 0.9;
var SUN_SCREEN = 2.5;
var MOON_GLSL = `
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
var FS_SKY = `#version 300 es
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
var FS_AIRVOL = `#version 300 es
precision highp float;
in vec2 vUv; uniform vec4 uSlice; // x: the real distance (negative: to the top of the air), y: 1 for the radiance buffer's air (the moon's light too)
${AIR}
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2;
void main(){ float az=(vUv.x-.5)*2.*PI, d=sign(vUv.y-.5)*pow(2.*abs(vUv.y-.5),2.)*(PI/2.-eyeDip()), e=d+eyeDip();
  vec3 w=vec3(cos(e)*sin(az), sin(e), cos(e)*cos(az)); vec3 S,T,Ts; float G;
  if(uSlice.y>.5) airAll(w,uSlice.x,S,T,Ts,G); else airAlong(w,uSlice.x,S,T,Ts,G);
  o0=vec4(S,G); o1=vec4(T,1.); o2=vec4(Ts,1.); }`;
var DEBUG_NAN = typeof location !== "undefined" && /nan/.test(location.hash);
var FS_TONE = `#version 300 es
precision highp float;
in vec2 vUv; uniform sampler2D uT; uniform float uPur; out vec4 o;
${SAFE}
void main(){ vec4 t=texture(uT,vUv);
  ${DEBUG_NAN ? "bool nn=false, ii=false; for(int k=0;k<4;k++){ float x=t[k]; if(nonFinite(x)){ if((floatBitsToUint(x)&0x007fffffu)!=0u) nn=true; else ii=true; } } if(nn){ o=vec4(1.,0.,1.,1.); return; } if(ii){ o=vec4(0.,1.,1.,1.); return; }" : ""}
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
var FS_LIGHT = `#version 300 es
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
var AIR_NAMES = [
  ...CLOUD_NAMES,
  "uCam",
  "uEye",
  "uEyeUp",
  "uCr",
  "uCu",
  "uCo",
  "uSun",
  "uMoon",
  "uMoonD",
  "uMoonKey",
  "uRing",
  "uMoonMap",
  "uAP",
  "uRad",
  "uE",
  "uLP",
  "uAV",
  "uAVT",
  "uSK",
  "uSKT",
  "uSKS"
];
var NO_WIND = new Float32Array(WIND_FLOATS);

// src/phylomorph/body.ts
var qrot = (q, v) => {
  const [x, y, z, w] = q;
  const cx = y * v[2] - z * v[1] + w * v[0];
  const cy = z * v[0] - x * v[2] + w * v[1];
  const cz = x * v[1] - y * v[0] + w * v[2];
  return [v[0] + 2 * (y * cz - z * cy), v[1] + 2 * (z * cx - x * cz), v[2] + 2 * (x * cy - y * cx)];
};
var yawQ = (a) => [0, Math.sin(a / 2), 0, Math.cos(a / 2)];
function fk(body2, pose, yaw = 0, shift = [0, 0]) {
  const NB = body2.h.bones.length;
  const wp = [];
  const wq = [];
  const dq = new Float32Array(NB * 8);
  const { rest } = body2;
  const { q } = pose;
  const R = yawQ(yaw);
  const at2 = qrot(R, pose.p);
  for (let i = 0; i < NB; i++) {
    const x = rest[i * 3] ?? 0;
    const y = rest[i * 3 + 1] ?? 0;
    const z = rest[i * 3 + 2] ?? 0;
    const bx = q[i * 4] ?? 0;
    const by = q[i * 4 + 1] ?? 0;
    const bz = q[i * 4 + 2] ?? 0;
    const bw = q[i * 4 + 3] ?? 1;
    const par = body2.h.parents[i] ?? -1;
    const pq = par < 0 ? R : wq[par];
    const ax = pq[0];
    const ay = pq[1];
    const az = pq[2];
    const aw = pq[3];
    const rx = aw * bx + ax * bw + ay * bz - az * by;
    const ry = aw * by - ax * bz + ay * bw + az * bx;
    const rz = aw * bz + ax * by - ay * bx + az * bw;
    const rw = aw * bw - ax * bx - ay * by - az * bz;
    wq[i] = [rx, ry, rz, rw];
    let px = at2[0] + shift[0];
    let py = at2[1];
    let pz = at2[2] + shift[1];
    if (par >= 0) {
      const pp = wp[par];
      const vx = x - (rest[par * 3] ?? 0);
      const vy = y - (rest[par * 3 + 1] ?? 0);
      const vz = z - (rest[par * 3 + 2] ?? 0);
      const cx2 = ay * vz - az * vy + aw * vx;
      const cy2 = az * vx - ax * vz + aw * vy;
      const cz2 = ax * vy - ay * vx + aw * vz;
      px = pp[0] + (vx + 2 * (ay * cz2 - az * cy2));
      py = pp[1] + (vy + 2 * (az * cx2 - ax * cz2));
      pz = pp[2] + (vz + 2 * (ax * cy2 - ay * cx2));
    }
    wp[i] = [px, py, pz];
    const cx = ry * z - rz * y + rw * x;
    const cy = rz * x - rx * z + rw * y;
    const cz = rx * y - ry * x + rw * z;
    const tx = px - (x + 2 * (ry * cz - rz * cy));
    const ty = py - (y + 2 * (rz * cx - rx * cz));
    const tz = pz - (z + 2 * (rx * cy - ry * cx));
    const k = i * 8;
    dq[k] = rx;
    dq[k + 1] = ry;
    dq[k + 2] = rz;
    dq[k + 3] = rw;
    dq[k + 4] = (tx * rw + ty * rz - tz * ry) * 0.5;
    dq[k + 5] = (-tx * rz + ty * rw + tz * rx) * 0.5;
    dq[k + 6] = (tx * ry - ty * rx + tz * rw) * 0.5;
    dq[k + 7] = (-tx * rx - ty * ry - tz * rz) * 0.5;
  }
  return { wp, wq, dq };
}
function skinned(m, sk, out, breath2 = 0, fit) {
  const DQ = sk.dq;
  const n = m.pos.length / 3;
  const growth = breath2 * 1e-5;
  const from = fit ? (1 - fit.amount) * 1e-5 : 0;
  const to = fit ? fit.amount * 1e-5 : 0;
  for (let v = 0; v < n; v++) {
    const b0 = (m.skinI[v * 4] ?? 0) * 8;
    let rx = 0;
    let ry = 0;
    let rz = 0;
    let rw = 0;
    let dx = 0;
    let dy = 0;
    let dz = 0;
    let dw = 0;
    for (let k = 0; k < 4; k++) {
      const w0 = (m.skinW[v * 4 + k] ?? 0) / 255;
      if (!w0) continue;
      const b = (m.skinI[v * 4 + k] ?? 0) * 8;
      const dot2 = (DQ[b] ?? 0) * (DQ[b0] ?? 0) + (DQ[b + 1] ?? 0) * (DQ[b0 + 1] ?? 0) + (DQ[b + 2] ?? 0) * (DQ[b0 + 2] ?? 0) + (DQ[b + 3] ?? 0) * (DQ[b0 + 3] ?? 0);
      const w = dot2 < 0 ? -w0 : w0;
      rx += (DQ[b] ?? 0) * w;
      ry += (DQ[b + 1] ?? 0) * w;
      rz += (DQ[b + 2] ?? 0) * w;
      rw += (DQ[b + 3] ?? 0) * w;
      dx += (DQ[b + 4] ?? 0) * w;
      dy += (DQ[b + 5] ?? 0) * w;
      dz += (DQ[b + 6] ?? 0) * w;
      dw += (DQ[b + 7] ?? 0) * w;
    }
    const l = Math.hypot(rx, ry, rz, rw) || 1;
    rx /= l;
    ry /= l;
    rz /= l;
    rw /= l;
    dx /= l;
    dy /= l;
    dz /= l;
    dw /= l;
    const i = v * 3;
    const px = (m.pos[i] ?? 0) + (m.breath?.[i] ?? 0) * growth + (fit?.from[i] ?? 0) * from + (fit?.to[i] ?? 0) * to;
    const py = (m.pos[i + 1] ?? 0) + (m.breath?.[i + 1] ?? 0) * growth + (fit?.from[i + 1] ?? 0) * from + (fit?.to[i + 1] ?? 0) * to;
    const pz = (m.pos[i + 2] ?? 0) + (m.breath?.[i + 2] ?? 0) * growth + (fit?.from[i + 2] ?? 0) * from + (fit?.to[i + 2] ?? 0) * to;
    const cx = ry * pz - rz * py + rw * px;
    const cy = rz * px - rx * pz + rw * py;
    const cz = rx * py - ry * px + rw * pz;
    out[v * 3] = px + 2 * (ry * cz - rz * cy) + 2 * (rw * dx - dw * rx + ry * dz - rz * dy);
    out[v * 3 + 1] = py + 2 * (rz * cx - rx * cz) + 2 * (rw * dy - dw * ry + rz * dx - rx * dz);
    out[v * 3 + 2] = pz + 2 * (rx * cy - ry * cx) + 2 * (rw * dz - dw * rz + rx * dy - ry * dx);
  }
  return out;
}

// src/arising/playback.ts
var FLESH = 0.13;
var ONE = 32767;
var PLACES = [-1.2, -0.6, 0, 0.6, 1.2].flatMap(
  (east) => [-1.2, -0.6, 0, 0.6, 1.2].map((south) => [east, south])
);
var bodySum = (rest) => Math.round(1e3 * rest.reduce((a, b) => a + Math.abs(b), 0));
var fkOf = (frame, root, q) => fk({ rest: frame.rest, h: { bones: frame.parents, parents: frame.parents } }, { p: root, q });
function blend(a, b, share, joints, out) {
  for (const joint of joints) {
    const i = 4 * joint;
    const dot2 = a[i] * b[i] + a[i + 1] * b[i + 1] + a[i + 2] * b[i + 2] + a[i + 3] * b[i + 3];
    const s = dot2 < 0 ? -share : share;
    let size = 0;
    for (let k = i; k < i + 4; k++) {
      const v = a[k] * (1 - share) + b[k] * s;
      out[k] = v;
      size += v * v;
    }
    size = Math.sqrt(size) || 1;
    for (let k = i; k < i + 4; k++) out[k] = out[k] / size;
  }
}
function played(frame, bytes) {
  const length = new DataView(bytes.buffer, bytes.byteOffset).getUint32(0, true);
  const words = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + length)));
  const count = words.moments;
  const start = bytes.byteOffset + 4 + 4 * Math.ceil(length / 4);
  const size = start - bytes.byteOffset + 16 * count + 8 * words.moving.length * count;
  if (words.joints !== frame.parents.length || bytes.byteLength < size)
    throw new Error(
      `The motion is for ${words.joints} joints in ${size} bytes; the body has ${frame.parents.length}, and ${bytes.byteLength} bytes came. Run npm run arising.`
    );
  const times = new Float32Array(bytes.buffer, start, count);
  const roots = new Float32Array(bytes.buffer, start + 4 * count, 3 * count);
  const steps = new Int16Array(bytes.buffer, start + 16 * count, 4 * words.moving.length * count);
  const base = new Float32Array(4 * words.joints);
  const moving = new Set(words.moving);
  let next = 0;
  for (let i = 0; i < words.joints; i++) {
    if (moving.has(i)) continue;
    base.set(words.still.slice(next, next + 4), 4 * i);
    next += 4;
  }
  const moments2 = Array.from({ length: count }, () => base.slice());
  words.moving.forEach((joint, j) => {
    for (let k = 0; k < 4; k++) {
      let sum = 0;
      for (let m = 0; m < count; m++) {
        sum = (sum + steps[(4 * j + k) * count + m] + 32768 & 65535) - 32768;
        moments2[m][4 * joint + k] = sum / ONE;
      }
    }
  });
  const root = (m) => [roots[3 * m], roots[3 * m + 1], roots[3 * m + 2]];
  const rests = moments2.map((one, m) => {
    const after = moments2[m + 1];
    return !after || one.every((x, i) => x === after[i]) && root(m).every((x, k) => x === root(m + 1)[k]);
  });
  const held = [];
  const q = base.slice();
  const bonesAt = (t) => {
    let [low, high] = [0, count - 1];
    while (low < high) {
      const middle = low + high + 1 >> 1;
      if (times[middle] <= t) low = middle;
      else high = middle - 1;
    }
    if (rests[low]) {
      held[low] ??= fkOf(frame, [...root(low)], moments2[low]);
      return held[low];
    }
    const share = (t - times[low]) / (times[low + 1] - times[low]);
    blend(moments2[low], moments2[low + 1], share, words.moving, q);
    const to = root(low + 1);
    const at2 = root(low).map((x, k) => x + (to[k] - x) * share);
    return fkOf(frame, at2, q);
  };
  const { made, long, stretches, floating } = words;
  return {
    ...{ made, long, stretches, floating, moments: count },
    /** t: seconds since they began the first pose */
    at(t) {
      let left = t - long * Math.floor(t / long);
      const bones = bonesAt(left);
      let stretch = stretches[0];
      for (const one of stretches) {
        stretch = one;
        if (left < one.long) break;
        left -= one.long;
      }
      const amount = stretch.route && stretch.long ? Math.min(1, left / stretch.long) : 0;
      return { bones, from: stretch.from, to: stretch.to, amount };
    }
  };
}

// src/arising/bodies.js
var CIRCLE = 9;
var FINE = 1e-5;
var bodyWGSL = (bones) => (
  /* wgsl */
  `
struct Bodily {
  foot: vec4f,     // what a place of the body is over (east, up, north, from the Eye); w: how deep they have breathed
  middle: vec4f,   // of them as they are now, from the Eye, and metres from it to their furthest
  shapes: vec4f,   // x: how far from the pose they leave to the one they go to
  bones: array<mat2x4f, ${bones}>,
}
@group(1) @binding(0) var<uniform> body: Bodily;
/** what carries a place: its four joints' turns and moves, by their shares (as dual quaternions; body.ts, skinned) */
fn carrier(joints: vec4u, shares: vec4f) -> mat2x4f {
  let first = body.bones[joints.x];
  var all = first * shares.x;
  for (var k = 1u; k < 4u; k++) {
    let one = body.bones[joints[k]];
    all += one * select(shares[k], -shares[k], dot(one[0], first[0]) < 0.0);
  }
  return all * (1.0 / length(all[0]));
}
fn turnedBy(by: mat2x4f, v: vec3f) -> vec3f {
  let c = cross(by[0].xyz, cross(by[0].xyz, v) + by[0].w * v);
  return (v + 2.0 * c) * vec3f(1.0, 1.0, -1.0);
}
/** a place at rest where it is now, from the Eye. The bones were made standing on the ground (grounded.ts), and they
 *  are all that says where the flesh is */
fn carried(by: mat2x4f, p: vec3f) -> vec3f {
  let along = 2.0 * (by[0].w * by[1].xyz - by[1].w * by[0].xyz + cross(by[0].xyz, by[1].xyz));
  let at = turnedBy(by, p) + along * vec3f(1.0, 1.0, -1.0);
  return body.foot.xyz + at;
}
`
);
function otherwise(person, made, rest, surface) {
  const round = (of) => JSON.stringify([of.x, of.z, of.facing, of.round]);
  if (round(made) !== round(person)) return "another person or round";
  if (Math.abs(made.body - bodySum(rest)) > 2) return "another body";
  const off2 = Math.max(...PLACES.map(([east, south], i) => Math.abs(surface(east, south) - made.ground[i])));
  return off2 < 5e-3 ? "" : `ground up to ${(100 * off2).toFixed(1)} cm from this`;
}
function said(person, floating, given2, surface, rocks) {
  const { x, z, width: width2 } = person;
  const who = `The person at ${x.toFixed(1)} m east, ${(-z).toFixed(1)} m north`;
  for (const { pose, bearer, gap } of floating)
    message(
      `${who}: in ${pose} their ${bearer} is ${(100 * gap).toFixed(1)} cm off ${bearer.startsWith("hand") ? "their knee" : "the ground"}.`
    );
  const rock = rocks.find((r) => Math.hypot(r.x - x, r.z - z) < (width2 + r.width) / 2);
  if (rock)
    message(
      `${who} stands where a rock is (${rock.width.toFixed(1)} m wide): their body is not laid on it. Move them.`
    );
  const wet = [-0.5, 0, 0.5].some(
    (east) => [-0.5, 0, 0.5].some(
      (south) => given2.water(x + east * width2, -z - south * width2) > given2.height(x, -z) + surface(east * width2, south * width2)
    )
  );
  if (wet) message(`${who} stands in water: their body is laid on the ground under it. Move them.`);
}
function surfaceOf2(given2, { x, z }) {
  if (!given2) throw new Error("Bodies: set the land (setLand) before their moves are given (play).");
  const floor = given2.height(x, -z);
  return (east, south) => given2.height(x + east, -z - south) - floor;
}
var FAR2 = 150;
function createBodies({ device, stats, pictureValues }, { people, bin, still, rocks, state }) {
  const left = people.map(() => 0);
  const stopped = people.map(() => false);
  const gpu = allocator(device, stats);
  const layout = device.createBindGroupLayout({
    entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: {} }]
  });
  const sized = ([start, count], Kind) => {
    if (start + count * Kind.BYTES_PER_ELEMENT > bin.byteLength)
      throw new Error(
        `people.bin holds ${bin.byteLength} bytes, too few for things.json's people. Run npm run arising.`
      );
    return new Kind(bin, start, count);
  };
  const joints = Math.max(1, ...people.map((one) => one.rig.parents.length));
  const NUMBERS = 12 + 8 * joints;
  const all = people.map((person) => {
    const { runs } = person;
    const frame = { rest: sized(person.rig.rest, Float32Array), parents: person.rig.parents };
    const moves = played(frame, sized(person.opens, Uint8Array));
    const uniform = gpu.buffer({
      label: "Arising body",
      size: 4 * NUMBERS,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
    });
    return {
      ...{ person, runs, uniform, frame, moves },
      /** whether all of their moves has come */
      whole: false,
      bound: device.createBindGroup({ layout, entries: [{ binding: 0, resource: { buffer: uniform } }] }),
      values: new Float32Array(NUMBERS),
      /** where in their moves they are, on the way to the pose they were given */
      follows: createFollowing(person.round, moves.stretches),
      /** how long they have lived, which their breath goes by, seconds */
      lived: 0,
      hidden: false,
      now: (
        /** @type {Now|null} */
        null
      )
    };
  });
  let land = (
    /** @type {import('./ground.js').Ground|null} */
    null
  );
  let clock = NaN;
  function place2(one) {
    if (!land) throw new Error("Bodies: set the land (setLand) before they are drawn.");
    const { person } = one;
    const { bones, from, to, amount } = one.moves.at(one.follows.at());
    let [w, e, n, s, top, far2] = [Infinity, -Infinity, -Infinity, Infinity, -Infinity, 0];
    for (const [x, y, z] of bones.wp) {
      [w, e, s, n] = [Math.min(w, x), Math.max(e, x), Math.min(s, -z), Math.max(n, -z)];
      top = Math.max(top, y);
    }
    const [a, b] = [person.shapes[from], person.shapes[to]];
    const [east, north] = [person.x + (w + e) / 2, -person.z + (s + n) / 2];
    const up = land.height(person.x, -person.z) - land.eye;
    const height = top + FLESH;
    const foot = [person.x, up, -person.z];
    const middle = [east, up + height / 2, north];
    for (const [x, y, z] of bones.wp)
      far2 = Math.max(far2, Math.hypot(foot[0] + x - east, foot[1] + y - middle[1], foot[2] - z - north));
    const old = one.now;
    const moved = !old || old.dq.some((x, i) => x !== bones.dq[i]);
    const breath2 = 0.5 - 0.5 * Math.cos(2 * Math.PI * one.lived / CIRCLE);
    one.now = {
      ...{ t: one.lived, foot, middle, reach: far2 + FLESH, height, width: Math.max(e - w, n - s) + 2 * FLESH },
      ...{ from: a, to: b, amount, breath: breath2, dq: bones.dq, turns: (old?.turns ?? 0) + Number(moved) }
    };
    one.values.set([...foot, breath2, ...middle, far2 + FLESH, amount]);
    one.values.set(bones.dq, 12);
    device.queue.writeBuffer(one.uniform, 0, one.values);
    stats.uploadedBytes += one.values.byteLength;
  }
  function last(i) {
    const found = all[i]?.now;
    if (!found) throw new Error(`Bodies: person ${i} is asked for before they were placed.`);
    return found;
  }
  function now(i) {
    const one = all[i];
    if (one && one.now?.t !== one.lived) place2(one);
    return last(i);
  }
  function carry(i, mesh) {
    const { foot, dq } = now(i);
    const out = skinned(
      mesh,
      /** @type {any} */
      { dq },
      new Float32Array(mesh.pos.length),
      0
    );
    for (let k = 0; k < out.length; k += 3) {
      out[k + 1] += foot[1];
      out[k] += foot[0];
      out[k + 2] = foot[2] - out[k + 2];
    }
    return out;
  }
  const chakras = people.map(({ within }) => ({
    pos: Float32Array.from(within.chakras.flatMap((one) => one.at)),
    skinI: Uint8Array.from(within.chakras.flatMap((one) => one.joints)),
    skinW: Uint8Array.from(within.chakras.flatMap((one) => one.shares))
  }));
  return {
    layout,
    code: bodyWGSL(joints),
    bound: (i) => all[i].bound,
    now,
    last,
    /** Whether nearer land hides all they go over. */
    hidden: (i) => all[i].hidden,
    /** Where they are at this picture. @param {(i: number) => boolean} seen whether a person shows; one who does not is left
     * as they were, and is where they should be when they next show */
    step(seen) {
      const { 17: at2 } = pictureValues();
      const gone = Number.isNaN(clock) ? 0 : Math.max(0, at2 - clock);
      clock = at2;
      const { poses } = state();
      all.forEach((one, i) => {
        const { x, z } = one.person;
        one.follows.take(poses[i]);
        if (!still() && !stopped[i] && Math.hypot(x, z) <= FAR2) {
          one.lived += gone;
          if (one.whole) one.follows.go(gone);
        }
        if (seen(i)) now(i);
      });
    },
    left,
    stopped,
    /** The land they stand on. @param {import('./ground.js').Ground} given */
    setLand(given2) {
      land = given2;
      for (const one of all) {
        const { x, z, width: width2, height } = one.person;
        one.hidden = given2.hides(x, -z, width2 / 2, given2.height(x, -z) - given2.eye + height);
        const surface = surfaceOf2(given2, one.person);
        const other = otherwise(one.person, one.moves.made, one.frame.rest, surface);
        if (other)
          message(`The motion of the person at ${x.toFixed(1)} m east was made for ${other}. Run npm run arising.`);
        said(one.person, one.moves.floating, given2, surface, rocks);
        place2(one);
      }
    },
    /** All of their moves, motion.bin's, once it has come. @param {ArrayBuffer} motion */
    play(motion) {
      for (const one of all) {
        const [start, count] = one.person.motion;
        if (start + count > motion.byteLength)
          throw new Error(`motion.bin holds ${motion.byteLength} bytes, too few. Run npm run arising.`);
        const moves = played(one.frame, new Uint8Array(motion, start, count));
        const made = moves.made.key === one.moves.made.key ? "" : "another build of the scene";
        const other = otherwise(one.person, moves.made, one.frame.rest, surfaceOf2(land, one.person)) || made;
        if (other) {
          message(`motion.bin was made for ${other}: they stay in the pose they open in. Run npm run arising.`);
          continue;
        }
        one.moves = moves;
        one.whole = true;
      }
    },
    /** Their chakras' places, the lowest first. @param {number} i @returns {number[][]} */
    chakras(i) {
      const at2 = carry(i, chakras[i]);
      return people[i].within.chakras.map((_, k) => [
        ...at2.subarray(3 * k, 3 * k + 3)
      ]);
    },
    /** Their whole surface: each corner's place, the triangles, and which corners are clothes. @param {number} i */
    surface(i) {
      const { runs, person } = all[i];
      const { from, to, amount, breath: breath2 } = now(i);
      const pos = sized(runs.places, Float32Array).slice();
      const [breaths, shapes] = [sized(runs.breath, Int16Array), sized(runs.shapes, Int16Array)];
      const [a, b] = [from, to].map((shape) => 4 * person.corners * shape);
      for (let v = 0; v < person.corners; v++)
        for (let k = 0; k < 3; k++) {
          const at2 = 4 * v + k;
          pos[3 * v + k] += FINE * (breath2 * breaths[at2] + (1 - amount) * shapes[a + at2] + amount * shapes[b + at2]);
        }
      const facings = sized(runs.facings, Int8Array);
      return {
        at: carry(i, { pos, skinI: sized(runs.joints, Uint8Array), skinW: sized(runs.shares, Uint8Array) }),
        triangles: sized(runs.triangles, Uint16Array),
        cloth: (v) => facings[4 * v + 3] < 0
      };
    },
    /** Where each of them is, as touched.js takes it: Landfall's coordinates, how tall they are now and how wide. */
    stand: () => all.map(({ now: is }) => {
      if (!is) throw new Error("Bodies: they are asked for before they were placed.");
      return { x: is.middle[0], z: -is.middle[2], height: is.height, width: is.width };
    }),
    destroy() {
      for (const { uniform } of all) gpu.free(uniform);
    }
  };
}

// src/sound/bells/math.ts
var LN10002 = Math.log(1e3);
var gammaFromT60 = (t60) => LN10002 / t60;
var cxPolar = (mag, ph) => ({ re: mag * Math.cos(ph), im: mag * Math.sin(ph) });
var cxMag = (c) => Math.hypot(c.re, c.im);
var cxScale = (c, k) => ({ re: c.re * k, im: c.im * k });
var cxAdd = (a, b) => ({ re: a.re + b.re, im: a.im + b.im });
var dbToLin = (db) => 10 ** (db / 20);
var linToDb = (x) => 20 * Math.log10(Math.max(x, 1e-12));
var clamp = (x, lo, hi) => Math.max(lo, Math.min(x, hi));
function at(xs, i) {
  const v = xs[i];
  if (v === void 0) throw new RangeError(`index ${i} outside 0..${xs.length - 1}`);
  return v;
}
function hashString2(str) {
  let h1 = 3735928559 ^ str.length;
  let h2 = 1103547991 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ h1 >>> 16, 2246822507) ^ Math.imul(h2 ^ h2 >>> 13, 3266489909);
  h2 = Math.imul(h2 ^ h2 >>> 16, 2246822507) ^ Math.imul(h1 ^ h1 >>> 13, 3266489909);
  return h1 >>> 0 ^ (h2 & 2097151) * 4294967296 >>> 0;
}
function rng2(seed, stream) {
  let a = hashString2(stream === void 0 ? String(seed) : `${seed}/${stream}`) >>> 0;
  const next = () => {
    a = a + 1831565813 >>> 0;
    let t = a;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  return Object.assign(next, {
    signed: () => next() * 2 - 1,
    normal: () => (next() + next() + next() + next() - 2) * Math.sqrt(3)
  });
}

// src/sound/bells/room.ts
var ROOMS = {
  small: { t60: 0.7, pre: 6e-3, early: 6, bright: 6e3 },
  hall: { t60: 2.6, pre: 0.018, early: 9, bright: 4200 },
  temple: { t60: 6.5, pre: 0.035, early: 12, bright: 3e3 }
};

// src/sound/body/engine.ts
var DT = 0.01;
var FREF = 0.25;
var TAU3 = Math.PI * 2;
var SQ = Math.sqrt(DT);
var alpha = (tau) => 1 - Math.exp(-DT / tau);
var smooth3 = (x) => x <= 0 ? 0 : x >= 1 ? 1 : x * x * x * (x * (6 * x - 15) + 10);
var bump = (x) => x <= 0 || x >= 1 ? 0 : 16 * x * x * (1 - x) * (1 - x);
var N = 1024;
function table(f) {
  const g = new Float64Array(N + 1);
  const G = new Float64Array(N + 1);
  for (let i = 0; i <= N; i++) g[i] = f(i / N);
  for (let i = 1; i <= N; i++) G[i] = at(G, i - 1) + (at(g, i) + at(g, i - 1)) / (2 * N);
  const total = at(G, N);
  for (let i = 0; i <= N; i++) {
    g[i] = at(g, i) / total;
    G[i] = at(G, i) / total;
  }
  return { g, G };
}
var SHAPES = {
  balanced: table((u) => u * u * (1 - u) * (1 - u)),
  passive: table((u) => u ** 1.5 * (1 - u) ** 4),
  sustained: table((u) => smooth3(u / 0.22) * smooth3((1 - u) / 0.22)),
  double: table((u) => 0.6 * bump(u / 0.56) + 0.45 * bump((u - 0.44) / 0.56))
};
function look(a, u) {
  const x = clamp(u, 0, 1) * N;
  const i = Math.min(N - 1, Math.floor(x));
  return at(a, i) + (at(a, i + 1) - at(a, i)) * (x - i);
}
var LEVELS = [
  "arousal",
  "respiratoryDrive",
  "cardiacActivation",
  "vagalModulation",
  "muscleTension",
  "restlessness"
];
var GLIDE = {
  arousal: 20,
  respiratoryDrive: 15,
  cardiacActivation: 15,
  vagalModulation: 15,
  muscleTension: 30,
  restlessness: 20
};
var RESTING = {
  arousal: 0.25,
  respiratoryDrive: 0.25,
  cardiacActivation: 0.25,
  vagalModulation: 0.65,
  muscleTension: 0.2,
  restlessness: 0.15
};
var UNIT = [0, 1];
var RANGE = {
  arousal: UNIT,
  respiratoryDrive: UNIT,
  cardiacActivation: UNIT,
  vagalModulation: UNIT,
  muscleTension: UNIT,
  restlessness: UNIT,
  depth: [0.15, 1],
  nasalMix: UNIT,
  meanRate: [40, 130],
  rmssd: [0, 100],
  coherence: UNIT
};
var TIMING_MIN = [0.5, 0, 0.5, 0];
var TIMING_MAX = 30;
function check(key, v) {
  const num = (x, lo, hi) => typeof x === "number" && Number.isFinite(x) && x >= lo && x <= hi;
  let ok;
  if (key === "timing")
    ok = Array.isArray(v) && v.length === 4 && v.every((x, i) => num(x, at(TIMING_MIN, i), TIMING_MAX));
  else if (key === "inhaleShape" || key === "exhaleShape") ok = typeof v === "string" && Object.hasOwn(SHAPES, v);
  else ok = num(v, RANGE[key][0], RANGE[key][1]);
  if (!ok) throw new RangeError(`not a valid ${key}: ${JSON.stringify(v)}`);
}
function identity(seed) {
  const r = rng2(seed, "identity");
  const near2 = (mean, sd, digits) => +(mean + sd * clamp(r.normal(), -2, 2)).toFixed(digits);
  return {
    restingHeartRate: near2(65, 3, 0),
    restingBreathRate: near2(12, 0.8, 1),
    restingDepth: near2(0.6, 0.04, 2),
    baselineRmssd: near2(40, 5, 0),
    couplingSensitivity: near2(1, 0.06, 2),
    tractScale: near2(1, 0.04, 2),
    heartResonanceScale: near2(1, 0.05, 2),
    nasalPreference: near2(0.85, 0.05, 2)
  };
}
var NATURAL = {
  arousal: () => RESTING.arousal,
  respiratoryDrive: () => RESTING.respiratoryDrive,
  cardiacActivation: () => RESTING.cardiacActivation,
  vagalModulation: () => RESTING.vagalModulation,
  muscleTension: () => RESTING.muscleTension,
  restlessness: () => RESTING.restlessness,
  timing: (b, id) => {
    const rate = clamp(id.restingBreathRate + 8 * (b.arousal - 0.25) + 10 * (b.respiratoryDrive - 0.25), 4, 24);
    const cycle2 = 60 / rate;
    const pause = 0.08 * cycle2;
    const active = cycle2 - pause;
    return [active * 0.42, 0, active * 0.58, pause];
  },
  depth: (b, id) => clamp(id.restingDepth + 0.3 * (b.respiratoryDrive - 0.25), 0.15, 1),
  inhaleShape: () => "balanced",
  exhaleShape: () => "passive",
  nasalMix: (b, id) => clamp(id.nasalPreference - 0.6 * Math.max(0, b.respiratoryDrive - 0.5), 0, 1),
  meanRate: (b, id) => id.restingHeartRate + 24 * (b.arousal - 0.25) + 16 * (b.cardiacActivation - 0.25),
  rmssd: (b, id) => id.baselineRmssd * (0.25 + 1.15 * b.vagalModulation),
  coherence: (b, id) => clamp(b.vagalModulation * id.couplingSensitivity, 0, 1)
};
function rmssd(a) {
  if (a.length < 2) return 0;
  let s = 0;
  for (let i = 1; i < a.length; i++) s += (at(a, i) - at(a, i - 1)) ** 2;
  return Math.sqrt(s / (a.length - 1));
}
var A_RATE = alpha(5);
var A_RSA = alpha(0.8);
var A_SCALE = alpha(8);
var A_DRIFT = alpha(30);
var INTERVAL_MIN = 430;
var INTERVAL_MAX = 1580;
var Body = class _Body {
  seed;
  identity;
  given = {};
  fixedScale;
  air;
  // one random stream per aspect, so using or skipping one never shifts another
  rTiming;
  rDepth;
  rHeart;
  rStrength;
  rDrift;
  n = 0;
  time = 0;
  events = [];
  // breath
  z = { dur: 0, depth: 0, ratio: 0, pause: 0 };
  driftBreath = 0;
  phases = [];
  pi = 0;
  phaseStart = 0;
  x = 0;
  flow = 0;
  phaseNow = "inhale";
  /** no breathing: each breath planned is a rest */
  still = false;
  // heart
  driftRate = 0;
  rate0;
  interval;
  phi;
  rsa = 0;
  lf;
  slow = 0;
  jitter = 0;
  lastBeat = null;
  cur = null;
  prev = null;
  pendingS2 = [];
  scale = 0;
  scaleTarget = 0;
  unitRmssd = 0;
  calibrated = "";
  constructor(seed, init = {}) {
    this.seed = seed;
    this.identity = identity(seed);
    this.set(init.given ?? {});
    this.levels = init.levels ? { ...init.levels } : { ...RESTING };
    if (!init.levels) for (const k of LEVELS) this.levels[k] = this.resolve(k);
    this.fixedScale = init.scale;
    this.air = init.air;
    this.rTiming = rng2(this.seed, "breathTiming");
    this.rDepth = rng2(this.seed, "breathDepth");
    this.rHeart = rng2(this.seed, "cardiacTiming");
    this.rStrength = rng2(this.seed, "cardiacStrength");
    this.rDrift = rng2(this.seed, "drift");
    this.planBreath(0);
    this.rate0 = this.resolve("meanRate");
    this.interval = 6e4 / this.rate0;
    this.phi = this.rHeart();
    this.lf = this.rHeart() * TAU3;
    this.updateScale(true);
  }
  /** simulation time, seconds */
  get t() {
    return this.time;
  }
  /** how hard the breath is worked, 0..1 */
  get effort() {
    return clamp(0.2 + 0.25 * this.levels.muscleTension + 0.2 * this.levels.respiratoryDrive, 0, 1);
  }
  /** 0 mouth .. 1 nose */
  get nasalMix() {
    return this.resolve("nasalMix");
  }
  /**
   * A guided pattern, or null for the body's own natural breathing. It takes over at the next
   * breath, which starts from wherever the chest is, so the expansion never jumps. Lengths are
   * held to what a body can do: half a second to 30 s in and out, holds up to 30 s. A pattern with
   * no inhale and no exhale is no breathing: from the next breath the chest rests empty and no air moves.
   */
  setPattern(p) {
    const still = p !== null && !(p.inhale > 0) && !(p.exhale > 0);
    this.still = still;
    if (still) return;
    const held = (x, i) => clamp(Number.isFinite(x) ? x : 0, at(TIMING_MIN, i), TIMING_MAX);
    this.set({ timing: p && [held(p.inhale, 0), held(p.holdIn, 1), held(p.exhale, 2), held(p.holdOut, 3)] });
  }
  resolve(key) {
    return this.given[key] ?? NATURAL[key](this.levels, this.identity);
  }
  emit(type, t, strength) {
    this.events.push(strength === void 0 ? { type, t } : { type, t, strength });
  }
  // A breath is planned whole when it starts, from where the chest is. Unguided, each breath's
  // length, balance, pause and depth wander a little, each breath like the one before it.
  planBreath(t0) {
    const b = this.levels;
    const z = this.z;
    const rho = 0.7;
    const q = Math.sqrt(1 - rho * rho);
    z.dur = rho * z.dur + q * this.rTiming.normal();
    z.ratio = rho * z.ratio + q * this.rTiming.normal();
    z.pause = rho * z.pause + q * this.rTiming.normal();
    z.depth = rho * z.depth + q * this.rDepth.normal();
    if (this.still) {
      this.phases = [{ name: "holdEmpty", T: 1, from: this.x, to: this.x }];
      this.pi = 0;
      this.phaseStart = t0;
      if (this.phaseNow !== "holdEmpty") this.emit("holdEmptyStart", t0);
      return;
    }
    let [ti, hf, te, he] = this.resolve("timing");
    if (this.given.timing == null) {
      const cv = 0.03 + 0.14 * b.restlessness;
      const k = Math.exp(cv * z.dur - cv * cv / 2) / clamp(1 + this.driftBreath * (0.02 + 0.1 * b.restlessness), 0.7, 1.4);
      const fi = ti / (ti + te);
      const f2 = 1 / (1 + Math.exp(-(Math.log(fi / (1 - fi)) + 0.2 * z.ratio)));
      const active = (ti + te) * k;
      ti = active * f2;
      te = active * (1 - f2);
      hf *= k;
      he *= k * Math.exp(0.4 * z.pause);
    }
    ti = Math.max(0.3, ti);
    te = Math.max(0.3, te);
    hf = Math.max(0, hf);
    he = Math.max(0, he);
    let depth = this.resolve("depth");
    if (this.given.depth == null) depth *= Math.exp((0.05 + 0.12 * b.restlessness) * z.depth);
    depth = clamp(depth, 0.05, 1);
    const all = [
      { name: "inhale", T: ti, from: this.x, to: depth, shape: SHAPES[this.resolve("inhaleShape")] },
      { name: "holdFull", T: hf, from: depth, to: depth },
      { name: "exhale", T: te, from: depth, to: 0, shape: SHAPES[this.resolve("exhaleShape")] },
      { name: "holdEmpty", T: he, from: 0, to: 0 }
    ];
    this.phases = all.filter((p) => p.T > 0);
    this.pi = 0;
    this.phaseStart = t0;
    this.emit("inhaleStart", t0);
  }
  stepBreath(t) {
    let p = at(this.phases, this.pi);
    while (t - this.phaseStart >= p.T) {
      this.phaseStart += p.T;
      this.x = p.to;
      if (++this.pi >= this.phases.length) this.planBreath(this.phaseStart);
      else this.emit(`${at(this.phases, this.pi).name}Start`, this.phaseStart);
      p = at(this.phases, this.pi);
    }
    const u = (t - this.phaseStart) / p.T;
    if (p.shape) {
      this.x = p.from + (p.to - p.from) * look(p.shape.G, u);
      this.flow = (p.to - p.from) / p.T * look(p.shape.g, u);
    } else {
      this.x = p.to;
      this.flow = 0;
    }
    this.phaseNow = p.name;
  }
  // The scale of interval variation that gives the RMSSD aimed for: measured on a second body run
  // at unit scale, again only when what it depends on has changed. The heart's own realised
  // variability is never fed back.
  updateScale(first) {
    if (this.fixedScale !== void 0) {
      this.scale = this.scaleTarget = this.fixedScale;
      return;
    }
    const target = Math.max(0, this.resolve("rmssd"));
    if (target > 0) {
      const key = [
        Math.round(this.rate0 / 4),
        Math.round(this.resolve("coherence") * 20),
        this.resolve("timing").map((x) => Math.round(x * 4)).join("/"),
        Math.round(this.resolve("depth") * 20),
        this.resolve("inhaleShape"),
        this.resolve("exhaleShape"),
        Math.round(this.levels.restlessness * 10)
      ].join(",");
      if (key !== this.calibrated) {
        this.calibrated = key;
        const levels = { ...this.levels };
        for (const k of LEVELS) levels[k] = clamp(levels[k], 0, 1);
        const twin = new _Body((this.seed ^ 2654435769) >>> 0, {
          given: { ...this.given, ...levels, meanRate: clamp(this.rate0, 40, 130) },
          scale: 1
        });
        twin.advanceTo(70);
        this.unitRmssd = rmssd(twin.intervals.filter((x) => x.t > 8).map((x) => x.ms));
      }
      this.scaleTarget = this.unitRmssd > 1e-6 ? target / this.unitRmssd : 0;
    } else this.scaleTarget = 0;
    if (first) this.scale = this.scaleTarget;
  }
  // The interval between beats: the mean, shortened by breathing in and lengthened by breathing
  // out (the coherent share), and for the rest a slow wave, a wander and a jitter per beat.
  stepHeart(t0) {
    const b = this.levels;
    const wander = this.given.meanRate != null ? 0 : (0.8 + 4 * b.restlessness) * this.driftRate;
    this.rate0 += (this.resolve("meanRate") + wander - this.rate0) * A_RATE;
    this.rsa += (Math.tanh(this.flow / FREF) - this.rsa) * A_RSA;
    this.lf += TAU3 * 0.1 * DT + 0.12 * SQ * this.rHeart.normal();
    this.slow += -this.slow / 3 * DT + Math.sqrt(2 * DT / 3) * this.rHeart.normal();
    if (this.n % 300 === 0) this.updateScale(false);
    this.scale += (this.scaleTarget - this.scale) * A_SCALE;
    const coherence = clamp(this.resolve("coherence"), 0, 1);
    const v = -coherence * this.rsa + (1 - coherence) * (0.45 * Math.sin(this.lf) + 0.4 * this.slow + 0.15 * this.jitter);
    const I = clamp(6e4 / this.rate0 + this.scale * v, INTERVAL_MIN, INTERVAL_MAX);
    this.interval = I;
    const p0 = this.phi;
    const p1 = p0 + DT * 1e3 / I;
    if (p1 >= 1) {
      this.phi = p1 - 1;
      this.beat(t0 + DT * (1 - p0) / (p1 - p0), I);
    } else this.phi = p1;
    for (let s = this.pendingS2[0]; s && s.t <= t0 + DT; s = this.pendingS2[0]) {
      this.pendingS2.shift();
      this.emit("heartS2", s.t, s.strength);
    }
  }
  beat(t, I) {
    if (this.lastBeat != null) {
      this.intervals.push({ t, ms: (t - this.lastBeat) * 1e3 });
      while (at(this.intervals, 0).t < t - 320) this.intervals.shift();
    }
    this.lastBeat = t;
    this.jitter = clamp(this.rHeart.normal(), -2.5, 2.5);
    const strength = clamp(0.5 + 0.4 * this.levels.cardiacActivation + 0.04 * this.rStrength.normal(), 0.1, 1);
    const systole = clamp(0.3 * Math.sqrt(I / 1e3), 0.18, 0.45 * I / 1e3);
    this.prev = this.cur;
    this.cur = { t, systole, strength };
    this.emit("heartS1", t, strength);
    this.pendingS2.push({ t: t + systole, systole, strength });
  }
  step() {
    const t0 = this.time;
    this.n++;
    const t = this.n * DT;
    for (const k of LEVELS) this.levels[k] += (this.resolve(k) - this.levels[k]) * alpha(GLIDE[k]);
    this.driftRate += -this.driftRate * A_DRIFT + Math.sqrt(2 * DT / 30) * this.rDrift.normal();
    this.driftBreath += -this.driftBreath * A_DRIFT + Math.sqrt(2 * DT / 30) * this.rDrift.normal();
    this.stepBreath(t);
    const air = this.air?.(t) ?? null;
    if (air !== null) this.flow = air * FREF;
    this.stepHeart(t0);
    this.time = t;
  }
  /** Simulate up to t, in whole steps; `each` is called after every step. */
  advanceTo(t, each) {
    while ((this.n + 1) * DT <= t + 1e-9) {
      this.step();
      each?.(this);
    }
  }
  frame() {
    const t = this.time;
    const wave = (b) => {
      const y = b ? t - b.t - 0.09 : 0;
      return b && y > 0 ? b.strength * (y / 0.07) * Math.exp(1 - y / 0.07) : 0;
    };
    return {
      breath: {
        expansion: this.x,
        airflow: this.flow / FREF,
        phase: this.phaseNow,
        holding: this.phaseNow === "holdFull" || this.phaseNow === "holdEmpty"
      },
      heart: { pulse: Math.min(1, wave(this.cur) + wave(this.prev)), rate: 6e4 / this.interval }
    };
  }
  /** events since the last drain, in time order */
  drain() {
    const out = this.events;
    this.events = [];
    return out.sort((a, b) => a.t - b.t);
  }
  // ---------- for the checks: the app reads a body only through frame() and drain() ----------
  /** for the checks: where each level is now, on its way to where it is set */
  levels;
  /** for the checks: the intervals between beats of the last 320 s */
  intervals = [];
  /**
   * Set values, or give them back to the body with null. Throws on a value outside its range,
   * setting none. The app guides the pattern (setPattern) and sets the heart (meanRate, rmssd,
   * coherence, from a placed heart); the checks set anything.
   */
  set(values) {
    const keys = Object.keys(values);
    for (const k of keys) {
      const v = values[k];
      if (v != null) check(k, v);
    }
    for (const k of keys) {
      const v = values[k];
      if (v == null) delete this.given[k];
      else Object.assign(this.given, { [k]: Array.isArray(v) ? [...v] : v });
    }
  }
};

// src/sound/slices.ts
var SLICE = 4;
function slices() {
  let until = performance.now() + SLICE;
  return () => {
    if (performance.now() < until) return void 0;
    return new Promise(
      (resolve) => setTimeout(() => {
        until = performance.now() + SLICE;
        resolve();
      })
    );
  };
}

// src/sound/breath.ts
var SEED = 1;
var LEVEL = 0.9 * 10 ** (-6 / 20);
var AIR2 = { full: 2, top: 2.6, grain: 0.12 };
var OCEAN = { level: 0.85, law: 1.6, inhale: 1.1, grain: 0.06, dry: 0.85, wet: 0.25 };
var SEA = { dark: 400, bright: 1500, width: 0.35 };
var ROOM = { hall: ROOMS.hall, t60: 1.2, pre: 0.03 };
var LOOP = 11;
var SEAM = 0.5;
var EVERY = 2;
var BLOCK = 2048;
var BREATHS = { least: 0.5, most: 30 };
async function room(rate) {
  const { t60, pre: before2, bright, early } = ROOM.hall;
  const rest = slices();
  const n = Math.round((t60 * 1.1 + before2) * rate);
  const both = rng2("room/hall");
  const fade = Math.log(1e3) / t60 / rate;
  const pre = Math.round(before2 * rate);
  const sooner = Math.log(1e3) * (1 / ROOM.t60 - 1 / t60);
  const kept = Math.round(ROOM.t60 * 1.2 * rate);
  const sides2 = [];
  for (const c of [0, 1]) {
    const own2 = rng2(`room/hall/${c}`);
    const side = new Float32Array(n);
    let [low, lower] = [0, 0];
    for (let i = pre; i < n; i++) {
      if (i % BLOCK === 0) await rest();
      const cut = bright * Math.exp(-(i - pre) / rate / (t60 * 0.35)) + 400;
      const a = 1 - Math.exp(-2 * Math.PI * cut / rate);
      low += a * (0.7 * both.signed() + 0.3 * own2.signed() - low);
      lower += a * (low - lower);
      side[i] = lower * Math.exp(-fade * (i - pre)) * Math.min(1, (i - pre) / (0.01 * rate));
    }
    const first = rng2(`room/hall/early/${c}`);
    for (let k = 0; k < early; k++) {
      const at2 = pre + Math.round(first() * before2 * 3 * rate);
      if (at2 < n) side[at2] = (side[at2] ?? 0) + (first.signed() > 0 ? 1 : -1) * 0.5 * Math.exp(-k * 0.25);
    }
    let energy = 0;
    const heard = side.slice(0, kept);
    for (let i = 0; i < kept; i++) {
      heard[i] = (heard[i] ?? 0) * Math.exp(-sooner * i / rate);
      energy += (heard[i] ?? 0) ** 2;
    }
    for (let i = 0; i < kept; i++) heard[i] = (heard[i] ?? 0) / Math.sqrt(energy);
    sides2.push(heard);
  }
  return sides2;
}
async function sea2(rate, random) {
  const rest = slices();
  const [n, seam] = [Math.floor(LOOP * rate), Math.floor(SEAM * rate)];
  const make = async () => {
    const sound = new Float32Array(n + seam);
    let [a, b, c] = [0, 0, 0];
    for (let i = 0; i < sound.length; i++) {
      if (i % BLOCK === 0) await rest();
      const white = random.signed();
      a = 0.99765 * a + white * 0.099;
      b = 0.963 * b + white * 0.2965;
      c = 0.57 * c + white * 1.0526;
      sound[i] = 0.25 * (a + b + c + white * 0.1848);
    }
    for (let i = 0; i < seam; i++) {
      const u = Math.PI / 2 * (i / seam);
      sound[i] = (sound[i] ?? 0) * Math.sin(u) + (sound[n + i] ?? 0) * Math.cos(u);
    }
    return sound;
  };
  const [left, side] = [await make(), await make()];
  const right = new Float32Array(n);
  const whole = Math.sqrt(1 + SEA.width ** 2);
  for (let i = 0; i < n; i++) {
    if (i % BLOCK === 0) await rest();
    const [m, s] = [left[i] ?? 0, SEA.width * (side[i] ?? 0)];
    left[i] = (m + s) / whole;
    right[i] = (m - s) / whole;
  }
  return [left.slice(0, n), right];
}
function moments({ count, inhale, exhale }) {
  const body2 = new Body(SEED, { given: { timing: [inhale, 0, exhale, 0] }, scale: 1 });
  const random = rng2(SEED, "breathAcoustic/grain");
  const end = count * (inhale + exhale);
  let [step, texture, fullest] = [0, 0, 0];
  return (until) => {
    const told = [];
    const last = Math.min(until, end);
    while ((step + EVERY) * DT <= last + 1e-9) {
      step += EVERY;
      const t = step * DT;
      body2.advanceTo(t);
      for (let i = 0; i < EVERY; i++)
        texture += -texture * DT / AIR2.grain + Math.sqrt(2 * DT / AIR2.grain) * random.normal();
      const { airflow, expansion } = body2.frame().breath;
      const flow = Math.min(AIR2.top, Math.abs(airflow));
      const loud = (flow / AIR2.full) ** OCEAN.law * (airflow > 0 ? OCEAN.inhale : 1);
      const grain = 1 + OCEAN.grain * Math.min(2, Math.max(-2, texture));
      fullest = Math.max(expansion, fullest * Math.exp(-EVERY * DT / 20), 0.05);
      const fill = Math.min(1, Math.max(0, expansion / fullest));
      told.push({
        t,
        loud: OCEAN.level * (0.6 + 0.6 * body2.effort) * loud * grain,
        bright: SEA.dark * (SEA.bright / SEA.dark) ** fill
      });
    }
    return told;
  };
}
function airOf({ count, inhale, exhale }) {
  const breathes = () => new Body(SEED, { given: { timing: [inhale, 0, exhale, 0] }, scale: 1 });
  let body2 = breathes();
  return (t) => {
    if (t < 0 || t >= count * (inhale + exhale)) return null;
    if (t < body2.t) body2 = breathes();
    body2.advanceTo(t);
    return body2.frame().breath.airflow;
  };
}
async function breathOf(context) {
  const rate = context.sampleRate;
  const held = (sides2) => {
    const buffer = context.createBuffer(2, sides2[0].length, rate);
    for (const [i, side] of sides2.entries()) buffer.copyToChannel(side, i);
    return buffer;
  };
  return { sea: held(await sea2(rate, rng2(SEED, "breathAcoustic"))), room: held(await room(rate)) };
}
function ocean(context, made, out) {
  const source = new AudioBufferSourceNode(context, { buffer: made.sea, loop: true });
  const high = new BiquadFilterNode(context, { type: "highpass", frequency: 60, Q: 0.6 });
  const low = [0.6, 0.5].map((Q) => new BiquadFilterNode(context, { type: "lowpass", frequency: SEA.dark, Q }));
  const loud = new GainNode(context, { gain: 0 });
  const whole = new GainNode(context, { gain: LEVEL });
  const dry = new GainNode(context, { gain: OCEAN.dry });
  const wet = new GainNode(context, { gain: OCEAN.wet });
  const later = new DelayNode(context, { delayTime: ROOM.pre, maxDelayTime: 0.1 });
  const around = new ConvolverNode(context, { buffer: made.room, disableNormalization: true });
  [high, ...low, loud].reduce((from, to) => from.connect(to), source);
  loud.connect(dry).connect(whole);
  loud.connect(wet).connect(later).connect(around).connect(whole);
  whole.connect(out);
  source.start();
  return {
    loud: loud.gain,
    bright: low.map(({ frequency }) => frequency),
    stop(at2) {
      source.onended = () => whole.disconnect();
      source.stop(at2);
    }
  };
}

// src/arising/breath-sound.js
var AHEAD = 3;
var EASE = 0.12;
var GOES = 1.6;
var longOf = ({ count, inhale, exhale }) => count * (inhale + exhale);
function createBreathSound(sounds) {
  let now = null;
  function begin(of, began, with_) {
    const { time, alone, say } = with_;
    now = null;
    if ([of.inhale, of.exhale].some((x) => x < BREATHS.least || x > BREATHS.most)) {
      say(`These breaths are silent: one in or out sounds when it takes ${BREATHS.least} to ${BREATHS.most} s.`);
      return { pause() {
      }, resume() {
      }, end() {
      } };
    }
    const until = moments(of);
    const mine = { of, began, time, flows: airOf(of) };
    now = mine;
    let on = (
      /** @type {{context: AudioContext, sounding: ReturnType<typeof ocean>}|null} */
      null
    );
    let timer = 0;
    let told = [];
    function schedule(some) {
      if (!on) return;
      const { context, sounding } = on;
      const start = context.currentTime + began - time.now();
      for (const { t: at2, loud, bright } of some) {
        const t = start + at2;
        if (t < context.currentTime + 0.03) continue;
        sounding.loud.linearRampToValueAtTime(loud, t);
        for (const low of sounding.bright) low.linearRampToValueAtTime(bright, t);
      }
    }
    function give() {
      if (!on || time.paused() || on.context.state !== "running") return;
      const t = time.now() - began;
      if (t > longOf(of) + EASE) return end();
      const more = until(t + AHEAD);
      schedule(more);
      told = [...told.filter((moment) => moment.t > t), ...more];
    }
    function hold() {
      if (!on) return;
      const { currentTime } = on.context;
      for (const value of [on.sounding.loud, ...on.sounding.bright]) {
        value.cancelScheduledValues(currentTime);
        value.setValueAtTime(value.value, currentTime);
      }
    }
    function giveOn() {
      clearInterval(timer);
      timer = window.setInterval(() => alone(give), 500);
      hold();
      schedule(told);
      give();
    }
    function end() {
      if (now === mine) now = null;
      clearInterval(timer);
      one.end(GOES);
      on?.sounding.stop(on.context.currentTime + 2 * GOES);
      on = null;
    }
    const again = () => {
      if (!time.paused()) giveOn();
    };
    const play = (context, made, out) => {
      on = { context, sounding: ocean(context, made, out) };
      again();
    };
    const one = sounds.begin("The breath", with_, breathOf, play, { again });
    return {
      pause() {
        clearInterval(timer);
        hold();
        on?.sounding.loud.setTargetAtTime(0, on.context.currentTime, EASE);
      },
      resume: () => on && giveOn(),
      end
    };
  }
  return {
    begin,
    air: {
      /** How the air flows so many seconds from now, or null with no breaths. @param {number} ahead */
      at(ahead) {
        if (!now) return null;
        return now.time.paused() ? 0 : now.flows(now.time.now() - now.began + ahead);
      },
      /** the breaths going on now, as they are written, or null: none before the first and after the last */
      written() {
        if (!now) return null;
        const t = now.time.now() - now.began;
        return t >= 0 && t < longOf(now.of) ? now.of : null;
      }
    }
  };
}

// src/sound/heart.ts
var SEED2 = 1;
var LEVEL2 = 0.9 * 10 ** (-12 / 20);
var FIRST = [
  [46, 0.038, 1, 0],
  [74, 0.03, 0.75, 0],
  [135, 0.016, 0.45, 0],
  [60, 0.03, 0.55, 0.022],
  [105, 0.02, 0.4, 0.022]
];
var SECOND = [
  [62, 0.028, 0.5, 0],
  [100, 0.022, 0.5, 0],
  [165, 0.014, 0.35, 0]
];
var CHEST = { lowpass: 300, attack: 9e-3, noise: 0.3, noiseTop: 420 };
var SMALL = { pitch: 2.3, lowpass: 2.6, lean: 70 };
var timing = ({ inhale, exhale }) => [inhale, 0, exhale, 0];
function heartbeat({ interval, variability, coherence }, air, breaths) {
  const given2 = {
    meanRate: 60 / interval,
    rmssd: 1e3 * variability,
    coherence,
    ...breaths && { timing: timing(breaths) }
  };
  const body2 = new Body(SEED2, { given: given2, air });
  return {
    until(t) {
      body2.advanceTo(t);
      return body2.drain().filter(({ type }) => type === "heartS1" || type === "heartS2").map(({ type, t: at2, strength }) => ({ t: at2, first: type === "heartS1", strength: strength ?? 0.5 }));
    },
    follow: (next) => body2.set({ timing: next && timing(next) })
  };
}
function envelope(long, attack, tau, level) {
  const curve = new Float32Array(64);
  for (let i = 0; i < 63; i++) {
    const s = i / 63 * long;
    let v = s < attack ? Math.sin(Math.PI / 2 * s / attack) ** 2 : Math.exp(-(s - attack) / tau);
    const tail = (s / long - 0.75) / 0.25;
    if (tail > 0) v *= 0.5 + 0.5 * Math.cos(Math.PI * tail);
    curve[i] = v * level;
  }
  return curve;
}
function chest(context, out, small) {
  const random = rng2(SEED2, "cardiacAcoustic");
  const noise2 = context.createBuffer(1, 2 * context.sampleRate, context.sampleRate);
  const numbers = noise2.getChannelData(0);
  for (let i = 0; i < numbers.length; i++) numbers[i] = random.signed();
  const through = CHEST.lowpass * (small ? SMALL.lowpass : 1);
  const body2 = new BiquadFilterNode(context, { type: "lowpass", frequency: through, Q: 0.6 });
  body2.connect(new GainNode(context, { gain: LEVEL2 })).connect(out);
  const snap = new BiquadFilterNode(context, { type: "lowpass", frequency: CHEST.noiseTop, Q: 0.7 });
  snap.connect(body2);
  return function sound({ first, strength }, at2) {
    const pitch = (small ? SMALL.pitch : 1) * (1 + 0.02 * clamp(random.normal(), -2, 2));
    const sources = [];
    const begin = (source, curve, t, long) => {
      const loud = new GainNode(context, { gain: 0 });
      loud.gain.setValueCurveAtTime(curve, t, long);
      source.connect(loud);
      source.onended = () => loud.disconnect();
      sources.push(source);
      return loud;
    };
    for (const [frequency, tau, level, delay] of first ? FIRST : SECOND) {
      const long = CHEST.attack + 6 * tau;
      const lean2 = small ? clamp(frequency / SMALL.lean, 0.6, 1.3) : 1;
      const tone = new OscillatorNode(context, { frequency: frequency * pitch });
      begin(tone, envelope(long, CHEST.attack, tau, level * lean2 * strength * 0.42), at2 + delay, long).connect(body2);
      tone.start(at2 + delay);
      tone.stop(at2 + delay + long + 0.02);
    }
    const valves = new AudioBufferSourceNode(context, { buffer: noise2 });
    begin(valves, envelope(0.07, 0.012, 0.012, CHEST.noise * strength), at2, 0.07).connect(snap);
    valves.start(at2, random() * 1.8, 0.09);
    return () => {
      for (const source of sources) source.stop();
    };
  };
}

// src/arising/heart.js
var AHEAD2 = 3;
var GOES2 = 0.5;
var PHONE = 600;
function createHeart({ sounds, volume, air }) {
  return {
    needs: (
      /** @type {import('./owners.js').Thing[]} */
      ["heart"]
    ),
    uses: (
      /** @type {import('./owners.js').Thing[]} */
      []
    ),
    controls: [volume],
    /** @param {import('../sound/heart.ts').Heart} of @param {unknown} _state @param {unknown} _view
     * @param {import('./processes.js').With} with_ @returns {import('./processes.js').Playing} */
    begin(of, _state, _view, with_) {
      const { time, alone } = with_;
      let on = (
        /** @type {{context: AudioContext, sound: ReturnType<typeof chest>}|null} */
        null
      );
      let going = true;
      let timer = 0;
      let followed = air.written();
      const beats = heartbeat(of, (t) => air.at(t - time.now()), followed);
      let told = [];
      function give(beat) {
        const { context, sound } = (
          /** @type {NonNullable<typeof on>} */
          on
        );
        const at2 = context.currentTime + beat.t - time.now();
        return { beat, back: at2 < context.currentTime + 5e-3 ? () => {
        } : sound(beat, at2) };
      }
      const ahead = () => told.filter(({ beat }) => beat.t > time.now());
      function tell() {
        if (!on || time.paused() || on.context.state !== "running") return;
        const breaths = air.written();
        if (breaths !== followed) {
          followed = breaths;
          beats.follow(breaths);
        }
        told = [...ahead(), ...beats.until(time.now() + AHEAD2).map(give)];
      }
      function goOn() {
        clearInterval(timer);
        timer = window.setInterval(() => alone(tell), 500);
        told = ahead().map(({ beat }) => give(beat));
        tell();
      }
      function hold() {
        clearInterval(timer);
        for (const { back } of told) back();
      }
      const one = sounds.begin(
        "The heart",
        with_,
        async () => null,
        (context, _made, out) => {
          on = { context, sound: chest(context, out, window.innerWidth < PHONE) };
          if (!time.paused()) goOn();
        },
        {
          again() {
            hold();
            if (!time.paused()) goOn();
          },
          refused: end
          // (it is only heard, so there would be nothing of it)
        }
      );
      function end() {
        if (!going) return;
        going = false;
        hold();
        on = null;
        one.end(GOES2);
      }
      const rate = `${Math.round(60 / of.interval)} a minute`;
      return {
        ...{ moving: () => going, progress: () => rate },
        ...{ stop: end, end, pause: hold, resume: () => on && goOn() }
      };
    }
  };
}

// src/arising/airborne.js
var CELL = 3;
var SIDE = 17;
var EACH = 3;
var COUNT = 2 * EACH * SIDE * SIDE;
var seedsAt = (up) => smooth(-0.09, 0.07, up);
var firefliesAt = (east, up) => smooth(-0.27, -0.13, up) * (1 - smooth(-0.09, 0.01, up)) * (1 - smooth(-0.06, 0, east));
var DRAW = (
  /* wgsl */
  `
@group(1) @binding(0) var<uniform> seed: vec4u;
struct Speck {
  @builtin(position) clip: vec4f,
  @location(0) at: vec2f, // across its square, -1 to 1
  // x opacity, y firefly, zw a seed's turning axis, or a firefly's body in its glow and how gold it is
  @location(1) @interpolate(flat) ink: vec4f,
  @location(2) @interpolate(flat) light: vec3f, // what falls on a seed
}
@vertex fn speck_vs(@builtin(vertex_index) vertex: u32, @builtin(instance_index) index: u32) -> Speck {
  var out: Speck;
  out.clip = vec4f(2.0, 2.0, 2.0, 1.0);
  let id = i32(index) / ${2 * EACH};
  let which = (i32(index) / 2) % ${EACH};
  let fly = (index & 1u) != 0u;
  let sun = sunWay();
  let dusk = smoothstep(-0.27, -0.13, sun.y) * (1.0 - smoothstep(-0.09, 0.01, sun.y)) * (1.0 - smoothstep(-0.06, 0.0, sun.x));
  // (fireflies are of the summer, and no seed drifts over snow)
  let year = seasonNow();
  let light = select(smoothstep(-0.09, 0.07, sun.y) * (1.0 - year.snow), dusk * year.leaf * (1.0 - year.turned) * (1.0 - year.young), fly);
  if (light <= 0.0) { return out; }

  // (places are Landfall's: metres east of the Eye and south)
  let cell = vec2i(id % ${SIDE}, id / ${SIDE}) - ${Math.floor(SIDE / 2)};
  let salt = streamSalt(seed.x, select(S_AIRBORNE_SEED, S_FIREFLY, fly));
  let traits = rand4(salt, vec3i(cell, which));
  let time = clock() / select(mix(5.0, 8.0, traits.x), mix(4.5, 7.0, traits.x), fly) + traits.y;
  let life = fract(time);
  // a firefly is lit quickly, and slow to go out
  let flicker = select(smoothstep(0.0, 0.18, life) * (1.0 - smoothstep(0.65, 1.0, life)),
    smoothstep(0.06, 0.18, life) * (1.0 - smoothstep(0.20, 0.66, life)), fly);
  if (flicker <= 0.0) { return out; }
  let r = rand4(salt, vec3i(cell, ${EACH} * (i32(floor(time)) + 1) + which));
  let root = (vec2f(cell) + r.xy) * ${CELL}.0;
  let ground = vec2f(root.x, -root.y);
  let opacity = light * flicker * smoothstep(0.07, 0.48, coverAt(ground).x);
  if (opacity <= 0.0) { return out; }

  var height = select(view[4].w * mix(0.85, 1.55, r.z), mix(0.65, 2.3, r.z), fly);
  let blown = windAt(vec3f(ground.x, 0.0, ground.y), 0.0);
  let air = vec2f(blown.x, -blown.z);
  // a bounded drift keeps each flight in range of its cell; a firefly makes its own turns against the air
  let turn = 6.2831853 * r.w + life * select(11.0, 6.0, fly);
  let axis = vec2f(cos(turn), sin(turn));
  let drift = air * life * select(0.72, 0.09, fly) / (1.0 + length(air) * 0.22) + axis * select(0.14, 0.55, fly);
  height += select(0.35 * sin(3.14159265 * life) - 0.32 * life, 0.18 * sin(2.0 * turn), fly);
  let reach = length(ground);
  let way = ground / max(reach, 1e-4);
  let level = terrainSurface(reach, way, terrainAzimuth(way)).x - grid[0] - terrainClearance;
  let p = root + drift;
  let to = vec3f(p.x, level + height, -p.y);
  let far = length(to);
  let shown_ = opacity * smoothstep(0.65, 1.5, far) * (1.0 - smoothstep(14.0, 23.0, far));
  let ahead = select(far, dot(to, normalize(view[0].xyz)), view[3].z < 0.5); // (only a perspective has a plane)
  if (shown_ <= 0.0 || ahead <= 0.3) { return out; }
  let scale = 1.0 / pixelSize();
  var across = select(0.05, 0.62, fly) * scale / ahead;
  if (across < 0.32) { return out; }
  // a faint seed under a pixel is kept, the nearest stay small; a firefly's glow is never too small to see
  across = select(clamp(across, 1.8, 16.0), clamp(across, 0.034 * scale, 0.16 * scale), fly);
  let middle = clipOf(to);
  if (middle.z > 1.0) { return out; }
  let corner = vec2f(f32(vertex & 1u), f32(vertex >> 1u)) * 2.0 - 1.0;
  out.clip = vec4f(middle.xy + corner * 0.5 * across / view[3].xy, middle.zw);
  out.at = vec2f(corner.x, -corner.y);
  // a firefly's body: 2 cm across, or as small as can still be made out
  let body = max(0.02 / ahead, 0.0036) * scale / across;
  out.ink = vec4f(shown_ * min(1.0, across / 1.8), f32(fly), select(axis, vec2f(body, traits.z), fly));
  // the sky's light from above alone (a way that turns from the horizon's), and a third of the sun's: light.rs's own shares undone
  let toward = normalize(lightWay().xz + vec2f(1e-5, 0.0));
  let above = min(fill_evaluate(vec3f(toward.x, 1.0, toward.y)), fill_evaluate(vec3f(-toward.x, 1.0, -toward.y)));
  out.light = above / 0.9 + direct_evaluate(vec3f(0.0)) * (0.32 / 2.4);
  return out;
}
@fragment fn speck_fs(in: Speck) -> @location(0) vec4f {
  let p = in.at;
  let ink = in.ink;
  var radius = length(p);
  if (ink.y < 0.5) { radius = length(vec2f(dot(p, ink.zw), 2.1 * dot(p, vec2f(-ink.w, ink.z)))); }
  // a seed is its down, as wide as a thistle's; a firefly is a small bright body, the glow close round it, and a faint
  // wide one as an eye sees round a light: both add to what is behind them
  let edge = max(0.0, 1.0 - radius);
  let size = max(ink.z, 1e-3);
  let body = 1.0 - smoothstep(0.5, 1.15, radius / size);
  let near = exp(-pow(radius / (2.2 * size), 2.0));
  let halo = 0.5 * near + 0.17 * edge * edge * edge;
  let down = 1.0 - smoothstep(0.35, 1.0, radius);
  let opacity = ink.x * mix(down, max(body, halo), ink.y);
  // green to gold, each its own, and nearly white where it is brightest
  let glow = mix(mix(vec3f(0.80, 1.30, 0.12), vec3f(1.40, 1.00, 0.14), ink.w), vec3f(1.9, 1.9, 1.0), body);
  let colour = shown(mix(vec3f(0.92, 0.87, 0.76) * in.light, glow, ink.y));
  return vec4f(colour * opacity, opacity * mix(1.0, body, ink.y));
}`
);
async function createAirborne({ device, code, layout, group, formats: formats2, depth, stats, pictureValues }) {
  const { seed } = bellstone_estuary_default.meadow;
  const module = await compileWGSL(device, "Arising seeds and fireflies", code + NOISE + DRAW);
  const own2 = device.createBindGroupLayout({
    label: "Arising seeds and fireflies",
    entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX, buffer: {} }]
  });
  const over = (
    /** @type {const} */
    { srcFactor: "one", dstFactor: "one-minus-src-alpha" }
  );
  const pipelines = /* @__PURE__ */ new Map();
  for (const format of formats2) {
    const pipeline = await device.createRenderPipelineAsync({
      label: `Arising seeds and fireflies ${format}`,
      layout: device.createPipelineLayout({ bindGroupLayouts: [layout, own2] }),
      vertex: { module, entryPoint: "speck_vs" },
      fragment: { module, entryPoint: "speck_fs", targets: [{ format, blend: { color: over, alpha: over } }] },
      primitive: { topology: "triangle-strip" },
      depthStencil: depth.blended
    });
    pipelines.set(format, pipeline);
    stats.pipelineBuilds++;
  }
  const number = device.createBuffer({
    label: "Arising airborne seed",
    size: 16,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
  });
  device.queue.writeBuffer(number, 0, Uint32Array.of(seed, 0, 0, 0));
  const numbered = device.createBindGroup({ layout: own2, entries: [{ binding: 0, resource: { buffer: number } }] });
  return {
    name: "airborne",
    blended(pass2, format) {
      const [east, up] = pictureValues().subarray(20, 22);
      if (seedsAt(up) <= 0 && firefliesAt(east, up) <= 0) return;
      pass2.setPipeline(pipelines.get(format));
      pass2.setBindGroup(0, group);
      pass2.setBindGroup(1, numbered);
      pass2.draw(4, COUNT);
    },
    destroy: () => number.destroy()
  };
}

// src/arising/attention.js
var WIDE = 0.075;
var HAND = 0.16;
var LEAST = 0.35;
var SKY = 1e3;
var WAVE = { long: 3.2, far: 1.7 };
var OVER = { long: 2.6, more: 0.12, far: 1.3 };
var COMES = 0.9;
var ATTENTION = (
  /* wgsl */
  `
// place.w: how dark it is
struct Resting { place: vec4f, share: f32, away: f32, reach: f32, sky: f32 }
@group(1) @binding(0) var<uniform> resting: Resting;
@group(1) @binding(1) var ground: texture_2d<f32>;
@vertex fn resting_vs(@builtin(vertex_index) vertex: u32) -> @builtin(position) vec4f {
  let corner = vec2f(f32(vertex & 1u), f32(vertex >> 1u)) * 2.0 - 1.0;
  let here = clipOf(resting.place.xyz);
  // (at the near side of the light, so what stands before it hides it)
  let front = clipOf(resting.place.xyz * max(1.0 - 1.5 * resting.reach / resting.away, 0.1));
  let wide = 2.2 * resting.reach / (pixelSize() * resting.away) / view[3].xy;
  return vec4f(here.xy + corner * wide * here.w, front.z / front.w * here.w, here.w);
}
@fragment fn resting_fs(@builtin(position) pixel: vec4f) -> @location(0) vec4f {
  let way = rayOf(pixel.xy);
  let far = abs(textureLoad(ground, vec2i(pixel.xy), 0).x);
  let middle = resting.place.xyz / resting.away;
  // on the land it is as round as the land lets it be; in the sky, and on a person, it is round
  let across = length(way - middle) * resting.away;
  let on = length(way * far - resting.place.xyz);
  // (light on the land lights no sky, nor a tree before it: it would end in a line at the horizon)
  if far == 0.0 && resting.sky < 0.5 { discard; return vec4f(0.0); }
  let off = select(on, across, resting.sky > 0.5) / resting.reach;
  let edge = 1.0 - smoothstep(1.4, 2.1, across / resting.reach);
  let lit = exp(-1.6 * off * off) * edge * resting.share * (1.0 + 0.08 * sin(0.63 * clock()));
  return vec4f(vec3f(1.0, 0.86, 0.62) * lit * mix(1.15, 3.2, resting.place.w), 0.0);
}`
);
var WAVES = (
  /* wgsl */
  `${RING}
@group(1) @binding(2) var solids: texture_depth_2d;
@group(1) @binding(3) var<uniform> ring: Ring;
@vertex fn wave_vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  let xy = array(vec2f(-1, -1), vec2f(3, -1), vec2f(-1, 3));
  return vec4f(xy[i], 0.0, 1.0);
}
@fragment fn wave_fs(@builtin(position) pixel: vec4f) -> @location(0) vec4f {
  // what shows there, whatever it is: a trunk, a leaf, someone's back or the land (clipOf's depth, the other way about)
  let depth = textureLoad(solids, vec2i(pixel.xy), 0);
  if depth >= 1.0 { discard; return vec4f(0.0); }
  let much = ringAt(rayOf(pixel.xy) * 50.0 * depth / (1.0 - depth), ring);
  if much < 0.002 { discard; return vec4f(0.0); }
  return vec4f(ringLight(much, ring), 0.0);
}`
);
async function createAttention(context, { still, clock }) {
  const { device, code, layout, group, formats: formats2, depth, stats, pictureValues, hits, solids, ring } = context;
  const gpu = allocator(device, stats);
  const { VERTEX, FRAGMENT } = GPUShaderStage;
  const own2 = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: VERTEX | FRAGMENT, buffer: {} },
      { binding: 1, visibility: FRAGMENT, texture: { sampleType: "unfilterable-float" } }
    ]
  });
  const over = device.createBindGroupLayout({
    entries: [
      { binding: 2, visibility: FRAGMENT, texture: { sampleType: "depth" } },
      { binding: 3, visibility: FRAGMENT, buffer: {} }
    ]
  });
  const module = await compileWGSL(device, "Arising attention", code + ATTENTION + WAVES);
  const light = (
    /** @type {const} */
    { srcFactor: "dst", dstFactor: "one" }
  );
  const pipelines = /* @__PURE__ */ new Map();
  const made = (what, topology, format) => {
    stats.pipelineBuilds++;
    return device.createRenderPipelineAsync({
      label: `Arising attention ${what} ${format}`,
      layout: device.createPipelineLayout({ bindGroupLayouts: [layout, what === "wave" ? over : own2] }),
      vertex: { module, entryPoint: `${what}_vs` },
      fragment: { module, entryPoint: `${what}_fs`, targets: [{ format, blend: { color: light, alpha: light } }] },
      primitive: { topology },
      depthStencil: depth.blended
    });
  };
  for (const format of formats2) {
    const [rest, wave2] = await Promise.all([
      made("resting", "triangle-strip", format),
      made("wave", "triangle-list", format)
    ]);
    pipelines.set(format, { rest, wave: wave2 });
  }
  const { UNIFORM, COPY_DST } = GPUBufferUsage;
  const uniform = gpu.buffer({ label: "Arising attention", size: 32, usage: UNIFORM | COPY_DST });
  let bound = (
    /** @type {GPUBindGroup|null} */
    null
  );
  let seen = (
    /** @type {GPUTextureView|null} */
    null
  );
  let place2 = null;
  let reach = 0;
  let round = false;
  let wanted = false;
  let share = 0;
  let at2 = 0;
  let led = 1;
  let wave = { from: [0, 0, 0], began: -Infinity, long: 1, far: 0, size: 0 };
  let strong = 0;
  let ringing = false;
  const runOut = (way, distance, far2, long, size = 0) => {
    wave = { from: way.map((x) => x * distance), began: clock(), long, far: far2, size };
  };
  return {
    name: "attention",
    prepare() {
      const now = clock();
      const step = still() ? 1 : Math.min(0.1, Math.max(0, now - at2)) / COMES;
      at2 = now;
      share = Math.min(1, Math.max(0, share + (wanted ? step : -step)));
      const t = Math.max(0, now - wave.began) / wave.long;
      strong = t < 1 && !still() ? Math.sin(Math.PI * Math.sqrt(t)) : 0;
      const dark = darkness(pictureValues());
      if (strong > 0 || ringing) {
        const { from, far: far2, size } = wave;
        const wide = size ? 0.07 * size + 0.05 * far2 * t : 0.05 * Math.hypot(...from) + 0.1 * far2 * t;
        device.queue.writeBuffer(ring, 0, Float32Array.of(...from, far2 * Math.min(t, 1), strong, wide, size, dark));
      }
      ringing = strong > 0;
      if (!place2 || share === 0) return;
      const picture = hits();
      if (picture && picture !== seen) {
        seen = picture;
        const entries2 = [
          { binding: 0, resource: { buffer: uniform } },
          { binding: 1, resource: picture }
        ];
        bound = device.createBindGroup({ layout: own2, entries: entries2 });
      }
      const away = place2.distance || SKY;
      const values = [...place2.way.map((x) => x * away), dark];
      values.push(ease(share) * led, away, reach || Math.max(LEAST, WIDE * away));
      values.push(Number(round || place2.distance === 0));
      device.queue.writeBuffer(uniform, 0, Float32Array.from(values));
    },
    reads: () => strong > 0,
    /** the ring, on whatever is solid */
    onSolids(pass2, format) {
      const depths = solids();
      const by = pipelines.get(format);
      if (strong <= 0 || !depths || !by) return;
      const entries2 = [
        { binding: 2, resource: depths },
        { binding: 3, resource: { buffer: ring } }
      ];
      pass2.setPipeline(by.wave);
      pass2.setBindGroup(0, group);
      pass2.setBindGroup(1, device.createBindGroup({ layout: over, entries: entries2 }));
      pass2.draw(3);
    },
    blended(pass2, format) {
      const by = pipelines.get(format);
      if (!place2 || !bound || !by || share <= 0) return;
      pass2.setBindGroup(0, group);
      pass2.setBindGroup(1, bound);
      pass2.setPipeline(by.rest);
      pass2.draw(4);
    },
    destroy() {
      gpu.free(uniform);
    },
    /** Rest on a place: the way to it (east, up, north) and how far it is, metres, 0 for the sky. `waves`: whether a ring
     * of light runs out from it too. */
    rest(way, distance, waves) {
      place2 = { way, distance };
      reach = 0;
      round = false;
      share = 0;
      wanted = true;
      led = 1;
      wave.began = -Infinity;
      if (waves && distance) runOut(way, distance, WAVE.far * distance, WAVE.long);
    },
    /** Rest on a place of a thing's surface, and send a ring of light over it. `size`: how large it is, metres; `hand`:
     * whether the light is as wide as a hand laid there, as on a person. */
    feel(way, distance, size, hand) {
      this.rest(way, distance, false);
      if (hand) reach = HAND;
      round = true;
      runOut(way, distance, OVER.far * size, OVER.long + OVER.more * size, size);
    },
    /** Be led (attending.js): rest on a place, so strong, 0 to 1, with no coming anew. `wide`: how far
     * it reaches, metres, 0 for the usual. `solid`: it is on what stands, and not on the land. */
    lead({ way, distance, wide, solid }, strength) {
      place2 = { way, distance };
      reach = wide;
      round = solid;
      led = strength;
      wanted = true;
    },
    /** Send a ring of light over the land from a place, so far (m) in so long (s); or over a thing, so large (m). */
    runOut,
    /** Nothing is selected now. */
    clear() {
      wanted = false;
    },
    /** whether it is on its way in or out, or breathing where it is */
    moving: () => wanted || share > 0 || strong > 0
  };
}

// src/arising/regions.js
var FARTHEST = 12e3;
function isOf({ on }, up, ground2, level, sea3, slack) {
  if (on === "land") return Math.abs(up - ground2) < slack;
  if (typeof on === "number") return up > ground2 + 0.1 && up < ground2 + 1.15 * on;
  return level > ground2 && Math.abs(up - level) < slack && (on !== "sea" || level === sea3);
}
var CELL2 = 16;
function nearIn(regions) {
  const cells = /* @__PURE__ */ new Map();
  const wide = regions.filter((one) => one.r > 8 * CELL2);
  for (const one of regions) {
    if (one.r > 8 * CELL2) continue;
    const ends = [one.x - one.r, one.x + one.r, one.z - one.r, one.z + one.r];
    const [x0, x1, z0, z1] = ends.map((n) => Math.floor(n / CELL2));
    for (let i = x0; i <= x1; i++)
      for (let j = z0; j <= z1; j++) {
        const key = `${i} ${j}`;
        const cell = cells.get(key);
        if (cell) cell.push(one);
        else cells.set(key, [...wide, one]);
      }
  }
  return (x, z) => {
    const cell = cells.get(`${Math.floor(x / CELL2)} ${Math.floor(z / CELL2)}`) ?? wide;
    return cell.filter((one) => (x - one.x) ** 2 + (z - one.z) ** 2 < one.r ** 2);
  };
}
var rad = Math.PI / 180;
var off = (a, b) => Math.abs(((a - b + 180) % 360 + 360) % 360 - 180);
function sightOf(regions) {
  const inSight = (land) => regions.flatMap((one) => {
    if (one.r < 1e6) return [one];
    return Array.from({ length: 108 }, (_, i) => {
      const [away, a] = [[120, 400, 1500][i % 3], Math.floor(i / 3) * Math.PI / 18];
      return { ...one, x: away * Math.sin(a), z: away * Math.cos(a), r: away / 6 };
    });
  }).flatMap((one) => {
    const [east, north] = [one.x, -one.z];
    const [ground2, level] = [land.height(east, north), land.water(east, north)];
    const wet = one.on === "water" || one.on === "sea";
    if (wet && !(level > ground2 && (one.on === "water" || level === bellstone_estuary_default.sea))) return [];
    const half2 = typeof one.on === "number" ? 0.5 * one.on : 0;
    const up = (wet ? level : ground2 + half2) - land.eye;
    const away = Math.hypot(east, north);
    if (away > FARTHEST || land.hides(east, north, one.r, up + half2)) return [];
    const tall = half2 || one.r * Math.abs(up) / away;
    const size = Math.min(1, one.r / away) * Math.min(1, tall / away);
    return [
      {
        pan: Math.atan2(east, north) / rad,
        tilt: Math.atan2(up, away) / rad,
        size,
        at: [east, up, north],
        r: one.r,
        stands: typeof one.on === "number"
      }
    ];
  });
  const most = (land) => {
    const all = inSight(land);
    const around = (way) => all.filter((one) => off(one.pan, way) < 24);
    const ways = Array.from({ length: 60 }, (_way, i) => ({ pan: 6 * i, much: sum(around(6 * i)) }));
    const { pan } = ways.reduce((a, b) => b.much > a.much ? b : a);
    return { pan, those: around(pan) };
  };
  const sum = (some) => some.reduce((n, one) => n + one.size, 0);
  return {
    /** why it can't be seen, or null @param {import('./ground.js').Ground} land */
    hidden: (land) => inSight(land).length ? null : "It is out of sight from here.",
    /** toward where most of it is @param {import('./ground.js').Ground} land */
    view(land) {
      const { pan, those } = most(land);
      const mean = (of) => those.reduce((n, one) => n + of(one) * one.size, 0) / sum(those);
      const aside = mean((one) => ((one.pan - pan + 180) % 360 + 360) % 360 - 180);
      return { pan: pan + aside, tilt: mean((one) => one.tilt), fov: 57 };
    },
    /** the part of it there that looks largest: east, up and north of the Eye, how wide it is, metres,
     * and whether it stands on the land
     * @param {import('./ground.js').Ground} land */
    middle(land) {
      const { at: at2, r, stands } = most(land).those.reduce((a, b) => b.size > a.size ? b : a);
      return { at: at2, r, stands };
    }
  };
}
function crest([x, y, z]) {
  const r = Math.hypot(x, y, z);
  return y / r + 0.012 * Math.sin(35 * x / r) * Math.cos(39 * z / r);
}
var CREST = (
  /* wgsl */
  `
fn crest(at: vec3f) -> f32 {
  let d = normalize(at);
  return d.y + 0.012*sin(35.0*d.x)*cos(39.0*d.z);
}`
);

// src/arising/attending.js
var rad2 = Math.PI / 180;
var LEAST2 = 0.3;
var MEADOW = [17, 12, 8, 5, 3];
var GOES3 = 1.2;
var wayOf = (pan, tilt) => [
  Math.sin(pan * rad2) * Math.cos(tilt * rad2),
  Math.sin(tilt * rad2),
  Math.cos(pan * rad2) * Math.cos(tilt * rad2)
];
var toward = (place2) => {
  const distance = Math.hypot(...place2);
  return { way: place2.map((x) => x / distance), distance };
};
function createAttending(_context, { things: { people }, bodies, still, far: far2, breathSound, volume, layer }) {
  let land = (
    /** @type {import('./ground.js').Ground|null} */
    null
  );
  let now = null;
  let gone = Infinity;
  let index = -1;
  let sent = -1;
  function find(thing, v, view) {
    if (!land) throw new Error("Attending: set the land (setLand) before it starts.");
    if (thing === "sun" || thing === "moon") {
      const light = thing === "sun" ? 0 : 1;
      const hidden = outOfSight(v, light);
      if (hidden) return { hidden };
      const [pan, tilt2] = body(v, light);
      const place2 = { way: wayOf(pan, tilt2), distance: 0, wide: 0, solid: false };
      return { at: () => place2, view: { pan, tilt: Math.max(0, 0.8 * tilt2), fov: view.fov }, foot: null };
    }
    if (thing === "stars") {
      if (body(v, 0)[1] > -6) return { hidden: "The stars are not out now." };
      const place2 = { way: wayOf(view.pan, 34), distance: 0, wide: 260, solid: false };
      return { at: () => place2, view: { pan: view.pan, tilt: 26, fov: Math.max(74, view.fov) }, foot: null };
    }
    if (thing === "flowers") {
      if (!bellstone_estuary_default.meadow.flowers.length) return { hidden: "No flowers grow in this meadow." };
      const { water, height } = land;
      const dry = MEADOW.map((away) => [Math.sin(view.pan * rad2), Math.cos(view.pan * rad2)].map((x) => away * x)).find(
        ([x, y]) => height(x, y) > water(x, y)
      );
      if (!dry) return { hidden: "There are no flowers that way." };
      const [east, north] = dry;
      const foot2 = [east, land.height(east, north) - land.eye, north];
      const place2 = { ...toward(foot2), wide: 4, solid: false };
      return { at: () => place2, view: { ...view, tilt: Math.min(view.tilt, -3) }, foot: foot2 };
    }
    if (thing.view) {
      const { pan, tilt: tilt2, fov } = thing.view;
      const way = wayOf(pan, tilt2);
      const distance2 = far2(way);
      const place2 = { way, distance: distance2, wide: 0, solid: false };
      return { at: () => place2, view: { pan, tilt: tilt2, fov }, foot: distance2 ? way.map((x) => x * distance2) : null };
    }
    if (thing.shown) {
      const sight = sightOf(thing.shown);
      const hidden = sight.hidden(land);
      if (hidden) return { hidden };
      const { at: middle, r, stands } = sight.middle(land);
      const near3 = toward(middle);
      const wide = Math.min(Math.max(0.075 * near3.distance, r), 0.5 * near3.distance);
      const place2 = { ...near3, wide, solid: stands };
      return { at: () => place2, view: sight.view(land), foot: middle };
    }
    const person = people[thing.person];
    if (!person) throw new Error(`Attending: nobody here is number ${thing.person} of ${people.length}.`);
    const [on, , out] = bodies.now(thing.person).middle;
    const foot = [on, land.height(on, out) - land.eye, out];
    const at2 = (share) => {
      const along2 = bodies.chakras(thing.person);
      const x = Math.min(share, 0.9999) * (along2.length - 1);
      const [a, b] = [along2[Math.floor(x)], along2[Math.floor(x) + 1]];
      return { ...toward(a.map((n, k) => n + (b[k] - n) * (x % 1))), wide: HAND, solid: true };
    };
    const { distance } = toward(foot);
    const tilt = Math.atan2(foot[1] + person.height / 2, Math.hypot(foot[0], foot[2])) / rad2;
    const near2 = 2 * Math.atan(1.6 / distance) / rad2;
    return { at: at2, view: { pan: Math.atan2(foot[0], foot[2]) / rad2, tilt, fov: Math.max(12, near2) }, foot };
  }
  function prepare() {
    if (!now) return;
    if (!now.with_.lit()) return end();
    const { seen, breaths, inhale, exhale } = now;
    const [t, breath2] = [now.time.now(), inhale + exhale];
    const each = breaths * breath2;
    if (t >= each * seen.length || now.time.now() > gone + GOES3) {
      now = null;
      return layer("attention").clear();
    }
    const i = Math.floor(t / each);
    const [there, inBreath] = [t - i * each, t % breath2];
    const one = seen[i];
    if (i !== index) {
      index = i;
      if (i) now.with_.lead(one.view);
    }
    const last = there >= each - exhale;
    if (last && sent < i && one.foot && !still() && gone === Infinity) {
      sent = i;
      const next = seen[i + 1]?.foot;
      const { way, distance } = toward(one.foot);
      const reach = next ? Math.hypot(...next.map((n, k) => n - one.foot[k])) : 1.7 * distance;
      layer("attention").runOut(way, distance, 1.15 * reach, exhale);
    }
    const comes = there < inhale ? 0 : LEAST2;
    const rising = inBreath < inhale;
    const x = rising ? ease(inBreath / inhale) : ease(1 - (inBreath - inhale) / exhale);
    const from = rising ? comes : last ? 0 : LEAST2;
    const goes = Math.max(0, 1 - Math.max(0, now.time.now() - gone) / GOES3);
    const strength = still() ? Number(gone === Infinity) : (from + (1 - from) * x) * goes;
    layer("attention").lead(one.at(still() ? 0.5 : there / each), strength);
  }
  function end() {
    now = null;
  }
  return {
    name: "attending",
    /** what one takes when it begins (processes.js) */
    ...{ needs: ["light", "breath"], uses: ["view"], controls: [volume] },
    prepare: () => now?.with_.alone(prepare),
    setLand(given2) {
      land = given2;
    },
    destroy: end,
    /** Begin. @param {{on: any[], breaths: number, inhale: number, exhale: number}} of @param {any} v the scene as it is
     * @param {View} view where one looked before @param {import('./processes.js').With} with_ @returns {import('./processes.js').Playing | {hidden: string}} */
    begin({ on, breaths, inhale, exhale }, v, view, with_) {
      const all = on.map((thing) => find(thing, v, view));
      const seen = (
        /** @type {Seen[]} */
        all.filter((one) => !("hidden" in one))
      );
      const passed = [...new Set(all.map((one) => "hidden" in one ? one.hidden : ""))].join(" ").trim();
      if (!seen.length) return { hidden: passed };
      const { time } = with_;
      const mine = { seen, breaths, inhale, exhale, with_, time };
      const breath2 = breathSound.begin({ count: breaths * seen.length, inhale, exhale }, 0, with_);
      now = mine;
      [index, sent, gone] = [-1, -1, Infinity];
      function stage() {
        if (now !== mine || gone < Infinity) return null;
        const each = inhale + exhale;
        const t = time.now();
        const doing = t % each < inhale ? "in" : "out";
        return { doing, breath: Math.floor(t / each), count: breaths * seen.length };
      }
      return {
        ...{ view: seen[0].view, passed },
        moving: () => now === mine,
        /** (the light goes early) */
        stop() {
          breath2.end();
          if (now === mine && gone === Infinity) gone = time.now();
        },
        end() {
          breath2.end();
          if (now !== mine) return;
          end();
          layer("attention").clear();
        },
        stage,
        pause: breath2.pause,
        resume: breath2.resume,
        progress() {
          const at2 = stage();
          return at2 ? `breath ${at2.breath + 1} of ${at2.count}` : "";
        }
        // (no press is on it: a press is a selection, and takes the light)
      };
    },
    moving: () => now !== null && !now.time.paused()
  };
}

// src/arising/rocks.js
var STRIDE = 12;
var CORNER_BYTES = 32;
var MAX_DEPTH = 5;
var MAX_PX_ANGLE = 2 * Math.tan(5 * Math.PI / 360) / 1e3;
var WORKGROUP = 64;
var SHAPE = (
  /* wgsl */
  `
const FACES = 13;
var<private> faces: array<vec4f, FACES>;   // each plane's way out and how far it lies from the middle
var<private> salt: u32;
fn cut(o: vec3f) {
  let own = vec3i(o * 4096.0);
  for (var i = 0; i < FACES; i++) {
    let r = rand4(salt, own + vec3i(i, 0, 0));
    // spread evenly over the ball, each then knocked aside; the first is its top, broad and a little tilted
    let y = 1.0 - 2.0 * (f32(i) + 0.5) / f32(FACES);
    let a = f32(i) * 2.39996 + 6.2832 * fract(o.x);
    var n = vec3f(sqrt(1.0 - y * y) * cos(a), y, sqrt(1.0 - y * y) * sin(a)) + 0.9 * (r.xyz - 0.5);
    if (i == 0) { n = vec3f(0.7 * (r.x - 0.5), 1.0, 0.7 * (r.y - 0.5)); }
    faces[i] = vec4f(normalize(n), select(0.66 + 0.3 * r.w, 0.62 + 0.12 * r.w, i == 0));
  }
}
// the clefts, 0 to 1: where a slow noise crosses its middle, a line over the rock, open along a part of its way
fn cleft(d: vec3f, o: vec3f, wide: f32) -> f32 {
  let open = smoothstep(0.5, 0.68, vnoise3(d * 1.6 + o * 3.1, salt));
  if (open <= 0.0) { return 0.0; }
  return open * (1.0 - smoothstep(0.0, wide, abs(vnoise3(d * vec3f(1.2, 2.6, 1.2) + o * 1.7, salt) - 0.5)));
}
// how far the surface lies from the middle toward d, in half widths
fn stone(d: vec3f, o: vec3f, half_: f32, fp: f32) -> f32 {
  // the planes, the nearest two met in a worn edge
  var near = 1.12;
  var next = 1.2;
  let q = d * 2.6;
  let e = d + 0.1 * (vec3f(vnoise3(q + o, salt), vnoise3(q + o.yzx, salt), vnoise3(q + o.zxy, salt)) - 0.5);
  for (var i = 0; i < FACES; i++) {
    let c = dot(e, faces[i].xyz);
    if (c < 0.2) { continue; }
    let r = faces[i].w / c;
    if (r < near) { next = near; near = r; } else { next = min(next, r); }
  }
  let wear = max(0.05 - (next - near), 0.0);
  var r = near - 5.0 * wear * wear;
  r -= 0.045 * cleft(d, o, 0.035);
  // the skin, by sizes in metres (the finer ones are the pixels': rockSkin)
  let m = d * half_;
  var size = max(0.45, half_ * 0.35);
  for (var k = 0; k < 2; k++) {
    let share = resolved(size, 2.0 * fp);
    if (share <= 0.0) { break; }
    // broken in ridges where it is coarse, only uneven where it is fine
    let v = vnoise3(m / size + o * 2.3 + f32(k) * 7.0, salt) - 0.5;
    r += share * size / half_ * select(0.1 * v, 0.2 * (abs(2.0 * v) - 0.4), k == 0);
    size *= 0.4;
  }
  return r;
}
`
);
var BAKE = (
  /* wgsl */
  `
struct Mesh { corners: u32, rocks: u32, first: u32, edge: f32, seed: u32 }
@group(1) @binding(0) var<uniform> mesh: Mesh;
@group(1) @binding(1) var<storage, read> ways: array<vec4f>;      // the mesh's corners on the unit ball
@group(1) @binding(2) var<storage, read> rocks: array<f32>;       // this depth's rocks, ${STRIDE} numbers each
@group(1) @binding(3) var<storage, read_write> forms: array<vec4f>;
@group(1) @binding(4) var<storage, read> levels: array<f32>;      // the river's, as the grid's heights are laid
// the four points of the grid round a place, and how it lies between them
struct Cell { at: vec4u, part: vec2f, out: bool }
fn cellOf(w: vec2f) -> Cell {
  let row = log(1.0 + length(w) / terrainR0) / terrainDu;
  let column = atan2(w.y, w.x) / terrainDu;
  let n = i32(terrainColumns);
  let i = min(u32(row), terrainRings - 1u) * terrainColumns;
  let j = u32((i32(floor(column)) + n) % n);
  let k = (j + 1u) % terrainColumns;
  let at = vec4u(i + j, i + k, i + terrainColumns + j, i + terrainColumns + k);
  return Cell(at, fract(vec2f(column, row)), row >= f32(terrainRings));
}
fn between(c: Cell, v: vec4f) -> f32 { return mix(mix(v.x, v.y, c.part.x), mix(v.z, v.w, c.part.x), c.part.y); }
/** how high the water stands at a place: the river's level within its reach, else the sea's */
fn waterH(w: vec2f) -> f32 {
  let c = cellOf(w);
  if (c.out) { return terrainSea; }
  return max(terrainSea, between(c, vec4f(levels[c.at.x], levels[c.at.y], levels[c.at.z], levels[c.at.w])));
}
/** the land's height, under the water its bed's (terrainHeight stops at the sea: a stack would stand on the waves) */
fn groundH(w: vec2f) -> f32 {
  let c = cellOf(w);
  return between(c, vec4f(grid[c.at.x], grid[c.at.y], grid[c.at.z], grid[c.at.w]));
}
@compute @workgroup_size(${WORKGROUP}) fn bake(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= mesh.corners || id.y >= mesh.rocks) { return; }
  salt = streamSalt(mesh.seed, S_ROCK_SHAPE);
  let b = ${STRIDE}u * id.y;
  let a = vec4f(rocks[b], rocks[b + 1u], rocks[b + 2u], rocks[b + 3u]);   // x, z, height, width
  let o = vec3f(rocks[b + 4u], rocks[b + 5u], rocks[b + 6u]);
  let turn = rocks[b + 7u];
  let d = ways[id.x].xyz;
  cut(o);
  // half its extent along each of its axes (the planes cut the ball to about four fifths of its width)
  let long_ = 0.25 * sin(o.x);
  let half_ = 0.62 * a.w;
  let fp = mesh.edge * half_;
  let size = vec3f(half_ * (1.0 + long_), 1.3 * a.z, half_ * (1.0 - long_));
  let c = cos(turn);
  let s = sin(turn);
  let r = stone(d, o, half_, fp);
  let e = d.xz * r * size.xz;
  let w = a.xy + vec2f(c * e.x - s * e.y, s * e.x + c * e.y);
  let gv = groundH(w);
  // it leans with the ground it lies on, sunk deeper where that is steep, and its underside reaches into it: ground
  // that falls away never leaves it hanging
  let k = vec2f(0.4 * a.w, 0.0);
  var g = vec2f(groundH(a.xy + k.xy) - groundH(a.xy - k.xy), groundH(a.xy + k.yx) - groundH(a.xy - k.yx)) / (2.0 * k.x);
  let sunk = a.z * (0.08 - 0.35 * smoothstep(0.35, 1.2, length(g)));
  // A boulder keeps its mass on a cliff. Shearing by the full slope stretches it into a blade.
  g *= min(1.0, 0.45 / max(length(g), 0.001));
  var y = groundH(a.xy) + dot(g, w - a.xy) + sunk + size.y * max(d.y * r, -0.3);
  y = mix(y, min(y, gv - 0.15 * a.z), 1.0 - smoothstep(-0.3, 0.0, d.y));
  y = max(y, gv - 0.4 * a.z);
  // One float holds both heights: whole steps of 1/4096 rock height for its foot, the fraction for the wet edge.
  let over = floor((y - gv) / a.z * 4096.0);
  let edge = clamp(0.5 + (y - waterH(w)) / a.z * 0.25, 0.0, 0.99);
  let at = 2u * (mesh.first + id.y * mesh.corners + id.x);
  forms[at] = vec4f(w.x, y - grid[0] - terrainClearance, w.y, over + edge);
  // which way it faces: from its shape toward two ways close by
  let t1 = normalize(select(vec3f(0.0, -d.z, d.y), vec3f(d.z, 0.0, -d.x), abs(d.y) < 0.9));
  let t2 = cross(d, t1);
  let by = 0.5 * mesh.edge;
  let r1 = stone(normalize(d + by * t1), o, half_, fp);
  let r2 = stone(normalize(d + by * t2), o, half_, fp);
  let n = (d - ((r1 - r) * t1 + (r2 - r) * t2) / (by * r)) / size;
  let slow = vnoise3(d * 1.9 + o.zxy, salt);
  forms[at + 1u] = vec4f(normalize(vec3f(c * n.x - s * n.z, n.y, s * n.x + c * n.z)),
    floor(slow * 255.0) + 0.99 * cleft(d, o, 0.03 + mesh.edge));
}
`
);
var ROCK_SKIN = (
  /* wgsl */
  `
struct Skin { colour: vec3f, facing: vec3f }
const ASKEW = mat3x3f(0.36, 0.48, -0.8, -0.8, 0.6, 0.0, 0.48, 0.64, 0.6); // a turn, no axis near another
// m: the place, metres, z south; slow: the stone's tone, 0 to 1; open: 1, less in a cleft; low: 0 at the damp ground, to 1
fn rockSkin(stone_: vec3f, facing: vec3f, m: vec3f, slow: f32, open: f32, low: f32, fp: f32, seed: u32) -> Skin {
  let salt = streamSalt(seed, S_ROCK_SPECK);
  let none = vec4f(0.0, 0.0, 0.0, 0.5);
  var mid = none;
  var fine = none;
  var grain = none;
  let a = resolved(0.17, fp);
  let b = resolved(0.03, fp);
  let c = resolved(0.008, fp);
  if (a > 0.0) { mid = mix(none, vnoise3Grad(m * 6.0, salt), a); }
  // (each size lies its own way, and the fine is bent by the one before it: on the same axes their squares show)
  if (b > 0.0) { fine = mix(none, vnoise3Grad(ASKEW * m * 34.0 + 1.2 * mid.xyz, salt), b); }
  if (c > 0.0) { grain = mix(none, vnoise3Grad(m * ASKEW * 130.0, salt), c); }
  fine = vec4f(fine.xyz * ASKEW, fine.w);
  grain = vec4f(ASKEW * grain.xyz, grain.w);
  var alb = stone_ * mix(vec3f(0.66, 0.63, 0.59), vec3f(1.14, 1.15, 1.16), smoothstep(0.25, 0.75, 0.6 * slow + 0.4 * mid.w));
  let spots = 0.45 * slow + 0.35 * mid.w + 0.2 * fine.w;
  let lichen = smoothstep(0.48, 0.66, spots + 0.16 * (facing.y - 0.45)) * smoothstep(0.3, 0.9, low);
  alb = mix(alb, stone_ * vec3f(1.45, 1.52, 1.28), 0.45 * lichen);
  alb *= (0.8 + 0.4 * fine.w) * (0.8 + 0.4 * grain.w) * open * mix(0.6, 1.0, low);
  let g = 0.22 * mid.xyz + 0.2 * fine.xyz + 0.16 * grain.xyz;
  return Skin(alb, normalize(facing - g + facing * dot(g, facing)));
}
`
);
var ROCK_LIT = (
  /* wgsl */
  `
// the sun on a face whose bumps (slope variance) are too small to draw: Oren-Nayar's diffuse and the bumps' own shadow
fn litRough(n: vec3f, l: vec3f, v: vec3f, variance: f32) -> f32 {
  let ci = dot(n, l);
  if (ci <= 0.0) { return 0.0; }
  if (variance <= 1e-6) { return ci; }
  let A = 1.0 - 0.5 * variance / (variance + 0.33);
  let B = 0.45 * variance / (variance + 0.09);
  let nv = dot(n, v);
  let azimuth = max(dot(l, v) - ci * nv, 0.0) / max(ci, max(nv, 0.01));
  let ci2 = ci * ci;
  let shadow = 0.4 * exp(-ci2 / (max(1.0 - ci2, 1e-6) * (variance + 1e-3)));
  return ci * (A + B * azimuth) * (1.0 - shadow);
}
// a rough solid surface at a place from the Eye: past, the share of the sun that reaches it; cavity, over 0 where it stands open and under it where it is sheltered
fn shadeRough(albedo: vec3f, n: vec3f, v: vec3f, variance: f32, cavity: f32, past: f32, at: vec3f) -> vec3f {
  return albedo * lightOn(n, past * litRough(n, lightWay(), v, variance), 0.75 + 0.35 * cavity, at) * (0.85 + 0.25 * cavity);
}
`
);
var ROCK_SHADE = (
  /* wgsl */
  `
struct Shade { @builtin(position) at: vec4f, @location(0) @interpolate(flat) rock: vec4f }   // x, z, height, width
@vertex fn vs(@builtin(vertex_index) id: u32, @location(0) rock: vec4f) -> Shade {
  return Shade(boxOf(vec2f(rock.x, -rock.y), 0.5 * rock.w, rock.z, id), rock);
}
@fragment fn fs(v: Shade) -> Caster {
  let texel = floor(v.at.xy);
  let ground = groundOf(texel);
  let h = heightAt(ground.xz);
  let size = texelAt(texel);
  let ray = sunRay();
  let half_ = 0.5 * v.rock.w;
  let to = vec2f(v.rock.x, -v.rock.y) - ground.xz;
  let along = dot(to, ray.way);
  let aside = abs(dot(to, vec2f(-ray.way.y, ray.way.x))) / half_;
  if aside >= 1.0 || along < -half_ { discard; return Caster(); }
  // over the slice of it the ray crosses, the grazing ray's height
  let cut = sqrt(1.0 - aside * aside);
  let tall = v.rock.z * cut * clamp(half_ / size, 0.0, 1.0);   // under a texel it sinks away
  let deep = half_ * cut;
  let k = deep * ray.rise / max(tall, 1e-4);
  if along < deep * k / sqrt(1.0 + k * k) { discard; return Caster(); }   // on the lit side of the line the light grazes
  let over = heightAt(ground.xz + to) + sqrt(tall * tall + deep * deep * ray.rise * ray.rise) - along * ray.rise - h;
  return caster(over, along * DISC + 0.5 * size * ray.rise + abs(h) / 1024.0 + 0.1 * tall);
}
`
);
var DRAW2 = (
  /* wgsl */
  `
@group(1) @binding(0) var<uniform> seed: vec4u;
struct Corner {
  @builtin(position) clip: vec4f,
  @location(0) at: vec3f,
  @location(1) facing: vec3f,
  @location(2) over: f32,
  @location(3) dry: f32,
  @location(4) slow: f32,
  @location(5) cleft_: f32,
  @location(6) @interpolate(flat) colour: vec3f,
  @location(7) @interpolate(flat) variance: f32,
  @location(8) @interpolate(flat) grain: f32,
  @location(9) skin: vec3f,
  @location(10) past: f32,
}
fn north(p: vec3f) -> vec3f { return vec3f(p.x, p.y, -p.z); }
fn pixel(at: vec3f) -> f32 { return pixelSize() * length(at); }
@vertex fn rock_vs(@location(0) place: vec4f, @location(1) face: vec4f, @location(2) size: vec4f, @location(3) stone: vec4f) -> Corner {
  var out: Corner;
  out.at = north(place.xyz);
  out.facing = north(face.xyz);
  out.over = floor(place.w) / 4096.0;
  out.past = groundPast(out.at, max(out.over * size.z, 0.0));
  out.dry = (fract(place.w) - 0.5) * 4.0 * size.z;
  out.slow = floor(face.w) / 255.0;
  out.cleft_ = fract(face.w) / 0.99;
  out.colour = pow(stone.rgb, vec3f(2.2));
  out.variance = 0.4 * (1.0 - exp(-stone.w * stone.w / 0.4));
  // Larger outcrops show broad seams at the same scale as the ridges in their baked shape.
  out.grain = 1.0 / max(1.0, size.w * 0.4);
  // the skin's place is Landfall's: metres from the Eye, its height above the sea's zero
  out.skin = (place.xyz + vec3f(0.0, grid[0] + terrainClearance, 0.0)) * out.grain;
  // a corner the lens cannot show, or shows past the seam of a view all round, falls on the rock's middle: a triangle
  // never reaches across the screen
  let middle = clipOf(vec3f(size.x, place.y, -size.y));
  out.clip = clipOf(out.at);
  if (out.clip.z > 1.0 || abs(out.clip.x - middle.x) * view[3].x * pixelSize() > 3.14159) { out.clip = middle; }
  // a rock under a pixel is not drawn
  if (max(size.w, size.z) < pixel(out.at)) { out.clip = vec4f(2.0, 2.0, 2.0, 1.0); }
  return out;
}
@fragment fn rock_fs(p: Corner) -> @location(0) vec4f {
  if (p.dry < 0.0 || (seed.y != 0u && crest(p.at) > bitcast<f32>(seed.z))) { discard; return vec4f(0.0); }
  let v = normalize(-p.at);
  let low = smoothstep(-0.05, 0.35, p.over);
  let open = 1.0 - 0.55 * p.cleft_;
  let wet = mix(0.48, 1.0, smoothstep(0.025, 0.11 + 0.08 * p.slow, p.dry));
  let skin = rockSkin(p.colour * wet, north(normalize(p.facing)), p.skin, p.slow, open, low, pixel(p.at) * p.grain, seed.x);
  var n = north(skin.facing);
  if (dot(n, v) < 0.02) { n = normalize(n + v * (0.02 - dot(n, v))); }
  let snowy = snowedOn(skin.colour, normalize(p.facing).y, skin.colour.g * 7.0 - floor(skin.colour.g * 7.0));
  let lit = shadeRough(snowy, n, v, p.variance, mix(-0.6, 0.6, low) * open, p.past, p.at);
  return vec4f(shown(weathered(lit, p.at)), 1.0);
}
`
);
function fraction(n) {
  const mul = Math.imul;
  let h = (mul(n | 0, 668265263) ^ mul(STREAM.ROCK_SHAPE, 374761393)) >>> 0;
  h = mul(h ^ h >>> 15, 2246822507) >>> 0;
  h = mul(h ^ h >>> 13, 3266489909) >>> 0;
  return ((h ^ h >>> 16) >>> 8) / 16777216;
}
var rockConstants = (r) => [
  ...[r.x, r.z, r.height, r.width],
  ...[0, 1.7, 3.1].map((k) => fraction(r.number + k) * 50),
  fraction(r.number + 5.3) * 6.2832,
  ...r.colour,
  r.roughness
];
var depthOf = (r) => {
  const footprint = Math.max(1, Math.hypot(r.x, r.z)) * MAX_PX_ANGLE;
  return Math.min(MAX_DEPTH, Math.max(1, Math.ceil(Math.log2(0.53 * r.width / (25 * footprint)))));
};
function icosphere(depth) {
  const t = (1 + Math.sqrt(5)) / 2;
  const unit2 = (p) => p.map((x) => x / Math.hypot(...p));
  const ways = [
    ...[
      [-1, t, 0],
      [1, t, 0],
      [-1, -t, 0],
      [1, -t, 0]
    ],
    ...[
      [0, -1, t],
      [0, 1, t],
      [0, -1, -t],
      [0, 1, -t]
    ],
    ...[
      [t, 0, -1],
      [t, 0, 1],
      [-t, 0, -1],
      [-t, 0, 1]
    ]
  ].map(unit2);
  let faces = [
    ...[
      [0, 11, 5],
      [0, 5, 1],
      [0, 1, 7],
      [0, 7, 10],
      [0, 10, 11]
    ],
    ...[
      [1, 5, 9],
      [5, 11, 4],
      [11, 10, 2],
      [10, 7, 6],
      [7, 1, 8]
    ],
    ...[
      [3, 9, 4],
      [3, 4, 2],
      [3, 2, 6],
      [3, 6, 8],
      [3, 8, 9]
    ],
    ...[
      [4, 9, 5],
      [2, 4, 11],
      [6, 2, 10],
      [8, 6, 7],
      [9, 8, 1]
    ]
  ];
  for (let d = 0; d < depth; d++) {
    const known = /* @__PURE__ */ new Map();
    const middle = (a, b) => {
      const key = a < b ? `${a}_${b}` : `${b}_${a}`;
      if (!known.has(key)) known.set(key, ways.push(unit2(ways[a].map((x, i) => x + ways[b][i]))) - 1);
      return known.get(key);
    };
    faces = faces.flatMap(([a, b, c]) => {
      const [ab, bc, ca] = [middle(a, b), middle(b, c), middle(c, a)];
      return [
        [a, ab, ca],
        [b, bc, ab],
        [c, ca, bc],
        [ab, bc, ca]
      ];
    });
  }
  return {
    corners: ways.length,
    ways: Float32Array.from(ways.flatMap((p) => [...p, 0])),
    triangles: Uint16Array.from(faces.flat())
  };
}
var sides = 96;
function revolved(r, land) {
  const base = land.height(r.x, -r.z) - land.eye;
  const rings2 = [0, ...r.radii, 0];
  const last = rings2.length - 1;
  const y = (i) => r.height * Math.min(1, Math.max(0, (i - 1) / (last - 2)));
  const data = new Float32Array(rings2.length * sides * 8);
  for (let i = 0; i <= last; i++) {
    const a = Math.max(0, i - 1), b = Math.min(last, i + 1);
    const slope = Math.atan2(rings2[a] - rings2[b], y(b) - y(a));
    for (let j = 0; j < sides; j++) {
      const angle = j * 2 * Math.PI / sides;
      const x = Math.cos(angle), z = Math.sin(angle);
      data.set(
        [
          r.x + x * rings2[i],
          base + y(i),
          r.z + z * rings2[i],
          Math.floor(4096 * y(i) / r.height) + 0.75,
          x * Math.cos(slope),
          Math.sin(slope),
          z * Math.cos(slope),
          128
        ],
        8 * (i * sides + j)
      );
    }
  }
  return data;
}
function surfaceOf3(rows) {
  const triangles = [];
  for (let i = 0; i < rows - 1; i++)
    for (let j = 0; j < sides; j++) {
      const a = i * sides + j, b = i * sides + (j + 1) % sides;
      triangles.push(a, a + sides, b, b, a + sides, b + sides);
    }
  return { triangles, corners: rows * sides };
}
function meshesOf(rocks) {
  let corner = 0;
  let index = 0;
  const meshes = Array.from({ length: MAX_DEPTH + 2 }, (_, d) => ({
    d,
    rocks: rocks.filter((r) => (r.radii ? MAX_DEPTH + 1 : depthOf(r)) === d)
  })).filter((m) => m.rocks.length > 0).map((m) => {
    const { ways, triangles, corners } = m.d > MAX_DEPTH ? surfaceOf3(m.rocks[0].radii.length + 2) : icosphere(m.d);
    const mesh = { ...m, ways, triangles, corners, first: corner, firstIndex: index };
    corner += mesh.corners * m.rocks.length;
    index += triangles.length;
    return mesh;
  });
  const indices = new Uint16Array(index + index % 2);
  for (const m of meshes) indices.set(m.triangles, m.firstIndex);
  return { meshes, indices, corner };
}
function visibleMeshes(meshes, land) {
  let instance = 0;
  return meshes.flatMap(
    (m) => m.rocks.flatMap((r, k) => {
      const [out, tall] = [0.9 * r.width, 1.6 * r.height + 0.4 * r.width];
      const [east, up, north] = [r.x, land.height(r.x, -r.z) - land.eye, -r.z];
      const rock = {
        r,
        draw: [m.triangles.length, 1, m.firstIndex, m.first + k * m.corners, instance++],
        box: [east - out, east + out, up - tall, up + tall, north - out, north + out],
        angle: Math.max(r.width, r.height) / Math.max(1e-3, Math.hypot(east, up, north) - out - tall)
      };
      return land.hides(east, north, out, up + tall) ? [] : [rock];
    })
  );
}
function lotsBy({ device, gpu, bake, group, levels, seed, made }) {
  return function lotOf(own2) {
    const { meshes, indices, corner } = meshesOf(own2);
    const indexBuffer = made("Arising rock indices", indices, GPUBufferUsage.INDEX);
    const instances = made(
      "Arising rock constants",
      Float32Array.from(
        meshes.flatMap((m) => m.rocks.flatMap((r) => [r.x, r.z, r.height, r.width, ...r.colour, r.roughness]))
      ),
      GPUBufferUsage.VERTEX
    );
    const forms = gpu.buffer({
      label: "Arising rock forms",
      size: corner * CORNER_BYTES,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST
    });
    let standing2 = null;
    function settle2(land) {
      const encoder = device.createCommandEncoder({ label: "Arising rock shapes" });
      const pass2 = encoder.beginComputePass();
      pass2.setPipeline(bake);
      pass2.setBindGroup(0, group);
      const held = [];
      for (const m of meshes) {
        if (!m.ways) {
          for (const [i, r] of m.rocks.entries())
            device.queue.writeBuffer(forms, (m.first + i * m.corners) * CORNER_BYTES, revolved(r, land));
          continue;
        }
        const mesh = new ArrayBuffer(32);
        new Uint32Array(mesh).set([m.corners, m.rocks.length, m.first, 0, seed]);
        new Float32Array(mesh)[3] = 1.1 / 2 ** m.d;
        const buffers = [
          made("Arising rock mesh", new Uint8Array(mesh), GPUBufferUsage.UNIFORM),
          made("Arising rock corners", m.ways, GPUBufferUsage.STORAGE),
          made("Arising rock numbers", Float32Array.from(m.rocks.flatMap(rockConstants)), GPUBufferUsage.STORAGE)
        ];
        held.push(...buffers);
        pass2.setBindGroup(
          1,
          device.createBindGroup({
            layout: bake.getBindGroupLayout(1),
            entries: [...buffers, forms, levels].map((buffer, binding) => ({ binding, resource: { buffer } }))
          })
        );
        pass2.dispatchWorkgroups(Math.ceil(m.corners / WORKGROUP), m.rocks.length);
      }
      pass2.end();
      device.queue.submit([encoder.finish()]);
      for (const buffer of held) gpu.free(buffer);
      standing2 = visibleMeshes(meshes, land);
    }
    return {
      ...{ indexBuffer, instances, forms, settle: settle2 },
      inOrder: meshes.flatMap((m) => m.rocks),
      standing: () => standing2,
      free: () => [indexBuffer, instances, forms].forEach(gpu.free)
    };
  };
}
async function createRocks({ device, code, layout, group, formats: formats2, depth, shade, stats, pictureValues }, { things: { rocks }, river }) {
  const { seed } = bellstone_estuary_default.meadow;
  const gpu = allocator(device, stats);
  const [module, baker, shadeModule] = await Promise.all([
    compileWGSL(device, "Arising rocks", code + NOISE + ROCK_SKIN + ROCK_LIT + CREST + DRAW2),
    compileWGSL(device, "Arising rock shapes", code + NOISE + SHAPE + BAKE),
    compileWGSL(device, "Arising rocks' shadows", shade.code + ROCK_SHADE)
  ]);
  const made = (label, data, usage) => {
    const buffer = gpu.buffer({ label, size: data.byteLength, usage: usage | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(buffer, 0, data);
    return buffer;
  };
  const seedLayout = device.createBindGroupLayout({
    entries: [{ binding: 0, visibility: GPUShaderStage.FRAGMENT, buffer: {} }]
  });
  const levels = made("Arising river levels", river.levels, GPUBufferUsage.STORAGE);
  const seedBuffer = made("Arising rock seed", Uint32Array.of(seed, 0, 0, 0), GPUBufferUsage.UNIFORM);
  const parting = made("Arising parting rocks", Uint32Array.of(seed, 1, 0, 0), GPUBufferUsage.UNIFORM);
  let leaving = null;
  const withSeed = (buffer) => device.createBindGroup({
    layout: seedLayout,
    entries: [{ binding: 0, resource: { buffer } }]
  });
  const seedGroup = withSeed(seedBuffer);
  const away = withSeed(parting);
  const attributes = (first) => [0, 1].map((n) => ({ shaderLocation: first + n, offset: 16 * n, format: "float32x4" }));
  const pipelines = /* @__PURE__ */ new Map();
  const building = formats2.map(async (format) => {
    pipelines.set(
      format,
      await device.createRenderPipelineAsync({
        label: `Arising rocks ${format}`,
        layout: device.createPipelineLayout({ bindGroupLayouts: [layout, seedLayout] }),
        vertex: {
          module,
          entryPoint: "rock_vs",
          buffers: [
            { arrayStride: CORNER_BYTES, attributes: attributes(0) },
            { arrayStride: CORNER_BYTES, stepMode: "instance", attributes: attributes(2) }
          ]
        },
        fragment: { module, entryPoint: "rock_fs", targets: [{ format }] },
        primitive: { cullMode: "none" },
        depthStencil: depth.solid
      })
    );
    stats.pipelineBuilds++;
  });
  const baking = device.createComputePipelineAsync({
    label: "Arising rock shapes",
    layout: device.createPipelineLayout({
      bindGroupLayouts: [
        layout,
        device.createBindGroupLayout({
          entries: ["uniform", "read-only-storage", "read-only-storage", "storage", "read-only-storage"].map(
            (type, binding) => ({
              binding,
              visibility: GPUShaderStage.COMPUTE,
              buffer: { type }
            })
          )
        })
      ]
    }),
    compute: { module: baker, entryPoint: "bake" }
  });
  const shadowing = device.createRenderPipelineAsync({
    label: "Arising rocks' shadows",
    layout: device.createPipelineLayout({ bindGroupLayouts: [shade.layout] }),
    vertex: {
      module: shadeModule,
      entryPoint: "vs",
      buffers: [{ arrayStride: CORNER_BYTES, stepMode: "instance", attributes: attributes(0).slice(0, 1) }]
    },
    fragment: { module: shadeModule, entryPoint: "fs", targets: [shade.solid.target] },
    primitive: { topology: "triangle-strip" },
    depthStencil: shade.solid.depthStencil
  });
  const [bake, shading] = await Promise.all([baking, shadowing, ...building]);
  stats.pipelineBuilds += 2;
  const lotOf = lotsBy({ device, gpu, bake, group, levels, seed, made });
  const lots = [lotOf(rocks)];
  let ground2 = null;
  function setLand(land) {
    ground2 = land;
    for (const lot of lots) lot.settle(land);
  }
  function solid(pass2, format) {
    if (!ground2) throw new Error("Rocks: set the land (setLand) before drawing them.");
    pass2.setPipeline(pipelines.get(format));
    pass2.setBindGroup(0, group);
    pass2.setBindGroup(1, seedGroup);
    const camera = pictureValues();
    const pixel = Math.hypot(camera[4], camera[5], camera[6]);
    const outside = camera[14] < 0.5 ? frustum(camera, 1) : () => false;
    for (const lot of lots) {
      pass2.setVertexBuffer(0, lot.forms);
      pass2.setVertexBuffer(1, lot.instances);
      pass2.setIndexBuffer(lot.indexBuffer, "uint16");
      for (const { r, draw, box, angle } of lot.standing())
        if (angle >= pixel && !outside(...box)) {
          const goes = leaving?.has(r);
          if (goes) pass2.setBindGroup(1, away);
          pass2.drawIndexed(...draw);
          if (goes) pass2.setBindGroup(1, seedGroup);
        }
    }
  }
  function destroy() {
    for (const lot of lots) lot.free();
    for (const buffer of [parting, seedBuffer, levels]) gpu.free(buffer);
  }
  return {
    name: "rocks",
    leave(which, height) {
      leaving = which;
      if (which) device.queue.writeBuffer(parting, 8, Float32Array.of(height));
    },
    /** Draw these rocks' shadows so much smaller. @param {Set<any>} which @param {number} size 0 to 1 */
    shadows(which, size) {
      for (const { inOrder: inOrder2, instances } of lots)
        for (const [i, r] of inOrder2.entries())
          if (which.has(r))
            device.queue.writeBuffer(instances, i * CORNER_BYTES + 8, Float32Array.of(r.height * size, r.width * size));
      shade.renew();
    },
    solid,
    shade(pass2) {
      pass2.setPipeline(shading);
      for (const { instances, inOrder: inOrder2 } of lots) {
        pass2.setVertexBuffer(0, instances);
        drawBoxes(pass2, inOrder2.length);
      }
    },
    /** Stands these beside the scene's own, in place of those added before. @param {any[]} added */
    add(added) {
      const gone = lots.splice(1);
      if (added.length > 0) lots.push(lotOf(added));
      if (ground2) lots[1]?.settle(ground2);
      device.queue.onSubmittedWorkDone().finally(() => {
        for (const lot of gone) lot.free();
      });
      shade.renew();
    },
    setLand,
    destroy
  };
}

// src/arising/words.js
var LINE = 128;
var MARGIN2 = 16;
var DEEP = 0.16;
var WORN = 0.012;
var FONT = '600 100px "Avenir Next", Avenir, "Segoe UI", system-ui, sans-serif';
function nearest(f) {
  const n = f.length;
  const [out, at2, from] = [new Float64Array(n), new Int32Array(n), new Float64Array(n + 1)];
  let k = 0;
  from[0] = -Infinity;
  from[1] = Infinity;
  for (let q = 1; q < n; q++) {
    let meet = 0;
    do {
      const r = at2[k];
      meet = (f[q] + q * q - f[r] - r * r) / (2 * q - 2 * r);
    } while (meet <= from[k] && --k >= 0);
    k++;
    at2[k] = q;
    from[k] = meet;
    from[k + 1] = Infinity;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (from[k + 1] < q) k++;
    out[q] = (q - at2[k]) ** 2 + f[at2[k]];
  }
  return out;
}
function distances(share, width2, height) {
  const all = Float64Array.from({ length: width2 * height }, (_, i) => {
    const covered = share(i);
    return covered >= 1 ? 0 : covered <= 0 ? 1e9 : Math.max(0, 0.5 - covered) ** 2;
  });
  const column = new Float64Array(height);
  for (let x = 0; x < width2; x++) {
    for (let y = 0; y < height; y++) column[y] = all[y * width2 + x];
    const far2 = nearest(column);
    for (let y = 0; y < height; y++) all[y * width2 + x] = far2[y];
  }
  for (let y = 0; y < height; y++) all.set(nearest(all.slice(y * width2, (y + 1) * width2)), y * width2);
  return all.map(Math.sqrt);
}
function half(v) {
  const size = Math.abs(v);
  if (size < 2 ** -14) return v < 0 ? 32768 : 0;
  const power = Math.floor(Math.log2(size));
  const rest = Math.min(1023, Math.round((size / 2 ** power - 1) * 1024));
  return (v < 0 ? 32768 : 0) | power + 15 << 10 | rest;
}
function laidOut(text, pen) {
  const lines = text.split("\n").map((line) => line.trim());
  pen.font = FONT;
  const sizes = lines.map((line) => pen.measureText(line));
  const top = sizes[0].actualBoundingBoxAscent;
  const foot = sizes[sizes.length - 1].actualBoundingBoxDescent;
  const wide = Math.max(...sizes.map((one) => one.actualBoundingBoxRight + one.actualBoundingBoxLeft));
  const scale = LINE / 100;
  const tall = (top + foot + 125 * (lines.length - 1)) * scale;
  const [width2, height] = [Math.ceil(wide * scale) + 2 * MARGIN2, Math.ceil(tall) + 2 * MARGIN2];
  return { lines, sizes, top, scale, tall, width: width2, height };
}
function penOf() {
  const canvas = document.createElement("canvas");
  const pen = canvas.getContext("2d", { willReadFrequently: true });
  if (!pen) throw new Error("Words: this browser gave no 2D canvas to shape the letters on.");
  return { canvas, pen };
}
var measure2 = null;
function widthOf(text) {
  measure2 ??= penOf().pen;
  const { width: width2, tall } = laidOut(text, measure2);
  return (width2 - 2 * MARGIN2) / tall;
}
function lettersOf(text) {
  const { canvas, pen } = penOf();
  const { lines, sizes, top, scale, tall, ...picture } = laidOut(text, pen);
  Object.assign(canvas, picture);
  if (canvas.width > 4096 || canvas.height > 4096)
    throw new Mistake(`\u201C${text.slice(0, 40)}\u2026\u201D is too long to stand in the scene. Write fewer words.`);
  pen.font = FONT;
  pen.setTransform(scale, 0, 0, scale, canvas.width / 2, MARGIN2);
  for (const [i, line] of lines.entries()) {
    const { actualBoundingBoxLeft: left, actualBoundingBoxRight: right } = sizes[i];
    pen.fillText(line, (left - right) / 2, top + 125 * i);
  }
  const { width: width2, height } = canvas;
  const { data } = pen.getImageData(0, 0, width2, height);
  const share = (i) => data[4 * i + 3] / 255;
  if (!data.some((v, i) => i % 4 === 3 && v > 127)) throw new Mistake(`\u201C${text}\u201D has no letters to show.`);
  const out = distances(share, width2, height);
  const deep = distances((i) => 1 - share(i), width2, height);
  const field = Uint16Array.from(out, (far2, i) => half(Math.max(-1, Math.min(1, (far2 - deep[i]) / MARGIN2))));
  return { field, width: width2, height, tall };
}
function standingAt({ width: width2, height, tall }, one, land) {
  const [x, z] = [one.x, -one.z];
  const away = Math.max(Math.hypot(x, z), 1e-3);
  const pixel = one.height / tall;
  const wide = width2 / 2 * pixel;
  const [rx, rz] = [z / away * wide, -x / away * wide];
  const [left, right] = [land.height(x - rx, z - rz), land.height(x + rx, z + rz)];
  const line = LINE * pixel;
  return [
    ...[x, land.height(x, z) - land.eye, z, (right - left) / (2 * wide)],
    ...[wide, height * pixel, DEEP / 2 * line, MARGIN2 * pixel],
    ...[...one.colour, one.roughness, WORN * line, 0, 3, 0]
  ];
}
function lettersOn(device, { field, width: width2, height }) {
  const texture = device.createTexture({
    ...{ label: "Arising letters", size: [width2, height], format: "r16float" },
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST
  });
  device.queue.writeTexture({ texture }, field, { bytesPerRow: 2 * width2 }, [width2, height]);
  return texture;
}
var WORDS = (
  /* wgsl */
  `
// foot: the middle of their foot from the Eye (north is z), and how much the ground climbs to their right;
// size: half their width and their height with the margin, half their depth, and a margin, in metres
// worn: how far their edges are worn; how much thinner than themselves their shadow is; over which crest they have left (regions.js)
struct Words { foot: vec4f, size: vec4f, colour: vec4f, worn: vec4f }
@group(1) @binding(0) var<uniform> words: Words;
@group(1) @binding(1) var letters: texture_2d<f32>;
@group(1) @binding(2) var smooth_: sampler;
fn toEye() -> vec3f { return normalize(vec3f(-words.foot.x, 0.0, -words.foot.z)); }
fn toRight() -> vec3f { let f = toEye(); return vec3f(-f.z, 0.0, f.x); }
// how far a place across and up the letters is from their edge, metres
fn edge(p: vec2f) -> f32 {
  let uv = vec2f(0.5 + 0.5 * p.x / words.size.x, 1.0 - (p.y + words.size.w) / words.size.y);
  return textureSampleLevel(letters, smooth_, uv, 0.0).x * words.size.w;
}
`
);
var DRAW3 = (
  /* wgsl */
  `
fn north(p: vec3f) -> vec3f { return vec3f(p.x, p.y, -p.z); }
struct Side { @builtin(position) clip: vec4f, @location(0) at: vec3f }
@vertex fn vs(@builtin(vertex_index) id: u32) -> Side {
  // the box they fill, its far sides, so that it shows from inside too
  const CORNERS = array<u32, 36>(0,2,1, 1,2,3, 4,5,6, 5,7,6, 0,1,4, 1,5,4, 2,6,3, 3,6,7, 0,4,2, 2,4,6, 1,3,5, 3,7,5);
  let c = CORNERS[id];
  let s = vec3f(f32(c & 1u), f32((c >> 1u) & 1u), f32(c >> 2u));
  let p = vec3f((2.0 * s.x - 1.0) * words.size.x, s.y * words.size.y - words.size.w, (2.0 * s.z - 1.0) * words.size.z);
  let at = words.foot.xyz + toRight() * p.x + vec3f(0.0, p.y + words.foot.w * p.x, 0.0) + toEye() * p.z;
  return Side(clipOf(at), at);
}
fn solid(p: vec3f) -> f32 {
  let d = vec2f(edge(p.xy), abs(p.z) - words.size.z) + words.worn.x;
  return length(max(d, vec2f(0.0))) + min(max(d.x, d.y), 0.0) - words.worn.x;
}
// a place from the Eye, among the letters: across, up from the ground under it, and toward the Eye
fn among(q: vec3f) -> vec3f {
  let x = dot(q, toRight());
  return vec3f(x, q.y - words.foot.w * x, dot(q, toEye()));
}
struct Seen { @location(0) colour: vec4f, @builtin(frag_depth) depth: f32 }
@fragment fn fs(side: Side) -> Seen {
  let way = normalize(side.at);
  let from_ = among(-words.foot.xyz);
  let along = among(way);
  let low = vec3f(-words.size.x, -words.size.w, -words.size.z);
  let high = vec3f(words.size.x, words.size.y - words.size.w, words.size.z);
  let a = (low - from_) / along;
  let b = (high - from_) / along;
  let near = min(a, b);
  let far = max(a, b);
  var t = max(max(near.x, near.y), max(near.z, 0.0));
  let end = min(far.x, min(far.y, far.z));
  let fine = 0.35 * pixelSize() * max(t, 0.1);
  var met = false;
  for (var i = 0; i < 64 && t < end; i++) {
    let d = solid(from_ + along * t);
    if (d < fine) { met = true; break; }
    t += max(0.9 * d, fine);
  }
  if (!met) { discard; }
  let p = from_ + along * t;
  let at = way * t;
  if (crest(at) > words.worn.z) { discard; }
  let e = max(0.5 * words.size.w / ${MARGIN2}.0, fine);
  let k = vec2f(1.0, -1.0);
  let g = normalize(k.xyy * solid(p + k.xyy * e) + k.yyx * solid(p + k.yyx * e) + k.yxy * solid(p + k.yxy * e) + k.xxx * solid(p + k.xxx * e));
  var n = normalize(toRight() * g.x + vec3f(0.0, g.y, 0.0) + toEye() * g.z);
  if (dot(n, -way) < 0.02) { n = normalize(n - way * (0.02 + dot(n, way))); }
  let past = groundPast(at, max(p.y, 0.0));
  // (the ground takes some of the sky from their foot)
  let open = mix(0.55, 1.0, smoothstep(0.0, 0.5 * words.size.y, p.y));
  let variance = 0.4 * (1.0 - exp(-words.colour.w * words.colour.w / 0.4));   // (rocks.js)
  let colour = snowedOn(pow(words.colour.rgb, vec3f(2.2)), n.y, 0.5);
  let lit = colour * lightOn(n, past * litRough(n, lightWay(), -way, variance), open, at);
  return Seen(vec4f(shown(weathered(lit, at)), 1.0), t / (t + 50.0));
}
`
);
var WORDS_SHADE = (
  /* wgsl */
  `
fn inked(p: vec2f) -> bool { return edge(p) + words.worn.y < 0.0; }
@vertex fn vs(@builtin(vertex_index) id: u32) -> @builtin(position) vec4f {
  let tall = words.size.y + abs(words.foot.w) * words.size.x;
  return boxOf(words.foot.xz, words.size.x, tall, id);
}
@fragment fn fs(@builtin(position) at: vec4f) -> Caster {
  let texel = floor(at.xy);
  let ground = groundOf(texel);
  let ray = sunRay();
  let f = toEye();
  let across = dot(ray.way, f.xz);
  let to = words.foot.xz - ground.xz;
  // (a sun in their own plane shows them edge on, and they are as deep as they are)
  let along = dot(to, f.xz) / select(min(across, -0.05), max(across, 0.05), across > 0.0);
  let size = texelAt(texel);
  if (along < -size) { discard; return Caster(); }
  let x = dot(ground.xz + ray.way * along - words.foot.xz, toRight().xz);
  if (abs(x) >= words.size.x) { discard; return Caster(); }
  let base = heightAt(words.foot.xz) + words.foot.w * x;
  let y = heightAt(ground.xz) + along * ray.rise - base;
  let step_ = words.size.w / 4.0;
  if (y > words.size.y || !inked(vec2f(x, max(y, 0.0)))) { discard; return Caster(); }
  // up through the letter, to where the sun shows over it
  var over = max(-y, 0.0) + step_;
  for (var i = 0; i < 96 && inked(vec2f(x, y + over)); i++) { over += step_; }
  return caster(over, max(along, 0.0) * DISC + 0.5 * size * ray.rise + 0.01);
}
`
);
async function createWords({ device, code, layout, group, formats: formats2, depth, shade, stats }, { things }) {
  const gpu = allocator(device, stats);
  const own2 = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: {} },
      { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: {} },
      { binding: 2, visibility: GPUShaderStage.FRAGMENT, sampler: {} }
    ]
  });
  const filter = device.createSampler({ magFilter: "linear", minFilter: "linear" });
  const stand = (one) => {
    const letters = lettersOf(one.text);
    const texture = lettersOn(device, letters);
    stats.uploadedBytes += letters.field.byteLength;
    const buffer = gpu.buffer({ size: 64, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    const shape = device.createBindGroup({
      layout: own2,
      entries: [
        { binding: 0, resource: { buffer } },
        { binding: 1, resource: texture.createView() },
        { binding: 2, resource: filter }
      ]
    });
    return { one, letters, texture, buffer, shape };
  };
  const pipelines = /* @__PURE__ */ new Map();
  async function build() {
    const [module, shading] = await Promise.all([
      compileWGSL(device, "Arising words", code + ROCK_LIT + CREST + WORDS + DRAW3),
      compileWGSL(device, "Arising words' shadows", shade.code + WORDS + WORDS_SHADE)
    ]);
    const building = formats2.map(async (format) => {
      const pipeline = await device.createRenderPipelineAsync({
        label: `Arising words ${format}`,
        layout: device.createPipelineLayout({ bindGroupLayouts: [layout, own2] }),
        vertex: { module, entryPoint: "vs" },
        fragment: { module, entryPoint: "fs", targets: [{ format }] },
        primitive: { cullMode: "front" },
        depthStencil: depth.solid
      });
      pipelines.set(format, pipeline);
    });
    const shadows = device.createRenderPipelineAsync({
      label: "Arising words' shadows",
      layout: device.createPipelineLayout({ bindGroupLayouts: [shade.layout, own2] }),
      vertex: { module: shading, entryPoint: "vs" },
      fragment: { module: shading, entryPoint: "fs", targets: [shade.solid.target] },
      primitive: { topology: "triangle-strip" },
      depthStencil: shade.solid.depthStencil
    });
    pipelines.set("shade", await shadows);
    await Promise.all(building);
    stats.pipelineBuilds += formats2.length + 1;
  }
  let built = null;
  const standing2 = (
    /** @type {Said[]} */
    things.words.map(stand)
  );
  if (standing2.length > 0) {
    built = build();
    await built;
  }
  const authored = standing2.length;
  let ground2 = null;
  const settle2 = ({ one, letters, buffer }) => {
    if (ground2) device.queue.writeBuffer(buffer, 0, Float32Array.from(standingAt(letters, one, ground2)));
  };
  const free = ({ texture, buffer }) => {
    texture.destroy();
    gpu.free(buffer);
  };
  return {
    name: "words",
    /** Stands them on the terrain now in the grid, their feet along its slope. */
    setLand(land) {
      ground2 = land;
      standing2.forEach(settle2);
    },
    /** Stands these beside the scene's own, in place of those added before. @param {Said[]} added */
    async add(added) {
      if (added.length > 0) {
        built ??= build().catch((error) => {
          built = null;
          throw error;
        });
        await built;
      }
      const made = [];
      try {
        for (const one of added) made.push(stand(one));
      } catch (error) {
        made.forEach(free);
        throw error;
      }
      made.forEach(settle2);
      const gone = standing2.splice(authored, Infinity, ...made);
      device.queue.onSubmittedWorkDone().finally(() => {
        for (const one of gone) free(one);
      });
      shade.renew();
    },
    /** These leave from the top down, as rocks do (regions.js), and their shadow thins as they go. @param {Set<Said>} which
     * @param {number} height the crest over which they have left; 3: none of it @param {number} share */
    leave(which, height, share) {
      for (const { one, letters, buffer } of standing2) {
        if (!which.has(one)) continue;
        const thinner = share * 0.12 * one.height * LINE / letters.tall;
        device.queue.writeBuffer(buffer, 52, Float32Array.of(thinner, height));
      }
      shade.renew();
    },
    solid(pass2, format) {
      if (standing2.length === 0) return;
      pass2.setPipeline(pipelines.get(format));
      pass2.setBindGroup(0, group);
      for (const one of standing2) {
        pass2.setBindGroup(1, one.shape);
        pass2.draw(36);
      }
    },
    shade(pass2) {
      if (standing2.length === 0) return;
      pass2.setPipeline(pipelines.get("shade"));
      for (const one of standing2) {
        pass2.setBindGroup(1, one.shape);
        drawBoxes(pass2, 1);
      }
    },
    destroy() {
      standing2.forEach(free);
    }
  };
}

// src/arising/bending.js
var PIECES = 4;
var MAP = 384;
var RADII = 129;
var PIECE = 28;
var LEAST3 = 0.07;
var PARTS = (
  /* wgsl */
  `
struct Piece { middle: vec4f, lean: vec4f, size: vec4f, offsets: vec4f, colour: vec4f, how: vec4f, ground: vec4f }
// amount: how far it has gone, 0 to 1, then how many pieces, the rocks' seed, the words' half width; stretch: the thing's
// own size times this is its size now; box: half its width, how far it goes under the ground and over it, half its depth
struct Bend { amount: vec4f, stretch: vec4f, box: vec4f, pieces: array<Piece, ${PIECES}>, radii: array<vec4f, ${Math.ceil(RADII * PIECES / 4)}> }
// a way from a rock's middle as a point of its map, 0 to 1, up in the middle of it (an octahedron laid flat), and back
fn onMap_(d: vec3f) -> vec2f {
  let q = d.xz / (abs(d.x) + abs(d.y) + abs(d.z));
  let turned = (1.0 - abs(q.yx)) * select(vec2f(-1.0), vec2f(1.0), q >= vec2f(0.0));
  return 0.5 + 0.5 * select(turned, q, d.y >= 0.0);
}
fn offMap(m: vec2f) -> vec3f {
  let q = 2.0 * m - 1.0;
  let y = 1.0 - abs(q.x) - abs(q.y);
  let turned = (1.0 - abs(q.yx)) * select(vec2f(-1.0), vec2f(1.0), q >= vec2f(0.0));
  let xz = select(turned, q, y >= 0.0);
  return normalize(vec3f(xz.x, y, xz.y));
}
`
);
var MAPPING = (
  /* wgsl */
  `
@group(0) @binding(0) var<uniform> bend: Bend;
struct Whole { @builtin(position) clip: vec4f, @location(0) @interpolate(flat) piece: u32 }
@vertex fn vs(@builtin(vertex_index) id: u32, @builtin(instance_index) piece: u32) -> Whole {
  return Whole(vec4f(f32(id & 1u) * 4.0 - 1.0, f32(id >> 1u) * 4.0 - 1.0, 0.0, 1.0), piece);
}
@fragment fn fs(v: Whole) -> @location(0) vec4f {
  let one = bend.pieces[v.piece];
  if (one.how.x > 0.5) { return vec4f(0.0); }
  salt = streamSalt(u32(bend.amount.z), S_ROCK_SHAPE);
  let o = one.offsets.xyz;
  cut(o);
  let d = offMap(v.clip.xy / ${MAP}.0);
  // (the corners of a rock's mesh catch about two fifths of a cleft: no more of it here, so that it is the same rock when
  // it begins to bend; 0.045 and 0.035 are stone's own)
  let whole = stone(d, o, one.lean.w, one.offsets.w) + 0.6 * 0.045 * cleft(d, o, 0.035);
  return vec4f(whole, vnoise3(d * 1.9 + o.zxy, salt), 0.4 * cleft(d, o, 0.03 + one.how.y), 1.0);
}
`
);
var BEND = (
  /* wgsl */
  `
@group(1) @binding(4) var maps: texture_2d_array<f32>;
fn mapAt(k: i32, d: vec3f) -> vec4f {
  let p = onMap_(d) * ${MAP}.0 - 0.5;
  let i = vec2i(floor(p));
  let f = fract(p);
  let last = vec2i(${MAP - 1});
  let a = clamp(i, vec2i(0), last);
  let b = clamp(i + 1, vec2i(0), last);
  return mix(mix(textureLoad(maps, a, k, 0), textureLoad(maps, vec2i(b.x, a.y), k, 0), f.x),
    mix(textureLoad(maps, vec2i(a.x, b.y), k, 0), textureLoad(maps, b, k, 0), f.x), f.y);
}
@group(1) @binding(3) var<uniform> bend: Bend;
struct Side { @builtin(position) clip: vec4f, @location(0) at: vec3f }
@vertex fn vs(@builtin(vertex_index) id: u32) -> Side {
  const CORNERS = array<u32, 36>(0,2,1, 1,2,3, 4,5,6, 5,7,6, 0,1,4, 1,5,4, 2,6,3, 3,6,7, 0,4,2, 2,4,6, 1,3,5, 3,7,5);
  let c = CORNERS[id];
  let s = vec3f(f32(c & 1u), f32((c >> 1u) & 1u), f32(c >> 2u));
  let p = mix(vec3f(-bend.box.x, bend.box.y, -bend.box.w), vec3f(bend.box.x, bend.box.z, bend.box.w), s);
  let at = words.foot.xyz + toRight() * p.x + vec3f(0.0, p.y, 0.0) + toEye() * p.z;
  return Side(clipOf(at), at);
}
fn north(p: vec3f) -> vec3f { return vec3f(p.x, p.y, -p.z); }
fn radiusAt(k: i32, up: f32) -> f32 {
  let at = clamp(up, 0.0, 1.0) * ${RADII - 1}.0;
  let i = min(i32(at), ${RADII - 2});
  let a = k * ${RADII} + i;
  return mix(bend.radii[a / 4][a % 4], bend.radii[(a + 1) / 4][(a + 1) % 4], at - f32(i));
}
// the place on a rock's own ball, in its axes
fn onBall(one: Piece, w: vec3f) -> vec3f {
  let rel = w - one.middle.xyz;
  let y = rel.y - dot(one.lean.xy, rel.xz);
  let c = cos(one.size.w);
  let s = sin(one.size.w);
  return vec3f(c * rel.x + s * rel.z, y, c * rel.z - s * rel.x) / one.size.xyz;
}
// how far a place is from a piece as it stands, about: never more than it is
fn piece(k: i32, w: vec3f) -> f32 {
  let one = bend.pieces[k];
  if (one.how.x > 0.5) {
    let rel = w - one.middle.xyz;
    let high = one.middle.w;
    let side = length(rel.xz) - radiusAt(k, rel.y / high);
    // (its radius may leap from one height to the next, so no step is long)
    return min(max(side, max(-rel.y, rel.y - high)), 0.05 * high);
  }
  let q = onBall(one, w);
  let l = max(length(q), 1e-4);
  let least = min(one.size.x, min(one.size.y, one.size.z));
  if (l > 1.35) { return (l - 1.25) * least; }
  return 0.7 * (l - mapAt(k, q / l).x) * least;
}
// the share of the way each part across it has gone: the left goes first
fn gone(x: f32) -> f32 {
  let across = clamp(0.5 + 0.5 * x / bend.amount.w, 0.0, 1.0);
  return smoothstep(0.0, 1.0, clamp(bend.amount.x * 1.7 - 0.7 * across, 0.0, 1.0));
}
// a place on the thing as it stood, from the Eye in Landfall's frame, for one across, up and toward the Eye now
fn before(p: vec3f) -> vec3f {
  let s = p / bend.stretch.xyz;
  return north(words.foot.xyz + toRight() * s.x + vec3f(0.0, s.y, 0.0) + toEye() * s.z);
}
struct Near { far: f32, piece: i32 }
fn thing(p: vec3f) -> Near {
  let w = before(p);
  var near = Near(1e9, 0);
  for (var k = 0; k < i32(bend.amount.y); k++) {
    let d = piece(k, w);
    if (d < near.far) { near = Near(d, k); }
  }
  near.far *= min(bend.stretch.x, min(bend.stretch.y, bend.stretch.z));
  return near;
}
fn lettersFar(p: vec3f) -> f32 {
  let up = p.y - words.foot.w * p.x;
  let middle = 0.5 * words.size.y - words.size.w;
  let beyond = length(max(vec2f(abs(p.x) - words.size.x, abs(up - middle) - 0.5 * words.size.y), vec2f(0.0)));
  let d = vec2f(edge(vec2f(p.x, up)) + beyond, abs(p.z) - words.size.z) + words.worn.x;
  return length(max(d, vec2f(0.0))) + min(max(d.x, d.y), 0.0) - words.worn.x;
}
fn solid(p: vec3f) -> f32 {
  let t = gone(p.x);
  if (t >= 1.0) { return lettersFar(p); }
  let own = thing(p).far;
  if (t <= 0.0) { return own; }
  return mix(own, lettersFar(p), t);
}
struct Seen { @location(0) colour: vec4f, @builtin(frag_depth) depth: f32 }
@fragment fn fs(side: Side) -> Seen {
  let seed = u32(bend.amount.z);
  let way = normalize(side.at);
  let r = toRight();
  let f = toEye();
  let from_ = vec3f(dot(-words.foot.xyz, r), -words.foot.y, dot(-words.foot.xyz, f));
  let along = vec3f(dot(way, r), way.y, dot(way, f));
  let a = (vec3f(-bend.box.x, bend.box.y, -bend.box.w) - from_) / along;
  let b = (vec3f(bend.box.x, bend.box.z, bend.box.w) - from_) / along;
  let first = min(a, b);
  let last = max(a, b);
  var t = max(max(first.x, first.y), max(first.z, 0.0));
  let end = min(last.x, min(last.y, last.z));
  let fine = 0.35 * pixelSize() * max(t, 0.1);
  var met = false;
  for (var i = 0; i < 90 && t < end; i++) {
    let d = solid(from_ + along * t);
    if (d < fine) { met = true; break; }
    t += max(0.8 * d, fine);
  }
  if (!met) { discard; }
  let p = from_ + along * t;
  let at = way * t;
  let own = thing(p);
  let one = bend.pieces[own.piece];
  let e = max(0.006 * one.middle.w, fine);
  let k = vec2f(1.0, -1.0);
  let g = normalize(k.xyy * solid(p + k.xyy * e) + k.yyx * solid(p + k.yyx * e) + k.yxy * solid(p + k.yxy * e) + k.xxx * solid(p + k.xxx * e));
  let facing = normalize(r * g.x + vec3f(0.0, g.y, 0.0) + f * g.z);
  // its own skin, which goes with it (rocks.js, rock_fs)
  let w = before(p);
  var slow = 0.5;
  var open = 1.0;
  if (one.how.x < 0.5) {
    let rock = mapAt(own.piece, normalize(onBall(one, w)));
    slow = rock.y;
    open = 1.0 - 0.55 * rock.z;
  }
  let up = w.y - one.ground.z - dot(one.ground.xy, w.xz - one.middle.xz);   // over the ground under it
  let over = up / one.middle.w;
  let low = smoothstep(-0.05, 0.35, over);
  let grain = 1.0 / max(1.0, one.how.z * 0.4);
  let colour = pow(one.colour.rgb, vec3f(2.2));
  let place = (w + vec3f(0.0, grid[0] + terrainClearance, 0.0)) * grain;
  let skin = rockSkin(colour, north(facing), place, slow, open, low, pixelSize() * t * grain, seed);
  var n = north(skin.facing);
  if (dot(n, -way) < 0.02) { n = normalize(n - way * (0.02 + dot(n, way))); }
  let snowy = snowedOn(skin.colour, facing.y, skin.colour.g * 7.0 - floor(skin.colour.g * 7.0));
  let variance = 0.4 * (1.0 - exp(-one.colour.w * one.colour.w / 0.4));
  let lit = shadeRough(snowy, n, -way, variance, mix(-0.6, 0.6, low) * open, groundPast(at, max(up * bend.stretch.y, 0.0)), at);
  return Seen(vec4f(shown(weathered(lit, at)), 1.0), t / (t + 50.0));
}
`
);
var smooth4 = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
function pieceOf(r, land) {
  const high = (x, z) => land.height(x, -z);
  const round = r.radii !== void 0;
  const [, , , , ...rest] = rockConstants(r);
  const [ox, oy, oz, turn2] = rest;
  const half2 = 0.62 * r.width;
  const long = 0.25 * Math.sin(ox);
  const k = 0.4 * r.width;
  const climbs = [
    (high(r.x + k, r.z) - high(r.x - k, r.z)) / (2 * k),
    (high(r.x, r.z + k) - high(r.x, r.z - k)) / (2 * k)
  ];
  let lean2 = [0, 0];
  let sunk = 0;
  if (!round) {
    const steep = Math.hypot(...climbs);
    sunk = r.height * (0.08 - 0.35 * smooth4(0.35, 1.2, steep));
    lean2 = climbs.map((one) => one * Math.min(1, 0.45 / Math.max(steep, 1e-3)));
  }
  const edge = round ? 0 : 1.1 / 2 ** depthOf(r);
  return [
    ...[r.x, high(r.x, r.z) + sunk - land.eye, r.z, r.height],
    ...[...lean2, 0, half2],
    ...[half2 * (1 + long), 1.3 * r.height, half2 * (1 - long), turn2],
    ...[ox, oy, oz, edge * half2],
    ...[...r.colour, r.roughness],
    ...[Number(round), edge, r.width, 0],
    ...round ? [0, 0] : climbs,
    ...[high(r.x, r.z) - land.eye, 0]
  ];
}
async function createBending({ device, code, layout, group, formats: formats2, depth, shade, stats }, layer) {
  const gpu = allocator(device, stats);
  const { VERTEX, FRAGMENT } = GPUShaderStage;
  const own2 = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: VERTEX | FRAGMENT, buffer: {} },
      { binding: 1, visibility: FRAGMENT, texture: {} },
      { binding: 2, visibility: FRAGMENT, sampler: {} },
      { binding: 3, visibility: VERTEX | FRAGMENT, buffer: {} },
      { binding: 4, visibility: FRAGMENT, texture: { sampleType: "unfilterable-float", viewDimension: "2d-array" } }
    ]
  });
  const [module, shading, mapper] = await Promise.all([
    compileWGSL(device, "Arising bending", code + NOISE + ROCK_SKIN + ROCK_LIT + WORDS + PARTS + BEND),
    compileWGSL(device, "Arising bending's shadow", shade.code + WORDS + WORDS_SHADE),
    compileWGSL(device, "Arising rocks' maps", NOISE + SHAPE + PARTS + MAPPING)
  ]);
  const pipelines = /* @__PURE__ */ new Map();
  const building = formats2.map(async (format) => {
    const pipeline = await device.createRenderPipelineAsync({
      label: `Arising bending ${format}`,
      layout: device.createPipelineLayout({ bindGroupLayouts: [layout, own2] }),
      vertex: { module, entryPoint: "vs" },
      fragment: { module, entryPoint: "fs", targets: [{ format }] },
      primitive: { cullMode: "front" },
      depthStencil: depth.solid
    });
    pipelines.set(format, pipeline);
  });
  const shadow = await device.createRenderPipelineAsync({
    label: "Arising bending's shadow",
    layout: device.createPipelineLayout({ bindGroupLayouts: [shade.layout, own2] }),
    vertex: { module: shading, entryPoint: "vs" },
    fragment: { module: shading, entryPoint: "fs", targets: [shade.solid.target] },
    primitive: { topology: "triangle-strip" },
    depthStencil: shade.solid.depthStencil
  });
  const mapping = await device.createRenderPipelineAsync({
    label: "Arising rocks' maps",
    layout: "auto",
    vertex: { module: mapper, entryPoint: "vs" },
    fragment: { module: mapper, entryPoint: "fs", targets: [{ format: "rgba32float" }] }
  });
  await Promise.all(building);
  stats.pipelineBuilds += formats2.length + 2;
  const filter = device.createSampler({ magFilter: "linear", minFilter: "linear" });
  const buffer = (label, numbers) => gpu.buffer({ label, size: 4 * numbers, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const wordsBuffer = buffer("Arising bent words", 16);
  const bendBuffer = buffer("Arising bend", 12 + PIECE * PIECES + 4 * Math.ceil(RADII * PIECES / 4));
  function map(count) {
    const maps = device.createTexture({
      ...{ label: "Arising rocks' maps", size: [MAP, MAP, count], format: "rgba32float" },
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING
    });
    const encoder = device.createCommandEncoder({ label: "Arising rocks' maps" });
    const bound = device.createBindGroup({
      layout: mapping.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: { buffer: bendBuffer } }]
    });
    for (let i = 0; i < count; i++) {
      const view = maps.createView({ dimension: "2d", baseArrayLayer: i, arrayLayerCount: 1 });
      const pass2 = encoder.beginRenderPass({ colorAttachments: [{ view, loadOp: "clear", storeOp: "store" }] });
      pass2.setPipeline(mapping);
      pass2.setBindGroup(0, bound);
      pass2.draw(3, 1, 0, i);
      pass2.end();
    }
    device.queue.submit([encoder.finish()]);
    return maps;
  }
  let now = null;
  const spent = [];
  return {
    /** Whether these rocks can bend: few, and on dry land, for the water's edge is drawn on a rock and not here. */
    can: (rocks, land) => rocks.size > 0 && rocks.size <= PIECES && [...rocks].every((r) => land.height(r.x, -r.z) > land.water(r.x, -r.z) + 0.2 * r.height),
    /** Make ready to bend them. @param {Set<any>} rocks @param {string} text @param {any} land */
    begin(rocks, text, land) {
      const all = [...rocks];
      const middle = (key) => all.reduce((sum, r) => sum + r[key], 0) / all.length;
      const [x, z] = [middle("x"), middle("z")];
      const reach = Math.max(...all.map((r) => Math.hypot(r.x - x, r.z - z) + 0.75 * r.width));
      const top = Math.max(...all.map((r) => r.height));
      const letters = lettersOf(text);
      const height = Math.max(top, LEAST3 * Math.hypot(x, z));
      const words = standingAt(letters, { x, z, height, colour: all[0].colour, roughness: all[0].roughness }, land);
      const texture = lettersOn(device, letters);
      const pieces = new Float32Array(PIECE * PIECES);
      const radii = new Float32Array(4 * Math.ceil(RADII * PIECES / 4));
      for (const [i, r] of all.entries()) {
        pieces.set(pieceOf(r, land), PIECE * i);
        if (r.radii) radii.set(r.radii, RADII * i);
      }
      device.queue.writeBuffer(bendBuffer, 0, Float32Array.of(0, all.length, bellstone_estuary_default.meadow.seed, 0));
      device.queue.writeBuffer(bendBuffer, 48, pieces);
      const maps = map(all.length);
      device.queue.writeBuffer(bendBuffer, 4 * (12 + PIECE * PIECES), radii);
      const bound = device.createBindGroup({
        layout: own2,
        entries: [
          { binding: 0, resource: { buffer: wordsBuffer } },
          { binding: 1, resource: texture.createView() },
          { binding: 2, resource: filter },
          { binding: 3, resource: { buffer: bendBuffer } },
          { binding: 4, resource: maps.createView({ dimension: "2d-array" }) }
        ]
      });
      now = { rocks, count: all.length, words, textures: [texture, maps], bound, reach, top, share: 0 };
    },
    /** Bend so far, 0 to 1. @param {number} share */
    set(share) {
      if (!now || share === now.share) return;
      now.share = share;
      const { words, reach, top, rocks, count } = now;
      const [wide, high, deep] = words.slice(4, 7);
      const early = smooth4(0, 0.6, share);
      const to = (a, b) => 1 + (b / a - 1) * early;
      const stretch = [to(0.66 * reach, wide), to(1.2 * top, high), to(reach, 2.5 * deep)];
      const slope = Math.abs(words[3]) * wide;
      const box = [
        Math.max(reach * stretch[0], share > 0 ? wide : 0),
        -0.3 * top - slope,
        Math.max(1.6 * top * stretch[1], high + slope),
        Math.max(reach * stretch[2], deep)
      ];
      const numbers = [share, count, bellstone_estuary_default.meadow.seed, wide, ...stretch, 0, ...box];
      device.queue.writeBuffer(bendBuffer, 0, Float32Array.from(numbers));
      words[13] = (1 - ease(share)) * words[7];
      device.queue.writeBuffer(wordsBuffer, 0, Float32Array.from(words));
      layer("rocks").leave(share > 0 ? rocks : null, -2);
      layer("rocks").shadows(rocks, 1 - ease(share));
    },
    /** The thing is whole again. */
    end() {
      if (!now) return;
      this.set(0);
      spent.push(now.textures);
      if (spent.length > 1) for (const one of spent.shift() ?? []) one.destroy();
      now = null;
    },
    /** Whether a point of the picture is on the words, about. */
    at(v, w, h, x, y, finger) {
      if (!now) return false;
      const [east, foot, north, , wide, high] = now.words;
      const middle = project(v, [east, foot + 0.4 * high, north], w, h);
      const reach = Math.max(finger, 0.5 * wide * h / Math.hypot(east, north) / (0.0175 * v.fov));
      return middle !== null && Math.hypot(x - middle[0], y - middle[1]) < reach;
    },
    solid(pass2, format) {
      if (!now?.share) return;
      pass2.setPipeline(pipelines.get(format));
      pass2.setBindGroup(0, group);
      pass2.setBindGroup(1, now.bound);
      pass2.draw(36);
    },
    shade(pass2) {
      if (!now?.share) return;
      pass2.setPipeline(shadow);
      pass2.setBindGroup(1, now.bound);
      drawBoxes(pass2, 1);
    },
    destroy() {
      for (const one of [...spent.flat(), ...now?.textures ?? []]) one.destroy();
      for (const one of [wordsBuffer, bendBuffer]) gpu.free(one);
    }
  };
}

// src/arising/breathing-wgsl.js
var FLIGHT = 24;
var BREATHING = (
  /* wgsl */
  `
struct Ink {
  at: vec4f,       // the drop's place, from the Eye (east, up, north), and its radius, metres
  right: vec4f,    // the picture's right; how dark it is, 0 by day to 1
  up: vec4f,       // its up; the breath, 0 to 1
  ring: vec4f,     // the circle's radius; the share of it that is laid; how far it has turned (radians); how thick it still is
  heart: vec4f,    // where the circle's middle is from the drop, right and up; how warm it glows; how far all of it reaches
  flight: array<vec4f, ${FLIGHT}>,   // from the circle's middle, right and up; its radius
}
@group(1) @binding(0) var<uniform> ink: Ink;
struct Sheet { @builtin(position) clip: vec4f, @location(0) p: vec2f, @location(1) at: vec3f }
@vertex fn ink_vs(@builtin(vertex_index) id: u32) -> Sheet {
  let p = (vec2f(f32(id & 1u), f32(id >> 1u)) * 2.0 - 1.0) * ink.heart.w;
  var s: Sheet;
  s.p = p + ink.heart.xy;                      // from the drop
  s.at = ink.at.xyz + ink.right.xyz * s.p.x + ink.up.xyz * s.p.y;
  s.clip = clipOf(s.at);
  return s;
}
/** two liquids, run together within k */
fn joined(a: f32, b: f32, k: f32) -> f32 {
  let h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - 0.25 * h * h * k;
}
const GAP = 0.42;       // the circle is left a little open, as a brush leaves it
const START = 0.16;     // and starts a little past its top
/** the brush: how wide the stroke is along it, 0 to 1 */
fn brush(u: f32) -> f32 { return 0.42 + 0.58 * pow(max(sin(3.14159 * min(1.0, u * 1.05)), 0.0), 0.7); }
struct Stroke { away: f32, along: f32, across: f32 }
fn stroke(q: vec2f) -> Stroke {
  let r = ink.ring.x;
  let laid = ink.ring.y;
  let turn = ink.ring.z;
  // clockwise from the top
  let angle = atan2(q.x, q.y) - START - turn;
  let sweep = 6.283185 - GAP;
  var a = angle - 6.283185 * floor(angle / 6.283185);
  let ends = sweep * laid;
  // past the end, the nearer of the two ends
  let over = a > ends;
  if over { a = select(ends, 0.0, 6.283185 - a < a - ends); }
  let u = a / sweep;
  let c = vec2f(sin(a + START + turn), cos(a + START + turn));
  let wide = 0.115 * r * brush(u) * ink.ring.w;
  let on = c * r;
  return Stroke(select(length(q - on), abs(length(q) - r), !over) - wide, u, (length(q) - r) / max(wide, 1e-4));
}
fn surface(p: vec2f) -> f32 {
  var d = length(p) - ink.at.w;
  let q = p - ink.heart.xy;
  if ink.ring.y > 0.001 && ink.ring.w > 0.01 { d = joined(d, stroke(q).away, 0.05); }
  for (var i = 0; i < ${FLIGHT}; i++) {
    let f = ink.flight[i];
    if f.z > 0.0 { d = joined(d, length(q - f.xy) - f.z, 0.05); }
  }
  return d;
}
@fragment fn ink_fs(s: Sheet) -> @location(0) vec4f {
  let d = surface(s.p);
  let px = pixelSize() * length(s.at);
  let night = ink.right.w;
  let breath = ink.up.w;
  let warm = ink.heart.z;
  // its light in the air round it
  let near = max(d, 0.0) / ink.ring.x;
  let edge = 1.0 - smoothstep(0.7, 1.0, length(s.p - ink.heart.xy) / ink.heart.w);
  let halo = (0.20 * exp(-9.0 * near) + 0.16 * exp(-30.0 * near)) * mix(0.35, 1.0, night) * (0.45 + 0.55 * breath + 0.8 * warm) * edge;
  var light = vec3f(1.0, 0.72, 0.36) * halo;
  if d > px { return vec4f(light, 0.0); }

  // a bead of it stands up from its edge, and its light and the sky's lie on that
  let e = 0.004;
  let slope = vec2f(surface(s.p + vec2f(e, 0.0)) - surface(s.p - vec2f(e, 0.0)),
    surface(s.p + vec2f(0.0, e)) - surface(s.p - vec2f(0.0, e))) / (2.0 * e);
  let deep = clamp(-d / 0.06, 0.0, 1.0);
  let stand = sqrt(1.0 - (1.0 - deep) * (1.0 - deep));
  let ray = normalize(s.at);
  let n = normalize((ink.right.xyz * slope.x + ink.up.xyz * slope.y) * (1.0 - stand) - ray * (stand + 0.15));
  // the brush runs dry toward its end, in streaks along the stroke
  var ink_ = 1.0;
  if ink.ring.y > 0.001 && ink.ring.w > 0.5 {
    let k = stroke(s.p - ink.heart.xy);
    let hair = fract(sin(floor(k.across * 11.0) * 78.23) * 43758.5);
    let dry = smoothstep(0.55 + 0.4 * hair, 1.0 + 0.2 * hair, k.along) * smoothstep(-0.01, 0.0, d - k.away + 0.012);
    ink_ = 1.0 - 0.85 * dry * step(abs(k.across), 1.05);
  }
  let back = reflect(ray, n);
  let bend = pow(1.0 - max(dot(n, -ray), 0.0), 3.0);
  let sky = skyAt(normalize(vec3f(back.x, abs(back.y) + 0.02, back.z)));
  let sun = direct_evaluate(vec3f(0.0)) * pow(max(dot(back, lightWay()), 0.0), 220.0);
  // deep amber at its edge, where one looks through the most of it, and lit from within
  let own = mix(vec3f(0.62, 0.20, 0.02), vec3f(1.0, 0.66, 0.22), stand * stand) * (0.62 + 0.3 * breath + 0.5 * warm)
    * mix(1.0, 0.72, night);
  let wet = pow(max(dot(n, normalize(ink.up.xyz * 1.1 - ink.right.xyz * 0.6 - ray)), 0.0), 60.0) * 0.55;
  let colour = expose_evaluate(sky * (0.04 + 0.5 * bend) + sun) + own + vec3f(1.0, 0.9, 0.7) * wet;
  let there = clamp(0.5 - d / px, 0.0, 1.0) * ink_;
  return vec4f(display(colour) * there + light * (1.0 - there), there);
}`
);

// src/arising/breathing.js
var { comes: COMES2, home: GOES_HOME } = DROP;
var AWAY = 3.2;
var RADIUS = 0.5;
var DROP2 = { small: 0.045, full: 0.1 };
var SWELLS = 0.9;
var OVER2 = 0.12;
var FOLLOWS = 5;
var EARLY = 1.6;
var AIR3 = { out: 3.2, in: 1.2 };
var GAP = 0.42;
var START = 0.16;
var clamp2 = (x) => Math.min(1, Math.max(0, x));
var onCircle = (u) => {
  const a = START + u * (2 * Math.PI - GAP);
  return [RADIUS * Math.sin(a), RADIUS * Math.cos(a)];
};
var brush = (u) => 0.42 + 0.58 * Math.max(0, Math.sin(Math.PI * Math.min(1, u * 1.05))) ** 0.7;
function stageAt({ count, inhale, exhale }, time) {
  if (time < COMES2) return { doing: "coming", breath: 0, share: time / COMES2 };
  const each = inhale + exhale;
  const t = time - COMES2;
  const breath2 = Math.floor(t / each);
  const into = t - breath2 * each;
  if (breath2 < count)
    return into < inhale ? { doing: "in", breath: breath2, share: into / inhale } : { doing: "out", breath: breath2, share: (into - inhale) / exhale };
  const after = t - count * each;
  if (after < each) return { doing: "closed", breath: count, share: after / each };
  if (after < each + exhale) return { doing: "gathering", breath: count, share: (after - each) / exhale };
  const home = (after - each - exhale) / GOES_HOME;
  return home < 1 ? { doing: "home", breath: count, share: home } : { doing: "over", breath: count, share: 1 };
}
function hangs(faced, forward, near2) {
  const [pan, tilt] = [Math.atan2(forward[0], forward[2]), Math.asin(Math.max(-1, Math.min(1, forward[1])))];
  const to = Math.min(1.4, tilt + OVER2);
  const [was, high] = faced ?? [pan, to];
  const turn2 = Math.atan2(Math.sin(pan - was), Math.cos(pan - was));
  const [a, b] = [was + turn2 * near2, high + (to - high) * near2];
  return {
    faces: (
      /** @type {[number, number]} */
      [a, b]
    ),
    at: [Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)].map((x) => AWAY * x),
    right: [Math.cos(a), 0, -Math.sin(a)],
    up: [-Math.sin(a) * Math.sin(b), Math.cos(b), -Math.cos(a) * Math.sin(b)]
  };
}
async function createBreathing({ device, code, layout, group, formats: formats2, depth, stats, pictureValues }, { still, wind, breathSound, volume }) {
  const gpu = allocator(device, stats);
  const module = await compileWGSL(device, "Arising breathing", code + BREATHING);
  const { VERTEX, FRAGMENT } = GPUShaderStage;
  const own2 = device.createBindGroupLayout({
    label: "Arising breathing",
    entries: [{ binding: 0, visibility: VERTEX | FRAGMENT, buffer: {} }]
  });
  const over = (
    /** @type {const} */
    { srcFactor: "one", dstFactor: "one-minus-src-alpha" }
  );
  const pipelines = /* @__PURE__ */ new Map();
  for (const format of formats2) {
    pipelines.set(
      format,
      await device.createRenderPipelineAsync({
        label: `Arising breathing ${format}`,
        layout: device.createPipelineLayout({ bindGroupLayouts: [layout, own2] }),
        vertex: { module, entryPoint: "ink_vs" },
        fragment: { module, entryPoint: "ink_fs", targets: [{ format, blend: { color: over, alpha: over } }] },
        primitive: { topology: "triangle-strip" },
        // (it is of the view, so nothing in the world stands before it)
        depthStencil: { ...depth.blended, depthCompare: "always" }
      })
    );
    stats.pipelineBuilds++;
  }
  const values = new Float32Array(20 + 4 * FLIGHT);
  const uniform = gpu.buffer({
    label: "Arising breathing",
    size: values.byteLength,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
  });
  const bound = device.createBindGroup({ layout: own2, entries: [{ binding: 0, resource: { buffer: uniform } }] });
  let now = null;
  let drop2 = (
    /** @type {number[]|null} */
    null
  );
  let drawn = { laid: 0, way: 0, turn: 0, warm: 0, swell: 0 };
  let size = 0;
  let then = 0;
  function stage() {
    if (!now) return null;
    if (!now.let) return stageAt(now.of, now.time.now());
    const gathers = now.let.laid > 0 ? EARLY : 0;
    const t = now.time.now() - now.let.at;
    if (t < gathers) return { doing: (
      /** @type {const} */
      "gathering"
    ), breath: 0, share: t / gathers };
    const home = (t - gathers) / GOES_HOME;
    return { doing: (
      /** @type {'home' | 'over'} */
      home < 1 ? "home" : "over"
    ), breath: 0, share: home };
  }
  function laidAt({ doing, breath: breath2, share }) {
    if (!now) return 0;
    const out = still() ? Number(share > 0.95) : ease((share - 0.25) / 0.75);
    if (doing === "out") return (breath2 + out) / now.of.count;
    if (doing === "in") return breath2 / now.of.count;
    if (doing === "gathering") return now.let ? now.let.laid : 1;
    return doing === "closed" ? 1 : 0;
  }
  function end() {
    now = null;
    drop2 = null;
    wind.breath = 0;
  }
  function prepare() {
    const s = stage();
    if (!now || !s || s.doing === "over") return end();
    const { doing, breath: breath2, share } = s;
    const { count } = now.of;
    const quiet = still();
    const before2 = now.let;
    const laid = laidAt(s);
    const thick = doing === "gathering" ? 1 - ease(share / 0.7) : 1;
    let [swell2, warm2, turn2, blows] = [0, 0, before2?.turn ?? 0, 0];
    if (doing === "in") {
      swell2 = ease(share);
      blows = -AIR3.in * Math.sin(Math.PI * share);
    } else if (doing === "out") {
      swell2 = 1 - ease(share);
      blows = AIR3.out * Math.sin(Math.PI * share);
    } else if (doing === "closed") {
      swell2 = Math.sin(Math.PI * share);
      warm2 = ease(3 * share);
      if (!quiet) turn2 = 2 * Math.PI * ease(share);
    } else if (doing === "gathering") {
      swell2 = (before2?.swell ?? 0) * (1 - ease(share));
      warm2 = (before2?.warm ?? 1) * (1 - ease(share));
    }
    const passed = Math.min(0.1, Math.max(0, wind.at - then));
    then = wind.at;
    wind.breath += ((quiet || now.time.paused() ? 0 : blows) - wind.breath) * Math.min(1, passed * 8);
    const ink = DROP2.full ** 2 * (1 - 0.8 * (doing === "home" || doing === "coming" ? 0 : laid * thick));
    let way = before2?.way ?? 1;
    if (doing === "coming") way = ease(share);
    else if (doing === "home") way *= 1 - ease(share);
    const along2 = quiet ? 1 : way;
    const lift = 0.5 * Math.sin(Math.PI * along2);
    const { at: at2, right, up, faces } = hangs(now.faces, pictureValues(), quiet ? 1 : 1 - Math.exp(-FOLLOWS * passed));
    now.faces = faces;
    drop2 = at2.map((x, i) => now.home[i] + (x - now.home[i]) * along2 + (i === 1 ? lift : 0));
    size = Math.max(DROP2.small, Math.sqrt(ink)) * (1 + SWELLS * (quiet ? 0 : swell2)) * (0.2 + 0.8 * way);
    drawn = { laid, way, turn: turn2, warm: warm2, swell: swell2 };
    const night2 = darkness(pictureValues());
    values.fill(0);
    values.set([...drop2, size, ...right, night2, ...up, swell2]);
    values.set([RADIUS, laid, turn2, thick, 0, 0, warm2, 1.55 * RADIUS], 12);
    if (!quiet && (doing === "out" || doing === "gathering"))
      for (let i = 0; i < FLIGHT; i++) {
        const u = (i + 0.5) / FLIGHT;
        const place2 = doing === "out" ? (breath2 + u) / count : u * laid;
        const start = doing === "out" ? 0.7 * u : 0.4 * u;
        const t = clamp2((share - start) / (doing === "out" ? 0.3 : 0.6));
        if (t <= 0 || t >= 1) continue;
        const far2 = doing === "out" ? ease(t) : 1 - ease(t);
        const [x, y] = onCircle(place2);
        const wide = 0.115 * RADIUS * brush(place2) * (doing === "out" ? 0.75 : 0.9 * Math.min(1, 6 * t));
        values.set([x * far2, y * far2, wide], 20 + 4 * i);
      }
    device.queue.writeBuffer(uniform, 0, values);
  }
  function find(v, w, h, x, y, finger) {
    const at2 = drop2 && project(
      v,
      /** @type {[number, number, number]} */
      drop2,
      w,
      h
    );
    if (!drop2 || !at2) return false;
    const wide = size * focal(v, w, h) / Math.hypot(...drop2);
    return Math.hypot(x - at2[0], y - at2[1]) < Math.max(finger, 1.2 * wide);
  }
  return {
    name: "breathing",
    /** what one takes when it begins (processes.js) */
    ...{ needs: ["breath"], uses: ["view"], controls: [volume] },
    moving: () => Boolean(stage()) && !now?.time.paused(),
    prepare: () => now ? now.alone(prepare) : end(),
    blended(pass2, format) {
      if (!now) return;
      pass2.setPipeline(pipelines.get(format));
      pass2.setBindGroup(0, group);
      pass2.setBindGroup(1, bound);
      pass2.draw(4);
    },
    destroy: () => gpu.free(uniform),
    /** Begin. The drop hangs before whoever breathes, wherever they turn; the view comes level at first, and wide enough for the
     * circle.
     * @param {Breathing} of @param {any} _state @param {{pan: number, tilt: number, fov: number}} view
     * @param {import('./processes.js').With} with_ @returns {import('./processes.js').Playing | {hidden: string}} */
    begin(of, _state, { pan, tilt, fov }, with_) {
      const { time, alone, home } = with_;
      const view = { pan, tilt: Math.min(12, Math.max(4, tilt)), fov: Math.max(45, fov) };
      const mine = {
        ...{ time, alone, of, faces: null, home: home(), let: null },
        sound: breathSound.begin(of, COMES2, with_)
      };
      now = mine;
      drawn = { laid: 0, way: 0, turn: 0, warm: 0, swell: 0 };
      const going = () => {
        const s = now === mine ? stage() : null;
        return s && s.doing !== "over" ? { ...s, count: of.count } : null;
      };
      return {
        view,
        moving: () => going() !== null,
        /** (what is laid gathers, and the drop goes home) */
        stop() {
          mine.sound.end();
          const doing = going()?.doing;
          if (!now || !doing || ["gathering", "home"].includes(doing)) return;
          now.let = { at: time.now(), ...drawn };
        },
        end() {
          mine.sound.end();
          if (now === mine) end();
        },
        pause: mine.sound.pause,
        resume: mine.sound.resume,
        stage: going,
        progress() {
          const at2 = going();
          return at2 && at2.breath < of.count ? `breath ${at2.breath + 1} of ${of.count}` : "";
        },
        find: (...at2) => now === mine && find(...at2)
      };
    }
  };
}

// src/arising/becoming.js
var DROPS2 = 2200;
var ROW = 8;
var { out: OUT, stay: STAY, read: READ, grows: GROWS } = DROPS;
var LATE = 0.45;
var FAR3 = 60;
var rad3 = Math.PI / 180;
var SEA2 = bellstone_estuary_default.sea;
var BECOMING = (
  /* wgsl */
  `
// grows: -1 where the source parts in drop order, 1 where nothing in the world gives the drops, so they grow there and go; grown: how much of them has grown
struct Going { share: f32, night: f32, grows: f32, grown: f32 }
@group(1) @binding(0) var<uniform> going: Going;
struct Drop {
  @builtin(position) clip: vec4f,
  @location(0) p: vec2f,
  @location(1) @interpolate(flat) colour: vec3f,
  @location(2) @interpolate(flat) how: vec4f,   // its petals, how open they are, how it is turned, how much of it there is
}
fn chance(n: f32) -> f32 { return fract(sin(n * 12.9898) * 43758.5453); }
@vertex fn drop_vs(@builtin(vertex_index) vertex: u32, @builtin(instance_index) index: u32,
  @location(0) a: vec4f, @location(1) from_: vec4f, @location(2) b: vec4f, @location(3) to: vec4f) -> Drop {
  var out: Drop;
  let own = chance(f32(index) + 0.5);
  // (they are laid with the nearest to its new place first, and it goes first unless they leave along a crest)
  let part = clamp((going.share - ${LATE} * f32(index) / ${DROPS2}.0) / ${1 - LATE}, 0.0, 1.0);
  let t = part * part * (3.0 - 2.0 * part);
  // by direction and by distance, so nothing on its way to the sky passes through the Eye
  let far = vec2f(length(a.xyz), length(b.xyz));
  var way = normalize(mix(a.xyz / far.x, b.xyz / far.y, t));
  let away = far.x * pow(far.y / far.x, t);
  // on the way they stream together a little, rise, and are stirred
  let air = sin(3.14159 * t);
  let beat = clock() * 0.9 + 6.28 * own;
  way = normalize(way + air * vec3f(0.05 * sin(beat + 3.0 * t), 0.09 + 0.05 * own, 0.05 * cos(1.3 * beat)));
  let settled = 0.004 * vec3f(sin(beat), cos(1.2 * beat), sin(0.8 * beat));
  let at = way * away + settled * min(away, 6.0) * (1.0 - air);
  let px = pixelSize() * away;
  let radius = mix(a.w, b.w, t) * mix(1.0, 0.8, air) * select(1.0, going.grown, going.grows > 0.5);
  let petals = max(from_.w, to.w);
  let open = mix(step(0.5, from_.w), step(0.5, to.w), t);
  let wide = max(radius, 0.75 * px);
  // room for its glow
  let reach = wide * mix(2.6, 1.25, open);
  let corner = vec2f(f32(vertex & 1u), f32(vertex >> 1u)) * 2.0 - 1.0;
  let middle = clipOf(at * max(1.0 - 0.3 / away, 0.1));
  let here = clipOf(at);
  out.clip = vec4f(here.xy + corner * (reach / px) / view[3].xy * here.w, middle.z / middle.w * here.w, here.w);
  // (nothing is drawn of a thing that is still whole)
  if going.grows < 0.5 && (going.share <= 0.0 || (part <= 0.0 && (going.grows < 0.0 || (from_.w < 0.5 && a.w < 0.02)))) { out.clip = vec4f(2.0, 2.0, 2.0, 1.0); }
  out.p = corner * reach / wide;
  out.colour = mix(from_.rgb, to.rgb, t);
  out.how = vec4f(petals, open, own * 6.28 + 0.3 * sin(0.7 * beat), min(1.0, radius * radius / (wide * wide) * 1.3));
  return out;
}
@fragment fn drop_fs(d: Drop) -> @location(0) vec4f {
  let r = length(d.p);
  let turn = atan2(d.p.y, d.p.x) + d.how.z;
  // a round drop opens into a flower: its edge is drawn in between the petals
  let petal = 0.34 + 0.66 * pow(abs(cos(0.5 * d.how.x * turn)), 0.55);
  let edge = mix(1.0, petal, d.how.y);
  let soft = fwidth(r) + 0.01;
  let there = (1.0 - smoothstep(edge - soft, edge + soft, r)) * d.how.w;
  let stand = sqrt(max(1.0 - r * r, 0.0));
  let bead = d.colour * (0.45 + 0.65 * stand) + vec3f(0.9) * pow(max(dot(normalize(vec3f(d.p, stand + 0.01)), normalize(vec3f(-0.45, 0.6, 0.7))), 0.0), 24.0);
  let vein = 0.72 + 0.28 * smoothstep(0.1, 0.9, r) + 0.12 * cos(d.how.x * turn);
  let heart = 1.0 - smoothstep(0.17, 0.27, r);
  let flower = mix(d.colour * vein, vec3f(1.0, 0.78, 0.18), heart);
  let own = mix(bead, flower, d.how.y) * mix(1.0, 0.8, going.night * d.how.y);
  let halo = exp(-2.6 * max(r - 0.6, 0.0)) * (1.0 - smoothstep(1.8, 2.6, r)) * (1.0 - d.how.y) * mix(0.10, 0.34, going.night) * d.how.w;
  return vec4f(own * there + d.colour * halo * (1.0 - there), there);
}
`
);
function dryPlace(draw, land) {
  const dry = ([east, north]) => land.height(east, north) > land.water(east, north) + 0.05;
  let place2 = draw();
  for (let i = 0; i < 12 && !dry(place2); i++) place2 = draw();
  while (!dry(place2) && Math.hypot(...place2) > 1) place2 = place2.map((x) => 0.8 * x);
  return place2;
}
function chanceFrom(seed) {
  let s = seed >>> 0;
  return () => {
    s = Math.imul(s, 1664525) + 1013904223 >>> 0;
    return s / 4294967296;
  };
}
var wayOf2 = (pan, tilt) => [Math.sin(pan) * Math.cos(tilt), Math.sin(tilt), Math.cos(pan) * Math.cos(tilt)];
var before = ({ pan: bearing, tilt: rise }) => {
  const [pan, tilt] = [bearing * rad3, rise * rad3];
  const up = [-Math.sin(pan) * Math.sin(tilt), Math.cos(tilt), -Math.cos(pan) * Math.sin(tilt)];
  return { way: wayOf2(pan, tilt), right: [Math.cos(pan), 0, -Math.sin(pan)], up };
};
var onDisc = (i) => {
  const [r, a] = [Math.sqrt((i + 0.5) / DROPS2), i * 2.399963229728653];
  return [r * Math.cos(a), r * Math.sin(a)];
};
var { flowers: FLOWERS } = bellstone_estuary_default.meadow;
var encoded = (x) => x <= 31308e-7 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055;
function flowerFrom(chance2) {
  const { petals, petalCount } = FLOWERS[Math.floor(chance2() * FLOWERS.length)];
  const [from, to] = petals.color;
  const own2 = chance2();
  return [...from.map((x, i) => encoded(x + own2 * (to[i] - x))), petalCount];
}
var lightOf = (index, size, colour) => ({
  view: (_, v) => {
    const [bearing, up] = body(v, index);
    return { pan: bearing, tilt: Math.max(0, 0.72 * up), fov: 78 };
  },
  hidden: (v) => outOfSight(v, index),
  places(v) {
    const [pan, tilt] = body(v, index).map((x) => x * rad3);
    const way = wayOf2(pan, tilt);
    const right = [Math.cos(pan), 0, -Math.sin(pan)];
    const up = [-Math.sin(pan) * Math.sin(tilt), Math.cos(tilt), -Math.cos(pan) * Math.sin(tilt)];
    const wide = FAR3 * Math.tan(size);
    return Array.from({ length: DROPS2 }, (_, i) => {
      const [x, y] = onDisc(i).map((n) => n * wide);
      return [...way.map((w, k) => w * FAR3 + right[k] * x + up[k] * y), wide * 0.034, ...colour, 0];
    });
  }
});
var THINGS = {
  sun: lightOf(0, 0.021, [1, 0.8, 0.42]),
  moon: lightOf(1, 0.045, [0.86, 0.9, 1]),
  stars: {
    grows: true,
    view: (view) => ({ ...view, tilt: Math.max(view.tilt, 24), fov: Math.max(view.fov, 74) }),
    places(_, view, __, chance2) {
      return Array.from({ length: DROPS2 }, () => {
        const way = wayOf2((view.pan + 150 * (chance2() - 0.5)) * rad3, Math.asin(0.1 + 0.88 * chance2()));
        const size = 0.045 + 0.12 * chance2() ** 5;
        const hue = chance2();
        return [...way.map((x) => x * FAR3), size, 1, 0.86 + 0.14 * hue, 0.7 + 0.3 * hue, 0];
      });
    }
  },
  flowers: {
    grows: true,
    hidden: () => FLOWERS.length ? null : "No flowers grow in this meadow.",
    places(_, view, land, chance2) {
      return Array.from({ length: DROPS2 }, () => {
        const [east, north] = dryPlace(() => {
          const away2 = 3.2 + 26 * chance2() ** 1.7;
          const pan = (view.pan + 74 * (chance2() - 0.5)) * rad3;
          return [away2 * Math.sin(pan), away2 * Math.cos(pan)];
        }, land);
        const away = Math.hypot(east, north);
        const flower = flowerFrom(chance2);
        const up = land.height(east, north) - land.eye + 0.34 + 0.4 * chance2();
        return [east, up, north, 0.022 + 0.022 * chance2() + 12e-4 * away, ...flower];
      });
    }
  },
  circle: {
    keeps: Infinity,
    grows: true,
    view: (view) => ({ ...view, tilt: Math.min(10, Math.max(4, view.tilt)), fov: Math.max(view.fov, 48) }),
    places(_, view, __, chance2) {
      const { way, right, up } = before(view);
      return Array.from({ length: DROPS2 }, (_unused, i) => {
        const u = (i + chance2()) / DROPS2;
        const full = brush(u);
        const wide = 1 + 0.15 * full * (chance2() + chance2() - 1);
        const [x, y] = onCircle(u).map((n) => n * wide);
        const place2 = way.map((w, k) => w * (AWAY + 0.1 * (chance2() - 0.5)) + right[k] * x + up[k] * y);
        return [...place2, 0.011 + 0.012 * full * chance2(), 1, 0.7, 0.28, 0];
      });
    }
  }
};
var BOX = { wide: 1.9, high: 1 };
var FINE2 = 0.1;
var SIDE2 = 640;
function wordsAs(text) {
  const lines = text.split("\n").map((line) => line.trim());
  const canvas = document.createElement("canvas");
  const pen = canvas.getContext("2d", { willReadFrequently: true });
  if (!pen) throw new Error("Becoming: this browser gave no 2D canvas to shape the words on.");
  const font = (size) => `500 ${size}px "Avenir Next", Avenir, "Segoe UI", system-ui, sans-serif`;
  pen.font = font(100);
  const longest = Math.max(...lines.map((line) => pen.measureText(line).width)) / 100;
  const tall = Math.min(BOX.wide / longest, BOX.high / (1.25 * lines.length));
  const scale = SIDE2 / (BOX.wide * 1.1);
  [canvas.width, canvas.height] = [SIDE2, Math.ceil(1.1 * BOX.high * scale)];
  pen.font = font(tall * scale);
  pen.textAlign = "center";
  pen.textBaseline = "middle";
  for (const [i, line] of lines.entries())
    pen.fillText(line, SIDE2 / 2, canvas.height / 2 + (i - (lines.length - 1) / 2) * 1.25 * tall * scale);
  const { data } = pen.getImageData(0, 0, SIDE2, canvas.height);
  const inked = [];
  for (let i = 0; i < data.length / 4; i++) if (data[4 * i + 3] > 127) inked.push(i);
  return {
    keeps: 1.5,
    // (a flower no wider than the letters can bear)
    grows: true,
    waits: READ,
    says: text,
    hidden: () => inked.length === 0 ? "These words have no letters to show." : tall < FINE2 ? "There are too many words here to lay with drops." : null,
    view: THINGS.circle.view,
    places(_, view, __, chance2) {
      const { way, right, up } = before(view);
      const wide = 1.15 * Math.sqrt(inked.length / (Math.PI * DROPS2)) / scale;
      return Array.from({ length: DROPS2 }, (_unused, i) => {
        const at2 = inked[Math.floor((i + chance2()) / DROPS2 * inked.length)];
        const x = (at2 % SIDE2 + chance2() - SIDE2 / 2) / scale;
        const y = (canvas.height / 2 - Math.floor(at2 / SIDE2) - chance2()) / scale;
        const place2 = way.map((w, k) => w * AWAY + right[k] * x + up[k] * y);
        return [...place2, wide * (0.85 + 0.3 * chance2()), 1, 0.8, 0.46, 0];
      });
    }
  };
}
function personAs(person, who, bodies) {
  return {
    // (they are seen whole, with the land about them)
    view(view, _, land) {
      const [east, north] = [person.x, -person.z];
      const away = Math.hypot(east, north);
      const up = land.height(east, north) - land.eye + 0.5;
      const fov = Math.min(60, Math.max(40, Math.atan(1.5 / away) * 2 / rad3));
      return { ...view, pan: Math.atan2(east, north) / rad3, tilt: Math.atan2(up, away) / rad3 + 4, fov };
    },
    places(_, __, ___, chance2) {
      const { at: at2, triangles, cloth } = bodies.surface(who);
      const many = triangles.length / 3;
      const corner = (t, c) => at2.subarray(3 * triangles[3 * t + c], 3 * triangles[3 * t + c] + 3);
      const sums = new Float64Array(many);
      let sum = 0;
      for (let t = 0; t < many; t++) {
        const [a, b, c] = [corner(t, 0), corner(t, 1), corner(t, 2)];
        const [px, py, pz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
        const [qx, qy, qz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
        sum += Math.hypot(py * qz - pz * qy, pz * qx - px * qz, px * qy - py * qx);
        sums[t] = sum;
      }
      const { skin: skin2, clothes } = person;
      return Array.from({ length: DROPS2 }, () => {
        const wanted = chance2() * sums[many - 1];
        let [low, high] = [0, many - 1];
        while (low < high) {
          const middle = low + high >> 1;
          if (sums[middle] < wanted) low = middle + 1;
          else high = middle;
        }
        let [u, w] = [chance2(), chance2()];
        if (u + w > 1) [u, w] = [1 - u, 1 - w];
        const [a, b, c] = [0, 1, 2].map((k) => corner(low, k));
        const place2 = [0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * u + (c[k] - a[k]) * w);
        return [...place2, 0.014, ...cloth(triangles[3 * low]) ? clothes : skin2, 0];
      });
    }
  };
}
function shownAs(regions) {
  const near2 = nearIn(regions);
  const sight = sightOf(regions);
  return {
    grows: true,
    waits: READ,
    // (till one has turned to it, and has seen it)
    hidden: (_, land) => sight.hidden(land),
    /** toward where most of it is */
    view: (view, _, land) => ({ ...view, ...sight.view(land) }),
    /** @param {any} v the scene, looked at so @param {import('./ground.js').Ground} land @param {() => number} chance
     * @param {import('./layers.js').Scene['picture']} picture @returns {Promise<number[][]>} none, when none of it shows */
    async seen(v, land, chance2, picture) {
      const { width: width2, height, colours, far: far2 } = await picture(v);
      const found = [];
      for (let i = 0; i < far2.length; i++) {
        const away = far2[i];
        if (away === Number.POSITIVE_INFINITY) continue;
        const way = direction(v, i % width2 + 0.5, Math.floor(i / width2) + 0.5, width2, height);
        const [east, up, north] = way.map((x) => x * away);
        const here = near2(east, -north);
        if (here.length === 0) continue;
        const [ground2, level] = [land.height(east, north), land.water(east, north)];
        const slack = 0.15 + 0.01 * away;
        if (here.some((one) => isOf(one, up + land.eye, ground2, level, SEA2, slack))) found.push(i);
      }
      if (found.length < 40) return [];
      const pixel = 1 / focal(v, width2, height);
      const wide = 0.62 * pixel * Math.sqrt(found.length / DROPS2);
      return Array.from({ length: DROPS2 }, (_, n) => {
        const i = found[Math.floor((n + chance2()) / DROPS2 * found.length)];
        const [x, y] = [i % width2 + chance2(), Math.floor(i / width2) + chance2()];
        const colour = [0, 1, 2].map((k) => colours[4 * i + k] / 255);
        return [...direction(v, x, y, width2, height).map((w) => w * far2[i] * 0.995), wide * far2[i], ...colour, 0];
      });
    }
  };
}
function paired(a, b, keeps, takes) {
  const across = ([east, , north]) => Math.atan2(east, north);
  const middle = across(a[0]);
  const from = (one) => {
    const off2 = across(one) - middle;
    return off2 - 2 * Math.PI * Math.round(off2 / (2 * Math.PI));
  };
  const [left, right] = [a, b].map((all) => all.map((row) => [from(row), row]).sort((p, q) => p[0] - q[0]));
  const angle = (p, q) => {
    const [m, n] = [p, q].map((one) => Math.hypot(one[0], one[1], one[2]));
    return Math.acos(Math.min(1, (p[0] * q[0] + p[1] * q[1] + p[2] * q[2]) / (m * n)));
  };
  const pairs = left.map(([, one], i) => ({
    one,
    other: right[i][1],
    far: takes ? -crest(one) : angle(one, right[i][1])
  }));
  const keep = (to, own2, most) => own2[7] > 0 ? [...to.slice(0, 3), Math.min(own2[3], most * to[3]), ...own2.slice(4)] : to;
  return Float32Array.from(
    pairs.sort((p, q) => p.far - q.far).flatMap(({ one, other }) => [
      ...keeps[0] ? keep(one, other, keeps[0]) : one,
      ...keeps[1] ? keep(other, one, keeps[1]) : other
    ])
  );
}
async function placesOf(one, v, looks, land, chance2, picture) {
  if (one.places) return one.places(v, looks, land, chance2);
  const at2 = await one.seen({ ...v, ...looks }, land, chance2, picture);
  return at2.length ? at2 : one.seen({ ...v, ...one.view(looks, v, land) }, land, chance2, picture);
}
function unseen(one, side, v, land) {
  const why = one.hidden?.(v, land) ?? null;
  return why && one.seen ? `What it ${side} is out of sight from here.` : why;
}
function thingsOf(people, bodies) {
  const persons = people.map((one, i) => personAs(one, i, bodies));
  function thing(name) {
    if (typeof name === "object" && "words" in name) return wordsAs(name.words);
    if (typeof name === "object" && "shown" in name) return shownAs(name.shown);
    const found = typeof name === "string" ? THINGS[name] : persons[name.person];
    if (!found)
      throw new Error(
        `Becoming: nothing here is ${JSON.stringify(name)}. Use ${Object.keys(THINGS).join(", ")} or a person.`
      );
    return found;
  }
  return thing;
}
function goneFrom(regions, rocks, words, plants) {
  const sources = new Set(regions.map((r) => [r.x, r.z, r.on].join()));
  const those = (all) => new Set(all.filter((r) => sources.has([r.x, r.z, r.height].join())));
  const [stones, letters, trees] = [those(rocks), those(words), those(plants)];
  const water = regions.filter((r) => r.on === "water");
  const river = water.length > 0;
  const whole = () => bellstone_estuary_default.river.authored.knots.every(([x, z]) => water.some((r) => Math.hypot(x - r.x, z - r.z) < r.r));
  return {
    ...{ stones, letters, trees, river, takes: river || stones.size + letters.size + trees.size > 0 },
    only: stones.size > 0 && stones.size === regions.length,
    part: river && !whole()
  };
}
async function dropPipelines(context) {
  const { device, code, layout, formats: formats2, depth, stats } = context;
  const gpu = allocator(device, stats);
  const { VERTEX, FRAGMENT } = GPUShaderStage;
  const own2 = device.createBindGroupLayout({ entries: [{ binding: 0, visibility: VERTEX | FRAGMENT, buffer: {} }] });
  const module = await compileWGSL(device, "Arising becoming", code + BECOMING);
  const over = (
    /** @type {const} */
    { srcFactor: "one", dstFactor: "one-minus-src-alpha" }
  );
  const pipelines = /* @__PURE__ */ new Map();
  const rows = {
    ...{ arrayStride: 8 * ROW, stepMode: (
      /** @type {const} */
      "instance"
    ) },
    attributes: [0, 1, 2, 3].map((i) => ({
      ...{ shaderLocation: i, offset: 16 * i },
      format: (
        /** @type {const} */
        "float32x4"
      )
    }))
  };
  for (const format of formats2) {
    const pipeline = await device.createRenderPipelineAsync({
      label: `Arising becoming ${format}`,
      layout: device.createPipelineLayout({ bindGroupLayouts: [layout, own2] }),
      vertex: { module, entryPoint: "drop_vs", buffers: [rows] },
      fragment: { module, entryPoint: "drop_fs", targets: [{ format, blend: { color: over, alpha: over } }] },
      primitive: { topology: "triangle-strip" },
      depthStencil: depth.blended
    });
    pipelines.set(format, pipeline);
    stats.pipelineBuilds++;
  }
  const { UNIFORM, VERTEX: ROWS, COPY_DST } = GPUBufferUsage;
  const drops = gpu.buffer({ label: "Arising drops", size: 8 * ROW * DROPS2, usage: ROWS | COPY_DST });
  const uniform = gpu.buffer({ label: "Arising becoming", size: 16, usage: UNIFORM | COPY_DST });
  const bound = device.createBindGroup({ layout: own2, entries: [{ binding: 0, resource: { buffer: uniform } }] });
  return { gpu, drops, uniform, bound, pipelines };
}
var saidOf = (a, b, stones) => ({
  says: [a.says, b.says].filter(Boolean).join(", then "),
  passed: stones > PIECES ? `${stones} stones go as drops: up to ${PIECES} can bend into the words themselves.` : ""
});
async function createBecoming(context, { things: { people, rocks, words, plants }, layer, bodies, still, picture, fail }) {
  const { device, group, pictureValues } = context;
  const { gpu, drops, uniform, bound, pipelines } = await dropPipelines(context);
  const bending = await createBending(context, layer);
  const thing = thingsOf(people, bodies);
  let land = (
    /** @type {import('./ground.js').Ground|null} */
    null
  );
  let now = (
    /** @type {Going|null} */
    null
  );
  let share = 0;
  let left = 0;
  let shows = false;
  let next = (
    /** @type {Going|null} */
    null
  );
  let haste = 1;
  function tellBodies() {
    const within = [now, next].flatMap((one) => one ? [one.from.person, one.to.person] : []);
    for (const i of bodies.stopped.keys()) bodies.stopped[i] = within.includes(i);
  }
  function begin(going) {
    if (now?.river) layer("water").leave(2);
    if (now?.bends) bending.end();
    else if (now?.stones?.size) layer("rocks").leave(null, 2);
    if (now?.letters?.size) layer("words").leave(now.letters, 3, 0);
    if (now?.trees?.size) layer("plants").leave(null, 0);
    if (now?.from.person !== void 0) bodies.left[now.from.person] = 0;
    now = going;
    next = null;
    tellBodies();
    share = 0;
    left = 0;
    haste = 1;
    if (now?.bends) bending.begin(now.stones, now.to.words, land);
    if (now?.drops) start(now.drops);
  }
  function start(laid) {
    if (laid.length > 0) device.queue.writeBuffer(drops, 0, laid);
    now.began = now.time.now();
    now.home = now.began + now.waits + OUT + STAY;
  }
  const home = () => {
    if (!now || now.time.now() > now.home) return false;
    now.home = now.time.now();
    now.most = share;
    return true;
  };
  function prepare() {
    if (!now?.drops) return;
    const t = now.time.now() - now.began - now.waits;
    const held = now.most - haste * Math.max(0, now.time.now() - now.home) / OUT;
    share = Math.max(0, Math.min(held, t / OUT));
    if (still()) share = Number(t >= 0 && now.time.now() < now.home);
    const after = -held * OUT;
    if (after >= 0 && (still() || !now.grows || after > GROWS)) return begin(next);
    const grown = still() ? 1 : ease((t + now.waits) / GROWS) * (1 - ease(after / GROWS));
    left = ease(share / LATE);
    if (now.from.person !== void 0) bodies.left[now.from.person] = left;
    if (now.bends) return bending.set(share);
    if (now.takes) {
      const i = Math.ceil(share * DROPS2 / LATE);
      const height = i === 0 ? 2 : i >= DROPS2 ? -2 : crest([...now.drops.subarray(i * 2 * ROW, i * 2 * ROW + 3)]);
      if (now.river) layer("water").leave(height);
      if (now.stones?.size) layer("rocks").leave(now.stones, height);
      if (now.letters?.size) layer("words").leave(now.letters, height, left);
      if (now.trees?.size) layer("plants").leave(now.trees, Math.min(1, i / DROPS2));
    }
    const night2 = darkness(pictureValues());
    device.queue.writeBuffer(uniform, 0, Float32Array.of(share, night2, now.takes ? -1 : Number(now.grows), grown));
  }
  function find(v, w, h, x, y, finger) {
    if (!now?.drops || share <= 0 && !now.grows) return false;
    if (now.bends) return bending.at(v, w, h, x, y, finger);
    const side = share > 0.5 ? ROW : 0;
    for (let i = side; i < now.drops.length; i += 2 * ROW * 5) {
      const at2 = project(
        v,
        /** @type {[number, number, number]} */
        [...now.drops.subarray(i, i + 3)],
        w,
        h
      );
      if (at2 && Math.hypot(x - at2[0], y - at2[1]) < 0.6 * finger) return true;
    }
    return false;
  }
  return {
    name: "becoming",
    /** what one takes when it begins (processes.js) */
    ...{ needs: ["drops"], uses: ["view"] },
    prepare() {
      shows = now !== null;
      now?.alone(prepare);
    },
    blended(pass2, format) {
      if (!now?.drops || now.bends || share <= 0 && !now.grows) return;
      pass2.setBindGroup(0, group);
      pass2.setBindGroup(1, bound);
      pass2.setPipeline(pipelines.get(format));
      pass2.setVertexBuffer(0, drops);
      pass2.draw(4, DROPS2);
    },
    solid: bending.solid,
    shade: bending.shade,
    setLand(given2) {
      land = given2;
    },
    destroy() {
      bending.destroy();
      for (const one of [drops, uniform]) gpu.free(one);
    },
    /** Begin. @param {{from: any, to: any}} of @param {any} v the scene as it is @param {{pan: number, tilt: number, fov: number}} view
     *   where one looked before @param {import('./processes.js').With} with_ @returns {import('./processes.js').Playing | {hidden: string}} */
    begin({ from, to }, v, view, { time, alone }) {
      if (!land) throw new Error("Becoming: set the land (setLand) before it starts.");
      const [a, b] = [thing(from), thing(to)];
      const hidden = unseen(a, "comes from", v, land) ?? unseen(b, "becomes", v, land);
      if (hidden) return { hidden };
      const looks = [a, b].reduce((at2, one) => one.view?.(at2, v, land) ?? at2, view);
      const chance2 = chanceFrom(20261224);
      const both = [a, b];
      const { only, part: part2, ...gone } = goneFrom(from.shown ?? [], rocks, words, plants);
      const { stones, takes } = gone;
      if (part2) return { hidden: "Only the whole river can leave its bed. Write from = river." };
      const bends = to.words !== void 0 && only && bending.can(stones, land);
      const pair = ([one, other]) => paired(one, other, [a.keeps, b.keeps], takes);
      const known = bends || both.every((one) => one.places);
      const atOnce = bends ? new Float32Array(0) : known ? pair(both.map((one) => one.places(v, looks, land, chance2))) : null;
      const grows = !takes && a.grows === true;
      const going = {
        ...{ from, to, bends, ...gone },
        drops: atOnce,
        grows,
        waits: a.waits ?? 0,
        ...{ began: 0, home: 0, most: 1, time, alone }
      };
      const drop2 = () => {
        if (next === going) next = null;
        else if (now === going) begin(next);
      };
      if (!known)
        Promise.all(both.map((one) => placesOf(one, v, looks, land, chance2, picture))).then((laid) => {
          if (laid.some((all) => all.length === 0)) {
            const side = laid[0].length === 0 ? "comes from" : "becomes";
            message(`Nothing shows from here of what it ${side}, so it did not begin.`);
            return drop2();
          }
          going.drops = pair(laid);
          if (now === going) start(going.drops);
        }).catch((error) => {
          drop2();
          fail(error, "Finding what shows of it");
        });
      if (now) {
        now.time.resume();
        home();
        haste = 4;
        next = going;
        tellBodies();
      } else begin(going);
      return {
        ...{ view: looks, ...saidOf(a, b, to.words && only ? stones.size : 0) },
        moving: () => now === going || next === going,
        /** (the drops are sent home early) */
        stop() {
          if (next === going) {
            next = null;
            tellBodies();
          } else if (now === going && !going.drops) begin(next);
          else if (now === going) home();
        },
        end() {
          if (now === going) begin(next);
        },
        find: (...at2) => now === going && find(...at2)
      };
    },
    /** Whether one is going on. */
    moving: () => now ? !now.time.paused() : shows,
    /** How much of a light of the sky has left it, 0 to 1 (of a person: bodies.left). @param {'sun' | 'moon'} name */
    left: (name) => now?.from === name ? left : 0
  };
}

// src/sound/bells/measure.ts
var DEFAULT_SHAPING = Object.freeze({
  pitch: null,
  ring: null,
  highsRing: null,
  brightness: null,
  fullness: null,
  shimmer: null,
  shimmerDepth: null,
  imperfection: null,
  width: null,
  clack: null,
  room: "dry",
  roomAmount: 0.35
});
var SHAPING_KEYS = Object.keys(DEFAULT_SHAPING);
var groupOf = (m) => m.group ?? m.metadata?.groupId ?? m.id;
function seedOf(bell2) {
  const s = bell2.metadata.instrumentSeed ?? "";
  return s === "" ? bell2.id : s;
}
function groupsOf(modes) {
  const groups = /* @__PURE__ */ new Map();
  modes.forEach((m, i) => {
    const g = groupOf(m);
    const list = groups.get(g);
    if (list) list.push(i);
    else groups.set(g, [i]);
  });
  return groups;
}
var depthToRatio = (d) => Math.min(1, Math.max(1e-4, d / (2 - d)));
function measure3(bell2) {
  const mags = bell2.modes.map(
    (m) => m.channelCoefficients.reduce((a, c) => a + cxMag(c), 0) / m.channelCoefficients.length
  );
  const groups = [];
  for (const idx of groupsOf(bell2.modes).values()) {
    const modes = idx.map((i) => at(bell2.modes, i));
    const f = modes.reduce((a, m) => a + m.frequencyHz, 0) / idx.length;
    const t60 = modes.reduce((a, m) => a + m.decayT60Seconds, 0) / idx.length;
    const mag = idx.reduce((a, i) => a + at(mags, i), 0);
    const members = idx.map((i) => ({ f: at(bell2.modes, i).frequencyHz, mag: at(mags, i) })).sort((x, y) => y.mag - x.mag);
    groups.push({ f, t60, level: linToDb(mag), members });
  }
  groups.sort((x, y) => x.f - y.f);
  const first = at(groups, 0);
  const strongest = groups.reduce((a, g) => g.level > a.level ? g : a, first);
  const given2 = bell2.metadata.anchorFrequencyHz ?? 0;
  const anchor = given2 > 0 ? given2 : strongest.f;
  const home = groups.reduce(
    (a, g) => Math.abs(Math.log(g.f / anchor)) < Math.abs(Math.log(a.f / anchor)) ? g : a,
    first
  );
  const fit = (ys) => {
    const xs = groups.map((g) => Math.log2(g.f / anchor));
    const mx = xs.reduce((a, x) => a + x, 0) / xs.length;
    const my = ys.reduce((a, y) => a + y, 0) / ys.length;
    let num = 0;
    let den = 0;
    xs.forEach((x, i) => {
      num += (x - mx) * (at(ys, i) - my);
      den += (x - mx) * (x - mx);
    });
    return den > 1e-9 ? num / den : null;
  };
  const slopeT = groups.length > 1 ? fit(groups.map((g) => Math.log2(g.t60))) : null;
  const alpha2 = slopeT == null ? 0 : -slopeT;
  const beating = groups.find((g) => g.members.length > 1);
  let shimmer = null;
  let shimmerDepth = null;
  if (beating) {
    const fs = beating.members.map((m) => m.f);
    shimmer = Math.max(...fs) - Math.min(...fs);
    if (!(shimmer > 0)) shimmer = null;
    const r = at(beating.members, 1).mag / at(beating.members, 0).mag;
    shimmerDepth = 2 * r / (1 + r);
  }
  return {
    anchor,
    groupCount: groups.length,
    ring: home.t60,
    alpha: alpha2,
    highsRing: slopeT == null ? null : home.t60 * 4 ** -alpha2,
    brightness: groups.length > 1 ? fit(groups.map((g) => g.level)) : null,
    shimmer,
    shimmerDepth
  };
}

// src/sound/bells/residual.ts
function biquadBandpass(f0, q, fs) {
  const w = 2 * Math.PI * Math.min(f0, fs * 0.45) / fs;
  const alpha2 = Math.sin(w) / (2 * q);
  const a0 = 1 + alpha2;
  return { b0: alpha2 / a0, b1: 0, b2: -alpha2 / a0, a1: -2 * Math.cos(w) / a0, a2: (1 - alpha2) / a0 };
}
function renderResidual(res, fs, channels, gain, freqScale) {
  const n = Math.max(1, Math.round(res.durationSeconds / freqScale * fs));
  const out = [];
  const rnd = rng2(res.seed);
  const common = new Float64Array(n);
  for (let i = 0; i < n; i++) common[i] = rnd.signed();
  const att = Math.max(1, res.envelope.attackSeconds / freqScale * fs);
  const dec = gammaFromT60(res.envelope.decayT60Seconds / freqScale) / fs;
  for (let ch = 0; ch < channels; ch++) {
    const own2 = rng2(`${res.seed}/ch${ch}`);
    const bq = biquadBandpass(res.filter.frequencyHz * freqScale, res.filter.q ?? 0.7, fs);
    let x1 = 0;
    let x2 = 0;
    let y1 = 0;
    let y2 = 0;
    const y = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = 0.8 * (common[i] ?? 0) + 0.2 * own2.signed();
      const v = bq.b0 * x + bq.b1 * x1 + bq.b2 * x2 - bq.a1 * y1 - bq.a2 * y2;
      x2 = x1;
      x1 = x;
      y2 = y1;
      y1 = v;
      const env = (i < att ? 0.5 - 0.5 * Math.cos(Math.PI * i / att) : 1) * Math.exp(-dec * i);
      const fade = i > n - 64 ? (n - i) / 64 : 1;
      y[i] = v * env * fade * res.gain * gain;
    }
    out.push(y);
  }
  return out;
}

// src/sound/bells/validate.ts
var SCHEMA_VERSION = 1;
var MAX_MODES = 512;
var T60_RANGE = { min: 1e-3, max: 1e5 };
var MAX_RESIDUAL_SECONDS = 30;
var MAX_CONTACT_SECONDS = 0.1;
var isObj = (x) => typeof x === "object" && x !== null;
var fin = (x) => typeof x === "number" && Number.isFinite(x);
function validateBell(bell2) {
  if (!isObj(bell2)) return ["bell is not an object"];
  const errors2 = [];
  if (bell2["schemaVersion"] !== SCHEMA_VERSION)
    errors2.push(`unsupported schemaVersion ${String(bell2["schemaVersion"])}`);
  const sem = bell2["semantics"];
  if (!isObj(sem) || sem["kind"] !== "impulse-response" && sem["kind"] !== "strike-response")
    errors2.push("semantics.kind must be impulse-response or strike-response");
  const channels = bell2["channelCount"];
  if (channels !== 1 && channels !== 2) errors2.push("channelCount must be 1 or 2");
  const modes = bell2["modes"];
  if (!Array.isArray(modes)) errors2.push("modes must be an array");
  else {
    if (modes.length === 0) errors2.push("a bell needs at least one mode");
    if (modes.length > MAX_MODES) errors2.push(`too many modes (${modes.length} > ${MAX_MODES})`);
    const ids = /* @__PURE__ */ new Set();
    modes.forEach((m, i) => {
      if (!isObj(m)) {
        errors2.push(`mode ${i}: not an object`);
        return;
      }
      const id = m["id"];
      const at2 = `mode ${typeof id === "string" && id ? id : i}`;
      if (typeof id !== "string") errors2.push(`${at2}: id must be a string`);
      else if (ids.has(id)) errors2.push(`${at2}: duplicate id`);
      else ids.add(id);
      const f = m["frequencyHz"];
      if (!fin(f) || f <= 0) errors2.push(`${at2}: frequency must be finite and > 0`);
      const t60 = m["decayT60Seconds"];
      if (!fin(t60) || t60 < T60_RANGE.min || t60 > T60_RANGE.max)
        errors2.push(`${at2}: T60 must be between ${T60_RANGE.min} and ${T60_RANGE.max} s`);
      const cs = m["channelCoefficients"];
      if (!Array.isArray(cs) || cs.length !== channels)
        errors2.push(`${at2}: needs ${String(channels)} channel coefficients`);
      else
        for (const c of cs) {
          if (!isObj(c) || !fin(c["re"]) || !fin(c["im"])) errors2.push(`${at2}: coefficient not finite`);
        }
      if (m["trajectory"]) errors2.push(`${at2}: trajectories are not supported in this version`);
    });
  }
  const r = bell2["residual"];
  if (r) {
    if (!isObj(r) || r["kind"] !== "filtered-noise")
      errors2.push(`unsupported residual kind ${isObj(r) ? String(r["kind"]) : ""}`);
    else {
      const d = r["durationSeconds"];
      if (!fin(d) || d <= 0 || d > MAX_RESIDUAL_SECONDS || !fin(r["gain"]))
        errors2.push(`residual duration must be in (0, ${MAX_RESIDUAL_SECONDS}] s and its gain finite`);
      const filt = r["filter"];
      const env = r["envelope"];
      const q = isObj(filt) ? filt["q"] : void 0;
      if (!isObj(filt) || !fin(filt["frequencyHz"]) || filt["frequencyHz"] <= 0 || q !== void 0 && (!fin(q) || q <= 0))
        errors2.push("residual filter needs a frequency > 0 and, if given, a q > 0");
      if (!isObj(env) || !fin(env["attackSeconds"]) || env["attackSeconds"] < 0 || !fin(env["decayT60Seconds"]) || env["decayT60Seconds"] <= 0)
        errors2.push("residual envelope needs an attack >= 0 and a T60 > 0");
    }
  }
  if (!isObj(bell2["metadata"])) errors2.push("metadata must be an object");
  if (typeof bell2["id"] !== "string" || typeof bell2["name"] !== "string") errors2.push("id and name must be strings");
  return errors2;
}
var MALLET_BOUNDS = {
  force: { min: -60, max: 24 },
  contact: { min: 0, max: MAX_CONTACT_SECONDS },
  shape: { min: 0.25, max: 8 }
};
function validateMallet(m) {
  if (!isObj(m)) return ["mallet is not an object"];
  const errors2 = [];
  const db = m["strengthDb"];
  if (!fin(db) || db < MALLET_BOUNDS.force.min || db > MALLET_BOUNDS.force.max)
    errors2.push("mallet strength must be between -60 and 24 dB");
  const c = m["contactDurationSeconds"];
  if (!fin(c) || c < 0 || c > MAX_CONTACT_SECONDS)
    errors2.push(`mallet contact must be in [0, ${MAX_CONTACT_SECONDS}] s (0 is a unit impulse)`);
  const e = m["shapeExponent"];
  if (!fin(e) || e < MALLET_BOUNDS.shape.min || e > MALLET_BOUNDS.shape.max)
    errors2.push("mallet shape exponent must be between 0.25 and 8");
  return errors2;
}

// src/sound/bells/compile.ts
var DEFAULT_AUDITION = Object.freeze({ muted: [], solo: [], ablate: [] });
function malletPulse(mallet, sampleRate) {
  const strength = dbToLin(mallet.strengthDb);
  const n = Math.round(mallet.contactDurationSeconds * sampleRate);
  if (!(n > 1)) return Float64Array.of(strength);
  const p = mallet.shapeExponent || 1;
  const x = new Float64Array(n);
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const v = Math.sin(Math.PI * (i + 0.5) / n) ** p;
    x[i] = v;
    sum += v;
  }
  for (let i = 0; i < n; i++) x[i] = (x[i] ?? 0) / sum * strength;
  return x;
}
function fullShaping(shaping) {
  const s = {};
  for (const key of SHAPING_KEYS) s[key] = shaping?.[key] ?? DEFAULT_SHAPING[key];
  return s;
}
function compile(patch, sampleRate, audition = DEFAULT_AUDITION) {
  const bell2 = patch.bell;
  const errors2 = validateBell(bell2);
  if (errors2.length) throw new Error(`Invalid bell: ${errors2.join("; ")}`);
  const malletErrors = patch.mallet ? validateMallet(patch.mallet) : [];
  if (malletErrors.length) throw new Error(`Invalid mallet: ${malletErrors.join("; ")}`);
  const s = fullShaping(patch.shaping);
  const ablate = new Set(audition.ablate);
  const base = measure3(bell2);
  const seed = seedOf(bell2);
  const warnings = [];
  let modes = bell2.modes.map((m) => ({
    id: m.id,
    f: m.frequencyHz,
    t60: m.decayT60Seconds,
    c: m.channelCoefficients.map((c) => ({ re: c.re, im: c.im })),
    group: groupOf(m),
    origin: m.metadata?.origin ?? "generated",
    label: m.metadata?.label ?? ""
  }));
  const mode = (i) => at(modes, i);
  if (s.imperfection) {
    const byGroup = /* @__PURE__ */ new Map();
    for (const m of modes) {
      let off2 = byGroup.get(m.group);
      if (off2 === void 0) {
        off2 = rng2(`${seed}/irregularity/${m.group}`).normal() / 3;
        byGroup.set(m.group, off2);
      }
      m.f *= 2 ** (off2 * s.imperfection / 1200);
    }
  }
  const k = s.pitch ? s.pitch / base.anchor : 1;
  const anchor = base.anchor * k;
  for (const m of modes) m.f *= k;
  const rate = ablate.has("splitting") ? 0 : s.shimmer != null && base.shimmer != null && base.shimmer > 0 ? (
    // the offsets already carry the pitch factor: the target is in Hz after retuning
    s.shimmer / (base.shimmer * k)
  ) : 1;
  const groups = groupsOf(modes);
  for (const idx of groups.values()) {
    if (idx.length < 2) continue;
    const centre = idx.reduce((a, i) => a + mode(i).f, 0) / idx.length;
    for (const i of idx) mode(i).f = centre + (mode(i).f - centre) * rate;
  }
  if (ablate.has("splitting")) {
    const merged = [];
    for (const idx of groups.values()) {
      const first = mode(at(idx, 0));
      for (const i of idx.slice(1)) first.c = first.c.map((c, ch) => cxAdd(c, at(mode(i).c, ch)));
      merged.push(first);
    }
    modes = merged;
  }
  const magDb = modes.map((m) => linToDb(m.c.reduce((a, c) => a + cxMag(c), 0) / m.c.length));
  const gainDb = modes.map(() => 0);
  const addDb = (i, db) => {
    gainDb[i] = at(gainDb, i) + db;
  };
  if (s.fullness) {
    const top = Math.max(...magDb);
    const fullness = s.fullness;
    modes.forEach((_, i) => {
      addDb(i, (top - at(magDb, i)) * fullness);
    });
  }
  if (s.brightness != null && base.brightness != null) {
    const tilt = s.brightness - base.brightness * (1 - (s.fullness ?? 0));
    modes.forEach((m, i) => {
      addDb(i, tilt * Math.log2(m.f / anchor));
    });
  }
  if (s.shimmerDepth != null && base.shimmerDepth != null && base.shimmerDepth > 0) {
    const g = linToDb(depthToRatio(s.shimmerDepth) / depthToRatio(base.shimmerDepth));
    for (const idx of groupsOf(modes).values()) {
      if (idx.length < 2) continue;
      const primary = idx.reduce((b, i) => at(magDb, i) > at(magDb, b) ? i : b, at(idx, 0));
      const cap = at(magDb, primary) + at(gainDb, primary);
      for (const i of idx) if (i !== primary) gainDb[i] = Math.min(cap - at(magDb, i), at(gainDb, i) + g);
    }
  }
  modes.forEach((m, i) => {
    const g = dbToLin(at(gainDb, i));
    m.c = m.c.map((c) => cxScale(c, g));
  });
  const ringK = s.ring ? s.ring / base.ring : 1;
  const ringNow = base.ring * ringK;
  let dAlpha = 0;
  if (s.highsRing && base.highsRing != null) dAlpha = Math.log(ringNow / s.highsRing) / Math.log(4) - base.alpha;
  for (const m of modes) m.t60 *= ringK * (m.f / anchor) ** -dAlpha;
  const impulse = bell2.semantics.kind === "impulse-response";
  const mallet = patch.mallet;
  let pulse;
  if (impulse) {
    if (!mallet) throw new Error("An impulse-response bell needs a mallet");
    pulse = ablate.has("excitation") ? Float64Array.of(dbToLin(mallet.strengthDb)) : malletPulse(mallet, sampleRate);
  } else {
    if (mallet) warnings.push("This bell is a recorded strike; the mallet is ignored");
    pulse = Float64Array.of(1);
  }
  const channels = bell2.channelCount;
  if (channels === 2) {
    const w = ablate.has("stereo") ? 0 : s.width ?? 1;
    for (const m of modes) {
      const l = at(m.c, 0);
      const r = at(m.c, 1);
      const mid = { re: (l.re + r.re) / 2, im: (l.im + r.im) / 2 };
      const side = { re: (l.re - r.re) / 2 * w, im: (l.im - r.im) / 2 * w };
      m.c = [
        { re: mid.re + side.re, im: mid.im + side.im },
        { re: mid.re - side.re, im: mid.im - side.im }
      ];
    }
  }
  const muted = new Set(audition.muted);
  const solo = new Set(audition.solo);
  modes = modes.filter((m) => !muted.has(m.id) && (solo.size === 0 || solo.has(m.id)));
  if (ablate.has("upper")) modes = modes.filter((m) => m.f <= anchor * 2.2);
  const limit = 0.475 * sampleRate;
  const dropped = modes.filter((m) => m.f >= limit);
  if (dropped.length)
    warnings.push(
      `${dropped.length} mode${dropped.length > 1 ? "s" : ""} above ${Math.round(limit)} Hz left out at ${sampleRate} Hz`
    );
  modes = modes.filter((m) => m.f < limit && m.t60 > 0 && Number.isFinite(m.t60));
  const count = modes.length;
  const f64 = () => new Float64Array(count);
  const freq = f64();
  const t60 = f64();
  const poleRe = f64();
  const poleIm = f64();
  const radius = f64();
  const gain = [f64(), f64(), f64(), f64()];
  const effMag = f64();
  let peakBound = 0;
  modes.forEach((m, i) => {
    const r = Math.exp(-gammaFromT60(m.t60) / sampleRate);
    const th = 2 * Math.PI * m.f / sampleRate;
    freq[i] = m.f;
    t60[i] = m.t60;
    radius[i] = r;
    poleRe[i] = r * Math.cos(th);
    poleIm[i] = r * Math.sin(th);
    const l = at(m.c, 0);
    const rc = at(m.c, channels === 2 ? 1 : 0);
    gain[0][i] = l.re;
    gain[1][i] = l.im;
    gain[2][i] = rc.re;
    gain[3][i] = rc.im;
    let er = 0;
    let ei = 0;
    const inv = 1 / r;
    for (let n = 0; n < pulse.length; n++) {
      const mag = inv ** n;
      const a = -th * n;
      const x = pulse[n] ?? 0;
      er += x * mag * Math.cos(a);
      ei += x * mag * Math.sin(a);
    }
    const e = Math.max(cxMag(l), cxMag(rc)) * Math.hypot(er, ei);
    effMag[i] = e;
    peakBound += e;
  });
  const clack = s.clack ?? 0;
  let residual = null;
  if (bell2.residual && !ablate.has("residual") && clack > -60) {
    const level = impulse && mallet ? dbToLin(mallet.strengthDb) : 1;
    residual = renderResidual(bell2.residual, sampleRate, channels, dbToLin(clack) * level, 1);
  }
  const thresholdDb = patch.render?.tailThresholdDb ?? -90;
  const perMode = peakBound * dbToLin(thresholdDb) / Math.max(1, count);
  const endSample = f64();
  let end = pulse.length + (residual ? at(residual, 0).length : 0);
  for (let i = 0; i < count; i++) {
    const a = at(effMag, i);
    const n = a > perMode ? pulse.length + Math.log(perMode / a) / Math.log(at(radius, i)) : pulse.length;
    const e = Math.ceil(n);
    endSample[i] = e;
    end = Math.max(end, e);
  }
  const maxSeconds = patch.render?.maxSeconds ?? 180;
  const maxSamples = Math.round(maxSeconds * sampleRate);
  const truncated = end > maxSamples;
  if (truncated) warnings.push(`Tail cut at the ${maxSeconds} s limit before reaching ${thresholdDb} dB`);
  return {
    sampleRate,
    channels,
    modeCount: count,
    ids: modes.map((m) => m.id),
    groups: modes.map((m) => m.group),
    origins: modes.map((m) => m.origin),
    freq,
    t60,
    poleRe,
    poleIm,
    radius,
    gain,
    effMag,
    endSample,
    pulse,
    anchor,
    residual,
    warnings,
    semantics: bell2.semantics.kind,
    truncated,
    length: Math.min(end, maxSamples) + Math.round(0.02 * sampleRate),
    peakBound,
    // rms estimate at t = 0 for loudness matching: sqrt(sum a^2 / 2)
    rmsEstimate: Math.sqrt(effMag.reduce((a, x) => a + x * x, 0) / 2)
  };
}

// src/sound/bells/generate.ts
function generateBell(t) {
  const rnd = rng2(t.seed);
  const modes = [];
  const spread = 0.25 * (t.width ?? 1);
  const alpha2 = Math.log(t.ring / t.highsRing) / Math.log(4);
  const memberDropDb = -linToDb(depthToRatio(t.shimmerDepth ?? 0.914));
  const sigma = (t.imperfection ?? 6) / 3;
  t.partials.forEach(([ratio, levelDb, beat, label], k) => {
    const groupId = `g${k + 1}`;
    const centre = t.pitch * ratio * 2 ** (rnd.normal() * sigma / 1200);
    const t60 = t.ring * ratio ** -alpha2;
    const offsets = typeof beat !== "number" ? beat : beat ? [-beat / 2, beat / 2] : [0];
    const pan = rnd.signed() * spread;
    offsets.forEach((off2, j) => {
      const memberDb = levelDb + (j === 0 ? 0 : -memberDropDb + rnd.signed());
      const mag = dbToLin(memberDb);
      const lean2 = offsets.length > 1 ? (j % 2 ? -1 : 1) * spread * 0.6 : 0;
      const p = Math.max(-0.95, Math.min(0.95, pan + lean2));
      const phase = -Math.PI / 2 + rnd.signed() * 0.15;
      const dphi = rnd.signed() * 0.25 * spread;
      modes.push({
        id: `m${k + 1}${offsets.length > 1 ? String.fromCharCode(97 + j) : ""}`,
        frequencyHz: centre + off2,
        decayT60Seconds: t60 * (1 + rnd.signed() * 0.08),
        channelCoefficients: [
          cxPolar(mag * Math.sqrt(1 - p), phase + dphi),
          cxPolar(mag * Math.sqrt(1 + p), phase - dphi)
        ],
        metadata: label === void 0 ? { groupId, origin: "generated" } : { groupId, origin: "generated", label }
      });
    });
  });
  const sum = modes.reduce(
    (a, m) => a + (cxMag(at(m.channelCoefficients, 0)) + cxMag(at(m.channelCoefficients, 1))) / 2,
    0
  );
  for (const m of modes) m.channelCoefficients = m.channelCoefficients.map((c) => cxScale(c, 0.5 / sum));
  const bell2 = {
    schemaVersion: SCHEMA_VERSION,
    id: t.id,
    name: t.name,
    semantics: { kind: "impulse-response", excitationConvention: "unit-discrete-impulse" },
    channelCount: 2,
    modes,
    metadata: {
      family: t.family,
      anchorFrequencyHz: t.pitch,
      instrumentSeed: t.seed,
      source: { kind: "procedural", author: "Bell & Silence", license: "Peer Production License" },
      acousticEnvironment: "dry",
      ...t.notes === void 0 ? {} : { notes: t.notes }
    }
  };
  if (t.clack) bell2.residual = { kind: "filtered-noise", seed: `${t.seed}/residual`, ...t.clack };
  return bell2;
}

// src/sound/bells/presets.ts
var MALLETS = {
  metal: { label: "Metal", contactDurationSeconds: 3e-4, shapeExponent: 1 },
  hardwood: { label: "Hard wood", contactDurationSeconds: 1e-3, shapeExponent: 1.5 },
  softwood: { label: "Soft wood", contactDurationSeconds: 25e-4, shapeExponent: 2 },
  leather: { label: "Leather", contactDurationSeconds: 4e-3, shapeExponent: 2 },
  felt: { label: "Felt", contactDurationSeconds: 8e-3, shapeExponent: 2 },
  padded: { label: "Padded", contactDurationSeconds: 0.016, shapeExponent: 2.5 }
};
var MALLET_LIST = Object.values(MALLETS).sort(
  (a, b) => b.contactDurationSeconds - a.contactDurationSeconds
);
var TEMPLATES = [
  {
    id: "earth",
    name: "Earth",
    family: "Metal bowl",
    seed: "earth-1",
    blurb: "Deep metal bowl with a long, warm tail.",
    pitch: 150,
    ring: 34,
    highsRing: 9.8,
    shimmerDepth: 0.91,
    width: 0.8,
    partials: [
      [1, 0, 0.35],
      [2.7, -5, 0.9],
      [5.2, -11, 1.6],
      [8.3, -17, 2.4],
      [11.8, -24, 3.1]
    ],
    mallet: { strengthDb: 0, contactDurationSeconds: 28e-4, shapeExponent: 2 },
    clack: {
      durationSeconds: 0.09,
      gain: 0.05,
      filter: { type: "bandpass", frequencyHz: 260, q: 0.8 },
      envelope: { attackSeconds: 2e-3, decayT60Seconds: 0.06 }
    }
  },
  {
    id: "presence",
    name: "Presence",
    family: "Metal bowl",
    seed: "presence-1",
    blurb: "Medium meditation bell, clear gentle attack, moderate beating.",
    pitch: 250,
    ring: 19,
    highsRing: 6.3,
    shimmerDepth: 0.91,
    width: 1,
    partials: [
      [1, 0, 0.5],
      [2.68, -3, 1.1],
      [5.15, -8, 1.8],
      [8.25, -13, 2.9],
      [11.9, -19, 3.6],
      [16.1, -26, 4.4]
    ],
    mallet: { strengthDb: 0, contactDurationSeconds: 12e-4, shapeExponent: 2 },
    clack: {
      durationSeconds: 0.05,
      gain: 0.04,
      filter: { type: "bandpass", frequencyHz: 900, q: 0.9 },
      envelope: { attackSeconds: 1e-3, decayT60Seconds: 0.03 }
    }
  },
  {
    id: "stillness",
    name: "Stillness",
    family: "Crystal-like bowl",
    seed: "stillness-1",
    blurb: "Crystal-inspired bowl: one dominant tone, very slow beating.",
    pitch: 320,
    ring: 46,
    highsRing: 8.7,
    shimmerDepth: 0.97,
    width: 0.48,
    partials: [
      [1, 0, 0.12],
      [2.75, -15, 0.3],
      [5.1, -25, 0],
      [8.5, -33, 0]
    ],
    mallet: { strengthDb: 0, contactDurationSeconds: 2e-3, shapeExponent: 2 }
  },
  {
    id: "mountain",
    name: "Mountain",
    family: "Temple bell-like",
    seed: "mountain-1",
    blurb: "Large temple-inspired bell, soft wooden striker, long decay.",
    pitch: 100,
    ring: 42,
    highsRing: 16,
    shimmerDepth: 0.91,
    width: 1.2,
    partials: [
      [1, 0, 0.25],
      [1.48, -2, 0.4],
      [2.12, -4, 0.55],
      [2.76, -8, 0.7],
      [3.9, -13, 1.1],
      [5.2, -18, 1.5],
      [6.7, -25, 2]
    ],
    mallet: { strengthDb: 0, contactDurationSeconds: 6e-3, shapeExponent: 1.5 },
    clack: {
      durationSeconds: 0.16,
      gain: 0.08,
      filter: { type: "bandpass", frequencyHz: 140, q: 0.7 },
      envelope: { attackSeconds: 4e-3, decayT60Seconds: 0.12 }
    }
  },
  {
    id: "awakening",
    name: "Awakening",
    family: "Tingsha-like",
    seed: "awakening-1",
    blurb: "Tingsha-inspired: high, metallic and clear, short persistence.",
    pitch: 1480,
    ring: 7,
    highsRing: 2,
    shimmerDepth: 0.95,
    width: 1.4,
    partials: [
      [1, 0, 6.5],
      [2.71, -7, 9],
      [5.23, -15, 13],
      [8.4, -23, 17]
    ],
    mallet: { strengthDb: -5.1, contactDurationSeconds: 15e-5, shapeExponent: 1 },
    clack: {
      durationSeconds: 0.02,
      gain: 0.043,
      filter: { type: "bandpass", frequencyHz: 6e3, q: 1.2 },
      envelope: { attackSeconds: 3e-4, decayT60Seconds: 0.012 }
    }
  },
  {
    id: "breath",
    name: "Whisper",
    family: "Small chime",
    seed: "breath-1",
    blurb: "Delicate chime with a gentle onset and short tail, for frequent prompts.",
    pitch: 660,
    ring: 4.5,
    highsRing: 1.1,
    shimmerDepth: 0.91,
    width: 0.6,
    partials: [
      [1, 0, 0.6],
      [2.76, -13, 0],
      [5.4, -23, 0]
    ],
    mallet: { strengthDb: -2.9, contactDurationSeconds: 16e-4, shapeExponent: 2.5 }
  },
  {
    id: "sanctuary",
    name: "Sanctuary",
    family: "Tuned bronze bell",
    seed: "sanctuary-1",
    blurb: "Tuned bronze bell: hum, prime, minor tierce, quint, nominal.",
    pitch: 220,
    ring: 20,
    highsRing: 8.7,
    shimmerDepth: 0.91,
    width: 0.88,
    partials: [
      [0.5, -4, 0.2, "hum"],
      [1, 0, 0.3, "prime"],
      [1.2, -3, 0.35, "tierce"],
      [1.5, -9, 0.5, "quint"],
      [2, -2, 0.6, "nominal"],
      [2.5, -10, 0.9, "superquint"],
      [3, -14, 1.2, "octave nominal"]
    ],
    mallet: { strengthDb: 0, contactDurationSeconds: 3e-3, shapeExponent: 2 },
    clack: {
      durationSeconds: 0.06,
      gain: 0.04,
      filter: { type: "bandpass", frequencyHz: 500, q: 0.8 },
      envelope: { attackSeconds: 15e-4, decayT60Seconds: 0.04 }
    }
  },
  {
    id: "moonwater",
    name: "Moonwater",
    family: "Imaginary hybrid",
    seed: "moonwater-1",
    blurb: "Metal-bowl spectrum with crystal purity; four groups beating at their own rates.",
    pitch: 196,
    ring: 38,
    highsRing: 8.3,
    shimmerDepth: 0.96,
    width: 1.6,
    partials: [
      [1, 0, [-0.18, 0, 0.27]],
      [2.7, -9, 0.71],
      [5.2, -18, 1.33],
      [8.3, -26, 2.1]
    ],
    mallet: { strengthDb: 0, contactDurationSeconds: 22e-4, shapeExponent: 2 }
  }
];
var BUILT_IN = TEMPLATES.map((t) => ({
  bell: generateBell({ notes: t.blurb, ...t }),
  shaping: { ...DEFAULT_SHAPING },
  mallet: { ...t.mallet }
}));

// src/sound/bells/render.ts
function createRenderer(plan) {
  const count = plan.modeCount;
  const sr = new Float64Array(count);
  const si = new Float64Array(count);
  const { poleRe, poleIm, endSample, pulse } = plan;
  const [gLr, gLi, gRr, gRi] = plan.gain;
  const pulseLen = pulse.length;
  const residual = plan.residual;
  let pos = 0;
  return {
    get position() {
      return pos;
    },
    get done() {
      return pos >= plan.length;
    },
    next(l, r) {
      const block = Math.min(l.length, plan.length - pos);
      l.fill(0);
      r?.fill(0);
      const end = pos + block;
      for (let i = 0; i < count; i++) {
        const stop = Math.min(end, at(endSample, i));
        if (stop <= pos) continue;
        let a = at(sr, i);
        let b = at(si, i);
        const pr = at(poleRe, i);
        const pi = at(poleIm, i);
        const lr = at(gLr, i);
        const li = at(gLi, i);
        const rr = at(gRr, i);
        const ri = at(gRi, i);
        let n = pos;
        for (; n < stop && n < pulseLen; n++) {
          const na = a * pr - b * pi + (pulse[n] ?? 0);
          b = a * pi + b * pr;
          a = na;
          const k = n - pos;
          l[k] = (l[k] ?? 0) + (lr * a - li * b);
          if (r) r[k] = (r[k] ?? 0) + (rr * a - ri * b);
        }
        if (r) {
          for (; n < stop; n++) {
            const na = a * pr - b * pi;
            b = a * pi + b * pr;
            a = na;
            const k = n - pos;
            l[k] = (l[k] ?? 0) + (lr * a - li * b);
            r[k] = (r[k] ?? 0) + (rr * a - ri * b);
          }
        } else {
          for (; n < stop; n++) {
            const na = a * pr - b * pi;
            b = a * pi + b * pr;
            a = na;
            const k = n - pos;
            l[k] = (l[k] ?? 0) + (lr * a - li * b);
          }
        }
        sr[i] = a;
        si[i] = b;
      }
      if (residual) {
        const rl = at(residual, 0);
        const rrz = residual[1] ?? rl;
        for (let n = pos; n < end && n < rl.length; n++) {
          const k = n - pos;
          l[k] = (l[k] ?? 0) + (rl[n] ?? 0);
          if (r) r[k] = (r[k] ?? 0) + (rrz[n] ?? 0);
        }
      }
      const fadeLen = Math.round(0.02 * plan.sampleRate);
      const fadeStart = plan.length - fadeLen;
      for (let n = Math.max(pos, fadeStart); n < end; n++) {
        const g = 0.5 + 0.5 * Math.cos(Math.PI * (n - fadeStart) / fadeLen);
        const k = n - pos;
        l[k] = (l[k] ?? 0) * g;
        if (r) r[k] = (r[k] ?? 0) * g;
      }
      pos = end;
      return block;
    },
    stateMagnitude(i) {
      return Math.hypot(at(sr, i), at(si, i));
    }
  };
}

// src/sound/strike.ts
var RATES = [24e3, 48e3];
var BLOCK2 = 2048;
async function strike(name) {
  const patch = BUILT_IN.find(({ bell: bell2 }) => bell2.name === name);
  if (!patch)
    throw new Error(
      `There is no bell named "${name}". Use one of ${BUILT_IN.map(({ bell: bell2 }) => bell2.name).join(", ")}.`
    );
  const plans = RATES.map((rate) => compile({ ...patch, render: { tailThresholdDb: -60 } }, rate));
  const plan = plans.find(({ warnings }) => warnings.length === 0);
  if (!plan) throw new Error(`The bell "${name}": ${plans.at(-1)?.warnings.join("; ")}`);
  const channels = Array.from({ length: plan.channels }, () => new Float32Array(plan.length));
  const [left, right] = channels;
  const renderer2 = createRenderer(plan);
  const rest = slices();
  while (!renderer2.done) {
    const [from, to] = [renderer2.position, Math.min(plan.length, renderer2.position + BLOCK2)];
    renderer2.next(left.subarray(from, to), right?.subarray(from, to) ?? null);
    await rest();
  }
  return { rate: plan.sampleRate, channels };
}

// src/arising/bell-sound.js
var BELL = "Earth";
var AHEAD3 = 90;
var LATE2 = 3;
var GOES4 = 1;
function createBellSound(sounds) {
  let long = (
    /** @type {number|null} */
    null
  );
  async function make(context) {
    const { rate, channels } = await strike(BELL);
    const sound = context.createBuffer(channels.length, channels[0].length, rate);
    for (const [i, channel] of channels.entries()) sound.copyToChannel(channel, i);
    long = sound.duration;
    return sound;
  }
  function begin(struck, with_) {
    const { time, alone } = with_;
    let on = (
      /** @type {{context: AudioContext, sound: AudioBuffer, out: GainNode}|null} */
      null
    );
    let timer = 0;
    let given2 = (
      /** @type {{at: number, source: AudioBufferSourceNode}|null} */
      null
    );
    function give() {
      if (!on || given2 || time.paused() || on.context.state !== "running") return;
      const { context, sound, out } = on;
      const due = struck - time.now();
      if (due > AHEAD3) return;
      clearInterval(timer);
      if (due < -LATE2) return;
      const source = new AudioBufferSourceNode(context, { buffer: sound });
      source.connect(out);
      const at2 = context.currentTime + Math.max(0, due);
      source.start(at2);
      given2 = { at: at2, source };
    }
    function giveOn() {
      clearInterval(timer);
      timer = window.setInterval(() => alone(give), 1e3 * AHEAD3 / 4);
      give();
    }
    function pause() {
      clearInterval(timer);
      if (!on || !given2 || given2.at <= on.context.currentTime) return;
      given2.source.stop();
      given2 = null;
    }
    const again = () => {
      pause();
      giveOn();
    };
    const play = (context, sound, out) => {
      on = { context, sound, out };
      giveOn();
    };
    const one = sounds.begin("The bell", with_, make, play, { again });
    return {
      pause,
      resume: () => on && giveOn(),
      /** Fade what sounds. */
      end() {
        clearInterval(timer);
        on = null;
        one.end(GOES4);
      }
    };
  }
  return { begin, long: () => long };
}

// src/arising/bell.js
var STRUCK = 0.05;
var LATE3 = 1;
var RING2 = { far: 170, long: 11 };
function shoreOf(land, stone) {
  if (!land) return null;
  for (let away = 2; away < RING2.far; away += 1.5)
    for (let b = 0; b < 48; b++) {
      const a = b / 48 * 2 * Math.PI;
      const [east, north] = [stone[0] + away * Math.sin(a), stone[2] + away * Math.cos(a)];
      const level = land.water(east, north);
      if (land.height(east, north) < level - 0.15)
        return { place: [east, level - land.eye, north], after: away / RING2.far * RING2.long };
    }
  return null;
}
var toward2 = (place2) => {
  const distance = Math.hypot(...place2);
  return { way: place2.map((x) => x / distance), distance };
};
function createBell(_context, { clock, still, layer, sounds, volume }) {
  let land = (
    /** @type {import('./ground.js').Ground|null} */
    null
  );
  const bells = /* @__PURE__ */ new Set();
  const bellSound = createBellSound(sounds);
  const long = () => bellSound.long() ?? RING2.long;
  const ringingLast = () => [...bells].findLast((one) => one.lights());
  function ringing(stone, with_) {
    const { time, lit, alone } = with_;
    const sound = bellSound.begin(STRUCK, with_);
    const shore = shoreOf(land, stone);
    const { way, distance } = toward2(stone);
    let struckAt = Infinity;
    let meets = shore !== null;
    function step() {
      const late = time.now() - STRUCK;
      if (struckAt === Infinity) {
        if (late < 0) return;
        struckAt = clock() - late;
        if (late < LATE3 && !still() && lit()) layer("attention").runOut(way, distance, RING2.far, RING2.long);
      }
      const since = clock() - struckAt;
      if (since > long()) return end();
      if (shore && meets && since >= shore.after) {
        meets = false;
        const to = toward2(shore.place);
        if (since < shore.after + LATE3 && !still()) layer("water").touch(to.way, to.distance);
      }
      const bloom2 = Math.min(1, since / 0.12) * Math.exp(-since / 2.6);
      if (lit() && ringingLast() === one) layer("attention").lead({ way, distance, wide: 1.1, solid: false }, bloom2);
    }
    function end() {
      bells.delete(one);
      sound.end();
      if (lit() && !ringingLast()) layer("attention").clear();
    }
    const one = {
      sound,
      /** whether its light may change the picture: a paused one still fades, and one to come has none yet */
      moves: () => time.now() >= 0 && (struckAt === Infinity ? !time.paused() : clock() < struckAt + RING2.long),
      lights: () => struckAt < Infinity && lit(),
      prepare: () => alone(step),
      end,
      /** (what is ringing rings out) */
      stop() {
        sound.pause();
        if (struckAt === Infinity) end();
      }
    };
    return one;
  }
  return {
    name: "bell",
    /** what one takes when it begins (processes.js) */
    ...{ needs: [], uses: ["light", "view"], controls: [volume], ahead: true },
    prepare() {
      for (const one of bells) one.prepare();
    },
    setLand(given2) {
      land = given2;
    },
    destroy() {
      for (const one of bells) one.end();
    },
    /** Ring it once. @param {unknown} _of @param {any} _state @param {{pan: number, tilt: number, fov: number}} view
     * @param {import('./processes.js').With} with_ @returns {import('./processes.js').Playing} */
    begin(_of, _state, view, with_) {
      const stone = with_.home();
      const one = ringing(stone, with_);
      bells.add(one);
      const degrees = 180 / Math.PI;
      const down = Math.atan2(stone[1], Math.hypot(stone[0], stone[2])) * degrees;
      const fov = Math.max(view.fov, 50);
      return {
        view: { pan: Math.atan2(stone[0], stone[2]) * degrees, tilt: down + 0.24 * fov, fov },
        moving: () => bells.has(one),
        step: one.prepare,
        stop: one.stop,
        end: one.end,
        pause: one.sound.pause,
        resume: one.sound.resume
      };
    },
    moving: () => [...bells].some((one) => one.moves())
  };
}

// src/arising/clouds-wgsl.js
var FIELD = (
  /* wgsl */
  `
struct Air { drift: f32, change: f32, wind: f32, cover: f32, cumulus: f32, haze: f32, spare: vec2f }
@group(1) @binding(0) var<uniform> air: Air;
@group(1) @binding(1) var lattice: texture_2d<f32>;
@group(1) @binding(2) var smoothly: sampler;

const ALT_LOW = 0.95;
const FBM_MAX = 0.96875;   // the most five octaves come to
const CU_ENV = 0.45;
const CU_L = 2.0;
const CU_ALT = ALT_LOW * 2.5 / CU_L;
const CU_STR = 1.15;
const CU_K = 1.0;
const CU_KF = 2.0;
const CU_LEAN = 0.35;
const CU_M = 0.15;
const CU_W = 0.06;
const CU_BACK = 1.0;
const CU_BACK_DAY = 1.3;
const CU_FR = 0.16;
const CU_FTAIL = 0.10;
const CU_FV = 0.36;
const CU_SOFT = 0.07;

// GLSL's smoothstep, whose edges may fall as well as rise
fn step_(a: f32, b: f32, x: f32) -> f32 {
  let t = clamp((x - a) / (b - a), 0.0, 1.0);
  return t * t * (3.0 - 2.0 * t);
}
${LUMP}
// the same, blended here (the sampler's few steps would rule a fibre with terraces)
fn fine(p: vec2f) -> f32 {
  let i = floor(p);
  var f = p - i;
  f = f * f * (3.0 - 2.0 * f);
  let c = vec2i(i);
  let a = textureLoad(lattice, c & vec2i(255), 0).r;
  let b = textureLoad(lattice, (c + vec2i(1, 0)) & vec2i(255), 0).r;
  let d = textureLoad(lattice, (c + vec2i(0, 1)) & vec2i(255), 0).r;
  let e = textureLoad(lattice, (c + vec2i(1, 1)) & vec2i(255), 0).r;
  return mix(mix(a, b, f.x), mix(d, e, f.x), f.y);
}
fn finer(p: vec2f) -> vec2f { return p * 2.03 + vec2f(17.3, 9.1); }
// the sum of the first octaves
fn sum(at: vec2f, octaves: i32) -> f32 {
  var p = at;
  var v = 0.0;
  var a = 0.5;
  for (var i = 0; i < octaves; i++) {
    v += a * lump(p);
    p = finer(p);
    a *= 0.5;
  }
  return v;
}
fn fbm(p: vec2f) -> f32 { return sum(p, 5); }
fn fbm4(p: vec2f) -> f32 { return sum(p, 4); }
// the same five in two parts: the three coarsest (and in y the same with the third at twice its weight), and the other two
fn coarse3(a: vec2f) -> vec2f {
  let b = finer(a);
  let v = 0.5 * lump(a) + 0.25 * lump(b);
  let n = lump(finer(b));
  return vec2f(v + 0.125 * n, v + 0.25 * n);
}
fn fine2(a: vec2f) -> f32 {
  let p = finer(finer(finer(a)));
  return 0.0625 * lump(p) + 0.03125 * lump(finer(p));
}
fn fbm2(p: vec2f) -> f32 { return lump(p) * 0.667 + lump(p * 2.03 + vec2f(17.3, 9.1)) * 0.333; }
fn drifting() -> vec2f { return vec2f(air.change * 0.33, -air.change * 0.21); }

fn cuLump(q: vec2f) -> f32 { return 0.28 + step_(0.35, 0.80, lump(q * 0.9 + 31.7)) * 0.85; }
/** what is smooth of a cloud at a place of one of its planes: how far the place is pushed, the noise it is pushed to, its
 * lump, its detail's three coarsest octaves (coarse3); and nearer the sun the noise, the lump and the detail again */
struct Plane { push: vec2f, base: f32, top: f32, detail: vec2f, toward: f32, topL: f32, detailL: f32 }
fn detailAt(q: vec2f) -> vec2f { return q * 3.3 + 17.0 + drifting(); }
// the most the field can come to there, whatever its detail
fn mostOf(base: f32, top: f32) -> f32 { return mix((base * 0.64 + FBM_MAX * 0.36 - 0.5) * 2.2 + 0.5, top, CU_ENV); }
fn planeAt(cuv: vec2f, churn: f32, ldir: vec2f, clear: f32, lit: bool) -> Plane {
  let push = (0.30 + churn * 0.34) * vec2f(fbm4(cuv * 1.6 + air.change), fbm4(cuv * 1.6 - air.change * 0.8));
  let q = cuv + push;
  var p = Plane(push, fbm(q), cuLump(q), vec2f(0.0), 0.0, 0.0, 0.0);
  if (mostOf(p.base, p.top) <= clear) { return p; }
  p.detail = coarse3(detailAt(q));
  if (lit) {
    let ql = q + ldir * 0.16;
    p.toward = fbm(ql);
    p.topL = cuLump(ql);
    p.detailL = coarse3(detailAt(ql)).x;
  }
  return p;
}
struct Field { d: vec4f, q: vec2f, form: f32 }   // the field with its lumps, how lit, its detail, the field without them
fn cuField(cuv: vec2f, p: Plane, ldir: vec2f, edge: f32, clear: f32, lit: bool) -> Field {
  let q = cuv + p.push;
  let middle = (p.base * 0.64 + 0.47 * 0.36 - 0.5) * 2.2 + 0.5;
  let most = mostOf(p.base, p.top);
  if (most <= clear) { return Field(vec4f(most, 0.0, 0.47, middle), q, 0.0); }
  let inner = step_(edge + 0.08, edge + 0.30, mix(middle, p.top, CU_ENV)) * 0.8;
  let detail = p.detail.x + fine2(detailAt(q));
  let own = p.base * 0.64 + mix(detail, 0.47, inner) * 0.36;
  let field = (own - 0.5) * 2.2 + 0.5;
  let whole = mix(field, p.top, CU_ENV);
  // (without its lumps it comes to what a field left early says, or a cloud would be cut off along that line)
  let bare = mix(middle, field, step_(clear, clear + 0.12, most));
  if (!lit || whole <= clear) { return Field(vec4f(whole, 0.0, detail, bare), q, 0.0); }
  let toward = p.toward * 0.64 + mix(p.detailL + fine2(detailAt(q + ldir * 0.16)), 0.47, inner) * 0.36;
  let sunlit = clamp(mix((own - toward) * 2.2, p.top - p.topL, CU_ENV) * 1.2, -1.0, 1.0);
  return Field(vec4f(whole, sunlit, detail, bare), q, (p.detail.y - 0.5) * 2.3 + (p.top - p.topL) * 0.8);
}
// how full the sky is there: lumps begin over it
fn edgeAt(plane: vec2f) -> f32 {
  let patchy = fbm2(plane * 0.045 + 61.0) - 0.5;
  return 0.88 - air.cumulus * 0.52 + patchy * 0.34 * (1.0 - step_(0.55, 0.9, air.cumulus));
}
`
);
var CLOUD_SHADE = (
  /* wgsl */
  `${FIELD}
struct Fall { sun: vec4f, disc: vec4f, at: vec4f }   // its way and strength; the drawn disc's axes on the square; its middle
@group(2) @binding(0) var<uniform> fall: Fall;
@group(2) @binding(1) var made: texture_2d<f32>;
@group(2) @binding(2) var clamped: sampler;
const SIDE = 60000.0;
const HIGH = 1500.0;   // metres: the cumulus's base
@vertex fn whole(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  let xy = array(vec2f(-1, -1), vec2f(3, -1), vec2f(-1, 3));
  return vec4f(xy[i], 0, 1);
}
fn planeOver(land: vec2f, high: f32, alt: f32, wind: f32) -> vec2f {
  return (land + fall.sun.xz / max(fall.sun.y, 0.05) * high) / high * alt + vec2f(wind, wind * 0.15);
}
// toward a point of the sun
@fragment fn point_fs(@builtin(position) pixel: vec4f) -> @location(0) vec4f {
  let land = (pixel.xy / 256.0 - 0.5) * SIDE;
  let churn = clamp(air.wind * 0.9, 0.0, 1.0);
  let ramp = (0.08 + 0.14) * 0.6;
  let edge = edgeAt(planeOver(land, HIGH, ALT_LOW * 2.5, air.drift * 0.7));
  let stretch = vec2f(1.0 / CU_STR, 1.0);
  let cuv = planeOver(land, HIGH, CU_ALT, air.drift / CU_L) * stretch;
  let tuv = (planeOver(land, HIGH * (1.0 + CU_K), CU_ALT * (1.0 + CU_K), air.drift / CU_L)
    + vec2f(CU_LEAN * CU_K * CU_ALT, 0.0)) * stretch;
  let clear = edge - vec2f(CU_M + 0.01, CU_SOFT + 0.05);
  let up = vec2f(0.0, 1.0);
  let below = cuField(cuv, planeAt(cuv, churn, up, clear.x, false), up, edge, clear.x, false);
  let over = cuField(tuv, planeAt(tuv, churn, up, clear.y, false), up, edge, clear.y, false);
  var hmax = max(below.d.x, edge - CU_M) - edge;
  for (var k = 1; k < 4; k++) {
    let u = f32(k) / 3.0;
    let lk = cuLump(mix(below.q, over.q, u));
    hmax = max(hmax, mix(mix(below.d.w, over.d.w, u), lk, CU_ENV) - edge - CU_W * u * u);
  }
  return vec4f(1.0 - 0.92 * step_(-CU_SOFT - 0.01, ramp - CU_SOFT, hmax) * step_(0.02, 0.30, air.cumulus));
}
// toward the whole disc as it is drawn, many times the sun's true width (shader.ts, DISC_FRAGMENT)
@fragment fn disc_fs(@builtin(position) pixel: vec4f) -> @location(0) vec4f {
  let uv = pixel.xy / 128.0;
  var sum = 0.0;
  var all = 0.0;
  for (var i = -12; i <= 12; i++) {
    for (var j = -4; j <= 4; j++) {
      let q = vec2f(f32(i) / 12.0, f32(j) / 4.0);
      let w = max(1.0 - dot(q, q), 0.0);
      sum += w * textureSampleLevel(made, clamped, uv + q.x * fall.disc.xy + q.y * fall.disc.zw, 0.0).r;
      all += w;
    }
  }
  return vec4f(sum / all);
}
`
);
var CLOUD_FALL = (
  /* wgsl */
  `
struct Fall { sun: vec4f, disc: vec4f, at: vec4f }
@group(1) @binding(0) var<uniform> fall: Fall;
@group(1) @binding(1) var made: texture_2d<f32>;
@group(1) @binding(2) var clamped: sampler;
@vertex fn whole(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  let xy = array(vec2f(-1, -1), vec2f(3, -1), vec2f(-1, 3));
  return vec4f(xy[i], 0, 1);
}
@fragment fn fall_fs(@builtin(position) pixel: vec4f) -> @location(0) vec4f {
  let p = groundOf(floor(pixel.xy));
  // down the light's ray to the square's level, the Eye's
  let at = (p.xz - fall.sun.xz / max(fall.sun.y, 0.05) * p.y - fall.at.xy) / 60000.0;
  // (past the square, what the clouds let by on the whole)
  let past = smoothstep(0.38, 0.5, max(abs(at.x), abs(at.y)));
  return vec4f(mix(1.0, mix(textureSampleLevel(made, clamped, at + 0.5, 0.0).r, fall.at.z, past), fall.sun.w));
}
`
);
var EVERY2 = 4;
var CLOUDS = (
  /* wgsl */
  `${FIELD}
@group(2) @binding(0) var hits: texture_2d<f32>;
@group(2) @binding(1) var broad0: texture_2d<f32>;   // (Broad, as broad_fs left it)
@group(2) @binding(2) var broad1: texture_2d<f32>;
@group(2) @binding(3) var broad2: texture_2d<f32>;
@group(2) @binding(4) var broad3: texture_2d<f32>;
// one of a fibre's three grains: turned, sheared, and gone where the picture cannot hold it
fn grain(p: vec2f, turn: vec2f, scale: vec2f, seed: vec2f) -> f32 {
  let r = vec2f(turn.x * p.x - turn.y * p.y, turn.y * p.x + turn.x * p.y) * scale;
  return fine(vec2f(r.x + 0.38 * r.y, r.y) + seed) - 0.5;
}
fn held(scale: vec2f, foot: vec2f) -> f32 {
  return step_(2.0, 5.0, min(1.0 / (scale.x * foot.x), 1.0 / (scale.y * foot.y)));
}
fn cuFibre(p: vec2f, foot: vec2f, bend: f32, ripple: bool) -> vec3f {
  let u = vec2f(p.x, p.y + bend * 1.45 + 0.05 * sin(p.x * 3.3 + p.y * 1.7 + bend * 11.0)
    + 0.012 * sin(p.x * 9.1 - p.y * 4.3 + bend * 23.0));
  let f0 = vec2f(1.2, 17.0);
  let f1 = vec2f(2.0, 47.0);
  let f2 = vec2f(3.2, 125.0);
  let h = vec3f(held(f0, foot), held(f1, foot), held(f2, foot));
  let w = vec3f(0.26, 0.38, 0.46) * h;
  var v = 0.0;
  if (h.x > 0.0) { v += w.x * grain(u, vec2f(0.990, -0.139), f0, vec2f(17.3, 9.1)); }
  if (h.y > 0.0) { v += w.y * grain(u, vec2f(0.994, 0.105), f1, vec2f(34.6, 18.2)); }
  if (h.z > 0.0) { v += w.z * grain(u, vec2f(0.984, -0.176), f2, vec2f(51.9, 27.3)); }
  v *= 0.62 / sqrt(max(dot(w, w), 0.015));
  var r = 0.0;
  let rows = vec2f(58.0, 5.0);
  if (ripple) {
    let k = held(rows, foot);
    if (k > 0.0) { r = k * grain(vec2f(p.x + bend * 0.7, u.y), vec2f(0.91, -0.42), rows, vec2f(53.1, 29.7)); }
  }
  return vec3f(0.5 + v, step_(0.0, 0.5, h.x + h.y), 0.5 + r * 1.3);
}
// the ragged pieces a growing lump sheds
fn cloudField(cuv: vec2f, churn: f32, ldir: vec2f, edge: f32, ramp: f32, clear: f32) -> vec3f {
  let q = cuv + (0.30 + churn * 0.34) * vec2f(fbm(cuv * 1.6 + air.change), fbm(cuv * 1.6 - air.change * 0.8));
  let drift = drifting();
  let base = fbm(q);
  let most = (base * 0.72 + FBM_MAX * 0.28 - 0.5) * 2.2 + 0.5;
  if (most <= clear) { return vec3f(0.0, 0.0, most); }
  let whole = (base * 0.72 + fbm(q * 3.3 + 17.0 + drift) * 0.28 - 0.5) * 2.2 + 0.5;
  var lit = 0.0;
  if (whole > clear) {
    let ql = q + ldir * 0.16;
    lit = clamp((whole - fbm(ql) * 0.72 - fbm(ql * 3.3 + 17.0 + drift) * 0.28) * 2.5, -1.0, 1.0);
  }
  return vec3f(step_(edge - 0.01, edge + ramp, whole), lit, whole);
}
fn planeUV(rd: vec3f, up: f32, alt: f32, wind: f32) -> vec2f { return rd.xz / up * alt + vec2f(wind, wind * 0.15); }
fn planeFoot(rd: vec3f, up: f32, alt: f32) -> vec2f {
  let level = normalize(rd.xz + vec2f(1e-5));
  return pixelSize() * alt / up * sqrt(1.0 + (1.0 / (up * up) - 1.0) * level * level);
}
fn apart(a: vec3f, b: vec3f, squash: f32) -> f32 {
  let s = vec3f(1.0, squash, 1.0);
  return acos(clamp(dot(normalize(a * s), normalize(b * s)), -1.0, 1.0));
}
fn corona(a: f32) -> vec3f {
  let d = a * 57.2958;
  var c = vec3f(0.86, 0.92, 1.0);
  c = mix(c, vec3f(1.10, 0.55, 0.32), step_(1.3, 2.2, d) * (1.0 - step_(2.6, 3.4, d)));
  c = mix(c, vec3f(0.50, 0.95, 0.95), step_(2.8, 3.5, d) * (1.0 - step_(3.8, 4.4, d)));
  c = mix(c, vec3f(1.05, 0.50, 0.60), step_(4.0, 4.6, d) * (1.0 - step_(5.0, 5.8, d)));
  return mix(vec3f(1.0), c, exp(-d / 6.0));
}
/** what lights a cloud: worked out once a pixel */
struct Lit {
  day: f32, sunset: f32, gloom: f32, sunLimb: f32, sunForward: f32,
  cloudSun: vec3f, ambient: vec3f, glow: vec3f, sun: vec3f, shade: vec3f, moon: vec3f,
  moonForward: f32, corona: vec3f,
}
fn litBy(rd: vec3f, sun: vec3f) -> Lit {
  var l: Lit;
  l.day = step_(-0.17, 0.14, sun.y);
  l.sunset = step_(0.35, 0.02, abs(sun.y));
  l.gloom = air.wind * 0.7;
  l.cloudSun = mix(vec3f(1.05, 1.0, 0.95), vec3f(1.15, 0.50, 0.22), l.sunset)
    * mix(vec3f(1.0), vec3f(1.0, 0.72, 0.58), step_(0.02, -0.06, sun.y));
  // from the drawn disc's edge (celestial.ts, CORONA_LIMB)
  let angle = acos(clamp(dot(rd, sun), -1.0, 1.0));
  l.sunLimb = max(angle - 1.05 / sqrt(sunFalloff()), 0.0);
  l.sunForward = l.day * step_(-0.02, 0.08, sun.y) * (exp(-l.sunLimb / 0.10) + exp(-l.sunLimb / 0.20) * 0.40)
    * step_(0.30, 0.18, l.sunLimb);
  let up = step_(-0.035, 0.015, sun.y);
  l.ambient = mix(vec3f(0.035, 0.045, 0.07), vec3f(0.68, 0.73, 0.82), l.day);
  l.glow = vec3f(0.30, 0.17, 0.13) * l.sunset * (1.0 - l.day) * (1.0 - up * 0.7);
  l.sun = l.cloudSun * max(l.day, l.sunset * 0.9) * up;
  l.shade = (l.ambient + l.glow) * vec3f(0.50, 0.54, 0.64) + vec3f(0.02, 0.03, 0.05);
  // the moon's: a full one high up gives all of it, and one that has set leaves the stars' own (pass/moon.glsl)
  let moon = step_(-0.03, 0.03, moonWay().y) * moonPhase();
  l.moon = vec3f(0.10, 0.12, 0.18) * (1.0 - l.day) * mix(0.3, 1.0, moon);
  l.moonForward = 0.0;
  if (moon * (1.0 - l.day) > 0.0) {
    // what a thin cloud before it carries on forward, from its edge so that no spot shows within it
    let limb = max(acos(clamp(dot(rd, moonWay()), -1.0, 1.0)) - moonRadius(), 0.0);
    l.moonForward = moon * (1.0 - l.day) * (exp(-limb / 0.03) * 1.6 + exp(-limb / 0.13) * 0.65 + exp(-limb / 0.40) * 0.12);
    l.corona = corona(limb);
  }
  return l;
}
fn cloudColor(l: Lit, den: f32, lit: f32, thick: f32) -> vec3f {
  let diffuse = step_(0.55, 0.95, air.cover);
  let litE = lit * (1.0 - diffuse * 0.75);
  var c = l.ambient + l.glow + l.sun * (0.42 + 0.45 * litE);
  let sh = thick * (0.62 - diffuse * 0.28) * (0.75 + 0.25 * (1.0 - litE));
  c = mix(c, l.shade, clamp(sh, 0.0, 0.85));
  c += l.moon * (0.3 + 0.4 * litE);
  let whole = clamp(thick, 0.0, 1.0);
  // near the moon a thin cloud is a lamp, bright at its edges, and its thick middle stands dark
  if (l.moonForward > 0.0) {
    c += vec3f(0.80, 0.84, 0.92) * l.corona * l.moonForward * (1.0 - whole * 0.85) * (1.0 - den * 0.45);
  }
  let forward = l.sunForward * 0.6 * (1.0 - l.gloom);
  if (forward > 0.0) {
    // the colours of a thin edge near the sun
    let fringe = step_(0.04, 0.30, den) * (1.0 - step_(0.55, 0.95, den)) * (1.0 - whole * 0.6);
    let phase = l.sunLimb * 1.5 + (1.0 - den) * 3.4 + thick * 0.8;
    let wide = 1.5 + 4.2 * abs(fract(phase) * 2.0 - 1.0);
    let hue = mix(corona(l.sunLimb), corona(wide / 57.2958), step_(0.015, 0.05, l.sunLimb));
    let tint = max(mix(vec3f(1.0), hue / max(dot(hue, vec3f(0.30, 0.59, 0.11)), 0.1), 2.2), vec3f(0.0));
    let through = (1.0 - whole * 0.85) * (1.0 - den * 0.45);
    c = mix(c, l.cloudSun * 0.94 * tint, clamp(forward * fringe * through * 1.7, 0.0, 0.85));
  }
  c += l.cloudSun * den * (1.0 - den) * 4.0 * max(litE, 0.0) * (1.0 - diffuse) * 0.35 * max(l.day, l.sunset * 0.5);
  return mix(c, vec3f(0.09, 0.10, 0.12) + vec3f(0.10) * l.day, l.gloom * 0.85);
}

/** where a way meets the cumulus: the plane of its base, and the one its climb reaches */
struct Slab { base: vec2f, high: vec2f, climb: f32 }
fn slabToward(rd: vec3f, up: f32) -> Slab {
  let wob = air.wind * 0.01 * vec2f(sin(air.drift * 10.0 + rd.y * 8.0), cos(air.drift * 7.4 + rd.x * 6.0));
  let stretch = vec2f(1.0 / CU_STR, 1.0);
  let k = min(CU_K, CU_KF / max(length(rd.xz) / up * CU_ALT, 1e-3));
  let lean = vec2f(CU_LEAN * k * CU_ALT, 0.0);
  return Slab((planeUV(rd, up, CU_ALT, air.drift / CU_L) + wob) * stretch,
    (planeUV(rd, up, CU_ALT * (1.0 + k), air.drift / CU_L) + wob + lean) * stretch, k);
}
// Most of a cloud is smooth: where its smallest lump is BROAD_PIXELS wide or more it is worked out at every EVERY-th pixel
// each way (broad_fs), so at three places a lump or more, and blended between them, and a pixel adds only its two finest octaves; nearer the horizon, where the
// lumps are finer, all of it is worked out at each pixel.
const BROAD_FINEST = 17.0;   // lumps a unit of the plane, the last octave of its noise (its detail's third has 14)
const EVERY = ${EVERY2};
const BROAD_PIXELS = 3.0 * f32(EVERY);
fn broadWidth(rd: vec3f, up: f32) -> f32 {
  let foot = planeFoot(rd, up, CU_ALT * 2.0);
  return 1.0 / (BROAD_FINEST * max(foot.x, foot.y));
}
/** what is smooth of the clouds toward a way: the base's plane, the climb's, and what is between them */
struct Broad {
  @location(0) low: vec4f,     // the base's push, its noise; how full the sky is there
  @location(1) high: vec4f,    // the climb's push, its noise, and that nearer the sun
  @location(2) lumps: vec4f,   // the base's, the climb's, that nearer the sun, and a third of the way up
  @location(3) detail: vec4f,  // the base's, the climb's two (coarse3), and that nearer the sun
}
/** spare: how far under what shows the detail is still worked out, for the pixels blended from it */
fn broadAt(rd: vec3f, up: f32, slab: Slab, ldir: vec2f, spare: f32) -> Broad {
  let churn = clamp(air.wind * 0.9, 0.0, 1.0);
  let edge = edgeAt(planeUV(rd, up, ALT_LOW * 2.5, air.drift * 0.7));
  let b = planeAt(slab.base, churn, ldir, edge - CU_M - 0.01 - spare, false);
  let t = planeAt(slab.high, churn, ldir, edge - CU_SOFT - 0.05 - spare, true);
  let third = cuLump(mix(slab.base + b.push, slab.high + t.push, 1.0 / 3.0));
  return Broad(vec4f(b.push, b.base, edge), vec4f(t.push, t.base, t.toward), vec4f(b.top, t.top, t.topL, third),
    vec4f(b.detail.x, t.detail, t.detailL));
}
fn sunSide(sun: vec3f) -> vec2f { return normalize(sun.xz + vec2f(1e-4)); }
@fragment fn broad_fs(@builtin(position) p: vec4f) -> Broad {
  let rd = rayOf(p.xy * f32(EVERY));
  let up = max(rd.y, 0.03);
  // (some way past the line, for the pixels that blend across it)
  if (rd.y <= 0.0 || broadWidth(rd, up) < BROAD_PIXELS * 0.8) { discard; return Broad(); }
  // where land is before every pixel that blends it, nothing
  let first = EVERY * vec2i(p.xy) - EVERY / 2;
  let last = vec2i(textureDimensions(hits)) - 1;
  var sky = false;
  for (var i = 0; i < 4 * EVERY * EVERY && !sky; i++) {
    sky = textureLoad(hits, clamp(first + vec2i(i % (2 * EVERY), i / (2 * EVERY)), vec2i(0), last), 0).x == 0.0;
  }
  if (!sky) { discard; return Broad(); }
  return broadAt(rd, up, slabToward(rd, up), sunSide(sunWay()), 0.15);
}

/** the clouds toward a way: their colour, times what they cover; the share of the sky they let by; and how much of the sky's
 * own colour the haze lays over them (the sky is worked out only where there is a cloud: most of it has none) */
struct Seen { colour: vec3f, through: f32, hazed: f32 }
fn cloudsToward(rd: vec3f, sun: vec3f, pixel: vec2f) -> Seen {
  var cC = vec3f(0.0);
  var cT = 1.0;
  var cH = 0.0;
  let up = max(rd.y, 0.03);
  let cu = air.cumulus;
  if (rd.y <= 0.0 || cu <= 0.02) { return Seen(cC, cT, cH); }
  let churn = clamp(air.wind * 0.9, 0.0, 1.0);
  let ldir = sunSide(sun);
  let solid = step_(0.02, 0.30, cu);
  let ramp = (0.08 + 0.14 * (1.0 - up) + 0.14) * 0.6;
  // a slab: its base, and the climb above it
  let slab = slabToward(rd, up);
  let cuK = slab.climb;
  let cuv = slab.base;
  let tuv = slab.high;
  var broad: Broad;
  if (broadWidth(rd, up) >= BROAD_PIXELS) {
    let size = vec2f(textureDimensions(broad0));
    let at = clamp(pixel / f32(EVERY), vec2f(0.5), size - 0.5) / size;   // (the sampler repeats)
    broad = Broad(textureSampleLevel(broad0, smoothly, at, 0.0), textureSampleLevel(broad1, smoothly, at, 0.0),
      textureSampleLevel(broad2, smoothly, at, 0.0), textureSampleLevel(broad3, smoothly, at, 0.0));
  } else {
    broad = broadAt(rd, up, slab, ldir, 0.0);
  }
  let edge = broad.low.w;
  let lumps = broad.lumps;
  let detail = broad.detail;
  let below = cuField(cuv, Plane(broad.low.xy, broad.low.z, lumps.x, detail.xx, 0.0, 0.0, 0.0), ldir, edge,
    edge - CU_M - 0.01, false);
  let over = cuField(tuv, Plane(broad.high.xy, broad.high.z, lumps.y, detail.yz, broad.high.w, lumps.z, detail.w), ldir, edge,
    edge - CU_SOFT - 0.05, true);
  let low = max(below.d.x, edge - CU_M);
  let tl = over.d;
  let h0 = low - edge;
  var hmax = h0;
  // its lump a third of the way up, two thirds, and at the top
  let lm = lumps.w;
  let lt = lumps.y;
  let climb = vec3f(lm, cuLump(mix(below.q, over.q, 2.0 / 3.0)), lt);
  for (var k = 0; k < 3; k++) {
    let u = f32(k + 1) / 3.0;
    hmax = max(hmax, mix(mix(below.d.w, tl.w, u), climb[k], CU_ENV) - edge - CU_W * u * u);
  }
  if (hmax <= -CU_FR - 0.05) { return Seen(cC, cT, cH); }
  let l = litBy(rd, sun);
  let uHit = clamp(-h0 / max(hmax - h0, 0.02), 0.0, 1.0);
  let sunAng = acos(clamp(dot(rd, sun), -1.0, 1.0));
  // with the sun behind it a cloud is dark within and bright at its rim
  let dayW = step_(0.30, 0.50, sun.y);
  let gate = step_(-0.05, 0.03, sun.y) * (1.0 - step_(0.55, 0.95, air.cover));
  let away = apart(rd, sun, mix(0.5, 1.0, step_(0.15, 0.60, sun.y)));
  let reach = mix(CU_BACK, CU_BACK_DAY, dayW);
  let back = (1.0 - step_(0.30, reach, away)) * gate;
  let backD = (1.0 - step_(0.70, reach, away)) * gate;
  var shade = vec3f(0.0);
  var rim = vec3f(0.0);
  if (back > 0.0) {
    shade = mix(l.shade, l.ambient + l.glow, 0.40) + l.moon * 0.3;
    rim = mix(l.cloudSun, vec3f(1.0, 0.86, 0.58), 0.35 * l.sunset) * (1.45 + 0.6 * exp(-sunAng * 5.0));
  }
  var den = step_(-CU_SOFT - 0.01, ramp - CU_SOFT, hmax);
  if (den < 0.97 && l.gloom < 1.0) {
    let fp = mix(cuv, tuv, 1.0 / 3.0);
    let bend = fine(vec2f(fp.x * 1.05, fp.y * 1.25 - air.change * 0.014) + vec2f(23.1, 88.3)) - 0.5;
    let fray = step_(-0.08, 0.22, bend);
    if (fray > 0.0) {
      let falls = cuLump(mix(below.q, over.q, 1.0 / 3.0) - vec2f(0.40, 0.06)) - lm;
      let env = step_(-CU_FR, 0.02, hmax + CU_FTAIL * max(falls, 0.0));
      if (env > 0.14) {
        let fb = cuFibre(fp, planeFoot(rd, up, CU_ALT * (1.0 + cuK / 3.0)), bend, env < 0.7);
        let rp = 0.70 * (1.0 - step_(0.25, 0.70, env));
        let tex = fb.x * mix(1.0, 0.72 + 0.56 * fb.z, rp);
        let hold = fb.y * fray * mix(0.55, 1.0, step_(-0.20, 0.12, falls));
        let thin = max(0.97 - den, 0.0) * (1.0 - step_(0.0, 0.16, hmax));
        let lo = 0.56 - 0.50 * env;
        let veil = max(env * sqrt(env) - 0.05, 0.0) * (0.18 + 0.82 * step_(lo, lo + 0.48, tex))
          * CU_FV * mix(0.8, 1.2, back) * hold * (1.0 - l.gloom);
        den = 1.0 - (1.0 - den * mix(1.0, 0.12 + 0.88 * step_(0.08, 0.92, tex), thin * hold)) * (1.0 - veil);
      }
    }
  }
  // the air between: the far ones go into the sky they stand before
  let hazy = 1.0 - exp(-(0.35 + 0.40 * air.haze) * 0.05 / up);
  let faded = step_(0.03, 0.12, rd.y);
  if (den > 0.0) {
    let az = dot(normalize(rd.xz + vec2f(1e-5)), ldir);
    let side = (1.0 - step_(0.35, 0.85, sun.y)) * (1.0 - step_(0.15, 0.65, rd.y));
    let undW = dayW * gate;
    let undF = step_(-0.02 - 0.13 * undW, 0.04 + 0.10 * undW, h0);
    let thick = step_(0.0, 0.40, hmax);
    let tau = (14.0 * max(hmax + CU_SOFT, 0.0) + 0.2) * (1.0 + (tl.z - 0.47) * 1.6 * thick);
    let hg = 0.64 / pow(1.36 - 1.2 * cos(sunAng), 1.5);
    let forward = tau * exp(-tau) * hg * gate * (1.0 - l.gloom);
    let deep = 1.0 - exp(-tau / 2.6);
    let opq = step_(0.25, 0.85, den);
    let shadeF = (1.0 - step_(0.12, 0.55, uHit)) * mix(0.20, 0.90, thick) * opq
      * (1.0 - 0.6 * max(-az, 0.0) * step_(0.05, 0.25, sun.y));
    let crease = (1.0 - step_(0.30, 0.50, tl.z)) * step_(0.4, 0.8, uHit) * thick;
    let there = step_(edge - CU_SOFT - 0.05, edge - CU_SOFT + 0.02, tl.x);
    let steep = clamp(tl.y * 3.0, -1.0, 1.0);
    var wlit = (tl.y + steep * 1.6 * (1.0 - az * az) * side * 0.5) * there - az * 0.30 * side + 0.30 - crease * 0.45;
    wlit = mix(wlit, -0.35, shadeF);
    let thickB = step_(0.10, 0.55, h0) * mix(0.50, 0.90, step_(0.35, 0.75, cu));
    let under = step_(0.30, 0.02, sun.y);
    let blit = mix(0.30, mix(-0.35, 0.45, under), opq);
    let bsh = mix(0.15, 1.0, thickB) * (1.0 - 0.8 * under) * opq;
    var c = cloudColor(l, den, mix(wlit, blit, undF), mix(shadeF * 0.95 + thick * 0.12 + crease * 0.25, bsh, undF));
    if (back > 0.0) {
      var dA = 0.0;
      var dB = 0.0;
      if (dayW * backD > 0.0) {
        let near = step_(0.10, 0.40, up);
        let form = over.form * there;
        let lowly = step_(-0.6, 0.1, lm - lt + form * 0.25);
        let foot = lowly * step_(-0.02, 0.50, hmax + form * 0.06);
        let crest = 0.83 + 0.45 * max(form, form * mix(0.5, 1.0, lowly)) - 0.14 * thick;
        let bottom = mix(0.42, 0.08, step_(0.45, 1.1, lm));
        let T = clamp(mix(crest, bottom, foot * mix(0.55, 1.0, near)), 0.0, 1.0);
        let M = mix(0.86, 1.0, T) * deep;
        dA = 0.62 * (1.0 - deep) + 0.60 * T * M;
        dB = mix(mix(1.0, 0.70, near), 0.52, T) * M;
      }
      let dark = mix(rim * 0.62, shade * mix(1.05, 0.88, thick), deep);
      c = mix(c, mix(dark, rim * dA + shade * dB, dayW), mix(back * back * mix(0.7, 1.0, deep), backD, dayW));
    }
    c += mix(l.cloudSun, rim, back * 0.5) * forward * 0.22 * max(l.day, l.sunset);
    let a = den * solid * faded * 0.97;
    cC = c * (1.0 - hazy) * a;
    cH = hazy * a;
    cT = 1.0 - a;
  }
  let shed = step_(edge - CU_M, edge - 0.07, low) * (1.0 - step_(edge - 0.01, edge + 0.08, low));
  if (shed > 0.0) {
    let fedge = 0.80 - cu * 0.20;
    let fl = cloudField(cuv * 2.4 + 51.7, churn * 1.2, ldir, fedge - CU_SOFT, ramp, fedge - CU_SOFT - 0.01);
    let a = fl.x * shed * solid * faded * 0.9;
    if (a > 0.0) {
      var c = cloudColor(l, fl.x, fl.y * 0.6 + 0.2, step_(fedge, fedge + 0.35, fl.z) * 0.4);
      if (back > 0.0) { c = mix(c, rim * mix(1.0, 0.85, fl.x), back); }
      cC = mix(cC, c * (1.0 - hazy), a);
      cH = mix(cH, hazy, a);
      cT *= 1.0 - a;
    }
  }
  return Seen(cC, cT, cH);
}
@vertex fn clouds_vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  let xy = array(vec2f(-1, -1), vec2f(3, -1), vec2f(-1, 3));
  return vec4f(xy[i], 0, 1);
}
fn linear(c: vec3f) -> vec3f {
  return select(pow((c + 0.055) / 1.055, vec3f(2.4)), c / 12.92, c < vec3f(0.04045));
}
fn encoded(c: vec3f) -> vec3f {
  return select(1.055 * pow(c, vec3f(1.0 / 2.4)) - 0.055, c * 12.92, c < vec3f(0.0031308));
}
// the brightest whites eased, as Landfall's sky ends (tonemap: a knee at 0.8, the screen's white over it)
fn eased(c: vec3f) -> vec3f {
  let l = linear(max(c, vec3f(0.0)));
  let high = max(l - 0.8, vec3f(0.0));
  return encoded(min(l, vec3f(0.8)) + 0.2 * high / (0.2 + high));
}
// how much brighter than the screen's white the sun's disc is (pass/sun.glsl): what lets it burn through a thin cloud
fn blaze(rd: vec3f, sun: vec3f) -> f32 {
  let angle = acos(clamp(dot(rd, sun), -1.0, 1.0));
  let clear = clamp(1.0 - air.cover * 0.75 - air.wind * 0.7 * 0.95, 0.0, 1.0);
  let disc = 12.0 * clear * clamp(exp(-angle * angle * sunFalloff() / (sunDisc() * sunDisc())) * 2.2, 0.0, 1.0);
  return max(encoded(vec3f(disc)).x - 1.0, 0.0);
}
@fragment fn clouds_fs(@builtin(position) pixel: vec4f) -> @location(0) vec4f {
  let way = rayOf(pixel.xy);
  // (a discard alone does not end the work: the pixel goes on to its return and is thrown away there)
  if (textureLoad(hits, vec2i(pixel.xy), 0).x != 0.0 || way.y <= 0.0) { discard; return vec4f(0.0); }
  let seen = cloudsToward(way, sunWay(), pixel.xy);
  let covered = 1.0 - seen.through;
  if (covered < 0.002) { discard; return vec4f(0.0); }
  let own = eased((seen.colour + shown(skyAt(way)) * seen.hazed) / covered) * covered;
  return vec4f(own + blaze(way, sunWay()) * seen.through, seen.through);
}`
);

// src/landfall/sky/sky/clouds.ts
var CLOUD_GENERA = {
  cirrus: { label: "Cirrus", alias: "Mare's tail", abbr: "Ci", level: "high", form: "filament", opacity: 0.15 },
  cirrostratus: { label: "Cirrostratus", alias: "Veil cloud", abbr: "Cs", level: "high", form: "stratiform", opacity: 0.45 },
  cirrocumulus: { label: "Cirrocumulus", alias: "Mackerel sky", abbr: "Cc", level: "high", form: "granular", opacity: 0.25 },
  altostratus: { label: "Altostratus", alias: "Grey veil", abbr: "As", level: "mid", form: "stratiform", opacity: 0.9 },
  altocumulus: { label: "Altocumulus", alias: "Sheep cloud", abbr: "Ac", level: "mid", form: "granular", opacity: 0.45 },
  nimbostratus: { label: "Nimbostratus", alias: "Rain cloud", abbr: "Ns", level: "mid", form: "stratiform", opacity: 1 },
  stratus: { label: "Stratus", alias: "Fog cloud", abbr: "St", level: "low", form: "stratiform", opacity: 0.95 },
  stratocumulus: { label: "Stratocumulus", alias: "Roll cloud", abbr: "Sc", level: "low", form: "granular", opacity: 0.75 },
  cumulus: { label: "Cumulus", alias: "Cotton cloud", abbr: "Cu", level: "low", form: "convective", opacity: 0.4 },
  cumulonimbus: { label: "Cumulonimbus", alias: "Thunderhead", abbr: "Cb", level: "low", form: "convective", opacity: 0.28 }
};
var CLOUD_GENERA_IDS = Object.keys(CLOUD_GENERA);
var clamp013 = (v) => v < 0 ? 0 : v > 1 ? 1 : v;
function ramp(x, a, b) {
  const t = clamp013((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}
var DEFAULT_CB_DISTANCE = 0.65;
var DEFAULT_CB_SOFTNESS = 0.6;
function defaultCloudFeatures(cumulonimbus) {
  const cb = clamp013(cumulonimbus);
  return {
    anvil: ramp(cb, 0.68, 1),
    velum: ramp(cb, 0.22, 0.5) * (1 - ramp(cb, 0.68, 0.95)),
    // (nothing to do with the tower: wave clouds are the air's, and asked for)
    lenticular: 0,
    // how developed a storm is says nothing of where it stands
    distance: DEFAULT_CB_DISTANCE,
    softness: DEFAULT_CB_SOFTNESS
  };
}
var NO_CLOUDS = {
  cirrus: 0,
  cirrostratus: 0,
  cirrocumulus: 0,
  altostratus: 0,
  altocumulus: 0,
  nimbostratus: 0,
  stratus: 0,
  stratocumulus: 0,
  cumulus: 0,
  cumulonimbus: 0
};
function resolveClouds(input) {
  if (input == null) return { ...NO_CLOUDS };
  if (typeof input === "string") return { ...NO_CLOUDS, [input]: 1 };
  if (Array.isArray(input)) {
    const mix22 = { ...NO_CLOUDS };
    for (const g of input) mix22[g] = 1;
    return mix22;
  }
  const mix4 = { ...NO_CLOUDS };
  for (const g of CLOUD_GENERA_IDS) mix4[g] = clamp013(input[g] ?? 0);
  return mix4;
}
var ALOFT_GONE = 0.02;
var CUMULUS_SHOWS = 0.025;
function defaultCloudMix(cover, precipitation, convection, haze) {
  const c = clamp013(cover);
  const wet = clamp013(precipitation);
  const dry = 1 - wet;
  const aloft = 1 - ramp(c, 0.45, 0.85);
  const visibleAloft = aloft < ALOFT_GONE ? 0 : aloft;
  const stillLumpy = 1 - ramp(c, 0.5, 0.85);
  const cumulus = ramp(c, 0.02, 0.1) * Math.min(1, 0.22 + c * 0.95) * stillLumpy * dry;
  return {
    cirrus: ramp(c, 0.02, 0.45) * 0.7 * visibleAloft,
    cirrostratus: ramp(c, 0.1, 0.45) * 0.45 * visibleAloft,
    cirrocumulus: ramp(c, 0.14, 0.4) * 0.35 * visibleAloft * dry,
    altostratus: ramp(c, 0.55, 0.9) * 0.85 * dry,
    altocumulus: ramp(c, 0.22, 0.55) * 0.7 * (1 - ramp(c, 0.7, 0.95)) * dry,
    nimbostratus: wet * ramp(c, 0.5, 0.85),
    stratus: ramp(c, 0.5, 0.9) * haze * 0.9,
    stratocumulus: ramp(c, 0.3, 0.75) * 0.85 * (1 - wet * 0.7),
    cumulus: cumulus < CUMULUS_SHOWS ? 0 : cumulus,
    // Cap convection by cloud cover. Cumulonimbus is itself a cloud, so a
    // towering cumulonimbus in a sky reported as zero cloud cover is a
    // contradiction.
    cumulonimbus: clamp013(convection) * ramp(c, 0.02, 0.25)
  };
}
function aggregateCover(mix4) {
  let clear = 1;
  for (const g of CLOUD_GENERA_IDS) clear *= 1 - mix4[g] * CLOUD_GENERA[g].opacity;
  return clamp013(1 - clear);
}

// src/landfall/sky/sky/weather.ts
var WEATHER_PRESETS = {
  clear: { label: "Clear", cloudCover: 0, windSpeed: 2, visibility: 45 },
  fair: { label: "Fair", cloudCover: 0.22, windSpeed: 3, visibility: 35 },
  summer: { label: "Summer sky", cloudCover: 0.38, windSpeed: 3, visibility: 25, convection: 0.7 },
  dappled: { label: "Dappled", clouds: { altocumulus: 1, altostratus: 0.2 }, features: { lenticular: 0.8 }, windSpeed: 4, visibility: 25 },
  overcast: { label: "Overcast", cloudCover: 0.82, windSpeed: 5, visibility: 15 },
  fog: { label: "Fog", cloudCover: 0.75, windSpeed: 1, visibility: 0.6 },
  rain: { label: "Rain", cloudCover: 0.95, windSpeed: 7, visibility: 8, precipitation: 8, thunder: 0.08 },
  thunderstorm: { label: "Thunderstorm", cloudCover: 0.97, windSpeed: 12, visibility: 5, precipitation: 25, thunder: 1, convection: 0.5 },
  snow: { label: "Snow", cloudCover: 0.9, windSpeed: 3, visibility: 4, precipitation: 3, precipitationType: "snow" },
  typhoon: { label: "Typhoon", cloudCover: 1, windSpeed: 30, visibility: 6, precipitation: 40, thunder: 0.5 }
};
var clamp016 = (v) => v < 0 ? 0 : v > 1 ? 1 : v;
function precipCurve(mmPerHour) {
  return clamp016(Math.pow(clamp016(mmPerHour / 30), 0.55));
}
function windCurve(mps) {
  return clamp016(Math.pow(clamp016(mps / 33), 0.8));
}
function snowCurve(mmPerHour) {
  return clamp016(Math.pow(clamp016(mmPerHour / 5), 0.6));
}
function hazeCurve(km) {
  const beta = km === "infinity" ? 0 : 3.912 / km;
  return clamp016(Math.pow(1 - Math.exp(-5 * beta), 2.6));
}
function resolveWeather(input) {
  const w = typeof input === "string" ? WEATHER_PRESETS[input] ?? WEATHER_PRESETS.clear : input ?? {};
  const mm = w.precipitation ?? 0;
  const isSnow = w.precipitationType === "snow";
  const rain = isSnow ? 0 : precipCurve(mm);
  const snow = isSnow ? snowCurve(mm) : 0;
  const haze = hazeCurve(w.visibility ?? "infinity");
  const convection = clamp016(w.convection ?? 0);
  let clouds;
  let cloudCover;
  if (w.clouds != null) {
    clouds = resolveClouds(w.clouds);
    cloudCover = aggregateCover(clouds);
  } else {
    cloudCover = clamp016(w.cloudCover ?? 0);
    clouds = defaultCloudMix(cloudCover, Math.max(rain, snow), convection, haze);
  }
  const auto = defaultCloudFeatures(clouds.cumulonimbus);
  return {
    clouds,
    features: {
      anvil: clamp016(w.features?.anvil ?? auto.anvil),
      velum: clamp016(w.features?.velum ?? auto.velum),
      lenticular: clamp016(w.features?.lenticular ?? auto.lenticular),
      distance: clamp016(w.features?.distance ?? auto.distance),
      softness: clamp016(w.features?.softness ?? auto.softness)
    },
    cloudCover,
    rain,
    snow,
    wind: windCurve(w.windSpeed ?? 0),
    thunder: clamp016(w.thunder ?? 0),
    haze,
    icePlates: clamp016(w.icePlates ?? 0)
  };
}

// src/arising/sky-amounts.ts
function amountsOf({ cumulus, windSpeed, visibility }) {
  const { clouds, cloudCover, wind, haze } = resolveWeather({ clouds: { cumulus }, windSpeed, visibility });
  return { cumulus: clouds.cumulus, cover: cloudCover, wind, haze };
}

// src/arising/clouds.js
var BROAD = "rgba16float";
var BROADLY = ["base", "climb", "lumps", "detail"];
var DRIFT = [41.7, 6e-3, 0.22];
var CHANGE = [7.3, 0.07, 0.09];
var HOUR = [0.25, 0.06];
var SIDE3 = 6e4;
var POINT = 256;
var DISC = 128;
var SLIDE = 1500 / (0.95 * 2.5 / 2) / 2;
async function createShade({ device, shade, stats, pictureValues }, { own: own2, bindings }) {
  const gpu = allocator(device, stats);
  const { FRAGMENT } = GPUShaderStage;
  const { TEXTURE_BINDING, RENDER_ATTACHMENT } = GPUTextureUsage;
  const [making, falling] = await Promise.all([
    compileWGSL(device, "Arising clouds' light", CLOUD_SHADE),
    compileWGSL(device, "Arising clouds' shadows", shade.code + CLOUD_FALL)
  ]);
  const read = device.createBindGroupLayout({
    label: "Arising clouds' light",
    entries: [
      { binding: 0, visibility: FRAGMENT, buffer: {} },
      { binding: 1, visibility: FRAGMENT, texture: {} },
      { binding: 2, visibility: FRAGMENT, sampler: {} }
    ]
  });
  const pipeline = (module, entryPoint, bindGroupLayouts, target) => device.createRenderPipelineAsync({
    label: `Arising clouds, ${entryPoint}`,
    layout: device.createPipelineLayout({ bindGroupLayouts }),
    vertex: { module, entryPoint: "whole" },
    fragment: { module, entryPoint, targets: [target] }
  });
  const light = { format: (
    /** @type {const} */
    "r8unorm"
  ) };
  const empty = device.createBindGroupLayout({ entries: [] });
  const [toPoint, toDisc, fall] = await Promise.all([
    pipeline(making, "point_fs", [empty, own2, read], light),
    pipeline(making, "disc_fs", [empty, own2, read], light),
    pipeline(falling, "fall_fs", [shade.layout, read], shade.over.target)
  ]);
  stats.pipelineBuilds += 3;
  const picture = (label, side) => gpu.texture({ label, size: [side, side], ...light, usage: TEXTURE_BINDING | RENDER_ATTACHMENT });
  const point = picture("Arising clouds' light", POINT);
  const disc = picture("Arising clouds' light, of the whole sun", DISC);
  const blank = picture("Arising no clouds", 1);
  const values = new Float32Array(12);
  const uniform = gpu.buffer({
    label: "Arising clouds' light",
    size: values.byteLength,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
  });
  const clamped = device.createSampler({ minFilter: "linear", magFilter: "linear" });
  const reading = (texture) => device.createBindGroup({
    layout: read,
    entries: [{ buffer: uniform }, texture.createView(), clamped].map((resource, binding) => ({ binding, resource }))
  });
  const [fromBlank, fromPoint, fromDisc] = [blank, point, disc].map(reading);
  const [pointView, discView] = [point, disc].map((texture) => texture.createView());
  let key = "";
  let madeAt = 0;
  return {
    /** `drift` and `change`: how far the clouds have gone, and how far their shapes have turned; then how much cloud there is */
    encode(encoder, drift, change2, { cumulus, cover }) {
      const now = pictureValues();
      const [x, y, z] = now.subarray(20, 23);
      const falloff = now[23];
      const strength = smooth(0.03, 0.1, y);
      const wanted = [Math.round(drift / 0.04), Math.round(change2 / 0.03), Math.round(cumulus * 250), x, y, z].join(
        " "
      );
      const stale = strength > 0 && wanted !== key;
      if (stale) {
        key = wanted;
        madeAt = drift;
      }
      const by = (drift - madeAt) * SLIDE;
      const sin = Math.max(y, 0.05);
      const level = Math.max(Math.hypot(x, z), 1e-4);
      const wide = 1.5 * Math.sqrt(Math.log(2.2) / falloff) * 1500 / sin / SIDE3;
      const [east, north] = [x / level * wide, z / level * wide];
      values.set([x, y, z, strength, east / sin, north / sin, -north, east, -by, -0.15 * by, 1 - cover, 0]);
      device.queue.writeBuffer(uniform, 0, values);
      stats.uploadedBytes += values.byteLength;
      const draw = (label, into, pipe, groups, loadOp) => {
        const pass2 = encoder.beginRenderPass({
          label,
          colorAttachments: [{ view: into, loadOp, storeOp: "store" }]
        });
        pass2.setPipeline(pipe);
        for (const [i, group] of groups) pass2.setBindGroup(i, group);
        pass2.draw(3);
        pass2.end();
      };
      if (stale) {
        draw(
          "Arising clouds' light",
          pointView,
          toPoint,
          [
            [1, bindings],
            [2, fromBlank]
          ],
          "clear"
        );
        draw(
          "Arising clouds' light, of the whole sun",
          discView,
          toDisc,
          [
            [1, bindings],
            [2, fromPoint]
          ],
          "clear"
        );
        stats.cloudShades = (stats.cloudShades ?? 0) + 1;
      }
      draw(
        "Arising clouds' shadows",
        shade.over.view,
        fall,
        [
          [0, shade.group],
          [1, fromDisc]
        ],
        "load"
      );
    },
    destroy() {
      for (const held of [point, disc, blank, uniform]) gpu.free(held);
    }
  };
}
async function createClouds(context, { state, still }) {
  const weather = () => amountsOf(state());
  const { device, code, layout, group, formats: formats2, depth, stats, pictureValues, hits } = context;
  const gpu = allocator(device, stats);
  const { FRAGMENT } = GPUShaderStage;
  const own2 = device.createBindGroupLayout({
    label: "Arising clouds",
    entries: [
      { binding: 0, visibility: FRAGMENT, buffer: {} },
      { binding: 1, visibility: FRAGMENT, texture: {} },
      { binding: 2, visibility: FRAGMENT, sampler: {} }
    ]
  });
  const hitsLayout = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: FRAGMENT, texture: { sampleType: "unfilterable-float" } },
      ...BROADLY.map((_, i) => ({ binding: i + 1, visibility: FRAGMENT, texture: {} }))
    ]
  });
  const landLayout = device.createBindGroupLayout({
    entries: [{ binding: 0, visibility: FRAGMENT, texture: { sampleType: "unfilterable-float" } }]
  });
  const module = await compileWGSL(device, "Arising clouds", code + CLOUDS);
  const over = { srcFactor: "one", dstFactor: "src-alpha" };
  const keep = { srcFactor: "zero", dstFactor: "one" };
  const values = new Float32Array(8);
  const uniform = gpu.buffer({
    label: "Arising clouds",
    size: values.byteLength,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
  });
  const bindings = device.createBindGroup({
    layout: own2,
    entries: [
      { binding: 0, resource: { buffer: uniform } },
      { binding: 1, resource: context.lattice.view },
      { binding: 2, resource: context.lattice.filter }
    ]
  });
  const building = Promise.all(
    formats2.map(async (format) => {
      const pipeline = await device.createRenderPipelineAsync({
        label: `Arising clouds ${format}`,
        layout: device.createPipelineLayout({ bindGroupLayouts: [layout, own2, hitsLayout] }),
        vertex: { module, entryPoint: "clouds_vs" },
        fragment: { module, entryPoint: "clouds_fs", targets: [{ format, blend: { color: over, alpha: keep } }] },
        depthStencil: depth.behind
      });
      return (
        /** @type {const} */
        [format, pipeline]
      );
    })
  );
  const broadening = device.createRenderPipelineAsync({
    label: "Arising clouds' broad shape",
    layout: device.createPipelineLayout({ bindGroupLayouts: [layout, own2, landLayout] }),
    vertex: { module, entryPoint: "clouds_vs" },
    fragment: { module, entryPoint: "broad_fs", targets: BROADLY.map(() => ({ format: BROAD })) }
  });
  const [built, broadly, shades] = await Promise.all([building, broadening, createShade(context, { own: own2, bindings })]);
  const pipelines = new Map(built);
  stats.pipelineBuilds += pipelines.size + 1;
  let hitsGroup, landGroup, hitsView;
  let broad = [];
  function fitBroad() {
    const size = [pictureValues()[12], pictureValues()[13]].map((half2) => Math.ceil(2 * half2 / EVERY2));
    if (broad.length && broad[0].width === size[0] && broad[0].height === size[1]) return;
    for (const old of broad) gpu.free(old);
    const usage = GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT;
    broad = BROADLY.map(
      (what) => gpu.texture({ label: `Arising clouds' ${what}, broadly`, format: BROAD, size, usage })
    );
    hitsView = void 0;
  }
  function fitHits() {
    const now = hits();
    if (now && now !== hitsView) {
      hitsView = now;
      const views2 = [now, ...broad.map((made) => made.createView())];
      hitsGroup = device.createBindGroup({
        layout: hitsLayout,
        entries: views2.map((resource, binding) => ({ binding, resource }))
      });
      landGroup = device.createBindGroup({ layout: landLayout, entries: [{ binding: 0, resource: now }] });
    }
    return Boolean(now);
  }
  let time = 0;
  let hour = state().hour;
  const gone = { drift: DRIFT[0], change: CHANGE[0] };
  let sky = weather();
  let written = "";
  return {
    name: "clouds",
    moving: () => !still() && weather().cumulus > 0,
    prepare(encoder) {
      const now = clockIn(pictureValues());
      const before2 = sky;
      sky = weather();
      const { cumulus, cover, wind, haze } = sky;
      gone.drift += (DRIFT[1] + DRIFT[2] * wind) * (now - time);
      gone.change += (CHANGE[1] + CHANGE[2] * wind) * (now - time);
      time = now;
      const passed = ((state().hour - hour + 12) % 24 + 24) % 24 - 12;
      gone.drift += HOUR[0] * passed;
      gone.change += HOUR[1] * passed;
      hour = state().hour;
      const next = [gone.drift, gone.change, wind, cover, cumulus, haze];
      if (next.join() !== written) {
        written = next.join();
        values.set(next);
        device.queue.writeBuffer(uniform, 0, values);
        stats.uploadedBytes += values.byteLength;
      }
      if (cumulus > 0 || before2.cumulus > 0) shades.encode(encoder, gone.drift, gone.change, sky);
      if (cumulus <= 0) return;
      fitBroad();
      if (!fitHits()) return;
      const pass2 = encoder.beginRenderPass({
        label: "Arising clouds' broad shape",
        colorAttachments: broad.map((made) => ({ view: made.createView(), loadOp: "clear", storeOp: "store" }))
      });
      pass2.setPipeline(broadly);
      pass2.setBindGroup(0, group);
      pass2.setBindGroup(1, bindings);
      pass2.setBindGroup(2, landGroup);
      pass2.draw(3);
      pass2.end();
    },
    surface(pass2, format) {
      if (sky.cumulus <= 0 || !fitHits()) return;
      pass2.setPipeline(pipelines.get(format));
      pass2.setBindGroup(0, group);
      pass2.setBindGroup(1, bindings);
      pass2.setBindGroup(2, hitsGroup);
      pass2.draw(3);
    },
    destroy() {
      shades.destroy();
      for (const made of broad) gpu.free(made);
      gpu.free(uniform);
    }
  };
}

// src/arising/falling.js
var LEAVES = 120;
var REACH = 90;
var BOXES = [7, 22, 70];
var FLAKES = 2600;
var TREE = 16;
var SINKS = 1.05;
var shedding = (leaf, turned) => turned * Math.min(1, 0.22 * leaf + 4 * leaf * (1 - leaf));
var FALLING = (
  /* wgsl */
  `
struct Falls { gone: vec3f, snow: f32, leaves: f32, seed: u32, drift: vec2f }
struct Tree { foot: vec3f, height: f32, wide: f32, base: f32, falls: f32, number: u32, autumn: array<vec4f, 2> }
@group(1) @binding(0) var<uniform> falls: Falls;
@group(1) @binding(1) var<storage, read> trees: array<Tree>;
struct Fallen {
  @builtin(position) clip: vec4f,
  @location(0) at: vec2f,
  @location(1) @interpolate(flat) colour: vec4f,
}
const NOWHERE = vec4f(2.0, 2.0, 2.0, 1.0);
fn cornerOf(vertex: u32) -> vec2f { return vec2f(f32(vertex & 1u), f32(vertex >> 1u)) * 2.0 - 1.0; }
/** the sky's light and the sun's, on a thing too small to have a side (airborne.js) */
fn about() -> vec3f {
  let toward = normalize(lightWay().xz + vec2f(1e-5, 0.0));
  return min(fill_evaluate(vec3f(toward.x, 1.0, toward.y)), fill_evaluate(vec3f(-toward.x, 1.0, -toward.y)));
}

@vertex fn leaf_vs(@builtin(vertex_index) vertex: u32, @builtin(instance_index) index: u32) -> Fallen {
  var out: Fallen;
  out.clip = NOWHERE;
  let tree = trees[index / ${LEAVES}u];
  let which = i32(index % ${LEAVES}u);
  let salt = streamSalt(falls.seed ^ tree.number, 71u);
  let own = rand4(salt, vec3i(which, 0, 0));
  if own.x > falls.leaves * tree.falls { return out; }
  // it lets go somewhere in the crown, the more of them from its edge, and comes down at its own pace
  let sinks = mix(0.65, 1.15, own.y);
  let lasts = tree.height / sinks;
  let turns = clock() / lasts + own.z;
  let life = fract(turns);
  let r = rand4(salt, vec3i(which, 1 + i32(floor(turns)) % 4096, 1));
  let seconds = life * lasts;
  let high = mix(tree.base, tree.height * 0.94, r.x);
  let out_ = sqrt(r.y) * 0.5 * tree.wide * (1.0 - 0.6 * smoothstep(0.4, 1.0, r.x));
  let round = 6.2831853 * r.z;
  // from side to side as it falls, slowing at the end of each swing
  let beat = seconds * mix(1.5, 2.4, r.w) + 6.28 * own.w;
  let swing = vec3f(cos(round * 3.0), 0.0, sin(round * 3.0)) * 0.30 * sin(beat);
  var p = tree.foot + vec3f(out_ * cos(round), high - sinks * seconds + 0.08 * cos(2.0 * beat), out_ * sin(round));
  // (the mean wind carries it, and a gust only stirs it: a gust times its age would throw it about)
  let blown = windAt(p, 0.5);
  p += swing + vec3f(falls.drift.x, 0.0, falls.drift.y) * seconds + vec3f(blown.x, 0.0, blown.z) * 0.07;
  if p.y < tree.foot.y - 1.0 { return out; }
  let far = length(p);
  let small = mix(0.036, 0.056, own.w);
  let half_ = max(small, 0.8 * pixelSize() * far);
  // it tilts with its swing, and turns
  let tilt = 0.9 * cos(beat) + 0.25;
  let spin = beat * 0.6 + round;
  let along = vec3f(cos(spin) * cos(tilt), sin(tilt), sin(spin) * cos(tilt));
  let across = normalize(cross(along, vec3f(0.12, 1.0, 0.07)));
  let corner = cornerOf(vertex);
  let to = p + (along * corner.x + across * corner.y * 0.62) * half_;
  out.clip = clipOf(to);
  out.at = corner;
  let n = normalize(cross(along, across));
  // (of all its kind's autumn: where in it this one tree is, only the plants' own table knows)
  let turned_ = mix(tree.autumn[0].rgb, tree.autumn[1].rgb, own.z) * (0.7 + 0.5 * own.w);
  let facing = abs(dot(n, lightWay()));
  let light = about() + direct_evaluate(vec3f(0.0)) * (0.25 + 0.5 * facing);
  let there = smoothstep(0.0, 0.02, life) * min(1.0, small * small / (half_ * half_) * 1.6);
  out.colour = vec4f(shown(weathered(turned_ * light, p)), there);
  return out;
}
@fragment fn leaf_fs(in: Fallen) -> @location(0) vec4f {
  // pointed at both ends, and darker along its rib
  let wide = 1.0 - in.at.x * in.at.x;
  let edge = fwidth(in.at.y) + 0.02;
  let there = in.colour.a * (1.0 - smoothstep(wide - edge, wide + edge, abs(in.at.y)));
  let rib = 1.0 - 0.25 * (1.0 - smoothstep(0.0, 0.16, abs(in.at.y)));
  return vec4f(in.colour.rgb * rib * there, there);
}

@vertex fn flake_vs(@builtin(vertex_index) vertex: u32, @builtin(instance_index) index: u32) -> Fallen {
  var out: Fallen;
  out.clip = NOWHERE;
  let box = array(${BOXES.map((b) => `${b}.0`).join(", ")})[index / ${FLAKES}u];
  let own = rand4(streamSalt(falls.seed, 72u), vec3i(i32(index), 0, 0));
  if own.w > falls.snow { return out; }
  let more = rand4(streamSalt(falls.seed, 73u), vec3i(i32(index), 0, 0));
  // (each a little faster or slower than the rest would tear the cube at its edge, so only its flutter is its own)
  var p = (fract(own.xyz + falls.gone / box) - 0.5) * box;
  let beat = clock() * mix(0.7, 1.7, more.x) + 6.28 * more.y;
  p += vec3f(sin(beat), 0.3 * cos(1.3 * beat), cos(0.8 * beat)) * 0.16;
  let far = length(p);
  // the cube's edge is never seen: its flakes go out toward it
  let edge = 1.0 - smoothstep(0.36, 0.49, max(max(abs(p.x), abs(p.y)), abs(p.z)) / box);
  let small = mix(0.0035, 0.0075, more.z);
  let least = 0.75 * pixelSize() * far;
  let half_ = max(small, least);
  let there = edge * smoothstep(0.5, 1.2, far) * min(1.0, 2.2 * small / half_);
  if there < 0.01 { return out; }
  let middle = clipOf(p);
  let corner = cornerOf(vertex);
  // (its size on the screen, whatever the lens)
  let across = 2.0 * half_ / (far * pixelSize());
  out.clip = vec4f(middle.xy + corner * across / view[3].xy, middle.zw);
  out.at = corner;
  let light = about() * 1.15 + direct_evaluate(vec3f(0.0)) * 0.3;
  out.colour = vec4f(shown(weathered(vec3f(0.92, 0.95, 1.0) * light, p)), 0.9 * there);
  return out;
}
@fragment fn flake_fs(in: Fallen) -> @location(0) vec4f {
  let there = in.colour.a * (1.0 - smoothstep(0.35, 1.0, length(in.at)));
  return vec4f(in.colour.rgb * there, there);
}`
);
async function createFalling(context, { things: { plants, looks }, state, still }) {
  const { seed } = bellstone_estuary_default.meadow;
  const { device, code, layout, group, formats: formats2, depth, stats, pictureValues } = context;
  const gpu = allocator(device, stats);
  const module = await compileWGSL(device, "Arising falling", code + NOISE + FALLING);
  const shed = plants.filter(
    ({ trunkWidth, look: look2, x, z }) => trunkWidth > 0 && looks[look2].leafFall > 0 && Math.hypot(x, z) < REACH
  );
  const rows = new Float32Array(TREE * Math.max(1, shed.length));
  const numbers = new Uint32Array(rows.buffer);
  const { UNIFORM, STORAGE, COPY_DST } = GPUBufferUsage;
  const trees = gpu.buffer({ label: "Arising trees that shed", size: rows.byteLength, usage: STORAGE | COPY_DST });
  const values = new Float32Array(8);
  const uniform = gpu.buffer({ label: "Arising falling", size: values.byteLength, usage: UNIFORM | COPY_DST });
  const own2 = device.createBindGroupLayout({
    label: "Arising falling",
    entries: [
      { binding: 0, visibility: GPUShaderStage.VERTEX, buffer: {} },
      { binding: 1, visibility: GPUShaderStage.VERTEX, buffer: { type: "read-only-storage" } }
    ]
  });
  const bound = device.createBindGroup({
    layout: own2,
    entries: [uniform, trees].map((buffer, binding) => ({ binding, resource: { buffer } }))
  });
  const over = (
    /** @type {const} */
    { srcFactor: "one", dstFactor: "one-minus-src-alpha" }
  );
  const pipelines = { leaf: /* @__PURE__ */ new Map(), flake: /* @__PURE__ */ new Map() };
  const building = formats2.flatMap(
    (format) => (
      /** @type {const} */
      ["leaf", "flake"].map(async (kind2) => {
        const pipeline = await device.createRenderPipelineAsync({
          label: `Arising falling ${kind2} ${format}`,
          layout: device.createPipelineLayout({ bindGroupLayouts: [layout, own2] }),
          vertex: { module, entryPoint: `${kind2}_vs` },
          fragment: {
            ...{ module, entryPoint: `${kind2}_fs` },
            targets: [{ format, blend: { color: over, alpha: over } }]
          },
          primitive: { topology: "triangle-strip" },
          depthStencil: depth.blended
        });
        pipelines[kind2].set(format, pipeline);
        stats.pipelineBuilds++;
      })
    )
  );
  await Promise.all(building);
  const gone = [0, 0, 0];
  let time = 0;
  let [snow, leaves] = [0, 0];
  return {
    name: "falling",
    /** whether anything falls now */
    moving: () => !still() && (snow > 0 || leaves > 0),
    prepare() {
      const now = pictureValues();
      const [lies, out, turned] = now.subarray(32, 35);
      const { cumulus, windSpeed, windFrom } = state();
      snow = lies * smooth(0.45, 0.8, cumulus);
      leaves = shed.length ? shedding(out, turned) : 0;
      const passed = clockIn(now) - time;
      time = clockIn(now);
      if (snow <= 0 && leaves <= 0) return;
      const toward4 = (windFrom + 180) * Math.PI / 180;
      const [east, north] = [Math.sin(toward4), Math.cos(toward4)];
      const speeds = [0.5 * windSpeed * east, -SINKS, 0.5 * windSpeed * north];
      const carried = 0.24 * windSpeed / (1 + 0.2 * windSpeed);
      const again = BOXES.reduce((a, b) => a * b);
      for (let i = 0; i < 3; i++) gone[i] = (gone[i] + speeds[i] * passed) % again;
      values.set([...gone, snow, leaves, 0, carried * east, carried * north]);
      new Uint32Array(values.buffer)[5] = seed;
      device.queue.writeBuffer(uniform, 0, values);
      stats.uploadedBytes += values.byteLength;
    },
    setLand(land) {
      for (const [i, { x, z, height, width: width2, crownBase, look: look2, number }] of shed.entries()) {
        const up = land.height(x, -z) - land.eye;
        const { leafFall, autumn, foliage } = looks[look2];
        const [from, to] = (autumn ?? foliage).color;
        rows.set([x, up, -z, height, width2, crownBase, leafFall, 0, ...from, 0, ...to], TREE * i);
        numbers[TREE * i + 7] = number;
      }
      device.queue.writeBuffer(trees, 0, rows);
    },
    blended(pass2, format) {
      if (snow <= 0 && leaves <= 0) return;
      pass2.setBindGroup(0, group);
      pass2.setBindGroup(1, bound);
      if (leaves > 0) {
        pass2.setPipeline(pipelines.leaf.get(format));
        pass2.draw(4, LEAVES * shed.length);
      }
      if (snow > 0) {
        pass2.setPipeline(pipelines.flake.get(format));
        pass2.draw(4, FLAKES * BOXES.length);
      }
    },
    destroy() {
      for (const held of [trees, uniform]) gpu.free(held);
    }
  };
}

// src/arising/look.js
var { day, night } = palettes.gilded;
var vec = (c) => `vec3f(${c.map((x) => (x / 255).toFixed(4)).join(", ")})`;
var LOOK = (
  /* wgsl */
  `
${LOOKS.map((one, i) => `const ${one.toUpperCase()} = ${i}.0;`).join("\n")}
@group(1) @binding(0) var picture: texture_2d<f32>;
@group(1) @binding(1) var ground: texture_2d<f32>;
@group(1) @binding(2) var<uniform> look: vec4f;   // which one, and how much it is night
@vertex fn look_vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  let xy = array(vec2f(-1, -1), vec2f(3, -1), vec2f(-1, 3));
  return vec4f(xy[i], 0.0, 1.0);
}
fn seen(p: vec2f) -> vec3f {
  let last = vec2f(textureDimensions(picture)) - 1.0;
  return textureLoad(picture, vec2i(clamp(p, vec2f(0.0), last)), 0).rgb;
}
fn lightOf(c: vec3f) -> f32 { return dot(c, vec3f(0.299, 0.587, 0.114)); }
/** how far off, as a share of what can be: near is told from far finely, far from farther coarsely */
fn deep(p: vec2f) -> f32 {
  let last = vec2f(textureDimensions(ground)) - 1.0;
  let d = abs(textureLoad(ground, vec2i(clamp(p, vec2f(0.0), last)), 0).x);
  return select(log(1.0 + d) / 10.0, 1.15, d == 0.0);
}
/** a brush line is here, 0 to 1: where a place is darker than what lies round it, and along the land's edges, but only
 * where the picture shows them (a tree may stand before one) */
fn edge(p: vec2f, w: f32) -> f32 {
  var near = 2.0 * lightOf(seen(p));
  var wide = 0.0;
  for (var i = 0; i < 8; i++) {
    let to = vec2f(cos(0.7854 * f32(i)), sin(0.7854 * f32(i)));
    near += 0.5 * lightOf(seen(p + to * w));
    let l = lightOf(seen(p + to * 2.6 * w));
    wide += l / 8.0;
  }
  near /= 6.0;
  let b = vec4f(deep(p + vec2f(w, 0.0)), deep(p - vec2f(w, 0.0)), deep(p + vec2f(0.0, w)), deep(p - vec2f(0.0, w)));
  let across = vec2f(b.x - b.y, b.z - b.w);
  var land = smoothstep(0.03, 0.12, length(across));
  if land > 0.0 {
    let to = normalize(across) * 2.5 * w;
    let by = vec2f(to.y, -to.x);
    var sides = vec2f(0.0);
    for (var i = -1; i < 2; i++) {
      sides += vec2f(lightOf(seen(p + to + by * f32(i))), lightOf(seen(p - to + by * f32(i)))) / 3.0;
    }
    land *= smoothstep(0.05, 0.18, abs(sides.x - sides.y) / (0.06 + max(sides.x, sides.y)));
  }
  return max(smoothstep(0.05, 0.30, (wide - near) / (0.10 + wide)), land);
}
/** how sharply the light changes here, 0 to 1: what shines in the glow */
fn change(p: vec2f, w: f32) -> f32 {
  let a = vec4f(lightOf(seen(p + vec2f(w, 0.0))), lightOf(seen(p - vec2f(w, 0.0))), lightOf(seen(p + vec2f(0.0, w))), lightOf(seen(p - vec2f(0.0, w))));
  return smoothstep(0.28, 0.9, length(vec2f(a.x - a.y, a.z - a.w)) / (0.12 + 0.25 * (a.x + a.y + a.z + a.w)));
}
/** as a broad brush would lay it: the evenest of the four corners round a place, so that shapes keep their edges */
fn wash(p: vec2f, w: f32) -> vec3f {
  var best = vec3f(0.0);
  var calm = 1e9;
  for (var c = 0; c < 4; c++) {
    let to = vec2f(f32(c & 1), f32(c >> 1)) * 2.0 - 1.0;
    var sum = vec3f(0.0);
    var square = 0.0;
    for (var i = 0; i < 9; i++) {
      let one = seen(p + to * vec2f(f32(i % 3), f32(i / 3)) * w);
      sum += one / 9.0;
      square += dot(one, one) / 9.0;
    }
    let varied = square - dot(sum, sum);
    if varied < calm { calm = varied; best = sum; }
  }
  return best;
}
@fragment fn look_fs(@builtin(position) pixel: vec4f) -> @location(0) vec4f {
  let p = pixel.xy;
  let size = vec2f(textureDimensions(picture));
  let unit = size.y / 700.0;   // the brush, in pixels
  let way = rayOf(p);
  let on = vec2f(atan2(way.x, way.z), asin(clamp(way.y, -1.0, 1.0)));
  let grain = vnoise(on * 420.0, 7001u) - 0.5;
  let sway = vnoise(on * 46.0, 7002u) - 0.5;
  let broad = vnoise(on * 11.0, 7003u) - 0.5;
  let paper = mix(${vec(day.ground)}, ${vec(night.ground)}, look.y);
  let ink = mix(${vec(day.ink)}, ${vec(night.ink)}, look.y);
  let q = p + vec2f(sway, broad) * 5.0 * unit;
  if look.x == GLOW {
    // glow: what is bright shines, and the edges carry the light, on the dark
    let base = seen(p);
    var light = vec3f(0.0);
    for (var i = 0; i < 12; i++) {
      let a = f32(i) * 2.399963;
      let r = (1.0 + 1.15 * f32(i)) * unit;
      light += seen(p + vec2f(cos(a), sin(a)) * r) * change(p + vec2f(cos(a), sin(a)) * r, unit) * exp(-0.17 * f32(i));
    }
    let line = max(change(p, 0.8 * unit), edge(p, 0.8 * unit));
    let own = base / max(max(base.r, max(base.g, base.b)), 0.08);
    let bright = smoothstep(0.62, 1.0, lightOf(base));
    let colour = ${vec(night.ground)} * (0.45 + 0.1 * broad) + base * base * 0.2
      + mix(own, ${vec(night.gold)}, 0.45) * (0.85 * line + 0.30 * bright) + light * 0.24 * (0.8 + look.y);
    return vec4f(min(colour, vec3f(1.0)), 1.0);
  }
  let line = edge(q, (select(0.75, 1.35, look.x == OUTLINE) + 0.6 * sway) * unit);
  if look.x == OUTLINE {
    // outline: the edges, a brush that runs dry here and there
    let full = clamp(line * (1.25 + 0.9 * broad + 0.5 * grain), 0.0, 1.0);
    return vec4f(mix(paper + 0.012 * grain, ink, full), 1.0);
  }
  // ink: washes laid one over another, each a little darker at its rim, and the edges over them. By night the paper is dark
  // and the ink is light.
  let c = wash(q, 2.2 * unit);
  let l = lightOf(c);
  let tone = mix(1.0 - smoothstep(0.03, 0.88, l), smoothstep(0.03, 0.75, l), look.y);
  // each wash dries a little darker at its rim
  let laid = tone * 5.0 + 0.35 * sway;
  let step_ = floor(laid);
  let within = laid - step_;
  let even = clamp((step_ + smoothstep(0.0, 0.35, within)) / 5.0, 0.0, 1.0);
  let rim = smoothstep(0.0, 0.05, within) * (1.0 - smoothstep(0.05, 0.22, within)) * step(0.5, step_);
  let amount = clamp(mix(tone, even, 0.7) + 0.07 * rim + 0.10 * broad * tone, 0.0, 1.0);
  // a breath of the colour that is there
  let hue = clamp(c / max(l, 0.05), vec3f(0.0), vec3f(2.2));
  let stain = mix(ink, clamp(hue * mix(0.36, 0.72, look.y), vec3f(0.0), vec3f(1.0)), mix(0.55, 0.4, look.y) * (1.0 - 0.6 * amount));
  var colour = mix(paper, stain, amount * (0.96 + 0.16 * grain));
  colour = mix(colour, ink, 0.8 * clamp(line * (0.75 + broad), 0.0, 1.0));
  return vec4f(colour + 0.012 * grain, 1.0);
}`
);
async function createLook(context, { state }) {
  const current = () => state().look;
  const { device, code, layout, group, formats: formats2, stats, pictureValues, hits } = context;
  const gpu = allocator(device, stats);
  const { FRAGMENT } = GPUShaderStage;
  const own2 = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: FRAGMENT, texture: { sampleType: "unfilterable-float" } },
      { binding: 1, visibility: FRAGMENT, texture: { sampleType: "unfilterable-float" } },
      { binding: 2, visibility: FRAGMENT, buffer: {} }
    ]
  });
  const module = await compileWGSL(device, "Arising look", code + NOISE + LOOK);
  const pipelines = /* @__PURE__ */ new Map();
  for (const format of formats2) {
    const pipeline = await device.createRenderPipelineAsync({
      label: `Arising look ${format}`,
      layout: device.createPipelineLayout({ bindGroupLayouts: [layout, own2] }),
      vertex: { module, entryPoint: "look_vs" },
      fragment: { module, entryPoint: "look_fs", targets: [{ format }] }
    });
    pipelines.set(format, pipeline);
    stats.pipelineBuilds++;
  }
  const { UNIFORM, COPY_DST } = GPUBufferUsage;
  const uniform = gpu.buffer({ label: "Arising look", size: 16, usage: UNIFORM | COPY_DST });
  let whole = (
    /** @type {GPUTexture|null} */
    null
  );
  return {
    name: "look",
    /** Where the picture is drawn while it is to be drawn another way; null: straight to the page.
     * @param {number} width @param {number} height @param {GPUTextureFormat} format */
    under(width2, height, format) {
      if (current() === "none") {
        if (whole) gpu.free(whole);
        whole = null;
        return null;
      }
      if (whole?.width !== width2 || whole.height !== height || whole.format !== format) {
        if (whole) gpu.free(whole);
        const { RENDER_ATTACHMENT, TEXTURE_BINDING } = GPUTextureUsage;
        const usage = RENDER_ATTACHMENT | TEXTURE_BINDING;
        whole = gpu.texture({ label: "Arising look", format, size: [width2, height], usage });
      }
      return whole.createView();
    },
    /** Draw it so, onto `to`. @param {GPUCommandEncoder} encoder @param {GPUTextureView} to @param {GPUTextureFormat} format
     * @param {GPURenderPassTimestampWrites | undefined} timestampWrites */
    over(encoder, to, format, timestampWrites) {
      const far2 = hits();
      if (!whole || !far2) throw new Error("Look: there is no picture to draw from. Call under before over.");
      const dark = darkness(pictureValues());
      device.queue.writeBuffer(uniform, 0, Float32Array.of(LOOKS.indexOf(
        /** @type {any} */
        current()
      ), dark, 0, 0));
      const bound = device.createBindGroup({
        layout: own2,
        entries: [
          { binding: 0, resource: whole.createView() },
          { binding: 1, resource: far2 },
          { binding: 2, resource: { buffer: uniform } }
        ]
      });
      const pass2 = encoder.beginRenderPass({
        colorAttachments: [{ view: to, loadOp: "clear", storeOp: "store", clearValue: [0, 0, 0, 1] }],
        timestampWrites
      });
      pass2.setPipeline(pipelines.get(format));
      pass2.setBindGroup(0, group);
      pass2.setBindGroup(1, bound);
      pass2.draw(3);
      pass2.end();
    },
    destroy() {
      if (whole) gpu.free(whole);
      gpu.free(uniform);
    }
  };
}

// src/arising/mist.js
var SHELLS = 12;
var FIRST2 = 5;
var GROWS2 = 1.85;
var MIST = (
  /* wgsl */
  `${LUMP}
fn mistSwirl(p: vec2f, footprint: f32) -> f32 {
  return mix(0.5, lump(p / 90.0), resolved(90.0, footprint)) * 0.5
    + mix(0.5, lump(p / 31.0 + vec2f(75.2, 31.7)), resolved(31.0, footprint)) * 0.3
    + mix(0.5, lump(p / 9.0 + vec2f(151.0, 89.0)), resolved(9.0, footprint)) * 0.2;
}
/** how far the wind has taken it: half as fast as it blows */
fn mistMoved() -> vec2f { return 0.5 * windGone() * normalize(windAt(vec3f(0.0), 1e6).xz + vec2f(1e-6, 0.0)); }
/** how many times its own thinning height over its top the last of it is: a three thousandth is left */
const MIST_ENDS = 5.5;
/** how much of the light a metre of it takes there */
fn mistAt(at: vec3f, land: f32, moved: vec2f, footprint: f32) -> f32 {
  // it lies on the land, deeper in a hollow, and its top rises and falls; under it the fog is even, over it it thins
  let hollow = exp(-max(land - 4.0, 0.0) / 22.0);
  // the deepest it can be there, whatever its swirls: where even that holds next to none they are not worked out
  let most = (10.0 + 3.0 * mistNow()) * hollow;
  if most < 0.3 || at.y - max(land + most, -3.0) > MIST_ENDS * (0.7 + 0.35 * most) { return 0.0; }
  let n = mistSwirl(at.xz - moved + vec2f(0.6 * at.y), footprint);
  let deep = (1.0 + 9.0 * n * n + 3.0 * mistNow()) * hollow;
  let high = at.y - max(land + deep, -9.0 + 6.0 * n);
  return 0.016 * mistNow() * exp(-max(high, 0.0) / (0.7 + 0.35 * deep))
    * smoothstep(0.12, 0.6, n + 0.35 * mistNow()) * smoothstep(0.3, 2.5, deep);
}
/** the land under each place along one ray */
struct Under { azimuth: TerrainAzimuth, flat_: f32 }
fn underRay(way: vec3f) -> Under { return Under(terrainAzimuth(way.xz), length(way.xz)); }
fn landUnder(u: Under, d: f32) -> f32 {
  // (the height alone, straight from the grid: the rings go out evenly by this logarithm)
  let row = min(log(1.0 + d * u.flat_ / terrainR0) / terrainDu, f32(terrainRings) - 0.001);
  let i = u32(row);
  return max(mix(terrainRing(i, u.azimuth), terrainRing(i + 1u, u.azimuth), fract(row)), terrainSea);
}
/** the light it scatters: the sky's from all round, and the sun's, most of it onward */
fn mistLight(at: vec3f) -> vec3f {
  let onward = 0.16 + 0.9 * pow(max(dot(normalize(at), lightWay()), 0.0), 8.0);
  let colour = fill_evaluate(vec3f(0.0, 1.0, 0.0)) * 0.85 + direct_evaluate(vec3f(0.0)) * onward * 0.55;
  // (so near, the air before it is nothing that shows)
  if dot(at, at) < 2500.0 { return byNight(colour); }
  return weathered(colour, at);
}
/** all of it before a place: its light, and the share it hides */
fn mistBefore(at: vec3f) -> vec4f {
  let way = normalize(at);
  // (none lies so high up)
  let far = min(length(at), select(1e9, 60.0 / way.y, way.y > 0.0));
  if mistNow() <= 0.0 || far <= ${FIRST2}.0 { return vec4f(0.0); }
  let moved = mistMoved();
  let many = log(far / ${FIRST2}.0);
  let under = underRay(way);
  var thick = 0.0;
  for (var i = 0; i < 8; i++) {
    let d = ${FIRST2}.0 * exp(many * (f32(i) + 0.5) / 8.0);
    thick += mistAt(way * d, landUnder(under, d), moved, pixelSize() * d) * d * many / 8.0;
  }
  return vec4f(mistLight(0.6 * at), 1.0 - exp(-thick));
}`
);
var SHELL = (
  /* wgsl */
  `
@group(1) @binding(0) var ground: texture_2d<f32>;
@group(1) @binding(1) var lattice: texture_2d<f32>;
@group(1) @binding(2) var smoothly: sampler;
struct Shell { @builtin(position) clip: vec4f, @location(0) @interpolate(flat) from_: f32, @location(1) @interpolate(flat) moved: vec2f }
@vertex fn mist_vs(@builtin(vertex_index) i: u32, @builtin(instance_index) shell: u32) -> Shell {
  let xy = array(vec2f(-1, -1), vec2f(3, -1), vec2f(-1, 3));
  // the farthest first
  let from_ = ${FIRST2}.0 * pow(${GROWS2}, f32(${SHELLS - 1}u - shell));
  return Shell(vec4f(xy[i], from_ / (from_ + 50.0), 1.0), from_, mistMoved());
}
@fragment fn mist_fs(s: Shell) -> @location(0) vec4f {
  let way = rayOf(s.clip.xy);
  let hit = abs(textureLoad(ground, vec2i(s.clip.xy), 0).x);
  let long = min(s.from_ * ${GROWS2}, select(hit, 1e9, hit == 0.0)) - s.from_;
  // (nothing so high up holds any)
  if long <= 0.0 || min(way.y * s.from_, way.y * (s.from_ + long)) > 60.0 { return vec4f(0.0); }
  // each pixel looks at its own share of a step, so that no step is seen as an edge
  let start = fract(52.9829189 * fract(0.06711056 * s.clip.x + 0.00583715 * s.clip.y));
  let under = underRay(way);
  // (its least swirl is 9 m wide)
  let looks = clamp(i32(ceil(long / 5.0)), 1, 3);
  var thick = 0.0;
  for (var i = 0; i < looks; i++) {
    let d = s.from_ + long * (f32(i) + start) / f32(looks);
    thick += mistAt(way * d, landUnder(under, d), s.moved, pixelSize() * d);
  }
  let there = 1.0 - exp(-thick / f32(looks) * long);
  if there < 0.002 { return vec4f(0.0); }
  return vec4f(shown(mistLight(way * (s.from_ + 0.5 * long))) * there, there);
}`
);
async function createMist(context, { state, still }) {
  const { device, code, layout, group, formats: formats2, depth, stats, hits, lattice } = context;
  const visibility = GPUShaderStage.FRAGMENT;
  const own2 = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility, texture: { sampleType: "unfilterable-float" } },
      { binding: 1, visibility, texture: {} },
      { binding: 2, visibility, sampler: {} }
    ]
  });
  const module = await compileWGSL(device, "Arising mist", code + NOISE + MIST + SHELL);
  const over = (
    /** @type {const} */
    { srcFactor: "one", dstFactor: "one-minus-src-alpha" }
  );
  const pipelines = /* @__PURE__ */ new Map();
  for (const format of formats2) {
    const pipeline = await device.createRenderPipelineAsync({
      label: `Arising mist ${format}`,
      layout: device.createPipelineLayout({ bindGroupLayouts: [layout, own2] }),
      vertex: { module, entryPoint: "mist_vs" },
      fragment: { module, entryPoint: "mist_fs", targets: [{ format, blend: { color: over, alpha: over } }] },
      depthStencil: depth.blended
    });
    pipelines.set(format, pipeline);
    stats.pipelineBuilds++;
  }
  let bound = (
    /** @type {GPUBindGroup|null} */
    null
  );
  let seen = (
    /** @type {GPUTextureView|null} */
    null
  );
  let now = 0;
  return {
    name: "mist",
    moving: () => !still() && state().mist > 0,
    prepare() {
      now = state().mist;
      if (now <= 0) return;
      const picture = hits();
      if (picture && picture !== seen) {
        seen = picture;
        const entries2 = [picture, lattice.view, lattice.filter].map((resource, binding) => ({ binding, resource }));
        bound = device.createBindGroup({ layout: own2, entries: entries2 });
      }
    },
    blended(pass2, format) {
      if (now <= 0 || !bound) return;
      pass2.setPipeline(pipelines.get(format));
      pass2.setBindGroup(0, group);
      pass2.setBindGroup(1, bound);
      pass2.draw(3, SHELLS);
    },
    destroy() {
    }
  };
}

// src/arising/moons.js
var [WIDE2, HIGH] = [512, 256];
var LEVELS2 = 9;
var GLOWS = 0.34;
var FACE = (
  /* wgsl */
  `
@group(1) @binding(0) var hits: texture_2d<f32>;
@group(1) @binding(1) var face: texture_2d<f32>;
@group(1) @binding(2) var smoothly: sampler;
@group(1) @binding(3) var<uniform> air: vec4f;   // the share of the moon the air lets by; how much night it is
fn plain(c: vec3f) -> vec3f { return select(pow((c + 0.055) / 1.055, vec3f(2.4)), c / 12.92, c <= vec3f(0.04045)); }
@vertex fn face_vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  let xy = array(vec2f(-1, -1), vec2f(3, -1), vec2f(-1, 3));
  return vec4f(xy[i], 0, 1);
}
@fragment fn face_fs(@builtin(position) pixel: vec4f) -> @location(0) vec4f {
  let way = rayOf(pixel.xy);
  let moon = moonWay();
  let R = moonRadius();
  let night = air.y;
  // (a discard alone does not end the work)
  if (dot(way, moon) < cos(R * 1.1 + select(0.0, ${GLOWS}, night > 0.0))
    || textureLoad(hits, vec2i(pixel.xy), 0).x != 0.0) { discard; return vec4f(0.0); }
  let sun = sunWay();
  let north = normalize(moonPole() - moon * dot(moonPole(), moon));
  let right = normalize(cross(north, moon));
  let up = cross(moon, right);
  let muv = vec2f(dot(way, right), dot(way, up)) / R;
  let r = length(muv);
  let step_ = pixelSize() / R;
  let cover = clamp((1.0 - r) / step_ + 0.5, 0.0, 1.0);
  let phase = (1.0 - dot(sun, moon)) * 0.5;
  let eclipse = clamp(moonEclipse(), 0.0, 1.0);
  let lit = phase * (1.0 - 0.9 * eclipse);

  // a little scatter round the lit edge, warm as what causes it, and a whisper of haze all round
  let sky = skyAt(way);
  let out = max(acos(clamp(dot(way, moon), -1.0, 1.0)) - R, 0.0);
  let toLit = normalize(vec2f(dot(sun, right), dot(sun, up)) + vec2f(1e-5, 0.0));
  let side = 0.12 + 0.88 * (0.5 + 0.5 * dot(muv, toLit) / max(r, 1e-3));
  let rim = exp(-out * 55.0) * (0.1 + 0.9 * lit) * (1.0 - 0.85 * eclipse);
  // (it goes with the moon when that becomes something else: becoming.js)
  let risen = smoothstep(-0.03, 0.03, moon.y) * air.x * night * smoothstep(0.0, 0.03, R);
  let glow = (plain(vec3f(1.0, 0.95, 0.87)) * rim * side * 0.10
    + plain(vec3f(0.45, 0.55, 0.75)) * exp(-out * 11.0) * 0.025 * lit) * risen;
  let around = display(expose_evaluate(sky + glow));
  // (what the air takes of it the sky's own light fills, and no star shows through it)
  let there = cover;
  let soft = max(around - display(expose_evaluate(sky)), vec3f(0.0)) * (1.0 - there);
  if (there <= 0.0) { return vec4f(soft, 0.0); }

  let rc = min(r, 1.0);
  let mu = sqrt(max(1.0 - rc * rc, 0.0));
  let m = muv * (rc / max(r, 1e-4));
  let mu0 = dot(right * m.x + up * m.y - moon * mu, sun);
  // the place on it under this pixel, and the size of the map that a pixel is a dot of
  let at = vec2f(0.5 + atan2(m.x, mu) / 6.2831853, 0.5 - asin(clamp(m.y, -1.0, 1.0)) / 3.14159265);
  let level = log2(max(${WIDE2}.0 / 6.2831853 * step_ / max(mu, 0.2), 1.0));
  let albedo = pow(textureSampleLevel(face, smoothly, at, level).r / 0.62, 1.6);
  let ls = max(mu0, 0.0) * 2.0 / max(mu0 + mu, 1e-3) * (1.0 + 0.5 * smoothstep(0.7, 1.0, phase));
  // the earth's shadow: a circle near three times the moon's width, from the edge the moon moves toward
  var umbra = 0.0;
  var deep = 0.0;
  var dim = 0.0;
  if (eclipse > 0.0) {
    let toShadow = normalize(-vec2f(dot(sun, right), dot(sun, up)) + vec2f(1e-7, 0.0));
    let k = pow(max(1.0 - eclipse, 1e-6), 0.6667) - pow(max(eclipse, 1e-6), 0.6667);
    let edge = -0.0633 + 0.9666 * k + 0.0601 * k * k - 0.35 * smoothstep(0.96, 1.0, eclipse);
    let far = length(m - toShadow * (2.7 + edge));
    umbra = 1.0 - smoothstep(2.5, 2.9, far);
    deep = clamp((2.7 - far) / 1.8, 0.0, 1.0);
    dim = (1.0 - smoothstep(2.7, 4.5, far)) * smoothstep(0.0, 0.05, eclipse);
  }
  let shine = plain(vec3f(0.62, 0.68, 0.78)) * albedo * 0.012 * (1.4 - phase) * 2.6 * (1.0 - umbra) * night;
  let copper = mix(vec3f(0.70, 0.17, 0.04) * 1.3, vec3f(0.50, 0.07, 0.02) * 0.6, deep)
    * 0.16 * mix(0.3, 1.0, smoothstep(0.9, 1.0, eclipse));
  let bright = mix(plain(vec3f(1.0, 0.97, 0.90)) * ls * (1.0 - 0.4 * dim), copper, umbra)
    * albedo * 2.6 * 0.34 * mix(0.55, 1.0, night);
  // By night it hides what is behind it, and the air before its dark side has the sky's own colour. By day it only adds its
  // light to what is there, which near the sun is brighter than skyAt: a dark side is the sky, whatever that is.
  let shown_ = mix(around, display(expose_evaluate(sky + glow + shine + bright)), air.x);
  let hides = there * night;
  return vec4f(max(shown_ * there - around * (there - hides), vec3f(0.0)) + soft, hides);
}`
);
function sizesOf(face) {
  const sizes = [face];
  for (let k = 1; k < LEVELS2; k++) {
    const [w, h] = [WIDE2 >> k, HIGH >> k];
    const from = sizes[k - 1];
    const at2 = (x, y) => from[y * 2 * w + x];
    sizes.push(
      Uint8Array.from({ length: w * h }, (_, i) => {
        const [x, y] = [2 * (i % w), 2 * Math.floor(i / w)];
        return Math.round((at2(x, y) + at2(x + 1, y) + at2(x, y + 1) + at2(x + 1, y + 1)) / 4);
      })
    );
  }
  return sizes;
}
var APART = 1.8;
var RADIUS2 = 0.045;
var ROW2 = 8;
var MOONS = (
  /* wgsl */
  `
struct Moon { @builtin(position) clip: vec4f, @location(0) p: vec2f, @location(1) @interpolate(flat) way: vec4f, @location(2) @interpolate(flat) tint: vec4f }
fn rightOf(way: vec3f) -> vec3f { return normalize(vec3f(way.z, 0.0, -way.x) + vec3f(1e-6, 0.0, 0.0)); }
@vertex fn moon_vs(@builtin(vertex_index) i: u32, @location(0) way: vec4f, @location(1) tint: vec4f) -> Moon {
  let corner = (vec2f(f32(i & 1u), f32(i >> 1u)) * 2.0 - 1.0) * 1.2;
  let right = rightOf(way.xyz);
  let up = cross(way.xyz, right);
  let at = (way.xyz + (right * corner.x + up * corner.y) * way.w) * 1e6;
  return Moon(clipOf(at), corner, way, tint);
}
fn mottled(p: vec2f) -> f32 {
  return 0.55 * sin(3.1 * p.x + 1.7 * sin(2.3 * p.y)) * sin(2.7 * p.y + 1.1) + 0.3 * sin(7.3 * p.x - 4.1 * p.y) * sin(5.9 * p.y + 2.0 * p.x);
}
@fragment fn moon_fs(m: Moon) -> @location(0) vec4f {
  if (textureLoad(hits, vec2i(m.clip.xy), 0).x != 0.0) { discard; return vec4f(0.0); }
  let r = length(m.p);
  let pixel = pixelSize() / m.way.w;
  let there = clamp((1.0 - r) / pixel + 0.5, 0.0, 1.0);
  let right = rightOf(m.way.xyz);
  let up = cross(m.way.xyz, right);
  let mu = sqrt(max(1.0 - r * r, 0.0));
  let n = (right * m.p.x + up * m.p.y) / max(r, 1.0) - m.way.xyz * mu;
  let mu0 = dot(n, sunWay());
  let phase = (1.0 - dot(sunWay(), m.way.xyz)) * 0.5;
  let lit = 2.0 * max(mu0, 0.0) / max(mu0 + mu, 1e-3) * (1.0 + 0.5 * smoothstep(0.7, 1.0, phase));
  let dark = 1.0 - smoothstep(-0.12, 0.1, sunWay().y);
  let face = vec3f(1.0, 0.93, 0.79) * 0.88 * lit * (0.55 + 0.45 * dark) * (0.9 + 0.13 * mottled(m.p * 1.6 + m.tint.w));
  let shine = vec3f(0.34, 0.42, 0.57) * 0.031 * (1.4 - phase) * dark;
  let way = normalize(m.way.xyz + (right * m.p.x + up * m.p.y) * m.way.w);
  // (it covers the stars behind it, and goes under the horizon as the land's edge does)
  let up_ = smoothstep(-0.01, 0.03, way.y);
  return vec4f(display(expose_evaluate(skyAt(way)) + m.tint.rgb * (face + shine)) * there * up_, there * up_);
}`
);
var KINDS = [
  { tint: [1, 0.86, 0.74], size: 0.62 },
  { tint: [0.8, 0.92, 1], size: 0.44 },
  { tint: [0.98, 0.9, 1], size: 0.8 },
  { tint: [0.86, 1, 0.92], size: 0.34 }
];
async function createMoons(context, { state, load: load2, fail }) {
  const { device, code, layout, group, formats: formats2, depth, stats, pictureValues, hits } = context;
  const gpu = allocator(device, stats);
  const module = await compileWGSL(device, "Arising moons", code + FACE + MOONS);
  const over = (
    /** @type {const} */
    { srcFactor: "one", dstFactor: "one-minus-src-alpha" }
  );
  const rows = {
    ...{ arrayStride: 4 * ROW2, stepMode: (
      /** @type {const} */
      "instance"
    ) },
    attributes: [0, 1].map((i) => ({
      ...{ shaderLocation: i, offset: 16 * i },
      format: (
        /** @type {const} */
        "float32x4"
      )
    }))
  };
  const { FRAGMENT } = GPUShaderStage;
  const own2 = device.createBindGroupLayout({
    label: "Arising moon",
    entries: [
      { binding: 0, visibility: FRAGMENT, texture: { sampleType: "unfilterable-float" } },
      { binding: 1, visibility: FRAGMENT, texture: {} },
      { binding: 2, visibility: FRAGMENT, sampler: {} },
      { binding: 3, visibility: FRAGMENT, buffer: {} }
    ]
  });
  const pipelines = /* @__PURE__ */ new Map();
  const faces = /* @__PURE__ */ new Map();
  const pipeline = async (into, format, vs, fs, buffers) => {
    const made = await device.createRenderPipelineAsync({
      label: `Arising ${fs} ${format}`,
      layout: device.createPipelineLayout({ bindGroupLayouts: [layout, own2] }),
      vertex: { module, entryPoint: vs, buffers },
      fragment: { module, entryPoint: fs, targets: [{ format, blend: { color: over, alpha: over } }] },
      primitive: { topology: "triangle-strip" },
      depthStencil: depth.behind
    });
    into.set(format, made);
    stats.pipelineBuilds++;
  };
  await Promise.all(
    formats2.flatMap((format) => [
      pipeline(pipelines, format, "moon_vs", "moon_fs", [rows]),
      pipeline(faces, format, "face_vs", "face_fs", [])
    ])
  );
  const { TEXTURE_BINDING, COPY_DST } = GPUTextureUsage;
  const picture = (sizes, wide, high) => {
    const made = gpu.texture({
      ...{ label: "Arising moon's face", format: "r8unorm", usage: TEXTURE_BINDING | COPY_DST },
      ...{ size: [wide, high], mipLevelCount: sizes.length }
    });
    for (const [mipLevel, bytes] of sizes.entries()) {
      const size = [wide >> mipLevel, high >> mipLevel];
      device.queue.writeTexture({ texture: made, mipLevel }, bytes, { bytesPerRow: size[0] }, size);
    }
    return made;
  };
  let face = picture([Uint8Array.of(Math.round(0.62 * 255))], 1, 1);
  let asked = false;
  let waits = false;
  let faced = false;
  let gone = false;
  let shows = false;
  let seen, bound;
  const filter = device.createSampler({ minFilter: "linear", magFilter: "linear", mipmapFilter: "linear" });
  const airValues = new Float32Array(4);
  const air = gpu.buffer({
    ...{ label: "Arising moon", size: airValues.byteLength },
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
  });
  function fit() {
    const now = hits();
    if (now && now !== seen) {
      seen = now;
      const resources = [now, face.createView(), filter, { buffer: air }];
      bound = device.createBindGroup({
        layout: own2,
        entries: resources.map((resource, binding) => ({ binding, resource }))
      });
    }
    return Boolean(now);
  }
  async function askFace() {
    asked = true;
    waits = true;
    const bytes = new Uint8Array(await load2("moon.bin"));
    if (bytes.length !== WIDE2 * HIGH) throw new Error(`moon.bin has ${bytes.length} bytes, not ${WIDE2 * HIGH}`);
    if (gone) return;
    gpu.free(face);
    face = picture(sizesOf(bytes), WIDE2, HIGH);
    seen = null;
    waits = false;
  }
  let held = (
    /** @type {GPUBuffer|null} */
    null
  );
  let many = 0;
  let known = "";
  return {
    name: "moons",
    /** pictures are wanted until its face is shown */
    moving: () => shows && (waits || !faced),
    prepare() {
      const { moons, date, hour, latitude } = state();
      const now = pictureValues();
      shows = moons > 0 && moonUp(now) > -0.05;
      if (shows) {
        if (!asked)
          askFace().catch((error) => {
            waits = false;
            fail(error, "Loading the moon's face, which stays a plain disc");
          });
        const { cover, wind } = amountsOf(state());
        airValues[0] = Math.min(1, Math.max(0, 1 - 0.9 * cover - 0.7 * wind));
        airValues[1] = 1 - smooth(-0.17, 0.14, sunUp(now));
        device.queue.writeBuffer(air, 0, airValues);
      }
      const key = [moons, date, hour, latitude].join();
      if (key === known) return;
      known = key;
      many = Math.max(0, moons - 1);
      if (!many) return;
      const values = Array.from({ length: many }, (_, i) => {
        const by = APART * (Math.floor(i / 2) + 1) * (i % 2 ? 1 : -1);
        const [pan, tilt] = body({ date, hour: hour + by, latitude }, 1).map((x) => x * Math.PI / 180);
        const { tint, size } = KINDS[i % KINDS.length];
        const way = [Math.sin(pan) * Math.cos(tilt), Math.sin(tilt), Math.cos(pan) * Math.cos(tilt)];
        return [...way, RADIUS2 * size, ...tint, 7 * i + 3];
      }).flat();
      if (!held || held.size < 4 * values.length) {
        if (held) gpu.free(held);
        const usage = GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST;
        held = gpu.buffer({ label: "Arising moons", size: 4 * values.length, usage });
      }
      device.queue.writeBuffer(held, 0, Float32Array.from(values));
    },
    surface(pass2, format) {
      if (!(shows || many) || !fit()) return;
      pass2.setBindGroup(0, group);
      pass2.setBindGroup(1, bound);
      if (shows) {
        pass2.setPipeline(faces.get(format));
        pass2.draw(3);
        faced = !waits;
      }
      if (!many || !held) return;
      pass2.setPipeline(pipelines.get(format));
      pass2.setVertexBuffer(0, held);
      pass2.draw(4, many);
    },
    destroy() {
      gone = true;
      gpu.free(face);
      gpu.free(air);
      if (held) gpu.free(held);
    }
  };
}

// src/arising/night.js
var EVERY3 = 4;
var SOFT = "rgba16float";
var METEORS = 4;
var PER_HOUR = 700;
var STREAMS = 4;
var SLOT = 1.6;
var ROW3 = 12;
var NIGHT = (
  /* wgsl */
  `
struct Meteor { origin: vec4f, along: vec4f, colour: vec4f }  // w: its span on the sky, how far along it is, its light
struct Night { aurora: f32, dark: f32, meteors: u32, spare: f32, meteor: array<Meteor, ${METEORS}> }
@group(1) @binding(0) var<uniform> night: Night;
@group(2) @binding(0) var hits: texture_2d<f32>;
@vertex fn night_vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  let xy = array(vec2f(-1, -1), vec2f(3, -1), vec2f(-1, 3));
  return vec4f(xy[i], 0, 1);
}
fn wave(p: vec2f) -> f32 { return vnoise(p, 9176u); }
fn wave2(p: vec2f) -> f32 { return wave(p) * 0.667 + wave(p * 2.03 + vec2f(17.3, 9.1)) * 0.333; }
const STEPS = 28;
/** Curtains of light standing in the upper air toward the north. A curtain is a sheet between two heights, so a ray crosses
 * it along some length of the sheet, which is what makes the folds: a bright rib seen edge on, a faint veil face on. */
fn curtains(rd: vec3f, amount: f32, pixel: vec2f) -> vec3f {
  let stand = mix(3.2, 0.3, amount);
  let t = clock();
  // each pixel starts its march at its own share of a step, or the sheet would be drawn as a stack of bands
  let jitter = fract(52.9829189 * fract(0.06711056 * pixel.x + 0.00583715 * pixel.y));
  let wide = ${EVERY3}.0 * pixelSize() / (rd.y * rd.y);
  let stepX = abs(rd.x) / rd.y * 1.8 / f32(STEPS);
  let stepY = abs(rd.z) / rd.y * 1.8 / f32(STEPS);
  var sum = vec3f(0.0);
  for (var i = 0; i < STEPS; i++) {
    let k = (f32(i) + jitter) / f32(STEPS);
    let a = mix(1.0, 2.8, k);                 // from the lower edge, some 100 km up, to where the red has faded
    let p = vec2f(rd.x, rd.z) / rd.y * a;
    let fp = wide * a;
    let near = fp * fp * 0.25 + stepY * stepY * 0.3;
    let spread = 1.0 + 1.6 * k;
    var band = 0.0;
    // Past the most a sheet wanders from where it stands (1.35, and the second 1) and 2.7 of its widest it gives no light:
    // asked before its noise is read, as most of the march is there.
    let from1 = p.y - stand;
    let far1 = 2.7 * sqrt(0.155 * 0.155 * spread * spread + near);
    if abs(from1) < 1.35 + far1 {
      let wander = (wave2(vec2f(p.x * 0.22 + t * 0.012, 3.1)) - 0.5) * 2.2
        + (wave2(vec2f(p.x * 0.9 - t * 0.02, 7.7)) - 0.5) * 0.5;
      let d = from1 - wander;
      if abs(d) < far1 {
        let w = (0.035 + 0.12 * pow(wave2(vec2f(p.x * 0.5 + 11.0, t * 0.01)), 2.0)) * spread;
        let we = sqrt(w * w + near);
        band = (w / we) * exp(-d * d / (we * we));
      }
    }
    // a second, fainter, further north
    let from2 = from1 - 1.4;
    let w2 = 0.12 * spread;
    let we2 = sqrt(w2 * w2 + near);
    if abs(from2) < 1.0 + 2.7 * we2 {
      let d2 = from2 - (wave2(vec2f(p.x * 0.3 - t * 0.009, 19.0)) - 0.5) * 2.0;
      band += 0.5 * (w2 / we2) * exp(-d2 * d2 / (we2 * we2));
    }
    if band < 0.002 { continue; }
    // rays stand along it, each octave its mean where it is finer than can be shown
    let fine = max(fp, stepX);
    var ray = mix(0.5, wave(vec2f(p.x * 7.0 + t * 0.35, 1.3)), resolved(1.0 / 7.0, fine)) * 0.6
      + mix(0.5, wave(vec2f(p.x * 19.0 - t * 0.6, 5.1)), resolved(1.0 / 19.0, fine)) * 0.4;
    ray = mix(pow(ray, 3.0) * 4.2 + 0.08, 0.75, k * 0.45);
    // green at the foot, red above, and in a storm a purple fringe under the green
    var colour = mix(vec3f(0.20, 1.00, 0.45), vec3f(0.95, 0.25, 0.40), smoothstep(0.25, 1.0, k));
    colour = mix(colour, vec3f(0.70, 0.35, 1.00), (1.0 - smoothstep(0.0, 0.2, k)) * amount * 0.6);
    sum += colour * band * ray * exp(-k * 2.2);
  }
  return 2.1 * sum / f32(STEPS) * amount * (0.35 + 0.65 * amount) * min(1.0 / max(rd.y, 0.15), 3.0);
}
@fragment fn curtains_fs(@builtin(position) pixel: vec4f) -> @location(0) vec4f {
  let way = rayOf(pixel.xy * ${EVERY3}.0);
  if way.y < 0.02 { return vec4f(0.0); }
  // where land is before every pixel that will read it, nothing
  let middle = vec2i(pixel.xy * ${EVERY3}.0);
  let last = vec2i(textureDimensions(hits)) - 1;
  var sky = false;
  for (var i = 0; i < 36 && !sky; i++) {
    let to = vec2i(i % 6, i / 6) * 4 - 10;
    sky = textureLoad(hits, clamp(middle + to, vec2i(0), last), 0).x == 0.0;
  }
  if !sky { return vec4f(0.0); }
  // (they thin out in the thick air low down)
  return vec4f(curtains(way, night.aurora, pixel.xy) * smoothstep(0.02, 0.12, way.y), 1.0);
}

@group(2) @binding(1) var soft: texture_2d<f32>;
@group(2) @binding(2) var smoothly: sampler;
/** one meteor: its head moves on along a great circle, and the trail marks where it has been */
fn streak(m: Meteor, rd: vec3f) -> vec3f {
  let along = dot(rd, m.along.xyz);
  let front = dot(rd, m.origin.xyz);
  let span = m.origin.w;
  if front < cos(span * 1.7 + 0.05) { return vec3f(0.0); }
  let back = m.along.w * span - along;
  let trail = min(span * 0.88, m.along.w * span);
  if back < 0.0 || back > trail { return vec3f(0.0); }
  let across = length(rd - m.along.xyz * along - m.origin.xyz * front);
  let w = clamp(back / max(trail, 1e-4), 0.0, 1.0);
  let width = max(mix(0.0019, 0.0016, w), 0.8 * pixelSize());
  let core = exp(-(across * across) / (width * width));
  let shape = smoothstep(0.0, 0.07, w) * (1.0 - smoothstep(0.30, 1.0, w)) * exp(-3.2 * back / span);
  return mix(m.colour.rgb, vec3f(1.0), (1.0 - smoothstep(0.0, 0.3, w)) * 0.7) * core * shape * m.colour.w;
}
@fragment fn night_fs(@builtin(position) pixel: vec4f) -> @location(0) vec4f {
  let way = rayOf(pixel.xy);
  // (a discard alone does not end the work)
  if (textureLoad(hits, vec2i(pixel.xy), 0).x != 0.0 || way.y <= 0.02) { discard; return vec4f(0.0); }
  // (four samples round the pixel take out the grain of the march)
  let texel = 1.0 / vec2f(textureDimensions(soft));
  let uv = pixel.xy / ${EVERY3}.0 * texel;
  var light = vec3f(0.0);
  for (var i = 0; i < 4; i++) {
    let to = vec2f(f32(i & 1), f32(i >> 1)) * 2.0 - 1.0;
    light += 0.25 * textureSampleLevel(soft, smoothly, uv + (to + 0.35 * vec2f(-to.y, to.x)) * texel, 0.0).rgb;
  }
  for (var i = 0u; i < night.meteors; i++) { light += streak(night.meteor[i], way); }
  return vec4f(display(light * night.dark), 0.0);
}`
);
var part = (x) => x - Math.floor(x);
var hash = (n) => part(Math.sin(n * 127.1 + 311.7) * 43758.5453123);
var mix2 = (a, b, t) => a + (b - a) * t;
var dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
var unit = (a) => a.map((x) => x / Math.hypot(...a));
var toward3 = (up, round) => [Math.cos(up) * Math.sin(round), Math.sin(up), Math.cos(up) * Math.cos(round)];
function meteorAt(time, stream) {
  const slot = Math.floor(time / SLOT) + stream * 131.7;
  const h = (n) => hash(slot * n);
  if (h(1.37) > PER_HOUR / STREAMS / 3600 * SLOT) return null;
  const fireball = Number(h(23.7) > 0.94);
  const e = Math.asin(mix2(0.08, 1, h(5.77)));
  const origin = toward3(e, h(3.11) * 2 * Math.PI);
  const radiant = toward3(Math.asin(Math.sqrt(h(7.3))), h(9.13) * 2 * Math.PI);
  const cosine = Math.min(0.999, Math.max(-0.999, dot(origin, radiant)));
  const sine = Math.sqrt(1 - cosine * cosine);
  let along2 = unit(origin.map((x, i) => x * cosine - radiant[i]));
  const off2 = dot(along2, origin);
  along2 = unit(along2.map((x, i) => x - origin[i] * off2));
  const near2 = mix2(0.35, 1, Math.sin(e));
  const span2 = (6 + 26 * h(11.7) ** 2) * Math.PI * (0.3 + 0.7 * sine) * near2 * (1 + 0.6 * fireball) / 180;
  const out = 1.2 + 0.6 * fireball;
  const lasts = Math.min((0.15 + 0.45 * h(19.1)) * (1 + 0.5 * fireball), SLOT * 0.98 / out);
  const travel = part(time / SLOT) * SLOT / lasts;
  if (travel > out) return null;
  const life = (1 - smooth(0.72, out, travel)) ** 2 * smooth(0, 0.12, travel) * mix2(0.6, 1, smooth(0, 0.7, travel));
  const hue = h(17.3);
  let colour = [1, 0.72, 0.45];
  if (hue < 0.55) colour = [1, 0.97, 0.88];
  else if (hue < 0.8) colour = [1, 0.88, 0.55];
  else if (hue < 0.93) colour = [0.66, 1, 0.72];
  return [...origin, span2, ...along2, travel, ...colour, (0.7 + 0.5 * h(13.9)) * near2 * (1 + 5 * fireball) * life];
}
async function createNight({ device, code, layout, group, formats: formats2, depth, stats, pictureValues, hits }, { state, still }) {
  const gpu = allocator(device, stats);
  const { FRAGMENT } = GPUShaderStage;
  const module = await compileWGSL(device, "Arising night", code + NOISE + NIGHT);
  const own2 = device.createBindGroupLayout({ entries: [{ binding: 0, visibility: FRAGMENT, buffer: {} }] });
  const seen = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: FRAGMENT, texture: { sampleType: "unfilterable-float" } },
      { binding: 1, visibility: FRAGMENT, texture: {} },
      { binding: 2, visibility: FRAGMENT, sampler: {} }
    ]
  });
  const land = device.createBindGroupLayout({
    entries: [{ binding: 0, visibility: FRAGMENT, texture: { sampleType: "unfilterable-float" } }]
  });
  const added = (
    /** @type {const} */
    { srcFactor: "one", dstFactor: "one" }
  );
  const vertex = { module, entryPoint: "night_vs" };
  const pipelines = /* @__PURE__ */ new Map();
  const building = formats2.map(
    async (format) => pipelines.set(
      format,
      await device.createRenderPipelineAsync({
        label: `Arising night ${format}`,
        layout: device.createPipelineLayout({ bindGroupLayouts: [layout, own2, seen] }),
        vertex,
        fragment: { module, entryPoint: "night_fs", targets: [{ format, blend: { color: added, alpha: added } }] },
        depthStencil: depth.behind
      })
    )
  );
  const softening = device.createRenderPipelineAsync({
    label: "Arising aurora",
    layout: device.createPipelineLayout({ bindGroupLayouts: [layout, own2, land] }),
    vertex,
    fragment: { module, entryPoint: "curtains_fs", targets: [{ format: SOFT }] }
  });
  const [softly] = await Promise.all([softening, ...building]);
  stats.pipelineBuilds += pipelines.size + 1;
  const values = new Float32Array(4 + ROW3 * METEORS);
  const uniform = gpu.buffer({
    label: "Arising night",
    size: values.byteLength,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
  });
  const bound = device.createBindGroup({ layout: own2, entries: [{ binding: 0, resource: { buffer: uniform } }] });
  const sampler = device.createSampler({ minFilter: "linear", magFilter: "linear" });
  let soft = (
    /** @type {GPUTexture|null} */
    null
  );
  let [seenGroup, landGroup] = Array.from({ length: 2 }, () => (
    /** @type {GPUBindGroup|null} */
    null
  ));
  let seenView = (
    /** @type {any} */
    null
  );
  let lit = false;
  function fit() {
    const size = [pictureValues()[12], pictureValues()[13]].map((half2) => Math.ceil(2 * half2 / EVERY3));
    if (soft?.width === size[0] && soft.height === size[1]) return soft;
    if (soft) gpu.free(soft);
    const usage = GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT;
    soft = gpu.texture({ label: "Arising aurora", format: SOFT, size, usage });
    seenView = null;
    return soft;
  }
  function fitHits(picture) {
    if (hits() === seenView) return;
    seenView = hits();
    landGroup = device.createBindGroup({ layout: land, entries: [{ binding: 0, resource: seenView }] });
    seenGroup = device.createBindGroup({
      layout: seen,
      entries: [seenView, picture.createView(), sampler].map((resource, binding) => ({ binding, resource }))
    });
  }
  return {
    name: "night",
    /** whether anything of it is lit, and so moves */
    moving: () => !still() && lit,
    prepare(encoder) {
      const now = pictureValues();
      const { aurora } = state();
      const { cover } = amountsOf(state());
      const dark = (1 - smooth(-0.26, -0.12, sunUp(now))) * Math.max(0, 1 - 1.2 * cover);
      const falling = dark > 0 && !still() ? Array.from({ length: STREAMS }, (_, i) => meteorAt(clockIn(now) + 0.31 * i, i)) : [];
      const meteors = falling.filter((one) => one !== null);
      lit = dark > 0 && (aurora > 0 || meteors.length > 0);
      if (!lit) return;
      values.fill(0);
      values.set([aurora, dark]);
      new Uint32Array(values.buffer)[2] = meteors.length;
      for (const [i, one] of meteors.entries()) values.set(one, 4 + ROW3 * i);
      device.queue.writeBuffer(uniform, 0, values);
      stats.uploadedBytes += values.byteLength;
      const picture = fit();
      fitHits(picture);
      const pass2 = encoder.beginRenderPass({
        label: "Arising aurora",
        colorAttachments: [{ view: picture.createView(), loadOp: "clear", storeOp: "store" }]
      });
      if (aurora > 0) {
        pass2.setPipeline(softly);
        pass2.setBindGroup(0, group);
        pass2.setBindGroup(1, bound);
        pass2.setBindGroup(2, landGroup);
        pass2.draw(3);
      }
      pass2.end();
    },
    surface(pass2, format) {
      if (!lit || !soft) return;
      pass2.setPipeline(pipelines.get(format));
      pass2.setBindGroup(0, group);
      pass2.setBindGroup(1, bound);
      pass2.setBindGroup(2, seenGroup);
      pass2.draw(3);
    },
    destroy() {
      gpu.free(uniform);
      if (soft) gpu.free(soft);
    }
  };
}

// src/arising/people.js
var CONSTANTS = 48;
var lightsPlaceOf = (code) => {
  const [found] = code.match(/fn lightsPlace\([\s\S]*?\n}\n/) ?? [];
  if (!found) throw new Error("People: the shadows' code has no lightsPlace (crates/arising/src/shadow.wgsl).");
  return found;
};
var LAID = (
  /* wgsl */
  `
struct Laid {
  @location(0) place: vec3f,
  @location(1) facing: vec4f,     // w: 1 skin, a half an eye, under 0 clothes
  @location(2) joints: vec4u,
  @location(3) shares: vec4f,
  @location(4) breath: vec4f,     // what a whole breath, the pose they leave and the one they go to add to a place
                                  // (the first's w: how much of a lip the corner is, or under 0 of a brow)
  @location(5) leaves: vec4f,     // (the last two's w: how much of the sky the corner lies open to there)
  @location(6) goes: vec4f,
}
fn shaped(c: Laid) -> vec3f {
  return c.place + 0.32767 * (body.foot.w * c.breath.xyz + mix(c.leaves.xyz, c.goes.xyz, body.shapes.x));
}
`
);
var LIGHT_SEES = (
  /* wgsl */
  `
@group(0) @binding(0) var<uniform> sun: vec4f;
@vertex fn vs(c: Laid) -> @builtin(position) vec4f {
  let at = carried(carrier(c.joints, c.shares), shaped(c));
  let on = lightsPlace(at, body.middle, sun.xyz);
  return vec4f(2.0 * on.xy - 1.0, on.z, 1.0);
}`
);
var DRAWING = (
  /* wgsl */
  `
struct Person {
  skin: vec4f,      // w: how much of them has turned to glass (within.js), from the ground up
  clothes: vec4f,   // w: how tall they ever are
  left: vec4f,      // x: how much of them has left as drops (becoming.js); y: which of the people they are
}
@group(2) @binding(0) var<uniform> person: Person;
struct Corner {
  @builtin(position) clip: vec4f,
  @location(0) at: vec3f,
  @location(1) facing: vec3f,
  @location(2) open: f32,       // the share of the sky the rest of the body leaves
  @location(3) @interpolate(flat) what: f32,    // as Laid's facing.w
  @location(4) rest: vec4f,     // the way it faces at rest; w: a lip or a brow, as Laid's breath.w
}
@vertex fn person_vs(c: Laid) -> Corner {
  var out: Corner;
  let by = carrier(c.joints, c.shares);
  out.at = carried(by, shaped(c));
  out.facing = turnedBy(by, c.facing.xyz);
  out.open = mix(c.leaves.w, c.goes.w, body.shapes.x);
  out.what = c.facing.w;
  out.rest = vec4f(c.facing.xyz, c.breath.w);
  out.clip = clipOf(out.at);
  return out;
}
/** the share of the direct light the rest of the body lets by to a place of it */
fn freeOf(at: vec3f, n: vec3f, l: vec3f) -> f32 {
  let own = i32(person.left.y);
  let on = lightsPlace(at + n * 0.012 + l * 0.006, textureLoad(lit_people, vec2i(0, own), 0), l);
  let step = 1.4 / f32(textureDimensions(people_light).x);
  var free = 0.0;
  for (var i = -1; i <= 1; i++) {
    for (var j = -1; j <= 1; j++) {
      let uv = vec2f(on.x, 1.0 - on.y) + vec2f(f32(i), f32(j)) * step;
      free += textureSampleCompareLevel(people_light, light_nearer, uv, own, on.z);
    }
  }
  return free / 9.0;
}
/** what they are coloured there: clothes, or skin with its lips and brows, or an eye, its iris and pupil by the angle from
 *  the way it looks (the Human Form explorer's angles) */
fn colouredAt(p: Corner) -> vec3f {
  if p.what < 0.0 { return pow(person.clothes.rgb, vec3f(2.2)); }
  let skin = pow(person.skin.rgb, vec3f(2.2));
  if p.what > 0.75 {
    let lips = mix(skin, skin * vec3f(0.72, 0.42, 0.42), max(p.rest.w, 0.0));
    return mix(lips, skin * 0.22, 0.75 * max(-p.rest.w, 0.0));
  }
  let off = acos(clamp(normalize(p.rest.xyz).z, -1.0, 1.0));
  let iris = mix(vec3f(0.36, 0.32, 0.29), vec3f(0.055, 0.03, 0.018), 1.0 - smoothstep(0.40, 0.47, off));
  return mix(iris, vec3f(0.006), 1.0 - smoothstep(0.12, 0.17, off));
}
@fragment fn person_fs(p: Corner) -> @location(0) vec4f {
  if person.left.x > 0.0 {
    let cell = floor((p.at - body.foot.xyz) * 70.0);
    if fract(sin(dot(cell, vec3f(12.9898, 78.233, 37.719))) * 43758.5453) < person.left.x { discard; return vec4f(0.0); }
  }
  let v = normalize(-p.at);
  let faces = normalize(p.facing);
  var n = faces;
  if dot(n, v) < 0.02 { n = normalize(n + v * (0.02 - dot(n, v))); }
  let l = lightWay();
  // the sun that reaches the place just clear of them on its own side, as their own shade is known apart
  let to = l.xz / max(length(l.xz), 1e-3);
  let clear = p.at.xz + to * (body.middle.w + 0.2 - dot(p.at.xz - body.middle.xz, to));
  let past = groundPast(vec3f(clear.x, p.at.y, clear.y), max(p.at.y - body.foot.y, 0.0));
  // light goes a little way into skin and round its curve, the red the furthest; cloth is rough
  let cloth = select(0.0, 1.0, p.what < 0.0);
  let turn = dot(n, l);
  let round = mix(vec3f(0.12, 0.07, 0.05), vec3f(0.08), cloth);
  let lit = max((turn + round) / (1.0 + round), vec3f(0.0)) * freeOf(p.at, faces, l) * past;
  let open = 0.25 + 0.75 * p.open;
  let colour = colouredAt(p);
  let light = direct_evaluate(vec3f(0.0)) * lit + fill_evaluate(n) * open;
  let seen = shown(weathered(colour * light, p.at));
  if person.skin.w <= 0.0 { return vec4f(seen, 1.0); }
  // clear dark glass: its rim catches the light, and it is dark enough for what shines within
  let rim = pow(1.0 - max(dot(n, v), 0.0), 2.5);
  let glass = 0.10 * seen + vec3f(0.012, 0.022, 0.045) + (0.10 * seen + vec3f(0.10, 0.20, 0.32)) * rim;
  let up = (p.at.y - body.foot.y) / person.clothes.w;
  return vec4f(mix(seen, glass, clamp((person.skin.w * 1.15 - up) / 0.15, 0.0, 1.0)), 1.0);
}
`
);
var run = (arrayStride, shaderLocation, format) => ({
  arrayStride,
  attributes: [{ shaderLocation, offset: 0, format }]
});
var BUFFERS = [
  run(12, 0, "float32x3"),
  run(4, 1, "snorm8x4"),
  run(4, 2, "uint8x4"),
  run(4, 3, "unorm8x4"),
  ...[4, 5, 6].map((at2) => run(8, at2, "snorm16x4"))
];
async function pipelinesOf({ device, code, layout, formats: formats2, depth, shade, stats }, bodies) {
  const { VERTEX, FRAGMENT } = GPUShaderStage;
  const own2 = device.createBindGroupLayout({
    entries: [{ binding: 0, visibility: VERTEX | FRAGMENT, buffer: {} }]
  });
  const [drawing, seeing] = await Promise.all([
    compileWGSL(device, "Arising people", code + bodies.code + LAID + DRAWING),
    compileWGSL(device, "Arising people's light", bodies.code + lightsPlaceOf(code) + LAID + LIGHT_SEES)
  ]);
  const sees = await device.createRenderPipelineAsync({
    label: "Arising people's light",
    layout: device.createPipelineLayout({ bindGroupLayouts: [shade.layout, bodies.layout] }),
    vertex: { module: seeing, entryPoint: "vs", buffers: BUFFERS },
    depthStencil: { format: shade.people.format, depthWriteEnabled: true, depthCompare: "less" }
  });
  const drawn = new Map(
    await Promise.all(
      formats2.map(async (format) => {
        const pipeline = await device.createRenderPipelineAsync({
          label: `Arising people ${format}`,
          layout: device.createPipelineLayout({ bindGroupLayouts: [layout, bodies.layout, own2] }),
          vertex: { module: drawing, entryPoint: "person_vs", buffers: BUFFERS },
          fragment: { module: drawing, entryPoint: "person_fs", targets: [{ format }] },
          primitive: { cullMode: "none" },
          depthStencil: depth.solid
        });
        return (
          /** @type {const} */
          [format, pipeline]
        );
      })
    )
  );
  stats.pipelineBuilds += 1 + drawn.size;
  return { own: own2, sees, drawn };
}
async function createPeople(context, { things: { people, bodies: bin }, bodies }) {
  const { device, group, shade, stats, pictureValues } = context;
  const gpu = allocator(device, stats);
  const { VERTEX, INDEX, UNIFORM, COPY_DST } = GPUBufferUsage;
  const { own: own2, sees, drawn } = await pipelinesOf(context, bodies);
  const all = gpu.buffer({ label: "Arising people", size: bin.byteLength, usage: VERTEX | INDEX | COPY_DST });
  device.queue.writeBuffer(all, 0, bin);
  const shown = people.map((person, i) => {
    const constants = gpu.buffer({ label: "Arising person", size: CONSTANTS, usage: UNIFORM | COPY_DST });
    device.queue.writeBuffer(
      constants,
      0,
      Float32Array.of(...person.skin, 0, ...person.clothes, person.height, 0, i, 0, 0)
    );
    const bound = device.createBindGroup({
      layout: own2,
      entries: [{ binding: 0, resource: { buffer: constants } }]
    });
    return { person, constants, lightSees: shade.people.view(i), bound, key: "", left: 0 };
  });
  function lay2(pass2, i) {
    const { person } = shown[i];
    const { runs, corners } = person;
    const { from, to } = bodies.now(i);
    const shape = (which) => runs.shapes[0] + 8 * corners * which;
    const at2 = [runs.places, runs.facings, runs.joints, runs.shares, runs.breath].map(([from_]) => from_);
    [...at2, shape(from), shape(to)].forEach((begins, slot) => {
      pass2.setVertexBuffer(slot, all, begins);
    });
    const [start, count] = runs.triangles;
    pass2.setIndexBuffer(all, "uint16", start, 2 * count);
    pass2.setBindGroup(1, bodies.bound(i));
    pass2.drawIndexed(count);
  }
  const boxOf2 = (i) => {
    const { middle, reach } = bodies.last(i);
    return (
      /** @type {any} */
      middle.flatMap((x) => [x - reach, x + reach])
    );
  };
  const withShade = (i) => {
    const [w, e, low, top, s, n] = boxOf2(i);
    const [x, y, z] = pictureValues().subarray(24, 27);
    const long = Math.min((top - low) / Math.max(y, 0.01), 40 * (top - low));
    const [east, north] = [-x * long, -z * long];
    return (
      /** @type {[number, number, number, number, number, number]} */
      [
        ...[w + Math.min(east, 0), e + Math.max(east, 0), low - 1, top],
        ...[s + Math.min(north, 0), n + Math.max(north, 0)]
      ]
    );
  };
  const outsideOf = () => {
    const camera = pictureValues();
    return camera[14] < 0.5 ? frustum(camera, 1) : () => false;
  };
  return {
    name: "people",
    /** @param {GPUCommandEncoder} encoder */
    prepare(encoder) {
      const outside = outsideOf();
      const seen = (i) => !bodies.hidden(i) && !outside(...withShade(i));
      bodies.step(seen);
      const light = pictureValues().subarray(24, 27);
      shown.forEach((one, i) => {
        shade.people.shades(i, light[1] > 0.01 ? 1 - bodies.left[i] : 0);
        if (light[1] <= 0.01) return;
        const key = [bodies.now(i).turns, ...light].join();
        if (one.key === key || !seen(i)) return;
        one.key = key;
        const pass2 = encoder.beginRenderPass({
          label: "Arising people's light",
          colorAttachments: [],
          depthStencilAttachment: {
            ...{ view: one.lightSees, depthClearValue: 1, depthLoadOp: "clear", depthStoreOp: "store" }
          }
        });
        pass2.setPipeline(sees);
        pass2.setBindGroup(0, shade.group);
        lay2(pass2, i);
        pass2.end();
        const { middle, reach } = bodies.last(i);
        shade.people.drawn(i, [...middle, reach], light);
        stats.peopleShades = (stats.peopleShades ?? 0) + 1;
      });
    },
    /** @param {GPURenderPassEncoder} pass @param {GPUTextureFormat} format */
    solid(pass2, format) {
      shown.forEach((one, i) => {
        if (one.left === bodies.left[i]) return;
        one.left = bodies.left[i];
        device.queue.writeBuffer(one.constants, 32, Float32Array.of(one.left));
      });
      const outside = outsideOf();
      const pipeline = drawn.get(format);
      if (!pipeline) throw new Error(`People: nothing draws them in ${format}. Name it in the formats.`);
      pass2.setPipeline(pipeline);
      pass2.setBindGroup(0, group);
      shown.forEach(({ bound }, i) => {
        if (bodies.hidden(i) || outside(...boxOf2(i))) return;
        pass2.setBindGroup(2, bound);
        lay2(pass2, i);
      });
    },
    setLand: (given2) => bodies.setLand(given2),
    /** How much of them is glass, 0 to 1: what is within shows (within.js). @param {number} share */
    glass(share) {
      for (const { constants } of shown) device.queue.writeBuffer(constants, 12, Float32Array.of(share));
    },
    destroy() {
      bodies.destroy();
      for (const { constants } of shown) gpu.free(constants);
      gpu.free(all);
    }
  };
}

// src/arising/bark-wgsl.js
var BARK_SIDE = 512;
var BARKS = 4;
var BARK_M = [0.8, 1.6];
var BARK = (
  /* wgsl */
  `${NOISE}
override which: u32 = 0;
struct Kind { ridges: vec4f, plates: vec4f, flakes: vec3f, grain: vec2f }
fn kindOf() -> Kind {
  if which == 0u { return Kind(vec4f(8, 3, 1.0, 0.2), vec4f(18, 19, 1.2, 0.26), vec3f(38, 44, 0.5), vec2f(60, 20)); }
  return Kind(vec4f(9, 2, 1.3, 0.3), vec4f(22, 11, 1.3, 0.34), vec3f(46, 30, 0.42), vec2f(90, 16));
}
fn saltOf(k: u32) -> u32 { return streamSalt(which * 16u + k, S_TREE_BARK); }
fn wrapped(c: vec2i, n: vec2i) -> vec3i { return vec3i(((c % n) + n) % n, 0); }
// noise that repeats after n cells
fn noiseAt(uv: vec2f, n: vec2f, k: u32) -> f32 {
  let p = uv * n;
  var f = fract(p);
  let c = vec2i(floor(p));
  let m = vec2i(n);
  let salt = saltOf(k);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(rand01(salt, wrapped(c, m)), rand01(salt, wrapped(c + vec2i(1, 0), m)), f.x),
    mix(rand01(salt, wrapped(c + vec2i(0, 1), m)), rand01(salt, wrapped(c + vec2i(1, 1), m)), f.x), f.y);
}
// plates that repeat after n: how far a place is from the crack round its own (0: in it), and the plate's number
fn plateAt(uv: vec2f, n: vec2f, k: u32) -> vec2f {
  let p = uv * n;
  let c = vec2i(floor(p));
  let salt = saltOf(k);
  var near = 9.0;
  var next = 9.0;
  var own = 0.0;
  for (var b = -1; b <= 1; b++) {
    for (var a = -1; a <= 1; a++) {
      let q = c + vec2i(a, b);
      let r = rand4(salt, wrapped(q, vec2i(n)));
      let d = length(vec2f(q) + r.xy - p);
      if d < near { next = near; near = d; own = r.z; } else { next = min(next, d); }
    }
  }
  return vec2f(next - near, own);
}
// marks across the birch, one to a cell at most: how far a place is inside one, 0 to 1. shape: half a cell's share it is
// long, how tall, how many cells have one, and how far its ends hang
fn marks(uv: vec2f, n: vec2f, shape: vec4f, k: u32) -> f32 {
  let p = uv * n;
  let c = vec2i(floor(p));
  let salt = saltOf(k);
  var most = 0.0;
  for (var b = -1; b <= 1; b++) {
    for (var a = -1; a <= 1; a++) {
      let q = c + vec2i(a, b);
      let r = rand4(salt, wrapped(q, vec2i(n)));
      if r.x > shape.z { continue; }
      let d = p - vec2f(q) - vec2f(0.5) - 0.7 * (r.yz - 0.5);
      let along = abs(d.x) / (shape.x * (0.3 + 0.7 * r.w));
      let over = abs(d.y + shape.w * abs(d.x)) / (shape.y * sqrt(max(1.0 - along * along, 0.0)) + 1e-4);
      most = max(most, (1.0 - smoothstep(0.6, 1.0, over)) * step(along, 1.0));
    }
  }
  return most;
}
// the cedar: long strips that lie along it, part and join; the furrows run where a stretched noise crosses its middle
fn strips(uv: vec2f) -> vec2f {
  let sway = vec2f(noiseAt(uv, vec2f(4.0, 3.0), 2u) - 0.5 + 0.35 * (noiseAt(uv, vec2f(9.0, 12.0), 3u) - 0.5), 0.0);
  let at = uv + 0.09 * sway;
  let wide = noiseAt(at, vec2f(20.0, 2.0), 0u);
  let fine = noiseAt(at, vec2f(48.0, 5.0), 1u);
  let thread = noiseAt(at, vec2f(120.0, 10.0), 4u);
  let furrow = smoothstep(0.02, 0.32, abs(wide - 0.5) * 2.0);
  let split = smoothstep(0.0, 0.3, abs(fine - 0.5) * 2.0);
  let high = (0.18 + 0.82 * furrow) * (0.55 + 0.45 * split) + 0.28 * (thread - 0.5);
  return vec2f(clamp(high, 0.0, 1.0), 0.45 * fine + 0.35 * noiseAt(uv, vec2f(12.0, 3.0), 5u) + 0.2 * thread);
}
// the birch: how high (black in its marks), and how much of the pink under its paper shows
fn paper(uv: vec2f) -> vec2f {
  let torn = vec2f(noiseAt(uv, vec2f(12.0, 20.0), 2u), noiseAt(uv, vec2f(9.0, 30.0), 3u)) - 0.5;
  let rough = noiseAt(uv, vec2f(40.0, 160.0), 0u);
  let at = uv + torn * vec2f(0.03, 0.006);
  // (fine short lines all over it, some longer; and where a limb was, a black scar whose ends hang)
  let short_ = marks(at, vec2f(13.0, 90.0), vec4f(0.42, 0.13, 0.5, 0.0), 4u);
  let long_ = marks(at, vec2f(4.0, 34.0), vec4f(0.5, 0.06, 0.34, 0.0), 5u);
  let scar = max(marks(at + 0.02 * vec2f(0.0, rough), vec2f(2.0, 5.0), vec4f(0.3, 0.12, 0.34, 0.5), 6u),
    0.8 * marks(at + 0.012 * vec2f(0.0, rough), vec2f(5.0, 14.0), vec4f(0.22, 0.16, 0.2, 0.3), 8u));
  // where a sheet has curled away: its edge stands up, and what is under it is pink
  let ragged = uv + torn * vec2f(0.10, 0.035);
  let curl = marks(ragged, vec2f(3.0, 6.0), vec4f(0.5, 0.26, 0.3, 0.1), 7u);
  let lip = marks(ragged - vec2f(0.012, 0.012), vec2f(3.0, 6.0), vec4f(0.5, 0.26, 0.3, 0.1), 7u);
  let high = 0.84 + 0.12 * rough - 0.3 * short_ - 0.42 * long_ - 0.85 * scar - 0.12 * curl + 0.14 * max(lip - curl, 0.0);
  return vec2f(clamp(high, 0.0, 1.0), curl * (1.0 - scar) * (0.6 + 0.4 * rough));
}
// how high the surface stands, and its colour's number
fn surface(uv: vec2f) -> vec2f {
  if which == 2u { return strips(uv); }
  if which == 3u { return paper(uv); }
  let kind = kindOf();
  let rough = noiseAt(uv, vec2f(60.0), 0u);
  let wide = noiseAt(uv, vec2f(5.0), 1u);
  let bend = vec2f(noiseAt(uv, vec2f(14.0, 10.0), 2u), noiseAt(uv, vec2f(14.0, 10.0), 3u)) - 0.5;
  let sway = vec2f(noiseAt(uv, vec2f(6.0, 8.0), 10u), noiseAt(uv, vec2f(6.0, 8.0), 11u)) - 0.5;
  let torn = 0.22 * (vec2f(rough, noiseAt(uv, vec2f(60.0), 4u)) - 0.5);
  let ridge = plateAt(uv + (kind.ridges.z * sway + 0.3 * bend + torn) / kind.ridges.xy, kind.ridges.xy, 12u);
  let by = (kind.plates.z * bend + torn) / kind.plates.xy;
  let plate = plateAt(uv + by, kind.plates.xy, 5u);
  let flake = plateAt(uv + 0.6 * by, kind.flakes.xy, 6u);
  // the furrows between the ridges go deepest; a ridge is rounded
  let furrow = smoothstep(0.0, kind.ridges.w * (0.7 + 0.6 * wide), ridge.x);
  // a crack across a ridge is deep here and closes there: a plate runs on into the next
  let open = 0.35 + 0.65 * smoothstep(0.3, 0.62, noiseAt(uv, vec2f(16.0, 14.0), 7u));
  let top = 1.0 - open * (1.0 - smoothstep(0.0, kind.plates.w, plate.x));
  // a plate is a pile of flakes: each ends in a small step
  let pile = 1.0 - kind.flakes.z * (0.7 * flake.y + 0.3 * (1.0 - smoothstep(0.0, 0.25, flake.x)));
  let h = (0.15 + 0.85 * furrow) * (0.42 + 0.58 * top) * pile * (0.75 + 0.25 * plate.y)
    + 0.10 * (noiseAt(uv, kind.grain, 8u) - 0.5) + 0.10 * (noiseAt(uv, vec2f(150.0, 170.0), 9u) - 0.5);
  return vec2f(clamp(h * 1.12, 0.0, 1.0), 0.4 * plate.y + 0.35 * flake.y + 0.25 * rough);
}
@fragment fn fs(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let uv = at.xy / ${BARK_SIDE}.0;
  let e = 1.0 / ${BARK_SIDE}.0;
  let rise = vec2f(surface(uv + vec2f(e, 0.0)).x - surface(uv - vec2f(e, 0.0)).x,
    surface(uv + vec2f(0.0, e)).x - surface(uv - vec2f(0.0, e)).x);
  let slope = rise * array(0.03, 0.03, 0.016, 0.004)[which] / (2.0 * e * vec2f(${BARK_M[0]}, ${BARK_M[1]}));   // (how deep the cracks go, metres)
  return vec4f(0.5 - 0.5 * slope / sqrt(1.0 + dot(slope, slope)), surface(uv));
}`
);

// src/arising/pictures.js
var FULL = (
  /* wgsl */
  `
@vertex fn full(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  let xy = array(vec2f(-1, -1), vec2f(3, -1), vec2f(-1, 3));
  return vec4f(xy[i], 0, 1);
}`
);
var FORMAT = "rgba8unorm";
function pictures(gpu, label, side, count) {
  return gpu.texture({
    label,
    format: FORMAT,
    size: [side, side, count],
    mipLevelCount: Math.log2(side) + 1,
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT
  });
}
function pass(encoder, texture, level, layer, pipeline, group) {
  const view = texture.createView({
    dimension: "2d",
    baseMipLevel: level,
    mipLevelCount: 1,
    baseArrayLayer: layer,
    arrayLayerCount: 1
  });
  const p = encoder.beginRenderPass({ colorAttachments: [{ view, loadOp: "clear", storeOp: "store" }] });
  p.setPipeline(pipeline);
  if (group) p.setBindGroup(0, group);
  p.draw(3);
  p.end();
}
async function paint(device, label, texture, code) {
  const module = await compileWGSL(device, label, code + FULL);
  const pipelines = await Promise.all(
    Array.from(
      { length: texture.depthOrArrayLayers },
      (_, which) => device.createRenderPipelineAsync({
        label,
        layout: "auto",
        vertex: { module, entryPoint: "full" },
        fragment: { module, entryPoint: "fs", targets: [{ format: FORMAT }], constants: { which } }
      })
    )
  );
  const encoder = device.createCommandEncoder({ label });
  for (const [layer, pipeline] of pipelines.entries()) pass(encoder, texture, 0, layer, pipeline);
  device.queue.submit([encoder.finish()]);
}
var shrinkers = /* @__PURE__ */ new WeakMap();
function shrinking(device) {
  const had = shrinkers.get(device);
  if (had) return had;
  const making = buildShrinking(device);
  shrinkers.set(device, making);
  return making;
}
async function buildShrinking(device) {
  const module = await compileWGSL(
    device,
    "Arising smaller pictures",
    `${FULL}
@group(0) @binding(0) var larger: texture_2d<f32>;
@fragment fn fs(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let p = 2 * vec2i(at.xy);
  return 0.25 * (textureLoad(larger, p, 0) + textureLoad(larger, p + vec2i(1, 0), 0)
    + textureLoad(larger, p + vec2i(0, 1), 0) + textureLoad(larger, p + vec2i(1, 1), 0));
}`
  );
  const pipeline = await device.createRenderPipelineAsync({
    label: "Arising smaller pictures",
    layout: "auto",
    vertex: { module, entryPoint: "full" },
    fragment: { module, entryPoint: "fs", targets: [{ format: FORMAT }] }
  });
  return (encoder, texture) => {
    for (let layer = 0; layer < texture.depthOrArrayLayers; layer++)
      for (let level = 1; level < texture.mipLevelCount; level++) {
        const larger = texture.createView({
          dimension: "2d",
          baseMipLevel: level - 1,
          mipLevelCount: 1,
          baseArrayLayer: layer,
          arrayLayerCount: 1
        });
        const group = device.createBindGroup({
          layout: pipeline.getBindGroupLayout(0),
          entries: [{ binding: 0, resource: larger }]
        });
        pass(encoder, texture, level, layer, pipeline, group);
      }
  };
}
async function shrink(device, texture) {
  const all = await shrinking(device);
  const encoder = device.createCommandEncoder({ label: "Arising smaller pictures" });
  all(encoder, texture);
  device.queue.submit([encoder.finish()]);
}

// src/arising/plant-looks.js
var MATTERS = 4;
var ROW4 = 4 * (4 * MATTERS + 1);
var MOST = Math.floor(65536 / (4 * ROW4));
var NONE = [0, 0, 0];
var MORE_LOOKS = 16;
function looksIn(looks, room2) {
  if (room2 > MOST)
    throw new Error(
      `The scene's plants look ${looks.length} different ways, and ${MOST - MORE_LOOKS} is the most that can be drawn. Let more of them share their matters, their leafFall and their plain numbers.`
    );
  const values = new Float32Array(ROW4 * room2);
  values.set(
    looks.flatMap((look2) => [
      ...Array.from({ length: MATTERS }, (_, i) => [look2.foliage, look2.autumn, ...look2.more][i]).flatMap((matter2) => {
        const { color, transmission } = matter2 ?? { color: [NONE, NONE], transmission: [NONE, NONE] };
        return [...color, ...transmission].flatMap((c) => [...c, 0]);
      }),
      ...[Number(Boolean(look2.autumn)), look2.leafFall, 0, 0]
    ])
  );
  return values;
}
var LOOKS_WGSL = (binding, count) => (
  /* wgsl */
  `
struct Paint { from_: vec3f, to: vec3f, letsFrom: vec3f, letsTo: vec3f }   // its colour and what it lets by, each from one to another
struct Look { paints: array<Paint, ${MATTERS}>, turns: f32, falls: f32 }
@group(1) @binding(${binding}) var<uniform> looks: array<Look, ${count}>;
fn colourOf(paint: Paint, at: f32) -> vec3f { return mix(paint.from_, paint.to, at); }
fn letsOf(paint: Paint, at: f32) -> vec3f { return mix(paint.letsFrom, paint.letsTo, at); }`
);

// src/arising/plants-wgsl.js
var NOBODY = 4294967295;
var PLANT = (
  /* wgsl */
  `
struct Plant { foot: vec3f, height: f32, crown: vec4f, stem: vec4f }   // the crown: its middle over the foot, its radii, its look; the stem: its radius, 1 if it is drawn, the share of its leaves that are out, how tall it has grown (1: all it will)
fn turned(v: vec3f) -> vec3f { return vec3f(v.x, v.y, -v.z); }
// how much of the light a metre of crown takes (a wide crown is thinner stuff than a narrow one)
fn crownTakes(radii: vec3f) -> f32 { return min(0.5, 1.2 / radii.x); }
// the metres of a crown (an ellipsoid: its radii) a ray from p, measured from the crown's middle, goes through
fn crownAhead(p: vec3f, way: vec3f, radii: vec3f) -> f32 {
  let e = p / radii;
  let l = way / radii;
  let a = dot(l, l);
  let b = dot(e, l);
  let d2 = b * b - a * (dot(e, e) - 1.0);
  if d2 <= 0.0 { return 0.0; }
  let d = sqrt(d2);
  return max(0.0, (d - b) / a) - max(0.0, (-d - b) / a);
}`
);
var SHADE_WGSL = (
  /* wgsl */
  `${NOISE}${PLANT}
@group(1) @binding(0) var<storage, read> plants: array<Plant>;
/** a plant as tall as it has grown, its crown and its trunk with it */
fn grownPlant(number: u32) -> Plant {
  var plant = plants[number];
  let t = max(plant.stem.w, 0.001);
  plant.height *= t;
  plant.crown = vec4f(plant.crown.xyz * t, plant.crown.w);
  plant.stem.x *= t;
  return plant;
}
struct Shade { @builtin(position) at: vec4f, @location(0) @interpolate(flat) plant: u32 }
@vertex fn vs(@builtin(vertex_index) id: u32, @builtin(instance_index) number: u32) -> Shade {
  let plant = grownPlant(number);
  let foot = turned(plant.foot).xz;
  let hidden = vec4f(2.0, 2.0, 2.0, 1.0);
  return Shade(select(boxOf(foot, plant.crown.y + 0.5, plant.height, id), hidden, plant.stem.y == 0.0 || plant.stem.w <= 0.0), number);
}
@fragment fn fs(v: Shade) -> @location(0) vec4f {
  let texel = floor(v.at.xy);
  let plant = grownPlant(v.plant);
  let size = texelAt(texel);
  let l = turned(sun.xyz);
  let p = turned(groundOf(texel)) - plant.foot;
  let around = p - vec3f(0.0, plant.crown.x, 0.0);
  let radii = plant.crown.yzy;
  // (the box knows no slope: ground far over or under the foot is met where it is)
  let metres = crownAhead(around, l, radii);
  var past = 1.0;
  if metres > 0.0 {
    // where the ray goes through the crown's middle, across the light: the gaps there move with the light
    let at = around - l * dot(around, l);
    let ax = normalize(cross(l, vec3f(0.0, 0.0, 1.0)));
    let q = vec2f(dot(at, ax), dot(at, cross(l, ax)));
    let salt = streamSalt(u32(abs(plant.foot.x * 64.0)), S_TREE_SHADE);
    var gaps = 0.65 * vnoise(q * 1.7, salt) + 0.35 * vnoise(q * 4.3, salt);
    gaps = mix(0.5, gaps, 1.0 - smoothstep(0.2, 0.6, size));
    past = exp(-crownTakes(radii) * mix(0.18, 1.0, plant.stem.z) * metres * 2.2 * smoothstep(0.1, 0.9, gaps));
  }
  let level = max(length(l.xz), 1e-3);
  let way = l.xz / level;
  let along = dot(-p.xz, way);
  let aside = abs(dot(-p.xz, vec2f(-way.y, way.x)));
  let stem = plant.stem.x;
  if along > -stem && p.y + along * l.y / level < plant.height {
    let soft = 0.5 * size + 0.0047 * max(along, 0.0) / level;
    past *= 1.0 - min(1.0, stem / soft) * (1.0 - smoothstep(max(stem - soft, 0.0), stem + soft, aside));
  }
  return vec4f(past);
}`
);
var SWAY = (
  /* wgsl */
  `
struct Swing { by: vec4f, turn: vec4f }   // how far what it grows from carries its base, and how high (y) its trunk holds it; its own turn
`
);
var SWAY_WGSL = (
  /* wgsl */
  `${PLANT}${SWAY}
@group(1) @binding(0) var<storage, read> plants: array<Plant>;
@group(1) @binding(1) var<storage, read> limbs: array<vec4f>;    // its base; 64 x (limbs back to its parent) + length
@group(1) @binding(2) var<storage, read> owners: array<u32>;     // each limb's plant; ${NOBODY}: nothing shows it
@group(1) @binding(3) var<storage, read_write> winds: array<vec2f>;
@group(1) @binding(4) var<storage, read_write> swings: array<Swing>;
fn bends(long_: f32, phase: f32, w: vec2f) -> vec3f {
  let beat = clock() * 5.0 * pow(long_, -0.6) + phase;
  let rise = 0.6 + 0.4 * sin(0.31 * beat + 2.0 * phase);
  let swing = vec3f(sin(beat), 0.8 * sin(beat * 0.77 + 1.0), sin(beat * 0.91 + 2.0));
  return 0.0065 * pow(long_, -0.7) * (0.6 * vec3f(w.y, 0.0, -w.x) + 0.8 * length(w) * rise * swing);
}
@compute @workgroup_size(64) fn winds_cs(@builtin(global_invocation_id) id: vec3u) {
  if id.x >= arrayLength(&plants) { return; }
  let blown = windAt(turned(plants[id.x].foot), 2.0);
  winds[id.x] = vec2f(blown.x, -blown.z);
}
fn turnOf(limb: i32, plant: u32) -> vec3f {
  let l = limbs[limb].w;
  return bends(l - 64.0 * floor(l / 64.0), fract(f32(limb) * 0.618034) * 6.283, winds[plant]);
}
@compute @workgroup_size(64) fn swings_cs(@builtin(global_invocation_id) id: vec3u) {
  if id.x >= arrayLength(&owners) { return; }
  let plant = owners[id.x];
  if plant == ${NOBODY}u { return; }
  var limb = i32(id.x);
  var p = limbs[limb].xyz;
  var back = i32(floor(limbs[limb].w / 64.0));
  var by = vec3f(0.0);
  for (var i = 1; i < 12 && back > 0; i++) {
    limb -= back;
    let l = limbs[limb];
    back = i32(floor(l.w / 64.0));
    let r = p - l.xyz;
    by += cross(turnOf(limb, plant), r) * min(length(r) / (l.w - 64.0 * f32(back)), 1.5);
    p = l.xyz;
  }
  swings[id.x] = Swing(vec4f(by, p.y), vec4f(turnOf(i32(id.x), plant), 0.0));
}`
);
var LIT = (
  /* wgsl */
  `
// Packed small: half a million may be in view (looking wide over the forest), and a phone has little room. What a leaf's
// pixels read is look and light alone: a tree is many leaves deep, and each read counts.
struct Lit {
  a: vec3f,       // one end, from the Eye
  way: u32,       // in halves: from it to the other, x and y
  rest: u32,      // in halves: the way's z; foliage: a pixel's size there; wood, in bytes: where in the bark's picture it starts
  widths: u32,    // in halves: half its width at each end as it is drawn
  sideA: u32,     // the way across it at each end (wayIn)
  sideB: u32,     // (foliage: how far its middle is from the Eye, in the order they are listed)
  // first 32 x its bark's picture + its own picture + 2, and 128 x (wood: its plant; foliage: its share of a pixel, of 65535);
  // wood: its colour (paintIn), the air before it, and metres over the plant's foot at a and up its strand, each / 64;
  // foliage: how it lies (threeIn: toward the sun, up, and its length)
  look: vec4u,
  // colours; wood: the sun's light at each end, the sky's at each;
  // foliage: what it shows of the sun's, of the sky's, what of the sun's it lets through, and the air before it
  light: vec4u,
}
fn wayOf(piece: u32) -> vec3f { return vec3f(unpack2x16float(lit[piece].way), unpack2x16float(lit[piece].rest).x); }
// a colour in one word: nine bits each, with one power of two between them
fn paintIn(c: vec3f) -> u32 {
  let high = clamp(max(c.x, max(c.y, c.z)), 1e-6, 60000.0);
  let power = clamp(floor(log2(high)) + 1.0, -15.0, 16.0);
  let n = vec3u(clamp(c * exp2(9.0 - power) + 0.5, vec3f(0.0), vec3f(511.0)));
  return n.x | (n.y << 9u) | (n.z << 18u) | (u32(power + 15.0) << 27u);
}
fn paintOut(p: u32) -> vec3f {
  return vec3f(vec3u(p, p >> 9u, p >> 18u) & vec3u(511u)) * exp2(f32(p >> 27u) - 24.0);
}
/** Three numbers of at most LIES_MOST either way, ten bits each. */
const LIES_MOST = 1.33;
fn threeIn(v: vec3f) -> u32 {
  let n = vec3u(clamp(v * (511.0 / LIES_MOST) + 511.5, vec3f(0.0), vec3f(1022.0)));
  return n.x | (n.y << 10u) | (n.z << 20u);
}
fn threeOut(p: u32) -> vec3f { return (vec3f(vec3u(p, p >> 10u, p >> 20u) & vec3u(1023u)) - 511.0) * (LIES_MOST / 511.0); }
fn folded(e: vec2f) -> vec2f { return (1.0 - abs(e.yx)) * select(vec2f(-1.0), vec2f(1.0), e >= vec2f(0.0)); }
fn wayIn(d: vec3f) -> u32 {
  let e = d.xz / (abs(d.x) + abs(d.y) + abs(d.z));
  return pack2x16snorm(select(folded(e), e, d.y >= 0.0));
}
fn wayOut(p: u32) -> vec3f {
  let e = unpack2x16snorm(p);
  let y = 1.0 - abs(e.x) - abs(e.y);
  let q = select(folded(e), e, y >= 0.0);
  return normalize(vec3f(q.x, y, q.y));
}`
);
var TINT = (
  /* wgsl */
  `
struct Piece {
  at_way: vec4f,       // where it starts, from the Eye; the way it goes, x
  way_width: vec4f,    // y and z; half its width at each end
  which: vec4u,        // its picture + 2 (1: wood, 0: a blade) and when it grows (bornAt); then, as floats, its phase (wood: its way at its end), its plant, its limb (-1: the trunk)
  on: vec4f,           // where it sits on its tuft (middle 0, outside 1); wood: the way it runs at its start, metres up its strand
}
/** what of a piece its last number says: which picture of bark it has, which of its plant's matters it is of */
fn barkOf(last: f32) -> u32 { return u32(last / 64.0) & 3u; }
fn matterOf(last: f32) -> u32 { return u32(last / 256.0); }
/** What each plant is coloured is the scene's (plant-looks.js). Its foliage is the first of its matters: that alone turns, and
 * falls. Whether a shoot is one of those that fall: */
fn sheds(look: u32, matter: u32, shoot: f32) -> bool { return matter == 0u && fract(shoot * 13.37) < looks[look].falls; }
/** how far a shoot of a plant that sheds its leaves is out: each opens in its own week and falls in its own */
fn opened(shoot: f32, season: Season) -> f32 { return smoothstep(0.7 * shoot, 0.7 * shoot + 0.3, season.leaf); }
struct Shoot { tint: vec3f, lets: vec3f, holds: f32 }   // its colour, what it lets through, how much snow it holds
/** A shoot now: its phase, its plant's chance, how far up the plant it is, how much it faces up. */
fn shootOf(look: u32, matter: u32, shoot: f32, own: f32, high: f32, up: f32, season: Season) -> Shoot {
  let paint = looks[look].paints[matter];
  var tint = colourOf(paint, own) * (0.6 + 0.8 * shoot);
  // light that comes through toward the eye, most when the light is behind
  var lets = letsOf(paint, own);
  // young leaves are pale and yellow
  if sheds(look, matter, shoot) { tint = mix(tint, tint * vec3f(1.55, 1.35, 1.1), season.young); }
  if looks[look].turns > 0.0 && matter == 0u {
    // (the year's turning ends with it: a shoot that does not fall stays brown while there is snow)
    let turns_ = select(max(season.turned, season.snow), season.turned, sheds(look, matter, shoot));
    // in autumn some shoots turn before others, those at the top first
    let late = 0.55 * fract(shoot * 7.31) + 0.35 * (1.0 - high);
    let turned_ = smoothstep(late * 0.8, late * 0.8 + 0.25, turns_);
    let at = fract(1.7 * own + 0.45 * shoot);
    let bright = 0.7 + 0.5 * shoot;
    tint = mix(tint, colourOf(looks[look].paints[1], at) * bright, turned_);
    lets = mix(lets, letsOf(looks[look].paints[1], at) * bright, turned_);
  }
  // snow lies on what holds it: the tops of the shoots that face up
  let holds = season.snow * smoothstep(-0.1, 0.7, up + 0.5 * (shoot - 0.5));
  return Shoot(mix(tint, vec3f(0.72, 0.76, 0.82), 0.72 * holds), lets, holds);
}`
);
var LIT_WGSL = (looks) => (
  /* wgsl */
  `${NOISE}${MIST}${RING}${PLANT}${SWAY}${LIT}${LOOKS_WGSL(10, looks)}${TINT}
@group(1) @binding(9) var<uniform> ring: Ring;
@group(1) @binding(0) var<storage, read> plants: array<Plant>;
@group(1) @binding(1) var<storage, read> limbs: array<vec4f>;    // its base; 64 x (limbs back to its parent) + length
@group(1) @binding(2) var<storage, read> winds: array<vec2f>;    // at each plant's foot (sway, above)
@group(1) @binding(3) var<storage, read> swings: array<Swing>;
@group(1) @binding(4) var<storage, read> pieces: array<Piece>;
@group(1) @binding(5) var<storage, read> runs: array<vec2u>;     // how many runs, how many pieces; then each run's first place among the lit, and its first piece
@group(1) @binding(6) var<storage, read_write> lit: array<Lit>;
@group(1) @binding(7) var lattice: texture_2d<f32>;
@group(1) @binding(8) var smoothly: sampler;
fn unpacked(n: f32) -> vec3f {
  let e = vec2f(floor(n / 4096.0), n - 4096.0 * floor(n / 4096.0)) / 4095.0 * 2.0 - 1.0;
  var d = vec3f(e.x, 1.0 - abs(e.x) - abs(e.y), e.y);
  if d.y < 0.0 {
    let folded = (1.0 - abs(d.zx)) * select(vec2f(1.0), vec2f(-1.0), d.xz < vec2f(0.0));
    d = vec3f(folded.x, d.y, folded.y);
  }
  return normalize(d);
}
// carries two points of one limb, a and b, as the wind w has its plant and the limb now
fn carry(a: ptr<function, vec3f>, b: ptr<function, vec3f>, limb: i32, foot: vec3f, tall: f32, w: vec2f, number: f32) {
  var high = vec2f((*a).y, (*b).y);
  if limb >= 0 {
    let l = limbs[limb];
    let swing = swings[limb];
    let long_ = l.w - 64.0 * floor(l.w / 64.0);
    let r = *a - l.xyz;
    let s = *b - l.xyz;
    high = vec2f(swing.by.w);
    *a += cross(swing.turn.xyz, r) * min(length(r) / long_, 1.5) + swing.by.xyz;
    *b += cross(swing.turn.xyz, s) * min(length(s) / long_, 1.5) + swing.by.xyz;
  }
  let up = clamp((high - foot.y) / tall, vec2f(0.0), vec2f(1.0));
  // the trunk: it gives to the wind and rocks in it, the taller the slower, a little across it too
  let rock = clock() * 6.5 / sqrt(max(tall, 1.0)) + number;
  let lean = (vec3f(w.x, 0.0, w.y) * (1.0 + 0.5 * sin(rock)) + vec3f(-w.y, 0.0, w.x) * 0.22 * sin(0.83 * rock + 1.7))
    * 0.0055 * tall;
  *a += lean * up.x * up.x;
  *b += lean * up.y * up.y;
}
/** when a piece starts to grow and when it is done, as heights of its plant, 0 to 1 */
fn bornAt(which: u32) -> vec2f { return vec2f(f32((which >> 5u) & 8191u), f32(which >> 18u)) / 8191.0; }
// A plant grows from its tips (trees.ts, grownTo), and nothing moves: wood lengthens to where the tip has come, and
// thickens with the years since; a leaf opens where the tip has just been. False: there is nothing of it yet.
fn grownTo(a: ptr<function, vec3f>, b: ptr<function, vec3f>, wide: ptr<function, vec2f>, leaf: bool, limb: i32,
  plant: Plant, born: vec2f) -> bool {
  let t = plant.stem.w;
  if t >= 1.0 { return true; }
  if t <= 0.0 { return false; }
  if limb == -2 {
    // (the roots go out as the trunk thickens)
    let girth = pow(t, 0.9);
    *a = plant.foot + girth * (*a - plant.foot);
    *b = plant.foot + girth * (*b - plant.foot);
    *wide *= girth;
    return true;
  }
  if t <= born.x { return false; }
  if leaf {
    // folded, it is narrow and hangs; a small plant's leaves are small
    let open = smoothstep(0.0, 0.05, t - born.x);
    let full = length(*b - *a);
    let long_ = min(full, 0.04 + t * max(0.45 * plant.height, full)) * open;
    let way = (*b - *a) / full;
    *b = *a + long_ * normalize(mix(normalize(0.5 * way - vec3f(0.0, 1.0, 0.0)), way, smoothstep(0.1, 0.9, open)));
    *wide = vec2f(0.5 * long_ * mix(0.2, 1.0, open));
    return long_ > 1e-4;
  }
  let come = clamp((t - born.x) / max(born.y - born.x, 1e-5), 0.0, 1.0);
  let ends = vec2f(born.x, mix(born.x, born.y, come));
  *b = mix(*a, *b, come);
  *wide = vec2f((*wide).x, mix((*wide).x, (*wide).y, come))
    * pow(clamp((t - ends) / max(1.0 - ends, vec2f(0.02)), vec2f(0.0), vec2f(1.0)), vec2f(0.9));
  return true;
}
struct Light { sun: vec3f, sky: vec3f, air: vec3f, round: vec3f }
// the light at a place of a piece: what the plant's own crown lets past (on: where a tuft's shoot sits; shoot: its phase)
fn lightAt(at: vec3f, plant: Plant, leaf: bool, on: vec3f, shoot: f32) -> Light {
  let foot = plant.foot;
  let crown = plant.crown;
  let grown = max(plant.stem.w, 0.02);
  let radii = vec3f(crown.y, crown.z, crown.y) * grown;
  let from_ = at - foot - vec3f(0.0, crown.x * grown, 0.0);
  let e = from_ / radii;
  let sunward = turned(lightWay());
  let deep = crownAhead(from_, sunward, radii) * select(0.6, 1.1 + 1.4 * shoot, leaf);   // (the shoots of a crown shade one another)
  let land = landPast(turned(at), at.y - foot.y);
  var past = land * exp(-crownTakes(radii) * mix(0.18, 1.0, plant.stem.z) * deep);
  let out_ = clamp(length(e), 0.0, 1.0);
  var open = mix(0.3, 1.0, out_ * out_) * (0.75 + 0.25 * clamp(e.y, -1.0, 1.0));
  var round_ = normalize(e / radii + vec3f(0.0, 0.15, 0.0));
  if leaf {
    // a tuft is round to the light: bright toward it, dark beneath and within, where its own shoots stand over it
    past *= mix(0.12, 1.0, smoothstep(-0.5, 0.65, dot(on, sunward)));
    open *= mix(0.4, 1.0, smoothstep(-0.7, 0.8, on.y));
    round_ = normalize(0.5 * round_ + on);
  }
  let place = turned(at);
  var sky = lightOn(turned(round_), 0.0, select(0.6 * open + 0.5, open, leaf), place);
  let sun = lightOn(vec3f(0.0, 1.0, 0.0), past, 0.0, place);
  if !leaf {
    // the sunlit meadow lights the wood from all round, most of it low down
    let meadow = lightOn(vec3f(0.0, 1.0, 0.0), land, 0.0, place) * max(sunward.y, 0.0);
    sky += meadow * vec3f(0.17, 0.18, 0.07) * exp(-max(at.y - foot.y, 0.0) / (0.6 * plant.height));
  }
  // both as they are after the air between (weathered is a multiple of the colour and a sum)
  // (a leaf hides nothing behind it, so the mist before it is mixed in here: mist.js)
  let mist = mistBefore(place);
  let dry = weathered(vec3f(0.0), place);
  let clear = (weathered(vec3f(1.0), place) - dry) * (1.0 - mist.a);
  let air = mix(dry, mist.rgb, mist.a);
  return Light(sun * clear, sky * clear, air, round_);
}
fn pieceOf(place: u32) -> u32 {
  var low = 1u;
  var high = runs[0].x;
  while low < high {
    let middle = (low + high + 1u) / 2u;
    if runs[middle].x <= place { low = middle; } else { high = middle - 1u; }
  }
  return runs[low].y + place - runs[low].x;
}
@compute @workgroup_size(64) fn lit_cs(@builtin(global_invocation_id) id: vec3u) {
  if id.x >= runs[0].y { return; }
  let piece = pieces[pieceOf(id.x)];
  let tree = bitcast<f32>(piece.which.z);
  let number = u32(tree);
  let limb = i32(bitcast<f32>(piece.which.w));
  let picture = i32(piece.which.x & 31u) - 2;
  let matter = matterOf(piece.on.w);
  let leaf = picture >= 0;
  let shoot = bitcast<f32>(piece.which.y);
  let plant = plants[number];
  let foot = plant.foot;
  let crown = plant.crown;
  let w = winds[number];
  var a = piece.at_way.xyz;
  var b = a + vec3f(piece.at_way.w, piece.way_width.xy);
  // where its middle is, carried by the trunk alone: what limbs and shoots do each by themselves would change their order
  var held = 0.5 * (a + b);
  var same = held;
  carry(&held, &same, -1, foot, plant.height, w, fract(tree * 0.618) * 6.283);
  carry(&a, &b, limb, foot, plant.height, w, fract(tree * 0.618) * 6.283);
  var halves = piece.way_width.zw;
  if leaf {
    b += 0.011 * length(w) * length(b - a) * sin(clock() * vec3f(6.1, 7.3, 5.2) + 40.0 * shoot + vec3f(0.0, 2.0, 4.0));
  }
  // (nothing of it is there yet: it is drawn nowhere)
  if !grownTo(&a, &b, &halves, leaf, limb, plant, bornAt(piece.which.x)) { lit[id.x] = Lit(); return; }
  let season = seasonNow();
  let look = u32(crown.w);
  if leaf && sheds(look, matter, shoot) {
    let out = opened(shoot, season);
    if out <= 0.0 { lit[id.x] = Lit(); return; }
    b = a + (b - a) * out;
    halves *= out;
  }
  let mid = 0.5 * (a + b);
  let far = length(mid);
  let px = pixelSize() * far;
  let toEye = -mid / far;
  let sunward = turned(lightWay());
  let own = fract(tree * 0.754877);
  var tint: vec3f;
  var through = vec3f(0.0);
  if leaf {
    let shoots = shootOf(look, matter, shoot, own, clamp((mid.y - foot.y) / plant.height, 0.0, 1.0), piece.on.y, season);
    tint = shoots.tint;
    let holds = shoots.holds;
    let lets = shoots.lets;
    through = lets * (1.0 - holds) * (0.25 + 1.6 * pow(max(dot(-toEye, sunward), 0.0), 4.0));
  } else if picture == -2 && matter == 0u {
    // a blade is straw at its foot and green above, until it dries with the year
    let living = colourOf(looks[look].paints[0], own);
    let green = mix(living, colourOf(looks[look].paints[1], own), looks[look].turns * max(season.turned, season.snow));
    tint = mix(vec3f(0.20, 0.17, 0.065), green, smoothstep(0.05, 0.4, (mid.y - foot.y) / plant.height));
  } else { tint = colourOf(looks[look].paints[matter], own); }
  let which = 32u * barkOf(piece.on.w) + u32(picture + 2);
  var sideA: vec3f;
  var sideB: vec3f;
  var wide = halves;
  var o: Lit;
  if leaf {
    // one under two pixels wide is drawn two wide, and thinner by as much
    let k = max(1.0, px / halves.x);
    sideA = normalize(cross(b - a, toEye) + vec3f(1e-6, 0.0, 0.0));
    sideB = sideA;
    var one = lightAt(mid, plant, true, piece.on.xyz, shoot);
    // (a leaf is lit by itself, as what is solid is by its depth: attention.js; and more, for its shoots shade one another)
    let ringed = 1.0 + mix(5.0, 2.2, ring.dark) * ringLight(ringAt(turned(mid), ring), ring);
    one.sun *= ringed;
    one.sky *= ringed;
    a = mid + (a - mid) * k;
    b = mid + (b - mid) * k;
    wide = vec2f(halves.x * k);
    // How it lies. At each pixel its face is across f.x + along f.y + middle, f from its picture, made a unit long; its light
    // asks only how far that is toward the sun and up. So those are worked out here, once, for each of the three, and what
    // its length needs: a pixel has nine numbers to add up, not five ways to unpack and turn.
    let across = 0.8 * sideA;
    let along = 0.8 * cross(toEye, sideA);
    let middle = 0.45 * toEye + 0.7 * one.round;
    let share = pack2x16unorm(vec2f(1.0 / (k * k), 0.0));
    o.look = vec4u(which + 128u * share, threeIn(vec3f(dot(across, sunward), dot(along, sunward), dot(middle, sunward))),
      threeIn(vec3f(across.y, along.y, middle.y)), threeIn(vec3f(dot(across, middle), dot(along, middle), dot(middle, middle))));
    o.light = vec4u(paintIn(tint * one.sun), paintIn(tint * one.sky), paintIn(through * one.sun), paintIn(one.air));
    o.rest = pack2x16float(vec2f(0.0, px));
  } else {
    let one = lightAt(a, plant, false, piece.on.xyz, shoot);
    let two = lightAt(b, plant, false, piece.on.xyz, shoot);
    sideA = normalize(cross(piece.on.xyz, normalize(-a)) + vec3f(1e-6, 0.0, 0.0));
    sideB = normalize(cross(unpacked(shoot), normalize(-b)) + vec3f(1e-6, 0.0, 0.0));
    o.look = vec4u(which + 128u * number, paintIn(tint), paintIn(0.5 * (one.air + two.air)),
      pack2x16snorm(vec2f(a.y - foot.y, piece.on.w % 64.0) / 64.0));
    o.light = vec4u(paintIn(one.sun), paintIn(two.sun), paintIn(one.sky), paintIn(two.sky));
    o.rest = pack4x8unorm(vec4f(0.0, 0.0, fract(vec2f(0.618, 0.754877) * (tree + 7.0 * f32(limb + 1)))));
  }
  let way = b - a;
  o.a = a;
  o.way = pack2x16float(way.xy);
  o.rest |= pack2x16float(vec2f(way.z, 0.0));
  o.widths = pack2x16float(wide);
  o.sideA = wayIn(sideA);
  o.sideB = select(wayIn(sideB), bitcast<u32>(select(far, length(held), plant.stem.w >= 1.0)), leaf);
  lit[id.x] = o;
}`
);
var WOOD_PLACES_WGSL = (
  /* wgsl */
  `
@group(0) @binding(0) var<storage, read> runs: array<vec4u>;   // how many runs, how many of wood; then each run's first place here, its first of the wood, and what a piece's number is off its place among the lit
@group(0) @binding(1) var<storage, read> wood: array<u32>;     // the pieces that are wood, by number
@group(0) @binding(2) var<storage, read_write> places: array<u32>;
@compute @workgroup_size(64) fn places_cs(@builtin(global_invocation_id) id: vec3u) {
  if id.x >= runs[0].y { return; }
  var low = 1u;
  var high = runs[0].x;
  while low < high {
    let middle = (low + high + 1u) / 2u;
    if runs[middle].x <= id.x { low = middle; } else { high = middle - 1u; }
  }
  places[id.x] = wood[runs[low].y + id.x - runs[low].x] - runs[low].z;
}`
);
var LEAF_HIDES = 12;
var PLANTS_WGSL = (
  /* wgsl */
  `${NOISE}${LIT}
@group(1) @binding(0) var<storage, read> lit: array<Lit>;
@group(1) @binding(1) var foliage: texture_2d_array<f32>;
@group(1) @binding(2) var bark: texture_2d_array<f32>;
@group(1) @binding(3) var smoothly: sampler;
@group(1) @binding(4) var repeating: sampler;
@group(1) @binding(5) var<uniform> outline: array<vec4f, 64>;   // two corners each, eight a picture
@group(1) @binding(6) var<storage, read> places: array<u32>;    // where each piece of wood is among the lit
fn turned(v: vec3f) -> vec3f { return vec3f(v.x, v.y, -v.z); }

struct Corner {
  @builtin(position) @invariant position: vec4f,
  @location(0) at: vec3f,                        // foliage: in its picture; wood: across (metres), up the plant; how far from end a to end b
  @location(1) @interpolate(flat) piece: u32,
  @location(2) @interpolate(flat) picture: i32,  // (given, for a pixel to have it before it reads the piece)
}
/** A leaf is all at one depth, its middle's: the pieces are listed by that, so a leaf hides only what it would be painted
 * over (lit_cs keeps that order in the wind). By the depth of each pixel two that cross hid parts of each other against that order, in specks. */
fn leafDepth(number: u32) -> f32 {
  let far = bitcast<f32>(lit[number].sideB);
  return far / (far + 50.0);   // (clipOf)
}
fn pictureOf(number: u32) -> i32 { return i32(lit[number].look.x & 31u) - 2; }
fn outlineAt(picture: i32, id: u32) -> vec2f {
  let two = outline[4u * u32(picture) + id / 2u];
  return select(two.zw, two.xy, (id & 1u) == 0u);
}
/** A leaf's square is half empty, so where leaves are some pixels wide each is drawn in its picture's outline, eight corners
 * for a strip (plant-pieces.ts, outlineOf), let out by what the picture's smaller sizes blur. (As
 * clipOf leaves no depth to divide by, a picture is stretched flat over each triangle: eight corners follow it closer.) */
fn leafCorner(id: u32, number: u32) -> Corner {
  let l = &lit[number];
  let picture = pictureOf(number);
  if picture < 0 { return cornerOf(min(id, 3u), number); }
  let way = wayOf(number);
  let a = (*l).a;
  let wide = unpack2x16float((*l).widths).x;
  let ray = normalize(a + 0.5 * way);
  let small = min(2.0 * wide, length(way - ray * dot(way, ray))) / unpack2x16float((*l).rest).y;   // its shorter side, in pixels
  let from_ = outlineAt(picture, id) - 0.5;
  let uv = clamp(from_ + sign(from_) * 2.5 / max(small, 1.0), vec2f(-0.5), vec2f(0.5)) + 0.5;
  let at = a + way * (1.0 - uv.y) + wayOut((*l).sideA) * (2.0 * uv.x - 1.0) * wide;
  var clip = clipOf(turned(at));
  if clip.z < 1.0 { clip.z = leafDepth(number); }
  return Corner(clip, vec3f(uv, 1.0 - uv.y), number, picture);
}
@vertex fn leaf_vs(@builtin(vertex_index) id: u32, @builtin(instance_index) number: u32) -> Corner { return leafCorner(id, number); }
fn cornerOf(id: u32, number: u32) -> Corner {
  let c = vec2f(select(1.0, -1.0, (id & 1u) == 0u), f32(id >> 1u));
  let l = &lit[number];
  let way = wayOf(number);
  let end = (*l).a + way * c.y;
  let wide = unpack2x16float((*l).widths)[id >> 1u];
  let picture = pictureOf(number);
  let side = wayOut(select((*l).sideB, (*l).sideA, c.y < 0.5 || picture >= 0));
  var across = c.x * wide;
  var uv = vec2f(0.5 + 0.5 * c.x, 1.0 - c.y);
  if picture < 0 {
    let px = pixelSize() * length((*l).a + 0.5 * way);
    across = c.x * (max(wide, 0.5 * px) + 0.5 * px);
    let up = 64.0 * unpack2x16snorm((*l).look.w);
    uv = vec2f(across, select(up.y + c.y * length(way), up.x + c.y * way.y, picture == -2));
  }
  var clip = clipOf(turned(end + side * across));
  if picture >= 0 && clip.z < 1.0 { clip.z = leafDepth(number); }
  return Corner(clip, vec3f(uv, c.y), number, picture);
}
@vertex fn vs(@builtin(vertex_index) id: u32, @builtin(instance_index) number: u32) -> Corner { return cornerOf(id, number); }
@vertex fn wood_vs(@builtin(vertex_index) id: u32, @builtin(instance_index) k: u32) -> Corner { return cornerOf(id, places[k]); }
// What hides the leaves behind it: the depth of a leaf where it is whole, laid down before any leaf is lit. A tree is many
// leaves deep, and each was lit and then painted over. Only for leaves some pixels wide: a small one is whole nowhere.
@vertex fn hiding_vs(@builtin(vertex_index) id: u32, @builtin(instance_index) number: u32) -> Corner {
  let l = &lit[number];
  let small = unpack2x16float((*l).widths).x < ${LEAF_HIDES}.0 * unpack2x16float((*l).rest).y;
  if small || pictureOf(number) < 0 { return Corner(vec4f(2.0, 2.0, 2.0, 1.0), vec3f(0.0), number, 0); }
  return leafCorner(id, number);
}
@fragment fn hiding(c: Corner) -> @location(0) vec4f {
  if textureSample(foliage, smoothly, c.at.xy, c.picture).a < WHOLE { discard; }
  return vec4f(0.0);   // (never written: the pipeline takes its depth alone, but Safari wants a colour)
}
/** what a pixel of wood reads of its piece */
struct Seen {
  uv: vec2f,
  picture: i32,
  tint: vec3f,
  widths: vec3f,       // half its width, a pixel, the share of it that is there
  sun: vec3f,          // both lights as they are after the air between, and the air's own
  sky: vec3f,
  air: vec3f,
  side: vec3f,
  up: vec3f,
  toEye: vec3f,
  skin: vec4f,         // where in the bark's picture it starts, which one, its number
  high: f32,           // metres over the plant's foot
}
fn seenAt(c: Corner) -> Seen {
  let l = &lit[c.piece];
  let t = c.at.z;
  let way = wayOf(c.piece);
  let look = (*l).look;
  let light = (*l).light;
  var v: Seen;
  v.uv = c.at.xy;
  v.picture = c.picture;
  v.tint = paintOut(look.y);
  v.sun = mix(paintOut(light.x), paintOut(light.y), t);
  v.sky = mix(paintOut(light.z), paintOut(light.w), t);
  v.air = paintOut(look.z);
  v.side = mix(wayOut((*l).sideA), wayOut((*l).sideB), t);
  let at = (*l).a + way * t;
  v.toEye = -normalize(at);
  v.up = cross(v.toEye, v.side);
  let px = pixelSize() * length((*l).a + 0.5 * way);
  let ends = unpack2x16float((*l).widths);
  let wide = mix(ends.x, ends.y, t);
  let least = max(wide, 0.5 * px);
  v.widths = vec3f(least, px, wide / least);
  v.high = 64.0 * unpack2x16snorm(look.w).x + t * way.y;
  v.skin = vec4f(unpack4x8unorm((*l).rest).zw, f32((look.x >> 5u) & 3u), f32(look.x >> 7u));
  return v;
}
// what is so much a leaf's is wholly its: what is behind it is not drawn
const WHOLE = 0.9;
// what a leaf shows: its light, and the share of the pixel it covers (it is lit alike all over, and lies one way: lit_cs)
fn leafSeen(piece: u32, texel: vec4f) -> vec4f {
  let look = lit[piece].look;
  let share = min(texel.a / WHOLE, 1.0) * f32(look.x >> 7u) / 65535.0;
  if share < 0.004 { return vec4f(0.0); }
  let light = lit[piece].light;
  let t = texel.rgb / max(texel.a, 1e-4);
  let f = vec3f(t.gb * 2.0 - 1.0, 1.0);
  let long = threeOut(look.w);
  let unit = inverseSqrt(max(0.64 * dot(f.xy, f.xy) + 2.0 * dot(f.xy, long.xy) + long.z, 1e-3));
  let face = dot(f, threeOut(look.y)) * unit;
  let up = dot(f, threeOut(look.z)) * unit;
  let col = (0.45 + 0.9 * t.r) * (paintOut(light.x) * max(0.85 * face + 0.15, 0.0) + paintOut(light.y) * (0.85 + 0.3 * up))
    + paintOut(light.z) * t.r * (0.6 - 0.4 * face);
  return vec4f(finished(col, paintOut(light.w)), share);
}
fn woodShare(v: Seen) -> f32 {
  var rim = v.widths.x;
  if v.picture == -1 && v.widths.x > 4.0 * v.widths.y {
    // its outline is the bark's: in at the furrows, out at the plates
    let q = vec2f(sign(v.uv.x) * 1.5708 * v.widths.x, v.uv.y) / vec2f(${BARK_M[0]}, ${BARK_M[1]});
    rim -= min(0.03, 0.14 * v.widths.x) * (1.0 - textureSampleLevel(bark, repeating, q + v.skin.xy, i32(v.skin.z), 2.0).z);
  }
  return clamp((rim - abs(v.uv.x)) / v.widths.y + 0.5, 0.0, 1.0) * v.widths.z;
}
fn woodSeen(v: Seen, skin: vec4f, closer: vec4f) -> vec3f {
  let sunward = turned(lightWay());
  let x = clamp(v.uv.x / v.widths.x, -1.0, 1.0);
  let round_ = sqrt(max(1.0 - x * x, 0.0));
  var n = normalize(normalize(v.side) * x + normalize(v.toEye) * round_);
  if v.picture == -2 {
    // a blade is thin: what does not light its face comes through it (low in the clump the others shade it)
    return v.tint * smoothstep(-0.9, 1.3, v.uv.y)
      * (v.sun * (0.35 + 0.5 * abs(dot(n, sunward))) + v.sky * (0.85 + 0.25 * n.y));
  }
  // bark: its ridges, plates and cracks, lit by the way they face (bark-wgsl.js)
  let q = vec2f(asin(x) * v.widths.x, v.uv.y);
  let f = (skin.xy - 0.5) * 2.0 + (closer.xy - 0.5) * 0.7;
  let high = skin.z;
  let stout = smoothstep(0.02, 0.12, v.widths.x);
  let along = normalize(v.up);
  let about = normalize(v.side) * round_ - normalize(v.toEye) * x;
  n = normalize(n * 0.75 + (about * f.x + along * f.y) * mix(0.6, 1.15, stout));
  // grey plates, some paler, rust where they have flaked, near black in the furrows; lichen, and moss low down
  let salt = streamSalt(u32(v.skin.w), S_TREE_BARK);
  let patch_ = vnoise(q * vec2f(5.0, 3.2) + 9.0, salt);
  let tone = skin.w + 0.5 * (closer.w - 0.5);
  if v.skin.z > 2.5 {
    // a birch: chalk white, black in its marks, pink where a sheet has curled away; greyer and rough at its foot, and
    // its young wood brown
    var paper = mix(vec3f(0.04, 0.034, 0.03), v.tint * (0.86 + 0.28 * patch_), smoothstep(0.2, 0.75, high));
    paper = mix(paper, vec3f(0.54, 0.35, 0.25), 0.75 * skin.w);
    let old = 1.0 - smoothstep(0.1, 1.0, v.high + 1.3 * (patch_ - 0.5));
    paper = mix(paper, vec3f(0.085, 0.072, 0.062) * (0.5 + closer.z), 0.4 * old * stout);
    paper = mix(vec3f(0.095, 0.062, 0.045), paper, smoothstep(0.014, 0.042, v.widths.x));
    return paper * (v.sun * max(dot(n, sunward), 0.0) + v.sky * (0.85 + 0.25 * n.y));
  }
  // (the pine's flakes and the cedar's are the redder)
  let rust = select(vec3f(0.150, 0.112, 0.076), vec3f(0.200, 0.112, 0.074), v.skin.z != 1.0);
  var col = v.tint * (0.66 + 0.7 * skin.w);
  col = mix(col, rust, 0.7 * smoothstep(0.52, 0.8, tone) * (1.0 - smoothstep(0.45, 0.75, high)));
  col *= 0.6 + 0.8 * closer.z;
  let lichen = smoothstep(0.5, 0.72, patch_ + 0.35 * (closer.z - 0.5)) * smoothstep(0.4, 0.7, high);
  col = mix(col, vec3f(0.255, 0.275, 0.240), 0.5 * lichen * stout);
  let moss = (1.0 - smoothstep(0.0, 0.75, v.high + 1.1 * (patch_ - 0.5))) * smoothstep(0.1, 0.8, n.y + 0.9 * patch_);
  col = mix(col, vec3f(0.125, 0.140, 0.016) * (0.6 + 0.8 * closer.z), 0.85 * moss * stout);
  col *= mix(vec3f(0.22, 0.170, 0.135), vec3f(1.12), smoothstep(0.05, 0.62, high));
  return col * (v.sun * max(dot(n, sunward), 0.0) + v.sky * (0.85 + 0.25 * n.y));
}
struct Skin { skin: vec4f, closer: vec4f }
const BARK_SHARP = 0.6155722;   // 2^-0.7: the bark is read a little finer than its pixels
fn barkAt(v: Seen) -> vec2f {
  let q = vec2f(asin(clamp(v.uv.x / max(v.widths.x, 1e-6), -1.0, 1.0)) * v.widths.x, v.uv.y);
  return q / vec2f(${BARK_M[0]}, ${BARK_M[1]}) + v.skin.xy;
}
@diagnostic(off, derivative_uniformity) fn skinOf(v: Seen) -> Skin {
  let at = barkAt(v);
  let which = i32(v.skin.z);
  return Skin(textureSampleBias(bark, repeating, at, which, -0.7), textureSample(bark, repeating, at * 3.3 + 0.37, which));
}
fn finished(col: vec3f, air: vec3f) -> vec3f { return shown(byNight(col) + air); }
// the solid wood, which hides what is behind it; its edges and its thin twigs are blended after
@fragment fn solid(c: Corner) -> @location(0) vec4f {
  let v = seenAt(c);
  let s = skinOf(v);
  if woodShare(v) <= 0.99 { discard; return vec4f(0.0); }
  return vec4f(finished(woodSeen(v, s.skin, s.closer), v.air), 1.0);
}
// (it blends and writes no depth, so a pixel with nothing to show gives nothing and stops there: a good part of a leaf's
// square is empty. Leaf or wood is the same over a whole piece, so a texture read behind that branch has its neighbours)
@fragment @diagnostic(off, derivative_uniformity) fn blended(c: Corner) -> @location(0) vec4f {
  var col: vec3f;
  var share: f32;
  if c.picture >= 0 {
    let texel = textureSample(foliage, smoothly, c.at.xy, c.picture);
    if texel.a < 0.004 { return vec4f(0.0); }
    let seen = leafSeen(c.piece, texel);
    share = seen.a;
    col = seen.rgb;
  } else {
    let v = seenAt(c);
    let on = barkAt(v);
    let x = dpdx(on);
    let y = dpdy(on);
    share = woodShare(v);
    // (what is whole is drawn already: only an edge or a thin twig goes on)
    if share > 0.99 || share < 0.004 { return vec4f(0.0); }
    let which = i32(v.skin.z);
    let s = Skin(textureSampleGrad(bark, repeating, on, which, x * BARK_SHARP, y * BARK_SHARP),
      textureSampleGrad(bark, repeating, on * 3.3 + 0.37, which, x * 3.3, y * 3.3));
    col = finished(woodSeen(v, s.skin, s.closer), v.air);
  }
  return vec4f(col * share, share);
}`
);
var PICTURED = "struct Pictured { foot: vec3f, half: f32, tall: f32, middle: f32, radii: vec2f, grown: vec4f }";
var PICTURED_ROW = 12;
var ASIDE = 0.06;
var TREE_PICTURE_WGSL = (side, looks) => (
  /* wgsl */
  `${PLANT}${LOOKS_WGSL(5, looks)}${TINT}
${PICTURED}
@group(1) @binding(0) var<storage, read> pieces: array<Piece>;
@group(1) @binding(1) var<storage, read> plants: array<Plant>;
@group(1) @binding(2) var<storage, read> rows: array<Pictured>;
@group(1) @binding(3) var foliage: texture_2d_array<f32>;
@group(1) @binding(4) var smoothly: sampler;
struct Corner { @builtin(position) at: vec4f, @location(0) uv: vec2f, @location(1) @interpolate(flat) picture: i32,
  @location(2) @interpolate(flat) tint: vec4f }   // (and the share of its width that is there)
@vertex fn vs(@builtin(vertex_index) id: u32, @builtin(instance_index) number: u32) -> Corner {
  let row = rows[id / 4u];
  let c = vec2f(select(1.0, -1.0, (id & 1u) == 0u), f32((id >> 1u) & 1u));
  let piece = pieces[number];
  let tree = bitcast<f32>(piece.which.z);
  let picture = i32(piece.which.x & 31u) - 2;
  let matter = matterOf(piece.on.w);
  let shoot = bitcast<f32>(piece.which.y);
  let look = u32(plants[u32(tree)].crown.w);
  let own = fract(tree * 0.754877);
  let season = seasonNow();
  let leaf = picture >= 0;
  let away = normalize(row.foot.xz);
  let across = vec2f(-away.y, away.x);
  let from_ = piece.at_way.xyz - row.foot;
  let a = vec2f(dot(from_.xz, across), from_.y);
  var way = vec2f(dot(vec2f(piece.at_way.w, piece.way_width.y), across), piece.way_width.x);
  var halves = piece.way_width.zw;
  if leaf && sheds(look, matter, shoot) {
    let out = opened(shoot, season);
    if out <= 0.0 { return Corner(vec4f(2.0, 2.0, 2.0, 1.0), vec2f(0.0), 0, vec4f(0.0)); }
    way *= out;
    halves *= out;
  }
  let px = 2.0 * row.half / ${side}.0;
  let wide = select(mix(halves.x, halves.y, c.y), halves.x, leaf);
  let least = max(wide, select(0.5, 1.0, leaf) * px);
  var tint = colourOf(looks[look].paints[matter], own) * 0.6;
  if leaf {
    let high = clamp((a.y + 0.5 * way.y) / plants[u32(tree)].height, 0.0, 1.0);
    // (a tuft is dark beneath and within)
    tint = shootOf(look, matter, shoot, own, high, piece.on.y, season).tint * mix(0.35, 1.0, smoothstep(-0.7, 0.8, piece.on.y));
  }
  let side = normalize(vec2f(way.y, -way.x) + vec2f(1e-5, 0.0));
  let p = a + way * c.y + side * c.x * least;
  return Corner(vec4f(p.x / row.half, 2.0 * p.y / row.tall - 1.0, 0.0, 1.0),
    select(vec2f(c.x, 0.0), vec2f(0.5 + 0.5 * c.x, 1.0 - c.y), leaf), picture, vec4f(tint, wide / least));
}
@fragment fn fs(c: Corner) -> @location(0) vec4f {
  let texel = textureSample(foliage, smoothly, c.uv, max(c.picture, 0));
  var share = c.tint.a;
  var col = c.tint.rgb;
  if c.picture >= 0 {
    share *= texel.a;
    col *= 0.45 + 0.9 * texel.r / max(texel.a, 1e-4);
  } else { col *= 0.55 + 0.45 * sqrt(max(1.0 - c.uv.x * c.uv.x, 0.0)); }
  return vec4f(sqrt(col) * share, share);   // (its root: eight bits hold the dark better)
}`
);

// src/arising/plants-added.js
var PLANT2 = 12;
var PIECE2 = 16;
function joined(a, b) {
  const out = (
    /** @type {T} */
    new /** @type {any} */
    a.constructor(a.length + b.length)
  );
  out.set(a);
  out.set(b, a.length);
  return out;
}
var firsts = (a, b) => joined(
  a,
  b.subarray(1).map((x) => x + a[a.length - 1])
);
var farOf = (plants, i) => Math.hypot(...plants.subarray(i * PLANT2, i * PLANT2 + 3));
function together(file, more) {
  const [count, limbs, start] = [file.behind.length, file.limbs.length / 4, file.all.first[file.behind.length]];
  const data = more.all.data.slice();
  for (let at2 = 0; at2 < data.length; at2 += PIECE2) {
    data[at2 + 10] += count;
    if (data[at2 + 11] >= 0) data[at2 + 11] += limbs;
  }
  return {
    ...{ count, late: file.late, sizes: file.sizes },
    plants: joined(file.plants, more.plants),
    reach: joined(file.reach, more.reach),
    starts: joined(file.starts, more.starts),
    behind: joined(file.behind, more.behind),
    first: firsts(file.all.first, more.all.first),
    firstWood: firsts(file.wood.first, more.wood.first),
    owners: joined(
      file.owners,
      more.owners.map((plant) => plant === NOBODY ? NOBODY : plant + count)
    ),
    ceiling: Math.max(file.ceiling, more.ceiling),
    /** the first of the file's plants that is nearer than each added one: it is drawn before that */
    before: Array.from({ length: more.behind.length }, (_, i) => {
      const far2 = farOf(more.plants, i);
      let [low, high] = [0, count];
      while (low < high) {
        const middle = low + high >> 1;
        if (farOf(file.plants, middle) > far2) low = middle + 1;
        else high = middle;
      }
      return low;
    }),
    more: { pieces: data, wood: more.wood.numbers.map((n) => n + start), limbs: more.limbs }
  };
}
function inOrder(runs, count, before2) {
  const own2 = [];
  const added = [];
  for (const [a, b] of runs) {
    if (a < count) own2.push([a, Math.min(b, count)]);
    for (let i = Math.max(a, count); i < b; i++) added.push(i);
  }
  const out = [];
  for (let [a, b] of own2) {
    while (added.length > 0 && before2[added[0] - count] < b) {
      const at2 = Math.max(a, before2[added[0] - count]);
      if (at2 > a) out.push([a, at2]);
      const i = (
        /** @type {number} */
        added.shift()
      );
      out.push([i, i + 1]);
      a = at2;
    }
    if (b > a) out.push([a, b]);
  }
  return [...out, ...added.map((i) => [i, i + 1])];
}

// src/arising/worker.js
async function ask(name, doing, asked) {
  const worker = new Worker(new URL(`./${name}.js?v=2639b971`, import.meta.url), { type: "module" });
  try {
    const reply = new Promise((resolve, reject) => {
      worker.onmessage = ({ data }) => resolve(data);
      worker.onmessageerror = () => reject(new Error(`${doing}: unreadable reply from ${name}.js.`));
      worker.onerror = (event) => {
        const why = event.message || `${name}.js did not load`;
        reject(new Error(`${doing}: ${why} (${event.filename ?? ""}:${event.lineno ?? ""}). Reload the page.`));
      };
      worker.postMessage(asked);
    });
    return await waitFor(`${doing} (${name}.js)`, reply);
  } finally {
    worker.terminate();
  }
}

// src/arising/plants-laid.js
var PLANT3 = 12;
var PIECE3 = 16;
var MOST2 = 4;
function dealt(parts, each) {
  const out = Float32Array.from(parts[0]);
  const count = out.length / each;
  for (let i = 0; i < count; i++) {
    const part2 = parts[i % parts.length];
    for (let k = i * each; k < (i + 1) * each; k++) out[k] = part2[k];
  }
  return out;
}
function shownOnes(parts, behind, limbs) {
  const count = behind.length;
  const first = new Uint32Array(count + 1);
  for (let i = 0; i < count; i++) {
    const own2 = parts[i % parts.length].first;
    first[i + 1] = first[i] + (behind[i] ? 0 : own2[i + 1] - own2[i]);
  }
  const data = new Float32Array(PIECE3 * first[count]);
  for (let i = 0; i < count; i++) {
    if (first[i + 1] === first[i]) continue;
    const part2 = parts[i % parts.length];
    data.set(part2.data.subarray(PIECE3 * part2.first[i], PIECE3 * part2.first[i + 1]), PIECE3 * first[i]);
    const base = limbs[i % parts.length];
    if (base === 0) continue;
    for (let limb = PIECE3 * first[i] + 11; limb < PIECE3 * first[i + 1]; limb += PIECE3)
      if (data[limb] >= 0) data[limb] += base;
  }
  return { data, first };
}
function woodOf(parts, behind, shown) {
  const first = new Uint32Array(behind.length + 1);
  for (let i = 0; i < behind.length; i++) {
    const own2 = parts[i % parts.length].firstWood;
    first[i + 1] = first[i] + (behind[i] ? 0 : own2[i + 1] - own2[i]);
  }
  const numbers = new Uint32Array(first[behind.length]);
  for (let i = 0; i < behind.length; i++) {
    const part2 = parts[i % parts.length];
    const from = part2.firstWood[i];
    for (let k = first[i]; k < first[i + 1]; k++)
      numbers[k] = part2.wood[from + k - first[i]] - part2.first[i] + shown[i];
  }
  return { numbers, first };
}
function hiding({ plants, reach }, land) {
  const behind = new Uint8Array(plants.length / PLANT3);
  let ceiling = 0;
  for (let i = 0; i < behind.length; i++) {
    const [x, y, z, height] = plants.subarray(i * PLANT3, i * PLANT3 + 4);
    if (plants[i * PLANT3 + 9] === 0) continue;
    const [out, up] = reach.subarray(2 * i, 2 * i + 2);
    const sway = 0.02 * height;
    behind[i] = land.hides(x, -z, out + sway, y + up + sway) ? 1 : 0;
    if (behind[i]) continue;
    ceiling = Math.max(ceiling, Math.atan2(y + 1.05 * up, Math.max(Math.hypot(x, z) - out, 0.01)));
  }
  return { behind, ceiling };
}
async function layPlants(asked, { few = false } = {}) {
  const of = few ? 1 : Math.max(1, Math.min(MOST2, navigator.hardwareConcurrency - 1));
  const answers = await Promise.all(
    Array.from(
      { length: of },
      (_, at2) => ask("plant-pieces", "Laying out the plants", {
        ...asked,
        share: { at: at2, of },
        pictures: at2 === 0 && !few
      })
    )
  );
  const parts = answers.map(({ laid }) => laid);
  const plants = dealt(
    parts.map((part2) => part2.plants),
    PLANT3
  );
  const reach = dealt(
    parts.map((part2) => part2.reach),
    2
  );
  const { behind, ceiling } = hiding({ plants, reach }, ground(asked.heights, asked.eye));
  let held = 0;
  const bases = parts.map((part2) => {
    held += part2.owners.length;
    return held - part2.owners.length;
  });
  const limbs = new Float32Array(4 * held);
  const owners = new Uint32Array(held);
  for (const [k, part2] of parts.entries()) {
    limbs.set(part2.limbs, 4 * bases[k]);
    for (const [i, plant] of part2.owners.entries()) owners[bases[k] + i] = behind[plant] ? NOBODY : plant;
  }
  const { starts, late, sizes } = parts[0];
  const all = shownOnes(
    parts.map(({ pieces: data, first }) => ({ data, first })),
    behind,
    bases
  );
  return {
    ...{ plants, reach, starts, late, sizes, limbs, owners, behind, ceiling },
    all,
    wood: woodOf(parts, behind, all.first),
    hidden: parts.reduce((sum, part2) => sum + part2.hidden, 0),
    ...answers[0].foliage,
    ms: Math.max(...answers.map((answer) => answer.ms))
  };
}

// src/arising/plants-mirrored.js
var SIDE4 = 128;
var TALL = 0.04;
var WAVES2 = 0.12;
var LEAST4 = 2;
var ROOM2 = 1.08;
var PLANT4 = 12;
function mirroredTrees({ plants, reach, behind }, { heights, eye }, levels) {
  const radius = Float64Array.from({ length: rings + 1 }, (_, i) => r0 * Math.expm1(i * du));
  const wrap3 = (c) => (c % columns + columns) % columns;
  const seen = /* @__PURE__ */ new Map();
  const waterAlong = (column) => {
    const had = seen.get(column);
    if (had) return had;
    const found = [];
    let steepest = Number.NEGATIVE_INFINITY;
    for (let i = 1; i <= rings; i++) {
      const ground2 = heights[i * columns + column];
      const level = Math.max(sea, levels[i * columns + column]);
      const climb = (Math.max(ground2, level) - eye) / radius[i];
      if (level > ground2 && climb >= steepest - 1e-4) found.push([radius[i], level - eye]);
      steepest = Math.max(steepest, climb);
    }
    seen.set(column, found);
    return found;
  };
  const trees = [];
  for (let i = 0; i < behind.length; i++) {
    const [x, y, z, height] = plants.subarray(i * PLANT4, i * PLANT4 + 4);
    const far2 = Math.hypot(x, z);
    if (behind[i] || plants[i * PLANT4 + 8] === 0) continue;
    if (height < Math.max(LEAST4, TALL * Math.hypot(far2, y))) continue;
    const middle = Math.round(Math.atan2(z, x) / du);
    const half2 = ROOM2 * reach[2 * i];
    const wide = Math.ceil((Math.atan2(half2, far2) + ASIDE) / du);
    let any = false;
    for (let c = middle - wide; c <= middle + wide && !any; c++) {
      const off2 = c * du - Math.atan2(z, x);
      const [ahead, aside] = [far2 * Math.cos(off2), far2 * Math.abs(Math.sin(off2))];
      any = waterAlong(wrap3(c)).some(
        ([r, level]) => r < ahead && aside <= half2 + ASIDE * (ahead - r) && level + Math.max(-level / r - WAVES2, 0) * (ahead - r) <= y + height
      );
    }
    if (any) trees.push(i);
  }
  return trees;
}
async function createMirroredTrees({ device, code, layout, group, stats, pictureValues }, asked) {
  const { trees, pieces, table: table2, leaves, looks, count } = asked;
  let { laid } = asked;
  const { VERTEX, FRAGMENT } = GPUShaderStage;
  const own2 = device.createBindGroupLayout({
    label: "Arising trees in the water",
    entries: [
      ...[0, 1, 2].map((binding) => ({
        ...{ binding, visibility: VERTEX },
        buffer: { type: (
          /** @type {GPUBufferBindingType} */
          "read-only-storage"
        ) }
      })),
      { binding: 3, visibility: FRAGMENT, texture: { viewDimension: "2d-array" } },
      { binding: 4, visibility: FRAGMENT, sampler: {} },
      { binding: 5, visibility: VERTEX, buffer: {} }
    ]
  });
  const label = "Arising trees in the water";
  const [module, shrink2] = await Promise.all([
    compileWGSL(device, label, code + TREE_PICTURE_WGSL(SIDE4, count)),
    shrinking(device)
  ]);
  const over = (
    /** @type {const} */
    { srcFactor: "one", dstFactor: "one-minus-src-alpha" }
  );
  const pipeline = await device.createRenderPipelineAsync({
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [layout, own2] }),
    vertex: { module, entryPoint: "vs" },
    fragment: { module, entryPoint: "fs", targets: [{ format: "rgba8unorm", blend: { color: over, alpha: over } }] },
    primitive: { topology: "triangle-strip" }
  });
  stats.pipelineBuilds++;
  const gpu = allocator(device, stats);
  const texture = pictures(gpu, label, SIDE4, trees.length);
  const values = new Float32Array(PICTURED_ROW * trees.length);
  for (const [k, i] of trees.entries()) {
    const plant = laid.plants.subarray(i * PLANT4, (i + 1) * PLANT4);
    const [half2, tall] = [ROOM2 * laid.reach[2 * i], ROOM2 * laid.reach[2 * i + 1]];
    values.set([...plant.subarray(0, 3), half2, tall, ...plant.subarray(4, 7)], k * PICTURED_ROW);
  }
  const { STORAGE, COPY_DST } = GPUBufferUsage;
  const rows = gpu.buffer({ label, size: values.byteLength, usage: STORAGE | COPY_DST });
  const linear2 = device.createSampler({ minFilter: "linear", magFilter: "linear", mipmapFilter: "linear" });
  const bind = (drawn, all) => device.createBindGroup({
    layout: own2,
    entries: [
      ...[drawn, all, rows].map((buffer) => ({ buffer })),
      ...[leaves.createView({ dimension: "2d-array" }), linear2, { buffer: looks }]
    ].map((resource, binding) => ({ binding, resource }))
  });
  let bound = bind(pieces, table2);
  let [was, grown] = ["", ""];
  return {
    texture,
    rows,
    /** The plants have moved to other buffers, with the same places in them. @param {GPUBuffer} drawn @param {GPUBuffer} all
     * @param {any} now them all */
    moved(drawn, all, now) {
      bound = bind(drawn, all);
      laid = now;
    },
    /** @param {GPUCommandEncoder} encoder */
    prepare(encoder) {
      const size = trees.map((i) => laid.plants[i * PLANT4 + 11]);
      if (size.join() !== grown) {
        grown = size.join();
        for (const [k, share] of size.entries()) values[k * PICTURED_ROW + 8] = share;
        device.queue.writeBuffer(rows, 0, values);
      }
      const season = Array.from(pictureValues().subarray(32, 36), (x) => Math.round(16 * x)).join();
      if (season === was) return;
      was = season;
      for (const [k, i] of trees.entries()) {
        const [baseArrayLayer, one] = [k, 1];
        const pass2 = encoder.beginRenderPass({
          label,
          colorAttachments: [
            {
              view: texture.createView({ dimension: "2d", baseArrayLayer, arrayLayerCount: one, mipLevelCount: one }),
              ...{ loadOp: "clear", storeOp: "store" }
            }
          ]
        });
        pass2.setPipeline(pipeline);
        pass2.setBindGroup(0, group);
        pass2.setBindGroup(1, bound);
        pass2.draw(4, laid.first[i + 1] - laid.first[i], 4 * k, laid.first[i]);
        pass2.end();
      }
      shrink2(encoder, texture);
    },
    destroy() {
      gpu.free(texture);
      gpu.free(rows);
    }
  };
}

// src/arising/plants-stand.js
var PLANT5 = 12;
var PIECE4 = 16;
var NEAR2 = 60;
function meetsLeaf({ plants, reach }, { data, first }, [east, up, north]) {
  const words = new Uint32Array(data.buffer, data.byteOffset, data.length);
  const way = [east, up, -north];
  const by = (x, y, z) => {
    const along2 = x * way[0] + y * way[1] + z * way[2];
    return [along2, Math.hypot(x - along2 * way[0], y - along2 * way[1], z - along2 * way[2])];
  };
  let nearest2 = Infinity;
  for (let i = 0; i + 1 < first.length; i++) {
    if (first[i + 1] === first[i]) continue;
    const [x, y, z] = plants.subarray(i * PLANT5, i * PLANT5 + 3);
    const [out, tall] = reach.subarray(2 * i, 2 * i + 2);
    const ball = Math.hypot(out, tall / 2) + 0.3;
    const [from, off2] = by(x, y + tall / 2, z);
    if (off2 > ball || from < -ball || from - ball > Math.min(nearest2, NEAR2)) continue;
    if (plants[i * PLANT5 + 10] < 0.5 || plants[i * PLANT5 + 11] < 1) continue;
    for (let at2 = PIECE4 * first[i]; at2 < PIECE4 * first[i + 1]; at2 += PIECE4) {
      if ((words[at2 + 8] & 31) < 2) continue;
      const [a, b, c, p, q, r, wide] = data.subarray(at2, at2 + 7);
      const [far2, aside] = by(a + p / 2, b + q / 2, c + r / 2);
      if (far2 > 0 && far2 < nearest2 && aside < 0.6 * wide) nearest2 = far2;
    }
  }
  return nearest2;
}
function widestLeaves({ data, first }) {
  const each = data.length / Math.max(first.at(-1), 1);
  const words = new Uint32Array(data.buffer, data.byteOffset, data.length);
  return Float32Array.from({ length: first.length - 1 }, (_, i) => {
    let widest = 0;
    for (let at2 = each * first[i]; at2 < each * first[i + 1]; at2 += each)
      if ((words[at2 + 8] & 31) >= 2) widest = Math.max(widest, data[at2 + 6]);
    return widest;
  });
}
function growthOf({ plants, starts, late, sizes }, looks, changed) {
  const count = plants.length / PLANT5;
  let is = [1, 1, 0].join();
  const steps = sizes.length - 1;
  return (out, now, leaving) => {
    const next = [out, now, leaving?.share ?? 0].join();
    if (next === is) return;
    is = next;
    const bare = leaving ? ease(leaving.share / 0.6) : 0;
    const back = leaving ? ease((leaving.share - 0.45) / 0.55) : 0;
    for (let i = 0; i < count; i++) {
      const goes = leaving?.plants.has(i);
      plants[i * PLANT5 + 10] = (1 - looks[plants[i * PLANT5 + 7]].leafFall * (1 - out)) * (goes ? 1 - bare : 1);
      const age = now * (1 + late) - starts[i];
      plants[i * PLANT5 + 11] = sizes[Math.round(steps * Math.min(1, Math.max(0, age)))] * (goes ? 1 - back : 1);
    }
    changed();
  };
}
function createStand({ context, gpu, laid, things, land, river }, drawn) {
  const { device, shade } = context;
  const { STORAGE, UNIFORM, COPY_DST, COPY_SRC } = GPUBufferUsage;
  const buffer = (label, data, usage) => {
    const one = gpu.buffer({ label, size: data.byteLength, usage: usage | COPY_DST });
    device.queue.writeBuffer(one, 0, data);
    return one;
  };
  const { all, wood } = laid;
  const ways = things.looks.length + MORE_LOOKS;
  let known = [...things.looks];
  const looks = buffer("Arising plants' looks", looksIn(known, ways), UNIFORM);
  const files = (
    /** @type {Record<string, any>} */
    { pieces: all.data, wood: wood.numbers, limbs: laid.limbs }
  );
  const labels = Object.entries({ pieces: "Arising plant pieces", wood: "Arising wood", limbs: "Arising limbs" });
  const held = {};
  for (const [name, label] of labels) held[name] = buffer(label, files[name], STORAGE | COPY_SRC);
  const asLaid = { ...laid, plants: laid.plants.slice() };
  const alone = () => ({
    ...{ plants: asLaid.plants.slice(), reach: laid.reach, starts: laid.starts, late: laid.late, sizes: laid.sizes },
    ...{ behind: laid.behind, owners: laid.owners, ceiling: laid.ceiling, count: laid.behind.length },
    ...{
      first: all.first,
      firstWood: wood.first,
      before: (
        /** @type {number[]} */
        []
      ),
      more: (
        /** @type {any} */
        null
      )
    }
  });
  const widestOwn = widestLeaves(all);
  function made(lists) {
    const table2 = buffer("Arising plants", lists.plants, STORAGE);
    const { count, first, more } = lists;
    const added = more && { data: more.pieces, first: first.subarray(count).map((n) => n - first[count]) };
    const { sway, light, shadeGroup } = drawn(table2, lists, held, looks);
    return {
      ...{ ...lists, more: added, table: table2, sway, light, shadeGroup },
      widest: added ? Float32Array.from([...widestOwn, ...widestLeaves(added)]) : widestOwn,
      setGrowth: growthOf(lists, known, () => {
        device.queue.writeBuffer(table2, 0, lists.plants);
        shade.renew();
      }),
      free() {
        sway.destroy();
        light.destroy();
        gpu.free(table2);
      }
    };
  }
  let now = made(alone());
  let gone = false;
  let leaving;
  let asked = null;
  function numberOf(look2) {
    const written = JSON.stringify(look2);
    const at2 = known.findIndex((one) => JSON.stringify(one) === written);
    if (at2 >= 0) return at2;
    if (known.length === ways)
      throw new Mistake(
        `Plants added here may look ${MORE_LOOKS} new ways, and this is one more. Write it with no matter of its own.`
      );
    return known.push(look2) - 1;
  }
  function follow(more) {
    const encoder = device.createCommandEncoder({ label: "Arising plants added" });
    const old = labels.map(([name]) => held[name]);
    const copies = labels.map(([name, label], i) => {
      const [size, added] = [files[name].byteLength, more?.[name]];
      const usage = STORAGE | COPY_DST | COPY_SRC;
      held[name] = gpu.buffer({ label, size: size + (added?.byteLength ?? 0), usage });
      encoder.copyBufferToBuffer(old[i], 0, held[name], 0, size);
      return () => added?.length && device.queue.writeBuffer(held[name], size, added);
    });
    device.queue.submit([encoder.finish()]);
    for (const copy of copies) copy();
    for (const one of old) gpu.free(one);
  }
  function numbersOf(which) {
    const keys = new Set([...which ?? []].map((p) => [p.x, p.z, p.height].map(Math.fround).join()));
    const { plants } = now;
    const found = /* @__PURE__ */ new Set();
    for (let i = 0; i < plants.length / PLANT5; i++)
      if (keys.has([plants[i * PLANT5], plants[i * PLANT5 + 2], plants[i * PLANT5 + 3]].join())) found.add(i);
    return found;
  }
  return {
    get now() {
      return now;
    },
    ...{ held, looks, ways },
    known: () => known,
    /** Stands these beside the file's own, in place of those added before, or changes nothing. Whether the water may show
     * others than it did. @param {any[]} added */
    async add(added) {
      if (added.length === 0 && !now.more) return false;
      const knew = known;
      known = [...things.looks];
      let next = alone();
      let shows = now.more !== null;
      try {
        const plants = added.map((one) => ({ ...one, look: numberOf(one.look), written: true }));
        if (plants.length > 0) {
          const more = await layPlants({ plants, looks: known, ...land, water: river.levels }, { few: true });
          next = together(asLaid, more);
          shows ||= mirroredTrees(more, land, river.levels).length > 0;
        }
      } catch (error) {
        known = knew;
        throw error;
      }
      if (gone) return false;
      device.queue.writeBuffer(looks, 0, looksIn(known, ways));
      follow(next.more);
      now.free();
      now = made(next);
      if (leaving) leaving = { plants: numbersOf(asked), share: leaving.share };
      return shows;
    },
    /** These leave, so far (0 to 1); none: whatever left is back. @param {Set<any> | null} which @param {number} share */
    leave(which, share) {
      leaving = which && share > 0 ? { plants: which === asked && leaving ? leaving.plants : numbersOf(which), share } : void 0;
      asked = which;
    },
    /** What the year and the growth are now. @param {number} out @param {number} grown */
    grow: (out, grown) => now.setGrowth(out, grown, leaving),
    /** @param {number[]} way */
    leafAlong(way) {
      const nearest2 = meetsLeaf(now, { data: all.data, first: all.first }, way);
      if (!now.more) return nearest2;
      const added = { plants: now.plants.subarray(now.count * PLANT5), reach: now.reach.subarray(2 * now.count) };
      return Math.min(nearest2, meetsLeaf(added, now.more, way));
    },
    destroy() {
      gone = true;
      now.free();
      for (const one of [...Object.values(held), looks]) gpu.free(one);
    }
  };
}

// src/arising/plants.js
var PLANT6 = 12;
async function buildSway({ device, code, layout, stats }) {
  const module = await compileWGSL(device, "Arising plants' sway", code + SWAY_WGSL);
  const { COMPUTE } = GPUShaderStage;
  const own2 = device.createBindGroupLayout({
    label: "Arising plants' sway",
    entries: ["read-only-storage", "read-only-storage", "read-only-storage", "storage", "storage"].map(
      (type, binding) => ({ binding, visibility: COMPUTE, buffer: { type } })
    )
  });
  const pipelines = await Promise.all(
    ["winds_cs", "swings_cs"].map(
      (entryPoint) => device.createComputePipelineAsync({
        label: `Arising plants, ${entryPoint}`,
        layout: device.createPipelineLayout({ bindGroupLayouts: [layout, own2] }),
        compute: { module, entryPoint }
      })
    )
  );
  stats.pipelineBuilds += pipelines.length;
  return { own: own2, pipelines };
}
function createSway({ device, group, stats, pictureValues }, { own: own2, pipelines }, { table: table2, limbs, owners, plants }) {
  const gpu = allocator(device, stats);
  const made = (label, size) => gpu.buffer({ label, size, usage: GPUBufferUsage.STORAGE });
  const winds = made("Arising plants' winds", 8 * plants);
  const swings = made("Arising limbs' swings", 32 * owners.length);
  const held = gpu.buffer({
    label: "Arising limbs' plants",
    size: owners.byteLength,
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST
  });
  device.queue.writeBuffer(held, 0, owners);
  const bindings = device.createBindGroup({
    layout: own2,
    entries: [table2, limbs, held, winds, swings].map((buffer, binding) => ({ binding, resource: { buffer } }))
  });
  const counts = [plants, owners.length].map((n) => Math.ceil(n / 64));
  let time = Number.NaN;
  return {
    winds,
    swings,
    prepare(encoder) {
      const now = clockIn(pictureValues());
      if (now === time) return;
      time = now;
      const pass2 = encoder.beginComputePass({ label: "Arising plants' sway" });
      pass2.setBindGroup(0, group);
      pass2.setBindGroup(1, bindings);
      for (const [i, pipeline] of pipelines.entries()) {
        pass2.setPipeline(pipeline);
        pass2.dispatchWorkgroups(counts[i]);
      }
      pass2.end();
    },
    destroy() {
      for (const buffer of [winds, swings, held]) gpu.free(buffer);
    }
  };
}
var LIT_BYTES = 64;
async function buildPlaces(device, stats) {
  const label = "Arising plants' wood";
  const module = await compileWGSL(device, label, WOOD_PLACES_WGSL);
  const pipeline = await device.createComputePipelineAsync({
    label,
    layout: "auto",
    compute: { module, entryPoint: "places_cs" }
  });
  stats.pipelineBuilds++;
  return pipeline;
}
async function buildLit({ device, code, layout, stats }, looks) {
  const [module, places] = await Promise.all([
    compileWGSL(device, "Arising plants' light", code + LIT_WGSL(looks)),
    buildPlaces(device, stats)
  ]);
  const visibility = GPUShaderStage.COMPUTE;
  const own2 = device.createBindGroupLayout({
    label: "Arising plants' light",
    entries: [
      ...Array.from({ length: 7 }, (_, binding) => ({
        binding,
        visibility,
        buffer: { type: (
          /** @type {GPUBufferBindingType} */
          binding < 6 ? "read-only-storage" : "storage"
        ) }
      })),
      { binding: 7, visibility, texture: {} },
      { binding: 8, visibility, sampler: {} },
      ...[9, 10].map((binding) => ({ binding, visibility, buffer: {} }))
    ]
  });
  const pipeline = await device.createComputePipelineAsync({
    label: "Arising plants' light",
    layout: device.createPipelineLayout({ bindGroupLayouts: [layout, own2] }),
    compute: { module, entryPoint: "lit_cs" }
  });
  stats.pipelineBuilds++;
  return { own: own2, pipeline, places };
}
function createLit(context, { own: own2, pipeline, places: finding }, { table: table2, limbs, sway, pieces, wood, looks }) {
  const { device, group, stats, lattice, ring } = context;
  const gpu = allocator(device, stats);
  let runs, lit, bindings, woodRuns, places, found;
  function room2(ofRuns, ofPieces, ofWood) {
    const { STORAGE, COPY_DST } = GPUBufferUsage;
    const short = (buffer, size) => !buffer || buffer.size < size;
    if (!short(runs, 8 * ofRuns) && !short(lit, LIT_BYTES * ofPieces) && !short(places, 4 * ofWood)) return false;
    const grown = (buffer, label, bytes, count, usage) => {
      if (!short(buffer, bytes * count)) return buffer;
      if (buffer) gpu.free(buffer);
      return gpu.buffer({ label, size: bytes * Math.ceil(1.125 * Math.max(count, 64)), usage });
    };
    runs = grown(runs, "Arising plants in view", 8, ofRuns, STORAGE | COPY_DST);
    lit = grown(lit, "Arising plant pieces, lit", LIT_BYTES, ofPieces, STORAGE);
    woodRuns = grown(woodRuns, "Arising wood in view", 16, runs.size / 8, STORAGE | COPY_DST);
    places = grown(places, "Arising wood among the lit", 4, ofWood, STORAGE);
    found = device.createBindGroup({
      layout: finding.getBindGroupLayout(0),
      entries: [woodRuns, wood, places].map((buffer, binding) => ({ binding, resource: { buffer } }))
    });
    bindings = device.createBindGroup({
      layout: own2,
      entries: [
        ...[table2, limbs, sway.winds, sway.swings, pieces, runs, lit].map((buffer) => ({ buffer })),
        lattice.view,
        lattice.filter,
        { buffer: ring },
        { buffer: looks }
      ].map((resource, binding) => ({ binding, resource }))
    });
    return true;
  }
  room2(1, 1, 1);
  return {
    get lit() {
      return lit;
    },
    get places() {
      return places;
    },
    /** `list`: each run's first place among the lit and its first piece; `woodRuns`: its first place among the wood in view, its
     * first of the wood, and how far its pieces' numbers are from their places; says whether what it fills has moved */
    encode(encoder, { list, total, woodRuns: ofRuns, wood: ofWood }) {
      const moved = room2(list.length + 1, total, ofWood);
      const words = Uint32Array.from([list.length, total, ...list.flat()]);
      device.queue.writeBuffer(runs, 0, words);
      const wooden = Uint32Array.from([ofRuns.length, ofWood, 0, 0, ...ofRuns.flat()]);
      device.queue.writeBuffer(woodRuns, 0, wooden);
      stats.uploadedBytes += words.byteLength + wooden.byteLength;
      if (total === 0) return moved;
      const pass2 = encoder.beginComputePass({ label: "Arising plants' light" });
      pass2.setPipeline(pipeline);
      pass2.setBindGroup(0, group);
      pass2.setBindGroup(1, bindings);
      pass2.dispatchWorkgroups(Math.ceil(total / 64));
      if (ofWood > 0) {
        pass2.setPipeline(finding);
        pass2.setBindGroup(0, found);
        pass2.dispatchWorkgroups(Math.ceil(ofWood / 64));
      }
      pass2.end();
      return moved;
    },
    destroy() {
      for (const held of [runs, lit, woodRuns, places]) gpu.free(held);
    }
  };
}
function visible(view, plants, reach, first, behind) {
  const count = first.length - 1;
  const [f, r, u] = [0, 4, 8].map((i) => [view[i], view[i + 1], view[i + 2]]);
  const flat = view[14] < 0.5;
  const px = Math.hypot(r[0], r[1], r[2]);
  const sides2 = [
    [r, view[12]],
    [r, -view[12]],
    [u, view[13]],
    [u, -view[13]]
  ].map(([way, half2]) => {
    const s = Math.sign(half2);
    const n = [0, 1, 2].map((k) => f[k] * Math.abs(half2) * px + s * way[k] / px);
    const long = Math.hypot(...n);
    return n.map((x) => x / long);
  });
  const corner = Math.hypot(view[12], view[13]) * px;
  const widest = view[14] < 1.5 ? 2 * Math.atan(corner / 2) : corner;
  const runs = [];
  let from = -1;
  for (let i = 0; i < count; i++) {
    let seen = first[i + 1] > first[i] && !behind[i];
    if (seen) {
      const out = reach[2 * i];
      const up = reach[2 * i + 1];
      const x = plants[i * PLANT6];
      const y = plants[i * PLANT6 + 1] + up / 2;
      const z = -plants[i * PLANT6 + 2];
      const ball = 1.1 * Math.sqrt(out * out + up * up / 4) + 0.3;
      if (flat) {
        for (let k = 0; k < 4 && seen; k++) seen = sides2[k][0] * x + sides2[k][1] * y + sides2[k][2] * z > -ball;
      } else {
        const far2 = Math.hypot(x, y, z);
        const off2 = Math.acos(Math.max(-1, Math.min(1, (f[0] * x + f[1] * y + f[2] * z) / far2)));
        seen = far2 <= ball || off2 - Math.asin(ball / far2) < widest;
      }
    }
    if (seen && from < 0) from = i;
    if (!seen && from >= 0) {
      runs.push([from, i]);
      from = -1;
    }
  }
  if (from >= 0) runs.push([from, count]);
  return runs;
}
async function createPipelines({ device, code, layout, formats: formats2, depth, stats }, own2) {
  const over = { srcFactor: "one", dstFactor: "one-minus-src-alpha" };
  const pipelineLayout = device.createPipelineLayout({ bindGroupLayouts: [layout, own2] });
  const ways = {
    solid: { corners: "wood_vs", pixels: "solid", target: {} },
    hiding: { corners: "hiding_vs", pixels: "hiding", target: { writeMask: 0 } },
    blended: { corners: "vs", pixels: "blended", target: { blend: { color: over, alpha: over } } },
    outlined: { corners: "leaf_vs", pixels: "blended", target: { blend: { color: over, alpha: over } } }
  };
  const pipelines = { solid: /* @__PURE__ */ new Map(), hiding: /* @__PURE__ */ new Map(), blended: /* @__PURE__ */ new Map(), outlined: /* @__PURE__ */ new Map() };
  const module = await compileWGSL(device, "Arising plants", code + PLANTS_WGSL);
  await Promise.all(
    formats2.flatMap(
      (format) => Object.entries(ways).map(async ([way, { corners, pixels: pixels2, target }]) => {
        const pipeline = await device.createRenderPipelineAsync({
          label: `Arising plants, ${way}, ${format}`,
          layout: pipelineLayout,
          vertex: { module, entryPoint: corners },
          fragment: { module, entryPoint: pixels2, targets: [{ format, ...target }] },
          primitive: { topology: "triangle-strip" },
          // (a leaf is not hidden by its own depth)
          depthStencil: pixels2 === "blended" ? { ...depth.blended, depthCompare: "less-equal" } : depth.solid
        });
        stats.pipelineBuilds++;
        pipelines[way].set(format, pipeline);
      })
    )
  );
  return pipelines;
}
var timed = async (making) => [await making, performance.now()];
function drawnLayout(device) {
  const { VERTEX, FRAGMENT } = GPUShaderStage;
  return device.createBindGroupLayout({
    label: "Arising plants",
    entries: [
      { binding: 0, visibility: VERTEX | FRAGMENT, buffer: { type: "read-only-storage" } },
      ...[1, 2].map((binding) => ({ binding, visibility: FRAGMENT, texture: { viewDimension: "2d-array" } })),
      ...[3, 4].map((binding) => ({ binding, visibility: FRAGMENT, sampler: {} })),
      { binding: 5, visibility: VERTEX, buffer: {} },
      { binding: 6, visibility: VERTEX, buffer: { type: "read-only-storage" } }
    ]
  });
}
async function skin(device, bark) {
  await paint(device, "Arising bark", bark, BARK);
  await shrink(device, bark);
}
async function foliageOf(device, gpu, shoots) {
  const side = shoots[0].width;
  const leaves = pictures(gpu, "Arising foliage", side, shoots.length);
  for (const [layer, source] of shoots.entries()) {
    device.queue.copyExternalImageToTexture(
      { source },
      { texture: leaves, origin: [0, 0, layer], premultipliedAlpha: true },
      [side, side]
    );
    source.close();
  }
  await shrink(device, leaves);
  return leaves;
}
function outlineOf(device, gpu, corners) {
  const usage = GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST;
  const outline = gpu.buffer({ label: "Arising leaves' outlines", size: corners.byteLength, usage });
  device.queue.writeBuffer(outline, 0, corners);
  return outline;
}
async function buildShade({ device, shade }) {
  const { VERTEX, FRAGMENT } = GPUShaderStage;
  const label = "Arising plants' shade";
  const shadeLayout = device.createBindGroupLayout({
    label,
    entries: [{ binding: 0, visibility: VERTEX | FRAGMENT, buffer: { type: "read-only-storage" } }]
  });
  const module = await compileWGSL(device, label, shade.code + SHADE_WGSL);
  const shading = await device.createRenderPipelineAsync({
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [shade.layout, shadeLayout] }),
    vertex: { module, entryPoint: "vs" },
    fragment: { module, entryPoint: "fs", targets: [shade.veil.target] },
    primitive: { topology: "triangle-strip" },
    depthStencil: shade.veil.depthStencil
  });
  return { shadeLayout, shading };
}
async function createPlants(context, { things, land, river }) {
  const { device, group } = context;
  const gpu = allocator(device, context.stats);
  const start = performance.now();
  const own2 = drawnLayout(device);
  const linear2 = { minFilter: "linear", magFilter: "linear", mipmapFilter: "linear" };
  const { shade } = context;
  const bark = pictures(gpu, "Arising bark", BARK_SIDE, BARKS);
  const [[laid, laidAt], [[pipelines, forSway, forLit, { shadeLayout, shading }], builtAt]] = await Promise.all([
    timed(layPlants({ plants: things.plants, looks: things.looks, ...land, water: river.levels })),
    timed(
      Promise.all([
        createPipelines(context, own2),
        buildSway(context),
        buildLit(context, things.looks.length + MORE_LOOKS),
        buildShade(context)
      ])
    ),
    skin(device, bark)
  ]);
  const { all, outlines, leaves: shoots } = laid;
  const stats = {
    layMs: laid.ms,
    /** when the leaves and branches were laid out, and the programs built, ms from the page's start */
    ...{ laidAt, builtAt },
    plants: laid.behind.length,
    hidden: laid.hidden,
    pieces: all.first.at(-1),
    drawn: 0
  };
  const stand = createStand({ context, gpu, laid, things, land, river }, (table2, lists, held, ways) => {
    const sway = createSway(context, forSway, {
      ...{ table: table2, limbs: held.limbs, owners: lists.owners, plants: lists.behind.length }
    });
    const light = createLit(context, forLit, { table: table2, sway, looks: ways, ...held });
    const shadeGroup = device.createBindGroup({
      layout: shadeLayout,
      entries: [{ binding: 0, resource: { buffer: table2 } }]
    });
    return { sway, light, shadeGroup };
  });
  const { looks } = stand;
  const outline = outlineOf(device, gpu, outlines);
  const leaves = await foliageOf(device, gpu, shoots);
  const samplers = [
    device.createSampler(linear2),
    device.createSampler({ ...linear2, addressModeU: "repeat", addressModeV: "repeat" })
  ];
  const bind = () => device.createBindGroup({
    layout: own2,
    entries: [
      { buffer: stand.now.light.lit },
      leaves.createView({ dimension: "2d-array" }),
      bark.createView({ dimension: "2d-array" }),
      ...samplers,
      { buffer: outline },
      { buffer: stand.now.light.places }
    ].map((resource, binding) => ({ binding, resource }))
  });
  let bindings = bind();
  stats.readyMs = performance.now() - start;
  let woodSeen = 0;
  let hiders = [];
  function listed() {
    const values = context.pictureValues();
    const { plants, first, firstWood, widest } = stand.now;
    const { now } = stand;
    const inView = visible(values, plants, now.reach, first, now.behind);
    const runs = now.more ? inOrder(inView, now.count, now.before) : inView;
    const list = [];
    hiders = [];
    const pixel = Math.sqrt(values[4] ** 2 + values[5] ** 2 + values[6] ** 2);
    const woodRuns = [];
    let total = 0;
    woodSeen = 0;
    for (const [a, b] of runs) {
      const ofWood = firstWood[b] - firstWood[a];
      list.push([total, first[a]]);
      if (ofWood > 0) woodRuns.push([woodSeen, firstWood[a], first[a] - total >>> 0, 0]);
      for (let i = a; i < b; i++) {
        const count = first[i + 1] - first[i];
        const [x, y, z] = [plants[i * PLANT6], plants[i * PLANT6 + 1], plants[i * PLANT6 + 2]];
        if (count === 0 || widest[i] < LEAF_HIDES * pixel * Math.sqrt(x * x + y * y + z * z)) continue;
        const at2 = total + first[i] - first[a];
        const last = hiders.at(-1);
        if (last && last[0] + last[1] === at2) last[1] += count;
        else hiders.push([at2, count]);
      }
      total += first[b] - first[a];
      woodSeen += ofWood;
    }
    stats.drawn = total;
    return { list, total, woodRuns, wood: woodSeen };
  }
  function draw(pass2, pipeline, count, first, corners = 4) {
    if (count === 0) return;
    pass2.setPipeline(pipeline);
    for (const [i, bound] of [group, bindings].entries()) pass2.setBindGroup(i, bound);
    pass2.draw(corners, count, 0, first);
  }
  let mirrored = (
    /** @type {Awaited<ReturnType<typeof createMirroredTrees>>|null} */
    null
  );
  let gone = false;
  return {
    name: "plants",
    stats,
    get ceiling() {
      return stand.now.ceiling;
    },
    leafAlong: stand.leafAlong,
    /** Stands these beside the file's own, in place of those added before. Whether the water may show others than it does: it
     * is to be told by `mirror`. @param {any[]} added each with its look (drawn.ts, plantDrawn) */
    async add(added) {
      const shows = await stand.add(added);
      if (gone) return false;
      bindings = bind();
      mirrored?.moved(stand.held.pieces, stand.now.table, stand.now);
      Object.assign(stats, { plants: stand.now.behind.length, pieces: stand.now.first.at(-1) });
      shade.renew();
      return shows;
    },
    leave: stand.leave,
    prepare(encoder) {
      const values = context.pictureValues();
      stand.grow(values[33], values[37]);
      stand.now.sway.prepare(encoder);
      mirrored?.prepare(encoder);
      if (stand.now.light.encode(encoder, listed())) bindings = bind();
    },
    solid(pass2, format) {
      draw(pass2, pipelines.solid.get(format), woodSeen, 0);
      for (const [first, count] of hiders) draw(pass2, pipelines.hiding.get(format), count, first, 8);
    },
    blended(pass2, format) {
      let at2 = 0;
      for (const [first, count] of [...hiders, [stats.drawn, 0]]) {
        draw(pass2, pipelines.blended.get(format), first - at2, at2);
        draw(pass2, pipelines.outlined.get(format), count, first, 8);
        at2 = first + count;
      }
    },
    shade(pass2) {
      pass2.setPipeline(shading);
      pass2.setBindGroup(1, stand.now.shadeGroup);
      drawBoxes(pass2, stand.now.behind.length);
    },
    /** Pictures the trees that the water can turn back to the Eye, and gives them: null when there is none. */
    async mirror() {
      const trees = mirroredTrees(stand.now, land, river.levels);
      stats.mirrored = trees.length;
      if (trees.length === 0) return null;
      const made = await createMirroredTrees(context, {
        ...{
          laid: stand.now,
          trees,
          pieces: stand.held.pieces,
          table: stand.now.table,
          leaves,
          looks,
          count: stand.ways
        }
      });
      if (gone) {
        made.destroy();
        return null;
      }
      made.moved(stand.held.pieces, stand.now.table, stand.now);
      mirrored?.destroy();
      mirrored = made;
      return made;
    },
    destroy() {
      gone = true;
      mirrored?.destroy();
      stand.destroy();
      for (const one of [outline, leaves, bark]) gpu.free(one);
    }
  };
}

// src/arising/growth.js
var FIRST3 = 0.3;
var STEP = 0.19;
var TOP2 = 0.1;
var LEAF = { length: 0.54, width: 0.27, lift: 0.36 };
var SHOOT = { out: 1.14, up: 0.34, long: 1.3 };
var RISEN = 0.62;
var STEM_TIME = { grows: 2.6, back: 1.1 };
var SHOOT_TIME = { grows: 2.2, back: 0.9 };
var UNROLLS = 0.42;
var WRITES = 0.4;
var CURLED = 0.1;
var unsmooth = (y) => 0.5 - Math.sin(Math.asin(1 - 2 * y) / 3);
var own = (a, b) => {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
var bendAt = (y) => [0.05 * Math.sin(2.3 * y + 0.4) - 0.0195, 0.03 * Math.sin(1.7 * y)];
var nodeOf = (stem, index) => (stem.side ? SHOOT.long + 0.05 : FIRST3) + STEP * index;
function along({ foot: [right, up], side }, s) {
  if (!side) return [right, up + s];
  const a = Math.min(1, s / SHOOT.long) * Math.PI / 2;
  return [right + side * SHOOT.out * Math.sin(a), up + SHOOT.up * (1 - Math.cos(a)) + Math.max(0, s - SHOOT.long)];
}
function createGrowth(leaves) {
  const names = (
    /** @type {string[]} */
    []
  );
  const rows = /* @__PURE__ */ new Map();
  let lists = 0;
  (function read(list) {
    lists++;
    for (const leaf of list) {
      rows.set(leaf, names.push(leaf.name) - 1);
      if (leaf.menu) read(leaf.menu);
    }
  })(leaves);
  const stems = [];
  let then = (
    /** @type {number|null} */
    null
  );
  function add(list, under, index) {
    const stem = {
      ...{ leaves: list, under, from: under?.leaves[index] ?? null, grown: 0, wanted: true, open: -1 },
      foot: under ? along(under, nodeOf(under, index)) : [0, TOP2],
      // (what grows from a shoot goes on outward, never back over the first stem)
      side: under ? under.side || sideOf(index) : 0,
      long: 0
    };
    stem.long = nodeOf(stem, list.length - 1) + 0.06;
    stems.push(stem);
  }
  const sideOf = (index) => index % 2 ? -1 : 1;
  const isOpen = () => stems[0]?.wanted === true;
  function close(stem) {
    stem.open = -1;
    for (const over of stems)
      if (over.under === stem) {
        over.wanted = false;
        close(over);
      }
  }
  function toggle() {
    const [first] = stems;
    if (!first) return add(leaves, null, 0);
    first.wanted = !first.wanted;
    if (!first.wanted) close(first);
  }
  function shoot({ stem, index, leaf }) {
    const was = stem.open;
    close(stem);
    if (was === index || !leaf.menu) return;
    stem.open = index;
    const back = stems.find((one) => one.under === stem && one.from === leaf);
    if (back) back.wanted = true;
    else add(leaf.menu, stem, index);
  }
  function advance(now, still) {
    const passed = then === null ? 0 : Math.min(0.1, (now - then) / 1e3);
    then = now;
    for (let k = stems.length - 1; k >= 0; k--) {
      const stem = (
        /** @type {Stem} */
        stems[k]
      );
      const time = stem.under ? SHOOT_TIME : STEM_TIME;
      if (stem.wanted) stem.grown = still ? 1 : Math.min(1, stem.grown + passed / time.grows);
      else if (!stems.some((over) => over.under === stem)) {
        stem.grown = still ? 0 : Math.max(0, stem.grown - passed / time.back);
        if (stem.grown === 0) stems.splice(k, 1);
      }
    }
  }
  function shown() {
    return stems.flatMap(
      (stem) => stem.leaves.map((leaf, index) => {
        const node = nodeOf(stem, index);
        const [right, up] = along(stem, node);
        const [aside, toward4] = (
          /** @type {[number, number]} */
          bendAt(up)
        );
        const row = (
          /** @type {number} */
          rows.get(leaf)
        );
        const start = RISEN * unsmooth(node / stem.long);
        const over = stems.find((one) => one.under === stem && one.from === leaf);
        const end = Math.min(1, start + UNROLLS);
        const begun = start + WRITES * (end - start);
        const curl = over ? 1 - (1 - CURLED) * smooth(0, 0.35, over.grown) : 1;
        return {
          ...{ leaf, stem, index, row, open: stem.open === index, wanted: stem.wanted, own: own(row, 3) },
          at: [right + aside, up, toward4],
          side: sideOf(index),
          lift: LEAF.lift + 0.1 * (own(row, 1) - 0.5),
          turn: 0.3 * (own(row, 2) - 0.35),
          unrolled: smooth(start, end, stem.grown) * curl,
          written: Math.min(1, Math.max(0, (stem.grown - begun) / (end - begun))) * smooth(0.5, 1, curl),
          length: LEAF.length * (0.94 + 0.12 * own(row, 4)),
          width: LEAF.width
        };
      })
    );
  }
  return {
    names,
    /** how it stands, as text: the same while nothing of it moves */
    key: () => stems.map((s) => [rows.get(s.leaves[0]), s.grown, s.wanted, s.open].join()).join(";"),
    /** the most leaves and stems that ever stand at once: one shoot may still be drawing back as others grow */
    most: { leaves: names.length, stems: lists },
    isOpen,
    toggle,
    shoot,
    advance,
    shown,
    stems: () => stems,
    /** the room the plant will take when it is done growing: its left, its right and its top */
    room() {
      const room2 = { left: 0, right: 0, top: TOP2 };
      for (const stem of stems) {
        if (!stem.wanted) continue;
        const [right, up] = along(stem, stem.long);
        room2.left = Math.min(room2.left, right - LEAF.length);
        room2.right = Math.max(room2.right, right + LEAF.length);
        room2.top = Math.max(room2.top, up);
      }
      return room2;
    }
  };
}

// src/arising/seed.js
var EACH2 = 16;
var EACH_STEM = 8;
var ALONG = 24;
var ACROSS = 10;
var RISE = 28;
var SIDES = 8;
var ROUND = 40;
var DOWN = 20;
var ROW5 = [512, 160];
var COLUMNS = 2;
var SIZES = 5;
var WRITTEN = [0.19, 0.66];
var shaders = (most, tallest) => (
  /* wgsl */
  `
struct Plant {
  foot: vec4f,     // on the ground, from the Eye (east, up, north); how far into a slow breath
  right: vec4f,    // the Eye's right as it looks at the plant; how dark it is, 0 by day to 1
  toward: vec4f,   // toward the Eye, level; how much of the plant is up
  air: vec4f,      // how much the air moves it, 0 while a leaf is held still
}
struct Leaf {
  at: vec3f, side: f32,
  lift: f32, turn: f32, unrolled: f32, written: f32,
  long: f32, wide: f32, row: f32, own: f32,
  lit: f32, open: f32, spare2: vec2f,
}
struct Stem {
  foot: vec2f, side: f32, long: f32,   // where it starts, right and up; the way it runs out, 0 for straight up; its length
  grown: f32, spare: f32, spare2: vec2f,
}
@group(1) @binding(0) var<uniform> plant: Plant;
@group(1) @binding(1) var<uniform> leaves: array<Leaf, ${most}>;
@group(1) @binding(2) var<uniform> stems: array<Stem, ${tallest}>;
@group(1) @binding(3) var names: texture_2d<f32>;                   // red the name, green close round it, blue the light it throws
@group(1) @binding(4) var fine: sampler;
const UP = vec3f(0.0, 1.0, 0.0);
/** the place of the plant's own right, up and toward */
fn stand(p: vec3f) -> vec3f { return plant.foot.xyz + plant.right.xyz * p.x + UP * p.y + plant.toward.xyz * p.z; }
/** a place along a stem before it strays: right, and up (growth.js along) */
fn along(one: Stem, s: f32) -> vec2f {
  if one.side == 0.0 { return one.foot + vec2f(0.0, s); }
  let a = min(1.0, s / ${SHOOT.long}) * 1.57079633;
  return one.foot + vec2f(one.side * ${SHOOT.out} * sin(a), ${SHOOT.up} * (1.0 - cos(a)) + max(0.0, s - ${SHOOT.long}));
}
/** how far a stem strays at a height, with the height (growth.js bendAt), and how far the wind has it there */
fn bendAt(y: f32) -> vec3f { return vec3f(0.05 * sin(2.3 * y + 0.4) - 0.0195, y, 0.03 * sin(1.7 * y)); }
fn sway(y: f32) -> vec3f {
  let wind = windAt(plant.foot.xyz, 0.6);
  return vec3f(wind.x, 0.0, wind.z) * 0.0035 * y * y * plant.air.x;
}
/** light that is the plant's own, over what the eye has set itself to */
fn glowing(colour: vec3f, at: vec3f, own: vec3f) -> vec4f {
  return vec4f(display(expose_evaluate(weathered(colour, at)) + own), 1.0);
}

struct Blade {
  @builtin(position) clip: vec4f,
  @location(0) at: vec3f,
  @location(1) facing: vec3f,
  @location(2) on: vec2f,                    // along it, and across in half widths
  @location(3) half_: f32,                   // half its width there, metres
  @location(4) @interpolate(flat) leaf: u32,
  @location(5) over: f32,
  @location(6) past: f32,
}
const STALK = 0.1;
/** half a leaf's width along it: a thin stalk, broad soon after, drawn out to a point */
fn outline(u: f32) -> f32 {
  let t = max(u - STALK, 0.0) / (1.0 - STALK);
  return max(pow(t, 0.5) * pow(max(1.0 - t, 0.0), 0.82) / 0.4166, 0.034 * (1.0 - t));
}
@vertex fn leaf_vs(@builtin(vertex_index) id: u32, @builtin(instance_index) k: u32) -> Blade {
  let one = leaves[k];
  let u = f32(id / ${ACROSS + 1}u) / ${ALONG}.0;
  let v = 2.0 * f32(id % ${ACROSS + 1}u) / ${ACROSS}.0 - 1.0;
  let g = one.unrolled;
  let out = plant.right.xyz * one.side;
  let ahead = normalize(out * cos(one.lift) * cos(one.turn) + UP * sin(one.lift) + plant.toward.xyz * sin(one.turn));
  var face = plant.toward.xyz * 0.93 + UP * 0.34;
  face = normalize(face - ahead * dot(face, ahead));
  var side = cross(face, ahead);
  side *= sign(dot(side, UP));
  // along the midrib: rolled up toward the Eye while young, the tip last to open; grown, its own weight bends it
  var p = vec3f(0.0);
  var way = ahead;
  var n = face;
  let flutter = plant.air.x * 0.05 * sin(clock() * (1.3 + one.own) + one.own * 40.0) * g;
  for (var i = 0; i < 12; i++) {
    let s = u * (f32(i) + 0.5) / 12.0;
    let roll = 7.0 * (1.0 - g) * pow(s, 1.25) + flutter * s;
    way = normalize(ahead * cos(roll) + face * sin(roll) - UP * 0.55 * g * s * s);
    n = face * cos(roll) - ahead * sin(roll);
    p += way * (one.long * mix(0.12, 1.0, g) * u / 12.0);
  }
  n = normalize(n - way * dot(n, way));
  side = normalize(side - way * dot(side, way));
  let half_ = 0.5 * one.wide * outline(u) * mix(0.35, 1.0, g);
  let cup = mix(2.6, 0.5, g);
  let ruffle = 0.012 * g * sin(u * 19.0 + one.own * 30.0) * v * v * sin(3.14159 * u);
  p += half_ * (side * sin(cup * v) + n * (1.0 - cos(cup * v))) / cup + n * ruffle;
  var b: Blade;
  b.at = stand(one.at) + p + sway(one.at.y);
  b.facing = normalize(n * cos(cup * v) - side * sin(cup * v));
  b.on = vec2f(u, v);
  b.half_ = half_;
  b.leaf = k;
  b.over = b.at.y - plant.foot.y;
  b.past = groundPast(b.at, max(b.over, 0.0));
  b.clip = clipOf(b.at);
  if g <= 0.001 { b.clip = vec4f(2.0, 2.0, 2.0, 1.0); }
  return b;
}
/** how much of a line of a half width covers a pixel so far from it */
fn line(away: f32, half_: f32, px: f32) -> f32 {
  return clamp((half_ - away) / max(px, 1e-6) + 0.5, 0.0, 1.0) * min(1.0, 2.0 * half_ / max(px, 1e-6) + 0.15);
}
@fragment fn leaf_fs(b: Blade) -> @location(0) vec4f {
  let one = leaves[b.leaf];
  let u = b.on.x;
  let across = b.on.y * b.half_;             // metres from the midrib
  let along = u * one.long;
  // its name: along the midrib, read from the left on either side of the stem
  var read = (u - ${WRITTEN[0]}) / ${WRITTEN[1]};
  if one.side < 0.0 { read = 1.0 - read; }
  let strip = ${WRITTEN[1]} * one.long * ${ROW5[1] / ROW5[0]};
  let down = 0.5 - across / strip;
  let place = vec2f(one.row % ${COLUMNS}.0, floor(one.row / ${COLUMNS}.0)) + clamp(vec2f(read, down), vec2f(0.0), vec2f(1.0));
  let ink = textureSample(names, fine, place * vec2f(${ROW5[0]}.0, ${ROW5[1]}.0) / vec2f(textureDimensions(names)));
  // it is written from its first letter to its last as the leaf opens, brightest where the light is writing
  let front = 1.1 * one.written;
  let on = step(0.0, read) * step(read, 1.0) * step(abs(down - 0.5), 0.5) * (1.0 - smoothstep(front - 0.08, front, read));
  let pen = exp(-pow((read - front + 0.06) / 0.06, 2.0)) * smoothstep(0.0, 0.1, 1.0 - one.written);
  let name = ink.r * on;
  let thrown = ink.b * on;

  let px = pixelSize() * length(b.at);
  let t = max(u - STALK, 0.0) / (1.0 - STALK);
  let midrib = line(abs(across), 0.0036 * (1.0 - 0.75 * t), px);
  // side veins leave the midrib and turn toward the tip as they near the margin
  let out = abs(b.on.y);
  let k = (t - (0.13 + 0.1 * out) * out) * 8.0;
  let off = abs(fract(k) - 0.5) / 8.0 * one.long;
  let sides = line(off, 0.0011, px) * (1.0 - smoothstep(0.72, 0.97, out)) * step(0.0, k) * step(STALK, u);
  let net = 0.5 + 0.5 * sin(along * 900.0 + 7.0 * sin(across * 420.0)) * sin(across * 800.0);
  let vein = max(midrib, 0.75 * sides) * (1.0 - 0.9 * ink.g * on);

  let ray = normalize(b.at);
  var n = normalize(b.facing);
  // the tissue swells a little between its veins
  n = normalize(n + UP * 0.16 * sin(6.28318 * k) * (1.0 - out) * select(-1.0, 1.0, b.on.y > 0.0));
  let l = lightWay();
  let turn = dot(n, l);
  let young = 1.0 - smoothstep(0.5, 1.0, one.unrolled);
  let green = mix(vec3f(0.105, 0.225, 0.032), vec3f(0.24, 0.33, 0.06), max(young, 0.35 * one.own));
  let face = green * (1.0 + 0.55 * vein) * (0.94 + 0.06 * net);
  // what comes through: the light on the far side, warm and yellow green, most where the leaf is thin and toward the sun
  let thin = mix(0.72, 1.12, smoothstep(0.0, 1.0, out)) * (1.0 - 0.62 * vein) * (0.93 + 0.07 * net);
  let through = vec3f(0.36, 0.52, 0.055) * thin;
  let toward = max(dot(ray, l), 0.0);
  let behind = max(0.2 - turn, 0.0) / 1.2 * (1.0 + 1.6 * pow(toward, 5.0));
  let sun = direct_evaluate(vec3f(0.0)) * b.past;
  var colour = face * (sun * max(turn, 0.0) + fill_evaluate(n) * 0.9)
    + through * (sun * behind + fill_evaluate(-n) * 0.55);
  let half_way = normalize(l - ray);
  colour += sun * 0.05 * pow(max(dot(n, half_way), 0.0), 40.0) * step(0.0, turn);

  let night = plant.right.w;
  // The name is written in the stone's light, come up the stem and along the midrib: white gold in the letters, warm on the
  // leaf about them. The leaf is in shade close round it, so that it reads in full sun as it does at night.
  let breath = mix(0.85, 1.1, plant.foot.w);
  let fed = midrib * (1.0 - 0.9 * ink.g * on) * (1.0 - smoothstep(0.1, 0.5, u));
  colour *= (1.0 - 0.8 * ink.g * on) * (1.0 - 0.45 * thrown) * (1.0 - name);
  var own = night * vec3f(0.05, 0.12, 0.03) * thin * (1.0 - name);
  own += breath * (name * (1.0 + 2.0 * pen) * vec3f(2.6, 1.95, 0.95) + ((0.26 + 1.2 * pen) * thrown * (1.0 - name) + 0.7 * fed) * vec3f(1.0, 0.63, 0.2));
  own += (0.5 * one.lit + 0.22 * one.open) * vec3f(0.16, 0.2, 0.03) * (0.5 + thin) * (1.0 - name);
  return glowing(colour, b.at, own);
}

struct Stalk {
  @builtin(position) clip: vec4f,
  @location(0) at: vec3f,
  @location(1) facing: vec3f,
  @location(2) y: f32,
  @location(3) tip: f32,
  @location(4) @interpolate(flat) grown: f32,
}
@vertex fn stem_vs(@builtin(vertex_index) id: u32, @builtin(instance_index) k: u32) -> Stalk {
  let one = stems[k];
  let s = f32(id / ${SIDES + 1}u) / ${RISE}.0;
  let a = 6.283185307 * f32(id % ${SIDES + 1}u) / ${SIDES}.0;
  let end = one.long * smoothstep(0.0, ${RISEN}, one.grown);
  let on = along(one, end * s);
  let ahead = normalize(along(one, end * s + 0.01) - on);
  let y = on.y;
  // thinner the farther along, a shoot thinner than the first stem, and a point at the end
  let thick = select(vec2f(0.0085, 0.005), vec2f(0.0135, 0.0055), one.side == 0.0);
  let r = mix(thick.x, thick.y, end * s / one.long) * smoothstep(0.0, 0.09, end * (1.0 - s));
  let round = (plant.right.xyz * ahead.y - UP * ahead.x) * cos(a) + plant.toward.xyz * sin(a);
  var p: Stalk;
  p.at = stand(bendAt(y) + vec3f(on.x, 0.0, 0.0)) + round * r + sway(y);
  p.facing = round;
  p.y = y;
  p.tip = end * (1.0 - s);
  p.grown = one.grown;
  p.clip = clipOf(p.at);
  return p;
}
@fragment fn stem_fs(p: Stalk) -> @location(0) vec4f {
  let n = normalize(p.facing);
  let l = lightWay();
  let past = groundPast(p.at, max(p.y, 0.0));
  let green = mix(vec3f(0.12, 0.13, 0.05), vec3f(0.15, 0.27, 0.05), smoothstep(0.1, 1.0, p.y));
  let colour = green * lightOn(n, past * max((dot(n, l) + 0.25) / 1.25, 0.0), 0.8, p.at);
  // the stone's light goes up it as it grows
  let rise = exp(-pow(p.tip / 0.11, 2.0)) * (1.0 - p.grown) + 0.5 * exp(-p.y / 0.12);
  // and once grown, a thread of it runs on up to the leaves
  let thread = pow(max(dot(n, -normalize(p.at)), 0.0), 8.0) * p.grown * mix(0.3, 0.5, plant.foot.w);
  return glowing(colour, p.at, vec3f(1.0, 0.66, 0.2) * (0.55 * rise + thread) + plant.right.w * vec3f(0.02, 0.045, 0.01));
}

struct Stone { @builtin(position) clip: vec4f, @location(0) at: vec3f, @location(1) facing: vec3f, @location(2) p: vec3f }
@vertex fn stone_vs(@builtin(vertex_index) id: u32) -> Stone {
  let a = 6.283185307 * f32(id % ${ROUND + 1}u) / ${ROUND}.0;
  let b = 3.14159265 * f32(id / ${ROUND + 1}u) / ${DOWN}.0;
  let ball = vec3f(sin(b) * cos(a), cos(b), sin(b) * sin(a));
  let uneven = 1.0 + 0.05 * sin(3.0 * ball.x + 1.0) + 0.04 * sin(4.0 * ball.z + 2.0 * ball.x);
  let size = vec3f(0.215, 0.105, 0.165) * uneven;
  var s: Stone;
  s.at = stand(ball * size + UP * 0.035);
  let n = normalize(ball / size);
  s.facing = plant.right.xyz * n.x + UP * n.y + plant.toward.xyz * n.z;
  s.p = ball;
  s.clip = clipOf(s.at);
  return s;
}
@fragment fn stone_fs(s: Stone) -> @location(0) vec4f {
  let n = normalize(s.facing);
  let colour = vec3f(0.115, 0.1, 0.09) * lightOn(n, max(dot(n, lightWay()), 0.0) * groundPast(s.at, max(s.at.y - plant.foot.y, 0.0)), 0.8, s.at);
  // light in its cracks, and through it all round them
  let q = s.p * 2.6;
  let w = q + 0.55 * vec3f(sin(2.1 * q.y + 1.0), sin(1.9 * q.z), sin(2.3 * q.x + 2.0));
  let crack = abs(sin(1.7 * w.x + 0.6) * sin(1.9 * w.z + 0.3) + 0.35 * sin(1.3 * w.y + w.x));
  let px = pixelSize() * length(s.at) / 0.1;
  let light = 1.0 - smoothstep(0.012, 0.06 + px, crack);
  // closed, it pulses slowly; it glows steadily while the plant is up
  let breath = mix(mix(0.2, 1.5, plant.foot.w), 1.3, plant.toward.w);
  let own = vec3f(1.0, 0.63, 0.2) * breath * (0.9 * light + 0.22 * exp(-5.0 * crack) + 0.03);
  return glowing(colour, s.at, own);
}

struct Halo { @builtin(position) clip: vec4f, @location(0) p: vec2f }
@vertex fn halo_vs(@builtin(vertex_index) id: u32) -> Halo {
  let p = vec2f(f32(id & 1u), f32(id >> 1u)) * 2.0 - 1.0;
  var h: Halo;
  h.p = p;
  // (drawn nearer along the same rays, so that the ground before the stone does not cut it off)
  h.clip = clipOf((stand(vec3f(0.0, 0.1, 0.0)) + plant.right.xyz * p.x * 1.1 + UP * p.y * 0.6) * 0.7);
  return h;
}
@fragment fn halo_fs(h: Halo) -> @location(0) vec4f {
  let r = dot(h.p, h.p);
  let light = max(exp(-4.5 * r) - 0.0111, 0.0) * mix(mix(0.12, 1.3, plant.foot.w), 0.8, plant.toward.w) * mix(0.3, 0.62, plant.right.w);
  return vec4f(vec3f(1.0, 0.62, 0.2) * light, 0.0);   // added to what is there
}`
);
function writeNames(device, gpu, names) {
  const [wide, high] = (
    /** @type {[number, number]} */
    ROW5
  );
  const size = [wide * COLUMNS, high * Math.max(1, Math.ceil(names.length / COLUMNS))];
  const texture = gpu.texture({
    label: "Arising leaf names",
    size,
    format: "rgba8unorm",
    mipLevelCount: SIZES,
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT
  });
  for (let level = 0; level < SIZES; level++) {
    const scale = 1 / 2 ** level;
    const canvas = new OffscreenCanvas(size[0] * scale, size[1] * scale);
    const draw = canvas.getContext("2d");
    if (!draw) throw new Error("The leaves: the browser gives no 2D canvas to write their names on.");
    draw.scale(scale, scale);
    draw.fillStyle = "#000";
    draw.fillRect(0, 0, size[0], size[1]);
    draw.textAlign = "center";
    draw.textBaseline = "middle";
    draw.lineJoin = "round";
    for (const [row, name] of names.entries()) {
      let px = 96;
      const set = () => {
        draw.font = `600 ${px}px "Avenir Next", Avenir, "Segoe UI", system-ui, sans-serif`;
      };
      set();
      px = Math.min(px, px * (wide - 36) / draw.measureText(name).width);
      set();
      const at2 = (
        /** @type {const} */
        [(row % COLUMNS + 0.5) * wide, (Math.floor(row / COLUMNS) + 0.52) * high]
      );
      draw.globalCompositeOperation = "lighter";
      draw.strokeStyle = "#000";
      for (
        const [colour, line, blur] of
        /** @type {const} */
        [
          ["#00f", 22, 26],
          ["#0f0", 16, 6]
        ]
      ) {
        draw.shadowColor = colour;
        draw.shadowBlur = blur * scale;
        draw.lineWidth = line;
        draw.strokeText(name, ...at2);
      }
      draw.shadowColor = "transparent";
      draw.fillStyle = "#f00";
      draw.fillText(name, ...at2);
      draw.globalCompositeOperation = "source-over";
    }
    device.queue.copyExternalImageToTexture({ source: canvas }, { texture, mipLevel: level }, [
      canvas.width,
      canvas.height
    ]);
  }
  return texture;
}
function gridOf(along2, across) {
  const indices = [];
  for (let i = 0; i < along2; i++)
    for (let j = 0; j < across; j++) {
      const a = i * (across + 1) + j;
      indices.push(a, a + 1, a + across + 1, a + 1, a + across + 2, a + across + 1);
    }
  return indices;
}
function reachOf({ east, north, right, toward: toward4, away, up, hidden, growth, stone: shows }) {
  const stand = ([r, y, t]) => [east + right[0] * r + toward4[0] * t, up() + y, north + right[2] * r + toward4[2] * t];
  function midrib(s) {
    const [r, y, t] = s.at;
    const points = [];
    let [pr, py, pt] = [r, y, t];
    for (let i = 0; i < 12; i++) {
      const u = (i + 0.5) / 12;
      const [a, b, c] = [
        s.side * Math.cos(s.lift) * Math.cos(s.turn),
        Math.sin(s.lift) - 0.55 * u * u,
        Math.sin(s.turn)
      ];
      const step = s.length * (0.12 + 0.88 * s.unrolled) / 12 / Math.hypot(a, b, c);
      [pr, py, pt] = [pr + a * step, py + b * step, pt + c * step];
      if (i === 1 || i === 5 || i === 11) points.push(stand([pr, py, pt]));
    }
    return points;
  }
  function onScreen(v, w, h) {
    const scale = focal(v, w, h);
    return growth.shown().flatMap((s) => {
      if (s.unrolled < 0.6 && !s.open || !s.wanted) return [];
      const points = midrib(s).map((p) => project(v, p, w, h));
      const middle = points[1];
      if (points.some((p) => !p) || !middle) return [];
      return [{ shown: s, points, middle, half: 0.5 * s.width * scale / Math.hypot(...stand(s.at)) }];
    });
  }
  const stoneOn = (v, w, h) => {
    const middle = project(v, stand([0, 0.05, 0]), w, h);
    return middle && { middle, half: 0.2 * focal(v, w, h) / Math.hypot(east, up(), north) };
  };
  const toLine = ([x, y], [ax, ay], [bx, by]) => {
    const [dx, dy] = [bx - ax, by - ay];
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(x - ax - t * dx, y - ay - t * dy);
  };
  function find(v, w, h, x, y, finger) {
    if (hidden()) return null;
    let best = null;
    let least = 1;
    for (const { shown, points, half: half2 } of onScreen(v, w, h)) {
      const d = Math.min(toLine([x, y], points[0], points[1]), toLine([x, y], points[1], points[2])) / Math.max(half2, finger);
      if (d < least) [best, least] = [shown, d];
    }
    if (best) return best;
    const stone = shows && stoneOn(v, w, h);
    return stone && Math.hypot(x - stone.middle[0], y - stone.middle[1]) < Math.max(stone.half, finger) ? "stone" : null;
  }
  function frame(w, h) {
    const { left, right: end, top } = growth.room();
    const tall = top + 0.3;
    const aside = 0.5 * (left + end);
    const far2 = Math.hypot(away, up());
    const reach = Math.min(w / (end - left + 0.4), h / tall) * 0.94;
    const middle = up() + 0.5 * tall - 0.12;
    return {
      pan: Math.atan2(east + right[0] * aside, north + right[2] * aside) * 180 / Math.PI,
      tilt: Math.atan2(middle, away) * 180 / Math.PI,
      fov: Math.max(1, 2 * Math.atan(Math.max(w, h) / 2 / (reach * far2)) * 180 / Math.PI)
    };
  }
  return { find, frame, onScreen };
}
async function createSeed({ device, code, layout, group, formats: formats2, depth, stats, pictureValues }, scene2, seed, stone = true) {
  const still = () => scene2.still() || scene2.wind.held !== null;
  const gpu = allocator(device, stats);
  const leaves = seed.touched.menu ?? [];
  const growth = createGrowth(leaves);
  const [east, north] = [seed.x, -seed.z];
  const away = Math.hypot(east, north);
  const right = [north / away, 0, -east / away];
  const toward4 = [-east / away, 0, -north / away];
  let up = 0;
  let hidden = false;
  let held = (
    /** @type {import('./growth.js').Leaf|null} */
    null
  );
  const most = { leaves: Math.max(1, growth.most.leaves), stems: growth.most.stems };
  const module = await compileWGSL(device, "Arising seed", code + shaders(most.leaves, most.stems));
  const { VERTEX, FRAGMENT } = GPUShaderStage;
  const own2 = device.createBindGroupLayout({
    label: "Arising seed",
    entries: [
      ...[0, 1, 2].map((binding) => ({ binding, visibility: VERTEX | FRAGMENT, buffer: {} })),
      { binding: 3, visibility: FRAGMENT, texture: {} },
      { binding: 4, visibility: FRAGMENT, sampler: {} }
    ]
  });
  const values = [16, EACH2 * most.leaves, EACH_STEM * most.stems].map((n) => new Float32Array(n));
  const [plantValues, leafValues, stemValues] = (
    /** @type {[Float32Array, Float32Array, Float32Array]} */
    values
  );
  const buffers = values.map(
    (v) => gpu.buffer({ label: "Arising seed", size: v.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST })
  );
  const names = writeNames(device, gpu, growth.names);
  const bound = device.createBindGroup({
    layout: own2,
    entries: [
      ...buffers.map((buffer, binding) => ({ binding, resource: { buffer } })),
      { binding: 3, resource: names.createView() },
      {
        binding: 4,
        resource: device.createSampler({
          minFilter: "linear",
          magFilter: "linear",
          mipmapFilter: "linear",
          maxAnisotropy: 4
        })
      }
    ]
  });
  const meshes = { leaf: gridOf(ALONG, ACROSS), stem: gridOf(RISE, SIDES), stone: gridOf(DOWN, ROUND) };
  const all = Uint16Array.from(Object.values(meshes).flat());
  const indexBuffer = gpu.buffer({
    label: "Arising seed triangles",
    size: all.byteLength + all.byteLength % 4,
    usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST
  });
  device.queue.writeBuffer(indexBuffer, 0, all.length % 2 ? Uint16Array.from([...all, 0]) : all);
  const starts = { leaf: 0, stem: meshes.leaf.length, stone: meshes.leaf.length + meshes.stem.length };
  const add = (
    /** @type {const} */
    { srcFactor: "one", dstFactor: "one-minus-src-alpha" }
  );
  const pipelines = /* @__PURE__ */ new Map();
  const building = formats2.flatMap(
    (format) => ["leaf", "stem", "stone", "halo"].map(async (part2) => {
      const soft = part2 === "halo";
      pipelines.set(
        `${part2} ${format}`,
        await device.createRenderPipelineAsync({
          label: `Arising seed, ${part2} ${format}`,
          layout: device.createPipelineLayout({ bindGroupLayouts: [layout, own2] }),
          vertex: { module, entryPoint: `${part2}_vs` },
          fragment: {
            module,
            entryPoint: `${part2}_fs`,
            targets: [soft ? { format, blend: { color: add, alpha: add } } : { format }]
          },
          primitive: { topology: soft ? "triangle-strip" : "triangle-list" },
          depthStencil: soft ? depth.blended : depth.solid
        })
      );
      stats.pipelineBuilds++;
    })
  );
  await Promise.all(building);
  let air = still() ? 0 : 1;
  let then = 0;
  let leafCount = 0;
  let stemCount = 0;
  function prepare() {
    const now = performance.now();
    growth.advance(now, still());
    const stems = growth.stems();
    const shown = growth.shown();
    leafCount = shown.length;
    stemCount = stems.length;
    const night2 = darkness(pictureValues());
    const passed = Math.min(0.1, (now - then) / 1e3);
    then = now;
    air = still() ? 0 : Math.min(1, Math.max(0, air + (held ? -3 : 3) * passed));
    const breath2 = still() ? 0.7 : 0.5 - 0.5 * Math.cos(now / 9e3 * 2 * Math.PI);
    plantValues.set([east, up, north, breath2, ...right, night2, ...toward4, stems[0]?.grown ?? 0, air]);
    leafValues.fill(0);
    for (const [i, s] of shown.entries())
      leafValues.set(
        [
          ...[...s.at, s.side, s.lift, s.turn, s.unrolled, s.written, s.length, s.width, s.row, s.own],
          ...[Number(s.leaf === held), Number(s.open)]
        ],
        i * EACH2
      );
    for (const [i, s] of stems.entries()) stemValues.set([...s.foot, s.side, s.long, s.grown], EACH_STEM * i);
    for (const [i, v] of values.entries()) device.queue.writeBuffer(
      /** @type {GPUBuffer} */
      buffers[i],
      0,
      v
    );
  }
  function drawPart(pass2, format, part2, count) {
    if (!count) return;
    pass2.setPipeline(pipelines.get(`${part2} ${format}`));
    pass2.drawIndexed(meshes[part2].length, count, starts[part2]);
  }
  const reached = reachOf({ east, north, right, toward: toward4, away, up: () => up, hidden: () => hidden, growth, stone });
  return {
    name: "seed",
    prepare,
    solid(pass2, format) {
      if (hidden) return;
      pass2.setBindGroup(0, group);
      pass2.setBindGroup(1, bound);
      pass2.setIndexBuffer(indexBuffer, "uint16");
      drawPart(pass2, format, "stone", Number(stone));
      drawPart(pass2, format, "stem", stemCount);
      drawPart(pass2, format, "leaf", leafCount);
    },
    blended(pass2, format) {
      if (hidden || !stone) return;
      pass2.setPipeline(pipelines.get(`halo ${format}`));
      pass2.setBindGroup(0, group);
      pass2.setBindGroup(1, bound);
      pass2.draw(4);
    },
    setLand(land) {
      up = land.height(east, north) - land.eye - (stone ? 0 : TOP2 + 0.03);
      hidden = land.hides(east, north, 0.7, up + 2.2);
    },
    destroy() {
      for (const buffer of [...buffers, indexBuffer]) gpu.free(buffer);
      gpu.free(names);
    },
    growth,
    ...{ stone, touched: seed.touched },
    /** where its stone is, from the Eye */
    home: () => [east, up + 0.1, north],
    ...reached,
    /** @param {import('./growth.js').Leaf|null} leaf */
    hold(leaf) {
      held = leaf;
    }
  };
}

// src/arising/stones.js
var TALL2 = 0.62;
var STANDS = 0.2;
var linear = (colour) => `vec3f(${colour.map((x) => (x ** 2.2).toFixed(6)).join(", ")})`;
var DRAW4 = (
  /* wgsl */
  `
@group(1) @binding(0) var<uniform> seed: vec4u;
const SOIL = ${linear(bellstone_estuary_default.materials.soil)};
const STONE = ${linear(bellstone_estuary_default.materials.pebbles)};
struct Corner {
  @builtin(position) clip: vec4f,
  @location(0) at: vec3f,
  @location(1) facing: vec3f,
  @location(2) over: f32,
  @location(3) skin: vec3f,
  @location(6) past: f32,
  @location(4) @interpolate(flat) slow: f32,
  @location(5) @interpolate(flat) colour: vec3f,
}
fn north(p: vec3f) -> vec3f { return vec3f(p.x, p.y, -p.z); }
// stone: its middle on the ground from the Eye, its half width; lies: the ground's slope there, its turn, its tone
@vertex fn stone_vs(@location(0) corner: vec3f, @location(1) face: vec3f, @location(2) stone: vec4f, @location(3) lies: vec4f) -> Corner {
  let c = cos(lies.z);
  let s = sin(lies.z);
  let r = stone.w;
  let size = vec3f(r, ${TALL2} * r, r);
  var at = corner * size;
  var n = face / size;
  at = vec3f(c * at.x - s * at.z, at.y + ${TALL2 * STANDS} * r, s * at.x + c * at.z);
  n = vec3f(c * n.x - s * n.z, n.y, s * n.x + c * n.z);
  var out: Corner;
  out.over = at.y / (${TALL2} * r);
  at.y += dot(lies.xy, at.xz);
  n = vec3f(n.x - lies.x * n.y, n.y, n.z - lies.y * n.y);
  let p = stone.xyz + at;
  out.at = north(p);
  out.facing = normalize(n);
  out.past = groundPast(out.at, max(at.y, 0.0));
  out.skin = p + vec3f(0.0, grid[0] + terrainClearance, 0.0);
  out.slow = fract(lies.w * 7.3);
  // clods of the soil itself among the stones
  out.colour = select(mix(0.72 * STONE, vec3f(0.135, 0.128, 0.115), fract(lies.w * 3.7)), SOIL * 0.85, lies.w < 0.35);
  // a corner the lens cannot show, or shows past the seam of a view all round, falls on the stone's middle
  let middle = clipOf(north(stone.xyz));
  out.clip = clipOf(out.at);
  if (out.clip.z > 1.0 || abs(out.clip.x - middle.x) * view[3].x * pixelSize() > 3.14159) { out.clip = middle; }
  return out;
}
@fragment fn stone_fs(p: Corner) -> @location(0) vec4f {
  let v = normalize(-p.at);
  let low = smoothstep(-0.05, 0.35, p.over);
  let skin = rockSkin(p.colour, normalize(p.facing), p.skin, p.slow, 1.0, low, pixelSize() * length(p.at), seed.x);
  var n = north(skin.facing);
  if (dot(n, v) < 0.02) { n = normalize(n + v * (0.02 - dot(n, v))); }
  let variance = 0.4 * (1.0 - exp(-0.6 / 0.4));
  return vec4f(shown(weathered(shadeRough(snowedOn(skin.colour, normalize(p.facing).y, 0.8), n, v, variance, mix(-0.6, 0.6, low), p.past, p.at), p.at)), 1.0);
}
`
);
async function createStones({ device, code, layout, group, formats: formats2, depth, stats, pictureValues }, { things }) {
  const { seed } = bellstone_estuary_default.meadow;
  const { stones } = things.cover;
  const gpu = allocator(device, stats);
  const module = await compileWGSL(device, "Arising small stones", code + NOISE + ROCK_SKIN + ROCK_LIT + DRAW4);
  const made = (label, data, usage) => {
    const buffer = gpu.buffer({ label, size: data.byteLength, usage: usage | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(buffer, 0, data);
    return buffer;
  };
  const own2 = device.createBindGroupLayout({
    entries: [{ binding: 0, visibility: GPUShaderStage.FRAGMENT, buffer: {} }]
  });
  const number = made("Arising stone seed", Uint32Array.of(seed, 0, 0, 0), GPUBufferUsage.UNIFORM);
  const numbered = device.createBindGroup({ layout: own2, entries: [{ binding: 0, resource: { buffer: number } }] });
  const corners = made("Arising stone forms", stones.corners, GPUBufferUsage.VERTEX);
  const indices = made("Arising stone indices", stones.indices, GPUBufferUsage.INDEX);
  const each = made("Arising stones", stones.stones, GPUBufferUsage.VERTEX);
  const pipelines = /* @__PURE__ */ new Map();
  for (const format of formats2) {
    pipelines.set(
      format,
      await device.createRenderPipelineAsync({
        label: `Arising small stones ${format}`,
        layout: device.createPipelineLayout({ bindGroupLayouts: [layout, own2] }),
        vertex: {
          module,
          entryPoint: "stone_vs",
          buffers: [
            {
              arrayStride: 24,
              attributes: [
                { shaderLocation: 0, offset: 0, format: "float32x3" },
                { shaderLocation: 1, offset: 12, format: "float32x3" }
              ]
            },
            {
              arrayStride: 32,
              stepMode: "instance",
              attributes: [
                { shaderLocation: 2, offset: 0, format: "float32x4" },
                { shaderLocation: 3, offset: 16, format: "float32x4" }
              ]
            }
          ]
        },
        fragment: { module, entryPoint: "stone_fs", targets: [{ format }] },
        primitive: { cullMode: "none" },
        depthStencil: depth.solid
      })
    );
    stats.pipelineBuilds++;
  }
  return {
    name: "stones",
    solid(pass2, format) {
      pass2.setPipeline(pipelines.get(format));
      pass2.setBindGroup(0, group);
      pass2.setBindGroup(1, numbered);
      pass2.setVertexBuffer(0, corners);
      pass2.setVertexBuffer(1, each);
      pass2.setIndexBuffer(indices, "uint16");
      const camera = pictureValues();
      const outside = camera[14] < 0.5 ? frustum(camera, 1) : () => false;
      for (const { draw, box } of stones.draws) if (!outside(...box)) pass2.drawIndexed(...draw);
    },
    destroy() {
      for (const buffer of [number, corners, indices, each]) gpu.free(buffer);
    }
  };
}

// src/arising/walking.js
var FIRST4 = 4;
var STRIDE2 = 0.66;
var ASIDE2 = 0.16;
var COMES3 = 0.5;
var STAYS = 7;
var GOES5 = 2.5;
var REACH2 = 0.55;
var ROW6 = 8;
var rad4 = Math.PI / 180;
var PRINTS = (
  /* wgsl */
  `
@group(1) @binding(0) var ground: texture_2d<f32>;
struct Print { @builtin(position) clip: vec4f, @location(0) @interpolate(flat) at: vec4f, @location(1) @interpolate(flat) how: vec4f }
@vertex fn print_vs(@builtin(vertex_index) i: u32, @location(0) at: vec4f, @location(1) how: vec4f) -> Print {
  let corner = vec2f(f32(i & 1u), f32(i >> 1u)) * 2.0 - 1.0;
  let away = length(at.xyz);
  let here = clipOf(at.xyz);
  let front = clipOf(at.xyz * max(1.0 - ${REACH2} / away, 0.1));
  let wide = 1.6 * ${REACH2} / (pixelSize() * away) / view[3].xy;
  return Print(vec4f(here.xy + corner * wide * here.w, front.z / front.w * here.w, here.w), at, how);
}
fn oval(p: vec2f, middle: vec2f, size: vec2f) -> f32 {
  let q = (p - middle) / size;
  return exp(-1.4 * pow(dot(q, q), 2.0));
}
@fragment fn print_fs(s: Print) -> @location(0) vec4f {
  let far = abs(textureLoad(ground, vec2i(s.clip.xy), 0).x);
  if far == 0.0 { return vec4f(0.0); }
  let off = rayOf(s.clip.xy) * far - s.at.xyz;
  // along the foot and across it, on the ground
  // (a little over life size)
  let p = vec2f(dot(off.xz, s.how.xy), dot(off.xz, vec2f(s.how.y, -s.how.x)) * s.how.z) / 1.5;
  let foot = max(max(oval(p, vec2f(0.07, -0.008), vec2f(0.085, 0.052)), oval(p, vec2f(-0.085, 0.004), vec2f(0.055, 0.036))),
    0.85 * oval(p, vec2f(-0.01, 0.014), vec2f(0.09, 0.03)));
  let round_ = exp(-9.0 * dot(off, off) / (${REACH2} * ${REACH2}) * 0.8);
  let lit = (foot + 0.16 * round_) * s.at.w;
  return vec4f(vec3f(1.0, 0.82, 0.52) * lit * mix(0.42, 0.62, s.how.w), 0.0);
}`
);
async function createWalking(context, { things: { rocks }, still }) {
  const { device, code, layout, group, formats: formats2, depth, stats, pictureValues, hits } = context;
  const gpu = allocator(device, stats);
  const own2 = device.createBindGroupLayout({
    entries: [{ binding: 0, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: "unfilterable-float" } }]
  });
  const module = await compileWGSL(device, "Arising walking", code + PRINTS);
  const light = (
    /** @type {const} */
    { srcFactor: "one", dstFactor: "one" }
  );
  const rows = {
    ...{ arrayStride: 4 * ROW6, stepMode: (
      /** @type {const} */
      "instance"
    ) },
    attributes: [0, 1].map((i) => ({
      ...{ shaderLocation: i, offset: 16 * i },
      format: (
        /** @type {const} */
        "float32x4"
      )
    }))
  };
  const pipelines = /* @__PURE__ */ new Map();
  for (const format of formats2) {
    const pipeline = await device.createRenderPipelineAsync({
      label: `Arising walking ${format}`,
      layout: device.createPipelineLayout({ bindGroupLayouts: [layout, own2] }),
      vertex: { module, entryPoint: "print_vs", buffers: [rows] },
      fragment: { module, entryPoint: "print_fs", targets: [{ format, blend: { color: light, alpha: light } }] },
      primitive: { topology: "triangle-strip" },
      depthStencil: depth.blended
    });
    pipelines.set(format, pipeline);
    stats.pipelineBuilds++;
  }
  let land = (
    /** @type {import('./ground.js').Ground|null} */
    null
  );
  let prints = [];
  let now = null;
  let long = 0;
  let gone = Infinity;
  let held = (
    /** @type {GPUBuffer|null} */
    null
  );
  let bound = (
    /** @type {GPUBindGroup|null} */
    null
  );
  let seen = (
    /** @type {GPUTextureView|null} */
    null
  );
  function lit({ falls }, at2) {
    const t = at2;
    if (still()) return Number(at2 < gone && t < long);
    const last = 1 - ease((at2 - gone) / 1.2);
    return ease((t - falls) / COMES3) * (1 - ease((t - falls - COMES3 - STAYS) / GOES5)) * last;
  }
  function end() {
    prints = [];
    now = null;
  }
  function prepare() {
    if (!now || !held) return;
    const at2 = now.time.now();
    if (at2 > long || at2 > gone + 1.2) return end();
    const picture = hits();
    if (picture && picture !== seen) {
      seen = picture;
      bound = device.createBindGroup({ layout: own2, entries: [{ binding: 0, resource: picture }] });
    }
    const dark = darkness(pictureValues());
    const values = prints.flatMap((one) => [...one.at, lit(one, at2), ...one.way, one.side, dark]);
    device.queue.writeBuffer(held, 0, Float32Array.from(values));
  }
  return {
    name: "walking",
    /** what one takes when it begins (processes.js) */
    ...{ needs: ["steps"], uses: ["view"] },
    prepare: () => now?.alone(prepare),
    blended(pass2, format) {
      if (!prints.length || !held || !bound) return;
      pass2.setPipeline(pipelines.get(format));
      pass2.setBindGroup(0, group);
      pass2.setBindGroup(1, bound);
      pass2.setVertexBuffer(0, held);
      pass2.draw(4, prints.length);
    },
    setLand(given2) {
      land = given2;
    },
    destroy() {
      if (held) gpu.free(held);
    },
    /** Walk along the bearing of `view`. @param {{count: number, interval: number}} of @param {any} _state
     * @param {{pan: number, tilt: number, fov: number}} view @param {import('./processes.js').With} with_ @returns {import('./processes.js').Playing | {hidden: string}} */
    begin({ count, interval }, _state, view, { time, alone }) {
      if (!land) throw new Error("Walking: set the land (setLand) before it starts.");
      const { height, water, eye } = land;
      const way = [Math.sin(view.pan * rad4), Math.cos(view.pan * rad4)];
      const inRock = (east, north) => rocks.some((r) => Math.hypot(east - r.x, north + r.z) < 0.62 * r.width + 0.1);
      const steps = Array.from({ length: count }, (_, i) => {
        const [on, side] = [FIRST4 + i * STRIDE2, i % 2 ? 1 : -1];
        const east = way[0] * on + way[1] * ASIDE2 * side;
        const north = way[1] * on - way[0] * ASIDE2 * side;
        return { east, north, side, falls: i * interval };
      });
      const dry = steps.filter(({ east, north }) => height(east, north) > water(east, north) && !inRock(east, north));
      if (!dry.length) return { hidden: "There is no ground to walk on that way." };
      prints = dry.map(({ east, north, side, falls }) => ({
        ...{ at: [east, height(east, north) - eye + 0.02, north], way },
        ...{ side, falls }
      }));
      const size = 4 * ROW6 * prints.length;
      if (!held || held.size < size) {
        if (held) gpu.free(held);
        const { VERTEX, COPY_DST } = GPUBufferUsage;
        held = gpu.buffer({ label: "Arising footprints", size, usage: VERTEX | COPY_DST });
      }
      const mine = { time, alone };
      now = mine;
      long = (count - 1) * interval + COMES3 + STAYS + GOES5;
      gone = Infinity;
      const middle = prints[Math.floor(prints.length / 2)].at;
      const tilt = Math.atan2(middle[1], Math.hypot(middle[0], middle[2])) / rad4 + 5;
      return {
        view: { pan: view.pan, tilt, fov: Math.max(46, view.fov) },
        moving: () => now === mine,
        progress: () => `step ${Math.min(count, Math.floor(time.now() / interval) + 1)} of ${count}`,
        /** (they are put out early) */
        stop() {
          if (now === mine && gone === Infinity) gone = time.now();
        },
        end: () => now === mine && end(),
        /** Whether a point of the picture is on a print that is lit; `finger` is its least reach, pixels. */
        find: (v, w, h, x, y, finger) => now === mine && prints.some((one) => {
          const place2 = (
            /** @type {[number, number, number]} */
            one.at
          );
          const at2 = lit(one, time.now()) > 0.1 && project(v, place2, w, h);
          return at2 && Math.hypot(x - at2[0], y - at2[1]) < finger;
        })
      };
    },
    /** Whether one is going on. */
    moving: () => now !== null && !now.time.paused()
  };
}

// src/arising/mirror.js
var STEPS = 12;
var RIM = STEPS / 4;
var COLOUR = RIM + 1;
var MIRROR_LAYERS = COLOUR + 1;
var width = () => Math.floor(rings / 2) + 1;
var FARTHEST2 = 4e4;
var MAKE = () => (
  /* wgsl */
  `
${PICTURED}
@group(1) @binding(3) var<storage, read> trees: array<Pictured>;
@group(1) @binding(0) var river: texture_2d<f32>;   // its level, metres over the sea's zero
@group(1) @binding(1) var made: texture_storage_2d_array<rgba16float, write>;
@group(1) @binding(2) var<uniform> snow: vec4f;    // the snow line, and whether there is snow over it
const TAPS = 112;
const FARTHEST = ${FARTHEST2}.0;
/** how steeply the land climbs to the east and to the north, over a hundredth of its distance */
fn slopeAt(r: f32, bearing: f32) -> vec2f {
  return terrainSlope(vec2f(cos(bearing), -sin(bearing)) * max(r, 0.01), max(0.01 * r, 0.5));
}
@compute @workgroup_size(8, 8) fn profile_cs(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= ${width()}u || id.y >= ${columns}u) { return; }
  let row = 2u * id.x;
  let r = terrainRadius(row);
  // the water's level there, or the land's own height where it is dry
  let level = max(max(terrainSea, textureLoad(river, vec2u(row, id.y), 0).x), grid[row * ${columns}u + id.y]);
  let first = 0.5 * (r + terrainR0) * terrainDu;
  let grow = pow(FARTHEST / first, 1.0 / f32(TAPS - 1));
  var tans: array<f32, TAPS>;
  var rim = 0.0;
  var s = first;
  for (var k = 0; k < TAPS; k++) {
    let ring = log(1.0 + (r + s) / terrainR0) / terrainDu;
    tans[k] = (terrainPlace(f32(id.y), ring) - level) / s;
    rim = max(rim, tans[k]);
    s *= grow;
  }
  var far: array<f32, ${STEPS}>;
  var j = 0;
  var before = 0.0;
  s = first;
  for (var k = 0; k < TAPS && j < ${STEPS}; k++) {
    while (j < ${STEPS}) {
      let want = rim * (f32(j) + 0.5) / ${STEPS}.0;
      if (tans[k] < want) { break; }
      let part = select(clamp((want - before) / max(tans[k] - before, 1e-6), 0.0, 1.0), 1.0, k == 0);
      far[j] = log2(1.0 + s * pow(grow, part - 1.0));
      j++;
    }
    before = tans[k];
    s *= grow;
  }
  for (; j < ${STEPS}; j++) { far[j] = log2(1.0 + FARTHEST); }
  for (var k = 0; k < ${RIM}; k++) {
    textureStore(made, id.xy, k, vec4f(far[4 * k], far[4 * k + 1], far[4 * k + 2], far[4 * k + 3]));
  }
  // the two nearest trees whose picture stands across this bearing (a little wider: a ripple turns the ray)
  let bearing = f32(id.y) * terrainDu;
  let out_ = vec2f(cos(bearing), sin(bearing));
  var two = vec2f(0.0);
  var near = vec2f(FARTHEST);
  for (var i = 0u; i < arrayLength(&trees); i++) {
    let tree = trees[i];
    let away = dot(tree.foot.xz, out_) - r;
    let aside = abs(dot(tree.foot.xz, vec2f(-out_.y, out_.x)));
    if (tree.half <= 0.0 || away <= 0.0 || aside > tree.half + ${ASIDE} * away) { continue; }
    if (away < near.x) { near = vec2f(away, near.x); two = vec2f(f32(i + 1u), two.x); }
    else if (away < near.y) { near.y = away; two.y = f32(i + 1u); }
  }
  textureStore(made, id.xy, ${RIM}, vec4f(rim, two, slopeAt(r, bearing).y));
}
// the ground's means (land.wgsl), under the share of it that is meadow: its grass and the flowers in it
@compute @workgroup_size(8, 8) fn colour_cs(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= ${width()}u || id.y >= ${columns}u) { return; }
  const WIDE = 1e6;
  let r = max(terrainRadius(2u * id.x), 0.01);
  let bearing = f32(id.y) * terrainDu;
  let way = vec2f(cos(bearing), -sin(bearing));   // east, north
  let p = way * r;
  let ground = terrainSurface(r, way, terrainAzimuth(way));
  let high = max(ground.x - terrainSea, 0.2);   // (under the sea, the shore's own ground)
  let grown = view[9].z;
  let land = landAt(vec3f(p.x, high, p.y), ground.yz, WIDE, vec3f(snow.xy, seasonNow().snow), 1.0 - grown);
  let stands = clamp(land.stand, 0.0, 1.0) * grown;
  let grass = mix(MEADOW_ROOT, MEADOW_TIP, 0.8) * meadowTint(meadowGrain(vec2f(p.x, -p.y), WIDE)) * view[7].xyz;
  var colour = mix(land.colour, grass, stands);
  if (stands > 0.01) {
    let place = vec3f(p.x, ground.x, -p.y);
    colour = mix(colour, flowerMean(place), flowerCovers(place, 1.0, 0.2) * view[9].x * stands);
  }
  textureStore(made, id.xy, ${COLOUR}, vec4f(colour, slopeAt(r, bearing).x));
}
`
);
var MIRRORED = () => (
  /* wgsl */
  `
// (textureDimensions tells the store from the empty one there is until it is made)
fn mirrorAt(q: vec2f, layer: i32) -> vec4f {
  let at = vec2f((q.x / (2.0 * DU) + 0.5) / f32(textureDimensions(mirror).x), (q.y / DU + 0.5) / COLUMNS);
  return textureSampleLevel(mirror, smoothly, at, layer, 0.0);
}
/** how far the land is at a share of the steepest tangent ahead */
fn mirrorFar(q: vec2f, share: f32) -> f32 {
  let x = clamp(share * ${STEPS}.0 - 0.5, 0.0, ${STEPS - 1}.0);
  let a = i32(x);
  let b = min(a + 1, ${STEPS - 1});
  let va = mirrorAt(q, a / 4);
  var vb = va;
  if (a / 4 != b / 4) { vb = mirrorAt(q, b / 4); }
  return exp2(mix(va[a % 4], vb[b % 4], x - f32(a))) - 1.0;
}
${PICTURED}
@group(1) @binding(8) var treePictures: texture_2d_array<f32>;
@group(1) @binding(9) var<storage, read> trees: array<Pictured>;
fn treesAcross(q: vec2f) -> vec2f {
  let c = i32(COLUMNS);
  let column = i32(floor(q.y / DU + 0.5));
  let row = min(i32(q.x / (2.0 * DU) + 0.5), i32(textureDimensions(mirror).x) - 1);
  return textureLoad(mirror, vec2i(row, ((column % c) + c) % c % i32(textureDimensions(mirror).y)), ${RIM}, 0).yz;
}
struct Met { colour: vec4f, far: f32 }   // its lit colour times the share it covers, and that share; how far it is
/** A tree (from 1; 0: none) as a ray meets it that leaves the water at p, level over the Eye, climbing tanE a metre along way. */
fn treeMirrored(which: f32, p: vec2f, level: f32, way: vec2f, tanE: f32, spread: f32) -> Met {
  let none = Met(vec4f(0.0), ${FARTHEST2}.0);
  if (which < 0.5) { return none; }
  let i = i32(which + 0.5) - 1;
  let tree = trees[i];
  let grown = tree.grown.x;
  if (grown <= 0.0) { return none; }
  let away = normalize(tree.foot.xz);
  let across = vec2f(-away.y, away.x);
  let far = dot(tree.foot.xz - p, away) / max(dot(way, away), 0.2);
  if (far <= 0.0) { return none; }
  let met = vec3f(p.x + way.x * far, level + tanE * far, p.y + way.y * far);
  let at = vec2f(dot(met.xz - tree.foot.xz, across), met.y - tree.foot.y) / grown;
  let uv = vec2f(0.5 + 0.5 * at.x / tree.half, 1.0 - at.y / tree.tall);
  if (any(uv < vec2f(0.0)) || any(uv > vec2f(1.0))) { return none; }
  // (the wider the ray has spread, the smaller the size of the picture)
  let texel = min(2.0 * tree.half, tree.tall) * grown / f32(textureDimensions(treePictures).x);
  let seen = textureSampleLevel(treePictures, repeating, uv, i, log2(max(0.5 * spread * far / texel, 1.0)));
  if (seen.a < 0.004) { return none; }
  let root = seen.rgb / seen.a;
  // its crown is round to the light
  let e = clamp(vec2f(at.x, at.y - tree.middle) / tree.radii, vec2f(-1.0), vec2f(1.0));
  let front = sqrt(max(1.0 - dot(e, e), 0.0));
  let n = north(normalize(vec3f(across.x * e.x - away.x * front, e.y + 0.15, across.y * e.x - away.y * front)));
  let place = north(met);
  let sun = smoothstep(-0.35, 0.8, dot(n, lightWay())) * landPast(place, max(met.y - tree.foot.y, 0.0));
  return Met(vec4f(root * root * lightOn(n, sun, 0.8, place), 1.0) * seen.a, far);
}
/** The land and the trees a ray r that leaves the water at p (x, z; level over the Eye) meets: their colour in the light and
 * through the air between; and the share of the ray's spread (radians) that meets them and not sky. */
fn landMirrored(p: vec2f, level: f32, r: vec3f, spread: f32) -> vec4f {
  let R = max(length(p), 1e-3);
  let flat_ = max(length(r.xz), 1e-4);
  let tanE = r.y / flat_;
  let away = p / R;
  let way = r.xz / flat_;
  let turn = clamp(atan2(away.x * way.y - away.y * way.x, dot(away, way)), -0.9, 0.9);
  let here = polarOf(p);
  let soft = 2.0 * spread + 0.004;
  // the bearing of what it meets, seen from the Eye, is not the water's: twice round settles it
  var q = vec2f(here.x, here.y + 0.5 * turn);
  var rim = mirrorAt(q, ${RIM}).x;
  let landAhead = rim > 0.0 && tanE <= 1.5 * rim + soft;
  var two = treesAcross(q);
  if (!landAhead && two.x < 0.5) { return vec4f(0.0); }   // open water, or a ray well over the land
  var s = ${FARTHEST2}.0;
  if (two.x > 0.5) { s = max(length(trees[i32(two.x + 0.5) - 1].foot.xz) - R, 0.0); }
  if (landAhead) { s = min(s, mirrorFar(q, clamp(tanE / max(rim, 1e-4), 0.0, 1.0))); }
  q.y = here.y + turn * s / (R + s);
  rim = mirrorAt(q, ${RIM}).x;
  let share = clamp((rim - tanE) / soft + 0.5, 0.0, 1.0) * smoothstep(0.0, 0.004, rim);
  two = treesAcross(q);
  let first = treeMirrored(two.x, p, level, way, tanE, spread);
  var stand = first.colour;
  var tree = first.far;
  if (stand.a < 0.99) {
    let second = treeMirrored(two.y, p, level, way, tanE, spread);
    stand += (1.0 - stand.a) * second.colour;
    tree = min(tree, second.far);
  }
  var ground = 0.0;
  if (share > 0.0) { s = mirrorFar(q, clamp(tanE / max(rim, 1e-4), 0.0, 1.0)); }
  // whichever is nearer stands before the other
  let behind = tree < s;
  if (share > 0.0 && !(behind && stand.a >= 0.99)) {
    let met = p + way * s;
    let there = polarOf(met);
    let seen = mirrorAt(there, ${COLOUR});
    let n = normalize(vec3f(-seen.w, 1.0, -mirrorAt(there, ${RIM}).w));
    let at = north(vec3f(met.x, level + tanE * s, met.y));
    ground = select(share, share * (1.0 - stand.a), behind);
    if (!behind) { stand *= 1.0 - share; }
    stand += vec4f(seen.rgb * lightOn(n, max(dot(n, lightWay()), 0.0) * landPast(at, 0.0), 0.85, at), 1.0) * ground;
  }
  if (stand.a <= 0.0) { return stand; }
  // All of it is seen through the air once, from as far as it is on the mean: the air works out the sky at the horizon, dear
  // even to carry. (The eye's night comes with the water's own colour.)
  let far = mix(tree, s, ground / stand.a);
  return vec4f(air_evaluate(stand.rgb / stand.a, north(vec3f(way.x * far, level + tanE * far, way.y * far))), stand.a);
}`
);
async function createMirror({ device, code, layout, group, stats, pictureValues }, { river, land, snow }) {
  const module = await compileWGSL(device, "Arising mirror", code + land + MAKE());
  const COMPUTE = GPUShaderStage.COMPUTE;
  const own2 = device.createBindGroupLayout({
    label: "Arising mirror",
    entries: [
      { binding: 0, visibility: COMPUTE, texture: { sampleType: "unfilterable-float" } },
      { binding: 1, visibility: COMPUTE, storageTexture: { format: "rgba16float", viewDimension: "2d-array" } },
      { binding: 2, visibility: COMPUTE, buffer: {} },
      { binding: 3, visibility: COMPUTE, buffer: { type: "read-only-storage" } }
    ]
  });
  const from = device.createPipelineLayout({ bindGroupLayouts: [layout, own2] });
  const [profile, colour] = await Promise.all(
    ["profile_cs", "colour_cs"].map(
      (entryPoint) => device.createComputePipelineAsync({
        label: `Arising mirror ${entryPoint}`,
        layout: from,
        compute: { module, entryPoint }
      })
    )
  );
  stats.pipelineBuilds += 2;
  const gpu = allocator(device, stats);
  const { TEXTURE_BINDING, STORAGE_BINDING } = GPUTextureUsage;
  const size = [width(), columns];
  const texture = gpu.texture({
    ...{ label: "Arising mirror", format: "rgba16float", size: [...size, MIRROR_LAYERS] },
    usage: TEXTURE_BINDING | STORAGE_BINDING
  });
  const { UNIFORM, COPY_DST } = GPUBufferUsage;
  const lies = gpu.buffer({ label: "Arising mirror snow", size: 16, usage: UNIFORM | COPY_DST });
  const bind = (rows) => device.createBindGroup({
    layout: own2,
    entries: [
      ...[river.createView(), texture.createView({ dimension: "2d-array" }), { buffer: lies }, { buffer: rows }]
    ].map((resource, binding) => ({ binding, resource }))
  });
  let bound = (
    /** @type {GPUBindGroup|null} */
    null
  );
  let fresh = true;
  let was = "";
  return {
    texture,
    setLand() {
      fresh = true;
    },
    /** @param {GPUBuffer} rows */
    setTrees(rows) {
      bound = bind(rows);
      fresh = true;
    },
    /** @param {GPUCommandEncoder} encoder */
    prepare(encoder) {
      const now = [...seasonIn(pictureValues()), ...snow()];
      const key = now.join();
      if (!fresh && key === was) return;
      device.queue.writeBuffer(lies, 0, Float32Array.from([...snow(), 0, 0]));
      const pass2 = encoder.beginComputePass({ label: "Arising mirror" });
      pass2.setBindGroup(0, group);
      pass2.setBindGroup(1, bound);
      for (const pipeline of fresh ? [profile, colour] : [colour]) {
        pass2.setPipeline(pipeline);
        pass2.dispatchWorkgroups(Math.ceil(size[0] / 8), Math.ceil(size[1] / 8));
      }
      pass2.end();
      fresh = false;
      was = key;
    },
    destroy() {
      gpu.free(texture);
      gpu.free(lies);
    }
  };
}

// src/arising/water-wgsl.js
var GRAVITY = 9.81;
var TILES = [7, 89, 11];
var WAVES_SIDE = 256;
var SWELL = { length: 34, height: 0.42, way: [0.94, -0.34], second: 1.19 };
var K0 = 2 * Math.PI / SWELL.length;
var TOUCH_LASTS = "7.0";
var swellAt = (t) => {
  const turn2 = 2 * Math.PI;
  return [...SWELL.way, Math.sqrt(GRAVITY * K0) * t % turn2, Math.sqrt(GRAVITY * K0 * SWELL.second) * t % turn2];
};
var WAVES3 = (count) => (
  /* wgsl */
  `
@group(0) @binding(0) var<storage, read> waves: array<vec4f>;   // whole waves along and across the tile, slope, phase
@group(0) @binding(1) var made: texture_storage_2d_array<rgba16float, write>;
@group(0) @binding(2) var larger: texture_2d_array<f32>;
@compute @workgroup_size(8, 8) fn waves_cs(@builtin(global_invocation_id) id: vec3u) {
  let p = (vec2f(id.xy) + 0.5) / ${WAVES_SIDE}.0 * 6.2831853;
  var s = vec2f(0.0);
  for (var i = 0u; i < ${count}u; i++) {
    let w = waves[id.z * ${count}u + i];
    let a = dot(w.xy, p) - w.w;
    s += normalize(w.xy) * w.z * 2.155 * cos(a) * exp(sin(a) - 1.0);   // the crests sharper than the troughs
  }
  textureStore(made, id.xy, id.z, vec4f(s, s * s));
}
@compute @workgroup_size(8, 8) fn smaller_cs(@builtin(global_invocation_id) id: vec3u) {
  if (any(id.xy >= textureDimensions(made))) { return; }
  let p = 2u * id.xy;
  textureStore(made, id.xy, id.z, 0.25 * (textureLoad(larger, p, id.z, 0) + textureLoad(larger, p + vec2u(1, 0), id.z, 0)
    + textureLoad(larger, p + vec2u(0, 1), id.z, 0) + textureLoad(larger, p + vec2u(1, 1), id.z, 0)));
}`
);
var grid = () => (
  /* wgsl */
  `
const RINGS = ${rings}.0;
const COLUMNS = ${columns}.0;
const DU = ${du};
const R0 = ${r0}.0;
const K0 = ${K0};
const GRAVITY = ${GRAVITY};
// a place's (u, theta) on the grid, and where that is in a texture of the grid's size
fn polarOf(p: vec2f) -> vec2f { return vec2f(log(1.0 + length(p) / R0), atan2(p.y, p.x)); }
fn gridUV(q: vec2f) -> vec2f { return vec2f((min(q.x / DU, RINGS) + 0.5) / (RINGS + 1.0), (q.y / DU + 0.5) / COLUMNS); }
fn storeAt(row: i32, column: i32) -> vec4f {
  let c = i32(COLUMNS);
  return textureLoad(store, vec2i(min(row, i32(RINGS)), ((column % c) + c) % c), 0);
}
/** the river's store at a place, between its points: level, current, painted cover */
fn waterAt(q: vec2f) -> vec4f {
  let at = q / DU;
  let i = vec2i(floor(at));
  let t = at - floor(at);
  return mix(mix(storeAt(i.x, i.y), storeAt(i.x + 1, i.y), t.x),
    mix(storeAt(i.x, i.y + 1), storeAt(i.x + 1, i.y + 1), t.x), t.y);
}`
);
var PLACED = () => (
  /* wgsl */
  `
@group(1) @binding(0) var store: texture_2d<f32>;
@group(1) @binding(1) var bed: texture_2d<f32>;   // the ground's height over the Eye
@group(1) @binding(2) var smoothly: sampler;
@group(1) @binding(3) var made: texture_storage_2d_array<rgba16float, write>;
@group(1) @binding(4) var<storage, read> rocks: array<vec4f>;   // x, z, height, width
${grid()}
const WAY = vec2f(${SWELL.way.join(", ")});
const TALL = ${SWELL.height};
const FROM = 2500.0;
const TAPS = 40;
@compute @workgroup_size(8, 8) fn bed_cs(@builtin(global_invocation_id) id: vec3u) {
  if (id.x > ${rings}u || id.y >= ${columns}u) { return; }
  let h = grid[id.x * ${columns}u + id.y] - grid[0] - ${clearance};
  textureStore(made, id.xy, 0, vec4f(0.0, 0.0, 0.0, h));
}
fn seaHeight() -> f32 { return ${sea} - grid[0] - ${clearance}; }
fn depthAt(p: vec2f) -> f32 { return seaHeight() - textureSampleLevel(bed, smoothly, gridUV(polarOf(p)), 0.0).w; }
// a wave's number (radians a metre) in water so deep, met by a current running against it (m/s): shorter in both
fn number(depth: f32, against: f32) -> f32 {
  // (tanh is 1 long before 60 m, and is no number where its exponent overflows)
  let k = K0 / sqrt(tanh(K0 * clamp(depth, 0.25, 60.0)));
  let speed = sqrt(GRAVITY * K0) / k;
  return k / clamp(1.0 - against / speed, 0.45, 1.5);
}
fn behind(p: vec2f, first: f32, grow: f32) -> f32 {   // the phase gathered on the way in, past what deep water gives
  var s = 0.0;
  var next = first;
  var sum = 0.0;
  for (var i = 0; i < TAPS; i++) {
    sum += (number(depthAt(p - WAY * 0.5 * (s + next)), 0.0) - K0) * (next - s);
    s = next;
    next *= grow;
  }
  return sum;
}
fn swell(p: vec2f, size: f32, water: vec4f) -> vec4f {
  let depth = depthAt(p);
  if (depth < -1.0 || water.x > ${sea} + 1.5) { return vec4f(0.0); }   // dry land, or a river over the sea's reach
  let first = max(0.5 * size, 0.5);
  let grow = pow(FROM / first, 1.0 / f32(TAPS - 1));
  let here = behind(p, first, grow);
  let e = max(size, 1.0);
  var bend = (vec2f(behind(p + vec2f(e, 0.0), first, grow), behind(p + vec2f(0.0, e), first, grow)) - here) / e;
  // what of it gets here: rays fanned about its way, each stopped by land; so it spreads a little round a headland
  var open = 0.0;
  for (var r = -3; r <= 3; r++) {
    let a = f32(r) * 0.13;
    var clear = 1.0;
    var s = first;
    let way = vec2f(cos(a) * WAY.x - sin(a) * WAY.y, sin(a) * WAY.x + cos(a) * WAY.y);
    for (var i = 0; i < TAPS; i += 2) {
      clear = min(clear, smoothstep(-0.2, 0.5, depthAt(p - way * s)));
      s *= grow * grow;
    }
    open += clear / 7.0;
  }
  // it stands taller as it shortens, and against a river's current, till the bed takes it down
  let against = max(-dot(water.yz, WAY), 0.0) * step(0.0, depth);
  let k = number(depth, against);
  bend += normalize(K0 * WAY + bend) * (k - number(depth, 0.0));
  return vec4f(bend, here, min(TALL * open * min(sqrt(k / K0), 1.7), 0.3 * max(depth, 0.0)));
}
fn standing(p: vec2f, id: vec2u, water: vec4f) -> vec4f {
  let depth = water.x - grid[id.x * ${columns}u + id.y];
  if (water.x < -1e4 || depth < -0.5) { return vec4f(0.0); }
  // the waves a rock in a current makes: those whose own speed is the water's stand still over the bed, their crests
  // bowed about the rock. Only the strongest rock's are kept, and none where two are equal: phases cannot be mixed
  var o = vec4f(0.0);
  var most = 0.0;
  var second = 0.0;
  for (var i = 0u; i < arrayLength(&rocks); i++) {
    let rock = rocks[i];
    let d = p - rock.xy;
    let half_ = 0.5 * rock.w;
    if (dot(d, d) > 1600.0) { continue; }
    let q = polarOf(rock.xy);
    let there = waterAt(q);
    let speed = length(there.yz);
    // not standing in running water
    let ground = textureSampleLevel(bed, smoothly, gridUV(q), 0.0).w + grid[0] + ${clearance};
    if (there.x < -1e4 || speed < 0.3 || there.x < ground) { continue; }
    let way = there.yz / speed;
    let along = dot(d, way);
    let aside = way.x * d.y - way.y * d.x;
    let len = max(6.2831853 * speed * speed / GRAVITY, 0.45);
    let k = 6.2831853 / len;
    let wide = half_ + 0.4 * max(along, 0.0);
    let strong = min(0.2 * speed, 0.26) * exp(-aside * aside / (wide * wide))
      * smoothstep(-1.8 * half_, -0.8 * half_, along) * exp(-max(along, 0.0) / (5.0 * len + 4.0 * half_));
    if (strong > most) {
      second = most;
      most = strong;
      let bow = vec2f(along, 0.6 * aside);
      let far = max(length(bow), 0.05);
      o = vec4f(k * (way * bow.x + 0.6 * vec2f(-way.y, way.x) * bow.y) / far, k * far, 0.0);
    } else { second = max(second, strong); }
  }
  o.w = most - second;
  if (o.w < 0.004) {
    // fast for its depth (Froude's number): the bed throws up waves that stay put over it
    return vec4f(0.0, 0.0, 0.0, -smoothstep(0.35, 0.8, length(water.yz) / sqrt(GRAVITY * max(depth, 0.08))));
  }
  return o;
}
@compute @workgroup_size(8, 8) fn placed_cs(@builtin(global_invocation_id) id: vec3u) {
  if (id.x > ${rings}u || id.y >= ${columns}u) { return; }
  let r = R0 * (exp(f32(id.x) * DU) - 1.0);
  let a = f32(id.y) * DU;
  let p = r * vec2f(cos(a), sin(a));
  let water = textureLoad(store, id.xy, 0);
  textureStore(made, id.xy, 0, swell(p, (r + R0) * DU, water));
  textureStore(made, id.xy, 1, standing(p, id.xy, water));
}`
);
var SURFACE = () => (
  /* wgsl */
  `
${NOISE}
struct Water {
  swell: vec4f,        // its way, its two trains' phases
  wind: vec4f,         // the mean wind's way (x, z) and speed; the ripples' clock
  river: vec4f,        // its own colour (linear), its roughness
  ocean: vec4f,
  clear: vec4f,        // what the river and the sea let through; the sea's height over the Eye; the ground's at the Eye
  seed: vec4u,
  touch: vec4f,        // where it was touched (x, z), how long ago (s), and how long its rings are (m; 0: none)
}
@group(1) @binding(0) var store: texture_2d<f32>;
@group(1) @binding(1) var bed: texture_2d<f32>;   // the ground's height over the Eye (w)
@group(1) @binding(2) var smoothly: sampler;
@group(1) @binding(3) var placed: texture_2d_array<f32>;   // the swell, the standing waves
@group(1) @binding(4) var waves: texture_2d_array<f32>;
@group(1) @binding(5) var repeating: sampler;
@group(1) @binding(6) var<uniform> water: Water;
@group(1) @binding(7) var mirror: texture_2d_array<f32>;   // the land it mirrors (mirror.js)
@group(2) @binding(0) var hits: texture_2d<f32>;
${grid()}
fn north(p: vec3f) -> vec3f { return vec3f(p.x, p.y, -p.z); }
fn wvN(p: vec2f, stream: u32) -> f32 { return vnoise(p, streamSalt(water.seed.x, stream)); }

fn breaker(p: vec2f) -> f32 {
  let phase = dot(p, water.swell.xy) * K0;
  return sin(phase - water.swell.z) + 0.5 * sin(${SWELL.second} * phase - water.swell.w);
}
// a train of waves, its crests sharper than its troughs: its slope along its own way, for a steepness and a phase
fn train(steep: f32, a: f32) -> f32 { return steep * 1.5 * cos(a) * exp(sin(a) - 1.0); }
// The slope the swell and the standing waves give the surface at p; unseen, the variance of what a pixel fp wide cannot
// see of them; open, how open the water is to the sea; rapid, how much of a rapid it is (both 0 to 1)
struct Placed { slope: vec2f, open: f32, rapid: f32, unseen: f32 }
fn placedWaves(p: vec2f, fp: f32) -> Placed {
  let at = gridUV(polarOf(p));
  var s = vec2f(0.0);
  var rough = 0.0;
  let w = textureSampleLevel(placed, smoothly, at, 0, 0.0);
  if (w.a > 0.005) {
    let k = K0 * water.swell.xy + w.xy;
    let n = length(k);
    let deep = K0 * dot(p, water.swell.xy) + w.z;
    let steep = min(w.a * n, 0.3);
    let seen = resolved(6.2832 / n, fp);
    let other = ${SWELL.second} * deep - water.swell.w;
    s += k / n * seen * (train(0.6 * steep, deep - water.swell.z) + train(0.5 * steep, other));
    rough += 0.25 * steep * steep * (1.0 - seen * seen);
  }
  let f = textureSampleLevel(placed, smoothly, at, 1, 0.0);
  if (f.a > 0.004) {
    let n = max(length(f.xy), 1e-3);
    let seen = resolved(6.2832 / n, fp);
    s += f.xy / n * seen * train(f.a, f.z);
    rough += 0.5 * f.a * f.a * (1.0 - seen * seen);
  }
  return Placed(s, smoothstep(0.02, ${SWELL.height * 0.6}, w.a), max(-f.a, 0.0), rough);
}
fn wavesAt(tile: i32, q: vec2f, qx: vec2f, qy: vec2f) -> vec4f {
  return textureSampleGrad(waves, repeating, q, tile, qx, qy);
}
// The surface's slope at p (xy) and the variance of the slopes the pixel cannot see (z): the waves' picture, its ripples
// carried by the flow, and the waves the place itself makes. px, py: the pixel's steps on the surface; gust: the wind's
// share here, round 1.
fn surf(p: vec2f, px: vec2f, py: vec2f, fp: f32, gust: f32, flow: vec2f) -> vec3f {
  let own = placedWaves(p, fp);
  let open = mix(0.3, 1.0, own.open);
  let a = water.wind.xy;   // the picture's axes: along the wind and across it
  let b = vec2f(-a.y, a.x);
  let q = vec2f(dot(a, p), dot(b, p));
  let qx = vec2f(dot(a, px), dot(b, px));
  let qy = vec2f(dot(a, py), dot(b, py));
  let f = vec2f(dot(a, flow), dot(b, flow));
  const RIPPLES = ${TILES[0]}.0;
  const WAVES = ${TILES[1]}.0;
  const RAPIDS = ${TILES[2]}.0;
  let big = wavesAt(1, q / WAVES, qx / WAVES, qy / WAVES);
  var s = big.xy * open;
  var all_ = big.zw * open * open;
  // the ripples ride the flow: two copies, each carried for its own second and born where it weighs nothing, their
  // weights' squares summing to 1 so nothing pulses; a slow offset of the ages keeps places from beating together
  let amp = open * gust + 0.3 * smoothstep(0.2, 1.8, length(flow));
  if (dot(flow, flow) < 4e-3) {   // (under 6 cm/s nothing is seen to be carried)
    // two readings, the second turned and larger, so the tile's repeat never lines up
    const TURN = mat2x2f(0.8, -0.6, 0.6, 0.8);
    const LARGER = 1.37 * RIPPLES;
    let m = wavesAt(0, q / RIPPLES, qx / RIPPLES, qy / RIPPLES);
    let l = wavesAt(0, TURN * q / LARGER, TURN * qx / LARGER, TURN * qy / LARGER);
    let w = 0.707 * amp;
    s += (m.xy + l.xy * TURN) * w;
    all_ += (m.zw + l.zw) * w * w;
  } else {
    let o = wvN(p * 0.04 + 5.3, S_RIPPLE_AGE);
    for (var k = 0; k < 2; k++) {
      let u = water.wind.w + 0.5 * f32(k) + o;
      let age = fract(u);
      let w = sin(3.14159265 * age) * amp;
      let born = vec2f(0.37, 0.71) * f32(k) + fract(floor(u) * vec2f(0.618034, 0.754878));
      let m = wavesAt(0, (q - f * (age - 0.5)) / RIPPLES + born, qx / RIPPLES, qy / RIPPLES);
      s += m.xy * w;
      all_ += m.zw * w * w;
    }
  }
  if (own.rapid > 0.01) {   // waves that stay over the bed, rising and sinking, the river through them
    let m = wavesAt(2, q / RAPIDS, qx / RAPIDS, qy / RAPIDS);
    s += m.xy * own.rapid;
    all_ += m.zw * own.rapid * own.rapid;
  }
  // the variance of the slope one way
  return vec3f(own.slope + a * s.x + b * s.y, max(0.5 * (all_.x + all_.y - dot(s, s)), 0.0) + own.unseen);
}

// The rings a touch sends out: a few waves that travel as waves of their length do in deep water, the ring growing and
// flattening until it is gone. Their slope at p (xy), and the variance a pixel fp wide cannot see (z)
fn ringsAt(p: vec2f, fp: f32) -> vec3f {
  let long = water.touch.w;
  let age = water.touch.z;
  if (long <= 0.0 || age <= 0.0 || age >= ${TOUCH_LASTS}) { return vec3f(0.0); }
  let d = p - water.touch.xy;
  let r = max(length(d), 1e-3);
  let k = 6.2831853 / long;
  let pace = sqrt(GRAVITY / k);
  // (waves run through their group, which goes at half their pace)
  let off = (r - 0.5 * pace * age - 0.5 * long) / (1.1 * long);
  if (abs(off) > 3.0) { return vec3f(0.0); }
  let steep = 0.42 * exp(-off * off) / sqrt(1.0 + 0.35 * r / long) * (1.0 - smoothstep(0.45, 1.0, age / ${TOUCH_LASTS}));
  let seen = resolved(long, fp);
  return vec3f(d / r * steep * seen * cos(k * (r - pace * age)), 0.25 * steep * steep * (1.0 - seen * seen));
}
const WR1 = mat2x2f(0.8, -0.6, 0.6, 0.8);
const WR2 = mat2x2f(0.28, -0.96, 0.96, 0.28);
// The sun's image in the water: its drawn disc seen by the reflected ray r. What the pixel cannot see of the waves
// (slope variance rough) spreads it, twice a slope's angle up and down and, from low down, hardly at all sideways: the
// long path of light under a low sun. way: toward it; falloff: the disc's own
fn bodySeen(r: vec3f, way: vec3f, falloff: f32, rough: f32, low: f32) -> f32 {
  let up = asin(clamp(way.y, -1.0, 1.0)) - asin(clamp(r.y, -1.0, 1.0));
  let a = normalize(way.xz + vec2f(1e-6, 0.0));
  let b = normalize(r.xz + vec2f(1e-6, 0.0));
  let side = atan2(a.x * b.y - a.y * b.x, dot(a, b)) * sqrt(max(1.0 - way.y * way.y, 0.0));
  let s0 = 0.5 / falloff;                       // the disc's own variance
  let tall = s0 + 4.0 * rough;
  let wide = s0 + 4.0 * rough * low * low;
  let sharp = s0 / sqrt(tall * wide);           // the same light over a larger image
  return min(2.2 * exp(-0.5 * (up * up / tall + side * side / wide)), 1.0 + 1.2 * (1.0 - sharp)) * sharp;
}
/** the sun's own light in its image (src/landfall/scene.ts, sunSeen) */
fn sunSeen() -> vec3f {
  let y = sunWay().y;
  let low = 1.0 - smoothstep(-0.02, 0.14, y);
  return 12.0 * smoothstep(-0.02, 0.01, y) * (1.0 - low + low * 0.35 * vec3f(1.0, 0.147, 0.022));
}
// The light the surface's waves gather on the bed: a web of bright lines, mean 1, drifting with the water.
fn caustics(p: vec2f, t: f32, depth: f32, fp: f32) -> f32 {
  let seen = resolved(0.22, fp) * smoothstep(0.03, 0.25, depth) * exp(-0.35 * depth);
  if (seen <= 0.02) { return 1.0; }
  let a = wvN(WR1 * p * 3.1 + vec2f(0.55, 0.2) * t, S_CAUSTIC_A);
  let b = wvN(WR2 * p * 4.3 - vec2f(0.3, 0.5) * t, S_CAUSTIC_B);
  let web = max(1.0 - abs(a - b) * 2.6, 0.0);
  return 1.0 + seen * (2.6 * web * web * web * web - 0.75);
}
${MIRRORED()}
/** the ground's own colour on the bed: one everywhere, though the kernel now gives the land's (mirror.js) */
const BED = vec3f(0.078, 0.127, 0.0176);

/**
 * The water's colour (linear, before the air). rd: the view's ray; xz, level: the place on the surface; fx, fy: the
 * pixel's steps on it; fp: its footprint (metres); flow: the current there; albedo: the water's own colour; clear: its
 * transmission; wrough: its matter's roughness; past: the share of the direct light that reaches the surface.
 * What comes up from it: the bed, where the bent ray meets it, its light filtered by the water both ways, under the
 * water's own scattered light; what it turns back: the land and its trees, the sky and the sun.
 */
fn waterShade(rd: vec3f, xz: vec2f, level: f32, fx: vec2f, fy: vec2f, fp: f32, flow: vec2f, albedo: vec3f,
    clear: f32, wrough: f32, past: f32, painted: f32) -> vec3f {
  let v = -rd;
  let t = clock();
  let here = north(vec3f(xz.x, level, xz.y));
  // cat's paws: the ripples rise and fall with the gusts (the one wind)
  let gust = clamp(0.25 + 0.75 * length(windAt(here, fp)) / max(water.wind.z, 1e-3), 0.3, 1.8);
  let moved = surf(xz, fx, fy, fp, gust, flow) + ringsAt(xz, fp);
  let slope = moved.xy;
  let rough = moved.z + wrough * wrough;
  let sd = sqrt(rough);
  var n = normalize(vec3f(-slope.x, 1.0, -slope.y));
  var facing = dot(n, v);
  if (facing < 0.02) { n = normalize(n + v * (0.02 - facing)); facing = 0.02; }   // a wave's far side is not seen

  // ---- what it turns back ----
  var r = reflect(rd, n);
  // the waves too small to see: those that face the eye show most, and they look higher
  r.y = abs(r.y) + sd * exp(-v.y / (sd + 0.02));
  r = normalize(r);
  let land = landMirrored(xz, level, r, sd);
  var mir = land.rgb;
  if (land.a < 0.999) {
    // a narrow direct image, never a flash wider than its light: the land's shadow on the water hides it there
    let sky = skyAt(north(r)) + past * sunSeen() * bodySeen(r, north(sunWay()), sunFalloff(), rough, v.y);
    mir = mix(sky, land.rgb, land.a);
  }
  // Schlick's mirror share for water (0.02 looking straight down), less at a grazing look where waves are unseen
  let fres = 0.02 + 0.98 * pow(1.0 - facing, 5.0 * exp(-2.69 * sd)) / (1.0 + 4.0 * pow(sd, 1.5));

  // ---- what comes up from it ----
  const UP = vec3f(0.0, 1.0, 0.0);
  let sunDown = max(sunWay().y, 0.0) * past;
  // the water takes its own colour's complement out of the light, a metre at a time; a cloudy one sooner
  let takes = -log(clamp(albedo, vec3f(0.02), vec3f(0.98))) * (0.2 / max(clear, 1e-3));
  let body = albedo * 0.22 * lightOn(UP, sunDown, 1.0, here);
  let bent = refract(rd, n, 1.0 / 1.333);
  let down = max(-bent.y, 0.2);
  // the bed under the surface, then where the bent ray meets it: twice, as the bed slopes
  var bp = xz;
  var depth = 0.0;
  var bankDepth = 0.0;
  for (var k = 0; k < 3; k++) {
    depth = clamp(level - textureSampleLevel(bed, smoothly, gridUV(polarOf(bp)), 0.0).w, 0.0, 60.0);
    if (k == 0) {
      bankDepth = depth;
      if (all(takes * depth > vec3f(3.0))) { break; }
    }
    if (k < 2) { bp = xz + bent.xz / down * min(depth, 12.0); }
  }
  var lin = body;
  let left = exp(-takes * depth * (1.0 / down + 1.1));   // down with the light, up along the ray
  if (max(left.r, max(left.g, left.b)) > 0.01) {
    // wet gravel near the edge: the same coarse and fine bed samples tint and break up its boundary
    let patches = mix(0.5, wvN(bp * 2.3, S_BED_A), resolved(0.5, fp));
    let grains = mix(0.5, wvN(WR1 * bp * 7.0, S_BED_B), resolved(0.16, fp));
    let stones = mix(patches, grains, 0.4);
    let gravel = (1.0 - smoothstep(0.04, 0.32, bankDepth + 0.18 * (patches - 0.5))) * smoothstep(0.27, 0.75, patches);
    let stone = vec3f(0.18, 0.15, 0.115) * (0.58 + 0.92 * grains);
    let bottom = mix(BED * (0.35 + 1.3 * stones), stone, 0.82 * gravel);
    lin = mix(body, bottom * lightOn(UP, sunDown * caustics(bp, t, depth, fp), 0.9, here), left);
  }
  lin = mix(lin, mir, fres);
  // foam: where the flow is fast; its cover c is the share of the surface white, the lace a noise cut at that cover,
  // drawn as far as the footprint resolves its 0.3 m; what a pixel cannot resolve is the cover itself, so it never
  // shimmers
  var c = clamp(0.6 * smoothstep(0.9, 2.2, length(flow)), 0.0, 1.0) * 0.55 * smoothstep(0.0, 0.05, depth);
  c = mix(c, 0.82, painted);
  if (c > 0.0) {
    var carried = flow * t * 0.5;
    // at sea the painted edge brightens and recedes with the two incoming swells
    let surfacing = painted > 0.0 && dot(flow, flow) < 0.004;
    if (surfacing) {
      let wash = breaker(xz);
      // From the cliff even a wide breaker is only a few pixels deep: the changing catches of white stay on the resolved
      // waves when its fine lace vanishes
      c = min(1.0, c * (0.94 + 0.34 * wash + clamp(3.0 * dot(slope, water.swell.xy), -0.45, 0.45)));
      carried = water.swell.xy * (1.5 * wash);
    }
    let detail = resolved(0.3, fp);
    if (detail > 0.0) {
      var ribbon = xz * 3.3 - carried;
      // the current stretches the larger holes downstream; fine grains still catch the light across the lips
      if (painted > 0.0 && !surfacing) {
        let way = normalize(flow);
        ribbon -= 0.45 * dot(ribbon, way) * way;
      }
      let holes = wvN(WR1 * ribbon, S_FOAM_A);
      let grains = wvN(WR2 * (xz * 12.0 - 1.7 * carried), S_FOAM_B);
      let lace = mix(holes, grains, 0.45);
      let white = smoothstep(1.0 - c - 0.12, 1.0 - c + 0.12, lace) * (1.0 - painted * (1.0 - lace) * 0.65);
      c = mix(c, white, detail);
    }
    let foam = lightOn(UP, select(0.35, 0.72, surfacing) * sunDown, 1.0, here);
    lin = mix(lin, 0.8 * foam, c * 0.8);
  }
  return lin;
}

@vertex fn water_vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  let xy = array(vec2f(-1, -1), vec2f(3, -1), vec2f(-1, 3));
  return vec4f(xy[i], 0, 1);
}
@fragment fn water_fs(@builtin(position) pixel: vec4f) -> @location(0) vec4f {
  let hit = textureLoad(hits, vec2i(pixel.xy), 0).x;   // under 0 the land's distance, over 0 the sea's, 0 the sky
  // (a discard alone does not end the work: the pixel goes on to its return and is thrown away there)
  if (hit == 0.0) { discard; return vec4f(0.0); }
  let ray = north(rayOf(pixel.xy));
  let met = ray * abs(hit);
  let ocean = water.clear.z;
  var level = ocean;
  var over = 0.0;   // the surface's height over the ground
  let inRiver = hit < 0.0;
  if (inRiver) {
    if (water.seed.z != 0u && crest(ray) > bitcast<f32>(water.seed.y)) { discard; return vec4f(0.0); }
    let q = polarOf(met.xz);
    // (far from the river, one reading tells)
    if (storeAt(i32(round(q.x / DU)), i32(round(q.y / DU))).x < -1e4) {
      discard;
      return vec4f(0.0);
    }
    level = waterAt(q).x - water.clear.w;
    over = level - met.y;
    if (over <= 0.0 || level < -1e4) { discard; return vec4f(0.0); }
  }
  // where the ray meets the surface, never past the ground it is over
  let t = select(abs(hit), clamp(level / ray.y, 0.0, abs(hit)), ray.y < -1e-4);
  let xz = ray.xz * t;
  // the pixel's steps on the surface, across the view and along it: from the ray itself, so a shore breaks nothing
  let across = max(t * pixelSize(), 0.002);
  let fp = across / max(-ray.y, 0.004);
  let ahead = normalize(ray.xz + vec2f(1e-6, 0.0));
  // a river becomes the sea over the last metre and a half it falls: its colour and its clearness
  let salt = select(1.0, 1.0 - smoothstep(0.0, 1.5, level - ocean), inRiver);
  let own = mix(water.river, water.ocean, salt);
  let at = north(vec3f(xz.x, level, xz.y));
  let q = polarOf(xz);
  let run = select(vec4f(0.0), waterAt(q), q.x < RINGS * DU);
  let colour = waterShade(ray, xz, level, vec2f(-ahead.y, ahead.x) * across, ahead * fp, fp, run.yz, own.rgb,
    mix(water.clear.x, water.clear.y, salt), own.a, groundPast(at, over), max(run.w, 0.0));
  return vec4f(shown(weathered(colour, at)), 1.0);
}`
);

// src/arising/water.js
var PICTURE = "rgba16float";
var LONG = 0.03;
function setPhases(phases, waves, t) {
  for (const [i, w] of waves.entries())
    phases.set([w.along, w.across, w.slope, (w.omega * t + w.phase) % (2 * Math.PI)], 4 * i);
}
var matter = ({ colour, roughness }) => [...colour.map((c) => c ** 2.2), roughness];
var blowing = ({ windFrom, windSpeed }) => {
  const bearing = windFrom * Math.PI / 180;
  return [-Math.sin(bearing), Math.cos(bearing), windSpeed];
};
function riverOf(device, gpu, store, size) {
  const { TEXTURE_BINDING, COPY_DST } = GPUTextureUsage;
  const of = { label: "Arising river store", format: "rgba32float", size, usage: TEXTURE_BINDING | COPY_DST };
  const texture = gpu.texture(of);
  device.queue.writeTexture({ texture }, store, { bytesPerRow: 16 * size[0] }, size);
  return texture;
}
function samplersOf(device) {
  const linear2 = { minFilter: "linear", magFilter: "linear" };
  const smoothly = device.createSampler({ ...linear2, addressModeV: "repeat" });
  const repeating = device.createSampler({
    ...{ ...linear2, mipmapFilter: "linear", addressModeU: "repeat", addressModeV: "repeat" },
    maxAnisotropy: 8
    // (without it far waves are only a little smoother)
  });
  return { smoothly, repeating };
}
function touchOf(land, way, distance) {
  if (!(distance > 0)) return null;
  const [east, up, north] = way.map((x) => x * distance);
  const level = land.water(east, north) - land.eye;
  if (up > level + 0.02) return null;
  const at2 = way[1] < 0 ? Math.min(1, level / up) : 1;
  return {
    place: [east * at2, -north * at2],
    long: LONG * distance * at2,
    there: { owner: level + land.eye > sea ? "River" : "Sea", distance: distance * at2 }
  };
}
var array = (texture) => texture.createView({ dimension: "2d-array" });
var entries = (...resources) => resources.map((resource, binding) => ({ binding, resource }));
var smallerOf = (device, pipeline, level, mips) => Array.from(
  { length: mips - 1 },
  (_, i) => device.createBindGroup({
    layout: pipeline.getBindGroupLayout(0),
    entries: [
      { binding: 1, resource: level(i + 1) },
      { binding: 2, resource: level(i) }
    ]
  })
);
function layoutsOf(device) {
  const { COMPUTE, FRAGMENT } = GPUShaderStage;
  const unfiltered = { sampleType: "unfilterable-float" };
  const written = { format: PICTURE, viewDimension: "2d-array" };
  const placedLayout = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: COMPUTE, texture: unfiltered },
      { binding: 1, visibility: COMPUTE, texture: {} },
      { binding: 2, visibility: COMPUTE, sampler: {} },
      { binding: 3, visibility: COMPUTE, storageTexture: written },
      { binding: 4, visibility: COMPUTE, buffer: { type: "read-only-storage" } }
    ]
  });
  const surfaceLayout = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: FRAGMENT, texture: unfiltered },
      { binding: 1, visibility: FRAGMENT, texture: {} },
      { binding: 2, visibility: FRAGMENT, sampler: {} },
      { binding: 3, visibility: FRAGMENT, texture: { viewDimension: "2d-array" } },
      { binding: 4, visibility: FRAGMENT, texture: { viewDimension: "2d-array" } },
      { binding: 5, visibility: FRAGMENT, sampler: {} },
      { binding: 6, visibility: FRAGMENT, buffer: {} },
      { binding: 7, visibility: FRAGMENT, texture: { viewDimension: "2d-array" } },
      { binding: 8, visibility: FRAGMENT, texture: { viewDimension: "2d-array" } },
      { binding: 9, visibility: FRAGMENT, buffer: { type: "read-only-storage" } }
    ]
  });
  const hitsLayout = device.createBindGroupLayout({
    entries: [{ binding: 0, visibility: FRAGMENT, texture: unfiltered }]
  });
  return { placedLayout, surfaceLayout, hitsLayout };
}
async function programsOf({ device, code, layout, formats: formats2, depth, stats }, { placedLayout, surfaceLayout, hitsLayout }, perTile) {
  const [wavesCode, placedCode, surfaceCode] = await Promise.all([
    compileWGSL(device, "Arising waves", WAVES3(perTile)),
    compileWGSL(device, "Arising placed waves", code + PLACED()),
    compileWGSL(device, "Arising water", code + CREST + SURFACE())
  ]);
  const compute = (label, module, entryPoint, from) => device.createComputePipelineAsync({ label, layout: from, compute: { module, entryPoint } });
  const placing = device.createPipelineLayout({ bindGroupLayouts: [layout, placedLayout] });
  const [makeWaves, makeSmaller, makeBed, makePlaced, ...surfaces] = await Promise.all([
    compute("Arising waves", wavesCode, "waves_cs", "auto"),
    compute("Arising smaller waves", wavesCode, "smaller_cs", "auto"),
    compute("Arising water bed", placedCode, "bed_cs", placing),
    compute("Arising placed waves", placedCode, "placed_cs", placing),
    ...formats2.map(
      (format) => device.createRenderPipelineAsync({
        label: `Arising water ${format}`,
        layout: device.createPipelineLayout({ bindGroupLayouts: [layout, surfaceLayout, hitsLayout] }),
        vertex: { module: surfaceCode, entryPoint: "water_vs" },
        fragment: { module: surfaceCode, entryPoint: "water_fs", targets: [{ format }] },
        depthStencil: depth.behind
      })
    )
  ]);
  stats.pipelineBuilds += 4 + surfaces.length;
  const pipelines = new Map(formats2.map((format, i) => [format, surfaces[i]]));
  return { makeWaves, makeSmaller, makeBed, makePlaced, pipelines };
}
async function createWater(context, { things: { water, rocks }, river: { store }, state, still }) {
  const { device, group, stats, pictureValues, hits } = context;
  const gpu = allocator(device, stats);
  const { TEXTURE_BINDING, STORAGE_BINDING } = GPUTextureUsage;
  const size = [rings + 1, columns];
  const picture = (label, dimensions, extra = {}) => gpu.texture({ label, format: PICTURE, size: dimensions, usage: TEXTURE_BINDING | STORAGE_BINDING, ...extra });
  const river = riverOf(device, gpu, store, size);
  const bed = picture("Arising water bed", size);
  const placed = picture("Arising placed waves", [...size, 2]);
  const mips = Math.log2(WAVES_SIDE) + 1;
  const waves = picture("Arising waves", [WAVES_SIDE, WAVES_SIDE, water.waves.length], { mipLevelCount: mips });
  const buffer = (label, bytes, usage) => gpu.buffer({ label, size: bytes, usage: usage | GPUBufferUsage.COPY_DST });
  const perTile = water.waves[0].length;
  const all = water.waves.flat();
  const phases = new Float32Array(4 * all.length);
  const waveBuffer = buffer("Arising wave phases", phases.byteLength, GPUBufferUsage.STORAGE);
  const rockValues = Float32Array.from(rocks.flatMap((r) => [r.x, r.z, r.height, r.width]));
  const rockBuffer = buffer("Arising rocks in the water", rockValues.byteLength, GPUBufferUsage.STORAGE);
  device.queue.writeBuffer(rockBuffer, 0, rockValues);
  let land = null;
  let touched2 = { place: [0, 0], at: 0, long: 0 };
  const values = new Float32Array(28);
  const uniform = buffer("Arising water", values.byteLength, GPUBufferUsage.UNIFORM);
  const { smoothly, repeating } = samplersOf(device);
  const layouts = layoutsOf(device);
  const { placedLayout, surfaceLayout, hitsLayout } = layouts;
  const programs = await programsOf(context, layouts, perTile);
  const { makeWaves, makeSmaller, makeBed, makePlaced, pipelines } = programs;
  const [riverView, bedView] = [river.createView(), bed.createView()];
  const blank = picture("Arising no bed", [1, 1]);
  const placedGroup = (from, into) => device.createBindGroup({
    layout: placedLayout,
    entries: entries(riverView, from, smoothly, array(into), { buffer: rockBuffer })
  });
  const bedGroup = placedGroup(blank.createView(), bed);
  const wavesGroup = placedGroup(bedView, placed);
  const noMirror = picture("Arising no mirror", [1, 1, MIRROR_LAYERS]);
  const noTree = buffer("Arising no tree", 4 * PICTURED_ROW, GPUBufferUsage.STORAGE);
  let mirror = (
    /** @type {Awaited<ReturnType<typeof createMirror>>|null} */
    null
  );
  let trees = (
    /** @type {Trees} */
    { texture: noMirror, rows: noTree }
  );
  const surfaceNow = () => device.createBindGroup({
    layout: surfaceLayout,
    entries: entries(
      ...[riverView, bedView, smoothly, array(placed), array(waves), repeating, { buffer: uniform }],
      ...[array(mirror?.texture ?? noMirror), array(trees.texture), { buffer: trees.rows }]
    )
  });
  let surfaceGroup = surfaceNow();
  let gone = false;
  const level = (baseMipLevel) => waves.createView({ dimension: "2d-array", baseMipLevel, mipLevelCount: 1 });
  const first = device.createBindGroup({
    layout: makeWaves.getBindGroupLayout(0),
    entries: entries({ buffer: waveBuffer }, level(0))
  });
  const smaller = smallerOf(device, makeSmaller, level, mips);
  let hitsGroup, hitsView;
  let eye = null;
  let [fresh, time] = [false, Number.NaN];
  let was = blowing(state());
  function place2(encoder) {
    const pass2 = encoder.beginComputePass({ label: "Arising placed waves" });
    pass2.setBindGroup(0, group);
    for (const [pipeline, own2] of [
      [makeBed, bedGroup],
      [makePlaced, wavesGroup]
    ]) {
      pass2.setPipeline(pipeline);
      pass2.setBindGroup(1, own2);
      pass2.dispatchWorkgroups(Math.ceil(size[0] / 8), Math.ceil(size[1] / 8));
    }
    pass2.end();
  }
  function wave(encoder, t) {
    setPhases(phases, all, t);
    device.queue.writeBuffer(waveBuffer, 0, phases);
    stats.uploadedBytes += phases.byteLength;
    const pass2 = encoder.beginComputePass({ label: "Arising waves" });
    for (const [i, own2] of [first, ...smaller].entries()) {
      pass2.setPipeline(i === 0 ? makeWaves : makeSmaller);
      pass2.setBindGroup(0, own2);
      const groups = Math.ceil(WAVES_SIDE / 2 ** i / 8);
      pass2.dispatchWorkgroups(groups, groups, water.waves.length);
    }
    pass2.end();
  }
  return {
    name: "water",
    leave(height) {
      values[21] = height;
      values[22] = Number(height < 2);
      device.queue.writeBuffer(uniform, 84, values, 21, 2);
    },
    setLand(given2) {
      land = given2;
      eye = given2.eye;
      fresh = true;
      mirror?.setLand();
    },
    prepare(encoder) {
      if (eye === null) return;
      if (fresh) place2(encoder);
      mirror?.prepare(encoder);
      const now = clockIn(pictureValues());
      const air = blowing(state());
      if (now === time && air.join() === was.join() && !fresh) return;
      was = air;
      fresh = false;
      time = now;
      wave(encoder, now);
      values.set(swellAt(now));
      values.set([...air, now % 4096], 4);
      values.set([...touched2.place, now - touched2.at, touched2.long], 24);
      values.set([...matter(water.river), ...matter(water.sea)], 8);
      values.set([water.river.clear, water.sea.clear, sea - eye, eye], 16);
      new Uint32Array(values.buffer)[20] = bellstone_estuary_default.meadow.seed;
      device.queue.writeBuffer(uniform, 0, values);
      stats.uploadedBytes += values.byteLength;
    },
    surface(pass2, format) {
      const now = hits();
      if (eye === null || !now) return;
      if (now !== hitsView) {
        hitsView = now;
        hitsGroup = device.createBindGroup({ layout: hitsLayout, entries: entries(now) });
      }
      pass2.setPipeline(pipelines.get(format));
      pass2.setBindGroup(0, group);
      pass2.setBindGroup(1, surfaceGroup);
      pass2.setBindGroup(2, hitsGroup);
      pass2.draw(3);
    },
    touch(way, distance) {
      const now = land && touchOf(land, way, distance);
      if (now && !still()) touched2 = { place: now.place, long: now.long, at: clockIn(pictureValues()) };
      return now?.there ?? null;
    },
    /** Makes the mirror of the land (mirror.js), which shows from the next picture on; until then the water shows the sky. */
    async mirrorLand(of) {
      const made = await createMirror(context, { river, ...of });
      if (gone) return made.destroy();
      mirror = made;
      made.setTrees(trees.rows);
      surfaceGroup = surfaceNow();
    },
    /** The trees that stand in the mirror (plants-mirrored.js), from the next picture on; the plants keep them. */
    mirrorTrees(given2) {
      trees = given2;
      mirror?.setTrees(given2.rows);
      surfaceGroup = surfaceNow();
    },
    destroy() {
      gone = true;
      mirror?.destroy();
      for (const held of [noTree, river, bed, placed, waves, blank, noMirror, waveBuffer, rockBuffer, uniform])
        gpu.free(held);
    }
  };
}

// src/arising/within.js
var BONE = 20;
var LENGTH = 14;
var COMES4 = 2.6;
var REACH3 = 2.6;
var ROOT = 5;
var WITHIN = (
  /* wgsl */
  `
// their place in the scene, and how much of the lines is out; how tall they ever are; how much of the bones and the roots is out
struct Inside { foot: vec4f, height: f32, bones: f32, roots: f32, time: f32 }
@group(2) @binding(0) var<uniform> inside: Inside;
/** where a place is on the screen, with the depth of one \`pull\` metres nearer: what is within shows through the skin */
fn through(p: vec3f, pull: f32) -> vec4f {
  let far = length(p);
  let at = clipOf(p);
  let near = clipOf(p * max(1.0 - pull / far, 0.02));
  return vec4f(at.xy, near.z / near.w * at.w, at.w);
}
struct Bone { @builtin(position) clip: vec4f, @location(0) at: vec3f, @location(1) facing: vec3f }
@vertex fn bone_vs(@location(0) place: vec3f, @location(1) face: vec4f, @location(2) joint: u32) -> Bone {
  let by = body.bones[joint];
  let at = carried(by, place);
  return Bone(through(at, 0.42), at, turnedBy(by, face.xyz));
}
@fragment fn bone_fs(b: Bone) -> @location(0) vec4f {
  let up = b.at.y - body.foot.y;
  let edge = inside.bones * (inside.height + 0.12) - up;
  if edge < 0.0 { discard; return vec4f(0.0); }
  let v = normalize(-b.at);
  var n = normalize(b.facing);
  if dot(n, v) < 0.0 { n = -n; }
  let round = max(dot(n, v), 0.0);
  let above = 0.5 + 0.5 * n.y;
  // ivory, lit from within the glass, bright where it is just coming
  let own = vec3f(1.0, 0.90, 0.70) * (0.16 + 0.62 * round * round) * (0.65 + 0.35 * above) + vec3f(0.25, 0.4, 0.6) * pow(1.0 - round, 3.0) * 0.5;
  return vec4f(own + vec3f(1.0, 0.75, 0.35) * exp(-edge / 0.03) * step(inside.bones, 0.999), 1.0);
}

const TINT = array(vec3f(0.35, 1.0, 0.45), vec3f(1.0, 0.36, 0.22), vec3f(1.0, 0.78, 0.25), vec3f(0.92, 0.95, 1.0),
  vec3f(0.30, 0.62, 1.0), vec3f(1.0, 0.74, 0.34), vec3f(1.0, 0.9, 0.75));
struct Line {
  @builtin(position) clip: vec4f,
  @location(0) on: vec2f,              // metres along it; across, -1 to 1
  @location(1) @interpolate(flat) line: vec4f,   // how long it is, its colour, its core's share of its width; its light
}
@vertex fn line_vs(@builtin(vertex_index) vertex: u32, @location(0) a: vec4f, @location(1) b: vec4f, @location(2) of_: vec2f,
  @location(3) joints_a: vec4u, @location(4) shares_a: vec4f, @location(5) joints_b: vec4u, @location(6) shares_b: vec4f) -> Line {
  var out: Line;
  let end = f32(vertex & 1u);
  let side = f32(vertex >> 1u) * 2.0 - 1.0;
  let root = of_.x > 4.5;
  let pull = select(0.45, 0.22, root);
  // (the roots lie on the ground; the lines go with the body)
  var ends = array(inside.foot.xyz + a.xyz, inside.foot.xyz + b.xyz);
  if !root { ends = array(carried(carrier(joints_a, shares_a), a.xyz), carried(carrier(joints_b, shares_b), b.xyz)); }
  let at = ends[vertex & 1u];
  let from_ = clipOf(ends[0]);
  let to = clipOf(ends[1]);
  let clip = through(at, pull);
  // across it, as the screen shows it
  let half_ = view[3].xy;
  let way = normalize((to.xy / to.w - from_.xy / from_.w) * half_ + vec2f(1e-6, 0.0));
  let along = mix(a.w, b.w, end);
  let thick = select(0.0032, 0.010 * pow(1.0 - along / of_.y, 1.2) + 0.0012, root);
  let pixel = pixelSize() * length(at);
  let core = max(thick, 0.7 * pixel);
  let wide = 6.0 * core;
  out.clip = vec4f(clip.xy + vec2f(-way.y, way.x) * side * (wide / pixel) / half_ * clip.w, clip.zw);
  out.on = vec2f(along, side);
  // (the lines of their far side are seen through them)
  let behind = length(at) - length(body.middle.xyz);
  let light = select(mix(1.0, 0.3, smoothstep(-0.10, 0.12, behind)), 1.0, root);
  out.line = vec4f(of_.y, select(6.0, of_.x, of_.x >= 0.0), core / wide, light);
  return out;
}
@fragment fn line_fs(l: Line) -> @location(0) vec4f {
  let root = l.line.y == 5.0;
  let reached = select(inside.foot.w, inside.roots, root) * (l.line.x + 0.05) - l.on.x;
  if reached < 0.0 { discard; return vec4f(0.0); }
  let across = abs(l.on.y);
  let core = 1.0 - smoothstep(0.7 * l.line.z, 1.4 * l.line.z, across);
  let halo = exp(-across * across * 7.0) * (1.0 - smoothstep(0.8, 1.0, across));
  // light runs along it, a hand's breadth at a time
  let gap = select(0.42, 1.3, root);
  let run = fract((l.on.x - inside.time * select(0.16, 0.42, root)) / gap);
  let beat = exp(-pow((run - 0.5) * 7.0, 2.0));
  let head = exp(-reached / 0.04) * step(select(inside.foot.w, inside.roots, root), 0.999);
  let tint = TINT[u32(l.line.y)];
  let there = core * 0.92 * l.line.w;
  let bright = 0.62 + 0.55 * beat + head;
  return vec4f(mix(tint, vec3f(1.0), 0.45 * beat + 0.4 * head) * bright * there + tint * halo * l.line.w * (0.16 + 0.42 * beat + 0.5 * head), there);
}

const WHEEL = array(vec3f(1.0, 0.16, 0.12), vec3f(1.0, 0.48, 0.10), vec3f(1.0, 0.85, 0.18), vec3f(0.25, 0.92, 0.36),
  vec3f(0.22, 0.62, 1.0), vec3f(0.36, 0.34, 1.0), vec3f(0.74, 0.38, 1.0));
struct Wheel { @builtin(position) clip: vec4f, @location(0) p: vec2f, @location(1) @interpolate(flat) of_: vec4f }
@vertex fn wheel_vs(@builtin(vertex_index) vertex: u32, @location(0) place: vec4f, @location(1) of_: vec4f) -> Wheel {
  var out: Wheel;
  let corner = vec2f(f32(vertex & 1u), f32(vertex >> 1u)) * 2.0 - 1.0;
  let at = place.xyz;
  let wide = 3.0 * place.w * of_.z / (pixelSize() * length(at));
  let clip = through(at, 0.5);
  out.clip = vec4f(clip.xy + corner * wide / view[3].xy * clip.w, clip.zw);
  out.p = corner * 3.0;
  out.of_ = of_;
  return out;
}
@fragment fn wheel_fs(w: Wheel) -> @location(0) vec4f {
  let r = length(w.p);
  let tint = WHEEL[u32(w.of_.x)];
  let turn = atan2(w.p.y, w.p.x) + inside.time * (0.25 + 0.05 * w.of_.x);
  let breath = 0.85 + 0.15 * sin(inside.time * 1.1 + w.of_.x);
  // a lotus: as many petals as the tradition gives it (the thousand drawn as many fine ones)
  let petals = min(w.of_.y, 32.0);
  let edge = 0.62 + 0.38 * pow(abs(cos(0.5 * petals * turn)), 0.7);
  let soft = fwidth(r) + 0.02;
  let flower = 1.0 - smoothstep(edge - soft, edge + soft, r);
  let vein = 0.72 + 0.28 * smoothstep(0.0, 0.5, abs(cos(0.5 * petals * turn)));
  let heart = exp(-r * r * 14.0);
  let ring = exp(-pow((r - 0.36) * 14.0, 2.0));
  let halo = exp(-r * 1.9) * (1.0 - smoothstep(2.2, 3.0, r));
  let there = flower * 0.85;
  let own = mix(tint * vein * (0.45 + 0.5 * r), vec3f(1.0, 0.98, 0.92), clamp(heart + 0.5 * ring, 0.0, 1.0));
  return vec4f(own * there * breath + tint * halo * 0.55 * breath * w.of_.z, there);
}`
);
var float4 = (shaderLocation, offset) => ({ shaderLocation, offset, format: (
  /** @type {const} */
  "float32x4"
) });
var KINDS2 = {
  bone: {
    arrayStride: BONE,
    attributes: [
      { shaderLocation: 0, offset: 0, format: (
        /** @type {const} */
        "float32x3"
      ) },
      { shaderLocation: 1, offset: 12, format: (
        /** @type {const} */
        "snorm8x4"
      ) },
      { shaderLocation: 2, offset: 16, format: (
        /** @type {const} */
        "uint32"
      ) }
    ]
  },
  line: {
    ...{ arrayStride: 4 * LENGTH, stepMode: (
      /** @type {const} */
      "instance"
    ) },
    attributes: [
      float4(0, 0),
      float4(1, 16),
      { shaderLocation: 2, offset: 32, format: (
        /** @type {const} */
        "float32x2"
      ) },
      { shaderLocation: 3, offset: 40, format: (
        /** @type {const} */
        "uint8x4"
      ) },
      { shaderLocation: 4, offset: 44, format: (
        /** @type {const} */
        "unorm8x4"
      ) },
      { shaderLocation: 5, offset: 48, format: (
        /** @type {const} */
        "uint8x4"
      ) },
      { shaderLocation: 6, offset: 52, format: (
        /** @type {const} */
        "unorm8x4"
      ) }
    ]
  },
  wheel: {
    ...{ arrayStride: 32, stepMode: (
      /** @type {const} */
      "instance"
    ) },
    attributes: [float4(0, 0), float4(1, 16)]
  }
};
function chance(seed) {
  let s = seed >>> 0;
  return () => {
    s = s + 1831565813 >>> 0;
    let t = Math.imul(s ^ s >>> 15, 1 | s);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function rootsOf(up, reach) {
  const next = chance(20260);
  const lengths = [];
  const step = 0.07;
  const grow = (east, north, way, from, longest) => {
    const line = [];
    let [x, z, along2] = [east, north, from];
    let turn2 = 0;
    while (along2 < longest) {
      turn2 = 0.88 * turn2 + 0.62 * (next() - 0.5);
      const heading = way + turn2;
      const to = [x + step * Math.sin(heading), z + step * Math.cos(heading)];
      line.push([x, up(x, z), z, along2, to[0], up(to[0], to[1]), to[1], along2 + step, ROOT, 0]);
      [x, z] = to;
      along2 += step;
      if (next() < 0.09 && longest - along2 > 0.35)
        grow(
          x,
          z,
          heading + (next() < 0.5 ? -1 : 1) * (0.35 + 0.5 * next()),
          along2,
          along2 + (longest - along2) * (0.45 + 0.5 * next())
        );
    }
    for (const one of line) lengths.push(...one.slice(0, 9), longest, 0, 0, 0, 0);
  };
  for (let i = 0; i < 11; i++)
    grow(0, 0, (i + 0.6 * next()) / 11 * 2 * Math.PI, 0.02, reach * (0.55 + 0.45 * next()));
  return Float32Array.from(lengths);
}
async function pipelinesOf2({ device, code, layout, formats: formats2, depth, stats }, bodies) {
  const { VERTEX, FRAGMENT } = GPUShaderStage;
  const own2 = device.createBindGroupLayout({ entries: [{ binding: 0, visibility: VERTEX | FRAGMENT, buffer: {} }] });
  const module = await compileWGSL(device, "Arising within", code + bodies.code + WITHIN);
  const over = (
    /** @type {const} */
    { srcFactor: "one", dstFactor: "one-minus-src-alpha" }
  );
  const pipelines = { bone: /* @__PURE__ */ new Map(), line: /* @__PURE__ */ new Map(), wheel: /* @__PURE__ */ new Map() };
  const building = formats2.flatMap(
    (format) => Object.entries(KINDS2).map(async ([kind2, buffer]) => {
      const solid = kind2 === "bone";
      const pipeline = await device.createRenderPipelineAsync({
        label: `Arising within ${kind2} ${format}`,
        layout: device.createPipelineLayout({ bindGroupLayouts: [layout, bodies.layout, own2] }),
        vertex: { module, entryPoint: `${kind2}_vs`, buffers: [buffer] },
        fragment: {
          ...{ module, entryPoint: `${kind2}_fs` },
          targets: [solid ? { format } : { format, blend: { color: over, alpha: over } }]
        },
        primitive: { topology: solid ? "triangle-list" : "triangle-strip" },
        depthStencil: solid ? depth.solid : depth.blended
      });
      pipelines[kind2].set(format, pipeline);
      stats.pipelineBuilds++;
    })
  );
  await Promise.all(building);
  return { own: own2, pipelines };
}
async function createWithin(context, { things: { people }, bodies, load: load2, state, still, fail, layer }) {
  const { device, group, stats, pictureValues } = context;
  const gpu = allocator(device, stats);
  const { own: own2, pipelines } = await pipelinesOf2(context, bodies);
  const { UNIFORM, VERTEX: CORNERS, INDEX, COPY_DST } = GPUBufferUsage;
  const made = (label, data, usage) => {
    const buffer = gpu.buffer({ label, size: data.byteLength, usage: usage | COPY_DST });
    device.queue.writeBuffer(buffer, 0, data);
    return buffer;
  };
  const wheels = made("Arising chakras", new Float32Array(8 * Math.max(1, people.length) * 7), CORNERS);
  const shown = people.map((person, i) => {
    const constants = gpu.buffer({ label: "Arising within", size: 32, usage: UNIFORM | COPY_DST });
    const bound = device.createBindGroup({ layout: own2, entries: [{ binding: 0, resource: { buffer: constants } }] });
    return {
      ...{ person, who: i, constants, bound, first: 7 * i, foot: [0, 0, 0] },
      ...{ box: (
        /** @type {number[]} */
        []
      ), roots: (
        /** @type {GPUBuffer|null} */
        null
      ), lengths: 0 }
    };
  });
  let held = (
    /** @type {{bones: GPUBuffer, lines: GPUBuffer, indices: GPUBuffer}|null} */
    null
  );
  let asked = "";
  let loading = false;
  let gone = false;
  async function fetchIt() {
    loading = true;
    const bin = await load2("within.bin").finally(() => {
      loading = false;
    });
    if (gone) return;
    const total = (part2) => people.reduce((sum, p) => sum + p.within[part2][1], 0);
    const [corners, lines, triangles] = [total("corners") * BONE, total("lines") * 4 * LENGTH, total("indices") * 2];
    if (bin.byteLength !== corners + lines + triangles + triangles % 4)
      throw new Error(
        `within.bin holds ${bin.byteLength} bytes; things.json's people need ${corners + lines + triangles}. Run npm run arising.`
      );
    held = {
      bones: made("Arising bones", new Uint8Array(bin, 0, corners), CORNERS),
      lines: made("Arising meridians", new Uint8Array(bin, corners, lines), CORNERS),
      indices: made("Arising bones triangles", new Uint8Array(bin, corners + lines), INDEX)
    };
  }
  const come = Object.fromEntries(BODY_LAYERS.map((name) => [name, 0]));
  let then = performance.now();
  let cleared = 0;
  let time = 0;
  let land = (
    /** @type {import('./ground.js').Ground|null} */
    null
  );
  function takeRoot() {
    for (const one of shown) {
      if (one.roots || !land) continue;
      const { eye, height } = land;
      const [x, up, north] = one.foot;
      const lengths = rootsOf((east, on) => height(x + east, north + on) - eye - up + 0.02, REACH3);
      one.roots = made("Arising roots", lengths, CORNERS);
      one.lengths = lengths.length / LENGTH;
    }
  }
  const seen = () => BODY_LAYERS.some((name) => come[name] > 0);
  function each(pass2, format, kind2, draw) {
    const camera = pictureValues();
    const outside = camera[14] < 0.5 ? frustum(camera, 1) : () => false;
    pass2.setPipeline(pipelines[kind2].get(format));
    pass2.setBindGroup(0, group);
    for (const one of shown) {
      if (bodies.hidden(one.who) || outside(.../** @type {[number, number, number, number, number, number]} */
      one.box))
        continue;
      pass2.setBindGroup(1, bodies.bound(one.who));
      pass2.setBindGroup(2, one.bound);
      draw(one);
    }
  }
  return {
    name: "within",
    /** whether any of it is on its way in or out, or still loading */
    moving: () => loading || BODY_LAYERS.some(
      (name) => come[name] !== Number(state().layers.includes(name) && (held !== null || name === "roots"))
    ),
    prepare() {
      const wanted = state().layers;
      const now = performance.now();
      const by = still() ? 1 : Math.min(0.1, (now - then) / 1e3) / COMES4;
      then = now;
      if (!held && BODY_LAYERS.some((name) => name !== "roots" && wanted.includes(name))) {
        const key = wanted.join();
        if (asked !== key && !loading) fetchIt().catch((error) => fail(error, "Loading what is within the body"));
        asked = key;
      }
      for (const name of BODY_LAYERS) {
        const to = Number(wanted.includes(name) && (held !== null || name === "roots"));
        come[name] = to > come[name] ? Math.min(to, come[name] + by) : Math.max(to, come[name] - by);
      }
      const clear = Math.max(come.bones, come.meridians, come.chakras);
      if (clear !== cleared) layer("people").glass(ease(clear));
      cleared = clear;
      if (!seen()) return;
      if (!still()) time = clockIn(pictureValues());
      if (come.roots > 0) takeRoot();
      shown.forEach(({ constants, foot, person, first }, who) => {
        const here = 1 - bodies.left[who];
        const out = (x) => ease(x) * here;
        device.queue.writeBuffer(
          constants,
          0,
          Float32Array.of(...foot, out(come.meridians), person.height, out(come.bones), out(come.roots), time)
        );
        const places = come.chakras > 0 ? bodies.chakras(who) : [];
        const rows = places.flatMap((at2, i) => {
          const { colour, petals } = person.within.chakras[i];
          const open = out(Math.min(1, Math.max(0, come.chakras * 2.4 - i * 0.23)));
          return [...at2, 0.028 + 0.012 * Math.min(1, petals / 16), colour, petals, open, 0];
        });
        device.queue.writeBuffer(wheels, 32 * first, Float32Array.from(rows));
      });
    },
    solid(pass2, format) {
      if (!held || come.bones <= 0) return;
      const { bones, indices } = held;
      each(pass2, format, "bone", ({ person: { within } }) => {
        pass2.setVertexBuffer(0, bones);
        pass2.setIndexBuffer(indices, "uint16");
        pass2.drawIndexed(within.indices[1], 1, within.indices[0], within.corners[0]);
      });
    },
    blended(pass2, format) {
      if (come.roots > 0)
        each(pass2, format, "line", ({ roots, lengths }) => {
          if (!roots) return;
          pass2.setVertexBuffer(0, roots);
          pass2.draw(4, lengths);
        });
      if (!held) return;
      const { lines } = held;
      if (come.meridians > 0)
        each(pass2, format, "line", ({ person: { within } }) => {
          pass2.setVertexBuffer(0, lines);
          pass2.draw(4, within.lines[1], 0, within.lines[0]);
        });
      if (come.chakras > 0)
        each(pass2, format, "wheel", ({ first, person: { within } }) => {
          pass2.setVertexBuffer(0, wheels);
          pass2.draw(4, within.chakras.length, 0, first);
        });
    },
    setLand(given2) {
      land = given2;
      for (const one of shown) {
        const { x, z, height } = one.person;
        const up = land.height(x, -z) - land.eye;
        const reach = REACH3;
        one.foot = [x, up, -z];
        one.box = [x - reach, x + reach, up - 1.5, up + Math.max(height, 1.5), -z - reach, -z + reach];
        if (one.roots) gpu.free(one.roots);
        one.roots = null;
      }
    },
    destroy() {
      gone = true;
      for (const { constants, roots } of shown) for (const one of [constants, roots]) if (one) gpu.free(one);
      for (const one of [wheels, ...held ? Object.values(held) : []]) gpu.free(one);
    },
    /** The way to look at the nearest person, near enough to see what is within. */
    frame(w, h) {
      const [one] = [...shown].sort((a, b) => Math.hypot(...a.foot) - Math.hypot(...b.foot));
      if (!one) return null;
      const [east, up, north] = one.foot;
      const { height, width: width2 } = one.person;
      const far2 = Math.hypot(...one.foot);
      const reach = Math.min(w / width2, h / height) * 0.62;
      return {
        pan: Math.atan2(east, north) * 180 / Math.PI,
        tilt: Math.atan2(up + 0.46 * height, Math.hypot(east, north)) * 180 / Math.PI,
        fov: 2 * Math.atan(Math.max(w, h) / 2 / (reach * far2)) * 180 / Math.PI
      };
    }
  };
}

// src/arising/layers.js
var SHOWN = [
  // (the mist lies behind the leaves, which mix in what is before them)
  [createMist, createPlants],
  [createWater],
  // (the lights of the upper air are nearer than the moon, and the clouds than they)
  [createMoons, createNight, createClouds],
  [createRocks],
  [createWords],
  [createStones],
  [createPeople]
];
var AFTER = [
  ...[createWithin, createAttending, createBell, createAttention, createWalking],
  ...[createFalling, createAirborne, createBecoming, createBreathing, createLook]
];
function createLayers(target, gone) {
  const made = {};
  const came = {};
  const seeds = [];
  const opened = /* @__PURE__ */ new Map();
  async function open(thing, scene2) {
    const { x, z, touched: touched2 } = thing;
    const far2 = Math.hypot(x, z);
    if (far2 < 0.5)
      throw new Error("It stands where you are, with no room for a plant before it. Place it 1 m away or more.");
    const out = Math.min(0.6 * (thing.trunkWidth ? 0.1 * thing.height : thing.width ?? 0.4) + 0.3, far2 / 2);
    const foot = { x: x * (1 - out / far2), z: z * (1 - out / far2), touched: touched2 };
    const seed = await createSeed(target.light, scene2, foot, false);
    lay2(seed);
    seeds.push(seed);
    return seed;
  }
  const lay2 = (layer) => gone() ? layer.destroy() : target.addLayer(layer);
  async function group(creates, scene2) {
    const making = creates.map(async (create) => {
      const layer = await create(target.light, scene2);
      came[layer.name] = performance.now();
      return layer;
    });
    for (const layer of await Promise.all(making)) {
      lay2(layer);
      made[layer.name] = layer;
    }
  }
  return {
    made,
    came,
    seeds,
    /** @param {string} name */
    layer(name) {
      if (!made[name])
        throw new Error(
          `No layer "${name}" is made yet. The layers made are ${Object.keys(made).join(", ") || "none"}.`
        );
      return made[name];
    },
    // Everything of a stage asks for its programs at once, for a browser builds many in about the time of one.
    /** @param {Scene} scene */
    shown: (scene2) => Promise.all([
      ...SHOWN.map((creates) => group(creates, scene2)),
      ...scene2.things.seeds.map(async (stone) => {
        const seed = await createSeed(target.light, scene2, stone);
        lay2(seed);
        seeds.push(seed);
        opened.set(stone, Promise.resolve(seed));
      })
    ]),
    /** What a thing opens into, made the first time it is touched: it grows from the ground before the thing. @param {any} thing @param {Scene} scene */
    opens(thing, scene2) {
      const made_ = opened.get(thing) ?? open(thing, scene2);
      opened.set(thing, made_);
      made_.catch(() => opened.delete(thing));
      return made_;
    },
    /** Let go of what these opened into: they are no more. @param {(thing: any) => boolean} stands */
    async close(stands) {
      for (const [thing, making] of opened) {
        if (stands(thing)) continue;
        opened.delete(thing);
        const seed = await making.catch(() => null);
        if (!seed) continue;
        seeds.splice(seeds.indexOf(seed), 1);
        target.removeLayer(seed);
      }
    },
    /** @param {Scene} scene */
    after: (scene2) => group(AFTER, scene2)
  };
}

// src/arising/room.js
var LOOKS2 = 1 / 15;
var far = ({ x, z }) => Math.hypot(x, z);
var wideOf = (text, height) => (text === null ? 1 : widthOf(text)) * height;
function createRoom({ canvas, land: landNow, leafAlong, bodies }) {
  function land() {
    const ground2 = landNow();
    if (!ground2) throw new Error("Room: the land is not there yet. Ask ready() first.");
    return ground2;
  }
  function ends(one, wide) {
    const { x, z, height } = one;
    const ground2 = land();
    const up = ground2.height(x, -z) - ground2.eye + height / 2;
    const [rx, rz] = [-z / far(one), x / far(one)];
    return [0, -wide / 2, wide / 2].map(
      (side) => (
        /** @type {[number, number, number]} */
        [x + rx * side, up, -(z + rz * side)]
      )
    );
  }
  function across(one, wide, other) {
    const [[a], [b]] = [ends(one, wide), ends(other, other.width)];
    const [m, n] = [far(one), far(other)];
    const turned = Math.acos(Math.min(1, (a[0] * b[0] + a[2] * b[2]) / (m * n)));
    const up = Math.abs(a[1] / m - b[1] / n);
    return turned < (wide / m + other.width / n) / 2 && up < (one.height / m + other.height / n) / 2;
  }
  function within(one, wide, other) {
    const [rx, rz] = [-one.z / far(one), one.x / far(one)];
    const [dx, dz] = [other.x - one.x, other.z - one.z];
    const along2 = Math.max(-wide / 2, Math.min(wide / 2, dx * rx + dz * rz));
    return Math.hypot(dx - along2 * rx, dz - along2 * rz) < 0.45 * other.width;
  }
  const standing2 = (one) => bodies().filter((other) => other.height > 0.3 * one.height && !own2.has(other.of));
  let own2 = /* @__PURE__ */ new Set();
  function hiddenBy(one, wide) {
    const ground2 = land();
    const [foot] = [ground2.height(one.x, -one.z) - ground2.eye];
    if (ground2.hides(one.x, -one.z, 0.5, foot + one.height)) return "the land";
    const nearer = standing2(one).find(
      (other) => far(other) < far(one) && other.width / far(other) > 0.08 * wide / far(one) && across(one, 0.6 * wide, other)
    );
    if (nearer) return nearer.is;
    const [middle, , right] = ends(one, wide);
    const covered = [-0.9, -0.5, 0, 0.5, 0.9].flatMap(
      (side) => [0.3, 0.8].map((up) => {
        const way = middle.map((v, i) => i === 1 ? foot + one.height * up : v + side * (right[i] - v));
        const away = Math.hypot(...way);
        return leafAlong(way.map((v) => v / away)) < away;
      })
    );
    return covered.filter(Boolean).length * 3 >= covered.length ? "leaves" : null;
  }
  const wet = ({ x, z }) => land().water(x, -z) > land().height(x, -z);
  function shareOf(view, way) {
    const at2 = project(view, way, canvas.width, canvas.height);
    return at2 && [at2[0] / canvas.width, at2[1] / canvas.height];
  }
  return {
    /** whether all that stands there is there, so that it can be told */
    ready: () => landNow() !== null,
    /** how high words are that leave it to the scene, so far away @param {Spot | {x: number, z: number}} one */
    highAt: (one) => far(one) * LOOKS2,
    /** Where a thing with no place of its own stands before who looks so: whole in the picture, on dry land, with nothing in
     * the way; straight ahead and at a distance that suits its height, or as near to that as may be. Words with no height look
     * as high wherever that is, and lower only if they are too many to fit.
     * @param {{text: string | null, height: number | null}} thing @param {any} view @returns {Spot} */
    find({ text, height }, view) {
      own2 = /* @__PURE__ */ new Set();
      const shape = wideOf(text, 1);
      const first = height === null ? 15 : Math.max(3, Math.min(15, height / LOOKS2));
      const at2 = (away, aside, share) => {
        const way = (view.pan + aside) * Math.PI / 180;
        return { x: Math.sin(way) * away, z: -Math.cos(way) * away, height: height ?? share * away * LOOKS2 };
      };
      const shown = (way) => {
        const [x, y] = shareOf(view, way) ?? [0, 0];
        return x > 0.04 && x < 0.96 && y > 0.1 && y < 0.78;
      };
      for (const share of height === null ? [1, 0.7, 0.5, 0.35, 0.25] : [1])
        for (const times of [1, 0.8, 1.33, 0.6, 1.8, 2.4, 3.3, 5, 7.3])
          for (const aside of [0, 6, -6, 12, -12]) {
            const one = at2(first * times, aside, share);
            const wide = shape * one.height;
            if (wet(one) || !ends(one, wide).every(shown)) continue;
            if (standing2(one).some((other) => within(one, wide, other) || across(one, wide, other))) continue;
            if (!hiddenBy(one, wide)) return one;
          }
      return at2(first, 0, 1);
    },
    /** How it is seen where it stands. `off`: how far to turn to see it, degrees right and up, if its middle is out of the
     * picture; `cut`: that an end of it is. @param {Spot} one @param {string | null} text @param {any} view
     * @param {any[]} things what it is, as its layers have it */
    seen(one, text, view, things) {
      const wide = text === null ? Math.max(...things.map((it) => it.width ?? one.height)) : wideOf(text, one.height);
      own2 = new Set(things);
      const ways = ends(one, wide);
      const [middle, ...sides2] = ways.map((way) => {
        const [x, y] = shareOf(view, way) ?? [-1, -1];
        return x > 0 && x < 1 && y > 0 && y < 1;
      });
      const [east, up, north] = ways[0];
      const [bearing, rise] = [Math.atan2(east, north), Math.atan2(up, Math.hypot(east, north))].map(
        (a) => a * 180 / Math.PI
      );
      return {
        ...{ wet: wet(one), hidden: hiddenBy(one, wide), cut: !sides2.every(Boolean) },
        inside: standing2(one).find((other) => within(one, wide, other))?.is ?? null,
        off: middle ? null : [wrap(bearing - view.pan + 180, 360) - 180, rise - view.tilt]
      };
    }
  };
}

// src/arising/sounds.js
var LEVEL3 = 2.8;
var WAITS = 3;
function createHold() {
  const { audioSession } = (
    /** @type {{audioSession?: {type: string}}} */
    navigator
  );
  if (audioSession) audioSession.type = "playback";
  const rate = 8e3;
  const bytes = rate;
  const wav = new DataView(new ArrayBuffer(44 + bytes));
  const words = { 0: "RIFF", 8: "WAVEfmt ", 36: "data" };
  for (const [at2, word] of Object.entries(words))
    for (const [i, letter] of [...word].entries()) wav.setUint8(Number(at2) + i, letter.charCodeAt(0));
  for (const [at2, x] of Object.entries({ 4: 36 + bytes, 16: 16, 24: rate, 28: 2 * rate, 40: bytes }))
    wav.setUint32(Number(at2), x, true);
  for (const [at2, x] of Object.entries({ 20: 1, 22: 1, 32: 2, 34: 16 })) wav.setUint16(Number(at2), x, true);
  const url = URL.createObjectURL(new Blob([wav], { type: "audio/wav" }));
  const silence = Object.assign(document.createElement("audio"), { src: url, loop: true, hidden: true });
  silence.setAttribute("playsinline", "");
  silence.setAttribute("x-webkit-airplay", "deny");
  document.body.append(silence);
  return {
    on() {
      silence.play().catch((error) => {
        if (error.name !== "AbortError") message(`With its silent switch on, a phone may not sound: ${error.message}`);
      });
    },
    off: () => silence.pause(),
    destroy() {
      silence.pause();
      silence.remove();
      URL.revokeObjectURL(url);
    }
  };
}
function onceTouched(act) {
  const touched2 = () => navigator.userActivation?.hasBeenActive ?? true;
  if (touched2()) {
    act();
    return true;
  }
  const kinds = ["pointerdown", "pointerup", "touchend", "click", "keydown"];
  function tried() {
    if (!touched2()) return;
    for (const kind2 of kinds) window.removeEventListener(kind2, tried, true);
    act();
  }
  for (const kind2 of kinds) window.addEventListener(kind2, tried, true);
  return false;
}
function createSounds(volume) {
  let audio = (
    /** @type {{context: AudioContext, out: AudioNode, hold: ReturnType<typeof createHold>}|null} */
    null
  );
  const made = /* @__PURE__ */ new Map();
  const all = /* @__PURE__ */ new Set();
  const loudness = () => Number(volume.value) ** 2;
  volume.addEventListener("input", () => {
    const [shown] = volume.labels?.[0]?.getElementsByTagName("output") ?? [];
    if (shown) shown.value = `${Math.round(100 * Number(volume.value))}%`;
    for (const one of all) one.level();
  });
  function open() {
    if (audio) return audio;
    const context = new AudioContext();
    const held = { threshold: -2, knee: 0, ratio: 20, attack: 1e-3, release: 0.2 };
    const out = new GainNode(context, { gain: LEVEL3 });
    let stopped = false;
    context.onstatechange = () => {
      const runs = context.state === "running";
      if (runs && stopped) for (const one of all) one.again();
      stopped = !runs;
    };
    out.connect(new DynamicsCompressorNode(context, held)).connect(context.destination);
    audio = { context, out, hold: createHold() };
    return audio;
  }
  function once(name, make) {
    const making = made.get(name) ?? make();
    made.set(name, making);
    making.catch(() => made.delete(name));
    return making;
  }
  function begin(name, { alone, say }, make, play, { again, refused } = {}) {
    let loud = (
      /** @type {GainNode|null} */
      null
    );
    let over = false;
    async function sound() {
      const { context, out, hold } = open();
      hold.on();
      const sounds = () => context.state === "running";
      if (!sounds()) {
        const late = new Promise((done) => setTimeout(done, 1e3 * WAITS));
        await Promise.race([context.resume(), late]);
        if (over) return;
        if (!sounds()) {
          say(`${name} is silent: the browser has not let it begin in ${WAITS} s.`);
          return refused?.();
        }
      }
      const from = await once(name, () => make(context));
      if (over) return;
      loud = new GainNode(context, { gain: loudness() });
      loud.connect(out);
      play(context, from, loud);
      if (Number(volume.value) === 0) say(`${name} sounds, and the volume is at 0.`);
    }
    const one = {
      again: () => loud && again && alone(again),
      level() {
        if (loud && audio) loud.gain.setTargetAtTime(loudness(), audio.context.currentTime, 0.05);
      },
      /** Let it die away. @param {number} seconds */
      end(seconds) {
        over = true;
        all.delete(one);
        if (loud && audio) loud.gain.setTargetAtTime(0, audio.context.currentTime, seconds / 4);
        loud = null;
        setTimeout(() => all.size === 0 && audio?.hold.off(), 2e3 * seconds);
      }
    };
    all.add(one);
    const start = () => void sound().catch(
      (error) => alone(() => {
        throw error;
      })
    );
    if (!onceTouched(() => over || start())) message(`${name} will sound once you touch the page.`);
    return one;
  }
  function back() {
    if (!audio || !all.size || document.hidden || audio.context.state === "running") return;
    audio.hold.on();
    audio.context.resume().catch((error) => message(`The page's sound did not come back: ${error}`));
  }
  document.addEventListener("visibilitychange", back);
  return {
    begin,
    destroy() {
      document.removeEventListener("visibilitychange", back);
      audio?.hold.destroy();
      audio?.context.close().catch((error) => message(`The page's sound did not close: ${error}`));
    }
  };
}

// src/arising/touched.js
var GRASS = 1.1;
var ROCK = 0.8;
var TRUNK = 0.06;
var LEANS = 1.25;
var standing = ({ seeds, rocks, plants, words, people }) => [seeds, rocks, plants, words, people].flat();
function touched({ people, rocks, plants, looks = [], words = [] }, [east, up, north]) {
  const away = ({ x, z }) => Math.hypot(x - east, -z - north);
  const someone = people.find((one) => away(one) < one.width / 2 + 0.1 && up < one.height + 0.3);
  if (someone)
    return {
      name: "Someone",
      size: Math.max(someone.height, someone.width),
      person: true,
      thing: someone.of ?? someone
    };
  const rock = rocks.find((one) => up > 0.04 && away(one) < ROCK * one.width && up < 1.4 * one.height);
  if (rock) return { name: "Rock", size: Math.max(rock.height, rock.width), person: false, thing: rock };
  const said2 = words.find((one) => {
    const [far2, wide] = [Math.hypot(one.x, one.z), wideOf(one.text, one.height)];
    const across = Math.abs(east * one.z + north * one.x) / far2;
    return away(one) < wide / 2 + 0.3 && Math.abs(Math.hypot(east, north) - far2) < 0.5 && across < wide / 2 + 0.1;
  });
  if (said2) return { name: "Words", size: wideOf(said2.text, said2.height), person: false, thing: said2 };
  let [best, nearest2] = [null, 1];
  for (const one of plants) {
    if (up > 1.1 * one.height + 0.5) continue;
    const from = away(one);
    const wide = LEANS * one.width / 2;
    if (from > wide) continue;
    if (one.trunkWidth > 0 && up < GRASS && from > TRUNK * one.height) continue;
    if (!(one.trunkWidth > 0) && up < 0.08) continue;
    if (from / wide < nearest2) [best, nearest2] = [one, from / wide];
  }
  if (!best) return null;
  const { name } = typeof best.look === "number" ? looks[best.look] : best.look;
  return { name, size: Math.max(best.height, best.width), person: false, thing: best };
}

// src/arising/water-store.js
var NO_WATER = -1e5;
var PLUME = 3e3;
var GRAVITY_FEED = 5e-4;
var mix3 = (a, b, t) => a + (b - a) * t;
var clamp014 = (x) => Math.min(1, Math.max(0, x));
function near(x, z, reach, each) {
  const away = Math.hypot(x, z);
  const row = (r) => Math.log1p(Math.max(r, 0) / r0) / du;
  const first = Math.floor(row(away - reach));
  const last = Math.min(rings, Math.ceil(row(away + reach)));
  const half2 = away <= reach ? Math.PI : Math.asin(reach / away);
  const middle = Math.atan2(z, x);
  const from = Math.floor((middle - half2) / du);
  const count = Math.min(columns, Math.ceil(2 * half2 / du) + 2);
  for (let ring = first; ring <= last; ring++)
    for (let k = 0; k < count; k++) each(ring, ((from + k) % columns + columns) % columns);
}
function waterOf({ sections, levels, strokes }) {
  if (levels.length !== sections.length)
    throw new Error(`The river: ${sections.length} sections of its course, but ${levels.length} levels.`);
  const wide = rings + 1;
  const store = new Float32Array(4 * wide * columns);
  const nearest2 = new Float32Array(wide * columns).fill(Number.POSITIVE_INFINITY);
  for (let at2 = 0; at2 < store.length; at2 += 4) store[at2] = NO_WATER;
  const radius = Float64Array.from({ length: wide }, (_, i) => r0 * Math.expm1(i * du));
  const turn2 = Array.from({ length: columns }, (_, j) => [Math.cos(j * du), Math.sin(j * du)]);
  const [head, next] = sections;
  const [wide0, deep0] = [Math.max(head[2], 1e-3), Math.max(head[3], 0.2)];
  const fall = (levels[0] - levels[1]) / Math.max(Math.hypot(next[0] - head[0], next[1] - head[1]), 1);
  const discharge = 2 / 3 * 2 * wide0 * deep0 * deep0 ** (2 / 3) * Math.sqrt(Math.max(fall, GRAVITY_FEED)) / 0.04;
  const segments = sections.length - 1;
  for (let s = 0; s < segments; s++) {
    const [a, b] = [sections[s], sections[s + 1]];
    const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
    const long = Math.max(Math.hypot(dx, dz), 1e-3);
    const mouth = s === segments - 1;
    const reach = mouth ? PLUME : long / 2 + Math.max(a[4], b[4]);
    near(a[0] + dx / 2, a[1] + dz / 2, reach, (ring, column) => {
      const [x, z] = [radius[ring] * turn2[column][0], radius[ring] * turn2[column][1]];
      const along2 = ((x - a[0]) * dx + (z - a[1]) * dz) / (long * long);
      const t = clamp014(along2);
      const off2 = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
      const texel = column * wide + ring;
      if (off2 >= nearest2[texel]) return;
      nearest2[texel] = off2;
      const half2 = mix3(a[2], b[2], t);
      const deep = mix3(a[3], b[3], t);
      const inValley = off2 < mix3(a[4], b[4], t);
      store[4 * texel] = inValley ? mix3(levels[s], levels[s + 1], t) - Math.max(off2 - half2, 0) : NO_WATER;
      let speed = Math.min(discharge * (half2 / wide0) / Math.max(2 / 3 * 2 * half2 * deep, 1e-3), 4);
      if (mouth && along2 > 1) {
        const aside = Math.abs((dx * (z - b[1]) - dz * (x - b[0])) / long);
        const spread = Math.max(half2, 1e-3) + 0.2 * (along2 - 1) * long;
        speed *= Math.sqrt(half2 / spread) * Math.exp(-((aside / spread) ** 2));
      } else speed *= inValley && off2 < half2 ? 1 - (off2 / half2) ** 2 : 0;
      store[4 * texel + 1] = dx / long * speed;
      store[4 * texel + 2] = dz / long * speed;
    });
  }
  for (const stroke2 of strokes) paint2(stroke2, store, radius, turn2);
  const flat = new Float32Array(wide * columns);
  for (let ring = 0; ring < wide; ring++)
    for (let column = 0; column < columns; column++) flat[ring * columns + column] = store[4 * (column * wide + ring)];
  return { store, levels: flat };
}
function paint2({ from, to, width: width2, bend, cover }, store, radius, turn2) {
  const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
  const span2 = Math.hypot(dx, dz);
  const [ax, az] = [dx / span2, dz / span2];
  const texelAt = (r) => (r + r0) * du;
  const reach = span2 + Math.abs(bend) + width2;
  const texel = texelAt(Math.hypot(...from) + reach);
  near(from[0], from[1], reach + texel, (ring, column) => {
    const size = texelAt(radius[ring]);
    const [qx, qz] = [radius[ring] * turn2[column][0] - from[0], radius[ring] * turn2[column][1] - from[1]];
    const u = qx * ax + qz * az;
    const t = clamp014(u / span2);
    const aside = qz * ax - qx * az - 4 * bend * t * (1 - t);
    const off2 = Math.hypot(u - span2 * t, aside);
    const half2 = 0.5 * width2 * mix3(1, 0.48, t);
    const soft = Math.max(0.14, 0.56 * size);
    const ink = (1 - smooth(Math.max(half2 - soft, 0), half2 + soft, off2)) * Math.min(half2 / soft, 1) * mix3(1, 0.66, t);
    const at2 = 4 * (column * (rings + 1) + ring) + 3;
    store[at2] = Math.max(store[at2], cover * ink);
  });
}

// src/arising/mountains.js
var snowDefaults = { snowLine: bellstone_estuary_default.materials.snowAt[0], snow: true };
var { views, scores, playing } = bellstone_estuary_default;
function framing(index, aspect) {
  const { pan, tilt, fov } = views[index];
  const rad5 = Math.PI / 180;
  const limit = 2 * Math.atan(Math.tan(25 * rad5) / aspect) / rad5;
  const angle = 2 * Math.atan(Math.tan(fov * rad5 / 2) / Math.min(1, aspect)) / rad5;
  return { pan, tilt, fov: Math.min(angle, limit, 78) };
}
var pictureName = (grass) => grass ? "" : "-grass";
async function load(name, read) {
  const controller = new AbortController();
  const request = fetch(new URL(`./${name}?v=2639b971`, import.meta.url), { signal: controller.signal });
  try {
    return await waitFor(
      name,
      request.then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return read(response);
      })
    );
  } catch (cause) {
    controller.abort();
    throw new Error(`Could not load ${name}: ${cause}. Reload the scene.`, { cause });
  }
}
async function unpacked(name) {
  const packed = await load(name, (answer) => answer.blob());
  try {
    return await new Response(packed.stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  } catch (cause) {
    throw new Error(`${name} could not be unpacked: ${cause}. Reload the page.`, { cause });
  }
}
async function loadThings() {
  const [things, bodies, cover] = await Promise.all([
    load("things.json", (answer) => answer.json()),
    ...["people.bin", "cover.bin"].map(unpacked)
  ]);
  return { ...things, bodies, cover: readCover(things.cover, cover) };
}
var STATE = [
  ...["cumulus", "windSpeed", "windFrom", "windGust", "visibility", "aurora", "mist"],
  ...["date", "hour", "latitude", "moons", "snowLine", "snow", "look", "layers", "poses"]
];
var stateOf = (view) => new Proxy(view, {
  get(of, name) {
    if (!STATE.includes(String(name)) || !(name in of))
      throw new Error(`The scene's state has no "${String(name)}". It has ${STATE.join(", ")}.`);
    return Reflect.get(of, name);
  }
});
async function createMountains(canvas, fail, { view = {}, wind = false, still = () => Boolean(false) } = {}) {
  if (bellstone_estuary_default.eyeHeight !== clearance)
    throw new Error(
      `bellstone-estuary.form says eyeHeight = ${bellstone_estuary_default.eyeHeight}m; the kernel has CLEARANCE = ${clearance} (radial.rs). Make them one.`
    );
  const coming = wind ? loadThings().then(
    (things) => ({ things }),
    (error) => ({ error })
  ) : null;
  const { base, rock, meadow, snow, soil, pebbles, rockAt, snowAt } = bellstone_estuary_default.materials;
  const model = new Mountains(
    new Float32Array([...base, ...rock, ...meadow, ...snow, ...soil, ...pebbles, ...rockAt, snowAt[1]]),
    bellstone_estuary_default.sea,
    wind,
    new Float32Array([...bellstone_estuary_default.meadow.height, bellstone_estuary_default.meadow.transmission]),
    bellstone_estuary_default.meadow.seed,
    flowersIn(bellstone_estuary_default.meadow.flowers)
  );
  const opened = performance.now();
  const windClock = { held: (
    /** @type {number|null} */
    null
  ), breath: 0, gone: 0, at: 0 };
  const rest = { missed: 0, on: still() };
  const owners = createOwners();
  let becoming = null;
  const clock = () => windClock.held ?? (performance.now() - opened) / 1e3;
  const opening = {
    ...framing(0, canvas.clientWidth / canvas.clientHeight),
    ...snowDefaults,
    lens: "perspective",
    ...bellstone_estuary_default.opening,
    ...bellstone_estuary_default.weather,
    /** what the people's bodies show of what is within them (within.js) */
    layers: (
      /** @type {string[]} */
      []
    ),
    /** the pose each of the people is given */
    poses: bellstone_estuary_default.poses,
    /** how the whole picture is drawn (look.js) */
    look: "none",
    moons: bellstone_estuary_default.moons,
    latitude: bellstone_estuary_default.latitude,
    haze: 1,
    grown: bellstone_estuary_default.growth.grown,
    lift: 0,
    sun: null,
    ...view
  };
  let observed = opening;
  function observe(v, w, h) {
    const k = v.haze * 3.912 / (1e3 * v.visibility);
    const sun = sunAngles(v);
    const args = [
      w,
      h,
      v.pan,
      v.tilt,
      focal(v, w, h),
      v.hour,
      k,
      v.snowLine,
      Number(v.snow),
      v.fov ? lenses.indexOf(v.lens) : 0,
      Date.parse(v.date) / 864e5,
      v.latitude,
      ...sun
    ];
    if (wind) {
      const { windSpeed, windFrom, windGust } = v;
      observed = v;
      const at2 = clock() - rest.missed;
      if (rest.on && windClock.held === null) rest.missed += Math.max(0, at2 - windClock.at);
      rest.on = still();
      const now = windClock.held ?? clock() - rest.missed;
      const speed = Math.max(0, windSpeed + windClock.breath);
      if (windClock.held === null) windClock.gone += speed * Math.max(0, now - windClock.at);
      windClock.at = now;
      model.setWind(now, speed, windFrom, windGust, windClock.held === null ? windClock.gone : speed * now);
    }
    model.setGrown(v.grown);
    if (wind) {
      model.setMist(v.mist);
      model.setMoon(v.moons > 0);
    }
    model.setLeft(becoming?.left("sun") ?? 0, becoming?.left("moon") ?? 0);
    const values = model.observe(new Float64Array(args));
    return current ? model.variantUniforms(...current) : values;
  }
  let current = (
    /** @type {[boolean]|null} */
    null
  );
  validate(opening);
  const initial = observe(opening, 1, 1);
  const start = performance.now();
  const geometry = radial();
  const picture = (code) => wind ? geometry + NOISE + ROCK_SKIN + code : code;
  const shader = picture(model.code());
  const blades = model.bladeCode();
  const spec = {
    blades: blades ? geometry + NOISE + blades : null,
    light: blades ? { code: geometry + model.lightCode(), lengths: model.lightLengths() } : null,
    hits: geometry + model.hitsCode(),
    values: model.hits(),
    format: "rgba32float",
    gridBytes: gridBytes()
  };
  const target = await createDraw(canvas, shader, initial, fail, spec);
  const shape = await createShape(target.device);
  const stats = target.stats;
  stats.setupMs = performance.now() - start;
  let footprint;
  let terrain;
  let landHeights;
  let ceiling = Math.PI;
  let standing2 = 0;
  function terrainCeiling(heights, eye) {
    let top = 0;
    for (let i = 0; i < rings; i++) {
      const radius = Math.max(r0 * Math.expm1(i * du), 0.01);
      let high = -Infinity;
      for (let c = 0; c < columns; c++) high = Math.max(high, heights[i * columns + c], heights[(i + 1) * columns + c]);
      if (high > sea) top = Math.max(top, Math.atan2(high - eye, radius));
    }
    return top + 0.02;
  }
  async function rebuild(lift) {
    if (stats.lift === lift) return;
    const heights = await shape.bake(lift);
    const next = new Terrain(heights);
    const startPack = performance.now();
    target.setGrid(packGrid(heights));
    stats.packAndQueueMs = performance.now() - startPack;
    terrain?.free();
    terrain = next;
    stats.eye = heights[0] + bellstone_estuary_default.eyeHeight;
    ceiling = terrainCeiling(heights, stats.eye);
    model.setEyeHeight(stats.eye);
    landHeights = heights;
    stats.lift = lift;
    stats.revision = (stats.revision ?? 0) + 1;
    stats.shape = structuredClone(shape.stats);
  }
  await rebuild(0);
  let gone = false;
  const layers = createLayers(target, () => gone);
  const { made } = layers;
  let kinds = null;
  let shownAt = null;
  let leafAlong = () => Infinity;
  let selected = 0;
  let world = (
    /** @type {any} */
    null
  );
  let near2 = null;
  const trunks = () => {
    const all = near2 ?? world.plants.filter((of, i) => of.trunkWidth > 0 && (of.written || i >= (authored?.plants ?? Infinity))).filter(({ x, z }) => Math.hypot(x, z) < 100).map((of) => ({ x: of.x, z: of.z, height: of.height, width: 0.05 * of.height, is: "a tree", of }));
    near2 = all;
    return all;
  };
  let authored;
  let landNow = null;
  let bodies = null;
  let sceneNow = null;
  const volume = (
    /** @type {HTMLInputElement} */
    document.getElementById("volume")
  );
  const sounds = createSounds(volume);
  const breathSound = createBreathSound(sounds);
  const heart = createHeart({ sounds, volume, air: breathSound.air });
  const state = () => stateOf(observed);
  async function furnish() {
    const result = await coming;
    if (!result) return;
    if ("error" in result) throw result.error;
    const { things } = result;
    world = things;
    const river = waterOf({
      ...{ sections: bellstone_estuary_default.river.sections, levels: stats.shape.courseLevels, strokes: things.water.strokes }
    });
    bodies = createBodies(target.light, {
      people: things.people,
      bin: things.bodies,
      still,
      state,
      rocks: things.rocks
    });
    landNow = target.setLevels(river.levels);
    bodies.setLand(landNow);
    if (gone) return;
    unpacked("motion.bin").then(
      (motion) => bodies?.play(motion),
      (error) => message(`The people stay in the pose they open in: their motion did not come. ${error.message}`)
    ).catch((error) => fail(error, "Playing the people\u2019s motion"));
    target.setCover(things.cover);
    setCover(things.cover.map);
    const scene2 = {
      ...{ things, river, bodies, state, clock, wind: windClock, still, sounds, breathSound, volume, fail },
      land: { layout: terrainLayout(), heights: landHeights, eye: stats.eye },
      far: (way) => Math.abs(terrain.hit(Float32Array.from(way))[0]),
      // (as wide to its height as the page's own, so that it shows what a person will see)
      async picture(v) {
        const least = 512 / Math.max(canvas.width, canvas.height);
        const [width2, height] = [canvas.width, canvas.height].map((x) => Math.max(1, Math.round(x * least)));
        return { width: width2, height, ...await target.seen(prepare(v, width2, height), width2, height) };
      },
      ...{ load: unpacked, layer: layers.layer }
    };
    sceneNow = scene2;
    await waitFor("the visible layers", layers.shown(scene2), 60);
    stats.plants = made.plants.stats;
    standing2 = made.plants.ceiling;
    leafAlong = made.plants.leafAlong;
    shownAt = performance.now();
    if (gone) return;
    const mirrored = made.water.mirrorLand({
      land: NOISE + ROCK_SKIN + model.landCode(),
      snow: () => [observed.snowLine, Number(observed.snow)]
    }).then(() => target.redraw()).catch((error) => fail(error, "Making the land in the water, which goes on showing only the sky and the sun"));
    const trees = picturedTrees();
    await waitFor("the practice layers", layers.after(scene2), 60);
    becoming = made.becoming;
    kinds = { ...Object.fromEntries(Object.entries(made).filter(([, layer]) => layer.begin)), heart };
    await waitFor("reflections", Promise.all([mirrored, trees]), 60);
  }
  const picturedTrees = () => made.plants.mirror().then((pictured) => {
    if (!pictured || gone) return;
    made.water.mirrorTrees(pictured);
    target.redraw();
  }).catch((error) => fail(error, "Picturing the trees in the water, which goes on showing the land without them"));
  stats.initialBakeMs = stats.shape.bakeMs;
  const peopleNow = () => bodies?.stand().map((at2, i) => ({ ...at2, of: world.people[i] })) ?? [];
  function prepare(v, w, h) {
    const values = observe(v, w, h);
    const camera = model.hits();
    footprint = Math.hypot(...camera.slice(4, 7));
    target.setHits(camera);
    target.setBlades?.(model.bladeValues(), model.bladeLengths());
    target.setLight?.(model.lightValues());
    return values;
  }
  function probe(x, y) {
    const sample = model.ray(x + 0.5, y + 0.5);
    const ray = sample.subarray(0, 3);
    const hit = terrain.hit(ray);
    const distance = Math.abs(hit[0]);
    const east = ray[0] * distance, north = ray[2] * distance;
    const h = (u, z) => terrain.height(u, z);
    const root = h(east, north);
    if (hit[0] < 0) {
      const w = Math.max(
        distance * (sample[3] ?? footprint) * 1.5,
        0.9 * (Math.hypot(east, north) + bellstone_estuary_default.grid.radialScale) * bellstone_estuary_default.grid.step
      );
      hit[2] = (h(east + w, north) - h(east - w, north)) / (2 * w);
      hit[3] = (h(east, north + w) - h(east, north - w)) / (2 * w);
    }
    return {
      owner: hit[0] < 0 ? "Land" : hit[0] > 0 ? "Sea" : "Sky",
      distance,
      root,
      height: hit[1] - bellstone_estuary_default.sea,
      elevation: hit[1],
      ray: Array.from(ray),
      rgb: model.shade(x + 0.5, y + 0.5, hit)
    };
  }
  const built = /* @__PURE__ */ new Set();
  return {
    model,
    seeds: layers.seeds,
    /** the layers' names */
    layerNames: () => [...Object.keys(made), ...layers.seeds.length ? ["seed"] : []],
    /** What is selected answers in itself: water with rings; the land, a tree, a rock and a person with a ring of light
     * over them, and a light where they were touched. It says what is there, where that is more than the land's probe can
     * tell, or null when it was unselected or another was selected meanwhile.
     * @param {number[]} way there, east, up and north @param {number} distance metres to the land or the sea, 0 for the sky
     * @param {number} x @param {number} y the pixel */
    async select(way, distance, x, y) {
      selected++;
      const own2 = selected;
      owners.act("light");
      const solid = target.reach ? await target.reach(x, y) : distance;
      if (solid === null || own2 !== selected) return null;
      const leaf = leafAlong(way);
      const shows = leaf < (solid || Infinity) ? leaf : solid;
      if (world && bodies && shows > 0 && (distance === 0 || shows < distance - 0.02)) {
        const [east, up, north] = way.map((n) => n * shows);
        const land = terrain.height(east, north) - terrain.height(0, 0) - clearance;
        const met = touched({ ...world, people: peopleNow() }, [east, up - land, north]);
        if (met) {
          made.attention?.feel(way, shows, met.size, met.person);
          return { owner: met.name, distance: shows, thing: met.thing };
        }
      }
      const wet = made.water?.touch(way, distance) ?? null;
      made.attention?.rest(way, distance, wet === null);
      return wet ?? { owner: distance ? "Land" : "Sky", distance };
    },
    /** What answers a touch: what it is called, where it is from the Eye, and how far about it a touch reaches, metres. */
    answers: () => {
      if (shownAt === null || !landNow) return [];
      const { height, eye } = landNow;
      return standing(world).filter((thing) => thing.touched).map((thing) => {
        const at2 = peopleNow().find((one) => one.of === thing) ?? thing;
        const up = height(at2.x, -at2.z) - eye + (at2.height ? Math.min(1.2, at2.height / 2) : 0.05);
        const place2 = (
          /** @type {[number, number, number]} */
          [at2.x, up, -at2.z]
        );
        const seed = world.seeds.includes(thing);
        return { thing, name: seed ? "The seed" : thing.touched.name, at: place2, reach: seed ? 0.2 : 0 };
      });
    },
    /** what a thing opens into @param {any} thing */
    opens: (thing) => layers.opens(
      thing,
      /** @type {import('./layers.js').Scene} */
      sceneNow
    ),
    /** Nothing is selected now. */
    unselect: () => {
      selected++;
      made.attention?.clear();
    },
    /** where there is room for a thing a line adds, and how it is seen (room.js) */
    room: createRoom({
      ...{ canvas, leafAlong: (way) => leafAlong(way) },
      land: () => shownAt === null ? null : landNow,
      bodies: () => [
        ...world.words.map((of) => ({ ...of, width: wideOf(of.text, of.height), is: "other words", of })),
        ...world.rocks.map((of) => ({ ...of, is: of.radii ? "something round" : "a rock", of })),
        ...trunks(),
        ...world.people.map((of) => ({ x: of.x, z: of.z, width: 0.8, height: 1, is: "a person", of }))
      ]
    }),
    /** Draws what lines have added, beside the scene's own (added.js). @param {import('./added.js').Added} added */
    async show(added) {
      authored ??= { words: world.words.length, rocks: world.rocks.length, plants: world.plants.length };
      const others = added.plants.length > 0 || world.plants.length > authored.plants;
      const shows = others && await made.plants.add(added.plants);
      await made["words"].add(added.words);
      made["rocks"].add(added.rocks);
      for (
        const kind2 of
        /** @type {const} */
        ["words", "rocks", "plants"]
      )
        world[kind2].splice(authored[kind2], Infinity, ...added[kind2]);
      near2 = null;
      standing2 = made.plants.ceiling;
      const stands = new Set(standing(world));
      await layers.close((thing) => stands.has(thing));
      target.redraw();
      if (shows) picturedTrees();
    },
    /** what plays each kind of practice, or null until it is made */
    kinds: () => kinds,
    owners,
    /** the scene's one clock, seconds */
    clock,
    /** what is within the people, or null until it is made */
    within: () => made.within ?? null,
    opening,
    stats,
    /** Resolves when everything that stands on the land is drawn; a failure goes to whoever waits on it. */
    furnished: wind ? furnish() : Promise.resolve(),
    shownAt: () => shownAt,
    came: layers.came,
    /** The wind moves the grass and the waves: a view that shows neither land nor sea needs a frame for it only while
     * something is in the air. With Reduce motion it moves nothing, and only what someone began does. */
    moving: (v) => wind && windClock.held === null && (!still() && !(v && aboveGround(v, canvas.width, canvas.height, Math.max(ceiling, standing2))) || target.moving()),
    windClock,
    /**
     * Bench only: build the picture again without the grass and wind (grass false), before any timing. Nothing is shared
     * but the terrain and the device. `showPicture` swaps to it (true is the page's own).
     */
    async buildPicture(grass) {
      const name = pictureName(grass);
      if (name === "" || built.has(name)) return;
      let code;
      if (grass) code = shader;
      else {
        model.addVariant(grass);
        code = picture(model.variantCode(grass));
      }
      const length = grass ? initial.length : model.variantUniforms(grass).length;
      await target.addPicture(name, code, length);
      built.add(name);
    },
    /** Bench only: the WGSL line counts of the picture as shipped, without its grass code, and of the blades' stage. */
    pictureLines() {
      const lines = (code) => code.split("\n").length;
      model.addVariant(false);
      return {
        shipped: lines(shader),
        noGrass: lines(picture(model.variantCode(false))),
        blades: lines(spec.blades ?? "")
      };
    },
    /** Bench only: the picture of `buildPicture(grass)`'s switches. */
    showPicture(grass) {
      target.usePicture(pictureName(grass));
      current = grass ? null : [grass];
    },
    diagnostics: () => ({ plan: [...model.stats()] }),
    /** the scene as its author wrote it, comments and all (scripts/arising.ts publishes it) */
    written: {
      file: bellstone_estuary_default.provenance.source,
      read: () => load("scene.form", (answer) => answer.text()),
      library: () => load("prelude.form", (answer) => answer.text())
    },
    target,
    prepare,
    probe,
    rebuild,
    idle: target.idle,
    draw(v) {
      if (still()) target.redraw();
      return target.draw(prepare(v, canvas.width, canvas.height));
    },
    destroy() {
      gone = true;
      sounds.destroy();
      terrain.free();
      model.free();
      shape.destroy();
      target.destroy();
    }
  };
}
export {
  createMountains,
  framing,
  playing,
  scores,
  snowDefaults,
  views
};
