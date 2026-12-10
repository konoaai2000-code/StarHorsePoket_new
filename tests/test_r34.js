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
  check(html.includes('Ver.4.3.36'),'static: version 4.3.36');
  check(html.includes("steady:['堅実のお守り'"),'static: steady charm defined');
  check(html.includes("ippatsu:['一発のお守り'"),'static: ippatsu charm defined');
  check(html.includes('forcedInherit'),'static: forcedInherit wiring');
  check(html.includes('buyCharmPack'),'static: charm pack function');
  check(html.includes('特別パックA')&&html.includes('特別パックB'),'static: charm packs A/B');
  check(html.includes('馬券の購入方法を選んでください'),'static: bet method heading');
  check(html.includes('WINLIMIT'),'static: WINLIMIT note');
  check(html.includes('レースリプレイ')&&html.includes('replayLastRace'),'static: replay button');
  check(html.includes('チャレンジ達成！')&&html.includes('showChallengeSplash'),'static: challenge splash');
  check(html.includes('checkChallenges(true)'),'static: race path queues splash');
  check(html.includes('所持枠拡張')&&html.includes('expandFarmCap'),'static: farm expansion');
  check(html.includes('wbcPanel')&&html.includes('締切まで あと'),'static: wbc panel');
  check(css.includes('.ico-gem-rainbow')&&css.includes('data:image/webp'),'css: rainbow gem data URI');
  check(css.includes('.challenge-splash')&&css.includes('.gem-card'),'css: splash styles');
  check(css.includes('.method-kind'),'css: method kind buttons');
  check(css.includes('.wbc-panel')&&css.includes('.wbc-tag'),'css: wbc styles');

  const url='http://127.0.0.1:18753/index.html';
  let {window,doc}=await boot(url,false);
  await toHome(window,doc);
  const ev=x=>window.eval(x);
  ev('askOwner=async()=>true');

  // ---------- Round 34: charms ----------
  check(ev('Object.keys(charmTypes).length')===14,'charms: 14 types total (12 + steady/ippatsu)');
  check(ev('state.progress.inventory.steady')===0&&ev('state.progress.inventory.ippatsu')===0,'charms: new inventory keys default to 0');
  check(ev("inheritType({forcedInherit:'一発型',quality:50},{quality:50})")==='一発型','charms: forcedInherit wins in inheritType');
  check(ev("inheritType({quality:80},{quality:80})")==='堅実型','charms: base inheritType unchanged');
  ev('state.medals=10000');
  await ev("buyCharmPack('B')");
  check(ev('state.progress.inventory.quality')>=5&&ev('state.progress.inventory.steady')===5&&ev('state.progress.inventory.ippatsu')===5,'pack B: +5 each of quality/steady/ippatsu');
  check(ev('state.medals')===8500,'pack B: 1500 medals spent');
  const prod=ev(`(()=>{const base=state.horses[0]||state.retired[0];if(!base)return {err:'no-base'};
    const a={...base,id:'tsire34',sex:'牡',quality:80,trait:null};const b={...base,id:'tdam34',sex:'牝',quality:80,trait:null};
    state.progress.inventory.steady=1;charmPick='steady';charmCount=1;const before=state.horses.length;
    try{produce(a,b,0)}catch(e){return {err:String(e&&e.message||e)}}
    const f=state.horses[state.horses.length-1];
    return {grew:state.horses.length===before+1,forced:f&&f.forcedInherit,via:f?inheritType(f,{quality:30}):'',inv:state.progress.inventory.steady}})()`);
  check(!prod.err,'produce with steady charm runs '+(prod.err||''));
  check(prod.grew&&prod.forced==='堅実型','produce: foal carries forcedInherit=堅実型');
  check(prod.via==='堅実型','produce: foal as parent yields 堅実型 pairings');
  check(prod.inv===0,'produce: steady charm consumed');

  // ---------- Round 35: challenge splash + replay ----------
  ev("challengeSplashQueue=['初出走','初勝利'];showChallengeSplash()");
  const splash=doc.querySelector('#challengeSplash');
  check(!!splash,'splash: overlay shown');
  check(splash&&splash.textContent.includes('チャレンジ達成！')&&splash.textContent.includes('初勝利'),'splash: title + challenge names');
  check(splash&&splash.querySelectorAll('.gem-card').length===2,'splash: 2 gem cards');
  check(splash&&!!splash.querySelector('.ico-gem-rainbow'),'splash: rainbow gem icon used');
  splash?.dispatchEvent(new window.MouseEvent('click',{bubbles:true}));
  check(!doc.querySelector('#challengeSplash'),'splash: click dismisses');
  check(ev('challengeSplashQueue.length')===0,'splash: queue cleared');
  let replayErr='';
  try{ev('lastReplay=null;replayLastRace()')}catch(e){replayErr=String(e&&e.message||e)}
  check(!replayErr,'replay: no-op without lastReplay');

  // ---------- Round 36: betting method screen ----------
  ev("for(let w=0;w<52&&!document.querySelector('.method-kind');w++){state.clock=w;showExtra('predict')}");
  check(!!doc.querySelector('.method-kind'),'bet: method screen rendered');
  check(doc.querySelectorAll('.method-kind').length===5,'bet: 5 big kind buttons');
  const modes=[...doc.querySelectorAll('.mode-tiles button')].map(b=>b.textContent.trim());
  check(modes.length===4&&modes.includes('特殊'),'bet: 4 modes incl 特殊 (got '+modes.join('/')+')');
  ev("pickTipMode('特殊')");
  check(ev('state.tipMode')==='特殊','bet: mode set to 特殊');
  check(ev('TIP_SPECIAL.includes(state.tipKind)')===true,'bet: 特殊 switches kind to special group');
  ev("pickTipMode('通常')");
  check(ev('state.tipMode')==='通常','bet: mode back to 通常');

  // ---------- Round 37: WBC countdown panel ----------
  const wbc=ev(`(()=>{const h=current();if(!h)return {err:'no-horse'};const r=races.find(x=>x.grade==='招待');if(!r)return {err:'no-wbc-race'};
    h.entry={id:r.id,at:state.clock+2,fee:0};render();
    return {panel:!!document.querySelector('.wbc-panel'),cd:document.querySelector('#wbcCd')?.textContent||'',due:(h.entry.rtDue||0)>Date.now(),tag:wbcTag(h)}})()`);
  check(!wbc.err,'wbc: setup '+(wbc.err||''));
  check(wbc.panel,'wbc: panel on stable screen');
  check(/^\d{2}:\d{2}:\d{2}$/.test(wbc.cd),'wbc: countdown HH:MM:SS ('+wbc.cd+')');
  check(wbc.due,'wbc: rtDue anchored in future');
  check((wbc.tag||'').includes('WBC出走'),'wbc: roster tag');
  ev('current().entry=null;render()');
  check(!doc.querySelector('.wbc-panel'),'wbc: panel removed when entry cleared');

  // ---------- Round 37: farm ----------
  ev("homeInfo('farm')");
  await new Promise(r=>setTimeout(r,200));
  check(doc.body.textContent.includes('所持枠拡張'),'farm: expansion button present');
  check(doc.body.textContent.includes('ジュース作成'),'farm: juice section present');
  check(ev('farmCap()')===99,'farm: default cap 99');
  ev('state.medals=10000');
  await ev('expandFarmCap()');
  check(ev('farmCap()')===199,'farm: cap expanded to 199');
  check(ev('state.progress.farmCap')===199,'farm: farmCap stored in progress');

  // ---------- throwing localStorage environment ----------
  const before=errors.length;
  let s=await boot(url,true);
  await toHome(s.window,s.doc);
  s.window.eval("go('stable')");
  await new Promise(r=>setTimeout(r,300));
  check(!!s.doc.querySelector('.stable-screen'),'throwLS: stable renders');
  check(errors.length===before,'throwLS: no new window errors ('+errors.slice(before).join('; ')+')');

  check(errors.length===0,'no window errors overall: '+errors.join('; '));
  console.log(failures?('FAILURES: '+failures):'ALL PASS');
  process.exit(failures?1:0);
})().catch(e=>{console.error('FATAL',e);process.exit(2)});
