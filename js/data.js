// ゲームの表: 属性・ゲート・敵・素材・武器・能力・修練・物語・目標
'use strict';

// ---------- 属性 ----------
const ELEMENTS = [
    { id: 'fire', name: '火', color: '#e0552f' },
    { id: 'water', name: '水', color: '#2f86d6' },
    { id: 'earth', name: '土', color: '#b0812d' },
    { id: 'wind', name: '風', color: '#3aa45b' },
    { id: 'light', name: '光', color: '#d2a91c' },
    { id: 'dark', name: '闇', color: '#8a55c9' },
];
const EL_BY_ID = Object.fromEntries(ELEMENTS.map((e) => [e.id, e]));
// 有利な相手: 火→風→土→水→火、光と闇はたがいに有利
const ADVANTAGE = { fire: 'wind', wind: 'earth', earth: 'water', water: 'fire', light: 'dark', dark: 'light' };
const hasAdv = (a, b) => ADVANTAGE[a] === b;
const ADV_DMG = 1.5;     // 有利な属性で攻めたとき
const DISADV_DMG = 0.75; // 不利な属性で攻めたとき
const ADV_CUT = 0.8;     // 有利な相手から受けるダメージ
const DISADV_CUT = 1.25; // 不利な相手から受けるダメージ

// ---------- 素材の珍しさ ----------
const RARITY = [
    null,
    { name: 'ふつう', cls: 'r1' },
    { name: '良品', cls: 'r2' },
    { name: 'レア', cls: 'r3' },
    { name: '超レア', cls: 'r4' },
];
// 武器の珍しさ
const W_RARITY = {
    N: { mul: 1, exp: 0.6, skill: 0.6, sell: 20 },
    R: { mul: 1.35, exp: 0.8, skill: 0.8, sell: 80 },
    SR: { mul: 1.8, exp: 1, skill: 1, sell: 400 },
    SSR: { mul: 2.4, exp: 1.3, skill: 1.4, sell: 3000 },
};

// ---------- 敵の強さ ----------
// d は難しさの段（ゲート g の f 階は g*5+f-1、深層 n 階は 55+n-1）
const enemyHp = (d) => Math.round(160 * Math.pow(1.15, d));
const enemyAtk = (d) => Math.round(21 * Math.pow(1.1, d));
const stageYen = (d) => Math.round(125 * Math.pow(1.15, d));
const stageExp = (d) => Math.round(50 * Math.pow(1.15, d));
const FLOORS = 5;
const WAVES = 3;
const DEEP_START = 55;
const BOSS_HP = 4;
const BOSS_ATK = 1.5;
const SPECIAL_MUL = 2.5;
const gateD = (g, f) => g * FLOORS + f - 1;
const deepD = (n) => DEEP_START + n - 1;

// ---------- ゲート ----------
// enemies: [名前, 形]。boss は 5 階の最後の敵。mats は ふつう・良品・レア・超レア
const GATES = [
    { id: 'g0', name: '駅前の地下道', rank: 'E', el: 'earth', desc: '帰り道の地下道に、ある日とつぜん開いたゲート。', enemies: [['泥スライム', 'blob'], ['地下ネズミ', 'beast'], ['石くれ', 'golem']], boss: ['地下道の主', 'beast'],
        mats: ['ぬめる粘液', '石くれの欠片', '地脈の結晶', '主の王冠'] },
    { id: 'g1', name: '廃校の旧校舎', rank: 'E', el: 'dark', desc: '取り壊しを待っていた校舎。夜になると廊下が伸びる。', enemies: [['影法師', 'ghost'], ['黒い蛾', 'bug'], ['歩く人体模型', 'knight']], boss: ['旧校舎の怪', 'ghost'],
        mats: ['影の糸', '黒い鱗粉', '夜光石', '校長室の鍵'] },
    { id: 'g2', name: '河川敷', rank: 'D', el: 'water', desc: '花火大会の会場だった河原。川の底がゲートになった。', enemies: [['水まりも', 'blob'], ['大ナマズ', 'serpent'], ['川鵜', 'bird']], boss: ['川の主', 'serpent'],
        mats: ['川の藻', 'まりもの核', '清流の真珠', '主のひげ'] },
    { id: 'g3', name: '高架下', rank: 'D', el: 'wind', desc: '高速道路の下。吹き抜ける風が刃になっている。', enemies: [['風切り鴉', 'bird'], ['疾風犬', 'beast'], ['つむじ', 'ghost']], boss: ['鴉の王', 'bird'],
        mats: ['風切り羽', 'つむじ砂', '疾風の羽根石', '鴉王の冠羽'] },
    { id: 'g4', name: '湾岸の工業地帯', rank: 'C', el: 'fire', desc: '止まったはずの溶鉱炉が、ひとりでに燃えている。', enemies: [['溶鉄スライム', 'blob'], ['火蜥蜴', 'serpent'], ['鉄くず人形', 'golem']], boss: ['鉄巨人', 'golem'],
        mats: ['鉄くず', '火蜥蜴の鱗', '溶鉄の結晶', '巨人の炉心'] },
    { id: 'g5', name: '閉鎖された大学病院', rank: 'C', el: 'light', desc: '白い光で満たされた病棟。まぶしすぎて影ができない。', enemies: [['光る目', 'eye'], ['白い蛾', 'bug'], ['白衣の像', 'knight']], boss: ['光輪の像', 'knight'],
        mats: ['白い羽', '光の涙', '聖光の結晶', '像の翼'] },
    { id: 'g6', name: '霧の埠頭', rank: 'B', el: 'water', desc: '貨物船ごと霧に飲まれた港。海の底へ道が続く。', enemies: [['大蟹', 'bug'], ['海蛇', 'serpent'], ['霧の亡霊', 'ghost']], boss: ['霧の大海蛇', 'serpent'],
        mats: ['潮の結晶', '大蟹の甲羅', '深海の真珠', '海神の鱗'] },
    { id: 'g7', name: '地下鉄の廃線', rank: 'B', el: 'earth', desc: '地図から消えた路線。線路は地の底まで伸びている。', enemies: [['岩蟲', 'bug'], ['坑道の巨人', 'golem'], ['土竜', 'beast']], boss: ['坑道の大百足', 'bug'],
        mats: ['岩蟲の殻', '坑道の鉱石', '地底の金剛石', '大百足の牙'] },
    { id: 'g8', name: '旧市街の大穴', rank: 'A', el: 'fire', desc: '街の真ん中にあいた大穴。底から熱い風が吹く。', enemies: [['炎獣', 'beast'], ['火竜の子', 'dragon'], ['溶岩巨人', 'golem']], boss: ['火竜', 'dragon'],
        mats: ['灼熱の灰', '炎獣のたてがみ', '竜血の結晶', '火竜の逆鱗'] },
    { id: 'g9', name: '東京湾の塔', rank: 'S', el: 'wind', desc: '一夜で海から生えた塔。雲の上まで続いている。', enemies: [['雷鳥', 'bird'], ['塔の番人', 'knight'], ['天の目', 'eye']], boss: ['塔の守護者', 'bird'],
        mats: ['雷雲の綿', '天の鉄', '天空石', '守護者の翼'] },
    { id: 'g10', name: '深淵', rank: 'SS', el: 'dark', desc: 'すべてのゲートの根。ここを越えた者はいない。', enemies: [['虚ろ', 'ghost'], ['深淵の獣', 'beast'], ['百の目', 'eye']], boss: ['深淵の主', 'dragon'],
        mats: ['深淵の泥', '虚ろの骨', '深淵の結晶', '主の瞳'] },
];
GATES.forEach((g, i) => { g.index = i; });
const MAT_SUFFIX = ['c', 'u', 'r', 'b'];
const matId = (g, k) => `${GATES[g].id}${MAT_SUFFIX[k]}`;

