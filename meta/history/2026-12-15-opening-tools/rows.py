import json,base64,io,sys
from PIL import Image
import os; S=os.environ['FILMS']+'/'  # where film.mjs wrote
F=json.load(open(S+sys.argv[1]+'all.json')); F=[f for f in F if f[0]>700]
im=[(t,Image.open(io.BytesIO(base64.b64decode(d))).convert('RGB').crop((40,30,840,530)).resize((8,20))) for t,d in F[::6]]
a=im[0][1].load();z=im[-1][1].load();best=0
tot=[]
for t,i in im:
    p=i.load(); tot.append((t,sum(abs(p[x,y][c]-z[x,y][c]) for x in range(8) for y in range(20) for c in range(3))/480))
D=tot[0][1]
print('picture left to go %:',[(t//100/10,round(100*v/D)) for t,v in tot[::max(1,len(tot)//18)]])
rate=[((tot[k][1]-tot[k+5][1])/D/((tot[k+5][0]-tot[k][0])/1000)*100,tot[k][0]) for k in range(len(tot)-5)]
print('fastest change %/s:',round(max(rate)[0]),'at',max(rate)[1])
o=[]
for y in range(19,-1,-1):
    for t,i in im:
        p=i.load(); v=sum(abs(p[x,y][c]-z[x,y][c]) for x in range(8) for c in range(3)); w=sum(abs(a[x,y][c]-z[x,y][c]) for x in range(8) for c in range(3))
        if v<w/2: o.append(round(t/1000,1));break
print('half clear, bottom row to top (s):',o)
