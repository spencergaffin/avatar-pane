"""She stays as she is in the still (see cut.py); only her hair floats. `picture(w)` is one moment of the round, `w` from 0 to a whole turn."""
import numpy as np, cv2
from letters import soft, rim
from scipy.interpolate import PchipInterpolator
cv2.setNumThreads(1)
Z=np.load('cut.npz'); BG,ME=(Z[k].astype(np.float32) for k in ('bg','me')); hair,body=Z['hair'],Z['body']; H,W=hair.shape; TAU=2*np.pi; EYE=.38
Y,X=np.mgrid[0:H,0:W].astype(np.float32)
def light(a): return np.clip(a[...,1]*1.55-.12,0,1.1)
soft_=lambda a,k:cv2.GaussianBlur(a,(0,0),k); back=np.clip(BG[...,0]*.62+BG[...,1]*1.0-.13,0,.62); back=back*(.88-.40*soft(Y,690,800)); me=light(ME); me=me+.09*soft(ME[...,0],.28,.36)*(1-soft(ME[...,1],.17,.30))*(1-soft(ME[...,0],.46,.5)); blk=ME.max(2)
# her face, a little clearer than the size allows by itself: the whites of her eyes and her teeth bright, brows and lashes as broad as a character
pale=soft(ME[...,2],.60,.80)*soft(ME[...,1],.62,.80); face=np.zeros((H,W),np.float32); cv2.ellipse(face,(925,300),(165,215),-12,0,360,1,-1)
me=np.where(face>0,np.maximum(me,1.1*pale),me)
line=((blk<.16)&(face>0)&body).astype(np.uint8); line=cv2.dilate(line,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(5,7))); k=cv2.GaussianBlur(line.astype(np.float32),(0,0),1.2); me=me*(1-k*(1-soft(pale,.2,.6)))
# her eyes glow: all of each is light but its pupil, in the shadow of her brows; and they are a quarter larger
for (ex,ey),tilt in (((857,243),32),((1001,312),8)):
    lid=np.zeros((H,W),np.uint8); cv2.ellipse(lid,(ex,ey-6),(58,40),tilt,0,360,1,-1); me=me*(1-.28*soft_(lid.astype(np.float32),8)); e=np.zeros((H,W),np.uint8); cv2.ellipse(e,(ex,ey),(42,26),tilt,0,360,1,-1); red=((ME[...,2]>1.12*ME[...,0])&(ME[...,2]>.20))&(e>0); red=cv2.morphologyEx(red.astype(np.uint8),cv2.MORPH_CLOSE,np.ones((7,7))).astype(np.float32); red=soft_(red,1.); pup=np.zeros((H,W),np.uint8); cv2.ellipse(pup,(ex+(3 if tilt>9 else 0),ey+(4 if tilt>9 else 0)),(6,15),0,0,360,1,-1); one=me*(1-red)+1.1*red; one=one*(1-soft_(pup.astype(np.float32),1.))
    g=soft_(e.astype(np.float32),6); q=1+EYE*g; me=cv2.remap(one,(ex+(X-ex)/q).astype(np.float32),(ey+(Y-ey)/q).astype(np.float32),cv2.INTER_LINEAR)
# her hair: black, with the fine lines the still has in it; it goes on behind her
lum=ME.mean(2); fine=np.clip(cv2.GaussianBlur(lum,(0,0),1.6)-cv2.GaussianBlur(lum,(0,0),9),0,1)*cv2.erode(hair.astype(np.uint8),np.ones((9,9)))
strands=np.clip(soft_(fine,2.6)*22,0,.42)+np.clip(soft_(fine,11)*22,0,.10)
strands*=1-soft_(cv2.dilate(body.astype(np.float32),np.ones((41,41)))*((X>1030)&(Y>310)),3)
under=body&((Y<430)|((X<680)&(X>518+(Y-545)*.75)&(Y<720))); hh=np.where(Y<14,hair[14],(hair|under)).astype(np.float32); hh=cv2.GaussianBlur(hh,(0,0),1.); strands[:14]=strands[14]
bb=cv2.GaussianBlur(body.astype(np.float32),(0,0),.9)
X4,Y4=X[::8,::8],Y[::8,::8]; big=lambda a:cv2.warpAffine(a.astype(np.float32),np.float32([[.125,0,0],[0,.125,0]]),(W,H),flags=cv2.INTER_LINEAR|cv2.WARP_INVERSE_MAP,borderMode=cv2.BORDER_REPLICATE)
R0=np.array((1040.,185.)); dx,dy=X4-R0[0],(Y4-R0[1])*1.25; far=np.hypot(dx,dy)/600; ang=np.arctan2(dy,dx); nx,ny=-np.sin(ang),np.cos(ang)
FLOW=1.2
def drift(w):
    """Where each place of her hair has floated to: slow waves run out along it, more and more toward the ends, no two parts of it together."""
    a=soft(far,.18,1.25); long_=soft(far,1.05,1.45)
    side=np.sin(w-3.2*far+1.3*np.sin(ang))*1.+.2*np.sin(2*w-6.1*far+2.1*np.cos(ang)+1.1)
    out=.6*np.sin(w-2.*far+2.2*np.cos(ang)+2.)+.12*np.sin(2*w-4.*far+2*ang)
    m=FLOW*a*(38+34*long_)*(1+1.5*soft(X4,1080,1230)); # (what is on the right lies nearer to her, and would hardly stir)
    return m*(side*nx+out*np.cos(ang)), m*(side*ny+out*np.sin(ang))/1.25
