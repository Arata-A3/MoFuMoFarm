// ゲームの中身: 状態・戦い・落とし物・レイド・武器の強化・保存
'use strict';

const APP_VERSION = '3.46';
const SAVE_VERSION = 2;
const AUTO_MS = 600;           // オートで 1 回動くまでの間
const AUTO_CATCHUP = 6000;     // 裏に回っていた分をまとめて動かす上限の回数
const LOG_MAX = 40;
const NAME_MAX = 12;           // 探索者の名前の長さの上限
// 名前を整える: 前後の空白と改行を除き、長さをそろえる
const cleanName = (v) => (typeof v === 'string' ? [...v.replace(/\s+/g, ' ').trim()].slice(0, NAME_MAX).join('') : '');
const heroName = () => state.name || 'あなた';

let state = null;
let resetting = false;
let battle = null;       // いまの戦い（保存しない）
let session = null;      // 同じクエストを続けて回した分のまとめ
const pendingStory = []; // まだ見せていない物語
const events = [];       // 画面に知らせること（勝った・負けた）

const rnd = (a, b) => a + Math.random() * (b - a);
const rndInt = (a, b) => Math.floor(rnd(a, b + 1));
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const chance = (p) => Math.random() < p;

function makeDefault() {
    const s = {
        saveVersion: SAVE_VERSION,
        appVersion: APP_VERSION,
        lv: 1, exp: 0, yen: 0, hrank: 0, rankF: true, slots: SLOT_MIN, meds: 0, debt: 0, insured: false, hurtAt: 0,
        inv: {},
        weapons: [], wseq: 0,
        dex: {},
        grids: Array.from({ length: GRID_SETS }, () => ({ main: null, subs: [] })), grid: 0,
        abil: { slash: 1 }, equip: ['slash'],
        armors: {}, armor: null, charms: {}, charm: null,
        board: {}, mpBonus: 0,
        cleared: GATES.map(() => 0), deepMax: 0, train: {}, arena: 0,
        runs: GATES.map(() => 0), bounty: null, bountyNext: 0, bountyLast: -1, bountyKills: {},
        sel: { kind: 'gate', g: 0, f: 1 },
        raids: [], raidSeq: 0,
        offers: [], offerSeq: 0,
        auto: false, hero: '', name: '',
        story: {},
        goals: {},
        chat: {},
        stats: { kills: 0, stages: 0, raids: 0, rare: 0, sold: 0, vaults: 0, bounties: 0, playSec: 0, started: Date.now() },
        settings: { theme: 'auto' },
        lastTick: Date.now(),
    };
    const w = newWeapon(s, STARTER_WEAPON);
    s.grids[0].main = w.uid;
    return s;
}

// ---------- 持ち物 ----------
const have = (id) => state.inv[id] || 0;
function addItem(id, n) {
    if (!n) return;
    state.inv[id] = (state.inv[id] || 0) + n;
    if (state.inv[id] <= 0) delete state.inv[id];
}
const canPay = (need, yen = 0) => state.yen >= yen && Object.entries(need).every(([id, n]) => have(id) >= n);
function pay(need, yen = 0) {
    state.yen -= yen;
    Object.entries(need).forEach(([id, n]) => addItem(id, -n));
}
// 買取の相場。日ごとに素材ごとに 70% から 140% の間で変わる
function dayKey(t = Date.now()) {
    const d = new Date(t);
    return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
}
function marketRate(id, t = Date.now()) {
    let h = dayKey(t) >>> 0;
    for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 2654435761) >>> 0;
    h = (h ^ (h >>> 15)) >>> 0; h = Math.imul(h, 2246822519) >>> 0; h = (h ^ (h >>> 13)) >>> 0;
    return Math.round(70 + (h % 71)) / 100;
}
const sellPrice = (id) => Math.max(1, Math.round(ITEM_BY_ID[id].sell * marketRate(id) * (1 + FAME_SELL * hunterRank() + friendPerk('sell'))));
// 薬局の値段。名が売れると安くしてくれる
const medPrice = () => Math.round(MED_PRICE * Math.max(0.2, 1 - FAME_MED * hunterRank() - friendPerk('med')));
function sellItem(id, n) {
    n = Math.min(n, have(id));
    if (n <= 0) return 0;
    addItem(id, -n);
    state.stats.sold += n;
    const y = sellPrice(id) * n;
    state.yen += y;
    return y;
}
// クエストで稼いだ円を受け取る。保険料と、治療費のツケをここから払う
function earn(y) {
    const premium = state.insured ? Math.round(y * INSURE_RATE) : 0;
    let net = y - premium;
    const repay = Math.min(state.debt, net);
    state.debt -= repay;
    net -= repay;
    state.yen += net;
    return { premium, repay };
}
// けがで下がっている体力の割合
function injuryNow(t = Date.now()) {
    if (!state.hurtAt) return 0;
    const left = 1 - (t - state.hurtAt) / (INJURY_TIME * 1000);
    if (left <= 0) { state.hurtAt = 0; return 0; }
    return INJURY_CUT * left;
}
const injuryLeftSec = (t = Date.now()) => (state.hurtAt ? Math.max(0, INJURY_TIME - (t - state.hurtAt) / 1000) : 0);
// 薬局で回復薬を買う
function buyMed(n) {
    const p = medPrice();
    n = Math.min(n, MED_MAX - state.meds, Math.floor(state.yen / p));
    if (n <= 0) return 0;
    state.yen -= p * n;
    state.meds += n;
    return n;
}

// ---------- 武器 ----------
function newWeapon(s, id) {
    const inst = { uid: ++s.wseq, id, lv: 1, exp: 0, star: 0, slv: 1, lock: false };
    s.weapons.push(inst);
    s.dex[id] = true;
    return inst;
}
const winst = (uid) => state.weapons.find((w) => w.uid === uid) || null;
const wCap = (inst) => STAR_MAX_LV[inst.star];
const wAtk = (inst) => Math.round(WEAPON_BY_ID[inst.id].atk * (1 + W_LV_GROWTH * (inst.lv - 1)));
const wHp = (inst) => Math.round(WEAPON_BY_ID[inst.id].hp * (1 + W_LV_GROWTH * (inst.lv - 1)));
const wSkills = (inst) => WEAPON_BY_ID[inst.id].skills.map((s) => ({ kind: s.kind, val: Math.round(s.per * inst.slv * 10) / 10 }));
const wSell = (inst) => Math.round(W_RARITY[WEAPON_BY_ID[inst.id].rar].sell * (1 + WEAPON_BY_ID[inst.id].tier * 0.5));
const stoneYen = (inst, msId) => Math.ceil(ITEM_BY_ID[msId].exp / 10 * (1 + WEAPON_BY_ID[inst.id].tier / 2) * Math.max(0.2, 1 - friendPerk('forge')));
const inGrid = (uid) => state.grids.some((g) => g.main === uid || g.subs.includes(uid));

// 魔石で強くする。返り値: 使った数
function feedStones(uid, msId, n) {
    const inst = winst(uid);
    if (!inst) return 0;
    const w = WEAPON_BY_ID[inst.id];
    let used = 0;
    while (used < n && inst.lv < wCap(inst) && have(msId) > 0 && state.yen >= stoneYen(inst, msId)) {
        addItem(msId, -1);
        state.yen -= stoneYen(inst, msId);
        inst.exp += ITEM_BY_ID[msId].exp;
        used++;
        while (inst.lv < wCap(inst) && inst.exp >= weaponExpNeed(w, inst.lv)) { inst.exp -= weaponExpNeed(w, inst.lv); inst.lv++; }
        if (inst.lv >= wCap(inst)) inst.exp = 0;
    }
    return used;
}
// 上限まで上げるのに要る魔石の数
function stonesToCap(inst, msId) {
    const w = WEAPON_BY_ID[inst.id];
    let need = -inst.exp;
    for (let L = inst.lv; L < wCap(inst); L++) need += weaponExpNeed(w, L);
    return Math.max(0, Math.ceil(need / ITEM_BY_ID[msId].exp));
}
function uncapWeapon(uid) {
    const inst = winst(uid);
    if (!inst || inst.star >= STAR_MAX) return false;
    const c = uncapCost(WEAPON_BY_ID[inst.id], inst.star);
    if (!canPay(c.need, c.yen)) return false;
    pay(c.need, c.yen);
    inst.star++;
    return true;
}
// 同じ武器を重ねるか、砥石でスキルを上げる。src は uid か 'whet'
const dupesOf = (inst) => state.weapons.filter((o) => o.uid !== inst.uid && o.id === inst.id && !o.lock && !inGrid(o.uid));
function skillUp(uid, src) {
    const inst = winst(uid);
    if (!inst || inst.slv >= SLV_MAX) return false;
    if (src === 'whet') {
        if (have('whet') < 1) return false;
        addItem('whet', -1);
    } else {
        const d = dupesOf(inst).find((o) => o.uid === src);
        if (!d) return false;
        state.weapons = state.weapons.filter((o) => o.uid !== d.uid);
    }
    inst.slv++;
    return true;
}
function sellWeapon(uid) {
    const inst = winst(uid);
    if (!inst || inst.lock || inGrid(uid)) return 0;
    state.weapons = state.weapons.filter((o) => o.uid !== uid);
    const y = wSell(inst);
    state.yen += y;
    return y;
}
// 編成に入っていない、鍵の掛かっていない N の武器をまとめて売る
function sellAllN() {
    let y = 0, n = 0;
    state.weapons.filter((o) => WEAPON_BY_ID[o.id].rar === 'N' && !o.lock && !inGrid(o.uid) && o.lv === 1 && o.star === 0).forEach((o) => { y += sellWeapon(o.uid); n++; });
    return { y, n };
}

// ---------- 編成 ----------
const grid = () => state.grids[state.grid];
function gridWeapons() {
    const g = grid();
    return [g.main, ...g.subs].map(winst).filter(Boolean);
}
function setMain(uid) {
    const g = grid();
    if (!winst(uid)) return;
    g.subs = g.subs.filter((u) => u !== uid);
    g.main = uid;
}
function toggleSub(uid) {
    const g = grid();
    if (!winst(uid) || g.main === uid) return false;
    if (g.subs.includes(uid)) { g.subs = g.subs.filter((u) => u !== uid); return true; }
    if (g.subs.length >= state.slots - 1) return false;
    g.subs.push(uid);
    return true;
}
const playerEl = () => { const m = winst(grid().main); return m ? WEAPON_BY_ID[m.id].el : null; };
// 盤で取った数値の合計
function boardVals(board = state.board) {
    const v = { atk: 0, hp: 0, crit: 0, da: 0, ta: 0, ougi: 0, charge: 0, def: 0, potion: 0, slot: 0, tough: 0 };
    Object.keys(board).forEach((k) => { const n = BOARD_BY_KEY[k]; if (n && n.stat) v[n.stat] += n.val; });
    return v;
}