// ---------- 落とす確率 ----------
const DROP = {
    common: 1,       // 敵 1 体ごと: ふつうの素材
    uncommon: 0.4,   // 敵 1 体ごと: 良品の素材
    stone: 1,        // 敵 1 体ごと: 魔石
    rare: 0.15,      // クエストごと: レアの素材
    bossRare: 0.06,  // 5 階を越えたとき: 超レアの素材
    weapon: 0.08,    // クエストごと: 道中の武器
    bossWeapon: 0.2, // 5 階を越えたとき: 主の武器
    whet: 0.05,      // クエストごと: 砥石
    awk: 0.05,       // クエストごと: 覚醒の欠片
    deep: 0.35,      // 深層のクエストごと: 深層の結晶
};

// ---------- レイド ----------
const RAIDS = {
    fire: { name: '紅蓮の巨獣', shape: 'beast' },
    water: { name: '深海の大蛇', shape: 'serpent' },
    earth: { name: '山喰い', shape: 'golem' },
    wind: { name: '嵐の怪鳥', shape: 'bird' },
    light: { name: '光輪の守護者', shape: 'knight' },
    dark: { name: '夜を纏う竜', shape: 'dragon' },
};
const RAID_CHANCE = 0.05;     // クエストを終えたときに現れる確率
const RAID_TIME = 60 * 60;    // ほかの探索者だけで倒し切るまでの時間（秒）
const EVAC_TIME = 10 * 60;    // 現れてから避難が終わるまでの時間（秒）
const EVAC_CUT = 0.4;         // 避難誘導中に下がる攻撃の割合
const RAID_MAX = 3;           // 同時に出ている数の上限
const RAID_HP_MUL = 20;
const RAID_ATK_MUL = 1.3;
const RAID_CORE = 0.12;       // 核が出る確率
const RAID_WEAPON = 0.04;     // 武器が出る確率

