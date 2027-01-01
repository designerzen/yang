"""bake.py: the solved body -> weight, hand shapes, footprints -> ../../public/data/motion.{bin,json}"""
import numpy as np,json,os
from scipy.ndimage import gaussian_filter1d as gf
from scipy.spatial.transform import Rotation as Ro
D=np.load('body.npz');K=D['K'];src=np.load('fit.npz')['src'];S=json.load(open('splice.json'));LEN=json.loads(str(D['LEN']));T=len(K);step=int(K[1]-K[0]);fps=S['fps']/step
t=np.arange(len(src));ok=src>=0;ss=np.interp(t,t[ok],src[ok]/S['fps'])[K]
ORDER=['pelvis','spine','chest','neck','head']+[b+s for s in'LR' for b in('clav','uarm','farm','hand','thigh','shin','foot')]
B={b:D[b].astype(float) for b in ORDER};p=lambda n,s:D['p_'+n][:,'LR'.index(s)].astype(float)
# ---- stand exactly on the floor
root=D['root'].astype(float);low=np.min([p(k,s)[:,1] for k in('s0','s1','s2','s3') for s in'LR'],0);dy=-gf(low,1);root[:,1]+=dy;off=root[:10,[0,2]].mean(0);root[:,[0,2]]-=off
print('sole, mm from the floor',np.percentile((low+dy)*1000,[1,50,99]).round(1))
# ---- centre of mass and weight share: where it falls along the line between the feet, all on one foot once the other lifts
com=D['com'].astype(float)-D['root']
fc={s:p('s0',s)*.4+(p('s1',s)+p('s2',s))*.3 for s in'LR'};v=(fc['L']-fc['R'])[:,[0,2]];c=(D['com']-fc['R'])[:,[0,2]]
share=np.clip((c*v).sum(1)/((v**2).sum(1)+1e-4),0,1);ht={s:gf(np.min([p(k,s)[:,1] for k in('s0','s1','s2','s3')],0)+dy,1.5) for s in'LR'}
on={s:1-np.clip((ht[s]-.03)/.05,0,1) for s in'LR'};a,b=share*on['L'],(1-share)*on['R'];wL=gf(np.where(a+b>1e-3,a/(a+b+1e-9),on['L']/(on['L']+on['R']+1e-9)),1.5)
# ---- hand shapes (read off the film, source seconds)
def chan(ws,r=4.5):
    m=np.zeros(T)
    for a,b in ws: m[(ss>=a)&(ss<=b)]=1
    return gf(m,r)
hookR=chan([(159.6,166.2),(189.6,196.3),(233.4,240.2)]);hookL=chan([(246.7,253.4)]);fistR=chan([(217.6,222.6),(290.6,301.9)]);fistL=chan([(217.6,222.6)])
# ---- write
Q=[]
for b in ORDER:
    q=Ro.from_matrix(B[b]).as_quat()
    for i in range(1,T):
        if q[i]@q[i-1]<0:q[i]*=-1
    Q.append(q)
out=np.concatenate([np.round(root*5000),np.round(np.concatenate(Q,1)*32767),np.round(np.stack([wL,hookL,fistL,hookR,fistR],1)*32767),np.round(com*5000)],1);assert np.abs(out).max()<=32767
os.makedirs('../../public/data',exist_ok=True);out.astype('<i2').tofile('../../public/data/motion.bin')
# spliced-time map: [spliced seconds, source seconds] at every clip edge
m=[]
for a,b in S['segs']:
    i=int(np.flatnonzero(src==a)[0]);m+=[[round(i/S['fps'],3),round(a/S['fps'],3)],[round((i+b-a-1)/S['fps'],3),round((b-1)/S['fps'],3)]]
json.dump(dict(fps=round(fps,5),frames=T,duration=round((T-1)/fps,3),bones=ORDER,lengths={a:round(float(b),4) for a,b in LEN.items()},stride=out.shape[1],timeMap=m),open('../../public/data/motion.json','w'))
print('frames',T,'bytes',out.size*2);print('weight L at',{x:round(float(wL[np.argmin(abs(ss-x))]),2) for x in(9,10.3,14,26.5,28.5,49.6,59.7,83.5,92,115.8,138.5,162,169.5,210.4,228.3,236.8,242,255.3,279.6,298.6,304.5,325)})
r={b:np.degrees((Ro.from_matrix(B[b][:-1]).inv()*Ro.from_matrix(B[b][1:])).magnitude())*fps for b in ORDER};print('fastest turn, deg/s (film time):',{b:(int(v.max()),round(float(ss[v.argmax()]),1)) for b,v in r.items()})
