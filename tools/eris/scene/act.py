"""She acts: one body, one head, one light, all from the first still. Her head is a layer that turns and lifts; what is in her face is drawn on it as shapes that glide between those of the film (marks.py), brought to the size
and the place of her own. `she(face, mouth, lids, pose)` is her as she is then: how light, and how much of her there is at each place."""
import numpy as np, cv2
from marks import FACE
cv2.setNumThreads(1)
Z=np.load('plate.npz'); ME,BODY=Z['me'].astype(np.float32),Z['body']; HH,WW=BODY.shape
blur=lambda a,k:cv2.GaussianBlur(a,(0,0),k)
def poly(P,k=.8,sub=4):
    a=np.zeros((HH,WW),np.float32); cv2.fillPoly(a,[np.round(np.array(P,float)*16).astype(np.int32)],1,cv2.LINE_AA,4); return blur(a,k) if k else a
def curve(P,n=12):
    '''Through all the points of a closed line, round.'''
    P=np.array(P,float); a,b,c,d=np.roll(P,1,0),P,np.roll(P,-1,0),np.roll(P,-2,0); t=np.linspace(0,1,n,endpoint=False)[None,:,None]; a,b,c,d=(q[:,None] for q in (a,b,c,d)); return (.5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3)).reshape(-1,2)
HEAD=curve([(910,131),(960,139),(1005,163),(1027,186),(1046,200),(1062,235),(1064,270),(1055,303),(1041,328),(1026,362),(1000,398),(962,430),(925,458),(897,480),(872,497),(842,486),(815,464),(795,432),(781,395),(776,360),(773,336),(755,315),(745,290),(750,250),(760,215),(772,206),(782,220),(790,245),(794,250),(800,215),(815,180),(835,155),(868,137)],6)
BASE=FACE[224]; SKIN,SHADE=.70,.19
mid=lambda f,k:f[k].mean(0)
anchor=lambda f:np.array([mid(f,'el'),mid(f,'er'),mid(f,'mo'),mid(f,'bl'),mid(f,'br'),f['n'][2]])
KEYS=('el','er','bl','br','n','mo','te')
def fit(f):
    '''The film's face, turned, sized and moved so that it lies on hers as well as it can.'''
    a,b=anchor(f),anchor(BASE); ca,cb=a.mean(0),b.mean(0); u,v=a-ca,b-cb; z=((v[:,0]+1j*v[:,1])*np.conj(u[:,0]+1j*u[:,1])).sum()/(np.abs(u[:,0]+1j*u[:,1])**2).sum()
    g=lambda p:(lambda q:np.stack([q.real,q.imag],1)+cb)(z*((p-ca)[:,0]+1j*(p-ca)[:,1])); return {k:g(f[k]) for k in KEYS}|{'wide':f['wide'],'roll':float(-np.degrees(np.angle(z))),'size':abs(z)}
KEEP=.85 # how much of what is different in the film's face stays
LOCAL={}
for n,f in FACE.items():
    g=fit(f); LOCAL[n]={k:BASE[k]+KEEP*(g[k]-BASE[k]) for k in KEYS}|{'wide':g['wide'],'roll':g['roll']}
# ---- her head without anything in it that moves by itself, and what is behind it ----
hp=poly(HEAD,0)>.5; X,Y=np.meshgrid(np.arange(WW,dtype=np.float32),np.arange(HH,dtype=np.float32))
face=ME.copy(); hole=np.zeros((HH,WW),np.uint8)
face=np.where(cv2.dilate((~hp).astype(np.uint8),np.ones((3,3)))>0,SHADE,face)
def paint(P,v,k=2.): 
    global face; m=poly(P,k); face=face*(1-m)+v*m
paint(curve([(818,364),(880,364),(925,392),(940,418),(925,446),(890,456),(850,440),(826,404)]),SKIN,2)     # the mouth
paint(curve([(800,206),(822,214),(850,228),(880,250),(892,270),(870,274),(840,262),(818,240)]),SHADE,2)   # the eyes, with their lashes
paint(curve([(960,302),(985,294),(1020,298),(1046,306),(1052,322),(1010,330),(975,324)]),SHADE,2)
def stroke(P,th,m=None):
    P=np.array(P,float); t=np.gradient(P,axis=0); t/=np.maximum(np.hypot(*t.T),1e-6)[:,None]; n=np.stack([-t[:,1],t[:,0]],1)*np.asarray(th,float).reshape(-1,1)/2; return np.r_[P+n,(P-n)[::-1]]
def bow(P,n=24):
    '''Through three or four points, round.'''
    from scipy.interpolate import make_interp_spline
    P=np.array(P,float); s=np.r_[0,np.cumsum(np.hypot(*np.diff(P,axis=0).T))]; return make_interp_spline(s,P,k=min(2,len(P)-1))(np.linspace(0,s[-1],n))
