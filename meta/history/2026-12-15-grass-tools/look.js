const L=window.__landfall,c=document.getElementById('c');L.hold(10);const o={};
for(const [n,y,p,f] of [['60',90,9,60],['15',90,9,15],['5',90,9,5]]){L.cameraTo(y,p,f);await new Promise(r=>setTimeout(r,1200));if(L.pictures)L.pictures(PIC);L.draw();L.draw();o[n]=c.toDataURL('image/png')}
return JSON.stringify(o);
