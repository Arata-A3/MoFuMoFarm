// 画面: 描画・操作・時間の進め方・起動
'use strict';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => Math.floor(n).toLocaleString('ja-JP');
function fmtDur(sec) {
    sec = Math.max(0, Math.round(sec));
    const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60;
    if (h) return `${h}時間${m ? ` ${m}分` : ''}`;
    if (m) return `${m}分${s ? ` ${s}秒` : ''}`;
    return `${s}秒`;
}
const fmtSec = (s) => (Math.round(s * 10) / 10).toFixed(1) + '秒';

let tab = 'work';
const DIALOG_GUARD_MS = 400;
window.__mfDialogGuardMs = DIALOG_GUARD_MS;

// ---------- 差分だけ書き換える ----------
// 文字や属性だけが変わったときは要素を作り直さない（押している最中のボタンが消えないように）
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
    if (el.showPopover) { try { el.hidePopover(); } catch (e) { /* 先へ */ } try { el.showPopover(); } catch (e) { /* 先へ */ } }
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
        el.classList.remove('show');
        if (el.hidePopover) setTimeout(() => { try { if (!el.classList.contains('show')) el.hidePopover(); } catch (e) { /* 先へ */ } }, 250);
    }, 2600);
}

// ---------- ダイアログ ----------
function openDialog(d) {
    d._openedAt = performance.now();
    if (!d.open) d.showModal();
}
function setupDialog(d) {
    const guard = (e) => {
        if (performance.now() - (d._openedAt || 0) < window.__mfDialogGuardMs) { e.preventDefault(); e.stopPropagation(); }
    };
    ['pointerdown', 'pointerup', 'click'].forEach((t) => d.addEventListener(t, guard, true));
    d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
}

// ---------- 部品 ----------
function bar(ratio, cls = '') {
    return `<div class="bar ${cls}"><i style="transform:scaleX(${Math.max(0, Math.min(1, ratio)).toFixed(4)})"></i></div>`;
}
function itemChip(id, n, mine) {
    const lack = mine !== undefined && mine < n;
    return `<span class="chip ${lack ? 'lack' : ''}">${itemArt(id, 'sm')}<span>${esc(ITEM_BY_ID[id].name)}</span><b>×${n}</b>${mine !== undefined ? `<small>${fmt(mine)}</small>` : ''}</span>`;
}
const coins = (n) => `<span class="money">${icon('coin')}<b>${fmt(n)}</b></span>`;

// ---------- 上の帯 ----------
function renderTop() {
    const rank = repRank();
    morph($('topStatus'), `${coins(state.coins)}<span class="rank" title="評判">${icon('star')}<span>${esc(REP_RANKS[rank].name)}</span></span>`);
}

// ---------- 作業中のカード ----------
function renderWork() {
    const c = state.current;
    let html;
    if (!c) {
        html = `<div class="work-idle">${icon('hand')}<span>作業を選ぶと、自動でくり返します</span></div>`;
    } else {
        const a = ACTION_BY_ID[c.id];
        const outId = Object.keys(a.out)[0];
        const t = actionTime(a);
        const lp = levelProgress(a.skill);
        html = `<div class="work-main" data-key="w-${a.id}">
            <div class="work-art">${itemArt(outId)}</div>
            <div class="work-body">
                <div class="work-title"><span class="skill-tag">${icon(SKILL_BY_ID[a.skill].icon)}${esc(SKILL_BY_ID[a.skill].name)} Lv ${skillLevel(a.skill)}</span><b>${esc(ITEM_BY_ID[outId].name)}</b></div>
                ${bar(c.progress / t, 'work-bar')}
                <div class="work-sub"><span>${fmtSec(t)}・持っている数 ${fmt(have(outId))}</span><span>次のレベルまで ${lp.need ? fmt(lp.need - lp.into) : '-'}</span></div>
            </div>
            <button class="icon-btn stop" data-act="stop" aria-label="手を止める">${icon('stop')}</button>
        </div>
        <div class="work-hint">叩くと早く進みます</div>`;
    }
    morph($('work'), html);
    $('work').classList.toggle('active', !!c);
}

// ---------- 作業の画面 ----------
function actionRow(a) {
    const outId = Object.keys(a.out)[0];
    const it = ITEM_BY_ID[outId];
    const unlocked = isUnlocked(a);
    const running = state.current && state.current.id === a.id;
    const ins = Object.entries(a.in);
    const ok = hasInputs(a);
    if (!unlocked) {
        return `<div class="act locked" data-key="a-${a.id}">${itemShadow(outId)}<div class="act-body"><b>${esc(it.name)}</b><span class="muted">${icon('lock')}Lv ${a.level} で解放</span></div></div>`;
    }
    return `<button class="act ${running ? 'running' : ''} ${ok ? '' : 'short'}" data-act="start" data-id="${a.id}" data-key="a-${a.id}">
        ${itemArt(outId)}
        <div class="act-body">
            <div class="act-head"><b>${esc(it.name)}</b><span class="muted">持っている数 ${fmt(have(outId))}</span></div>
            <div class="act-info"><span>${icon('clock')}${fmtSec(actionTime(a))}</span><span>経験 ${actionXp(a)}</span><span>${coins(sellPrice(outId))}</span>${masteryLevel(a.id) ? `<span class="mastery">${icon('star')}熟練 ${masteryLevel(a.id)}</span>` : ''}</div>
            ${ins.length ? `<div class="act-in">${ins.map(([id, n]) => itemChip(id, n, have(id))).join('')}</div>` : ''}
        </div>
        <span class="act-state">${running ? `${icon('sparkle')}<span>作業中</span>` : icon('play')}</span>
    </button>`;
}

