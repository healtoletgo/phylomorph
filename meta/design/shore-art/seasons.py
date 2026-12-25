"""The site's sixteen headers from the four masters (register.py lays them over one another): each season and hour with
the sea, and inland, with the meadow run across it for a narrow screen. Spring and fall are the summer's, recoloured.
python3 seasons.py <folder> writes PNGs there; make.sh writes the site's WebPs. FRAME in design/shore.ts gives the
places printed at the end."""
import sys
OUT=sys.argv[1].rstrip('/')+'/'
from concurrent.futures import ProcessPoolExecutor
from multiprocessing import get_context
import numpy as np
from PIL import Image
from scipy import ndimage as nd
from numpy import clip
from register import M
LEFT,RIGHT,H=500,1300,683      # columns added at the left and the right, and rows kept
COAST,HORIZON=551,563          # where the sea meets the land, and the sky
W=2172
SHY=290                        # the columns left of the Sun that can be repeated
sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(clip((x-a)/(b-a),0,1))
lum=lambda i:i@np.array([.3,.59,.11],np.float32)
yy,xx=np.mgrid[0:H,0:W].astype(np.float32)
hexc=lambda h:np.array([int(h[i:i+2],16)/255 for i in (0,2,4)])
def noise(s,seed,shape=(H,W)):
    n=nd.gaussian_filter(np.random.default_rng(seed).normal(size=shape),s); return (n-n.mean())/n.std()
def ramp(l,stops):
    xs=[s[0] for s in stops]; return np.stack([np.interp(l,xs,[s[1][k] for s in stops]) for k in range(3)],-1)
# ---- the top of the meadow, and the grass that stands above it
crest=np.interp(np.arange(W),[0,551,617,680,760,860,1000,1200,1500,1800,1950,2060,W],[700,612,568,556,553,555,560,562,562,560,553,546,536])
def ground(img,name):
    r,g,b=img[...,0],img[...,1],img[...,2]
    tip={'summer-dawn':sm(.02,.12,r-b),'winter-dawn':np.maximum(sm(.0,.10,r-b),sm(.80,.9,lum(img))),
         'summer-dusk':sm(.0,.05,g-b),'winter-dusk':np.maximum(sm(.0,.07,r-b),sm(.42,.55,lum(img)))}[name]
    d=yy-crest[None]; return np.maximum(sm(-3,5,d),tip*sm(-34,-26,d)*(xx>830))
# ---- spring and fall
def leaves(img,dusk):
    """how much of a pixel is leaf: the crown's greens, and not its boughs"""
    r,g,b=img[...,0],img[...,1],img[...,2]; crown=sm(236,246,yy)*(1-sm(500,512,yy))*sm(530,540,xx)*(1-sm(1160,1172,xx))
    if dusk: a=sm(-.02,.025,g-r)*sm(-.10,-.02,g-b)
    else: a=sm(.0,.05,np.minimum(.94-r,.62-b))*sm(.72,.80,nd.gaussian_filter(g/(r+1e-3),1.2))
    return nd.gaussian_filter(a,.6)*crown*(1-sm(455,470,yy)*sm(690,700,xx)*(1-sm(900,960,xx)))
def season(img,name,dusk):
    l=lum(img); L=leaves(img,dusk)[...,None]; la=clip(l*(2.6 if dusk else 1.05),0,1)
    if name=='fall':
        red=ramp(la,[(0,hexc('2a1710')),(.3,hexc('7d3318')),(.5,hexc('c0672a')),(.72,hexc('eeb055')),(1,hexc('ffe0a0'))])
        gold=ramp(la,[(0,hexc('231a0c')),(.3,hexc('7a5a1e')),(.55,hexc('c99a3e')),(1,hexc('f9e09a'))]); p=sm(-.5,.7,noise(14,3))[...,None]
        land=np.array([1.08,.88,.74])
    else:
        red=ramp(la,[(0,hexc('4a2a30')),(.25,hexc('a8707c')),(.45,hexc('e2a9b2')),(.7,hexc('fbdfe0')),(1,hexc('fff6f2'))])
        gold=ramp(la,[(0,hexc('1d2410')),(.3,hexc('5d7a2c')),(.55,hexc('a3c057')),(1,hexc('f0f5b8'))]); p=(sm(.0,.5,.55*noise(8,11)+.8*noise(2.4,5))*sm(.22,.4,la))[...,None]
        land=np.array([.84,1.0,.82])
    new=red*p+gold*(1-p)
    if dusk: new=new*np.array([.36,.40,.52])+np.array([.0,.005,.02]); land=np.array([1.45,.92,.70]) if name=='fall' else np.array([.92,1.05,.95])
    g=(nd.gaussian_filter(ground(img,'summer-dusk' if dusk else 'summer-dawn'),1)*(1-L[...,0])*sm(HORIZON-60,HORIZON-20,yy))[...,None]
    rock=np.zeros((H,W)); rock[590:,470:660]=sm(-.02,.03,(img[590:H,470:660,2]-img[590:H,470:660,1]+.05)); g=g*(1-.7*rock[...,None])
    out=img*(1-g)+clip(img*land,0,1)*g
    return clip(out*(1-L)+new*L,0,1)
