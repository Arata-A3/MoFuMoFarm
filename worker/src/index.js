// MoFuMoFarm のセーブを D1 に置いて、端末どうしでそろえる Worker。
// GET  /save?rev=N           → 番号が N と同じなら { rev, same: true }、違えば { rev, t, dev, data }、無ければ { rev: 0 }
// PUT  /save { base, dev, t, data, force }
//      → 保存先の番号が base のときだけ書いて { rev }。違えば 409 で保存先の中身を返す。force なら番号を見ずに書く。
const ORIGINS = ['https://arata-a3.github.io'];
const LOCAL = /^http:\/\/(127\.0\.0\.1|localhost):\d+$/;
const MAX_BYTES = 900 * 1024;

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '';
    const cors = {
      'Access-Control-Allow-Origin': ORIGINS.includes(origin) || LOCAL.test(origin) ? origin : ORIGINS[0],
      'Access-Control-Allow-Methods': 'GET, PUT, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, X-App-Key',
      'Access-Control-Max-Age': '86400',
      Vary: 'Origin',
    };
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

    if (!env.APP_KEY || req.headers.get('X-App-Key') !== env.APP_KEY) return json({ error: 'unauthorized' }, 401);
    const url = new URL(req.url);
    if (url.pathname !== '/save') return json({ error: 'not found' }, 404);

    const read = () => env.DB.prepare("SELECT rev, t, dev, data FROM saves WHERE id = 'main'").first();

    if (req.method === 'GET') {
      const have = Number(url.searchParams.get('rev'));
      const meta = await env.DB.prepare("SELECT rev FROM saves WHERE id = 'main'").first();
      if (!meta) return json({ rev: 0 });
      if (meta.rev === have) return json({ rev: meta.rev, same: true });
      return json(await read());
    }

    if (req.method === 'PUT') {
      const text = await req.text();
      if (text.length > MAX_BYTES) return json({ error: 'too large' }, 413);
      let b;
      try { b = JSON.parse(text); } catch (e) { return json({ error: 'bad json' }, 400); }
      if (typeof b.data !== 'string' || typeof b.dev !== 'string' || !Number.isFinite(b.t) || !Number.isInteger(b.base)) return json({ error: 'bad request' }, 400);
      const row = await env.DB.prepare(
        `INSERT INTO saves (id, rev, t, dev, data) VALUES ('main', 1, ?1, ?2, ?3)
         ON CONFLICT(id) DO UPDATE SET rev = saves.rev + 1, t = excluded.t, dev = excluded.dev, data = excluded.data
         WHERE ?4 OR saves.rev = ?5
         RETURNING rev`
      ).bind(b.t, b.dev.slice(0, 40), b.data, b.force ? 1 : 0, b.base).first();
      if (row) return json({ rev: row.rev });
      return json(await read(), 409);
    }
    return json({ error: 'method' }, 405);
  },
};
