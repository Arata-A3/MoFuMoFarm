// MoFuMoFarm の自動テスト。
// 使い方: node tests/run.mjs            （すべて）
//         node tests/run.mjs 保存 戦い     （名前に含まれる語で絞り込み）
// 必要なもの: Node 22 以上と Google Chrome（場所が違うときは環境変数 CHROME_PATH）。
// リポジトリを小さな HTTP サーバーで配信し、ヘッドレス Chrome を DevTools プロトコルで操作する。
import http from 'node:http';
import { spawn } from 'node:child_process';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, extname, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const filters = process.argv.slice(2);
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

// ---------- 配信 ----------
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };
const server = http.createServer(async (req, res) => {
    let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (path.endsWith('/')) path += 'index.html';
    const file = normalize(join(ROOT, path));
    if (!file.startsWith(normalize(ROOT))) { res.writeHead(403).end(); return; }
    try {
        const body = await readFile(file);
        res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
        res.end(body);
    } catch { res.writeHead(404).end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const ORIGIN = `http://127.0.0.1:${server.address().port}`;
const URL0 = ORIGIN + '/index.html';

// ---------- Chrome ----------
const CHROME = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => p && existsSync(p));
if (!CHROME) { console.error('Chrome が見つかりません。環境変数 CHROME_PATH で場所を指定してください。'); process.exit(2); }
const profile = await mkdtemp(join(tmpdir(), 'mf-test-'));
const DPORT = 9400 + Math.floor(Math.random() * 500);
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${DPORT}`, `--user-data-dir=${profile}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
let targets;
for (let i = 0; i < 100; i++) {
    try { targets = await (await fetch(`http://127.0.0.1:${DPORT}/json/list`)).json(); if (targets.some(t => t.type === 'page')) break; } catch { }
    await sleep(100);
}
const ws = new WebSocket(targets.find(t => t.type === 'page').webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r));
let msgId = 0;
const waits = new Map(), listeners = [];
ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && waits.has(m.id)) { waits.get(m.id)(m); waits.delete(m.id); }
    else if (m.method) listeners.forEach(fn => fn(m));
});
const send = (method, params = {}) => new Promise(r => { const i = ++msgId; waits.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const pageErrors = [];
listeners.push((m) => {
    if (m.method === 'Runtime.exceptionThrown') pageErrors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') pageErrors.push(m.params.args.map(a => a.value ?? a.description).join(' '));
});
const waitEvent = (name, ms = 8000) => new Promise((resolve) => {
    const t = setTimeout(() => { listeners.splice(listeners.indexOf(fn), 1); resolve(null); }, ms);
    const fn = (m) => { if (m.method === name) { clearTimeout(t); listeners.splice(listeners.indexOf(fn), 1); resolve(m); } };
    listeners.push(fn);
});
await send('Runtime.enable');
await send('Page.enable');

// ページの中で使う道具
const PRELUDE = `
const ok = (c, m) => { if (!c) throw new Error(m); };
const eq = (a, b, m) => { const x = JSON.stringify(a), y = JSON.stringify(b); if (x !== y) throw new Error(m + ': ' + x + ' !== ' + y); };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const rect = (e) => e.getBoundingClientRect();
const give = (id, n) => { addItem(id, n); };
const until = async (fn, ms = 3000) => { const t = Date.now(); while (!fn()) { if (Date.now() - t > ms) throw new Error('待ちきれない'); await sleep(20); } };
const noOverflow = (tag) => { const W = document.documentElement.clientWidth; ok(document.documentElement.scrollWidth <= W, tag + ': 横にはみ出している (' + document.documentElement.scrollWidth + ' > ' + W + ')'); };
`;
async function run(body) {
    const r = await send('Runtime.evaluate', { expression: `(async () => { ${PRELUDE}\n${body}\n})()`, awaitPromise: true, returnByValue: true });
    if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description?.split('\n')[0] || r.result.exceptionDetails.text);
    return r.result.result.value;
}
async function open({ width = 390, height = 844, hash = '', fresh = true, preset = null, keepStory = false, keepHero = false } = {}) {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 769 });
    // 先に空のページへ移る（閉じる直前の自動保存が済んでから消すため）
    const blank = waitEvent('Page.loadEventFired');
    await send('Page.navigate', { url: 'about:blank' });
    await blank;
    // 閉じる直前の IndexedDB への書き込みが後から届くことがあるので、少し待ってから消す
    if (fresh) await new Promise((r) => setTimeout(r, 250));
    if (fresh) await send('Storage.clearDataForOrigin', { origin: ORIGIN, storageTypes: 'local_storage,indexeddb' });
    let scriptId = null;
    if (preset) scriptId = (await send('Page.addScriptToEvaluateOnNewDocument', { source: `if (location.pathname.endsWith('index.html')) { ${preset} }` })).result.identifier;
    const loaded = waitEvent('Page.loadEventFired');
    await send('Page.navigate', { url: URL0 + (hash ? '#' + hash : '') });
    await loaded;
    if (scriptId) await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: scriptId });
    await run(`await until(() => window.__mfReady); window.__mfDialogGuardMs = 0;`);
    // 主人公は決めておく
    if (!keepHero) await run(`if (!state.hero) state.hero = 'h1'; if (!state.name) state.name = 'テスト'; if ($('heroDialog').open) $('heroDialog').close();`);
    // 最初の物語とお知らせは閉じておく
    if (!keepStory) await run(`await sleep(150); pendingStory.length = 0; ['storyDialog', 'noticeDialog'].forEach(id => { if ($(id).open) $(id).close(); });`);
}

// ---------- テスト ----------
const tests = [];
const test = (name, fn) => tests.push({ name, fn });
const TABS = ['home', 'map', 'shop', 'bag', 'account', 'status', 'msg', 'news', 'dex', 'settings'];
// すぐ勝てるように強くする
const STRONG = `state.lv = 60; state.mpBonus = 0; calcStats; const w0 = winst(grid().main); w0.lv = 20;`;
const winOnce = `
    let guard = 0;
    while (battle && !battle.over && guard++ < 400) act('attack');
    ok(battle.over, '終わった');`;

test('起動: エラーなく開き、版の表示と読み込みの ?v= がそろう', async () => {
    await open({ keepStory: true, keepHero: true });
    await run(`
        eq($('appVersion').textContent, 'v' + APP_VERSION, '版の表示');
        const vs = [...document.querySelectorAll('script[src], link[rel=stylesheet]')].map(e => (e.src || e.href).match(/\\?v=([\\d.]+)/)?.[1]);
        ok(vs.every(v => v === APP_VERSION), '?v= が APP_VERSION とそろう: ' + vs.join(','));
        const j = await (await fetch('version.json')).json();
        eq(j.version, APP_VERSION, 'version.json');
        eq(document.title, 'モフモファーム', 'タイトル');
        await until(() => $('storyDialog').open);
        ok(!$('heroDialog').open, '最初の話が先');
        while ($('storyDialog').open) $('storyDialog').querySelector('[data-act=storynext]').click();
        ok(state.story.start, '最初の物語');
        await until(() => $('heroDialog').open);
        ok($('heroDialog').textContent.includes('探索者の登録'), '登録の画面');
        ok(HEROES().length >= 9, '主人公の絵');
        $('heroDialog').dispatchEvent(new Event('cancel', { cancelable: true }));
        ok($('heroDialog').open, '最初は閉じられない');
        $('heroDialog').querySelector('[data-act=heropick][data-id=h3]').click();
        $('heroDialog').querySelector('[data-act=herook]').click();
        ok($('heroDialog').open && !state.hero, '名前がないと登録できない');
        const inp = $('heroName');
        inp.value = '  新 しい' + String.fromCharCode(10) + '名前をとても長くしてみる  '; inp.dispatchEvent(new Event('input', { bubbles: true }));
        ok($('heroNameShow').textContent.startsWith('新 しい'), '探索者証に名前が出る');
        $('heroDialog').querySelector('[data-act=herook]').click();
        eq(state.hero, 'h3', '選んだ主人公');
        eq(state.name, '新 しい名前をとても長く', '名前は整えて上限まで'); eq([...state.name].length, NAME_MAX, '上限の長さ');
        openApp('home'); ok(document.querySelector('.idcard').textContent.includes('新 しい'), '探索者証に名前');
        ok(!$('heroDialog').open, '閉じる');
        await until(() => $('storyDialog').open);
        ok(state.story.reg, '登録のあとの話');
        ok($('storyDialog').textContent.includes(state.name + 'さん'), '話の中で名前を呼ぶ');
        while ($('storyDialog').open) $('storyDialog').querySelector('[data-act=storynext]').click();
        ok(document.querySelector('.home [data-act=app][data-id=map]'), 'ホームにマップ'); openApp('map'); ok(document.querySelector('.city [data-act=gate]'), 'ゲートが出ている');
    `);
});

test('データ: 素材・武器・目標・物語が食い違わない', async () => {
    await open();
    await run(`
        GATES.forEach((g, i) => { [0, 1, 2, 3].forEach(k => ok(ITEM_BY_ID[matId(i, k)], g.name + ' の素材')); g.enemies.forEach(([n, s]) => ok(s, n)); });
        WEAPONS.forEach(w => { ok(W_TYPES[w.type], w.id + ' の種類'); ok(EL_BY_ID[w.el], w.id + ' の属性'); ok(W_RARITY[w.rar], w.id + ' の珍しさ'); w.skills.forEach(s => ok(SKILL_KINDS[s.kind], w.id + ' のスキル'));
            for (let s = 0; s < STAR_MAX; s++) Object.keys(uncapCost(w, s).need).forEach(id => ok(ITEM_BY_ID[id], w.id + ' の上限解放 ' + id)); });
        WEAPONS.forEach(w => ok(['drop', 'boss', 'sr', 'raid', 'raidsr', 'train'].includes(w.how), w.id + ' の手に入れ方'));
        GOALS.forEach(g => Object.keys(g.reward).forEach(k => ok(k === 'yen' || ITEM_BY_ID[k], g.id + ' の報酬 ' + k)));
        Object.values(STORY).flat().forEach(([who]) => ok(PEOPLE[who], '物語の人 ' + who));
        ABILITIES.forEach(a => ok(a.id === 'slash' || ABIL_NODE[a.id], a.id + ' が盤にある'));
        eq(BOARD.length, BOARD_N * BOARD_N, '盤のマス');
        BOARD.forEach(n => ok(n.abil ? ABILITIES.some(a => a.id === n.abil) : Object.values(BOARD_STATS).some(x => x.key === n.stat), n.key));
        PORTRAITS.forEach(id => ok(id.startsWith('h') || PEOPLE[id], '絵の人 ' + id));
        ok(WEAPON_BY_ID[STARTER_WEAPON], '最初の武器');
    `);
});

test('戦い: 画面のボタンで戦って勝つと、報酬と次の階が開く', async () => {
    await open();
    await run(`
        const g0 = state.yen;
        document.querySelector('[data-act=app][data-id=map]').click();
        ok(document.querySelector('.city .pin.next[data-id="0"]'), '最初のゲートを選んでおく');
        document.querySelector('[data-act=gate][data-id="1"]').dispatchEvent(new MouseEvent('click', { bubbles: true }));
        ok(document.querySelector('.sheet[data-key=sheet1]'), 'ピンを押すとカードが替わる');
        document.querySelector('[data-act=gate][data-id="0"]').dispatchEvent(new MouseEvent('click', { bubbles: true }));
        document.querySelector('.sheet .go[data-act=quest][data-g="0"][data-f="1"]').click();
        ok(battle && $('app').classList.contains('full'), '戦いの画面が大きく開く');
        ok(document.querySelector('.bt .enemy-art'), '敵の絵');
        let n = 0;
        while (!battle.over && n++ < 300) { document.querySelector('[data-act=attack]').click(); }
        eq(battle.over, 'win', '勝った');
        ok(state.yen > g0 && state.stats.stages === 1, '円とクリア数');
        eq(state.cleared[0], 1, '1 階を越えた');
        ok(floorOpen(0, 2), '2 階が開く');
        ok(document.querySelector('.result.win'), '結果');
        document.querySelector('[data-act=nextfloor]').click();
        eq(battle.q.f, 2, '次の階へ');
        document.querySelector('[data-act=retreat]').click();
        eq(battle.over, 'retreat', '撤退');
        document.querySelector('[data-act=endbattle]').click();
        ok(!battle && !$('app').classList.contains('full'), '閉じる');
        ok(document.querySelector('.sheet .go[data-f="2"]'), '次の階へ出発のボタン');
        document.querySelector('#homeBtn').click(); ok(document.querySelector('.home .apps'), 'ホームに戻る');
    `);
});

