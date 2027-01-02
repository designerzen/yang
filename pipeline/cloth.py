"""cloth.py: cut a silk jacket and trousers, hang them on her and simulate every moment of the form, with the ponytail. -> cloth.npz
Small-step position-based dynamics: cloth keeps its length, bends easily, falls, and is pushed out of the solid body inside it."""
import sys,numpy as np
from numba import njit,prange
from scipy.interpolate import CubicSpline
from scipy.spatial.transform import Rotation as Ro,Slerp
from rig import *
import pymeshlab as ml
EDGE=.0150;SUB=18
hem=hipY-.158;cuff=-.024;ankle=.088
from scipy.interpolate import PchipInterpolator as PC
# ================= patterns: surfaces at rest, with room to move
def jacket(P):
    y=P[...,1];yy=np.clip(y,hem-.05,shY+.10)
    prof=PC([hem-.05,hem,hipY-.06,hipY+.08,hipY+.20,hipY+.34,shY-.06,shY,shY+.07,shY+.10],[.212,.207,.190,.172,.163,.164,.158,.128,.064,.060])(yy)
    dep=PC([hem-.05,hem,hipY-.02,hipY+.2,hipY+.34,shY-.04,shY+.07,shY+.10],[.160,.156,.143,.122,.128,.100,.061,.060])(yy)
    k=np.sqrt((P[...,0]/prof)**2+((P[...,2]+.002)/dep)**2);ds=[(k-1)*np.minimum(prof,dep)*.95]
    for s in'LR':
        j=J[s];ds.append(caps(P,V(np.sign(j['sh'][0])*.035,shY+.030,-.008),j['sh']+V(0,-.020,0),.054,.050))
        ds.append(sm(caps(P,j['sh']-V(0,.018,0),j['el'],.056,.062),caps(P,j['el'],j['wr']+j['d']*.06,.062,.068),.03))
    return union(ds,.03)
def trousers(P):
    ds=[ell(P,V(0,hipY-.01,-.006),(.146,.15,.108))]
    for s in'LR':
        j=J[s];ds.append(sm(caps(P,j['hp']-V(0,.05,0),j['kn'],.090,.084),caps(P,j['kn'],j['an']-V(0,.1,0),.084,.090),.05))
    return union(ds,.022)
def clip(v,t,s):
    """Keep the part of a surface where s>0, cutting triangles cleanly."""
    v=list(map(tuple,v));s=list(s);cut={};out=[]
    def mid(a,b):
        k=(min(a,b),max(a,b))
        if k not in cut:q=s[a]/(s[a]-s[b]);cut[k]=len(v);v.append(tuple(np.array(v[a])*(1-q)+np.array(v[b])*q));s.append(0.)
        return cut[k]
    for f in t:
        p=[s[i]>0 for i in f];n=sum(p)
        if n==3:out.append(tuple(f))
        elif n==1:i=p.index(True);a,b,c=f[i],f[(i+1)%3],f[(i+2)%3];out.append((a,mid(a,b),mid(a,c)))
        elif n==2:i=p.index(False);a,b,c=f[i],f[(i+1)%3],f[(i+2)%3];x,y=mid(a,b),mid(a,c);out+= [(x,b,c),(x,c,y)]
    v=np.array(v);out=np.array(out);u,i=np.unique(out,return_inverse=True);return v[u],i.reshape(-1,3)
def even(v,t):
    m=ml.MeshSet();m.add_mesh(ml.Mesh(v,t));m.meshing_merge_close_vertices(threshold=ml.PureValue(.0012));m.meshing_isotropic_explicit_remeshing(iterations=12,targetlen=ml.PureValue(EDGE),featuredeg=180,checksurfdist=False)
    m.meshing_remove_unreferenced_vertices();q=m.current_mesh();return q.vertex_matrix(),q.face_matrix().astype(int)
