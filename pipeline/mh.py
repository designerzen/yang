"""mh.py: read the MakeHuman base mesh (CC0) as a young woman, in metres. Files: see README."""
import numpy as np
def load(d='mh/'):
    X=[];G={};cur=None
    for l in open(d+'base.obj'):
        if l[:2]=='v ':X.append([float(x) for x in l.split()[1:4]])
        elif l[:2]=='g ':cur=l.split()[1];G.setdefault(cur,[])
        elif l[:2]=='f ':G[cur].append([int(x.split('/')[0])-1 for x in l.split()[1:]])
    X=np.array(X)
    for t in('asian-female-young','universal-female-young-averagemuscle-averageweight'):
        for l in open(d+t+'.target'):
            p=l.split()
            if len(p)==4 and l[0]!='#':X[int(p[0])]+=[float(x) for x in p[1:]]
    return X*.1,G
def joints(X,G):return {k[6:]:X[np.unique(np.array(f))].mean(0) for k,f in G.items() if k.startswith('joint-')}
def tris(G,keep):   # triangles of the body whose corners are all kept, renumbered
    F=np.array([t for f in G['body'] for t in(([f[0],f[1],f[2]],[f[0],f[2],f[3]]) if len(f)==4 else([f[0],f[1],f[2]],))]);F=F[keep[F].all(1)];u,i=np.unique(F,return_inverse=True);return u,i.reshape(-1,3)
def subdivide(v,t,*attrs):
    """One step of Loop subdivision, so a coarse sculpt has a round outline."""
    e=np.sort(np.concatenate([t[:,[0,1]],t[:,[1,2]],t[:,[2,0]]]),1);u,inv,cnt=np.unique(e,axis=0,return_inverse=True,return_counts=True);inv=inv.ravel();n=len(v);m=len(t)
    opp=np.concatenate([t[:,2],t[:,0],t[:,1]]);so=np.zeros((len(u),3));np.add.at(so,inv,v[opp]);edge=cnt<2
    mid=np.where(edge[:,None],(v[u[:,0]]+v[u[:,1]])/2,(v[u[:,0]]+v[u[:,1]])*.375+so*.125)
    val=np.zeros(n);nb=np.zeros((n,3));bv=np.zeros(n);bb=np.zeros((n,3))
    for a,b in((0,1),(1,0)):np.add.at(val,u[:,a],1);np.add.at(nb,u[:,a],v[u[:,b]]);np.add.at(bv,u[edge][:,a],1);np.add.at(bb,u[edge][:,a],v[u[edge][:,b]])
    be=np.where(val>3,3/(8*np.maximum(val,1)),3/16)[:,None];old=np.where(bv[:,None]>0,v*.75+bb/np.maximum(bv,1)[:,None]*.25,v*(1-val[:,None]*be)+nb*be)
    E=inv.reshape(3,m).T+n;T=np.concatenate([np.stack([t[:,0],E[:,0],E[:,2]],1),np.stack([t[:,1],E[:,1],E[:,0]],1),np.stack([t[:,2],E[:,2],E[:,1]],1),E])
    return (np.concatenate([old,mid]),T,*[np.concatenate([a,(a[u[:,0]]+a[u[:,1]])/2]) for a in attrs])
