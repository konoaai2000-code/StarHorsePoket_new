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
  const setup=window.eval(`(()=>{const h=state.horses[0];h.debutDone=true;h.location='stable';h.entry=null;h.week=40;h.fatigue=0;state.selected=h.id;state.medals=99999;
    const r=races.find(x=>x.id==='rookie');const at=nextDate(r);prepareEntry('rookie',at);
    return {view:document.getElementById('menuDialog').dataset.view,hasRegisterBtn:[...document.querySelectorAll('#menuContent button')].some(b=>b.textContent.trim()==='登録する'),inlineRiderPicker:!!document.querySelector('.rider-picker')};})()`);
  console.log('[detail step]',JSON.stringify(setup));
  window.eval(`confirmEntry('rookie',nextDate(races.find(x=>x.id==='rookie')))`);
  await new Promise(r=>setTimeout(r,200));
  const step={view:doc.getElementById('menuDialog').dataset.view,rows:doc.querySelectorAll('.rider-step-row').length,tabs:[...doc.querySelectorAll('.rider-step-tabs button')].map(b=>b.textContent)};
  console.log('[rider step]',JSON.stringify(step));
  window.eval(`requestRider(0)`);
  await new Promise(r=>setTimeout(r,300));
  const dlg=doc.querySelector('dialog.owner-question');
  const msg=dlg?.querySelector('p')?.textContent||'';
  const okBtn=[...(dlg?.querySelectorAll('button')||[])].find(b=>b.textContent==='登録する');
  console.log('[confirm dialog]',JSON.stringify({msg,hasOk:!!okBtn}));
  okBtn?.dispatchEvent(new window.MouseEvent('click',{bubbles:true}));
  await new Promise(r=>setTimeout(r,400));
  const done=window.eval(`(()=>{const h=state.horses[0];return {entry:h.entry?.id||null,rider:h.tactics?.rider??null}})()`);
  console.log('[registered]',JSON.stringify(done));
  window.close();
  errors.length=0;
  let b=await boot(url,true);
  await toHome(b.window,b.doc);
  console.log('[throwLS] home ok:',!!b.doc.querySelector('.catalog-home'),'errors:',errors.length?errors.slice(0,5):'none');
  b.window.close();
  console.log('[normal] errors:',errors.length?errors.slice(0,5):'none');
  process.exit(0);
})().catch(e=>{console.log('FATAL',e.message);process.exit(1)});
