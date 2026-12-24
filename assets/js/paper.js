/* Thoroughbred Chronicle — 紙面UI
   画面を「週刊の競馬新聞」として組む。index.html の本体より先に読み込み、
   ここで定義した関数を本体側が呼び出す（state などは本体のグローバル）。 */
'use strict';

const PAPER_NAV = [
  ['home', '一面', "go('home')"],
  ['stable', '厩舎', "go('stable')"],
  ['program', '番組', "homeInfo('program')"],
  ['breed', '生産', "go('breed')"],
  ['predict', '馬券', "homeInfo('predict')"],
  ['library', '資料室', "go('library')"]
];
/* 難しさの調整値。相手の強さ・斤量・馬体重・血の積み重ねはここだけで決まる */
const BALANCE = {
  rise: { 条件戦: -9, OP: 13, 特別: 13, 重賞: 16, GIII: 19, GII: 21, GI: 22, 国際GI: 18, 招待: 15, 決勝: 11 },
  luck: 12,    // 当日の出来の振れ幅
  kg: .35,     // ベスト体重から6kgを超えた分の、1kgごとの割引
  load: 1.5,   // 背負う斤量1kgごとの割引
  blood: .65   // 親の素質が仔の成長上限に効く強さ
};
/* 単勝オッズ：試走で数えた勝率から1割強を引いたもの。馬券・出馬表・中継で同じ値になる */
const winOdds = list => betProbs(list.map(v => ({ name: v.name, own: v.own, ability: v.estimate ?? v.ability ?? v.score }))).map(p => .88 / p).map(o => o >= 100 ? String(Math.round(o)) : Math.max(1, o).toFixed(1));
const levelOf = r => r.level + (BALANCE.rise[r.grade] || 0);
/* 斤量：GIは定量。GIIはGI勝ち、それ以下は重賞勝ちで1kgずつ重くなる。勝った馬ほど上の舞台が得になる */
function overload(h, r) {
  if (['GI', '国際GI', '招待', '決勝', '条件戦', '新馬'].includes(r.grade)) return 0;
  const worth = r.grade === 'GII' ? { GI: 1, 国際GI: 1, 招待: 2, 決勝: 2 } : { GIII: 1, 重賞: 1, GII: 1.5, GI: 2, 国際GI: 2, 招待: 3, 決勝: 3 };
  const kg = h.results.reduce((n, x) => n + (x.place === 1 ? worth[x.grade] || 0 : 0), 0);
  return Math.min(r.grade === 'GII' ? 3 : 6, Math.floor(kg * 2) / 2);
}
const num = n => Number(n || 0).toLocaleString();
const signed = n => (n > 0 ? '+' : n < 0 ? '−' : '±') + Math.abs(n);

function drawNav(page) {
  const el = document.getElementById('nav');
  if (!el) return;
  const waiting = facilityBadge('quest') + facilityBadge('gifts') + facilityBadge('farm');
  const inLibrary = ['library', 'records', 'settings', 'studbook', 'campaign'].includes(state.tab);
  const opened = ['program', 'predict'].includes(page) ? page : ['mates', 'pairtree', 'legend', 'confirmBreed', 'pairHelp', 'charm'].includes(page) ? 'breed' : page && !['entry', 'detail', 'history', 'pedigree', 'traits', 'titles', 'center', 'rest', 'race', 'finalResult', 'invite', 'expedition', 'ff', 'retireConfirm', 'confirmBreed', 'charm', 'pairHelp'].includes(page) ? 'library' : null;
  el.innerHTML = PAPER_NAV.map(([id, label, act]) => {
    const on = opened ? id === opened : id === state.tab || (id === 'library' && inLibrary);
    return `<button ${on ? 'aria-current="page"' : ''} onclick="${act}"><span>${label}</span>${id === 'library' && waiting ? '<i title="届け物があります"></i>' : ''}</button>`;
  }).join('');
}

/* ───────── 紙面の部品 ───────── */
function photo(h, caption, mode = 'adult') {
  return `<figure class="photo"><div class="photo-print">${horseFigure(h, mode)}</div>${caption ? `<figcaption>${esc(caption)}</figcaption>` : ''}</figure>`;
}
function staffNote(text) {
  const s = Number(state.secretary) || 0;
  return `<div class="staff-note"><span class="staff-image portrait${s}" aria-hidden="true"></span><p>${esc(text)}<b>${esc(secretaries[s])}</b></p></div>`;
}
function gradeTag(g) {
  const label = gradeLabel(g);
  return `<span class="g g-${esc(label)}">${esc(label)}</span>`;
}
function surfaceTag(apt, distance) {
  return `<span class="${apt === 'ダート' ? 'dirt' : 'turf'}">${apt === 'ダート' ? 'ダ' : esc(apt)}${distance || ''}</span>`;
}
function weeksAway(at) {
  const d = at - state.clock;
  return d <= 0 ? '今週' : d === 1 ? '来週' : d + '週後';
}

/* 大きな出来事はすべて「号外」で知らせる */
function extra({ kicker = '号外', headline, deck = '', body = '', host = null, hold = 7000 }) {
  document.getElementById('extra')?.remove();
  const el = document.createElement('div');
  el.id = 'extra';
  el.setAttribute('role', 'status');
  el.innerHTML = `<article><b class="extra-tab">${esc(kicker)}</b><div><h2>${esc(headline)}</h2>${deck ? `<p>${esc(deck)}</p>` : ''}${body}</div></article>`;
  el.onclick = () => el.remove();
  (host || document.querySelector('dialog[open]') || document.body).appendChild(el);
  if (hold) setTimeout(() => el.remove(), hold);
  return el;
}

/* ───────── 馬の状態を言葉にする ───────── */
function fatigueStep(v) { return v >= 70 ? 4 : v >= 50 ? 3 : v >= 32 ? 2 : v >= 16 ? 1 : 0; }
const FATIGUE_WORDS = ['すっきり', '軽い張り', '疲れ気味', '疲れが濃い', '限界'];
const FEEL_WORDS = v => v >= 80 ? '絶好調' : v >= 60 ? '好調' : v >= 40 ? '普通' : '不調';
function restLabel(h, at = state.clock) {
  const last = h.results.at(-1);
  if (!last) return '初戦';
  const gap = at - last.at;
  return gap <= 1 ? '連闘' : '中' + (gap - 1) + '週';
}

/* 記者の印：勝つ見込みを相手の力量から見積もる。週と馬ごとの読み違いを含む */
function tipOf(h, r, at = nextDate(r)) {
  const field = plannedField(h, r, at).filter(v => !v.own);
  const mood = ((visualSeed(h.id + r.id + at) % 100) / 100 - .5) * 5;
  const mine = ownScore(h, r, at) + mood;
  const L = BALANCE.luck;
  let hit = 0;
  for (let i = 0; i < 160; i++) {
    const a = mine + ((i * 7919 % 160) / 160 - .5) * 2 * L;
    if (field.every((v, k) => a > v.ability + ((visualSeed(v.name) + i * 104729 + k * 7) % 997) / 997 * (2 * L + 3) - L - 1)) hit++;
  }
  const p = hit / 160;
  /* 印は出馬表と同じ「力の順」、言葉は「勝てる見込み」 */
  const rank = field.filter(v => v.ability > mine - mood).length;
  return { p, mark: ['◎', '○', '▲', '△', '△'][rank] || '', word: p >= .5 ? '勝ち負け' : p >= .3 ? '有力' : p >= .15 ? '一発はある' : p >= .05 ? '苦しい' : '相手が強い' };
}
function paceOf(h, r, at, style = h.style) {
  const runs = plannedField(h, r, at).map(v => v.own && v.name === h.name ? style : v.own ? (state.horses.find(x => x.name === v.name)?.style || '先行') : rivalStyle(v.name));
  const front = runs.filter(x => x === '逃げ').length;
  return front >= 3 ? { word: 'ハイペース', note: '前がやり合う。差し・追込に向く流れ', front }
    : front === 1 ? { word: 'スロー', note: '単騎の逃げが残りやすい', front }
      : front === 0 ? { word: '読みづらい', note: '行く馬がいない。思い切った先行も', front }
        : { word: '平均', note: '位置取りの差が出にくい', front };
}
function goingOf(r, at) { return (at + r.distance / 100) % 5 === 0 ? '稍重' : '良'; }

