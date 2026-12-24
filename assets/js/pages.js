/* Thoroughbred Chronicle — 生産・馬券・血統書・番組表のページ */
'use strict';

/* ───────── 血統書（券面） ───────── */
function cardFace(h, mini = false) {
  const r = displayRarity(h);
  return `<span class="cert r-${r}"><i>${r}</i><b>${esc(h.name)}</b><span class="cert-art">${mini ? cardMiniArt(h) : horseFigure(h)}</span><small>${esc(h.sex)}　${esc(h.apt)}${h.distance}m</small></span>`;
}
function drawIntro() { showDraw(0); }
function showDraw(index) {
  const rows = state.progress.drawReceipt39;
  if (!Array.isArray(rows) || !rows.length || rows.length > 11) return;
  const cards = rows.map(x => studs.find(h => h.id === x?.id));
  if (cards.some(h => !h)) return;
  if (index >= rows.length) {
    facilityView('drawSummary', '引いた血統書', `<div class="cert-grid">${cards.map((h, i) => `<button onclick="stockView('${h.id}')">${cardFace(h, true)}<em>${rows[i].fresh ? '初' : '重複'}</em></button>`).join('')}</div><button onclick="homeInfo('gacha')">くじに戻る</button>`);
    return;
  }
  try { sfx('card'); } catch { }
  const h = cards[index], fresh = rows[index].fresh;
  facilityView('drawReveal', '血統書くじ', `<div class="draw-one"><button class="draw-card" onclick="showDraw(${index + 1})" aria-label="${esc(h.name)}。次へ">${cardFace(h)}</button><div><p class="draw-count">${index + 1} / ${rows.length}</p><h3>${esc(h.name)}</h3><p>${fresh ? '初めて手に入れた血統書' : '重複。合成か売却に使える'}</p><p>${esc(h.line)}　${esc(h.apt)}${h.distance}m</p><div class="row"><button class="cta" onclick="showDraw(${index + 1})">${index + 1 < rows.length ? '次へ' : '一覧へ'}</button>${rows.length > 1 && index + 1 < rows.length ? `<button onclick="showDraw(${rows.length})">まとめて見る</button>` : ''}</div></div></div>`);
}
function itemReveal(items, done) {
  window.__revealDone = done || null;
  try { sfx('card'); } catch { }
  facilityView('itemReveal', 'くじの結果', `<ul class="reveal-list">${items.map(x => `<li><b>${esc(x.name)}</b></li>`).join('')}</ul><button class="cta" onclick="${done ? 'window.__revealDone&&window.__revealDone()' : 'closeMenu()'}">受け取る</button>`);
}
function gachaPanel() {
  const p = state.progress, tab = state.gachaTab || 'ticket', featured = seasonalFeatured();
  const tabs = [['ticket', 'くじ券'], ['rare', '蹄鉄'], ['event', '今月の特集'], ['normal', 'メダル'], ['accessory', '馬具']];
  const w = poolWeights(poolCards()), odds = {};
  ['N', 'R', 'SR', 'SR', 'SSR', 'UR'].forEach((t, i) => { odds[t] = (odds[t] || 0) + w[i]; });
  const line = (title, note, buttons) => `<li><div><h3>${title}</h3><p>${note}</p></div><div class="row">${buttons}</div></li>`;
  const pull = (n, cur, pool, ok, label) => `<button ${n === 1 ? 'class="cta"' : ''} ${ok ? '' : 'disabled'} onclick="drawCard(${n},'${cur}','${pool}')">${label}</button>`;
  const rows = {
    ticket: () => line('すべての血統書から', '10枚まとめて引くと1枚おまけ', pull(1, 'ticket', 'all', p.tickets >= 1, '1枚') + pull(10, 'ticket', 'all', p.tickets >= 10, '10枚＋1')),
    rare: () => line('種牡馬だけ', '父になれる馬の血統書', pull(1, 'gem', 'sire', p.gems >= 5, '蹄鉄5') + pull(10, 'gem', 'sire', p.gems >= 50, '蹄鉄50で11枚')) + line('繁殖牝馬だけ', '母になれる馬の血統書', pull(1, 'gem', 'dam', p.gems >= 5, '蹄鉄5') + pull(10, 'gem', 'dam', p.gems >= 50, '蹄鉄50で11枚')),
    event: () => line(esc(festivalName()), featured.length ? '半分の確率で次の馬が出る：' + featured.map(v => esc(v.name)).join('、') : '今月の対象はありません', pull(1, 'gem', 'event', p.gems >= 5 && featured.length, '蹄鉄5') + pull(10, 'gem', 'event', p.gems >= 50 && featured.length, '蹄鉄50で11枚')),
    normal: () => line('日替わり', '1日1回無料。蹄鉄、富札、鍵、メダルなど', `<button onclick="dailyDraw()" ${p.drawDay === localDay() ? 'disabled' : ''}>${p.drawDay === localDay() ? '本日は済み' : '無料で引く'}</button>`) + line('特賞', '名馬の鍵、血統書、メダル', `<button class="cta" onclick="paidDraw('sh')" ${state.medals < 5000 ? 'disabled' : ''}>5,000枚</button>`) + line('道具', '即完了キー、飼料、お守り、名馬の鍵', `<button class="cta" onclick="paidDraw('medal')" ${state.medals < 3000 ? 'disabled' : ''}>3,000枚</button>`),
    accessory: () => line('頭絡', `持っているもの：${(p.gear || []).map(i => ['', '緋', '紺', '金'][i]).join('、') || 'なし'}。重複はメダル300枚に替わる`, `<button class="cta" onclick="accessoryDraw()" ${state.medals < 1000 ? 'disabled' : ''}>1,000枚</button>`)
  };
  return `<div class="gacha-tabs">${tabs.map(([k, n]) => `<button aria-pressed="${k === tab}" onclick="state.gachaTab='${k}';refreshFeature('gacha')">${n}</button>`).join('')}</div><p class="wallet">くじ券 <b>${p.tickets}</b>　蹄鉄 <b>${p.gems}</b>　血統書の棚 ${cardHoldings()}/${cardCap()}</p><ul class="draw-list">${(rows[tab] || rows.ticket)()}</ul>
  <details><summary>出る割合</summary><p>${Object.entries(odds).filter(([, v]) => v > 0).map(([t, v]) => `${t} ${Number(v.toFixed(2))}%`).join('　')}</p></details><div class="row">${p.drawReceipt39?.length ? '<button onclick="showDraw(99)">前回の結果</button>' : ''}<button onclick="homeInfo('collection')">血統書の一覧</button></div>`;
}

