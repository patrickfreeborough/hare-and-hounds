// Hare and Hounds server: hands out the game, passes messages between players, and keeps the league.
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto'), zlib = require('zlib');
const { WebSocketServer } = require('ws');
const PORT = process.env.PORT || 3000, PIN = (process.env.OWNER_PIN || '').trim(), DB = process.env.DATABASE_URL || '';

/* ---------- files: only the ones listed here are ever served ---------- */
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', png: 'image/png', json: 'application/manifest+json' };
const files = {};
for (const f of ['index.html', 'engine.js', 'game.js', 'view3d.js', 'net.js', 'account.js', 'three.min.js', 'manifest.json', 'icon-192.png', 'icon-512.png']) {
  const body = fs.readFileSync(path.join(__dirname, f)); files['/' + f] = { body, gz: f.endsWith('.png') ? null : zlib.gzipSync(body), type: TYPES[f.split('.').pop()], tag: '"' + crypto.createHash('sha1').update(body).digest('hex').slice(0, 16) + '"' };
}
const CSP = "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self' ws: wss:; frame-ancestors 'none'; base-uri 'none'";
const server = http.createServer((q, r) => {
  const p = q.url.split('?')[0];
  if (p === '/health') { r.writeHead(200, { 'content-type': 'text/plain' }); return r.end('ok'); }
  if (p === '/robots.txt') { r.writeHead(200, { 'content-type': 'text/plain' }); return r.end('User-agent: *\nDisallow: /\n'); }
  if (p.startsWith('/auth/')) return auth(q, r, p.slice(6));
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
const nameNow = (id, n) => users.has(id) ? users.get(id).name : n;
const tidy = v => ({ w: v.w, wn: nameNow(v.w, v.wn), l: v.l, ln: nameNow(v.l, v.ln), r: v.r, at: Math.min(v.at, Date.now()) });
const wait = ms => new Promise(r => setTimeout(r, ms));
if (DB) {
  const { Pool } = require('pg'); pool = new Pool({ connectionString: DB, max: 5, connectionTimeoutMillis: 8000, ssl: /localhost|127\.0\.0\.1|sslmode=disable/.test(DB) || /@[\w-]+(:\d+)?\//.test(DB) ? false : { rejectUnauthorized: false } }); pool.on('error', e => console.error('database:', e.message));
  ready = (async () => { for (let n = 0; ; n++) try { await loadAll(); return; } catch (e) { console.error('database not ready:', e.message); await wait(Math.min(15000, 1000 * 2 ** n)); } })();
}
async function loadAll() {
  for (const q of ['create table if not exists league (id text primary key, v jsonb not null)', 'create table if not exists settings (k text primary key, v jsonb not null)',
    'create table if not exists users (id text primary key, name text not null, low text not null unique, hash text not null, created bigint not null, seen bigint not null)', 'create table if not exists sessions (h text primary key, id text not null references users(id) on delete cascade, at bigint not null)']) await pool.query(q);
  await pool.query('delete from sessions where at < $1', [Date.now() - 400 * 864e5]);
  for (const x of (await pool.query('select id, v from league')).rows) if (okRow(x.id, x.v)) league.set(x.id, x.v);
  const t = await pool.query("select v from settings where k = 'since'"); if (t.rows[0]) since = Number(t.rows[0].v) || 0;
  for (const u of (await pool.query('select * from users')).rows) users.set(u.id, { id: u.id, name: u.name, low: u.low, hash: u.hash, created: Number(u.created), seen: Number(u.seen) });
  for (const x of (await pool.query('select h, id from sessions')).rows) if (users.has(x.id)) sessions.set(x.h, x.id);
  console.log('loaded', users.size, 'players and', league.size, 'results');
}
const keep = (id, v) => pool && pool.query('insert into league (id, v) values ($1, $2) on conflict do nothing', [id, JSON.stringify(v)]).catch(e => console.error('save failed:', e.message));
const keepSince = () => pool && pool.query("insert into settings (k, v) values ('since', $1) on conflict (k) do update set v = excluded.v", [JSON.stringify(since)]).catch(e => console.error('save failed:', e.message));
function addRow(id, v) { if (league.has(id) || league.size >= 20000 || !okRow(id, v)) return false; v = tidy(v); league.set(id, v); keep(id, v); return v; }

/* ---------- accounts. Passwords are only ever kept as salted scrypt hashes, and sign-ins as hashes of random tokens ---------- */
const users = new Map(), sessions = new Map(), sha = t => crypto.createHash('sha256').update(t).digest('hex'), folkOf = u => [u.id, u.name, u.seen];
const scrypt = (p, salt) => new Promise((ok, no) => crypto.scrypt(p, salt, 32, { N: 16384, r: 8, p: 1 }, (e, k) => e ? no(e) : ok(k)));
const makeHash = async p => { const salt = crypto.randomBytes(16); return salt.toString('hex') + ':' + (await scrypt(p, salt)).toString('hex'); };
const checkHash = async (p, h) => { const [a, b] = h.split(':'); return crypto.timingSafeEqual(await scrypt(p, Buffer.from(a, 'hex')), Buffer.from(b, 'hex')); };
const DUMMY = '00'.repeat(16) + ':' + '00'.repeat(32);
const cleanName = n => String(n || '').normalize('NFKC').replace(/\s+/g, ' ').trim(), okName = n => n.length >= 2 && n.length <= 16 && /^[\p{L}\p{N}][\p{L}\p{M}\p{N} ._'-]*$/u.test(n) && !/^(friend|you|computer.*|admin.*|owner)$/i.test(n);
const db = (q, a) => pool ? pool.query(q, a) : Promise.resolve();
const whose = t => typeof t === 'string' && /^[a-f0-9]{64}$/.test(t) ? users.get(sessions.get(sha(t))) : undefined;
async function startSession(u) { const t = crypto.randomBytes(32).toString('hex'), h = sha(t); await db('insert into sessions (h, id, at) values ($1, $2, $3)', [h, u.id, Date.now()]); sessions.set(h, u.id); return t; }
async function endSessions(id, but) { await db('delete from sessions where id = $1 and h <> $2', [id, but || '']); for (const [h, i] of sessions) if (i === id && h !== but) sessions.delete(h); for (const w of [...players.values()]) if (w.pub === id && w.sess !== but) { send(w, { t: 'auth' }); setTimeout(() => w.close(), 300); } }
function here(w, gone) { const u = users.get(w.pub); if (!u || (!gone && Date.now() - u.seen < 6e4)) return; u.seen = Date.now(); all({ t: 'folk', f: folkOf(u) }); db('update users set seen = $2 where id = $1', [u.id, u.seen]).catch(e => console.error('save failed:', e.message)); }
const hits = new Map(); setInterval(() => { for (const [k, v] of hits) if (v.t < Date.now()) hits.delete(k); }, 6e4).unref();
const over = (k, max) => { const h = hits.get(k); return !!h && h.t > Date.now() && h.n >= max; }, hit = (k, mins) => { const h = hits.get(k); if (h && h.t > Date.now()) h.n++; else hits.set(k, { n: 1, t: Date.now() + mins * 6e4 }); };
const ipOf = q => String(q.headers['cf-connecting-ip'] || q.headers['x-forwarded-for'] || q.socket.remoteAddress).split(',')[0].trim();
let hashing = 0;
async function account(what, m, ip) {
  const no = (code, error) => ({ code, error }), pass = typeof m.pass === 'string' ? m.pass : '', okPass = pass.length >= 6 && pass.length <= 100, me = whose(m.token);
  if (what === 'register') { const name = cleanName(m.name), low = name.toLowerCase(); if (!okName(name)) return no(400, 'Usernames are 2 to 16 letters or numbers.'); if (!okPass) return no(400, 'Passwords need at least 6 characters.'); if (low === pass.toLowerCase()) return no(400, 'Choose a password that is not your username.');
    if (over('reg' + ip, 20)) return no(429, 'Too many new accounts from here. Try again in an hour.'); if (users.size >= 500) return no(403, 'The club is full.');
    const taken = () => [...users.values()].some(u => u.low === low); if (taken()) return no(409, 'That username is taken. If it is yours, sign in instead.');
    const old = typeof m.key === 'string' && /^[a-f0-9]{32}$/.test(m.key) ? 'p_' + sha('hare:' + m.key).slice(0, 24) : '', hash = await makeHash(pass); if (taken()) return no(409, 'That username is taken.');
    const u = { id: old && !users.has(old) ? old : 'p_' + crypto.randomBytes(12).toString('hex'), name, low, hash, created: Date.now(), seen: Date.now() }; users.set(u.id, u);   // hold the name while saving
    try { await db('insert into users (id, name, low, hash, created, seen) values ($1, $2, $3, $4, $5, $6)', [u.id, name, low, hash, u.created, u.seen]); } catch (e) { users.delete(u.id); if (e.code === '23505') return no(409, 'That username is taken.'); throw e; }
    hit('reg' + ip, 60); all({ t: 'folk', f: folkOf(u) }); console.log('new player registered, now', users.size); return { code: 200, token: await startSession(u), name }; }
  if (what === 'login') { const low = cleanName(m.name).toLowerCase(), u = [...users.values()].find(x => x.low === low); if (over('in' + low, 10) || over('ip' + ip, 40)) return no(429, 'Too many tries. Wait 15 minutes, then try again.');
    const good = await checkHash(pass.slice(0, 100), u ? u.hash : DUMMY); if (!u || !good) { hit('in' + low, 15); hit('ip' + ip, 15); return no(401, 'That username and password do not match.'); } return { code: 200, token: await startSession(u), name: u.name }; }
  if (!me) return no(401, 'Please sign in again.');
  if (what === 'logout') { const h = sha(m.token); await db('delete from sessions where h = $1', [h]); sessions.delete(h); for (const w of [...players.values()]) if (w.sess === h) w.close(); return { code: 200 }; }
  if (what === 'password') { if (over('pw' + me.id, 10)) return no(429, 'Too many tries. Wait 15 minutes.'); if (!await checkHash(String(m.old || '').slice(0, 100), me.hash)) { hit('pw' + me.id, 15); return no(401, 'Your current password is not right.'); } if (!okPass) return no(400, 'Passwords need at least 6 characters.'); const hash = await makeHash(pass); await db('update users set hash = $2 where id = $1', [me.id, hash]); me.hash = hash; await endSessions(me.id, sha(m.token)); return { code: 200 }; }
  // the rest is for the owner
  if (!PIN || over('pin' + ip, 10)) return no(403, PIN ? 'Too many tries. Wait 15 minutes.' : 'No owner PIN is set.'); if (!same(m.pin || '', PIN)) { hit('pin' + ip, 15); return no(403, 'That owner PIN is not right.'); }
  if (what === 'members') return { code: 200, members: [...users.values()].sort((a, b) => a.created - b.created).map(u => ({ id: u.id, name: u.name, created: u.created, seen: u.seen })) };
  const u = users.get(m.id); if (!u) return no(404, 'That player is not here any more.');
  if (what === 'reset') { const temp = ['chalk', 'baize', 'cushion', 'pocket', 'black', 'break'][crypto.randomInt(6)] + '-' + crypto.randomInt(1e6, 1e7), hash = await makeHash(temp); await db('update users set hash = $2 where id = $1', [u.id, hash]); u.hash = hash; await endSessions(u.id); hits.delete('in' + u.low); return { code: 200, temp }; }
  if (what === 'remove') { if (u === me) return no(400, 'You cannot remove yourself.'); await endSessions(u.id); await db('delete from users where id = $1', [u.id]); users.delete(u.id); all({ t: 'gone', id: u.id }); return { code: 200 }; }
  return no(404, 'Not found');
}
function auth(q, r, what) { if (q.method !== 'POST') return reply(r, 405, '{}'); let b = [], n = 0; q.on('data', c => { n += c.length; if (n > 4000) { q.destroy(); return; } b.push(c); }); q.on('end', async () => { let m; try { m = JSON.parse(Buffer.concat(b)); } catch { return reply(r, 400, '{}'); } if (!m || typeof m !== 'object') return reply(r, 400, '{}');
  if (hashing >= 6) return reply(r, 429, JSON.stringify({ error: 'Busy just now. Try again in a moment.' })); hashing++;
  try { if (await Promise.race([ready.then(() => false), wait(12000).then(() => true)])) return reply(r, 503, JSON.stringify({ error: 'The server is still waking up. Try again in a minute.' })); const o = await account(what, m, ipOf(q)), code = o.code; delete o.code; reply(r, code, JSON.stringify(o)); } catch (e) { console.error('account error:', e.message); reply(r, 500, JSON.stringify({ error: 'That did not save. Try again in a moment.' })); } finally { hashing--; } }); }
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
  const ip = ipOf(q); let budget = 80; const refill = setInterval(() => { budget = Math.min(80, budget + 40); }, 1000), late = setTimeout(() => w.pub || w.close(), 15000);
  w.alive = true; w.on('pong', () => { w.alive = true; }); w.on('error', () => {});
  w.on('close', () => { clearInterval(refill); clearTimeout(late); if (players.get(w.peer) === w) { players.delete(w.peer); here(w, true); all({ t: 'left', peer: w.peer }); } });
  w.on('message', async raw => {
    w.alive = true; if (--budget < 0) return; let m; try { m = JSON.parse(raw); } catch { return; } if (!m || typeof m !== 'object') return;
    if (m.t === 'ping') return send(w, { t: 'pong' });
    if (!w.pub) { if (m.t !== 'hello' || w.busy) return; w.busy = true;
      if (players.size >= 60) return send(w, { t: 'full' });
      await ready; if (w.readyState !== 1 || w.pub) return; const u = whose(m.token);
      if (!u) { if (m.key && !m.token) send(w, { t: 'welcome', peer: 'old', id: 'old', admin: false, since: 0, v: VERSION, folk: [], league: [], peers: [] }); else send(w, { t: 'auth' }); return setTimeout(() => w.close(), 500); }   // a phone on the version before accounts is told to refresh
      clearTimeout(late); w.pub = u.id; w.sess = sha(m.token); w.peer = crypto.randomBytes(8).toString('hex'); w.pres = { nm: u.name }; w.admin = false;
      if (PIN && m.pin && (fails.get(ip) || 0) < 20) { w.admin = same(m.pin, PIN); if (!w.admin) fails.set(ip, (fails.get(ip) || 0) + 1); }
      if (Array.isArray(m.seed)) for (const x of m.seed.slice(0, 500)) if (Array.isArray(x) && x[1] && (x[1].w === u.id || x[1].l === u.id)) { const v = addRow(x[0], x[1]); if (v) all({ t: 'row', id: x[0], v }); }   // results from before accounts
      console.log('player joined by', w instanceof Link ? 'web requests' : 'websocket'); send(w, { t: 'welcome', peer: w.peer, id: w.pub, admin: w.admin, since, v: VERSION, name: u.name, folk: [...users.values()].map(folkOf), league: [...league], peers: [...players.values()].map(p => [p.peer, p.pub, p.pres]) }); players.set(w.peer, w); return all({ t: 'pres', peer: w.peer, by: w.pub, p: w.pres }, w); }
    if (m.t === 'pres' && m.p && typeof m.p === 'object' && !Array.isArray(m.p) && raw.length <= 6000) { w.pres = m.p; const u = users.get(w.pub); if (!u) return; w.pres.nm = u.name; here(w); all({ t: 'pres', peer: w.peer, by: w.pub, p: w.pres }, w); }
    else if (m.t === 'row') { const mineToo = m.v && (m.v.w === w.pub || m.v.l === w.pub), v = mineToo && addRow(m.id, m.v); if (v) all({ t: 'row', id: m.id, v }); send(w, { t: 'saved', id: m.id, ok: league.has(m.id) }); }
    else if (m.t === 'season') { if (!w.admin) return send(w, { t: 'season', ok: false }); since = Date.now(); keepSince(); all({ t: 'since', since }); send(w, { t: 'season', ok: true }); }
  });
});
setInterval(() => { for (const w of wss.clients) { if (!w.alive) { w.terminate(); continue; } w.alive = false; w.ping(); } }, 20000).unref();
server.listen(PORT, () => console.log('Hare and Hounds is open on port ' + PORT + (DB ? '' : ' (no DATABASE_URL, so accounts are lost on restart)')));