test('戦い: 奥義・能力・回復薬・敵の大技が動く', async () => {
    await open();
    await run(`
        ${STRONG}
        state.board['2,3'] = true; state.equip = ['slash', 'focus']; state.abil.focus = 1;
        startQuest({ kind: 'gate', g: 0, f: 1 });
        battle.charge = 100; act('attack');
        ok(battle.charge < 100, '奥義でゲージを使う');
        ok(battle.log.some(l => l.text.includes(calcStats().ougiName) || l.text.includes('奥義')), '奥義の記録');
        battle.enemy.hp = battle.enemy.maxHp = 1e9; battle.enemy.trait = null;
        act('abil', 'focus'); ok(battle.buffs.atk, '攻撃アップ'); ok(!abilReady('focus'), '待ち時間');
        battle.php = 1; ok(act('potion'), '回復薬'); ok(battle.php > 1, '回復した'); eq(battle.potions, potionSupply(state.hrank) - 1, '数が減る');
        battle.enemy.ct = battle.enemy.ctMax - 1; act('attack');
        ok(battle.lastHurt && battle.lastHurt.special, '大技');
        battle.php = 1; battle.enemy.ct = battle.enemy.ctMax - 1; battle.buffs = {}; act('attack');
        eq(battle.over, 'lose', '負ける');
        ok(!state.cleared[0], '負けたら進まない');
    `);
});

test('オート: 勝ったら止まり、裏に回っても動き、離れていた分はまとめて進む', async () => {
    await open();
    await run(`
        ${STRONG}
        Object.keys(STORY).forEach(k => { state.story[k] = true; }); pendingStory.length = 0; if ($('storyDialog').open) $('storyDialog').close();
        state.auto = true;
        startFrom({ kind: 'gate', g: 0, f: 1 });
        ok(!('repeat' in state), '周回は無い');
        autoAt = Date.now() - 60000;
        tick();
        eq(battle.over, 'win', '離れていた分がまとめて進んで勝つ');
        const s = state.stats.stages;
        await sleep(AUTO_MS * 4);
        eq(state.stats.stages, s, '勝ったら止まる');
        document.querySelector('[data-act=nextfloor]').click();
        const t = battle.turn;
        Object.defineProperty(document, 'hidden', { value: true, configurable: true });
        await sleep(AUTO_MS * 4);
        ok(battle.turn > t || battle.over, '裏に回っても動く');
        delete document.hidden;
        battle.enemy.hp = battle.enemy.maxHp = 1e15; battle.php = battle.pmax = 1e15;
        openWeapon(state.weapons[0].uid); const t2 = battle.turn;
        await sleep(AUTO_MS * 3);
        eq(battle.turn, t2, '画面を開いている間は止まる');
        $('weaponDialog').close(); full = true; renderAll();
        document.querySelector('[data-act=auto]').click(); ok(!state.auto, 'オートを切る');
    `);
});

test('探索者の名前: 写真だけ決めていた記録では名前を聞き、設定から変えられる', async () => {
    await open();
    await run(`
        state.name = ''; pendingStory.length = 0; state.story.start = true;
        tick();
        ok($('heroDialog').open, '名前を聞く');
        $('heroDialog').dispatchEvent(new Event('cancel', { cancelable: true }));
        ok($('heroDialog').open, '閉じられない');
        $('heroName').value = 'あとの名'; $('heroName').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
        eq(state.name, 'あとの名', 'Enter で決まる'); ok(!$('heroDialog').open, '閉じる');
        openSettings(); ok($('view').textContent.includes('あとの名'), '設定に名前');
        $('view').querySelector('[data-act=hero]').click();
        ok($('heroDialog').open && $('heroName').value === 'あとの名', '今の名前が入っている');
        $('heroName').value = '別の名'; $('heroDialog').querySelector('[data-act=herook]').click();
        eq(state.name, '別の名', '変えられる');
        eq(mergeState({ ...JSON.parse(serialize()), name: 123 }).name, '', 'おかしな名前は捨てる');
    `);
});

test('探索者ランク: 噂は越えたゲートで上がり、公認は昇格試験で上がる', async () => {
    await open();
    await run(`
        eq(HUNTER_RANKS[0], 'F', '一番下は F');
        eq(hunterRank(), 0, '最初は噂も F'); eq(state.hrank, 0, '公認も F');
        openApp('home'); ok(document.querySelector('.idcard .hrank').textContent.includes('F'), '探索者証');
        state.cleared[0] = 1; eq(hunterRank(), 1, '階を越えると噂は E');
        state.cleared[0] = FLOORS; tick();
        eq(hunterRank(), 2, 'ゲートを越えると噂は D'); eq(state.hrank, 0, '公認は上がらない');
        openApp('home'); ok(document.querySelector('.idcard .fame').textContent.includes('D'), 'ホームの探索者証に噂');
        openApp('account'); ok(document.querySelector('.exam [data-act=exam]'), '試験を受けられる');
        ok(document.querySelector('.office .talk').textContent.includes('D'), 'ズレに応じた声');
        ok(!startQuest({ kind: 'exam', r: 2 }), '1 つ上しか受けられない');
        // 打ち込み台は攻めてこず、薬局の薬は使えない。時間切れで落ちても治療費はかからない
        state.meds = 5; state.yen = 1e6;
        ok(startQuest({ kind: 'exam', r: 1 }), 'E の試験を受ける'); eq(battle.enemy.shape, 'dummy', '打ち込み台');
        battle.potions = 0; battle.php = 1; ok(!act('potion'), '薬局の薬は持ち込めない');
        battle.enemy.hp = battle.enemy.maxHp = 1e12;
        for (let i = 0; i < EXAMS[1].turns; i++) act('attack');
        eq(battle.php, 1, '攻めてこない');
        eq(battle.over, 'lose', '時間切れで不合格'); eq(state.yen, 1e6, '治療費はない'); eq(state.hurtAt, 0, 'けがもない'); eq(state.hrank, 0, '上がらない');
        closeBattle();
        const y = state.yen, w = have('whet');
        startQuest({ kind: 'exam', r: 1 }); battle.enemy.hp = 1; act('attack');
        eq(battle.over, 'win', '合格'); eq(HUNTER_RANKS[state.hrank], 'E', '公認 E');
        eq(state.yen, y + RANK_REWARD[1].yen, '支給の円'); eq(have('whet'), w + RANK_REWARD[1].whet, '支給の砥石');
        ok(!questOpen({ kind: 'exam', r: 1 }), '二度は受けられない'); closeBattle();
        ok(examD(2) > examD(1), '上の試験ほど強い');
        // 上のランクは試験官が攻めてくる。倒れても治療費はない
        state.hrank = 3; ok(startQuest({ kind: 'exam', r: 4 }), 'B の試験'); eq(EXAMS[4].kind, 'duel', '試験官');
        battle.php = 1; battle.potions = 0; battle.buffs = {}; battle.enemy.hp = 1e12; battle.enemy.ct = battle.enemy.ctMax - 1; act('attack');
        eq(battle.over, 'lose', '倒れる'); eq(state.yen, y + RANK_REWARD[1].yen, '治療費はない'); closeBattle();
        state.hrank = HUNTER_RANKS.length - 1; eq(nextExam(), 0, '最上位の上はない');
        const prev = JSON.parse(serialize()); delete prev.rankF; prev.hrank = 0;
        eq(HUNTER_RANKS[mergeState(prev).hrank], 'E', 'F を足す前の E は E のまま');
        const old = JSON.parse(serialize()); delete old.lv; delete old.slots; delete old.hrank; old.rank = 40;
        const m = mergeState(old);
        eq(m.lv, 40, '前のランクは経験の段に'); eq(m.slots, 9, '前の枠は引き継ぐ');
    `);
});

test('周りの対応: 噂で買取と薬局の値段が変わり、名が売れると指名の依頼が来る', async () => {
    await open();
    await run(`
        const id = ITEMS.slice().sort((a, b) => b.sell - a.sell)[0].id, p0 = sellPrice(id), m0 = medPrice();
        eq(offerChance(1), 0, '無名なら指名はない');
        state.cleared[0] = FLOORS; state.cleared[2] = FLOORS;
        eq(hunterRank(), 3, '噂は C');
        ok(sellPrice(id) > p0, '買取に色が付く'); ok(medPrice() < m0, '薬局が安くなる');
        state.hrank = 0; ok(talkLine(3, 1)[1].includes('C'), '噂が上なら試験を勧められる');
        ok(talkLine(1, 4)[0] === 'miyauchi', '肩書きだけだと皮肉を言われる');
        const o = makeOffer(); ok(o, '指名が来る'); eq(state.offers.length, 1, '一覧に');
        openApp('msg'); document.querySelector('[data-act=thread][data-id=offer]').click(); ok(document.querySelector('.offer [data-act=quest]'), '依頼の画面に出る');
        const y = state.yen;
        startQuest({ kind: 'gate', g: o.g, f: o.f }); while (!battle.over) { battle.enemy.hp = 1; act('attack'); }
        ok(battle.offer, '指名を果たす'); eq(state.offers.length, 0, '消える'); ok(state.yen - y >= o.yen, '依頼料'); closeBattle();
        const o2 = makeOffer(); o2.until = Date.now() - 1; eq(expireOffers(), 1, '期限で消える');
        const o3 = makeOffer(); const back = mergeState(JSON.parse(serialize()));
        eq(back.offers.length, 1, '保存して戻る'); eq(back.offers[0].g, o3.g, '中身も');
        // 公認ランクで緊急討伐の依頼料が増える
        const r = spawnRaid('fire'); r.mine = r.maxHp; r.born = Date.now() - RAID_TIME * 1000;
        state.hrank = 0; const y0 = state.yen; settleRaids(); const low = state.yen - y0;
        const r2 = spawnRaid('fire'); r2.d = r.d; r2.mine = r2.maxHp; r2.born = Date.now() - RAID_TIME * 1000;
        state.hrank = 4; const y1 = state.yen; settleRaids(); ok(state.yen - y1 > low, '公認が高いと依頼料が増える');
    `);
});

test('撃破と戦力: 倒すと演出が出て、戦力が変わると知らせる', async () => {
    await open();
    await run(`
        ${STRONG}
        startFrom({ kind: 'gate', g: 0, f: 1 }); renderAll();
        ok(document.querySelector('.ehp'), '敵の体力');
        battle.enemy.hp = 1; act('attack'); renderAll();
        ok(battle.lastKill, '倒した記録');
        ok(document.querySelector('.kill .kill-word'), '撃破の演出');
        retreat(); closeBattle(); renderAll();
        const p = power();
        state.board['3,2'] = true; renderAll();
        ok(power() > p, '強くなる');
        ok($('powerToast').classList.contains('show'), '戦力の知らせ');
        ok($('powerToast').textContent.includes(fmt(power())), '新しい戦力');
        const pp = powerParts(); ok(pp.board > 0 && pp.total === power(), '内訳');
    `);
});