hole=(poly(stroke(bow([(812,200),(850,176),(880,182),(905,215),(937,250)]),24),0)>.1)|(poly(stroke(bow([(945,262),(990,245),(1030,232),(1052,262),(1054,300)]),22),0)>.1); hole=hole.astype(np.uint8)
hole|=((poly(stroke(np.array([(955,262),(942,300)]),12),0)>.1)).astype(np.uint8)
face=cv2.inpaint((face*255).clip(0,255).astype(np.uint8),hole,5,cv2.INPAINT_TELEA).astype(np.float32)/255
hands=(ME>.55)&(X>925)&(Y>330)&~hp; ALPHA=poly(HEAD,.8)
rest=BODY&~hp; REST=np.where(hp,0,ME); neck=poly([(778,330),(830,400),(960,420),(1010,400),(960,470),(930,500),(790,480),(740,420)],3)
back_=cv2.inpaint((np.where(rest,ME,0)*255).clip(0,255).astype(np.uint8),(poly(HEAD,0)>.02).astype(np.uint8),9,cv2.INPAINT_TELEA).astype(np.float32)/255
low=np.clip((Y-(345+.0*X))/30,0,1)*(X>760)*(X<1035); REST=np.where(hp|(poly(HEAD,0)>.02),.12,ME); RA=blur(np.where(hp,low*(Y>(352+.35*np.abs(X-880))),rest).astype(np.float32),.8)
OVER=poly(curve([(1024,352),(1046,330),(1053,336),(1030,366),(1058,352),(1062,362),(1020,392),(1000,402)],4),.8)*(ME>.45)*(~hp|(X>1020)) # her finger tips lie before her cheek
PIN=np.r_[HEAD[::7],[(872,470),(810,420),(960,410)]]
SRC=np.r_[BASE['el'],BASE['er'],BASE['bl'],BASE['br'],BASE['n'],PIN]
def _tps(src):
    d=np.hypot(*(src[:,None]-src[None]).transpose(2,0,1)); K=np.where(d>0,d*d*np.log(np.maximum(d,1e-9)),0); n=len(src); L=np.zeros((n+3,n+3)); L[:n,:n]=K+np.eye(n)*60; L[:n,n]=1; L[:n,n+1:]=src; L[n,:n]=1; L[n+1:,:n]=src.T; return np.linalg.inv(L)
gx,gy=np.meshgrid(np.arange(730,1081,10.),np.arange(120,511,10.)); GRID=np.stack([gx.ravel(),gy.ravel()],1)
def shift(dst):
    '''Where each place of the picture comes from, for what is in her face to be at `dst`.'''
    inv=_tps(dst); D=np.r_[SRC-dst,np.zeros((3,2))]; c=inv@D; d=np.hypot(*(GRID[:,None]-dst[None]).transpose(2,0,1)); U=np.where(d>0,d*d*np.log(np.maximum(d,1e-9)),0); f=U@c[:-3]+np.c_[np.ones(len(GRID)),GRID]@c[-3:]; f=f.reshape(gx.shape+(2,)).astype(np.float32); return cv2.resize(f,(351,391),interpolation=cv2.INTER_CUBIC)
PIVOT=np.array((885.,415.)); BOX=(730,120,351,391)
def turned(p,pose):
    r,dx,dy=np.radians(pose[0]),pose[1],pose[2]; c,s=np.cos(r),np.sin(r); q=np.asarray(p,float)-PIVOT; return np.stack([c*q[:,0]-s*q[:,1],s*q[:,0]+c*q[:,1]],1)+PIVOT+(dx,dy)
