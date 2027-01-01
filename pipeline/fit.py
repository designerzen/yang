"""Fit one constant-proportion skeleton to all frames together. Output: world-space joints, metres, Y up, Z toward camera."""
import numpy as np,torch,json,sys
from scipy.ndimage import gaussian_filter1d as gf, median_filter as mf
from headings import heading
torch.manual_seed(0);torch.set_flush_denormal(True);torch.set_num_threads(5)
FPS=30000/1001;S0=296.
K=np.load('kp.npy').astype(np.float64);al=np.load('alpha.npy');cam=np.load('cam.npy')
START,END=int(7.0*FPS),int(327.1*FPS)
# ---- splice out cards
have=(al>.12)&(K[:,0,3]!=0);segs=[];a=START
while a<END:
    while a<END and not have[a]: a+=1
    b=a
    while b<END and have[b]: b+=1
    if b-a>30: segs.append([a,b])
    a=b
# In the fades the tracker swaps left and right and loses limbs. Walk out from the clear frames: keep each side where it was, drop jumps.
GR=[([5],[6]),([7],[8]),([9,*range(91,112)],[10,*range(112,133)]),([11],[12]),([13],[14]),([15,17,18,19],[16,20,21,22])]
K=K.copy();sw=dr=0
for a,b in segs:
    for order in(range(b-32,b),range(a+31,a-1,-1)):
        order=list(order);ref=K[order[0]].copy();age=np.zeros(133)
        for i in order[1:]:
            age+=1
            if al[i]>.93: ref=K[i].copy();age[:]=0;continue
            for A_,B_ in GR:
                n_=lambda p,q:np.linalg.norm(K[i,p[0],:2]-ref[q[0],:2])
                if n_(A_,B_)+n_(B_,A_)+6<n_(A_,A_)+n_(B_,B_): K[i][A_+B_]=K[i][B_+A_];sw+=1
            bad=np.linalg.norm(K[i,:,:2]-ref[:,:2],axis=1)>12+5*age;K[i,bad,3]=0;dr+=bad[:17].sum()
            good=~bad;ref[good]=K[i,good];age[good]=0
print('fades: swapped',sw,'dropped',dr)
src=[];cuts=[]
B=[5,6,7,8,9,10,11,12,13,14,15,16]
for i,(a,b) in enumerate(segs):
    if i:
        pa,pb=segs[i-1][1],a
        m=lambda x:np.median(K[x][:,B,:2]-K[x][:,[11],:2],0)
        e,s=m(slice(pa-14,pa-6)),m(slice(pb+6,pb+14)); v=((e-m(slice(pa-26,pa-18)))/12+(m(slice(pb+18,pb+26))-s)/12)/2
        g=np.sum((s-e)*v)/max(np.sum(v*v),1e-6)-20   # frames the motion still needs after the last seen one
        g=10; cuts.append(dict(src=[pa,pb],gap=g)); src+= [-1]*g
    src+=list(range(a,b))
src=np.array(src);T=len(src);ok=src>=0
print('frames',T,f'{T/FPS:.1f}s','segments',len(segs),'gaps',[c['gap'] for c in cuts])
# ---- observations
IDX=dict(nose=0,earL=3,earR=4,shL=5,shR=6,elL=7,elR=8,wrL=9,wrR=10,hipL=11,hipR=12,knL=13,knR=14,anL=15,anR=16,toL=17,smL=18,heL=19,toR=20,smR=21,heR=22)
for s,o in(('L',91),('R',112)): IDX.update({'ix'+s:o+5,'mi'+s:o+9,'pk'+s:o+17,'tp'+s:o+12})
N=list(IDX);J={n:i for i,n in enumerate(N)}
Q=np.zeros((T,len(N),4));Q[ok]=K[src[ok]][:,list(IDX.values())]
t=np.arange(T)
conf=np.clip((Q[...,3]-.15)/.5,0,1)*ok[:,None]
for j in range(len(N)):
    w=conf[:,j]>.05
    for d in range(3): Q[:,j,d]=np.interp(t,t[w],Q[w,j,d])
    raw=Q[:,j,:3].copy();med=mf(raw,(7,1));bad=np.linalg.norm(raw[:,:2]-med[:,:2],axis=1)>14
    Q[bad,j,:3]=med[bad];conf[bad,j]*=.2
    Q[:,j,2]=mf(Q[:,j,2],9)