// ---------- 素材 ----------
const ITEMS = [];
const MAT_SHAPES = ['ore', 'shard', 'crystal', 'relic'];
GATES.forEach((g, gi) => g.mats.forEach((name, k) => ITEMS.push({
    id: matId(gi, k), name, rarity: k + 1, shape: MAT_SHAPES[k], color: EL_BY_ID[g.el].color, gate: gi,
    sell: Math.round([3, 12, 100, 600][k] * Math.pow(1.45, gi)), desc: `${g.name}で手に入る。`,
})));
ELEMENTS.forEach((e) => {
    ITEMS.push({ id: 'frag_' + e.id, name: `${e.name}の核片`, rarity: 2, shape: 'shard', color: e.color, sell: 60, desc: `レイドの${RAIDS[e.id].name}を倒すと手に入る。` });
    ITEMS.push({ id: 'core_' + e.id, name: `${e.name}の核`, rarity: 4, shape: 'orb', color: e.color, sell: 3000, desc: `レイドの${RAIDS[e.id].name}がまれに落とす。` });
});
ITEMS.push(
    { id: 'ms1', name: '魔石・小', rarity: 1, shape: 'gem', color: '#5fb0c4', sell: 5, exp: 50, desc: '武器を強くするのに使う。浅い所で手に入る。' },
    { id: 'ms2', name: '魔石・中', rarity: 2, shape: 'gem', color: '#4f86d0', sell: 40, exp: 500, desc: '武器を強くするのに使う。' },
    { id: 'ms3', name: '魔石・大', rarity: 3, shape: 'gem', color: '#7b5bd0', sell: 300, exp: 4000, desc: '武器を強くするのに使う。深い所で手に入る。' },
    { id: 'ms4', name: '魔石・特大', rarity: 4, shape: 'gem', color: '#d04f8f', sell: 2500, exp: 30000, desc: '武器を強くするのに使う。深層で手に入る。' },
    { id: 'whet', name: '鍛錬の砥石', rarity: 3, shape: 'stone', color: '#8f9aa6', sell: 200, desc: '武器のスキルのレベルを上げる。' },
    { id: 'awk', name: '覚醒の欠片', rarity: 3, shape: 'shard', color: '#d86fc6', sell: 200, desc: '能力のレベルを上げる。' },
    { id: 'deep', name: '深層の結晶', rarity: 4, shape: 'crystal', color: '#4a4fb0', sell: 500, desc: '深層で手に入る。修練の点に換えられる。' },
);
const ITEM_BY_ID = Object.fromEntries(ITEMS.map((i) => [i.id, i]));
const MS_IDS = ['ms1', 'ms2', 'ms3', 'ms4'];
// 難しさの段で落ちる魔石
const stoneFor = (d) => (d >= DEEP_START ? 'ms4' : d >= 35 ? 'ms3' : d >= 15 ? 'ms2' : 'ms1');

// ---------- 武器 ----------
// 種類ごとに、付くスキルと奥義の名前が決まっている
const W_TYPES = {
    blunt: { name: '鈍器', skill: 'hp', ougi: '打ち砕き' },
    sword: { name: '剣', skill: 'atk', ougi: '一閃' },
    katana: { name: '刀', skill: 'crit', ougi: '居合' },
    spear: { name: '槍', skill: 'ta', ougi: '貫き' },
    axe: { name: '斧', skill: 'atk', ougi: '大振り' },
    staff: { name: '杖', skill: 'ougi', ougi: '魔弾' },
    gun: { name: '銃', skill: 'da', ougi: '連射' },
    bow: { name: '弓', skill: 'da', ougi: '流星' },
    fist: { name: '拳', skill: 'ta', ougi: '連打' },
    dagger: { name: '短剣', skill: 'crit', ougi: '急所突き' },
    scythe: { name: '鎌', skill: 'ougi', ougi: '刈り取り' },
};
// SLv 1 あたりの量（％。珍しさで倍）
const SKILL_KINDS = {
    atk: { name: '攻刃', per: 1, label: '攻撃' },
    hp: { name: '守護', per: 1.2, label: '体力' },
    da: { name: '二手', per: 0.4, label: '二回攻撃' },
    ta: { name: '三手', per: 0.25, label: '三回攻撃' },
    crit: { name: '会心', per: 0.6, label: '会心' },
    ougi: { name: '奥義', per: 3, label: '奥義ダメージ' },
};
const SLV_MAX = 10;
const STAR_MAX = 4;
const STAR_MAX_LV = [20, 40, 60, 80, 100];
const W_LV_GROWTH = 0.05;

