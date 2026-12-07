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
async function clickOk(doc,label){
  await new Promise(r=>setTimeout(r,250));
  const dlg=doc.querySelector('dialog.owner-question');
  const btn=[...(dlg?.querySelectorAll('button')||[])].find(b=>b.textContent===label);
  const msg=dlg?.querySelector('p')?.textContent||'';
  btn?.dispatchEvent(new doc.defaultView.MouseEvent('click',{bubbles:true}));
  await new Promise(r=>setTimeout(r,350));
  return {msg,clicked:!!btn};
}
(async()=>{
  const url='http://127.0.0.1:18753/index.html';
  let {window,doc}=await boot(url,false);
  await toHome(window,doc);
  // N-2 legend reset
  const lid=window.eval(`(()=>{const t=studs.find(v=>legendEligible(v));const p=state.progress;p.legends[t.id]=true;p.legendReady[t.id]=state.clock+6;p.legendUses[t.id]=3;p.legendOrbs=2;resetLegendWait(t.id);return t.id})()`);
  const d1=await clickOk(doc,'決定する');
  const after1=window.eval(`(()=>{const p=state.progress;return {orbs:p.legendOrbs,ready:p.legendReady['${lid}']<=state.clock,uses:p.legendUses['${lid}']}})()`);
  console.log('[legend reset]',JSON.stringify({dialog:d1,after:after1}));
  // N-3 trip instant complete
  const before=window.eval(`(()=>{const h=state.horses[0];h.trip={route:'国内 芝 2000m',due:state.clock+5,prize:500};h.location='expedition';state.progress.gems=3;const m=state.medals;completeTripNow(h.id);return m})()`);
  const d2=await clickOk(doc,'使用する');
  const after2=window.eval(`(()=>{const h=state.horses[0];return {trip:!!h.trip,gems:state.progress.gems,medalGain:state.medals-${before},loc:h.location}})()`);
  console.log('[trip instant]',JSON.stringify({dialog:d2,after:after2}));
  // N-10 WBC button on detail
  const wbc=window.eval(`(()=>{closeMenu();const h=state.horses[0];h.trip=null;h.location='stable';h.debutDone=true;h.week=30;h.entry=null;h.results.push({id:'g1',name:'テストGI',grade:'GI',distance:2400,place:1,at:state.clock,apt:'芝',course:'東京'});state.selected=h.id;openMenu('detail');const b=document.querySelector('.invite-big');return {exists:!!b,text:b?.textContent||''}})()`);
  console.log('[wbc button]',JSON.stringify(wbc));
  // N-12 finale splits
  window.eval(`(()=>{const rep={name:'テスト',grade:'GIII',course:'東京',apt:'芝',distance:2000,at:state.clock,earned:[],finish:[{name:'勝馬',own:true,splits:[0,12,24,36,48,60,72,84,96,108,120]},{name:'二着',own:false,splits:[0,12.2,24.2,36.2,48.2,60.2,72.2,84.2,96.2,108.2,120.2]}]};raceFinale(rep,true);})()`);
  await new Promise(r=>setTimeout(r,300));
  console.log('[finale splits]',JSON.stringify({txt:doc.querySelector('.finale-splits')?.textContent||''}));
  console.log('[normal-env errors]',errors.length?errors.slice(0,5):'none');
  window.close();
  errors.length=0;
  let b=await boot(url,true);
  await toHome(b.window,b.doc);
  console.log('[throwLS] home ok:',!!b.doc.querySelector('.catalog-home'),'errors:',errors.length?errors.slice(0,5):'none');
  b.window.close();
  process.exit(0);
})().catch(e=>{console.log('FATAL',e.stack);process.exit(1)});
