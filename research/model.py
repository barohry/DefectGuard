from pathlib import Path
import io,zipfile,hashlib,json,os,time
import numpy as np,pandas as pd
from scipy import ndimage as nd
from PIL import Image
from sklearn.ensemble import ExtraTreesClassifier, HistGradientBoostingClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.metrics import roc_auc_score
import joblib

root=Path(__file__).resolve().parent;base=root
manifest=pd.read_csv(root/'split_manifest.csv')
archive=Path.home()/'Downloads/data.zip'
N=480
roi=np.ones((N,N),bool);roi[:,-3:]=False
y,x=np.mgrid[:N,:N];rad=np.sqrt(((x-239.5)/240)**2+((y-239.5)/240)**2).astype(np.float32)
small=120
yy,xx=np.mgrid[:small,:small];smallrad=np.sqrt(((xx-59.5)/60)**2+((yy-59.5)/60)**2).astype(np.float32)
sroi=np.ones((small,small),bool);sroi[:,-1:]=False
rng=np.random.default_rng(5481)
def load_pair(z,r):
    a=np.asarray(Image.open(io.BytesIO(z.read('data/'+r.image_path))).convert('L'),np.float32)
    m=np.asarray(Image.open(io.BytesIO(z.read('data/'+r.mask_path))).convert('L'))>=128
    return a,m&roi
def resize(a,size,mode=Image.Resampling.BOX):
    return np.asarray(Image.fromarray(a.astype(np.uint8)).resize((size,size),mode),np.float32)
def degrade(a):
    return resize(resize(a,120),480,Image.Resampling.BICUBIC)
def seg_maps(a):
    a=resize(a,small);v=(a-np.median(a[sroi]))/max(5.,np.std(a[sroi]))
    sm=[nd.gaussian_filter(v,k) for k in [0.7,1.5,3,6,12]]
    var=[np.sqrt(np.maximum(nd.gaussian_filter(v*v,k)-g*g,0)) for k,g in zip([0.7,1.5,3,6,12],sm)]
    grad=np.hypot(nd.sobel(sm[0],0),nd.sobel(sm[0],1))
    gx=nd.sobel(sm[1],1);gy=nd.sobel(sm[1],0)
    maps=[v,*sm,*[v-g for g in sm[1:]],*var,grad,np.abs(gx),np.abs(gy),smallrad,np.abs(xx-59.5)/60,np.abs(yy-59.5)/60]
    return np.stack(maps,-1).astype(np.float32)
def img_features(a, maps):
    # Features use only the measured image. No class IDs, filenames, mask or metadata.
    # Pooled image-wide/radial distributions and spatial downsample of local maps.
    a=resize(a,small);out=[]
    out.extend(np.percentile(a[sroi],[1,5,10,25,50,75,90,95,99]))
    ctr=(smallrad<.5)&sroi;outer=(smallrad>.85)&sroi
    for j in [0,1,3,5,6,9,12,14,15,16]:
        p=maps[:,:,j]
        for region in [sroi,ctr,outer]:
            out.extend(np.percentile(p[region],[5,25,50,75,95]));out.extend([p[region].mean(),p[region].std()])
        # Pool 6x6 blocks; rightmost dark strip excluded via replacing last column.
        p=p.copy();p[:,-1]=p[:,-2]
        out.extend(p.reshape(6,20,6,20).mean((1,3)).ravel())
        out.extend(p.reshape(6,20,6,20).std((1,3)).ravel())
    # Spectrum of row/column mean captures periodicity and SEM misalignment.
    for sig in [a[:,:-1].mean(0),a[:,:-1].mean(1)]:
        s=np.abs(np.fft.rfft(sig-sig.mean()))**2;den=max(1.,s.sum())
        out.extend([s[1:5].sum()/den,s[5:15].sum()/den,s[15:30].sum()/den,s[30:].sum()/den,s[1:].max()/den])
    return np.asarray(out,np.float32)

def fit_models():
    z=zipfile.ZipFile(archive)
    xs=[];ys=[];weights=[];imx=[];imy=[]
    for k,r in enumerate(manifest[manifest.split=='train'].itertuples()):
        a,g=load_pair(z,r);truth=bool(g.any())
        # mask area coverage, sampling at 120x120; non-majority pixels retained via >=25% area.
        coverage=resize(g.astype(np.uint8)*255,small)/255
        target=coverage>=.25
        for inp in [degrade(a),a]:
            maps=seg_maps(inp)
            imx.append(img_features(inp,maps));imy.append(truth)
            p=np.flatnonzero((target&sroi).ravel());n=np.flatnonzero((~target&sroi).ravel())
            idx=np.concatenate([rng.choice(p,min(200,len(p)),replace=False),rng.choice(n,min(400,len(n)),replace=False)])
            xs.append(maps.reshape(-1,maps.shape[-1])[idx]);ys.append(target.ravel()[idx])
        if k%100==0:print('feature training',k,flush=True)
    X=np.concatenate(xs);Y=np.concatenate(ys)
    weights=np.where(Y,.5/max(1,Y.mean()),.5/max(1,1-Y.mean()))
    seg=HistGradientBoostingClassifier(max_iter=100,max_leaf_nodes=23,min_samples_leaf=40,l2_regularization=2.0,learning_rate=.10,random_state=182,early_stopping=False).fit(X,Y,sample_weight=weights)
    gate=ExtraTreesClassifier(n_estimators=240,max_features=.45,min_samples_leaf=3,class_weight='balanced',n_jobs=1,random_state=188).fit(np.stack(imx),imy)
    joblib.dump(dict(seg=seg,gate=gate),root/'models.joblib',compress=3)
    print('training complete',X.shape,np.stack(imx).shape,'positive image fraction',np.mean(imy),flush=True)
    return dict(seg=seg,gate=gate)
