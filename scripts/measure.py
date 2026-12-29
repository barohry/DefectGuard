"""Offline measurement only. The CLI requires an approved criteria file and its digest."""
import json, hashlib, math, io, argparse, unicodedata
from pathlib import Path
import numpy as np
from PIL import Image, ImageCms, ImageOps

ROOT = Path(__file__).resolve().parents[1]
CRITERIA = ROOT / 'data/criteria.json'

def check(ok, reason):
    if not ok:
        raise ValueError(reason)

def rgb(path, jpeg=False):
    with Image.open(path) as im:
        check(not jpeg or im.format == 'JPEG', 'JPG required')
        check(im.format in ('JPEG','PNG') and im.mode in ('RGB','L','RGBA'), 'unsupported format')
        check(getattr(im,'n_frames',1)==1, 'multiple frames')
        x=ImageOps.exif_transpose(im)
        if x.mode=='RGBA':
            check(x.getextrema()[3]==(255,255), 'transparency')
        x=x.convert('RGB')
        if im.info.get('icc_profile'):
            profile=ImageCms.ImageCmsProfile(io.BytesIO(im.info['icc_profile']))
            x=ImageCms.profileToProfile(x,profile,ImageCms.createProfile('sRGB'),outputMode='RGB')
        return x

def lab(im, light=False):
    a=np.asarray(im,dtype=np.float64)/255
    a=np.where(a<=.04045,a/12.92,((a+.055)/1.055)**2.4)
    if light:
        y=.2126729*a[...,0]+.7151522*a[...,1]+.072175*a[...,2]
        return np.where(y>(6/29)**3,116*np.cbrt(y)-16,(29/3)**3*y)
    xyz=a @ np.array([[.4124564,.3575761,.1804375],[.2126729,.7151522,.0721750],[.0193339,.1191920,.9503041]]).T
    xyz/=[.95047,1,1.08883]
    d=6/29
    f=np.where(xyz>d**3,np.cbrt(xyz),xyz/(3*d*d)+4/29)
    return np.stack([116*f[...,1]-16,500*(f[...,0]-f[...,1]),200*(f[...,1]-f[...,2])],axis=-1)

def de00(x,y):
    l,a,b=np.moveaxis(x,-1,0)
    m,u,v=np.moveaxis(y,-1,0)
    c=(np.hypot(a,b)+np.hypot(u,v))/2
    g=.5*(1-np.sqrt(c**7/(c**7+25**7)))
    a,u=a*(1+g),u*(1+g)
    p,q=np.hypot(a,b),np.hypot(u,v)
    h,k=np.degrees(np.arctan2(b,a))%360,np.degrees(np.arctan2(v,u))%360
    zero=p*q==0
    dh=np.where(zero,0,np.where(abs(k-h)<=180,k-h,np.where(k>h,k-h-360,k-h+360)))
    H=np.where(zero,h+k,np.where(abs(k-h)<=180,(h+k)/2,(h+k+np.where(h+k<360,360,-360))/2))
    def cos(z):return np.cos(np.radians(z))
    T=1-.17*cos(H-30)+.24*cos(2*H)+.32*cos(3*H+6)-.20*cos(4*H-63)
    C=(p+q)/2
    L=((l+m)/2-50)**2
    dl=(m-l)/(1+.015*L/np.sqrt(20+L))
    dc=(q-p)/(1+.045*C)
    dH=2*np.sqrt(p*q)*np.sin(np.radians(dh/2))/(1+.015*C*T)
    rt=-2*np.sqrt(C**7/(C**7+25**7))*np.sin(np.radians(60*np.exp(-((H-275)/25)**2)))
    return np.sqrt(dl**2+dc**2+dH**2+rt*dc*dH)

def mean_metric(a,b,brightness=False):
    check(a.size==b.size,'dimensions differ')
    total=0.
    for top in range(0,a.height,64):
        box=(0,top,a.width,min(top+64,a.height))
        x,y=lab(a.crop(box),brightness),lab(b.crop(box),brightness)
        total+=np.sum(y-x if brightness else de00(x,y))
    return float(total/(a.width*a.height))

def stem(path):
    return unicodedata.normalize('NFC',Path(path).stem).casefold()

def light_pass(delta,white_pp,c):
    return c['minDeltaL']<=delta<=c['maxDeltaL'] and white_pp<=c['maxWhiteIncreasePP']

def white_count(im,c):
    return int(np.all(np.asarray(im)>=c['whiteRGBMin'],axis=-1).sum())

