from audit import *
import sys,os
root=Path('experiment')
sys.path.insert(0,str(root))
def sha(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()
source=Path.home()/'Downloads/data.zip'
def load(z,path):return Image.open(io.BytesIO(z.read('data/'+path))).convert('L')
def savecsv(path,rows):
 with open(path,'w',newline='') as f:
  w=csv.DictWriter(f,fieldnames=list(rows[0]));w.writeheader();w.writerows(rows)
def train():
 assert hashlib.md5(source.read_bytes()).hexdigest()=='3a41242574635cf1302fab15accb7730'
 assert len(train4)==266 and len(dev4)==43
 with zipfile.ZipFile(source) as z:
  allrows=list(csv.DictReader(io.StringIO(z.read('data/carinthia-s.csv').decode('utf-8-sig')),delimiter=';'))
  assert len(allrows)==4591
  ids={r['filename']:r for r in allrows}
  for x in old+spl:
   row=ids[x['filename']]
   assert all(row[k]==x[k] for k in ('image_path','mask_path','label'))
   assert dh(load(z,row['image_path']))==x['dhash']
  print('678 source hashes OK',flush=True)
  used=initial+read('real_manifest.csv')
  seen={r['filename'] for r in used}
  bank=[int(r['dhash'],16) for r in used]
  reserve=[];counts={}
  for x in sorted(allrows,key=lambda r:hashlib.sha256(('DG20/'+r['filename']).encode()).digest()):
   if x['filename'] in seen or counts.get(x['label'],0)>=40:continue
   h=dh(load(z,x['image_path']));v=int(h,16)
   if min((v^w).bit_count() for w in bank)<=4:continue
   x['dhash']=h;bank.append(v);reserve.append(x);counts[x['label']]=counts.get(x['label'],0)+1
  print('extra cohort',counts,flush=True)
  if reserve:savecsv(root/'additional.csv',reserve)
 savecsv(root/'split_manifest.csv',train4+dev4+test)
 import model as m
 frozen={p:sha(p) for p in ('train.py','audit.py','experiment/model.py','evaluate.py','experiment/split_manifest.csv')+ (('experiment/additional.csv',) if reserve else ())}
 (root/'before.json').write_text(json.dumps(dict(files=frozen,seed=[5481,182,188],gate_min=.95,seg_min=.80,min_recall=.85,min_iou=.65,max_alarm=.10,strict_distance=4),indent=2))
 model=m.fit_models()
 config=m.calibrate(model)
 assert config['gate_dev_metrics']['recall']>=.95 and config['seg_dev_metrics']['mean_recall']>=.80
 assert all(sha(p)==v for p,v in frozen.items())
 (root/'locked.sha256').write_text(sha(root/'locked_config.json'))
 return model
if __name__=='__main__':
 from evaluate import evaluate
 evaluate(train())
