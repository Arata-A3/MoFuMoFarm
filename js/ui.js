// 画面: 描画・操作・時間の進め方・起動
'use strict';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => Math.floor(n).toLocaleString('ja-JP');
function fmtDur(sec) {
    sec = Math.max(0, Math.round(sec));
    const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60;
    if (h) return `${h}時間${m ? ` ${m}分` : ''}`;
    if (m) return `${m}分`;
    return `${s}秒`;
}

let app = 'home';         // 開いているアプリ。home はホーム画面
let full = false;         // 戦いの画面を大きく出しているか
let openGate = null;      // マップで選んでいるゲート。深層は 'deep'、修行場は 'train'、宝物庫は 'vault'、闘技場は 'arena'
let trainEl = 'fire';     // 修行場で選んでいる属性
let bagTab = 'grid';
const DIALOG_GUARD_MS = 400;
window.__mfDialogGuardMs = DIALOG_GUARD_MS;

// ---------- 差分だけ書き換える ----------
function morph(container, html) {
    const tpl = document.createElement('template');
    tpl.innerHTML = html;
    patchChildren(container, tpl.content);
}
function patchChildren(oldParent, newParent) {
    const oldKids = Array.from(oldParent.childNodes), newKids = Array.from(newParent.childNodes);
    newKids.forEach((nk, i) => {
        const ok = oldKids[i];
        if (!ok) { oldParent.appendChild(nk); return; }
        patchNode(ok, nk);
    });
    for (let i = oldKids.length - 1; i >= newKids.length; i--) oldParent.removeChild(oldKids[i]);
}
function patchNode(o, n) {
    if (o.nodeType !== n.nodeType || o.nodeName !== n.nodeName || (o.nodeType === 1 && o.getAttribute('data-key') !== n.getAttribute('data-key'))) {
        o.replaceWith(n);
        return;
    }
    if (o.nodeType === 3 || o.nodeType === 8) { if (o.nodeValue !== n.nodeValue) o.nodeValue = n.nodeValue; return; }
    if (o.nodeType !== 1) return;
    Array.from(o.attributes).forEach((a) => { if (!n.hasAttribute(a.name)) o.removeAttribute(a.name); });
    Array.from(n.attributes).forEach((a) => { if (o.getAttribute(a.name) !== a.value) o.setAttribute(a.name, a.value); });
    if (o.nodeName === 'INPUT' || o.nodeName === 'TEXTAREA') return;
    patchChildren(o, n);
}

// ---------- 明るさ ----------
function applyTheme() {
    const t = state.settings.theme;
    if (t === 'auto') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem('mofumofarm_theme', t); } catch (e) { /* 先へ */ }
}

// ---------- 通知 ----------
let toastTimer = 0;
function toast(msg, kind = '') {
    const el = $('toast');
    el.innerHTML = msg;
    el.className = 'toast show ' + kind;
    const top = toastTop();
    el.style.top = top === null ? '' : `${top}px`;
    if (el.showPopover) { try { el.hidePopover(); } catch (e) { /* 先へ */ } try { el.showPopover(); } catch (e) { /* 先へ */ } }
    stackToasts();
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
        el.classList.remove('show');
        stackToasts();
        if (el.hidePopover) setTimeout(() => { try { if (!el.classList.contains('show')) el.hidePopover(); } catch (e) { /* 先へ */ } }, 250);
    }, 2600);
}
// 通知と戦力の変化がどちらも出ているときは、戦力の変化を通知の下へずらす
function stackToasts() {
    const t = $('toast'), p = $('powerToast'), top = toastTop();
    p.style.top = t.classList.contains('show') ? `${Math.round(t.getBoundingClientRect().bottom + 6)}px` : top === null ? '' : `${top}px`;
}
// 戦いの画面では敵の体力の下、ほかの画面では時計と見出しの下に出す
function toastTop() {
    const h = document.querySelector('#app.full .ehp') || document.querySelector('#app.full .bt-head')
        || document.querySelector('#appBar:not([hidden])') || document.querySelector('.sbar');
    if (!h) return null;
    const r = h.getBoundingClientRect();
    return r.height ? Math.round(r.bottom + 6) : null;
}

// ---------- ダイアログ ----------
function openDialog(d) {
    d._openedAt = performance.now();
    if (!d.open) d.showModal();
}
function setupDialog(d, closeOnBackdrop = true) {
    const guard = (e) => {
        if (performance.now() - (d._openedAt || 0) < window.__mfDialogGuardMs) { e.preventDefault(); e.stopPropagation(); }
    };
    ['pointerdown', 'pointerup', 'click'].forEach((t) => d.addEventListener(t, guard, true));
    if (closeOnBackdrop) d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
}
const anyDialogOpen = () => !!document.querySelector('dialog[open]');
const dlgHead = (title, closable = true) => `<div class="dlg-head"><h2>${title}</h2>${closable ? `<button class="icon-btn" data-act="close" aria-label="閉じる">${icon('close')}</button>` : ''}</div>`;

// ---------- 部品 ----------
function bar(ratio, cls = '') {
    return `<div class="bar ${cls}"><i style="transform:scaleX(${Math.max(0, Math.min(1, ratio)).toFixed(4)})"></i></div>`;
}
const yen = (n) => `<span class="money">${icon('yen')}<b>${fmt(n)}</b></span>`;
const rarTag = (rar) => `<b class="rar ${rar}">${rar}</b>`;
// ごほうびの中身。品ごとに途中で改行しない
const prizeText = (r, charm = false) => [`${fmt(r.yen)} 円`, `${esc(ITEM_BY_ID.whet.name)} ${r.whet} 個`, `${esc(ITEM_BY_ID.awk.name)} ${r.awk} 個`, ...(charm ? ['お守り'] : [])]
    .map((t) => `<span class="nw">${t}</span>`).join('・');
const stars = (n, max = STAR_MAX) => `<span class="stars">${Array.from({ length: max }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`;
function itemChip(id, n, mine) {
    const it = ITEM_BY_ID[id];
    const lack = mine !== undefined && mine < n;
    return `<span class="chip r${it.rarity} ${lack ? 'lack' : ''}">${itemArt(id, 'sm')}<span>${esc(it.name)}</span><b>×${fmt(n)}</b>${mine !== undefined ? `<small>${fmt(mine)}</small>` : ''}</span>`;
}
const costChips = (need, yenNeed) => `<div class="uses">${Object.entries(need).map(([id, n]) => itemChip(id, n, have(id))).join('')}${yenNeed ? `<span class="chip ${state.yen < yenNeed ? 'lack' : ''}">${yen(yenNeed)}</span>` : ''}</div>`;
const skillText = (s) => `${SKILL_KINDS[s.kind].name} ${SKILL_KINDS[s.kind].label} +${s.val}%`;
const pct = (v) => `${Math.round(v * 1000) / 10}%`;
// 目安の戦力
const recPower = (d) => Math.round(enemyHp(d) * 0.9 + enemyAtk(d) * 2);
const arenaRec = (A) => Math.round(recPower(A.d) * (A.rec || ARENA_REC));
const gateRec = (g, f) => Math.round(recPower(gateD(g, f)) * (f === FLOORS ? BOSS_REC : 1));
const deepRec = (n) => Math.round(recPower(deepD(n)) * (n % 5 === 0 ? BOSS_REC : 1));
const trainRec = (L) => Math.round(recPower(L.d) * BOSS_REC);
// 目安と比べた手ごたえ
const tone = (pw, rec) => (pw >= rec ? 'ok' : pw >= rec * 0.75 ? 'near' : 'hard');

function weaponTile(inst, act = 'weapon', extra = '') {
    const w = WEAPON_BY_ID[inst.id];
    return `<button class="wtile ${w.rar}" data-act="${act}" data-id="${inst.uid}" data-key="w${inst.uid}">
        ${weaponArt(inst.id)}${elMark(w.el, 'corner')}${rarTag(w.rar)}
        <span class="wname">${esc(w.name)}</span>
        <span class="wlv">Lv ${inst.lv}${stars(inst.star)}</span>
        ${inst.lock ? `<span class="lock">${icon('lock')}</span>` : ''}${extra}
    </button>`;
}

// ---------- スマホの上の帯 ----------
function renderTop() {
    const d = new Date();
    const t = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
    if ($('clock').textContent !== t) $('clock').textContent = t;
    morph($('topStatus'), yen(state.yen));
}

// ---------- 戦い ----------
// 強化・弱体の札。dir は up（上がる）か down（下がる）
function buffChips(set, dir) {
    const names = { atk: '攻撃アップ', cut: 'ダメージ軽減', combo: '連撃', guard: '絶対防御', awaken: '覚醒', vuln: '弱点', weaken: '攻撃ダウン',
        poison: '毒', burn: 'やけど', curse: '攻撃ダウン', harden: '硬化', rally: '攻撃アップ', rage: '怒り' };
    return Object.entries(set || {}).map(([k, b]) => `<span class="buff ${dir}">${names[k]}${isFinite(b.turns) ? `<small>${b.turns}</small>` : ''}</span>`).join('');
}
function ctPips(e) {
    return `<span class="ct" aria-label="大技まで">${Array.from({ length: e.ctMax }, (_, i) => `<i class="${i < e.ct ? 'on' : ''}"></i>`).join('')}</span>`;
}

function renderWork() {
    const w = $('work');
    document.getElementById('app').classList.toggle('full', full && !!battle);
    if (!battle) {
        if (w.firstChild) w.textContent = '';
        w.classList.remove('active');
        return;
    }
    w.classList.add('active');
    morph(w, full ? battleFull() : battleMini());
}

function battleMini() {
    const b = battle, e = b.enemy;
    const st = b.over === 'win' ? '<b class="good">クリア</b>' : b.over === 'lose' ? '<b class="bad">敗北</b>' : b.over ? '<b>撤退</b>' : '';
    return `<div class="mini" data-act="expand" data-key="mini">
        <div class="mini-art">${enemyArt(e.shape, e.el, 'sm', e.boss)}</div>
        <div class="mini-body">
            <div class="mini-title"><b>${esc(b.info.name)}</b><span>${b.waves > 1 ? `${b.wave + 1}/${b.waves}` : ''}</span>${st}</div>
            <div class="mini-row"><span>${esc(e.name)}</span>${bar(e.hp / e.maxHp, 'enemy-hp')}</div>
            <div class="mini-row"><span>体力</span>${bar(b.php / b.pmax, 'hp ' + hpTone(b.php / b.pmax))}</div>
        </div>
        <div class="mini-side">${state.auto ? `<span class="tag on">オート</span>` : ''}${icon('expand')}</div>
    </div>`;
}

// 体力の残りで色を変える
const hpTone = (r) => (r <= 0.25 ? 'low' : r <= 0.5 ? 'mid' : '');
// 倒した敵が砕ける演出と、落とした物
function killFx(b) {
    const k = b.lastKill;
    if (!k || b.turn - k.turn > 1) return '';
    const drops = k.drops.slice(0, 4).map((d, i) => `<span class="kdrop" style="--i:${i};--n:${k.drops.length}">${itemArt(d.id, 'sm')}</span>`).join('');
    return `<div class="kill ${k.boss ? 'boss' : ''}" data-key="k${k.id}" aria-hidden="true">
        <div class="kill-art">${enemyArt(k.shape, k.el, '', k.boss)}</div>
        <b class="kill-word">撃破</b>${drops}</div>`;
}

function battleFull() {
    const b = battle, e = b.enemy, st = b.st;
    const last = b.logSeq || 0;
    const pop = b.lastHit ? `<div class="pop ${b.lastHit.kind}" data-key="p${b.turn}-${last}">${fmt(b.lastHit.dmg)}</div>` : '';
    const hurt = b.lastHurt ? `<div class="pop hurt ${b.lastHurt.special ? 'big' : ''}" data-key="h${b.turn}-${last}">${fmt(b.lastHurt.dmg)}</div>` : '';
    const adv = hasAdv(st.el, e.el) ? '<span class="adv good">有利</span>' : hasAdv(e.el, st.el) ? '<span class="adv bad">不利</span>' : '';
    const ready = b.charge >= 100;
    const killed = !!b.lastKill && b.lastKill.act === b.actSeq;
    const dead = b.over === 'win' && !!b.lastKill;
    const quake = b.lastHit && b.lastHit.kind === 'ougi';
    const abil = state.equip.map((id) => {
        const a = ABIL_BY_ID[id], cd = b.cd[id] || 0;
        return `<button class="abil ${cd ? 'wait' : ''}" data-act="abil" data-id="${id}" ${cd || b.over ? 'disabled' : ''} data-key="a-${id}"><b>${esc(a.name)}</b><small>${cd ? `あと ${cd} ターン` : `Lv ${state.abil[id]}`}</small></button>`;
    }).join('');
    let foot;
    if (b.over) foot = resultPanel();
    else {
        foot = `<div class="abils">${abil}</div>
        <div class="acts">
            <button class="btn potion" data-act="potion" ${potionsLeft(b) <= 0 || (b.php >= b.pmax && !Object.keys(b.pdown || {}).length) ? 'disabled' : ''}>${icon('potion')}<span>回復薬 ${potionsLeft(b)} 個</span></button>
            <button class="btn primary attack ${ready ? 'ougi' : ''}" data-act="attack" style="--chg:${Math.min(100, Math.floor(b.charge))}%">${ready ? `<b>${esc(st.ougiName)}</b>` : '<b>攻撃</b>'}</button>
        </div>`;
    }
    const log = b.log.slice(-3).map((l, i, a) => `<li class="${l.cls}" data-key="l${last - (a.length - 1 - i)}">${esc(l.text)}</li>`).join('');
    return `<div class="bt" data-key="bt">
        <div class="bt-head">
            <button class="icon-btn" data-act="shrink" aria-label="小さくする">${icon('back')}</button>
            <div class="bt-title"><b>${esc(b.info.name)}</b><small>${b.waves > 1 ? `${b.wave + 1}/${b.waves} 戦目・` : ''}${b.turn}${b.info.exam ? `/${b.info.exam.turns}` : ''} ターン</small></div>
            <button class="tog ${state.auto ? 'on' : ''}" data-act="auto" aria-pressed="${state.auto}">${icon('auto')}<span>オート</span></button>
            ${b.over ? '' : `<button class="icon-btn" data-act="retreat" aria-label="撤退">${icon('exit')}</button>`}
        </div>
        <div class="stage-area ${quake ? 'quake' : ''} ${e.boss ? 'boss' : ''}" data-key="${quake ? 'sq' + last : 'st'}">
            <div class="enemy ${e.boss ? 'boss' : ''}">
                <div class="enemy-info">${elMark(e.el)}<b>${esc(e.name)}</b>${e.boss ? `<span class="tag boss">${e.raid ? 'レイド' : e.exam ? '試験' : '主'}</span>` : ''}${e.trait ? `<span class="tag trait" title="${esc(TRAITS[e.trait].desc)}">${esc(TRAITS[e.trait].name)}</span>` : ''}${adv}${ctPips(e)}</div>
                <div class="ehp">${bar(e.hp / e.maxHp, 'enemy-hp huge')}<span>${Math.ceil(e.hp / e.maxHp * 100)}%</span></div>
                <div class="buffs">${buffChips(e.up, 'up')}${buffChips(b.ebuffs, 'down')}</div>
                <div class="enemy-pic ${b.lastHit ? 'hit' : ''}" data-key="e${b.wave}-${last}">${dead ? '' : enemyArt(e.shape, e.el, killed ? 'spawn' : '', e.boss)}${pop}${killFx(b)}</div>
            </div>
            <ol class="blog" aria-live="polite">${log}</ol>
        </div>
        <div class="me">
            <div class="me-face">${personArt('me')}</div>
            <div class="me-row hp-row">${elMark(st.el)}<span>体力</span>${bar(b.php / b.pmax, 'hp huge ' + hpTone(b.php / b.pmax))}<b>${fmt(b.php)}</b>${hurt}</div>
            <div class="me-row"><span class="ic-sp"></span><span>奥義</span>${bar(b.charge / 100, 'charge ' + (ready ? 'full' : ''))}<b>${Math.floor(b.charge)}%</b></div>
            <div class="buffs">${buffChips(b.buffs, 'up')}${buffChips(b.pdown, 'down')}</div>
        </div>
        <div class="bt-foot">${foot}</div>
    </div>`;
}