function renderWorkView() {
    const sel = state.settings.skillTab;
    const sk = SKILL_BY_ID[sel];
    const lp = levelProgress(sel);
    let html = '';
    if (state.story < 2) {
        html += `<div class="tip">${icon('sparkle')}<span>作業を選ぶと自動でくり返し、閉じている間も進みます。上の作業中のカードを叩くと早く進みます。</span></div>`;
    }
    html += `<div class="skills">${SKILLS.map((s) => {
        const p = levelProgress(s.id);
        const busy = state.current && ACTION_BY_ID[state.current.id].skill === s.id;
        return `<button class="skill ${s.id === sel ? 'sel' : ''} ${busy ? 'busy' : ''}" data-act="skill" data-id="${s.id}" aria-pressed="${s.id === sel}">
            ${icon(s.icon)}<span class="skill-name">${esc(s.name)}</span><span class="skill-lv">Lv ${skillLevel(s.id)}</span>${bar(p.ratio, 'thin')}
        </button>`;
    }).join('')}</div>`;
    html += `<div class="skill-head"><div><h2>${icon(sk.icon)}${esc(sk.name)} <span>Lv ${skillLevel(sel)}</span></h2><p class="muted">${esc(sk.desc)}</p></div>
        <div class="skill-xp">${lp.need ? `次のレベルまで <b>${fmt(lp.need - lp.into)}</b>` : '<b>最高レベル</b>'}</div></div>`;
    const acts = ACTIONS.filter((a) => a.skill === sel);
    if (sel === 'gather') {
        AREAS.forEach((ar) => {
            const open = skillLevel('gather') >= ar.level;
            html += `<div class="area ${open ? '' : 'closed'}" data-key="ar-${ar.id}"><h3>${icon(open ? 'map' : 'lock')}${esc(ar.name)}${open ? '' : `<span class="muted">採集 Lv ${ar.level} で行ける</span>`}</h3><p class="muted">${esc(ar.desc)}</p></div>`;
            if (open) html += `<div class="acts">${acts.filter((a) => a.area === ar.id).map(actionRow).join('')}</div>`;
        });
    } else {
        html += `<div class="acts">${acts.map(actionRow).join('')}</div>`;
    }
    return html;
}

// ---------- 持ち物 ----------
function renderBagView() {
    const ids = ITEMS.filter((i) => have(i.id) > 0);
    let html = `<div class="view-head"><h2>${icon('bag')}持ち物</h2><span class="muted">押すと売れます</span></div>`;
    if (!ids.length) return html + '<p class="empty">まだ何も持っていません。作業で素材を集めましょう。</p>';
    KIND_ORDER.forEach((k) => {
        const list = ids.filter((i) => i.kind === k);
        if (!list.length) return;
        html += `<h3 class="sub">${KIND_NAME[k]}</h3><div class="grid">${list.map((i) => `<button class="tile" data-act="item" data-id="${i.id}" data-key="t-${i.id}">${itemArt(i.id)}<span class="tile-name">${esc(i.name)}</span><b class="tile-n">${fmt(have(i.id))}</b></button>`).join('')}</div>`;
    });
    return html;
}

// ---------- 依頼 ----------
function goalText(g) {
    if (g.type === 'deliver') return `${ITEM_BY_ID[g.item].name}を ${g.qty} つ届ける`;
    if (g.type === 'level') return `${SKILL_BY_ID[g.skill].name}を Lv ${g.level} にする`;
    return `掲示板の依頼を ${g.n} 件こなす`;
}

function dailyText(t) {
    if (t.type === 'make') return `${ITEM_BY_ID[t.item].name}を ${fmt(t.need)} つ作る`;
    if (t.type === 'xp') return `${SKILL_BY_ID[t.skill].name}の経験を ${fmt(t.need)} 得る`;
    return `掲示板の依頼を ${t.need} 件こなす`;
}

function renderDaily() {
    ensureDaily();
    const d = state.daily;
    const streak = streakNow();
    let html = `<div class="view-head"><h2>${icon('calendar')}今日の日課</h2><span class="muted">${streak ? `${streak} 日続けています` : '毎日入れ替わります'}</span></div><div class="card daily">`;
    html += d.tasks.map((t, i) => {
        const st = dailyStatus(t);
        const ic = t.type === 'make' ? itemArt(t.item, 'sm') : icon(t.type === 'xp' ? SKILL_BY_ID[t.skill].icon : 'scroll');
        return `<div class="row-task ${t.claimed ? 'done' : ''}" data-key="d-${d.day}-${i}">
            <div class="goal">${ic}<span>${esc(dailyText(t))}</span><b>${fmt(st.now)} / ${fmt(t.need)}</b></div>
            ${bar(st.now / t.need, 'thin')}
            <div class="card-foot"><span class="reward">${coins(t.reward)}<span>評判 +1</span></span>
            ${t.claimed ? `<span class="got">${icon('check')}受け取った</span>` : `<button class="btn primary sm" data-act="daily" data-id="${i}" ${st.ready ? '' : 'disabled'}>受け取る</button>`}</div>
        </div>`;
    }).join('');
    const all = d.tasks.every((t) => t.claimed);
    const nextStreak = state.streakDay === prevDayKey() || state.streakDay === dayKey() ? state.streak + 1 : 1;
    html += `<div class="row-task bonus ${d.bonus ? 'done' : ''}">
        <div class="goal">${icon('gift')}<span>3 つとも終えたおまけ</span></div>
        <div class="card-foot"><span class="reward">${coins(dailyBonusCoins(d.bonus ? state.streak : nextStreak))}<span>評判 +2</span><span>続けるほど増えます</span></span>
        ${d.bonus ? `<span class="got">${icon('check')}受け取った</span>` : `<button class="btn primary sm" data-act="dailybonus" ${all ? '' : 'disabled'}>受け取る</button>`}</div>
    </div></div>`;
    return html;
}

