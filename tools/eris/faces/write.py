"""The faces and the ways as the mod reads them: python write.py <where bake.py put them> <ascii/eris>. What it has to know of each goes into the skin.json that film.py wrote."""
import sys,json,os; from faces import *; from letters import written
src=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','film.py')).read(); C,R=184,76
ns={'np':np,'cv2':cv2}; 
a=src.index('MOST='); b=src.index('# Now and then her eyes'); exec('C=184\n'+src[a:b],ns); a=src.index('def runs('); b=src.index('def film('); exec(src[a:b],ns)
def text(F):
    t=[written(k) for k in F]; l=t[0].split('\n'); t[0]='\n'.join([*l[:-1],l[-1].ljust(C)]); return '\f'.join(t)
from cost import cost
from bake import PRE,POST
MOST=119000; IN=sys.argv[1]
def split(A):
    """Where she moves, in as few pieces as will do, and as even: bands of rows, in one, two or three columns beside each other."""
    mv=(A!=A[0]).any(0); N=len(A)
    # what a row costs in all of the pictures, by the columns
    def rows(c0,c1): return np.array([cost(A,r,r+1,c0,c1,40)-34 if mv[r,c0:c1].any() else 0 for r in range(R)])
    def bands(q,c0,c1,most):
        out=[]; on=np.where(q>0)[0]
        if not len(on): return out
        a=on[0]
        while a<=on[-1]:
            b=a; s=0
            while b<=on[-1] and s+q[b]<=most: s+=q[b]; b+=1
            if b==a: b=a+1
            while q[b-1]==0: b-=1
            out.append([int(a),int(b),c0,c1]); a=b
            while a<=on[-1] and q[a]==0: a+=1
        return out
    best=None; c=np.cumsum(mv.sum(0)); at=lambda f:int(np.searchsorted(c,c[-1]*f))
    for cuts in [()]+[(at(f),) for f in(.3,.36,.42,.5,.58,.64,.7)]+[(at(f),at(g)) for f,g in((.33,.66),(.25,.6),(.4,.75),(.25,.75))]:
        e=[0,*cuts,C]; its=[]
        for c0,c1 in zip(e,e[1:]):
            q=rows(c0,c1); b=bands(q,c0,c1,MOST); lo,hi=MOST*.3,MOST
            for _ in range(7):
                m=(lo+hi)/2; t=bands(q,c0,c1,m)
                if len(t)>len(b): lo=m
                else: b,hi=t,m
            its+=[(x,q[x[0]:x[1]].sum()) for x in b]
        s=(len(its),sum(x[1] for x in its))
        if best is None or s<best[0]: best=(s,its)
    print(best[0],[int(x[1]) for x in best[1]]); return [x[0] for x in best[1]]
def face(k):
    A=np.load(f'{IN}/{k}.npy').astype(int); f=Face(k); return k,text(A),split(A),{'own':ns['runs'](f.hers(C,R)),**ns['around'](f)}
if __name__=='__main__':
    out=sys.argv[2]; F=[]
    with Pool(4) as p:
        for k,t,ar,w in p.imap(face,FACES): n=FACES.index(k)+2; open(f'{out}/idle-184-{n}.txt','w').write(t); F.append({'areas':ar,'water':w}); print(k,len(t),len(ar),flush=True)
    W={}
    for a,b in WAYS+[(b,a) for a,b in WAYS]:
        A=np.load(f'{IN}/{a}-{b}.npy').astype(int); i,j=FACES.index(a)+2,FACES.index(b)+2; t=text(A); open(f'{out}/idle-184-{i}-{j}.txt','w').write(t); W[f'{i}-{j}']={'after':PRE,'lands':len(A)-1-POST,'opens':(len(A)-1-POST-PRE)%roundof(b)}; assert (A[len(A)-1-POST]==np.load(f'{IN}/{b}.npy')[W[f'{i}-{j}']['opens']]).all(); print(a,b,len(t))
    p=f'{out}/skin.json'; d=json.load(open(p)); d['modes']['idle'].update(faces=F,ways=W); open(p,'w').write(json.dumps(d,ensure_ascii=False,separators=(',',':')))
