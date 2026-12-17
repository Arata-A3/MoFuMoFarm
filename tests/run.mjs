// MoFuMoFarm の自動テスト。
// 使い方: node tests/run.mjs            （すべて）
//         node tests/run.mjs 保存 依頼     （名前に含まれる語で絞り込み）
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
async function open({ width = 390, height = 844, hash = '', fresh = true, preset = null } = {}) {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 769 });
    // 先に空のページへ移る（閉じる直前の自動保存が済んでから消すため）
    const blank = waitEvent('Page.loadEventFired');
    await send('Page.navigate', { url: 'about:blank' });
    await blank;
    if (fresh) await send('Storage.clearDataForOrigin', { origin: ORIGIN, storageTypes: 'local_storage,indexeddb' });
    let scriptId = null;
    if (preset) scriptId = (await send('Page.addScriptToEvaluateOnNewDocument', { source: `if (location.pathname.endsWith('index.html')) { ${preset} }` })).result.identifier;
    const loaded = waitEvent('Page.loadEventFired');
    await send('Page.navigate', { url: URL0 + (hash ? '#' + hash : '') });
    await loaded;
    if (scriptId) await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: scriptId });
    await run(`await until(() => window.__mfReady); window.__mfDialogGuardMs = 0;`);
}

// ---------- テスト ----------
const tests = [];
const test = (name, fn) => tests.push({ name, fn });

test('起動: エラーなく開き、版の表示と読み込みの ?v= がそろう', async () => {
    await open();
    await run(`
        eq($('appVersion').textContent, 'v' + APP_VERSION, '版の表示');
        const vs = [...document.querySelectorAll('script[src], link[rel=stylesheet]')].map(e => (e.src || e.href).match(/\\?v=([\\d.]+)/)?.[1]);
        ok(vs.every(v => v === APP_VERSION), '?v= が APP_VERSION とそろう: ' + vs.join(','));
        const j = await (await fetch('version.json')).json();
        eq(j.version, APP_VERSION, 'version.json');
        eq(document.title, 'MoFuMoFarm', 'タイトル');
        ok(document.querySelector('.skills .skill'), 'スキルが出ている');
        ok(document.querySelector('.act'), '作業が出ている');
    `);
});

test('データ: 材料はすべて手に入り、頼みごとの品とスキルがある', async () => {
    await open();
    await run(`
        ACTIONS.forEach(a => Object.keys(a.in).forEach(id => ok(MAKER_OF[id] && MAKER_OF[id].level <= MAX_LEVEL, a.id + ' の材料 ' + id)));
        ACTIONS.forEach(a => Object.keys(a.in).forEach(id => { const m = MAKER_OF[id]; ok(ITEM_BY_ID[id], id); }));
        ITEMS.forEach(i => { ok(MAKER_OF[i.id], i.id + ' の作り方'); ok(i.value > 0, i.id + ' の売値'); ok(ART[i.art[0]], i.id + ' の絵'); });
        STORY.forEach(s => { const g = s.goal; if (g.type === 'deliver') ok(ITEM_BY_ID[g.item], s.title); if (g.type === 'level') ok(SKILL_BY_ID[g.skill], s.title); });
        ACTIONS.filter(a => a.skill === 'gather').forEach(a => ok(AREAS.find(r => r.id === a.area).level <= a.level, a.id + ' は場所より後で解放'));
        for (let L = 2; L <= MAX_LEVEL; L++) ok(XP_TOTAL[L] > XP_TOTAL[L - 1], 'XP の表 ' + L);
        eq(levelFromXp(0), 1, 'Lv1'); eq(levelFromXp(XP_TOTAL[2]), 2, 'Lv2'); eq(levelFromXp(1e12), MAX_LEVEL, '上限');
    `);
});

test('作業: 採集で集まり、材料がなくなると止まる', async () => {
    await open();
    await run(`
        ok(startAction('s_cottonthread'), '材料なしでは始められない');
        eq(startAction('g_cotton'), null, '綿花を始める');
        advance(3.01);
        eq(have('cotton'), 1, '3 秒で 1 つ'); eq(state.skills.gather.xp, 5, '経験');
        advance(30);
        eq(have('cotton'), 11, '33 秒で 11');
        eq(startAction('s_cottonthread'), null, '紡ぎを始める');
        advance(100);
        eq(have('cottonthread'), 5, '綿花 11 → 綿糸 5'); eq(have('cotton'), 1, '綿花が 1 残る');
        eq(state.current, null, '材料切れで止まる');
        ok(startAction('w_redcloth'), 'レベルが足りない作業は始められない');
    `);
});