function renderOrdersView() {
    let html = renderDaily();
    const st = storyStatus();
    html += `<div class="view-head"><h2>${icon('scroll')}村の頼みごと</h2><span class="muted">${Math.min(state.story + 1, STORY.length)} / ${STORY.length}</span></div>`;
    if (st) {
        const g = st.step.goal;
        html += `<div class="card story" data-key="st-${state.story}">
            <div class="card-head"><b>${esc(st.step.title)}</b><span class="muted">${esc(st.step.giver)}</span></div>
            <p>${esc(st.step.text)}</p>
            <div class="goal">${g.type === 'deliver' ? itemArt(g.item, 'sm') : icon(g.type === 'level' ? SKILL_BY_ID[g.skill].icon : 'scroll')}<span>${esc(goalText(g))}</span><b>${fmt(st.now)} / ${fmt(st.need)}</b></div>
            ${bar(st.now / st.need)}
            <div class="card-foot"><span class="reward">${coins(st.step.reward)}<span>評判 +2</span></span>
            <button class="btn primary" data-act="story" ${st.ready ? '' : 'disabled'}>${g.type === 'deliver' ? '届ける' : '報告する'}</button></div>
        </div>`;
    } else {
        html += `<div class="card story done"><b>すべての頼みごとをやり遂げました</b><p>あなたは、ふわふわの国いちばんの職人です。掲示板の依頼は、これからも届きます。</p></div>`;
    }
    const rank = repRank();
    const next = REP_RANKS[rank + 1];
    html += `<div class="view-head"><h2>${icon('star')}掲示板の依頼</h2><span class="muted">${state.orders.length} / ${orderSlots()}</span></div>`;
    html += `<div class="rep"><span>評判 <b>${fmt(state.rep)}</b>・${esc(REP_RANKS[rank].name)}</span>${next ? `<span class="muted">次は ${fmt(next.rep)} で「${esc(next.name)}」</span>` : ''}</div>`;
    if (next) html += bar((state.rep - REP_RANKS[rank].rep) / (next.rep - REP_RANKS[rank].rep), 'thin');
    if (!state.orders.length) html += '<p class="empty">いまは依頼がありません。</p>';
    html += state.orders.map((o) => {
        const it = ITEM_BY_ID[o.item];
        const n = have(o.item);
        const ready = n >= o.qty;
        return `<div class="card order ${ready ? 'ready' : ''}" data-key="o-${o.id}">
            <div class="order-main">${itemArt(o.item)}<div><div class="card-head"><b>${esc(it.name)}を ${o.qty} つ</b></div><span class="muted">${esc(o.giver)}</span>
            <div class="have ${ready ? 'ok' : ''}">持っている数 ${fmt(n)} / ${o.qty}</div></div></div>
            <div class="card-foot"><span class="reward">${coins(o.coins)}<span>評判 +${o.rep}</span><span>${esc(SKILL_BY_ID[o.skill].name)}の経験 ${fmt(o.xp)}</span></span>
            <span class="btns"><button class="btn ghost" data-act="decline" data-id="${o.id}">断る</button><button class="btn primary" data-act="deliver" data-id="${o.id}" ${ready ? '' : 'disabled'}>届ける</button></span></div>
        </div>`;
    }).join('');
    html += `<p class="muted next-order">${icon('clock')}${state.orders.length >= orderSlots() ? '掲示板がいっぱいです' : `次の依頼まで ${fmtDur(state.orderTimer)}`}</p>`;
    return html;
}

// ---------- 村 ----------
function bonusText(b) {
    const x = b.bonus;
    if (x.type === 'speed') return x.skill ? `${SKILL_BY_ID[x.skill].name}の作業が ${Math.round(x.v * 100)}% 速い` : `すべての作業が ${Math.round(x.v * 100)}% 速い`;
    if (x.type === 'slot') return `掲示板の依頼の枠が ${x.v} つ増える`;
    if (x.type === 'sell') return `売値が ${Math.round(x.v * 100)}% 上がる`;
    if (x.type === 'xp') return `経験が ${Math.round(x.v * 100)}% 増える`;
    if (x.type === 'offline') return `閉じている間に進む時間が ${x.v / 3600} 時間のびる`;
    if (x.type === 'reward') return `依頼のコインが ${Math.round(x.v * 100)}% 増える`;
    return '';
}

// 納める品の 1 行
function giveRow(act, key, r) {
    const n = have(r.id), done = r.given >= r.need;
    return `<div class="give ${done ? 'done' : ''}">${itemArt(r.id, 'sm')}<span class="give-name">${esc(ITEM_BY_ID[r.id].name)}</span>
        <span class="give-n"><span><b>${fmt(r.given)}</b> / ${fmt(r.need)}</span><small>持っている数 ${fmt(n)}</small></span>
        ${done ? `<span class="got">${icon('check')}</span>` : `<button class="btn sm" data-act="${act}" data-id="${key}" data-item="${r.id}" ${n > 0 ? '' : 'disabled'}>納める</button>`}</div>`;
}