// ---------- 防具とお守り ----------
const armorDef = () => (state.armor && state.armors[state.armor] ? armorDefAt(ARMOR_BY_ID[state.armor], state.armors[state.armor].lv) : 0);
const charmLv = (id) => Math.min(CHARM_MAX, state.charms[id] || 0);
// 付けているお守りの効き目。付けていなければ 0
const charmV = (id) => (state.charm === id ? CHARM_BY_ID[id].per * charmLv(id) : 0);
const armorStoneYen = (a, msId) => Math.ceil(ITEM_BY_ID[msId].exp / 10 * (1 + a.tier / 2) * Math.max(0.2, 1 - friendPerk('forge')));
// 拾った防具・お守りを持ち物に入れる。重なった防具は魔石に、上限を超えたお守りは砥石に変わる
function gainGear(kind, id, d) {
    if (kind === 'armor') {
        if (!state.armors[id]) { state.armors[id] = { lv: 1, exp: 0 }; if (!state.armor) state.armor = id; return { fresh: true }; }
        const ms = stoneFor(d);
        addItem(ms, 5);
        return { conv: ms, n: 5 };
    }
    if (charmLv(id) >= CHARM_MAX) { addItem('whet', 1); return { conv: 'whet', n: 1 }; }
    state.charms[id] = charmLv(id) + 1;
    if (!state.charm) state.charm = id;
    return { fresh: state.charms[id] === 1 };
}
function feedArmor(id, msId, n) {
    const a = ARMOR_BY_ID[id], inst = state.armors[id];
    if (!a || !inst || !ITEM_BY_ID[msId] || !ITEM_BY_ID[msId].exp) return 0;
    let used = 0;
    while (used < n && inst.lv < ARMOR_LV_MAX && have(msId) > 0 && state.yen >= armorStoneYen(a, msId)) {
        addItem(msId, -1);
        state.yen -= armorStoneYen(a, msId);
        inst.exp += ITEM_BY_ID[msId].exp;
        used++;
        while (inst.lv < ARMOR_LV_MAX && inst.exp >= armorExpNeed(a, inst.lv)) { inst.exp -= armorExpNeed(a, inst.lv); inst.lv++; }
        if (inst.lv >= ARMOR_LV_MAX) inst.exp = 0;
    }
    return used;
}
function armorStonesToCap(id, msId) {
    const a = ARMOR_BY_ID[id], inst = state.armors[id];
    let need = -inst.exp;
    for (let L = inst.lv; L < ARMOR_LV_MAX; L++) need += armorExpNeed(a, L);
    return Math.max(0, Math.ceil(need / ITEM_BY_ID[msId].exp));
}
function equipGear(kind, id) {
    if (kind === 'armor') { if (id && !state.armors[id]) return false; state.armor = id || null; return true; }
    if (id && !charmLv(id)) return false;
    state.charm = id || null;
    return true;
}

// 周回の目標。段の数
const runStar = (n, steps) => steps.filter((x) => n >= x).length;
const masteryStar = (g) => runStar(state.runs[g] || 0, MASTERY_RUNS);
const careerStar = () => runStar(state.stats.stages, CAREER_RUNS);
// 熟練で伸びた分。属性ごとの力
function masteryVals() {
    const v = { atk: 0, hp: 0, def: 0, da: 0, crit: 0, charge: 0 };
    GATES.forEach((g, i) => { const m = MASTERY_EL[g.el]; v[m.key] += m.v * masteryStar(i); });
    return v;
}

// 主人公の強さ
function calcStats() {
    const ws = gridWeapons();
    const el = playerEl();
    const sk = { atk: 0, hp: 0, da: 0, ta: 0, crit: 0, ougi: 0 };
    let atkSum = 0, hpSum = 0;
    ws.forEach((inst) => {
        atkSum += wAtk(inst);
        hpSum += wHp(inst);
        if (WEAPON_BY_ID[inst.id].el === el) wSkills(inst).forEach((s) => { sk[s.kind] += s.val / 100; });
    });
    const main = winst(grid().main);
    const bv = boardVals();
    const arm = state.armor ? ARMOR_BY_ID[state.armor] : null;
    const ms = masteryVals(), car = CAREER_V * careerStar();
    const mx = { atk: ms.atk + car, hp: ms.hp + car };
    const atk = Math.round((baseAtk(state.lv) + atkSum) * (1 + sk.atk + bv.atk + mx.atk));
    const hp = Math.round((baseHp(state.lv) + hpSum) * (1 + sk.hp + bv.hp + mx.hp));
    return {
        el, atk, hp, sk, bv, mx, atkSum, hpSum,
        da: Math.min(0.75, BASE_DA + sk.da + bv.da + ms.da),
        ta: Math.min(0.5, BASE_TA + sk.ta + bv.ta),
        crit: Math.min(0.8, BASE_CRIT + sk.crit + bv.crit + ms.crit),
        ougi: sk.ougi + bv.ougi,
        def: bv.def + armorDef() + ms.def,
        armorEl: arm ? arm.el : null,
        charge: bv.charge + charmV('spirit') + ms.charge,
        potions: potionSupply(state.hrank) + bv.potion,
        ougiName: main ? W_TYPES[WEAPON_BY_ID[main.id].type].ougi : '奥義',
    };
}
const power = (st = calcStats()) => Math.round(st.atk * (1 + st.da + 2 * st.ta) * (1 + st.crit * 0.5) + st.hp / 4);
// 戦力の内訳。素の強さと、武器・武器のスキル・盤のそれぞれを外したときとの差
function powerParts() {
    const st = calcStats();
    const total = power(st);
    const without = (patch) => power({ ...st, ...patch });
    const atkMul = 1 + st.sk.atk + st.bv.atk + st.mx.atk, hpMul = 1 + st.sk.hp + st.bv.hp + st.mx.hp;
    const baseP = total - without({ atk: Math.round(st.atkSum * atkMul), hp: Math.round(st.hpSum * hpMul) });
    const weaponP = total - without({ atk: Math.round(baseAtk(state.lv) * atkMul), hp: Math.round(baseHp(state.lv) * hpMul) });
    const base = { atk: baseAtk(state.lv) + st.atkSum, hp: baseHp(state.lv) + st.hpSum };
    const skillP = total - without({ atk: Math.round(base.atk * (1 + st.bv.atk + st.mx.atk)), hp: Math.round(base.hp * (1 + st.bv.hp + st.mx.hp)), da: st.da - st.sk.da, ta: st.ta - st.sk.ta, crit: st.crit - st.sk.crit });
    const boardP = total - without({ atk: Math.round(base.atk * (1 + st.sk.atk + st.mx.atk)), hp: Math.round(base.hp * (1 + st.sk.hp + st.mx.hp)), da: st.da - st.bv.da, ta: st.ta - st.bv.ta, crit: st.crit - st.bv.crit });
    return { total, base: baseP, weapon: weaponP, skill: skillP, board: boardP };
}

// ---------- 経験・ランク・武器の枠 ----------
function gainExp(n) {
    const ups = [];
    state.exp += n;
    while (state.lv < LV_MAX && state.exp >= lvExpNeed(state.lv)) {
        state.exp -= lvExpNeed(state.lv);
        state.lv++;
        ups.push(state.lv);
    }
    if (state.lv >= LV_MAX) state.exp = 0;
    return ups;
}
// 世間の噂のランク: 越えたゲートのうち、いちばん格の高いものの 1 つ上。階を 1 つでも越えれば E
function hunterRankOf(cleared) {
    let r = cleared.some((c) => c > 0) ? 1 : 0;
    GATES.forEach((g, i) => { if ((cleared[i] || 0) >= FLOORS) r = Math.max(r, HUNTER_RANKS.indexOf(g.rank) + 1); });
    return Math.min(HUNTER_RANKS.length - 1, r);
}
const hunterRank = () => hunterRankOf(state.cleared);
// 次に受けられる昇格試験のランク（もう上がなければ 0）
const nextExam = () => (state.hrank + 1 < HUNTER_RANKS.length ? state.hrank + 1 : 0);
// 昇格試験に受かって、公認ランクが 1 つ上がる。支給を受け取る
function promote() {
    const r = nextExam();
    if (!r) return 0;
    const got = RANK_REWARD[r];
    state.hrank = r;
    state.yen += got.yen;
    addItem('whet', got.whet);
    addItem('awk', got.awk);
    events.push({ type: 'rank', r, got });
    return r;
}
// 携行許可を申請して、持ち込める武器を 1 本増やす
const slotCap = () => permitMax(state.hrank);
function buySlot() {
    if (state.slots >= slotCap() || state.yen < slotCost(state.slots)) return false;
    state.yen -= slotCost(state.slots);
    state.slots++;
    return true;
}
// 能力を持っているか。斬撃は最初から、ほかは盤で取ったもの
const ABIL_NODE = Object.fromEntries(BOARD.filter((n) => n.abil).map((n) => [n.abil, n.key]));
const abilOwned = (id, board = state.board) => id === 'slash' || !!board[ABIL_NODE[id]];
const abilSlots = (board = state.board) => ABIL_SLOTS + boardVals(board).slot;
function toggleEquip(id) {
    if (!abilOwned(id)) return false;
    if (state.equip.includes(id)) { state.equip = state.equip.filter((x) => x !== id); return true; }
    if (state.equip.length >= abilSlots()) return false;
    state.equip.push(id);
    return true;
}
function abilLvUp(id) {
    const lv = state.abil[id];
    if (!lv || !abilOwned(id) || lv >= ABIL_MAX) return false;
    const c = abilLvCost(lv);
    if (!canPay({ awk: c.awk }, c.yen)) return false;
    pay({ awk: c.awk }, c.yen);
    state.abil[id] = lv + 1;
    return true;
}
// 盤の点: ランクが 1 上がるごとに 1 点、深層の欠片からも作れる
const bpSpent = () => Object.keys(state.board).reduce((s, k) => s + (BOARD_BY_KEY[k] ? BOARD_BY_KEY[k].cost : 0), 0);
const bpFree = () => state.lv - 1 + state.mpBonus - bpSpent();
const nodeOwned = (key) => key === BOARD_CENTER || !!state.board[key];
// となりに持っているマスがあれば取れる
const nodeReachable = (n) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => nodeOwned((n.x + dx) + ',' + (n.y + dy)));
function nodeCanTake(key) {
    const n = BOARD_BY_KEY[key];
    return !!n && !nodeOwned(key) && nodeReachable(n) && bpFree() >= n.cost;
}
function takeNode(key) {
    if (!nodeCanTake(key)) return false;
    const n = BOARD_BY_KEY[key];
    state.board[key] = true;
    if (n.abil) {
        if (!state.abil[n.abil]) state.abil[n.abil] = 1;
        if (state.equip.length < abilSlots()) state.equip.push(n.abil);
    }
    return true;
}
function convertDeep() {
    if (have('deep') < DEEP_PER_POINT) return false;
    addItem('deep', -DEEP_PER_POINT);
    state.mpBonus++;
    return true;
}
function resetBoard() {
    state.board = {};
    state.equip = state.equip.filter((id) => abilOwned(id)).slice(0, abilSlots());
    if (!state.equip.length) state.equip = ['slash'];
}

