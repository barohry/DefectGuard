from train import *
sys.path.insert(0,str(base/'scoring'))
from frozen import predict
from score import evaluate
with zipfile.ZipFile(source) as z:
 a=[]
 for x in read(root/'additional.csv'):
  pred,q=predict(np.asarray(load(z,x['image_path']),np.float32))
  r=evaluate(pred,q,np.asarray(load(z,x['mask_path']))>=128)
  a.append([r['recall'],r['iou'],r['empty_fp']])
 print(score(a,range(len(a))))
 (root/'extra_old.json').write_text(json.dumps(a,default=bool))
