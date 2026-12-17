// ゲームのデータ: スキル・場所・素材と品物・作業・道具・村の頼みごと・依頼を出す人
'use strict';

const MAX_LEVEL = 99;

// 各レベルに達するのに要る経験の合計（XP_TOTAL[L] = Lv L になるのに要る合計）
const XP_TOTAL = (() => {
    const t = [0, 0];
    for (let L = 1; L < MAX_LEVEL; L++) t.push(t[L] + Math.round(20 * Math.pow(L, 1.6) + 10 * Math.pow(1.08, L)));
    return t;
})();

const SKILLS = [
    { id: 'gather', name: '採集', icon: 'basket', desc: '野や森をめぐって、ふわふわの素材を集める' },
    { id: 'spin', name: '紡ぎ', icon: 'wheel', desc: '素材をよって糸にする' },
    { id: 'dye', name: '染め', icon: 'pot', desc: '花や葉で糸に色を付ける' },
    { id: 'weave', name: '織り', icon: 'loom', desc: '糸を機で織って布にする' },
    { id: 'knit', name: '編み物', icon: 'needles', desc: '糸を編んで身に着ける物を作る' },
    { id: 'sew', name: '仕立て', icon: 'scissors', desc: '布を縫って暮らしの品を作る' },
];
const SKILL_BY_ID = Object.fromEntries(SKILLS.map((s) => [s.id, s]));

const AREAS = [
    { id: 'field', name: 'わた野原', level: 1, desc: '村のすぐ外。白い綿花が風にゆれている' },
    { id: 'hill', name: 'たんぽぽの丘', level: 8, desc: '綿毛が空へ舞い上がる、日当たりのよい丘' },
    { id: 'forest', name: '苔むす森', level: 15, desc: 'しっとりと静かな森。水辺に穂が並ぶ' },
    { id: 'valley', name: '霧の谷', level: 28, desc: '朝霧が綿のように溜まる、ひんやりした谷' },
    { id: 'peak', name: '雲の峰', level: 40, desc: '手を伸ばせば雲に届く、高い山の上' },
    { id: 'starfield', name: '星降る原', level: 55, desc: '夜ごと星のかけらが降り積もる、果ての野' },
];

