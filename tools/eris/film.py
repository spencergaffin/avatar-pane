"""Her two pictures, in characters: `python film.py <folder for the films>`, where cut.npz and stand.npz lie (see cut.py and stand_cut.py). Idle is the first, thinking the second."""
import sys, os, json, time, cv2, numpy as np; from multiprocessing import Pool; import move, stand; from letters import signs, written, cells, CH
C, R, FPS, STICK = 184, 76, 30, .014
# Waves run out along her hair, from her head to its ends, and never back: the round is a whole turn of them, and has a picture for each of its frames.
# So long, and no longer: her hair is then in five or six pieces. In ten, for a round of 160, the browser showed half as many pictures of it a second.
ROUND = {'idle':112,'thinking':126}
SMALL = 42 # pictures of the version for phones, where all of her is in one drawing: its round takes as long
PICTURES = {'idle':(move,107),'thinking':(stand,94)} # and the column where it is cut into the pieces of one side and of the other
SOFT = {'thinking':.004} # standing, there is less of her hair, and so what is in between may show, too
def job(j): n,at,c,r=j; return cells(PICTURES[n][0].picture(2*np.pi*at),c,r)
def run(S,c,r,laps=2,stick=STICK):
    was=None
    for _ in range(laps):
        F=[]
        for s in S: was=signs(s,c,r,was,stick=stick); F.append(was)
    return F
def text(F,c):
    t=[written(k) for k in F]; l=t[0].split('\n'); t[0]='\n'.join([*l[:-1],l[-1].ljust(c)]); return '\f'.join(t)
MOST=106000 # characters in one drawing, of the 131,072 it may have: what its animation takes comes on top, some 16,000
def areas(A,MID):
    '''Where she moves, in as few pieces as will do: each is one drawing that has all of its movement in it. Pieces beside each other, [from row, to row, from column, to column].'''
    mv=(A!=A[0]).any(0); sides=[(0,MID),(MID,C)]
    def cost(r0,r1,c0,c1):
        w=np.unique(A[:,r0:r1,c0:c1],axis=0); n=len(w); w=(w!=0)&mv[r0:r1,c0:c1]; full=w.any(2); lo=w.argmax(2); hi=c1-c0-w[:,:,::-1].argmax(2); return 62*n+int((full*(hi-lo+25)).sum())
    def bands(c0,c1,most):
        rows=np.where(mv[:,c0:c1].any(1))[0]; out=[]; a,end=rows[0],rows[-1]+1
        while a<end:
            b=a+1
            while b<end and cost(a,b+1,c0,c1)<=most: b+=1
            out.append([int(a),int(b),c0,c1]); a=b
            while a<end and not mv[a,c0:c1].any(): a+=1
        return out
    def even(c0,c1):
        lo,hi=MOST*.4,MOST; best=bands(c0,c1,hi)
        for _ in range(7):
            m=(lo+hi)/2; t=bands(c0,c1,m)
            if len(t)>len(best): lo=m
            else: best,hi=t,m
        return best
    return [a for s in sides for a in even(*s)]
# Now and then her eyes flare up: when in a round of 31 s, how long that takes, how long it stays, and how long it fades, in ms
FLARES = [[3600,450,500,1500],[12900,300,250,1100],[20300,600,900,1900]]
def runs(m):
    '''Places of the grid as [row, column, how many].'''
    return [[r,int(a),int(b-a)] for r,l in enumerate(m) for a,b in zip(*(np.where(np.diff(np.r_[0,l.astype(int),0])==k)[0] for k in (1,-1)))]
