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
  check(html.includes('Ver.4.3.40'),'static: version 4.3.40');
  for(const fn of ['showJackpotOverlay','jpAmountText','jpKeySVG','jpLockSVG'])
    check(html.includes('function '+fn),'static: function '+fn);
  check(!html.includes('amount:666660')&&!html.includes('amount:66600'),'static: no fixed jackpot bonus amounts');
  check(!html.includes('state.medals+=jp.amount'),'static: jackpot grants no separate bonus');
  check(html.includes('WIN LIMIT解放アイテム発動中'),'static: WIN LIMIT caption present');
  check(html.includes('獲得総額'),'static: log uses total wording');
  check(css.includes('.jp-winlimit')&&css.includes('.jp-key')&&css.includes('.jp-lock')&&css.includes('.jp-shower')&&css.includes('.jp-medal')&&css.includes('@keyframes jpMedalFall')&&css.includes('@keyframes jpLockIn'),'css: ultimate staged presentation styles');

  const url='http://127.0.0.1:18753/index.html';
  let {window,doc}=await boot(url,false);
  await toHome(window,doc);
  const ev=x=>window.eval(x);

  // ---------- 金額表記（総額・小数1桁） ----------
  check(ev('jpAmountText(11000)')==='11000.0','jp: 11000 -> "11000.0"');
  check(ev('jpAmountText(112336800)')==='112336800.0','jp: 112336800 -> "112336800.0"');

  // ---------- settleBets：表示額＝付与総額（払戻のみ、固定ボーナスなし） ----------
  const setup=`(odds,unit)=>{
    const race=races[0],names=['馬A','馬B','馬C','馬D','馬E','馬F'];
    state.films=[{raceId:race.id,at:state.clock-1,finish:names.map(n=>({name:n}))}];
    state.progress.bets=[{id:race.id,at:state.clock-1,name:race.name,field:names,kind:'単勝',mode:'通常',unit,stake:unit,lines:[{picks:[0],odds}]}];
    const m0=state.medals;settleBets();
    const jp=state.jackpots[state.jackpots.length-1];
    return {dm:state.medals-m0,stage:jp&&jp.stage,amount:jp&&jp.amount};
  }`;
  let r=ev(`(${setup})(100,10)`);
  check(r.dm===1000&&r.stage==='SUPER JACKPOT'&&r.amount===1000,'settle: payout 1000 -> SUPER, granted=displayed=1000 (got '+JSON.stringify(r)+')');
  r=ev(`(${setup})(1100,10)`);
  check(r.dm===11000&&r.stage==='EXCELLENT JACKPOT'&&r.amount===11000,'settle: payout 11000 -> EXCELLENT, granted=displayed=11000 (got '+JSON.stringify(r)+')');
  r=ev(`(${setup})(15000,10)`);
  check(r.dm===150000&&r.stage==='ULTIMATE JACKPOT'&&r.amount===150000,'settle: payout 150000 -> ULTIMATE, granted=displayed=150000, no +666660 bonus (got '+JSON.stringify(r)+')');
  r=ev(`(${setup})(50,10)`);
  check(r.dm===500,'settle: payout 500 -> no jackpot, granted=500 (got '+JSON.stringify(r)+')');

  // ---------- SUPER overlay（従来どおり単一表示） ----------
  ev("showJackpotOverlay({stage:'SUPER JACKPOT',amount:1000})");
  await new Promise(r=>setTimeout(r,100));
  let jpo=doc.getElementById('jpOverlay');
  check(!!jpo&&jpo.textContent.includes('1000.0')&&!jpo.querySelector('.jp-winlimit')&&!jpo.querySelector('.jp-lock'),'jp super: single-phase overlay, no winlimit/lock');
  jpo?.dispatchEvent(new window.MouseEvent('click',{bubbles:true}));
  check(!doc.getElementById('jpOverlay'),'jp super: tap closes');

  // ---------- ULTIMATE overlay：タップで段階送り ----------
  ev("showJackpotOverlay({stage:'ULTIMATE JACKPOT',amount:112336800})");
  await new Promise(r=>setTimeout(r,100));
  jpo=doc.getElementById('jpOverlay');
  check(!!jpo&&jpo.className.includes('ultimate'),'jp ultimate: overlay with ultimate class');
  check(jpo&&jpo.textContent.includes('112336800.0')&&jpo.textContent.includes('WIN LIMIT解放アイテム発動中'),'jp ultimate: total + WIN LIMIT caption');
  check(!!jpo?.querySelector('.jp-key'),'jp ultimate: gold key icon shown');
  check(!jpo?.querySelector('.jp-lock')&&!jpo?.querySelector('.jp-shower'),'jp ultimate: phase0 has no lock/shower yet');
  jpo?.dispatchEvent(new window.MouseEvent('click',{bubbles:true}));
  await new Promise(r=>setTimeout(r,60));
  check(!!doc.querySelector('#jpOverlay .jp-lock'),'jp ultimate: tap -> MILLION lock phase');
  check((doc.querySelector('#jpOverlay .jp-lock')?.innerHTML||'').includes('MILLION'),'jp ultimate: lock engraved MILLION');
  doc.getElementById('jpOverlay')?.dispatchEvent(new window.MouseEvent('click',{bubbles:true}));
  await new Promise(r=>setTimeout(r,60));
  check(!doc.querySelector('#jpOverlay .jp-lock')&&!!doc.querySelector('#jpOverlay .jp-shower'),'jp ultimate: tap -> lock removed, medal shower phase');
  check((doc.querySelectorAll('#jpOverlay .jp-medal')||[]).length>=12,'jp ultimate: medal shower has >=12 medals');
  doc.getElementById('jpOverlay')?.dispatchEvent(new window.MouseEvent('click',{bubbles:true}));
  check(!doc.getElementById('jpOverlay'),'jp ultimate: tap on shower phase closes');

  // ---------- ULTIMATE overlay：自動で段階が進む ----------
  ev("showJackpotOverlay({stage:'ULTIMATE JACKPOT',amount:200000})");
  await new Promise(r=>setTimeout(r,1750));
  check(!!doc.querySelector('#jpOverlay .jp-lock'),'jp ultimate auto: lock appears on timer');
  await new Promise(r=>setTimeout(r,1600));
  check(!!doc.querySelector('#jpOverlay .jp-shower')&&!doc.querySelector('#jpOverlay .jp-lock'),'jp ultimate auto: shower follows on timer');
  doc.getElementById('jpOverlay')?.dispatchEvent(new window.MouseEvent('click',{bubbles:true}));
  check(!doc.getElementById('jpOverlay'),'jp ultimate auto: closes after auto phases');
  check(errors.length===0,'boot: no errors ('+errors.slice(0,3).join(';')+')');
  window.close();

  // ---------- localStorage例外環境 ----------
  errors.length=0;
  const b2=await boot(url,true);
  check(!!b2.doc.getElementById('titleOverlay')||!!b2.doc.querySelector('.shp-title'),'throwLS: title renders');
  check(errors.length===0,'throwLS: no errors ('+errors.slice(0,3).join(';')+')');
  b2.window.close();

  console.log(failures?('FAILURES: '+failures):'ALL PASS');
  process.exit(failures?1:0);
})().catch(e=>{console.log('FATAL',e);process.exit(1)});
