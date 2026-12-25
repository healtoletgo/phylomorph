"""Clean plates from the two reference paintings: A (summer dawn) and C (winter dusk)."""
import numpy as np
from PIL import Image
from scipy import ndimage as nd
import os
os.chdir(os.path.dirname(os.path.abspath(__file__)))
R='references/'
A=np.asarray(Image.open(R+'01-summer-home.webp').convert('RGB')).astype(np.float32)/255
C=np.asarray(Image.open(R+'03-winter-vision.webp').convert('RGB')).astype(np.float32)/255
rng=np.random.default_rng(7)
def patch(img,box,src,feather=10):
    """cover box (x0,y0,x1,y1) with the same rows from src x, matched in mean colour at the edges, feathered"""
    x0,y0,x1,y1=box; w=x1-x0
    p=img[y0:y1,src:src+w].copy()
    # match each row's colour: low-frequency of destination, interpolated across the box from both sides
    L=img[y0:y1,max(0,x0-14):max(1,x0-2)].mean(1) if x0>14 else img[y0:y1,x1+2:x1+14].mean(1)
    Rr=img[y0:y1,x1+2:x1+14].mean(1) if x1+14<img.shape[1] else L
    L=nd.gaussian_filter1d(L,3,axis=0); Rr=nd.gaussian_filter1d(Rr,3,axis=0)
    t=np.linspace(0,1,w)[None,:,None]
    want=L[:,None]*(1-t)+Rr[:,None]*t
    low=nd.gaussian_filter(p,(6,40,0))
    p=want+(p-low)
    m=np.ones((y1-y0,w)); 
    d=nd.distance_transform_edt(np.pad(m,1))[1:-1,1:-1] if y0>0 else nd.distance_transform_edt(np.pad(m,((0,1),(1,1))))[:-1,1:-1]
    m=np.clip(d/feather,0,1)[...,None]
    img[y0:y1,x0:x1]=img[y0:y1,x0:x1]*(1-m)+p*m
    np.clip(img,0,1,out=img)
def flip_patch(img,box,src,feather=8):
    patch(img,box,src,feather)
# A: the logo (x 40..300, y 12..84); sky to its right at the same rows has wisps at 350+; use x 850..1110 rows (clear blue)
patch(A,(38,8,306,88),1120)
patch(A,(1434,18,1650,72),1180)
patch(C,(38,8,306,82),1080)
patch(C,(1434,18,1650,70),1100)
