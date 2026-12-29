Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>8});window.__t=[];
{const strip=c=>c.replace(/\/\/[^\n]*/g,'').replace(/\/\*[\s\S]*?\*\//g,'');
const parsed=new Map();
function parse(code){if(parsed.has(code))return parsed.get(code);const s=strip(code),fns=new Map(),re=/\bfn\s+(\w+)\s*\(/g;let m;
 while((m=re.exec(s))){let i=s.indexOf('{',m.index),n=0,j=i;for(;j<s.length;j++){if(s[j]==='{')n++;else if(s[j]==='}'&&--n===0)break}fns.set(m[1],s.slice(i,j+1));re.lastIndex=j}
 const own=new Map();for(const[n,b]of fns){const calls={};for(const c of b.matchAll(/\b(\w+)\s*\(/g))if(fns.has(c[1])&&c[1]!==n)calls[c[1]]=(calls[c[1]]??0)+1;own.set(n,{size:(b.match(/\w+|[^\s\w]/g)??[]).length,calls})}
 parsed.set(code,own);return own}
function inlined(own){const memo=new Map();const f=n=>{if(memo.has(n))return memo.get(n);const o=own.get(n);let s=o.size;for(const[c,k]of Object.entries(o.calls))s+=k*f(c);memo.set(n,s);return s};return f}

const codes=new WeakMap(),P=GPUDevice.prototype,sm=P.createShaderModule;P.createShaderModule=function(d){const m=sm.call(this,d);codes.set(m,d.code);return m};
for(const k of['createRenderPipelineAsync','createComputePipelineAsync']){const o=P[k];P[k]=async function(d){const at=performance.now();let n=0;for(const s of[d.compute,d.vertex,d.fragment])if(s){const own=parse(codes.get(s.module));const e=s.entryPoint??[...own.keys()].at(-1);if(own.has(e))n+=inlined(own)(e)}
const p=o.call(this,d);const ms=(300+n/6)/10;await Promise.all([p,new Promise(r=>setTimeout(r,ms))]);window.__t.push({l:d.label,at,end:performance.now(),ms:ms*10});return p}}}
