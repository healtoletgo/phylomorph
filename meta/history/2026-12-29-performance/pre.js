window.__made=[];window.__code=new WeakMap();window.__last=performance.now();
{const P=GPUDevice.prototype,sm=P.createShaderModule;window.__sm=sm;
P.createShaderModule=function(d){const m=sm.call(this,d);__code.set(m,d);window.__dev=this;return m};
for(const k of ['createRenderPipelineAsync','createComputePipelineAsync']){const o=P[k];window['__'+k]=o;
P[k]=function(d){const at=performance.now();__last=at;const p=o.call(this,d);p.then(()=>{__last=performance.now();__made.push({k,d,ms:__last-at})},()=>{});return p}}}
