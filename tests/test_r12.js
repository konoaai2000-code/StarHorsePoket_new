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
  const url='http://127.0.0.1:18751/index.html';
  let {window,doc}=await boot(url,false);
  await toHome(window,doc);
  console.log('[normal] version:',doc.title,'| leftover 4.3.9:',doc.documentElement.innerHTML.includes('4.3.9'));
  const res=window.eval(`(()=>{try{
    const h=state.horses[0];if(!h)return 'no horse';
    h.debutDone=true;
    const realCourse=(races.find(r=>r.course)?.course)||'東京';
    const realCourse2=(races.find(r=>r.course&&r.course!==realCourse)?.course)||'京都';
    h.results=[{place:1,course:realCourse},{place:2,course:realCourse},{place:1,course:realCourse2},{place:1,course:'育成競馬場'}];
    const fav=favouriteCourseByResults(h);
    const html=detailSheet(h);
    const order=['距離適性','得意コース','特性','脚質','ベスト馬体重','成長','芝','ダート','遠征','気性','体質','道悪'].map(k=>html.indexOf('<span>'+k+'</span>'));
    const orderOk=order.every((v,i)=>v>=0&&(i===0||v>order[i-1]));
    const abilOrder=['スタート','勝負根性','瞬発力'].map(k=>html.indexOf('<span>'+k+'</span>'));
    const abilOk=abilOrder.every((v,i)=>v>=0&&(i===0||v>abilOrder[i-1]))&&html.indexOf('<span>調子</span>')<abilOrder[0];
    return JSON.stringify({fav,orderOk,abilOk,noM:!html.includes('〜</b>')&&!/>\\d+〜\\d+m</.test(html),noKg:!html.includes('kg</b>')});
  }catch(e){return 'ERR '+e.message}})()`);
  console.log('[detail]',res);
  window.close();
  errors.length=0;
  let b=await boot(url,true);
  await toHome(b.window,b.doc);
  console.log('[throwLS] home ok, errors:',errors.length?errors.slice(0,5):'none');
  b.window.close();
  console.log('[normal] errors:',errors.length?errors.slice(0,5):'none');
  process.exit(0);
})().catch(e=>{console.log('FATAL',e.message);process.exit(1)});
