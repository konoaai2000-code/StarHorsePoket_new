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
  // ---- ソースレベルの素材確認：全 .ico-* クラスがデータURIを持つこと ----
  const css=fs.readFileSync('assets/css/game.css','utf8');
  const icons=['farm','shrine','auction','ticket','desk','news','gift','medal','cap','carrot','hall','celeb','office','heart','book','gem','owner','barn','itembox','shop','friend','exchange','tools','hand','charm','new','title'];
  for(const n of icons)check(new RegExp(`\\.ico-${n}\\{background-image:url\\("data:image/webp;base64,`).test(css),`css missing data uri .ico-${n}`);
  check(/\.tex-pink,.confirm-produce,.breed-confirm button\.gold\{background-image:url\("data:image\/webp;base64,/.test(css),'pink texture rule missing');
  const html=fs.readFileSync('index.html','utf8');
  for(const frag of ['ui-ico ico-farm','ui-ico ico-shrine','ui-ico ico-auction','ui-ico ico-ticket','ui-ico ico-desk','ui-ico ico-news','ui-ico ico-gift','ui-ico ico-cap','ui-ico ico-carrot','ui-ico ico-hall','ui-ico ico-celeb','ui-ico ico-office','ui-ico ico-medal','ui-ico ico-gem','ui-ico ico-heart','ui-ico ico-book','ui-ico ico-new','ui-ico ico-title'])
    check(html.includes(frag),`index.html missing usage ${frag}`);
  check(!html.includes('<span>🌱</span>')&&!html.includes('<span class="icon">🏇</span>')&&!html.includes('<span class="icon">🥕</span>'),'emoji leftovers in main buttons');

  for(const throwLS of [false,true]){
    errors.length=0;
    const {window,doc}=await boot(url,throwLS);
    await toHome(window,doc);
    check(!!doc.querySelector('.catalog-home'),'home not rendered throwLS='+throwLS);
    // ホーム：施設ショートカット5アイコン
    for(const n of ['farm','shrine','auction','ticket','desk'])
      check(!!doc.querySelector(`.home-icons .ui-ico.ico-${n}`),`home-icons missing ${n}`);
    // 施設ピン3アイコン
    for(const n of ['hall','celeb','office'])
      check(!!doc.querySelector(`.map-pin .ui-ico.ico-${n}`),`map-pin missing ${n}`);
    // ショートカット（お知らせ/プレゼント）
    check(!!doc.querySelector('.map-shortcuts .ui-ico.ico-news'),'shortcuts news icon missing');
    check(!!doc.querySelector('.map-shortcuts .ui-ico.ico-gift'),'shortcuts gift icon missing');
    // フッターのメダル/馬封石アイコン
    check(!!doc.querySelector('.catalog-home footer .ui-ico.ico-medal'),'footer medal icon missing');
    check(!!doc.querySelector('.catalog-home footer .ui-ico.ico-gem'),'footer gem icon missing');
    // computed style にデータURIが届いていること
    const el=doc.querySelector('.home-icons .ui-ico.ico-farm');
    if(el){const bg=window.getComputedStyle(el).backgroundImage;check(bg.includes('data:image/webp'),'computed bg not data uri: '+bg.slice(0,60))}
    // 事務所グリッド：13アイコン
    window.eval("showExtra('office')");
    await new Promise(r=>setTimeout(r,300));
    const officeIcons=doc.querySelectorAll('.office-grid .ui-ico');
    check(officeIcons.length===13,'office grid icons = '+officeIcons.length);
    check(errors.length===0,'window errors: '+errors.join(' | '));
    window.close();
  }
  if(fails.length){console.log('FAIL');fails.forEach(f=>console.log(' -',f));process.exit(1)}
  console.log('test_r25 ALL PASS');
})();
