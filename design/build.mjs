// The design document, one page. node design/build.mjs <folder> writes it there with its pictures, for the artifact;
// with --site (scripts/build.ts, into docs/phylomorph/design/) its logo leads to the site's home page.
import fs from 'node:fs';
const here=f=>new URL(f,import.meta.url),site=process.argv.includes('--site'),out=process.argv[2];
if(!out||out.startsWith('--'))throw Error('usage: node design/build.mjs <folder> [--site]');
import {overview,philosophy,experience} from './a.mjs';
import {tour,calculated,runtime,library,more3,more3mid} from './g.mjs';
import {forms,body,thoughts,making,light,land,water,plants} from './b.mjs';
import {system,drawing,perf,solid,order,history,findings,questions} from './c.mjs';
import {transform} from './f.mjs';
import {more2} from './e.mjs';
import {language,evaluation,approach,painting,practices,views,more,moreMid} from './d.mjs';
const T=[
['Overview',[['overview','Phylomorph','A library for building dreamlike experiences, and the complete plan for making it.',overview],['tour','A five-minute tour','Six studies to open, and what each one found.',tour]]],
['Philosophy',[['philosophy','The idea','Why Phylomorph represents an experience, and not a place.',philosophy],['forms','Forms and appearances','What can appear, and how light meets it.',forms],['transform','Becoming','How one thing turns into another, as in a dream.',transform],['body','The body','The part of experience that is always closest.',body],['painting','Painting nature','Evoking nature instead of simulating it.',painting]]],
['Experience',[['experience','Using it','What a person sees, touches and can rely on.',experience],['thoughts','Thoughts and attention','How memories, words and sounds share the space.',thoughts],['making','Making things','How a person changes the world and builds their own.',making],['practices','Practices','Stillness, breath and attention, guided by a picture.',practices]]],
['Nature',[['light','Light and sky','One light for everything, true to the hour and open to the artist.',light],['land','Land','Mountains and ground that look shaped by time.',land],['water','Water','Rivers and seas composed from their movements.',water],['plants','Plants and wind','Grass, trees and the air that moves them.',plants],['views','Places and views','A world composed from where the Eye stands.',views]]],
['Language',[['language','Writing a scene','One small language under everything.',language],['evaluation','How it runs','Lazy, and settled early.',evaluation]]],
['Architecture',[['approach','The approach','The ideas that decide how it is built.',approach],['architecture','The system','How a saved description becomes an experience.',system],['calculated','How one experience is calculated','From a sentence to a pixel, with nothing wasted.',calculated],['runtime','The function runtime','How the kernel actually runs: an expression, compiled, worked out on demand.',runtime],['library','Using it as a library','How another app shows a Phylomorph scene.',library],['drawing','Drawing','How each picture is made.',drawing]]],
['Implementation',[['performance','Speed','Sixty pictures a second, on a warm phone.',perf],['errors','Errors and checks','What happens when something goes wrong, and how faults are caught.',solid]]],
['Plan',[['plan','Order of work','Five steps, each with a way to know it is done.',order],['changes','Every change','All the changes in this document, by step.',null],['history','How it got here','What each earlier version taught.',history]]],
['Review',[['review','Findings','The strongest arguments against this design, and the answers.',findings],['weak','Weak points','The weakest part of every page, in one list.',null],['questions','Open questions','What is still undecided, and where the design came from.',questions]]]];
import {h3} from './lib.mjs';
import {place} from './refs.mjs';
import {WORDS,FORMS,M,W} from './meta.mjs';
import {logo,STYLE} from './logo.mjs';
const GRAVE=['','Could sink the idea','Could hurt the people using it, or the project','Needs work, and the way is known'];
const steps={1:['Protect','ux-save ux-undo ux-fail ar-doc ln-one re-recover re-stall re-panic re-scene th-private pl-people lb-host'],2:['Clear','ux-gesture ux-names ux-access ap-count vw-set ph-one ph-check dr-holes dr-old ar-names ar-swap ar-origin la-once pe-eye pe-worker pe-one hi-restart hi-one ca-show lb-input'],3:['Connect','ph-thought ph-physics ph-transform tr-live tr-hold mf-memory ux-select th-rules na-shadow li-any la-names pa-patch pa-sum ar-relate dr-grass dr-tag pl-early pl-twoscenes pn-alike ev-keep ev-live ap-break mk-fence pa-flower th-comp lb-page'],4:['Extract','ar-open mf-values ln-core ln-fields ln-bridge ln-check ev-stage ev-ask'],5:['Grow','bo-first bo-one bo-private mk-forms mk-scope mk-share li-clouds la-ground wa-reflect wa-compose wa-river pa-wind pn-library-first pr-first pr-sense vw-contact mk-answer']};
const pages=T.flatMap(([t,ps])=>ps.map(([id,n,s,h])=>({t,id,n,s,h:h&&h.join('')})));
// later material joins the end of a page's first part, or of its list of changes
for(const [k,m] of [[1,more],[1,more2],[1,more3],[2,moreMid],[2,more3mid]])for(const [id,x] of Object.entries(m)){const p=pages.find(p=>p.id===id);if(id==='history'&&m===more2){const j=p.h.indexOf('</h2>')+5;p.h=p.h.slice(0,j)+x+h3('hi-lessons','Lessons from each version')+p.h.slice(j);continue}let i=-1;for(let n=0;n<k;n++)i=p.h.indexOf('</section>',i+1);if(i<0)throw Error('no part '+k+' in '+id);p.h=p.h.slice(0,i)+x+p.h.slice(i)}
place(pages);
for(const p of pages)if(p.h&&!W[p.id]&&!['overview','tour','questions'].includes(p.id))throw Error('no weak point for '+p.id);
const named=id=>{const p=pages.find(p=>p.id===id);return p.t===p.n?p.n:p.t+': '+p.n};
const weakRow=([id,[g,t,l,w]])=>`<li><p>${t}</p><p class="cap"><a href="#${id}">${named(id)}</a>. What would settle it: <a href="#${l}">${w}</a></p></li>`;
pages.find(p=>p.id==='weak').h=`<section class="part"><h2 id="wk-all">Where this design is weakest</h2><p class="lead">Every page carries one weak point, marked in orange near the top. Here they are together, worst first.</p>${[1,2,3].map(g=>`<h3 id="wk-${g}">${GRAVE[g]}</h3><ul class="weaks">${Object.entries(W).filter(x=>x[1][0]===g).map(weakRow).join('')}</ul>`).join('')}<h3 id="wk-read">What they have in common</h3><p>The first group has one root: <b>the claims that make Phylomorph different are the ones with the least evidence</b>. The sky, the mountains and the quiet screen are proven, and they are the parts that other projects also have. That is why the plan tests <a href="#pl-early">connection and change</a> before adding scenery.</p></section>`;
pages[0].h=pages[0].h.replace('<!--WEAK3-->',`<ul class="weaks">${['language','plants','philosophy'].map(id=>weakRow([id,W[id]])).join('')}</ul><p><a href="#weak">Every page has one.</a></p>`);
const reg={};for(const p of pages)if(p.h)for(const m of p.h.matchAll(/<article class="change(?: key)?"><h3 id="([^"]+)">(.*?)<\/h3>/g))reg[m[1]]={title:m[2],p};
const placed=Object.values(steps).flatMap(s=>s[1].split(' '));
for(const id of Object.keys(reg))if(!placed.includes(id))throw Error('change not in a step: '+id);
for(const id of placed)if(!reg[id])throw Error('no such change: '+id);
pages.find(p=>p.id==='changes').h=`<section class="part"><h2 id="ch-all">${Object.keys(reg).length} changes, in five steps</h2><p>The order within a step is open. The <a href="#pl-steps">steps</a> themselves are not: each depends on the one before.</p>${Object.entries(steps).map(([n,[t,l]])=>`<h3 id="ch-${n}">${n}. ${t}</h3><ul class="chg">${l.split(' ').map(i=>`<li><a href="#${i}">${reg[i].title}</a> <span>${reg[i].p.t==='Overview'?'':reg[i].p.n}</span></li>`).join('')}</ul>`).join('')}</section>`;
// what refers to each change
for(const id in reg){const from=pages.filter(p=>p!==reg[id].p&&!['changes','weak','overview'].includes(p.id)&&p.h.includes(`href="#${id}"`));if(!from.length)continue;
 const p=reg[id].p,i=p.h.indexOf(`<h3 id="${id}">`),j=p.h.indexOf('</article>',i);
 p.h=p.h.slice(0,j)+`<p class="back">Mentioned in ${from.map(f=>`<a href="#${f.id}">${f.t===f.n||f.n==='Phylomorph'?'Overview':f.t+': '+f.n}</a>`).join(', ')}</p>`+p.h.slice(j)}