// 素材と品物。value は売値（作る物は材料から自動で決める）。art は絵の形と色
const ITEMS = [
    // 採集
    { id: 'cotton', name: '綿花', kind: 'raw', value: 1, art: ['boll', '#ffffff'], desc: 'ふっくら開いた綿の実。いちばん身近なふわふわ' },
    { id: 'berry', name: '野いちご', kind: 'raw', value: 2, art: ['berry', '#e0565b'], desc: '甘酸っぱい実。つぶすと赤い汁が出る' },
    { id: 'fluff', name: '綿毛', kind: 'raw', value: 4, art: ['clock', '#f4f1e6'], desc: 'たんぽぽの綿毛。軽くてやわらかい' },
    { id: 'yellowflower', name: '黄花', kind: 'raw', value: 5, art: ['flower', '#f2c94c'], desc: '丘に咲く黄色い花。明るい色に染まる' },
    { id: 'cattail', name: 'ガマの穂', kind: 'raw', value: 7, art: ['cattail', '#9a6a43'], desc: 'ほぐすと中から綿がたくさん出てくる' },
    { id: 'indigo', name: '藍の葉', kind: 'raw', value: 10, art: ['leaf', '#3f5fa8'], desc: '深い青に染まる葉。森の奥に生える' },
    { id: 'mistcotton', name: '霧綿', kind: 'raw', value: 15, art: ['mist', '#cfe3ec'], desc: '霧が固まってできた綿。ひんやりしている' },
    { id: 'eveningprimrose', name: '月見草', kind: 'raw', value: 18, art: ['flower', '#b48ad8'], desc: '夜に咲く花。やさしい紫に染まる' },
    { id: 'cloudpiece', name: '雲のかけら', kind: 'raw', value: 26, art: ['cloud', '#ffffff'], desc: '峰に引っかかった雲。つかめるほどふわふわ' },
    { id: 'starcotton', name: '星綿', kind: 'raw', value: 40, art: ['starfluff', '#fff4c2'], desc: '星明かりを吸った綿。うっすら光っている' },
    { id: 'stardew', name: '星の雫', kind: 'raw', value: 55, art: ['drop', '#f5c542'], desc: '夜明けに草の先に残る、金色の雫' },
    // 紡ぎ
    { id: 'cottonthread', name: '綿糸', kind: 'thread', art: ['spool', '#f6f1e7'], desc: 'すべての手仕事のはじまりになる糸' },
    { id: 'fluffthread', name: '綿毛糸', kind: 'thread', art: ['spool', '#f7efcf'], desc: '綿毛をよった、軽くて暖かい糸' },
    { id: 'stuffing', name: '詰め綿', kind: 'thread', art: ['puffpile', '#efe6d6'], desc: 'ガマの穂からとった綿。中に詰めるとふかふかになる' },
    { id: 'mistthread', name: '霧糸', kind: 'thread', art: ['spool', '#cfe3ec'], desc: '霧綿をよった、さらりとした糸' },
    { id: 'cloudthread', name: '雲糸', kind: 'thread', art: ['spool', '#ffffff'], desc: '雲をよった、とても軽い糸' },
    { id: 'starthread', name: '星糸', kind: 'thread', art: ['spool', '#fff0a8'], desc: '星綿をよった、ほのかに光る糸' },
    // 染め
    { id: 'redthread', name: '赤糸', kind: 'thread', art: ['spool', '#e0565b'], desc: '野いちごで染めた赤い糸' },
    { id: 'yellowthread', name: '黄糸', kind: 'thread', art: ['spool', '#f2c94c'], desc: '黄花で染めた綿毛糸' },
    { id: 'bluethread', name: '藍糸', kind: 'thread', art: ['spool', '#3f5fa8'], desc: '藍の葉で染めた深い青の糸' },
    { id: 'purplethread', name: '紫の霧糸', kind: 'thread', art: ['spool', '#b48ad8'], desc: '月見草で染めた霧糸' },
    { id: 'goldthread', name: '金の星糸', kind: 'thread', art: ['spool', '#f5c542'], desc: '星の雫で染めた、きらめく糸' },
    // 織り
    { id: 'cottoncloth', name: '綿布', kind: 'cloth', art: ['cloth', '#f3ece0'], desc: '素朴でじょうぶな布' },
    { id: 'redcloth', name: '赤い布', kind: 'cloth', art: ['cloth', '#e0565b'], desc: '赤糸で織った布' },
    { id: 'fluffcloth', name: 'ふわ布', kind: 'cloth', art: ['cloth', '#f7efcf'], desc: '綿毛糸で織った、ふわふわの布' },
    { id: 'yellowcloth', name: '黄色い布', kind: 'cloth', art: ['cloth', '#f2c94c'], desc: 'お日さまの色の布' },
    { id: 'bluecloth', name: '藍染め布', kind: 'cloth', art: ['cloth', '#3f5fa8'], desc: '深い青の、品のよい布' },
    { id: 'mistcloth', name: '霧の紗', kind: 'cloth', art: ['cloth', '#cfe3ec'], desc: '透けるほど薄い、霧の布' },
    { id: 'cloudcloth', name: '雲の布', kind: 'cloth', art: ['cloth', '#ffffff'], desc: '持っているのを忘れるほど軽い布' },
    { id: 'starcloth', name: '星の布', kind: 'cloth', art: ['cloth', '#fff0a8'], desc: '夜空のようにほのかに光る布' },
    // 編み物
    { id: 'mitten', name: '綿の手袋', kind: 'goods', art: ['mitten', '#f3ece0'], desc: '冬の朝の水仕事に欠かせない' },
    { id: 'redscarf', name: '赤いマフラー', kind: 'goods', art: ['scarf', '#e0565b'], desc: '村の子どもたちに大人気' },
    { id: 'fluffhat', name: '綿毛の帽子', kind: 'goods', art: ['hat', '#f7efcf'], desc: 'かぶると耳までぽかぽか' },
    { id: 'yellowsweater', name: '黄色いセーター', kind: 'goods', art: ['sweater', '#f2c94c'], desc: '着るだけで気分が明るくなる' },
    { id: 'bluesocks', name: '藍の靴下', kind: 'goods', art: ['socks', '#3f5fa8'], desc: '旅人がまとめて買っていく' },
    { id: 'mistshawl', name: '霧のショール', kind: 'goods', art: ['shawl', '#b48ad8'], desc: '肩にかけると、ひんやり心地よい' },
    { id: 'cloudsweater', name: '雲のセーター', kind: 'goods', art: ['sweater', '#ffffff'], desc: '雲に包まれているような着心地' },
    { id: 'starscarf', name: '星のマフラー', kind: 'goods', art: ['scarf', '#f5c542'], desc: '夜道でもほのかに光る' },
    // 仕立て
    { id: 'pouch', name: '綿の巾着', kind: 'goods', art: ['pouch', '#f3ece0'], desc: 'お菓子や小銭を入れておく袋' },
    { id: 'pillow', name: 'ふかふか枕', kind: 'goods', art: ['pillow', '#f3ece0'], desc: '頭をのせると、すぐに眠くなる' },
    { id: 'redcushion', name: '赤いクッション', kind: 'goods', art: ['cushion', '#e0565b'], desc: '宿屋の椅子にひとつずつ' },
    { id: 'blanket', name: 'ふわふわ毛布', kind: 'goods', art: ['blanket', '#f7efcf'], desc: 'くるまると出られなくなる' },
    { id: 'bigcushion', name: '大きなクッション', kind: 'goods', art: ['cushion', '#f2c94c'], desc: 'からだごと沈みこむ大きさ' },
    { id: 'bluecloak', name: '藍の外套', kind: 'goods', art: ['cloak', '#3f5fa8'], desc: '雨も風も通さない旅の外套' },
    { id: 'mistcanopy', name: '霧の天蓋', kind: 'goods', art: ['canopy', '#cfe3ec'], desc: '寝台にかけると、夢まで涼しい' },
    { id: 'cloudfuton', name: '雲の布団', kind: 'goods', art: ['futon', '#ffffff'], desc: '王さまも欲しがるという布団' },
    { id: 'starmantle', name: '星のマント', kind: 'goods', art: ['cloak', '#f5c542'], desc: 'ふわふわの国でいちばんの品' },
];
const ITEM_BY_ID = Object.fromEntries(ITEMS.map((i) => [i.id, i]));
const KIND_ORDER = ['raw', 'thread', 'cloth', 'goods'];
const KIND_NAME = { raw: '素材', thread: '糸', cloth: '布', goods: '品物' };

