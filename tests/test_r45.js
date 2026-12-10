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
  check(html.includes('Ver.4.3.36'),'static: version 4.3.36');
  check(html.includes('id="track3d"'),'static: track3d canvas in race dialog');
  check(html.includes('function raceGL('),'static: raceGL');
  check(html.includes('function stopRaceGL('),'static: stopRaceGL');
  check(html.includes('new H3D.RaceScene'),'static: RaceScene used');
  check(css.includes('.h3d-race'),'css: .h3d-race');
  check(css.includes('.broadcast-screen.h3d-on #track'),'css: 2D canvas hidden in GL mode');

  const {window,doc,errs}=await boot('http://127.0.0.1:18765/index.html');
  const ev=x=>window.eval(x);
  check(errs.length===0,'boot: no errors ('+errs.slice(0,2).join(';')+')');
  check(!!doc.querySelector('#track3d'),'race dialog: track3d canvas exists');
  // WebGLなし環境では raceGL は false を返し、例外を投げない
  const glRet=ev(`(()=>{try{return raceGL([{v:{name:'x'},i:0,d:.5}],0,{distance:1600,apt:'芝',finish:[]})}catch(e){return 'THREW:'+e.message}})()`);
  check(glRet===false,'raceGL: returns false without WebGL ('+glRet+')');
  ev('stopRaceGL()');
  check(!doc.querySelector('.broadcast-screen').classList.contains('h3d-on'),'raceGL: no h3d-on without WebGL');
  // 実レースフロー（結果表示まで一気に進める設定で従来描画フォールバックを確認）
  ev(`state.speedMode='結果';
    const own=state.horses[0];
    const mk=(name,score,ownF,genes,color)=>({name,score,own:ownF,style:'先行',number:1,lookGenes:genes,color,id:ownF?own.id:'rival-'+name});
    const replay={name:'テスト記念',course:'東京',grade:'GI',distance:1600,apt:'芝',at:state.clock,introSeen:true,paddockSeen:true,earned:[],
      finish:[mk(own.name,120,true,horseLook(own),'#a0383b'),mk('ライバルA',110,false,[60,0,0,40,120,120,120,120,120,120],'#38618f'),mk('ライバルB',100,false,[200,200,255,200,120,120,120,120,120,120],'#3f7d4e')]};
    showRace(replay);`);
  await new Promise(r=>setTimeout(r,1200));
  check(doc.querySelector('#raceDialog').open,'race: dialog open');
  check((doc.querySelector('#raceResult').textContent||'').includes('レース結果'),'race: result rendered via fallback path');
  check(errs.length===0,'race: no errors ('+errs.slice(0,3).join(';')+')');
  window.close();
  console.log(failures?('FAILURES: '+failures):'ALL PASS');
  process.exit(failures?1:0);
})().catch(e=>{console.log('FATAL',e);process.exit(1)});
