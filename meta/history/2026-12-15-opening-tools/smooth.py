import json,base64,io,sys
from PIL import Image,ImageStat,ImageChops
import os; S=os.environ['FILMS']+'/'  # where film.mjs wrote
F=json.load(open(S+sys.argv[1]+'all.json'))
R={'sky/mountain':(300,40,880,170),'far meadow':(300,230,880,290),'near meadow':(100,400,860,500)}
im=[(t,Image.open(io.BytesIO(base64.b64decode(d))).convert('RGB')) for t,d in F]
for n,b in R.items():
    c=[(t,i.crop(b).resize((60,16))) for t,i in im]
    end=c[-1][1]; d=lambda a,b:sum(ImageStat.Stat(ImageChops.difference(a,b)).mean)/3
    st=[(d(c[k][1],c[k-1][1]),c[k][0],c[k][0]-c[k-1][0]) for k in range(1,len(c))]
    print(n,'biggest steps (0-255, at ms, gap):',[(round(a,1),t,g) for a,t,g in sorted(st,reverse=True)[:4]])
    print('   left to go:',[(t,round(d(i,end))) for t,i in c if True][::max(1,len(c)//16)])
