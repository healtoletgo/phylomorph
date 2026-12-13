from pathlib import Path
import pandas as pd
from PIL import Image,ImageDraw,ImageFont
import render_phylomorph_v8 as r
p=Path(__file__).resolve().parent
rows=[('E detail','Grass and small stones',96,-35,58),('NNW detail','Woodland floor',339,-35,64),('SSE detail','Stream rocks and water',159.8,-15,18),('WNW detail','Headland rock face',292.5,0,19)]
paths=[]
for i,(direction,scene,pan,tilt,fov) in enumerate(rows,16):
 row=pd.Series(dict(direction=direction.replace(' ','_'),scene=scene,pan_deg=pan,tilt_deg=tilt,horizontal_fov_deg=fov),name=i)
 paths.append(r.render(row))
font=ImageFont.truetype(r.FONT,18);bold=ImageFont.truetype(r.BOLD,23);title=ImageFont.truetype(r.BOLD,30)
w,h=640,360;pad=14; label=58; top=65
sheet=Image.new('RGB',(2*w+3*pad,top+2*(h+label)+3*pad),'#f2f0e9');d=ImageDraw.Draw(sheet);d.text((pad,13),'PHYLOMORPH  /  V8 DETAIL STUDIES',font=title,fill='#243a32')
for j,(path,(direction,scene,pan,tilt,fov)) in enumerate(zip(paths,rows)):
 x=pad+(j%2)*(w+pad);y=top+pad+(j//2)*(h+label+pad);sheet.paste(Image.open(path).resize((w,h),Image.Resampling.LANCZOS),(x,y));d.text((x,y+h+4),scene,font=bold,fill='#243a32');d.text((x,y+h+31),f'Pan {pan:g}°   Tilt {tilt:+g}°   HFOV {fov:g}°',font=font,fill='#54645c')
sheet.save(p/'phylomorph_detail_views_v8.png')
pd.DataFrame(rows,columns=['direction','scene','pan_deg','tilt_deg','horizontal_fov_deg']).to_csv(p/'phylomorph_detail_presets_v8.csv',index=False)