# pan
pv=np.where(np.isnan(cam[:,0]),0,cam[:,0]);pw=~np.isnan(cam[:,0])
pvel=np.zeros(T);w=np.zeros(T,bool);w[ok]=pw[src[ok]];pvel[ok]=pv[src[ok]];pvel=np.interp(t,t[w],pvel[w]);pan=np.cumsum(gf(mf(pvel,5),1.5))
# scale drift from torso length
mid=lambda a,b:(Q[:,J[a],:2]+Q[:,J[b],:2])/2
tor=np.linalg.norm(mid('shL','shR')-mid('hipL','hipR'),axis=1)
c=np.arange(0,T,300);ts=np.array([np.percentile(tor[max(0,x-450):x+450],93) for x in c]);sc=S0*gf(np.interp(t,c,ts),300)/158
print('scale',sc.min(),sc.max())
root=mid('hipL','hipR')
X=(Q[...,0]-root[:,None,0])/sc[:,None];V=(Q[...,1]-root[:,None,1])/sc[:,None]
Zd=-(Q[...,2]-.5*(Q[:,[J['hipL']],2]+Q[:,[J['hipR']],2])) + .21*V      # remove the tracker's constant backward lean
# The tracker cannot tell front from back of a body seen side-on, and often picks the mirror image in depth.
# The heading read off the film settles it: mirror those stretches back, and place shoulders and hips from the heading.
HD=gf(heading(np.interp(t,t[ok],src[ok]/FPS)),6);tr=-np.sin(HD)
ev=sum(np.clip((Zd[:,J[a]]-Zd[:,J[b]])/.15,-1,1)*w_ for a,b,w_ in(('shL','shR',1.),('hipL','hipR',.7)))*tr
mir=np.tanh(gf(ev+.12,8)*6);print('mirrored in depth',(mir<0).mean().round(3))
Zd=Zd*mir[:,None]
for a,b,w_ in(('shL','shR',.345),('hipL','hipR',.215)):
    m_=(Zd[:,J[a]]+Zd[:,J[b]])/2;dl=m_+tr*w_/2-Zd[:,J[a]];dr=m_-tr*w_/2-Zd[:,J[b]]
    limb=('sh','el','wr','ix','mi','pk','tp') if a=='shL' else('hip','kn')
    for q_ in limb: Zd[:,J[q_+'L']]+=dl;Zd[:,J[q_+'R']]+=dr
wx=(root[:,0]-pan)/sc.mean(); wx-=wx[:30].mean()
# ---- foot contacts, from motion in the stabilised image
def contact(n):
    p=Q[:,J[n],:2].copy();p[:,0]-=pan;p=gf(mf(p,(9,1)),3,axis=0);h=5
    v=np.linalg.norm(p[np.clip(t+h,0,T-1)]-p[np.clip(t-h,0,T-1)],axis=1)/(2*h)*FPS
    both=np.maximum.reduce([gf(Q[:,J[m],1],4) for m in('heL','heR','toL','toR')])
    low=np.clip((60-(both-p[:,1]))/25,0,1)
    return gf(1/(1+(v/38)**4)*low,2)
C={n:contact(n) for n in('heL','toL','heR','toR')};C['smL']=C['toL'];C['smR']=C['toR']
# ---- variables
f=lambda x:torch.tensor(np.asarray(x),dtype=torch.float32)
P0=np.stack([X,-V,Zd],-1);P0=gf(P0,3,axis=0)
FJ=[J[n] for n in('heL','toL','smL','heR','toR','smR')]
P0[...,1]+=(.02-gf(P0[:,FJ,1].min(1),5))[:,None]
W_=np.stack([C[n] for n in('heL','toL','smL','heR','toR','smR')],1);dF=np.gradient(gf(P0[:,FJ],4,axis=0),axis=0)
vz=-(dF[...,2]*W_).sum(1)/(W_.sum(1)+.15);rz=np.cumsum(gf(vz,3))
print('contact',{k:round(float((v>.6).mean()),2) for k,v in C.items()},'any',(W_.max(1)>.6).mean().round(2),'rootZ',rz[::800].round(2))
P0[...,0]+=wx[:,None];P0[...,2]+=rz[:,None]
import os
WARM='--warm' in sys.argv and os.path.exists('warm.npz')
if WARM: w_=np.load('warm.npz');P0=w_['P']      # start from an earlier solution
P=f(P0).requires_grad_(True);th=torch.tensor(.19)   # camera height / distance: in side-on stances the nearer foot sits 6 cm lower in the image (theta.py)
BONES=dict(thigh=.372,shin=.366,uarm=.285,farm=.245,hip=.215,sh=.345,torso=.50,earw=.145,nose=.125,hl=.083,hw=.055,htp=.085,ah=.085,at=.165,asm=.15,ht=.205,hs=.18,ts=.07,hp=.078,im=.024,mp=.036)
L=f(list(BONES.values())).log().requires_grad_(True);L0=L.detach().clone();bi={k:i for i,k in enumerate(BONES)}
pairs=[]
for s in'LR': pairs+=[('hip'+s,'kn'+s,'thigh',1),('kn'+s,'an'+s,'shin',1),('sh'+s,'el'+s,'uarm',1),('el'+s,'wr'+s,'farm',1),
 ('wr'+s,'mi'+s,'hl',1),('wr'+s,'ix'+s,'hl',1),('wr'+s,'pk'+s,'hp',1),('ix'+s,'mi'+s,'im',1),('mi'+s,'pk'+s,'mp',1),('ix'+s,'pk'+s,'hw',1),
 ('an'+s,'he'+s,'ah',1),('an'+s,'to'+s,'at',1),('an'+s,'sm'+s,'asm',1),('he'+s,'to'+s,'ht',1),('he'+s,'sm'+s,'hs',1),('to'+s,'sm'+s,'ts',1)]
