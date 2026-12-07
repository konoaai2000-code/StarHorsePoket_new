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
  const dlg=window.eval(`(()=>{const h=state.horses[0];h.debutDone=true;h.location='stable';h.trainUsed=false;h.feedUsed=false;state.selected=h.id;weekDialog();
    return {rows:document.querySelectorAll('.week-race-row').length,held:currentProgram().length,toggles:document.querySelectorAll('.watch-toggle').length,warn:document.body.textContent.includes('今週の育成が済んでいない馬がいます')};})()`);
  console.log('[weekdlg]',JSON.stringify(dlg));
  const spec=window.eval(`(()=>{const btns=[...document.querySelectorAll('.watch-toggle')];const b=btns.find(x=>!x.classList.contains('on'))||btns[0];if(b){b.dispatchEvent(new window.MouseEvent('click',{bubbles:true}))}
    confirmWeekAdvance();
    return {replays:(state.replays||[]).length,spectate:(state.replays||[]).filter(r=>r.spectate).map(r=>r.name),clock:state.clock};})()`);
  console.log('[advance]',JSON.stringify(spec));
  await new Promise(r=>setTimeout(r,300));
  const splash=window.eval(`(()=>{programSplash();const el=document.querySelector('.program-splash');const out={exists:!!el,cls:el?.className||'',items:el?.querySelectorAll('li').length||0};el?.remove();return out})()`);
  console.log('[splash]',JSON.stringify(splash));
  window.close();
  errors.length=0;
  let b=await boot(url,true);
  await toHome(b.window,b.doc);
  console.log('[throwLS] home ok:',!!b.doc.querySelector('.catalog-home'),'errors:',errors.length?errors.slice(0,5):'none');
  b.window.close();
  console.log('[normal] errors:',errors.length?errors.slice(0,5):'none');
  process.exit(0);
})().catch(e=>{console.log('FATAL',e.message);process.exit(1)});
