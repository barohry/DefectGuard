// Independent, offline arithmetic replay. No model, external data, project imports or packages needed.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

const read = file => JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8'));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const evidence = read('measurements.json'), obs = read('observations.json'), examples = read('examples.json');
const methods = ['photopea-2','gimp-2','darktable-2','rawtherapee-2','original','캔바-canva'];
const codecs = ['PNG','JPEG-30'];
const fields = ['recall','iou'];
const methodsEqual = o => assert.deepEqual(Object.keys(o).sort(), [...methods].sort());
const near = (a,b,name) => assert.ok(Number.isFinite(a) && Number.isFinite(b) && Math.abs(a-b)<1e-11,
    name+' expected '+b+', got '+a);
const mean = a => a.reduce((x,y) => x+y,0)/a.length;
assert.deepEqual([evidence.n,evidence.n_positive,evidence.n_empty,evidence.seed,evidence.resamples],
    [125,91,34,20261228,10000]);
assert.equal(evidence.model,'v03-gated');
assert.equal(evidence.decision,'HOLD');
assert.equal(evidence.automatic_approval,false);
methodsEqual(evidence.tools);
for (const o of [obs,evidence.paired]) assert.deepEqual(Object.keys(o).sort(),[...codecs].sort());

// Upper endpoint solves P[Binomial(34,p) <= alarms] = .05.
function exactUpper(alarms) {
    if (alarms===34) return 1;
    let lo=0, hi=1;
    for (let j=0; j<60; j++) {
        const p=(lo+hi)/2;
        let mass=(1-p)**34, total=mass;
        for (let k=1;k<=alarms;k++) total += (mass *= (35-k)/k*p/(1-p));
        if (total>.05) lo=p; else hi=p;
    }
    return hi;
}

// Exact replay of NumPy default_rng(20261228).integers(0,91,(10000,91)).
// The fixed PCG64 state and stream below are the initial SeedSequence outputs before the first draw.
function bootstrapIndices() {
    let state=94796854673912957491007808856081639078n;
    const stream=50199828508641965951077672444297805141n;
    const multiplier=47026247687942121848144207491837523525n;
    const result = new Uint8Array(10000*91);
    let offset=0;
    while (offset<result.length) {
        state=BigInt.asUintN(128,state*multiplier+stream);
        const word=BigInt.asUintN(64,(state>>64n)^state), rot=state>>122n;
        const value=BigInt.asUintN(64,(word>>rot)|(word<<(64n-rot)));
        for (const u of [Number(value&0xffffffffn),Number(value>>32n)]) {
            const scaled=u*91;
            if (scaled%4294967296 < 4294967296%91) continue;
            if (offset<result.length) result[offset++]=Math.floor(scaled/4294967296);
        }
    }
    assert.equal(sha(result),'6754212cf02692a700972ba09e7d69a178ee9c15f6482094a5b7958144592a54');
    return result;
}
const sample=bootstrapIndices();
function pairedCI(diff) {
    assert.equal(diff.length,91);
    const means = new Float64Array(10000);
    for (let i=0;i<means.length;i++) {
        let sum=0;
        for (let j=i*91;j<(i+1)*91;j++) sum+=diff[sample[j]];
        means[i]=sum/91;
    }
    means.sort();
    const q = p => {
        const idx=(means.length-1)*p, k=Math.floor(idx);
        return means[k]+(means[k+1]-means[k])*(idx-k);
    };
    return [mean(diff),q(.025),q(.975)];
}

