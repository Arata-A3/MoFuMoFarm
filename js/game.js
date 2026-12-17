// ゲームの中身: 状態・作業の進め方・依頼・道具・保存
'use strict';

const APP_VERSION = '1.0';
const SAVE_VERSION = 1;
const BOOST_SEC = 0.15;      // 作業のカードを 1 回叩くと進む秒数
const BOOST_GAP_MS = 90;     // 叩いた回数として数える最短の間隔
const AWAY_REPORT_SEC = 60;  // これより長く離れていたら、留守の間のまとめを出す

let state = null;
let resetting = false;

function makeDefault() {
    return {
        saveVersion: SAVE_VERSION,
        appVersion: APP_VERSION,
        coins: 0,
        rep: 0,
        skills: Object.fromEntries(SKILLS.map((s) => [s.id, { xp: 0 }])),
        tools: Object.fromEntries(SKILLS.map((s) => [s.id, 0])),
        inv: {},
        seen: {},
        current: null,              // { id, progress }
        orders: [],                 // { id, giver, item, qty, coins, rep, xp }
        orderTimer: 20,             // 次の依頼が届くまでの秒数
        orderSeq: 0,
        story: 0,                   // 村の頼みごとの何番目か
        stats: { made: {}, ordersDone: 0, coinsEarned: 0, actions: 0, boosts: 0, playSec: 0, started: Date.now() },
        settings: { theme: 'auto', skillTab: 'gather' },
        lastTick: Date.now(),
    };
}

// ---------- レベル ----------

function levelFromXp(xp) {
    let lo = 1, hi = MAX_LEVEL;
    while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (XP_TOTAL[mid] <= xp) lo = mid; else hi = mid - 1;
    }
    return lo;
}
const skillLevel = (id) => levelFromXp(state.skills[id].xp);
const totalLevel = () => SKILLS.reduce((s, k) => s + skillLevel(k.id), 0);

// 今のレベルの中での進み具合 { into, need, ratio }
function levelProgress(id) {
    const xp = state.skills[id].xp, L = levelFromXp(xp);
    if (L >= MAX_LEVEL) return { into: 0, need: 0, ratio: 1 };
    const into = xp - XP_TOTAL[L], need = XP_TOTAL[L + 1] - XP_TOTAL[L];
    return { into, need, ratio: into / need };
}

function repRank(rep = state.rep) {
    let r = 0;
    REP_RANKS.forEach((k, i) => { if (rep >= k.rep) r = i; });
    return r;
}
const orderSlots = () => 3 + (repRank() >= 3 ? 1 : 0) + (repRank() >= 5 ? 1 : 0);

// ---------- 持ち物 ----------

const have = (id) => state.inv[id] || 0;
function addItem(id, n) {
    state.inv[id] = have(id) + n;
    if (n > 0) state.seen[id] = true;
    if (state.inv[id] <= 0) delete state.inv[id];
}

// ---------- 作業 ----------

const actionTime = (a) => a.time / (1 + TOOL_SPEED * state.tools[a.skill]);
const doubleChance = (skill) => TOOL_DOUBLE * state.tools[skill];
const isUnlocked = (a) => skillLevel(a.skill) >= a.level;
const hasInputs = (a) => Object.entries(a.in).every(([id, n]) => have(id) >= n);

// 作業を始める。始められないときは理由を返す
function startAction(id) {
    const a = ACTION_BY_ID[id];
    if (!a) return '作業が見つかりません';
    if (!isUnlocked(a)) return `${SKILL_BY_ID[a.skill].name} Lv ${a.level} で解放されます`;
    if (!hasInputs(a)) return '材料が足りません';
    if (state.current && state.current.id === id) return null;
    state.current = { id, progress: 0 };
    return null;
}
function stopAction() { state.current = null; }

// 1 回ぶん仕上げる。log に結果を足す。経験の前後のレベルも記録する
function completeOnce(a, log) {
    Object.entries(a.in).forEach(([id, n]) => { addItem(id, -n); log.used[id] = (log.used[id] || 0) + n; });
    const mult = Math.random() < doubleChance(a.skill) ? 2 : 1;
    Object.entries(a.out).forEach(([id, n]) => {
        const got = n * mult;
        addItem(id, got);
        log.got[id] = (log.got[id] || 0) + got;
        state.stats.made[id] = (state.stats.made[id] || 0) + got;
    });
    if (mult > 1) log.doubles++;
    const before = skillLevel(a.skill);
    state.skills[a.skill].xp += a.xp;
    log.xp[a.skill] = (log.xp[a.skill] || 0) + a.xp;
    const after = skillLevel(a.skill);
    if (after > before) log.levelUps.push({ skill: a.skill, level: after });
    state.stats.actions++;
    log.done++;
}

const newLog = () => ({ got: {}, used: {}, xp: {}, levelUps: [], done: 0, doubles: 0, stopped: null, orders: 0 });

