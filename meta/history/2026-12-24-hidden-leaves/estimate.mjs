import {readFileSync} from 'node:fs'; import {createHash} from 'node:crypto';
let d=JSON.parse(readFileSync(new URL('in.json',import.meta.url))); if(typeof d==='string') d=JSON.parse(d);
const arr=(s,T)=>{ const b=Buffer.from(s,'base64'); return new T(b.buffer.slice(b.byteOffset,b.byteOffset+b.length)); };
const ctx=new Proxy({getImageData:(x,y,w,h)=>({data:new Uint8ClampedArray(4*w*h).fill(255)})},{get:(o,k)=>o[k]??(()=>{}),set:()=>true});
globalThis.OffscreenCanvas=class{ getContext(){ return ctx; } transferToImageBitmap(){ return {}; } }; globalThis.self={};
const D='/Users/svincent/projects/phylomorph/'; await import(D+'docs/phylomorph/arising/plant-pieces.js'); const handle=self.onmessage;
globalThis.Worker=class{ postMessage(m){ self.postMessage=a=>queueMicrotask(()=>this.onmessage({data:a})); handle({data:structuredClone(m)}); } terminate(){} };
const layout=arr(d.layout,Float64Array); const rad=await import(D+'src/arising/radial.js'); rad.readLayout(layout); const {layPlants}=await import(D+'src/arising/plants-laid.js');
const asked={plants:d.plants,layout,heights:arr(d.heights,Float32Array),eye:d.eye,water:arr(d.water,Float32Array)};

Object.defineProperty(globalThis,'navigator',{value:{hardwareConcurrency:5},configurable:true}); const l=await layPlants(asked);
let A=JSON.parse(readFileSync(new URL('alphas.json',import.meta.url))); if(typeof A==='string') A=JSON.parse(A);
const cell=0.0004, W=Math.ceil(2*Math.PI/cell), Y0=-0.5, H=Math.ceil(1.7/cell); const t0=performance.now();
const HID=new Uint8Array(l.all.data.length/16); let own=-1, DROP=0; const SH=new Set([1, 2, 5]); const touched=[]; const T=new Float32Array(W*H).fill(1), D_=l.all.data, words=new Uint32Array(D_.buffer,D_.byteOffset,D_.length), n=D_.length/16;
const kinds=l.plants, stat={}; const M=[0,1,2,4];
const add=(k,far,hid)=>{ const b=k+(far<100?' <100m':far<600?' <600m':' far'); const s=stat[b]??=[0,...M.map(()=>0)]; s[0]++; hid.forEach((h,i)=>{ if(h) s[i+1]++; }); };
for(let p=n-1;p>=0;p--){ const o=16*p, pic=(words[o+8]&31)-2; if(pic<0) continue; const P=12*D_[o+10], steady=0.02*kinds[P+3]/Math.hypot(kinds[P],kinds[P+1],kinds[P+2])<cell, sky=steady?-2:D_[o+10]; if(sky!==own){ own=sky; for(const q of touched) T[q]=1; touched.length=0; }
 const mx=D_[o]+D_[o+3]/2,my=D_[o+1]+D_[o+4]/2,mz=D_[o+2]+D_[o+5]/2, far=Math.hypot(mx,my,mz), lev=Math.hypot(mx,mz);
 const az=Math.atan2(mx,mz), el=Math.atan2(my,lev), c=Math.cos(el);
 // the leaf's own axes on the ball of ways: along and across, in angles
 const e=[Math.cos(az),0,-Math.sin(az)], u=[-Math.sin(az)*Math.sin(el),Math.cos(el),-Math.cos(az)*Math.sin(el)];
 const wx=(D_[o+3]*e[0]+D_[o+5]*e[2])/far, wy=(D_[o+3]*u[0]+D_[o+4]*u[1]+D_[o+5]*u[2])/far, L=Math.hypot(wx,wy)||1e-9, hw=D_[o+6]/far;
 const sx=-wy/L*hw, sy=wx/L*hw, rx=Math.abs(wx)/2+Math.abs(sx), ry=Math.abs(wy)/2+Math.abs(sy);
 const gx=((az+2*Math.PI)%(2*Math.PI))/cell, gy=(el-Y0)/cell, X=Math.ceil(rx/cell/c), Yy=Math.ceil(ry/cell); const cells=[]; const worst=M.map(()=>0);
 for(let j=-Yy;j<=Yy;j++) for(let i=-X;i<=X;i++){ const px=i*cell*c, py=j*cell; const v=(px*wx+py*wy)/(L*L)+.5, w=(px*sx+py*sy)/(hw*hw)*.5+.5; if(v<0||v>=1||w<0||w>=1) continue; const a=Math.min(A[pic][((1-v)*64|0)*0+Math.min(63,(1-v)*64|0)*64+(w*64|0)]/255/.9,1); if(a<.01) continue; const x=((gx+i|0)+W)%W, y=gy+j|0; if(y<4||y>=H-4) continue; cells.push(y*W+x,a); }
 for(let m=0;m<M.length;m++){ const r=M[m]; let w=0; for(let k=0;k<cells.length&&w<.004;k+=2) for(const q of r?[0,r,-r,r*W,-r*W]:[0]) w=Math.max(w,T[cells[k]+q]??1); worst[m]=w; }
 HID[p]=cells.length>0&&worst[2]<.004&&!SH.has(kinds[12*D_[o+10]+7])?1:0; DROP+=HID[p]; add(kinds[12*D_[o+10]+7]>=0?'kind'+kinds[12*D_[o+10]+7]:'?',far,worst.map(w=>cells.length>0&&w<.004));
 for(let k=0;k<cells.length;k+=2) { T[cells[k]]*=1-cells[k+1]; touched.push(cells[k]); } }
let all=[0,...M.map(()=>0)]; for(const [k,s] of Object.entries(stat).sort()){ console.log(k.padEnd(14),s[0],'hidden with room for',M.map((m,i)=>`${m} cells ${(100*s[i+1]/s[0]).toFixed(0)}%`).join(', ')); s.forEach((v,i)=>all[i]+=v); }
console.log('all',all[0],M.map((m,i)=>`${m}: ${(100*all[i+1]/all[0]).toFixed(1)}%`).join('  '),'ms',performance.now()-t0|0);

(await import('node:fs')).writeFileSync(new URL('../hid4.bin',import.meta.url),HID);
console.log('dropped',DROP);
