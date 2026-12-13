"""Numerical fourth-pass revised 360-degree coastal terrain, metres, east/north/up.
Run with numpy/scipy. Analytic heightfield, continuous river, ocean and explicit foreground objects.
No mesh or renderer required for sightline audit. Not a hydrodynamic simulation.
"""
import numpy as np
from scipy.interpolate import PchipInterpolator, CubicSpline
from scipy.spatial import cKDTree

EYE=13.65
RADIUS=50000.
# Coastline x as a function of y. Land east of the line.
COAST=np.array([[-50000,-7000],[-10000,-2300],[-4000,-1400],[-2000,-900],[-1000,-600],[-500,-370],[-300,-240],[-220,-195],[-170,-160],[-120,-117],[-80,-87],[-40,-64],[0,-55],[40,-75],[75,-155],[125,-340],[180,-495],[250,-515],[350,-420],[500,-290],[750,-370],[1200,-550],[2500,-1000],[5000,-2000],[12000,-4300],[50000,-8000]],float)
_coast=PchipInterpolator(COAST[:,0],COAST[:,1])
def coast(y):
    y=np.asarray(y); t=np.clip((y-55)/65,0,1)*np.clip((380-y)/75,0,1)
    return _coast(y)+t*(7*np.sin(y/13)+3*np.sin(y/5.4))
# Hills: x, y, height contribution, sigma along x, sigma along y, rotation degrees CCW.
# Mountains are deliberately overlapping asymmetric Gaussian masses. Ridge details added below.
HILLS=np.array([
[-260,135,43,95,45,-15],[-90,115,24,43,60,-30],[-26,62,9,25,35,15],
[100,0,34,64,43,10],[280,30,83,110,80,-20],[610,20,126,220,140,10],
[140,-82,28,55,35,-25],[380,-180,66,110,65,-20],
[20,-90,6,38,25,0],[-35,-72,3,25,20,0],
[1050,280,210,450,290,10],[1100,1250,330,470,500,35],
# north / northeast distant massif, revised for clearer saddle and isolated summit
[3800,9200,1200,1050,1900,18],[2300,9700,520,900,1600,25],
[-250,10200,860,1600,1900,-15],[-1900,9700,980,650,1500,-12],[5300,6400,980,1450,1300,35],
[7300,8500,1700,1600,1700,35],[10000,10300,2100,1700,2200,45],
[14000,15000,2500,2600,2300,25],[19000,21000,2800,3400,3000,25],
[7800,3900,1550,1050,1300,-25],[9500,3500,420,1700,1200,-10],[14500,2200,480,2800,1800,0],
[5000,-2500,530,1050,850,-30],[4800,-3800,280,1600,850,-30],[8000,-6500,530,2200,1300,-30],
[2200,-2400,145,950,650,-25],[-1000,4000,90,600,1000,0],
# added silhouette shapers
[1200,9600,-520,1700,1100,8],        # carve a north-facing saddle
[3600,8450,860,760,980,14],          # isolated NNE summit
[5000,8950,-320,1100,1200,20],       # separation between isolated summit and NE massif
[6900,7200,520,950,1050,30],         # extra NE layer for depth
[-92,96,22,55,80,-38],
[3650,8200,570,430,650,15],        # sharpen the NNE summit
[4680,8600,-650,650,1150,25],      # saddle east of NNE peak
[3000,3500,410,1000,800,35],      # low foreground ridge in NE
],float)
# River knots downstream to upstream: x,y,water elevation, full channel width, center depth, valley half-width.
RIVER=np.array([[-160,-170,0,32,2.2,38],[-110,-133,0.65,22,1.8,30],[-82,-106,1.65,16,1.5,25],[-65,-77,2.6,13,1.3,23],[-40,-55,3.5,12,1.35,22],[-18,-39,4.2,16,1.6,22],[0,-33,4.5,18,1.7,22],[14,-38,4.75,10,0.55,19],[28,-53,5.2,7,0.65,19],[54,-66,6.1,8,0.8,24],[85,-112,7.7,10,1.,30],[145,-145,10.5,10,1.1,38],[245,-250,17,11,1.2,48],[420,-370,27,12,1.2,65],[720,-420,45,10,1.1,90],[1200,-610,75,8,.9,110],[1800,-850,117,6,.65,140],[2700,-1100,185,5,.5,145],[3800,-1550,300,4,.45,150],[5000,-2200,470,3,.4,150]],float)
# Parametrize plan by cumulative chord length, smooth centerline; monotone water levels.
S=np.r_[0,np.cumsum(np.linalg.norm(np.diff(RIVER[:,:2],axis=0),axis=1))]
csx=CubicSpline(S,RIVER[:,0]); csy=CubicSpline(S,RIVER[:,1]); attrs=PchipInterpolator(S,RIVER[:,2:],axis=0)
ss=np.unique(np.r_[np.arange(0,min(500,S[-1]),.35),np.arange(500,S[-1],2),S])
river_points=np.c_[csx(ss),csy(ss)]; tree=cKDTree(river_points)