/* ───────── 生産 ───────── */
function breed() {
  const allSires = parents('牡'), allDams = parents('牝');
  const sires = poolBySource(allSires, state.sireList), dams = poolBySource(allDams, state.damList);
  if (!sires.length || !dams.length) return `<section class="breed-desk"><h1>生産</h1><div class="idle"><p>選んだ種類に使える親馬がいません。</p><button onclick="state.sireList='全て';state.damList='全て';render()">すべての候補に戻す</button></div></section>`;
  const sire = sires.find(h => h.id === breedS) || sires[0], type = state.matingFilter || 'すべて';
  const fit = dams.filter(v => type === 'すべて' || inheritType(sire, v) === type);
  const dam = fit.find(h => h.id === breedM) || fit[0] || dams.find(h => h.id === breedM) || dams[0];
  breedS = sire.id; breedM = dam.id;
  const t = theory(sire, dam), legend = breedMode === 'legend', able = legendPair(sire, dam);
  const cap = stallCount(), full = state.horses.length >= cap, tired = chargeOf(sire.id) < CHARGE_COST || chargeOf(dam.id) < CHARGE_COST;
  const cost = legend ? 0 : breedCost(sire, dam), bonus = Math.max(0, t.bonus), dist = Math.round((sire.distance + dam.distance) / 200) * 100;
  const parent = (h, role, side, list) => `<section class="parent"><p class="role">${role}</p><h2>${esc(h.name)}</h2>${photo(h)}<dl><dt>系統</dt><dd>${esc(crossLineage(h) || '―')}</dd><dt>馬場</dt><dd>${esc(h.apt)}</dd><dt>距離</dt><dd>${h.distance}m</dd><dt>素質</dt><dd>${letterRank(h.quality)}</dd><dt>特性</dt><dd>${esc(h.trait || h.source?.[5] || 'なし')}</dd></dl>${chargeGauge(h.id)}<select aria-label="${role}" onchange="${side}=this.value;render()">${list.map(v => `<option value="${v.id}" ${v.id === h.id ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}</select><button onclick="parentBrowser('${side}')">条件で探す</button></section>`;
  return `<section class="breed-desk"><header class="desk-head"><h1>生産</h1><div class="seg"><button aria-pressed="${!legend}" onclick="breedMode='normal';render()">通常</button><button aria-pressed="${legend}" onclick="breedMode='legend';render()">名馬の配合</button></div><span>馬房 ${state.horses.length}/${cap}</span><button onclick="inspectMates()">相手を比べる</button></header>
  <div class="mating">${parent(sire, '父', 'breedS', sires)}
  <section class="verdict"><p class="kind">${inheritType(sire, dam)}</p><h2>${t.common.length || t.bonus > 0 || t.reference ? esc(theoryHeadline(t)) : '目立つ配合なし'}</h2><p>${t.common.slice(0, 3).map(v => `${esc(v.n)} ${(v.father || [v.i]).join('+')}×${(v.mother || [v.j]).join('+')}（${(v.blood || 0).toFixed(2)}%）`).join('<br>') || '近い血の重なりなし'}</p>
  <dl><dt>仔の距離</dt><dd>${dist - 200}–${dist + 200}m</dd><dt>成長の上限</dt><dd>${bonus ? '+' + Math.round(bonus) : '変わらず'}</dd>${legend ? '' : `<dt>特性の遺伝</dt><dd>${traitRate(sire, dam).toFixed(0)}%</dd>`}<dt>費用</dt><dd>${legend ? '名馬の血統書' : num(cost) + '枚'}</dd></dl>
  ${!legend && (sire.trait || dam.trait) ? `<label>遺伝を助ける血統書<select id="traitMat"><option value="">使わない</option>${studs.filter(v => state.progress.cards[v.id] >= 2).map(v => `<option value="${v.id}">${esc(v.name)}（+25%）</option>`).join('')}</select></label>` : ''}
  <input type="hidden" id="birthCharm" value="${esc(charmPick || '')}"><button onclick="charmScreen()">${charmPick && charmTypes[charmPick] ? esc(charmTypes[charmPick][0]) + (charmCount > 1 ? ' ×' + charmCount : '') : 'お守りを添える'}</button>
  ${legend && !able ? '<p class="cautions">名馬録で解放した馬と、覚醒4のSR以上（または名馬の仔）の組み合わせで生産できます。</p>' : ''}${tired ? '<p class="cautions">親が休養中です。週が進むと回復します。</p>' : ''}
  <button class="cta" onclick="reviewProduction()" ${tired || (legend && !able) ? 'disabled' : ''}>この配合で生産する</button>${full ? '<button class="text" onclick="addBreedingStall()">馬房がいっぱい。1つ増やす</button>' : ''}</section>
  ${parent(dam, '母', 'breedM', fit.length ? fit : dams)}</div>
  <div class="row desk-foot"><label>母の絞り込み<select onchange="state.matingFilter=this.value;render()">${['すべて', '堅実型', '平均型', '爆発型', '一発型'].map(k => `<option ${type === k ? 'selected' : ''}>${k}</option>`).join('')}</select></label><button onclick="showPairTree()">血統表を並べる</button><button onclick="legendCatalogue()">名馬録</button><button onclick="homeInfo('collection')">血統書</button><button onclick="homeInfo('auction')">仔馬市場</button></div></section>`;
}

/* ───────── 馬券 ───────── */
const BET_NOTES = { 単勝: '1着を当てる', 複勝: '3着以内に入る馬を当てる', 枠連: '1・2着の枠を当てる', 馬連: '1・2着を順不同で', 馬単: '1・2着を順番どおりに', ワイド: '3着以内に入る2頭', '3連複': '1〜3着を順不同で', '3連単': '1〜3着を順番どおりに', 四内二頭: '2頭とも4着以内', 五内三頭: '3頭とも5着以内' };
function tipPanel() {
  settleBets();
  const p = state.progress, list = betRaces(), k = tipKinds.includes(state.tipKind) ? state.tipKind : '単勝', single = tipSize(k) === 1;
  const mode = single || state.tipMode === '特殊' ? '通常' : state.tipMode || '通常';
  const bets = (p.bets || []).filter(b => b.at >= state.clock), history = p.betHistory || [];
  const chosen = list.find(r => r.id === state.betRace) || list[0];
  const slips = `${bets.length ? `<h3>買った馬券</h3><ul class="slips">${bets.map(b => `<li><b>${esc(b.name)}</b><span>${esc(b.kind)}　${b.lines.slice(0, 5).map(l => l.picks.map(x => x + 1).join('-')).join('、')}${b.lines.length > 5 ? ' ほか' : ''}</span><small>${b.lines.length}点×${num(b.unit)}＝${num(b.stake)}枚</small></li>`).join('')}</ul>` : ''}${history.length ? `<details><summary>これまでの結果（${state.tipsHit || 0}/${state.tipsMade || 0}的中）</summary><table><tbody>${history.map(v => `<tr class="${v.hits ? 'hit' : ''}"><td>${esc(v.name)}</td><td>${esc(v.kind)}</td><td class="n">−${num(v.stake)}</td><td class="n">${v.hits ? '+' + num(v.payout) : 'はずれ'}</td></tr>`).join('')}</tbody></table></details>` : ''}`;
  if (!list.length) return `<h2>馬券</h2><p>今週は発売するレースがありません。</p>${slips}`;
  return `<h2>馬券</h2><div class="bet-page"><section><div class="race-tabs">${list.map(r => `<button aria-pressed="${r.id === chosen.id}" onclick="state.betRace='${r.id}';showExtra('predict')">${gradeTag(r.grade)}${esc(r.name)}</button>`).join('')}</div><input type="hidden" id="betRace" value="${chosen.id}"><p class="race-line">${esc(chosen.course || '')}${surfaceTag(chosen.apt, chosen.distance)}　馬場 ${goingOf(chosen, state.clock)}</p><div id="betFieldInfo"></div></section>
  <section class="bet-slip"><input type="hidden" id="tipKind" value="${k}"><input type="hidden" id="tipMode" value="${mode}"><div class="kinds">${tipKinds.map(n => `<button aria-pressed="${n === k}" onclick="state.tipKind='${n}';showExtra('predict')">${n}</button>`).join('')}</div><p class="effect">${BET_NOTES[k] || ''}</p>
  ${single ? '' : `<div class="seg">${['通常', 'ボックス', 'フォーメーション'].map(n => `<button aria-pressed="${n === mode}" onclick="pickTipMode('${n}')">${n}</button>`).join('')}</div>`}
  <div id="marks"></div><div class="unit"><span>1点</span><select id="betCount" aria-label="枚数" onchange="updateTipCount()">${[1, 2, 3, 4, 5, 10, 20, 30].map(n => `<option>${n}</option>`).join('')}</select><select id="betScale" aria-label="単位" onchange="updateTipCount()">${[[1, '枚'], [100, '百枚'], [1000, '千枚'], [10000, '万枚']].filter(([v]) => v <= betLimit()).map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}</select></div>
  <p id="tipCount" aria-live="polite"></p><button class="cta" id="tipBuy" onclick="buyBets()">買う</button><button id="tipWatch" onclick="watchPrediction()">先に見る</button><p class="effect">1レース${num(betLimit())}枚まで。今週はあと${betUsesLeft()}回買えます。</p></section></div>${slips}`;
}
function renderMarks() {
  const race = betRaces().find(r => r.id === document.getElementById('betRace')?.value);
  if (!race) return;
  const k = document.getElementById('tipKind').value, mode = document.getElementById('tipMode').value;
  const box = mode === 'ボックス', single = mode === '通常', size = tipSize(k), frame = k === '枠連';
  const field = betField(race), probs = betProbs(field), rank = [...probs].sort((a, b) => b - a), marks = ['◎', '○', '▲', '△', '△'];
  const own = name => state.horses.find(h => h.name === name);
  document.getElementById('betFieldInfo').innerHTML = `<table><thead><tr><th>枠</th><th>番</th><th>印</th><th>馬名</th><th>脚質</th><th class="n">単勝</th></tr></thead><tbody>${field.map((v, i) => `<tr class="${v.own ? 'mine' : ''}"><td><b class="gate gate-${frame ? Math.floor(i / 2) + 1 : GATE_OF(i, field.length)}">${frame ? Math.floor(i / 2) + 1 : GATE_OF(i, field.length)}</b></td><td class="n">${i + 1}</td><td class="mark">${marks[rank.indexOf(probs[i])] || ''}</td><td><b>${esc(v.name)}</b></td><td>${esc(own(v.name)?.tactics?.style || own(v.name)?.style || rivalStyle(v.name))}</td><td class="n">${Math.max(1, .88 / probs[i]).toFixed(1)}</td></tr>`).join('')}</tbody></table>`;
  const count = frame ? Math.ceil(field.length / 2) : field.length, ordered = ['馬単', '3連単'].includes(k);
  const legend = g => box ? '選ぶ' : size === 1 ? '選ぶ' : ordered ? ['1着', '2着', '3着'][g] : ['1頭目', '2頭目', '3頭目'][g];
  document.getElementById('marks').innerHTML = Array.from({ length: box ? 1 : size }, (_, g) => `<div class="mark-row"><span>${legend(g)}</span>${Array.from({ length: count }, (_, i) => `<label><input type="${single ? 'radio' : 'checkbox'}" name="mark${g}" value="${i}" onchange="updateTipCount()"><b>${i + 1}</b></label>`).join('')}</div>`).join('');
  const w = document.getElementById('tipWatch');
  if (w) w.hidden = ownEntrants(race, state.clock).length > 0;
  updateTipCount();
}

/* ───────── 番組表 ───────── */
function programTools() {
  return `<div class="program-head"><div class="seg"><button aria-pressed="${state.programView === 'grid'}" onclick="setProgramView('grid')">月ごと</button><button aria-pressed="${state.programView !== 'grid'}" onclick="setProgramView('list')">一覧</button></div><label>月<select id="programMonth" onchange="changeProgrammeMonth(this.value)"><option value="0">今月から</option>${Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}" ${programMonth === i + 1 ? 'selected' : ''}>${i + 1}月</option>`).join('')}</select></label>${state.programView === 'grid' ? '' : `<label>競馬場<select id="venueFilter" onchange="filterProgramme()"><option value="">すべて</option>${venueOptions()}</select></label><input id="raceQuery" placeholder="レース名" aria-label="レース名" oninput="filterProgramme()"><label><input id="fitOnly" type="checkbox" onchange="filterProgramme()">適性が合う</label><output id="raceCount"></output>`}<button class="text" onclick="seasonArchive()">この年の強豪</button></div>`;
}
function weekGrid(h) {
  const month = programMonth || months[state.clock % 52][0], weeks = [];
  for (let w = 0; w < 52; w++) if (months[w][0] === month) weeks.push(w);
  const cell = w => calendarRaces.filter(r => (slotsByRace[r.id] || []).includes(w)).map(r => {
    const at = programmeDate(r), why = !h ? '在籍馬なし' : at == null ? '日程外' : eligible(h, r, at), fit = h && recommendedRace(h, r, at);
    return `<button ${why || h?.entry ? 'disabled' : ''} title="${esc(why || '')}" onclick="prepareEntry('${r.id}',${at})"><i class="mark">${fit && !why ? tipOf(h, r, at).mark || '・' : ''}</i>${gradeTag(r.grade)}<b>${esc(r.name)}</b><small>${esc(r.course || '')}${surfaceTag(r.apt, r.distance)}</small></button>`;
  }).join('');
  const note = !h ? '在籍馬がいません。' : !h.debutDone ? `${esc(h.name)}は条件戦の途中です。3勝すると、ここから出走を選べます。` : h.entry ? `${esc(h.name)}は出走を登録済みです。` : `${esc(h.name)}が出られるレースだけ濃く出しています。`;
  return `<p class="notice">${note}</p><div class="month-table">${weeks.map(w => `<section class="${w === state.clock % 52 ? 'now' : ''}"><h3>${month}月${months[w][1]}週</h3>${cell(w) || '<p class="muted">開催なし</p>'}</section>`).join('')}</div>`;
}