/* ───────── 一面 ───────── */
function leadStory() {
  const all = state.horses, last = state.clock - 1;
  const ran = all.flatMap(h => h.results.filter(r => r.at === last).map(r => ({ h, r })))
    .sort((a, b) => a.r.place - b.r.place)[0];
  if (ran) {
    const { h, r } = ran, g = gradeLabel(r.grade), pop = r.popularity ? r.popularity + '番人気' : '';
    const deck = [g, r.name, r.course, r.apt + r.distance + 'm', pop, r.weight ? r.weight + 'kg' : '', r.rider && r.rider + '騎乗'].filter(Boolean).join('　');
    if (r.place === 1) return { h, kicker: '先週の結果', head: `${h.name}　${r.name}を制す`, deck, win: true };
    if (r.place <= 3) return { h, kicker: '先週の結果', head: `${h.name}　${r.place}着　${r.popularity > r.place ? '人気を上回る' : 'あと一歩'}`, deck };
    return { h, kicker: '先週の結果', head: `${h.name}　${r.place}着に終わる`, deck };
  }
  if (!all.length) return { kicker: '厩舎便り', head: '馬房に空き　次の一頭を', deck: '生産か市場で新しい馬を迎えられる。', act: ["go('breed')", '生産へ'] };
  const pick = f => all.find(f);
  let h;
  if ((h = pick(x => x.namingPending))) return { h, kicker: '誕生', head: '新しい仔　名前を待つ', deck: `父 ${h.parents?.[0] || ''}　母 ${h.parents?.[1] || ''}` };
  if ((h = pick(x => x.entry && x.entry.at <= state.clock))) {
    const r = races.find(v => v.id === h.entry.id);
    return { h, kicker: '今週出走', head: `${h.name}　${r.name}へ`, deck: `${gradeLabel(r.grade)}　${r.course || ''}${r.apt}${r.distance}m　${restLabel(h)}　${h.weight}kg`, act: [`homeHorse('${h.id}')`, '厩舎へ'] };
  }
  if ((h = pick(x => x.week <= 0 && !x.trip))) return { h, kicker: '現役生活に幕', head: `${h.name}　競走生活を終える`, deck: `${h.results.length}戦${wins(h)}勝　獲得賞金 ${num(h.earnings)}枚`, act: [`homeHorse('${h.id}');transferToBreeding()`, '繁殖入りへ'] };
  if ((h = pick(x => !x.debutDone))) return { h, kicker: '新馬', head: h.conditionResults.length ? `${h.name}　入厩まであと${3 - h.conditionWins}勝` : `${h.name}　初陣へ`, deck: `父 ${h.parents?.[0] || ''}　母 ${h.parents?.[1] || ''}　${h.weight}kg`, act: [`homeHorse('${h.id}')`, 'レースを選ぶ'] };
  if ((h = pick(x => x.entry))) {
    const r = races.find(v => v.id === h.entry.id);
    return { h, kicker: '次走', head: `${h.name}　${r.name}まで${h.entry.at - state.clock}週`, deck: `${gradeLabel(r.grade)}　${r.course || ''}${r.apt}${r.distance}m　現在 ${h.weight}kg（ベスト ${signed(h.weight - h.ideal)}）` };
  }
  h = current() || all[0];
  const diff = h.weight - h.ideal;
  if (Math.abs(diff) >= 8) return { h, kicker: '調整', head: diff > 0 ? `${h.name}　${diff}キロ重い` : `${h.name}　${-diff}キロ細い`, deck: '出走を選ぶ前に体を戻しておきたい。' };
  return { h, kicker: '厩舎便り', head: `${h.name}　次走を探る`, deck: `残り${h.week}週　${restLabel(h)}　${FEEL_WORDS(h.condition)}` };
}
function issueNo() { return state.clock + 1; }

function home() {
  const lead = leadStory(), week = currentProgram(), invite = homeInvites();
  const [m, w] = months[state.clock % 52];
  const rows = state.horses.map(h => {
    const next = h.entry && races.find(r => r.id === h.entry.id), diff = h.weight - h.ideal;
    const work = !h.debutDone ? `あと${3 - h.conditionWins}勝` : h.week <= 0 ? '引退' : h.location !== 'stable' ? status(h) : next ? `${weeksAway(h.entry.at)} ${next.name}` : '次走未定';
    return `<tr onclick="homeHorse('${h.id}')"><th scope="row"><button>${esc(h.name)}</button></th><td>${h.sex}${horseAge(h)}</td><td class="n">${h.weight}<small class="${Math.abs(diff) > 6 ? 'off' : ''}">${signed(diff)}</small></td><td>${FEEL_WORDS(h.condition)}</td><td class="n">${h.week}週</td><td class="next">${esc(work)}</td></tr>`;
  }).join('');
  return `<div class="front">
  <aside class="masthead"><div class="daiji">サラブレッド<br>クロニクル</div><p>第${issueNo()}号<br>${seasonAt(state.clock)}年<br>${m}月${w}週</p></aside>
  <article class="lead ${lead.win ? 'is-win' : ''}">
    <p class="kicker">${esc(lead.kicker)}</p><h1>${esc(lead.head).replace('　', '<br>')}</h1><p class="deck">${esc(lead.deck)}</p>
    ${lead.h ? photo(lead.h, '') : ''}${lead.act ? `<button class="cta" onclick="${lead.act[0]}">${lead.act[1]}</button>` : ''}
  </article>
  <section class="this-week"><h2>今週の番組</h2>${invite}<ul>${week.slice(0, 7).map(r => `<li>${gradeTag(r.grade)}<b>${esc(r.name)}</b><span>${esc(r.course || '')}${surfaceTag(r.apt, r.distance)}</span></li>`).join('') || '<li class="none">重賞の開催はありません</li>'}</ul>
    ${staffNote(secretaryTip(current()))}</section>
  <section class="my-stable"><h2>わが厩舎<small>${state.horses.length}/${stallCount()}頭</small><small>メダル ${num(state.medals)}</small><small>蹄鉄 ${num(state.progress.gems)}</small></h2>
    <table><tbody>${rows || '<tr><td>在籍馬なし</td></tr>'}</tbody></table>
    <div class="front-actions"><button class="cta" onclick="runWeek()" ${state.horses.length ? '' : 'disabled'}>全馬の指示を確定して1週進める</button><button onclick="fastForwardSheet()">早送り</button></div></section>
  </div>`;
}
function fastForwardSheet() {
  facilityView('ff', '早送り', `<p>期間中、現役馬は放牧になります。出走登録中・委託中・遠征中の馬は対象外です。レースは結果だけ反映します。</p><label>期間<select id="ffWeeks">${[2, 4, 8, 12, 20].map(n => `<option value="${n}" ${n === 4 ? 'selected' : ''}>${n}週</option>`).join('')}</select></label><button class="gold" onclick="fastForward()">早送りする</button>`);
}

