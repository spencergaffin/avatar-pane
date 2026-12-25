"""Draws every frame of the scene in characters, where plate.npz lies: `python bake.py` writes scene.npz, for films.py."""
import sys,time,os; from multiprocessing import Pool; import numpy as np
from look import *; import scene as Sc
C,R=184,76
def one(i): return cells(picture(2*np.pi*(i%Sc.ROUND)/Sc.ROUND,**Sc.at(i)),C,R)
def base(i): return cells(picture(2*np.pi*i/Sc.ROUND),C,R)
def run(F,start,force=None,rows=R,turns=True):
    was=start; out=[]
    for i,s in enumerate(F):
        k=signs(s,s.shape[1]//3,rows,was,stick=.014)
        if force is not None: k=np.where(force[i][0],k,force[i][1])
        if was is not None and turns: q=(np.arange(rows)+i)%2==1; k=np.where(q[:,None],was,k) # (every other row has its turn: each picture is a new one, for half as much to draw)
        out.append(k); was=k
    return out
if __name__=='__main__':
    t0=time.time()
    with Pool(4) as p: B=p.map(base,range(Sc.ROUND),4); A=p.map(one,range(Sc.N),4)
    print('drawn',round(time.time()-t0)); b=run(B,None); b=run(B,b[-1]); b=run(B,b[-1])
    f=run(B,None,turns=False); f=run(B,f[-1],turns=False); f=run(B,f[-1],turns=False)
    df=[np.abs(A[i]-B[i%Sc.ROUND]).reshape(R,5,C,3).max((1,3))>.02 for i in range(Sc.N)]
    a=run(A,b[-1],[(df[i],b[i%Sc.ROUND]) for i in range(Sc.N)])
    np.savez_compressed('scene.npz',f=np.array(f,np.uint8),b=np.array(b,np.uint8),a=np.array(a,np.uint8)); b,a=np.array(b),np.array(a); d=a!=b[np.arange(Sc.N)%Sc.ROUND]; r=np.where(d.any((0,2)))[0]; c=np.where(d.any((0,1)))[0]; print('box',r[0],r[-1],c[0],c[-1],'secs',round(time.time()-t0)); print('changes per picture, hair',int((b!=np.roll(b,1,0)).sum()/len(b)),'moving places',int((b!=b[0]).any(0).sum())); ch=(a!=np.roll(a,1,0)).sum((1,2)); print([int(x) for x in ch[::12]],ch.max())
