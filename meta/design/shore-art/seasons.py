"""Eight headers, the sea and the shore from the two clean plates (plates.py). One frame: A's pixels, with room added
left, right and above; the coast at x=LEFT+441, the horizon at y=TOP+243. python3 seasons.py <folder> writes PNGs there;
make.sh writes the site's WebPs."""
import sys
OUT=sys.argv[1].rstrip('/')+'/'
import plates
import numpy as np
from PIL import Image
from scipy import ndimage as nd
from numpy import clip
R='references/'
LEFT,RIGHT,TOP,H=400,900,130,322   # H rows of the plate kept, from A's top
A=plates.A.copy(); C0=plates.C.copy()
sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(clip((x-a)/(b-a),0,1))
lum=lambda i:i@np.array([.3,.59,.11],np.float32)
W=A.shape[1]; yy,xx=np.mgrid[0:H,0:W].astype(np.float32)
def warp(img,dy=0.,s=1.04):
    """C moved into A's frame: coast 457->441, horizon 177->243, scaled about them"""
    sy=(yy-243-dy)/s+177; sx=(xx-441)/s+457
    return np.stack([nd.map_coordinates(img[...,k],[sy,sx],order=3,mode='nearest') for k in range(img.shape[2])],-1),sy
# ---- night backdrop: C's sky, moon, mountains and sea; the sky above its top edge is made below
Cb,Csy=warp(C0); Cb=clip(Cb,0,1)
top=int(np.argmax(Csy[:,0]>=1))            # first row that has real pixels
def extend_up(img,rows,resid,slope):
    """rows more of sky above img: the colour of its top rows carried on, with the grain and stars of `resid`"""
    base=nd.gaussian_filter1d(img[:10].mean(0),70,axis=0)
    d=np.arange(rows,0,-1)[:,None,None]
    sky=base[None]+slope[None,None]*np.minimum(d,160)
    r=np.concatenate([resid,resid[:,::-1]]*0+[np.tile(np.concatenate([resid,resid[:,::-1]],1),(1,img.shape[1]//(2*resid.shape[1])+1,1))],0)[:,:img.shape[1]]
    r=np.concatenate([r,r[::-1]]*(rows//(2*r.shape[0])+1),0)[:rows]
    lo=nd.gaussian_filter1d(img[:40],60,axis=1); n=min(24,img.shape[0]); w=(np.arange(n)/n)[:,None,None]
    img=img.copy(); img[:n]=(base[None]+(img[:n]-nd.gaussian_filter(img[:n+30],(12,30,0))[:n])*1.0)*(1-w)+img[:n]*w
    return clip(np.concatenate([sky+r,img],0),0,1)
def resid(img,x0,x1,y1): 
    p=img[:y1,x0:x1]; return p-nd.gaussian_filter(p,(9,30,0))
Cr=resid(C0,850,1420,60); Ar=resid(A,1000,1400,30)
Cb=extend_up(Cb[top:],top,np.roll(Cr,170,1),np.array([-.0004,-.0005,-.0007],np.float32))
# one smooth sky from top to bottom: each row's level, where there is only sky, is eased across the join
rowm=np.concatenate([Cb[:150,:380],Cb[:150,880:]],1).mean(1); fixr=nd.gaussian_filter1d(rowm,18,axis=0)-rowm
Cb[:100]=clip(Cb[:100]+(fixr[:100]*(1-sm(80,100,np.arange(100)))[:,None])[:,None],0,1)
A=A[:H]
Cn=Cb.copy(); q=slice(0,247)
l=nd.gaussian_filter1d(Cb[q,392:412].mean(1),2,axis=0); r=nd.gaussian_filter1d(Cb[q,850:875].mean(1),2,axis=0)
r[165:]=l[165:]+(r[164]-l[164])*np.linspace(1,0,247-165)[:,None]
t=np.linspace(0,1,850-412)[None,:,None]
fill=l[:,None]*(1-t)+r[:,None]*t; g=np.concatenate([Cr,Cr[::-1]]*3,0)[:247,60:60+438]; fill=fill+g*(1-sm(150,200,np.arange(247)))[:,None,None]
keep=(sm(182,194,np.arange(247))[:,None]*sm(620,650,np.arange(412,850))[None])[...,None]
Cn[q,412:850]=fill*(1-keep)+Cb[q,412:850]*keep; k=sm(0,8,np.arange(38))[None,:,None]; Cn[242:250,412:450]=Cb[242:250,412:450]*(1-k)+Cb[242:250,380:418]*k
# ---- A's sky without its tree: each row carried across from both sides
Asky=A.copy()
X0,X1=385,905
l=nd.gaussian_filter1d(A[:246,X0-8:X0+20].mean(1),2,axis=0); r=nd.gaussian_filter1d(A[:246,X1-20:X1+8].mean(1),2,axis=0)
b=140; r[b:]=l[b:]+(r[b-1]-l[b-1])*np.linspace(1,.15,246-b)[:,None]
t=np.linspace(0,1,X1-X0)[None,:,None]; ed=np.arange(X1-X0)
fl=l[:,None]*(1-t)+r[:,None]*t+np.tile(Ar,(9,2,1))[:246,:X1-X0]
m=(sm(0,42,ed)*(1-sm(X1-X0-42,X1-X0,ed)))[None,:,None]
Asky[:246,X0:X1]=A[:246,X0:X1]*(1-m)+fl*m
# mountains right of the trunk keep their own pixels
keep=sm(176,196,yy[:246,X0:X1]+.10*(xx[:246,X0:X1]-700))*sm(610,665,xx[:246,X0:X1])
Asky[:246,X0:X1]=Asky[:246,X0:X1]*(1-keep[...,None])+A[:246,X0:X1]*keep[...,None]
# ---- A's foreground (tree and meadow) and how much of each pixel it covers
dist=np.sqrt(((A-nd.gaussian_filter(Asky,(1,2,0)))**2).sum(-1))
tree=np.zeros((H,W),np.float32); tree[34:246,432:856]=sm(.10,.27,dist[34:246,432:856])
tree*=1-sm(236,240,yy)*0
tree*=1-sm(640,665,xx)*sm(178,196,yy)        # not the mountains
lab,_=nd.label(tree>.35,np.ones((3,3))); big=np.argmax(np.bincount(lab.ravel())[1:])+1
near=nd.binary_dilation(lab==big,iterations=2)
near2=nd.binary_dilation(lab==big,iterations=5); near=near|(near2&(xx>475)&(xx<820)&(yy>60))
tree*=near
warm=A[...,0]-A[...,2]
meadow=sm(.03,.16,warm)*sm(203,212,yy+0*xx)*sm(690,760,xx)
meadow=np.maximum(meadow,sm(.08,.2,dist)*sm(222,228,yy)*(xx>446)*(1-sm(690,760,xx)))
# round the foot of the tree only what is darker than the sky behind it is tree or grass; the rest is glow
glow=1-sm(186,198,yy)*(1-sm(.05,.15,lum(Asky)-lum(A))); tree*=glow
meadow=np.maximum(meadow*np.maximum(glow,sm(690,760,xx)),sm(.07,.17,warm)*sm(226,232,yy)*sm(610,650,xx)*np.maximum(glow,sm(690,760,xx)))
edge=np.interp(np.arange(W),[0,441,447,470,520,600,700,W],[400,262,251,243,238,235,238,238])
solid=sm(0,5,yy-edge[None])*(xx>=441)
fgA=np.maximum(np.maximum(tree,meadow),solid)
paperA=np.array([.992,.945,.868],np.float32)
def fade(img,paper,y0,y1,k):
    """how much of a pixel is still meadow and not paper, where the meadow dissolves"""
    a=sm(.0,k,np.sqrt(((nd.gaussian_filter(img,(1.5,2.5,0))-paper)**2).sum(-1)))
    return 1-(1-a)*sm(y0,y0+12,yy)
faA=fade(A,paperA,250,300,.42)*(1-sm(290,318,yy))
colA=A.copy(); g=sm(0,1,faA)[...,None]
colA=clip((A-paperA*(1-np.maximum(faA,.25))[...,None])/np.maximum(faA,.25)[...,None],0,1)*sm(248,262,yy)[...,None]+A*(1-sm(248,262,yy))[...,None]
# ---- C's foreground, 14 up so its headland meets A's
snow0=np.interp(np.arange(W),[0,441,470,520,600,760,900,1050,1200,1330,1450,1560,1672],[400,258,250,240,238,246,250,249,246,243,236,228,216])
mline=np.interp(np.arange(W),[0,441,600,680,760,900,1100,1250,1350,1450,1560,1672],[400,258,238,231,226,224,226,233,229,221,212,206])
lift=nd.gaussian_filter1d(np.where(np.arange(W)<610,0,mline-snow0),25)
Cf,_=warp(C0,-14.+lift[None,:]*sm(190,235,yy[:1]*0+235)); Cf=clip(Cf,0,1)
Csk=np.stack([nd.median_filter(Cf[...,k],size=(1,61)) for k in range(3)],-1)
cd=np.abs(lum(Cf)-lum(Csk))
treeC=np.zeros((H,W),np.float32); 
q=slice(0,247)
l=nd.gaussian_filter1d(Cf[q,392:412].mean(1),1.2,axis=0); r=nd.gaussian_filter1d(Cf[q,850:875].mean(1),1.2,axis=0)
b=150; r[b:]=l[b:]+(r[b-1]-l[b-1])*np.linspace(1,.2,247-b)[:,None]
t=np.linspace(0,1,850-412)[None,:,None]; est=l[:,None]*(1-t)+r[:,None]*t
dC=np.sqrt(((Cf[q,412:850]-est)**2).sum(-1))
treeC[40:240,412:850]=sm(.12,.27,dC[40:240])
treeC[232:]=0
lab,_=nd.label(treeC>.4,np.ones((3,3))); lab[:,:400]=0
big=np.argmax(np.bincount(lab.ravel())[1:])+1
treeC*=nd.binary_dilation(lab==big,iterations=3)
treeC*=1-sm(596,622,xx)*sm(168,184,yy)
low_=sm(200,212,yy); treeC*=1-low_+low_*sm(.40,.30,lum(Cf))*(np.abs(xx-545)<48)

snowline=snow0+lift
grassC=sm(.0,.12,Cf[...,0]-Cf[...,2]+.02)*sm(-30,-24,yy-snowline)*(xx>640)
brightC=sm(.38,.55,lum(Cf))*sm(-12,-6,yy-snowline)*(xx>446)
treeC*=1-sm(214,220,yy)*(np.abs(xx-548)>34)
bank=sm(0,5,yy-np.interp(np.arange(W),[0,446,470,510,560,640,700,W],[400,252,241,231,226,231,400,400])[None])*(xx>443)
fgC=np.maximum.reduce([bank,treeC,grassC,brightC,sm(0,7,yy-snowline)*(xx>441)])
paperC=np.array([.085,.128,.185],np.float32)
faC=fade(Cf,paperC,262,310,.30)*(1-sm(290,318,yy))
colC=clip((Cf-paperC*(1-np.maximum(faC,.25))[...,None])/np.maximum(faC,.25)[...,None],0,1)*sm(268,282,yy)[...,None]+Cf*(1-sm(268,282,yy))[...,None]
# ---- A's backdrop with hills carried down behind the snow
Ab=Asky.copy()
for x in range(446,W):
    y=int(min(mline[x]-9,232)); n=min(H-y,40); Ab[y:y+n,x]=Asky[y-1:y-1-n:-1,x]
Ab[200:,446:]=Ab[200:,446:]
# ---- grading
def mixl(i,k): return lum(i)[...,None]*(1-k)+i*k
def night(i): return clip((mixl(i,.72)**1.25)*np.array([.42,.50,.72])+np.array([.012,.02,.045]),0,1)
def day_snow(i):
    l=lum(i)[...,None]
    tan=sm(.02,.14,i[...,0]-i[...,2])[...,None]
    snow=clip(l*1.42+.06,0,1)**.82*np.array([1.0,.985,.985])+np.array([.0,.015,.05])*(1-l)
    warm=clip(i*np.array([1.35,1.3,1.15]),0,1)
    return clip(snow*(1-tan)+warm*tan,0,1)
def noise(s,seed): 
    n=nd.gaussian_filter(np.random.default_rng(seed).normal(size=(H,W)),s); return (n-n.mean())/n.std()
def ramp(l,stops):
    xs=[s[0] for s in stops]; return np.stack([np.interp(l,xs,[s[1][k] for s in stops]) for k in range(3)],-1)
hexc=lambda h:np.array([int(h[i:i+2],16)/255 for i in (0,2,4)])
mx=A.max(-1); mn=A.min(-1); sat=(mx-mn)/(mx+1e-3)
leaf=sm(.30,.42,nd.gaussian_filter(sat,1.2))*sm(.72,.80,nd.gaussian_filter(A[...,1]/(A[...,0]+1e-3),1.5))*(yy<196)
leaf=nd.gaussian_filter(np.maximum(leaf,.0),.7)*(tree>0)
la=lum(A)
fall_l=ramp(la,[(0,hexc('2a1710')),(.3,hexc('7d3318')),(.5,hexc('c0672a')),(.72,hexc('eeb055')),(1,hexc('ffe0a0'))])
fall_g=ramp(la,[(0,hexc('231a0c')),(.3,hexc('6a4f1c')),(.55,hexc('b98f3a')),(1,hexc('f6dc92'))])
p=sm(-.5,.7,noise(9,3))[...,None]; fallL=fall_l*p+fall_g*(1-p)
spr_g=ramp(la,[(0,hexc('1d2410')),(.3,hexc('5d7a2c')),(.55,hexc('a3c057')),(1,hexc('f0f5b8'))])
spr_p=ramp(la,[(0,hexc('4a2a30')),(.25,hexc('a8707c')),(.45,hexc('e2a9b2')),(.7,hexc('fbdfe0')),(1,hexc('fff6f2'))])
p=(sm(.0,.5,.55*noise(5,11)+.8*noise(1.5,5))*sm(.22,.4,la+.0))[...,None]; sprL=spr_p*p+spr_g*(1-p)
grass=(1-tree*(yy<236))[...,None]
def season(col,name):
    if name=='summer': return col
    L=(leaf[...,None]); new=fallL if name=='fall' else sprL
    m=clip(col*(np.array([1.05,.90,.80]) if name=='fall' else np.array([.88,.98,.80])),0,1)
    g=(sm(222,238,yy)*(1-leaf))[...,None]
    out=col*(1-g)+m*g
    return out*(1-L)+new*L
def sky(i,name):
    k={'spring':(.92,[.97,1.0,1.02],.02),'summer':(1,[1,1,1],0),'fall':(.95,[1.02,.985,.94],.0),'winter':(.62,[.98,1.0,1.03],.045)}[name]
    return clip(mixl(i,k[0])*np.array(k[1])+k[2],0,1)
def widen(x,mirror):
    """x carried on to the right by RIGHT columns: mirrored and stretched, or run on from further left"""
    if mirror:
        f=x[:,::-1]; xs=np.arange(RIGHT)/1.3
        g=np.meshgrid(np.arange(x.shape[0]),xs,indexing='ij')
        e=np.stack([nd.map_coordinates(f[...,k],g,order=1) for k in range(x.shape[2])],-1)
        return np.concatenate([x,e],1)
    n=150; a0=W-RIGHT-20; up_=16
    src=np.concatenate([x[up_:],np.repeat(x[-1:],up_,0)],0)[:,a0-n:].copy()
    src[...,4:]=x[:,a0-n:,4:]                    # its foot stays level with the rest
    low=sm(188,198,yy[:,:1])[...,None]          # the meadow, without the tree: above it only the hills, uncut
    src[...,:4]*=low; src[...,4:]=src[...,4:]*low+1-low
    # n columns to ease over, then the run itself
    out=np.concatenate([x,np.zeros((x.shape[0],RIGHT,x.shape[2]))],1)
    k=sm(0,n,np.arange(n))[None,:,None]
    out[:,W-n:W]=x[:,W-n:]*(1-k)+src[:,:n]*k
    out[:,W:W+RIGHT]=src[:,n:n+RIGHT]
    return out
def inland(back,fg,a,fa,rise,up,sea=446):
    """the same place with no sea, for a narrow screen: the meadow runs on to the left, and the Sun or Moon is over it.
    rise: how far the sky there is lifted, so that the Sun clears the crest; up: how far the meadow that is carried is;
    sea: how far right the back has water below the horizon"""
    ys=np.minimum(np.arange(H)+rise,242); k=(1-sm(385,432,xx))[...,None]
    b=back.copy(); b=b[ys]*k+b*(1-k); under=(yy>=242)&(xx<sea); b[under]=b[241][None].repeat(H,0)[under]
    F=np.concatenate([fg*a[...,None],a[...,None]],-1)
    n=520; src=np.concatenate([F[up:],np.repeat(F[-1:],up,0)],0)[:,600:600+n]*sm(200,208,yy[:,:1])[...,None]
    k=(1-sm(452,515,np.arange(n)))[None,:,None]
    F[:,:n]=src*k+F[:,:n]*(1-src[...,3:4]*k)*np.where(xx[:,:n,None]<446,0,1)
    f=fa.copy(); f[:,:n]=fa[:,600:600+n]*k[...,0]+fa[:,:n]*(1-k[...,0])
    c=F[...,:3]/np.maximum(F[...,3:],1e-3)
    return over(b,c,F[...,3],f,-1)
def over(back,fg,a,fa,coast=441):
    """colour and alpha: sky and sea opaque, the meadow dissolving"""
    B=widen(back,True); F=widen(np.concatenate([fg*a[...,None],a[...,None],fa[...,None]],-1),False)
    c=B*(1-F[...,3:4])+F[...,:3]
    X=np.arange(W+RIGHT)[None]; land=(X>coast)*1.0
    al=(1-land*(1-F[...,4]))*(1-(1-land)*sm(284,312,yy[:,:1]))
    return np.concatenate([c,al[...,None]],-1)
def frame(img,night_):
    r=Cr if night_ else Ar
    up=extend_up(img[...,:3],TOP,r,np.array([-.0005,-.0006,-.0008]) if night_ else np.array([-.0011,-.0006,-.0001]))
    al=np.concatenate([np.ones((TOP,img.shape[1])),img[...,3]],0)[...,None]
    o=np.concatenate([up,al],-1)
    n=TOP+34; low=nd.gaussian_filter1d(o[:n+40,:,:3],90,axis=1); fix=nd.gaussian_filter1d(low,16,axis=0)-low
    o[:n,:,:3]=clip(o[:n,:,:3]+fix[:n]*(1-sm(n-30,n,np.arange(n)))[:,None,None],0,1)
    L=o[:,:200]; left=np.concatenate([L,L[:,::-1]],1)[:,-LEFT:]
    return np.concatenate([left,o],1)
out={}
for s in ['spring','summer','fall','winter']:
    if s=='winter':
        lim=sm(.52,.8,nd.gaussian_filter((treeC>.4).astype(np.float32),2.2))[...,None]
        up_=(treeC>.02)&(yy<232)
        lc=lum(Cf)[...,None]
        bark=np.array([.20,.155,.14])+lc*np.array([.42,.36,.33])
        twig=np.array([.33,.27,.25])
        limb=bark*(1-sm(.34,.55,lc))+np.array([.90,.92,.965])*sm(.34,.55,lc)
        tr=twig*(1-lim)+limb*lim
        ds=day_snow(colC); foot=sm(256,276,yy)[...,None]; ds=ds*(1-foot)+np.array([.945,.957,.968])*foot
        ds=clip(ds*np.array([.985,.99,1.0]),0,1)
        # snow heaped to the roots: white where the night painting has only its glowing sky
        k=(bank*(1-sm(-2,6,yy-snowline))*(xx<700))[...,None]
        ds=ds*(1-k)+(np.array([.93,.945,.965])-.05*sm(.2,.5,lum(Cf))[...,None])*k
        fg=np.where(up_[...,None]&(treeC[...,None]>.02),tr,ds)
        b=sky(np.where((xx<446)[...,None],Asky,Ab),s); dawn=over(b,fg,fgC,faC); dawn_in=inland(b,fg,fgC,faC,20,2)
        dusk=np.concatenate([Cb[:H],np.ones((H,W,1))],-1)
        # C's own picture, whole: only its fade is made
        Cw=Cb[:H]; ragged=nd.gaussian_filter(noise(1,21),(3,9)); ragged=ragged/ragged.std()
        # the painting has the fade already, into its own dark paper: read it back as cover
        depth=nd.gaussian_filter(lum(Cw),(2,3)); cover=sm(.15,.5,depth)
        fa=1-(1-cover)*sm(262,280,yy)
        fa=fa*(1-sm(280,319,yy+3*ragged))
        col=clip(Cw/np.maximum(sm(.10,.5,depth),.55)[...,None],0,1)*sm(276,294,yy)[...,None]+Cw*(1-sm(276,294,yy))[...,None]
        line=snow0+14
        front=np.maximum(sm(-3,4,yy-line),sm(.0,.10,Cw[...,0]-Cw[...,2]+.03)*(yy>line-32)*(xx>900))*(xx>441)
        dusk=over(Cw,col,front,fa); dusk_in=inland(Cw,col,front,fa,0,14,494)
    else:
        col=season(colA,s)
        b=np.where((fgA<.02)[...,None],sky(A,s),sky(Asky,s)); dawn=over(b,col,fgA,faA); dawn_in=inland(b,col,fgA,faA,20,2)
        dawn[:,:W,:3]=np.where((xx<=441)[...,None]&(tree<.02)[...,None],sky(A,s),dawn[:,:W,:3])
        dusk=over(np.where((xx>441)[...,None]&(yy>241)[...,None],night(col),Cn[:H]),night(col),fgA,faA); dusk_in=inland(Cn[:H],night(col),fgA,faA,0,2)
    out[s+'-dawn']=frame(dawn,False); out[s+'-dusk']=frame(dusk,True)
    out[s+'-dawn-inland']=frame(dawn_in,False); out[s+'-dusk-inland']=frame(dusk_in,True)
paper={'spring':('F5F5E9','192623'),'summer':('FAF3E3','20251F'),'fall':('FAEFDC','29221F'),'winter':('F2F5F6','192333')}
rows=[]
for k,v in out.items():
    v=clip(v,0,1); Image.fromarray((v*255+.5).astype(np.uint8),'RGBA').save(OUT+f'{k}.png')
    s,h=k.split('-')[:2]; p=hexc(paper[s][h=='dusk']); bg=np.where((np.arange(v.shape[1])<LEFT+441)[None,:,None],hexc('0C192B' if h=='dusk' else '103C50'),p)
    rows.append((v[...,:3]*v[...,3:]+bg*(1-v[...,3:]))[60:])
Image.fromarray((np.vstack(rows)*255).astype(np.uint8)).save(OUT+'all.png'); print(v.shape)

# ---- the quiet sea: a tile that repeats without a seam, with the spectrum of the painted water
def tile(patch,h,w,seed,gain):
    p=lum(patch); p=p-nd.gaussian_filter(p,(25,60)); win=np.outer(np.hanning(p.shape[0]),np.hanning(p.shape[1]))
    F=np.abs(np.fft.fft2(p*win,(h,w)))
    ph=np.fft.fft2(np.random.default_rng(seed).normal(size=(h,w))); t=np.real(np.fft.ifft2(F*ph/np.abs(ph)))
    return t/t.std()*p.std()*gain
Af=plates.A.copy()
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
