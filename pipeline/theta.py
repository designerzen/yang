import numpy as np
from headings import heading
K=np.load('kp.npy');F=np.load('fit.npz');src=F['src'];C=F['C'];ok=(src>=0);ss=src/29.97
S=np.sin(heading(ss));k=K[np.maximum(src,0)];c=np.minimum(C.min(1),1)
dy=((k[:,15,1]+k[:,19,1]+k[:,17,1])-(k[:,16,1]+k[:,22,1]+k[:,20,1]))/3/290   # left minus right, lower in image = positive
for nme,w in(('E',S>.9),('W',S<-.9)):
    w=w&ok&(c>.7);print(nme,w.sum(),'left-right image drop, m: median',np.median(dy[w]).round(3),np.percentile(dy[w],[10,90]).round(3))