def garment(f,lo,hi,keep):
    v,n,t=surface(f,lo,hi,.008);v,t=clip(v,t,keep(v));v,t=even(v,t);N=np.stack([f(v+I[i]*1e-3)-f(v-I[i]*1e-3) for i in range(3)],-1);c=np.cross(v[t[:,1]]-v[t[:,0]],v[t[:,2]]-v[t[:,0]])
    return v,(t[:,::-1] if (c*N[t[:,0]]).sum()<0 else t)
def jkeep(v):
    s=np.minimum(v[:,1]-hem,shY+.082-v[:,1])
    for q in'LR':j=J[q];near=caps(v,j['el'],j['wr']+j['d']*.05,.0)<.11;s=np.where(near,np.minimum(s,-(v-j['wr'])@j['d']-cuff),s)
    slit=np.maximum(np.abs(v[:,2]+.004)-.0012-.030*np.clip(hem+.11-v[:,1],0,1)*.2,v[:,1]-(hem+.11));return np.minimum(s,np.where(np.abs(v[:,0])>.08,slit,1))
jv,jt=garment(jacket,(-.66,hem-.04,-.2),(.66,shY+.12,.2),jkeep)
tv,tt=garment(trousers,(-.24,-.03,-.17),(.24,hipY+.17,.17),lambda v:np.minimum(v[:,1]-ankle,hipY+.045-v[:,1]))
# ---- ponytail: a rope of beads, dressed with hair later
NT=18;tie=E0=rest['head'][0]+V(0,.010,-.090);TL=.47
hv=tie+np.stack([0*np.arange(NT),-np.linspace(0,TL,NT),-.018*np.ones(NT)],1);hv[0]=tie;hv[1]=tie+V(0,-.012,-.022)
n1,n2=len(jv),len(tv);X0=np.concatenate([jv,tv,hv]);N=len(X0);T=np.concatenate([jt,tt+n1]);print('jacket',n1,len(jt),'trousers',n2,len(tt))
# ================= which bones carry each point: used to pin, and to store only what differs from a stiff suit
BI={b:i for i,b in enumerate(BONES)};W=np.zeros((N,len(BONES)))
def soft(v,segs,tau):
    d=np.full((len(v),len(BONES)),9.)
    for b,f in segs.items():d[:,BI[b]]=np.maximum(f(v),0)
    d-=d.min(1,keepdims=True);w=np.exp(-d/tau);w[w<.02]=0;return w/w.sum(1,keepdims=True)
core={'pelvis':lambda v:box(v,V(0,hipY-.07,0),(.17,.13,.12),.05),'spine':lambda v:box(v,V(0,hipY+.17,0),(.15,.07,.10),.05),'chest':lambda v:box(v,V(0,shY-.09,0),(.14,.13,.10),.05)}
sj=dict(core);st={'pelvis':lambda v:box(v,V(0,hipY,0),(.14,.07,.10),.05)}
for s in'LR':
    j=J[s];sj['clav'+s]=lambda v,j=j:caps(v,V(np.sign(j['sh'][0])*.08,shY+.01,0),j['sh'],.055);sj['uarm'+s]=lambda v,j=j:caps(v,j['sh']+j['d']*.05,j['el'],.05);sj['farm'+s]=lambda v,j=j:caps(v,j['el'],j['wr'],.05)
    st['thigh'+s]=lambda v,j=j:caps(v,j['hp']-V(0,.08,0),j['kn'],.07);st['shin'+s]=lambda v,j=j:caps(v,j['kn'],j['an'],.07)