test('レイド: 現れて、与えた傷が残り、避難誘導中は弱く、ほかの探索者が倒すと分け前が出る', async () => {
    await open();
    await run(`
        ${STRONG}
        state.cleared[0] = FLOORS;
        const r = spawnRaid('fire');
        openApp('news');
        ok(document.querySelector('[data-act=raid]'), '挑むボタン');
        document.querySelector('[data-act=raid][data-id="' + r.rid + '"]').click();
        ok(battle && battle.q.kind === 'raid', 'レイドに挑む');
        for (let i = 0; i < 3; i++) act('attack');
        retreat(); closeBattle();
        ok(findRaid(r.rid).mine > 0 && raidHp(findRaid(r.rid)) < r.maxHp, '傷が残る');
        startQuest({ kind: 'raid', rid: r.rid }); battle.enemy.hp = 1; act('attack');
        eq(battle.over, 'win', '倒した'); ok(!findRaid(r.rid), '倒すと消える'); eq(state.stats.raids, 1, '数');
        ok(have('frag_fire') > 0, '核片');
        closeBattle();
        // 避難誘導中は攻撃が下がる
        const r3 = spawnRaid('wind');
        startQuest({ kind: 'raid', rid: r3.rid }); const m1 = hitMul();
        r3.born = Date.now() - EVAC_TIME * 1000 - 1; const m2 = hitMul();
        ok(Math.abs(m1 / m2 - (1 - EVAC_CUT)) < 1e-9, '避難誘導中は攻撃が下がる');
        retreat(); closeBattle(); state.raids = [];
        // ほかの探索者が倒すと、与えた傷の分だけ依頼料
        const r2 = spawnRaid('water'); r2.mine = r2.maxHp / 2; r2.born = Date.now() - RAID_TIME * 1000;
        const y0 = state.yen;
        eq(settleRaids(), 1, 'ほかの探索者が倒す'); ok(!findRaid(r2.rid), '消える');
        ok(state.yen > y0, '共闘の依頼料'); ok(have('frag_water') > 0, '核片も分ける');
        const r4 = spawnRaid('water'); r4.born = Date.now() - RAID_TIME * 1000; const y1 = state.yen;
        eq(settleRaids(), 1, '戦っていなくても消える'); eq(state.yen, y1, '戦っていなければ何もない');
        state.raids = []; for (let i = 0; i < 10; i++) maybeSpawnRaid();
        ok(state.raids.length <= RAID_MAX, '数の上限');
    `);
});

test('武器: 魔石で上げ、上限解放とスキル上げができ、鍵を掛けると売れない', async () => {
    await open();
    await run(`
        window.confirm = () => true;
        const w = newWeapon(state, 'pipe'); state.yen = 1e9; give('ms2', 50); give('whet', 2);
        openWeapon(w.uid);
        const d = $('weaponDialog');
        d.querySelector('[data-act=feed][data-id=ms2][data-n="1"]').click();
        ok(w.lv > 1, '魔石で上がる: ' + w.lv);
        d.querySelector('[data-act=feed][data-id=ms2]:last-of-type').click();
        eq(w.lv, wCap(w), '上限まで');
        const c = uncapCost(WEAPON_BY_ID[w.id], 0);
        Object.entries(c.need).forEach(([id, n]) => give(id, n)); renderWeaponDialog();
        d.querySelector('[data-act=uncap]').click();
        eq(w.star, 1, '上限解放'); eq(wCap(w), STAR_MAX_LV[1], '上限');
        d.querySelector('[data-act=slvwhet]').click(); eq(w.slv, 2, '砥石');
        const dup = newWeapon(state, 'pipe'); renderWeaponDialog();
        d.querySelector('[data-act=slvdupe]').click(); eq(w.slv, 3, '重ねる'); ok(!winst(dup.uid), '重ねた武器は無くなる');
        d.querySelector('[data-act=wlock]').click(); ok(w.lock, '鍵');
        ok(d.querySelector('[data-act=wsell]').disabled, '鍵を掛けると売れない');
        d.querySelector('[data-act=wlock]').click();
        const y = state.yen; d.querySelector('[data-act=wsell]').click();
        ok(!winst(w.uid) && state.yen > y && !d.open, '売った');
    `);
});

test('編成: メインとサブを選ぶと強さが変わり、枠は円で増える', async () => {
    await open();
    await run(`
        const p0 = power(calcStats());
        const a = newWeapon(state, 'pipe');
        eq(state.slots, SLOT_MIN, '最初の枠');
        bagTab = 'grid'; openApp('bag');
        document.querySelector('[data-act=slotsub]:not([data-id^="1"])').click();
        ok($('pickDialog').open, '選ぶ画面');
        $('pickDialog').querySelector('[data-act=wpick][data-id="' + a.uid + '"]').click();
        ok(grid().subs.includes(a.uid), 'サブに入る');
        ok(power(calcStats()) > p0, '強くなる');
        state.hrank = 1; state.yen = slotCost(SLOT_MIN) - 1; renderAll(); ok(document.querySelector('[data-act=buyslot]').disabled, '足りないと押せない');
        state.yen = slotCost(SLOT_MIN); renderAll(); document.querySelector('[data-act=buyslot]').click();
        eq(state.slots, SLOT_MIN + 1, '枠が増える'); eq(state.yen, 0, '円が減る');
        state.hrank = 0; state.slots = permitMax(0); renderAll();
        ok(!document.querySelector('[data-act=buyslot]'), 'ランクが足りないと申請できない'); ok(document.querySelector('.wtile.locked'), 'いるランクを出す');
        state.hrank = 1; renderAll(); ok(document.querySelector('[data-act=buyslot]'), 'ランクが上がると申請できる');
        state.hrank = HUNTER_RANKS.length - 1; state.slots = SLOT_MAX; renderAll(); ok(!document.querySelector('[data-act=buyslot]'), '上限で消える');
        document.querySelector('[data-act=gridset][data-id="1"]').click();
        eq(state.grid, 1, '編成 2');
    `);
});

test('経験・能力の盤: 経験で点が増え、となりのマスから好きな順に取れる', async () => {
    await open();
    await run(`
        const ups = gainExp(1e6);
        ok(state.lv > 10, '段: ' + state.lv);
        eq(bpFree(), state.lv - 1, '点');
        ok(!nodeCanTake('1,3'), '離れたマスは取れない');
        openApp('status');
        ok(document.querySelector('.node[data-id="3,3"].own'), '真ん中は持っている');
        document.querySelector('[data-act=node][data-id="2,3"]').click();
        ok(document.querySelector('[data-act=take][data-id="2,3"]'), '選ぶと取るボタン');
        document.querySelector('[data-act=take][data-id="2,3"]').click();
        ok(state.board['2,3'] && state.abil.focus, '能力を覚える');
        ok(state.equip.includes('focus'), '空きがあれば自動で付ける');
        ok(nodeCanTake('1,3'), 'となりが開く');
        const free = bpFree();
        ok(takeNode('3,2'), '別の向きにも取れる'); eq(bpFree(), free - 1, '点が減る');
        const a0 = calcStats().atk;
        document.querySelector('[data-act=equip][data-id=focus]').click(); ok(!state.equip.includes('focus'), '外す');
        document.querySelector('[data-act=equip][data-id=focus]').click(); ok(state.equip.includes('focus'), '付ける');
        give('awk', 99); state.yen = 1e9; renderAll();
        document.querySelector('[data-act=abilup][data-id=focus]').click(); eq(state.abil.focus, 2, '能力のレベル');
        window.confirm = () => true;
        document.querySelector('[data-act=breset]').click();
        ok(calcStats().atk < a0, '振り直し'); eq(bpFree(), state.lv - 1, '点が戻る');
        ok(!state.equip.includes('focus'), '盤から外れた能力は外れる');
        give('deep', DEEP_PER_POINT); renderAll();
        document.querySelector('[data-act=deepconv]').click(); eq(bpFree(), state.lv, '結晶を点に');
    `);
});

