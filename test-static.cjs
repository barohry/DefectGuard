// node test-static.cjs — offline release check. All project writes stay in a fresh temporary copy.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {execFileSync,spawnSync}=require('node:child_process');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const base='https://fixture.test/DefectGuard/';
const measurements=['validation.json','measurements.json','observations.json','examples.json'];
const edition=require('./edition.json');
const samples=Object.keys(require('./examples.json')).map(n=>'samples/'+n.padStart(3,'0')+'.png');
const routes=['',...edition.candidates.filter(c=>c.calculated_rank>=1&&c.calculated_rank<=10).map(c=>'tools/'+encodeURIComponent(c.slug)+'/')];
function build(dir){
 for(const file of ['build.mjs','static.mjs','engine.mjs','reliability.mjs','app.mjs','ranks.mjs','render.mjs','diagnosis.mjs','verify.mjs',
                    'app.css','diagnosis.css','edition.json','resize.pp3',...measurements,...samples]){
  const dst=path.join(dir,file);
  fs.mkdirSync(path.dirname(dst),{recursive:true});
  fs.copyFileSync(path.join(__dirname,file),dst,fs.constants.COPYFILE_EXCL);
 }
 const reject=(file,change,reason)=>{
  const local=path.join(dir,file),bytes=fs.readFileSync(local);
  try{
   fs.writeFileSync(local,change(bytes.toString('utf8')));
   const r=spawnSync(process.execPath,['build.mjs'],{cwd:dir,encoding:'utf8'});
   assert.equal(r.status,1);
   assert.ok(r.stderr.includes(file+' '+reason),file+' must reject '+reason);
   assert.ok(!r.stderr.includes('unpublished-fixture'));
   assert.ok(!fs.existsSync(path.join(dir,'public')));
  }finally{fs.writeFileSync(local,bytes)}
 };
 for(const file of [...measurements,'edition.json','resize.pp3'])reject(file,s=>s+' ','SHA-256 mismatch');
 const alter=fn=>s=>{const e=JSON.parse(s);fn(e);return JSON.stringify(e)};
 for(const select of [e=>e,e=>e.score_check,e=>e.stats,e=>e.candidates[0]]){
  reject('edition.json',alter(e=>{select(e).extra='unpublished-fixture'}),'unexpected fields');
 }
 reject('edition.json',alter(e=>{e.candidates[0].name=['Bearer','unpublished-fixture'].join(' ')}),'secret pattern');
 const run=(...args)=>execFileSync(process.execPath,args,{cwd:dir});
 run('build.mjs');
 assert.ok(fs.existsSync(path.join(dir,'DefectGuard_Picker_v220.html')));
 run('static.mjs',base,'docs');
 const docs=path.join(dir,'docs');
 const bundle=fs.readFileSync(path.join(docs,'app-v220.js'),'utf8');
 assert.ok(!/(?:grk_[a-z0-9_-]{8,}|bearer\s+\S+|(?:gh[pousr]_|github_pat_|sk-)[a-z0-9_-]{12,}|-----BEGIN [A-Z ]*PRIVATE KEY-----)/i.test(bundle),'Possible credential in public script');
 assert.ok(bundle.includes(JSON.stringify(edition).replaceAll('<','\\u003c')),'Published edition differs from checked input');
 assert.equal(new Set(routes).size,11);
 const xml=fs.readFileSync(path.join(docs,'sitemap.xml'),'utf8');
 for(const route of routes){
  const s=fs.readFileSync(path.join(docs,decodeURIComponent(route),'index.html'),'utf8');
  assert.ok(s.includes('rel="canonical" href="'+base+route+'"'));
  assert.ok(s.includes('property="og:url" content="'+base+route+'"'));
  assert.ok(xml.includes('<loc>'+base+route+'</loc>'));
  assert.ok(s.includes('data-refresh="off"')&&s.includes('GenRank API 고정판 · '+edition.week+' · 자동 갱신 없음'));
  assert.ok(s.includes('DefectGuard 2.2.0')&&!s.includes('defectguard.invalid'));
  assert.ok(s.includes('http-equiv="Content-Security-Policy"')&&s.includes("script-src 'self'")&&s.includes('connect-src data: blob:'));
  for(const ext of ['css','js'])assert.ok(s.includes('/DefectGuard/app-v220.'+ext));
 }
 return docs;
}
async function inspect(browser,docs,width){
 const ctx=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'});
 const errors=[];
 // Every HTTP(S) request is served by the local fixture or rejected.
 await ctx.route('**/*',async route=>{
  const url=route.request().url();
  if(url.startsWith(base)){
   const rel=decodeURIComponent(url.slice(base.length))+(url.endsWith('/')?'index.html':'');
   const file=path.resolve(docs,rel);
   if(file.startsWith(docs+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile())return route.fulfill({path:file});
  }
  errors.push('unexpected request '+url.split('?')[0]);
  return route.abort();
 });
 const p=await ctx.newPage();
 p.setDefaultTimeout(5000);
 p.on('pageerror',e=>errors.push(e.message));
 p.on('console',m=>{if(m.type()==='error'||m.text().includes('Content Security Policy'))errors.push(m.text().slice(0,180))});
 const check=async()=>{
  assert.deepEqual(errors,[]);
  assert.equal(await p.locator('#status').textContent(),'GenRank API 고정판 · '+edition.week+' · 자동 갱신 없음 · 링크의 현재 순위와 다를 수 있음');
  assert.ok(await p.locator('#reload').isHidden());
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
  assert.ok(await p.evaluate(()=>[...document.links].filter(a=>a.origin===location.origin&&a.protocol==='https:').every(a=>a.pathname.startsWith('/DefectGuard/'))));
 };
 const verdict=async regex=>assert.match(await p.locator('.verdict h2').innerText(),regex);
 const choose=async(k,v)=>p.locator('[data-k="'+k+'"][data-v="'+v+'"]').first().click();
 await p.goto(base);await check();await verdict(/RawTherapee/);
 await p.locator('.profile').click();
 const bytes=await p.locator('#download').evaluate(async a=>Array.from(new Uint8Array(await (await fetch(a.href)).arrayBuffer())));
 assert.deepEqual(Buffer.from(bytes),fs.readFileSync(path.join(__dirname,'resize.pp3')));
 await p.click('#dismiss');
 await p.selectOption('#sample','114');
 assert.ok(await p.locator('#pair canvas').first().evaluate(el=>el.getContext('2d').getImageData(0,0,480,480).data.some(Boolean)));
 assert.equal(await p.locator('.trial').evaluate(async a=>(await (await fetch(a.href)).blob()).type),'image/png');
 for(const [k,v] of [[3,/Canva/],[5,/Darktable/],[10,/RawTherapee/]]){
  await choose('scope',k);await verdict(v);await check();
 }
 await choose('codec','JPEG-30');await verdict(/보류/);
 await p.locator('.verdict button.cta').click();
 await p.click('#dg-local > summary');await p.click('#dg-local-demo');
 await p.locator('#dg-local-confirm').waitFor({state:'visible'});
 await p.click('#dg-local-reset');await p.click('#dg-local > summary');
 await p.locator('.who a[href*="canva/"]').first().click();
 await p.waitForURL(base+'tools/'+encodeURIComponent('캔바-canva')+'/');
 await check();assert.equal(await p.inputValue('#focus'),'캔바-canva');
 await p.locator('footer a[href="/DefectGuard/"]').click();
 await p.waitForURL(base);await p.reload();await check();
 await ctx.close();
}
async function main(){
 const tmp=fs.realpathSync(os.tmpdir()),dir=fs.mkdtempSync(path.join(tmp,'dg-static-'));
 try{
  const docs=build(dir);
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE||undefined});
  try{for(const width of [390,1440])await inspect(browser,docs,width)}
  finally{await browser.close()}
  console.log('Passed 11 rejected mutations, 11 canonical pages, Chromium 390/1440 under /DefectGuard/, static CSP, exports, no API calls');
 }finally{
  const actual=fs.realpathSync(dir);
  assert.ok(actual===dir&&path.dirname(actual)===tmp&&path.basename(actual).startsWith('dg-static-'));
  fs.rmSync(actual,{recursive:true,force:true});
 }
}
main().catch(e=>{console.error(e);process.exitCode=1});
