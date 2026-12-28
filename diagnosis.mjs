// Only the privacy lock and two user-confirmed workflow options can leave this module.
export function diagnosisHTML(){
 return `<details id="dg-local"><summary>내 SEM 파일 점검 <span>이 브라우저에서만 계산</span></summary>
 <div class="dl-body">
  <div class="dl-head"><p>크기와 밝기 분포를 먼저 확인하세요. 파일과 계산값은 전송하거나 저장하지 않습니다. 결함 검출이나 장비 판정은 수행하지 않습니다.</p>
   <div><button id="dg-local-demo" type="button" hidden>공개 예제 001</button><button id="dg-local-reset" type="button">점검 비우기</button></div>
  </div>
  <div class="dl-picks">
   <label>① 기준 이미지<input id="dg-local-file" type="file" accept="image/png,image/jpeg"></label>
   <label>② 처리 후 사본 <span>선택 · 같은 크기</span><input id="dg-local-pair" type="file" accept="image/png,image/jpeg" disabled></label>
  </div>
  <p class="dl-note">8비트 PNG 또는 JPEG · 파일당 20 MiB, 800만 픽셀 이하. 이름과 촬영 정보는 표시하지 않습니다.</p>
  <p id="dg-local-private" hidden>개인 파일을 선택해 외부 서비스 추천을 잠갔습니다. 공개 예제로 바꾸거나 점검을 비우면 잠금이 해제됩니다.</p>
  <p id="dg-local-status" role="status"></p>
  <div id="dg-local-data" hidden>
   <div class="dl-analysis">
    <div id="dg-local-results"></div>
    <div>
     <p id="dg-local-guidance"></p>
     <div id="dg-local-match" hidden>
      <label><input type="checkbox" id="dg-local-confirm"><span id="dg-local-role"></span></label>
      <label>희망 출력 방식 <select id="dg-local-target"><option value="PNG">PNG 유지</option><option value="JPEG-30">JPEG 품질 30 재압축 실험</option></select></label>
      <button type="button" id="dg-local-send" disabled>조건으로 추천 보기 ↓</button>
      <p class="dl-note">파일 조건과 희망 출력 방식만 적용합니다. 아래 검출 수치는 공개 125장의 실험 결과입니다.</p>
     </div>
    </div>
   </div>
   <div id="dg-local-alignment" hidden>
    <label><input type="checkbox" id="dg-local-align">두 파일의 시야, 배율, 방향과 좌표가 일치합니다.</label>
    <p id="dg-local-change" aria-live="polite"></p>
    <button type="button" id="dg-local-drop">사본만 지우기</button>
   </div>
   <p class="dl-note">브라우저가 표시한 영상 전체에서 회색 밝기 0~255를 계산합니다. 끝값 비율은 밝기 0·255인 픽셀 비율입니다. 이웃 차이는 가로·세로 한 픽셀 간 평균 절댓값으로 잡음에도 증가합니다. 끝값이나 이웃 차이만으로 손실·복원을 판단할 수 없습니다. 눈금과 글씨도 수치에 영향을 줍니다.</p>
  </div>
 </div></details>`;
}
function dlCheck(ok,message='파일 구조를 읽을 수 없습니다. 다시 내보낸 PNG 또는 JPEG로 확인하세요.'){
 if(!ok){const e=new Error(message);e.name='LocalImageError';throw e}
}
const dlLimit=20*1024*1024;
function dlSize(format,w,h){
 dlCheck(w>0&&h>0&&w<=8192&&h<=8192&&w*h<=8000000,'가로·세로 각각 8,192픽셀, 총 800만 픽셀 이하만 점검할 수 있습니다.');
 return {format,w,h};
}
export function dlHeader(bytes){
 dlCheck(bytes instanceof Uint8Array&&bytes.length>=16&&bytes.length<=dlLimit);
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),n=bytes.length;
 if(v.getUint32(0)===0x89504e47&&v.getUint32(4)===0x0d0a1a0a){
   dlCheck(n>=45&&v.getUint32(8)===13&&v.getUint32(12)===0x49484452);
   dlCheck(bytes[24]===8&&[0,2,3,4,6].includes(bytes[25]),'8비트 PNG만 지원합니다. 고비트 원본은 보존하고 별도 사본으로 확인하세요.');
   const meta=dlSize('PNG',v.getUint32(16),v.getUint32(20));
   let found=false;
   for(let p=8;p+12<=n;){
     const size=v.getUint32(p),kind=v.getUint32(p+4);
     dlCheck(p+12+size<=n);
     dlCheck(kind!==0x6163544c,'움직이는 PNG는 점검할 수 없습니다.');
     if(kind===0x49444154)found=true;
     if(kind===0x49454e44){dlCheck(found&&size===0&&p+12===n);return meta}
     p+=size+12;
   }
   dlCheck(false);
 }
 if(v.getUint16(0)===0xffd8){
   let p=2;
   while(p+4<=n){
     dlCheck(bytes[p]===255);
     while(bytes[p]===255)p++;
     dlCheck(p+2<n);
     const k=bytes[p++],length=v.getUint16(p);
     dlCheck(length>=2&&p+length<=n&&k!==0xda&&k!==0xd9);
     if(k===0xc0||k===0xc1||k===0xc2){
       dlCheck(length>=8&&bytes[p+2]===8&&[1,3].includes(bytes[p+7]),'8비트 회색조 또는 3채널 JPEG만 지원합니다.');
       return dlSize('JPEG',v.getUint16(p+5),v.getUint16(p+3));
     }
     p+=length;
   }
   dlCheck(false);
 }
 dlCheck(false,'PNG 또는 JPEG만 지원합니다. TIFF 등은 원본을 보존하고 8비트 사본으로 확인하세요.');
}
export function dlStats(rgba,w,h){
 dlSize('',w,h);
 const n=w*h;dlCheck(rgba.length===n*4);
 const pixels=new Uint8Array(n),hist=new Uint32Array(256);
 let sum=0,squares=0,detail=0,color=false,uniform=true;
 for(let i=0,p=0;i<n;i++,p+=4){
  if(rgba[p+3]!==255)dlCheck(false,'투명 픽셀이 있는 영상은 비교하지 않습니다. 불투명 사본을 선택하세요.');
  const r=rgba[p],g=rgba[p+1],b=rgba[p+2];
  if(r!==g||r!==b)color=true;
  const y=Math.floor((299*r+587*g+114*b+500)/1000);
  pixels[i]=y;hist[y]++;sum+=y;squares+=y*y;
  if(i&&y!==pixels[0])uniform=false;
  if(i%w!==0)detail+=Math.abs(y-pixels[i-1]);
  if(i>=w)detail+=Math.abs(y-pixels[i-w]);
 }
 const mean=sum/n;
 let count=0,low,high;
 for(let i=0;i<256;i++){
  count+=hist[i];
  if(low===undefined&&count>=.05*n)low=i;
  if(count>=.95*n){high=i;break}
 }
 return {w,h,pixels,color,uniform,mean,sd:Math.sqrt(Math.max(0,squares/n-mean*mean)),low,high,
   dark:hist[0]/n,white:hist[255]/n,detail:detail/Math.max(1,2*n-w-h)};
}
export function dlCompare(a,b){
 dlCheck(a.w===b.w&&a.h===b.h,'크기가 달라 픽셀을 비교하지 않았습니다.');
 let sq=0,ma=0,changed=0;
 for(let i=0;i<a.pixels.length;i++){
  const d=Math.abs(a.pixels[i]-b.pixels[i]);
  if(d)changed++;sq+=d*d;ma+=d;
 }
 const n=a.pixels.length;return {rmse:Math.sqrt(sq/n),mae:ma/n,changed:changed/n};
}
export function dlRole({w,h,format,uniform}){
 if(uniform)return null;
 if(w===480&&h===480)return 'original';
 if(w===120&&h===120&&format==='PNG')return 'small';
 return null;
}
async function dlRead(file){
 dlCheck(file&&file.size>0&&file.size<=dlLimit,'비어 있지 않은 20 MiB 이하 파일을 선택하세요.');
 const bytes=new Uint8Array(await file.arrayBuffer()),meta=dlHeader(bytes);
 dlCheck(typeof createImageBitmap==='function','이 브라우저에서는 이미지 디코딩을 지원하지 않습니다.');
 // Give the decoder only a signature-checked raster. No file names, paths or embedded URLs.
 const raster=new Blob([bytes],{type:meta.format==='PNG'?'image/png':'image/jpeg'});
 const bitmap=await createImageBitmap(raster);
 const scratch=document.createElement('canvas');
 try{
  const w=bitmap.width,h=bitmap.height;
  dlCheck(w===meta.w&&h===meta.h||h===meta.w&&w===meta.h);
  dlSize(meta.format,w,h);
  scratch.width=w;scratch.height=h;
  const ctx=scratch.getContext('2d',{willReadFrequently:true});
  dlCheck(ctx,'이 브라우저에서 이미지를 읽지 못했습니다.');
  ctx.drawImage(bitmap,0,0);
  return {format:meta.format,bytes:file.size,...dlStats(ctx.getImageData(0,0,w,h).data,w,h)};
 }finally{bitmap.close();scratch.width=0;scratch.height=0}
}
function dlRows(a,b){
 const fmt=v=>v.toFixed(2);
 const percent=v=>(100*v).toFixed(2)+'%';
 const rows=[
  ['포맷',v=>v.format+' · '+(v.color?'컬러':'회색')],
  ['크기',v=>v.w+' × '+v.h],
  ['용량',v=>(v.bytes/1024).toFixed(1)+' KiB'],
  ['평균 밝기',v=>fmt(v.mean)],
  ['대비 · 표준편차',v=>fmt(v.sd)],
  ['밝기 5~95백분위',v=>v.low+' ~ '+v.high],
  ['검은 끝값',v=>percent(v.dark)],
  ['흰 끝값',v=>percent(v.white)],
  ['이웃 차이',v=>v.w*v.h===1?'계산 불가':fmt(v.detail)]];
 return '<table><thead><tr><th>점검 항목</th><th>기준</th>'+(b?'<th>사본</th>':'')+'</tr></thead><tbody>'+
   rows.map(([name,fn])=>'<tr><th scope="row">'+name+'</th><td>'+fn(a)+'</td>'+(b?'<td>'+fn(b)+'</td>':'')+'</tr>').join('')+'</tbody></table>';
}
export function startDiagnosis({apply,example,onPrivacyChange}={}){
 const get=n=>document.getElementById('dg-local-'+n);
 const host=document.getElementById('dg-local');if(!host)return;
 let first=null,second=null,revision=0,role=null;
 let privateBase=false,localOnly=false;
 function setPrivacy(active){
  localOnly=active;
  get('private').hidden=!active;
  onPrivacyChange?.(active);
 }
 const message=s=>{get('status').textContent=s};
 const action=()=>{get('send').disabled=!(first&&role&&get('confirm').checked&&typeof apply==='function')};
 function clear(all=true){
   revision++;
   second=null;
   if(all)first=null;
   role=null;
   for(const k of ['confirm','align'])get(k).checked=false;
   get('file').value='';get('pair').value='';
   get('pair').disabled=!first;get('send').disabled=true;get('target').value='PNG';
   for(const k of ['data','alignment','match'])get(k).hidden=true;
   for(const k of ['results','change','guidance','role','status'])get(k).textContent='';
 }
 function show(){
   if(!first)return;
   role=second?.uniform?null:dlRole(first);
   get('results').innerHTML=dlRows(first,second);
   get('data').hidden=false;get('pair').disabled=false;get('alignment').hidden=!second;
   get('match').hidden=!role;
   let advice=[];
   if(first.format==='JPEG')advice.push('JPEG 압축 품질과 처리 이력은 확인할 수 없습니다.');
   if(first.low===first.high&&!first.uniform)advice.push('밝기 5~95백분위가 같은 값입니다. 원본의 대비와 저장 설정을 점검하세요.');
   if(first.color)advice.push('색상이 있어 회색 밝기로 환산했습니다.');
   if(first.uniform||second?.uniform)advice.push((first.uniform?'기준 영상':'처리 후 사본')+'의 회색 밝기가 한 값으로만 나타납니다. 단색 영상은 추천 조건에 적용할 수 없습니다.');
   else if(role==='small')advice.push('실험 입력과 크기·형식이 같습니다. 실제 촬영인지 축소본인지는 확인이 필요합니다.');
   else if(role==='original')advice.push('기준 영상과 크기가 같습니다. 처리 전 원본이면 크기를 유지하세요.');
   else advice.push('실험 조건은 120×120 PNG 축소본 또는 480×480 원본입니다. 현재 기준 파일로 추천 조건을 변경하지 않습니다.');
   get('guidance').textContent=advice.join(' ');
   get('role').textContent=role==='small'?'480×480에서 줄인 120×120 PNG 사본입니다.':'처리 전 480×480 기준 원본입니다.';
   action();
 }
 async function load(file,asPair=false,demo=false){
  if(asPair&&!first)return;
  clear(!asPair);
  if(!asPair)privateBase=!!file&&!demo;
  setPrivacy(privateBase||(asPair&&!!file));
  const ticket=revision;
  if(!file){show();return}
  get('pair').disabled=true;message('브라우저에서 픽셀을 읽고 있습니다.');
  try{
    const result=await dlRead(file);
    if(ticket!==revision)return;
    if(asPair){
      dlCheck(first.w===result.w&&first.h===result.h,'크기가 달라 사본을 제외했습니다. 자동으로 크기를 맞추지 않습니다.');
      second=result;
    }else first=result;
    show();
    message(demo?'공개 예제 001 · Carinthia-S 축소본':asPair?'두 파일을 읽었습니다. 좌표 일치를 확인한 후 차이를 계산합니다.':'기준 이미지 점검을 마쳤습니다.');
  }catch(e){
    if(ticket!==revision)return;
    clear(!asPair);show();
    if(!asPair)privateBase=false;
    setPrivacy(privateBase);
    message(e.name==='LocalImageError'?e.message:'이미지를 해석하지 못했습니다. 8비트 PNG 또는 JPEG를 다시 선택하세요.');
  }
 }
 get('file').onchange=e=>load(e.target.files?.[0]);
 get('pair').onchange=e=>load(e.target.files?.[0],true);
 get('confirm').onchange=action;
 get('align').onchange=()=>{
  get('change').textContent='';
  if(first&&second&&get('align').checked){
   const d=dlCompare(first,second);
   get('change').textContent='밝기 차이 · 평균 절대 오차 '+d.mae.toFixed(3)+' / RMSE '+d.rmse.toFixed(3)+' / 달라진 픽셀 '+(100*d.changed).toFixed(2)+'%. 전체 영역 기준이며 결함 변화는 알 수 없습니다.';
  }
 };
 get('drop').onclick=()=>{clear(false);setPrivacy(privateBase);show();message('사본을 비웠습니다.')};
 const reset=()=>{clear();privateBase=false;setPrivacy(false)};
 get('reset').onclick=()=>{reset();message('점검 결과와 파일 선택을 비웠습니다.')};
 get('send').onclick=()=>{
  const codec=get('target').value;
  if(!first||!role||!get('confirm').checked||!['PNG','JPEG-30'].includes(codec)||typeof apply!=='function')return;
  apply({input:role,codec,localOnly});
  message('선택기에 파일 조건과 희망 출력 방식을 적용했습니다.');
  document.getElementById('choose')?.scrollIntoView();
 };
 if(typeof example?.input==='string'){
  get('demo').hidden=false;
  get('demo').onclick=()=>{
   const blob=new Blob([Uint8Array.from(atob(example.input),c=>c.charCodeAt(0))],{type:'image/png'});
   load(blob,false,true);
  };
 }
 clear();
 window.addEventListener('pagehide',reset);
}
