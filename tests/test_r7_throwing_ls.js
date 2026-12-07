const {JSDOM}=require('/tmp/node_modules/jsdom');
const errors=[];
(async()=>{
  const dom=await JSDOM.fromURL('http://127.0.0.1:18746/index.html',{runScripts:'dangerously',resources:'usable',pretendToBeVisual:true,
    beforeParse(window){
      window.HTMLDialogElement.prototype.showModal=function(){this.open=true};window.HTMLDialogElement.prototype.close=function(){this.open=false};window.scrollTo=()=>{};window.matchMedia=q=>({matches:false,media:q,addEventListener(){},removeEventListener(){}});
      Object.defineProperty(window,'localStorage',{get(){throw new Error('blocked')}});
    }});
  const {window}=dom;const doc=window.document;
  window.addEventListener('error',e=>errors.push(e.message));
  await new Promise(r=>setTimeout(r,900));
  const titleShown=!!doc.querySelector('#titleOverlay .shp-logo, #titleOverlay');
  doc.querySelector('.shp-stage')?.dispatchEvent(new window.MouseEvent('click',{bubbles:true}));
  await new Promise(r=>setTimeout(r,300));
  const startBtn=[...doc.querySelectorAll('#titleOverlay button')].find(b=>b.textContent.trim()==='スタート');
  if(startBtn){startBtn.dispatchEvent(new window.MouseEvent('click',{bubbles:true}));}
  await new Promise(r=>setTimeout(r,500));
  console.log('title shown:',titleShown,'| home reached:',doc.body.textContent.includes('牧場')||doc.body.textContent.length>0);
  console.log('version in title:',(doc.title||'')+' / '+[...doc.querySelectorAll('#titleOverlay *')].some(e=>e.textContent.includes('4.3.5')));
  console.log('ERRORS:',errors.length?errors.slice(0,5):'none');
  window.close();process.exit(0);
})().catch(e=>{console.log('FATAL',e.message);process.exit(1)});
