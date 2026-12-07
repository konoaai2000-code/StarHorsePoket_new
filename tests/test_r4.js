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
  console.log('feeds:',ev("feeds.map(f=>f[0]).join('/')"));
  console.log('event race:',ev("(races.find(r=>r.event)||{}).name"));
  console.log('feedItem2:',ev("(()=>{const it=feedItem(2);return it.name+' / emoji='+it.emoji})()"));
  console.log('devMode default:',ev("String(state.devMode)"));
  console.log('ERRORS:',errors.length?errors.slice(0,5):'none');
  window.close();process.exit(0);
})().catch(e=>{console.log('FATAL',e.message);process.exit(1)});
