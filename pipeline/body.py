"""body.py: fit a jointed human body to the film. Joints turn only the way joints turn, within measured ranges; limbs are solid; she stays balanced.

fit.py finds where each joint is, but a cloud of points can hide an elbow that bends sideways or an arm inside the chest.
Here every pose is made of joint angles, so those cannot be expressed: elbows and knees are hinges, and after every step each
angle is put back inside its range. What is left to solve is which possible pose looks most like the film. -> body.npz"""
import numpy as np,torch,json,sys
from scipy.ndimage import gaussian_filter1d as gf
from scipy.spatial.transform import Rotation as Ro
torch.set_num_threads(8);torch.set_flush_denormal(True)
ITER=int(sys.argv[1]) if len(sys.argv)>1 else 1500;R_=np.radians
F=np.load('fit.npz');O=np.load('obs.npz');J={n:i for i,n in enumerate(F['names'])};Ln=dict(zip(F['Ln'],F['L'].astype(float)))
K=np.arange(0,len(F['P']),2);P=gf(F['P'].astype(float),1.5,axis=0)[K];T=len(K);FPS=15000/1001;C=F['C'][K].astype(float)
# ---- joint ranges in degrees. CDC reference values for women 20-44 (Soucie 2011) are passive limits; active, comfortable movement stays a little inside them.
# The ankle is the exception: bent-knee, weight-bearing tai chi steps reach about 41 (Law & Li 2022), beyond the 14 measured unloaded.
LIM=dict(
 pel=[(-9e9,9e9),(-20,60),(-15,15)],          # turn, tilt forward, tilt sideways
 sp=[(-42,42),(-15,50),(-22,22)],             # waist: turn, fold, side bend
 hd=[(-70,70),(-35,35),(-20,20)],             # neck
 cl=[(-10,25),(-4,25)],                       # shoulder blade: forward, up
 sw=[(-100,100)]*2,tw=[(-75,75)],             # upper arm: direction (see shoulder() too), turn about its length
 el=[(4,145)],pr=[(-80,78)],wr=[(-65,75),(-28,18)],   # elbow; forearm palm down +; wrist flex +, toward thumb +
 hs=[(-85,85)]*2,ht=[(-38,42)],               # thigh: direction (see hip()), turn about its length
 kn=[(2,138)],kt=[(-10,15)],                  # knee; the little the shin can turn under it
 an=[(-12,12),(-45,40),(-18,18)])             # ankle: turn, toes up +, roll
SIDE=('cl','sw','tw','el','pr','wr','hs','ht','kn','kt','an')
LEN=dict(hip=Ln['hip'],sh=Ln['sh'],torso=Ln['torso'],neck=.235,thigh=Ln['thigh'],shin=Ln['shin'],uarm=Ln['uarm'],farm=Ln['farm'],ankle=.075)
U=lambda v:v/(np.linalg.norm(v,axis=-1,keepdims=True)+1e-9);V3=lambda *a:np.array(a,float)
# ---- the left side is described; the right is its mirror image. x out to the side, y up, z forward
a38=R_(38);d=V3(np.sin(a38),-np.cos(a38),0);Z=V3(0,0,1);hinge=np.cross(d,Z)
def centre(c,f,d0,f0):   # rotation taking (limb d0, bend side f0) to the middle of its range
    c=U(c);f=U(f-(f@c)*c);A=np.stack([c,f,np.cross(c,f)],1);B=np.stack([d0,f0,np.cross(d0,f0)],1);return A@B.T,c,f
ca=U(V3(.60,-.50,.62));h_=U(V3(-.72,0,.70));u_=np.cross(h_,ca);u_*=np.sign(u_[1])
KA,ca,fa=centre(ca,np.cos(R_(20))*h_+np.sin(R_(20))*u_,d,Z)        # elbow bent, forearm in and a little up
KH,ch,fh=centre(V3(.17,-.80,.57),V3(.10,.57,.80),V3(0,-1,0),Z)     # thigh a little forward and out, kneecap ahead
def basis(c,f):return f,np.cross(c,f)                               # two axes square to the limb, to swing it about
EA,EH=basis(ca,fa),basis(ch,fh)
# ================= starting pose, read off fit.py's points
p=lambda n:P[:,J[n]]
def frx(x,y):x=U(x);y=U(y-(x*y).sum(-1,keepdims=True)*x);return np.stack([x,y,np.cross(x,y)],-1)
def smooth(M,s):
    q=Ro.from_matrix(M).as_quat()
    for i in range(1,len(q)):
        if q[i]@q[i-1]<0:q[i]*=-1
    return Ro.from_quat(U(gf(q,s,axis=0))).as_matrix()