// 作業: time は秒、xp は 1 回の経験、in / out は使う物と出来る物
const ACTIONS = [
    // 採集
    { id: 'g_cotton', skill: 'gather', area: 'field', level: 1, time: 3, xp: 5, in: {}, out: { cotton: 1 } },
    { id: 'g_berry', skill: 'gather', area: 'field', level: 3, time: 3.5, xp: 7, in: {}, out: { berry: 1 } },
    { id: 'g_fluff', skill: 'gather', area: 'hill', level: 8, time: 4, xp: 12, in: {}, out: { fluff: 1 } },
    { id: 'g_yellowflower', skill: 'gather', area: 'hill', level: 10, time: 4, xp: 14, in: {}, out: { yellowflower: 1 } },
    { id: 'g_cattail', skill: 'gather', area: 'forest', level: 15, time: 4.5, xp: 20, in: {}, out: { cattail: 1 } },
    { id: 'g_indigo', skill: 'gather', area: 'forest', level: 20, time: 5, xp: 27, in: {}, out: { indigo: 1 } },
    { id: 'g_mistcotton', skill: 'gather', area: 'valley', level: 28, time: 5.5, xp: 38, in: {}, out: { mistcotton: 1 } },
    { id: 'g_eveningprimrose', skill: 'gather', area: 'valley', level: 32, time: 6, xp: 45, in: {}, out: { eveningprimrose: 1 } },
    { id: 'g_cloudpiece', skill: 'gather', area: 'peak', level: 40, time: 6.5, xp: 60, in: {}, out: { cloudpiece: 1 } },
    { id: 'g_starcotton', skill: 'gather', area: 'starfield', level: 55, time: 7, xp: 85, in: {}, out: { starcotton: 1 } },
    { id: 'g_stardew', skill: 'gather', area: 'starfield', level: 60, time: 8, xp: 100, in: {}, out: { stardew: 1 } },
    // 紡ぎ
    { id: 's_cottonthread', skill: 'spin', level: 1, time: 3, xp: 6, in: { cotton: 2 }, out: { cottonthread: 1 } },
    { id: 's_fluffthread', skill: 'spin', level: 8, time: 3.5, xp: 14, in: { fluff: 2 }, out: { fluffthread: 1 } },
    { id: 's_stuffing', skill: 'spin', level: 15, time: 4, xp: 22, in: { cattail: 3 }, out: { stuffing: 1 } },
    { id: 's_mistthread', skill: 'spin', level: 28, time: 5, xp: 40, in: { mistcotton: 2 }, out: { mistthread: 1 } },
    { id: 's_cloudthread', skill: 'spin', level: 40, time: 6, xp: 62, in: { cloudpiece: 2 }, out: { cloudthread: 1 } },
    { id: 's_starthread', skill: 'spin', level: 55, time: 7, xp: 88, in: { starcotton: 2 }, out: { starthread: 1 } },
    // 染め
    { id: 'd_redthread', skill: 'dye', level: 1, time: 3.5, xp: 8, in: { cottonthread: 1, berry: 2 }, out: { redthread: 1 } },
    { id: 'd_yellowthread', skill: 'dye', level: 10, time: 4, xp: 18, in: { fluffthread: 1, yellowflower: 2 }, out: { yellowthread: 1 } },
    { id: 'd_bluethread', skill: 'dye', level: 20, time: 4.5, xp: 30, in: { cottonthread: 1, indigo: 2 }, out: { bluethread: 1 } },
    { id: 'd_purplethread', skill: 'dye', level: 32, time: 5.5, xp: 50, in: { mistthread: 1, eveningprimrose: 2 }, out: { purplethread: 1 } },
    { id: 'd_goldthread', skill: 'dye', level: 60, time: 7, xp: 110, in: { starthread: 1, stardew: 1 }, out: { goldthread: 1 } },
    // 織り
    { id: 'w_cottoncloth', skill: 'weave', level: 1, time: 5, xp: 12, in: { cottonthread: 3 }, out: { cottoncloth: 1 } },
    { id: 'w_redcloth', skill: 'weave', level: 6, time: 5, xp: 18, in: { redthread: 3 }, out: { redcloth: 1 } },
    { id: 'w_fluffcloth', skill: 'weave', level: 12, time: 5.5, xp: 28, in: { fluffthread: 3 }, out: { fluffcloth: 1 } },
    { id: 'w_yellowcloth', skill: 'weave', level: 18, time: 6, xp: 38, in: { yellowthread: 3 }, out: { yellowcloth: 1 } },
    { id: 'w_bluecloth', skill: 'weave', level: 24, time: 6, xp: 48, in: { bluethread: 3 }, out: { bluecloth: 1 } },
    { id: 'w_mistcloth', skill: 'weave', level: 30, time: 6.5, xp: 62, in: { mistthread: 3 }, out: { mistcloth: 1 } },
    { id: 'w_cloudcloth', skill: 'weave', level: 44, time: 7, xp: 90, in: { cloudthread: 3 }, out: { cloudcloth: 1 } },
    { id: 'w_starcloth', skill: 'weave', level: 58, time: 8, xp: 125, in: { starthread: 3 }, out: { starcloth: 1 } },
    // 編み物
    { id: 'k_mitten', skill: 'knit', level: 1, time: 4, xp: 9, in: { cottonthread: 2 }, out: { mitten: 1 } },
    { id: 'k_redscarf', skill: 'knit', level: 5, time: 5, xp: 16, in: { redthread: 3 }, out: { redscarf: 1 } },
    { id: 'k_fluffhat', skill: 'knit', level: 12, time: 5.5, xp: 28, in: { fluffthread: 3 }, out: { fluffhat: 1 } },
    { id: 'k_yellowsweater', skill: 'knit', level: 18, time: 7, xp: 48, in: { yellowthread: 5 }, out: { yellowsweater: 1 } },
    { id: 'k_bluesocks', skill: 'knit', level: 24, time: 5, xp: 40, in: { bluethread: 2 }, out: { bluesocks: 1 } },
    { id: 'k_mistshawl', skill: 'knit', level: 34, time: 7, xp: 80, in: { purplethread: 3 }, out: { mistshawl: 1 } },
    { id: 'k_cloudsweater', skill: 'knit', level: 46, time: 8, xp: 120, in: { cloudthread: 5 }, out: { cloudsweater: 1 } },
    { id: 'k_starscarf', skill: 'knit', level: 62, time: 9, xp: 170, in: { goldthread: 3 }, out: { starscarf: 1 } },
    // 仕立て
    { id: 'm_pouch', skill: 'sew', level: 1, time: 4, xp: 10, in: { cottoncloth: 1 }, out: { pouch: 1 } },
    { id: 'm_pillow', skill: 'sew', level: 8, time: 5, xp: 22, in: { cottoncloth: 2, cotton: 4 }, out: { pillow: 1 } },
    { id: 'm_redcushion', skill: 'sew', level: 12, time: 5.5, xp: 30, in: { redcloth: 2, cotton: 4 }, out: { redcushion: 1 } },
    { id: 'm_blanket', skill: 'sew', level: 16, time: 7, xp: 52, in: { fluffcloth: 4 }, out: { blanket: 1 } },
    { id: 'm_bigcushion', skill: 'sew', level: 20, time: 7, xp: 60, in: { yellowcloth: 2, stuffing: 3 }, out: { bigcushion: 1 } },
    { id: 'm_bluecloak', skill: 'sew', level: 26, time: 8, xp: 80, in: { bluecloth: 3, cottonthread: 2 }, out: { bluecloak: 1 } },
    { id: 'm_mistcanopy', skill: 'sew', level: 36, time: 9, xp: 115, in: { mistcloth: 4 }, out: { mistcanopy: 1 } },
    { id: 'm_cloudfuton', skill: 'sew', level: 48, time: 10, xp: 165, in: { cloudcloth: 3, stuffing: 4 }, out: { cloudfuton: 1 } },
    { id: 'm_starmantle', skill: 'sew', level: 64, time: 12, xp: 240, in: { starcloth: 3, goldthread: 2 }, out: { starmantle: 1 } },
];
const ACTION_BY_ID = Object.fromEntries(ACTIONS.map((a) => [a.id, a]));
// その品を作る作業
const MAKER_OF = {};
ACTIONS.forEach((a) => Object.keys(a.out).forEach((id) => { MAKER_OF[id] = a; }));