// a step tag on every change, the page's own words in its headings, status words as tags, terms that explain themselves
for(const [n,[t,l]] of Object.entries(steps))for(const id of l.split(' ')){const p=reg[id].p;p.h=p.h.replace(new RegExp(`(<h3 id="${id}">.*?</h3>)`),`<p class="when"><a href="#ch-${n}">Step ${n}: ${t}</a></p>$1`)}
const TAG=[['yes','Built|Strong|Works?|Yes'],['part','Partly'],['none','None visible|None|Not built|Not in Arising|Weak|Unsafe|Smooth|No']];
const FORB=/^(a|h1|h2|h3|svg|summary|button|blockquote|figcaption|th|style|pre|code)$/;
const terms=h=>{const left=new Map(Object.entries(FORMS)),st=[];return h.split(/(<[^>]+>)/).map(t=>{if(t[0]==='<'){const m=/^<(\/?)([a-z0-9]+)/i.exec(t);if(m&&!/\/>$/.test(t)&&!/^(img|br|path|circle|rect|ellipse|stop)$/.test(m[2])){if(m[1])st.splice(st.lastIndexOf(m[2]),1);else st.push(m[2])}return t}
 if(st.some(x=>FORB.test(x)))return t;const hit=[];for(const [w,re] of left){const m=new RegExp(`\\b${re}\\b`).exec(t);if(m&&!hit.some(h=>m.index<h.e&&m.index+m[0].length>h.i)){hit.push({i:m.index,e:m.index+m[0].length,w});left.delete(w)}}
 hit.sort((a,b)=>b.i-a.i);for(const h of hit)t=t.slice(0,h.i)+`<span class="nb"><button class="term" popovertarget="w-${WORDS.findIndex(x=>x[0]===h.w)}">${t.slice(h.i,h.e)}</button>${/^[.,:;]?/.exec(t.slice(h.e))[0]}</span>`+t.slice(h.e).replace(/^[.,:;]/,'');return t}).join('')};