eul=lambda M:np.unwrap(Ro.from_matrix(M).as_euler('YXZ'),axis=0)
up=V3(0,1,0);hm=(p('hipL')+p('hipR'))/2;sm=(p('shL')+p('shR'))/2;em=(p('earL')+p('earR'))/2
pel0=smooth(frx(p('hipL')-p('hipR'),.5*U(sm-hm)+.5*up),2);che0=smooth(frx(p('shL')-p('shR'),sm-hm),2)
tm=lambda A,v:np.einsum('tji,tj->ti',A,v);mm=lambda A,B:np.einsum('tij,tjk->tik',A,B);mt=lambda A,B:np.einsum('tji,tjk->tik',A,B)
# head: which way the nose points from the ears, level in the standing opening
fz=U(p('nose')-em);pit=np.arcsin(np.clip(fz[:,1],-1,1));pit=np.clip(gf(pit-np.median(pit[15:40]),3),-.55,.25)*.7
yaw=gf(np.unwrap(np.arctan2(fz[:,0],fz[:,2])),2);cy=np.unwrap(np.arctan2(che0[:,0,2],che0[:,2,2]));rel=gf(np.clip((yaw-cy+np.pi)%(2*np.pi)-np.pi,-1.15,1.15),1.5)
head0=(Ro.from_euler('y',(cy+rel)[:,None])*Ro.from_euler('x',-pit[:,None])).as_matrix()
X0={k:np.zeros((T,2,len(LIM[k]))) for k in SIDE};X0['pel']=eul(pel0);X0['sp']=Ro.from_matrix(mt(pel0,che0)).as_euler('YXZ');X0['hd']=Ro.from_matrix(mt(che0,head0)).as_euler('YXZ');X0['rt']=hm.copy();foot0=[]
def rod(ax,a):return Ro.from_rotvec(np.asarray(ax)*np.asarray(a)[...,None]).as_matrix()
def swing(c,u,E):
    ax=np.cross(c,u);n=np.linalg.norm(ax,axis=-1);g_=np.arctan2(n,u@c)[:,None]*ax/(n[:,None]+1e-9);return np.stack([g_@E[0],g_@E[1]],-1)
def wavg(a,w,s=3):z=np.exp(1j*a)*w;z=gf(z.real,s)+1j*gf(z.imag,s);return np.angle(z)
for i,s in enumerate('LR'):
    m=V3(1-2*i,1,1);lo=lambda B,v:U(tm(B,v))*m
    u,f=lo(che0,p('el'+s)-p('sh'+s)),lo(che0,p('wr'+s)-p('el'+s));X0['sw'][:,i]=w=swing(ca,u,EA);X0['el'][:,i,0]=e=np.arccos(np.clip((u*f).sum(-1),-1,1))
    S=rod(w[:,:1]*EA[0]+w[:,1:]*EA[1],np.ones(T));q=tm(S,f);tw=np.arctan2(q@np.cross(ca,fa),q@fa);X0['tw'][:,i,0]=tw=np.clip(wavg(tw,np.sin(e)**2+.01),-1.2,1.2)
    Df=mm(S,rod(ca,tw))@KA;Df=mm(Df,rod(hinge,e))
    hy,lt=tm(Df,lo(che0,p('mi'+s)-p('wr'+s))),tm(Df,lo(che0,p('ix'+s)-p('pk'+s)));lt=lt-(lt@d)[:,None]*d;X0['pr'][:,i,0]=pr=np.clip(wavg(np.arctan2(lt@hinge,lt@Z),np.linalg.norm(lt,axis=1)+.02),-1.3,1.3)
    hy=tm(rod(d,pr),hy);X0['wr'][:,i]=np.stack([np.arctan2(hy@hinge,hy@d),np.arcsin(np.clip(hy@Z,-1,1))],1)
    u,f=lo(pel0,p('kn'+s)-p('hip'+s)),lo(pel0,p('an'+s)-p('kn'+s));X0['hs'][:,i]=w=swing(ch,u,EH);X0['kn'][:,i,0]=e=np.arccos(np.clip((u*f).sum(-1),-1,1))
    S=rod(w[:,:1]*EH[0]+w[:,1:]*EH[1],np.ones(T));toe=(p('to'+s)+p('sm'+s))/2-p('he'+s);q=-tm(S,f)*(np.sin(e)**2)[:,None]*2+tm(S,lo(pel0,toe))*.4
    X0['ht'][:,i,0]=tw=np.clip(gf(np.arctan2(q@np.cross(ch,fh),q@fh),3),-.7,.7)
    # the sole: along the foot, and flat where the foot is planted
    lat=gf((p('to'+s)-p('sm'+s))*(-m[0]),2.5,axis=0);n=np.cross(toe,lat);n*=np.sign(n[:,1:2]+1e-9);j=0 if s=='L' else 3;pl=np.clip((np.minimum(C[:,j],C[:,j+1])-.4)/.4,0,1)[:,None]
    z=U(toe);z=U(z*(1-pl)+U(z*[1,0,1])*pl);y=U(U(n)*(1-pl)*.5+up*(.5+.5*pl));x=U(np.cross(y,z));foot0.append(smooth(np.stack([x,np.cross(z,x),z],-1),1.5))