// [id, 名前, 種類, 属性, 珍しさ, 強さの段, 手に入れ方]
// 手に入れ方: 'drop:g' ゲート g の道中、'boss:g' ゲート g の 5 階、'craft:g' 鍛冶、'raid' レイド、'final' 鍛冶（核）
const WEAPON_ROWS = [
    ['pipe', '鉄パイプ', 'blunt', 'earth', 'N', 0, 'drop:0'],
    ['sign', '道路標識', 'axe', 'earth', 'R', 0.6, 'boss:0'],
    ['leyhammer', '地脈の大槌', 'blunt', 'earth', 'SR', 1.4, 'craft:0'],
    ['cutter', '錆びたカッター', 'dagger', 'dark', 'N', 1, 'drop:1'],
    ['shinai', '黒い竹刀', 'katana', 'dark', 'R', 1.6, 'boss:1'],
    ['shadowblade', '影縫いの刀', 'katana', 'dark', 'SR', 2.4, 'craft:1'],
    ['pole', '物干し竿', 'spear', 'water', 'N', 2, 'drop:2'],
    ['rod', '釣り竿の杖', 'staff', 'water', 'R', 2.6, 'boss:2'],
    ['streamspear', '清流の槍', 'spear', 'water', 'SR', 3.4, 'craft:2'],
    ['sling', 'スリングショット', 'bow', 'wind', 'N', 3, 'drop:3'],
    ['windknife', '風切りナイフ', 'dagger', 'wind', 'R', 3.6, 'boss:3'],
    ['galebow', '疾風の弓', 'bow', 'wind', 'SR', 4.4, 'craft:3'],
    ['girder', '鉄骨', 'axe', 'fire', 'N', 4, 'drop:4'],
    ['knuckle', '火打ちの拳鍔', 'fist', 'fire', 'R', 4.6, 'boss:4'],
    ['moltensword', '溶鉄の大剣', 'sword', 'fire', 'SR', 5.4, 'craft:4'],
    ['baton', '光る警棒', 'blunt', 'light', 'N', 5, 'drop:5'],
    ['lightgun', '聖光の銃', 'gun', 'light', 'R', 5.6, 'boss:5'],
    ['angelsword', '像の剣', 'sword', 'light', 'SR', 6.4, 'craft:5'],
    ['anchor', '錨', 'axe', 'water', 'N', 6, 'drop:6'],
    ['harpoon', '銛', 'spear', 'water', 'R', 6.6, 'boss:6'],
    ['trident', '海神の三叉槍', 'spear', 'water', 'SR', 7.4, 'craft:6'],
    ['pickaxe', 'つるはし', 'axe', 'earth', 'N', 7, 'drop:7'],
    ['diamondfist', '金剛の拳', 'fist', 'earth', 'R', 7.6, 'boss:7'],
    ['deepsword', '地底の大剣', 'sword', 'earth', 'SR', 8.4, 'craft:7'],
    ['claw', '炎獣の爪', 'fist', 'fire', 'N', 8, 'drop:8'],
    ['dragonbow', '竜骨の弓', 'bow', 'fire', 'R', 8.6, 'boss:8'],
    ['bloodkatana', '竜血の刀', 'katana', 'fire', 'SR', 9.4, 'craft:8'],
    ['stormstaff', '雷雲の杖', 'staff', 'wind', 'N', 9, 'drop:9'],
    ['skygun', '天の鉄の銃', 'gun', 'wind', 'R', 9.6, 'boss:9'],
    ['skysword', '天空の剣', 'sword', 'wind', 'SR', 10.4, 'craft:9'],
    ['voiddagger', '虚ろの短剣', 'dagger', 'dark', 'N', 10, 'drop:10'],
    ['abyssstaff', '深淵の杖', 'staff', 'dark', 'R', 10.6, 'boss:10'],
    ['abyssscythe', '深淵の大鎌', 'scythe', 'dark', 'SR', 11.4, 'craft:10'],
    ['r_fire', '紅蓮の大剣', 'sword', 'fire', 'SSR', 7, 'raid'],
    ['r_water', '深海の槍', 'spear', 'water', 'SSR', 7, 'raid'],
    ['r_earth', '山喰いの斧', 'axe', 'earth', 'SSR', 7, 'raid'],
    ['r_wind', '嵐の弓', 'bow', 'wind', 'SSR', 7, 'raid'],
    ['r_light', '光輪の剣', 'sword', 'light', 'SSR', 7, 'raid'],
    ['r_dark', '夜竜の刀', 'katana', 'dark', 'SSR', 7, 'raid'],
    ['f_fire', '炎帝の剣', 'sword', 'fire', 'SSR', 12, 'final'],
    ['f_water', '水神の杖', 'staff', 'water', 'SSR', 12, 'final'],
    ['f_earth', '地母神の斧', 'axe', 'earth', 'SSR', 12, 'final'],
    ['f_wind', '風神の弓', 'bow', 'wind', 'SSR', 12, 'final'],
    ['f_light', '天帝の剣', 'sword', 'light', 'SSR', 12, 'final'],
    ['f_dark', '冥王の鎌', 'scythe', 'dark', 'SSR', 12, 'final'],
];
const WEAPONS = WEAPON_ROWS.map(([id, name, type, el, rar, tier, src]) => {
    const R = W_RARITY[rar];
    const main = W_TYPES[type].skill;
    const skills = [{ kind: main, per: SKILL_KINDS[main].per * R.skill }];
    if (rar === 'SSR') {
        const extra = main === 'atk' ? 'da' : 'atk';
        skills.push({ kind: extra, per: SKILL_KINDS[extra].per * R.skill });
    }
    const [how, g] = src.split(':');
    return {
        id, name, type, el, rar, tier, how, gate: g === undefined ? null : Number(g), skills,
        atk: Math.round(18 * Math.pow(1.33, tier) * R.mul),
        hp: Math.round(12 * Math.pow(1.3, tier) * R.mul),
    };
});
const WEAPON_BY_ID = Object.fromEntries(WEAPONS.map((w) => [w.id, w]));
const STARTER_WEAPON = 'pipe';

// 武器の経験（L から L+1 へ）
const weaponExpNeed = (w, L) => Math.round(4 * Math.pow(L, 1.5) * W_RARITY[w.rar].exp);

// 上限解放の材料（star から star+1 へ）
function uncapCost(w, star) {
    const yen = Math.round(300 * Math.pow(1.5, w.tier) * (star + 1));
    if (w.gate !== null) {
        const g = w.gate;
        const need = [
            { [matId(g, 0)]: 5, [matId(g, 1)]: 2 },
            { [matId(g, 0)]: 15, [matId(g, 1)]: 8, [matId(g, 2)]: 1 },
            { [matId(g, 1)]: 20, [matId(g, 2)]: 4, [matId(g, 3)]: 1 },
            { [matId(g, 2)]: 10, [matId(g, 3)]: 3, ['frag_' + w.el]: 10 },
        ][star];
        return { need, yen };
    }
    const f = 'frag_' + w.el, c = 'core_' + w.el;
    const need = [{ [f]: 10 }, { [f]: 25, [c]: 1 }, { [f]: 50, [c]: 3 }, { [f]: 80, [c]: 6, deep: 10 }][star];
    return { need, yen: yen * 3 };
}

// 鍛冶で作る武器の材料
function craftCost(w) {
    if (w.how === 'craft') {
        const g = w.gate;
        return { need: { [matId(g, 0)]: 20, [matId(g, 1)]: 10, [matId(g, 2)]: 3, [matId(g, 3)]: 1 }, yen: Math.round(500 * Math.pow(1.5, g)) };
    }
    if (w.how === 'final') return { need: { ['core_' + w.el]: 10, ['frag_' + w.el]: 150, deep: 30, g10b: 3 }, yen: 3000000 };
    return null;
}
const CRAFTABLE = WEAPONS.filter((w) => w.how === 'craft' || w.how === 'final');