def predict(models,a):
    maps=seg_maps(a)
    p=models['seg'].predict_proba(maps.reshape(-1,maps.shape[-1]))[:,1].reshape(small,small)
    p=np.asarray(Image.fromarray(p.astype(np.float32)).resize((480,480),Image.Resampling.BILINEAR))
    prob=models['gate'].predict_proba(img_features(a,maps)[None,:])[0,1]
    return p,prob
def visible(p):
    labels,_=nd.label(p&roi);return bool((np.bincount(labels.ravel())[1:]>=16).any())
def metrics(p,g):
    p=p&roi;g=g&roi;tp=(p&g).sum();fp=(p&~g&roi).sum();fn=(~p&g).sum();a=g.sum()
    return dict(iou=float(tp/(tp+fp+fn)) if a else np.nan,recall=float(tp/a) if a else np.nan,pixel_fpr=float(fp/max(1,(~g&roi).sum())),missed=bool(a and tp/a<.5),empty_fp=bool(not a and visible(p)),pred_visible=visible(p),gt_positive=bool(a),area=int(a))
def calibrate(models):
    z=zipfile.ZipFile(archive); probs=[]; maps=[];truths=[];names=[]
    for r in manifest[manifest.split=='dev'].itertuples():
        a,g=load_pair(z,r);p,q=predict(models,degrade(a));maps.append(p);probs.append(q);truths.append(g);names.append(r.filename)
    pp=np.stack(maps);gg=np.stack(truths);q=np.array(probs);y=gg.any((1,2))
    ths=np.arange(.05,.96,.05)
    # gate operating point: maximize specificity subject to >=95% calibration recall.
    gate_rows=[]
    for t in ths:
        pred=q>=t;r=(pred&y).sum()/y.sum();s=(~pred&~y).sum()/(~y).sum()
        gate_rows.append(dict(threshold=t,recall=r,specificity=s,balanced=(r+s)/2))
    gf=pd.DataFrame(gate_rows); gf.to_csv(root/'dev_gate_thresholds.csv',index=False)
    eligible=gf[gf.recall>=.95]; gsel=eligible.sort_values(['specificity','recall','threshold'],ascending=[False,False,True]).iloc[0] if len(eligible) else gf.sort_values('balanced',ascending=False).iloc[0]
    gt=float(gsel.threshold)
    # Pixel threshold: highest mean IoU among thresholds maintaining mean recall >= 0.8,
    # then minimize missed images; dev only, always count blank positives.
    sr=[]
    for t in ths:
        p=(pp>=t)&roi;tp=(p&gg).sum((1,2));fn=(~p&gg).sum((1,2));fp=(p&~gg&roi).sum((1,2));area=gg.sum((1,2))
        recall=tp[y]/area[y];iou=tp[y]/(tp[y]+fn[y]+fp[y])
        sr.append(dict(threshold=t,mean_recall=recall.mean(),mean_iou=iou.mean(),missed=(recall<.5).sum()))
    sf=pd.DataFrame(sr);sf.to_csv(root/'dev_seg_thresholds.csv',index=False)
    se=sf[sf.mean_recall>=.8];srow=se.sort_values(['mean_iou','missed'],ascending=[False,True]).iloc[0] if len(se) else sf.sort_values('mean_iou',ascending=False).iloc[0]
    st=float(srow.threshold)
    # Selective accept only where calibration supports low errors. Thresholds opt in
    # to coverage, no claim of statistical guarantee, all middle samples abstain.
    selrows=[]
    for lo in np.arange(0,.51,.05):
        for hi in np.arange(max(lo+.05,.5),1.01,.05):
            neg=q<lo;pos=q>=hi
            # low side: fraction of accepted negatives actually positive; high side: vice versa
            neg_error=(neg&y).sum()/max(1,neg.sum());pos_error=(pos&~y).sum()/max(1,pos.sum())
            if neg.sum()>=5 and pos.sum()>=5 and neg_error<=.05 and pos_error<=.10:
                selrows.append(dict(lo=float(lo),hi=float(hi),coverage=float((neg|pos).mean()),neg_error=float(neg_error),pos_error=float(pos_error),neg_n=int(neg.sum()),pos_n=int(pos.sum())))
    if selrows:
        ss=pd.DataFrame(selrows).sort_values(['coverage','neg_error','pos_error'],ascending=[False,True,True]); ss.to_csv(root/'dev_selective_thresholds.csv',index=False); choice=ss.iloc[0].to_dict()
    else:choice=dict(lo=0.,hi=1.,coverage=0.,neg_error=None,pos_error=None,neg_n=0,pos_n=0)
    dev=pd.DataFrame({'filename':names,'gate_probability':q,'gt_positive':y});dev.to_csv(root/'dev_gate_predictions.csv',index=False)
    cfg=dict(gate_threshold=gt,seg_threshold=st,selective=choice,dev_gate_auc=float(roc_auc_score(y,q)),dev_n=len(y),dev_n_positive=int(y.sum()),dev_n_empty=int((~y).sum()),gate_dev_metrics=gsel.to_dict(),seg_dev_metrics=srow.to_dict(),manifest_sha256=hashlib.sha256((root/'split_manifest.csv').read_bytes()).hexdigest(),model_sha256=hashlib.sha256((root/'models.joblib').read_bytes()).hexdigest(),pipeline_sha256=hashlib.sha256(Path(__file__).read_bytes()).hexdigest())
    (root/'locked_config.json').write_text(json.dumps(cfg,indent=2,default=float))
    print('CALIBRATION LOCK',json.dumps(cfg,indent=2,default=float),flush=True)
    return cfg