EYE=1.34; IRIS,WHITE=.10,1.15; MOUTH=1.14
def eye(p,open_,look,outer):
    '''An almond with a pointed corner at each side: her upper lid a dark line that runs out beyond it, the ball of her eye half under it.'''
    a,t,b,u=p if outer<0 else p[[2,1,0,3]]; c=(a+b)/2; grow=lambda q:c+(q-c)*EYE; a,t,b,u=map(grow,(a,t,b,u)); ch=(a+b)/2; t=ch+(t-ch)*open_*1.12; u=ch+(u-ch)*open_*1.12; f=lambda m,e:(lambda q:q)(bow([a,m,b])) ; top,bot=f(t,0),f(u,0); ball=np.r_[top,bot[::-1]]; h=np.hypot(*(t-u)); L=np.hypot(*(b-a)); ax=(b-a)/L
    m=(t+u)/2+ax*L*look*.16; r=max(L*.125,3); ang=np.degrees(np.arctan2(ax[1],ax[0])); iris=cv2.ellipse2Poly((int(m[0]*8),int(m[1]*8)),(int(r*8),int(max(h*.62,r)*8)),int(ang),0,360,12)/8.
    s=-1 if outer<0 else 1; o=a if outer<0 else b; tail=o+ax*s*L*.24+np.array((0,-L*.05)); line=np.r_[top,[tail]] if s>0 else np.r_[[tail],top]; th=np.r_[np.linspace(6,12,len(line)//2),np.linspace(12,10,len(line)-len(line)//2)]; th[-1 if s>0 else 0]=1; low_=np.linspace(1.5,2.5,len(bot)); return ball,iris,stroke(line,th),h
def she(face_,mouth,lids=1.,pose=(0,0,0),look=0.,jaw=0.):
    f=face_; pin=PIN+np.c_[np.zeros(len(PIN)),jaw*np.clip((PIN[:,1]-390)/100,0,1)]; dst=np.r_[f['el'],f['er'],f['bl'],f['br'],f['n'],pin]; x0,y0,w,h=BOX; img=face; whole=ALPHA
    if np.abs(dst-SRC).max()>.4:
        s=shift(dst); img=face.copy(); img[y0:y0+h,x0:x0+w]=cv2.remap(face,(X[y0:y0+h,x0:x0+w]+s[...,0]),(Y[y0:y0+h,x0:x0+w]+s[...,1]),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
        if jaw>.4: whole=ALPHA.copy(); whole[y0:y0+h,x0:x0+w]=cv2.remap(ALPHA,(X[y0:y0+h,x0:x0+w]+s[...,0]),(Y[y0:y0+h,x0:x0+w]+s[...,1]),cv2.INTER_LINEAR)
    r=np.radians(pose[0]); c,s_=np.cos(r),np.sin(r); M=np.float32([[c,-s_,PIVOT[0]+pose[1]-c*PIVOT[0]+s_*PIVOT[1]],[s_,c,PIVOT[1]+pose[2]-s_*PIVOT[0]-c*PIVOT[1]]]); mv=lambda a:cv2.warpAffine(a,M,(WW,HH),flags=cv2.INTER_LINEAR)
    img,al=mv(img),mv(whole); T=lambda P:turned(P,pose)
    def put(P,v,k=.9):
        nonlocal img; m=poly(T(P),k); img=img*(1-m)+v*m
    for k in ('el','er'):
        p=f[k]; c=p.mean(0); m=poly(T(c+(curve(p)-c)*np.array((1.25,1.0))+(0,2)),7)*.75; img=img*(1-m)+.10*m
    # brows: a line that swells in the middle and ends fine
    for k,o in (('bl',-1),('br',1)):
        q=bow(f[k],24); th=np.interp(np.linspace(0,1,24),[0,.35,.7,1],[8,17,14,5] if o<0 else [5,13,17,8]); put(stroke(q,th),.02)
    for k,o in (('el',-1),('er',1)):
        ball,iris,line,h_=eye(f[k],lids,look,o)
        if h_>3:
            m=poly(T(ball),.9); i=poly(T(iris),.9); img=img*(1-m)+(WHITE*(1-i)+IRIS*i)*m
        put(line,.02)
    # the wings of her nose
    q=f['n']; put(stroke(bow([q[1]+(0,-6),q[1],(q[1]+q[2])/2+(0,1)],10),np.linspace(2,4,10)),.32); put(stroke(bow([q[2],q[3],q[3]+(3,-10)],10),np.linspace(4,2,10)),.32)
    # her mouth: lips, and in them the dark and her teeth
    m=mouth; c=m['mo'].mean(0); m={**m,'mo':c+(m['mo']-c)*MOUTH,'te':c+(m['te']-c)*MOUTH}; L,Tp,R,B=m['mo']; lip=np.r_[bow([L,Tp,R]),bow([R,B,L])[1:-1]]; put(lip,.08,1.1)
    l,t,r_,b=m['te']; gap=np.hypot(*(b-t)); up,dn=bow([l,t,r_]),bow([l,b,r_])
    if gap>2.5:
        put(np.r_[up,dn[::-1]],.03+.0*gap); wide=m['wide']; e=1-wide*.52; put(np.r_[up,(up+(dn-up)*e)[::-1]],WHITE)
    else: put(stroke(up,5),.03)
    out=REST*(1-al)+img*al; a=np.maximum(RA,al); gone=np.hypot(*(turned([(1040,350)],pose)[0]-(1040,350))); o=OVER*(1-np.clip(gone/14,0,1)); return out*(1-o)+ME*o,a
def mix(a,b,u): return {k:a[k]*(1-u)+b[k]*u for k in KEYS+('wide',)}
if __name__=='__main__':
    from hair import *; back=Z['back']; m,l=hair(0); t=[]; g=np.s_[11:1013,222:222+1217]
    print({n:round(LOCAL[n]['roll']) for n in LOCAL})
    for n in LOCAL:
        r=np.clip(LOCAL[n]['roll'],-45,20)*.5; a,al=she(LOCAL[n],LOCAL[n],1,(r,0,-abs(r)*.6)); v=(back[g]*(1-m)+l)*(1-al[g])+a[g]*al[g]; v=(np.clip(v,0,1.05)*230).astype(np.uint8)[60:600,380:920].copy(); cv2.putText(v,str(n),(8,30),0,1,255,2); t.append(cv2.resize(v,(360,360),interpolation=cv2.INTER_AREA))
    while len(t)%5: t.append(t[0]*0)
    cv2.imwrite('s/act.png',np.vstack([np.hstack(t[i:i+5]) for i in range(0,len(t),5)]))
