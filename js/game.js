// ゲームの中身: 状態・作業の進め方・依頼・道具・保存
'use strict';

const APP_VERSION = '1.2';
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
        mastery: {},                // 作業ごとの回数
        built: {},                  // 建てた物 { id: true }
        building: {},               // 建てている途中で納めた品 { 建物: { 品: 数 } }
        festival: null,             // { n: 何回目, need: { 品: 数 }, given: { 品: 数 } }
        festivals: 0,               // 開いた回数
        daily: null,                // { day, tasks: [{ type, ..., base, need, claimed }], bonus }
        streak: 0,                  // 日課を続けた日数
        streakDay: '',              // 最後に日課を全部終えた日
        goals: {},                  // 受け取った目標 { id: true }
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
const orderSlots = () => 3 + (repRank() >= 3 ? 1 : 0) + (repRank() >= 5 ? 1 : 0) + villageBonus('slot');

// ---------- 村づくりの効き目 ----------

function villageBonus(type, skill) {
    let v = 0;
    BUILDINGS.forEach((b) => {
        if (!state.built[b.id] || b.bonus.type !== type) return;
        if (type === 'speed' && b.bonus.skill && b.bonus.skill !== skill) return;
        v += b.bonus.v;
    });
    return v;
}
const offlineCap = () => OFFLINE_CAP + villageBonus('offline');
const xpMult = () => 1 + villageBonus('xp');
const sellMult = () => 1 + villageBonus('sell');

// ---------- 熟練 ----------

const masteryCount = (id) => state.mastery[id] || 0;
function masteryLevel(id) {
    const n = masteryCount(id);
    let L = 0;
    while (L < MASTERY_STEPS.length && n >= MASTERY_STEPS[L]) L++;
    return L;
}
// 次の段までの { into, need, ratio }。最後まで上げたら need は 0
function masteryProgress(id) {
    const L = masteryLevel(id), n = masteryCount(id);
    if (L >= MASTERY_STEPS.length) return { into: 0, need: 0, ratio: 1 };
    const from = L ? MASTERY_STEPS[L - 1] : 0, to = MASTERY_STEPS[L];
    return { into: n - from, need: to - from, ratio: (n - from) / (to - from) };
}

// ---------- 持ち物 ----------

const have = (id) => state.inv[id] || 0;
function addItem(id, n) {
    state.inv[id] = have(id) + n;
    if (n > 0) state.seen[id] = true;
    if (state.inv[id] <= 0) delete state.inv[id];
}

// ---------- 作業 ----------

// 速さの倍率: 道具・熟練・村・祭り
const speedMult = (a) => 1 + TOOL_SPEED * state.tools[a.skill] + MASTERY_SPEED * masteryLevel(a.id) + villageBonus('speed', a.skill) + FESTIVAL_SPEED * state.festivals;
const actionTime = (a) => a.time / speedMult(a);
const doubleChance = (a) => TOOL_DOUBLE * state.tools[a.skill] + MASTERY_DOUBLE * masteryLevel(a.id);
const actionXp = (a) => Math.round(a.xp * xpMult());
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
    const mult = Math.random() < doubleChance(a) ? 2 : 1;
    Object.entries(a.out).forEach(([id, n]) => {
        const got = n * mult;
        addItem(id, got);
        log.got[id] = (log.got[id] || 0) + got;
        state.stats.made[id] = (state.stats.made[id] || 0) + got;
    });
    if (mult > 1) log.doubles++;
    const before = skillLevel(a.skill);
    const xp = actionXp(a);
    state.skills[a.skill].xp += xp;
    log.xp[a.skill] = (log.xp[a.skill] || 0) + xp;
    const after = skillLevel(a.skill);
    if (after > before) log.levelUps.push({ skill: a.skill, level: after });
    const mBefore = masteryLevel(a.id);
    state.mastery[a.id] = masteryCount(a.id) + 1;
    if (masteryLevel(a.id) > mBefore) log.mastery.push({ id: a.id, level: masteryLevel(a.id) });
    state.stats.actions++;
    log.done++;
}

const newLog = () => ({ got: {}, used: {}, xp: {}, levelUps: [], mastery: [], done: 0, doubles: 0, stopped: null, orders: 0 });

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
    sec = Math.max(0, Math.min(sec, offlineCap()));
    advanceAction(sec, log);
    advanceOrders(sec, log);
    state.stats.playSec += sec;
    return log;
}

// 作業のカードを叩く: 少し早く進む
let lastBoostAt = -Infinity;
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
        coins: Math.ceil(item.value * qty * (1.6 + rank * REP_BONUS + villageBonus('reward'))),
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

const sellPrice = (id) => Math.ceil(ITEM_BY_ID[id].value * sellMult());