def batch(items,seconds,same,c):
    check(len(items)==c['images'] and type(same) is bool,'invalid manifest')
    check(type(seconds) in (float,int) and math.isfinite(seconds) and seconds>=0,'seconds')
    ins=[Path(a).resolve() for a,_ in items]
    outs=[Path(b).resolve() for _,b in items if b]
    check(len(set(ins))==len(ins) and len(set(outs))==len(outs) and not set(ins)&set(outs),'duplicate or overwritten path')
    check(len({stem(a) for a in ins})==len(ins),'duplicate input filename')
    check(len({stem(a) for a in outs})==len(outs),'duplicate output filename')
    check(all(not dst or stem(src)==stem(dst) for src,dst in items),'mismatched filename')
    landscape=0
    rows=[]
    for src,dst in items:
        a=rgb(src,True)
        check(max(a.size)>=c['minLong'] and a.width!=a.height,'source geometry')
        landscape+=a.width>a.height
        if not dst or not Path(dst).is_file():
            rows.append(dict(spec=False,deltaL=None,reason='missing'))
            continue
        b=rgb(dst)
        long,short=max(b.size),min(b.size)
        ok=(abs(long-c['target'])<=c['tolerance'] and
            (a.width>a.height)==(b.width>b.height) and
            abs(short-long*min(a.size)/max(a.size))<=c['shortTolerancePx'])
        # Only the reference is resized. Never repair a submitted output.
        delta=white=None
        if ok:
            ref=a.resize(b.size,Image.Resampling.LANCZOS)
            delta=mean_metric(ref,b,True)
            white=100*(white_count(b,c)-white_count(ref,c))/(long*short)
        rows.append(dict(spec=ok,whiteIncreasePP=white,deltaL=delta,reason=None if ok else 'size/aspect/orientation'))
    check(landscape==c['landscape'] and len(items)-landscape==c['portrait'],'source orientation mix')
    light=sum(r['deltaL'] is not None and light_pass(r['deltaL'],r['whiteIncreasePP'],c) for r in rows)
    clipping=sum(r['spec'] and r['whiteIncreasePP']<=c['maxWhiteIncreasePP'] for r in rows)
    spec=sum(r['spec'] for r in rows)
    return dict(status='done',completed=sum(r['reason']!='missing' for r in rows),matchingOK=True,clipOK=clipping,specOK=spec,lightOK=light,seconds=seconds,
                sameSettings=same,rows=rows,passed=light==spec==c['images'] and seconds<=c['maxSeconds'] and same)

def dark(reference,source,output,c,*,seconds,method,autoAvailable,adjustments,blind):
    check(type(seconds) in (int,float) and math.isfinite(seconds) and seconds>=0,'seconds')
    check(type(autoAvailable) is bool and type(blind) is bool and type(adjustments) is int and method in c['methods'],'protocol')
    protocol=blind and adjustments==1 and (method=='auto')==autoAvailable and seconds<=c['maxSeconds']
    a,b,z=map(rgb,[reference,source,output])
    check(a.size==b.size==z.size,'dimensions differ')
    base=mean_metric(a,b)
    check(base>0,'zero baseline')
    result=mean_metric(a,z)
    return dict(status='done',metricValue=result,baselineValue=base,
                seconds=seconds,method=method,autoAvailable=autoAvailable,adjustments=adjustments,blind=blind,
                passed=protocol and result<=base*(1-c['pass']['value'])+1e-12)

def locked(p,digest):
    from datetime import datetime
    raw=p.read_bytes()
    obj=json.loads(raw)
    check(obj['lockedAt'] and datetime.fromisoformat(obj['lockedAt']).tzinfo is not None,'approval required')
    check(hashlib.sha256(raw).hexdigest()==digest,'criteria changed')
    return obj['tasks']

if __name__=='__main__':
    ap=argparse.ArgumentParser()
    ap.add_argument('manifest',type=Path)
    args=ap.parse_args()
    lock=CRITERIA.with_suffix('.sha256')
    check(lock.exists(),'approval required')
    cfg=locked(CRITERIA,lock.read_text().strip())
    x=json.loads(args.manifest.read_bytes())
    c=cfg[x['taskId']]
    if x['taskId']=='batch-resize':
        result=batch(x['pairs'],x['seconds'],x['sameSettings'],c)
    else:
        from blind import score_pair
        check(x['taskId']=='dark-photo','task')
        result=score_pair(x,c)
    print(json.dumps(result,allow_nan=False,indent=2))