def gauss(x,y,params):
    cx,cy,a,sx,sy,ang=params; t=np.deg2rad(ang); dx=x-cx;dy=y-cy
    u=dx*np.cos(t)+dy*np.sin(t);v=-dx*np.sin(t)+dy*np.cos(t)
    return a*np.exp(-.5*((u/sx)**2+(v/sy)**2))

def base_raw(x,y):
    d=x-coast(y); r=np.hypot(x,y)
    # coastal platform, mild inland rise, south-facing slope near the observer
    p=(1-np.exp(-np.maximum(d,0)/34.))*(13+0.010*np.maximum(x,0)+.002*np.maximum(y,0))
    p-=.21*np.maximum(-y,0)*np.exp(-(r/105)**2)
    h=p.copy() if isinstance(p,np.ndarray) else p
    for q in HILLS: h=h+gauss(x,y,q)
    # ridge texture, small amplitude and smoothly attenuated near lowland
    h+= np.minimum(32,np.maximum(h-80,0)*.035)*(np.sin(x/370+y/540)+.5*np.sin(x/180-y/270))
    # Eroded ribs on the alpine mass, tapering to zero on foothills.
    ridge=np.clip((h-650)/1250,0,1)
    u=(x-.40*y)/510; v=(y+.24*x)/670
    ribs=(1-np.abs(np.sin(u+.48*np.sin(v))))**1.8
    h+=ridge*(165*(ribs-.40)+40*np.sin(v+u*.48))
    # Compact alpine spurs: pointed profiles with angular, radially branching ribs.
    # Peaks are additions to the existing mountain mass, not screen-space shapes.
    for cx,cy,height,rx,ry in [(3650,8200,310,1050,1500),(6250,7500,330,1000,1350),(7770,9150,280,1350,1700),(3300,3900,240,1550,1300)]:
        u=(x-cx)/rx; v=(y-cy)/ry; rr=np.hypot(u,v); ang=np.arctan2(v,u)
        ridge_r=rr*(1+.15*np.sin(5*ang+.7)+.08*np.sin(9*ang-1.2))
        h+=height*np.maximum(0,1-ridge_r)**1.22
    return h

