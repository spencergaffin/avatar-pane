import numpy as np,sys,re
def cost(A,r0,r1,c0,c1,G):
    mv=(A!=A[0]).any(0)[r0:r1,c0:c1]; w=np.where(mv,A[:,r0:r1,c0:c1],0)!=0; w=w.reshape(-1,w.shape[2]); w=w[w.any(1)]; p=np.pad(w,((0,0),(1,1))).astype(np.int8); d=np.diff(p,axis=1); tot=0
    a=np.argwhere(d==1); b=np.argwhere(d==-1); same=a[1:,0]==b[:-1,0]; gap=a[1:,1]-b[:-1,1]; near=same&(gap<G); return int(w.sum()+gap[near].sum()+34*(~near).sum()+34)
if __name__=='__main__':
    for k in (18,19,20,22,24,27,28,29,30):
        A=np.load(f'{sys.argv[1]}/{k}.npy').astype(int); mv=(A!=A[0]).any(0); print(k,'places',mv.sum(),'signs',((A!=0)&mv).sum(),'changes',int((A!=np.roll(A,1,0)).sum()/len(A)),'cost',{G:cost(A,0,76,0,184,G) for G in (40,30,20)})
