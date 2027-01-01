"""bake.py: solved joints -> bone rotations, weight, footprints -> ../../public/data/motion.{bin,json}"""
import numpy as np,json,os,sys
from scipy.ndimage import gaussian_filter1d as gf
from scipy.spatial.transform import Rotation as Ro, Slerp
F=np.load('fit.npz');P=F['P'].astype(float);src=F['src'];J={n:i for i,n in enumerate(F['names'])};Ln=dict(zip(F['Ln'],F['L'].astype(float)));C=F['C'].astype(float)
S=json.load(open('splice.json'));FPS=S['fps'];T=len(P);t=np.arange(T);ok=src>=0
p=lambda n:P[:,J[n]]
U=lambda v:v/(np.linalg.norm(v,axis=-1,keepdims=True)+1e-9)
def fr(y,x):  # columns x,y,z ; y exact, x orthogonalised
    y=U(y);x=U(x-(x*y).sum(-1,keepdims=True)*y);return np.stack([x,y,np.cross(x,y)],-1)
def smooth(M,s):
    q=Ro.from_matrix(M).as_quat()
    for i in range(1,len(q)):
        if q[i]@q[i-1]<0:q[i]*=-1
    return Ro.from_quat(U(gf(q,s,axis=0))).as_matrix()
up=np.array([0,1.,0])
hm=(p('hipL')+p('hipR'))/2;sm=(p('shL')+p('shR'))/2;em=(p('earL')+p('earR'))/2
B={}
spine=sm-hm
def frx(x,y):  # x exact
    x=U(x);y=U(y-(x*y).sum(-1,keepdims=True)*x);return np.stack([x,y,np.cross(x,y)],-1)
B['pelvis']=smooth(frx(p('hipL')-p('hipR'),.6*U(spine)+.4*up),2)
B['chest']=smooth(frx(p('shL')-p('shR'),spine),2)
mid=lambda A,Bm,f:(Ro.from_matrix(A)*Ro.from_rotvec((Ro.from_matrix(A).inv()*Ro.from_matrix(Bm)).as_rotvec()*f)).as_matrix()
B['spine']=smooth(fr(spine,mid(B['pelvis'],B['chest'],.5)[...,0]),2)
# head: face direction = nose - ears; calibrate pitch from the standing opening
fz=U(p('nose')-em);hx=U(p('earL')-p('earR'));hx=U(hx-(hx*fz).sum(-1,keepdims=True)*fz);hd=np.stack([hx,np.cross(fz,hx),fz],-1)
def yawpitch(M): z=M[...,2];return np.arctan2(z[...,0],z[...,2]),np.arcsin(np.clip(z[...,1],-1,1))
yaw,pit=yawpitch(hd);pit0=np.median(pit[30:80]);yaw=gf(np.unwrap(yaw),4);pit=gf(pit-pit0,6)
cy=np.unwrap(np.arctan2(B['chest'][:,0,2],B['chest'][:,2,2]))
rel=(yaw-cy+np.pi)%(2*np.pi)-np.pi;rel=gf(np.clip(rel,-1.25,1.25),3);pit=np.clip(pit,-.55,.25)*.7
B['head']=(Ro.from_euler('y',(cy+rel)[:,None])*Ro.from_euler('x',-pit[:,None])).as_matrix()
B['neck']=smooth(fr(em-sm,mid(B['chest'],B['head'],.5)[...,0]),3)
bend={};HX={}
for s,sg in(('L',1),('R',-1)):
    h,k,a=p('hip'+s),p('kn'+s),p('an'+s);toe=(p('to'+s)+p('sm'+s))/2
    fw=toe-p('he'+s);ax=U(a-h);off=(k-h)-((k-h)*ax).sum(-1,keepdims=True)*ax
    f=gf(off*6+U(fw-(fw*ax).sum(-1,keepdims=True)*ax)*.35,4,axis=0)
    for n,a0,b0 in(('thigh',h,k),('shin',k,a)):
        y=U(a0-b0);B[n+s]=fr(y,np.cross(y,f))
    z=U(fw);lat=(p('to'+s)-p('sm'+s))*(-sg);lat=gf(lat,5,axis=0)
    fm=np.cross(fw,lat) ;fm*=np.sign((fm*up).sum(-1,keepdims=True)+1e-9)
    # planted feet are flat: pull the sole normal to vertical there
    i0=0 if s=='L' else 3;pl=np.clip((np.minimum(C[:,i0],C[:,i0+1])-.4)/.4,0,1)[:,None]
    z2=U(z*(1-pl)+U(z*[1,0,1])*pl);yy=U(U(fm)*(1-pl)*.5+up*(.5+.5*pl));x=U(np.cross(yy,z2));B['foot'+s]=smooth(np.stack([x,np.cross(z2,x),z2],-1),2)
    sh,el,wr=p('sh'+s),p('el'+s),p('wr'+s)
    n=gf(np.cross(el-sh,wr-el),5,axis=0)            # hinge normal, strong when the elbow is bent
    n0=B['chest']@np.array([-1,0,0.])                # fallback
    n=n+n0*.004
    hy=gf(p('mi'+s)-wr,3,axis=0);lat=gf((p('ix'+s)-p('pk'+s)),4,axis=0)
    hand=fr(-hy,lat);B['hand'+s]=smooth(hand,2.5)
    B['uarm'+s]=fr(sh-el,n);bend[s]=np.linalg.norm(n,axis=1);HX[s]=fr(el-wr,lat)
