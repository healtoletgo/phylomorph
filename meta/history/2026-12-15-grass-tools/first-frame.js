const L=window.__landfall,c=document.getElementById('c'),gl=c.getContext('webgl2');const raf=()=>new Promise(r=>requestAnimationFrame(r));
const grab=()=>{const p=new Uint8Array(c.width*c.height*4);gl.readPixels(0,0,c.width,c.height,gl.RGBA,gl.UNSIGNED_BYTE,p);return p};
L.hold(10);const out=[];const pics={};let worst=0;
const diff=(a,b)=>{let n=0;for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>30)n++;return 400*n/a.length};
const png=(p)=>{const k=document.createElement('canvas');k.width=c.width;k.height=c.height;const x=k.getContext('2d'),d=x.createImageData(c.width,c.height),w=c.width*4;for(let y=0;y<c.height;y++)d.data.set(p.subarray((c.height-1-y)*w,(c.height-y)*w),y*w);x.putImageData(d,0,0);return k.toDataURL()};
const check=async(name)=>{L.draw();const a=grab();for(let i=0;i<10;i++){await raf()}L.draw();const b=grab();const d=diff(a,b);if(d>.2)out.push([name,+d.toFixed(2)]);if(d>worst){worst=d;pics.a=png(a);pics.b=png(b);pics.name=name}};
for(const v of window.__world().views){L.view(v.name);const w=window.__world().view;const y=w.yaw,p=w.pitch;await check(v.name+' arrive');
 for(const [dy,f] of [[7,60],[14,25],[17,6],[40,60]]){L.cameraTo(y+dy,p,f);await check(v.name+' +'+dy+' '+f)}}
return JSON.stringify({out,pics,msgs:window.__messages.filter(m=>/err/.test(m.lv)).map(m=>m.msg.slice(0,200))});