// ---------- 主人公 ----------
// 素の強さ。戦って経験を積むと上がる
const baseAtk = (lv) => 60 + 3.5 * (lv - 1);
const baseHp = (lv) => 420 + 22 * (lv - 1);
const BASE_DA = 0.07;
const BASE_TA = 0.03;
const BASE_CRIT = 0.05;
const CRIT_MUL = 1.5;
const OUGI_MUL = 4.5;
const CHARGE_GAIN = [10, 22, 37]; // 一回・二回・三回攻撃で溜まる奥義ゲージ
// 経験の段。1 段上がるごとに能力の盤の点が 1 つ増える
const LV_MAX = 300;
const lvExpNeed = (r) => Math.round(20 * Math.pow(r, 1.8));
// 武器の携行許可。ゲートに持ち込める武器の数で、申請の手数料を払って増やす。ランクで申請できる数の上限が開く
const SLOT_MIN = 3;
const SLOT_MAX = 10;
const slotCost = (n) => Math.round(3000 * Math.pow(4, n - SLOT_MIN));
const permitMax = (hrank) => Math.min(SLOT_MAX, SLOT_MIN + hrank);
const permitRank = (n) => Math.max(0, n - SLOT_MIN); // n 本の許可を申請できるランク
// 探索者ランク。公認ランクは昇格試験で上がり、上がると支給がある。世間の噂のランクは越えたゲートの格で決まる
const HUNTER_RANKS = ['F', 'E', 'D', 'C', 'B', 'A', 'S', 'SS'];
const RANK_REWARD = [null,
    { yen: 5000, whet: 1, awk: 1 },
    { yen: 30000, whet: 2, awk: 2 },
    { yen: 200000, whet: 4, awk: 4 },
    { yen: 1000000, whet: 6, awk: 6 },
    { yen: 5000000, whet: 10, awk: 10 },
    { yen: 20000000, whet: 15, awk: 15 },
    { yen: 80000000, whet: 25, awk: 25 }];
// 昇格試験。公認ランクは対策室の試験に合格したときだけ上がる
// bag: 打ち込み台を決まったターンのうちに壊す。duel: 試験官と 1 対 1。どちらも薬局の回復薬は持ち込めない
const EXAMS = [null,
    { name: '木の打ち込み台', shape: 'dummy', kind: 'bag', turns: 10 },
    { name: '打ち込み台', shape: 'dummy', kind: 'bag', turns: 10 },
    { name: '鋼の打ち込み台', shape: 'dummy', kind: 'bag', turns: 10 },
    { name: '試験官 真壁', shape: 'knight', kind: 'duel', turns: 30 },
    { name: '上級試験官 鷲尾', shape: 'knight', kind: 'duel', turns: 30 },
    { name: '特級試験官 御影', shape: 'knight', kind: 'duel', turns: 30 },
    { name: '連盟の審査官', shape: 'knight', kind: 'duel', turns: 30 }];
// 試験の強さ。1 つ下のランクのゲートの主と同じくらい。F から E は最初のゲートの浅い階くらい
const examD = (r) => (r <= 1 ? gateD(0, 2) : gateD(GATES.findIndex((g) => g.rank === HUNTER_RANKS[r - 1]), FLOORS));
const EXAM_BAG_HP = 2.5;    // 打ち込み台の体力（その階の敵の何体分か）
const EXAM_DUEL_HP = 5;
// 周りの対応。世間の噂のランクで街の人の扱いが、公認ランクで対策室の扱いが変わる
const FAME_SELL = 0.04;     // 噂のランク 1 つごとの、買取の上乗せ
const FAME_MED = 0.05;      // 噂のランク 1 つごとの、薬局の値引き
const RANK_FEE = 0.1;       // 公認ランク 1 つごとの、緊急討伐の依頼料の上乗せ
// 指名の依頼。名が売れると、企業や役所から名指しで掃討を頼まれる
const CLIENTS = ['警視庁 生活安全課', '湾岸製鉄', '大学病院の理事会', 'テレビ局の取材班', '首都圏鉄道', '区役所の防災課', '海運組合', '不動産の管理会社'];
const OFFER_MAX = 3;
const OFFER_TIME = 2 * 60 * 60;  // 受けられる時間（秒）
const offerChance = (fame) => (fame >= 2 ? 0.03 + 0.02 * (fame - 1) : 0);
const offerYen = (d, fame) => Math.round(stageYen(d) * (10 + 3 * fame));
const ABIL_SLOTS = 2;
// 回復薬。対策室から出発のたびにランクに応じて支給される。足りない分は薬局で買って持ち込む
const potionSupply = (hrank) => 2 + Math.floor(Math.max(0, hrank - 1) / 2);
const POTION_HEAL = 0.4;
const MED_PRICE = 300;   // 薬局の回復薬 1 本の値段
const MED_CARRY = 3;     // 1 回の出発で持ち込める、買った回復薬の数
const MED_MAX = 99;      // 買って置いておける数
// 負けたとき、救護班に運び出される。治療費は一律で、払えない分はツケになり、あとで稼いだ円から引かれる
const RESCUE_FEE = 5000;
// 探索者保険。入っていると治療費はかからないが、稼いだ円の 1 割を保険料として払う
const INSURE_RATE = 0.1;
// けが。負けると体力が下がり、時間で治る。盤の受け身を取ると下がらない
const INJURY_CUT = 0.3;          // 負けた直後に下がる体力の割合
const INJURY_TIME = 10 * 60;     // 治るまでの秒
const GRID_SETS = 3;

