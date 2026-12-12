/* ラウンド47: WebGL 3D全面ロールバック＋2D馬の背景透過化＋カメラ切替フリーズ対策＋デフォルト視点の本家寄せ の検証 */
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
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const html=fs.readFileSync(__dirname+'/../index.html','utf8');
  const css=fs.readFileSync(__dirname+'/../assets/css/game.css','utf8');
  // ---------- 静的：ロールバック ----------
  check(html.includes('Ver.4.3.41'),'static: version 4.3.40');
  check(!html.includes('assets/js/horse3d.js'),'static: horse3d.js not loaded');
  check(!html.includes('id="track3d"'),'static: no track3d canvas');
  check(!html.includes('function raceGL('),'static: no raceGL');
  check(!html.includes('function stopRaceGL('),'static: no stopRaceGL');
  check(!html.includes('RaceScene'),'static: no RaceScene anywhere in game code');
  check(html.includes('function broadcast('),'static: broadcast present');
  check(html.includes('function broadcast3d('),'static: broadcast3d present');
  check(fs.existsSync(__dirname+'/../assets/js/horse3d.js'),'static: horse3d.js file kept (dormant foundation)');
  // ---------- 静的：デフォルト視点（本家標準中継の画角） ----------
  check(html.includes('const side=18,height=5'),'static: broadcast3d default framing side=18 (original-style side tracking)');
  check(!html.includes('const side=wide?62:27'),'static: old mid-race wide switch removed');
  // ---------- 静的：2D馬の背景透過化 ----------
  check(css.includes('.individual-stall{background:transparent!important}'),'css: stable stage painted backdrop removed (transparent)');
  check(css.includes('.card-model33{background:transparent'),'css: breeding parent panel gradient removed (transparent)');
  check(!css.includes('.h3d-race'),'css: no .h3d-race');

  const {window,doc,errs}=await boot('http://127.0.0.1:18766/index.html');
  const ev=x=>window.eval(x);
  check(errs.length===0,'boot: no errors ('+errs.slice(0,2).join(';')+')');
  check(ev('typeof window.H3D')==='undefined','boot: H3D undefined (engine not loaded)');
  check(ev('h3dOK()')===false,'boot: h3dOK() is false');
  check(ev('typeof raceGL')==='undefined','boot: raceGL undefined');

  // ---------- 厩舎：2D馬＋背景が画面に溶け込む ----------
  ev("go('stable')");
  await sleep(400);
  const stage=doc.querySelector('.horse-stage');
  check(!!stage,'stable: stage rendered');
  check(!!doc.querySelector('.horse-stage .equine-model'),'stable: 2D SVG horse present');
  check(stage&&!stage.classList.contains('h3d-on'),'stable: no h3d-on (2D stays)');
  const bgc=stage?window.getComputedStyle(stage).backgroundColor:'';
  check(bgc==='transparent'||bgc==='rgba(0, 0, 0, 0)','stable: stage background transparent ('+bgc+')');

  // ---------- 生産：出産カットが2Dで成立 ----------
  ev('birthCut(state.horses[0],{},()=>{})');
  await sleep(300);
  check(!!doc.querySelector('dialog.birthcut'),'birthCut: dialog shown');
  check(!!doc.querySelector('.cut-foal .equine-model'),'birthCut: 2D foal figure present');
  doc.querySelector('.cut-skip')?.dispatchEvent(new window.MouseEvent('click',{bubbles:true}));
  await sleep(200);
  check(!doc.querySelector('dialog.birthcut'),'birthCut: dialog closed');
  check(errs.length===0,'breeding: no errors ('+errs.slice(0,2).join(';')+')');

  // ---------- レース：全カメラで broadcast が例外を投げない ----------
  ev(`state.effects=0;state.voice=0;
    window.__mkReplay=(grade,apt,distance)=>{
      const own=state.horses[0];
      const mk=(name,score,ownF,genes,color)=>({name,score,own:ownF,style:'先行',number:1,lookGenes:genes,color,id:ownF?own.id:'rival-'+name});
      return {name:'テスト記念',course:'東京',grade,apt,distance,at:state.clock,introSeen:true,paddockSeen:true,earned:[],
        finish:[mk(own.name,120,true,horseLook(own),'#a0383b'),mk('ライバルA',110,false,[60,0,0,40,120,120,120,120,120,120],'#38618f'),mk('ライバルB',100,false,[200,200,255,200,120,120,120,120,120,120],'#3f7d4e')]};
    };`);
  const camResults=ev(`(()=>{
    const out={};
    const replay=window.__mkReplay('GI','芝',1600);
    const ctx=document.querySelector('#track').getContext('2d');
    const positions=replay.finish.map((v,i)=>({v,i,d:.3+i*.12}));
    for(const mode of ['auto','side','wide','own','3d','front','jockey']){
      document.querySelector('#cameraMode').value=mode;
      for(const turf of [true,false]){
        try{broadcast(ctx,positions,replay.finish,.5,performance.now(),turf,1600,replay);out[mode+(turf?'T':'D')]='OK'}
        catch(e){out[mode+(turf?'T':'D')]='THREW:'+e.message}
      }
    }
    return out;
  })()`);
  for(const k of Object.keys(camResults))check(camResults[k]==='OK','broadcast camera '+k+': no throw ('+camResults[k]+')');

  // ---------- レース実況：途中で全カメラを切り替えても進行が止まらない ----------
  ev(`state.speedMode='通常';state.camera='auto';
    showRace(window.__mkReplay('GIII','芝',1600));`);
  await sleep(300);
  check(doc.querySelector('#raceDialog').open,'race: dialog open');
  const meter=()=>parseFloat((doc.querySelector('#raceMeter i')?.style.width||'0'))||0;
  await sleep(900);
  const m0=meter();
  check(m0>0,'race: progressing before camera switch (meter='+m0.toFixed(1)+'%)');
  const sel=doc.querySelector('#cameraMode');
  for(const mode of ['3d','side','wide','own','front','jockey','auto']){
    const before=meter();
    sel.value=mode;sel.dispatchEvent(new window.Event('change',{bubbles:true}));
    await sleep(650);
    const after=meter();
    check(after>before,'race: keeps progressing after switch to '+mode+' ('+before.toFixed(1)+'% -> '+after.toFixed(1)+'%)');
    if(doc.querySelector('#raceResult').textContent.includes('レース結果'))break;
  }
  check(errs.length===0,'race: no errors during camera switches ('+errs.slice(0,3).join(';')+')');
  doc.querySelector('#skipRace')?.dispatchEvent(new window.MouseEvent('click',{bubbles:true}));
  await sleep(900);
  check((doc.querySelector('#raceResult').textContent||'').includes('レース結果'),'race: result rendered after camera switches');
  check(errs.length===0,'race: no errors at finish ('+errs.slice(0,3).join(';')+')');
  window.close();
  console.log(failures?('FAILURES: '+failures):'ALL PASS');
  process.exit(failures?1:0);
})().catch(e=>{console.log('FATAL',e);process.exit(1)});