// 拾った防具・お守り。重なって変わったものも書く
function gearChip(g) {
    const art = g.kind === 'armor' ? armorArt(g.id, 'sm') : charmArt(g.id, 'sm');
    return `<span class="chip rare-hit">${art}<span>${esc(gearName(g))}</span>${g.conv ? `<small>${esc(ITEM_BY_ID[g.conv].name)} ${g.n} 個に</small>` : ''}</span>`;
}
const gearName = (g) => (g.kind === 'armor' ? ARMOR_BY_ID[g.id].name : `${CHARM_BY_ID[g.id].name}のお守り`);
function resultPanel() {
    const b = battle;
    const q = b.q;
    let body = '';
    if (b.info.exam) {
        const r = b.q.r;
        if (b.over === 'win') {
            const g = RANK_REWARD[r];
            body = `<div class="result win"><h3>合格</h3><p class="good">公認ランク ${HUNTER_RANKS[r]} に認定</p><p><span>昇格の支給</span>${yen(g.yen)}<span>${esc(ITEM_BY_ID.whet.name)} ${g.whet} 個・${esc(ITEM_BY_ID.awk.name)} ${g.awk} 個</span></p></div>`;
        } else if (b.over === 'lose') body = `<div class="result lose"><h3>不合格</h3><p>${esc(b.examFail || '')}。治療費はかかりません。</p><p class="muted">何度でも受けられます。武器を鍛えてから挑んでください。</p></div>`;
        else body = `<div class="result"><h3>棄権</h3></div>`;
    } else if (b.over === 'win') {
        const got = Object.entries(b.got).sort((x, y) => ITEM_BY_ID[y[0]].rarity - ITEM_BY_ID[x[0]].rarity);
        body = `<div class="result win"><h3>クリア</h3>
            <p>${q.kind === 'raid' ? '<span>依頼料</span>' : ''}${yen(b.yen)}<span>経験 ${fmt(b.exp)}</span></p>
            ${b.premium || b.repay ? `<p class="muted">${[b.premium ? `保険料 ${fmt(b.premium)} 円` : '', b.repay ? `ツケの返済 ${fmt(b.repay)} 円` : ''].filter(Boolean).join('・')}</p>` : ''}
            ${b.weapons.length ? `<div class="uses">${b.weapons.map((id) => `<span class="chip rare-hit">${weaponArt(id, 'sm')}<span>${esc(WEAPON_BY_ID[id].name)}</span>${rarTag(WEAPON_BY_ID[id].rar)}</span>`).join('')}</div>` : ''}
            ${(b.gear || []).length ? `<div class="uses">${b.gear.map(gearChip).join('')}</div>` : ''}
            <div class="uses">${got.map(([id, n]) => itemChip(id, n)).join('') || '<span class="muted">素材はなし</span>'}</div>
            ${b.reward ? `<p class="good"><span>${esc(b.reward.label)} ${prizeText(b.reward)}</span></p>` : ''}
            ${b.ups.length ? `<p class="good">レベル ${b.ups[b.ups.length - 1]} に上昇・素質 +${b.ups.length}</p>` : ''}
            ${b.offer ? `<p class="good">${esc(CLIENTS[b.offer.who])}の指名を果たした  依頼料 ${fmt(b.offer.yen)} 円</p>` : ''}
            ${b.newOffer ? `<p class="raid-note">${icon('flag')}<span>${esc(CLIENTS[b.newOffer.who])}から指名の依頼</span></p>` : ''}
            ${b.raid ? `<p class="raid-note">${icon('raid')}<span>緊急討伐の依頼 ${esc(RAIDS[b.raid.el].name)}</span></p>` : ''}
        </div>`;
    } else if (b.over === 'lose') {
        body = `<div class="result lose"><h3>敗北</h3><p>救護班に外へ運び出された。${state.insured && !b.fee ? '治療費は保険でまかなわれた。' : `治療費 ${yen(b.fee)}${b.owe ? `、うちツケ ${yen(b.owe)}` : ''}`}</p>${b.hurt ? '<p class="muted">けがで体力が下がっています。時間で治ります。</p>' : ''}<p class="muted">${q.kind === 'raid' ? '与えた傷は残っています。' : '武器を鍛えるか、編成を見直してください。'}</p></div>`;
    } else body = `<div class="result"><h3>撤退</h3></div>`;
    const s = session && session.clears > 1 ? `<p class="muted session">続けて ${session.clears} 回クリア・レア ${session.rares} 回</p>` : '';
    let next = '';
    if (q.kind === 'gate' && b.over === 'win' && q.f < FLOORS) next = `<button class="btn" data-act="nextfloor">${icon('arrow')}<span>${q.f + 1} 階へ</span></button>`;
    if (q.kind === 'train' && b.over === 'win' && trainOpen(q.lv + 1)) next = `<button class="btn" data-act="nextfloor">${icon('arrow')}<span>${TRAIN_LVS[q.lv].name}へ</span></button>`;
    if (q.kind === 'deep' && b.over === 'win') next = `<button class="btn" data-act="nextfloor">${icon('arrow')}<span>${q.n + 1} 階へ</span></button>`;
    const again = questOpen(q) ? `<button class="btn primary" data-act="again">${icon('repeat')}<span>もう一度</span></button>` : '';
    return `${body}${s}<div class="acts">${again}${next}<button class="btn ghost" data-act="endbattle">${icon('close')}<span>閉じる</span></button></div>`;
}