// ---------- 能力 ----------
// lv は 1〜5。v(lv) が効き目の数
const ABIL_MAX = 5;
const ABILITIES = [
    { id: 'slash', name: '斬撃', cd: 4, kind: 'dmg', v: (l) => 3 + 0.5 * (l - 1), desc: (v) => `攻撃の ${v} 倍のダメージ` },
    { id: 'focus', name: '集中', cd: 6, kind: 'buff', key: 'atk', turns: 3, v: (l) => 0.3 + 0.05 * (l - 1), desc: (v) => `3 ターンのあいだ攻撃 +${Math.round(v * 100)}%` },
    { id: 'aid', name: '応急手当', cd: 5, kind: 'heal', v: (l) => 0.25 + 0.05 * (l - 1), desc: (v) => `体力を ${Math.round(v * 100)}% 回復` },
    { id: 'dodge', name: '見切り', cd: 6, kind: 'buff', key: 'cut', turns: 2, v: (l) => 0.5 + 0.05 * (l - 1), desc: (v) => `2 ターンのあいだ受けるダメージ -${Math.round(v * 100)}%` },
    { id: 'combo', name: '連撃', cd: 6, kind: 'buff', key: 'combo', turns: 1, v: (l) => 1 + 0.1 * (l - 1), desc: (v) => `次の攻撃は必ず三回攻撃。ダメージ ${Math.round(v * 100)}%` },
    { id: 'weak', name: '弱点看破', cd: 6, kind: 'debuff', key: 'vuln', turns: 3, v: (l) => 0.2 + 0.04 * (l - 1), desc: (v) => `3 ターンのあいだ敵の受けるダメージ +${Math.round(v * 100)}%` },
    { id: 'spirit', name: '気合', cd: 6, kind: 'charge', v: (l) => 40 + 10 * (l - 1), desc: (v) => `奥義ゲージ +${v}%` },
    { id: 'glare', name: '威圧', cd: 7, kind: 'debuff', key: 'weaken', turns: 3, v: (l) => 0.2 + 0.04 * (l - 1), desc: (v) => `3 ターンのあいだ敵の攻撃 -${Math.round(v * 100)}%` },
    { id: 'drain', name: '吸命', cd: 6, kind: 'drain', v: (l) => 2 + 0.3 * (l - 1), desc: (v) => `攻撃の ${v.toFixed(1)} 倍のダメージ。与えた分の 3 割を回復` },
    { id: 'guard', name: '絶対防御', cd: 8, kind: 'buff', key: 'guard', turns: 1, cdLv: true, v: () => 1, desc: () => '次の敵の攻撃を受けない' },
    { id: 'stall', name: '足止め', cd: 7, kind: 'stall', cdLv: true, v: () => 1, desc: () => '敵の大技までのターンを 1 つ戻す' },
    { id: 'finisher', name: '必殺', cd: 9, kind: 'dmg', v: (l) => 8 + 1.5 * (l - 1), desc: (v) => `攻撃の ${v} 倍のダメージ` },
    { id: 'awaken', name: '覚醒', cd: 12, kind: 'buff', key: 'awaken', turns: 4, v: (l) => 0.5 + 0.1 * (l - 1), desc: (v) => `4 ターンのあいだ攻撃 +${Math.round(v * 100)}%、二回・三回攻撃が出やすくなる` },
];
const ABIL_BY_ID = Object.fromEntries(ABILITIES.map((a) => [a.id, a]));
// cdLv の能力は、レベルで待ちのターンが短くなる
const abilCd = (a, lv) => (a.cdLv ? Math.max(3, a.cd - (lv - 1)) : a.cd);
const abilLvCost = (lv) => ({ awk: lv * 3, yen: 1000 * lv * lv });

// ---------- 能力の盤 ----------
// 7x7 のマス。真ん中から始めて、持っているマスのとなりを取っていく。
// 取るのに要る点は、真ん中からの輪の数。数値のマスは、外側ほど効き目が大きい
const BOARD_N = 7;
const BOARD_C = 3;
const BOARD_STATS = {
    A: { key: 'atk', name: '攻撃', per: 0.03, desc: (v) => `攻撃 +${Math.round(v * 100)}%` },
    H: { key: 'hp', name: '体力', per: 0.04, desc: (v) => `体力 +${Math.round(v * 100)}%` },
    C: { key: 'crit', name: '会心', per: 0.01, desc: (v) => `会心 +${Math.round(v * 100)}%` },
    D: { key: 'da', name: '二回攻撃', per: 0.015, desc: (v) => `二回攻撃 +${+(v * 100).toFixed(1)}%` },
    T: { key: 'ta', name: '三回攻撃', per: 0.01, desc: (v) => `三回攻撃 +${Math.round(v * 100)}%` },
    O: { key: 'ougi', name: '奥義', per: 0.06, desc: (v) => `奥義ダメージ +${Math.round(v * 100)}%` },
    G: { key: 'charge', name: '奥義ゲージ', per: 0.05, desc: (v) => `ゲージの溜まり +${Math.round(v * 100)}%` },
    F: { key: 'def', name: '防御', per: 0.02, desc: (v) => `受けるダメージ -${Math.round(v * 100)}%` },
    P: { key: 'potion', name: '回復薬', flat: 1, desc: () => '回復薬 +1' },
    S: { key: 'slot', name: '能力の枠', flat: 1, desc: () => '付けられる能力 +1' },
    U: { key: 'tough', name: '受け身', flat: 1, desc: () => '負けても、けがで体力が下がらない' },
};
// 1 文字は数値のマス、それ以外は能力の id
const BOARD_LAYOUT = [
    ['awaken', 'A', 'C', 'finisher', 'D', 'A', 'T'],
    ['C', 'dodge', 'A', 'combo', 'A', 'T', 'O'],
    ['drain', 'C', 'C', 'A', 'D', 'O', 'G'],
    ['A', 'weak', 'focus', 'slash', 'G', 'spirit', 'O'],
    ['S', 'H', 'aid', 'H', 'F', 'O', 'G'],
    ['H', 'P', 'H', 'S', 'F', 'glare', 'O'],
    ['guard', 'H', 'F', 'P', 'H', 'U', 'stall'],
];
const boardRing = (x, y) => Math.max(Math.abs(x - BOARD_C), Math.abs(y - BOARD_C));
const BOARD = [];
BOARD_LAYOUT.forEach((row, y) => row.forEach((code, x) => {
    const ring = boardRing(x, y);
    const key = x + ',' + y;
    if (BOARD_STATS[code]) {
        const s = BOARD_STATS[code];
        BOARD.push({ key, x, y, ring, cost: ring, stat: s.key, name: s.name, val: s.flat || s.per * ring, desc: s.desc(s.flat || s.per * ring) });
    } else BOARD.push({ key, x, y, ring, cost: ring, abil: code });
}));
const BOARD_BY_KEY = Object.fromEntries(BOARD.map((n) => [n.key, n]));
const BOARD_CENTER = BOARD_C + ',' + BOARD_C;
const DEEP_PER_POINT = 20;