// ---------- クエスト ----------
const floorOpen = (g, f) => f <= state.cleared[g] + 1;
const deepOpen = () => state.cleared[GATES.length - 1] >= FLOORS;
const gatesCleared = () => state.cleared.filter((c) => c >= FLOORS).length;
function maxD() {
    if (state.deepMax > 0) return deepD(state.deepMax);
    let d = 0;
    state.cleared.forEach((c, g) => { if (c > 0) d = gateD(g, c); });
    return d;
}
const findRaid = (rid) => state.raids.find((r) => r.rid === rid) || null;
const vaultOpen = () => gatesCleared() >= VAULT.open;
const arenaOpen = (k) => !!ARENA[k - 1] && gatesCleared() >= ARENA[k - 1].open;
// 宝物庫に入れるゲート。越えたところ
const vaultGates = () => GATES.filter((g, i) => state.cleared[i] >= FLOORS);
// 宝物庫を開ける。鍵を 1 本使い、中身をすぐ持ち物に入れる。返り値: 中身か null
function openVault(g) {
    if (!vaultOpen() || have('vkey') <= 0 || !GATES[g] || state.cleared[g] < FLOORS) return null;
    addItem('vkey', -1);
    const d = vaultD(maxD()), luck = 1 + charmV('luck'), got = {};
    const put = (id, n) => { got[id] = (got[id] || 0) + n; };
    VAULT.mats.forEach(([k, lo, hi]) => put(matId(g, k), rndInt(lo, hi)));
    put(stoneFor(d), rndInt(...VAULT.stones));
    if (chance(VAULT.rare * luck)) put(matId(g, 2), 1);
    if (chance(VAULT.bossRare * luck)) put(matId(g, 3), 1);
    if (chance(VAULT.whet)) put('whet', 1);
    if (chance(VAULT.awk)) put('awk', 1);
    const yen = Math.round(stageYen(d) * VAULT.yen * (1 + charmV('gold')));
    state.yen += yen;
    Object.entries(got).forEach(([id, n]) => addItem(id, n));
    state.stats.rare += Object.keys(got).filter((id) => ITEM_BY_ID[id].rarity >= 3).length;
    state.stats.vaults++;
    return { g, yen, got };
}
const trainOpen = (lv) => !!TRAIN_LVS[lv - 1] && gatesCleared() >= TRAIN_LVS[lv - 1].open;
// 修行場の落とし物に使うゲート。その属性で、段の強さに近いところ
function trainGate(el, d) {
    const gs = GATES.filter((g) => g.el === el);
    return gs.filter((g) => gateD(g.index, 1) <= d).pop() || gs[0];
}

function questInfo(q) {
    if (q.kind === 'gate') {
        const gate = GATES[q.g];
        const bt = state.bounty && state.bounty.g === q.g && state.bounty.f === q.f ? state.bounty : null;
        return { name: `${gate.name} ${q.f} 階`, gate, d: gateD(q.g, q.f), boss: q.f === FLOORS, el: gate.el, bounty: bt };
    }
    if (q.kind === 'deep') {
        const gate = GATES[(q.n - 1) % GATES.length];
        return { name: `深層 ${q.n} 階`, gate, d: deepD(q.n), boss: q.n % 5 === 0, el: gate.el, deep: true };
    }
    if (q.kind === 'arena') {
        const A = ARENA[q.k - 1];
        return A ? { name: `闘技場 ${A.name}`, d: A.d, el: null, arena: A, waves: A.fighters.length } : null;
    }
    if (q.kind === 'train') {
        const L = TRAIN_LVS[q.lv - 1];
        if (!L || !EL_BY_ID[q.el]) return null;
        const gs = GATES.filter((g) => g.el === q.el);
        return { name: `${EL_BY_ID[q.el].name}の修行場 ${L.name}`, gate: trainGate(q.el, L.d), d: L.d, boss: true, el: q.el, train: true,
            pool: gs.flatMap((g) => g.enemies), bossE: TRAIN_MASTERS[q.el] };
    }
    if (q.kind === 'exam') {
        const exam = EXAMS[q.r];
        return exam ? { name: `昇格試験 ${HUNTER_RANKS[q.r]} ランク`, d: examD(q.r), el: null, exam } : null;
    }
    const r = findRaid(q.rid);
    return r ? { name: RAIDS[r.el].name, d: r.d, el: r.el, raid: r } : null;
}
function questOpen(q) {
    if (q.kind === 'gate') return q.g >= 0 && q.g < GATES.length && floorOpen(q.g, q.f);
    if (q.kind === 'deep') return deepOpen() && q.n >= 1 && q.n <= state.deepMax + 1;
    if (q.kind === 'exam') return q.r > 0 && q.r === nextExam();
    if (q.kind === 'train') return !!EL_BY_ID[q.el] && trainOpen(q.lv);
    if (q.kind === 'arena') return arenaOpen(q.k);
    const r = findRaid(q.rid);
    return !!r && raidHp(r) > 0;
}
const sameQuest = (a, b) => a && b && a.kind === b.kind && a.g === b.g && a.f === b.f && a.n === b.n && a.rid === b.rid && a.r === b.r && a.el === b.el && a.lv === b.lv && a.k === b.k;

function makeEnemy(info, wave) {
    if (info.raid) {
        const r = info.raid;
        return { name: RAIDS[r.el].name, shape: RAIDS[r.el].shape, el: r.el, hp: raidHp(r), maxHp: r.maxHp, atk: Math.round(enemyAtk(r.d) * RAID_ATK_MUL), ct: 0, ctMax: 3, boss: true, raid: true, trait: null, up: {} };
    }
    if (info.exam) {
        const x = info.exam, bag = x.kind === 'bag';
        const hp = Math.round(enemyHp(info.d) * (bag ? EXAM_BAG_HP : EXAM_DUEL_HP));
        return { name: x.name, shape: x.shape, el: null, hp, maxHp: hp, atk: bag ? 0 : Math.round(enemyAtk(info.d) * BOSS_ATK), ct: 0, ctMax: 3, boss: true, exam: true, bag, trait: null, up: {} };
    }
    if (info.arena) {
        const [name, shape, el, trait] = info.arena.fighters[wave];
        const champ = wave === info.waves - 1;
        const hp = Math.round(enemyHp(info.d) * ARENA_HP * (champ ? 2 : 1));
        const atk = Math.round(enemyAtk(info.d) * ARENA_ATK * (champ ? BOSS_ATK : 1));
        return { name, shape, el, hp, maxHp: hp, atk, ct: 0, ctMax: trait === 'swift' ? 2 : 3, boss: champ, trait, up: {} };
    }
    if (info.bounty && wave === (info.waves || WAVES) - 1) {
        const B = BOUNTIES[info.bounty.id], d = info.bounty.d;
        const hp = Math.round(enemyHp(d) * BOUNTY_HP * (BOUNTY_TRAIT_HP[B.trait] || 1.15));
        return { name: B.name, shape: B.shape, el: B.el, hp, maxHp: hp, atk: Math.round(enemyAtk(d) * BOUNTY_ATK), ct: 0, ctMax: B.trait === 'swift' ? 2 : 3, boss: true, bounty: true, trait: B.trait, up: {} };
    }
    const boss = info.boss && wave === (info.waves || WAVES) - 1;
    const [name, shape] = boss ? info.bossE || info.gate.boss : pick(info.pool || info.gate.enemies);
    const hp = Math.round(enemyHp(info.d) * (boss ? BOSS_HP : 1) * rnd(0.92, 1.08));
    const trait = SHAPE_TRAIT[shape] || null;
    const ctMax = Math.max(2, (boss ? 3 : rndInt(3, 5)) - (trait === 'swift' ? 1 : 0));
    return { name, shape, el: info.el, hp, maxHp: hp, atk: Math.round(enemyAtk(info.d) * (boss ? BOSS_ATK : 1)), ct: 0, ctMax, boss, trait, up: {} };
}

function storyOnce(key) {
    if (!STORY[key] || state.story[key]) return;
    state.story[key] = true;
    pendingStory.push(key);
}

// 戦いを始める。返り値: 始めたか
function startQuest(q, keepSession = false) {
    if (!questOpen(q)) return false;
    const info = questInfo(q);
    const st = calcStats();
    if (!st.el) return false;
    const inj = injuryNow();
    const hp = Math.max(1, Math.round(st.hp * (1 - inj)));
    state.sel = { ...q };
    if (!keepSession || !session || !sameQuest(session.q, q)) session = { q: { ...q }, clears: 0, got: {}, weapons: {}, yen: 0, exp: 0, rares: 0 };
    battle = {
        q: { ...q }, info, st, wave: 0, waves: info.raid || info.exam ? 1 : info.waves || WAVES,
        enemy: makeEnemy(info, 0),
        php: hp, pmax: hp, charge: 0, cd: {}, potions: st.potions, medUsed: 0,
        buffs: {}, ebuffs: {}, pdown: {}, seenT: {}, turn: 1, log: [], over: null,
        got: {}, weapons: [], rares: [], yen: 0, exp: 0, ups: [],
    };
    if (q.kind === 'gate') storyOnce('in' + q.g);
    if (q.kind === 'raid') storyOnce('raid');
    if (q.kind === 'exam') storyOnce('exam');
    logB(info.exam ? `${info.name}を始める` : `${info.name}に入った`);
    if (info.exam) logB(info.exam.kind === 'bag' ? `${info.exam.turns} ターンのうちに壊せば合格` : `${info.exam.turns} ターンのうちに倒せば合格`);
    if (inj > 0) logB(`けがで体力 -${Math.round(inj * 100)}%`, 'hurt');
    if (info.raid && evacuating(info.raid)) logB(`避難誘導中。思うように戦えない  攻撃 -${Math.round(EVAC_CUT * 100)}%`, 'hurt');
    announceEnemy();
    return true;
}
function logB(text, cls = '') {
    battle.logSeq = (battle.logSeq || 0) + 1;
    battle.log.push({ text, cls });
    if (battle.log.length > LOG_MAX) battle.log.shift();
}
function retreat() {
    if (!battle || battle.over) return;
    battle.over = 'retreat';
    logB('撤退した');
}
function closeBattle() { battle = null; }

const elemMul = (pe, ee) => (hasAdv(pe, ee) ? ADV_DMG : hasAdv(ee, pe) ? DISADV_DMG : 1);
const elemCut = (pe, ee) => (hasAdv(pe, ee) ? ADV_CUT : hasAdv(ee, pe) ? DISADV_CUT : 1);
const buffV = (b, key) => (b[key] ? b[key].v : 0);
function atkNow() {
    const b = battle;
    return b.st.atk * (1 + buffV(b.buffs, 'atk') + buffV(b.buffs, 'awaken')) * (1 - buffV(b.pdown, 'curse'));
}
// 敵が現れたことと、その戦いで初めて見る個性を知らせる
function announceEnemy() {
    const b = battle, t = b.enemy.trait;
    logB(`${b.enemy.name}が現れた`);
    if (t && !b.seenT[t]) { b.seenT[t] = true; logB(`${TRAITS[t].name}  ${TRAITS[t].desc}`, 'trait'); }
}
// 毒・やけど・呪いを治す
function cureAilments() {
    const b = battle, had = Object.keys(b.pdown).length > 0;
    b.pdown = {};
    return had;
}
// 敵に与えるダメージの倍率
const hitMul = () => elemMul(battle.st.el, battle.enemy.el) * (1 + buffV(battle.ebuffs, 'vuln')) * (1 - buffV(battle.enemy.up, 'harden')) * (battle.info.raid && evacuating(battle.info.raid) ? 1 - EVAC_CUT : 1);

