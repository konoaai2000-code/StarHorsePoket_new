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
(async()=>{
  const url='http://127.0.0.1:18750/index.html';
  let {window,doc}=await boot(url,false);
  await toHome(window,doc);
  console.log('[normal] version:',doc.title);
  const res=window.eval(`(()=>{try{
    const out={};
    // fabricate two hall horses (retired, earnings>=3000) to exercise the tournament
    if(!hallHorses().length){
      const mk=(name,q)=>{const h=JSON.parse(JSON.stringify(state.horses[0]||{}));return h};
      const base=state.retired;
      const src=studs[0];
      for(const [nm,q] of [['テスト殿堂A',105],['テスト殿堂B',88]]){
        base.push({id:'test-'+nm,name:nm,sex:'牡',color:'鹿毛',quality:q,cap:120,earnings:5000,results:[],ancestry:[[],[],[]],parents:[],stats:{speed:q,stamina:q,start:q,power:q,burst:q,temper:q},week:0,spent:0,weight:480,ideal:480,fatigue:0,condition:80,distance:2000,training:0,apt:'芝',line:'テスト系',style:'先行',growth:'普通',trait:'',theories:[]});
      }
    }
    const hall=hallHorses();out.hallCount=hall.length;
    const panel=cupPanel();
    out.stages=(panel.match(/cup-stage/g)||[]).length;
    out.hasYosen3=panel.includes('予選3回戦'),out.hasFinalLabel=panel.includes('優勝馬決定');
    out.hasResult=panel.includes('最終結果');
    out.noFakeTotal=!panel.includes('全体頭数');
    if(hall.length){
      premiumCupTournament();
      out.cupRounds=(state.cupLog||[]).length;
      out.cupRoundNames=(state.cupLog||[]).map(x=>x.round).join('/');
      out.report=state.cupReport;
      out.resultSample=cupHorseResult(hall[0].name);
    }
    return JSON.stringify(out);
  }catch(e){return 'ERR '+e.message}})()`);
  console.log('[cup]',res);
  window.close();
  errors.length=0;
  let b=await boot(url,true);
  await toHome(b.window,b.doc);
  console.log('[throwLS] home ok, errors:',errors.length?errors.slice(0,5):'none');
  b.window.close();
  console.log('[normal] errors:',errors.length?errors.slice(0,5):'none');
  process.exit(0);
})().catch(e=>{console.log('FATAL',e.message);process.exit(1)});
