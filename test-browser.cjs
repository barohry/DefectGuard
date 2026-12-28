// Optional local QA, no calls to the public internet. npm install -D playwright
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const read=(n)=>fs.readFileSync(path.join(__dirname,n),'utf8');
const base=pathToFileURL(path.join(__dirname,'DefectGuard_Picker_v210.html')).href;
async function test(b){
 const errors=[];
 const page=async w=>{const p=await b.newPage({acceptDownloads:true,viewport:{width:w,height:864}});p.on('pageerror',err=>errors.push(err.message));p.setDefaultTimeout(4000);return p};
 for(const width of [320,390,768,1024,1440]){
  const p=await page(width),found=()=>p.locator('.verdict h2').innerText();
  const click=async(k,v)=>p.locator('[data-k="'+k+'"][data-v="'+v+'"]').first().click();
  const check=async()=>assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
  let net=0;p.on('request',r=>{if(/^https?:/.test(r.url()))net++});
  await p.goto(base);await check();
  assert.match(await found(),/RawTherapee/);
  assert.match(await p.locator('.finding').innerText(),/2.08%p/);
  await p.click('#dg-local > summary');await p.click('#dg-local-demo');
  await p.locator('#dg-local-confirm').waitFor({state:'visible'});await check();
  assert.ok(await p.isDisabled('#dg-local-send'));await p.check('#dg-local-confirm');
  await p.selectOption('#dg-local-target','JPEG-30');await p.click('#dg-local-send');
  assert.match(await found(),/보류/);await p.selectOption('#dg-local-target','PNG');
  await p.click('#dg-local-send');assert.match(await found(),/RawTherapee/);
  await p.click('#dg-local-reset');await p.click('#dg-local > summary');
  if(width===390||width===1440){
   await p.click('#dg-local > summary');
   const input=Buffer.from(JSON.parse(read('examples.json'))['1'].input,'base64');
   await p.setInputFiles('#dg-local-file',{name:'private-file.png',mimeType:'image/png',buffer:input});
   await p.locator('#dg-local-confirm').waitFor({state:'visible'});
   await p.check('#dg-local-confirm');await p.click('#dg-local-send');
   await click('scope',3);assert.match(await found(),/도구 없음/);
   await p.click('#home');await click('scope',3);assert.match(await found(),/도구 없음/);
   assert.equal(await p.locator('[data-tool="캔바-canva"]').isDisabled(),true);
   assert.equal(await p.locator('[data-tool="photopea-2"]').isDisabled(),true);
   await p.click('#dg-local-reset');assert.match(await found(),/Canva/);
   await p.click('#dg-local > summary');await p.click('#home');
  }
  const pixels=()=>p.locator('#pair canvas').first().evaluate(el=>el.getContext('2d').getImageData(0,0,480,480).data.some(v=>v));
  assert.ok(await pixels());await p.locator('[data-act=mask]').click();assert.ok(!await pixels());
  await p.selectOption('#sample','114');await p.locator('[data-act=mask]').click();assert.ok(await pixels());
  await click('scope',3);assert.match(await found(),/Canva/);assert.match(await p.locator('.finding').innerText(),/같은 6장/);
  await click('scope',5);assert.match(await found(),/Darktable/);assert.match(await p.locator('#spoken').textContent(),/^추천 보류.*Darktable/);
  await click('scope',10);await click('goal','rmse');assert.match(await found(),/Photopea/);
  await click('goal','boundary_mae');assert.match(await found(),/RawTherapee/);
  await click('goal','recall');await click('input','original');assert.match(await found(),/원본 크기 유지/);
  await click('codec','JPEG-30');assert.match(await found(),/보류/);assert.match(await p.locator('.finding').innerText(),/19장/);
  await click('input','small');await check();assert.match(await p.locator('.finding').innerText(),/17~22장/);
  await p.locator('.verdict button.cta').click();
  await p.selectOption('#focus','캔바-canva');assert.match(await p.locator('.inspect').innerText(),/집계 기준 통과/);
  await p.locator('#toolbox > summary').click();
  for(const k of ['rawtherapee-2','darktable-2','photopea-2','캔바-canva'])await p.locator('[data-tool="'+k+'"]').uncheck();
  assert.match(await found(),/도구 없음/);
  await p.locator('[data-act=reset]').click();await check();
  if(width===390||width===1440){
   await p.locator('.profile').click();
   const profile=await p.locator('#download').evaluate(async e=>[e.download,Array.from(new Uint8Array(await (await fetch(e.href)).arrayBuffer()))]);
   assert.equal(profile[0],'resize.pp3');
   assert.ok(Buffer.from(profile[1]).equals(fs.readFileSync(path.join(__dirname,'resize.pp3'))));
   await p.click('#dismiss');
   await click('scope',3);await p.locator('[data-act=save]').click();await click('scope',10);
   await p.locator('#saved').click();assert.match(await found(),/Canva/);
   for(const [sel,type] of [['.verdict [data-act=txt]','txt'],['[data-act=csv]','csv'],['.trial','png']]){
    if(type!=='png'){
     await p.locator(sel).click();
     assert.ok(await p.locator('#output').isVisible());
     const v=await p.inputValue('#payload');
     assert.ok(type==='txt'?v.includes('Canva'):v.trim().split('\n').length===126);
     await p.click('#selectall');
     assert.equal(await p.locator('#payload').evaluate(e=>e.selectionEnd-e.selectionStart),v.length);
    }
    const target=type==='png'?sel:'#download';
    const info=await p.locator(target).evaluate(async a=>{
     const blob=await(await fetch(a.href)).arrayBuffer();
     return {name:a.download,data:Array.from(new Uint8Array(blob))};
    });
    const bytes=Buffer.from(info.data);assert.ok(info.name.endsWith(type));
    if(process.env.TEST_NATIVE_DOWNLOAD==='1'){
     const [file]=await Promise.all([p.waitForEvent('download'),p.locator(target).click()]);
     assert.ok(fs.readFileSync(await file.path()).equals(bytes));
    }
    if(type!=='png')await p.click('#dismiss');
    if(type==='csv'){assert.equal(bytes.toString().trim().split('\n').length,126);assert.match(bytes.toString(),/genrank_week,source_url/);assert.match(bytes.toString(),/HOLD/)}
    if(type==='txt'){assert.match(bytes.toString(),/Canva/);assert.match(bytes.toString().replace(/^\uFEFF/,''),/^추천 보류/)}
    if(type==='png')assert.equal(bytes.readUInt32BE(16),120);
   }
  }
  assert.equal(net,0);await p.close();
 }
 const p=await page(390),now=Date.parse('2026-12-28T11:00:00Z');
 await p.clock.setFixedTime(now);
 const fixed=JSON.parse(read('edition.json'));
 const valid={...fixed,schema:'DG-100',methodology_version:'7.3',status:'live',upstream_stale_at:[],age_seconds:0,
  source_url:'https://www.genrank.com/ko-kr/q/free-photo-editing-programs-ko',fetched_at:now,
  stats:{...fixed.stats,history_aggregate_points:0,ignored_points:0},score_check:{...fixed.score_check,weeks:4,model_cells:60,points:240}};
 let mode='success',hits=0;
 await p.route('**/*',async route=>{
   const u=new URL(route.request().url());assert.equal(u.origin,'https://defectguard.invalid');
   if(u.pathname==='/api/genrank'){
    hits++;if(mode==='fail')return route.fulfill({status:502,json:{}});
    if(mode==='empty')return route.fulfill({json:{status:'cached',candidates:[]}});
    if(mode==='stale')return route.fulfill({json:{...valid,status:'stale'}});
    return route.fulfill({json:valid});
   }
   const f=decodeURIComponent(u.pathname)+(u.pathname.endsWith('/')?'index.html':'');
   assert(!f.includes('..'));return route.fulfill({path:path.join(__dirname,'public',f)});
 });
 await p.goto('https://defectguard.invalid/');
 await p.waitForFunction(()=>document.getElementById('status').textContent.includes('API 갱신'));
 assert.equal(hits,1);
 await p.locator('.who a[href*="canva/"]').click();await p.waitForFunction(()=>document.getElementById('status').textContent.includes('API 갱신'));
 assert.match(await p.locator('h1').textContent(),/Canva/);assert.match(await p.locator('.inspect').textContent(),/집계 기준 통과/);
 for(mode of ['fail','empty','stale']){
   await p.locator('#reload').click();await p.waitForFunction(()=>!document.getElementById('reload').disabled);
   assert.match(await p.locator('#status').textContent(),/저장본 사용/);assert.match(await p.locator('.verdict h2').textContent(),/RawTherapee/);
 }
 assert.equal(hits,5);await p.close();assert.deepEqual(errors,[]);
 console.log('PASS Chromium '+b.version()+' · 320,390,768,1024,1440 · offline controls, masks, storage, 8 export payloads incl. byte-identical resize.pp3, simulated same-origin API and empty/stale/502 fallback, zero page errors');
}
(async()=>{
 const browser=await chromium.launch({headless:true,downloadsPath:process.env.TEST_DOWNLOADS||undefined,executablePath:process.env.CHROMIUM_EXECUTABLE||undefined});
 try{await test(browser)}finally{await browser.close()}
})().catch(e=>{console.error(e.stack.slice(0,670));process.exitCode=1});