# The turn of a limb along its own length is shared out, as cloth does, instead of landing on one joint.
def align(M,y):
    a=M[...,1];y=U(y);ax=np.cross(a,y);c=(a*y).sum(-1);n=np.linalg.norm(ax,axis=-1);ang=np.arctan2(n,c)
    return (Ro.from_rotvec(ax/(n[:,None]+1e-9)*ang[:,None])*Ro.from_matrix(M)).as_matrix()
def share(base,M,f,s=5,c=1.,mid=0.,top=2.):
    # angle about the limb, kept within half a turn of neutral; readings near the far side say nothing and are bridged
    S_=align(base,M[...,1]);e=np.einsum('tji,tjk->tik',S_,M);d=(np.arctan2(e[:,0,2],e[:,0,0])-mid+np.pi)%(2*np.pi)-np.pi
    w=np.clip(1.15-(np.abs(d)/np.pi)**2*1.2,.002,1)*c*np.clip(1.1+(base[...,1]*M[...,1]).sum(-1),.02,1)
    d=np.clip(gf(d*w,s)/gf(w,s),-top,top)*f+mid
    return (Ro.from_matrix(S_)*Ro.from_rotvec(np.stack([0*d,d,0*d],1))).as_matrix()
def steady(M,s=7):
    # smooth the turn about the limb only, in a frame carried along with it, so its direction stays exactly as solved
    y=M[...,1];C_=np.empty_like(M);C_[0]=M[0]
    for i in range(1,len(M)): C_[i]=align(C_[i-1][None],y[i][None])[0]
    e=np.einsum('tji,tjk->tik',C_,M);z=np.exp(1j*np.arctan2(e[:,0,2],e[:,0,0]))
    for _ in range(3):
        v=np.abs(np.angle(z[1:]/z[:-1]))*FPS;v=np.maximum(np.r_[v,0],np.r_[0,v]);w=1/(1+(v/5)**2);z=z*w;z=gf(z.real,s)+1j*gf(z.imag,s);z/=np.abs(z)+1e-9
    a=gf(np.unwrap(np.angle(z)),6);return (Ro.from_matrix(C_)*Ro.from_rotvec(np.stack([0*a,a,0*a],1))).as_matrix()
def calm(M,lim,s=9):
    # brief jumps faster than any real turn are replaced by a wider average of their surroundings
    for n_ in range(8):
        R_=Ro.from_matrix(M);v=np.degrees((R_[:-1].inv()*R_[1:]).magnitude())*FPS;v=np.maximum(np.r_[v,0],np.r_[0,v])
        w=1/(1+(gf(v,1)/lim)**4);q=R_.as_quat();g_=w if n_<4 else w*0+1      # last passes: spread what is left evenly
        for i in range(1,len(q)):
            if q[i]@q[i-1]<0:q[i]*=-1
        sm_=U(gf(q*g_[:,None],s,axis=0)/gf(g_,s)[:,None]);k_=np.clip(gf(1-w,2.5)*1.6,0,1)[:,None];M=Ro.from_quat(U(q*(1-k_)+sm_*k_)).as_matrix()
    return M
for s,g_ in(('L',1),('R',-1)):
    a_=np.radians(38);y0=-np.array([g_*np.sin(a_),-np.cos(a_),0]);f0=np.array([0,0,-1.]);x0=np.cross(y0,f0);M0=np.stack([x0,y0,f0],1)
    B['uarm'+s]=share(B['chest']@M0,B['uarm'+s],.45,c=np.clip(bend[s]/.03,.05,1));B['uarm'+s]=steady(B['uarm'+s]);B['farm'+s]=steady(share(B['uarm'+s],HX[s],.5,mid=np.pi/2));B['thigh'+s]=steady(share(B['pelvis'],B['thigh'+s],.45));B['shin'+s]=steady(share(B['thigh'+s],B['shin'+s],.35))
    B['hand'+s]=calm(B['hand'+s],330);B['foot'+s]=calm(B['foot'+s],300)
B['head']=calm(B['head'],250)
ss=np.interp(t,t[ok],src[ok]/FPS)
def chan(ws,r=9):
    m=np.zeros(T)
    for a,b in ws: m[(ss>=a)&(ss<=b)]=1
    return gf(m,r)
# standing with the feet side by side: the film shows both pointing straight ahead
w=chan([(7,9.4),(12.3,18.6),(319,321.9),(324.6,327.2)]);ph=np.unwrap(np.arctan2(B['pelvis'][:,0,2],B['pelvis'][:,2,2]));flat=Ro.from_euler('y',(gf(ph,8)*.5)[:,None])
for s in'LR':
    r0=Ro.from_matrix(B['foot'+s]);B['foot'+s]=smooth((r0*Ro.from_rotvec((r0.inv()*flat).as_rotvec()*np.clip(w,0,1)[:,None])).as_matrix(),3)
