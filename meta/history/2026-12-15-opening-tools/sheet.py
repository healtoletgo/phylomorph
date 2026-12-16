import sys
from PIL import Image
import os; S=os.environ['FILMS']+'/'  # where film.mjs wrote
im=Image.new('RGB',(2000,1260))
for r,p in enumerate(sys.argv[1:]):
    for k in range(6): im.paste(Image.open(f'{S}{p}{k}.jpg').convert('RGB').resize((500,311)),(500*(k%4),315*(k//4)+630*r))
im.save(S+'film.png')
