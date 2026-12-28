// Study estimates are conditional on each cohort. No pooling between cohorts.
export function cohortStats(rows){
 const pos=rows.filter(x=>x[0]!==null),empty=rows.filter(x=>x[0]===null);
 const mean=j=>pos.length?pos.reduce((a,b)=>a+b[j],0)/pos.length:null;
 const recall=mean(0),iou=mean(1),fp=empty.filter(x=>x[2]).length;
 const upper=empty.length&&fp===0?1-Math.pow(.05,1/empty.length):null;
 return {recall,iou,n:pos.length,empty:empty.length,fp,upper,pass:recall>=.85&&iou>=.65&&fp===0&&upper!=null&&upper<=.10};
}
export function releaseDecision(validation,out){
 if(!validation)return '재검증 자료 없음';
 if(!out.winner)return '추천 보류 · 선택 조건을 확인하세요.';
 const sets=validation.cohorts.filter(x=>x.title!=='유사도 제한');
 if(sets.length!==3)return '추천 보류 · 검증 자료 누락';
 const fail=sets.find(c=>!cohortStats(c.data.original).pass);
 if(fail){
  const x=cohortStats(fail.data.original);
  return '추천 보류 · 원본 대조군 기준 미달 ('+fail.title+' 오경보 '+x.fp+'/'+x.empty+'장)';
 }
 if(!sets.every(c=>cohortStats(c.data[out.winner]).pass))return '추천 보류 · 이 설정은 검출기별 기준을 모두 통과하지 못했습니다.';
 return '연구용 조건부 선택 · '+out.title+' · 전체 표본 3개 평가 통과';
}
export function robustness(validation,tools,out){
 if(!validation)return '';
 const cols=validation.cohorts;
 const pctText=n=>n==null?'자료 없음':(100*n).toFixed(2)+'%';
 const selected=out.winner;
 const entries=Object.keys(tools).filter(k=>k==='original'||out.measured.some(t=>t.slug===k));
 const row=k=>'<tr'+(selected===k?' class="current"':'')+'><th scope="row">'+(k==='original'?'원본 대조군':tools[k].name)+'</th>'+cols.map(c=>{
  const m=cohortStats(c.data[k]);
  return '<td>'+pctText(m.recall)+'<small>오경보 '+m.fp+'/'+m.empty+'</small></td>';
 }).join('')+'</tr>';
 const check=cols.at(-1);
 const msg=releaseDecision(validation,out);
 return '<section class="robust" id="evidence"><p class="kicker">검출기 검증　/　PNG</p><h2>학습 자료가 달라져도 결과가 유지될까요?</h2><strong>'+msg+'</strong><p>기존 실험과 '+check.title+' 결과를 비교했습니다. 전체 표본 세 평가에서 원본과 해당 설정 모두 재현율 85%, IoU 0.65 이상이고 빈 주석 오경보율의 단측 95% 상한이 10% 이하여야 통과합니다. 숫자는 결함 주석 영상의 평균 재현율입니다. 오경보는 빈 주석 중 잘못 표시한 영상 수입니다.</p><div class="rscroll" tabindex="0" aria-label="검출기별 재현율과 오경보 비교"><table><thead><tr><th>처리 방법</th>'+cols.map(c=>'<th>'+c.title+'<small>양성 '+cohortStats(c.data.original).n+'장</small></th>').join('')+'</tr></thead><tbody>'+entries.map(row).join('')+'</tbody></table></div>'+
 '<p>기존 시험 125장을 재사용했습니다. 유사도 제한 열은 과거 분할에서 지문 거리 4를 초과한 42장만 포함합니다. 같은 42장 중 양성 37장을 재채점한 결과 원본은 82.09% → 83.73%, RawTherapee는 80.48% → 82.24%로 모두 85% 미달입니다. 빈 주석이 5장이라 오경보 0건이어도 단측 95% 상한은 45.07%입니다.</p>'+
 '<h3>외부 공정 · 원본 검출기 재점검</h3><p>기존 111장을 제외한 Anomaly-Dataset SEM 514장에서 정상 186/186장과 결함 328/328장 모두 경보가 울렸습니다. 유사 영상을 더 제외해도 정상 181/181장과 결함 322/322장이 모두 경보였습니다.</p><p>점수 순위의 AUROC는 0.930이지만 고정 임계값 0.05에서는 정상 영상을 한 장도 걸러내지 못했습니다. 이 공정에서 도구 선택을 보류하고 별도 로트로 원본 검출기를 먼저 보정·검증하세요. 폴더 라벨 기준이며 로트 독립성은 미확인입니다.</p><details><summary>분할 감사와 재학습 방법 보기</summary><p>v0.3 분할표 618건과 이전 평가 60건을 대조했습니다. 학습과 시험 사이의 지문 거리 2 이하인 쌍은 없었고, 4 이하인 쌍은 336개였습니다. 지문이 비슷해도 동일한 시료라고 단정할 수 없습니다.</p><p>5회 교차검증에서는 25장씩 평가하고 회차별로 나머지 자료에서 평가 영상과 이전 60장에 가까운 영상을 제거해 61~66장으로 학습했습니다. 임계값은 0.05와 0.90으로 고정했습니다. 기존 실험과 학습량이 달라 성능 차이를 유사도만으로 설명할 수 없습니다.</p><p>'+validation.note+'</p></details></section>';
}