// 作る物の売値: 材料の値段と手間から決める（材料の並び順に作業を並べてあるので、上から順に決まる）
ACTIONS.forEach((a) => {
    const outId = Object.keys(a.out)[0];
    const item = ITEM_BY_ID[outId];
    if (item.value) return;
    const inVal = Object.entries(a.in).reduce((s, [id, n]) => s + ITEM_BY_ID[id].value * n, 0);
    item.value = Math.ceil((inVal + a.xp * 0.4) * 1.1 / a.out[outId]);
});

// 道具: 段階ごとに作業が速くなり、2つ出来ることがある
const TOOLS = [
    { skill: 'gather', name: '摘み籠', icon: 'basket' },
    { skill: 'spin', name: '糸車', icon: 'wheel' },
    { skill: 'dye', name: '染め釜', icon: 'pot' },
    { skill: 'weave', name: '機織り機', icon: 'loom' },
    { skill: 'knit', name: '編み棒', icon: 'needles' },
    { skill: 'sew', name: '裁ちばさみ', icon: 'scissors' },
];
const TOOL_MAX = 10;
const TOOL_SPEED = 0.08;   // 1 段ごとの速さ
const TOOL_DOUBLE = 0.03;  // 1 段ごとの、2 つ出来る確率
const toolCost = (lv) => Math.round(40 * Math.pow(2.4, lv));            // lv 段から lv+1 段へ
const toolNeedLevel = (lv) => lv * 9 + 1;                               // lv+1 段に要るスキルのレベル

