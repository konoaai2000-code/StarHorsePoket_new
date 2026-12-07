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
  const url='http://127.0.0.1:18748/index.html';
  let {window,doc}=await boot(url,false);
  await toHome(window,doc);
  console.log('[normal] version:',doc.title);
  const res=window.eval(`(()=>{try{
    const out={};
    // create a horse so programme grid can render
    homeInfo('program');
    const dlg=document.getElementById('menuDialog');
    out.programView=state.programView;
    out.programIsGrid=dlg.innerHTML.includes('week-grid');
    out.hasFF=dlg.innerHTML.includes('ff-row');
    out.hasChips=dlg.querySelectorAll('.race-chip').length;
    out.chipSub=dlg.querySelector('.chip-sub')?.textContent||'';
    out.dialogView=dlg.dataset.view;
    // switch to list and back
    setProgramView('list');out.listRows=dlg.querySelectorAll('[data-program]').length;
    setProgramView('grid');out.gridAgain=dlg.innerHTML.includes('week-grid');
    // race menu grid path
    const h=current();
    out.hasHorse=!!h;
    if(h){openMenu('race');out.raceView=dlg.dataset.view;out.raceGrid=dlg.innerHTML.includes('week-grid')}
    return JSON.stringify(out);
  }catch(e){return 'ERR '+e.message+' '+(e.stack||'').split('\\n')[1]}})()`);
  console.log('[program]',res);
  window.close();
  errors.length=0;
  let b=await boot(url,true);
  await toHome(b.window,b.doc);
  console.log('[throwLS] home ok, errors:',errors.length?errors.slice(0,5):'none');
  b.window.close();
  console.log('[normal] errors:',errors.length?errors.slice(0,5):'none');
  process.exit(0);
})().catch(e=>{console.log('FATAL',e.message);process.exit(1)});
