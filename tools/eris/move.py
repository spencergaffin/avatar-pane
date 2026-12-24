"""She stays as she is in the still (see cut.py); only her hair floats, and her fingers drum. `picture(w)` is one moment of the round, `w` from 0 to a whole turn."""
import numpy as np, cv2
from letters import soft, rim
def bump(w,at,wide): d=(w-at+np.pi)%(2*np.pi)-np.pi; return float(np.exp(-(d/wide)**2))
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
def drift(w):
    """Where each place of her hair has floated to: slow waves run out along it, more and more toward the ends, no two parts of it together."""
    a=soft(far,.18,1.25); long_=soft(far,1.05,1.45)
    side=np.sin(w-3.2*far+1.3*np.sin(ang))*1.+.5*np.sin(2*w-6.1*far+2.1*np.cos(ang)+1.1)+.22*np.sin(3*w-9*far+3*ang)
    out=.6*np.sin(w-2.*far+2.2*np.cos(ang)+2.)+.3*np.sin(2*w-4.*far+2*ang)
    m=a*(50+46*long_); return m*(side*nx+out*np.cos(ang)), m*(side*ny+out*np.sin(ang))/1.25
SHIFT=46*soft(425-X,0,60)-46*soft(X-1395,0,40) # the two long strands, nearer to her, so that they are in the picture
# her fingers: from where they bend to their tips, how broad, which way
F=[((1003,385),(1066,356),13,-1),((985,425),(1103,440),17,-1),((1005,468),(1080,532),17,-1)]
# the five that hang before her: each its own shape, from its knuckle to its tip
TIPS=[((800,498),(747,622),[(812,503),(790,520),(775,545),(762,585),(748,622),(742,590),(743,550),(750,525),(765,507),(790,495)]),
 ((906,500),(911,640),[(894,503),(902,524),(915,545),(922,575),(918,610),(909,640),(928,604),(938,568),(933,545),(920,518),(908,500)]),
 ((864,508),(865,688),[(857,508),(852,548),(836,590),(835,612),(848,650),(865,688),(865,655),(861,612),(860,580),(868,545),(872,508)]),
 ((889,508),(895,662),[(881,508),(877,540),(864,590),(865,612),(880,642),(895,662),(891,630),(886,590),(887,560),(892,535),(898,512)]),
 ((830,508),(851,702),[(822,508),(812,540),(799,555),(800,590),(814,640),(834,680),(851,702),(852,680),(844,645),(834,608),(828,575),(831,545),(840,508)])]
ORDER=[3.6,-.6,1.2,.3,2.2] # which of them comes when, as they drum
# without them: her breast in the shade of her hand, so that they stand before it, and the edge of her gown
BREAST=np.array([(762,470),(800,498),(850,506),(895,506),(930,500),(950,545),(975,590),(990,640),(996,678),(970,680),(920,662),(893,645),(868,622),(850,614),(830,614),(808,625),(775,657),(740,675),(700,683),(682,681)],np.int32)
bare=me.copy(); zone=np.zeros((H,W),np.uint8); cv2.fillPoly(zone,[np.array([(800,498),(935,498),(935,720),(740,720),(735,560)],np.int32)],1); bare=np.where((zone>0)&(Y>512),.075,bare); c_=np.zeros((H,W),np.uint8); cv2.fillPoly(c_,[BREAST],1); c_=soft_(c_.astype(np.float32),1.2); bare=bare*(1-c_)+(.17+.12*soft(Y,520,670)+.10*soft(np.abs(X-868),50,120))*c_
hand=np.zeros((H,W),np.uint8); cv2.fillPoly(hand,[np.array([(745,425),(765,430),(800,465),(840,487),(870,498),(905,492),(918,505),(912,516),(890,511),(840,511),(812,505),(790,494),(765,466)],np.int32)],1); hand=soft_(hand.astype(np.float32),1.); bare=bare*(1-hand)+np.maximum(me,.6)*hand; me=bare
def smooth(P,n=9):
    P=np.array(P,float); a,b,c,d=(np.roll(P,k,0)[:,None] for k in (1,0,-1,-2)); t=np.linspace(0,1,n,endpoint=False)[None,:,None]; return (.5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3)).reshape(-1,2)
