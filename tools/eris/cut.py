"""Takes a still apart: the water without anyone in front of it, her hair, and she herself. `python cut.py <still> <the clip it is from>` writes cut.npz where it is run; the still is 1808 by 1022, and neither of them is in this repository."""
import sys, numpy as np, cv2
from scipy import ndimage as nd
STILL,CLIP=sys.argv[1:3]
f=cv2.imread(STILL).astype(np.float32)/255; H,W=f.shape[:2]; Y,X=np.mgrid[0:H,0:W]; mx=f.max(2)
poly=lambda P:cv2.fillPoly(np.zeros((H,W),np.uint8),[np.array(P,np.int32)],1).astype(bool)
she=poly([(745,300),(748,220),(775,200),(800,215),(815,170),(860,140),(920,128),(985,150),(1030,182),(1062,200),(1070,260),(1060,300),(1048,345),(1068,352),(1082,395),(1106,440),(1088,470),(1140,620),(1180,705),(1218,800),(1216,850),(1200,915),(1180,922),(1100,885),(1060,840),(1000,760),(985,790),(880,838),(830,885),(730,908),(588,888),(560,910),(475,934),(448,830),(465,740),(492,705),(520,575),(545,490),(575,395),(605,345),(645,326),(700,340),(775,370)])
dark=(mx<.17)&(Y>9)&(Y<620); dark&=~poly([(800,250),(812,185),(860,150),(985,165),(1062,215),(1066,300),(1040,335),(950,470),(800,470)])
dark=nd.binary_closing(np.pad(dark,20,mode='edge'),iterations=9)[20:-20,20:-20]; lab,n=nd.label(dark); size=nd.sum(dark,lab,range(1,n+1)); keep=[lab[100,600],lab[200,1350]]+[lab[y,x] for y,x in ((200,215),(300,1450),(150,1440))]; print('hair parts',keep,[int(size[k-1]) if k else 0 for k in keep])
hair=np.isin(lab,[k for k in set(keep) if k]); hair&=~(nd.binary_erosion(she,iterations=14)); body=she&~hair
man=nd.binary_dilation(poly([(1240,525),(1300,525),(1335,600),(1362,770),(1330,780),(1320,960),(1330,1014),(1215,1014),(1210,960),(1225,780),(1212,740),(1190,700),(1168,785),(1165,740),(1200,600)]),iterations=6); cup=nd.binary_dilation(poly([(75,820),(195,820),(195,975),(75,975)]),iterations=4)
frame=(X<11)|(X>1796)|(Y<11)|(Y>1012)
# what is behind her and the others: smooth, from round about, with the water's own ripples
out=nd.binary_dilation(hair|body|man|cup|frame,iterations=5); w=(~out).astype(np.float32); bg=np.zeros_like(f); left=np.ones((H,W),np.float32)
for s in (8,20,50,120,300):
    b=cv2.GaussianBlur(w,(0,0),s); q=cv2.GaussianBlur(f*w[...,None],(0,0),s)/np.maximum(b,1e-4)[...,None]; k=np.clip(b*3,0,1)*left; bg+=q*k[...,None]; left=left-k
bg/=np.maximum(1-left,1e-3)[...,None]; import subprocess
p=subprocess.run(['ffmpeg','-v','error','-ss','1','-i',CLIP,'-t','4','-vf','fps=3','-f','rawvideo','-pix_fmt','bgr24','-'],capture_output=True).stdout; pl=np.median(np.frombuffer(p,np.uint8).reshape(-1,H,W,3),0).astype(np.float32)/255
rip=pl-cv2.GaussianBlur(pl,(0,0),30); rip[nd.binary_dilation(cup|man,iterations=12)|((X>470)&(X<930))|((X>1090)&(X<1400)&(Y>470))]=0; rip=cv2.GaussianBlur(rip,(0,0),1.5); bg=np.clip(bg+rip*.9,0,1); m=cv2.GaussianBlur(out.astype(np.float32),(0,0),3)[...,None]; bg=np.where(out[...,None],bg,f*(1-m)+bg*m)
# her elbow where his hand lay over it
skin=f[840,1130]; me=f.copy(); over=man&body; me[over]=skin; me[body&(X>1172)&(Y>690)]=skin
np.savez('cut.npz',bg=bg.astype(np.float16),me=me.astype(np.float16),hair=hair,body=body,f=f.astype(np.float16))
