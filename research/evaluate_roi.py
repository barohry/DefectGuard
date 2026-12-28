from audit import *
from train import root,sha,load,source
import sys
home=Path.home()/'Downloads'
def image(p):return np.asarray(Image.open(p).convert('L'),np.float32)
def evaluate(models):
 import model as m
 cfg=json.loads((root/'locked_config.json').read_bytes())
 assert sha(root/'locked_config.json')==(root/'locked.sha256').read_text()
 assert all(sha(p)==v for p,v in json.loads((root/'before.json').read_bytes())['files'].items())
 gate,seg=cfg['gate_threshold'],cfg['seg_threshold']
 def check(a,g):
  p,q=m.predict(models,a)
  metrics=m.metrics((p>=seg)&(q>=gate),g)
  return [metrics['recall'] if metrics['gt_positive'] else None,metrics['iou'] if metrics['gt_positive'] else None,bool(metrics['empty_fp'])]
 paths={'original':'reference','photopea-2':'outputs/photopea','darktable-2':'outputs/darktable','rawtherapee-2':'outputs/rawtherapee','gimp-2':'outputs/gimp','캔바-canva':None}
 z=zipfile.ZipFile(source)
 cv=zipfile.ZipFile(base/'canva/Canva_export_125.zip')
 records={c:{k:[] for k in paths} for c in ['PNG','JPEG-30']}
 for i,x in enumerate(test):
  name=x['filename']+'.png'
  g=image(frames/'masks'/name)>=128
  assert np.array_equal(g,(np.asarray(load(z,x['mask_path']))>=128)&m.roi)
  assert np.array_equal(image(frames/'reference'/name),np.asarray(load(z,x['image_path'])))
  for k,path in paths.items():
   a=image(frames/path/name) if path else image(io.BytesIO(cv.read(str(i+1)+'.png')))
   assert a.shape==(480,480)
   records['PNG'][k].append(check(a,g))
   buf=io.BytesIO();Image.fromarray(a.astype(np.uint8)).save(buf,format='JPEG',quality=30)
   records['JPEG-30'][k].append(check(image(io.BytesIO(buf.getvalue())),g))
  if i%20==0:print('evaluated',i,flush=True)
 (root/'rescore.json').write_text(json.dumps(records,allow_nan=False))
 results={c:{k:score(v,range(125)) for k,v in a.items()} for c,a in records.items()}
 print(results['PNG'],flush=True)
 extra=[]
 if (root/'additional.csv').exists():
  for x in read(root/'additional.csv'):
   a=np.asarray(load(z,x['image_path']),np.float32);g=np.asarray(load(z,x['mask_path']))>=128
   extra.append(check(a,g))
 (root/'extra_scores.json').write_text(json.dumps(extra))
 results['additional']=score(extra,range(len(extra))) if extra and any(x[0]!=None for x in extra) else {'n':len(extra)}
 ext=zipfile.ZipFile(home/'Anomaly-Dataset-main.zip')
 meta=zipfile.ZipFile(home/'DefectGuard_v05_OOD_validation.zip')
 rows=csv.DictReader(io.StringIO(meta.read('defectguard/external_sem/external_result.csv').decode()))
 external=[]
 for x in rows:
  if x['transform']!='stretch480':continue
  b=ext.read('Anomaly-Dataset-main/'+x['path'])
  assert hashlib.sha1(b'blob '+str(len(b)).encode()+b'\0'+b).hexdigest()==x['blob_sha']
  a=np.asarray(Image.open(io.BytesIO(b)).convert('L').resize((480,480),Image.Resampling.LANCZOS),np.float32)
  p,q=m.predict(models,a)
  external.append([x['folder_defective']=='True',bool(q>=gate),bool(q>=gate and m.visible(p>=seg))])
 assert len(external)==111
 results['external']={k:np.array([r for r in external if r[0]==v],int).sum(0).tolist()[1:] for k,v in [('normal',False),('defect',True)]}
 (root/'external.json').write_text(json.dumps(external))
 (root/'results.json').write_text(json.dumps(results,indent=2,allow_nan=False))
 print(results['additional'],results['external'],flush=True)
