const fs=require('fs');
const {JSDOM}=require('/tmp/node_modules/jsdom');
const errors=[];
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
const fails=[];
function check(cond,msg){if(!cond)fails.push(msg)}
(async()=>{
  const url='http://127.0.0.1:18753/index.html';
  const css=fs.readFileSync('assets/css/game.css','utf8');
  const care=['t0','t1','t2','t3','t4','t5','t6','t7','t8','twood','tspa','tsecret','tpartner','f0','f1','f2','f3','f4','f5','f6','ffeast'];
  for(const n of care)check(new RegExp(`\\.ico-care-${n}\\{background-image:url\\("data:image/webp;base64,`).test(css),`css missing .ico-care-${n}`);
  const crops=['apple','orange','lemon','banana','strawberry','grape','juiceMix','juiceBerry','peach','mango','durian','mangosteen'];
  for(const n of crops)check(css.includes(`.ico-crop-${n}{background-image:url("data:image/webp;base64,`),`css missing .ico-crop-${n}`);
  check(/\.ico-lock\{background-image:url\("data:image\/webp;base64,/.test(css),'css missing .ico-lock');
  for(const n of ['sire','dam','event','ticket','normal','daily','acc'])
    check(new RegExp(`\\.gacha-banner\\.b-${n}\\{background-image:linear-gradient`).test(css)&&css.includes(`banner`),`css missing gacha banner ${n}`);
  check(/\.gacha-banner\.b-sire\{[^}]*data:image\/webp/.test(css),'gacha banner sire not data uri');
  check(/p\.sec-bubble:before/.test(css),'sec-bubble tail rule missing');
  const html=fs.readFileSync('index.html','utf8');
  check(html.includes("t0:'ico-care-t0'")&&html.includes("ffeast:'ico-care-ffeast'"),'careIco map missing');
  check(html.includes('ico-crop-${id}'),'farm grid crop icon usage missing');
  check(!html.includes('🔒'),'lock emoji remains');
  check(!html.includes('🐴'),'horse emoji remains on title');
  check(html.includes('Ver.4.3.40'),'version not 4.3.40');

  for(const throwLS of [false,true]){
    errors.length=0;
    const {window,doc}=await boot(url,throwLS);
    // タイトル：お知らせアイコン
    check(!!doc.querySelector('.shp-news-icon .ui-ico.ico-news'),'title news icon missing throwLS='+throwLS);
    await toHome(window,doc);
    check(!!doc.querySelector('.catalog-home'),'home not rendered throwLS='+throwLS);
    check(window.eval('state.horses.length')>0,'no starter horse');
    // 調教ルーム：タイルにフラットアイコン
    window.eval("careRoom('train')");
    await new Promise(r=>setTimeout(r,300));
    for(const n of ['t0','t1','t2','t3','t4'])
      check(!!doc.querySelector(`.care-tile .ui-ico.ico-care-${n}`),`train tile missing ico-care-${n} throwLS=`+throwLS);
    check(!!doc.querySelector('.care-picture .ui-ico.ico-care-t0'),'care picture icon missing');
    check(!doc.querySelector('.care-tile img.asset-icon'),'care tile still uses beige picture img');
    // 飼葉ルーム（通常タブ）
    window.eval("careRoom('feed')");
    await new Promise(r=>setTimeout(r,300));
    // 通常タブのトレイ構成は [0,1,4,5,6,3]（トマト=2 は季節枠で既定トレイ外：従来仕様）
    for(const n of ['f0','f1','f4','f5','f6','f3'])
      check(!!doc.querySelector(`.care-tile .ui-ico.ico-care-${n}`),`feed tile missing ico-care-${n} throwLS=`+throwLS);
    // 飼葉ルーム（農園タブ）：作物アイコン
    window.eval("careRoom('feed','農園')");
    await new Promise(r=>setTimeout(r,300));
    check(!!doc.querySelector('.care-tile .ui-ico.ico-crop-apple'),'farm tab apple icon missing');
    check(!!doc.querySelector('.care-tile .ui-ico.ico-crop-mangosteen'),'farm tab mangosteen icon missing');
    // 農園画面：作物グリッドとジュース
    window.eval("homeInfo('farm')");
    await new Promise(r=>setTimeout(r,300));
    check(doc.querySelectorAll('.crop-cell .ui-ico').length===12,'crop grid icons = '+doc.querySelectorAll('.crop-cell .ui-ico').length);
    check(!!doc.querySelector('.juice-row .ui-ico.ico-crop-juiceMix'),'juice icon missing');
    // ガチャ：バナー背景
    window.eval("homeInfo('gacha')");
    await new Promise(r=>setTimeout(r,300));
    const banner=doc.querySelector('.gacha-banner.b-sire');
    check(!!banner,'gacha sire banner missing');
    if(banner){const bg=window.getComputedStyle(banner).backgroundImage;check(bg.includes('data:image/webp'),'gacha banner bg not data uri: '+bg.slice(0,80))}
    check(errors.length===0,'window errors: '+errors.join(' | '));
    window.close();
  }
  if(fails.length){console.log('FAIL');fails.forEach(f=>console.log(' -',f));process.exit(1)}
  console.log('test_r28 ALL PASS');
})();
