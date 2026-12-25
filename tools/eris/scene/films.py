"""Writes her idle: `python films.py <ascii/eris>`, after bake.py. The round of her hair (idle-184.txt), what of the scene is not in that (idle-184-scene.txt), the small versions, and what skin.json says of them."""
import sys,json,cv2,numpy as np; from multiprocessing import Pool
from look import *; import scene as Sc
from bake import C,R,run
Z=np.load('scene.npz'); B,A=Z['b'].astype(int),Z['a'].astype(int); N,ROUND=len(A),len(B); D=A!=B[np.arange(N)%ROUND]
def text(F,c): t=[written(k) for k in F]; l=t[0].split('\n'); t[0]='\n'.join([*l[:-1],l[-1].ljust(c)]); return '\f'.join(t)
# from where to where in each row she moves as she acts: all of that is the scene's, and her hair beside it has pieces of its own
u=D.any(0); CORE=[[int(np.argmax(r)),int(C-np.argmax(r[::-1]))] if r.any() else [0,0] for r in u]
def scene():
    out=[]
    for i in range(N): out.append('' if not D[i].any() else '\n'.join(''.join(l[a:b]) for l,(a,b) in zip([[*s.ljust(C)] for s in (written(A[i]).split('\n')+['']*R)[:R]],CORE)).rstrip('\n'))
    return '\f'.join(out)
# (what moves with the round alone, as it is with every picture: the pieces beside her have a new one every other time, by turns)
F_=Z['f'].astype(int); INSIDE=np.zeros((R,C),bool)
for r,(a,b) in enumerate(CORE): INSIDE[r,a:b]=True
OUT=np.where(INSIDE,0,F_); MV=(OUT!=OUT[0]).any(0)
def cost(r0,r1,c0,c1):
    m=MV[r0:r1,c0:c1]; w=np.where(m,OUT[::2,r0:r1,c0:c1],0)!=0; return 62*len(w)+int((w.any(2)*((c1-c0-w[:,:,::-1].argmax(2))-w.argmax(2)+25)).sum())
def areas(n=3):
    """Her hair beside that, on each side in so many pieces about as heavy as each other: [from row, to row, from column, to column]; and which of every two pictures is a new one there."""
    out=[]; MID=C//2
    for side,(p0,p1) in enumerate(((0,MID),(MID,C))):
        cs=np.where(MV[:,p0:p1].any(0))[0]+p0; c0,c1=int(cs[0]),int(cs[-1])+1; rows=np.where(MV[:,c0:c1].any(1))[0]; a,end=int(rows[0]),int(rows[-1])+1; W_=np.array([cost(r,r+1,c0,c1) for r in range(a,end)]); at=min(([a,x,y,end] for x in range(a+12,end-24) for y in range(x+12,end-11)),key=lambda q:max(W_[q[i]-a:q[i+1]-a].sum() for i in range(3)))
        for k in range(n): out.append([at[k],at[k+1],c0,c1]); print('hair',out[-1],cost(*out[-1]))
    return out