/* ───────── 今週の指示 ───────── */
const REST = { id: 5, name: '休養', effect: '疲労回復・調子回復', weight: 3, cost: 4, lock: '' };
function trainChoices(h) {
  const list = careOptions(h, 'train').filter(v => v.id !== 5);
  return [REST, ...list];
}
function feedChoices(h) {
  const inv = state.progress.inventory;
  const farm = careOptions(h, 'feed', '農園').filter(v => inv[v.id] > 0);
  const gift = careOptions(h, 'feed', 'プレゼント');
  const usual = careOptions(h, 'feed', '通常').filter(v => v.id !== 3 || inv.feed > 0);
  return [...gift, ...usual, ...farm];
}
function planOf(h) {
  const t = trainChoices(h), f = feedChoices(h), p = h.plan || {};
  const racing = h.entry && h.entry.at <= state.clock;
  const open = v => v && !v.lock;
  let tv = racing ? null : t.find(v => v.id === p.t && open(v));
  if (racing && p.raceT === state.clock) tv = t.find(v => v.id === p.t && open(v)) || null;
  const off = h.weight - h.ideal;
  if (!tv && !racing && p.t !== 'none') tv = h.fatigue >= 45 ? REST : t.find(v => v.id === recommendedCourse(h)) || t[1];
  if (p.t === 'none' && !racing) tv = null;
  let fv = f.find(v => v.id === p.f && open(v));
  if (!fv && p.f !== 'none' && (off <= 6 || h.fatigue >= 30)) fv = f.find(v => v.id === (h.fatigue >= 30 ? 4 : off < -4 ? 0 : 1) && open(v)) || f[0];
  return { t: tv, s: [0, 1, 2].includes(p.s) ? p.s : off > 6 ? 2 : off < -4 ? 0 : 1, f: fv || null, racing };
}
const hasStrength = v => v && [0, 1, 2, 6, 8].includes(v.id);
function planWeight(p) {
  const t = !p.t ? 0 : typeof p.t.id === 'number' ? trainingWeight(p.t.id, hasStrength(p.t) ? p.s : 1) : p.t.weight;
  return t + (p.f ? p.f.weight : 0) + 2 - (p.racing ? 5 : 0);
}
function planFatigue(h, p) {
  let v = h.fatigue;
  if (!p.t) v -= p.racing ? 0 : 6;
  else if (typeof p.t.id === 'number') v += workouts[p.t.id][3] * (hasStrength(p.t) ? [.8, 1, 1.3][p.s] : 1);
  else v += ({ spa: -37, wood: 0, secret: 17, partner: 12 })[p.t.id] || 0;
  v = clamp(v);
  if (p.f) v += p.f.id === 'feast' ? -22 : typeof p.f.id === 'number' ? feeds[p.f.id][2] : -(FARM_CROPS[p.f.id]?.fatigue || 0);
  if (p.racing) v = clamp(v) + 24;
  return clamp(v);
}
function setPlan(patch) {
  const h = current();
  if (!h) return;
  h.plan = { ...(h.plan || {}), ...patch };
  if (h.entry && h.entry.at <= state.clock && 't' in patch) h.plan.raceT = state.clock;
  save();
  paint('#sheet', instructionSheet(h));
}
function paint(sel, html) {
  const el = document.querySelector(sel);
  if (!el) { render(); return; }
  const scroll = [...el.querySelectorAll('.choices')].map(x => x.scrollLeft), top = el.scrollTop;
  el.innerHTML = html;
  [...el.querySelectorAll('.choices')].forEach((x, i) => { x.scrollLeft = scroll[i] || 0; });
  el.scrollTop = top;
}

function weightRuler(h, after) {
  const span = 24, pos = v => clamp(50 + (v - h.ideal) / span * 50, 2, 98);
  return `<div class="ruler" role="img" aria-label="現在${h.weight}キロ、来週${after}キロ、ベスト${h.ideal}キロ"><span class="zone" style="left:${pos(h.ideal - 6)}%;right:${100 - pos(h.ideal + 6)}%"></span><i class="best"></i><i class="now" style="left:${pos(h.weight)}%"></i><i class="then" style="left:${pos(after)}%"></i></div>`;
}
function instructionSheet(h) {
  if (h.trip) return `<div class="idle"><h2>遠征中</h2><p>${esc(h.trip.route)}　${status(h)}</p></div>${commitBar(h, '1週進める')}`;
  if (h.week <= 0) return `<div class="idle"><h2>競走生活を終えました</h2><p>${h.results.length}戦${wins(h)}勝　獲得賞金 ${num(h.earnings)}枚</p><button class="cta" onclick="transferToBreeding()">繁殖入りの手続きへ</button></div>`;
  if (!h.debutDone) return debutSheet(h);
  if (h.debutReport) return `<div class="idle"><h2>入厩の手続き</h2><p>条件戦を${h.conditionResults.length}戦${h.conditionWins}勝で卒業。</p><button class="cta" onclick="openMenu('condition')">最終成績と入厩</button></div>`;
  if (h.location === 'pasture') return `<div class="idle"><h2>放牧中</h2><p>現役の残り週は減りません。疲れは週ごとに抜けていきます。</p><div class="row"><button onclick="returnStable()" ${h.pastureWeeks === 0 ? 'disabled' : ''}>入厩させる</button></div></div>${commitBar(h, '1週進める')}`;
  if (h.location === 'center') return `<div class="idle"><h2>外厩に委託中</h2><p>残り${h.centerJob?.left ?? ''}週。</p><div class="row"><button onclick="openMenu('center')">委託の内容</button></div></div>${commitBar(h, '1週進める')}`;

  const p = planOf(h), after = h.weight + planWeight(p), tired = planFatigue(h, p);
  const trains = trainChoices(h), feedsList = feedChoices(h);
  const chip = (v, on, act) => `<button aria-pressed="${on}" ${v.lock ? 'disabled' : ''} onclick="${act}"><b>${esc(v.name)}</b><small>${esc(v.lock || '')}</small></button>`;
  const crop = v => typeof v.id === 'string' && v.id !== 'feast' ? ` ×${state.progress.inventory[v.id]}` : v.id === 3 ? ` ×${state.progress.inventory.feed}` : '';
  const strength = hasStrength(p.t) ? `<div class="seg" role="group" aria-label="強さ">${['馬なり', '強め', '一杯'].map((n, i) => `<button aria-pressed="${p.s === i}" onclick="setPlan({s:${i}})">${n}<small>${signed(trainingWeight(p.t.id, i))}</small></button>`).join('')}</div>`
    : p.t?.id === 'secret' ? `<div class="seg">${SECRET_CHOICES.map(([st, key], i) => `<button aria-pressed="${(h.plan?.c || 0) === i}" onclick="setPlan({c:${i}})">${st}<small>${statNames[key]}</small></button>`).join('')}</div>`
      : p.t?.id === 'partner' ? `<div class="seg">${partnerTiers(p.t.card).map(n => { const need = partnerUnlock(p.t.card, n), lv = state.progress.awake[p.t.card.id] || 0; return `<button aria-pressed="${(h.plan?.c || 1) === n}" ${need > lv ? 'disabled' : ''} onclick="setPlan({c:${n}})">併せ${n}<small>${partnerFee(p.t.card, n)}枚</small></button>`; }).join('')}</div>`
        : '';
  const done = h.lastWorkout && h.lastWorkout.at === state.clock - 1 ? h.lastWorkout : null;
  const gains = done ? done.gains.filter(g => g.to > g.from + .01) : [];
  return `<header class="sheet-head"><h2>今週の指示</h2>${done ? `<p class="last-week">先週 ${esc(done.name)}：${gains.length ? gains.map(g => `<b class="${g.to - g.from >= 2 ? 'big' : ''}">${statNames[g.key]}${g.to - g.from >= 2 ? '大きく伸びる' : '前進'}</b>`).join(' ') : '変わらず'}</p>` : ''}</header>
  <section class="ins"><h3>追い切り</h3><div class="choices">${chip({ name: 'なし', lock: '' }, !p.t, "setPlan({t:'none'})")}${trains.map(v => chip(v, p.t?.id === v.id, `setPlan({t:${typeof v.id === 'number' ? v.id : `'${v.id}'`}})`)).join('')}</div>
    <p class="effect">${p.t ? esc(p.t.effect) : p.racing ? '出走する週は追わずに臨む' : '軽く動かすだけ。疲れは少し抜ける'}</p>${strength}</section>
  <section class="ins"><h3>飼い葉</h3><div class="choices">${chip({ name: 'なし', lock: '' }, !p.f, "setPlan({f:'none'})")}${feedsList.map(v => chip({ ...v, name: v.name + crop(v) }, p.f?.id === v.id, `setPlan({f:${typeof v.id === 'number' ? v.id : `'${v.id}'`}})`)).join('')}</div><p class="effect">${p.f ? esc(p.f.effect) : ''}</p></section>
  <section class="ins forecast"><h3>来週</h3><div class="scale"><b>${h.weight}</b><span>→</span><b class="${Math.abs(after - h.ideal) > 6 ? 'off' : 'ok'}">${after}</b><small>kg　ベスト${h.ideal}（${signed(after - h.ideal)}）</small></div>${weightRuler(h, after)}
    <p class="tired s${fatigueStep(tired)}"><span>疲れ</span>${FATIGUE_WORDS[fatigueStep(h.fatigue)]} <i>→</i> <b>${FATIGUE_WORDS[fatigueStep(tired)]}</b></p></section>
  ${raceSection(h, p)}
  ${commitBar(h, p.racing ? 'レースへ' : 'この指示で1週進める')}`;
}
function commitBar(h, label) {
  const others = state.horses.filter(x => x.id !== h.id && ready(x)).length;
  return `<footer class="commit"><button class="cta" onclick="runWeek()">${label}</button>${others ? `<small>ほか${others}頭も前回の指示で進む</small>` : ''}</footer>`;
}