fl=Ro.from_euler('y',(eul(pel0)[:,0])[:,None]).as_matrix();wf=np.clip(O['WF'][K],0,1)[:,None]
foot0=np.stack([smooth((Ro.from_matrix(f)*Ro.from_rotvec((Ro.from_matrix(f).inv()*Ro.from_matrix(fl)).as_rotvec()*wf)).as_matrix(),1.5) for f in foot0],1)
LO={k:torch.tensor(R_(np.clip([a for a,_ in v],-1e7,None)),dtype=torch.float32) for k,v in LIM.items()};HI={k:torch.tensor(R_(np.clip([b for _,b in v],None,1e7)),dtype=torch.float32) for k,v in LIM.items()}
t_=lambda x:torch.tensor(np.asarray(x),dtype=torch.float32)
if '--warm' in sys.argv:
    w_=np.load('body.npz')
    for k in X0:X0[k]=w_['x_'+k]
Xp={k:t_(gf(v,1.5,axis=0)).clone() for k,v in X0.items()}
for k in LIM:Xp[k]=torch.minimum(torch.maximum(Xp[k],LO[k]),HI[k])
for v in Xp.values():v.requires_grad_(True)
# ================= kinematics
def rot(ax,a):   # turn by a[...] about a fixed unit axis
    x,y,z=map(float,ax);k=torch.tensor([[0,-z,y],[z,0,-x],[-y,x,0]]);a=a[...,None,None];return torch.eye(3)+torch.sin(a)*k+(1-torch.cos(a))*(k@k)
def rotv(v):
    n=(v*v).sum(-1).add(1e-12).sqrt();x,y,z=(v/n[...,None]).unbind(-1);o=0*x;k=torch.stack([o,-z,y,z,o,-x,-y,x,o],-1).reshape(*v.shape[:-1],3,3);a=n[...,None,None];return torch.eye(3)+torch.sin(a)*k+(1-torch.cos(a))*(k@k)
