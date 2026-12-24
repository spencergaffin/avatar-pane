"""All of her idle, in characters: `python film.py <folder for the film>`, where cut.npz lies (see cut.py)."""
import sys, os, json, time; from multiprocessing import Pool; from move import *; from letters import signs, written
N, C, R, FPS, STICK = 330, 184, 76, 30, .014
def job(j): i,n,c,r=j; return cells(picture(TAU*i/n),c,r)
def run(S,c,r,laps=2):
    was=None
    for _ in range(laps):
        F=[]
        for s in S: was=signs(s,c,r,was,stick=STICK); F.append(was)
    return F
def text(F,c):
    t=[written(k) for k in F]; l=t[0].split('\n'); t[0]='\n'.join([*l[:-1],l[-1].ljust(c)]); return '\f'.join(t)
if __name__=='__main__':
    out=sys.argv[1]; os.makedirs(out,exist_ok=True); t0=time.time()
    with Pool(4) as p: S=p.map(job,[(i,N,C,R) for i in range(N)],10); S2=p.map(job,[((1.35-.22*np.cos(np.pi*i/23))/TAU*N,N,96,40) for i in range(24)],4); s4=job((0,N,48,20))
    print('drawn',round(time.time()-t0),flush=True); F=run(np.array(S),C,R); A=np.array(F); mv=(A!=A[0]).any(0); print('places that ever change',mv.sum(),'of',mv.size,'signs there per picture',int((A[:,mv]!=0).sum(1).mean()),'still',int((A[0]!=0).sum()-(A[0][mv]!=0).sum())); d=(A[1:]!=A[:-1]).sum((1,2)); print('changed per picture',d[::12])
    put=lambda n,t:print(n,len(t),open(f'{out}/{n}','w').write(t) and ''); put(f'idle-{C}.txt',text(F,C)); f2=run(np.array(S2),96,40,1); f2+=f2[-2:0:-1]; put('idle-96.txt',text(f2,96)); still=text(run([s4],48,20),48); put('idle-48.txt',still)
    look={'color':'#bdf7c8','ramp':".',:;!+*xo#%$@",'msPerFrame':1000/FPS,'behind':".',:;!",'frames':[still],'stream':{'dir':'ascii/eris','sizes':[['48',48],['96',96]],'count':len(f2)}}
    put('skin.json',json.dumps({'background':'#04110b','draw':C,'modes':{m:{'label':n,**look,**({} if m=='idle' else {'as':'idle'})} for m,n in (('idle','Idle'),('thinking','Thinking'),('talking','Writing'),('tool','Running'),('done','Done'))}},separators=(',',':')))