function raceSection(h, p) {
  if (h.entry) {
    const r = races.find(x => x.id === h.entry.id), pace = paceOf(h, r, h.entry.at, h.tactics?.style || h.style);
    return `<section class="ins race-plan"><h3>出走</h3><div class="entered"><p>${gradeTag(r.grade)}<b>${esc(r.name)}</b><span>${esc(r.course || '')}${surfaceTag(r.apt, r.distance)}</span></p><p class="effect">${weeksAway(h.entry.at)}　${restLabel(h, h.entry.at)}　馬場 ${goingOf(r, h.entry.at)}　流れ ${pace.word}　${esc(h.tactics?.style || h.style)}・${esc(riders[h.tactics?.rider]?.[0] || '騎手未定')}</p><div class="row"><button onclick="entrySheet()">出馬表・作戦</button><button onclick="cancelEntry()">取り消す</button></div></div></section>`;
  }
  const list = upcoming(h).slice(0, 4);
  return `<section class="ins race-plan"><h3>次走候補</h3>${list.length ? `<ul>${list.map(({ r, at, tip }) => `<li><button onclick="prepareEntry('${r.id}',${at})"><i class="mark">${tip.mark}</i>${gradeTag(r.grade)}<b>${esc(r.name)}</b><span>${surfaceTag(r.apt, r.distance)}</span><small>${weeksAway(at)}・${restLabel(h, at)}</small></button></li>`).join('')}</ul>` : '<p class="effect">条件の合うレースがしばらくありません。</p>'}<button class="text" onclick="openMenu('race')">番組表から選ぶ</button></section>`;
}
function upcoming(h, span = 10) {
  return calendarRaces.map(r => ({ r, at: nextDate(r) }))
    .filter(({ r, at }) => at - state.clock <= span && !r.event && recommendedRace(h, r, at))
    .map(x => ({ ...x, tip: tipOf(h, x.r, x.at) }))
    .map(x => ({ ...x, value: award(x.r.grade, 1, x.r) * x.tip.p - Math.max(0, 3 - ((x.at) - (h.results.at(-1)?.at ?? -9))) * 200 - (x.at - state.clock) * 12 }))
    .sort((a, b) => b.value - a.value).slice(0, 4).sort((a, b) => a.at - b.at);
}

function debutSheet(h) {
  const opts = conditionOptions(h), sel = conditionPickIndex(h), o = opts[sel];
  const tip = v => { const d = distanceGap(h, v.distance), s = h.apt === v.apt || h.dualSurface; return d === 0 && s ? '合いそう' : d > 0 && !s ? '不向き' : d > 0 ? '距離が微妙' : '馬場が微妙'; };
  const last = h.conditionResults.at(-1);
  return `<header class="sheet-head"><h2>${esc(conditionClass(h))}</h2><p class="last-week">3勝すると入厩。現役の50週はまだ減らない</p></header>
  <div class="ladder">${[0, 1, 2].map(i => `<span class="${i < h.conditionWins ? 'won' : ''}">${i < h.conditionWins ? '勝' : i + 1}</span>`).join('')}<small>${h.conditionResults.length}戦${h.conditionWins}勝${last ? `　前走 ${last.place}着（${last.popularity}番人気）` : ''}</small></div>
  <section class="ins"><h3>番組</h3><div class="debut-grid">${opts.map((v, i) => `<button aria-pressed="${i === sel}" onclick="conditionPick=${i};paint('#sheet',instructionSheet(current()))"><b>${surfaceTag(v.apt, v.distance)}</b><span>${esc(v.course)}</span></button>`).join('')}</div>
  <p class="effect">父と母の距離から見て、${esc(o.course)}の${o.apt}${o.distance}mは${tip(o)}</p></section>
  <footer class="commit"><button class="cta" onclick="startCondition(true)">出走する</button><button onclick="startCondition(false)">結果だけ見る</button><button class="text" onclick="omakaseCondition('${h.id}')">3勝するまで任せる</button></footer>`;
}

