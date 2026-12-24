"""She stands as she does in the still (see stand_cut.py); only her hair floats. `picture(w)` is one moment of the round, as in move.py."""
import numpy as np, cv2
from letters import soft, rim
cv2.setNumThreads(1)
Z=np.load('stand.npz'); BG,ME=(Z[k].astype(np.float32) for k in ('bg','me')); hair,body=Z['hair'],Z['body']; H,W=hair.shape; TAU=2*np.pi
Y,X=np.mgrid[0:H,0:W].astype(np.float32); soft_=lambda a,k:cv2.GaussianBlur(a.astype(np.float32),(0,0),k)
X0,W0,Y0,H0=43,1040,157,857 # (her eyes come to lie in the middle of a row of characters)
back=np.clip(BG[...,0]*.62+BG[...,1]*1.0+BG[...,2]*.40-.15,.10,.62); back=back*(.74-.18*soft(Y,760,1010)); back=np.where(back>.22,.22+(back-.22)*.36,back) # (no brighter than the light signs, which do not fly: see `behind`)
# her skin a middle tone, in shade a third of that; her gown darker, its folds nearly black
me=np.interp(ME[...,1],[0,.03,.086,.115,.133,.20,.37,.50],[.05,.06,.20,.24,.32,.46,.68,.76]).astype(np.float32)
# her face, a little clearer than the size allows by itself: brows, eyes, nose and mouth larger, brows and lashes as broad as a character
def larger(a,x,y,rx,ry,q,tilt=0):
    t=np.radians(tilt); u,v=(X-x)*np.cos(t)+(Y-y)*np.sin(t),(Y-y)*np.cos(t)-(X-x)*np.sin(t); g=1-soft(np.hypot(u/rx,v/ry),.55,1.); k=1+q*g
    return cv2.remap(a,(x+(X-x)/k).astype(np.float32),(y+(Y-y)/k).astype(np.float32),cv2.INTER_LINEAR)
poly=lambda P:cv2.fillPoly(np.zeros((H,W),np.uint8),[np.round(np.array(P)*8).astype(np.int32)],1,cv2.LINE_8,3).astype(np.float32)
def line(P,r):
    m=np.zeros((H,W),np.uint8); cv2.polylines(m,[np.round(np.array(P)*8).astype(np.int32)],0,1,r,cv2.LINE_8,3); return m.astype(np.float32)
def put(m,tone,k=.9):
    global me; m=np.clip(soft_(m,k),0,1); me=me*(1-m)+tone*m
FACE=dict(brow=.06,lid=.54,white=1.1,iris=.92,lip=.12,teeth=1.05,nose=.30)
BROWS=[[(541,369),(548,361),(557,359),(568,363),(579,369),(588,373)],[(596,374),(602,369),(613,361),(624,355),(633,359),(641,369)]]
EYES=[[(543,373),(552,373),(563,376),(575,382),(569,386),(559,386),(549,382)],[(604,383),(615,377),(626,374),(637,373),(633,381),(624,386),(612,387)]]
fc=poly([(541,331),(565,328),(600,329),(642,330),(642,400),(610,445),(597,452),(560,452),(552,440),(545,405)])*body
put(poly([(541,373),(548,361),(560,359),(570,364),(588,373),(588,379),(574,381),(556,374)])*fc,FACE['lid']); put(poly([(597,373),(612,362),(625,355),(633,359),(641,372),(634,375),(616,379),(604,383),(597,381)])*fc,FACE['lid'])
for B in BROWS: put(line(B,5)*fc,FACE['brow'],.6)
for E,x in zip(EYES,(561,620)):
    e=poly(E); put(np.maximum(cv2.dilate(e,np.ones((3,3)))-(Y>383),0),.12,.6); put(e,FACE['white'],.5); i=np.zeros((H,W),np.float32); cv2.ellipse(i,(int(x*8),int(380*8)),(3*8,56),0,0,360,1,-1,cv2.LINE_8,3); put(i*e,FACE['iris'],.5)
