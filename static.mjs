import {createHash} from 'node:crypto';
// Prepare a snapshot-only host, including project Pages mounted below the origin.
// node static.mjs https://example.org/DefectGuard/ <new-or-empty-directory>
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {resolve,dirname,join} from 'node:path';
import {mkdirSync,existsSync,readdirSync,readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const [site,target]=process.argv.slice(2);
const source=fileURLToPath(new URL('public/',import.meta.url));
const root=new URL(site);
assert.ok(root.protocol==='https:'&&!root.username&&!root.password&&!root.search&&!root.hash);
assert.ok(/^\/(?:[a-zA-Z0-9_-]+\/)*$/.test(root.pathname)&&!root.hostname.endsWith('.invalid'));
const folder=resolve(target),base=root.pathname;
assert.ok(!existsSync(folder)||!readdirSync(folder).length,'Use an empty destination');
execFileSync(process.execPath,[fileURLToPath(new URL('build.mjs',import.meta.url)),'--check',...(process.argv.includes('--weekly')?['--weekly']:[])]);
const edition=JSON.parse(readFileSync(new URL('edition.json',import.meta.url)));
const pages=['index.html',...edition.candidates.filter(c=>c.calculated_rank>=1&&c.calculated_rank<=10).map(c=>'tools/'+c.slug+'/index.html')];
assert.equal(new Set(pages).size,11);
const paths=pages.map(p=>new URL(p.replace(/index\.html$/,''),root).href);
function put(path,data){
 const p=join(folder,path);mkdirSync(dirname(p),{recursive:true});writeFileSync(p,data,{flag:'wx'});
}
// Only local styles, scripts and sample images. The export dialog uses blob:
// and the downloadable example uses data:. Neither requires HTTP connections.
const policy="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src data: blob:; object-src 'none'; base-uri 'none'; form-action 'none'";
const csp='<meta http-equiv="Content-Security-Policy" content="'+policy+'">';
const weekly=process.argv.includes('--weekly')?JSON.parse(readFileSync(new URL('.weekly.json',import.meta.url))):null;
const rewrite=bytes=>bytes.toString().replaceAll('https://defectguard.invalid/',root.href)
   .replaceAll('href="/tools/','href="'+base+'tools/').replaceAll('href="/app-','href="'+base+'app-')
   .replaceAll('src="/app-','src="'+base+'app-').replaceAll('href="/"','href="'+base+'"')
   .replace('<body data-mode="web"','<body data-mode="web" data-refresh="off"');
const assetTag=createHash('sha256').update(rewrite(readFileSync(join(source,'app-v200.js')))).update(rewrite(readFileSync(join(source,'app-v200.css')))).digest('hex').slice(0,16);
const notice=weekly?'GenRank API 주간판 · '+weekly.week+' 측정 주':'GenRank API 고정판 · '+edition.week+' · 자동 갱신 없음 · 링크의 현재 순위와 다를 수 있음';
for(const path of [...pages,'app-v200.css','app-v200.js',...Array.from({length:5},(_,i)=>'sample-'+i+'.png')]){
 const bytes=readFileSync(join(source,path));
 if(path.endsWith('.png')){put(path,bytes);continue}
 let html=rewrite(bytes);
 assert.ok(!html.includes('defectguard.invalid'));
 if(path.endsWith('.html')){
  html=html.replace('<meta charset="utf-8">','$&'+csp)
   .replace('API 저장본 · '+(weekly?.week||edition.week)+' 측정 주',notice);
  assert.ok(html.includes(csp)&&html.includes(notice),'Missing snapshot policy or date');
  assert.ok(html.includes('rel="canonical" href="'+paths[pages.indexOf(path)]+'"')&&html.includes('data-refresh="off"'));
  for(const [,url] of html.matchAll(/(?:href|src)="(\/[^"]*)"/g)){
   assert.ok(url.startsWith(base),url);
   const file=decodeURIComponent(url.slice(base.length))+(url.endsWith('/')?'index.html':'');
   assert.ok(existsSync(join(source,file)),url);
  }
  if(weekly)html=html.replace(/(app-v200\.(?:js|css))"/g,'$1?rev='+assetTag+'"');
 }
 put(path,html);
}
put('sitemap.xml','<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+paths.map(p=>'<url><loc>'+p+'</loc></url>').join('\n')+'\n</urlset>\n');
put('robots.txt','User-agent: *\nAllow: '+base+'\nSitemap: '+root.href+'sitemap.xml\n');
put('.nojekyll','');
console.log('Verified 11 canonical routes, 5 images, styles, scripts and sitemap',root.href);
