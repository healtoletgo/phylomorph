"""The quiet sea behind the contents, and the line of foam and sand beside it, from the brief's own references (plates.py
takes the lettering out). python3 water.py <folder>"""
import sys
OUT=sys.argv[1].rstrip('/')+'/'
import plates
import numpy as np
from PIL import Image
from scipy import ndimage as nd
from numpy import clip
R='references/'
C0=plates.C.copy(); Af=plates.A.copy()
sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(clip((x-a)/(b-a),0,1))
lum=lambda i:i@np.array([.3,.59,.11],np.float32)
hexc=lambda h:np.array([int(h[i:i+2],16)/255 for i in (0,2,4)])
# ---- the quiet sea: a tile that repeats without a seam, with the spectrum of the painted water
def tile(patch,h,w,seed,gain):
    p=lum(patch); p=p-nd.gaussian_filter(p,(25,60)); win=np.outer(np.hanning(p.shape[0]),np.hanning(p.shape[1]))
    F=np.abs(np.fft.fft2(p*win,(h,w)))
    ph=np.fft.fft2(np.random.default_rng(seed).normal(size=(h,w))); t=np.real(np.fft.ifft2(F*ph/np.abs(ph)))
    return t/t.std()*p.std()*gain
for name,img,box,mean in (('sea-dawn',Af,(815,940,0,430),'0E3A4F'),('sea-dusk',C0,(845,940,0,440),'0B1829')):
    y0,y1,x0,x1=box; q=img[y0:y1,x0:x1]; t=tile(q,640,640,5,.8)
    m=hexc(mean); d=q.reshape(-1,3); L=lum(d); k=np.array([np.polyfit(L-L.mean(),d[:,c],1)[0] for c in range(3)])
    o=clip(m+t[...,None]*k,0,1); Image.fromarray((o*255+.5).astype(np.uint8)).save(OUT+name+'.png'); print(name,d.mean(0)*255,k)
# ---- the shore: foam and sand, cut from the sea on one side and the paper on the other, looped
B=np.asarray(Image.open(R+'02-reading.webp').convert('RGB')).astype(np.float32)/255
for name,img,x0,x1,y0,y1 in (('shore-dawn',B,430,478,4,936),('shore-dusk',C0,434,474,262,936)):
    p=img[y0:y1,x0:x1]; n=70
    k=sm(0,n,np.arange(n))[:,None,None]; loop=p[:-n].copy(); loop[:n]=p[-n:]*(1-k)+p[:n]*k
    sea=nd.median_filter(loop[:,:3].mean(1),size=(41,1))[:,None]; pap=nd.median_filter(loop[:,-3:].mean(1),size=(41,1))[:,None]
    w=loop.shape[1]; X=np.arange(w)[None]
    a1=np.sqrt(((loop-sea)**2).sum(-1)); a2=np.sqrt(((loop-pap)**2).sum(-1))
    # the line where paper begins: the most sand-coloured place in each row
    mid=nd.gaussian_filter1d(np.argmax(nd.gaussian_filter(np.minimum(a1,a2*2.2),(3,1)),1).astype(np.float32),6)[:,None]
    a=np.where(X<mid,sm(.10,.34,a1),sm(.03,.16,a2)); a[:,:2]=0; a[:,-3:]=0
    col=np.where((X<mid)[...,None],clip((loop-sea*(1-np.maximum(a,.2))[...,None])/np.maximum(a,.2)[...,None],0,1),clip((loop-pap*(1-np.maximum(a,.2))[...,None])/np.maximum(a,.2)[...,None],0,1))
    Image.fromarray((np.concatenate([col,a[...,None]],-1)*255+.5).astype(np.uint8),'RGBA').save(OUT+name+'.png'); print(name,loop.shape,mid.mean(),mid.min(),mid.max())