# Radial control elevations, pre-channel carving, at 16 compass bearings.
# Values chosen to meet sightline constraints. Smooth radial/azimuth interpolation.
RADII=np.array([0,5,10,20,40,60,100,150,250,400,700,1000,2000,3500.])
PROFILES=np.array([
[12,12,12.2,12.5,13,14,17,21,28,39,54,70,105,140], # N
[12,12,12.1,12.5,14,16,20,25,35,53,85,115,190,230],
[12,12,12.2,12.6,14,16,21,29,40,65,100,145,220,275],
[12,12.1,12.4,13,16,20,29,39,57,82,125,170,200,180],
[12,12.1,12.4,13.4,16,20,28,42,73,98,145,165,155,130],
[12,12.0,12.0,12.5,15,19,27,34,50,65,90,115,160,180],
[12,10.7,9.5,7.5,7,8,10,13,19,29,50,70,125,210],
[12,10.5,9.0,6.4,6.2,7,12,15,24,34,45,55,90,160],
[12,10.5,9.0,6.4,6,8,13,18,23,27,29,30,36,45],
[12,10.3,8.8,6.2,6,7,10,12,13,15,17,20,25,30],
[12,10.1,8.4,5.9,5.2,5.0,4.5,3.8,2,2,2,2,2,2],
[12,10.4,8.7,6.2,3.8,2,1,1,1,1,1,1,1,1],
[12,10.5,8.7,6.1,2.9,1,0,0,0,0,0,0,0,0],
[12,10.8,9.4,7.5,5,5,8,15,35,52,35,20,10,10],
[12,11.5,11.2,11.5,15,23,39,46,30,29,25,20,16,12],
[12,12,12.1,12.5,15,18,24,35,29,26,30,35,40,50],
],float)
# PCHIP radial interpolation per bearing; smoothstep azimuth blending avoids abrupt sector seams.
profile=PchipInterpolator(RADII,PROFILES,axis=1)
def controlled_base(x,y):
    r=np.hypot(x,y);b=np.mod(np.degrees(np.arctan2(x,y)),360)/22.5
    j=np.floor(b).astype(int)%16;k=(j+1)%16;t=b-np.floor(b);t=t*t*(3-2*t)
    vals=profile(np.minimum(r,3500)); shape=r.shape
    # gather adjacent profiles without creating large extra arrays
    vals=vals.reshape(16,-1);idx=np.arange(r.size)
    near=((1-t.ravel())*vals[j.ravel(),idx]+t.ravel()*vals[k.ravel(),idx]).reshape(shape)
    a=np.clip((r-1800)/1700,0,1);a=a*a*(3-2*a)
    return near*(1-a)+base_raw(x,y)*a

def river_info(x,y):
    x,y=np.broadcast_arrays(np.asarray(x,float),np.asarray(y,float)); shape=x.shape
    dist,idx=tree.query(np.c_[x.ravel(),y.ravel()]); a=attrs(ss[idx]);
    return dist.reshape(shape),*(a[:,i].reshape(shape) for i in range(4))

def terrain(x,y):
    """Ground elevation including underwater bed. Scalar or broadcast numpy arrays."""
    x,y=np.broadcast_arrays(np.asarray(x,float),np.asarray(y,float)); d=x-coast(y);r=np.hypot(x,y)
    z=controlled_base(x,y)
    # A diagonal grassy shoulder, a second rounded crest, and small riverbank landforms.
    for q in [(79,16,7.0,36,19,-35),(122,-38,-4.0,35,20,15),(335,35,9,80,58,-18),(15,-75,3.0,19,13,-25),(-19,-77,2.0,14,18,20),(10,-91,4.5,27,13,-20),(-45,-105,3.0,20,17,25)]:
        z+=gauss(x,y,q)*(1-np.exp(-(r/17)**2))
    # Irregular bedrock ribs, restricted to the outer headland.
    cliff=np.clip((y-65)/50,0,1)*np.clip((380-y)/70,0,1)*np.exp(-((d-16)/22)**2)
    z+=cliff*(5.2*np.sin(y/7.2+d/8)+3.3*np.sin(y/3.5-d/5)+2.2*np.sin(y/17-d/7))
    # Fade all relief at the actual coast, including headland flanks.
    fade=np.clip(d/(24-10*cliff),0,1); fade=fade*fade*(3-2*fade);z=np.maximum(z,0)*fade
    dist,w,full,depth,valley=river_info(x,y); half=full/2
    # Retaining natural valley shoulders; broaden uplift where baseline is below water.
    taper=np.clip((2.5*valley-dist)/(1.5*valley),0,1);taper=taper*taper*(3-2*taper)
    z=z+np.maximum(w+.75-z,0)*taper*fade
    # Parabolic wetted cross-section, bank starts at water surface.
    bed=w-depth*np.maximum(0,1-(dist/half)**2)
    # smoothly connect low river bank to higher surrounding terrain
    q=np.clip((dist-half)/np.maximum(valley-half,1),0,1);q=q*q*(3-2*q)
    bank=w+np.maximum(z-w,0)*q
    # upstream natural valley may require fill at high altitude; coast is handled separately.
    z=np.where(dist<=half,bed,np.where(dist<valley,bank,z))
    z=np.where(d<=0,-np.minimum(1200,(-d)*.075),z)
    return z