// ---------- 物語 ----------
const PEOPLE = {
    me: { name: 'あなた', hair: '#3b3633', coat: '#4a5568' },
    hayase: { name: '早瀬', role: '迷宮対策室', hair: '#1f2633', coat: '#2b3a55' },
    kuga: { name: '久我', role: '探索者', hair: '#8a4b2a', coat: '#6b3b2a' },
    miyauchi: { name: '宮内', role: '買取屋', hair: '#9aa0a6', coat: '#5a6b4a' },
    voice: { name: '声', unknown: true },
};
// 'start' 最初、'reg' 登録のあと、'in{g}' ゲートに初めて入る、'out{g}' 5 階を越えた、'exam' 初めての昇格試験、'offer' 初めての指名、'raid' 初めてのレイド
const STORY = {
    start: [
        ['me', '帰り道、駅前の地下道に入ったとたん、足もとが崩れた。'],
        ['voice', '――適合者を確認。能力を付与します。'],
        ['me', '目の前には泥の塊。手もとには、なぜか鉄パイプ。'],
        ['hayase', '迷宮対策室の早瀬です。生きていたんですね。'],
        ['hayase', 'ゲートの中では、外の武器が効きません。中で拾った物と、あなたの能力だけが頼りです。'],
        ['hayase', '中に入るには、探索者の登録が要ります。探索者証の写真を選んでください。'],
    ],
    reg: [
        ['hayase', '{name}さん、登録しました。ランクは F からです。'],
        ['hayase', '世間は、越えたゲートを見てあなたのランクを勝手に噂します。でも公認のランクは、対策室の昇格試験に受かった人にしか出しません。'],
        ['hayase', '病院の適合検査の結果も届いています。あなたの素質を測ったものです。'],
        ['hayase', '素質をどう伸ばすかは、あなたの訓練しだいです。戦って経験を積むほど、目覚める素質も増えます。'],
        ['hayase', '武器の携行許可は 3 本から。回復薬は出発のたびに支給します。足りなければ薬局で買ってください。'],
        ['hayase', '倒れたときは救護班が運び出します。治療費が心配なら、探索者保険もあります。'],
        ['hayase', '街のあちこちにゲートが開いています。どこから入るかは、あなたに任せます。'],
    ],
    in0: [
        ['me', '駅前の地下道。すべてはここから始まった。'],
    ],
    out0: [
        ['hayase', '本当に倒すなんて。昇格試験を受けてみてください。対策室で待っています。'],
        ['miyauchi', '素材は買い取るよ。命を張った分くらいは払うさ。'],
        ['miyauchi', '拾った素材は鍛冶に回せば武器になる。上限を超えて鍛えることもできるよ。'],
    ],
    in1: [['kuga', '新人か。旧校舎は夜になると廊下が伸びる。迷ったら戻れ。'], ['kuga', '武器は属性をそろえろ。同じ属性の武器のスキルしか、体になじまない。']],
    out1: [['kuga', 'あの怪を一人でか。お前、ランク以上に強いな。']],
    in2: [['hayase', '河川敷のゲートは水の属性です。火の武器では不利になります。土の武器なら有利です。']],
    out2: [['hayase', 'ゲートの中で、ときどき特に強い個体が出るそうです。レイドと呼んでいます。']],
    in3: [['kuga', '高架下は風が刃になってる。火の武器なら押し切れるはずだ。']],
    out3: [['miyauchi', 'レイドの核片を集めると、武器の最後の上限を外せるらしい。']],
    in4: [['hayase', '工業地帯で行方不明者が出ています。急いでください。']],
    out4: [['hayase', '全員、無事に保護しました。あなたのおかげです。'], ['kuga', '国もやっと本気になった。探索者の育成が始まるそうだ。']],
    in5: [['voice', '――光は、すべてを見ている。']],
    out5: [['hayase', '病院の地下から、ゲート同士をつなぐ道が見つかりました。']],
    in6: [['kuga', '埠頭の霧の先に、沈んだはずの貨物船がある。気をつけろ。']],
    out6: [['miyauchi', '海神の鱗なんて、初めて見たよ。']],
    in7: [['hayase', '廃線の先は、地図にない深さまで続いています。']],
    out7: [['kuga', 'もう俺じゃ追いつけない。先に行け。']],
    in8: [['hayase', '旧市街の大穴は、ほかのゲートとは格が違います。死者も出ています。']],
    out8: [['hayase', '火竜を……。各国から、あなたへの問い合わせが止まりません。']],
    in9: [['voice', '――よくここまで来た。塔の上で待つ。']],
    out9: [['hayase', '塔の頂上から、深淵の入り口が見えたそうです。']],
    in10: [['hayase', 'ここが最後です。必ず、帰ってきてください。']],
    out10: [
        ['voice', '――認めよう。お前が、最も強い。'],
        ['hayase', 'ゲートの発生が止まりました。……でも、深淵の底はまだ続いています。'],
        ['me', 'もっと深く。もっと強く。'],
    ],
    exam: [
        ['hayase', '昇格試験です。下のランクは打ち込み台、上は試験官との 1 対 1 になります。'],
        ['hayase', '回復薬は支給の分だけ。負けても治療費はいりません。何度でも受けられます。'],
    ],
    offer: [['miyauchi', '名指しの依頼が来たって？ 名が売れてきた証拠だよ。']],
    raid: [['miyauchi', '大物が出たね。ひとりで削り切れなくても、傷は残る。何度でも挑みな。']],
};

