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
  const url='http://127.0.0.1:18753/index.html';
  let {window,doc}=await boot(url,false);
  await toHome(window,doc);

  // ---- プラン検証：全ランク帯×多数IDで下限保証が破れていないこと ----
  const planCheck=window.eval(`(()=>{
    const fails=[];
    const COLORIDS=['white','blue','green','yellow','red','purple','gold','rainbow'];
    function mkHorse(id,q){return {id,name:'テスト',sex:'牡',quality:q,initialQuality:q,cap:120,color:'#5b3930',look:[76,100,0,100,0,0,0,0,0,0],stats:{temper:50},parents:['父','母'],parentIds:[],theories:[],results:[],titles:[],history:[],ancestry:[['テスト']]}}
    const qs=[35,45,52,58,64,70,76,82,88,93,98,103,108,112];
    for(const q of qs)for(let n=0;n<24;n++){
      const p=growthFilmPlan(mkHorse('t'+q+'_'+n,q)),rank=p.rank;
      if(p.scenes.length!==5)fails.push('scene count '+p.scenes.length);
      p.colors.forEach((c,i)=>{
        if(!COLORIDS.includes(c.id))fails.push('unknown color '+c.id);
        if(c.floor>rank)fails.push('color floor breach q='+q+' scene'+i+' '+c.id+' floor'+c.floor+'>rank'+rank);
        if(i<2&&!['white','blue','green'].includes(c.id))fails.push('early informative color q='+q+' '+c.id);
      });
      p.scenes.forEach((s,i)=>{
        if(s.floor>rank)fails.push('event floor breach q='+q+' scene'+i+' '+s.key);
        if(i<4&&s.watch)fails.push('watch outside scene5 '+s.key);
        if(s.watch){const expect=s.floor>=10?'10.55':s.floor===9?'11.54':'12.43';if(s.watch!==expect)fails.push('watch time mismatch '+s.key+' '+s.watch+' floor'+s.floor)}
        if(i<2&&s.floor>=0)fails.push('informative event in scenes1-2 '+s.key);
      });
      if(p.mutation){const s5=p.scenes[4];if(s5.mutation!==p.mutation)fails.push('mutation/scene5 mismatch');if(s5.floor>rank)fails.push('mutation floor breach q='+q)}
    }
    // C-帯（q=35, rank0）: 色は白・緑のみ、シーン3以降も確定演出なし
    for(let n=0;n<40;n++){const p=growthFilmPlan(mkHorse('low'+n,35));
      p.colors.forEach(c=>{if(c.id!=='white'&&c.id!=='green')fails.push('C- color leak '+c.id)});
      p.scenes.forEach((s,i)=>{if(i>=2&&s.floor>=0)fails.push('C- event leak '+s.key)});}
    // S帯（q=93, rank9）: SS帯（floor>=10）の演出・それ以上の色は出ない。突然変異は青毛（S以上）のみ可
    for(let n=0;n<60;n++){const p=growthFilmPlan(mkHorse('s'+n,93));
      p.scenes.forEach(s=>{if(s.floor>9)fails.push('S-band event leak '+s.key)});
      if(p.mutation&&p.mutation!=='青毛')fails.push('S-band mutation leak '+p.mutation);}
    // SS++帯（q=108）: 60頭中、虹枠とSS帯演出（floor>=10）が少なくとも1回ずつ出る（出現側の健全性）
    let rainbow=0,ssEvent=0,mut=0;
    for(let n=0;n<60;n++){const p=growthFilmPlan(mkHorse('top'+n,108));
      if(p.colors.some(c=>c.id==='rainbow'))rainbow++;
      if(p.scenes[4].floor>=10)ssEvent++;
      if(p.mutation)mut++;}
    if(!rainbow)fails.push('no rainbow in 60 SS++ horses');
    if(!ssEvent)fails.push('no SS-tier scene5 event in 60 SS++ horses');
    return {failCount:fails.length,fails:fails.slice(0,20),rainbow,ssEvent,mut};
  })()`);
  console.log('[plan]',JSON.stringify(planCheck,null,1));

  // ---- 統合：突然変異プランを持つ馬で実際に再生し、毛色が連動すること ----
  const mutId=window.eval(`(()=>{function mkHorse(id,q){return {id,name:'テスト',sex:'牡',quality:q,initialQuality:q,cap:120,color:'#5b3930',look:[76,100,0,100,0,0,0,0,0,0],stats:{temper:50},parents:['父','母'],parentIds:[],theories:[],results:[],titles:[],history:[],ancestry:[['テスト']]}}
    for(let n=0;n<200;n++){const h=mkHorse('mut'+n,103);const p=growthFilmPlan(h);if(p.mutation){window.__mutHorse=h;return {id:h.id,mutation:p.mutation,plan:p}}}return null})()`);
  console.log('[mutation target]',JSON.stringify(mutId&&{id:mutId.id,mutation:mutId.mutation}));
  let renderCheck=null;
  if(mutId){
    window.eval(`playGrowth(window.__mutHorse,true)`);
    await new Promise(r=>setTimeout(r,300));
    const seen=[];
    for(let k=0;k<7;k++){
      const d=doc.querySelector('dialog.growth41');
      if(!d)break;
      const film=d.querySelector('.film41');
      seen.push({scene:d.dataset.scene,color:film.dataset.color,event:film.dataset.event,watch:!!d.querySelector('.watch41'),cap:(d.querySelector('.caption41 small')||{}).textContent||''});
      const next=d.querySelector('.next41');
      if(next)next.dispatchEvent(new window.MouseEvent('click',{bubbles:true}));
      await new Promise(r=>setTimeout(r,150));
    }
    const after=window.eval(`(()=>{const h=window.__mutHorse;return {label:lookLabel(h),color:h.color,look0:h.look[0]}})()`);
    renderCheck={seen,after,
      colorsMatchPlan:seen.every(s=>mutId.plan.colors[Number(s.scene)].id===s.color),
      watchOnlyScene5:seen.every(s=>!s.watch||s.scene==='4'),
      capIs5:seen.every(s=>s.cap.includes('/ 5'))};
    console.log('[render]',JSON.stringify(renderCheck,null,1));
  }

  // ---- 通常馬の再生：5シーン構成・最終場面が固定でないこと ----
  window.eval(`playGrowth(state.horses[0],true)`);
  await new Promise(r=>setTimeout(r,300));
  const scenesSeen=new Set();let lastCap='';
  for(let k=0;k<7;k++){
    const d=doc.querySelector('dialog.growth41');
    if(!d)break;
    scenesSeen.add(d.dataset.scene);lastCap=d.querySelector('.caption41 small')?.textContent||'';
    const next=d.querySelector('.next41');
    if(next)next.dispatchEvent(new window.MouseEvent('click',{bubbles:true}));
    await new Promise(r=>setTimeout(r,150));
  }
  console.log('[normal growth] scenes visited:',[...scenesSeen].join(','),'last caption:',lastCap);
  window.close();

  errors.length=0;
  let b=await boot(url,true);
  await toHome(b.window,b.doc);
  console.log('[throwLS] home ok:',!!b.doc.querySelector('.catalog-home'),'errors:',errors.length?errors.slice(0,5):'none');
  b.window.close();
  console.log('[normal] errors:',errors.length?errors.slice(0,5):'none');
  const ok=planCheck.failCount===0&&(!renderCheck||(renderCheck.colorsMatchPlan&&renderCheck.watchOnlyScene5&&renderCheck.capIs5));
  console.log(ok?'R24 PASS':'R24 FAIL');
  process.exit(ok?0:1);
})().catch(e=>{console.log('FATAL',e.message);process.exit(1)});
