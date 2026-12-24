"""Each still that a face is made of: which drawing of the film, what of it is to be seen (left, top, height, at half its size), her eyes; and the water behind her."""
import cv2,numpy as np,sys
from parts import *; from letters import signs,written,cells
from clean import load,him; import pickle
from multiprocessing import Pool
A={k:v for k,v in np.load('A1.npz').items()}; DA=list(A['D']); M0=np.load('A0.npz')['M']; B=pickle.load(open('w.pkl','rb'))[0]
SIL=[(250,286),(262,252),(285,246),(340,255),(360,262),(384,262),(392,300),(500,300),(510,266),(526,275),(528,300),(524,340),(518,380),(514,420),(512,460),(514,511),(270,511),(273,450),(282,390),(290,320)]
def gownA(i):
    import clean; m=np.zeros((H,W),np.uint8); cv2.fillPoly(m,[np.array([(349,352),(419,339),(470,377),(482,390),(480,420),(472,440),(455,455),(425,463),(413,485),(410,511),(338,511),(343,420),(345,380)],np.int32)],1); m=nd.binary_dilation(m,iterations=5); return clean.get(m,B[i])>.5
G22=[(265,275),(305,290),(305,312),(300,330),(297,355),(305,375),(310,390),(314,420),(317,450),(314,511),(200,511),(205,470),(225,440),(235,410),(250,390),(255,370),(245,350),(235,325),(228,305),(234,292)]
P={18:(1017,152,28,400),19:(1075,250,60,400),20:(1132,215,75,400),22:(1250,122,150,250),24:(1366,132,4,310),27:(1541,-8,6,500),28:(1598,-8,6,500),29:(1656,30,40,345),30:(1712,-28,6,345)}
import os; SKIN=float(os.environ.get('SKIN','.71')); SHADE_=float(os.environ.get('SH','.2'))
EYES={22:[(255.5,219,7.6,3.3,8,(256,219)),(280.5,219,7.4,3.3,-8,(280,219))],24:[(329,142,10.5,4.1,10,(331,142)),(362,145.5,7.6,3.7,0,(362,145.5))],
 29:[(230,144,12,4.7,22,(233,145.5)),(276.5,147,8.6,4.4,-32,(278,147))],30:[(136,89,13,5.2,15,(139,89)),(187.5,88,8.8,4.7,-42,(188,88))]} # (as large as they are drawn)
def frame(k):
    n,x0,y0,h=P[k]; w=h*1.2126
    if k in (18,19,20):
        i=DA.index(n); f=A['F'][i].astype(np.float32); gone=np.zeros((H,W),bool); gown=gownA(i); th=h/250; man_=M0[i]
    else: f=load(n); gone=him(n); q=g_(f[...,0],1)>.2; gone|=(X>{27:566,28:590,29:436}.get(k,2000))&(q if k<29 else True); gone=man_=gone; gown=poly(G22) if k==22 else (X>228) if k==24 else None; th=h/250
    me,hair,body,st,eyes=parts(f,gone,None,gown,w/184,EYES.get(k),k in(27,28),man_ if k<21 else None)
    bg=water(f,man_|((X>535)&(Y>290)) if k<21 else man_,hair,body); return f,me,hair,body,st,bg,(x0,y0,w,h)
def cloudof(reach,box,seed=8):
    '''The water is there round about her alone, a little way past her hair, and thins out in wisps (all in the box's own places).'''
    reach=cv2.morphologyEx(reach.astype(np.uint8),cv2.MORPH_OPEN,np.ones((19,19)))>0; h,w=reach.shape; y,x=np.mgrid[0:h,0:w].astype(np.float32); a=cv2.distanceTransform((~reach).astype(np.uint8),cv2.DIST_L2,5); rng=np.random.default_rng(seed); k=w/1217
    wi=k*sum(q*cv2.resize(rng.standard_normal((n,int(n*1.6))).astype(np.float32),(w,h),interpolation=cv2.INTER_CUBIC) for q,n in ((30,5),(17,12),(9,26)))
    c=(1-soft(g_(a,40*k)+wi,110*k,300*k))*soft(np.minimum(x,w-x)+.7*wi,-25*k,75*k)*soft(h-y+1.1*wi,-45*k,62*k)*soft(y+.6*wi,-45*k,30*k); return c*(1-soft((np.abs(x/w*2-1)**3.4+np.abs(y/h*2-.95)**3.4)**(1/3.4)-.0016*wi/k,.97,1.17))
def crop(a,box,k=1.,mode=cv2.BORDER_REPLICATE):
    x0,y0,w,h=box; s=h/ (76*5); return cv2.warpAffine(a.astype(np.float32),np.float32([[s,0,x0+s/2-.5],[0,s,y0+s/2-.5]]),(184*3,76*5),flags=(cv2.INTER_AREA if 0 else cv2.INTER_LINEAR)|cv2.WARP_INVERSE_MAP,borderMode=mode)
def light(k):
    f,me,hair,body,st,bg,box=frame(k); s=box[3]/380; sm=lambda a:g_(a,max(.3,s*.45))
    me=np.where(me<1.,np.interp(me,[0,.05,.22,.54,.64,.67,1.],[0,.04,SHADE_,SKIN*.88,SKIN,SKIN*1.04,1.]),me).astype(np.float32); hh,bb,mm,ss=(crop(sm(a),box) for a in (hair,body,me,st)); back=np.clip(bg[...,0]*.62+bg[...,1]*1.0-.13,.17,.62); back=crop(back,box); back=back*.7*cloudof((hh>.5)|(bb>.5),box)*soft(box[0]+np.arange(552,dtype=np.float32)[None]*box[2]/552,-4,26); back=np.where(back>.20,.20+(back-.20)*.35,back)
    edge=np.clip(g_(cv2.dilate(bb,np.ones((5,5))),1.5),0,1)*.9; v=back*(1-hh)+ss*hh; v=v*(1-edge*(1-bb)); return v*(1-bb)+mm*bb,f,box
def one(k):
    v,f,box=light(k); return signs(cells(v,184,76),184,76),crop(f[...,0],box),crop(f[...,1],box),crop(f[...,2],box)