function renderVillageView() {
    let html = `<div class="view-head"><h2>${icon('house')}村づくり</h2><span class="muted">${builtCount()} / ${BUILDINGS.length}</span></div>`;
    html += `<p class="muted lead">品とコインを納めて建てると、ずっと効き目が続きます。</p>`;
    let shownLocked = false;
    BUILDINGS.forEach((b) => {
        const st = buildingStatus(b);
        if (st.built) {
            html += `<div class="card built" data-key="b-${b.id}"><div class="card-head"><b>${icon('house')}${esc(b.name)}</b><span class="got">${icon('check')}建った</span></div><span class="muted">${esc(bonusText(b))}</span></div>`;
        } else if (st.open) {
            const can = st.itemsDone && state.coins >= b.coins;
            html += `<div class="card building ${can ? 'ready' : ''}" data-key="b-${b.id}">
                <div class="card-head"><b>${esc(b.name)}</b></div>
                <span class="muted">${esc(b.desc)}</span>
                <div class="effect">${icon('sparkle')}<span>${esc(bonusText(b))}</span></div>
                ${st.rows.map((r) => giveRow('givebuild', b.id, r)).join('')}
                <div class="card-foot"><span class="reward">${coins(b.coins)}<span>建てるのに要るコイン</span></span>
                <button class="btn primary" data-act="build" data-id="${b.id}" ${can ? '' : 'disabled'}>建てる</button></div>
            </div>`;
        } else if (!shownLocked) {
            shownLocked = true;
            html += `<div class="card locked" data-key="b-${b.id}"><div class="card-head"><b>${icon('lock')}${esc(b.name)}</b><span class="muted">合計のレベル ${b.total} から</span></div><span class="muted">${esc(bonusText(b))}</span></div>`;
        }
    });
    html += `<div class="view-head"><h2>${icon('lantern')}ふわふわ祭り</h2><span class="muted">${state.festivals ? `${fmt(state.festivals)} 回開いた` : ''}</span></div>`;
    ensureFestival();
    const fs = festivalStatus();
    if (!fs) {
        html += `<p class="empty">村に何か 1 つ建てると、祭りを開けるようになります。</p>`;
    } else {
        html += `<div class="card festival ${fs.ready ? 'ready' : ''}" data-key="f-${fs.f.n}">
            <div class="card-head"><b>第 ${fmt(fs.f.n)} 回の祭り</b><span class="muted">何度でも開けます</span></div>
            <div class="effect">${icon('sparkle')}<span>開くたびに、すべての作業が ${Math.round(FESTIVAL_SPEED * 100)}% 速くなる。いまは +${Math.round(FESTIVAL_SPEED * state.festivals * 100)}%</span></div>
            ${fs.rows.map((r) => giveRow('givefest', '', r)).join('')}
            <div class="card-foot"><span class="reward">${coins(fs.f.reward)}</span>
            <button class="btn primary" data-act="festival" ${fs.ready ? '' : 'disabled'}>祭りを開く</button></div>
        </div>`;
    }
    return html;
}

// ---------- 道具 ----------
function renderToolsView() {
    let html = `<div class="view-head"><h2>${icon('hammer')}道具</h2><span class="muted">強くすると作業が速くなり、2つ出来ることがあります</span></div>`;
    html += TOOLS.map((t) => {
        const info = toolInfo(t.skill);
        const lvOk = skillLevel(t.skill) >= info.needLevel;
        const can = !info.max && lvOk && state.coins >= info.cost;
        const speed = Math.round(TOOL_SPEED * info.lv * 100), dbl = Math.round(TOOL_DOUBLE * info.lv * 100);
        return `<div class="card tool" data-key="tool-${t.skill}">
            <div class="tool-ic">${icon(t.icon)}</div>
            <div class="tool-body"><div class="card-head"><b>${esc(t.name)}</b><span class="lvdots">${Array.from({ length: TOOL_MAX }, (_, i) => `<i class="${i < info.lv ? 'on' : ''}"></i>`).join('')}</span></div>
            <span class="muted">${esc(SKILL_BY_ID[t.skill].name)}の作業が ${speed}% 速い・2つ出来る ${dbl}%</span>
            ${info.max ? '' : `<span class="${lvOk ? 'muted' : 'warn'}">${lvOk ? `次は 速さ +${Math.round(TOOL_SPEED * 100)}%・2つ出来る +${Math.round(TOOL_DOUBLE * 100)}%` : `${esc(SKILL_BY_ID[t.skill].name)} Lv ${info.needLevel} から強くできる`}</span>`}</div>
            ${info.max ? '<span class="maxed">最大</span>' : `<button class="btn primary buy" data-act="tool" data-id="${t.skill}" ${can ? '' : 'disabled'}>${coins(info.cost)}</button>`}
        </div>`;
    }).join('');
    return html;
}

// ---------- 記録 ----------
function goalRow(g) {
    const v = goalValue(g), done = !!state.goals[g.id], ready = goalReady(g);
    return `<div class="row-task ${done ? 'done' : ''}" data-key="g-${g.id}">
        <div class="goal">${icon(done ? 'check' : 'flag')}<span>${esc(g.title)}</span><b>${fmt(Math.min(v, g.n))} / ${fmt(g.n)}</b></div>
        ${done ? '' : bar(v / g.n, 'thin')}
        <div class="card-foot"><span class="reward">${coins(g.reward)}</span>
        ${done ? `<span class="got">${icon('check')}受け取った</span>` : `<button class="btn primary sm" data-act="goal" data-id="${g.id}" ${ready ? '' : 'disabled'}>受け取る</button>`}</div>
    </div>`;
}

