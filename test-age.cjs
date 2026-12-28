// Run in a staging directory after a weekly build, using only local files.
const fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
(async()=>{
 const d=JSON.parse(fs.readFileSync('.weekly.json'));
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||undefined});
 try{
 for(const hours of [25,192]){
  const page=await b.newPage({viewport:{width:390,height:845}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.clock.setFixedTime(new Date(d.fetched_at+hours*3600000));
  const base='https://fixture.test/DefectGuard/';
  await page.route('**/*',route=>{
   const u=new URL(route.request().url());
   if(!u.href.startsWith(base))return route.abort();
   return route.fulfill({path:'_site/'+(u.pathname.slice('/DefectGuard/'.length)||'index.html')});
  });
  await page.goto(base);
  const status=await page.locator('#status').innerText();
  assert.ok(status.includes(d.week));
  assert.equal(status.includes('이전 주 자료'),hours===192);
  await page.locator('[data-k="scope"][data-v="3"]').first().click();
  assert.ok((await page.locator('.audit').innerText()).includes('/3개'));
  assert.deepEqual(errors,[]);
  console.log('PASS +'+hours+'h',status);
  await page.close();
 }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
