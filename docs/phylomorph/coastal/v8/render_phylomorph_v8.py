"""Fixed eye renderer. Uses exported nested height grids, all CSV objects, true pinhole camera, depth-tested symbolic meshes."""
from pathlib import Path
import numpy as np, pandas as pd
from scipy.ndimage import map_coordinates
from PIL import Image,ImageDraw,ImageFont
from numba import njit
import phylomorph_terrain_v8 as pt
P=Path(__file__).resolve().parent; OUT=P/'phylomorph_views_v8'; OUT.mkdir(exist_ok=True)
W,H=960,540; EYE=13.65; EARTH=6371000.
DATA=np.load(P/'phylomorph_terrain_samples_v8.npz'); OB=pd.read_csv(P/'phylomorph_objects_v8.csv'); V=pd.read_csv(P/'phylomorph_camera_views_v8.csv')
# Nested grid interpolation, finer level wins; avoid NaN at clipped grid rims.
GRIDS=[]
for key in ['near','local','regional','world']:
 a=DATA[key+'_axis_m']; step=float(a[1]-a[0]); ground=DATA[key+'_ground_m']; surf=DATA[key+'_surface_m']; water=DATA[key+'_water_mask'].astype(np.float32)
 gy,gx=np.gradient(ground,step); GRIDS.append((float(a[-1]),step,ground,surf,water,gx,gy))
D=np.unique(np.r_[np.arange(.1,20,.15),np.arange(20,100,.35),np.arange(100,300,1.),np.arange(300,800,3.),np.geomspace(800,49900,650)]).astype(np.float64)
# Exact near-coast and river mask from model, plus exact water surface (grid interpolation only for dry terrain).
def sample(x,y):
 r=np.hypot(x,y); g=np.zeros(x.shape); s=g.copy(); gx=g.copy(); gy=g.copy(); water=g.copy(); done=np.zeros(x.shape,bool)
 for rad,step,gg,ss,ww,xx,yy in GRIDS:
  ok=(r<rad-2*step)&(~done)
  if not ok.any():continue
  c=np.array([(y[ok]+rad)/step,(x[ok]+rad)/step]);
  for target,src in [(g,gg),(s,ss),(water,ww),(gx,xx),(gy,yy)]:target[ok]=map_coordinates(src,c,order=1,prefilter=False,mode='nearest')
  done[ok]=True
 coast=x-pt.coast(y); ocean=coast<=0
 # For the near region, use exact river mask and water level; far narrow rivers are below terrain-grid resolution.
 loc=(r<1500)&(~ocean)&(y<0)&(x>-210); riv=np.zeros(x.shape,bool); lev=np.zeros(x.shape)
 if loc.any():
  dis,wl,fw,dep,val=pt.river_info(x[loc],y[loc]); riv[loc]=dis<=fw/2;lev[loc]=wl
 s[ocean]=0;s[riv]=lev[riv]; s=np.where(np.isfinite(s),s,0)
 # remove interpolated water classification when exact data is available
 iswater=ocean|riv|((r>=1500)&(water>.5));
 gx=np.nan_to_num(gx);gy=np.nan_to_num(gy);sl=np.hypot(gx,gy)
 shade=.50+.66*np.clip((.50*gx-.40*gy+.77)/np.sqrt(1+sl*sl),0,1)
 col=np.empty(x.shape+(3,),float); col[:]=[119,156,84]
 dirt=np.clip((sl-.32)/.9,0,1);col=col*(1-dirt[...,None])+np.array([141,126,99])*dirt[...,None]
 alpine=np.clip((s-450)/700,0,1);col=col*(1-alpine[...,None])+np.array([118,122,113])*alpine[...,None]
 snow=np.clip((s-1620-260*np.clip(sl,0,1)-100*np.sin(x/400+y/580))/420,0,1);col=col*(1-snow[...,None])+np.array([238,243,246])*snow[...,None]
 # Exposed shore material and a narrow gravel transition near the stream.
 shore=np.clip(1-coast/3,0,1)*(~ocean); bank=np.zeros(x.shape)
 if loc.any(): bank[loc]=np.clip(1-(dis-fw/2)/1.6,0,1)*(~riv[loc])
 edge=np.maximum(shore,bank)*.78; col=col*(1-edge[...,None])+np.array([155,146,116])*edge[...,None]
 col*=shade[...,None]; tex=1+.035*np.sin(x*.12+y*.17)*np.cos(y*.21-x*.08)+.006*np.cos(x*2.1-y*1.3)*np.exp(-r/40);col*=tex[...,None]
 wave=.97+.025*np.sin(x*.065+y*.09)+.013*np.sin(x*.22-y*.12)
 col[iswater]=np.array([68,133,164])*wave[iswater,None];col[ocean]=np.array([56,117,156])*wave[ocean,None]
 haze=1-np.exp(-r/21000);col=col*(1-haze[...,None])+np.array([216,232,242])*haze[...,None]
 return s,np.clip(col,0,255).astype(np.uint8)

