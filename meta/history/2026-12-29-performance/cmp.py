import json,sys,gzip,base64
import numpy as np
a,b=[json.load(open(f)) for f in sys.argv[1:3]]
g=lambda s:np.frombuffer(gzip.decompress(base64.b64decode(s)),np.uint8).reshape(2050,1080,4)[...,:3].astype(int)
for (n,x),(_,y) in zip(a,b):
    d=np.abs(g(x)-g(y)).max(2); print(f'{n:7} differ {int((d>0).sum()):7}  over 2: {int((d>2).sum()):6}  over 24: {int((d>24).sum()):5}  most {d.max()}  picture mean {g(y).mean():.1f}')