ypr=lambda e,f=1.:rot((0,1,0),e[...,0]*f)@rot((1,0,0),e[...,1]*f)@rot((0,0,1),e[...,2]*f)
mir=torch.stack([torch.ones(3,3),t_(np.outer([-1,1,1],[-1,1,1]))])                       # mirror a rotation for the right side
E1,E2,KA_,F1,F2,KH_=map(t_,(EA[0],EA[1],KA,EH[0],EH[1],KH));sgn=t_([1,-1]);DS=t_(np.stack([d,d*[-1,1,1]]));XS=t_([[1,0,0],[-1,0,0]]);ZS=t_(Z)
def pose(x):
    o={};o['pelvis']=Pe=ypr(x['pel']);o['spine']=Sp=Pe@ypr(x['sp'],.5);o['chest']=Ch=Pe@ypr(x['sp']);o['neck']=Nk=Ch@ypr(x['hd'],.5);o['head']=Ch@ypr(x['hd'])
    rt=x['rt'];nk=rt+Sp[...,1]*LEN['torso'];hd=nk+Nk[...,1]*LEN['neck'];W=lambda B,L:B[:,None]@(L*mir)
    S=rotv(x['sw'][...,:1]*E1+x['sw'][...,1:]*E2)@rot(ca,x['tw'][...,0])@KA_;f=S@rot(hinge,x['el'][...,0]);p_=x['pr'][...,0]
    o['clav']=W(Ch,rot((0,-1,0),x['cl'][...,0])@rot((0,0,1),x['cl'][...,1]));o['uarm']=W(Ch,S);o['farm']=W(Ch,f@rot(d,p_*.5));o['hand']=W(Ch,f@rot(d,p_)@rot(-Z,x['wr'][...,0])@rot(np.cross(d,Z),x['wr'][...,1]))
    H=rotv(x['hs'][...,:1]*F1+x['hs'][...,1:]*F2)@rot(ch,x['ht'][...,0])@KH_;sn=H@rot((1,0,0),x['kn'][...,0])@rot((0,1,0),x['kt'][...,0])
    a=x['an'];o['thigh']=W(Pe,H);o['shin']=W(Pe,sn);o['foot']=W(Pe,sn@rot((0,1,0),a[...,0])@rot((1,0,0),-a[...,1])@rot((0,0,1),a[...,2]))
    q=lambda B,v:(B@v[...,None])[...,0];g={}
    g['root'],g['nk'],g['hd']=rt,nk,hd;g['sh']=nk[:,None]+q(o['clav'],XS*LEN['sh']/2);g['el']=g['sh']+q(o['uarm'],DS*LEN['uarm']);g['wr']=g['el']+q(o['farm'],DS*LEN['farm'])
    for n,(a_,b_) in dict(ix=(.027,.080),mi=(.008,.083),pk=(-.028,.073)).items():g[n]=g['wr']+q(o['hand'],ZS*a_+DS*b_)
    g['hp']=rt[:,None]+q(Pe[:,None],XS*LEN['hip']/2);g['kn']=g['hp']-o['thigh'][...,1]*LEN['thigh'];g['an']=g['kn']-o['shin'][...,1]*LEN['shin']
    for n,(a_,b_,c_) in dict(he=(0,-.032,-.066),to=(-.022,-.055,.145),sm=(.040,-.058,.110),s0=(0,-.075,-.065),s1=(.035,-.075,.10),s2=(-.035,-.075,.10),s3=(0,-.075,.17)).items():g[n]=g['an']+q(o['foot'],torch.stack([sgn*a_,0*sgn+b_,0*sgn+c_],-1))
    g['ea']=hd[:,None]+q(o['head'][:,None],XS*.0725);g['no']=hd+o['head'][...,2]*.10
    return o,g
# ================= solids, matched to the figure in figure.py
H_=t_([-.12,-.06,.08,.20,.34,.44,.50,.57]);WX_=t_([.185,.182,.160,.148,.156,.152,.125,.060]);WZ_=t_([.140,.140,.115,.108,.112,.094,.080,.056])
def tab(h,y):i=torch.clamp(torch.searchsorted(H_,h.detach().contiguous())-1,0,len(H_)-2);f=((h-H_[i])/(H_[i+1]-H_[i])).clamp(0,1);return y[i]*(1-f)+y[i+1]*f
nrm=lambda v:v/(v.norm(dim=-1,keepdim=True)+1e-6)
def trunk(o,g,q):   # q [T,n,3] -> distance to the jacket, and how far short of its front face a point is
    r=q-g['root'][:,None];y=o['spine'][:,None,:,1];h=(r*y).sum(-1);f=(h/LEN['torso']).clamp(0,1)[...,None];x=o['pelvis'][:,None,:,0]*(1-f)+o['chest'][:,None,:,0]*f;x=nrm(x-(x*y).sum(-1,keepdim=True)*y);z=torch.cross(x,y.expand_as(x),dim=-1)
    a,b=(r*x).sum(-1),(r*z).sum(-1);A,B=tab(h,WX_),tab(h,WZ_);k0=((a/A)**2+(b/B)**2+1e-8).sqrt();k1=((a/A**2)**2+(b/B**2)**2+1e-8).sqrt();s=k0*(k0-1)/k1
    s=torch.maximum(s,torch.maximum(h-.57,-.12-h));return s,(B*(1-(a/A).clamp(-.99,.99)**2).sqrt()-b,(a.abs()<A)&(h>-.10)&(h<.55))
def skull(o,g,q):
    r=(q-g['hd'][:,None]);r=torch.einsum('tji,tnj->tni',o['head'],r)-t_([0,.01,0]);R=t_([.083,.125,.105]);k0=((r/R)**2).sum(-1).add(1e-8).sqrt();k1=((r/R**2)**2).sum(-1).add(1e-8).sqrt();return k0*(k0-1)/k1
def face(o,g,q):    # arms pass in front of the face and neck, never through to the back
    r=torch.einsum('tji,tnj->tni',o['head'],q-g['hd'][:,None]);x,y,z=r.unbind(-1);return (.105*(1-(x/.085).clamp(-.99,.99)**2).sqrt()-z),(x.abs()<.085)&(y>-.20)&(y<.13)
def near(q,a,b):    # points [T,n,3] to segment
    v=(b-a)[:,None];w=q-a[:,None];k=((w*v).sum(-1)/(v*v).sum(-1)).clamp(0,1)[...,None];return (w-k*v).norm(dim=-1)