test('メッセージと目標: 依頼が届き、目標の報酬を受け取れる', async () => {
    await open();
    await run(`
        state.yen = 1e9;
        state.lv = 100; state.story.reg = true; state.chat = {};
        eq(chatTick(Date.now()).join(), 'hayase', '出会った人からあいさつが届く');
        openApp('msg'); ok(document.querySelector('[data-act=thread][data-id=hayase] .badge'), '読んでいない数'); document.querySelector('[data-act=thread][data-id=hayase]').click();
        eq(state.chat.hayase.unread, 0, '開くと読んだことになる');
        eq(document.querySelectorAll('[data-act=chatreply]').length, 2, 'あいさつの返事は 2 つから選ぶ');
        document.querySelector('[data-act=chatreply][data-id="1"]').click();
        eq(state.chat.hayase.log.length, 3, '返事と相手の返事が残る');
        ok(!chatTick(Date.now()).length, '返事のすぐあとには依頼は来ない');
        state.chat.hayase.next = 0; chatTick(Date.now()); renderView();
        eq(state.chat.hayase.goal, 'power500', '依頼は 1 件ずつ、進んでいるものから');
        const y = state.yen;
        document.querySelector('[data-act=goal][data-who=hayase]').click();
        ok(state.goals.power500 && state.yen > y, '受け取った');
        ok(document.querySelector('.bubble-row.mine') && document.querySelector('.got'), '報告とお礼が会話に残る');
        eq(state.chat.hayase.goal, null, '次の依頼は少しあとに届く');
        ok(!claimGoal('power500'), '二度は受け取れない');
        state.chat.hayase.talkAt = 0; state.chat.hayase.next = Date.now() + 1e6; chatTick(Date.now());
        ok(Number.isInteger(state.chat.hayase.talk), '依頼のあいだに雑談が届く');
        // 友好度: 好みの返事で多く上がり、段階が上がると贈り物と特典
        const fp0 = state.chat.hayase.fp, like = CHAT.hayase.likes[1 + state.chat.hayase.talk];
        chatReply('hayase', like);
        eq(state.chat.hayase.fp, fp0 + FRIEND_LIKE, '好みの返事で多く上がる');
        ok(state.chat.hayase.log.some(e => e.like), '喜んだ返事の印');
        const fee0 = rescueFee(), whet0 = have('whet');
        addFriend('hayase', FRIEND_LV[2] - state.chat.hayase.fp, Date.now());
        eq(friendLv('hayase'), 2, '段階が上がる');
        ok(have('whet') > whet0 && state.chat.hayase.log.some(e => e.up === 2), '段階ごとの贈り物');
        ok(rescueFee() < fee0, '人ごとの特典');
        ok(goalReward('hayase', GOAL_BY_ID.power1000).yen > GOAL_BY_ID.power1000.reward.yen, '依頼の報酬が増える');
        msgThread = 'hayase'; renderView();
        ok(document.querySelector('.thread-head .friend .bar') && document.querySelector('.chat-note.up'), '友好度のゲージと段階の知らせ');
        state.chat.hayase.talk = null; state.chat.hayase.used = [0, 1, 2, 3, 4]; state.chat.hayase.talkAt = 0; chatTick(Date.now());
        ok(state.chat.hayase.talk >= CHAT.hayase.talks.length, '親しくなると新しい話をする');
        // 恋人: 親友になると告白が届き、待ってもらうともう一度、受けると恋人
        const hc = state.chat.hayase;
        hc.talk = null; addFriend('hayase', FRIEND_LV[FRIEND_LV.length - 1], Date.now()); hc.talkAt = 0; chatTick(Date.now());
        eq(hc.talk, 'confess', '親友になると告白が届く');
        renderView(); eq(document.querySelectorAll('[data-act=chatreply]').length, 2, '告白の返事も 2 つから選ぶ');
        chatReply('hayase', 1); hc.talkAt = 0; chatTick(Date.now());
        ok(hc.talk !== 'confess' && !hc.love, '待ってもらうと、すぐには届かない');
        hc.talk = null; hc.confessAt = 0; hc.talkAt = 0; chatTick(Date.now());
        eq(hc.talk, 'confess', '時間がたつともう一度届く');
        chatReply('hayase', 0);
        eq(friendLv('hayase'), FRIEND_LOVE, '受けると恋人');
        ok(hc.log.some(e => e.up === FRIEND_LOVE), '恋人になった知らせと贈り物');
        state.story.out1 = true; chatTick(Date.now()); state.chat.kanamura.talk = null; state.chat.kanamura.next = Date.now() + 1e9; addFriend('kanamura', 1000, Date.now()); state.chat.kanamura.talkAt = 0; chatTick(Date.now());
        eq(state.chat.kanamura.talk, 'confess', '恋人がいてもほかの人から告白が届く');
        chatReply('kanamura', 0); eq(friendLv('kanamura'), FRIEND_LOVE, '恋人は何人でもよい');
        // 別れると元恋人になり、そっけなくなる。親友の分まで戻すと、よりを戻せる
        msgThread = 'kanamura'; renderView();
        window.confirm = () => true; document.querySelector('[data-act=breakup]').click();
        const kc = state.chat.kanamura;
        ok(!kc.love && kc.ex && friendLv('kanamura') < FRIEND_LOVE, '別れると元恋人');
        ok(document.querySelector('.friend-lv.ex') && !document.querySelector('[data-act=breakup]'), '元恋人の表示');
        const nt = CHAT.kanamura.talks.length + CHAT.kanamura.talks2.length + CHAT.kanamura.talks3.length;
        kc.talkAt = 0; chatTick(Date.now()); ok(kc.talk >= nt, '元恋人はそっけない話をする');
        renderView(); eq(document.querySelectorAll('[data-act=chatreply]').length, 2, 'そっけない話にも返事できる');
        chatReply('kanamura', 0);
        const whetK = have('whet'); addFriend('kanamura', 1000, Date.now()); eq(have('whet'), whetK, '元恋人は段階の贈り物をくれない');
        kc.talkAt = 0; chatTick(Date.now()); eq(kc.talk, 'reunion', '親友の分まで戻すと、よりを戻す話が届く');
        chatReply('kanamura', 0); ok(kc.love && !kc.ex && friendLv('kanamura') === FRIEND_LOVE, 'よりを戻すと恋人');
        breakUp('kanamura'); msgThread = 'hayase';
        hc.talk = null; hc.used = talkList('hayase').map((_, i) => i).slice(0, CHAT.hayase.talks.length + CHAT.hayase.talks2.length); hc.talkAt = 0; chatTick(Date.now());
        ok(hc.talk >= CHAT.hayase.talks.length + CHAT.hayase.talks2.length, '恋人だけの話をする');
        renderView(); ok(document.querySelectorAll('[data-act=chatreply]').length === 2, '恋人の話にも返事できる');
        // 雨宮: 返事をしないと続けて届き、別れるときは食い下がる
        const t1 = Date.now(); state.story.in4 = true; chatTick(t1);
        const ac = state.chat.amamiya; ok(ac && ac.talk === 'greet', '雨宮さんと出会う');
        chatTick(t1 + 1000); eq(ac.log.filter(e => e.nag).length, 0, 'すぐには続けて届かない');
        for (let k = 1; k <= CHAT.amamiya.nags.length + 2; k++) chatTick(t1 + k * (NAG_WAIT * 1000 + 1));
        eq(ac.log.filter(e => e.nag).length, CHAT.amamiya.nags.length, '返事をしないと続けて届き、決まった数で止まる');
        chatReply('amamiya', 0); const nl = ac.log.length; ac.talkAt = t1 + 1e12; ac.next = t1 + 1e12; chatTick(t1 + 1e10); eq(ac.log.length, nl, '返事をすると止まる');
        ac.love = 1; ac.talk = null; ok(breakUp('amamiya') && ac.talk === 'plead' && ac.love, '別れようとすると食い下がる');
        msgThread = 'amamiya'; renderView();
        ok(!document.querySelector('[data-act=breakup]') && document.querySelectorAll('[data-act=chatreply]').length === 2, '食い下がられたら 2 つから選ぶ');
        chatReply('amamiya', 1); ok(ac.love && ac.talk === null, 'やめると恋人のまま');
        breakUp('amamiya'); chatReply('amamiya', 0); ok(!ac.love && ac.ex, 'それでも別れると元恋人');
        state.stats.playSec = 3600 * 5; eq(goalValue({ type: 'play' }), 5, '探索した時間の目標');
        eq(goalValue({ type: 'board' }), Object.keys(state.board).length, '素質の目標');
        state.story.out6 = true; chatTick(Date.now()); ok(state.chat.ayase, '綾瀬さんと出会う');
        state.chat.ayase.log.push({ t: Date.now(), text: CHAT.ayase.talks[0][0] });
        msgThread = 'hayase';
        const back = mergeState(JSON.parse(JSON.stringify(state)));
        eq(JSON.stringify(back.chat), JSON.stringify(state.chat), '会話は保存して戻せる');
        eq(back.chat.ayase.log.at(-1).text, CHAT.ayase.talks[0][0], '長いメッセージも保存できる');
    `);
});

test('前の作りの記録: 最初からになり、お知らせが出て、元の記録は残す', async () => {
    const old = JSON.stringify({ saveVersion: 1, appVersion: '1.2', coins: 999, skills: { gather: { xp: 10 } }, lastTick: Date.now() });
    await open({ preset: `localStorage.setItem('mofumofarm_save', ${JSON.stringify(old)});`, keepStory: true });
    await run(`
        eq(state.lv, 1, '最初から'); eq(state.saveVersion, SAVE_VERSION, '新しい形');
        ok($('noticeDialog').open, 'お知らせ');
        ok((localStorage.getItem('mofumofarm_save_preupdate') || '').includes('999'), '更新前の記録');
        $('noticeDialog').querySelector('[data-act=close]').click();
        await until(() => $('storyDialog').open);
        $('storyDialog').close();
    `);
    await open({ fresh: false });
    await run(`ok(!$('noticeDialog').open, '二度目は出ない'); eq(state.saveVersion, SAVE_VERSION, '保存も新しい形');`);
});

const FAKE_SYNC = `(() => {
    const real = window.fetch;
    const K = '__fakeSrv';
    const get = () => JSON.parse(sessionStorage.getItem(K) || '{"row":null,"key":"secret","puts":0}');
    const put = (s) => sessionStorage.setItem(K, JSON.stringify(s));
    window.__srv = { get, put };
    window.fetch = async (url, opt = {}) => {
        if (!String(url).includes('workers.dev')) return real(url, opt);
        const s = get();
        const res = (st, d) => new Response(JSON.stringify(d), { status: st });
        if (s.down) throw new TypeError('down');
        if (opt.headers['X-App-Key'] !== s.key) return res(401, {});
        if (opt.method === 'GET') {
            const have = Number(new URL(url).searchParams.get('rev'));
            if (!s.row) return res(200, { rev: 0 });
            if (s.row.rev === have) return res(200, { rev: have, same: true });
            return res(200, s.row);
        }
        const b = JSON.parse(opt.body);
        if (!s.row || b.force || s.row.rev === b.base) {
            s.row = { rev: (s.row ? s.row.rev : 0) + 1, t: b.t, dev: b.dev, data: b.data };
            s.puts++;
            put(s);
            return res(200, { rev: s.row.rev });
        }
        return res(409, s.row);
    };
})();`;

test('同期: つなぐと送られ、別の端末はリンクでつないで続きを読める', async () => {
    await open({ preset: FAKE_SYNC });
    await run(`
        sessionStorage.removeItem('__fakeSrv');
        state.yen = 1234; saveGame();
        openSettings();
        ok($('syncKey'), '合言葉の欄');
        await syncConnect('wrong');
        ok(!Sync.enabled(), '違う合言葉ではつながらない');
        await syncConnect('https://example.com/MoFuMoFarm/#key=secret');
        ok(Sync.enabled(), 'リンクを貼ってつながる');
        const row = __srv.get().row;
        eq(row.rev, 1, '送った'); eq(JSON.parse(row.data).yen, 1234, '中身');
        ok(!SaveStore.toCode(serialize()).includes('secret') && !serialize().includes('secret'), 'セーブに合言葉が入らない');
        ok(document.querySelector('.sync-st.ok'), 'そろっている表示');
        document.querySelector('[data-act=syncqr]').click();
        ok(document.querySelector('.qr svg'), 'QR コード');
        openApp('home');
    `);
    const srv = await run(`return JSON.stringify(__srv.get());`);
    await open({ preset: FAKE_SYNC + `sessionStorage.setItem('__fakeSrv', ${JSON.stringify(srv)}); localStorage.removeItem('mofumofarm_sync');`, hash: 'key=secret', keepStory: true });
    await run(`
        await until(() => $('syncDialog').open);
        ok(!location.hash, 'アドレスから合言葉を消す');
        ok($('syncDialog').textContent.includes('つないだ先に記録があります'), '最初は選ぶ');
        ok($('syncDialog').textContent.includes('ランク'), 'ランクを見せる');
        $('syncDialog').querySelector('[data-id=remote]').click();
        await until(() => state.yen === 1234);
        ok(Sync.enabled() && !$('syncDialog').open, 'つないだ');
    `);
});

test('同期: ほかの端末の続きに入れ替わり、両方で進めていたら選べる', async () => {
    await open({ preset: FAKE_SYNC });
    await run(`
        sessionStorage.removeItem('__fakeSrv');
        await syncConnect('secret');
        const other = (yen, dev = 'other') => { const s = __srv.get(); const p = JSON.parse(s.row.data); p.yen = yen; p.lastTick = Date.now(); s.row = { rev: s.row.rev + 1, t: Date.now(), dev, data: JSON.stringify(p) }; __srv.put(s); };
        const cfg = () => JSON.parse(localStorage.getItem('mofumofarm_sync'));

        startQuest({ kind: 'gate', g: 0, f: 1 });
        other(777);
        await Sync.pull();
        eq(state.yen, 777, '手を動かしていなければ、ほかの端末の続きに入れ替わる');
        ok(!battle, '戦いは閉じる');
        eq(cfg().rev, __srv.get().row.rev, '番号もそろう');

        state.yen = 50; Sync.touch();
        other(999);
        const p = Sync.pull();
        await until(() => $('syncDialog').open);
        ok(Sync.holding, '選ぶ間は時間を止める');
        $('syncDialog').querySelector('[data-id=local]').click();
        await p;
        await until(() => JSON.parse(__srv.get().row.data).yen === 50);
        eq(state.yen, 50, 'この端末の記録で続ける');

        state.yen = 60; Sync.touch();
        other(888);
        const q = Sync.pull();
        await until(() => $('syncDialog').open);
        $('syncDialog').querySelector('[data-id=remote]').click();
        await q;
        eq(state.yen, 888, 'ほかの端末の記録で続ける');

        const s = __srv.get(); s.key = 'changed'; __srv.put(s);
        await Sync.push();
        eq(Sync.status, 'auth', '合言葉が変わったら知らせる');
        const s2 = __srv.get(); s2.key = 'secret'; s2.down = true; __srv.put(s2);
        await Sync.push();
        eq(Sync.status, 'error', 'つながらないとき');

        window.confirm = () => true;
        openSettings();
        document.querySelector('[data-act=syncoff]').click();
        ok(!Sync.enabled() && $('syncKey'), '同期をやめる');
        openApp('home');
    `);
});

test('売る: 持ち物の画面から素材を売れる', async () => {
    await open();
    await run(`
        give('g0c', 15); openApp('bag');
        document.querySelector('[data-act=bagtab][data-id=items]').click();
        document.querySelector('[data-act=item][data-id=g0c]').click();
        ok($('itemDialog').open, '開く');
        const y = state.yen;
        $('itemDialog').querySelector('[data-act=sell][data-n="10"]').click();
        eq(have('g0c'), 5, '10 売った'); eq(state.yen, y + sellPrice('g0c') * 10, '円');
        ok($('itemDialog').textContent.includes('今日の相場'), '相場を出す');
        $('itemDialog').querySelector('[data-act=sell][data-n="5"]').click();
        eq(have('g0c'), 0, '全部売った'); ok(!$('itemDialog').open, '無くなったら閉じる');
    `);
});