function hurtEnemy(dmg) {
    const e = battle.enemy;
    dmg = Math.max(1, Math.round(dmg));
    if (e.raid && battle.info.raid) battle.info.raid.mine += Math.min(dmg, e.hp);
    e.hp = Math.max(0, e.hp - dmg);
    if (e.boss && !e.exam && !e.up.rage && e.hp > 0 && e.hp <= e.maxHp * RAGE_AT) {
        e.up.rage = { v: RAGE_ATK, turns: Infinity };
        battle.rageNow = true;
    }
    return dmg;
}

// 攻撃。奥義ゲージが満タンなら奥義になる
function doAttack() {
    const b = battle, st = b.st;
    if (b.charge >= 100) {
        const dmg = hurtEnemy(atkNow() * OUGI_MUL * (1 + st.ougi) * hitMul() * rnd(0.97, 1.03));
        b.charge = 0;
        logB(`${st.ougiName}  ${fmtN(dmg)}`, 'ougi');
        b.lastHit = { kind: 'ougi', dmg };
        sayRage();
        return;
    }
    let hits = 1, mul = 1;
    if (b.buffs.combo) { hits = 3; mul = b.buffs.combo.v; delete b.buffs.combo; }
    else {
        const aw = b.buffs.awaken ? 1 : 0;
        const r = Math.random();
        if (r < st.ta + aw * 0.15) hits = 3;
        else if (r < st.ta + st.da + aw * 0.45) hits = 2;
    }
    let total = 0, crit = false, landed = 0;
    for (let i = 0; i < hits && b.enemy.hp > 0; i++) {
        if (b.enemy.trait === 'phase' && chance(TRAITS.phase.v)) continue;
        landed++;
        const c = chance(st.crit);
        crit = crit || c;
        total += hurtEnemy(atkNow() * mul * hitMul() * rnd(0.95, 1.05) * (c ? CRIT_MUL : 1));
    }
    b.charge = Math.min(100, b.charge + CHARGE_GAIN[hits - 1] * (1 + st.charge));
    if (!landed) { logB(`${['攻撃', '二回攻撃', '三回攻撃'][hits - 1]}  すり抜けた`); b.lastHit = null; }
    else {
        logB(`${['攻撃', '二回攻撃', '三回攻撃'][hits - 1]}${crit ? '・会心' : ''}  ${fmtN(total)}`, crit ? 'crit' : '');
        b.lastHit = { kind: hits > 1 ? 'multi' : 'hit', dmg: total };
    }
    sayRage();
}
const fmtN = (n) => Math.floor(n).toLocaleString('ja-JP');

function enemyTurn() {
    const b = battle, e = b.enemy;
    if (e.bag) return;
    e.ct++;
    const special = e.ct >= e.ctMax;
    if (special) e.ct = 0;
    const word = special ? '大技' : '攻撃';
    if (b.buffs.guard) {
        delete b.buffs.guard;
        logB(`${e.name}の${word}を防いだ`, 'guard');
        return;
    }
    const t = e.trait, T = t ? TRAITS[t] : null;
    // 硬化する敵は、大技のかわりに守りを固める
    if (special && t === 'harden') {
        e.up.harden = { v: T.v, turns: T.turns + 1 };
        logB(`${e.name}は守りを固めた`, 'hurt');
        return;
    }
    const cut = (1 - Math.min(0.9, b.st.def + buffV(b.buffs, 'cut'))) * (1 - buffV(b.ebuffs, 'weaken'));
    const eatk = e.atk * (1 + buffV(e.up, 'rally') + buffV(e.up, 'rage'));
    const resist = e.el && e.el === b.st.armorEl ? 1 - ARMOR_RESIST : 1;
    const hitOnce = (m) => Math.max(1, Math.round(eatk * m * rnd(0.9, 1.1) * elemCut(b.st.el, e.el) * cut * resist));
    let dmg = hitOnce(special ? SPECIAL_MUL : 1), twice = false;
    if (!special && t === 'double' && chance(T.p)) { dmg = hitOnce(T.v) + hitOnce(T.v); twice = true; }
    b.php = Math.max(0, b.php - dmg);
    logB(`${e.name}の${twice ? '二回攻撃' : word}  ${fmtN(dmg)}`, special ? 'hurt big' : 'hurt');
    b.lastHurt = { dmg, special };
    if (b.php <= 0) { lose(); return; }
    if (t === 'poison' && chance(T.p)) addAilment('poison', T, '毒になった');
    if (special) {
        if (t === 'burn') addAilment('burn', T, 'やけどした');
        if (t === 'glare') addAilment('curse', T, '呪われた  攻撃ダウン');
        if (t === 'rally') { e.up.rally = { v: T.v, turns: T.turns + 1 }; logB(`${e.name}の攻撃が上がった`, 'hurt'); }
        if (t === 'bind' && b.charge > 0 && !warded('clear', '締め付け')) { b.charge = Math.max(0, b.charge - T.v); logB(`締め付けられた  奥義 -${T.v}%`, 'hurt'); }
    }
}
// 毒・やけど・呪いを付ける。同じものは長さを付け直す
function addAilment(key, T, text) {
    if (warded(key === 'curse' ? 'clear' : 'ward', { poison: '毒', burn: 'やけど', curse: '呪い' }[key])) return;
    // 毒とやけどはその場で 1 回効くので、呪いより 1 つ短く数える
    battle.pdown[key] = { v: T.v, turns: key === 'curse' ? T.turns + 1 : T.turns };
    logB(text, 'hurt');
}
// お守りで防げたら true
function warded(charmId, what) {
    if (!chance(charmV(charmId))) return false;
    logB(`${CHARM_BY_ID[charmId].name}のお守りで${what}を防いだ`, 'guard');
    return true;
}
function sayRage() {
    const b = battle;
    if (!b.rageNow) return;
    b.rageNow = false;
    logB(`${b.enemy.name}が怒った  攻撃アップ`, 'hurt big');
}
function endTurn() {
    const b = battle, e = b.enemy;
    // 毒とやけどで体力が減る
    ['poison', 'burn'].forEach((k) => {
        if (!b.pdown[k] || b.over) return;
        const dmg = Math.max(1, Math.round(b.pmax * b.pdown[k].v));
        b.php = Math.max(0, b.php - dmg);
        logB(`${k === 'poison' ? '毒' : 'やけど'}  ${fmtN(dmg)}`, 'hurt');
        if (b.php <= 0) lose();
    });
    if (b.over) return;
    if (charmV('life') && b.php < b.pmax) b.php = Math.min(b.pmax, b.php + Math.round(b.pmax * charmV('life')));
    // 再生する敵は体力が少し戻る
    if (e.trait === 'regen' && e.hp > 0 && e.hp < e.maxHp) {
        const h = Math.min(e.maxHp - e.hp, Math.round(e.maxHp * TRAITS.regen.v));
        e.hp += h;
        logB(`${e.name}の再生  +${fmtN(h)}`);
    }
    [b.buffs, b.ebuffs, b.pdown, e.up].forEach((set) => Object.keys(set).forEach((k) => { if (--set[k].turns <= 0) delete set[k]; }));
    Object.keys(b.cd).forEach((k) => { if (b.cd[k] > 0) b.cd[k]--; });
    b.turn++;
}

// 敵を倒したとき
function onKill() {
    const b = battle, e = b.enemy, info = b.info;
    state.stats.kills++;
    logB(`${e.name}を倒した`, 'win');
    const gotBefore = { ...b.got };
    if (info.gate) {
        const g = info.gate.index;
        if (chance(DROP.common)) addGot(matId(g, 0), rndInt(2, 4));
        if (chance(DROP.uncommon)) addGot(matId(g, 1), 1);
        if (chance(DROP.stone)) addGot(stoneFor(info.d), rndInt(1, 2));
        if (e.boss && info.d >= 10 && chance(0.3)) addGot(stoneFor(info.d - 10), rndInt(1, 3));
    }
    const drops = Object.keys(b.got).filter((id) => b.got[id] > (gotBefore[id] || 0)).map((id) => ({ id, n: b.got[id] - (gotBefore[id] || 0) }));
    b.lastKill = { id: (b.killSeq = (b.killSeq || 0) + 1), turn: b.turn, act: b.actSeq, name: e.name, shape: e.shape, el: e.el, boss: e.boss, drops, ougi: !!(b.lastHit && b.lastHit.kind === 'ougi') };
    if (b.wave + 1 < b.waves) {
        b.wave++;
        b.enemy = makeEnemy(info, b.wave);
        announceEnemy();
    } else win();
}
function addGot(id, n) {
    battle.got[id] = (battle.got[id] || 0) + n;
    if (ITEM_BY_ID[id].rarity >= 3) battle.rares.push(id);
}

