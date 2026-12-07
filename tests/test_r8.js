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
(async()=>{
  const url='http://127.0.0.1:18747/index.html';
  // --- normal env: title -> home ---
  let {window,doc}=await boot(url,false);
  const titleShown=!!doc.querySelector('#titleOverlay');
  doc.querySelector('.shp-stage')?.dispatchEvent(new window.MouseEvent('click',{bubbles:true}));
  await new Promise(r=>setTimeout(r,300));
  const startBtn=[...doc.querySelectorAll('#titleOverlay button')].find(b=>b.textContent.trim()==='スタート');
  if(startBtn)startBtn.dispatchEvent(new window.MouseEvent('click',{bubbles:true}));
  await new Promise(r=>setTimeout(r,600));
  console.log('[normal] title:',titleShown,'| version:',doc.title,'| body len:',doc.body.textContent.length);
  // --- shortenScreen functional test via page globals ---
  const w=window;
  const res=w.eval(`(()=>{try{
    const p=state.progress;
    const target=studs.find(v=>legendEligible(v))||studs[0];
    p.legends[target.id]=true;p.legendReady[target.id]=state.clock+6;(p.legendWaitTotal??={})[target.id]=6;
    const mat=studs.find(v=>v.id!==target.id);p.cards[mat.id]=3;p.awake[mat.id]=2;
    shortenScreen(target.id);
    const dlg=document.getElementById('menuDialog');
    const html1=dlg.innerHTML;
    const cell=dlg.querySelector('.mat-cell');if(cell)cell.click();
    const html2=dlg.innerHTML;
    const out={hasGrid:html1.includes('mat-grid'),hasTabs:html1.includes('使用する素材')&&html1.includes('アイテム'),hasGauge:html1.includes('wait-gauge'),cellCount:dlg.querySelectorAll('.mat-cell').length,afterPickTotal:html2.includes('合計短縮時間'),dots:html1.includes('awake-dots')};
    applyShorten(target.id);
    out.afterApplyReady=state.progress.legendReady[target.id];
    out.cardsAfter=state.progress.cards[mat.id];
    return JSON.stringify(out);
  }catch(e){return 'ERR '+e.message}})()`);
  console.log('[shorten]',res);
  window.close();
  // --- throwing localStorage env ---
  errors.length=0;
  let b=await boot(url,true);
  const t2=!!b.doc.querySelector('#titleOverlay');
  b.doc.querySelector('.shp-stage')?.dispatchEvent(new b.window.MouseEvent('click',{bubbles:true}));
  await new Promise(r=>setTimeout(r,300));
  const sb=[...b.doc.querySelectorAll('#titleOverlay button')].find(x=>x.textContent.trim()==='スタート');
  if(sb)sb.dispatchEvent(new b.window.MouseEvent('click',{bubbles:true}));
  await new Promise(r=>setTimeout(r,600));
  console.log('[throwLS] title:',t2,'| errors:',errors.length?errors.slice(0,5):'none');
  b.window.close();
  console.log('[normal] errors:',errors.length?errors.slice(0,5):'none');
  process.exit(0);
})().catch(e=>{console.log('FATAL',e.message);process.exit(1)});
