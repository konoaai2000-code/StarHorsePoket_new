const {JSDOM}=require('/tmp/node_modules/jsdom');
const fs=require('fs');
const errors=[];
let failures=0;
function check(cond,label){console.log((cond?'PASS':'FAIL')+' '+label);if(!cond)failures++}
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
(async()=>{
  const html=fs.readFileSync(__dirname+'/../index.html','utf8');
  const css=fs.readFileSync(__dirname+'/../assets/css/game.css','utf8');
  // ---------- static ----------
  check(html.includes('Ver.4.3.33'),'static: version 4.3.33');
  for(const fn of ['raceIntroShow','introPanelHTML','giTitleMotif','wbcFxPlan','fxOutcomeText','fxCaption','updateFxChip','drawWbcFx2d','drawFxSlot','drawFxWindmill','drawFxShip','drawFxLighthouse','drawFxJets','drawFxRainbow','drawFxLight','showJackpotOverlay','jpAmountText','isBigRaceReplay'])
    check(html.includes('function '+fn),'static: function '+fn);
  check(html.includes('WBC_FX_DEF'),'static: WBC_FX_DEF table');
  check(html.includes('replay.introSeen'),'static: intro gate in showRace');
  check(css.includes('.gi-title')&&css.includes('.gi-panel-wrap')&&css.includes('.intro-col')&&css.includes('.intro-name')&&css.includes('writing-mode:vertical-rl'),'css: GI title + intro panel styles');
  check(css.includes('.fx-chip'),'css: fx chip style');
  check(css.includes('.jp-overlay')&&css.includes('.jp-stage')&&css.includes('.jp-amount'),'css: jackpot overlay styles');

  const url='http://127.0.0.1:18753/index.html';
  let {window,doc}=await boot(url,false);
  await toHome(window,doc);
  const ev=x=>window.eval(x);

  // ---------- ラウンド40：ジャックポット金額表記（小数1桁・原作フレーム準拠） ----------
  check(ev('jpAmountText(1000)')==='1000.0','jp: 1000 -> "1000.0"');
  check(ev('jpAmountText(2000)')==='2000.0','jp: 2000 -> "2000.0"');
  check(ev('jpAmountText(66600)')==='66600.0','jp: 66600 -> "66600.0"');
  check(ev('jpAmountText(666660)')==='666660.0','jp: 666660 -> "666660.0"');
  ev("showJackpotOverlay({stage:'SUPER JACKPOT',amount:1000})");
  await new Promise(r=>setTimeout(r,100));
  const jpo=doc.getElementById('jpOverlay');
  check(!!jpo,'jp: overlay shown');
  check(jpo&&jpo.textContent.includes('SUPER JACKPOT')&&jpo.textContent.includes('1000.0')&&jpo.textContent.includes('枚獲得！'),'jp: overlay shows stage + 1000.0枚獲得！');
  check(jpo&&jpo.className.includes('super'),'jp: overlay has super class');
  jpo?.dispatchEvent(new window.MouseEvent('click',{bubbles:true}));
  check(!doc.getElementById('jpOverlay'),'jp: overlay dismisses on tap');

  // ---------- ラウンド38：GIタイトルモチーフ選択 ----------
  check(ev("giTitleMotif({name:'有馬記念',grade:'GI'}).cls")==='arima','title: 有馬記念 -> arima');
  check(ev("giTitleMotif({name:'宝塚記念',grade:'GI'}).cls")==='takarazuka','title: 宝塚記念 -> takarazuka');
  check(ev("giTitleMotif({name:'エリザベス女王杯',grade:'GI'}).cls")==='queen','title: エリザベス女王杯 -> queen');
  check(ev("giTitleMotif({name:'イギリスダービー',grade:'国際GI'}).cls")==='epsom','title: イギリスダービー -> epsom');
  check(ev("giTitleMotif({name:'キングジョージ',grade:'国際GI'}).cls")==='kinggeorge','title: キングジョージ -> kinggeorge');
  check(ev("giTitleMotif({name:'SWBC',grade:'決勝'}).cls")==='swbc','title: SWBC -> swbc');
  check(ev("giTitleMotif({name:'SWBC',grade:'決勝'}).title")==='SUPER WBC','title: SWBC splash text matches frame');
  check(ev("giTitleMotif({name:'皐月賞',grade:'GI'}).cls")==='generic','title: other GI -> generic');
  check(ev("giTitleMotif({name:'有馬記念',grade:'GI'}).sub")==='GRAND PRIX','title: 有馬記念 sub is GRAND PRIX');
  check(ev("isBigRaceReplay({grade:'GI'})&&isBigRaceReplay({grade:'国際GI'})&&isBigRaceReplay({grade:'招待'})&&isBigRaceReplay({grade:'決勝'})&&!isBigRaceReplay({grade:'GII'})"),'title: big-race grade gate');

  // ---------- ラウンド38：全頭縦書き紹介パネル ----------
  const lanesDef="[{name:'ゴールドティアラ',own:false,estimate:70},{name:'アローセプテンバー',own:false,estimate:66},{name:'キングヘイロー',own:false,estimate:64},{name:'メイセイオペラ',own:false,estimate:62}]";
  const panel=ev(`introPanelHTML({name:'フェブラリーステークス',grade:'GI',course:'東京',apt:'ダート',distance:1600,at:0},${lanesDef},'良')`);
  check(panel.includes('intro-col'),'panel: renders columns');
  check((panel.match(/class="intro-col"/g)||[]).length===4,'panel: one column per runner (4)');
  for(const n of ['ゴールドティアラ','アローセプテンバー','キングヘイロー','メイセイオペラ'])check(panel.includes(n),'panel: includes '+n);
  check(panel.includes('GI')&&panel.includes('フェブラリーステークス'),'panel: header grade + race name');
  check(panel.includes('東京')&&panel.includes('ダート')&&panel.includes('1600m')&&panel.includes('良'),'panel: header course/surface/distance/condition');
  check(panel.includes('#26262b'),'panel: frame 2 header uses black frame color');
  check(panel.includes('#f2f2f2'),'panel: frame 1 header uses white frame color');
  check(panel.indexOf('メイセイオペラ')<panel.indexOf('ゴールドティアラ'),'panel: columns ordered by number descending (frame order)');
  const panelW=ev(`introPanelHTML({name:'WBCターフ',grade:'招待',id:'wbcT',course:'',apt:'芝',distance:2400,at:0},${lanesDef},'稍重')`);
  check(panelW.includes('GI WBCT'),'panel: WBC header badge GI WBCT');
  check(panelW.includes('稍重'),'panel: condition 稍重 shown');

  // ---------- ラウンド39：WBC/SWBC特殊演出プラン ----------
  const fin=(ownPlace,n=10)=>{const arr=[];for(let i=0;i<n;i++)arr.push({name:'R'+i,own:false});arr[ownPlace-1]={name:'OWN',own:true,id:'ownX'};return arr};
  let plan=ev(`wbcFxPlan({id:'wbcM',grade:'招待',name:'WBCマイル',distance:1600,at:0,finish:${JSON.stringify(fin(1))}})`);
  check(plan&&plan.kind==='windmill'&&plan.tier===3&&plan.points[0].at===1100,'fx: WBCM winner -> windmill tier3 @1100');
  plan=ev(`wbcFxPlan({id:'wbcM',grade:'招待',name:'WBCマイル',distance:1600,at:0,finish:${JSON.stringify(fin(5))}})`);
  check(plan&&plan.tier===1,'fx: WBCM 5th -> tier1');
  plan=ev(`wbcFxPlan({id:'wbcC',grade:'招待',name:'WBCクラシック',distance:2000,at:0,finish:${JSON.stringify(fin(9))}})`);
  check(plan&&plan.kind==='ship'&&plan.tier===0,'fx: WBCC 9th -> ship tier0');
  check(ev("fxOutcomeText('ship',0)").includes('変化なし'),'fx: ship tier0 text = no change');
  check(ev("fxOutcomeText('ship',1)").includes('アップ'),'fx: ship tier1 text = up');
  check(ev("fxOutcomeText('slot',3)").includes('大')&&ev("fxOutcomeText('slot',2)").includes('中')&&ev("fxOutcomeText('slot',1)").includes('小'),'fx: slot tier texts 大/中/小');
  check(ev("fxOutcomeText('windmill',3)").includes('虹')&&ev("fxOutcomeText('windmill',2)").includes('中'),'fx: windmill tier texts');
  check(ev("fxOutcomeText('lighthouse',1)").includes('オレンジ'),'fx: lighthouse tier1 text');
  plan=ev(`wbcFxPlan({id:'inviteS',grade:'招待',name:'WBCスプリント',distance:1200,at:0,finish:${JSON.stringify(fin(2))}})`);
  check(plan&&plan.kind==='slot'&&plan.points[0].at===800,'fx: WBCS -> slot @800');
  plan=ev(`wbcFxPlan({id:'inviteL',grade:'招待',name:'WBCロング',distance:3200,at:0,finish:${JSON.stringify(fin(1))}})`);
  check(plan&&plan.kind==='long'&&plan.points.length===2&&plan.points[0].kind==='jets'&&plan.points[0].at===1800&&plan.points[1].kind==='rainbow'&&plan.points[1].at===900,'fx: WBCL -> jets@1800 + rainbow@900');
  check(plan.points.every(p=>p.on),'fx: WBCL winner -> both effects on');
  plan=ev(`wbcFxPlan({id:'swbc',grade:'決勝',name:'SWBC',distance:2000,at:0,finish:${JSON.stringify(fin(1))}})`);
  check(plan&&plan.kind==='temple'&&plan.points.length===3&&plan.points.every(p=>p.on),'fx: SWBC winner -> 3 temple effects');
  plan=ev(`wbcFxPlan({id:'swbc',grade:'決勝',name:'SWBC',distance:2000,at:0,finish:${JSON.stringify(fin(8))}})`);
  check(plan&&plan.points.every(p=>!p.on),'fx: SWBC 8th -> no temple effects');
  plan=ev(`wbcFxPlan({id:'arima',grade:'GI',name:'有馬記念',distance:2500,at:0,finish:${JSON.stringify(fin(1))}})`);
  check(plan===null,'fx: non-WBC race -> no plan');
  plan=ev(`wbcFxPlan({id:'inviteD',grade:'招待',name:'WBCダートマイル',distance:1600,at:0,finish:${JSON.stringify(fin(1))}})`);
  check(plan===null,'fx: WBCダートマイル (unconfirmed) -> no plan');

  // ---------- localStorage例外環境 ----------
  const before=errors.length;
  let s=await boot(url,true);
  await toHome(s.window,s.doc);
  check(!!s.doc.querySelector('.shp-stage, .stable-screen, #titleOverlay'),'throwLS: game renders');
  check(errors.length===before,'throwLS: no new window errors ('+errors.slice(before).join('; ')+')');

  check(errors.length===0,'no window errors overall: '+errors.join('; '));
  console.log(failures?('FAILURES: '+failures):'ALL PASS');
  process.exit(failures?1:0);
})().catch(e=>{console.error('FATAL',e);process.exit(2)});
