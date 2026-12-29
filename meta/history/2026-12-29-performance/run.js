const sleep=ms=>new Promise(r=>setTimeout(r,ms));
while(!(__made.length>40&&performance.now()-__last>3500))await sleep(300);
const made=[...__made],seen=new Set(),out=[];
const strip=c=>c.replace(/\/\/[^\n]*/g,'').replace(/\/\*[\s\S]*?\*\//g,'');
const parsed=new Map();
function parse(code){if(parsed.has(code))return parsed.get(code);const s=strip(code),fns=new Map(),re=/\bfn\s+(\w+)\s*\(/g;let m;
 while((m=re.exec(s))){let i=s.indexOf('{',m.index),n=0,j=i;for(;j<s.length;j++){if(s[j]==='{')n++;else if(s[j]==='}'&&--n===0)break}fns.set(m[1],s.slice(i,j+1));re.lastIndex=j}
 const own=new Map();for(const[n,b]of fns){const calls={};for(const c of b.matchAll(/\b(\w+)\s*\(/g))if(fns.has(c[1])&&c[1]!==n)calls[c[1]]=(calls[c[1]]??0)+1;own.set(n,{size:(b.match(/\w+|[^\s\w]/g)??[]).length,calls})}
 parsed.set(code,own);return own}
function inlined(own){const memo=new Map();const f=n=>{if(memo.has(n))return memo.get(n);const o=own.get(n);let s=o.size;for(const[c,k]of Object.entries(o.calls))s+=k*f(c);memo.set(n,s);return s};return f}
function heavy(own,entry){const f=inlined(own),mult=new Map(),order=[],vis=new Set();const topo=n=>{if(vis.has(n))return;vis.add(n);for(const c of Object.keys(own.get(n).calls))topo(c);order.push(n)};topo(entry);mult.set(entry,1);
 for(const n of order.reverse())for(const[c,k]of Object.entries(own.get(n).calls))mult.set(c,(mult.get(c)??0)+k*mult.get(n));
 return [...mult].map(([n,m])=>({n,m,all:m*own.get(n).size})).sort((a,b)=>b.all-a.all).slice(0,9).map(x=>`${x.n}×${x.m}=${x.all}`).join(' ')}
let nonce=Math.floor(Math.random()*9000)+1000;
const t0=performance.now();
for(const{k,d,ms}of made){
 const stages=[d.compute,d.vertex,d.fragment].filter(Boolean);const key=(d.label||'?')+stages.map(s=>s.entryPoint+JSON.stringify(s.constants??{})).join();
 const row={label:d.label,first:Math.round(ms),stages:[]};
 for(const s of stages){const own=parse(__code.get(s.module).code);const e=s.entryPoint??[...own.keys()].at(-1);if(own.has(e))row.stages.push({e,size:inlined(own)(e),heavy:heavy(own,e)})}
 if(!seen.has(key)&&performance.now()-t0<48000){seen.add(key);const t=[];
  for(let r=0;r<2;r++){nonce++;const again=new Map();const re=s=>{const c=__code.get(s.module);if(!again.has(c))again.set(c,__sm.call(__dev,{...c,code:c.code.replace(/\b0\.5\b/g,`0.500${nonce}`)}));return{...s,module:again.get(c)}};
   const d2={...d};for(const w of['compute','vertex','fragment'])if(d[w])d2[w]=re(d[w]);
   const at=performance.now();try{await window['__'+k].call(__dev,d2);t.push(performance.now()-at)}catch(e){row.error=String(e).slice(0,200)}}
  row.alone=t.length?Math.round(Math.min(...t)):null}
 out.push(row)}
return out;
