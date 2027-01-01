"""audit.py: read the published motion back and report what no body could do: joints past their range, and limbs inside the body."""
import numpy as np,json,sys
from scipy.spatial.transform import Rotation as Ro
D=sys.argv[1] if len(sys.argv)>1 else '../../public/data/';M=json.load(open(D+'motion.json'));d=np.fromfile(D+'motion.bin','<i2').reshape(M['frames'],M['stride']).astype(float)
root=d[:,:3]/5000;nb=len(M['bones']);Q=d[:,3:3+4*nb].reshape(-1,nb,4);B={b:Ro.from_quat(Q[:,i]).as_matrix() for i,b in enumerate(M['bones'])};L=M['lengths'];T=len(d);tm=np.array(M['timeMap']);src=np.interp(np.arange(T)/M['fps'],tm[:,0],tm[:,1])
rel=lambda a,b:np.einsum('tji,tjk->tik',B[a],B[b])
def rep(n,x,lo,hi):
    o=np.maximum(lo-x,x-hi).clip(0);print(f'{n:22s} p1 {np.percentile(x,1):6.0f} med {np.median(x):6.0f} p99 {np.percentile(x,99):6.0f}  ok [{lo:4},{hi:4}]  out {100*(o>0).mean():5.1f}%  worst {o.max():4.0f} at film {src[o.argmax()]:.1f}')
deg=np.degrees
for s,g in(('L',1),('R',-1)):
    u=-B['uarm'+s][...,1];f=-B['farm'+s][...,1];h=-B['hand'+s][...,1];c=np.einsum('tji,tj->ti',B['chest'],u)
    rep('elbow flex '+s,deg(np.arccos(np.clip((u*f).sum(-1),-1,1))),0,145)
    # elbow pits: humerus local x is hinge; forearm must stay in the plane
    l=np.einsum('tji,tj->ti',B['uarm'+s],f);rep('elbow sideways '+s,deg(np.arcsin(np.clip(l[:,0],-1,1))),-12,12);rep('elbow hinge fwd '+s,deg(np.arctan2(-l[:,2],-l[:,1])),-5,150)
    rep('arm behind '+s,deg(np.arcsin(-c[:,2])),-90,50);rep('arm across '+s,deg(np.arctan2(-c[:,0]*g,np.maximum(c[:,2],1e-3)))*(c[:,2]>.2),-90,45);
    R=rel('farm'+s,'hand'+s);hz=R[...,1];rep('wrist bend total '+s,deg(np.arccos(np.clip(hz[:,1],-1,1))),0,80);rep('wrist radial/ulnar '+s,deg(np.arcsin(np.clip(hz[:,2],-1,1))),-35,35)
    t=align=None
    Y=R@np.array([0,0,0]);sw=Ro.from_matrix(R).as_quat();tw=2*np.arctan2(sw[:,1],sw[:,3]);rep('wrist twist '+s,deg((tw+np.pi)%(2*np.pi)-np.pi),-20,20)
    R=rel('uarm'+s,'farm'+s);q=Ro.from_matrix(R).as_quat();rep('pronation rel '+s,(deg(2*np.arctan2(q[:,1],q[:,3]))+180)%360-180,-360,360)
    R=rel('pelvis','thigh'+s);a=-R[...,1];rep('hip flex '+s,deg(np.arctan2(a[:,2],-a[:,1])),-20,120);rep('hip abd '+s,deg(np.arcsin(a[:,0]*g)),-25,45)
    q=Ro.from_matrix(R).as_quat();rep('hip ext-rot '+s,g*((deg(2*np.arctan2(q[:,1],q[:,3]))+180)%360-180),-40,50)
    R=rel('thigh'+s,'shin'+s);a=-R[...,1];rep('knee flex '+s,deg(np.arctan2(-a[:,2],-a[:,1])),-3,140);rep('knee sideways '+s,deg(np.arcsin(a[:,0])),-6,6);q=Ro.from_matrix(R).as_quat();rep('knee twist '+s,g*((deg(2*np.arctan2(q[:,1],q[:,3]))+180)%360-180),-20,30)
    R=rel('shin'+s,'foot'+s);z=R[...,2];rep('ankle dorsi '+s,deg(np.arcsin(z[:,1])),-50,30);rep('foot turn '+s,g*deg(np.arctan2(z[:,0],z[:,2])),-25,30);rep('foot roll '+s,deg(np.arcsin(np.clip(R[:,1,0],-1,1))),-25,25)