def surface(x,y):
    """Visible land or water surface elevation."""
    x,y=np.broadcast_arrays(np.asarray(x,float),np.asarray(y,float)); z=terrain(x,y); d=x-coast(y)
    dist,w,full,dep,val=river_info(x,y)
    return np.where(d<=0,0,np.where(dist<=full/2,np.maximum(z,w),z))

def polar(b,r):
    a=np.deg2rad(b);return r*np.sin(a),r*np.cos(a)

# Explicit foreground objects: name, bearing, radial distance, height, crown/rock width, crown-base height.
OBJECTS=[
('grove near trunk',340,7.5,13,3.1,4.1),
('grove tree',351,10,15,3.4,4.5),
('grove tree',334,13,12,3.1,3.8),
('grove tree',343,18,17,4.3,5.0),
('grove tree',330,23,15,3.6,4.0),
('north frame left',348,15,14,3.2,4.4),
('north frame right',9,17,12,2.5,4.5),
('boulder A',65,12,1.6,2.1,0),('boulder B',71,15.5,1.25,1.8,0),('boulder C',62,17,0.9,1.4,0),
('riverside tree',205,19,7.5,5.2,2.2),
('hillside tree',112,75,10,6,2.5),('hillside tree',117,104,12,7,3.0),('hillside tree',123,145,11,6,3),
('coastal tree',310,95,6.5,4.5,1.7),
('stream rock A',157,38.5,.95,1.2,0),('stream rock B',162,41,1.05,1.6,0),('stream rock C',153,42,.75,1.1,0),
('bank rock A',174,17.0,.37,.65,0),('bank rock B',182,18.4,.26,.48,0),
('bank rock C',171,19.5,.19,.38,0),('bank rock D',190,15,.25,.44,0),
('meadow rock A',96,4.8,.13,.23,0),('meadow rock B',102,5.6,.09,.17,0),
('woodland rock A',345,5.6,.26,.53,0),('woodland rock B',333,10.3,.35,.68,0),
('shore rock A',280,39,.42,.92,0),('shore rock B',282,41,.23,.56,0),
('far bank tree A',169,86,6.8,4.1,1.6),('far bank tree B',177,105,8.1,4.8,2.0),
('far bank rock A',170,60,1.0,2.3,0),('far bank rock B',184,61,.65,1.6,0),
('far bank rock C',188,65,.72,1.4,0),('far bank rock D',165,63,.5,1.1,0)
]

# Broken exposed bedrock along the outer headland, with dimensions in metres.
for i,(yy,offset,hh,ww) in enumerate([(121,7,5,9),(134,11,7,12),(151,8,5.5,9),(166,14,9,14),(181,12,7,11),(204,10,5,8),(230,13,6,12),(255,9,5,9)]):
    xx=float(coast(yy))+offset
    OBJECTS.append((f'headland rock {i+1}',float(np.degrees(np.arctan2(xx,yy))%360),float(np.hypot(xx,yy)),hh,ww,0))
# Optional woodland patches: x,y, ellipse radii, approximate mean spacing, tree height range.
# No patch intersects the center, open west, east hill or the south river sightline.
WOODLAND_PATCHES=[(-8,34,11,18,5.6,9,18),(-75,115,32,28,10,6,12),(-240,155,65,23,18,4,9),(180,-78,35,22,20,7,13),(360,-240,50,28,18,8,15),(300,300,90,50,18,9,18),(1000,1100,350,250,24,10,21),(3700,6900,550,850,35,9,19),(5600,7300,550,600,40,9,19)]

