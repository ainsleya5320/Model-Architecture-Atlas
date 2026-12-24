# Part of the likeness tools: see README.md here.
import sys, json, numpy as np, mediapipe as mp
from mediapipe.tasks import python as P
from mediapipe.tasks.python import vision as V
o=V.FaceLandmarkerOptions(base_options=P.BaseOptions(model_asset_path=__import__('os').environ.get('LANDMARKER','face_landmarker.task')),num_faces=1,min_face_detection_confidence=0.2,min_face_presence_confidence=0.2,output_facial_transformation_matrixes=True)
d=V.FaceLandmarker.create_from_options(o)
for f in sys.argv[1:]:
    im=mp.Image.create_from_file(f); r=d.detect(im)
    W,H=im.width,im.height; back=lambda x,y:(x*W,y*H)
    if not r.face_landmarks: # a bare profile is hard to see: look again closer
        a=im.numpy_view()[:,:,:3]
        for m in(0,):
            for x0,y0,s in((0,0,.8),(.1,.02,.7),(.2,.1,.6),(0,.05,.65),(.15,0,.85)):
                b=a[int(y0*H):int((y0+s)*H),int(x0*W):int((x0+s)*W)]; b=np.ascontiguousarray(b[:,::-1] if m else b); r=d.detect(mp.Image(image_format=mp.ImageFormat.SRGB,data=b))
                if r.face_landmarks and not m: back=lambda x,y,x0=x0,y0=y0,s=s:((x0+x*s)*W,(y0+y*s)*H); break
            if r.face_landmarks and not m: break
    if not r.face_landmarks or back is None: print(f,'NONE'); continue
    L=[[*back(p.x,p.y),p.z*im.width] for p in r.face_landmarks[0]]; json.dump({'w':im.width,'h':im.height,'lm':L,'m':np.array(r.facial_transformation_matrixes[0]).tolist()},open(f+'.lm.json','w')); print(f,len(L))
