"""Her hair, lock by lock. Each lock is a ribbon that grows out of her parting, comes to a point, and carries itself: a wave runs along it from its root to its tip and only bends it, so it keeps its length and never falls or
swings back like something heavy. `hair(w)` is one moment of the round, `w` from 0 to a whole turn: how much hair there is at each place, and how light its strands are."""
import numpy as np, cv2
cv2.setNumThreads(1)
W,H=1217,1002; Q=2 # (drawn at half the size of the picture)
N=52; S=np.linspace(0,1,N); ease=lambda t:t*t*(3-2*t); soft=lambda v,a,b:ease(np.clip((v-a)/(b-a),0,1))
rng=np.random.default_rng(5)
# Where it grows: along her hairline, from behind her ear over the top to her other temple (hidden by her head, which lies before it)
LINE=np.array([(560,330),(556,270),(580,210),(620,165),(680,142),(740,150),(790,180),(825,215),(832,270),(815,330)],float)
def root(u): u=np.clip(u,0,1)*(len(LINE)-1); i=min(int(u),len(LINE)-2); return LINE[i]+(LINE[i+1]-LINE[i])*(u-i)
def locks():
    """Each: where it starts, which way (degrees, 0 is right, 90 up), and which way it hangs in the end; how soon it bends there, how long and how broad it is, how its end curls, how light it is, where in the wave."""
    out=[]
    def fan(n,u,a,z,bend,l,w,c,lit,ph,kind):
        for i in range(n):
            t=(i+.5)/n; j=rng.uniform(-1,1,8); m=lambda p:p[0]+(p[1]-p[0])*t
            out.append(dict(root=root(m(u)+.01*j[0]),a=m(a)+5*j[1],z=m(z)+7*j[2],bend=m(bend)*(1+.12*j[3]),l=m(l)*(1+.10*j[4]),w=m(w)*(1+.2*j[5]),curl=m(c)+14*j[6],lit=lit*(1+.12*j[7]),ph=ph+1.6*t+.2*j[0],kind=kind))
    # what is behind: the broad dark mass of it, with next to no light on it
    fan(7,(.02,.50),(200,116),(268,240),(.30,.46),(560,860),(92,100),(-30,-60),.26,.2,0)
    fan(6,(.98,.55),(-18,62),(-88,-62),(.30,.46),(520,780),(88,94),(30,60),.26,2.4,0)
    # over it, locks that part from it toward their ends
    fan(5,(.05,.50),(186,112),(262,216),(.34,.50),(600,960),(50,58),(-64,-120),.46,.7,1)
    fan(4,(.95,.58),(0,68),(-84,-40),(.34,.50),(560,820),(48,56),(64,120),.46,3.,1)
    # and single strands, out in the water by themselves
    fan(3,(.14,.46),(170,108),(232,190),(.40,.60),(700,960),(15,17),(-110,-150),.50,1.5,2)
    fan(3,(.90,.60),(14,78),(-58,-12),(.40,.60),(620,800),(15,17),(110,150),.50,3.9,2)
    return out
LOCKS=locks(); FLOW=1.
def path(k,w):
    s=S; ph=k['ph']; a=k['a']+(k['z']-k['a'])*soft(s,.0,k['bend'])+k['curl']*soft(s,.60,1.05)
    a=a+FLOW*( (5+27*s)*soft(s,.04,.4)*np.sin(w-3.4*s-ph) + 6*s*np.sin(2*w-6.5*s-1.7*ph) )
    r=np.deg2rad(a); d=k['l']/(N-1); x=np.r_[0,np.cumsum(np.cos(r[:-1])*d)]; y=-np.r_[0,np.cumsum(np.sin(r[:-1])*d)]
    return np.stack([k['root'][0]+x,k['root'][1]+y],1)
def ribbon(p,half):
    t=np.gradient(p,axis=0); t/=np.maximum(np.hypot(*t.T),1e-6)[:,None]; n=np.stack([-t[:,1],t[:,0]],1); return np.r_[p+n*half[:,None],(p-n*half[:,None])[::-1]],n
def fill(img,poly,v): cv2.fillPoly(img,[np.round(poly/Q*16).astype(np.int32)],float(v),cv2.LINE_AA,4)
CAP=np.array([(556,330),(548,265),(572,200),(615,152),(680,128),(745,136),(800,168),(842,212),(850,275),(830,340),(700,420)],float)
def hair(w,move=None):
    """`move(points)`: where her head has taken them; it takes the hair along the less the farther out it is."""
    m=np.zeros((H//Q,W//Q),np.float32); l=m.copy(); mv=(lambda p,g:p) if move is None else (lambda p,g:p+(move(p)-p)*g[:,None]); fill(m,mv(CAP,np.ones(len(CAP))),1)
    for k in LOCKS:
        d=np.arange(N)/(N-1)*k['l']; p=mv(path(k,w),1-soft(d,20,210)); half=np.maximum(k['w']/2*(.75+.25*soft(S,0,.2))*np.clip(1-soft(S,.25,1.02),0,1)**.75,1.1); o,n=ribbon(p,half); fill(m,o,1); fill(l,o,0)
        up=-1 if n[N//3,1]>0 else 1
        for off,th,lit in {0:((.1,5.,1.),),1:((.30,6.2,1.),),2:((0.,6.2,1.),)}[k['kind']]:
            c=p+n*(up*off*half)[:,None]; t=th*(1-.75*soft(S,.4,1.))*soft(d,60,220); o2,_=ribbon(c,np.maximum(t,.3)); fill(l,o2,k['lit']*lit)
    big=lambda a:cv2.resize(a,(W,H),interpolation=cv2.INTER_LINEAR); return big(m),big(cv2.GaussianBlur(l,(0,0),1.))
if __name__=='__main__' and 0:
    t=[]
    for w in np.linspace(0,2*np.pi,5)[:4]:
        m,l=hair(w); t.append(np.clip((.25*(1-m)+l)*255*1.6,0,255).astype(np.uint8)[::2,::2])
    cv2.imwrite('s/hair.png',np.vstack([np.hstack(t[:2]),np.hstack(t[2:])]))