// 受け取れる目標と、種類ごとに次の目標をひとつずつ
function renderGoals() {
    const doneN = Object.keys(state.goals).length;
    const ready = readyGoals();
    const next = [];
    const seenKind = new Set();
    GOALS.forEach((g) => {
        const k = g.kind + (g.skill || '');
        if (state.goals[g.id] || goalReady(g) || seenKind.has(k)) return;
        seenKind.add(k);
        next.push(g);
    });
    next.sort((a, b) => goalValue(b) / b.n - goalValue(a) / a.n);
    let html = `<div class="view-head"><h2>${icon('flag')}目標</h2><span class="muted">${doneN} / ${GOALS.length}</span></div>`;
    if (ready.length) html += `<div class="card goals ready">${ready.map(goalRow).join('')}</div>`;
    html += `<div class="card goals">${next.slice(0, 8).map(goalRow).join('')}</div>`;
    return html;
}

function renderRecordView() {
    const seen = ITEMS.filter((i) => state.seen[i.id]).length;
    let html = renderGoals() + `<div class="view-head"><h2>${icon('book')}図鑑</h2><span class="muted">${seen} / ${ITEMS.length}</span></div>`;
    KIND_ORDER.forEach((k) => {
        const list = ITEMS.filter((i) => i.kind === k);
        html += `<h3 class="sub">${KIND_NAME[k]}</h3><div class="grid">${list.map((i) => state.seen[i.id]
            ? `<button class="tile" data-act="item" data-id="${i.id}" data-key="r-${i.id}">${itemArt(i.id)}<span class="tile-name">${esc(i.name)}</span></button>`
            : `<div class="tile unknown" data-key="r-${i.id}">${itemShadow(i.id)}<span class="tile-name">まだ知らない</span></div>`).join('')}</div>`;
    });
    html += `<div class="view-head"><h2>${icon('sparkle')}これまで</h2></div><dl class="stats">
        <dt>合計のレベル</dt><dd>${fmt(totalLevel())}</dd>
        <dt>作業した回数</dt><dd>${fmt(state.stats.actions)}</dd>
        <dt>こなした依頼</dt><dd>${fmt(state.stats.ordersDone)}</dd>
        <dt>稼いだコイン</dt><dd>${fmt(state.stats.coinsEarned)}</dd>
        <dt>開いた祭り</dt><dd>${fmt(state.festivals)}</dd>
        <dt>日課を続けた日数</dt><dd>${fmt(streakNow())}</dd>
        <dt>遊んだ時間</dt><dd>${fmtDur(state.stats.playSec)}</dd>
    </dl>`;
    return html;
}

// ---------- まとめて描く ----------
const VIEWS = { work: renderWorkView, bag: renderBagView, orders: renderOrdersView, village: renderVillageView, tools: renderToolsView, record: renderRecordView };

function renderTabs() {
    const st = storyStatus();
    ensureDaily();
    const d = state.daily;
    const dailyReady = d.tasks.filter((t) => !t.claimed && dailyStatus(t).ready).length + (!d.bonus && d.tasks.every((t) => t.claimed) ? 1 : 0);
    const n = state.orders.filter((o) => have(o.item) >= o.qty).length + (st && st.ready ? 1 : 0) + dailyReady;
    document.querySelectorAll('.tabs button').forEach((b) => {
        b.classList.toggle('sel', b.dataset.tab === tab);
        b.setAttribute('aria-selected', b.dataset.tab === tab);
    });
    const badge = $('ordersBadge');
    badge.textContent = n ? String(n) : '';
    badge.hidden = !n;
    const toolBadge = $('toolsBadge');
    const canTool = TOOLS.some((t) => { const i = toolInfo(t.skill); return !i.max && skillLevel(t.skill) >= i.needLevel && state.coins >= i.cost; });
    toolBadge.hidden = !canTool;
    const fs = festivalStatus();
    const canVillage = BUILDINGS.some((b) => { const x = buildingStatus(b); return x.open && !x.built && x.itemsDone && state.coins >= b.coins; }) || (fs && fs.ready);
    $('villageBadge').hidden = !canVillage;
    const g = readyGoals().length;
    $('goalsBadge').textContent = g ? String(g) : '';
    $('goalsBadge').hidden = !g;
}

function renderView() { morph($('view'), VIEWS[tab]()); }

function renderAll() {
    renderTop();
    renderWork();
    renderView();
    renderTabs();
}

function selectTab(t) {
    if (!VIEWS[t]) return;
    tab = t;
    renderView();
    renderTabs();
    $('view').scrollTop = 0;
}

// ---------- 持ち物の詳しい画面 ----------
let itemDialogId = null;
function openItem(id) {
    itemDialogId = id;
    renderItemDialog();
    openDialog($('itemDialog'));
}
function masteryLine(a) {
    const L = masteryLevel(a.id), p = masteryProgress(a.id);
    return `<h3 class="sub">熟練</h3><div class="mastery-box"><div class="goal">${icon('star')}<span>熟練 ${L}・速さ +${Math.round(MASTERY_SPEED * L * 100)}%</span><b>${p.need ? `次まで ${fmt(p.need - p.into)} 回` : '最高'}</b></div>${bar(p.ratio, 'thin')}</div>`;
}

