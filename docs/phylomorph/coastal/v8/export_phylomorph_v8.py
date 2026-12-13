import numpy as np, csv
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from pathlib import Path
import phylomorph_terrain_v8 as m
p=Path(__file__).resolve().parent
presets=[
('N','Framed saddle',0,3,40,0,10969),('NNE','Single summit',26,14,24,24,9000),('NE','Layered mountains',42,7,32,43,10152),('ENE','Boulder and mountain',65,5,40,65,8563),('E','Rolling grass hills',90,9,30,90,246),('ESE','Wooded hillside',115,4,38,115,235),('SE','River valley',135,-2,50,135,205.06),('SSE','Rocky stream',159.8,-13,35,159.78,40.5),('S','Reflective bend',173,-5.5,46,180,33),('SSW','Solitary tree',205,-12,42,205,19),('SW','River mouth',226,-4,28,223.2643,233.452),('WSW','Sweeping coast',247.5,-6,48,247.5,100),('W','Open ocean',270,-5,34,270,3000),('WNW','Rocky headland',294,0,37,292.5,350),('NW','Coastal hill',313,10,32,313,98),('NNW','Woodland refuge',340,6,55,340,7.5)]
D=np.geomspace(.15,m.RADIUS,5000)
cam_csv=p/'phylomorph_camera_views_v8.csv'
with cam_csv.open('w',newline='') as f:
 wr=csv.writer(f);wr.writerow(['direction','scene','pan_deg','tilt_deg','horizontal_fov_deg','vertical_fov_deg_16_9','target_bearing_deg','target_distance_m','target_surface_elevation_m','target_elevation_angle_deg','terrain_horizon_deg_at_pan','terrain_horizon_distance_m','terrain_visibility_target_sample'])
 for name,scene,b,tilt,fov,tb,r in presets:
  if name in ('N','NNE','NE','ENE','E','ESE','WNW','NW'):
   zz0,aa0=m.ray(tb,D);r=float(D[aa0.argmax()]);
  z,a,block,br,ok=m.target(tb,r);zz,aa=m.ray(b,D);i=aa.argmax();vf=np.degrees(2*np.arctan(np.tan(np.radians(fov)/2)*9/16));wr.writerow([name,scene,b,tilt,fov,round(vf,3),tb,r,round(z,3),round(a,3),round(aa[i],3),round(D[i],3),ok])
obj_csv=p/'phylomorph_objects_v8.csv'
with obj_csv.open('w',newline='') as f:
 wr=csv.writer(f);wr.writerow(['name','x_m','y_m','ground_z_m','height_m','width_m','crown_base_above_ground_m']);
 for n,b,r,h,w,cb in m.OBJECTS:
  x,y=m.polar(b,r);z=float(m.terrain(x,y));wr.writerow([n,round(x,3),round(y,3),round(z,3),h,w,cb])
 for i,(x,y,z,h,w) in enumerate(m.generated_trees()):wr.writerow([f'patch tree {i+1}',round(x,3),round(y,3),round(z,3),round(h,3),round(w,3),round(h*.22,3)])
 for i,(x,y,z,h,w) in enumerate(m.generated_grass()):wr.writerow([f'grass tuft {i+1}',round(x,3),round(y,3),round(z,3),round(h,3),round(w,3),0])
arrays={};fig,axs=plt.subplots(2,2,figsize=(12,11),layout='constrained')
for ax,(name,r,step) in zip(axs.flat,[('near',100,.4),('local',800,4),('regional',16000,40),('world',50000,200)]):
 axis=np.arange(-r,r+step/2,step);x,y=np.meshgrid(axis,axis);z=m.terrain(x,y);s=m.surface(x,y);mask=x*x+y*y<=r*r;water=(x<=m.coast(y))|((s-z)>1e-6)
 arrays[name+'_axis_m']=axis.astype('float32');arrays[name+'_ground_m']=np.where(mask,z,np.nan).astype('float32');arrays[name+'_surface_m']=np.where(mask,s,np.nan).astype('float32');arrays[name+'_water_mask']=(water&mask).astype('uint8')
 land=np.ma.masked_where(~mask|water,z);cm=plt.get_cmap('terrain').copy();cm.set_bad((0,0,0,0));
 ax.imshow(np.ma.masked_where(~mask|~water,np.ones_like(z)),extent=[-r,r,-r,r],origin='lower',cmap=matplotlib.colors.ListedColormap(['#79a9bc']),vmin=0,vmax=1)
 ax.imshow(land,extent=[-r,r,-r,r],origin='lower',cmap=cm,vmin=0,vmax=max(20,np.nanpercentile(land.compressed(),97)))
 lev=np.unique(np.round(np.linspace(0,max(1,np.nanpercentile(land.compressed(),92)),9),0));
 if len(lev)>1: ax.contour(x,y,land,levels=lev[1:],colors='#584b3d',linewidths=.32,alpha=.5)
 for n,b,dist,h,w,cb in m.OBJECTS:
  ox,oy=m.polar(b,dist)
  if dist<=r:ax.plot(ox,oy,'.',ms=4,color='#254a2c' if 'rock' not in n and 'boulder' not in n else '#474747')
 trees=m.generated_trees();ok=np.hypot(trees[:,0],trees[:,1])<r;ax.scatter(trees[ok,0],trees[ok,1],s=1.4,c='#254a2c',alpha=.55)
 ax.plot(0,0,'+',ms=12,mew=2,c='black');ax.set_aspect('equal');ax.set_title(f'{name.capitalize()} • radius {r:g} m, grid {step:g} m');ax.set_xlabel('East (m)');ax.set_ylabel('North (m)');ax.set_xlim(-r,r);ax.set_ylim(-r,r)
fig.suptitle('Phylomorph v8: revised coastal terrain at four scales',fontsize=15)
fig.savefig(p/'phylomorph_computed_terrain_v8.png',dpi=150);plt.close(fig)
np.savez_compressed(p/'phylomorph_terrain_samples_v8.npz',**arrays)
print('v8 exports complete')