def generated_trees(seed=430):
    """Fixed patch-scatter tree records (x,y,z,height,crown width). No LOD/geometry implied."""
    rng=np.random.default_rng(seed);result=[]
    for cx,cy,rx,ry,spacing,h0,h1 in WOODLAND_PATCHES:
        xx,yy=np.meshgrid(np.arange(cx-rx,cx+rx,spacing),np.arange(cy-ry,cy+ry,spacing));xx=xx.ravel()+rng.uniform(-spacing*.4,spacing*.4,xx.size);yy=yy.ravel()+rng.uniform(-spacing*.4,spacing*.4,yy.size)
        z=terrain(xx,yy);d,w,fw,dep,v=river_info(xx,yy);b=np.mod(np.degrees(np.arctan2(xx,yy)),360);r=np.hypot(xx,yy)
        ok=(((xx-cx)/rx)**2+((yy-cy)/ry)**2<1)&(xx-coast(yy)>7)&(d>fw/2+4)&(r>19)&(~((b<10)|(b>350)))&(~(((b>300)&(b<325)&(r<95))))&(~(((b>262)&(b<286)&(r<80))))
        for x,y,zz in zip(xx[ok],yy[ok],z[ok]):
            h=rng.uniform(h0,h1);result.append((float(x),float(y),float(zz),float(h),float(h*rng.uniform(.28,.48))))
    arr=np.array(result)
    x,y,z,h,w=arr.T; r=np.hypot(x,y); b=np.degrees(np.arctan2(x,y))%360
    delta=np.abs((b-315+180)%360-180); half=np.degrees(np.arctan2(w/2,r))
    keep=~((r<65)&(delta<13+half)) & (z<1400)
    return arr[keep]


def generated_grass(seed=712):
    rng=np.random.default_rng(seed); parts=[]
    for lim,spacing,inner in [(19,.36,0),(38,.85,18)]:
        x,y=np.meshgrid(np.arange(-lim,lim,spacing),np.arange(-lim,lim,spacing)); x=x.ravel()+rng.uniform(-spacing*.43,spacing*.43,x.size); y=y.ravel()+rng.uniform(-spacing*.43,spacing*.43,y.size)
        r=np.hypot(x,y); z=terrain(x,y); dis,wl,fw,dep,val=river_info(x,y)
        density=.84+.13*np.sin(x*.31+y*.24)*np.cos(y*.19-x*.12)
        ok=(r>max(inner,.65))&(r<lim)&(dis>fw/2+.65)&(x>coast(y)+2)&(rng.random(len(r))<density)
        h=rng.uniform(.10,.36,len(r)); w=rng.uniform(.13,.29,len(r)); parts.append(np.c_[x[ok],y[ok],z[ok],h[ok],w[ok]])
    return np.concatenate(parts)

def ray(b,dist):
    x,y=polar(b,np.asarray(dist));z=surface(x,y);return z,np.degrees(np.arctan2(z-EYE-np.asarray(dist)**2/(2*6371000.),dist))

def target(b,r):
    z,a=ray(b,np.array([r])); ds=np.unique(np.r_[np.geomspace(.15,r*.999,1000),np.arange(.5,min(r,100),.5)])
    ds=ds[ds<r]; zz,aa=ray(b,ds);i=np.argmax(aa);return float(z[0]),float(a[0]),float(aa[i]),float(ds[i]),bool(a[0]>=aa[i]-.03)

if __name__=='__main__':
    print('Center ground',terrain(0,0))
    for b,r in [(0,10000),(22.5,9900),(45,10000),(67.5,7),(90,100),(90,610),(112.5,75),(135,200),(157.5,40),(180,33),(202.5,19),(225,220),(247.5,100),(270,55),(270,3000),(292.5,290),(315,125),(337.5,5)]:
        print(b,r,tuple(round(t,3) if not isinstance(t,bool) else t for t in target(b,r)))