SHIFT=46*soft(425-X,0,60)-46*soft(X-1395,0,40) # the two long strands, nearer to her, so that they are in the picture
# the five fingers that hang before her: down the middle of each from its knuckle to its tip, and half its breadth there. They stand a little farther apart than
# in the still, where only thin lines part them, and none is less than three characters wide
TIPS=[[(806,498,8),(778,522,13),(764,552,14),(754,586,10),(748,610,6),(743,634,1)],
 [(832,500,7),(822,528,8),(808,556,12),(812,592,15),(824,636,12),(838,676,7),(850,708,1)],
 [(866,512,4),(860,540,7),(849,574,11),(852,612,12),(860,648,9),(867,676,4),(871,694,1)],
 [(894,500,8),(886,534,9),(880,570,12),(887,608,11),(897,640,6),(904,664,1)],
 [(908,500,9),(920,530,13),(926,562,14),(926,594,12),(922,622,7),(916,648,1)]]
# without them: her breast in the shade of her hand, so that they stand before it, and the edge of her gown
DEEP,LIT,SHADE,LINE,WIDE=.24,.68,.31,6,7 # how light her skin is in their shade, and they themselves along each side; how broad the dark round each is, and the shadows between
dark=soft_((cv2.dilate(((me<.36)&(Y>470)&(Y<650)&(X<960)).astype(np.uint8),np.ones((WIDE,WIDE)))>0).astype(np.float32),1.5) # the shadows between them, as they are in the still
BREAST=np.array([(762,470),(800,498),(850,506),(895,506),(930,500),(950,545),(975,590),(990,640),(996,678),(970,680),(920,662),(893,645),(868,622),(850,614),(830,614),(808,625),(775,657),(740,675),(700,683),(682,681)],np.int32)
bare=me.copy(); zone=np.zeros((H,W),np.uint8); cv2.fillPoly(zone,[np.array([(800,498),(935,498),(935,720),(740,720),(735,560)],np.int32)],1); bare=np.where((zone>0)&(Y>512),.075,bare); c_=np.zeros((H,W),np.uint8); cv2.fillPoly(c_,[BREAST],1); c_=soft_(c_.astype(np.float32),1.2); bare=bare*(1-c_)+(DEEP*(1-dark)+.03*dark)*c_
hand=np.zeros((H,W),np.uint8); cv2.fillPoly(hand,[np.array([(745,425),(765,430),(800,465),(840,487),(870,498),(905,492),(918,505),(912,516),(890,511),(840,511),(812,505),(790,494),(765,466)],np.int32)],1); hand=soft_(hand.astype(np.float32),1.); bare=bare*(1-hand)+np.maximum(me,.6)*hand; me=bare.copy()
for P in TIPS:
    P=np.array(P,float); s=np.r_[0,np.cumsum(np.hypot(*np.diff(P[:,:2],axis=0).T))]; q=PchipInterpolator(s,P)(np.linspace(0,s[-1],60))
    # each is round: light along its left, in shade along its right, and where it comes out from under the hand
    edge,one,tone=(np.zeros((H,W),np.float32) for _ in range(3)); near=np.full((H,W),1e9,np.float32)
    for n,(x,y,r) in enumerate(q):
        x0_,x1_,y0_,y1_=int(x-26),int(x+27),int(y-26),int(y+27); gx,gy=X[y0_:y1_,x0_:x1_],Y[y0_:y1_,x0_:x1_]; dist=np.hypot(gx-x,gy-y); s=np.s_[y0_:y1_,x0_:x1_]
        edge[s]=np.maximum(edge[s],np.clip(r+LINE-dist+.5,0,1)); one[s]=np.maximum(one[s],np.clip(r-dist+.5,0,1))
        a_=q[min(n+1,len(q)-1)]-q[max(n-1,0)]; a_=a_[:2]/np.hypot(*a_[:2]); side=((gx-x)*-a_[1]+(gy-y)*a_[0])/max(r,3) # -1 at its right, 1 at its left
        k=dist<near[s]; near[s]=np.where(k,dist,near[s]); tone[s]=np.where(k,SHADE+(LIT-SHADE)*soft(side,-.75,.35)*(.55+.45*soft(np.float32(n),4,20)),tone[s])
    me=me*(1-edge)+.03*edge; me=me*(1-one)+tone*one
