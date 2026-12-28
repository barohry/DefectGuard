const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),{pathToFileURL}=require('node:url');
(async()=>{
 const {makePlan,toCSV}=await import('./verify.mjs');
 const dir=fs.mkdtempSync(require('node:path').join(process.cwd(),'../download-'));
 const b=await chromium.launch({downloadsPath:dir,executablePath:process.env.CHROMIUM_EXECUTABLE||undefined});
 try{
 for(const width of [320,1440]){
  const p=await b.newPage({viewport:{width,height:920},acceptDownloads:true});
  const errors=[],requests=[];
  p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(!r.url().startsWith('file:')&&!r.url().startsWith('blob:'))requests.push(r.url())});
  p.setDefaultTimeout(4500);
  await p.goto(pathToFileURL(process.cwd()+'/DefectGuard_Picker_v210.html').href);
  await p.locator('.v-jump').press('Enter');
  assert.equal(await p.evaluate(()=>location.hash),'#dg-verify');
  assert.equal(await p.locator('#v-tool option').count(),10);
  const result=()=>p.locator('#v-result').innerText();
  const fit=async()=>assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
  await fit();
  await p.fill('#v-N','28');assert.ok(await p.isDisabled('#v-blank'));
  await p.fill('#v-N','46');assert.ok(await p.isEnabled('#v-blank'));
  const save=async id=>{
   await p.locator(id).press('Enter');
   const bytes=await p.locator('#download').evaluate(async a=>new Uint8Array(await (await fetch(a.href)).arrayBuffer()).reduce((s,x)=>s+String.fromCharCode(x),''));
   const data=Buffer.from(bytes,'latin1').toString('utf8');
   assert.equal(data.replace(/^\uFEFF/,'').replaceAll('\r',''),await p.inputValue('#payload'));
   if(process.env.TEST_NATIVE_DOWNLOAD==='1'){
    const [file]=await Promise.all([p.waitForEvent('download'),p.locator('#download').click()]);
    assert.equal(fs.readFileSync(await file.path(),'utf8'),data);
   }
   await p.click('#dismiss');return data;
  };
  assert.ok((await save('#v-blank')).includes('N0046,N,,'));
  await p.locator('#v-demo').press('Enter');
  assert.match(await result(),/원본부터 재점검/);assert.match(await result(),/13.21%/);
  await fit();
  const csv=toCSV(makePlan('2026-12-20','이전-도구')).replaceAll(',N,,',',N,0,0').replaceAll(',D,,',',D,1,1');
  const input=buffer=>p.setInputFiles('#v-file',{name:'case.csv',mimeType:'text/csv',buffer:Buffer.from(buffer)});
  await input(csv);
  await p.getByText('계획한 기준 충족',{exact:true}).waitFor();
  assert.match(await save('#v-save'),/이전-도구/);
  assert.ok(!(await p.evaluate(()=>JSON.stringify(localStorage))).includes('DG21'));
  await input(csv.replace('N0001','N0002'));await p.locator('#v-result').filter({hasText:'중복'}).waitFor();
  assert.ok(await p.isHidden('#v-save'));assert.doesNotMatch(await result(),/충족/);
  await input('x'.repeat(1048577));assert.match(await result(),/1 MiB/);
  await p.evaluate(()=>{
   const read=File.prototype.arrayBuffer;
   File.prototype.arrayBuffer=async function(){const data=await read.call(this);if(this.size>100)await new Promise(resolve=>setTimeout(resolve,300));return data};
  });
  await input(csv);await input('bad');await p.waitForTimeout(440);assert.match(await result(),/1행/);
  await input(csv);await p.click('#v-reset');await p.waitForTimeout(440);assert.equal(await result(),'');
  assert.ok(await p.isHidden('#v-save'));
  assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
  await p.close();
 }
 console.log('PASS 320/1440, keyboard, CSV bytes, example, offline upload, reset, superseded reads, no network');
 }finally{await b.close();if(!fs.readdirSync(dir).length)fs.rmdirSync(dir)}
})().catch(e=>{console.error(e.stack.slice(0,450));process.exitCode=1});
