import worker from './worker.mjs';
import {getRanks} from './ranks.mjs';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
export async function acquire(key,readGenRank){
 if(!key||key.length<12||/\s/.test(key))throw Error('missing credential');
 const mem=new DatabaseSync(':memory:');
 try{
  mem.exec(readFileSync(new URL('schema.sql',import.meta.url),'utf8'));
  const DB={prepare(sql){
    const stmt=mem.prepare(sql);let args=[];
    return {bind(...v){args=v;return this},async first(){return stmt.get(...args)??null},
     async run(){return {meta:{changes:Number(stmt.run(...args).changes)}}}};
  }};
  const res=await worker.fetch(new Request('https://local.invalid/api/genrank'),{DB,GENRANK_API_KEY:key,readGenRank});
  const data=await res.json();
  if(!res.ok||data.status!=='live'||!getRanks(data).ok)throw Error(['HTTP_401','HTTP_403','HTTP_429','NETWORK','SCHEMA'].includes(data.error_code)?data.error_code:'invalid response');
  const raw=JSON.stringify(data);
  if(raw.includes(key)||/grk_|github_pat_|bearer\s|gh[pousr]_/i.test(raw))throw Error('sensitive');
  return data;
 }finally{mem.close()}
}
if(resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  const data=await acquire(process.env.GENRANK_API_KEY);
  writeFileSync(new URL('.weekly.json',import.meta.url),JSON.stringify(data),{flag:'wx',mode:0o600});
  if(process.env.GITHUB_OUTPUT){
   const previous=new Date(Date.parse(data.week)-604800000).toISOString().slice(0,10);
   writeFileSync(process.env.GITHUB_OUTPUT,'week='+data.week+'\nprevious='+previous+'\n',{flag:'a'});
  }
  console.log('Checked aggregate only:',data.week,data.candidates.length);
 }catch(e){
  console.error('No publication.',/^(HTTP_401|HTTP_403|HTTP_429|NETWORK|SCHEMA|missing credential)$/.test(e.message)?e.message:'Check response or output path');process.exitCode=1;
 }
}
