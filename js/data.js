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
    bossSR: 0.05,    // 5 階を越えたとき: 主のまれな武器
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
// ---------- 特別な場所: 属性の修行場 ----------
// 属性ごとに 5 段。open は開くのに要る、越えたゲートの数
const TRAIN_LVS = [
    { name: '初段', d: 10, open: 2 },
    { name: '二段', d: 20, open: 4 },
    { name: '三段', d: 30, open: 6 },
    { name: '四段', d: 40, open: 8 },
    { name: '五段', d: 50, open: 10 },
];
const TRAIN_MASTERS = {
    fire: ['炎の番人', 'dragon'], water: ['水の番人', 'serpent'], earth: ['土の番人', 'golem'],
    wind: ['風の番人', 'bird'], light: ['光の番人', 'knight'], dark: ['闇の番人', 'ghost'],
};
const TRAIN_DROP = { armor: 0.12, charm: 0.06, weapon: 0.04, weaponLv: 3 };

// ---------- 深層の節目 ----------
// 10 階ごとの節目を初めて越えたときのごほうび
const DEEP_EVERY = 10;
const deepReward = (n) => ({ yen: stageYen(deepD(n)) * 5, whet: 1 + Math.floor(n / 30), awk: 1 + Math.floor(n / 30) });

// ---------- 特別な場所: 宝物庫 ----------
// ゲートの奥に隠れた部屋で、そのゲートで生まれた素材が貯まっている。鍵はどのゲートの扉にも合う合鍵。
// 越えたゲートを選び、鍵を 1 本使って開ける。敵はいない。円と魔石の量は今の進みに合わせる
const VAULT = {
    open: 1, // 開くのに要る、越えたゲートの数
    yen: 8, mats: [[0, 6, 12], [1, 6, 12]], stones: [12, 24], rare: 0.5, bossRare: 0.15, whet: 0.3, awk: 0.3,
};
const vaultD = (top) => Math.max(3, top - 3);
const KEY_DROP = { quest: 0.04, boss: 0.12 };

// ---------- 特別な場所: 闘技場 ----------
// 階級ごとに 4 体と休まず続けて戦う。最後は王者。初めて勝ち抜くと大きなごほうび
// 選手: [名前, 形, 属性, 個性]
const ARENA = [
    { name: '新人戦', d: 15, open: 3, fighters: [['跳ねるポヨ', 'blob', 'water', 'regen'], ['はぐれ狼のジン', 'beast', 'earth', 'swift'], ['石頭のゴロ', 'golem', 'earth', 'harden'], ['新人王ミケ', 'beast', 'fire', 'double']] },
    { name: '二部', d: 25, open: 5, fighters: [['毒針のサソリ丸', 'bug', 'earth', 'poison'], ['ひとつ目のギョロ', 'eye', 'light', 'glare'], ['影踏みのクロ', 'ghost', 'dark', 'phase'], ['大蛇のウワバミ', 'serpent', 'water', 'bind']] },
    { name: '一部', d: 35, open: 7, fighters: [['鉄壁のガンテツ', 'golem', 'fire', 'harden'], ['疾風のハヤテ', 'bird', 'wind', 'double'], ['軍曹ストーン', 'knight', 'light', 'rally'], ['火吹きのドラ', 'dragon', 'fire', 'burn']] },
    { name: '選抜', d: 45, open: 9, fighters: [['千の目のセンリ', 'eye', 'dark', 'glare'], ['幽鬼のシズカ', 'ghost', 'water', 'phase'], ['不死身のゼリー', 'blob', 'light', 'regen'], ['銀狼のフェン', 'beast', 'wind', 'swift']] },
    { name: '王座戦', d: 55, open: 11, rec: 3.8, fighters: [['雷鳥のイカヅチ', 'bird', 'wind', 'double'], ['大百足のムカデ王', 'bug', 'dark', 'poison'], ['白騎士アルバ', 'knight', 'light', 'rally'], ['王者リュウゼツ', 'dragon', 'dark', 'burn']] },
];
const ARENA_HP = 2;    // 選手の体力。ふつうの敵の何倍か
const ARENA_ATK = 1.2;
const ARENA_YEN = 3;   // 勝ち抜いたときの円と経験の倍率
const ARENA_CHARM = 0.15;
// 目安の戦力。同じ深さのふつうの階の何倍か。オートで戦わせた試算に合わせた
const ARENA_REC = 2.6;  // 闘技場。選手 4 人と続けて戦い、体力が戻らない。王座戦は強い選手がそろうので、ARENA の rec で別に決める
const BOSS_REC = 2.3;   // 主の出る階。ゲートと深層の主の階、修行場
const arenaReward = (k) => ({ yen: stageYen(ARENA[k - 1].d) * 20, whet: k + 1, awk: k + 1 });

// ---------- 賞金首 ----------
// 対策室が手配する、ゲートに居ついた名の知れた怪物。越えたゲートの 1 から 4 階のどこかにいる
const BOUNTIES = [
    { name: '終電のネズミ王', shape: 'beast', el: 'earth', trait: 'swift', crime: '終電後の駅で作業員を襲った' },
    { name: '赤い長靴の影', shape: 'ghost', el: 'dark', trait: 'phase', crime: '通学路で子どもを追い回した' },
    { name: '下水の大ヌシ', shape: 'blob', el: 'water', trait: 'regen', crime: '下水道の点検班を飲み込みかけた' },
    { name: '屋上の黒い翼', shape: 'bird', el: 'wind', trait: 'double', crime: 'ビルの窓を割って回った' },
    { name: '火の粉の大トカゲ', shape: 'dragon', el: 'fire', trait: 'burn', crime: '倉庫街に火を付けた' },
    { name: '灯台の一つ目', shape: 'eye', el: 'light', trait: 'glare', crime: '船の明かりを狂わせた' },
    { name: '錆びた甲冑', shape: 'knight', el: 'earth', trait: 'rally', crime: '探索者の一団を退けた' },
    { name: '鉄骨の番人', shape: 'golem', el: 'fire', trait: 'harden', crime: '工事現場を占拠した' },
    { name: '毒沼の大グモ', shape: 'bug', el: 'water', trait: 'poison', crime: '公園の池を毒で濁らせた' },
    { name: '水路の白ヘビ', shape: 'serpent', el: 'water', trait: 'bind', crime: '水門を締め上げて壊した' },
    { name: 'つむじ風のイタチ', shape: 'beast', el: 'wind', trait: 'swift', crime: '商店街の看板を切り落とした' },
    { name: '夜明けの聖像', shape: 'golem', el: 'light', trait: 'harden', crime: '朝の広場で人を立ちすくませた' },
];
const BOUNTY_OPEN = 4;          // 手配書が届き始める、越えたゲートの数
const BOUNTY_WAIT = 2 * 3600;   // 倒してから次の手配書までの秒
const BOUNTY_HP = 5;            // ふつうの敵の何倍か
const BOUNTY_ATK = 1.6;
// 個性ごとの体力の倍率。どの賞金首も同じくらいの手応えになるよう、オートで戦わせた試算に合わせた
const BOUNTY_TRAIT_HP = { harden: 1.6, bind: 1.3, regen: 0.8, burn: 0.95 };
const BOUNTY_REC = 2.5;
const bountyReward = (d) => ({ yen: stageYen(d) * 15, whet: 2 + Math.floor(d / 30), awk: 2 + Math.floor(d / 30) });

// ---------- 周回の目標 ----------
// 熟練: ゲートごとの周回。そこの怪物の戦い方が身について、属性ごとの力が少し伸びる
const MASTERY_RUNS = [10, 30, 100, 300, 1000];
const MASTERY_EL = {
    fire: { key: 'atk', v: 0.02, name: '攻撃' },
    earth: { key: 'hp', v: 0.02, name: '体力' },
    water: { key: 'def', v: 0.01, name: '守り' },
    wind: { key: 'da', v: 0.01, name: '二回攻撃' },
    dark: { key: 'crit', v: 0.01, name: '会心' },
    light: { key: 'charge', v: 0.03, name: '奥義ゲージ' },
};
// 場数: すべての周回の合計。攻撃と体力が伸びる
const CAREER_RUNS = [100, 300, 1000, 3000, 10000, 30000];
const CAREER_V = 0.02;

