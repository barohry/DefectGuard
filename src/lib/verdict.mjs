export const attribution='GenRank.com 집계 기준';
export const notice='순위는 AI 답변에 언급된 정도이며 품질 순위가 아닙니다.';
export function count(question,id){
 const rows=question?.surfaces??[];
 if(rows.length!==6||new Set(rows.map(r=>r.id)).size!==6)return null;
 const ok=rows.filter(r=>r.status==='ok');
 return {availableSurfaces:ok.length,mentionCount:ok.filter(r=>r.toolIds.includes(id)).length};
}
export function outcome(trials,c){
 const batch=c.metric==='batch',n=batch?1:2;
 if(trials.some(t=>t.status==='pending'))return 'untested';
 if(trials.some(t=>t.status==='unsupported'))return 'unsupported';
 if(trials.length!==n||trials.some(t=>t.status!=='done'))return 'untested';
 if(batch){
  const t=trials[0];
  if(![t.seconds,t.completed,t.specOK,t.lightOK,t.clipOK].every(v=>Number.isFinite(v)&&v>=0)||typeof t.matchingOK!=='boolean'||typeof t.sameSettings!=='boolean')return 'untested';
  return t.seconds<=c.maxSeconds&&t.completed===c.images&&t.specOK===c.images&&t.lightOK===c.images&&t.clipOK===c.images&&t.matchingOK&&t.sameSettings?'pass':'fail';
 }
 if(c.metric!=='deltaE2000'||new Set(trials.map(t=>t.imageId)).size!==2||trials.some(t=>!t.imageId||!Number.isFinite(t.baselineValue)||t.baselineValue<=0||!Number.isFinite(t.metricValue)||t.metricValue<0))return 'untested';
 if(trials.some(t=>!Number.isFinite(t.seconds)||t.seconds<0||!c.methods.includes(t.method)||typeof t.autoAvailable!=='boolean'||typeof t.blind!=='boolean'||!Number.isInteger(t.adjustments)))return 'untested';
 return trials.every(t=>t.blind&&t.seconds<=c.maxSeconds&&t.adjustments===1&&t.autoAvailable===(t.method==='auto')&&t.metricValue<=t.baselineValue*(1-c.pass.value)+1e-12)?'pass':'fail';
}
export function getVerdict({mentionCount:m,availableSurfaces:n,trials,criterion,exception=false}){
 if(!Number.isInteger(n)||n<4||n>6||!Number.isInteger(m)||m<0||m>n)return null;
 const state=outcome(trials,criterion);
 const label={pass:'통과',fail:'미통과',unsupported:'기능 없음',untested:'미시험'}[state];
 const make=(code,text)=>({code,text,state,label,methods:trials.filter(t=>t.method).map(t=>t.method==='auto'?'자동':'수동')});
 if(!m){
  if(state==='pass')return make('OUTSIDE',exception?'이 질문에서 AI가 언급하지 않은 후보':'이번 주 추천 밖');
  if(!exception)return null;
  return state==='untested'?make('HOLD','언급 0곳, 미시험'):make('OUTSIDE_FAIL','언급되지 않았고 시험 조건도 충족하지 못함');
 }
 if(state==='untested')return make('HOLD','판정 보류');
 if(m>=3)return state==='pass'?make('MATCH','추천과 결과 일치'):make('RECHECK','이 과제에는 다시 확인');
 return state==='pass'?make('HIDDEN','덜 알려진 후보'):make('LOW','후순위');
}
export function decide(snapshot,task,id,trials,criterion){
 if(!snapshot||!task.mappingApproved||task.questionSlugs.length!==1)return null;
 const stats=count(snapshot.questions.find(q=>q.slug===task.questionSlugs[0]),id);
 if(!stats)return null;
 const {availableSurfaces:n,mentionCount:m}=stats;
 const info={...stats,source:attribution,week:snapshot.week,coverage:'6곳 중 '+n+'곳 확인'};
 if(n<4)return {...info,verdict:null,message:'이번 주 자료 부족'};
 const batch=task.id==='batch-resize';
 const other=count(snapshot.questions.find(q=>q.slug==='free-photo-editing-programs-ko'),id);
 const exception=batch&&other!==null&&other.availableSurfaces>=4&&other.mentionCount>=3;
 const tested=task.trialTools.includes(id);
 const rows=tested?trials.filter(t=>t.toolId===id&&t.taskId===task.id):[];
 let verdict=getVerdict({...stats,trials:rows,criterion,exception});
 if(batch&&id==='lightroom')verdict={code:'HOLD',state:'untested',label:'미시험',text:task.displayOnly.lightroom};
 if(batch&&id==='darktable'&&!m)verdict={code:'HOLD',state:'untested',label:'미시험',text:task.displayOnly.darktable};
 return {...info,verdict};
}
export function similar(a,b,c){
 return Number.isFinite(c.similarWithin)&&Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=c.similarWithin+1e-12?'비슷함':null;
}
export function choose(week,taskId,rows,c){
 const pool=rows.filter(r=>r.hasOutput&&Number.isInteger(r.mentionCount)&&r.availableSurfaces>=4&&r.mentionCount>=0&&r.mentionCount<=r.availableSurfaces&&(c.ranking===false||Number.isFinite(r.mean)));
 if(!week||pool.length<2)return [];
 const popular=(a,b)=>b.mentionCount-a.mentionCount||((a.rank??Infinity)-(b.rank??Infinity))||a.id.localeCompare(b.id);
 const picks=[pool.sort(popular).shift()];
 if(c.ranking!==false)pool.sort((a,b)=>(c.direction==='lower'?a.mean-b.mean:b.mean-a.mean)||popular(a,b));
 picks.push(pool.shift());
 if(pool.length)picks.push(pool.sort(popular).shift());
 let seed=2166136261;
 for(const x of week+taskId)seed=Math.imul(seed^x.charCodeAt(0),16777619);
 for(let i=picks.length-1;i>0;i--){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  const j=seed%(i+1);
  [picks[i],picks[j]]=[picks[j],picks[i]];
 }
 return picks;
}