// ---------- マップ ----------
// 地図の上のゲートの場所（駅は線路の上、埠頭と塔は湾に）
const MAP_POS = [[200, 151], [62, 46], [130, 120], [88, 173], [300, 196], [178, 44], [252, 270], [38, 238], [300, 64], [324, 262], [112, 262]];
const DEEP_POS = [150, 286];
// 地図を開いたときに選んでおくゲート。最後に行ったところか、まだ越えていない最初のところ
function suggestGate() {
    if (state.sel && state.sel.kind === 'gate' && state.cleared[state.sel.g] < FLOORS) return state.sel.g;
    const i = state.cleared.findIndex((c) => c < FLOORS);
    return i < 0 ? GATES.length - 1 : i;
}
function mapPin(x, y, act, id, el, label, cls) {
    return `<g class="pin ${cls}" transform="translate(${x} ${y})" data-act="${act}" data-id="${id}" data-key="pin${id}" role="button" aria-label="${esc(label)}">
        <circle class="pin-pulse" r="7"/>
        <path class="pin-body" d="M0 0C-4-7-11-11-11-19a11 11 0 1 1 22 0C11-11 4-7 0 0z" fill="${EL_BY_ID[el] ? EL_BY_ID[el].color : '#3a2f5c'}"/>
        <circle class="pin-face" cy="-19" r="7.5"/><text class="pin-rank" y="-15.6">${esc(label.split(' ')[0])}</text>
        ${cls.includes('wanted') ? '<g class="pin-wanted" transform="translate(-9 -29)"><circle r="5"/><path d="M0-2.6v2.8M0 2.2v.2"/></g>' : ''}
        ${cls.includes('done') ? '<g class="pin-done" transform="translate(9 -29)"><circle r="5"/><path d="M-2.4 0l1.6 1.6 3.2-3.2"/></g>' : ''}</g>`;
}
function cityMap(pw) {
    const next = suggestGate();
    const pins = GATES.map((g, i) => {
        const done = state.cleared[i];
        const t = done >= FLOORS ? 'done' : tone(pw, gateRec(i, done + 1));
        return mapPin(MAP_POS[i][0], MAP_POS[i][1], 'gate', i, g.el, `${g.rank} ${g.name}`, `t-${t} ${openGate === i ? 'sel' : ''} ${i === next ? 'next' : ''} ${state.bounty && state.bounty.g === i ? 'wanted' : ''}`);
    });
    if (deepOpen()) pins.push(mapPin(DEEP_POS[0], DEEP_POS[1], 'gate', 'deep', 'dark', '深 深層', `t-${tone(pw, deepRec(state.deepMax + 1))} ${openGate === 'deep' ? 'sel' : ''}`));
    // 選んだピンは最後に描いて、ほかのピンの上に出す
    const selIdx = openGate === 'deep' ? pins.length - 1 : openGate;
    if (selIdx !== null && pins[selIdx]) pins.push(pins.splice(selIdx, 1)[0]);
    return `<svg class="city" viewBox="0 0 360 300" preserveAspectRatio="xMidYMid meet" aria-label="街の地図">
        <defs><pattern id="blocks" width="26" height="26" patternUnits="userSpaceOnUse"><rect class="m-block" x="3" y="3" width="20" height="20" rx="3"/></pattern></defs>
        <rect class="m-land" width="360" height="300"/><rect width="360" height="300" fill="url(#blocks)"/>
        <rect class="m-park" x="22" y="78" width="62" height="40" rx="10"/><rect class="m-park" x="214" y="84" width="48" height="44" rx="10"/><rect class="m-park" x="150" y="210" width="44" height="30" rx="8"/>
        <path class="m-road" d="M0 102H360M150 0V300M250 0V232M0 214H200M40 0L60 300"/>
        <path class="m-river" d="M-6 58C60 64 96 96 132 124S206 196 252 238"/>
        <path class="m-sea" d="M184 300C210 268 238 246 268 236C300 228 330 226 360 220V300Z"/>
        <rect class="m-pier" x="247" y="252" width="10" height="26" rx="2"/><circle class="m-land" cx="324" cy="264" r="11"/>
        <circle class="m-hole" cx="300" cy="64" r="20"/><circle class="m-abyss" cx="112" cy="262" r="18"/>
        <path class="m-rail" d="M0 190L360 120"/><path class="m-rail-tie" d="M0 190L360 120"/>
        ${pins.join('')}
    </svg>`;
}
// 選んだゲートのカード。階の札と、次の階へ出発する大きいボタン
function gateSheet(pw) {
    const warn = [state.debt ? `<span class="chip lack">ツケ ${yen(state.debt)}</span>` : '', injuryNow() > 0 ? `<span class="chip lack">けが 体力 -${Math.round(injuryNow() * 100)}%・${fmtDur(injuryLeftSec())}</span>` : ''].join('');
    if (openGate === 'train') return trainSheet(pw, warn);
    if (openGate === 'vault') return vaultSheet();
    if (openGate === 'arena') return arenaSheet(pw, warn);
    if (openGate === 'deep') {
        const n = state.deepMax + 1;
        const fl = [Math.max(1, n - 1), n].filter((v, i, a) => a.indexOf(v) === i);
        const m = Math.ceil(n / DEEP_EVERY) * DEEP_EVERY, r = deepReward(m);
        return `<div class="sheet" data-key="sheet-deep">
            <div class="sheet-head">${elMark('dark')}<b>深層</b><span class="gprog">${state.deepMax} 階まで</span></div>
            <div class="floors">${fl.map((f) => `<button class="floor t-${tone(pw, deepRec(f))}" data-act="deep" data-n="${f}"><b>${f}</b></button>`).join('')}</div>
            <p class="reward-next">${icon('gift')}<span>${m} 階のごほうび ${prizeText(r, true)}</span></p>
            <p class="muted">深淵の底から、さらに下へ続く道。対策室もどこまで続くか知らず、下りた階は探索者の記録として残る。5 階ごとに主が出て、${DEEP_EVERY} 階ごとの節目を越えると対策室から報奨が出る。</p>
            ${warn ? `<div class="uses">${warn}</div>` : ''}
            <button class="btn primary go" data-act="deep" data-n="${n}">${icon('play')}<span>${n} 階へ出発</span><small class="rec t-${tone(pw, deepRec(n))}">目安 ${fmt(deepRec(n))}</small></button></div>`;
    }
    const i = openGate, g = GATES[i], done = state.cleared[i];
    const nf = Math.min(done + 1, FLOORS);
    const bt = state.bounty && state.bounty.g === i ? state.bounty : null;
    const hunt = (f) => bt && (bt.known ? f === bt.f : bountyRange(bt).includes(f));
    const ms = masteryStar(i), runs = state.runs[i] || 0, M = MASTERY_EL[g.el];
    return `<div class="sheet" data-key="sheet${i}">
        <div class="sheet-head">${elMark(g.el)}<span class="grank">${g.rank}</span><b>${esc(g.name)}</b><span class="gprog">${done >= FLOORS ? '<span class="tag on">踏破</span>' : `${done}/${FLOORS} 階`}</span></div>
        <div class="floors">${Array.from({ length: FLOORS }, (_, k) => {
            const f = k + 1, ok = floorOpen(i, f);
            return `<button class="floor t-${tone(pw, gateRec(i, f))} ${f <= done ? 'done' : ''} ${f === FLOORS ? 'bossf' : ''} ${hunt(f) ? 'hunt' : ''}" data-act="quest" data-g="${i}" data-f="${f}" ${ok ? '' : 'disabled'} aria-label="${f} 階"><b>${f === FLOORS ? '主' : f}</b>${f <= done ? icon('check') : ''}</button>`;
        }).join('')}</div>
        ${bt ? `<p class="reward-next wanted">${icon('flag')}<span>${esc(BOUNTIES[bt.id].name)}が ${bountyWhere(bt)}に潜んでいる</span></p>` : ''}
        <p class="mastery">${stars(ms, MASTERY_RUNS.length)}<span>熟練 ${ms < MASTERY_RUNS.length ? `${fmt(runs)}/${fmt(MASTERY_RUNS[ms])} 周` : `${fmt(runs)} 周`}</span><b>${M.name} +${Math.round(M.v * ms * 100)}%</b></p>
        <div class="drops">${[0, 1, 2, 3].map((k) => `<button class="drop" data-act="item" data-id="${matId(i, k)}" aria-label="${esc(ITEM_BY_ID[matId(i, k)].name)}">${itemArt(matId(i, k), 'sm')}<b>×${fmt(have(matId(i, k)))}</b></button>`).join('')}</div>
        ${warn ? `<div class="uses">${warn}</div>` : ''}
        <button class="btn primary go ${firstSteps() ? 'hint' : ''}" data-act="quest" data-g="${i}" data-f="${nf}" ${floorOpen(i, nf) ? '' : 'disabled'}>${icon('play')}<span>${nf} 階へ出発</span><small class="rec t-${tone(pw, gateRec(i, nf))}">目安 ${fmt(gateRec(i, nf))}</small></button></div>`;
}
// 属性の修行場のカード。属性を選んで、段を選ぶ
function trainSheet(pw, warn) {
    const el = trainEl, done = state.train[el] || 0;
    const top = TRAIN_LVS.filter((L, k) => trainOpen(k + 1)).length;
    const nl = Math.max(1, Math.min(done + 1, top)), L = TRAIN_LVS[nl - 1];
    const lock = TRAIN_LVS[top];
    const tW = WEAPONS.find((w) => w.how === 'train' && w.el === el);
    const armors = [...new Set(TRAIN_LVS.filter((x, k) => trainOpen(k + 1)).map((x) => trainGate(el, x.d).index))].map((g) => ARMORS[g]);
    return `<div class="sheet" data-key="sheet-train">
        <div class="sheet-head">${elMark(el)}<b>${EL_BY_ID[el].name}の修行場</b><span class="gprog">${done}/${TRAIN_LVS.length} 段</span></div>
        <div class="el-picks">${ELEMENTS.map((e) => `<button class="el-pick ${e.id === el ? 'sel' : ''}" data-act="trainel" data-id="${e.id}" aria-label="${e.name}">${elMark(e.id)}</button>`).join('')}</div>
        <div class="floors">${TRAIN_LVS.map((x, k) => {
            const lv = k + 1, ok = trainOpen(lv);
            return `<button class="floor t-${tone(pw, trainRec(x))} ${lv <= done ? 'done' : ''}" data-act="train" data-el="${el}" data-lv="${lv}" ${ok ? '' : 'disabled'} aria-label="${x.name}"><b>${lv}</b>${lv <= done ? icon('check') : ''}</button>`;
        }).join('')}</div>
        <div class="drops">${armors.map((a) => `<span class="drop">${armorArt(a.id, 'sm')}<b>${esc(a.name)}</b></span>`).join('')}${tW ? `<span class="drop">${weaponArt(tW.id, state.dex[tW.id] ? 'sm' : 'sm shadow')}<b>${state.dex[tW.id] ? esc(tW.name) : '三段から'}</b></span>` : ''}</div>
        <p class="muted">対策室が封鎖して見張っている小さなゲート。中は浅く、許可を受けた探索者だけが訓練に入れる。${EL_BY_ID[el].name}の敵だけが出て、最後に番人が待つ。${lock ? `ゲートを ${lock.open} か所越えると${lock.name}が開く。` : ''}</p>
        ${warn ? `<div class="uses">${warn}</div>` : ''}
        <button class="btn primary go" data-act="train" data-el="${el}" data-lv="${nl}">${icon('play')}<span>${L.name}へ出発</span><small class="rec t-${tone(pw, trainRec(L))}">目安 ${fmt(trainRec(L))}</small></button></div>`;
}
// 宝物庫のカード。ゲートを選び、鍵の数と出るものを見る
let vaultG = null, vaultLast = null; // 選んでいるゲートと、最後に開けた中身
function vaultSheet() {
    const keys = have('vkey'), d = vaultD(maxD()), gs = vaultGates();
    const g = gs.find((x) => x.index === vaultG) || gs[gs.length - 1];
    return `<div class="sheet" data-key="sheet-vault">
        <div class="sheet-head">${icon('gift')}<b>${esc(g.name)}の宝物庫</b><span class="gprog">${itemArt('vkey', 'sm')}${fmt(keys)} 本</span></div>
        <div class="vault-gates">${gs.map((x) => `<button class="vg ${x === g ? 'sel' : ''}" data-act="vaultg" data-id="${x.index}">${elMark(x.el, 'sm')}<span>${esc(x.name)}</span></button>`).join('')}</div>
        <div class="drops">${[1, 2, 3].map((k) => `<span class="drop">${itemArt(matId(g.index, k), 'sm')}<b>${fmt(have(matId(g.index, k)))}</b></span>`).join('')}<span class="drop">${itemArt(stoneFor(d), 'sm')}<b>${fmt(have(stoneFor(d)))}</b></span></div>
        ${vaultLast ? `<div class="vault-got" data-key="vgot-${vaultLast.seq}"><b>${esc(GATES[vaultLast.g].name)}の宝物庫を開けた</b><div class="uses">${yen(vaultLast.yen)}${Object.entries(vaultLast.got).sort((x, y) => ITEM_BY_ID[y[0]].rarity - ITEM_BY_ID[x[0]].rarity).map(([id, n]) => itemChip(id, n)).join('')}</div></div>` : ''}
        <p class="muted">ゲートの奥には隠れた宝物庫があり、そのゲートで生まれた素材が貯まっている。鍵はどの扉にも合う合鍵で、越えたゲートなら選んで開けられる。円と魔石もたくさん出て、量は今の進みに合わせて変わる。鍵は敵がまれに落とし、緊急討伐では必ず手に入る。</p>
        <button class="btn primary go" data-act="vault" data-id="${g.index}" ${keys > 0 ? '' : 'disabled'}>${icon('gift')}<span>${keys > 0 ? '鍵を使って開ける' : '鍵がない'}</span></button></div>`;
}
// 闘技場のカード。階級を選んで、出てくる選手を見る
let arenaK = null;
function arenaSheet(pw, warn) {
    const top = ARENA.filter((A, i) => arenaOpen(i + 1)).length;
    const k = Math.min(arenaK || Math.min(state.arena + 1, top), top), A = ARENA[k - 1];
    const lock = ARENA[top];
    const r = arenaReward(k);
    return `<div class="sheet" data-key="sheet-arena">
        <div class="sheet-head">${icon('sword')}<b>闘技場 ${A.name}</b><span class="gprog">${state.arena}/${ARENA.length} 優勝</span></div>
        <div class="floors">${ARENA.map((x, i) => {
            const n = i + 1;
            return `<button class="floor t-${tone(pw, arenaRec(x))} ${n <= state.arena ? 'done' : ''} ${n === k ? 'cur' : ''}" data-act="arenak" data-id="${n}" ${arenaOpen(n) ? '' : 'disabled'} aria-label="${x.name}"><b>${n}</b>${n <= state.arena ? icon('check') : ''}</button>`;
        }).join('')}</div>
        <ol class="fighters">${A.fighters.map(([name, shape, el, trait], i) => `<li>${elMark(el, 'sm')}<b>${esc(name)}</b>${i === A.fighters.length - 1 ? '<span class="tag">王者</span>' : ''}<span class="tag trait">${TRAITS[trait].name}</span></li>`).join('')}</ol>
        <p class="reward-next">${icon('gift')}<span>${k <= state.arena ? '優勝ずみ。勝ち抜くたびに円と魔石' : `初めての優勝で ${prizeText(r, true)}`}</span></p>
        <p class="muted">対策室の目が届かない廃競技場で、探索者くずれの組合が開く非公認の興行。ゲートで捕らえた名の知れた怪物が選手として檻から放たれ、観客が勝ち負けに賭ける。勝ち抜き戦の決まりで ${A.fighters.length} 体と続けて戦い、途中で体力は戻らない。${lock ? `ゲートを ${lock.open} か所越えると${lock.name}が開く。` : ''}</p>
        ${warn ? `<div class="uses">${warn}</div>` : ''}
        <button class="btn primary go" data-act="arena" data-id="${k}">${icon('play')}<span>${A.name}に出る</span><small class="rec t-${tone(pw, arenaRec(A))}">目安 ${fmt(arenaRec(A))}</small></button></div>`;
}
// 地図の下の、特別な場所の札
const SPOTS = [
    { id: 'train', name: '属性の修行場', short: '修行場', icon: 'star', open: () => trainOpen(1) },
    { id: 'vault', name: '宝物庫', icon: 'gift', open: () => vaultOpen() },
    { id: 'arena', name: '闘技場', icon: 'sword', open: () => arenaOpen(1) },
];
const spotOpen = (id) => SPOTS.some((s) => s.id === id && s.open());
function spotRow() {
    const list = SPOTS.filter((s) => s.open());
    if (!list.length) return '';
    return `<div class="spots">${list.map((s) => `<button class="spot ${openGate === s.id ? 'sel' : ''}" data-act="gate" data-id="${s.id}">${icon(s.icon)}<span>${s.short || s.name}</span></button>`).join('')}</div>`;
}
function renderMap() {
    if (openGate === null || (openGate === 'deep' && !deepOpen()) || (typeof openGate === 'string' && openGate !== 'deep' && !spotOpen(openGate))) openGate = suggestGate();
    const pw = power();
    return `<div class="mapapp"><div class="map-wrap">${cityMap(pw)}</div>${spotRow()}${gateSheet(pw)}</div>`;
}

// ---------- ショップ ----------
// 薬局の回復薬と探索者保険
function prepCard(st) {
    const p = medPrice();
    const btn = (n) => `<button class="btn sm" data-act="buymed" data-n="${n}" ${state.yen >= p * n && state.meds + n <= MED_MAX ? '' : 'disabled'}>${n} 本 ${yen(p * n)}</button>`;
    return `<div class="card shop-item"><div class="shop-head">${itemIcon('potion')}<div><b>回復薬</b><small>出発ごとに ${st.potions} 本支給・買った分は 1 回 ${MED_CARRY} 本まで</small></div><span class="own">${fmt(state.meds)} 本</span></div>
            <div class="btn-row">${btn(1)}${btn(5)}</div></div>
        <div class="card shop-item"><div class="shop-head">${itemIcon('shield')}<div><b>探索者保険</b><small>負けたときの治療費 ${fmt(rescueFee())} 円が 0 に・稼ぎの ${Math.round(INSURE_RATE * 100)}% を払う</small></div><span class="own ${state.insured ? 'on' : ''}">${state.insured ? '加入中' : '未加入'}</span></div>
            <div class="btn-row"><button class="btn sm ${state.insured ? '' : 'primary'}" data-act="insure">${state.insured ? '解約する' : '加入する'}</button></div>
            ${state.debt ? `<p class="bad">治療費のツケ ${yen(state.debt)}</p>` : ''}</div>`;
}
const itemIcon = (name) => `<span class="shop-ic">${icon(name)}</span>`;
function renderShop() {
    return `<h3 class="sub">薬局</h3>${prepCard(calcStats())}`;
}

// ---------- アカウント ----------
// 探索者証と、公認ランク・噂のランク、街の人の声、昇格試験
const examRec = (r) => Math.round(recPower(examD(r)) * (EXAMS[r].kind === 'bag' ? 1 : 1.5));
function idCard(act) {
    const f = hunterRank(), o = state.hrank;
    return `<${act ? 'button data-act="app" data-id="account"' : 'div'} class="idcard" data-key="idcard">${personArt('me')}
        <div class="id-body"><small>迷宮対策室 探索者証</small><b class="id-name">${esc(state.name || '探索者')}</b>
        <span class="id-rank"><b class="hrank r${o}">ランク ${HUNTER_RANKS[o]}</b>${f !== o ? `<span class="fame">噂 ${HUNTER_RANKS[f]}</span>` : ''}</span></div></${act ? 'button' : 'div'}>`;
}
function officeCard(st) {
    const f = hunterRank(), o = state.hrank, r = nextExam();
    const [who, text] = talkLine(f, o);
    const perks = [[FAME_SELL * f, '買取 +'], [FAME_MED * f, '薬局 -'], [RANK_FEE * o, '緊急討伐 +']].filter(([v]) => v > 0).map(([v, n]) => `${n}${Math.round(v * 100)}%`);
    if (f >= 1) perks.push('指名の依頼');
    const x = r ? EXAMS[r] : null;
    return `<div class="card office">
        <div class="rank-pair"><div><small>公認ランク</small><b class="hrank r${o}">${HUNTER_RANKS[o]}</b></div><div><small>世間の噂</small><b class="hrank r${f}">${HUNTER_RANKS[f]}</b></div></div>
        <div class="talk">${personArt(who)}<p><small>${esc(PEOPLE[who].name)}・${esc(PEOPLE[who].role)}</small>${esc(text.replaceAll('{name}', heroName()))}</p></div>
        ${perks.length ? `<div class="uses">${perks.map((p) => `<span class="chip perk">${p}</span>`).join('')}</div>` : ''}</div>
        ${x ? `<h3 class="sub">昇格試験</h3><div class="card exam">
            <div class="shop-head">${itemIcon('flag')}<div><b>${HUNTER_RANKS[r]} ランク・${esc(x.name)}</b><small>${x.turns} ターンで${x.kind === 'bag' ? '打ち込み台を壊す' : '試験官を倒す'}・薬局の薬は使えない・治療費なし</small></div></div>
            <button class="btn primary go" data-act="exam">${icon('play')}<span>試験を受ける</span><small class="rec t-${tone(power(st), examRec(r))}">目安 ${fmt(examRec(r))}</small></button></div>` : ''}`;
}
function renderAccount() {
    return `${idCard(false)}<button class="btn wide" data-act="hero">${icon('refresh')}<span>写真と名前を変える</span></button>${officeCard(calcStats())}`;
}

// ---------- ステータス ----------
function renderStatus() {
    return powerCard(calcStats()) + renderRuns() + renderBoard() + renderRecords();
}

// ---------- 速報 ----------
function renderRaid() {
    const now = Date.now();
    if (gatesCleared() < 1) return `<p class="empty">${icon('alert')}<br>ゲートを越えると、速報が届くようになります</p>`;
    const wanted = bountyCard(now);
    if (!state.raids.length && !wanted) return `<p class="empty">${icon('alert')}<br>いまは速報はありません</p>`;
    return wanted + state.raids.map((r) => {
        const R = RAIDS[r.el], hp = raidHp(r, now) / r.maxHp, rec = recPower(r.d) * 2;
        const fighting = battle && !battle.over && battle.q.kind === 'raid' && battle.q.rid === r.rid;
        const evac = evacuating(r, now);
        return `<article class="news" data-key="r${r.rid}">
            <div class="news-stage">${enemyArt(R.shape, r.el, '', true)}<span class="news-tag">${icon('alert')}緊急討伐</span>${evac ? `<span class="news-evac">${icon('clock')}避難誘導中 ${fmtDur(evacLeftSec(r, now))}</span>` : ''}</div>
            <div class="news-body"><h3>${elMark(r.el)}${esc(R.name)}がゲートからあふれ出した</h3>
            <div class="news-hp">${bar(hp, 'enemy-hp big')}<b>${pct(hp)}</b></div>
            <small class="muted">あなたが削った分 ${pct(r.mine / r.maxHp)}${evac ? '・避難が終わるまで攻撃が下がる' : ''}</small>
            <button class="btn primary go" data-act="raid" data-id="${r.rid}" ${fighting ? 'disabled' : ''}>${icon('play')}<span>${fighting ? '戦っています' : '挑む'}</span><small class="rec t-${tone(power(), rec)}">目安 ${fmt(rec)}</small></button></div>
        </article>`;
    }).join('');
}

