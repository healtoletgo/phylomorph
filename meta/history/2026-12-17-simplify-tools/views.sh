# dir name time date lat "pan,tilt,fov ..." w [js before shots]
S=${OUT:?set OUT to a folder for the pictures}
cat > $S/v_$2.js <<J
window.__when({time:$3,date:'$4',lat:$5});await new Promise(r=>setTimeout(r,11000));const L=window.__landfall,raf=()=>new Promise(r=>requestAnimationFrame(r)),c=document.getElementById('c'),shots=[];L.hold(10);$8
for(const v of "$6".split(' ')){const [p,t,f]=v.split(',').map(Number);L.cameraTo(p,t,f);for(let i=0;i<40;i++)await raf();await new Promise(r=>setTimeout(r,250));L.draw();const z=document.createElement('canvas');z.width=$7;z.height=Math.round($7*c.height/c.width);z.getContext('2d').drawImage(c,0,0,z.width,z.height);shots.push(z.toDataURL('image/jpeg',.92));}
return {shots,msgs:window.__messages.filter(m=>m.lv!=='info').map(m=>m.msg)};
J
cd $1 && npm run shot -- landfall/index.html --js "$(cat $S/v_$2.js)" --result $S/$2.json --out $S/x.png --wait 3000 --size 1200x860 --timeout 90000 2>&1 | grep -i "err\|fail"
python3 - <<P
import json,base64
r=json.load(open('$S/$2.json')); print('$2',len(r['shots']),r['msgs'][:4])
for i,s in enumerate(r['shots']): open('$S/$2_%02d.jpg'%i,'wb').write(base64.b64decode(s.split(',')[1]))
P