W[:n1]=soft(jv,sj,.026);W[n1:n1+n2]=soft(tv,st,.022);W[n1+n2:,BI['chest']]=1
sk=ss(hipY+.02,hem,jv[:,1])*.5*(np.abs(jv[:,0])<.25)*(W[:n1,[BI[b+s] for b in('uarm','farm') for s in'LR']].sum(1)<.3);r=ss(-.10,.10,jv[:,0]);W[:n1]*=(1-sk)[:,None];W[:n1,BI['thighL']]+=sk*r;W[:n1,BI['thighR']]+=sk*(1-r)
o4=np.argsort(-W,1)[:,:4];w4=np.take_along_axis(W,o4,1);w4=np.round(w4/w4.sum(1,keepdims=True)*255);w4[:,0]+=255-w4.sum(1);w4/=255
# ================= her motion, exactly as published, led in from the resting pose
F=M['frames'];raw=np.fromfile(D+'motion.bin','<i2').reshape(F,M['stride']).astype(float);root=raw[:,:3]/5000;q=raw[:,3:3+4*len(BONES)].reshape(F,-1,4);LEAD=45
RW=np.stack([Ro.from_quat(q[:,i]).as_matrix() for i in range(len(BONES))],1)
lead=np.stack([Slerp([0,1],Ro.from_matrix(np.stack([rest[b][1],RW[0,i]])))(ss(0,1,np.arange(LEAD)/LEAD*1.25)).as_matrix() for i,b in enumerate(BONES)],1)
RW=np.concatenate([lead,RW]);r0=np.array([0,hipY,0]);e=ss(0,1,np.arange(LEAD)/LEAD*1.25)[:,None];root=np.concatenate([r0*(1-e)+root[0]*e,root]);TF=F+LEAD
R=lambda b:RW[:,BI[b]];ax=lambda b,v:np.einsum('tij,j->ti',R(b),np.array(v,float))
P={};P['pelvis']=P['spine']=root;P['chest']=P['neck']=root+ax('spine',(0,L['torso'],0));P['head']=P['neck']+ax('neck',(0,L['neck'],0))
for s,g in(('L',1),('R',-1)):
    P['clav'+s]=P['neck'];P['uarm'+s]=P['neck']+ax('clav'+s,(g*L['sh']/2,0,0));P['farm'+s]=P['uarm'+s]+ax('uarm'+s,(0,-L['uarm'],0));P['hand'+s]=P['farm'+s]+ax('farm'+s,(0,-L['farm'],0))
    P['thigh'+s]=root+ax('pelvis',(g*L['hip']/2,0,0));P['shin'+s]=P['thigh'+s]+ax('thigh'+s,(0,-L['thigh'],0));P['foot'+s]=P['shin'+s]+ax('shin'+s,(0,-L['shin'],0))
SM=np.stack([RW[:,i]@rest[b][1].T for i,b in enumerate(BONES)],1);ST=np.stack([P[b] for b in BONES],1)-np.einsum('tbij,bj->tbi',SM,np.array([rest[b][0] for b in BONES]))
def skin(ix,f=slice(None)):    # where a stiff suit would be
    o=0
    for k in range(4):b=o4[ix,k];o=o+w4[ix,k][None,:,None]*(np.einsum('tvij,vj->tvi',SM[f][:,b],X0[ix])+ST[f][:,b])
    return o
# ================= the body inside: capsules, and an oval trunk. Bits say which cloth each one meets
SLV={'L':1,'R':2};BODY,TRO,TAIL=4,8,16;cap=[];at=lambda b,v:P[b]+ax(b,v)
def C(a,b,ra,rb,meets,grow=0.):cap.append((a,b,ra,rb,meets,grow))
for s,g in(('L',1),('R',-1)):
    o='R' if s=='L' else'L';own=SLV[s];sh,el,wr=P['uarm'+s],P['farm'+s],P['hand'+s]
    C(at('clav'+s,(g*.045,.022,-.012)),sh,.044,.034,own|BODY|TAIL);C(sh,el,.039,.036,own);C(sh,sh+(el-sh)*.45,.039,.038,BODY);C(el,wr,.037,.026,own);C(wr,at('hand'+s,(0,-.09,0)),.027,.030,own)
    C(el,wr,.045,.045,SLV[o],.012)
    hp,kn,an=P['thigh'+s],P['shin'+s],P['foot'+s]
    C(hp,kn,.080,.054,TRO);C(hp,kn,.092,.072,BODY|own|SLV[o]);C(kn,kn+(an-kn)*.35,.052,.053,TRO);C(kn+(an-kn)*.35,an,.053,.038,TRO);C(at('foot'+s,(0,-.040,-.035)),at('foot'+s,(0,-.045,.11)),.034,.036,TRO)
    C(at('pelvis',(g*.060,-.045,-.034)),at('pelvis',(g*.060,-.050,-.030)),.086,.086,TRO|BODY);C(at('chest',(g*.052,-.140,.022)),at('chest',(g*.052,-.185,.020)),.074,.070,BODY|own|SLV[o])
