// Run with Node.js 24. Add --browser for an optional real browser with Playwright installed.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {diagnosisHTML,dlHeader,dlStats,dlCompare,dlRole} from './diagnosis.mjs';
const read=n=>readFileSync(new URL(n,import.meta.url),'utf8');
const code=read('diagnosis.mjs'),css=read('diagnosis.css'),html=diagnosisHTML();
const example=JSON.parse(read('examples.json'))['1'];
const small=Buffer.from(example.input,'base64'),base=Buffer.from(example.background,'base64');
assert.deepEqual(dlHeader(small),{format:'PNG',w:120,h:120});
assert.deepEqual(dlHeader(base),{format:'PNG',w:480,h:480});
assert.equal(dlRole(dlHeader(small)),'small');
assert.equal(dlRole(dlHeader(base)),'original');
assert.equal(dlRole({format:'JPEG',w:120,h:120}),null);
assert.equal(dlRole({format:'PNG',w:480,h:479}),null);
assert.equal(dlRole({format:'JPEG',w:480,h:480}),'original');
const jpegHeader=Buffer.from('ffd8ffe000040000ffc200110801e001e003012100021100031100','hex');
assert.deepEqual(dlHeader(jpegHeader),{format:'JPEG',w:480,h:480});
const bad=[];
for(const mutate of [
 b=>b.fill(0,16,20),b=>b.writeUInt32BE(8193,16),b=>b.writeUInt32BE(3000,16)+b.writeUInt32BE(3000,20),
 b=>b.writeUInt32BE(0xffffffff,33),b=>b.write('acTL',37),b=>b.writeUInt8(16,24),b=>b.writeUInt8(0,1)
]){const b=Buffer.from(base);mutate(b);bad.push(b)}
bad.push(Buffer.from('<svg onload="alert(1)"></svg>'),base.subarray(0,120),Buffer.alloc(0),Buffer.alloc(16),jpegHeader.subarray(0,16));
for(const b of bad)assert.throws(()=>dlHeader(b));
const gray=a=>Uint8Array.from(a.flatMap(v=>[v,v,v,255]));
const x=dlStats(gray([0,0,255,255]),2,2),y=dlStats(gray([0,255,255,0]),2,2);
assert.equal(x.mean,127.5);assert.equal(x.sd,127.5);assert.equal(x.detail,127.5);
assert.equal(x.dark,.5);assert.equal(x.white,.5);assert.equal(x.low,0);assert.equal(x.high,255);
assert.equal(x.uniform,false);
for(const v of [0,128,255]){
 const flat=dlStats(gray(Array(14400).fill(v)),120,120);
 assert.equal(flat.uniform,true);assert.equal(dlRole({...flat,format:'PNG'}),null);
}
assert.equal(y.detail,255);assert.equal(y.color,false);
const z=dlStats(Uint8Array.from([255,0,0,255,0,255,0,255,0,0,255,255]),3,1);
assert.deepEqual([...z.pixels],[76,150,29]);assert.equal(z.color,true);
assert.throws(()=>dlStats(Uint8Array.from([0,0,0,200]),1,1));
assert.throws(()=>dlCompare(x,z));
assert.deepEqual(dlCompare(x,x),{rmse:0,mae:0,changed:0});
assert.deepEqual(dlCompare(x,y),{rmse:Math.sqrt(255**2/2),mae:127.5,changed:.5});
assert.doesNotMatch(code,/\b(?:fetch|sendBeacon|localStorage|sessionStorage|indexedDB|WebSocket|XMLHttpRequest|postMessage|FormData|toDataURL|toBlob|createObjectURL)\b|\.name\s*=\s*file|file\.name/);
assert.doesNotMatch(html,/<form\b|\b(?:action|src|href|formaction|name)=/);
assert.doesNotMatch(css,/\burl\s*\(|@import/);
assert.match(code,/apply\(\{input:role,codec,localOnly\}\)/);
assert.equal(Array.from(html.matchAll(/\bid="([^"]+)"/g)).length,new Set(Array.from(html.matchAll(/\bid="([^"]+)"/g),m=>m[1])).size);
console.log('PASS local SEM · PNG/JPEG size checks, '+bad.length+' rejected headers, RGB and grayscale metrics, same-size pair, no persistence/network APIs');
if(process.argv.includes('--browser')){
 const require=createRequire(import.meta.url);
 const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE||undefined});
 try{
  const p=await browser.newPage({viewport:{width:320,height:850}});
  p.setDefaultTimeout(4000);
  const requests=[],errors=[];
  p.on('request',r=>requests.push(r.url()));
  p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>r.abort());
  const setup='const cb=[];window.diagCalls=cb;window.privateMode=null;startDiagnosis({onPrivacyChange:v=>window.privateMode=v,apply:v=>cb.push(v),example:{input:"'+example.input+'"}})';
  await p.setContent('<!doctype html><html lang="ko"><meta charset="utf-8"><style>'+read('app.css')+'\n'+css+'</style><body>'+html+'<script>'+code.replace(/^export /gm,'')+'\n'+setup+'</script></body></html>');
  const el=id=>p.locator('#dg-local-'+id);
  const file=(bytes,mimeType='image/png')=>({name:'not-for-display.png',mimeType,buffer:bytes});
  const put=async(id,b)=>el(id).setInputFiles(file(b));
  const row=(id,term)=>p.waitForFunction(([id,term])=>document.querySelector('#dg-local-'+id).textContent.includes(term),[id,term]);
  await p.click('#dg-local summary');
  await el('demo').click();await row('results','120 × 120');
  assert.ok(await el('send').isDisabled());
  await el('confirm').check();await el('target').selectOption('JPEG-30');await el('send').click();
  assert.deepEqual(await p.evaluate(()=>window.diagCalls),[{input:'small',codec:'JPEG-30',localOnly:false}]);
  assert.equal(await p.evaluate(()=>window.privateMode),false);
  await put('pair',small);await el('alignment').waitFor();
  assert.equal(await p.evaluate(()=>window.privateMode),true);
  await el('drop').click();assert.equal(await p.evaluate(()=>window.privateMode),false);
  await put('file',base);await row('results','480 × 480');assert.ok(await el('send').isDisabled());
  await put('pair',base);await el('alignment').waitFor();
  assert.equal(await el('change').textContent(),'');await el('align').check();await row('change','RMSE 0.000');
  await el('align').uncheck();assert.equal(await el('change').textContent(),'');
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  await put('pair',small);await row('status','크기가 달라');assert.ok(await el('alignment').isHidden());
  assert.ok(await el('send').isDisabled());await el('confirm').check();await el('send').click();
  assert.deepEqual((await p.evaluate(()=>window.diagCalls))[1],{input:'original',codec:'PNG',localOnly:true});
  assert.equal(await p.evaluate(()=>window.privateMode),true);
  await el('demo').click();await row('results','120 × 120');
  assert.equal(await p.evaluate(()=>window.privateMode),false);
  await put('file',bad[0]);await el('data').waitFor({state:'hidden'});
  assert.ok(await el('send').isDisabled());assert.equal(await el('results').textContent(),'');
  const [jpeg,odd]=await p.evaluate(()=>{
   const c=document.createElement('canvas');c.width=c.height=480;const ctx=c.getContext('2d');ctx.fillStyle='gray';ctx.fillRect(0,0,480,480);
   const j=c.toDataURL('image/jpeg').split(',')[1];
   c.width=500;ctx.fillStyle='gray';ctx.fillRect(0,0,500,480);
   return [j,c.toDataURL('image/png').split(',')[1]];
  });
  await put('file',Buffer.from(jpeg,'base64'));await row('guidance','JPEG 압축 품질');
  await row('guidance','단색');assert.ok(await el('send').isDisabled());
  assert.equal(await p.evaluate(()=>window.privateMode),true);
  const [black,colour]=await p.evaluate(()=>{
   const c=document.createElement('canvas');c.width=c.height=120;
   const ctx=c.getContext('2d');ctx.fillStyle='black';ctx.fillRect(0,0,120,120);
   const black=c.toDataURL().split(',')[1];
   ctx.fillStyle='red';ctx.fillRect(0,0,60,120);
   return [black,c.toDataURL().split(',')[1]];
  });
  await put('file',Buffer.from(black,'base64'));await row('guidance','단색');
  assert.ok(await el('match').isHidden());assert.ok(await el('send').isDisabled());
  await put('file',Buffer.from(colour,'base64'));await row('guidance','색상이');
  assert.ok(await el('match').isVisible());await el('confirm').check();await el('send').click();
  assert.deepEqual((await p.evaluate(()=>window.diagCalls))[2],{input:'small',codec:'PNG',localOnly:true});
  await put('pair',Buffer.from(black,'base64'));await row('guidance','단색');
  assert.ok(await el('match').isHidden());assert.ok(await el('send').isDisabled());
  await put('file',Buffer.from(odd,'base64'));await row('results','500 × 480');
  assert.ok(await el('match').isHidden());assert.ok(await el('send').isDisabled());
  assert.ok(!await p.locator('body').textContent().then(t=>t.includes('not-for-display')));
  await p.evaluate(()=>{
   const decode=window.createImageBitmap;
   window.createImageBitmap=async(...args)=>{await new Promise(r=>setTimeout(r,140));return decode(...args)};
  });
  await put('file',base);await el('reset').click();await p.waitForTimeout(240);
  assert.ok(await el('data').isHidden());assert.ok(await el('pair').isDisabled());
  await put('file',base);await put('file',bad[1]);await p.waitForTimeout(250);
  assert.ok(await el('data').isHidden());assert.ok(await el('send').isDisabled());
  await el('demo').click();await row('results','120 × 120');
  await p.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
  assert.ok(await el('data').isHidden());assert.equal(await el('results').textContent(),'');
  assert.equal((await p.evaluate(()=>window.diagCalls)).length,3);
  assert.equal(await p.evaluate(()=>window.privateMode),false);
  assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
  console.log('PASS Chromium '+browser.version()+' · 320px · demo, PNG, JPEG, mismatches, apply guards, stale result races, reset, pagehide, 0 outbound requests');
 }finally{await browser.close()}
}
