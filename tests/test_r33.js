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
  // --- static CSS checks: home .program rule must be scoped, Round33 guards present ---
  const css=fs.readFileSync(__dirname+'/../assets/css/game.css','utf8');
  check(css.includes('.home-screen .program{'),'css: home .program rule scoped to .home-screen');
  check(!/(^|[}\n])\.program\{[^}]*1\.6cqw/.test(css),'css: no bare .program rule with cqw font-size remains');
  check(css.includes('.top-program .program{'),'css: stable band guard rule exists');
  check(/\.top-program \.program\{[^}]*white-space:nowrap[^}]*text-overflow:ellipsis/.test(css),'css: band is single-line with ellipsis');
  check(/\.top-program\{[^}]*overflow:hidden/.test(css),'css: .top-program clips overflow');

  const url='http://127.0.0.1:18753/index.html';
  let {window,doc}=await boot(url,false);
  await toHome(window,doc);
  const ev=x=>window.eval(x);

  // --- stable screen band exists ---
  ev(`go('stable')`);
  await new Promise(r=>setTimeout(r,300));
  check(!!doc.querySelector('.top-program .program'),'stable: program band rendered');
  check(!!doc.querySelector('.top-program .weekbox'),'stable: weekbox rendered');

  // --- (1) stale pending flag outside the week chain: dropped, never shown ---
  let out=ev(`(()=>{programSplashPending=true;afterWeekReports();return {shown:!!document.querySelector('.program-splash'),flag:programSplashPending}})()`);
  check(!out.shown&&out.flag===false,'splash: stale flag dropped without showing (completeTripNow path)');

  // --- (2) week chain with no queued reports: splash shows exactly once, timer armed ---
  out=ev(`(()=>{state.jackpots=[];state.tripReports=[];programSplashPending=true;afterWeekReports(true);const els=document.querySelectorAll('.program-splash');return {n:els.length,flag:programSplashPending,timer:programSplashTimer!==null,items:els[0]?.querySelectorAll('li').length||0,prog:currentProgram().length}})()`);
  if(out.prog>0){
    check(out.n===1&&out.flag===false,'splash: shown once in week chain, flag consumed');
    check(out.timer,'splash: auto-dismiss timer armed');
    check(out.items===out.prog,'splash: lists all races of the week');
  }else{
    check(out.n===0&&out.flag===false,'splash: no races -> not shown, flag consumed');
  }

  // --- (3) backdrop tap closes it ---
  if(doc.querySelector('.program-splash')){
    const ov=doc.querySelector('.program-splash');
    ov.dispatchEvent(new window.MouseEvent('click',{bubbles:true}));
    check(!doc.querySelector('.program-splash'),'splash: backdrop tap closes');
  }

  // --- (4) re-show, inner tap does NOT close, button closes ---
  ev(`programSplash()`);
  const ov2=doc.querySelector('.program-splash');
  if(ov2){
    ov2.querySelector('.ps-inner').dispatchEvent(new window.MouseEvent('click',{bubbles:true}));
    check(!!doc.querySelector('.program-splash'),'splash: inner tap does not close');
    ov2.querySelector('button.gold').dispatchEvent(new window.MouseEvent('click',{bubbles:true}));
    check(!doc.querySelector('.program-splash'),'splash: confirm button closes');
  }else check(false,'splash: re-show for button test');

  // --- (5) render() removes a stale splash (never survives screen transitions) ---
  ev(`programSplash()`);
  check(!!doc.querySelector('.program-splash'),'splash: shown before render test');
  ev(`render()`);
  check(!doc.querySelector('.program-splash'),'splash: render() removes stale splash');

  // --- (6) reports take priority: with a jackpot queued the splash is suppressed and flag consumed ---
  out=ev(`(()=>{state.jackpots=[{stage:'EXCELLENT',amount:100}];programSplashPending=true;afterWeekReports(true);return {shown:!!document.querySelector('.program-splash'),flag:programSplashPending,jackpots:state.jackpots.length}})()`);
  check(!out.shown&&out.flag===false&&out.jackpots===0,'splash: suppressed when a report is queued (round19 design), jackpot consumed');
  ev(`closeMenu()`);

  // --- (7) full flow: week dialog -> confirm -> advance -> splash appears right after, close, detail screen clean ---
  ev(`(()=>{const h=state.horses[0];if(h){h.debutDone=true;h.location='stable';h.trainUsed=false;h.feedUsed=false;state.selected=h.id}state.jackpots=[];state.tripReports=[];weekDialog()})()`);
  await new Promise(r=>setTimeout(r,200));
  ev(`confirmWeekAdvance()`);
  await new Promise(r=>setTimeout(r,500));
  const afterAdv=ev(`(()=>({splash:!!document.querySelector('.program-splash'),tab:state.tab}))()`);
  console.log('[advance]',JSON.stringify(afterAdv));
  if(afterAdv.splash){
    doc.querySelector('.program-splash button.gold').dispatchEvent(new window.MouseEvent('click',{bubbles:true}));
    await new Promise(r=>setTimeout(r,100));
  }
  check(!doc.querySelector('.program-splash'),'flow: no splash remains after week advance flow');
  ev(`go('stable');openMenu('detail')`);
  await new Promise(r=>setTimeout(r,300));
  check(!doc.querySelector('.program-splash'),'flow: detail screen has no splash overlay');
  check(errors.length===0,'normal env: no page errors '+(errors.length?JSON.stringify(errors.slice(0,5)):''));
  window.close();

  // --- throwing localStorage environment ---
  errors.length=0;
  let b=await boot(url,true);
  await toHome(b.window,b.doc);
  check(!!b.doc.querySelector('.catalog-home,.home-screen'),'throwLS: reached home');
  const out2=b.window.eval(`(()=>{programSplashPending=true;afterWeekReports(true);const s=!!document.querySelector('.program-splash');closeProgramSplash();return {s,left:!!document.querySelector('.program-splash')}})()`);
  check(!out2.left,'throwLS: splash closes cleanly');
  check(errors.length===0,'throwLS: no page errors '+(errors.length?JSON.stringify(errors.slice(0,5)):''));
  b.window.close();

  console.log(failures?('RESULT: '+failures+' FAILURES'):'RESULT: ALL PASS');
  process.exit(failures?1:0);
})().catch(e=>{console.log('FATAL',e.message);process.exit(1)});