// 賞金首の手配書。倒したあとは次が届くまでの時間
const bountyWhere = (bt) => (bt.known ? `${bt.f} 階` : `${bountyRange(bt).join('・')} 階のどこか`);
const bountyRec = (bt) => Math.round(recPower(bt.d) * BOUNTY_REC);
function bountyCard(now) {
    if (!bountyOpen()) return '';
    const bt = state.bounty;
    if (!bt) return `<article class="news wanted wait" data-key="bounty"><div class="news-body"><h3>${icon('flag')}次の手配書まで ${fmtDur(bountyLeftSec(now))}</h3>
        <small class="muted">倒した賞金首 ${fmt(state.stats.bounties)} 体</small></div></article>`;
    const B = BOUNTIES[bt.id], r = bountyReward(bt.d), rec = bountyRec(bt);
    return `<article class="news wanted" data-key="bounty">
        <div class="news-stage">${enemyArt(B.shape, B.el, '', true)}<span class="news-tag">${icon('flag')}手配書</span></div>
        <div class="news-body"><h3>${elMark(B.el)}${esc(B.name)}</h3>
            <small class="muted">${esc(B.crime)}・${TRAITS[B.trait].name}</small>
            <dl class="statl"><dt>目撃</dt><dd>${esc(GATES[bt.g].name)} ${bountyWhere(bt)}</dd><dt>懸賞金</dt><dd>${prizeText(r, true)}</dd></dl>
            <button class="btn primary go" data-act="bountygo">${icon(bt.known ? 'play' : 'map')}<span>${bt.known ? `${bt.f} 階へ出発` : 'マップで探す'}</span><small class="rec t-${tone(power(), rec)}">目安 ${fmt(rec)}</small></button>
        </div></article>`;
}

// ---------- 編成 ----------
function renderGrid() {
    const st = calcStats();
    const g = grid();
    const slots = state.slots;
    const main = winst(g.main);
    const sets = state.grids.map((_, i) => `<button class="${state.grid === i ? 'sel' : ''}" data-act="gridset" data-id="${i}" aria-label="編成 ${i + 1}">${i + 1}</button>`).join('');
    const mainBtn = main ? weaponTile(main, 'slotmain') : `<button class="wtile empty" data-act="slotmain">${icon('up')}<span>選ぶ</span></button>`;
    const small = [['二回', pct(st.da)], ['三回', pct(st.ta)], ['会心', pct(st.crit)], ['奥義', `+${pct(st.ougi)}`]];
    let html = `<div class="card loadout">
        <div class="lo-head"><b>編成</b><div class="loadouts">${sets}</div></div>
        <div class="lo-body"><div class="lo-main"><small>メイン</small>${mainBtn}</div>
            <div class="lo-stats"><div class="stat-main">${elMark(st.el)}<div><small>戦力</small><b>${fmt(power(st))}</b></div></div>
            <div class="lo-big"><span><small>攻撃</small><b>${fmt(st.atk)}</b></span><span><small>体力</small><b>${fmt(st.hp)}</b></span></div>
            <div class="lo-small">${small.map(([n, v]) => `<span><small>${n}</small><b>${v}</b></span>`).join('')}</div></div></div></div>`;
    html += `<h3 class="sub">防具とお守り</h3><div class="wgrid gear-row">${gearTile('armor')}${gearTile('charm')}</div>`;
    html += `<h3 class="sub">サブ ${g.subs.length}/${slots - 1}</h3><div class="wgrid">`;
    g.subs.forEach((u) => { const s = winst(u); if (s) html += weaponTile(s, 'slotsub', WEAPON_BY_ID[s.id].el === st.el ? '' : '<span class="slot-tag off">属性違い</span>'); });
    for (let i = g.subs.length + 1; i < slots; i++) html += `<button class="wtile empty" data-act="slotsub" data-id="">${icon('up')}<span>空き</span></button>`;
    if (slots < slotCap()) html += `<button class="wtile empty buy" data-act="buyslot" ${state.yen >= slotCost(slots) ? '' : 'disabled'}>${icon('up')}<span>携行許可</span>${yen(slotCost(slots))}</button>`;
    else if (slots < SLOT_MAX) html += `<div class="wtile empty buy locked">${icon('lock')}<span>ランク ${HUNTER_RANKS[permitRank(slots + 1)]} で申請</span></div>`;
    html += `</div>`;
    return html;
}

// 編成の画面の、防具とお守りの枠
function gearTile(kind) {
    if (kind === 'armor') {
        const id = state.armor;
        if (!id) return `<button class="wtile empty" data-act="gear" data-id="armor">${icon('up')}<span>防具</span></button>`;
        const a = ARMOR_BY_ID[id];
        return `<button class="wtile gear" data-act="gear" data-id="armor">${armorArt(id)}${elMark(a.el, 'corner')}<span class="wname">${esc(a.name)}</span><span class="wlv">守り ${pct(armorDef())}</span></button>`;
    }
    const id = state.charm;
    if (!id) return `<button class="wtile empty" data-act="gear" data-id="charm">${icon('up')}<span>お守り</span></button>`;
    return `<button class="wtile gear" data-act="gear" data-id="charm">${charmArt(id)}<span class="wname">${esc(CHARM_BY_ID[id].name)}</span><span class="wlv">Lv ${charmLv(id)}</span></button>`;
}

// ---------- 防具とお守りの画面 ----------
let gearKind = 'armor';
function openGear(kind) { gearKind = kind; renderGearDialog(); openDialog($('gearDialog')); }
function renderGearDialog() {
    const armor = gearKind === 'armor';
    const cur = armor ? state.armor : state.charm;
    let top = '';
    if (armor && cur) {
        const a = ARMOR_BY_ID[cur], inst = state.armors[cur];
        const stones = MS_IDS.filter((id) => have(id) > 0);
        top = `<div class="item-top">${armorArt(cur, 'lg')}<div>
            <p><b>${esc(a.name)}</b> ${elMark(a.el, 'sm')}${EL_BY_ID[a.el].name}</p>
            <p><b>Lv ${inst.lv}/${ARMOR_LV_MAX}</b></p>
            ${inst.lv < ARMOR_LV_MAX ? bar(inst.exp / armorExpNeed(a, inst.lv), 'thin') : ''}
            <p>受けるダメージ <b>-${pct(armorDef())}</b></p>
            <p class="muted">${EL_BY_ID[a.el].name}の敵からは、さらに -${Math.round(ARMOR_RESIST * 100)}%</p>
        </div></div>
        <h3 class="sub">強化</h3>
        ${inst.lv >= ARMOR_LV_MAX ? '<p class="muted">最高のレベルです。</p>' : stones.length ? stones.map((id) => {
            const toCap = armorStonesToCap(cur, id);
            return `<div class="feed" data-key="af-${id}">${itemChip(id, have(id))}<small>1 個 ${fmt(armorStoneYen(a, id))} 円</small>
                <button class="btn sm" data-act="afeed" data-id="${id}" data-n="1">1</button>
                <button class="btn sm" data-act="afeed" data-id="${id}" data-n="10">10</button>
                <button class="btn sm primary" data-act="afeed" data-id="${id}" data-n="${toCap}">上限まで ${fmt(Math.min(toCap, have(id)))}</button></div>`;
        }).join('') : '<p class="muted">魔石は敵を倒すと手に入ります。</p>'}`;
    } else if (cur) {
        const ch = CHARM_BY_ID[cur];
        top = `<div class="item-top">${charmArt(cur, 'lg')}<div>
            <p><b>${esc(ch.name)}</b> Lv ${charmLv(cur)}/${CHARM_MAX}</p>
            <p>${esc(ch.desc(charmV(cur)))}</p>
            <p class="muted">同じお守りを拾うとレベルが上がります。</p>
        </div></div>`;
    }
    const owned = armor ? ARMORS.filter((a) => state.armors[a.id]) : CHARMS.filter((c) => charmLv(c.id));
    const tiles = owned.map((x) => {
        const sel = x.id === cur;
        const sub = armor ? `Lv ${state.armors[x.id].lv}・守り ${pct(armorDefAt(x, state.armors[x.id].lv))}` : `Lv ${charmLv(x.id)}`;
        return `<button class="wtile gear ${sel ? 'sel' : ''}" data-act="gearpick" data-id="${x.id}" data-key="g-${x.id}">${armor ? armorArt(x.id) : charmArt(x.id)}${armor ? elMark(x.el, 'corner') : ''}<span class="wname">${esc(x.name)}</span><span class="wlv">${sub}</span>${sel ? '<span class="slot-tag">付けている</span>' : ''}</button>`;
    }).join('');
    const empty = armor ? '防具はダンジョンの敵がまれに落とします。主ほど落としやすい。属性の修行場の報酬にもなります。' : 'お守りは敵がまれに落とします。レイドの大物ほど落としやすい。修行場・深層の節目・闘技場の報酬にもなります。';
    const html = `${dlgHead(armor ? '防具' : 'お守り')}
    <div class="dlg-body">
        ${top}
        <h3 class="sub">${armor ? `持っている防具 ${owned.length}/${ARMORS.length}` : `持っているお守り ${owned.length}/${CHARMS.length}`}</h3>
        ${owned.length ? `<div class="wgrid">${tiles}</div>` : ''}
        <p class="muted">${empty}</p>
        ${cur ? `<button class="btn ghost" data-act="gearoff">${icon('close')}<span>外す</span></button>` : ''}
    </div>`;
    morph($('gearDialog'), html);
}

// ---------- 戦力 ----------
// 戦力と、それが何から来ているか
function powerHead(st) {
    const p = powerParts();
    const parts = [['経験', p.base, 'base'], ['武器', p.weapon, 'weapon'], ['スキル', p.skill, 'skill'], ['能力の盤', p.board, 'board']];
    const sum = parts.reduce((t, x) => t + Math.max(0, x[1]), 0) || 1;
    return `<div class="stat-main">${elMark(st.el)}<div><small>戦力</small><b>${fmt(p.total)}</b></div></div>
        <div class="pbar">${parts.map(([, v, k]) => `<i class="pp-${k}" style="flex-grow:${Math.max(0, v) / sum}"></i>`).join('')}</div>
        <div class="plegend">${parts.map(([n, v, k]) => `<span><i class="pp-${k}"></i>${n}<b>${fmt(Math.max(0, v))}</b></span>`).join('')}</div>`;
}
const powerCard = (st) => `<div class="card stats power-card">${powerHead(st)}</div>`;

// ---------- 能力の盤 ----------
let boardSel = null;
const BOARD_SHORT = { atk: '攻撃', hp: '体力', crit: '会心', da: '二回', ta: '三回', ougi: '奥義', charge: '溜め', def: '防御', potion: '薬', slot: '枠', tough: '受け身' };
function nodeState(n) {
    if (nodeOwned(n.key)) return 'own';
    if (nodeReachable(n)) return bpFree() >= n.cost ? 'can' : 'next';
    return 'far';
}
function nodeLabel(n) {
    if (n.abil) return `<b>${esc(ABIL_BY_ID[n.abil].name)}</b>`;
    if (n.stat === 'tough') return `<b>${BOARD_SHORT[n.stat]}</b>`;
    const v = n.stat === 'potion' || n.stat === 'slot' ? '+1' : `+${+(n.val * 100).toFixed(1)}%`;
    return `<b>${BOARD_SHORT[n.stat]}</b><small>${v}</small>`;
}
function renderBoard() {
    const free = bpFree();
    const sel = boardSel && BOARD_BY_KEY[boardSel];
    let html = `<div class="card board-card">
        <div class="board-top"><div><small>素質</small><b>${fmt(free)}</b></div><div><small>取ったマス</small><b>${Object.keys(state.board).length + 1}/${BOARD.length}</b></div>
            <div class="bexp"><small>戦って経験を積むと、素質が目覚め、素の力も増える</small>${bar(state.lv >= LV_MAX ? 1 : state.exp / lvExpNeed(state.lv), 'thin exp')}</div></div>
        <div class="board" role="grid">${BOARD.map((n) => {
            const ns = nodeState(n);
            return `<button class="node ${ns} ${n.abil ? 'ab' : 'st-' + n.stat} ${boardSel === n.key ? 'sel' : ''}" data-act="node" data-id="${n.key}" data-key="n${n.key}" aria-label="${n.abil ? esc(ABIL_BY_ID[n.abil].name) : esc(n.desc)}">${nodeLabel(n)}${ns === 'own' || n.key === BOARD_CENTER ? '' : `<i class="cost">${n.cost}</i>`}</button>`;
        }).join('')}</div>`;
    if (sel) {
        const ns = nodeState(sel);
        const a = sel.abil && ABIL_BY_ID[sel.abil];
        const title = a ? a.name : sel.name;
        const desc = a ? `${a.desc(a.v(state.abil[a.id] || 1))}・${abilCd(a, state.abil[a.id] || 1)} ターンごと` : sel.desc;
        const btn = ns === 'own' ? '<span class="tag on">身につけた</span>'
            : ns === 'far' ? '<span class="tag">となりのマスを取ると取れる</span>'
            : `<button class="btn primary sm" data-act="take" data-id="${sel.key}" ${ns === 'can' ? '' : 'disabled'}>${icon('up')}<span>素質 ${sel.cost} で訓練する</span></button>`;
        html += `<div class="node-info"><div class="row-body"><b>${esc(title)}</b><small>${esc(desc)}</small></div>${btn}</div>`;
    }
    html += `<div class="btn-row">
        <button class="btn" data-act="deepconv" ${have('deep') >= DEEP_PER_POINT ? '' : 'disabled'}>深層の結晶 ${DEEP_PER_POINT} 個で素質 +1</button>
        <button class="btn ghost" data-act="breset" ${bpSpent() ? '' : 'disabled'}>訓練をやり直す</button></div></div>`;
    // 能力を付ける・鍛える
    html += `<h3 class="sub">付ける能力 ${state.equip.length}/${abilSlots()}</h3><div class="list">`;
    ABILITIES.filter((a) => abilOwned(a.id)).forEach((a) => {
        const lv = state.abil[a.id] || 1;
        const on = state.equip.includes(a.id);
        const c = lv < ABIL_MAX ? abilLvCost(lv) : null;
        html += `<div class="row abil-row ${on ? 'on' : ''}" data-key="ab-${a.id}">
            <button class="check ${on ? 'on' : ''}" data-act="equip" data-id="${a.id}" aria-pressed="${on}" aria-label="${esc(a.name)}を付ける">${on ? icon('check') : ''}</button>
            <div class="row-body"><b>${esc(a.name)} <small>Lv ${lv}</small></b><small>${esc(a.desc(a.v(lv)))}・${abilCd(a, lv)} ターンごと</small></div>
            ${c ? `<button class="btn sm" data-act="abilup" data-id="${a.id}" ${canPay({ awk: c.awk }, c.yen) ? '' : 'disabled'}>${icon('up')}<span>覚醒の欠片 ${c.awk} 個・${fmt(c.yen)} 円</span></button>` : '<span class="tag on">最高</span>'}
        </div>`;
    });
    html += `</div>`;
    return html;
}


