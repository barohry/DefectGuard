import {acquire} from './weekly.mjs';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {getRanks} from './ranks.mjs';
const key=crypto.randomUUID();
await assert.rejects(acquire('',()=>assert.fail()),/missing/);
for(const status of [401,403,429]){
 let n=0;
 await assert.rejects(acquire(key,async()=>{n++;return new Response(null,{status})}),new RegExp('HTTP_'+status));assert.equal(n,1)
}
if(process.argv[2]){
 const c=JSON.parse(readFileSync(process.argv[2]));
 const at=Date.parse(c.started_at)+60000;
 const saved=Date.now;Date.now=()=>at;
 try{
  let calls=0;
  const data=await acquire(key,async(url,init)=>{
   assert.equal(init.headers.Authorization,'Bearer '+key);assert.equal(init.redirect,'error');
   calls++;return Response.json(url.includes('/results?')?c.results:c.history);
  });
  assert.equal(calls,2);
  const base=JSON.parse(readFileSync(new URL('edition.json',import.meta.url)));
  const rank=getRanks(data);
  assert.deepEqual(rank.rows,getRanks(base,at).rows);
  assert.ok(!JSON.stringify(data).includes(key));
  console.log('PASS replay 23 candidates, current dates, no network');
 }finally{Date.now=saved}
}
console.log('PASS unauthenticated and quota failure handling');