/* ───────── 厩舎 ───────── */
function stable() {
  const h = current();
  if (!h) return `<div class="barn empty"><div class="idle"><h2>馬房が空いています</h2><p>生産するか、市場で仔馬を落札すると厩舎に入ります。</p><div class="row"><button class="cta" onclick="go('breed')">生産へ</button><button onclick="homeInfo('auction')">市場へ</button></div></div></div>`;
  const known = h.debutDone || h.legendOrigin, [lo, hi] = horseRange(h);
  const letters = [['speed', '速'], ['stamina', '持'], ['burst', '瞬'], ['power', '根'], ['start', '出'], ['temper', '気']];
  const tabs = state.horses.length > 1 ? `<div class="horse-tabs">${state.horses.map(v => `<button aria-pressed="${v.id === h.id}" onclick="selectHorse('${v.id}')">${esc(v.name)}</button>`).join('')}</div>` : '';
  return `<div class="barn">
  <section class="file">${tabs}
    <h1>${esc(h.name)}</h1>
    <p class="vitals">${h.sex}${horseAge(h)}　${esc(h.specialStyle || h.style)}　${esc(h.growth)}　第${h.gen}代</p>
    ${photo(h, `父 ${h.parents?.[0] || '―'}　母 ${h.parents?.[1] || '―'}`)}
    <div class="letters">${letters.map(([k, n]) => `<span><small>${n}</small><b class="r-${statLetter(h, k) === '？' ? 'q' : statLetter(h, k)}">${statLetter(h, k)}</b></span>`).join('')}</div>
    <dl><dt>距離</dt><dd>${Math.max(1000, lo)}–${hi}m</dd><dt>馬場</dt><dd>${known ? (h.dualSurface ? '芝・ダート' : esc(h.apt)) : '不明'}</dd><dt>成績</dt><dd>${h.results.length}戦${wins(h)}勝</dd><dt>賞金</dt><dd>${num(h.earnings)}枚</dd><dt>調子</dt><dd>${FEEL_WORDS(h.condition)}</dd><dt>残り</dt><dd class="${h.week <= 8 ? 'off' : ''}">${h.week}週</dd></dl>
    <div class="file-links"><button onclick="openMenu('detail')">詳細</button><button onclick="openMenu('history')">戦績</button><button onclick="openMenu('pedigree')">血統</button><button onclick="openMenu('center')" ${ready(h) && !h.entry || h.location === 'center' ? '' : 'disabled'}>外厩</button><button onclick="openMenu('rest')" ${ready(h) && !h.entry ? '' : 'disabled'}>放牧</button><button onclick="transferToBreeding()">引退</button></div>
  </section>
  <section class="sheet" id="sheet">${instructionSheet(h)}</section></div>`;
}

/* ───────── 週を進める ───────── */
let quietCare = false;
async function applyPlan(h) {
  if (!ready(h)) return;
  const p = planOf(h), keep = state.selected, skip = state.skipCare;
  state.selected = h.id; state.skipCare = true; quietCare = true;
  try {
    if (p.t && !h.trainUsed) {
      if (typeof p.t.id === 'number') {
        if (state.medals >= 4) { state.medals -= 4; applyWorkout(h, p.t.id, hasStrength(p.t) ? p.s : 1, false); questCount('train'); }
      } else if (p.t.id === 'partner') { await partnerWorkout(true, h.plan?.c || 1); if (h.trainUsed) questCount('train'); }
      else { await extraCare(p.t.id === 'wood' ? 'forest' : p.t.id, h.plan?.c || 0); if (h.trainUsed) questCount('train'); }
    }
    if (p.f && !h.feedUsed) {
      if (p.f.id === 'feast') await extraCare('feast');
      else if (typeof p.f.id === 'string') careFruit(p.f.id);
      else if (p.f.id === 3 ? state.progress.inventory.feed > 0 : state.medals >= 2) { if (p.f.id === 3) state.progress.inventory.feed--; else state.medals -= 2; applyMeal(h, p.f.id, false); questCount('feed'); }
    }
  } finally { state.selected = keep; state.skipCare = skip; quietCare = false; }
}
let weekBusy = false;
async function runWeek() {
  if (weekBusy || locked || weekInProgress) return;
  weekBusy = true;
  try {
    const waiting = state.horses.filter(h => h.namingPending);
    if (waiting.length) { state.selected = waiting[0].id; showBirth(waiting[0]); return; }
    for (const h of state.horses) await applyPlan(h);
    const racing = state.horses.some(h => h.entry && h.entry.at <= state.clock);
    closeMenu();
    if (racing) state.tab = 'home';
    nextWeek();
  } finally { weekBusy = false; }
}
function weekDialog() { runWeek(); }

/* ───────── 出馬表と作戦（登録から騎手までを1枚で） ───────── */
let draftEntry = null;
function prepareEntry(id, at) {
  const h = current(), r = races.find(x => x.id === id);
  if (!h || !r || h.entry) return;
  at ??= nextDate(r);
  const why = eligible(h, r, at);
  if (why) { gameNotice(why); return; }
  const best = riders.findIndex(x => x[1] === h.style && x[2] === r.apt);
  draftEntry = { id, at, style: h.style, rider: Number.isInteger(h.regularRider) ? h.regularRider : Math.max(0, best), timing: '普通', solo: false };
  drawEntry();
}
function entrySheet() {
  const h = current();
  if (!h?.entry) return;
  draftEntry = { id: h.entry.id, at: h.entry.at, style: h.tactics?.style || h.style, rider: h.tactics?.rider ?? 0, timing: h.tactics?.timing || '普通', solo: !!h.tactics?.solo, locked: true };
  drawEntry();
}
function setEntry(patch) { Object.assign(draftEntry, patch); drawEntry(true); }
function drawEntry(keep) {
  const h = current(), d = draftEntry, r = races.find(x => x.id === d.id), at = d.at;
  const people = plannedField(h, r, at), order = [...people].sort((a, b) => b.ability - a.ability);
  const odds = winOdds(people), marks = ['◎', '○', '▲', '△', '△'];
  const pace = paceOf(h, r, at, d.style), gap = distanceGap(h, r.distance), fee = entryFee(r.grade, r), solo = singleRemaining(h, r);
  const scroll = keep ? document.querySelector('.card-table')?.scrollTop : 0, top = keep ? document.getElementById('menuDialog').scrollTop : 0;
  const extra = overload(h, r);
  const body = `<div class="entry-page"><section><div class="race-title">${gradeTag(r.grade)}<h3>${esc(r.name)}</h3><p>${weeksAway(at)}　${esc(r.course || '')}${surfaceTag(r.apt, r.distance)}　馬場 ${goingOf(r, at)}　${people.length}頭</p><p class="purse">1着 ${num(award(r.grade, 1, r))}　2着 ${num(award(r.grade, 2, r))}　3着 ${num(award(r.grade, 3, r))}　登録料 ${fee}</p></div>
  <div class="card-table"><table><thead><tr><th>枠</th><th>番</th><th>印</th><th>馬名</th><th>脚質</th><th>斤量</th><th>騎手</th><th>馬体重</th><th>単勝</th></tr></thead><tbody>${people.map((v, i) => {
    const own = v.own && state.horses.find(x => x.name === v.name), me = own && own.id === h.id;
    const gate = Math.min(8, Math.floor(i * 8 / people.length) + 1), rank = order.indexOf(v);
    return `<tr class="${v.own ? 'mine' : ''}"><td><b class="gate gate-${gate}">${gate}</b></td><td class="n">${i + 1}</td><td class="mark">${marks[rank] || ''}</td><td class="name">${esc(v.name)}</td><td>${me ? d.style : own ? own.style : rivalStyle(v.name)}</td><td class="n">${own ? (own.sex === '牝' ? 55 : 57) + overload(own, r) : visualSeed(v.name) % 3 === 0 ? 55 : 57}</td><td>${esc(me ? riders[d.rider]?.[0] || '' : riders[visualSeed(v.name) % riders.length][0])}</td><td class="n">${own ? own.weight : 440 + visualSeed(v.name + 'w') % 80}</td><td class="n">${odds[i]}</td></tr>`;
  }).join('')}</tbody></table></div></section>
  <section class="orders"><h3>展開</h3><p><b>${pace.word}</b>　逃げ${pace.front}頭　${pace.note}</p>
  <p><b>本紙の見立て</b>　<i class="mark">${tipOf(h, r, at).mark || '無印'}</i>${tipOf(h, r, at).word}　${restLabel(h, at)}</p>
  <p class="cautions">${[state.clock > 0 && h.results.length && at - h.results.at(-1).at <= 2 ? '間隔が詰まっている' : '', extra ? `実績で斤量＋${extra}kg` : '', gap ? `距離が${gap}m合わない` : '', h.apt === r.apt || h.dualSurface ? '' : '馬場が合わない', Math.abs(h.weight - h.ideal) > 6 ? `体重 ${signed(h.weight - h.ideal)}kg` : ''].filter(Boolean).join('　')}</p>
  <h3>位置取り</h3><div class="seg">${styles.map(k => `<button aria-pressed="${d.style === k}" onclick="setEntry({style:'${k}'})">${k}${k === h.style ? '<small>得意</small>' : ''}</button>`).join('')}</div>
  <h3>騎手</h3><div class="rider-pick">${riders.map(([n, st, sf], i) => `<button aria-pressed="${d.rider === i}" onclick="setEntry({rider:${i}})"><b>${esc(n)}</b><small>${st}・${sf}${h.regularRider === i ? '・主戦' : ''}</small></button>`).join('')}</div>
  ${Number.isInteger(h.regularRider) && d.rider === h.regularRider ? `<h3>仕掛け</h3><div class="seg">${['早め', '普通', '遅め'].map(k => `<button aria-pressed="${d.timing === k}" onclick="setEntry({timing:'${k}'})">${k}</button>`).join('')}</div>` : ''}
  ${solo > 0 ? `<label class="check"><input type="checkbox" ${d.solo ? 'checked' : ''} onchange="setEntry({solo:this.checked})">単独で挑む（残り${Number.isFinite(solo) ? solo : '制限なし'}）</label>` : ''}
  <div class="commit"><button class="cta" onclick="submitEntry()">${d.locked ? '作戦を変更' : `登録する（${fee}枚）`}</button></div></section></div>`;
  facilityView('entry', d.locked ? '出馬表' : '出走登録', body, d.locked ? '閉じる' : 'やめる');
  if (keep) { const t = document.querySelector('.card-table'); if (t) t.scrollTop = scroll || 0; document.getElementById('menuDialog').scrollTop = top || 0; }
}
function submitEntry() {
  const h = current(), d = draftEntry;
  if (!h || !d) return;
  if (!d.locked) { closeMenu(); registerRace(d.id, d.at); }
  if (h.entry?.id === d.id) { h.tactics = { solo: d.solo, style: d.style, rider: d.rider, timing: d.timing }; save(); }
  draftEntry = null; closeMenu(); state.tab = 'stable'; render();
}