// 敵の個性。形ごとに 1 つ
const TRAITS = {
    regen: { name: '再生', desc: '毎ターン体力が少し戻る', v: 0.04 },
    swift: { name: '素早い', desc: '大技までが短い' },
    harden: { name: '硬化', desc: '大技のかわりに守りを固める', v: 0.5, turns: 2 },
    phase: { name: 'すり抜け', desc: 'ふつうの攻撃がときどき外れる', v: 0.25 },
    poison: { name: '毒', desc: '攻撃で毒にする', v: 0.04, p: 0.4, turns: 3 },
    rally: { name: '鼓舞', desc: '大技で攻撃が上がる', v: 0.3, turns: 3 },
    bind: { name: '締め付け', desc: '大技で奥義ゲージを減らす', v: 30 },
    double: { name: '連続', desc: 'ときどき二回攻撃する', p: 0.3, v: 0.75 },
    glare: { name: '呪い', desc: '大技でこちらの攻撃を下げる', v: 0.25, turns: 3 },
    burn: { name: '炎', desc: '大技でやけどにする', v: 0.06, turns: 3 },
};
const SHAPE_TRAIT = { blob: 'regen', beast: 'swift', golem: 'harden', ghost: 'phase', bug: 'poison', knight: 'rally', serpent: 'bind', bird: 'double', eye: 'glare', dragon: 'burn' };
// ---------- 防具とお守り ----------
// 防具: ゲートごとに 1 つ。受けるダメージを減らし、同じ属性の敵からはさらに減らす
const ARMOR_NAMES = ['作業着', '学ランの上着', 'ウェットスーツ', '防風ジャケット', '耐火服', '白衣', '漁師の合羽', '坑夫の防護服', '耐熱スーツ', '天空の外套', '深淵の鎧'];
const ARMORS = GATES.map((g, i) => ({ id: 'a' + i, name: ARMOR_NAMES[i], el: g.el, gate: i, tier: i }));
const ARMOR_BY_ID = Object.fromEntries(ARMORS.map((a) => [a.id, a]));
const ARMOR_LV_MAX = 30;
const ARMOR_RESIST = 0.2;   // 同じ属性の敵から受けるダメージがさらに減る割合
const armorDefAt = (a, lv) => (0.03 + 0.009 * a.tier) * (1 + 0.02 * (lv - 1));
const armorExpNeed = (a, L) => Math.round(5 * Math.pow(L, 1.5) * (1 + a.tier * 0.4));
// お守り: 数値以外の効き目。同じものを重ねるとレベルが上がる
const CHARMS = [
    { id: 'ward', name: '毒よけ', color: '#7cc46a', per: 0.2, desc: (v) => `毒とやけどを ${Math.round(v * 100)}% 防ぐ` },
    { id: 'clear', name: '清め', color: '#b48ce0', per: 0.2, desc: (v) => `呪いと締め付けを ${Math.round(v * 100)}% 防ぐ` },
    { id: 'medic', name: '薬の心得', color: '#5fc4b0', per: 0.1, desc: (v) => `回復薬の回復量 +${Math.round(v * 100)}%` },
    { id: 'luck', name: '幸運', color: '#f0c040', per: 0.1, desc: (v) => `まれな落とし物 +${Math.round(v * 100)}%` },
    { id: 'gold', name: '金運', color: '#e0a040', per: 0.06, desc: (v) => `もらえる円 +${Math.round(v * 100)}%` },
    { id: 'study', name: '学び', color: '#5fa0e0', per: 0.06, desc: (v) => `もらえる経験 +${Math.round(v * 100)}%` },
    { id: 'spirit', name: '闘志', color: '#f07050', per: 0.06, desc: (v) => `奥義ゲージの溜まり +${Math.round(v * 100)}%` },
    { id: 'life', name: '生命', color: '#e070a0', per: 0.01, desc: (v) => `毎ターン体力を ${Math.round(v * 100)}% 回復` },
];
const CHARM_BY_ID = Object.fromEntries(CHARMS.map((c) => [c.id, c]));
const CHARM_MAX = 5;
const GEAR_DROP = {
    armor: 0.03,      // ゲートのクエストごと: そのゲートの防具
    armorBoss: 0.12,  // 5 階を越えたとき
    charm: 0.025,     // クエストごと: お守り
    charmBoss: 0.06,  // 5 階を越えたとき
    charmRaid: 0.1,   // レイドを倒したとき
};
const RAGE_AT = 0.5;   // 主とレイドが怒る体力の割合
const RAGE_ATK = 0.4;  // 怒ったときの攻撃の上乗せ
const RAID_CHANCE = 0.05;    // クエストを終えたときに現れる確率
const RAID_TIME = 60 * 60;    // ほかの探索者だけで倒し切るまでの時間（秒）
const EVAC_TIME = 10 * 60;    // 現れてから避難が終わるまでの時間（秒）
const EVAC_CUT = 0.4;         // 避難誘導中に下がる攻撃の割合
const RAID_MAX = 3;           // 同時に出ている数の上限
const RAID_HP_MUL = 20;
const RAID_ATK_MUL = 1.3;
const RAID_CORE = 0.12;       // 核が出る確率
const RAID_WEAPON = 0.04;     // 武器が出る確率
const RAID_SR = 0.012;        // 深淵を越えたあと、最強の武器が出る確率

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
    { id: 'vkey', name: '宝物庫の鍵', rarity: 3, shape: 'key', color: '#e0b13a', sell: 300, desc: 'どのゲートの奥の宝物庫にも合う合鍵。1 本で 1 回入れる。敵がまれに落とし、緊急討伐では必ず手に入る。' },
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
// 手に入れ方: 'drop:g' ゲート g の道中、'boss:g' と 'sr:g' ゲート g の 5 階、'raid' レイド、'raidsr' 深淵を越えたあとのレイド、'train' 修行場
const WEAPON_ROWS = [
    ['pipe', '鉄パイプ', 'blunt', 'earth', 'N', 0, 'drop:0'],
    ['sign', '道路標識', 'axe', 'earth', 'R', 0.6, 'boss:0'],
    ['leyhammer', '地脈の大槌', 'blunt', 'earth', 'SR', 1.4, 'sr:0'],
    ['cutter', '錆びたカッター', 'dagger', 'dark', 'N', 1, 'drop:1'],
    ['shinai', '黒い竹刀', 'katana', 'dark', 'R', 1.6, 'boss:1'],
    ['shadowblade', '影縫いの刀', 'katana', 'dark', 'SR', 2.4, 'sr:1'],
    ['pole', '物干し竿', 'spear', 'water', 'N', 2, 'drop:2'],
    ['rod', '釣り竿の杖', 'staff', 'water', 'R', 2.6, 'boss:2'],
    ['streamspear', '清流の槍', 'spear', 'water', 'SR', 3.4, 'sr:2'],
    ['sling', 'スリングショット', 'bow', 'wind', 'N', 3, 'drop:3'],
    ['windknife', '風切りナイフ', 'dagger', 'wind', 'R', 3.6, 'boss:3'],
    ['galebow', '疾風の弓', 'bow', 'wind', 'SR', 4.4, 'sr:3'],
    ['girder', '鉄骨', 'axe', 'fire', 'N', 4, 'drop:4'],
    ['knuckle', '火打ちの拳鍔', 'fist', 'fire', 'R', 4.6, 'boss:4'],
    ['moltensword', '溶鉄の大剣', 'sword', 'fire', 'SR', 5.4, 'sr:4'],
    ['baton', '光る警棒', 'blunt', 'light', 'N', 5, 'drop:5'],
    ['lightgun', '聖光の銃', 'gun', 'light', 'R', 5.6, 'boss:5'],
    ['angelsword', '像の剣', 'sword', 'light', 'SR', 6.4, 'sr:5'],
    ['anchor', '錨', 'axe', 'water', 'N', 6, 'drop:6'],
    ['harpoon', '銛', 'spear', 'water', 'R', 6.6, 'boss:6'],
    ['trident', '海神の三叉槍', 'spear', 'water', 'SR', 7.4, 'sr:6'],
    ['pickaxe', 'つるはし', 'axe', 'earth', 'N', 7, 'drop:7'],
    ['diamondfist', '金剛の拳', 'fist', 'earth', 'R', 7.6, 'boss:7'],
    ['deepsword', '地底の大剣', 'sword', 'earth', 'SR', 8.4, 'sr:7'],
    ['claw', '炎獣の爪', 'fist', 'fire', 'N', 8, 'drop:8'],
    ['dragonbow', '竜骨の弓', 'bow', 'fire', 'R', 8.6, 'boss:8'],
    ['bloodkatana', '竜血の刀', 'katana', 'fire', 'SR', 9.4, 'sr:8'],
    ['stormstaff', '雷雲の杖', 'staff', 'wind', 'N', 9, 'drop:9'],
    ['skygun', '天の鉄の銃', 'gun', 'wind', 'R', 9.6, 'boss:9'],
    ['skysword', '天空の剣', 'sword', 'wind', 'SR', 10.4, 'sr:9'],
    ['voiddagger', '虚ろの短剣', 'dagger', 'dark', 'N', 10, 'drop:10'],
    ['abyssstaff', '深淵の杖', 'staff', 'dark', 'R', 10.6, 'boss:10'],
    ['abyssscythe', '深淵の大鎌', 'scythe', 'dark', 'SR', 11.4, 'sr:10'],
    ['r_fire', '紅蓮の大剣', 'sword', 'fire', 'SSR', 7, 'raid'],
    ['r_water', '深海の槍', 'spear', 'water', 'SSR', 7, 'raid'],
    ['r_earth', '山喰いの斧', 'axe', 'earth', 'SSR', 7, 'raid'],
    ['r_wind', '嵐の弓', 'bow', 'wind', 'SSR', 7, 'raid'],
    ['r_light', '光輪の剣', 'sword', 'light', 'SSR', 7, 'raid'],
    ['r_dark', '夜竜の刀', 'katana', 'dark', 'SSR', 7, 'raid'],
    ['t_fire', '焔の薙刀', 'spear', 'fire', 'SR', 8, 'train'],
    ['t_water', '水鏡の刀', 'katana', 'water', 'SR', 8, 'train'],
    ['t_earth', '岩砕きの槌', 'blunt', 'earth', 'SR', 8, 'train'],
    ['t_wind', '旋風の短剣', 'dagger', 'wind', 'SR', 8, 'train'],
    ['t_light', '陽光の杖', 'staff', 'light', 'SR', 8, 'train'],
    ['t_dark', '宵闇の銃', 'gun', 'dark', 'SR', 8, 'train'],
    ['f_fire', '炎帝の剣', 'sword', 'fire', 'SSR', 12, 'raidsr'],
    ['f_water', '水神の杖', 'staff', 'water', 'SSR', 12, 'raidsr'],
    ['f_earth', '地母神の斧', 'axe', 'earth', 'SSR', 12, 'raidsr'],
    ['f_wind', '風神の弓', 'bow', 'wind', 'SSR', 12, 'raidsr'],
    ['f_light', '天帝の剣', 'sword', 'light', 'SSR', 12, 'raidsr'],
    ['f_dark', '冥王の鎌', 'scythe', 'dark', 'SSR', 12, 'raidsr'],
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
    kanamura: { name: '鉄村', role: '鍛冶師' },
    shinomiya: { name: '篠宮', role: '対処隊 隊長' },
    hinata: { name: '日向', role: '新人探索者' },
    onodera: { name: '小野寺', role: '記者' },
    haruno: { name: '春野', role: '配信者' },
    nanase: { name: '七瀬', role: '買取屋の店番' },
    himuro: { name: '氷室', role: 'ランキング一位の探索者' },
    kirishima: { name: '霧島', role: '迷宮研究所' },
    amamiya: { name: '雨宮', role: '回復役の探索者' },
    ayase: { name: '綾瀬', role: '小説家' },
    voice: { name: '声', unknown: true },
};
// 'start' 最初、'reg' 登録のあと、'in{g}' ゲートに初めて入る、'out{g}' 5 階を越えた、'exam' 初めての昇格試験、'offer' 初めての指名、'raid' 初めてのレイド
const STORY = {
    start: [
        ['me', 'いつもの帰り道。駅前の地下道に下りたとたん、足もとが抜けた。'],
        ['voice', '――適合者を確認。'],
        ['me', '暗がりで、泥の塊がうごめいている。手には、いつの間にか鉄パイプ。'],
        ['hayase', 'そこの人、動かないで！ ……え、倒したんですか？'],
        ['hayase', '迷宮対策室の早瀬です。とにかく外へ。'],
        ['hayase', 'それで、その……書類を書いてもらえますか。今日から、あなたも探索者なので。'],
    ],
    reg: [
        ['hayase', '{name}さん、ですね。登録しました。'],
        ['hayase', 'ランクは一番下の F からです。すみません、決まりなので。'],
        ['hayase', 'あと、病院から検査の結果が届いてます。素質あり、だそうですよ。'],
        ['hayase', '無理はしないでくださいね。倒れたら、運び出すのは私たちなので。'],
    ],
    in0: [
        ['me', 'また、この地下道に戻ってきた。'],
    ],
    out0: [
        ['hayase', '本当に越えちゃったんですね……。今度、昇格試験を受けてみませんか。'],
        ['miyauchi', 'あんたが噂の新人かい。拾った素材、持ってきな。買い取るよ。'],
        ['miyauchi', '売らずに上限解放に回すって手もある。好きにしな。'],
    ],
    in1: [['kuga', '新人か。旧校舎は夜になると廊下が伸びる。迷ったら戻れ。'], ['kuga', '武器の属性はそろえとけ。ばらばらじゃ、ろくに力が乗らねえ。']],
    out1: [['kuga', 'あの怪を一人でか。お前、ランク以上に強いな。'], ['kanamura', '久我さんが言ってた新人さん？ 鍛冶師の鉄村だよ。武器のことなら任せて。']],
    in2: [['hayase', '河川敷は水のゲートです。火の武器は……やめておいたほうがいいかと。']],
    out2: [['hayase', '最近、ゲートから大物があふれる騒ぎが増えてて。出たら、手を貸してもらえますか。'], ['shinomiya', '特殊災害対処隊の篠宮だ。大物があふれたときは、現場で君の力を借りたい。']],
    in3: [['kuga', '高架下は風が刃になってる。火の武器なら押し切れるはずだ。'], ['hinata', 'あっ、{name}さんですよね！ 新人の日向です。ずっと憧れてました！']],
    out3: [['miyauchi', 'あの大物の核片、取っといてくれないかい。いい使い道があるんだ。'], ['nanase', '孫の七瀬です！ 店番を任されたので、素材はわたしに売ってくださいね！']],
    in4: [['hayase', '工業地帯で行方不明者が出ています。急いでください。'], ['amamiya', '……あ、怪我してる。じっとしてて。回復役の雨宮です。また怪我したら、わたしを呼んでね。わたしだけを。']],
    out4: [['hayase', '全員、無事に保護しました。あなたのおかげです。'], ['kuga', '国もやっと本気になった。探索者の育成が始まるそうだ。']],
    in5: [['voice', '――光は、すべてを見ている。']],
    out5: [['hayase', '病院の地下から、ゲート同士をつなぐ道が見つかりました。'], ['kirishima', '迷宮研究所の霧島よ。その道を見つけた探索者に、ぜひ話を聞きたいの。']],
    in6: [['kuga', '埠頭の霧の先に、沈んだはずの貨物船がある。気をつけろ。']],
    out6: [['miyauchi', '海神の鱗なんて、初めて見たよ。'], ['ayase', '小説家の綾瀬と申します。埠頭の霧を越えた方に、ぜひお話をうかがいたくて。']],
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
        ['hayase', '昇格試験ですね。最初は打ち込み台が相手です。肩の力を抜いて。'],
        ['hayase', '落ちても治療費はいりませんから。何度でもどうぞ。'],
        ['haruno', 'あっ、昇格試験の人！ 配信者の春野だよ。今度、撮らせてくれない？'],
    ],
    offer: [['miyauchi', '名指しの依頼が来たって？ 名が売れてきた証拠だよ。'], ['onodera', '週刊ダンジョンの小野寺です。{name}さん、少しお話を聞かせてもらえませんか。']],
    raid: [['miyauchi', 'また大物が出たって？ 一人で倒せなくても、削った分は残るさ。'], ['himuro', '……あなたが噂の新人？ 氷室よ。討伐の邪魔だけはしないで。']],
};