function win() {
    const b = battle, info = b.info, q = b.q;
    b.over = 'win';
    if (info.exam) {
        b.rankUp = promote();
        logB(`合格  公認ランク ${HUNTER_RANKS[b.rankUp]}`, 'win');
        return;
    }
    let mulYen = 1, mulExp = 1;
    const luck = 1 + charmV('luck');
    b.gear = [];
    if (info.raid) {
        const r = info.raid;
        mulYen = 6 * (1 + RANK_FEE * state.hrank);
        mulExp = 6;
        addGot('frag_' + r.el, rndInt(2, 4));
        if (chance(RAID_CORE * luck)) addGot('core_' + r.el, 1);
        addGot('vkey', 1);
        if (chance(RAID_WEAPON * luck)) b.weapons.push('r_' + r.el);
        const srW = WEAPONS.find((w) => w.how === 'raidsr' && w.el === r.el);
        if (srW && deepOpen() && chance(RAID_SR * luck)) b.weapons.push(srW.id);
        if (chance(GEAR_DROP.charmRaid * luck)) b.gear.push({ kind: 'charm', id: pick(CHARMS).id });
        state.raids = state.raids.filter((x) => x.rid !== r.rid);
        state.stats.raids++;
        b.share = Math.min(1, r.mine / r.maxHp);
    } else if (info.arena) {
        mulYen = ARENA_YEN; mulExp = ARENA_YEN;
        addGot(stoneFor(info.d), rndInt(6, 10));
        if (chance(ARENA_CHARM * luck)) b.gear.push({ kind: 'charm', id: pick(CHARMS).id });
        if (chance(KEY_DROP.boss * luck)) addGot('vkey', 1);
    } else {
        const g = info.gate.index;
        if (chance(DROP.rare * (1 + friendPerk('rare')) * luck)) addGot(matId(g, 2), 1);
        if (info.boss && chance(DROP.bossRare * luck)) addGot(matId(g, 3), 1);
        const dropW = WEAPONS.find((w) => w.how === 'drop' && w.gate === g);
        if (dropW && chance(DROP.weapon * luck)) b.weapons.push(dropW.id);
        if (info.train) {
            // 修行場: その属性の防具とお守りが出やすく、ここだけの武器がある
            const tW = WEAPONS.find((w) => w.how === 'train' && w.el === info.el);
            if (tW && q.lv >= TRAIN_DROP.weaponLv && chance(TRAIN_DROP.weapon * luck)) b.weapons.push(tW.id);
            if (chance(TRAIN_DROP.armor * luck)) b.gear.push({ kind: 'armor', id: 'a' + g });
            if (chance(TRAIN_DROP.charm * luck)) b.gear.push({ kind: 'charm', id: pick(CHARMS).id });
        } else {
            const bossW = WEAPONS.find((w) => w.how === 'boss' && w.gate === g);
            if (info.boss && bossW && chance(DROP.bossWeapon * luck)) b.weapons.push(bossW.id);
            const srW = WEAPONS.find((w) => w.how === 'sr' && w.gate === g);
            if (info.boss && srW && chance(DROP.bossSR * luck)) b.weapons.push(srW.id);
            if (chance((info.boss ? GEAR_DROP.armorBoss : GEAR_DROP.armor) * luck)) b.gear.push({ kind: 'armor', id: 'a' + g });
            if (chance((info.boss ? GEAR_DROP.charmBoss : GEAR_DROP.charm) * luck)) b.gear.push({ kind: 'charm', id: pick(CHARMS).id });
        }
        if (chance(DROP.whet * (1 + friendPerk('whet')))) addGot('whet', 1);
        if (chance(DROP.awk * (1 + friendPerk('awk')))) addGot('awk', 1);
        if (info.deep && chance(DROP.deep)) addGot('deep', 1);
        if (info.boss) { mulYen = 2; mulExp = 2; }
        if (chance((info.boss ? KEY_DROP.boss : KEY_DROP.quest) * luck)) addGot('vkey', 1);
    }
    b.yen = Math.round(stageYen(info.d) * mulYen * (1 + friendPerk('yen') + charmV('gold')));
    b.exp = Math.round(stageExp(info.d) * mulExp * (1 + friendPerk('exp') + charmV('study')));
    // 持ち物に入れる
    Object.assign(b, earn(b.yen));
    Object.entries(b.got).forEach(([id, n]) => addItem(id, n));
    b.weapons.forEach((id) => newWeapon(state, id));
    b.gear.forEach((g) => Object.assign(g, gainGear(g.kind, g.id, info.d)));
    b.ups = gainExp(b.exp);
    const carBefore = careerStar();
    state.stats.stages++;
    if (careerStar() > carBefore) events.push({ type: 'career', star: careerStar() });
    // 熟練。深層はその階の怪物のゲートに数える
    if (info.gate && !info.train && !info.arena && (q.kind === 'gate' || q.kind === 'deep')) {
        const g = info.gate.index, before = masteryStar(g);
        state.runs[g]++;
        if (masteryStar(g) > before) events.push({ type: 'mastery', g, star: masteryStar(g) });
    }
    if (q.kind === 'gate') bountyAfterWin(b, info, q);
    state.stats.rare += b.rares.length + b.weapons.length + b.gear.length;
    // 進み
    if (q.kind === 'gate' && q.f > state.cleared[q.g]) {
        state.cleared[q.g] = q.f;
        if (q.f === FLOORS) storyOnce('out' + q.g);
    }
    if (q.kind === 'deep' && q.n > state.deepMax) {
        state.deepMax = q.n;
        // 節目の階を初めて越えたごほうび
        if (q.n % DEEP_EVERY === 0) {
            const r = deepReward(q.n);
            b.reward = { ...r, label: `${q.n} 階を越えたごほうび` };
            state.yen += r.yen;
            addItem('whet', r.whet); addItem('awk', r.awk);
            const c = { kind: 'charm', id: pick(CHARMS).id };
            Object.assign(c, gainGear(c.kind, c.id, info.d));
            b.gear.push(c);
            logB(`${q.n} 階を越えたごほうび  ${fmtN(r.yen)} 円`, 'win');
        }
    }
    if (q.kind === 'train' && q.lv > (state.train[q.el] || 0)) state.train[q.el] = q.lv;
    if (q.kind === 'arena' && q.k > state.arena) {
        // 階級を初めて勝ち抜いたごほうび
        state.arena = q.k;
        const r = arenaReward(q.k);
        b.reward = { ...r, label: `${info.arena.name}優勝のごほうび` };
        state.yen += r.yen;
        addItem('whet', r.whet); addItem('awk', r.awk);
        const c = { kind: 'charm', id: pick(CHARMS).id };
        Object.assign(c, gainGear(c.kind, c.id, info.d));
        b.gear.push(c);
        logB(`${info.arena.name}優勝  ${fmtN(r.yen)} 円`, 'win');
    }
    // 続けて回した分のまとめ
    if (session) {
        session.clears++;
        session.yen += b.yen;
        session.exp += b.exp;
        session.rares += b.rares.length + b.weapons.length + b.gear.length;
        Object.entries(b.got).forEach(([id, n]) => { session.got[id] = (session.got[id] || 0) + n; });
        b.weapons.forEach((id) => { session.weapons[id] = (session.weapons[id] || 0) + 1; });
    }
    logB(`クリア  ${fmtN(b.yen)} 円  経験 ${fmtN(b.exp)}`, 'win');
    if (b.premium) logB(`保険料  -${fmtN(b.premium)} 円`);
    if (b.repay) logB(`治療費のツケ  -${fmtN(b.repay)} 円`);
    if (q.kind === 'gate') b.offer = finishOffer(q);
    if (!info.raid) b.raid = maybeSpawnRaid();
    if (!info.raid && !b.offer) b.newOffer = maybeOffer();
    events.push({ type: 'win', q: { ...q }, rares: b.rares.slice(), weapons: b.weapons.slice(), gear: b.gear.slice(), ups: b.ups.slice(), raid: b.raid || null });
}
// 昇格試験に落ちた。治療費もけがもない
function failExam(why) {
    const b = battle;
    b.over = 'lose';
    b.examFail = why;
    logB(`不合格  ${why}`, 'hurt big');
    events.push({ type: 'examFail', why });
}
function lose() {
    const b = battle;
    if (b.info.exam) { failExam('倒れた'); return; }
    b.over = 'lose';
    b.fee = state.insured ? 0 : rescueFee();
    const paid = Math.min(state.yen, b.fee);
    state.yen -= paid;
    b.owe = b.fee - paid;
    state.debt += b.owe;
    b.hurt = !boardVals().tough;
    if (b.hurt) state.hurtAt = Date.now();
    logB('倒れた。救護班に外へ運び出された', 'hurt big');
    if (state.insured) logB('治療費は保険でまかなわれた');
    else logB(`治療費  ${fmtN(b.fee)} 円${b.owe ? `  うちツケ ${fmtN(b.owe)} 円` : ''}`, 'hurt');
    events.push({ type: 'lose', fee: b.fee, owe: b.owe, insured: state.insured, hurt: b.hurt });
}

// 賞金首
const bountyOpen = () => gatesCleared() >= BOUNTY_OPEN;
// 手配の階の幅。浅い階は 1 から 2 階、奥の階は 3 から 4 階
const bountyRange = (bt) => (bt.f <= 2 ? [1, 2] : [3, 4]);
const bountyLeftSec = (now = Date.now()) => Math.max(0, (state.bountyNext - now) / 1000);
// 手配書が届く。前の賞金首を倒して時間がたつと次が届く
function maybeBounty(now = Date.now()) {
    if (state.bounty || !bountyOpen() || now < state.bountyNext) return null;
    const gs = state.cleared.map((c, g) => (c >= FLOORS ? g : -1)).filter((g) => g >= 0);
    const fresh = BOUNTIES.map((B, i) => i).filter((i) => !state.bountyKills[i]);
    const id = fresh.length ? pick(fresh) : pick(BOUNTIES.map((B, i) => i).filter((i) => i !== state.bountyLast));
    state.bounty = { id, g: pick(gs), f: rndInt(1, FLOORS - 1), d: Math.max(4, maxD()), known: false };
    events.push({ type: 'bounty', bt: state.bounty });
    return state.bounty;
}
// ゲートの階を越えたあと。賞金首を倒したか、手配の幅のほかの階なら痕跡を見つける
function bountyAfterWin(b, info, q) {
    const bt = state.bounty;
    if (!bt || bt.g !== q.g) return;
    if (info.bounty) {
        const B = BOUNTIES[bt.id], r = bountyReward(bt.d);
        state.bounty = null;
        state.bountyLast = bt.id;
        state.bountyNext = Date.now() + BOUNTY_WAIT * 1000;
        state.bountyKills[bt.id] = (state.bountyKills[bt.id] || 0) + 1;
        state.stats.bounties++;
        b.reward = { ...r, label: `${B.name}の懸賞金` };
        state.yen += r.yen;
        addItem('whet', r.whet); addItem('awk', r.awk);
        const c = { kind: 'charm', id: pick(CHARMS).id };
        Object.assign(c, gainGear(c.kind, c.id, bt.d));
        b.gear.push(c);
        logB(`${B.name}の懸賞金  ${fmtN(r.yen)} 円`, 'win');
        return;
    }
    const [lo, hi] = bountyRange(bt);
    if (!bt.known && q.f >= lo && q.f <= hi) {
        bt.known = true;
        logB(`${BOUNTIES[bt.id].name}の痕跡  ${bt.f} 階にいる`, 'win');
        events.push({ type: 'bountyTrace', bt });
    }
}

// レイド
function maybeSpawnRaid() {
    if (gatesCleared() < 1 || state.raids.length >= RAID_MAX || !chance(RAID_CHANCE)) return null;
    return spawnRaid();
}
function spawnRaid(el = pick(ELEMENTS).id) {
    const d = Math.max(4, maxD()) + rndInt(0, 3);
    const hp = Math.round(enemyHp(d) * RAID_HP_MUL);
    const r = { rid: ++state.raidSeq, el, d, maxHp: hp, mine: 0, born: Date.now() };
    state.raids.push(r);
    events.push({ type: 'raid', r });
    return r;
}
// ほかの探索者も戦っていて、放っておいても RAID_TIME で倒される
const othersDmg = (r, t = Date.now()) => r.maxHp * Math.min(1, Math.max(0, t - r.born) / (RAID_TIME * 1000));
const raidHp = (r, t = Date.now()) => Math.max(0, Math.round(r.maxHp - r.mine - othersDmg(r, t)));
const evacuating = (r, t = Date.now()) => t - r.born < EVAC_TIME * 1000;
const evacLeftSec = (r, t = Date.now()) => Math.max(0, EVAC_TIME - (t - r.born) / 1000);
// ほかの探索者が倒した緊急討伐を片付け、与えた傷の割合に応じて依頼料などを受け取る
function settleRaids() {
    const now = Date.now();
    const fighting = battle && !battle.over && battle.q.kind === 'raid' ? battle.q.rid : null;
    const done = state.raids.filter((r) => r.rid !== fighting && raidHp(r, now) <= 0);
    done.forEach((r) => {
        state.raids = state.raids.filter((x) => x.rid !== r.rid);
        const share = Math.min(1, r.mine / r.maxHp);
        const res = { type: 'raidDone', r, share, yen: 0, exp: 0, frags: 0, ups: [] };
        if (share > 0) {
            res.yen = Math.round(stageYen(r.d) * 6 * (1 + RANK_FEE * state.hrank) * (1 + friendPerk('raid')) * share);
            res.exp = Math.round(stageExp(r.d) * 6 * share);
            res.frags = Math.round(3 * share);
            Object.assign(res, earn(res.yen));
            addItem('frag_' + r.el, res.frags);
            res.ups = gainExp(res.exp);
        }
        events.push(res);
    });
    return done.length;
}

