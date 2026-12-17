// 端末どうしの同期。セーブを丸ごと Worker（D1）に置き、スマホと PC で同じ記録で遊べるようにする。
// - 保存先は 1 つの行。書くたびに番号（rev）が 1 つ増える。手元は「どの番号の記録から続けているか」を覚えておく
// - 送るとき、保存先の番号が手元の番号と違えば（ほかの端末が書いていれば）書かずに 409 が返る
// - 画面に戻ったとき・開いたときは、まず読み直す。ほかの端末が進めていれば、その記録に入れ替える
// - この端末で手を動かした分（unsent）がまだ送れていないのに、ほかの端末も進めていたときだけ、どちらで続けるか聞く
// - 合言葉はセーブとは別に置く（セーブコードに入らないように）
const Sync = (() => {
    const API = 'https://mofumofarm-sync.daily-login-log-worker.workers.dev/save';
    const CFG_KEY = 'mofumofarm_sync';
    const PUSH_IDLE = 60000;   // 手を動かしていないときに送る間隔
    const PUSH_ACTIVE = 15000; // 手を動かしたあとに送るまでの間
    const TIMEOUT = 8000;
    const KEEPALIVE_MAX = 60000; // keepalive で送れる大きさの上限

    let cfg = loadCfg();
    let status = 'off';  // off / ok / busy / error / auth
    let busy = false;
    let lastPush = 0;
    let holding = false; // 読み直しの間・どちらで続けるか聞いている間は、時間を進めない
    let touchSeq = 0;
    let asking = false;

    function loadCfg() {
        let c = {};
        try { c = JSON.parse(localStorage.getItem(CFG_KEY)) || {}; } catch (e) { }
        return {
            key: typeof c.key === 'string' ? c.key : '',
            rev: Number.isInteger(c.rev) ? c.rev : 0,
            dev: typeof c.dev === 'string' && c.dev ? c.dev : Math.random().toString(36).slice(2, 12),
            unsent: !!c.unsent,
        };
    }
    function saveCfg() {
        try { localStorage.setItem(CFG_KEY, JSON.stringify(cfg)); } catch (e) { }
    }

    const enabled = () => !!cfg.key;

    function setStatus(s) {
        status = s;
        if ($('settingsDialog').open) renderSettings();
    }

    async function api(method, { key = cfg.key, query = '', body = null, keepalive = false } = {}) {
        const ctl = new AbortController();
        const timer = setTimeout(() => ctl.abort(), TIMEOUT);
        try {
            const res = await fetch(API + query, {
                method,
                headers: { 'X-App-Key': key, ...(body ? { 'Content-Type': 'application/json' } : {}) },
                body: body ? JSON.stringify(body) : undefined,
                cache: 'no-store',
                keepalive,
                signal: ctl.signal,
            });
            const data = await res.json().catch(() => ({}));
            return { status: res.status, data };
        } catch (e) {
            return { status: 0, data: {} };
        } finally {
            clearTimeout(timer);
        }
    }

    // 手を動かした（作業を選ぶ・届ける・叩くなど）
    function touch() {
        if (!enabled()) return;
        touchSeq++;
        if (!cfg.unsent) { cfg.unsent = true; saveCfg(); }
    }

    // 保存先の記録の短いまとめ
    function summary(raw) {
        try {
            const p = JSON.parse(raw);
            const total = SKILLS.reduce((s, k) => s + levelFromXp(Math.max(0, Number(p.skills?.[k.id]?.xp) || 0)), 0);
            return { total, coins: Math.floor(Number(p.coins) || 0), at: Number(p.lastTick) || 0 };
        } catch (e) { return null; }
    }

    // 送る。force なら保存先の番号を見ずに書く
    async function push({ keepalive = false, force = false } = {}) {
        if (!enabled() || busy || asking || resetting) return;
        busy = true;
        const seq = touchSeq;
        const data = serialize();
        lastPush = Date.now();
        if (!keepalive) setStatus('busy');
        const r = await api('PUT', { body: { base: cfg.rev, dev: cfg.dev, t: Date.now(), data, force }, keepalive: keepalive && data.length < KEEPALIVE_MAX });
        busy = false;
        if (r.status === 200 && Number.isInteger(r.data.rev)) {
            cfg.rev = r.data.rev;
            if (seq === touchSeq) cfg.unsent = false;
            saveCfg();
            setStatus('ok');
        } else if (r.status === 409) {
            await onRemote(r.data);
        } else if (r.status === 401) {
            setStatus('auth');
        } else {
            setStatus('error');
        }
    }

    // 読み直す。ほかの端末が進めていれば入れ替える
    async function pull() {
        if (!enabled() || busy || asking || resetting) return;
        busy = true;
        holding = true;
        setStatus('busy');
        const r = await api('GET', { query: '?rev=' + cfg.rev });
        busy = false;
        try {
            if (r.status === 200) {
                if (r.data.same) setStatus('ok');
                else if (r.data.rev === 0) { holding = false; await push(); }
                else await onRemote(r.data);
            } else setStatus(r.status === 401 ? 'auth' : 'error');
        } finally {
            if (!asking) holding = false;
        }
    }

    async function onRemote(d) {
        if (!d || typeof d.data !== 'string' || !Number.isInteger(d.rev)) { setStatus('error'); return; }
        if (d.dev === cfg.dev) {
            // この端末が前に書いた分（返事を受け取る前に閉じた）。手元のほうが新しい
            cfg.rev = d.rev;
            saveCfg();
            holding = false;
            await push();
            return;
        }
        if (!cfg.unsent) { adopt(d); return; }
        const pick = await ask(d, false);
        if (pick === 'remote') adopt(d);
        else if (pick === 'local') { holding = false; await push({ force: true }); }
        else setStatus('ok');
    }

    // 保存先の記録に入れ替える。閉じていた間の分は、次の tick でまとめて進む
    function adopt(d) {
        let p;
        try { p = JSON.parse(d.data); } catch (e) { setStatus('error'); return false; }
        state = mergeState(p);
        if (state.lastTick > Date.now()) state.lastTick = Date.now();
        cfg.rev = d.rev;
        cfg.unsent = false;
        saveCfg();
        SaveStore.save(serialize());
        applyTheme();
        renderAll();
        setStatus('ok');
        toast('ほかの端末の続きを読み込みました');
        return true;
    }

    // どちらの記録で続けるか聞く。返り値: 'remote' / 'local' / null（やめる）
    function ask(d, first) {
        asking = true;
        holding = true;
        return new Promise((resolve) => {
            showSyncChoice({ local: summary(serialize()), remote: summary(d.data), first }, (pick) => {
                asking = false;
                holding = false;
                resolve(pick);
            });
        });
    }

    // 合言葉でつなぐ。返り値: true（つないだ） / false（やめた）。失敗は例外 { status }
    async function connect(key) {
        const r = await api('GET', { key, query: '?rev=-1' });
        if (r.status !== 200) { const e = new Error('connect'); e.status = r.status; throw e; }
        if (r.data.rev === 0) {
            cfg = { ...cfg, key, rev: 0, unsent: false };
            saveCfg();
            await push();
            return true;
        }
        const pick = await ask(r.data, true);
        if (!pick) return false;
        cfg = { ...cfg, key, rev: r.data.rev, unsent: false };
        saveCfg();
        if (pick === 'remote') adopt(r.data);
        else await push({ force: true });
        return true;
    }

    function disconnect() {
        cfg = { ...cfg, key: '', rev: 0, unsent: false };
        saveCfg();
        status = 'off';
    }

    // 合言葉の欄には、つなぐためのリンクをそのまま貼ってもよい
    function extractKey(v) {
        const m = String(v).match(/#key=([^&\s]+)/);
        return (m ? decodeURIComponent(m[1]) : String(v)).trim();
    }
    const link = () => `${location.origin}${location.pathname}#key=${encodeURIComponent(cfg.key)}`;

    // つなぐためのリンクで開いたときの合言葉を取り出し、アドレスから消す
    function takeLinkKey() {
        const m = location.hash.match(/key=([^&]+)/);
        if (!m) return '';
        history.replaceState(null, '', location.pathname + location.search);
        return decodeURIComponent(m[1]);
    }

    function start() {
        setInterval(() => {
            if (!enabled() || document.hidden || holding || asking || status === 'auth') return;
            if (Date.now() - lastPush >= (cfg.unsent ? PUSH_ACTIVE : PUSH_IDLE)) push();
        }, 5000);
        document.addEventListener('visibilitychange', () => {
            if (!enabled() || status === 'auth') return;
            if (document.hidden) { if (!holding && !asking) push({ keepalive: true }); }
            else pull();
        });
    }

    return {
        enabled, touch, push, pull, connect, disconnect, extractKey, link, takeLinkKey, start,
        get status() { return status; },
        get holding() { return holding; },
    };
})();