test('戦い: 敵の個性と主の怒りが動く', async () => {
    await open();
    await run(`
        ${STRONG}
        const fresh = (trait) => { startQuest({ kind: 'gate', g: 0, f: 1 }); const e = battle.enemy; e.trait = trait; e.hp = e.maxHp = 1e9; battle.buffs = {}; return e; };
        let e = fresh('harden'); e.ct = e.ctMax - 1; const hp0 = battle.php; act('attack');
        ok(e.up.harden && battle.php === hp0, '硬化は大技のかわりに守りを固める');
        e = fresh('regen'); e.hp = e.maxHp / 2; const h0 = e.hp; battle.enemy.atk = 0; act('attack');
        ok(e.hp > h0 - 1e6 && battle.log.some(l => l.text.includes('再生')), '再生');
        e = fresh('burn'); e.atk = 1; e.ct = e.ctMax - 1; act('attack');
        ok(battle.pdown.burn, 'やけどになる'); full = true; renderAll();
        ok(document.querySelector('.me .buff.down'), 'やけどの札'); ok(document.querySelector('.enemy .tag.trait'), '個性の札');
        battle.php = battle.pmax; ok(act('potion'), '満タンでも治すために回復薬を使える'); ok(!battle.pdown.burn, '回復薬で治る');
        e = fresh('glare'); e.atk = 1; e.ct = e.ctMax - 1; act('attack');
        ok(battle.pdown.curse && atkNow() < battle.st.atk, '呪いで攻撃が下がる');
        e = fresh('bind'); e.atk = 1; battle.charge = 50; e.ct = e.ctMax - 1; act('attack');
        ok(battle.charge < 50 + 22, '締め付けで奥義ゲージが減る');
        e = fresh(null); e.boss = true; e.atk = 1; e.hp = e.maxHp * RAGE_AT + 1; act('attack');
        ok(e.up.rage && battle.log.some(l => l.text.includes('怒った')), '主は体力半分で怒る');
    `);
});

test('落とし物: 主はまれな武器を、深淵のあとのレイドは最強の武器を落とす', async () => {
    await open();
    await run(`
        ${STRONG}
        const keep = DROP.bossSR; DROP.bossSR = 1;
        state.cleared[0] = FLOORS - 1; startQuest({ kind: 'gate', g: 0, f: FLOORS });
        ${winOnce}
        const sr = WEAPONS.find(w => w.how === 'sr' && w.gate === 0);
        ok(battle.over === 'win' && battle.weapons.includes(sr.id), '主がまれな武器を落とす');
        DROP.bossSR = keep; closeBattle();
        ok(!document.querySelector('[data-act=craft]'), '鍛冶はない');
    `);
});

test('特別な場所: 属性の修行場は、ゲートを越えると開き、その属性の敵と番人が出る', async () => {
    await open();
    await run(`
        ${STRONG}
        openApp('map'); ok(!document.querySelector('[data-act=gate][data-id=train]'), 'はじめは無い');
        ok(!startQuest({ kind: 'train', el: 'fire', lv: 1 }), 'まだ入れない');
        state.cleared[0] = state.cleared[1] = FLOORS; renderAll();
        document.querySelector('[data-act=gate][data-id=train]').click();
        document.querySelector('[data-act=trainel][data-id=light]').click();
        ok(document.querySelector('.sheet').textContent.includes('光の修行場'), '属性を選べる');
        ok(document.querySelector('[data-act=train][data-lv="2"]').disabled, '二段はまだ');
        document.querySelector('.go[data-act=train]').click();
        ok(battle && battle.q.kind === 'train' && battle.enemy.el === 'light', '光の敵が出る');
        const keep = { ...TRAIN_DROP }; TRAIN_DROP.armor = 1; TRAIN_DROP.weapon = 1;
        ${winOnce}
        ok(battle.over === 'win' && battle.log.some(l => l.text.includes('光の番人')), '最後に番人');
        ok(battle.gear.some(g => g.kind === 'armor' && g.id === 'a5'), '光の防具が出やすい');
        ok(!battle.weapons.includes('t_light'), '初段ではここだけの武器は出ない');
        eq(state.train.light, 1, '越えた段を覚える');
        state.cleared.fill(FLOORS); closeBattle();
        startQuest({ kind: 'train', el: 'fire', lv: 3 }); battle.php = battle.pmax = 1e12; battle.st.atk = 1e9;
        { ${winOnce} }
        ok(battle.weapons.includes('t_fire'), '三段からここだけの武器 ' + JSON.stringify([battle.q, battle.over, battle.weapons]));
        Object.assign(TRAIN_DROP, keep); full = true; renderAll();
        ok(document.querySelector('[data-act=nextfloor]'), '次の段へ'); closeBattle();
        const saved = JSON.parse(JSON.stringify(state)); const m = mergeState(saved); eq(m.train.fire, 3, '保存される');
    `);
});

test('深層: 節目の階を初めて越えるとごほうびが出る', async () => {
    await open();
    await run(`
        ${STRONG}
        state.cleared = GATES.map(() => FLOORS); openApp('map');
        openGate = 'deep'; renderAll();
        ok(document.querySelector('.sheet .reward-next').textContent.includes(DEEP_EVERY + ' 階のごほうび'), '次の節目のごほうび');
        state.deepMax = DEEP_EVERY - 1;
        const wh0 = have('whet');
        startQuest({ kind: 'deep', n: DEEP_EVERY }); battle.php = battle.pmax = 1e15; battle.st.atk = 1e12;
        { ${winOnce} }
        ok(battle.reward && have('whet') > wh0 && battle.gear.some(g => g.kind === 'charm'), '節目のごほうび');
        eq(state.deepMax, DEEP_EVERY, '最高の階を覚える'); closeBattle();
        startQuest({ kind: 'deep', n: DEEP_EVERY }); battle.php = battle.pmax = 1e15; battle.st.atk = 1e12;
        { ${winOnce} }
        ok(!battle.reward, 'ごほうびは初めての 1 回だけ'); closeBattle();
        const m = mergeState(JSON.parse(JSON.stringify({ ...state, towerMax: 30, sel: { kind: 'tower', n: 3 } })));
        ok(!('towerMax' in m) && m.sel?.kind !== 'tower', '古い保存の塔は読み飛ばす');
    `);
});

test('特別な場所: 宝物庫は鍵を使うと敵なしですぐ開き、選んだゲートの素材が出る', async () => {
    await open();
    await run(`
        ${STRONG}
        state.cleared[0] = state.cleared[2] = FLOORS; state.cleared[1] = 2; openApp('map');
        document.querySelector('[data-act=gate][data-id=vault]').click();
        ok(document.querySelector('.go[data-act=vault]').disabled, '鍵がないと開けない');
        ok(!openVault(0), '鍵がないと開かない');
        give('vkey', 3); renderAll();
        ok(!document.querySelector('[data-act=vaultg][data-id="1"]'), '越えていないゲートは選べない');
        ok(!openVault(1), '越えていないゲートは開かない'); eq(have('vkey'), 3, '開かないと鍵は減らない');
        document.querySelector('[data-act=vaultg][data-id="0"]').click();
        const y0 = state.yen, m0 = have(matId(0, 0)), s0 = have(stoneFor(vaultD(maxD())));
        document.querySelector('.go[data-act=vault]').click();
        ok(!battle, '戦いは始まらない'); eq(have('vkey'), 2, '鍵を 1 本使う');
        ok(state.yen > y0, '円が増える'); ok(have(matId(0, 0)) - m0 >= 6, '選んだゲートの素材');
        ok(have(stoneFor(vaultD(maxD()))) - s0 >= 12, '魔石が多い');
        ok(document.querySelector('.vault-got'), '中身が出る');
        document.querySelector('.go[data-act=vault]').click(); eq(have('vkey'), 1, '続けて開けられる');
        eq(state.stats.vaults, 2, '開けた回数を数える'); eq(goalValue(GOAL_BY_ID.vault1), 2, '宝物庫の依頼が進む');
        eq(mergeState(JSON.parse(JSON.stringify(state))).stats.vaults, 2, '開けた回数は残る');
        state.arena = 2; ok(goalReady(GOAL_BY_ID.arena2) && !goalReady(GOAL_BY_ID.arena3), '闘技場の依頼');
        GOALS.forEach((g) => { ok(CHAT[g.who].thanks[g.type] && GOAL_SAY[g.type] && GOAL_REPORT[g.type], g.type + ' の文がある'); });
        state.cleared = GATES.map(() => 0); state.goals = {}; state.deepMax = 0; state.arena = 0;
        new Set(GOALS.map((g) => g.who)).forEach((who) => { const g = nextGoalFor(who); ok(!g || goalOpen(g), who + ' が開いていない場所の依頼を頼む'); });
        ok(nextGoalFor('kuga') === null || nextGoalFor('kuga').type !== 'deep', '深層は開く前に頼まない');
        const keep = { ...KEY_DROP }; KEY_DROP.quest = 1;
        startQuest({ kind: 'gate', g: 0, f: 1 });
        ${winOnce}
        ok(battle.got.vkey === 1, 'ふつうのクエストで鍵が出る'); Object.assign(KEY_DROP, keep); closeBattle();
        eq(mergeState(JSON.parse(JSON.stringify(state))).inv.vkey, have('vkey'), '鍵は持ち物に残る');
    `);
});

test('特別な場所: 闘技場は名前つきの選手と続けて戦い、初めての優勝でごほうび', async () => {
    await open();
    await run(`
        ${STRONG}
        ok(!startQuest({ kind: 'arena', k: 1 }), 'まだ出られない');
        for (let i = 0; i < 3; i++) state.cleared[i] = FLOORS; openApp('map');
        document.querySelector('[data-act=gate][data-id=arena]').click();
        ok(document.querySelector('.fighters').textContent.includes('新人王ミケ'), '選手が見える');
        ok(document.querySelector('[data-act=arenak][data-id="2"]').disabled, '二部はまだ');
        document.querySelector('.go[data-act=arena]').click();
        eq(battle.waves, 4, '4 体と戦う'); eq(battle.enemy.name, '跳ねるポヨ', '一人目'); eq(battle.enemy.trait, 'regen', '選手ごとの個性');
        battle.php = battle.pmax = 1e12; battle.st.atk = 1e9;
        battle.enemy.hp = 1; act('attack'); const hpAfter = battle.php;
        eq(battle.enemy.name, 'はぐれ狼のジン', '休まず二人目'); eq(battle.php, hpAfter, '体力は戻らない');
        ${winOnce}
        ok(battle.over === 'win' && battle.reward && battle.gear.length, '初めての優勝でごほうび'); eq(state.arena, 1, '優勝を覚える');
        full = true; renderAll(); ok(document.querySelector('.result').textContent.includes('新人戦優勝'), '結果に出る'); closeBattle();
        startQuest({ kind: 'arena', k: 1 }); battle.php = battle.pmax = 1e12; battle.st.atk = 1e9;
        { ${winOnce} }
        ok(!battle.reward, 'ごほうびは初めての 1 回だけ'); closeBattle();
        eq(mergeState(JSON.parse(JSON.stringify(state))).arena, 1, '保存される');
    `);
});