for(const p of pages){const m=M[p.id];
 if(m){for(const [cls,tail] of [['mid',m[3]],['from',m[4]]])if(tail)p.h=p.h.replace(new RegExp(`(<section class="part ${cls}"><h2 id="[^"]+">)(.*?)</h2>`),(x,a,t)=>`${a}${cls==='mid'?(p.id==='review'?'What would prove it wrong':'To change: '+tail):'Today: '+tail}</h2>`);
  p.h=`<div class="short"><p><b>In short</b> ${m[0]}</p><p><b>For example</b> ${m[1]}</p><p><b>Today</b> ${m[2]}</p></div>`+(W[p.id]?`<div class="weak"><p><b>Weak point</b> ${W[p.id][1]}</p><p>What would settle it: <a href="#${W[p.id][2]}">${W[p.id][3]}</a>.</p></div>`:'')+p.h}
 for(const [c,re] of TAG)p.h=p.h.replace(new RegExp(`(<td data-l="[^"]*">)<b>(${re})([.,]?)</b>`,'g'),`$1<b class="tag ${c}">$2</b>`);
 if(!['changes','overview','weak'].includes(p.id))p.h=terms(p.h)}
const strip=s=>s.replace(/<[^>]+>/g,'');
const idx=[];
for(const p of pages){p.toc=[];p.h=p.h.replace(/<h([23]) id="([^"]+)">(.*?)<\/h\1>/g,(m,l,id,t)=>{p.toc.push([l,id,strip(t)]);idx.push([strip(t),(p.n==='Phylomorph'?'Overview':p.t+' › '+p.n),id]);return `<h${l} id="${id}">${t}<a class="hash" href="#${id}" aria-label="Link to ${strip(t)}">#</a></h${l}>`})
 .replace(/<img /g,'<img loading="lazy" ')}
