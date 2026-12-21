import {M} from './meta.mjs';
let n=0;
export const B='font-weight="700"';
const K={bad:['var(--coralbg)','var(--coral)'],good:['var(--goodbg)','var(--good)'],soft:['var(--dusk)','var(--violet)'],half:['var(--dusk)','var(--violet)'],open:['var(--bg)','var(--coral)','stroke-dasharray="7 5" stroke-width="2"']};
export const txt=(x,y,t,o='')=>`<text x="${x}" y="${y}" font-size="15" fill="currentColor" ${o}>${t}</text>`;
export const mid=(x,y,t,o='')=>txt(x,y,t,'text-anchor="middle" '+o);
export const box=(x,y,w,h,t,sub='',k='')=>{const c=K[k]||['var(--bg)','currentColor'];const L=sub?sub.split('|'):[];const y0=y+h/2-L.length*17/2+5;return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" fill="${c[0]}" stroke="${c[1]}" ${c[2]||'stroke-width="1.5"'}/>`+mid(x+w/2,y0,t,B+' style="font-size:16px"')+L.map((l,i)=>mid(x+w/2,y0+18+i*17,l,'style="font-size:14px"')).join('')};
export const arr=(d,t='',x=0,y=0,a='middle')=>`<path d="${d}" fill="none" stroke="currentColor" stroke-width="1.6" marker-end="url(#ARR)"/>`+(t?txt(x,y,t,`text-anchor="${a}" style="font-size:14px"`):'');
export const svg=(w,h,l,b,cls='')=>{const id='m'+n++;return `<svg viewBox="0 0 ${w} ${h}" ${cls?`class="${cls}"`:''} role="img" aria-label="${l}"><defs><marker id="${id}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 10 5 0 10z" fill="currentColor"/></marker></defs>${b.replaceAll('#ARR','#'+id)}</svg>`};
export const fig=(s,c)=>`<figure><div class="scroll" tabindex="0">${s}</div><figcaption>${c}</figcaption></figure>`;
export const table=(H,R)=>`<div class="scroll"><table class="stack"><thead><tr>${H.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${R.map(r=>`<tr>${r.map((c,i)=>`<td data-l="${H[i].replace(/<[^>]+>/g,'')}">${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
export const h3=(id,t)=>`<h3 id="${id}">${t}</h3>`;
const KEY=new Set(Object.values(M).flatMap(m=>m[5].split(' ')));
const alt=a=>table(['Alternative','Why not'],a);
export const change=(id,t,from,to,why,alts,note='')=>{const ft=`<div class="ft"><div><b>Today</b> ${from}</div><div><b>Change to</b> ${to}</div></div>`,w=`<p><b>Why.</b> ${why}</p>${note?`<p>${note}</p>`:''}`;
return KEY.has(id)?`<article class="change key"><h3 id="${id}">${t}</h3>${ft}${w}<details><summary>Alternatives considered</summary>${alt(alts)}</details></article>`
:`<article class="change"><h3 id="${id}">${t}</h3><p class="gist">${to}</p><details><summary>Today, why, and alternatives</summary><p><b>Today.</b> ${from}</p>${w}${alt(alts)}</details></article>`};
export const part=(k,id,t,b)=>`<section class="part ${k}"><h2 id="${id}">${t}</h2>${b}</section>`;
export const ul=a=>`<ul>${a.map(x=>`<li>${x}</li>`).join('')}</ul>`;
// a phone sketch: the same dusk scene, with something laid over it
export const phone=(cap,sub,inner,tree=true)=>{const g='g'+n++;return `<figure class="ph"><svg viewBox="0 0 220 390" role="img" aria-label="${cap}: ${sub}"><defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#55609f"/><stop offset="1" stop-color="#f0a67a"/></linearGradient><clipPath id="${g}c"><rect x="4" y="4" width="212" height="382" rx="25"/></clipPath></defs><g clip-path="url(#${g}c)"><rect width="220" height="390" fill="url(#${g})"/><path d="M0 215 40 165 62 185 112 105 150 172 178 145 220 200V300H0Z" fill="#b98aa6"/><path d="M112 105 150 172 178 145 220 200V300H120L128 190Z" fill="#8f6a92"/><path d="M0 262Q90 222 220 256V390H0Z" fill="#4c5b34"/><path d="M0 310Q110 280 220 312V390H0Z" fill="#3a4729"/>${tree?'<path d="M44 292V258" stroke="#2b2320" stroke-width="5"/><path d="M44 205C62 222 68 246 60 262H28C20 246 26 222 44 205Z" fill="#2f4a34"/>':''}</g><rect x="4" y="4" width="212" height="382" rx="25" fill="none" stroke="currentColor" stroke-width="4"/>${inner}</svg><figcaption><b>${cap}</b><br>${sub}</figcaption></figure>`};
export const marks='<g fill="none" stroke="#fff" stroke-width="2.2"><path d="M24 30h20M24 37h20M24 44h20"/><circle cx="34" cy="356" r="11"/><path d="M34 348v8l5 4"/><path d="M178 347h22v14h-12l-5 5v-5h-5z"/></g>';
export const card=(x,y,w,h,L)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="9" fill="#fff"/>`+L.map(([dx,dy,t,b])=>`<text x="${x+dx}" y="${y+dy}" font-size="14" fill="#201c2b" ${b?B:''}>${t}</text>`).join('');
