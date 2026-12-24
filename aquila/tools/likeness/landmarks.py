# Part of the likeness tools: see README.md here.
import sys, json, numpy as np, mediapipe as mp
from mediapipe.tasks import python as P
from mediapipe.tasks.python import vision as V
o=V.FaceLandmarkerOptions(base_options=P.BaseOptions(model_asset_path=__import__('os').environ.get('LANDMARKER','face_landmarker.task')),num_faces=1,min_face_detection_confidence=0.2,min_face_presence_confidence=0.2,output_facial_transformation_matrixes=True)
d=V.FaceLandmarker.create_from_options(o)
for f in sys.argv[1:]:
    im=mp.Image.create_from_file(f); r=d.detect(im)
    if not r.face_landmarks: print(f,'NONE'); continue
    L=[[p.x*im.width,p.y*im.height,p.z*im.width] for p in r.face_landmarks[0]]; json.dump({'w':im.width,'h':im.height,'lm':L,'m':np.array(r.facial_transformation_matrixes[0]).tolist()},open(f+'.lm.json','w')); print(f,len(L))