// 指名の依頼。越えたことのある階の掃討を名指しで頼まれる
function maybeOffer() {
    if (state.offers.length >= OFFER_MAX || !chance(offerChance(hunterRank()))) return null;
    return makeOffer();
}
function makeOffer() {
    const gs = state.cleared.map((c, g) => (c > 0 ? g : -1)).filter((g) => g >= 0 && !state.offers.some((o) => o.g === g));
    if (!gs.length || state.offers.length >= OFFER_MAX) return null;
    const g = pick(gs), f = rndInt(1, state.cleared[g]);
    const o = { id: ++state.offerSeq, who: rndInt(0, CLIENTS.length - 1), g, f, yen: Math.round(offerYen(gateD(g, f), hunterRank()) * (1 + friendPerk('offer'))), until: Date.now() + OFFER_TIME * 1000 };
    state.offers.push(o);
    storyOnce('offer');
    events.push({ type: 'offer', o });
    return o;
}
// 指名の階を越えたら、依頼料を受け取る
function finishOffer(q) {
    const o = state.offers.find((x) => x.g === q.g && x.f === q.f);
    if (!o) return null;
    state.offers = state.offers.filter((x) => x !== o);
    const res = { ...o, ...earn(o.yen) };
    addItem('whet', 1);
    logB(`指名の依頼を果たした  ${fmtN(o.yen)} 円`, 'win');
    events.push({ type: 'offerDone', o: res });
    return res;
}
function expireOffers(now = Date.now()) {
    const n = state.offers.length;
    state.offers = state.offers.filter((o) => o.until > now);
    return n - state.offers.length;
}

// ---------- 行動 ----------
// 返り値: 動けたか
function act(kind, id) {
    const b = battle;
    if (!b || b.over) return false;
    b.lastHit = null; b.lastHurt = null;
    b.actSeq = (b.actSeq || 0) + 1;
    if (kind === 'attack') {
        doAttack();
        if (b.enemy.hp <= 0) onKill();
        else enemyTurn();
        if (!b.over) endTurn();
        if (!b.over && b.info.exam && b.turn > b.info.exam.turns) failExam('時間切れ');
        return true;
    }
    if (kind === 'potion') {
        if (potionsLeft(b) <= 0 || (b.php >= b.pmax && !Object.keys(b.pdown).length)) return false;
        // 支給の分から使い、なくなったら買った分を使う
        if (b.potions > 0) b.potions--;
        else { state.meds--; b.medUsed++; }
        const h = Math.round(b.pmax * POTION_HEAL * (1 + charmV('medic')));
        b.php = Math.min(b.pmax, b.php + h);
        logB(`回復薬  +${fmtN(h)}${cureAilments() ? '  治った' : ''}`, 'heal');
        return true;
    }
    if (kind === 'abil') return useAbility(id);
    return false;
}
function abilReady(id) {
    const b = battle;
    return !!(b && !b.over && state.abil[id] && abilOwned(id) && state.equip.includes(id) && !(b.cd[id] > 0));
}
function useAbility(id) {
    const b = battle, a = ABIL_BY_ID[id];
    if (!abilReady(id)) return false;
    const lv = state.abil[id];
    const v = a.v(lv);
    let text = a.name;
    if (a.kind === 'dmg' || a.kind === 'drain') {
        const dmg = hurtEnemy(atkNow() * v * hitMul() * rnd(0.97, 1.03));
        text += `  ${fmtN(dmg)}`;
        if (a.kind === 'drain') { const h = Math.round(dmg * 0.3); b.php = Math.min(b.pmax, b.php + h); text += `  +${fmtN(h)}`; }
        b.lastHit = { kind: 'abil', dmg };
    } else if (a.kind === 'heal') {
        const h = Math.round(b.pmax * v);
        b.php = Math.min(b.pmax, b.php + h);
        text += `  +${fmtN(h)}${cureAilments() ? '  治った' : ''}`;
    } else if (a.kind === 'buff') {
        b.buffs[a.key] = { v, turns: a.turns };
    } else if (a.kind === 'debuff') {
        b.ebuffs[a.key] = { v, turns: a.turns };
    } else if (a.kind === 'charge') {
        b.charge = Math.min(100, b.charge + v);
    } else if (a.kind === 'stall') {
        b.enemy.ct = Math.max(0, b.enemy.ct - 1);
    }
    b.cd[id] = abilCd(a, lv);
    logB(text, 'abil');
    sayRage();
    if (b.enemy.hp <= 0) onKill();
    return true;
}
function usePotion() { return act('potion'); }
// 残りの回復薬。支給の分と、持ち込める買った分
const medsLeft = (b = battle) => (b.info.exam ? 0 : Math.max(0, Math.min(MED_CARRY - (b.medUsed || 0), state.meds)));
const potionsLeft = (b = battle) => b.potions + medsLeft(b);

// オートで次にすること
function autoChoice() {
    const b = battle;
    const ratio = b.php / b.pmax;
    if (potionsLeft(b) > 0 && ratio < 0.35) return ['potion'];
    const e = b.enemy;
    for (const id of state.equip) {
        if (!abilReady(id)) continue;
        const a = ABIL_BY_ID[id];
        if (a.kind === 'heal' && ratio >= 0.6 && !b.pdown.poison && !b.pdown.burn) continue;
        if ((a.key === 'guard' || a.kind === 'stall') && e.ct < e.ctMax - 1) continue;
        if (a.key === 'cut' && e.ct < e.ctMax - 1 && ratio > 0.5) continue;
        if (a.kind === 'buff' && b.buffs[a.key]) continue;
        if (a.kind === 'debuff' && b.ebuffs[a.key]) continue;
        if (a.kind === 'charge' && b.charge >= 100) continue;
        return ['abil', id];
    }
    return ['attack'];
}
// オートで 1 回動く
function autoStep() {
    if (!battle || battle.over) return false;
    const [k, id] = autoChoice();
    return act(k, id);
}

// ---------- 目標 ----------
function goalValue(g) {
    switch (g.type) {
        case 'power': return power();
        case 'gate': return gatesCleared();
        case 'raid': return state.stats.raids;
        case 'deep': return state.deepMax;
        case 'rare': return state.stats.rare;
        case 'arms': return Object.keys(state.dex).length;
        case 'uncap': return state.weapons.filter((w) => w.star >= STAR_MAX).length;
        case 'kill': return state.stats.kills;
        case 'fame': return hunterRank();
        case 'stage': return state.stats.stages;
        case 'sold': return state.stats.sold;
        case 'lv': return state.lv;
        case 'abil': return Object.keys(state.abil).length;
        case 'play': return Math.floor(state.stats.playSec / 3600);
        case 'board': return Object.keys(state.board).length;
        case 'arena': return state.arena;
        case 'vault': return state.stats.vaults;
        default: return 0;
    }
}
const goalReady = (g) => !state.goals[g.id] && goalValue(g) >= g.n;
// 依頼の場所が開いているか。開く前の場所の依頼は頼まない
function goalOpen(g) {
    switch (g.type) {
        case 'deep': return deepOpen();
        case 'arena': return arenaOpen(g.n);
        case 'vault': return vaultOpen();
        default: return true;
    }
}
const readyGoals = () => GOALS.filter(goalReady);
function claimGoal(id, reward) {
    const g = GOAL_BY_ID[id];
    if (!g || !goalReady(g)) return null;
    state.goals[id] = Date.now();   // 報告した時刻。会話の並びに使う
    grant(reward || g.reward);
    return g;
}
function grant(r) {
    Object.entries(r).forEach(([k, v]) => {
        if (k === 'yen') state.yen += v;
        else addItem(k, Math.max(1, Math.round(v)));
    });
}

