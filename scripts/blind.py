"""Prepare opaque shared inputs. Only commitments and sanitized pixels leave the vault."""
import hashlib, json, secrets
from pathlib import Path
import numpy as np
from PIL import Image
from measure import ROOT, rgb, dark, check

VAULT=ROOT/'.private'/'blind-v2'
PUBLIC=ROOT/'data'/'exposure-commitments.json'
IDS=('D01','D02')
def pack(k,v):
    return json.dumps([k,v['evMicros'],v['nonceHex']],separators=(',',':')).encode()

def seal(vault=VAULT,public=PUBLIC):
    vault.mkdir(mode=0o700,parents=True,exist_ok=True)
    private=vault/'draw.json'
    check(not public.exists() and not private.exists(),'already sealed')
    values={k:dict(evMicros=-2500000+secrets.randbelow(1000001),nonceHex=secrets.token_hex(32)) for k in IDS}
    with private.open('xb') as f:f.write(json.dumps(values).encode())
    hashes={k:hashlib.sha256(pack(k,v)).hexdigest() for k,v in values.items()}
    with public.open('xb') as f:f.write((json.dumps(hashes,indent=2)+'\n').encode())

def unpack(vault=VAULT,public=PUBLIC):
    values=json.loads((vault/'draw.json').read_bytes())
    expected=json.loads(public.read_bytes())
    for k in IDS:
        check(hashlib.sha256(pack(k,values[k])).hexdigest()==expected[k],'commitment mismatch')
        check(-2500000<=values[k]['evMicros']<=-1500000,'range')
    return values

def obscure(src,dst,micros):
    check(-2500000<=micros<=-1500000,'range')
    u=np.arange(256)/255.
    y=np.where(u<=.04045,u/12.92,((u+.055)/1.055)**2.4)*2**(micros/1e6)
    z=np.where(y<=.0031308,12.92*y,1.055*y**(1/2.4)-.055)
    lut=np.rint(z*255).astype('uint8')
    pixels=lut[np.asarray(rgb(src))]
    if hasattr(dst,'write'):Image.fromarray(pixels).save(dst,format='PNG')
    else:
        with Path(dst).open('xb') as f:Image.fromarray(pixels).save(f,format='PNG')

def prepare(folder,vault=VAULT,public=PUBLIC):
    values=unpack(vault,public)
    folder.mkdir(parents=True,exist_ok=True)
    for k in IDS:
        obscure(vault/(k+'.jpg'),folder/(k+'.png'),values[k]['evMicros'])

def score_pair(x,c):
    values=unpack()
    rows=x['pairs']
    check(len(rows)==2 and {r['imageId'] for r in rows}==set(IDS),'two distinct inputs required')
    out=[]
    for r in rows:
        k=r['imageId']
        target=Path(r['output'])
        check(target.stem==k and VAULT not in target.resolve().parents,'output name or location')
        import io
        check(target.resolve()!=(ROOT/'.private'/'inputs'/(k+'.png')).resolve(),'output overwrote input')
        expected=io.BytesIO()
        obscure(VAULT/(k+'.jpg'),expected,values[k]['evMicros'])
        check(expected.getvalue()==(ROOT/'.private'/'inputs'/(k+'.png')).read_bytes(),'input changed')
        args={j:r[j] for j in ('seconds','method','autoAvailable','adjustments','blind')}
        result=dark(VAULT/(k+'.jpg'),ROOT/'.private'/'inputs'/(k+'.png'),target,c,**args)
        out.append(dict(imageId=k,**result))
    return out

def reveal(records,dest,vault=VAULT,public=PUBLIC):
    task=next(t for t in json.loads((ROOT/'data/tasks.json').read_bytes()) if t['id']=='dark-photo')
    expected={(t,k) for t in task['trialTools'] for k in IDS}
    check(len(records)==10 and {(r['toolId'],r['imageId']) for r in records}==expected,'ten unique records required')
    for r in records:
        check(r['status']=='done' and r['taskId']=='dark-photo','tests incomplete')
        p=Path(r['output'])
        check(p.stem==r['imageId'] and hashlib.sha256(p.read_bytes()).hexdigest()==r['outputSha256'],'output evidence')
    check(len({Path(r['output']).resolve() for r in records})==10,'reused file')
    values=unpack(vault,public)
    with dest.open('xb') as f:f.write(json.dumps(values,indent=2).encode())
