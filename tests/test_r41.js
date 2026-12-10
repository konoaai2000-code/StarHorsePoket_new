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
      window.HTMLCanvasElement.prototype.getContext=function(){return stub};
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
  // ---------- static ----------
  check(html.includes('Ver.4.3.36'),'static: version 4.3.36');
  for(const fn of ['buildLegs','posedLegs','ellipsoidTemplate','shadeOf','cardFace','cardMiniArt'])
    check(html.includes('function '+fn),'static: function '+fn);
  check(html.includes('posedLegsCache'),'static: posed legs cache');
  check(!html.includes('spriteCache31.clear()'),'static: sprite cache no longer wholesale-clears');
  check(html.includes('replaceChildren(frames[n])'),'static: growth film reuses frame nodes');
  check(html.includes('lastCommentary'),'static: commentary write guard');
  check(html.includes("scale(1.15)"),'static: foal head scale in horseFigure');
  for(const sel of ['.card-face','.card-art','.card-name','.card-rarity','.rf-SSR','.rf-UR','.card-bars','.cb-bar','--frame-art'])
    check(css.includes(sel),'css: '+sel);
  check(css.includes('data:image/svg+xml'),'css: frame ornament data URI');

  const url='http://127.0.0.1:18753/index.html';
  let {window,doc}=await boot(url,false);
  await toHome(window,doc);
  const ev=x=>window.eval(x);

  // ---------- フェーズ1：個体差の一貫性 ----------
  const lookOf=s=>{const m=/data-look="([^"]+)"/.exec(s);return m&&m[1]};
  const figA=ev("horseFigure({id:'t1',name:'テストA',color:'#ce946a'})");
  const figA2=ev("horseFigure({id:'t1',name:'テストA',color:'#ce946a'})");
  const figB=ev("horseFigure({id:'t2',name:'テストB',color:'#332b2b'})");
  check(lookOf(figA)&&lookOf(figA)===lookOf(figA2),'figure: same horse -> same look genes');
  check(lookOf(figA)!==lookOf(figB),'figure: different horses -> different look genes');
  check(ev("horseFigure({id:'t1',name:'テストA',color:'#ce946a'},'foal')").includes('scale(1.15)'),'figure: foal head enlarged');
  check(ev("(()=>{const h={id:'child1'};inheritLook(h,{id:'p1',color:'#ce946a'},{id:'p2',color:'#e6c3a3'});return validLook(h.look)&&typeof h.color==='string'})()"),'look: inheritLook produces valid genes + coat hex');
  check(ev("lookLabel({id:'x',look:[148,0,0,0,0,0,0,0,0,0]})").startsWith('青毛')&&ev("lookLabel({id:'x',look:[232,0,0,0,0,0,0,0,0,0]})").startsWith('白毛'),'look: label follows coat gene band');

  // ---------- フェーズ1：3Dモデル／キャッシュ ----------
  const G='[10,0,0,40,120,128,128,128,128,128]';
  check(ev(`posedLegs(${G},0.5)===posedLegs(${G},0.53)`),'legs: same phase step -> cached array reused');
  check(ev(`posedLegs(${G},0.5)!==posedLegs(${G},1.4)`),'legs: different phase step -> different pose');
  check(ev(`Array.isArray(posedLegs(${G},null))&&posedLegs(${G},null).length>=8`),'legs: standing pose builds all leg meshes');
  check(ev(`(()=>{let n=0;poseHorse(${G},0.5,(x,y,z)=>[x,y,z],(p,c)=>{n++});return n})()`)>100,'poseHorse: emits faces for body+legs');
  check(ev(`(()=>{let n=0;poseHorse(${G},null,(x,y,z)=>[x,y,z],(p,c)=>{n++});return n})()`)>100,'poseHorse: standing pose emits faces');
  check(ev("ellipsoidTemplate(8,5)===ellipsoidTemplate(8,5)"),'ellipsoid: template cached');
  check(ev("shadeOf('#b57448',0.9).startsWith('rgb(')&&shadeOf('#b57448',0.9)===shadeOf('#b57448',0.9)"),'ellipsoid: shade LUT cached');
  check(ev(`horseMeshes(${G})===horseMeshes(${G})&&horseMeshes(${G}).length>=8`),'meshes: body parts cached (body+mane segments+tail+ears...)');

  // ---------- フェーズ1：3D中継の描画呼び出し（例外なし） ----------
  const raceSmoke=ev(`(()=>{try{
    const c=document.createElement('canvas');c.width=700;c.height=310;const ctx=c.getContext('2d');
    const replay={course:'中山',apt:'芝',distance:2500,grade:'GI',name:'有馬記念',at:0};
    const g=courseFilm(replay);
    const pos=[{v:{name:'テストA',number:1,color:'#4166be',own:true,look:[200,100,5,120,150,140,140,128,150,150]},i:0,d:.52},
               {v:{name:'テストB',number:2,color:'#af493e',look:[40,0,0,60,90,110,120,128,90,90]},i:1,d:.47},
               {v:{name:'テストC',number:3,color:'#684c8a'},i:2,d:.41}];
    broadcast3d(ctx,pos,[pos[0].v],.5,performance.now(),true,2500,g);
    broadcast3d(ctx,pos,[pos[0].v],.9,performance.now()+400,true,2500,g);
    return 'ok';
  }catch(e){return 'ERR:'+e.message}})()`);
  check(raceSmoke==='ok','broadcast3d: two frames render without exception'+(raceSmoke==='ok'?'':' ('+raceSmoke+')'));

  // ---------- フェーズ2：株券デザイン ----------
  const face=ev("cardFace(studs[0])");
  check(face.includes('card-face')&&face.includes('card-name')&&face.includes('card-rarity')&&face.includes('equine-model'),'stock: cardFace has face/name/rarity/full figure');
  check(/rf-(N|R|SR|SSR|SSP|UR|UP)/.test(face),'stock: cardFace carries rarity frame class');
  const mini1=ev("cardMiniArt({id:'m1',color:'#e6c3a3'})"),mini2=ev("cardMiniArt({id:'m2',color:'#332b2b'})"),mini1b=ev("cardMiniArt({id:'m1',color:'#e6c3a3'})");
  check(mini1===mini1b&&mini1!==mini2,'stock: mini art is deterministic and coat-dependent');
  check(ev("collectionGrid().includes('card-face')&&collectionGrid().includes('cell-sub')"),'stock: collection grid uses card faces');
  ev("stockView(studs[0].id)");
  await new Promise(r=>setTimeout(r,150));
  const detail=doc.getElementById('menuContent')?.innerHTML||'';
  check(detail.includes('card-face')&&detail.includes('card-bars')&&detail.includes('cb-bar'),'stock: detail view shows card face + original-style bars');
  ev("mergeScreen(studs[0].id)");
  await new Promise(r=>setTimeout(r,150));
  const merge=doc.getElementById('menuContent')?.innerHTML||'';
  check(merge.includes('card-face')&&merge.includes('card-bars'),'stock: merge view uses card face');

  check(errors.length===0,'runtime: no window errors'+(errors.length?(' -> '+errors.slice(0,3).join(' | ')):''));
  window.close();

  // ---------- localStorage例外環境 ----------
  let b2=await boot(url,true);
  await toHome(b2.window,b2.doc);
  check(b2.errors.length===0,'throwing-LS: boot to home without errors');
  check(b2.window.eval("cardFace(studs[0]).includes('card-face')"),'throwing-LS: cardFace works');
  b2.window.close();

  console.log(failures?('FAILURES: '+failures):'ALL PASS');
  process.exit(failures?1:0);
})().catch(e=>{console.error(e);process.exit(2)});