function renderItemDialog() {
    const id = itemDialogId;
    const it = ITEM_BY_ID[id];
    const n = have(id);
    const maker = MAKER_OF[id];
    const uses = ACTIONS.filter((a) => a.in[id]);
    const html = `<div class="dlg-head"><h2>${esc(it.name)}</h2><button class="icon-btn" data-act="close" aria-label="閉じる">${icon('close')}</button></div>
    <div class="dlg-body">
        <div class="item-top">${itemArt(id, 'lg')}<div><p>${esc(it.desc)}</p><p class="muted">${KIND_NAME[it.kind]}・売値 ${coins(sellPrice(id))}</p><p>持っている数 <b>${fmt(n)}</b></p></div></div>
        ${maker ? `<h3 class="sub">手に入れ方</h3><p class="muted">${icon(SKILL_BY_ID[maker.skill].icon)}${esc(SKILL_BY_ID[maker.skill].name)} Lv ${maker.level}${maker.area ? `・${esc(AREAS.find((a) => a.id === maker.area).name)}` : ''}</p>${masteryLine(maker)}` : ''}
        ${uses.length ? `<h3 class="sub">使い道</h3><div class="uses">${uses.map((a) => { const o = Object.keys(a.out)[0]; return `<span class="chip">${itemArt(o, 'sm')}<span>${esc(ITEM_BY_ID[o].name)}</span><small>${esc(SKILL_BY_ID[a.skill].name)}</small></span>`; }).join('')}</div>` : ''}
        ${n > 0 ? `<h3 class="sub">売る</h3><div class="sell">
            <button class="btn" data-act="sell" data-n="1">1つ ${coins(sellPrice(id))}</button>
            ${n >= 10 ? `<button class="btn" data-act="sell" data-n="10">10 ${coins(sellPrice(id) * 10)}</button>` : ''}
            <button class="btn primary" data-act="sell" data-n="${n}">全部 ${coins(sellPrice(id) * n)}</button></div>` : ''}
    </div>`;
    morph($('itemDialog'), html);
}

// ---------- 留守の間のまとめ ----------
function showAway(sec, log) {
    const capped = sec > offlineCap();
    const got = Object.entries(log.got);
    const xp = Object.entries(log.xp);
    const html = `<div class="dlg-head"><h2>おかえりなさい</h2><button class="icon-btn" data-act="close" aria-label="閉じる">${icon('close')}</button></div>
    <div class="dlg-body">
        <p>${fmtDur(sec)}のあいだ${capped ? `、そのうち ${fmtDur(offlineCap())}ぶん` : ''}作業が進みました。</p>
        ${log.done ? `<h3 class="sub">できた物</h3><div class="uses">${got.map(([id, n]) => itemChip(id, n)).join('')}</div>` : '<p class="muted">作業は進みませんでした。</p>'}
        ${xp.length ? `<h3 class="sub">経験</h3><ul class="plain">${xp.map(([s, n]) => `<li>${icon(SKILL_BY_ID[s].icon)}${esc(SKILL_BY_ID[s].name)} +${fmt(n)}</li>`).join('')}</ul>` : ''}
        ${log.levelUps.length ? `<h3 class="sub">レベルが上がった</h3><ul class="plain">${log.levelUps.filter((u, i, arr) => arr.findLastIndex((v) => v.skill === u.skill) === i).map((u) => `<li>${icon(SKILL_BY_ID[u.skill].icon)}${esc(SKILL_BY_ID[u.skill].name)} Lv ${u.level}</li>`).join('')}</ul>` : ''}
        ${log.orders ? `<p>${icon('scroll')}新しい依頼が ${log.orders} 件届いています。</p>` : ''}
        ${log.stopped ? `<p class="warn">材料がなくなったので、途中で手を止めました。</p>` : ''}
        <div class="dlg-foot"><button class="btn primary" data-act="close">続ける</button></div>
    </div>`;
    morph($('awayDialog'), html);
    openDialog($('awayDialog'));
}

// ---------- 設定 ----------
function renderSettings() {
    const t = state.settings.theme;
    const html = `<div class="dlg-head"><h2>設定</h2><button class="icon-btn" data-act="close" aria-label="閉じる">${icon('close')}</button></div>
    <div class="dlg-body">
        <h3 class="sub">明るさ</h3>
        <div class="seg">${[['auto', 'monitor', '端末に合わせる'], ['light', 'sun', 'ライト'], ['dark', 'moon', 'ダーク']].map(([v, ic, label]) => `<button class="${t === v ? 'sel' : ''}" data-act="theme" data-id="${v}" aria-pressed="${t === v}">${icon(ic)}<span>${label}</span></button>`).join('')}</div>
        ${syncSection()}
        <h3 class="sub">保存</h3>
        <p class="muted">自動で保存し、予備も残しています。ブラウザのデータを消すときは書き出してください。</p>
        <div class="btn-col">
            <button class="btn" data-act="export">${icon('download')}<span>ファイルに書き出す</span></button>
            <button class="btn" data-act="copycode">${icon('copy')}<span>セーブコードをコピー</span></button>
            <button class="btn" data-act="importfile">${icon('upload')}<span>書き出したファイルを読み込む</span></button>
        </div>
        <textarea id="codeInput" placeholder="セーブコードを貼り付け" rows="3"></textarea>
        <button class="btn" data-act="importcode">${icon('upload')}<span>セーブコードを読み込む</span></button>
        <h3 class="sub">最初から</h3>
        <button class="btn danger" data-act="reset">${icon('trash')}<span>すべて消して最初から遊ぶ</span></button>
    </div>`;
    morph($('settingsDialog'), html);
}