/* ───────── 設定 ───────── */
function settings() {
  const slider = (label, key, val, after = '') => `<label class="line"><span>${label}</span><input type="range" min="0" max="100" value="${val}" onchange="state.${key}=Number(this.value);save();${after}"></label>`;
  const check = (label, key, on) => `<label class="line"><span>${label}</span><input type="checkbox" ${on ? 'checked' : ''} onchange="state.${key}=this.checked;save()"></label>`;
  return `<div class="settings"><h1>設定・保存</h1><div class="two"><section><h2>音</h2>${slider('効果音', 'effects', Number(state.effects || 0), 'playAudio()')}${slider('音楽', 'music', Number(state.music || 0), 'playAudio()')}${check('端末の読み上げで実況', 'voice', state.voice)}${slider('読み上げの音量', 'voiceVolume', Number(state.voiceVolume ?? 75))}
  <h2>レース</h2><label class="line"><span>速さ</span><select onchange="state.speedMode=this.value;save()">${['通常', '倍速', '結果'].map(k => `<option ${state.speedMode === k ? 'selected' : ''}>${k}</option>`).join('')}</select></label>${check('発走前に出馬表を見る', 'paddock', state.paddock !== false)}<label class="line"><span>描画</span><select onchange="state.qualityMode=this.value;save()">${['標準', '省電力'].map(k => `<option ${state.qualityMode === k ? 'selected' : ''}>${k}</option>`).join('')}</select></label>
  <h2>厩舎</h2><label class="line"><span>厩舎名</span><input maxlength="16" value="${esc(state.stableName || 'クロニクル厩舎')}" onchange="state.stableName=this.value.trim().slice(0,16)||'クロニクル厩舎';save()"></label>${openingSeasonControl()}</section>
  <section><h2>保存</h2><p>このブラウザの中に自動で保存しています。4週ごとに控えも取ります。</p><div class="row"><button onclick="storeCheckpoint(true)">控えを取る</button><button onclick="loadCheckpoint()">控えに戻す</button></div><p>端末を替えるときは書き出してください。</p><div class="row"><button onclick="exportSave()">ファイルに書き出す</button><button onclick="document.getElementById('import').click()">ファイルから読み込む</button><input id="import" type="file" accept=".json,application/json" hidden onchange="importSave(this)"><button onclick="textBackup()">テキストで移す</button></div>
  <h2>画面</h2><p>iPhoneでは、共有ボタンの「ホーム画面に追加」から開くと画面いっぱいで遊べます。</p><div class="row"><button onclick="toggleFullscreen()">全画面にする</button><button onclick="titleScreen()">厩舎を切り替える</button></div>
  <h2>初期化</h2><div class="row"><button class="danger" onclick="resetSave()">この厩舎を消す</button></div>
  <details><summary>検証用</summary>${check('試走・資料を表示', 'devMode', state.devMode)}${state.devMode ? `<div class="row"><button onclick="homeInfo('simulation')">試走</button><button onclick="homeInfo('archive')">資料</button><button onclick="assetPanel()">画像の差し替え</button></div>` : ''}</details></section></div></div>`;
}