ORDER=['pelvis','spine','chest','neck','head']+[b+s for s in'LR' for b in('uarm','farm','hand','thigh','shin','foot')]
# ---- rebuild positions by forward kinematics with fixed lengths
LEN=dict(hip=Ln['hip'],sh=Ln['sh'],torso=Ln['torso'],neck=.235,thigh=Ln['thigh'],shin=Ln['shin'],uarm=Ln['uarm'],farm=Ln['farm'],ankle=.075)
def sole(root):
    lo=[]
    for s,sg in(('L',1),('R',-1)):
        a=root+B['pelvis'][:,:,0]*sg*LEN['hip']/2-B['thigh'+s][:,:,1]*LEN['thigh']-B['shin'+s][:,:,1]*LEN['shin']
        for q in((0,-.075,-.065),(.035,-.075,.10),(-.035,-.075,.10),(0,-.075,.17)): lo.append((a+B['foot'+s]@np.array(q))[:,1])
    return np.min(lo,0)
root=hm.copy();low=sole(root);print('sole before',np.percentile(low,[1,25,50,75,99]).round(3));root[:,1]-=gf(low,2);print('sole after',np.percentile(sole(root),[1,50,99]).round(4))
root[:,[0,2]]-=root[:20,[0,2]].mean(0)
# ---- centre of mass and weight share
seg=[(.081,em),(.497,(hm*.45+sm*.55))]
for s in'LR': seg+=[(.1,(p('hip'+s)*.57+p('kn'+s)*.43)),(.061,(p('kn'+s)*.5+p('an'+s)*.5)),(.028,(p('sh'+s)+p('el'+s))/2),(.022,(p('el'+s)*.4+p('wr'+s)*.6))]
com=sum(w*x for w,x in seg)/sum(w for w,_ in seg);com=com-hm
fc={s:(p('he'+s)*.4+(p('to'+s)+p('sm'+s))*.3) for s in'LR'}
d=fc['L']-fc['R'];c=com+hm-fc['R'];share=np.clip(((c*d)[:,[0,2]]).sum(1)/((d[:,[0,2]]**2).sum(1)+1e-4),0,1)
hL,hR=[np.minimum(p('he'+s)[:,1]-.045,(p('to'+s)[:,1]-.022)) for s in'LR'];hL=gf(hL,3);hR=gf(hR,3)
lift=lambda h:np.clip((h-.03)/.05,0,1)
wl=share*(1-lift(hL))+ (1-share)*lift(hR)*0;wr_=(1-share)*(1-lift(hR));tot=wl+wr_+1e-6;wL=gf(wl/tot,3)
# ---- time maps and hand shapes (read off the film, source seconds)
hookR=chan([(159.6,166.2),(189.6,196.3),(233.4,240.2)]);hookL=chan([(246.7,253.4)])
fistR=chan([(217.6,222.6),(290.6,301.9)]);fistL=chan([(217.6,222.6)])
# ---- write at half rate
step=2;k=np.arange(0,T,step);fps=FPS/step
Q=[]
for b in ORDER:
    q=Ro.from_matrix(B[b][k]).as_quat()
    for i in range(1,len(q)):
        if q[i]@q[i-1]<0:q[i]*=-1
    Q.append(q)
Q=np.stack(Q,1).reshape(len(k),-1)
ex=np.stack([wL,hookL,fistL,hookR,fistR],1)[k]
rt=root[k];cm=com[k]
out=np.concatenate([np.round(rt*5000),np.round(Q*32767),np.round(ex*32767),np.round(cm*5000)],1);assert np.abs(out).max()<=32767,np.abs(out).max()
os.makedirs('../../public/data',exist_ok=True);out.astype('<i2').tofile('../../public/data/motion.bin')
# spliced-time map: [spliced seconds, source seconds] at every clip edge
m=[];i=0
for a,b in S['segs']:
    i=int(np.flatnonzero(src==a)[0]);m+=[[round(i/FPS,3),round(a/FPS,3)],[round((i+b-a-1)/FPS,3),round((b-1)/FPS,3)]]
json.dump(dict(fps=round(fps,5),frames=len(k),duration=round((len(k)-1)/fps,3),bones=ORDER,lengths={a:round(float(b),4) for a,b in LEN.items()},stride=out.shape[1],timeMap=m),open('../../public/data/motion.json','w'))
print('frames',len(k),'bytes',out.size*2,'duration',len(k)/fps)
print('weight L at',{x:round(float(wL[np.argmin(abs(ss-x))]),2) for x in(9,10.3,14,26.5,28.5,49.6,59.7,83.5,92,115.8,138.5,162,169.5,210.4,228.3,236.8,242,255.3,279.6,298.6,304.5,325)})
rate={b:np.degrees((Ro.from_matrix(B[b][:-1]).inv()*Ro.from_matrix(B[b][1:])).magnitude())*FPS for b in ORDER}
print('fastest turn, deg/s (at film time):',{b:(int(v.max()),round(float(ss[v.argmax()]),1)) for b,v in rate.items()})
np.savez('baked.npz',**B,root=root,ss=ss)



