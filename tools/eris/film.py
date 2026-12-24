"""All of her idle, in characters: `python film.py <folder for the film>`, where cut.npz lies (see cut.py)."""
import sys, os, json, time; from multiprocessing import Pool; from move import *; from letters import signs, written
N, C, R, FPS, STICK = 330, 184, 76, 30, .014
# Her hair swings out and back, each side of it through its own poses, `M` of them, as the whole round is N pictures; and one side turns where the other is on its
# way, so that it never stands still, nor begins anew. So few poses are all in a handful of drawings, and none of those has to take over from another.
M, FROM, FAR, MID = 104, .4, np.pi*1.15, 107
swing = lambda i,late: (lambda t: round((M-1)*(.5-.5*(np.cos(t)+.09*np.cos(3*t))/1.09)))(TAU*(i/N-late))
def job(j): i,m,c,r=j; return cells(picture(FROM+FAR*i/max(1,m-1)),c,r)
def run(S,c,r,laps=2):
    was=None
    for _ in range(laps):
        F=[]
        for s in S: was=signs(s,c,r,was,stick=STICK); F.append(was)
    return F
def text(F,c):
    t=[written(k) for k in F]; l=t[0].split('\n'); t[0]='\n'.join([*l[:-1],l[-1].ljust(c)]); return '\f'.join(t)
MOST=118000 # characters in one drawing, of the 131,072 it may have: what its animation takes comes on top
def areas(A):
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
if __name__=='__main__':
    out=sys.argv[1]; os.makedirs(out,exist_ok=True); t0=time.time()
    with Pool(4) as p: S=p.map(job,[(i,M,C,R) for i in range(M)],4); S2=p.map(job,[(M*(.5-.32*np.cos(np.pi*i/23)),M,96,40) for i in range(24)],4); s4=job((0,M,48,20))
    print('drawn',round(time.time()-t0),flush=True); P=np.array(run(np.array(S),C,R,1)); A=np.array([np.hstack([P[swing(i,0)][:,:MID],P[swing(i,.25)][:,MID:]]) for i in range(N)]); F=list(A); mv=(A!=A[0]).any(0); print('places that ever change',mv.sum(),'of',mv.size,'signs there per picture',int((A[:,mv]!=0).sum(1).mean()),'still',int((A[0]!=0).sum()-(A[0][mv]!=0).sum())); d=(A[1:]!=A[:-1]).sum((1,2)); print('changed per picture',d[::12])
    put=lambda n,t:print(n,len(t),open(f'{out}/{n}','w').write(t) and ''); put(f'idle-{C}.txt',text(F,C)); f2=run(np.array(S2),96,40,1); f2+=f2[-2:0:-1]; put('idle-96.txt',text(f2,96)); still=text(run([s4],48,20),48); put('idle-48.txt',still)
    look={'color':'#bdf7c8','ramp':".',:;!+*xo#%$@",'msPerFrame':1000/FPS,'behind':".',:;!",'areas':areas(A),'frames':[still],'stream':{'dir':'ascii/eris','sizes':[['48',48],['96',96]],'count':len(f2)}}
    put('skin.json',json.dumps({'background':'#04110b','draw':C,'modes':{m:{'label':n,**look,**({} if m=='idle' else {'as':'idle'})} for m,n in (('idle','Idle'),('thinking','Thinking'),('talking','Writing'),('tool','Running'),('done','Done'))}},separators=(',',':')))
