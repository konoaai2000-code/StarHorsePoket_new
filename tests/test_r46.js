/* ラウンド46: レースWebGL回帰の修正・Stage例外安全・フォールバック構成・モデル作り直しの検証 */
const { JSDOM } = require('/tmp/node_modules/jsdom');
const fs = require('fs');
let failures = 0;
function check(cond, label) { console.log((cond ? 'PASS' : 'FAIL') + ' ' + label); if (!cond) failures++ }

/* ---------- Node部：horse3d.js を直接読み、偽WebGLで Stage の例外安全を検証 ---------- */
{
  const src = fs.readFileSync(__dirname + '/../assets/js/horse3d.js', 'utf8');
  const H3D = new Function('document', 'window', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance', src + '; return H3D;')(
    { hidden: false }, { devicePixelRatio: 1 }, () => 0, () => {}, performance);
  function fakeGL(throwOnDraw) {
    const base = {
      getShaderParameter: () => true, getProgramParameter: () => true, getParameter: () => 4096,
      getAttribLocation: () => 0, getUniformLocation: () => ({}), getExtension: () => null,
      drawElements: () => { if (throwOnDraw) throw new Error('draw boom'); },
      drawArrays: () => { if (throwOnDraw) throw new Error('draw boom'); }
    };
    return new Proxy(base, { get: (t, p) => (p in t ? t[p] : () => ({})), set: () => true });
  }
  function fakeCanvas(gl) {
    return { width: 300, height: 200, clientWidth: 300, clientHeight: 200, style: {}, isConnected: true,
      getContext: () => gl, addEventListener: () => {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 300, height: 200 }) };
  }
  const genes = [170, 220, 0, 200, 128, 128, 128, 128, 160, 160];
  // モデル構造：関節オフセットと尾の接続点が rig に載っていること／接地が保たれること
  const rig = H3D.buildRig(genes, false);
  check(rig.legs.every(l => Array.isArray(l.knee) && Array.isArray(l.ankle)), 'model: legs carry knee/ankle offsets');
  check(rig.tailSegs.every(s => Array.isArray(s.end)), 'model: tail segs carry end offsets');
  let minY = 1e9;
  for (const item of H3D.rigMatrices(rig, H3D.standingPose(rig))) {
    const geo = item.geo.build ? item.geo.build() : item.geo;
    for (let i = 0; i < geo.pos.length; i += 3) {
      const w = H3D.M4.apply(item.m, geo.pos[i], geo.pos[i + 1], geo.pos[i + 2]);
      if (w[1] < minY) minY = w[1];
    }
  }
  check(Math.abs(minY) < 0.02, 'model: standing pose grounds hooves at y≈0 (minY=' + minY.toFixed(3) + ')');
  // 描画例外 → onError が呼ばれ、ループが止まり、onFirstFrame は来ない
  {
    const st = new H3D.Stage(fakeCanvas(fakeGL(true)), { target: [0, 1.2, 0], dist: 4, yaw: 0.5, pitch: 0.1 });
    st.addHorse(H3D.buildRig(genes, false), { mode: 'idle', seed: 't' });
    let err = null, first = false;
    st.onError = e => { err = e; }; st.onFirstFrame = () => { first = true; };
    st.start(); st.frame(performance.now() + 100);
    check(!!err && err.message === 'draw boom', 'stage: draw exception routed to onError');
    check(st.running === false, 'stage: loop stopped after exception');
    check(first === false, 'stage: onFirstFrame not fired on failed frame');
  }
  // 正常描画 → onFirstFrame が来て onError は来ない
  {
    const st = new H3D.Stage(fakeCanvas(fakeGL(false)), { target: [0, 1.2, 0], dist: 4, yaw: 0.5, pitch: 0.1 });
    st.addHorse(H3D.buildRig(genes, false), { mode: 'idle', seed: 't' });
    let err = null, first = false;
    st.onError = e => { err = e; }; st.onFirstFrame = () => { first = true; };
    st.start(); st.frame(performance.now() + 100);
    check(err === null, 'stage: no error on healthy GL');
    check(first === true, 'stage: onFirstFrame fired after first successful frame');
    st.stop();
  }
}