AREAS=areas()
for k,(r0,r1,c0,c1) in enumerate(AREAS):
    odd=(k%3+k//3)%2; q=np.arange(ROUND); q=q-((q+odd)%2); g=np.s_[:,r0:r1,c0:c1]; OUT[g]=OUT[q%ROUND][g]
B=np.where(INSIDE,B,OUT); A=np.where(INSIDE,A,OUT[np.arange(N)%ROUND]); D=A!=B[np.arange(N)%ROUND]; assert not D[:,~INSIDE].any(); MW=MV
def cuts(MOST=100000,HOLD=3):
    '''Where each drawing of the scene begins: what stands still in it is in it once, what moves with every picture, and the odd rows and the even ones by themselves.'''
    F=np.where(MW,0,A); ch=(F!=np.roll(F,1,0)); still=9500; out=[0]
    a=0
    while a<N:
        m=np.zeros((R,C),bool); n=[1,1]; b=a+1
        while b<N+HOLD:
            m|=ch[b%N]; 
            for l in (0,1): n[l]+=bool(ch[b%N][l::2].any())
            c=still
            for l in (0,1):
                k=m[l::2]; t=k.any(1); w=C-k[:,::-1].argmax(1)-k.argmax(1); c+=n[l]*(int((t*(w*.86+27)).sum())+48)
            if c>MOST: break
            b+=1
        b=max(a+4,b-HOLD)
        if b>=N: return out
        out.append(b); a=b
def runs(m): return [[r,int(a),int(b-a)] for r,l in enumerate(m) for a,b in zip(*(np.where(np.diff(np.r_[0,l.astype(int),0])==k)[0] for k in (1,-1)))]
def around(LOBES=14):
    '''How far the water reaches from its middle at its widest and at its narrowest (which is never within the reach of her hair), all around, in units of the box of 560 by 462.'''
    reach=np.max([hair(w)[0] for w in np.linspace(0,2*np.pi,9)[:-1]],0); bd=she(LOCAL[224],LOCAL[224])[1][G]; q=lambda x:cv2.resize(x.astype(np.float32),(560,462),interpolation=cv2.INTER_AREA)
    a,hr,body=q(CLOUD),q(reach),q(bd); y,x=np.mgrid[0:462,0:560]; w=a>.45; cx,cy=x[w].mean(),y[w].mean(); r,t=np.hypot(x-cx,y-cy),np.arctan2(y-cy,x-cx); out=[]
    hr=cv2.morphologyEx((hr>.5).astype(np.uint8),cv2.MORPH_OPEN,np.ones((25,25)))>0
    for i in range(LOBES):
        off=np.abs((t-2*np.pi*i/LOBES+np.pi)%(2*np.pi)-np.pi); s=off<np.pi/LOBES; far=np.percentile(r[s&w],97); near,her=(r[s&k].max(initial=0) for k in (hr,body>.5)); out.append([round(float(far)),round(float(min(far,max(near+10,far*.72,min(her+18,far-34)))))])
    return {'at':[round(float(cx)),round(float(cy))],'edge':out}
def head(i): q=Sc.at(i); return cv2.resize(she(q['f'],q['mo'],q['lids'],q['pose'],0,q['jaw'])[1][G],(C,R),interpolation=cv2.INTER_AREA)>.4
def off(p):
    '''Where she is at any time, in rows, for the shade of the water to keep off: only as far as she moves.'''
    m=np.any(p.map(head,range(0,N,6)),0); fit=round(min(560/(C*6+12),462/(R*12+12))*512)/512; x0,y0=(560/fit-(C*6+12))/2+6,(462/fit-(R*12+12))/2+6; out=[]
    for r,(a,b) in enumerate(CORE):
        k=np.where(m[r,a:b])[0]
        if b>a and len(k): out.append([round((x0+(a+int(k[0]))*6)*fit,1),round((y0+r*12)*fit,1),round((int(k[-1])-int(k[0])+1)*6*fit,1),round(12*fit+.05,1)])
    return out
SMALL=42
def small(i): v=picture(2*np.pi*i/SMALL); return cells(v,96,40),cells(v,48,20)
if __name__=='__main__':
    out=sys.argv[1]
    with Pool(4) as p: S=p.map(small,range(SMALL)); OFF=off(p)
    f=run([s[0] for s in S],None,rows=40); f=run([s[0] for s in S],f[-1],rows=40); f=[f[i*SMALL//ROUND] for i in range(ROUND)]; one=text(run([S[0][1]],None,rows=20),48)
    put=lambda k,t:open(f'{out}/idle-{k}.txt','w').write(t); put(C,text(B,C)); put(f'{C}-scene',scene()); put(96,text(f,96)); put(48,one)
    body=(cv2.resize(she(LOCAL[224],LOCAL[224])[1][G],(C,R),interpolation=cv2.INTER_AREA)>.5)&~(A!=A[0]).any(0)
    for r,(a,b) in enumerate(CORE): body[r,a:b]=False
    d=json.load(open(f'{out}/skin.json')); m=d['modes']; look={**{k:v for k,v in m['idle'].items() if k not in ('areas','water','frames','stream','faces','ways')},'areas':AREAS,'scene':{'of':N,'at':CORE,'cuts':cuts()},'water':{'own':runs(body),**around(),'off':OFF},'frames':[one],'stream':{'dir':'ascii/eris','sizes':[['48',48],['96',96]],'count':ROUND}}
    print('scene in',len(look['scene']['cuts']),look['scene']['cuts']); print(look['water']['edge'],look['water']['at'])
    for k in m:
        if k=='idle' or m[k].get('as')=='idle': m[k]={**look,'label':m[k]['label'],**({'as':'idle'} if k!='idle' else {})}
    open(f'{out}/skin.json','w').write(json.dumps(d,separators=(',',':')))
