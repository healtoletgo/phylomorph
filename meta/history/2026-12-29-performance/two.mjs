import fs from 'fs';const g=f=>{const m=new Map();for(const x of JSON.parse(fs.readFileSync(f))){const s=x.stages.reduce((a,q)=>a+q.size,0);const k=x.label+' '+x.stages.map(q=>q.e);m.set(k,{s,t:x.alone,h:x.stages.map(q=>q.e+': '+q.heavy.slice(0,190))})}return m};
const a=g(process.argv[2]),b=g(process.argv[3]);let A=0,B=0,TA=0,TB=0;
for(const[k,x]of[...a].sort((p,q)=>q[1].s-p[1].s)){const y=b.get(k);if(!y)continue;A+=x.s;B+=y.s;if(y.t){TA+=x.t;TB+=y.t}if(x.s>9000)console.log(k.replace('Arising ','').replace('bgra8unorm','').padEnd(44),String(x.s).padStart(6),'→',String(y.s).padStart(6),'  ',x.t,'→',y.t,'ms')}
console.log('all code',A,'→',B,' timed',TA,'→',TB);
if(process.argv[4])for(const[k,y]of[...b].sort((p,q)=>q[1].s-p[1].s).slice(0,+process.argv[4]))console.log(k,'\n   ',y.h.join('\n    '));