function sellItem(id, n) {
    n = Math.min(n, have(id));
    if (n <= 0) return 0;
    const gain = sellPrice(id) * n;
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

// ---------- 村づくり ----------

const builtCount = () => BUILDINGS.filter((b) => state.built[b.id]).length;

function buildingStatus(b) {
    const given = state.building[b.id] || {};
    const rows = Object.entries(b.need).map(([id, n]) => ({ id, need: n, given: Math.min(n, given[id] || 0) }));
    return {
        open: totalLevel() >= b.total,
        built: !!state.built[b.id],
        rows,
        itemsDone: rows.every((r) => r.given >= r.need),
    };
}

// 品を納める。納めた数を返す
function giveToBuilding(bid, item) {
    const b = BUILDING_BY_ID[bid];
    if (!b || state.built[bid] || !b.need[item] || totalLevel() < b.total) return 0;
    const g = state.building[bid] || (state.building[bid] = {});
    const n = Math.min(have(item), b.need[item] - (g[item] || 0));
    if (n <= 0) return 0;
    addItem(item, -n);
    g[item] = (g[item] || 0) + n;
    return n;
}

function build(bid) {
    const b = BUILDING_BY_ID[bid];
    if (!b) return '建物が見つかりません';
    const st = buildingStatus(b);
    if (st.built) return 'もう建っています';
    if (!st.open) return `合計のレベル ${b.total} から建てられます`;
    if (!st.itemsDone) return '品が足りません';
    if (state.coins < b.coins) return 'コインが足りません';
    state.coins -= b.coins;
    state.built[bid] = true;
    delete state.building[bid];
    ensureFestival();
    return null;
}

// ---------- ふわふわ祭り ----------

const festivalOpen = () => builtCount() >= 1;

function makeFestival(n) {
    const cands = [];
    ACTIONS.forEach((a) => { if (isUnlocked(a)) cands.push(Object.keys(a.out)[0]); });
    const pool = cands.slice(-12);
    const need = {};
    let guard = 0;
    while (Object.keys(need).length < Math.min(FESTIVAL_ITEMS, pool.length) && guard++ < 100) {
        const id = pool[Math.floor(Math.random() * pool.length)];
        if (need[id]) continue;
        need[id] = Math.max(2, Math.min(300, Math.ceil(250 * (1 + 0.25 * n) / ITEM_BY_ID[id].value)));
    }
    const value = Object.entries(need).reduce((t, [id, q]) => t + ITEM_BY_ID[id].value * q, 0);
    return { n, need, given: {}, reward: Math.round(value * 1.5) };
}

function ensureFestival() {
    if (!state.festival && festivalOpen()) state.festival = makeFestival(state.festivals + 1);
}

function festivalStatus() {
    const f = state.festival;
    if (!f) return null;
    const rows = Object.entries(f.need).map(([id, n]) => ({ id, need: n, given: Math.min(n, f.given[id] || 0) }));
    return { f, rows, ready: rows.every((r) => r.given >= r.need) };
}

function giveToFestival(item) {
    const f = state.festival;
    if (!f || !f.need[item]) return 0;
    const n = Math.min(have(item), f.need[item] - (f.given[item] || 0));
    if (n <= 0) return 0;
    addItem(item, -n);
    f.given[item] = (f.given[item] || 0) + n;
    return n;
}

function holdFestival() {
    const st = festivalStatus();
    if (!st || !st.ready) return null;
    state.festivals++;
    state.coins += st.f.reward;
    state.stats.coinsEarned += st.f.reward;
    state.festival = makeFestival(state.festivals + 1);
    return st.f;
}

// ---------- 日課 ----------

function dayKey(d = new Date()) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function prevDayKey() { const d = new Date(); d.setDate(d.getDate() - 1); return dayKey(d); }

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

function makeDaily() {
    const tl = totalLevel();
    const reward = 30 + tl * 6;
    const opened = ACTIONS.filter(isUnlocked);
    const crafts = opened.filter((a) => a.skill !== 'gather');
    const makeA = pick(crafts.length ? crafts.slice(-8) : opened);
    const makeId = Object.keys(makeA.out)[0];
    const others = SKILLS.filter((k) => k.id !== makeA.skill);
    const xpSkill = pick(others).id;
    const best = opened.filter((a) => a.skill === xpSkill).pop();
    const tasks = [
        { type: 'make', item: makeId, need: Math.max(3, Math.min(60, Math.round(150 / makeA.time))), base: state.stats.made[makeId] || 0 },
        { type: 'xp', skill: xpSkill, need: Math.round((best ? actionXp(best) : 10) * 40), base: state.skills[xpSkill].xp },
        { type: 'orders', need: 2 + (repRank() >= 3 ? 1 : 0), base: state.stats.ordersDone },
    ].map((t) => ({ ...t, reward, claimed: false }));
    return { day: dayKey(), tasks, bonus: false };
}

function ensureDaily() {
    if (!state.daily || state.daily.day !== dayKey()) state.daily = makeDaily();
}

function dailyNow(t) {
    if (t.type === 'make') return (state.stats.made[t.item] || 0) - t.base;
    if (t.type === 'xp') return state.skills[t.skill].xp - t.base;
    return state.stats.ordersDone - t.base;
}
function dailyStatus(t) {
    const now = Math.max(0, Math.min(t.need, dailyNow(t)));
    return { now, ready: now >= t.need };
}

// 続けている日数: 昨日か今日に全部終えていれば続いている
const streakNow = () => (state.streakDay === dayKey() || state.streakDay === prevDayKey() ? state.streak : 0);
const dailyBonusCoins = (streak) => Math.round((100 + totalLevel() * 15) * (1 + Math.min(streak, STREAK_MAX) * 0.25));

function claimDaily(i) {
    ensureDaily();
    const t = state.daily.tasks[i];
    if (!t || t.claimed || !dailyStatus(t).ready) return null;
    t.claimed = true;
    state.coins += t.reward;
    state.stats.coinsEarned += t.reward;
    state.rep += 1;
    return t;
}

// 3 つとも受け取ったら、おまけを受け取れる
function claimDailyBonus() {
    ensureDaily();
    const d = state.daily;
    if (d.bonus || !d.tasks.every((t) => t.claimed)) return null;
    d.bonus = true;
    state.streak = state.streakDay === prevDayKey() ? state.streak + 1 : 1;
    state.streakDay = dayKey();
    const c = dailyBonusCoins(state.streak);
    state.coins += c;
    state.stats.coinsEarned += c;
    state.rep += 2;
    return { coins: c, streak: state.streak };
}

// ---------- 目標 ----------

function goalValue(g) {
    switch (g.kind) {
        case 'total': return totalLevel();
        case 'skill': return skillLevel(g.skill);
        case 'orders': return state.stats.ordersDone;
        case 'coins': return state.stats.coinsEarned;
        case 'actions': return state.stats.actions;
        case 'seen': return ITEMS.filter((i) => state.seen[i.id]).length;
        case 'mastery': return ACTIONS.filter((a) => masteryLevel(a.id) >= 5).length;
        case 'built': return builtCount();
        case 'festival': return state.festivals;
        case 'streak': return state.streak;
        default: return 0;
    }
}
const goalReady = (g) => !state.goals[g.id] && goalValue(g) >= g.n;
const readyGoals = () => GOALS.filter(goalReady);

function claimGoal(id) {
    const g = GOAL_BY_ID[id];
    if (!g || !goalReady(g)) return null;
    state.goals[id] = true;
    state.coins += g.reward;
    state.stats.coinsEarned += g.reward;
    return g;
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
    const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
    Object.entries(obj(p.mastery)).forEach(([id, n]) => { if (ACTION_BY_ID[id] && num(n) > 0) s.mastery[id] = Math.floor(n); });
    Object.keys(obj(p.built)).forEach((id) => { if (BUILDING_BY_ID[id]) s.built[id] = true; });
    Object.entries(obj(p.building)).forEach(([bid, g]) => {
        const b = BUILDING_BY_ID[bid];
        if (!b || s.built[bid]) return;
        const out = {};
        Object.entries(obj(g)).forEach(([id, n]) => { if (b.need[id] && num(n) > 0) out[id] = Math.min(b.need[id], Math.floor(n)); });
        s.building[bid] = out;
    });
    s.festivals = Math.floor(num(p.festivals));
    if (p.festival && typeof p.festival === 'object') {
        const need = {}, given = {};
        Object.entries(obj(p.festival.need)).forEach(([id, n]) => { if (ITEM_BY_ID[id] && num(n) > 0) need[id] = Math.floor(n); });
        Object.entries(obj(p.festival.given)).forEach(([id, n]) => { if (need[id] && num(n) > 0) given[id] = Math.min(need[id], Math.floor(n)); });
        if (Object.keys(need).length) s.festival = { n: Math.floor(num(p.festival.n, s.festivals + 1)), need, given, reward: Math.floor(num(p.festival.reward)) };
    }
    if (p.daily && typeof p.daily === 'object' && typeof p.daily.day === 'string' && Array.isArray(p.daily.tasks)) {
        const tasks = p.daily.tasks.filter((t) => t && (t.type === 'orders' || (t.type === 'make' && ITEM_BY_ID[t.item]) || (t.type === 'xp' && SKILL_BY_ID[t.skill])))
            .map((t) => ({ type: t.type, item: t.item, skill: t.skill, need: Math.max(1, Math.floor(num(t.need, 1))), base: num(t.base), reward: Math.floor(num(t.reward)), claimed: !!t.claimed }));
        if (tasks.length) s.daily = { day: p.daily.day, tasks, bonus: !!p.daily.bonus };
    }
    s.streak = Math.floor(num(p.streak));
    s.streakDay = typeof p.streakDay === 'string' ? p.streakDay : '';
    Object.keys(obj(p.goals)).forEach((id) => { if (GOAL_BY_ID[id]) s.goals[id] = true; });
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
