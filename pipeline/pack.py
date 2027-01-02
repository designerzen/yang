"""pack.py: shrink the simulated cloth so a browser can play it. -> public/data/cloth.{bin,json}
Each point is stored as its distance from a stiff suit on the same skeleton, turned with the nearby bones. Region by region
those distances are mixtures of a few dozen shapes, so the file holds the shapes, and how much of each at every moment."""
import json,sys,numpy as np
import cloth as K
from scipy.spatial.transform import Rotation as Ro
from scipy.sparse import csr_matrix,diags
from scipy.sparse.linalg import svds
from rig import *
S=np.load('cloth.npz');X=S['X'];X0=S['X0'];T=S['T'];o4=S['o4'];w4=S['w4'];n1,n2,nt=map(int,S['n']);N=len(X0);F=len(X);SM,ST=K.SM[K.LEAD:],K.ST[K.LEAD:];n=n1+n2
QB=Ro.from_matrix(SM.reshape(-1,3,3)).as_quat().reshape(F,-1,4)
def frame(f):
    """Where the stiff suit is, and how it is turned: the bones' rotations averaged, never squashed."""
    suit=sum(w4[:,k][None,:,None]*(np.einsum('tvij,vj->tvi',SM[f][:,o4[:,k]],X0)+ST[f][:,o4[:,k]]) for k in range(4));q0=QB[f][:,o4[:,0]];q=0
    for k in range(4):p=QB[f][:,o4[:,k]];q=q+w4[:,k][None,:,None]*p*np.where((p*q0).sum(-1,keepdims=True)<0,-1,1)
    return suit,q/np.linalg.norm(q,axis=-1,keepdims=True)
def turn(q,v,back=False):
    u=-q[...,:3] if back else q[...,:3];t=2*np.cross(u,v);return v+q[...,3:]*t+np.cross(u,t)
DX=np.zeros((F,N,3),np.float32)
for a in range(0,F,200):s,q=frame(slice(a,a+200));DX[a:a+200]=turn(q,X[a:a+200]-s,True)
print('distance from the suit, mm',np.percentile(np.linalg.norm(DX[::20],axis=-1)*1000,[50,95,100]).round(0),flush=True)
# iron out crumples smaller than the mesh can show; they only read as tears
e=np.unique(np.sort(np.concatenate([T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]),1),axis=0);A=csr_matrix((np.ones(len(e)*2,np.float32),(np.r_[e[:,0],e[:,1]],np.r_[e[:,1],e[:,0]])),(N,N));c=np.asarray(A.sum(1)).ravel();A=diags((.5/np.maximum(c,1)).astype(np.float32))@A+diags(np.where(c>0,.5,1).astype(np.float32))
for a in range(0,F,200):
    Y=DX[a:a+200].transpose(1,0,2).reshape(N,-1)
    for _ in range(3):Y=A@Y
    DX[a:a+200]=Y.reshape(N,-1,3).transpose(1,0,2)
# ---- regions, overlapping softly so no seam shows
v=X0;sl=ss(.15,.10,np.stack([K.caps(v,J[s]['sh']+J[s]['d']*.05,J[s]['wr']+J[s]['d']*.06,.0) for s in'LR'],1))*ss(.16,.20,np.abs(v[:,:1]));jk=np.arange(N)<n1;tr=(np.arange(N)>=n1)&(np.arange(N)<n);ta=np.arange(N)>=n
L_,R_=sl[:,0]*jk*(v[:,0]>0),sl[:,1]*jk*(v[:,0]<0);rest_=jk*(1-L_-R_);lo=ss(hipY+.14,hipY+.02,v[:,1]);side=ss(-.045,.045,v[:,0])
REG=dict(sleeveL=(L_,32),sleeveR=(R_,32),body=(rest_*(1-lo),16),skirt=(rest_*lo,32),legL=(tr*side,28),legR=(tr*(1-side),28),tail=(ta*1.,14));FINE=12   # the strongest dozen amounts get 16 bits, the rest 8
bufs=[];off=0
def put(a):
    global off
    b=a.tobytes();b+=b'\0'*(-len(b)%4);o=off;bufs.append(b);off+=len(b);return o
parts=[];back=np.zeros_like(DX)
for name,(w,k) in REG.items():
    ix=np.flatnonzero(w>.004);Y=(DX[:,ix]*w[ix][None,:,None]).reshape(F,-1);mu=Y.mean(0);Y=Y-mu;u,s,B=svds(Y,k=k,random_state=0);o=np.argsort(-s);B=B[o];C=Y@B.T
    cm=np.abs(C).max(0);B=B*cm[:,None];C=C/cm;bm=np.abs(B).max(1);Bq=np.round(B/bm[:,None]*127).astype('i1');fine=min(k,FINE);hi=np.round(C[:,:fine]*32767).astype('<i2');lo8=np.round(C[:,fine:]*127).astype('i1')
    rec=mu+np.concatenate([hi/32767.,lo8/127.],1)@(Bq/127.*bm[:,None]);back[:,ix]+=rec.reshape(F,-1,3)
    parts.append(dict(name=name,n=len(ix),k=k,fine=fine,ix=put(ix.astype('<u2')),mean=put(mu.astype('<f4')),max=[float('%.5g'%x) for x in bm],basis=put(Bq),amount=put(hi),less=put(lo8)));print(name,len(ix),k,off,flush=True)
err=np.linalg.norm(back-DX,axis=-1)*1000
for nm,m in(('jacket',jk),('trousers',tr),('tail',ta)):print(nm,'lost, mm: typical %.1f  p95 %.1f  p99.9 %.0f  worst %.0f'%(np.median(err[:,m]),np.percentile(err[::5,m],95),np.percentile(err[::5,m],99.9),err[:,m].max()))
# the waist of the trousers is always under the jacket
T=T[(T<n1).all(1)|(X0[T][:,:,1].max(1)<hipY+.005)]
info=dict(verts=n,tail=nt,frames=F,tris=len(T),jacket=n1,hem=round(K.hem,4),rest=put(np.round(X0*15000).astype('<i2')),idx=put(o4.astype('u1')),wgt=put(np.round(w4*255).astype('u1')),tri=put(T.astype('<u2')),parts=parts,posScale=15000)
open(D+'cloth.bin','wb').write(b''.join(bufs));json.dump(info,open(D+'cloth.json','w'));print('bytes',off)
np.save('back.npy',back[::10])
