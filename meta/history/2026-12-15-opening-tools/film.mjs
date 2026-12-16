import { readFileSync, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
const { launchChrome, portOf } = await import(new URL('../../../scripts/browser.ts', import.meta.url).href);
const D=new URL('../../../docs/phylomorph/', import.meta.url).pathname;
const sv=createServer((q,r)=>{const p=join(D,q.url.split('?')[0].replace(/\/$/,'/index.html'));if(!existsSync(p)){r.writeHead(404);return r.end()}r.setHeader('content-type',p.endsWith('js')?'text/javascript':p.endsWith('html')?'text/html':'application/octet-stream');r.end(readFileSync(p))});
await new Promise(r=>sv.listen(0,'127.0.0.1',r));
const c=launchChrome('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',['--headless=new','--remote-debugging-port=0','--use-angle=metal','about:blank']);
const sl=ms=>new Promise(r=>setTimeout(r,ms));let u='';for(let i=0;i<100&&!u;i++){try{u=(await(await fetch(`http://127.0.0.1:${portOf(c)}/json`)).json()).find(t=>t.type==='page').webSocketDebuggerUrl}catch(e){if(i===99)throw e;await sl(100)}}
const ws=new WebSocket(u);await new Promise(r=>ws.addEventListener('open',r));let id=0;const pe=new Map();ws.addEventListener('message',m=>{const d=JSON.parse(m.data);if(d.id)pe.get(d.id)(d.result)});
const send=(method,params={})=>new Promise(r=>{pe.set(++id,r);ws.send(JSON.stringify({id,method,params}))});
await send('Page.enable');await send('Emulation.setDeviceMetricsOverride',{width:900,height:560,deviceScaleFactor:2,mobile:false});
const cold=process.argv[2]==='cold';if(cold)await send('Page.addScriptToEvaluateOnNewDocument',{source:readFileSync(process.argv[3],'utf8')});
import { writeFileSync } from 'node:fs';const O=process.argv[4];
const fr=[];ws.addEventListener('message',m=>{const d=JSON.parse(m.data);if(d.method==='Page.screencastFrame'){fr.push([Date.now(),d.params.data]);send('Page.screencastFrameAck',{sessionId:d.params.sessionId})}});
await send('Page.startScreencast',{format:'jpeg',quality:80,maxWidth:900,maxHeight:560});
const t0=Date.now();await send('Page.navigate',{url:`http://127.0.0.1:${sv.address().port}/landfall/index.html`+(process.argv[5]||'')});await sl(cold?24000:22000);
const W=process.argv[6].split(',').map(Number);W.forEach((w,k)=>{const f=fr.filter(x=>x[0]-t0<=w).pop();writeFileSync(`${O}${k}.jpg`,Buffer.from(f[1],'base64'));console.log(w,'frame at',f[0]-t0)});writeFileSync(`${O}all.json`,JSON.stringify(fr.map(f=>[f[0]-t0,f[1]])));console.log(fr.length,'frames');process.exit(0);