// ---------- 持ち物 ----------
const RAR_ORDER = { SSR: 4, SR: 3, R: 2, N: 1 };
const sortWeapons = (list) => list.slice().sort((a, b) => RAR_ORDER[WEAPON_BY_ID[b.id].rar] - RAR_ORDER[WEAPON_BY_ID[a.id].rar] || WEAPON_BY_ID[b.id].tier - WEAPON_BY_ID[a.id].tier || b.lv - a.lv || a.uid - b.uid);
function renderBag() {
    const tabs = [['grid', '編成'], ['weapons', `武器 ${state.weapons.length}`], ['items', '素材']];
    let html = `<div class="pills">${tabs.map(([id, n]) => `<button class="${bagTab === id ? 'sel' : ''}" data-act="bagtab" data-id="${id}">${n}</button>`).join('')}</div>`;
    if (bagTab === 'grid') html += renderGrid();
    else if (bagTab === 'weapons') {
        html += `<div class="wgrid">${sortWeapons(state.weapons).map((w) => weaponTile(w, 'weapon', inGrid(w.uid) ? '<span class="slot-tag">編成中</span>' : '')).join('')}</div>
            <button class="btn ghost" data-act="sellN">${icon('trash')}<span>強くしていない N の武器をまとめて売る</span></button>`;
    } else {
        const ids = ITEMS.filter((it) => have(it.id) > 0).map((it) => it.id);
        html += `<div class="hero-say">${personArt('miyauchi')}<p>相場は日ごとに変わる。高い日に売りな。</p></div>`;
        html += ids.length ? `<div class="grid">${ids.map((id) => `<button class="tile r${ITEM_BY_ID[id].rarity}" data-act="item" data-id="${id}">${itemArt(id)}<span>${esc(ITEM_BY_ID[id].name)}</span><b>${fmt(have(id))} 個</b></button>`).join('')}</div>` : '<p class="empty">まだ何も持っていません</p>';
    }
    return html;
}

// ---------- 図鑑 ----------
// 手に入る場所ごとに分けて並べる
function dexSource(w) { return w.how === 'raid' || w.how === 'raidsr' ? 'raid' : w.how === 'train' ? 'train' : 'g' + w.gate; }
function renderDex() {
    const got = Object.keys(state.dex).length;
    const groups = [...GATES.map((g, i) => ['g' + i, g.name]), ['train', '属性の修行場'], ['raid', '緊急討伐']];
    const tile = (w) => (state.dex[w.id]
        ? `<div class="tile dex">${weaponArt(w.id)}<span>${esc(w.name)}</span>${rarTag(w.rar)}</div>`
        : `<div class="tile dex unknown">${weaponArt(w.id, 'shadow')}<span>？</span></div>`);
    return `<div class="dex-top"><div class="dex-num"><small>集めた武器</small><b>${got}<span> / ${WEAPONS.length}</span></b></div>${bar(got / WEAPONS.length, 'big')}</div>
    ${groups.map(([k, name]) => {
        const ws = WEAPONS.filter((w) => dexSource(w) === k);
        if (!ws.length) return '';
        const n = ws.filter((w) => state.dex[w.id]).length;
        return `<section class="dex-sec ${n === ws.length ? 'done' : ''}"><h3 class="dex-h"><span>${esc(name)}</span><small>${n}/${ws.length}</small>${n === ws.length ? icon('check') : ''}</h3><div class="grid">${ws.map(tile).join('')}</div></section>`;
    }).join('')}`;
}

// ---------- メッセージ ----------
function rewardText(r) {
    return Object.entries(r).map(([k, v]) => (k === 'yen' ? `依頼料 ${fmt(v)} 円` : `${ITEM_BY_ID[k].name} ${Math.max(1, Math.round(v))} 個`)).join('・');
}
let msgThread = null;     // 開いている会話。null は会話の一覧
// 依頼の頼み方。依頼主の口調で
const GOAL_SAY = {
    power: (n) => `戦力が ${fmt(n)} まで上がったら、教えてください。`,
    gate: (n) => `${GATES[n - 1].name}を越えてもらえますか。`,
    raid: (n) => `緊急討伐への参加を頼みたい。${n} 回、頼めるか。`,
    deep: (n) => `深層の ${n} 階まで下りてみろ。`,
    rare: (n) => `レア物を ${n} 回拾ってきな。`,
    arms: (n) => `武器を ${n} 種類そろえてみて。いろんな刃を見たいんだ。`,
    uncap: (n) => `上限まで鍛えた武器を ${n} 本、見せてくれない？`,
    kill: (n) => `敵を ${fmt(n)} 体倒すところ、見てみたいです！ 達成したら教えてください！`,
    stage: (n) => `クエストを ${fmt(n)} 回こなしたら教えて！ 記念配信するから！`,
    sold: (n) => `素材を ${fmt(n)} 個、うちに売ってもらえませんか？ お店を盛り上げたいんです！`,
    lv: (n) => `レベル ${n} になったら連絡して。話はそれからよ。`,
    abil: (n) => `能力を ${n} 個覚えたら、研究所に記録させて。`,
    play: (n) => `あと ${n} 時間、ずっと一緒にいてくれる？ 探索してるあいだ、ずっと見てるから。`,
    board: (n) => `訓練で素質を ${n} 個伸ばしたら、ぜひ教えてください。成長の章を書きたいのです。`,
    fame: (n) => `世間で ${HUNTER_RANKS[n]} ランク級だと噂されるようになったら、特集を組ませてください。`,
    arena: (n) => `闘技場の${ARENA[n - 1].name}で優勝するところ、見てみたいです！`,
    vault: (n) => `宝物庫を ${n} 回開けたら、中身の話を聞かせとくれ。`,
};
// 依頼を果たしたときの、こちらからの報告
const GOAL_REPORT = {
    power: (n) => `戦力が ${fmt(n)} になりました。`,
    gate: (n) => `${GATES[n - 1].name}を越えました。`,
    raid: (n) => `緊急討伐、${n} 回こなしました。`,
    deep: (n) => `深層の ${n} 階まで下りました。`,
    rare: (n) => `レア物を ${n} 回拾いました。`,
    arms: (n) => `武器を ${n} 種類そろえました。`,
    uncap: (n) => `上限まで鍛えた武器が ${n} 本になりました。`,
    kill: (n) => `敵を ${fmt(n)} 体倒しました。`,
    stage: (n) => `クエストを ${fmt(n)} 回こなしたよ。`,
    sold: (n) => `素材を ${fmt(n)} 個売りました。`,
    lv: (n) => `レベル ${n} になったよ。`,
    abil: (n) => `能力を ${n} 個覚えました。`,
    play: (n) => `探索を ${n} 時間続けたよ。`,
    board: (n) => `訓練で素質を ${n} 個伸ばしました。`,
    fame: () => '特集の件、そろそろどうでしょう。',
    arena: (n) => `闘技場の${ARENA[n - 1].name}で優勝しました。`,
    vault: (n) => `宝物庫を ${n} 回開けました。`,
};
const chatName = (text) => text.replaceAll('{name}', heroName());
// 会話の一つのメッセージの文
function entryText(e) {
    if (e.text) return chatName(e.text);
    const g = GOAL_BY_ID[e.g];
    return e.me ? GOAL_REPORT[g.type](g.n) : GOAL_SAY[g.type](g.n);
}
const contacts = () => Object.keys(CHAT).filter((who) => state.chat[who]);
function threads() {
    const list = contacts().map((who) => {
        const log = state.chat[who].log, last = log[log.length - 1];
        return { id: who, face: personArt(who), name: PEOPLE[who].name, role: PEOPLE[who].role, n: chatBadge(who), last: last ? entryText(last) : '', t: last ? last.t : 0 };
    }).sort((a, b) => b.t - a.t);
    if (state.offers.length || hunterRank() >= 1) list.unshift({ id: 'offer', face: `<span class="app-ic sm offer-ic" style="--app:#e0802a">${appGlyph('flag')}</span>`, name: '指名の依頼', role: '', n: state.offers.length, last: state.offers.length ? `${CLIENTS[state.offers[0].who]}から依頼が届いています` : 'いまは届いていません' });
    return list;
}
const bubble = (body, reply = '') => `<div class="bubble-row"><div class="bubble">${body}</div></div>${reply ? `<div class="reply">${reply}</div>` : ''}`;
// 画面の下に固定する送信欄。雑談には返事の候補が 2 つ、報告できる依頼にはその報告の文が入る
function composer(who) {
    const c = state.chat[who], g = chatGoal(who);
    const row = (attrs, text, label) => `<button class="composer" ${attrs} aria-label="${label}"><span class="draft">${esc(text)}</span><span class="send">${icon('send')}</span></button>`;
    if (c.talk !== null) {
        const pairs = talkPairs(who, c.talk);
        return `<div class="composer-bar">${pairs.map((p, i) => row(`data-act="chatreply" data-who="${who}" data-id="${i}" data-key="cr-${who}-${c.log.length}-${i}"`, chatName(p[0]), '返事を送る')).join('')}</div>`;
    }
    if (g && goalReady(g)) return `<div class="composer-bar">${row(`data-act="goal" data-who="${who}" data-key="cp-${g.id}"`, GOAL_REPORT[g.type](g.n), '報告を送る')}</div>`;
    return `<div class="composer-bar"><div class="composer off"><span class="draft">${g ? '依頼を果たすと報告を送れます' : 'メッセージを待っています'}</span><span class="send">${icon('send')}</span></div></div>`;
}
// 会話を開いたときと送ったときは、いちばん新しいやりとりを見せる
const scrollChatEnd = () => requestAnimationFrame(() => { const v = $('view'); v.scrollTop = v.scrollHeight; });
// 会話の上の友好度。段階の名前、次の段階までのゲージ、いまの特典
function friendBar(who) {
    const c = state.chat[who], lv = friendLv(who), top = lv >= FRIEND_LV.length - 1;
    const ratio = top ? 1 : (c.fp - FRIEND_LV[lv]) / (FRIEND_LV[lv + 1] - FRIEND_LV[lv]);
    const perk = CHAT[who].perk;
    const pct = (v) => `${Math.round(v * 100)}%`;
    const perks = lv ? `${perk.label} ${pct(perk.per * lv)}・依頼の報酬の上乗せ ${pct(FRIEND_REWARD * lv)}` : `${FRIEND_NAMES[1]}になると${perk.label}`;
    const name = c.ex ? '元恋人' : FRIEND_NAMES[lv];
    const leave = c.love && c.talk !== 'plead' ? `<button class="btn ghost sm friend-leave" data-act="breakup" data-who="${who}">別れる</button>` : '';
    return `<span class="friend"><span class="friend-lv${c.ex ? ' ex' : ''}">${icon('heart')}<b>${name}</b></span>${bar(ratio, 'thin')}</span><small class="friend-perk">${esc(perks)}</small>${leave}`;
}
function renderThread(id) {
    const now = Date.now();
    const head = (name) => `<div class="thread-head"><button class="thread-back" data-act="thread" data-id="">${icon('back')}<span>メッセージ</span></button><div class="thread-name">${name}</div></div>`;
    if (id === 'offer') {
        const body = state.offers.length ? state.offers.map((o) => `<div class="offer" data-key="of-${o.id}">${bubble(`<small class="who">${esc(CLIENTS[o.who])}</small><span>${esc(GATES[o.g].name)}の ${o.f} 階を掃討していただけませんか。</span><small class="reward">依頼料 ${fmt(o.yen)} 円・${esc(ITEM_BY_ID.whet.name)} 1・あと ${fmtDur((o.until - now) / 1000)}</small>`,
            `<button class="btn primary sm" data-act="quest" data-g="${o.g}" data-f="${o.f}">向かう</button>`)}</div>`).join('') : '<p class="empty">いまは届いていません</p>';
        return head('指名の依頼') + `<div class="chat">${body}</div>`;
    }
    const c = state.chat[id];
    const open = chatGoal(id);
    const items = c.log.map((e, i) => {
        const key = `data-key="m${id}-${e.t}-${i}"`;
        if (e.me) return `<div class="bubble-row mine" ${key}><div class="bubble">${esc(entryText(e))}</div></div>`;
        let extra = '';
        if (e.g && open && e.g === open.id) {
            const v = Math.min(goalValue(open), open.n);
            extra = `<small class="reward">${esc(rewardText(goalReward(id, open)))}</small>${goalReady(open) ? '' : `<div class="prog">${bar(v / open.n, 'thin')}<small>${fmt(v)}/${fmt(open.n)}</small></div>`}`;
        }
        if (e.r) extra = `<small class="got">${icon('check')}<span>${esc(rewardText(e.r))} を受け取った</span></small>`;
        if (e.like) extra = `<small class="like">${icon('heart')}<span>うれしそう</span></small>`;
        const up = e.ex ? `<p class="chat-note">別れた</p>` : e.up ? `<p class="chat-note up">${icon('heart')}<span>${e.up === FRIEND_LOVE ? '恋人になった' : `友好度が${FRIEND_NAMES[e.up]}に上がった`}</span></p>` : '';
        return up + `<div class="bubble-row" ${key}>${personArt(id)}<div class="bubble"><span>${esc(entryText(e))}</span>${extra}</div></div>`;
    }).join('');
    return `<div class="thread-wrap">` + head(`${esc(PEOPLE[id].name)}<small>${esc(PEOPLE[id].role)}</small>${friendBar(id)}`) + `<div class="chat">
        ${c.prior ? `<p class="chat-note">これまでに ${c.prior} 件の依頼を果たした</p>` : ''}${items}</div>
        ${composer(id)}</div>`;
}
function renderGoals() {
    if (msgThread && (msgThread === 'offer' || state.chat[msgThread])) return renderThread(msgThread);
    const list = threads();
    return `<div class="threads">${list.map((t) => `<button class="thread" data-act="thread" data-id="${t.id}" data-key="th-${t.id}">${t.face}
        <span class="thread-body"><b>${esc(t.name)}${t.role ? `<small>${esc(t.role)}</small>` : ''}</b><small>${esc(t.last)}</small></span>${t.n ? `<b class="badge">${t.n}</b>` : ''}</button>`).join('')}</div>
        ${list.length ? '' : '<p class="empty">まだ連絡先がありません</p>'}
        <button class="btn ghost wide" data-act="story">${icon('book')}<span>これまでの物語を読む</span></button>`;
}

// 周回の目標。場数と、属性ごとの熟練
function renderRuns() {
    const cs = careerStar(), n = state.stats.stages, ms = masteryVals();
    const els = ELEMENTS.filter((e) => MASTERY_EL[e.id]).map((e) => {
        const M = MASTERY_EL[e.id];
        return `<span class="chip">${elMark(e.id)}${M.name} +${Math.round(ms[M.key] * 100)}%</span>`;
    }).join('');
    return `<h3 class="sub">周回</h3><div class="card runs">
        <p class="mastery">${stars(cs, CAREER_RUNS.length)}<span>場数 ${cs < CAREER_RUNS.length ? `${fmt(n)}/${fmt(CAREER_RUNS[cs])} 周` : `${fmt(n)} 周`}</span><b>攻撃・体力 +${Math.round(CAREER_V * cs * 100)}%</b></p>
        <div class="uses">${els}</div></div>`;
}

