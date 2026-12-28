"""V2.2 fixed audit. No refitting. Compare all unused paths, plus >4 greedy sensitivity set."""
from pathlib import Path
import sys,zipfile,json,hashlib,io
import numpy as np
from PIL import Image
root=Path('../V20/experiment')
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
assert sha(root/'locked_config.json')=='4d5888a9eeda6a674a941bad0045f2aec884dc8a48b6fb3cab40e52cb93c11c1'
cfg=json.loads((root/'locked_config.json').read_bytes())
assert sha(root/'models.joblib')==cfg['model_sha256'] and sha(root/'model.py')==cfg['pipeline_sha256']
sys.path.insert(0,str(root))
import model as m
home=Path.home()/'Downloads'
source=zipfile.ZipFile(home/'Anomaly-Dataset-main.zip')
prior=zipfile.ZipFile(home/'DefectGuard_v05_OOD_validation.zip')
used={r['path'] for r in json.loads(prior.read('defectguard/external_sem/sample_lock.json'))}
paths={n.split('/',1)[1]:n for n in source.namelist() if '/SEMdata/' in n and n.endswith('.png')}
assert len(used)==111 and used<=paths.keys()
def read(k):
 return Image.open(io.BytesIO(source.read(paths[k]))).convert('L').resize((480,480),Image.Resampling.LANCZOS)
def desc(a):
 v=np.asarray(a.resize((9,8),Image.Resampling.LANCZOS))
 return int.from_bytes(np.packbits(v[:,1:]>v[:,:-1]).tobytes(),'big')
bank=[desc(read(k)) for k in sorted(used)]
seen={hashlib.sha256(read(k).tobytes()).hexdigest() for k in used}
rows=[]
for k in sorted(paths.keys()-used,key=lambda k:hashlib.sha256(k.encode()).digest()):
 a=read(k);h=desc(a);pix=hashlib.sha256(a.tobytes()).hexdigest()
 exact=pix in seen;seen.add(pix)
 far=min((h^v).bit_count() for v in bank)>4
 if far:bank.append(h)
 rows.append(dict(path=k,normal='/normal/' in k,duplicate=exact,far=far,pixels=pix))
lock={'program':sha(Path(__file__)),'model':cfg['model_sha256'],'gate':cfg['gate_threshold'],'seg':cfg['seg_threshold'],'rows':rows}
Path('selection.json').write_text(json.dumps(lock,indent=2))
print(len(rows),sum(x['normal'] for x in rows),sum(x['far'] for x in rows),flush=True)
model=m.joblib.load(root/'models.joblib')
for i,r in enumerate(rows):
 a=read(r['path']);assert hashlib.sha256(a.tobytes()).hexdigest()==r['pixels']
 p,q=m.predict(model,np.asarray(a,np.float32))
 r.update(gate=float(q),alarm=bool(q>=lock['gate']),mask=bool(q>=lock['gate'] and m.visible(p>=lock['seg'])))
 if i%100==0:print(i,flush=True)
def summary(a):
 return {k:{'n':len(g),'alarm':sum(x['alarm'] for x in g),'mask':sum(x['mask'] for x in g)} for k,g in [('normal',[x for x in a if x['normal']]),('defect',[x for x in a if not x['normal']])]}
out={'all':summary(rows),'unique':summary([x for x in rows if not x['duplicate']]),'strict':summary([x for x in rows if x['far']])}
Path('external_rows.json').write_text(json.dumps(rows))
Path('external_counts.json').write_text(json.dumps(out,indent=2))
print(out)
