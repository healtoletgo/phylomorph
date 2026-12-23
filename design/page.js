// The design document in the browser: one page shown at a time by its hash; the window scrolls, the
// banner scrolls away, and the ocean's navigation marks the page and the section being read.
const tell=t=>window.shoreNote(t);
const pages=[...document.querySelectorAll('.page')],at={},last={};
const coast=document.querySelector('.shore');
let now;
const nav=document.querySelector('.sea-nav');
// every state of the menu is a page: the first part (the Tour) is the top of the tree, so Contents shows the
// first page and every part; any other part's page shows only that part, under a Contents link back to the first page
const home=nav.querySelector('.grp')?.dataset.t;
const back=document.createElement('a');back.className='back-all';back.href='#'+pages[0].id;back.innerHTML='<span aria-hidden="true">‹</span> Contents';
nav.querySelector('.grp')?.before(back);
const mark=()=>{nav.classList.toggle('rooted',now.dataset.t!==home);
  for(const g of document.querySelectorAll('.grp')){const on=g.dataset.t===now.dataset.t;g.classList.toggle('on',on);g.querySelector('.label').toggleAttribute('aria-current',false)}
  for(const li of document.querySelectorAll('.grp li[data-p]')){const on=li.dataset.p===now.id;li.classList.toggle('on',on);const a=li.querySelector(':scope>a');if(on)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')}
};
function show(id){
  let el=null;
  try{el=document.getElementById(decodeURIComponent(id))}catch(e){tell(`The address ends in a part that can't be read (#${id}), so this opens the first page: ${e.message}`)}
  if(!el&&id==='matter')el=document.getElementById('forms');
  if(!el&&id==='overview')el=pages[0]; // the overview page went on 2026-12-22; its old address opens the first page
  if(!el&&id)tell(`No section is called “${id}”; this is the first page. Try Find a section.`);
  const page=el?.closest('.page')||pages[0],same=page===now;
  if(!same){
    if(now)at[now.id]=scrollY;
    now?.classList.remove('on');now=page;page.classList.add('on');last[page.dataset.t]=page.id;mark();
  }
  // a page itself: back where it was read, or to the top of the land if the banner is already gone
  const land=coast.offsetTop;
  if(!el||el===page){if(!same)scrollTo({top:at[page.id]??Math.min(scrollY,land),behavior:'instant'});else if(scrollY>land)scrollTo({top:land})}
  else el.scrollIntoView();
  page.focus({preventScroll:true});spy();
}
function spy(){
  if(!now)return;
  const line=innerHeight*.25;let cur;
  for(const h of now.querySelectorAll('h2[id]'))if(h.getBoundingClientRect().top<=line)cur=h.id;
  for(const a of document.querySelectorAll('.grp li.on .toc a')){const y=a.hash==='#'+cur;if(y)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current')}
}
let queued=false;
addEventListener('scroll',()=>{if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;spy()})},{passive:true});
document.addEventListener('click',e=>{
  const a=e.target.closest('a[href^="#"]');
  if(a&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey){
    e.preventDefault();
    let id=a.hash.slice(1);
    if(a.dataset.t&&a.dataset.t!==now.dataset.t)id=last[a.dataset.t]||id;
    a.closest('[popover]')?.hidePopover();
    if(a.closest('#hits')){find.value='';hits.hidden=true}
    if(location.hash==='#'+id)show(id);else location.hash=id;
  }else if(!e.target.closest('.find'))hits.hidden=true;
});
addEventListener('hashchange',()=>show(location.hash.slice(1)||pages[0].id));
const find=document.getElementById('find'),hits=document.getElementById('hits');
// Search, as in mkdocs: every page's sections, by heading and by text; each result names its page and
// section and shows the words found in place.
let text;
const add=(el,tag,t,cls)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(t!=null)e.textContent=t;el.append(e);return e};
const snippet=(s,q)=>{const i=Math.max(0,...q.map(w=>s.indexOf(w)).filter(i=>i>=0).slice(0,1));return (i>60?'…':'')+s.slice(Math.max(0,i-60),i+110).trim()+'…'};
const marked=(el,s,q)=>{const re=new RegExp('('+q.map(w=>w.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|')+')','gi');for(const part of s.split(re))if(part)re.test(part)?(add(el,'mark',part),re.lastIndex=0):el.append(part)};
find.addEventListener('input',()=>{
  const q=find.value.trim().toLowerCase().split(/\s+/).filter(Boolean);hits.replaceChildren();hits.hidden=!q.length;if(!q.length)return;{const r=find.getBoundingClientRect(),w=Math.min(560,innerWidth-24);hits.style.left=Math.max(12,r.right-w)+'px';hits.style.top=r.bottom+8+'px'}
  text??=INDEX.map(([t,p,id])=>{let s='',e=document.getElementById(id).nextElementSibling;while(e&&!/^H[123]$/.test(e.tagName)&&!e.querySelector('h2[id],h3[id]')){const w=document.createTreeWalker(e,NodeFilter.SHOW_TEXT);while(w.nextNode())s+=' '+w.currentNode.data;e=e.nextElementSibling}return s.replace(/\s+/g,' ').trim()});
  const lower=text.map(s=>s.toLowerCase());
  // headings that hold every word first, then sections whose text does
  const head=INDEX.map((x,i)=>i).filter(i=>q.every(w=>(INDEX[i][0]+' '+INDEX[i][1]).toLowerCase().includes(w)));
  const body=INDEX.map((x,i)=>i).filter(i=>!head.includes(i)&&q.every(w=>lower[i].includes(w)));
  const f=[...head,...body].slice(0,20);
  for(const i of f){const [t,p,id]=INDEX[i],li=add(hits,'li'),a=add(li,'a');a.href='#'+id;add(a,'span',p,'in');marked(add(a,'b'),t,q);const s=lower[i]?snippet(text[i],q.map(w=>w)):'';if(s){const sm=add(a,'small');marked(sm,s.slice(0,1)==='…'?s:s,q)}}
  if(!f.length)add(hits,'li','Nothing matches. Try fewer words, or one, such as shadow.','none');
});
find.addEventListener('keydown',e=>{
  if(e.key==='Enter')hits.querySelector('a')?.click();
  if(e.key==='Escape'){find.value='';hits.hidden=true}
  if(e.key==='ArrowDown'){e.preventDefault();hits.querySelector('a')?.focus()}
});
hits.addEventListener('keydown',e=>{const all=[...hits.querySelectorAll('a')],i=all.indexOf(document.activeElement);
  if(e.key==='ArrowDown'){e.preventDefault();all[Math.min(i+1,all.length-1)]?.focus()}
  if(e.key==='ArrowUp'){e.preventDefault();(i>0?all[i-1]:find).focus()}
  if(e.key==='Escape'){find.value='';hits.hidden=true;find.focus()}});
addEventListener('beforeprint',()=>{for(const d of document.querySelectorAll('.doc details'))d.open=true});
const calc=document.getElementById('calc'),DO=JSON.parse(document.getElementById('calc-data').textContent);
calc.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const [w,t,n]=DO[b.dataset.i];
  for(const x of calc.querySelectorAll('button'))x.setAttribute('aria-pressed',x===b);
  [...calc.querySelectorAll('li')].forEach((l,i)=>{l.dataset.w=w[i];l.querySelector('b').textContent=['kept','worked out again','a small part'][w[i]]});
  const s=document.createElement('span');s.textContent=n?` Sent to the graphics chip: ${n==='Nothing'?'nothing':n}.`:'';calc.querySelector('.says').replaceChildren(t,s)});
// The live boxes start when first seen, and load the kernel only then.
{const boxes=document.querySelectorAll('.live');const seen=new IntersectionObserver(es=>{for(const e of es)if(e.isIntersecting){seen.unobserve(e.target);import('./live.js').then(m=>m.start(e.target),err=>{console.error(err);const o=e.target.querySelector('.live-out');o.classList.add('bad');o.textContent='Loading the live example failed. '+err.message})}},{rootMargin:'200px'});boxes.forEach(b=>seen.observe(b))}
show(location.hash.slice(1)||pages[0].id);

// a search begun on the home page arrives as ?q=
{const q=new URLSearchParams(location.search).get('q');if(q){window.shoreSearch();find.value=q;find.dispatchEvent(new Event('input'))}}