for a,b,n,y,f in(('pelvis','chest','waist',45,40),('chest','head','neck',75,45)):
    e=Ro.from_matrix(rel(a,b)).as_euler('YXZ',degrees=True);rep(n+' turn',e[:,0],-y,y);rep(n+' fold',e[:,1],-25,60);rep(n+' side',e[:,2],-30,30)
# ---- clearances in capsules
A=lambda b,v,l:B[b]@np.array(v,float)*l
n=root+A('spine',(0,1,0),L['torso']);head=n+A('neck',(0,1,0),L['neck']);P={}
for s,g in(('L',1),('R',-1)):
    sh=n+A('clav'+s if 'clav'+s in B else 'chest',(g,0,0),L['sh']/2);el=sh+A('uarm'+s,(0,-1,0),L['uarm']);wr=el+A('farm'+s,(0,-1,0),L['farm']);ft=wr+A('hand'+s,(0,-1,0),.16)
    hp=root+A('pelvis',(g,0,0),L['hip']/2);kn=hp+A('thigh'+s,(0,-1,0),L['thigh']);an=kn+A('shin'+s,(0,-1,0),L['shin']);P[s]=dict(sh=sh,el=el,wr=wr,ft=ft,hp=hp,kn=kn,an=an)
def ell(p,o,R,c,r):   # signed-ish depth into an upright elliptic trunk, metres
    q=np.einsum('tji,tj->ti',R,p-o)-c;k=np.linalg.norm(q/r,axis=-1);return (1-k)*min(r)
def inside(p):
    return np.max([ell(p,n,B['chest'],np.array([0,-.10,0]),np.array([.155,.17,.105])),ell(p,root,B['spine'],np.array([0,.20,0]),np.array([.15,.22,.105])),ell(p,root,B['pelvis'],np.array([0,-.02,0]),np.array([.17,.19,.13])),ell(p,head,B['head'],np.array([0,.0,0]),np.array([.085,.13,.10]))],0)
def seg(a,b,c,e):
    u=b-a;v=e-c;w=a-c;s_=np.linspace(0,1,9);best=np.full(T,9.)
    for x in s_:
        p=a+x*u;k=np.clip(((p-c)*v).sum(-1)/(v*v).sum(-1),0,1);best=np.minimum(best,np.linalg.norm(p-c-k[:,None]*v,axis=-1))
    return best
bad=np.zeros(T)
for s in'LR':
    p=P[s]
    for nm,a,b,r,xs in(('forearm','el','wr',.040,(0,.25,.5,.75,1)),('hand','wr','ft',.015,(.25,.5,.75,1)),('upper arm','sh','el',.035,(.6,.8,1))):
        k=np.max([inside(p[a]*(1-x)+p[b]*x) for x in xs],0);print(f'{nm} {s}: centre line inside trunk/head {100*(k>0).mean():.1f}%, surface {100*(k>-r).mean():.1f}%, deepest {100*(k.max()):.0f} cm at film {src[k.argmax()]:.1f}');bad=np.maximum(bad,k)
    o=P['R' if s=='L' else 'L']
    for nm,a,b in(('forearm','el','wr'),('hand','wr','ft')):
        k=np.min([seg(p[a],p[b],P[q]['hp'],P[q]['kn']) for q in'LR'],0);print(f'{nm} {s} to thighs: closer than 7 cm {100*(k<.07).mean():.1f}%, min {k.min()*100:.0f} cm at {src[k.argmin()]:.1f}')
p,o=P['L'],P['R']
for nm,(a,b),(c,e),r in(('forearm-forearm',('el','wr'),('el','wr'),.08),('hand-forearm',('wr','ft'),('el','wr'),.05),('forearm-hand',('el','wr'),('wr','ft'),.05),('hand-hand',('wr','ft'),('wr','ft'),.025),('thigh-thigh',('hp','kn'),('hp','kn'),.09),('shin-shin',('kn','an'),('kn','an'),.09)):
    k=seg(p[a],p[b],o[c],o[e]);print(f'{nm}: closer than {r*100:.0f} cm {100*(k<r).mean():.1f}%, min {100*k.min():.0f} at {src[k.argmin()]:.1f}')
