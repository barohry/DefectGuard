import {createHash} from 'node:crypto';
import {readFileSync,readdirSync,lstatSync} from 'node:fs';
import {join} from 'node:path';
import {getRanks} from './ranks.mjs';
const data=JSON.parse(readFileSync('.weekly.json'));
if(!getRanks(data).ok)throw Error('Invalid week');
const list=folder=>readdirSync(folder,{recursive:true}).filter(name=>{
 const s=lstatSync(join(folder,name));
 if(s.isSymbolicLink())throw Error('Unexpected link');
 return s.isFile();
}).sort();
const files=list('_site');
if(files.length!==21||JSON.stringify(files)!==JSON.stringify(list('docs')))throw Error('Unexpected files');
const rev=createHash('sha256').update(readFileSync('_site/app-v160.js')).update(readFileSync('_site/app-v160.css')).digest('hex').slice(0,16);
let pages=0;
for(const file of files){
 const buf=readFileSync(join('_site',file));
 if(file.endsWith('.png')){
  if(!buf.equals(readFileSync(join('docs',file))))throw Error('Changed sample');
  continue;
 }
 const s=buf.toString();
 if(/grk_[a-z0-9_-]{8,}|github_pat_|bearer\s|gh[pousr]_|GENRANK_API_KEY|\.weekly\.json/i.test(s))throw Error('Unexpected credential marker');
 if(file.endsWith('.html')){
  pages++;
  for(const ext of ['js','css'])if(!s.includes('app-v160.'+ext+'?rev='+rev+'"'))throw Error('Stale assets');
  if(!s.includes('GenRank API 주간판 · '+data.week+' 측정 주')||!s.includes('Content-Security-Policy')||!s.includes('data-refresh="off"'))throw Error('Invalid page');
 }
}
if(pages!==11)throw Error('Missing pages');
console.log('PASS weekly publication',pages,data.week);