const imgs=[...new Set([...pages.map(p=>p.h).join('').matchAll(/src="([^"]+)"/g)].map(m=>m[1]))];
const next=i=>pages[i+1]?`<a class="next" href="#${pages[i+1].id}">Next: ${pages[i+1].t===pages[i].t?'':pages[i+1].t+', '}${pages[i+1].n}</a>`:'';
const css=fs.readFileSync(here('style.css'),'utf8'),js=fs.readFileSync(here('page.js'),'utf8');
const html=`<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>Phylomorph design</title>
${site?`<link rel="icon" href="../img/mark.svg" type="image/svg+xml"><meta property="og:image" content="https://phylomorph.healtoletgo.com/img/dusk.jpg">`:""}<meta name="${site?"description":"claude:search"}" content="The complete design document for Phylomorph, a library for building dreamlike experiences in which mountains, bodies and thoughts share one space. Tabs cover philosophy, user experience, nature, the scene language, architecture, implementation, plan and review, each running from proposed to changes to today, with diagrams, search and links between sections.">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
${css}${STYLE}</style><script>{const r=document.documentElement;r.classList.add('js');let m;try{m=localStorage.getItem('phylomorph-mode')}catch(e){r.dataset.modeError=String(e)}if(m==='light'||m==='dark')r.dataset.mode=m}</script></head><body>
<header><div class="top"><a class="name" href="${site?"../":"#overview"}" aria-label="${site?"Phylomorph, home":"Phylomorph, overview"}">${logo('h')}</a><button id="mode" type="button"></button><div class="find"><input id="find" type="search" placeholder="Find a section" aria-label="Find a section" autocomplete="off"><ul id="hits" hidden></ul></div></div>
<nav class="tabs scroll" aria-label="Main sections">${T.map(([t,ps])=>`<a href="#${ps[0][0]}" data-t="${t}">${t}</a>`).join('')}</nav>
${T.filter(t=>t[1].length>1).map(([t,ps])=>`<nav class="subs scroll" data-for="${t}" aria-label="${t} pages">${ps.map(([id,n])=>`<a href="#${id}">${n}</a>`).join('')}</nav>`).join('')}</header>
<div id="note" role="status" hidden></div>
<main>
${pages.map((p,i)=>`<section class="page" id="${p.id}" data-t="${p.t}" tabindex="-1" aria-label="${p.t}: ${p.n}"><div class="wrap"><details class="toc" open><summary>On this page</summary><nav aria-label="On this page">${p.toc.map(([l,id,t])=>`<a class="l${l}" href="#${id}">${t}</a>`).join('')}</nav></details><article class="doc"><div class="head"><h1${p.id==='overview'?' class="big" aria-label="Phylomorph"':''}>${p.id==='overview'?logo('o'):p.n}</h1>${M[p.id]?'':`<p>${p.s}</p>`}</div>${p.h}${next(i)}</article></div></section>`).join('\n')}
</main>
${WORDS.map(([w,d],i)=>`<div popover id="w-${i}" class="word"><b>${w}</b><p>${d}</p><a href="#words">All the words</a></div>`).join('')}
<script>{
const INDEX=${JSON.stringify(idx)};
${js}}</script>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Alegreya:wght@500;700&family=Alegreya+Sans:wght@400;500;700&display=swap">
</body></html>`;
// every link lands somewhere, every id is used once, every picture exists
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);const dup=ids.filter((x,i)=>ids.indexOf(x)!==i);
const bad=[...new Set([...html.matchAll(/href="#([^"]+)"/g)].map(m=>m[1]))].filter(x=>!ids.includes(x));
const gone=imgs.filter(f=>!fs.existsSync(here('img/'+f)));
if(dup.length||bad.length||gone.length)throw Error(JSON.stringify({dup,bad,gone}));
if(/undefined|NaN|\[object/.test(html.replace(/<script>[\s\S]*?<\/script>/g,'')))throw Error('stray value');
fs.mkdirSync(out,{recursive:true});fs.writeFileSync(out+'/index.html',html);
// The runtime page's live boxes: live.js beside the page, and the kernel it runs. The site has
// the kernel at ../arising/; the artifact carries its own copy, made by npm run arising.
fs.writeFileSync(out+'/live.js',fs.readFileSync(here('live.js'),'utf8').replace("'KERNEL/'",site?"'../arising/'":"'./arising/'"));
if(!site){fs.mkdirSync(out+'/arising',{recursive:true});for(const f of ['arising.js','arising_bg.wasm','draw.js','depth.js','field.js']){const from=here('../docs/phylomorph/arising/'+f);if(!fs.existsSync(from))throw Error(`The live examples need docs/phylomorph/arising/${f}. Run npm run arising first.`);fs.copyFileSync(from,out+'/arising/'+f)}}
for(const f of imgs)fs.copyFileSync(here('img/'+f),out+'/'+f);
const words=strip(html.replace(/<(script|style|svg)[\s\S]*?<\/\1>/g,' ').replace(/></g,'> <')).split(/\s+/).length;
console.log({pages:pages.length,changes:Object.keys(reg).length,ids:ids.length,links:(html.match(/href="#/g)||[]).length,svgs:(html.match(/<svg/g)||[]).length,imgs:imgs.length,words,bytes:html.length});
