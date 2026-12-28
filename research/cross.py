from audit import *
from experiment import crossmodel as m
from evaluate import image,home
folds=[]
for k in range(5):
 hold=test[k::5]
 fit=purge([x for i,x in enumerate(test) if i%5!=k],hold+old,4)
 assert pairs(hold,fit)['min']>4 and set(x['filename'] for x in hold).isdisjoint(x['filename'] for x in fit)
 folds.append(dict(fit=[r['filename'] for r in fit],test=[r['filename'] for r in hold]))
Path('folds.json').write_text(json.dumps(dict(folds=folds,gate=.05,pixel=.90,seed=5481)))
paths={'original':'reference','photopea-2':'outputs/photopea','darktable-2':'outputs/darktable','rawtherapee-2':'outputs/rawtherapee','gimp-2':'outputs/gimp','캔바-canva':None}
cv=zipfile.ZipFile(base/'canva/Canva_export_125.zip')
out={k:[None]*125 for k in paths}
for k,fold in enumerate(folds):
 m.manifest=m.pd.DataFrame(dict(filename=fold['fit'],split='train'))
 m.rng=np.random.default_rng(5481)
 models=m.fit_models()
 for i in range(k,125,5):
  name=test[i]['filename']+'.png'
  g=image(frames/'masks'/name)>=128
  for key,path in paths.items():
   a=image(frames/path/name) if path else image(io.BytesIO(cv.read(str(i+1)+'.png')))
   p,q=m.predict(models,a)
   r=m.metrics((p>=.90)&(q>=.05),g)
   out[key][i]=[r['recall'] if r['gt_positive'] else None,r['iou'] if r['gt_positive'] else None,bool(r['empty_fp'])]
 print('fold',k,'complete',flush=True)
Path('cross.json').write_text(json.dumps(out,allow_nan=False))
Path('cross_summary.json').write_text(json.dumps({k:score(a,range(125)) for k,a in out.items()},indent=2))
