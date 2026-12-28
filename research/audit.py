import csv,json,hashlib,zipfile,io
from pathlib import Path
import numpy as np
from PIL import Image
base=Path('../V13/DefectGuard')
frames=base/'offline/frames'
def read(f):return list(csv.DictReader(Path(f).open(encoding='utf-8-sig')))
def dh(pic):
 a=np.array(pic.convert('L').resize((9,8),Image.Resampling.LANCZOS))
 return np.packbits(a[:,1:]>a[:,:-1]).tobytes().hex()
def dist(x,y):return (int(x['dhash'],16)^int(y['dhash'],16)).bit_count()
def near(x,g):return min(dist(x,y) for y in g)
def purge(g,h,t):return [x for x in g if near(x,h)>t]
old=[x for x in read('real_manifest.csv') if x['split']=='heldout']
spl=read('split_manifest.csv')
initial=read('initial_split_manifest.csv')
def part(rows,k):return [x for x in rows if x['split']==k]
test=sorted(part(spl,'final'),key=lambda x:x['filename'])
tr=part(spl,'train');dev=part(spl,'dev')
assert [len(z) for z in [old,test,tr,dev]]==[60,125,419,74]
assert len(set(x['filename'] for x in old+spl))==678
for key,g,h in [('final',test,old),('train',tr,old+test),('dev',dev,tr+old+test)]:
 assert [x['filename'] for x in purge(part(initial,key),h,2)]==[x['filename'] for x in part(spl,key)]
for x in test:
 assert near(x,old+tr+dev)==float(x['nearest_train_dev_old_holdout'])
 assert dh(Image.open(frames/'reference'/(x['filename']+'.png')))==x['dhash']
strict=[i for i,x in enumerate(test) if float(x['nearest_train_dev_old_holdout'])>4]
assert len(strict)==42
train4=purge(tr,old+test,4)
dev4=purge(dev,old+test+train4,4)
def pairs(a,b):
 d=[dist(x,y) for x in a for y in b]
 return dict(min=min(d),le2=sum(t<=2 for t in d),le4=sum(t<=4 for t in d))
groups={'train':tr,'dev':dev,'test':test,'prior':old}
stats={a+'_'+b:pairs(g,h) for a,g in groups.items() for b,h in groups.items() if a<b}
assert not any(r['le2'] for r in stats.values())
obs=json.loads(Path('../V16/app/observations.json').read_bytes())['PNG']
def score(arr,idx):
 y=[arr[i] for i in idx if arr[i][0] is not None];n=[arr[i] for i in idx if arr[i][0] is None]
 return dict(pos=len(y),empty=len(n),recall=np.mean([x[0] for x in y]),iou=np.mean([x[1] for x in y]),misses=sum(x[0]<.5 for x in y),fp=sum(bool(x[2]) for x in n))
summary={k:score(a,strict) for k,a in obs.items()}
audit=dict(pairs=stats,strict=summary,n4=[len(train4),len(dev4)],cases=[i+1 for i in strict])
if __name__=='__main__':
 print(stats,audit['n4'],summary)
 Path('audit.json').write_text(json.dumps(audit,indent=2))

