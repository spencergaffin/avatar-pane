"""All of her at one moment: the water, her hair, and she herself as she acts. `picture(w, ...)`, `w` from 0 to a whole turn of her hair."""
import sys, os; sys.path.insert(1, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import cv2,numpy as np
from act import *; from hair import hair; from letters import cells,signs,written
G=np.s_[11:1013,222:222+1217]; back=np.load('plate.npz')['back'][G]
rng=np.random.default_rng(8); YY,XX=np.mgrid[0:1002,0:1217].astype(np.float32)
wisps=sum(a*cv2.resize(rng.standard_normal((n,int(n*1.6))).astype(np.float32),(1217,1002),interpolation=cv2.INTER_CUBIC) for a,n in ((30,5),(17,12),(9,26)))
R=(np.abs(XX/1217*2-1)**2.8+np.abs(YY/1002*2-.98)**2.8)**(1/2.8); from letters import soft as sf
CLOUD=1-sf(R-.0020*wisps,.80,1.04); water=back*CLOUD
def picture(w,f=LOCAL[224],mo=None,lids=1,pose=(0,0,0),lk=0.,jaw=0.):
    off=np.array((222.,11.)); mv=None if not any(pose) else (lambda p:turned(p+off,pose)-off); m,l=hair(w,mv); a,al=she(f,mo or f,lids,pose,lk,jaw); a,al=a[G],al[G]; e=np.clip(cv2.GaussianBlur(cv2.dilate(al,np.ones((9,9))),(0,0),3),0,1)*.9
    return (water*(1-m)+l*m)*(1-e)*(1-al)+a*al
def text(v): k=signs(cells(v,184,76),184,76); s=written(k).split('\n'); s[-1]=s[-1].ljust(184); return '\n'.join(s)