C(at('head',(0,.03,-.005)),at('neck',(0,.06,-.01)),.088,.055,TAIL)
CA=np.stack([c[0] for c in cap],1);CB=np.stack([c[1] for c in cap],1);CR=np.array([[c[2],c[3],c[5]] for c in cap]);CM=np.array([c[4] for c in cap])
TR=np.stack([root,R('spine')[...,1],R('pelvis')[...,0],R('chest')[...,0]],1)
HH=np.array([-.14,-.06,.02,.10,.18,.26,.34,.42,.48,.55]);HX=np.array([.148,.160,.150,.130,.120,.126,.136,.138,.118,.058]);HZ=np.array([.100,.110,.104,.092,.085,.090,.096,.088,.073,.054])
# ================= cloth
arm=[caps(jv,J[s]['sh']+J[s]['d']*.075,J[s]['wr']+J[s]['d']*.03,.0)<.088 for s in'LR'];kind=np.full(N,BODY);kind[:n1][arm[0]]=1;kind[:n1][arm[1]]=2;kind[n1:n1+n2]=TRO;kind[n1+n2:]=TAIL
skinR=np.full(N,.004);skinR[:n1]=.008;skinR[n1+n2:]=.019;trunkR=np.full(N,.004);trunkR[:n1]=.013;trunkR[:n1][arm[0]|arm[1]]=.034;trunkR[n1+n2:]=.034
# a leash from each point to where a stiff suit would be, always shorter than the tube is wide, so no limb can slip out of its sleeve
leash=np.full(N,9.);leash[:n1]=.045+.065*ss(hipY+.06,hem,jv[:,1])
for i,s in enumerate('LR'):j=J[s];k=arm[i];leash[:n1][k]=.040+.024*ss(.05,L['uarm']+L['farm'],(jv[k]-j['sh'])@j['d'])
leash[n1:n1+n2]=.022+.040*ss(hipY-.06,hipY-.45,tv[:,1])
pin=np.zeros(N,bool);pin[:n1]=jv[:,1]>shY+.052;pin[n1:n1+n2]=tv[:,1]>hipY+.015;pin[n1+n2:n1+n2+2]=True;W[n1+n2:n1+n2+2]=0;o4[n1+n2:n1+n2+2]=BI['head'];w4[n1+n2:n1+n2+2]=[1,0,0,0]
es=np.sort(np.concatenate([T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]),1);op=np.concatenate([T[:,2],T[:,0],T[:,1]]);o=np.lexsort((es[:,1],es[:,0]));es,op=es[o],op[o];same=(es[1:]==es[:-1]).all(1);E1=es[np.r_[True,~same]];bd=np.stack([op[:-1][same],op[1:][same]],1)
h=np.arange(n1+n2,N);E1=np.concatenate([E1,np.stack([h[:-1],h[1:]],1)]);b2=np.stack([h[:-2],h[2:]],1);E2=np.concatenate([bd,b2]);rng=np.random.default_rng(0);E1=E1[rng.permutation(len(E1))];pm=rng.permutation(len(E2));E2=E2[pm]
l1=np.linalg.norm(X0[E1[:,0]]-X0[E1[:,1]],axis=1);l2=np.linalg.norm(X0[E2[:,0]]-X0[E2[:,1]],axis=1);soft2=np.r_[np.full(len(bd),.022),np.full(len(b2),.05)][pm]          # share of a bend straightened each small step: silk hardly resists
print('points',N,'threads',len(E1),'folds',len(E2),'pinned',pin.sum())
@njit(fastmath=True,parallel=True,cache=True)
def collide(p,x,kind,skinR,trunkR,pin,a,b,a0,b0,CR,CM,tr,tr0,HH,HX,HZ):
    for i in prange(len(p)):
        if pin[i]:continue
        px,py,pz=p[i,0],p[i,1],p[i,2]
        for c in range(len(CM)):
            if not(CM[c]&kind[i]):continue
            ux,uy,uz=b[c,0]-a[c,0],b[c,1]-a[c,1],b[c,2]-a[c,2];wx,wy,wz=px-a[c,0],py-a[c,1],pz-a[c,2];t=(wx*ux+wy*uy+wz*uz)/(ux*ux+uy*uy+uz*uz+1e-12);t=min(1.,max(0.,t))
            dx,dy,dz=wx-t*ux,wy-t*uy,wz-t*uz;r=CR[c,0]*(1-t)+CR[c,1]*t+skinR[i]+CR[c,2];d2=dx*dx+dy*dy+dz*dz
            if d2<r*r:
                d=np.sqrt(d2)+1e-9;nx,ny,nz=dx/d,dy/d,dz/d;pen=r-d;px+=nx*pen;py+=ny*pen;pz+=nz*pen
                mx=(px-x[i,0])-((a[c,0]-a0[c,0])*(1-t)+(b[c,0]-b0[c,0])*t);my=(py-x[i,1])-((a[c,1]-a0[c,1])*(1-t)+(b[c,1]-b0[c,1])*t);mz=(pz-x[i,2])-((a[c,2]-a0[c,2])*(1-t)+(b[c,2]-b0[c,2])*t)
                q=mx*nx+my*ny+mz*nz;mx-=q*nx;my-=q*ny;mz-=q*nz;m=np.sqrt(mx*mx+my*my+mz*mz)+1e-12;f=min(1.,.30*pen/m);px-=mx*f;py-=my*f;pz-=mz*f
        if kind[i]!=8 or True:
            rx,ry,rz=px-tr[0,0],py-tr[0,1],pz-tr[0,2];sx,sy,sz=tr[1,0],tr[1,1],tr[1,2];h=rx*sx+ry*sy+rz*sz
            if -.14<h<.55:
                f=min(1.,max(0.,h/.494));ex=tr[2,0]*(1-f)+tr[3,0]*f;ey=tr[2,1]*(1-f)+tr[3,1]*f;ez=tr[2,2]*(1-f)+tr[3,2]*f;q=ex*sx+ey*sy+ez*sz;ex-=q*sx;ey-=q*sy;ez-=q*sz;q=np.sqrt(ex*ex+ey*ey+ez*ez)+1e-9;ex/=q;ey/=q;ez/=q
                zx,zy,zz=ey*sz-ez*sy,ez*sx-ex*sz,ex*sy-ey*sx;A=np.interp(h,HH,HX)+trunkR[i];B=np.interp(h,HH,HZ)+trunkR[i];u=rx*ex+ry*ey+rz*ez;w=rx*zx+ry*zy+rz*zz;k=np.sqrt((u/A)**2+(w/B)**2)
                if 1e-4<k<1:
                    gu,gw=u/(A*A),w/(B*B);gl=np.sqrt(gu*gu+gw*gw);d=(1-k)*k/gl;gu/=gl;gw/=gl;nx,ny,nz=ex*gu+zx*gw,ey*gu+zy*gw,ez*gu+zz*gw;px+=nx*d;py+=ny*d;pz+=nz*d
                    mx,my,mz=px-x[i,0]-(tr[0,0]-tr0[0,0]),py-x[i,1]-(tr[0,1]-tr0[0,1]),pz-x[i,2]-(tr[0,2]-tr0[0,2]);q=mx*nx+my*ny+mz*nz;mx-=q*nx;my-=q*ny;mz-=q*nz;m=np.sqrt(mx*mx+my*my+mz*mz)+1e-12;f=min(1.,.30*d/m);px-=mx*f;py-=my*f;pz-=mz*f
        if py<.006:py=.006
        p[i,0],p[i,1],p[i,2]=px,py,pz