lerp=lambda a,b,ts:torch.stack([a*(1-t)+b*t for t in ts],1)
def solids(o,g):
    A=[]
    for s in(0,1):
        h=lambda x,l:g['wr'][:,s]+(o['hand'][:,s]@(ZS*x+DS[s]*l))
        q=torch.cat([lerp(g['sh'][:,s],g['el'][:,s],(.5,.75,1)),lerp(g['el'][:,s],g['wr'][:,s],(.2,.4,.6,.8,1)),torch.stack([h(.022,.045),h(-.022,.045),h(.022,.085),h(-.022,.085),h(.008,.125),h(.006,.16),h(.045,.060),h(.066,.082),h(-.036,.125)],1)],1);A.append(q)
    return A
RA=t_([.032,.042,.046]+[.050]*5+[.022]*6+[.018]*3)
hub=lambda x,d:torch.where(x.abs()<d,.5*x*x/d,x.abs()-.5*d);rel_=torch.relu
def collide(o,g):
    A=solids(o,g);l=[];fr=[]
    for s in(0,1):
        q=A[s];dt,f=trunk(o,g,q);l.append(rel_(RA-dt));fr.append(rel_(f[0][:,5:]+RA[5:])*f[1][:,5:]);fa=face(o,g,q);fr.append(rel_(fa[0][:,5:]+RA[5:])*fa[1][:,5:]);l.append(rel_(RA[3:]-skull(o,g,q[:,3:])));l.append(rel_(.045+RA[3:]-near(q[:,3:],g['nk'],g['hd'])))
        for k in(0,1):
            l.append(rel_(.074+RA[4:]-near(q[:,4:],g['hp'][:,k],g['kn'][:,k])));l.append(rel_(.060+RA[4:]-near(q[:,4:],g['kn'][:,k],g['an'][:,k])))
        # one leg against the other
        o_=1-s;l.append(2*rel_(.120-near(lerp(g['kn'][:,s],g['an'][:,s],(0,.25,.5,.75,1)),g['kn'][:,o_],g['an'][:,o_])));l.append(2*rel_(.125-near(lerp(g['hp'][:,s],g['kn'][:,s],(.5,.75,1)),g['hp'][:,o_],g['kn'][:,o_])))
        ft=torch.stack([g['s0'][:,s],(g['s1'][:,s]+g['s2'][:,s])/2,g['s3'][:,s]],1)+t_([0,.03,0]);l.append(2*rel_(.085-near(ft,g['kn'][:,o_],g['an'][:,o_])));l.append(2*rel_(.080-near(ft,g['s0'][:,o_]+t_([0,.03,0]),g['s3'][:,o_]+t_([0,.03,0]))))
    dd=(A[0][:,2:,None]-A[1][:,None,2:]).norm(dim=-1);l.append(rel_(RA[2:,None]+RA[None,2:]-.006-dd).flatten(1))
    return torch.cat(l,1),torch.cat(fr,1)
def shoulder(o):    # where the upper arm can point, seen from the chest: how far behind, and how far across
    u=(o['uarm']@DS[...,None])[...,0];u=torch.einsum('tji,tsj->tsi',o['chest'],u);x,y,z=(u*t_([[1,1,1],[-1,1,1]])).unbind(-1)
    return rel_(-(.36+.30*rel_(-y))-z)+rel_(-(.08+.58*rel_(z))-x)+rel_(y-.80)
def hip(o):
    u=torch.einsum('tji,tsj->tsi',o['pelvis'],-o['thigh'][...,1]);x,y,z=(u*t_([[1,1,1],[-1,1,1]])).unbind(-1);f=torch.atan2(z,-y);b=torch.asin(x.clamp(-.99,.99));return rel_(f-R_(115))+rel_(R_(-18)-f)+rel_(b-R_(45))+rel_(R_(-22)-b)
def balance(g):
    c=.081*g['hd']+.497*(g['root']*.45+g['nk']*.55)
    for s in(0,1):c=c+.1*(g['hp'][:,s]*.57+g['kn'][:,s]*.43)+.061*(g['kn'][:,s]*.57+g['an'][:,s]*.43)+.028*(g['sh'][:,s]+g['el'][:,s])/2+.022*(g['el'][:,s]*.4+g['wr'][:,s]*.6)
    return c/(.081+.497+2*(.1+.061+.028+.022))