pairs+=[('hipL','hipR','hip',1),('shL','shR','sh',.5),('earL','earR','earw',1),('nose','earL','nose',1),('nose','earR','nose',1)]
ia=torch.tensor([J[a] for a,*_ in pairs]);ib=torch.tensor([J[b] for _,b,*_ in pairs]);il=torch.tensor([bi[c] for *_,c,_ in pairs]);wb=f([w for *_,w in pairs])
Xo,Vo,Zo,Co,scw=map(f,(X,V,Zd,conf,wx))
jw=torch.ones(len(N));
for n in N:
    if n[:2] in('ix','mi','pk','tp'): jw[J[n]]=.5
    if n[:3]=='hip': jw[J[n]]=.6
aw0=torch.zeros(len(N))
for n,w_ in dict(shL=1,shR=1,hipL=.5,hipR=.5,earL=.5,earR=.5,nose=.5,anL=1,anR=1,knL=.5,knR=.5).items(): aw0[J[n]]=w_
for n in('hipL','hipR'): jw[J[n]]=.35
# windows read off the film (source seconds)
def win(ws,ramp=8):
    m=np.zeros(T);ss=np.where(src>=0,src,np.nan)/FPS;ss=np.interp(t,t[ok],ss[ok])
    for a_,b_ in ws: m[(ss>=a_)&(ss<=b_)]=1
    return f(gf(m,ramp))
WS={'L':win([(7,14.9),(320.6,327.1),(208.8,214.6),(253.8,258)]),'R':win([(7,14.9),(320.6,327.1),(227.2,232.8),(240.9,245)])}   # legs seen straight
WM=win([(12.6,17.9),(318.3,323),(125.3,128.1),(149.2,151.2),(304.4,306.6),(213.9,219.4),(7,9)])                                    # arms seen symmetric
WL=win([(277.6,283),(235,239.5),(248.5,252.5)])                                                                                 # torso really inclines
WF=win([(7,9.3),(12.4,18.5),(319,321.8),(324.8,327.1)])                                                    # feet side by side
WX=win([(314.3,318.3),(208.6,209.6),(226.8,227.9),(121.2,122.6),(144.4,146),(205,205.9)])                  # wrists touching
zw=torch.full((len(N),),.12)
for n in N:
    if n[:2] in('ix','mi','pk','tp'): zw[J[n]]=.06
for n in('hipL','hipR','shL','shR'): zw[J[n]]=.35
for n in('nose','earL','earR'): zw[J[n]]=.2
aw=torch.full((len(N),),1.)
for n in N:
    if n[:2] in('ix','mi','pk','tp'): aw[J[n]]=.8
    if n[:2] in('he','to','sm','an'): aw[J[n]]=.5
    if n[:2] in('hi','sh','ea','no'): aw[J[n]]=2.