@njit(fastmath=True,cache=True)
def pull(p,im,E,l,k):
    for c in range(len(E)):
        i,j=E[c,0],E[c,1];w=im[i]+im[j]
        if w==0:continue
        dx,dy,dz=p[i,0]-p[j,0],p[i,1]-p[j,1],p[i,2]-p[j,2];d=np.sqrt(dx*dx+dy*dy+dz*dz)+1e-12;s=(d-l[c])/d/w*k[c];a=s*im[i];b=s*im[j];p[i,0]-=a*dx;p[i,1]-=a*dy;p[i,2]-=a*dz;p[j,0]+=b*dx;p[j,1]+=b*dy;p[j,2]+=b*dz
@njit(fastmath=True,cache=True)
def hold(p,s0,s1,u,leash):
    for i in range(len(p)):
        if leash[i]>1:continue
        x,y,z=[p[i,c]-s0[i,c]*(1-u)-s1[i,c]*u for c in range(3)];d=np.sqrt(x*x+y*y+z*z)
        if d>leash[i]:k=(1-leash[i]/d)*.5;p[i,0]-=x*k;p[i,1]-=y*k;p[i,2]-=z*k
def main(stop=None,save='cloth.npz'):
    pi=np.flatnonzero(pin);PP=np.concatenate([skin(pi,slice(a,a+500)) for a in range(0,TF,500)]);t=np.arange(TF);fa,fb,ft,fp=[CubicSpline(t,y,axis=0) for y in(CA,CB,TR,PP)]
    x=X0.copy();v=np.zeros_like(x);im=(~pin).astype(float);dt=1/(M['fps']*SUB);k1=np.ones(len(E1));out=np.zeros((F,N,3),np.float32);end=TF if stop is None else LEAD+stop;prev=None
    every=np.arange(N);s1=skin(every,slice(0,1))[0]
    for f in range(end-1 if stop is None else end):
        s0=s1;s1=skin(every,slice(f+1,f+2))[0]
        u=f+np.arange(0,SUB+1)/SUB;a,b,tr,pp=fa(u),fb(u),ft(u),fp(u)
        for k in range(1,SUB+1):
            v[:,1]-=9.81*dt;v*=np.exp(-2.2*dt);p=x+v*dt;p[pi]=pp[k];pull(p,im,E1,l1,k1);pull(p,im,E2,l2,soft2);pull(p,im,E1[::-1],l1[::-1],k1);hold(p,s0,s1,k/SUB,leash)
            collide(p,x,kind,skinR,trunkR,pin,a[k],b[k],a[k-1],b[k-1],CR,CM,tr[k],tr[k-1],HH,HX,HZ);v=(p-x)/dt;s=np.linalg.norm(v,axis=1);v*=np.minimum(1,4/(s+1e-9))[:,None];x=p
        if f+1>=LEAD and f+1-LEAD<F:out[f+1-LEAD]=x
        if f==LEAD-1:pass
        if f%400==0:print(f,'stretch p50 p99 %.3f %.3f'%tuple(np.percentile(np.linalg.norm(x[E1[:,0]]-x[E1[:,1]],axis=1)/l1,[50,99])),'speed',np.abs(v).max().round(2),flush=True)
    np.savez(save,X=out,X0=X0,T=T,o4=o4,w4=w4,n=np.array([n1,n2,NT]),kind=kind);return out
if __name__=='__main__':main(int(sys.argv[1]) if len(sys.argv)>1 else None)