/* ---------- jsdom部：ページ全体のレース経路とフォールバック構成 ---------- */
async function boot(url) {
  const dom = await JSDOM.fromURL(url, { runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true,
    beforeParse(window) {
      window.HTMLDialogElement.prototype.showModal = function () { this.open = true }; window.HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new window.Event('close')) }; window.scrollTo = () => {}; window.matchMedia = q => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} }); window.speechSynthesis = { speak() {}, cancel() {}, getVoices() { return [] } }; window.SpeechSynthesisUtterance = class {}; window.HTMLMediaElement.prototype.play = () => Promise.resolve();
      const grad = { addColorStop() {} };
      const stub = new Proxy({}, { get: (t, p) => {
        if (p === 'createLinearGradient' || p === 'createRadialGradient') return () => grad;
        if (p === 'measureText') return () => ({ width: 10 });
        if (p === 'getImageData') return () => ({ data: new Uint8ClampedArray(4) });
        if (p === 'canvas') return null;
        return () => {};
      }, set: () => true });
      window.HTMLCanvasElement.prototype.getContext = function (type) { if (type === 'webgl' || type === 'experimental-webgl') return null; return stub };
    } });
  const { window } = dom; const doc = window.document; const errs = [];
  window.addEventListener('error', e => errs.push(e.message));
  await new Promise(r => setTimeout(r, 900));
  doc.querySelector('.shp-stage')?.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  await new Promise(r => setTimeout(r, 300));
  const sb = [...doc.querySelectorAll('#titleOverlay button')].find(b => b.textContent.trim() === 'スタート');
  if (sb) sb.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  await new Promise(r => setTimeout(r, 600));
  return { window, doc, errs };
}
(async () => {
  const html = fs.readFileSync(__dirname + '/../index.html', 'utf8');
  check(html.includes('Ver.4.3.39'), 'static: version 4.3.39');
  // ラウンド47: WebGL 3D は全面ロールバック（レースGL経路は撤去、エンジンファイルは温存）
  check(!html.includes('new H3D.RaceScene'), 'static: no RaceScene in game (round47 rollback)');
  check(!html.includes('raceGLFailed'), 'static: no race GL latch in game (round47 rollback)');
  check(!html.includes('function raceGL('), 'static: no raceGL in game (round47 rollback)');
  check(!html.includes('assets/js/horse3d.js'), 'static: horse3d.js not loaded (round47 rollback)');
  check(html.includes('const H3D_STAGES_ON=false'), 'static: stages stay dormant (2D everywhere)');
  check(fs.existsSync(__dirname + '/../tools/horse_snapshot.js'), 'static: snapshot tool exists');

  const { window, doc, errs } = await boot('http://127.0.0.1:18765/index.html');
  const ev = x => window.eval(x);
  check(errs.length === 0, 'boot: no errors (' + errs.slice(0, 2).join(';') + ')');
  // フォールバック構成：ステージ3Dは無効で、厩舎は2D表示のまま
  check(ev('H3D_STAGES_ON') === false, 'config: H3D_STAGES_ON is false');
  check(ev('mountH3D(document.querySelector("[data-h3d-stage]"),{target:[0,1.2,0],dist:4,yaw:0.5,pitch:0.1},[])') === null, 'config: mountH3D refuses to mount stages');
  check(!doc.querySelector('[data-h3d-wrap]')?.classList.contains('h3d-on'), 'config: no h3d-on in stable (2D figure stays visible)');
  // ラウンド47: raceGL 自体が存在せず、従来レンダラで結果まで到達する
  check(ev('typeof raceGL') === 'undefined', 'race: raceGL is gone (round47 rollback)');
  check(ev('typeof window.H3D') === 'undefined', 'race: H3D not loaded (round47 rollback)');
  ev(`state.speedMode='結果';
    const own=state.horses[0];
    const mk=(name,score,ownF,genes,color)=>({name,score,own:ownF,style:'先行',number:1,lookGenes:genes,color,id:ownF?own.id:'rival-'+name});
    const replay={name:'テスト記念',course:'東京',grade:'GI',distance:1600,apt:'芝',at:state.clock,introSeen:true,paddockSeen:true,earned:[],
      finish:[mk(own.name,120,true,horseLook(own),'#a0383b'),mk('ライバルA',110,false,[60,0,0,40,120,120,120,120,120,120],'#38618f'),mk('ライバルB',100,false,[200,200,255,200,120,120,120,120,120,120],'#3f7d4e')]};
    showRace(replay);`);
  await new Promise(r => setTimeout(r, 1200));
  check(doc.querySelector('#raceDialog').open, 'race(no WebGL): dialog open');
  check((doc.querySelector('#raceResult').textContent || '').includes('レース結果'), 'race(no WebGL): result rendered via fallback renderer');
  check(errs.length === 0, 'race(no WebGL): no errors (' + errs.slice(0, 3).join(';') + ')');
  window.close();
  console.log(failures ? ('FAILURES: ' + failures) : 'ALL PASS');
  process.exit(failures ? 1 : 0);
})().catch(e => { console.log('FATAL', e); process.exit(1) });