// 遊んだ記録
const renderRecords = () => `<h3 class="sub">記録</h3><dl class="statl card">
    <dt>倒した敵</dt><dd>${fmt(state.stats.kills)}</dd><dt>クリア</dt><dd>${fmt(state.stats.stages)}</dd><dt>レイド</dt><dd>${fmt(state.stats.raids)}</dd><dt>レア</dt><dd>${fmt(state.stats.rare)}</dd><dt>闘技場</dt><dd>${state.arena ? `${ARENA[state.arena - 1].name}で優勝` : 'まだ'}</dd><dt>宝物庫</dt><dd>${fmt(state.stats.vaults)} 回</dd><dt>賞金首</dt><dd>${fmt(state.stats.bounties)} 体</dd><dt>遊んだ時間</dt><dd>${fmtDur(state.stats.playSec)}</dd></dl>`;

// ---------- ホーム ----------
// スマホのアプリ。色は本物のアプリのようにアプリごとに変える
const APPS = [
    { id: 'map', name: 'マップ', icon: 'map', color: '#2f9e6b', view: () => renderMap() },
    { id: 'shop', name: 'ショップ', icon: 'cart', color: '#e0802a', view: () => renderShop() },
    { id: 'bag', name: '持ち物', icon: 'folder', color: '#3b82c4', view: () => renderBag() },
    { id: 'account', name: 'アカウント', icon: 'user', color: '#5b47e0', view: () => renderAccount() },
    { id: 'status', name: 'ステータス', icon: 'pulse', color: '#d2463a', view: () => renderStatus() },
    { id: 'msg', name: 'メッセージ', icon: 'chat', color: '#3fa864', view: () => renderGoals() },
    { id: 'news', name: '速報', icon: 'alert', color: '#c2410c', view: () => renderRaid() },
    { id: 'dex', name: '図鑑', icon: 'book', color: '#a855d8', view: () => renderDex() },
    { id: 'settings', name: '設定', icon: 'gear', color: '#6b7280', view: () => renderSettingsApp() },
];
const APP_BY_ID = Object.fromEntries(APPS.map((a) => [a.id, a]));
const appIcon = (a, cls = '') => `<span class="app-ic ${cls}" style="--app:${a.color}">${appGlyph(a.icon)}</span>`;
// アプリの右上に出す数。赤い点だけのときは -1
function appBadge(id) {
    if (id === 'msg') return contacts().reduce((n, who) => n + chatBadge(who), 0) + state.offers.length;
    if (id === 'news') return state.raids.length + (state.bounty ? 1 : 0);
    if (id === 'status') return BOARD.some((n) => nodeCanTake(n.key)) ? -1 : 0;
    return 0;
}
// まだ一度も戦っていない
const firstSteps = () => registered() && !state.stats.stages;
function renderHome() {
    return `<div class="home">${idCard(true)}<div class="apps">${APPS.map((a) => {
        const n = appBadge(a.id);
        return `<button class="app ${a.id === 'map' && firstSteps() ? 'hint' : ''}" data-act="app" data-id="${a.id}" data-key="app-${a.id}">${appIcon(a)}${n > 0 ? `<b class="badge">${n}</b>` : n < 0 ? '<i class="dot"></i>' : ''}<span>${a.name}</span></button>`;
    }).join('')}</div></div>`;
}

function renderTabs() {
    const a = APP_BY_ID[app];
    $('appBar').hidden = !a;
    $('view').classList.toggle('is-home', !a);
    document.getElementById('app').style.setProperty('--app', a ? a.color : 'var(--accent)');
    if (a && $('appTitle').textContent !== a.name) {
        $('appTitle').textContent = a.name;
        $('appIcon').innerHTML = appGlyph(a.icon);
    }
}
function renderView() { morph($('view'), APP_BY_ID[app] ? APP_BY_ID[app].view() : renderHome()); }
// 戦力が変わったら、前と後を知らせる
let shownPower = null;
let powerTimer = 0;
function checkPower() {
    const p = power();
    if (shownPower !== null && p !== shownPower) {
        const el = $('powerToast');
        el.innerHTML = `<span>戦力</span><span>${fmt(shownPower)}</span>${icon('arrow')}<b>${fmt(p)}</b>`;
        el.className = 'ptoast show ' + (p > shownPower ? 'up' : 'down');
        if (el.showPopover) { try { el.hidePopover(); } catch (e) { /* 先へ */ } try { el.showPopover(); } catch (e) { /* 先へ */ } }
        stackToasts();
        clearTimeout(powerTimer);
        powerTimer = setTimeout(() => {
            el.classList.remove('show');
            if (el.hidePopover) setTimeout(() => { try { if (!el.classList.contains('show')) el.hidePopover(); } catch (e) { /* 先へ */ } }, 250);
        }, 2200);
    }
    shownPower = p;
}
function renderAll() {
    checkPower();
    renderTop();
    renderWork();
    renderView();
    renderTabs();
    if ($('weaponDialog').open) renderWeaponDialog();
}
function openSettings() { openApp('settings'); }
// アプリを開く。home でホームに戻る。設定は画面の上に開く
function openApp(id) {
    full = false;
    if (!APP_BY_ID[id]) id = 'home';
    if (app !== id) { app = id; $('view').scrollTop = 0; msgThread = null; syncQr = false; if (id === 'map') openGate = null; }
    renderAll();
}

// ---------- 武器の画面 ----------
let weaponUid = null;
function openWeapon(uid) {
    weaponUid = uid;
    renderWeaponDialog();
    openDialog($('weaponDialog'));
}
function renderWeaponDialog() {
    const inst = winst(weaponUid);
    if (!inst) { $('weaponDialog').close(); return; }
    const w = WEAPON_BY_ID[inst.id];
    const cap = wCap(inst);
    const g = grid();
    const isMain = g.main === inst.uid, isSub = g.subs.includes(inst.uid);
    const stones = MS_IDS.filter((id) => have(id) > 0);
    const uc = inst.star < STAR_MAX ? uncapCost(w, inst.star) : null;
    const dupes = dupesOf(inst);
    const html = `${dlgHead(esc(w.name))}
    <div class="dlg-body">
        <div class="item-top">${weaponArt(inst.id, 'lg')}<div>
            <p>${rarTag(w.rar)} ${elMark(w.el, 'sm')}${EL_BY_ID[w.el].name}・${W_TYPES[w.type].name}・奥義「${W_TYPES[w.type].ougi}」</p>
            <p><b>Lv ${inst.lv}/${cap}</b> ${stars(inst.star)}</p>
            ${inst.lv < cap ? bar(inst.exp / weaponExpNeed(w, inst.lv), 'thin') : ''}
            <p>攻撃 <b>${fmt(wAtk(inst))}</b>・体力 <b>${fmt(wHp(inst))}</b></p>
            <p>${wSkills(inst).map((s) => `<span class="skill">${esc(skillText(s))}</span>`).join('')}<small class="muted"> SLv ${inst.slv}/${SLV_MAX}</small></p>
        </div></div>
        <div class="btn-row">
            <button class="btn ${isMain ? 'primary' : ''}" data-act="wmain" ${isMain ? 'disabled' : ''}>${isMain ? 'メイン' : 'メインにする'}</button>
            ${isMain ? '' : `<button class="btn" data-act="wsub">${isSub ? 'サブから外す' : 'サブに入れる'}</button>`}
            <button class="btn ghost" data-act="wlock" aria-pressed="${inst.lock}">${icon(inst.lock ? 'lock' : 'unlock')}<span>${inst.lock ? '鍵を外す' : '鍵を掛ける'}</span></button>
        </div>
        <h3 class="sub">強化</h3>
        ${inst.lv >= cap ? `<p class="muted">${inst.star < STAR_MAX ? '上限です。上限解放でさらに上げられます。' : '最高のレベルです。'}</p>` : stones.length ? stones.map((id) => {
            const toCap = stonesToCap(inst, id);
            return `<div class="feed" data-key="f-${id}">${itemChip(id, have(id))}<small>1 個 ${fmt(stoneYen(inst, id))} 円</small>
                <button class="btn sm" data-act="feed" data-id="${id}" data-n="1">1</button>
                <button class="btn sm" data-act="feed" data-id="${id}" data-n="10">10</button>
                <button class="btn sm primary" data-act="feed" data-id="${id}" data-n="${toCap}">上限まで ${fmt(Math.min(toCap, have(id)))}</button></div>`;
        }).join('') : '<p class="muted">魔石は敵を倒すと手に入ります。</p>'}
        <h3 class="sub">上限解放 ${inst.star}/${STAR_MAX}</h3>
        ${uc ? `${costChips(uc.need, uc.yen)}<button class="btn primary" data-act="uncap" ${canPay(uc.need, uc.yen) ? '' : 'disabled'}>${icon('star')}<span>上限を ${STAR_MAX_LV[inst.star + 1]} にする</span></button>` : '<p class="muted">すべて解放しました。</p>'}
        <h3 class="sub">スキル SLv ${inst.slv}/${SLV_MAX}</h3>
        ${inst.slv < SLV_MAX ? `<div class="btn-row">
            <button class="btn" data-act="slvwhet" ${have('whet') ? '' : 'disabled'}>砥石で上げる・${have('whet')} 個</button>
            <button class="btn" data-act="slvdupe" ${dupes.length ? '' : 'disabled'}>同じ武器を重ねる・${dupes.length} 本</button></div>` : '<p class="muted">最高です。</p>'}
        <h3 class="sub">売る</h3>
        <button class="btn danger" data-act="wsell" ${inst.lock || inGrid(inst.uid) ? 'disabled' : ''}>${yen(wSell(inst))}<span>で売る</span></button>
        ${inst.lock || inGrid(inst.uid) ? '<p class="muted">鍵を掛けた武器と、編成に入れた武器は売れません。</p>' : ''}
    </div>`;
    morph($('weaponDialog'), html);
}

// 編成の枠に入れる武器を選ぶ
let pickTarget = null;
function openPicker(target) {
    pickTarget = target;
    const g = grid();
    const el = playerEl();
    let list = state.weapons.filter((w) => w.uid !== g.main && !(target === 'main' ? false : g.subs.includes(w.uid)));
    list = sortWeapons(list).sort((a, b) => (target === 'sub' ? (WEAPON_BY_ID[b.id].el === el) - (WEAPON_BY_ID[a.id].el === el) : 0));
    const html = `${dlgHead(target === 'main' ? 'メインの武器を選ぶ' : 'サブの武器を選ぶ')}
    <div class="dlg-body">${list.length ? `<div class="wgrid">${list.map((w) => weaponTile(w, 'wpick', target === 'sub' && WEAPON_BY_ID[w.id].el !== el ? '<span class="slot-tag off">属性違い</span>' : '')).join('')}</div>` : '<p class="empty">入れられる武器がありません</p>'}</div>`;
    morph($('pickDialog'), html);
    openDialog($('pickDialog'));
}

// ---------- 素材の画面 ----------
let itemId = null;
function openItem(id) { itemId = id; renderItemDialog(); openDialog($('itemDialog')); }
function renderItemDialog() {
    const it = ITEM_BY_ID[itemId], n = have(itemId), p = sellPrice(itemId);
    const uses = [];
    WEAPONS.forEach((w) => {
        if ([0, 1, 2, 3].some((s) => uncapCost(w, s).need[itemId]) && state.dex[w.id]) uses.push(`${w.name}の上限解放`);
    });
    if (it.exp) uses.push(`武器と防具の経験 ${fmt(it.exp)}`);
    const html = `${dlgHead(esc(it.name))}
    <div class="dlg-body">
        <div class="item-top">${itemArt(itemId, 'lg')}<div><p>${esc(it.desc)}</p><p class="muted"><span class="rtag r${it.rarity}">${RARITY[it.rarity].name}</span>・今日の相場 ${Math.round(marketRate(itemId) * 100)}%</p><p>持っている数 <b>${fmt(n)}</b></p></div></div>
        ${uses.length ? `<h3 class="sub">使い道</h3><ul class="plain">${uses.slice(0, 8).map((u) => `<li>${esc(u)}</li>`).join('')}</ul>` : ''}
        ${n > 0 ? `<h3 class="sub">買取カウンターで売る</h3><div class="btn-row">
            <button class="btn" data-act="sell" data-n="1">1 つ ${yen(p)}</button>
            ${n >= 10 ? `<button class="btn" data-act="sell" data-n="10">10 個 ${yen(p * 10)}</button>` : ''}
            <button class="btn danger" data-act="sell" data-n="${n}">全部 ${yen(p * n)}</button></div>` : ''}
    </div>`;
    morph($('itemDialog'), html);
}

// ---------- 物語 ----------
let storyLines = [];
let storyIdx = 0;
function showStory(keys) {
    storyLines = keys.flatMap((k) => STORY[k] || []);
    storyIdx = 0;
    if (!storyLines.length) return;
    renderStory();
    openDialog($('storyDialog'));
}
function renderStory() {
    const [who, text] = storyLines[storyIdx];
    const p = PEOPLE[who];
    morph($('storyDialog'), `<div class="story" data-act="storynext">
        <div class="story-face">${personArt(who)}</div>
        <div class="story-body"><b>${esc(who === 'me' ? heroName() : p.name)}${p.role ? `<small>${esc(p.role)}</small>` : ''}</b><p data-key="s${storyIdx}">${esc(text.replaceAll('{name}', heroName()))}</p></div>
        <div class="story-foot"><small>${storyIdx + 1}/${storyLines.length}</small><button class="btn primary sm" data-act="storynext">${storyIdx + 1 < storyLines.length ? '次へ' : '閉じる'}</button></div>
    </div>`);
}
function storyNext() {
    storyIdx++;
    if (storyIdx >= storyLines.length) { $('storyDialog').close(); return; }
    renderStory();
}
function showAllStory() {
    const keys = ['start', 'reg', ...GATES.flatMap((g, i) => ['in' + i, 'out' + i]), 'exam', 'offer', 'raid'].filter((k) => state.story[k]);
    showStory(keys);
}

// ---------- 主人公を選ぶ ----------
const HEROES = () => (self.PORTRAITS || []).filter((n) => /^h\d+$/.test(n));
let heroPick = '';
let heroNameIn = '';
// 登録が済んでいるか（写真と名前の両方）
const registered = () => !!(state.hero && state.name);
function openHeroPicker() {
    heroPick = state.hero || HEROES()[0] || '';
    heroNameIn = state.name;
    const el = $('heroName'); if (el) el.value = heroNameIn;
    renderHeroPicker();
    openDialog($('heroDialog'));
}
function renderHeroPicker() {
    const first = !registered();
    morph($('heroDialog'), `${dlgHead(first ? '探索者の登録' : '探索者証', !first)}<div class="dlg-body">
        ${first ? `<div class="hero-say">${personArt('hayase')}<p>${state.hero ? 'ここに名前をお願いします。' : '写真を選んで、名前を書いてください。'}</p></div>` : ''}
        <div class="hero-card"><div class="hero-big">${heroPick ? `<img src="img/people/${heroPick}.webp?v=${APP_VERSION}" alt="">` : ''}</div>
            <div class="hero-id"><small>迷宮対策室 探索者証</small><b id="heroNameShow">${esc(heroNameIn || '名前')}</b><span>ランク ${HUNTER_RANKS[state.hrank]}</span></div></div>
        <label class="hero-name"><small>名前</small><input id="heroName" type="text" maxlength="${NAME_MAX}" autocomplete="nickname" enterkeyhint="done" placeholder="${NAME_MAX} 文字まで" value="${esc(heroNameIn)}"></label>
        <div class="hero-grid">${HEROES().map((h) => `<button class="hero-pick ${heroPick === h ? 'sel' : ''}" data-act="heropick" data-id="${h}" aria-pressed="${heroPick === h}" aria-label="主人公 ${h.slice(1)}"><img src="img/people/${h}.webp?v=${APP_VERSION}" alt=""></button>`).join('')}</div>
        <div class="dlg-foot"><button class="btn primary" data-act="herook">${first ? 'この写真と名前で登録' : '決める'}</button></div></div>`);
}