/* ───────── 成長記：牧場取材5回。文面から素質を読む（序盤ほど当てにならない） ───────── */
const GROWTH_NOTES = [
  ['誕生', '生後1日', ['立ち上がるまでに一時間。母馬はずっと鼻先を寄せていた。', '三十分で立った。乳の飲みっぷりがいい。', '十分で立ち、その足で馬房を一周した。', '夜明け前に生まれ、日が昇るころには走っていた。']],
  ['離乳', '生後半年', ['母と離れた夜は朝まで鳴いた。牧夫が一晩そばにいた。', '翌朝にはもう飼い葉桶を空にしていた。', '鳴いたのは一度だけ。群れの先頭をもう譲らない。', '年上の馬が道をあけた。誰も教えていない。']],
  ['放牧', '1歳の夏', ['群れの後ろをのんびりついて回る。人なつこさは一番。', '雨上がりの坂を、脚を取られずに上がってくる。', '柵の端から端まで、群れを五馬身ちぎって止まった。', '隣の牧場から見物が来る。柵の外に車が並んだ。']],
  ['馴致', '2歳の春', ['鞍に慣れるのに三週間。あわてず進める。', '三日目、乗り手が「背中がやわらかい」と言った。', '初めて人を乗せた日、乗り手が黙って親指を立てた。', '計測係が時計を二度押し直した。壊れてはいなかった。']],
  ['出発', '2歳の秋', ['まだ幼い。使いながら良くなる、と場長は言う。', '追えば追うだけ動く。あとは競馬を覚えるだけ。', '併せた古馬が先に音を上げた。場長の口数が減った。', '場長は馬運車が見えなくなるまで帽子を取っていた。']]
];
function growthStory(h) {
  const q = h.initialQuality ?? h.quality, band = q < 58 ? 0 : q < 72 ? 1 : q < 86 ? 2 : 3;
  const roll = tag => visualByte(h.id + '|growth', tag) / 256, doubt = [.5, .4, .3, .2, .05];
  return GROWTH_NOTES.map(([title, when, notes], i) => {
    const b = clamp(band + (roll('n' + i) < doubt[i] ? (roll('s' + i) < .5 ? -1 : 1) : 0), 0, 3);
    return { title, when, note: notes[b], mark: ['', '△', '○', '◎'][b] };
  });
}
function coatChange(h) {
  if ((h.initialQuality ?? h.quality) < 80 || visualByte(h.id + '|growth', 'coat') / 256 > .1) return null;
  return ['白毛', '青毛', '尾花栗毛'][visualByte(h.id + '|growth', 'coat2') % 3];
}
function birthCut(h, opts, done) { h && (window.__foalEvo = !!opts?.evo); done?.(); }
function playGrowth(h, replay = true) {
  if (!h || document.querySelector('dialog.growth')) return;
  const story = growthStory(h), change = replay ? null : coatChange(h);
  if (change) applyFilmMutation(h, change);
  const evo = !replay && window.__foalEvo;
  window.__foalEvo = false;
  const d = document.createElement('dialog');
  d.className = 'growth page-dialog';
  d.innerHTML = `<header class="page-head"><h2>成長記</h2><span>父 ${esc(h.parents?.[0] || '不明')}　母 ${esc(h.parents?.[1] || '不明')}</span><button class="cta">${replay ? '閉じる' : '名前をつける'}</button></header><ol class="episodes">${story.map((s, i) => `<li><figure class="photo-print" style="--grow:${.62 + i * .095}">${horseFigure(h, i < 3 ? 'foal' : undefined)}</figure><h3>${s.title}<small>${s.when}</small></h3><p>${s.note}</p><i class="mark" aria-label="記者の印">${s.mark}</i></li>`).join('')}</ol>${change || evo ? `<p class="growth-news">${change ? `毛色が${change}に変わった。` : ''}${evo ? `特性「${esc(h.trait)}」が開花。` : ''}</p>` : ''}`;
  let shown = 0, timer = 0;
  const items = [...d.querySelectorAll('li')], quiet = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const step = () => { if (shown >= items.length) return; items[shown++].classList.add('in'); if (shown === items.length) d.classList.add('all'); else timer = setTimeout(step, 1250); };
  const end = () => { clearTimeout(timer); d.close(); d.remove(); if (!replay) nameFoal(h); };
  d.querySelector('.cta').onclick = end;
  d.oncancel = e => { e.preventDefault(); end(); };
  d.querySelector('ol').onclick = () => { clearTimeout(timer); items.forEach(x => x.classList.add('in')); shown = items.length; d.classList.add('all'); };
  document.body.appendChild(d);
  d.showModal();
  if (quiet) d.querySelector('ol').click(); else step();
}
function nameFoal(h) {
  try { sfx('great'); } catch { }
  const coat = lookLabel(h).split(' ／ ')[0] || '', t = h.stats.temper;
  const who = `${coat}の${h.sex === '牝' ? '牝' : '牡'}。${t >= 70 ? '気が強く、人の手を焼かせる。' : t >= 40 ? '元気がよく、よく食べる。' : 'おとなしく、人をよく見ている。'}`;
  const d = document.createElement('dialog');
  d.className = 'birth naming page-dialog';
  d.innerHTML = `<header class="page-head"><h2>馬名登録</h2><span>第${h.gen}代</span></header><div class="naming-body"><div>${photo(h, `父 ${esc(h.parents[0])}　母 ${esc(h.parents[1])}`)}<p>${esc(who)}</p><p>${h.theories.filter(x => !/未登録|なし/.test(x)).map(x => `<span class="tag">${esc(theoryName(x))}</span>`).join('')}</p></div>
  <form method="dialog"><label for="birthName">馬名（18文字まで）</label><input id="birthName" maxlength="18" value="${esc(h.name)}" autocomplete="off"><div class="row"><button type="button" onclick="autoFoalName()">別の候補</button><button type="button" aria-pressed="${!!state.kanmuriOn}" onclick="toggleKanmuri(this)">冠名 ${state.kanmuriOn ? 'ON' : 'OFF'}</button><button type="button" onclick="toggleBirthTree(this)">血統表</button></div><div class="birth-tree" hidden>${[1, 2, 3, 4, 5].map(g => `<p><b>${g}代前</b>　${(h.ancestry[g] || []).filter(Boolean).map(esc).join('、') || '未登録'}</p>`).join('')}</div><button type="submit" class="cta birth-decide">この名前で登録する</button></form></div>`;
  d.addEventListener('cancel', e => e.preventDefault());
  d.querySelector('form').onsubmit = e => {
    e.preventDefault();
    let name = document.getElementById('birthName').value.trim() || h.name;
    if (state.kanmuriOn && state.kanmuri && !name.startsWith(state.kanmuri)) name = (state.kanmuri + name).slice(0, 18);
    h.name = name; h.namingPending = false; h.ancestry[0] = [h.name];
    d.close(); d.remove(); render(); openMenu('condition');
  };
  document.body.appendChild(d);
  d.showModal();
}
function autoFoalName() {
  const el = document.getElementById('birthName');
  if (el) el.value = pick(['アステル', 'ノース', 'グラン', 'シルク', 'ルミナス', 'カゼノ', 'ハルノ', 'トワイライト', 'ミナト', 'アオイ', 'セイラン', 'コハク']) + pick(['クラウン', 'スター', 'ウィンド', 'ベル', 'ロード', 'シャトル', 'リズム', 'ノート', 'フラッグ', 'メロディ', 'アロー', 'ハーバー']);
}