// 作業を sec 秒ぶん進める
function advanceAction(sec, log) {
    let t = sec;
    let guard = 0;
    while (state.current && t > 0 && guard++ < 200000) {
        const a = ACTION_BY_ID[state.current.id];
        if (!a) { state.current = null; break; }
        if (!hasInputs(a)) { log.stopped = a.id; state.current = null; break; }
        const need = actionTime(a) - state.current.progress;
        if (t >= need) {
            t -= need;
            state.current.progress = 0;
            completeOnce(a, log);
            if (!hasInputs(a)) { log.stopped = a.id; state.current = null; }
        } else {
            state.current.progress += t;
            t = 0;
        }
    }
}

// 依頼の届く時間を進める
function advanceOrders(sec, log) {
    state.orderTimer -= sec;
    let guard = 0;
    while (state.orderTimer <= 0 && guard++ < 50) {
        if (state.orders.length < orderSlots()) {
            const o = makeOrder();
            if (o) { state.orders.push(o); log.orders++; }
            state.orderTimer += ORDER_INTERVAL;
        } else {
            state.orderTimer = ORDER_INTERVAL;
        }
    }
}

function advance(sec, log = newLog()) {
    sec = Math.max(0, Math.min(sec, OFFLINE_CAP));
    advanceAction(sec, log);
    advanceOrders(sec, log);
    state.stats.playSec += sec;
    return log;
}

// 作業のカードを叩く: 少し早く進む
let lastBoostAt = 0;
function boost(now = performance.now()) {
    if (!state.current) return null;
    if (now - lastBoostAt < BOOST_GAP_MS) return null;
    lastBoostAt = now;
    state.stats.boosts++;
    const log = newLog();
    advanceAction(BOOST_SEC, log);
    return log;
}

// ---------- 依頼 ----------

// 依頼に出る品: 作れる品のうち、新しいものほど出やすい
function orderCandidates() {
    const list = [];
    ACTIONS.forEach((a) => {
        if (!isUnlocked(a)) return;
        const id = Object.keys(a.out)[0];
        list.push({ id, weight: (a.skill === 'gather' ? 0.6 : 1) * (1 + a.level / 10) });
    });
    return list;
}

function makeOrder() {
    const cands = orderCandidates();
    if (!cands.length) return null;
    const sum = cands.reduce((s, c) => s + c.weight, 0);
    let r = Math.random() * sum, pick = cands[0];
    for (const c of cands) { r -= c.weight; if (r <= 0) { pick = c; break; } }
    const item = ITEM_BY_ID[pick.id];
    const qty = Math.max(1, Math.min(20, Math.round((6 + Math.random() * 10) / (1 + item.value / 25))));
    const maker = MAKER_OF[item.id];
    const rank = repRank();
    const giver = GIVERS[Math.floor(Math.random() * GIVERS.length)];
    return {
        id: ++state.orderSeq,
        giver,
        item: item.id,
        qty,
        coins: Math.ceil(item.value * qty * (1.6 + rank * REP_BONUS)),
        rep: 1 + Math.floor(item.value * qty / 150),
        xp: Math.round(maker.xp * qty * 0.5),
        skill: maker.skill,
    };
}

function deliverOrder(orderId) {
    const i = state.orders.findIndex((o) => o.id === orderId);
    if (i < 0) return '依頼が見つかりません';
    const o = state.orders[i];
    if (have(o.item) < o.qty) return '品が足りません';
    addItem(o.item, -o.qty);
    state.coins += o.coins;
    state.stats.coinsEarned += o.coins;
    const rankBefore = repRank();
    state.rep += o.rep;
    const before = skillLevel(o.skill);
    state.skills[o.skill].xp += o.xp;
    state.orders.splice(i, 1);
    state.stats.ordersDone++;
    return { order: o, levelUp: skillLevel(o.skill) > before ? skillLevel(o.skill) : 0, rankUp: repRank() > rankBefore ? repRank() : 0 };
}

function declineOrder(orderId) {
    const i = state.orders.findIndex((o) => o.id === orderId);
    if (i >= 0) state.orders.splice(i, 1);
}

// ---------- 村の頼みごと ----------

function storyStatus() {
    const s = STORY[state.story];
    if (!s) return null;
    const g = s.goal;
    let now = 0, need = 0;
    if (g.type === 'deliver') { now = have(g.item); need = g.qty; }
    if (g.type === 'level') { now = skillLevel(g.skill); need = g.level; }
    if (g.type === 'orders') { now = state.stats.ordersDone; need = g.n; }
    return { step: s, now: Math.min(now, need), need, ready: now >= need };
}

function claimStory() {
    const st = storyStatus();
    if (!st || !st.ready) return null;
    const g = st.step.goal;
    if (g.type === 'deliver') addItem(g.item, -g.qty);
    state.coins += st.step.reward;
    state.stats.coinsEarned += st.step.reward;
    state.rep += 2;
    state.story++;
    return st.step;
}