// ---------- メッセージ ----------
// 人ごとの会話。log は届いた順のやりとり、goal はいま頼まれている依頼（1 人に 1 件）、talk は返事を待っている雑談（'greet' は最初のあいさつ）
const CHAT_LOG_MAX = 80;
const CHAT_GOAL_WAIT = [60, 180];      // 報告してから次の依頼が届くまでの秒数
const CHAT_TALK_WAIT = [15, 30];       // 雑談のあいだの分数
const CHAT_FIRST_TALK = [5, 10];       // 出会ってから最初の雑談までの分数
// 友好度の段階（0 から）
function friendLv(who) {
    const c = state.chat[who];
    if (!c) return 0;
    if (c.love) return FRIEND_LOVE;
    let lv = 0;
    FRIEND_LV.forEach((need, i) => { if (c.fp >= need) lv = i; });
    return lv;
}
// 特典の合計。key ごとに、その特典を持つ人の段階で決まる
const friendPerk = (key) => Object.keys(CHAT).reduce((a, who) => a + (CHAT[who].perk.key === key ? CHAT[who].perk.per * friendLv(who) : 0), 0);
const rescueFee = () => Math.round(RESCUE_FEE * Math.max(0.2, 1 - friendPerk('rescue')));
// 依頼の報酬。友好度の段階で増える
function goalReward(who, g) {
    const m = 1 + FRIEND_REWARD * friendLv(who);
    return Object.fromEntries(Object.entries(g.reward).map(([k, v]) => [k, Math.round(v * m)]));
}
// 友好度を上げる。段階が上がったら贈り物が届く
function addFriend(who, n, now) {
    const c = state.chat[who], before = friendLv(who);
    c.fp += n;
    const lv = friendLv(who);
    if (c.ex) return lv > before;
    for (let l = before + 1; l <= lv; l++) {
        const r = FRIEND_GIFT[l];
        grant(r);
        chatPush(c, { t: now + 1 + l, text: CHAT[who].gifts[l - 1], r, up: l });
        c.unread++;
    }
    return lv > before;
}
// 告白が届くか: 親友になり、待ってもらった時間が過ぎた。元恋人ならよりを戻す話になる
const canConfess = (who, now) => !!CHAT[who].confess && friendLv(who) === FRIEND_LV.length - 1 && now >= (state.chat[who].confessAt || 0);
// 恋人と別れる。元恋人になり、友好度が下がる。plead のある人は食い下がり、その返事で決まる
function breakUp(who, now = Date.now()) {
    const c = state.chat[who];
    if (!c || !c.love || c.talk === 'plead') return false;
    if (CHAT[who].plead) {
        chatPush(c, { t: now, me: 1, text: BREAK_UP });
        CHAT[who].plead[0].forEach((text, i) => chatPush(c, { t: now + 1 + i, text }));
        c.talk = 'plead';
        return true;
    }
    endLove(who, now, BREAK_UP, CHAT[who].exBye);
    return true;
}
function endLove(who, now, mine, reply) {
    const c = state.chat[who];
    delete c.love;
    c.ex = 1;
    c.fp = EX_FP;
    if (c.talk === 'confess' || c.talk >= CHAT[who].talks.length + CHAT[who].talks2.length) c.talk = null;
    c.used = [];
    c.confessAt = 0;
    c.talkAt = now + rnd(...CHAT_TALK_WAIT) * 60000;
    chatPush(c, { t: now, me: 1, text: mine });
    chatPush(c, { t: now + 1, text: reply, ex: 1 });
}
// 返事を待っている話の、返事 2 つ
function talkPairs(who, talk) {
    if (talk === 'greet') return CHAT[who].greet[1];
    if (talk === 'confess') return CHAT[who].confess[1];
    if (talk === 'reunion') return CHAT[who].reunion[1];
    if (talk === 'plead') return CHAT[who].plead[1];
    const t = talkDef(who, talk);
    return t ? t[1] : null;
}
function chatPush(c, e) {
    c.log.push(e);
    if (c.log.length > CHAT_LOG_MAX) c.log.splice(0, c.log.length - CHAT_LOG_MAX);
}
function meet(who, now) {
    const c = { log: [], unread: 1, fp: 0, goal: null, next: 0, talk: 'greet', talkAt: now + rnd(...CHAT_FIRST_TALK) * 60000, used: [],
        prior: GOALS.filter((g) => g.who === who && state.goals[g.id]).length, confessAt: 0 };
    chatPush(c, { t: now, text: CHAT[who].greet[0] });
    state.chat[who] = c;
}
// 次に頼む依頼。種類ごとのまだ果たしていない最初の依頼のうち、いちばん進んでいるもの
function nextGoalFor(who) {
    let best = null, bestR = -1;
    const seen = new Set();
    for (const g of GOALS) {
        if (g.who !== who || state.goals[g.id] || seen.has(g.type)) continue;
        seen.add(g.type);
        if (!goalOpen(g)) continue;
        const r = Math.min(1, goalValue(g) / g.n);
        if (r > bestR) { best = g; bestR = r; }
    }
    return best;
}
// 返事をしないでいると、続けてメッセージが届く。届いた数は最後の自分の言葉からの nag の数で数える
function nag(who, now) {
    const c = state.chat[who], list = CHAT[who].nags;
    if (!list || c.ex || c.talk == null) return false;
    const last = c.log[c.log.length - 1];
    if (!last || last.me || now < last.t + NAG_WAIT * 1000) return false;
    let n = 0;
    for (let i = c.log.length - 1; i >= 0 && !c.log[i].me; i--) if (c.log[i].nag) n++;
    if (n >= list.length) return false;
    chatPush(c, { t: now, text: list[n], nag: 1 });
    c.unread++;
    return true;
}
// 時間で届くメッセージ。返り値: メッセージが届いた人
function chatTick(now) {
    const got = [];
    for (const [who, def] of Object.entries(CHAT)) {
        if (!state.chat[who]) {
            if (state.story[def.meet]) { meet(who, now); got.push(who); }
            continue;
        }
        const c = state.chat[who];
        if (nag(who, now)) got.push(who);
        if (c.talk === 'greet') continue;
        if (!c.goal && now >= c.next) {
            const g = nextGoalFor(who);
            if (g) { c.goal = g.id; chatPush(c, { t: now, g: g.id }); c.unread++; got.push(who); continue; }
            c.next = now + 600000;
        }
        if (c.talk === null && now >= c.talkAt && canConfess(who, now)) {
            c.talk = c.ex ? 'reunion' : 'confess';
            chatPush(c, { t: now, text: def[c.talk][0] }); c.unread++; got.push(who);
        } else if (c.talk === null && now >= c.talkAt) {
            const lv = friendLv(who), n1 = def.talks.length, n2 = n1 + def.talks2.length, n3 = n2 + (def.talks3 || []).length;
            const kind = (i) => (i < n1 ? 1 : i < n2 ? lv >= FRIEND_TALK2 : i < n3 ? lv >= FRIEND_LOVE : 0);
            const all = talkList(who).map((_, i) => i).filter((i) => (c.ex ? i >= n3 : kind(i)));
            let free = all.filter((i) => !c.used.includes(i));
            if (!free.length) { c.used = c.used.slice(-1); free = all.filter((i) => !c.used.includes(i)); }
            const i = pick(free);
            c.talk = i; c.used.push(i);
            chatPush(c, { t: now, text: talkDef(who, i)[0] }); c.unread++; got.push(who);
        }
    }
    return got;
}
// 雑談やあいさつに返事をする。i は選んだ返事の番号
function chatReply(who, i, now = Date.now()) {
    const c = state.chat[who];
    if (!c || c.talk === null) return false;
    const pair = (talkPairs(who, c.talk) || [])[i];
    if (!pair) return false;
    if (c.talk === 'confess' || c.talk === 'reunion') return confessReply(who, i, pair, now);
    if (c.talk === 'plead') {
        c.talk = null;
        if (i === 0) endLove(who, now, pair[0], pair[1]);
        else { chatPush(c, { t: now, me: 1, text: pair[0] }); chatPush(c, { t: now + 1, text: pair[1] }); }
        return true;
    }
    const like = CHAT[who].likes[c.talk === 'greet' ? 0 : 1 + c.talk] === i;
    chatPush(c, { t: now, me: 1, text: pair[0] });
    chatPush(c, Object.assign({ t: now + 1, text: pair[1] }, like ? { like: 1 } : {}));
    if (c.talk === 'greet') c.next = now + 20000;
    addFriend(who, like ? FRIEND_LIKE : FRIEND_REPLY, now + 1);
    c.talk = null;
    c.talkAt = now + rnd(...CHAT_TALK_WAIT) * 60000;
    return true;
}
// 告白とよりを戻す話への返事。1 つ目なら恋人になり、2 つ目なら少し待ってもらう。贈り物は初めて恋人になったときだけ
function confessReply(who, i, pair, now) {
    const c = state.chat[who], again = c.talk === 'reunion';
    chatPush(c, { t: now, me: 1, text: pair[0] });
    chatPush(c, Object.assign({ t: now + 1, text: pair[1] }, i === 0 && again ? { up: FRIEND_LOVE } : {}));
    c.talk = null;
    c.talkAt = now + rnd(...CHAT_TALK_WAIT) * 60000;
    if (i === 0 && again) {
        delete c.ex;
        c.love = 1;
    } else if (i === 0) {
        c.love = 1;
        const r = FRIEND_GIFT[FRIEND_LOVE];
        grant(r);
        chatPush(c, { t: now + 2, text: CHAT[who].loveGift, r, up: FRIEND_LOVE });
    } else c.confessAt = now + CONFESS_WAIT * 1000;
    return true;
}
// 頼まれている依頼を報告する。返り値: 果たした依頼
function chatReport(who, now = Date.now()) {
    const c = state.chat[who];
    const r = c && c.goal && GOAL_BY_ID[c.goal] && goalReward(who, GOAL_BY_ID[c.goal]);
    const g = r && claimGoal(c.goal, r);
    if (!g) return null;
    chatPush(c, { t: now, me: 1, g: g.id });
    const lv = friendLv(who);
    const lines = c.ex ? CHAT[who].exThanks : lv >= FRIEND_LOVE && chance(0.6) ? CHAT[who].thanks3 : lv >= FRIEND_THANKS2 && chance(0.5) ? CHAT[who].thanks2 : CHAT[who].thanks[g.type];
    chatPush(c, { t: now + 1, text: pick(lines), r });
    c.goal = null;
    c.next = now + rnd(...CHAT_GOAL_WAIT) * 1000;
    addFriend(who, FRIEND_GOAL, now + 1);
    return Object.assign({}, g, { got: r });
}
const chatGoal = (who) => (state.chat[who] && state.chat[who].goal ? GOAL_BY_ID[state.chat[who].goal] : null);
// 会話の一覧の数字: 読んでいないメッセージ。なければ報告できる依頼
const chatBadge = (who) => { const c = state.chat[who]; return !c ? 0 : c.unread || (chatGoal(who) && goalReady(chatGoal(who)) ? 1 : 0); };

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
// 同期で、どちらの記録かを見分けるための短いまとめ
function saveSummary(raw) {
    try {
        const p = JSON.parse(raw);
        if (p.saveVersion !== SAVE_VERSION) return { rank: 0, yen: 0, at: Number(p.lastTick) || 0, old: true };
        return { name: cleanName(p.name), rank: Math.min(HUNTER_RANKS.length - 1, Math.floor(Number(p.hrank) || 0) + (p.rankF ? 0 : 1)), yen: Math.floor(Number(p.yen) || 0), at: Number(p.lastTick) || 0 };
    } catch (e) { return null; }
}

const num = (v, d = 0) => (typeof v === 'number' && isFinite(v) && v >= 0 ? v : d);
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});

