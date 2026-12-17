# sweep.py [leave-out sets, ';' between] : every patch at every fov in one page; shares of the 9 degree colour
import os,subprocess,json,sys
S=os.environ['OUT']+'/'  # a folder for what it makes
sets=(sys.argv[1] if len(sys.argv)>1 else '').split(';')
js='''await new Promise(r=>setTimeout(r,500));window.__when(%s);await new Promise(r=>setTimeout(r,7000));const L=window.__landfall,c=document.getElementById('c'),raf=()=>new Promise(r=>requestAnimationFrame(r));
const P=[[-43.16,-6],[-43.16,2],[-43.16,6],[163,-1.5],[60,-7],[60,-3],[90,-8],[90,2],[30,-8],[30,-4],[205,-12],[250,-14],[112,1],[130,-8]],F=[9,15,25,40,50],out={};L.hold(10);
const lin=Array.from({length:256},(_,i)=>{const v=i/255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4});
for(const set of %s){L.leaveOut(set?set.split(','):[]);const o=[];for(const [y,t] of P){const row=[];for(const f of F){L.cameraTo(y,t,f);for(let i=0;i<14;i++)await raf();L.draw();
const z=document.createElement('canvas');z.width=c.width;z.height=c.height;const g=z.getContext('2d',{willReadFrequently:true});g.drawImage(c,0,0);const k=Math.tan(9*Math.PI/360)/Math.tan(f*Math.PI/360),w=Math.round(c.width*k),h=Math.round(c.height*k),d=g.getImageData(Math.round((c.width-w)/2),Math.round((c.height-h)/2),w,h).data;let r=0,G=0,b=0,n=0;
for(let i=0;i<d.length;i+=4){r+=lin[d[i]];G+=lin[d[i+1]];b+=lin[d[i+2]];n++}row.push([r/n,G/n,b/n]);if(f===9&&set==='')(window.__pics??=[]).push((()=>{const q=document.createElement('canvas');q.width=254;q.height=412;q.getContext('2d').drawImage(c,0,0,254,412);return q.toDataURL('image/jpeg',.8)})())}o.push(row)}out[set||'all']=o}
return {P,F,out,pics:window.__pics,lab:document.querySelector('[aria-label^="tilt and zoom"]').getAttribute('aria-valuetext'),cw:[c.width,c.height]}'''
import re
m=open('src/landfall/ui/now.ts').read(); print(re.search(r'MEASURED[^;]*;',m).group(0)) if '-v' in sys.argv else None
meas=subprocess.run(['node','-e',"import('./src/landfall/ui/now.ts').then(m=>console.log(JSON.stringify(m.MEASURED)))"],capture_output=True,text=True).stdout.strip()
r=subprocess.run(['npm','run','-s','shot','--','landfall/index.html','--js',js%(meas,json.dumps(sets)),'--result',S+'sweep.json','--out',S+'x.png','--size','393x671','--dpr','2','--timeout','240000'],capture_output=True,text=True)
if r.returncode: print(r.stderr[-600:]); sys.exit(1)
d=json.load(open(S+'sweep.json')); 
if '-v' in sys.argv: print(d['lab'],d['cw'])
for name,o in d['out'].items():
    print('==',name); worst=0
    for (y,t),row in zip(d['P'],o):
        ref=row[0]; cells=[]
        for m in row[1:]:
            sh=[a/b for a,b in zip(m,ref)]; worst=max(worst,*[abs(x-1) for x in sh]); cells.append('/'.join('%.2f'%x for x in sh))
        print('%7.1f %3d '%(y,t),'  '.join(cells),'  ref',' '.join('%.3f'%x for x in ref))
    print('worst %.3f'%worst)
