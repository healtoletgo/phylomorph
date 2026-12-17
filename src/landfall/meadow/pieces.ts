import { wind } from './wind.ts';

// One cell holds sixteen roots. A parent preserves their projected area and first moments.
// The same taper, light and travelling wind act on either side of the change in size.
export const pieces = /* wgsl */ `
${wind}
struct Frame { turn: vec2f, tilt: vec2f, scale: vec2f, time: f32, fine: u32 }
struct Piece { root: vec3f, height: f32, width: f32, angle: f32, lean: f32, tone: f32 }
@group(0) @binding(0) var<uniform> f: Frame;
@group(0) @binding(1) var<storage,read> slopes: array<f32>;
@group(0) @binding(2) var<storage,read> cells: array<vec4f>;
@group(0) @binding(3) var<storage,read> parents: array<Piece>;
@group(0) @binding(4) var<storage,read_write> sums: array<Piece>;

fn elevation(uv:vec2f) -> f32 {
  let p=clamp(uv,vec2f(0),vec2f(383.999,511.999));
  let k=u32(p.y)*385+u32(p.x);
  let a=fract(p);
  return mix(mix(slopes[k],slopes[k+1],a.x),mix(slopes[k+385],slopes[k+386],a.x),a.y);
}
fn child(id:u32) -> Piece {
  let cell=cells[id/16];
  let n=vec2i(i32(id),0);
  let jitter=vec2f(wRand(n,1),wRand(n,2));
  let xy=(vec2f(f32(id%4),f32((id/4)%4))+jitter)*0.25;
  let a=cell.x+cell.z*xy.x;
  let d=cell.y+cell.w*xy.y;
  let h=d*elevation(vec2f(a*(576.0/3.14159265)+192, log2(d)*512/13));
  let root=vec3f(d*cos(a),h-0.05,d*sin(a));
  let angle=6.2831853*wRand(n,3);
  let face=abs(cos(angle-a));
  let thick=pow(1-face,4)*smoothstep(0,0.2,face);
  let width=0.011*(0.7+0.6*wRand(n,5))*face*(1+1.5*thick);
  return Piece(root,0.29+0.52*wRand(n,4),width,angle,0.12+0.5*wRand(n,6),0.8+0.4*wRand(n,7));
}
@compute @workgroup_size(64)
fn gather(@builtin(global_invocation_id) at:vec3u){
  if(at.x>=arrayLength(&cells)){return;}
  var root=vec3f(0);
  var height=0.0;
  var area=0.0;
  var face=vec2f(0);
  var tone=0.0;
  for(var j=0u;j<16;j++){
    let p=child(at.x*16+j);
    let w=p.width*p.height;
    area+=w;
    root+=w*p.root;
    height+=w*p.height;
    face+=w*vec2f(cos(p.angle),sin(p.angle))*p.lean;
    tone+=w*p.tone;
  }
  height/=area;
  sums[at.x]=Piece(root/area,height,area/height,atan2(face.y,face.x),length(face)/area,tone/area);
}

struct Out { @builtin(position) pos: vec4f, @location(0) color:vec3f }
fn project(p:vec3f) -> vec4f {
  let z=dot(p.xz,f.turn);
  let right=dot(p.xz,vec2f(-f.turn.y,f.turn.x));
  let d=dot(vec2f(z,p.y),f.tilt);
  let up=p.y*f.tilt.x-z*f.tilt.y;
  return vec4f(f.scale*vec2f(right,up),d-0.2,d);
}
const sun=vec3f(0.704,0.698,0.13);
fn light(n:vec3f, beam:f32, open:f32)->vec3f {
  let ambient=mix(vec3f(0.19,0.18,0.14),vec3f(0.43,0.54,0.72),0.5+0.5*n.y);
  return vec3f(1,0.92,0.79)*2.4*beam+ambient*0.9*open
    +vec3f(0.38,0.43,0.47)*0.45*max(dot(n,normalize(vec3f(-sun.x,0.4,-sun.z))),0);
}
fn tint(p:vec2f)->vec3f {
  let grain=wNoise(p*0.45,9,vec2i(0));
  return mix(vec3f(0.73,0.86,1.12),vec3f(1.42,1.1,0.84),smoothstep(0.12,0.93,grain));
}
fn air(c:vec3f,d:f32)->vec3f {
  return mix(c,vec3f(0.54,0.66,0.84),1-exp(-d/5200));
}
@vertex fn blade(@builtin(vertex_index) k:u32,@builtin(instance_index) id:u32)->Out {
  var p:Piece;
  if(f.fine!=0){p=child(id);}else{p=parents[id];}
  let t=f32(k/2)*0.5;
  let side=f32(k%2)-0.5;
  let face=vec2f(cos(p.angle),sin(p.angle));
  let dir=normalize(p.root.xz);
  let lenF=clamp(p.height/0.45,0.6,1.7);
  let own=lenF*p.lean*0.8;
  let v=mix(face*own,meadowBend(p.root.xz,f.time)*lenF+face*(0.25*own),0.8);
  let lean=length(v)+0.04*sin(f.time*3.1+40*p.angle/6.2831853)*0.6;
  let offset=vec2f(-dir.y,dir.x)*side*p.width*(1-t)
    +normalize(v+vec2f(0.0001))*p.height*lean*(0.45*t+0.55*t*t);
  let q=p.root+vec3f(offset.x,p.height*t*(1-0.25*lean*lean*t*t),offset.y);
  var normal=normalize(vec3f(face.x,lean*t*0.8,face.y));
  if(dot(normal,q)>0){normal=-normal;}
  let n=normalize(mix(vec3f(0,1,0),normal,0.4));
  let glow=0.5*pow(max(dot(normalize(q),sun),0),3);
  let beam=(max(dot(n,sun),0)+glow*t)*mix(0.5,1.0,t);
  let alb=mix(vec3f(0.034,0.064,0.011),vec3f(0.15,0.22,0.038),t*t)*p.tone*tint(p.root.xz);
  return Out(project(q),air(alb*(1+t*t*t*t)*light(n,beam,mix(0.4,1.0,t)),length(q)));
}
fn land(uv:vec2f)->vec3f {
  let a=(uv.x-192)*3.14159265/576;
  let d=exp2(uv.y*13/512);
  return vec3f(cos(a),elevation(uv),sin(a))*d;
}
@vertex fn hill(@builtin(vertex_index) k:u32,@builtin(instance_index) row:u32)->Out {
  let uv=vec2f(f32(k/2),f32(row+k%2));
  let p=land(uv);
  let n=normalize(cross(land(uv+vec2f(1,0))-p,land(uv+vec2f(0,1))-p));
  let rock=smoothstep(0.18,0.64,1-n.y);
  let grass=vec3f(0.093,0.142,0.025)*tint(p.xz);
  let stone=mix(vec3f(0.16,0.15,0.14),vec3f(0.87,0.91,1),smoothstep(980,1500,p.y));
  let c=mix(grass,stone,max(rock,smoothstep(650,1200,p.y)));
  return Out(project(p),air(c*light(n,max(dot(n,sun),0),0.8),length(p)));
}
@vertex fn sky(@builtin(vertex_index) k:u32)->Out {
  let q=vec2f(f32((k<<1u)&2u),f32(k&2u))*2-1;
  let y=f.tilt.y+q.y/f.scale.y;
  return Out(vec4f(q,1,1),mix(vec3f(0.67,0.8,1),vec3f(0.09,0.25,0.54),clamp(y*1.7,0,1)));
}
@fragment fn show(in:Out)->@location(0) vec4f {
  let c=max(in.color,vec3f(0));
  let x=max(c-0.6,vec3f(0));
  let y=min(c,vec3f(0.6))+0.4*x/(x+0.4);
  let srgb=select(12.92*y,1.055*pow(y,vec3f(1.0/2.4))-0.055,y>=vec3f(0.0031308));
  return vec4f(srgb,1);
}
`;