def around(m,LOBES=14):
    '''How far the water reaches from its middle at its widest and at its narrowest (which is never within the reach of her hair), all around, in units of the box of 560 by 462.'''
    a,hair,body=(cv2.resize(x,(560,462),interpolation=cv2.INTER_AREA) for x in m.cloud()); y,x=np.mgrid[0:462,0:560]; w=a>.45; cx,cy=x[w].mean(),y[w].mean(); r,t=np.hypot(x-cx,y-cy),np.arctan2(y-cy,x-cx); out=[]
    hair=cv2.morphologyEx((hair>.5).astype(np.uint8),cv2.MORPH_OPEN,np.ones((25,25)))>0
    for i in range(LOBES):
        off=np.abs((t-2*np.pi*i/LOBES+np.pi)%(2*np.pi)-np.pi); s=off<np.pi/LOBES; far=np.percentile(r[s&w],97); near,her=(r[s&k].max(initial=0) for k in (hair,body>.5)); out.append([round(float(far)),round(float(min(far,max(near+22,far*.72,min(her+18,far-34)))))])
    return {'at':[round(float(cx)),round(float(cy))],'edge':out}
# Before she goes, she rolls her eyes: how far they are in each picture of it, how long one takes, and how long they then stay so until she takes off, in ms
ROLLS, EACH, STAYS = (.2,.45,.68,.86,1.), 40, 180
def glance(A):
    """Her face from where they are on, once for each of those: [row, column] of its corner, and its lines."""
    was=A[0]; P=[signs(cells(move.glance(q),C,R),C,R,was,stick=STICK) for q in ROLLS]; d=np.argwhere((np.array(P)!=was).any(0)&~(A!=was).any(0)&(np.indices(was.shape)[0]<27)); (r0,c0),(r1,c1)=d.min(0),d.max(0)+1
    assert not (A!=was).any(0)[r0:r1,c0:c1].any(),'her hair passes over her eyes'
    return {'at':[int(r0),int(c0)],'to':[int(r1),int(c1)],'poses':[[''.join(CH[l]) for l in k[r0:r1,c0:c1]] for k in P],'each':EACH,'stays':STAYS}
def film(p,n,out):
    N=ROUND[n]; MID=PICTURES[n][1]; S=p.map(job,[(n,i/N,C,R) for i in range(N)],4); S2=p.map(job,[(n,i/SMALL,96,40) for i in range(SMALL)],4); s4=job((n,0,48,20))
    A=np.array(run(np.array(S),C,R,2,SOFT.get(n,STICK))); F=list(A); mv=(A!=A[0]).any(0); d=(A!=np.roll(A,1,0)).sum((1,2)); print(n,'places that ever change',mv.sum(),'of',mv.size,'changed per picture',d[::12],'most',d.max(),flush=True)
    put=lambda k,t:open(f'{out}/{n}-{k}.txt','w').write(t); f2=run(np.array(S2),96,40); f2=[f2[i*SMALL//N] for i in range(N)]; still=text(run([s4],48,20),48); put(C,text(F,C)); put(96,text(f2,96)); put(48,still)
    return {'color':'#bdf7c8','ramp':".',:;!+*xo#%$@",'msPerFrame':1000/FPS,'behind':".',:;!",'areas':areas(A,MID),'water':{'own':runs(PICTURES[n][0].hers(C,R)),**around(PICTURES[n][0])},**({'whirls':1,'glance':glance(A)} if n=='idle' else {}),**({'flares':{'rest':.3,'at':stand.eyes(C,R),'round':31000,'when':FLARES}} if n=='thinking' else {}),'frames':[still],'stream':{'dir':'ascii/eris','sizes':[['48',48],['96',96]],'count':len(f2)}}
if __name__=='__main__':
    out=sys.argv[1]; os.makedirs(out,exist_ok=True)
    with Pool(4) as p: look={n:film(p,n,out) for n in PICTURES}
    # writing, running and done are still to come: idle plays on through them
    modes={m:{'label':n,**look.get(m,look['idle']),**({} if m in look else {'as':'idle'})} for m,n in (('idle','Idle'),('thinking','Thinking'),('talking','Writing'),('tool','Running'),('done','Done'))}
    open(f'{out}/skin.json','w').write(json.dumps({'background':'#04110b','draw':C,'modes':modes},separators=(',',':')))
