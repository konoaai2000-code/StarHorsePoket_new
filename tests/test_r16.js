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
  const out=window.eval(`(()=>{const h=state.horses[0];h.debutDone=false;h.debutReport=false;h.conditionResults=[];h.conditionWins=0;h.location='stable';state.selected=h.id;conditionPick=null;openMenu('condition');
    const cells=[...document.querySelectorAll('.cond-cell')];
    const grid={cells:cells.length,news:document.querySelectorAll('.cond-new').length,cls:document.querySelector('.cond-class')?.textContent||'',sel:window.eval('conditionPickIndex(state.horses[0])')};
    cells[5].dispatchEvent(new window.MouseEvent('click',{bubbles:true}));
    const picked=window.eval('conditionPick');
    const race=window.eval('conditionRace(state.horses[0])');
    window.eval('conditionRound(state.horses[0],false)');
    const h2=state.horses[0];
    return {grid,picked,race:{apt:race.apt,distance:race.distance,course:race.course,name:race.name},results:h2.conditionResults.length,filmCourse:h2.conditionResults[0]?.film?.course,wins:h2.conditionWins};})()`);
  console.log('[cond]',JSON.stringify(out));
  const cls=window.eval(`(()=>{const h=state.horses[0];h.conditionWins=1;return conditionClass(h)})()`);
  console.log('[class after 1 win]',cls);
  window.close();
  errors.length=0;
  let b=await boot(url,true);
  await toHome(b.window,b.doc);
  console.log('[throwLS] home ok:',!!b.doc.querySelector('.catalog-home'),'errors:',errors.length?errors.slice(0,5):'none');
  b.window.close();
  console.log('[normal] errors:',errors.length?errors.slice(0,5):'none');
  process.exit(0);
})().catch(e=>{console.log('FATAL',e.message);process.exit(1)});
