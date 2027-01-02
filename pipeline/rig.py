"""rig.py: the resting skeleton shared by the figure and its clothes. Metres, Y up, +Z forward, her left = +X."""
import numpy as np,json,os
D=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','public','data','')
M=json.load(open(D+'motion.json'));L=M['lengths'];BONES=list(M['bones'])
A=L['ankle'];hipY=A+L['shin']+L['thigh'];shY=hipY+L['torso'];earY=shY+L['neck'];hx=L['hip']/2;sx=L['sh']/2
V=lambda *a:np.array(a,float)
U=lambda v:v/(np.linalg.norm(v,axis=-1,keepdims=True)+1e-12)
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
Z=V(0,0,1);I=np.eye(3);rest={};J={}                                     # bone -> (origin, 3x3)
rest['pelvis']=rest['spine']=(V(0,hipY,0),I);rest['chest']=rest['neck']=(V(0,shY,0),I);rest['head']=(V(0,earY,0),I)
for s,g in(('L',1),('R',-1)):
    a=np.radians(38);d=V(g*np.sin(a),-np.cos(a),0);sh=V(g*sx,shY,0);el=sh+d*L['uarm'];wr=el+d*L['farm'];y=-d
    fz=-Z;fx=np.cross(y,fz);rest['clav'+s]=(V(0,shY,0),I);rest['uarm'+s]=(sh,np.stack([fx,y,fz],1))
    hm=np.stack([Z,y,np.cross(Z,y)],1);rest['farm'+s]=(el,hm);rest['hand'+s]=(wr,hm)
    hp=V(g*hx,hipY,0);kn=V(g*hx,A+L['shin'],0);an=V(g*hx,A,0);rest['thigh'+s]=(hp,I);rest['shin'+s]=(kn,I);rest['foot'+s]=(an,I)
    J[s]=dict(sh=sh,el=el,wr=wr,hp=hp,kn=kn,an=an,hm=hm,d=d)
# ---- distance fields
def caps(P,a,b,r0,r1=None):
    r1=r0 if r1 is None else r1;ba=b-a;pa=P-a;h=np.clip((pa@ba)/(ba@ba),0,1);return np.linalg.norm(pa-h[...,None]*ba,axis=-1)-(r0+(r1-r0)*h)
def ell(P,c,r):q=P-c;r=np.array(r);k0=np.linalg.norm(q/r,axis=-1);k1=np.linalg.norm(q/r**2,axis=-1)+1e-9;return k0*(k0-1)/k1
def box(P,c,h,r):q=np.abs(P-c)-(np.array(h)-r);return np.linalg.norm(np.maximum(q,0),axis=-1)+np.minimum(q.max(-1),0)-r
def sm(a,b,k):h=np.clip(.5+.5*(b-a)/k,0,1);return b+(a-b)*h-k*h*(1-h)
smax=lambda a,b,k:-sm(-a,-b,k)
def union(ds,k):
    d=ds[0]
    for e in ds[1:]:d=sm(d,e,k)
    return d
def surface(f,lo,hi,h):
    """Triangulate f=0. Returns vertices, outward normals, triangles."""
    from skimage.measure import marching_cubes
    lo,hi=np.array(lo),np.array(hi);n=np.ceil((hi-lo)/h).astype(int)+1;ax=[lo[i]+np.arange(n[i])*h for i in range(3)];D_=np.empty(n,np.float32)
    for i in range(0,n[0],16):D_[i:i+16]=f(np.stack(np.meshgrid(ax[0][i:i+16],ax[1],ax[2],indexing='ij'),-1))
    v,t,_,_=marching_cubes(D_,0,spacing=(h,)*3);v=v+lo;e=1e-3;N=U(np.stack([f(v+I[i]*e)-f(v-I[i]*e) for i in range(3)],-1))
    c=np.cross(v[t[:,1]]-v[t[:,0]],v[t[:,2]]-v[t[:,0]])
    return v,N,(t[:,::-1] if (c*N[t[:,0]]).sum()<0 else t)
def normals(v,t):
    n=np.zeros_like(v);c=np.cross(v[t[:,1]]-v[t[:,0]],v[t[:,2]]-v[t[:,0]])
    for k in range(3):np.add.at(n,t[:,k],c)
    return U(n)