test('賞金首: 手配書が届き、痕跡で階が分かり、倒すと懸賞金と次までの待ち', async () => {
    await open();
    await run(`
        ${STRONG}
        for (let i = 0; i < BOUNTY_OPEN - 1; i++) state.cleared[i] = FLOORS;
        ok(!maybeBounty(), 'まだ届かない');
        state.cleared[BOUNTY_OPEN - 1] = FLOORS;
        const bt = maybeBounty(); drainEvents();
        ok(bt && state.cleared[bt.g] >= FLOORS && bt.f >= 1 && bt.f < FLOORS && !bt.known, '越えたゲートの 1 から 4 階に出る');
        openApp('news');
        ok(document.querySelector('.news.wanted h3').textContent.includes(BOUNTIES[bt.id].name), '速報に手配書');
        eq(appBadge('news'), 1, 'バッジ');
        document.querySelector('[data-act=bountygo]').click();
        eq(app, 'map', 'マップで探す'); eq(openGate, bt.g, 'そのゲートを開く');
        ok(document.querySelectorAll('.sheet .floor.hunt').length === 2, '手配の 2 つの階に印');
        const other = bountyRange(bt).find((f) => f !== bt.f);
        startQuest({ kind: 'gate', g: bt.g, f: other }); battle.php = battle.pmax = 1e15; battle.st.atk = 1e12;
        ok(!battle.info.bounty, 'ほかの階にはいない');
        { ${winOnce} }
        ok(state.bounty.known, '痕跡で階が分かる'); closeBattle();
        renderAll(); eq(document.querySelectorAll('.sheet .floor.hunt').length, 1, '印は 1 つ');
        startQuest({ kind: 'gate', g: bt.g, f: bt.f }); battle.php = battle.pmax = 1e15; battle.st.atk = 1e12;
        let seen = false;
        for (let i = 0; i < 20 && !battle.over; i++) { if (battle.enemy.bounty) seen = true; battle.enemy.hp = 1; act('attack'); }
        ok(seen, '最後に賞金首が出る');
        ok(battle.over === 'win' && battle.reward && battle.gear.some((g) => g.kind === 'charm'), '懸賞金とお守り');
        ok(!state.bounty && state.bountyNext > Date.now() + 7000e3, '次までは 2 時間');
        eq(state.stats.bounties, 1, '記録'); closeBattle();
        ok(!maybeBounty(), 'すぐには来ない');
        state.bountyNext = Date.now() - 1; ok(maybeBounty() && state.bounty.id !== bt.id, 'まだ倒していないものから届く');
        const m = mergeState(JSON.parse(JSON.stringify(state)));
        eq(m.bounty.id, state.bounty.id, '手配書は保存される'); eq(m.stats.bounties, 1, '記録も保存');
    `);
});

test('周回: ゲートの熟練と場数で、属性ごとの力と攻撃・体力が伸びる', async () => {
    await open();
    await run(`
        ${STRONG}
        const g = GATES.findIndex((x) => x.el === 'fire');
        const a0 = calcStats().atk, c0 = calcStats().crit;
        state.runs[g] = MASTERY_RUNS[1] - 1; state.cleared[g] = FLOORS;
        startQuest({ kind: 'gate', g, f: 1 }); battle.php = battle.pmax = 1e15; battle.st.atk = 1e12;
        { ${winOnce} }
        closeBattle();
        eq(masteryStar(g), 2, '周回で段が上がる');
        ok(calcStats().atk > a0, '火のゲートは攻撃が伸びる'); eq(calcStats().crit, c0, 'ほかは変わらない');
        const a1 = calcStats().atk;
        state.stats.stages = CAREER_RUNS[0]; ok(calcStats().atk > a1 && careerStar() === 1, '場数で伸びる');
        openApp('status'); ok(document.querySelector('.card.runs').textContent.includes('場数'), 'ステータスに出る');
        openApp('map'); openGate = g; renderAll(); ok(document.querySelector('.sheet .mastery').textContent.includes('熟練'), 'ゲートに熟練');
        eq(mergeState(JSON.parse(JSON.stringify(state))).runs[g], MASTERY_RUNS[1], '保存される');
    `);
});

test('装備: 防具とお守りを拾い、付けて、効く', async () => {
    await open();
    await run(`
        ${STRONG}
        const keep = { ...GEAR_DROP }; GEAR_DROP.armor = 1; GEAR_DROP.charm = 0;
        startQuest({ kind: 'gate', g: 0, f: 1 });
        ${winOnce}
        ok(battle.gear.some(g => g.kind === 'armor' && g.id === 'a0'), '防具を落とす');
        eq(state.armor, 'a0', '初めての防具は自動で付く'); closeBattle();
        Object.assign(GEAR_DROP, keep);
        const def0 = calcStats().def;
        give('ms1', 50); state.yen = 1e9; ok(feedArmor('a0', 'ms1', 10) > 0, '魔石で強化'); ok(calcStats().def > def0, '守りが上がる');
        const r = gainGear('armor', 'a0', 1); ok(r.conv && r.n > 0, '同じ防具は魔石に変わる');
        const hit = (armor) => { equipGear('armor', armor); startQuest({ kind: 'gate', g: 0, f: 1 }); const e = battle.enemy; e.trait = null; e.hp = e.maxHp = 1e9; e.atk = 1000; e.ct = 0; battle.php = battle.pmax = 1e7; act('attack'); const d = 1e7 - battle.php; closeBattle(); return d; };
        ok(hit(null) > hit('a0'), '防具で受けるダメージが減る');
        gainGear('charm', 'ward', 1); eq(state.charm, 'ward', '初めてのお守りは自動で付く');
        for (let i = 0; i < 4; i++) gainGear('charm', 'ward', 1); eq(charmLv('ward'), CHARM_MAX, '重ねて上がる');
        const c = gainGear('charm', 'ward', 1); ok(c.conv, '最大のあとは砥石に');
        startQuest({ kind: 'gate', g: 0, f: 1 }); const e = battle.enemy; e.trait = 'poison'; e.hp = e.maxHp = 1e9; e.atk = 1;
        const keepR = Math.random; Math.random = () => 0; act('attack'); Math.random = keepR;
        ok(!battle.pdown.poison && battle.log.some(l => l.text.includes('お守り')), '毒よけで毒を防ぐ'); closeBattle();
        bagTab = 'grid'; openApp('bag'); document.querySelector('[data-act=gear][data-id=charm]').click();
        ok($('gearDialog').open && $('gearDialog').textContent.includes('毒よけ'), 'お守りの画面');
        document.querySelector('#gearDialog [data-act=gearoff]').click(); eq(state.charm, null, '外せる'); $('gearDialog').close();
        document.querySelector('[data-act=gear][data-id=armor]').click();
        ok(document.querySelector('#gearDialog [data-act=afeed]'), '防具の強化ボタン'); $('gearDialog').close();
    `);
});

test('世界: 回復薬の支給と薬局、救護班の治療費、買取の相場', async () => {
    await open();
    await run(`
        ${STRONG}
        state.hrank = 2;
        startQuest({ kind: 'gate', g: 0, f: 1 });
        eq(battle.potions, potionSupply(2), 'ランクに応じて支給');
        battle.enemy.hp = battle.enemy.maxHp = 1e9;
        battle.potions = 0; state.meds = 0; battle.php = 1;
        ok(!act('potion'), '支給を使い切って買った分も無いと使えない');
        state.yen = MED_PRICE * 5; openApp('shop');
        document.querySelector('[data-act=buymed][data-n="5"]').click();
        eq(state.meds, 5, '薬局で買える'); eq(state.yen, 0, '円が減る');
        for (let i = 0; i < MED_CARRY; i++) { battle.php = 1; ok(act('potion'), '買った分を使う'); }
        battle.php = 1; ok(!act('potion'), '持ち込める数まで'); eq(state.meds, 5 - MED_CARRY, '残りは取っておける');
        const loseNow = () => { startQuest({ kind: 'gate', g: 0, f: 1 }); battle.php = 1; battle.buffs = {}; battle.enemy.hp = battle.enemy.maxHp = 1e9; battle.enemy.trait = null; battle.enemy.ct = battle.enemy.ctMax - 1; act('attack'); eq(battle.over, 'lose', '負ける'); closeBattle(); };
        closeBattle();
        state.yen = 1e6; loseNow();
        eq(state.yen, 1e6 - RESCUE_FEE, '一律の治療費'); eq(state.debt, 0, 'ツケはない');
        ok(injuryNow() > 0, 'けがをする');
        const full = calcStats().hp; startQuest({ kind: 'gate', g: 0, f: 1 }); ok(battle.pmax < full, 'けがで体力が下がる'); retreat(); closeBattle();
        state.hurtAt = Date.now() - INJURY_TIME * 1000; eq(injuryNow(), 0, '時間で治る');
        state.yen = 1000; loseNow();
        eq(state.yen, 0, '持っている分を払う'); eq(state.debt, RESCUE_FEE - 1000, '足りない分はツケ');
        startQuest({ kind: 'gate', g: 0, f: 1 }); while (!battle.over) { battle.enemy.hp = 1; act('attack'); }
        ok(state.debt < RESCUE_FEE - 1000, '稼いだ円からツケを返す'); closeBattle();
        state.debt = 0; state.insured = true; state.yen = 1e6; loseNow();
        eq(state.yen, 1e6, '保険で治療費はかからない');
        startQuest({ kind: 'gate', g: 0, f: 1 }); const y2 = state.yen; while (!battle.over) { battle.enemy.hp = 1; act('attack'); }
        eq(state.yen - y2, battle.yen - Math.round(battle.yen * INSURE_RATE), '保険料を払う'); closeBattle();
        state.insured = false; state.hurtAt = 0; state.board['5,6'] = true; state.board['5,5'] = true; state.board['4,6'] = true; loseNow();
        eq(state.hurtAt, 0, '受け身でけがをしない');
        const rates = ITEMS.map((it) => marketRate(it.id));
        ok(rates.every((r) => r >= 0.7 && r <= 1.4), '相場は 70% から 140%');
        ok(new Set(rates).size > 3, '素材ごとに違う');
        eq(marketRate('g0c'), marketRate('g0c'), '同じ日は同じ');
    `);
});

test('ダイアログ: 開いた直後の背景のタップでは閉じない', async () => {
    await open();
    await run(`
        window.__mfDialogGuardMs = 400;
        give('g0c', 1); openItem('g0c');
        const d = $('itemDialog');
        d.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
        ok(d.open, '直後は閉じない');
        await sleep(450);
        d.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
        ok(!d.open, '待てば閉じる');
    `);
});

test('保存: 開き直しても続きから、主が壊れたら予備から戻る', async () => {
    await open();
    await run(`give('g0c', 7); state.yen = 123; const w = newWeapon(state, 'pipe'); w.lv = 9; state.lv = 5; takeNode('3,2'); state.hero = 'h4'; state.name = '保存の名'; spawnRaid('fire'); saveGame(); await sleep(200);`);
    await open({ fresh: false });
    await run(`eq(have('g0c'), 7, '素材'); eq(state.yen, 123, '円'); ok(state.weapons.some(w => w.lv === 9), '武器'); ok(state.board['3,2'], '盤'); eq(state.hero, 'h4', '主人公'); eq(state.name, '保存の名', '名前'); eq(state.raids.length, 1, 'レイド');`);
    await run(`localStorage.setItem('mofumofarm_save', '{壊れた'); resetting = true;`);
    await open({ fresh: false });
    await run(`
        eq(have('g0c'), 7, '副から戻る');
        ok(localStorage.getItem('mofumofarm_save_corrupted'), '壊れた分を残す');
        ok(SaveStore.isValid(localStorage.getItem('mofumofarm_save')), '主に書き戻す');
    `);
});

test('保存: セーブコードで書き出して読み込める', async () => {
    await open();
    await run(`
        give('whet', 3); state.yen = 77;
        const code = SaveStore.toCode(serialize());
        ok(code.startsWith('MFMF1:'), '接頭辞');
        state = makeDefault();
        window.confirm = () => true;
        importRaw(code);
        eq(have('whet'), 3, '品'); eq(state.yen, 77, '円');
        importRaw('でたらめ'); eq(state.yen, 77, '読めないものでは変わらない');
    `);
});

test('保存: 最初からやり直すと予備まで消える', async () => {
    await open();
    await run(`give('g0c', 5); saveGame(); await sleep(200); await resetGame();`);
    await open({ fresh: false });
    await run(`eq(have('g0c'), 0, '消えた'); eq(state.lv, 1, '最初から');`);
});

