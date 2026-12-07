const {JSDOM}=require('/tmp/node_modules/jsdom');
const errors=[];
async function boot(url,throwLS){
  const dom=await JSDOM.fromURL(url,{runScripts:'dangerously',resources:'usable',pretendToBeVisual:true,
    beforeParse(window){
      window.HTMLDialogElement.prototype.showModal=function(){this.open=true};window.HTMLDialogElement.prototype.close=function(){this.open=false};window.scrollTo=()=>{};window.matchMedia=q=>({matches:false,media:q,addEventListener(){},removeEventListener(){}});window.speechSynthesis={speak(){},cancel(){},getVoices(){return[]}};window.SpeechSynthesisUtterance=class{};window.HTMLMediaElement.prototype.play=()=>Promise.resolve();
      window.HTMLCanvasElement.prototype.getContext=function(){return new Proxy({},{get:(t,k)=>{if(k==='createLinearGradient'||k==='createRadialGradient')return ()=>({addColorStop(){}});if(k==='measureText')return ()=>({width:10});if(k==='canvas')return null;return ()=>{}},set:()=>true})};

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
  window.eval(`(()=>{const h=state.horses[0];h.debutDone=true;h.location='stable';for(const k in h.stats)h.stats[k]=98;h.quality=98;h.condition=90;h.fatigue=0;state.selected=h.id;state.speedMode='結果';
    const r=races.find(x=>x.id==='spring');const rep=simulateRace(r,[h],state.clock);rep.paddockSeen=true;rep.earned=[h.name+'：賞金 1000枚'];showRace(rep);})()`);
  await new Promise(r=>setTimeout(r,2500));
  const res={head:doc.querySelector('.result-head')?.textContent||'',tabs:[...doc.querySelectorAll('.result-tabs button')].map(b=>b.textContent),earnPane:!!doc.querySelector('[data-pane="earn"]'),earned:doc.querySelector('.result-earned')?.textContent||'',suggest:[...doc.querySelectorAll('.result-actions button')].map(b=>b.textContent)};
  console.log('[result]',JSON.stringify(res));
  // omakase: fresh strong foal runs remaining condition races to debut
  window.eval(`(()=>{const h=state.horses[0];h.debutDone=false;h.debutReport=false;h.conditionResults=[];h.conditionWins=0;for(const k in h.stats)h.stats[k]=98;h.quality=98;h.condition=90;h.fatigue=0;omakaseCondition(h.id);})()`);
  await new Promise(r=>setTimeout(r,300));
  const dlg=doc.querySelector('dialog.owner-question');
  const okBtn=[...(dlg?.querySelectorAll('button')||[])].find(b=>b.textContent==='おまかせする');
  console.log('[omakase dialog]',JSON.stringify({msg:dlg?.querySelector('p')?.textContent||'',hasOk:!!okBtn}));
  okBtn?.dispatchEvent(new window.MouseEvent('click',{bubbles:true}));
  await new Promise(r=>setTimeout(r,600));
  const om=window.eval(`(()=>{const h=state.horses[0];return {debutDone:h.debutDone,wins:h.conditionWins,races:h.conditionResults.length}})()`);
  console.log('[omakase result]',JSON.stringify(om));
  console.log('[normal-env errors]',errors.length?errors.slice(0,5):'none');
  window.close();
  errors.length=0;
  let b=await boot(url,true);
  await toHome(b.window,b.doc);
  console.log('[throwLS] home ok:',!!b.doc.querySelector('.catalog-home'),'errors:',errors.length?errors.slice(0,5):'none');
  b.window.close();
  console.log('[normal] errors:',errors.length?errors.slice(0,5):'none');
  process.exit(0);
})().catch(e=>{console.log('FATAL',e.message);process.exit(1)});
