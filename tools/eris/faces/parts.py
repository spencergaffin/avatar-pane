"""A drawing of the film, half its size and without him, as light: her hair, she herself, and the fine lines in her hair."""
import sys,os; sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
import cv2,numpy as np
from scipy import ndimage as nd
from letters import soft
cv2.setNumThreads(1); H,W=511,904; Y,X=np.mgrid[0:H,0:W].astype(np.float32)
g_=lambda a,s:cv2.GaussianBlur(a.astype(np.float32),(0,0),s)
poly=lambda P:cv2.fillPoly(np.zeros((H,W),np.uint8),[np.array(P,np.int32)],1).astype(bool)
def big(m,least):
    l,n=nd.label(m); s=nd.sum(m,l,range(1,n+1)); return np.isin(l,1+np.where(s>=least)[0])
def small(m,most): return m&~big(m,most)
CUP=(X>36)&(X<102)&(Y>402)&(Y<492)
THIN=.6; MOUTH=.42
def mouth(me,lips,teeth,k,s):
    '''Her mouth, so much larger, that it is one in so few characters, and all around it dark enough.'''
    l,n=nd.label(nd.binary_closing(lips|False,iterations=2))
    if not n: return me
    i=1+int(np.argmax(nd.sum(lips>0,l,range(1,n+1)))); m=l==i; y,x=np.where(m); cx,cy,a=(x.min()+x.max())/2,(y.min()+y.max())/2,(x.max()-x.min())/2
    if a<4: return me
    g=np.exp(-((X-cx)**2+(1.3*(Y-cy))**2)/(1.15*a+2*s)**2); q=1+k*g; return cv2.remap(me.astype(np.float32),(cx+(X-cx)/q).astype(np.float32),(cy+(Y-cy)/q).astype(np.float32),cv2.INTER_LINEAR)
def parts(f,gone=None,over=None,gown=None,s=2.,at=None,cup=False,hid=None):
    '''`s`: how much of the drawing a column of characters takes; a row takes twice that.'''
    """`gone`: where he was; `over`: her hair there; `gown`: where her gown may be, if not all that has its color is it."""
    f=f.copy(); 
    if gone is None: gone=np.zeros((H,W),bool)
    c=g_(f,.7) if f.ndim==2 else cv2.GaussianBlur(f,(0,0),.7); b,g,r=c[...,0],c[...,1],c[...,2]
    skin=(((r>.15)&(g>.10)&(r>g*.36))|((r>g*1.02)&(g>.075)&(b>.22)&(r<.30)&(r>.09)))&~CUP; dress=(r>g*1.45)&(b>.17)&(r>.085)&(r<.34)
    if gown is not None: dress&=gown
    body=big(nd.binary_closing(skin|dress,iterations=1)&~gone&~CUP,900); 
    hole=small(~body,900); body|=hole&~gone&~CUP
    hair=(c.max(2)<.155)&~body&~gone&(Y>6)&(Y<505)&~CUP; hair[:7]=hair[7]; hair[504:]=hair[503]; hair|=CUP&cup; hair[:,:10]=hair[:,10:11]; skin[:,:8]=False
    if over is not None: hair|=over
    hair=big(nd.binary_closing(hair,iterations=1),25)&~body
    # light: her skin a middle tone, in shade a third of that; her gown darker, its folds nearly black
    F=f; B,G,R=F[...,0],F[...,1],F[...,2]
    me=np.interp(G,[0,.03,.086,.115,.133,.17,.28,.45,.55],[.04,.05,.15,.17,.19,.22,.54,.64,.67]).astype(np.float32)
    lit=big(((G>.33)&body),400); near=nd.binary_dilation(nd.binary_fill_holes(nd.binary_closing(lit|((r>.15)&(g>.10)&body),iterations=3)),iterations=1)
    sk=np.median(F[lit],0) if lit.any() else np.array((.62,.5,.3)); pale=soft(R,sk[2]*1.22,sk[2]*1.5)*soft(G,sk[1]*1.10,sk[1]*1.24)*soft(R+G,.66,.84)*body
    iris=((R>1.04*B)&(R>.2)&(G<.36)&body).astype(np.float32); lips=((R>G*1.65)&(R>.24)&(B<R*1.6)&(G<.28)&body&(iris<.5)).astype(np.float32); lips=big(g_(lips,.8)>.5,25)
    line=((f.max(2)<.17)&near&body).astype(np.uint8); kx,ky=(int(round(q)) for q in (1.15*s,1.35*s)); fat=cv2.dilate(line,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(max(1,kx),max(1,ky)))); thin=line&~cv2.morphologyEx(line,cv2.MORPH_OPEN,np.ones((2,2),np.uint8)); bold=big(cv2.morphologyEx(line,cv2.MORPH_OPEN,np.ones((2,2),np.uint8))>0,int(6*s)).astype(np.uint8); line=np.maximum(cv2.dilate(thin.astype(np.uint8),np.ones((max(1,int(round(.7*s))),max(1,int(round(.7*s)))),np.uint8))*THIN,cv2.dilate(bold,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(max(1,int(round(1.5*s))),max(1,int(round(2.3*s)))))).astype(np.float32))
    me=me*(1-g_(lips,.7))+.07*g_(lips,.7); l=g_(line,.6)*(1-soft(pale,.2,.6)); me=me*(1-l)+.03*l
    pl=np.clip(g_(cv2.dilate(pale.astype(np.float32),np.ones((max(1,int(round(1.0*s))),max(1,int(round(.6*s)))))),.4),0,1); me=np.maximum(me,1.1*pl); me=mouth(me,lips,big(pl>.6,3),MOUTH if s<2.6 else .15,s); me,eyes=opened(me,iris>.5,(R>.42)&(G>.36)&(R>B*1.0)&body,s,at)
    lum=f.mean(2); fine=np.clip(g_(lum,.8)-g_(lum,4.5),0,1)*cv2.erode(hair.astype(np.uint8),np.ones((5,5))); fine*=soft(X,12,20)*(1-g_(nd.binary_dilation(CUP,iterations=4),1)); fine*=1-soft(g_(nd.binary_dilation(hid,iterations=5),2),.1,.5) if hid is not None else 1
    strands=np.clip(g_(fine,1.4)*30,0,.33)+np.clip(g_(fine,5.5)*22,0,.10)
    return me,hair,body,strands,eyes