test('明るさ: 選ぶと当たり、開き直しても同じ', async () => {
    await open();
    await run(`openSettings(); $('view').querySelector('[data-act=theme][data-id=dark]').click(); eq(document.documentElement.dataset.theme, 'dark', 'ダーク');`);
    await open({ fresh: false });
    await run(`eq(document.documentElement.dataset.theme, 'dark', '開き直しても');`);
});

const FILL = `
    state.lv = 48; state.exp = 100; state.yen = 123456789; ['2,3', '1,3', '3,2', '3,4', '4,3', '2,2'].forEach(takeNode); state.equip = ['slash', 'focus'];
    for (let g = 0; g < 4; g++) state.cleared[g] = FLOORS; state.cleared[4] = 2;
    ['g0c','g0u','g0r','g1c','g2b','ms1','ms2','ms3','whet','awk','frag_fire','core_water'].forEach((id, i) => give(id, 3 + i * 37));
    ['pipe','g0_d','g1_d','g2_b','g3_c','r_fire','f_light'].forEach(id => { if (WEAPON_BY_ID[id]) newWeapon(state, id); });
    WEAPONS.slice(0, 12).forEach(w => newWeapon(state, w.id));
    state.weapons[1].lv = 33; state.weapons[1].star = 2; state.weapons[1].lock = true;
    grid().subs = state.weapons.slice(1, 6).map(w => w.uid);
    spawnRaid('fire'); spawnRaid('dark'); state.raids[0].hp = state.raids[0].maxHp * 0.4;
    state.goals.power500 = true; Object.keys(STORY).forEach(k => { state.story[k] = true; });
    state.bountyNext = Date.now() + 9e9; shownPower = null; events.length = 0;
    renderAll();`;
for (const [w, h] of [[320, 640], [360, 640], [390, 844], [844, 390], [1366, 768]]) {
    test(`見た目: 幅 ${w}×${h} で横にはみ出さず、タブを替えても枠が動かない`, async () => {
        await open({ width: w, height: h });
        await run(`
            ${FILL}
                        const barBase = JSON.stringify(rect(document.querySelector('.homebar')));
            for (const t of ${JSON.stringify(TABS)}) {
                openApp(t); if (t === 'map') { openGate = 3; renderView(); }
                noOverflow(t);
                eq(JSON.stringify(rect(document.querySelector('.homebar'))), barBase, t + ' のホームの棒');
                const v = $('view'); ok(v.scrollWidth <= v.clientWidth + 1, t + ': 中身が横にはみ出す');
            }
            openApp('bag'); bagTab = 'items'; renderView(); noOverflow('素材'); bagTab = 'weapons'; renderView(); noOverflow('武器'); openGate = 'deep'; openApp('map'); noOverflow('深層'); openApp('msg'); msgThread = 'hayase'; renderView(); noOverflow('会話'); state.offers = []; makeOffer(); msgThread = 'offer'; renderView(); noOverflow('指名');
            const top = document.querySelector('.sbar'); ok(top.scrollWidth <= top.clientWidth + 1, '上の帯がはみ出す');
            startFrom({ kind: 'gate', g: 3, f: 5 }); renderAll(); noOverflow('戦い');
            const wk = $('work'); ok(wk.scrollWidth <= wk.clientWidth + 1, '戦いの画面がはみ出す');
            full = false; renderAll(); noOverflow('小さい戦い');
            openWeapon(state.weapons[1].uid); noOverflow('武器の画面'); $('weaponDialog').close();
            openItem('g0c'); noOverflow('素材の画面'); $('itemDialog').close();
           
        `);
    });
}

test('見た目: 幅 320 で被ダメージの数字が体力の数字に重ならず、結果のボタンが 1 行', async () => {
    await open({ width: 320, height: 640 });
    await run(`
        ${STRONG}
        startFrom({ kind: 'gate', g: 0, f: 1 }); battle.lastHurt = { dmg: 123456, special: true }; renderAll();
        const p = rect(document.querySelector('.pop.hurt')), h = rect(document.querySelector('.hp-row b'));
        ok(p.bottom <= h.top + 2 || p.right <= h.left || p.left >= h.right, '被ダメージと体力が重なる ' + JSON.stringify([p, h].map((r) => [r.left, r.top, r.right, r.bottom].map(Math.round))));
        ${winOnce.replace(/`/g, '\`')} renderAll();
        const bs = [...document.querySelectorAll('.bt-foot .acts .btn')];
        ok(bs.length >= 2 && bs.every((b) => rect(b).height < 70), '結果のボタンが折り返す');
        const e = new KeyboardEvent('keydown', { code: 'Enter', cancelable: true, bubbles: true });
        window.dispatchEvent(e); ok(!e.defaultPrevented, '戦いが終わるとキーで結果のボタンを押せる');
    `);
});
test('文字: 絵文字と括弧の補足がない', async () => {
    await open();
    await run(`
        ${FILL}
        const files = ['index.html', 'js/data.js', 'js/icons.js', 'js/game.js', 'js/ui.js'];
        const texts = [document.body.innerText, ...await Promise.all(files.map(async f => (await fetch(f)).text()))];
        const emoji = [...new Set(texts.join('').match(/\\p{Extended_Pictographic}/gu) || [])];
        ok(!emoji.length, '絵文字: ' + emoji.join(''));
        const strs = (s) => (s.match(/'[^'\\n]*'|\`[^\`]*\`/g) || []).join('').replace(/\\$\\{[^}]*\\}/g, '');
        const screen = [];
        for (const t of ${JSON.stringify(TABS)}) { openApp(t); screen.push(document.body.innerText); }
        startFrom({ kind: 'gate', g: 0, f: 1 }); renderAll(); screen.push(document.body.innerText);
        ${winOnce} renderAll(); screen.push(document.body.innerText);
        openWeapon(state.weapons[1].uid); screen.push($('weaponDialog').innerText); $('weaponDialog').close();
        showStory(Object.keys(STORY)); screen.push(Object.values(STORY).flat().map(l => l[1]).join(''));
        const bad = (strs(texts[2]) + screen.join('')).match(/.{0,8}[（(].{0,8}/g) || [];
        ok(!bad.length, '括弧: ' + bad.join(' / '));
    `);
});

// 環境変数 SHOTS にフォルダを入れると、いろいろな状態の画面を撮る（目で確かめる用）
if (process.env.SHOTS) {
    const { writeFile, mkdir } = await import('node:fs/promises');
    await mkdir(process.env.SHOTS, { recursive: true });
    const shot = async (name) => { const r = await send('Page.captureScreenshot', { format: 'png' }); await writeFile(join(process.env.SHOTS, name + '.png'), Buffer.from(r.result.data, 'base64')); };
    // 新しく始めた人の流れを順に撮る
    test('撮影 始めの流れ', async () => {
        await open({ keepStory: true, keepHero: true });
        let k = 0;
        const step = async (name) => { await sleep(250); await shot(`start-${String(++k).padStart(2, '0')}-${name}`); };
        await step('story');
        for (let i = 0; i < 12; i++) { const more = await run(`const b = document.querySelector('#storyDialog[open] [data-act=storynext]'); if (b) b.click(); return !!document.querySelector('#storyDialog[open]');`); if (!more) break; if (i === 2) await step('story3'); }
        await sleep(400); await step('hero');
        await run(`$('heroName').value = 'テスト'; document.querySelector('[data-act=herook]').click();`);
        await step('reg');
        for (let i = 0; i < 12; i++) { const more = await run(`const b = document.querySelector('#storyDialog[open] [data-act=storynext]'); if (b) b.click(); return !!document.querySelector('#storyDialog[open]');`); if (!more) break; }
        await sleep(1500); await step('home');
        await run(`openApp('map');`);
        await step('map-hint'); await run(`document.querySelector('.go')?.click(); await sleep(300); if ($('storyDialog').open) $('storyDialog').close(); act('attack'); act('attack'); drainEvents(); renderAll();`); await step('battle');
        await run(`for (let i = 0; i < 200 && battle && !battle.over; i++) { act('attack'); drainEvents(); } renderAll();`); await step('result');
        await run(`closeBattle?.(); openApp('home');`); await sleep(3000); await step('home2');
        await run(`openApp('msg');`); await step('msg');
        await run(`openApp('news');`); await step('news');
    });
    test('撮影 賞金首', async () => {
        await open();
        await run(FILL + `for (let i = 0; i < 6; i++) state.cleared[i] = FLOORS; state.runs[3] = 42; state.stats.stages = 420; state.bountyNext = 0; maybeBounty(); state.bounty.g = 3; state.bounty.f = 2; drainEvents(); openApp('news');`);
        await sleep(200); await shot('bounty-news');
        await run(`openApp('map'); openGate = 3; renderAll();`); await sleep(200); await shot('bounty-map');
        await run(`openApp('status');`); await sleep(200); await shot('bounty-status');
        await run(`state.bounty.known = true; startFrom({ kind: 'gate', g: 3, f: 2 }); battle.php = battle.pmax = 1e15; battle.st.atk = 1e12; for (let i = 0; i < 20 && !battle.over; i++) { battle.enemy.hp = 1; act('attack'); } full = true; renderAll();`); await sleep(300); await shot('bounty-result');
        await run(`closeBattle(); full = false; openApp('news');`); await sleep(200); await shot('bounty-wait');
    });
    test('撮影', async () => {
        for (const [w, h, tag] of [[390, 844, 'phone'], [320, 640, 'small'], [1366, 768, 'pc'], [844, 390, 'land']]) {
            for (const theme of ['light', 'dark']) {
                if (theme === 'dark' && tag !== 'phone') continue;
                await open({ width: w, height: h });
                await run(FILL + `state.settings.theme = '${theme}'; applyTheme(); openGate = 3; renderAll();`);
                for (const t of TABS) {
                    if (tag !== 'phone' && !['home', 'map', 'status'].includes(t)) continue;
                    if (t === 'board') await run(`boardSel = '1,3';`);
                    await run(`openApp('${t}'); if ('${t}' === 'map') { openGate = 3; renderAll(); }`); await sleep(150); await shot(`${tag}-${theme}-${t}`);
                    if (t === 'map' && tag === 'phone') { await run(`openGate = 'train'; trainEl = 'water'; renderAll();`); await sleep(150); await shot(`${tag}-${theme}-train`); await run(`give('vkey', 3); openGate = 'vault'; renderAll(); document.querySelector('.go[data-act=vault]')?.click(); renderAll();`); await sleep(150); await shot(`${tag}-${theme}-vault`); await run(`openGate = 'arena'; renderAll();`); await sleep(150); await shot(`${tag}-${theme}-arena`); }
                }
                if (tag === 'phone') { await run(`gainGear('armor', 'a3', 1); gainGear('armor', 'a0', 1); gainGear('charm', 'luck', 1); gainGear('charm', 'ward', 1); bagTab = 'grid'; openApp('bag'); openGear('armor');`); await sleep(150); await shot(`${tag}-${theme}-gear-armor`); await run(`openGear('charm');`); await sleep(150); await shot(`${tag}-${theme}-gear-charm`); await run(`$('gearDialog').close();`); }
                if (tag === 'phone' || tag === 'small') for (const b of ['grid', 'weapons', 'items']) { await run(`bagTab = '${b}'; openApp('bag');`); await sleep(150); await shot(`${tag}-${theme}-bag-${b}`); }
                await run(`bagTab = 'grid'; startFrom({ kind: 'gate', g: 3, f: 5 }); for (let i = 0; i < 3; i++) act('attack'); battle.charge = 100; renderAll();`); await sleep(120); await shot(`${tag}-${theme}-battle`);
                if (tag !== 'phone') continue;
                await run(`full = false; openApp('map');`); await sleep(150); await shot(`${tag}-${theme}-mini`);
                await run(`startFrom({ kind: 'gate', g: 0, f: 1 }); ${winOnce.replace(/`/g, '\\`')} renderAll(); toast('鉄の棒を手に入れた<br>ランク 49 になった', 'rare');`); await sleep(300); await shot(`${tag}-${theme}-result`);
                await run(`openWeapon(state.weapons[1].uid);`); await sleep(150); await shot(`${tag}-${theme}-weapon`);
                await run(`$('weaponDialog').close(); showStory(['start']); storyNext();`); await sleep(400); await shot(`${tag}-${theme}-story`);
                await run(`$('storyDialog').close(); openApp('settings');`); await sleep(150); await shot(`${tag}-${theme}-settings`);
                await run(`openApp('home'); startFrom({ kind: 'gate', g: 1, f: 2 }); battle.enemy.hp = 1; act('attack'); renderAll();`); await sleep(350); await shot(`${tag}-${theme}-kill`);
                await run(`state.hero = ''; state.name = ''; openHeroPicker(); $('heroName').value = 'ミナト'; $('heroName').dispatchEvent(new Event('input', { bubbles: true }));`); await sleep(300); await shot(`${tag}-${theme}-hero`);
                await run(`$('heroDialog').close(); state.hero = 'h1'; state.name = 'テスト';`);
                await run(`closeBattle(); full = false; state.hrank = 2; state.offers = []; makeOffer(); openApp('account');`); await sleep(150); await shot(`${tag}-${theme}-office`);
                await run(`openApp('msg'); msgThread = 'offer'; renderView();`); await sleep(150); await shot(`${tag}-${theme}-offer`);
                await run(`state.chat = {}; state.story.reg = true; const t0 = Date.now() - 1e6; chatTick(t0); chatReply('hayase', 0, t0 + 10); state.chat.hayase.next = 0; chatTick(t0 + 20); chatReport('hayase', t0 + 30); state.chat.hayase.next = 0; state.chat.hayase.talkAt = 0; chatTick(t0 + 40); chatReply('hayase', 1, t0 + 50); state.chat.hayase.next = 0; state.chat.hayase.talkAt = 0; chatTick(t0 + 60); state.chat.hayase.talkAt = 0; state.chat.hayase.talk = null; chatTick(t0 + 70); addFriend('hayase', 12, t0 + 80); msgThread = 'hayase'; renderView(); scrollChatEnd();`); await sleep(150); await shot(`${tag}-${theme}-thread`);
                await run(`state.story.out1 = true; chatTick(Date.now()); msgThread = 'kanamura'; renderView();`); await sleep(150); await shot(`${tag}-${theme}-thread2`);
                await run(`const k = state.chat.kanamura; k.talk = null; k.love = 1; renderView(); scrollChatEnd();`); await sleep(150); await shot(`${tag}-${theme}-thread-love`);
                await run(`breakUp('kanamura'); renderView(); scrollChatEnd();`); await sleep(150); await shot(`${tag}-${theme}-thread-ex`);
                await run(`state.story.in4 = true; state.story.out6 = true; const t2 = Date.now() - 1e7; chatTick(t2); for (let k = 1; k <= 3; k++) chatTick(t2 + k * (NAG_WAIT * 1000 + 1)); msgThread = 'amamiya'; renderView(); scrollChatEnd();`); await sleep(150); await shot(`${tag}-${theme}-thread-nag`);
                await run(`const a = state.chat.amamiya; chatReply('amamiya', 0); a.love = 1; breakUp('amamiya'); renderView(); scrollChatEnd();`); await sleep(150); await shot(`${tag}-${theme}-thread-plead`);
                await run(`const y = state.chat.ayase; chatReply('ayase', 0); y.talk = 0; chatPush(y, { t: Date.now(), text: CHAT.ayase.talks[0][0] }); msgThread = 'ayase'; renderView(); scrollChatEnd();`); await sleep(150); await shot(`${tag}-${theme}-thread-long`);
                await run(`msgThread = null; renderView();`); await sleep(150); await shot(`${tag}-${theme}-threads`);
                await run(`startFrom({ kind: 'exam', r: 3 }); for (let i = 0; i < 2; i++) act('attack'); renderAll();`); await sleep(150); await shot(`${tag}-${theme}-exam`);
                await run(`battle.enemy.hp = 1; act('attack'); renderAll();`); await sleep(350); await shot(`${tag}-${theme}-pass`);
            }
        }
    });
}


