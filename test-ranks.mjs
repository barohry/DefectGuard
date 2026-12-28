// Offline tests. The optional capture check routes data through a local mock, never the network.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {getRanks} from './ranks.mjs';

const raw=readFileSync(new URL('./edition.json',import.meta.url));
assert.equal(createHash('sha256').update(raw).digest('hex'),
  '947b3877c431def3bd1b4476bfc14f1e818904b31ec33ccbe1eedf755d4065f0');
const fixed=JSON.parse(raw), now=Date.parse('2026-12-28T20:00:00+09:00');
const archived=getRanks(fixed,now);
assert.equal(archived.ok,true);
assert.equal(archived.rank_source,'calculated');
assert.equal(archived.ranked,10);
assert.equal(archived.rows.length,23);
assert.deepEqual(archived.rows.slice(0,10).map(x=>[x.slug,x.rank,Number(x.score.toFixed(1)),x.mentions_4w]),[
  ['photopea-2',1,81.2,24],['gimp-2',2,73.2,23],['캔바-canva',3,40.1,14],
  ['darktable-2',4,31.6,11],['스냅시드',5,26.2,8],['affinity-suite-2',6,25.3,5],
  ['photoscape-x-2',7,23.8,10],['pixlr-2',8,22.3,9],['rawtherapee-2',9,15.9,6],['paint-net-2',10,14.1,6]
]);
assert.ok(archived.rows.slice(10).every(r=>r.rank===null&&r.score===null));
assert.equal(archived.rows.reduce((s,x)=>s+x.mentions_4w,0),140);
assert.equal(getRanks(fixed,now+12*604800000).status,'verified_snapshot');
assert.deepEqual(getRanks({...fixed,candidates:[...fixed.candidates].reverse()},now),archived);
assert.deepEqual(JSON.parse(raw),fixed); // pure, no sorting of the input
const worker={...structuredClone(fixed),schema:'DG-100',methodology_version:'7.3',
  source_url:archived.source_url,status:'live',upstream_stale_at:[],age_seconds:300,
  fetched_at:now-300000,stats:{...fixed.stats,history_aggregate_points:0,ignored_points:0},
  score_check:{...fixed.score_check,weeks:4,model_cells:60,points:240}};
delete worker.comparison;delete worker.comparison_complete;
worker.candidates[0].id='internal-entity-id';
worker.candidates[0].model_history=[{private:'not public'}];
worker.candidates[0].source_domains=['example.test'];
worker.candidates[0].ranks_by_model=[{rank:10}];
for (const status of ['live','cached']) {
  assert.deepEqual(getRanks({...worker,status},now),{...archived,status});
}
const direct=structuredClone(worker);
direct.score_check=null;
direct.stats.history_aggregate_points=10;
direct.stats.history_model_points=0;
for(const c of direct.candidates){
  c.rank=c.calculated_rank;
  c.history=c.rank?[{week:direct.week,rank:c.rank}]:[];
  delete c.calculated_rank;delete c.calculated_score;
}
const aggregate=getRanks(direct,now);
assert.equal(aggregate.rank_source,'direct');
assert.deepEqual(aggregate.rows,archived.rows.map(r=>({...r,score:null})));
assert.equal(getRanks({...direct,score_check:worker.score_check},now).ok,false);
const shifted=structuredClone(worker);
shifted.week='2027-01-03';shifted.fetched_at=now+604800000;
[shifted.candidates[0].calculated_rank,shifted.candidates[1].calculated_rank]=[2,1];
[shifted.candidates[0].calculated_score,shifted.candidates[1].calculated_score]=
  [shifted.candidates[1].calculated_score,shifted.candidates[0].calculated_score];
assert.equal(getRanks(shifted,now+604800000).rows[0].slug,'gimp-2');
let bad=0;
function reject(data,time=now) {
  const out=getRanks(data,time);
  assert.equal(out.ok,false);
  assert.deepEqual(out.rows,[]);
  assert.ok(out.reason.length);
  assert.equal(out.ranked,0);
  assert.equal(out.rank_source,'none');
  bad++;
}
reject(null);reject({});reject(fixed,Date.parse('2026-12-26T23:59:59+09:00'));
reject({...fixed,week:'2026-12-20'});reject({...fixed,comparison_complete:false});
reject({...fixed,candidates:fixed.candidates.slice(0,22)});
reject({...worker,age_seconds:86400});
reject({...worker,fetched_at:now+300001});
reject({...worker,fetched_at:now-86400000});
const sunday=Date.parse('2027-01-03T00:00:00+09:00');
const crossing={...worker,fetched_at:sunday-60000,age_seconds:60};
assert.ok(getRanks(crossing,sunday-1).ok);
reject(crossing,sunday);
for (const mutate of [
  x=>x.week='2026-12-28',x=>x.week='2026-11-31',x=>x.status='stale',x=>x.status='unconfigured',
  x=>x.source='Other',x=>x.question_slug='other',x=>x.source_url='https://example.test',
  x=>x.upstream_stale_at=[{}],x=>x.error_code='SCHEMA',x=>x.comparison='MISMATCH',
  x=>x.source_authenticity='unverified_user_import',x=>x.authenticated_api=false,
  x=>delete x.schema,x=>delete x.fetched_at,x=>x.stats.failed=1,x=>x.stats.ignored_points=1,
  x=>x.stats.history_model_points=239,x=>x.methodology_version='7.4',x=>x.score_check=null,
  x=>x.score_check.scope='other',x=>x.score_check.points=239,
  x=>x.candidates[4].calculated_score=99,x=>x.candidates[0].calculated_score=NaN,
  x=>x.candidates[1].calculated_rank=1,x=>x.candidates[1].rank=2,
  x=>x.candidates[1].calculated_rank=1.5,x=>x.candidates[2].calculated_score=null,
  x=>x.candidates.splice(0,1),x=>x.candidates.push(x.candidates[1]),
  x=>x.candidates[1].name='<script>',x=>x.candidates[1].slug='pHoToPeA-2',
  x=>x.candidates[1].slug='../../',x=>x.candidates[0].mentions_4w=25,
  x=>x.candidates[0].mentions=5,x=>x.candidates[0].trials_4w=25,
  x=>x.candidates[0].name='Bearer example',x=>x.candidates[8]=null
]){
  const obj=structuredClone(worker);mutate(obj);reject(obj);
}
const broken=structuredClone(direct);broken.candidates[0].history=[];reject(broken);
console.log('PASS ranks, reproducible top 10, 13 unranked, shifted week, direct aggregate, '+bad+' rejected inputs');