def off(c,a,b):v=b-a;k=(((c-a)*v).sum(-1)/((v*v).sum(-1)+1e-5)).clamp(0,1)[:,None];return ((c-a-k*v)**2).sum(-1).add(1e-8).sqrt()
def unbalance(g):   # distance of the centre of mass from the ground she stands on
    c=balance(g)[:,[0,2]];ht=torch.stack([g[k][...,1] for k in('s0','s1','s2','s3')],-1).min(-1).values.detach();wt=torch.maximum(torch.sigmoid((.035-ht)/.008),DOWN)
    mid=[(g['s0'][:,s]*.45+g['s3'][:,s]*.55)[:,[0,2]] for s in(0,1)];both=rel_(off(c,mid[0],mid[1])-.055);one=[rel_(off(c,g['s0'][:,s][:,[0,2]],g['s3'][:,s][:,[0,2]])-.040) for s in(0,1)]
    return wt[:,0]*wt[:,1]*both+wt[:,0]*(1-wt[:,1])*one[0]+wt[:,1]*(1-wt[:,0])*one[1]
def needed(g):      # a foot has to be down when her weight is not over the other one. In the film the far foot sits higher in the picture, which looks like lifting but is distance
    c=balance(g)[:,[0,2]];n=[((off(c,g['s0'][:,1-s][:,[0,2]],g['s3'][:,1-s][:,[0,2]])-.06)/.06).clamp(0,1).detach() for s in(0,1)];h=torch.stack([g[k][...,1] for k in('s0','s1','s2','s3')],-1).min(-1).values
    return AIR[:,0]*n[0]*hub(h[:,0],.01)+AIR[:,1]*n[1]*hub(h[:,1],.01)
def flat(g):        # a foot that carries her is flat; turning on the heel or ball happens with the weight elsewhere
    c=balance(g)[:,[0,2]];a,b=[(g['s0'][:,s]*.45+g['s3'][:,s]*.55)[:,[0,2]] for s in(0,1)];v=a-b;k=(((c-b)*v).sum(-1)/((v*v).sum(-1)+1e-4)).clamp(0,1).detach();w=torch.stack([k,1-k],1).sub(.45).div(.25).clamp(0,1)*AIR
    return (w[...,None]*hub(torch.stack([g[k_][...,1] for k_ in('s0','s1','s2','s3')],-1),.01)).sum((1,2))
def crossed(o,g):   # left stays left of right
    x=o['pelvis'][...,0];return rel_(.07-((g['an'][:,0]-g['an'][:,1])*x).sum(-1))+rel_(.07-((g['kn'][:,0]-g['kn'][:,1])*x).sum(-1))
