import fs from 'fs';const{t,log}=JSON.parse(fs.readFileSync(process.argv[2]));const end=Math.max(...t.map(x=>x.end)),step=end/90;
const busy=[...Array(90)].map((_,i)=>t.filter(x=>x.at<=(i+.5)*step&&x.end>(i+.5)*step).length);
console.log('ends',Math.round(end),'ms; at once',busy.join(''));console.log(log);
for(const x of t.sort((a,b)=>a.at-b.at))console.log(String(Math.round(x.at)).padStart(5),String(Math.round(x.end-x.at)).padStart(5),' '.repeat(Math.round(x.at/step))+'█'.repeat(Math.max(1,Math.round((x.end-x.at)/step))),x.l.replace('Arising ','').slice(0,34));