@njit(cache=True)
def paint_terrain(bear,angle,forward,ba,dist,maxang,ang,colors,sky):
 h,w=bear.shape; im=sky.copy(); depth=np.full((h,w),1e10,np.float32)
 for j in range(h):
  for i in range(w):
   c=int(np.round((bear[j,i]-ba[0])/(ba[1]-ba[0])));c=max(0,min(c,len(ba)-1)); a=angle[j,i]
   k=np.searchsorted(maxang[c],a)
   if k<len(dist):
    r=dist[k]
    if k>0 and ang[c,k]>ang[c,k-1]:
     q=(a-ang[c,k-1])/(ang[c,k]-ang[c,k-1]); q=max(0.,min(1.,q));r=dist[k-1]+q*(dist[k]-dist[k-1])
    depth[j,i]=r*forward[j,i]
    if k>0 and ang[c,k]>ang[c,k-1] and np.max(np.abs(colors[c,k].astype(np.int16)-colors[c,k-1].astype(np.int16)))<28:
     for m in range(3):im[j,i,m]=int(colors[c,k-1,m]*(1-q)+colors[c,k,m]*q)
    else:im[j,i]=colors[c,k]
 return im,depth

@njit(cache=True)
def triangle(im,depth,p,q,r,col):
 h,w=depth.shape
 if min(p[2],q[2],r[2])<=.05:return
 xmin=max(0,int(np.floor(min(p[0],q[0],r[0]))));xmax=min(w-1,int(np.ceil(max(p[0],q[0],r[0]))));ymin=max(0,int(np.floor(min(p[1],q[1],r[1]))));ymax=min(h-1,int(np.ceil(max(p[1],q[1],r[1]))))
 den=(q[1]-r[1])*(p[0]-r[0])+(r[0]-q[0])*(p[1]-r[1])
 if abs(den)<1e-9:return
 for y in range(ymin,ymax+1):
  for x in range(xmin,xmax+1):
   a=((q[1]-r[1])*(x+.5-r[0])+(r[0]-q[0])*(y+.5-r[1]))/den
   b=((r[1]-p[1])*(x+.5-r[0])+(p[0]-r[0])*(y+.5-r[1]))/den;c=1-a-b
   if min(a,b,c)>=-1e-8:
    z=1/(a/p[2]+b/q[2]+c/r[2]);
    if z<depth[y,x]:depth[y,x]=z;im[y,x]=col

# Meshes in normalized coordinates (x,y in units of full width, z in units of total height).
def ringmesh(rings,n=10,phase=0.):
 v=[];f=[]
 for z,r in rings:
  for j in range(n):
   a=2*np.pi*j/n+phase;v.append([r*np.cos(a),r*np.sin(a),z])
 for i in range(len(rings)-1):
  for j in range(n):
   a=i*n+j;b=i*n+(j+1)%n;c=b+n;d=a+n;f.extend([(a,b,c),(a,c,d)])
 return np.array(v),np.array(f)
