// Hare and Hounds server: hands out the game, passes messages between players, and keeps the league.
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto'), zlib = require('zlib');
const { WebSocketServer } = require('ws');
const PORT = process.env.PORT || 3000, CODE = (process.env.CLUB_CODE || '').trim().toLowerCase(), PIN = (process.env.OWNER_PIN || '').trim(), DB = process.env.DATABASE_URL || '';

/* ---------- files: only the ones listed here are ever served ---------- */
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', png: 'image/png', json: 'application/manifest+json' };
const files = {};
for (const f of ['index.html', 'engine.js', 'game.js', 'view3d.js', 'net.js', 'three.min.js', 'manifest.json', 'icon-192.png', 'icon-512.png']) {
  const body = fs.readFileSync(path.join(__dirname, f)); files['/' + f] = { body, gz: f.endsWith('.png') ? null : zlib.gzipSync(body), type: TYPES[f.split('.').pop()], tag: '"' + crypto.createHash('sha1').update(body).digest('hex').slice(0, 16) + '"' };
}
const CSP = "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self' ws: wss:; frame-ancestors 'none'; base-uri 'none'";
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
const okRow = (id, v) => typeof id === 'string' && /^[a-z0-9]{4,12}-\d{1,6}$/.test(id) && v && okId(v.w) && okId(v.l) && v.w !== v.l && !(v.w.startsWith('cpu') && v.l.startsWith('cpu')) && [v.wn, v.ln].every(n => typeof n === 'string' && n.length <= 16) && (v.r === 'bb' || v.r === 'int') && Number.isFinite(v.at);
const tidy = v => ({ w: v.w, wn: v.wn, l: v.l, ln: v.ln, r: v.r, at: Math.min(v.at, Date.now()) });
if (DB) {
  const { Pool } = require('pg'); pool = new Pool({ connectionString: DB, max: 3, ssl: /localhost|127\.0\.0\.1|sslmode=disable/.test(DB) || /@[\w-]+(:\d+)?\//.test(DB) ? false : { rejectUnauthorized: false } }); pool.on('error', e => console.error('database:', e.message));
  ready = (async () => { await pool.query('create table if not exists league (id text primary key, v jsonb not null)'); await pool.query('create table if not exists settings (k text primary key, v jsonb not null)');
    for (const x of (await pool.query('select id, v from league')).rows) if (okRow(x.id, x.v)) league.set(x.id, x.v); const s = await pool.query("select v from settings where k = 'since'"); if (s.rows[0]) since = Number(s.rows[0].v) || 0; console.log('league loaded:', league.size); })().catch(e => { console.error('database unavailable, keeping the league in memory:', e.message); pool = null; });
}
const keep = (id, v) => pool && pool.query('insert into league (id, v) values ($1, $2) on conflict do nothing', [id, JSON.stringify(v)]).catch(e => console.error('save failed:', e.message));
const keepSince = () => pool && pool.query("insert into settings (k, v) values ('since', $1) on conflict (k) do update set v = excluded.v", [JSON.stringify(since)]).catch(e => console.error('save failed:', e.message));
function addRow(id, v) { if (league.has(id) || league.size >= 20000 || !okRow(id, v)) return false; v = tidy(v); league.set(id, v); keep(id, v); return v; }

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
  w.on('close', () => { clearInterval(refill); clearTimeout(late); if (players.get(w.peer) === w) { players.delete(w.peer); all({ t: 'left', peer: w.peer }); } });
  w.on('message', async raw => {
    w.alive = true; if (--budget < 0) return; let m; try { m = JSON.parse(raw); } catch { return; } if (!m || typeof m !== 'object') return;
    if (m.t === 'ping') return send(w, { t: 'pong' });
    if (!w.pub) { if (m.t !== 'hello' || typeof m.key !== 'string' || !/^[a-f0-9]{32}$/.test(m.key)) return;
      if (CODE) { if ((fails.get(ip) || 0) >= 20) return send(w, { t: 'code', wait: true }); if (!same(String(m.code || '').trim().toLowerCase(), CODE)) { if (m.code) fails.set(ip, (fails.get(ip) || 0) + 1); return send(w, { t: 'code', bad: !!m.code }); } }
      if (players.size >= 60) return send(w, { t: 'full' });
      await ready; if (w.readyState !== 1 || w.pub) return; clearTimeout(late); w.pub = 'p_' + crypto.createHash('sha256').update('hare:' + m.key).digest('hex').slice(0, 24); w.peer = crypto.randomBytes(8).toString('hex'); w.pres = {}; w.admin = false;
      if (PIN && m.pin && (fails.get(ip) || 0) < 20) { w.admin = same(m.pin, PIN); if (!w.admin) fails.set(ip, (fails.get(ip) || 0) + 1); }
      if (!pool && Array.isArray(m.seed)) { let n = 0; for (const x of m.seed.slice(0, 3000)) { if (!Array.isArray(x)) continue; const v = addRow(x[0], x[1]); if (v) { n++; all({ t: 'row', id: x[0], v }); } } if (Number.isFinite(m.since) && m.since > since && m.since <= Date.now()) { since = m.since; all({ t: 'since', since }); } if (n) console.log('league rows restored from a phone:', n); }
      console.log('player joined by', w instanceof Link ? 'web requests' : 'websocket'); send(w, { t: 'welcome', peer: w.peer, id: w.pub, admin: w.admin, since, league: [...league], peers: [...players.values()].map(p => [p.peer, p.pub, p.pres]) }); players.set(w.peer, w); return all({ t: 'pres', peer: w.peer, by: w.pub, p: w.pres }, w); }
    if (m.t === 'pres' && m.p && typeof m.p === 'object' && !Array.isArray(m.p) && raw.length <= 6000) { w.pres = m.p; all({ t: 'pres', peer: w.peer, by: w.pub, p: w.pres }, w); }
    else if (m.t === 'row') { const mineToo = m.v && (m.v.w === w.pub || m.v.l === w.pub), v = mineToo && addRow(m.id, m.v); if (v) all({ t: 'row', id: m.id, v }); send(w, { t: 'saved', id: m.id, ok: league.has(m.id) }); }
    else if (m.t === 'season') { if (!w.admin) return send(w, { t: 'season', ok: false }); since = Date.now(); keepSince(); all({ t: 'since', since }); send(w, { t: 'season', ok: true }); }
  });
});
setInterval(() => { for (const w of wss.clients) { if (!w.alive) { w.terminate(); continue; } w.alive = false; w.ping(); } }, 20000).unref();
ready.then(() => server.listen(PORT, () => console.log('Hare and Hounds is open on port ' + PORT + (CODE ? '' : ' (no CLUB_CODE set, so anyone with the link can play online)'))));