// ---------- 売る・道具 ----------

function sellItem(id, n) {
    n = Math.min(n, have(id));
    if (n <= 0) return 0;
    const gain = ITEM_BY_ID[id].value * n;
    addItem(id, -n);
    state.coins += gain;
    state.stats.coinsEarned += gain;
    return gain;
}

function toolInfo(skill) {
    const lv = state.tools[skill];
    return { lv, max: lv >= TOOL_MAX, cost: toolCost(lv), needLevel: toolNeedLevel(lv) };
}

function buyTool(skill) {
    const t = toolInfo(skill);
    if (t.max) return '最後まで強くしてあります';
    if (skillLevel(skill) < t.needLevel) return `${SKILL_BY_ID[skill].name} Lv ${t.needLevel} から強くできます`;
    if (state.coins < t.cost) return 'コインが足りません';
    state.coins -= t.cost;
    state.tools[skill]++;
    return null;
}

// ---------- 保存 ----------

function serialize() {
    state.appVersion = APP_VERSION;
    state.saveVersion = SAVE_VERSION;
    return JSON.stringify(state);
}

function saveGame() {
    if (resetting || !state) return false;
    state.lastTick = Date.now();
    return SaveStore.save(serialize());
}

const num = (v, d = 0) => (typeof v === 'number' && isFinite(v) && v >= 0 ? v : d);

// 読み込んだ中身を初期値と合わせ、型をそろえる
function mergeState(p) {
    const s = makeDefault();
    if (!p || typeof p !== 'object') return s;
    s.coins = Math.floor(num(p.coins));
    s.rep = Math.floor(num(p.rep));
    SKILLS.forEach((k) => {
        s.skills[k.id].xp = Math.floor(num(p.skills && p.skills[k.id] && p.skills[k.id].xp));
        s.tools[k.id] = Math.min(TOOL_MAX, Math.floor(num(p.tools && p.tools[k.id])));
    });
    if (p.inv && typeof p.inv === 'object') Object.entries(p.inv).forEach(([id, n]) => { if (ITEM_BY_ID[id] && num(n) > 0) s.inv[id] = Math.floor(n); });
    if (p.seen && typeof p.seen === 'object') Object.keys(p.seen).forEach((id) => { if (ITEM_BY_ID[id]) s.seen[id] = true; });
    Object.keys(s.inv).forEach((id) => { s.seen[id] = true; });
    if (p.current && ACTION_BY_ID[p.current.id]) s.current = { id: p.current.id, progress: num(p.current.progress) };
    if (Array.isArray(p.orders)) s.orders = p.orders.filter((o) => o && ITEM_BY_ID[o.item] && MAKER_OF[o.item] && num(o.qty) > 0).map((o) => ({ ...o, skill: MAKER_OF[o.item].skill }));
    s.orderTimer = num(p.orderTimer, s.orderTimer);
    s.orderSeq = Math.floor(num(p.orderSeq));
    s.story = Math.min(STORY.length, Math.floor(num(p.story)));
    if (p.stats && typeof p.stats === 'object') {
        ['ordersDone', 'coinsEarned', 'actions', 'boosts', 'playSec'].forEach((k) => { s.stats[k] = num(p.stats[k]); });
        s.stats.started = num(p.stats.started, s.stats.started);
        if (p.stats.made && typeof p.stats.made === 'object') Object.entries(p.stats.made).forEach(([id, n]) => { if (ITEM_BY_ID[id]) s.stats.made[id] = num(n); });
    }
    if (p.settings && typeof p.settings === 'object') {
        if (['auto', 'light', 'dark'].includes(p.settings.theme)) s.settings.theme = p.settings.theme;
        if (SKILL_BY_ID[p.settings.skillTab]) s.settings.skillTab = p.settings.skillTab;
    }
    s.lastTick = num(p.lastTick, Date.now());
    s.appVersion = typeof p.appVersion === 'string' ? p.appVersion : APP_VERSION;
    return s;
}

// 読み込み。返り値: { source, awaySec, prevVersion }
async function loadGame() {
    const r = await SaveStore.load();
    if (r.corruptRaw) SaveStore.keepCorrupt(r.corruptRaw);
    if (!r.raw) { state = makeDefault(); return { source: r.source, awaySec: 0, corrupt: !!r.corruptRaw }; }
    const p = JSON.parse(r.raw);
    state = mergeState(p);
    const prevVersion = state.appVersion;
    if (prevVersion !== APP_VERSION) SaveStore.keepPreUpdate(r.raw);
    const awaySec = Math.max(0, (Date.now() - state.lastTick) / 1000);
    return { source: r.source, awaySec, prevVersion, corrupt: !!r.corruptRaw };
}

async function resetGame() {
    resetting = true;
    await SaveStore.clearAll();
}