put(line([(586,411),(593,417),(600,411)],3),FACE['nose'],.8)
put(poly([(565,425),(580,424),(590,426),(600,424),(612,426),(604,440),(590,446),(576,441)]),FACE['lip'],.8); put(poly([(580,428),(601,428),(596,435),(585,435)]),FACE['teeth'],.5)
# her hair: black, with the fine lines the still has in it; it goes on behind her
lum=ME.mean(2); fine=np.clip(cv2.GaussianBlur(lum,(0,0),1.2)-cv2.GaussianBlur(lum,(0,0),7),0,1)*cv2.erode(hair.astype(np.uint8),np.ones((7,7)))
strands=np.clip(soft_(fine,3.0)*26,0,.30)+np.clip(soft_(fine,8)*22,0,.08)
under=body&(((Y<468)&(X>450))|((X>440)&(X<560)&(Y<735))|((X>640)&(X<700)&(Y<735)&(X<700-(Y-600)*.3)))
hh=soft_((hair|under),3.6); bb=soft_(body,.8)
EDGE=np.clip(soft_(cv2.dilate(body.astype(np.float32),np.ones((7,7))),2.5),0,1)*.9
sm=lambda a:a[::8,::8]; X4,Y4=sm(X),sm(Y); big=lambda a:cv2.warpAffine(a.astype(np.float32),np.float32([[.125,0,0],[0,.125,0]]),(W,H),flags=cv2.INTER_LINEAR|cv2.WARP_INVERSE_MAP,borderMode=cv2.BORDER_REPLICATE)
def drift(w):
    """Where each place of her hair has floated to: slow waves run down it, more and more toward the ends, no two parts of it together; what stands up from her crown sways a little, too."""
    down=np.clip((Y4-300)/350,0,1.3); a=soft(down,-.05,.95)*(.8+.6*soft(down,.7,1.25)); crown=.55*soft(250-Y4,0,75)*soft(X4,560,610); out=soft(np.abs(X4-560),90,220)
    p=3.0*down+.006*(X4-560); side=np.sin(w-p)+.45*np.sin(2*w-1.9*p+1.1)+.2*np.sin(3*w-2.6*p+.4); lift=.5*np.sin(w-.8*p+2.)+.25*np.sin(2*w-1.4*p)
    far=44*a*(1+.55*out); away=np.tanh((X4-575)/45); near=1-.6*soft(X4,600,640)*soft(Y4,440,560) # it stays spread to both sides, as in the still, and does not hide behind her
    far=far*near; return far*(.6*side+.42*away)+34*crown*np.sin(w-(250-Y4)/70+.8),far*lift*.8+8*crown*np.sin(2*w+1.)
warp=lambda a,x,y:cv2.remap(a,x.astype(np.float32),y.astype(np.float32),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
# the water is there round about her alone, as far as her hair floats, and thins out in wisps
reach=np.maximum.reduce([warp(soft_(hair,2),X-big(drift(w)[0]),Y-big(drift(w)[1])) for w in np.linspace(0,TAU,9)[:-1]]+[body.astype(np.float32)])>.3; reach|=((X-525)/215)**2+((Y-545)/300)**2<1 # (and with no notch at her shoulders)
away_=cv2.distanceTransform((~reach).astype(np.uint8),cv2.DIST_L2,5); rng=np.random.default_rng(5)
wisps=sum(a*cv2.resize(rng.standard_normal((n,int(n*1.1))).astype(np.float32),(W,H),interpolation=cv2.INTER_CUBIC) for a,n in ((26,6),(15,13),(8,27)))
back=back*.92*(1-soft(soft_(away_,45)+wisps,5,165))*soft(Y-Y0+.6*wisps,-12,62)*soft(Y0+H0-Y+.8*wisps,-20,90)
def picture(w):
    ax,ay=map(big,drift(w)); c=np.s_[Y0:Y0+H0,X0:X0+W0]; x,y=(X-ax)[c],(Y-ay)[c]; h=warp(hh,x,y); l=warp(strands,x,y)
    v=back[c]*(1-h)+l*h; v=v*(1-EDGE[c]*(1-bb[c])); return v*(1-bb[c])+me[c]*bb[c]
def eyes(C,R):
    """The places of the grid where her eyes are, as [row, column, how many]."""
    m=np.zeros((H,W),np.float32)
    for E in EYES: m=np.maximum(m,poly(E))
    m=larger(larger(m,561,373,33,27,.34),619,372,33,27,.34)[Y0:Y0+H0,X0:X0+W0]; m=cv2.resize(m,(C,R),interpolation=cv2.INTER_AREA)>.33; out=[]
    for r in np.where(m.any(1))[0]:
        c=np.where(m[r])[0]
        for run in np.split(c,np.where(np.diff(c)>1)[0]+1): out.append([int(r),int(run[0]),len(run)])
    return out
def hers(C,R):
    """The places of the grid where she is, or is not, for the water behind her."""
    return cv2.resize(bb[Y0:Y0+H0,X0:X0+W0],(C,R),interpolation=cv2.INTER_AREA)>.5
