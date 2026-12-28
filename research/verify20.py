"""Audit cohort membership, pixel correspondence and summary arithmetic independently of training."""
from audit import *
from train import root,sha,load,source
h=Path.home()/'Downloads'
with zipfile.ZipFile(h/'DefectGuard_v03_reproduction.zip') as z:
 config=json.loads(z.read('carinthia/v03/locked_config.json'))
 for k,n in [('manifest','split_manifest.csv'),('model','models.joblib'),('pipeline','pipeline.py')]:
  assert hashlib.sha256(z.read('carinthia/v03/'+n)).hexdigest()==config[k+'_sha256']
assert all(sha(p)==v for p,v in json.loads((root/'before.json').read_bytes())['files'].items())
cfg=json.loads((root/'locked_config.json').read_bytes())
assert sha(root/'locked_config.json')==(root/'locked.sha256').read_text()
assert cfg['model_sha256']==sha(root/'models.joblib')
assert read(root/'split_manifest.csv')==train4+dev4+test
extra=read(root/'additional.csv')
assert len(extra)==80 and all(near(x,initial+read('real_manifest.csv')+extra[:i])>4 for i,x in enumerate(extra))
groups4=[train4,dev4,test,old]
assert all(pairs(a,b)['min']>4 for i,a in enumerate(groups4[:2]) for b in groups4[i+1:])
with zipfile.ZipFile(source) as z:
 diffs=[]
 for x in test:
  fn=x['filename']+'.png'
  assert np.array_equal(load(z,x['image_path']),Image.open(frames/'reference'/fn).convert('L'))
  diff=(np.asarray(load(z,x['mask_path']))>=128)!=(np.asarray(Image.open(frames/'masks'/fn).convert('L'))>=128)
  assert not diff[:,:-3].any()
  diffs.append(int(diff.sum()))
 assert sum(diffs)==513 and sum(v>0 for v in diffs)==10
folds=json.loads(Path('folds.json').read_bytes())['folds']
lookup={x['filename']:x for x in test}
assert sorted(f for g in folds for f in g['test'])==sorted(lookup)
for fold in folds:
 assert len(fold['test'])==25
 assert min(near(lookup[f],[lookup[t] for t in fold['test']]+old) for f in fold['fit'])>4
print('PASS manifests, weights, 80 extra, 125 ROIs, 5 folds')
prior=read('final_results.csv')
for k,n in [('original','original'),('gimp-2','GIMP NoHalo'),('darktable-2','Darktable'),('rawtherapee-2','RawTherapee')]:
 rs=[x for x in prior if x['codec']=='PNG' and x['method']==n and x['model']=='v03-gated']
 assert len(rs)==125
 for i,r in enumerate(rs):
  assert test[i]['filename']==r['filename']
  if r['recall']:assert abs(float(r['recall'])-obs[k][i][0])<1e-10
print('PASS recovered original 500 PNG rows')
def readjson(p):return json.loads(Path(p).read_bytes())
cross=readjson('cross.json')
new=readjson(root/'rescore.json')
for a in [cross,new['PNG'],new['JPEG-30']]:
 assert set(a)==set(obs)
 for k,rows in a.items():
  assert len(rows)==125
  assert all((x[0] is None)==(b[0] is None) for x,b in zip(rows,obs[k]))
  assert all(x[0] is None or 0<=x[1]<=x[0]<=1 for x in rows)
def agg(a):return {k:score(v,range(125)) for k,v in a.items()}
r=readjson(root/'results.json')
for codec in new:assert agg(new[codec])==r[codec]
assert agg(cross)==readjson('cross_summary.json')
report={'legacy':agg(obs),'sensitivity':summary,'cross':agg(cross),'retrained':r,'additional_old':score(readjson(root/'extra_old.json'),range(80))}
ex=readjson(root/'external.json')
assert len(ex)==111 and sum(x[0] for x in ex)==51
for flag,key in [(True,'defect'),(False,'normal')]:
 assert [sum(x[j] for x in ex if x[0]==flag) for j in (1,2)]==r['external'][key]
Path('report.json').write_text(json.dumps(report,indent=2))
print('PASS 1500 new tool rows + 750 cross predictions + 111 external counts')
