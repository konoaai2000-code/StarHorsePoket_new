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
  const url='http://127.0.0.1:18752/index.html';
  let {window,doc}=await boot(url,false);
  const t=doc.querySelector('#titleOverlay');
  const horses=t?t.querySelectorAll('.shp-horse').length:0;
  const classes=t?[...t.querySelectorAll('.shp-horse')].map(e=>e.getAttribute('class')):[];
  console.log('[title]',JSON.stringify({version:doc.title,horses,classes}));
  doc.querySelector('.shp-stage')?.dispatchEvent(new window.MouseEvent('click',{bubbles:true}));
  await new Promise(r=>setTimeout(r,300));
  const sb=[...doc.querySelectorAll('#titleOverlay button')].find(b=>b.textContent.trim()==='スタート');
  if(sb)sb.dispatchEvent(new window.MouseEvent('click',{bubbles:true}));
  await new Promise(r=>setTimeout(r,600));
  const adv=doc.querySelector('.map-adviser .staff-image');
  console.log('[home]',JSON.stringify({adviser:!!adv,home:!!doc.querySelector('.catalog-home')}));
  window.close();
  errors.length=0;
  let b=await boot(url,true);
  b.doc.querySelector('.shp-stage')?.dispatchEvent(new b.window.MouseEvent('click',{bubbles:true}));
  await new Promise(r=>setTimeout(r,300));
  const sb2=[...b.doc.querySelectorAll('#titleOverlay button')].find(x=>x.textContent.trim()==='スタート');
  if(sb2)sb2.dispatchEvent(new b.window.MouseEvent('click',{bubbles:true}));
  await new Promise(r=>setTimeout(r,600));
  console.log('[throwLS] home ok:',!!b.doc.querySelector('.catalog-home'),'errors:',errors.length?errors.slice(0,5):'none');
  b.window.close();
  console.log('[normal] errors:',errors.length?errors.slice(0,5):'none');
  process.exit(0);
})().catch(e=>{console.log('FATAL',e.message);process.exit(1)});
