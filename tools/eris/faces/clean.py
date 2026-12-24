"""The first of the shots without him: every drawing of it, with what he covers of her put back from the drawings where it shows."""
import cv2,numpy as np
from man import man
from scipy import ndimage as nd
from multiprocessing import Pool
cv2.setNumThreads(1); H,W=511,904; Y,X=np.mgrid[0:H,0:W].astype(np.float32)
def load(n): return cv2.resize(cv2.imread(f'fr/{n}.png'),(W,H),interpolation=cv2.INTER_AREA).astype(np.float32)/255
def drawings(a,b,most=.8,right=460):
    out=[a]; was=load(a)
    for n in range(a+1,b+1):
        f=load(n)
        if np.abs(f-was)[:,:right].mean()*255>most: out.append(n)
        was=f
    return out
def him(n):
    f=cv2.imread(f'fr/{n}.png').astype(np.float32)/255; m=man(f); l,k=nd.label(nd.binary_closing(m,iterations=2)); s=nd.sum(m,l,range(1,k+1)); m=l==1+int(np.argmax(s)); m=nd.binary_fill_holes(m|(np.mgrid[0:m.shape[0],0:1][0]>1010)&m); m=nd.binary_closing(np.pad(m,40,mode='edge'),iterations=22)[40:-40,40:-40]; m=nd.binary_dilation(m,iterations=7)
    return cv2.resize(m.astype(np.float32),(W,H),interpolation=cv2.INTER_AREA)>.05
poly=lambda P:cv2.fillPoly(np.zeros((H,W),np.uint8),[np.array(P,np.int32)],1).astype(bool)
def ecc(a,b,m,T,kind=cv2.MOTION_AFFINE,say=''):
    """the way from places of `b` to places of `a`, where `m` (of b)"""
    g=lambda f,s:cv2.GaussianBlur(cv2.cvtColor(f,cv2.COLOR_BGR2GRAY),(0,0),s)
    def off(T,s): return np.abs(g(b,s)-cv2.warpAffine(g(a,s),T.astype(np.float32),(W,H),flags=cv2.INTER_LINEAR|cv2.WARP_INVERSE_MAP))[m].mean()
    best=T.astype(np.float32); e=off(best,2)
    for k,s in ((cv2.MOTION_TRANSLATION,6),(cv2.MOTION_EUCLIDEAN,4),(cv2.MOTION_AFFINE,2)):
        try: t=cv2.findTransformECC(g(b,s),g(a,s),best.copy(),k,(3,60,1e-5),m.astype(np.uint8),1)[1]
        except cv2.error: continue
        q=off(t,2)
        if q<e: best,e=t,q
    if say: print(say,round(float(e)*255,2),np.round(best,2).tolist(),flush=True)
    return best
def mul(A,B): return (np.vstack([A,[0,0,1]])@np.vstack([B,[0,0,1]]))[:2]
def get(im,T,mode=cv2.INTER_LINEAR): return cv2.warpAffine(im.astype(np.float32),T.astype(np.float32),(W,H),flags=mode|cv2.WARP_INVERSE_MAP)
if __name__=='__main__':
    D=drawings(1010,1134); print(len(D),D)
    with Pool(4) as p: F=p.map(load,D); M=p.map(him,D)
    np.savez('A0.npz',D=D,F=np.array(F,np.float16),M=np.array(M))
    D2=drawings(1532,1604); D3=drawings(1650,1714,right=400); print(D2,D3)
    for k,Q in (('D0',D2),('E0',D3)):
        with Pool(4) as p: np.savez(k+'.npz',D=Q,F=np.array(p.map(load,Q),np.float16),M=np.array(p.map(him,Q)))
