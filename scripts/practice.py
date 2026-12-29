"""Download verified practice copies only. Never process trial outputs."""
import io, json, hashlib, secrets, urllib.request
from pathlib import Path
from PIL import Image, ImageOps
from blind import obscure
from measure import ROOT, check

def practice(folder):
    sources=json.loads((ROOT/'data/practice-sources.json').read_bytes())
    check(len(sources)==len({s['sha256'] for s in sources})==11,'invalid practice list')
    for name in ['batch','dark']: (folder/name).mkdir(parents=True,exist_ok=False)
    for i,s in enumerate(sources):
        check(s['url'].startswith('https://storage.googleapis.com/hdrplusdata/'),'source')
        data=urllib.request.urlopen(s['url'],timeout=45).read()
        check(hashlib.sha256(data).hexdigest()==s['sha256'],'unexpected file')
        im=ImageOps.exif_transpose(Image.open(io.BytesIO(data))).convert('RGB')
        check(max(im.size)>=3000,'size')
        path=folder/('batch' if i<10 else 'dark')/(s['id']+'.jpg')
        if i<10:
            check((im.width>im.height)==(i<6),'orientation')
            Image.frombytes('RGB',im.size,im.tobytes()).save(path,quality=97,subsampling=0)
        else:
            obscure(io.BytesIO(data),path.with_suffix('.png'),-2500000+secrets.randbelow(1000001))
    (folder/'CREDITS.txt').write_text('Google HDR+ dataset, Hasinoff et al. 2016, Burst photography for high dynamic range and low-light imaging on mobile cameras. https://hdrplusdata.org/dataset.html\nSource and modified photos CC BY-SA 4.0 https://creativecommons.org/licenses/by-sa/4.0/\nOrientation normalized, metadata removed, JPEG re-encoded or exposure reduced. Practice only.\n'+'\n'.join(s['id']+' '+s['url'] for s in sources),encoding='utf8')
    print('Practice only: six landscape, four portrait, one dark input')
if __name__=='__main__':practice(ROOT/'.private'/'practice')