const labels = obs.PNG.original.map(r=>r[0]!==null);
assert.equal(labels.filter(Boolean).length,91);
let checked=0, pairs=0, masks=0;
for (const codec of codecs) {
    methodsEqual(obs[codec]);
    const misses={};
    for (const m of methods) {
        const rows=obs[codec][m], summary=evidence.tools[m][codec], alarms=[];
        assert.equal(rows.length,125);
        misses[m]=[];
        rows.forEach((row,i)=>{
            assert.equal(row.length,3);
            const [recall,iou,fp]=row;
            assert.equal(typeof fp,'boolean');
            if (labels[i]) {
                assert.ok([recall,iou].every(x=>Number.isFinite(x) && x>=0 && x<=1));
                assert.ok(iou<=recall+1e-13 && !fp);
                if(recall<.5) misses[m].push(i+1);
            } else {
                assert.equal(recall,null); assert.equal(iou,null);
                if(fp) alarms.push(i+1);
            }
            checked++;
        });
        const [recall,iou]=fields.map((key,j)=>mean(rows.filter((_,i)=>labels[i]).map(row=>row[j])));
        const bound=exactUpper(alarms.length);
        near(summary.recall,recall,m+' recall'); near(summary.iou,iou,m+' iou');
        assert.equal(summary.misses,misses[m].length);
        assert.deepEqual(summary.miss_ids,misses[m]);
        assert.equal(summary.empty_false_alarm,alarms.length);
        assert.deepEqual(summary.fp_ids,alarms);
        near(summary.empty_fp_upper95,bound,'upper endpoint');
        assert.equal(summary.demo_pass,recall>=.85 && iou>=.65 && alarms.length/34<=.1 && bound<=.1);
        // The public row table does not contain per-image brightness errors.
        for(const key of ['rmse','boundary_mae']) {
            if(codec==='PNG') assert.ok(Number.isFinite(summary[key]) && summary[key]>=0 && summary[key]<=255);
            else assert.equal(Object.hasOwn(summary,key),false);
        }
    }
    assert.equal(Object.keys(evidence.paired[codec]).length,30);
    for (const a of methods) for (const b of methods) {
        if (a===b) continue;
        const entry=evidence.paired[codec][a+'|'+b];
        assert.deepEqual(entry.recovered,misses[b].filter(x=>!misses[a].includes(x)));
        assert.deepEqual(entry.lost,misses[a].filter(x=>!misses[b].includes(x)));
        fields.forEach((key,j)=>{
            const diff=obs[codec][a].map((row,i)=>labels[i]?row[j]-obs[codec][b][i][j]:null).filter(x=>x!==null);
            const target=pairedCI(diff);
            assert.equal(entry[key].length,3);
            target.forEach((v,k)=>near(entry[key][k],v,a+' - '+b+' '+key+' ['+k+']'));
        });
        pairs++;
    }
}

const W=480, H=480, ROI=477;
function decode(runs) {
    assert.ok(Array.isArray(runs) && runs.length%2===0);
    const bitmap=new Uint8Array(W*H);
    let last=-1;
    for (let i=0;i<runs.length;i+=2) {
        const a=runs[i], b=runs[i+1];
        assert.ok(Number.isInteger(a) && Number.isInteger(b) && a>last && a<b && b<=bitmap.length);
        bitmap.fill(1,a,b); last=b;
    }
    for (let row=0;row<H;row++) bitmap.fill(0,row*W+ROI,(row+1)*W);
    return bitmap;
}
function hasAlarm(bitmap) {
    // Pixels outside the ROI are already zero, so +/-1 cannot wrap between rows.
    for (let i=0;i<bitmap.length;i++) {
        if (!bitmap[i]) continue;
        const stack=[i]; bitmap[i]=0;
        let size=0;
        while (stack.length) {
            if (++size>=16) return true;
            const j=stack.pop();
            for(const n of [j-1,j+1,j-W,j+W]) if (bitmap[n]) {
                stack.push(n); bitmap[n]=0;
            }
        }
    }
    return false;
}
assert.deepEqual(Object.keys(examples).map(Number),[1,3,24,35,114]);
assert.equal(new Set(Object.values(examples).map(r=>r.name)).size,5);
for (const [number,example] of Object.entries(examples)) {
    const frame=Buffer.from(example.background,'base64');
    assert.equal(sha(frame),example.sha256);
    assert.equal(frame.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
    assert.deepEqual([frame.readUInt32BE(16),frame.readUInt32BE(20)],[W,H]);
    const truth=decode(example.truth);
    const area=truth.reduce((x,y)=>x+y,0);
    for (const c of codecs) {
        methodsEqual(example.pred[c]);
        for(const m of methods) {
            const pred=decode(example.pred[c][m]);
            let overlap=0, union=0;
            for(let j=0;j<truth.length;j++) {
                overlap += truth[j]&pred[j];
                union += truth[j]|pred[j];
            }
            const [r,q,alarm]=obs[c][m][Number(number)-1];
            if(area>0) {
                near(r,overlap/area,'mask recall'); near(q,overlap/union,'mask IoU');
                assert.equal(alarm,false);
            } else {
                assert.equal(r,null); assert.equal(q,null);
                assert.equal(alarm,hasAlarm(pred));
            }
            masks++;
        }
    }
}
assert.deepEqual([checked,pairs,masks],[1500,60,60]);
console.log('PASS 1500 observations, 12 gates, 60 ordered pairs with 120 bootstrap intervals, 5 background hashes and 60 mask re-scores. Brightness range checks only. No model inference.');
