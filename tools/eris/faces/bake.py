"""Her faces and the ways between them in characters: python bake.py <out> face 18,19,… | way 18-19,19-18,…"""
import sys,os,json,time; from faces import *; from letters import signs,written,cells
C,R,STICK=184,76,.014
PRE,POST=24,3 # (so many of the round it leaves come first, and so many of the one it comes to last)
_o={}
def job(j):
    k,i=j; key=str(k)
    if key not in _o: _o.clear(); _o[key]=Face(k) if isinstance(k,int) else Way(*k)
    o=_o[key]; return cells(o.at(TAU*i/roundof(k)) if isinstance(k,int) else o.at(i),C,R)
if __name__=='__main__':
    out,kind=sys.argv[1:3]; os.makedirs(out,exist_ok=True); t=time.time()
    with Pool(int(os.environ.get('N','4'))) as p:
        if kind=='face':
            for k in map(int,sys.argv[3].split(',')):
                water_(k); S=np.array(p.map(job,[(k,i) for i in range(roundof(k))],7)); was=None
                for _ in range(2):
                    F=[]
                    for s in S: was=signs(s,C,R,was,stick=STICK); F.append(was)
                np.save(f'{out}/{k}.npy',np.array(F).astype(np.uint8)); print(k,round(time.time()-t),flush=True)
        else:
            for ab in sys.argv[3].split(','):
                a,b=map(int,ab.split('-')); w=Way(a,b); A_,B_=(np.load(f'{out}/{q}.npy') for q in (a,b)); S=p.map(job,[((a,b),i) for i in range(w.n)],7); was=A_[0].astype(int); F=[was]
                turn=np.random.default_rng(5).uniform(1,15,(R,C)); RO=roundof(b); L=(w.n-1)%RO; off=[]
                T=p.map(job,[(b,(L-(w.n-1-i))%RO) for i in range(w.n-16,w.n)],4)
                for i,s in enumerate(S[1:],1):
                    was=signs(s,C,R,was,stick=STICK); left=w.n-1-i; its=B_[(L-left)%RO].astype(int)
                    if left<16: # (it ends as the round goes that it comes to, place by place, but only where the light is the same by then)
                        same=np.abs(s-T[15-left]).reshape(R,5,C,3).max((1,3))<.10; off.append(int((was!=its).sum())); was=np.where((left<=turn)&same,its,was)
                    F.append(was)
                print(ab,w.n,'ends in',L,'off there',off,'changes',[int((F[i]!=F[i-1]).sum()) for i in range(1,w.n,6)],'off at the start',(signs(S[0],C,R,A_[-1].astype(int),stick=STICK)!=A_[0]).sum(),round(time.time()-t),flush=True)
                F[-1]=B_[L].astype(int); print('  last',[int((F[i]!=F[i-1]).sum()) for i in range(w.n-14,w.n)]); np.save(f'{out}/{a}-{b}.npy',np.array([*A_[-PRE:].astype(int),*F,*(B_[(L+1+q)%RO].astype(int) for q in range(POST))]).astype(np.uint8))
