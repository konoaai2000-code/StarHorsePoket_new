const {JSDOM}=require('/tmp/node_modules/jsdom');
const errors=[];
(async()=>{
  const dom=await JSDOM.fromURL('http://127.0.0.1:18746/index.html',{runScripts:'dangerously',resources:'usable',pretendToBeVisual:true,
    beforeParse(window){window.HTMLDialogElement.prototype.showModal=function(){this.open=true};window.HTMLDialogElement.prototype.close=function(){this.open=false};window.scrollTo=()=>{};window.matchMedia=q=>({matches:false,media:q,addEventListener(){},removeEventListener(){}});}});
  const {window}=dom;const doc=window.document;
  window.addEventListener('error',e=>errors.push(e.message));
  await new Promise(r=>setTimeout(r,800));
  doc.querySelector('.shp-stage').dispatchEvent(new window.MouseEvent('click',{bubbles:true}));
  await new Promise(r=>setTimeout(r,250));
  [...doc.querySelectorAll('#titleOverlay button')].find(b=>b.textContent.trim()==='スタート').dispatchEvent(new window.MouseEvent('click',{bubbles:true}));
  await new Promise(r=>setTimeout(r,400));
  const ev=x=>window.eval(x);
  const report={};
  ev("state.progress.inventory.male=5;state.progress.inventory.female=3");
  ev("charmPick='male';charmScreen()");
  await new Promise(r=>setTimeout(r,250));
  report.countChips=[...doc.querySelectorAll('#menuDialog .charm-count .chip')].map(b=>b.textContent);
  const chip=[...doc.querySelectorAll('#menuDialog .charm-count .chip')].find(b=>b.textContent==='5個');
  chip.dispatchEvent(new window.MouseEvent('click',{bubbles:true}));
  await new Promise(r=>setTimeout(r,200));
  report.charmCountNow=ev("charmCount");
  ev("closeMenu()");
  const results=[];
  for(let t=0;t<3;t++){
    ev("charmPick='male';charmCount=5");
    ev("state.progress.inventory.male=5");
    ev("produce(parents('牡')[0],parents('牝')[0],0)");
    await new Promise(r=>setTimeout(r,120));
    results.push(ev("state.horses[state.horses.length-1].sex")+'/'+ev("state.progress.inventory.male"));
  }
  report.stackResults=results;
  console.log(JSON.stringify(report,null,1));
  console.log('ERRORS:',errors.length?errors.slice(0,6):'none');
  window.close();process.exit(0);
})().catch(e=>{console.log('FATAL',e.message);process.exit(1)});