def ellipsoid(lo,hi,rx=.5,ry=.5,off=(0,0),n=12):
 t=np.linspace(-np.pi/2,np.pi/2,9);v,f=ringmesh([((lo+hi)/2+(hi-lo)/2*np.sin(a),np.cos(a)) for a in t],n);v[:,0]=v[:,0]*rx+off[0];v[:,1]=v[:,1]*ry+off[1];return v,f

def tree_parts(cb,deciduous):
 trunk=ringmesh([(0,.07),(cb,.045),(min(.94,cb+.20),.018)],9)
 out=[(*trunk,np.array([116,80,49]))]
 if deciduous:
  out.append((*ellipsoid(cb,1,.5,.45),np.array([49,103,49])))
  # small crown lobes contained within the specified width/height
  for off,rx,lo,hi in [((-.23,.02),.24,cb+.04*(1-cb),cb+.76*(1-cb)),((.23,-.06),.24,cb+.12*(1-cb),cb+.81*(1-cb))]:out.append((*ellipsoid(lo,hi,rx,.28,off),np.array([62,119,54])))
 else:
  for i,(lo,hi,rad) in enumerate([(0,.61,.5),(.20,.82,.39),(.45,1,.28)]):
   lo=cb+(1-cb)*lo;hi=cb+(1-cb)*hi
   out.append((*ringmesh([(lo,rad*.83),(lo+.09*(hi-lo),rad),(hi,0)],11,i*.22),np.array([44+7*i,96+8*i,47+5*i])))
 return out

def rock_parts():
 v,f=ringmesh([(0,.42),(.23,.5),(.72,.38),(1,.10)],7,.3);v[7:14,2]+=[0,.06,-.04,.08,-.03,0,.04];return [(v,f,np.array([143,136,124]))]
ROCK=rock_parts()
def grass_parts():
 v=[]; faces=[]
 for j in range(7):
  a=j*2.399963; u=np.array([np.cos(a),np.sin(a)]); n=np.array([-u[1],u[0]]); b=.09*u; mid=.28*u; tip=.48*u; i=len(v)
  v.extend([[*(b-.05*n),0],[*(b+.05*n),0],[*(mid+.035*n),.49],[*(mid-.035*n),.49],[*tip,.70+.30*(j%3)/2]])
  faces.extend([(i,i+1,i+2),(i,i+2,i+3),(i+2,i+4,i+3)])
 return [(np.array(v),np.array(faces),np.array([102,139,65]))]
GRASS=grass_parts()

@njit(cache=True)
def meshdraw(im,depth,pp,faces,colors):
 for i in range(len(faces)):
  a,b,c=faces[i]; triangle(im,depth,pp[a],pp[b],pp[c],colors[i])

