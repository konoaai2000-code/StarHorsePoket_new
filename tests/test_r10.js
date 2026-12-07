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
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const url='http://127.0.0.1:18749/index.html';
  let {window,doc}=await boot(url,false);
  await toHome(window,doc);
  console.log('[normal] version:',doc.title);
  const setup=window.eval(`(()=>{try{
    state.medals=999999;
    const lots=auctionLots();joinAuction(lots[0].i);
    return JSON.stringify({joined:!!auctionBid,base:auctionBid.price,busy:auctionBid.busy});
  }catch(e){return 'ERR '+e.message}})()`);
  console.log('[auction join]',setup);
  await sleep(3500); // opening NPC escalation (max 3 ticks * ~1.2s)
  const mid=window.eval(`(()=>{try{
    const dlg=document.getElementById('menuDialog');
    return JSON.stringify({price:auctionBid?.price,leader:auctionBid?.leader,busy:auctionBid?.busy,log:(auctionBid?.log||[]).length,hasStage:dlg.innerHTML.includes('bid-stage'),hasHands:dlg.innerHTML.includes('hand100')&&dlg.innerHTML.includes('hand1000'),hasNow:dlg.innerHTML.includes('現在の価格')});
  }catch(e){return 'ERR '+e.message}})()`);
  console.log('[auction after opening]',mid);
  // player bids; NPC counters; eventually sold or npc leads
  for(let i=0;i<6;i++){
    const st=window.eval(`(()=>{if(!auctionBid)return 'done';if(auctionBid.sold)return 'sold';if(!auctionBid.busy&&auctionBid.leader!=='player'){bidAuction(1000);return 'bid'}return 'wait'})()`);
    if(st==='done'||st==='sold')break;
    await sleep(4500);
  }
  await sleep(2500);
  const fin=window.eval(`(()=>JSON.stringify({bid:auctionBid?{price:auctionBid.price,sold:!!auctionBid.sold,leader:auctionBid.leader}:null,soldList:state.progress.auctionSold}))()`);
  console.log('[auction final]',fin);
  window.close();
  errors.length=0;
  let b=await boot(url,true);
  await toHome(b.window,b.doc);
  console.log('[throwLS] home ok, errors:',errors.length?errors.slice(0,5):'none');
  b.window.close();
  console.log('[normal] errors:',errors.length?errors.slice(0,5):'none');
  process.exit(0);
})().catch(e=>{console.log('FATAL',e.message);process.exit(1)});
