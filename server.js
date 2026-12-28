// Hare and Hounds server: hands out the game, passes messages between players, and keeps the league.
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto'), zlib = require('zlib');
const { WebSocketServer } = require('ws');
const PORT = process.env.PORT || 3000, PIN = (process.env.OWNER_PIN || '').trim(), DB = process.env.DATABASE_URL || '';

/* ---------- files: only the ones listed here are ever served ---------- */
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', png: 'image/png', mp3: 'audio/mpeg', json: 'application/manifest+json', woff2: 'font/woff2' };
const files = {};
for (const f of ['index.html', 'engine.js', 'snooker.js', 'game.js', 'view3d.js', 'hall3d.js', 'truck.js', 'wheels.js', 'slope.js', 'slopeview.js', 'tape.js', 'chess.js', 'chessview.js', 'golf.js', 'golfview.js', 'sudoku.html', 'gabarito.woff2', 'net.js', 'three.min.js', 'manifest.json', 'icon-192.png', 'icon-512.png', 'banter.mp3', 'music.mp3']) {
  const body = fs.readFileSync(path.join(__dirname, f)); files['/' + f] = { body, gz: /\.(png|mp3|woff2)$/.test(f) ? null : zlib.gzipSync(body), type: TYPES[f.split('.').pop()], tag: '"' + crypto.createHash('sha1').update(body).digest('hex').slice(0, 16) + '"' };
}
const CSP = "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self' ws: wss:; frame-ancestors 'self'; base-uri 'none'";
const server = http.createServer((q, r) => {
  const p = q.url.split('?')[0];
  if (p === '/health') { r.writeHead(200, { 'content-type': 'text/plain' }); return r.end('ok'); }
  if (p === '/robots.txt') { r.writeHead(200, { 'content-type': 'text/plain' }); return r.end('User-agent: *\nDisallow: /\n'); }
  if (p === '/poll' || p.startsWith('/poll/')) return poll(q, r, p.slice(6));
  const f = files[p === '/' ? '/index.html' : p];
  if (!f || (q.method !== 'GET' && q.method !== 'HEAD')) { r.writeHead(404, { 'content-type': 'text/plain' }); return r.end('Not found'); }
  const h = { 'content-type': f.type, etag: f.tag, 'cache-control': 'no-cache', 'content-security-policy': CSP, 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex' };
  if (q.headers['if-none-match'] === f.tag) { r.writeHead(304, h); return r.end(); }
  const gz = f.gz && /\bgzip\b/.test(q.headers['accept-encoding'] || ''); if (gz) { h['content-encoding'] = 'gzip'; h.vary = 'accept-encoding'; }
  const b = gz ? f.gz : f.body; h['content-length'] = b.length; r.writeHead(200, h); r.end(q.method === 'HEAD' ? undefined : b);
});

/* ---------- league. With DATABASE_URL it lives in Postgres. Without, it is held in memory, and phones hand back their copies after a restart ---------- */
const league = new Map(); let since = 0, pool = null, ready = Promise.resolve();
const okId = s => typeof s === 'string' && /^(p_[a-f0-9]{24}|cpu-(easy|medium|hard))$/.test(s);
const okRow = (id, v) => typeof id === 'string' && /^[a-z0-9]{4,12}-\d{1,6}$/.test(id) && v && okId(v.w) && okId(v.l) && v.w !== v.l && !(v.w.startsWith('cpu') && v.l.startsWith('cpu')) && [v.wn, v.ln].every(n => typeof n === 'string' && n.length <= 16) && ['bb', 'int', 'sn', 'tp', 'ch', 'gf'].includes(v.r) && Number.isFinite(v.at) && (v.b === undefined || (v.r === 'sn' && Array.isArray(v.b) && v.b.length === 2 && v.b.every(n => Number.isInteger(n) && n >= 0 && n < 156)));
const tidy = v => ({ w: v.w, wn: v.wn, l: v.l, ln: v.ln, r: v.r, at: Math.min(v.at, Date.now()), ...(v.b ? { b: v.b } : {}) });
if (DB) {
  const { Pool } = require('pg'); pool = new Pool({ connectionString: DB, max: 3, connectionTimeoutMillis: 8000, ssl: /localhost|127\.0\.0\.1|sslmode=disable/.test(DB) || /@[\w-]+(:\d+)?\//.test(DB) ? false : { rejectUnauthorized: false } }); pool.on('error', e => console.error('database:', e.message));
  // never fall back to memory: keep trying until the database answers
  ready = (async () => { for (let n = 0; ; n++) try { await loadAll(); return; } catch (e) { console.error('database not ready:', e.message); await new Promise(r => setTimeout(r, Math.min(15000, 1000 * 2 ** n))); } })();
}
async function loadAll() {
  for (const t of ['create table if not exists league (id text primary key, v jsonb not null)', 'create table if not exists settings (k text primary key, v jsonb not null)', 'create table if not exists folk (id text primary key, n text not null, seen bigint not null)']) await pool.query(t);
  for (const x of (await pool.query('select id, v from league')).rows) if (okRow(x.id, x.v)) league.set(x.id, x.v);
  const s = await pool.query("select v from settings where k = 'since'"); if (s.rows[0]) since = Number(s.rows[0].v) || 0;
  for (const x of (await pool.query('select id, n, seen from folk')).rows) meet(x.id, x.n, Number(x.seen), true);
  console.log('loaded from the database:', league.size, 'results,', folk.size, 'players');
}
// anything that fails to save is kept and tried again
const todo = new Map(); let saving = false;
const save = (k, q, a) => { if (pool) { todo.set(k, [q, a]); flush(); } };
async function flush() { if (saving) return; saving = true; try { for (const [k, x] of todo) { await pool.query(x[0], x[1]); if (todo.get(k) === x) todo.delete(k); } } catch (e) { console.error('save failed, will retry:', e.message); } saving = false; }
setInterval(() => todo.size && flush(), 5000).unref();
const keep = (id, v) => save('l' + id, 'insert into league (id, v) values ($1, $2) on conflict do nothing', [id, JSON.stringify(v)]);
const keepSince = () => save('since', "insert into settings (k, v) values ('since', $1) on conflict (k) do update set v = excluded.v", [JSON.stringify(since)]);
function addRow(id, v) { if (league.has(id) || league.size >= 20000 || !okRow(id, v)) return false; v = tidy(v); league.set(id, v); keep(id, v); return v; }

/* ---------- everyone who has played, so the main page can show who is away ---------- */
const folk = new Map(), MONTH = 45 * 864e5, okName = n => typeof n === 'string' && n.trim() && n.length <= 16 && n !== 'Friend' && !/^test (one|two)$/i.test(n);
function meet(id, n, seen, loaded) { if (!okId(id) || id.startsWith('cpu') || !okName(n) || !Number.isFinite(seen) || seen > Date.now() + 6e4 || seen < Date.now() - MONTH) return false; const o = folk.get(id); if (o && o.seen >= seen) return false; if (!o && folk.size >= 500) { let k, t = Infinity; for (const [i, f] of folk) if (f.seen < t) { t = f.seen; k = i; } folk.delete(k); } folk.set(id, { n, seen }); if (!loaded) save('f' + id, 'insert into folk (id, n, seen) values ($1, $2, $3) on conflict (id) do update set n = excluded.n, seen = excluded.seen where folk.seen < excluded.seen', [id, n, seen]); return true; }
function here(w, gone) { const n = w.pres && w.pres.nm; if (!okName(n)) return; const o = folk.get(w.pub); if (!gone && o && o.n === n && Date.now() - o.seen < 6e4) return; if (!meet(w.pub, n, Date.now())) return; const seen = folk.get(w.pub).seen; all({ t: 'folk', id: w.pub, n, seen }); }
const VERSION = crypto.createHash('sha1').update(Object.values(files).map(f => f.tag).join()).digest('hex').slice(0, 10);

/* ---------- players ---------- */
const same = (a, b) => { const h = s => crypto.createHash('sha256').update(String(s)).digest(); return crypto.timingSafeEqual(h(a), h(b)); };
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 1 << 20 }), players = new Map(), fails = new Map();
const send = (w, m) => { if (w.readyState === 1 && w.bufferedAmount < 1e6) w.send(JSON.stringify(m)); };
const all = (m, not) => { const s = JSON.stringify(m); for (const p of players.values()) if (p !== not && p.readyState === 1 && p.bufferedAmount < 1e6) p.send(s); };

/* ---------- fallback for networks that block WebSockets: the same messages over ordinary requests ---------- */
const links = new Map();
class Link extends require('events') {
  constructor(req) { super(); this.headers = req.headers; this.socket = req.socket; this.readyState = 1; this.bufferedAmount = 0; this.q = []; this.seen = Date.now(); this.wait = null; this.sid = crypto.randomBytes(18).toString('hex'); links.set(this.sid, this); }
  send(s) { if (this.readyState !== 1) return; this.q.push(s); if (this.q.length > 600) return this.close(); if (this.wait && !this.t) this.t = setTimeout(() => this.flush(), 20); }
  flush() { clearTimeout(this.t); this.t = 0; const r = this.wait; if (!r) return; this.wait = null; clearTimeout(this.hold); reply(r, 200, '[' + this.q.splice(0).join(',') + ']'); }
  close() { if (this.readyState !== 1) return; this.flush(); this.readyState = 3; links.delete(this.sid); this.emit('close'); }
}
const reply = (r, n, s) => { if (r.destroyed) return; r.writeHead(n, { 'content-type': 'application/json', 'cache-control': 'no-store' }); r.end(s); };
setInterval(() => { for (const l of links.values()) if (Date.now() - l.seen > 40000) l.close(); }, 5000).unref();
function poll(q, r, sid) {
  if (!sid) { if (q.method !== 'POST') return reply(r, 405, '{}'); if (links.size >= 60) return reply(r, 503, '{}'); const l = new Link(q); wss.emit('connection', l, q); return reply(r, 200, JSON.stringify({ sid: l.sid })); }
  const l = links.get(sid); if (!l) return reply(r, 410, '{}'); l.seen = Date.now();
  if (q.method === 'GET') { if (l.wait) l.flush(); l.wait = r; r.on('close', () => { if (l.wait === r) { l.wait = null; clearTimeout(l.hold); } }); if (l.q.length) return l.flush(); l.hold = setTimeout(() => l.flush(), 20000); return; }
  if (q.method === 'DELETE') { l.close(); return reply(r, 200, '{}'); }
  let b = [], n = 0; q.on('data', c => { n += c.length; if (n > 1 << 20) { q.destroy(); return; } b.push(c); }); q.on('end', () => { let a; try { a = JSON.parse(Buffer.concat(b)); } catch { return reply(r, 400, '{}'); } if (Array.isArray(a)) for (const m of a.slice(0, 50)) if (typeof m === 'string') l.emit('message', m); reply(r, 200, '{}'); });
}
setInterval(() => fails.clear(), 10 * 60 * 1000).unref();
wss.on('connection', (w, q) => {
  const ip = String(q.headers['x-forwarded-for'] || q.socket.remoteAddress).split(',')[0].trim(); let budget = 80; const refill = setInterval(() => { budget = Math.min(80, budget + 40); }, 1000), late = setTimeout(() => w.pub || w.close(), 15000);
  w.alive = true; w.on('pong', () => { w.alive = true; }); w.on('error', () => {});
  w.on('close', () => { clearInterval(refill); clearTimeout(late); if (players.get(w.peer) === w) { players.delete(w.peer); here(w, true); all({ t: 'left', peer: w.peer }); } });
  w.on('message', async raw => {
    w.alive = true; if (--budget < 0) return; let m; try { m = JSON.parse(raw); } catch { return; } if (!m || typeof m !== 'object') return;
    if (m.t === 'ping') return send(w, { t: 'pong' });
    if (!w.pub) { if (m.t !== 'hello' || typeof m.key !== 'string' || !/^[a-f0-9]{32}$/.test(m.key)) return;
      if (players.size >= 60) return send(w, { t: 'full' });
      await ready; if (w.readyState !== 1 || w.pub) return; clearTimeout(late); w.pub = 'p_' + crypto.createHash('sha256').update('hare:' + m.key).digest('hex').slice(0, 24); w.peer = crypto.randomBytes(8).toString('hex'); w.pres = {}; w.admin = false;
      if (PIN && m.pin && (fails.get(ip) || 0) < 20) { w.admin = same(m.pin, PIN); if (!w.admin) fails.set(ip, (fails.get(ip) || 0) + 1); }
      if (Array.isArray(m.seed)) { let n = 0; for (const x of m.seed.slice(0, 3000)) { if (!Array.isArray(x)) continue; const v = addRow(x[0], x[1]); if (v) { n++; all({ t: 'row', id: x[0], v }); } } if (!pool && Number.isFinite(m.since) && m.since > since && m.since <= Date.now()) { since = m.since; all({ t: 'since', since }); } if (n) console.log('league rows restored from a phone:', n); }
      if (Array.isArray(m.folk)) for (const x of m.folk.slice(0, 300)) if (Array.isArray(x) && meet(x[0], x[1], x[2])) all({ t: 'folk', id: x[0], n: x[1], seen: x[2] });
      console.log('player joined by', w instanceof Link ? 'web requests' : 'websocket'); send(w, { t: 'welcome', peer: w.peer, id: w.pub, admin: w.admin, since, v: VERSION, folk: [...folk].map(([i, f]) => [i, f.n, f.seen]), league: [...league], peers: [...players.values()].map(p => [p.peer, p.pub, p.pres]) }); players.set(w.peer, w); return all({ t: 'pres', peer: w.peer, by: w.pub, p: w.pres }, w); }
    if (m.t === 'pres' && m.p && typeof m.p === 'object' && !Array.isArray(m.p) && raw.length <= 6000) { w.pres = m.p; here(w); all({ t: 'pres', peer: w.peer, by: w.pub, p: w.pres }, w); }
    else if (m.t === 'row') { const mineToo = m.v && (m.v.w === w.pub || m.v.l === w.pub), v = mineToo && addRow(m.id, m.v); if (v) all({ t: 'row', id: m.id, v }); send(w, { t: 'saved', id: m.id, ok: league.has(m.id) }); }
    else if (m.t === 'season') { if (!w.admin) return send(w, { t: 'season', ok: false }); since = Date.now(); keepSince(); all({ t: 'since', since }); send(w, { t: 'season', ok: true }); }
  });
});
setInterval(() => { for (const w of wss.clients) { if (!w.alive) { w.terminate(); continue; } w.alive = false; w.ping(); } }, 20000).unref();
server.listen(PORT, () => console.log('Hare and Hounds is open on port ' + PORT));