// 村での評判
const REP_RANKS = [
    { rep: 0, name: '見習い' },
    { rep: 10, name: '新米職人' },
    { rep: 30, name: '村の職人' },
    { rep: 70, name: '頼れる職人' },
    { rep: 150, name: '評判の職人' },
    { rep: 300, name: '名の知れた職人' },
    { rep: 600, name: '国じゅうに知られた職人' },
    { rep: 1200, name: 'ふわふわの国いちばんの職人' },
];
const REP_BONUS = 0.05; // 段ごとの依頼の報酬の上乗せ

// 依頼を出す人
const GIVERS = [
    '村長のオルガ', 'パン屋のミナ', '宿屋のトマ', '鍛冶屋のガルド', '旅の商人ロイ', '修道士のエド',
    '子どものリリ', '仕立て屋のセレン', '粉ひきのハンス', '薬師のノーラ', '吟遊詩人のピエト', '灯台守のベルタ',
];

// 村の頼みごと（順に進む）
// goal: deliver（品を届ける）/ level（スキルのレベル）/ orders（掲示板の依頼をこなした数）
const STORY = [
    { title: '最初の仕事', text: 'わたゆき村へようこそ。まずは村の外のわた野原で、綿花を摘んできておくれ。', goal: { type: 'deliver', item: 'cotton', qty: 10 }, reward: 20, giver: '村長のオルガ' },
    { title: '糸をよる', text: '綿花は糸にしてこそ役に立つ。糸車で綿糸を紡いでみて。', goal: { type: 'deliver', item: 'cottonthread', qty: 5 }, reward: 30, giver: '仕立て屋のセレン' },
    { title: '冷たい朝に', text: '井戸の水が冷たくてねえ。手袋を編んでもらえないかい。', goal: { type: 'deliver', item: 'mitten', qty: 2 }, reward: 50, giver: 'パン屋のミナ' },
    { title: '野原に慣れる', text: '採集の腕を上げておくと、もっと遠くへ行けるようになる。', goal: { type: 'level', skill: 'gather', level: 5 }, reward: 60, giver: '村長のオルガ' },
    { title: 'はじめての布', text: '機を貸してあげる。綿布を織って見せてちょうだい。', goal: { type: 'deliver', item: 'cottoncloth', qty: 3 }, reward: 80, giver: '仕立て屋のセレン' },
    { title: '掲示板', text: '広場の掲示板には、村のみんなの頼みが貼られる。3つこなしてごらん。', goal: { type: 'orders', n: 3 }, reward: 100, giver: '村長のオルガ' },
    { title: '小さな袋', text: '旅の荷物をまとめる巾着が欲しいんだ。', goal: { type: 'deliver', item: 'pouch', qty: 3 }, reward: 120, giver: '旅の商人ロイ' },
    { title: '丘のむこう', text: 'たんぽぽの丘には綿毛がいっぱい。採集の腕を上げて行ってみよう。', goal: { type: 'level', skill: 'gather', level: 8 }, reward: 150, giver: '子どものリリ' },
    { title: '赤いマフラー', text: '野いちごで染めた糸で、マフラーを編んでほしいの。', goal: { type: 'deliver', item: 'redscarf', qty: 2 }, reward: 200, giver: '子どものリリ' },
    { title: '耳まで暖かく', text: '灯台の上は風が強くてね。綿毛の帽子がほしい。', goal: { type: 'deliver', item: 'fluffhat', qty: 2 }, reward: 250, giver: '灯台守のベルタ' },
    { title: '宿屋の寝床', text: 'お客さんがよく眠れるように、ふかふかの枕を頼むよ。', goal: { type: 'deliver', item: 'pillow', qty: 2 }, reward: 300, giver: '宿屋のトマ' },
    { title: '頼られる人', text: 'あなたの評判は広まっている。掲示板の依頼を10こなしてごらん。', goal: { type: 'orders', n: 10 }, reward: 400, giver: '村長のオルガ' },
    { title: '森の奥へ', text: '苔むす森のガマの穂は、ほぐすと綿になる。採集の腕を上げて行こう。', goal: { type: 'level', skill: 'gather', level: 15 }, reward: 500, giver: '薬師のノーラ' },
    { title: '冬じたく', text: '修道院の冬は長い。ふわふわの毛布をひとつ頼みたい。', goal: { type: 'deliver', item: 'blanket', qty: 1 }, reward: 700, giver: '修道士のエド' },
    { title: '旅の外套', text: '遠い国まで歌いに行く。雨に強い外套がほしいんだ。', goal: { type: 'deliver', item: 'bluecloak', qty: 1 }, reward: 1000, giver: '吟遊詩人のピエト' },
    { title: '霧の谷', text: '谷に溜まる霧は、綿のようにすくえるらしい。', goal: { type: 'level', skill: 'gather', level: 28 }, reward: 1500, giver: '旅の商人ロイ' },
    { title: '涼しい肩掛け', text: '鍛冶場は暑くてね。霧のショールを妻に贈りたい。', goal: { type: 'deliver', item: 'mistshawl', qty: 1 }, reward: 2500, giver: '鍛冶屋のガルド' },
    { title: '雲に届く', text: '雲の峰まで行けたら、雲だって摘めるはずだ。', goal: { type: 'level', skill: 'gather', level: 40 }, reward: 4000, giver: '粉ひきのハンス' },
    { title: '王さまの布団', text: '都から使いが来た。雲の布団を献上してほしいそうだ。', goal: { type: 'deliver', item: 'cloudfuton', qty: 1 }, reward: 8000, giver: '村長のオルガ' },
    { title: '星降る原', text: '果ての野には、星が綿になって降り積もるという。', goal: { type: 'level', skill: 'gather', level: 55 }, reward: 12000, giver: '吟遊詩人のピエト' },
    { title: 'いちばんの品', text: '星のマントを仕立てられたら、あなたはこの国いちばんの職人だ。', goal: { type: 'deliver', item: 'starmantle', qty: 1 }, reward: 30000, giver: '村長のオルガ' },
];

