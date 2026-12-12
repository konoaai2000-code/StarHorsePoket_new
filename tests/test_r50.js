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
  check(html.includes('Ver.4.3.41'),'static: version 4.3.41');
  for(const fn of ['wbcEntryScreen','wbcBuyButton','buyWbcRight','openJockeyScreen','jockeyScreen','jockeyDecide','jockeyClear','riderCareer','riderKanaRow','partnerOverride','partnerTiers','partnerUnlock','partnerTierLabel'])
    check(html.includes('function '+fn),'static: function '+fn);
  check(html.includes('WBC出走権購入'),'static: WBC right purchase button text');
  check(html.includes('主戦騎手にする騎手を選択する画面です'),'static: jockey screen lead');
  check(html.includes('通算成績'),'static: career stats label');
  check(html.includes('ミドリマキバオー')&&html.includes('PARTNER_OVERRIDES'),'static: partner override data');
  check(html.includes('育成を進めると競走馬のパラメータが明らかになっていきます。極秘調教で能力に合った脚質を選びましょう。また、脚質に合った能力を伸ばす調教をしましょう。'),'static: loading tip 脚質 verbatim');
  check(html.includes('厩舎レベルに応じて、レースで馬券にベットできる合計メダル数の上限は増加していきます。初めは10枚ですが、レベル5で100枚に、レベル10以降は10ごとに増加、レベル60では最大30000枚までベット可能となります。'),'static: loading tip ベット上限 verbatim');
  check(!html.includes('100*stableLevel()'),'static: old bet limit formula removed');
  check(css.includes('.load-board')&&css.includes('.wbc-reg-row')&&css.includes('.wbc-buy')&&css.includes('.jockey-wrap')&&css.includes('.jockey-career'),'css: round50 styles');

  const url='http://127.0.0.1:18755/index.html';
  let {window,doc}=await boot(url,false);
  await toHome(window,doc);
  const ev=x=>window.eval(x);
  const click=el=>el?.dispatchEvent(new window.MouseEvent('click',{bubbles:true}));
  const confirmPrompt=async()=>{await wait(60);let n=0;for(let i=0;i<4;i++){const b=doc.querySelector('dialog.owner-question .prompt-actions button.gold');if(!b)break;click(b);n++;await wait(50)}check(n>0,'prompt: confirm button present');await wait(40)};

  // ---------- 馬の準備 ----------
  ev(`(()=>{const h=state.horses[0];h.debutDone=true;h.location='stable';h.week=50;h.fatigue=0;h.entry=null;h.earnings=100000;h.results=[{place:1,grade:'GI',name:'準備GI',at:-10,rider:''}];state.medals=100000;state.progress.gems=5;state.selected=h.id;return h.id})()`);
  const hid=ev('state.horses[0].id');
  check(!!hid,'setup: horse ready');

  // ---------- WBCレースデータ（+版諸元） ----------
  check(ev(`races.find(r=>r.id==='inviteS').distance`)===1000,'wbc data: WBCS 1000m');
  check(ev(`races.find(r=>r.id==='inviteS').apt`)==='芝','wbc data: WBCS 芝');
  check(ev(`races.find(r=>r.id==='wbcC').apt`)==='芝'&&ev(`races.find(r=>r.id==='wbcC').distance`)===2000,'wbc data: WBCC 芝2000m');
  check(ev(`races.find(r=>r.id==='inviteL').distance`)===5000,'wbc data: WBCL 5000m');
  check(ev(`races.find(r=>r.id==='wbcM').distance`)===1600&&ev(`races.find(r=>r.id==='wbcT').distance`)===2400&&ev(`races.find(r=>r.id==='inviteD').apt`)==='ダート','wbc data: WBCM/WBCT/WBCD unchanged');
  check(ev(`races.find(r=>r.id==='swbc').distance`)===2000&&ev(`races.find(r=>r.id==='swbc').apt`)==='芝','wbc data: SWBC 芝2000m');

  // ---------- ベット上限の段階式 ----------
  const setResults=n=>ev(`(()=>{const h=state.horses[0];h.results=Array.from({length:${n}},(_,i)=>({place:2,grade:'OP',name:'x',at:-100+i,rider:''}));return stableLevel()})()`);
  check(setResults(0)===1&&ev('betLimit()')===10,'bet: Lv1 -> 10');
  check(setResults(12)===5&&ev('betLimit()')===100,'bet: Lv5 -> 100');
  check(setResults(27)===10&&ev('betLimit()')===1000,'bet: Lv10 -> 1000 (interpolated band)');
  check(setResults(177)===60&&ev('betLimit()')===30000,'bet: Lv60 -> 30000');
  check(setResults(300)===101&&ev('betLimit()')===30000,'bet: Lv>60 stays 30000');
  ev(`(()=>{const h=state.horses[0];h.results=[{place:1,grade:'GI',name:'準備GI',at:-10,rider:''},{place:1,grade:'招待',name:'準備WBC',at:-9,rider:''}];return 0})()`);

  // ---------- WBC出走登録画面 ----------
  ev('wbcEntryScreen()');
  await wait(60);
  const mc=doc.getElementById('menuContent');
  check(!!mc&&mc.querySelectorAll('.wbc-reg-row').length===7,'wbc screen: 7 category rows (SWBC+WBC6)');
  check(!!mc&&['WBCS','WBCM','WBCC','WBCT','WBCL','WBCD','SWBC'].every(t=>mc.textContent.includes(t)),'wbc screen: all category labels');
  check(!!mc&&mc.querySelectorAll('[data-wbc-reg-due]').length===7,'wbc screen: countdown on every row');
  check(!!mc&&/^\d{2}:\d{2}:\d{2}$/.test(mc.querySelector('[data-wbc-reg-due]')?.textContent||''),'wbc screen: countdown format HH:MM:SS');
  check(!!mc&&mc.querySelectorAll('.wbc-toggle').length===7,'wbc screen: solo toggle on every row');
  check(!!mc&&mc.textContent.includes('芝 1000m')&&mc.textContent.includes('芝 5000m')&&mc.textContent.includes('芝 2000m'),'wbc screen: corrected specs shown');
  // 単独トグル連動：凡例馬ならSWBC枠が使え、prepareEntryのチェックボックス初期値に反映される
  ev(`(()=>{const h=state.horses[0];h.legendOrigin=studs.find(s=>s.source)?.id;wbcSoloPref={};wbcEntryScreen();return singleRemaining(h,races.find(r=>r.id==='swbc'))})()`);
  await wait(40);
  const swbcRow=[...doc.querySelectorAll('.wbc-reg-row')].find(r=>r.textContent.includes('SWBC'));
  const tog=swbcRow?.querySelector('.wbc-toggle');
  check(!!tog&&!tog.disabled,'wbc screen: solo toggle enabled for legend horse (quota>0)');
  click(tog);await wait(40);
  check(ev(`wbcSoloPref['swbc']`)===true,'wbc screen: toggle sets solo preference');
  ev(`prepareEntry('swbc')`);
  await wait(40);
  check(doc.getElementById('soloEntry')?.checked===true,'wbc screen: solo preference reflected in entry checkbox');
  ev(`closeMenu();(()=>{const h=state.horses[0];h.legendOrigin=null;wbcSoloPref={}})()`);

  // ---------- SWBC結果のWBC出走権購入 ----------
  const fakeReplay={grade:'決勝',at:4242};
  check(ev(`wbcBuyButton({grade:'決勝',at:4242},[{own:false,id:'x',name:'a'},{own:true,id:'${hid}',name:'b'}])`).includes('WBC出走権購入'),'buy: button offered when own horse placed 2nd in SWBC');
  check(ev(`wbcBuyButton({grade:'決勝',at:4242},[{own:true,id:'${hid}',name:'b'},{own:false,id:'x',name:'a'}])`)==='','buy: no button when own horse won SWBC');
  const medals0=ev('state.medals'),rights0=ev(`invitationBalance(state.horses[0]).wbc`);
  ev(`buyWbcRight('${hid}',4242)`);
  await confirmPrompt();
  check(ev('state.medals')===medals0-400,'buy: 400 medals deducted (provisional price)');
  check(ev(`state.horses[0].invitesBought`)===1,'buy: invitesBought incremented');
  check(ev(`invitationBalance(state.horses[0]).wbc`)===rights0+1,'buy: WBC right balance +1');
  check(ev(`state.horses[0].purchasedFor`)===4242,'buy: purchasedFor guard recorded');
  check(ev(`wbcBuyButton({grade:'決勝',at:4242},[{own:false,id:'x',name:'a'},{own:true,id:'${hid}',name:'b'}])`)==='','buy: button not offered twice for same race');

  // ---------- 主戦騎手設定画面 ----------
  ev(`(()=>{const h=state.horses[0];h.results=[{place:1,grade:'GI',name:'a',at:-5,rider:riders[2][0]},{place:3,grade:'GII',name:'b',at:-4,rider:riders[2][0]},{place:1,grade:'GIII',name:'c',at:-3,rider:riders[2][0]},{place:2,grade:'GI',name:'d',at:-2,rider:riders[0][0]}];h.regularRider=null;return 0})()`);
  const career=ev('riderCareer(2)');
  check(career.starts===3&&career.wins===2&&career.rate==='66.7','jockey: career computed from records ('+JSON.stringify(career)+')');
  check(ev('riderCareer(5)').starts===0&&ev('riderCareer(5)').rate===null,'jockey: no records -> 0 starts, rate null');
  check(ev('riderKanaRow(0)')==='ハ'&&ev('riderKanaRow(2)')==='サ'&&ev('riderKanaRow(1)')==='マ','jockey: kana rows mapped');
  ev(`openJockeyScreen('detail')`);
  await wait(50);
  const jm=doc.getElementById('menuContent');
  check(!!jm&&jm.querySelectorAll('.jockey-tabs button').length===10,'jockey screen: 10 kana tabs');
  check(!!jm&&jm.textContent.includes('主戦騎手は未設定です'),'jockey screen: unset state shown when no regular rider');
  check(!!jm&&jm.textContent.includes('クリア')&&jm.textContent.includes('決定する'),'jockey screen: clear/decide buttons');
  // タブ切替：ハ行（星野・柊）
  ev(`jockeyTab='ハ';jockeyScreen()`);
  await wait(30);
  const rowsH=[...doc.querySelectorAll('.jockey-row')].map(b=>b.textContent);
  check(rowsH.length===2&&rowsH.some(t=>t.includes('星野'))&&rowsH.some(t=>t.includes('柊')),'jockey screen: ハ tab lists 2 riders');
  ev(`jockeyTab='ワ';jockeyScreen()`);
  await wait(30);
  check(doc.querySelectorAll('.jockey-row').length===0&&doc.getElementById('menuContent').textContent.includes('この行の騎手はいません'),'jockey screen: empty kana row message');
  // 決定する：契約フロー（馬封石1個）
  const gems0=ev('state.progress.gems');
  ev(`jockeyPick=2;jockeyScreen()`);
  await wait(30);
  check(doc.getElementById('menuContent').textContent.includes('通算成績')&&doc.getElementById('menuContent').textContent.includes('勝利数')&&doc.getElementById('menuContent').textContent.includes('2 勝'),'jockey screen: selected rider career shown');
  ev('jockeyDecide()');
  await confirmPrompt();
  check(ev('state.horses[0].regularRider')===2,'jockey: decide contracts rider');
  check(ev('state.progress.gems')===gems0-1,'jockey: 1 gem consumed');
  // クリア：未設定に戻る
  ev(`openJockeyScreen('detail')`);
  await wait(30);
  ev('jockeyClear();jockeyDecide()');
  await wait(50);
  check(ev('state.horses[0].regularRider')===null,'jockey: clear unsets regular rider');

  // ---------- パートナー調教オーバーライド ----------
  const mk=ev(`(()=>{const c=studs.find(s=>s.name==='ミドリマキバオー');return c?c.id:''})()`);
  check(!!mk,'partner: ミドリマキバオー card exists');
  check(ev(`partnerFee(studs.find(s=>s.id==='${mk}'),1)`)===250&&ev(`partnerFee(studs.find(s=>s.id==='${mk}'),2)`)===250,'partner: override fees 250/250');
  check(ev(`partnerTiers(studs.find(s=>s.id==='${mk}')).length`)===2,'partner: override has 2 tiers');
  check(ev(`partnerUnlock(studs.find(s=>s.id==='${mk}'),1)`)===1&&ev(`partnerUnlock(studs.find(s=>s.id==='${mk}'),2)`)===4,'partner: unlock at awake 1 / 4');
  check(ev(`partnerTierLabel(studs.find(s=>s.id==='${mk}'),1,0)`)==='勝負根性・調子回復'&&ev(`partnerTierLabel(studs.find(s=>s.id==='${mk}'),2,0)`)==='勝負根性・気性改善','partner: evidence effect labels');
  check(ev(`partnerFee(studs.find(s=>s.name==='オグリキャップ'),1)`)===15&&ev(`partnerTiers(studs.find(s=>s.name==='オグリキャップ')).length`)===3,'partner: other cards keep 15/30/60 x3 fallback');
  // 開放条件の強制：覚醒0では実施不可、覚醒1で250枚で実施可
  ev(`(()=>{const h=state.horses[0];h.partner='${mk}';h.trainUsed=false;state.progress.cards['${mk}']=1;state.progress.awake['${mk}']=0;state.medals=100000;return 0})()`);
  const mBefore=ev('state.medals');
  ev(`partnerWorkout(true,1)`);await wait(60);
  check(ev('state.horses[0].trainUsed')===false&&ev('state.medals')===mBefore,'partner: locked at awake 0 (no charge, not used)');
  ev(`state.progress.awake['${mk}']=1`);
  ev(`partnerWorkout(true,1)`);
  await confirmPrompt();
  check(ev('state.horses[0].trainUsed')===true,'partner: tier1 runs at awake 1');
  check(ev('state.medals')===mBefore-250,'partner: 250 medals charged');
  ev(`(()=>{const h=state.horses[0];h.trainUsed=false;state.progress.awake['${mk}']=1})()`);
  ev(`partnerWorkout(true,2)`);await wait(60);
  check(ev('state.horses[0].trainUsed')===false,'partner: tier2 still locked at awake 1 (needs 4)');

  // ---------- ローディングTips ----------
  ev('showLoading()');
  await wait(30);
  const veil=doc.getElementById('loadVeil');
  check(!!veil&&!!veil.querySelector('.load-board'),'loading: chalkboard rendered');
  check(!!veil&&(veil.textContent.includes('競走馬の脚質')||veil.textContent.includes('馬券のベット上限')),'loading: a confirmed tip is shown');
  check(!!veil&&veil.textContent.includes('NOW LOADING'),'loading: NOW LOADING kept');
  check(ev('LOAD_TIPS.length')===2,'loading: exactly the 2 evidence tips');

  // ---------- localStorage例外環境 ----------
  errors.length=0;
  const b2=await boot(url,true);
  await toHome(b2.window,b2.doc);
  check(!!b2.doc.querySelector('.shp-title')||!!b2.doc.getElementById('titleOverlay'),'throwLS: title renders');
  check(errors.length===0,'throwLS: no errors ('+errors.join(';')+')');

  console.log(failures?('FAILURES: '+failures):'ALL PASS');
  process.exit(failures?1:0);
})().catch(e=>{console.error(e);process.exit(2)});
