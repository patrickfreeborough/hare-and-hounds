// Connects the game to its own server. It offers the three things the game asks for: room (who is here), db (the league) and user (who I am).
(function () {
'use strict';
// Add ?second=1 to the address to play as a second person in another tab of the same browser, for trying things out.
let two = false; try { if (new URLSearchParams(location.search).get('second')) sessionStorage.setItem('hh.second', '1'); two = !!sessionStorage.getItem('hh.second'); } catch {}
const NS = window.HARE_NS = two ? 'second.' : '';
const get = k => { try { return localStorage.getItem(NS + 'hh.' + k) || ''; } catch { return ''; } }, put = (k, v) => { try { v ? localStorage.setItem(NS + 'hh.' + k, v) : localStorage.removeItem(NS + 'hh.' + k); } catch {} };
const hex = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => b.toString(16).padStart(2, '0')).join('');
let key = get('key'); if (!/^[a-f0-9]{32}$/.test(key)) { key = hex(16); put('key', key); }   // this phone's private pass: the server only ever shows others an id made from it
const url = new URL(location.href), q = url.searchParams; let changed = false; if (q.has('code')) { q.delete('code'); changed = true; } if (q.get('owner')) { put('pin', q.get('owner').trim()); q.delete('owner'); changed = true; } if (changed) history.replaceState(null, '', url.pathname + (q.size ? '?' + q : '') + url.hash);
let rows = new Map(), since = 0; try { const s = JSON.parse(get('league') || 'null'); if (s) { rows = new Map(s.rows); since = s.since || 0; } } catch {}
let folk = new Map(); try { folk = new Map((JSON.parse(get('folk') || '[]')).map(x => [x[0], x])); } catch {}
const storeFolk = () => put('folk', JSON.stringify([...folk.values()].sort((a, b) => b[2] - a[2]).slice(0, 300))), meet = x => { if (Array.isArray(x) && typeof x[1] === 'string' && Number.isFinite(x[2]) && !((folk.get(x[0]) || [])[2] >= x[2])) folk.set(x[0], x); };
window.HARE_FOLK = () => [...folk.values()].filter(x => !/^test (one|two)$/i.test(x[1]) && Date.now() - x[2] < 45 * 864e5);
let version = '', stale = false;   // when a new version goes live, phones sitting on the main page fetch it by themselves
setInterval(() => { const a = document.activeElement; if (stale && document.getElementById('game').hidden && !(window.BigWheels && BigWheels.driving) && !(window.Tape && Tape.on) && !(window.Chess && Chess.on) && !(window.Golf && Golf.on) && !(window.HARE_BUSY && HARE_BUSY()) && !document.querySelector('dialog[open]') && !(a && a.tagName === 'INPUT') && !me.presence.inv && !me.presence.want) location.reload(); }, 3000);
const store = () => put('league', JSON.stringify({ rows: [...rows], since }));

let ws = null, up = false, first, tries = 0, timer = 0, pong = 0, me = { peer: 'me', by: null, isMe: true, sameTab: true, kind: 'viewer', guest: false, presence: {}, updatedAt: Date.now() }, myId = null, admin = false, others = new Map(), hear = [], conn = [], wait = new Map(), seasonCb = null, dirty = false, lastSend = 0, sendT = 0;
const welcomed = new Promise(r => first = r), list = () => [me, ...(up ? others.values() : [])]; let queued = false;
const fire = () => { if (queued) return; queued = true; setTimeout(() => { queued = false; const p = list(); hear.forEach(f => f({ peers: p, joined: [], left: [], updated: [] })); }); };
const tx = m => { if (ws && ws.readyState === 1) { ws.send(JSON.stringify(m)); return true; } return false; };
const push = () => { clearTimeout(sendT); const gap = Date.now() - lastSend; if (gap < 60) { sendT = setTimeout(push, 60 - gap); return; } if (up && tx({ t: 'pres', p: me.presence })) { lastSend = Date.now(); dirty = false; } };
const peer = (id, by, p) => ({ peer: id, by, isMe: by === myId, sameTab: false, kind: 'viewer', guest: false, presence: p && typeof p === 'object' ? p : {}, updatedAt: Date.now() });
const league = [], season = [], snap = (id, v) => ({ id, exists: !!v, data: () => v, metadata: { fromCache: !up, hasPendingWrites: false } });
const tellLeague = () => league.forEach(f => f({ docs: [...rows].map(([i, v]) => snap(i, v)), size: rows.size, empty: !rows.size, metadata: { fromCache: !up } })), tellSeason = () => season.forEach(f => f(snap('now', since ? { since } : undefined)));

// Some networks block WebSockets. This speaks the same messages over ordinary requests, and looks like a WebSocket to the code below.
class Poll {
  constructor() { this.readyState = 0; this.out = []; this.busy = false; this.stop = new AbortController(); this.go(); }
  async go() { try { const r = await fetch('poll', { method: 'POST', signal: this.stop.signal }); if (!r.ok) throw 0; this.url = 'poll/' + (await r.json()).sid; if (this.readyState) return; this.readyState = 1; this.onopen && this.onopen();
    while (this.readyState === 1) { const g = await fetch(this.url, { cache: 'no-store', signal: this.stop.signal }); if (!g.ok) throw 0; for (const m of await g.json()) if (this.readyState === 1 && this.onmessage) this.onmessage({ data: JSON.stringify(m) }); } } catch { this.end(); } }
  send(s) { if (s.startsWith('{"t":"pres"')) this.out = this.out.filter(x => !x.startsWith('{"t":"pres"')); this.out.push(s); this.pump(); }
  async pump() { if (this.busy || this.readyState !== 1) return; this.busy = true; try { while (this.out.length && this.readyState === 1) { const r = await fetch(this.url, { method: 'POST', body: JSON.stringify(this.out.splice(0)), signal: this.stop.signal }); if (!r.ok) throw 0; } } catch { this.end(); } this.busy = false; }
  end() { if (this.readyState === 3) return; this.readyState = 3; this.stop.abort(); this.onclose && this.onclose(); }
  close() { if (this.url && this.readyState === 1) fetch(this.url, { method: 'DELETE', keepalive: true }).catch(() => {}); this.end(); }
}
let plain = false; try { plain = !!sessionStorage.getItem('hh.plain'); } catch {}
function open() { clearTimeout(timer); if (ws && ws.readyState < 2) return; let opened = false; const s = ws = plain ? new Poll() : new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws'), late = setTimeout(() => { if (!opened) { s.onclose(); try { s.close(); } catch {} } }, 6000);
  s.onopen = () => { opened = true; clearTimeout(late); pong = Date.now(); hello(); };
  s.onmessage = e => { if (s !== ws) return; pong = Date.now(); let m; try { m = JSON.parse(e.data); } catch { return; }
    if (m.t === 'welcome') { up = true; tries = 0; try { plain ? sessionStorage.setItem('hh.plain', '1') : sessionStorage.removeItem('hh.plain'); } catch {} myId = m.id; admin = m.admin; me = { ...me, peer: m.peer, by: m.id }; others = new Map(m.peers.map(([a, b, p]) => [a, peer(a, b, p)])); m.league.forEach(([i, v]) => rows.set(i, v)); (m.folk || []).forEach(meet); storeFolk(); if (version && m.v !== version) stale = true; version = m.v; since = Math.max(since, m.since); store(); note(); push(); first(); conn.forEach(f => f(true)); fire(); tellLeague(); tellSeason(); }
    else if (m.t === 'pres') { others.set(m.peer, peer(m.peer, m.by, m.p)); fire(); } else if (m.t === 'left') { others.delete(m.peer); fire(); }
    else if (m.t === 'folk') { meet([m.id, m.n, m.seen]); storeFolk(); fire(); } else if (m.t === 'row') { rows.set(m.id, m.v); store(); tellLeague(); } else if (m.t === 'since') { since = m.since; store(); tellSeason(); }
    else if (m.t === 'saved') { const w = wait.get(m.id); if (w) { wait.delete(m.id); if (!m.ok) console.warn('league row not accepted', m.id); w.ok(); } } else if (m.t === 'season') { if (seasonCb) { m.ok ? seasonCb.ok() : seasonCb.no({ code: 'refused' }); seasonCb = null; } }
    else if (m.t === 'full') note('The pub is full just now. Try again in a few minutes.'); };
  s.onclose = () => { if (s !== ws) return; ws = null; clearTimeout(late); if (!opened) plain = !plain; const was = up; up = false; others.clear(); wait.forEach(w => w.no({ code: 'unavailable' })); wait.clear(); if (seasonCb) { seasonCb.no({ code: 'unavailable' }); seasonCb = null; } if (was) { conn.forEach(f => f(false)); fire(); } note('Connecting to the server. If nobody has played for a while, this can take about a minute.'); timer = setTimeout(open, Math.min(8000, 600 * 1.6 ** tries++)); }; }
const hello = () => tx({ t: 'hello', key, pin: get('pin'), seed: [...rows].slice(-3000), folk: [...folk.values()].slice(0, 300), since });
setInterval(() => { if (!ws || ws.readyState !== 1) return; if (Date.now() - pong > 25000) { const s = ws; ws = null; s.onclose = null; s.close(); up = false; others.clear(); conn.forEach(f => f(false)); fire(); open(); } else tx({ t: 'ping' }); }, 10000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { tries = 0; if (!ws || ws.readyState > 1) open(); else tx({ t: 'ping' }); } }); addEventListener('online', () => { tries = 0; open(); });

