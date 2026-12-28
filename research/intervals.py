import json,numpy as np
from pathlib import Path
def read(p):return json.loads(Path(p).read_bytes())
def paired(a,b):
 assert len(a)==len(b)
 d=np.array([x[0]-y[0] for x,y in zip(a,b) if x[0] is not None])
 samples=np.random.default_rng(20261228).choice(d,(10000,len(d)),replace=True).mean(1)
 return dict(n=len(d),estimate=d.mean(),lo=np.quantile(samples,.025),hi=np.quantile(samples,.975),better=int((d>0).sum()),worse=int((d<0).sum()))
a=read('experiment/rescore.json')['PNG']
b=read('../V16/app/observations.json')['PNG']
out={k:paired(a[k],b[k]) for k in a}
out['additional']=paired(read('experiment/extra_scores.json'),read('experiment/extra_old.json'))
out['raw_vs_dark']=paired(a['rawtherapee-2'],a['darktable-2'])
out['raw_vs_photopea']=paired(a['rawtherapee-2'],a['photopea-2'])
Path('intervals.json').write_text(json.dumps(out,indent=2))
for k,v in out.items():print(k,[round(v[x]*100,3) for x in ['estimate','lo','hi']])