// ---------- お知らせ ----------
function showNotice(title, body) {
    morph($('noticeDialog'), `${dlgHead(title)}<div class="dlg-body">${body}<div class="dlg-foot"><button class="btn primary" data-act="close">はじめる</button></div></div>`);
    openDialog($('noticeDialog'));
}

// ---------- 設定 ----------
// 設定の一行。色の付いた小さなアイコン、名前、右の中身
const setRow = (act, ic, color, label, cls = '') => `<button class="set-row ${cls}" data-act="${act}"><span class="set-ic" style="--c:${color}">${icon(ic)}</span><span>${label}</span>${icon('chev')}</button>`;
function renderSettingsApp() {
    const t = state.settings.theme;
    return `<div class="set">
        <button class="set-me" data-act="hero">${personArt('me')}<span><b>${esc(heroName())}</b><small>写真と名前を変える</small></span>${icon('chev')}</button>
        <h3 class="set-h">画面</h3>
        <div class="set-group"><div class="set-pad"><div class="seg">${[['auto', 'monitor', '端末に合わせる'], ['light', 'sun', 'ライト'], ['dark', 'moon', 'ダーク']].map(([v, ic, label]) => `<button class="${t === v ? 'sel' : ''}" data-act="theme" data-id="${v}" aria-pressed="${t === v}">${icon(ic)}<span>${label}</span></button>`).join('')}</div></div></div>
        <h3 class="set-h">スマホと PC で続ける</h3>
        <div class="set-group">${syncSection()}</div>
        <h3 class="set-h">保存</h3>
        <div class="set-group">
            ${setRow('export', 'download', '#3b82c4', 'ファイルに書き出す')}
            ${setRow('copycode', 'copy', '#2f9e6b', 'セーブコードをコピー')}
            ${setRow('importfile', 'upload', '#e0802a', '書き出したファイルを読み込む')}
            <div class="set-pad"><textarea id="codeInput" placeholder="セーブコードを貼り付け" rows="2"></textarea><button class="btn sm" data-act="importcode">${icon('upload')}<span>セーブコードを読み込む</span></button></div>
        </div>
        <p class="set-note">自動で保存し、予備も残しています。ブラウザのデータを消すときは書き出してください。</p>
        <h3 class="set-h">このアプリ</h3>
        <div class="set-group">
            <button class="set-row" data-act="history"><span class="set-ic" style="--c:#6b7280">${icon('book')}</span><span>変更の記録</span><small>v${APP_VERSION}</small>${icon('chev')}</button>
        </div>
        <div class="set-group">
            <button class="set-row danger" data-act="reset"><span class="set-ic" style="--c:#c03a30">${icon('trash')}</span><span>すべて消して最初から遊ぶ</span></button>
        </div>
    </div>`;
}
function renderSettings() { if (app === 'settings') renderView(); }