// ---------- 端末どうしの同期 ----------
let syncQr = false;
const SYNC_TEXT = { ok: 'ほかの端末とそろっています', busy: 'やりとりしています', error: 'つながりません。あとでもう一度送ります', auth: '合言葉が違います。つなぎ直してください', off: '' };
function syncSection() {
    if (!Sync.enabled()) {
        return `<h3 class="sub">スマホと PC で続ける</h3>
        <p class="muted">合言葉を入れると、ほかの端末と同じ記録で遊べます。つなぐためのリンクをそのまま貼っても入ります。</p>
        <div class="sync-row"><input id="syncKey" type="password" autocomplete="off" placeholder="合言葉"><button class="btn primary" data-act="syncconnect">${icon('cloud')}<span>つなぐ</span></button></div>`;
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
    return `<h3 class="sub">スマホと PC で続ける</h3>
        <p class="sync-st ${st}">${icon(st === 'error' || st === 'auth' ? 'cloudOff' : 'cloud')}<span>${SYNC_TEXT[st] || SYNC_TEXT.ok}</span></p>
        <div class="btn-col">
            <button class="btn" data-act="syncnow">${icon('refresh')}<span>いますぐそろえる</span></button>
            <button class="btn" data-act="syncqr">${icon('qr')}<span>${syncQr ? 'QR コードを閉じる' : 'ほかの端末をつなぐ'}</span></button>
            ${qr}
            <button class="btn" data-act="syncoff">${icon('close')}<span>同期をやめる</span></button>
        </div>`;
}

async function syncConnect(key) {
    key = Sync.extractKey(key || '');
    if (!key) { const el = $('syncKey'); if (el) el.focus(); return; }
    try {
        if (await Sync.connect(key)) toast('ほかの端末とつなぎました', 'good');
    } catch (e) {
        toast(e.status === 401 ? '合言葉が違います' : 'つながりませんでした', 'bad');
    }
    if ($('settingsDialog').open) renderSettings();
}

// どちらの記録で続けるか選ぶ画面
let syncPick = null;
function showSyncChoice({ local, remote, first }, done) {
    syncPick = done;
    const when = (t) => { if (!t) return ''; const d = new Date(t); return `${d.getMonth() + 1}月${d.getDate()}日 ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
    const card = (s, title, act, label) => `<div class="card pick">
        <h3>${title}</h3>
        ${s ? `<p class="pick-sum"><span>合計 Lv ${fmt(s.total)}</span>${coins(s.coins)}</p><p class="muted">${when(s.at)} に保存</p>` : '<p class="muted">読めませんでした</p>'}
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
    if (!confirm('いまの進み具合を、読み込んだもので置き換えます。よろしいですか？')) return;
    const backup = serialize();
    try {
        state = mergeState(JSON.parse(raw));
        state.lastTick = Date.now();
        saveGame();
        Sync.touch();
        applyTheme();
        renderAll();
        renderSettings();
        toast('読み込みました');
    } catch (e) {
        state = mergeState(JSON.parse(backup));
        toast('読み込めませんでした', 'bad');
    }
}

// ---------- 操作 ----------
function showLog(log) {
    log.levelUps.forEach((u) => {
        const unlocked = ACTIONS.filter((a) => a.skill === u.skill && a.level === u.level);
        const area = u.skill === 'gather' ? AREAS.find((a) => a.level === u.level) : null;
        let msg = `${icon(SKILL_BY_ID[u.skill].icon)}${esc(SKILL_BY_ID[u.skill].name)}が Lv ${u.level} になった`;
        if (area) msg += `<br>${esc(area.name)}へ行けるようになった`;
        else if (unlocked.length) msg += `<br>${unlocked.map((a) => esc(ITEM_BY_ID[Object.keys(a.out)[0]].name)).join('・')}を作れるようになった`;
        else if (TOOLS.find((t) => t.skill === u.skill) && toolNeedLevel(state.tools[u.skill]) === u.level) msg += `<br>${esc(TOOLS.find((t) => t.skill === u.skill).name)}を強くできるようになった`;
        toast(msg, 'good');
    });
    log.mastery.forEach((m) => {
        toast(`${icon('star')}${esc(ITEM_BY_ID[Object.keys(ACTION_BY_ID[m.id].out)[0]].name)}の熟練が ${m.level} になった<br>この作業が少し速くなった`, 'good');
    });
    if (log.stopped) toast('材料がなくなったので手を止めました', 'bad');
}

function onAct(btn) {
    const act = btn.dataset.act, id = btn.dataset.id;
    if (act === 'start') {
        const a = ACTION_BY_ID[id];
        if (state.current && state.current.id === id) { stopAction(); }
        else {
            const err = startAction(id);
            if (err) { toast(err === '材料が足りません' ? `材料が足りません<br>${Object.entries(a.in).filter(([i, n]) => have(i) < n).map(([i, n]) => `${esc(ITEM_BY_ID[i].name)} あと ${n - have(i)}`).join('・')}` : esc(err), 'bad'); return; }
        }
    } else if (act === 'stop') stopAction();
    else if (act === 'skill') { state.settings.skillTab = id; renderView(); $('view').scrollTop = 0; }
    else if (act === 'item') openItem(id);
    else if (act === 'story') {
        const s = claimStory();
        if (s) toast(`「${esc(s.title)}」をやり遂げた<br>${fmt(s.reward)} コインを受け取った`, 'good');
    } else if (act === 'deliver') {
        const r = deliverOrder(Number(id));
        if (typeof r === 'string') { toast(esc(r), 'bad'); return; }
        let msg = `${esc(r.order.giver)}に届けた<br>${fmt(r.order.coins)} コインを受け取った`;
        if (r.levelUp) msg += `<br>${esc(SKILL_BY_ID[r.order.skill].name)}が Lv ${r.levelUp} になった`;
        if (r.rankUp) msg += `<br>評判が上がって「${esc(REP_RANKS[r.rankUp].name)}」になった`;
        toast(msg, 'good');
    } else if (act === 'decline') declineOrder(Number(id));
    else if (act === 'daily') {
        const t = claimDaily(Number(id));
        if (t) toast(`日課を終えた<br>${fmt(t.reward)} コインを受け取った`, 'good');
    } else if (act === 'dailybonus') {
        const r = claimDailyBonus();
        if (r) toast(`今日の日課をすべて終えた<br>${fmt(r.coins)} コインを受け取った・${r.streak} 日目`, 'good');
    } else if (act === 'givebuild' || act === 'givefest') {
        const item = btn.dataset.item;
        const n = act === 'givebuild' ? giveToBuilding(id, item) : giveToFestival(item);
        if (n) toast(`${esc(ITEM_BY_ID[item].name)}を ${fmt(n)} つ納めた`);
    } else if (act === 'build') {
        const err = build(id);
        if (err) { toast(esc(err), 'bad'); return; }
        const b = BUILDING_BY_ID[id];
        toast(`${esc(b.name)}が建った<br>${esc(bonusText(b))}`, 'good');
    } else if (act === 'festival') {
        const f = holdFestival();
        if (f) toast(`第 ${fmt(f.n)} 回の祭りを開いた<br>${fmt(f.reward)} コインを受け取り、作業が少し速くなった`, 'good');
    } else if (act === 'goal') {
        const g = claimGoal(id);
        if (g) toast(`目標「${esc(g.title)}」を達成<br>${fmt(g.reward)} コインを受け取った`, 'good');
    }
    else if (act === 'tool') {
        const err = buyTool(id);
        if (err) { toast(esc(err), 'bad'); return; }
        toast(`${esc(TOOLS.find((t) => t.skill === id).name)}を強くした`, 'good');
    }
    saveGame();
    Sync.touch();
    renderAll();
}

function onDialogAct(btn, dialog) {
    const act = btn.dataset.act;
    if (act === 'close') { dialog.close(); return; }
    if (act === 'sell') {
        const g = sellItem(itemDialogId, Number(btn.dataset.n));
        if (g) toast(`${fmt(g)} コインで売った`);
        saveGame();
        Sync.touch();
        if (have(itemDialogId) <= 0) dialog.close(); else renderItemDialog();
        renderAll();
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
let lastViewAt = 0;
function tick() {
    if (!state || resetting || Sync.holding) return;
    const now = Date.now();
    const dt = (now - state.lastTick) / 1000;
    state.lastTick = now;
    if (dt <= 0) return;
    if (dt > 5) {
        // 裏に回っていた・止まっていた分をまとめて進める
        const log = advance(dt);
        if (dt >= AWAY_REPORT_SEC) showAway(dt, log); else showLog(log);
        saveGame();
        renderAll();
        return;
    }
    const log = advance(dt);
    showLog(log);
    if (state.daily && state.daily.day !== dayKey()) { ensureDaily(); lastViewAt = 0; }
    renderTop();
    renderWork();
    if (log.done || log.orders || log.stopped || now - lastViewAt > 500) {
        lastViewAt = now;
        renderView();
        renderTabs();
        if ($('itemDialog').open && log.done) renderItemDialog();
    }
}

// 作業中のカードを叩く
function onBoost() {
    const log = boost();
    if (!log) return;
    Sync.touch();
    const w = $('work');
    w.classList.remove('bump'); void w.offsetWidth; w.classList.add('bump');
    showLog(log);
    renderWork();
    if (log.done) { renderTop(); renderView(); renderTabs(); }
}

// ---------- 起動 ----------
function bindEvents() {
    document.querySelectorAll('[data-icon]').forEach((el) => { el.innerHTML = icon(el.dataset.icon); });
    document.querySelector('.tabs').addEventListener('click', (e) => {
        const b = e.target.closest('button[data-tab]');
        if (b) selectTab(b.dataset.tab);
    });
    $('view').addEventListener('click', (e) => {
        const b = e.target.closest('[data-act]');
        if (b && !b.disabled) onAct(b);
    });
    const work = $('work');
    work.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        if (e.target.closest('[data-act]')) return;
        onBoost();
    });
    work.addEventListener('click', (e) => {
        const b = e.target.closest('[data-act]');
        if (b) onAct(b);
    });
    work.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', (e) => {
        if (e.code !== 'Space') return;
        if (e.target && (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT')) return;
        e.preventDefault();
        if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
        if (!e.repeat && !document.querySelector('dialog[open]')) onBoost();
    });
    window.addEventListener('keyup', (e) => {
        if (e.code !== 'Space') return;
        if (e.target && (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT')) return;
        e.preventDefault();
    });
    ['itemDialog', 'awayDialog', 'settingsDialog', 'syncDialog'].forEach((id) => {
        const d = $(id);
        setupDialog(d);
        d.addEventListener('click', (e) => {
            const b = e.target.closest('[data-act]');
            if (b && !b.disabled) onDialogAct(b, d);
        });
    });
    $('settingsBtn').addEventListener('click', () => { renderSettings(); openDialog($('settingsDialog')); });
    $('syncDialog').addEventListener('close', () => endSyncChoice(null));
    $('settingsDialog').addEventListener('close', () => { syncQr = false; });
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
    // 同期しているときは、先にほかの端末の続きを読む
    const linkKey = Sync.takeLinkKey();
    if (Sync.enabled()) await Sync.pull();
    // 閉じていた間の分を進める
    let log = null;
    const awaySec = Math.max(0, (Date.now() - state.lastTick) / 1000);
    if (awaySec > 3) { log = advance(awaySec); state.lastTick = Date.now(); }
    if (!state.orders.length && state.orderTimer > 20 && state.stats.actions === 0) state.orderTimer = 20;
    ensureDaily();
    ensureFestival();
    renderAll();
    if (r.source === 'idb' || r.source === 'backup') toast('予備から戻しました');
    if (r.corrupt && r.source === 'none') toast('セーブが読めなかったので、最初から始めます', 'bad');
    if (log && awaySec >= AWAY_REPORT_SEC) showAway(awaySec, log);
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
