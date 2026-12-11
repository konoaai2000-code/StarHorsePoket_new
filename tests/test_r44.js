const {JSDOM}=require('/tmp/node_modules/jsdom');
const fs=require('fs');
let failures=0;
function check(cond,label){console.log((cond?'PASS':'FAIL')+' '+label);if(!cond)failures++}
async function boot(url){
  const dom=await JSDOM.fromURL(url,{runScripts:'dangerously',resources:'usable',pretendToBeVisual:true,
    beforeParse(window){
      window.HTMLDialogElement.prototype.showModal=function(){this.open=true};window.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new window.Event('close'))};window.scrollTo=()=>{};window.matchMedia=q=>({matches:false,media:q,addEventListener(){},removeEventListener(){}});window.speechSynthesis={speak(){},cancel(){},getVoices(){return[]}};window.SpeechSynthesisUtterance=class{};window.HTMLMediaElement.prototype.play=()=>Promise.resolve();
      const grad={addColorStop(){}};
      const stub=new Proxy({},{get:(t,p)=>{
        if(p==='createLinearGradient'||p==='createRadialGradient')return()=>grad;
        if(p==='measureText')return()=>({width:10});
        if(p==='getImageData')return()=>({data:new Uint8ClampedArray(4)});
        if(p==='canvas')return null;
        return ()=>{};
      },set:()=>true});
      window.HTMLCanvasElement.prototype.getContext=function(type){if(type==='webgl'||type==='experimental-webgl')return null;return stub};
    }});
  const {window}=dom;const doc=window.document;const errs=[];
  window.addEventListener('error',e=>errs.push(e.message));
  await new Promise(r=>setTimeout(r,900));
  doc.querySelector('.shp-stage')?.dispatchEvent(new window.MouseEvent('click',{bubbles:true}));
  await new Promise(r=>setTimeout(r,300));
  const sb=[...doc.querySelectorAll('#titleOverlay button')].find(b=>b.textContent.trim()==='スタート');
  if(sb)sb.dispatchEvent(new window.MouseEvent('click',{bubbles:true}));
  await new Promise(r=>setTimeout(r,600));
  return {window,doc,errs};
}
(async()=>{
  const html=fs.readFileSync(__dirname+'/../index.html','utf8');
  const css=fs.readFileSync(__dirname+'/../assets/css/game.css','utf8');
  check(html.includes('Ver.4.3.40'),'static: version 4.3.40');
  check(html.includes('function mountFoalH3D'),'static: mountFoalH3D');
  check((html.match(/data-h3d-birth/g)||[]).length>=2,'static: birth canvases (cut + naming)');
  check(html.includes('filmStages'),'static: film stage lifecycle');
  check(html.includes('!glYoung'),'static: SVG gallop frames skipped when GL mounted');
  check(css.includes('.cut-foal.h3d-fill'),'css: cut-foal 3D sizing');
  check(css.includes('.birth-horse'),'css: birth-horse sizing');

  const {window,doc,errs}=await boot('http://127.0.0.1:18764/index.html');
  const ev=x=>window.eval(x);
  check(errs.length===0,'boot: no errors ('+errs.slice(0,2).join(';')+')');
  check(ev('state.horses.length')>0,'state: horses exist');

  // 出産カット
  ev('birthCut(state.horses[0],{},()=>{})');
  await new Promise(r=>setTimeout(r,300));
  const cut=doc.querySelector('dialog.birthcut');
  check(!!cut,'birthCut: dialog shown');
  check(!!doc.querySelector('.cut-foal [data-h3d-birth]'),'birthCut: 3D canvas present');
  check(!!doc.querySelector('.cut-foal .equine-model'),'birthCut: SVG fallback present (no WebGL in jsdom)');
  check(!doc.querySelector('.cut-foal').classList.contains('h3d-on'),'birthCut: no h3d-on without WebGL');
  doc.querySelector('.cut-skip')?.dispatchEvent(new window.MouseEvent('click',{bubbles:true}));
  await new Promise(r=>setTimeout(r,200));
  check(!doc.querySelector('dialog.birthcut'),'birthCut: dialog closed by skip');
  check(errs.length===0,'birthCut: no errors');

  // 成長フィルム
  ev('playGrowth(state.horses[0],true)');
  await new Promise(r=>setTimeout(r,400));
  check(!!doc.querySelector('dialog.growth41'),'film: dialog shown');
  check(!!doc.querySelector('.young41'),'film: young actor present');
  check(!!doc.querySelector('.young41 .equine-model'),'film: SVG fallback figure present');
  check(errs.length===0,'film: no errors ('+errs.slice(0,2).join(';')+')');
  ev("document.querySelector('dialog.growth41')?.remove()");

  // 命名
  ev('nameFoal(state.horses[0])');
  await new Promise(r=>setTimeout(r,300));
  check(!!doc.querySelector('dialog.foaling'),'nameFoal: dialog shown');
  check(!!doc.querySelector('.birth-horse [data-h3d-birth]'),'nameFoal: 3D canvas present');
  check(!!doc.querySelector('.birth-horse .equine-model'),'nameFoal: SVG fallback present');
  check(errs.length===0,'nameFoal: no errors');
  window.close();
  console.log(failures?('FAILURES: '+failures):'ALL PASS');
  process.exit(failures?1:0);
})().catch(e=>{console.log('FATAL',e);process.exit(1)});
