const root=document.documentElement,mode=document.getElementById('mode'),dim=matchMedia('(prefers-color-scheme:dark)');
const dark=()=>getComputedStyle(root).colorScheme==='dark'||(getComputedStyle(root).colorScheme!=='light'&&dim.matches);
const label=()=>{const d=dark();mode.textContent=d?'☀ Light':'☾ Dark';mode.setAttribute('aria-label',d?'Use light colours':'Use dark colours')};
const tell=t=>{const n=document.getElementById('note');n.textContent=t;n.hidden=false;setTimeout(()=>{n.hidden=true},6000)};
mode.addEventListener('click',()=>{root.dataset.mode=dark()?'light':'dark';label();
  try{localStorage.setItem('phylomorph-mode',root.dataset.mode)}catch(e){tell('Colours changed for this visit only. The browser refused to remember the choice: '+e.message)}});
dim.addEventListener('change',label);new MutationObserver(label).observe(root,{attributes:true,attributeFilter:['data-theme','data-mode']});label();
const pages=[...document.querySelectorAll('.page')],at={},last={};
const wide=matchMedia('(min-width:961px)');
let now;
const mark=(sel,ok)=>{for(const a of document.querySelectorAll(sel)){const y=ok(a);if(y){a.setAttribute('aria-current','page');const n=a.parentElement;n.scrollLeft=a.offsetLeft-n.offsetLeft-n.clientWidth/2+a.offsetWidth/2}else a.removeAttribute('aria-current')}};
function show(id){
  let el;try{el=document.getElementById(decodeURIComponent(id))}catch{el=null}
  if(!el&&id==='matter')el=document.getElementById('forms');
  const page=el?.closest('.page')||pages[0],same=page===now;
  if(!same){
    now?.classList.remove('on');now=page;page.classList.add('on');last[page.dataset.t]=page.id;
    for(const n of document.querySelectorAll('.subs'))n.classList.toggle('on',n.dataset.for===page.dataset.t);
    mark('.tabs a',a=>a.dataset.t===page.dataset.t);mark('.subs.on a',a=>a.hash==='#'+page.id);
  }
  if(!el||el===page)page.scrollTop=same?0:at[page.id]||0;else el.scrollIntoView();
  page.focus({preventScroll:true});spy();
}
function spy(){
  at[now.id]=now.scrollTop;
  const top=now.getBoundingClientRect().top+(wide.matches?90:120);let cur;
  for(const h of now.querySelectorAll('h2[id],h3[id]'))if(h.getBoundingClientRect().top<=top)cur=h.id;
  if(now.scrollTop+now.clientHeight>=now.scrollHeight-4&&now.scrollTop>0)cur=[...now.querySelectorAll('h2[id],h3[id]')].filter(h=>h.getBoundingClientRect().top<innerHeight-60).pop()?.id;
  for(const a of now.querySelectorAll('.toc nav a')){const y=a.hash==='#'+cur;if(y&&!a.classList.contains('at')&&wide.matches){const t=a.closest('.toc');if(a.offsetTop<t.scrollTop||a.offsetTop>t.scrollTop+t.clientHeight-40)t.scrollTop=a.offsetTop-t.clientHeight/2}a.classList.toggle('at',y)}
}
const fold=()=>{for(const d of document.querySelectorAll('.toc'))d.open=wide.matches};
fold();wide.addEventListener('change',fold);
for(const p of pages)p.addEventListener('scroll',()=>requestAnimationFrame(()=>{if(p===now)spy()}),{passive:true});
document.addEventListener('click',e=>{
  const a=e.target.closest('a[href^="#"]');
  if(a&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey){
    e.preventDefault();
    let id=a.hash.slice(1);
    if(a.dataset.t&&a.dataset.t!==now.dataset.t)id=last[a.dataset.t]||id;
    if(a.closest('.toc')&&!wide.matches)a.closest('.toc').open=false;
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