// 環境変数 SIM を付けると、自動で遊ぶ人の進み方を測る（釣り合いを見る用）
if (process.env.SIM) {
    test('進み方', async () => {
        await open();
        return await run(`
            Object.keys(STORY).forEach(k => { state.story[k] = true; });
            const slotsNow = () => state.slots;
            const manage = () => {
                const ws = state.weapons.slice().sort((a, b) => wAtk(b) + wHp(b) / 4 - wAtk(a) - wHp(a) / 4);
                const g = grid(); g.main = ws[0].uid; g.subs = ws.slice(1, slotsNow()).map(w => w.uid);
                if (typeof buySlot === 'function') buySlot();
                for (const w of gridWeapons()) { for (const ms of MS_IDS) feedStones(w.uid, ms, 9999); uncapWeapon(w.uid); }
                for (;;) { const c = BOARD.filter(n => nodeCanTake(n.key)).sort((a, b) => a.cost - b.cost)[0]; if (!c || !takeNode(c.key)) break; }
            };
            const next = () => { let b = null; state.cleared.forEach((c, g) => { if (c < FLOORS) { const d = gateD(g, c + 1); if (!b || d < b.d) b = { kind: 'gate', g, f: c + 1, d }; } }); return b; };
            const farm = () => { let b = null; state.cleared.forEach((c, g) => { if (c > 0) { const d = gateD(g, c); if (!b || d > b.d) b = { kind: 'gate', g, f: c, d }; } }); return b; };
            let fails = 0, turns = 0, loses = 0; const out = [];
            const marks = [25, 50, 100, 200, 400, 800, 1600];
            for (let i = 1; i <= 1600; i++) {
                manage();
                const q = (fails >= 2 && farm()) || next();
                if (!q) break;
                startQuest(q);
                let guard = 0;
                while (battle && !battle.over && guard++ < 400) autoStep();
                turns += battle.turn;
                if (battle.over === 'win') { if (q === next() || fails < 2) fails = 0; else fails = Math.max(0, fails - 1); } else { fails++; loses++; }
                if (fails >= 2 && q !== next()) fails = battle.over === 'win' ? 1 : 2;
                closeBattle(); events.length = 0; pendingStory.length = 0;
                if (marks.includes(i)) out.push(i + '回 ' + Math.round(turns * AUTO_MS / 60000) + '分 踏破' + gatesCleared() + ' 最深' + maxD() + ' 段' + (state.lv || state.rank) + ' 戦力' + power() + ' 円' + state.yen + ' 負' + loses + (typeof hunterRank === 'function' ? ' ランク' + HUNTER_RANKS[hunterRank()] : ''));
            }
            return out.join(' | ');
        `);
    });
}

// ---------- 試算 ----------
// 名前を指定したときだけ動く。同じ装備の強さを目安の何倍かにして、オートで何度も戦わせ、勝った割合を出す
test('試算 周回の伸び', async () => {
    await open();
    const out = await run(`
        ${STRONG}
        const p0 = power();
        const rows = [];
        for (const [runs, stages] of [[10, 100], [30, 300], [100, 1000], [300, 3000], [1000, 30000]]) {
            state.runs = GATES.map(() => runs); state.stats.stages = stages;
            rows.push('各ゲート ' + runs + ' 周・場数 ' + stages + ': 戦力 x' + (power() / p0).toFixed(3));
        }
        return rows.join(' || ');
    `);
    console.log(out.split(' || ').join(String.fromCharCode(10)));
});

test('試算: 同じ深さのふつうの階と比べた強さ', async () => {
    await open();
    const out = await run(`
        ${STRONG}
        const orig = calcStats; let K = 1;
        calcStats = function () { const s = orig(); return { ...s, el: 'none', atk: s.atk * K, hp: s.hp * K }; };
        const base = power(orig());
        const rate = (q, pw, n) => {
            K = pw / base; let win = 0;
            for (let t = 0; t < n; t++) {
                state.cleared = GATES.map(() => FLOORS); state.arena = ARENA.length; state.deepMax = 999; state.hurtAt = 0; battle = null; state.bounty = q.bt ? { ...q.bt } : null;
                if (!startQuest(q)) return -1;
                let g = 0; while (battle && !battle.over && g++ < 3000) autoStep();
                if (battle && battle.over === 'win') win++;
            }
            return win / n;
        };
        // 勝つ割合が半分になる戦力を探す
        const need = (q, rec) => { let lo = rec * 0.01, hi = rec * 4; for (let i = 0; i < 12; i++) { const m = Math.sqrt(lo * hi); if (rate(q, m, 24) >= 0.5) hi = m; else lo = m; } return Math.sqrt(lo * hi); };
        const ref = (d) => { let best = null; for (let g = 0; g < GATES.length; g++) for (let f = 1; f < FLOORS; f++) if (!best || Math.abs(gateD(g, f) - d) < Math.abs(gateD(best.g, best.f) - d)) best = { kind: 'gate', g, f }; return best; };
        const list = [
            ['ゲート 3 の主', { kind: 'gate', g: 2, f: 5 }, gateD(2, 5), gateRec(2, 5)],
            ['ゲート 6 の主', { kind: 'gate', g: 5, f: 5 }, gateD(5, 5), gateRec(5, 5)],
            ['ゲート 10 の主', { kind: 'gate', g: 9, f: 5 }, gateD(9, 5), gateRec(9, 5)],
            ...[1, 3, 5].map((lv) => ['修行場 ' + TRAIN_LVS[lv - 1].name, { kind: 'train', el: 'fire', lv }, TRAIN_LVS[lv - 1].d, trainRec(TRAIN_LVS[lv - 1])]),
            ...ARENA.map((A, i) => ['闘技場 ' + A.name, { kind: 'arena', k: i + 1 }, A.d, arenaRec(A)]),
            ...[4, 7, 10].flatMap((g) => BOUNTIES.map((B, id) => [g, id])).map(([g, id]) => { const bt = { id, g: 0, f: 1, d: gateD(g, 5), known: true };
                return ['賞金首 ' + BOUNTIES[id].name + ' ゲート ' + (g + 1) + ' の主の深さ', { kind: 'gate', g: 0, f: 1, bt }, bt.d, bountyRec(bt)]; }),
        ];
        const rows = ['名前: 要る戦力 / 同じ深さのふつうの階 / 倍率 / 今の目安の倍率'];
        for (const [name, q, d, rec] of list) {
            const a = need(q, rec), r = ref(d), b = need(r, recPower(gateD(r.g, r.f)));
            rows.push(name + ': ' + Math.round(a) + ' / ' + Math.round(b) + ' / ' + (a / b).toFixed(2) + ' / ' + (rec / recPower(d)).toFixed(2));
        }
        calcStats = orig; battle = null;
        return rows.join(' || ');
    `);
    console.log(out.split(' || ').join(String.fromCharCode(10)));
});

// ---------- 実行 ----------
let pass = 0, fail = 0;
const selected = tests.filter(t => (!filters.length && !t.name.startsWith('試算')) || filters.some(f => t.name.includes(f)));
for (const t of selected) {
    pageErrors.length = 0;
    const t0 = Date.now();
    try {
        const note = await t.fn();
        if (pageErrors.length) throw new Error('ページでエラー: ' + pageErrors.join(' / '));
        pass++;
        console.log(`  ok  ${t.name}${note ? `（${note}）` : ''}  ${Date.now() - t0}ms`);
    } catch (e) {
        fail++;
        console.log(`  NG  ${t.name}\n      ${e.message}`);
    }
}
console.log(`\n${pass} 件成功、${fail} 件失敗（${selected.length} 件中）`);
ws.close(); chrome.kill(); server.close();
await sleep(300);
await rm(profile, { recursive: true, force: true }).catch(() => { });
process.exit(fail ? 1 : 0);
