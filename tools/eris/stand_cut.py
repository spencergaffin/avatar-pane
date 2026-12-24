"""Takes the standing still apart: the water without anyone else in it, her hair, and she herself. `python stand_cut.py <still>` writes stand.npz where it is run; the still is 1808 by 1022 and is not in this repository."""
import sys, numpy as np, cv2
from scipy import ndimage as nd
f=cv2.imread(sys.argv[1]).astype(np.float32)/255; H,W=f.shape[:2]; Y,X=np.mgrid[0:H,0:W].astype(np.float32)
poly=lambda *Ps:cv2.fillPoly(np.zeros((H,W),np.uint8),[np.array(P,np.int32) for P in Ps],1).astype(bool)
fade=lambda m,k,s:np.clip(cv2.GaussianBlur(cv2.dilate(m.astype(np.float32),np.ones((k,k))),(0,0),s),0,1)[...,None]
body=poly([(540,376),(528,363),(523,363),(526,383),(533,398),(541,404),(546,418),(550,428),(549,445),(546,452),(520,462),(490,470),(470,475),(460,481),(453,495),(451,520),(450,560),(449,640),(448,700),(444,740),(437,780),(430,815),(424,850),(417,890),(412,930),(409,970),(410,1021),(666,1021),(665,945),(668,895),(660,870),(655,840),(650,800),(647,789),(652,789),(700,750),(725,722),(755,686),(738,630),(722,590),(705,550),(690,505),(680,480),(670,470),(655,466),(625,461),(600,455),(597,451),(610,440),(622,420),(632,400),(638,384),(641,372),(639,345),(636,336),(628,333),(613,336),(600,332),(580,329),(565,331),(553,338),(545,348),(541,358)])
body&=~poly([(496,600),(503,622),(515,640),(530,670),(535,688),(520,712),(505,730),(497,740),(491,740),(493,690),(494,640)])
body&=~poly([(672,603),(662,650),(650,690),(635,715),(632,725),(642,724),(646,737),(655,752),(663,759),(690,712),(700,690),(716,664),(703,640),(690,615),(678,600)])
# her hair: all but black
mx=cv2.GaussianBlur(f,(0,0),.8).max(2); near=poly([(560,130),(620,130),(715,190),(715,460),(700,470),(720,690),(640,760),(480,760),(420,790),(340,790),(270,680),(280,630),(420,540),(410,280),(480,180)])
dark=(mx<.185)&near&~body; dark=nd.binary_closing(dark,iterations=2); lab,n=nd.label(dark); size=nd.sum(dark,lab,range(1,n+1)); hair=np.isin(lab,[i+1 for i,s in enumerate(size) if s>60]); print('hair',int(hair.sum()),'parts',int((size>60).sum()))
# the loose strands too, which are thinner than that
loose=np.zeros((H,W),np.uint8)
for P,r in (([(603,192),(600,176),(601,160),(608,138)],3.2),([(692,206),(675,203),(655,206),(640,212)],3.6),([(450,293),(435,300),(420,318)],4),([(690,420),(700,437),(716,457)],3.4),([(400,632),(370,645),(330,651),(286,655)],4.5),([(425,650),(400,659),(355,669),(310,677)],3.6),([(672,615),(684,650),(702,684)],5)):
    P=np.array(P,float); t=np.linspace(0,len(P)-1,60); x,y=(np.interp(t,range(len(P)),P[:,k]) for k in (0,1))
    for n in range(60): cv2.circle(loose,(int(round(x[n]*8)),int(round(y[n]*8))),int(8*max(1.2,r*(1-n/70))),1,-1,cv2.LINE_8,3)
loose=(loose>0)&~body; hair|=loose
# no one else, and nothing else: water in their place, from beside or above them
g=f.copy(); edge=np.interp(Y[:,0],[0,330,400,560,700,800,1022],[1160,1160,1035,1030,975,922,912]).astype(np.float32)[:,None]; man=X>edge; cup=(X>62)&(X<202)&(Y>808)
beside=cv2.remap(f,np.where(man,2*edge-X,X).astype(np.float32),Y,cv2.INTER_LINEAR)
low=np.clip((Y-700)/200,0,1); up=cv2.remap(beside,X,Y-230,cv2.INTER_LINEAR); beside=np.where(man[...,None],beside*(1-low[...,None])+up*low[...,None],beside); beside=cv2.GaussianBlur(beside,(0,0),26,sigmaY=7); m=fade(man,5,22); g=g*(1-m)+beside*m
above=cv2.remap(f,X,Y-190,cv2.INTER_LINEAR); m=fade(cup,1,8); g=g*(1-m)+above*m
# and behind her
out=nd.binary_dilation(hair|body,iterations=6)|(Y>1011)|(Y<12)|(X<13); w=(~out).astype(np.float32); bg=np.zeros_like(f); left=np.ones((H,W),np.float32)
for s in (6,14,35,90,250):
    b=cv2.GaussianBlur(w,(0,0),s); q=cv2.GaussianBlur(g*w[...,None],(0,0),s)/np.maximum(b,1e-4)[...,None]; k=np.clip(b*3,0,1)*left; bg+=q*k[...,None]; left=left-k
bg/=np.maximum(1-left,1e-3)[...,None]; m=cv2.GaussianBlur(out.astype(np.float32),(0,0),2)[...,None]; bg=np.where(out[...,None],bg,g*(1-m)+bg*m)
veil=poly([(365,700),(395,681),(420,692),(448,665),(449,800),(425,800),(400,770),(372,725)]); v=fade(veil&nd.binary_dilation(hair,iterations=5),1,1.5); bg=bg*(1-v)+f[770,425]*v
me=f.copy(); me[1011:]=me[1010]; np.savez('stand.npz',bg=bg.astype(np.float16),me=me.astype(np.float16),hair=hair,body=body)
