"""The four masters laid over one another: each is moved and stretched, by a few pixels, until its landmarks sit on the
summer dawn's. `M` holds them, by name, as float RGB; run it alone to print how far each was out and how well it fits."""
import os
import numpy as np
from PIL import Image
from scipy import ndimage as nd
os.chdir(os.path.dirname(os.path.abspath(__file__)))
read=lambda n:np.asarray(Image.open(f'masters/{n}.webp').convert('RGB')).astype(np.float32)/255
lum=lambda i:i@np.array([.3,.59,.11],np.float32)
def edges(i):
    a=nd.gaussian_filter(lum(i),1.6); return np.hypot(nd.sobel(a,0),nd.sobel(a,1))
# where the landmarks are in the summer dawn (y0,y1,x0,x1), and which way each can be measured
MARKS={'trunk':(470,556,690,860,1,1),'forks':(380,470,640,980,1,1),'peak':(370,440,1330,1560,1,1),'summit':(350,440,1700,1980,1,1),
       'last peak':(395,440,2030,2130,1,1),'rock':(600,690,490,640,1,1),'horizon':(552,576,40,300,0,1)}
def locate(a,b,reach):
    """the shift that lays b's edges on patch a of the reference, by normalised correlation, coarse then fine"""
    y0,y1,x0,x1=a[1]; p=a[0][y0:y1,x0:x1]; p=(p-p.mean())/p.std(); best=(-9,0,0)
    def score(dy,dx):
        if y0+dy<0 or y1+dy>b.shape[0] or x0+dx<0 or x1+dx>b.shape[1]: return -9
        q=b[y0+dy:y1+dy,x0+dx:x1+dx]; return float((p*(q-q.mean())).mean()/(q.std()+1e-6))
    for dy in range(-16,17,2):
        for dx in range(-reach,reach+1,2): best=max(best,(score(dy,dx),dy,dx))
    _,cy,cx=best
    return max((score(cy+j,cx+i),cy+j,cx+i) for j in(-1,0,1) for i in(-1,0,1))
def lay(img,onto,name,skip=()):
    b=edges(img); a=edges(onto); X,DX,Y,DY=[],[],[],[]
    for k,(y0,y1,x0,x1,ux,uy) in MARKS.items():
        if k in skip: continue
        c,dy,dx=locate((a,(y0,y1,x0,x1)),b,44)
        if c<.3: print(f'  {name}: {k} not found ({c:.2f}), left out'); continue
        if ux: X.append((x0+x1)/2); DX.append(dx)
        if uy: Y.append(((x0+x1)/2,(y0+y1)/2,1)); DY.append(dy)
    fx=np.polyfit(X,DX,1); fy=np.linalg.lstsq(np.array(Y),np.array(DY),rcond=None)[0]
    left=np.array(DX)-np.polyval(fx,X); print(f'{name}: out by {min(DX)}..{max(DX)} across, {min(DY)}..{max(DY)} down; after, within {abs(left).max():.1f}')
    yy,xx=np.mgrid[0:img.shape[0],0:img.shape[1]].astype(np.float32)
    at=[yy+fy[0]*xx+fy[1]*yy+fy[2],xx+np.polyval(fx,xx)]
    return np.stack([nd.map_coordinates(img[...,k],at,order=3,mode='mirror') for k in range(3)],-1).clip(0,1)
M={'summer-dawn':read('summer-dawn')}
M['winter-dawn']=lay(read('winter-dawn'),M['summer-dawn'],'winter-dawn')
M['summer-dusk']=lay(read('summer-dusk'),M['summer-dawn'],'summer-dusk')
M['winter-dusk']=lay(read('winter-dusk'),M['summer-dusk'],'winter-dusk',skip=('forks',))
if __name__=='__main__':
    import sys
    a=lum(M['summer-dawn'])
    Image.fromarray((np.vstack([np.stack([a,lum(M[k]),lum(M[k])],-1)[180:700] for k in list(M)[1:]])*255).astype(np.uint8)).save(sys.argv[1])