test('作業: カードを叩くと進み、画面の行は作り直されない', async () => {
    await open();
    await run(`
        startAction('g_cotton'); renderAll();
        const row = document.querySelector('[data-key="a-g_cotton"]');
        const p0 = state.current.progress;
        const w = $('work');
        const r = rect(w);
        w.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true, cancelable: true, clientX: r.left + 30, clientY: r.top + 30 }));
        ok(state.current.progress >= p0 + BOOST_SEC - 1e-9, '叩くと進む');
        advance(3); renderView();
        ok(document.querySelector('[data-key="a-g_cotton"]') === row, '数が変わっても同じ要素のまま');
        w.querySelector('[data-act=stop]').click();
        eq(state.current, null, '止めるボタン');
    `);
});

test('閉じている間: 2 時間ぶん進み、おかえりの画面が出る', async () => {
    await open();
    const save = await run(`
        state.current = { id: 'g_cotton', progress: 0 }; state.lastTick = Date.now();
        return serialize();
    `);
    const old = JSON.parse(save); old.lastTick = Date.now() - 2 * 3600 * 1000;
    await open({ preset: `localStorage.setItem('mofumofarm_save', ${JSON.stringify(JSON.stringify(old))});` });
    await run(`
        ok(have('cotton') >= 2390 && have('cotton') <= 2405, '2 時間で約 2400: ' + have('cotton'));
        ok($('awayDialog').open, 'おかえりの画面');
        ok(state.orders.length >= 1, '依頼が届いている');
        ok(skillLevel('gather') > 10, 'レベルが上がる');
    `);
});

test('閉じている間: 上限の 12 時間を超えた分は進まない', async () => {
    await open();
    const save = await run(`state.current = { id: 'g_cotton', progress: 0 }; return serialize();`);
    const old = JSON.parse(save); old.lastTick = Date.now() - 30 * 3600 * 1000;
    await open({ preset: `localStorage.setItem('mofumofarm_save', ${JSON.stringify(JSON.stringify(old))});` });
    await run(`eq(have('cotton'), Math.floor(OFFLINE_CAP / 3), '12 時間ぶん');`);
});

test('依頼: 届けるとコイン・評判・経験が入る', async () => {
    await open();
    await run(`
        const o = makeOrder(); state.orders = [o];
        ok(o.qty >= 1 && o.coins > 0, '中身');
        eq(deliverOrder(o.id), '品が足りません', '足りないと届けられない');
        give(o.item, o.qty);
        const xp0 = state.skills[o.skill].xp;
        const r = deliverOrder(o.id);
        eq(state.coins, o.coins, 'コイン'); eq(state.rep, o.rep, '評判'); eq(state.skills[o.skill].xp, xp0 + o.xp, '経験');
        eq(state.orders.length, 0, '消える'); eq(state.stats.ordersDone, 1, '数');
        state.orderTimer = 1; advance(2);
        eq(state.orders.length, 1, '時間で次が届く');
        state.orders = Array.from({ length: orderSlots() }, makeOrder); state.orderTimer = 1; advance(1000);
        eq(state.orders.length, orderSlots(), 'いっぱいなら増えない');
    `);
});

test('依頼: 画面のボタンで届ける・断る', async () => {
    await open();
    await run(`
        const o = makeOrder(); o.item = 'cotton'; o.qty = 2; state.orders = [o, makeOrder()];
        give('cotton', 2); selectTab('orders');
        ok(!$('ordersBadge').hidden, 'タブに数が出る');
        document.querySelector('[data-act=deliver][data-id="' + o.id + '"]').click();
        eq(state.orders.length, 1, '届けた');
        document.querySelector('[data-act=decline]').click();
        eq(state.orders.length, 0, '断った');
    `);
});

test('頼みごと: 届けると次へ進む', async () => {
    await open();
    await run(`
        eq(state.story, 0, '最初'); ok(!storyStatus().ready, 'まだ');
        give('cotton', 12); selectTab('orders');
        document.querySelector('[data-act=story]').click();
        eq(state.story, 1, '次へ'); eq(have('cotton'), 2, '10 渡した'); eq(state.coins, STORY[0].reward, '報酬');
        state.story = 3; state.skills.gather.xp = XP_TOTAL[5];
        ok(storyStatus().ready, 'レベルの頼みごと'); claimStory(); eq(state.story, 4, '進む');
        state.story = STORY.length; renderView(); ok(document.querySelector('.story.done'), '最後まで');
    `);
});