/* ───────── 資料室：すべての入口を索引として並べる ───────── */
function library() {
  const n = k => { const v = facilityBadge(k); return v ? `<i>${v}</i>` : ''; };
  const groups = [
    ['血統', [['血統書', "homeInfo('collection')", `${studs.filter(unlocked).length}/${studs.length}`], ['血統書くじ', "homeInfo('gacha')", `くじ券 ${state.progress.tickets}`], ['名馬録', 'legendCatalogue()', '特別な配合'], ['仔馬市場', "homeInfo('auction')", '毎週5頭']]],
    ['記録', [['成績と殿堂', "go('records')", `${hallHorses().length}頭`], ['殿堂馬リーグ', "hallHub('series')", ''], ['殿堂記念', "hallHub('cup')", '週1回'], ['馬主段位', 'celebTour()', celebRank()], ['馬主名鑑', 'ownerProfile()', '']]],
    ['牧場', [['農園' + n('farm'), "homeInfo('farm')", ''], ['神社', "homeInfo('shrine')", `富札 ${state.progress.shrineTickets || 0}`], ['育成計画', "go('campaign')", '先の予定をまとめて'], ['厩舎の施設', 'stableInfo()', `Lv${stableLevel()}`]]],
    ['受付', [['目標' + n('quest'), "homeInfo('quest')", ''], ['届け物' + n('gifts'), "showExtra('gifts')", ''], ['売店', 'shopPanel()', ''], ['交換所', 'mExchange()', `実績点 ${num(state.progress.mpoints)}`], ['倉庫', 'inventoryPage()', '']]],
    ['設定', [['担当の変更', 'secretaryPick()', secretaries[state.secretary || 0]], ['設定・保存', "go('settings')", ''], ['厩舎日誌', "homeInfo('news')", ''], ['表紙に戻る', 'titleScreen()', '']]]
  ];
  return `<div class="library"><h1>資料室</h1><div class="index">${groups.map(([t, items]) => `<section><h2>${t}</h2><ul>${items.map(([name, act, side]) => `<li><button onclick="${act}"><b>${name}</b><span></span><small>${esc(side)}</small></button></li>`).join('')}</ul></section>`).join('')}</div></div>`;
}

/* ───────── 表紙 ───────── */
function titleScreen() {
  closeMenu();
  const sel = titleSlotKeep ?? activeSlot;
  titleSlotKeep = sel;
  const lead = leadStory(), fresh = state.clock === 0 && !state.horses.some(h => h.conditionResults.length);
  const [m, w] = months[state.clock % 52];
  showTitle(`<div class="cover"><div class="cover-daiji"><span class="weekly">週刊</span><h1>サラブレッド<br>クロニクル</h1></div>
  <div class="cover-lead"><p class="kicker">${fresh ? '創刊号' : `第${issueNo()}号　${dateLabel(state.clock)}`}</p><h2>${esc(fresh ? '一頭の馬主から　始まる' : lead.head).replace('　', '<br>')}</h2>
  ${lead.h ? photo(lead.h, fresh ? `${lead.h.name}　${lead.h.weight}kg` : lead.deck) : ''}</div>
  <div class="cover-foot"><button class="cta" onclick="titleSlotScreen()">紙面をひらく</button><button onclick="titleTransfer()">データの引き継ぎ</button><button onclick="titleLegal()">この作品について</button><small>Ver.${GAME_VERSION}　控え番号 ${esc(playerId())}</small></div></div>`);
}
function titleSlotScreen() {
  const sel = titleSlotKeep ?? activeSlot;
  showTitle(`<div class="cover-sub"><h2>厩舎を選ぶ</h2><input type="hidden" id="slotChoice" value="${sel}"><div class="slots">${[1, 2, 3].map(n => {
    let s = null; try { s = n === activeSlot ? state : JSON.parse(localStorage.getItem(slotKey(n)) || 'null'); } catch { }
    const horse = s?.horses?.find(h => h.id === s.selected) || s?.horses?.[0];
    return `<button aria-pressed="${n === sel}" onclick="titleSlotKeep=${n};titleSlotScreen()"><b>${n}</b><span>${esc(s ? s.stableName || '厩舎' + n : '未使用')}</span><small>${s ? `第${(s.clock || 0) + 1}号　${esc(horse?.name || '在籍馬なし')}　メダル${num(s.medals)}` : '新しく始める'}</small></button>`;
  }).join('')}</div><div id="titleStaff"></div><div class="row"><button class="cta" onclick="selectStableSlot()">この厩舎で始める</button><button onclick="titleScreen()">表紙へ</button></div></div>`);
  updateTitleStaff();
}
function titleLegal() {
  titleSlotKeep = Number(document.getElementById('slotChoice')?.value) || activeSlot;
  showTitle(`<div class="cover-sub"><h2>この作品について</h2><p>「サラブレッド・クロニクル」は、個人が作っている無料の競走馬育成ゲームです。特定の企業・団体・競馬主催者とは関係ありません。</p>
  <h3>データの扱い</h3><p>セーブデータはこのブラウザの中にだけ保存します。外部へ送信する情報はありません。ブラウザのデータを消すとセーブも消えるので、ときどき「データの引き継ぎ」から控えを書き出してください。</p>
  <h3>史実の馬名とレース名</h3><p>過去の競走成績にもとづく名称を資料として使っています。能力値・見た目・結果はゲーム独自のもので、実在の馬や関係者の評価を示すものではありません。</p>
  <h3>素材</h3><p>蹄音 Alan McKinney（CC BY 3.0）／歓声 Gregor Quendel（CC BY 4.0）／拍手・カード・操作音など OpenGameArt、Kenney（CC0）／書体 Noto Sans JP、しっぽり明朝を加工（SIL OFL 1.1）。詳しくは同梱の CREDITS.md にあります。</p><button onclick="titleScreen()">表紙へ</button></div>`);
}
function titleTransfer() {
  titleSlotKeep = Number(document.getElementById('slotChoice')?.value) || activeSlot;
  showTitle(`<div class="cover-sub"><h2>データの引き継ぎ</h2><p>厩舎${activeSlot}のデータを書き出し、別の端末で読み込めます。読み込むと今の厩舎${activeSlot}は上書きされます。</p><div class="row"><button onclick="exportSave()">ファイルに書き出す</button><button onclick="document.getElementById('titleImport').click()">ファイルから読み込む</button><input id="titleImport" type="file" accept=".json,application/json" hidden onchange="importSave(this)"></div><textarea id="titleSaveText" aria-label="セーブデータ" spellcheck="false" placeholder="テキストで移すときは、ここに貼り付け"></textarea><div class="row"><button onclick="const t=document.getElementById('titleSaveText');t.value=JSON.stringify(state);t.focus();t.select()">テキストで書き出す</button><button onclick="readBackup(document.getElementById('titleSaveText').value)">テキストから読み込む</button><button onclick="titleScreen()">表紙へ</button></div></div>`);
}