# ================= what the film says
NM=['no','eaL','eaR','shL','shR','elL','elR','wrL','wrR','hpL','hpR','knL','knR','anL','anR','toL','smL','heL','toR','smR','heR','ixL','miL','pkL','ixR','miR','pkR']
src_={'no':'nose','ea':'ear','hp':'hip'};jx=[J[src_.get(n,src_.get(n[:2],n[:2])+n[2:])] for n in NM]
def pts(g):return torch.stack([g['no'] if n=='no' else g[n[:2]][:,0 if n[2]=='L' else 1] for n in NM],1)
Xo,Vo,Co=[t_(O[k][K][:,jx]) for k in('X','V','conf')];Pf=t_(P[:,jx]-hm[:,None]);Pw=t_(hm);HV=O['HD'][K];WIN={k:t_(O[k][K]) for k in('WSL','WSR','WM','WL','WF','WX')}
ss_=np.interp(np.arange(len(F['src'])),np.flatnonzero(F['src']>=0),F['src'][F['src']>=0]/29.97)[K]
SEE=np.ones((T,27));SEE[(ss_>240)&(ss_<240.55),11:21]=0;SEE=t_(gf(SEE,1.5,axis=0));Co=Co*SEE**2      # the tracker puts both legs in front here; the film shows one behind
dV=gf(O['V'][K][:,J['anR']]-O['V'][K][:,J['anL']],2);AIR=t_(np.stack([np.clip((.32-dV)/.10,0,1),np.clip((.32+dV)/.10,0,1)],1))      # 0 where a foot is plainly up, more than distance explains
jw=t_([.5,.5,.5,1,1,1.3,1.3,1.5,1.5,.5,.5,1,1,1,1,.7,.7,.7,.7,.7,.7]+[.45]*6);zw=t_([.1,.1,.1,.3,.3,.07,.07,.07,.07,.3,.3,.1,.1,.05,.05]+[.04]*6+[.03]*6)
aw0=t_([.5,.5,.5,1,1,0,0,0,0,.5,.5,.5,.5,1,1]+[0]*12);CT=t_(C);DOWN=t_(np.clip(np.stack([np.maximum(C[:,0],C[:,1]),np.maximum(C[:,3],C[:,4])],1)*2-.6,0,1));H0,F0=t_(head0),t_(foot0);th=.19
fwd=t_(np.stack([np.sin(HV),0*HV,np.cos(HV)],-1));GR=t_(np.maximum.reduce([C[:,0],C[:,1],C[:,3],C[:,4]]))
def losses(x,ramp):
    o,g=pose(x);q=pts(g);R=q-g['root'][:,None];u=R[...,0];v=-R[...,1]+R[...,2]*th*(1-q[...,1]/1.35);l={}
    wc=Co*aw0;ws=wc.sum(1,keepdim=True)+1e-3;du,dv=u-Xo,v-Vo;du=du-(du*wc).sum(1,keepdim=True)/ws;dv=dv-(dv*wc).sum(1,keepdim=True)/ws
    l['film']=((hub(du,.03)+hub(dv,.03))*Co*jw).sum(1).mean()
    l['fit']=((hub(R-Pf,.05)*t_([1,1,.3])).sum(-1)*(.10*(1-Co)*jw+.03)*SEE).sum(1).mean();l['depth']=(hub(R[...,2]-Pf[...,2],.1)*zw*SEE).sum(1).mean()
    l['root']=hub(g['root']-Pw,.05).sum(-1).mean()*.25
    c,f=collide(o,g);l['solid']=ramp*((c*6+c**2*120).sum(1).mean()+(f*1.0+f**2*20).sum(1).mean())
    l['range']=(shoulder(o)*4+hip(o)*4).sum(1).mean();ub=unbalance(g);l['balance']=(ub/(1+ub/.12)).mean()*5*ramp+needed(g).mean()*6*ramp+flat(g).mean()*.8*ramp;l['legs']=crossed(o,g).mean()*2.5
    l['head']=(1-(o['head']*H0).sum((-1,-2))/3).mean()*1.;l['foot']=(1-(o['foot']*F0).sum((-1,-2))/3).mean()*1.2
    cf=(o['chest'][...,2]*fwd).sum(-1);pf=(o['pelvis'][...,2]*fwd).sum(-1);l['facing']=(rel_(.906-cf)*5+rel_(.766-pf)*5).mean()
    # feet: planted points stay put and on the floor, nothing goes below it
    so=torch.stack([g[k] for k in('s0','s1','s2','s3')],2);cs=torch.stack([CT[:,[0,3]],CT[:,[1,4]],CT[:,[1,4]],CT[:,[1,4]]],-1);dv=so[1:]-so[:-1];cw=torch.minimum(cs[1:],cs[:-1])
    l['plant']=((hub(dv[...,0],.003)+hub(dv[...,2],.003))*cw).sum((1,2)).mean()*2.2;l['floor']=(rel_(-so[...,1])*3+hub(so[...,1],.01)*cs*.5).sum((1,2)).mean()+hub(so[...,1].flatten(1).min(1).values,.01).mean()*3
    w=WIN;l['seen']=sum((w['WS'+s]*(x['kn'][:,i,0]-R_(8)).clamp(min=0)).mean() for i,s in enumerate('LR'))*.5+(w['WX']*rel_((g['wr'][:,0]-g['wr'][:,1]).norm(dim=-1)-.11)).mean()*3+(w['WF']*(hub((g['an'][:,0]-g['an'][:,1])[:,2],.02))).mean()*2
    l['seen']=l['seen']+(w['WM'][:,None]*sum(hub(x[k][:,0]-x[k][:,1],.1).sum(-1) for k in('sw','tw','el','pr','wr'))[:,None]).mean()*.15+((1-.8*w['WL'])*hub((g['nk']-g['root'])[:,2],.03)).mean()*1.
    # of the poses that fit, the easy one
    l['ease']=(x['cl']**2).sum((1,2)).mean()*.06+(x['tw']**2).sum((1,2)).mean()*.012+(x['wr']**2).sum((1,2)).mean()*.03+(x['pr']**2).sum((1,2)).mean()*.006+(x['ht']**2).sum((1,2)).mean()*.02+(x['kt']**2).sum((1,2)).mean()*.2+(x['an'][...,[0,2]]**2).sum((1,2)).mean()*.05+(x['sp'][:,1:]**2).sum(1).mean()*.05+(x['sp'][:,0]**2).mean()*.02+(x['pel'][:,2]**2).mean()*.2+(x['hd'][:,2]**2).mean()*.1
    a=q[2:]-2*q[1:-1]+q[:-2];l['glide']=(a**2).sum((1,2)).mean()*14
    l['turns']=sum(((x[k][2:]-2*x[k][1:-1]+x[k][:-2])**2).flatten(1).sum(1).mean()*c_ for k,c_ in dict(pel=4,sp=4,hd=3,cl=5,sw=1.5,tw=3,el=1.5,pr=2.5,wr=2,hs=1.5,ht=3,kn=1.5,kt=3,an=2).items())+sum(((x[k][1:]-x[k][:-1])**2).flatten(1).sum(1).mean()*c_ for k,c_ in dict(cl=1,tw=.5,pr=.4,wr=.4,ht=.5,kt=1).items())
    return l,o,g
