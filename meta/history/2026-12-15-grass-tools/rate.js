const L=window.__landfall,c=document.getElementById('c'),gl=c.getContext('webgl2'),p=new Uint8Array(4);const raf=()=>new Promise(r=>requestAnimationFrame(r));const o={};L.hold(10);
for(const [n,y,pt,f] of [['60',90,9,60],['30',90,9,30],['5',90,9,5],['down',90,-35,58]]){const s=[],t=[];for(let k=0;k<7;k++){await raf();L.cameraTo(y,pt,f);L.draw();gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,p);let a=performance.now();for(let i=0;i<12;i++)L.draw();gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,p);s.push((performance.now()-a)/12);
a=performance.now();for(let i=0;i<12;i++){L.cameraTo(y+(i+1)*f/120,pt,f);L.draw()}gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,p);t.push((performance.now()-a)/12)}
const m=a=>+a.sort((x,y)=>x-y)[3].toFixed(2);o[n]=[m(s),m(t)]}return JSON.stringify(o)
