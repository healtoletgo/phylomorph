// The design document in the browser: one page shown at a time by its hash; the window scrolls, the
// banner scrolls away, and the ocean's navigation marks the page and the section being read.
const tell=t=>window.shoreNote(t);
const pages=[...document.querySelectorAll('.page')],at={},last={};
const coast=document.querySelector('.shore');
let now;
const mark=()=>{
  for(const g of document.querySelectorAll('.grp')){const on=g.dataset.t===now.dataset.t;g.classList.toggle('on',on);g.querySelector('.label').toggleAttribute('aria-current',false)}
  for(const li of document.querySelectorAll('.grp li[data-p]')){const on=li.dataset.p===now.id;li.classList.toggle('on',on);const a=li.querySelector(':scope>a');if(on)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')}
};
function show(id){
  let el=null;
  try{el=document.getElementById(decodeURIComponent(id))}catch(e){tell(`The address ends in a part that can't be read (#${id}), so this opens the overview: ${e.message}`)}
  if(!el&&id==='matter')el=document.getElementById('forms');
  if(!el&&id&&id!=='overview')tell(`No section is called “${id}”; this is the overview. Try Find a section.`);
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
addEventListener('hashchange',()=>show(location.hash.slice(1)||'overview'));
let text;
const find=document.getElementById('find'),hits=document.getElementById('hits');
find.addEventListener('input',()=>{
  const q=find.value.trim().toLowerCase().split(/\s+/);hits.replaceChildren();hits.hidden=!q[0];if(!q[0])return;
  // headings that match come first, then sections whose text matches
  text??=INDEX.map(([t,p,id])=>{let s='',e=document.getElementById(id).nextElementSibling;while(e&&!/^H[123]$/.test(e.tagName)&&!e.querySelector('h2[id],h3[id]')){s+=' '+e.textContent;e=e.nextElementSibling}return s.toLowerCase()});
  const head=INDEX.filter(([t,p])=>q.every(w=>(t+' '+p).toLowerCase().includes(w)));
  const f=[...head,...INDEX.filter((x,i)=>!head.includes(x)&&q.every(w=>text[i].includes(w)))].slice(0,14);
  for(const [t,p,id] of f){const li=document.createElement('li'),a=document.createElement('a'),s=document.createElement('span');a.href='#'+id;a.textContent=t;s.textContent=p;a.append(s);li.append(a);hits.append(li)}
  if(!f.length){const li=document.createElement('li');li.textContent='No section matches. Try a single word, such as shadow.';hits.append(li)}
});
find.addEventListener('keydown',e=>{if(e.key==='Enter')hits.querySelector('a')?.click();if(e.key==='Escape'){find.value='';hits.hidden=true}});
addEventListener('beforeprint',()=>{for(const d of document.querySelectorAll('.doc details'))d.open=true});
const calc=document.getElementById('calc'),DO=JSON.parse(document.getElementById('calc-data').textContent);
calc.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const [w,t,n]=DO[b.dataset.i];
  for(const x of calc.querySelectorAll('button'))x.setAttribute('aria-pressed',x===b);
  [...calc.querySelectorAll('li')].forEach((l,i)=>{l.dataset.w=w[i];l.querySelector('b').textContent=['kept','worked out again','a small part'][w[i]]});
  const s=document.createElement('span');s.textContent=n?` Sent to the graphics chip: ${n==='Nothing'?'nothing':n}.`:'';calc.querySelector('.says').replaceChildren(t,s)});
// The live boxes start when first seen, and load the kernel only then.
{const boxes=document.querySelectorAll('.live');const seen=new IntersectionObserver(es=>{for(const e of es)if(e.isIntersecting){seen.unobserve(e.target);import('./live.js').then(m=>m.start(e.target),err=>{console.error(err);const o=e.target.querySelector('.live-out');o.classList.add('bad');o.textContent='Loading the live example failed. '+err.message})}},{rootMargin:'200px'});boxes.forEach(b=>seen.observe(b))}
show(location.hash.slice(1)||'overview');
