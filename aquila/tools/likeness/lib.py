# Part of the likeness tools: see README.md here.
import json, numpy as np, os
from PIL import Image
import os; ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),'../..'))+'/'; D=ROOT+'assets-src/likeness/'
faces=np.fromfile(D+'faces.u32','<u4').reshape(-1,4).astype(int); fuv=np.fromfile(D+'faceuvs.u32','<u4').reshape(-1,4).astype(int); uvs=np.fromfile(D+'uvs.f32','<f4').reshape(-1,2)
ok=(faces<13380).all(1); faces=faces[ok]; fuv=fuv[ok]
tri=np.concatenate([faces[:,[0,1,2]],faces[:,[0,2,3]]]); tuv=np.concatenate([fuv[:,[0,1,2]],fuv[:,[0,2,3]]])
good=(tri[:,0]!=tri[:,2])&(tri[:,1]!=tri[:,2])&(tri[:,0]!=tri[:,1]); tri=tri[good]; tuv=tuv[good]
def raster(pts, tris, w, h):
    """pts: screen x, y, depth (small = near). Returns the triangle seen at each pixel (-1 none), its weights, and the depth."""
    zb=np.full((h,w),1e9,np.float32); idx=np.full((h,w),-1,np.int32); bc=np.zeros((h,w,3),np.float32)
    P=pts[tris]; x0=np.floor(P[:,:,0].min(1)).astype(int).clip(0,w-1); x1=np.ceil(P[:,:,0].max(1)).astype(int).clip(0,w-1); y0=np.floor(P[:,:,1].min(1)).astype(int).clip(0,h-1); y1=np.ceil(P[:,:,1].max(1)).astype(int).clip(0,h-1)
    A=(P[:,1,0]-P[:,0,0])*(P[:,2,1]-P[:,0,1])-(P[:,2,0]-P[:,0,0])*(P[:,1,1]-P[:,0,1])
    for t in np.nonzero(np.abs(A)>1e-9)[0]:
        a,b,c=P[t]; ys,xs=np.mgrid[y0[t]:y1[t]+1,x0[t]:x1[t]+1]; X=xs+.5; Y=ys+.5
        w1=((X-a[0])*(c[1]-a[1])-(c[0]-a[0])*(Y-a[1]))/A[t]; w2=((b[0]-a[0])*(Y-a[1])-(X-a[0])*(b[1]-a[1]))/A[t]; w0=1-w1-w2
        m=(w0>=-1e-6)&(w1>=-1e-6)&(w2>=-1e-6)
        if not m.any(): continue
        z=w0*a[2]+w1*b[2]+w2*c[2]; Z=zb[y0[t]:y1[t]+1,x0[t]:x1[t]+1]; m&=z<Z
        if m.any(): Z[m]=z[m]; idx[y0[t]:y1[t]+1,x0[t]:x1[t]+1][m]=t; bc[y0[t]:y1[t]+1,x0[t]:x1[t]+1][m]=np.stack([w0[m],w1[m],w2[m]],1)
    return idx,bc,zb
def normals(P,tri=tri):
    n=np.cross(P[tri[:,1]]-P[tri[:,0]],P[tri[:,2]]-P[tri[:,0]]); o=np.zeros_like(P)
    for k in range(3): np.add.at(o,tri[:,k],n)
    return o/np.maximum(np.linalg.norm(o,axis=1,keepdims=True),1e-9)
def sample(img,x,y):
    h,w=img.shape[:2]; x=np.clip(x,0,w-1.001); y=np.clip(y,0,h-1.001); i=x.astype(int); j=y.astype(int); f=(x-i)[...,None]; g=(y-j)[...,None]
    return (img[j,i]*(1-f)+img[j,i+1]*f)*(1-g)+(img[j+1,i]*(1-f)+img[j+1,i+1]*f)*g