// 街の人の声。f は噂のランク、o は公認ランク、R はランクの名前
function talkLine(f, o) {
    const R = HUNTER_RANKS;
    if (f > o) return f - o >= 2
        ? ['kuga', `世間じゃお前を ${R[f]} ランクだと思ってる。公認が ${R[o]} のままじゃ、仕事を取りこぼすぞ。`]
        : ['hayase', `{name}さん、${R[f]} ランク相当だと噂になっています。公認には昇格試験を受けてください。`];
    if (o > f) return o - f >= 2
        ? ['miyauchi', `公認 ${R[o]} だって？ そのわりに、越えたゲートは ${R[f]} 止まりじゃないか。肩書きだけじゃ色は付けないよ。`]
        : ['kuga', `公認は ${R[o]} か。肩書きに見合うゲートを越えてこい。`];
    return [
        ['miyauchi', '登録したての新人さんか。まずは生きて帰ってきな。'],
        ['miyauchi', '新人さんだね。名が売れるまでは、買い取りもそれなりだよ。'],
        ['kuga', '最近、{name}って名前を聞くようになった。'],
        ['hayase', '{name}さん宛ての問い合わせが増えています。'],
        ['miyauchi', '{name}さんの素材なら、色を付けて買い取るよ。'],
        ['kuga', 'お前の噂で、街の探索者がみんな浮き足立ってる。'],
        ['hayase', '各国から、{name}さんへの指名が止まりません。'],
        ['miyauchi', '{name}さんが来ると、店の前に人だかりができるんだ。'],
    ][f];
}

// ---------- 目標 ----------
// 依頼。対策室などからの依頼で、果たすと依頼料などが払われる。who は依頼主
const GOALS = [];
[500, 1000, 3000, 10000, 30000, 100000, 300000].forEach((n, i) => GOALS.push({ id: 'power' + n, title: `戦力 ${n.toLocaleString('ja-JP')}`, type: 'power', n, reward: { yen: Math.round(5000 * Math.pow(4, i)), awk: 2 + i * 2 } }));
GATES.forEach((g, i) => GOALS.push({ id: 'gate' + i, title: `${g.name}を越える`, type: 'gate', n: i + 1, reward: { yen: Math.round(300 * Math.pow(1.6, i)), whet: 1 + Math.floor(i / 2) } }));
[1, 5, 20, 50, 100, 300].forEach((n) => GOALS.push({ id: 'raid' + n, title: `レイドを ${n} 回倒す`, type: 'raid', n, reward: { yen: 500 * n, whet: Math.ceil(n / 5) } }));
[10, 25, 50, 100].forEach((n) => GOALS.push({ id: 'deep' + n, title: `深層 ${n} 階`, type: 'deep', n, reward: { deep: n, awk: n / 5 } }));
[1, 10, 50, 200, 500].forEach((n) => GOALS.push({ id: 'rare' + n, title: `レアを ${n} 回引く`, type: 'rare', n, reward: { yen: 300 * n, whet: Math.ceil(n / 10) } }));
[5, 10, 20, 30, 45].forEach((n) => GOALS.push({ id: 'arms' + n, title: `武器を ${n} 種類集める`, type: 'arms', n, reward: { yen: 400 * n, ms2: n } }));
[1, 5, 10].forEach((n) => GOALS.push({ id: 'uncap' + n, title: `上限まで解放した武器 ${n} 本`, type: 'uncap', n, reward: { whet: 3 * n } }));
[1000, 10000, 50000].forEach((n) => GOALS.push({ id: 'kill' + n, title: `敵を ${n.toLocaleString('ja-JP')} 体倒す`, type: 'kill', n, reward: { yen: 5 * n, awk: n / 1000 } }));
const GOAL_WHO = { power: 'hayase', gate: 'hayase', raid: 'hayase', deep: 'kuga', rare: 'miyauchi', arms: 'miyauchi', uncap: 'kuga', kill: 'kuga' };
GOALS.forEach((g) => { g.who = GOAL_WHO[g.type]; });
const GOAL_BY_ID = Object.fromEntries(GOALS.map((g) => [g.id, g]));
