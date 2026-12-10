"use strict";(()=>{var FAR=[{op:"flat",level:1},{op:"carve",depth:1,with:[{op:"island",distance:0,angle:0,radius:2e4,falloff:1,height:1}]}];var MID=[{op:"flat",level:1},{op:"carve",depth:1,with:[{op:"island",distance:0,angle:0,radius:11e3,falloff:1,height:1}]}];var NEAR=[{op:"flat",level:1},{op:"carve",depth:1,with:[{op:"island",distance:0,angle:0,radius:2500,falloff:.5,height:1}]}];var TEMPLATES=[{name:"Hill in a ring of mountains",config:{version:6,land:[{op:"noise",seed:7,type:"gradient",scale:600,octaves:4,gain:.5,height:200},{op:"multiply",strength:1,with:NEAR},{op:"union",how:"sum",softness:0,lands:[[{op:"cone",distance:0,angle:0,radius:150,height:70},{op:"blur",radius:8}],[{op:"noise",seed:11,type:"gradient",scale:70,octaves:5,gain:.65,height:3},{op:"multiply",strength:1,with:[{op:"island",distance:0,angle:0,radius:1300,falloff:1,height:1}]}],[{op:"noise",seed:5,type:"gradient",scale:1800,octaves:5,gain:.5,ridge:.4,height:450},{op:"multiply",strength:1,with:MID}],[{op:"noise",seed:3,type:"gradient",scale:5e3,octaves:6,gain:.5,ridge:.8,peaks:.3,height:2600},{op:"gullies",seed:0,scale:400,octaves:5,gain:.5,depth:90,sharpness:.7,branching:.8,slope:8},{op:"multiply",strength:1,with:FAR},{op:"multiply",strength:1,with:FAR}]]}],sea:-100,sky:{weather:{cloudCover:0,windSpeed:2,visibility:100}},camera:{mode:"walk",yaw:0,pitch:0,time:17.5,place:"centre"}}},{name:"Shawn's favourite: scattered cones",config:{version:6,land:[{op:"flat",level:0},{op:"scatter",seed:1,spacing:305,evenness:0,how:"max",softness:.02,with:[{op:"cone",seed:0,radius:[150,210],height:[126.7,396]}]},{op:"blur",radius:12},{op:"curve",power:1.4,contrast:1.1,height:396},{op:"gullies",seed:0,scale:150,octaves:6,gain:.5,depth:15.84,sharpness:.6,branching:.6,slope:3},{op:"round",radius:9,amount:1}],sea:31.68,camera:{mode:"orbit",yaw:-324.24,pitch:9.4538,range:1697}}},{name:"Gullies, soft",config:{version:6,land:[{op:"noise",seed:0,type:"gradient",scale:625,octaves:2,gain:.5,height:72},{op:"gullies",seed:0,scale:300,octaves:6,gain:.45,depth:12.6,sharpness:.3,branching:0,slope:0}],sea:-36}},{name:"Gullies, branching",config:{version:6,land:[{op:"noise",seed:0,type:"gradient",scale:333.3,octaves:3,gain:.1,height:72},{op:"gullies",seed:0,scale:300,octaves:6,gain:.5,depth:12.6,sharpness:.7,branching:.9,slope:6}],sea:-21.6}},{name:"Gullies, sharp",config:{version:6,land:[{op:"noise",seed:0,type:"gradient",scale:333.3,octaves:3,gain:.1,height:72},{op:"gullies",seed:0,scale:240,octaves:6,gain:.5,depth:18,sharpness:.8,branching:.7,slope:4}],sea:-39.6}},{name:"Scatter: cones",config:{version:6,land:[{op:"flat",level:0},{op:"scatter",seed:1,spacing:220,evenness:.6,how:"max",softness:.02,with:[{op:"cone",seed:0,radius:[200,450],height:[108,270],distance:[0,400],angle:[0,360]}]},{op:"blur",radius:12},{op:"curve",power:1.4,contrast:1.1,height:270},{op:"gullies",seed:0,scale:80,octaves:6,gain:.5,depth:27,sharpness:.8,branching:.7,slope:4},{op:"round",radius:6,amount:1}],sea:124.2}},{name:"Shawn: cones, blur, curve, gullies, round",config:{version:6,land:[{op:"cone",radius:260,height:270,distance:156.2,angle:309.81},{op:"union",how:"max",softness:.02,lands:[[{op:"cone",radius:400,height:202.5,distance:291.5,angle:210.96}],[{op:"cone",radius:400,height:189,distance:317.6,angle:28.179}],[{op:"cone",radius:450,height:175.5,distance:223.6,angle:116.57}],[{op:"cone",radius:300,height:135,distance:388.3,angle:145.49}],[{op:"cone",radius:300,height:148.5,distance:390.5,angle:320.19}],[{op:"cone",radius:250,height:108,distance:380,angle:90}]]},{op:"blur",radius:12},{op:"curve",power:1.4,contrast:1.1,height:270},{op:"multiply",strength:.37,off:true,with:[{op:"noise",seed:3,type:"value",scale:220,octaves:2,gain:.5,ridge:1,height:1}]},{op:"gullies",seed:0,scale:80,octaves:6,gain:.5,depth:27,sharpness:.8,branching:.7,slope:4},{op:"round",radius:6,amount:1}],sea:124.2}},{name:"Ref 3A + round",config:{version:6,land:[{op:"cone",radius:1650,height:270,distance:468.6,angle:309.81},{op:"union",how:"max",softness:.02,lands:[[{op:"cone",radius:1200,height:202.5,distance:874.6,angle:210.96}],[{op:"cone",radius:1200,height:189,distance:952.9,angle:28.179}],[{op:"cone",radius:1350,height:175.5,distance:670.8,angle:116.57}],[{op:"cone",radius:900,height:135,distance:1165,angle:145.49}],[{op:"cone",radius:900,height:148.5,distance:1172,angle:320.19}],[{op:"cone",radius:750,height:108,distance:1140,angle:90}]]},{op:"warp",strength:36,with:[{op:"noise",seed:5,type:"gradient",scale:500,octaves:3,gain:.5,ridge:0,height:108}]},{op:"curve",power:1.3,contrast:1,height:270},{op:"multiply",strength:.25,with:[{op:"noise",seed:3,type:"gradient",scale:400,octaves:3,gain:.5,ridge:1,height:1}]},{op:"gullies",seed:0,scale:300,octaves:6,gain:.5,depth:18.9,sharpness:.7,branching:.9,slope:6},{op:"round",radius:30,amount:1}],sea:0,camera:{mode:"orbit",yaw:28.648,pitch:34.377,range:3200}}},{name:"Ref 3A: spurs (warp + coarse ridged), sharp gullies",config:{version:6,land:[{op:"cone",radius:1650,height:270,distance:468.6,angle:309.81},{op:"union",how:"max",softness:.02,lands:[[{op:"cone",radius:1200,height:202.5,distance:874.6,angle:210.96}],[{op:"cone",radius:1200,height:189,distance:952.9,angle:28.179}],[{op:"cone",radius:1350,height:175.5,distance:670.8,angle:116.57}],[{op:"cone",radius:900,height:135,distance:1165,angle:145.49}],[{op:"cone",radius:900,height:148.5,distance:1172,angle:320.19}],[{op:"cone",radius:750,height:108,distance:1140,angle:90}]]},{op:"warp",strength:36,with:[{op:"noise",seed:5,type:"gradient",scale:500,octaves:3,gain:.5,ridge:0,height:108}]},{op:"curve",power:1.3,contrast:1,height:270},{op:"multiply",strength:.25,with:[{op:"noise",seed:3,type:"gradient",scale:400,octaves:3,gain:.5,ridge:1,height:1}]},{op:"gullies",seed:0,scale:300,octaves:6,gain:.5,depth:18.9,sharpness:.7,branching:.9,slope:6}],sea:0,camera:{mode:"orbit",yaw:28.648,pitch:34.377,range:3200}}},{name:"Ref 3B: spurs, soft gullies",config:{version:6,land:[{op:"cone",radius:1650,height:270,distance:468.6,angle:309.81},{op:"union",how:"max",softness:.02,lands:[[{op:"cone",radius:1200,height:202.5,distance:874.6,angle:210.96}],[{op:"cone",radius:1200,height:189,distance:952.9,angle:28.179}],[{op:"cone",radius:1350,height:175.5,distance:670.8,angle:116.57}],[{op:"cone",radius:900,height:135,distance:1165,angle:145.49}],[{op:"cone",radius:900,height:148.5,distance:1172,angle:320.19}],[{op:"cone",radius:750,height:108,distance:1140,angle:90}]]},{op:"warp",strength:36,with:[{op:"noise",seed:5,type:"gradient",scale:500,octaves:3,gain:.5,ridge:0,height:108}]},{op:"curve",power:1.3,contrast:1,height:270},{op:"multiply",strength:.25,with:[{op:"noise",seed:3,type:"gradient",scale:400,octaves:3,gain:.5,ridge:1,height:1}]},{op:"gullies",seed:0,scale:300,octaves:6,gain:.5,depth:12.6,sharpness:.3,branching:.3,slope:0}],sea:0,camera:{mode:"orbit",yaw:28.648,pitch:34.377,range:3200}}},{name:"Ref 3C: spurs, gullies + fine grain",config:{version:6,land:[{op:"cone",radius:1650,height:270,distance:468.6,angle:309.81},{op:"union",how:"max",softness:.02,lands:[[{op:"cone",radius:1200,height:202.5,distance:874.6,angle:210.96}],[{op:"cone",radius:1200,height:189,distance:952.9,angle:28.179}],[{op:"cone",radius:1350,height:175.5,distance:670.8,angle:116.57}],[{op:"cone",radius:900,height:135,distance:1165,angle:145.49}],[{op:"cone",radius:900,height:148.5,distance:1172,angle:320.19}],[{op:"cone",radius:750,height:108,distance:1140,angle:90}]]},{op:"warp",strength:36,with:[{op:"noise",seed:5,type:"gradient",scale:500,octaves:3,gain:.5,ridge:0,height:108}]},{op:"curve",power:1.3,contrast:1,height:270},{op:"multiply",strength:.25,with:[{op:"noise",seed:3,type:"gradient",scale:400,octaves:3,gain:.5,ridge:1,height:1}]},{op:"gullies",seed:0,scale:240,octaves:6,gain:.5,depth:27,sharpness:.8,branching:.7,slope:4}],sea:0,camera:{mode:"orbit",yaw:28.648,pitch:34.377,range:3200}}},{name:"Ref: cones, ridged multiply, erosion",config:{version:6,land:[{op:"cone",radius:1650,height:270,distance:468.6,angle:309.81},{op:"union",how:"max",softness:.02,lands:[[{op:"cone",radius:1200,height:202.5,distance:874.6,angle:210.96}],[{op:"cone",radius:1200,height:189,distance:952.9,angle:28.179}],[{op:"cone",radius:1350,height:175.5,distance:670.8,angle:116.57}],[{op:"cone",radius:900,height:135,distance:1165,angle:145.49}],[{op:"cone",radius:900,height:148.5,distance:1172,angle:320.19}],[{op:"cone",radius:750,height:108,distance:1140,angle:90}]]},{op:"curve",power:1.3,contrast:1,height:270},{op:"multiply",strength:.25,with:[{op:"noise",seed:3,type:"gradient",scale:600,octaves:2,gain:.5,ridge:1,height:1}]},{op:"gullies",seed:0,scale:240,octaves:6,gain:.5,depth:27,sharpness:.8,branching:.7,slope:4}],sea:0,camera:{mode:"orbit",yaw:28.648,pitch:34.377,range:3200}}},{name:"Ref: cells as peaks, erosion",config:{version:6,land:[{op:"cells",seed:4,mode:"peak",scale:500,jitter:.9,sharpness:.5,height:270},{op:"curve",power:1.3,contrast:1,height:270},{op:"multiply",strength:.25,with:[{op:"noise",seed:3,type:"gradient",scale:600,octaves:2,gain:.5,ridge:1,height:1}]},{op:"gullies",seed:0,scale:240,octaves:6,gain:.5,depth:27,sharpness:.8,branching:.7,slope:4}],sea:0,camera:{mode:"orbit",yaw:28.648,pitch:34.377,range:3200}}},{name:"Ref: sharp cones, erosion",config:{version:6,land:[{op:"cone",radius:1650,height:270,distance:468.6,angle:309.81},{op:"union",how:"max",softness:0,lands:[[{op:"cone",radius:1200,height:202.5,distance:874.6,angle:210.96}],[{op:"cone",radius:1200,height:189,distance:952.9,angle:28.179}],[{op:"cone",radius:1350,height:175.5,distance:670.8,angle:116.57}],[{op:"cone",radius:900,height:135,distance:1165,angle:145.49}],[{op:"cone",radius:900,height:148.5,distance:1172,angle:320.19}],[{op:"cone",radius:750,height:108,distance:1140,angle:90}]]},{op:"curve",power:1.5,contrast:1,height:270},{op:"multiply",strength:0,with:[{op:"noise",seed:3,type:"gradient",scale:300,octaves:2,gain:.5,ridge:1,height:1}]},{op:"gullies",seed:0,scale:240,octaves:6,gain:.5,depth:27,sharpness:.8,branching:.7,slope:4}],sea:0,camera:{mode:"orbit",yaw:28.648,pitch:34.377,range:3200}}},{name:"Sharp massifs (reference)",config:{version:6,land:[{op:"noise",seed:2,type:"gradient",scale:1e3,octaves:3,gain:.35,ridge:1,damping:1,peaks:.3,height:129.6},{op:"curve",power:2.2,contrast:1.3,height:324},{op:"gullies",seed:0,scale:240,octaves:6,gain:.5,depth:32.4,sharpness:.8,branching:.7,slope:4}],sea:-162,camera:{mode:"orbit",yaw:28.648,pitch:34.377,range:3200}}},{name:"Elevated-style",config:{version:6,land:[{op:"noise",seed:0,type:"gradient",scale:416.7,octaves:7,gain:.5,damping:1,height:72}],sea:-32.4}},{name:"Elevated + sharp gullies",config:{version:6,land:[{op:"noise",seed:0,type:"gradient",scale:416.7,octaves:7,gain:.5,damping:1,height:72},{op:"gullies",seed:0,scale:240,octaves:6,gain:.5,depth:18,sharpness:.8,branching:.7,slope:4}],sea:-36}},{name:"Branching gullies + soft detail",config:{version:6,land:[{op:"noise",seed:0,type:"gradient",scale:333.3,octaves:3,gain:.1,height:72},{op:"gullies",seed:0,scale:300,octaves:6,gain:.5,depth:12.6,sharpness:.7,branching:.9,slope:6},{op:"detail",cutoff:50,strength:1,with:[{op:"noise",seed:0,type:"gradient",scale:625,octaves:2,gain:.5,height:72},{op:"gullies",seed:0,scale:300,octaves:6,gain:.45,depth:12.6,sharpness:.3,branching:0,slope:0}]}],sea:-27}},{name:"Elevated, sharp gullies, soft detail",config:{version:6,land:[{op:"noise",seed:0,type:"gradient",scale:416.7,octaves:7,gain:.5,damping:1,height:72},{op:"gullies",seed:0,scale:240,octaves:6,gain:.5,depth:18,sharpness:.8,branching:.7,slope:4},{op:"detail",cutoff:50,strength:1,with:[{op:"noise",seed:0,type:"gradient",scale:625,octaves:2,gain:.5,height:72},{op:"gullies",seed:0,scale:300,octaves:6,gain:.45,depth:12.6,sharpness:.3,branching:0,slope:0}]}],sea:-36}},{name:"Elevated + branching gullies",config:{version:6,land:[{op:"noise",seed:0,type:"gradient",scale:416.7,octaves:7,gain:.5,damping:1,height:72},{op:"gullies",seed:0,scale:300,octaves:6,gain:.5,depth:12.6,sharpness:.7,branching:.9,slope:6}],sea:-36}},{name:"Ridged + sharp gullies + curve",config:{version:6,land:[{op:"noise",seed:0,type:"gradient",scale:333.3,octaves:6,gain:.5,ridge:1,peaks:1,warp:.3,height:72},{op:"gullies",seed:0,scale:240,octaves:6,gain:.5,depth:18,sharpness:.8,branching:.7,slope:4},{op:"curve",power:1.4,contrast:1.1,height:180}],sea:-36}},{name:"Gradient noise + soft gullies + branching detail",config:{version:6,land:[{op:"noise",seed:0,type:"gradient",scale:333.3,octaves:3,gain:.1,height:72},{op:"gullies",seed:0,scale:300,octaves:6,gain:.45,depth:12.6,sharpness:.3,branching:0,slope:0},{op:"detail",cutoff:50,strength:1,with:[{op:"noise",seed:0,type:"gradient",scale:333.3,octaves:3,gain:.1,height:72},{op:"gullies",seed:0,scale:300,octaves:6,gain:.5,depth:12.6,sharpness:.7,branching:.9,slope:6}]}],sea:-36}},{name:"Cone + max, sharp gullies",config:{version:6,land:[{op:"cone",radius:1650,distance:335.4,angle:153.43,height:180},{op:"union",how:"max",softness:.12,lands:[[{op:"noise",seed:2,type:"gradient",scale:350,octaves:5,gain:.5,height:72}]]},{op:"gullies",seed:0,scale:240,octaves:6,gain:.5,depth:18,sharpness:.8,branching:.7,slope:4}],sea:45}},{name:"Archipelago",config:{version:6,land:[{op:"noise",seed:4,type:"gradient",scale:300,octaves:6,gain:.5,ridge:.2,height:72},{op:"multiply",strength:1,with:[{op:"island",radius:1425,falloff:.7,distance:0,height:1}]},{op:"gullies",seed:0,scale:300,octaves:6,gain:.45,depth:12.6,sharpness:.3,branching:0,slope:0}],sea:-9}},{name:"Warped ridges",config:{version:6,land:[{op:"noise",seed:0,type:"gradient",scale:333.3,octaves:6,gain:.5,ridge:1,peaks:1,warp:0,height:72},{op:"warp",strength:192,with:[{op:"noise",seed:1,type:"gradient",scale:700,octaves:3,gain:.5,height:72}]},{op:"gullies",seed:0,scale:240,octaves:6,gain:.5,depth:18,sharpness:.8,branching:.7,slope:4}],sea:-36}},{name:"Ridges, soft gullies",config:{version:6,land:[{op:"noise",seed:0,type:"gradient",scale:333.3,octaves:6,gain:.5,ridge:1,peaks:1,warp:.3,height:72},{op:"gullies",seed:0,scale:300,octaves:4,gain:.5,depth:12.6,sharpness:.3,branching:.3,slope:0}],sea:-36}},{name:"Cells ridges + gullies",config:{version:6,land:[{op:"cells",seed:0,mode:"F2-F1",scale:300,jitter:1,sharpness:.5,height:180},{op:"gullies",seed:0,scale:300,octaves:6,gain:.5,depth:12.6,sharpness:.3,branching:.3,slope:0}],sea:54}},{name:"Cells F2-F1 + sharp gullies",config:{version:6,land:[{op:"cells",seed:0,mode:"F2-F1",scale:300,jitter:1,sharpness:.5,height:180},{op:"gullies",seed:0,scale:240,octaves:6,gain:.5,depth:18,sharpness:.8,branching:.7,slope:4}],sea:45}},{name:"Noise + carve with cells (canyons)",config:{version:6,land:[{op:"noise",seed:0,type:"gradient",scale:416.7,octaves:7,gain:.5,damping:1,height:72},{op:"carve",depth:.35,with:[{op:"cells",seed:1,mode:"F2-F1",scale:300,jitter:1,sharpness:.6,height:180}]}],sea:-45}},{name:"Ridged + replace by slope with cells (mesas)",config:{version:6,land:[{op:"noise",seed:0,type:"gradient",scale:333.3,octaves:6,gain:.5,ridge:1,peaks:1,warp:.3,height:72},{op:"replace",slope:24,height:8e3,softness:.3,with:[{op:"cells",seed:2,mode:"smooth",scale:350,jitter:.9,sharpness:.6,height:180}]}],sea:-54}}];var clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));var sentence=s=>s.charAt(0).toUpperCase()+s.slice(1);function el(tag,cls="",text=""){const e=document.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e}function sized(cv){const dpr=window.devicePixelRatio||1;const w3=cv.clientWidth;const h=cv.clientHeight;if(!w3||!h)return null;if(cv.width!==Math.round(w3*dpr)||cv.height!==Math.round(h*dpr)){cv.width=Math.round(w3*dpr);cv.height=Math.round(h*dpr)}const c=cv.getContext("2d");if(!c)return null;c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,w3,h);return{c,w:w3,h}}function clock(h,long=false){const m=Math.round((h%24+24)%24*60)%1440;if(long&&m===0)return"midnight";if(long&&m===720)return"noon";const hr=Math.floor(m/60)%12||12;return`${hr}${m%60?`:${String(m%60).padStart(2,"0")}`:""} ${m<720?"am":"pm"}`}function row(label,...ctl){const r2=el("div","row");if(label)r2.append(el("span","lab",label));const c=el("div","ctl");c.append(...ctl);r2.append(c);if(!label)r2.classList.add("bare");return r2}function chip(text,run){const b=el("button","btn chip",text);b.type="button";b.onclick=run;return b}var lit=(b,on)=>{b.classList.toggle("on",on)};function slider(o){const to=o.to??(p=>p);const from=o.from??(v=>v);const ins=(Array.isArray(o.value)?o.value:[o.value]).map(()=>{const i=el("input");i.type="range";i.min=String(o.min);i.max=String(o.max);i.step=String(o.step);i.setAttribute("aria-label",o.label);return i});const paint=()=>{for(const i of ins)i.style.setProperty("--p",`${(Number(i.value)-o.min)/(o.max-o.min)*100}%`)};const write=v=>{[v].flat().forEach((x,n)=>{const i=ins[n];if(i)i.value=String(from(x))});paint()};for(const i of ins)i.oninput=()=>{paint();o.input(ins.map(j=>to(Number(j.value))))};write(o.value);return{inputs:ins,write}}function needle(c,w3,h){const x=w3/2;c.save();c.globalAlpha=1;c.globalCompositeOperation="source-over";c.shadowColor="rgba(0,0,0,.45)";c.shadowBlur=2;c.fillStyle="#f2c46d";c.fillRect(x-1,0,2,h);c.beginPath();c.moveTo(x-5,0);c.lineTo(x+5,0);c.lineTo(x,7);c.fill();c.restore()}var wrap=d=>((d+180)%360+360)%360-180;function createCompass(src){const cv=el("canvas");cv.id="compass";cv.tabIndex=0;cv.setAttribute("role","slider");cv.setAttribute("aria-label","compass: arrows turn, S faces the sun, M the moon");cv.setAttribute("aria-valuemin","0");cv.setAttribute("aria-valuemax","360");document.body.append(cv);let hit=[];let glide=0;const draw=()=>{const s=sized(cv);if(!s)return;const{c,w:w3}=s;const hd=src.yaw();const ppd2=w3/180;const fade=x=>clamp((Math.min(x,w3-x)-14)/36,0,1);c.lineCap="round";c.textAlign="center";c.textBaseline="middle";c.strokeStyle="#fff";c.fillStyle="#fff";c.lineWidth=1.4;for(let d=Math.floor((hd-135)/45)*45;d<=hd+135;d+=45){const x=w3/2+(d-hd)*ppd2;const e=fade(x);if(e<=0)continue;const n=(d%360+360)%360;const card=n%90===0;c.font=card?"600 13px system-ui, sans-serif":"11px system-ui, sans-serif";c.globalAlpha=e*(card?1:.75);c.fillText(["N","NE","E","SE","S","SW","W","NW"][n/45]??"",x,s.h/2+1)}c.globalAlpha=1;hit=[];for(const m of src.marks()){const a=m.elevation>=0?1:m.elevation>-18?.35:0;if(!a)continue;const dx=wrap(m.bearing-hd);const x=clamp(w3/2+dx*ppd2,18,w3-18);const y=s.h/2+1;hit.push({x,b:hd+dx});c.globalAlpha=a;c.lineWidth=2.5;c.strokeStyle="#0e1620";c.beginPath();if(m.kind==="sun"){c.fillStyle="#f2c46d";c.arc(x,y,5,0,7);c.stroke();c.fill()}else{const crescent=(grow,fill2)=>{c.beginPath();c.fillStyle=fill2;c.arc(x,y,5.5+grow,0,7);c.arc(x+2.8,y-1.6,4.6-grow,0,7,true);c.fill("evenodd")};crescent(1.3,"#0e1620");crescent(0,"#e4ebf5")}if(Math.abs(dx*ppd2)>w3/2-18){c.shadowBlur=0;c.strokeStyle="#fff";c.lineWidth=1.6;c.beginPath();const k=dx>0?1:-1;c.moveTo(x+k*11,y-4);c.lineTo(x+k*15,y);c.lineTo(x+k*11,y+4);c.stroke()}}c.globalAlpha=1;c.shadowBlur=0;needle(c,w3,s.h)};const update=()=>{const deg=(src.yaw()%360+360)%360;cv.setAttribute("aria-valuenow",String(Math.round(deg)));cv.setAttribute("aria-valuetext",`${Math.round(deg)} degrees, ${["north","northeast","east","southeast","south","southwest","west","northwest"][Math.round(deg/45)%8]}`);draw()};const faceTo=deg=>{cancelAnimationFrame(glide);const from=src.yaw();const by=wrap(deg-from);const t0=performance.now();const go=now2=>{const k=clamp((now2-t0)/400,0,1);src.turn(from+by*(1-(1-k)**3));if(k<1)glide=requestAnimationFrame(go)};glide=requestAnimationFrame(go)};let drag=null;const ppd=()=>cv.clientWidth/180;cv.addEventListener("pointerdown",e=>{cancelAnimationFrame(glide);cv.setPointerCapture(e.pointerId);const now2=performance.now();drag={x:e.clientX,yaw:src.yaw(),t:now2,moved:false,last:e.clientX,at:now2,speed:0}});cv.addEventListener("pointermove",e=>{if(!drag)return;const dx=e.clientX-drag.x;if(Math.abs(dx)>5)drag.moved=true;const now2=performance.now();drag.speed=.7*drag.speed+.3*(-(e.clientX-drag.last)/ppd()/Math.max(1,now2-drag.at));drag.last=e.clientX;drag.at=now2;if(drag.moved)src.turn(drag.yaw-dx/ppd())});cv.addEventListener("pointerup",e=>{const d=drag;drag=null;if(d?.moved){if(performance.now()-d.at>80||Math.abs(d.speed)<.001)return;let speed=d.speed;let t=performance.now();const go=now2=>{const dt=now2-t;t=now2;src.turn(src.yaw()+speed*dt);speed*=Math.exp(-dt/320);if(Math.abs(speed)>.002)glide=requestAnimationFrame(go)};glide=requestAnimationFrame(go);return}if(!d||performance.now()-d.t>400)return;const px=e.clientX-cv.getBoundingClientRect().left;let best=null;for(const m of hit)if(Math.abs(m.x-px)<24&&(!best||Math.abs(m.x-px)<Math.abs(best.x-px)))best=m;if(best)faceTo(best.b)});cv.addEventListener("pointercancel",()=>{drag=null});cv.addEventListener("wheel",e=>{e.preventDefault();src.turn(src.yaw()+(Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY)*.1)},{passive:false});cv.addEventListener("keydown",e=>{const by=e.shiftKey?15:3;const kind=e.key==="s"?"sun":e.key==="m"?"moon":"";if(e.key==="ArrowLeft")src.turn(src.yaw()-by);else if(e.key==="ArrowRight")src.turn(src.yaw()+by);else if(kind){const m=src.marks().find(x=>x.kind===kind);if(m)faceTo(m.bearing)}else return;e.preventDefault();e.stopPropagation()});new ResizeObserver(update).observe(cv);return{update}}var migrateConfig=(function(){const isObj=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);const OLD={noise:{scale:.4},cells:{scale:.3},gullies:{scale:.15},cone:{radius:.45},blur:{radius:.03},sharpen:{radius:.02},round:{radius:.01},detail:{cutoff:.05},regions:{cell:.4},warp:{strength:1},scatter:{spacing:.22}};function migrateUnits(cfg,N){const size=typeof cfg.size==="number"?cfg.size:3,Lw=size/2,p5=x=>+x.toPrecision(5);const each=(v,f3)=>Array.isArray(v)?v.map(x=>typeof x==="number"?p5(f3(x)):x):typeof v==="number"?p5(f3(v)):v;const conv=(st,o,key2,f3)=>{const v=st[key2]??OLD[st.op]?.[key2];if(v!==void 0)o[key2]=each(v,f3)};const mid=v=>Array.isArray(v)?(v[0]+v[1])/2:typeof v==="number"?v:0;const land=list=>Array.isArray(list)?list.map(step):list;function step(st){if(!isObj(st))return st;const o={...st};if(st.with!==void 0)o.with=land(st.with);if(st.lands!==void 0)o.lands=Array.isArray(st.lands)?st.lands.map(land):st.lands;switch(st.op){case"noise":case"cells":conv(st,o,"scale",v=>v/Lw);break;case"gullies":conv(st,o,"scale",v=>v*2);if("angle"in st){o.slope=st.angle;delete o.angle}break;case"thermal":if("angle"in st){o.slope=st.angle;delete o.angle}break;case"cone":{const x=mid(st.x)*2,z=mid(st.z)*2;delete o.x;delete o.z;o.distance=p5(Math.hypot(x,z));o.angle=p5((Math.atan2(z,x)*180/Math.PI+360)%360);conv(st,o,"radius",v=>v*2);break}case"blur":case"sharpen":conv(st,o,"radius",v=>v/Lw);break;case"round":conv(st,o,"radius",v=>v*2);break;case"detail":conv(st,o,"cutoff",v=>v/Lw);break;case"regions":conv(st,o,"cell",v=>v*size*2);break;case"warp":conv(st,o,"strength",v=>v*.08);break;case"island-mask":return{op:"multiply",strength:1,with:[{op:"island",radius:st.radius??.9,falloff:st.falloff??.5}],...st.off?{off:true}:{}};case"scatter":{conv(st,o,"spacing",v=>v/Lw);const area=typeof st.area==="number"?st.area:.8,kid=Array.isArray(o.with)&&isObj(o.with[0])?{...o.with[0]}:null;delete o.area;if(kid&&(kid.op==="cone"||kid.op==="island")){kid.distance=[0,area];kid.angle=[0,360];o.with=[kid,...o.with.slice(1)]}else if(area<1)N.push("scatter: its area has no place on this land, so it is dropped");break}}return o}const out={...cfg,land:land(cfg.land),version:2};if(isObj(cfg.camera)){const c={...cfg.camera},deg=v=>p5(v*180/Math.PI);if(typeof c.yaw==="number")c.yaw=deg(c.yaw);if(typeof c.pitch==="number")c.pitch=deg(c.pitch);if(typeof c.distance==="number")c.distance=p5(c.distance/Lw);out.camera=c}return out}const V2={noise:{scale:.27},cells:{scale:.2},gullies:{scale:.3,depth:.05},cone:{distance:0,radius:.9},island:{distance:0,radius:.8},blur:{radius:.02},sharpen:{radius:.013},round:{radius:.02},detail:{cutoff:.033},regions:{cell:.8},warp:{strength:.08},scatter:{spacing:.15},carve:{depth:.3}};const LEN3={noise:["scale"],cells:["scale"],gullies:["scale"],cone:["distance","radius"],island:["distance","radius"],blur:["radius"],sharpen:["radius"],round:["radius"],detail:["cutoff"],regions:["cell"],warp:["strength"],scatter:["spacing"]};function toV3(cfg,N){if(cfg.version===void 0)cfg=migrateUnits(cfg,[]);const size=(typeof cfg.size==="number"?cfg.size:3)*1e3,height=(typeof cfg.height==="number"?cfg.height:1)*1e3,Lm=size/2,p4=x=>+x.toPrecision(4);const each=(v,f3)=>Array.isArray(v)?v.map(x=>typeof x==="number"?p4(f3(x)):x):typeof v==="number"?p4(f3(v)):v;const land=(list,kid)=>Array.isArray(list)?list.map((x,i)=>step(x,kid&&i===0)):list;function step(st,kid){if(!isObj(st))return st;const o={...st};if(st.with!==void 0)o.with=land(st.with,st.op==="scatter");if(st.lands!==void 0)o.lands=Array.isArray(st.lands)?st.lands.map(land):st.lands;for(const key2 of LEN3[st.op]??[]){const v=st[key2]??(kid&&key2==="distance"?void 0:V2[st.op]?.[key2]);if(v!==void 0)o[key2]=each(v,x=>x*Lm)}for(const key2 of st.op==="gullies"||st.op==="carve"?["depth"]:[]){const v=st[key2]??V2[st.op][key2];o[key2]=each(v,x=>x*.18*height)}return o}const out={...cfg,land:land(cfg.land),version:3,size,height};if(isObj(cfg.camera)&&typeof cfg.camera.distance==="number")out.camera={...cfg.camera,distance:p4(cfg.camera.distance*Lm)};return out}function toV4(cfg){const H=typeof cfg.height==="number"?cfg.height:2200,U=.18*H,p4=x=>+x.toPrecision(4);const hv=(v,k)=>Array.isArray(v)?v.map(x=>p4(x*k)):typeof v==="number"?p4(v*k):v;const land=(list,ctx)=>Array.isArray(list)?list.map(st=>step(st,ctx)):list;function step(st,ctx){if(!isObj(st))return st;const o={...st};if(st.with!==void 0)o.with=land(st.with,st.op==="multiply"||st.op==="mask"?"factor":"metres");if(st.lands!==void 0)o.lands=Array.isArray(st.lands)?st.lands.map(l=>land(l,"metres")):st.lands;switch(st.op){case"noise":o.height=ctx==="factor"?1:p4(.4*U);break;case"cells":o.height=ctx==="factor"?1:p4(U);break;case"island":o.height=ctx==="factor"?1:p4(U);break;case"cone":o.height=hv(st.height??1,U);break;case"flat":o.level=hv(st.level??0,U);break;case"curve":o.height=p4(U);break;case"terraces":o.height=p4(U/(st.steps??6));delete o.steps;break;case"replace":o.threshold=(st.by??"slope")==="height"?p4((st.threshold??.45)*U):p4((st.threshold??.45)*60);break;case"carve":o.depth=p4((st.depth??.3*.18*2200)/U);break}return o}const first=Array.isArray(cfg.land)&&isObj(cfg.land[0])?cfg.land[0].op:"",sea=typeof cfg.sea==="number"?cfg.sea:.3;const out={...cfg,version:4,land:land(cfg.land,"metres"),sea:p4(first==="noise"?(sea-.5)*U:sea*U)};delete out.height;if(isObj(cfg.camera)){const c=cfg.camera;out.camera=c.mode==="orbit"?{mode:"orbit",yaw:c.yaw,pitch:c.pitch,...c.distance!==void 0?{range:c.distance}:{}}:{mode:"walk",distance:0,angle:0,yaw:c.yaw,pitch:c.pitch};for(const k of Object.keys(out.camera))if(out.camera[k]===void 0)delete out.camera[k]}return out}function toV5(cfg){const land=list=>Array.isArray(list)?list.map(step):list;function step(st){if(!isObj(st))return st;const o={...st};if(st.with!==void 0)o.with=land(st.with);if(st.lands!==void 0)o.lands=Array.isArray(st.lands)?st.lands.map(land):st.lands;if(st.op==="replace"){const by=st.by??"slope",thr=st.threshold??(by==="slope"?27:8e3);delete o.by;delete o.threshold;if(by==="slope"){o.slope=thr;o.height=8e3}else{o.slope=90;o.height=thr}}return o}const out={...cfg,version:5,land:land(cfg.land)};delete out.size;return out}function toV6(cfg){const out={...cfg,version:6};const sky=isObj(cfg.sky)?{...cfg.sky}:cfg.sky;if(isObj(sky)&&"time"in sky){out.camera={...isObj(cfg.camera)?cfg.camera:{mode:"walk"},time:sky.time};delete sky.time;out.sky=sky}return out}function migrateConfig2(cfg,N){if(!isObj(cfg))return cfg;const v=cfg.version;const out=toV6(v===5?cfg:toV5(v===4?cfg:toV4(v===3?cfg:toV3(cfg,[]))));N.push("this config was in an earlier version; converted to version 6 (every height in metres, sea a level in metres, a walk camera placed by distance and angle, the orbit camera's distance now range, no size: the land is built to a fixed radius, replace takes a slope and a height, the time of day in the camera)");return out}return migrateConfig2})();var RAD=Math.PI/180;var DAY_MS=864e5;var J1970=2440588;var J2000=2451545;var OBLIQUITY=23.4397*RAD;function daysSinceJ2000(date){return date.getTime()/DAY_MS-.5+J1970-J2000}function deltaT(date){const y=Math.min(Math.max(date.getUTCFullYear(),1950),2050);return y<2e3?29+(y-1950)*.68:64+(y-2e3)*.2}function centuriesTT(date){return(daysSinceJ2000(date)+deltaT(date)/86400)/36525}var norm360=x=>(x%360+360)%360;var LR_TERMS=[[0,0,1,0,6288774,-20905355],[2,0,-1,0,1274027,-3699111],[2,0,0,0,658314,-2955968],[0,0,2,0,213618,-569925],[0,1,0,0,-185116,48888],[0,0,0,2,-114332,-3149],[2,0,-2,0,58793,246158],[2,-1,-1,0,57066,-152138],[2,0,1,0,53322,-170733],[2,-1,0,0,45758,-204586],[0,1,-1,0,-40923,-129620],[1,0,0,0,-34720,108743],[0,1,1,0,-30383,104755],[2,0,0,-2,15327,10321],[0,0,1,2,-12528,0],[0,0,1,-2,10980,79661],[4,0,-1,0,10675,-34782],[0,0,3,0,10034,-23210],[4,0,-2,0,8548,-21636],[2,1,-1,0,-7888,24208],[2,1,0,0,-6766,30824],[1,0,-1,0,-5163,-8379],[1,1,0,0,4987,-16675],[2,-1,1,0,4036,-12831],[2,0,2,0,3994,-10445],[4,0,0,0,3861,-11650],[2,0,-3,0,3665,14403],[0,1,-2,0,-2689,-7003],[2,0,-1,2,-2602,0],[2,-1,-2,0,2390,10056],[1,0,1,0,-2348,6322],[2,-2,0,0,2236,-9884],[0,1,2,0,-2120,5751],[0,2,0,0,-2069,0],[2,-2,-1,0,2048,-4950],[2,0,1,-2,-1773,4130],[2,0,0,2,-1595,0],[4,-1,-1,0,1215,-3958],[0,0,2,2,-1110,0],[3,0,-1,0,-892,3258],[2,1,1,0,-810,2616],[4,-1,-2,0,759,-1897],[0,2,-1,0,-713,-2117],[2,2,-1,0,-700,2354],[2,1,-2,0,691,0],[2,-1,0,-2,596,0],[4,0,1,0,549,-1423],[0,0,4,0,537,-1117],[4,-1,0,0,520,-1571],[1,0,-2,0,-487,-1739],[2,0,-1,-2,0,8752]];var B_TERMS=[[0,0,0,1,5128122],[0,0,1,1,280602],[0,0,1,-1,277693],[2,0,0,-1,173237],[2,0,-1,1,55413],[2,0,-1,-1,46271],[2,0,0,1,32573],[0,0,2,1,17198],[2,0,1,-1,9266],[0,0,2,-1,8822],[2,-1,0,-1,8216],[2,0,-2,-1,4324],[2,0,1,1,4200],[2,1,0,-1,-3359],[2,-1,-1,1,2463],[2,-1,0,1,2211],[2,-1,-1,-1,2065],[0,1,-1,-1,-1870],[4,0,-1,-1,1828],[0,1,0,1,-1794],[0,0,0,3,-1749],[0,1,-1,1,-1565],[1,0,0,1,-1491],[0,1,1,1,-1475],[0,1,1,-1,-1410],[0,1,0,-1,-1344],[1,0,0,-1,-1335],[0,0,3,1,1107],[4,0,0,-1,1021],[4,0,-1,1,833]];function lunarEcliptic(date){const T=centuriesTT(date);const T2=T*T,T3=T2*T,T4=T3*T;const Lp=RAD*norm360(218.3164477+481267.88123421*T-.0015786*T2+T3/538841-T4/65194e3);const D=RAD*norm360(297.8501921+445267.1114034*T-.0018819*T2+T3/545868-T4/113065e3);const M=RAD*norm360(357.5291092+35999.0502909*T-1536e-7*T2+T3/2449e4);const Mp=RAD*norm360(134.9633964+477198.8675055*T+.0087414*T2+T3/69699-T4/14712e3);const F=RAD*norm360(93.272095+483202.0175233*T-.0036539*T2-T3/3526e3+T4/86331e4);const A1=RAD*norm360(119.75+131.849*T);const A2=RAD*norm360(53.09+479264.29*T);const A3=RAD*norm360(313.45+481266.484*T);const E=1-.002516*T-74e-7*T2;const eFactor=m=>m===0?1:Math.abs(m)===1?E:E*E;let sl=0,sr=0,sb=0;for(const[d,m,mp,f22,l,r2]of LR_TERMS){const arg=d*D+m*M+mp*Mp+f22*F;const e=eFactor(m);sl+=l*e*Math.sin(arg);sr+=r2*e*Math.cos(arg)}for(const[d,m,mp,f22,b]of B_TERMS){sb+=b*eFactor(m)*Math.sin(d*D+m*M+mp*Mp+f22*F)}sl+=3958*Math.sin(A1)+1962*Math.sin(Lp-F)+318*Math.sin(A2);sb+=-2235*Math.sin(Lp)+382*Math.sin(A3)+175*Math.sin(A1-F)+175*Math.sin(A1+F)+127*Math.sin(Lp-Mp)-115*Math.sin(Lp+Mp);return{longitude:RAD*norm360(Lp/RAD+sl/1e6),latitude:RAD*(sb/1e6),distance:385000.56+sr/1e3}}function solarEcliptic(date){const T=centuriesTT(date);const L0=280.46646+36000.76983*T+3032e-7*T*T;const M=RAD*norm360(357.52911+35999.05029*T-1537e-7*T*T);const C2=(1.914602-.004817*T-14e-6*T*T)*Math.sin(M)+(.019993-101e-6*T)*Math.sin(2*M)+289e-6*Math.sin(3*M);const e=.016708634-42037e-9*T;const R=1.000001018*(1-e*e)/(1+e*Math.cos(M+RAD*C2));return{longitude:RAD*norm360(L0+C2-.005691611/R),distance:R}}function obliquityOfDate(date){return RAD*(23.4392911-.0130042*centuriesTT(date))}function lunarEclipse(date){const moon=lunarEcliptic(date);const sun=solarEcliptic(date);const cosSigma=Math.cos(moon.latitude)*Math.cos(moon.longitude-sun.longitude-Math.PI);const sigma=Math.acos(Math.min(Math.max(cosSigma,-1),1))/RAD;const parallax=Math.asin(6378.14/moon.distance)/RAD;const sunRadius=.266563/sun.distance;const sunParallax=.00244/sun.distance;const moonRadius=.272481*parallax;const umbraR=1.02*(.99834*parallax-sunRadius+sunParallax);const penumbraR=1.02*(.99834*parallax+sunRadius+sunParallax);return{umbra:discCovered(moonRadius,umbraR,sigma),penumbra:discCovered(moonRadius,penumbraR,sigma),magnitude:(umbraR+moonRadius-sigma)/(2*moonRadius)}}function discCovered(r2,R,d){if(d>=r2+R)return 0;if(d<=R-r2)return 1;if(d<=r2-R)return R*R/(r2*r2);const acos=x=>Math.acos(Math.min(Math.max(x,-1),1));const a=acos((d*d+r2*r2-R*R)/(2*d*r2));const b=acos((d*d+R*R-r2*r2)/(2*d*R));const lens=r2*r2*a+R*R*b-.5*Math.sqrt(Math.max((-d+r2+R)*(d+r2-R)*(d-r2+R)*(d+r2+R),0));return Math.min(Math.max(lens/(Math.PI*r2*r2),0),1)}var RAD2=Math.PI/180;var DAY=864e5;var DEFAULT_DATE="2026-03-21";function dayNumber(iso){const m=/^([+-]?\d{4,6})-(\d{2})-(\d{2})$/.exec(iso);if(!m)return null;const d=new Date(0);d.setUTCFullYear(Number(m[1]),Number(m[2])-1,Number(m[3]));const n=d.getTime()/DAY;return Number.isFinite(n)?Math.round(n):null}function isoOf(day){const d=new Date(Math.round(day)*DAY);const y=d.getUTCFullYear();const yy=y>=0&&y<=9999?String(y).padStart(4,"0"):`${y<0?"-":"+"}${String(Math.abs(y)).padStart(6,"0")}`;return`${yy}-${String(d.getUTCMonth()+1).padStart(2,"0")}-${String(d.getUTCDate()).padStart(2,"0")}`}var sane=(date,lat)=>({date:typeof date==="string"&&dayNumber(date)!==null?date:DEFAULT_DATE,lat:Math.min(90,Math.max(-90,Number.isFinite(Number(lat))?Number(lat):40))});function horizonRows(lst,lat){const c=Math.cos(lst);const s=Math.sin(lst);const cp=Math.cos(lat);const sp=Math.sin(lat);return[-s,c,0,cp*c,cp*s,sp,-sp*c,-sp*s,cp]}function precession(t){const AS=RAD2/3600;const zeta=(2306.2181*t+.30188*t*t+.017998*t**3)*AS;const z=(2306.2181*t+1.09468*t*t+.018203*t**3)*AS;const th=(2004.3109*t-.42665*t*t-.041833*t**3)*AS;const[cz,sz,cZ,sZ,ct,st]=[Math.cos(zeta),Math.sin(zeta),Math.cos(z),Math.sin(z),Math.cos(th),Math.sin(th)];return[cz*ct*cZ-sz*sZ,-sz*ct*cZ-cz*sZ,-st*cZ,cz*ct*sZ+sz*cZ,-sz*ct*sZ+cz*cZ,-st*sZ,cz*st,-sz*st,ct]}var mul=(a,b)=>[0,1,2].flatMap(i=>[0,1,2].map(j=>(a[3*i]??0)*(b[j]??0)+(a[3*i+1]??0)*(b[3+j]??0)+(a[3*i+2]??0)*(b[6+j]??0)));function heaven(date,hours,lat){const day=dayNumber(date)??dayNumber(DEFAULT_DATE);const when2=new Date((day+hours/24)*DAY);const d=day+hours/24-10957.5;const T=d/36525;const lst=(280.46061837+360.98564736629*d+387933e-9*T*T)*RAD2;const H=horizonRows(lst,lat*RAD2);const eps=obliquityOfDate(when2);const place=(ra,dec)=>{const v=[Math.cos(dec)*Math.cos(ra),Math.cos(dec)*Math.sin(ra),Math.sin(dec)];const row2=i=>(H[3*i]??0)*(v[0]??0)+(H[3*i+1]??0)*(v[1]??0)+(H[3*i+2]??0)*(v[2]??0);return{elevation:Math.asin(Math.min(1,Math.max(-1,row2(1)))),bearing:(Math.atan2(row2(0),row2(2))/RAD2+360)%360,v:[row2(0),row2(1),row2(2)]}};const sl=solarEcliptic(when2).longitude;const sun=place(Math.atan2(Math.cos(eps)*Math.sin(sl),Math.cos(sl)),Math.asin(Math.sin(eps)*Math.sin(sl)));const{longitude:ml,latitude:mb}=lunarEcliptic(when2);const moon=place(Math.atan2(Math.sin(ml)*Math.cos(eps)-Math.tan(mb)*Math.sin(eps),Math.cos(ml)),Math.asin(Math.sin(mb)*Math.cos(eps)+Math.cos(mb)*Math.sin(eps)*Math.sin(ml)));const cosE=sun.v[0]*moon.v[0]+sun.v[1]*moon.v[1]+sun.v[2]*moon.v[2];return{sun,moon:{elevation:moon.elevation,bearing:moon.bearing,phase:(1-cosE)/2,age:((ml-sl)/(2*Math.PI)%1+1)%1,eclipse:lunarEclipse(when2).umbra},stars:mul(H,precession(T))}}function seeded(land,seed){if(!seed||!Array.isArray(land))return land;const step=st=>({...st,seed:(st.seed??0)+seed,...st.with?{with:st.with.map(step)}:{},...st.lands?{lands:st.lands.map(l=>l.map(step))}:{}});return land.map(step)}var WIDEST=70;var widestFov=aspect=>aspect<=1?WIDEST:2*Math.atan(Math.tan(WIDEST*Math.PI/360)/aspect)*180/Math.PI;function toConfig(raw){const notes=[];const c=raw.version===void 0||raw.version<6?migrateConfig(raw,notes):raw;const cam=c.camera??{};return{config:{land:c.land,sea:c.sea??0,place:cam.place??{distance:cam.distance??0,angle:cam.angle??0},sky:c.sky,time:cam.time??17.5,seed:Math.max(0,Math.floor(Number(c.seed??0))||0),...sane(cam.date,cam.lat),journey:Math.min(100,Math.max(0,Number.isFinite(Number(cam.journey))?Number(cam.journey):0))},view:{yaw:cam.yaw??0,pitch:cam.pitch??0,...cam.fov===void 0?{}:{fov:cam.fov}},notes}}var bar=null;var timer=0;function say(text,actions=[],ms=0){if(typeof document==="undefined"||!document.body)return;if(!bar){bar=el("div","glass");bar.id="message";bar.setAttribute("role","status");document.body.append(bar)}clearTimeout(timer);bar.replaceChildren(el("span","words",text));for(const[word,run]of actions){const b=el("button","btn",word);b.type="button";b.onclick=run;bar.append(b)}bar.hidden=false;if(ms)timer=window.setTimeout(clear,ms)}function clear(){clearTimeout(timer);if(bar)bar.hidden=true}var now=null;var WARN='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/></svg>';function toast(text){if(now){now.n++;now.tx.textContent=text;now.more.textContent=`+${now.n-1}`;now.more.title=`${now.n-1} more: see Messages`;return}const box=el("div","toast");box.setAttribute("role","alert");const icon=el("span","warn");icon.innerHTML=WARN;const tx=el("span","tx",text);const more=el("span","more");const x=el("button","ico","\xD7");x.type="button";x.setAttribute("aria-label","dismiss");x.onclick=()=>{box.remove();now=null};box.append(icon,tx,more,x);document.body.append(box);now={box,tx,more,n:1}}var KEY="terrain2-log";var MAX=100;var BYTES=65536;var log=[];var previous=[];try{previous=JSON.parse(localStorage.getItem(KEY)??"[]")}catch(e){const now2=Date.now();log.push({t:now2,last:now2,n:1,lv:"note",msg:`the last session's messages could not be read: ${e}`})}var problems=[];var listeners=[];var onProblem=f3=>{listeners.push(f3)};function record(lv,text,count=true){const msg=text.slice(0,300);const now2=Date.now();const same2=log.find(e=>e.lv===lv&&e.msg===msg);if(same2){if(!count)return false;same2.n++;same2.last=now2;log.splice(log.indexOf(same2),1);log.push(same2)}else log.push({t:now2,last:now2,n:1,lv,msg});let bytes=JSON.stringify(log).length;while(log.length>MAX||bytes>BYTES){const i=Math.max(0,log.findIndex(e=>e.lv==="note"));bytes-=JSON.stringify(log[i]).length;log.splice(i,1)}save();for(const f3 of listeners)f3();return!same2}var unsaved=false;function save(){try{localStorage.setItem(KEY,JSON.stringify(log))}catch(e){if(unsaved)return;unsaved=true;const now2=Date.now();log.push({t:now2,last:now2,n:1,lv:"note",msg:`messages cannot be kept on this device past a reload: ${e}`})}}save();function problem(text,fatal=false){if(!problems.includes(text))problems.push(text);if(!record("err",text))return;if(fatal)say(text,[["Reload",()=>location.reload()]]);else toast(text)}var note=text=>{record("note",text,false)};var limits=[];var limit=text=>{if(!limits.includes(text))limits.push(text);note(text)};var two=n=>String(n).padStart(2,"0");var stamp=ms=>{const d=new Date(ms);const h=d.getHours();return`${d.toLocaleString("en-US",{month:"short"})} ${d.getDate()} ${h%12||12}:${two(d.getMinutes())}${h<12?"am":"pm"}`};var span=e=>{const a=stamp(e.t);if(e.n<2)return a;const b=stamp(e.last);const[am,ad]=a.split(" ");const[bm,bd,bt]=b.split(" ");return am===bm&&ad===bd?`${a}\u2013${bt}`:`${a} \u2013 ${b}`};var line=e=>`${span(e)} ${e.lv==="err"?"error":"note"}: ${e.msg}${e.n>1?` \xD7${e.n}`:""}`;addEventListener("error",e=>problem(`${e.message.replace(/^Uncaught (Error: )?/,"")} (${(e.filename??"").split("/").pop()}:${e.lineno})`));addEventListener("unhandledrejection",e=>problem(e.reason instanceof Error?e.reason.message:String(e.reason)));function complete(gl,name){const s=gl.checkFramebufferStatus(gl.FRAMEBUFFER);if(s!==gl.FRAMEBUFFER_COMPLETE)problem(`framebuffer ${name} incomplete (0x${s.toString(16)})`)}var inConsole=false;for(const k of["error","warn"]){const was=console[k].bind(console);console[k]=(...a)=>{was(...a);if(inConsole)return;inConsole=true;try{const text=a.map(x=>x instanceof Error?x.message:String(x)).join(" ");if(k==="error")problem(`console: ${text}`);else note(`console warning: ${text}`)}finally{inConsole=false}}}addEventListener("error",e=>{const t=e.target;if(t instanceof Element)problem(`could not load <${t.localName}> ${t.getAttribute("src")??t.getAttribute("href")??""}`)},true);try{new PerformanceObserver(list=>{for(const e of list.getEntries())if(e.duration>100)note(`a task blocked the page for over 100 ms (first seen: ${Math.round(e.duration)} ms)`)}).observe({entryTypes:["longtask"]})}catch(e){note(`long tasks cannot be watched in this browser: ${e}`)}function bad(v,what){const at3=(x,path,depth)=>{if(typeof x==="number")return Number.isFinite(x)?null:`${path} is ${x}`;if(x&&typeof x==="object"&&depth<5)for(const[k,y]of Object.entries(x)){const r3=at3(y,`${path}.${k}`,depth+1);if(r3)return r3}return null};const r2=at3(v,what,0);if(r2)problem(`${r2}: not used`);return r2!==null}var TIERS=[{dpr:1.5,sky:.55,fall:1,rays:true},{dpr:1.25,sky:.45,fall:.5,rays:false},{dpr:1,sky:.35,fall:.25,rays:false}];var BUDGET_MS=1e3/60;var DROP_MS=1e3;var RISE_MS=5e3;var RISE_UNDER=.6;var SLACK=1.15;var KEY2="terrain2.tier";var stored=()=>{try{const s=localStorage.getItem(KEY2);const v=Number(s);return s!==null&&v>=0&&v<TIERS.length?v:null}catch(e){note(`the saved quality tier could not be read: ${e}`);return null}};function createGovernor(gl,touch4,change){const timer2=gl.getExtension("EXT_disjoint_timer_query_webgl2");let tier=stored()??(touch4?1:0);let ceiling=0;let pinned=false;let held=0;let samples=[];let lastChange=-1e9;let lastRise=-1e9;let prev=-1e9;let open=null;const waiting=[];const set=(t,now2)=>{tier=Math.max(0,Math.min(TIERS.length-1,t));samples=[];lastChange=now2;try{localStorage.setItem(KEY2,String(tier))}catch(e){note(`the quality tier could not be saved: ${e}`)}change()};const median=a=>[...a].sort((x,y)=>x-y)[a.length>>1];const push=(now2,ms)=>{samples.push([now2,ms]);while(samples.length&&samples[0][0]<now2-RISE_MS)samples.shift();if(pinned||held||now2-lastChange<DROP_MS)return;const within=span2=>samples.filter(s=>s[0]>now2-span2).map(s=>s[1]);const budget=BUDGET_MS*(timer2?1:SLACK);const d=within(DROP_MS);if(d.length>=8&&median(d)>budget&&tier<TIERS.length-1){if(now2-lastRise<3e4)ceiling=Math.max(ceiling,tier+1);set(tier+1,now2);return}const r2=within(RISE_MS);if(now2-lastChange>=(timer2?RISE_MS:6e4)&&r2.length>=(timer2?20:120)){if(median(r2)<BUDGET_MS*RISE_UNDER&&tier>ceiling){lastRise=now2;set(tier-1,now2)}}};return{get tier(){return tier},get knobs(){return TIERS[tier]},get pinned(){return pinned},get timer(){return!!timer2},pin(t){pinned=t!==null;if(t!==null)set(t,performance.now());else samples=[]},hold(down2){held=Math.max(0,held+(down2?1:-1));if(!held)samples=[]},begin(){if(timer2&&!open&&waiting.length<8){open=gl.createQuery();gl.beginQuery(timer2.TIME_ELAPSED_EXT,open)}},end(now2){if(timer2&&open){gl.endQuery(timer2.TIME_ELAPSED_EXT);waiting.push(open);open=null}else if(!timer2){if(now2-prev<50)push(now2,now2-prev);prev=now2}while(waiting.length&&gl.getQueryParameter(waiting[0],gl.QUERY_RESULT_AVAILABLE)){const q=waiting.shift();const bad2=timer2?gl.getParameter(timer2.GPU_DISJOINT_EXT):false;if(!bad2)push(now2,gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6);gl.deleteQuery(q)}}}}var names=new WeakMap;function program(gl,vs,fs,name,feedback){const b=build(gl,vs,fs,name,feedback);if(!linked(gl,b,true))throw new Error(`${name}: ${b.error}`);return b.prog}function build(gl,vs,fs,name,feedback){const sh=(type,src)=>{const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);return s};const prog=gl.createProgram();names.set(prog,name);const b={prog,vs:sh(gl.VERTEX_SHADER,vs),fs:sh(gl.FRAGMENT_SHADER,fs),name,error:"",state:"building"};gl.attachShader(b.prog,b.vs);gl.attachShader(b.prog,b.fs);if(feedback)gl.transformFeedbackVaryings(b.prog,feedback,gl.INTERLEAVED_ATTRIBS);gl.linkProgram(b.prog);return b}function linked(gl,b,wait=false){if(b.state!=="building")return b.state==="linked";const par=gl.getExtension("KHR_parallel_shader_compile");if(!wait&&par&&!gl.getProgramParameter(b.prog,par.COMPLETION_STATUS_KHR))return null;const line2=log2=>(log2??"").split("\n")[0];if(gl.getProgramParameter(b.prog,gl.LINK_STATUS)){b.state="linked"}else{b.state="failed";const bad2=!gl.getShaderParameter(b.vs,gl.COMPILE_STATUS)?`shader: ${line2(gl.getShaderInfoLog(b.vs))}`:!gl.getShaderParameter(b.fs,gl.COMPILE_STATUS)?`shader: ${line2(gl.getShaderInfoLog(b.fs))}`:`program: ${line2(gl.getProgramInfoLog(b.prog))}`;b.error=`${b.name} ${bad2}`;problem(b.error)}gl.deleteShader(b.vs);gl.deleteShader(b.fs);return b.state==="linked"}function locations(gl,p){const m=new Map;let src=null;const mentions=n=>{src??=(gl.getAttachedShaders(p)??[]).map(s=>gl.getShaderSource(s)??"").join("\n");return new RegExp(`\\b${n.replace(/\[.*$/,"").replace(/[.$]/g,"\\$&")}\\b`).test(src)};return(n,...or)=>{const key2=or.length?[n,...or].join("|"):n;if(!m.has(key2)){let at3=null;for(const x of[n,...or])at3??=gl.getUniformLocation(p,x);m.set(key2,at3);if(!at3&&![n,...or].some(mentions))problem(`program ${names.get(p)??"?"}: no uniform ${n} in its source (a misspelt name: it sets nothing)`)}return m.get(key2)??null}}var cells_default="// cells.glsl: our own, from Worley's cellular noise (1996) and Quilez's smooth Voronoi article. One feature point per lattice cell, moved by `jitter`.\n// Uniforms uV (the op's order): mode (0 F1, 1 F2-F1, 2 smooth), scale (cell size, in L: the land's radius; the grid is land-centred), jitter (0 a plain grid .. 1 free), sharpness (0..1). uSeed shifts the points.\n// F1 (distance to the nearest point) makes basins ringed by ridges; F2-F1 is 0 on the border between two cells, so its inverse gives sharp ridgelines\n// with a little height per cell; smooth blends each cell's own random height with weights exp(-k d^2), which gives flat plateaus and soft cliffs.\nvec2 chash2(vec2 c, float seed) {\n  uvec2 q = uvec2(ivec2(c) + 4096) * uvec2(1597334677u, 3812015801u) ^ uvec2(uint(seed * 7.0 + 3.0) * 2654435761u, 374761393u);\n  q = (q.x ^ q.y) * uvec2(1103515245u, 134775813u) ^ q.yx;\n  q = (q ^ (q >> 15)) * uvec2(2246822519u, 3266489917u);\n  q ^= q >> 13;\n  return vec2(q) / 4294967296.0;\n}\nvoid mainImage(out vec4 fragColor, in vec2 fragCoord) {\n  float mode = uV[0], scale = uV[1], jit = uV[2], sharp = uV[3];\n  vec2 p = (fragCoord / iResolution.xy / uSize - 0.5 + 0.5 * uOff) * 2.0 / scale + vec2(uSeed * 13.7, uSeed * 5.3);\n  vec2 ip = floor(p), f = p - ip;\n  float f1 = 8.0, f2 = 8.0, hc = 0.0, num = 0.0, den = 0.0;\n  float k = mix(6.0, 80.0, sharp);\n  for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {\n    vec2 g = vec2(float(i), float(j)), h = chash2(ip + g, uSeed);\n    vec2 o = g + 0.5 + jit * (h - 0.5);\n    float d = length(o - f), cellH = chash2(ip + g + 91.0, uSeed + 3.0).x;\n    if (d < f1) { f2 = f1; f1 = d; hc = cellH; } else if (d < f2) f2 = d;\n    float w = exp(-k * d * d);\n    num += w * cellH; den += w;\n  }\n  float r;\n  if (mode < 0.5) r = pow(clamp(f1 / 0.8, 0.0, 1.5), mix(2.2, 0.6, sharp));\n  else if (mode < 1.5) { float w = mix(0.5, 0.06, sharp); r = pow(1.0 - clamp((f2 - f1) / w, 0.0, 1.0), 1.0 + sharp) + 0.3 * hc; }\n  else if (mode < 2.5) r = num / max(den, 1e-6);\n  else r = max(1.0 - f1 / 0.75, 0.0) * (0.3 + 0.7 * hc); // peak: one cone per cell, a random height each\n  fragColor = vec4(r * uV[5], 0.0, 0.0, 1.0); // metres: uV[5] is height\n}\n";var cone_default="// cone.glsl: our own. A cone of land: `height` (m) at its centre, falling straight to 0 at `radius`. The centre is `distance` from the middle of the land (0..1, in L, the land's radius) at `angle`\n// (degrees, 0 along +x, increasing toward +z); radius is in L. Uniforms uV: distance, angle, radius, height.\nvoid mainImage(out vec4 fragColor, in vec2 fragCoord) {\n  vec2 p = (fragCoord / iResolution.xy / uSize - 0.5) * 2.0 + uOff, c = uV[0] * vec2(cos(radians(uV[1])), sin(radians(uV[1])));\n  fragColor = vec4(max(1.0 - length(p - c) / uV[2], 0.0) * uV[3], 0.0, 0.0, 1.0);\n}\n";var flat_default="// flat.glsl: our own. A plain level land. Uniforms uV: level.\nvoid mainImage(out vec4 fragColor, in vec2 fragCoord) { fragColor = vec4(uV[0], 0.0, 0.0, 1.0); }\n";var island_default="// island.glsl: our own. A round plateau that falls smoothly to 0 toward its edge. Put like a cone: `distance` (in L) from the middle at `angle` (degrees); radius is where it reaches 0\n// (in L); falloff is how much of that radius the fall takes. Uniforms uV: distance, angle, radius, falloff, height (m).\nvoid mainImage(out vec4 fragColor, in vec2 fragCoord) {\n  vec2 p = (fragCoord / iResolution.xy / uSize - 0.5) * 2.0 + uOff, c = uV[0] * vec2(cos(radians(uV[1])), sin(radians(uV[1])));\n  fragColor = vec4(1.0 - smoothstep(uV[2] * (1.0 - uV[3]), uV[2], length(p - c)) * uV[4], 0.0, 0.0, 1.0);\n}\n";var P=(n,label,def,min,max,step,polar)=>({n,label,def,min,max,step,...polar?{polar}:{}});var DISTANCE=P("distance","distance (from the middle, in L)",0,0,1,.01,"ring");var ANGLE=P("angle","angle (degrees, 0 along +x, toward +z)",0,0,360,1,"sector");var SEL=(n,label,def,options)=>({n,label,def,options});var OPS={noise:{group:"source",name:"noise",src:"noise",seeded:true,by:"ours",link:"",help:"Height noise, in metres: height is the amplitude of the first octave. Value or gradient lattice; roughness is each octave's height; ridge sharpens crests; damping calms steep slopes (Elevated); warp bends the domain; peaks put the detail on the high ground.",params:[SEL("type","type","gradient",["value","gradient"]),P("scale","scale (feature size, in L)",.27,.03,3,.005),P("octaves","octaves",5,1,10,1),P("gain","roughness",.5,.05,.9,.01),P("ridge","ridge",0,0,1,.01),P("damping","slope damping",0,0,4,.1),P("warp","warp",0,0,1,.01),P("peaks","peaks",0,0,1,.01),P("height","height (m)",250,1,4e3,1)]},cone:{group:"source",name:"cone",src:"cone",by:"ours",link:"",help:"One cone of land, put by its distance from the middle and its angle; the radius is in metres.",params:[DISTANCE,ANGLE,P("radius","radius (in L)",.9,.1,2,.01),P("height","height (m)",400,1,6e3,1)]},flat:{group:"source",name:"flat",src:"flat",by:"ours",link:"",help:"A plain level land: a start for scatter.",params:[P("level","level (m)",0,-4e3,8e3,1)]},island:{group:"source",name:"island",src:"island",by:"ours",link:"",help:"A round plateau that falls to nothing toward its edge; put by distance and angle like a cone. Multiply a land by an island of height 1 to let it fall into the sea.",params:[DISTANCE,ANGLE,P("radius","radius (in L)",.8,.1,2,.01),P("falloff","falloff",.5,.05,1,.01),P("height","height (m)",1,.01,6e3,.01)]},cells:{group:"source",name:"cells",src:"cells",seeded:true,by:"ours, after Worley and Quilez",link:"https://iquilezles.org/articles/smoothvoronoi/",help:"Cellular land (Worley). Basins ringed by ridges; sharp ridgelines between cells; or flat-topped mesas with soft cliffs.",params:[SEL("mode","mode","F2-F1",["F1","F2-F1","smooth","peak"]),P("scale","cell size (in L)",.2,.05,2.5,.005),P("jitter","irregularity",1,0,1,.01),P("sharpness","sharpness",.5,0,1,.01),P("branching","branching",.5,0,1,.01),P("height","height (m)",200,1,4e3,1)]},gullies:{group:"filter",name:"gullies",own:"gullies",seeded:true,by:"ours",link:"",help:"Gullies cut down the slopes: slope-aligned stripes, finer octaves following the coarser (branching), only on faces steeper than slope.",params:[P("scale","scale (widest gullies, in L)",.3,.06,1,.005),P("octaves","octaves",4,1,8,1),P("gain","roughness",.5,.2,.8,.01),P("depth","depth (m)",20,0,200,1),P("slope","slope (degrees)",0,0,60,1),P("sharpness","sharpness",.5,0,1,.01),P("branching","branching",.5,0,1,.01)]},curve:{group:"filter",name:"curve",own:"curve",by:"ours",link:"",help:"Bend the heights: power lifts or sinks the middle, contrast stretches around it. Both work on heights as a fraction of height (m), the height that stays where it is.",params:[P("power","power",1,.3,3,.05),P("contrast","contrast",1,0,2.5,.05),P("height","height (m)",400,1,4e3,1)]},terraces:{group:"filter",name:"terraces",own:"terraces",by:"ours",link:"",help:"Cut the land into level steps, each height (m) tall; softness rounds the risers.",params:[P("height","step height (m)",60,1,1e3,1),P("softness","softness",.3,0,1,.01)]},blur:{group:"filter",name:"blur",by:"ours",link:"",help:"Smooth the land; radius is in metres.",params:[P("radius","radius (in L)",.02,.002,.4,.001)]},sharpen:{group:"filter",name:"sharpen",by:"ours",link:"",help:"Unsharp mask: add back what a blur of this radius takes away.",params:[P("radius","radius (in L)",.013,.002,.4,.001),P("amount","amount",1,0,4,.05)]},round:{group:"filter",name:"round",by:"ours (morphological opening)",link:"",help:"Round over peaks and crests narrower than a rolling ball; everything else stays exactly as it is.",params:[P("radius","radius (in L)",.02,.004,.1,.001),P("amount","amount",1,0,1,.01)]},blend:{group:"merge",name:"blend",mode:0,by:"ours",link:"",help:"Mix the two lands by weight.",params:[P("weight","weight",.5,0,1,.01)]},detail:{group:"merge",name:"detail",mode:1,by:"ours",link:"",help:"Keep this land's big shapes, add the fine detail of the other land.",params:[P("cutoff","cutoff (size, in L)",.033,.005,.4,.005),P("strength","strength",1,0,3,.05)]},regions:{group:"merge",name:"regions",mode:2,seeded:true,by:"ours",link:"",help:"Use one land in some areas and the other elsewhere, with a soft border.",params:[P("cell","region size (in L)",.8,.1,5,.05),P("balance","balance",.5,0,1,.01),P("softness","edge softness",.05,.005,.3,.005)]},union:{group:"merge",multi:true,name:"union",mode:3,by:"ours",link:"",help:"Join this land with several others: the highest wins (max), the lowest wins (min), or add or average them. Softness rounds the seam of max and min.",params:[SEL("how","how","max",["max","min","sum","mean"]),P("softness","softness",.1,0,.5,.01)]},scatter:{group:"merge",name:"scatter",seeded:true,by:"ours",link:"",defaultWith:[{op:"cone",seed:0,distance:[0,600],angle:[0,360],radius:[300,675],height:[.4,1]}],help:"Place copies of the other land, spread out by spacing (in m) inside the other land's own distance and angle ranges (the whole land if it has none; the same places at any size, a bigger land only adds more); a range of spacing gives each centre its own. Evenness 0 is plain random and gappy, 1 fills as evenly as spacing allows. Any other value of the other land may be a range, so each copy differs.",params:[P("spacing","spacing (in L)",.15,.02,3,.005),P("evenness","evenness",.6,0,1,.01),SEL("how","how","max",["max","sum"]),P("softness","softness",.02,0,.2,.005)]},multiply:{group:"merge",name:"multiply",mode:4,by:"ours",link:"",help:"Scale this land by the other, which counts as a plain factor (as a share of its own declared height (the height its first step gives: a plain factor 0..1, an island of height 1 is a mask): the other's low places pull it down.",params:[P("strength","strength",1,0,1,.01)]},mask:{group:"merge",name:"mask",mode:5,by:"ours",link:"",help:"The other land, as a plain factor (1 m of height is 1), (a share of its own declared height) decides where this land's relief shows; elsewhere it is smoothed flat.",params:[P("strength","strength",1,0,1,.01)]},carve:{group:"merge",name:"carve",mode:7,by:"ours, after G\xE9nevaux et al.",link:"",help:"Cut the other land's shape down into this one (canyons, riverbeds); it only ever lowers the ground. Depth is the share of the other land's height cut away (1 cuts all of it).",params:[P("depth","depth (share of the other land)",.3,0,1,.01)]},replace:{group:"merge",name:"replace",mode:8,by:"ours",link:"",help:"Use the other land where this land is steeper than slope (degrees), or higher than height (metres), with a soft edge. 90 degrees and 8000 m turn a test off.",params:[P("slope","slope (degrees)",27,0,90,1),P("height","height (m)",8e3,-4e3,8e3,1),P("softness","softness",.2,.01,1,.01)]},warp:{group:"merge",name:"warp",mode:6,by:"ours",link:"",help:"The other land's slopes bend this land's ground, like a flow; strength is the shift in metres for a slope of 1.",params:[P("strength","strength (in L)",.08,0,.3,.005)]}};Object.entries(OPS).forEach(([k,d])=>{d.op=k;d.kind=k});var nice=x=>{const e=10**Math.floor(Math.log10(x)),m=x/e;return(m<1.5?1:m<3.5?2:m<7.5?5:10)*e};var LENGTHS={noise:["scale"],cells:["scale"],gullies:["scale"],cone:["distance","radius"],island:["distance","radius"],blur:["radius"],sharpen:["radius"],round:["radius"],detail:["cutoff"],regions:["cell"],warp:["strength"],scatter:["spacing"]};for(const[k,names2]of Object.entries(LENGTHS))for(const q of OPS[k].params)if(names2.includes(q.n)&&!q.m){q.def=+(q.def*750).toPrecision(4);q.min=Math.floor(q.min*500*100)/100;q.max=Math.round(q.max*2500);q.step=Math.max(1,nice(q.step*750));q.label=q.label.replace(/\(in L\)/,"(m)").replace(/, in L\)/,", m)");q.m=true;q.min=Math.min(q.min,q.def);q.max=Math.max(q.max,q.def)}var GROUP_NAMES={source:"Sources",filter:"Filters",merge:"Merges"};var isRange=x=>Array.isArray(x)&&x.length===2;var stepParams=st=>OPS[st.op].params;var landName=list=>list.map(st=>OPS[st.op].name+(st.with?` (${landName(st.with)})`:st.lands?` (${st.lands.map(landName).join(" | ")})`:"")).join(" > ");var noise_default="// noise.glsl: our own. One parameterised height noise for the page's `noise` op. Uniforms (uV, in the op's order): type (0 value, 1 gradient),\n// scale (size of the first feature, in L: the land's radius), octaves, gain (each octave's height relative to the one below: roughness), ridge (0 rounded .. 1 sharp\n// crests: a blend of the plain noise and 1-|noise|, squared), damping (Elevated's slope damping: an octave is divided by 1 + damping * |slope\n// below|^2), warp (domain warp), peaks (Musgrave's detail on peaks: an octave is weighted by the ridge below it). uSeed shifts the hash.\nuint nhash(int ix, int iy, int seed) {\n  uint h = uint(ix) * 374761393u ^ uint(iy) * 668265263u ^ uint(seed + 1) * 1442695041u;\n  h = (h ^ (h >> 13)) * 1274126177u;\n  return h ^ (h >> 16);\n}\nvec2 ngrad(int cx, int cy, int seed) {\n  float a = float(nhash(cx, cy, seed)) / 4294967296.0 * 6.283185307;\n  return vec2(cos(a), sin(a));\n}\nfloat nval(int cx, int cy, int seed) { return float(nhash(cx, cy, seed)) / 4294967296.0 * 2.0 - 1.0; }\n// (value, d/dx, d/dy) of the noise at p; the value runs about -1..1\nvec3 noiseD(vec2 p, int seed, bool grad) {\n  vec2 ip = floor(p), f = p - ip;\n  int ix = int(ip.x), iy = int(ip.y);\n  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);\n  vec2 d = 30.0 * f * f * (f - 1.0) * (f - 1.0);\n  if (!grad) {\n    float a = nval(ix, iy, seed), b = nval(ix + 1, iy, seed), c = nval(ix, iy + 1, seed), e = nval(ix + 1, iy + 1, seed);\n    float k = a - b - c + e;\n    return vec3(a + u.x * (b - a) + u.y * (c - a) + u.x * u.y * k, d.x * ((b - a) + k * u.y), d.y * ((c - a) + k * u.x));\n  }\n  vec2 ga = ngrad(ix, iy, seed), gb = ngrad(ix + 1, iy, seed), gc = ngrad(ix, iy + 1, seed), gd = ngrad(ix + 1, iy + 1, seed);\n  float va = dot(ga, f), vb = dot(gb, f - vec2(1, 0)), vc = dot(gc, f - vec2(0, 1)), vd = dot(gd, f - vec2(1, 1));\n  float k = va - vb - vc + vd;\n  const float S = 1.41;\n  return S * vec3(\n    va + u.x * (vb - va) + u.y * (vc - va) + u.x * u.y * k,\n    ga.x + u.x * (gb.x - ga.x) + u.y * (gc.x - ga.x) + u.x * u.y * (ga.x - gb.x - gc.x + gd.x) + d.x * (u.y * k + vb - va),\n    ga.y + u.x * (gb.y - ga.y) + u.y * (gc.y - ga.y) + u.x * u.y * (ga.y - gb.y - gc.y + gd.y) + d.y * (u.x * k + vc - va));\n}\nvec2 nrot(vec2 p) { return vec2(2.0 * (0.8 * p.x - 0.6 * p.y), 2.0 * (0.6 * p.x + 0.8 * p.y)); }\n\nfloat noiseLand(vec2 uv) {\n  bool grad = uV[0] > 0.5;\n  int oct = int(uV[2]);\n  float scale = uV[1], gain = uV[3], ridge = uV[4], damping = uV[5], warp = uV[6], peaks = uV[7];\n  int sd = int(uSeed) * 10;\n  vec2 p = uv / scale + vec2(uSeed * 17.31, uSeed * 9.17);\n  if (warp > 0.0) p += warp * 1.2 * vec2(noiseD(p * 0.6 + 3.1, 97, true).x, noiseD(p * 0.6 - 5.7, 98, true).x);\n  float sum = 0.0, amp = 1.0, wt = 1.0;\n  vec2 s = vec2(0.0);\n  float perPx = 2.0 * uPix / (iResolution.x * uSize) / scale; // one pixel of this bake, in lattice units of the first octave\n  for (int o = 0; o < 10; o++) {\n    if (o >= oct) break;\n    if (perPx * exp2(float(o)) > 0.5) break; // an octave finer than two pixels is left out (detail by distance, not aliasing)\n    vec3 n = noiseD(p, sd + o, grad);\n    s += n.yz;\n    float r = 1.0 - abs(n.x);\n    r *= r;\n    sum += mix(n.x, r, ridge) * amp * mix(1.0, wt, peaks) / (1.0 + damping * dot(s, s));\n    wt = clamp(r * 2.0, 0.0, 1.0);\n    amp *= gain;\n    p = nrot(p);\n  }\n  return sum;\n}\nvoid mainImage(out vec4 fragColor, in vec2 fragCoord) {\n  fragColor = vec4(noiseLand((fragCoord / iResolution.xy / uSize - 0.5) * 2.0 + uOff) * uV[8], 0.0, 0.0, 1.0); // metres: uV[8] is the first octave's height; // land-centred, in L\n}\n";var SCATTER_CAP=2e3;var VARIANTS=8;var COPY_W=2048;var rngOf=seed=>{let a=seed*2654435761+12345>>>0;return()=>{a=a+1831565813>>>0;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296}};var pair=(v,dflt)=>isRange(v)?v:typeof v==="number"?[v,v]:[dflt,dflt];function centres(seedIn,spacing,evenness,kid,salt){const seed=seedIn*1000003+salt*7919+99;const[s0,s1]=pair(spacing,112.5);const cs=Math.max(s0,s1);const place=(n,whole)=>{const v=kid[n];return isRange(v)?v:typeof v==="number"?[v,v]:whole};const[d0,d1]=place("distance",[0,40*cs]);const[a0,a1]=place("angle",[0,360]);const span2=a1>=a0?a1-a0:a1+360-a0;const give=Math.round(5+295*evenness);const need=.4+.6*evenness;const slack=d1-d0<1e-6?cs/2:0;const reach=Math.min(40,Math.ceil((d1+slack)/cs)+1);const cells=[];for(let j=-reach;j<=reach;j++)for(let i=-reach;i<=reach;i++)cells.push([i,j,i*i+j*j]);cells.sort((p,q)=>p[2]-q[2]||p[1]-q[1]||p[0]-q[0]);const pts=[];const sp=[];const vsel=[];const grid=new Map;const gk=(i,j)=>i*65536+j;let capped=false;for(const[ci,cj]of cells){if(pts.length>=SCATTER_CAP){capped=true;break}const rnd=rngOf(seed+ci*73856093+cj*19349663);let fails=0;for(let t=0;t<give*4+10&&fails<give;t++){const x=(ci+rnd())*cs;const z=(cj+rnd())*cs;const w3=s0+rnd()*(s1-s0);const pick=rnd();const r2=Math.hypot(x,z);if(r2<d0-slack||r2>d1+slack)continue;if(span2<360&&((Math.atan2(z,x)*180/Math.PI-a0)%360+360)%360>span2)continue;const gi=Math.floor(x/cs);const gj=Math.floor(z/cs);let ok=true;for(let dj=-1;dj<=1&&ok;dj++)for(let di=-1;di<=1&&ok;di++){const near=grid.get(gk(gi+di,gj+dj));if(near)for(let k=0;k<near.length&&ok;k++){const i=near[k];const p=pts[i];const m=need*(w3+sp[i])/2;ok=(x-p[0])**2+(z-p[1])**2>=m*m}}if(ok){const g=gk(gi,gj);const list=grid.get(g)??[];grid.set(g,list);list.push(pts.length);pts.push([x,z]);sp.push(w3);vsel.push(pick);fails=0}else fails++}}return{pts,vsel,capped}}function bin(n,pts,vsel,reach){let minx=0;let minz=0;let maxx=0;let maxz=0;if(pts.length){minx=Math.min(...pts.map(p=>p[0]));maxx=Math.max(...pts.map(p=>p[0]));minz=Math.min(...pts.map(p=>p[1]));maxz=Math.max(...pts.map(p=>p[1]))}const B=Math.max(2*reach,(Math.max(maxx-minx,maxz-minz)+1)/256,1);const gx=Math.floor((maxx-minx)/B)+1;const gz=Math.floor((maxz-minz)/B)+1;const order=pts.map((_,i)=>i);const cellOf=i=>{const p=pts[i];return Math.floor((p[1]-minz)/B)*gx+Math.floor((p[0]-minx)/B)};order.sort((p,q)=>cellOf(p)-cellOf(q)||p-q);const copies=new Float32Array(COPY_W*4);const bins=new Float32Array(gx*gz*2);order.forEach((i,k)=>{const p=pts[i];copies.set([p[0],p[1],Math.floor(vsel[i]*VARIANTS),i],k*4);const c=cellOf(i);if(bins[c*2+1]===0)bins[c*2]=k;bins[c*2+1]=bins[c*2+1]+1});return{n,copies,bins,gx,gz,geom:[minx,minz,B,reach]}}var SOURCES={cells:cells_default,cone:cone_default,flat:flat_default,island:island_default,noise:noise_default};var UNSUPPORTED=new Set;var PRELUDE=`const vec3 iResolution = vec3(1.0); const float uSize = 1.0; const vec2 uOff = vec2(0.0); uniform float uPix;
float hashM(vec2 p) { uvec2 u = uvec2(ivec2(floor(p)));
  uint a = u.y * 747796405u + 2891336453u; a = ((a >> ((a >> 28u) + 4u)) ^ a) * 277803737u; a = (a >> 22u) ^ a;
  uint v = u.x + a; uint b = v * 747796405u + 2891336453u; b = ((b >> ((b >> 28u) + 4u)) ^ b) * 277803737u; b = (b >> 22u) ^ b; return float(b) / 4294967296.0; }
float vnoiseM(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hashM(i), hashM(i + vec2(1, 0)), f.x), mix(hashM(i + vec2(0, 1)), hashM(i + vec2(1, 1)), f.x), f.y); }
float softMax(float a, float b, float k) { k = max(k, 1e-4); float h = clamp(0.5 + 0.5 * (a - b) / k, 0.0, 1.0); return mix(b, a, h) + k * h * (1.0 - h); }
float softMin(float a, float b, float k) { k = max(k, 1e-4); float h = clamp(0.5 - 0.5 * (a - b) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }
`;var rngOf2=seed=>{let a=seed*2654435761+12345>>>0;return()=>{a=a+1831565813>>>0;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296}};var drawIn=(q,a,b,u)=>{if(q.polar==="ring")return Math.sqrt(a*a+u*(b*b-a*a));const v=q.polar==="sector"?(a+u*(b>=a?b-a:b+360-a))%360:a+u*(b-a);return(q.step??0)>=1&&!q.polar?Math.round(v):v};function resolve(st,idx,salt=0){const ps=stepParams(st).filter(q=>!q.options&&isRange(st[q.n]));if(!ps.length)return st;ps.sort((p,q)=>Number(!!p.polar)-Number(!!q.polar));const rnd=rngOf2((st.seed??0)*1000003+idx*131+salt*7919+17);const out={...st};for(const q of ps){const[a,b]=st[q.n];out[q.n]=drawIn(q,a,b,rnd())}return out}var num=(x,dflt)=>{const v=isRange(x)?(x[0]??0)/2+(x[1]??0)/2:x;return typeof v==="number"&&Number.isFinite(v)?v:dflt};function instance(op2,n){const text=SOURCES[op2]??"";let out=text;const names2=[...text.matchAll(/^(?:float|vec2|vec3|vec4|uint|int|bool|void)\s+(\w+)\s*\(/gm)].map(m=>m[1]);for(const f3 of names2)out=out.replace(new RegExp(`\\b${f3}\\b`,"g"),`${f3}_${n}`);return`#define uV u_${n}
#define uSeed u_${n}[10]
${out}
#undef uV
#undef uSeed
float src_${n}(vec2 xz) { vec4 c = vec4(0.0); mainImage_${n}(c, xz * 0.5 + 0.5); return c.x; }
`}var GHASH=`vec2 ghash(ivec2 c, int seed, int i) {
  uint h = uint(c.x) * 374761393u ^ uint(c.y) * 668265263u ^ uint(seed + 1) * 1442695041u ^ uint(i + 1) * 2246822519u;
  h = (h ^ (h >> 13)) * 1274126177u; h ^= h >> 16;
  uint k = h * 2654435761u; k = (k ^ (k >> 15)) * 2246822519u; k ^= k >> 13;
  return vec2(float(h) / 4294967296.0, float(k) / 4294967296.0); }
`;var gullies=(n,u,pre)=>`float gu_${n}(vec2 xz) {
  const float U0 = 396.0, R0 = 1500.0;
  float e = 1.5 * uTexel;
  vec2 g = vec2(${pre}(xz + vec2(e, 0.0)) - ${pre}(xz - vec2(e, 0.0)), ${pre}(xz + vec2(0.0, e)) - ${pre}(xz - vec2(0.0, e))) / (2.0 * e) * (R0 / U0);
  float h = ${pre}(xz) / U0;
  int oct = int(${u}[1]), seed = int(${u}[10]);
  float gain = ${u}[2], angle = radians(${u}[4]), sharp = ${u}[5], br = ${u}[6];
  float acc = 0.0, a = ${u}[3] / U0, f = 1.0 / ${u}[0];
  vec2 dacc = vec2(0.0);
  float mask = 1.0, prevF = clamp((h - 0.35) / 0.35, -1.0, 1.0), L = 0.7 * max(length(g), 0.5);
  for (int i = 0; i < 8; i++) {
    if (i >= oct) break;
    vec2 G = g + dacc * (1.0 + 2.0 * br);
    float gl = length(g + dacc), sa = atan(gl * U0 / R0);
    float gate = ${u}[4] <= 0.0 ? 1.0 : smoothstep(angle - radians(8.0), angle + radians(8.0), sa);
    if (${u}[4] <= 0.0 && i == 0) gate = smoothstep(0.0, 0.05, gl * U0 / R0);
    mask *= gate;
    float gn = length(G);
    vec2 dir = gn > 1e-6 ? G / gn : vec2(1.0, 0.0), perp = vec2(-dir.y, dir.x);
    vec2 q0 = xz * f; ivec2 b = ivec2(floor(q0));
    float sv = 0.0, sdv = 0.0, sw = 0.0, sc = 0.0, ss = 0.0;
    for (int j = -1; j <= 2; j++) for (int k = -1; k <= 2; k++) {
      ivec2 c = b + ivec2(k, j);
      vec2 d = q0 - (vec2(c) + ghash(c, seed, i));
      float w = max(exp(-2.5 * dot(d, d)) - 0.01, 0.0), x = dot(d, perp), ph = 6.283185307 * x;
      float cs = cos(ph), sn = sin(ph), tr = 1.0 - 4.0 * abs(fract(x + 0.5) - 0.5), dtr = -4.0 * sign(fract(x + 0.5) - 0.5);
      sv += w * mix(cs, tr, sharp); sdv += w * mix(-sn * 6.283185307, dtr, sharp) * f * R0; sw += w; sc += w * cs; ss += w * sn;
    }
    sw = max(sw, 1e-6);
    float nrm = 1.0 / mix(1.0, max(length(vec2(sc, ss)) / sw, 0.3), 0.6);
    float wave = sv / sw * nrm, slope = sdv / sw * nrm;
    float fd = mix(prevF, wave, mix(1.0, mask, sharp)); prevF = fd;
    acc += a * fd;
    dacc += mask * a * slope * perp + br * L * sign(slope) * perp;
    f *= 2.0; a *= gain;
  }
  return (h + acc) * U0;
}
`;var blur1=(name,src,dir,sigma)=>`float ${name}(vec2 xz) {
  float s = max((${sigma}) / uTexel, 0.5), stride = max(1.0, s / 8.0);
  int n = int(ceil(3.0 * s / stride)); float sum = 0.0, wt = 0.0;
  for (int k = -64; k <= 64; k++) { if (abs(k) > n) continue; float x = float(k) * stride, w = exp(-0.5 * x * x / (s * s)); sum += w * T_${src}(xz + ${dir} * x * uTexel); wt += w; }
  return sum / wt; }
`;var ball=(name,src,up,r2)=>`float ${name}(vec2 xz) {
  float R = max(1.0, ${r2} / uTexel), stride = max(1.0, floor(R / 12.0 + 0.5)); float best = ${up?"-1e9":"1e9"};
  for (int j = -12; j <= 12; j++) for (int i = -12; i <= 12; i++) {
    vec2 d = vec2(i, j) * stride; float r2 = dot(d, d); if (r2 > R * R) continue;
    float g = r2 == 0.0 ? 0.0 : (sqrt(R * R - r2) - R) * uTexel, h = T_${src}(xz + d * uTexel);
    best = ${up?"max(best, h + g)":"min(best, h - g)"}; }
  return best; }
`;function compile(land){const fns=[];const uniforms=[];const notes=[];const marks2=[];let count=0;let reach=0;let ghash=false;let salt=0;let raw=false;const scatters=[];const note2=s=>{if(!notes.includes(s))notes.push(s)};const values2=(st,extra=[])=>{const n=count++;const op2=OPS[st.op];const v=new Array(16).fill(0);stepParams(st).forEach((q,i)=>{v[i]=q.options?Math.max(0,q.options.indexOf(st[q.n])):num(st[q.n],q.def)});if(op2?.seeded||st.seed!==void 0)v[10]=num(st.seed,0);extra.forEach((e,i)=>{v[11+i]=e});uniforms.push([`u_${n}`,v]);return[`u_${n}`,String(n)]};const bake=entry=>marks2.push({entry,nfns:fns.length,nuni:uniforms.length})-1;const blurred=(src,sigma,metres)=>{const k=fns.length;fns.push(blur1(`bh_${k}`,src,"vec2(1.0, 0.0)",sigma));const id=bake(`bh_${k}`);fns.push(blur1(`bv_${k}`,id,"vec2(0.0, 1.0)",sigma));reach+=3*metres;return`bv_${k}`};const landFn=list=>{let body=["float h = 0.0;"];const centred=raw;raw=false;const close=()=>{const name=`f_${fns.length}`;fns.push(`float ${name}(vec2 xz) {
  ${body.join("\n  ")}
  return h;
}
`);body=[`float h = ${name}(xz);`];return name};const baked=()=>{const id=bake(close());body=[`float h = T_${id}(xz);`];return id};list.forEach((st0,k)=>{let st=resolve(st0,k,salt);if(centred&&k===0&&(st.op==="cone"||st.op==="island"))st={...st,distance:0,angle:0};const def=OPS[st.op];if(!def){note2(`unknown step ${st.op}: passed through`);return}if(st.off)return;const g=def.group;if(g==="source"&&k===0){const[,n]=values2(st);fns.push(instance(st.op,Number(n)));body.push(`h = src_${n}(xz);`)}else if(g==="source")note2(`${st.op} after the first step is not a step: passed through`);else if(UNSUPPORTED.has(st.op))note2(`${st.op}: not supported yet, passed through`);else if(st.op==="scatter"){const[u,n]=values2(st);const kids=st.with??[];const kid=kids[0]??{};const kr=kid["radius"];const rKid=isRange(kr)?Math.max(...kr):typeof kr==="number"?kr:0;const lone=kids.length===1&&(kid.op==="cone"||kid.op==="island")&&rKid>0;const spacing=isRange(st0["spacing"])?st0["spacing"]:num(st["spacing"],112.5);const widest2=isRange(spacing)?Math.max(...spacing):spacing;const reachC=lone?rKid:Math.min(5e3,4*widest2);if(!kids.length||salt!==0)note2("scatter: needs a land to copy, and not inside another scatter: passed through");else{if(!lone)note2(`scatter: copies of this land reach ${Math.round(reachC)} m`);const c=centres(num(st.seed,0),spacing,num(st["evenness"],.6),kid,salt);if(c.capped)note2(`scatter: capped at ${SCATTER_CAP} copies`);scatters.push(bin(Number(n),c.pts,c.vsel,reachC));const c0=count;const ub=uniforms.length;const m0=marks2.length;raw=true;salt=1;const wl=landFn(kids);const f1=fns.length;const first=uniforms.splice(ub);const all=first.map(([,v])=>[...v]);for(let v=1;v<VARIANTS;v++){count=c0;raw=true;salt=v+1;landFn(kids);fns.length=f1;uniforms.splice(ub).forEach(([,vals],i)=>{all[i]?.push(...vals)})}salt=0;if(marks2.length!==m0)note2("scatter: a copy that needs a neighbourhood step is not supported");const names2=first.map(([nm])=>nm);names2.forEach((nm,i)=>{uniforms.push([`U_${nm}`,all[i]])});fns.push(`void setv_${n}(int v) {${names2.map(nm=>` for (int i = 0; i < 16; i++) ${nm}[i] = U_${nm}[v * 16 + i];`).join("")} }
float sc_${n}(float a, vec2 xz) {
  float reach = uSc_${n}.w, B = uSc_${n}.z; ivec2 lo = ivec2(floor((xz - reach - uSc_${n}.xy) / B));
  int s[4], e[4];
  for (int k = 0; k < 4; k++) { ivec2 b = lo + ivec2(k & 1, k >> 1); s[k] = 0; e[k] = 0;
    if (b.x >= 0 && b.y >= 0 && b.x < int(uScG_${n}.x) && b.y < int(uScG_${n}.y)) { vec2 t = texelFetch(scb_${n}, b, 0).xy; s[k] = int(t.x); e[k] = s[k] + int(t.y); } }
  for (int it = 0; it < 4096; it++) {
    int best = -1; float bi = 1e9;
    for (int k = 0; k < 4; k++) if (s[k] < e[k]) { float id = texelFetch(sct_${n}, ivec2(s[k], 0), 0).w; if (id < bi) { bi = id; best = k; } }
    if (best < 0) break;
    vec4 c = texelFetch(sct_${n}, ivec2(s[best], 0), 0); s[best]++;
    vec2 d = xz - c.xy; if (dot(d, d) > reach * reach) continue;
    setv_${n}(int(c.z));
    float b = ${wl}(d);
    if (${u}[2] > 0.5) a += b; else if (b > 0.0) a = softMax(a, b, ${u}[3]);
  }
  return a; }
`);body.push(`h = sc_${n}(h, xz);`)}}else if(st.op==="curve"){const[u]=values2(st);body.push(`{ float t = pow(max(h / ${u}[2], 0.0), ${u}[0]); h = (0.5 + (t - 0.5) * ${u}[1]) * ${u}[2]; }`)}else if(st.op==="terraces"){const[u]=values2(st);body.push(`{ float t = h / ${u}[0], w = 0.02 + 0.48 * ${u}[1]; h = (floor(t) + smoothstep(0.5 - w, 0.5 + w, fract(t))) * ${u}[0]; }`)}else if(st.op==="gullies"){const[u,n]=values2(st);const pre=close();if(!ghash)fns.push(GHASH);ghash=true;fns.push(gullies(Number(n),u,pre));body=[`float h = gu_${n}(xz);`]}else if(st.op==="blur"||st.op==="sharpen"){const[u]=values2(st);const a=baked();const m=num(st["radius"],1);const v=blurred(a,`${u}[0]`,m);body.push(st.op==="blur"?`h = ${v}(xz);`:`{ float b = ${v}(xz); h = h + ${u}[1] * (h - b); }`)}else if(st.op==="round"){const[u]=values2(st);const a=baked();const k2=fns.length;fns.push(ball(`er_${k2}`,a,false,`${u}[0]`));const e=bake(`er_${k2}`);fns.push(ball(`di_${k2}`,e,true,`${u}[0]`));body.push(`h = mix(h, di_${k2}(xz), ${u}[1]);`);reach+=2*num(st["radius"],1)}else if(st.op==="union"){const[u]=values2(st);(st.lands??[]).forEach((other,i)=>{const f3=landFn(other);const how=st["how"];body.push(how==="min"?`h = softMin(h, ${f3}(xz), ${u}[1]);`:how==="sum"?`h = h + ${f3}(xz);`:how==="mean"?`h = h * ${(i+1)/(i+2)} + ${f3}(xz) * ${1/(i+2)};`:`h = softMax(h, ${f3}(xz), ${u}[1]);`)})}else if(["blend","regions","multiply","mask"].includes(st.op)){const w0=st.with?.[0];const dh=w0?num(resolve(w0,0,salt)["height"],1):1;const f3=landFn(st.with??[]);const[u]=values2(st,[dh>0?dh:1]);if(st.op==="blend")body.push(`h = mix(h, ${f3}(xz), ${u}[0]);`);else if(st.op==="multiply")body.push(`h = h * mix(1.0, ${f3}(xz) / ${u}[11], ${u}[0]);`);else if(st.op==="mask"){const a=baked();const v=blurred(a,"50.0",50);body.push(`{ float s = ${v}(xz); h = s + (h - s) * mix(1.0, ${f3}(xz) / ${u}[11], ${u}[0]); }`)}else body.push(`{ vec2 q = xz / ${u}[0] * 3.0 + ${u}[10] * vec2(7.13, 3.71); float n = 0.6 * vnoiseM(q) + 0.3 * vnoiseM(q * 2.1 + 7.0) + 0.1 * vnoiseM(q * 4.3 + 3.0); float t = 0.5 + (0.5 - ${u}[1]) * 0.4; h = mix(h, ${f3}(xz), smoothstep(t - ${u}[2], t + ${u}[2], n)); }`)}else if(st.op==="carve"){const f3=landFn(st.with??[]);const[u]=values2(st);body.push(`h = h - ${u}[0] * max(${f3}(xz), 0.0);`)}else if(st.op==="warp"){const f3=landFn(st.with??[]);const[u]=values2(st);const pre=close();body=[`float e = uTexel; vec2 g = vec2(${f3}(xz + vec2(e, 0.0)) - ${f3}(xz - vec2(e, 0.0)), ${f3}(xz + vec2(0.0, e)) - ${f3}(xz - vec2(0.0, e))) / (2.0 * e);`,`float h = ${pre}(xz + ${u}[0] * g);`]}else if(st.op==="detail"){const f3=landFn(st.with??[]);const[u]=values2(st);const a=baked();const m=num(st["cutoff"],1);const va=blurred(a,`${u}[0]`,m);const bsrc=bake(f3);const vb=blurred(bsrc,`${u}[0]`,m);body=[`float h = ${va}(xz) + (T_${bsrc}(xz) - ${vb}(xz)) * ${u}[1];`]}else if(st.op==="replace"){const f3=landFn(st.with??[]);const[u]=values2(st);const a=baked();const v=blurred(a,"30.0",30);body.push(`{ float e = uTexel; vec2 g = vec2(${v}(xz + vec2(e, 0.0)) - ${v}(xz - vec2(e, 0.0)), ${v}(xz + vec2(0.0, e)) - ${v}(xz - vec2(0.0, e))) / (2.0 * e);`,`  float deg = degrees(atan(length(g))), ws = 1.0 + ${u}[2] * 30.0, wh = 1.0 + ${u}[2] * 120.0;`,`  float ts = ${u}[0] >= 90.0 ? 0.0 : smoothstep(${u}[0] - ws, ${u}[0] + ws, deg), th = ${u}[1] >= 8000.0 ? 0.0 : smoothstep(${u}[1] - wh, ${u}[1] + wh, ${v}(xz));`,`  h = mix(h, ${f3}(xz), max(ts, th)); }`)}});return close()};const top=landFn(Array.isArray(land)?land:[]);const last=bake(top);const passes=marks2.map((m,i)=>{const text=`${PRELUDE}uniform float uTexel; uniform vec3 uTF;
${uniforms.slice(0,m.nuni).map(([n])=>n.startsWith("U_")?`uniform float ${n}[128]; float ${n.slice(2)}[16];`:`uniform float ${n}[16];`).join("\n")}
`;const code=`${fns.slice(0,m.nfns).join("\n")}
float land(vec2 xz) { return ${m.entry}(xz); }
`;const reads=[...new Set([...code.matchAll(/\bT_(\d+)\(/g)].map(x=>Number(x[1])))].filter(x=>x<i);const used=scatters.filter(x=>code.includes(`sc_${x.n}(`));const scs=used.map(x=>`uniform sampler2D sct_${x.n}, scb_${x.n}; uniform vec4 uSc_${x.n}; uniform vec2 uScG_${x.n};`);const samplers=reads.map(r2=>`uniform sampler2D t_${r2}; float T_${r2}(vec2 xz) { return texture(t_${r2}, (xz - uTF.xy) / uTF.z + 0.5).x; }`);return{glsl:`${text}${scs.join("\n")}
${samplers.join("\n")}
${code}`,reads,final:i===last,scatters:used.map(x=>x.n),uniforms:m.nuni}});return{passes,uniforms,notes,reach,scatters}}var LEVELS=[{ext:1e3,res:1024},{ext:2e3,res:1024},{ext:4e3,res:1024},{ext:8e3,res:1024},{ext:16e3,res:512},{ext:32e3,res:512},{ext:64e3,res:512},{ext:128e3,res:256},{ext:256e3,res:256},{ext:6e5,res:256}];var VS=`#version 300 es
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;function createLevels(gl,mark2){if(!gl.getExtension("EXT_color_buffer_float")){problem("this device cannot draw to float textures (EXT_color_buffer_float): the land cannot be baked");throw new Error("float render targets are not available")}gl.getExtension("EXT_color_buffer_half_float");const hasLinear=!!gl.getExtension("OES_texture_float_linear");if(!hasLinear)limit("no OES_texture_float_linear: float textures are read nearest (levels, shade)");const linear=hasLinear?gl.LINEAR:gl.NEAREST;const texs=[];const fbs=[];let org=[0,0];const vao=gl.createVertexArray();LEVELS.forEach(({res:r2})=>{const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texStorage2D(gl.TEXTURE_2D,1,gl.R32F,r2,r2);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);const fb=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);complete(gl,"levels");texs.push(t);fbs.push(fb)});const build2=glsl=>program(gl,VS,`#version 300 es
precision highp float; precision highp int;
uniform vec2 uOrg; uniform float uExt, uRes; out vec4 o;
${glsl}
void main() { vec2 xz = (gl_FragCoord.xy / uRes - 0.5) * uExt + uOrg; o = vec4(land(xz), 0.0, 0.0, 1.0); }`,"land");const px=new Float32Array(4);const SURVEY=256;const stext=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,stext);gl.texStorage2D(gl.TEXTURE_2D,1,gl.R32F,SURVEY,SURVEY);const sfb=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,sfb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,stext,0);complete(gl,"levels");let texts=[];let runs=[];let reach=0;let scTex=new Map;let key2="";let lastUse={notes:[],recompiled:false};const use=land=>{const k=JSON.stringify(land);if(k===key2)return{notes:lastUse.notes,recompiled:false};const c=compile(land);const next=c.passes.map(p=>p.glsl);const recompiled=next.join("\0")!==texts.join("\0");if(recompiled){runs=c.passes.map(p=>{const prog=build2(p.glsl);return{prog,reads:p.reads,scatters:p.scatters,final:p.final,uniforms:p.uniforms,loc:locations(gl,prog)}});texts=next}for(const ts of scTex.values())for(const t of ts)gl.deleteTexture(t);scTex=new Map;const upload=(w3,h,data,fmt2,base)=>{const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texStorage2D(gl.TEXTURE_2D,1,fmt2,w3,h);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,w3,h,base,gl.FLOAT,data);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);return t};for(const x of c.scatters)scTex.set(x.n,[upload(COPY_W,1,x.copies,gl.RGBA32F,gl.RGBA),upload(x.gx,x.gz,x.bins,gl.RG32F,gl.RG)]);runs.forEach(r2=>{gl.useProgram(r2.prog);for(const[n,v]of c.uniforms.slice(0,r2.uniforms))gl.uniform1fv(r2.loc(n),v);r2.scatters.forEach((id,i)=>{const x=c.scatters.find(y=>y.n===id);if(!x)return;gl.uniform1i(r2.loc(`sct_${id}`),8+2*i);gl.uniform1i(r2.loc(`scb_${id}`),9+2*i);gl.uniform4f(r2.loc(`uSc_${id}`),...x.geom);gl.uniform2f(r2.loc(`uScG_${id}`),x.gx,x.gz)})});reach=c.reach;gl.bindVertexArray(vao);key2=k;lastUse={notes:c.notes,recompiled};return lastUse};const pool=new Map;const grab=(r2,used)=>{const free=pool.get(r2)??[];pool.set(r2,free);let e=free.pop();if(!e){const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texStorage2D(gl.TEXTURE_2D,1,gl.R32F,r2,r2);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,linear);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,linear);const fb=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);complete(gl,"levels");e={t,fb}}used.push(e);return e};const pass=(fb,r2,ext,at3)=>{const texel=ext/r2;const m=Math.min(Math.ceil(reach/texel)+(reach>0?6:0),r2>>2);const rp=r2+2*m;const extp=texel*rp;const used=[];const outs=[];runs.forEach((run,i)=>{gl.useProgram(run.prog);const size=run.final?r2:rp;const e=run.final?null:grab(rp,used);outs[i]=e?e.t:null;gl.bindFramebuffer(gl.FRAMEBUFFER,run.final?fb:e.fb);gl.viewport(0,0,size,size);run.reads.forEach((rd,unit)=>{gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,outs[rd]);gl.uniform1i(run.loc(`t_${rd}`),unit)});run.scatters.forEach((id,k)=>{const[tc,tb]=scTex.get(id);gl.activeTexture(gl.TEXTURE8+2*k);gl.bindTexture(gl.TEXTURE_2D,tc);gl.activeTexture(gl.TEXTURE9+2*k);gl.bindTexture(gl.TEXTURE_2D,tb)});gl.uniform2f(run.loc("uOrg"),at3[0],at3[1]);gl.uniform1f(run.loc("uExt"),run.final?ext:extp);gl.uniform1f(run.loc("uRes"),size);gl.uniform1f(run.loc("uPix"),texel/2);gl.uniform1f(run.loc("uTexel"),texel);gl.uniform3f(run.loc("uTF"),at3[0],at3[1],extp);gl.drawArrays(gl.TRIANGLES,0,3)});for(const e of used)pool.get(rp)?.push(e)};return{survey(land,ext){const u=use(land);const a=new Float32Array(SURVEY*SURVEY*4);if(runs.length){pass(sfb,SURVEY,ext,[0,0]);gl.bindFramebuffer(gl.FRAMEBUFFER,sfb);gl.readPixels(0,0,SURVEY,SURVEY,gl.RGBA,gl.FLOAT,a)}mark2("survey");const h=new Float32Array(SURVEY*SURVEY);for(let i=0;i<h.length;i++)h[i]=a[i*4];return{notes:u.notes,h,res:SURVEY,ext}},bake(land,at3){const u=use(land);if(!runs.length)return u;org=at3;LEVELS.forEach(({ext,res},k)=>{pass(fbs[k],res,ext,at3)});gl.readPixels(0,0,1,1,gl.RGBA,gl.FLOAT,px);mark2("levels");return u},sample(points){const by=LEVELS.map(()=>[]);const out=points.map(()=>0);points.forEach(([x,z],n)=>{for(let k=0;k<LEVELS.length;k++){const{ext,res:r2}=LEVELS[k];const u=((x-org[0])/ext+.5)*r2-.5;const v=((z-org[1])/ext+.5)*r2-.5;if(u<0||v<0||u>r2-1||v>r2-1)continue;const i=Math.floor(u);const j=Math.floor(v);by[k]?.push({n,i,j,fu:u-i,fv:v-j});return}});by.forEach((qs,k)=>{if(!qs.length)return;const r2=LEVELS[k].res;gl.bindFramebuffer(gl.FRAMEBUFFER,fbs[k]);const read=(x0,y0,nw,nh)=>{const a=new Float32Array(nw*nh*4);gl.readPixels(x0,y0,nw,nh,gl.RGBA,gl.FLOAT,a);return(i,j)=>a[(Math.min(j,y0+nh-1)-y0)*nw*4+(Math.min(i,x0+nw-1)-x0)*4]};const i0=Math.min(...qs.map(q=>q.i));const j0=Math.min(...qs.map(q=>q.j));const w3=Math.min(r2-i0,Math.max(...qs.map(q=>q.i))-i0+2);const h=Math.min(r2-j0,Math.max(...qs.map(q=>q.j))-j0+2);const whole=w3*h<=65536?read(i0,j0,w3,h):null;for(const q of qs){const at3=whole??read(q.i,q.j,Math.min(2,r2-q.i),Math.min(2,r2-q.j));out[q.n]=(at3(q.i,q.j)*(1-q.fu)+at3(q.i+1,q.j)*q.fu)*(1-q.fv)+(at3(q.i,q.j+1)*(1-q.fu)+at3(q.i+1,q.j+1)*q.fu)*q.fv}});return out},org:()=>org,textures:texs,bytes:()=>LEVELS.reduce((s,l)=>s+l.res*l.res*4,0)}}var haze_default="// The weather on a surface, one function for land and water: terrain/'s visibility law (HAZE_GLSL hazeAmt), the haze colour from the sky cube's\n// coarse mip in the view direction (so far land is the sky and leaves no band at the horizon), the weather's fog (fogK), and the lightning on the library's clock and hash.\nuniform float uVis, uFogK, uT, uThunder, uSeedL; // uSeedL: the seed's lightning stream, as the sky's\nuniform float uEyeY; // the eye's height, metres\n// the haze lives low: even up to HAZE_TOP metres, thinning above it with a scale height of HAZE_SCALE. A path wholly below HAZE_TOP (every walking\n// view) is hazed by its length, as before; a path down from high above (Above) only by the air it crosses.\nconst float HAZE_TOP = 3000.0, HAZE_SCALE = 1500.0;\nfloat airBelow(float h) { return h < HAZE_TOP ? h : HAZE_TOP + HAZE_SCALE * (1.0 - exp(-(h - HAZE_TOP) / HAZE_SCALE)); }\nfloat hazeLength(vec3 vP) {\n  float d = length(vP), a = uEyeY, b = uEyeY + vP.y;\n  if (abs(a - b) < 1.0) return d * (a < HAZE_TOP ? 1.0 : exp(-(a - HAZE_TOP) / HAZE_SCALE));\n  return d * abs(airBelow(a) - airBelow(b)) / abs(a - b);\n}\nuniform samplerCube uCube; // the sky by bearing, display-encoded; mip 4 is the haze's colour\nfloat hazeAmt(float d) { return 1.0 - exp(-3.912 * d / uVis); } // the standard visibility law: 98% of the contrast gone at the visibility\nvec3 hazeAt(vec3 d) { d.y = max(d.y, 0.014); d = normalize(d); return pow(textureLod(uCube, vec3(d.x, d.y, -d.z), 4.0).rgb, vec3(2.2)); } // the land's -Z is the library's +Z; just above the horizon: the library's dark ground is not the sky\nfloat hash11w(float n) { return fract(sin(n) * 43758.5453123); }\nfloat flashOf() { float c = floor(uT * 0.55) + uSeedL, ph = fract(uT * 0.55), p1 = hash11w(c); return p1 > mix(1.05, 0.55, uThunder) ? exp(-ph * 9.0) * (0.65 + 0.35 * sin(ph * 70.0 + p1 * 30.0)) : 0.0; }\nconst vec3 FLASH = vec3(0.85, 0.9, 1.1);\n// col: the lit surface; vP: metres from the eye; flashAdd: what a flash adds to this surface (the caller's: it lights land and water differently)\nvec3 weathered(vec3 col, vec3 vP, vec3 flashAdd) {\n  float d = length(vP);\n  vec3 hor = hazeAt(vP);\n  col = mix(col, hor, hazeAmt(hazeLength(vP)));\n  col += flashAdd;\n  return mix(col, hor + FLASH * flashOf() * 0.35, 1.0 - exp(-uFogK * d));\n}\n";var land_frag_default="// The land's colour: terrain/'s TERRAIN_FS formulas (albedo, sun, cast shadow, cavity, sky/ground/horizon light, fill), reading the baked\n// shade (normal x, z, shadow, cavity) of the finest level that covers the pixel, blended into the next near its edge. The ambient light is the sky's own (its cube's mips). Haze, fog and lightning: haze.glsl.\nin vec2 vXZ;\nin float vA;\nin vec3 vP;\nuniform vec2 uOrg;\nuniform vec3 uSun, uSunCol;\nuniform sampler2D uAmb; // the sky's light, 3x1 linear: sky, ground, horizon (from the sky cube's coarse mips)\nout vec4 o;\n\nvec4 grab(int k, vec2 xz, float fw) {\n  return lv(k, (xz - uOrg) / EXT[k] + 0.5, max(0.0, log2(fw * SRES[k] / EXT[k])));\n}\nvoid main() {\n  if (vA < 0.0) discard; // under the water's surface (lowered by the same curve): the water covers it\n  float fw = length(fwidth(vXZ));\n  vec2 d = abs(vXZ - uOrg);\n  float m = max(d.x, d.y);\n  int k = 9;\n  for (int i = 8; i >= 0; i--) if (m <= 0.45 * EXT[i]) k = i;\n  vec4 s = grab(k, vXZ, fw);\n  if (k < 9) {\n    float w = smoothstep(0.3 * EXT[k], 0.45 * EXT[k], m);\n    if (w > 0.0) s = mix(s, grab(k + 1, vXZ, fw), w);\n  }\n  vec3 n = vec3(s.x, sqrt(max(0.0, 1.0 - s.x * s.x - s.y * s.y)), s.y);\n  n = normalize(n);\n  vec3 alb = vec3(0.14);\n  float sun = max(dot(n, uSun), 0.0) * s.z, cav = s.w;\n  float sky = 0.5 + 0.5 * n.y, skyAO = 0.75 + 0.35 * cav;\n  vec3 fillDir = normalize(vec3(-uSun.x, 0.4, -uSun.z));\n  float fill = max(dot(n, fillDir), 0.0);\n  vec3 uSkyCol = texelFetch(uAmb, ivec2(0, 0), 0).rgb, uGndCol = texelFetch(uAmb, ivec2(1, 0), 0).rgb, uHorCol = texelFetch(uAmb, ivec2(2, 0), 0).rgb;\n  vec3 col = alb * (uSunCol * 2.4 * sun + mix(uGndCol, uSkyCol, sky) * 0.9 * skyAO + uHorCol * 0.45 * fill) * (0.85 + 0.25 * cav);\n  col = weathered(col, vP, alb * FLASH * flashOf() * 4.0 * (0.4 + 0.6 * n.y)); // a flash lights the land\n  o = vec4(pow(col, vec3(1.0 / 2.2)), 1.0);\n}\n";var land_vert_default="// The land's vertices, placed from gl_VertexID (log-polar rings round the eye; the levels are centred on the eye too).\n// BAKE (once per world, into a transform feedback buffer): each vertex's height, read from the level stack by Hat. DRAW (each frame): only places and projects them.\nuniform int uN, uNb; // this band: segments round, rings\nuniform vec2 uOrg; // the levels' centre: the eye\nuniform float uIL, uRs, uQ, uRmax, uFpk; // ring radius: i below uIL, else uRs * uQ^(i-uIL); uFpk: footprint per metre of distance\n\nconst float R_EARTH = 6371000.0;\nfloat curve(float d) { return d * d / (2.0 * R_EARTH); } // how far the ground has fallen away at distance d\n\n// the vertex's ring and place: rel is metres from the eye, fp the footprint there, edge 1 on the first and last row\nvec2 place(out float r, out float fp, out float edge) {\n  int ri = gl_VertexID / uN;\n  int j = gl_VertexID - ri * uN;\n  float fi = float(clamp(ri - 1, 0, uNb));\n  r = min(fi < uIL ? fi : uRs * pow(uQ, fi - uIL), uRmax);\n  float a = 6.2831853 * float(j) / float(uN);\n  fp = max(1.0, uFpk * r);\n  edge = (ri == 0 || ri == uNb + 2) ? 1.0 : 0.0;\n  return r * vec2(cos(a), sin(a));\n}\n\n#ifdef BAKE\nout float bH; // the height\n\nfloat tap(int k, vec2 xz) { // bilinear on texel centres\n  float r = RES[k];\n  vec2 t = (xz - uOrg) / EXT[k] * r + 0.5 * r - 0.5;\n  vec2 b = floor(t), f = t - b;\n  ivec2 i = ivec2(b);\n  int m = int(r) - 1;\n  float a = texel(k, clamp(i, 0, m)), c = texel(k, clamp(i + ivec2(1, 0), 0, m));\n  float d = texel(k, clamp(i + ivec2(0, 1), 0, m)), e = texel(k, clamp(i + ivec2(1, 1), 0, m));\n  return mix(mix(a, c, f.x), mix(d, e, f.x), f.y);\n}\n// the height at a world position: the finest level that covers it and is no finer than the footprint, blended into the next near its edge\nfloat Hat(vec2 xz, float fp) {\n  vec2 d = abs(xz - uOrg);\n  float m = max(d.x, d.y);\n  int k = 9;\n  for (int i = 8; i >= 0; i--) if (m <= 0.45 * EXT[i] && EXT[i] / RES[i] >= 0.5 * fp) k = i;\n  float h = tap(k, xz);\n  if (k < 9) {\n    float w = smoothstep(0.3 * EXT[k], 0.45 * EXT[k], m);\n    if (w > 0.0) h = mix(h, tap(k + 1, xz), w);\n  }\n  return h;\n}\n\n#ifndef NOMAIN\nvoid main() {\n  float r, fp, edge;\n  vec2 rel = place(r, fp, edge);\n  vec2 xz = uOrg + rel;\n  float h = Hat(xz, fp);\n  bH = h;\n  gl_Position = vec4(0.0);\n}\n#endif\n#else\nuniform float uEyeY; // the eye's height\nuniform vec2 uEyeXZ; // where the eye is over the land: the rings and levels are centred on uOrg, which is under the eye but from Above\nuniform vec3 uRight, uUp, uFwd; // the view: the camera's axes\nuniform vec2 uScale; // 1 / (aspect tan(fov/2)), 1 / tan(fov/2)\nuniform float uFc; // log depth: 2 / log2(far + 1)\nuniform float uSea; // the sea's level\nlayout(location = 0) in float aH; // baked: the height\nout vec2 vXZ;\nout float vA; // the height above the sea: the land is not drawn where it is negative (the water covers it)\nout vec3 vP; // metres from the eye\n\nvoid main() {\n  float r, fp, edge;\n  vec2 rel = place(r, fp, edge);\n  float skirt = edge * (0.012 * r + 1.0); // the first and last row hang below the surface, closing the seam with the next band\n  vXZ = uOrg + rel;\n#ifdef WATER\n  float h = uSea; // the sea is the same rings, flat at its level and lowered by the same curve\n#else\n  float h = aH;\n#endif\n  vA = aH - uSea;\n  vec2 q = rel + (uOrg - uEyeXZ); // metres from the eye, across\n  vec3 p = vec3(q.x, h - curve(length(q)) - skirt - uEyeY, q.y);\n  vP = p;\n  float w = dot(p, uFwd); // distance along the view\n  vec2 c = vec2(dot(p, uRight) * uScale.x, dot(p, uUp) * uScale.y);\n  gl_Position = vec4(c, (log2(max(1e-6, 1.0 + w)) * uFc - 1.0) * w, w); // perspective: the divide by w makes far things small\n}\n#endif\n";var particles_frag_default="// terrain/'s PART_FS and SPL_FS: a streak (rain) or a soft disc (snow), a ring (splash), premultiplied.\nuniform vec3 uTone;\nuniform float uRainMode;\nin vec2 vQ; in float vA; in float vS;\nout vec4 o;\nvoid main() {\n#ifdef SPLASH\n  float d = length(vQ) * 1.2; float a = smoothstep(0.16, 0.0, abs(d - 0.85)) * vA * 0.35; o = vec4(uTone * a, a);\n#else\n  float d = length(vQ);\n  float a = uRainMode > 0.5 ? smoothstep(1.0, 0.2, abs(vQ.x)) : smoothstep(1.0, mix(0.35, 0.0, vS), d);\n  a *= vA; o = vec4(uTone * a, a);\n#endif\n}\n";var particles_vert_default="// Rain and snow as particles only, ported from terrain/ (PART_VS, SPL_VS): instanced billboards in boxes round the eye (near, middle, far shells), and\n// ring splashes on the water. World positions are absolute (the eye is at uOrg, uEyeY); the ground is hidden by the height stack and the land's depth.\n// Compiled with BAKE and NOMAIN: the height stack's tap and Hat come from land.vert.glsl, whose main is left out.\n#define uEye vec3(uOrg.x, uEyeY, uOrg.y)\nuniform float uEyeY, uTm, uWater, uWind, uPx, uRainMode, uFogK, uFar;\nuniform vec3 uRight, uUp, uFwd;\nuniform vec2 uScale;\nuniform float uFc;\nvec3 h3(float n) { vec3 p3 = fract(vec3(n) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xxy + p3.yzz) * p3.zyx); }\nfloat lean() { return mix(0.06, 1.2, smoothstep(0.3, 1.0, uWind)); } // the library's rain lean (tan), snow leans the same way, less\nvec4 project(vec3 w) { // the land's own projection and log depth\n  vec3 p = w - uEye;\n  float d = dot(p, uFwd);\n  return vec4(dot(p, uRight) * uScale.x, dot(p, uUp) * uScale.y, (log2(max(1e-6, 1.0 + d)) * uFc - 1.0) * d, d);\n}\nout vec2 vQ; out float vA; out float vS;\n#ifdef SPLASH\nvoid main() {\n  int i = gl_InstanceID; bool near = (i & 1) == 0; float B = near ? 36.0 : 110.0;\n  vec2 c = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2.0 - 1.0; vQ = c;\n  vec3 s = h3(float(i) * 2.3 + 0.7);\n  float cyc = uTm / (0.35 + 0.5 * s.y) + s.z * 40.0, id = floor(cyc), ph = cyc - id;\n  vec3 hv = h3(float(i) * 3.1 + id * 7.7 + 1.3);\n  vec2 rel = mod(hv.xy * B - uEye.xz, B) - 0.5 * B;\n  vec2 xz = uEye.xz + rel;\n  float hl = Hat(xz, 1.0);\n  float d = length(vec3(rel.x, uWater - uEye.y, rel.y));\n  vA = (1.0 - smoothstep(0.38 * B, 0.5 * B, max(abs(rel.x), abs(rel.y)))) * pow(1.0 - ph, 1.5) * 0.9;\n  if (hl > uWater - 0.05 || d < 0.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }\n  float r = (0.05 + 0.4 * ph) * (0.7 + 0.6 * hv.z);\n  vec3 pos = vec3(xz.x + c.x * r * 1.2, uWater + 0.01 + 0.0008 * d, xz.y + c.y * r * 1.2);\n  vA *= exp(-uFogK * d);\n  gl_Position = project(pos);\n}\n#else\nvoid main() {\n  int i = gl_InstanceID; int cls = i % 10; float B = cls < 1 ? 8.0 : (cls < 4 ? 26.0 : 120.0); // 10% in the near box (close blur), 30% at 26 m, 60% at 120 m: the middle is the bulk\n  vec2 c = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2.0 - 1.0; vQ = c;\n  vec3 s = h3(float(i) * 1.7 + 0.3);\n  if (uFar > 0.5) { // far shells: 120 m to 3 km, distance log-uniform (a dot's screen density stays even), direction across the view's lower sky, fixed in the world\n    vec3 s2 = h3(float(i) * 2.9 + 5.1);\n    float r = 120.0 * pow(25.0, s.x), az = s2.x * 6.28318, ey = mix(-0.55, 0.35, s2.y);\n    vec3 dir = vec3(cos(az) * sqrt(1.0 - ey * ey), ey, sin(az) * sqrt(1.0 - ey * ey));\n    float fl = uRainMode > 0.5 ? 9.0 : 1.1, H = 80.0 + 0.12 * r;\n    vec3 w = uEye + dir * r; w.y += H * (0.5 - fract(s.y + fl * uTm / H)) ;\n    vA = exp(-uFogK * r); float px = uPx * r;\n    vec3 pos;\n    if (uRainMode > 0.5) { float wu = 0.8 * px, L = 7.0 * px, u = c.y * 0.5 + 0.5; pos = w - vec3(lean() * 0.3, 1.0, 0.0) * (L * u) + uRight * c.x * wu; vA *= 0.5 * (1.0 - 0.7 * u); vQ = vec2(c.x, 0.0); }\n    else { pos = w + (uRight * c.x + uUp * c.y) * 1.1 * px; vA *= 0.8; vS = 0.0; }\n    gl_Position = project(pos); return;\n  }\n  float fall = uRainMode > 0.5 ? 9.0 * (0.85 + 0.3 * s.z) : 0.9 + 0.7 * s.z;\n  float ln = uRainMode > 0.5 ? lean() : 1.4 * pow(clamp(uWind, 0.0, 1.0), 1.3);\n  vec3 vel = vec3(-fall * ln, -fall, 0.0);\n  vec3 p = s * B + vel * uTm;\n  if (uRainMode < 0.5) { float ph = uTm * (0.5 + s.x) + s.y * 6.2832; p.x += 0.5 * sin(ph); p.z += 0.5 * cos(ph * 0.83 + s.z * 6.2832); p.y += 0.12 * sin(ph * 2.1); }\n  vec3 rel = mod(p - uEye, B) - 0.5 * B;\n  vec3 w = uEye + rel;\n  float hl = Hat(w.xz, 1.0);\n  float edge = 1.0 - smoothstep(0.38 * B, 0.5 * B, max(max(abs(rel.x), abs(rel.y)), abs(rel.z)));\n  float d = length(rel);\n  vA = edge;\n  float nf = 1.0 - smoothstep(3.0, 12.0, d); vS = nf; // near: out of focus, fainter\n  if (w.y < max(hl, uWater) + 0.02 || d < 0.25) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }\n  float px = uPx * d;\n  vec3 pos;\n  if (uRainMode > 0.5) {\n    vec3 ax = normalize(vel), te = normalize(uEye - w), side = normalize(cross(ax, te));\n    float wid = 0.005 + 0.004 * s.x, wu = max(wid, 0.9 * px), L = fall / 40.0 * (0.8 + 0.4 * s.y), al = 0.5 * (c.y * 0.5 + 0.5);\n    pos = w - ax * (L * (c.y * 0.5 + 0.5)) + side * c.x * wu;\n    vA *= min(1.0, wid / wu) * (1.0 - 0.75 * (c.y * 0.5 + 0.5)) * 1.3 * (1.0 - 0.7 * nf);\n    vQ = vec2(c.x, 0.0);\n  } else {\n    float r = 0.015 + 0.02 * s.x * s.x, ru = max(r, 1.3 * px) * (1.0 + 1.5 * nf); // a flake is 3-7 cm across; its screen size is that over its distance\n    pos = w + (uRight * c.x + uUp * c.y) * ru * 1.25;\n    vA *= min(1.0, (r * r) / (ru * ru) * 4.0 * (1.0 - 0.8 * nf));\n  }\n  vA *= exp(-uFogK * d);\n  gl_Position = project(pos);\n}\n#endif\n";var touch=typeof matchMedia==="function"&&matchMedia("(pointer: coarse)").matches;var PART_MAX=touch?5e3:1e4;var SPLASH_MAX=touch?600:1200;function createParticles(gl,textures,bakeHeader){const build2=(splash,name)=>{const defs=`#define NOMAIN
${splash?"#define SPLASH\n":""}`;return program(gl,bakeHeader+defs+land_vert_default+particles_vert_default,`#version 300 es
precision highp float;
${splash?"#define SPLASH\n":""}${particles_frag_default}`,name)};const part=build2(false,"particles");const spl=build2(true,"splashes");const mix=(a,b,k)=>a.map((x,i)=>x+(b[i]-x)*k);const run=(p,f3,n,tone,rainMode,far)=>{const u=locations(gl,p);gl.useProgram(p);gl.uniform1iv(u("uL[0]"),[0,1,2,3,4,5,6,7,8,9]);gl.uniform2f(u("uOrg"),f3.org[0],f3.org[1]);gl.uniform1f(u("uEyeY"),f3.eyeY);gl.uniform3fv(u("uRight"),f3.right);gl.uniform3fv(u("uUp"),f3.up);gl.uniform3fv(u("uFwd"),f3.fwd);gl.uniform2f(u("uScale"),f3.scale[0],f3.scale[1]);gl.uniform1f(u("uFc"),f3.fc);gl.uniform1f(u("uTm"),performance.now()/1e3%2e4);gl.uniform1f(u("uWater"),f3.sea);gl.uniform1f(u("uWind"),f3.wind);gl.uniform1f(u("uPx"),f3.px);gl.uniform1f(u("uRainMode"),rainMode);gl.uniform1f(u("uFar"),far);gl.uniform1f(u("uFogK"),f3.fogK);gl.uniform3fv(u("uTone"),tone);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,n)};return{draw(f3){if(f3.rain<=.001&&f3.snow<=.001)return;const snowTone=mix([.52,.55,.62],[.97,.98,1],f3.day);const rainTone=mix([.26,.29,.36],[.8,.84,.9],f3.day);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);textures.forEach((t,k)=>{gl.activeTexture(gl.TEXTURE0+k);gl.bindTexture(gl.TEXTURE_2D,t)});gl.bindVertexArray(null);if(f3.snow>.001){const q=Math.min(1,f3.snow)**1.3;run(part,f3,Math.round(f3.density*PART_MAX*q),snowTone,0,0);run(part,f3,Math.round(f3.density*PART_MAX*.4*q),snowTone,0,1)}if(f3.rain>.001){const q=Math.min(1,f3.rain)**1.3;run(part,f3,Math.round(f3.density*PART_MAX*q),rainTone,1,0);run(part,f3,Math.round(f3.density*PART_MAX*.4*q),rainTone,1,1);run(spl,f3,Math.round(f3.density*SPLASH_MAX*q),rainTone,1,0)}gl.depthMask(true);gl.disable(gl.BLEND)}}}var R_EARTH=6371e3;var VS2=`#version 300 es
void main() { gl_Position = vec4(float((gl_VertexID & 1) << 2) - 1.0, float((gl_VertexID & 2) << 1) - 1.0, 0.0, 1.0); }`;var FS=`#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D uH; uniform float uSize, uRes; uniform vec3 uSun; out vec4 o;
float H(vec2 uv) { return textureLod(uH, uv, 0.0).x; }
void main() {
  vec2 vUV = gl_FragCoord.xy / uRes;
  float py = H(vUV), res = uRes;
  vec2 d2 = normalize(uSun.xz);
  float slope = uSun.y / length(uSun.xz), vis = 1.0, t = 2.0 / res;
  for (int k = 0; k < 40; k++) {
    vec2 p = vUV + d2 * t;
    if (max(abs(p.x - 0.5), abs(p.y - 0.5)) > 0.5) break;
    float above = py + slope * t * uSize + 2.0 - H(p);
    vis = min(vis, clamp(above / (t * uSize * 0.25) + 0.5, 0.0, 1.0));
    if (vis <= 0.0) break;
    t *= 1.12;
  }
  float r = 6.0 / res, sum = 0.0;
  for (int k = 0; k < 8; k++) { float a = float(k) * 0.785398; sum += H(vUV + r * vec2(cos(a), sin(a))); }
  float cav = clamp((py - sum / 8.0) / (r * uSize * 0.6), -1.0, 1.0);
  float e = uSize / res, s = 1.0 / res;
  vec2 rel = (vUV - 0.5) * uSize;
  float hx = (H(vUV + vec2(s, 0.0)) - H(vUV - vec2(s, 0.0))) / (2.0 * e) - rel.x / ${R_EARTH}.0;
  float hz = (H(vUV + vec2(0.0, s)) - H(vUV - vec2(0.0, s))) / (2.0 * e) - rel.y / ${R_EARTH}.0;
  vec3 n = normalize(vec3(-hx, 1.0, -hz));
  o = vec4(n.x * 0.5 + 0.5, n.z * 0.5 + 0.5, vis, cav * 0.5 + 0.5);
}`;var touch2=typeof matchMedia==="function"&&matchMedia("(pointer: coarse)").matches;var shadeRes=k=>LEVELS[k].res>>(touch2&&k>=1&&k<=3?1:0);function createShade(gl,heights){const prog=program(gl,VS2,FS,"shade");const u=locations(gl,prog);const linear=gl.getExtension("OES_texture_float_linear")?gl.LINEAR:gl.NEAREST;const vao=gl.createVertexArray();const textures=[];const fbs=[];let bytes=0;LEVELS.forEach((_,k)=>{const res=shadeRes(k);const mips=Math.log2(res)+1;const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texStorage2D(gl.TEXTURE_2D,mips,gl.RGBA8,res,res);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);const fb=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);complete(gl,"shade level");const h=heights[k];gl.bindTexture(gl.TEXTURE_2D,h);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,linear);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,linear);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);textures.push(t);fbs.push(fb);bytes+=res*res*4*(4/3)});return{textures,bytes:()=>bytes,bake(dir){gl.disable(gl.DEPTH_TEST);gl.useProgram(prog);gl.bindVertexArray(vao);gl.uniform3f(u("uSun"),dir[0],dir[1],dir[2]);gl.uniform1i(u("uH"),0);gl.activeTexture(gl.TEXTURE0);LEVELS.forEach(({ext},k)=>{const res=shadeRes(k);gl.bindTexture(gl.TEXTURE_2D,heights[k]);gl.bindFramebuffer(gl.FRAMEBUFFER,fbs[k]);gl.viewport(0,0,res,res);gl.uniform1f(u("uSize"),ext);gl.uniform1f(u("uRes"),res);gl.drawArrays(gl.TRIANGLES,0,3);gl.bindTexture(gl.TEXTURE_2D,textures[k]);gl.generateMipmap(gl.TEXTURE_2D)});gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.bindVertexArray(null)}}}var aurora_default="// \u2500\u2500 Aurora \u2500\u2500\n// Curtains of light standing in the upper air toward the north, folding along\n// wavy lines that run east to west and shimmering in vertical rays. A curtain\n// is a vertical sheet between two altitudes, so a ray crosses it along some\n// length of the sheet \u2014 which is what makes the folds: seen edge-on the sheet\n// is a bright rib, seen face-on a faint veil. Marched in a few steps of\n// altitude; each step projects the ray onto that altitude's plane, the way the\n// cloud planes do, and asks how close it lands to the curtain's line. The\n// curtains come overhead as the activity rises.\n//\n// Linear light; the caller gates it on night and cloud and scales it.\nvec3 aurora(vec3 rd, float amt) {\n  if (amt < 0.001 || rd.y < 0.02) return vec3(0.0);\n  const int STEPS = 12;\n  const float A_LO = 1.0;     // the lower edge, ~100 km up: the bright green rim\n  const float A_HI = 2.8;     // the top, where the red has faded\n  float stand = mix(3.2, 0.3, amt);\n  float t = u_time;\n  // the march is coarse, and a coarse march through a thin sheet draws the\n  // sheet once per step, as a stack of bands. Starting each pixel's march at\n  // its own fraction of a step turns the stack into grain, which the eye\n  // reads as the curtain's own shimmer; the sheet also thickens with height\n  // (the top of a curtain is a diffuse glow, not a rib), so the upper steps\n  // overlap into one. The fraction is interleaved gradient noise rather than\n  // a hash \u2014 evenly spread over any few neighbouring pixels, so the grain\n  // stays fine instead of clumping \u2014 stepped along the golden ratio each\n  // frame so it never settles into a pattern\n  float jitter = fract(52.9829189 * fract(0.06711056 * gl_FragCoord.x + 0.00583715 * gl_FragCoord.y)\n                       + floor(t * 30.0) * 0.618034);\n  vec3 sum = vec3(0.0);\n  for (int i = 0; i < STEPS; i++) {\n    float k = (float(i) + jitter) / float(STEPS);\n    float a = mix(A_LO, A_HI, k);\n    vec2 p = rd.xz / rd.y * a;          // where the ray crosses this altitude\n    // the main curtain's line across the sky: a slow, drifting wander\n    float wander = (fbm2(vec2(p.x * 0.22 + t * 0.012, 3.1)) - 0.5) * 2.2\n                 + (fbm2(vec2(p.x * 0.9 - t * 0.02, 7.7)) - 0.5) * 0.5;\n    float d = p.y - (stand + wander);\n    // the sheet's thickness varies along its length \u2014 folds bunch and\n    // spread \u2014 and grows with height\n    float w = (0.10 + 0.16 * fbm2(vec2(p.x * 0.5 + 11.0, t * 0.01))) * (1.0 + 2.2 * k);\n    float band = exp(-d * d / (w * w));\n    // a second, fainter curtain further north\n    float d2 = p.y - (stand + 1.4 + (fbm2(vec2(p.x * 0.3 - t * 0.009, 19.0)) - 0.5) * 2.0);\n    float w2 = 0.25 * (1.0 + 2.2 * k);\n    band += 0.5 * exp(-d2 * d2 / (w2 * w2));\n    // rays: vertical striations along the curtain, shimmering, softer up top\n    float ray = vnoise(vec2(p.x * 7.0 + t * 0.35, 1.3)) * 0.6\n              + vnoise(vec2(p.x * 19.0 - t * 0.6, 5.1)) * 0.4;\n    ray = mix(ray * ray * 1.6 + 0.15, 0.75, k * 0.7);\n    // bright at the lower edge, thinning upward\n    float prof = exp(-k * 2.2);\n    // green at the foot, red up top; at high activity a purple fringe below the green\n    vec3 col = mix(vec3(0.20, 1.00, 0.45), vec3(0.95, 0.25, 0.40), smoothstep(0.25, 1.0, k));\n    col = mix(col, vec3(0.70, 0.35, 1.00), smoothstep(0.2, 0.0, k) * amt * 0.6);\n    sum += col * band * ray * prof;\n  }\n  // the path through the slab lengthens as the ray flattens toward the\n  // horizon. Brightness rises faster than the amount: a quiet night's arc is\n  // faint, a storm's curtains are not\n  return sum * (1.0 / float(STEPS)) * amt * (0.35 + 0.65 * amt)\n       * min(1.0 / max(rd.y, 0.15), 3.0) * 0.35;\n}\n";var basics_default=`const float PI = 3.14159265;
// \u2500\u2500 Linear light \u2500\u2500
// Every color literal below is authored as an sRGB-encoded value (that is how
// they were hand-tuned), but compositing them in that space is wrong: mixing two
// gamma-encoded colors darkens the midpoint, and adding light is only additive in
// linear light. So each literal is decoded on the way in with L(), the whole
// composite runs in linear light, and the result is tone-mapped and re-encoded at
// the end.
//
// Two properties make this a small change rather than a rewrite:
//   - a mix()'s endpoints are preserved exactly; only midpoints move (that IS the fix)
//   - a multiplicative tint is exactly equivalent, since L(g*v) = L(g)*L(v) above
//     the knee \u2014 so every "* vec3(1.12, 0.92, 0.76)" style gain keeps its meaning
vec3 L(vec3 c) {
  c = max(c, 0.0);
  return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
}
float hash11(float n) { return fract(sin(n) * 43758.5453123); }
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
// two at once (the snowflakes' slabs)
vec2 hash21(float p) {
  vec3 p3 = fract(vec3(p) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}
// three at once, for one hash where three were taken (the snowflakes)
vec3 hash32(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yxz + 33.33);
  return fract((p3.xxy + p3.yzz) * p3.zyx);
}
/**
 * Value noise \u2014 the four lattice corners and their bilinear blend, read out of
 * a baked texture rather than hashed here.
 *
 * This is not an approximation of the arithmetic it replaces. Smoothstepping
 * the *coordinate* and then letting the sampler filter linearly computes
 * mix(mix(a, b, f.x), mix(c, d, f.x), f.y) over exactly the same four texels \u2014
 * which is the expression that used to be spelled out below. The differences
 * are that the lattice now repeats every NOISE_SIZE units (see noise.ts) and
 * that its values are quantized to 8 bits.
 *
 * The half-texel offset lands the sample on texel centers, so floor(p) picks
 * the same corner the hash used to.
 *
 * hash12 stays: the stars, snowflakes, raindrops, lens droplets, blob lattice
 * and dither all want an unfiltered point hash at unbounded coordinates, and
 * measurement showed moving those to a texture bought nothing.
 */
`;var camera_default="// \u2500\u2500 Camera \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\n// World space is x=east, y=up, z=north. yaw=0 faces north; pitch>0 looks up.\n\n\nvec3 viewRay(vec2 ndc, float yaw, float pitch, float fov, float aspect) {\n  float t = tan(fov * 0.5);\n  vec3 d = normalize(vec3(ndc.x * aspect * t, ndc.y * t, 1.0));\n  float cp = cos(pitch), sp = sin(pitch);\n  d = vec3(d.x, d.y * cp + d.z * sp, -d.y * sp + d.z * cp);\n  float cy = cos(yaw), sy = sin(yaw);\n  return normalize(vec3(d.x * cy + d.z * sy, d.y, -d.x * sy + d.z * cy));\n}\n\n// world direction \u2192 NDC. Positive z means in front of the screen (used for the lens flare's optical axis)\nvec3 projectDir(vec3 d, float yaw, float pitch, float fov, float aspect) {\n  float cy = cos(yaw), sy = sin(yaw);\n  vec3 v = vec3(d.x * cy - d.z * sy, d.y, d.x * sy + d.z * cy);\n  float cp = cos(pitch), sp = sin(pitch);\n  v = vec3(v.x, v.y * cp - v.z * sp, v.y * sp + v.z * cp);\n  float t = tan(fov * 0.5);\n  float z = max(v.z, 1e-4);\n  return vec3(v.x / (z * t * aspect), v.y / (z * t), v.z);\n}\n\n// view direction \u2192 a 2D coordinate for placing stars (folded onto a plane per cubemap face)\n// an offset is added per face so neighboring faces don't share the same cell IDs\nvec3 dirFromAngles(float elevation, float azimuth) {\n  float ce = cos(elevation);\n  return vec3(ce * sin(azimuth), sin(elevation), ce * cos(azimuth));\n}\n";var cloudlight_default="// \u2500\u2500 The light the clouds are lit by \u2500\u2500\n// Every cloud \u2014 the plane layers through cloudColor, and the cumulonimbus with\n// its own lobe shading \u2014 takes its palette from these, so an hour, an overcast\n// or a storm reaches them all through one door and two clouds side by side\n// can never disagree about the color of the light. (The tower used to carry a\n// hand-authored palette of its own, and read as a cream or a blue-grey mass\n// against the cotton beside it.) Display-encoded, like the palette they feed.\n//   ambient  the sky's own light on every face \u2014 all there is at night\n//   glow     the afterglow on top of it: the pink of magic hour\n//   sun      direct sunlight on top of both, already scaled by how much there is\n//   shade    what reaches a face thick enough that only sky light gets in\n//   moon     the faint silver on a night cloud\n//   leaden   where severe weather drags everything\n//   diffuse  0..1 how much of the sun the overcast has taken away\nvoid cloudLight(float dayF, float nightF, float sunsetF, vec3 cloudSun, float alt,\n                out vec3 ambient, out vec3 glow, out vec3 sun, out vec3 shade,\n                out vec3 moon, out vec3 leaden, out float diffuse) {\n  // under full overcast there's no direct sunlight, only diffuse light\n  diffuse = smoothstep(0.55, 0.95, u_cover);\n  // Whether the sun still reaches this layer: a cloud at 10 km is lit until\n  // the sun is three degrees under, one at 1 km loses it as the sun touches\n  // the horizon. That order \u2014 the low deck going grey while the high clouds\n  // still burn \u2014 is most of what a sunset's clouds look like\n  float sunEl = sin(u_sun.x);\n  float sunUp = smoothstep(-0.035 - 0.07 * alt, 0.015 - 0.015 * alt, sunEl);\n  ambient = mix(vec3(0.035, 0.045, 0.07), vec3(0.68, 0.73, 0.82), dayF);\n  // the afterglow: a pink on the clouds once their direct sun has gone\n  glow = vec3(0.30, 0.17, 0.13) * sunsetF * (1.0 - dayF) * (1.0 - sunUp * 0.7);\n  // direct sun on the lit face, strongest and reddest at the horizon\n  sun = cloudSun * max(dayF, sunsetF * 0.9) * sunUp;\n  // not a flat grey: a blue-tinted shadow color (ambient light from the sky)\n  shade = (ambient + glow) * vec3(0.50, 0.54, 0.64) + vec3(0.02, 0.03, 0.05);\n  moon = vec3(0.10, 0.12, 0.18) * nightF;\n  leaden = vec3(0.09, 0.10, 0.12) + vec3(0.10) * dayF;\n}\n\n// The moon's light carried on forward through a thin cloud in front of it,\n// and the corona that light is colored with: set per pixel in main, before\n// the cloud layers, from how far this ray is from the moon\nfloat g_moonFwd = 0.0;\nvec3 g_corona = vec3(1.0);\n// and the sun's: how much of its light a thin water cloud this far from it\n// sends on forward, the corona round it, and how far out from its limb this\n// ray is, for the iridescence the cloud's own edges pick out\nfloat g_sunFwd = 0.0;\nvec3 g_sunCorona = vec3(1.0);\nfloat g_sunLimb = 1.0;\n\n// The corona: light diffracted round the moon by a water cloud's droplets \u2014\n// a bluish-white aureole, a red-brown ring a couple of degrees out, then\n// fainter blue-green and red again, fading as it goes. Its size goes with\n// the droplets; this is a middling one. Ice clouds give a halo instead\nvec3 corona(float a) {\n  float d = a * 57.2958;\n  vec3 c = vec3(0.86, 0.92, 1.0);\n  c = mix(c, vec3(1.10, 0.55, 0.32), smoothstep(1.3, 2.2, d) * (1.0 - smoothstep(2.6, 3.4, d)));\n  c = mix(c, vec3(0.50, 0.95, 0.95), smoothstep(2.8, 3.5, d) * (1.0 - smoothstep(3.8, 4.4, d)));\n  c = mix(c, vec3(1.05, 0.50, 0.60), smoothstep(4.0, 4.6, d) * (1.0 - smoothstep(5.0, 5.8, d)));\n  return mix(vec3(1.0), c, exp(-d / 6.0));\n}\n\n// A small cloud drawn over the cumulonimbus (mask, tower and back are the\n// tower's cbMask, cbCol and cbBack). Lit as if the tower were not there, a\n// fragment over a tower dark against the sun came out a light chip pasted on\n// it. But a cloud in front of a backlit tower is in the tower's shadow, and\n// lit from behind like it: nearly the tower's own tone, a glow only at its\n// thinnest margin. In front of a lit tower it is lit by the same sun, under\n// less air, and differs from the mass behind it far less than from the sky\n//   thin  how thin the cloud is here, 1 at its margin\n//   glow  the lining's color\n#ifdef FEAT_CB\nvec3 overTower(vec3 c, float thin, float mask, vec3 tower, float back, vec3 glow) {\n  vec3 b = mix(tower * 0.92, glow, thin * thin * 0.40);\n  c = mix(c, b, mask * back);\n  return mix(c, tower, mask * (1.0 - back) * 0.35);\n}\n#endif\n\n// cloud color (lighting shared by every plane layer)\nvec3 cloudColor(float den, float lit, float thick, float dayF, float nightF, float sunsetF,\n                float flash, float gloom, float darkMul, vec3 cloudSun, float alt) {\n  vec3 ambient, glow, sun, shade, moon, leaden;\n  float diffuse;\n  cloudLight(dayF, nightF, sunsetF, cloudSun, alt, ambient, glow, sun, shade, moon, leaden, diffuse);\n  // under overcast, weaken the lit/shadow contrast, the base shadow, and the\n  // silver lining together\n  float litE = lit * (1.0 - diffuse * 0.75);\n  // the lit face\n  vec3 c = ambient + glow + sun * (0.42 + 0.45 * litE);\n  // shadow from thickness: sink smoothly into the shade as thickness increases\n  float sh = thick * (0.62 - diffuse * 0.28) * darkMul;\n  sh *= 0.75 + 0.25 * (1.0 - litE);   // the sun-facing side has a shallower shadow\n  c = mix(c, shade, clamp(sh, 0.0, 0.85));\n  // night: a faint glow from moonlight\n  c += moon * (0.3 + 0.4 * litE);\n  // and near the moon, a thin cloud lit through from behind: the moon turns\n  // the cloud in front of it into a lamp, bright at its thin edges while\n  // the thick cores stand dark against it \u2014 colored by the corona on a\n  // water cloud, plain on an ice one (alt 1)\n  // (each compiled only into the variants with a light there to carry \u2014\n  // see FEATURE.MOONLIT and FEATURE.IRIDESCENCE)\n  float through = (1.0 - clamp(thick, 0.0, 1.0) * 0.85) * (1.0 - den * 0.45);\n  c += vec3(0.80, 0.84, 0.92) * mix(g_corona, vec3(1.0), alt) * g_moonFwd * through;\n  // and near the sun, iridescence: the same diffraction by the droplets,\n  // but where the moon's corona is rings round the moon, the sun's shows as\n  // pastel pinks and greens laid along a thin cloud's edges. The droplets at\n  // a cloud's margin are small and freshly made, and smaller droplets throw\n  // the colors wider, so the band a patch shows follows how thin it is more\n  // than how far it is from the sun. Strongest on a mid-level water cloud,\n  // weaker on a low one, none on ice (alt 1), which gives a halo instead.\n  // Kept modest: what makes it vivid in a photograph is the sun hidden\n  // behind a roof, and here the sun is in the frame\n  float iriW = clamp(min(0.6 + 0.8 * alt, 2.0 - 2.0 * alt), 0.0, 1.0);\n  float sunFwd = g_sunFwd * iriW * (1.0 - gloom);\n  if (sunFwd > 0.0) {\n    // a fringe: neither the clear sky nor the cloud's thick core\n    float fringe = smoothstep(0.04, 0.30, den) * (1.0 - smoothstep(0.55, 0.95, den))\n                 * (1.0 - clamp(thick, 0.0, 1.0) * 0.6);\n    // the lookup angle swings with the density, back and forth through the\n    // corona's colored rings rather than wrapping, so no band ends in a seam\n    float phase = g_sunLimb * 1.5 + (1.0 - den) * 3.4 + thick * 0.8;\n    float dEff = 1.5 + 4.2 * abs(fract(phase) * 2.0 - 1.0);\n    vec3 iri = corona(dEff / 57.2958);\n    // right by the sun, the corona's own rings round it\n    iri = mix(g_sunCorona, iri, smoothstep(0.015, 0.05, g_sunLimb));\n    // and the cloud there is lit through from behind, as bright as the\n    // display goes: so the color goes in as a mix toward a bright pastel,\n    // not as light added on top, which only clips back to white. The\n    // corona's colors are already faded at these angles; the departure from\n    // white is drawn out again, normalized to keep the brightness\n    vec3 tint = iri / max(dot(iri, vec3(0.30, 0.59, 0.11)), 0.1);\n    tint = max(mix(vec3(1.0), tint, 2.2), 0.0);\n    float amt = clamp(sunFwd * fringe * through * 1.7, 0.0, 0.85);\n    c = mix(c, cloudSun * 0.94 * tint, amt);\n  }\n  // silver lining (the edge glows on the sun side \u2014 only with direct light)\n  float rim = den * (1.0 - den) * 4.0 * max(litE, 0.0) * (1.0 - diffuse);\n  c += cloudSun * rim * 0.35 * max(dayF, sunsetF * 0.5);\n  // severe-weather clouds: a torn, leaden grey\n  c = mix(c, leaden, gloom * 0.85);\n  // lightning flickers inside the cloud\n  c += flash * vec3(0.75, 0.8, 1.0) * (0.35 + den * 0.65);\n  return c;\n}\n";var clouds_default=`// \u2500\u2500 Clouds \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500
// cloud field density and lit-ness (x=density 0..1, y=lit-ness -1..1, z=raw density value)
// the difference against a resample shifted slightly toward the sun becomes lit/shadowed
//
// clear is the raw density at or below which the caller draws nothing at all \u2014
// the lower edge of whichever smoothstep its alpha is cut with. Below it the
// lit-ness is never looked at, so the resample is skipped; and where even the
// most the detail octaves could add would not lift the density past it, the
// detail is skipped too. Both are exact: fbm is a sum of texels in 0..1 under
// weights that total FBM_MAX, so that is a hard ceiling, not an estimate.
const float FBM_MAX = 0.96875;
vec3 cloudField(vec2 cuv, float churn, vec2 ldir, float edge, float ramp, float clear) {
  // shape evolution: the warp field itself drifts slowly, so the silhouette
  // crumbles and reassembles over time
  // (u_evo is integrated on the CPU side, so the offset doesn't jump even when the wind picks up)
  vec2 q = cuv + (0.30 + churn * 0.34) * vec2(
    fbm(cuv * 1.6 + u_evo),
    fbm(cuv * 1.6 - u_evo * 0.8)
  );
  // detail drifts at a different speed from the base, so edges erode and reform gradually.
  // rides u_evo rather than u_time: the CPU integrates it, so the phase
  // survives u_time's wrap, and the rate follows the wind like the rest of
  // the cloud motion (the factors reproduce the old u_time \xD7 0.026 / 0.017
  // at light wind)
  vec2 drift = vec2(u_evo * 0.33, -u_evo * 0.21);
  float base = fbm(q);
  float dmax = (base * 0.72 + FBM_MAX * 0.28 - 0.5) * 2.2 + 0.5;
  if (dmax <= clear) return vec3(0.0, 0.0, dmax);
  float detail = fbm(q * 3.3 + 17.0 + drift);
  float dcomb = (base * 0.72 + detail * 0.28 - 0.5) * 2.2 + 0.5;
  float den = smoothstep(edge - 0.01, edge + ramp, dcomb);
  float lit = 0.0;
  if (dcomb > clear) {
    vec2 ql = q + ldir * 0.16;
    float dl = fbm(ql) * 0.72 + fbm(ql * 3.3 + 17.0 + drift) * 0.28;
    // \xD74 saturates immediately into flat blocks of light and dark, so keep it gentle
    lit = clamp((dcomb - dl) * 2.5, -1.0, 1.0);
  }
  return vec3(den, lit, dcomb);
}

// Value noise with the blend done here rather than by the texture unit.
//
// vnoise lets the sampler's bilinear filter interpolate the lattice, and the
// filter's weights are not continuous: GPUs carry the position between two
// texels in a handful of bits (eight is common), so across one lattice cell
// the noise climbs in ~256 flat steps. Invisible in a cloud's texture \u2014 but
// the cumulonimbus raises its thrust, a function of azimuth alone, through a
// steep power, and each step became a jump in where the silhouette's edge
// sits: every column of the flank shifted on its own, and the edge broke up
// into vertical hairline streaks. Reading the four corners at their texel
// centers (vnoise of an integer point is exactly one texel) and mixing them
// in full float precision gives the same field without the staircase. The
// four corners come in one fetch, from a copy of the lattice with each
// texel's square of four in its channels (u_noiseQ, see noiseQuads) \u2014 the
// same 8-bit values the four reads of vnoise found.
//
// The staircase is in time as well. The storm's clock slides its reads
// along the lattice by a few thousandths of a cell a frame, so a filtered
// read sits still for several frames and then jumps a step \u2014 and the reads
// that ride the clock are the ones nothing else moves across a stretch of
// sky: a turret reads its thrust once, at its center, and the whole head
// jumped together, the crown rattling up in steps as it grew; the anvil's
// plate, fed by the same read, spread and shrank in steps a turret at a
// time; and the thrust per azimuth, its fine octaves crossing their steps
// fastest, flickered column by column down the flanks. So everything that
// rides the clock reads all four octaves here: across a frame the fine
// octaves' staircase hides under a pixel, but moving it is a jolt
float vnoiseHQ(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec4 q = NOISEQ_FETCH((i + 0.5) * NOISE_INV);
  return mix(mix(q.x, q.y, f.x), mix(q.z, q.w, f.x), f.y);
}
// The cumulus's own reading of the field: cloudField's, less one thing and
// with two more. x the raw density (dcomb), y the lit-ness, z the detail
// octaves as they stand, for the shading of the crown's florets.
// The detail is damped toward its mean inside a lump: added at full
// strength everywhere it frays the margins as it should, but where a lump
// is deep it also dug small pits through the middle of a sunlit crown,
// blue holes in the brightest part of the cloud. And no density is cut to
// an alpha here \u2014 the caller cuts the slab's two readings as one.
// Where even the most the detail could add leaves the density at or under
// clear, that most is returned instead (a bound: read it only as "at or
// under clear"), and the detail and lit-ness are not read
// The cumulus's lumps: one octave of the noise, coarse, cut soft \u2014 the
// one feature size a single octave has, placed as irregularly as noise is
// (see granular()). One texel read: a set of round blobs on a grid did the
// same at nine hashes a reading, the whole cost of the cumulus again
float cuLump(vec2 q) {
  return 0.28 + smoothstep(0.35, 0.80, vnoise(q * 0.9 + 31.7)) * 0.85;
}
// how much of the density the lumps carry, against the field's own
const float CU_ENV = 0.45;
// The cumulus's reading of the field. A noise field cut at one threshold
// meanders: it is sheets, streaks and fingers of cloud with blue lanes
// through them, and toward the horizon the perspective drew every one out
// into a streak pointing at the vanishing point. Real cumulus are separate
// lumps, each one rising bubble, with blue between them. So the density is
// part the field and part a set of lumps (cuLump), read on the field's own
// warped plane so their outlines are the field's and never smooth: where
// a lump stands the field is lifted into one compact cloud, between them
// it falls away to blue.
// x the raw density (cloudField's dcomb), y the lit-ness (only when lit is
// asked for: the base's reading needs none), z the detail octaves, for the
// florets the crown is shaded with. The detail is damped toward its mean
// inside a lump: at full strength everywhere it frays the margins as it
// should, but in a deep lump it also dug small pits through a sunlit
// crown, blue holes in the brightest part of the cloud.
// Where even the most the detail could add leaves the density at or under
// clear, that most is returned (a bound: read it only as "at or under
// clear"), and nothing more is read
// q is where on the warped plane this reading was taken, and w of the
// result the field's own part of the density (its estimate, the detail at
// its mean, where the early-out skipped the detail), for the readings the
// slab takes between its two planes.
// form is the broad shape of a backlit crown (see the cumulus), only when lit is
// asked for: the detail's coarse octaves, a few soft folds to a lump, and a little
// of the lump's own rise away from the sun. About zero on average.
vec4 cuField(vec2 cuv, float churn, vec2 ldir, float edge, float clear, bool lit, out vec2 q, out float form) {
  form = 0.0;
  q = cuv + (0.30 + churn * 0.34) * vec2(
    fbm4(cuv * 1.6 + u_evo),
    fbm4(cuv * 1.6 - u_evo * 0.8)
  );
  float lump = cuLump(q);
  float base = fbm(q);
  float fmid = (base * 0.64 + 0.47 * 0.36 - 0.5) * 2.2 + 0.5;
  float dmax = mix((base * 0.64 + FBM_MAX * 0.36 - 0.5) * 2.2 + 0.5, lump, CU_ENV);
  if (dmax <= clear) return vec4(dmax, 0.0, 0.47, fmid);
  float inner = smoothstep(edge + 0.08, edge + 0.30, mix(fmid, lump, CU_ENV)) * 0.8;
  vec2 drift = vec2(u_evo * 0.33, -u_evo * 0.21);
  float fold;
  float det = fbmCoarse(q * 3.3 + 17.0 + drift, fold);
  float field = (base * 0.64 + mix(det, 0.47, inner) * 0.36 - 0.5) * 2.2 + 0.5;
  float dcomb = mix(field, lump, CU_ENV);
  if (!lit || dcomb <= clear) return vec4(dcomb, 0.0, det, field);
  // the lit-ness: the field read again shifted toward the sun, and the
  // lumps' own slope that way (as the field's difference would have it)
  vec2 ql = q + ldir * 0.16;
  float dl = fbm(ql) * 0.64 + mix(fbm(ql * 3.3 + 17.0 + drift), 0.47, inner) * 0.36;
  float dfield = (base * 0.64 + mix(det, 0.47, inner) * 0.36) - dl;
  float lumpL = cuLump(ql);
  form = (fold - 0.5) * 2.3 + (lump - lumpL) * 0.8;
  return vec4(dcomb, clamp(mix(dfield * 2.2, lump - lumpL, CU_ENV) * 1.2, -1.0, 1.0), det, field);
}
// \u2500\u2500 The fibres a thin margin comes apart into \u2500\u2500
// Cloud thinning into dry air under a shear is drawn out into fibres along
// the wind, and in the thinnest of it a ripple of cloudlets runs across them.
// This is their texture, for a cumulus's margin, in
// two steps, so that the stretches of a margin that do not fray cost one read.
// cuFrayBend at p, on the layer's plane (x along the wind): a slow noise, the
// bend the fibres take. cuFray from it: which stretches fray, 0 none (the
// outline as soft as its ramp left it) to 1. cuFibre then the rest, given that
// bend and a pixel's footprint on the plane (planeFoot): x the fibres (0 to 1,
// the mean 0.5), y how much of them the pixel can hold, z the ripple, if
// asked for and held (the mean 0.5).
// Read at full precision (vnoiseHQ) and not on the field's warped plane: on
// the warp, whose reads move in 8-bit steps, fibres this fine stair-stepped
// along their length and jittered as the warp moved. So they take a bend of
// their own: slow, turning them some tens of degrees over a lump and drawing
// them together and apart across the wind, with two waves along them whose
// phase it moves (no reads, so a strand curves within its own length).
// Straight, they were a comb, or a curtain. Three octaves, each at its own
// small angle and each the longer against its width the finer it is, so
// strands run long and cross a little. An octave is held only where the pixel
// can hold it, across its fibres and along them, from two pixels a fibre to
// five, and goes to its mean under that, so none is finer than a pixel to
// sparkle as it drifts; and what is left is scaled back up, so a wide view
// keeps its coarser fibres at full contrast rather than its margins going to a
// flat glow.
// The noise's long cells would end in lines straight across the fibres, a
// woven look, so its rows are slid along each other (CU_FLAT): they end staggered
#define CU_FLAT(v) (vec2((v).x + 0.38 * (v).y, (v).y))
float cuFrayBend(vec2 p) {
  return vnoiseHQ(vec2(p.x * 1.05, p.y * 1.25 - u_evo * 0.014) + vec2(23.1, 88.3)) - 0.5;
}
float cuFray(float bend) {
  return smoothstep(-0.08, 0.22, bend);
}
vec3 cuFibre(vec2 p, vec2 fw, float b2, bool ripple) {
  vec2 u = vec2(p.x, p.y + b2 * 1.45 + 0.05 * sin(p.x * 3.3 + p.y * 1.7 + b2 * 11.0) + 0.012 * sin(p.x * 9.1 - p.y * 4.3 + b2 * 23.0));
  const vec2 f0 = vec2(1.2, 17.0), f1 = vec2(2.0, 47.0), f2 = vec2(3.2, 125.0);
  float h0 = smoothstep(2.0, 5.0, min(1.0 / (f0.x * fw.x), 1.0 / (f0.y * fw.y)));
  float h1 = smoothstep(2.0, 5.0, min(1.0 / (f1.x * fw.x), 1.0 / (f1.y * fw.y)));
  float h2 = smoothstep(2.0, 5.0, min(1.0 / (f2.x * fw.x), 1.0 / (f2.y * fw.y)));
  vec3 w = vec3(0.26, 0.38, 0.46) * vec3(h0, h1, h2);
  float v = 0.0;
  if (h0 > 0.0) v += w.x * (vnoiseHQ(CU_FLAT(mat2(0.990, 0.139, -0.139, 0.990) * u * f0) + vec2(17.3, 9.1)) - 0.5);
  if (h1 > 0.0) v += w.y * (vnoiseHQ(CU_FLAT(mat2(0.994, -0.105, 0.105, 0.994) * u * f1) + vec2(34.6, 18.2)) - 0.5);
  if (h2 > 0.0) v += w.z * (vnoiseHQ(CU_FLAT(mat2(0.984, 0.176, -0.176, 0.984) * u * f2) + vec2(51.9, 27.3)) - 0.5);
  v *= 0.62 / sqrt(max(dot(w, w), 0.015));
  // the ripple: crests across the flow, long and bent along their own length,
  // turned off the fibres' square (a lattice on their axes drew square-ended
  // dashes along each fibre, and crests ruled straight a woven cloth)
  float r = 0.0;
  if (ripple) {
    const vec2 r0 = vec2(58.0, 5.0);
    float k0 = smoothstep(2.0, 5.0, min(1.0 / (r0.x * fw.x), 1.0 / (r0.y * fw.y)));
    if (k0 > 0.0) r = k0 * (vnoiseHQ(CU_FLAT(mat2(0.91, 0.42, -0.42, 0.91) * vec2(p.x + b2 * 0.7, u.y) * r0) + vec2(53.1, 29.7)) - 0.5);
  }
  return vec3(0.5 + v, smoothstep(0.0, 0.5, h0 + h1), 0.5 + r * 1.3);
}
// How far a ray looks into the sun, as a cloud's lighting sees it: 1 for a
// cloud standing in front of the disc, fading out by thirty-five degrees off
// it \u2014 past that the face turned to the eye is the sun's side or its flank.
// squash shrinks the vertical part of the separation before it is measured.
// A tall cloud with a low sun behind it is backlit all the way up, not just
// where it covers the disc: its head, thirty degrees above a sun on the
// horizon, still shows the eye its shadowed face. Only a sun that is up and
// not taken by an overcast can light anything from behind.
// sunApart is the angle that is reckoned in, backGate whether a sun can
// backlight at all; the tower reads both to carry its backlight further
// round the sky than a small cloud's (see the cumulonimbus)
float sunApart(vec3 rd, vec3 sunDir, float squash) {
  vec3 a = normalize(vec3(rd.x, rd.y * squash, rd.z));
  vec3 b = normalize(vec3(sunDir.x, sunDir.y * squash, sunDir.z));
  return acos(clamp(dot(a, b), -1.0, 1.0));
}
float backGate(vec3 sunDir) {
  return smoothstep(-0.05, 0.03, sunDir.y) * (1.0 - smoothstep(0.55, 0.95, u_cover));
}
float backlit(vec3 rd, vec3 sunDir, float squash) {
  return (1.0 - smoothstep(0.26, 0.60, sunApart(rd, sunDir, squash))) * backGate(sunDir);
}

// Everything from here to the anvil's plate is the cumulonimbus's alone, and
// compiled only into the variants that draw one (FEAT_CB) \u2014 save the storm's
// scale and clock, which the rain shafts read as well
#ifdef FEAT_CB
// A cluster of round lobes read as a pack of bubbles as well as a sum (the
// mammatus's pouches; the tower's lobes are lobes of their own, lobeCell).
// blobs() adds its spheres up, which is what a silhouette wants: the edge of a
// sum is a chain of arcs. But a sum has no front or back, and shading it gives
// smoke, not cauliflower. Read the same spheres as a pack instead \u2014 at each
// point the dome standing tallest is the one on top \u2014 and every lobe gets a
// normal of its own, meeting its neighbors in a crease.
//   x   the same sum blobs() returns, so the silhouette is unchanged
//   yz  the sideways part of the top dome's unit normal
//   w   the top dome's height
vec4 blobPack(vec2 p, float radius) {
  vec2 ip = floor(p), fp = fract(p);
  float sum = 0.0;
  vec3 top = vec3(0.0);
  float wsum = 1e-6;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 o = vec2(hash12(ip + g), hash12(ip + g + 31.7));
      float r = radius * (0.60 + 0.70 * hash12(ip + g + 7.3));
      vec2 d = g + o - fp;
      float q = max(1.0 - dot(d, d) / (r * r), 0.0);
      sum += q * q;
      // not a hard max: weighting each dome by the square of its height
      // lets the tallest win while rounding the crease where two meet. A
      // hard max (or a steep power) cuts the pack into a polygonal net, and
      // the fine octave reads as hammered metal or reptile skin
      float h = r * sqrt(q);
      float wt = h * h;
      top += vec3(-d / r, h) * wt;
      wsum += wt;
    }
  }
  return vec4(sum, top / wsum);
}

// The tower's lobes are not spheres. Read off a sum of perfect circles, every
// lobe was shaded as one: its outline a clean arc, and its rim drawn as a
// line \u2014 a sphere's term q\xB2 climbs straight out of nothing at its rim, so the
// face's tilt changed its rate there in a step, and the pack's normal
// (blobDome's) swung from flat to its full outward lean over the last few
// hundredths of the radius, a pixel or two. Up close, and wherever a big lobe
// overhung the one behind, the eye saw balls pressed into one another: a
// clean circular seam, stair-stepped on the pixels, a dark crescent along it
// where the rim leaned away from the sun, a smooth dome inside. A real lobe is
// a cauliflower's floret: its rim swells into smaller bulges and tucks in
// between them, no two alike, and its light dies away over its margin with no
// edge anywhere.
//
// So each lobe's outline is pushed in and out round its middle \u2014 two, three
// and five swellings at once (the second, third and fifth harmonics of the
// bearing, each turned by a phase of its own, together at most a quarter of
// the radius), so no two lobes are alike and none is round. The swellings
// are the rim's: faded in from nothing at the middle, where a bearing has no
// meaning \u2014 swelling there too, a lobe's crown came to a point the light
// picked out as a pinwheel. The face's slope, which is all the shading reads,
// is taken off q\xB3 rather than q\xB2, and leaves the rim with neither a value nor
// a turn of the face to show: it dies away into the margin, and the lobe is
// modelled by the light alone.
//
// The lobes stand where the spheres stood: the tower's outline was shaped
// round them over many rounds, and laid out afresh the same envelope came
// up with new peaks. Their swellings must keep inside the 3\xD73 cells read \u2014
// a lobe reaching past a whole cell from its middle is cut off along the
// cell two away \u2014 so no lobe is drawn wider than 0.795 (its widest bulge
// then reaches 0.99). The few largest are drawn that much smaller: left
// round instead, they were the very discs this is rid of, and big ones
// most of all. The sum is brought back to the mean and spread the spheres'
// had (lobeNorm, measured over the plane at the sizes the tower reads),
// so every threshold that reads it keeps its meaning.
//   x   q, how far inside the lobe (0 outside)
//   yz  q's gradient in p, uphill toward the middle
//   w   the lobe's radius along this bearing
vec4 lobeCell(vec2 c, vec2 g, vec2 fp, float radius, out vec2 d) {
  vec3 h = vec3(hash12(c), hash12(c + 31.7), hash12(c + 7.3));
  d = g + h.xy - fp;
  float r = min(radius * (0.60 + 0.70 * h.z), 0.795);
  float r2 = r * r;
  float dd = dot(d, d);
  // (the swellings reach out to 1.283 of the radius at most \u2014 the three
  // harmonics' weights against phases of at most a half each way \u2014 so the
  // lobe is let go only past that. Let go at 1.245, as it was, the widest
  // swellings were cut off along a circle: a step in the sum, which the
  // shading drew as a hard, stair-stepped arc across the face)
  if (dd >= r2 * 1.65) return vec4(0.0);
  // (the swellings' phases, stirred out of the three hashes the lobe has)
  vec3 a = fract(h * vec3(41.31, 27.17, 33.71) + h.zxy * 13.7) - 0.5;
  float ir = inversesqrt(dd + 1e-12);
  float rho = dd * ir;
  vec2 u = d * ir;
  // (cos k\u03B8, sin k\u03B8) for k = 2, 3, 5, by complex products of the bearing
  vec2 e2 = vec2(u.x * u.x - u.y * u.y, 2.0 * u.x * u.y);
  vec2 e3 = vec2(e2.x * u.x - e2.y * u.y, e2.x * u.y + e2.y * u.x);
  vec2 e5 = vec2(e3.x * e2.x - e3.y * e2.y, e3.x * e2.y + e3.y * e2.x);
  float b = 0.12 * dot(e2, a.xy) + 0.18 * dot(e3, a.yz) + 0.10 * dot(e5, a.zx);
  // and how it turns along the bearing, for the slope
  float db = 0.24 * dot(vec2(-e2.y, e2.x), a.xy) + 0.54 * dot(vec2(-e3.y, e3.x), a.yz)
           + 0.50 * dot(vec2(-e5.y, e5.x), a.zx);
  float k2 = 0.16 * r2;
  float iK = 1.0 / (dd + k2);
  float sF = dd * iK;
  float R = r * (1.0 + b * sF);
  float iR = 1.0 / R;
  float iR2 = iR * iR;
  float q = 1.0 - dd * iR2;
  if (q <= 0.0) return vec4(0.0);
  // q's gradient: the radius's turn along the bearing and its growth out
  // from the middle each lean the slope off the straight line to it
  float dRa = r * db * sF;
  float dRr = r * b * 2.0 * rho * k2 * iK * iK;
  vec2 gq = 2.0 * iR2 * (u * (rho - dd * dRr * iR) - vec2(-u.y, u.x) * (rho * dRa * iR));
  return vec4(q, gq, R);
}
// The sum's gain and offset (x, y) at a scale of this radius, and its
// slope's gain (z), which brings the slopes back to the spheres' spread so
// the faces lean as far as they did
vec3 lobeNorm(float radius) {
  float x = radius - 0.72;
  float k = 0.7086 + 0.4381 * radius;
  return vec3(k, 0.0206 + x * (0.40 + 1.78 * x), k * 3.20 / radius);
}
// The sum of a scale's lobes, as blobs() is of its spheres (what the outline
// is cut from, and what the shadows and the cut against floating pieces read)
float lobesS(vec2 p, float radius) {
  vec2 ip = floor(p), fp = fract(p);
  float sum = 0.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 d;
      float q = lobeCell(ip + g, g, fp, radius, d).x;
      sum += q * q;
    }
  }
  vec3 nm = lobeNorm(radius);
  return sum * nm.x + nm.y;
}
// \u2500\u2500 The lobes as a pack \u2500\u2500
// Read as a sum, the lobes are a smooth surface: it swells over each lobe
// and dips into a soft valley where two meet, and its slope turns the face
// toward or away from the sun. Shaded that way the tower was putty \u2014 a few
// big, smooth lumps under airbrushed gradients, the lobes' boundaries
// showing only as the soft valleys between them, nothing at all smaller
// than the finest octave a pixel or two across, and that octave far from a
// pixel across once the tower stood large on the screen. A cumulus head is
// not that. It is a cauliflower: florets on florets, each crowding the
// next, and where one meets the one beside it there is no valley but a
// fold, its light changing all at once \u2014 the bright top of a floret laid
// against the shaded underside of the one above it, a crisp line drawn by
// the light alone, at every scale down to what the eye can separate.
//
// So the same lobes are read as a pack as well: at each point the lobe in
// front wins, and lends the face its own normal (a sphere's, -d/R, flattened
// a little \u2014 a floret is a bulge, not a ball), so where one lobe gives way
// to the next the face turns over at once. Which lobe is in front is a
// score: how far inside it the point is (R\xB7q, which climbs out of its rim
// at a finite slope, so the change-over between two lobes has a width that
// can be set), raised on a lobe's upper half and lowered on its lower one
// (PACK_TILT). A cauliflower's flank leans back as it climbs, so the lower
// floret stands in front of the one above it and its rounded top cuts
// across that one's shaded underside: the folds come out as arcs bowed
// upward, scallop over scallop, not as the straight creases between equal
// circles that read as a tortoise shell. And the change-over is a softmax
// whose width kc is a pixel or so on the screen, passed in by the caller in
// p's own units: the fold is as crisp as the screen can draw it, and
// antialiased \u2014 never a step that falls between two pixels.
//
// Where no lobe stands \u2014 a gap between them, or past a lobe's rim \u2014 the
// floor of the pack wins: the cloud deeper in, seen through the gap, facing
// the eye. How deep the point lies in the pack (z: 1 in a gap, falling from
// a lobe's rim to nothing at its middle as (1 \u2212 q)\xB2) is how much of it is a
// recess, which sees less of the sky and less of the sun. Only gently
// inside a lobe: darkened hard round every rim, the lobes came out as balls
// each ringed in grey.
//   x   (lobePack's return) the sum lobesS reads, for the silhouette
//   pack.xy  the sideways part of the front lobe's normal, in p's axes
//   pack.z   how deep in the pack: 1 in a gap, 0 at a lobe's middle
//   pack.w   how high the front lobe stands there, as a sphere's height
//            (0 in a gap), where its shadow ray starts (lobeShadow)
// up is the screen's up in p's axes (the tower's dirc), for the tilt
const float PACK_TILT = 0.55;
const float PACK_FLAT = 0.82;
// one lobe into the softmax, kept relative to the best score so far. Its
// weight is also eased in from nothing over its first three folds' worth
// of score: at its rim a lobe's score meets the floor's, and taken at full
// weight there it went from half the say to none at all as the rim passed \u2014
// its lean dropped by half in a pixel, a step in the light the folds'
// width did not smooth, and as the lobes drift it crawled, a pixel at a time
void packAdd(inout vec4 acc, inout float ws, inout float mx, float sc, vec4 v, float kc) {
  float s = min(sc / (3.0 * kc), 1.0);
  if (sc > mx) {
    float e = exp((mx - sc) / kc);
    acc = acc * e + v * s;
    ws = ws * e + s;
    mx = sc;
  } else {
    float e = exp((sc - mx) / kc) * s;
    acc += v * e;
    ws += e;
  }
}
float lobePack(vec2 p, float radius, float kc, vec2 up, out vec4 pack) {
  vec2 ip = floor(p), fp = fract(p);
  float sum = 0.0, mx = 0.0, ws = 1.0;
  vec4 acc = vec4(0.0, 0.0, 1.0, 0.0);
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 d;
      vec4 l = lobeCell(ip + g, g, fp, radius, d);
      sum += l.x * l.x;
      if (l.x > 0.0) {
        float iR = 1.0 / l.w;
        packAdd(acc, ws, mx, l.w * l.x * (1.0 + PACK_TILT * clamp(-dot(d, up) * iR, -1.0, 1.0)),
                vec4(-d * (iR * PACK_FLAT), (1.0 - l.x) * (1.0 - l.x), l.w * sqrt(l.x)), kc);
      }
    }
  }
  pack = acc / ws;
  vec3 nm = lobeNorm(radius);
  return sum * nm.x + nm.y;
}
// The florets below the finest lobes: the same pack, of round buds, one to
// a cell anywhere in it and up to a cell across (so the 3\xD73 cells round the
// point are all that can reach it). Kept as loose as that: held near their
// cells' middles, and four cells read instead of nine, the buds stood on a
// lattice, and the face came out quilted \u2014 a waffle of rows and columns.
// Shading only \u2014 the silhouette has its grain \u2014 and only as many octaves of
// them as the screen can hold (see the caller): a tower drawn large gets
// more of them, not bigger ones.
vec3 budPack(vec2 p, float kc, vec2 up) {
  vec2 ip = floor(p), fp = fract(p);
  float mx = 0.0, ws = 1.0;
  vec4 acc = vec4(0.0, 0.0, 1.0, 0.0);
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec3 h = hash32(ip + g);
      vec2 d = g + h.xy - fp;
      float R = 0.70 + 0.30 * h.z;
      float iR = 1.0 / R;
      float q = 1.0 - dot(d, d) * iR * iR;
      if (q > 0.0) {
        packAdd(acc, ws, mx, R * q * (1.0 + PACK_TILT * clamp(-dot(d, up) * iR, -1.0, 1.0)),
                vec4(-d * (iR * PACK_FLAT), (1.0 - q) * (1.0 - q), 0.0), kc);
      }
    }
  }
  return acc.xyz / ws;
}

#ifdef FEAT_CBVOL
// (The volumetric tower's florets: the same pack, its buds' places and sizes
// read out of the lattice's squares of four rather than hashed \u2014 three of
// one texel's four corners, the texel taken two cells apart so no two
// buds share one. A third of the arithmetic of hash32, nine times a pixel
// for each octave; the 8-bit places are fixed for a bud, so nothing steps)
vec3 budPackQ(vec2 p, float kc, vec2 up) {
  vec2 ip = floor(p), fp = fract(p);
  float mx = 0.0, ws = 1.0;
  vec4 acc = vec4(0.0, 0.0, 1.0, 0.0);
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec3 h = NOISEQ_FETCH(((ip + g) * 2.0 + 0.5) * NOISE_INV).xyz;
      vec2 d = g + h.xy - fp;
      float R = 0.70 + 0.30 * h.z;
      float iR = 1.0 / R;
      float q = 1.0 - dot(d, d) * iR * iR;
      if (q > 0.0) {
        packAdd(acc, ws, mx, R * q * (1.0 + PACK_TILT * clamp(-dot(d, up) * iR, -1.0, 1.0)),
                vec4(-d * (iR * PACK_FLAT), (1.0 - q) * (1.0 - q), 0.0), kc);
      }
    }
  }
  return acc.xyz / ws;
}
#endif

// The middle lobes' folds wander at the florets' scale. A fold between two
// lobes is where one's rim passes in front of the other, and drawn off the
// lobes alone it was the arc of a circle a hundred pixels long when the
// tower stood near \u2014 a smooth, ruled seam across the face. A real lobe's rim
// is its florets' outlines, so the point the middle lobes are read at is
// pushed about by two octaves of noise at about the florets' sizes, a
// twentieth of a lobe at most: the fold, and the outline the same lobes cut,
// come out bumpy. Read in the lobes' own drifting frame (wq), so the bumps
// travel with them rather than the lobes sliding through a fixed ripple
vec2 lobeWobble(vec2 wq) {
  return (vec2(vnoise(wq * 7.0 + 3.1), vnoise(wq * 7.0 + 41.7)) - 0.5) * 0.06
       + (vec2(vnoise(wq * 15.0 + 9.3), vnoise(wq * 15.0 + 27.1)) - 0.5) * 0.03;
}

// The shadows the lobes cast on one another. The pack's normals say which
// way each lobe faces, but a cauliflower in the sun is modelled as much by
// what each floret throws on the one under it: a high sun leaves a pool of
// shade under every bulge, a raking one a crescent in its lee. So a ray is
// sent from the point toward the sun \u2014 from the height the front lobe stands
// to there (h0, from lobePack; nothing in a gap) \u2014 and tried against the
// lobes round it as the spheres they nearly are (their middles and radii as
// lobeCell lays them, without the swellings, which a shadow does not need).
// A lobe the ray starts inside or on is the one it stands on, whose own
// turn the normal has already taken; one it passes through, ahead of it,
// hides the sun. How deep the ray goes into a lobe softens the shadow's
// edge, over about a twelfth of the lobe's radius \u2014 a crisp edge, but never
// one a pixel can fall between on the lobes this is read for.
//   L  the sun in p's axes: across the face (xy) and out of it (z)
float lobeShadow(vec2 p, float radius, float h0, vec3 L) {
  vec2 ip = floor(p), fp = fract(p);
  float sh = 0.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 c = ip + g;
      vec3 h = vec3(hash12(c), hash12(c + 31.7), hash12(c + 7.3));
      float r = min(radius * (0.60 + 0.70 * h.z), 0.795);
      vec3 oc = vec3(fp - g - h.xy, h0);
      float b = dot(oc, L);
      float cc = dot(oc, oc) - r * r;
      float ir2 = 1.0 / (r * r);
      if (b < 0.0 && cc > 0.05 * r * r) {
        sh = max(sh, smoothstep(0.0, 0.45, (b * b - cc) * ir2) * smoothstep(0.05, 0.40, cc * ir2));
      }
    }
  }
  return sh;
}

#endif
`;var cumulonimbus_default="// How much of the sky a cumulonimbus takes up, from how far off it stands\n// (0 close, 1 far on the horizon): the factor its elevations and azimuths\n// are read at, so the same towers stand larger or smaller. 1 at the middle\n// distance, 0.65, the rest of the storm was drawn at \u2014 exactly, so the\n// default sky is untouched \u2014 a half close by and 3.5 far off, through a\n// curve that takes the near half slowly and the far half fast (angular\n// size goes as one over the distance)\nfloat cbScale(float d) {\n  return exp(0.8515 * (exp(2.585 * (d - 0.65)) - 1.0));\n}\n\n// The storm's clock: how far its thrust's noise has drifted. A tower is\n// born where the drift raises the mass over the cut, grows as it climbs,\n// spreads its anvil while it stands at the tropopause, and decays as the\n// drift carries the mass down again \u2014 so this is the clock every tower\n// lives by, each at its own stage of the same drift. It runs at the speed\n// the storm always drifted at, so every clock lays the sky out where it\n// always stood: run at half that, with an offset that kept only the\n// opening sky in place, every other clock moved, and a tower that stood\n// square in front of a setting sun was gone from it, a low bank in its\n// place. CB_LAG is how far back a tower's past is read: what it was doing\n// a little while ago says whether it is growing or dying, how long its\n// anvil has been spreading, and whether an anvil it fed has been cut loose\nfloat cbClock() { return u_evo * 0.12; }\nconst float CB_LAG = 0.25;\n\n// How much of the storm stands, from the amount of cumulonimbus: 1 for any\n// real amount, falling to nothing as the amount runs out. The towers' size\n// barely depended on the amount \u2014 the thrust is the noise's, the amount\n// only its gain \u2014 so as a scene with a storm eased into one without, the\n// towers stood nearly whole until the amount fell past the gate below which\n// none is drawn, and went in a frame: whatever was left of them, and the\n// skirt round their feet a little before. So the towers sink into their\n// base as this falls (and rise out of it as it climbs), and the last of them\n// thins away: nothing is left to see by an amount of 0.03, long before the\n// gate. Read straight off the amount, from a third, where a storm is a\n// storm: an eased amount leaves 0 fast and arrives at 0 slowly, so read\n// off its logarithm the storm took the seconds a falling amount spends\n// near nothing to go, and a frame or two to come\nfloat cbLive() {\n  return smoothstep(0.0, 0.30, u_low.w);\n}\n\n#ifdef FEAT_CB\n// How high a cumulonimbus's thrust carries it: the height y solving\n// rise \u2212 (y + 0.6y\xB2) \u2212 1 = 0, the thrust's own reach before anything shapes it\nfloat cbReach(float rise) {\n  return (sqrt(1.0 + 2.4 * max(rise - 1.0, 0.0)) - 1.0) / 1.2;\n}\n// ...and how high it stands on screen. The reach rises with the thrust as a\n// parabola does with its axis, so read straight off it a tower's skyline\n// across azimuth was a cone: every azimuth stood a little lower than the\n// one inside it, and the cloud tapered to a spire half again as tall as it\n// was wide \u2014 where a real cumulonimbus, seen from a few tens of kilometres,\n// is a mountain at least as wide as it is tall, its flanks standing steep\n// and bulging nearly to the top before they round over into a broad crown.\n// So the reach is bent through a curve that climbs twice as fast at the\n// foot and flattens as it nears the tropopause: low towers keep their\n// height, a big one's flanks steepen, and everything near the top is\n// gathered into one broad crown just under the ceiling (which still caps\n// it \u2014 see the tropopause in main). The towers stand lower for it, their\n// heads a quarter to a third of the way up the sky. What gets past the\n// bend climbs on slowly, so a strong tower still reaches the ceiling\nfloat cbShape(float y, float ceil) {\n  float hs = ceil * 1.1;\n  float x = y * 0.70;\n  float u = 1.0 - min(x / hs, 1.0);\n  return hs * (1.0 - u * u) + 0.25 * max(x - hs, 0.0);\n}\n// the inverse, for what still reasons in the bare reach (the tower's turn,\n// in the shading)\nfloat cbUnshape(float h, float ceil) {\n  float hs = ceil * 1.1;\n  float x = h < hs ? hs * (1.0 - sqrt(max(1.0 - h / hs, 0.0))) : hs + (h - hs) * 4.0;\n  return x / 0.70;\n}\n\n// Whether the storm can show along rd at all \u2014 false only where that is\n// certain from the gates in main, read here as they are read there (the\n// storm's scale, cbS; the tropopause, ceilN) and with a margin for the\n// rounding of reading them twice. A tower is drawn only over its base, less\n// the 0.03 the block reads down to, and no base stands under 0.12; the\n// veil hangs well above that; and the anvil's plate reaches no lower in the\n// sky than its own gate says (anvilPlate's, in main). Everything else the\n// block works out under the base \u2014 the thrust's mass and its two rings of\n// erosion, the tropopause's undulation, the skyline's turrets \u2014 is read for\n// a gate that then fails: in a framed shot the ground and the band of sky\n// over the horizon, under the towers, are a third or more of the frame\nbool cbPlateReach(vec3 rd, float cbS, float ceilN) {\n  if (ANVIL_AMOUNT <= 0.001 || rd.y <= 0.0) return false;\n  float tE = rd.y / max(length(rd.xz), 1e-4);\n  float D0 = sqrt(1.0 - ceilN * ceilN) / ceilN;\n  float elC = asin(ceilN) / cbS;\n  float pS = cos(elC) / (sin(elC) * cbS * D0);\n  float D = D0 * cbS;\n  float L = D0 * (0.50 + 0.75 * ANVIL_AMOUNT);\n  return tE * pS * (D + 0.25 * (1.5 * L + 0.3 + 0.45 * D)) > 0.80;\n}\nbool cbCanStand(vec3 rd, float cbS, float ceilN) {\n  return cbPlateReach(rd, cbS, ceilN)\n      || sin(clamp(asin(clamp(rd.y, -1.0, 1.0)) * cbS, -1.5707, 1.5707)) >= 0.085;\n}\n\n// The cells of a row of n round the sky (rowCell: laid out on the CPU, see\n// rowCenter in storm.ts, and read back by rowTurret below). Each holds a\n// turret at a jittered place in it; n need not be whole: the cells are a\n// whole cell wide but the last, which takes what is left over, and its\n// turret fades out as that runs to nothing \u2014 and back in, where it reaches\n// a whole cell, at the center and size a whole cell's would have\n\n// The skyline of a row of turrets standing side by side round the horizon,\n// the way a cumulonimbus's head is a cluster of them: how high the cloud\n// reaches at azimuth a. Each turret is a column with a domed head, sized on\n// screen so it stays a head however tall the column is, never a spire; its\n// flanks steepen as they fall but never go vertical \u2014 a vertical flank no\n// lobe can move sideways rules a straight line up the sky. The row is the\n// tallest of them at each azimuth, and where two meet the notch is rounded\n// over: a hard max leaves a V there that the lobes cut on down into a slot.\n//\n// How high a turret may go is the thrust's business, and it must be read at\n// the turret's own center: read per pixel, the height changes from one\n// column of pixels to the next and the cap is no longer round. One read per\n// turret is a constant across it, so it is read once a frame for every\n// turret, on the CPU, and looked up here (rowTurret; see storm.ts \u2014 read\n// through the texture filter here, it stepped in time with the storm's\n// clock, the whole head at once). The tower's row (row 1) raises the thrust\n// into a tower top as the thrust itself does, by the storm's gain, under the\n// tropopause cbShape gathers the crown under, a quarter higher (see the\n// turrets in main); the congestus skirt's (row 2) only needs the thrust's\n// two coarse octaves to say whether a tower is near, times the skirt's\n// height. Each grows and slumps on a clock of its own \u2014 by a quarter, not\n// more: a turret that drops to half its neighbors' height leaves the tallest\n// standing alone over the crown as a spire. All of that is the same for every\n// pixel of the turret, and comes worked out in the table.\n//   n0     turrets round the whole sky at the middle distance\n//   cosEl  how much screen a radian of azimuth spans at this elevation\n//   sc     the storm's scale (cbScale): n0\xB7sc turrets round the sky\n//\n// n0\xB7sc is rarely a whole number, so the row closes on itself through one\n// narrower cell (rowCell), its turret sized down with it \u2014 the count can\n// then change smoothly, as the storm draws nearer, without the row\n// jumping. Beside that cell one more turret is read, the one past it,\n// since it may hold next to nothing (turretStep is one turret)\n\n// Turret id's thrust as the CPU read it this frame (u_turrets, see\n// storm.ts, row 0), two bytes to a number: x its thrust, the full fbm4 at\n// its center; y the thrust as it stood CB_LAG ago (the coarse pair then,\n// the fine pair now)\nvec2 turretThrust(float id) {\n  vec4 t = TURRET_FETCH(vec2((id + 0.5) * TURRET_SLOTS_INV, (0.5 * TURRET_ROWS_INV)));\n  return vec2(t.x + t.y * (1.0 / 255.0), t.z + t.w * (1.0 / 255.0));\n}\n// The storm's thrust round the sky as the CPU read it this frame (u_turrets\n// from PROFILE_ROW, see stormProfile): the fbm4HQ round a circle that every\n// read of the thrust between the turrets used to take per pixel, on\n// PROFILE_SAMPLES azimuths, taken between the two either side of azw. Block 0\n// holds the thrust (x) and its past (y), block 1 the thrust eroded (x). The\n// bytes are mixed before they are put together, which is the same as mixing\n// the numbers\nvec4 cbProfileTexel(float i, float block) {\n  float r = floor(i * TURRET_SLOTS_INV);\n  float x = i - r * TURRET_SLOTS;\n  float row = PROFILE_ROW + block * (PROFILE_SAMPLES / TURRET_SLOTS) + r;\n  return TURRET_FETCH(vec2((x + 0.5) * TURRET_SLOTS_INV, (row + 0.5) * TURRET_ROWS_INV));\n}\nvec2 cbProfile(float azw, float block) {\n  float u = fract(azw * 0.1591549431) * PROFILE_SAMPLES;\n  float i = min(floor(u), (PROFILE_SAMPLES - 1.0));\n  vec4 t = mix(cbProfileTexel(i, block), cbProfileTexel(i < (PROFILE_SAMPLES - 1.5) ? i + 1.0 : 0.0, block), u - i);\n  return vec2(t.x + t.y * (1.0 / 255.0), t.z + t.w * (1.0 / 255.0));\n}\n// the storm's thrust at an azimuth (with the wind's offset, azw)\nfloat cbMass(float azw) { return cbProfile(azw, 0.0).x; }\n// Turret k of a row of n round the sky (k a whole number, counted on from\n// cell 0 any number of times round \u2014 rowCell's count), as the CPU laid it\n// out this frame: x its id, y its center in the row's own count (on k's side\n// of the seam, so distances to it can be taken straight), z how high it\n// stands, w how broad (its hash, 0..1); and aux its two hashes, for its\n// breadth and the depth it stands at. row 1 is the tower's, 2 the skirt's.\n// (The row is m cells to a turn, the narrow one included; k's turn is read\n// half a cell on, where a whole k can never round to the wrong side of it)\nvec4 rowTurret(float k, float n, float row, out vec2 aux) {\n  float m = ceil(n);\n  float wrap = floor((k + 0.5) / m);\n  float id = k - wrap * m;\n  float u = (id + 0.5) * TURRET_SLOTS_INV;\n  vec4 t = TURRET_FETCH(vec2(u, (row + 0.5) * TURRET_ROWS_INV));\n  vec4 h = TURRET_FETCH(vec2(u, (3.5 * TURRET_ROWS_INV)));\n  aux = row < 1.5 ? h.xy : h.zw;\n  return vec4(id, wrap * n + id + t.z + t.w * (1.0 / 255.0), (t.x + t.y * (1.0 / 255.0)) * 2.0, aux.x);\n}\n\n// one turret of the row (cell kk, read from c along it), laid onto the\n// skyline so far\nfloat turretStep(float sky, float kk, float c, float n, float row, float cell) {\n  float k = 0.6 * cell;\n  vec2 aux;\n  vec4 tr = rowTurret(kk, n, row, aux);\n  float R = (0.80 + 0.25 * tr.w) * cell;\n  float yk = tr.z;\n  float d = abs(c - tr.y) * cell;\n  // the head is a broad dome, nearly level across its middle, and the\n  // flanks steepen as they fall, down to half the turret's height at R \u2014\n  // where the body they share takes over \u2014 and past that steeply: a\n  // turret still standing where the three read move on would leave a\n  // straight slot\n  float u = d / R;\n  float t = u < 1.0 ? yk * (1.0 - 0.5 * u * u * u) : yk * 0.5 - (d - R) * 6.0;\n  float hm = clamp(0.5 + 0.5 * (t - sky) / k, 0.0, 1.0);\n  return mix(sky, t, hm) + k * hm * (1.0 - hm) * 0.5;\n}\nfloat turretRow(float a, float n0, float row, float cosEl, float sc) {\n  float n = n0 * sc;\n  float c = mod(a, 6.2831853) * n / 6.2831853;\n  float ic = floor(c);\n  float cell = 6.2831853 / n0 * cosEl;\n  float sky = 0.0;\n  for (int j = -1; j <= 1; j++) {\n    sky = turretStep(sky, ic + float(j), c, n, row, cell);\n  }\n  // and beside a narrow cell the one past it: in cell 0 the one two back,\n  // in the two cells before the seam the one two on. (Only while there\n  // is a narrow cell at all: at the middle distance there is none, and\n  // the row reads its three as it always did)\n  if (fract(n) > 0.0 && (c < 1.0 || c >= floor(n) - 1.0)) {\n    sky = turretStep(sky, c < 1.0 ? ic - 2.0 : ic + 2.0, c, n, row, cell);\n  }\n  return sky;\n}\n\n// One scale of lobes laid on a cumulonimbus's surface f (positive inside,\n// zero on the silhouette): n is the lobes' noise about its mean. The dents\n// may carve at full strength, but only so deep \u2014 a valley deep enough to\n// cut through leaves sky showing through the tower, or its head floating\n// over it. The swellings are kept weaker, and only close over the surface\n// they ride on, within band: a bump is the surface swelling, so it has the\n// surface under it, while a lobe the noise raised well clear of it has open\n// sky beneath wherever the noise dips between \u2014 the small grey turret\n// hanging detached over the tower. Laid scale by scale, a floret can only\n// sit on a lobe and a lobe only on the mass. lift scales the swellings\n// alone: where it is 0 the lobes only dent the surface\nfloat lobeLayer(float f, float n, float band, float dent, float lift) {\n  return f + max(min(n, 0.0), -dent) * (1.0 - smoothstep(0.0, 2.0 * dent, f))\n           + max(n, 0.0) * 0.60 * lift * smoothstep(-band, -0.02, f);\n}\n\n#ifdef FEAT_CBVOL\n// \u2500\u2500 The volumetric thunderhead (RendererOptions.cumulonimbus) \u2500\u2500\n//\n// The same towers the 2D field draws, standing where it puts them, but as a\n// body of cloud with depth: turrets that stand in front of and behind one\n// another, and lobes that are lumps in three dimensions shadowing one\n// another \u2014 found and lit by marching a ray into it, rather than painted\n// onto a silhouette.\n//\n// It is laid out in the storm's own sky (the one cbScale stretches the real\n// one into), in storm units \u2014 a radian of that sky: across the tower (x,\n// along the azimuth, from this pixel's column), up it (y, the sine of the\n// elevation, ty) and through it (z, away from the eye, from the ring the\n// towers stand on). The ray is marched through that depth at its own x and\n// y: a tower some tens of kilometres off is a few deep, and the outline it\n// shows is the one the 2D field gives it, so the anvil, the veil and the\n// shafts still meet it where they always did.\n//\n// The body is the 2D field's own turrets (turretRow's cells, thrusts and\n// clocks, read the same way), each now a round column standing at a depth\n// of its own with a head a little flatter than a ball, the neighbours\n// melted together as the 2D skyline's are, on the broad body the 2D tower\n// stands its turrets on, and the congestus skirt's turrets crowding its foot\n// a little nearer the eye. A distance to that surface, not a field in some\n// measure of its own: a lobe laid on it swells a steep flank as far as a\n// gentle head, and the march can step by it.\n\n// Value noise in three dimensions, two fetches of the lattice's squares of\n// four (u_noiseQ, see vnoiseHQ) a slice apart, blended here in full\n// precision: a surface found where a field crosses zero shows every step a\n// texture filter leaves in its blend, as contour lines round every lobe.\n// Slice z of the lattice is the 2D lattice shifted by z\xB7(113, 71), which\n// only comes back on itself 133 cells away\nfloat vnoise3(vec3 p) {\n  vec3 i = floor(p), f = p - i;\n  f = f * f * (3.0 - 2.0 * f);\n  vec2 uv = (i.xy + vec2(113.0, 71.0) * i.z + 0.5) * NOISE_INV;\n  vec4 q = mix(NOISEQ_FETCH(uv), NOISEQ_FETCH(uv + vec2(113.0, 71.0) * NOISE_INV), f.z);\n  return mix(mix(q.x, q.y, f.x), mix(q.z, q.w, f.x), f.y);\n}\n// ...and the same field through the texture filter: two fetches of the\n// filtered lattice (as vnoise reads it) a slice apart. The filter blends in\n// steps of a 256th of a cell, so where the surface's own place or light is\n// read off it the steps show (see above); but a march only asking how far\n// off the surface still is, or a tap read through a smoothstep many times\n// wider than a step, cannot tell the two apart \u2014 at a fraction of the cost\nfloat vnoise3f(vec3 p) {\n  vec3 i = floor(p), f = p - i;\n  f = f * f * (3.0 - 2.0 * f);\n  vec2 uv = (i.xy + f.xy + vec2(113.0, 71.0) * i.z + 0.5) * NOISE_INV;\n  return mix(NOISE_FETCH(uv).r, NOISE_FETCH(uv + vec2(113.0, 71.0) * NOISE_INV).r, f.z);\n}\n// ...and which way it climbs (yzw, per unit of p), from the same two\n// fetches and the slopes of the blend between them\nvec4 vnoise3d(vec3 p) {\n  vec3 i = floor(p), f = p - i;\n  vec3 u = f * f * (3.0 - 2.0 * f), du = 6.0 * f * (1.0 - f);\n  vec2 uv = (i.xy + vec2(113.0, 71.0) * i.z + 0.5) * NOISE_INV;\n  vec4 a = NOISEQ_FETCH(uv), b = NOISEQ_FETCH(uv + vec2(113.0, 71.0) * NOISE_INV);\n  vec4 q = mix(a, b, u.z), dq = b - a;\n  float x0 = mix(q.x, q.y, u.x), x1 = mix(q.z, q.w, u.x);\n  return vec4(mix(x0, x1, u.y),\n              vec3(mix(q.y - q.x, q.w - q.z, u.y), x1 - x0,\n                   mix(mix(dq.x, dq.y, u.x), mix(dq.z, dq.w, u.x), u.y)) * du);\n}\n\n// the coarsest lobes' size, in storm units: two or three to a turret's head\nconst float CBV_L0 = 0.090;\n// how far each scale of lobes swells the surface, as a share of its size\nconst float CBV_AMP = 0.80;\n// how far apart the turrets may stand in depth, and the skirt's in front\nconst float CBV_ZT = 0.26;\nconst float CBV_ZS = 0.10;\n// how much flatter than a ball a turret's head is, at the flattest\nconst float CBV_HEAD = 1.30;\n// how fast the broad body the turrets stand on rounds off through its\n// depth (its height falls by this times the depth squared): a ridge a\n// turret or so deep. Twice as deep, its smooth front stood out before the\n// turrets' feet all along the lower tower, a grey band ruled across it\nconst float CBV_BODYZ = 20.0;\n// the extinction the march's light sees: toward the sun, from the sky\n// overhead, and back along the eye's own ray\nconst float CBV_SIGL = 110.0;\nconst float CBV_SIGA = 9.0;\nconst float CBV_SIGV = 220.0;\n\n// The cauliflower: lobes on lobes, each scale half the size of the one\n// before. Each scale is billowed value noise, |2n \u2212 1|: rounded where the\n// noise is high or low and creased sharp where it crosses the middle \u2014 a\n// dome between two folds, which a sum of smooth noise is not (it swells and\n// sags as softly as it rises, and a face of it reads as putty). Centred on\n// its mean (0.30), so the surface swells and creases about the body rather\n// than inflating past it, and each scale swells only within its own reach\n// of the surface the coarser ones left: a floret sits on a lobe and a lobe\n// on the body, and none stands clear of it with sky beneath (lobeLayer's\n// rule, in three dimensions). Where no lobe may rise (lift: the anvil's\n// flat) they only crease.\n//\n// Only the two coarse scales are the surface itself. The field climbs as\n// steeply through every scale of lobes as through the first \u2014 each swells\n// by four fifths of its own size \u2014 so the finer scales' rims were cliffs a\n// march could not find to within a pixel without stepping a pixel at a\n// time, and taken as surface they sparkled along every rim and crawled\n// along the outline as they drifted, three scales of them five times over\n// what two did. The florets past them are the 2D tower's own (budPack),\n// laid on the light alone where the ray met the body (see the light).\n//\n// Each scale is laid on only where the screen can hold it, from two pixels\n// to five (fp: storm units to a pixel), so a scale never shimmers at the\n// size of a pixel. And the lobes evolve: each scale drifts slowly up the\n// tower, as a growing tower's lobes rise and roll over, and boils in place\n// \u2014 the noise slid through the depth, so lobes swell out of the face and\n// sink back into it \u2014 the finer the faster.\n//\n// What a scale swells by and where it has got to in its evolution are the\n// same for every read of the body a pixel makes, so they are set once per\n// pixel (cbLobeSetup): g_cbA the swell of each (the lobes' weight, the fade\n// and the size folded in), and g_cbE0..1 each one's drift. The second is\n// the first taken twice as fine with its axes turned (yzx), so up, which\n// is y in the first, is x in the second, and through, z, is y\nvec2 g_cbA;\nvec3 g_cbE0, g_cbE1;\n// Each scale is read where the point it lies over on the surface below it\n// is, not at the point itself: shifted back along the surface's outward\n// turn by how far off the surface the point is (g_cbU, in the lobes' noise,\n// a storm unit of shift for a storm unit of field: see the turrets in main).\n// Read where it stood, a lobe was a lump of the noise in three dimensions,\n// and the band it may swell in a lump's own size: where the noise ran high\n// some way out from a narrow crown but crossed its middle nearer in, the\n// lump stood clear of the crown with sky under it, and where it ran high in\n// a narrow streak it stood up off the crown as a finger. Read along the\n// surface's turn, each scale is a swelling of the surface itself, as high as\n// its noise says where it stands: a dome on the face under it, never apart\n// from it. (Only across and up the sky: through the depth, along the eye's\n// ray, a lump in front of a face only ever shows as a bump on it)\nvec3 g_cbU;\nvoid cbLobeSetup(float fp, float lobe) {\n  vec2 lam = CBV_L0 * vec2(1.0, 0.5);\n  g_cbA = CBV_AMP * lam * smoothstep(2.0, 5.0, lam / fp) * lobe;\n  // (rising a hundredth of a storm unit for every unit of evolution,\n  // whatever the scale; boiling faster the finer it is)\n  vec2 r = u_evo * 0.010 / lam;\n  g_cbE0 = vec3(0.0, -r.x, u_evo * 0.20);\n  g_cbE1 = vec3(-r.y, u_evo * 0.30, 0.0);\n}\n// the most the lobes can move the surface by, all told (the second scale\n// alone, for a march that has read the first)\nfloat cbLobeRest(float from) {\n  return 0.70 * (from < 0.5 ? g_cbA.x + g_cbA.y : g_cbA.y);\n}\n// one scale laid on the surface f: q is where in its noise, a its swell\nfloat cbLobe(float f, vec3 q, float a, float lift) {\n  float b = abs(2.0 * vnoise3(q) - 1.0) - 0.30;\n  return f + a * (b < 0.0 ? b : b * lift * smoothstep(-a, 0.0, f));\n}\n// (through the filter: for the march and the taps, see vnoise3f)\nfloat cbLobeF(float f, vec3 q, float a, float lift) {\n  float b = abs(2.0 * vnoise3f(q) - 1.0) - 0.30;\n  return f + a * (b < 0.0 ? b : b * lift * smoothstep(-a, 0.0, f));\n}\n//   f     the surface so far (storm units, > 0 inside)\n//   N     where in the lobes' noise (storm units)\n//   oct   how many scales to read (taps a long way off need one)\n//   win   how near the surface the caller can still tell one value from\n//         another: a tap reads its value through a smoothstep that far\n//         either side. Once the surface so far stands further than that\n//         from zero and the scales left can no longer bring it back, they\n//         would not change what the caller sees, and are not read \u2014\n//         exactly: a tap deep in the cloud or well out in the air reads\n//         only the coarse scale, or none\nfloat cbLobes3(float f, vec3 N, float lift, float oct, float win) {\n  if (oct < 0.5 || abs(f) > win + 0.70 * (g_cbA.x + g_cbA.y)) return f;\n  vec3 p = N * (1.0 / CBV_L0);\n  vec3 u = g_cbU * (1.0 / CBV_L0);\n  f = cbLobeF(f, p + u * clamp(f, -g_cbA.x, g_cbA.x) + g_cbE0, g_cbA.x, lift);\n  if (oct > 1.5 && g_cbA.y > 0.0 && abs(f) < win + 0.70 * g_cbA.y) {\n    p = (p + u * clamp(f, -g_cbA.y, g_cbA.y)).yzx * 2.03 + vec3(17.3, 9.1, 5.7);\n    f = cbLobeF(f, p + g_cbE1, g_cbA.y, lift);\n  }\n  return f;\n}\n\n// One turret of a row, read as turretStep reads it (the same cell, height\n// and size, out of the table): x its center across from the pixel's place c\n// in the row (storm units), y its top, z its radius, w the hash it stands in\n// depth by\nvec4 cbTurret(float kk, float c, float n, float row, float cell) {\n  vec2 aux;\n  vec4 tr = rowTurret(kk, n, row, aux);\n  return vec4((tr.y - c) * cell, tr.z, (0.80 + 0.25 * tr.w) * cell, aux.y);\n}\n\n// a smooth max: two fields melted together over k, as two turrets' heads\n// are where they meet (a hard max leaves a crease the lobes cut into a slot)\nfloat smaxK(float a, float b, float k) {\n  float h = max(k - abs(a - b), 0.0) / k;\n  return max(a, b) + h * h * k * 0.25;\n}\n\n// What a pixel's march reads the body from, set once per pixel in main:\n// the turrets near its column (the tower's row, T, and the skirt's, S), and\n//   g_cbP  the broad body the turrets stand on (x), the ceiling over them\n//          (y), how far it caps them (z: only under a spreading anvil) and\n//          how many of the tower's cells to a storm unit here (w)\n//   g_cbQ  the base (x), a pixel in storm units (y), the lobes' weight (z),\n//          the pixel's own height (w)\n//   g_cbN  where the pixel's column is in the lobes' noise, and the\n//          directions across it and through it there\nvec4 g_cbT0, g_cbT1, g_cbT2, g_cbT3;\nvec4 g_cbS0, g_cbS1, g_cbS2, g_cbS3;\n// (the height the skirt's turrets reach no higher than, with room to spare:\n// over it they are not read at all \u2014 see where they are looked up, in main)\nfloat g_cbSkY;\nvec4 g_cbP;\nvec4 g_cbQ;\nvec3 g_cbN, g_cbTg, g_cbRad;\n\n// One turret as a body: a round column of radius T.w under a head centered\n// at height T.y and depth T.z, its field the distance inside its surface\n// (> 0 inside). p is the point across, up and through.\n//\n// Only the heads stand at depths of their own. Down the tower the columns\n// lean back in to the middle of it, to stand on the base together: kept at\n// their heads' depths all the way down, every pair of neighbours left a\n// slot between them, one in front of the other, ruled from the head to the\n// base, and in the shadow each threw on the next the tower came out a\n// bundle of organ pipes. And each widens a little toward its foot\n// (CBV_FLARE a storm unit down): plumb, its walls stood square to a high\n// sun and every lobe on them threw its shadow straight down the wall.\n//\n// The lean runs over twice the height of the head's center over the base \u2014\n// about the turret's whole height \u2014 eased in and out (where it stopped short\n// the face turned over in a line ruled across the turret, and the line\n// climbed it as the turret grew), and only the tower's own turrets lean:\n// run over the head's center alone, now the head is a tall dome, a column\n// leaning toward the eye overhung its foot as steeply as a roof, and the\n// skirt's short ones (ref > 0, see cbHead) were all overhang \u2014 a band of\n// faces turned to the ground along the whole foot of the tower, the sun's\n// light gone from them. The skirt stands in front at its own depths, plumb\nconst float CBV_FLARE = 0.6;\n// (the flare starts under the head's middle, eased in over a twentieth of\n// a storm unit: begun at a stroke, the wall turned over there in a line)\nfloat cbFlare(float h) {\n  return h > 0.05 ? h - 0.025 : max(h, 0.0) * max(h, 0.0) * 10.0;\n}\nfloat cbLeanH(vec4 T) {\n  return 1.0 / max(2.0 * (T.y - g_cbQ.x), 0.10);\n}\nfloat cbLean(float y, vec4 T, float ref) {\n  float l = clamp((y - g_cbQ.x) * cbLeanH(T), 0.0, 1.0);\n  return ref > 0.0 ? T.z : T.z * l * l * (3.0 - 2.0 * l);\n}\n// The head is as tall as the turret stands over the body it rises from (ref\n// under its center: the horizon for the tower's row, as the 2D skyline\n// measures it, the base for the skirt's) \u2014 a dome two fifths of the turret's\n// height deep, near enough turretStep's, which falls to half at its radius:\n// taller than it is wide on a big turret. (Half, the tallest stood as\n// fingers, the lobes on their narrow crowns piled up like grapes.) Heads a little flatter than a ball on columns run\n// down to the base stood as a row of drums, their tops level with one\n// another: a mesa, and from the side a ledge ruled along it\nconst float CBV_DOME = 0.40;\nfloat cbHead(vec4 T, float ref) {\n  return T.w / max((T.y - ref) * (CBV_DOME / (1.0 - CBV_DOME)), T.w / CBV_HEAD);\n}\nfloat cbColumn(vec3 p, vec4 T, float ref) {\n  float r = T.w * (1.0 + CBV_FLARE * cbFlare(T.y - p.y));\n  return r - length(vec3(p.x - T.x, max(p.y - T.y, 0.0) * cbHead(T, ref), p.z - cbLean(p.y, T, ref)));\n}\n// How far the columns sway at a height (across, through): a turret does not\n// climb plumb, and two plumb columns melted together meet in a crease ruled\n// straight up the tower. All of them sway together, by a few hundredths\n// and a little differently from one place across the tower to the next\nvec2 cbSway(float y, float x) {\n  return 0.035 * vec2(sin(y * 14.0 + x * 9.0 + 1.7), sin(y * 11.0 - x * 7.0 + 4.2));\n}\n\n\n// The body at p \u2014 across from the pixel's column, the height (ty) and the\n// depth \u2014 as a distance inside its surface, the lobes laid on at oct scales\nfloat cbFinish(float f, vec3 p, float oct, float win) {\n  // capped under the ceiling where an anvil spreads, met in a rounded\n  // shoulder; and there the lobes only crease the flat, never swell it\n  float ceilD = g_cbP.y - p.y;\n  f = mix(f, -smaxK(-f, -ceilD, 0.04), g_cbP.z);\n  float lift = mix(1.0, smoothstep(0.02, 0.10, ceilD), g_cbP.z);\n  vec3 N = g_cbN + g_cbTg * p.x + vec3(0.0, p.y, 0.0) + g_cbRad * p.z;\n  f = cbLobes3(f, N, lift, oct, win);\n  // and nothing under the base: a flat underside, ruled across the tower\n  return min(f, p.y - g_cbQ.x);\n}\n// How far a turret is drawn down, for cbBare, standing c of its row's\n// cells across from the pixel. The pixel looks up the four turrets nearest\n// it in a row, and as it passes from one cell to the next the farthest of\n// them, two cells off, gives way to the next one along on the other side.\n// That is nothing to the surface \u2014 no turret two cells off reaches the\n// ray \u2014 but the tower-wide tap toward the sun reads the body up to two\n// cells across, where the turret that came or went stands: the light it\n// found stepped there, a line ruled straight down the tower at every cell,\n// bright on one side and grey on the other. So the bare body read whole\n// takes no turret further off than a cell and four fifths (a cell's center\n// stands up to a fifth of a cell off its middle), drawn out of it over the\n// half cell before: looked up or not, it is already gone. (Only the two at\n// the ends of the four can stand that far off; the middle two are within a\n// cell and a fifth)\nfloat cbFar(float c) {\n  return 0.3 * smoothstep(1.3, 1.8, abs(c));\n}\nfloat cbBare(vec3 p) {\n  // the broad body, rounded off through its depth (and taken as a distance:\n  // divided by how steeply it climbs there)\n  float f = (g_cbP.x - p.y - CBV_BODYZ * p.z * p.z) / sqrt(1.0 + 4.0 * CBV_BODYZ * CBV_BODYZ * p.z * p.z);\n  vec3 q = p;\n  q.xz += cbSway(p.y, p.x);\n  // (written out turret by turret: kept in an array and read in a loop, the\n  // eight of them went through memory at every read of the body, and the\n  // march reads it some forty times a pixel)\n  f = smaxK(f, cbColumn(q, g_cbT0, 0.0) - cbFar(g_cbT0.x * g_cbP.w), 0.05);\n  f = smaxK(f, cbColumn(q, g_cbT1, 0.0), 0.05);\n  f = smaxK(f, cbColumn(q, g_cbT2, 0.0), 0.05);\n  f = smaxK(f, cbColumn(q, g_cbT3, 0.0) - cbFar(g_cbT3.x * g_cbP.w), 0.05);\n  if (p.y < g_cbSkY) {\n    // (the skirt's cells are narrower than the tower's)\n    float iS = g_cbP.w * (SKIRT_TURRETS / TOWER_TURRETS);\n    f = smaxK(f, cbColumn(q, g_cbS0, g_cbQ.x) - cbFar(g_cbS0.x * iS), 0.03);\n    f = smaxK(f, cbColumn(q, g_cbS1, g_cbQ.x), 0.03);\n    f = smaxK(f, cbColumn(q, g_cbS2, g_cbQ.x), 0.03);\n    f = smaxK(f, cbColumn(q, g_cbS3, g_cbQ.x) - cbFar(g_cbS3.x * iS), 0.03);\n  }\n  return f;\n}\n\n// The bare body at p before cbFinish \u2014 the broad body and the turrets\n// melted together, no cap, no lobes \u2014 and which way it climbs there (x the\n// value, yzw the gradient), worked out alongside rather than by reading it\n// again either side. The light's short taps all lie within a twentieth of\n// a storm unit of where the ray met the surface, where the bare body is as\n// good as a plane (a turret is a dozen hundredths across): each takes the\n// body from that plane and lays the cap and the lobes on it as cbBody does,\n// so the eight turrets are read once for all of them rather than once each\n// (two smooth maxima's gradient: each side weighted by how much of the\n// blend it holds)\nvec2 smaxW(float a, float b, float k) {\n  float h = max(k - abs(a - b), 0.0) / k;\n  float wa = 0.5 + 0.5 * sign(a - b) * (1.0 - h);\n  return vec2(max(a, b) + h * h * k * 0.25, wa);\n}\nvec4 cbColumnG(vec3 q, vec4 T, float ref) {\n  float hy = q.y - T.y, hd = cbHead(T, ref);\n  float inv = ref > 0.0 ? 0.0 : cbLeanH(T);\n  float l = (q.y - g_cbQ.x) * inv;\n  float lc = ref > 0.0 ? 1.0 : clamp(l, 0.0, 1.0);\n  vec3 v = vec3(q.x - T.x, max(hy, 0.0) * hd, q.z - T.z * lc * lc * (3.0 - 2.0 * lc));\n  float len = max(length(v), 1e-5);\n  float r = T.w * (1.0 + CBV_FLARE * cbFlare(-hy));\n  // d(lean)/dy, inside the stretch the lean runs over\n  float dl = 6.0 * T.z * lc * (1.0 - lc) * inv;\n  float dy = -T.w * CBV_FLARE * clamp(-hy * 20.0, 0.0, 1.0) - (v.y * (hy > 0.0 ? hd : 0.0) - v.z * dl) / len;\n  return vec4(r - len, -v.x / len, dy, -v.z / len);\n}\nvec4 cbBodyG(vec3 p) {\n  float s = sqrt(1.0 + 4.0 * CBV_BODYZ * CBV_BODYZ * p.z * p.z);\n  float nb = g_cbP.x - p.y - CBV_BODYZ * p.z * p.z;\n  vec3 gb = vec3(0.0, -1.0 / s, (-2.0 * CBV_BODYZ * p.z - nb * 4.0 * CBV_BODYZ * CBV_BODYZ * p.z / (s * s)) / s);\n  // the sway moves the point the turrets are read at: its Jacobian\n  float a1 = p.y * 14.0 + p.x * 9.0 + 1.7, a2 = p.y * 11.0 - p.x * 7.0 + 4.2;\n  vec2 sw = 0.035 * vec2(sin(a1), sin(a2));\n  vec2 cs = 0.035 * vec2(cos(a1), cos(a2));\n  vec3 q = p + vec3(sw.x, 0.0, sw.y);\n  // the value, how much of it is still the broad body's, and the turrets'\n  // share of its gradient (taken against q)\n  float f = nb / s, wB = 1.0;\n  vec3 gq = vec3(0.0);\n  vec4 c; vec2 m;\n  c = cbColumnG(q, g_cbT0, 0.0); m = smaxW(f, c.x, 0.05); f = m.x; wB *= m.y; gq = gq * m.y + c.yzw * (1.0 - m.y);\n  c = cbColumnG(q, g_cbT1, 0.0); m = smaxW(f, c.x, 0.05); f = m.x; wB *= m.y; gq = gq * m.y + c.yzw * (1.0 - m.y);\n  c = cbColumnG(q, g_cbT2, 0.0); m = smaxW(f, c.x, 0.05); f = m.x; wB *= m.y; gq = gq * m.y + c.yzw * (1.0 - m.y);\n  c = cbColumnG(q, g_cbT3, 0.0); m = smaxW(f, c.x, 0.05); f = m.x; wB *= m.y; gq = gq * m.y + c.yzw * (1.0 - m.y);\n  if (p.y < g_cbSkY) {\n    c = cbColumnG(q, g_cbS0, g_cbQ.x); m = smaxW(f, c.x, 0.03); f = m.x; wB *= m.y; gq = gq * m.y + c.yzw * (1.0 - m.y);\n    c = cbColumnG(q, g_cbS1, g_cbQ.x); m = smaxW(f, c.x, 0.03); f = m.x; wB *= m.y; gq = gq * m.y + c.yzw * (1.0 - m.y);\n    c = cbColumnG(q, g_cbS2, g_cbQ.x); m = smaxW(f, c.x, 0.03); f = m.x; wB *= m.y; gq = gq * m.y + c.yzw * (1.0 - m.y);\n    c = cbColumnG(q, g_cbS3, g_cbQ.x); m = smaxW(f, c.x, 0.03); f = m.x; wB *= m.y; gq = gq * m.y + c.yzw * (1.0 - m.y);\n  }\n  // q.x = p.x + 0.035 sin(a1), q.z = p.z + 0.035 sin(a2)\n  vec3 gp = vec3(gq.x * (1.0 + 9.0 * cs.x) - 7.0 * gq.z * cs.y,\n                 gq.y + 14.0 * gq.x * cs.x + 11.0 * gq.z * cs.y,\n                 gq.z);\n  return vec4(f, gp + wB * gb);\n}\n\n// ...and the same along the pixel's own ray, where only the depth z\n// changes. Everything about a turret there but its depth is fixed for the\n// pixel, so it is read once (g_cbR the tower's turrets, g_cbK the skirt's):\n// x the square of how far the ray passes from its axis across and up, y its\n// radius at this height (the flare), z the depth its axis stands at here\n// (the lean, less the sway through the depth). A turret is then a distance in\n// depth alone. So are the cap under the ceiling, the base and where the\n// lobes' noise is read: the march reads the body a dozen or two times a\n// pixel, and each read is the bare body and the lobes over it and nothing\n// else. (The taps that leave the ray, above, read it whole)\nvec3 g_cbR0, g_cbR1, g_cbR2, g_cbR3, g_cbK0, g_cbK1, g_cbK2, g_cbK3;\nfloat g_cbBody;\n// g_cbY: the ray's own (cap under the ceiling, lift, base), g_cbM where in\n// the lobes' noise the ray is at depth 0\nvec3 g_cbY, g_cbM;\nfloat cbRayCol(float z, vec3 R) {\n  float dz = z - R.z;\n  return R.y - sqrt(R.x + dz * dz);\n}\n// the bare body along the ray, capped as cbFinish caps it\nfloat cbRayBare(float z) {\n  float f = (g_cbBody - CBV_BODYZ * z * z) / sqrt(1.0 + 4.0 * CBV_BODYZ * CBV_BODYZ * z * z);\n  f = smaxK(f, cbRayCol(z, g_cbR0), 0.05);\n  f = smaxK(f, cbRayCol(z, g_cbR1), 0.05);\n  f = smaxK(f, cbRayCol(z, g_cbR2), 0.05);\n  f = smaxK(f, cbRayCol(z, g_cbR3), 0.05);\n  if (g_cbQ.w < g_cbSkY) {\n    f = smaxK(f, cbRayCol(z, g_cbK0), 0.03);\n    f = smaxK(f, cbRayCol(z, g_cbK1), 0.03);\n    f = smaxK(f, cbRayCol(z, g_cbK2), 0.03);\n    f = smaxK(f, cbRayCol(z, g_cbK3), 0.03);\n  }\n  return mix(f, -smaxK(-f, -g_cbY.x, 0.04), g_cbP.z);\n}\n// the lobes on it, through the filter: what the march reads\nfloat cbRayLobes(float f, float z) {\n  vec3 p = (g_cbM + g_cbRad * z) * (1.0 / CBV_L0);\n  vec3 u = g_cbU * (1.0 / CBV_L0);\n  f = cbLobeF(f, p + u * clamp(f, -g_cbA.x, g_cbA.x) + g_cbE0, g_cbA.x, g_cbY.y);\n  p = (p + u * clamp(f, -g_cbA.y, g_cbA.y)).yzx * 2.03 + vec3(17.3, 9.1, 5.7);\n  if (g_cbA.y > 0.0) f = cbLobeF(f, p + g_cbE1, g_cbA.y, g_cbY.y);\n  return f;\n}\n// the whole of it at depth z \u2014 and read exactly, not through the filter:\n// this is where the surface is put, and where the march's nearest pass is\n// taken from for the fade at the outline\nfloat cbRay(float z) {\n  float f = cbRayBare(z);\n  vec3 p = (g_cbM + g_cbRad * z) * (1.0 / CBV_L0);\n  vec3 u = g_cbU * (1.0 / CBV_L0);\n  f = cbLobe(f, p + u * clamp(f, -g_cbA.x, g_cbA.x) + g_cbE0, g_cbA.x, g_cbY.y);\n  if (g_cbA.y > 0.0) {\n    p = (p + u * clamp(f, -g_cbA.y, g_cbA.y)).yzx * 2.03 + vec3(17.3, 9.1, 5.7);\n    f = cbLobe(f, p + g_cbE1, g_cbA.y, g_cbY.y);\n  }\n  return f;\n}\n\n// The whole body where the ray met it, at depth z, and which way it climbs\n// there (yzw), from the bare body's own (B, cbBodyG): capped, every scale of\n// lobes laid on and the base, as cbRay, with the slopes carried through.\n// The light's nearest taps \u2014 a hundredth or two of a storm unit off \u2014 read\n// the body from the plane this gives instead of reading it again each\n// (one scale of lobes: its swell, and the swell's slope)\n//\n// The crease where a scale's noise crosses its middle turns the surface over\n// in a line no wider than the noise is fine: under a pixel, the light read\n// off this plane flipped from one side of it to the other there, and as the\n// lobes drifted the line crawled. So the slope turns over across three\n// pixels instead (lam: the scale's size, in storm units \u2014 its noise climbs\n// some three times its range across one of them)\nvec4 cbLobeG(vec4 F, vec4 n, vec3 g, float a, float lam) {\n  float s = 2.0 * n.x - 1.0;\n  float b = abs(s) - 0.30;\n  // (and on a soft cloud, features.softness, across a quarter of the\n  // noise's range however large the scale: a fold between two lobes is a\n  // rounded valley, not a crease)\n  float e = max(9.0 * g_cbQ.y / lam, 0.25 * u_cbFeat.w);\n  // (and a scale under ten pixels across turns the light with less of its\n  // slope, none under four: a floret a few pixels wide turned its pixels\n  // lit and unlit one by one as it drifted, a sparkle over the face. Its\n  // swell stays \u2014 the outline and the taps further off still see it)\n  vec3 gb = s * inversesqrt(s * s + e * e) * 2.0 * g * smoothstep(4.0, 10.0, lam / g_cbQ.y);\n  if (b < 0.0) return F + a * vec4(b, gb);\n  float t = clamp(F.x / a + 1.0, 0.0, 1.0);\n  float S = t * t * (3.0 - 2.0 * t), dS = 6.0 * t * (1.0 - t) / a;\n  float l = a * g_cbY.y;\n  return vec4(F.x + l * b * S, F.yzw + l * (S * gb + b * dS * F.yzw));\n}\nvec4 cbFieldG(float z, vec4 B) {\n  // the cap (a smooth minimum with the ceiling, which falls as y climbs)\n  vec2 c = smaxW(-B.x, -g_cbY.x, 0.04);\n  vec4 F = mix(B, vec4(-c.x, B.yzw * c.y - vec3(0.0, 1.0 - c.y, 0.0)), g_cbP.z);\n  // each scale's noise is read at p, the one before taken twice as fine\n  // with its axes turned (yzx), so its slope comes back to the noise's own\n  // axes turned the other way (zxy) for every scale it has passed through;\n  // and to the body's (across, up, through) as the noise is laid on it\n  // (each read along the surface's turn, g_cbU: the noise's slope taken\n  // on through the shift, which climbs with the field's own)\n  vec3 p = (g_cbM + g_cbRad * z) * (1.0 / CBV_L0);\n  vec3 u = g_cbU * (1.0 / CBV_L0);\n  vec3 uB = vec3(dot(g_cbU, g_cbTg), g_cbU.y, 0.0);\n  float sh = clamp(F.x, -g_cbA.x, g_cbA.x);\n  vec4 n = vnoise3d(p + u * sh + g_cbE0);\n  vec3 gN = n.yzw * (1.0 / CBV_L0);\n  vec3 gB = vec3(dot(gN, g_cbTg), gN.y, dot(gN, g_cbRad));\n  gB += dot(gB, uB) * F.yzw * step(abs(F.x), g_cbA.x);\n  F = cbLobeG(F, n, gB, g_cbA.x, CBV_L0);\n  if (g_cbA.y > 0.0) {\n    sh = clamp(F.x, -g_cbA.y, g_cbA.y);\n    p = (p + u * sh).yzx * 2.03 + vec3(17.3, 9.1, 5.7);\n    n = vnoise3d(p + g_cbE1);\n    gN = n.wyz * (2.03 / CBV_L0);\n    gB = vec3(dot(gN, g_cbTg), gN.y, dot(gN, g_cbRad));\n    gB += dot(gB, uB) * F.yzw * step(abs(F.x), g_cbA.y);\n    F = cbLobeG(F, n, gB, g_cbA.y, CBV_L0 * 0.5);\n  }\n  // and the base: flat, climbing straight up\n  return F.x < g_cbY.z ? F : vec4(g_cbY.z, 0.0, 1.0, 0.0);\n}\n\n// The light's near reading where the ray meets the body, at depth z along\n// it (or comes nearest it): the whole body and its slope there (F), the\n// bare body's (B), and how much cloud stands a floret, a lobe and a turret\n// toward the sun (x, weighted as the light sums them), a lobe up (y) and\n// back toward the eye (z), and behind the surface along the ray (w). See\n// the light, in main, for what each is.\n//\n// fr: the point is instead the edge of a turret standing in front of\n// another (cF in main), where the ray passes nearest it, just off its\n// surface. There the bare body is the two turrets melted together across\n// the seam, and stands deeper than the edge itself does: read as it is,\n// the taps toward the sun and the sky found the turret behind standing\n// over the edge, and lit it as a crease \u2014 a dark line down every seam. So\n// for the edge the bare body is taken no deeper than the surface\nvec4 cbNear(float z, vec3 Ls, float wEs, bool fr, out vec4 B, out vec4 F) {\n  vec3 P = vec3(0.0, g_cbQ.w, z);\n  B = cbBodyG(P);\n  F = cbFieldG(z, B);\n  // (a point the ray only came near \u2014 the outline, or the edge of a\n  // turret in front of another \u2014 is lit as the surface it nearly touched:\n  // the plane through it, at the slope the field has there)\n  float sh = min(F.x, 0.0);\n  F.x -= sh; B.x -= sh;\n  // (a soft surface turns with the blurred density's gradient: less of\n  // the lobes' own slope, more of the body's under them. The near taps,\n  // the face's turn and the light through it all read the blend)\n  F.yzw = mix(F.yzw, B.yzw, 0.5 * u_cbFeat.w);\n  if (fr) B.x = min(B.x, F.x);\n  float w2 = 0.012 + wEs;\n  float t0 = smoothstep(-0.002 - wEs, 0.002 + wEs, F.x + 0.005 * dot(F.yzw, Ls));\n  float t1 = smoothstep(-0.005 - wEs, 0.005 + wEs, F.x + 0.015 * dot(F.yzw, Ls));\n  float t2 = smoothstep(-w2, w2, cbFinish(B.x + 0.045 * dot(B.yzw, Ls), P + Ls * 0.045, 1.0, w2));\n  // (the sky's: up, a lobe off, and back toward the eye \u2014 a point in a\n  // crease has lobe standing over it and in front of it on the way out,\n  // where one on a bulge has open air)\n  float u1 = smoothstep(-w2, w2, cbFinish(B.x + 0.045 * B.z, P + vec3(0.0, 0.045, 0.0), 1.0, w2));\n  float u3 = smoothstep(-0.006 - wEs, 0.006 + wEs, F.x + 0.006 * F.z - 0.02 * F.w);\n  // (and the eye's own ray: little cloud behind a grazing margin)\n  float v1 = smoothstep(-0.003 - wEs, 0.003 + wEs, F.x + 0.010 * F.w);\n  return vec4(0.005 * t0 + 0.010 * t1 + 0.030 * t2, u1, u3, v1);\n}\n\n#endif\n\n// The anvil's plate, where the view ray crosses a level plane at the\n// tropopause (X; the plane at height 1 and the eye under its middle).\n//\n// The towers are read as standing round a ring of radius D on that plane \u2014\n// the distance at which a top at height 1 sits at the elevation the\n// cylinder puts it at \u2014 one per turret (turretRow's own cells, read the\n// same way, so a plate only ever spreads from a turret that is there to\n// feed it). Every turret that reached the ceiling spreads a plate: out\n// round its head a little, and downwind of it for two or three times the\n// tower's width, widening as it goes. Which turrets can reach X is a\n// question of where the upwind line through X crosses the ring, so only\n// the few turrets either side of the crossing are read.\n//\n// The plate is laid out in the plane, so it takes the plane's perspective:\n// side-on a band drooping a little as its far end recedes, a sheet\n// reaching up over the eye from a tower upwind, its underside in view. In\n// one respect it is not: its depth along the line of sight is counted\n// four times over. Taken at its true depth a plate twice a tower's width,\n// seen from under thirty degrees, is a ceiling a quarter of the sky deep,\n// where what the eye knows from photographs (taken from much further off)\n// is a thin flat band; the cylinder the towers stand on keeps them at\n// their angular size the same way.\n//\n// What it covers and how dense it is are kept apart. Read as one, the\n// plate's far end thinned by narrowing \u2014 the cross-section's edge closing\n// in on its middle as the density fell \u2014 and every plume ended in a point:\n// a grey cigar laid across the sky, the tower that fed it often out of the\n// frame. A plume does not narrow as it runs out; it fans out and thins, a\n// veil of ice the sky shows through, so the cover keeps its width to the\n// end and only the density falls.\n//   x  how much of the plate's cross-section the ray is inside, 0..1\n//   y  how far downwind of its turret X is\n//   z  how dense the plate is there, as a share of its thickness over its\n//      tower: thinning downwind, and to nothing past its reach\n//   w  where across the band the ray is: < 0 its near edge, toward the\n//      top, > 0 its underside, below\n// fib is the fibres (anvilFibre), read once by the caller\nfloat anvilFibre(vec2 X) {\n  // the upper wind: the way the cirrus drift, toward \u2212x\n  vec2 up = vec2(0.9889, 0.1483);\n  float b = dot(X, up);\n  float l = dot(X, vec2(-up.y, up.x));\n  // Fibrous: the ice is drawn out into strands along the wind, so the\n  // noise runs long along it and fine across it, and it carries the\n  // leading edge out in fingers rather than a clean front\n  return vnoise(vec2(l * 11.0, b * 0.8 - u_evo * 0.04) + 5.0) * 0.62\n       + vnoise(vec2(l * 27.0, b * 1.9 - u_evo * 0.07) + 9.0) * 0.38;\n}\nvec4 anvilPlate(vec2 X, float tE, float D, float gain, float L, float th0, float fib, float sc,\n                out float orphan) {\n  vec2 up = vec2(0.9889, 0.1483);\n  float b = dot(X, up);\n  float l = dot(X, vec2(-up.y, up.x));\n  // and the plate's margins billow where they meet the sky, rather than\n  // running ruled along the wind\n  float bil = vnoise(X * 4.3 + vec2(11.0, u_evo * 0.05)) - 0.5;\n  vec4 best = vec4(0.0);\n  float orph = 0.0;\n  vec2 rh = X / max(length(X), 1e-3);\n  vec2 tg = vec2(rh.y, -rh.x);\n  // where the upwind line crosses the ring; past the ring's edge, the\n  // nearest point of it\n  float sq = sqrt(max(D * D - l * l, 0.0));\n  float N = TOWER_TURRETS * sc;\n  for (int k = 0; k < 2; k++) {\n    float s0 = -b + (k == 0 ? -sq : sq);\n    if (s0 > -0.6 && s0 < L * 1.5) {\n      vec2 Q = X + s0 * up;\n      float cQ = mod(atan(Q.x, Q.y) + u_windOff * 0.15, 6.2831853) * N / 6.2831853;\n      float ic = floor(cQ);\n      for (int j = -2; j <= 2; j++) {\n        // the turret: the same cell, center and thrust turretRow reads\n        vec2 aux;\n        vec4 tr = rowTurret(ic + float(j), N, 1.0, aux);\n        float id = tr.x;\n        float h2 = aux.x;\n        float cc = tr.y;\n        // (how much of a turret its cell holds: the narrow one's is less)\n        float rcz = id > floor(N) - 0.5 ? smoothstep(0.0, 0.6, fract(N)) : 1.0;\n        float ak = cc * 6.2831853 / N;\n        // (faded out toward the ends of the window read, or where the\n        // window moves on a turret would drop out of it at a stroke and\n        // cut a seam through its plate)\n        float winC = 1.0 - smoothstep(1.4, 2.4, abs(cc - cQ));\n        // Where its plume lies, before anything says whether it feeds one:\n        // most of the turrets read lie nowhere near X, and their thrust\n        // need not be looked up at all\n        float aw = ak - u_windOff * 0.15;\n        vec2 T = vec2(sin(aw), cos(aw)) * D;\n        vec2 rel = X - T;\n        // downwind of the turret, and to the side of its plume: across\n        // the line of sight, and along it (counted four times, above)\n        float s = -dot(rel, up);\n        vec2 lat = rel + s * up;\n        float la = dot(lat, tg);\n        float lr = dot(lat, rh);\n        float sp = max(s, 0.0);\n        // as wide as the turret's head where it leaves it, and fanning\n        // out downwind\n        float wA = (0.26 + 0.08 * h2) + 0.50 * sp;\n        // thickest over the turret, and thinning from the moment it\n        // spreads: the ice that fans out is the same ice over more sky.\n        // Kept a sheet the sky does not show through most of the way\n        // out, a plate overhead was a flat grey ceiling across the frame\n        float thf = 1.0 - 0.82 * smoothstep(0.0, 0.85 * L, s);\n        // (along the line of sight it fans out less: seen side-on the\n        // fan is a band that lengthens as it goes, and if it deepened as\n        // fast it came out a grey wedge across the top of the frame)\n        float wR = (wA - 0.25 * sp) * 0.30 + 0.6 * th0 * thf / tE;\n        // the margins billow near the root and are drawn out into\n        // strands further on: never a ruled edge along the wind\n        float q = length(vec2(la / wA, lr / wR)) - bil * 0.55 * smoothstep(0.0, 0.5, sp)\n                - (fib - 0.5) * 0.50 * smoothstep(0.1 * L, 0.6 * L, sp);\n        // The plume's cover below is nothing upwind of its root, past its\n        // reach or out past its margins, however the turret lives: the\n        // root drifts only downwind when it is cut loose, the reach is\n        // longest for a plate that is not young, and a loose plate's\n        // margins move by at most |fib \u2212 0.5| \xB7 0.6\n        float reachM = L * (0.85 + 0.30 * fib) * (0.85 + 0.30 * h2);\n        if (winC * rcz > 0.0 && s > -0.10 - wA && s < reachM * 1.12\n            && q - abs(fib - 0.5) * 0.6 < 1.05) {\n          // (the turret's own thrust, as the CPU read it: see turretThrust)\n          vec2 thr = turretThrust(id);\n          float riseC = pow(max(thr.x - 0.42, 0.0) * 4.6, 1.5) * gain;\n          // \u2500\u2500 The anvil's life \u2500\u2500\n          // and where it stood a while ago (CB_LAG). A turret that reaches\n          // the tropopause feeds a plate; one that has only just got there\n          // has spread it a little way, one that has stood there a while\n          // the whole way. Once the turret sinks the plate is cut loose \u2014\n          // an orphan anvil \u2014 and drifts on downwind of where it stood, a\n          // thin fibrous sheet, until the last of it is gone with the\n          // reading from the past\n          float riseP = pow(max(thr.y - 0.42, 0.0) * 4.6, 1.5) * gain;\n          float fN = smoothstep(1.7, 2.3, riseC), fP = smoothstep(1.7, 2.3, riseP);\n          float cut = fP * (1.0 - fN);\n          float young = fN * (1.0 - fP);\n          float feedC = sqrt(max(fN, fP)) * winC * rcz;\n          if (feedC > 0.01) {\n            float reach = L * (0.85 + 0.30 * fib) * (0.85 + 0.30 * h2) * (1.0 - 0.55 * young);\n            // (cut loose, its root has drifted off downwind of the turret)\n            float cov = feedC * smoothstep(-0.10 - wA, -0.02, s - cut * 0.35 * L) * (1.0 - smoothstep(0.35, 1.05, q + cut * (fib - 0.5) * 0.6))\n                      * (1.0 - smoothstep(reach * 0.95, reach * 1.12, s));\n            float dn = thf * (1.0 - smoothstep(0.55 * reach, reach * 1.1, s)) * (1.0 - 0.6 * cut);\n            // neighbors' plates are one plate: summed, not the thickest of\n            // them, or each turret's shows as a pleat of its own\n            best += vec4(cov, cov * s, cov * dn, cov * lr / wR);\n            orph += cov * cut;\n          }\n        }\n      }\n    }\n  }\n  float sum = max(best.x, 1e-4);\n  orphan = orph / sum;\n  return vec4(min(best.x, 1.0), best.y / sum, best.z / sum, best.w / sum);\n}\n#endif\n";var genera_default=`// \u2500\u2500 Forms of the ten cloud genera \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500
// The ten genera reduce to "4 forms (filament/stratiform/granular/convective)
// \xD7 3 altitudes". Altitude is handled by the cloud plane's projection scale;
// per-genus differences are the parameters passed to the functions below.
// Convective forms (cumulus/cumulonimbus) aren't a plane, so each is built
// inline in the body instead.

// intersection of the view ray with a cloud plane at altitude alt. Higher clouds make same-size lumps look smaller
vec2 planeUV(vec3 rd, float rdY, float alt, float wind) {
  return rd.xz / rdY * alt + vec2(wind, wind * 0.15);
}

// a pixel's footprint on a plane at alt, along its x and y: its own width,
// drawn out along the ray the lower it looks
vec2 planeFoot(vec3 rd, float rdY, float alt) {
  vec2 hd = normalize(rd.xz + vec2(1e-5));
  return PX_ANGLE(rd) * alt / rdY * sqrt(1.0 + (1.0 / (rdY * rdY) - 1.0) * hd * hd);
}

// Stratiform (cirrostratus / altostratus / nimbostratus / stratus) \u2014 sheet-like clouds.
//
// Higher clouds look flatter, but a thick low-hanging layer (nimbostratus)
// shows a belly of "boundary-less mass sagging and undulating". turb is
// that strength. Raising breakup opens up gaps. Return value: x=coverage,
// y=thickness (0=thin, 1=thick)
vec2 stratiform(vec2 uv, float breakup, float turb) {
  vec2 q = uv + vec2(u_evo * 0.15, 0.0);
  float d;
  if (turb > 0.001) {
    // domain-warp to let the mass sag, and add detail at another scale for a smoke-like skin
    q += turb * 1.15 * vec2(fbm4(uv * 0.60 + u_evo * 0.35),
                            fbm4(uv * 0.60 + 9.0 - u_evo * 0.28));
    float n = fbm(q);
    d = mix(n, n * 0.66 + fbm(q * 2.7 + 11.0) * 0.34, turb);
  } else {
    d = fbm4(q);
  }
  // fbm's values cluster toward the middle, so the thickness threshold needs
  // to be narrow or the shading goes dull
  return vec2(mix(1.0, smoothstep(0.34, 0.70, d), breakup),
              smoothstep(0.34, 0.68, d));
}

// Granular (stratocumulus) \u2014 roll clouds: large mottled masses. (The other two of
// the form, cirrocumulus and altocumulus, thin out grain by grain: see flocks().)
//
// What defines the look is "grains of a consistent size, placed
// irregularly". Arranging grains on a grid is too regular and reads as
// wallpaper; using fbm mixes large and small grains into cumulus instead.
// **Thresholding a single noise octave** is the sweet spot: one consistent
// feature size, with placement that's irregular the way noise is.
//
// Raising pack makes grains bigger and denser, merging into a mottled
// pattern. roll < 1 stretches them into rolls. Return value: x=coverage, y=lit-ness (-1..1)
vec2 granular(vec2 uv, float pack, float roll, float patchy, vec2 ldir) {
  // slowly reshuffle the arrangement of grains
  vec2 q = uv * vec2(1.0, roll)
         + 0.7 * vec2(vnoise(uv * 0.22 + u_evo * 0.20),
                      vnoise(uv * 0.22 + 17.0 - u_evo * 0.16));
  float n  = vnoise(q) * 0.72 + vnoise(q * 2.1 + 5.0) * 0.28;
  // fraying at the edge. Thresholding a single noise octave alone gives a
  // smooth curved boundary, reading as spilled milk rather than cloud.
  // Add high frequency at small amplitude to break it up.
  float fineN = fbm4(q * 5.0);
  n += (fineN - 0.47) * 0.17;

  // keep the threshold band narrow. Too wide and the edge bleeds endlessly
  // into a formless smudge
  float e0 = 0.62 - pack * 0.24;
  float cell = smoothstep(e0, e0 + 0.11, n);
  // between the grains there is nothing to shade: every caller draws with
  // g.x as its alpha, so the lit-ness there is never seen
  if (cell <= 0.0) return vec2(0.0);
  // grains gather sparsely into "flocks". Filling uniformly gives the whole
  // sky the same face everywhere. Raising patch merges the flocks into one
  // mottled sheet covering the sky (stratocumulus)
  float f = fbm4(uv * 0.16 + 21.0);
  cell *= smoothstep(mix(0.34, 0.02, patchy), mix(0.68, 0.38, patchy), f);
  if (cell <= 0.0) return vec2(0.0);

  // lit-ness: the difference against density resampled shifted toward the sun (per-grain shading)
  vec2 ql = q + ldir * 0.35;
  float nl = vnoise(ql) * 0.72 + vnoise(ql * 2.1 + 5.0) * 0.28;
  float lit = (n - nl) * 4.0;
  // and the thicker the brighter, by the same field that frays the edge. (A
  // difference of that field against itself shifted toward the sun read as an
  // embossed crust; this keeps the mottling, unrelieved)
  lit += (fineN - 0.47) * 1.8;
  return vec2(cell, clamp(lit, -1.0, 1.0));
}

// Flocks (cirrocumulus, altocumulus) \u2014 cloudlets gathered in patches.
//
// A patch of these is not a shape with a texture on it. It is many small soft
// elements, packed where the layer is thick, and toward its margin they shrink
// and part until sky shows between them and the last ones fade: nothing cuts
// the outline. So one number does most of it. T, a slow field, is how thick the
// layer is here; the grain noise g is compared with a threshold T lowers, so in
// the thick of a patch most of g clears it and the grains crowd together, and
// thinly only g's peaks do, as small separate grains. The band g is ramped over
// is wide, which keeps each grain a soft rise with no contour (narrow, these
// read as drops of liquid), and how far a grain clears it is how thick that
// grain is, so opacity follows thickness from one grain to the next, and T's
// own fade makes the thin parts nearly sky-coloured.
// The grains are the size the genus has in the sky: a cell of 1/grain on the
// plane is about 0.9 degrees overhead on the cirrocumulus's plane, about 1.5 on
// the altocumulus's. (Cells a whole unit of the plane wide, some 3 degrees and
// 14, cut around the noise's median merged into one solid flake, and the crust of
// a fine emboss was all that was left to read as grain.)
// A thresholded lattice shows its square at this size, as a zigzag weave: so
// the grain is two reads at much the same size on lattices turned 60 degrees
// apart, and one finer, for an irregular outline. Under them one long soft read,
// drawn out some four times along the wind and bent by the patch's own second
// octave, lines the grains up into combed streaks with sky between, as thin
// cloud under a shear is; it is also what is left of the grains far off.
// (The fibres of a cumulus's margin, cuFibre, did nothing here: on a margin this
// thin they were hardly to be seen, and strong enough to see they were scratches.)
// None of that is held below a pixel: each read goes to its mean as a pixel's
// footprint reaches it (the texture has no mips to do it), and the ramp widens
// by as much, so toward the horizon, drawn out along the ray, the grains
// sink into the bands of the coarser reads and then of T alone, with no sparkle.
//   grain  the grain noise's frequency on the plane
//   roll   < 1 stretches grains across the flow
//   flock  the frequency of the patches
//   amt    the layer's amount: it gathers more of the sky into patches (c) and
//          thickens them, a trace of a layer being few and faint
//   depth  how fast the amount turns into opacity
//   ldir   the sun's way on the plane, when shaded
//   fw     a pixel's footprint on the plane (planeFoot)
// x the opacity, y the lit-ness (0 unless shaded), z the thickness a grain has,
// w the patch's own thickness, smooth across the grains
vec4 flocks(vec2 uv, float grain, float roll, float flock, float amt, float depth, vec2 ldir, bool shaded, vec2 fw) {
  // (the same reading from any azimuth, where max(fw.x, fw.y) would be a ring
  // of grains ending nearer the zenith along the diagonals)
  float foot = length(fw) * 0.8;
  float c = smoothstep(0.0, 0.75, amt);
  vec2 fq = uv * flock + 21.0;
  float n0 = vnoise(fq);
  fq = fq * 2.03 + vec2(17.3, 9.1);
  float n1 = vnoise(fq);
  fq = fq * 2.03 + vec2(17.3, 9.1);
  float n2 = 0.5;
  float hf = 1.0 - smoothstep(0.25, 0.80, foot * flock * 4.12);
  if (hf > 0.0) n2 = mix(0.5, vnoise(fq), hf);
  float T = smoothstep(mix(0.40, 0.25, c), mix(0.70, 0.55, c), n0 * 0.5 + n1 * 0.25 + n2 * 0.1875);
  // (out in the open there are no grains to read)
  if (T <= 0.0) return vec4(0.0);
  float k = T * smoothstep(0.0, 0.25, T);

  // slowly reshuffle the arrangement of grains
  vec2 q = (uv * vec2(1.0, roll)
         + 0.7 * vec2(vnoise(uv * 0.22 + u_evo * 0.20),
                      vnoise(uv * 0.22 + 17.0 - u_evo * 0.16))) * grain;
  float px = foot * grain;
  float hc = 1.0 - smoothstep(0.25, 0.80, px * 0.55);
  float h0 = 1.0 - smoothstep(0.25, 0.80, px);
  float h1 = 1.0 - smoothstep(0.12, 0.32, px * 2.3);
  float g = 0.5, g0 = 0.5;
  vec2 q0 = mat2(0.966, 0.259, -0.259, 0.966) * q;
  if (hc > 0.0) g += (vnoise(CU_FLAT(vec2(q.x * 0.13, (q.y + (n1 - 0.5) * 0.5 * grain / flock) * 0.55)) + 3.0) - 0.5) * 0.44 * hc;
  if (h0 > 0.0) {
    g0 = vnoise(q0);
    g += (g0 - 0.5 + vnoise(mat2(0.407, 0.914, -0.914, 0.407) * q * 1.13 + 5.0) - 0.5) * 0.36 * h0;
  }
  if (h1 > 0.0) g += (vnoise(mat2(0.70, -0.71, 0.71, 0.70) * q * 2.3 + 9.0) - 0.5) * 0.24 * h1;
  // (more of a layer packs its grains closer; so does the patch's own third octave,
  // here and there, into clumps with sky between. Never so low that they merge into
  // a sheet with round holes through it: the thick of a patch is grains on a film)
  float th = mix(0.64, 0.38, T) - c * 0.06 + (n2 - 0.5) * 0.20;
  float s = (1.0 - h0) * 0.20;
  float puff = smoothstep(th - s, th + 0.40 + min(px * 1.6, 0.3) + s, g);
  // (a sky with a deck over it sees this layer only through the deck, where a
  // grain's small bright rise is a pockmark on the deck: it shows as a thickness)
  float deck = smoothstep(0.55, 0.85, u_cover);
  puff = mix(puff, 0.6 * smoothstep(0.0, 0.5, T), deck);
  // a thin film between the grains, more of it the more there is of the layer,
  // and none out at the margin, where it would draw the patch's outline after all
  float veil = (0.16 + 0.18 * c) * T;
  float a = k * (veil + (1.0 - veil) * puff) * (1.0 - exp(-amt * depth));
  // per-grain shading: the difference against the coarse grain resampled shifted
  // toward the sun. Soft, as it is one octave, and none on what the pixel can't hold
  float lit = 0.0;
  if (shaded && h0 > 0.0 && deck < 1.0) lit = clamp((g0 - vnoise(q0 + ldir * 0.5)) * 1.6 * h0 * (1.0 - deck), -1.0, 1.0);
  return vec4(a, lit, puff * k, k);
}

// A sheet of altocumulus, the layer run together over the whole sky, where
// flocks() is patches of it with sky between. What makes one is three things at
// three scales. Broad and slow, how thick the layer is: thick it is a dark grey
// mass with hardly a mark on it, and thin it lets the light through and shows
// every cell. In the middle, the cells themselves, of a consistent size, each a
// soft rise with the light coming through the seams. And over them, here and
// there, the waves in the air (undulatus) that line the cells up in rows, which
// the perspective draws together into ribs toward the horizon.
//   uv, fw  the plane, and a pixel's footprint on it (planeFoot)
// x the opacity, y the lit-ness, z the thickness to shade by, w how thick the
// layer is here, smooth across the cells
vec4 acSheet(vec2 uv, vec2 fw, vec2 ldir, float rdy) {
  float foot = length(fw) * 0.8;
  vec2 wp = uv * 0.09 + vec2(u_evo * 0.05, -u_evo * 0.04);
  vec2 p = uv * 0.20 + 1.9 * vec2(vnoise(wp + 3.7), vnoise(wp + 11.3));
  // (and low in the sky it is seen edgewise, its thick and thin drawn into
  // streaks: it is left thin there, as the bright band under the mass)
  float D = smoothstep(0.30, 0.74, fbm4(p + 41.0)) * smoothstep(0.06, 0.28, rdy);

  const float CELLS = 7.5;
  vec2 q = (uv + 0.05 * vec2(vnoise(uv * 1.3 + 5.0), vnoise(uv * 1.3 + 15.0))) * CELLS;
  float px = foot * CELLS;
  float h0 = 1.0 - smoothstep(0.25, 0.80, px);
  float h1 = 1.0 - smoothstep(0.12, 0.32, px * 2.1);
  float h2 = 1.0 - smoothstep(0.12, 0.32, px * 4.4);
  float g = 0.5, g0 = 0.5;
  vec2 q0 = mat2(0.966, 0.259, -0.259, 0.966) * q;
  // (past what a pixel can hold the cells give way to the bands they draw
  // together into, which is how the layer reads toward the horizon)
  float hc = 1.0 - smoothstep(0.25, 0.80, px * 0.14);
  if (hc > 0.0 && h0 < 1.0) g += (vnoise(vec2(q.x * 0.10, q.y * 0.42) + 3.0) - 0.5) * 0.32 * hc * (1.0 - h0);
  if (h0 > 0.0) {
    g0 = vnoise(q0);
    g += (g0 + vnoise(mat2(0.407, 0.914, -0.914, 0.407) * q * 1.17 + 5.0) - 1.0) * 0.46 * h0;
  }
  if (h1 > 0.0) g += (vnoise(mat2(0.70, -0.71, 0.71, 0.70) * q * 2.1 + 9.0) - 0.5) * 0.20 * h1;
  // (the frayed, cottony edge of each)
  if (h2 > 0.0) g += (vnoise(mat2(0.31, 0.95, -0.95, 0.31) * q * 4.4 + 13.0) - 0.5) * 0.08 * h2;

  // the waves: rows across the wind, bent by a slow field and broken up, only
  // in places, and only as long as a pixel can hold one
  const float WAVES = 2.7;
  float hw = 1.0 - smoothstep(0.06, 0.20, foot * WAVES * 2.0);
  if (hw > 0.0) {
    float bend = vnoise(uv * 0.75 + 23.0) * 1.1 + vnoise(uv * 2.3 + 37.0) * 0.28;
    float rows = sin((uv.x * 0.42 + uv.y * 0.91 + bend) * WAVES * 6.2832);
    float where = smoothstep(0.46, 0.72, vnoise(uv * 0.30 + 57.0));
    g += rows * 0.10 * where * hw;
  }

  // seams open only where the layer is thin; thick, they close and only a
  // faint mottling is left of the cells
  float cell = smoothstep(0.18, 0.84, g);
  float a = mix(0.84 + 0.16 * cell, 0.99, smoothstep(0.1, 0.7, D));
  float thick = mix(0.05 + 0.46 * (1.0 - cell), 0.90 + 0.07 * (1.0 - cell), smoothstep(0.0, 0.8, D));
  float lit = 0.0;
  if (h0 > 0.0) lit = clamp((g0 - vnoise(q0 + ldir * 0.5)) * 1.2 * h0 * (1.0 - D), -1.0, 1.0);
  return vec4(a, lit, thick, D);
}

// Filament (cirrus) \u2014 a stroke swept by a brush.
// Stretch strongly along the wind direction (uv's x-axis), and bend it with
// low frequency across the perpendicular direction for a flowing look
float filament(vec2 uv) {
  float bend = fbm4(uv * vec2(0.30, 0.85)) - 0.5;
  vec2 q = uv + vec2(0.0, bend * 1.5);
  float f = smoothstep(0.46, 0.76, fbm(q * vec2(0.30, 3.2)));
  float sparse = smoothstep(0.32, 0.62, fbm4(uv * 0.20 + 13.0));   // sparseness of the strands
  // Mare's tails: a cirrus is not strands all of one weight but tufts \u2014 a
  // dense head where the ice forms, with a fibrous tail streaming away from
  // it downwind as the crystals fall into slower air. The heads are knots
  // of a coarser noise; the tails are the strands, kept only where the
  // same noise, read a little upwind, says a head is there to stream from
  float head = smoothstep(0.56, 0.74, fbm4(uv * 0.42 + 7.0));
  float tail = smoothstep(0.42, 0.64, fbm4((uv + vec2(1.1, 0.0)) * 0.42 + 7.0));
  float strands = f * sparse * (0.30 + 0.70 * max(head, tail * 0.8));
  // the heads themselves: denser knots, with a little of the strand texture through them
  return min(strands + head * sparse * (0.45 + 0.35 * f), 1.0);
}
`;var gradient_default="// \u2500\u2500 The sky's own color, by direction \u2500\u2500\n// The gradient, the magic hour and the anti-twilight: what the sky is before\n// the polarizer, the overcast and the gloom act on it, and before any light is\n// added to it. A function of direction rather than a stretch of main() so the\n// sea can ask what it mirrors. Display-encoded (see the note at disp in\n// main); wide collects the gamut claim the way main's does.\nvec3 skyBase(vec3 rd, float el, float h, vec3 sunDir, float sunEl,\n             float dayF, float sunsetF, inout float wide) {\n  // \u2500\u2500 Base sky gradient \u2500\u2500\n  // These four and the two ramps below stay display-encoded: the gradient was\n  // hand-tuned as a straight line in that space, and a straight line in linear\n  // light is a different curve (measurably ~+28/255 brighter at the midpoint).\n  // Interpolate where it was authored, then decode once into the scene.\n  vec3 dayZen  = vec3(0.10, 0.34, 0.74);      // deep summer blue\n  vec3 dayHor  = vec3(0.66, 0.83, 0.96);\n  vec3 nightZen = vec3(0.010, 0.018, 0.048);\n  vec3 nightHor = vec3(0.045, 0.065, 0.115);\n  vec3 zen = mix(nightZen, dayZen, dayF);\n  vec3 hor = mix(nightHor, dayHor, dayF);\n  // the approach to zenith color should look like scattering: saturate it\n  // exponentially against elevation\n  // (the top of the screen isn't the zenith, so holding this in screen\n  // coordinates would make the blue shallower depending on framing)\n  vec3 disp = mix(hor, zen, 1.0 - exp(-max(el, 0.0) * 2.6));\n\n  // \u2500\u2500 Magic hour \u2500\u2500\n  // Toward the sun the horizon goes red, then orange, then yellow up into\n  // the blue: the sunlight's own color after its long path through the air,\n  // scattered back by the air near the horizon. The band climbs as the sun\n  // sinks and shrinks to a rim once the sun is well under; away from the\n  // sun the horizon stays cool \u2014 the Earth's shadow and the Belt of Venus\n  // are what is there, below. The zenith keeps its blue all along: a sunset\n  // sky is blue overhead, not mauve. (This used to be one orange laid over\n  // the whole lower sky, the far side included, with a mauve over the rest;\n  // every sunset came out the same salmon.)\n  float towardSun = clamp(dot(normalize(vec3(rd.x, 0.0, rd.z) + 1e-5),\n                              normalize(vec3(sunDir.x, 0.0, sunDir.z) + 1e-5)), -1.0, 1.0);\n  // not zero on the far side: at magic hour the whole lower air is lit by\n  // the reddened sun and takes a cast of its own, fainter and pinker than\n  // the band \u2014 the glow the hour is named for, which a far side left cold\n  // lost\n  float side = 0.22 * u_sunset.y + (1.0 - 0.22 * u_sunset.y) * smoothstep(-0.55, 0.85, towardSun);\n  // how much of the sun's warmth there is: golden hour in from 14\xB0 up, full\n  // from the horizon to 3\xB0 under, gone by 9\xB0 under\n  float warmth = smoothstep(0.25, 0.03, sunEl) * smoothstep(-0.16, -0.05, sunEl);\n  if (warmth > 0.001) {\n    // the band's height in h: climbs as the sun goes down, then collapses\n    float bandTop = 0.22 + 0.30 * smoothstep(0.10, -0.03, sunEl) - 0.34 * smoothstep(-0.05, -0.15, sunEl);\n    // a harder sunset climbs higher and goes redder\n    bandTop *= 0.75 + 0.25 * u_sunset.x;\n    float y = h / max(bandTop, 0.05);\n    vec3 red = vec3(1.0, 0.36, 0.14), orange = vec3(1.0, 0.58, 0.22), yellow = vec3(1.0, 0.86, 0.50);\n    vec3 warmCol = y < 0.35 ? mix(red, orange, y / 0.35) : mix(orange, yellow, min((y - 0.35) / 0.65, 1.0));\n    // redder the lower the sun: the light has farther to come\n    warmCol = mix(warmCol, warmCol * vec3(1.0, 0.72, 0.55), smoothstep(0.03, -0.08, sunEl) * 0.6);\n    warmCol = mix(warmCol, warmCol * vec3(1.0, 0.70, 0.55), clamp(u_sunset.x - 1.0, 0.0, 1.0) * 0.6);\n    // the far side's share is pinker: it is lit light, not the sun's own\n    warmCol = mix(mix(warmCol, vec3(0.95, 0.62, 0.62), 0.5), warmCol, smoothstep(-0.3, 0.6, towardSun));\n    float wedge = (1.0 - smoothstep(0.45, 1.0, y)) * side * warmth;\n    disp = mix(disp, warmCol, min(wedge * 0.85 * u_sunset.x, 1.0));\n    // a lavender wash where the band meets the blue: faint all round, more\n    // on the sun's side\n    vec3 mauve = vec3(0.60, 0.42, 0.62);\n    float band = smoothstep(0.6, 1.05, y) * (1.0 - smoothstep(1.3, 2.0, y)) * warmth;\n    disp = mix(disp, mauve, min(band * (0.12 * u_sunset.y + 0.18 * side), 1.0));\n    wide = max(wide, wedge * 0.5);\n  }\n\n  // \u2500\u2500 Anti-twilight: the Earth's shadow and the Belt of Venus \u2500\u2500\n  // Opposite a sun just under the horizon, the Earth's own shadow climbs the\n  // sky as a band of blue-grey, and above it the air still in sunlight sends\n  // back reddened light as a band of rose \u2014 the anti-twilight arch. The\n  // shadow's edge stands about as high as the sun is deep, arching down away\n  // from the antisolar point; the belt rides a few degrees above it. In by\n  // sundown, gone by civil dusk, and the same again before sunrise. Without\n  // it the far horizon at magic hour was only the amber's leftover, a beige\n  // where the real sky goes cool.\n  float twi = smoothstep(0.04, -0.01, sunEl) * smoothstep(-0.14, -0.06, sunEl);\n  float away = smoothstep(0.45, -0.55, towardSun);\n  float amt = twi * away;\n  if (amt > 0.001) {\n    float edge = max(-sunEl, 0.0) * max(-towardSun, 0.0);\n    // the shadow: cooler and darker than the lit air above it, and it\n    // takes back the amber the far horizon was given above\n    float shadow = smoothstep(edge + 0.035, edge - 0.025, rd.y);\n    disp *= mix(vec3(1.0), vec3(0.72, 0.78, 0.94), shadow * amt * 0.8);\n    // the belt: a soft band of rose, brightest right above the shadow's\n    // edge and fading away upward into the blue \u2014 a sharp foot, a long head\n    float c = edge + 0.04;\n    float d = (rd.y - c) / (rd.y > c ? 0.085 : 0.035);\n    float belt = exp(-d * d) * smoothstep(-0.02, 0.01, rd.y);\n    // dimmer the deeper the sun: the sky it sits in is dimming too\n    vec3 rose = mix(vec3(0.60, 0.34, 0.42), vec3(0.98, 0.62, 0.64), smoothstep(-0.08, 0.0, sunEl));\n    disp = mix(disp, rose, belt * amt * 0.36);\n    wide = max(wide, belt * amt * 0.36 * 0.5);\n  }\n  return disp;\n}\n\n// what the weather does to the sky's color, wherever it is looked at\nvec3 skyWeather(vec3 disp, float dayF, float gloom) {\n  // overcast: the sky's blue drains toward a bright grey (including the sky peeking through gaps)\n  float overcastSky = smoothstep(0.5, 0.95, u_cover);\n  disp = mix(disp, mix(vec3(0.050, 0.055, 0.070), vec3(0.70, 0.73, 0.76), dayF), overcastSky * 0.85);\n  // severe weather: darken the whole sky to a leaden grey\n  disp = mix(disp, vec3(0.16, 0.18, 0.21) * (0.25 + 0.75 * dayF), gloom * 0.75);\n  return disp;\n}\n\n\n// One layer of the cloud stack: a display-space wash, disp = mix(disp, col, a).\n//\n// The split variant (CLOUD_SPLIT, compiled only when cloudScale is asked for)\n// uses that a run of such washes composes to a single affine map\n// disp -> disp * cT + cC \u2014 cT what the stack lets through, cC what it adds \u2014\n// and accumulates the map instead, which is what lets the stack be drawn on\n// its own at a lower resolution and laid over the sky afterwards\n// (u_cloudMode). Mathematically identical to washing disp layer by layer.\n//\n// Without it, every macro below reduces to the one-pass shader as it always\n// was. That matters for more than tidiness: carrying the split's unused\n// branches and sampler cost the one pass 6-16% even with no clouds at all\n// (an M2 Max, paired GPU timer queries), a whole-program effect of their mere\n// presence.\n#define OVER(col, a) { float a_ = (a); cC = mix(cC, (col), a_); cT *= 1.0 - a_; }\n#define CLOUD_STACK (u_cloudMode < 1.5)\n#define SKY_LIGHT (u_cloudMode < 0.5 || u_cloudMode > 1.5)\n\n// A layer's wash, and how the layer moves: v, the velocity across the cloud\n// plane (rd.xz / rdY) at which a point of its pattern drifts, per unit of\n// u_windOff (it moves by -v\xB7dw). Everywhere but a sky cache's keyframe the\n// motion is dropped unread and this is OVER. In the keyframe the texel's\n// one velocity is taken from its layers, for the composite to move its\n// picture by (see cacheFetch). One picture of several layers can only move\n// one way: where layers cross, whichever is followed, the rest are moved\n// wrongly and dissolve where they belong, or worse, a faint fast layer\n// over a slow textured one drags the texture along with it and snaps it\n// back each keyframe, a shimmer in the grain. So each layer counts by the\n// square of how much of the texel it is, behind what lies in front of it\n// (mvW the sum; the whole wash, as the colour is, so a layer in front\n// scales every one behind it by (1 - a)\xB2), and by how slowly it moves: the\n// most of the texel wins, and between two alike the slower \u2014 a fast faint\n// scud over a cirrocumulus sheet dissolves as the cache always drew it\n// rather than dragging the sheet\n#define OVERM(col, a, v) OVER(col, a)\n";var halos_default="// \u2500\u2500 Ice halos \u2500\u2500\n// What the ice crystals of a cirrostratus do with the sun and the moon: the\n// 22\xB0 halo (refraction through the crystals, red on its inner edge) and a\n// pillar of light standing on a sun at the horizon, off the flat faces of\n// falling plates; and high over a sun below 32 degrees, the circumzenithal\n// arc. The moon gets its halo too. Linear light to add; nothing without the\n// veil. (The parhelia are drawn from any ice, veil or not: see parhelia().)\nvec3 iceHalo(vec3 rd, float el, vec3 sunDir, float sunAng, float sunVis,\n             vec3 moonDir, float moonAng, float moonVis, float nightF) {\n  float ice = u_high.y;\n  if (ice < 0.001 || rd.y < 0.0) return vec3(0.0);\n  // The crystals are where the veil is. A halo drawn evenly round the sun is\n  // a drawn circle; the real one is patchy and broken where the veil thins,\n  // so everything here is weighted by the veil's own density along this ray\n  vec2 vuv = rd.xz / max(rd.y, 0.03) * (3.2 * 0.5) + vec2(u_windOff * 0.3, u_windOff * 0.045);\n  float veil = 0.35 + 0.65 * smoothstep(0.30, 0.72, fbm4(vuv + vec2(u_evo * 0.15, 0.0)));\n  vec3 add = vec3(0.0);\n  if (sunVis > 0.0) {\n    float sunEl = sunDir.y;\n    // the 22\xB0 halo: a sharp inner edge, red, and a long fade outward into a\n    // faint brightening of the sky \u2014 the refraction has a minimum deviation\n    // and no maximum. The inside of the ring is a shade darker than the sky\n    float d = sunAng - 0.379;\n    float ring = smoothstep(-0.014, 0.006, d) * exp(-max(d, 0.0) * 22.0);\n    vec3 ringCol = mix(vec3(1.0, 0.62, 0.50), vec3(1.0, 0.96, 0.90), smoothstep(0.0, 0.035, d));\n    add += L(ringCol) * ring * 0.16 * sunVis;\n    // the pillar: a column above and below a sun near the horizon\n    float lowP = smoothstep(0.20, 0.02, sunEl) * smoothstep(-0.08, 0.0, sunEl);\n    if (lowP > 0.0) {\n      vec2 hs = normalize(sunDir.xz + vec2(1e-5)), hr = normalize(rd.xz + vec2(1e-5));\n      float dAz = acos(clamp(dot(hs, hr), -1.0, 1.0)) * sqrt(max(1.0 - rd.y * rd.y, 0.0));\n      float dEl = el - u_sun.x;\n      float column = exp(-dAz * dAz / 0.0008) * exp(-abs(dEl) * 12.0) * smoothstep(0.0, 0.02, abs(dEl));\n      add += L(vec3(1.0, 0.70, 0.45)) * column * 0.25 * lowP * sunVis;\n    }\n    // the circumzenithal arc: light in through the top face of a flat plate\n    // and out through a side, a 90 degree prism. The top face keeps the\n    // horizontal part of the ray and the side face the vertical, which puts\n    // the arc on a circle round the zenith at sin(altitude) = sqrt(n^2 -\n    // cos^2(sun altitude)): 32 degrees from the zenith with the sun on the\n    // horizon, closing to nothing at the zenith as the sun reaches 32.2.\n    // Red bends least, so it is the lower edge, toward the sun, and the\n    // violet the upper. Brightest with the sun near 22, and the most\n    // saturated thing a veil does \u2014 the dispersion is not smeared out by\n    // the spread of crystal tilts the way the 22 degree ring's is\n    float czaSun = smoothstep(0.04, 0.26, sunEl) * smoothstep(0.532, 0.44, sunEl);\n    if (czaSun > 0.0) {\n      vec2 hs = normalize(sunDir.xz + vec2(1e-5)), hr = normalize(rd.xz + vec2(1e-5));\n      float dAz = acos(clamp(dot(hs, hr), -1.0, 1.0));\n      // a quarter turn of arc, its ends fading\n      float span = smoothstep(0.92, 0.55, dAz);\n      float c2 = 1.0 - sunEl * sunEl;\n      float sRed = sqrt(max(1.307 * 1.307 - c2, 0.0));\n      float sBlue = sqrt(max(1.317 * 1.317 - c2, 0.0));\n      // 0 at the red edge, 1 at the violet, measured in the sine of the\n      // altitude (the arc is only a couple of degrees wide, so that is near\n      // enough even)\n      float t = (rd.y - sRed) / max(sBlue - sRed, 1e-4);\n      float band = smoothstep(-0.45, 0.10, t) * (1.0 - smoothstep(0.80, 1.45, t));\n      vec3 czaCol = vec3(1.0, 0.25, 0.12);\n      czaCol = mix(czaCol, vec3(1.0, 0.85, 0.20), smoothstep(0.05, 0.30, t));\n      czaCol = mix(czaCol, vec3(0.30, 0.95, 0.45), smoothstep(0.30, 0.55, t));\n      czaCol = mix(czaCol, vec3(0.25, 0.45, 1.0), smoothstep(0.55, 0.80, t));\n      czaCol = mix(czaCol, vec3(0.50, 0.30, 1.0), smoothstep(0.80, 1.05, t));\n      add += L(czaCol) * band * span * czaSun * 0.85 * sunVis;\n    }\n  }\n  if (moonVis > 0.0) {\n    // A moon's halo is soft: its light is a fraction of the sun's, and what\n    // shows is less an edge than a band where the veil is a shade brighter,\n    // over a veil already glowing round the moon itself (the aureole \u2014\n    // light the crystals send on almost straight). The ring's inside is only\n    // a little darker than the ring; the glow keeps it from being a hole\n    float d = moonAng - 0.379;\n    float ring = smoothstep(-0.035, 0.012, d) * exp(-max(d, 0.0) * 11.0);\n    float aureole = exp(-moonAng / 0.045) * 0.45 + exp(-moonAng / 0.24) * 0.16;\n    // faintly colored, as the sun's is: red on the inner edge (red bends\n    // least, so it reaches the smallest angle), through yellow to white, and\n    // a trace of blue where the band fades outward\n    vec3 ringCol = mix(vec3(1.0, 0.50, 0.36), vec3(1.0, 0.86, 0.62), smoothstep(-0.025, 0.012, d));\n    ringCol = mix(ringCol, vec3(0.92, 0.95, 1.0), smoothstep(0.012, 0.05, d));\n    ringCol = mix(ringCol, vec3(0.70, 0.82, 1.0), smoothstep(0.05, 0.13, d));\n    add += (L(ringCol) * ring * 0.12 + L(vec3(0.92, 0.95, 1.0)) * aureole) * moonVis * u_moon.z * nightF;\n  }\n  return add * ice * veil;\n}\n\n// The grain of a rain shaft, seen from tens of kilometres off: x is the\n// sheets a curtain gathers into, a few degrees across, and y the streaks\n// within them. Both are noise stretched tall \u2014 most of the band high \u2014 so\n// they read as falling rain and never as cloud. Sampled on a circle round\n// the sky (the radius standing in for height, as the cumulonimbus does)\n// rather than at the raw azimuth, which would tear a seam due south where\n// atan wraps\n";var header_default="// The sky shader (the library's, ours): the uniforms, and how the textures are read. Parts follow in the order of shader.ts.\n// highp is optional for fragment shaders in WebGL1. Without this guard the\n// shader fails to compile outright on older mobile GPUs, and the sky silently\n// disappears (available === false). Banding gets worse at mediump, but a\n// degraded sky beats no sky.\nprecision highp float;\nprecision highp sampler2D;\nout vec4 fragColor;\n#define NOISEQ_FETCH(uv) texture(u_noiseQ, (uv))\n#define TURRET_FETCH(uv) texture(u_turrets, (uv))\n#define CLOUD_FETCH(uv) texture(u_clouds, (uv))\n\nuniform sampler2D u_noiseQ;  // the same lattice, each texel's square of four in rgba (vnoiseHQ)\n#ifdef FEAT_CB\nuniform sampler2D u_turrets; // each turret's thrust, height, center and hashes this frame, worked out on the CPU (turretThrust, rowTurret)\n#endif\n\nuniform vec4  u_frame;     // the viewport being drawn: origin xy, size zw (pixels)\nuniform float u_aspect;    // width / height of the picture this viewport stands for\nuniform float u_time;      // seconds\nuniform vec3  u_cam;       // yaw, pitch, fov (radians)\nuniform vec2  u_sun;       // sun's elevation, azimuth (radians)\nuniform vec3  u_moon;      // moon's elevation, azimuth (radians), and its light: the lit fraction of the disc, dimmed by the Earth's shadow\nuniform float u_moonEclipse; // how much of the moon's disc is in the Earth's umbra, 0..1\nuniform float u_cover;     // 0..1 total occlusion (accumulated from the cloud-genus mix)\nuniform vec3  u_high;      // amount of the ten cloud genera: cirrus Ci, cirrostratus Cs, cirrocumulus Cc\nuniform vec4  u_parhelia;       // the parhelia now (parheliaShape, parheliaAmounts): the red's azimuth off the sun, the spectrum's width, how bright each is, the side of lesser azimuth and of greater\nuniform vec3  u_mid;       //                                 altostratus As, altocumulus Ac, nimbostratus Ns\nuniform vec4  u_low;       //                                 stratus St, stratocumulus Sc, cumulus Cu, cumulonimbus Cb\nuniform float u_rain;      // 0..1 rain\nuniform float u_bow;       // 0..1 rain, as the weather has it (the sky itself is drawn dry): the rainbow alone reads it\nuniform float u_snow;      // 0..1 snow\nuniform float u_wind;      // 0..1 wind\nuniform float u_thunder;   // 0..1 thunder\nuniform float u_haze;      // 0..1 haze\nuniform float u_lent;      // 0..1 lenticular banks low over the horizon (features.lenticular)\nuniform vec4  u_cbFeat;    // cumulonimbus companion forms: anvil, veil; the storm's distance; its softness\nuniform float u_anvilFed;  // 1 when a turret feeds an anvil this frame, or has just let one go (feedsAnvil); 0, no plate anywhere\n#define ANVIL_AMOUNT u_cbFeat.x\n#define LENT_AMOUNT u_lent\nuniform float u_windOff;   // wind's integrated offset (speed\xD7dt accumulated on the CPU side)\nuniform float u_evo;       // shape evolution's integrated offset (same idea)\nuniform float u_headroom;  // display ceiling in multiples of SDR white. 1 = SDR\nuniform vec4  u_sky;       // celestial: bortle, milkyWay, meteors/hr, the share of them a shower's (fanning from u_radiant)\nuniform vec3  u_seed;      // the seed's streams: lightning, meteors\nuniform vec2  u_radiant;   // meteor radiant in the horizon frame: elevation, azimuth (radians), from its place among the stars (renderer.ts)\nuniform float u_snowRun;   // how far the snow has come along its way, integrated on the CPU (see snowVelocity)\nuniform vec3 u_snowVel;    // and how fast it is coming now: a calm fall is 1 long\nuniform vec2  u_sunset;    // sunset: the warmth of the band on the sun's side, the glow all round\nuniform vec4  u_sunLook;   // the sun's disc and glare (sunShape): its core's falloff in the sky, and on the sea; the glare's strength; the limb the corona is measured from (radians)\nuniform float u_aurora;    // 0..1 how much aurora is in the sky\nuniform float u_contrails; // 0..1 how often a jet draws a trail\nuniform float u_rays;      // 0..1 crepuscular rays, in the split variant's composite\nuniform float u_cloudMode; // 0 = one pass, 1 = the cloud stack alone, 2 = composite it from u_clouds\nuniform sampler2D u_clouds; // the cloud stack drawn by mode 1: rgb = what it adds, a = what it lets through\n\n// How much of the sky one pixel spans, the angle every footprint-dependent\n// width in the cloud stack is taken from (the florets' octave, the folds'\n// and the outline's fades). On screen that is the view's own: its fov over\n// its height. In a sky cache's keyframe it is the texel's \u2014 its elevation\n// step, or its azimuth step across the parallel where that is the wider \u2014\n// but never finer than the view the keyframe is built for: a keyframe\n// denser than the screen would draw edges sharper than a pixel, and the\n// composite's bilinear read of them, minifying with no mip, would alias\n#define PX_ANGLE(d) (u_cam.z / u_frame.w)\n\n// how many radians the default framing (fov 0.86) shows top to bottom, near\n// the middle. The falling rain and snow were tuned in screen units at that\n// framing; dividing by this re-expresses those scales per radian of view\nconst float FALL_REF = 0.88;\n";var light_default="vec3 encodeSrgb(vec3 c) {\n  c = max(c, 0.0);\n  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));\n}\n\n/**\n * An artistic overlay: a wash of the whole picture toward some color.\n *\n * Unlike adding light, this is not a physical process \u2014 it is a chosen\n * appearance, and every one of these was hand-tuned as a display-space blend. So\n * do the blend where it was authored and come back to linear. That keeps the\n * palette exactly as published while the additive light stays correct.\n */\nvec3 overlay(vec3 lin, vec3 dispCol, float a) {\n  return L(mix(encodeSrgb(lin), dispCol, a));\n}\n\n// How much light each source emits, in multiples of SDR white. Nowhere near\n// physically right (the sun is ~10^5 SDR white); these are set to what reads\n// correctly once the shoulder has them.\n//\n// SUN_LUM deliberately blooms wider than the pre-linear-light renderer did. That\n// is not drift to be corrected \u2014 a sun you cannot look at is what the eye\n// actually reports, and it was judged closer to perception than the old flat\n// disc. Emission is the one place this pipeline is *meant* to depart from the\n// published look; brightness that leaks in anywhere else is a bug.\n//\n// Raise u_headroom and this is the range they expand into.\nconst float SUN_LUM   = 12.0;\nconst float HALO_LUM  = 1.6;\nconst float FLASH_LUM = 6.0;\nconst float MOON_LUM  = 2.6;\nconst float AURORA_LUM = 1.4;\n\n/**\n * Linear scene light \u2192 display.\n *\n * Scene-referred, so every stage here means what it says: the exposure is a\n * multiply, the contrast pivots on 18% grey, and the highlights desaturate the way\n * film does. None of that was expressible while compositing ran on gamma-encoded\n * values.\n *\n * The shoulder is identity below the knee (0.8), so only blown highlights are shaped.\n * The same shoulder is what expands into u_headroom when there is HDR to expand\n * into.\n */\nvec3 tonemap(vec3 c) {\n  const float KNEE = 0.8;\n  c = max(c, 0.0);\n  // x/(1+x) shoulder, rescaled to start with slope 1 at the knee and approach\n  // the headroom as x grows\n  vec3 hi = max(c - KNEE, 0.0);\n  float span = max(u_headroom - KNEE, 1e-4);\n  return min(c, KNEE) + span * (hi / (span + hi));\n}\n";var meteors_default="/**\n * One meteor from one independent stream. See meteorStreak for the rate maths.\n *\n * As real meteors go: each comes from a radiant (the shower's, or for a sporadic its own, somewhere above the horizon and more often high\n * than low) and runs along a great circle away from it. It lights some 110 km up and is gone by 80 km, so its trail is short near the\n * radiant and longest about 90 degrees from it (length by the sine of that angle): typically 5 to 30 degrees, most about 10 to 15. It\n * lasts 0.15 to 0.7 s. Near the horizon it is farther off: shorter, slower and dimmer. One in sixteen is a fireball: longer, slower,\n * brighter, with a train that lingers.\n */\nvec3 meteorOne(vec3 rd, float t, float rate, float hasRadiant, vec2 radiant, float seed) {\n  const float CELL = 1.6;                       // seconds per slot\n  const float BURN_IN = 0.72;                   // the head keeps moving as it goes out: from here, in units of its flight\n  const float BURN_OUT = 1.20;\n  float slot = floor(t / CELL) + seed;\n  float p = hash11(slot * 1.37);\n  if (p > clamp(rate / 3600.0 * CELL, 0.0, 0.92)) return vec3(0.0);\n  float fb = step(0.94, hash11(slot * 23.7));\n\n  // where in the sky it is: anywhere above the horizon (a little up, so it is not lost behind the land)\n  float a = hash11(slot * 3.11) * 6.2831;\n  float e = asin(mix(0.08, 1.0, hash11(slot * 5.77)));   // even over the sky's area\n  vec3 origin = dirFromAngles(e, a);\n  // its radiant: the shower's, or a sporadic's own (above the horizon; denser high up, as the rate goes with its elevation's sine)\n  // hasRadiant: the share of meteors that are the shower's, this one's by its hash\n  vec3 rad = hash11(slot * 29.3) < hasRadiant\n    ? dirFromAngles(radiant.x, radiant.y)\n    : dirFromAngles(asin(sqrt(hash11(slot * 7.3))), hash11(slot * 9.13) * 6.2831);\n  float cosD = clamp(dot(origin, rad), -0.999, 0.999);\n  float sinD = sqrt(1.0 - cosD * cosD);          // the sine of its distance from the radiant\n  if (sinD < 0.02) return vec3(0.0);             // at the radiant itself: a point, not a streak\n  vec3 dir = normalize(origin * cosD - rad);     // along the great circle, away from the radiant\n  dir = normalize(dir - origin * dot(dir, origin));\n\n  // how far off it is: at the zenith about 100 km, toward the horizon several times that\n  float near = mix(0.35, 1.0, sin(e));\n  // its length on the sky, radians: 5 to 30 degrees, most short, by the sine of its distance from the radiant and its nearness\n  float u = hash11(slot * 11.7);\n  float span = radians(6.0 + 26.0 * u * u) * (0.3 + 0.7 * sinD) * near * (1.0 + 0.6 * fb);\n  float dur = (0.15 + 0.45 * hash11(slot * 19.1)) * (1.0 + 0.5 * fb) / mix(0.7, 1.0, near); // seconds\n  dur = min(dur, CELL * 0.98 / (BURN_OUT + 0.6 * fb));\n\n  float ph = fract(t / CELL);\n  float travel = ph * CELL / dur;                // 1.0 at the nominal end, keeps rising\n  if (travel > BURN_OUT + 0.6 * fb) return vec3(0.0);\n\n  float along = dot(rd, dir);\n  float front = dot(rd, origin);\n  if (front < cos(span + 0.05)) return vec3(0.0);\n  float perp = length(rd - dir * along - origin * front);\n\n  float head = travel * span;                    // never clamped: it never halts\n  float back = head - along;\n  if (back < 0.0) return vec3(0.0);\n  // the trail marks where the head has been, so it grows out of nothing\n  float trailLen = min(span * 0.88, head);\n  if (back > trailLen) return vec3(0.0);\n  float w01 = clamp(back / max(trailLen, 1e-4), 0.0, 1.0);\n\n  // near-constant width, about a pixel: a taper reads as a comet. Brightness carries the shape\n  float width = mix(0.0019, 0.0016, w01) * (1.0 + 0.8 * fb);\n  float core = exp(-(perp * perp) / (width * width));\n  float prof = smoothstep(0.0, 0.07, w01) * (1.0 - smoothstep(0.30, 1.0, w01));\n  float age = back / max(span, 1e-4);            // in flights: the tail is left behind, not towed\n  prof *= exp(-age * 3.2);\n  prof = mix(prof, max(prof, exp(-age * 1.2) * 0.35), fb); // the fireball's train\n  // it brightens as it goes deeper, then burns out over a smooth ramp while still moving\n  float burn = 1.0 - smoothstep(BURN_IN, BURN_OUT + 0.6 * fb, travel);\n  burn *= burn;\n  float life = smoothstep(0.0, 0.035 * CELL / dur, ph) * burn * mix(0.6, 1.0, smoothstep(0.0, 0.7, travel));\n\n  // most are white to pale yellow; some green (magnesium), a few orange (sodium)\n  float hue = hash11(slot * 17.3);\n  vec3 trailCol = hue < 0.55 ? vec3(1.00, 0.97, 0.88)\n                : hue < 0.80 ? vec3(1.00, 0.88, 0.55)\n                : hue < 0.93 ? vec3(0.66, 1.00, 0.72)\n                             : vec3(1.00, 0.72, 0.45);\n  vec3 col = mix(trailCol, vec3(1.0), (1.0 - smoothstep(0.0, 0.30, w01)) * 0.7);\n  // dimmer toward the horizon: farther, through more air\n  float bright = (0.7 + 0.5 * hash11(slot * 13.9)) * near * (1.0 + 5.0 * fb);\n  return col * core * prof * life * bright;\n}\n\n/**\n * Meteors \u2014 the same event machinery as lightning: chop the clock into slots,\n * hash each one, and fire if it clears the threshold.\n *\n * Drawn in ray space, so a meteor stays where it is in the sky while the view\n * swings rather than being glued to the frame.\n *\n * zhr is a real ZHR, and a ZHR is defined for an observer watching the *whole\n * sky*. A 49-degree frame covers under a tenth of it, so an honest ZHR 100 puts\n * roughly one meteor in shot every few minutes \u2014 correct, and useless as a\n * control. What was actually wrong was the ceiling: one meteor per slot capped\n * the whole-sky rate no matter how high the number went. Several independent\n * streams run in parallel now, each carrying its share, so the rate means\n * something across the range and more than one can be in the air at once (which\n * is what shower photographs show anyway).\n */\nvec3 meteorStreak(vec3 rd, float t, float zhr, float hasRadiant, vec2 radiant) {\n  if (zhr < 0.01) return vec3(0.0);\n  const int STREAMS = 24; // enough that the slider's top (some 14 a second over the whole sky) is met, not capped\n  vec3 total = vec3(0.0);\n  for (int k = 0; k < STREAMS; k++) {\n    float fk = float(k);\n    // offset each stream's clock and its hash, or all four fire together\n    total += meteorOne(rd, t + fk * 0.31, zhr / float(STREAMS), hasRadiant, radiant, fk * 131.7 + u_seed.y);\n  }\n  return total;\n}\n";var noise_default2="// The sampler's precision is what carries vnoise's interpolation, not the\n// texel's: at the default lowp a filtered fetch comes back in ~1/128 steps and\n// every cloud edge terraces. The texels themselves are only 8-bit endpoints.\nuniform sampler2D u_noise;   // the baked value-noise lattice \u2014 see noise.ts\n#define NOISE_FETCH(uv) texture(u_noise, (uv))\nfloat vnoise(vec2 p) {\n  vec2 i = floor(p), f = fract(p);\n  f = f * f * (3.0 - 2.0 * f);\n  return NOISE_FETCH((i + f + 0.5) * NOISE_INV).r;\n}\nfloat fbm(vec2 p) {\n  float v = 0.0, a = 0.5;\n  for (int i = 0; i < 5; i++) {\n    v += a * vnoise(p);\n    p = p * 2.03 + vec2(17.3, 9.1);\n    a *= 0.5;\n  }\n  return v;\n}\nfloat fbm4(vec2 p) {\n  float v = 0.0, a = 0.5;\n  for (int i = 0; i < 4; i++) {\n    v += a * vnoise(p);\n    p = p * 2.03 + vec2(17.3, 9.1);\n    a *= 0.5;\n  }\n  return v;\n}\n// two octaves, for modulators that only need broad unevenness cheaply\nfloat fbm2(vec2 p) {\n  return vnoise(p) * 0.667 + vnoise(p * 2.03 + vec2(17.3, 9.1)) * 0.333;\n}\n// fbm (the sum itself exactly fbm's), and in b its three coarsest octaves alone,\n// the third at twice its weight, so a fold has a little relief in it\nfloat fbmCoarse(vec2 p, out float b) {\n  float v = 0.0, a = 0.5;\n  b = 0.0;\n  for (int i = 0; i < 5; i++) {\n    float n = vnoise(p);\n    v += a * n;\n    if (i == 1) b = v;\n    if (i == 2) b += 2.0 * a * n;\n    p = p * 2.03 + vec2(17.3, 9.1);\n    a *= 0.5;\n  }\n  return v;\n}\n";var NOISE_SIZE=256;var f=Math.fround;var K=f(.1031);var C=f(33.33);var fract=x=>f(x-Math.floor(x));function hash12(x,y){let a=fract(f(x*K));let b=fract(f(y*K));let c=a;const d=f(f(f(a*f(b+C))+f(b*f(c+C)))+f(c*f(a+C)));a=f(a+d);b=f(b+d);c=f(c+d);return fract(f(f(a+b)*c))}var cached=null;function noiseLattice(){if(cached)return cached;const data=new Uint8Array(NOISE_SIZE*NOISE_SIZE);for(let y=0;y<NOISE_SIZE;y++){for(let x=0;x<NOISE_SIZE;x++){data[y*NOISE_SIZE+x]=Math.round(hash12(x,y)*255)}}cached=data;return data}var cachedQuads=null;function noiseQuads(){if(cachedQuads)return cachedQuads;const l=noiseLattice();const n=NOISE_SIZE;const data=new Uint8Array(n*n*4);for(let y=0;y<n;y++){const y1=(y+1)%n;for(let x=0;x<n;x++){const x1=(x+1)%n;const o=(y*n+x)*4;data[o]=l[y*n+x];data[o+1]=l[y*n+x1];data[o+2]=l[y1*n+x];data[o+3]=l[y1*n+x1]}}cachedQuads=data;return data}var parhelia_default=`// \u2500\u2500 Parhelia \u2500\u2500
// Plates falling flat in any thin ice cloud, on the parhelic line level with
// the sun and either side of it: a compact spot with the spectrum drawn out
// along the line, red toward the sun, and a pale tail trailing away. They are
// where the ice is, read at the parhelion from the very layers the stack draws here
// (the cirrus's strands, the veil, the cirrocumulus's grains), so one comes
// and goes as the cloud drifts through it, and open sky shows none.
// Brightest with the sun low, gone above 45\xB0 or so, and only where the plates
// have settled at all, which few skies' have (parheliaPlates).
//
// Linear light, and how much of the pixel it takes (0: off the parhelion). Laid over
// rather than added: added alone, an orange on a blue sky comes out pink, and
// on a bright pale one, where the channels have no headroom, hardly shows.
// The photographs show it plainly colored on either, the sky's blue falling
// away inside the spot by as much as a third. iceT is what the ice layers let
// through here (for the composite, which has them only baked into the stack).
vec4 parhelia(vec3 rd, float el, float rdY, float horizonFade, vec3 sunDir, float sunVis,
            vec3 cloudSun, float gloom, out float iceT) {
  iceT = 1.0;
  float dEl = el - u_sun.x;
  if (abs(dEl) > 0.045 || sunVis <= 0.0 || rd.y <= 0.0) return vec4(0.0);
  vec2 hs = normalize(sunDir.xz + vec2(1e-5)), hr = normalize(rd.xz + vec2(1e-5));
  // this side's own, the plates being settled more on one side than the other
  float bright = hr.x * hs.y - hr.y * hs.x > 0.0 ? u_parhelia.w : u_parhelia.z;
  if (bright <= 0.0) return vec4(0.0);
  // azimuth from the sun, either way, against the red's (u_parhelia.x, see
  // parheliaShape); in sky radians along the parhelic line, a circle smaller
  // than the horizon by cos e
  float x = (acos(clamp(dot(hr, hs), -1.0, 1.0)) - u_parhelia.x) * sqrt(1.0 - sunDir.y * sunDir.y);
  if (x < -0.03 || x > 0.16) return vec4(0.0);

  float t = x / u_parhelia.y;
  // spread up and down the line by the plates' tilt; the tail is the thinner
  float sigma = 0.017 * (1.0 - 0.50 * smoothstep(0.0, 0.08, x));
  float across = exp(-dEl * dEl / (sigma * sigma));
  // soft on the sun's side too, and past the colors a tail fading to nothing
  float tt = max(t - 0.35, 0.0);
  float along = smoothstep(-0.60, 0.25, t) * mix(0.20, 1.0, exp(-tt * tt / 0.30))
              * exp(-max(x - u_parhelia.y, 0.0) / 0.05) * smoothstep(0.16, 0.09, x);
  if (across * along < 0.002) return vec4(0.0);

  // how much ice is here. Thin cloud makes the parhelion, so this climbs fast and
  // levels off: a cirrus of a quarter is nearly enough, a trace of one faint
  float ci = 0.0, ciP = 0.0, cc = 0.0, ccP = 0.0, veil = 0.0, sx = 0.0;
  if (u_high.x > 0.001) {
    vec2 uv = planeUV(rd, rdY, 3.2, u_windOff * 0.3) + vec2(u_windOff * 0.14, 0.0);
    ci = filament(uv);
    // (most of it from the patch the strands are gathered in, its own noise:
    // the ice between them too thin to see still throws light, and a parhelion is a
    // smooth spot in a thin patch, not cut out in the strands' stripes)
    ciP = (ci * 0.4 + 0.6 * smoothstep(0.32, 0.62, fbm4(uv * 0.20 + 13.0))) * u_high.x;
    ci *= u_high.x;
  }
  if (u_high.y > 0.001) {
    // (the one fbm the veil's stratiform and the halo's patchiness both read)
    float d = fbm4(planeUV(rd, rdY, 3.2 * 0.5, u_windOff * 0.3) + vec2(u_evo * 0.15, 0.0));
    veil = u_high.y * (0.35 + 0.65 * smoothstep(0.30, 0.72, d));
    sx = mix(1.0, smoothstep(0.34, 0.70, d), 0.35) * u_high.y;
  }
  if (u_high.z > 0.001) {
    vec2 uv = planeUV(rd, rdY, 3.2 * 5.5, u_windOff * 0.3);
    vec4 g = flocks(uv, 3.6, 1.0, 0.16, u_high.z, 3.0, vec2(0.0), false, planeFoot(rd, rdY, 3.2 * 5.5));
    cc = g.x;
    // (and the flock the grains are gathered in, likewise)
    ccP = (g.z * 0.3 + g.w * 0.7) * u_high.z;
  }
  iceT = (1.0 - ci * 0.72 * horizonFade * (1.0 - gloom * 0.8))
       * (1.0 - sx * 0.45 * horizonFade)
       * (1.0 - cc * horizonFade);
  float ice = 1.0 - exp(-(ciP * 8.0 + veil * 3.0 + ccP * 6.0));
  // (seen long through the layer, near the horizon, it holds up better than
  // the cloud's own fade to haze)
  float amt = across * along * ice * bright * sunVis * sqrt(horizonFade);
  if (amt <= 0.0) return vec4(0.0);

  vec3 hue = vec3(1.0, 0.45, 0.32);
  hue = mix(hue, vec3(1.0, 0.68, 0.30), smoothstep(-0.20, 0.16, t));
  hue = mix(hue, vec3(1.0, 0.92, 0.42), smoothstep(0.14, 0.42, t));
  hue = mix(hue, vec3(0.80, 0.97, 0.66), smoothstep(0.40, 0.68, t));
  hue = mix(hue, vec3(0.66, 0.82, 0.98), smoothstep(0.66, 0.96, t));
  hue = mix(hue, vec3(0.96, 0.96, 0.98), smoothstep(0.92, 1.40, t));
  // the low sun's own color: a parhelion beside a red sun is a redder one
  return vec4(L(hue) * mix(vec3(1.0), L(cloudSun), 0.6), min(amt * 0.9, 0.8));
}

// A cluster of round lobes (the cauliflower texture of cumulus/cumulonimbus).
//
// As long as noise is cut with a threshold, the boundary is fractal at every
// scale. Dropping octaves smooths it, but never makes it round (it just
// becomes a formless, meandering shape). Cutting a sum of jittered spheres
// on a grid, on the other hand, always gives a boundary made of overlapping
// circular arcs. Real cumulus silhouettes look like "arcs joined together"
// precisely because they *are* a cluster of risen bubbles \u2014 this construction
// mirrors that origin directly.
#ifdef FEAT_CB
float blobs(vec2 p, float radius) {
  vec2 ip = floor(p), fp = fract(p);
  float sum = 0.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 o = vec2(hash12(ip + g), hash12(ip + g + 31.7));
      float r = radius * (0.60 + 0.70 * hash12(ip + g + 7.3));
      vec2 d = g + o - fp;
      float q = max(1.0 - dot(d, d) / (r * r), 0.0);
      sum += q * q;   // squaring smooths the falloff at the edge
    }
  }
  return sum;
}
#endif

// lens-flare ghost (a soft disc)
float ghost(vec2 p, vec2 pos, float r, float aspect) {
  float d = length((p - pos) * vec2(aspect, 1.0));
  return smoothstep(r, r * 0.4, d);
}
`;var bolt_default="  // \u2500\u2500 The bolt \u2500\u2500\n  // The flash lights the clouds from inside; now and then the channel itself\n  // shows beneath the base \u2014 a crooked line down to the horizon with a fork\n  // off it, there for a few frames and gone, a white-violet core in a blue\n  // glow, flickering as the return strokes follow. Drawn in ray space at a\n  // fixed azimuth, so it stands in the sky as the view swings, and after the\n  // clouds, which it hangs below. Every other slot or so; the rest are the\n  // sheet lightning the flash alone is\n  if (flash > 0.0 && ltPh < 0.10 && hash11(ltCell * 3.3) > 0.4) {\n    float azB = hash11(ltCell * 5.9) * 6.2831853;           // where it strikes\n    float top = 0.18 + hash11(ltCell * 7.1) * 0.25;         // the base it comes out of\n    float dAz = az - azB;\n    dAz -= 6.2831853 * floor(dAz / 6.2831853 + 0.5);        // the short way round\n    // the channel wanders as it comes down: three octaves along the elevation\n    float wob = (vnoise(vec2(el * 9.0, ltCell)) - 0.5) * 0.12\n              + (vnoise(vec2(el * 31.0, ltCell + 7.0)) - 0.5) * 0.04\n              + (vnoise(vec2(el * 90.0, ltCell + 13.0)) - 0.5) * 0.015;\n    float dx = (dAz - wob) * sqrt(max(1.0 - rd.y * rd.y, 0.0));   // across it, in sky radians\n    float span = smoothstep(top + 0.02, top - 0.04, el) * smoothstep(-0.01, 0.02, el);\n    float core = exp(-dx * dx / 0.000004) * span;\n    float glow = exp(-abs(dx) * 60.0) * span;\n    // a fork leaving the channel partway down, leaning off to one side\n    float forkAt = top * (0.35 + 0.4 * hash11(ltCell * 11.3));\n    float lean = (hash11(ltCell * 2.7) - 0.5) * 2.0;\n    float fdx = dx - (forkAt - el) * lean;\n    float below = step(el, forkAt);\n    float fork = (exp(-fdx * fdx / 0.000003) * 0.8 + exp(-abs(fdx) * 90.0) * 0.5)\n               * smoothstep(forkAt - 0.14, forkAt - 0.02, el) * below * span;\n    float strobe = 0.55 + 0.45 * step(0.5, fract(ltPh * 60.0 + ltCell));\n    vec3 bolt = (L(vec3(0.95, 0.90, 1.0)) * (core + fork)\n               + L(vec3(0.55, 0.60, 1.0)) * glow * 0.25) * strobe * FLASH_LUM * 1.5;\n    sky += bolt;\n    wide = max(wide, min(core + fork, 1.0) * 0.5);\n  }\n";var clouds_default2="  // \u2500\u2500 Clouds, precipitation: back to display space \u2500\u2500\n  // From here to the snow, every step is an overlay() \u2014 a wash authored as a\n  // display-space blend \u2014 save the one halo marked below. overlay() pays an\n  // encode and a decode (six pow()s) per call, per pixel, and back to back the\n  // decode of one only feeds the encode of the next. So this whole stretch\n  // stays encoded as disp and pays the pair once. That is exact, not an\n  // approximation: encodeSrgb(L(x)) is x for any x >= 0, and a mix() of\n  // non-negative colors with a weight in 0..1 cannot leave that range \u2014 every\n  // alpha below is within 0..1 and every color non-negative.\n  disp = encodeSrgb(sky);\n\n  // \u2500\u2500 Shared setup for the cloud layers (intersection of view ray \xD7 cloud plane) \u2500\u2500\n  float rdY = max(rd.y, 0.03);\n  float horizonFade = smoothstep(0.0, 0.24, rd.y);\n  float az = atan(rd.x, rd.z);\n  // the cloud plane's coordinate system is world xz; fold the sun direction onto the same plane\n  vec2 ldir = normalize(sunDir.xz + vec2(1e-4, 1e-4));\n  // display-encoded: this tints the cloud palette, which is authored there\n  vec3 cloudSun = mix(vec3(1.05, 1.0, 0.95), vec3(1.15, 0.50, 0.22), sunsetF * min(u_sunset.x, 1.0));\n  cloudSun = mix(cloudSun, cloudSun * vec3(1.0, 0.78, 0.62), sunsetF * clamp(u_sunset.x - 1.0, 0.0, 1.0) * 0.6);\n  // and redder still once the sun is under: what still reaches the high clouds has come the long way\n  cloudSun *= mix(vec3(1.0), vec3(1.0, 0.72, 0.58), smoothstep(0.02, -0.06, sunEl));\n\n  // the cloud plane's projection scale (= altitude). Higher layers are larger, so the same lump looks smaller\n  const float ALT_HIGH = 3.2;\n  const float ALT_MID = 1.8;\n  const float ALT_LOW = 0.95;\n  // The cumulus's base plane, and the size of its lumps. A plane's alt sets\n  // both how far off a lump at a given elevation is and, the field being one\n  // unit to a feature, how big it is against that distance \u2014 so read at\n  // ALT_LOW \xD7 2.5 with the field at its own size, a lump was a fifth of the\n  // base's height across and a fair sky came out a scatter of white flecks,\n  // an altocumulus. A fair-weather cumulus is about as wide as its base is\n  // high or more (a base a kilometre and a half up, lumps one to three\n  // across), so the field is read CU_L times coarser: the plane at alt / CU_L\n  // and the wind's offset with it, which leaves the lumps where they were in\n  // the world and moving across the sky at the same rate, only CU_L times\n  // larger (and the motion a sky cache reads, k / alt, unchanged)\n  const float CU_L = 2.0;\n  const float CU_ALT = ALT_LOW * 2.5 / CU_L;\n  // drawn out along the wind (x on the plane), a lump a little longer than\n  // it is broad, as the shear drags its turrets out\n  const float CU_STR = 1.15;\n  // the top of the slab over the base, as a fraction of the base's height:\n  // as deep again, a mediocris about as tall as it is wide. The climb\n  // between the planes is read at four heights (see the cumulus), and once\n  // the shift between two of them outgrows a lump the climb steps over it \u2014\n  // a crown floating clear above its base. So the depth is held to at most\n  // CU_KF field units of shift in all, a lump and a half, which takes over\n  // from some forty degrees down: the far lumps are drawn shallower than\n  // they stand, still one cloud each\n  const float CU_K = 1.0;\n  const float CU_KF = 2.0;\n  // how far the crown is carried downwind over its base, per unit of the\n  // slab's depth: the wind aloft is the stronger, so a lump leans with it\n  const float CU_LEAN = 0.35;\n  // how far under the threshold the base's density is read (its early-out\n  // set below that), for the climb and the fractus's gate\n  const float CU_M = 0.15;\n  // how the lump narrows as it climbs: at height u (of the slab) it\n  // reaches as far as the density stands CU_W u\xB2 over the threshold\n  const float CU_W = 0.06;\n  // how far from the sun a lump is lit from behind (keep backlitInView's\n  // cumulus gate at the same reach): CU_BACK under a low sun, out to\n  // CU_BACK_DAY under one well up, which models a lump's far side wherever\n  // the eye looks across the lump toward it\n  const float CU_BACK = 1.0;\n  const float CU_BACK_DAY = 1.3;\n  // the veil of fibres round a lump: how far out it reaches (in depth under\n  // the dome), how much further per unit of the lumps' fall downwind, and its\n  // alpha at its thickest\n  const float CU_FR = 0.16;\n  const float CU_FTAIL = 0.10;\n  const float CU_FV = 0.36;\n  // a cloud genus with amount 0 is skipped entirely \u2014 a clear sky costs almost nothing.\n  // So is every plane layer below the horizon: each one's alpha carries\n  // horizonFade, which is exactly zero there (half of every skybox bake)\n  bool above = horizonFade > 0.0;\n  float ramp = 0.08 + 0.14 * (1.0 - rdY);   // widen near the horizon to suppress aliasing\n\n  // In the split variant the stack accumulates as one wash (see OVER). Mode 0\n  // evaluates it here and applies it below; mode 1 evaluates it and stops\n  // there, writing it out for a later composite; mode 2 skips it and reads\n  // that composite instead \u2014 which is why every layer's gate carries stack.\n  vec3 cC = vec3(0.0);\n  float cT = 1.0;\n  bool stack = CLOUD_STACK;\n\n  // \u2500\u2500 High layer, 5000\u201313000m \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\n  // Cirrus Ci (mare's tail) \u2014 the first to blush pink at magic hour\n  if (u_high.x > 0.001 && above && stack) {\n    // the extra x-crawl rides u_windOff too (see cloudField): 0.14 matches\n    // the old u_time \xD7 0.004 at light wind, and speeds up when it blows\n    float f = filament(planeUV(rd, rdY, ALT_HIGH, u_windOff * 0.3) + vec2(u_windOff * 0.14, 0.0));\n    vec3 col = mix(vec3(1.0), vec3(1.05, 0.62, 0.55), sunsetF);\n    col = mix(vec3(0.25, 0.30, 0.45), col, max(dayF, sunsetF));\n    OVERM(col, f * u_high.x * 0.72 * horizonFade * (1.0 - gloom * 0.8), vec2(0.44, 0.045) / ALT_HIGH);\n  }\n";var contrails_default="  // \u2500\u2500 Contrails \u2500\u2500\n  // A jet's trail: a line drawn across the high sky from a point, lengthening\n  // at the plane's speed \u2014 thin and sharp just behind it, spreading into a\n  // soft band and dissolving over the minutes after, uneven along its length\n  // where the air was drier. One plane per slot of the clock, on a heading of\n  // its own, as often as the amount asks\n  if (u_contrails > 0.001 && above && stack) {\n    const float SLOT = 240.0;\n    const float SPEED = 0.06;                       // sky-plane units per second\n    // no wind in the projection: the trail is a placed thing, not a texture,\n    // and the wind's offset would carry its start off the sky\n    vec2 uv = rd.xz / rdY * (ALT_HIGH * 1.1);\n    vec3 col = mix(vec3(1.0), vec3(1.05, 0.62, 0.55), sunsetF);\n    col = mix(vec3(0.25, 0.30, 0.45), col, max(dayF, sunsetF));\n    // two planes on clocks half a slot apart, so at full there is always a\n    // trail in some state across the sky, and the sky is never bare between\n    for (int k = 0; k < 2; k++) {\n      float tk = u_time + float(k) * SLOT * 0.5;\n      float slot = floor(tk / SLOT) + float(k) * 977.0;\n      if (hash11(slot * 3.7) >= u_contrails) continue;\n      // the plane has been flying for a minute already when its slot opens,\n      // with that much trail behind it, so a first frame is not an empty sky\n      float age = fract(tk / SLOT) * SLOT + 60.0;\n      float th = hash11(slot * 5.3) * 6.2831853;\n      vec2 dir = vec2(cos(th), sin(th));\n      vec2 rel = uv - (vec2(hash11(slot * 7.9), hash11(slot * 9.1)) - 0.5) * 5.0;\n      float s = dot(rel, dir) + 2.5;                // along the trail, from where it began\n      float n = dot(rel, vec2(-dir.y, dir.x));      // across it\n      float head = age * SPEED;                     // where the plane is now\n      if (s > 0.0 && s < head) {\n        float since = (head - s) / SPEED;           // seconds since the plane was here\n        float w = 0.012 + since * 0.0004;           // the ice drifts apart\n        float body = exp(-n * n / (w * w)) * exp(-since / 150.0);\n        body *= 0.55 + 0.45 * vnoise(vec2(s * 6.0, slot));\n        OVERM(col, body * 0.75 * horizonFade * (1.0 - gloom * 0.8), vec2(0.0));\n      }\n    }\n  }\n  // Cirrostratus Cs (veil cloud) \u2014 a thin veil across the whole sky. Haloes the sun\n  if (u_high.y > 0.001 && stack) {\n    // the halo below is sky-side and still shows under the horizon; the veil does not\n    if (above) {\n      vec2 s = stratiform(planeUV(rd, rdY, ALT_HIGH * 0.5, u_windOff * 0.3), 0.35, 0.0);\n      vec3 col = mix(vec3(0.86, 0.89, 0.95), vec3(1.02, 0.80, 0.72), sunsetF);\n      // At night the veil is lit by the moon: a little everywhere, and far\n      // more toward it, where the crystals send its light on forward \u2014 the\n      // grey-blue glow a moonlit veil hangs across the whole sky. A dark veil\n      // under a moon only showed its halo as a ring round a hole\n      float moonLit = moonVis * u_moon.z * nightF;\n      vec3 nightCol = vec3(0.22, 0.26, 0.38) * (1.0 + moonLit * (0.9 + 2.4 * exp(-moonAng * 2.2)));\n      col = mix(nightCol, col, max(dayF, sunsetF * 0.8));\n      OVERM(col, s.x * u_high.y * 0.45 * (1.0 + moonLit * 0.5) * horizonFade, MV_STRAT(ALT_HIGH * 0.5, 0.3));\n    }\n    // the 22\xB0 halo (refraction through ice crystals). Added light, so it is the\n    // one term in this stretch that has to leave display space \u2014 and only on\n    // the ring itself, where there is something to add\n    vec3 halo = iceHalo(rd, el, sunDir, sunAng, sunVis, moonDir, moonAng, moonVis, nightF);\n    float haloAmt = halo.r + halo.g + halo.b;\n    // Mode 0 only: it sits between layers, so the washes so far are applied\n    // first and the stack starts over above it. Mode 1 cannot draw it (it has\n    // no sky to add to); mode 2 lays it under the whole stack instead\n    if (haloAmt > 0.0 && u_cloudMode < 0.5) {\n      disp = disp * cT + cC;\n      cC = vec3(0.0);\n      cT = 1.0;\n      disp = encodeSrgb(L(disp) + halo);\n    }\n  }\n  // Cirrocumulus Cc (mackerel sky) \u2014 fine grains packed densely up high\n  if (u_high.z > 0.001 && above && stack) {\n    vec4 g = flocks(planeUV(rd, rdY, ALT_HIGH * 5.5, u_windOff * 0.3), 3.6, 1.0, 0.16, u_high.z, 3.0, ldir, false, planeFoot(rd, rdY, ALT_HIGH * 5.5));\n    vec3 col = cloudColor(g.w, g.y, 0.12, dayF, nightM, sunsetF, flash, gloom, 0.5, cloudSun, 1.0);\n    OVERM(col, g.x * horizonFade, MV_PLANE(ALT_HIGH * 5.5, 0.3));\n  }\n  // The parhelia, once all the ice is down and with every water cloud still to\n  // come, which hide them. The composite has no such place: see below\n  if (u_cloudMode < 0.5)\n  {\n    float parheliaT;\n    vec4 parhelion = parhelia(rd, el, rdY, horizonFade, sunDir, sunVis, cloudSun, gloom, parheliaT);\n    if (parhelion.a > 0.0) {\n      disp = disp * cT + cC;\n      cC = vec3(0.0);\n      cT = 1.0;\n      disp = encodeSrgb(mix(L(disp), parhelion.rgb, parhelion.a));\n    }\n  }\n";var cumulonimbus_default2=`  // \u2500\u2500 Cumulonimbus Cb (thunderhead) \u2500\u2500
  //
  // "Pick one height per azimuth, fill below it" \u2014 a 1D height profile \u2014 can
  // only ever produce a triangular hill. It can't give cauliflower-shaped
  // round bulges, or lateral overhang. Solve it as a 2D field over azimuth
  // and elevation instead.
  //
  // To connect around the full azimuth loop, embed a cylindrical surface
  // ("radius = height") as a 2D noise field. Higher up, the circumference is
  // longer so the mass also spreads wider \u2014 which happens to match how a
  // real tower actually spreads.
  float cbAmt = u_low.w * (1.0 - gloom * 0.6);
  // how much of this pixel the tower covers \u2014 later layers use it to avoid
  // dragging their translucent fringes across the bright mass
  float cbMask = 0.0;
  // and what it shows there, and how far it stands against the sun (its
  // backT): a small cloud drawn in front of it takes its tone from these
  vec3 cbCol = vec3(0.0);
  float cbBack = 0.0;
  // (a sky with no tower in it is compiled without any of this \u2014 see
  // FEATURE.CB \u2014 and the layers below see an empty cbMask)
#ifdef FEAT_CB
  // (and only where it can stand at all: see cbCanStand)
  if (cbAmt > 0.001 && stack
      && cbCanStand(rd, cbScale(u_cbFeat.z), 0.44 + 0.11 * max(u_low.w, 0.30) * (1.0 - gloom * 0.6))) {
    // how much of the storm stands (see cbLive, and the skyline below)
    float stand = cbLive();
    // and how big a storm it is. The towers' thrust grows with the amount,
    // but only over the amounts a storm is drawn at: below a third it is
    // held there, and what is left of the amount says how much of that
    // storm still stands (stand). Raised by the amount right down to
    // nothing, the thrust let each tower fall under its cut at an amount of
    // its own, a weak one at a tenth and a strong one not until the gate \u2014
    // and an eased amount crosses a tenth in a second or two: a tower that
    // collapsed while its neighbor stood whole, then went at a stroke
    cbAmt = max(u_low.w, 0.30) * (1.0 - gloom * 0.6);
    float azw = az + u_windOff * 0.15;
    vec2 dirc = vec2(sin(azw), cos(azw));
    // \u2500\u2500 How far off it stands \u2500\u2500
    // The storm's distance is how much of the sky it takes: nearer, the
    // same towers stand taller and wider; further, smaller, the base sunk
    // toward the horizon. Everything below reasons in the sky the storm
    // fills from the middle distance it was drawn at \u2014 elevations
    // stretched by cbS (ty is the view ray's height there), azimuths by
    // reading the noise round the horizon cbS times as finely \u2014 and only
    // what is seen through the air (the haze, the anvil's plane, the
    // lining against the sun) goes back to the real sky. At the middle
    // distance cbS is 1 and nothing moves
    float cbS = cbScale(u_cbFeat.z);
    float ty = sin(clamp(asin(clamp(rd.y, -1.0, 1.0)) * cbS, -1.5707, 1.5707));
    // "2\u20133 towers across the whole sky" is a fine distribution. A large
    // radius adds features along the circumference and produces a forest of
    // small towers, so pull this one at a deliberately low frequency only.
    // this also sets a tower's width-to-height proportion: at 1.4 the towers
    // come out as narrow totem-pole pillars \u2014 a real cumulonimbus is a
    // mountain about as wide as it is tall
    vec2 acir = dirc * (0.85 * cbS);
    // the noise must advance the same amount vertically as horizontally *on
    // screen*, or every stroke of texture stretches vertically. Per screen
    // radian, azimuth advances the noise by r/cos\u03B8 but elevation only by
    // r'\xB7cos\u03B8 (rd.y = sin\u03B8) \u2014 so isotropy needs r'/r = 1/cos\xB2\u03B8 = 1/(1\u2212rd.y\xB2),
    // whose solution is r = r0\xB7\u221A((1+y)/(1\u2212y)). Anything less (linear,
    // exponential) leaves a residual 1/cos\xB2\u03B8 vertical smear that reads as
    // the cloud being painted with a vertical brush
    // (in the real sky's elevation, scaled as a whole: the map from the
    // sphere stays conformal, so a lobe stays round however near the storm)
    vec2 cyl = dirc * (2.6 * cbS * sqrt((1.0 + rd.y) / max(1.0 - rd.y, 0.045)));

    // which azimuth a tower stands at. Keep the cutoff high for a "stands
    // here and there" distribution (too low connects into a band along the horizon).
    // growth/decay rides on the integrated offset u_evo, not u_time \u2014
    // that lets growth speed be set externally (via StateAnimator's evo
    // speed), and keeps the phase from jumping when the weather changes
    float mass = cbMass(azw);
    // fbm maxima are sometimes knife-ridges crossing the azimuth circle at a
    // steep angle. Raised to a height they become tall needle towers \u2014 the
    // most common failure shape. Erode narrow peaks morphologically: clamp
    // to the taller of the two neighbors, which shaves any peak thinner
    // than ~2\xD70.08 rad and leaves broad mountains untouched
    //
    // The rings are read on the CPU, once a frame round the whole sky, and
    // the eroded thrust is looked up beside the thrust itself (stormProfile)
    float massE = cbProfile(azw, 1.0).x;
    // the tower's thrust. Whether this is peaked or not decides how boxy it looks.
    // left as a gentle hill, a wide range of azimuths reach the same height
    // and the top becomes a flat slab.
    // peaking it makes height drop off sharply across azimuth, so it can
    // stay tall while still narrowing upward
    float env = pow(max(massE - 0.42, 0.0) * 4.6, 1.5);
    // the tropopause. Give it a slight undulation across azimuth (perfectly
    // flat reads as a slab cutting across the sky).
    // if a tower grows past this, its top gets sliced perfectly flat and
    // reads as a slab. Leave the roundness to the tower's own tapering, and
    // place the tropopause at the height "only the tallest tower's tip reaches"
    //
    // A quarter to a third of the way up the sky: a cumulonimbus is 12 km
    // tall and stands a few tens of kilometres off, and placed higher it
    // read as a column leaning over the eye rather than a mountain on the
    // horizon. ceilN is its height without the undulation, for what must
    // agree across azimuths (the crown's shape, the anvil's plane)
    float ceilN = 0.44 + 0.11 * cbAmt;
    // (the undulation is read only where a tower or its skirt can stand:
    // under a thinner mass nothing below asks where the tropopause is)
    float anvilTop = ceilN;
    if (mass > 0.20) anvilTop += (fbm4(acir * 1.6 + 11.0) - 0.5) * 0.07;

    // The silhouette is decided by one formula: "thrust \u2212 height".
    //
    // Multiplying a cut by azimuth (a vertical flank) with a cut by height
    // (a flat ceiling) produces a mesa no matter what noise rides on top. If
    // thrust is a gentle hill across azimuth, subtracting height alone
    // naturally narrows it upward, with the top becoming a parabola \u2014 a
    // round head. Making the height term quadratic accelerates the tapering
    // higher up, giving a cumulonimbus with a wide base and a round top.
    float rise = env * (1.05 + 1.35 * cbAmt);
    // how strongly this azimuth's tower feeds an anvil: the same test the
    // plate makes upwind (anvilPlate). Where it does, the ceiling is the
    // plate's top \u2014 one level, not the tropopause's undulation, or the
    // column's flat top stood proud of the plate in places and sank under
    // it in others
    float feed = smoothstep(1.7, 2.3, rise) * ANVIL_AMOUNT;
    anvilTop = mix(anvilTop, ceilN, feed);
    // \u2500\u2500 The tower's life \u2500\u2500
    // Where the thrust stood a while ago (CB_LAG) against where it stands
    // now says what stage this tower is at. Climbing, it is young: the
    // hard, crisp cauliflower of a towering cumulus, and the anvil comes
    // only once it reaches the tropopause (feed). Sinking, it is dying \u2014
    // the updraft gone out of it \u2014 and its lobes slump and go soft as the
    // cloud glaciates and wastes away, while the anvil it fed is cut loose
    // (see anvilPlate). Read off the thrust before the erosion, as the
    // past is: a peak the erosion shaved would read as dying. And faded
    // out toward the thrust's cut, so it ends where the reading does
    // (read below, only where the tower is drawn)
    float decay = 0.0, growth = 0.0;
    // \u2500\u2500 The base \u2500\u2500
    // A tower's base is flat: it is the condensation level, one height across
    // the whole cloud, and from tens of kilometres off it sits a few degrees
    // over the horizon. The middle of a tower is nearer than its flanks, so
    // the line bows up a little across it, and a bigger (nearer) tower's
    // stands higher. The same line the rain shafts hang from (see there, and
    // read off the same raw thrust), so a curtain starts where the cloud ends
    float baseY = 0.12 + 0.06 * smoothstep(0.6, 2.0, rise);
    // how far this azimuth's tower reaches (cbShape). Used for shading and
    // the companion forms' attachment height
    float towerTop = cbShape(cbReach(rise), ceilN);
    // \u2500\u2500 Backlit \u2500\u2500
    // how far this tower stands between the eye and the sun. Squashed
    // vertically while the sun is low, so a tower over it is dark to the
    // top; a high sun lights the heads from above, and then only what
    // actually crowds the disc is
    // (a sky where no sun can light anything from behind is compiled
    // without any of it, the four below held at nothing \u2014 FEATURE.BACKLIT)
    float apart = sunApart(rd, sunDir, mix(0.35, 1.0, smoothstep(0.15, 0.60, sunEl)));
    float gateB = backGate(sunDir);
    float back = (1.0 - smoothstep(0.26, 0.60, apart)) * gateB;
    // \u2500\u2500 Side-lit \u2500\u2500
    // Under a low sun the backlight does not stop at a third of a radian.
    // A tower thirty or forty degrees round from a setting sun still shows
    // the eye mostly its shaded side \u2014 the sun is behind it more than
    // beside it \u2014 and photographs of one are all contrast: the flank
    // toward the sun lit gold, the body a blue-violet shade, the lining
    // only along the sunward edge. Ending the backlight where it ended for
    // a small cloud left that band to the front-lit shading, its face and
    // shade both half-lit, and then to the bright air: a flat pale
    // lavender, neither one thing nor the other. So the tower's own
    // backlight (backT) reaches on round to the sun's side while the
    // sun is low, and as it goes round (side) its lining narrows to the
    // sunward edge and the sunward flank takes the sun \u2014 all of the face
    // by the time the sun is square to one side, where the front-lit
    // shading takes over. A high sun lights the heads from above, and
    // keeps the narrow reach. The anvil's plate and the cap have no flank
    // to turn to the sun, only ice that is thick or thin, and theirs
    // (backI) ends where the tower's flank has taken most of it
    float lowS = 1.0 - smoothstep(0.20, 0.55, sunEl);
    float backT = (1.0 - smoothstep(mix(0.26, 0.90, lowS), mix(0.60, 1.65, lowS), apart)) * gateB;
    float backI = (1.0 - smoothstep(mix(0.26, 0.42, lowS), mix(0.60, 1.10, lowS), apart)) * gateB;
    float side = smoothstep(0.24, 0.72, apart) * lowS;
    // the lining's color: the sun's own, run hot \u2014 at dusk past the orange
    // of the light itself toward gold, as anything blown out goes
    vec3 rimC = mix(cloudSun, vec3(1.0, 0.86, 0.58), 0.35 * sunsetF);

    // \u2500\u2500 Competing turrets \u2500\u2500
    // One thrust per azimuth makes one hill per tower, and a hill read as a
    // height is a cone \u2014 or, where its top is broad, a plateau. A real
    // cumulonimbus is a cluster: a few turrets shouldering each other at
    // different heights, the tallest leading, over a body they share. So the
    // thrust only sets how high a turret may go, and a row of them
    // (turretRow) stands on a body half the thrust's height: a few to a
    // tower's span, the tallest where the thrust is.
    //
    // The heights are the thrust's with a quarter added: the noise used to
    // ride on the envelope with a bias that carried every tower's head that
    // much past it, and the lobes are laid on evenly now (see lobeLayer) \u2014
    // without it a storm's smaller towers sank into their own skirts.
    //
    // \u2500\u2500 Congestus skirt \u2500\u2500
    // A cumulonimbus does not stand alone on the horizon: it rises out of a
    // field of towering cumulus, the cells that have not made it yet, which
    // crowd its foot on either side. A second row of turrets, smaller and
    // closer together, stands on the same base line wherever the thrust is
    // near a tower's \u2014 the same mass read with a lower cut, so it reaches
    // out past the tower's flanks.
    //
    // Both rows are only read where a tower or its skirt can stand, and
    // never under the base, where there is nothing to draw.
    float topV = cbShape(cbReach(rise + 0.25), ceilN);
    float skirt = smoothstep(0.35, 0.47, mass);
    float skGain = 0.20 * (0.6 + 0.4 * cbAmt) * smoothstep(0.02, 0.20, cbAmt);
    float headY = topV * 0.5;
    float skTop = baseY + skirt * skGain * 0.3;
    // a radian of azimuth spans cos\u03B8 on screen, so the caps would come out
    // squeezed sideways the higher they stand \u2014 but taken at this pixel's
    // elevation it makes a turret's skyline change from one row to the next,
    // and a cap whose skyline drops as the rows climb leaves a gap under its
    // head. Taken at the head's own height instead
    float cosEl = sqrt(1.0 - min(topV * topV * 0.5, 0.5));
    float azT = azw;
    // height, with a quadratic term that tapers the tower as it climbs:
    // too strong, it pinches the upper half into a needle \u2014 a real tower's
    // head is still about half the base's width
    float hgt = ty + ty * ty * 0.6;
    // the cap the turrets' skyline is eased under (see the lobe stack)
    float capV = anvilTop + 0.01 + 0.05 * smoothstep(anvilTop, anvilTop + 0.25, topV);
    // \u2500\u2500 Over the top \u2500\u2500
    // However the turrets fall, their skyline is eased under that cap (it
    // can overshoot it by no more than 0.005), and the skirt stands no higher
    // than its gain and the shoulders its turrets lean together with. What the
    // lobes lay on can lift the surface only where it is already near the
    // edge. So a ray well over both meets no cloud, and the turrets and the
    // whole lobe stack are skipped there \u2014 exactly: well over is where the
    // envelope has fallen far enough for nothing to show, nor the tower's
    // decay to be read, nor the glow round a backlit rim to reach (auraW:
    // the most of it there can be, at the envelope's own value \u2014 see aura)
    float auraW = back * exp(-sunAng * 3.0) * stand;
    float hiY = capV + 0.005;
    float skMax = baseY + skGain + 0.03;
    float overF = max(hiY + 0.6 * hiY * hiY - hgt, (skMax - ty) * 2.5 - 0.03);
    bool over = overF <= -0.15 && ty >= skMax && auraW * smoothstep(-0.90, -0.11, overF) <= 0.001;
    if (mass > 0.20 && ty > baseY - 0.03 && !over) {
      // A flank read at one azimuth all the way up rules a straight line up
      // the sky, so the rows are read at an azimuth that wanders a little
      // with height \u2014 a flank leans out and tucks in as it climbs \u2014 by a 2D
      // noise, which cannot step (the lobes' own bulges come later)
      float wob = (vnoise(cyl * 1.3 + vec2(7.1, u_evo * 0.20)) - 0.5) * 0.50
                + (vnoise(cyl * 3.1 + vec2(3.3, 1.9 - u_evo * 0.3)) - 0.5) * 0.50;
      // (only down the flanks: up at the heads a cap's skyline drops fast
      // to either side, and read at a wandering azimuth it rises and falls
      // from row to row \u2014 scraps of the head left hanging over gaps, and
      // where a turret stood clear of its neighbors, its head on a thin
      // neck: a finger poking up out of the crown. So it dies out well
      // below the heads)
      azT = azw + wob * 0.08 / (cosEl * cbS) * smoothstep(0.70, 0.40, ty / max(topV, 0.05));
      headY = max(turretRow(azT, TOWER_TURRETS, 1.0, cosEl, cbS), headY);
      skTop = max(baseY + turretRow(azT, SKIRT_TURRETS, 2.0, cosEl, cbS), skTop);
    }
    // \u2500\u2500 Going, and coming \u2500\u2500
    // As the storm runs out (stand, see cbLive) its skyline sinks into the
    // base, the towers and their skirt alike, all of a piece: each turret
    // keeps its place and its shape, only lower, and the low remnant thins
    // away (the alpha, below) as the heads come down onto the base line \u2014
    // all of it before the amount reaches the gate, so nothing is left
    // there to vanish. Rising, they climb out of it the same way
    headY = min(headY, mix(baseY, headY, stand));
    float skStood = skTop - baseY;
    skTop = min(skTop, mix(baseY, skTop, stand));
    // (and the shading reasons in the tower as it stands, sunk or not)
    float topL = min(topV, mix(baseY, topV, stand));

    // \u2500\u2500 Anvil (incus) \u2500\u2500
    // A tower with nowhere left to go at the tropopause spreads out under it:
    // a thin, flat plate of ice, the tower's head blown downwind for two or
    // three times the tower's own width and only a little way upwind. Built
    // as a widening of the tower's own silhouette it came out a mushroom \u2014
    // as thick as the head and as lumpy, the same both ways. It is a plate
    // of its own instead, laid on a level plane at the tropopause
    // (anvilPlate): a few degrees thick over its tower and thinner as it
    // spreads, flat on top, its far reaches a translucent veil of ice
    // drawn out in strands.
    vec3 anvCol = vec3(0.0);
    float anvA = 0.0, anvNear = 1.0;
#ifdef FEAT_CBVOL
    // (whether the plate was laid on here at all: see the crossfade, below)
    float anvSeen = 0.0;
#endif
    if (ANVIL_AMOUNT > 0.001 && u_anvilFed > 0.5 && rd.y > 0.0) {
      float hor = length(rd.xz);
      float tE = rd.y / max(hor, 1e-4);
      // The plate is measured in the towers' own size, so it stays theirs
      // however near the storm. From the middle distance their tops stand
      // on a ring of radius D0; from where it stands now, at the elevation
      // its scale puts them, which is a ring pS\xB7cbS\xB7D0 out \u2014 so in the
      // towers' measure the ring is cbS\xB7D0 away and the plane 1/pS up
      float D0 = sqrt(1.0 - ceilN * ceilN) / ceilN;
      float elC = asin(ceilN) / cbS;
      float pS = cos(elC) / (sin(elC) * cbS * D0);
      float D = D0 * cbS;
      float th0 = 0.16;
      // how far downwind it reaches: about the ring's radius when mature,
      // which carries a plate from a tower upwind out over the eye
      float L = D0 * (0.50 + 0.75 * ANVIL_AMOUNT);
      // (nothing of it lies lower in the sky than its far end, read four
      // times as deep: see below)
      if (tE * pS * (D + 0.25 * (1.5 * L + 0.3 + 0.45 * D)) > 0.85) {
        vec2 hdir = rd.xz / max(hor, 1e-4);
        // the plane a little under the top, so the band's upper edge is
        // level with the tower's flattened crown; and not quite level. Its
        // edges seen side-on are the plume's near and far margins, and
        // there the plane's depth barely moves them on screen: whatever
        // the plate does in its own plane, a band seen that way came out
        // ruled. So the plane itself is ruffled, in the sky's own angles \u2014
        // a lumpy margin along the band, as the real one's ice billows
        float und = (vnoise(vec2(azw * 9.0 * cbS, ty * 14.0) + 3.0) - 0.5) * 0.6
                  + (vnoise(vec2(azw * 23.0 * cbS, ty * 36.0) + 8.0) - 0.5) * 0.4;
        float rX = (0.90 + 0.07 * und) / (tE * pS);
        // Past the ring the plate is beyond its towers, and there the plane
        // is read four times as deep. Taken at its true depth, a plate
        // spreading away from the eye sank toward the horizon as fast as it
        // spread \u2014 half the height by the time it had gone a tower's
        // distance further \u2014 and hid behind the towers that fed it; the
        // towers stand at their angular size the way a distant one would,
        // and the plate behind them now keeps to it too: a level shelf at
        // their tops, widening as it goes. Toward the eye it is left alone,
        // so a plate blown this way still comes out overhead
        // (eased in over the first stretch past the ring: a sudden change
        // of scale there put a jog in the band's edges)
        float xD = max(rX - D, 0.0), wD = 0.3 * D;
        float rP = rX + 3.0 * (xD < wD ? xD * xD / (2.0 * wD) : xD - 0.5 * wD);
        vec2 X = hdir * rP;
        float fib = anvilFibre(X);
        float orphan;
        vec4 pl = anvilPlate(X, tE, D, 1.05 + 1.35 * cbAmt, L, th0, fib, cbS, orphan);
        if (pl.x > 0.002) {
          float sP = pl.y;
          float spread = smoothstep(0.30, 0.95, sP / L);
          // Over its tower the plate is the tower's head spread flat, and
          // still billows like it; out along the wind it is ice drawn into
          // strands. Both as how much of it lies across the ray
          float billow = fbm4(X * 5.5 + vec2(u_evo * 0.06, 0.0));
          // How much of the plate hangs over the eye: on the eye's side of
          // its towers (inside the ring), or running toward the eye from a
          // tower upwind \u2014 its underside in view, the eye looking up into
          // the plume rather than across it. Seen from under it a plate is
          // a few kilometres of ice spread over tens, and most of what is
          // overhead is its spreading reach: a veil the sky shows through,
          // drawn into strands. Taken as thick as its root, the whole of it
          // came out a flat grey ceiling over the frame. Side-on from afar
          // the eye looks along the plume, through all of it, and there it
          // keeps most of the weight it has
          float upw = dot(hdir, vec2(0.9889, 0.1483));
          float ovh = max(smoothstep(0.95 * D, 0.40 * D, rX),
                          smoothstep(0.25, 0.85, upw) * smoothstep(1.20 * D, 0.85 * D, rX));
          float dens = mix(0.85 + 0.40 * billow, (0.55 + 0.80 * fib) * (0.70 + 0.60 * billow), max(max(spread, orphan), 0.7 * ovh));
          // ice, and thin: where little of it lies across the ray the sky
          // shows through. The path through it is its thickness over the
          // sine of the elevation. And it thins faster than it narrows \u2014
          // the ice that spreads is the same ice, over more sky \u2014 the more
          // so overhead
          float thick = pl.x * pl.z;
          float tau = 60.0 * th0 * thick * mix(1.0, thick, 0.6 + 0.4 * ovh) / max(rd.y, 0.15) * dens * mix(1.0, 0.30, ovh);
          // Side-on, the eye looks along the plume through all of it, and
          // read that way the whole band came out solid: one smooth grey
          // sash across the top of the frame. But a plate seen edge-on is
          // thick only through its middle; toward its upper and lower
          // margins the ray grazes it, and downwind the ice is drawn into
          // strands with sky between them. So, side-on, the depth the ray
          // crosses falls off toward the band's margins and comes and goes
          // with the fibres out along the plume. (Side-on is what the eye
          // gets low in the sky as well, whichever side of its towers the
          // plate lies: at forty degrees up a plate spreading this way is
          // still seen more across than from under)
          float sideA = max(1.0 - ovh, 1.0 - smoothstep(0.45, 0.95, rd.y));
          tau *= mix(1.0, (0.35 + 1.30 * fib) * (0.55 + 0.45 * billow), sideA * spread)
               * mix(1.0, smoothstep(0.0, 0.85, pl.x), sideA);
          // (and its margins fade out over the last of its thickness, or
          // the plate's sides come out cut from card)
          anvA = (1.0 - exp(-tau)) * smoothstep(0.0, mix(0.30, 0.55, sideA), pl.x) * smoothstep(0.0, 0.08, rd.y);
          // Past the ring the plate runs on away from the eye, beyond the
          // towers \u2014 tens of kilometres off, read four times as deep as it
          // is (above), and that depth is what it should look: thinner and
          // further into the air the further it runs. A plume spreading
          // away behind its tower is a faint shelf over it, not a grey bar
          float beyond = smoothstep(D, D + 1.5 * L, rP);
          anvA *= 1.0 - 0.55 * beyond;
          // which face: the underside \u2014 most of what is seen of a plate
          // overhead, and the lower part of the band seen side-on \u2014 or the
          // near edge, the band's top: only what lies nearer than the
          // plume's middle, where a ray comes in through the plate's side
          // (side-on the two meet at a crease along the band, not in a grey
          // gradient down it: a bright edge over a flat dark underside)
          float under = smoothstep(mix(-0.45, -0.20, sideA), mix(0.25, 0.10, sideA), pl.w);
          float thin = 1.0 - smoothstep(0.15, 0.70, thick);

          // \u2500\u2500 The anvil's light \u2500\u2500
          // The plate is at 10\u201312 km, the tower's crowns at a few: lit by
          // the same light (cloudLight), but at its own height, so it keeps
          // the sun for minutes after the tower has lost it \u2014 the orange or
          // pink plate over a grey tower of a summer sunset
          vec3 ambient, glow, sunL, shade, moon, leaden;
          float diffuse;
          cloudLight(dayF, nightM, sunsetF, cloudSun, 1.0, ambient, glow, sunL, shade, moon, leaden, diffuse);
          float gainA = mix(1.0, 0.82, dayF);
          float lz = -dot(sunDir.xz, hdir);
          // the near edge: a wall facing the eye, lit like a crown
          vec3 edgeC = (ambient + glow + sunL * (0.38 + 0.08 * smoothstep(-0.6, 0.6, lz)) + moon * 0.7) * gainA;
          // Side-on, the edge is the plate's billowing upper margin, turned
          // up toward the sun: the brightest of it is the ice the sun falls
          // on square, which a sun above the plate's level does. The
          // billows say which parts stand up into it
          edgeC += sunL * sideA * smoothstep(-0.05, 0.35, sunDir.y) * (0.10 + 0.30 * billow) * gainA;
          // the underside faces the ground, and sees only the sky's light
          // round the horizon and what comes up off the ground and the
          // clouds below: a grey under a white edge. Thin, the light
          // through it from above brightens it \u2014 the ice is translucent.
          // And a sun near or under the horizon (as the plate sees it,
          // from 10 km) shines up under it: the underside of a sunset anvil
          // (side-on, flat and in its own shadow: darker under a bright edge)
          vec3 underC = (mix(ambient + glow, shade, mix(0.55, 0.72, sideA)) + moon * 0.3) * gainA;
          // (thin as the ray finds it, fibre by fibre, so the underside is
          // streaked light and dark rather than one even grey)
          underC = mix(underC, edgeC * 0.92, max(thin, exp(-tau * 0.35)) * mix(0.60, 0.40, sideA));
          // and thin ice toward the sun carries its light on through it, so
          // the plate is brighter on the side the sun is on
          underC += sunL * exp(-tau * 0.5) * smoothstep(-0.1, 0.8, -lz) * 0.30 * gainA;
          float lowSun = smoothstep(0.16, -0.02, sunEl);
          underC += sunL * lowSun * 0.30;

          // \u2500\u2500 Mammatus \u2500\u2500
          // Under the downwind spread of a mature anvil the cold air sinking
          // out of it bulges the underside down into pouches, a field of
          // them hanging side by side. Round domes on the underside
          // (blobPack, read on the plate's plane), each lit from below and
          // beside: bright where it bulges lowest, dark up in the necks
          // between, and the flank toward a low sun glowing in its light \u2014
          // the orange pouches of a sunset storm.
          //
          // Each a dome hanging on its own: a sparse pack, so the pouches
          // stand apart in a net of the plate's own underside. Packed close
          // the gaps between them were what showed \u2014 isolated, and dark: a
          // field of spots, not of bulges
          // (a plate cut loose has no sinking air left under it to hang them)
          float mam = smoothstep(0.55, 0.85, ANVIL_AMOUNT) * (1.0 - orphan)
                    * smoothstep(0.12, 0.35, sP / L) * (1.0 - smoothstep(0.75, 1.0, sP / L))
                    * smoothstep(0.15, 0.40, thick) * under;
          if (mam > 0.001) {
            // (how far each bulges is read off the pack's sum, which falls
            // away smoothly between its spheres: read off the top dome's
            // height the necks came out as a net of cracks, a tortoise shell)
            vec4 pk = blobPack(X * 8.0 + vec2(u_evo * 0.05, 31.0), 0.60);
            // how far down the pouch hangs here: for a lone sphere the sum
            // is the square of 1 \u2212 d\xB2/r\xB2, and the dome's height its root;
            // the pouch's bottom faces the eye and the ground's light, its
            // sides curve up into the plate's shade
            float bulge = sqrt(sqrt(clamp(pk.x, 0.0, 1.0)));
            vec3 nP = vec3(pk.y * 0.7, -sqrt(max(1.0 - 0.49 * dot(pk.yz, pk.yz), 0.0)), pk.z * 0.7);
            float sunP = (max(dot(nP, sunDir), 0.0) + 0.35 * lowSun) * bulge;
            vec3 pouch = underC * mix(0.74, 1.18, bulge * bulge) + sunL * sunP * 0.55;
            // (in fields, not evenly over the whole underside)
            underC = mix(underC, pouch, mam * smoothstep(0.30, 0.55, billow));
          }
          anvCol = mix(edgeC, underC, under);
          // the billows and the fibres, as grain
          // (not over the pouches, which hang below the strands)
          anvCol *= mix(0.86 + 0.28 * billow, mix(0.90 + 0.20 * fib, 0.80 + 0.40 * fib, sideA), spread * (1.0 - 0.8 * mam));
          // Against the sun the plate is what the tower's rim is: where it
          // is thick, over its tower, the light has kilometres of ice to
          // cross and it goes dark; where it is thin \u2014 and most of it is \u2014
          // it glows with the sun's light carried on forward through it.
          // Further round the sky than a small cloud's (backI), or round to
          // the side of a low sun the plate was a pale lit veil laid over a
          // tower gone dark
          float backA = backI;
          if (backA > 0.0) {
            float fwd = exp(-sunAng * 5.0);
            // (as dark as the tower's own heart where it is thick, over the
            // tower, so the two read as one silhouette)
            vec3 dark = (shade * mix(0.80, 0.55, smoothstep(0.30, 0.80, thick)) + moon * 0.3) * gainA;
            vec3 rimA = mix(cloudSun, vec3(1.0, 0.86, 0.58), 0.35 * sunsetF);
            // Thin as the eye sees it: how much ice the ray itself crosses,
            // not how thick the plate is there \u2014 a plate crossed near its
            // edge, or far out where it is a veil, lets the light through.
            // Thin ice in front of the sun glows, and goes on glowing well
            // into the depth at which it would hide a disc; only thick ice
            // goes dark. Read as a straight blend between the two (and
            // floored by the plate's own thinness), a plate of middling
            // depth over the tower's crown came out a half-lit grey-brown
            // band: neither the anvil's dark nor its lining
            float thinB = smoothstep(0.05, 0.55, exp(-tau * 0.35));
            // (round to the side the ice scatters less of the light on
            // toward the eye: the glow is fainter, and keeps to the thinnest
            // of it, or the plate laid a pale lit band across a tower gone
            // dark)
            thinB *= mix(1.0, thinB, side);
            vec3 bcol = mix(dark, rimA * (1.25 + 0.9 * fwd) * mix(1.0, 0.60, side), thinB * mix(0.65, 1.0, fwd));
            anvCol = mix(anvCol, bcol, backA);
            // and a dark veil is no veil: ice the light does not come through
            // stands as solid as the tower, and where it is too little to be
            // solid it is too little to darken the sky \u2014 a half-covering of
            // dark ice laid a grey film over the crown and its lining
            anvA *= mix(1.0, smoothstep(0.30, 0.80, anvA), (1.0 - thinB) * backA);
          }
          anvCol = mix(anvCol, leaden, gloom * 0.85);
          anvCol += flash * vec3(0.75, 0.80, 1.0) * 0.45;
          // the air in front of it, as for the tower \u2014 thin up there, so
          // the sky as it stands behind the plate will do for its color
          float airA = 1.0 - exp(-(0.35 + 0.40 * u_haze) * 0.12 * (1.0 + 2.0 * beyond) / max(rd.y, 0.02));
          anvCol = mix(anvCol, disp, airA);
          // What of it stands in front of the tower and what behind: the
          // plate past the ring is beyond the tower's head, and the head
          // covers it; this side of the ring it hangs over the head. And
          // right over the tower the head itself stands in front: the plate
          // comes out from behind its crown rather than lying on it like a lid
          anvNear = smoothstep(D + 0.03, D - 0.06, rX) * smoothstep(0.06, 0.40, abs(sP));
          // (and a plate needs a tower under it: as the towers sink it thins
          // away, gone before they are)
          anvA *= smoothstep(0.20, 0.80, stand);
#ifdef FEAT_CBVOL
          // The volumetric tower's crowns stand in front of all of it. The
          // near side is laid over the head for the 2D tower, which reaches
          // the plate's plane only where it feeds it, and there the plate
          // comes out from behind its crown (sP). The march's turrets are
          // eased under the same cap but round, wide, a dome on each and the
          // lobes on that, and they stand up into the band of the plate's
          // near edge all along the row, not only at the root: laid over
          // them, the plate's lower margin cut each one off flat half way up
          // its head under a translucent grey slab, ruled along the wind by
          // its fibres. A plate nearer the eye than the ring stands higher
          // in the sky than its towers' tops, at the plane's height, and
          // where it hangs overhead there is no tower in front of it \u2014 so
          // behind the turrets, all of it
          anvSeen = 1.0;
          OVERM(anvCol, anvA, MV_AZ(0.15));
          anvA = 0.0;
#else
          OVERM(anvCol, anvA * (1.0 - anvNear), MV_AZ(0.15));
#endif
        }
      }
    }

#ifdef FEAT_CBVOL
`;var fall_default="  // \u2500\u2500 Rain \u2500\u2500\n  // Rain is seen as depth more than as drops: a few long faint streaks close\n  // by, coming down fast; shorter, finer, slower ones behind them, more and\n  // more of them; and past those the rain that cannot be made out, which is\n  // a greying of the view, deeper the lower one looks and where a heavier\n  // curtain of it is passing.\n  //\n  // Laid out along the view ray, not the screen: columns stand at fixed\n  // azimuths and the drops run down in elevation, so turning the camera\n  // carries the rain with the sky instead of leaving it pasted on the glass.\n  // A column of constant azimuth is exactly how a vertical line projects, so\n  // looking up, the streaks converge on the zenith the way real rain does.\n  // In a wind the drops still fall along parallel lines, only leaning ones,\n  // and those converge on the point upwind that the rain comes from: so the\n  // azimuths and elevations are taken about that point instead of the zenith.\n  //\n  // The scales are per radian of view \u2014 the default framing shows about\n  // FALL_REF radians top to bottom \u2014 so zooming in magnifies the rain with the sky.\n\n  // \u2500\u2500 Snow \u2500\u2500\n  // What reads as snow to the eye is not white discs coming down at an even\n  // pace. It is flakes of every size at once, each a little different in\n  // shape and in how light it is, swaying as they fall and swung about\n  // together by the air; and behind them the snow that is too far off to\n  // make out, which is only a whitening of the view, deeper the lower one\n  // looks and where a thicker fall is passing.\n  //\n  // So the whitening goes on first and the flakes over it: laid on after\n  // them, as it was, it took half their contrast with it.\n  //\n  // The flakes are in layers by distance, and a flake once there stays: it\n  // comes down the sky from the point the snow comes from to the point it is\n  // going to and is in view all the way. They used to live in a thin shell\n  // of a lattice round the eye, which a flake moving along the ray left: off\n  // the middle of the frame the small ones were there for a tenth of a\n  // second, and the fall flickered.\n  //\n  // Seen from inside, snow that all moves one way comes out of one point of\n  // the sky and goes into the point opposite, along the great circles\n  // between (straight lines in the frame). So each layer is a lattice in the\n  // longitude round that axis and the Mercator latitude along it, which\n  // keeps its cells square everywhere, smaller toward the two points as the\n  // snow there is further off. A flake moves down its column and nowhere\n  // else; u_snowRun is how far, integrated on the CPU (snowVelocity).\n\n  // back to linear light for the flash, which adds\n  sky = L(disp);\n\n  // lightning's glow reflected across the whole sky\n  sky += flash * L(vec3(0.85, 0.9, 1.1)) * (0.18 + 0.3 * (1.0 - h)) * FLASH_LUM;\n  // the blue-white of a flash already runs past 1.0 and gets clipped; in P3 more\n  // of it survives. Claimed at the glow's own weight, so it covers the whole sky\n  // during a flash and nothing between flashes\n  wide = max(wide, clamp(flash * (0.18 + 0.3 * (1.0 - h)), 0.0, 1.0) * 0.7);\n";var gradient_default2="  // \u2500\u2500 The sky's color in this direction: gradient, magic hour, anti-twilight \u2500\u2500\n  // Held display-encoded as disp rather than decoded straight away: every\n  // overlay() below would only re-encode it. See the note on disp at the clouds.\n  vec3 disp = skyBase(rd, el, h, sunDir, sunEl, dayF, sunsetF, wide);\n  // kept as it is here, before the polarizer: the air in front of a tower\n  // or a distant cumulus is this sky's own color (see their aerial perspective)\n  vec3 airSky = disp;\n\n  // overcast and severe weather\n  disp = skyWeather(disp, dayF, gloom);\n\n  // into linear light for the part of the sky that is added light\n  vec3 sky = L(disp);\n\n  // the cloud-stack pass (mode 1) writes only the clouds, so the night sky's\n  // light below \u2014 the dearest of it, the star grids \u2014 is not drawn there\n  bool skyLight = SKY_LIGHT;\n";var haze_default2="  // \u2500\u2500 Haze/mist (the shorter the visibility, the further out \u2014 toward the horizon \u2014 it crushes white) \u2500\u2500\n  if (u_haze > 0.001) {\n    vec3 hazeCol = mix(vec3(0.10, 0.11, 0.13), vec3(0.78, 0.80, 0.83), dayF);\n    hazeCol = mix(hazeCol, hazeCol * vec3(1.10, 0.98, 0.90), sunsetF * 0.7);\n    hazeCol = mix(hazeCol, hazeCol * vec3(0.38, 0.40, 0.45), gloom);\n    // thin haze only crushes the horizon; the thicker it gets, the higher it climbs toward the zenith, covering the whole sky\n    float reach = mix(0.22, 1.0, u_haze * u_haze);\n    // measured from the horizon either way: the ground and the water close\n    // below the eye sit behind as little air as the sky high above it\n    float hh = clamp(abs(el) / (PI * 0.5), 0.0, 1.0);\n    float hz = u_haze * mix(1.0, reach, smoothstep(0.0, 0.45, hh));\n    // cutting haze is half the reason to carry the filter \u2014 by as much as\n    // the filter actually took from this pixel's sky, so a ring turned to\n    // brighten the band leaves the haze alone\n    sky = overlay(sky, hazeCol, clamp(hz, 0.0, 0.96));\n    starKeepA *= 1.0 - clamp(hz, 0.0, 0.96);\n  }\n";var horizon_default="  // \u2500\u2500 Below the horizon \u2500\u2500\n  // Out of frame with the default framing; there when looking down and for the\n  // skybox's lower hemisphere. A plate of ground, or \u2014 u_sea \u2014 open water.\n  {\n    vec3 ground = mix(vec3(0.020, 0.022, 0.028), vec3(0.17, 0.165, 0.150), dayF);\n    ground = mix(ground, ground * 0.6, gloom * 0.5);\n    ground += vec3(0.06, 0.03, 0.015) * sunsetF * 0.5;\n    disp = mix(disp, ground, smoothstep(0.0, -0.05, rd.y) * 1.0);\n  }\n";var lightning_default="  // \u2500\u2500 Lightning (computed before the clouds so it lights them too) \u2500\u2500\n  float flash = 0.0;\n  // the slot and its phase are read again after the clouds, for the bolt\n  float ltCell = floor(u_time * 0.55) + u_seed.x; // the seed's lightning stream (haze.glsl's flash reads the same)\n  float ltPh = fract(u_time * 0.55);\n  {\n    float p1 = hash11(ltCell);\n    float thresh = mix(1.05, 0.55, u_thunder);   // never fires when thunder=0\n    if (p1 > thresh) {\n      flash = exp(-ltPh * 9.0) * (0.65 + 0.35 * sin(ltPh * 70.0 + p1 * 30.0));\n    }\n  }\n";var low_default="  // \u2500\u2500 Low layer, under 2000m \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\n  // Stratocumulus Sc (roll cloud) \u2014 large mottled masses, arranged as rolls\n  if (u_low.y > 0.001 && above && stack) {\n    vec2 g = granular(planeUV(rd, rdY, ALT_LOW * 1.9, u_windOff * 1.2), 1.22, 0.5, 0.78, ldir);\n    vec3 col = cloudColor(g.x, g.y, 0.48, dayF, nightM, sunsetF, flash, gloom, 1.05, cloudSun, 0.0);\n    float scA = g.x * u_low.y * 0.95 * horizonFade;\n    // Over a tower, as the cumulus's fringes (below): only what is nearly\n    // opaque crosses it, in the tower's own tone. Here it is the amount\n    // that makes a grain translucent, not its edge \u2014 a trace of the layer\n    // is a few percent of cloud in every grain \u2014 and toward the horizon,\n    // where the towers stand, its rolls are drawn out flat: laid across the\n    // tower as they were, a sky with a trace of it in had the mass ruled\n    // with faint pale and grey streaks, a smear across the cauliflower\n    // (the volumetric tower's smooth shaded faces showed it most)\n#ifdef FEAT_CB\n    if (cbMask > 0.001) {\n      scA *= 1.0 - cbMask * (1.0 - smoothstep(0.60, 0.97, scA)) * 0.92;\n      col = overTower(col, 1.0 - g.x, cbMask, cbCol, cbBack, mix(cloudSun, vec3(1.0, 0.86, 0.58), 0.35 * sunsetF));\n    }\n#endif\n    OVERM(col, scA, MV_PLANE(ALT_LOW * 1.9, 1.2));\n  }\n  // Cumulus Cu (cotton cloud) \u2014 dome-shaped billowing lumps. The heaviest layer, so skip it at tiny amounts\n  if (u_low.z > 0.02 && above && stack) {\n    // \u2500\u2500 Cumulus as a slab: a base and the climb above it \u2500\u2500\n    // A cumulus is a column standing on a flat base, all its lumps on the\n    // one level (where the rising air reaches its dew point), and seen from\n    // below it is two things: a flat underside in its own shade, and a\n    // sunlit body that shows past it. So the field is read on two planes \u2014\n    // the base's, and one the slab's depth over it \u2014 and a ray is followed\n    // up through the slab between them (see the climb, below). Where it is\n    // already inside a lump at the base it sees the underside; where it\n    // passed in front of the lump at the base and gets in further up, the\n    // flank and the crown. The base's lower edge is the far rim of its\n    // footprint, and a footprint on a level plane, seen ever more edge-on\n    // with distance, draws a ruler-flat line \u2014 the flat bottoms a\n    // photograph's cumulus stack up toward the horizon in.\n    //\n    // The two do not take one light. The base is the underside: a smooth\n    // blue-grey with nothing of its own to model. The flank turns from that\n    // grey to white by how high up it the ray gets in: just over the base's\n    // near edge, at the lump's foot, in the shade of the body above it; a\n    // little higher, where the sun is on it. So the line between grey and\n    // white follows each lump's own form, a fairly sudden turn rather than a\n    // shading laid over the whole layer. (Shaded instead by the field's own\n    // light, the slab came out a uniform grey-white with grey blotches\n    // scattered through it at random, a camouflage print.) Against the sun\n    // a lump is lit from behind instead: its core dark, its margin glowing.\n    //\n    // during high wind the whole sky wobbles slightly.\n    // driven by u_windOff (which only advances in wind) so the phase is\n    // continuous across u_time's wrap; at full gust its rate matches the\n    // old u_time * 2.3 / 1.7 frequencies\n    vec2 wob = u_wind * 0.01 * vec2(\n      sin(u_windOff * 10.0 + rd.y * 8.0),\n      cos(u_windOff * 7.4 + rd.x * 6.0)\n    );\n    // the smaller the amount, the higher the threshold \u2014 sparse clouds only sprout here and there\n    float edge = 0.88 - u_low.z * 0.52;\n    // and fewer of them round a thunderstorm: the air a towering cloud lifts\n    // comes down again around it, warmed as it sinks, and the small cumulus\n    // in that ring are suppressed \u2014 the clear sky a tower stands in, rather\n    // than a field of lumps laid over its foot\n    edge += 0.12 * smoothstep(0.10, 0.60, u_low.w);\n    // The amount sets how much of the sky the lumps cover (the threshold\n    // above), not how solid each one is: scaled by it as well, a fair sky's\n    // grey bases came out at 60% and the blue showed through them in muddy\n    // patches. A lump is opaque; only a trace of cumulus fades in\n    float solid = smoothstep(0.02, 0.30, u_low.z);\n    // A cumulus edge is soft: the ramp the other layers use cut each lump out\n    // of the blue like paper overhead, where it is narrowest. Widened about\n    // the same threshold, so the lumps keep their size and lose the outline.\n    // (Taken back by four tenths for the field read CU_L times coarser: a\n    // ramp in density spans that many times the pixels, and at the full\n    // width the margins smeared out into a blur)\n    float cuRamp = (ramp + 0.14) * 0.6;\n    float cuSoft = 0.07;\n    // Locality: a real sky's clouds gather \u2014 a flock here, a bare stretch\n    // there, a street downwind \u2014 where a noise field cut at one threshold\n    // is evenly peppered everywhere. A much coarser field moves the\n    // threshold around the sky, denser in some quarters and sparser in\n    // others; it fades out as the cover closes, since a full deck is a deck\n    {\n      vec2 puv = planeUV(rd, rdY, ALT_LOW * 2.5, u_windOff * 0.7);\n      float patchy = fbm2(puv * 0.045 + 61.0) - 0.5;\n      edge += patchy * 0.34 * (1.0 - smoothstep(0.55, 0.9, u_low.z));\n    }\n\n    // the tower's lining color, for a lump in front of it (overTower)\n#ifdef FEAT_CB\n    vec3 cbGlow = mix(cloudSun, vec3(1.0, 0.86, 0.58), 0.35 * sunsetF);\n#endif\n    // \u2500\u2500 The base and the top of the slab \u2500\u2500\n    vec2 cuStr = vec2(1.0 / CU_STR, 1.0);\n    // the slab's depth as the top plane is set over the base's, held to\n    // CU_KF of shift where the base is crossed further off than that allows\n    // (see CU_K): xb is how far off, in field units\n    float xb = length(rd.xz) / rdY * CU_ALT;\n    float cuK = min(CU_K, CU_KF / max(xb, 1e-3));\n    vec2 cuv = (planeUV(rd, rdY, CU_ALT, u_windOff / CU_L) + wob) * cuStr;\n    vec2 tuv = (planeUV(rd, rdY, CU_ALT * (1.0 + cuK), u_windOff / CU_L) + wob\n              + vec2(CU_LEAN * cuK * CU_ALT, 0.0)) * cuStr;\n    // The base is read down to CU_M under the threshold (the fractus's gate\n    // reads it there), the crown only to the lumps' soft margin and a little\n    // more: past what the early-out spares, the climb below takes the field\n    // at its estimate (w) and the lumps as they are\n    vec2 q0, q1;\n    float formT, formB;\n    vec4 dl = cuField(cuv, churn, ldir, edge, edge - CU_M - 0.01, false, q0, formB);\n    vec4 tl = cuField(tuv, churn, ldir, edge, edge - cuSoft - 0.05, true, q1, formT);\n    float dlz = max(dl.x, edge - CU_M);\n    // \u2500\u2500 One lump, not two pictures \u2500\u2500\n    // Cut each plane at the threshold and lay one over the other, and a\n    // lump was two soft copies of itself shifted along the line of sight:\n    // seen from thirty degrees up and more, a streak pointing at the\n    // horizon's vanishing point rather than a cumulus. So the slab is read\n    // as the density along the ray as it climbs through it, u 0 at the base\n    // and 1 at the crown's plane, and the lump as a dome on its base: at\n    // height u it reaches only as far as the density stands CU_W u\xB2 over\n    // the threshold, wide and flat at the foot, narrowing to its crown. One\n    // question then decides the pixel: does the ray, anywhere on its climb,\n    // get inside the dome? Its deepest reach, hmax, sets the alpha \u2014\n    // one outline, one soft margin \u2014 and where it first gets in, uHit, sets\n    // the light. The flat base is the dome's foot: below its far rim the ray\n    // passes under the lump.\n    // The climb is read at four heights. Its two ends are the planes' full\n    // readings; between them the field is taken straight across (the warp's\n    // place on the plane too) and only the lumps \u2014 one texel each \u2014 read\n    // afresh: with the ends alone, a ray that passed in front of a lump at\n    // the base and over it at the crown never met its side, and a lump seen\n    // low in the sky split into a crown floating over its base\n    float f0 = dl.w, f1 = tl.w;\n    float h0 = dlz - edge;\n    float hmax = h0, lm = 0.0, lt = 0.0; // (lm: the lumps at a third of the climb, for the margin's fibres; lt: at its top)\n    for (int k = 1; k < 4; k++) {\n      float u = float(k) / 3.0;\n      float lk = cuLump(mix(q0, q1, u));\n      if (k == 1) lm = lk;\n      lt = lk;\n      float hk = mix(mix(f0, f1, u), lk, CU_ENV) - edge - CU_W * u * u;\n      hmax = max(hmax, hk);\n    }\n    // How high up the lump the ray gets in, as a share of its way from the\n    // foot to where it reaches deepest: 0 at the foot, 1 for a ray that only\n    // grazes the dome. Taken off the climb's straight line rather than found\n    // as where it first crosses \u2014 among four heights the first crossing\n    // jumps from one to the next as an earlier bump comes up, and the light\n    // jumped with it, a flicker along lines through the lumps\n    float uHit = clamp(-h0 / max(hmax - h0, 0.02), 0.0, 1.0);\n    // Against the sun a lump is lit from behind, like the tower: a thick\n    // core shows the eye its shadowed face and goes a blue-grey (violet at\n    // dusk), while a thin lump and every lump's margin glow with the light\n    // coming through them. The thin ones carry the day here \u2014 a fair sky's\n    // small cotton round the sun stays bright, only real cores darken.\n    // Reaching out to CU_BACK from the sun, not the tower's thirty-five\n    // degrees: a lump fifty degrees off a high sun still shows the eye its\n    // far, shaded side (the sunward cumulus of a photograph, dark-cored with\n    // a bright fringe, stand well out from the sun), and with the reach that\n    // short they came out flat white cut-outs. backlitInView's gate for the\n    // cumulus reads the same reach. (Read only near a lump: the fibres, the\n    // lump and the fractus are all within CU_FR and a little of its margin)\n    float cuDayW = smoothstep(0.30, 0.50, sunEl), cuBack = 0.0, cuBackD = 0.0;\n    vec3 cuShade = vec3(0.0), cuRim = vec3(0.0);\n    if (hmax > -CU_FR - 0.05) {\n      float cuApart = sunApart(rd, sunDir, mix(0.5, 1.0, smoothstep(0.15, 0.60, sunEl)));\n      float cuGate = backGate(sunDir);\n      cuBack = (1.0 - smoothstep(0.30, mix(CU_BACK, CU_BACK_DAY, cuDayW), cuApart)) * cuGate;\n      cuBackD = (1.0 - smoothstep(0.70, mix(CU_BACK, CU_BACK_DAY, cuDayW), cuApart)) * cuGate;\n    }\n    if (cuBack > 0.0) {\n      vec3 ambient, glow, sunL, shade, moon, leaden;\n      float diffuse;\n      cloudLight(dayF, nightM, sunsetF, cloudSun, 0.0, ambient, glow, sunL, shade, moon, leaden, diffuse);\n      // lighter than the tower's: a lump is a few hundred metres through, not kilometres\n      cuShade = mix(shade, ambient + glow, 0.40) + moon * 0.3;\n      cuRim = mix(cloudSun, vec3(1.0, 0.86, 0.58), 0.35 * sunsetF) * (1.45 + 0.6 * exp(-sunAng * 5.0));\n      // a lump hanging in front of a tower that hides the sun is in the\n      // tower's shadow: nothing comes through it to glow\n      cuRim = mix(cuRim, cuShade, cbMask);\n    }\n    float den = smoothstep(-cuSoft - 0.01, cuRamp - cuSoft, hmax);\n    // \u2500\u2500 The margin comes apart \u2500\u2500\n    // Past the soft ramp above a lump's margin thins out into fibres combed\n    // along the wind (cuFibre), fading to nothing. Nothing is cut here: a level\n    // cut through noise draws shards and brush strokes, each with an outline,\n    // so the alpha only ever follows the fibres smoothly, and the haze the\n    // ramp gave stays under them. Two parts. The ramp's own margin is thinned\n    // along the fibres, the more the thinner it is, nothing at all in the body.\n    // And past the ramp a thin veil (env, off the same depth into the dome)\n    // trails out: its haze, some fifth of it, and the rest the fibres, only\n    // their crests far out, with the ripple running through them the thinner\n    // it gets. It reaches further on a lump's downwind side, where the lumps'\n    // coarse octave falls away downwind (lDown: higher a little upwind of here\n    // than here), and frays less on its upwind side, and on some stretches of\n    // any side not at all. Lit as the ramp's thin margin is, white through and\n    // glowing toward the sun, so it is brightest there and its brightness is\n    // the fibres' own, and a pale haze away from the sun; a little thicker\n    // toward the sun, a little thinner off it. (Read only in the band it can\n    // show in; the\n    // lumps at a third of the climb are the climb's own reading, lm)\n    if (hmax > -CU_FR - 0.05 && den < 0.97 && gloom < 1.0) {\n      vec2 fp = mix(cuv, tuv, 1.0 / 3.0);\n      float bend = cuFrayBend(fp);\n      float fray = cuFray(bend);\n      if (fray > 0.0) {\n        float lDown = cuLump(mix(q0, q1, 1.0 / 3.0) - vec2(0.40, 0.06)) - lm;\n        float env = smoothstep(-CU_FR, 0.02, hmax + CU_FTAIL * max(lDown, 0.0));\n        if (env > 0.14) {\n          vec3 fb = cuFibre(fp, planeFoot(rd, rdY, CU_ALT * (1.0 + cuK / 3.0)), bend, env < 0.7);\n          float rp = 0.70 * (1.0 - smoothstep(0.25, 0.70, env));\n          float tex = fb.x * mix(1.0, 0.72 + 0.56 * fb.z, rp);\n          float hold = fb.y * fray * mix(0.55, 1.0, smoothstep(-0.20, 0.12, lDown));\n          float thin = max(0.97 - den, 0.0) * (1.0 - smoothstep(0.0, 0.16, hmax));\n          float lo = 0.56 - 0.50 * env;\n          float veil = max(env * sqrt(env) - 0.05, 0.0) * (0.18 + 0.82 * smoothstep(lo, lo + 0.48, tex))\n                     * CU_FV * mix(0.8, 1.2, cuBack) * hold * (1.0 - gloom);\n          den = 1.0 - (1.0 - den * mix(1.0, 0.12 + 0.88 * smoothstep(0.08, 0.92, tex), thin * hold)) * (1.0 - veil);\n        }\n      }\n    }\n    // the air between: a distant lump takes on the horizon's color and its\n    // shading goes flat with it, and only the last degrees fade it out \u2014\n    // where horizonFade had every lump turning translucent from fourteen\n    // degrees down, and the rows of flat bottoms receding to the horizon\n    // dissolved into the blue before they could form. (Under three degrees\n    // the plane's crossing is held at rdY's floor and its picture smears\n    // into vertical streaks: there it must go)\n    float cuAir = 0.0, cuFadeH = 0.0;\n    vec3 airCu = vec3(0.0);\n    if (hmax > -CU_FR - 0.05) {\n      cuAir = 1.0 - exp(-(0.35 + 0.40 * u_haze) * 0.05 / rdY);\n      airCu = skyWeather(airSky, dayF, gloom);\n      cuFadeH = smoothstep(0.03, 0.12, rd.y);\n    }\n    if (den > 0.0) {\n      // Which flank the eye sees. With the sun off to the side a lump has a\n      // lit flank and a shaded one, so the lit-ness swing is widest there;\n      // with the sun behind the eye every face in view is lit, and toward the\n      // sun every face in view is the far one. Only a lump seen side-on \u2014\n      // low in the sky, under a sun low enough to light it from the side \u2014\n      // shows its flanks at all; overhead it is all crown and base\n      float cuAz = dot(normalize(rd.xz + vec2(1e-5)), ldir);\n      float cuSide = (1.0 - smoothstep(0.35, 0.85, sunEl)) * (1.0 - smoothstep(0.15, 0.65, rd.y));\n      // how far the flank swings the lit-ness, and which way the whole lump leans\n      float cuFlank = 1.6 * (1.0 - cuAz * cuAz) * cuSide;\n      float cuBias = -cuAz * 0.30 * cuSide;\n      float alpha = den * solid * cuFadeH;\n      alpha *= 1.0 - cbMask * (1.0 - smoothstep(0.60, 0.97, den)) * 0.92;\n      // and over a tower, the lumps low in the sky go: there they are far\n      // off, flattened into plates by the distance, and laid across the\n      // tower's foot each was a grey disc with a lit rim, a clutter over the\n      // mass. (They faded out there before, with every lump near the\n      // horizon; a tower's own skirt of cumulus is its own)\n      alpha *= 1.0 - cbMask * (1.0 - smoothstep(0.08, 0.30, rd.y)) * 0.9;\n      // the underside, eased in over the last few hundredths of density so\n      // its flat grey and the flank's light meet without a drawn line\n      // (under a sun well up the two meet over the whole width the base's\n      // reading has: a sharp turn there is the line along the near edge of a\n      // flat grey base, in the old look that a lump eases into away from the sun)\n      float undW = cuDayW * backGate(sunDir);\n      float undF = smoothstep(-0.02 - 0.13 * undW, 0.04 + 0.10 * undW, h0);\n      // how much of a lump this is: its deepest reach into the dome\n      float thick = smoothstep(0.0, 0.40, hmax);\n      // \u2500\u2500 against the sun \u2500\u2500\n      // Seen toward the sun a lump shows its shaded side, and what light\n      // reaches the eye has come through it: a thick core lets almost none\n      // through and goes a dark blue-grey, while a thin margin, a tuft, a\n      // fragment \u2014 an optical depth about one \u2014 sends the sun's light on\n      // forward and glows, a silver lining hugging the outline, the\n      // brighter the nearer the sun. The depth is the dome's: how far the\n      // ray gets into it. The glow is the light scattered once forward,\n      // tau\xB7e^-tau of it, by a Henyey\u2013Greenstein phase (g 0.6) toward the\n      // sun \u2014 strong only within some tens of degrees of it \u2014 so as the\n      // view turns from side-lit to backlit the glow grows out of the lit\n      // flank continuously, and the darkening of the core rides cuBack\n      // (zero away from the sun) the same way\n      // (its florets show in it, as the thicker and thinner parts of a core\n      // a backlit lump is all but black and grey through)\n      float tau = (14.0 * max(hmax + cuSoft, 0.0) + 0.2) * (1.0 + (tl.z - 0.47) * 1.6 * thick);\n      float cosS = cos(sunAng);\n      float hg = 0.64 / pow(1.36 - 1.2 * cosS, 1.5);\n      float fwd = tau * exp(-tau) * hg * backGate(sunDir) * (1.0 - gloom);\n      float deep = 1.0 - exp(-tau / 2.6);\n      // (how much of the light from behind: under a sun well up, a plateau\n      // some forty degrees out from it, then easing out to the reach)\n      float wBack = mix(cuBack * cuBack * mix(0.7, 1.0, deep), cuBackD, cuDayW);\n      // \u2500\u2500 its light, side- and front-lit \u2500\u2500\n      // The flank turns from the base's grey to white by how high up it the\n      // ray gets in: low on it, in the shade of the body above; higher, in\n      // the sun. A fairly sudden turn, following each lump's own form \u2014 the\n      // line between the lit crown and the shaded foot. A thin margin is lit\n      // through, a white over the blue, never a translucent grey. The crown\n      // carries its florets: the field's lit-ness toward the sun, and soft\n      // soft grey folds where the detail octaves run low\n      float opq = smoothstep(0.25, 0.85, den);\n      float rel = uHit;\n      // (with the sun behind the eye the flank in view faces it, lit to its\n      // foot, and only the underside is left in shade)\n      float shadeF = (1.0 - smoothstep(0.12, 0.55, rel)) * mix(0.20, 0.90, thick) * opq\n                   * (1.0 - 0.6 * max(-cuAz, 0.0) * smoothstep(0.05, 0.25, sunEl));\n      // (the florets soft grey where the detail sits low: a fold between them)\n      float crease = (1.0 - smoothstep(0.30, 0.50, tl.z)) * smoothstep(0.4, 0.8, rel) * thick;\n      float tgrad = clamp(tl.y * 3.0, -1.0, 1.0);\n      float wlit = (tl.y * 1.0 + tgrad * cuFlank * 0.5) * smoothstep(edge - cuSoft - 0.05, edge - cuSoft + 0.02, tl.x) + cuBias + 0.30 - crease * 0.45;\n      wlit = mix(wlit, -0.35, shadeF);\n      // the underside: a smooth blue-grey, darker only under a big lump,\n      // with nothing of its own to shade; a sun low enough gets under it\n      float thickB = smoothstep(0.10, 0.55, h0) * mix(0.50, 0.90, smoothstep(0.35, 0.75, u_low.z));\n      float under = smoothstep(0.30, 0.02, sunEl);\n      float blit = mix(0.30, mix(-0.35, 0.45, under), opq);\n      float bsh = mix(0.15, 1.0, thickB) * (1.0 - 0.8 * under) * opq;\n      vec3 c = cloudColor(den, mix(wlit, blit, undF),\n                          mix(shadeF * 0.95 + thick * 0.12 + crease * 0.25, bsh, undF),\n                          dayF, nightM, sunsetF, flash, gloom, 1.0, cloudSun, 0.0);\n      if (cuBack > 0.0) {\n        // \u2500\u2500 against a sun well up \u2500\u2500\n        // From some twenty degrees up the sun stands above and beyond the\n        // lump and the face the eye sees is not one shade: it is the dark\n        // core and bright fringe below only at a sunset, whose look is left\n        // as it is (cuDayW is exactly 0 there). The tone (T) is laid out from\n        // smooth things only, so that grey comes as broad shading:\n        //   The belly: where the lumps stand higher a third of the way up the\n        //   climb than at its top (lm against lt), the ray enters low on the\n        //   dome. Those are one octave of noise each, so near flank and underside\n        //   turn into the crown across a wide soft band, with no line at the\n        //   base's near rim, darkest under the lump's own middle (lm), and lighten\n        //   toward the thin far rim as the depth gives out (hmax, its slope kept\n        //   gentle: taken steeply, its level sets were dark tongues of their own).\n        //   The crown: bright, a little less so the deeper the lump (thick), so\n        //   its top and margins are its brightest, with broad folds across it\n        //   (form, see cuField). Those also move the belly's edge about, so a\n        //   dark mass runs up into the crown; on the crown's own upper part a\n        //   fold darkens half as far, so grey there stays a soft shading.\n        // Nothing finer goes into the tone. It once took the detail's fine\n        // octaves and the field's sunward difference through a steep curve, on a\n        // crown whose depth alone sat near the dark end, so the noise decided\n        // what was white and level sets of it came out as dark stains and\n        // specks, at their worst on the lumps high in a wide view; a relief of the\n        // finest octaves on top of that crumpled the lumps near the sun.\n        // The tone works out as a share of each light, two numbers, not as\n        // colors. Weigh any addition here against a timing: with one more number\n        // kept alive past the climb's reads this program has been measured to go\n        // some 17% over (an M2 Max, a fair sky), a step and not a slope, as if it\n        // sat just under some limit of what the GPU holds at once\n        float dA = 0.0, dB = 0.0;\n        float dayW = cuDayW;\n        if (dayW * cuBackD > 0.0) {\n          // (the crown's reading is good as far as it was read)\n          float tW = smoothstep(edge - cuSoft - 0.05, edge - cuSoft + 0.02, tl.x);\n          // (the air flattens a far lump's darks)\n          float cuNear = smoothstep(0.10, 0.40, rdY);\n          float form = formT * tW;\n          float low = smoothstep(-0.6, 0.1, lm - lt + form * 0.25);\n          float foot = low * smoothstep(-0.02, 0.50, hmax + form * 0.06);\n          float Tc = 0.83 + 0.45 * max(form, form * mix(0.5, 1.0, low)) - 0.14 * thick;\n          float Tb = mix(0.42, 0.08, smoothstep(0.45, 1.1, lm));\n          float T = clamp(mix(Tc, Tb, foot * mix(0.55, 1.0, cuNear)), 0.0, 1.0);\n          float M = mix(0.86, 1.0, T) * deep;\n          // (the thin margin stays the rim's, as below)\n          dA = 0.62 * (1.0 - deep) + 0.60 * T * M;\n          dB = mix(mix(1.0, 0.70, cuNear), 0.52, T) * M;\n        }\n        vec3 bc = mix(cuRim * 0.62, cuShade * mix(1.05, 0.88, thick), deep);\n        bc = mix(bc, cuRim * dA + cuShade * dB, dayW);\n        // (strongest against the sun itself, easing in from the reach)\n        c = mix(c, bc, wBack);\n      }\n      c += mix(cloudSun, cuRim, cuBack * 0.5) * fwd * 0.22 * max(dayF, sunsetF) * (1.0 - cbMask);\n#ifdef FEAT_CB\n      if (cbMask > 0.001) c = overTower(c, 1.0 - thick, cbMask, cbCol, cbBack, cbGlow);\n#endif\n      c = mix(c, airCu, cuAir);\n      float hAlt = CU_ALT * (1.0 + uHit * 0.5 * cuK);\n      OVERM(c, alpha * 0.97, MV_PLANE(hAlt, 1.0 / CU_L) + MV_WOB(hAlt));\n    }\n    // \u2500\u2500 Fractus: the ragged fragments round the lumps \u2500\u2500\n    // A growing cumulus sheds small ragged pieces about its margin and a\n    // dying one leaves them behind: tufts at its own base, drifting with it.\n    // So they are read on the base's plane, at a finer scale than the lumps,\n    // and only near a lump \u2014 within a band of the base's density under its\n    // threshold \u2014 and none out in the open blue, where a fair sky's flecks\n    // read as a second, smaller cloud layer. (The band's low end is where\n    // the base's early-out leaves its density unread, so the gate is exact,\n    // and it skips the fragments' own field wherever no lump is near)\n    float fgate = smoothstep(edge - CU_M, edge - 0.07, dlz) * (1.0 - smoothstep(edge - 0.01, edge + 0.08, dlz));\n    if (fgate > 0.0) {\n      vec2 fuv = cuv * 2.4 + 51.7;\n      float fedge = 0.80 - u_low.z * 0.20;\n      vec3 fl = cloudField(fuv, churn * 1.2, ldir, fedge - cuSoft, cuRamp, fedge - cuSoft - 0.01);\n      float falpha = fl.x * fgate * solid * cuFadeH * (1.0 - cbMask * 0.6);\n      if (falpha > 0.0) {\n        // thin: lit through, a soft white with only a little grey\n        vec3 fc = cloudColor(fl.x, fl.y * 0.6 + 0.2, smoothstep(fedge, fedge + 0.35, fl.z) * 0.4, dayF, nightM, sunsetF, flash, gloom, 1.0, cloudSun, 0.0);\n        if (cuBack > 0.0) fc = mix(fc, cuRim * mix(1.0, 0.85, fl.x), cuBack);\n#ifdef FEAT_CB\n        if (cbMask > 0.001) fc = overTower(fc, 1.0 - smoothstep(fedge, fedge + 0.30, fl.z), cbMask, cbCol, cbBack, cbGlow);\n#endif\n        fc = mix(fc, airCu, cuAir);\n        OVERM(fc, falpha * 0.9, MV_PLANE(CU_ALT, 1.0 / CU_L) + MV_WOB(CU_ALT));\n      }\n    }\n  }\n  // Stratus St (fog cloud) \u2014 hangs low. Denser toward the horizon\n  if (u_low.x > 0.001 && above && stack) {\n    vec2 s = stratiform(planeUV(rd, rdY, ALT_LOW * 0.5, u_windOff * 1.2), 0.45, 0.45);\n    vec3 col = cloudColor(0.95, -0.25, 0.60,\n                          dayF, nightM, sunsetF, flash, gloom, 1.2, cloudSun, 0.0) * 0.86;\n    float lowBias = mix(1.0, 0.40, smoothstep(0.05, 0.55, rd.y));\n    OVERM(col, s.x * u_low.x * lowBias * 0.95 * horizonFade, MV_STRAT(ALT_LOW * 0.5, 1.2));\n  }\n";var meteors_default2="  // \u2500\u2500 Meteors \u2500\u2500\n  float meteorVis = starF * clamp(1.0 - u_cover * 1.2, 0.0, 1.0) * (1.0 - gloom);\n  if (meteorVis > 0.0 && skyLight) {\n    vec3 m = meteorStreak(rd, u_time, u_sky.z, u_sky.w, u_radiant);\n    float mi = max(max(m.r, m.g), m.b);\n    if (mi > 0.0001) {\n      float vis = meteorVis;\n      // burns hot enough to claim gamut like the other light sources\n      sky += L(m) * vis * STAR_LUM * 0.85;\n      wide = max(wide, mi * vis * 0.85);\n    }\n  }\n";var mid_default=`  // \u2500\u2500 Mid layer, 2000\u20137000m \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500
  // Altostratus As (grey veil) \u2014 a translucent sheet.
  // Not one uniform film but "torn membranes overlapping in patches", with
  // the sun showing through broadly, outline-less, as if through frosted
  // glass. These two things are altostratus's face.
  if (u_mid.x > 0.001 && above && stack) {
    vec2 uv = planeUV(rd, rdY, ALT_MID * 0.55, u_windOff * 0.6);
    vec2 s = stratiform(uv, 0.50, 0.35);
    // mottling from overlapping membranes. Stretched along the flow, it lines up into bands converging on the horizon
    float fleck = smoothstep(0.40, 0.74, fbm4(uv * vec2(2.4, 4.8) + 41.0));
    float thick = clamp(s.y * 0.62 + fleck * 0.38, 0.0, 1.0);

    vec3 shade  = mix(vec3(0.055, 0.062, 0.078), vec3(0.40, 0.43, 0.51), dayF);
    vec3 bright = mix(vec3(0.10, 0.11, 0.14), vec3(0.90, 0.91, 0.92), dayF);
    bright = mix(bright, bright * vec3(1.12, 0.92, 0.76), sunsetF * 0.8);
    vec3 col = mix(bright, shade, thick);

    // the sun through frosted glass: light wraps around more the closer to
    // the sun's direction and the thinner the membrane. The sun's disc is
    // hidden by the membrane, leaving only a broad, outline-less bloom
    float through = exp(-sunAng * 1.7) * max(dayF, sunsetF * 0.6);
    col += mix(vec3(1.0, 0.98, 0.92), vec3(1.05, 0.72, 0.45), sunsetF)
         * through * (1.0 - thick * 0.75) * 0.85;
    col += flash * vec3(0.75, 0.80, 1.0) * 0.5;

    OVERM(col, s.x * u_mid.x * 0.95 * horizonFade, MV_STRAT(ALT_MID * 0.55, 0.6));
  }
  // Altocumulus Ac (sheep cloud) \u2014 larger than cirrocumulus, with grains shaded individually
  // (and under a sheet of it lights the strip of clear air along the horizon:
  // down to where the ground takes over, so no line of blue is left between)
#define ACLOW (dayF * (1.0 - smoothstep(0.12, 0.55, sunEl)))
#define ACSUN mix(vec3(1.0, 0.93, 0.76), cloudSun, sunsetF * 0.35)
  if (u_mid.y > 0.72 && stack && rd.y > -0.06) {
    float strip = (1.0 - smoothstep(0.02, 0.26, rd.y)) * mix(0.42, 1.0, exp(-sunAng * 0.75))
                * ACLOW * smoothstep(0.72, 0.95, u_mid.y);
    if (strip > 0.0) OVER(ACSUN, strip * 0.9);
  }
  if (u_mid.y > 0.001 && above && stack) {
    vec2 acUV = planeUV(rd, rdY, ALT_MID * 2.2, u_windOff * 0.6), acFw = planeFoot(rd, rdY, ALT_MID * 2.2);
    // (past the most a sky of its own makes of it, the layer runs together
    // into a sheet: below that, what it always was, to the pixel)
    float sheet = smoothstep(0.72, 0.95, u_mid.y);
    vec3 col = vec3(0.0);
    float acA = 0.0;
    if (sheet < 1.0) {
      vec4 g = flocks(acUV, 10.0, 0.85, 0.40, u_mid.y, 2.4, ldir, true, acFw);
      col = cloudColor(g.w, g.y, 0.15 + 0.3 * g.z, dayF, nightM, sunsetF, flash, gloom, 0.9, cloudSun, 0.5);
      acA = g.x * horizonFade;
    }
    if (sheet > 0.0) {
      vec4 g = acSheet(acUV, acFw, ldir, rd.y);
      vec3 sc = cloudColor(g.x, g.y, g.z, dayF, nightM, sunsetF, flash, gloom, 1.3, cloudSun, 0.5);
      // a low sun comes through the thin of the layer pale
      sc = sc * 0.93 + ACSUN * exp(-sunAng * 1.3) * (1.0 - g.w) * ACLOW * 0.26;
      // (the mass overhead is a plain grey; the blue is the air's)
      sc = mix(sc, vec3(dot(sc, vec3(0.3333))), 0.45 * g.w);
      col = mix(col, sc, sheet);
      // (it thins out before the horizon, leaving that strip)
      acA = mix(acA, g.x * smoothstep(0.02, 0.26, rd.y), sheet);
    }
    OVERM(col, acA, MV_PLANE(ALT_MID * 2.2, 0.6));
  }
  // Lenticular banks \u2014 long smooth lenses low over the horizon, each a dark
  // flat shape against the bright sky, sharp along the top and soft beneath.
  // Laid out round the sky rather than on a plane, where they'd crowd into
  // the horizon's vanishing point instead of lying along it
  if (LENT_AMOUNT > 0.001 && above && stack && rd.y < 0.42) {
    float lentA = 0.0;
    vec2 ld = vec2(sin(az + u_windOff * 0.02), cos(az + u_windOff * 0.02));
    for (int k = 0; k < 3; k++) {
      float fk = float(k);
      float base = 0.055 + fk * 0.052 + (vnoise(ld * 1.1 + 70.0 + fk * 9.0) - 0.5) * 0.05;
      float n = vnoise(ld * (1.7 + fk * 0.7) + vec2(13.0 + fk * 7.0, u_evo * 0.03)) * 0.72
              + vnoise(ld * (6.0 + fk * 1.7) + vec2(fk * 3.0, 31.0)) * 0.28;
      float h = smoothstep(mix(0.60, 0.42, LENT_AMOUNT), 0.82, n) * (0.042 - fk * 0.008);
      if (h <= 0.0) continue;
      float ragged = (vnoise(ld * 42.0 + fk) - 0.5) * 0.006;
      float y = rd.y - base + ragged;
      float top = 1.0 - smoothstep(h * 0.62 - 0.002, h * 0.62 + 0.003, y);
      float bot = smoothstep(-h * 0.5 - 0.009, -h * 0.5 + 0.004, y);
      lentA = max(lentA, top * bot * smoothstep(0.0, 0.010, h));
    }
    if (lentA > 0.0) {
      vec3 lc = cloudColor(lentA, 0.0, 1.0, dayF, nightM, sunsetF, flash, gloom, 1.4, cloudSun, 0.3);
      lc = mix(lc, vec3(dot(lc, vec3(0.3333))), 0.5) * 0.92;
      OVER(lc, lentA * smoothstep(0.0, 0.25, LENT_AMOUNT) * 0.95);
    }
  }
  // Nimbostratus Ns (rain cloud) \u2014 the rain-bearing cloud. Its undulating base's thickness variation becomes the light/dark directly
  if (u_mid.z > 0.001 && above && stack) {
    vec2 s = stratiform(planeUV(rd, rdY, ALT_MID * 0.30, u_windOff * 0.6), 0.10, 1.0);
    // no direct sunlight reaches it at all, so color can be one-dimensional: "thickness \u2192 shade".
    // cloudColor's shadow blending caps at 0.85 and never sinks to the photo's charcoal
    vec3 lit = mix(vec3(0.050, 0.055, 0.068), vec3(0.74, 0.75, 0.76), dayF);
    lit += vec3(0.12, 0.06, 0.03) * sunsetF;
    // real rain clouds sit between "charcoal and mid-grey", never pure black or white.
    // the thicker the cloud, the lower the dark end sinks
    vec3 col = lit * mix(0.74, mix(0.40, 0.20, u_mid.z), s.y);
    col += flash * vec3(0.75, 0.80, 1.0) * 0.6;
    OVERM(col, s.x * u_mid.z * 0.99 * horizonFade, MV_STRAT(ALT_MID * 0.30, 0.6));
  }
`;var moon_default="  // \u2500\u2500 Moon \u2500\u2500\n  // Where the ephemeris puts it, lit by the sun from where the sun actually\n  // is: the disc is drawn as a sphere, so the terminator's curve and which\n  // limb is bright follow from the two positions \u2014 a thin crescent with its\n  // horns away from the sun, a gibbous moon, a full one. Up by day as well,\n  // where the lit face still shows against the blue and the dark face does\n  // not. Every contribution below carries vis, so a zero vis is an exact no-op\n  vec3 moonDir = dirFromAngles(u_moon.x, u_moon.y);\n  float moonUp = smoothstep(-0.03, 0.03, moonDir.y);\n  float moonVis = moonUp * clamp(1.0 - u_cover * 0.9 - gloom, 0.0, 1.0);\n  // how much moonlight there is for the clouds and the night: a full moon\n  // high up gives all of it, a crescent a sliver, a set moon none \u2014 with a\n  // floor for the starlight and airglow a night keeps regardless. u_moon.z\n  // already carries an eclipse (see bind), so a moon in the Earth's shadow\n  // leaves the night nearly as dark as a new one\n  float nightM = nightF * mix(0.3, 1.0, moonUp * u_moon.z);\n  float moonAng = acos(clamp(dot(rd, moonDir), -1.0, 1.0));\n  // for the clouds: how much of the moon's light a thin cloud this far from\n  // it carries on forward \u2014 not cut by the cover, since the cloud is the\n  // thing in front \u2014 and the corona it is colored with\n  // Measured from the limb, not the centre: the disc is drawn some ten times\n  // its real size, and a glow peaking at its centre put a hot spot inside a\n  // moon behind a cloud, with the corona's rings inside the disc\n  float moonLimb = max(moonAng - 0.046, 0.0);\n  g_moonFwd = moonUp * u_moon.z * nightF\n            * (exp(-moonLimb / 0.03) * 1.6 + exp(-moonLimb / 0.13) * 0.65 + exp(-moonLimb / 0.40) * 0.12);\n  g_corona = corona(moonLimb);\n  // the sun's, likewise from its limb (the drawn disc's flat core reaches\n  // about 0.035 rad out at the default size, u_sunLook.w as drawn) and not\n  // cut by the cover. Within ten degrees or so; past fifteen there is\n  // nothing a thin cloud makes of it\n  float sunLimb = max(acos(clamp(dot(rd, sunDir), -1.0, 1.0)) - u_sunLook.w, 0.0);\n  g_sunLimb = sunLimb;\n  g_sunFwd = dayF * smoothstep(-0.02, 0.08, sunEl)\n           * (exp(-sunLimb / 0.10) + exp(-sunLimb / 0.20) * 0.40)\n           * smoothstep(0.30, 0.18, sunLimb);\n  g_sunCorona = corona(sunLimb);\n  if (moonVis > 0.0 && skyLight) {\n    float ang = moonAng;\n    float moon = smoothstep(0.048, 0.043, ang);\n    vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), moonDir) + vec3(1e-6, 0.0, 0.0));\n    vec3 up = cross(moonDir, right);\n    float vis = moonVis;\n\n    // Moon-fixed frame: the ray projected onto the disc plane, in units of the\n    // disc radius, x toward the right of the sky and y up. The face is drawn\n    // in this frame, so it stays glued to the surface however the camera\n    // swings (and turns with the moon's position the way the real face does\n    // against the horizon).\n    vec2 muv = vec2(dot(rd, right), dot(rd, up)) / 0.048;\n    // the surface under this ray, the disc being the near face of a sphere:\n    // its normal, the cosine of the sun's incidence on it and of our view of it\n    float rr = min(dot(muv, muv), 1.0);\n    float mu = sqrt(1.0 - rr);\n    vec3 nrm = right * muv.x + up * muv.y - moonDir * mu;\n    float mu0 = dot(nrm, sunDir);\n    // Lunar regolith reflects by Lommel-Seeliger, not Lambert: 2\xB7\u03BC0/(\u03BC0+\u03BC),\n    // which is flat across a full moon (no limb darkening \u2014 the full moon is a\n    // flat disc, famously) and falls to nothing at the terminator with the\n    // slow gradient a crescent shows. The surge near full is the opposition\n    // effect, what makes a full moon so much brighter than two half moons\n    // the shape is the phase's, not the light's: take the eclipse back out\n    float phase = u_moon.z / (1.0 - 0.9 * u_moonEclipse);\n    float ls = max(mu0, 0.0) * 2.0 / max(mu0 + mu, 1e-3);\n    ls *= 1.0 + 0.5 * smoothstep(0.7, 1.0, phase);\n    float lit = moon * ls;\n\n    // \u2500\u2500 the Earth's shadow \u2500\u2500\n    // In an eclipse the umbra crosses the face as a circle near three times\n    // the moon's width, its centre the point opposite the sun \u2014 which, seen\n    // on the disc, lies the way the sun's direction leans off it, so the\n    // shadow bites in from the limb the moon is moving toward (its east) and\n    // its curved edge is the Earth's own outline. How far it reaches is\n    // set by the coverage the ephemeris gives, not by the shader's\n    // geometry: the drawn disc is ten times its real size and the sun here\n    // is a coarser sun. Inside it, sunlight bent through every sunset on\n    // the Earth's rim: dim, copper, darker toward the shadow's middle. Just\n    // outside, the penumbra takes a little off\n    float umbra = 0.0, deep = 0.0, penDim = 0.0;\n    if (u_moonEclipse > 0.0) {\n      vec2 toShadow = normalize(-vec2(dot(sunDir, right), dot(sunDir, up)) + vec2(1e-7, 0.0));\n      const float UMBRA_R = 2.7;          // in moon radii, about\n      // where the edge crosses the line to the shadow's centre, +1 at the\n      // first touch to \u22121 at the last: the inverse of the two circles'\n      // overlap, fitted to within half a percent of the disc. Pushed on past\n      // the far limb as totality comes, so the soft edge leaves no lit rim\n      float t = pow(max(1.0 - u_moonEclipse, 1e-6), 0.6667) - pow(max(u_moonEclipse, 1e-6), 0.6667);\n      float edge = -0.0633 + 0.9666 * t + 0.0601 * t * t - 0.35 * smoothstep(0.96, 1.0, u_moonEclipse);\n      float dist = length(muv - toShadow * (UMBRA_R + edge));\n      umbra = smoothstep(UMBRA_R + 0.2, UMBRA_R - 0.2, dist);\n      deep = clamp((UMBRA_R - dist) / 1.8, 0.0, 1.0);\n      penDim = smoothstep(UMBRA_R + 1.8, UMBRA_R, dist) * smoothstep(0.0, 0.05, u_moonEclipse);\n    }\n\n    // \u2500\u2500 the face \u2500\u2500\n    // The near side's maria, where they are: the large dark basins as\n    // ellipses with noise-torn edges, over a fine grain of highland. Read\n    // only through the disc, so off it none of this runs\n    float albedo = 1.0;\n    if (moon > 0.0) {\n      vec2 q = muv + (fbm4(muv * 2.6 + 3.0) - 0.5) * 0.18;   // torn edges\n      float m = 0.0;\n      #define MARE(cx, cy, rx, ry, k) { vec2 e = (q - vec2(cx, cy)) / vec2(rx, ry); m += k * smoothstep(1.25, 0.75, dot(e, e)); }\n      MARE(-0.55,  0.12, 0.34, 0.44, 0.55)   // Oceanus Procellarum\n      MARE(-0.24,  0.48, 0.30, 0.22, 0.62)   // Imbrium\n      MARE( 0.22,  0.42, 0.18, 0.17, 0.62)   // Serenitatis\n      MARE( 0.42,  0.12, 0.22, 0.20, 0.58)   // Tranquillitatis\n      MARE( 0.62, -0.22, 0.14, 0.21, 0.52)   // Fecunditatis\n      MARE( 0.45, -0.37, 0.11, 0.11, 0.50)   // Nectaris\n      MARE(-0.30, -0.32, 0.21, 0.15, 0.52)   // Nubium\n      MARE(-0.52, -0.44, 0.10, 0.10, 0.50)   // Humorum\n      MARE( 0.76,  0.30, 0.10, 0.13, 0.62)   // Crisium\n      MARE(-0.10,  0.78, 0.45, 0.07, 0.42)   // Frigoris\n      #undef MARE\n      m = min(m, 1.0);\n      // the highlands: bright, cratered \u2014 a grain, and a few bright ray craters\n      float grain = fbm4(muv * 9.0 + 17.0) - 0.5;\n      float tycho = exp(-dot(muv - vec2(-0.16, -0.72), muv - vec2(-0.16, -0.72)) / 0.0025) * 0.35\n                  + exp(-dot(muv - vec2(0.36, -0.08), muv - vec2(0.36, -0.08)) / 0.0012) * 0.2;\n      albedo = mix(1.0, 0.52, m) * (1.0 + grain * 0.22) + tycho;\n      // shadows lengthen toward the terminator and the relief comes out\n      albedo *= 1.0 + (fbm(muv * 14.0 + 41.0) - 0.5) * 0.5 * smoothstep(0.5, 0.0, mu0);\n    }\n\n    // Earthshine. The shadowed disc is rock, not glass: it occludes the stars\n    // behind it (a replace, not an add) and holds a faint blue-grey glow of\n    // sunlight bounced off the Earth, far under the lit face, strongest when\n    // the Earth is fullest from there \u2014 at a thin crescent. The occlusion\n    // saturates early so a clear-night vis of 0.9 does not leak 10% of every\n    // star through the rock, yet it still follows vis down under cloud so a\n    // heavy overcast dims the disc away instead of punching a dark hole in\n    // the cloud glow. By day the sky in front of it outshines it and the dark\n    // face is not there at all.\n    vec3 shine = L(vec3(0.62, 0.68, 0.78)) * albedo * 0.012 * (1.4 - phase) * MOON_LUM;\n    // (none on the shadowed part: the Earth turns its night side to it)\n    sky = mix(sky, shine * (1.0 - umbra), moon * smoothstep(0.0, 0.55, vis) * nightF);\n\n    // The lit face. Held just over the tone curve's knee, not blown out: a\n    // moon that saturates to paper white loses its seas and reads as a disc\n    // of paper, which is exactly what it did. By day the daylit sky in front\n    // takes the edge off it \u2014 a white about a cloud's\n    float face = 0.42 * mix(0.55, 1.0, nightF);\n    // the shadowed part in linear light, already dim: the outer umbra a\n    // lighter orange, its middle a deep brick red. Lit from all round the\n    // Earth's rim rather than from the sun's side, so not by ls. While part\n    // of the face is still in sunlight the eye is held by it and the shadow\n    // reads near black; only in totality does the copper come up\n    vec3 copper = mix(vec3(0.70, 0.17, 0.04) * 1.3, vec3(0.50, 0.07, 0.02) * 0.6, deep)\n                * 0.16 * mix(0.3, 1.0, smoothstep(0.9, 1.0, u_moonEclipse)) * moon;\n    vec3 faceCol = L(vec3(1.0, 0.97, 0.90)) * lit * (1.0 - 0.4 * penDim);\n    sky += mix(faceCol, copper, umbra) * albedo * vis * MOON_LUM * face;\n    lit *= 1.0 - umbra * 0.9;\n\n    // Bloom: a little scatter around the lit limb, warm like the light that\n    // causes it, growing with the phase. Kept small \u2014 a wide halo is what a\n    // camera sees, not an eye, and it swallowed the disc\n    vec2 litDir = normalize(vec2(dot(sunDir, right), dot(sunDir, up)) + vec2(1e-5, 0.0));\n    float sideW = 0.5 + 0.5 * dot(muv, litDir) / max(length(muv), 1e-3);\n    sideW = 0.12 + 0.88 * sideW;\n    float rim = exp(-max(ang - 0.045, 0.0) * 55.0) * (1.0 - moon) * (0.1 + 0.9 * u_moon.z)\n              * (1.0 - 0.85 * u_moonEclipse);\n    sky += L(vec3(1.0, 0.95, 0.87)) * rim * sideW * 0.10 * vis * nightF;\n    // a whisper of scattered moonlight haze just past the limb, all around\n    sky += L(vec3(0.45, 0.55, 0.75)) * exp(-max(ang - 0.045, 0.0) * 11.0)\n         * (1.0 - moon) * 0.025 * vis * u_moon.z * nightF;\n    wide = max(wide, max(lit * 0.5, rim * sideW * 0.10) * vis * 0.7);\n  }\n";var output_default="  // \u2500\u2500 Linear light \u2192 display \u2500\u2500\n  // Everything above this line is linear scene light and may run far past 1.0\n  // (the sun's core, a lightning flash). Everything below is display-referred:\n  // the film grade, the gamut conversion and the dither all keep their original\n  // meaning only in encoded values, so they stay on this side of the encode.\n  sky = encodeSrgb(tonemap(max(sky, 0.0)));\n\n  // dither (to prevent banding). Last, so it lands in whatever space the 8-bit\n  // drawing buffer actually quantizes\n  sky += (hash12(gl_FragCoord.xy + fract(u_time)) - 0.5) * (2.0 / 255.0);\n  fragColor = vec4(sky, starKeepA);\n}\n";var precipitation_default=`  // \u2500\u2500 Light leaking in under the cloud base \u2500\u2500
  // Even under a thick deck covering the whole sky, right along the horizon
  // distant light having passed beneath the clouds breaks through and
  // brightens things. This single band is usually what sells a rain-cloud sky.
  float deck = max(u_mid.z, max(u_mid.x, u_low.x));
  if (deck > 0.01 && stack) {
    vec3 leak = mix(vec3(0.055, 0.058, 0.066), vec3(0.70, 0.70, 0.63), dayF);
    leak = mix(leak, vec3(0.86, 0.60, 0.40), sunsetF * 0.7);
    float band = smoothstep(0.22, 0.005, rd.y) * smoothstep(-0.02, 0.02, rd.y);
    OVERM(leak, band * deck * 0.88, vec2(0.0));
  }

  // \u2500\u2500 Rain shafts (praecipitatio, and virga where it never lands) \u2500\u2500
  // A grey curtain hanging from a distant cloud base toward the ground: the
  // one sign that says it is raining over there. They hang in the band
  // between the horizon and the base, under whichever of two things is
  // raining \u2014 a cumulonimbus tower, or a cell of heavier rain in the
  // nimbostratus deck. A thunderstorm's tower rains whether or not it is
  // raining here, so thunder alone is enough to give it shafts.
  //
  // Laid after the light leaking in under the base, not before it: a
  // curtain stands in front of that bright distance and darkens it, and
  // under it the leak's band washed the shafts out to nothing. Before the
  // scud, though, which races by far nearer than any of this
  float shaftRain = max(u_rain, step(0.001, u_thunder) * step(0.05, u_low.w) * 0.5);
  // the tower's scale, as there: a nearer storm's base stands higher, and
  // its curtains hang from it
  float cbSS = cbScale(u_cbFeat.z);
  float shTop = max(0.20, sin(min(0.2025 / cbSS, 1.5)));
  if (shaftRain > 0.01 && stack && rd.y > -0.01 && rd.y < shTop) {
    // tilted with the wind: the air the rain falls through moves slower than
    // the cloud that drops it, so the curtain trails behind its cloud the
    // lower it hangs \u2014 sampled at the azimuth the rain left the base from
    float lean = 0.10 + 0.40 * u_wind;
    float azw = az + u_windOff * 0.15;
    // the tower's own thrust, read off the same field the cumulonimbus is cut
    // from (see that block), so the curtain hangs only where a tower stands.
    // Unrelated noise here would rain out of an empty sky. (Read as the
    // tower reads it, through vnoiseHQ: it rides the storm's clock, and the
    // curtain stepped with it, column by column)
    float cbP = 0.0, cbBase = 0.12;
#ifdef FEAT_CB
    if (u_low.w > 0.001) {
      float cbAmtS = max(u_low.w, 0.30) * (1.0 - gloom * 0.6);
      float azT = azw - lean * max(sin(0.1304 / cbSS) - rd.y, 0.0);
      float massS = cbMass(azT);
      float riseS = pow(max(massS - 0.42, 0.0) * 4.6, 1.5) * (1.05 + 1.35 * cbAmtS);
      // only a grown tower rains, and only from its core: the flanks of the
      // footprint, where the mass is thin, stay dry
      cbP = smoothstep(0.60, 1.40, riseS) * smoothstep(0.05, 0.30, u_low.w);
      // a bigger tower's base spreads wider and lower over the ground, so it
      // stands a little higher on screen (the tower's baseY, taken back
      // from the storm's own sky to the real one)
      cbBase = sin(asin(0.12 + 0.06 * smoothstep(0.6, 2.0, riseS)) / cbSS);
    }
#endif
    // the deck: rain falls from all of it, but heavier in cells, and only
    // the cells show as shafts against the lighter rain round them. The more
    // it rains the more of the deck is a cell
    float dkP = 0.0;
    if (u_mid.z > 0.02 && u_rain > 0.01) {
      float azD = azw - lean * max(0.18 - rd.y, 0.0);
      float cell = fbm2(vec2(sin(azD), cos(azD)) * 1.45 + vec2(13.0, u_evo * 0.05));
      float cut = 0.62 - 0.20 * u_rain;
      dkP = smoothstep(cut, cut + 0.18, cell) * smoothstep(0.05, 0.5, u_mid.z)
          * smoothstep(0.01, 0.30, u_rain);
    }
    float pres = max(cbP, dkP);
    if (pres > 0.002) {
      // where the curtain starts: just under the base it hangs from (the
      // deck's base is where the plane layers fade into the horizon)
      float base = (cbP * cbBase + dkP * 0.18) / (cbP + dkP);
      float t = rd.y / base;   // 0 at the horizon, 1 at the base
      // the grain, sheared by the same lean as the presence above
      float aS = azw - lean * max(base - rd.y, 0.0);
      vec2 gr = shaftGrain(aS, rd.y);
      float sheet = smoothstep(0.20, 0.80, gr.x);
      // how far down the rain gets before it evaporates. Heavy rain reaches
      // the ground; a light shower is virga, gone by mid-height. Not at one
      // height across the curtain, either \u2014 each sheet runs out at its own
      float reach = mix(0.45, 1.25, smoothstep(0.10, 0.65, shaftRain));
      reach *= 0.70 + 0.35 * sheet + 0.20 * gr.y;
      float fall = smoothstep(1.0 - reach, 1.0 - reach + 0.50, t);
      // densest just under the base, thinning as it falls; and soft into the
      // base itself, never a hard top edge
      float hang = fall * smoothstep(1.12, 0.70, t) * mix(0.65, 1.0, t);
      // the sheets and streaks modulate the curtain, they are not the
      // curtain: cut to lines it reads as a barcode
      float a = pres * hang * (0.50 + 0.50 * sheet) * (0.70 + 0.30 * smoothstep(0.25, 0.75, gr.y));
      // below the horizon is the ground; let the curtain meet it, not cross it
      a *= smoothstep(-0.01, 0.006, rd.y);
      // the air in front of a shaft kilometres off washes it toward the
      // horizon, as it does the tower's foot \u2014 but a heavy curtain still
      // shows down to the ground
      float air = 1.0 - exp(-(0.35 + 0.40 * u_haze) * 0.05 * mix(1.0, pow(cbSS, 0.6), cbP / (cbP + dkP)) / max(rd.y, 0.02));
      a *= 1.0 - air * 0.55;
      a *= 0.70 + 0.30 * smoothstep(0.05, 0.6, shaftRain);
      if (a > 0.002) {
        // a curtain of drops is lit like a thin cloud: mostly by the sky, so
        // the cloud palette's shade \u2014 greyer than the shade, though, since
        // what is above falling rain is the cloud, not blue sky. Left blue,
        // a typhoon's curtains came out a steel blue on a grey horizon
        vec3 ambient, glow, sunL, shade, moon, leaden;
        float diffuse;
        cloudLight(dayF, nightM, sunsetF, cloudSun, 0.0, ambient, glow, sunL, shade, moon, leaden, diffuse);
        vec3 col = mix(shade, ambient + glow, 0.15);
        col = mix(col, vec3(dot(col, vec3(0.30, 0.59, 0.11))), 0.40);
        // and from the side by a sun that is not behind the deck: drops
        // scatter forward, so the curtain is brightest toward the sun, but a
        // low sun across it still lights it \u2014 the orange curtains of an
        // evening shower. Toward the sunlit color, not added over the shade:
        // a lit curtain is the light it scatters, and the blue of the shade
        // under it turns an orange curtain a muddy pink
        vec2 hs = normalize(sunDir.xz + vec2(1e-5)), hr = normalize(rd.xz + vec2(1e-5));
        float fwd = 0.5 + 0.5 * dot(hs, hr);
        float side = (1.0 - diffuse) * (0.40 + 0.60 * fwd * fwd) * (0.80 + 0.40 * gr.y);
        col = mix(col, sunL * 1.15 + ambient * 0.10, clamp(side * 1.05, 0.0, 1.0));
        col = mix(col, leaden, gloom * 0.80 * (1.0 - side * 0.6));
        // and a lit curtain shows more than a shaded one: the drops scatter
        // the sun toward us against the shadow of the storm behind them
        a *= 1.0 + 0.60 * side * sunsetF;
        col += moon * 0.2;
        col += flash * vec3(0.75, 0.80, 1.0) * 0.40;
        OVERM(col, clamp(a, 0.0, 1.0), MV_AZ(0.15));
      }
    }
  }

  // \u2500\u2500 Pannus (ragged scud beneath rain clouds) \u2500\u2500
  // Dark fragments racing fast beneath the cloud base. Layering dark shapes
  // over the bright leaking horizon reads as "there's another layer beneath
  // the thick deck", adding depth.
  // Near the horizon the cloud plane's projection diverges and high
  // frequency breaks down, so squeeze this into a band and stretch the
  // threshold's ramp wide to dissolve it into an outline-less haze instead.
  float fband = smoothstep(0.015, 0.075, rd.y) * smoothstep(0.42, 0.10, rd.y);
  if (u_mid.z > 0.02 && fband > 0.001 && stack) {
    vec2 fuv = planeUV(rd, rdY, ALT_LOW * 0.42, u_windOff * 2.4) + 77.0;
    float pedge = 0.90 - u_mid.z * 0.22;
    vec3 fr = cloudField(fuv, churn + 0.45, ldir, pedge, ramp * 2.2, pedge - 0.01);
    vec3 fcol = mix(vec3(0.030, 0.033, 0.040), vec3(0.26, 0.27, 0.29), dayF);
    OVERM(fcol, fr.x * u_mid.z * fband * 0.80, MV_PLANE(ALT_LOW * 0.42, 2.4));
  }
`;var rainbow_default="  // \u2500\u2500 Rainbow \u2500\u2500\n  // Sunlight sent back by the raindrops: a ring 42\xB0 from the point opposite\n  // the sun, red on the outside, and a fainter second ring outside it with\n  // the colors reversed; between the two the air sends back less and the\n  // sky is a shade darker \u2014 Alexander's band. Needs the rain and the sun at\n  // once, so a downpour under a full deck shows none; a shower with the sun\n  // out behind the camera is the sky it was made for. Drawn after the\n  // clouds: the rain falls beneath them\n  if (u_bow > 0.01 && sunVis > 0.0) {\n    float ang = acos(clamp(-dot(rd, sunDir), -1.0, 1.0));\n    // a light shower is bow enough; what the gloom took from the sun's disc\n    // it takes from the bow only in part \u2014 a bow stands against dark rain\n    float amt = smoothstep(0.03, 0.25, u_bow) * sqrt(sunVis) * smoothstep(-0.02, 0.06, rd.y);\n    float deg = ang * 57.2958;\n    if (deg > 25.0 && deg < 64.0) {\n      // A bow is only where there are drops in the sunlight, and a shower is\n      // never an even curtain: it comes and goes along the arc, and is most\n      // often strongest low down, in front of the rain, fading as the arc\n      // climbs into the drier air above\n      float along = fbm2(rd.xz * 2.2 + vec2(rd.y * 3.1, 7.3) + u_evo * 0.04);\n      amt *= smoothstep(0.25, 0.65, along) * mix(1.0, 0.35, smoothstep(0.05, 0.65, rd.y));\n      vec3 bows = bowLight(deg);\n      // the colors are light added to the sky, and never pure: the drops\n      // span sizes, and the sun is half a degree across\n      float lum = dot(bows, vec3(0.2126, 0.7152, 0.0722));\n      bows = mix(vec3(lum), bows, 0.72);\n      float dark = smoothstep(0.73, 0.76, ang) * smoothstep(0.90, 0.87, ang);\n      sky *= 1.0 - dark * amt * 0.12;\n      // already linear: the colors are mixed as light, not as paint\n      sky += bows * amt * 0.8;\n      // how far the light strays from white is what needs the wide gamut\n      float chroma = max(bows.r, max(bows.g, bows.b)) - min(bows.r, min(bows.g, bows.b));\n      wide = max(wide, min(chroma * 3.0, 1.0) * amt * 0.6);\n    }\n  }\n";var rays_default="  // \u2500\u2500 Crepuscular rays \u2500\u2500\n  // Sunlight through the gaps in a cloud deck lights the air it crosses, and\n  // the lit air between the shadows reads as shafts fanning out from the\n  // sun. The cloud stack's alpha is the deck's transmittance, pixel by pixel,\n  // so a march along the line toward the sun's place on screen, summing what\n  // gets through, is how much sunlit air stands between this pixel and the\n  // sun \u2014 the shadow-volume integral in screen space. Only here, in the\n  // composite, where that stack exists to be read; jittered per pixel so the\n  // march's steps do not band\n  if (u_cloudMode > 1.5 && u_rays > 0.001 && sunVis > 0.0) {\n    vec3 proj = projectDir(sunDir, u_cam.x, u_cam.y, u_cam.z, aspect);\n    float near = proj.z > 0.0 ? smoothstep(2.4, 1.2, max(abs(proj.x), abs(proj.y))) : 0.0;\n    if (near > 0.0) {\n      vec2 sunPos = proj.xy * 0.5 + 0.5;\n      vec2 dp = sunPos - p;\n      const int N = 24;\n      float jitter = fract(52.9829189 * fract(0.06711056 * gl_FragCoord.x + 0.00583715 * gl_FragCoord.y));\n      float lit = 0.0, wsum = 0.0;\n      for (int i = 0; i < N; i++) {\n        float f = (float(i) + jitter) / float(N);\n        vec2 q = clamp(p + dp * f, 0.0, 1.0);\n        float wgt = 1.0 - f * 0.5;\n        lit += CLOUD_FETCH(q).a * wgt;\n        wsum += wgt;\n      }\n      // squared: a line half in cloud is a shadow, not half a shaft\n      float shaft = lit / wsum;\n      shaft *= shaft;\n      // the shafts show against the sky near the sun, and most when the sun\n      // is low and the air it crosses is long\n      float glow = exp(-sunAng * 1.5) * near * sunVis * u_rays\n                 * (0.35 + 0.65 * smoothstep(0.6, 0.05, sunDir.y));\n      vec3 shaftCol = L(mix(vec3(1.0, 0.95, 0.85), vec3(1.05, 0.62, 0.35), sunsetF));\n      disp = encodeSrgb(L(disp) + shaftCol * shaft * glow * 1.2);\n    }\n  }\n";var setup_default=`void main() {
  // Normally the viewport is the whole canvas and these reduce to the obvious.
  // The light probe draws the same frame into a far smaller viewport \u2014 and
  // cube faces beside it \u2014 so the picture's shape has to come from u_aspect,
  // not from how many pixels happen to be drawing it.
  vec2 p = (gl_FragCoord.xy - u_frame.xy) / u_frame.zw;   // 0..1 (y is up)
  float aspect = u_aspect;

  // \u2500\u2500 View ray \u2500\u2500
  vec3 rd = viewRay(p * 2.0 - 1.0, u_cam.x, u_cam.y, u_cam.z, aspect);
  float el = asin(clamp(rd.y, -1.0, 1.0));
  float h = clamp(el / (PI * 0.5), 0.0, 1.0);   // horizon=0, zenith=1

  // \u2500\u2500 Sun and day/night \u2500\u2500
  vec3 sunDir = dirFromAngles(u_sun.x, u_sun.y);
  float sunEl = sunDir.y;                      // sine of elevation, -1..1
  // Daylight falls away slowly through twilight: at sunset it is still
  // three fifths of noon, a fifth at civil dusk, gone by nautical. It used
  // to be a quarter by sunset \u2014 a sunset sky that was already dim, under a
  // wash of one warm color. Photographs expose for the sky, and that is
  // the look this draws
  float dayF = smoothstep(-0.17, 0.14, sunEl);
  float nightF = 1.0 - dayF;
  // the deep night the stars and the rest of the night sky's light keep to:
  // in after civil dusk, full by nautical \u2014 not the twilight nightF still
  // carries, which would put stars on a sunset
  float starF = 1.0 - smoothstep(-0.22, -0.08, sunEl);
  float sunsetF = smoothstep(0.35, 0.02, abs(sunEl));

  // \u2500\u2500 Severity of the weather (rebuilt from rain/snow/wind instead of the old "storm") \u2500\u2500
  float gloom = clamp(max(u_rain, max(u_snow * 0.5, u_wind * 0.7)), 0.0, 1.0);
  float churn = clamp(u_wind * 0.9 + u_rain * 0.3, 0.0, 1.0);

  // How much this pixel should reach past sRGB, accumulated by the sections
  // below (magic hour, stars, moon, sun, lightning) and spent at the very end.
  // Only saturated light sources claim it \u2014 the clouds deliberately don't, since
  // their sunlit edges are small and high-frequency and widening them would
  // harden the outline.
  //
  // Invariant: a claim is the *fraction of the pixel that source contributes* \u2014
  // the same weight it composites with, bleed factors included. Claim more and
  // you widen whatever lies underneath: exp(-sunAng * 4.0) alone still reads 0.1
  // a third of a radian out, which drags a whole quadrant of plain blue sky with
  // the sun.
  float wide = 0.0;
`;var stack_default="  // \u2500\u2500 Applying the stack (the split variant) \u2500\u2500\n  if (u_cloudMode > 1.5) {\n    // Composite: the stack was drawn at its own resolution in mode 1. The 22\xB0\n    // halo goes beneath all of it here rather than between the cirrostratus\n    // and the layers above \u2014 the one place the split departs from one pass\n    vec3 halo = iceHalo(rd, el, sunDir, sunAng, sunVis, moonDir, moonAng, moonVis, nightF);\n    if (halo.r + halo.g + halo.b > 0.0) disp = encodeSrgb(L(disp) + halo);\n    // sampled where this pixel's ray was cast \u2014 after any lens droplet bent\n    // it \u2014 since mode 1 drew the stack for the undistorted rays over the same\n    // 0..1 frame\n    vec4 ct = CLOUD_FETCH(p);\n    cC = ct.rgb;\n    cT = ct.a;\n  } else if (u_cloudMode > 0.5) {\n    fragColor = vec4(cC, cT);\n    return;\n  }\n  disp = disp * cT + cC;\n  starKeepA *= cT;\n  // The stack here is all its layers as one, and the ice that makes the parhelion is\n  // in it: laid under, as the halo is, the parhelion would go dim just where its\n  // cloud is thick. So it goes over, through what lies in front of it, which is\n  // what the stack lets through less what the ice takes\n  if (u_cloudMode > 1.5) {\n    float parheliaT;\n    vec4 parhelion = parhelia(rd, el, rdY, horizonFade, sunDir, sunVis, cloudSun, gloom, parheliaT);\n    if (parhelion.a > 0.0) {\n      disp = encodeSrgb(mix(L(disp), parhelion.rgb, parhelion.a * min(cT / max(parheliaT, 0.01), 1.0)));\n    }\n  }\n";var stars_default="  // \u2500\u2500 Stars (night, low cloud. Determined by direction, so they stay pinned to the celestial sphere as the view swings) \u2500\u2500\n  // gate: where it is zero (all day, and under heavy cloud or gloom at night) the stars add nothing and are skipped. It is uniform across the frame.\n  float starGate = starF * clamp(1.0 - u_cover * 1.4, 0.0, 1.0) * (1.0 - gloom);\n  // what of a star's light this pixel lets through, for the crisp star pass (stars.ts) to multiply by: written to the alpha, thinned below by the clouds and the haze\n  float starKeepA = 0.0;\n  if (starGate > 0.0 && skyLight) {\n    starKeepA = starKeep(h, starGate, u_sky.x);\n    float starWide;\n    float mwGate;\n    sky += starLight(rd, vec3(0.0), h, starGate, u_sky.x, u_sky.y, u_time, PX_ANGLE(rd), false, starWide, mwGate);\n    wide = max(wide, starWide);\n\n    // \u2500\u2500 Aurora \u2500\u2500\n    // Light in the upper air, so it shares the stars' night and cloud \u2014 and\n    // is drawn after them: the curtains hang in front of the star field\n    if (u_aurora > 0.001) {\n      vec3 au = aurora(rd, u_aurora) * mwGate * AURORA_LUM;\n      sky += au;\n      // its green and its red are both well outside sRGB\n      wide = max(wide, min(max(max(au.r, au.g), au.b), 1.0) * 0.8);\n    }\n  }\n";var sun_default="  // \u2500\u2500 Sun (an overexposed blowout. The core saturates flat, the edge falls off steeply) \u2500\u2500\n  float sunVis = smoothstep(-0.06, 0.06, sunEl)\n               * clamp(1.0 - u_cover * 0.75 - gloom * 0.95, 0.0, 1.0);\n  float sunAng = acos(clamp(dot(rd, sunDir), -1.0, 1.0));\n  if (sunVis > 0.0) {\n    vec3 sunCol = L(mix(vec3(1.0, 0.98, 0.92), vec3(1.05, 0.6, 0.3), sunsetF));\n    // gain the core and clamp \u2192 produces a flat, saturated white patch at the\n    // center. Its falloff (900 by default) sets how wide it is drawn\n    float core = clamp(exp(-sunAng * sunAng * u_sunLook.x) * 2.2, 0.0, 1.0);\n    // At the horizon the disc itself is dimmed and reddened by the air it\n    // comes through \u2014 an orange you can look at, not a white you cannot.\n    // The blowout is kept for a sun with any height\n    float low = smoothstep(0.14, -0.02, sunEl);\n    vec3 disc = mix(vec3(SUN_LUM), L(vec3(1.0, 0.42, 0.16)) * SUN_LUM * 0.12, low);\n    sky = mix(sky, disc, core * sunVis);\n    // keep the surrounding bleed subtle (a scattering halo), as strong as the glare asks\n    float halo = exp(-sunAng * 4.0) * u_sunLook.z;\n    sky += sunCol * halo * 0.22 * sunVis * HALO_LUM;\n    // no sunsetF gate: at midday sunCol is near-white and the widening is\n    // self-cancelling, so this only bites once the halo has turned orange.\n    // halo carries the same 0.22 as its bleed \u2014 see the invariant above\n    wide = max(wide, max(core, halo * 0.22) * sunVis * 0.6);\n  }\n\n  // night city lights (a warm glow along the horizon \u2014 a Tokyo-like sky)\n  // 0.4 at Bortle 6, which is what this has always drawn; nothing at Bortle 1\n  sky += L(vec3(0.26, 0.16, 0.09)) * exp(-h * 8.0) * starF\n       * (0.4 * (u_sky.x - 1.0) / 5.0) * (1.0 - gloom * 0.6);\n\n  // airglow: at a truly dark site the horizon carries a faint green-grey rim of\n  // atmospheric chemiluminescence instead of city light. A thin rim \u2014 a fat\n  // scale height reads as haze and swallows the lowest stars. Shares the second\n  // star layer's gate, so it is exactly absent at Bortle 6 and up.\n  float agDeep = clamp((6.0 - u_sky.x) / 5.0, 0.0, 1.0);\n  if (agDeep * starF > 0.0 && skyLight) {\n    // rippled around the compass \u2014 real airglow hangs in uneven waves, and a\n    // uniform rim reads as a printed strip. Seeded off the horizontal ray\n    // components, so it is seamless in azimuth and pinned as the view swings\n    float agN = fbm2(vec2(rd.x, rd.z) * 2.5 + 31.0);\n    sky += L(vec3(0.30, 0.52, 0.38)) * exp(-h * (9.0 + 7.0 * agN)) * starF\n         * (0.07 * (0.55 + 0.90 * agN) * agDeep)\n         * clamp(1.0 - u_cover * 1.2, 0.0, 1.0) * (1.0 - gloom);\n\n    // \u2500\u2500 Zodiacal light \u2500\u2500\n    // Sunlight off the dust that lies in the plane of the planets: at a dark\n    // site, once twilight has gone, a faint cone leans up from where the sun\n    // went down (and, before dawn, from where it will rise), along the\n    // ecliptic. The ecliptic is taken as the sun's own path across the sky \u2014\n    // its daily arc about the pole \u2014 which is what sets the cone's lean.\n    // Gone again once the sun is far enough down that the dust near it has set\n    float zl = smoothstep(-0.16, -0.28, sunEl) * smoothstep(-0.60, -0.40, sunEl);\n    if (zl > 0.0) {\n      const vec3 POLE = vec3(0.0, 0.695, 0.719);     // a mid-northern latitude's celestial pole\n      vec3 along = normalize(cross(sunDir, POLE) + vec3(1e-6));\n      if (along.y < 0.0) along = -along;              // the branch that rises\n      vec3 off = normalize(cross(sunDir, along));\n      float u = atan(dot(rd, along), dot(rd, sunDir));   // up the ecliptic from the sun\n      float v = dot(rd, off);                            // off the plane\n      float halfW = 0.40 * (1.0 - clamp(u, 0.0, 1.4) / 1.8);\n      float cone = exp(-max(u, 0.0) * 1.4) * exp(-v * v / (halfW * halfW)) * smoothstep(0.0, 0.15, u);\n      sky += L(vec3(0.72, 0.75, 0.86)) * cone * 0.075 * zl * agDeep * starF\n           * smoothstep(0.0, 0.03, h) * clamp(1.0 - u_cover * 1.2, 0.0, 1.0) * (1.0 - gloom);\n    }\n  }\n";var velum_default=`    // \u2500\u2500 Veil cloud (velum) \u2500\u2500
    // A thin, flat cap draped like white cloth over the tower's head.
    //
    // Building this from an elevation band like "|rd.y - constant| < width"
    // makes it structurally a line no matter how frayed the edge gets \u2014 it
    // can never have thickness or skin. Use the same sphere field as the
    // tower, but heavily flattened vertically per cylindrical coordinate.
    // Round lobes stretch horizontally and overlap into a "flat mass",
    // giving it thickness variation and skin naturally.
    // (and only where the mass stands past the spread's cut below: anywhere
    // else it spreads nothing, and the veil's height need not be read)
    if (u_cbFeat.y > 0.001 && massE > 0.50) {
      // veil forms as a horizontal sheet at a stable layer, so its height
      // stays roughly constant regardless of azimuth. Scaling it with tower
      // height turns the veil into a zigzag tracing the ridgeline.
      // **what ties it to the tower is presence, not height** \u2014 only show it
      // around a tower that actually reaches that high
      float velumY = cbShape(0.30 + 0.18 * cbAmt, ceilN) + (fbm4(dirc * (2.2 * cbS) + 29.0) - 0.47) * 0.05;
      // the reach gate must stay strict: relaxed, the veil stretches into
      // long horizontal streaks across azimuths that hold no real tower
      float reach = smoothstep(velumY * 0.85, velumY * 1.25, towerTop);
      float spread = clamp(max(massE - 0.50, 0.0) * 6.0, 0.0, 1.0) * reach;
      if (spread > 0.02) {
        float dY = ty - velumY;
        // cylindrical coordinates flattened vertically by 26\xD7. This multiplier decides how thin the cap is
        vec2 vcyl = dirc * (2.4 * cbS) + vec2(0.0, dY * 26.0);
        float vb = blobs(vcyl * 0.9 + 61.0, 0.86);
        // the sphere field gives thickness variation; a vertical falloff keeps it from spilling outside the cap
        float vfield = (vb - 0.58) * 1.4 + (spread - 0.42) * 1.7 - abs(dY) * 21.0;
        // a thin veil, so the edge dissolves broadly into the sky
        // (a cap over a rising head: a dying tower loses it)
        // And it thins away with the spread itself, to nothing at the gate
        // above. The spread only lowers the field, and the blobs it lowers
        // overlap \u2014 up to twice the height of one where two meet \u2014 so a
        // big one still came through at the smallest spread the gate let
        // past, as solid as any: over a tower whose head stops short of
        // the veil's height (reach a few hundredths), a sliver of cap a few
        // degrees wide, cut off down its sides by the gate's own azimuths
        // and along its top and bottom by the cap's falloff \u2014 a grey-white
        // box hung in open sky beside the tower, or over the cumulus in
        // front of it. Faded in over the first third of the spread, the
        // azimuths where a head barely reaches the layer leave at most a
        // faint wisp, and a full cap's ends taper rather than stop. (A
        // straight ramp, last in the product: a smoothstep, or the ramp
        // anywhere earlier, compiled the storm's frames 2\u20135% slower)
        float v = smoothstep(-0.16, 0.40, vfield) * u_cbFeat.y * (1.0 - decay) * stand
                * clamp((spread - 0.02) * 3.6, 0.0, 1.0);
        if (v > 0.001) {
          // lean the same slightly-blue white as the tower's daytime hi \u2014
          // a neutral-warm white here reads as cream against the other layers
          vec3 vcol = mix(vec3(0.11, 0.12, 0.15), vec3(0.935, 0.950, 0.970), dayF);
          vcol = mix(vcol, vcol * vec3(1.10, 0.88, 0.72), sunsetF * 0.8);
          vcol = mix(vcol, vec3(0.21, 0.22, 0.25) * (0.25 + 0.75 * dayF), gloom * 0.85);
          // the underside sinks into shadow, the top face catches the sun
          vcol *= mix(0.80, 1.05, smoothstep(-0.030, 0.024, dY));
          // skin. Multiplicative so it adds texture without changing overall brightness
          float vFray = vnoise(vcyl * 4.2 + 3.0) * 0.6 + vnoise(vcyl * 9.5 + 11.0) * 0.4 - 0.5;
          vcol *= 1.0 + vFray * 0.22;
          // against the sun the cap does what the tower's rim does: where it
          // hangs in open sky, thin, it glows with the light coming through
          // it; where it lies across the tower, in the tower's shadow, it is
          // as dark as the mass behind it. (As far round as the plate's,
          // backI: lit as if the sun were behind the eye, a cap laid over a
          // tower gone dark round to the side of a low sun was a pale band
          // drawn across it)
          if (backI > 0.0) {
            vec3 ambient, glow, sunL, shade, moon, leaden;
            float diffuse;
            cloudLight(dayF, nightM, sunsetF, cloudSun, 0.3, ambient, glow, sunL, shade, moon, leaden, diffuse);
            vec3 vdark = shade * 0.75 * mix(1.0, 0.82, dayF);
            vec3 vback = mix(rimC * mix(1.25, 0.80, side), vdark, max(cbMask, smoothstep(0.20, 0.70, v)));
            vcol = mix(vcol, vback * (1.0 + vFray * 0.22), backI);
          }
#ifdef FEAT_CBVOL
          // Across the volumetric tower the cap is a sheet the turrets have
          // risen through, wrapped round them: what of it lies in front of
          // a turret lies against its face, a few hundred metres of cloud
          // on kilometres, lit as the face is \u2014 by the sun from above when
          // the face is, in its shade when it is not. So there it takes the
          // tower's own light, and shows as the cap only where it stands
          // out past the flanks, a collar in open sky. Its colour above is
          // authored for the 2D tower, a flat white or, against the sun,
          // that tower's shade: laid on the march's turrets \u2014 lit from
          // above under a high sun however far round it stands, and taking
          // a low sun's rose \u2014 it was a grey band (green at dusk) across
          // white or pink turrets half way up, drawn out in streaks by its
          // skin, and its top edge cut each one flat. (A little of its own
          // is kept, the collar's smoothness over the florets)
          vcol = mix(vcol, cbCol, cbMask * 0.85);
#endif
          OVERM(vcol, v * 0.70 * horizonFade, MV_AZ(0.15));
        }
      }
    }
  }
#endif
`;var volume_default=`    // \u2500\u2500 The volumetric tower \u2500\u2500
    // (RendererOptions.cumulonimbus; the body is laid out by vnoise3 and
    // on.) The same gate as the 2D tower's: nothing stands under the base,
    // where no turret rises over it, or well over the turrets and the skirt
    if (!over && (headY > baseY || skTop > baseY + 0.004) && ty > baseY - 0.03) {
      float near = smoothstep(0.02, 0.24, headY);
      float skP = smoothstep(0.025, 0.06, skStood);
      // the tower's life, read at its core as the 2D field reads it
      float envL = headY + 0.6 * headY * headY - hgt;
      if (mass > 0.40 && envL > -0.15) {
        float gain0 = 1.05 + 1.35 * cbAmt;
        float massP = cbProfile(azw, 0.0).y;
        float riseN = pow(max(mass - 0.42, 0.0) * 4.6, 1.5) * gain0;
        float riseP = pow(max(massP - 0.42, 0.0) * 4.6, 1.5) * gain0;
        float here = smoothstep(0.40, 0.46, mass) * smoothstep(-0.15, -0.10, envL);
        float rel = (riseN - riseP) / max(max(riseN, riseP), 0.8);
        decay = smoothstep(0.30, 0.65, -rel) * here;
        growth = smoothstep(0.08, 0.35, rel) * here;
      }
      // (a dying tower's lobes slump: shallower, all of them)
      float lobe = max(near, skP) * (1.0 - 0.45 * decay);
      float shoot = 0.06 * smoothstep(0.60, 0.70, mass) * smoothstep(0.0, 0.15, headY - anvilTop)
                  * smoothstep(0.3, 0.7, cbAmt);

      // \u2500\u2500 The turrets, in depth \u2500\u2500
      // The tower's row and the skirt's, the four turrets nearest this
      // pixel in each: each as the 2D skyline takes it \u2014 eased
      // into a dome over the tropopause, carried up into the anvil's root
      // where it feeds one, sunk with the storm as it runs out \u2014 standing at
      // a depth of its own, the skirt's a little nearer the eye. Where the
      // ray can meet any of them is known from these alone: no nearer than
      // the nearest one's front and the most the lobes can swell it (A),
      // nor further than the furthest one's back, and not at all if no
      // turret comes within that of this pixel (fUp, which is also what the
      // glow round a backlit rim reads, with no march).
      //
      // Four, not five: a turret is at most a cell and a third across at its
      // flared foot, and the lobes reach some two fifths of a cell past it,
      // so one whose cell is centred two cells off \u2014 the fifth nearest is
      // never nearer than that, less its jitter \u2014 cannot meet the ray. Five
      // to a row read the same picture and held a fifth more of the state
      // every read of the body works from, live the whole way through the
      // tower: the shader ran a tenth slower for it
      float fp = PX_ANGLE(rd) * cbS;
      cbLobeSetup(fp, lobe);
      g_cbQ = vec4(baseY, fp, lobe, ty);
      float A = cbLobeRest(0.0);
      float nT = TOWER_TURRETS * cbS, nS = SKIRT_TURRETS * cbS;
      float aT = mod(azT, 6.2831853) / 6.2831853;
      // (cTw: in the split variant OVER composites into the cloud stack's
      // own cT, and a local of that name here took the tower's cover off what
      // the stack lets through \u2014 the sky came through the tower whole, and
      // the tower was laid over it as light, near white)
      float cTw = aT * nT, cS = aT * nS;
      float cellT = 6.2831853 / TOWER_TURRETS * cosEl;
      float cellS = 6.2831853 / SKIRT_TURRETS * cosEl;
      float hb = min(topV * 0.5, mix(baseY, topV * 0.5, stand));
      float hs = baseY + skirt * skGain * 0.3 * stand;
      float bodyD = hb - ty;
      vec2 sw = cbSway(ty, 0.0);
      // (where the ray can meet a turret, from its own round section: the
      // stretch of depth over which the ray passes within the turret's radius
      // and the most the lobes can swell it, rather than the turret's whole
      // depth \u2014 a ray grazing a turret's side crosses only a sliver of it, and
      // marched in from its whole front it stepped all the way along the
      // flank in the small steps a grazing ray takes)
      float reach = 0.6 * A + 0.0125;
      // (the broad body's front, and the lobes' reach on before it: the body is
      // read as a distance along its own slope, which through its depth is
      // steep, so the reach is laid on in depth, not in its height \u2014 taken
      // in height, a ray started inside the body all along the foot of the
      // tower, and lit there what it found, one flat grey band)
      float fUp = bodyD, zLo = bodyD > -reach ? -sqrt(max(bodyD, 0.0) / CBV_BODYZ) - reach : 0.0, zHi = -zLo;
      // (and which way the surface the ray meets turns, across and up: each
      // turret's front face turns as far from the eye as the ray passes off
      // its axis, over its radius \u2014 and the broad body's up, less down its
      // front \u2014 weighed by how near the ray comes to each, so the turn
      // passes smoothly from one to the next where they meet. What the
      // lobes are read along: see g_cbU)
      float wU = exp(min(bodyD, 0.30) * 66.7), wSum = wU;
      vec2 uS = vec2(0.0, inversesqrt(1.0 + 80.0 * max(bodyD, 0.0))) * wU;
      // (and the glow round a backlit rim its own reading of the same: see
      // aura, below)
      float fA = bodyD;
      float wT = fract(cTw - 0.5), wS = fract(cS - 0.5);
      for (int j = 0; j < 4; j++) {
        vec4 t = cbTurret(floor(cTw - 0.5) + float(j - 1), cTw, nT, 1.0, cellT);
        float yk = t.y;
        float hv = clamp(0.5 + 0.5 * (capV - yk) / 0.10, 0.0, 1.0);
        yk = mix(capV, yk, hv) - 0.05 * hv * (1.0 - hv);
        yk = mix(yk, max(yk, anvilTop), feed * smoothstep(anvilTop - 0.20, anvilTop - 0.08, yk));
        yk = min(yk, mix(baseY, yk, stand));
        vec4 T = vec4(t.x, yk - max(CBV_DOME * yk, t.z / CBV_HEAD), (t.w - 0.5) * CBV_ZT, t.z);
        float dx = sw.x - T.x, dy = max(ty - T.y, 0.0) * cbHead(T, 0.0), d2 = dx * dx + dy * dy;
        vec3 R = vec3(d2, T.w * (1.0 + CBV_FLARE * cbFlare(T.y - ty)), cbLean(ty, T, 0.0) - sw.y);
        if (j == 0) { g_cbT0 = T; g_cbR0 = R; } else if (j == 1) { g_cbT1 = T; g_cbR1 = R; }
        else if (j == 2) { g_cbT2 = T; g_cbR2 = R; } else { g_cbT3 = T; g_cbR3 = R; }
        fUp = max(fUp, R.y - sqrt(d2));
        fA = max(fA, R.y - sqrt(d2) - 0.30 * (j == 0 ? wT : j == 3 ? 1.0 - wT : 0.0));
        float re = R.y + reach;
        if (re * re > d2) { float h = sqrt(re * re - d2); zLo = min(zLo, R.z - h); zHi = max(zHi, R.z + h); }
        wU = exp(min(R.y - sqrt(d2), 0.30) * 66.7);
        vec2 uT = vec2(dx, dy) / R.y;
        uS += uT / max(length(uT), 1.0) * wU; wSum += wU;
      }
      // (the skirt's turrets only where they can reach: nothing of a turret
      // stands higher than its own top, skMax at most, and over it the field
      // falls away at least as fast as the height climbs \u2014 and the light's
      // taps all climb from here toward a sun over the horizon. Higher up the
      // tower they stand nowhere, and are not looked up \u2014 with room to spare:
      // the bare body under a lobe can sit a few hundredths inside the
      // surface, and a turret melted into it from just under that reach
      // still moved it, a line ruled across the tower where they dropped out)
      g_cbS0 = g_cbS1 = g_cbS2 = g_cbS3 = vec4(0.0, -10.0, 0.0, 0.001);
      g_cbK0 = g_cbK1 = g_cbK2 = g_cbK3 = vec3(1.0, -1.0, 0.0);
      g_cbSkY = ty < skMax + reach + 0.08 ? skMax + reach + 0.08 : -10.0;
      if (g_cbSkY > 0.0) for (int j = 0; j < 4; j++) {
        vec4 t = cbTurret(floor(cS - 0.5) + float(j - 1), cS, nS, 2.0, cellS);
        float yk = baseY + t.y * stand;
        vec4 T = vec4(t.x, yk - max(CBV_DOME * (yk - baseY), t.z / CBV_HEAD), -CBV_ZS + (t.w - 0.5) * CBV_ZT, t.z);
        float dx = sw.x - T.x, dy = max(ty - T.y, 0.0) * cbHead(T, baseY), d2 = dx * dx + dy * dy;
        vec3 R = vec3(d2, T.w * (1.0 + CBV_FLARE * cbFlare(T.y - ty)), cbLean(ty, T, baseY) - sw.y);
        if (j == 0) { g_cbS0 = T; g_cbK0 = R; } else if (j == 1) { g_cbS1 = T; g_cbK1 = R; }
        else if (j == 2) { g_cbS2 = T; g_cbK2 = R; } else { g_cbS3 = T; g_cbK3 = R; }
        fUp = max(fUp, R.y - sqrt(d2));
        fA = max(fA, R.y - sqrt(d2) - 0.30 * (j == 0 ? wS : j == 3 ? 1.0 - wS : 0.0)
                     - 0.30 * smoothstep(g_cbSkY - 0.06, g_cbSkY, ty));
        float re = R.y + reach;
        if (re * re > d2) { float h = sqrt(re * re - d2); zLo = min(zLo, R.z - h); zHi = max(zHi, R.z + h); }
        wU = exp(min(R.y - sqrt(d2), 0.30) * 66.7);
        vec2 uT = vec2(dx, dy) / R.y;
        uS += uT / max(length(uT), 1.0) * wU; wSum += wU;
      }
      // (melted together, the turrets stand a little past the tallest one.
      // And the lobes reach A only where every scale of them is at its
      // highest at once, which none is for long: three fifths of it bounds
      // all but the rarest floret, and over a band round the whole tower
      // the march is a good deal shorter for it)
      // (the bare body's own reach, before that: how far inside its outline
      // this pixel is, which the lining and the margins read)
      float bare = fUp;
      fUp = min(fUp + 0.6 * A + 0.0125, ty - baseY);
      g_cbP = vec4(hb, anvilTop + shoot, smoothstep(0.0, 0.5, feed), 1.0 / cellT);
      g_cbBody = hb - ty;
      g_cbN = vec3(dirc.x * cbS, 0.0, dirc.y * cbS);
      g_cbTg = vec3(dirc.y, 0.0, -dirc.x);
      g_cbRad = vec3(dirc.x, 0.0, dirc.y);
      uS /= wSum;
      g_cbU = g_cbTg * uS.x + vec3(0.0, uS.y, 0.0);
      float ceilR = g_cbP.y - ty;
      g_cbY = vec3(ceilR, mix(1.0, smoothstep(0.02, 0.10, ceilR), g_cbP.z), ty - baseY);
      g_cbM = g_cbN + vec3(0.0, ty, 0.0);

      // \u2500\u2500 A mixed edge \u2500\u2500
      // As the 2D tower's (see there): how soft the outline is here, sv, 0
      // crisp to 1 soft \u2014 crisp toward the crown and on a growing tower,
      // soft low down, on the skirt, under the ceiling and on a dying one,
      // and broken up along the outline by a slow noise. It widens the fade
      // at the silhouette (wE, a width in storm units: two or three pixels at
      // its crispest \u2014 any less, and a pixel on the outline flipped on and off
      // as the tower drifted) and lets the sky through the thin of a soft margin.
      // (The noise read through the texture filter: here it only says how
      // wide a fade a few pixels wide is, which its steps cannot move by a
      // fraction of a pixel, and read exactly it was eight fetches a pixel)
      float edgeN = vnoise(cyl * 2.0 + vec2(3.7, 1.3)) * 0.6 + vnoise(cyl * 4.4 + vec2(11.0, 5.0)) * 0.4;
      float upT = smoothstep(0.35, 0.90, (ty - baseY) / max(topV - baseY, 0.02));
      float underC = g_cbP.z * smoothstep(0.10, 0.0, anvilTop - ty);
      float skW = smoothstep(0.0, 0.03, hs - hb + 0.02) * (1.0 - near);
      float sv = clamp(0.30 + 0.35 * (1.0 - upT) + 0.20 * skW + 0.45 * decay - 0.25 * growth
                       + 0.30 * underC + (smoothstep(0.30, 0.70, edgeN) - 0.5) * 1.2, 0.0, 1.0);
      float wE = fp * (2.6 + 4.0 * sv);

      // \u2500\u2500 The florets \u2500\u2500
      // Past the surface's two scales the cauliflower goes on in the light
      // alone, as the 2D tower's does past its finest lobes: its buds
      // (budPack), octave after octave down to a few pixels across \u2014 the
      // same packed florets turning over at a fold a pixel or so wide, read in
      // the same sky (cyl), drifting up as the lobes do. Each tilts the
      // face (lean, along the azimuth and up) and its gaps are recesses
      // (rec), seeing less of the sky and of the light scattered round
      // inside the cloud.
      //
      // And on the outline they stand out against the sky, as the 2D
      // tower's finest lobes fray its silhouette: each bud is a dome as
      // high as half its cell, falling away to its rim as its own squared
      // fall-off (bump: the domes of every octave stacked, in storm units),
      // which the fade at the outline reads as that much more cloud. No
      // steeper than that: where a dome climbed faster than the outline
      // falls away, its top stood out past the outline on its own, a speck
      // of cloud in the sky. Taken from the two scales of surface alone the
      // outline was a smooth, rolling line a lobe or two across, where the
      // 2D tower's is cauliflower down to a few pixels; and taken as more
      // scales of surface, the march could not find their rims to within a
      // pixel, and they sparkled as they drifted. Read in the sky, as the
      // light reads them, they stand still on the screen but for their
      // drift, and the fade a few pixels wide takes them in smoothly. (Less
      // on a soft margin, which has its own thin, ragged edge. And only on
      // the outline against the sky: laid on the edge of a turret in front
      // of another too, it took the light from the face behind to the edge
      // in front over a ragged band where the march's nearest pass came and
      // went, and the seams sparkled)
      float fpc = PX_ANGLE(rd) * length(cyl) / sqrt(max(1.0 - rd.y * rd.y, 1e-4));
      vec2 wfB = cyl - dirc * (u_evo * 0.026);
      // (and under a storm's gloom, which takes all but a sixth of the
      // tower's own light, not at all)
      vec2 lean = vec2(0.0);
      float rec = 0.0, bump = 0.0;
      float budW = lobe * (1.0 - smoothstep(0.5, 0.9, gloom));
      // (how far off the outline the march must look: the fade, and the
      // most the florets can stand out past it \u2014 the octaves' domes of a
      // cell at most fifty pixels high stacked, at their highest at once.
      // They are read only once the march says the ray came that near:
      // read for every ray the march takes, a band a lobe's reach wide
      // round the whole tower read them for nothing)
      float bumpS = 0.55 * fp * (1.0 - 0.6 * sv) * budW;
      float wF = wE + 51.0 * bumpS;

      // \u2500\u2500 Softness \u2500\u2500 (features.softness: 0 the cauliflower, 1 toward
      // cotton candy)
      // A cumulus's surface is not a skin but the last hundred metres or so
      // over which its droplets thin out into the air, and how sharply they
      // thin is the difference between a crisp, freshly risen head and the
      // soft, airy look of an older or more mixed one. Drawn as a surface
      // alone, every lobe was a hard-edged lump lit as a solid: the outline
      // a clean line, every fold a crease, every floret a bump. So the
      // surface is given a shell sW deep (storm units: a sixth of a coarse
      // lobe at the full softness, thinner where the edge is crisp, sv),
      // which the outline fades across \u2014 the sky showing through its thin
      // outer part \u2014 and the light reads it as the fuzzy medium it is: the
      // near taps see the surface through a wider window, so the shadows a
      // lobe casts on the next soften; the face turns with less of the lobes'
      // slope and more of the body's, as the gradient of a blurred density
      // does; the light wraps further round, and more of it reaches the folds
      // after scattering. Lobes stay lobes, only less modelled
      float soft = u_cbFeat.w;
      // (Not under a storm's gloom, though, which hides the shell as it
      // hides the florets: there the leaden mass is soft already, and the
      // shell's wider march cost a dark tower a tenth of its frame for
      // nothing to see)
      float sW = soft * 0.014 * (0.7 + 0.6 * sv) * (1.0 - smoothstep(0.5, 0.9, gloom));
      float wEs = wE + 0.4 * sW;
      // (and the march must look that much further out: the shell, and the
      // most its tufts push it out, below)
      wF += 1.4 * sW;
      //   fib   the shell's tufts (below), 0..1, mean a half
      //   thin  how far out in the shell the ray passes: 0 on the surface or
      //         inside it, 1 at its outer edge
      float fib = 0.5, thin = 0.0;

      float m = 0.0, zL = 0.0, zF = 0.0, cF = 0.0, crack = 0.0;
      if (fUp > -wF) {
        // \u2500\u2500 The march \u2500\u2500
        // In from the near side, a step at a time by about as far as the
        // surface can be (the field is a distance to it, the lobes' slopes
        // aside), the lobes read through the texture filter. The nearest the
        // ray comes to the surface is kept: a ray that grazes the outline
        // without meeting it is the fade at the silhouette
        //
        // ...and so is the nearest it came to a turret in front before it
        // met the one behind (gmax, at zg: the last step it was still
        // closing on the surface before it drew off again). That is the
        // front one's edge, inside the outline, and it wants the same fade
        // the outline has: taken pixel by pixel as met or missed, the edge
        // between a turret and the one behind it stepped a whole pixel at a
        // time as the tower drifted, the whole contrast between a lit face
        // and a shaded one changing at once. So the edge in front fades over
        // the face behind across the few pixels the outline fades over (cF,
        // how much of the edge shows: see the light).
        //
        // The base is no part of where the ray meets the body, only of how
        // much of it shows: flat, ruled across the tower, it is the same
        // height all along the ray, and cut into the field the march read
        // there a ray just under it came within a hair of the surface the
        // whole way through, and crawled the length of the tower in its
        // finest steps
        //
        // Where that nearest pass lies is read off the parabola through the
        // step before, the step itself and the one after, not off the step:
        // a floret's edge is a few steps deep, and the steps fall at depths
        // that slide as the tower does, so the nearest step to the edge came
        // nearer and drew off again from frame to frame and the fade along
        // the edge sparkled
        float z = zLo, zp = z, fpv = -1.0, fmax = -1.0, zmax = z;
        float gmax = -1.0, gdip = 0.0, zg = z, zpp = z - 0.003, fpp = -1.0;
        bool hit = false;
        for (int i = 0; i < 28; i++) {
          if (z > zHi) break;
          float f = cbRayLobes(cbRayBare(z), z);
          if (f > fmax) { fmax = f; zmax = z; }
          if (f > 0.0) { hit = true; break; }
          if (f < fpv && fpv > gmax) {
            gmax = fpv; gdip = f;
            float d1 = max(zp - zpp, 1e-5), d2 = max(z - zp, 1e-5);
            float s1 = (fpv - fpp) / d1, s2 = (f - fpv) / d2;
            float cv = (s2 - s1) / (d1 + d2), sl = (s1 * d2 + s2 * d1) / (d1 + d2);
            zg = clamp(zp - sl / min(2.0 * cv, -1e-5), zp - d1, zp + d2);
          }
          gdip = min(gdip, f);
          zpp = zp; fpp = fpv;
          zp = z; fpv = f;
          // (finely where the ray grazes the surface, so the nearest it comes
          // is read to within a little of a pixel: read coarsely, the fade at
          // the outline stepped as the tower grew, and its pixels popped)
          z += max(-f * 0.6, f > -4.0 * wE ? 0.003 : 0.006 + 0.0006 * float(i));
        }
        // A ray that runs out of steps still short of the far side, well
        // inside the outline, is one threading a fold between two turrets
        // a hair off both: the cloud is there, a little further in. Taken
        // as a miss, the sky showed through the tower in cracks
        if (!hit && z < zHi && bare > 0.02) { hit = true; zp = z; fpv = -0.001; fmax = 0.0; }
        zL = zmax;
        if (hit) {
          // just crossed the skin: find where, between this step and the
          // last, halving three times and reading the crossing off the line
          // between the two ends \u2014 left wherever a step happened to land, the
          // surface sat at a different depth from one pixel to the next and
          // the light on it came out in contour lines
          float za = zp, fa = fpv, zb = z, fb = fmax;
          for (int j = 0; j < 2; j++) {
            float zm = mix(za, zb, clamp(-fa / max(fb - fa, 1e-5), 0.1, 0.9));
            float fm = cbRay(zm);
            if (fm > 0.0) { zb = zm; fb = fm; } else { za = zm; fa = fm; }
          }
          zL = mix(za, zb, clamp(-fa / max(fb - fa, 1e-5), 0.0, 1.0));
          fmax = 0.0;
          // (the edge in front, read exactly as the outline is, and faded
          // over the outline's own few pixels \u2014 not its soft shell's as
          // well: a band that wide round every turret's edge was a band
          // whose own inner and outer edges came and went as the tower
          // drifted, and twinkled down every seam.
          //
          // And only as far as the ray drew off from the edge before it met
          // the face behind (gdip, the least it read between them): where
          // two turrets melt into one another, the ray passes the one in
          // front, dips a hair and climbs straight on into the other \u2014 that
          // is no edge, only a fold, and lit as an edge for as long as the
          // march could tell the dip, it was one up to a point and gone past
          // it, a seam that broke off short and flickered where it ended)
          if (gmax > -wE) {
            float dip = gmax - gdip;
            gmax = cbRay(zg);
            cF = smoothstep(-wE, 0.0, gmax) * smoothstep(0.0, 0.5 * wE, dip);
            zF = zg;
          }
        }
        // (one octave of them at a time, twelve to thirty pixels a cell,
        // handed on to the next octave down across the last seventh of its
        // range as the next takes it up \u2014 the two weights sum to one there,
        // so the dappling neither thins nor pops \u2014 so a near or narrow view
        // gets finer florets, not bigger ones: an octave fixed at the coarse
        // end left a close view of the tower with nothing under twenty
        // pixels. Two at once, from nine pixels to forty, cost a twelfth of
        // the tower's frame for a second layer the eye barely tells from
        // one; three, from five to forty-six, a tenth)
        if (hit || fmax > -wF) {
          // kc: the octave, counted continuously, whose cells are 13 px
          float kc = log(1.0 / (13.0 * 7.6 * fpc)) * 1.3478;
          float kb = max(0.0, ceil(kc - 1.15));
          for (int j = 0; j < 2; j++) {
            float k = kb + float(j);
            float u = kc - k;
            float wB = smoothstep(-0.15, 0.15, u) * (1.0 - smoothstep(0.85, 1.15, u)) * budW;
            if (wB > 0.0) {
              float fq = 7.6 * pow(2.1, k);
              float cellPx = 1.0 / (fpc * fq);
              vec3 bud = budPackQ(wfB * fq + vec2(k * 37.1 + 5.3, 11.3), max(fpc * fq * 1.6, 0.18 * soft), dirc);
              lean += bud.xy * (0.69 * wB);
              rec += bud.z * (0.14 * wB);
              float q = max(1.0 - sqrt(bud.z), 0.0);
              bump += q * q * cellPx * (wB / max(budW, 1e-3));
            }
          }
          // The shell's tufts: two octaves of smooth noise read in the same
          // drifting sky as the florets, four to nineteen pixels a cell and
          // eased across from one octave to the next as the florets' are, so
          // a closer view gets finer tufts, never a pop. Smooth, not ridged:
          // ridged noise drew the fringe as hair, a caterpillar's fur round
          // the tower. Only ever a modulation of how much the shell holds and
          // of the face's brightness, never a surface the march must find \u2014
          // taken as surface, a scale this fine sparkled as it drifted
          float fw = 0.0, fs = 0.0;
          float k0 = max(0.0, ceil(log(1.0 / (40.0 * 7.6 * fpc)) * 1.3478));
          if (soft * budW > 0.0) for (int j = 0; j < 2; j++) {
            float fq = 7.6 * pow(2.1, k0 + 1.0 + float(j));
            float c = 1.0 / (fpc * fq);
            float w = smoothstep(4.3, 9.07, c) * (1.0 - smoothstep(9.07, 19.05, c));
            fs += vnoise(wfB * fq + vec2(23.7 * (k0 + float(j)), 3.1)) * w; fw += w;
          }
          fib = fw > 0.0 ? fs / fw : 0.5;
          // (and the florets turn the face less: their folds are blurred
          // across a tenth of a cell as well, budPackQ's kc, so they stay as
          // a soft dappling rather than a pavement of little domes)
          lean *= 1.0 - 0.6 * soft;
          rec = clamp(rec, 0.0, 1.0);
          bump *= bumpS;
        }
        if (!hit && fmax > -wE - bump - 1.4 * sW) {
          // (a ray that grazed the outline: how near it came, read exactly.
          // Through the filter the nearest pass moved in its steps as the
          // lobes drifted, and the fade at the outline with it)
          zL = gmax >= fmax ? zg : zmax;
          fmax = cbRay(zL);
        }
        // The fade at the outline, across the shell as well (fo: how near
        // the ray came, the florets' domes counted in). Its tufts move the
        // shell's edge in and out a little \u2014 only once the ray is clear of
        // the surface itself, so a ray that meets it is still the whole
        // cloud \u2014 and mostly thin it or thicken it in place: pushed out by
        // as much as the shell is deep, the tufts stood off the tower as
        // specks of cloud in the sky, where a density that only thins can
        // never leave anything past the shell's edge
        float fo = fmax + bump;
        fo += (fib - 0.5) * 0.8 * sW * smoothstep(0.0, -0.5 * sW, fo);
        thin = smoothstep(0.0, -wE - sW, fo);
        m = smoothstep(-wE - sW, 0.0, min(fo, g_cbY.z)) * clamp(1.0 + (fib - 0.5) * 3.0 * thin, 0.0, 1.0);
        // A ray that passes inside a turret's bare column and still misses
        // has only gone through a crease the lobes cut through the column's
        // edge, where nothing stood behind it: a crack of sky, a pixel or two
        // wide, down a seam of the tower. The lobes' creases are folds in the
        // surface, not slots through it, so it is cloud, lit as the surface
        // the ray came nearest (but not lined: see behind). Not where the
        // cap under a spreading anvil or the base cuts the columns: a ray
        // there misses them rightly. (And it is the cloud's body, not its
        // shell: taken by how far it passed off the surface for the shell's
        // thin outer edge, it was lit through, toward the sun and the sky,
        // and the crease came out a jagged streak of sky-blue and white down
        // the middle of the tower)
        if (!hit) {
          crack = smoothstep(0.003, 0.015, min(mix(bare, min(bare, g_cbY.x), g_cbP.z), g_cbY.z));
          m = max(m, crack);
          thin *= 1.0 - crack;
        }
      }
      // just outside a backlit rim the tower's last wisps, too thin to see,
      // scatter the sun forward into a glow hugging the silhouette \u2014 read off
      // how near the ray could come to it, and laid under the tower.
      //
      // Read three tenths out, which is further than the turrets this pixel
      // looks up are exact: the four nearest in a row are, out to a cell
      // and a half, and the march needs no more \u2014 but the glow reaches out
      // past that, and as the next turret along took the place of the one
      // two cells off, the nearest the ray came jumped by a tenth or two
      // where the glow was still half on. Against a high sun, round to the
      // side of a turret, it was a pale panel laid over the blue, ruled
      // off up the sky where the window moved on and across it where the
      // skirt's turrets stop being looked up. So the glow reads the turrets
      // from fA: the same distances, each of the two at the ends of the
      // window drawn off by the whole of the glow's reach as it nears
      // leaving (the skirt's too as the height they stop at comes up),
      // and it falls to nothing under the base and where no turret
      // stands, before the tower stops being read there at all
      float aura = smoothstep(-0.30, 0.0, min(fA + 0.6 * A + 0.0125, 10.0 * (ty - baseY)))
                 * smoothstep(0.0, 0.02, max(headY - baseY, skTop - baseY - 0.004)) * (1.0 - m) * auraW;
      if (aura > 0.001) {
        OVERM(rimC * 1.2, aura * 0.45, MV_AZ(0.15));
      }
      if (m > 0.001) {
        vec3 P = vec3(0.0, ty, zL);
        // the sun in the column's frame: across it (along the azimuth), up,
        // and on through it away from the eye
        vec2 hz = normalize(rd.xz + vec2(1e-5, 0.0));
        vec3 Ls = vec3(dot(sunDir.xz, vec2(hz.y, -hz.x)), sunDir.y, dot(sunDir.xz, hz));

        // \u2500\u2500 The light's way in \u2500\u2500
        // Beer\u2013Lambert along the way to the sun, read at five distances \u2014 a
        // floret's, a lobe's, two a turret's and the tower's \u2014 each standing for
        // the stretch before it, each read softer the further off it is (a
        // cone rather than a line: the shadow of a lobe a long way toward the
        // sun is a soft one) and with only the scales that can still tell at
        // that distance. A point on a bulge's sunward side looks out into the
        // sky at every one of them and is lit; one in the fold behind it
        // looks through the bulge and is not. That is the cauliflower's
        // modelling \u2014 bright domes over blue folds \u2014 which no tilt of a
        // painted normal gave. (The long ones count for less than their
        // length: over a turret's width the light has scattered round
        // whatever lobe stood in its way.)
        //
        // The nearest of them lie within a hundredth or two of the surface,
        // where it is as good as the plane it touches: they read the body off
        // that plane (F, the whole body and its slope where the ray met it).
        // A lobe off, the bare body is still the plane it touches here (B),
        // with the coarse lobes laid on it; only a turret's width or more
        // toward the sun, where the other turrets are what stands in the way,
        // is the bare body read whole
        vec4 B, F;
        vec4 tn = cbNear(zL, Ls, wEs, false, B, F);
        // (The longer ones read fewer scales than they could: the finer
        // lobes swell the surface by no more than a fifth of the window the
        // turret-wide tap reads it through, and the coarse ones by a fifth of
        // the tower-wide one's \u2014 what they hold back is the same to within a
        // shade, at two scales of noise fewer a pixel. The lobe-wide one, and
        // the sky's a lobe up, read the coarse scale alone: the fine one is
        // half a lobe across and swells the surface by a third of their
        // window, and the light it gave them is the florets' business)
        float t3 = smoothstep(-0.050, 0.050, cbFinish(B.x + 0.120 * dot(B.yzw, Ls), P + Ls * 0.120, 1.0, 0.050));
        float t4 = smoothstep(-0.120, 0.120, cbFinish(cbBare(P + Ls * 0.300), P + Ls * 0.300, 0.0, 0.120));
        // ...and whether another turret stands behind this one, a few
        // hundredths further along the ray (the bare turrets). How near the
        // outline this is (bare) is how near the ray passes the turrets'
        // axes, which is small along the seam where a turret in front meets
        // one behind as well as at the true outline: there the margin let
        // the sky through, and the lining lit up, in thin lines down the
        // inside of the tower. (Read off the turrets as bodies, which the
        // light holds anyway: read along the ray, as the march reads them,
        // the march's own numbers had to be kept to here, and the whole
        // shader ran a sixth slower for the room they took.) Only near the
        // outline: everything that reads it is gone 0.07 inside
        float behind = bare < 0.07 ? smoothstep(-0.02, 0.04, cbBare(P + vec3(0.0, 0.0, 0.06))) : 1.0;
        behind = max(behind, crack);
        // Where the edge of a turret in front fades over the face of one
        // behind (cF), the light is read on both \u2014 the face behind, where
        // the ray met it, and the edge, where the ray passed nearest it \u2014
        // and the readings blended by how much of the edge shows: a soft
        // cloud's edge over another, lit as each is. The point the light
        // was read at used to slide from the one to the other through the
        // air between them, where neither surface is: in the crease the
        // taps found the edge overhanging it and the faces either side
        // turned away from the eye, and every seam was drawn in a thin dark
        // or light line, a pixel or two wide, that the softer tower's
        // softer turns round it left plain to see. Only the near reading is
        // taken twice (the turret-wide taps and the tower-wide one see the
        // same tower from either point, near enough), and the edge's only
        // across the few pixels it fades over
        if (cF > 0.0) {
          vec4 B1, F1;
          vec4 tf = cbNear(zF, Ls, wEs, true, B1, F1);
          tn = mix(tn, tf, cF);
          B.yzw = mix(B.yzw, B1.yzw, cF);
          F.yzw = mix(F.yzw, F1.yzw, cF);
        }
        // (out in a soft shell the light has little cloud to cross, toward
        // the sun or the sky: the fringe is lit through, not shaded)
        float tau = CBV_SIGL * (tn.x + 0.040 * t3 + 0.080 * t4) * (1.0 - 0.6 * thin);
        float ambVis = exp(-CBV_SIGA * (0.07 * tn.y + 0.04 * tn.z) * (1.0 - thin));
        float alphaV = 1.0 - exp(-CBV_SIGV * (0.003 + 0.020 * tn.w));

        // \u2500\u2500 Its light \u2500\u2500
        // The palette is the 2D tower's (cloudLight), at the same authored
        // level: a face lit square by the sun about its head's white, the
        // shade the sky's light, blue-grey, and less of it in the folds
        vec3 ambient, glow, sunL, shade, moon, leaden;
        float diffuse;
        cloudLight(dayF, nightM, sunsetF, cloudSun, 0.3, ambient, glow, sunL, shade, moon, leaden, diffuse);
        float gain = mix(1.0, 0.82, dayF);
        // (the sky a face turned from a low sun sees is the far side of it,
        // the dim one: against the sun the mass goes dark, in the shade's
        // color, as the 2D tower's does.) With the sun down the sky's light
        // is all there is, and the tower takes it as the 2D one does, half
        // way to the shade's, the moon's a light share of it: lit by the
        // whole sky and most of the moon, a tower at night came out as
        // light as the glow over the horizon behind it, and stood in it
        // as nothing at all
        vec3 sky3 = mix(mix(ambient + glow, shade, 0.6 * (1.0 - dayF)), shade * 0.75, backT);
        vec3 deep = shade * mix(0.80, 0.50, backT);
        vec3 tcol = mix(deep, sky3, ambVis) + moon * (0.1 + 0.2 * ambVis);
        // The face's own turn, off the plane F gives: which way it looks (n:
        // across, up, toward the eye negative). The sky's light comes from
        // above, so a face turned up sees more of it than one turned down \u2014
        // what still models a floret the sun does not reach, and the taps,
        // all of them a floret or more off, cannot tell from one pixel to
        // the next; and the sun's falls off across a dome as it turns away,
        // past the terminator the taps find (wrapped, as a cloud's light is,
        // through its outer hundred metres). So every lobe keeps a lit cap and
        // a dimmer flank even where nothing stands between it and the sun:
        // read off the taps alone, a face square to the sun was one flat white
        float gl = length(F.yzw);
        vec3 nrm = gl > 1e-4 ? -F.yzw / gl : vec3(0.0, 0.0, -1.0);
        nrm = normalize(nrm + vec3(dot(lean, vec2(dirc.y, -dirc.x)), dot(lean, dirc), 0.0));
        // (the sun's fall-off across a dome read off the face half turned
        // back toward the eye: a cloud's rim is its thin outer skin, lit
        // through rather than shaded as a ball's limb is, and taken edge-on
        // every turret's rim came out a dark line drawn round it)
        // (softer, it wraps further round: the outer hundred metres it is
        // lit through are deeper in a fuzzy cloud, and the turn modelled
        // less by the face's own nrm.y and its florets' recesses)
        float wrap = smoothstep(-0.55 - 0.25 * soft, 1.05 + 0.10 * soft, dot(normalize(nrm + vec3(0.0, 0.0, -1.0)), Ls));
        tcol *= (0.84 + (0.40 - 0.10 * soft) * nrm.y) * (1.0 - 0.5 * (1.0 - 0.5 * soft) * rec);
        // The sun's share: what comes straight through, and what comes after
        // scattering many times over, as a second and a third much fainter
        // extinction \u2014 what keeps a fold a luminous grey rather than a hole,
        // and lights the shade side a little. The phase is two Henyey\u2013
        // Greenstein lobes, forward (g 0.6) and back (\u22120.3), normalised to
        // a face lit from the side: the back lobe is the near-white of a face
        // lit from behind the eye. Only a share of it on the dense faces,
        // where the light has scattered too often to remember its way in
        float cosT = dot(rd, sunDir);
        float hgF = 0.64 / pow(1.36 - 1.2 * cosT, 1.5);
        float hgB = 0.91 / pow(1.09 + 0.6 * cosT, 1.5);
        float ph = mix(hgF, hgB, 0.35) / 0.537;
        float Tsun = exp(-tau);
        // (a softer cloud's light diffuses further into its folds: the
        // first of the many-times-scattered terms dies off more slowly)
        float ms = 0.55 * exp(-(0.12 - 0.04 * soft) * tau) + 0.20 * exp(-0.03 * tau);
        // the powder look: the thin outer skin scatters less of the light
        // back than the cloud under it, a slightly darker rim just inside a
        // sunlit edge \u2014 only where the light comes from the eye's side
        float powder = mix(1.0, 0.75 + 0.25 * alphaV, 1.0 - smoothstep(-0.2, 0.6, cosT));
        // (and in the shade the light scattered many times over is most of
        // what there is: the 2D tower's shaded faces carry a third of the
        // sun's light, the luminous blue-white of a sunlit tower's shadow
        // side. Read off the taps' extinction alone the lower body, under
        // the heads that shade it from a high sun, sank into a flat dark
        // grey band; so the shade takes more of the scattered light the
        // less of the direct it has. And not only the light the taps let
        // through after many scatterings: the 2D tower's shade carries a
        // third of the sun's light whatever stands over it, and read off
        // the taps alone the vol's body under its heads stood a good tenth
        // greyer than the 2D tower's from the foot to half way up. So the
        // shade has a floor of the scattered light, less where the sky is
        // shut out \u2014 a fold keeps its depth)
        tcol += sunL * (0.48 * Tsun * mix(0.15 + 0.10 * soft, 1.0, wrap) * mix(1.0, ph, 0.25) + ((0.13 + 0.55 * (1.0 - Tsun)) * ms + 0.28 * (1.0 - Tsun) * (0.4 + 0.6 * ambVis)) * (1.0 - 0.35 * rec))
              * powder * (1.0 - diffuse * 0.75);
        // and where the cloud is thin enough that the light comes on through
        // it toward the eye: the silver lining, hottest by the disc. Thin is
        // the outermost of the outline \u2014 the lobes standing out past the bare
        // turrets, and the skin over them \u2014 where the light scattered on
        // forward has little cloud left to cross; a few taps toward the sun
        // find the thin skin there but not the forward-scattered glow that
        // spreads a little way in from it, so that is laid on by how near
        // the outline is
        float rimW = (1.0 - smoothstep(-0.01, 0.05, bare)) * (1.0 - behind);
        // (and the soft shell is outermost of all: as thin as cloud gets)
        rimW = max(rimW * rimW, thin * (1.0 - behind));
        tcol += rimC * min(hgF / 0.40, 8.0) * (0.10 * Tsun * (1.0 - alphaV * 0.85) + 0.10 * rimW * exp(-0.12 * tau))
              * (1.0 - diffuse);
        // (a soft face is fleecy rather than bumpy: the tufts that fray its
        // shell dapple its light a little, a few pixels across)
        tcol *= gain * (1.0 + (fib - 0.5) * 0.18 * soft * (1.0 - thin));

        // Less light reaches lower down a column kilometres thick than any
        // few taps can find: it comes in at the top and the sun side and is
        // spent on the way down. So, as the 2D tower does, the color sinks
        // toward the sky-lit base \u2014 but only over the foot of the cloud, the
        // last few hundred metres over the base in the shadow of the rest.
        // Run over the lower half and more, as it was, the whole body sank
        // into one long smooth grey band under white heads
        float cloudH = max(max(topL, skTop) - baseY, 0.04);
        float depth = 1.0 - smoothstep(baseY, baseY + min(cloudH * 0.30, max((anvilTop - baseY) * 0.35, 0.10)), ty);
        depth = mix(depth, 1.0 - smoothstep(baseY, baseY + (skTop + 0.02 - baseY) * 0.6, ty), skW);
        vec3 base = (mix(ambient, shade, 0.5) + moon * 0.3) * gain;
        tcol = mix(tcol, base, depth * depth * 0.8);
        // and right over the base the underside itself, flat and turned away
        // from the sky: the darkest band of the whole cloud
        float under = 1.0 - smoothstep(baseY, baseY + min(0.028, cloudH * 0.25), ty);
        tcol = mix(tcol, deep * gain * 0.95, under * 0.70);
        // \u2500\u2500 Against the sun \u2500\u2500 (as the 2D tower's: see there)
        // The face turned this way is in the tower's own shadow, and what
        // comes through it has crossed kilometres of cloud: the mass goes
        // dark in the shade's color, its florets still told apart by which
        // way each turns to the sun, and only the rim \u2014 the outermost of the
        // outline, where the light has little cloud left to cross \u2014 blazes in
        // the sun's own color. Read off the taps alone a tower over a low sun
        // came out a flat lavender-grey, the multiply scattered light the
        // taps let through lighting the whole face evenly. With the sun round
        // to the side the lining keeps to the edge that faces it, and the
        // flank turned to the sun takes it straight, gold over the shade
        if (backT > 0.0) {
          // how far the light had to come: deep in the outline and low down
          // (bare, how far inside the turrets this is), less in a fold
          float through = clamp(smoothstep(0.0, 0.10, bare) * (0.62 + depth * 0.35) - (1.0 - ambVis) * 0.30, 0.0, 1.0);
          vec3 dark = (shade * mix(0.95, mix(0.55, 0.66, side), through) + moon * 0.3) * gain;
          float latL = max(length(Ls.xy), 1e-3);
          float toSun = dot(nrm.xy, Ls.xy) / latL;
          dark *= mix(0.84, 1.16, smoothstep(-0.45, 0.60, toSun)) * mix(0.72, 1.0, ambVis);
          float fwd = exp(-sunAng * 5.0);
          // the turrets' own turn, with no lobe on it: the flank's side
          float bl = length(B.yzw);
          vec3 nB = bl > 1e-4 ? -B.yzw / bl : vec3(0.0, 0.0, -1.0);
          float edgeS = dot(normalize(nB.xy + vec2(1e-4, 0.0)), Ls.xy / latL);
          float margin = (1.0 - smoothstep(0.0, 0.06, bare)) * (1.0 - behind);
          float rimB = (1.0 - smoothstep(-0.01, 0.07, bare)) * (1.0 - behind);
          // (the soft shell's tufts are lining too, the sun through them)
          rimB = max(rimB * rimB, thin * (1.0 - behind)) * mix(0.70, 1.0, fwd);
          rimB *= mix(0.55, 1.0, smoothstep(-0.45, 0.60, toSun)) * mix(0.70, 1.0, ambVis);
          rimB *= mix(1.0, smoothstep(-0.15, 0.70, edgeS), side);
          dark += cloudSun * fwd * fwd * 0.25 * (1.0 - through * 0.7);
          vec3 bcol = mix(dark, rimC * (1.7 + 0.8 * fwd), rimB);
          float facing = max(edgeS, 0.0);
          // (Every turret has a flank turned to the sun, where the 2D tower
          // has the one, its outermost: so a turret's takes the sun only as
          // far as the light gets to it past the turrets standing between
          // it and the sun, which the taps read. Taken off its own turn
          // alone, the inner turrets' flanks lit up as broad, smooth gold
          // fields the color of the sky round the sun, and read as the sky
          // showing through the tower in arches. And its florets still turn
          // it, as they turn the shade round it)
          float flank = side * max(smoothstep(0.45, 0.85, smoothstep(-0.32, 0.48, dot(nB, Ls))) * smoothstep(0.10, 0.55, Tsun),
                                   margin * smoothstep(0.05, 0.45, facing));
          vec3 litF = (shade * 0.35 + sunL * (0.80 + 0.40 * facing) + moon * 0.3) * gain
                    * mix(0.62, 1.0, smoothstep(-0.30, 0.70, dot(nrm, Ls))) * (1.0 - 0.6 * rec);
          bcol = mix(bcol, litF, flank * (1.0 - rimB));
          tcol = mix(tcol, bcol, backT);
        }
        tcol = mix(tcol, leaden, gloom * 0.85);
        tcol += flash * vec3(0.75, 0.80, 1.0) * 0.55;

        // \u2500\u2500 Aerial perspective \u2500\u2500 (as the 2D tower's)
        vec3 airCol = skyWeather(airSky, dayF, gloom);
        airCol = mix(airCol, mix(ambient, cloudSun, mix(0.55, 0.30, side)) * gain, backT);
        float far = mix(1.6, 1.0, smoothstep(0.20, 0.60, max(topL, skTop - baseY)));
        float airD = mix(pow(cbS, 0.6), 1.0, smoothstep(baseY, ceilN, ty));
        float air = 1.0 - exp(-(0.35 + 0.40 * u_haze) * 0.12 * far * airD / max(rd.y, 0.02));
        air = mix(air, min(air * mix(1.0, 0.55, side), 0.55), backT);
        tcol = mix(tcol, airCol, air);

        // the thin of a soft margin lets the sky through; a crisp one, a
        // sunlit head's, stands solid to its outline. And the last low
        // remnant of a storm that is running out thins away (see cbLive)
        // (only at the outline itself: a thin edge well inside it has more of
        // the tower behind it, and through it the sky showed as cracks)
        // (and never where the march met a turret behind the edge it passed)
        m *= mix(1.0, alphaV, (0.3 + 0.7 * sv) * (1.0 - smoothstep(0.0, 0.03, bare)) * (1.0 - behind) * step(cF, 0.0));
        m *= smoothstep(0.03, 0.35, stand);
        cbMask = clamp(m, 0.0, 1.0);
        OVERM(tcol, cbMask, MV_AZ(0.15));
        cbCol = tcol;
        cbBack = backT;
      }
    }
#else
    // Where neither row stands above the base, and under the base itself,
    // there is nothing to draw \u2014 the envelope tops out at the base, and the
    // anvil's flare is gated on the head \u2014 so the whole lobe stack, the
    // costliest thing in the shader, is skipped there. Under the base is
    // most of a framed shot, and that more than pays for the turrets
    if (!over && (headY > baseY || skTop > baseY + 0.004) && ty > baseY - 0.03) {
      // only let the lobes act where a tower stands. Otherwise a single
      // sphere clears the threshold even in open sky away from any tower, and
      // a white bubble floats there on its own. Read off the turrets'
      // skyline, not the thrust here: a turret reaching over a stretch where
      // the thrust is low would otherwise stand bald
      float near = smoothstep(0.02, 0.24, headY);
      // the skirt's own field: its top less the height, a little steeper
      // than the tower's, with the same lobes laid on it. Kept solid in its
      // lower half, so every turret stands on the base
      float skH = max(skTop - baseY, 1e-3);
      // (a turret too low to tower over its own base is no congestus, only a
      // flat grey smear along the horizon: none at all, then. Judged by the
      // height it stood to before the storm began to sink: sinking, it goes
      // down with the towers and thins away with them, rather than being
      // dropped on its own as it passes that height)
      float skP = smoothstep(0.025, 0.06, skStood);
      // Every lobe below is laid on scaled by near or by skP, so where no
      // turret stands near and no skirt stands either they add nothing: the
      // field is the bare envelope, too far under the edge to draw (m is 0
      // there, and nothing is shaded), and once clear of the base the base's
      // fray cannot cut it. Yet against the sun that field is still read, for
      // the glow round the rim (aura) \u2014 over the whole lower sky on the
      // sun's side. So there the lobes are not read at all
      bool lobes = near > 0.0 || skP > 0.0 || ty < baseY + 0.04;
      // the mass itself. A domain-warped 2D field does double duty as both
      // silhouette bumpiness and internal grain.
      // warping is meant to break up the overall shape. Applying the same
      // amount at every scale stretches even fine lumps in the same direction,
      // reading as a diagonal smear.
      // weaken the distortion the finer the scale, to keep it round
      vec2 warp = vec2(0.0);
      // The middle lobes are read first where they push the flanks out
      // (flank, below), before anything else is known; elsewhere only once
      // the ray is known to come near the cloud
      vec3 pMid = vec3(0.0);
      vec4 kMid = vec4(0.0, 0.0, 1.0, 0.0);
      vec2 dW = vec2(0.0);
      // How much of the sky a pixel spans, in the lobes' cylinder: the
      // pixel's angle (pxA) times the cylinder's own scale there, which is
      // conformal \u2014 |cyl| over cos(elevation) a radian, either way. The
      // folds between the lobes are drawn a pixel or so wide off it, and the
      // florets laid on below are as fine as it allows
      float pxA = PX_ANGLE(rd);
      float fpc = pxA * length(cyl) / sqrt(max(1.0 - rd.y * rd.y, 1e-4));
      const float FOLD = 1.6;
      // (only where the push can tell: not where no turret stands near, and
      // not where the skyline already stands so far over the cap that the
      // cap takes it whatever the push does)
      bool flank = near > 0.0 && headY < capV + 0.10;
      if (flank) {
        warp = vec2(fbm4(cyl * 1.5 + u_evo * 0.30),
                    fbm4(cyl * 1.5 + 31.0 - u_evo * 0.25));
        dW = lobeWobble(cyl + 0.42 * warp);
        pMid.x = lobePack((cyl + 0.42 * warp + dW) * 1.55 + 13.0, 0.78, fpc * 1.55 * FOLD, dirc, kMid);
      }
      float bMid = pMid.x;
      // \u2500\u2500 Lobes on the flanks \u2500\u2500
      // A turret's flank is steep, and the lobes laid on below as a lift and
      // a dent in height barely move a steep flank sideways: the flanks came
      // out smooth walls. So the row is read once more with the azimuth
      // pushed one way or the other by the middle lobes \u2014 a lobe swells the
      // flank by its own round shape wherever the push is toward the turret
      // \u2014 and the taller of the two kept: a bulge, never a bite, so nothing
      // on the flank comes loose. Over a level head the push barely changes
      // the height, so it lifts no scraps off it
      if (flank) {
        float headB = turretRow(azT + (bMid - 0.60) * 0.06 / (cosEl * cbS), TOWER_TURRETS, 1.0, cosEl, cbS);
        headY = max(headY, mix(headY, min(headB, mix(baseY, headB, stand)), near));
      }
      // Nor does a turret run on far past the tropopause. Under an anvil
      // the ceiling below flattens it into the plate; a tower with no
      // anvil keeps its head round (see the tropopause, below), and there
      // the leading turret, its neighbors slumped, stood up past the
      // ceiling alone as a finger. So the skyline is eased into a dome
      // over the tropopause instead: a little over it at the tower's core,
      // where its thrust is strongest, sinking to it toward the flanks \u2014
      // rounded over, never cut flat (capV, above)
      float hv = clamp(0.5 + 0.5 * (capV - headY) / 0.10, 0.0, 1.0);
      headY = mix(capV, headY, hv) - 0.05 * hv * (1.0 - hv);
      // The envelope: positive under the turrets' skyline, zero on it \u2014 the
      // old "thrust \u2212 height", with the turrets standing in for the thrust
      float envT = headY + 0.6 * headY * headY - hgt;
      // The tower's life (see decay, above), read only on and near the
      // tower itself: nothing outside it has a use for it
      if (mass > 0.40 && envT > -0.15) {
        float gain0 = 1.05 + 1.35 * cbAmt;
        float massP = cbProfile(azw, 0.0).y;
        float riseN = pow(max(mass - 0.42, 0.0) * 4.6, 1.5) * gain0;
        float riseP = pow(max(massP - 0.42, 0.0) * 4.6, 1.5) * gain0;
        float here = smoothstep(0.40, 0.46, mass) * smoothstep(-0.15, -0.10, envT);
        // Measured against the tower's own size, and dying only once it
        // has lost a good part of itself: read as a bare difference, a big
        // tower moved past the threshold at the least change, so every one
        // was either climbing or sinking \u2014 half the storm dying at any
        // moment, and a tower soft and slumped from the moment it passed
        // its peak. A grown tower holds its height a while; it is the
        // shrinking remnant of one, late in its life, that wastes away
        float rel = (riseN - riseP) / max(max(riseN, riseP), 0.8);
        decay = smoothstep(0.30, 0.65, -rel) * here;
        growth = smoothstep(0.08, 0.35, rel) * here;
      }
      // (a dying tower's lobes slump: shallower, all of them)
      near *= 1.0 - 0.45 * decay;

      // \u2500\u2500 The anvil's column \u2500\u2500
      // The anvil itself is a plate of its own (anvilPlate, laid below), but
      // it has to stand on something: a turret that reaches the tropopause
      // under a plate carries its column on up to it, where the ceiling
      // below flattens it into the plate's root. Only where a turret got
      // near \u2014 a column raised over the notch between two turrets, above
      // the lower one's head, stands in open sky. (It used to lift the air
      // in a window under the cap instead, and wherever that left the air
      // just short of cloud the lobes broke it into a spray of crumbs.)
      float flareA = 0.0;
      if (feed > 0.001) {
        flareA = feed * smoothstep(anvilTop - 0.20, anvilTop - 0.08, headY);
        float headF = mix(headY, max(headY, anvilTop), flareA);
        envT = max(envT, headF + 0.6 * headF * headF - hgt);
      }
      // \u2500\u2500 The tropopause \u2500\u2500
      // Nothing climbs past it, so the envelope is capped there: a ceiling
      // meeting the turrets in a rounded shoulder. Capped before the lobes
      // are laid on, so they ruffle it as they do a head \u2014 cut after them,
      // it left their tips standing clear of it as a spray of crumbs over the
      // anvil. It falls away twice as steeply as a head does: the anvil's top
      // is a broad flat, and the thin crust a head's slope leaves under its
      // edge, laid that wide, the lobes' dents still broke into crumbs.
      //
      // \u2500\u2500 Overshooting top \u2500\u2500
      // Over the strongest updraft of a mature tower the air coasts on past
      // the tropopause before it sinks back: a small dome stands over the
      // flat of the anvil. Only over the very core of the thrust, where the
      // mass stands highest \u2014 every turret of a grown tower reaches past the
      // tropopause, and lifting the ceiling under all of them only raised
      // the whole anvil \u2014 and only where a turret actually got there
      float shoot = 0.06 * smoothstep(0.60, 0.70, mass) * smoothstep(0.0, 0.15, headY - anvilTop)
                  * smoothstep(0.3, 0.7, cbAmt);
      //
      // But only where the anvil is spreading. A tower that has no anvil
      // to give its top to keeps the rounded head its turrets give it,
      // and may stand a little proud of the tropopause the way a strong
      // updraft carries one: capped all the same, a grown tower with no
      // anvil read as a mesa, its crown cut flat against an empty sky
      float ceilT = (anvilTop + shoot - ty) * 3.8;
      float hc = clamp(0.5 + 0.5 * (ceilT - envT) / 0.12, 0.0, 1.0);
      float capW = smoothstep(0.0, 0.5, feed);
      envT = mix(envT, mix(ceilT, envT, hc) - 0.12 * hc * (1.0 - hc), capW);
      hc = mix(1.0, hc, capW);
      float fieldS = (skTop - ty) * 2.5 - 0.03 - (1.0 - skP) * 0.4;
      // \u2500\u2500 Clear of the tower \u2500\u2500
      // Where the envelope, capped, has fallen below the edge by more than
      // any lobe can lift it (they swell only within a band of it) and the
      // skirt's has too, the ray meets no cloud: the lobes need not be read
      // at all. Most of a tower's column above its crown is that, and the
      // lobes are the dearest thing in the shader. (Against the sun, again,
      // out to where the glow round the rim can still show)
      float fieldU = max(envT, fieldS);
      if (fieldU > -0.08 || ty < baseY + 0.60 * skH || auraW * smoothstep(-0.90, -0.11, fieldU) > 0.001) {
        // the silhouette is cut from a sum of spheres (round lobes). But spheres
        // have zero high-frequency content, so alone the silhouette becomes an
        // endlessly smooth blob and detail disappears.
        // layer high-frequency noise at small amplitude to fray the edge while keeping the lobes round.
        // the two just handle different sizes \u2014 neither can be dropped.
        // lobes need at least 3 scales. With only 2, zooming in reveals no new
        // structure, just a stretched-out smear.
        // cauliflower looking "still cauliflower no matter how close you get" is
        // because the same shape repeats in a nested way.
        // kept separate per scale since shading shifts each one differently.
        // Each is read as a pack as well as a sum (lobePack): the sum for the
        // silhouette, the pack for the face's light. (There was a coarser
        // scale still, of lobes wider than a turret, read only for shading;
        // its smooth swells and the soft pools of shadow read off them were
        // most of the airbrushed putty the tower had become, and it is gone \u2014
        // the turrets carry that size, and the tower's own turn its light)
        // (unread where they cannot act, above: the values left there make no
        // fray at the base)
        if (lobes && !flank) {
          warp = vec2(fbm4(cyl * 1.5 + u_evo * 0.30),
                      fbm4(cyl * 1.5 + 31.0 - u_evo * 0.25));
          dW = lobeWobble(cyl + 0.42 * warp);
          pMid.x = lobePack((cyl + 0.42 * warp + dW) * 1.55 + 13.0, 0.78, fpc * 1.55 * FOLD, dirc, kMid);
          bMid = pMid.x;
        }
        vec2 wf = cyl + 0.14 * warp;   // fine scale
        vec3 pFine = vec3(0.0), pMicro = vec3(0.0);
        vec4 kFine = vec4(0.0, 0.0, 1.0, 0.0), kMicro = vec4(0.0, 0.0, 1.0, 0.0);
        float fine = 0.47, wisp = 0.5;
        if (lobes) {
          pFine.x  = lobePack(wf * 3.60 + 41.0, 0.74, fpc * 3.60 * FOLD, dirc, kFine);
          // a fourth octave: real cauliflower is bumps-on-bumps down past what the
          // eye can separate \u2014 stopping at three reads as sculpted foam. Each
          // octave roughly halves the size and the weight
          pMicro.x = lobePack(wf * 7.60 + 97.0, 0.72, fpc * 7.60 * FOLD, dirc, kMicro);
          fine = fbm(wf * 5.5);

          // a very fine fray at the edge. Riding this inside the blurred alpha
          // band gives a "blurry, yet detailed" edge. Cheap: just two vnoise calls
          wisp = vnoise(wf * 13.0) * 0.62 + vnoise(wf * 27.0 + 7.0) * 0.38;
        }
        float bFine = pFine.x, bMicro = pMicro.x;
        // The lobes ride on the turrets as bumps on bumps, each scale laid on
        // the surface the scale above it left (lobeLayer): a floret can only
        // sit on a lobe, and a lobe only on the turret. Each is centered on its
        // own mean, so the surface swells and dents about the turret rather
        // than inflating past it. The coarse octave is left out: a coarse lobe
        // is wider than a turret, and laid on one it only swells the whole cap
        // evenly \u2014 the turrets carry that scale now
        // (no swellings on the anvil's flat: over a top that broad every gap
        // between them let one stand clear as a crumb \u2014 there they only dent)
        float field = lobeLayer(envT, (bMid - 0.60) * near, 0.07, 0.05, hc);
        float fineN = (bFine - 0.54) * 0.82 + (fine - 0.50) * 0.72;
        // (and the same surface with the florets laid on at three quarters
        // and no grain: where the edge goes soft, see the mixed edge below)
        float fieldM = lobeLayer(field, fineN * 0.75 * near, 0.05, 0.035, hc * 0.5);
        field = lobeLayer(field, fineN * near, 0.05, 0.035, hc * 0.5);
        field = lobeLayer(field, ((bMicro - 0.51) * 0.48 + (wisp - 0.50) * 0.22) * near, 0.03, 0.02, 0.5);
        // \u2500\u2500 No floating fragments \u2500\u2500
        // However tight the band, a lobe the noise raises over a dip in it can
        // still stand clear of the surface: a small grey puff with sky under
        // it. So the middle lobes are read once more a lobe's height lower, and
        // where there would be open sky there, nothing raised here may stand
        // more than a sliver above it. A swelling on the mass has the mass
        // under it and passes; only a piece with sky beneath goes
        float yB = ty - 0.03;
        float yBr = rd.y - 0.03 / cbS;
        vec2 cylB = dirc * (2.6 * cbS * sqrt((1.0 + yBr) / max(1.0 - yBr, 0.045)));
        float envB = envT + hgt - (yB + 0.6 * yB * yB);
        // (and only where it can cut: the lobes there dent no deeper than
        // 0.05, so a field already under envB \u2212 0.01 is left as it is, and so
        // is one the floor below lifts past it)
        if (field > envB - 0.01 && field > (envT - 0.12) * 2.0) {
          float bMidB = lobesS((cylB + 0.42 * warp + dW) * 1.55 + 13.0, 0.78);
          float fieldB = lobeLayer(envB, (bMidB - 0.60) * near, 0.07, 0.05, hc);
          field = min(field, fieldB + 0.04);
        }
        // a little way inside, the mass must stay solid however the dents add
        // up: sky showing through the middle reads as moth-eaten holes (the
        // real thing is kilometres thick; only its rim is translucent). A floor
        // under the field rather than a lift: lifting it pushes the silhouette
        // out to a contour of the bare envelope, and the flanks go bald
        field = max(field, (envT - 0.12) * 2.0);
        fieldS = lobeLayer(fieldS, (bMid - 0.60) * skP, 0.08, 0.04, 1.0);
        float fieldSM = lobeLayer(fieldS, fineN * 0.75 * skP, 0.05, 0.035, 0.5);
        fieldS = lobeLayer(fieldS, fineN * skP, 0.05, 0.035, 0.5);
        fieldS = lobeLayer(fieldS, ((bMicro - 0.51) * 0.48 + (wisp - 0.50) * 0.22) * skP, 0.03, 0.02, 0.5);
        float skBase = smoothstep(0.60, 0.15, (ty - baseY) / skH) * 0.50 * skP;
        fieldS += skBase;
        // the two are one cloud: whichever reaches further
        float skW = smoothstep(-0.10, 0.10, fieldS - field);
        field = max(field, fieldS);
        // and nothing below the base. A nearly straight line, frayed only a
        // little by the finest grain \u2014 a base is ragged at close range, but
        // from where this is seen it is ruled across the tower
        float baseFray = (wisp - 0.50) * 0.010 + (fine - 0.47) * 0.016;
        field = min(field, (ty + baseFray - baseY) * 25.0);
        // the edge should fade thin, not cut sharp \u2014 a sharp cut reads as a
        // pasted-on cutout. But too wide a band wraps the whole mass in fog and
        // the cloud never reads as a solid object: photos show a sunlit head
        // whose boundary is crisp with only a thin frayed fringe. Keep the band
        // narrow, and let wisp/fine (already folded into field) supply the fraying.
        //
        // The envelope only climbs about 1.5 a radian, so where the lobes lie
        // smooth over it the old ramp spread a fifth of a radian wide: whole
        // caps went glassy, the sky showing through them. So the ramp is read
        // off a steepened field, and it is all but done at the silhouette \u2014
        // the fade is outside it; inside, the cloud is opaque at once
        // (crisper yet on a young tower; a dying one's edge goes soft, the
        // sky showing through its wasting margins)
        //
        // How wide the fade is, though, is better said on the screen than in
        // the field. Across the silhouette the field climbs some 25 a radian
        // where the lobes lie on it (a few where the bare envelope makes the
        // edge, well over a hundred along a floret's rim), and more as a
        // storm stands further off and its lobes come smaller on screen; at
        // the resolution a background is drawn at, that band was under a
        // pixel along most of a tower's lobes \u2014 a cut-out \u2014 and a cut that
        // falls between two pixels flips one of them on and off as the tower
        // drifts and grows: the head's edge crawled. So the fade is a width
        // in pixels, turned into the field's measure by how much field a
        // pixel of the edge typically crosses here (slope; the base's ruled
        // line, a climb of 25, is steep wherever it is).
        //
        // And how wide, in the sky: a sunlit head is crisp, a couple of
        // pixels at 1080p; down the flanks and toward the foot the cloud is
        // older and more mixed with the air round it, its edge more diffuse;
        // a storm further off is behind more air, and softer still. Never
        // under two or three pixels at the typical slope (the steepest rims
        // get about one even so), nor narrower than the band always was.
        //
        // The fade starts where it always did, just outside the silhouette,
        // and widens inward \u2014 the cloud is opaque a few pixels in, not at
        // once. Its outer edge stays where it stood, so no lobe that stood
        // clear of it before (under the cut that keeps fragments from
        // floating free) shows now as a faint ghost over the sky beside it.
        // And it widens only so far, the steep and the gentle alike, or
        // where the field happens to climb slowly a cap goes glassy again
        float upE = smoothstep(0.20, 0.90, (ty - baseY) / max(headY - baseY, 0.02));
        float soft = mix(mix(2.0, 1.15, upE), 1.25, skW) * (1.0 - 0.2 * growth) + 1.2 * decay;
        float slope = pxA * cbS * max(25.0 * pow(cbS, -0.4) * (0.35 + 0.65 * mix(near, skP, skW)),
                                      25.0 * (1.0 - smoothstep(0.0, 0.04, ty - baseY)));
        float widePx = max(0.0016 * min(soft, 2.6) * pow(cbS, 0.4) / pxA, 2.5);
        float lo = -0.0275 + 0.0075 * growth - 0.03 * decay;
        float bandC = clamp(slope * widePx, 0.0425 - 0.01125 * growth + 0.03 * decay, 0.10 + 0.03 * decay);
        float m = smoothstep(lo, lo + bandC, field);
        // \u2500\u2500 A mixed edge \u2500\u2500
        // Cut that way the whole outline was one line: crisp, a pixel or two
        // of ramp all round, every lobe a cut-out. A real thunderhead's edge
        // is mixed. A young head boiling up in the sun is crisp, but along
        // the rest of the outline the cloud is thinning into the air round
        // it \u2014 evaporating at its margins, older and more mixed down the
        // flanks and toward the foot, glaciating into a fibrous fringe up
        // under the tropopause, and dying all round once the tower decays \u2014
        // and there the edge is a margin, not a line: thin cloud, the sky
        // showing through it, frayed. So how soft the edge is (sv, 0 crisp
        // to 1 soft) is read along the outline: soft low on the tower,
        // crisp toward its crown, softer on the skirt, under the ceiling and
        // on a dying tower, crisper on a growing one \u2014 and broken up by a
        // slow noise a lobe or two across, so neighbouring stretches of one
        // outline differ: one lobe crisp, the next feathered.
        //
        // The soft edge is cut from a field of its own (fieldSoft): the
        // surface with the florets laid on at three quarters and without the
        // grain. It climbs from the silhouette more slowly than the lobed
        // field, whose fine octaves make it steepest just where the edge
        // falls \u2014 read off that, any fade stayed a pixel wide however wide
        // it was asked to be. Read off the gentler one, the fade spreads a
        // few pixels in, and what of the grain and the florets' tips stood
        // beyond it comes out as thin cloud. It is a width on the screen
        // (and, close up, a width in the sky, so a near tower's soft margin
        // does not shrink to a pixel line), and it only ever thins what the
        // crisp cut drew \u2014 the silhouette stays where it stood, so no lobe
        // the cut kept from floating free returns as a ghost.
        //
        // Nor may it spread far: where both fields climb slowly a wide fade
        // turned whole florets glassy, the sky through them. So it is also
        // complete by the time the lobed field has climbed three crisp
        // fades in (teC).
        //
        // Inside the margin a fibrous noise eats into the fade \u2014 gaps between
        // strands, deepest at the outer edge, none where the cloud turns
        // solid \u2014 stretched a little along the horizon, as evaporating and
        // icing fringes are. Only ever into it, so it frays the margin and
        // lifts nothing off it; and only at a scale the screen can hold (a
        // strand under a few pixels flickers as the tower drifts), its finer
        // octave giving way first.
        //
        // All of this is the edge's alone, and only read near it: deeper in
        // the fade is done whatever sv says, and nothing here is needed
        float fieldSoft = min(max(max(fieldM, (envT - 0.12) * 2.0), fieldSM + skBase), (ty + baseFray - baseY) * 25.0);
        float bandW = cbS * max(pxA * 48.0, 0.06);
        float teC = (field - lo) / (bandC * 3.0);
        float te = max((fieldSoft - lo) / (bandW * 1.6), teC);
        float sv = 0.0, fr = 0.5;
        if (field > lo && te < 1.5) {
          float edgeN = vnoiseHQ(wf * 2.0 + vec2(3.7, 1.3)) * 0.6 + vnoiseHQ(wf * 4.4 + vec2(11.0, 5.0)) * 0.4;
          // (how far up the whole tower, not up this turret: at a turret's
          // own edge its head is always just here)
          float upT = smoothstep(0.35, 0.90, (ty - baseY) / max(topV - baseY, 0.02));
          sv = clamp(0.30 + 0.35 * (1.0 - upT) + 0.20 * skW + 0.45 * decay - 0.25 * growth + 0.30 * (1.0 - hc)
                     + (smoothstep(0.30, 0.70, edgeN) - 0.5) * 1.2, 0.0, 1.0);
          te = max((fieldSoft - lo) / (bandW * (0.4 + 1.2 * sv)), teC);
          // the strands: the cylinder's radius stretched about the horizon's,
          // so they run along it half again as long as they stand tall
          float rC = length(cyl);
          vec2 fib = dirc * (2.6 * cbS + (rC - 2.6 * cbS) * 1.6) * 22.0 + warp * 0.6;
          float frPx = 1.0 / (22.0 * 2.6 * cbS * pxA);
          fr = vnoiseHQ(fib + 5.0) * 0.6
             + (vnoiseHQ(fib * 2.3 + 29.0) - 0.5) * 0.4 * smoothstep(2.0, 5.0, frPx / 2.3) + 0.2;
          float teF = te - 1.6 * smoothstep(2.5, 6.0, frPx) * smoothstep(0.35, 0.80, fr) * (1.0 - clamp(te, 0.0, 1.0));
          m = min(m, mix(1.0, smoothstep(0.0, 1.0, teF), sv));
        }
        // the last low remnant of a storm that is running out thins away
        // rather than standing solid to its final sliver (see cbLive)
        m *= smoothstep(0.03, 0.35, stand);
        // how deep inside the cloud this is, for the shading's rim terms (the
        // lining, the margin, how far the crease shadows reach). The field
        // itself only climbs slowly inward from the silhouette, and inside it
        // still carries the kinks where two turrets meet; read raw, the rim
        // terms spread across whole faces and drew those kinks as vertical
        // seams down the tower. Steepened, and lifted well below the head,
        // where the mass is solid however the lobes lie
        float depthIn = field * 2.0
                      + 1.15 * smoothstep(1.0, 0.60, ty / max(headY, 1e-3)) * smoothstep(-0.05, 0.10, field);

        // just outside a backlit rim the air is not empty: the tower's last
        // wisps, too thin to see, scatter the sun forward into a soft glow that
        // hugs the silhouette. Laid under the tower, so the mass covers its inside
        float aura = smoothstep(-0.90, -0.11, field) * (1.0 - m) * auraW;
        if (aura > 0.001) {
          OVERM(rimC * 1.2, aura * 0.45, MV_AZ(0.15));
        }

        if (m > 0.001) {
          // \u2500\u2500 The sun in the tower's own frame \u2500\u2500
          // A face of the tower seen from here has three directions that
          // matter: along the azimuth (sideways on screen), up, and out toward
          // the eye. The sun's share of each decides the lighting: lt and lu
          // are how hard it rakes across the face \u2014 that is what models the
          // lobes \u2014 and lz is whether it falls on the face we see (> 0, the sun
          // behind the eye) or on the far side (< 0, against the sun). A high
          // sun is nearly all lu: it lights the top of every bulge and leaves
          // the flanks and undersides grey. A low sun off to one side is all
          // lt: it lights the sunward flank of every lobe and of the whole tower
          vec2 hz = normalize(rd.xz + vec2(1e-5, 0.0));
          float lt = dot(sunDir.xz, vec2(hz.y, -hz.x));
          float lu = sunDir.y;
          float lz = -dot(sunDir.xz, hz);
          float lat = length(vec2(lt, lu));
          // in cylindrical coordinates dirc is "up" and its perpendicular runs
          // along the azimuth, so this is the sun's direction across the face
          vec2 tangent = vec2(dirc.y, -dirc.x);
          // \u2500\u2500 The face, floret by floret \u2500\u2500
          // The lobes are read as a pack (lobePack): at each point the one
          // in front lends the face its normal, and where it gives way to the
          // next the face turns over across a fold a pixel or so wide. Each
          // scale tilts the face of the one above it, bumps on bumps (their
          // sideways parts summed, so a floret leans out of the side of its
          // lobe), each a little less than the one above.
          //
          // Below the finest lobes the florets go on (budPack), octave after
          // octave, for as long as a floret is a few pixels across: the
          // detail stays about as dense on the screen however large the
          // tower stands, and a near tower gets more florets, not bigger and
          // smoother ones. Each octave is faded in from three pixels a cell to
          // six, so it arrives without a step as the tower draws nearer or the
          // view narrows \u2014 and the number read changes only with the camera,
          // never from one frame to the next. None of them moves the outline;
          // the grain the silhouette is frayed with stands in for them there.
          vec2 lean = kMid.xy * 1.00 + kFine.xy * 0.68 + kMicro.xy * 0.50;
          // how much of the point is a recess: a gap in a scale's pack, where
          // the cloud deeper in shows through \u2014 the coarse gaps only a little,
          // being broad: darkened as hard they were grey blots on the face
          float rec = kMid.z * 0.18 + kFine.z * 0.32 + kMicro.z * 0.28;
          for (int k = 0; k < 3; k++) {
            float fq = 16.3 * pow(2.1, float(k));
            float cellPx = 1.0 / (fpc * fq);
            if (cellPx < 3.0) break;
            float wB = smoothstep(3.0, 6.0, cellPx);
            vec3 bud = budPack(wf * fq + vec2(float(k) * 37.1 + 5.3, 11.3), fpc * fq * FOLD, dirc);
            lean += bud.xy * ((0.27 - 0.05 * float(k)) * wB);
            rec += bud.z * (0.06 * wB);
          }
          rec = clamp(rec, 0.0, 1.0);
          // into the tower's frame: along the azimuth, and up
          vec2 nL = vec2(dot(lean, tangent), dot(lean, dirc));
          // and the middle lobes' alone, for what reads the face a lobe's rim
          // turns to the sun (the lining's side, the margin's powder): the
          // florets' tilt flickers there as a scatter of lit specks
          vec2 nLB = vec2(dot(kMid.xy, tangent), dot(kMid.xy, dirc)) * 0.6;

          // \u2500\u2500 The tower's own roundness \u2500\u2500
          // The envelope rise \u2212 hgt \u2212 1 is the tower with its lobes shaved off:
          // positive inside, zero on the silhouette. Read either side of here
          // along the azimuth, and once a little higher, it says where in the
          // column this point stands \u2014 near the sunward flank, the far flank,
          // the crown, or square in the middle. Turned into a normal, that is a
          // column seen side-on: the face looks at the eye in the middle and
          // turns sideways toward the flanks and upward at the crown. That
          // gives the mountain as a whole a sun side and a shade side, which no
          // amount of per-lobe shading can: lobes alone average out to an even
          // speckle over a face wider than themselves.
          //
          // The thrust is a function of azimuth alone, so anything read off it
          // paints vertical bands. The two samples sit well apart (a fifth of a
          // radian each way), so the fine octaves of the thrust average out and
          // only a tower's real flanks turn the face
          float dA = 0.22;
          float gainR = 1.05 + 1.35 * cbAmt;
          float dAs = dA / cbS;
          float massW = cbMass(azw - dAs);
          float massS = cbMass(azw + dAs);
          // (clamped at the silhouette: past it the ratios below would read
          // empty sky as a flank)
          //
          // All of it reasons in the bare reach, before cbShape bent it into
          // the crown, so the height is taken back there first
          float yN = cbUnshape(ty, ceilN);
          float hgtN = yN + 0.6 * yN * yN;
          float yU = yN + 0.10;
          float envX = pow(max(mass - 0.42, 0.0) * 4.6, 1.5) * gainR - hgtN - 1.0;
          float envE = max(envX, 0.0);
          float envW = max(pow(max(massW - 0.42, 0.0) * 4.6, 1.5) * gainR - hgtN - 1.0, 0.0);
          float envS = max(pow(max(massS - 0.42, 0.0) * 4.6, 1.5) * gainR - hgtN - 1.0, 0.0);
          float envU = max(envE + hgtN - (yU + yU * yU * 0.6), 0.0);
          vec2 outN = vec2((envW - envS) / (envW + envS + 0.15),
                           (envE - envU) / (envE + envU + 0.12));
          outN *= min(1.0, 0.95 / max(length(outN), 1e-3));
          // a turret the noise pushed well out beyond the envelope is a lump
          // of its own, not a piece of the column's flank: the neighbors'
          // envelopes say nothing about which way it faces, so it looks at the
          // eye and its own domes model it
          outN *= smoothstep(-0.50, -0.05, envX);
          vec3 nT = vec3(outN, sqrt(max(1.0 - dot(outN, outN), 0.0)));

          // the florets ride on that face, each tilting it (nL). The tower's
          // own turn is kept, but at less than the florets' weight: it gives
          // the mountain a sun side and a shade side, and taken stronger it
          // was most of what the eye saw \u2014 a smooth gradient across a smooth
          // mass, the airbrush
          vec3 n = normalize(vec3(nT.xy * 0.8 + nL, nT.z));
          vec3 nB = normalize(vec3(nT.xy * 1.3 + nLB, nT.z));
          vec3 sunT = vec3(lt, lu, lz);
          float ndl = dot(n, sunT);

          // less light reaches lower down the tower. Reference a slowly-varying
          // height, not the turrets' skyline \u2014 that changes abruptly at a
          // turret's flank and paints vertical light/dark seams down the mass.
          // Measured up from the base against how tall the cloud here is: the
          // thrust's height (or the skirt's, for a congestus), not the
          // tropopause's \u2014 a small tower or a skirt turret all within the
          // tropopause's reach of shade came out a dark grey lump on the
          // horizon, where its sunlit head should stay as white as the tower's.
          // Only over the foot of it, though: run over the lower 60% of the
          // cloud, as it was, the whole body sank into one long airbrushed
          // gradient from a grey middle to a dark foot. A sunlit tower is
          // white most of the way down; it is the last few hundred metres
          // over the base, in the shadow of the rest, that go grey
          float cloudH = max(max(topL, skTop) - baseY, 0.04);
          float depth = 1.0 - smoothstep(baseY, baseY + min(cloudH * 0.30, max((anvilTop - baseY) * 0.35, 0.10)), ty);
          depth = mix(depth, 1.0 - smoothstep(baseY, baseY + (skTop + 0.02 - baseY) * 0.6, ty), skW);

          // The palette is the plane layers' own light (cloudLight), so the
          // tower is lit by exactly what lights the cotton beside it: the same
          // cool ambient under the same warm sun by day, the same pink
          // afterglow, the same silver at night, the same diffuse grey under an
          // overcast. It used to carry a palette of its own, and the two never
          // agreed on the color of the light: a cream tower in a mauve sky at
          // magic hour, a blue-grey one among white cotton at noon.
          //
          // The luminance is the tower's, not the cotton's. A plane layer's lit
          // face runs well past 1.0 by day and the tone shoulder flattens it to
          // white \u2014 that is where its cotton look comes from \u2014 but a mass this
          // size needs its florets modelled, so the tower takes the cotton's
          // color at its own authored level (gain, 1 at night, where nothing
          // is overexposed). That level used to be a sunlit head near 0.92
          // with the shade at about 0.55 \u2014 and with the face lit mostly at
          // half strength by a soft wrap, the whole tower sat in a dull mid
          // grey under a summer noon. A sunlit head is the brightest thing in
          // the sky bar the sun: it is taken well over the sky now, to the
          // edge of the tone shoulder, and the shade is the luminous
          // blue-grey of a cloud lit through, a good two thirds of it.
          vec3 ambient, glow, sunL, shade, moon, leaden;
          float diffuse;
          cloudLight(dayF, nightM, sunsetF, cloudSun, 0.3, ambient, glow, sunL, shade, moon, leaden, diffuse);
          float gain = mix(1.0, 0.90, dayF);
          vec3 face = ambient + glow + sunL * 0.42;
          // (the sunlit head well over the face the shade is mixed from)
          vec3 hi = (face + sunL * 0.24 + moon * 0.7) * gain;
          // the shade: half way to the cotton's thickest shadow, with a
          // little of the sun carried round inside the cloud \u2014 and, as
          // there, an overcast's diffuse light fills it in part way
          vec3 lo = (mix(face, shade, 0.50 * (1.0 - diffuse * 0.45)) + sunL * 0.10 + moon * 0.3) * gain;
          // a crease's color: the same sky light, with less of the sky to see
          vec3 deep = (shade * 0.80 + moon * 0.2) * gain;
          // How much of the sun this face gets. A cloud is lit through its
          // outer hundred metres rather than off a skin, so the light wraps
          // past the geometric terminator \u2014 but only so far: every floret
          // keeps a lit cap and a shaded underside, and the fold between it
          // and the next is drawn by that change, at full contrast. The
          // breadth of the wrap is what sets how hard the small scale reads;
          // the large scale, the tower's turn, is folded into the normal at
          // a weight that leaves a face square to a high or side sun white
          // over most of its florets. Overcast light comes from everywhere
          // and flattens it all
          float sunVis = smoothstep(-0.55, 1.05, ndl);
          // and what the lobes and florets above it let through (lobeShadow):
          // read for the two scales that throw a shadow wider than a few
          // pixels, and only where a sun can throw one at all
          // (in the frame of the tower's own face, nT, which the lobes stand
          // out of: on a crown turned up to a high sun the sun stands high
          // over the florets and they throw little; laid out on the plane
          // of the screen instead, a sun high behind the tower raked every
          // crown flat and the whole head went into shadow)
          float lzL = dot(nT, sunT);
          vec2 lxy = sunT.xy - nT.xy * lzL;
          vec3 Lp = vec3(lxy.x * tangent + lxy.y * dirc, lzL);
          float latL = length(lxy);
          float shadow = 0.0;
          if (sunVis > 0.0 && latL > 0.05) {
            shadow = max(lobeShadow((cyl + 0.42 * warp + dW) * 1.55 + 13.0, 0.78, kMid.w, Lp) * 0.60,
                         lobeShadow(wf * 3.60 + 41.0, 0.74, kFine.w, Lp) * 0.80);
            shadow *= smoothstep(0.05, 0.35, latL) * (1.0 - 0.5 * decay) * (1.0 - 0.7 * side)
                    // (a sun behind the face lights only what pokes up into
                    // it, and the normal has already said which that is: the
                    // shadows on top of that left even the tops grey)
                    * mix(0.35, 1.0, smoothstep(-0.20, 0.40, lzL));
          }
          sunVis *= 1.0 - 0.85 * shadow;
          sunVis = mix(sunVis, 0.62, diffuse * 0.55);
          // a recess sees less of the sky, and the sun reaches into it no
          // better: a fold or a gap goes toward the crease's color, a cool
          // blue-grey, never black \u2014 light scattered in from the florets
          // round it fills it
          float ao = 1.0 - rec;
          // A sun high behind the tower \u2014 the hero's noon, looking toward it \u2014
          // lights the crowns from above and leaves every face turned this
          // way in the shade; but the light that went in at the crowns comes
          // out through the faces, kilometres of cloud diffusing it, and the
          // shaded side of a summer tower is a luminous blue-white, not a
          // dull grey. Not in the florets' own shadows (they are shade on a
          // lit face, the contrast that models them), and not with the sun
          // behind the eye, where no light comes through from behind
          lo += sunL * gain * 0.40 * smoothstep(0.30, 0.90, sunDir.y) * smoothstep(0.15, -0.45, lz) * (1.0 - shadow);
          vec3 tcol = mix(mix(deep, lo, ao), hi, sunVis * mix(1.0, ao, 0.5));
          // the sky's own light comes from above, so whatever the sun does the
          // top of each floret sees more of it than the underside: it is what
          // still models a tower with the sun square behind the eye. In the
          // shade that is all there is to model the florets, so there it goes
          // deeper: a face turned down sees the ground and the tower's own
          // shadow, one turned up the whole blue sky.
          // (No highlight on the crowns turned square to the sun: a cloud has
          // no sheen, and a step of light on each lobe's crown was what made
          // the lobes read as glossy balls)
          tcol *= mix(0.90 + 0.34 * n.y, 0.96 + 0.10 * n.y, sunVis);
          // and a little grain, by multiplication so it holds at the same
          // ratio on the bright faces as on the dark
          tcol *= 1.0 + (wisp - 0.5) * 0.08;
          // sink continuously toward the cloud base (never in discrete steps).
          // The base is in the tower's own shadow: no sun reaches it, and no
          // afterglow either \u2014 that comes from the sun's side of the sky \u2014 so
          // it is lit by the sky's own light alone, halfway into the shade. A
          // replace, not a tint: multiplying the sunlit face down by a cool
          // factor cancels pink against blue and lands on a mud grey, which is
          // exactly what the base turned into at magic hour. The sky-lit color
          // stays clean \u2014 blue-grey by day, lavender under the afterglow. Most
          // of the way, not all: the base still catches some light off the
          // ground and the clouds around it
          vec3 base = (mix(ambient, shade, 0.5) + moon * 0.3) * gain;
          tcol = mix(tcol, base, depth * depth * 0.8);
          // and right over the base the underside itself, flat and turned
          // away from the sky: the darkest band of the whole cloud
          float under = 1.0 - smoothstep(baseY, baseY + min(0.028, cloudH * 0.25), ty + baseFray * 0.5);
          tcol = mix(tcol, deep * 0.95, under * 0.70);
          // \u2500\u2500 the margin \u2500\u2500
          // the outermost skin is thin, and thin cloud scatters less of the
          // light back: on an edge facing the sun it reads as a slightly darker
          // line just inside the bright face (the "powder" look). On an edge
          // with the sun behind it the same thinness lets the light through
          // instead \u2014 the silver lining \u2014 so that only happens against the sun
          float margin = 1.0 - smoothstep(0.0, 0.45, depthIn);
          float facing = max(dot(nB.xy, vec2(lt, lu)) / max(lat, 1e-3), 0.0);
          float direct = max(dayF, sunsetF * 0.6) * (1.0 - diffuse);
          tcol *= 1.0 - margin * facing * sunVis * (1.0 - max(-lz, 0.0)) * 0.18 * direct;
          tcol += cloudSun * margin * margin * facing * max(-lz, 0.0) * 0.30 * direct;
          // Against the sun none of that lighting is what the eye gets. The face
          // turned this way is in the tower's own shadow, and what comes through
          // it has crossed kilometres of cloud and lost most of itself on the
          // way: the mass goes dark, in the shade's color \u2014 a blue-grey by day, a
          // violet-grey once the afterglow tints the sky light. Only the rim,
          // where the silhouette thins and the light has little cloud left to
          // cross, blazes in the sun's own color, hottest right by the disc. A
          // tower over a low sun used to come out the same lavender-white as one
          // across the sky from it, and read as a translucent veil for being too
          // light to stand in front of anything.
          if (backT > 0.0) {
            // how much cloud the light crossed: the most deep inside the
            // silhouette, low down, and least where a fold or a gap thins it
            float through = smoothstep(0.05, 0.80, depthIn)
                          * clamp(0.62 - rec * 0.30 + depth * 0.35, 0.0, 1.0);
            vec3 dark = (shade * mix(0.95, mix(0.55, 0.66, side), through) + moon * 0.3) * gain;
            // the florets still show: the side of each turned toward the sun
            // across the face catches what comes round and through its thin
            // margin, the side turned away and the folds between them stay
            // darker still. (Left out, a tower against the sun was a smooth
            // dark cut-out with a glowing outline \u2014 the putty again, only
            // darker)
            float toSun = dot(n.xy, vec2(lt, lu)) / max(lat, 1e-3);
            dark *= mix(0.84, 1.16, smoothstep(-0.45, 0.60, toSun)) * (1.0 + (wisp - 0.5) * 0.10) * mix(0.72, 1.0, ao);
            float fwd = exp(-sunAng * 5.0);
            // the rim is read off the field, not the alpha: the alpha's ramp is
            // a pixel or two wide, and a lining only that wide never shows. Not
            // the depth the rest reads, either \u2014 the lining belongs all the way
            // down the flanks, where that is lifted solid \u2014 and half of it the
            // bare envelope, so the lobes' swellings don't print as dark spots
            // across a glowing margin
            float rimW = 1.0 - smoothstep(0.0, 0.22, mix(envT, field, 0.5));
            rimW *= rimW * mix(0.70, 1.0, fwd);
            // (and broken up by the florets as the body is: brightest along
            // the side of each turned to the sun, dimmed in the folds \u2014 read
            // as one even glow, the lining over a broad head was an
            // airbrushed band)
            rimW *= mix(0.55, 1.0, smoothstep(-0.45, 0.60, toSun)) * mix(0.70, 1.0, ao);
            // With the sun round to the side the lining keeps to the edge that
            // faces it: the far edge has the whole tower between it and the
            // sun, and a lining all round read as a cut-out lit from behind
            float edgeS = dot(normalize(nB.xy + vec2(1e-4, 0.0)), vec2(lt, lu) / max(lat, 1e-3));
            rimW *= mix(1.0, smoothstep(-0.15, 0.70, edgeS), side);
            // and right over the disc even the thick of it lets a little through
            dark += cloudSun * fwd * fwd * 0.25 * (1.0 - through * 0.7);
            vec3 bcol = mix(dark, rimC * (1.7 + 0.8 * fwd), rimW);
            // and the flank turned toward the sun takes it straight: gold-orange
            // over the shade, as hard against the body as a raking sun makes
            // it. How far round the face is turned is read as the front-lit
            // shading reads it, so the lit flank runs on into the front-lit
            // tower without a seam as the sun comes round
            // (and along each lobe's sunward margin, a crescent, the way a
            // ball lit from behind and to the side is)
            // (judged off the tower's turn and its middle lobes alone, nB,
            // not the florets: it is the flank that turns to the sun, and
            // read off every floret's tilt one on the shaded face that
            // happened to lean sunward lit up alone, a gold blot on the dark
            // wall)
            float flank = side * max(smoothstep(0.45, 0.85, smoothstep(-0.32, 0.48, dot(nB, sunT))),
                                     margin * smoothstep(0.05, 0.45, facing));
            vec3 litF = (shade * 0.35 + sunL * (0.80 + 0.40 * facing) + moon * 0.3) * gain;
            bcol = mix(bcol, litF, flank * (1.0 - rimW));
            tcol = mix(tcol, bcol, backT);
          }
          // in severe weather the cumulonimbus itself sits inside the storm.
          // leaving it bright here makes a pure-white cloud float in a leaden
          // sky. Pull it toward the same leaden grey as the other layers.
          tcol = mix(tcol, leaden, gloom * 0.85);
          tcol += flash * vec3(0.75, 0.80, 1.0) * 0.55;

          // \u2500\u2500 Aerial perspective \u2500\u2500
          // A tower stands tens of kilometres off, behind that much air, and
          // the air scatters the sky's light into the line of sight: the base
          // loses contrast and takes on the horizon's color, while the head,
          // seen through thinner air, stays crisp. That is what lets a real
          // cumulonimbus sit *in* its sky rather than in front of it. But the
          // air only veils the tower \u2014 it does not make it see-through: the
          // thing is kilometres thick and shows nothing of the sky behind it,
          // so this is a blend toward the air's color, not a cut in the alpha.
          // The air's color is the sky's own in this direction, without the
          // clouds and lights laid on it; toward a low sun, the glow of its
          // forward-scattered light. The path through the low air grows as
          // 1/sin(elevation), and with the distance \u2014 a tower that stands
          // small is a far one; haze thickens it only a little, since the haze
          // wash at the end already paints the air's own color over everything
          vec3 airCol = skyWeather(airSky, dayF, gloom);
          airCol = mix(airCol, mix(ambient, cloudSun, mix(0.55, 0.30, side)) * gain, backT);
          float far = mix(1.6, 1.0, smoothstep(0.20, 0.60, max(topL, skTop - baseY)));
          // (and a storm further off is behind more air \u2014 but mostly at its
          // foot. The haze is a layer near the ground: the line of sight to
          // a tower's head climbs out of it, crossing about as much of it
          // however far off the tower stands, while the sight line to its
          // base runs through it all the way. So a storm a hundred
          // kilometres off still stands white over a foot sunk in the haze)
          float airD = mix(pow(cbS, 0.6), 1.0, smoothstep(baseY, ceilN, ty));
          float air = 1.0 - exp(-(0.35 + 0.40 * u_haze) * 0.12 * far * airD / max(rd.y, 0.02));
          // Against the sun the air's color is the glow round the disc, far
          // brighter than the tower, and a far storm's foot, deep in the haze,
          // went all the way to it: the silhouette sank into a bright band.
          // Haze in front of a dark mass lends it some of the sky's light; it
          // does not turn it into the sky. Nor is all of that air lit: a tower
          // between the eye and the sun throws its shadow forward through the
          // air in front of it, toward the eye, and air in shadow scatters only
          // the sky's light. Round to the side the sky beyond is the bright
          // sunset's and the body the shade's, and washed as far as straight
          // against the sun it went back to the pale lavender
          air = mix(air, min(air * mix(1.0, 0.55, side), 0.55), backT);
          // and the margin is thin cloud, behind as much air as the rest
          // but with less of itself to show through it: the air's color
          // takes more of it \u2014 a paler, hazier rim where the edge is soft,
          // paler still between its strands; against the sun, the glow of
          // the light it lets through. Further off, more so: what is left
          // of a far storm's margins is mostly the air in front of them.
          // (A rim only: spread further in it veiled whole florets, which
          // read as glass)
          float thinM = (1.0 - smoothstep(0.0, 1.5, te)) * (0.30 + 0.70 * sv) * (0.7 + 0.6 * smoothstep(0.35, 0.80, fr));
          air += (1.0 - air) * thinM * 0.15 * (1.0 + smoothstep(1.0, 3.5, cbS));
          tcol = mix(tcol, airCol, air);
          cbMask = clamp(m, 0.0, 1.0);
          OVERM(tcol, cbMask, MV_AZ(0.15));
          cbCol = tcol;
          cbBack = backT;
        }
      }
    }
#endif
    // and the anvil's near side, over the tower's head
    if (anvA > 0.001) {
      OVERM(anvCol, anvA * anvNear, MV_AZ(0.15));
      cbCol = cbMask > 0.0 ? mix(cbCol, anvCol, anvA * anvNear) : anvCol;
      cbBack = max(cbBack, backI);
      cbMask = max(cbMask, anvA * anvNear);
    }
`;var rainbow_default2="vec2 shaftGrain(float a, float y) {\n  vec2 d = vec2(sin(a), cos(a));\n  float sheets = vnoise(d * (12.0 + y * 1.6) + vec2(3.1, u_evo * 0.08));\n  float streaks = vnoise(d * (38.0 + y * 2.6) + vec2(0.0, u_evo * 0.20)) * 0.65\n                + vnoise(d * (83.0 + y * 4.5) + vec2(5.3, 1.7 - u_evo * 0.35)) * 0.35;\n  return vec2(sheets, streaks);\n}\n\n// One wavelength's color, 400..700 nm in seven steps, each channel scaled so\n// the seven sum to white: light spread evenly across them adds back up to\n// the sunlight it came from\nvec3 waveColor(int i) {\n  if (i == 0) return vec3(0.30, 0.00, 0.55) / vec3(2.95, 2.10, 1.95);\n  if (i == 1) return vec3(0.05, 0.10, 0.90) / vec3(2.95, 2.10, 1.95);\n  if (i == 2) return vec3(0.00, 0.60, 0.45) / vec3(2.95, 2.10, 1.95);\n  if (i == 3) return vec3(0.35, 0.90, 0.05) / vec3(2.95, 2.10, 1.95);\n  if (i == 4) return vec3(1.00, 0.45, 0.00) / vec3(2.95, 2.10, 1.95);\n  if (i == 5) return vec3(0.90, 0.05, 0.00) / vec3(2.95, 2.10, 1.95);\n  return vec3(0.35, 0.00, 0.00) / vec3(2.95, 2.10, 1.95);\n}\n// The light the raindrops send back at angle a (degrees from the point\n// opposite the sun). Each wavelength has its own bow, a little further out\n// the redder it is, and every one of them is a bright edge with a tail of\n// light toward the inside \u2014 so the colors are not bands laid side by side\n// but bows overlapping, smeared by the half degree of the sun's disc, and\n// inside the primary they add back up to a whitish glow. The secondary is the\n// same turned over: wider, fainter, red on the inside, its tail outside\nvec3 bowLight(float a) {\n  vec3 c = vec3(0.0);\n  for (int i = 0; i < 7; i++) {\n    float f = float(i) / 6.0;                     // 0 violet .. 1 red\n    float a1 = 40.4 + f * 2.0;                    // primary: 40.4\xB0 violet .. 42.4\xB0 red\n    float d1 = a - a1;\n    float p = exp(-d1 * d1 / 0.36) + (d1 < 0.0 ? 0.40 * exp(d1 / 2.5) : 0.0);\n    float a2 = 53.6 - f * 3.2;                    // secondary: 50.4\xB0 red .. 53.6\xB0 violet\n    float d2 = a - a2;\n    float q = exp(-d2 * d2 / 0.50) + (d2 > 0.0 ? 0.25 * exp(-d2 / 2.5) : 0.0);\n    c += waveColor(i) * (p + q * 0.40);\n  }\n  return c;\n}\n";var stars_default2=`// the celestial frame: the sky's turn. u_toEq takes a horizon direction (x east, y up, z north) to the J2000 equatorial one (x toward RA 0, y RA 90, z the
// celestial pole): the transpose of the stars' horizon matrix (when.ts: precession, sidereal time and latitude in one). Every procedural layer (the Milky Way,
// the grain) is read in that frame, so it turns with the catalogue's stars. Each program that includes this sets it.
uniform mat3 u_toEq;
const float STAR_LUM = 2.5; // how much the display's headroom the stars' light is lifted by
vec2 starGrid(vec3 d) {
  vec3 a = abs(d);
  if (a.x >= a.y && a.x >= a.z) return d.zy / a.x + vec2(d.x > 0.0 ? 11.0 : 23.0, 0.0);
  if (a.y >= a.z)               return d.xz / a.y + vec2(d.y > 0.0 ? 37.0 : 53.0, 0.0);
  return d.xy / a.z + vec2(d.z > 0.0 ? 71.0 : 97.0, 0.0);
}

// A star's disc, never narrower than a pixel of the sky's target (drawn at a scale, then
// stretched to the screen): a disc under a pixel falls between pixel centres and blinks
// as the view turns (0.7 was not enough at the widest zoom). Wider by r'/r, so dimmer by (r/r')^2:
// the same total light. The pixel's size in cells needs no derivatives (WebGL1):
// the view's pixel angle, times the grid's cells per radian (n, stretched by 1/major^2
// towards a cube face's edge).
float starDisc(float d, float r, float n, vec3 rd, float pxAngle) {
  vec3 a = abs(rd);
  float m = max(a.x, max(a.y, a.z));
  float w = max(r, 1.0 * n * pxAngle / (m * m));
  float k = r / w;
  return smoothstep(w, 0.0, d) * k * k;
}


/**
 * The Milky Way, as a band along the real galactic plane, in the celestial frame (u_toEq), so it turns with the stars.
 *
 * The galactic pole is the North Galactic Pole (J2000 RA 192.859 deg, Dec +27.128), and the longitude runs from the Galactic Centre (RA 266.405 deg,
 * Dec -28.936, in Sagittarius): the bulge swells there. The profile, structure, rift and glow are the look this band always had.
 *
 * Returns additive light, which is only correct because the composite is linear
 * now: a faint band over a near-black sky is exactly the case where adding in
 * gamma-encoded values goes wrong.
 */
float milkyWayBand(vec3 rd, float amt, out float bulgeOut, out float riftOut,
                   out float glowOut, out float baseOut, bool grainOnly) {
  bulgeOut = 0.0;
  riftOut = 0.0;
  glowOut = 0.0;
  baseOut = 0.0;
  if (amt < 0.001) return 0.0;
  vec3 eq = u_toEq * rd;
  // galactic axes in J2000 equatorial coordinates: the pole, the Galactic Centre's direction, and the one a quarter turn on (longitude 90)
  const vec3 POLE = vec3(-0.867670, -0.198070, 0.455980);
  const vec3 e1 = vec3(-0.054878, -0.873439, -0.483831);
  const vec3 e2 = vec3(0.494103, -0.444829, 0.746987);
  float lat = asin(clamp(dot(eq, POLE), -1.0, 1.0));

  // a coordinate running ALONG the band (galactic longitude), so structure can be stretched the way
  // a galaxy's is instead of being isotropic blobs
  float lon = atan(dot(eq, e2), dot(eq, e1));

  // The galactic-centre bulge: the band is not uniform along its length \u2014 one
  // stretch swells wide and bright, and the rest thins away from it. Chord
  // distance (2 sin(dl/2)) keeps the falloff periodic in lon with no seam.
  // the bulge is at galactic longitude 0: the Galactic Centre.
  float dl = 2.0 * sin(0.5 * lon);
  float bulge = exp(-dl * dl * 2.2);
  bulgeOut = bulge;

  // width swells around the bulge (smaller exponent = wider profile) and the
  // whole band brightens there
  float w = mix(1.45, 0.70, bulge);
  float band = exp(-lat * lat * 30.0 * w) * 0.62 + exp(-lat * lat * 6.0 * w) * 0.38;
  band *= 0.40 + 1.05 * bulge;
  // the SMOOTH band, before the star-cloud structure and the dust: the star
  // grain follows this. Real star density varies gently along the band \u2014 the
  // patchiness the eye sees is absorption, which the rift term carries \u2014 and
  // driving the grain off the structured value instead punches holes of
  // missing stars into every dip of the glow
  baseOut = band * amt;
  if (grainOnly && baseOut < 0.02) return 0.0; // the grain is nothing out here: skip the clouds and the dust

  // star clouds: two octaves, stretched along the band
  vec2 q = vec2(lon * 2.6, lat * 7.0);
  if (!grainOnly) {
    float structure = fbm4(q) * 0.62 + fbm(q * 3.4) * 0.38;
    band *= 0.30 + 1.25 * structure;
  }

  // Dust, three scales. All of it lives close to the plane, so skip the whole
  // stack for the wide faint skirts of the profile.
  if (abs(lat) < 0.45) {
    // the Great Rift: one long dark lane running along the band past the bulge,
    // wandering off-axis, its width and depth uneven along its length. This is
    // deliberately a path in (lon, lat), not a threshold on isotropic noise \u2014
    // that is what keeps it reading as a rift and not as blobs. A second,
    // finer wobble roughens the shoulders so the edge reads torn, not drawn.
    float riftPath = (fbm2(vec2(lon * 1.1, 2.7)) - 0.5) * 0.24
                   + (fbm2(vec2(lon * 6.3, 4.4)) - 0.5) * 0.055;
    float riftHalf = 0.035 + 0.060 * fbm2(vec2(lon * 1.7, 8.9));
    float rp = (lat - riftPath) / riftHalf;
    float riftDepth = smoothstep(0.04, 0.50, bulge)
                    * (0.45 + 0.55 * fbm2(vec2(lon * 2.3, 15.1)));
    // exported: the dust sits in FRONT of the star field, so the star layers
    // multiply this in \u2014 a rift that only dims the glow floats behind the
    // stars. Faded with amt (saturating well below full) or the rift-hidden
    // stars would pop back the instant the Milky Way crosses zero
    riftOut = exp(-rp * rp) * riftDepth * min(amt * 2.0, 1.0);
    band *= 1.0 - 0.85 * riftOut;
    if (grainOnly) return 0.0; // the grain wants the smooth profile and the rift, nothing else

    // Several soft irregular mid-scale lanes, not one drawn line \u2014 and their
    // latitude sheared by a longer noise so they cross the band at shifting
    // angles instead of stacking into corduroy parallel to it
    float laneLat = lat + (fbm2(vec2(lon * 3.1, 7.7)) - 0.5) * 0.16;
    float dust = fbm(vec2(lon * 1.9, laneLat * 5.5) + 11.0);
    float lanes = smoothstep(0.40, 0.66, dust) * smoothstep(0.20, 0.02, abs(laneLat));
    band *= 1.0 - 0.42 * lanes;

    // small-scale mottling, sheared against the band axis for the same reason:
    // the patchiness that keeps the bright parts from reading as an airbrush
    float mott = smoothstep(0.46, 0.80, fbm(vec2(lon * 4.6 + lat * 2.2, lat * 14.0) + 31.0))
               * smoothstep(0.28, 0.05, abs(lat));
    band *= 1.0 - 0.50 * mott;
  }

  // the bulge as light, not only as width: a broad band-shaped swelling for the
  // glow pass to add in the core color. Rift-cut here so it cannot fill the
  // dark lane back in
  glowOut = bulge * bulge * exp(-lat * lat * 7.0) * (1.0 - 0.75 * riftOut) * amt;

  return max(band, 0.0) * amt;
}



// The fine star grain (the second and third grids: the resolved crowd and the sand of the star clouds), ungated, linear: the band's own
// grain only. deep (0..1) is how dark the site is, mwBase and mwRift the band's smooth profile and its rift (milkyWayBand). The water's
// reflection takes it through starLight; the sky takes it from the crisp pass at the canvas's pixels (stars.ts), not from the sky's target.
vec3 starGrain(vec3 rd, float deep, float mwBase, float mwRift, float pxAngle) {
  vec3 light = vec3(0.0);
  if (deep <= 0.0) return light;
  rd = u_toEq * rd; // the celestial frame: the grain turns with the sky
  vec2 sg2 = starGrid(rd) * 158.0;
  vec2 cell2 = floor(sg2);
  float sr2 = hash12(cell2 + 19.19);
  vec2 off2 = (vec2(hash12(cell2 + 5.1), hash12(cell2 + 9.7)) - 0.5) * 0.88;
  float d2 = length(fract(sg2) - 0.5 - off2);
  float mag2 = pow(sr2, 6.0);
  // how far down the population this site+direction reaches: the band shows
  // most of it, the dark sky beside it a decent fraction
  // in-band reach tops out near half the cells: any denser and the grains
  // sit inside each other's contrast radius and fuse into a plateau
  // the band term starts a little above the profile's skirt, so the deep
  // wings do not smear the band's density gain over the whole sky
  float reach = deep * (0.16 + 0.46 * clamp(mwBase * 1.2 - 0.10, 0.0, 1.0))
              * (1.0 - 0.60 * mwRift);
  float c2 = pow(1.0 - 0.88 * reach, 6.0);
  float shows2 = smoothstep(c2 * 0.6, c2 * 1.9 + 0.003, mag2);
  float m2 = clamp((mag2 - c2) / max(1.0 - c2, 0.2), 0.0, 1.0);
  // small and dim on purpose: these read as texture between the resolved
  // stars, not as a second population of discs
  // radius floor: cells are ~6px, so anything under ~0.12 cell radius
  // starts skipping pixel centers and the population thins out unseen
  float radius2 = mix(0.15, 0.26, m2);
  // brightened inside the band \u2014 the cutoff has no depth left to give at a
  // dark site, so the density contrast is carried by amplitude \u2014 and cut
  // by the Rift, which stands in front of these stars too. The boost is
  // moderate on purpose: pushed harder, the grains merge into a texture
  // and stop reading as stars at all
  float amp2 = mix(0.06, 0.42, m2 * m2) * deep
             * (1.0 + 1.6 * clamp(mwBase - 0.08, 0.0, 1.2)) * (1.0 - 0.75 * mwRift)
             * smoothstep(0.02, 0.2, mwBase); // the band's own grain only: no invented stars elsewhere
  float star2 = starDisc(d2, radius2, 158.0, rd, pxAngle) * amp2 * shows2;
  vec3 tint2 = L(mix(vec3(0.84, 0.89, 1.0), vec3(1.0, 0.93, 0.87), fract(sr2 * 53.0)));
  light += tint2 * star2 * STAR_LUM;

  // Third grid, band-only: the near-continuous sand of the star clouds.
  // One dim, half-resolved star per finer cell; the sky outside the band
  // never evaluates it, and the default sky never reaches here at all
  float band3 = deep * clamp(mwBase * 1.1 - 0.12, 0.0, 1.0) * (1.0 - 0.85 * mwRift);
  if (band3 > 0.0) {
    vec2 sg3 = starGrid(rd) * 258.0;
    vec2 cell3 = floor(sg3);
    float sr3 = hash12(cell3 + 41.7);
    vec2 off3 = (vec2(hash12(cell3 + 13.1), hash12(cell3 + 27.9)) - 0.5) * 0.86;
    float d3 = length(fract(sg3) - 0.5 - off3);
    float mag3 = pow(sr3, 4.0);
    // visible fraction is 0.30*band3 exactly (the pow4 cancels against the
    // mag3 distribution): a third of the cells lit keeps the grains
    // separable \u2014 at 90% they fuse into a plateau and stop reading as stars
    float c3 = pow(1.0 - 0.40 * min(band3, 1.0), 4.0);
    float shows3 = smoothstep(c3 * 0.6, c3 * 1.9 + 0.003, mag3);
    float m3 = clamp((mag3 - c3) / max(1.0 - c3, 0.25), 0.0, 1.0);
    // radius floor matters: these cells are ~3.6px, so a disc under ~0.2
    // cell radius falls between pixel centers and never draws at all
    // deliberately just under the eye's "one star" threshold: this layer is
    // the sand between the countable stars, not a third countable class
    float star3 = starDisc(d3, mix(0.22, 0.36, m3), 258.0, rd, pxAngle)
                * mix(0.10, 0.25, m3 * m3) * band3 * shows3
                * (1.0 - 0.78 * mwRift);
    vec3 tint3 = L(mix(vec3(0.86, 0.90, 1.0), vec3(1.0, 0.94, 0.88), fract(sr3 * 37.0)));
    light += tint3 * star3 * STAR_LUM;
  }
  return light;
}

// How much of a star's light gets through at a pixel of elevation h (0 horizon, 1 zenith), as the sky lets it: the night, cloud and gloom
// (gate) and the skyline's swallowing of the lowest ones. The sky writes it into its target's alpha; the crisp star pass multiplies by it.
float starKeep(float h, float gate, float bortle) {
  float deep = clamp((6.0 - bortle) / 5.0, 0.0, 1.0);
  return gate * smoothstep(mix(0.02, -0.02, deep), mix(0.16, 0.05, deep), h);
}

// real: the catalogue's stars at this pixel (stars.ts draws them into a texture each frame; linear light, tinted by B-V, before the gates)
// THE star function: the sky draws it and the water reflects it (water.frag.glsl), so a reflection shows every star, the finer layers and the Milky Way.
// rd: the direction (x east, y up, z north); h: its elevation over the quarter turn (0 horizon, 1 zenith); gate: the night, cloud and gloom
// that let stars through (0 none); bortle and milkyWay: the site's sky and the band's strength; time: seconds; pxAngle: radians a pixel spans.
// Returns linear light; wide is how far it reaches past sRGB, mwGate the gate the Milky Way and the aurora share.
vec3 starLight(vec3 rd, vec3 real, float h, float gate, float bortle, float milkyWay, float time, float pxAngle, bool grain, out float wide, out float mwGate) {
  vec3 light = vec3(0.0);
  wide = 0.0;
  // The Milky Way is a star cloud, not luminous fog: it reaches deeper into the
  // field where the band runs, and most of its brightness arrives as resolved
  // stars. The diffuse term below is only the unresolved remainder.
  // how far below the suburban default this site sits: gates every
  // dark-sky-only term, so Bortle 6 and up stay exactly the sky this has
  // always drawn
  float deep = clamp((6.0 - bortle) / 5.0, 0.0, 1.0);
  float mwBulge; float mwRift; float mwGlow; float mwBase;
  float mwHere = milkyWayBand(rd, milkyWay, mwBulge, mwRift, mwGlow, mwBase, false);

  // atmospheric extinction: near the skyline stars redden and dim rather
  // than switching off (the suburban horizon keeps its old hard fade)
  vec3 tint = mix(vec3(1.0), vec3(0.95, 0.72, 0.52), deep * smoothstep(0.30, 0.02, h));
  // stars reach the skyline at a dark site; under light pollution the
  // horizon dome still swallows the lowest ones (0.16 is the old suburban
  // behavior, kept exactly)
  // the lower edge dips below the horizon at a dark site, so the grain meets
  // the skyline instead of stopping on a visible line just above it
  float horizonGate = smoothstep(mix(0.02, -0.02, deep), mix(0.16, 0.05, deep), h);
  vec3 seen = real * tint * gate * horizonGate;
  light += seen * STAR_LUM;
  // a star's blue or amber is genuinely outside sRGB \u2014 the strongest claim here
  wide = max(wide, min(max(seen.r, max(seen.g, seen.b)), 1.0) * 0.9);

  // the Milky Way shares the star field's occlusion exactly \u2014 same night, same
  // cloud, same gloom \u2014 so it is gated here rather than duplicating all of it
  mwGate = gate * horizonGate;
  float mw = mwHere * mwGate;

  // \u2500\u2500 Second, finer star layer: the unresolved-into-resolved crowd \u2500\u2500
  // One star per cell tops out the density the main grid can reach, and a real
  // dark-sky band is grain, not a ceiling. A denser grid of small faint stars
  // fills in underneath: thickest inside the band, spreading over the whole
  // sky as the site darkens. Scaled by deep so it is *exactly* zero at Bortle
  // 6 and up \u2014 the default sky never pays for it or shows it \u2014 and fades in
  // continuously below.
  if (grain) light += starGrain(rd, deep, mwBase, mwRift, pxAngle) * mwGate;

  if (mw > 0.0001) {
    // Colour follows the band's own structure: lavender through the body of
    // the band, pink-magenta where the bulge swells (reddened by its own
    // dust), blue out along the thin reaches \u2014 the hue map of a long-exposure
    // photograph, carried well below photographic saturation. Light pollution
    // then does what it does to everything \u2014 washes the colour out and pulls
    // it toward the sky glow \u2014 so the same slider that thins the stars also
    // drains the band.
    vec3 core = vec3(1.00, 0.62, 0.80);        // the bulge, reddened by its own dust
    vec3 body = vec3(0.63, 0.54, 0.94);        // the band's lavender midriff
    vec3 edge = vec3(0.38, 0.52, 1.00);        // hot young stars out along the arms
    float dens = clamp(mwHere / max(milkyWay, 1e-4), 0.0, 1.0);
    vec3 mwCol = mix(edge, body, smoothstep(0.03, 0.40, dens));
    mwCol = mix(mwCol, core, mwBulge * smoothstep(0.20, 0.75, dens));
    float wash = clamp((bortle - 2.0) / 5.0, 0.0, 1.0);
    mwCol = mix(mwCol, vec3(0.74, 0.75, 0.70), wash * 0.8);
    // Only the unresolved remainder \u2014 the stars carry the rest. Kept low, and
    // weighted toward the dense parts, so it does not flatten into fog.
    light += L(mwCol) * mw * (0.30 + 0.70 * dens) * 0.050;
    // the bulge carried as luminance too, so the swelling reads as light and
    // not only as width (rift-cut inside milkyWayBand)
    light += L(mix(core, vec3(0.74, 0.75, 0.70), wash * 0.8)) * mwGlow * mwGate * 0.047;
    wide = max(wide, mw * 0.22);
  }
  return light;
}
`;var TURRET_SLOTS=512;var PROFILE_SAMPLES=1024;var PROFILE_ROW=4;var TURRET_ROWS=PROFILE_ROW+2*(PROFILE_SAMPLES/TURRET_SLOTS);var TOWER_TURRETS=40;var SKIRT_TURRETS=72;var CB_LAG=.25;function cbScale(d){return Math.exp(.8515*(Math.exp(2.585*(d-.65))-1))}function cbClock(evo){return evo*.12}var lattice=null;function vnoise(x,y){let l=lattice;if(!l){const b2=noiseLattice();l=lattice=new Float64Array(b2.length);for(let i=0;i<b2.length;i++)l[i]=b2[i]/255}const ix=Math.floor(x),iy=Math.floor(y);let fx=x-ix,fy=y-iy;fx=fx*fx*(3-2*fx);fy=fy*fy*(3-2*fy);const x0=ix&255,x1=ix+1&255;const y0=(iy&255)<<8,y1=(iy+1&255)<<8;const a=l[y0+x0],b=l[y0+x1];const c=l[y1+x0],d=l[y1+x1];const lo=a+(b-a)*fx,hi=c+(d-c)*fx;return lo+(hi-lo)*fy}function fbm4(x,y){let s=0,w3=.5;for(let o=0;o<4;o++){s+=w3*vnoise(x,y);x=x*2.03+17.3;y=y*2.03+9.1;w3*=.5}return s}function rowCenter(id,n,seed){const nI=Math.floor(n),nf=n-nI;const jit=(hash12(id,seed)-.5)*.4;return id>nI-.5?nI+nf*(.5+jit):id+.5+jit}var smoothstep2=(a,b,x)=>{const t=Math.min(Math.max((x-a)/(b-a),0),1);return t*t*(3-2*t)};function cbReach(rise){return(Math.sqrt(1+2.4*Math.max(rise-1,0))-1)/1.2}function cbShape(y,ceil){const hs=ceil*1.1;const x=y*.7;const u=1-Math.min(x/hs,1);return hs*(1-u*u)+.25*Math.max(x-hs,0)}function stormAmount(cumulonimbus,rain,snow,wind){const gloom=Math.min(Math.max(Math.max(rain,Math.max(snow*.5,wind*.7)),0),1);return Math.max(cumulonimbus,.3)*(1-gloom*.6)}function put(out,o,v){const q=Math.round(Math.min(Math.max(v,0),1)*65025);const hi=Math.floor(q/255);out[o]=hi;out[o+1]=q-hi*255}var lastLayout=null;function turretLayout(sc){if(lastLayout?.scale===sc)return lastLayout.rows;const rows=[[TOWER_TURRETS,0],[SKIRT_TURRETS,17]].map(([n0,seed])=>{const n=n0*sc,nI=Math.floor(n),nf=n-nI;const s2=Math.fround(seed+3.1),s3=Math.fround(seed+7.7),s5=Math.fround(seed+5.3);const cells=[];const count=Math.min(Math.ceil(n)+1,TURRET_SLOTS);for(let id=0;id<count;id++){const ak=rowCenter(id,n,seed)*2*Math.PI/n;const h2=hash12(id,s2),h3=hash12(id,s3),h5=hash12(id,s5);const part=id>nI-.5,jit=(hash12(id,seed)-.5)*.4;cells.push({x:Math.sin(ak)*.85*sc,y:Math.cos(ak)*.85*sc,center:part?nf*(.5+jit):.5+jit,weight:part?smoothstep2(0,.6,nf):1,rate:.7+.6*h2,phase:h3*6.2831853,breadth:Math.round(h2*255),depth:Math.round(h5*255)})}return cells});lastLayout={scale:sc,rows};return rows}function turretTable(distance,evo,amount2=.3,out=new Uint8Array(TURRET_SLOTS*TURRET_ROWS*4)){const sc=cbScale(distance);const clock2=cbClock(evo);const ox=17.3,oy=9.1;const gain=1.05+1.35*amount2,ceil=.44+.11*amount2;const skGain=.2*(.6+.4*amount2)*smoothstep2(.02,.2,amount2);const rows=turretLayout(sc);for(let row2=0;row2<rows.length;row2++){const cells=rows[row2];const live=evo*.35*(row2===0?1:1.3);for(let id=0;id<cells.length;id++){const cell=cells[id];const qx=cell.x,qy=cell.y+clock2;const x1=qx*2.03+ox,y1=qy*2.03+oy;const coarse=.5*vnoise(qx,qy)+.25*vnoise(x1,y1);let top;if(row2===0){const o2=id*4;const x2=x1*2.03+ox,y2=y1*2.03+oy;const fine=.125*vnoise(x2,y2)+.0625*vnoise(x2*2.03+ox,y2*2.03+oy);const py=qy-CB_LAG,py1=py*2.03+oy;const past=.5*vnoise(qx,py)+.25*vnoise(x1,py1);put(out,o2,coarse+fine);put(out,o2+2,past+fine);const rk=Math.pow(Math.max(coarse+fine-.42,0)*4.6,1.5)*gain+.25;top=cbShape(cbReach(rk),ceil)}else{top=smoothstep2(.35,.47,coarse+.094)*skGain}const yk=top*(.74+.26*(.5+.5*Math.sin(live*cell.rate+cell.phase)))*cell.weight;const o=((row2+1)*TURRET_SLOTS+id)*4;put(out,o,yk*.5);put(out,o+2,cell.center);const oh=(3*TURRET_SLOTS+id)*4+row2*2;out[oh]=cell.breadth;out[oh+1]=cell.depth}}stormProfile(sc,clock2,out);return out}var PROFILE_NOW=new Float64Array(PROFILE_SAMPLES);var PROFILE_DIR=new Float64Array(PROFILE_SAMPLES*2);for(let i=0;i<PROFILE_SAMPLES;i++){const a=i*2*Math.PI/PROFILE_SAMPLES;PROFILE_DIR[i*2]=Math.sin(a);PROFILE_DIR[i*2+1]=Math.cos(a)}function put01(out,o,v){const q=Math.round(v*65025);const hi=q/255|0;out[o]=hi;out[o+1]=q-hi*255}function stormProfile(sc,clock2,out){const n=PROFILE_SAMPLES,r2=.85*sc,dir=PROFILE_DIR;const m=PROFILE_NOW;for(let i=0;i<n;i++)m[i]=fbm4(dir[i*2]*r2,dir[i*2+1]*r2+clock2);const at3=(i,ds)=>{const u=i+ds;const j=Math.floor(u),f22=u-j;const j0=j&n-1;return m[j0]+(m[j0+1&n-1]-m[j0])*f22};const per=n/(2*Math.PI);const e1=.08/sc*per,e2=.13/sc*per;const rowA=PROFILE_ROW*TURRET_SLOTS,rowB=rowA+n;for(let i=0;i<n;i++){const now2=m[i];let past=0;if(now2>.39||m[i+n-1&n-1]>.39||m[i+1&n-1]>.39){past=fbm4(dir[i*2]*r2,dir[i*2+1]*r2+clock2-CB_LAG)}let eroded=now2;if(eroded>.42){const l=at3(i,-e1);if(l<eroded)eroded=Math.min(eroded,Math.max(l,at3(i,e1)))}if(eroded>.42){const l=at3(i,-e2);if(l+.06<eroded)eroded=Math.min(eroded,Math.max(l,at3(i,e2))+.06)}put01(out,(rowA+i)*4,now2);put01(out,(rowA+i)*4+2,past);put01(out,(rowB+i)*4,eroded)}}function feedsAnvil(table,distance,amount2){const n=TOWER_TURRETS*cbScale(distance);const count=Math.min(Math.ceil(n)+1,TURRET_SLOTS);const gain=1.05+1.35*amount2;const rise=v=>Math.pow(Math.max(v-.42,0)*4.6,1.5)*gain;for(let id=0;id<count;id++){const o=id*4;const now2=table[o]/255+table[o+1]/65025;const past=table[o+2]/255+table[o+3]/65025;if(Math.max(rise(now2),rise(past))>1.69)return true}return false}var noise=`#define NOISE_INV ${(1/NOISE_SIZE).toFixed(10)}
${noise_default2}`;var VERT=`#version 300 es
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;var TIERS2=[["u_high","vec3",3],["u_mid","vec3",3],["u_low","vec4",4]];var f2=(x,n=10)=>x.toFixed(n);var TABLES=`#define TURRET_SLOTS ${f2(TURRET_SLOTS,1)}
#define TURRET_SLOTS_INV ${f2(1/TURRET_SLOTS)}
#define TURRET_ROWS_INV ${f2(1/TURRET_ROWS)}
#define PROFILE_ROW ${f2(PROFILE_ROW,1)}
#define PROFILE_SAMPLES ${f2(PROFILE_SAMPLES,1)}
#define TOWER_TURRETS ${f2(TOWER_TURRETS,1)}
#define SKIRT_TURRETS ${f2(SKIRT_TURRETS,1)}
`;var BODY=[header_default,basics_default,light_default,noise,camera_default,stars_default2,meteors_default,aurora_default,halos_default,rainbow_default2,clouds_default,cumulonimbus_default,genera_default,parhelia_default,cloudlight_default,gradient_default,setup_default,gradient_default2,stars_default,moon_default,meteors_default2,sun_default,lightning_default,clouds_default2,contrails_default,mid_default,cumulonimbus_default2,volume_default,velum_default,low_default,precipitation_default,stack_default,rays_default,horizon_default,fall_default,bolt_default,rainbow_default,haze_default2,output_default].join("\n");function fragment(mask,storm){let src=BODY;if(mask){let i=0;for(const[name,type,n]of TIERS2){const bits=[...mask.slice(i,i+n)];i+=n;const parts=bits.map((b,k)=>b==="1"?`${name}_.${"xyzw"[k]}`:"0.0");const live=bits.includes("1")?`uniform ${type} ${name}_;
`:"";src=src.replace(new RegExp(`uniform ${type} +${name};[^
]*`),`${live}#define ${name} ${type}(${parts.join(",")})`)}for(const name of["u_contrails","u_aurora"]){const on=mask[i++]==="1";src=src.replace(new RegExp(`uniform float +${name};[^
]*`),on?`uniform float ${name};`:`#define ${name} 0.0`)}}return`#version 300 es
${storm?"#define FEAT_CB\n#define FEAT_CBVOL\n":""}${TABLES}${src}`}var veil_frag_default="#version 300 es\nprecision highp float;\nuniform sampler2D uCol, uDep;\nuniform vec2 uRes;\nuniform vec3 uS, uU, uF, uSnowVel, uSunDir, uSunCol, uK;\nuniform float uFc, uPxAng, uT, uRain, uSnow, uWind, uSnowRun, uDay, uSunVis;\nout vec4 o;\nconst float TAU = 6.2831853;\nconst float RAIN_FAINT = 0.55; // the library's keyframes are read back blurred over a few pixels: its streaks are wider and far fainter than a hairline drawn here\nfloat h12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }\nvec2 hash21(float p) { vec3 p3 = fract(vec3(p) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }\nvec3 hash32(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yxz + 33.33); return fract((p3.xxy + p3.yzz) * p3.zyx); }\nfloat vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h12(i), h12(i + vec2(1, 0)), f.x), mix(h12(i + vec2(0, 1)), h12(i + vec2(1, 1)), f.x), f.y); }\nvec3 lib(vec3 v) { return vec3(v.x, v.y, -v.z); } // the library's +Z is north, the lab's -Z\n\nvec2 snowFlake(vec2 f, vec2 ch, float want, vec4 k, float drawn) {\n  vec3 hv = hash32(ch);\n  float pick = hv.z - (1.0 - want);\n  if (pick < 0.0) return vec2(0.0);\n  vec2 q = f - (0.2 + 0.6 * hv.xy);\n  float size = mix(0.50, 1.0, min(pick / want, 1.0));\n  float rad0 = min(k.x * size, 0.45 / drawn);\n  float rad = max(rad0, k.w);\n  float reach = rad * drawn * 1.13 + 0.08 * k.y;\n  if (dot(q, q) > reach * reach) return vec2(0.0);\n  vec3 hs = hash32(ch + 5.3);\n  if (k.y > 0.0) {\n    float ph = uT * (0.9 + 1.5 * hs.x) + hs.y * 6.2832;\n    q += vec2(sin(ph), 0.35 * cos(ph * 0.73 + hs.z * 6.2832)) * (0.08 * k.y);\n  }\n  float th = hs.z * 6.2832 + uT * (hs.y - 0.5) * 2.6;\n  vec2 turn = vec2(cos(th), sin(th));\n  q.y /= drawn;\n  vec2 qr = vec2(turn.x * q.x + turn.y * q.y, (turn.x * q.y - turn.y * q.x) * (1.0 + 0.5 * hs.x));\n  float d = length(qr);\n  float edge = rad * (1.0 + 0.12 * k.y * (qr.x * qr.x * qr.x - 3.0 * qr.x * qr.y * qr.y) / (d * d * d + 1e-7));\n  float a = smoothstep(edge, edge * k.z * (rad0 / rad), d);\n  a *= (rad0 * rad0) / (rad * rad) * mix(1.0, 1.0 / drawn, 0.3) * smoothstep(0.0, 0.06, pick);\n  vec2 e = min(f, 1.0 - f);\n  a *= smoothstep(0.0, 0.07, min(e.x, e.y));\n  return vec2(a, a * (0.88 + 0.26 * hs.y));\n}\nvec2 snowLayer(vec2 g, float n, float run, float kk, float on, vec4 k, float drawn) {\n  float y = g.y - run;\n  float row = floor(y);\n  float x = g.x + hash21(row * 1.37 + kk * 13.0).x * 4.0;\n  float col = floor(x);\n  vec2 f = vec2(x - col, y - row);\n  vec2 ch = vec2(mod(col, n), row) + kk * vec2(37.1, 91.7);\n  vec2 c = snowFlake(f, ch, min(on, 1.0), k, drawn);\n  if (on > 1.0) c += snowFlake(f, ch + vec2(19.7, 53.1), on - 1.0, k, drawn);\n  return c;\n}\n\nvoid main() {\n  ivec2 ip = ivec2(gl_FragCoord.xy);\n  vec4 sc = texelFetch(uCol, ip, 0);\n  float dep = texelFetch(uDep, ip, 0).r;\n  vec2 nd = gl_FragCoord.xy / uRes * 2.0 - 1.0;\n  vec3 dv = uF + uS * (nd.x * uK.x) + uU * (nd.y * uK.y);\n  float dl = length(dv); vec3 rn = dv / dl;\n  float distC = 1e9; // along this ray, to the land\n  if (dep < 0.99999) distC = (exp2((dep * 2.0) / uFc) - 1.0) * dl; // the log depth undone: the distance along the view, then along this ray\n  vec3 rl = lib(rn);\n  vec3 disp = sc.rgb; // what is behind: the picture, the sky's included\n  vec3 rgb = sc.rgb;\n\n  if (uRain > 0.001) {\n    float rain = 0.0;\n    float sheetAt = 0.0;\n    for (int i = 0; i < 4; i++) {\n      float fi = float(i), far = fi / 3.0;\n      float t = 60.0 * pow(2.4, fi);\n      float vis = (1.0 - smoothstep(distC * 0.97, distC, t)) * smoothstep(100.0, 140.0, t); // the land in front of this layer hides it; walking, only the thin far layers (those are fine); the near streaks are particles\n      if (vis <= 0.0) continue;\n      vec3 q = rl; float pxA = uPxAng;\n      float lean = atan(mix(0.06, 1.2, smoothstep(0.3, 1.0, uWind)));\n      vec3 from = vec3(sin(lean), cos(lean), 0.0);\n      float fromY = dot(q, from);\n      float rAz = atan(q.x * from.y - q.y * from.x, q.z);\n      float rEl = asin(clamp(fromY, -1.0, 1.0));\n      float cosEl = sqrt(max(0.0, 1.0 - fromY * fromY));\n      float sheet = vnoise(vec2(rAz * 2.6 + uT * 0.13, rEl * 0.8 + uT * 0.35));\n      float colsV = 60.0 * pow(1.9, fi), dropsV = 1.2 * pow(1.6, fi), speed = 2.6 * pow(1.28, fi), len = 0.45 * pow(0.85, fi), wide = 2.2 * pow(0.78, fi);\n      float cols = floor(TAU / 0.88 * colsV);\n      float gx = rAz / TAU * cols;\n      float colId = mod(floor(gx), cols) + fi * 57.0;\n      vec2 hc = hash21(colId * 1.37 + fi * 91.0);\n      float cyc = rEl / 0.88 * dropsV + uT * speed * (0.8 + 0.4 * hc.x) + hc.y * 13.0;\n      float drop = fract(cyc);\n      vec2 hp = hash21(colId * 2.71 + floor(cyc) * 7.31 + fi * 3.1);\n      float there = step(1.0 - min((0.10 + 0.72 * uRain) * mix(0.55, 1.0, far), 0.55), hp.x);\n      there *= step(fract(hc.x * 23.7 + hc.y * 5.1), cosEl);\n      float colA = TAU / cols * max(cosEl, 0.3);\n      float hw = max(wide * (0.86 / 720.0), pxA * 2.5) * 0.5 / colA;\n      float x = abs(fract(gx) - 0.5 - (hp.y - 0.5) * (1.0 - 2.0 * hw));\n      float line = smoothstep(hw, hw * 0.15, x);\n      float l = len * (0.6 + 0.8 * fract(hp.x * 17.3));\n      float streak = smoothstep(l, 0.0, drop) * smoothstep(0.0, 0.012, drop);\n      rain += vis * there * line * streak * RAIN_FAINT * mix(0.40, 0.80, far) * (0.35 + 1.0 * fract(hp.y * 31.7)) * mix(1.0, 0.5 + sheet, far);\n    }\n    vec3 glint = mix(vec3(0.26, 0.29, 0.36), vec3(0.80, 0.84, 0.90), uDay);\n    float over = smoothstep(-0.06, 0.06, dot(disp - glint, vec3(0.30, 0.59, 0.11)));\n    vec3 c = mix(max(glint, disp), disp * 0.84, over);\n    float w = clamp(rain, 0.0, 1.0) * (0.28 + 0.32 * uRain) * smoothstep(0.0, 0.02, uRain);\n    rgb = rgb * (1.0 - w) + c * w;\n  }\n\n  if (uSnow > 0.001) {\n    vec2 sq = rl.xz / (1.0 + max(rl.y, -0.4));\n    vec2 gp = sq * 2.0 + vec2(uT * 0.45, uT * 0.12);\n    float airA = vnoise(gp) - 0.5;\n    float airB = vnoise(gp * 1.13 + vec2(31.7, 11.3)) - 0.5;\n    float squall = vnoise(sq * 1.3 + vec2(uT * 0.045 + 5.0, 2.0 - uT * 0.011));\n    float spd = length(uSnowVel);\n    vec3 vd = uSnowVel / spd;\n    vec3 tone = mix(vec3(0.52, 0.55, 0.62), vec3(0.97, 0.98, 1.0), uDay) * mix(1.0, 0.92, smoothstep(0.02, 0.80, rl.y));\n    vec2 acc = vec2(0.0);\n    float radius = 0.20 * mix(0.70, 1.0, uSnow);\n    float fill = (0.08 + 0.90 * uSnow + uSnow * uSnow * uSnow) * mix(1.30, 0.65, uSnow);\n    float swing = (0.14 + 0.08 * uWind) / TAU;\n    for (int i = 0; i < 6; i++) {\n      float fi = float(i);\n      vec3 q = rl; float pxA = uPxAng, t;\n      float along = clamp(dot(q, vd), -0.9998, 0.9998);\n      float off = sqrt(1.0 - along * along);\n      vec2 mp = vec2(atan(q.x * vd.y - q.y * vd.x, q.z), 0.5 * log((1.0 + along) / (1.0 - along))) / TAU;\n      float lod = 0.5 - 2.4067 * log(off);\n      float lodI = min(floor(lod), 4.0), lodF = lod - lodI;\n      float across = spd * pow(off, 0.4);\n      float drawn = 1.0 + 0.20 * across + 0.90 * max(across - 1.15, 0.0);\n      float cols = 84.0 * pow(1.5152, fi - lodI);\n      float vA = 0.34 * pow(0.78, fi - lodI);\n      float px = pxA / (TAU * off);\n      float open = smoothstep(0.02, 0.05, off);\n      float kk = fi - lodI, at = fi + lodF;\n      float far = clamp((at - 0.5) * 0.2, 0.0, 1.0);\n      float n = floor(cols + 0.5);\n      float cellPx = px * n;\n      float wt = smoothstep(0.0, 0.5, at) * smoothstep(6.0, 5.5, at) * smoothstep(0.26, 0.12, cellPx) * open;\n      t = 45.0 * pow(1.6, at);\n      wt *= 1.0 - smoothstep(distC * 0.97, distC, t); // the land in front of this layer hides it\n      float rad = radius;\n      { wt *= smoothstep(40.0, 60.0, t); rad *= min(1.0, max(0.05 / t, 1.2 * uPxAng) / (2.0 * radius * TAU / n)); } // walking, only beyond 40 m, and each flake no larger than a particle's 5 cm at that distance (or about a pixel): fine distant snow, same density\n      if (wt > 0.0) {\n        float cs = cos(kk * 1.9), sn = sin(kk * 1.9);\n        vec2 g = mp * n + kk * vec2(0.37, 0.61) + vec2(airA * cs + airB * sn, 0.35 * (airB * cs - airA * sn)) * (swing * vA * n);\n        float shape = i < 3 ? 1.0 - smoothstep(2.0, 3.0, at) : 0.0;\n        vec4 k = vec4(rad, shape, mix(0.30, 0.65, far), min(1.1 * cellPx, 0.20));\n        float on = min(fill * mix(0.8, 1.4, sqrt(far)), 1.0 + smoothstep(2.5, 3.5, at));\n        wt *= mix(1.0, 1.0, far) * mix(1.0, 0.9 + 0.9 * squall, far);\n        acc += snowLayer(g, n, uSnowRun * vA * n / TAU, kk, on, k, drawn) * wt;\n      }\n    }\n    float cov = acc.x, lum = acc.y;\n    vec3 flake = tone * (lum / max(cov, 1e-4));\n    flake += uSunCol * (0.30 * uSunVis * uDay * exp(-acos(clamp(dot(rn, uSunDir), -1.0, 1.0)) * 2.5));\n    float w = clamp(cov, 0.0, 1.0) * 0.92 * smoothstep(0.0, 0.06, uSnow);\n    rgb = rgb * (1.0 - w) + flake * w;\n  }\n  o = vec4(rgb, 1.0);\n\n}\n";var VS3=`#version 300 es
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;function createVeil(gl){const prog=program(gl,VS3,veil_frag_default,"veil");const u=locations(gl,prog);const vao=gl.createVertexArray();const col=gl.createTexture();const dep=gl.createTexture();const fb=gl.createFramebuffer();let sw=0;let sh=0;let run=0;let before2=0;const size=(w3,h)=>{if(w3===sw&&h===sh)return;sw=w3;sh=h;const tex=(t,inner,fmt2,type)=>{gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,inner,w3,h,0,fmt2,type,null);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST)};tex(col,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE);tex(dep,gl.DEPTH_COMPONENT24,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT);gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,col,0);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,dep,0)};return{bytes:()=>sw*sh*8,begin(w3,h){size(w3,h);gl.bindFramebuffer(gl.READ_FRAMEBUFFER,null);gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,fb);gl.blitFramebuffer(0,0,w3,h,0,0,w3,h,gl.COLOR_BUFFER_BIT,gl.NEAREST);gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.viewport(0,0,w3,h)},end(v){const now2=performance.now();run+=Math.hypot(3.4*Math.min(Math.max(v.wind,0),1)**1.3,1)*Math.min(.2,(now2-before2)/1e3);before2=now2;gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,sw,sh);gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.useProgram(prog);gl.bindVertexArray(vao);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,col);gl.uniform1i(u("uCol"),0);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,dep);gl.uniform1i(u("uDep"),1);gl.activeTexture(gl.TEXTURE0);gl.uniform2f(u("uRes"),sw,sh);gl.uniform3fv(u("uS"),v.right);gl.uniform3fv(u("uU"),v.up);gl.uniform3fv(u("uF"),v.fwd);gl.uniform3f(u("uK"),v.tn*v.aspect,v.tn,0);gl.uniform1f(u("uFc"),v.fc);gl.uniform1f(u("uPxAng"),v.px/.55);gl.uniform1f(u("uT"),v.t);gl.uniform1f(u("uRain"),v.rain);gl.uniform1f(u("uSnow"),v.snow);gl.uniform1f(u("uWind"),v.wind);gl.uniform1f(u("uSnowRun"),run);gl.uniform3f(u("uSnowVel"),-3.4*Math.min(Math.max(v.wind,0),1)**1.3,-1,0);gl.uniform1f(u("uDay"),v.day);gl.uniform1f(u("uSunVis"),v.sunVis);gl.uniform3fv(u("uSunDir"),v.sunDir);const m=Math.max(...v.sunCol,1e-4);gl.uniform3f(u("uSunCol"),v.sunCol[0]/m,v.sunCol[1]/m,v.sunCol[2]/m);gl.drawArrays(gl.TRIANGLES,0,3);gl.bindVertexArray(null)}}}var water_frag_default="// The sea's colour: terrain/'s WATER_FS (itself the library's sea): swell and chop slopes at world positions, the reflection of the sky, Fresnel against\n// the water's own dark green-blue, the key light's image, whitecaps. The reflection is a lookup of the sky cube at the ripple-bent reflected ray (no mirror camera);\n// the stars are added per pixel at that ray by `stars` below: the sky's one star function.\n// Changed from terrain/: no planar mirror (the cube, plus the stars), haze and lightning as the land (haze.glsl).\nin vec2 vXZ;\nin float vA;\nin vec3 vP;\nuniform vec3 uSun, uSunCol;\nuniform sampler2D uAmb;\nuniform sampler2D uStars; // the sky's stars as drawn this frame, at its target's pixels\nuniform vec4 uStarCam; // that target's camera: yaw, pitch, fov, aspect\nuniform float uPxAng, u_t, u_wind, u_rain, u_cover, u_bortle, u_milkyWay, u_starF, u_day, u_sunVis;\nout vec4 o;\n\nvec2 waveSlope(vec2 p, vec2 k, float a, float w, float t) { return a * k * cos(dot(k, p) - w * t); }\nvec3 waveSlopeHeight(vec2 p, vec2 k, float a, float w, float t) { float ph = dot(k, p) - w * t; return vec3(a * k * cos(ph), a * sin(ph)); }\nfloat hash21w(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }\nfloat vnoiseW(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash21w(i), hash21w(i + vec2(1, 0)), f.x), mix(hash21w(i + vec2(0, 1)), hash21w(i + vec2(1, 1)), f.x), f.y); }\n\n// the stars of the sea: the sky's own star function (sky/stars.glsl) at the reflected ray, so a reflection shows what the sky does (the Milky Way and the finer layers too); rd is the sky's direction (+Z north)\nvec3 stars(vec3 rd, float pxAng) {\n  float gloom = clamp(max(u_rain, u_wind * 0.7), 0.0, 1.0);\n  float gate = u_starF * clamp(1.0 - u_cover * 1.4, 0.0, 1.0) * (1.0 - gloom);\n  if (gate <= 0.0) return vec3(0.0);\n  float h = clamp(asin(clamp(rd.y, -1.0, 1.0)) / (PI * 0.5), 0.0, 1.0);\n  // the stars at the reflected ray's place on the screen (nothing where that is off it)\n  float cy = cos(uStarCam.x), sy = sin(uStarCam.x);\n  vec3 q = vec3(rd.x * cy - rd.z * sy, rd.y, rd.x * sy + rd.z * cy);\n  float cp = cos(uStarCam.y), sp = sin(uStarCam.y);\n  q = vec3(q.x, q.y * cp - q.z * sp, q.y * sp + q.z * cp);\n  float tn = tan(uStarCam.z * 0.5);\n  vec2 uv = q.z > 1e-3 ? vec2(q.x / (q.z * tn * uStarCam.w), q.y / (q.z * tn)) * 0.5 + 0.5 : vec2(-1.0);\n  vec3 real = all(greaterThanEqual(uv, vec2(0.0))) && all(lessThanEqual(uv, vec2(1.0))) ? textureLod(uStars, uv, 0.0).rgb : vec3(0.0);\n  float wide, mwGate;\n  return starLight(rd, real, h, gate, u_bortle, u_milkyWay, u_t, pxAng, true, wide, mwGate);\n}\n\nvoid main() {\n  vec3 v = normalize(-vP); // toward the eye\n  vec3 rd = -v;\n  const float EYEH = 1.6; // the library's unit: the eye's height in metres\n  vec2 wp = vXZ / EYEH;\n  float dist = length(vP) / EYEH;\n  float t = u_t;\n  vec2 wdir = normalize(vec2(-1.0, -0.15));\n  vec2 wperp = vec2(-wdir.y, wdir.x);\n  vec2 slope = vec2(0.0);\n  float sw = 0.4 * (1.0 - smoothstep(200.0, 600.0, dist));\n  slope += waveSlope(wp, wdir * 0.157, 0.60 * sw, 0.9802, t);\n  slope += waveSlope(wp, (wdir * 0.94 + wperp * 0.34) * 0.233, 0.30 * sw, 1.1996, t);\n  slope += waveSlope(wp, (wdir * 0.88 - wperp * 0.48) * 0.105, 0.50 * sw, 0.8008, t);\n  float chb = max(0.35 + 0.65 * u_wind, 0.35 + 0.9 * u_rain);\n  float ch = chb * (1.0 - smoothstep(20.0, 60.0, dist));\n  float crest = 0.0;\n  if (ch > 0.001) {\n    vec3 c = waveSlopeHeight(wp, (wdir * 0.62 + wperp * 0.78) * 2.09, 0.030 * ch, 3.580, t)\n           + waveSlopeHeight(wp, (wdir * 0.71 - wperp * 0.71) * 3.14, 0.018 * ch, 4.390, t)\n           + waveSlopeHeight(wp, (wdir * 0.97 + wperp * 0.26) * 1.40, 0.045 * ch, 2.930, t);\n    slope += c.xy;\n    float front = max(-dot(c.xy, wdir) / (0.140 * ch), 0.0);\n    crest = (c.z / (0.093 * ch) + 0.5 * front) / 1.5 * (ch / chb);\n  }\n  vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y));\n  vec3 r = reflect(rd, n);\n  r.y = max(r.y, 0.01);\n  vec3 rl = vec3(r.x, r.y, -r.z); // the land's -Z is the library's +Z\n  vec3 mir = pow(textureLod(uCube, rl, 0.0).rgb, vec3(2.2)) + stars(rl, uPxAng);\n  if (u_sunVis > 0.0) { // the key light's image, scattered into a path by the slopes\n    float ang = acos(clamp(dot(r, uSun), -1.0, 1.0));\n    float core = clamp(exp(-ang * ang * 9000.0) * 2.2, 0.0, 1.0);\n    mir += uSunCol * (core * 1.2 + exp(-ang * 4.0) * 0.05) * u_sunVis;\n  }\n  float cosT = clamp(dot(v, n), 0.0, 1.0);\n  float f1 = 1.0 - cosT, f2 = f1 * f1;\n  float fres = 0.02 + 0.98 * f2 * f2 * f1;\n  vec3 deep = mix(vec3(0.010, 0.016, 0.022), vec3(0.030, 0.105, 0.145), u_day);\n  deep = mix(deep, mix(vec3(0.012, 0.014, 0.017), vec3(0.085, 0.095, 0.105), u_day), clamp(u_rain * 1.2, 0.0, 0.8));\n  vec3 lin = mix(deep, mir, fres);\n  float cov = min(3.84e-6 * pow(33.0 * pow(max(u_wind, 0.0), 1.25), 3.41), 0.45);\n  if (cov > 0.0005) {\n    const float FLECK = 5.0;\n    vec2 fp = wp - wdir * (t * 0.6);\n    float stretch = mix(1.6, 8.0, smoothstep(0.6, 0.95, u_wind));\n    vec2 fq = vec2(dot(fp, wdir) / stretch, dot(fp, wperp)) * FLECK + 3.7;\n    float fn = vnoiseW(fq) * 0.62 + vnoiseW(fq * 2.9 + 11.3) * 0.38;\n    float body = 0.5 * crest + (fn - 0.5);\n    float th = 0.625 - 0.88 * pow(cov, 0.3);\n    float cap = smoothstep(th, th + 0.25, body) * (0.7 + 0.3 * smoothstep(th, th + 0.4, body));\n    float spread = smoothstep(0.02, 0.3, cov);\n    float strand = 1.0 - smoothstep(0.0, 0.02 + 0.06 * cov, abs(fn - 0.5));\n    float fleck = max(cap, strand * smoothstep(th - 0.1 - 0.4 * spread, th - 0.05, body) * (0.25 + 0.35 * spread));\n    float fpx = dist * uPxAng / max(-rd.y, 0.02) * EYEH * FLECK;\n    float foam = mix(fleck, clamp(cov * (1.0 + 1.5 * crest), 0.0, 1.0), smoothstep(0.35, 1.4, fpx));\n    vec3 foamCol = mix(vec3(0.10, 0.11, 0.13), vec3(0.90, 0.92, 0.94), u_day);\n    foamCol = mix(foamCol, vec3(0.42, 0.45, 0.49) * (0.25 + 0.75 * u_day), 0.5 * u_rain);\n    lin = mix(lin, foamCol, foam);\n  }\n  lin = weathered(lin, vP, texelFetch(uAmb, ivec2(0, 0), 0).rgb * FLASH * flashOf() * 0.3); // a flash lights the water\n  o = vec4(pow(lin, vec3(1.0 / 2.2)), 1.0);\n}\n";var R_MAX=3e5;var FAR2=R_MAX*4;var NA=384;var EDGES=[3e3,15e3,75e3];var header=(bake,fragment2=false,water=false)=>{const f3=a=>a.map(v=>v.toFixed(1)).join(", ");const pick=(name,how)=>`${how} ${name}(int k, ${bake?"ivec2 p":"vec2 uv, float lod"}) {
${LEVELS.map((_,k)=>`  if (k == ${k}) return ${bake?`texelFetch(uL[${k}], p, 0).x`:`textureLod(uS[${k}], uv, lod) * vec4(2.0, 2.0, 1.0, 2.0) - vec4(1.0, 1.0, 0.0, 1.0)`};`).join("\n")}
  return ${how}(0.0);
}
`;const defs=`${bake?"#define BAKE\n":""}${water?"#define WATER\n":""}const float EXT[10] = float[10](${f3(LEVELS.map(l=>l.ext))});
const float SRES[10] = float[10](${f3(LEVELS.map((_,k)=>shadeRes(k)))});
const float RES[10] = float[10](${f3(LEVELS.map(l=>l.res))});
uniform sampler2D ${bake?"uL":"uS"}[10];
${bake?pick("texel","float"):fragment2?pick("lv","vec4"):""}`;return`#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
${defs}`};function createMesh(gl,textures,shade){const bands=[];const idx=[];let start2=0;for(let b=0,n=NA;;b++,n>>=1){const last=b>=EDGES.length;const edge=last?R_MAX:EDGES[b];const q=1+2*Math.PI/n;const il=b===0?Math.round(n/(2*Math.PI)):0;const rs=b===0?il:start2;const nb=il+Math.ceil(Math.log(edge/rs)/Math.log(q));const first=idx.length;for(let ri=0;ri<nb+2;ri++)for(let j=0;j<n;j++){const a=ri*n+j;const c=ri*n+(j+1)%n;idx.push(a,a+n,c,c,a+n,c+n)}bands.push({n,nb,il,rs,q,first,count:idx.length-first});start2=rs*q**(nb-il);if(last)break}const tris=idx.length/3;const prog=program(gl,header(false)+land_vert_default,header(false,true)+haze_default+land_frag_default,"land");const wprog=program(gl,header(false,false,true)+land_vert_default,header(false,true,true)+haze_default+basics_default+noise+stars_default2+water_frag_default,"water");const uw=locations(gl,wprog);const fall=createParticles(gl,textures,header(true));const veil=createVeil(gl);const baker=program(gl,header(true)+land_vert_default,`${header(true)}void main() {}`,"bake",["bH"]);const u=locations(gl,prog);const ub=locations(gl,baker);const verts=bands.map(b=>(b.nb+3)*b.n);const offs=verts.map((_,i)=>verts.slice(0,i).reduce((x,y)=>x+y,0)*4);const store=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,store);gl.bufferData(gl.ARRAY_BUFFER,verts.reduce((x,y)=>x+y,0)*4,gl.STATIC_COPY);const tf=gl.createTransformFeedback();const vao=gl.createVertexArray();gl.bindVertexArray(vao);const ib=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint32Array(idx),gl.STATIC_DRAW);gl.bindVertexArray(null);gl.bindBuffer(gl.ARRAY_BUFFER,null);const bandUniforms=(at3,b)=>{gl.uniform1i(at3("uN"),b.n);gl.uniform1i(at3("uNb"),b.nb);gl.uniform1f(at3("uIL"),b.il);gl.uniform1f(at3("uRs"),b.rs);gl.uniform1f(at3("uQ"),b.q);gl.uniform1f(at3("uFpk"),2*Math.PI/b.n);gl.uniform1f(at3("uRmax"),R_MAX)};const weatherUniforms=(at3,wx)=>{gl.uniform1f(at3("uVis"),wx["vis"]);gl.uniform1f(at3("uFogK"),wx["fogK"]);gl.uniform1f(at3("uT"),wx["t"]);gl.uniform1f(at3("uThunder"),wx["thunder"]);gl.uniform1f(at3("uSeedL"),wx["seedLight"])};let centre=[0,0];return{tris,bytes:()=>verts.reduce((x,y)=>x+y,0)*4+idx.length*4+veil.bytes(),bake(org){centre=[org[0],org[1]];gl.bindVertexArray(null);gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.useProgram(baker);textures.forEach((t,k)=>{gl.activeTexture(gl.TEXTURE0+k);gl.bindTexture(gl.TEXTURE_2D,t)});gl.uniform1iv(ub("uL[0]"),[0,1,2,3,4,5,6,7,8,9]);gl.uniform2f(ub("uOrg"),org[0],org[1]);gl.enable(gl.RASTERIZER_DISCARD);gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK,tf);bands.forEach((b,i)=>{bandUniforms(ub,b);gl.bindBufferRange(gl.TRANSFORM_FEEDBACK_BUFFER,0,store,offs[i],verts[i]*4);gl.beginTransformFeedback(gl.POINTS);gl.drawArrays(gl.POINTS,0,verts[i]);gl.endTransformFeedback()});gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER,0,null);gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK,null);gl.disable(gl.RASTERIZER_DISCARD)},draw(eyeY,org,light,view2,w3,hgt,skyTex,sea,wx,density=1){const yaw=view2.yaw*Math.PI/180;const pit=view2.pitch*Math.PI/180;const fwd=[Math.sin(yaw)*Math.cos(pit),Math.sin(pit),-Math.cos(yaw)*Math.cos(pit)];const right=[Math.cos(yaw),0,Math.sin(yaw)];const up=[right[1]*fwd[2]-right[2]*fwd[1],right[2]*fwd[0]-right[0]*fwd[2],right[0]*fwd[1]-right[1]*fwd[0]];const tn=Math.tan(view2.fov*Math.PI/360);const wet=wx["pRain"]>.001||wx["pSnow"]>.001;if(wet)veil.begin(w3,hgt);else{gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,w3,hgt)}gl.disable(gl.BLEND);gl.disable(gl.CULL_FACE);gl.disable(gl.SCISSOR_TEST);gl.colorMask(true,true,true,true);gl.depthMask(true);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.clearDepth(1);gl.clear(gl.DEPTH_BUFFER_BIT);gl.useProgram(prog);gl.bindVertexArray(vao);shade.forEach((t,k)=>{gl.activeTexture(gl.TEXTURE0+k);gl.bindTexture(gl.TEXTURE_2D,t)});gl.uniform1iv(u("uS[0]"),[0,1,2,3,4,5,6,7,8,9]);gl.uniform2f(u("uOrg"),centre[0],centre[1]);gl.uniform2f(u("uEyeXZ"),org[0],org[1]);gl.uniform3fv(u("uSun"),light.dir);gl.uniform3fv(u("uSunCol"),light.sun);gl.activeTexture(gl.TEXTURE10);gl.bindTexture(gl.TEXTURE_2D,skyTex.ambient);gl.uniform1i(u("uAmb"),10);gl.activeTexture(gl.TEXTURE11);gl.bindTexture(gl.TEXTURE_CUBE_MAP,skyTex.cube);gl.uniform1i(u("uCube"),11);gl.activeTexture(gl.TEXTURE0);weatherUniforms(u,wx);gl.uniform1f(u("uEyeY"),eyeY);gl.uniform1f(u("uSea"),sea);gl.uniform3fv(u("uRight"),right);gl.uniform3fv(u("uUp"),up);gl.uniform3fv(u("uFwd"),fwd);gl.uniform2f(u("uScale"),hgt/w3/tn,1/tn);gl.uniform1f(u("uFc"),2/Math.log2(FAR2+1));gl.bindBuffer(gl.ARRAY_BUFFER,store);gl.enableVertexAttribArray(0);bands.forEach((b,i)=>{gl.vertexAttribPointer(0,1,gl.FLOAT,false,0,offs[i]);bandUniforms(u,b);gl.drawElements(gl.TRIANGLES,b.count,gl.UNSIGNED_INT,b.first*4)});gl.useProgram(wprog);gl.uniform3fv(uw("uSun"),light.dir);gl.uniform3fv(uw("uSunCol"),light.sun);gl.uniform2f(uw("uOrg"),centre[0],centre[1]);gl.uniform2f(uw("uEyeXZ"),org[0],org[1]);gl.uniform1i(uw("uAmb"),10);gl.uniform1i(uw("uCube"),11);gl.activeTexture(gl.TEXTURE12);gl.bindTexture(gl.TEXTURE_2D,skyTex.noise);gl.uniform1i(uw("u_noise"),12);gl.activeTexture(gl.TEXTURE13);gl.bindTexture(gl.TEXTURE_2D,skyTex.stars);gl.uniform1i(uw("uStars"),13);gl.uniform4fv(uw("uStarCam"),skyTex.starCam);gl.uniformMatrix3fv(uw("u_toEq"),false,skyTex.horizon);gl.activeTexture(gl.TEXTURE0);weatherUniforms(uw,wx);gl.uniform1f(uw("uEyeY"),eyeY);gl.uniform1f(uw("uSea"),sea);gl.uniform3fv(uw("uRight"),right);gl.uniform3fv(uw("uUp"),up);gl.uniform3fv(uw("uFwd"),fwd);gl.uniform2f(uw("uScale"),hgt/w3/tn,1/tn);gl.uniform1f(uw("uFc"),2/Math.log2(FAR2+1));gl.uniform1f(uw("uPxAng"),view2.fov*Math.PI/180/hgt);for(const k of["t","wind","rain","cover","bortle","milkyWay","starF","day","sunVis"])gl.uniform1f(uw(`u_${k}`),wx[k]??0);bands.forEach((b,i)=>{gl.vertexAttribPointer(0,1,gl.FLOAT,false,0,offs[i]);bandUniforms(uw,b);gl.drawElements(gl.TRIANGLES,b.count,gl.UNSIGNED_INT,b.first*4)});gl.bindBuffer(gl.ARRAY_BUFFER,null);gl.bindVertexArray(null);fall.draw({org,eyeY,right,up,fwd,scale:[hgt/w3/tn,1/tn],fc:2/Math.log2(FAR2+1),px:view2.fov*Math.PI/180/hgt,sea,wind:wx["wind"],day:wx["day"],rain:wx["pRain"],snow:wx["pSnow"],fogK:wx["fogK"],density});if(wet)veil.end({right,up,fwd,tn,aspect:w3/hgt,fc:2/Math.log2(FAR2+1),px:view2.fov*Math.PI/180/hgt,t:wx["t"],wind:wx["wind"],day:wx["day"],sunVis:wx["sunVis"],rain:wx["pRain"],snow:wx["pSnow"],sunDir:light.dir,sunCol:light.sun})}}}var at=(s,i,j)=>({x:((i+.5)/s.res-.5)*s.ext,z:((j+.5)/s.res-.5)*s.ext});function peak(s,sea){const{h,res}=s;const w3=Math.max(2,Math.round(res*.05));let hmax=sea;for(const v of h)hmax=Math.max(hmax,v);const floor=sea+.5*(hmax-sea);let best=null;for(let j=w3;j<res-w3;j++)for(let i=w3;i<res-w3;i++){const v=h[j*res+i];const x=(i+.5)/res-.5;const z=(j+.5)/res-.5;const r2=Math.hypot(x,z);if(v<=floor||r2*r2>.23||best&&r2>=best.r)continue;let top=true;for(let dj=-w3;dj<=w3&&top;dj++)for(let di=-w3;di<=w3&&top;di++)if(h[(j+dj)*res+i+di]>v)top=false;if(top)best={r:r2,i,j}}return best?{label:"peak",...at(s,best.i,best.j)}:null}function lakes(s,sea){const{h,res}=s;const n=res*res;const wet=new Uint8Array(n);for(let j=0;j<res;j++)for(let i=0;i<res;i++){const x=(i+.5)/res-.5;const z=(j+.5)/res-.5;wet[j*res+i]=x*x+z*z<.25&&h[j*res+i]<sea?1:0}const d=new Float32Array(n);for(let c=0;c<n;c++)d[c]=wet[c]?1e9:0;const sweep=fw=>{const nb=fw?[[-1,0,1],[0,-1,1],[-1,-1,Math.SQRT2],[1,-1,Math.SQRT2]]:[[1,0,1],[0,1,1],[1,1,Math.SQRT2],[-1,1,Math.SQRT2]];for(let q=0;q<n;q++){const c=fw?q:n-1-q;if(!wet[c])continue;const i=c%res;const j=(c-i)/res;if(i===0||j===0||i===res-1||j===res-1)d[c]=Math.min(d[c],1);for(const[di,dj,wt]of nb){const x=i+di;const y=j+dj;if(x>=0&&y>=0&&x<res&&y<res)d[c]=Math.min(d[c],d[y*res+x]+wt)}}};sweep(true);sweep(false);const seen=new Uint8Array(n);const found=[];for(let c0=0;c0<n;c0++){if(!wet[c0]||seen[c0])continue;let size=0;let best=c0;const stack=[c0];seen[c0]=1;for(let c=stack.pop();c!==void 0;c=stack.pop()){const i=c%res;const j=(c-i)/res;size++;if(d[c]>d[best])best=c;for(const[x,y]of[[i-1,j],[i+1,j],[i,j-1],[i,j+1]])if(x>=0&&y>=0&&x<res&&y<res&&wet[y*res+x]&&!seen[y*res+x]){seen[y*res+x]=1;stack.push(y*res+x)}}if(size<.002*n)continue;const bi=best%res;const p=at(s,bi,(best-bi)/res);found.push({r:Math.hypot(p.x,p.z),...p})}found.sort((a,b)=>a.r-b.r);return found.slice(0,8).map((f3,k)=>({label:`lake ${k+1}`,x:f3.x,z:f3.z}))}var DEFAULT_CAMERA={yaw:Math.PI,pitch:.46,fov:.86};var CUBE_FACE_CAMERAS=[{yaw:Math.PI/2,pitch:0,fov:Math.PI/2},{yaw:-Math.PI/2,pitch:0,fov:Math.PI/2},{yaw:0,pitch:Math.PI/2,fov:Math.PI/2},{yaw:0,pitch:-Math.PI/2,fov:Math.PI/2},{yaw:0,pitch:0,fov:Math.PI/2},{yaw:Math.PI,pitch:0,fov:Math.PI/2}];var PERSEUS=[48*Math.PI/180,58*Math.PI/180];var GEMINI=[112*Math.PI/180,33*Math.PI/180];var CELESTIAL_PRESETS={"dark-sky":{label:"Dark sky",bortle:2,milkyWay:1,meteors:5,radiant:null,aurora:0},rural:{label:"Rural",bortle:4,milkyWay:.45,meteors:5,radiant:null,aurora:0},suburban:{label:"Suburban",bortle:6,milkyWay:0,meteors:0,radiant:null,aurora:0},city:{label:"City",bortle:8,milkyWay:0,meteors:0,radiant:null,aurora:0},perseids:{label:"Perseids",bortle:3,milkyWay:.75,meteors:100,radiant:PERSEUS,aurora:0},geminids:{label:"Geminids",bortle:3,milkyWay:.75,meteors:150,radiant:GEMINI,aurora:0},aurora:{label:"Aurora",bortle:2,milkyWay:.55,meteors:5,radiant:null,aurora:.8}};var DEFAULT_CELESTIAL={bortle:6,milkyWay:0,meteors:0,radiant:null,aurora:0};function milkyWayFromBortle(bortle){return Math.min(1,Math.max(0,(5.5-bortle)/3.5))}function toCelestial(c){return{bortle:c.bortle,milkyWay:c.milkyWay,meteors:c.meteors,radiant:c.radiant?[c.radiant[0],c.radiant[1]]:null,aurora:c.aurora}}var clamp2=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));function resolveCelestial(input){if(input==null)return toCelestial(DEFAULT_CELESTIAL);if(typeof input==="string"){return toCelestial(CELESTIAL_PRESETS[input]??DEFAULT_CELESTIAL)}const base=input.id?CELESTIAL_PRESETS[input.id]??DEFAULT_CELESTIAL:DEFAULT_CELESTIAL;const bortle=clamp2(input.bortle??base.bortle,1,9);return toCelestial({bortle,milkyWay:clamp2(input.milkyWay??(input.id?base.milkyWay:milkyWayFromBortle(bortle)),0,1),meteors:Math.max(0,input.meteors??base.meteors),radiant:input.radiant!==void 0?input.radiant:base.radiant,aurora:clamp2(input.aurora??base.aurora,0,1)})}var CORE_FALLOFF=900;var SEA_FALLOFF=400;var CORE_GAIN=2.2;var CORONA_LIMB=.035;var DEFAULT_SUN_DISC=2*Math.sqrt(Math.log(CORE_GAIN)/CORE_FALLOFF)*180/Math.PI;function sunShape(disc){const r2=DEFAULT_SUN_DISC/disc;return[CORE_FALLOFF*r2*r2,SEA_FALLOFF*r2*r2,CORONA_LIMB/r2]}var CLOUD_GENERA={cirrus:{label:"Cirrus",alias:"Mare's tail",abbr:"Ci",level:"high",form:"filament",opacity:.15},cirrostratus:{label:"Cirrostratus",alias:"Veil cloud",abbr:"Cs",level:"high",form:"stratiform",opacity:.45},cirrocumulus:{label:"Cirrocumulus",alias:"Mackerel sky",abbr:"Cc",level:"high",form:"granular",opacity:.25},altostratus:{label:"Altostratus",alias:"Grey veil",abbr:"As",level:"mid",form:"stratiform",opacity:.9},altocumulus:{label:"Altocumulus",alias:"Sheep cloud",abbr:"Ac",level:"mid",form:"granular",opacity:.45},nimbostratus:{label:"Nimbostratus",alias:"Rain cloud",abbr:"Ns",level:"mid",form:"stratiform",opacity:1},stratus:{label:"Stratus",alias:"Fog cloud",abbr:"St",level:"low",form:"stratiform",opacity:.95},stratocumulus:{label:"Stratocumulus",alias:"Roll cloud",abbr:"Sc",level:"low",form:"granular",opacity:.75},cumulus:{label:"Cumulus",alias:"Cotton cloud",abbr:"Cu",level:"low",form:"convective",opacity:.4},cumulonimbus:{label:"Cumulonimbus",alias:"Thunderhead",abbr:"Cb",level:"low",form:"convective",opacity:.28}};var CLOUD_GENERA_IDS=Object.keys(CLOUD_GENERA);var clamp01=v=>v<0?0:v>1?1:v;function ramp(x,a,b){const t=clamp01((x-a)/(b-a));return t*t*(3-2*t)}var DEFAULT_CB_DISTANCE=.65;var DEFAULT_CB_SOFTNESS=.6;function defaultCloudFeatures(cumulonimbus){const cb=clamp01(cumulonimbus);return{anvil:ramp(cb,.68,1),velum:ramp(cb,.22,.5)*(1-ramp(cb,.68,.95)),lenticular:0,distance:DEFAULT_CB_DISTANCE,softness:DEFAULT_CB_SOFTNESS}}var NO_CLOUDS={cirrus:0,cirrostratus:0,cirrocumulus:0,altostratus:0,altocumulus:0,nimbostratus:0,stratus:0,stratocumulus:0,cumulus:0,cumulonimbus:0};function resolveClouds(input){if(input==null)return{...NO_CLOUDS};if(typeof input==="string")return{...NO_CLOUDS,[input]:1};if(Array.isArray(input)){const mix2={...NO_CLOUDS};for(const g of input)mix2[g]=1;return mix2}const mix={...NO_CLOUDS};for(const g of CLOUD_GENERA_IDS)mix[g]=clamp01(input[g]??0);return mix}var ALOFT_GONE=.02;var CUMULUS_SHOWS=.025;function defaultCloudMix(cover,precipitation,convection,haze){const c=clamp01(cover);const wet=clamp01(precipitation);const dry=1-wet;const aloft=1-ramp(c,.45,.85);const visibleAloft=aloft<ALOFT_GONE?0:aloft;const stillLumpy=1-ramp(c,.5,.85);const cumulus=ramp(c,.02,.1)*Math.min(1,.22+c*.95)*stillLumpy*dry;return{cirrus:ramp(c,.02,.45)*.7*visibleAloft,cirrostratus:ramp(c,.1,.45)*.45*visibleAloft,cirrocumulus:ramp(c,.14,.4)*.35*visibleAloft*dry,altostratus:ramp(c,.55,.9)*.85*dry,altocumulus:ramp(c,.22,.55)*.7*(1-ramp(c,.7,.95))*dry,nimbostratus:wet*ramp(c,.5,.85),stratus:ramp(c,.5,.9)*haze*.9,stratocumulus:ramp(c,.3,.75)*.85*(1-wet*.7),cumulus:cumulus<CUMULUS_SHOWS?0:cumulus,cumulonimbus:clamp01(convection)*ramp(c,.02,.25)}}function aggregateCover(mix){let clear2=1;for(const g of CLOUD_GENERA_IDS)clear2*=1-mix[g]*CLOUD_GENERA[g].opacity;return clamp01(1-clear2)}function parhelionAzimuth(elevation,n=1.31){const s=Math.sin(elevation),c=Math.max(Math.cos(elevation),.001);return 2*Math.asin(Math.min(Math.sqrt(n*n-s*s)/c/2,1))-Math.PI/3}var ICE_RED=1.307;var ICE_VIOLET=1.317;function parheliaShape(elevation){const c=Math.cos(elevation),red=parhelionAzimuth(elevation,ICE_RED);const t=Math.min(Math.max((.7-Math.sin(elevation))/.35,0),1);return[red,(parhelionAzimuth(elevation,ICE_VIOLET)-red)*c+.01,(2-t)*t,c]}function plateNoise(u){const hash=i2=>{let h=Math.imul(i2|0,2654435761);h^=h>>>15;h=Math.imul(h,2246822519);h^=h>>>13;return(h>>>0)/4294967296};const i=Math.floor(u),f22=u-i,t=f22*f22*(3-2*f22);return hash(i)+(hash(i+1)-hash(i))*t}var PLATE_EVO=100;var PLATE_LO=.56;var PLATE_HI=.82;function parheliaPlates(s,evo){const c=s.clouds;const u=evo/PLATE_EVO+s.hours*.37+c.cirrus*5.3+c.cirrostratus*7.1+c.cirrocumulus*9.7;const field=plateNoise(u)*.65+plateNoise(u*2.37+19.3)*.35;const side=k=>{const t=Math.min(Math.max((field+(plateNoise(u*1.9+k)-.5)*.16-PLATE_LO)/(PLATE_HI-PLATE_LO),0),1);return Math.max(t*t*(3-2*t),Math.min(Math.max(s.icePlates,0),1))};return[side(53),side(90)]}function parheliaAmounts(s,evo){const bright=parheliaShape(s.sunElevation)[2],[a,b]=parheliaPlates(s,evo);return[bright*a,bright*b]}var TIME_WRAP_SEC=4096;var RAD3=Math.PI/180;var tiers=["cirrus","cirrostratus","cirrocumulus","altostratus","altocumulus","nimbostratus","stratus","stratocumulus","cumulus","cumulonimbus"];var hasCloudStack=c=>CLOUD_GENERA_IDS.some(g=>c[g]>.001);function createSkyRenderer(gl,onReady){let rays=0;let ready=false;let target=null;const variants=new Map;const[sky,sea,limb]=sunShape(DEFAULT_SUN_DISC);const table=(unit,internal,format,w3,h,data,filter,wrapT)=>{const tex=gl.createTexture();gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,tex);gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);gl.texImage2D(gl.TEXTURE_2D,0,internal,w3,h,0,format,gl.UNSIGNED_BYTE,data);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,wrapT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,filter);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,filter);gl.activeTexture(gl.TEXTURE0);return tex};const noise2=table(0,gl.LUMINANCE,gl.LUMINANCE,NOISE_SIZE,NOISE_SIZE,noiseLattice(),gl.LINEAR,gl.REPEAT);const noiseQ=table(2,gl.RGBA,gl.RGBA,NOISE_SIZE,NOISE_SIZE,noiseQuads(),gl.NEAREST,gl.REPEAT);const turretData=new Uint8Array(TURRET_SLOTS*TURRET_ROWS*4);const turrets=table(3,gl.RGBA,gl.RGBA,TURRET_SLOTS,TURRET_ROWS,turretData,gl.NEAREST,gl.CLAMP_TO_EDGE);let turretKey="";let anvilFed=true;const parallel=gl.getExtension("KHR_parallel_shader_compile");void parallel;const make=(mask,storm,done=null)=>{const b=build(gl,VERT,fragment(mask,storm),`sky ${mask??"full"}${storm?" storm":""}`);const p={b,u:()=>null,ready:false,done};return p};const poll=p=>{if(p.ready)return true;if(p.b.state==="failed")return false;const ok=linked(gl,p.b);if(ok===null)return false;if(ok){const loc=locations(gl,p.b.prog);p.u=n=>loc(n,`${n}_`);gl.useProgram(p.b.prog);gl.uniform1i(p.u("u_noise"),0);gl.uniform1i(p.u("u_clouds"),1);gl.uniform1i(p.u("u_noiseQ"),2);gl.uniform1i(p.u("u_turrets"),3);p.ready=true}p.done?.(ok);return ok};const full=[make(null,false,ok=>{ready=ok;onReady(ok)}),make(null,true)];const waitFull=()=>{const tick=()=>{poll(full[0]);poll(full[1]);if(!full[0].ready||!full[1].ready){if(full[0].b.state!=="failed")setTimeout(tick,16)}};tick()};waitFull();const pick=s=>{const c=s.clouds;const on=x=>x>.001?"1":"0";const mask=[...tiers,s.contrails,s.celestial.aurora].map(g=>on(typeof g==="string"?c[g]:g)).join("");let e=variants.get(mask);if(!e){e=make(mask,mask[9]==="1");variants.set(mask,e)}if(poll(e))return e;poll(full[1]);return full[1].ready&&c.cumulonimbus>.001?full[1]:full[0]};let cloudSupport=null;let cloudFbo=null;let cloudTex=null;let cloudSize=[0,0];const freeClouds=()=>{if(cloudFbo)gl.deleteFramebuffer(cloudFbo);if(cloudTex)gl.deleteTexture(cloudTex);cloudFbo=null;cloudTex=null;cloudSize=[0,0]};const cloudTarget=(w3,h)=>{if(cloudSupport===false)return false;if(cloudFbo&&cloudSize[0]===w3&&cloudSize[1]===h)return true;if(!gl.getExtension("EXT_color_buffer_float")&&!gl.getExtension("EXT_color_buffer_half_float")){limit("no half-float render target: no crepuscular rays");cloudSupport=false;return false}freeClouds();cloudTex=gl.createTexture();cloudFbo=gl.createFramebuffer();gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,cloudTex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA16F,w3,h,0,gl.RGBA,gl.HALF_FLOAT,null);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.bindTexture(gl.TEXTURE_2D,null);gl.activeTexture(gl.TEXTURE0);gl.bindFramebuffer(gl.FRAMEBUFFER,cloudFbo);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,cloudTex,0);const ok=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;gl.bindFramebuffer(gl.FRAMEBUFFER,target);if(!ok){freeClouds();limit("cloud target incomplete: no crepuscular rays");cloudSupport=false;return false}cloudSupport=true;cloudSize=[w3,h];return true};const updateTurrets=(s,evo)=>{gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,turrets);if(!(s.clouds.cumulonimbus>0))return;const amount=stormAmount(s.clouds.cumulonimbus,s.rain,s.snow,s.wind);const key2=`${s.features.distance} ${evo} ${amount}`;if(key2===turretKey)return;turretKey=key2;turretTable(s.features.distance,evo,amount,turretData);anvilFed=feedsAnvil(turretData,s.features.distance,amount);gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,TURRET_SLOTS,TURRET_ROWS,gl.RGBA,gl.UNSIGNED_BYTE,turretData)};const bind=(p,t,s,windOff,evo)=>{const u=p.u;gl.useProgram(p.b.prog);if(u("u_turrets"))updateTurrets(s,evo);if(u("u_noiseQ")){gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,noiseQ)}gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,noise2);gl.uniform1f(u("u_time"),t%TIME_WRAP_SEC);gl.uniform2f(u("u_sun"),s.sunElevation,s.sunBearing*RAD3);const eclipse=Math.min(Math.max(s.moonEclipse,0),1);gl.uniform3f(u("u_moon"),s.moonElevation,s.moonBearing*RAD3,s.moonPhase*(1-.9*eclipse));gl.uniform1f(u("u_moonEclipse"),eclipse);const c=s.clouds;gl.uniform1f(u("u_cover"),s.cloudCover);gl.uniform3f(u("u_high"),c.cirrus,c.cirrostratus,c.cirrocumulus);if(u("u_parhelia")){const[red,width]=parheliaShape(s.sunElevation);const[lesser,greater]=parheliaAmounts(s,evo);gl.uniform4f(u("u_parhelia"),red,width,lesser,greater)}gl.uniform3f(u("u_mid"),c.altostratus,c.altocumulus,c.nimbostratus);gl.uniform4f(u("u_low"),c.stratus,c.stratocumulus,c.cumulus,c.cumulonimbus);gl.uniform1f(u("u_rain"),0);gl.uniform1f(u("u_bow"),s.snow===0&&s.sunElevation>0?s.rain:0);gl.uniform1f(u("u_snow"),0);gl.uniform2f(u("u_sunset"),1,1);gl.uniform4f(u("u_sunLook"),sky,sea,1,limb);gl.uniform1f(u("u_wind"),s.wind);gl.uniform1f(u("u_thunder"),s.thunder);gl.uniform1f(u("u_haze"),s.haze);gl.uniform1f(u("u_lent"),s.features.lenticular);gl.uniform4f(u("u_cbFeat"),s.features.anvil,s.features.velum,s.features.distance,s.features.softness);gl.uniform1f(u("u_anvilFed"),anvilFed?1:0);gl.uniform1f(u("u_windOff"),windOff);gl.uniform1f(u("u_evo"),evo);gl.uniform1f(u("u_headroom"),1);const ce=s.celestial;const shower=ce.meteors/(ce.meteors+15);const radiant=ce.radiant??PERSEUS;gl.uniform4f(u("u_sky"),ce.bortle,ce.milkyWay,ce.meteors,shower);const ra=radiant[0]??0;const dec=radiant[1]??0;const q=[Math.cos(dec)*Math.cos(ra),Math.cos(dec)*Math.sin(ra),Math.sin(dec)];const H=s.horizon;const row2=i=>(H[3*i]??0)*(q[0]??0)+(H[3*i+1]??0)*(q[1]??0)+(H[3*i+2]??0)*(q[2]??0);gl.uniform2f(u("u_radiant"),Math.asin(Math.min(1,Math.max(-1,row2(1)))),Math.atan2(row2(0),row2(2)));gl.uniformMatrix3fv(u("u_toEq"),false,H);gl.uniform1f(u("u_aurora"),ce.aurora);gl.uniform3f(u("u_seed"),s.streams[0],s.streams[1],0);gl.uniform1f(u("u_contrails"),s.contrails);gl.uniform1f(u("u_rays"),rays)};return{noise:noise2,get ready(){return ready},get rays(){return rays},set rays(v){rays=Math.min(Math.max(v,0),1)},set target(f3){target=f3},render(w3,h,t,s,camera=DEFAULT_CAMERA,windOff=0,evo=0){if(!ready)return;gl.viewport(0,0,w3,h);const p=pick(s);bind(p,t,s,windOff,evo);const u=p.u;gl.uniform1f(u("u_aspect"),w3/Math.max(1,h));gl.uniform3f(u("u_cam"),camera.yaw,camera.pitch,camera.fov);let mode=0;if(rays>0&&hasCloudStack(s.clouds)&&cloudTarget(w3,h)){gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,null);gl.activeTexture(gl.TEXTURE0);gl.bindFramebuffer(gl.FRAMEBUFFER,cloudFbo);gl.viewport(0,0,w3,h);gl.uniform4f(u("u_frame"),0,0,w3,h);gl.uniform1f(u("u_cloudMode"),1);gl.drawArrays(gl.TRIANGLES,0,3);gl.bindFramebuffer(gl.FRAMEBUFFER,target);gl.viewport(0,0,w3,h);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,cloudTex);gl.activeTexture(gl.TEXTURE0);mode=2}gl.uniform4f(u("u_frame"),0,0,w3,h);gl.uniform1f(u("u_cloudMode"),mode);gl.drawArrays(gl.TRIANGLES,0,3)}}}var WEATHER_PRESETS={clear:{label:"Clear",cloudCover:0,windSpeed:2,visibility:45},fair:{label:"Fair",cloudCover:.22,windSpeed:3,visibility:35},summer:{label:"Summer sky",cloudCover:.38,windSpeed:3,visibility:25,convection:.7},dappled:{label:"Dappled",clouds:{altocumulus:1,altostratus:.2},features:{lenticular:.8},windSpeed:4,visibility:25},overcast:{label:"Overcast",cloudCover:.82,windSpeed:5,visibility:15},fog:{label:"Fog",cloudCover:.75,windSpeed:1,visibility:.6},rain:{label:"Rain",cloudCover:.95,windSpeed:7,visibility:8,precipitation:8,thunder:.08},thunderstorm:{label:"Thunderstorm",cloudCover:.97,windSpeed:12,visibility:5,precipitation:25,thunder:1,convection:.5},snow:{label:"Snow",cloudCover:.9,windSpeed:3,visibility:4,precipitation:3,precipitationType:"snow"},typhoon:{label:"Typhoon",cloudCover:1,windSpeed:30,visibility:6,precipitation:40,thunder:.5}};var clamp016=v=>v<0?0:v>1?1:v;function precipCurve(mmPerHour){return clamp016(Math.pow(clamp016(mmPerHour/30),.55))}function windCurve(mps){return clamp016(Math.pow(clamp016(mps/33),.8))}function snowCurve(mmPerHour){return clamp016(Math.pow(clamp016(mmPerHour/5),.6))}function hazeCurve(km){return clamp016(Math.pow(clamp016((20-km)/20),2.6))}function resolveWeather(input){const w3=typeof input==="string"?WEATHER_PRESETS[input]??WEATHER_PRESETS.clear:input??{};const mm=w3.precipitation??0;const isSnow=w3.precipitationType==="snow";const rain=isSnow?0:precipCurve(mm);const snow=isSnow?snowCurve(mm):0;const haze=hazeCurve(w3.visibility??30);const convection=clamp016(w3.convection??0);let clouds;let cloudCover;if(w3.clouds!=null){clouds=resolveClouds(w3.clouds);cloudCover=aggregateCover(clouds)}else{cloudCover=clamp016(w3.cloudCover??0);clouds=defaultCloudMix(cloudCover,Math.max(rain,snow),convection,haze)}const auto=defaultCloudFeatures(clouds.cumulonimbus);return{clouds,features:{anvil:clamp016(w3.features?.anvil??auto.anvil),velum:clamp016(w3.features?.velum??auto.velum),lenticular:clamp016(w3.features?.lenticular??auto.lenticular),distance:clamp016(w3.features?.distance??auto.distance),softness:clamp016(w3.features?.softness??auto.softness)},cloudCover,rain,snow,wind:windCurve(w3.windSpeed??0),thunder:clamp016(w3.thunder??0),haze,icePlates:clamp016(w3.icePlates??0)}}var WEATHER_PRESETS2=WEATHER_PRESETS;var CELESTIAL_PRESETS2=CELESTIAL_PRESETS;var WIND_START=41.7;var EVO_START=7.3;var RAINBOW_TRACE_MM=2.5;var clamp012=x=>Math.min(1,Math.max(0,x));var CELESTIAL_DEFAULT={bortle:2,meteors:3e3,radiant:null,aurora:.5};var celestialOf=c=>c===void 0?CELESTIAL_DEFAULT:typeof c==="string"||c===null?c:{...CELESTIAL_DEFAULT,...c};function resolve2(sky,hours,date=DEFAULT_DATE,lat=40){const preset=typeof sky?.weather==="string"?WEATHER_PRESETS2[sky.weather]:sky?.weather;const h=(hours%24+24)%24;const sky3=heaven(date,h,lat);const sun=sky3.sun;const bow=preset&&preset["precipitationType"]!=="snow"&&preset["precipitation"]>.05&&sun.elevation>0;const dry=preset?{...preset,precipitation:bow?RAINBOW_TRACE_MM:0}:sky?.weather;const w3=resolveWeather(dry??"clear");const p=preset??{};const amount=Math.log10(1+Number(p["precipitation"]??0))/Math.log10(101);const snowy=p["precipitationType"]==="snow";const moon=sky3.moon;const c=sky?.contrails;return{hours:h,sunElevation:sun.elevation,sunBearing:sun.bearing,moonElevation:moon.elevation,moonBearing:moon.bearing,moonPhase:moon.phase,moonAge:moon.age,moonEclipse:moon.eclipse,horizon:sky3.stars,cloudCover:w3.cloudCover,clouds:w3.clouds,features:w3.features,rain:snowy?0:amount,snow:snowy?amount:0,visibility:Number(p["visibility"]??30)*1e3,wind:w3.wind,thunder:w3.thunder,haze:w3.haze,icePlates:w3.icePlates,contrails:typeof c==="number"?clamp012(c):c?1:0,streams:[0,0],celestial:resolveCelestial(celestialOf(sky?.celestial))}}var turn=(d,period)=>((d+period/2)%period+period)%period-period/2;var stream=(seed,k)=>seed?(Math.imul(seed^Math.imul(k,2654435761),2246822507)>>>0)%9973:0;function createSkyState(){let target=resolve2(void 0,12);const current=structuredClone(target);let first=true;let wind=WIND_START;let evolution=EVO_START;let dirty=true;let seedNow=0;function set(sky,hours,seed=0,date=DEFAULT_DATE,lat=40){target=resolve2(sky,hours,date,lat);target.streams=[stream(seed,1),stream(seed,2)];if(seed!==seedNow){wind+=(stream(seed,4)-stream(seedNow,4))*.37;evolution+=(stream(seed,5)-stream(seedNow,5))*.11;seedNow=seed}const hoursMoved=turn(target.hours-current.hours,24);if(!first){wind+=hoursMoved*.25;evolution+=hoursMoved*.06}first=false;Object.assign(current,structuredClone(target));dirty=true}function step(dt){wind+=(.006+current.wind*.22)*dt;evolution+=(.07+current.wind*.09)*dt}return{current,set,step,get drift(){return{wind,evolution}},moved(){const d=dirty;dirty=false;return d},touch(){dirty=true}}}var LIMIT=[7.6,7.1,6.6,6.1,5.6,5.1,4.6,4.1,4];var limitOf=b=>{const x=Math.min(8,Math.max(0,b-1));const i=Math.min(7,Math.floor(x));return LIMIT[i]+(LIMIT[i+1]-LIMIT[i])*(x-i)};var JOURNEY_TOWARD=(()=>{const ra=5.2781*Math.PI/12;const dec=45.998*Math.PI/180;return[Math.cos(dec)*Math.cos(ra),Math.cos(dec)*Math.sin(ra),Math.sin(dec)]})();var SUN_ABSOLUTE=4.83;var SUN_BV=.656;var VS4=`#version 300 es
layout(location = 0) in vec3 a_p; // light years, equatorial (the Sun: the origin)
layout(location = 1) in vec2 a_mc; // apparent magnitude from the Sun, B-V
uniform vec3 uE, uU, uN; // rows of the equatorial -> horizon matrix: east, up, north
uniform vec3 uEye; // the eye's place, light years, equatorial
uniform vec4 uCam; // yaw, pitch, fov (radians), aspect: the target's camera (sky/camera.glsl projectDir)
uniform float uLimit; // the limiting magnitude
uniform float uCrisp; // 1: the canvas's pixels, with the skyline's reddening; 0: the sky target's, for the sea
uniform float uDeep; // how dark the site is, 0..1
out vec3 vCol;
out vec3 vHalo;
out vec3 vS; // sigma and the point's size in pixels, the glow's sigma
vec3 blackbody(float t) { // Tanner Helland's fit, kelvin -> sRGB 0..1
  t = clamp(t, 1000.0, 40000.0) / 100.0;
  float r = t <= 66.0 ? 255.0 : 329.7 * pow(t - 60.0, -0.1332);
  float g = t <= 66.0 ? 99.47 * log(t) - 161.1 : 288.1 * pow(t - 60.0, -0.0755);
  float b = t >= 66.0 ? 255.0 : (t <= 19.0 ? 0.0 : 138.5 * log(t - 10.0) - 305.04);
  return clamp(vec3(r, g, b) / 255.0, 0.0, 1.0);
}
void main() {
  vCol = vec3(0.0); vHalo = vec3(0.0); vS = vec3(1.0, 1.0, 1.0);
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0;
  vec3 rel = a_p - uEye; // seen from the eye
  float dist = length(rel);
  float home = length(a_p);
  float mag;
  if (home < 1e-3) { // the Sun, once the eye has left it
    if (dist < 1e-3) return;
    mag = ${SUN_ABSOLUTE.toFixed(2)} + 5.0 * log(dist / 32.6156) * 0.4342945;
  } else {
    mag = a_mc.x + 5.0 * log(dist / home) * 0.4342945; // brighter as it nears, by distance
  }
  vec3 e = rel / dist;
  vec3 d = vec3(dot(uE, e), dot(uU, e), dot(uN, e)); // x east, y up, z north
  float cy = cos(uCam.x), sy = sin(uCam.x);
  vec3 v = vec3(d.x * cy - d.z * sy, d.y, d.x * sy + d.z * cy);
  float cp = cos(uCam.y), sp = sin(uCam.y);
  v = vec3(v.x, v.y * cp - v.z * sp, v.y * sp + v.z * cp);
  float t = tan(uCam.z * 0.5);
  if (v.z <= 1e-3 || d.y < -0.05) return;
  gl_Position = vec4(v.x / (v.z * t * uCam.w), v.y / (v.z * t), 0.0, 1.0);
  float f = pow(10.0, -0.4 * (mag - uLimit)); // flux against the limit's: 1 at the limit
  float bv = home < 1e-3 ? ${SUN_BV.toFixed(3)} : a_mc.y;
  float T = 4600.0 * (1.0 / (0.92 * bv + 1.7) + 1.0 / (0.92 * bv + 0.62)); // Ballesteros
  vec3 c = pow(blackbody(T), vec3(2.2)); // linear
  c = mix(vec3(1.0), c / max(c.r, max(c.g, c.b)), 0.75); // the eye sees colour weakly
  if (uCrisp > 0.5) {
    float h = clamp(asin(clamp(d.y, -1.0, 1.0)) / 1.5707963, 0.0, 1.0);
    c *= mix(vec3(1.0), vec3(0.95, 0.72, 0.52), uDeep * smoothstep(0.30, 0.02, h)); // reddened near the skyline, as the sky's own
    float peak = min(0.075 * pow(f, 0.72), 1.2); // the intensity carries the brightness
    float glow = smoothstep(0.5, -2.0, mag); // only the very brightest (under magnitude 0) bloom, slightly
    vCol = c * peak;
    vHalo = c * 0.04 * glow;
    vS = vec3(0.5, glow > 0.0 ? 14.0 : 4.0, 2.0);
  } else {
    float sigma = 0.65 + 0.26 * log2(1.0 + f * 0.1); // pixels of the sky's target
    vCol = c * min(0.012 * pow(f, 0.72), 1.2);
    vS = vec3(sigma, min(ceil(sigma * 6.0) + 1.0, 48.0), 1.0);
  }
  gl_PointSize = vS.y;
}`;var FS2=`#version 300 es
precision highp float;
in vec3 vCol; in vec3 vHalo; in vec3 vS; out vec4 o;
uniform float uCrisp;
uniform sampler2D uGate; // the sky's target: alpha is what of a star's light gets through
uniform vec2 uSize; // the canvas's size
vec3 encodeSrgb(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
void main() {
  vec2 p = (gl_PointCoord - 0.5) * vS.y;
  float r2 = dot(p, p);
  vec3 c = vCol * exp(-r2 / (2.0 * vS.x * vS.x));
  if (uCrisp > 0.5) {
    c += vHalo * exp(-r2 / (2.0 * vS.z * vS.z));
    float keep = texture(uGate, gl_FragCoord.xy / uSize).a;
    c = encodeSrgb(c * keep * 2.5); // 2.5: the sky's STAR_LUM
  }
  o = vec4(c, 1.0);
}`;var TRI=`#version 300 es
out vec2 vUv;
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); vUv = p; gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;var GRAIN=`#version 300 es
precision highp float; precision highp sampler2D;
in vec2 vUv; out vec4 o;
uniform sampler2D uGate;
uniform vec4 uCam; // yaw, pitch, fov (radians), aspect
uniform vec2 uSize; // the canvas's size
uniform vec2 uSky; // bortle, milky way
${basics_default}
${noise}
${camera_default}
${stars_default2}
vec3 encodeSrgb(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
void main() {
  o = vec4(0.0, 0.0, 0.0, 1.0);
  float keep = texture(uGate, vUv).a;
  float deep = clamp((6.0 - uSky.x) / 5.0, 0.0, 1.0);
  if (keep <= 0.0 || deep <= 0.0 || uSky.y < 0.001) return;
  vec3 rd = viewRay(vUv * 2.0 - 1.0, uCam.x, uCam.y, uCam.z, uCam.w);
  float bulge, rift, glow, base;
  milkyWayBand(rd, uSky.y, bulge, rift, glow, base, true);
  if (base < 0.02) return;
  o = vec4(encodeSrgb(starGrain(rd, deep, base, rift, uCam.z / uSize.y) * keep), 1.0);
}`;async function load(){const res=await fetch("stars.bin");if(!res.ok)throw new Error(`stars.bin: ${res.status}`);return new Float32Array(await res.arrayBuffer())}function createStars(gl,noiseTex,ready){const prog=program(gl,VS4,FS2,"stars");const u=locations(gl,prog);const grain=program(gl,TRI,GRAIN,"star grain");const ug=locations(gl,grain);const vao=gl.createVertexArray();const buf=gl.createBuffer();let count=0;const fbo=gl.createFramebuffer();let tex=null;let size=[0,0];load().then(data=>{const all=new Float32Array(data.length+5);all.set(data);all.set([0,0,0,0,0],data.length);gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,all,gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,20,0);gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,2,gl.FLOAT,false,20,12);gl.bindVertexArray(null);gl.bindBuffer(gl.ARRAY_BUFFER,null);count=all.length/5;ready()},e=>problem(`the star catalogue did not load: ${e}`));const common=(cam,aspect,horizon,bortle,journey,crisp)=>{const m=horizon;gl.useProgram(prog);gl.uniform3f(u("uE"),m[0],m[1],m[2]);gl.uniform3f(u("uU"),m[3],m[4],m[5]);gl.uniform3f(u("uN"),m[6],m[7],m[8]);gl.uniform3f(u("uEye"),JOURNEY_TOWARD[0]*journey,JOURNEY_TOWARD[1]*journey,JOURNEY_TOWARD[2]*journey);gl.uniform4f(u("uCam"),cam.yaw,cam.pitch,cam.fov,aspect);gl.uniform1f(u("uLimit"),limitOf(bortle));gl.uniform1f(u("uCrisp"),crisp?1:0);gl.uniform1f(u("uDeep"),Math.min(1,Math.max(0,(6-bortle)/5)))};return{get texture(){return tex},get count(){return count},draw(cam,w3,h,horizon,bortle,journey){if(!tex||size[0]!==w3||size[1]!==h){if(tex)gl.deleteTexture(tex);tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA16F,w3,h);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0);complete(gl,"star target");size=[w3,h]}gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);gl.viewport(0,0,w3,h);gl.disable(gl.SCISSOR_TEST);gl.disable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.colorMask(true,true,true,true);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);if(!count)return;common(cam,w3/h,horizon,bortle,journey,false);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,null);gl.uniform1i(u("uGate"),0);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);gl.bindVertexArray(vao);gl.drawArrays(gl.POINTS,0,count);gl.bindVertexArray(null);gl.disable(gl.BLEND)},drawCrisp(cam,cw,ch,horizon,bortle,milkyWay,journey,gate){gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.ONE,gl.ONE,gl.ZERO,gl.ONE);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,gate);if(bortle<6&&milkyWay>.001){gl.useProgram(grain);gl.uniform1i(ug("uGate"),0);gl.uniform1i(ug("u_noise"),1);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,noiseTex);gl.activeTexture(gl.TEXTURE0);gl.uniform4f(ug("uCam"),cam.yaw,cam.pitch,cam.fov,cw/ch);gl.uniform2f(ug("uSize"),cw,ch);gl.uniform2f(ug("uSky"),bortle,milkyWay);gl.uniformMatrix3fv(ug("u_toEq"),false,horizon);gl.drawArrays(gl.TRIANGLES,0,3)}if(count){common(cam,cw/ch,horizon,bortle,journey,true);gl.uniform1i(u("uGate"),0);gl.uniform2f(u("uSize"),cw,ch);gl.bindVertexArray(vao);gl.drawArrays(gl.POINTS,0,count);gl.bindVertexArray(null)}gl.disable(gl.BLEND)}}}var CUBE_PX=128;var R_EARTH2=6371e3;var CLOUD_CLOCK_WRAP=4096;var TRI2=`#version 300 es
uniform float uFlip; out vec2 v;
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); v = vec2(p.x, mix(p.y, 1.0 - p.y, uFlip)); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;var BLIT=`#version 300 es
precision highp float; uniform sampler2D uT; in vec2 v; out vec4 o;
void main() { o = vec4(texture(uT, v).rgb, 1.0); }`;var AMB=`#version 300 es
precision highp float; uniform samplerCube uC; out vec4 o;
vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }
void main() {
  int i = int(gl_FragCoord.x);
  vec3 c = vec3(0.0);
  if (i < 2) {
    float sg = i == 0 ? 1.0 : -1.0; // 6 bands of equal height (equal area) by 8 bearings
    for (int j = 0; j < 6; j++) for (int k = 0; k < 8; k++) {
      float y = (float(j) + 0.5) / 6.0, r = sqrt(1.0 - y * y), a = (float(k) + 0.5 * float(j & 1)) * 0.7853982;
      c += lin(textureLod(uC, vec3(r * cos(a), sg * y, r * sin(a)), 3.0).rgb);
    }
    o = vec4(c / 48.0, 1.0);
  } else {
    for (int j = 0; j < 3; j++) for (int k = 0; k < 8; k++) {
      float e = (float(j) + 0.5) * 0.0872665, a = (float(k) + 0.5 * float(j & 1)) * 0.7853982; // 2.5, 7.5, 12.5 degrees up
      c += lin(textureLod(uC, vec3(cos(e) * cos(a), sin(e), cos(e) * sin(a)), 4.0).rgb);
    }
    o = vec4(c / 24.0, 1.0);
  }
}`;var smooth01=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)};function createSky(gl,canvas2,onReady,onStars=()=>{}){const created=performance.now();let compileMs=0;const r2=createSkyRenderer(gl,ok=>{compileMs=Math.round(performance.now()-created);onReady(ok)});gl.pixelStorei(gl.UNPACK_ALIGNMENT,4);const state=createSkyState();const stars=createStars(gl,r2.noise,onStars);let starCam=[0,0,1,1];let travelled=0;let clock2=0;const blit=program(gl,TRI2,BLIT,"sky blit");const blitU=locations(gl,blit);const amb=program(gl,TRI2,AMB,"ambient");const ambU=locations(gl,amb);const target2d=(w3,h)=>{const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,w3,h);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);const fbo=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0);complete(gl,"sky target");return{tex,fbo,w:w3,h}};let band=target2d(1,1);const face=target2d(CUBE_PX,CUBE_PX);const cube=gl.createTexture();gl.bindTexture(gl.TEXTURE_CUBE_MAP,cube);gl.texStorage2D(gl.TEXTURE_CUBE_MAP,Math.log2(CUBE_PX)+1,gl.RGBA8,CUBE_PX,CUBE_PX);gl.texParameteri(gl.TEXTURE_CUBE_MAP,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_CUBE_MAP,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_CUBE_MAP,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_CUBE_MAP,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);const cubeFbo=gl.createFramebuffer();const ambient=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,ambient);gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA16F,3,1);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);const ambFbo=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,ambFbo);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,ambient,0);complete(gl,"sky ambient");let scale=1;const st={k:1,w:0,h:0,cubeDraws:0,cubeMs:0,cubeAt:[]};const flat=()=>{gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.disable(gl.CULL_FACE);gl.disable(gl.SCISSOR_TEST);gl.depthMask(false);gl.colorMask(true,true,true,true);gl.bindVertexArray(null)};const render=(cam,w3,h,into)=>{r2.target=into;gl.bindFramebuffer(gl.FRAMEBUFFER,into);r2.render(w3,h,clock2%CLOUD_CLOCK_WRAP,state.current,cam,state.drift.wind,state.drift.evolution);r2.target=null};const cubeFrom=()=>{const ready=r2.ready;if(!ready||!state.moved())return false;const t0=performance.now();flat();CUBE_FACE_CAMERAS.forEach((cam,i)=>{render(cam,CUBE_PX,CUBE_PX,face.fbo);gl.bindFramebuffer(gl.FRAMEBUFFER,cubeFbo);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_CUBE_MAP_POSITIVE_X+i,cube,0);if(i===0&&!st.cubeDraws)complete(gl,"sky cube");gl.viewport(0,0,CUBE_PX,CUBE_PX);gl.useProgram(blit);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,face.tex);gl.uniform1i(blitU("uT"),0);gl.uniform1f(blitU("uFlip"),1);gl.drawArrays(gl.TRIANGLES,0,3)});gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.bindTexture(gl.TEXTURE_CUBE_MAP,cube);gl.generateMipmap(gl.TEXTURE_CUBE_MAP);gl.bindFramebuffer(gl.FRAMEBUFFER,ambFbo);gl.viewport(0,0,3,1);gl.useProgram(amb);gl.uniform1i(ambU("uC"),0);gl.drawArrays(gl.TRIANGLES,0,3);gl.bindFramebuffer(gl.FRAMEBUFFER,null);st.cubeDraws++;st.cubeAt.push(performance.now());if(st.cubeAt.length>64)st.cubeAt.shift();st.cubeMs=performance.now()-t0;return true};return{get ready(){return r2.ready},cube,ambient,noise:r2.noise,get stars(){return stars.texture},get horizon(){return state.current.horizon},get starCam(){return starCam},current:state.current,set(sky,hours,seed=0,date,lat,journey=0){state.set(sky,hours,seed,date,lat);travelled=journey;r2.rays=sky?.rays??0},get scale(){return scale},set scale(k){scale=k},draw(view2,eyeAbove,t=clock2){state.step(Math.min(.1,Math.max(0,t-clock2)));clock2=t;const rad2=Math.PI/180;const dip=Math.sqrt(2*Math.max(1,eyeAbove)/R_EARTH2);const cam={yaw:view2.yaw*rad2,pitch:view2.pitch*rad2+dip,fov:view2.fov*rad2};const cw=canvas2.width;const ch=canvas2.height;flat();cubeFrom();const night=Math.sin(state.current.sunElevation)<-.08;const k=Math.min(1,scale);const w3=Math.max(1,Math.round(cw*k));const h=Math.max(1,Math.round(ch*k));if(band.w!==w3||band.h!==h){gl.deleteTexture(band.tex);gl.deleteFramebuffer(band.fbo);band=target2d(w3,h)}st.k=k;st.w=w3;st.h=h;starCam=[cam.yaw,cam.pitch,cam.fov,w3/h];const ce=state.current.celestial;if(night)stars.draw(cam,w3,h,state.current.horizon,ce.bortle,travelled);render(cam,w3,h,band.fbo);gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,cw,ch);gl.useProgram(blit);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,band.tex);gl.uniform1i(blitU("uT"),0);gl.uniform1f(blitU("uFlip"),0);gl.drawArrays(gl.TRIANGLES,0,3);if(night)stars.drawCrisp(cam,cw,ch,state.current.horizon,ce.bortle,ce.milkyWay,travelled,band.tex);gl.depthMask(true)},water(){const s=state.current;const se=Math.sin(s.sunElevation);return{t:performance.now()/1e3%4096,seedLight:s.streams[0],wind:s.wind,rain:s.rain,cover:s.cloudCover,bortle:s.celestial.bortle,milkyWay:s.celestial.milkyWay,starF:1-smooth01(-.22,-.08,se),day:smooth01(-.17,.14,se),sunVis:1-smooth01(.55,.95,s.cloudCover)}},day:()=>smooth01(-.17,.14,Math.sin(state.current.sunElevation)),state(){const t=st.cubeAt;const span2=t.length>1?(t[t.length-1]-t[0])/1e3:0;return{compileMs,k:Number(st.k.toFixed(3)),size:[st.w,st.h],cubeDraws:st.cubeDraws,cubePerSecond:span2>0?Number(((t.length-1)/span2).toFixed(2)):0}},cubeCost(){const px=new Uint8Array(4);state.touch();const a=performance.now();cubeFrom();gl.bindFramebuffer(gl.FRAMEBUFFER,ambFbo);gl.readPixels(0,0,1,1,gl.RGBA,gl.HALF_FLOAT,new Uint16Array(4));gl.bindFramebuffer(gl.FRAMEBUFFER,null);void px;return Number((performance.now()-a).toFixed(1))},ambientColours(){const out=new Float32Array(12);gl.bindFramebuffer(gl.FRAMEBUFFER,ambFbo);gl.readPixels(0,0,3,1,gl.RGBA,gl.FLOAT,out);gl.bindFramebuffer(gl.FRAMEBUFFER,null);return[0,1,2].map(i=>[...out.slice(i*4,i*4+3)].map(x=>Number(x.toFixed(3))))}}}var MOON_RELATIVE=.15;var clamp017=v=>Math.min(1,Math.max(0,v));var smoothstep=(e0,e1,x)=>{const t=clamp017((x-e0)/(e1-e0));return t*t*(3-2*t)};var decode=c=>c<=.04045?c/12.92:Math.pow((c+.055)/1.055,2.4);function dirFromAngles(elevation,azimuth){const ce=Math.cos(elevation);return[ce*Math.sin(azimuth),Math.sin(elevation),ce*Math.cos(azimuth)]}function normalizedColor(display){const lin=[decode(display[0]),decode(display[1]),decode(display[2])];const m=Math.max(lin[0],lin[1],lin[2],1e-6);return[lin[0]/m,lin[1]/m,lin[2]/m]}function toView(d,cam){const cy=Math.cos(cam.yaw),sy=Math.sin(cam.yaw);const x=d[0]*cy-d[2]*sy,z0=d[0]*sy+d[2]*cy;const cp=Math.cos(cam.pitch),sp=Math.sin(cam.pitch);return[x,d[1]*cp-z0*sp,d[1]*sp+z0*cp]}function celestial(elevation,azimuth,cam,aspect,color,visibility,scale){const direction2=dirFromAngles(elevation,azimuth);const view2=toView(direction2,cam);const t=Math.tan(cam.fov/2);const z=Math.max(view2[2],1e-4);return{direction:direction2,elevation,azimuth,view:view2,screen:{x:view2[0]/(z*t*aspect)*.5+.5,y:.5-view2[1]/(z*t)*.5,inFront:view2[2]>0},color,visibility,intensity:visibility*scale}}function celestialLights(s,camera,aspect){const sunY=Math.sin(s.sunElevation);const dayF=smoothstep(-.17,.14,sunY);const nightF=1-dayF;const sunsetF=smoothstep(.35,.02,Math.abs(sunY));const gloom=clamp017(Math.max(s.rain,Math.max(s.snow*.5,s.wind*.7)));const sunVis=smoothstep(-.06,.06,sunY)*clamp017(1-s.cloudCover*.75-gloom*.95);const sunDisplay=[1+(1.05-1)*sunsetF,.98+(.6-.98)*sunsetF,.92+(.3-.92)*sunsetF];const sun=celestial(s.sunElevation,s.sunAzimuth,camera,aspect,normalizedColor(sunDisplay),sunVis,1);const moonUp=smoothstep(-.03,.03,Math.sin(s.moonElevation));const moonVis=moonUp*clamp017(1-s.cloudCover*.9-gloom);const eclipse=clamp017(s.moonEclipse??0);const moon=celestial(s.moonElevation,s.moonAzimuth,camera,aspect,normalizedColor([1,.96-.5*eclipse,.88-.62*eclipse]),moonVis,MOON_RELATIVE*s.moonPhase*(.4+.6*nightF)*(1-.9*eclipse));const key2=sun.intensity<=0&&moon.intensity<=0?null:sun.intensity>=moon.intensity?"sun":"moon";return{sun,moon,key:key2}}var RAD4=Math.PI/180;var direction=(elevation,azimuth)=>{const c=Math.cos(elevation);return[c*Math.sin(azimuth),Math.sin(elevation),-c*Math.cos(azimuth)]};function lightAt(s){const ls=celestialLights({...s,sunAzimuth:s.sunBearing*RAD4,moonAzimuth:s.moonBearing*RAD4},{yaw:0,pitch:0,fov:1},1);const key2=ls.key?ls[ls.key]:null;const d=key2?direction(key2.elevation,key2.azimuth):[0,1,0];const v=[d[0],Math.max(d[1],.03),d[2]];const l=Math.hypot(v[0],v[1],v[2]);return{dir:[v[0]/l,v[1]/l,v[2]/l],sun:key2?key2.color.map(x=>x*key2.intensity):[0,0,0]}}var FOG_M=1500;function weatherOf(s){return{vis:s.visibility,fogK:(s.haze*8+s.rain*2+s.snow*4)/FOG_M,thunder:s.thunder,rain:s.rain,snow:s.snow}}var EYE=1.7;var MAP_M=4e3;var DRIFT_FPS=15;var touch3=typeof matchMedia==="function"&&matchMedia("(pointer: coarse)").matches;var same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);var resolve3=(w3,found)=>{if(typeof w3==="string"){const p=found.find(q=>q.label===w3);return{x:p?.x??0,z:p?.z??0,name:w3}}const a=w3.angle*Math.PI/180;return{x:w3.distance*Math.cos(a),z:w3.distance*Math.sin(a)}};function createRenderer(canvas2,mark2=()=>{}){let why="";canvas2.addEventListener("webglcontextcreationerror",e=>{why=e.statusMessage});const gl=canvas2.getContext("webgl2",{antialias:false});if(!gl){problem(`WebGL2 is not available${why?`: ${why}`:""}`,true);throw new Error("WebGL2 is not available")}canvas2.addEventListener("webglcontextlost",e=>{e.preventDefault();problem("the graphics context was lost",true)});canvas2.addEventListener("webglcontextrestored",()=>{note("the graphics context was restored (the land and sky are not rebuilt: reload if the picture is wrong)")});let errorAt=0;const GL_ERRORS={1280:"INVALID_ENUM",1281:"INVALID_VALUE",1282:"INVALID_OPERATION",1285:"OUT_OF_MEMORY",1286:"INVALID_FRAMEBUFFER_OPERATION",37442:"CONTEXT_LOST_WEBGL"};const glErrors=ms=>{if(ms-errorAt<1e3)return;errorAt=ms;for(let i=0;i<8;i++){const e=gl.getError();if(e===gl.NO_ERROR)break;problem(`GL error ${GL_ERRORS[e]??`0x${e.toString(16)}`} (frame ${frames})`)}};let last=null;let changed=[];let view2={yaw:0,pitch:0,fov:60};const notes=[];const levels=createLevels(gl,mark2);const shade=createShade(gl,levels.textures);const mesh=createMesh(gl,levels.textures,shade.textures);const gov=createGovernor(gl,touch3,()=>{applySky();dirty=true});const sky=createSky(gl,canvas2,ok=>{if(!ok)problem("the sky could not be compiled on this device");draw()},()=>{dirty=true});let light=lightAt(sky.current);let baked="";let lastBake=-1e9;let timer2=0;let eye=[0,0,0];let places=[];let dirty=true;let frames=0;let busyMs=0;let lastAt=-1e9;let seaShows=true;let svKey="";let sv=null;const relight=(force=false)=>{const key2=`${light.dir.map(x=>x.toFixed(4))}`;if(!force&&key2===baked)return;const wait=lastBake+200-performance.now();if(!force&&wait>0){if(!timer2)timer2=window.setTimeout(()=>{timer2=0;relight();draw()},wait);return}shade.bake(light.dir);baked=key2;lastBake=performance.now()};const world=config2=>{const sea=config2.sea;const land=seeded(config2.land,config2.seed);const k=JSON.stringify(land);if(!sv||k!==svKey){sv=levels.survey(land,MAP_M);svKey=k}let low=Infinity;for(const v of sv.h)if(v<low)low=v;seaShows=sea>low;const found=[peak(sv,sea),...lakes(sv,sea)].filter(p=>p!==null);const at3=resolve3(config2.place,found);notes.length=0;notes.push(...sv.notes,...levels.bake(land,[at3.x,at3.z]).notes);if(at3.name==="peak"){const pts=[];for(let dx=-30;dx<=30;dx++)for(let dz=-30;dz<=30;dz++)pts.push([at3.x+dx,at3.z+dz]);const hs2=levels.sample(pts);let j=0;hs2.forEach((v,i)=>{if(v>hs2[j])j=i});[at3.x,at3.z]=pts[j];const top=found.find(p=>p.label==="peak");if(top)[top.x,top.z]=[at3.x,at3.z];levels.bake(land,[at3.x,at3.z])}const spots=[{label:"centre",x:0,z:0},...found,{label:"above",x:0,z:0}];const ring=[[0,0]];for(const r2 of[6,12])for(let a=0;a<8;a++)ring.push([r2*Math.cos(a*.785398),r2*Math.sin(a*.785398)]);const around=[...spots.map(p=>[p.x,p.z]),[at3.x,at3.z]];const hs=levels.sample(around.flatMap(([x,z])=>ring.map(([dx,dz])=>[x+dx,z+dz])));const ground=around.map((_,i)=>Math.max(...hs.slice(i*ring.length,(i+1)*ring.length)));const stand=i=>Math.max(ground[i],sea)+EYE;const lake=p=>p.label.startsWith("lake");places=spots.map((p,i)=>({...p,y:p.label==="above"?Math.max(ground[0],sea)+aboveHeight():lake(p)?sea+EYE:stand(i)}));const named=places.find(p=>p.label===at3.name);eye=[at3.x,named?named.y:stand(spots.length),at3.z];mesh.bake([at3.x,at3.z]);light=lightAt(sky.current);relight(true)};const aboveHeight=()=>{const aspect=canvas2.clientWidth/Math.max(1,canvas2.clientHeight);const t=Math.tan(widestFov(aspect)*Math.PI/360);return R_MAX/(t*Math.min(1,aspect))};let clock2=0;const draw=(t=clock2)=>{clock2=t;const a=performance.now();gov.begin();dirty=false;frames++;const dpr=Math.min(window.devicePixelRatio||1,gov.knobs.dpr);const w3=Math.max(1,Math.round(canvas2.clientWidth*dpr));const h=Math.max(1,Math.round(canvas2.clientHeight*dpr));if(canvas2.width!==w3||canvas2.height!==h){canvas2.width=w3;canvas2.height=h}sky.scale=gov.knobs.sky;sky.draw(view2,eye[1]-Math.max(0,last?.sea??0),t);if(last?.place==="above"){gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,w3,h);gl.disable(gl.SCISSOR_TEST);gl.clearColor(0,0,0,1);gl.clear(gl.COLOR_BUFFER_BIT)}light=lightAt(sky.current);const weather=weatherOf(sky.current);const wx={...sky.water(),t:t%4096,vis:weather.vis,fogK:weather.fogK,thunder:weather.thunder,pRain:weather.rain,pSnow:weather.snow};mesh.draw(eye[1],[eye[0],eye[2]],light,view2,w3,h,sky,last?.sea??0,wx,gov.knobs.fall);gov.end(a);busyMs+=performance.now()-a};const applySky=()=>{const c=last?.sky;sky.set(gov.knobs.rays?c:{...c,rays:0},last?.time??12,last?.seed??0,last?.date,last?.lat,last?.journey)};const drifting=()=>{const w3=sky.water();return seaShows||w3["cover"]>.01||w3["starF"]>.01};const falling=()=>{const wx=weatherOf(sky.current);return wx.rain>.001||wx.snow>.001||wx.thunder>.001};const setConfig=config2=>{const next=[["land",seeded(config2.land,config2.seed),last&&seeded(last.land,last.seed)],["sea",config2.sea,last?.sea],["place",config2.place,last?.place],["sky",config2.sky,last?.sky],["time",[config2.time,config2.date,config2.lat,config2.journey],last&&[last.time,last.date,last.lat,last.journey]]];changed=next.filter(([,a,b])=>!last||!same(a,b)).map(([n])=>n);const prevSeed=last?.seed;last=config2;if(changed.includes("sky")||changed.includes("time")||last.seed!==prevSeed)applySky();if(changed.includes("land")||changed.includes("place"))world(config2);else if(changed.includes("time")){light=lightAt(sky.current);relight()}dirty=true;draw();return changed};return{setConfig,setView(v){if(bad(v,"the view"))return;view2=v;dirty=true},move(to){if(to&&bad(to,"the eye"))return;const home2=places.find(p=>p.label==="above");eye=to?[to[0],to[1],to[2]]:home2?[home2.x,home2.y,home2.z]:eye;dirty=true},focus(x,z){if(!last)return;levels.bake(seeded(last.land,last.seed),[x,z]);mesh.bake([x,z]);relight(true);dirty=true},invalidate(){dirty=true},tick(ms){glErrors(ms);if(dirty||falling()||ms-lastAt>=1e3/DRIFT_FPS-2&&drifting()){lastAt=ms;draw(ms/1e3)}},tier(pin){if(pin!==void 0)gov.pin(pin);return gov.tier},hold(down2){gov.hold(down2)},tris:mesh.tris,sample(points){return levels.sample(points)},shadeMs(){const px=new Uint8Array(4);const a=performance.now();shade.bake(light.dir);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);return Number((performance.now()-a).toFixed(1))},state(){return{phase:"ready",eye:[eye[0],eye[1],eye[2]],places,notes:[...notes,...limits,...problems],sky:sky.state(),tier:{n:gov.tier,pinned:gov.pinned,timer:gov.timer,...gov.knobs},frames,busyMs:Number(busyMs.toFixed(1))}},skyNow:()=>sky.current,changed:()=>changed,view:()=>view2,draw,perf(n=30){const px=new Uint8Array(4);const med=f3=>{const t=[];for(let i=0;i<n;i++){const a=performance.now();f3();gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);t.push(performance.now()-a)}t.sort((x,y)=>x-y);return Number((t[t.length>>1]??0).toFixed(1))};const all=med(draw);const only=med(()=>{sky.scale=gov.knobs.sky;sky.draw(view2,eye[1]-Math.max(0,last?.sea??0))});return{draw:all,sky:only,cube:sky.cubeCost()}},mem(){const mb=b=>Number((b/1048576).toFixed(2));const[sw,sh]=sky.state().size;const cube=128*128*4*(6*(4/3)+1);const parts={canvas:mb(canvas2.width*canvas2.height*8),levels:mb(levels.bytes()),shade:mb(shade.bytes()),mesh:mb(mesh.bytes()),sky:mb(sw*sh*4),cube:mb(cube),particles:0};return{total:Number(Object.values(parts).reduce((x,y)=>x+y,0).toFixed(1)),...parts,survey:mb(sv?.h.byteLength??0)}}}}var SLIDE=240;var shut=null;var pickerOpen=()=>shut!==null;function openPicker(p){shut?.();const root=el("div","glass picker");root.setAttribute("role","dialog");root.setAttribute("aria-label",p.title);const head=el("div","dhead");const x=el("button","ico","\xD7");x.type="button";x.setAttribute("aria-label","close");head.append(el("h2","",p.title),x);const search=el("input","search");search.type="search";search.placeholder="Search";search.setAttribute("aria-label","search");const tabs=el("div","tabs");const list=el("div","plist");root.append(head,...p.search?[search]:[],tabs,list);const start2=p.tabs.findIndex(([,items2])=>items2.some(i=>i.id===p.current));let tab=Math.max(0,start2);let query="";let seen=null;let timer2=0;const preview=it=>{if(seen?.id===it.id)return;seen=it;p.preview(it.id);for(const b of list.children)b.classList.toggle("hi",b.dataset["id"]===it.id);say(`Previewing ${it.name}`,[["Keep",()=>end(true)],["Cancel",()=>end(false)]])};const end=keep=>{clearTimeout(timer2);shut=null;root.inert=true;root.classList.add("going");setTimeout(()=>root.remove(),SLIDE);removeEventListener("keydown",key2,true);clear();if(keep&&seen)p.keep(seen.id);else if(seen)p.restore();p.done?.()};const key2=e=>{if(e.key==="Escape"){e.preventDefault();e.stopPropagation();end(false)}};addEventListener("keydown",key2,true);shut=()=>end(false);x.onclick=()=>end(false);const fill2=()=>{list.replaceChildren();const q=query.trim().toLowerCase();const items2=(p.tabs[tab]?.[1]??[]).filter(i=>!q||`${i.name} ${i.help}`.toLowerCase().includes(q));for(const it of items2){const b=el("button","item");b.type="button";b.dataset["id"]=it.id;if(it.id===p.current)b.classList.add("cur");if(it.id===seen?.id)b.classList.add("hi");b.append(el("span","nm",it.name),el("span","one",it.help));b.onclick=()=>{clearTimeout(timer2);if(!p.instant)return preview(it);if(it.id!==p.current){p.preview(it.id);seen=it}end(true)};b.onpointerenter=e=>{if(e.pointerType!=="mouse"||p.instant)return;clearTimeout(timer2);timer2=window.setTimeout(()=>preview(it),140)};list.append(b)}if(!items2.length)list.append(el("div","none","Nothing matches"))};const drawTabs=()=>{tabs.replaceChildren();p.tabs.forEach(([name],i)=>{const b=el("button","btn chip",name);b.type="button";b.classList.toggle("on",i===tab);b.onclick=()=>{tab=i;drawTabs();fill2()};tabs.append(b)});tabs.hidden=p.tabs.length<2};search.oninput=()=>{query=search.value;fill2()};drawTabs();fill2();document.body.append(root);if(p.search)search.focus({preventScroll:true});list.querySelector(".cur")?.scrollIntoView({block:"nearest"})}function presetRow(open,label="Preset"){const btn=el("button","btn name");btn.type="button";btn.onclick=open;return{row:row(label,btn),show:name=>{btn.textContent=name}}}var SOURCES2=["source"];var STEPS=["filter","merge"];var at2=(root,loc)=>loc.reduce((cur,t)=>cur[t],root);var op=st=>OPS[st.op];var short=label=>sentence(label.replace(/\s*\(.*$/,""));var nameOf=d=>sentence(d.name);var decimals=q=>(String(q.step??1).split(".")[1]??"").length;var fmt=(q,v)=>{const f3=x=>String(+x.toFixed(decimals(q)));return isRange(v)?`${f3(v[0]??0)}\u2013${f3(v[1]??0)}`:typeof v==="number"?f3(v):String(v)};var DEFAULT_WITH=[{op:"noise",type:"gradient",scale:313,octaves:2,gain:.5},{op:"gullies"}];function fill(raw){const d=op(raw);const out={op:raw.op};if(d.seeded||raw.seed!==void 0)out.seed=raw.seed??0;for(const q of d.params)out[q.n]=raw[q.n]??q.def;if(d.multi)out.lands=(raw.lands??[DEFAULT_WITH]).map(l=>l.map(fill));else if(d.group==="merge")out.with=(raw.with??d.defaultWith??DEFAULT_WITH).map(fill);return out}var newStep=(id,seed)=>fill({op:id,...seed===void 0?{}:{seed}});var items=groups=>groups.map(g=>[GROUP_NAMES[g]??g,Object.values(OPS).filter(d=>d.group===g).map(d=>({id:d.op,name:nameOf(d),help:d.help}))]);var presets=TEMPLATES.map(t=>{const c=toConfig(t.config).config;return{name:t.name,land:c.land,sea:c.sea}});var key=(land,sea)=>JSON.stringify({land,sea});var presetKeys=presets.map(p=>key(p.land,p.sea));function createLand(host,page){const open=new Set;const body=el("div","landrows");host.append(body);let sea=null;let seaWrite=()=>{};const preset=presetRow(()=>choosePreset(),"Land");const land=()=>page.config().land;const edit=(f3,then=true)=>{const root=structuredClone(land());f3(root);page.setLand({land:root});if(then)render()};let pending=null;const later=f3=>{if(!pending)requestAnimationFrame(()=>{const g=pending;pending=null;g?.()});pending=f3};const undo=(text,was)=>say(text,[["Undo",()=>{page.setLand(was);clear();render();sync()}]],9e3);const snap=()=>({land:structuredClone(land()),sea:page.config().sea});const choosePreset=()=>{const was=snap();const custom=!presetKeys.includes(key(was.land,was.sea));openPicker({title:"Preset",instant:true,tabs:[["Preset list",presets.map(p=>({id:p.name,name:p.name,help:landName(p.land)}))]],current:presets[presetKeys.indexOf(key(was.land,was.sea))]?.name,preview:id=>{const p=presets.find(x=>x.name===id);if(p)page.setLand({land:structuredClone(p.land),sea:p.sea})},restore:()=>page.setLand(was),keep:id=>{if(custom)undo(`Preset ${id}`,was)},done:()=>{render();sync()}})};const chooseStep=(loc,k)=>{const was=snap();const first=k===0;const current=k===void 0?void 0:at2(was.land,loc)[k]?.op;openPicker({title:k===void 0?"Add step":"Change step",tabs:items(first?SOURCES2:STEPS),search:true,...current?{current}:{},preview:id=>edit(root=>{const l=at2(root,loc);const st=newStep(id,k===void 0?void 0:l[k]?.seed);if(k===void 0)l.push(st);else l[k]=st},false),restore:()=>page.setLand(was),keep:()=>{},done:render})};const stepSlider=(st,q,set,toggle)=>{const r2=el("div","srow");const v0=st[q.n]??q.def;const out=el("button","val");out.type="button";const rng=isRange(v0);out.title=rng?"One value instead of a range":"A range instead of one value";out.setAttribute("aria-label",`${short(q.label)}: ${rng?"range, make it one value":"one value, make it a range"}`);out.onclick=toggle;const box=el("div",rng?"dual":"one");const s=slider({label:short(q.label),min:q.min??0,max:q.max??1,step:q.step??1,value:v0,input:vs=>{const v=rng?q.polar==="sector"?vs:vs.sort((a,b)=>a-b):vs[0];st[q.n]=v;out.textContent=fmt(q,v);later(()=>set(v))}});out.textContent=fmt(q,v0);box.append(...s.inputs);r2.append(el("span","lab",short(q.label)),out,box);return r2};const control=(loc,k,st,q,digest)=>{if(q.options){const r2=row(short(q.label),...q.options.map(o=>{const b=chip(sentence(o),()=>{edit(root=>{at2(root,loc)[k][q.n]=o})});lit(b,(st[q.n]??q.def)===o);return b}));r2.classList.add("wrap");return r2}const set=v=>edit(root=>{at2(root,loc)[k][q.n]=v},false);const toggle=()=>edit(root=>{const s=at2(root,loc)[k];const v=s[q.n]??q.def;if(isRange(v))s[q.n]=v.reduce((a,b)=>a+b,0)/2;else{const w3=((q.max??1)-(q.min??0))*.1;const m=v;s[q.n]=[Math.max(q.min??m,m-w3),Math.min(q.max??m,m+w3)];s.seed??=0}});return stepSlider(st,q,v=>{set(v);digest()},toggle)};const landRows=(loc,depth,union)=>{const box=el("div",depth?"land sub":"land");const list=at2(land(),loc);for(const[k,st]of list.entries())box.append(stepRow(loc,k,st,depth,k===0?union:void 0));const add=el("button","row addrow","Add step");add.type="button";add.onclick=()=>chooseStep(loc);box.append(add);return box};const stepRow=(loc,k,shared,depth,union)=>{const st={...shared};const d=op(st);const id=`${loc.join(".")}#${k}`;const wrap2=el("div","step");wrap2.dataset["k"]=String(k);const head=el("div","row srowh");const grip=el("button","ico grip","\u2807");grip.type="button";grip.setAttribute("aria-label","Move step");grip.setAttribute("aria-keyshortcuts","Alt+ArrowUp Alt+ArrowDown");grip.dataset["at"]=id;grip.disabled=k===0;const text=el("button","stext");text.type="button";text.setAttribute("aria-expanded",String(open.has(id)));const name=el("span","nm",nameOf(d));const dg=el("span","dg");const digest=()=>{const bits=d.params.slice(0,4).map(q=>`${short(q.label)} ${fmt(q,st[q.n]??q.def)}`);dg.textContent=d.multi?`${st.lands?.length??0} lands, ${st["how"]}`:bits.join(" \xB7 ")};digest();text.append(name,dg);text.onclick=()=>{if(open.has(id))open.delete(id);else open.add(id);render()};head.append(grip,text);if(k>0){const sw=el("button","switch");sw.type="button";sw.setAttribute("role","switch");sw.setAttribute("aria-label",`${nameOf(d)} on or off`);sw.setAttribute("aria-checked",String(!st.off));sw.onclick=()=>edit(root=>{const s=at2(root,loc)[k];if(s.off)delete s.off;else s.off=true});head.append(sw)}if(st.off)wrap2.classList.add("off");drag(grip,wrap2,loc,k);head.onkeydown=e=>{if(k===0||!e.altKey||e.key!=="ArrowUp"&&e.key!=="ArrowDown")return;e.preventDefault();const to=clamp(k+(e.key==="ArrowUp"?-1:1),1,at2(land(),loc).length-1);if(to===k)return;moveStep(loc,k,to);body.querySelector(`.grip[data-at="${loc.join(".")}#${to}"]`)?.focus()};wrap2.append(head);if(open.has(id)){const more=el("div","sbody");for(const q of d.params)more.append(control(loc,k,st,q,digest));if(d.seeded||st.seed!==void 0){const n=el("input","num");n.type="number";n.min="0";n.step="1";n.value=String(st.seed??0);n.setAttribute("aria-label","seed");const setSeed=v=>later(()=>edit(root=>{at2(root,loc)[k].seed=Math.max(0,Math.floor(v)||0)},false));n.oninput=()=>setSeed(Number(n.value));more.append(row("Seed",n,chip("Shuffle",()=>{const v=Math.floor(Math.random()*1e3);n.value=String(v);setSeed(v)})))}const help=el("p","help",d.help);if(d.by&&d.by!=="ours"){help.append(" ");if(d.link){const a=el("a","",d.by);a.href=d.link;a.target="_blank";a.rel="noopener";help.append(a)}else help.append(`(${d.by})`)}more.append(help);const acts=row("",chip("Change",()=>chooseStep(loc,k)));acts.classList.add("acts");if(union&&union.count>1&&k===0){acts.querySelector(".ctl")?.append(chip("Delete land",()=>removeLand(union.at,union.k,union.i,nameOf(d))))}else if(k>0)acts.querySelector(".ctl")?.append(chip("Delete",()=>removeStep(loc,k,nameOf(d))));more.append(acts);if(st.with)more.append(landRows([...loc,k,"with"],depth+1));if(st.lands){for(const i of st.lands.keys())more.append(landRows([...loc,k,"lands",i],depth+1,{i,count:st.lands.length,at:loc,k}));const add=el("button","row addrow","Add land");add.type="button";add.onclick=()=>edit(root=>{at2(root,loc)[k].lands.push([newStep("cone")])});more.append(add)}wrap2.append(more)}return wrap2};const removeStep=(loc,k,name)=>{const was=snap();edit(root=>{at2(root,loc).splice(k,1)});undo(`Deleted ${name}`,was)};const removeLand=(loc,k,i,name)=>{const was=snap();edit(root=>{at2(root,loc)[k].lands.splice(i,1)});undo(`Deleted land ${name}`,was)};const drag=(grip,wrap2,loc,k)=>{grip.onpointerdown=e=>{if(e.button||k===0)return;e.preventDefault();const sibs=[...wrap2.parentElement?.children??[]].filter(c=>c.classList.contains("step"));const rects=sibs.map(c=>c.getBoundingClientRect());const y0=e.clientY;let to=k;wrap2.classList.add("lift");const move=m=>{const dy=m.clientY-y0;const mid=(rects[k]?.top??0)+(rects[k]?.height??0)/2+dy;to=clamp(sibs.reduce((n,_,j)=>n+(j!==k&&j>0&&(rects[j]?.top??0)+(rects[j]?.height??0)/2<mid?1:0),0)+1,1,sibs.length-1);wrap2.style.transform=`translateY(${dy}px)`};const up=u=>{removeEventListener("pointermove",move);removeEventListener("pointerup",up);removeEventListener("pointercancel",up);wrap2.classList.remove("lift");wrap2.style.transform="";if(u.type==="pointerup"&&to!==k)moveStep(loc,k,to)};addEventListener("pointermove",move);addEventListener("pointerup",up);addEventListener("pointercancel",up)}};const moveStep=(loc,k,to)=>edit(root=>{const l=at2(root,loc);const[s]=l.splice(k,1);if(s)l.splice(to,0,s)});const seaValue=el("output");const sync=()=>{const c=page.config();const here=presetKeys.indexOf(key(c.land,c.sea));preset.show(presets[here]?.name??"Custom");if(sea&&document.activeElement!==sea)seaWrite(c.sea);seaValue.textContent=`${Math.round(c.sea)} m`};function render(){if(pickerOpen())return;const top=body.closest(".page")?.scrollTop??0;const ss=slider({label:"Sea level",min:-500,max:1500,step:5,value:0,input:([v])=>{later(()=>page.setLand({sea:v??0}));sync()}});sea=ss.inputs[0]??null;seaWrite=ss.write;const seaRow=row("Sea level",...ss.inputs,seaValue);seaRow.classList.add("slide");body.replaceChildren(seaRow,landRows([],0));sync();const sc=body.closest(".page");if(sc)sc.scrollTop=top}w()["__land"]={render,edit,choosePreset,chooseStep,moveStep,open,snap};return{render,sync,preset:preset.row}}var w=()=>window;var mark_default='<svg xmlns="http://www.w3.org/2000/svg" viewBox="-98 33 1217 1217" role="img" aria-label="Phylomorph">\n  <g transform="translate(0 1280) scale(.1 -.1)">\n    <path\n      fill="#f5f1e6"\n      d="M1819 9733 c-21 -25 -15 -258 11 -423 130 -827 413 -1352 947 -1754 302 -227 596 -350 1192 -497 364 -90 494 -129 659 -200 262 -112 491 -289 652 -505 84 -112 105 -127 134 -98 54 53 -97 679 -265 1104 -49 124 -236 491 -310 608 -191 302 -519 622 -850 827 -249 155 -408 224 -894 390 -607 207 -753 272 -1066 476 -141 93 -182 107 -210 72z"\n    />\n    <path\n      fill="#b6c98e"\n      d="M9315 12163 c-435 -377 -732 -546 -1535 -876 -188 -77 -551 -256 -636 -314 -40 -26 -92 -73 -116 -103 -36 -46 -61 -64 -143 -105 -94 -47 -104 -55 -157 -127 -39 -51 -95 -107 -169 -167 -70 -57 -132 -118 -166 -163 -31 -40 -101 -120 -157 -178 -100 -103 -113 -123 -156 -240 -12 -35 -39 -76 -74 -113 -56 -60 -104 -142 -126 -212 -7 -22 -32 -80 -55 -130 -24 -49 -50 -125 -59 -167 -9 -44 -33 -112 -56 -157 -91 -182 -189 -642 -234 -1106 -34 -335 -51 -1247 -25 -1338 22 -80 62 -94 148 -51 52 26 53 28 115 158 75 158 137 252 257 391 237 275 477 439 1069 732 634 313 891 476 1235 783 830 741 1216 1760 1215 3213 0 322 -3 340 -55 345 -26 2 -45 -10 -120 -75z"\n    />\n    <path\n      d="M5532 6567 c-84 -47 -128 -391 -81 -645 136 -748 -418 -1439 -1506 -1875 -172 -69 -464 -174 -605 -217 -526 -161 -928 -306 -1185 -429 -825 -394 -1325 -918 -1420 -1489 -81 -489 388 -1046 1062 -1262 425 -136 1016 -157 1529 -54 532 106 873 241 1729 682 572 296 945 401 1381 389 176 -5 226 -9 317 -31 357 -84 468 -298 200 -386 -451 -149 -396 -517 92 -620 653 -138 1386 281 1314 753 -60 392 -700 793 -1454 912 -484 75 -897 60 -1495 -55 -721 -140 -1186 -74 -1435 202 -166 183 -158 450 21 727 80 123 327 366 509 501 271 201 341 254 454 349 478 400 711 719 818 1119 24 87 26 115 27 282 0 215 -11 274 -96 494 -78 202 -91 279 -84 468 6 149 5 159 -14 178 -23 23 -45 25 -78 7z"\n      fill="#d9a64a"\n    />\n  </g>\n</svg>\n';var word_default='<svg xmlns="http://www.w3.org/2000/svg" viewBox="90 71 3183 676" role="img" aria-label="Phylomorph">\n  <defs>\n    <linearGradient id="t2-word-y" gradientUnits="userSpaceOnUse" x1="0" y1="2700" x2="0" y2="1940">\n      <stop offset="0" stop-color="#f5f1e6" />\n      <stop offset="1" stop-color="#d9a64a" />\n    </linearGradient>\n  </defs>\n  <g transform="translate(0 780) scale(.1 -.1)">\n    <path\n      fill="#f5f1e6"\n      d="M13020 6963 c-8 -3 -76 -33 -150 -66 -167 -74 -398 -163 -550 -211 -128 -41 -157 -57 -169 -89 -20 -53 22 -88 128 -107 90 -17 145 -45 186 -93 74 -86 69 11 72 -1482 4 -1529 -2 -1775 -40 -1877 -45 -124 -105 -179 -241 -222 -91 -30 -136 -63 -136 -103 0 -32 40 -70 81 -78 19 -3 316 -5 661 -3 626 3 626 3 652 27 51 48 26 117 -48 140 -17 5 -56 17 -87 26 -99 30 -192 117 -218 206 -29 98 -32 266 -29 2063 2 1829 2 1829 -26 1852 -26 23 -55 29 -86 17z M30310 6953 c-8 -3 -82 -36 -165 -73 -145 -65 -487 -196 -571 -219 -62 -17 -94 -46 -94 -86 0 -44 26 -62 124 -85 128 -29 189 -80 233 -190 17 -42 18 -132 21 -1587 3 -1683 5 -1613 -54 -1744 -37 -81 -93 -130 -186 -160 -118 -37 -158 -97 -102 -150 26 -24 26 -24 614 -24 588 0 588 0 614 24 52 49 21 105 -75 136 -116 38 -170 82 -211 170 -23 50 -23 50 -26 744 -3 777 -6 737 70 883 89 172 271 278 508 294 317 23 540 -152 613 -482 21 -96 22 -116 22 -734 0 -592 -1 -639 -19 -692 -27 -84 -67 -125 -162 -169 -115 -53 -142 -99 -88 -150 26 -24 26 -24 592 -27 525 -2 570 -1 602 15 74 38 60 107 -27 138 -162 59 -223 107 -268 208 -44 101 -46 135 -49 785 -3 652 -6 709 -52 892 -111 442 -494 683 -989 621 -208 -27 -423 -127 -599 -280 -84 -73 -101 -80 -130 -52 -21 22 -21 22 -26 987 -5 966 -5 966 -33 990 -27 23 -55 29 -87 17z M6805 6931 c-153 -69 -354 -146 -559 -216 -258 -87 -286 -103 -272 -159 8 -33 28 -43 127 -62 149 -28 226 -93 255 -214 15 -66 4 -3073 -12 -3166 -17 -102 -42 -161 -90 -214 -46 -51 -75 -67 -188 -99 -68 -20 -94 -32 -109 -53 -28 -37 -15 -76 33 -101 33 -17 74 -18 662 -15 618 3 627 3 655 24 65 48 35 106 -74 140 -122 39 -186 108 -226 245 -20 71 -21 99 -24 663 -4 633 -2 667 49 803 101 271 441 436 751 364 272 -63 386 -191 454 -511 27 -129 28 -1287 0 -1369 -37 -110 -93 -163 -207 -197 -57 -17 -100 -52 -100 -82 0 -25 40 -61 75 -67 17 -3 283 -7 593 -9 503 -3 566 -2 594 13 72 36 57 106 -29 136 -105 38 -173 76 -206 118 -94 116 -96 128 -102 874 -6 797 -16 880 -122 1084 -101 195 -338 379 -549 424 -354 77 -743 -28 -1042 -283 -83 -70 -115 -83 -140 -58 -16 15 -17 99 -22 984 -3 532 -9 975 -14 985 -20 41 -93 49 -161 18z M3355 6680 c-683 -41 -1328 -218 -1820 -501 -169 -97 -467 -336 -501 -401 -17 -32 -13 -58 9 -58 8 0 90 51 183 113 339 227 686 369 1016 417 148 22 188 21 328 -7 191 -38 293 -155 324 -370 12 -81 14 -312 13 -1348 -3 -1335 -3 -1355 -52 -1497 -35 -102 -134 -179 -280 -219 -108 -29 -137 -50 -133 -97 2 -25 11 -41 31 -56 28 -21 37 -21 637 -24 701 -3 837 3 875 38 58 54 17 102 -116 136 -188 49 -285 146 -322 320 -16 80 -14 2939 3 3021 40 191 282 280 612 224 184 -32 304 -75 431 -157 245 -158 377 -341 455 -633 36 -132 37 -141 37 -316 0 -172 -2 -185 -32 -295 -34 -122 -79 -239 -115 -299 -193 -322 -635 -514 -1023 -445 -105 19 -142 10 -159 -37 -23 -67 17 -105 148 -143 129 -38 247 -49 431 -43 280 11 480 58 690 162 352 175 593 431 703 746 135 385 98 722 -115 1043 -262 395 -730 642 -1348 712 -164 18 -697 27 -910 14z M14990 5303 c-363 -34 -565 -117 -829 -338 -237 -199 -357 -399 -443 -740 -75 -298 -35 -622 114 -924 161 -327 494 -587 873 -683 126 -32 136 -33 335 -33 203 1 206 1 343 37 405 107 758 393 933 755 78 161 134 403 134 578 0 365 -160 738 -420 978 -248 229 -462 326 -805 362 -137 14 -163 15 -235 8z m129 -274 c251 -40 472 -274 595 -629 101 -288 111 -772 21 -1045 -95 -290 -237 -437 -477 -495 -146 -35 -288 -18 -428 53 -210 105 -409 451 -482 834 -21 108 -17 535 5 646 91 453 386 698 766 636z M17375 5286 c-22 -8 -96 -41 -165 -74 -69 -33 -213 -96 -320 -141 -222 -94 -237 -102 -246 -136 -10 -41 18 -71 90 -95 86 -28 148 -83 178 -158 23 -57 23 -57 23 -812 0 -679 -2 -762 -17 -829 -32 -134 -79 -189 -210 -242 -87 -36 -108 -53 -108 -89 0 -41 30 -61 107 -71 78 -10 610 -10 884 -1 206 8 229 15 229 73 0 37 -29 62 -101 89 -68 26 -142 86 -169 140 -38 75 -41 139 -38 855 3 690 3 690 26 746 84 209 300 341 557 341 304 0 505 -186 554 -512 15 -95 24 -1005 13 -1203 -9 -159 -11 -171 -41 -232 -37 -75 -73 -104 -167 -135 -94 -32 -123 -77 -80 -127 24 -28 24 -28 293 -36 376 -12 823 -3 861 17 34 17 45 47 31 83 -9 24 -37 39 -143 78 -74 27 -130 88 -157 172 -20 63 -23 95 -29 418 -11 484 -3 1012 16 1090 78 319 521 489 839 322 138 -73 225 -197 269 -387 25 -105 25 -105 28 -750 3 -703 4 -688 -55 -777 -26 -39 -46 -55 -114 -88 -99 -49 -123 -70 -123 -105 0 -72 51 -78 688 -79 450 -1 477 1 501 47 31 57 -4 100 -108 132 -126 40 -198 131 -222 282 -6 39 -9 300 -7 688 3 675 -1 755 -48 918 -58 200 -180 378 -320 468 -128 82 -261 122 -439 130 -329 17 -555 -69 -848 -320 -115 -99 -134 -101 -209 -18 -255 278 -423 353 -757 339 -248 -11 -419 -79 -648 -259 -134 -105 -153 -95 -163 80 -7 131 -15 155 -61 171 -18 6 -32 11 -33 10 -1 0 -19 -6 -41 -13z M22550 5285 c-454 -63 -890 -415 -1044 -843 -75 -210 -90 -291 -90 -507 0 -195 1 -203 32 -320 97 -357 238 -573 501 -769 246 -183 494 -261 826 -261 187 1 311 24 490 94 229 88 495 301 647 516 162 228 263 580 238 829 -49 501 -238 823 -636 1083 -250 163 -601 228 -964 178z m280 -256 c100 -15 236 -86 320 -166 366 -345 473 -1179 217 -1688 -74 -147 -184 -245 -335 -298 -225 -79 -481 -16 -644 161 -212 228 -343 616 -340 1005 4 416 104 701 303 867 134 111 289 150 479 119z M25806 5289 c-130 -26 -278 -119 -423 -266 -152 -153 -182 -138 -183 88 0 140 -19 179 -85 179 -15 0 -122 -42 -238 -94 -117 -52 -276 -120 -355 -152 -78 -31 -154 -68 -167 -82 -49 -49 -22 -90 77 -118 51 -15 73 -28 113 -68 93 -94 89 -52 93 -896 3 -795 2 -823 -49 -928 -36 -74 -89 -119 -181 -152 -99 -36 -134 -79 -104 -125 31 -47 50 -49 655 -41 601 8 611 9 624 57 13 50 -20 77 -143 114 -111 33 -173 96 -212 214 -21 65 -21 76 -20 721 1 724 -3 678 67 825 74 155 225 269 358 269 85 -1 128 -25 217 -124 93 -103 131 -123 221 -118 212 12 353 300 248 506 -41 79 -109 139 -196 172 -67 26 -236 36 -317 19z M27109 5234 c-134 -66 -341 -160 -453 -204 -147 -59 -164 -134 -41 -185 59 -24 122 -90 142 -149 17 -48 18 -139 17 -1486 -1 -1543 1 -1505 -53 -1615 -57 -116 -150 -186 -277 -210 -120 -23 -166 -66 -130 -120 32 -49 28 -49 760 -47 664 0 690 1 715 20 29 21 36 42 27 78 -8 32 -44 49 -142 67 -141 27 -238 96 -287 205 -26 59 -41 413 -34 782 6 329 12 340 159 288 232 -82 451 -94 692 -40 560 127 944 497 1107 1067 34 120 34 120 34 345 0 225 0 225 -38 365 -62 227 -150 389 -302 553 -190 205 -393 310 -660 342 -282 34 -568 -46 -807 -226 -101 -76 -145 -89 -164 -46 -4 9 -10 65 -13 124 -6 94 -9 110 -31 133 -37 39 -72 33 -221 -41z m1051 -354 c246 -86 420 -271 510 -539 47 -139 60 -218 66 -406 8 -203 -4 -312 -47 -450 -148 -473 -495 -688 -900 -556 -150 49 -263 131 -344 253 -66 100 -77 143 -86 343 -11 214 -4 965 9 1016 38 150 205 304 383 354 86 24 324 15 409 -15z"\n    />\n    <path\n      fill="url(#t2-word-y)"\n      d="M9260 5261 c-134 -7 -166 -18 -177 -60 -3 -13 -2 -36 3 -50 9 -26 18 -31 176 -105 55 -26 90 -51 126 -91 66 -72 85 -108 199 -374 53 -124 125 -291 160 -371 107 -240 251 -585 313 -750 32 -85 85 -222 118 -305 106 -268 107 -301 17 -640 -60 -228 -74 -245 -366 -465 -338 -255 -470 -422 -541 -685 -87 -320 76 -642 407 -808 298 -149 676 -152 1145 -11 132 40 288 105 557 230 545 254 875 382 1198 463 537 135 991 176 1538 141 204 -13 227 -11 213 25 -3 9 -20 22 -38 29 -41 17 -260 50 -428 66 -69 7 -159 16 -200 20 -451 52 -1127 -64 -1935 -330 -590 -195 -790 -240 -1060 -240 -240 0 -366 39 -488 150 -87 79 -111 138 -115 280 -7 200 19 273 188 546 320 514 326 526 360 728 18 108 35 148 155 356 173 300 326 592 648 1235 164 329 315 617 340 651 58 79 118 129 214 179 91 48 121 82 107 122 -21 61 -34 63 -509 63 -474 0 -488 -2 -509 -62 -16 -45 12 -72 101 -102 178 -59 229 -170 168 -365 -75 -235 -537 -1205 -587 -1232 -51 -27 -85 15 -162 203 -20 48 -77 176 -127 285 -261 568 -349 795 -349 896 0 109 47 169 160 205 73 24 100 48 100 90 0 37 -17 60 -52 70 -40 13 -889 23 -1068 13z"\n    />\n  </g>\n</svg>\n';var DETENTS=[.5,.88];var when=iso=>{const d=new Date(iso);const h=d.getHours();const month=d.toLocaleString("en-US",{month:"short"});return`${month} ${d.getDate()} ${h%12||12}:${String(d.getMinutes()).padStart(2,"0")}${h<12?"am":"pm"}`};var PRESETS=WEATHER_PRESETS2;var values=w3=>{const p=(typeof w3==="string"?PRESETS[w3]:w3)??PRESETS["clear"]??{};return{cloudCover:p.cloudCover??0,precipitation:p.precipitation??0,precipitationType:p.precipitationType??"rain",windSpeed:p.windSpeed??0,visibility:p.visibility??30,thunder:p.thunder??0}};var celestial2=c=>{const p=(typeof c==="string"?CELESTIAL_PRESETS2[c]:c)??{};return{...p,bortle:p.bortle??6,meteors:p.meteors??0,aurora:p.aurora??0}};var matching=w3=>Object.keys(PRESETS).find(id=>{const p=values(id);return["cloudCover","precipitation","precipitationType","windSpeed","visibility"].every(k=>p[k]===w3[k]||k==="precipitationType"&&!p.precipitation&&!w3.precipitation)});var mmOf=pos=>pos<=0?0:.1*1e3**((pos-1)/99);var posOfMm=mm=>mm<.05?0:1+99*Math.log10(Math.min(mm,100)/.1)/3;var kmOf=pos=>.05*6e3**(pos/100);var posOfKm=km=>100*Math.log10(clamp(km,.05,300)/.05)/Math.log10(6e3);var pct=x=>`${Math.round(x*100)}%`;function createSheet(page){const sheet2=el("div","glass");sheet2.id="sheet";sheet2.setAttribute("role","dialog");sheet2.setAttribute("aria-label","settings");const head=el("div","dhead");const grab=el("div","grab");const close=el("button","ico","\xD7");close.type="button";close.setAttribute("aria-label","close");const copy=el("button","ico");copy.type="button";copy.setAttribute("aria-label","copy report");copy.title="Copy report";const COPY_ICON='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>';const DONE_ICON='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';copy.innerHTML=COPY_ICON;const back=el("button","ico back","\u2039");back.type="button";back.setAttribute("aria-label","back");back.hidden=true;const title=el("h2","","");copy.classList.add("push");const brand=el("a","brand");brand.href="../index.html";brand.setAttribute("aria-label","Phylomorph home");brand.innerHTML=mark_default+word_default;head.append(grab,back,brand,title,copy,close);const body=el("div","dbody");const top=el("div","page top");const detail=el("div","page detail");detail.inert=true;body.append(top,detail);sheet2.append(head,body);let deep=null;const drill=(name,content,from)=>{deep={name,from};detail.replaceChildren(content);detail.scrollTop=0;title.textContent=name;back.hidden=false;brand.hidden=true;body.classList.add("deep");top.inert=true;detail.inert=false;if(name==="Land")renderLand();back.focus({preventScroll:true})};const up=()=>{if(!deep)return;const from=deep.from;deep=null;title.textContent="";back.hidden=true;brand.hidden=false;body.classList.remove("deep");top.inert=false;detail.inert=true;from.focus({preventScroll:true})};back.onclick=up;const more=(name,content,r2)=>{const b=el("button","ico more","\u203A");b.type="button";b.setAttribute("aria-label",`${name} details`);b.onclick=()=>drill(name,content,b);r2.querySelector(".ctl")?.append(b);return r2};const refreshers=[];const pane=name=>{const s=el("section","psec");s.setAttribute("aria-label",name);return s};const presets2=pane("Place, sky and land");top.append(presets2);const placeName=(l,lakes2)=>l.startsWith("lake")?lakes2.length>1?`Lake ${l.slice(5)}`:"Lake":l[0]?.toUpperCase()+l.slice(1);const placeNow=()=>{const here=page.config().place;return typeof here==="string"?here:here.distance===0?"centre":""};const placeRow=presetRow(()=>{const labels=page.places();const lakes2=labels.filter(l=>l.startsWith("lake"));const was=placeNow();openPicker({title:"Place",instant:true,tabs:[["Places",labels.map(l=>({id:l,name:placeName(l,lakes2),help:""}))]],current:was,preview:l=>page.go(l),restore:()=>{},keep:()=>{},done:()=>{for(const f3 of refreshers)f3()}})},"Place");const gap=el("span","ico");gap.style.visibility="hidden";placeRow.row.querySelector(".ctl")?.append(gap);presets2.append(placeRow.row);refreshers.push(()=>{const labels=page.places();const now2=placeNow();placeRow.show(now2?placeName(now2,labels.filter(l=>l.startsWith("lake"))):"Custom")});const sky=pane("Sky");const cfg=()=>page.config().sky??{};const setWeather=o=>page.setSky({...cfg(),weather:{...values(cfg().weather),...o}});const setCel=o=>{const{label:_l,id:_i,milkyWay:_m,...rest}=celestial2(cfg().celestial);page.setSky({...cfg(),celestial:{...rest,...o}})};const describe=id=>{const p=values(id);return`${pct(p.cloudCover)} cloud${p.precipitation?`, ${p.precipitationType}`:""}${p.thunder>.5?", thunder":""}`};const preset=presetRow(()=>{const was=cfg().weather;openPicker({title:"Preset",instant:true,tabs:[["Preset list",Object.keys(PRESETS).map(id=>({id,name:PRESETS[id].label??id,help:describe(id)}))]],current:matching(values(was)),preview:id=>page.setSky({...cfg(),weather:id}),restore:()=>page.setSky({...cfg(),weather:was}),keep:()=>{},done:()=>{for(const f3 of refreshers)f3()}})},"Sky");presets2.append(more("Sky",sky,preset.row));refreshers.push(()=>{const hit=matching(values(cfg().weather));preset.show(hit?PRESETS[hit].label??hit:"Custom")});const slider2=(label,lo,hi,step,get,set,show,to,from)=>{const out=el("output");const s=slider({label,min:lo,max:hi,step,value:0,input:([v])=>{out.textContent=show(v??0);set(v??0)},...to?{to}:{},...from?{from}:{}});const r2=row(label,...s.inputs,out);r2.classList.add("slide");refreshers.push(()=>{s.write(get());out.textContent=show(get())});sky.append(r2);return r2};const mm=x=>`${x<1?x.toFixed(2):x<10?x.toFixed(1):Math.round(x)} mm/h`;slider2("Cloud cover",0,1,.01,()=>values(cfg().weather).cloudCover,v=>setWeather({cloudCover:v}),pct);const pr=slider2("Precipitation",0,100,1,()=>values(cfg().weather).precipitation,v=>setWeather({precipitation:v}),v=>v?mm(v):"off",p=>+mmOf(p).toPrecision(2),posOfMm);const kinds=["rain","snow"].map(k=>[k,chip(k==="rain"?"Rain":"Snow",()=>setWeather({precipitationType:k}))]);const kindRow=el("div","kinds");kindRow.append(...kinds.map(([,b])=>b));pr.querySelector(".ctl")?.append(kindRow);refreshers.push(()=>{for(const[k,b]of kinds)lit(b,values(cfg().weather).precipitationType===k)});slider2("Wind",0,30,.5,()=>values(cfg().weather).windSpeed,v=>setWeather({windSpeed:v}),v=>v?`${v.toFixed(v%1?1:0)} m/s`:"off");slider2("Visibility",0,100,1,()=>values(cfg().weather).visibility,v=>setWeather({visibility:v}),km=>km<1?`${Math.round(km*1e3)} m`:`${km<10?km.toFixed(1):Math.round(km)} km`,p=>+kmOf(p).toPrecision(2),posOfKm);slider2("Thunder",0,1,.01,()=>values(cfg().weather).thunder,v=>setWeather({thunder:v}),v=>v?pct(v):"off");const moonPic=el("canvas","moonpic");const phaseName=a=>["New moon","Waxing crescent","First quarter","Waxing gibbous","Full moon","Waning gibbous","Last quarter","Waning crescent"][Math.round(a*8)%8]??"";const moonRow=slider2("Moon",0,1,.005,page.moonAge,()=>{},v=>{drawMoon(moonPic,v);moonPic.title=phaseName(v);moonPic.setAttribute("aria-label",phaseName(v));return phaseName(v)});moonRow.querySelector("output")?.replaceWith(moonPic);for(const i of moonRow.querySelectorAll("input"))i.disabled=true;slider2("Latitude",-90,90,1,()=>page.config().lat,v=>page.setWhen({lat:v}),v=>Math.round(v)?`${Math.abs(Math.round(v))}\xB0 ${v>0?"N":"S"}`:"0\xB0");slider2("Journey",0,100,1,()=>page.config().journey,v=>page.setWhen({journey:v}),v=>v?`${v<1?v.toFixed(2):v<10?v.toFixed(1):Math.round(v)} light years`:"at the Sun",p=>p<=0?0:+(.1*1e3**((p-1)/99)).toPrecision(3),v=>v<.05?0:1+99*Math.log10(Math.min(v,100)/.1)/3);const dateBtn=el("button","btn chip");dateBtn.type="button";const dateIn=el("input");dateIn.type="date";dateIn.className="dateIn";dateIn.setAttribute("aria-label","date");dateIn.onchange=()=>{if(dayNumber(dateIn.value)!==null)page.setWhen({date:dateIn.value})};dateBtn.onclick=()=>{try{dateIn.showPicker()}catch(e){note(`no date picker from the browser, so the date field is opened instead: ${e}`);dateIn.focus();dateIn.click()}};const dateRow=row("Date",dateBtn,dateIn);refreshers.push(()=>{dateBtn.textContent=page.config().date;if(/^\d{4}-/.test(page.config().date))dateIn.value=page.config().date});sky.append(dateRow);slider2("Light pollution",1,9,1,()=>celestial2(cfg().celestial).bortle,v=>setCel({bortle:v}),v=>String(Math.round(v)));slider2("Aurora",0,1,.01,()=>celestial2(cfg().celestial).aurora,v=>setCel({aurora:v}),v=>v?pct(v):"off");slider2("Meteors",0,6e4,6,()=>celestial2(cfg().celestial).meteors,v=>setCel({meteors:v}),v=>v?`${v<600?(v/60).toFixed(1):Math.round(v/60)}/min`:"off");slider2("Sunbeams",0,1,.01,()=>cfg().rays??0,v=>page.setSky({...cfg(),rays:v}),v=>v?pct(v):"off");slider2("Contrails",0,1,.01,()=>Number(cfg().contrails??0),v=>page.setSky({...cfg(),contrails:v}),v=>v?pct(v):"off");const land=pane("Land");const editor=createLand(land,page);presets2.append(more("Land",land,editor.preset));const seedIn=el("input","seed");seedIn.type="number";seedIn.min="0";seedIn.step="1";seedIn.inputMode="numeric";seedIn.setAttribute("aria-label","seed");seedIn.onchange=()=>page.setLand({seed:Math.max(0,Math.floor(Number(seedIn.value))||0)});const dice=el("button","ico");dice.type="button";dice.setAttribute("aria-label","a new seed");dice.title="A new seed";dice.innerHTML='<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="3.5"/><circle cx="9" cy="9" r="1.3" fill="currentColor"/><circle cx="15" cy="15" r="1.3" fill="currentColor"/><circle cx="15" cy="9" r="1.3" fill="currentColor"/><circle cx="9" cy="15" r="1.3" fill="currentColor"/></svg>';dice.onclick=()=>{page.setLand({seed:1+Math.floor(Math.random()*99999)});for(const f3 of refreshers)f3()};presets2.append(row("Seed",seedIn,dice));refreshers.push(()=>{if(document.activeElement!==seedIn)seedIn.value=String(page.config().seed)});const msgs=pane("Messages");const msgSum=el("span","built");let newer=false;let seenErrors=0;const RECENT=10*6e4;const msgEl=e=>{const p=el("p",e.lv==="err"?"msg bad":"msg");p.append(el("span","at",span(e)),document.createTextNode(e.msg));if(e.n>1)p.append(el("span","times",`\xD7${e.n}`));return p};const msgCount=el("span","count");const fillMessages=()=>{const{log:log2,previous:previous2}=page.messages();const err=log2.findLast(e=>e.lv==="err");const lead=err&&Date.now()-err.last<RECENT?err:log2.at(-1);msgSum.textContent=lead?lead.msg:"None";msgSum.classList.toggle("bad",lead?.lv==="err");msgCount.textContent=log2.length?log2.length>99?"99+":String(log2.length):"";msgCount.classList.toggle("bad",log2.some(e=>e.lv==="err"));const newest=l=>l.slice().reverse().map(msgEl);msgs.replaceChildren(...log2.length?newest(log2):[el("p","msg","Nothing to say.")],...previous2.length?[el("h3","msghead","Previous session"),...newest(previous2)]:[]);if(body.classList.contains("deep")&&title.textContent==="Messages")seenErrors=problems.length;showBadge()};const msgRow=more("Messages",msgs,row("Messages",msgSum));msgRow.classList.add("msgrow");const msgMore=msgRow.querySelector(".ico.more");msgMore?.append(msgCount);msgMore?.addEventListener("click",()=>{seenErrors=problems.length;fillMessages()});msgRow.addEventListener("click",e=>{if(!msgMore?.contains(e.target))msgMore?.click()});presets2.append(msgRow);refreshers.push(fillMessages);refreshers.push(editor.sync);const renderLand=editor.render;const about=pane("Version");top.append(about);const reload=el("button","ico reload");reload.type="button";reload.setAttribute("aria-label","reload");reload.title="Reload";reload.innerHTML='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 4v4.5h-4.5"/></svg>';reload.onclick=()=>location.reload();about.append(row("Version",el("span","built",when(page.built)),reload));const report=el("textarea","report");report.readOnly=true;report.hidden=true;report.setAttribute("aria-label","report");copy.onclick=async()=>{const text=JSON.stringify(page.report(),null,1);try{await navigator.clipboard.writeText(text);copy.innerHTML=DONE_ICON;copy.setAttribute("aria-label","copied");setTimeout(()=>{copy.innerHTML=COPY_ICON;copy.setAttribute("aria-label","copy report")},1800)}catch(e){note(`the clipboard refused the report, so it is shown to copy by hand: ${e}`);report.value=text;report.hidden=false;report.scrollIntoView({block:"nearest"});report.select()}};about.append(report);const checkNewer=async()=>{if(document.hidden)return;try{const res=await fetch(`built.txt?${Date.now()}`,{cache:"no-store"});if(!res.ok)throw new Error(`built.txt: ${res.status}`);const t=(await res.text()).trim();if(!/^\d{4}-/.test(t))throw new Error(`built.txt is not a build stamp: ${t.slice(0,40)}`);if(t!==page.built)newer=true}catch(e){note(`whether a new version is out could not be checked: ${e}`)}reload.classList.toggle("newer",newer);reload.title=newer?"New version: reload":"Reload";reload.setAttribute("aria-label",newer?"new version: reload":"reload");showBadge()};const button=el("button","btn glass");button.id="sheetbtn";button.type="button";button.setAttribute("aria-label","settings");button.innerHTML='<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/></svg>';function showBadge(){const fresh=problems.length>seenErrors;button.classList.toggle("bad",fresh);button.classList.toggle("newer",newer&&!fresh);button.title=fresh?"new errors: see Messages":newer?"a new version: reload in the sheet":"settings"}onProblem(fillMessages);showBadge();document.body.append(sheet2,button);const phone=matchMedia("(max-width: 699px)");let isOpen=false;let frac=DETENTS[0]??.5;const px=()=>Math.round(innerHeight*frac);const apply2=()=>{document.body.classList.toggle("sheet-open",isOpen);const s=document.documentElement.style;s.setProperty("--col",!phone.matches&&isOpen?"360px":"0px");s.setProperty("--inset",phone.matches&&isOpen?`${px()}px`:"0px");sheet2.style.height=phone.matches?`${px()}px`:""};const open=()=>{isOpen=true;for(const f3 of refreshers)f3();renderLand();apply2();void checkNewer();close.focus({preventScroll:true})};const shut2=()=>{const inside=sheet2.contains(document.activeElement);isOpen=false;apply2();if(inside)button.focus({preventScroll:true})};addEventListener("keydown",e=>{if(e.key!=="Escape"||!isOpen||e.defaultPrevented)return;if(deep)up();else shut2()});button.onclick=open;close.onclick=shut2;phone.onchange=apply2;addEventListener("resize",apply2);let g=null;grab.addEventListener("pointerdown",e=>{grab.setPointerCapture(e.pointerId);g={y:e.clientY,h:px()};sheet2.classList.add("drag")});grab.addEventListener("pointermove",e=>{if(!g)return;frac=clamp((g.h-(e.clientY-g.y))/innerHeight,.05,.92);apply2()});const release=()=>{if(!g)return;g=null;sheet2.classList.remove("drag");const all=[0,...DETENTS];const near=all.reduce((a,b)=>Math.abs(b-frac)<Math.abs(a-frac)?b:a);if(near===0){frac=DETENTS[0]??.5;shut2()}else{frac=near;apply2()}};grab.addEventListener("pointerup",release);grab.addEventListener("pointercancel",release);apply2();setInterval(checkNewer,12e4);document.addEventListener("visibilitychange",()=>void checkNewer());void checkNewer();return{refresh(){if(isOpen)for(const f3 of refreshers)f3()},open,close:shut2,detent(n){if(n===0)return shut2();frac=DETENTS[n-1]??.5;open()}}}function drawMoon(cv,age){const dpr=window.devicePixelRatio||1;const n=Math.round(22*dpr);if(cv.width!==n){cv.width=n;cv.height=n}const c=cv.getContext("2d");if(!c)return;const img=c.createImageData(n,n);const e=2*Math.PI*age;const sx=Math.sin(e);const sz=-Math.cos(e);const r2=n/2-1;for(let y=0;y<n;y++)for(let x=0;x<n;x++){const u=(x+.5-n/2)/r2;const v=(y+.5-n/2)/r2;const d=u*u+v*v;const edge=Math.min(1,Math.max(0,(1-Math.sqrt(d))*r2));if(edge<=0)continue;const light=Math.min(1,Math.max(0,(u*sx+Math.sqrt(Math.max(0,1-d))*sz)*r2*.6+.5));const g=Math.round(40+215*light);const i=(y*n+x)*4;img.data[i]=g;img.data[i+1]=g;img.data[i+2]=g;img.data[i+3]=Math.round(255*edge)}c.putImageData(img,0,0)}var YEAR=365.2425;var MIN_PER=420;var SKY=[[0,10,20,52],[4,18,28,74],[5,46,44,110],[5.6,168,88,128],[6.1,236,140,96],[6.8,242,190,136],[8,108,170,222],[12,78,150,216],[16.5,96,164,220],[17.6,238,168,104],[18.4,226,112,76],[19,164,74,120],[19.7,60,48,112],[20.7,22,32,80],[24,10,20,52]];var skyAt=hr=>{let i=1;while(i<SKY.length-1&&(SKY[i]?.[0]??24)<hr)i++;const[h0,r0,g0,b0]=SKY[i-1]??[0,0,0,0];const[h1,r1,g1,b1]=SKY[i]??[24,0,0,0];const k=clamp((hr-h0)/(h1-h0),0,1);const m=(a,b)=>Math.round(a+(b-a)*k);return[m(r0,r1),m(g0,g1),m(b0,b1)]};var css=([r2,g,b])=>`rgb(${r2},${g},${b})`;var inkOf=([r2,g,b])=>{const lin=byte=>{const v=byte/255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4};const l=.2126*lin(r2??0)+.7152*lin(g??0)+.0722*lin(b??0);return(l+.05)/.05>1.05/(l+.05)?"#000":"#fff"};var inkAt=hr=>inkOf(skyAt((hr%24+24)%24));var WINTER=[24,36,84];var SUMMER=[96,148,206];var seasonAt=(day,lat)=>{const s=Math.sin(2*Math.PI*(day-80.5)/YEAR);const k=clamp(.5+.5*(lat<0?-s:s),0,1);return[0,1,2].map(i=>Math.round((WINTER[i]??0)+((SUMMER[i]??0)-(WINTER[i]??0))*k))};var MONTHS=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];var monthStart=m=>{const d=new Date(0);d.setUTCFullYear(Math.floor(m/12),(m%12+12)%12,1);return Math.round(d.getTime()/864e5)};var monthOf=day=>{const d=new Date(day*864e5);return d.getUTCFullYear()*12+d.getUTCMonth()};var yearLabel=y=>y>=1950&&y<=2049?`'${String(y%100).padStart(2,"0")}`:y<1?`${1-y} BC`:String(y);var dateLabel=day=>{const d=new Date(Math.round(day)*864e5);return`${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()} ${yearLabel(d.getUTCFullYear())}`};var hourLabel=h=>{const k=Math.floor((h%24+24)%24);return`${k%12||12}${k<12?"am":"pm"}`};function createTimeStrip(src){const box=el("div","glass");box.id="strip";const cv=el("canvas");cv.tabIndex=0;cv.setAttribute("role","slider");const modeBtn=el("button","modebtn");modeBtn.type="button";box.append(cv,modeBtn);document.body.append(box);let mode="time";let pos=src.day();const day=()=>Math.round(pos)===src.day()?pos:src.day();const val=()=>mode==="time"?src.time():day();const per=()=>Math.max(MIN_PER,cv.clientWidth);const pxPer=()=>mode==="time"?per()/24:per()/YEAR;const edge=(x,w3)=>{const clear2=(modeBtn.offsetWidth||64)+8;const room=mode==="time"?Math.min(x-clear2+18,w3-x):Math.min(x,w3-clear2-x+18);return clamp((room-18)/30,0,1)};const drawTime=(c,w3,h)=>{const PER=per();const at3=src.time()/24;const n=24;for(let x=0;x<w3;x+=2){const hr=((at3+(x-w3/2)/PER)*24%24+24)%24;c.fillStyle=css(skyAt(hr));c.fillRect(x,0,2,h)}c.textAlign="center";c.textBaseline="middle";c.font="11px system-ui, sans-serif";c.lineWidth=1;for(let k=Math.floor((at3-w3/2/PER-1)*n);k<=(at3+w3/2/PER+1)*n;k++){const x=w3/2+(k/n-at3)*PER;if(x<-30||x>w3+30)continue;if((k%3+3)%3!==0)continue;const e=edge(x,w3);if(e<=.03)continue;c.fillStyle=inkAt(k);c.globalAlpha=e;c.fillText(clock(k,false),x,h/2+1)}};const drawDate=(c,w3,h)=>{const px=pxPer();const at3=day();const lat=src.lat();for(let x=0;x<w3;x+=2){c.fillStyle=css(seasonAt(at3+(x+1-w3/2)/px,lat));c.fillRect(x,0,2,h)}c.textAlign="center";c.textBaseline="middle";const m0=monthOf(Math.floor(at3-w3/2/px))-1;const m1=monthOf(Math.ceil(at3+w3/2/px))+1;for(let m=m0;m<=m1;m++){const a=monthStart(m);const x0=w3/2+(a-at3)*px;const x1=w3/2+(monthStart(m+1)-at3)*px;c.globalAlpha=.28;c.fillStyle="#fff";c.fillRect(Math.round(x0),0,1,h);const x=(x0+x1)/2;if(x<-30||x>w3+30)continue;const e=edge(x,w3);if(e<=.03)continue;const jan=(m%12+12)%12===0;c.fillStyle=inkOf(seasonAt(a+15,lat));c.globalAlpha=e;c.font=`${jan?"bold 11px":"11px"} system-ui, sans-serif`;c.fillText(jan?yearLabel(Math.floor(m/12)):MONTHS[(m%12+12)%12]??"",x,h/2+1)}};const SLIDE2=320;let slide=null;const content=(c,w3,h)=>{(mode==="time"?drawTime:drawDate)(c,w3,h);c.shadowBlur=0;c.globalAlpha=1};const draw=()=>{const s=sized(cv);if(!s)return;const{c,w:w3,h}=s;if(slide){const t=Math.min(1,(performance.now()-slide.t0)/SLIDE2);const k=t<.5?2*t*t:1-(-2*t+2)**2/2;c.save();c.translate(slide.dir*w3*(k-1),0);content(c,w3,h);c.restore();c.drawImage(slide.from,slide.dir*w3*k,0,w3,h);if(t<1)requestAnimationFrame(draw);else slide=null}else content(c,w3,h);needle(c,w3,h)};const update=()=>{box.style.setProperty("--sw",`${box.clientWidth}px`);modeBtn.textContent=mode==="time"?dateLabel(day()):hourLabel(src.time());modeBtn.title=mode==="time"?"date: tap to spin it":"time of day: tap to spin it";modeBtn.setAttribute("aria-label",mode==="time"?`date ${isoOf(day())}: tap to spin it`:`time ${clock(src.time(),true)}: tap to spin it`);cv.setAttribute("aria-label",mode==="time"?"time of day":"date");cv.title=`${mode==="time"?"time of day":"date"}: drag, scroll or use the arrows`;if(mode==="time"){cv.setAttribute("aria-valuemin","0");cv.setAttribute("aria-valuemax","24");cv.setAttribute("aria-valuenow",src.time().toFixed(2));cv.setAttribute("aria-valuetext",clock(src.time(),true))}else{cv.removeAttribute("aria-valuemin");cv.removeAttribute("aria-valuemax");cv.setAttribute("aria-valuenow",String(Math.round(day())));cv.setAttribute("aria-valuetext",isoOf(day()))}draw()};modeBtn.onclick=()=>{const s=sized(cv);if(s){content(s.c,s.w,s.h);const from=document.createElement("canvas");from.width=cv.width;from.height=cv.height;from.getContext("2d")?.drawImage(cv,0,0);slide={from,dir:mode==="time"?1:-1,t0:performance.now()}}mode=mode==="time"?"date":"time";box.classList.toggle("dating",mode==="date");cancelAnimationFrame(glide);pos=src.day();update()};const move=v=>{if(mode==="time")src.set((v%24+24)%24);else{pos=v;src.setDay(Math.round(v))}};let glide=0;cv.addEventListener("keydown",e=>{const by=mode==="time"?e.shiftKey?1:.25:e.shiftKey?365:1;if(e.key==="ArrowLeft"||e.key==="ArrowDown")move(val()-by);else if(e.key==="ArrowRight"||e.key==="ArrowUp")move(val()+by);else return;e.preventDefault();e.stopPropagation()});let drag=null;cv.addEventListener("pointerdown",e=>{cancelAnimationFrame(glide);cv.setPointerCapture(e.pointerId);drag={x:e.clientX,v:val(),last:e.clientX,at:performance.now(),speed:0}});cv.addEventListener("pointermove",e=>{if(!drag)return;const now2=performance.now();const dt=Math.max(1,now2-drag.at);drag.speed=.7*drag.speed+.3*(-(e.clientX-drag.last)/pxPer()/dt);drag.last=e.clientX;drag.at=now2;move(drag.v-(e.clientX-drag.x)/pxPer())});cv.addEventListener("pointerup",()=>{const d=drag;drag=null;if(!d||performance.now()-d.at>80||Math.abs(d.speed)<(mode==="time"?24e-5:.001))return;let speed=d.speed*(mode==="time"?1:8);let t=performance.now();const go=now2=>{const dt=now2-t;t=now2;move(val()+speed*dt);speed*=Math.exp(-dt/(mode==="time"?320:700));if(Math.abs(speed)>(mode==="time"?5e-5:2e-4))glide=requestAnimationFrame(go)};glide=requestAnimationFrame(go)});cv.addEventListener("pointercancel",()=>{drag=null});cv.addEventListener("wheel",e=>{e.preventDefault();const d=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY;move(val()+(mode==="time"?d/60:d/4))},{passive:false});new ResizeObserver(update).observe(cv);return{update,box}}var BAR=12;var BAR_WIDE=18;function createTilt(src){const box=el("div");box.id="tilt";const cv=el("canvas");cv.tabIndex=0;cv.setAttribute("role","slider");cv.setAttribute("aria-label","tilt and zoom: drag the window to tilt, its top or bottom edge to zoom");cv.setAttribute("aria-valuemin","-90");cv.setAttribute("aria-valuemax","90");box.append(cv);document.body.append(box);const end=()=>90+src.range()[1]/2;const yOf=(deg,h)=>(end()-deg)/(2*end())*h;const degOf=(y,h)=>end()-y/h*2*end();let wide=false;const draw=()=>{const s=sized(cv);if(!s)return;const{c,w:w3,h}=s;c.clearRect(0,0,w3,h);const bw=wide?BAR_WIDE:BAR;const sky=skyAt((src.hour()%24+24)%24);const day=(.2126*sky[0]+.7152*sky[1]+.0722*sky[2])/255;const mix=(a,b)=>Math.round(a+(b-a)*clamp(day*1.6,0,1));const hy=yOf(0,h);c.fillStyle=`rgb(${sky[0]},${sky[1]},${sky[2]})`;c.fillRect(0,0,bw,hy);c.fillStyle=`rgb(${mix(34,122)},${mix(28,98)},${mix(24,74)})`;c.fillRect(0,hy,bw,h-hy);const p=src.pitch();const t=src.tall();const y0=Math.max(0,yOf(p+t/2,h));const y1=Math.min(h,yOf(p-t/2,h));c.fillStyle="rgba(0,0,0,.6)";c.fillRect(0,0,bw,y0);c.fillRect(0,y1,bw,h-y1)};const update=()=>{cv.setAttribute("aria-valuenow",String(Math.round(src.pitch())));cv.setAttribute("aria-valuetext",`tilt ${Math.round(src.pitch())} degrees, ${Math.round(src.tall())} degrees tall`);draw()};let drag=null;cv.addEventListener("pointerdown",e=>{cv.setPointerCapture(e.pointerId);const h=cv.clientHeight;const y=e.clientY-cv.getBoundingClientRect().top;const p=src.pitch();const t=src.tall();const top=p+t/2;const bottom=p-t/2;const y0=yOf(top,h);const y1=yOf(bottom,h);const inside=Math.min(16,(y1-y0)/4);const FINGER=44;let part="move";if(y<y0-FINGER||y>y1+FINGER)src.set(degOf(y,h),t);else if(y<y0+inside)part="top";else if(y>y1-inside)part="bottom";drag={part,y,pitch:src.pitch(),top,bottom}});cv.addEventListener("pointermove",e=>{if(!drag)return;const h=cv.clientHeight;const y=e.clientY-cv.getBoundingClientRect().top;const by=(drag.y-y)/h*2*end();if(drag.part==="move")return src.set(drag.pitch+by,src.tall());const[lo,hi]=src.range();let top=drag.top;let bottom=drag.bottom;if(drag.part==="top"){top+=by;const t=clamp(top-bottom,lo,hi);bottom=top-t}else{bottom+=by;const t=clamp(top-bottom,lo,hi);top=bottom+t}src.set((top+bottom)/2,top-bottom)});for(const t of["pointerup","pointercancel"])cv.addEventListener(t,()=>{drag=null});cv.addEventListener("wheel",e=>{e.preventDefault();src.set(src.pitch()-e.deltaY*.1,src.tall())},{passive:false});cv.addEventListener("keydown",e=>{const k=e.key;if(k==="ArrowUp")src.set(src.pitch()+3,src.tall());else if(k==="ArrowDown")src.set(src.pitch()-3,src.tall());else if(k==="+"||k==="=")src.set(src.pitch(),src.tall()/1.1);else if(k==="-")src.set(src.pitch(),src.tall()*1.1);else return;e.preventDefault();e.stopPropagation()});cv.addEventListener("pointerenter",e=>{if(e.pointerType!=="mouse")return;wide=true;draw()});cv.addEventListener("pointerleave",()=>{if(drag)return;wide=false;draw()});new ResizeObserver(update).observe(cv);return{update}}var marks=[];var mark=name=>marks.push([name,Math.round(performance.now())]);mark("start");var w2=window;for(const g of["gesturestart","gesturechange","gestureend"])document.addEventListener(g,e=>e.preventDefault());addEventListener("wheel",e=>{if(e.ctrlKey)e.preventDefault()},{passive:false});addEventListener("keydown",e=>{if((e.ctrlKey||e.metaKey)&&["+","=","-","_","0"].includes(e.key))e.preventDefault()});var readConfig=()=>{const m=/^#c=(.*)$/.exec(location.hash);let c=null;if(m?.[1]){try{c=JSON.parse(decodeURIComponent(m[1]))}catch(e){note(`the address's config could not be read, so the page starts from the default: ${e}`)}}if(c&&(c["base"]||c["steps"])){note("the address holds a config in the earlier language, which this page cannot read: it starts from the default");c=null}return toConfig(c??{...TEMPLATES[0]?.config,camera:{mode:"walk",yaw:0,pitch:3}})};var canvas=document.getElementById("c");var r=createRenderer(canvas,mark);var start=readConfig();var config=start.config;r.setConfig(config);var apply=(patch,building=false)=>{if(bad(patch,"the config"))return;config={...config,...patch};const run=()=>{r.setConfig(config);sheet.refresh();chrome();save2();if(building)clear()};if(!building)return run();say("Building...");requestAnimationFrame(()=>setTimeout(run,30))};var view={fov:50,...start.view};var chrome=()=>{};var saved=0;var save2=()=>{clearTimeout(saved);saved=window.setTimeout(()=>{try{history.replaceState(null,"",`#c=${encodeURIComponent(JSON.stringify(snapshot()))}`)}catch(e){problem(`the address could not be updated, so a reload or a link will not keep this view: ${e}`)}},300)};var round=(x,n=2)=>+x.toFixed(n);var snapshot=()=>{const p=config.place;return{version:6,land:config.land,sea:config.sea,...config.seed?{seed:config.seed}:{},sky:config.sky,camera:{...typeof p==="string"?{place:p}:{distance:round(p.distance,1),angle:round(p.angle)},yaw:round(view.yaw),pitch:round(view.pitch),fov:round(view.fov,1),time:round(config.time,3),lat:round(config.lat,2),journey:round(config.journey,2),date:config.date}}};var tanHalf=deg=>Math.tan(deg*Math.PI/360);var fromTanHalf=t=>2*Math.atan(t)*180/Math.PI;var ref=()=>Math.max(1,Math.min(innerWidth,innerHeight));var widest=()=>fromTanHalf(tanHalf(WIDEST)*ref()/Math.max(1,canvas.clientWidth,canvas.clientHeight));var tallAt=f3=>fromTanHalf(tanHalf(Math.min(f3,widest()))*canvas.clientHeight/ref());var drawnFov=()=>tallAt(view.fov);var above=()=>config.place==="above";var closest=()=>above()?5e-4:8;var focusAt=[0,0];var focusTimer=0;var gaze=()=>{const e=r.state().eye;const yaw=view.yaw*Math.PI/180;const pit=view.pitch*Math.PI/180;const fy=Math.sin(pit);const fh=Math.cos(pit);if(fy>-.05)return null;let t=e[1]/-fy;let x=e[0];let z=e[2];for(let i=0;i<4;i++){x=e[0]+Math.sin(yaw)*fh*t;z=e[2]-Math.cos(yaw)*fh*t;const s=fh*t;const g=(r.sample([[x,z]])[0]??0)-s*s/(2*6371e3);t=(e[1]-g)/-fy}return[x,z,t]};var refocus=()=>{if(!above())return;const g=gaze();if(!g)return;const across=2*g[2]*tanHalf(drawnFov());if(Math.hypot(g[0]-focusAt[0],g[1]-focusAt[1])<.15*across+1)return;focusAt=[g[0],g[1]];r.focus(g[0],g[1])};var look=v=>{if(bad(v,"the view"))return view;view={...view,...v};view.pitch=Math.min(89,Math.max(-89,view.pitch));if(v.fov!==void 0)view.fov=Math.min(widest(),Math.max(closest(),view.fov));r.setView({...view,fov:drawnFov()});chrome();save2();clearTimeout(focusTimer);if(above())focusTimer=window.setTimeout(refocus,250);return view};look({});var rad=180/Math.PI;var perRad=()=>drawnFov()/canvas.clientHeight;var touches=new Map;canvas.addEventListener("pointerdown",e=>{canvas.setPointerCapture(e.pointerId);touches.set(e.pointerId,[e.clientX,e.clientY]);r.hold(true)});canvas.addEventListener("pointermove",e=>{const a=touches.get(e.pointerId);if(!a)return;const was=[...touches.values()];touches.set(e.pointerId,[e.clientX,e.clientY]);const now2=[...touches.values()];if(now2.length===2){const d=p=>Math.hypot((p[0]?.[0]??0)-(p[1]?.[0]??0),(p[0]?.[1]??0)-(p[1]?.[1]??0));if(d(now2)>0)look({fov:Math.min(view.fov,widest())*d(was)/d(now2)})}else look({yaw:view.yaw-(e.clientX-a[0])*perRad(),pitch:view.pitch+(e.clientY-a[1])*perRad()})});for(const t of["pointerup","pointercancel"])canvas.addEventListener(t,e=>{if(touches.delete(e.pointerId))r.hold(false)});var down=null;var tap=null;var homing=0;canvas.addEventListener("pointerdown",e=>{cancelAnimationFrame(homing);down=touches.size===1?{x:e.clientX,y:e.clientY,t:performance.now()}:null});canvas.addEventListener("pointerup",e=>{const d=down;down=null;const now2=performance.now();if(!d||now2-d.t>300||Math.hypot(e.clientX-d.x,e.clientY-d.y)>8)return;const second=tap&&now2-tap.t<350&&Math.hypot(e.clientX-tap.x,e.clientY-tap.y)<30;tap=second?null:{x:e.clientX,y:e.clientY,t:now2};if(!second)return;if(above())wholeLand();else home()});function wholeLand(){r.move(null);focusAt=[0,0];r.focus(0,0);look({pitch:-89,fov:widest()})}function tiltLand(pitch,tall){const g=gaze();if(!g){look({fov:fovForTall(tall)});return}const p=Math.max(-89.5,Math.min(-10,pitch))*Math.PI/180;const yaw=view.yaw*Math.PI/180;const dist=g[2];const h=r.sample([[g[0],g[1]]])[0]??0;const s=dist*Math.cos(p);const eye=[g[0]-Math.sin(yaw)*s,h+dist*Math.sin(-p),g[1]+Math.cos(yaw)*s];const drop=s*s/(2*6371e3);const seen=-Math.atan2(eye[1]-(h-drop),s)*rad;r.move(eye);look({pitch:seen,fov:fovForTall(tall)})}function home(){const s=r.skyNow();const up=s.sunElevation>0?s.sunBearing:s.moonElevation>0?s.moonBearing:view.yaw;const fov=widest();const pitch=Math.atan(tanHalf(tallAt(fov))/3)*rad;const from={...view};const by=((up-from.yaw+180)%360+360)%360-180;const t0=performance.now();const go=now2=>{const k=Math.min(1,(now2-t0)/600);const e=1-(1-k)**3;look({yaw:from.yaw+by*e,pitch:from.pitch+(pitch-from.pitch)*e,fov:from.fov+(fov-from.fov)*e});if(k<1)homing=requestAnimationFrame(go)};homing=requestAnimationFrame(go)}canvas.addEventListener("wheel",e=>{e.preventDefault();look({fov:Math.min(view.fov,widest())*Math.exp(e.deltaY*(e.ctrlKey?.01:.001))})},{passive:false});addEventListener("keydown",e=>{const t=e.target;if(t!==document.body&&t!==canvas)return;const k=e.key;if(k==="ArrowLeft")look({yaw:view.yaw-3});else if(k==="ArrowRight")look({yaw:view.yaw+3});else if(k==="ArrowUp")look({pitch:view.pitch+3});else if(k==="ArrowDown")look({pitch:view.pitch-3});else if(k==="+"||k==="=")look({fov:Math.min(view.fov,widest())/1.1});else if(k==="-")look({fov:Math.min(view.fov,widest())*1.1})});addEventListener("resize",()=>{look({});r.invalidate()});var compass=createCompass({yaw:()=>view.yaw,turn:deg=>look({yaw:deg}),marks:()=>{const s=r.skyNow();return[{kind:"sun",bearing:s.sunBearing,elevation:s.sunElevation*rad},{kind:"moon",bearing:s.moonBearing,elevation:s.moonElevation*rad}]}});var strip=createTimeStrip({time:()=>config.time,set:h=>apply({time:h}),day:()=>dayNumber(config.date)??0,setDay:d=>apply({date:isoOf(d)}),lat:()=>config.lat});var fovForTall=tall=>fromTanHalf(tanHalf(tall)*ref()/Math.max(1,canvas.clientHeight));var tilt=createTilt({pitch:()=>view.pitch,tall:drawnFov,range:()=>[tallAt(closest()),tallAt(widest())],hour:()=>config.time,set:(pitch,tall)=>above()?tiltLand(pitch,tall):look({pitch,fov:fovForTall(tall)})});chrome=()=>{compass.update();strip.update();tilt.update()};chrome();var sheet=createSheet({config:()=>config,setSky:sky=>apply({sky}),setLand:patch=>apply(patch),setWhen:patch=>apply(patch),moonAge:()=>r.skyNow().moonAge,go:label=>{if(label==="above")look({pitch:-89,fov:widest()});else if(view.pitch<-20)look({pitch:3});focusAt=[0,0];apply({place:label},true);look({fov:view.fov})},places:()=>r.state().places.map(p=>p.label),built:"2026-12-10T14:38:43.807Z",messages:()=>{for(const n of[...start.notes,...r.state().notes])if(!problems.includes(n)&&!limits.includes(n))note(n);return{log,previous}},report:()=>({built:"2026-12-10T14:38:43.807Z",config,view,state:r.state(),messages:log.map(line),previous:previous.map(line),perf:r.perf(10),userAgent:navigator.userAgent,window:[innerWidth,innerHeight,devicePixelRatio]})});var FATAL_FRAMES=60;var failed=0;var before=0;var gapNoted=false;addEventListener("visibilitychange",()=>{before=0});var frame=ms=>{requestAnimationFrame(frame);if(before&&ms-before>250&&!document.hidden&&!gapNoted){gapNoted=true;note(`the page stopped drawing for over 250 ms (first seen: ${Math.round(ms-before)} ms)`)}before=ms;try{r.tick(ms);failed=0}catch(e){failed++;problem(`a frame failed: ${e instanceof Error?`${e.message}
${e.stack??""}`.slice(0,280):String(e)}`);if(failed===FATAL_FRAMES)problem(`${FATAL_FRAMES} frames in a row failed: drawing has stopped working`,true)}};requestAnimationFrame(frame);mark("first frame");try{if(!localStorage.getItem("terrain2.hint")){localStorage.setItem("terrain2.hint","1");say("Drag to look, pinch or scroll to zoom. Settings: the button at the corner.",[["OK",clear]],12e3)}}catch(e){note(`whether the hint was shown could not be kept on this device: ${e}`)}w2["__messages"]=log;w2["__state"]=()=>r.state();w2["__sample"]=points=>r.sample(points);w2["__view"]=v=>look(v??{});w2["__go"]=label=>apply({place:label},true);w2["__sheet"]=n=>sheet.detent(n);w2["__tris"]=()=>r.tris;w2["__time"]=h=>apply({time:h});w2["__when"]=p=>apply(p);w2["__shade"]=()=>r.shadeMs();w2["__perf"]=n=>r.perf(n);w2["__mem"]=()=>r.mem();w2["__tier"]=n=>r.tier(n);w2["__marks"]=()=>marks;w2["__t1"]=marks[marks.length-1]?.[1];w2["__ready"]="ready";})();
