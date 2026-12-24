"""Every drawing of the three shots, in layers (light, hair, body, fine lines), with her eyes followed through them -> L_<shot>.npz; and the two single faces."""
import numpy as np,cv2,sys
from still import *
import still
SPAN={'A':(1016,1133),'D':(1540,1599),'E':(1655,1713)}; SH={'A':400,'D':500,'E':345}
def src(j,at=None):
    k,n=j; s=SH[k]*1.2126/184
    if k=='A': i=DA.index(n); f=A['F'][i].astype(np.float32); return f,parts(f,None,None,gownA(i),s,at,False,M0[i])
    f=load(n); gone=him(n); q=g_(f[...,0],1)>.2; gone|=(X>(566+24*np.clip((n-1541)/57,0,1) if k=='D' else 436))&(q if k=='D' else True); return f,parts(f,gone,None,None,s,at,k=='D',None)
def spots(f,body,eyes):
    '''What is left of him on her skin: small dark places well below her eyes.'''
    low=max([e[1] for e in eyes],default=230)+55; d=(f.max(2)<.16)&nd.binary_erosion(body,iterations=2)&(Y>low); c=cv2.morphologyEx(d.astype(np.uint8),cv2.MORPH_OPEN,np.ones((4,4)))>0; l,n=nd.label(d); keep=np.zeros((H,W),bool)
    for i in range(1,n+1):
        m=l==i
        if m.sum()<700 and np.ptp(np.where(m)[1])<34 and (c&m).any(): keep|=m
    return nd.binary_dilation(keep,iterations=2)
def one_(a): 
    j,at=a; f,(me,hair,body,st,eyes)=src(j,at)
    if j[0]=='A' and at is not None:
        m=spots(f,body,at)
        if m.any(): me=cv2.inpaint((me.clip(0,1)*255).astype(np.uint8),m.astype(np.uint8),4,cv2.INPAINT_TELEA).astype(np.float32)/255*m+me*(1-m)
    return me.astype(np.float16),hair.astype(bool),body.astype(bool),st.astype(np.float16),(f.clip(0,1)*255).astype(np.uint8),eyes
def track(k,N,E,F):
    s=SH[k]*1.2126/184; n=len(N); T=np.full((n,2,7),np.nan); t=np.array(N,float)
    if k=='E':
        K={int(np.argmin(abs(t-1656))):EYES[29],int(np.argmin(abs(t-1712))):EYES[30]}; g=[cv2.cvtColor(f,cv2.COLOR_BGR2GRAY) for f in F]; P_={}
        (i0,e0),(i1,e1)=sorted(K.items())
        for i,e,step in ((i0,e0,1),(i1,e1,-1)):
            p=np.float32([[q[0],q[1]] for q in e]).reshape(-1,1,2); P_[step]={i:p}; j=i
            while 0<=j+step<n: p,_,_=cv2.calcOpticalFlowPyrLK(g[j],g[j+step],p,None,winSize=(31,31),maxLevel=3); j+=step; P_[step][j]=p
        out=[]
        for i in range(n):
            u=np.clip((t[i]-t[i0])/(t[i1]-t[i0]),0,1); a=P_[1].get(i); b=P_[-1].get(i); a=b if a is None else a; b=a if b is None else b; c=((1-u)*a+u*b).reshape(-1,2); print(N[i],np.round(a.reshape(-1)),np.round(b.reshape(-1))) if i%8==0 else None
            out.append([(c[m][0],c[m][1],*[(1-u)*e0[m][q]+u*e1[m][q] for q in (2,3,4)],(c[m][0]+(1-u)*(e0[m][5][0]-e0[m][0])+u*(e1[m][5][0]-e1[m][0]),c[m][1])) for m in (0,1)])
        return out
    for i,e in enumerate(E):
        for q in e:
            if len(e)==2: m=int(q[0]==max(x[0] for x in e))
            else: m=1 if k=='A' and i and q[0]>430 and N[i]<1050 else 0
            p=q[5] or (q[0],q[1]); T[i,m]=[*q[:5],*p]
    out=[]; both=np.isnan(T[:,0,0])&np.isnan(T[:,1,0])
    # (a lock of hair before an eye, and it seems a smaller one: so each is as large as in the drawings next to it)
    for m in (0,1):
        ok=~np.isnan(T[:,m,0]); shut=~ok.copy(); 
        for q in range(7): T[:,m,q]=np.interp(t,t[ok],T[ok,m,q])
        for q in (2,3,4):
            v=T[:,m,q].copy(); r=[np.median(v[max(0,i-2):i+3]) for i in range(n)]; T[:,m,q]=np.where(np.abs(v-r)>(1.5 if q==3 else 4 if q==2 else 12),r,v)
        T[both,m,3]=0
    for i in range(n): out.append([])
    for i in range(n):
        for m in (0,1):
            x,y,a,b,r,px,py=T[i,m]
            if b<=0: continue
            out[i].append((x,y,max(a*1.2,5.2*s),max(b*1.25,1.95*s)*float(np.clip((b-.6)/1.2,.45,1)),r,(x+np.clip(px-x,-.35*a,.35*a),py)))
    return out
if __name__=='__main__':
    # which drawings: each once
    N={'A':[int(n) for n in DA if SPAN['A'][0]<=n<=SPAN['A'][1]]}
    for k,f in (('D','D0.npz'),('E','E0.npz')): N[k]=[int(n) for n in np.load(f)['D'] if SPAN[k][0]<=n<=SPAN[k][1]]
    with Pool(4) as p:
        for k in sys.argv[1:] or 'ADE':
            R=p.map(one_,[((k,n),None) for n in N[k]],2); E=track(k,N[k],[r[5] for r in R],[r[4] for r in R]); R=p.map(one_,[((k,n),e) for n,e in zip(N[k],E)],2)
            np.savez(f'L_{k}.npz',N=np.array(N[k]),me=np.array([r[0] for r in R]),hair=np.array([r[1] for r in R]),body=np.array([r[2] for r in R]),st=np.array([r[3] for r in R]),F=np.array([r[4] for r in R])); print(k,len(R),flush=True)
