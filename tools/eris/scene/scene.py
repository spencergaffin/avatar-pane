"""The scene: what she does when. One round: she looks at you as in the first still, speaks, laughs, speaks again, and comes to rest just as she was. Seconds."""
import numpy as np
from act import LOCAL,KEYS
FPS,ROUND,ROUNDS=30,168,4; N=ROUND*ROUNDS; END=N/FPS
FACES=[(0,224),(4.3,224),(5.2,1017),(6.6,1017),(7.5,1250),(8.6,1250),(9.4,1366),(10.2,1366),(11.1,1548),(12.3,1548),(12.9,1598),(14.3,1598),(15.1,1656),(16.4,1656),(17.2,1712),(18.5,1712),(19.3,1132),(20.2,1132),(21.1,224),(END,224)]
POSE={224:(0,0,0),1017:(-6,-7,-12),1250:(-10,-10,-22),1366:(-7,6,-16),1548:(-20,-16,-18),1598:(-15,-12,-32),1656:(-6,-2,-4),1712:(-10,-10,-10),1132:(6,5,-4)}
S,C,O,A,W,E,M,I=224,204,200,1250,1598,1656,1712,1017
MOUTHS=[(0,S),(4.4,S),(4.75,M),(5.2,I),(5.55,A),(5.75,C),(5.98,O),(6.22,E),(6.42,C),(6.62,A),(6.85,I),(7.4,M),(7.75,O),(7.95,C),(8.2,1366),(8.45,A),(8.62,M),(8.85,O),(9.1,E),(9.45,C),(9.7,1366),(9.95,A),(10.2,I),
 (10.7,1548),(12.4,1548),(12.75,W),(13.05,1366),(13.3,W),(13.55,1366),(13.8,W),(14.2,1548),(14.8,E),(15.3,C),(15.55,O),(15.8,A),(16.0,C),(16.22,1366),(16.5,E),(17.1,M),(18.0,M),(18.3,A),(18.5,C),(18.72,O),(18.95,I),(19.4,1132),(20.3,1132),(21.2,S),(END,S)]
NODS=[(0,0),(5.,0),(5.6,5),(6.0,-3),(6.6,3),(7.7,-5),(8.2,5),(8.8,-3),(9.5,4),(10.6,0),(12.7,-4),(13.05,5),(13.3,-4),(13.55,5),(13.8,-3),(14.5,0),(15.5,5),(15.9,-2),(16.3,4),(17.,0),(18.3,3),(18.7,-3),(19.2,0),(END,0)]
BLINKS=[2.3,5.0,7.35,10.75,15.0,17.05,20.75]
def smooth(a,s):
    k=np.arange(-40,41); g=np.exp(-k*k/2/s/s); g/=g.sum(); p=np.concatenate([a[-40:],a,a[:40]]); return np.apply_along_axis(lambda v:np.convolve(v,g,'valid'),0,p)
def track(T,val,s):
    t=np.arange(N)/FPS; q=np.array([np.ravel(val(k)) for _,k in T],float); x=[a for a,_ in T]; return smooth(np.stack([np.interp(t,x,q[:,i]) for i in range(q.shape[1])],1),s)
flat=lambda n:np.concatenate([LOCAL[n][k].ravel() for k in KEYS]+[[LOCAL[n]['wide']]])
SIZES=[len(LOCAL[224][k]) for k in KEYS]
def open_(v):
    out={}; i=0
    for k,n in zip(KEYS,SIZES): out[k]=v[i:i+2*n].reshape(n,2); i+=2*n
    out['wide']=v[-1]; return out
F_=track(FACES,flat,4.5); M_=track(MOUTHS,flat,1.7); P_=track(FACES,lambda n:POSE[n],7.); D_=track(NODS,lambda v:[v],3.)[:,0]
P_=np.roll(P_,2,0) # her head is a little later than her eyes
t=np.arange(N)/FPS; busy=smooth(((t>5)&(t<20.4)).astype(float)[:,None],14)[:,0]; P_[:,0]+=busy*(1.6*np.sin(2*np.pi*t/3.7)+.9*np.sin(2*np.pi*t/2.3+1)); P_[:,1]+=busy*(4*np.sin(2*np.pi*t/4.3+.5)); P_[:,2]+=D_+busy*2.*np.sin(2*np.pi*t/3.1)
L_=np.ones(N)
for b in BLINKS:
    d=(t-b); L_*=1-.97*np.where(d<0,np.exp(-(d/.055)**2),np.exp(-(d/.085)**2))
still=np.abs(P_).max(1)<.35; P_[still]=0
def at(i):
    f=open_(F_[i]); m=open_(M_[i]); c=f['mo'].mean(0)-m['mo'].mean(0); m={**m,'mo':m['mo']+.8*c,'te':m['te']+.8*c}; gap=np.hypot(*(m['te'][3]-m['te'][1])); return dict(f=f,mo=m,lids=float(L_[i]),pose=tuple(float(x) for x in P_[i]),jaw=float(np.clip((gap-22)*.45,0,16)))
