"""The first still in light and shade, as the scene takes it (see ../cut.py): `python base.py`, where cut.npz lies, writes plate.npz."""
import sys, os; sys.path.insert(1, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import numpy as np, cv2
from letters import soft, rim
from scipy.interpolate import PchipInterpolator
cv2.setNumThreads(1)
Z=np.load('cut.npz'); BG,ME=(Z[k].astype(np.float32) for k in ('bg','me')); hair,body=Z['hair'],Z['body']; H,W=hair.shape; TAU=2*np.pi; EYE=0
Y,X=np.mgrid[0:H,0:W].astype(np.float32)
def light(a): return np.clip(a[...,1]*1.55-.12,0,1.1)
soft_=lambda a,k:cv2.GaussianBlur(a,(0,0),k); back=np.clip(BG[...,0]*.62+BG[...,1]*1.0-.13,0,.62); back=back*(.88-.40*soft(Y,690,800)); me=light(ME); me=me+.09*soft(ME[...,0],.28,.36)*(1-soft(ME[...,1],.17,.30))*(1-soft(ME[...,0],.46,.5)); blk=ME.max(2)
# her face, a little clearer than the size allows by itself: the whites of her eyes and her teeth bright, brows and lashes as broad as a character
pale=soft(ME[...,2],.60,.80)*soft(ME[...,1],.62,.80); face=np.zeros((H,W),np.float32); cv2.ellipse(face,(925,300),(165,215),-12,0,360,1,-1)
me=np.where(face>0,np.maximum(me,1.1*pale),me)
line=((blk<.16)&(face>0)&body).astype(np.uint8); line=cv2.dilate(line,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(5,7))); k=cv2.GaussianBlur(line.astype(np.float32),(0,0),1.2); me=me*(1-k*(1-soft(pale,.2,.6)))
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

np.savez('plate.npz',me=me.astype(np.float32),back=back.astype(np.float32),body=body,hair=hair)