/* ───────── ダイアログの共通の枠 ───────── */
function facilityView(kind, title, body, back = '閉じる') {
  const d = document.getElementById('menuDialog');
  d.dataset.view = kind;
  document.getElementById('menuContent').innerHTML = `<div class="page-head"><h2>${esc(title)}</h2><span>${dateLabel()}</span><span>メダル ${num(state.medals)}</span><span>蹄鉄 ${num(state.progress.gems)}</span><button onclick="closeMenu()">${esc(back)}</button></div><section class="facility-body">${body}</section>`;
  if (!d.open) d.show();
  d.tabIndex = -1; d.focus({ preventScroll: true });
  d.scrollTop = 0;
  document.body.classList.add('page-open');
  drawNav(kind);
}
document.getElementById('menuDialog').addEventListener('close', e => { if (e.target.open) return; document.body.classList.remove('page-open'); drawNav(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.getElementById('menuDialog').open && !document.querySelector('dialog:modal')) closeMenu(); });

/* ───────── 大きな出来事（号外） ───────── */
function showJackpotOverlay(jp) {
  extra({ kicker: '大当たり', headline: `払い戻し ${num(jp.amount)}枚`, deck: jp.stage });
}
function showChallengeSplash() {
  const names = [...new Set(challengeSplashQueue)];
  challengeSplashQueue = [];
  if (!names.length) return;
  extra({ kicker: '記録', headline: names[0], deck: names.slice(1).join('　') || '実績に加わりました', host: document.getElementById('raceDialog') });
}
function showStableLvUp() {
  const p = pendingStableLvUp, d = document.getElementById('raceDialog');
  if (!p) return;
  if (!d?.open) { pendingStableLvUp = null; return; }
  const finale = document.getElementById('raceFinale');
  if (document.getElementById('extra') || (finale && !finale.classList.contains('done'))) {
    p.wait = (p.wait || 0) + 1;
    if (p.wait <= 40) { setTimeout(showStableLvUp, 400); return; }
  }
  pendingStableLvUp = null;
  const opened = { 2: 'プールとゲートの追い切り', 5: '森林馬道・温泉・チーズ・減量茶' };
  const news = Object.entries(opened).filter(([lv]) => p.from < lv && p.to >= lv).map(([, t]) => t);
  extra({ kicker: '厩舎', headline: `厩舎レベル ${p.to}`, deck: news.length ? news.join('、') + 'が使えるように' : '出走を重ねて規模が大きくなりました', host: d });
}

/* ───────── レース ───────── */
const GATE_OF = (i, n) => Math.min(8, Math.floor(i * 8 / n) + 1);

/* 発走前：全馬を縦組みの馬柱で1枚に見せる */
function raceIntroShow(replay, lanes, done) {
  const scr = document.querySelector('#raceDialog .broadcast-screen');
  if (!scr) { done(); return; }
  const by = [...lanes].sort((a, b) => Number(a.odds) - Number(b.odds)), marks = ['◎', '○', '▲', '△', '△'];
  const front = lanes.filter(v => v.style === '逃げ').length;
  const el = document.createElement('div');
  el.id = 'raceIntro';
  el.innerHTML = `<header>${gradeTag(replay.grade)}<h3>${esc(replay.name)}</h3><p>${esc(replay.course || '')}${surfaceTag(replay.apt, replay.distance)}　馬場 ${(replay.at + replay.distance / 100) % 5 === 0 ? '稍重' : '良'}　逃げ${front}頭</p></header>
  <div class="columns">${lanes.map((v, i) => `<div class="${v.own ? 'mine' : ''}"><b class="gate gate-${GATE_OF(i, lanes.length)}">${i + 1}</b><i class="mark">${marks[by.indexOf(v)] || ''}</i><strong style="--len:${[...v.name].length}">${esc(v.name)}</strong><span>${esc(v.style || '')}</span><small>${esc(v.odds || '')}</small></div>`).reverse().join('')}</div><button class="cta">発走</button>`;
  let over = false;
  const go = () => { if (over) return; over = true; el.remove(); done(); };
  el.onclick = go;
  scr.appendChild(el);
  setTimeout(go, 8000);
}
/* 隊列：先頭から順に枠色の番号を並べる */
let orderPaint = 0;
function drawOrder(positions, t) {
  const now = performance.now();
  if (t < 1 && now - orderPaint < 160) return;
  orderPaint = now;
  const el = document.getElementById('runningOrder');
  if (!el) return;
  const n = positions.length, line = [...positions].sort((a, b) => b.d - a.d);
  const mine = line.findIndex(p => p.v.own);
  el.innerHTML = line.map((p, k) => `<li class="${p.v.own ? 'mine' : ''}"><b class="gate gate-${GATE_OF(p.i, n)}">${p.i + 1}</b><span class="${k < 3 || p.v.own ? '' : 'rest'}">${esc(p.v.name)}</span></li>`).join('') + (mine >= 0 ? `<li class="place">${mine + 1}<small>番手</small></li>` : '');
}

/* ───────── 招待レース ───────── */
function inviteSheet() {
  const h = current();
  if (!h) return;
  const rights = invitationBalance(h);
  const row = r => {
    const at = nextDate(r), why = h.entry ? '別のレースに登録済み' : eligible(h, r, at);
    return `<li><button ${why ? 'disabled' : ''} onclick="prepareEntry('${r.id}',${at})"><b>${esc(r.name)}</b><span>${surfaceTag(r.apt, r.distance)}</span><small>${weeksAway(at)}</small><small>1着 ${num(award(r.grade, 1, r))}</small></button>${why ? `<p>${esc(why)}</p>` : ''}</li>`;
  };
  const list = races.filter(r => r.grade === '招待').sort((a, b) => nextDate(a) - nextDate(b)), top = races.find(r => r.grade === '決勝');
  facilityView('invite', '招待レース', `<p>GIを勝つと招待杯の、招待杯を勝つと頂上杯の出走権が届きます。舞台はどちらも汐見競馬場、12頭立てです。</p><p class="rights">招待杯 <b>${rights.wbc}</b>回　頂上杯 <b>${rights.swbc}</b>回</p><ul class="invite-list">${top ? row(top) : ''}${list.map(row).join('')}</ul>`, '戻る');
}