test('道具: コインで強くすると速くなる', async () => {
    await open();
    await run(`
        const a = ACTION_BY_ID.g_cotton;
        eq(buyTool('gather'), 'コインが足りません', 'コイン不足');
        state.coins = toolCost(0); eq(buyTool('gather'), null, '買える');
        eq(state.tools.gather, 1, '段'); eq(state.coins, 0, '払った');
        ok(actionTime(a) < a.time, '速くなる');
        state.coins = 1e9; ok(buyTool('gather'), '2 段目は Lv が要る');
        state.skills.gather.xp = XP_TOTAL[toolNeedLevel(1)]; eq(buyTool('gather'), null, 'Lv を満たせば買える');
    `);
});

test('売る: 持ち物の画面から売れる', async () => {
    await open();
    await run(`
        give('cotton', 15); selectTab('bag');
        document.querySelector('[data-act=item][data-id=cotton]').click();
        ok($('itemDialog').open, '開く');
        $('itemDialog').querySelector('[data-act=sell][data-n="10"]').click();
        eq(have('cotton'), 5, '10 売った'); eq(state.coins, 10, 'コイン');
        $('itemDialog').querySelector('[data-act=sell][data-n="5"]').click();
        eq(have('cotton'), 0, '全部売った'); ok(!$('itemDialog').open, '無くなったら閉じる');
    `);
});

