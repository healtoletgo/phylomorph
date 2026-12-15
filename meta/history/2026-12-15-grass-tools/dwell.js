const L=window.__landfall,c=document.getElementById('c'),gl=c.getContext('webgl2'),p=new Uint8Array(4);const raf=()=>new Promise(r=>requestAnimationFrame(r));
let calls=0,bytes=0,tex=0,buf=0,fbo=0;const wrap=(n,f)=>{const r=gl[n].bind(gl);gl[n]=(...a)=>{f(a);return r(...a)}};
for(const n of ['drawElements','drawArrays','drawArraysInstanced'])wrap(n,()=>calls++);wrap('bufferData',a=>bytes+=typeof a[1]==='number'?a[1]:(a[1]?.byteLength||0));wrap('texSubImage2D',a=>tex++);wrap('createTexture',()=>tex+=1000);wrap('createBuffer',()=>buf++);wrap('bindFramebuffer',()=>fbo++);
L.view('Rolling grass hills');await raf();await raf();const o=[];const t0=performance.now();let i=0;
for(let s=0;s<12;s++){const a=performance.now();let n=0,cost=[];calls=bytes=tex=buf=fbo=0;while(performance.now()-a<4000){i++;L.cameraTo(90+20*Math.sin(i/60),9,s<6?15:5);await raf();n++;if(n%20===0){gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,p);const q=performance.now();for(let k=0;k<4;k++)L.draw();gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,p);cost.push((performance.now()-q)/4)}}
cost.sort((x,y)=>x-y);o.push({s:Math.round((performance.now()-t0)/1000),fps:Math.round(n/4),ms:+cost[cost.length>>1].toFixed(2),calls:Math.round(calls/n),kb:Math.round(bytes/n/1024),tex:+(tex/n).toFixed(1),buf,fbo:Math.round(fbo/n)})}
return JSON.stringify(o)
