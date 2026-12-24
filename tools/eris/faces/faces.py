"""Her other faces and the ways between those of one shot, as light: `Face(k).at(w)` is a moment of a face's round, `Way(a,b).at(i)` a picture on the way from one to another."""
import numpy as np,cv2,os
from still import *
from scipy.interpolate import PchipInterpolator
BW,BH,TAU=1104,760,2*np.pi; ROUNDS={'A':76,'D':72,'E':74,None:84}; roundof=lambda k:ROUNDS[SHOT[k]]; FLOW=1.2
SHOT={18:'A',19:'A',20:'A',27:'D',28:'D',29:'E',30:'E',22:None,24:None}
ROOT={18:(418,205),19:(560,175),20:(470,190),22:(268,195),24:(345,110),27:(330,60),28:(330,50),29:(262,95),30:(170,40)} # where her hair grows from, in the film's own places (half size)
FACES=[18,19,20,22,24,27,28,29,30]; WAYS=[(18,19),(19,20),(27,28),(29,30)]
gy,gx=np.mgrid[0:BH,0:BW].astype(np.float32)
wrp=lambda a,x,y:cv2.remap(a,x.astype(np.float32),y.astype(np.float32),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
def tone(me): return np.where(me<1.,np.interp(me,[0,.05,.22,.54,.64,.67,1.],[0,.04,SHADE_,SKIN*.88,SKIN,SKIN*1.04,1.]),me).astype(np.float32)
def pins(hair,body,h):
    """How freely her hair floats there: not at all where it lies before her, little beside her, and wholly farther off."""
    b=body.astype(np.uint8); r=int(.05*h)|1; el=cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(2*r+1,2*r+1)); front=(cv2.morphologyEx(cv2.copyMakeBorder(b,2*r,2*r,2*r,2*r,cv2.BORDER_REPLICATE),cv2.MORPH_CLOSE,el)[2*r:-2*r,2*r:-2*r]>0)&hair&~body
    d=lambda m:cv2.distanceTransform((~m).astype(np.uint8),cv2.DIST_L2,5) if m.any() else np.full(m.shape,1e3,np.float32)
    return g_(((.3+.7*soft(d(body),0,.11*h))*soft(d(front),0,.09*h)).astype(np.float32),.02*h)
LOW={22:(248,285)} # (below that her hair hangs still, or what lies behind her arm came out from there as a loop)
def layers(me,hair,body,st,h,low=None):
    """As they are moved about: soft at their edges, and her hair goes on for a little behind her."""
    s=h/380; sm=lambda a:g_(a,max(.3,s*.42)); hair=locks(hair,body); st=soft(st,.09,.27)*.33*hair; near=nd.binary_dilation(hair,iterations=int(.06*h))&body
    return dict(me=sm(tone(me.astype(np.float32))),hh=sm(hair|near),bb=sm(body),ss=sm(st.astype(np.float32)),free=pins(hair,body,h)*(1-soft(Y,*low) if low else 1))
MUCH={18:.62,19:1.5,20:1.5,22:3.8,24:3.2,27:.42,28:.42,29:.45,30:1.}
def drift(w,root,h,x,y,much=1.):
    """Waves that run out along her hair, and never back (as in move.py), at places of the film, in those too."""
    k=1002/h; X4,Y4=(x[::16,::16]-root[0])*k,(y[::16,::16]-root[1])*k*1.1; far=np.hypot(X4,Y4)/600; ang=np.arctan2(Y4,X4); nx,ny=-np.sin(ang),np.cos(ang); a=soft(far,.12,1.1); long_=soft(far,.9,1.4)
    side=np.sin(w-3.2*far+1.3*np.sin(ang))+.2*np.sin(2*w-6.1*far+2.1*np.cos(ang)+1.1); out=.6*np.sin(w-2.*far+2.2*np.cos(ang)+2.)+.12*np.sin(2*w-4.*far+2*ang); m=FLOW*much*a*(42+30*long_)/k
    big=lambda q:cv2.resize(q.astype(np.float32),(x.shape[1]+16,x.shape[0]+16),interpolation=cv2.INTER_LINEAR) if 0 else cv2.warpAffine(q.astype(np.float32),np.float32([[1/16,0,0],[0,1/16,0]]),(x.shape[1],x.shape[0]),flags=cv2.INTER_LINEAR|cv2.WARP_INVERSE_MAP,borderMode=cv2.BORDER_REPLICATE)
    return big(m*(side*nx+out*np.cos(ang))),big(m*(side*ny+out*np.sin(ang))/1.1)