def objects(im,depth,pan,tilt,focal,right,up,front):
 counts={'tree':0,'rock':0,'grass':0}; az=OB[['x_m','y_m','ground_z_m']].to_numpy();r=np.hypot(az[:,0],az[:,1]);
 hh=OB.height_m.to_numpy(); ww=OB.width_m.to_numpy(); centers=az.copy();centers[:,2]+=hh/2-EYE-r*r/(2*EARTH);bounds=np.hypot(hh/2,ww/2);czs=centers@front;cxs=centers@right;cys=centers@up
 candidates=np.flatnonzero((czs+bounds>0)&(np.abs(cxs)<=np.maximum(0,czs)*W/(2*focal)+2*bounds)&(np.abs(cys)<=np.maximum(0,czs)*H/(2*focal)+2*bounds)&(focal*np.maximum(hh,ww)/np.maximum(r,1)>=.28))
 for idx in candidates:
  rec=OB.iloc[idx]
  x,y,z=az[idx];d=r[idx];ht=rec.height_m;wd=rec.width_m; name=rec['name']; isrock=('rock' in name or 'boulder' in name); isgrass=name.startswith('grass')
  # Conservative bounding sphere culling, without changing visible object's size.
  center=np.array([x,y,z-EYE+ht/2-d*d/(2*EARTH)]);bound=np.hypot(ht/2,wd/2);cz=center@front;cx=center@right;cy=center@up
  if cz+bound<=0 or abs(cx)>max(0,cz)*W/(2*focal)+bound*2 or abs(cy)>max(0,cz)*H/(2*focal)+bound*2:continue
  if focal*max(ht,wd)/max(d,1)<(1.15 if not isrock and not isgrass else .40):continue
  cb=rec.crown_base_above_ground_m/ht
  if isgrass:parts=GRASS
  elif isrock:parts=ROCK
  elif focal*ht/max(d,1)<9:parts=[(*ringmesh([(0,.06),(cb,.04)],4),np.array([116,80,49])),(*ringmesh([(cb,.5),(1,0)],5),np.array([53,107,50]))]
  else:parts=tree_parts(cb,'riverside' in name or 'hillside' in name or 'coastal' in name or 'far bank tree' in name)
  # local symbol rotation stable for each record
  a=(x*13.17+y*31.73)%6.283185; rot=np.array([[np.cos(a),-np.sin(a)],[np.sin(a),np.cos(a)]])
  for verts,faces,base in parts:
   vv=verts.copy();vv[:,:2]=vv[:,:2]@rot*wd;vv[:,2]*=ht;vv+=np.array([x,y,z-EYE-d*d/(2*EARTH)])
   zz=vv@front; pp=np.c_[W/2+focal*(vv@right)/np.maximum(zz,.05),H/2-focal*(vv@up)/np.maximum(zz,.05),zz]
   aa=vv[faces[:,0]];bb=vv[faces[:,1]];cc=vv[faces[:,2]];normals=np.cross(bb-aa,cc-aa);normals/=np.maximum(1e-10,np.linalg.norm(normals,axis=1))[:,None]
   sh=.68+.44*np.maximum(0,normals@np.array([-.48,.40,.78]));fog=1-np.exp(-d/21000);color=np.clip(base[None,:]*sh[:,None]*(1-fog)+np.array([216,232,242])*fog,0,255).astype(np.uint8)
   meshdraw(im,depth,pp,faces,color)
  counts['grass' if isgrass else 'rock' if isrock else 'tree']+=1
 return counts