TIPS=[(np.array(a,float),np.array(b,float),smooth(P)) for a,b,P in TIPS]
def drum(j,w):
    "Three times in a round they drum, one finger after the other, not alike; in between they only stir."
    return min(1.,bump(w,1.0+.15*j,.21)+.8*bump(w,1.75+.14*j,.19)+bump(w,4.5-.17*j,.24))
def hanging(m,b,w):
    for (a,e,P),j in zip(TIPS,ORDER):
        u=e-a; L=np.hypot(*u); u=u/L; n=np.array((-u[1],u[0])); q=P-a; t=q@u; k=np.clip(t/L,0,1.05); z=q@n; g=drum(j,w)
        t2=t*(1-.40*g*k); an=(.085*np.sin(w+.9*j)+.05*np.sin(2*w-1.3*j)-.30*g)*k; Q=a+np.stack([u[0]*t2+n[0]*z,u[1]*t2+n[1]*z],1); d=Q-a; Q=a+np.stack([d[:,0]*np.cos(an)-d[:,1]*np.sin(an),d[:,0]*np.sin(an)+d[:,1]*np.cos(an)],1); I=[np.round(Q*16).astype(np.int32)]
        cv2.polylines(m,I,True,.03,9,cv2.LINE_AA,4); cv2.fillPoly(m,I,.80,cv2.LINE_AA,4)
def bend(i,w):
    """How far a finger has bent: now and then they drum, one after the other, and in between they never quite rest."""
    j=i; o=2.1
    return .10*np.sin(2*w-.8*j+o)+.36*bump(w,1.2+o+.17*j,.17)+.30*bump(w,1.95+o+.17*j,.17)+.34*bump(w,4.3+o*.5+.17*j,.2)
def fingers(w):
    PX,PY=X[320:740:4,700:1160:4],Y[320:740:4,700:1160:4]; vx=np.zeros(PX.shape,np.float32); vy=vx.copy(); s=vx.copy()
    for i,(a,b,wide,way) in enumerate(F):
        a,b=np.array(a,float),np.array(b,float); L=np.hypot(*(b-a)); u=(b-a)/L; px,py=PX-a[0],PY-a[1]; t=(px*u[0]+py*u[1])/L; q=np.abs(-px*u[1]+py*u[0]); k=np.exp(-(q/wide)**2)*soft(t,.02,.5)*(1-soft(t,1.05,1.35)); an=bend(i,w)*way*np.clip(t,0,1.1)
        # it swings about its knuckle, and draws in a little as it lifts
        gx,gy=-py*an-px*.45*np.abs(an),px*an-py*.45*np.abs(an); vx+=k*gx; vy+=k*gy; s+=k
    s=np.maximum(s,1); up=lambda a:cv2.warpAffine((a/s).astype(np.float32),np.float32([[.25,0,0],[0,.25,0]]),(460,420),flags=cv2.INTER_LINEAR|cv2.WARP_INVERSE_MAP,borderMode=cv2.BORDER_REPLICATE); return up(vx),up(vy)
warp=lambda a,x,y:cv2.remap(a,x.astype(np.float32),y.astype(np.float32),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
X0,W0,Y0,H0=222,1217,11,1002
def picture(w):
    ax,ay=map(big,drift(w)); c=np.s_[:,X0:X0+W0]; x,y=(X-ax-SHIFT)[c],(Y-ay)[c]; h=np.zeros((H,W),np.float32); l=h.copy(); h[c]=warp(hh,x,y); l[c]=warp(strands,x,y)
    v=back*(1-h)+l*h
    fx,fy=fingers(w); x0,x1,y0,y1=700,1160,320,740; x,y=X[y0:y1,x0:x1]-fx,Y[y0:y1,x0:x1]-fy; m,b=me.copy(),bb.copy(); m[y0:y1,x0:x1]=warp(me,x,y); b[y0:y1,x0:x1]=warp(bb,x,y)
    hanging(m,b,w); m=np.maximum(m*(1-hand),me*hand)
    # between her and what is behind her, a dark edge
    v=v*(1-EDGE*(1-b)); return (v*(1-b)+m*b)[Y0:Y0+H0,X0:X0+W0]
EDGE=np.clip(cv2.GaussianBlur(cv2.dilate(body.astype(np.float32),np.ones((9,9))),(0,0),3),0,1)*.9
def cells(v,C,R):
    return np.clip(cv2.resize(v,(C*3,R*5),interpolation=cv2.INTER_AREA),0,1.05).astype(np.float32)*rim((R*5,C*3),14,12).astype(np.float32)