/* ---------- on the Play online screen: server status and sharing the link ---------- */
const $ = i => document.getElementById(i);
function note(t) { const e = $('netWait'); if (e) { e.textContent = t || ''; e.hidden = !t; } }
$('bInv').onclick = async () => { const sn = window.HARE_GAME === 'snooker', G = window.HARE_GAME, tp = G === 'tape', link = location.origin + '/' + (G ? '#'+G : sn ? '#snooker' : '#pool'), b = $('bInv'), t = 'Send the game to a friend'; try { if (navigator.share) return await navigator.share({ title: 'Hare and Hounds', text: G === 'chess' ? 'Fancy a game of chess?' : G === 'golf' ? 'Fancy a round of mini golf?' : tp ? 'Fancy the tape measure game?' : sn ? 'Fancy a frame of snooker?' : 'Fancy a game of pool?', url: link }); await navigator.clipboard.writeText(link); b.textContent = 'Link copied'; } catch (e) { if (e && e.name === 'AbortError') return; b.textContent = link; } setTimeout(() => b.textContent = t, 6000); };

const room = { peers: list, connected: () => up, onPeers: f => { hear.push(f); fire(); return () => hear = hear.filter(x => x !== f); }, onConnection: f => { conn.push(f); setTimeout(() => f(up)); return () => conn = conn.filter(x => x !== f); },
  presence: async patch => { const n = { ...me.presence }; for (const k in patch) patch[k] === null ? delete n[k] : n[k] = patch[k]; if (new TextEncoder().encode(JSON.stringify(n)).length > 5000) throw { code: 'invalid_argument' }; me = { ...me, presence: n, updatedAt: Date.now() }; dirty = true; push(); fire(); } };
const db = { collection: () => ({ onSnapshot: f => { league.push(f); setTimeout(tellLeague); return () => {}; } }),
  doc: p => p === 'season/now' ? { onSnapshot: f => { season.push(f); setTimeout(tellSeason); return () => {}; }, set: () => new Promise((ok, no) => { if (!up) return no({ code: 'unavailable' }); seasonCb = { ok, no }; tx({ t: 'season' }); }) }
    : { set: v => new Promise((ok, no) => { const id = p.split('/')[1]; if (!up) return no({ code: 'unavailable' }); wait.set(id, { ok, no }); tx({ t: 'row', id, v }); }) } };
const user = { id: async () => myId, canEdit: async () => admin, isOwner: async () => admin, can: async () => true };
window.claude = { use: async n => { if (n === 'db') return db; await welcomed; return n === 'room' ? room : n === 'user' ? user : null; } };
open();
})();