me=np.maximum(me*(1-hand),bare*hand)
warp=lambda a,x,y:cv2.remap(a,x.astype(np.float32),y.astype(np.float32),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
X0,W0,Y0,H0=222,1217,11,1002
# the water is there round about her alone, a little way past her hair, and thins out in wisps
reach=np.maximum.reduce([warp(hh,X-big(drift(w)[0]),Y-big(drift(w)[1])) for w in np.linspace(0,TAU,9)[:-1]]+[body.astype(np.float32)])>.5; reach=cv2.morphologyEx(reach.astype(np.uint8),cv2.MORPH_OPEN,np.ones((61,61)))>0
away_=cv2.distanceTransform((~reach).astype(np.uint8),cv2.DIST_L2,5); rng=np.random.default_rng(8)
wisps=sum(a*cv2.resize(rng.standard_normal((n,int(n*1.6))).astype(np.float32),(W,H),interpolation=cv2.INTER_CUBIC) for a,n in ((30,5),(17,12),(9,26)))
CLOUD=(1-soft(soft_(away_,40)+wisps,150,360))*soft(np.minimum(X-X0,X0+W0-X)+.7*wisps,-25,75)*soft(Y0+H0-Y+1.1*wisps,-45,62)*soft(Y-Y0+.6*wisps,-45,30)
# (and it is round, not as square as the box)
CLOUD*=1-soft((np.abs((X-X0)/W0*2-1)**3.4+np.abs((Y-Y0)/H0*2-.95)**3.4)**(1/3.4)-.0016*wisps,.97,1.17)
back=back*CLOUD; back=np.where(back>.20,.20+(back-.20)*.35,back) # (no brighter than the light signs, which do not fly: see `behind`)
def picture(w):
    ax,ay=map(big,drift(w)); c=np.s_[:,X0:X0+W0]; x,y=(X-ax-SHIFT)[c],(Y-ay)[c]; h=np.zeros((H,W),np.float32); l=h.copy(); h[c]=warp(hh,x,y); l[c]=warp(strands,x,y)
    v=back*(1-h)+l*h
    # between her and what is behind her, a dark edge
    v=v*(1-EDGE*(1-bb)); return (v*(1-bb)+me*bb)[Y0:Y0+H0,X0:X0+W0]
EDGE=np.clip(cv2.GaussianBlur(cv2.dilate(body.astype(np.float32),np.ones((9,9))),(0,0),3),0,1)*.9
def glance(q):
    """She rolls her eyes: how she looks once they are so far up, `q` from 0 to 1. They go round by the side and up under half-shut lids, and leave the white of her eyes below. (`picture` has her hair; it is her alone that differs.)"""
    global me
    was=me; new=me.copy(); k=min(1,q*3)
    for (ex,ey),tilt,side in (((857,243),32,1),((1001,312),8,1)):
        t=np.radians(tilt); u=(X-ex)*np.cos(t)+(Y-ey)*np.sin(t); v=(X-ex)*np.sin(t)-(Y-ey)*np.cos(t); wide=np.clip(1-np.abs(u/WHITE[0])**2.2,0,1); flat=np.clip(1-np.abs(u/WHITE[0])**4,0,1) # along each eye, and up from its middle
        lid=WHITE[2]-3*k; eye=soft_(((v>-WHITE[1]*wide)&(v<lid*flat)).astype(np.float32),1.); far=soft_(((np.abs(u)<WHITE[0]+10)&(v>-WHITE[1]*wide-7)&(v<lid*flat+9)).astype(np.float32),2.)
        a=np.pi*.5*q; iu,iv=side*(12*np.sin(2*a)+5*q),-3+14*(1-np.cos(a)); iris=soft_((np.hypot(u-iu,v-iv)<9+9*k).astype(np.float32),1.)
        new=new*(1-far)+.10*far; new=new*(1-eye)+1.1*eye; new=new*(1-iris*eye)
    me=was*(1-k)+new*k; out=picture(FROM_); me=was; return out
WHITE,FROM_=(50,21,14),0. # half the length of her eye, how far it goes down, and up to the lid
def hers(C,R):
    """The places of the grid where she is, or is not, for the water behind her."""
    return cv2.resize(bb[Y0:Y0+H0,X0:X0+W0],(C,R),interpolation=cv2.INTER_AREA)>.5
cloud=lambda:tuple(a[Y0:Y0+H0,X0:X0+W0] for a in (CLOUD,(reach&~body).astype(np.float32),body.astype(np.float32)))
