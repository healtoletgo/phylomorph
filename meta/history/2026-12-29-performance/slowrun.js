const sleep=ms=>new Promise(r=>setTimeout(r,ms));
for(let i=0;i<300;i++){await sleep(100);if(__t.length>40&&performance.now()-Math.max(...__t.map(x=>x.end))>3000)break}
return {t:__t,log:document.body.innerText.match(/Opened:[^\n]*/)?.[0]??null};