CT=torch.stack([f(C[n]) for n in('heL','toL','smL','heR','toR','smR')],1);ci=[J[n] for n in('heL','toL','smL','heR','toR','smR')]
HZ=f([1.,0.,1.]);GH=f([.045,.022,.022]*2)
HV=torch.stack([f(np.cos(HD)),f(0*HD),f(-np.sin(HD))],-1);HF=torch.stack([f(np.sin(HD)),f(0*HD),f(np.cos(HD))],-1)
np.savez('obs.npz',X=X,V=V,Z=Zd,conf=conf,wx=wx,HD=HD,WSL=WS['L'],WSR=WS['R'],WM=WM,WL=WL,WF=WF,WX=WX)      # body.py fits its jointed body to these
if '--obs' in sys.argv: sys.exit()
hub=lambda x,d:torch.where(x.abs()<d,.5*x*x/d,x.abs()-.5*d)
g=lambda n:P[:,J[n]]
ITER=int(sys.argv[1]) if len(sys.argv)>1 else 2500
opt=torch.optim.Adam([{'params':[P],'lr':.006},{'params':[L],'lr':.0008}])
sch=torch.optim.lr_scheduler.OneCycleLR(opt,[.008,.0008],total_steps=ITER,pct_start=.1,final_div_factor=200)
for it in range(ITER):
    r=(g('hipL')+g('hipR'))/2;R=P-r[:,None]
    u=R[...,0];v=-R[...,1]+R[...,2]*th*(1-P[...,1]/1.35)
    # overall 2D position is unknown (the camera pans), so remove the best common offset first
    du,dw=u-Xo,v-Vo;wc=Co*aw0;ws=wc.sum(1,keepdim=True)+1e-3
    du=du-(du*wc).sum(1,keepdim=True)/ws;dw=dw-(dw*wc).sum(1,keepdim=True)/ws
    l2=(hub(du,.03)+hub(dw,.03))*Co*jw
    dz=R[...,2]-Zo;dz=dz-(dz*wc).sum(1,keepdim=True)/ws
    lz=hub(dz,.10)*(.3+.7*Co)*zw
    d=(P[:,ia]-P[:,ib]).norm(dim=-1);lb=((d-L[il].exp()).abs()*wb+ 20*(d-L[il].exp())**2*wb)
    sm,hm=(g('shL')+g('shR'))/2,r;tl=(sm-hm).norm(dim=-1);lt=20*(tl-L[bi['torso']].exp())**2
    em=(g('earL')+g('earR'))/2;nk=(em-sm);ln=20*(nk.norm(dim=-1)-.235)**2
    # finger line stays close to palm plane direction, length free
    acc=P[2:]-2*P[1:-1]+P[:-2];la=(acc**2).sum(-1)*aw
    jerk=(P[3:]-3*P[2:-1]+3*P[1:-2]-P[:-3]);lj=(jerk**2).sum(-1)
    F=P[:,ci];dv=(F[1:]-F[:-1]);cw=torch.minimum(CT[1:],CT[:-1])
    lc=(hub(dv[...,0],.002)+hub(dv[...,2],.002))*cw
    lg=torch.relu(GH-F[...,1])*2+hub(F[...,1]-GH,.02)*CT*.8
    low=F[...,1].min(1).values;lg2=hub(low-.02,.01)
    lx=hub(r[:,0]-scw,.1)*.02
    lhz=0
    # lean toward or away from the camera cannot be seen: prefer upright except where the film shows a fold
    lhz=lhz+(hub(sm[:,2]-hm[:,2],.03)*(1-.8*WL)).mean()*1.2+(hub(em[:,2]-sm[:,2],.05)).mean()*.25
    for s in'LR':
        lhz=lhz+(WS[s]*hub((g('hip'+s)-g('an'+s)).norm(dim=-1)-.985*(L[bi['thigh']]+0).exp()-.985*L[bi['shin']].exp(),.01)).mean()*3
        fl=(g('tp'+s)-g('mi'+s)).norm(dim=-1);lhz=lhz+(torch.relu(fl-.085)**2+torch.relu(.045-fl)**2).mean()*60
        ha=g('mi'+s)-g('wr'+s);fa=g('wr'+s)-g('el'+s);cs=(ha*fa).sum(-1)/(ha.norm(dim=-1)*fa.norm(dim=-1)+1e-6)
        lhz=lhz+torch.relu(.05-cs).mean()*.3
        cf=((g('tp'+s)-g('mi'+s))*ha).sum(-1)/(fl*ha.norm(dim=-1)+1e-6);lhz=lhz+torch.relu(.3-cf).mean()*.1
    nx=g('shL')-g('shR');nx=nx/(nx.norm(dim=-1,keepdim=True)+1e-6)
    for q in('el','wr','mi','ix','pk'):
        a_=g(q+'L')-sm;a_=a_-2*(a_*nx).sum(-1,keepdim=True)*nx;lhz=lhz+(WM[:,None]*hub(a_-(g(q+'R')-sm),.03)).sum(-1).mean()*.5
    lhz=lhz+(WF*(hub(g('anL')[:,2]-g('anR')[:,2],.02)+hub(g('toL')[:,2]-g('toR')[:,2],.02))).mean()*2
    lhz=lhz+(WX*torch.relu((g('wrL')-g('wrR')).norm(dim=-1)-.085)).mean()*3
    # the waist turns about 40 degrees at most, and the pelvis faces between the two feet
    hv=(g('hipL')-g('hipR'))*HZ;hv=hv/(hv.norm(dim=-1,keepdim=True)+1e-4);sv=(g('shL')-g('shR'))*HZ;sv=sv/(sv.norm(dim=-1,keepdim=True)+1e-4)
    lhz=lhz+torch.relu(.80-(hv*sv).sum(-1)).mean()*3+(1-(hv*sv).sum(-1)).mean()*.06
    # both stay near the heading read off the film (25 and 40 degrees are free), toes point roughly the same way, feet are not crossed
    cs_,ch_=(sv*HV).sum(-1),(hv*HV).sum(-1)
    lhz=lhz+torch.relu(.906-cs_).mean()*6+(1-cs_).mean()*.1+torch.relu(.766-ch_).mean()*6+(WF*(1-ch_)).mean()*20
    for s in'LR':
        ft=(g('to'+s)-g('he'+s))*HZ;cf=(ft*HF).sum(-1)/(ft.norm(dim=-1)+1e-3);lhz=lhz+torch.relu(.2-cf).mean()*1.+(WF*(1-cf)).mean()*6
    lhz=lhz+torch.relu(.0-((g('anL')-g('anR'))*HV).sum(-1)).mean()*1.
    for s in'LR':
        kn=(g('kn'+s)-g('hip'+s))*HZ;pf=torch.stack([-hv[:,2],0*hv[:,0],hv[:,0]],-1)      # pelvis forward
        lhz=lhz+torch.relu(-.05-(kn*pf).sum(-1)*1.0-.12).mean()*3
    # knees bend toward the toes, elbows never bend backward relative to the chest
    for s in'LR':
        h,k,a=g('hip'+s),g('kn'+s),g('an'+s);fw=(g('to'+s)+g('sm'+s))/2-g('he'+s);fw=fw/(fw.norm(dim=-1,keepdim=True)+1e-6)
        ax=(a-h)/((a-h).norm(dim=-1,keepdim=True)+1e-6);off=(k-h)-((k-h)*ax).sum(-1,keepdim=True)*ax
        side=torch.cross(ax,fw,dim=-1);side=side/(side.norm(dim=-1,keepdim=True)+1e-3)
        lhz=lhz+torch.relu(.01-(off*fw).sum(-1)).mean()*2+hub((off*side).sum(-1),.05).mean()*.25
    loss=(l2.sum(1).mean()*1.+lz.sum(1).mean()+lb.sum(1).mean()*3+lt.mean()*2+ln.mean()+la.sum(1).mean()*220+lj.sum(1).mean()*400
          +lc.sum(1).mean()*9+lg.sum(1).mean()*1.5+lg2.mean()*3+lx.mean()+lhz+((L-L0)**2).sum()*3)
    opt.zero_grad();loss.backward();opt.step();sch.step()
    if it%100==0 or it==ITER-1: print(it,*(f'{x:.4f}' for x in(loss.item(),l2.sum(1).mean().item(),lz.sum(1).mean().item(),lb.mean().item(),lc.sum(1).mean().item(),lg2.mean().item(),th.item())),flush=True)
P=P.detach().numpy()
np.savez('fit.npz',P=P,src=src,names=np.array(N),L=np.exp(L.detach().numpy()),Ln=np.array(list(BONES)),C=CT.numpy(),root2d=root,sc=sc,theta=th.item(),pan=pan)
json.dump(dict(fps=FPS,start=START,segs=segs,cuts=cuts),open('splice.json','w'))
print({k:round(float(np.exp(L.detach().numpy()[i])),3) for k,i in bi.items()})
r=(P[:,J['hipL']]+P[:,J['hipR']])/2
for a in range(0,T,500): print(a,r[a].round(2))
print('end',r[-1].round(2),'start',r[0].round(2))