FONT='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'; BOLD='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
def render(row):
 pan,tilt,hf=np.deg2rad([row.pan_deg,row.tilt_deg,row.horizontal_fov_deg]);f=W/(2*np.tan(hf/2));right=np.array([np.cos(pan),-np.sin(pan),0]);front=np.array([np.sin(pan)*np.cos(tilt),np.cos(pan)*np.cos(tilt),np.sin(tilt)]);up=np.cross(right,front)
 # correct sign: right cross forward points up
 xx,yy=np.meshgrid((np.arange(W)+.5-W/2)/f,(H/2-np.arange(H)-.5)/f); rays=front+xx[...,None]*right+yy[...,None]*up;rh=np.hypot(rays[...,0],rays[...,1]);bear=np.arctan2(rays[...,0],rays[...,1]);bear=pan+(bear-pan+np.pi)%(2*np.pi)-np.pi;angle=np.arctan2(rays[...,2],rh)
 ba=np.linspace(bear.min()-.0001,bear.max()+.0001,max(W+1, int(np.rad2deg(bear.max()-bear.min())*20)))
 x=np.sin(ba[:,None])*D;y=np.cos(ba[:,None])*D;s,colors=sample(x,y);ang=np.arctan2(s-EYE-D*D/(2*EARTH),D);ma=np.maximum.accumulate(ang,axis=1)
 t=np.clip(angle/.5,0,1);sky=(np.array([226,239,249])*(1-t[...,None])+np.array([145,188,229])*t[...,None]).astype(np.uint8)
 im,depth=paint_terrain(bear,angle,1/rh,ba,D,ma,ang,colors,sky)
 # Directional water microstructure at the actual intersection positions. Approximate sky Fresnel only.
 waterpix=(depth<1e9)&(im[...,2].astype(int)>im[...,1].astype(int)+12)&(im[...,1].astype(int)>im[...,0].astype(int)+25)
 if waterpix.any():
  wx=rays[...,0][waterpix]*depth[waterpix]; wy=rays[...,1][waterpix]*depth[waterpix]; rr=np.hypot(wx,wy)
  ocean=wx<=pt.coast(wy); amp=np.where(ocean,.065,.065); wave=amp*np.sin(wx*.37+wy*.25+.8*np.sin(wy*.085))+amp*.45*np.sin(wx*.82-wy*.63+.6*np.sin(wx*.12))
  # Near-stream rock wakes; aligned with local approximate downstream flow.
  for name,b,dist,ht,wd,cb in pt.OBJECTS:
   if not name.startswith('stream rock'):continue
   ox,oy=pt.polar(b,dist); dx=wx-ox;dy=wy-oy; along=-.85*dx+.53*dy; cross=.53*dx+.85*dy
   wave+=.17*np.sin(8*along-5*np.abs(cross))*np.exp(-np.maximum(along,0)/3.5-(cross/(.55+.24*np.maximum(along,0)))**2)*(along>0)
  fresnel=.025+.65*(1-np.clip(-np.sin(angle[waterpix])+wave*.025,0,1))**5
  base=np.where(ocean[:,None],np.array([46,105,137]),np.array([62,120,130])); skyc=np.array([185,214,232]); val=base*(1-fresnel[:,None])+skyc*fresnel[:,None]
  val*=1+wave[:,None]*np.exp(-rr[:,None]/np.where(ocean[:,None],150,230)); fog=1-np.exp(-rr/21000); val=val*(1-fog[:,None])+np.array([216,232,242])*fog[:,None]; im[waterpix]=np.clip(val,0,255).astype(np.uint8)
 terrain=im.copy();count=objects(im,depth,pan,tilt,f,right,up,front); changed=np.count_nonzero(np.any(terrain!=im,axis=2));
 path=OUT/f'{int(row.name)+1:02d}_{row.direction}.png';Image.fromarray(im).save(path); print(row.direction,count,'object pixels',changed,flush=True);return path

if __name__=='__main__':
 paths=[(OUT/f'{int(row.name)+1:02d}_{row.direction}.png') if (OUT/f'{int(row.name)+1:02d}_{row.direction}.png').exists() else render(row) for _,row in V.iterrows()]
 # roomy labels outside the frame, no obstruction of sky or objects
 tw,th=640,360; pad=14; label=59; sw=4*tw+5*pad; sh=4*(th+label)+5*pad+64
 sheet=Image.new('RGB',(sw,sh),'#f2f0e9');d=ImageDraw.Draw(sheet);font=ImageFont.truetype(FONT,19);bold=ImageFont.truetype(BOLD,23);title=ImageFont.truetype(BOLD,32)
 d.text((pad,13),'PHYLOMORPH  /  FIXED-EYE LANDSCAPE STUDIES',font=title,fill='#243a32');d.text((sw-585,21),'16 views • one position • true perspective',font=font,fill='#52665d')
 for i,p in enumerate(paths):
  x=pad+(i%4)*(tw+pad); y=64+pad+(i//4)*(th+label+pad);row=V.iloc[i];sheet.paste(Image.open(p).resize((tw,th),Image.Resampling.LANCZOS),(x,y));d.text((x,y+th+5),f'{row.direction}  |  {row.scene}',font=bold,fill='#243a32');d.text((x,y+th+32),f'Pan {row.pan_deg:g}°   Tilt {row.tilt_deg:+g}°   HFOV {row.horizontal_fov_deg:g}°',font=font,fill='#54645c')
 sheet.save(P/'phylomorph_views_with_trees_v8.png')