// 依頼の間隔（秒）と、閉じている間に進む上限（秒）
const ORDER_INTERVAL = 150;
const OFFLINE_CAP = 12 * 3600;

// ---------- 熟練: 同じ作業をくり返すと、その作業だけ速くなる ----------
const MASTERY_STEPS = [10, 50, 150, 400, 1000, 2500, 6000, 15000, 40000, 100000];
const MASTERY_SPEED = 0.04;   // 1 段ごとの速さ
const MASTERY_DOUBLE = 0.01;  // 1 段ごとの、2 つ出来る確率

// ---------- 村づくり: 品とコインを納めて建てると、ずっと効く ----------
// bonus: speed（skill の作業が速い。skill が無ければ全部）/ slot（依頼の枠）/ sell（売値）/ xp（経験）/ offline（閉じている間に進む上限、秒）/ reward（依頼のコイン）
const BUILDINGS = [
    { id: 'well', name: '井戸の屋根', total: 10, need: { cotton: 40, cottoncloth: 4 }, coins: 150, bonus: { type: 'speed', skill: 'gather', v: 0.1 }, desc: '雨の日でも水くみが楽になる' },
    { id: 'mill', name: '水車小屋', total: 20, need: { cottonthread: 25, pouch: 4 }, coins: 400, bonus: { type: 'speed', skill: 'spin', v: 0.1 }, desc: '川の力で糸車を回す' },
    { id: 'board', name: '広場の大きな掲示板', total: 30, need: { mitten: 5, redthread: 15 }, coins: 800, bonus: { type: 'slot', v: 1 }, desc: 'もっとたくさんの頼みが貼れる' },
    { id: 'dyehouse', name: '染め場', total: 45, need: { redcloth: 5, fluffthread: 20 }, coins: 1500, bonus: { type: 'speed', skill: 'dye', v: 0.1 }, desc: '大きな釜がいくつも並ぶ' },
    { id: 'market', name: '市場', total: 60, need: { redscarf: 5, pillow: 5 }, coins: 2500, bonus: { type: 'sell', v: 0.1 }, desc: '旅の商人が高く買っていく' },
    { id: 'weavehouse', name: '機織り小屋', total: 80, need: { fluffhat: 5, yellowthread: 20 }, coins: 4000, bonus: { type: 'speed', skill: 'weave', v: 0.1 }, desc: '機の音が一日じゅう響く' },
    { id: 'school', name: '学び舎', total: 100, need: { blanket: 3, yellowcloth: 10 }, coins: 6000, bonus: { type: 'xp', v: 0.05 }, desc: '職人たちが技を教えあう' },
    { id: 'knithall', name: '編み物の集会所', total: 120, need: { yellowsweater: 4, bluethread: 20 }, coins: 9000, bonus: { type: 'speed', skill: 'knit', v: 0.1 }, desc: '暖炉のまわりで編み棒が鳴る' },
    { id: 'inn', name: '宿屋の離れ', total: 150, need: { bigcushion: 4, bluecloak: 2 }, coins: 15000, bonus: { type: 'offline', v: 6 * 3600 }, desc: '留守の間も弟子が手伝ってくれる' },
    { id: 'atelier', name: '仕立て工房', total: 180, need: { mistshawl: 3, mistcloth: 10 }, coins: 25000, bonus: { type: 'speed', skill: 'sew', v: 0.1 }, desc: '大きな裁ち台と鏡のある工房' },
    { id: 'tower', name: '見張りの塔', total: 220, need: { cloudsweater: 3, cloudthread: 20 }, coins: 40000, bonus: { type: 'reward', v: 0.1 }, desc: '遠くの町からも頼みが届く' },
    { id: 'gazebo', name: '星見の東屋', total: 280, need: { starscarf: 2, starcloth: 5 }, coins: 80000, bonus: { type: 'speed', v: 0.05 }, desc: '夜空を眺めると手がよく動く' },
];
const BUILDING_BY_ID = Object.fromEntries(BUILDINGS.map((b) => [b.id, b]));