def places(box):
    x0,y0,h=box; return x0+(gx+.5)*h*1.2126/BW-.5,y0+(gy+.5)*h/BH-.5
def faced(me):
    """Her skin a step darker about her eyes and teeth, as long as those are to be seen: so they stand out, and shine."""
    s=8; on=cv2.resize((me>1.06).astype(np.float32),(BW//s,BH//s),interpolation=cv2.INTER_AREA); near=cv2.resize(g_(on,70/s),(BW,BH),interpolation=cv2.INTER_LINEAR); return me*(1-.13*soft(near,.003,.010)*soft(-me,-.95,-.85))
def put(L,box,root,w,back,much):
    """The picture: the water, before it her hair as it floats at that moment, and she herself."""
    x,y=places(box); ax,ay=drift(w,root,box[2],x,y,much); free=wrp(L['free'],x,y); hx,hy=x-ax*free,y-ay*free; hh=wrp(L['hh'],hx,hy); ss=wrp(L['ss'],hx,hy); bb=wrp(L['bb'],x,y); me=wrp(L['me'],x,y)
    e=cv2.dilate(cv2.resize(bb,(BW//2,BH//2),interpolation=cv2.INTER_AREA),np.ones((5,5))); edge=np.clip(cv2.resize(g_(e,1.6),(BW,BH)),0,1)*.9
    v=back*(1-hh)+ss*hh; v=v*(1-edge*(1-bb)); return v*(1-bb)+faced(me)*bb
def biggest(b,far=14):
    """She herself, all in one, and what of her a lock of hair parts from the rest."""
    l,n=nd.label(b); z=nd.sum(b,l,range(1,n+1)); one=l==1+int(np.argmax(z)); near=nd.binary_dilation(one,iterations=far); out=one.copy()
    for i in range(1,n+1):
        if z[i-1]>150 and (l==i)[near].any() and not (l==i)[1:-1,1:-1].sum()==0:
            m=l==i
            if m[near].mean()*near.sum()/z[i-1]>.25: out|=m
    return out
def locks(hair,body):
    """Her hair, without what else is as dark."""
    l,n=nd.label(hair|nd.binary_dilation(body,iterations=2)); z=nd.sum(hair,l,range(1,n+1)); return np.isin(l,1+np.where(z>=2500)[0])&hair
def boxof(k): return P[k][1],P[k][2],P[k][3]
_z={}
def shot(s):
    if s not in _z: Z=np.load(f'L_{s}.npz'); _z[s]={k:Z[k] for k in Z.files}
    return _z[s]
FAR={'D':46}
def hairof(s,i):
    h=shot(s)['hair'][i]
    return h&~((X<285)&(Y>325)) if s=='A' and shot(s)['N'][i]<1062 else h # (there is a reef there)
def bodyof(s,i):
    b=shot(s)['body'][i]; return biggest(b&~((X<266)&(Y>325)) if s=='A' and shot(s)['N'][i]<1062 else b,FAR.get(s,14))
def own(k):
    if SHOT[k]: Z=shot(SHOT[k]); i=int(np.argmin(np.abs(Z['N']-P[k][0]))); return [Z['me'][i],hairof(SHOT[k],i),bodyof(SHOT[k],i),Z['st'][i]]
    _,me,hair,body,st,_,_=frame(k); b=cv2.morphologyEx(body.astype(np.uint8),cv2.MORPH_OPEN,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(11,11)))>0; b=biggest(b); hair=hair&~b; body=b; return [me,hair,body,st]
def water_(k):
    """The water behind her, and how far it goes round about her: one for all of a shot, so that it stands still as she moves."""
    f=f'W_{SHOT[k] or k}.npz'
    if os.path.exists(f): Z=np.load(f); return Z['back'].astype(np.float32),Z['reach'],Z['cloud'].astype(np.float32)
    ks=[q for q in FACES if SHOT[q]==SHOT[k]] if SHOT[k] else [k]; _,_,_,_,_,bg,_=frame(ks[0]); reach=np.zeros((BH,BW),bool)
    for q in ks:
        me,hair,body,st=own(q); L=layers(me,hair,body,st,P[q][3],LOW.get(q)); x,y=places(boxof(q)); f_=wrp(L['free'],x,y)
        for w in np.linspace(0,TAU,7)[:-1]: ax,ay=drift(w,ROOT[q],P[q][3],x,y,MUCH[q]); reach|=wrp(L['hh'],x-ax*f_,y-ay*f_)>.5
        reach|=wrp(L['bb'],x,y)>.5
    x,y=places(boxof(ks[0])); b=np.clip(bg[...,0]*.62+bg[...,1]-.13,.17,.62); b=wrp(g_(b,1.),x,y); left=max(4-(P[q][1]+0) for q in ks); fade=np.minimum.reduce([soft(places(boxof(q))[0],*((25,80) if SHOT[q] in('D','E') else (-4,26))) for q in ks]).astype(np.float32); c=cloudof(reach,None)*fade; b=b*.7*c; b=np.where(b>.20,.20+(b-.20)*.35,b); np.savez(f,back=b.astype(np.float16),reach=reach,cloud=c.astype(np.float16)); return b,reach,c
class Face:
    def __init__(s,k): s.k=k; s.L=layers(*own(k),P[k][3],LOW.get(k)); s.back=water_(k)[0]
    def at(s,w): return put(s.L,boxof(s.k),ROOT[s.k],w,s.back,MUCH[s.k])
    def hers(s,C,R): x,y=places(boxof(s.k)); return cv2.resize(wrp(s.L['bb'],x,y),(C,R),interpolation=cv2.INTER_AREA)>.5
    def cloud(s):
        x,y=places(boxof(s.k)); f_=wrp(s.L['free'],x,y); r=np.zeros((BH,BW),np.float32)
        for w in np.linspace(0,TAU,7)[:-1]: ax,ay=drift(w,ROOT[s.k],P[s.k][3],x,y,MUCH[s.k]); r=np.maximum(r,wrp(s.L['hh'],x-ax*f_,y-ay*f_))
        return water_(s.k)[2],r,wrp(s.L['bb'],x,y)
EASE=.27
def pace(u):
    """From 0 to 1, setting off and coming to rest softly, and at one speed in between."""
    v=np.linspace(0,1,2001); q=np.minimum(soft(v,0,2*EASE),soft(1-v,0,2*EASE)); c=np.cumsum(q); return float(np.interp(u,v,(c-c[0])/(c[-1]-c[0])))
_f={}
def flow(s,i):
    """From a drawing of the shot to the next: where each place of the one has gone, and of the other has come from."""
    if (s,i) not in _f:
        Z=shot(s)
        def pic(j): b=Z['body'][j]; f=Z['F'][j].astype(np.float32); a=cv2.cvtColor(f.astype(np.uint8),cv2.COLOR_BGR2GRAY).astype(np.float32); a=np.where(b,60+a*.8,np.where(Z['hair'][j],np.clip(a*1.6,0,60),95)); return np.clip(g_(a,1.2),0,255).astype(np.uint8)
        d=cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM); d.setFinestScale(1); a,b=pic(i),pic(i+1); sm=lambda q:cv2.GaussianBlur(cv2.medianBlur(q,5),(0,0),3); _f[s,i]=(sm(d.calc(a,b,None)),sm(d.calc(b,a,None)))
        if len(_f)>3: _f.pop(next(iter(_f)))
    return _f[s,i]
_l={}
def lay(s,i,h):
    if (s,i) not in _l:
        Z=shot(s); _l[s,i]=layers(Z['me'][i],hairof(s,i),bodyof(s,i),Z['st'][i],h)
        if len(_l)>4: _l.pop(next(iter(_l)))
    return _l[s,i]
def far_(s,i0,i1):
    """How far she has come at each of the shot's drawings, from 0 to 1. The film holds one drawing and leaps to the next: on the way she goes by how far she moves, so she turns at one even pace."""
    f=f'M_{s}_{i0}-{i1}.npy'
    if not os.path.exists(f):
        N=shot(s)['N']; m=[]
        for i in range(i0,i1): w=np.hypot(*np.moveaxis(flow(s,i)[0],2,0)); m.append(float(w[bodyof(s,i)].mean())+.45*float(w[hairof(s,i)].mean()))
        m=np.array(m); m=m+.12*m.mean(); c=np.r_[0,np.cumsum(m)]; np.save(f,np.array([c/c[-1],N[i0:i1+1].astype(float)]))
    return np.load(f)
class Way:
    def __init__(s,a,b,n=None):
        s.a,s.b,s.s=a,b,SHOT[a]; Z=shot(s.s); s.N=Z['N'].astype(float); s.t0,s.t1=(s.N[np.argmin(np.abs(s.N-P[q][0]))] for q in (a,b)); s.n=n or int(round(abs(s.t1-s.t0)*1.36))+1; s.back=water_(a)[0]; s.far=far_(s.s,int(np.argmin(np.abs(s.N-min(s.t0,s.t1)))),int(np.argmin(np.abs(s.N-max(s.t0,s.t1)))))
    def at(s,i):
        u=pace(i/(s.n-1)); t=float(np.interp(u if s.t1>s.t0 else 1-u,*s.far)); j=int(np.clip(np.searchsorted(s.N,t,'right')-1,0,len(s.N)-2)); f=float(np.clip((t-s.N[j])/(s.N[j+1]-s.N[j]),0,1)); box=tuple((1-u)*p+u*q for p,q in zip(boxof(s.a),boxof(s.b))); root=tuple((1-u)*p+u*q for p,q in zip(ROOT[s.a],ROOT[s.b])); h=box[2]; w=TAU*i/ROUNDS[s.s]
        if f<.02: L=lay(s.s,j,h)
        elif f>.98: L=lay(s.s,j+1,h)
        else:
            A_,B_=lay(s.s,j,h),lay(s.s,j+1,h); fw,bw=flow(s.s,j); x,y=X,Y
            ax,ay=x-f*fw[...,0],y-f*fw[...,1]; bx,by=x-(1-f)*bw[...,0],y-(1-f)*bw[...,1]; L={}
            for k in A_:
                p,q=wrp(A_[k],ax,ay),wrp(B_[k],bx,by); m=(1-f)*p+f*q; L[k]=soft(m,.18,.82).astype(np.float32) if k in('hh','bb') else m
            # (of her light only that which is hers in both, or it would be mixed with nothing)
            pa,pb=wrp(A_['bb'],ax,ay)*(1-f)+1e-3,wrp(B_['bb'],bx,by)*f+1e-3; L['me']=(wrp(A_['me'],ax,ay)*pa+wrp(B_['me'],bx,by)*pb)/(pa+pb)
        return put(L,box,root,w,s.back,(1-u)*MUCH[s.a]+u*MUCH[s.b])