# ---- the frame
def upright(img):
    """the headland leans out over the sea as it comes down; the page's coast is straight, so its edge is stood up"""
    lean=np.interp(yy[:,0],[0,606,683],[0,0,56])[:,None]; edge=COAST-lean
    k=np.where(xx<COAST,sm(-150,0,xx-COAST),1-sm(0,520,xx-COAST))
    return np.stack([nd.map_coordinates(img[...,c],[yy,xx-lean*k],order=1,mode='nearest') for c in range(img.shape[2])],-1)
RAG=noise((4,60),21)
def foot(img):
    """how much of the land is left as it sinks into the paper: gone 75 units below the coast, the lit blades last"""
    l=lum(img); blade=nd.gaussian_filter(l,.8)-nd.gaussian_filter(l,9)
    d=yy-(crest[None]*.35+.65*566)*np.where(xx<COAST+60,0,1)-566*np.where(xx<COAST+60,1,0)+4*RAG-clip(blade*70,-12,12)
    return 1-sm(8,100,d)
def widen(back,fg,a,fa):
    """the far hills are mirrored to the right, and stretched; the meadow runs on the way it was painted"""
    xs=np.arange(RIGHT)/1.3; g=np.meshgrid(np.arange(H),W-1-xs,indexing='ij')
    B=np.concatenate([back,np.stack([nd.map_coordinates(back[...,k],g,order=1) for k in range(3)],-1)],1)
    n=220; a0=W-RIGHT; F=np.concatenate([fg*a[...,None],a[...,None]],-1)
    j=np.arange(RIGHT+n); drop=(1-sm(200,1100,j))*22; s0=a0-n
    at=[np.arange(H)[:,None]+drop[None],np.broadcast_to((s0+j)[None],(H,RIGHT+n))]
    src=np.stack([nd.map_coordinates(F[...,k],at,order=1,mode='nearest') for k in range(4)],-1)*sm(505,520,yy[:,:1]+0)[...,None]
    k=sm(0,n,np.arange(n))[None,:,None]; out=np.concatenate([F,src[:,n:]],1); out[:,W-n:W]=F[:,W-n:]*(1-k)+src[:,:n]*k
    f=np.concatenate([fa,fa[:,a0:]],1); f[:,W-n:W]=fa[:,W-n:]*(1-k[...,0])+fa[:,a0-n:a0]*k[...,0]
    return B*(1-out[...,3:4])+out[...,:3],f
def frame(img,name,sea):
    if sea:
        img=upright(img); f=foot(img); c,f=widen(img,img,ground(img,name),f)
        land=np.arange(W+RIGHT)[None]>COAST; al=np.where(land,f,1-sm(HORIZON+62,HORIZON+112,yy[:,:1]))
        e=np.arange(W+RIGHT)[None]-COAST; al=np.where((e>-26)&(e<26),al*0+nd.gaussian_filter1d(al,9,axis=1),al)
    else:
        # no sea: the meadow is carried to the left, and the Sun is lifted clear of it
        rise=0 if 'dusk' in name else 30; ys=np.minimum(np.arange(H)+rise,HORIZON-2)
        k=(1-sm(437,540,xx))[...,None]; b=img[ys]*k+img*(1-k); under=(yy>HORIZON-3)&(xx<700); b[under]=img[HORIZON-3][None].repeat(H,0)[under]
        g=ground(img,name); F=np.concatenate([img*g[...,None],g[...,None]],-1); n=800
        src=F[:,880:880+n]*sm(505,520,yy[:,:1])[...,None]; q=(1-sm(590,665,np.arange(n)))[None,:,None]
        F=np.concatenate([img*np.maximum(g,(xx>617)*(yy>400))[...,None],np.maximum(g,(xx>617)*(yy>400))[...,None]],-1); F[:,:n]*=sm(590,625,xx[:,:n])[...,None]
        F[:,:n]=src*q+F[:,:n]*(1-src[...,3:4]*q)
        f=foot(img); f=np.concatenate([f[:,880:880+n]*q[...,0]+f[:,:n]*(1-q[...,0]),f[:,n:]],1)
        c=b*(1-F[...,3:4])+F[...,:3]; g2=np.maximum(ground(img,name),(xx<700)*(F[...,3]>.02)*sm(505,520,yy)); c,al=widen(c,c,g2*(yy>500),f)
    # to the left the sea and sky go back and forth over their first columns, short of the Sun
    q=np.arange(-LEFT,0)%(2*SHY); q=np.where(q<SHY,q,2*SHY-1-q); o=np.concatenate([np.concatenate([c[:,q],c],1),np.concatenate([al[:,q],al],1)[...,None]],-1)
    return clip(o,0,1)
def make(job):
    s,h=job; dusk=h=='dusk'; base=('winter-' if s=='winter' else 'summer-')+h; img=M[base][:H]
    if s in('spring','fall'): img=season(img,s,dusk)
    for sea in(True,False):
        Image.fromarray((frame(img,base,sea)*255+.5).astype(np.uint8),'RGBA').save(f'{OUT}{s}-{h}{"" if sea else "-inland"}.png',compress_level=1)
if __name__=='__main__':
    with ProcessPoolExecutor(4,mp_context=get_context('fork')) as pool: list(pool.map(make,[(s,h) for s in('spring','summer','fall','winter') for h in('dawn','dusk')]))
    print('frame',LEFT+W+RIGHT,H,'coast',LEFT+COAST,'horizon',HORIZON)