// ---------- ふわふわ祭り: 何度でも開ける。開くたびに村じゅうの作業が少し速くなる ----------
const FESTIVAL_SPEED = 0.01;     // 1 回ごとの速さ
const FESTIVAL_ITEMS = 3;        // 1 回に集める品の種類

// ---------- 日課: 毎日 3 つ。全部終えると続けた日数に応じたおまけ ----------
const DAILY_COUNT = 3;
const STREAK_MAX = 7;            // おまけが増えるのはこの日数まで

// ---------- 目標: 届いたら報酬を受け取れる ----------
// kind: total（合計のレベル）/ skill（スキルのレベル）/ orders / coins（稼いだ合計）/ actions / seen（図鑑）/ mastery（熟練 5 以上の作業の数）/ built / festival / streak
const GOALS = (() => {
    const g = [];
    const add = (id, kind, n, title, reward, extra = {}) => g.push({ id, kind, n, title, reward, ...extra });
    [30, 60, 100, 150, 200, 300, 400, 500, 594].forEach((n) => add(`total${n}`, 'total', n, `合計のレベル ${n}`, Math.round(3 * Math.pow(n, 1.5))));
    SKILLS.forEach((s) => [10, 25, 50, 75, 99].forEach((n) => add(`${s.id}${n}`, 'skill', n, `${s.name} Lv ${n}`, Math.round(2 * Math.pow(n, 1.9)), { skill: s.id })));
    [10, 50, 150, 400, 1000].forEach((n) => add(`orders${n}`, 'orders', n, `依頼を ${n} 件こなす`, n * 40));
    [1e3, 1e4, 1e5, 1e6, 1e7].forEach((n) => add(`coins${n}`, 'coins', n, `${n.toLocaleString('ja-JP')} コイン稼ぐ`, Math.round(n * 0.1)));
    [500, 5000, 30000, 100000].forEach((n) => add(`actions${n}`, 'actions', n, `${n.toLocaleString('ja-JP')} 回作業する`, Math.round(n * 0.6)));
    [15, 30, ITEMS.length].forEach((n) => add(`seen${n}`, 'seen', n, n === ITEMS.length ? '図鑑をすべて埋める' : `図鑑を ${n} 種埋める`, n * 60));
    [1, 5, 15, 30].forEach((n) => add(`mastery${n}`, 'mastery', n, `熟練 5 の作業を ${n} つ`, n * 400));
    [1, 4, 8, BUILDINGS.length].forEach((n) => add(`built${n}`, 'built', n, n === BUILDINGS.length ? '村をすべて建てる' : `村に ${n} つ建てる`, n * 800));
    [1, 5, 20, 50, 100].forEach((n) => add(`festival${n}`, 'festival', n, `祭りを ${n} 回開く`, n * 1000));
    [3, 7, 30].forEach((n) => add(`streak${n}`, 'streak', n, `日課を ${n} 日続ける`, n * 300));
    return g;
})();
const GOAL_BY_ID = Object.fromEntries(GOALS.map((g) => [g.id, g]));