/* ───────── 引退の紙面 ───────── */
function confirmRetirement(id) {
  const h = current(), menu = document.getElementById('menuDialog');
  if (!h || h.id !== id || locked || weekInProgress || retirementReason(h) || !menu.open || menu.dataset.view !== 'retireConfirm') return;
  const stud = h.sex !== 'セン';
  retire(h);
  closeMenu();
  const best = [...h.results].filter(r => r.place === 1).sort((a, b) => (b.prize || 0) - (a.prize || 0)).slice(0, 4);
  facilityView('retired', stud ? '引退・繁殖入り' : '引退', `<div class="farewell"><div><p class="kicker">引退</p><h1>${esc(h.name)}<br>${wins(h) ? `${wins(h)}勝を残し去る` : '静かに去る'}</h1><p class="deck">${h.results.length}戦${wins(h)}勝　獲得賞金${num(h.earnings)}枚　第${h.gen}代</p>${best.length ? `<ul>${best.map(r => `<li>${gradeTag(r.grade)}<b>${esc(r.name)}</b><span>${dateLabel(r.at)}</span></li>`).join('')}</ul>` : ''}<p>${h.earnings >= 3000 ? '殿堂入り。殿堂記念と殿堂馬リーグに出走できます。' : stud ? '次の代の親として選べます。' : ''}</p><div class="row">${stud ? `<button class="cta" onclick="breedFromRetired('${h.id}')">この馬の仔をつくる</button><button onclick="breedingPartners('${h.id}')">相手を比べる</button>` : ''}</div></div>${photo(h)}</div>`);
}