/* 中継カメラ：道中は集団全体が入るまで引き、直線で先頭集団と自分の馬に寄る */
const GATE_INK = ['#f4f4f0', '#222528', '#cf2b2b', '#2360c0', '#f0cd22', '#208a48', '#ee8421', '#ee8fb4'];
const silkOf = (i, n) => GATE_INK[GATE_OF(i, n) - 1];
let lens = null;
function frameShot(positions, distance, now) {
  const order = [...positions].sort((a, b) => b.d - a.d), front = order[0].d;
  const closing = clamp((front - .62) / .2, 0, 1);
  const near = order.filter((p, k) => k < 4 || p.v.own);
  const range = list => [Math.min(...list.map(p => p.d)), Math.max(...list.map(p => p.d))];
  const [a0, a1] = range(positions), [b0, b1] = range(near);
  let lo = a0 + (b0 - a0) * closing, hi = a1 + (b1 - a1) * closing;
  const reach = 44 / distance, mine = order.find(p => p.v.own);
  if (hi - lo > reach) { const c = clamp(mine ? (closing > .5 ? (mine.d + front) / 2 : mine.d) : front - reach / 2, lo + reach / 2, hi - reach / 2); lo = c - reach / 2; hi = c + reach / 2; }
  const cv = document.getElementById('track'), fit = clamp((cv.clientWidth / Math.max(1, cv.clientHeight)) / (700 / 310), .4, 1) || 1;
  const lead = (front - 1) * distance, side = clamp(12 + (hi - lo) * distance * .7 / fit, 17, 56), back = ((lo + hi) / 2 - front) * distance;
  if (!lens || front < .02 || front < lens.front - .05) lens = { side, back, at: now };
  const k = 1 - Math.exp(-Math.max(0, now - lens.at) / 380);
  lens = { side: lens.side + (side - lens.side) * k, back: lens.back + (back - lens.back) * k, at: now, front, fit };
  lens.mid = lead + lens.back;
  return lens;
}
/* 遠景は平らな色面だけで組む */
function drawBackdrop(ctx, turf, drift, stand) {
  ctx.fillStyle = '#d5dcd9'; ctx.fillRect(0, 0, 700, 310); ctx.save(); ctx.translate(0, 34);
  ctx.fillStyle = '#aebbb2'; ctx.beginPath(); ctx.moveTo(0, 84);
  for (let x = 0; x <= 710; x += 14) ctx.lineTo(x, 66 + 9 * Math.sin(x * .013 + drift) + 4 * Math.sin(x * .041 + drift * 2));
  ctx.lineTo(700, 310); ctx.lineTo(0, 310); ctx.fill();
  if (stand) {
    ctx.fillStyle = '#5c646b'; ctx.fillRect(0, 34, 700, 7);
    ctx.fillStyle = '#f1f2ee'; ctx.fillRect(0, 41, 700, 40);
    for (let i = 0; i < 150; i++) { ctx.fillStyle = ['#16181b', '#7b838a', '#c4161c', '#aab1ad'][i % 4]; ctx.fillRect(((i * 47 + drift * 90) % 720 + 720) % 720 - 8, 46 + (i * 13) % 32, 3, 3); }
    ctx.fillStyle = '#16181b'; ctx.fillRect(0, 81, 700, 3);
  }
  ctx.fillStyle = turf ? '#6f9a57' : '#b0916b'; ctx.fillRect(0, 84, 700, 226); ctx.restore();
}
function drawBib(ctx, x, y, i, n, v, named) {
  const own = v.own, label = String(i + 1), name = own || named ? v.name : '';
  ctx.font = '700 12px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const w = name ? ctx.measureText(name).width + 8 : 0, half = 350 * (lens?.fit || 1);
  if (x < 350 - half - 12 || x > 350 + half + 12) return;
  const left = clamp(x - (17 + w) / 2, 350 - half + 4, 350 + half - 21 - w);
  ctx.fillStyle = silkOf(i, n); ctx.fillRect(left, y - 8, 17, 16);
  ctx.strokeStyle = '#16181b'; ctx.lineWidth = 1; ctx.strokeRect(left + .5, y - 7.5, 16, 15);
  ctx.fillStyle = [1, 5, 7, 8].includes(GATE_OF(i, n)) ? '#16181b' : '#fff'; ctx.fillText(label, left + 8.5, y + .5);
  if (name) { ctx.fillStyle = own ? '#ffe34d' : '#f4f5f2'; ctx.fillRect(left + 17, y - 8, w, 16); ctx.fillStyle = '#16181b'; ctx.fillText(name, left + 17 + w / 2, y + .5); }
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
}

/* 担当者のひとこと：いま見るべき数字を1つだけ言う */
function secretaryTip(h) {
  if (!h) return '馬房が空いています。生産か市場で一頭迎えましょう。';
  const s = Number(state.secretary) || 0, say = (...v) => v[s % v.length];
  if (h.trip) return `${h.name}は遠征中。あと${Math.max(0, h.trip.due - state.clock)}週で戻ります。`;
  if (h.week <= 0) return `${h.name}は競走生活を終えました。次の代へつなぐ番です。`;
  if (!h.debutDone) { const last = h.conditionResults.at(-1); return !last ? `父は${h.parents?.[0]}。まずは${h.distance}m前後で走らせてみたいですね。` : last.place === 1 ? `前走は快勝。あと${3 - h.conditionWins}つ勝てば入厩です。` : `前走は${last.place}着。${last.popularity > last.place ? '人気よりは走っています。' : '距離か馬場を変えてみますか。'}`; }
  const diff = h.weight - h.ideal, last = h.results.at(-1);
  if (h.entry) { const r = races.find(x => x.id === h.entry.id), left = h.entry.at - state.clock, pace = paceOf(h, r, h.entry.at, h.tactics?.style || h.style); return left > 0 ? `${r.name}まで${left}週。${Math.abs(diff) > 6 ? `体を${Math.abs(diff)}キロ${diff > 0 ? '絞りたい' : '戻したい'}ところです。` : '体は仕上がっています。'}` : `流れは${pace.word}と見ています。${pace.note}そうです。`; }
  if (h.fatigue >= 50) return say('息の入りが重いです。休ませたほうが次につながります。', '疲れが抜けてないよ。今週は休ませよう。', '少し、つらそうです……。休ませてあげませんか。', '疲れが残ってる。追うのは待って。', 'おつかれみたい。のんびりさせよ？');
  if (Math.abs(diff) > 6) return `ベストより${Math.abs(diff)}キロ${diff > 0 ? '重い' : '軽い'}です。${diff > 0 ? '一杯に追えば6キロ減らせます。' : '飼い葉を増やして戻しましょう。'}`;
  if (last && state.clock - last.at <= 1) return `${last.name}は${last.place}着。${last.place === 1 ? '続けて使うなら間隔に気をつけて。' : last.place <= 3 ? '力は足りています。' : '相手を下げる手もあります。'}`;
  const next = upcoming(h, 8).find(x => x.tip.mark === '◎' || x.tip.mark === '○');
  return next ? `${weeksAway(next.at)}の${next.r.name}なら勝負になりそうです。` : '今は力をつける時期。追い切りを重ねましょう。';
}
