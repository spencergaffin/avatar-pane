"""What he covers of her in the first shot, put back from the drawings where it shows (her far arm, her gown, her head) -> A1.npz, w.pkl."""
import cv2,numpy as np
from clean import *
Z=np.load('A0.npz'); D=list(Z['D']); F=Z['F'].astype(np.float32); M=Z['M']; SHADE=np.array((94,37,49),np.float32)/255
skin=lambda f:nd.binary_closing(cv2.GaussianBlur(f,(0,0),.8)[...,2]>.125,iterations=3)
dark=lambda f:cv2.GaussianBlur(f,(0,0),.7).max(2)<.16
b0=D.index(1132); arm=poly([(497,298),(510,266),(524,275),(527,300),(524,340),(518,380),(514,420),(512,460),(514,511),(436,511),(462,490),(465,440),(478,428),(480,392),(470,377),(419,339),(430,318)]); gown=poly([(395,353),(419,339),(470,377),(480,390),(478,420),(470,440),(455,455),(425,463),(413,485),(408,511),(380,511),(380,360)])
tb=np.where((M[b0]&arm)[...,None],SHADE,F[b0]); tb[505:]=tb[504]; tbm=(arm|gown)
h0=D.index(1112); hp=poly([(400,170),(470,160),(540,170),(580,205),(585,260),(565,290),(500,312),(410,310),(395,260)]); thm=hp&skin(F[h0]); th=F[h0]
torso=poly([(300,300),(400,300),(419,325),(480,330),(500,400),(470,450),(300,450)]) # what of it to go by, in the template
h1=D.index(1061); th1=F[h1]; thm1=poly([(395,110),(460,95),(530,110),(560,160),(540,220),(480,300),(400,290),(385,200)])&skin(F[h1])&(X<548)
head=lambda i:(th1,thm1) if D[i]<1068 else (th,thm)
def work():
    I=np.float32([[1,0,0],[0,1,0]]); B={b0:I}; 
    for r in (range(b0+1,len(D)),range(b0-1,-1,-1)):
        T=I
        for i in r:
            m=get(torso,T)>.5; m&=~M[i]&~dark(F[i]); T=ecc(F[b0],F[i],m,T,say=f'body {D[i]}' if i%6==0 else ''); B[i]=T
    Hh={h0:I}; T=I
    for i in range(h0-1,-1,-1):
        if D[i]<1062: break
        j=i+1; m=(get(thm,Hh[j])>.5); m=nd.binary_dilation(m,iterations=3)&~M[i]&~M[j]; S=ecc(F[j],F[i],m,I,say=f'head {D[i]}'); Hh[i]=mul(Hh[j],S)
    # (where that slips, by her eye, nose and mouth: outer and inner corner of her near eye, nose, corner of her mouth, and her far brow or far eye)
    A12=[(478,187),(489,214),(478,265),(438,248),(536,229)]; A61=[(420,153),(448,167),(475,219),(422,223),(498,191),(475,250)]
    P={1082:[(503,191),(526,217),(525,280),(475,270),(567,221)],1080:[(502,192),(526,217),(524,280),(475,270),(565,223)],1077:[(502,194),(525,219),(523,280),(478,270),(560,222)],1075:[(501,196),(525,222),(523,282),(488,276),(556,214)],1073:[(506,206),(533,230),(532,277),(492,280),(557,211)],1070:[(507,207),(535,232),(534,268),(493,281),(557,211)],1069:[(508,209),(538,235),(540,266),(495,284),(555,210)],
       1067:[(480,174),(513,195),(532,252),(476,248),(550,219),(524,272)],1066:[(463,165),(495,182),(514,234),(463,239),(535,207),(513,262)],1065:[(443,157),(474,172),(500,225),(447,231),(520,196),(501,250)]}
    for n,q in P.items():
        a=np.array(A61 if n<1068 else A12,float); q=np.array(q,float); T=np.linalg.lstsq(np.c_[q,np.ones(len(q))],a,rcond=None)[0].T; print(n,np.abs(q@T[:,:2].T+T[:,2]-a).max().round(1)); Hh[D.index(n)]=T
    return B,Hh
def done(i,B,Hh):
    f=F[i].copy(); m=M[i]|((X>535)&(Y>300)); full=f.copy(); hid=m
    # hair goes on behind him as it goes in on one side and out on the other
    dk=dark(f)&~m; bt=get(tbm,B[i])>.5; hd=(get(head(i)[1],Hh[i])>.5) if i in Hh else np.zeros_like(m)
    known=(~m)&~(skin(f)); w=known.astype(np.float32); g=lambda a,s:cv2.GaussianBlur(a.astype(np.float32),(0,0),s)
    p=np.zeros((H,W),np.float32); left=np.ones((H,W),np.float32)
    for s in (5,12,28,60):
        b=g(w,s); q=g(dk*w,s)/np.maximum(b,1e-4); k=np.clip(b*4,0,1)*left; p+=q*k; left-=k
    hair=hid&(p>.5+.55*np.clip((Y-190-.25*(X-520))/140,0,1)); wat=np.zeros_like(f); left=np.ones((H,W),np.float32); w=(~m&~dk&~skin(f)&(Y<500)&(Y>8)).astype(np.float32)
    for s in (6,16,40,100):
        b=g(w,s); q=np.dstack([g(f[...,c]*w,s) for c in range(3)])/np.maximum(b,1e-4)[...,None]; k=np.clip(b*4,0,1)*left; wat+=q*k[...,None]; left-=k
    full[hid]=np.maximum(wat,np.array((.40,.22,.05),np.float32))[hid]; full[hair]=(.05,.004,.04)
    k=hid&bt; full[k]=get(tb,B[i])[k]; k=hid&hd
    if i in Hh: full[k]=get(head(i)[0],Hh[i])[k]
    return full
if __name__=='__main__':
    import os,pickle
    if os.path.exists('w.pkl'): B,Hh=pickle.load(open('w.pkl','rb'))
    else: B,Hh=work(); pickle.dump((B,Hh),open('w.pkl','wb'))
    with Pool(4) as p: G=np.array(p.starmap(done,[(i,B,Hh) for i in range(len(D))]))
    np.savez('A1.npz',D=D,F=G.astype(np.float16))