/* ───────── セリ ───────── */
function auctionView() {
  const b = auctionBid, lot = auctionLots()[b.lot], idle = b.busy || b.sold;
  const lead = b.sold ? 'あなたが落札しました' : b.leader === 'player' ? 'あなたが最高値' : b.leader === 'npc' ? 'ほかの馬主が最高値' : '入札を待っています';
  facilityView('auctionBid', 'セリ市', `<div class="bidding"><section><p class="role">${esc(lot.sex)}・当歳</p><h2>${esc(lot.sire.name)}<small>×</small>${esc(lot.dam.name)}</h2><figure class="photo"><div class="photo-print">${horseArt({ ...lot.dam, color: lot.dam.color || '鹿毛' })}</div></figure></section><section class="verdict"><p>${lead}</p><p class="price ${b.leader === 'player' || b.sold ? 'yours' : ''}">${num(b.price)}<small>枚</small></p><p>手持ち ${num(state.medals)}枚</p><div class="row">${[100, 1000].map(n => `<button class="cta" onclick="bidAuction(${n})" ${idle || state.medals < b.price + n ? 'disabled' : ''}>＋${num(n)}</button>`).join('')}<button onclick="passAuction()" ${idle ? 'disabled' : ''}>降りる</button></div><ul class="bid-log">${(b.log || []).slice(-6).reverse().map(x => `<li>${esc(x)}</li>`).join('')}</ul></section></div>`);
}

const theoryName = x => x === 'レジェンド生産' ? '名馬の配合' : x;

/* ───────── 頭絡（馬具くじの景品をつける） ───────── */
function accOpen() {
  const h = current();
  if (!h) return;
  const own = [0, ...(state.progress.gear || [])], names = ['革', '緋', '紺', '金'], colors = ['#663d24', '#a0383b', '#354e88', '#b8892b'];
  facilityView('accessory', '頭絡', `<div class="tack-page">${photo(h, `${h.name}　${names[h.tack || 0]}の頭絡`, 'head')}<div class="tack-list">${names.map((n, i) => `<button aria-pressed="${(h.tack || 0) === i}" ${own.includes(i) ? `onclick="wearTack(${i})"` : 'disabled'}><i style="background:${colors[i]}"></i>${n}${own.includes(i) ? '' : '<small>未入手</small>'}</button>`).join('')}<p>緋・紺・金は「血統書くじ」の馬具から出る。能力は変わらない</p></div></div>`);
}
function wearTack(i) { const h = current(); h.tack = i; save(); accOpen(); }