// 街の人の声。f は噂のランク、o は公認ランク、R はランクの名前
function talkLine(f, o) {
    const R = HUNTER_RANKS;
    if (f > o) return f - o >= 2
        ? ['kuga', `世間じゃお前を ${R[f]} ランクだと思ってる。公認が ${R[o]} のままじゃ、仕事を取りこぼすぞ。`]
        : ['hayase', `{name}さん、もう ${R[f]} ランクだって噂ですよ。試験、受けていきません？`];
    if (o > f) return o - f >= 2
        ? ['miyauchi', `公認 ${R[o]} だって？ 肩書きだけじゃ、色は付けないよ。`]
        : ['kuga', `公認は ${R[o]} か。肩書きに見合うゲートを越えてこい。`];
    return [
        ['miyauchi', '登録したての新人さんか。まずは生きて帰ってきな。'],
        ['miyauchi', '少しは名が売れてきたじゃないか。'],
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
[5, 10, 25, 50, 100].forEach((n) => GOALS.push({ id: 'deep' + n, title: `深層 ${n} 階`, type: 'deep', n, reward: { deep: n, awk: n / 5 } }));
[1, 10, 50, 200, 500].forEach((n) => GOALS.push({ id: 'rare' + n, title: `レアを ${n} 回引く`, type: 'rare', n, reward: { yen: 300 * n, whet: Math.ceil(n / 10) } }));
[5, 10, 20, 30, 45].forEach((n) => GOALS.push({ id: 'arms' + n, title: `武器を ${n} 種類集める`, type: 'arms', n, reward: { yen: 400 * n, ms2: n } }));
[1, 5, 10].forEach((n) => GOALS.push({ id: 'uncap' + n, title: `上限まで解放した武器 ${n} 本`, type: 'uncap', n, reward: { whet: 3 * n } }));
[100, 300, 1000, 3000, 10000, 30000, 50000, 100000].forEach((n) => GOALS.push({ id: 'kill' + n, title: `敵を ${n.toLocaleString('ja-JP')} 体倒す`, type: 'kill', n, reward: { yen: 5 * n, awk: n / 1000 } }));
HUNTER_RANKS.forEach((r, n) => { if (n) GOALS.push({ id: 'fame' + n, title: `${r} ランク級の噂`, type: 'fame', n, reward: { yen: Math.round(3000 * Math.pow(3, n - 1)), awk: 2 * n } }); });
[30, 100, 300, 1000, 3000, 10000].forEach((n) => GOALS.push({ id: 'stage' + n, title: `クエストを ${n.toLocaleString('ja-JP')} 回こなす`, type: 'stage', n, reward: { yen: 300 * n, whet: Math.ceil(n / 50) } }));
[30, 100, 300, 1000, 3000, 10000].forEach((n) => GOALS.push({ id: 'sold' + n, title: `素材を ${n.toLocaleString('ja-JP')} 個売る`, type: 'sold', n, reward: { yen: 150 * n, awk: Math.ceil(n / 50) } }));
[10, 30, 60, 100, 150, 200, 300].forEach((n, i) => GOALS.push({ id: 'lv' + n, title: `レベル ${n}`, type: 'lv', n, reward: { yen: Math.round(2000 * Math.pow(3, i)), awk: 2 + i * 2 } }));
[3, 5, 8, 11, 13].forEach((n) => GOALS.push({ id: 'abil' + n, title: `能力を ${n} 個覚える`, type: 'abil', n, reward: { yen: 2000 * n * n, whet: n } }));
[1, 5, 20, 50, 100, 300].forEach((n) => GOALS.push({ id: 'play' + n, title: `探索を ${n} 時間続ける`, type: 'play', n, reward: { yen: 3000 * n, awk: Math.ceil(n / 5) } }));
[5, 10, 20, 35, 48].forEach((n) => GOALS.push({ id: 'board' + n, title: `訓練で素質を ${n} 個伸ばす`, type: 'board', n, reward: { yen: 1500 * n, whet: Math.ceil(n / 5) } }));
[1, 2, 3, 4, 5].forEach((n, i) => GOALS.push({ id: 'arena' + n, title: `闘技場の${ARENA[i].name}で優勝`, type: 'arena', n, reward: { yen: Math.round(5000 * Math.pow(3, i)), whet: 2 * n } }));
[1, 5, 20, 50, 100].forEach((n) => GOALS.push({ id: 'vault' + n, title: `宝物庫を ${n} 回開ける`, type: 'vault', n, reward: { yen: 1000 * n, whet: Math.ceil(n / 5) } }));
const GOAL_WHO = { power: 'hayase', gate: 'hayase', raid: 'shinomiya', deep: 'kuga', rare: 'miyauchi', arms: 'kanamura', uncap: 'kanamura', kill: 'hinata', fame: 'onodera', stage: 'haruno', sold: 'nanase', lv: 'himuro', abil: 'kirishima', play: 'amamiya', board: 'ayase', arena: 'hinata', vault: 'miyauchi' };
GOALS.forEach((g) => { g.who = GOAL_WHO[g.type]; });
const GOAL_BY_ID = Object.fromEntries(GOALS.map((g) => [g.id, g]));

// ---------- メッセージ ----------
// 連絡先を交換した人との会話。meet は出会う物語、greet は最初のあいさつと返事 2 つ、thanks は依頼の種類ごとの報告へのお礼、
// talks は依頼のあいだに届く雑談。返事は [こちらの言葉, 相手の返事] を 2 つ
const CHAT = {
    hayase: {
        meet: 'reg',
        greet: ['早瀬です。連絡先、登録しておきますね。何かあればここに連絡します。', [['よろしくお願いします。', 'こちらこそ。無理だけはしないでくださいね。'], ['了解です。', 'はい。……あ、返事は短くても大丈夫ですよ。']]],
        thanks: { power: ['すごい、もうそこまで。報酬をお送りしますね。', '順調ですね。上にも伝えておきます。', 'この短い間に……。さすがです。'], gate: ['ゲートの封鎖、解除できました。助かりました。', '無事でよかった。報酬をお送りします。', '確認しました。周辺の人も安心できます。'] },
        talks: [
            ['ちゃんとご飯、食べてますか？ 探索者の人、つい抜きがちなので。', [['コンビニで済ませてます。', '……今度、対策室の食堂に来てください。安いですよ。'], ['自炊してます。', 'えっ、すごい。私は最近ずっとカップ麺です。']]],
            ['今日、課長に{name}さんのことを聞かれました。期待されてますよ。', [['プレッシャーです。', 'ですよね。聞かなかったことにしてください。'], ['頑張ります。', 'はい。でも、頑張りすぎないでくださいね。']]],
            ['ゲートの近くで猫を見かけたんです。迷い込まないといいんですけど。', [['見かけたら保護します。', 'ありがとうございます。名前、付けてもいいですか？'], ['猫は強いので大丈夫です。', 'そうかもしれません。うちの猫も強いので。']]],
            ['書類、まだ山積みです……。', [['手伝いましょうか？', '気持ちだけで十分です。探索者に書類を書かせたら怒られます。'], ['お疲れさまです。', 'ありがとうございます。少し元気が出ました。']]],
            ['雨の日はゲートの中も湿っぽいそうです。足もとに気をつけて。', [['気をつけます。', 'はい。転んで運ばれるのは恥ずかしいですからね。'], ['中は晴れてました。', 'え、そうなんですか。不思議ですね……。']]],
        ],
    },
    miyauchi: {
        meet: 'out0',
        greet: ['宮内だ。あんたの番号、登録しといたよ。いい素材が出たら連絡しな。', [['よろしくお願いします。', '礼儀正しいね。買取に色を付けたくなるよ。'], ['高く買ってくださいね。', '言うじゃないか。物しだいだよ。']]],
        thanks: { rare: ['いい物だね。礼に色を付けといたよ。', 'こいつはなかなかお目にかかれないよ。取っておきな。', '上物だ。また見つけたら持ってきな。'], vault: ['宝物庫の中身、いい目の保養になったよ。礼だ。', '鍵の使い方がうまいね。取っておきな。', 'あそこの品は値が付けにくくてね。見せてくれて助かったよ。'] },
        talks: [
            ['孫が探索者になりたいって言い出してね。困ったもんだよ。', [['応援してあげては？', 'あんたみたいになるならね。……いや、やっぱり心配だよ。'], ['危ないって伝えます。', '頼むよ。あんたの言うことなら聞くかもしれない。']]],
            ['今朝、変わった石が持ち込まれてね。夜になると光るんだ。', [['見てみたいです。', '今度店に来な。茶ぐらい出すよ。'], ['怪しいですね。', 'だろう？ 値段が付けられなくて困ってるんだ。']]],
            ['若いころは、わしも山で鉱石を掘ってたんだよ。', [['意外です。', '人は見かけによらないのさ。'], ['だから目利きなんですね。', 'そういうことだ。石の声が聞こえるのさ。']]],
            ['近ごろ、素材の値が落ち着かなくてね。商売あがったりだよ。', [['大変ですね。', 'まあ、あんたが稼がせてくれるから平気さ。'], ['今は売り時ですか？', 'いい質問だ。もう少し待ちな。']]],
            ['腰が痛くてね。あんた、湿布は持ってないかい。', [['薬局で買ってきます。', '冗談だよ。あんたは自分の体を大事にしな。'], ['回復薬ならあります。', 'それはもったいない。気持ちだけもらっとくよ。']]],
        ],
    },
    kuga: {
        meet: 'in1',
        greet: ['久我だ。連絡先、入れとけ。ゲートのことで分からないことがあれば聞け。', [['助かります。', 'おう。死ぬ前に聞けよ。'], ['先輩って呼んでいいですか。', '好きにしろ。……悪い気はしねえ。']]],
        thanks: { deep: ['そこまで下りたか。やるじゃねえか。', '生きて戻ったな。それが一番だ。受け取れ。', '俺が若いころより早えな。'] },
        talks: [
            ['昔の相棒の話をしたことがあったか。……いや、また今度だ。', [['いつでも聞きます。', '……ああ。そのうちな。'], ['気になります。', '酒の席でならな。']]],
            ['飯はちゃんと食え。探索は体が資本だ。', [['先輩も食べてますか？', '俺はラーメンで生きてる。'], ['気をつけます。', 'おう。肉を食え、肉を。']]],
            ['新しいゲートの噂を聞いた。まだ誰も入ってねえらしい。', [['行ってみたいです。', '焦るな。まずは今のゲートを越えろ。'], ['怖いですね。', 'その感覚は大事にしろ。']]],
            ['武器の手入れはしてるか。刃こぼれひとつで命取りになる。', [['毎日してます。', 'いい心がけだ。'], ['鍛冶屋に任せてます。', 'それでもいい。自分の目でも見ておけ。']]],
            ['今日は雨だな。古傷がうずく。', [['大丈夫ですか？', '平気だ。雨の日は休むって決めてる。'], ['ゆっくり休んでください。', 'ああ。お前もたまには休め。']]],
        ],
    },
    kanamura: {
        meet: 'out1',
        greet: ['鉄村だよ。連絡先、交換しとこ。武器のことなら何でも相談して。', [['よろしくお願いします。', 'うん、よろしく！ 武器、大事に使ってね。'], ['腕前、期待してます。', '任せて。うちの工房は街一番だから。']]],
        thanks: { arms: ['いい刃がそろってきたね！ お礼、送っといたよ。', 'どれも手入れが行き届いてる。燃えてきた！', 'その中で、どれが一番気に入ってる？'], uncap: ['ここまで鍛えるなんて……。鍛冶屋冥利に尽きるよ。', 'やっぱり{name}さんに頼んで正解だった。', 'その子たち、大事にしてね。お礼、受け取って。'] },
        talks: [
            ['新しい合金を試してるんだ。火花の色がきれいでさ。', [['見てみたいです。', '今度工房においでよ。ゴーグルは貸すから。'], ['危なくないですか？', 'ちょっとだけね。……眉毛は無事だよ。']]],
            ['ゲートの素材ってさ、叩くと音がするんだよ。鉄とは全然違う。', [['どんな音ですか？', '鈴みたいな音。夜中に聞くとちょっと怖い。'], ['不思議ですね。', 'でしょ。だからやめられないんだ。']]],
            ['徹夜で打ってたら、朝になってた。', [['寝てください。', 'はーい。……あと一本だけ。'], ['何を打ってたんですか？', '内緒。できたら一番に見せるね。']]],
            ['武器に名前、付けてる？ 付けると愛着がわくよ。', [['付けてます。', 'いいね！ その子、大事にしてあげて。'], ['付けてません。', 'もったいない。じゃあ今日から考えよ。']]],
            ['甘いもの食べたい……。工房の近くに、おいしいたい焼き屋があるんだ。', [['今度一緒に行きましょう。', 'ほんと？ 約束だよ！'], ['差し入れします。', 'やった！ あんこでお願い。']]],
        ],
    },
    shinomiya: {
        meet: 'out2',
        greet: ['特殊災害対処隊の篠宮だ。緊急討伐の招集は、この連絡先に送る。', [['いつでも呼んでください。', '頼もしいな。だが、命は大事にしろ。'], ['了解しました。', 'いい返事だ。']]],
        thanks: { raid: ['協力に感謝する。報酬を送った。', '見事だった。隊の者も感心していた。', '被害はゼロだ。君のおかげで助かった。'] },
        talks: [
            ['隊の新人が、君のファンだと言っていた。', [['光栄です。', '伝えておく。喜ぶだろう。'], ['照れますね。', 'ふっ。君もそんな顔をするのか。']]],
            ['今日は訓練だった。腕立てを二百回。', [['すごいですね。', '隊長だからな。部下より先には倒れられない。'], ['私もやってみます。', 'いい心がけだ。無理はするな。']]],
            ['大物があふれる間隔が短くなっている。気を抜くな。', [['気をつけます。', 'ああ。異変があればすぐ知らせろ。'], ['何か原因が？', '調査中だ。分かったら伝える。']]],
            ['休みの日は何をしている。……いや、ただの雑談だ。', [['ゲームしてます。', 'そうか。私は寝ている。'], ['ゲートに潜ってます。', '休みの意味を調べたほうがいい。']]],
            ['コーヒーは無糖派か。', [['無糖です。', '気が合うな。'], ['甘いのが好きです。', '……実は私もだ。隊には内緒だぞ。']]],
        ],
    },
    hinata: {
        meet: 'in3',
        greet: ['日向です！ 連絡先ありがとうございます！ {name}さんとつながれるなんて……！', [['よろしくね。', 'はいっ！ よろしくお願いします！'], ['大げさだよ。', '大げさじゃないです！ 本気で憧れてるんです！']]],
        thanks: { kill: ['すごい……！ やっぱり{name}さんは別格です！', '私も早く追いつきます！ これ、お礼です！', '見習います！ メモしました！'], arena: ['観客席で見てました！ かっこよかったです！', '優勝おめでとうございます！ これ、お祝いです！', '私もいつか、あの舞台に立ちます！'] },
        talks: [
            ['今日、初めてスライムを一人で倒せました！', [['おめでとう！', 'えへへ。{name}さんに一番に言いたくて。'], ['油断しないでね。', 'はい！ 次は二匹に挑戦します！']]],
            ['武器って、どうやって選んでますか？', [['属性をそろえてる。', 'なるほど……！ 久我さんにも同じことを言われました！'], ['見た目で選んでる。', 'わかります！ かっこいいのが一番ですよね！']]],
            ['テスト勉強とゲート、両立がきびしいです……。', [['勉強も大事だよ。', 'うっ……がんばります。'], ['一緒にがんばろう。', 'はいっ！ 元気出ました！']]],
            ['{name}さんの記事、切り抜いて部屋に貼ってます！', [['ちょっと恥ずかしい。', 'じゃあ、こっそり貼っておきます！'], ['ありがとう。', '次の記事も楽しみにしてます！']]],
            ['ゲートの中でお弁当を食べたら、変な鳥に取られました。', [['災難だったね。', '卵焼きだけは死守しました！'], ['ゲートで食べないで。', 'ですよね……。反省してます。']]],
        ],
    },
    onodera: {
        meet: 'offer',
        greet: ['週刊ダンジョンの小野寺です。連絡先、ありがとうございます。取材、ぜひお願いしますね。', [['お手柔らかに。', 'もちろん。いい記事にしますから。'], ['写真はやめてください。', 'ええっ。……検討しておきます。']]],
        thanks: { fame: ['ちょうど連絡しようと思ってたんです！ 噂、編集部まで届いてますよ。', '街じゅう{name}さんの噂で持ちきりです。特集、組ませてもらいます！', '編集長からもゴーサインが出ました。謝礼をお送りしますね。'] },
        talks: [
            ['今週の記事、読んでくれました？', [['読みました。', 'うれしい！ 感想、聞かせてくださいね。'], ['まだです。', 'ぜひ。{name}さんの載ってるページに付箋をつけておきます。']]],
            ['締め切り前で、三日寝てません……。', [['寝てください。', 'この原稿が終わったら……たぶん。'], ['お疲れさまです。', 'ありがとうございます。生き返りました。']]],
            ['ほかの探索者に{name}さんのことを聞いたら、みんな褒めてました。', [['本当ですか？', '本当です。記者はうそを書きません。'], ['照れます。', 'その顔、写真に撮りたかったです。']]],
            ['好きな食べ物、記事に載せてもいいですか？', [['カレーで。', 'カレー派、と。メモしました。'], ['秘密です。', '謎めいた探索者……それも記事になりますね。']]],
            ['ゲートの写真を撮りに行ったら、カメラが壊れました。', [['危ないですよ。', 'ですよね……。次は遠くから撮ります。'], ['経費で落ちますか？', '落ちませんでした。']]],
        ],
    },
};

// ---------- 友好度 ----------
// 返事と依頼の報告で上がり、段階が上がると贈り物が届き、依頼の報酬と人ごとの特典が増え、親しい話もするようになる
const FRIEND_LV = [0, 10, 30, 60, 100];            // 段階に上がるのに要る友好度
const FRIEND_NAMES = ['知り合い', '顔なじみ', '仲良し', '友人', '親友'];
const FRIEND_LIKE = 3;     // 好みの返事
const FRIEND_REPLY = 1;    // そうでない返事
const FRIEND_GOAL = 5;     // 依頼の報告
const FRIEND_REWARD = 0.1; // 段階 1 つごとの、依頼の報酬の上乗せ
const FRIEND_TALK2 = 2;    // 親しい話が届きはじめる段階
const FRIEND_THANKS2 = 3;  // 親しいお礼を言いはじめる段階
const FRIEND_GIFT = [null, { whet: 1 }, { whet: 2, awk: 2 }, { whet: 3, awk: 4 }, { whet: 5, awk: 8 }];
// likes は好みの返事の番号。あいさつ、talks、talks2 の順。perk は段階 1 つごとの特典
const CHAT_MORE = {
    hayase: {
        likes: [0, 0, 1, 0, 1, 0, 1, 0],
        perk: { key: 'rescue', per: 0.1, label: '治療費の値引き' },
        gifts: ['いつもありがとうございます。差し入れの砥石です。対策室の備品ですけど、内緒で。', '{name}さんと話すと、なんだか落ち着きます。これ、使ってください。', '最近、{name}さんからの連絡が一日の楽しみなんです。……これ、お礼です。', 'もう{name}さんのことは、仕事の相手とは思えません。これからもよろしくね。'],
        talks2: [
            ['今度のお休み、対策室の近くのカフェに行きませんか。……仕事の話もできますし。', [['ぜひ行きましょう。', 'ほんとですか。じゃあ、予定空けておきますね。'], ['仕事の話だけですか？', '……違います。言わせないでください。']]],
            ['実は、探索者になりたかった時期があったんです。', [['今からでも遅くないですよ。', 'ふふ。私は、{name}さんを支えるほうが向いてるみたいです。'], ['どうしてやめたんですか？', '怖くなっちゃって。だから、{name}さんはすごいなって思います。']]],
        ],
        thanks2: ['お疲れさま。無事でよかった。報酬、送っておきますね。', '{name}さんなら、やってくれると思ってました。', '報告ありがとう。……顔を見て聞きたかったな。'],
    },
    miyauchi: {
        likes: [0, 1, 0, 1, 1, 0, 0, 1],
        perk: { key: 'sell', per: 0.03, label: '買取の上乗せ' },
        gifts: ['あんたには世話になってるからね。砥石だ、持っていきな。', '孫にあんたの話をしたら喜んでね。礼だよ。', '店の常連の中でも、あんたは特別さ。取っておきな。', 'あんたは、わしの自慢の取引相手だよ。これからも頼むね。'],
        talks2: [
            ['たまには店で茶でも飲んでいきな。いい羊羹があるんだ。', [['いただきます。', 'そうこなくちゃ。孫も会いたがってたよ。'], ['仕事中なので。', 'つれないねえ。まあ、それがあんたらしいか。']]],
            ['わしがこの店をたたむときは、あんたに目利きを教えようかね。', [['ぜひ教えてください。', '冗談半分だったが……本気で考えてみるよ。'], ['まだまだ現役ですよ。', '言うじゃないか。あと十年はやるつもりさ。']]],
        ],
        thanks2: ['さすがだね。あんたに頼んでよかったよ。', 'いい仕事だ。今度、茶でも出させておくれ。', 'やるねえ。孫に自慢しておくよ。'],
    },
    kuga: {
        likes: [1, 0, 1, 1, 0, 1, 0, 1],
        perk: { key: 'exp', per: 0.04, label: 'クエストの経験の上乗せ' },
        gifts: ['……砥石だ。余ってたからやる。', 'お前もだいぶ様になってきたな。取っとけ。', '今度、行きつけのラーメン屋に連れてってやる。これは前払いだ。', '背中を預けられるやつは、そういねえ。お前はその一人だ。'],
        talks2: [
            ['昔の相棒の話、聞くか。……あいつも、お前みたいにまっすぐなやつだった。', [['聞かせてください。', '……ゲートの奥で一緒に飲もうって約束してたんだ。お前とは、その約束を果たしたい。'], ['無理に話さなくても。', '……そうか。お前は優しいな。']]],
            ['次の休み、一緒に潜るか。浅い所でいい。', [['ぜひ。', 'おう。足引っ張るなよ。……冗談だ。'], ['先輩の背中、見せてください。', '言うようになったな。いいぜ。']]],
        ],
        thanks2: ['さすがだな。俺の見込んだとおりだ。', 'お前ならやると思ってた。受け取れ。', '……誇らしいもんだな。'],
    },
    kanamura: {
        likes: [1, 0, 0, 1, 0, 0, 0, 1],
        perk: { key: 'forge', per: 0.08, label: '強化の費用の値引き' },
        gifts: ['いつもありがと！ 砥石、多めに作ったからあげる。', '{name}さんの武器を打つの、楽しいんだ。これ、お礼。', '工房の合鍵、渡しちゃおうかな……なんてね。これはプレゼント！', '{name}さんの武器は、ずっとあたしが打つって決めてるから。'],
        talks2: [
            ['たい焼き、買ってきた。……{name}さんの分もあるよ。', [['ありがとう、うれしい。', 'えへへ。一緒に食べたかったんだ。'], ['あんこですか？', 'もちろん！ しっぽまで詰まってるやつ。']]],
            ['新しい武器、{name}さんのことを考えながら打ってたら、できちゃった。', [['見せてください。', 'うん……。気に入ってくれるといいな。'], ['照れますね。', '言わないでよ、こっちが照れる！']]],
        ],
        thanks2: ['さすが{name}さん！ やっぱり最高！', '報告をもらうの、毎回わくわくするんだ。', '今日の話、工房のみんなにも自慢しとく！'],
    },
    shinomiya: {
        likes: [0, 1, 1, 0, 0, 1, 0, 0],
        perk: { key: 'raid', per: 0.1, label: '緊急討伐の依頼料の上乗せ' },
        gifts: ['協力に感謝している。隊の備品だが、君なら構わない。', '隊の者が、君の話ばかりする。……私もだが。これを。', '君には、隊長としてではなく礼を言いたい。受け取ってくれ。', '背中を任せられる者は少ない。君がその一人でよかった。'],
        talks2: [
            ['甘いコーヒーの店を見つけた。……一人では入りにくい。', [['一緒に行きましょう。', '……助かる。隊には内緒だぞ。'], ['隊の人を誘っては？', 'それは威厳に関わる。']]],
            ['君は、なぜ探索を続ける。', [['守りたい人がいるから。', 'そうか。私と同じだな。'], ['強くなりたいから。', 'まっすぐだな。嫌いじゃない。']]],
        ],
        thanks2: ['見事だ。君がいると安心できる。', 'さすがだな。……少し、誇らしい。', '報告、感謝する。無事な声が聞けてよかった。'],
    },
    hinata: {
        likes: [0, 0, 0, 1, 1, 0, 0, 0],
        perk: { key: 'med', per: 0.05, label: '回復薬の値引き' },
        gifts: ['いつもありがとうございます！ 砥石、お小遣いで買いました！', '{name}さんみたいになりたくて、毎日がんばってます！ これ、受け取ってください！', '{name}さん、私の目標なんです。……これ、お守りです！', '{name}さんに出会えて、本当によかったです！ ずっと追いかけます！'],
        talks2: [
            ['今度、一緒にゲートに入ってもらえませんか……？ 見て覚えたくて！', [['いいよ、一緒に行こう。', 'やったあ！ 準備、完璧にしておきます！'], ['もう少し強くなってからね。', 'はいっ！ 認めてもらえるようにがんばります！']]],
            ['{name}さんって、怖くなることありますか？', [['あるよ。', '……{name}さんでもそうなんだ。なんだか安心しました。'], ['ないよ。', 'かっこいい……！ 私もそうなりたいです！']]],
        ],
        thanks2: ['さすがです！ 今日も{name}さんの話でクラスが盛り上がります！', 'また一歩、遠くなっちゃいました……でも追いかけます！', '{name}さんのこと、もっと尊敬しちゃいました！'],
    },
    onodera: {
        likes: [0, 0, 1, 1, 0, 1, 0, 0],
        perk: { key: 'offer', per: 0.1, label: '指名の依頼料の上乗せ' },
        gifts: ['いつも取材に協力ありがとうございます。編集部からの差し入れです。', '{name}さんの記事、読者アンケート一位でした！ お祝いです。', '記事にならない話も、もっと聞きたいなって思ってます。……これ、お礼です。', '{name}さんのことは、いつか本一冊にまとめたいんです。これからもよろしくね。'],
        talks2: [
            ['取材じゃなくて、普通にご飯行きませんか。', [['行きましょう。', 'うれしい。メモ帳は置いていきますね。'], ['取材されそうです。', 'されません。……たぶん。']]],
            ['{name}さんの記事を書くとき、いつもより筆が進むんです。', [['うれしいです。', '……書いてる私も、楽しいんですよ。'], ['締め切り前だからでは？', 'それもありますけど！']]],
        ],
        thanks2: ['さすが{name}さん。次の号も決まりですね。', 'いつもありがとうございます。記事の話、また聞かせてください。', '編集部で{name}さんの話をすると、みんな前のめりになるんです。'],
    },
};
Object.entries(CHAT_MORE).forEach(([who, m]) => Object.assign(CHAT[who], m));

// ---------- 恋人 ----------
// 親友になると告白が届き、受けると恋人の段階になる。恋人は何人でもよい。confess は告白と返事 2 つ（1 つ目が受ける）
const FRIEND_LOVE = 5;                    // 恋人の段階
const CONFESS_WAIT = 6 * 3600;            // 告白の返事を待ってもらってから、もう一度届くまでの秒数
FRIEND_NAMES.push('恋人');
FRIEND_GIFT.push({ whet: 8, awk: 12 });
const CHAT_LOVE = {
    hayase: {
        likes: [0, 1],
        confess: ['{name}さん。……仕事の連絡じゃなくて、ちゃんと言いたいことがあります。私、{name}さんのことが好きです。', [['私も、早瀬さんが好きです。', '……よかった。手、震えてました。これからは、恋人としてよろしくお願いします。'], ['少し、時間をください。', 'はい。待ってます。……言えてすっきりしました。']]],
        loveGift: '恋人になった記念です。……なんて、照れますね。大事に使ってください。',
        talks3: [
            ['今日、仕事中に{name}さんのこと考えてたら、課長に二回呼ばれてました。', [['私も考えてました。', '……もう。そういうこと、さらっと言わないでください。'], ['仕事してください。', '{name}さんのせいです。']]],
            ['次のデート、どこに行きたいですか？', [['水族館。', 'いいですね。暗いところなら、手をつないでも目立ちませんし。'], ['早瀬さんの行きたい所。', 'じゃあ、考えておきます。楽しみにしててくださいね。']]],
        ],
        thanks3: ['お疲れさま。……今日も無事に帰ってきてくれて、ありがとう。', 'さすが私の……いえ、なんでもないです。報酬、送りましたよ。', '報告ありがとう。早く会いたいな。'],
    },
    kanamura: {
        likes: [0, 1],
        confess: ['{name}さん、ちょっと聞いて。……あたし、{name}さんのこと好きみたい。武器を打ってても、ずっと顔が浮かぶんだ。', [['私も鉄村さんが好きだよ。', 'ほんと!? ……うわ、顔あっつい。これからよろしくね、恋人さん。'], ['少し考えさせて。', 'うん、待ってる。……言っちゃった。工房戻ろ。']]],
        loveGift: '恋人記念に、一番いい砥石を選んどいた。あたしの気持ちも込めてあるからね。',
        talks3: [
            ['{name}さんの武器に、二人だけの印を彫ってもいい？', [['うれしい、お願い。', 'やった。誰にも見えないところに彫っとくね。'], ['恥ずかしいよ。', 'じゃあ、あたしだけが分かる印にする。']]],
            ['工房閉めたら、一緒に晩ご飯行こ。', [['行こう。', 'やった！ 煤だけ落としてくる！'], ['作ってあげようか？', 'え、手料理!? ……楽しみすぎて仕事にならない。']]],
        ],
        thanks3: ['さすがあたしの恋人！ 自慢しちゃう！', '無事でよかった。……ぎゅってしたい。', '報告ありがと。今日も会いに来てくれる？'],
    },
    shinomiya: {
        likes: [0, 1],
        confess: ['君に伝えたいことがある。隊長としてではなく、一人の人間として。……君が好きだ。', [['私も、篠宮さんが好きです。', '……そうか。君の前では、隊長でいられそうにないな。よろしく頼む。'], ['少し、時間をください。', 'もちろんだ。急かすつもりはない。……聞いてくれて、ありがとう。']]],
        loveGift: '恋人になった記念に、と思ってな。……慣れないことをすると、手が震える。',
        talks3: [
            ['隊の者に、最近表情が柔らかいと言われた。君のせいだ。', [['うれしいです。', '……私もだ。'], ['隊長らしくしてください。', '君の前でだけは、無理だ。']]],
            ['今度の休み、甘いコーヒーの店に行こう。今度は、恋人として。', [['ぜひ。', '楽しみにしている。……本当に。'], ['隊には内緒ですか？', 'もう隠すつもりはない。']]],
        ],
        thanks3: ['見事だ。……無事でいてくれて、ほっとした。', 'さすがだな。私の自慢の恋人だ。', '報告、感謝する。今夜は声が聞きたい。'],
    },
    onodera: {
        likes: [0, 0],
        confess: ['{name}さん。記者として取材してきたつもりだったんです。でも、いつの間にか、{name}さんのことばかり考えてました。好きです。', [['私も小野寺さんが好きです。', '……うれしい。この気持ちだけは、記事にしないでおきますね。'], ['少し、時間をください。', 'はい。ちゃんと待ちます。……締め切りより大事なので。']]],
        loveGift: '恋人記念です。編集部の差し入れじゃなくて、私からの。',
        talks3: [
            ['{name}さんの記事を書くとき、つい褒めすぎて編集長に直されるんです。', [['もっと褒めて。', 'ふふ、じゃあ次は二人だけの記事にします。'], ['ほどほどにね。', 'はーい。でも本心なので。']]],
            ['取材のふりして、デートに誘ってもいいですか？', [['ふりじゃなくていいよ。', '……そういうところ、ずるいです。'], ['いいですよ。', 'やった。メモ帳は置いていきますね。']]],
        ],
        thanks3: ['さすが{name}さん。私の自慢です。', '無事でよかった。……会いたいです。', '報告ありがとうございます。今度は直接聞かせてくださいね。'],
    },
};
Object.entries(CHAT_LOVE).forEach(([who, m]) => { const c = CHAT[who]; c.likes = c.likes.concat(m.likes); Object.assign(c, m, { likes: c.likes }); });
// ---------- 元恋人 ----------
// 別れると元恋人になり、友好度が下がってそっけなくなる。親友の分まで戻すと、よりを戻す話が届く
// exBye は別れを告げたときの返事、exTalks は元恋人のあいだの雑談、reunion はよりを戻す話と返事 2 つ（1 つ目が受ける）
const EX_FP = 10;                         // 別れたあとの友好度
const BREAK_UP = '別れよう。';
const NAG_WAIT = 8 * 60;                  // 返事をしないでいると、続けてメッセージが届くまでの秒数
const CHAT_EX = {
    hayase: {
        exBye: '……そうですか。分かりました。仕事の連絡は、これまでどおり送ります。',
        likes: [1, 0],
        exTalks: [
            ['迷宮の件で連絡です。それ以外の用はありません。', [['いつもありがとう。', '……仕事ですから。'], ['了解。', 'はい。']]],
            ['無理はしないでください。……対策室として言っているだけです。', [['分かった。', 'ならいいです。'], ['心配してくれてるの？', 'してません。']]],
        ],
        exThanks: ['確認しました。報酬は送ってあります。', 'お疲れさまです。以上です。', '報告どうも。'],
        reunion: ['{name}さん。……やっぱり、仕事の連絡だけじゃ足りないみたいです。もう一度、やり直せませんか。', [['うん、やり直そう。', '……ありがとう。今度は、離しませんから。'], ['もう少し考えさせて。', '……そうですよね。待ってます。']]],
    },
    kanamura: {
        exBye: '……そっか。うん、分かった。武器のことなら、また頼ってくれていいから。',
        likes: [0, 1],
        exTalks: [
            ['手入れ、ちゃんとしてる？ ……別に、気になったわけじゃないけど。', [['してるよ。', 'ふーん。ならいいけど。'], ['見てもらえる？', '……仕事ならね。']]],
            ['新しい刃ができた。見に来たければ来れば。', [['行くよ。', '……そ。勝手にすれば。'], ['また今度。', 'あっそ。']]],
        ],
        exThanks: ['ん、報酬。', 'はいはい、お疲れ。', '報告どうも。……無事ならいい。'],
        reunion: ['{name}さん。……あのさ、やっぱり忘れられないんだ。もう一回、あたしと付き合ってくれない？', [['もう一度、付き合おう。', '……ほんと？ よかったあ。今度は絶対、離さないから。'], ['少し考えさせて。', '……うん。待ってる。']]],
    },
    shinomiya: {
        exBye: '……そうか。君がそう決めたのなら、何も言うまい。任務の話は、これまでどおりだ。',
        likes: [0, 0],
        exTalks: [
            ['任務の確認だ。私情はない。', [['了解です。', 'ああ。'], ['元気ですか？', '……任務に支障はない。']]],
            ['前線は落ち着いている。報告は以上だ。', [['お疲れさまです。', '……ああ。'], ['それだけですか？', 'それだけだ。']]],
        ],
        exThanks: ['確認した。報酬は送った。', 'ご苦労。', '報告、受け取った。'],
        reunion: ['君に話がある。……隊長として割り切ろうとしたが、無理だった。もう一度、隣にいてくれないか。', [['もう一度、一緒にいましょう。', '……ありがとう。今度こそ、大事にする。'], ['少し、時間をください。', '……ああ。待とう。']]],
    },
    onodera: {
        exBye: '……分かりました。記事は、これまでどおり公平に書きます。',
        likes: [0, 1],
        exTalks: [
            ['取材の件です。用件だけ失礼します。', [['いつもありがとう。', '……仕事ですので。'], ['了解。', 'はい。']]],
            ['次の記事、載りました。読むかどうかはお任せします。', [['読むよ。', '……そうですか。'], ['忙しくて。', 'ご自由に。']]],
        ],
        exThanks: ['確認しました。報酬です。', '取材協力、どうも。', '報告ありがとうございます。以上です。'],
        reunion: ['{name}さん。……公平に書くなんて、無理でした。もう一度、恋人として隣にいさせてください。', [['もう一度、付き合おう。', '……よかった。今度のことは、一生記事にしません。'], ['少し考えさせて。', '……はい。待ってます。']]],
    },
};
Object.entries(CHAT_EX).forEach(([who, m]) => { const c = CHAT[who]; c.likes = c.likes.concat(m.likes); Object.assign(c, m, { likes: c.likes }); });
// ---------- あとから出会う 4 人 ----------
// 中身は CHAT、CHAT_MORE、CHAT_LOVE、CHAT_EX と同じ。likes はあいさつ、talks、talks2、talks3、exTalks の順
const CHAT_NEW = {
    haruno: {
        meet: 'exam',
        greet: ['春野だよ！ 連絡先ゲット！ 配信のネタ、いっぱい期待してるからね！', [['お手柔らかに。', 'えー、無理！ 全力で撮るもん！'], ['顔は映さないでね。', 'ちぇー。じゃあ後ろ姿でがまんする。']]],
        thanks: { stage: ['見た見た！ 今日の切り抜き、もう再生数すごいよ！', 'さっすが！ コメント欄が{name}さんの話でいっぱい！', 'おつかれー！ 投げ銭のおすそ分け、送っとくね！'] },
        talks: [
            ['ねえねえ、今日の配信の同接、自己ベスト出た！', [['おめでとう！', 'えへへ、{name}さんに一番に報告したかったんだ！'], ['何人くらい？', '千人！ ……のちょっと手前！']]],
            ['ゲート前の屋台のクレープ、食べたことある？', [['まだない。', 'えー、もったいない！ 今度おごってあげる！'], ['甘いのは苦手。', 'じゃあしょっぱいやつ！ ツナのがあるんだよ！']]],
            ['コメントで「{name}さんとコラボして」って言われまくってる。', [['考えておくね。', 'やった、言質取った！ スクショしとこ！'], ['恥ずかしいよ。', 'その照れ顔が見たいって言われてるんだよー。']]],
            ['カメラ落としてスライムに食べられた……。', [['大丈夫？', 'カメラは無事！ ちょっとべとべとだけど！'], ['予備はあるの？', 'あるある。三台目だけどね！']]],
            ['配信者って、ほんとは地味な作業ばっかりなんだよ。編集とか。', [['えらいね。', 'でしょ？ もっと褒めて！'], ['手伝おうか？', 'ほんと!? じゃあテロップ打って！']]],
        ],
        likes: [1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
        perk: { key: 'yen', per: 0.04, label: 'クエストの稼ぎの上乗せ' },
        gifts: ['いつも撮らせてくれてありがと！ 案件でもらった砥石、あげる！', '{name}さんと話してると、配信より楽しいかも。これ、お礼！', '最近、カメラ回してないときも{name}さんのこと考えちゃう。……はい、プレゼント！', '{name}さんは、あたしの一番の推しだから。これからもよろしくね！'],
        talks2: [
            ['今度の休み、カメラなしで遊びに行かない？', [['行こう。', 'やった！ ……カメラないと、ちょっと緊張するかも。'], ['配信しないの？', 'しない！ その日は{name}さんだけのあたしでいる。']]],
            ['実はね、配信始めたの、自分に自信がなかったからなんだ。', [['今は輝いてるよ。', '……ずるい。そういうの、録画しとけばよかった。'], ['どうして？', '誰かに見てもらえたら、変われる気がしたの。']]],
        ],
        thanks2: ['おつかれ！ やっぱ{name}さんが一番かっこいい！', '報告ありがと。……ちゃんと無事で、ほっとした。', '今日の{name}さんも最高だった！'],
        confess: ['{name}さん、カメラ止めたから、ちゃんと聞いて。……あたし、{name}さんのことが好き。推しとかじゃなくて、ほんとの好き。', [['私も春野さんが好きだよ。', '……うそ、ほんとに!? やばい、泣きそう。これからよろしくね！'], ['少し考えさせて。', 'うん……待ってる。言えただけでも、えらいよね、あたし。']]],
        loveGift: '恋人記念！ ……これは案件じゃなくて、あたしが選んだやつだからね。',
        talks3: [
            ['配信で「最近幸せそう」ってコメントされた。{name}さんのせいだよ？', [['うれしいな。', 'もー、そういうとこ！ 好き！'], ['ばれてない？', 'ばれてない……はず。たぶん。']]],
            ['二人だけの記念日、作りたいな。', [['今日にしよう。', '……もう、ずるい。今日、カレンダーに丸つけとく！'], ['どんな日がいい？', '初めてクレープ食べた日！ 早く行こ！']]],
        ],
        thanks3: ['おかえり！ ……ぎゅってしていい？', 'さすがあたしの恋人！ 世界に自慢したい！', '報告ありがと。今日は通話しよ？'],
        exBye: '……そっか。わかった。配信では、もう{name}さんの話はしないね。',
        exTalks: [
            ['案件の話。いちおう連絡しとく。', [['ありがとう。', '……別に。'], ['元気？', 'ふつう。']]],
            ['配信、見なくていいから。', [['見てるよ。', '……そ。'], ['わかった。', 'うん。']]],
        ],
        exThanks: ['ん、おつかれ。報酬は送った。', '見たよ。……それだけ。', '報告どうも。'],
        reunion: ['{name}さん。……やっぱりだめ。カメラの向こうに、ずっと{name}さんを探しちゃう。もう一回、付き合ってくれない？', [['もう一度、付き合おう。', '……ほんと？ よかったぁ。今度はずっと離さないから。'], ['少し考えさせて。', '……うん。待ってる。']]],
    },
    nanase: {
        meet: 'out3',
        greet: ['七瀬ですっ。おばあちゃんがいつもお世話になってます！ 連絡先、大事にしますね。', [['よろしくね。', 'はいっ、よろしくお願いします！'], ['宮内さんのお孫さん？', 'そうなんです。似てないってよく言われます！']]],
        thanks: { sold: ['ありがとうございますっ！ おかげで今月の売り上げ、すごいです！', 'おばあちゃんも喜んでました！ これ、お礼です！', 'いつもいい素材をありがとうございます。お店の自慢です！'] },
        talks: [
            ['今日、初めて一人で値付けしたんです！', [['すごいね。', 'えへへ。おばあちゃんにも褒められました！'], ['間違えなかった？', 'ちょっとだけ……安くしすぎました。']]],
            ['お店の前に猫が住みついちゃって。名前、何がいいと思います？', [['マセキ。', 'かわいい！ 魔石みたいに目が光るんです！'], ['シロ。', 'でも、黒猫なんです……。']]],
            ['おばあちゃん、{name}さんの話ばっかりするんですよ。', [['光栄だな。', 'わたしも、つられて聞き入っちゃいます。'], ['悪口じゃないよね？', 'ぜんぶ褒め言葉です！']]],
            ['お店の掃除してたら、昔の値札が出てきました。', [['歴史があるね。', 'おばあちゃんの字、昔からきれいなんです！'], ['いくらだったの？', '今の十分の一でした……。']]],
            ['大学のレポートと店番で、目が回りそうです。', [['無理しないでね。', 'はい……。{name}さんに言われると、休まなきゃって思えます。'], ['がんばって。', 'はいっ、がんばります！']]],
        ],
        likes: [0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0],
        perk: { key: 'whet', per: 0.1, label: '砥石の見つけやすさ' },
        gifts: ['いつもありがとうございます！ お店のおまけです、内緒ですよ？', '{name}さんが来る日は、朝からそわそわしちゃいます。これ、どうぞ！', 'お店の一番いい棚、{name}さんのために空けてあるんです。……これ、お礼です。', '{name}さんがいてくれて、本当によかった。これからもずっと、うちに来てくださいね。'],
        talks2: [
            ['お店が休みの日、一緒に商店街を歩きませんか？', [['行こう。', 'やった！ お気に入りの和菓子屋さん、案内しますね！'], ['宮内さんに怒られない？', 'おばあちゃん公認です！ ……たぶん。']]],
            ['わたし、いつかお店を継ぎたいんです。', [['きっといいお店になるよ。', '……そう言ってもらえると、頑張れます。'], ['大変じゃない？', '大変です。でも、{name}さんみたいなお客さんがいるから。']]],
        ],
        thanks2: ['おかえりなさい！ 今日もご無事でよかったです！', '{name}さんの報告、いつも楽しみにしてるんです。', 'さすがです！ お茶、いれて待ってますね。'],
        confess: ['{name}さん。……お客さんとしてじゃなくて、ずっと好きでした。わたしと、お付き合いしてくれませんか。', [['私も七瀬さんが好きだよ。', '……ほんとですか!? うれしい……。おばあちゃんに報告しなきゃ！'], ['少し考えさせて。', 'はい……。ちゃんと待ってます。']]],
        loveGift: '恋人記念です。お店の品じゃなくて、わたしのお小遣いで買いました。',
        talks3: [
            ['おばあちゃんに「顔がゆるんでる」って言われました。{name}さんのせいです。', [['かわいいよ。', 'もう……。もっとゆるんじゃいます。'], ['ごめんね。', 'あやまらないでください。うれしいので。']]],
            ['今度、お弁当作ってもいいですか？', [['楽しみにしてる。', 'がんばります！ 卵焼きは甘いのでいいですか？'], ['一緒に作ろう。', 'わあ、それいいです！ 台所、片付けておきますね！']]],
        ],
        thanks3: ['おかえりなさい。……会いたかったです。', 'さすがわたしの恋人です！ お店のみんなに自慢しちゃいます。', '報告ありがとうございます。今日は早く会えますか？'],
        exBye: '……そう、ですか。わかりました。お店には、これまでどおり来てください。',
        exTalks: [
            ['買取の相場のお知らせです。', [['ありがとう。', '……いえ。仕事なので。'], ['元気？', 'はい。ふつうです。']]],
            ['おばあちゃんが、よろしくと言っていました。', [['よろしく伝えて。', '……伝えておきます。'], ['七瀬さんは？', 'わたしからは、特に。']]],
        ],
        exThanks: ['買い取り、ありがとうございました。', '確認しました。報酬です。', 'どうも。'],
        reunion: ['{name}さん。……店番してても、ずっと扉ばかり見てしまうんです。もう一度、わたしと付き合ってくれませんか。', [['もう一度、付き合おう。', '……よかった。もう、手放しませんからね。'], ['少し考えさせて。', '……はい。待ってます。']]],
    },
    himuro: {
        meet: 'raid',
        greet: ['氷室よ。連絡先を交換したのは、討伐の連携のため。それ以外の理由はないから。', [['よろしく。', '……ええ。足は引っ張らないで。'], ['仲良くしようね。', '勘違いしないで。仕事の付き合いよ。']]],
        thanks: { lv: ['……ふうん。少しは追いついてきたじゃない。', '別に、褒めてないわよ。報酬は送ったけど。', 'その程度で満足しないで。私はもっと先にいるんだから。'] },
        talks: [
            ['今日の討伐、あなたの動き、少しだけ悪くなかったわ。', [['ありがとう。', '……少しだけ、って言ったでしょ。'], ['いつも見てるの？', 'み、見てないわよ。目に入っただけ。']]],
            ['甘い物は嫌い。……プリンは別だけど。', [['今度買ってくるね。', '……勝手にすれば。固めのやつね。'], ['意外だね。', 'うるさい。']]],
            ['探索者ランキング、私が一位なの。知ってた？', [['すごいね。', '当然よ。……でも、あなたに言われると悪い気はしない。'], ['すぐ追い抜くよ。', 'やれるものならやってみなさい。待っててあげる。']]],
            ['ゲートで迷子の子どもを見つけたから、送ってきた。', [['優しいね。', '優しくない。放っておけなかっただけ。'], ['怪我はない？', 'ないわ。……心配してくれたの？']]],
            ['ひとつ聞くけど、あなた、いつも何時に寝てるの？', [['日付が変わる前。', 'そう。……別に、連絡していい時間を知りたかったわけじゃない。'], ['朝まで潜ってる。', 'ばかじゃないの。ちゃんと寝なさい。']]],
        ],
        likes: [1, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0],
        perk: { key: 'awk', per: 0.1, label: '覚醒の欠片の見つけやすさ' },
        gifts: ['余ったからあげる。……ほかに渡す人がいないだけ。', 'あなたの成長、少しは認めてあげる。これ、受け取りなさい。', '……あなたと話すのは、嫌いじゃないわ。これはその、お礼。', 'あなたが隣にいると、強くなれる気がするの。……二度は言わないから。'],
        talks2: [
            ['次の休み、空いてる？ ……討伐の作戦会議よ。カフェで。', [['空いてるよ。', '……そう。じゃあ、遅れないで。'], ['作戦会議だけ？', '……ケーキも食べる。それだけ。']]],
            ['私がランキングにこだわる理由、聞きたい？', [['聞かせて。', '昔、誰にも助けてもらえなかったの。だから、誰より強くなりたかった。……あなたには話せた。'], ['話したくないならいいよ。', '……ありがとう。いつか、話すわ。']]],
        ],
        thanks2: ['やるじゃない。……少しだけ、見直した。', '無事に帰ってきたなら、それでいいわ。', '報告ありがと。……あなたの声、聞けてよかった。'],
        confess: ['ねえ。……一度しか言わないから、ちゃんと聞いて。私、あなたのことが好き。ライバルとしてじゃなくて。', [['私も氷室さんが好きだよ。', '……そう。なら、責任取ってよね。これからよろしく。'], ['少し考えさせて。', '……わかった。待ってあげる。べつに、焦ってないから。']]],
        loveGift: '恋人になった記念。……私が選んだんだから、大事にしなさいよ。',
        talks3: [
            ['ランキング、二位に落ちた。あなたと会う時間を増やしたせいよ。', [['ごめんね。', '……謝らないで。後悔してないから。'], ['一緒に取り戻そう。', 'ふふ。そういうところ、好きよ。']]],
            ['今夜、電話していい？ ……用はないけど。', [['もちろん。', '……待ってる。ちゃんと出てよね。'], ['用がなくても大歓迎。', 'ばか。……うれしい。']]],
        ],
        thanks3: ['おかえり。……ちゃんと帰ってきてくれて、うれしい。', 'さすが私の恋人ね。誰にも負けないで。', '報告ありがと。早く会いたい、なんて言ってあげない。……うそ、会いたい。'],
        exBye: '……そう。わかったわ。もともと、仕事の付き合いだったもの。',
        exTalks: [
            ['討伐の連絡。以上。', [['了解。', '……ええ。'], ['元気にしてる？', '関係ないでしょ。']]],
            ['ランキング、一位に戻ったわ。報告する義理はないけど。', [['おめでとう。', '……どうも。'], ['さすがだね。', '当然よ。']]],
        ],
        exThanks: ['確認した。報酬は送ったわ。', 'ふうん。それで？', '報告どうも。'],
        reunion: ['……ねえ。一位に戻っても、全然うれしくなかった。隣にあなたがいないから。もう一度、恋人になって。', [['もう一度、付き合おう。', '……ばか。待たせすぎ。今度は、絶対に離さないから。'], ['少し考えさせて。', '……わかった。待つわ。']]],
    },
    kirishima: {
        meet: 'out5',
        greet: ['迷宮研究所の霧島よ。連絡先、ありがとう。あなたは貴重な研究対象だから、こまめに連絡して。', [['研究対象って……。', '言い方が悪かったわね。貴重な協力者、よ。'], ['よろしく。', 'ええ。よろしく。']]],
        thanks: { abil: ['興味深いわ。データは研究に使わせてもらう。報酬は送ったわ。', 'また新しい能力ね。あなたの体、どうなっているのかしら。', '記録したわ。協力に感謝する。'] },
        talks: [
            ['昨日は研究室に泊まったわ。三日目。', [['帰って寝て。', '……そうね。あなたに言われると、少し考える。'], ['何の研究？', 'あなたの能力の伸び方。面白いのよ。']]],
            ['コーヒーは何杯まで飲んでいいと思う？', [['三杯まで。', 'そう。今日はもう五杯目ね。'], ['飲みすぎはだめ。', '……善処するわ。']]],
            ['ゲートは生き物みたいに呼吸しているの。知ってた？', [['知らなかった。', 'でしょうね。私も最近気づいたの。あなたに最初に話したかった。'], ['ちょっと怖いね。', '怖がる必要はないわ。私が調べるから。']]],
            ['研究所の後輩に、表情が読めないって言われたわ。', [['優しい顔してるよ。', '……そう見えるなら、あなたの前だからかもね。'], ['たしかに。', 'あなたまで。']]],
            ['休日の過ごし方がわからないの。', [['散歩はどう？', '散歩。……付き合ってくれるなら、試してみてもいい。'], ['研究すれば？', 'そうなるのよね、結局。']]],
        ],
        likes: [0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0],
        perk: { key: 'rare', per: 0.08, label: 'レア素材の見つけやすさ' },
        gifts: ['研究費で買った砥石が余ったの。あなたに使ってほしい。', 'あなたと話すと、思考がまとまるの。お礼よ。', '最近、研究の合間にあなたのことを考えてしまうの。……原因は調査中。これ、どうぞ。', 'あなたは研究対象じゃなくて、大切な人よ。それがわかったの。'],
        talks2: [
            ['観測のために夜の公園に行くの。一緒にどう？', [['行くよ。', 'ありがとう。星もきれいに見えるはずよ。'], ['何を観測するの？', '……本当は、口実よ。']]],
            ['研究者になったのは、妹がゲートで行方不明になったからなの。', [['見つかるといいね。', '……ええ。あなたといると、希望を持てるの。'], ['つらかったね。', 'もう泣かないって決めたのに。……ありがとう。']]],
        ],
        thanks2: ['おかえりなさい。無事でよかった。', 'あなたの報告を待つのが、最近の楽しみなの。', '見事ね。……少し、誇らしいわ。'],
        confess: ['あなたに報告があるの。長く観察して、結論が出たわ。……私は、あなたが好き。仮説じゃなくて、確信よ。', [['私も霧島さんが好きです。', '……そう。実験は成功ね。これからは、恋人としてよろしく。'], ['少し考えさせて。', 'わかった。結論を急ぐのは、研究者らしくないものね。']]],
        loveGift: '恋人になった記念。研究費じゃなくて、私のお金で買ったわ。',
        talks3: [
            ['あなたのことを考えると、心拍数が上がるの。記録してみたら、面白いデータが取れたわ。', [['見せて。', 'だめ。恥ずかしいもの。'], ['私も同じだよ。', '……そう。なら、二人分の記録を取らなきゃ。']]],
            ['今度の休み、研究所じゃない場所で会いたい。', [['どこでも行くよ。', 'じゃあ、水族館。……一度、行ってみたかったの。'], ['家に来る？', '……いいの？ 準備、しておくわ。']]],
        ],
        thanks3: ['おかえり。……会いたかった、という感情を確認したわ。', 'さすが私の恋人ね。誇らしいわ。', '報告ありがとう。今日は研究を早く切り上げる。'],
        exBye: '……そう。結論が出たのね。わかったわ。研究の協力は、引き続きお願いする。',
        exTalks: [
            ['研究の連絡よ。必要なことだけ伝える。', [['了解。', '……ええ。'], ['元気？', 'データ上は問題ないわ。']]],
            ['新しい論文を出したわ。読む必要はないけど。', [['読むよ。', '……そう。'], ['おめでとう。', 'どうも。']]],
        ],
        exThanks: ['記録したわ。報酬は送った。', '確認した。以上よ。', 'どうも。'],
        reunion: ['あなたと離れてから、研究が手につかないの。原因ははっきりしているわ。……もう一度、恋人になってほしい。', [['もう一度、付き合おう。', '……ありがとう。今度は、ちゃんと大事にする。'], ['少し考えさせて。', 'わかった。待つわ。']]],
    },
};
Object.assign(CHAT, CHAT_NEW);
// 地雷系と長文の 2 人。nags は返事をしないでいると続けて届くメッセージ、plead は別れを告げたときに食い下がる話と返事 2 つ（1 つ目で別れる）
const CHAT_NEW2 = {
    amamiya: {
        meet: 'in4',
        greet: ['雨宮です……。連絡先、ほんとにもらっていいの？ もう消せないよ？ ブロックしたら、泣くからね。ほんとに泣くからね。', [['消さないよ。', '……うれしい。今日から毎日送るね。朝もお昼も夜も送るね。'], ['よろしくね。', 'うん……よろしく。既読ついたら、五分以内に返事してね？']]],
        nags: ['ねえ', 'ねえねえ', '既読、ついてるよね……？', 'いま誰といるの？', '忙しいのはわかってる。わかってるけど……', 'わたしのこと、もうどうでもいいの？', '……もういい。うそ。よくない。返事して。返事して。'],
        thanks: { play: ['ずっと一緒にいてくれたね……。うれしい。ずっとだよ。明日もあさってもだよ。', 'ちゃんと約束守ってくれた。……もう、ほかの人のとこ行かないよね？', 'えへへ。今日もいっぱい一緒にいられた。記録、全部スクショしてあるの。'] },
        talks: [
            ['今日、ほかの子と話してたでしょ。……見てたわけじゃないよ。たまたま、ずっと、見えてただけ。', [['仕事の話だよ。', '……そっか。仕事なら、しかたないよね。しかたないよね。'], ['見てたの？', 'たまたまだってば。……ほんとだよ。']]],
            ['おそろいのキーホルダー買ったの。三つ。なくしたときの予備と、予備の予備。', [['うれしい、つけるね。', 'ほんと!? 毎日ついてるか写真送ってね。毎日だよ。'], ['三つもいる？', 'いるよ。{name}さんとのつながりは、なくしちゃだめなの。']]],
            ['夜って、ひとりだと長いよね。{name}さんのいない時間、全部いらない。', [['電話しようか？', '……いいの？ 朝まででもいい？ 寝落ちしても切らないでね。'], ['早く寝なよ。', '寝られないよ。……{name}さんの声がないと。']]],
            ['回復役ってね、みんなを治すのに、自分の傷は誰も見てくれないの。……{name}さんは見てくれるよね？', [['私が見てるよ。', '……そういうこと言うと、本気にするよ？ もうしたけど。'], ['大変だね。', 'うん。……でも、{name}さんが無事ならいいや。ほかの人はどうでもいい。']]],
            ['通知が来るたび、{name}さんかなって飛びつくの。違ったら、その通知の人、ちょっと嫌いになる。', [['待たせてごめん。', 'ううん。来てくれたから、いい。……来てくれないと、よくない。'], ['ほかの通知もあるでしょ。', 'ない。全部切った。{name}さんのだけ鳴るようにしたの。']]],
        ],
        likes: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
        perk: { key: 'med', per: 0.05, label: '回復薬の値引き' },
        gifts: ['これ、あげる。……{name}さんのために、ずっと持ってたの。ずっとだよ。', '{name}さんがいない日は、なにも手につかないの。……これ、お守り。肌身離さず持っててね。', 'ねえ、わたしのこと、ちゃんと見てる？ ……これ、受け取って。受け取ったら、もう離れられないからね。', '{name}さんしかいないの。{name}さんがいなくなったら、わたし、どうなるかわかんない。ずっと一緒にいてね。'],
        talks2: [
            ['{name}さんの好きな色、教えて。服も髪も部屋も、全部その色にするから。', [['青かな。', '……わかった。明日から青しか着ない。スマホも青にした。'], ['雨宮さんの好きな色でいいよ。', 'わたしの好きな色は、{name}さんが好きな色なの。']]],
            ['昔ね、大事な人に置いていかれたことがあるの。朝起きたら、いなかった。だから、ちょっとでも返事がないと、怖くて息ができなくなる。', [['私は置いていかないよ。', '……約束。約束だからね。指切り。破ったら、針千本じゃすまないよ？'], ['話してくれてありがとう。', '……{name}さんには、知っててほしかった。わたしの全部。']]],
        ],
        thanks2: ['おかえり……！ 無事でよかった、ほんとによかった……。帰ってこなかったらって、ずっと震えてた。', '帰ってくるまで、ずっとスマホ見てた。三時間、まばたきしてないかも。', '今日も約束守ってくれて、ありがと。大好き……あ、聞こえた？ 聞こえたよね。'],
        confess: ['{name}さん。……好き。好き、好き、好き。ずっと言いたかった。わたしだけの{name}さんになって。ほかの誰も見ないで。お願い。', [['私も雨宮さんが好きだよ。', '……ほんと？ うそじゃない？ 録音したからね。……もう離さない。一生だよ。'], ['少し考えさせて。', '……うん。待つ。待つけど、ほかの子のとこ行ったら、わかるからね。']]],
        loveGift: '恋人記念……。おそろいの指輪の代わり。外したら、わかるからね？ ほんとにわかるからね？',
        talks3: [
            ['今日も{name}さんのこと、百回くらい考えた。{name}さんは何回？ わたしより少なかったら、泣く。', [['百一回。', '……勝った、って思っていい？ うれしい……。明日は二百回考えるね。'], ['数えてない。', '数えて。明日から報告ね。毎晩ね。']]],
            ['ずっと一緒にいられたら、ほかになんにもいらない。お仕事も、ほかの友達も、なんにも。', [['私もだよ。', '……そっか。じゃあ、ずっとね。ずーっとね。'], ['ご飯は食べようね。', 'ふふ……。{name}さんが作ってくれるなら。あーんしてくれるなら。']]],
        ],
        thanks3: ['おかえり……！ ぎゅってさせて。離さないから。今日はもう帰さないから。', 'さすがわたしの{name}さん。……わたしだけの、だよ？ ほかの人に見せないでね。', '報告ありがと。今日はずっと通話つないでて。寝てるときも。'],
        plead: [['……え？ やだ。', 'やだやだやだ。なんで？ わたし、なにかした？ 直すから。全部直すから。', 'お願い。捨てないで。{name}さんがいなくなったら、わたし、もうどうしたらいいかわかんない。'], [['それでも、別れる。', '……そっか。……わかった。……わかりたくないけど、わかった。'], ['……ごめん、やっぱりやめる。', '……ほんと？ よかった……。もう二度と、そんなこと言わないでね。ね？']]],
        exBye: '……もう、送らないようにするね。……たぶん。',
        exTalks: [
            ['……連絡。それだけ。べつに、元気かなとか、思ってない。', [['ありがとう。', '……うん。'], ['元気だよ。', '……そ。聞いてない。']]],
            ['回復薬、安くしとく。……それだけだから。勘違いしないで。', [['助かるよ。', '……そ。'], ['ありがとう。', '……ん。']]],
        ],
        exThanks: ['……おつかれ。', '確認した。……それだけ。', '……ん。'],
        reunion: ['……ねえ。やっぱりむり。{name}さんがいないと、息のしかたもわかんない。毎日、送りかけて消してた。百回くらい。もう一回だけ、そばにいさせて。', [['もう一度、付き合おう。', '……ほんと？ ……もう、絶対に離れないからね。今度こそ、絶対。'], ['少し考えさせて。', '……うん。……待ってる。ずっと。ずっと、待ってる。']]],
    },
    ayase: {
        meet: 'out6',
        greet: ['はじめまして、小説家の綾瀬と申します。突然のご連絡、失礼いたします。\n実は三年ほど前から、ダンジョンを舞台にした長編を書いておりまして、取材を重ねるうちに{name}さんのお名前を何度も耳にするようになりました。対策室の方も、買取屋の方も、探索者の方も、皆さん口をそろえて「あの人は違う」とおっしゃるのです。\nお話をうかがえたら、きっと私の物語は、もっと本物になると思うのです。お忙しいところ恐縮ですが、どうぞよろしくお願いいたします。\n……書き始めたら止まらなくなってしまいました。長くなってしまい、本当にすみません。', [['よろしくお願いします。', 'ありがとうございます！ うれしくて、三回読み返しました。いえ、正直に言うと七回です。'], ['長いですね。', 'すみません……。これでも半分に削ったのです。']]],
        thanks: { board: ['拝見しました。\n少しずつ、しかし確かに強くなっていく姿は、まさに物語の主人公そのものです。昨日の{name}さんと今日の{name}さんは、もう別の章の人です。\n今日の章は、{name}さんのおかげで一気に書けました。心ばかりのお礼をお送りいたします。', 'お疲れさまでした。\n訓練の様子を想像しながら書いていたら、気づけば朝になっていて、窓の外で鳥が鳴いていました。その鳥の声まで、{name}さんを応援しているように聞こえたのです。\nお礼を同封します。', 'ご報告ありがとうございます。\n成長の記録は、私にとってなによりの資料です。いつか、この記録だけで一冊の本が書けてしまいそうです。'] },
        talks: [
            ['今日は喫茶店で原稿を書いていたのですが、隣の席の方がずっとダンジョンの話をしていて、つい聞き耳を立ててしまいました。\nどうやら{name}さんの噂だったようで、「あの人はゲートの中で寝る」とか「素手で岩を割る」とか「竜と握手した」とか、ずいぶん話が大きくなっていました。\n本当のところはどうなのでしょう。……あ、責めているわけではありません。純粋な好奇心です。いえ、半分は取材です。', [['素手は無理です。', 'ですよね。安心しました。でも少し残念でもあります。原稿では割らせてもいいですか。'], ['寝たことはあります。', '本当ですか!? 詳しく、詳しく教えてください。寝具は何を、寝る前に何を考えて。']]],
            ['好きな季節はありますか。\n私は秋が好きです。夜が長くなって、原稿に向かう時間が増えるからです。それに、窓を開けたときの少し冷たい風が、物語の始まりの匂いに似ている気がして。金木犀の香りがすると、つい新しい章を書き始めてしまいます。\n……すみません、質問しておいて自分の話ばかりですね。{name}さんのお話を、ぜひ聞かせてください。', [['秋、いいですね。', 'ふふ。同じだとうれしいです。秋の夜長に、また長い手紙を書きますね。'], ['冬が好きです。', '冬もいいですね。冬の章、書きたくなりました。今夜から書きます。']]],
            ['担当編集さんに「綾瀬さんのメールは長い」と叱られてしまいました。要点を三行でまとめなさい、と。\n努力はしているのです。本当です。でも書いているうちに、あれも伝えたい、これも伝えたいと思ってしまって、気づけばこの長さです。三行で収まる気持ちなんて、この世にあるのでしょうか。\n{name}さんも、読むのがお手間でしたら遠慮なく言ってくださいね。……言われたら、少し泣きますが。', [['長くても読みます。', '……ありがとうございます。今の一文で、一週間がんばれます。いえ、一か月です。'], ['三行も見てみたいです。', '挑戦します。……たぶん、四行になります。五行かもしれません。']]],
            ['書いている物語の主人公が、どうしても怖がってくれないのです。\n普通の人は、迷宮に入ったら怖いはずなのに。足がすくんで、喉が乾いて、帰りたくなるはずなのに。私の主人公は、どうしても前に進んでしまうのです。\n{name}さんは、最初に迷宮に落ちたとき、どんな気持ちでしたか。', [['正直、怖かったです。', 'やはり、そうですよね。その一言で、主人公が急に人間らしくなりました。ありがとうございます。'], ['何も考えてなかったです。', 'それはそれで、とても主人公らしいです。……私の主人公、{name}さんに似てきました。']]],
            ['万年筆のインクを替えました。少しだけ青みがかった黒です。\n手紙を書くときにだけ使うと決めているのですが、最近はこの色を使う相手が一人しかいません。おかげで、一瓶がもう半分になりました。', [['誰ですか？', '……秘密です。いつか、手紙でお伝えします。長い手紙で。'], ['素敵な色ですね。', 'ありがとうございます。いつかお見せしたいです。便箋十枚分くらい。']]],
        ],
        likes: [0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0],
        perk: { key: 'exp', per: 0.04, label: 'クエストの経験の上乗せ' },
        gifts: ['いつも取材にご協力くださり、ありがとうございます。\n原稿料で、ささやかなものを選びました。物語の資料にもならない、ただの感謝の気持ちです。選ぶのに三時間かかりました。', '最近、原稿の中の主人公が{name}さんに似てきてしまって困っています。\n編集さんに「この主人公、急に魅力的になりましたね」と言われて、少しだけ得意になりました。……お礼です。受け取ってください。', '{name}さんとのやりとりを読み返すのが、夜の楽しみになっています。\n最初のメッセージから全部、印刷して綴じてあります。……こんなこと、手紙でしか言えません。', '物語の結末を、ずっと迷っていました。\n主人公は最後にどこへ行くのか、誰の隣にいるのか。でも決めました。{name}さんと一緒に書きたいです。'],
        talks2: [
            ['今度、古本屋巡りにお付き合いいただけませんか。\n取材、というのは半分口実で、残りの半分は、{name}さんと並んで本棚を眺めてみたいという、私のわがままです。同じ背表紙に、同時に手を伸ばしてしまう。そんな場面を、ずっと書いてみたかったのです。', [['ぜひ行きましょう。', '……楽しみで、今夜は原稿が手につきそうにありません。'], ['半分口実なんですか？', '……はい。七割くらい、口実かもしれません。いえ、九割です。']]],
            ['昔、書いた物語を全部燃やしたことがあるんです。\n誰にも読まれないなら、ないのと同じだと思って。庭で、原稿用紙が一枚ずつ黒くなっていくのを、ずっと見ていました。\nでも今は、{name}さんに読んでもらいたくて書いている気がします。', [['読ませてください。', '……はい。いちばん最初の読者になってください。'], ['燃やさないでよかった。', '……ええ。本当に、そう思います。']]],
        ],
        thanks2: ['おかえりなさい。\n今日のことを、ぜひ聞かせてください。何時間でも聞いていられます。なんなら、徹夜でも。', 'ご無事でなによりです。\n報告を読むたび、胸をなでおろしています。読む前は、毎回少しだけ手が震えるのです。', '{name}さんの報告は、どんな小説よりも先が気になります。\n続きを待つ読者の気持ちが、ようやくわかりました。'],
        confess: ['{name}さん。\nこの手紙を、何度書き直したかわかりません。書いては消して、消しては書いて、便箋はもう百枚を超えました。言葉を仕事にしているのに、たった一言がどうしても書けなくて。\nでも、もう逃げません。\nあなたが好きです。物語の主人公としてではなく、一人の人として。', [['私も綾瀬さんが好きです。', '……ありがとうございます。この続きは、二人で書いていきましょう。'], ['少し時間をください。', 'はい。何ページでも、お待ちします。']]],
        loveGift: '恋人になった記念です。\nこの気持ちだけは、原稿にしないでおきます。……あとがきには、少しだけ書くかもしれません。',
        talks3: [
            ['{name}さんへの手紙を書いていたら、便箋が十枚を超えてしまいました。\nさすがに重いので削っていたのですが、どの一文も削れなくて。それどころか、削ろうとするたびに書き足したくなってしまって。\n結局、全部送ることにしました。明日届きます。覚悟しておいてください。', [['全部読みます。', '……一枚目から泣かせるつもりで書きました。'], ['十枚!?', 'すみません。……正確には十二枚です。追伸が三枚あります。']]],
            ['次の新刊のあとがきに、大切な人への感謝を書こうと思っています。\n名前は出しません。でも、読めばきっとわかると思います。あとがきだけで、八ページになってしまいました。', [['楽しみにしてます。', '……一番に、お渡ししますね。'], ['八ページ!?', '編集さんにも同じ顔をされました。']]],
        ],
        thanks3: ['おかえりなさい。\n今日も、あなたの物語の続きが読めてうれしいです。今夜は、その続きを夢で読みます。', 'さすが私の……と書いて、照れて消しました。\nでも、もう一度書いて、送ります。さすが私の恋人です。', '報告ありがとうございます。\n今夜は、長い手紙を書きます。いつもより、もっと長く。'],
        exBye: '承知しました。',
        exTalks: [
            ['取材の件です。', [['了解です。', 'はい。'], ['元気ですか？', 'ええ。']]],
            ['新刊が出ました。', [['読みます。', 'そうですか。'], ['おめでとう。', 'どうも。']]],
        ],
        exThanks: ['確認しました。', '拝見しました。', 'どうも。'],
        reunion: ['{name}さん。\n別れてから、一行も書けなくなりました。短い返事しか送れなかったのは、長く書くと、未練が全部こぼれてしまうからです。この三か月、送れなかった手紙が机の引き出しにいっぱいです。\nもう一度、あなたの隣で書かせてください。', [['もう一度、付き合おう。', '……ありがとうございます。引き出しの手紙、全部送ってもいいですか。'], ['少し考えさせて。', 'はい。……お待ちしています。']]],
    },
};
Object.assign(CHAT, CHAT_NEW2);
// 雑談の中身。talks、talks2、talks3、exTalks の順に続く番号
const talkList = (who) => CHAT[who].talks.concat(CHAT[who].talks2 || [], CHAT[who].talks3 || [], CHAT[who].exTalks || []);
const talkDef = (who, i) => talkList(who)[i];
