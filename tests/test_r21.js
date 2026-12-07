const {JSDOM}=require('/tmp/node_modules/jsdom');
const errors=[];
async function boot(url,throwLS){
  const dom=await JSDOM.fromURL(url,{runScripts:'dangerously',resources:'usable',pretendToBeVisual:true,
    beforeParse(window){
      window.HTMLDialogElement.prototype.showModal=function(){this.open=true};window.HTMLDialogElement.prototype.close=function(){this.open=false};window.scrollTo=()=>{};window.matchMedia=q=>({matches:false,media:q,addEventListener(){},removeEventListener(){}});window.speechSynthesis={speak(){},cancel(){},getVoices(){return[]}};window.SpeechSynthesisUtterance=class{};window.HTMLMediaElement.prototype.play=()=>Promise.resolve();
      if(throwLS)Object.defineProperty(window,'localStorage',{get(){throw new Error('blocked')}});
    }});
  const {window}=dom;const doc=window.document;
  window.addEventListener('error',e=>errors.push(e.message));
  await new Promise(r=>setTimeout(r,900));
  return {window,doc};
}
async function toHome(window,doc){
  doc.querySelector('.shp-stage')?.dispatchEvent(new window.MouseEvent('click',{bubbles:true}));
  await new Promise(r=>setTimeout(r,300));
  const sb=[...doc.querySelectorAll('#titleOverlay button')].find(b=>b.textContent.trim()==='スタート');
  if(sb)sb.dispatchEvent(new window.MouseEvent('click',{bubbles:true}));
  await new Promise(r=>setTimeout(r,600));
}
(async()=>{
  const url='http://127.0.0.1:18753/index.html';
  let {window,doc}=await boot(url,false);
  await toHome(window,doc);
  window.eval(`go('stable')`);
  await new Promise(r=>setTimeout(r,100));
  const veil={exists:!!doc.getElementById('loadVeil'),show:doc.getElementById('loadVeil')?.classList.contains('show'),text:doc.getElementById('loadVeil')?.textContent.includes('NOW LOADING')};
  console.log('[loading]',JSON.stringify(veil));
  const note=window.eval(`(()=>{const h=state.horses[0];h.location='stable';h.results.push({id:'x',name:'テスト',grade:'GIII',distance:1800,place:1,at:state.clock-1,apt:'芝',course:'東京'});state.tab='home';render();return {note:!!document.querySelector('.home-return-note'),txt:document.querySelector('.home-return-note')?.textContent.includes('レースを終えた馬が戻ってきました')||false}})()`);
  console.log('[home note]',JSON.stringify(note));
  const ctr=window.eval(`(()=>{const h=state.horses[0];h.centerJob={kind:'speed',left:1};h.location='center';applyCenter(h);const q=centerDoneQueue.length;const shown=showCenterReports();return {queued:q,shown,paramUp:document.querySelector('.param-up')?.textContent||'',stamp:document.querySelector('.done-stamp')?.textContent||'',timer:document.body.textContent.includes('00:00:00')}})()`);
  console.log('[center done]',JSON.stringify(ctr));
  window.eval(`centerReportNext()`);
  await new Promise(r=>setTimeout(r,150));
  // N-6 cap warning
  window.eval(`(()=>{const h=state.horses[0];h.debutDone=true;h.location='stable';h.week=40;h.entry=null;h.trainUsed=false;h.feedUsed=false;for(const k in h.stats)h.stats[k]=Math.min(h.cap,100);h.earnings=99999;state.selected=h.id;center('long');})()`);
  await new Promise(r=>setTimeout(r,300));
  const dlg=doc.querySelector('dialog.owner-question');
  console.log('[cap warning]',JSON.stringify({msg:dlg?.querySelector('p')?.textContent||''}));
  console.log('[normal-env errors]',errors.length?errors.slice(0,5):'none');
  window.close();
  errors.length=0;
  let b=await boot(url,true);
  await toHome(b.window,b.doc);
  console.log('[throwLS] home ok:',!!b.doc.querySelector('.catalog-home'),'errors:',errors.length?errors.slice(0,5):'none');
  b.window.close();
  process.exit(0);
})().catch(e=>{console.log('FATAL',e.message);process.exit(1)});
