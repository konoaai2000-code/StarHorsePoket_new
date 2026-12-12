const {JSDOM}=require('/tmp/node_modules/jsdom');
const fs=require('fs');
const errors=[];
let failures=0;
function check(cond,label){console.log((cond?'PASS':'FAIL')+' '+label);if(!cond)failures++}
async function boot(url,throwLS){
  const dom=await JSDOM.fromURL(url,{runScripts:'dangerously',resources:'usable',pretendToBeVisual:true,
    beforeParse(window){
      window.HTMLDialogElement.prototype.showModal=function(){this.open=true};window.HTMLDialogElement.prototype.close=function(){this.open=false};window.scrollTo=()=>{};window.matchMedia=q=>({matches:false,media:q,addEventListener(){},removeEventListener(){}});window.speechSynthesis={speak(){},cancel(){},getVoices(){return[]}};window.SpeechSynthesisUtterance=class{};window.HTMLMediaElement.prototype.play=()=>Promise.resolve();
      const grad={addColorStop(){}};
      const stub=new Proxy({},{get:(t,p)=>{
        if(p==='createLinearGradient'||p==='createRadialGradient')return()=>grad;
        if(p==='measureText')return()=>({width:10});
        if(p==='getImageData')return()=>({data:new Uint8ClampedArray(4)});
        if(p==='canvas')return null;
        return ()=>{};
      },set:()=>true});
      window.HTMLCanvasElement.prototype.getContext=function(type){if(type==='webgl'||type==='experimental-webgl')return null;return stub}; // WebGLなしブラウザを再現
      if(throwLS)Object.defineProperty(window,'localStorage',{get(){throw new Error('blocked')}});
    }});
  const {window}=dom;const doc=window.document;
  const errs=[];
  window.addEventListener('error',e=>{errors.push(e.message);errs.push(e.message)});
  await new Promise(r=>setTimeout(r,900));
  return {window,doc,errors:errs};
}
async function toHome(window,doc){
  doc.querySelector('.shp-stage')?.dispatchEvent(new window.MouseEvent('click',{bubbles:true}));
  await new Promise(r=>setTimeout(r,300));
  const sb=[...doc.querySelectorAll('#titleOverlay button')].find(b=>b.textContent.trim()==='スタート');
  if(sb)sb.dispatchEvent(new window.MouseEvent('click',{bubbles:true}));
  await new Promise(r=>setTimeout(r,600));
}
(async()=>{
  const html=fs.readFileSync(__dirname+'/../index.html','utf8');
  const css=fs.readFileSync(__dirname+'/../assets/css/game.css','utf8');
  const h3d=fs.readFileSync(__dirname+'/../assets/js/horse3d.js','utf8');
  // ---------- static ----------
  check(html.includes('Ver.4.3.41'),'static: version 4.3.40');
  check(!html.includes('assets/js/horse3d.js'),'static: horse3d.js NOT loaded by the game (round47 rollback)');
  check(html.includes('data-h3d-stage'),'static: stable stage canvas hook');
  check(html.includes('function initStableH3D'),'static: initStableH3D');
  check(html.includes('function stopH3DStages'),'static: stopH3DStages');
  for(const fn of ['buildRig','rigMatrices','idlePose','gallopPose','bakedHorse','jockeyGeo','RaceScene'])
    check(h3d.includes(fn),'h3d: '+fn);
  check(css.includes('.h3d-view'),'css: .h3d-view');
  check(css.includes('.h3d-on'),'css: .h3d-on fallback rules');

  const url='http://127.0.0.1:18763/index.html';
  let {window,doc,errors:errs}=await boot(url,false);
  await toHome(window,doc);
  const ev=x=>window.eval(x);
  check(errs.length===0,'boot: no errors ('+errs.slice(0,2).join(';')+')');
  check(!window.H3D,'h3d: not loaded in game page (round47 rollback)');
  ev(h3d); // 温存ファイル単体は読み込めること（将来の土台として有効なまま）
  check(!!window.H3D,'h3d: engine file itself still loads standalone');
  check(ev('H3D.available()')===false,'h3d: jsdom has no WebGL -> available()=false (fallback path)');
  // ---------- H3D ロジック（DOM非依存部分） ----------
  check(ev("H3D.coatBase([0,0,0,0,0,0,0,0,0,0])==='#b57448'"),'h3d: coat band 0 matches main script');
  check(ev("H3D.coatBase([255,0,0,0,0,0,0,0,0,0])==='#dacfc0'"),'h3d: coat band 4 matches main script');
  const rigInfo=ev(`(()=>{const g=[120,200,165,60,140,150,130,120,140,150];const r=H3D.buildRig(g,false);
    const items=H3D.rigMatrices(r,H3D.idlePose(r,2.5));
    const finite=items.every(it=>Array.from(it.m).every(Number.isFinite));
    const baked=H3D.bakedHorse(g,false,3,10);
    const finiteB=Array.from(baked.pos).every(Number.isFinite)&&Array.from(baked.norm).every(Number.isFinite);
    return {parts:items.length,finite,bakedVerts:baked.verts,finiteB,legs:r.legs.length}})()`);
  check(rigInfo.parts>=20,'h3d: rig parts >= 20 ('+rigInfo.parts+')');
  check(rigInfo.finite,'h3d: idle pose matrices finite');
  check(rigInfo.legs===4,'h3d: 4 legs');
  check(rigInfo.bakedVerts>1000&&rigInfo.finiteB,'h3d: baked race geometry verts='+rigInfo.bakedVerts);
  const det=ev(`(()=>{const g=[10,0,0,200,90,90,90,90,90,90];const a=H3D.buildRig(g,false).body.build().pos;
    return a.length})()`);
  check(det>300,'h3d: body geometry built ('+det/3+' verts)');
  const foalVs=ev(`(()=>{const g=[120,200,165,60,140,150,130,120,140,150];
    return H3D.buildRig(g,true).body.build().pos.length!==H3D.buildRig(g,false).body.build().pos.length||
           JSON.stringify(Array.from(H3D.buildRig(g,true).body.build().pos.slice(0,30)))!==JSON.stringify(Array.from(H3D.buildRig(g,false).body.build().pos.slice(0,30)))})()`);
  check(foalVs,'h3d: foal proportions differ from adult');
  // ---------- 厩舎フォールバック（WebGLなし環境） ----------
  ev("go('stable')");
  await new Promise(r=>setTimeout(r,400));
  const stage=doc.querySelector('.horse-stage');
  check(!!stage,'stable: stage rendered');
  check(!!doc.querySelector('[data-h3d-stage]'),'stable: 3D canvas element present');
  check(stage&&!stage.classList.contains('h3d-on'),'stable: no h3d-on without WebGL (SVG fallback stays)');
  check(!!doc.querySelector('.horse-stage .equine-model'),'stable: SVG figure present as fallback');
  check(errs.length===0,'stable: no errors after render');
  window.close();
  // ---------- localStorage例外環境 ----------
  const b2=await boot(url,true);
  await toHome(b2.window,b2.doc);
  check(b2.errors.length===0,'throwing-LS: boot reaches home without errors ('+b2.errors.slice(0,2).join(';')+')');
  b2.window.close();
  console.log(failures?('FAILURES: '+failures):'ALL PASS');
  process.exit(failures?1:0);
})().catch(e=>{console.log('FATAL',e);process.exit(1)});
