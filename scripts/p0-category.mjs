// Review-only fallback. Does not authorize any task or generate a verdict.
export function categoryCandidates(matrix,week,eligibleSlugs){
 const title='카테고리 추천',note='순위는 AI 답변에 언급된 정도이며 품질 순위가 아닙니다.';
 const hold={title,note,status:'판정 보류',candidates:[]};
 if(!matrix||matrix.window?.to_week!==week||matrix.category?.key!=='software-creative-photo')return hold;
 const ids=new Set(matrix.surfaces.map(s=>s.model_id));
 if(ids.size!==6||matrix.surfaces.length!==6||!matrix.rows.length)return hold;
 const trials=new Map(),seen=new Set(),candidates=[];
 for(const row of matrix.rows){
  if(!row.slug||seen.has(row.slug))return hold;
  seen.add(row.slug);
  const used=new Set(),positive=[];
  for(const c of row.cells){
   if(!ids.has(c.model_id)||used.has(c.model_id)||!Number.isInteger(c.trials)||c.trials<0||!Number.isInteger(c.mentions)||c.mentions<0||c.mentions>c.trials)return hold;
   used.add(c.model_id);
   if(trials.has(c.model_id)&&trials.get(c.model_id)!==c.trials)return hold;
   trials.set(c.model_id,c.trials);
   if(c.mentions>0)positive.push(c.model_id);
  }
  if(used.size!==6)return hold;
  if(eligibleSlugs.has(row.slug)&&positive.length)candidates.push({slug:row.slug,count:positive.length,rank:row.rank??null});
 }
 const available=[...trials.values()].filter(n=>n>0).length;
 if(available<4)return hold;
 candidates.sort((a,b)=>b.count-a.count||(a.rank??Infinity)-(b.rank??Infinity)||a.slug.localeCompare(b.slug));
 return {title,note,status:'검토용',window:matrix.window,available,candidates};
}