def opened(me,iris,white,k,at=None):
    '''Her eyes, all light but the pupil, and so much larger, in the shade of their lids.'''
    all_=nd.binary_closing(iris|white,iterations=2); l,n=nd.label(nd.binary_dilation(all_,iterations=2)); found=[]
    for i in range(1,n+1):
        m=(l==i)&all_; size=int(m.sum())
        if size<7: continue
        found.append((size,i))
    found=sorted(found); mid=lambda i:np.array(np.where((l==i)&all_)).mean(1)
    if found:
        first=found[-1]; y0,x0=mid(first[1]); near_=[q for q in found[:-1] if 13*k<np.hypot(mid(q[1])[1]-x0,mid(q[1])[0]-y0)<42*k]; found=[first]+near_[-1:]
    eyes=[]
    for size,i in found:
        m=(l==i)&all_; y,x=np.where(m); cx,cy=x.mean(),y.mean(); C=np.cov(np.c_[x,y].T)+np.eye(2)*.3; w,v=np.linalg.eigh(C); a=max(2.4,2*np.sqrt(w[1])); b=max(1.7,2*np.sqrt(w[0])); u=v[:,1]*np.sign(v[0,1]); tilt=np.degrees(np.arctan2(u[1],u[0]))
        eyes.append((cx,cy,a,b,tilt,float((iris&m).sum()>0) and tuple(np.array(np.where(iris&m)).mean(1)[::-1])))
    if at is not None: eyes=at
    for cx,cy,a,b,t,p in eyes: me=eyed(me,cx,cy,*((a,b) if at is not None else (max(a*1.2,5.2*k),max(b*1.25,1.95*k))),t,p,(cx,cy),k)
    return me,eyes
def almond(cx,cy,a,b,t):
    '''an eye's shape: pointed at both ends, its upper lid lower than half an eye's'''
    t=np.radians(t); x=(X-cx)*np.cos(t)+(Y-cy)*np.sin(t); y=-(X-cx)*np.sin(t)+(Y-cy)*np.cos(t); q=1-np.clip(np.abs(x)/a,0,1)**2; return np.clip(np.minimum(b*1.1*q-y,b*.8*q+y)+.5,0,1)*(np.abs(x)<a)
def eyed(me,cx,cy,a,b,t,p,c,s):
    lid=g_(almond(cx,cy-.7*s,a+1.8*s,b+1.5*s,t),.5*s); me=me*(1-.92*lid)+.10*.92*lid; e=almond(cx,cy,a,b,t); me=me*(1-e)+1.1*e
    if p: # its pupil, a character wide
        q=(c[0]+(p[0]-c[0])*1.3,c[1]); d=np.clip((1-np.hypot((X-q[0])/(1.0*s),(Y-q[1]+.15*b)/(1.7*s)))*3,0,1); me=me*(1-d*e)+.04*d*e
    return me
def water(f,gone,hair,body):
    out=nd.binary_dilation(gone|hair|body|CUP,iterations=4)|(Y<7)|(Y>504)|(X<7)|(X>896); w=(~out).astype(np.float32); bg=np.zeros_like(f); left=np.ones((H,W),np.float32)
    for s in (4,10,25,60,150):
        b=g_(w,s); q=cv2.GaussianBlur(f*w[...,None],(0,0),s)/np.maximum(b,1e-4)[...,None]; k=np.clip(b*3,0,1)*left; bg+=q*k[...,None]; left=left-k
    return bg/np.maximum(1-left,1e-3)[...,None]