def repair(x,it):   # an arm that began on the wrong side of the body cannot get back through it: lift it over, from the good poses either side
    o,g=pose(x);A=solids(o,g);n=0;sh=shoulder(o)+0
    for s in(0,1):
        dt,f=trunk(o,g,A[s]);b=torch.maximum(rel_(RA-dt).max(1).values,(rel_(f[0][:,5:]+RA[5:])*f[1][:,5:]).max(1).values);fa=face(o,g,A[s]);b=torch.maximum(b,(rel_(fa[0][:,5:]+RA[5:]-.02)*fa[1][:,5:]).max(1).values);b=torch.maximum(b-.03,sh[:,s]-.10).numpy()>0
        b=gf(b.astype(float),3)>.03;e=np.flatnonzero(np.diff(np.r_[0,b,0])).reshape(-1,2)
        for a,z in e:
            a,z=max(a-3,0),min(z+3,T-1);w=torch.linspace(0,1,z-a+1)[:,None];w=w*w*(3-2*w);n+=1
            for k in('cl','sw','tw','el','pr','wr'):x[k][a:z+1,s]=x[k][a,s]*(1-w)+x[k][z,s]*w
    b=gf((crossed(o,g)>.05).numpy().astype(float),3)>.03;m=0         # likewise legs that passed through each other
    for a,z in np.flatnonzero(np.diff(np.r_[0,b,0])).reshape(-1,2):
        a,z=max(a-4,0),min(z+4,T-1);w=torch.linspace(0,1,z-a+1);w=w*w*(3-2*w);m+=1
        for k in('hs','ht','kn','kt','an'):x[k][a:z+1]=x[k][a]*(1-w)[:,None,None]+x[k][z]*w[:,None,None]
    print('step',it,'legs uncrossed:',m,' arms lifted clear of the body:',n,flush=True)
if __name__=='__main__':
    opt=torch.optim.Adam(Xp.values(),lr=.01);sch=torch.optim.lr_scheduler.OneCycleLR(opt,.014,total_steps=ITER,pct_start=.15,final_div_factor=100)
    for it in range(ITER):
        l,o,g=losses(Xp,min(1,.15+it/(ITER*.35)));L=sum(l.values());opt.zero_grad();L.backward();opt.step();sch.step()
        with torch.no_grad():
            if it in(ITER//10,ITER//5,ITER*2//5,ITER*3//5):
                repair(Xp,it)
                for v in Xp.values():opt.state[v]['exp_avg'].zero_()
            for k in LIM:Xp[k].copy_(torch.minimum(torch.maximum(Xp[k],LO[k]),HI[k]))
        if it%100==0 or it==ITER-1:print(it,f'{L.item():.4f}',*(f'{k} {v.item():.4f}' for k,v in l.items()),flush=True)
    with torch.no_grad():
        x={k:t_(gf(v.detach().numpy(),.8,axis=0)) for k,v in Xp.items()};o,g=pose(x)     # averaging in-range angles stays in range
    B={k:o[k].double().numpy() for k in('pelvis','spine','chest','neck','head')}
    a=R_(38)
    for i,s in enumerate('LR'):
        g1=1-2*i;y=-np.array([g1*np.sin(a),-np.cos(a),0]);ru=np.stack([np.cross(y,-Z),y,-Z],1);rh=np.stack([Z,y,np.cross(Z,y)],1)      # resting frames, as in figure.py
        for k,r in(('clav',np.eye(3)),('uarm',ru),('farm',rh),('hand',rh),('thigh',np.eye(3)),('shin',np.eye(3)),('foot',np.eye(3))):B[k+s]=o[k][:,i].double().numpy()@r
    np.savez('body.npz',**B,**{'x_'+k:v.numpy() for k,v in x.items()},root=g['root'].numpy(),**{'p_'+k:v.numpy() for k,v in g.items()},com=balance(g).numpy(),K=K,LEN=json.dumps(LEN))