// ---------- 端末どうしの同期 ----------
let syncQr = false;
const SYNC_TEXT = { ok: 'ほかの端末とそろっています', busy: 'やりとりしています', error: 'つながりません。あとでもう一度送ります', auth: '合言葉が違います。つなぎ直してください', off: '' };
function syncSection() {
    if (!Sync.enabled()) {
        return `<div class="set-pad"><p class="muted">合言葉を入れると、ほかの端末と同じ記録で遊べます。つなぐためのリンクをそのまま貼っても入ります。</p>
        <div class="sync-row"><input id="syncKey" type="password" autocomplete="off" placeholder="合言葉"><button class="btn primary" data-act="syncconnect">${icon('cloud')}<span>つなぐ</span></button></div></div>`;
    }
    const st = Sync.status;
    let qr = '';
    if (syncQr) {
        try {
            const q = qrcode(0, 'M');
            q.addData(Sync.link());
            q.make();
            qr = `<div class="qr">${q.createSvgTag({ cellSize: 5, margin: 3, scalable: true })}</div>
            <p class="muted">ほかの端末のカメラで読み取ると、その端末もつながります。このリンクを知っている人は記録を書き換えられるので、人に見せないでください。</p>
            <button class="btn" data-act="synccopy">${icon('copy')}<span>リンクをコピー</span></button>`;
        } catch (e) { qr = ''; }
    }
    return `<div class="set-pad"><p class="sync-st ${st}">${icon(st === 'error' || st === 'auth' ? 'cloudOff' : 'cloud')}<span>${SYNC_TEXT[st] || SYNC_TEXT.ok}</span></p></div>
        ${setRow('syncnow', 'refresh', '#2f9e6b', 'いますぐそろえる')}
        ${setRow('syncqr', 'qr', '#5b47e0', syncQr ? 'QR コードを閉じる' : 'ほかの端末をつなぐ')}
        ${qr ? `<div class="set-pad">${qr}</div>` : ''}
        ${setRow('syncoff', 'close', '#6b7280', '同期をやめる')}`;
}
async function syncConnect(key) {
    key = Sync.extractKey(key || '');
    if (!key) { const el = $('syncKey'); if (el) el.focus(); return; }
    try {
        if (await Sync.connect(key)) toast('ほかの端末とつなぎました', 'good');
    } catch (e) {
        toast(e.status === 401 ? '合言葉が違います' : 'つながりませんでした', 'bad');
    }
    renderSettings();
}
let syncPick = null;
function showSyncChoice({ local, remote, first }, done) {
    syncPick = done;
    const when = (t) => { if (!t) return ''; const d = new Date(t); return `${d.getMonth() + 1}月${d.getDate()}日 ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
    const card = (s, title, act, label) => `<div class="card pick">
        <h3>${title}</h3>
        ${s ? `<p class="pick-sum">${s.old ? '<span>前の作りの記録</span>' : `${s.name ? `<span>${esc(s.name)}</span>` : ''}<span>ランク ${HUNTER_RANKS[s.rank] || 'E'}</span>${yen(s.yen)}`}</p><p class="muted">${when(s.at)} に保存</p>` : '<p class="muted">読めませんでした</p>'}
        <button class="btn ${act === 'remote' ? 'primary' : ''}" data-act="pick" data-id="${act}">${label}</button>
    </div>`;
    const html = `<div class="dlg-head"><h2>${first ? 'つないだ先に記録があります' : 'どちらの記録で続けますか'}</h2></div>
    <div class="dlg-body">
        <p>${first ? 'この端末とつないだ先で、別々の記録があります。' : 'この端末と、ほかの端末で別々に進んでいました。'}選ばなかった方の記録は消えます。</p>
        ${card(remote, first ? 'つないだ先の記録' : 'ほかの端末の記録', 'remote', 'こちらで続ける')}
        ${card(local, 'この端末の記録', 'local', 'こちらで続ける')}
        ${first ? '<div class="dlg-foot"><button class="btn" data-act="pick" data-id="">やめる</button></div>' : ''}
    </div>`;
    morph($('syncDialog'), html);
    openDialog($('syncDialog'));
}
function endSyncChoice(pick) {
    const fn = syncPick;
    syncPick = null;
    if ($('syncDialog').open) $('syncDialog').close();
    if (fn) fn(pick);
}

function downloadSave() {
    const blob = new Blob([SaveStore.toCode(serialize())], { type: 'text/plain' });
    const a = document.createElement('a');
    const d = new Date();
    a.href = URL.createObjectURL(blob);
    a.download = `mofumofarm-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}.txt`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    toast('書き出しました');
}
function importRaw(text) {
    const raw = SaveStore.fromCode(text);
    if (!raw) { toast('読み込めませんでした', 'bad'); return; }
    let p;
    try { p = JSON.parse(raw); } catch (e) { toast('読み込めませんでした', 'bad'); return; }
    if (p.saveVersion !== SAVE_VERSION) { toast('前の作りの記録は読み込めません', 'bad'); return; }
    if (!confirm('いまの進み具合を、読み込んだもので置き換えます。よろしいですか？')) return;
    state = mergeState(p);
    shownPower = null;
    battle = null;
    session = null;
    state.lastTick = Date.now();
    saveGame();
    Sync.touch();
    applyTheme();
    renderAll();
    renderSettings();
    toast('読み込みました');
}

// ---------- 知らせ ----------
function drainEvents() {
    let any = false;
    while (events.length) {
        const ev = events.shift();
        any = true;
        if (ev.type === 'rank') {
            const g = ev.got;
            toast(`昇格試験に合格<br><span class="nw">公認ランク ${HUNTER_RANKS[ev.r]}</span>・支給 ${prizeText(g)}`, 'rare');
            continue;
        }
        if (ev.type === 'examFail') { toast(`昇格試験は不合格<br>${esc(ev.why)}`, 'bad'); continue; }
        if (ev.type === 'offer') { toast(`指名の依頼<br>${esc(CLIENTS[ev.o.who])}から ${esc(GATES[ev.o.g].name)} ${ev.o.f} 階の掃討`, 'rare'); continue; }
        if (ev.type === 'offerDone') { toast(`${esc(CLIENTS[ev.o.who])}の指名を果たした<br>依頼料 ${fmt(ev.o.yen)} 円`, 'good'); continue; }
        if (ev.type === 'raid') {
            toast(`ニュース速報<br>${esc(RAIDS[ev.r.el].name)}がゲートからあふれ出した。緊急討伐の依頼が出ています`, 'rare');
            continue;
        }
        if (ev.type === 'bounty') { const r = bountyReward(ev.bt.d); toast(`手配書が届いた<br>${esc(BOUNTIES[ev.bt.id].name)}・懸賞金 ${fmt(r.yen)} 円`, 'rare'); continue; }
        if (ev.type === 'bountyTrace') { toast(`${esc(BOUNTIES[ev.bt.id].name)}の痕跡<br>${esc(GATES[ev.bt.g].name)} ${ev.bt.f} 階にいる`, 'good'); continue; }
        if (ev.type === 'mastery') { const M = MASTERY_EL[GATES[ev.g].el]; toast(`${esc(GATES[ev.g].name)}の熟練 ${ev.star} 段目<br>${M.name} +${Math.round(M.v * 100)}%`, 'good'); continue; }
        if (ev.type === 'career') { toast(`場数 ${ev.star} 段目<br>攻撃・体力 +${Math.round(CAREER_V * 100)}%`, 'good'); continue; }
        if (ev.type === 'lose') {
            const fee = ev.insured ? '治療費は保険でまかなわれた' : `治療費 ${fmt(ev.fee)} 円${ev.owe ? `・うちツケ ${fmt(ev.owe)} 円` : ''}`;
            toast(`救護班に運び出された<br>${fee}${ev.hurt ? '<br>けがで体力が下がっている' : ''}`, 'bad');
            continue;
        }
        if (ev.type === 'raidDone') {
            const name = esc(RAIDS[ev.r.el].name);
            toast(ev.share > 0 ? `${name}の緊急討伐が完了した<br>共闘の依頼料 ${fmt(ev.yen)} 円・${esc(ITEM_BY_ID['frag_' + ev.r.el].name)} ${ev.frags} 個` : `${name}はほかの探索者が討伐した`, ev.share > 0 ? 'good' : '');
            continue;
        }
        if (ev.type !== 'win') continue;
        const msgs = [];
        if (ev.weapons.length) msgs.push(`${ev.weapons.map((id) => `${esc(WEAPON_BY_ID[id].name)}`).join('・')}を手に入れた`);
        const gear = ev.gear || [];
        if (gear.length) msgs.push(`${gear.map((g) => esc(gearName(g))).join('・')}を手に入れた`);
        const rare = [...new Set(ev.rares)].filter((id) => ITEM_BY_ID[id].rarity >= 3);
        if (rare.length) msgs.push(`${rare.map((id) => esc(ITEM_BY_ID[id].name)).join('・')}が出た`);
        if (ev.ups.length) msgs.push(`レベル ${ev.ups[ev.ups.length - 1]} に上昇・素質 +${ev.ups.length}`);
        if (msgs.length) toast(msgs.join('<br>'), ev.weapons.length || gear.length || rare.length ? 'rare' : 'good');
    }
    return any;
}

// ---------- 操作 ----------
function startFrom(q, keep = false) {
    if (!startQuest(q, keep)) { toast('まだ入れません', 'bad'); return false; }
    full = true;
    autoAt = Date.now();
    return true;
}
function onAct(btn) {
    const act = btn.dataset.act, id = btn.dataset.id;
    let changed = true;
    switch (act) {
        case 'gate': openGate = id === 'deep' || SPOTS.some((s) => s.id === id) ? id : Number(id); changed = false; break;
        case 'vault': {
            const r = openVault(Number(id));
            if (r) vaultLast = { ...r, seq: (vaultLast ? vaultLast.seq : 0) + 1 };
            break;
        }
        case 'vaultg': vaultG = Number(id); changed = false; break;
        case 'arenak': arenaK = Number(id); changed = false; break;
        case 'arena': startFrom({ kind: 'arena', k: Number(id) }); break;
        case 'trainel': trainEl = id; changed = false; break;
        case 'train': startFrom({ kind: 'train', el: btn.dataset.el, lv: Number(btn.dataset.lv) }); break;
        case 'app': openApp(id); return;
        case 'thread': msgThread = id || null; $('view').scrollTop = 0; if (msgThread && state.chat[msgThread]) state.chat[msgThread].unread = 0; if (msgThread) scrollChatEnd(); break;
        case 'home': openApp('home'); return;
        case 'hero': openHeroPicker(); changed = false; break;
        case 'history': $('appVersion').click(); return;
        case 'theme': case 'syncconnect': case 'syncnow': case 'syncqr': case 'synccopy': case 'syncoff':
        case 'export': case 'copycode': case 'importfile': case 'importcode': case 'reset':
            onDialogAct(btn, { id: 'settings', close() {} }); return;
        case 'quest': startFrom({ kind: 'gate', g: Number(btn.dataset.g), f: Number(btn.dataset.f) }); break;
        case 'deep': startFrom({ kind: 'deep', n: Number(btn.dataset.n) }); break;
        case 'raid': startFrom({ kind: 'raid', rid: Number(id) }); break;
        case 'bountygo': {
            const bt = state.bounty;
            if (!bt) break;
            if (bt.known) { startFrom({ kind: 'gate', g: bt.g, f: bt.f }); break; }
            openApp('map'); openGate = bt.g;
            break;
        }
        case 'exam': startFrom({ kind: 'exam', r: nextExam() }); break;
        case 'go': startFrom(state.sel); break;
        case 'expand': full = true; changed = false; break;
        case 'shrink': full = false; changed = false; break;
        case 'attack': act_('attack'); break;
        case 'potion': act_('potion'); break;
        case 'abil': act_('abil', id); break;
        case 'retreat': retreat(); break;
        case 'auto': state.auto = !state.auto; autoAt = Date.now(); break;
        case 'again': if (battle) startFrom(battle.q, true); break;
        case 'nextfloor': {
            const q = battle.q;
            startFrom(q.kind === 'gate' ? { kind: 'gate', g: q.g, f: q.f + 1 } : q.kind === 'train' ? { kind: 'train', el: q.el, lv: q.lv + 1 } : { kind: q.kind, n: q.n + 1 });
            break;
        }
        case 'endbattle': closeBattle(); full = false; break;
        case 'gridset': state.grid = Number(id); break;
        case 'slotmain': openPicker('main'); changed = false; break;
        case 'slotsub': if (id) openWeapon(Number(id)); else openPicker('sub'); changed = false; break;
        case 'weapon': openWeapon(Number(id)); changed = false; break;
        case 'item': openItem(id); changed = false; break;
        case 'gear': openGear(id); changed = false; break;
        case 'bagtab': bagTab = id; changed = false; break;
        case 'sellN': {
            const r = sellAllN();
            toast(r.n ? `${r.n} 本を ${fmt(r.y)} 円で売った` : '売れる武器がありません');
            break;
        }
        case 'equip': if (!toggleEquip(id)) toast('能力の枠がいっぱいです', 'bad'); break;
        case 'abilup': if (abilLvUp(id)) toast(`${esc(ABIL_BY_ID[id].name)}が Lv ${state.abil[id]} になった`, 'good'); break;
        case 'node': boardSel = boardSel === id ? null : id; changed = false; break;
        case 'take': if (takeNode(id)) { const n = BOARD_BY_KEY[id]; if (n.abil) toast(`能力「${esc(ABIL_BY_ID[n.abil].name)}」を覚えた`, 'good'); } break;
        case 'buyslot': if (buySlot()) toast(`携行許可が下りた<br>持ち込める武器 ${state.slots} 本`, 'good'); break;
        case 'insure': state.insured = !state.insured; toast(state.insured ? '探索者保険に加入した' : '探索者保険を解約した'); break;
        case 'buymed': { const n = buyMed(Number(btn.dataset.n)); if (n) toast(`薬局で回復薬を ${n} 本買った`); break; }
        case 'deepconv': if (convertDeep()) toast('素質 +1', 'good'); break;
        case 'breset': if (confirm('訓練をすべてやり直します。素質はすべて戻ります。よろしいですか？')) { resetBoard(); boardSel = null; } break;
        case 'breakup':
            if (!confirm(`${PEOPLE[btn.dataset.who].name}さんと別れます。よろしいですか？`)) return;
            breakUp(btn.dataset.who); scrollChatEnd(); break;
        case 'chatreply': chatReply(btn.dataset.who, Number(id)); scrollChatEnd(); break;
        case 'goal': { const g = chatReport(btn.dataset.who); scrollChatEnd(); if (g) toast(`依頼「${esc(g.title)}」を達成<br>${esc(rewardText(g.got))}`, 'good'); break; }
        case 'story': showAllStory(); changed = false; break;
        default: changed = false;
    }
    if (changed) { saveGame(); Sync.touch(); }
    drainEvents();
    renderAll();
}
function act_(kind, id) {
    if (!battle || battle.over) return;
    act(kind, id);
    autoAt = Date.now();
}

function onDialogAct(btn, dialog) {
    const act = btn.dataset.act;
    if (act === 'close') { dialog.close(); return; }
    if (act === 'storynext') { storyNext(); return; }
    if (dialog.id === 'weaponDialog') {
        const inst = winst(weaponUid);
        if (!inst) return;
        if (act === 'feed') {
            const before = inst.lv;
            const n = feedStones(inst.uid, btn.dataset.id, Number(btn.dataset.n));
            if (!n) toast('円か魔石が足りません', 'bad');
            else if (inst.lv > before) toast(`Lv ${inst.lv} になった`, 'good');
        }
        if (act === 'uncap' && uncapWeapon(inst.uid)) toast(`上限が ${wCap(inst)} になった`, 'good');
        if (act === 'slvwhet' && skillUp(inst.uid, 'whet')) toast(`スキルが SLv ${inst.slv} になった`, 'good');
        if (act === 'slvdupe') { const d = dupesOf(inst).sort((a, b) => a.lv - b.lv)[0]; if (d && skillUp(inst.uid, d.uid)) toast(`スキルが SLv ${inst.slv} になった`, 'good'); }
        if (act === 'wmain') setMain(inst.uid);
        if (act === 'wsub') { if (!toggleSub(inst.uid)) toast('武器の枠がいっぱいです', 'bad'); }
        if (act === 'wlock') inst.lock = !inst.lock;
        if (act === 'wsell') {
            if (!confirm(`${WEAPON_BY_ID[inst.id].name}を売ります。よろしいですか？`)) return;
            const y = sellWeapon(inst.uid);
            if (y) toast(`${fmt(y)} 円で売った`);
            dialog.close();
        }
        saveGame(); Sync.touch(); renderAll();
        return;
    }
    if (dialog.id === 'gearDialog') {
        if (act === 'gearpick') equipGear(gearKind, btn.dataset.id);
        if (act === 'gearoff') equipGear(gearKind, null);
        if (act === 'afeed' && state.armor) {
            const inst = state.armors[state.armor], before = inst.lv;
            const n = feedArmor(state.armor, btn.dataset.id, Number(btn.dataset.n));
            if (!n) toast('円か魔石が足りません', 'bad');
            else if (inst.lv > before) toast(`Lv ${inst.lv} になった`, 'good');
        }
        saveGame(); Sync.touch(); renderGearDialog(); renderAll();
        return;
    }
    if (act === 'wpick') {
        const uid = Number(btn.dataset.id);
        if (pickTarget === 'main') setMain(uid);
        else if (!toggleSub(uid)) toast('武器の枠がいっぱいです', 'bad');
        dialog.close();
        saveGame(); Sync.touch(); renderAll();
        return;
    }
    if (act === 'sell') {
        const sn = Math.min(Number(btn.dataset.n), have(itemId));
        const y = sellItem(itemId, sn);
        if (y) toast(`買取明細<br>${esc(ITEM_BY_ID[itemId].name)} ${fmt(sn)} 個  ${fmt(y)} 円`);
        saveGame(); Sync.touch();
        if (have(itemId) <= 0) dialog.close(); else renderItemDialog();
        renderAll();
        return;
    }
    if (act === 'hero') { dialog.close(); openHeroPicker(); return; }
    if (act === 'heropick') { heroPick = btn.dataset.id; renderHeroPicker(); return; }
    if (act === 'herook') {
        if (!heroPick) return;
        const name = cleanName($('heroName') ? $('heroName').value : heroNameIn);
        if (!name) { toast('名前を入れてください'); $('heroName').focus(); return; }
        if (!state.hero) storyOnce('reg');
        state.hero = heroPick;
        state.name = name;
        dialog.close();
        saveGame(); Sync.touch(); renderAll();
        return;
    }
    if (act === 'theme') { state.settings.theme = btn.dataset.id; applyTheme(); saveGame(); Sync.touch(); renderSettings(); }
    if (act === 'pick') endSyncChoice(btn.dataset.id || null);
    if (act === 'syncconnect') { btn.disabled = true; syncConnect($('syncKey') && $('syncKey').value); }
    if (act === 'syncnow') Sync.pull();
    if (act === 'syncqr') { syncQr = !syncQr; renderSettings(); }
    if (act === 'synccopy') {
        (navigator.clipboard ? navigator.clipboard.writeText(Sync.link()) : Promise.reject()).then(() => toast('リンクをコピーしました'), () => toast('コピーできませんでした', 'bad'));
    }
    if (act === 'syncoff') {
        if (!confirm('同期をやめて、この端末の中だけで遊びます。よろしいですか？')) return;
        Sync.disconnect();
        syncQr = false;
        renderSettings();
        toast('同期をやめました');
    }
    if (act === 'export') downloadSave();
    if (act === 'copycode') {
        const code = SaveStore.toCode(serialize());
        (navigator.clipboard ? navigator.clipboard.writeText(code) : Promise.reject()).then(() => toast('セーブコードをコピーしました'), () => { $('codeInput').value = code; $('codeInput').select(); toast('下の欄のコードをコピーしてください'); });
    }
    if (act === 'importfile') $('fileInput').click();
    if (act === 'importcode') importRaw($('codeInput').value);
    if (act === 'reset') {
        if (!confirm('すべての進み具合を消して、最初から遊びます。元に戻せません。よろしいですか？')) return;
        resetGame().then(() => location.reload());
    }
}

// ---------- 時間を進める ----------
let autoAt = Date.now();
let lastViewAt = 0;
function tick() {
    if (!state || resetting || Sync.holding) return;
    const now = Date.now();
    const dt = Math.max(0, (now - state.lastTick) / 1000);
    state.lastTick = now;
    if (dt < 600) state.stats.playSec += dt;
    let changed = false;
    if (settleRaids()) changed = true;
    // オート: 裏に回っていても動く。裏では呼ばれる間が空くので、過ぎた時間の分をまとめて動かす。物語などを開いている間は止める
    if (battle && state.auto && !anyDialogOpen()) {
        let n = Math.min(AUTO_CATCHUP, Math.floor((now - autoAt) / AUTO_MS));
        if (n > 0) {
            autoAt += n * AUTO_MS;
            while (n-- > 0 && autoStep()) changed = true;
            if (!battle || battle.over) autoAt = now;
        }
    } else autoAt = now;
    if (expireOffers(now)) changed = true;
    if (registered() && maybeBounty(now)) changed = true;
    // 物語などを開いている間は、メッセージを届けない
    if (registered() && !anyDialogOpen()) {
        const got = chatTick(now);
        for (const who of got) {
            if (app === 'msg' && msgThread === who) { state.chat[who].unread = 0; scrollChatEnd(); }
            else toast(`${esc(PEOPLE[who].name)}からメッセージ`);
        }
        if (got.length) { changed = true; saveGame(); }
    }
    if (drainEvents()) { changed = true; saveGame(); }
    // 最初の話のあとで主人公を選ぶ
    if (pendingStory.length && !anyDialogOpen()) showStory(pendingStory.splice(0));
    else if (!registered() && state.story.start && HEROES().length && !anyDialogOpen()) openHeroPicker();
    if (changed) { renderTop(); renderWork(); }
    if (changed && now - lastViewAt > 400) { lastViewAt = now; renderView(); renderTabs(); }
    else if (now - lastViewAt > 1000) { lastViewAt = now; if (app === 'news' || app === 'home' || (app === 'msg' && state.offers.length) || (app === 'map' && state.hurtAt)) renderView(); renderTop(); }
}

// ---------- 起動 ----------
function bindEvents() {
    document.querySelectorAll('[data-icon]').forEach((el) => { el.innerHTML = icon(el.dataset.icon); });
    ['view', 'work', 'appBar', 'homeBtn'].forEach((id) => $(id).addEventListener('click', (e) => {
        const b = e.target.closest('[data-act]');
        if (b && !b.disabled) onAct(b);
    }));
    $('work').addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', (e) => {
        if (e.target && (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT')) return;
        if (e.code !== 'Space' && e.code !== 'Enter') return;
        if (anyDialogOpen() || !battle || !full || battle.over) return;
        e.preventDefault();
        if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
        if (!e.repeat) { act_('attack'); drainEvents(); renderAll(); }
    });
    // 離したときも止める（止めないと、フォーカスの残ったボタンがもう一度押される）
    window.addEventListener('keyup', (e) => {
        if (e.target && (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT')) return;
        if (e.code === 'Space' && battle && full && !anyDialogOpen()) e.preventDefault();
    });
    ['weaponDialog', 'pickDialog', 'gearDialog', 'itemDialog', 'noticeDialog', 'syncDialog', 'storyDialog', 'heroDialog'].forEach((id) => {
        const d = $(id);
        setupDialog(d, id !== 'storyDialog' && id !== 'syncDialog' && id !== 'heroDialog');
        d.addEventListener('click', (e) => {
            const b = e.target.closest('[data-act]');
            if (b && !b.disabled) onDialogAct(b, d);
        });
    });
    $('storyDialog').addEventListener('cancel', (e) => e.preventDefault());
    $('heroDialog').addEventListener('cancel', (e) => { if (!registered()) e.preventDefault(); });
    // 名前を打つと探索者証の表示も変わる。Enter で決める
    $('heroDialog').addEventListener('input', (e) => { if (e.target.id !== 'heroName') return; heroNameIn = e.target.value; $('heroNameShow').textContent = cleanName(heroNameIn) || '名前'; });
    $('heroDialog').addEventListener('keydown', (e) => { if (e.target.id === 'heroName' && e.key === 'Enter' && !e.isComposing) { e.preventDefault(); $('heroDialog').querySelector('[data-act=herook]').click(); } });
    // 閉じた知らせは遅れて届く。そのあいだに次の問いで開き直していたら、その問いは閉じない
    $('syncDialog').addEventListener('close', () => { if (!$('syncDialog').open) endSyncChoice(null); });
    $('fileInput').addEventListener('change', async (e) => {
        const f = e.target.files[0];
        e.target.value = '';
        if (f) importRaw(await f.text());
    });
    VersionHistory.attach($('appVersion'), 'version.json');
    setInterval(tick, 100);
    setInterval(() => saveGame(), 10000);
    window.addEventListener('beforeunload', () => saveGame());
    document.addEventListener('visibilitychange', () => { if (document.hidden) saveGame(); else tick(); });
}

async function boot() {
    $('appVersion').textContent = 'v' + APP_VERSION;
    const r = await loadGame();
    applyTheme();
    bindEvents();
    const linkKey = Sync.takeLinkKey();
    if (Sync.enabled()) await Sync.pull();
    settleRaids();
    renderAll();
    if (r.source === 'idb' || r.source === 'backup') toast('予備から戻しました');
    if (r.corrupt && r.source === 'none') toast('セーブが読めなかったので、最初から始めます', 'bad');
    if (r.oldSave) {
        showNotice(`v${APP_VERSION} に作り直しました`, `<p>ある日とつぜん現れたゲートに巻き込まれ、武器を拾って強くなっていくゲームになりました。</p>
            <p>前の作りの記録は使えないため、最初からになります。</p>`);
        state.story.start = true;
        pendingStory.push('start');
    } else if (!state.story.start) storyOnce('start');
    else if (r.prevVersion && r.prevVersion !== APP_VERSION) toast(`v${APP_VERSION} に更新しました`);
    saveGame();
    SaveStore.requestPersist();
    Sync.start();
    if (linkKey) {
        if (Sync.enabled()) toast('この端末はもうつながっています');
        else syncConnect(linkKey);
    }
    if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { });
    window.__mfReady = true;
}

boot();