// 読み込んだ中身を初期値と合わせ、型をそろえる。前の作りの記録は使わない
function mergeState(p) {
    const s = makeDefault();
    if (!p || typeof p !== 'object' || p.saveVersion !== SAVE_VERSION) return s;
    // 前の版のランクは経験の段に変わった
    s.lv = Math.min(LV_MAX, Math.max(1, Math.floor(num(p.lv, num(p.rank, 1)))));
    s.slots = Math.min(SLOT_MAX, Math.max(SLOT_MIN, Math.floor(num(p.slots, Math.min(10, 3 + Math.floor(num(p.rank, 1) / 6))))));
    // F ランクを足す前の記録は、同じ文字のランクに直す
    s.hrank = Math.min(HUNTER_RANKS.length - 1, Math.floor(num(p.hrank)) + (p.rankF ? 0 : 1));
    s.exp = Math.floor(num(p.exp));
    s.yen = Math.floor(num(p.yen));
    s.meds = Math.min(MED_MAX, Math.max(0, Math.floor(num(p.meds))));
    s.debt = Math.max(0, Math.floor(num(p.debt)));
    s.insured = !!p.insured;
    s.hurtAt = Math.max(0, num(p.hurtAt));
    Object.entries(obj(p.inv)).forEach(([id, n]) => { if (ITEM_BY_ID[id] && num(n) > 0) s.inv[id] = Math.floor(n); });
    if (Array.isArray(p.weapons)) {
        const seen = new Set();
        s.weapons = p.weapons.filter((w) => w && WEAPON_BY_ID[w.id] && Number.isInteger(w.uid) && !seen.has(w.uid) && seen.add(w.uid)).map((w) => {
            const star = Math.min(STAR_MAX, Math.floor(num(w.star)));
            return { uid: w.uid, id: w.id, star, lv: Math.min(STAR_MAX_LV[star], Math.max(1, Math.floor(num(w.lv, 1)))), exp: Math.floor(num(w.exp)), slv: Math.min(SLV_MAX, Math.max(1, Math.floor(num(w.slv, 1)))), lock: !!w.lock };
        });
        s.wseq = Math.max(Math.floor(num(p.wseq)), ...s.weapons.map((w) => w.uid), 0);
    }
    Object.keys(obj(p.dex)).forEach((id) => { if (WEAPON_BY_ID[id]) s.dex[id] = true; });
    s.weapons.forEach((w) => { s.dex[w.id] = true; });
    const uids = new Set(s.weapons.map((w) => w.uid));
    if (Array.isArray(p.grids)) {
        s.grids = s.grids.map((g0, i) => {
            const g = obj(p.grids[i]);
            const main = uids.has(g.main) ? g.main : null;
            const subs = Array.isArray(g.subs) ? [...new Set(g.subs.filter((u) => uids.has(u) && u !== main))].slice(0, s.slots - 1) : [];
            return { main, subs };
        });
    }
    if (!s.weapons.length) { const w = newWeapon(s, STARTER_WEAPON); s.grids[0].main = w.uid; }
    s.grids.forEach((g) => { if (g.main === null) g.main = s.weapons[0].uid; g.subs = g.subs.filter((u) => u !== g.main); });
    s.grid = Math.min(GRID_SETS - 1, Math.floor(num(p.grid)));
    s.abil = {};
    Object.entries(obj(p.abil)).forEach(([id, lv]) => { if (ABIL_BY_ID[id] && num(lv) >= 1) s.abil[id] = Math.min(ABIL_MAX, Math.floor(lv)); });
    if (!s.abil.slash) s.abil.slash = 1;
    // 盤。前の修練は盤に変わったので、点は戻る
    Object.keys(obj(p.board)).forEach((k) => { if (BOARD_BY_KEY[k] && k !== BOARD_CENTER && p.board[k]) s.board[k] = true; });
    s.mpBonus = Math.floor(num(p.mpBonus));
    if (Object.keys(s.board).reduce((t, k) => t + BOARD_BY_KEY[k].cost, 0) > s.lv - 1 + s.mpBonus) s.board = {};
    BOARD.forEach((n) => { if (n.abil && s.board[n.key] && !s.abil[n.abil]) s.abil[n.abil] = 1; });
    s.equip = Array.isArray(p.equip) ? [...new Set(p.equip.filter((id) => s.abil[id] && abilOwned(id, s.board)))].slice(0, abilSlots(s.board)) : ['slash'];
    if (!s.equip.length) s.equip = ['slash'];
    if (Array.isArray(p.cleared)) s.cleared = GATES.map((g, i) => Math.min(FLOORS, Math.floor(num(p.cleared[i]))));
    s.deepMax = Math.floor(num(p.deepMax));
    s.arena = Math.min(ARENA.length, Math.floor(num(p.arena)));
    if (Array.isArray(p.runs)) s.runs = GATES.map((g, i) => Math.max(0, Math.floor(num(p.runs[i]))));
    const bt = obj(p.bounty);
    if (BOUNTIES[bt.id] && Number.isInteger(bt.g) && GATES[bt.g] && s.cleared[bt.g] >= FLOORS && Number.isInteger(bt.f) && bt.f >= 1 && bt.f < FLOORS)
        s.bounty = { id: bt.id, g: bt.g, f: bt.f, d: Math.max(1, Math.floor(num(bt.d, 4))), known: !!bt.known };
    s.bountyNext = num(p.bountyNext);
    if (BOUNTIES[p.bountyLast]) s.bountyLast = p.bountyLast;
    Object.entries(obj(p.bountyKills)).forEach(([id, n]) => { if (BOUNTIES[id] && num(n) >= 1) s.bountyKills[id] = Math.floor(n); });
    s.train = {};
    Object.entries(obj(p.train)).forEach(([el, lv]) => { if (EL_BY_ID[el] && num(lv) >= 1) s.train[el] = Math.min(TRAIN_LVS.length, Math.floor(lv)); });
    const sel = obj(p.sel);
    if (sel.kind === 'gate' && Number.isInteger(sel.g) && Number.isInteger(sel.f)) s.sel = { kind: 'gate', g: sel.g, f: sel.f };
    if (sel.kind === 'deep' && Number.isInteger(sel.n)) s.sel = { kind: 'deep', n: sel.n };
    if (sel.kind === 'arena' && Number.isInteger(sel.k)) s.sel = { kind: 'arena', k: sel.k };
    if (sel.kind === 'train' && EL_BY_ID[sel.el] && Number.isInteger(sel.lv)) s.sel = { kind: 'train', el: sel.el, lv: sel.lv };
    if (Array.isArray(p.raids)) s.raids = p.raids.filter((r) => r && EL_BY_ID[r.el] && Number.isInteger(r.rid) && num(r.maxHp) > 0).slice(0, RAID_MAX)
        .map((r) => {
            const maxHp = num(r.maxHp);
            // 前の版は時間で消えた。現れた時刻と与えた傷に直す
            const born = r.born !== undefined ? num(r.born) : num(r.until) - RAID_TIME * 1000;
            const mine = r.mine !== undefined ? num(r.mine) : Math.max(0, maxHp - num(r.hp, maxHp));
            return { rid: r.rid, el: r.el, d: Math.floor(num(r.d)), maxHp, mine: Math.min(maxHp, mine), born };
        });
    s.raidSeq = Math.max(Math.floor(num(p.raidSeq)), ...s.raids.map((r) => r.rid), 0);
    if (Array.isArray(p.offers)) s.offers = p.offers.filter((o) => o && Number.isInteger(o.id) && Number.isInteger(o.g) && GATES[o.g] && Number.isInteger(o.f) && o.f >= 1 && o.f <= FLOORS && CLIENTS[o.who])
        .slice(0, OFFER_MAX).map((o) => ({ id: o.id, who: o.who, g: o.g, f: o.f, yen: Math.floor(num(o.yen)), until: num(o.until) }));
    s.offerSeq = Math.max(Math.floor(num(p.offerSeq)), ...s.offers.map((o) => o.id), 0);
    Object.entries(obj(p.armors)).forEach(([id, a]) => {
        if (!ARMOR_BY_ID[id] || !a || typeof a !== 'object') return;
        s.armors[id] = { lv: Math.min(ARMOR_LV_MAX, Math.max(1, Math.floor(num(a.lv, 1)))), exp: Math.floor(num(a.exp)) };
    });
    s.armor = s.armors[p.armor] ? p.armor : null;
    Object.entries(obj(p.charms)).forEach(([id, n]) => { if (CHARM_BY_ID[id] && num(n) >= 1) s.charms[id] = Math.min(CHARM_MAX, Math.floor(n)); });
    s.charm = s.charms[p.charm] ? p.charm : null;
    s.auto = !!p.auto;
    if (typeof p.hero === 'string' && (self.PORTRAITS || []).includes(p.hero)) s.hero = p.hero;
    s.name = cleanName(p.name);
    Object.keys(obj(p.story)).forEach((k) => { if (STORY[k]) s.story[k] = true; });
    Object.entries(obj(p.goals)).forEach(([id, v]) => { if (GOAL_BY_ID[id]) s.goals[id] = Number.isFinite(v) && v > 0 ? v : true; });
    Object.entries(obj(p.chat)).forEach(([who, c]) => {
        if (!CHAT[who] || !c || typeof c !== 'object') return;
        const reward = (r) => Object.fromEntries(Object.entries(obj(r)).filter(([k, v]) => (k === 'yen' || ITEM_BY_ID[k]) && num(v) > 0).map(([k, v]) => [k, num(v)]));
        const log = (Array.isArray(c.log) ? c.log : []).filter((e) => e && num(e.t) > 0 && (typeof e.text === 'string' || GOAL_BY_ID[e.g])).slice(-CHAT_LOG_MAX)
            .map((e) => Object.assign({ t: e.t }, e.me ? { me: 1 } : {}, typeof e.text === 'string' ? { text: e.text.slice(0, 400) } : { g: e.g }, e.r ? { r: reward(e.r) } : {},
                e.like ? { like: 1 } : {}, Number.isInteger(e.up) && FRIEND_NAMES[e.up] ? { up: e.up } : {}, e.ex ? { ex: 1 } : {}, e.nag ? { nag: 1 } : {}));
        const goal = GOAL_BY_ID[c.goal] && GOAL_BY_ID[c.goal].who === who && !s.goals[c.goal] ? c.goal : null;
        const talk = c.talk === 'greet' ? 'greet' : (c.talk === 'confess' || c.talk === 'reunion') && CHAT[who].confess ? c.talk : c.talk === 'plead' && c.love && CHAT[who].plead ? 'plead' : Number.isInteger(c.talk) && talkDef(who, c.talk) ? c.talk : null;
        s.chat[who] = { log, unread: Math.floor(num(c.unread)), fp: Math.floor(num(c.fp)), goal, next: num(c.next), talk, talkAt: num(c.talkAt),
            used: (Array.isArray(c.used) ? c.used : []).filter((i) => Number.isInteger(i) && talkDef(who, i)), prior: Math.floor(num(c.prior)), confessAt: num(c.confessAt) };
        if (c.love && CHAT[who].confess) s.chat[who].love = 1;
        else if (c.ex && CHAT[who].confess) s.chat[who].ex = 1;
    });
    const st = obj(p.stats);
    ['kills', 'stages', 'raids', 'rare', 'sold', 'vaults', 'bounties', 'playSec'].forEach((k) => { s.stats[k] = num(st[k]); });
    s.stats.started = num(st.started, s.stats.started);
    const set = obj(p.settings);
    if (['auto', 'light', 'dark'].includes(set.theme)) s.settings.theme = set.theme;
    s.lastTick = num(p.lastTick, Date.now());
    s.appVersion = typeof p.appVersion === 'string' ? p.appVersion : APP_VERSION;
    return s;
}

// 読み込み。返り値: { source, prevVersion, oldSave, corrupt }
async function loadGame() {
    const r = await SaveStore.load();
    if (r.corruptRaw) SaveStore.keepCorrupt(r.corruptRaw);
    if (!r.raw) { state = makeDefault(); return { source: r.source, corrupt: !!r.corruptRaw }; }
    const p = JSON.parse(r.raw);
    const oldSave = !p || p.saveVersion !== SAVE_VERSION;
    state = mergeState(p);
    const prevVersion = oldSave ? (typeof p.appVersion === 'string' ? p.appVersion : '1.0') : state.appVersion;
    if (prevVersion !== APP_VERSION) SaveStore.keepPreUpdate(r.raw);
    return { source: r.source, prevVersion, oldSave, corrupt: !!r.corruptRaw };
}

async function resetGame() {
    resetting = true;
    await SaveStore.clearAll();
}
