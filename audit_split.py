"""Offline only. python audit_split.py ROOT OUT.json. Requires Pillow."""
import hashlib, json, sys, tempfile
from pathlib import Path
from PIL import Image
from itertools import product

def record(p):
    with Image.open(p) as im:
        if im.size != (480,480) or getattr(im,'n_frames',1)!=1:
            raise ValueError('Expected single 480x480 reference images')
        gray=im.convert('L')
        pix=list(gray.resize((9,8),Image.Resampling.LANCZOS).tobytes())
        bits=sum((pix[y*9+x]>pix[y*9+x+1])<<(y*8+x) for y in range(8) for x in range(8))
        return dict(file=p.name,sha256=hashlib.sha256(p.read_bytes()).hexdigest(),
                    gray_sha256=hashlib.sha256(gray.tobytes()).hexdigest(),dhash=f'{bits:016x}')

def audit(groups):
    pairs={}
    for a,b in [('train','test'),('train','prior'),('dev','test'),('dev','prior'),('train','dev'),('test','prior')]:
        distances=[(int(x['dhash'],16)^int(y['dhash'],16)).bit_count() for x,y in product(groups[a],groups[b])]
        pairs[a+'-'+b]=dict(min_distance=min(distances),at_most_4=sum(d<=4 for d in distances))
    rows=sum(groups.values(),[])
    duplicate=len(rows)-len({x['gray_sha256'] for x in rows})
    ok=not duplicate and not any(v['at_most_4'] for v in pairs.values())
    return dict(distance_gate='PASS' if ok else 'HOLD',duplicate_gray=duplicate,pairs=pairs,groups=groups)

def run(root):
    groups={}
    for name in ['prior','test','train','dev']:
        folder=root/name
        paths=sorted(folder.iterdir())
        if not paths or any(p.is_symlink() or not p.is_file() or p.suffix.lower() not in ('.jpg','.jpeg','.png','.tif','.tiff') for p in paths):
            raise ValueError('Use flat image-only folders')
        groups[name]=[record(p) for p in paths]
    if len(groups['test'])!=125 or len(groups['prior'])!=60:
        raise ValueError('Expected test=125 and prior=60')
    return audit(groups)

def selftest():
    with tempfile.TemporaryDirectory(dir=".") as temp:
        p=Path(temp)/'gray.png'
        Image.new('L',(480,480),128).save(p)
        assert record(p)['dhash']=='0000000000000000'
    groups={k:[dict(dhash=v,gray_sha256=k)] for k,v in zip(('prior','test','train','dev'),('0','1f','ff00','ff0000'))}
    assert audit(groups)['distance_gate']=='PASS'
    groups['test'][0]['dhash']='f'
    assert audit(groups)['distance_gate']=='HOLD'
    groups['test'][0]['dhash']='1f'
    groups['train'][0]['gray_sha256']='test'
    assert audit(groups)['duplicate_gray']==1 and audit(groups)['distance_gate']=='HOLD'
    print('PASS synthetic distance 4/5 and duplicate checks')

if __name__=='__main__':
    if sys.argv[1:]==['--test']:
        selftest()
    else:
        result=run(Path(sys.argv[1]))
        with Path(sys.argv[2]).open('x',encoding='utf8') as f:
            json.dump(result,f,ensure_ascii=False,indent=2)
        print(result['distance_gate'])
        sys.exit(0 if result['distance_gate']=='PASS' else 1)

