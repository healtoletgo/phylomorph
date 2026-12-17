const L=window.__landfall,c=document.getElementById('c');c.setPointerCapture=()=>{};await new Promise(r=>setTimeout(r,9000));L.hold(10);
const raf=()=>new Promise(r=>requestAnimationFrame(r)),shots=[];
const ev=(n,x,y)=>c.dispatchEvent(new PointerEvent(n,{pointerId:1,pointerType:'touch',clientX:x,clientY:y,bubbles:true}));
const snap=(x,y)=>{L.draw();const z=document.createElement('canvas');z.width=390;z.height=Math.round(390*c.clientHeight/c.clientWidth);const g=z.getContext('2d');g.drawImage(c,0,0,z.width,z.height);g.strokeStyle='#f0f';g.lineWidth=2;g.beginPath();g.arc(x,y,16,0,7);g.stroke();shots.push(z.toDataURL('image/jpeg',.92))};
L.cameraTo(75,-6,60);for(let i=0;i<30;i++)await raf();
const A=[60,420],B=[330,700];snap(...A);ev('pointerdown',...A);
for(let i=1;i<=50;i++){await raf();const k=i/50;ev('pointermove',A[0]+k*(B[0]-A[0]),A[1]+k*(B[1]-A[1]));}
for(let i=0;i<20;i++){await raf();ev('pointermove',...B)}snap(...B);ev('pointerup',...B);
// the slide, frame by frame
L.hold(null);const comp=document.querySelector('[aria-label^="compass"]'),out=[];
for(const v of [1.2,2.5]){L.cameraTo(150,-2,50);for(let i=0;i<40;i++)await raf();let t0=performance.now();ev('pointerdown',350,400);
while(performance.now()-t0<120){await raf();ev('pointermove',350-v*(performance.now()-t0),400)}ev('pointerup',350-v*(performance.now()-t0),400);
let last=await raf();const g=[];for(let i=0;i<80;i++){const t=await raf();g.push(+(t-last).toFixed(1));last=t}out.push({gaps:g,pan:comp.getAttribute('aria-valuenow')})}
return {shots,out,msgs:window.__messages.filter(m=>m.lv!=='info').map(m=>m.msg)}
