"""views.py out.jpg srcSec [...]: source | solved front | solved side (from her left = +X) | top"""
import cv2,numpy as np,sys
F=np.load('fit.npz');P=F['P'];n=list(F['names']);src=F['src'];J={m:i for i,m in enumerate(n)}
E=[]
for s,c in(('L',(255,160,0)),('R',(60,60,255))):
    for a,b in(('hip','kn'),('kn','an'),('an','he'),('he','to'),('he','sm'),('to','sm'),('sh','el'),('el','wr'),('wr','ix'),('wr','pk'),('ix','pk'),('mi','tp')): E.append((J[a+s],J[b+s],c))
g=(0,220,0);E+=[(J[a],J[b],g) for a,b in(('shL','shR'),('hipL','hipR'),('shL','hipL'),('shR','hipR'),('nose','earL'),('nose','earR'),('earL','earR'))]
c=cv2.VideoCapture('src.mp4');T=[]
def draw(u,v,w=230,h=250,s=118,gy=225,top=False):
    im=np.full((h,w,3),32,np.uint8)
    if not top: cv2.line(im,(0,gy),(w,gy),(90,90,90),1)
    for a,b,col in E: cv2.line(im,(int(w/2+u[a]*s),int((h/2 if top else gy)-v[a]*s)),(int(w/2+u[b]*s),int((h/2 if top else gy)-v[b]*s)),col,2,cv2.LINE_AA)
    return im
for x in map(float,sys.argv[2:]):
    k=int(x*29.97);t=int(np.argmin(np.abs(src-k)));c.set(1,k);f=c.read()[1][:,160:690]
    p=P[t]-[*(P[t,J['hipL']]+P[t,J['hipR']])[[0]]/2,0,(P[t,J['hipL']]+P[t,J['hipR']])[2]/2]
    f=cv2.resize(f,(276,250));cv2.putText(f,f'{x:.1f}',(4,18),0,.55,(0,255,255),2)
    T.append(np.hstack([f,draw(p[:,0],p[:,1]),draw(-p[:,2],p[:,1]),draw(p[:,0],-p[:,2],top=True)]))
T+=[T[0]*0]*(len(T)%2)
cv2.imwrite(sys.argv[1],np.vstack([np.hstack(T[i:i+2]) for i in range(0,len(T),2)]))