test('ダイアログ: 開いた直後の背景のタップでは閉じない', async () => {
    await open();
    await run(`
        window.__mfDialogGuardMs = 400;
        give('cotton', 1); openItem('cotton');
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
    await run(`give('cotton', 7); state.coins = 123; saveGame(); await sleep(200);`);
    await open({ fresh: false });
    await run(`eq(have('cotton'), 7, '綿花'); eq(state.coins, 123, 'コイン');`);
    await run(`localStorage.setItem('mofumofarm_save', '{壊れた'); resetting = true;`);
    await open({ fresh: false });
    await run(`
        eq(have('cotton'), 7, '副から戻る');
        ok(localStorage.getItem('mofumofarm_save_corrupted'), '壊れた分を残す');
        ok(SaveStore.isValid(localStorage.getItem('mofumofarm_save')), '主に書き戻す');
    `);
});

test('保存: セーブコードで書き出して読み込める', async () => {
    await open();
    await run(`
        give('mitten', 3); state.coins = 77;
        const code = SaveStore.toCode(serialize());
        ok(code.startsWith('MFMF1:'), '接頭辞');
        state = makeDefault();
        window.confirm = () => true;
        importRaw(code);
        eq(have('mitten'), 3, '品'); eq(state.coins, 77, 'コイン');
        importRaw('でたらめ'); eq(state.coins, 77, '読めないものでは変わらない');
    `);
});

test('保存: 最初からやり直すと予備まで消える', async () => {
    await open();
    await run(`give('cotton', 5); saveGame(); await sleep(200); await resetGame();`);
    await open({ fresh: false });
    await run(`eq(have('cotton'), 0, '消えた'); eq(state.story, 0, '最初から');`);
});

test('明るさ: 選ぶと当たり、開き直しても同じ', async () => {
    await open();
    await run(`$('settingsBtn').click(); $('settingsDialog').querySelector('[data-act=theme][data-id=dark]').click(); eq(document.documentElement.dataset.theme, 'dark', 'ダーク');`);
    await open({ fresh: false });
    await run(`eq(document.documentElement.dataset.theme, 'dark', '開き直しても');`);
});

for (const [w, h] of [[320, 640], [360, 640], [390, 844], [844, 390], [1366, 768]]) {
    test(`見た目: 幅 ${w}×${h} で横にはみ出さず、タブを替えても枠が動かない`, async () => {
        await open({ width: w, height: h });
        await run(`
            state.coins = 123456789; state.rep = 999; give('cotton', 99999); give('mitten', 5);
            state.orders = [makeOrder(), makeOrder(), makeOrder()];
            startAction('g_cotton'); renderAll();
            const base = JSON.stringify(rect($('view')));
            const tabBase = JSON.stringify(rect(document.querySelector('.tabs')));
            for (const t of ['work', 'bag', 'orders', 'tools', 'record']) {
                selectTab(t); noOverflow(t);
                eq(JSON.stringify(rect($('view'))), base, t + ' の中身の枠');
                eq(JSON.stringify(rect(document.querySelector('.tabs'))), tabBase, t + ' のタブ');
                const v = $('view'); ok(v.scrollWidth <= v.clientWidth + 1, t + ': 中身が横にはみ出す');
            }
            SKILLS.forEach(s => { state.settings.skillTab = s.id; renderView(); noOverflow(s.id); });
            const top = document.querySelector('.top'); ok(top.scrollWidth <= top.clientWidth + 1, '上の帯がはみ出す');
            openItem('cotton'); noOverflow('持ち物の画面'); $('itemDialog').close();
            renderSettings(); openDialog($('settingsDialog')); noOverflow('設定'); $('settingsDialog').close();
        `);
    });
}

test('文字: 絵文字と括弧の補足がない', async () => {
    await open();
    const found = await run(`
        selectTab('orders'); state.orders = [makeOrder()]; renderAll();
        const files = ['index.html', 'js/data.js', 'js/icons.js', 'js/game.js', 'js/ui.js'];
        const texts = [document.body.innerText, ...await Promise.all(files.map(async f => (await fetch(f)).text()))];
        const emoji = [...new Set(texts.join('').match(/\\p{Extended_Pictographic}/gu) || [])];
        ok(!emoji.length, '絵文字: ' + emoji.join(''));
        // 画面に出る文（data.js の文字列と、いま見えている文字）に括弧がないか
        const data = texts[2].match(/'[^'\\n]*'/g).join('');
        const screen = [];
        for (const t of ['work', 'bag', 'orders', 'tools', 'record']) { selectTab(t); screen.push(document.body.innerText); }
        const bad = (data + screen.join('')).match(/.{0,8}[（(].{0,8}/g) || [];
        ok(!bad.length, '括弧: ' + bad.join(' / '));
    `);
});

// 環境変数 SHOTS にフォルダを入れると、いろいろな状態の画面を撮る（目で確かめる用）
if (process.env.SHOTS) {
    const { writeFile, mkdir } = await import('node:fs/promises');
    await mkdir(process.env.SHOTS, { recursive: true });
    const shot = async (name) => { const r = await send('Page.captureScreenshot', { format: 'png' }); await writeFile(join(process.env.SHOTS, name + '.png'), Buffer.from(r.result.data, 'base64')); };
    const fill = `
        state.skills.gather.xp = XP_TOTAL[17] + 300; state.skills.spin.xp = XP_TOTAL[9]; state.skills.dye.xp = XP_TOTAL[6]; state.skills.weave.xp = XP_TOTAL[8]; state.skills.knit.xp = XP_TOTAL[13]; state.skills.sew.xp = XP_TOTAL[10];
        ['cotton','berry','fluff','yellowflower','cattail','cottonthread','fluffthread','redthread','cottoncloth','redcloth','mitten','redscarf','pouch','pillow'].forEach((id, i) => give(id, 3 + i * 7));
        state.coins = 1234; state.rep = 42; state.story = 8; state.tools.gather = 2; state.tools.spin = 1;
        state.orders = [makeOrder(), makeOrder(), makeOrder()]; state.orders[0].item = 'cotton'; state.orders[0].qty = 3;
        startAction('g_cotton'); state.current.progress = 1.2; renderAll();`;
    test('撮影', async () => {
        for (const [w, h, tag] of [[390, 844, 'phone'], [320, 640, 'small'], [1366, 768, 'pc'], [844, 390, 'land']]) {
            for (const theme of ['light', 'dark']) {
                await open({ width: w, height: h });
                await run(fill + `state.settings.theme = '${theme}'; applyTheme(); renderAll();`);
                for (const t of ['work', 'bag', 'orders', 'tools', 'record']) {
                    if (tag !== 'phone' && t !== 'work' && t !== 'orders') continue;
                    if (theme === 'dark' && tag !== 'phone') continue;
                    await run(`selectTab('${t}');`); await sleep(150); await shot(`${tag}-${theme}-${t}`);
                }
                if (tag === 'phone') {
                    await run(`state.settings.skillTab = 'gather'; selectTab('work');`); await sleep(100); await shot(`${tag}-${theme}-gather`);
                    await run(`openItem('cotton');`); await sleep(150); await shot(`${tag}-${theme}-item`); await run(`$('itemDialog').close(); renderSettings(); openDialog($('settingsDialog'));`); await sleep(150); await shot(`${tag}-${theme}-settings`);
                    await run(`$('settingsDialog').close(); const l = newLog(); l.got = {cotton: 120, cottonthread: 30}; l.xp = {gather: 600, spin: 180}; l.done = 150; l.levelUps = [{skill:'gather', level: 18}]; l.orders = 2; showAway(5000, l); toast('紡ぎが Lv 10 になった<br>綿毛糸を作れるようになった', 'good');`); await sleep(300); await shot(`${tag}-${theme}-away`);
                }
            }
        }
    });
}

// ---------- 実行 ----------
let pass = 0, fail = 0;
const selected = tests.filter(t => !filters.length || filters.some(f => t.name.includes(f)));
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
