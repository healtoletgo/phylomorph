from pathlib import Path
import numpy as np,pandas as pd
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.colors import LinearSegmentedColormap
from matplotlib.collections import EllipseCollection
from matplotlib.patches import Circle
import phylomorph_terrain_v8 as m
P=Path(__file__).resolve().parent
ob=pd.read_csv(P/'phylomorph_objects_v8.csv'); ob=ob[~ob['name'].str.startswith('grass')].reset_index(drop=True); rock=ob['name'].str.contains('rock|boulder').to_numpy()
# Terrain palette uses elevation normalized per panel, but always keeps dry lowlands green.
cmap=LinearSegmentedColormap.from_list('land',['#c5d3a0','#a9bf85','#8da671','#a2a18a','#bdb6a4','#e5ded1','#faf8f1'])
def panel(ax,r,step,next_r,subtitle):
 a=np.linspace(-r,r,round(2*r/step)+1); X,Y=np.meshgrid(a,a); z=m.terrain(X,Y); d,wl,fw,_,_=m.river_info(X,Y); ocean=X<=m.coast(Y); river=(d<=fw/2)&~ocean; inside=X*X+Y*Y<=r*r
 gy,gx=np.gradient(z,a[1]-a[0]); norm=np.sqrt(1+gx*gx+gy*gy); shade=.80+.27*np.clip((.55*gx-.48*gy+.68)/norm,-1,1)
 maxz=np.percentile(z[inside&~ocean&~river],99.3); q=np.clip(z/max(maxz,1),0,1); rgb=cmap(q)[...,:3]*shade[...,None]
 rgb[ocean]=np.array([.39,.62,.72]); rgb[river]=np.array([.32,.59,.73]); rgba=np.dstack([np.clip(rgb,0,1),inside.astype(float)])
 ax.imshow(rgba,extent=(-r-step/2,r+step/2,-r-step/2,r+step/2),origin='lower',interpolation='bilinear')
 levels=np.arange(0,maxz, {50000:250,1000:20,100:5}[r])[1:]; ax.contour(X,Y,np.ma.masked_where(~inside|ocean|river,z),levels=levels,colors='#526147',linewidths=.38,alpha=.42)
 # Physical crown/rock widths at every scale. At 100 km, trees are naturally subpixel.
 for isrock,col in [(False,'#295d39'),(True,'#6e6a60')]:
  ok=(rock==isrock)&(np.hypot(ob.x_m,ob.y_m)<=r); o=ob.loc[ok];
  if len(o):
   ec=EllipseCollection(o.width_m,o.width_m*(.8 if isrock else 1),np.zeros(len(o)),units='xy',offsets=o[['x_m','y_m']].to_numpy(),offset_transform=ax.transData,facecolors=col,edgecolors='none',alpha=.92);ax.add_collection(ec)
 if next_r:ax.add_patch(Circle((0,0),next_r,fill=False,ec='#a47850',ls='--',lw=1.2))
 ax.plot(0,0,'+',color='#192b29',markersize=10,mew=1.5)
 ax.add_patch(Circle((0,0),r,fill=False,ec='#697a6d',lw=.7));ax.set_aspect('equal');ax.set_xlim(-r,r);ax.set_ylim(-r,r);ax.axis('off')
 ax.set_title(subtitle,loc='left',fontweight='bold',fontsize=13,color='#263d34',pad=15)
 size={50000:20000,1000:400,100:40}[r];x=-r*.91;y=-r*1.08
 ax.plot([x,x+size],[y,y],color='#263d34',lw=2,clip_on=False);ax.plot([x,x],[y-r*.022,y+r*.022],color='#263d34',lw=1,clip_on=False);ax.plot([x+size,x+size],[y-r*.022,y+r*.022],color='#263d34',lw=1,clip_on=False)
 ax.text(x+size/2,y-r*.05,f'{size/1000:g} km' if size>=1000 else f'{size:g} m',ha='center',va='top',fontsize=10,color='#263d34',clip_on=False)
 ax.text(r*.92,-r*1.08,'N ↑',ha='right',va='center',fontsize=10,color='#263d34')
fig,axs=plt.subplots(1,3,figsize=(15,6),facecolor='#f4f2ea');fig.subplots_adjust(left=.025,right=.98,bottom=.17,top=.79,wspace=.085)
for ax,args in zip(axs,[(50000,200,1000,'01  /  World · 100 km'),(1000,4,100,'02  /  Coast · 2 km'),(100,.4,None,'03  /  Foreground · 200 m')]):panel(ax,*args)
fig.text(.026,.93,'PHYLOMORPH  /  COASTAL WORLD V8',fontsize=23,weight='bold',color='#263d34');fig.text(.026,.87,'One fixed eye • three nested linear scales • north up',fontsize=12,color='#596a5e');fig.text(.026,.035,'+ Fixed eye     Dark green: tree crowns     Grey: rocks     Blue: water     Dashed circle: next map extent',fontsize=10,color='#596a5e')
fig.savefig(P/'phylomorph_three_linear_maps_v8.png',dpi=190,facecolor=fig.get_facecolor());plt.close(fig)
