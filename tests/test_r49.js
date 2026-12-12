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
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const html=fs.readFileSync(__dirname+'/../index.html','utf8');
  const css=fs.readFileSync(__dirname+'/../assets/css/game.css','utf8');
  // ---------- static ----------
  check(html.includes('Ver.4.3.41'),'static: version 4.3.40');
  for(const fn of ['showStableLvUp','suggestNextRace','confirmNextSuggest','cancelNextSuggest','accessoryScreen','accOpen','accDecide','accPreview'])
    check(html.includes('function '+fn),'static: function '+fn);
  check(html.includes('厩舎レベルUP！'),'static: level-up overlay text');
  check(html.includes('pendingStableLvUp'),'static: pending level-up state');
  check(html.includes('次走は')&&html.includes('出走しましょう'),'static: next-race modal wording');
  check(!html.includes("facilityView('nextSuggest'"),'static: old nextSuggest panel removed');
  check(html.includes('競走馬に装着するアクセサリの設定を行います'),'static: accessory screen lead');
  for(const cat of ['メンコ','ブリンカー・パシファイヤー','シャドーロール','チークピーシーズ','頭絡','たてがみ','バンテージ'])
    check(html.includes("'"+cat+"'")||html.includes(cat),'static: accessory category '+cat);
  for(const btn of ['元に戻す','クリア','秘書におまかせ','決定する'])
    check(html.includes(btn),'static: accessory button '+btn);
  check(css.includes('.stable-lvup')&&css.includes('.lv-old')&&css.includes('.lv-new'),'css: level-up overlay styles');
  check(css.includes('.next-suggest')&&css.includes('.ns-register')&&css.includes('.ns-cancel'),'css: next-suggest modal styles');
  check(css.includes('.acc-wrap')&&css.includes('.acc-grid')&&css.includes('.acc-tabs')&&css.includes('.acc-tack'),'css: accessory screen styles');

  const url='http://127.0.0.1:18754/index.html';
  let {window,doc}=await boot(url,false);
  await toHome(window,doc);
  const ev=x=>window.eval(x);
  const click=el=>el?.dispatchEvent(new window.MouseEvent('click',{bubbles:true}));

  // ---------- 馬の準備 ----------
  ev(`(()=>{const h=state.horses[0];h.debutDone=true;h.location='stable';h.week=50;h.fatigue=0;h.entry=null;h.results=[{place:1,grade:'GI',name:'準備GI',at:-10}];state.medals=100000;state.selected=h.id;return h.id})()`);
  const hid=ev('state.horses[0].id');

  // ---------- 次走提案モーダル ----------
  ev(`lastReplay={grade:'GI',name:'準備レース',at:state.clock,finish:[{own:true,id:'${hid}',name:state.horses[0].name}]}`);
  ev('suggestNextRace()');
  await wait(80);
  let modal=doc.getElementById('nextSuggestModal');
  check(!!modal,'suggest: modal opens over result screen');
  check(!!modal&&modal.textContent.includes('次走は')&&modal.textContent.includes('出走しましょう'),'suggest: modal wording 次走は〜に出走しましょう');
  check(!!modal&&modal.textContent.includes('登録する')&&modal.textContent.includes('やめる'),'suggest: register/cancel buttons');
  const pick1=ev('nextSuggestPick');
  check(!!pick1&&pick1.fee===ev(`entryFee(races.find(r=>r.id==='${pick1?pick1.raceId:''}')?.grade,races.find(r=>r.id==='${pick1?pick1.raceId:''}'))`),'suggest: fee matches entryFee ('+JSON.stringify(pick1)+')');
  check(!!modal&&modal.textContent.includes('× '+pick1.fee),'suggest: fee shown on register button');
  const medals0=ev('state.medals');
  click(modal?.querySelector('.ns-cancel'));
  await wait(50);
  check(!doc.getElementById('nextSuggestModal'),'suggest: やめる closes modal');
  check(ev('state.horses[0].entry')===null&&ev('state.medals')===medals0,'suggest: cancel registers nothing, medals unchanged');
  ev('suggestNextRace()');
  await wait(80);
  modal=doc.getElementById('nextSuggestModal');
  const pick2=ev('nextSuggestPick');
  click(modal?.querySelector('.ns-register'));
  await wait(80);
  check(ev('state.horses[0].entry')?.id===pick2.raceId,'suggest: register completes entry on the spot');
  check(ev('state.medals')===medals0-pick2.fee,'suggest: fee deducted ('+pick2.fee+')');
  check(!doc.getElementById('nextSuggestModal'),'suggest: modal closed after register');
  ev('state.horses[0].entry=null;state.medals=100000');

  // ---------- 厩舎レベルUP演出 ----------
  ev(`(()=>{const h=state.horses[0];h.results=[{place:3,grade:'OP',name:'a',at:-20},{place:2,grade:'OP',name:'b',at:-19}];pendingStableLvUp=null;return stableLevel()})()`);
  check(ev('stableLevel()')===1,'lvup: setup level 1 (2 results)');
  ev(`(()=>{const h=state.horses[0];const race=races.find(r=>r.grade==='GI'&&r.id!=='debut');const replay=simulateRace(race,[h],state.clock);applyRace(replay,[h],race);return replay.at})()`);
  check(ev('state.horses[0].results.length')===3,'lvup: result recorded');
  check(ev('stableLevel()')===2,'lvup: level rose to 2');
  const pend=ev('pendingStableLvUp');
  check(!!pend&&pend.from===1&&pend.to===2,'lvup: pending {from:1,to:2} ('+JSON.stringify(pend)+')');
  const rd=doc.getElementById('raceDialog');
  rd.showModal();
  // フィナーレ未完了の間は出ない
  const fakeFin=doc.createElement('div');fakeFin.id='raceFinale';rd.appendChild(fakeFin);
  ev('showStableLvUp()');
  await wait(60);
  check(!doc.getElementById('stableLvUp'),'lvup: waits while finale not done');
  fakeFin.classList.add('done');
  await wait(700);
  const lvov=doc.getElementById('stableLvUp');
  check(!!lvov,'lvup: overlay appears after finale done');
  check(!!lvov&&lvov.textContent.includes('厩舎レベルUP！')&&lvov.textContent.includes('Lv1')&&lvov.textContent.includes('Lv2'),'lvup: overlay shows Lv1 ⇒ Lv2');
  check(!!lvov&&!!lvov.querySelector('.lv-old')&&!!lvov.querySelector('.lv-new'),'lvup: old/new Lv styled spans');
  check(ev('pendingStableLvUp')===null,'lvup: pending consumed');
  click(lvov);
  check(!doc.getElementById('stableLvUp'),'lvup: tap closes overlay');
  fakeFin.remove();
  // レベルが上がらないレースでは出ない
  ev(`(()=>{const h=state.horses[0];const race=races.find(r=>r.grade==='GI'&&r.id!=='debut');const replay=simulateRace(race,[h],state.clock);applyRace(replay,[h],race)})()`);
  check(ev('state.horses[0].results.length')===4&&ev('stableLevel()')===2,'lvup: still level 2 at 4 results');
  check(ev('pendingStableLvUp')===null,'lvup: no pending when level unchanged');
  rd.close();

  // ---------- アクセサリ設定画面 ----------
  ev(`(()=>{const h=state.horses[0];h.tack=0;state.progress.gear=[1,3];state.selected=h.id})()`);
  ev('accOpen()');
  await wait(60);
  const mc=doc.getElementById('menuContent');
  check(mc.textContent.includes('アクセサリの設定を行います'),'acc: lead text');
  check(mc.textContent.includes('アクセサリ名：')&&mc.textContent.includes('標準の頭絡'),'acc: selected name shown');
  for(const cat of ['メンコ','ブリンカー','シャドーロール','チークピーシーズ','頭絡','たてがみ','バンテージ'])
    check(mc.textContent.includes(cat),'acc: tab '+cat);
  for(const btn of ['元に戻す','クリア','秘書におまかせ','決定する'])
    check(mc.textContent.includes(btn),'acc: button '+btn);
  check(!!mc.querySelector('.acc-preview'),'acc: head preview present');
  let cells=[...mc.querySelectorAll('.acc-cell')];
  check(cells.length===4,'acc: tack grid has 4 cells (標準+3色)');
  check(cells[2].disabled&&cells[2].textContent.includes('未所持'),'acc: unowned tack disabled');
  check(!cells[0].disabled&&!cells[1].disabled&&!cells[3].disabled,'acc: owned tack selectable');
  click(cells[3]);
  await wait(60);
  check(ev('accPick')===3,'acc: pick gold tack');
  check(doc.getElementById('menuContent').textContent.includes('金の頭絡'),'acc: name updates to 金の頭絡');
  const stroke=doc.querySelector('.acc-preview .acc-tack path')?.getAttribute('stroke');
  check(stroke==='#dcb755','acc: preview overlay uses tack color ('+stroke+')');
  ev('accClear()');
  check(ev('accPick')===0,'acc: クリア resets pick to 標準');
  ev('accAuto()');
  check([0,1,3].includes(ev('accPick'))&&ev('accCat')==='tack','acc: 秘書におまかせ picks an owned tack');
  ev('accPick=1;accessoryScreen();accReset()');
  check(ev('accPick')===0,'acc: 元に戻す restores equipped value');
  const menkoTab=[...doc.querySelectorAll('.acc-tabs button')].find(b=>b.textContent.trim()==='メンコ');
  click(menkoTab);
  await wait(60);
  check(ev('accCat')==='menko','acc: category switches to メンコ');
  check(doc.getElementById('menuContent').textContent.includes('所持しているアクセサリがありません'),'acc: empty category shows no-items state');
  const tackTab=[...doc.querySelectorAll('.acc-tabs button')].find(b=>b.textContent.trim()==='頭絡');
  click(tackTab);
  await wait(60);
  cells=[...doc.querySelectorAll('.acc-cell')];
  click(cells[3]);
  await wait(40);
  ev('accDecide()');
  check(ev('state.horses[0].tack')===3,'acc: 決定する applies tack to horse');
  check(!doc.getElementById('menuDialog').open,'acc: decide closes the screen');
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
