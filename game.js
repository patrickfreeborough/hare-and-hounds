{
const $ = i => document.getElementById(i);
/* two games share everything on this page. setGame picks the engine (table, balls, rules, computer player) and the look */
let game = 'pool', SN = false, E = Engine, { W, L, R0, R1 } = E, N = 16, WM, LM, RAIL, CU, LW, VMAX;
// games that draw themselves. They only borrow the players, invites and league from here
const MODS = { tape: { rule: 'tp', m: () => Tape, title: 'The Tape Measure Game', league: 'Tape measure league', two: ['Red', 'Blue'] }, chess: { rule: 'ch', m: () => Chess, title: 'Chess', league: 'Chess league', two: ['White', 'Black'] }, golf: { rule: 'gf', m: () => Golf, title: 'Mini Golf', league: 'Mini golf league', two: ['Red', 'Blue'], say: s => Golf.say(s) } }, byRule = r => Object.keys(MODS).find(k => MODS[k].rule === r), Mod = () => MODS[game].m(), shutMods = () => { for (const k in MODS) MODS[k].m().close(); };
let TP = false;   // the tape measure game draws itself (tape.js); it only borrows the players, invites and league from here
function setGame(g) { game = g === 'snooker' || MODS[g] ? g : 'pool'; SN = game === 'snooker'; TP = !!MODS[game]; for (const k in MODS) document.body.classList.toggle(MODS[k].rule, k === game); E = SN ? Snooker : Engine; ({ W, L, R0, R1 } = E); N = SN ? 22 : 16; WM = W*1000; LM = L*1000; RAIL = SN ? 122 : 108; CU = SN ? 48 : 42; LW = SN ? 1.7 : 1; VMAX = SN ? E.VMAX : 8.8; window.HARE_GAME = game;
  V3 = V3s[game] || null; $('c3').hidden = $('c3s').hidden = true; document.body.classList.toggle('sn', SN); document.title = TP ? MODS[game].title : SN ? 'Snooker' : 'Hare and Hounds'; document.querySelectorAll('[data-g]').forEach(e => e.toggleAttribute('hidden', e.dataset.g !== game)); }
const gameOf = s => s && byRule(s.rule) ? byRule(s.rule) : s && s.rule === 'sn' ? 'snooker' : 'pool', deal = (first, rule, reds) => rule === 'tp' ? Tape.fresh(first, opt.sys, opt.rounds) : byRule(rule) ? MODS[byRule(rule)].m().fresh(first, opt) : rule === 'sn' ? Snooker.fresh(first, 0, 0, 'sn', reds) : Engine.fresh(first, 0, 0, rule), myRule = () => TP ? MODS[game].rule : SN ? 'sn' : opt.rule, saveKey = () => TP ? 'save.'+MODS[game].rule : SN ? 'save.sn' : 'save';
let V3 = null; const V3s = {}, C3 = () => $(SN ? 'c3s' : 'c3');
const store = { get(k, d) { try { const v = JSON.parse(localStorage.getItem((window.HARE_NS || '')+'hare.'+k)); return v === null ? d : v; } catch { return d; } }, set(k, v) { try { localStorage.setItem((window.HARE_NS || '')+'hare.'+k, JSON.stringify(v)); } catch {} } };
const opt = Object.assign({ level: 'medium', sound: true, guide: true, nick: '', rule: 'bb', reds: 15, sys: 'm', rounds: 6, world: -1, holes: 9, view: 'top', eye: .42 }, store.get('opt', {}));
const saveOpt = () => store.set('opt', opt);
let pid = store.get('pid', ''); if (!pid) { pid = Math.random().toString(36).slice(2, 12); store.set('pid', pid); }

/* ---------- state ---------- */
let mode = '', S = null, names = ['You', 'Computer'], phase = 'idle';   // aim | run | think | over
let cpu = opt.level, mid = '';   // computer level and league match id for the game in progress
let ang = -Math.PI/2, power = 0, spin = [0, 0], cue = [0, 0], balls = [], pending = null, runId = 0, anim = { pull: 0, strike: 0 }, drops = [];
const net = { room: null, t: '', seat: 0, opp: '', oppPeer: null, oppU: '', inv: '', invName: '', since: 0, open: false, want: '', last: null, endN: 0, endAt: 0, again: 0 };
const NOCHAT = () => ({ log: [], out: [], ci: 0, seen: 0, unread: 0 }); let talk = NOCHAT();
const mine = () => mode === 'pass' || (mode === 'ai' ? S.turn === 0 : S.turn === net.seat);
const canPlay = () => S && phase === 'aim' && mine();

/* ---------- sound ---------- */
let ac = null, noiseBuf;
function audio() { if (ac || !(opt.sound || musicOn())) { ac && ac.state !== 'running' && !document.hidden && ac.resume().catch(() => {}); music(); return; }
  try { ac = new (window.AudioContext || webkitAudioContext)(); noiseBuf = ac.createBuffer(1, ac.sampleRate*.2, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random()*2-1; loadBanter(); music(); } catch {} }
function blip(f, dur, vol, noise, lp) { if (!ac || !opt.sound || vol < .004) return; const t = ac.currentTime, g = ac.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t+dur); g.connect(ac.destination);
  if (f) { const o = ac.createOscillator(); o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f*.7, t+dur); o.connect(g); o.start(t); o.stop(t+dur); }
  if (noise) { const n = ac.createBufferSource(), q = ac.createBiquadFilter(); n.buffer = noiseBuf; q.type = 'lowpass'; q.frequency.value = lp; n.connect(q); q.connect(g); n.start(t); n.stop(t+dur); } }
const snd = { hit: v => { v = Math.min(1, v/3); blip(2100+Math.random()*250, .045, .3*v, 0); blip(0, .02, .3*v, 1, 6000); }, wall: v => blip(110, .1, .22*Math.min(1, v/3), 1, 420), pot: () => { blip(150, .16, .3, 1, 500); setTimeout(() => blip(95, .22, .2, 1, 300), 120); }, cue: v => { blip(700, .04, .12+.12*v, 1, 2500); } };
/* background music for matches: one tune that loops without a gap, with its own on and off button. The file has half a second of overlap at each end */
const TUNE = [.5, 101.0526316], musicOn = () => opt.music !== false;
let tune = null, tuneSrc = null, tuneGain = null;
function music() { const want = musicOn() && !!mode && !!ac; if (!want) { if (tuneSrc) { const n = tuneSrc, g = tuneGain.gain, t = ac.currentTime; tuneSrc = null; g.cancelScheduledValues(t); g.setTargetAtTime(0, t, .15); try { n.stop(t+.9); } catch {} } return; }
  if (tuneSrc || tune === 'wait') return; if (!tune) { tune = 'wait'; fetch('music.mp3').then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(b => new Promise((ok, no) => ac.decodeAudioData(b, ok, no))).then(b => { tune = b; music(); }).catch(() => tune = null); return; }
  const n = ac.createBufferSource(), g = ac.createGain(), t = ac.currentTime; n.buffer = tune; n.loop = true; n.loopStart = TUNE[0]; n.loopEnd = TUNE[0]+TUNE[1]; g.gain.setValueAtTime(0, t); g.gain.setTargetAtTime(LOUD, t, .8); n.connect(g); g.connect(ac.destination); n.start(0, TUNE[0]); tuneSrc = n; tuneGain = g; }
const LOUD = .16, duck = s => { if (!tuneSrc) return; const g = tuneGain.gain, t = ac.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(LOUD*.35, t, .08); g.setTargetAtTime(LOUD, t+s, .5); };   // the music dips while someone is shouting
document.addEventListener('visibilitychange', () => { if (!ac) return; if (document.hidden) ac.suspend().catch(() => {}); else ac.resume().catch(() => {}); });   // no music from a locked phone or another app
/* pub banter: crowd noises at the end of a frame, and a comment on very good or very bad shots. One sound file; each clip is [start, length] in seconds */
const CLIPS = {"win":[[0.25,3.9],[4.4,3.9],[8.55,3.9]],"lose":[[12.7,3.0],[15.95,3.0],[19.2,3.0]],"good":[[45.378,1.376],[47.003,1.551],[48.804,2.55],[51.604,2.356],[54.21,0.682],[55.142,0.709],[56.101,0.839],[57.19,1.02],[58.459,1.473],[60.182,1.484],[61.916,0.88],[63.046,1.403],[64.699,1.081],[66.03,1.174]],"bad":[[22.45,1.111],[23.811,1.641],[25.702,0.732],[26.684,0.826],[27.76,1.232],[29.242,1.089],[30.582,1.309],[32.141,1.464],[33.854,1.51],[35.614,1.751],[37.615,1.457],[39.322,1.619],[41.191,1.517],[42.958,2.169]],"push":[[67.454,1.542],[69.246,1.799]]};
let banter = null, talking = null, lastClip = '', sayT = 0, cheered = -1;
function loadBanter() { if (banter || !ac || !opt.sound || opt.banter === false) return; banter = 'wait'; fetch('banter.mp3').then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(b => new Promise((ok, no) => ac.decodeAudioData(b, ok, no))).then(b => banter = b).catch(() => banter = null); }
function hush() { clearTimeout(sayT); if (talking) { try { talking.stop(); } catch {} talking = null; } }
function shout(kind, seed) { if (!ac || !opt.sound || opt.banter === false) return; if (!banter || banter === 'wait') { loadBanter(); return; }
  const l = CLIPS[kind]; let i = Math.floor((seed === undefined ? Math.random() : seed)*l.length) % l.length; if (kind+i === lastClip) i = (i+1) % l.length; lastClip = kind+i; hush();
  const n = ac.createBufferSource(), g = ac.createGain(); n.buffer = banter; g.gain.value = .95; n.connect(g); g.connect(ac.destination); n.start(0, l[i][0]-.05, l[i][1]+.12); duck(l[i][1]); talking = n; n.onended = () => { if (talking === n) talking = null; }; }
// both phones work out the same comment, because it comes from where the balls finish
const seedOf = to => { let h = 7; for (const b of to.b) if (b) h = (h*31+Math.round(b[0]*1e5)*7+Math.round(b[1]*1e5)) % 1000003; return (h*7919 % 10007)/10007; };
function comment(from, sh, to) { clearTimeout(sayT); const id = runId, by = names[from.turn] === 'You' ? opt.nick : names[from.turn], j = /^paul\b/i.test((by || '').trim()) && E.tight(from, sh) ? { k: 'push', t: .12 } : E.judge(from, sh, to); if (j) sayT = setTimeout(() => { if (id === runId || phase !== 'run') shout(j.k, seedOf(to)); }, 140+j.t*1000); }
let lastHit = 0;
function onEvent(k, a, b, v) { const n = performance.now(); if (k === 'hit') { if (n-lastHit > 14) { lastHit = n; snd.hit(v); } } else if (k === 'wall') snd.wall(v); else { snd.pot(); drops.push({ i: a.i, x: a.x, y: a.y, p: E.POCKETS[a.pk], t: n }); } }

/* ---------- drawing (millimetres) ---------- */
const cv = $('cv'), cx = cv.getContext('2d');
let k = .3, ox = 0, oy = 0, wide = false, dpr = 1, table = null, sprites = [];
function fit() { const r = cv.getBoundingClientRect(); if (!r.width || !r.height) return; dpr = Math.min(3, devicePixelRatio || 1); cv.width = r.width*dpr; cv.height = r.height*dpr;
  wide = r.width > r.height*1.15; const a = WM+2*RAIL+8, b = LM+2*RAIL+8, tw = wide ? b : a, th = wide ? a : b;
  k = Math.min(cv.width/tw, cv.height/th); ox = (cv.width-(wide ? LM : WM)*k)/2; oy = (cv.height-(wide ? WM : LM)*k)/2; paintTable(); paintBalls(); }
const xf = c => wide ? c.setTransform(0, k, -k, 0, ox+LM*k, oy) : c.setTransform(k, 0, 0, k, ox, oy);
function toWorld(e) { const r = cv.getBoundingClientRect(), x = ((e.clientX-r.left)*dpr-ox)/k/1000, y = ((e.clientY-r.top)*dpr-oy)/k/1000; return wide ? [y, L-x] : [x, y]; }
function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x+r, y); c.arcTo(x+w, y, x+w, y+h, r); c.arcTo(x+w, y+h, x, y+h, r); c.arcTo(x, y+h, x, y, r); c.arcTo(x, y, x+w, y, r); c.closePath(); }
function cushionPath(c, a, b, r1, r2) { // along +y with its face at x=0, from a to b; cushion lies at x<0
  c.beginPath(); c.moveTo(-CU-4, a-r1); c.lineTo(-r1, a-r1); c.arc(-r1, a, r1, -Math.PI/2, 0); c.lineTo(0, b); c.arc(-r2, b, r2, 0, Math.PI/2); c.lineTo(-CU-4, b+r2); c.closePath(); }
function paintTable() {
  table = document.createElement('canvas'); table.width = cv.width; table.height = cv.height; const c = table.getContext('2d'); xf(c);
  c.save(); c.shadowColor = '#000b'; c.shadowBlur = 60*k; c.shadowOffsetY = 18*k; rr(c, -RAIL, -RAIL, WM+2*RAIL, LM+2*RAIL, 62); c.fillStyle = '#3b170c'; c.fill(); c.restore();
  // mahogany
  c.save(); rr(c, -RAIL, -RAIL, WM+2*RAIL, LM+2*RAIL, 62); c.clip();
  let g = c.createLinearGradient(-RAIL, 0, WM+RAIL, 0); [[0,'#7a3a1d'],[.04,'#5a2612'],[.5,'#6b2f17'],[.96,'#4c1f0f'],[1,'#32130a']].forEach(s => g.addColorStop(...s)); c.fillStyle = g; c.fillRect(-RAIL, -RAIL, WM+2*RAIL, LM+2*RAIL);
  for (let i = 0; i < 260; i++) { c.strokeStyle = i%3 ? '#2a0e0626' : '#b8683a22'; c.lineWidth = .8+Math.random()*2.5; const s = i%2, x = s ? -RAIL+Math.random()*70 : WM+40+Math.random()*70, y = -RAIL+Math.random()*(LM+RAIL), l = 150+Math.random()*500; c.beginPath(); c.moveTo(x, y); c.bezierCurveTo(x+6, y+l/3, x-6, y+l*.66, x+3, y+l); c.stroke(); }
  c.fillStyle = '#6b2f17'; for (const y of [-RAIL, LM+CU]) { c.fillRect(-CU, y, WM+2*CU, RAIL-CU); for (let i = 0; i < 40; i++) { c.strokeStyle = i%3 ? '#2a0e0630' : '#b8683a28'; c.lineWidth = 1+Math.random()*2; const yy = y+Math.random()*(RAIL-CU), x = Math.random()*WM*.7; c.beginPath(); c.moveTo(x, yy); c.lineTo(x+150+Math.random()*300, yy+2); c.stroke(); } }
  c.restore();
  rr(c, -RAIL+5, -RAIL+5, WM+2*RAIL-10, LM+2*RAIL-10, 57); c.strokeStyle = '#e0935a55'; c.lineWidth = 4; c.stroke();
  // cloth
  c.fillStyle = SN ? '#17763a' : '#157a45'; c.fillRect(-CU-3, -CU-3, WM+2*CU+6, LM+2*CU+6);
  g = c.createRadialGradient(WM/2, LM*.45, 100, WM/2, LM*.5, LM*.72); g.addColorStop(0, '#3fae6a77'); g.addColorStop(.55, '#1a804a00'); g.addColorStop(1, '#03281677'); c.fillStyle = g; c.fillRect(-CU, -CU, WM+2*CU, LM+2*CU);
  const n = document.createElement('canvas'); n.width = n.height = 128; const nc = n.getContext('2d'), id = nc.createImageData(128, 128); for (let i = 0; i < id.data.length; i += 4) { const v = Math.random()*255; id.data[i] = id.data[i+1] = id.data[i+2] = v; id.data[i+3] = 13; } nc.putImageData(id, 0, 0);
  c.save(); c.fillStyle = c.createPattern(n, 'repeat'); c.fillRect(-CU, -CU, WM+2*CU, LM+2*CU); c.restore();
  // baulk line, D, black spot
  const by = E.BAULK*1000; c.strokeStyle = '#eaf3e4b0'; c.lineWidth = 3.2*LW; c.beginPath(); c.moveTo(0, by); c.lineTo(WM, by); c.stroke(); c.beginPath(); c.arc(WM/2, by, SN ? E.DR*1000 : 152, 0, Math.PI); c.stroke();
  c.fillStyle = '#eaf3e4c0'; for (const q of SN ? E.SPOTS.slice(2) : [E.SPOT]) { c.beginPath(); c.arc(q[0]*1000, q[1]*1000, 6*LW, 0, 7); c.fill(); }
  // pockets
  const holes = SN ? [[-22,-22,62],[WM+22,-22,62],[-52,LM/2,57],[WM+52,LM/2,57],[-22,LM+22,62],[WM+22,LM+22,62]] : [[-16,-16,56,0],[WM+16,-16,56,1],[-44,LM/2,48,2],[WM+44,LM/2,48,3],[-16,LM+16,56,4],[WM+16,LM+16,56,5]];
  for (const [x, y, r] of holes) { c.beginPath(); c.arc(x, y, r+9, 0, 7); c.fillStyle = '#1c0b06'; c.fill(); }
  for (const [x, y, r] of holes) { g = c.createRadialGradient(x, y, 4, x, y, r); g.addColorStop(0, '#000'); g.addColorStop(.8, '#070404'); g.addColorStop(1, '#20140e'); c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = g; c.fill(); }
  // cushions: [transform, from, to, jaw radii]
  const cc = E.CC*1000, cm = E.CM*1000, rj = E.RJ*1000, rm = E.RM*1000;
  const list = [[1,0,0,1,0,0,cc,LM/2-cm,rj,rm],[1,0,0,1,0,0,LM/2+cm,LM-cc,rm,rj],[-1,0,0,1,WM,0,cc,LM/2-cm,rj,rm],[-1,0,0,1,WM,0,LM/2+cm,LM-cc,rm,rj],[0,1,1,0,0,0,cc,WM-cc,rj,rj],[0,-1,1,0,0,LM,cc,WM-cc,rj,rj]];
  for (const [a, b, d, e, x, y, p, q, r1, r2] of list) { c.save(); c.transform(a, b, d, e, x, y);
    c.save(); c.shadowColor = '#0008'; c.shadowBlur = 16*k; c.shadowOffsetX = 3*k; c.shadowOffsetY = 5*k; cushionPath(c, p, q, r1, r2); c.fillStyle = '#0f6036'; c.fill(); c.restore();
    c.save(); cushionPath(c, p, q, r1, r2); c.clip(); g = c.createLinearGradient(-CU, 0, 0, 0); g.addColorStop(0, '#0b4a29'); g.addColorStop(.62, '#17784566'); g.addColorStop(.8, '#2c9a5c'); g.addColorStop(1, '#0c5a31'); c.fillStyle = g; c.fillRect(-CU-5, p-60, CU+6, q-p+120); c.restore();
    c.restore(); }
  if (SN) return;
  c.save(); if (wide) { c.translate(-RAIL+34, LM/2+330); c.rotate(-Math.PI/2); } else c.translate(WM/2, -RAIL+34); c.scale(1, 1); c.fillStyle = '#d8b160'; c.font = '700 34px "Vollkorn SC",Georgia,serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('Hare & Hounds', 0, 0); c.restore();
}
const PAL = [['#ffffff','#f4efe2','#b3a88f'],['#ff6a5e','#cf1f2a','#5e0811'],['#fff0a3','#f0bb14','#8a5c04'],['#6b6b72','#17171a','#000']];
const PALS = [PAL[0], ['#ff7468','#b8141f','#4d050c'], ['#fff2a0','#edc211','#8a6404'], ['#5fd08d','#0d7a40','#023319'], ['#c98a56','#7a4420','#331705'], ['#7fb4ff','#1a53c4','#061c55'], ['#ffd3dc','#f0879f','#8a3a4f'], PAL[3]];
function paintBalls() { const Q = SN ? 3 : 1; sprites = (SN ? PALS : PAL).map((p, t) => { const r = (t ? R1 : R0)*1000*k*Q, s = Math.ceil(r*2+4), c = document.createElement('canvas'); c.width = c.height = s; const g = c.getContext('2d'); g.translate(s/2, s/2);
  if (wide) g.rotate(-Math.PI/2);
  let f = g.createRadialGradient(-r*.28, -r*.34, r*.05, 0, 0, r); f.addColorStop(0, p[0]); f.addColorStop(.42, p[1]); f.addColorStop(.8, p[1]); f.addColorStop(1, p[2]); g.beginPath(); g.arc(0, 0, r, 0, 7); g.fillStyle = f; g.fill(); return c; });
  const r = R1*1000*k*Q, s = Math.ceil(r*2+4), c = document.createElement('canvas'); c.width = c.height = s; const g = c.getContext('2d'); g.translate(s/2, s/2); if (wide) g.rotate(-Math.PI/2);
  g.beginPath(); g.arc(0, 0, r, 0, 7); g.clip(); let f = g.createRadialGradient(0, 0, r*.6, 0, 0, r); f.addColorStop(0, '#0000'); f.addColorStop(1, '#0007'); g.fillStyle = f; g.fillRect(-r, -r, 2*r, 2*r);
  g.fillStyle = '#ffffffd8'; g.beginPath(); g.ellipse(-r*.34, -r*.4, r*.2, r*.13, -.7, 0, 7); g.fill(); g.fillStyle = '#ffffff40'; g.beginPath(); g.ellipse(r*.36, r*.44, r*.26, r*.1, -.75, 0, 7); g.fill(); sprites.gloss = c; }
const orient = Array.from({ length: 22 }, () => [[1,0,0],[0,1,0],[0,0,1]]);
function roll(b, dt) { const w = [b.wx, b.wy, b.wz], m = Math.sqrt(w[0]**2+w[1]**2+w[2]**2), a = m*dt; if (a < 1e-5) return; const n = w.map(v => v/m), C = Math.cos(a), s = Math.sin(a);
  orient[b.i] = orient[b.i].map(v => { const d = (n[0]*v[0]+n[1]*v[1]+n[2]*v[2])*(1-C); return [v[0]*C+(n[1]*v[2]-n[2]*v[1])*s+n[0]*d, v[1]*C+(n[2]*v[0]-n[0]*v[2])*s+n[1]*d, v[2]*C+(n[0]*v[1]-n[1]*v[0])*s+n[2]*d]; }); }
function drawBall(i, x, y, sc, al) { const t = E.type(i), r = (t ? R1 : R0)*1000*sc; x *= 1000; y *= 1000; cx.save(); cx.globalAlpha = al; cx.translate(x, y);
  const im = (s, q) => cx.drawImage(s, -q*1.03, -q*1.03, q*2.06, q*2.06); im(sprites[t], r);
  if (t === 0 || (t === 3 && !SN)) { const O = orient[i]; cx.beginPath(); cx.arc(0, 0, r, 0, 7); cx.clip();
    for (const s of t ? [1, -1] : [1, -1]) for (const ax of t ? [2] : [0, 1, 2]) { const z = O[ax]; if (z[2]*s < .02) continue; const u = O[(ax+1)%3], v = O[(ax+2)%3];
      cx.save(); cx.transform(u[0]*s, u[1]*s, v[0], v[1], z[0]*s*r*(t ? .87 : .97), z[1]*s*r*(t ? .87 : .97)); cx.beginPath(); cx.arc(0, 0, r*(t ? .5 : .11), 0, 7); cx.fillStyle = t ? '#f7f3e8' : '#c9202b'; cx.fill();
      if (t) { cx.fillStyle = '#111'; cx.font = '700 '+(r*.8)+'px Cabin,sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText('8', 0, r*.05); } cx.restore(); } }
  im(sprites.gloss, r); cx.restore(); }
function predict(dx, dy) { const c = cue; let best = 9, hit = null;
  for (let i = 1; i < N; i++) { const b = S.b[i]; if (!b) continue; const ex = b[0]-c[0], ey = b[1]-c[1], p = ex*dx+ey*dy, q2 = ex*ex+ey*ey-p*p, q = R0+R1; if (p <= 0 || q2 >= q*q) continue; const t = p-Math.sqrt(q*q-q2); if (t < best) { best = t; hit = i; } }
  const wx = dx > 0 ? (W-R0-c[0])/dx : dx < 0 ? (R0-c[0])/dx : 9, wy = dy > 0 ? (L-R0-c[1])/dy : dy < 0 ? (R0-c[1])/dy : 9, w = Math.min(wx, wy); if (w < best) { best = w; hit = null; } return { d: Math.max(0, best), hit }; }
// Where the white starts to go after contact, from the real physics at the chosen spin and power.
let afterKey = '', afterPath = [], afterObj = null;   // afterObj: which way the object ball really sets off, thrown slightly by the contact. Over a snooker table that matters
function after() { const key = [S.n, ang, cue, spin, power].join(); if (key === afterKey) return afterPath; afterKey = key; afterPath = []; afterObj = null;
  const b = S.b.slice(), v = toV(power || .4); b[0] = cue; const bs = E.load(b), c = bs[0]; E.strike(c, { vx: Math.cos(ang)*v, vy: Math.sin(ang)*v, side: spin[0], top: spin[1] });
  let hits = 0, far = 0, x = 0, y = 0; const ev = (k, a, b) => { if (a.i === 0) hits++; if (k === 'hit' && a.i === 0 && !afterObj) { const m = Math.hypot(b.vx, b.vy) || 1; afterObj = [b.vx/m, b.vy/m]; } };
  for (let i = 0; i < 4000 && c.on && hits < 2 && far < .3; i++) { if (!E.step(bs, ev)) break; if (!hits) continue; if (afterPath.length) far += Math.hypot(c.x-x, c.y-y); x = c.x; y = c.y; if (i % 6 === 0 || !afterPath.length) afterPath.push([x, y]); }
  return afterPath; }
function draw(now) {
  cx.setTransform(1, 0, 0, 1, 0, 0); cx.clearRect(0, 0, cv.width, cv.height); if (!S || !table) return; cx.drawImage(table, 0, 0); drops = drops.filter(d => now-d.t < 260); xf(cx); scene(now); if (SN) loupe(now); }
// snooker balls are tiny on a phone, so a round magnifier shows the contact up close, in whichever corner is out of the way
let spot = -1, lens = null;   // lens: where the magnifier is drawn now, or null. opt.lens: where the player last dragged it
const keepIn = ([x, y], m) => [Math.max(m, Math.min(cv.width-m, x)), Math.max(m, Math.min(cv.height-m, y))];
function loupe(now) { lens = null; const placing = drag && drag.place; if (!canPlay() || !(opt.guide || placing)) return; const dx = Math.cos(ang), dy = Math.sin(ang), p = predict(dx, dy); if (!p.hit && !placing) return; const z = 3.3, r = Math.min(66*dpr, cv.width*.24), b = p.hit && S.b[p.hit], g = placing ? cue : [(cue[0]+dx*p.d+b[0])/2, (cue[1]+dy*p.d+b[1])/2], dev = q => wide ? [ox+LM*k-q[1]*1000*k, oy+q[0]*1000*k] : [ox+q[0]*1000*k, oy+q[1]*1000*k], m = r+4*dpr, at = [[0, .27], [WM, .27], [0, .73], [WM, .73]].map(([x, f]) => keepIn(dev([x/1000, L*f]), m));
  const A = dev(cue), B = dev(g), ux = B[0]-A[0], uy = B[1]-A[1], l2 = ux*ux+uy*uy || 1, gap = c => { const t = Math.max(0, Math.min(1, ((c[0]-A[0])*ux+(c[1]-A[1])*uy)/l2)); return Math.hypot(A[0]+ux*t-c[0], A[1]+uy*t-c[1])-r; };
  if (spot < 0 || gap(at[spot]) < 14*dpr) { let bv = -1e9; at.forEach((c, i) => { const n = S.b.filter(q => q && Math.hypot(dev(q)[0]-c[0], dev(q)[1]-c[1]) < r).length, v = Math.min(gap(c), 60*dpr)-n*9*dpr; if (v > bv) { bv = v; spot = i; } }); }
  const [X, Y] = opt.lens ? keepIn([opt.lens[0]*cv.width, opt.lens[1]*cv.height], m) : at[spot], K = k*z; lens = [X, Y, r]; cx.save(); cx.setTransform(1, 0, 0, 1, 0, 0); cx.beginPath(); cx.arc(X, Y, r, 0, 7); cx.fillStyle = '#3b170c'; cx.fill(); cx.clip(); cx.setTransform(z, 0, 0, z, X-B[0]*z, Y-B[1]*z); cx.drawImage(table, 0, 0);
  const G = [g[0]*1000, g[1]*1000]; if (wide) cx.setTransform(0, K, -K, 0, X+G[1]*K, Y-G[0]*K); else cx.setTransform(K, 0, 0, K, X-G[0]*K, Y-G[1]*K); scene(now, .4); cx.restore();
  cx.setTransform(1, 0, 0, 1, 0, 0); cx.beginPath(); cx.arc(X, Y, r, 0, 7); cx.lineWidth = (drag && drag.lens ? 4 : 2.5)*dpr; cx.strokeStyle = '#c9a24f'; cx.stroke();
  const a = 7*dpr, y0 = Y+r-15*dpr; cx.lineWidth = 2*dpr; cx.strokeStyle = '#ffffffd0'; cx.lineCap = cx.lineJoin = 'round'; cx.beginPath(); for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { cx.moveTo(X, y0); cx.lineTo(X+u*a, y0+v*a); for (const w of [-1, 1]) { cx.moveTo(X+u*a, y0+v*a); cx.lineTo(X+u*a*.6+v*w*a*.4, y0+v*a*.6+u*w*a*.4); } } cx.stroke(); }   // a small four-way arrow: this can be moved
function scene(now, q = 1) { const lw = LW*q;
  const still = phase !== 'run', B = still ? S.b.map((b, i) => b && (i ? b : cue)) : balls.map(b => b.on && [b.x, b.y]);
  if (still && S.hand && canPlay()) { cx.fillStyle = S.hand === 2 ? '#ffffff0d' : '#ffffff1c'; const y0 = S.hand === 2 ? 46 : E.BAULK*1000; cx.beginPath(); if (SN) cx.arc(WM/2, y0, E.DR*1000, 0, Math.PI); else [[0,y0],[WM,y0],[WM,LM-46],[WM-46,LM],[46,LM],[0,LM-46]].forEach(q => cx.lineTo(...q)); cx.fill(); const p = 42+4*Math.sin(now/260); cx.strokeStyle = '#ffffffcc'; cx.lineWidth = 3*lw; cx.setLineDash([14, 9]); cx.beginPath(); cx.arc(cue[0]*1000, cue[1]*1000, p, 0, 7); cx.stroke(); cx.setLineDash([]); }
  for (let i = 0; i < N; i++) if (B[i]) { const x = B[i][0]*1000, y = B[i][1]*1000, sx = wide ? -9 : 7, r = 25; const g = cx.createRadialGradient(x+7, y+(wide ? -7 : 9), r*.5, x+7, y+(wide ? -7 : 9), r*1.35); g.addColorStop(0, '#00140a99'); g.addColorStop(1, '#00140a00'); cx.fillStyle = g; cx.beginPath(); cx.arc(x+7, y+(wide ? -7 : 9), r*1.35, 0, 7); cx.fill(); }
  const showCue = phase === 'aim' || phase === 'think', dx = Math.cos(ang), dy = Math.sin(ang), X = cue[0]*1000, Y = cue[1]*1000;
  if (showCue && opt.guide && phase === 'aim') { const p = predict(dx, dy), gx = X+dx*p.d*1000, gy = Y+dy*p.d*1000; cx.lineCap = 'round'; cx.strokeStyle = '#ffffffb0'; cx.lineWidth = 3*lw; cx.beginPath(); cx.moveTo(X+dx*30, Y+dy*30); cx.lineTo(gx, gy); cx.stroke(); cx.beginPath(); cx.arc(gx, gy, R0*1000, 0, 7); cx.stroke();
    if (p.hit) { const b = S.b[p.hit]; let nx = b[0]*1000-gx, ny = b[1]*1000-gy; const m = Math.hypot(nx, ny); nx /= m; ny /= m; const c = nx*dx+ny*dy; if (SN && (after(), afterObj)) [nx, ny] = afterObj; cx.lineWidth = 4*lw; cx.strokeStyle = okHit(p.hit) ? '#fff' : '#ff5a4d'; cx.beginPath(); cx.moveTo(b[0]*1000+nx*26, b[1]*1000+ny*26); cx.lineTo(b[0]*1000+nx*(40+190*LW*c), b[1]*1000+ny*(40+190*LW*c)); cx.stroke(); cx.lineWidth = 2.5*lw; cx.strokeStyle = '#ffffff80'; const q = after(); cx.beginPath(); cx.moveTo(gx, gy); q.forEach(p => cx.lineTo(p[0]*1000, p[1]*1000)); cx.stroke(); } }
  for (const d of drops) { const q = Math.max(0, (now-d.t)/260); drawBall(d.i, d.x+(d.p[0]-d.x)*q, d.y+(d.p[1]-d.y)*q, 1-.35*q, 1-q*q); }
  for (let i = 0; i < N; i++) if (B[i]) drawBall(i, B[i][0], B[i][1], 1, 1);
  if (showCue || now < anim.strike) { const back = 30+(showCue ? power*230 : 0); cx.save(); cx.translate(X, Y); cx.rotate(ang+Math.PI); cx.shadowColor = '#0009'; cx.shadowBlur = 14*k; cx.shadowOffsetX = 5*k; cx.shadowOffsetY = 12*k; cx.translate(back, 0);
    const seg = (a, b, col) => { const w = q => 5+q/1350*10; cx.beginPath(); cx.moveTo(a, -w(a)); cx.lineTo(b, -w(b)); cx.lineTo(b, w(b)); cx.lineTo(a, w(a)); cx.fillStyle = col; cx.fill(); };
    const lg = (a, b, c) => { const g = cx.createLinearGradient(0, -14, 0, 14); g.addColorStop(0, a); g.addColorStop(.4, b); g.addColorStop(1, c); return g; };
    seg(0, 1350, lg('#c99150','#f0c88a','#a86f35')); cx.shadowColor = '#0000'; seg(900, 1350, lg('#2a0f0a','#6b2f1c','#170705')); seg(880, 902, '#d8b160'); seg(8, 26, '#f2e8cc'); seg(0, 8, '#3d79b8'); cx.restore(); }
}

/* ---------- loop ---------- */
let prev = 0, acc = 0, aimT = 0;
function frame(now) { requestAnimationFrame(frame); if ($('game').hidden) return; const dt = Math.min(.05, (now-prev)/1000); prev = now;
  if (phase === 'run') { acc += dt; let go = true; while (acc >= E.DT && go) { acc -= E.DT; go = E.step(balls, onEvent); } for (const b of balls) if (b.on && (b.i === 0 || (b.i === 15 && !SN))) roll(b, dt); if (!go && !drops.length) settle(); }
  if (mode === 'net' && canPlay() && now-aimT > 110) { aimT = now; sendAim(); }
  if (V3 && opt.view === 'fp') draw3(now, dt); else draw(now); }
requestAnimationFrame(frame);

/* ---------- first-person view ---------- */
let v3load = null, shotMine = false; const loadLib = () => v3load = v3load || new Promise((ok, no) => { const s = document.createElement('script'); s.src = LIB; s.onload = ok; s.onerror = () => { v3load = null; no(); }; document.head.append(s); });
const LIB = 'three.min.js';
// looking round the table: 'orb' is where you are standing, or null for the usual view. The table's centre is the pivot
let orb = null, wasMe = false; const fingers = new Map(); let twist = null;
function setOrb(on) { if (on && !V3) return; const o = on ? orb || V3.orbit() : null; if (!!o !== !!orb) { orb = o; lookUI(); } }
function lookUI() { const b = $('bLook'); b.hidden = opt.view !== 'fp'; b.classList.toggle('on', !!orb); b.setAttribute('aria-pressed', !!orb); b.lastElementChild.textContent = orb ? canPlay() ? 'Back to shot' : 'Reset view' : 'Look round'; }
function draw3(now, dt) { if (!S) return; if (canPlay() !== wasMe) { wasMe = !wasMe; if (wasMe) { setOrb(false); twist = null; } lookUI(); } /* back behind the white when it is your shot */ const still = phase !== 'run', B = still ? S.b.map((b, i) => b && (i ? b : cue)) : balls.map(b => b.on && [b.x, b.y]), me = canPlay(), showCue = phase === 'aim' || phase === 'think' || now < anim.strike;
  drops = drops.filter(d => now-d.t < 260); let guide = null;
  if (opt.guide && phase === 'aim') { const dx = Math.cos(ang), dy = Math.sin(ang), p = predict(dx, dy), g = [cue[0]+dx*p.d, cue[1]+dy*p.d]; guide = { key: opt.guide, from: [cue[0]+dx*.03, cue[1]+dy*.03], ghost: g };
    if (p.hit) { const b = S.b[p.hit]; let nx = b[0]-g[0], ny = b[1]-g[1]; const m = Math.hypot(nx, ny); nx /= m; ny /= m; const c = nx*dx+ny*dy; if (SN && (after(), afterObj)) [nx, ny] = afterObj; guide.obj = [[b[0]+nx*.026, b[1]+ny*.026], [b[0]+nx*(.04+.19*LW*c), b[1]+ny*(.04+.19*LW*c)]]; guide.ok = okHit(p.hit); guide.after = [g, ...after()]; } }
  V3.render({ now, phase, mine: me, was: shotMine, ang, cue, power, spin, pull: showCue && phase !== 'run' ? power : 0, showCue, balls: B, drops, orient, guide, hand: me && still ? S.hand : 0, sig: S.n, eye: opt.eye, hold: !!drag3, placing: !!(drag3 && drag3.place), orb, board: SN ? { n: names, p: S.pts, f: S.score, b: S.brk, t: S.turn } : null, still: matchMedia('(prefers-reduced-motion:reduce)').matches }, dt); }
function viewUI() { const fp = opt.view === 'fp'; $('bView').firstElementChild.innerHTML = fp ? '<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M7 12h10"/>' : '<path d="M8 6h8l5 13H3z"/><path d="M5.6 12.500h12.800"/>'; $('bView').lastElementChild.textContent = fp ? 'Top' : '3D'; $('bView').setAttribute('aria-label', fp ? 'Switch to table-top view' : 'Switch to first-person view'); $('bView2').textContent = 'View: '+(fp ? '3D' : 'table-top'); lookUI(); }
const tilt = () => { const c = Math.cos(.9), s = Math.sin(.9); orient[15] = opt.view === 'fp' ? [[1,0,0],[0,c,-s],[0,s,c]] : [[1,0,0],[0,1,0],[0,0,1]]; };   // turn the 8 to face the player
async function setView(v) { if (v === 'fp') { $('bView').disabled = true; $('bView').lastElementChild.textContent = '…';
    try { if (!V3) { await loadLib(); C3().hidden = false; V3 = V3s[game] = SN ? new Hall3D(C3()) : new View3D(C3()); } }
    catch (e) { v = 'top'; V3 = V3s[game] = null; C3().hidden = true; setTimeout(() => { $('say').textContent = 'The 3D view could not load on this phone, so here is the table-top view.'; }); } $('bView').disabled = false; }
  opt.view = v; saveOpt(); C3().hidden = v !== 'fp'; $('cv').hidden = v === 'fp'; orb = null; if (v === 'fp') { V3.snap = true; V3.resize(); } else fit(); if (S && !S.broke) tilt(); viewUI(); }
for (const id of ['c3', 'c3s']) $(id).addEventListener('webglcontextlost', e => { e.preventDefault(); const g = id === 'c3s' ? 'snooker' : 'pool', c = $(id), n = c.cloneNode(); V3s[g] = null; c.replaceWith(n); bind3(n); if (g === game) { V3 = null; if (mode) setView('top'); } });
let drag3 = null;
const grip = () => { const p = [...fingers.values()], n = p.length; return { n, x: p.reduce((a, q) => a+q[0], 0)/n, y: p.reduce((a, q) => a+q[1], 0)/n, d: n > 1 ? Math.hypot(p[0][0]-p[1][0], p[0][1]-p[1][1]) : 0 }; };
function bind3(c) { fingers.clear(); twist = null; c.addEventListener('pointerdown', e => { audio(); $('spinP').hidden = true; if (!V3) return; c.setPointerCapture(e.pointerId); fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (fingers.size > 1 || !canPlay() || orb || e.button === 2) { drag3 = null; if (fingers.size > 1 || e.button === 2) setOrb(true); twist = grip(); return; } const p = V3.pick(e); drag3 = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, axis: '', place: S.hand && p && Math.hypot(p[0]-cue[0], p[1]-cue[1]) < (SN ? .12 : .085), eye: opt.eye }; });
  c.addEventListener('pointermove', e => { if (fingers.has(e.pointerId)) fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (twist && V3) { const g = grip(); if (g.n !== twist.n) { twist = g; return; } const dx = g.x-twist.x, dy = g.y-twist.y; if (!orb) { if (Math.hypot(dx, dy) < 6) return; setOrb(true); twist = g; return; } orb.az -= dx*.0065; orb.el += dy*.0045; if (g.n > 1 && g.d > 20 && twist.d > 20) orb.r *= twist.d/g.d; V3.keep(orb); twist = g; return; }
    const d = drag3; if (!d || !canPlay()) return; const dx = e.clientX-d.x, dy = e.clientY-d.y;
    if (d.place) { d.axis = 'p'; const p = V3.pick(e); if (p) placeWhite(p); return; }
    if (!d.axis && Math.hypot(e.clientX-d.sx, e.clientY-d.sy) > 6) { d.axis = Math.abs(e.clientX-d.sx) >= Math.abs(e.clientY-d.sy)*.8 ? 'x' : 'y'; d.x = e.clientX; d.y = e.clientY; return; }
    if (d.axis === 'x') ang += dx*(SN ? .0019 : .0028); else if (d.axis === 'y') opt.eye = Math.max(0, Math.min(1, opt.eye+dy*.0035)); if (d.axis) { d.x = e.clientX; d.y = e.clientY; } });
  const lift = e => { fingers.delete(e.pointerId); if (twist) twist = fingers.size ? grip() : null; };
  c.addEventListener('contextmenu', e => e.preventDefault()); c.addEventListener('wheel', e => { if (!V3) return; e.preventDefault(); setOrb(true); orb.r *= Math.exp(e.deltaY*.001); V3.keep(orb); }, { passive: false });
  c.addEventListener('pointerup', e => { lift(e); const d = drag3; drag3 = null; if (!d) return; if (d.axis === 'y') saveOpt(); if (!d.axis && canPlay()) { const i = V3.ballAt(e, S.b.map((b, i) => i && b)); if (i > 0) ang = Math.atan2(S.b[i][1]-cue[1], S.b[i][0]-cue[0]); } });
  c.addEventListener('pointercancel', e => { lift(e); drag3 = null; }); new ResizeObserver(() => V3 && !c.hidden && V3.resize()).observe(c); }
bind3($('c3')); bind3($('c3s')); $('bLook').onclick = () => { if (V3) setOrb(!orb); }; $('bView').onclick = $('bView2').onclick = () => { setView(opt.view === 'fp' ? 'top' : 'fp'); };

/* ---------- game flow ---------- */
const WHY = { inoff: 'in-off', miss: 'missed everything', wrong: 'hit the wrong ball first', theirs: "only potted the other colour", cushion: 'no pot and no cushion', break: 'weak break', potwrong: 'potted the wrong ball' };
const COL = ['', 'reds', 'yellows'], CNAME = ['a colour', 'a red', 'the yellow', 'the green', 'the brown', 'the blue', 'the pink', 'the black'];
// Sudoku is a page of its own shown inside this one, so invites can come up over it
const Sudoku = { open: false, playing: false, show() { this.open = true; const f = $('sudoku'); f.hidden = false; if (!f.firstChild) { const e = document.createElement('iframe'); e.src = 'sudoku.html'; e.title = 'Sudoku'; f.append(e); } else window.HARE_SUDOKU(this.playing); }, close() { if (!this.open) return; this.open = false; $('sudoku').hidden = true; shell.busy(false); hold(); } };
window.HARE_SUDOKU = (on, c) => { if (c) $('sudoku').style.background = c; const was = Sudoku.playing; Sudoku.playing = on; if (Sudoku.open && (on || was)) pres({ solo: on ? 4 : null }); if (!on) due(); }; window.HARE_HOME = () => visit('');
const hold = () => { try { const w = $('sudoku').firstChild; w && w.contentWindow.HARE_HOLD(!Sudoku.open || !!document.querySelector('dialog[open]')); } catch {} }; setInterval(hold, 500);
const solo = () => BigWheels.driving || BigSlopes.driving || Sudoku.open && Sudoku.playing; window.HARE_BUSY = solo;
function begin(m, s, nm) { BigWheels.close(); BigSlopes.close(); Sudoku.close(); shutMods(); setGame(gameOf(s)); if (where() !== game) history.pushState(null, '', '#'+game); spot = -1; hush(); cheered = s.n; mode = m; if (m !== 'net') { if (net.open || net.want) quitTable(); pres({ solo: m === 'ai' ? 1 : 2 }); } else pres({ solo: null }); names = nm; S = s; power = 0; spin = [0, 0]; pending = null; $('menu').hidden = $('home').hidden = true; $('game').hidden = false; if (TP) $('game').hidden = true; document.querySelectorAll('dialog[open]').forEach(d => d.close()); if (TP) { phase = 'tape'; chatShut(); music(); if (m === 'net') save(); return tapeOn(); } if (opt.view === 'fp') setView('fp'); else fit(); tilt(); phase = 'aim'; chatShut(); drawLog(); music(); ready(); }
function ready() { runId++; cue = S.b[0].slice(); power = 0; spin = [0, 0]; showSpin(); const t = target(); ang = Math.atan2(t[1]-cue[1], t[0]-cue[0]); if (wide === false && !S.broke && !SN) ang = -Math.PI/2; phase = S.won >= 0 ? 'over' : 'aim'; hud(); save(); setPow(0);
  if (S.won >= 0) return finish(); $('over').hidden = true; if (mode === 'net' && !S.broke && $('dLeague').open) $('dLeague').close();
  if (mode === 'ai' && S.turn === 1) computer(); }
const okHit = i => E.isOn(S, i) && (SN || E.type(i) !== 3 || good(i)), good = i => { if (SN) return E.isOn(S, i); const g = S.g[S.turn], t = E.type(i); return g ? (E.left(S, g) ? t === g : t === 3) : t !== 3; };   // a ball worth potting
function target() { if (SN && !S.broke) { const q = S.b[S.reds]; return [q[0]+.03, q[1]]; } let d = 9, r = [W/2, L/4]; for (let i = 1; i < N; i++) if (S.b[i] && good(i)) { const q = Math.hypot(S.b[i][0]-S.b[0][0], S.b[i][1]-S.b[0][1]); if (q < d) { d = q; r = S.b[i]; } } return S.broke ? r : [W/2, L/4]; }
async function computer() { const id = runId; phase = 'think'; hud(); const t0 = performance.now(); let sh;
  sh = await E.think(S, cpu, () => new Promise(r => setTimeout(r))); if (id !== runId) return;
  cue = [sh.cx, sh.cy]; const a1 = Math.atan2(sh.vy, sh.vx), a0 = ang, da = Math.atan2(Math.sin(a1-a0), Math.cos(a1-a0)), pw = toPow(Math.hypot(sh.vx, sh.vy)), T = performance.now(), wait = Math.max(500, 1100-(T-t0));
  await new Promise(done => { const go = () => { if (id !== runId) return done(); const q = (performance.now()-T)/wait; if (q >= 1.35) return done(); const e = Math.min(1, q); ang = a0+da*e*e*(3-2*e); power = Math.max(0, (q-1)/.35)*pw; requestAnimationFrame(go); }; go(); });
  if (id === runId) play(sh); }
const toV = p => .15+Math.pow(p, 1.9)*(VMAX-.15), toPow = v => Math.min(1, Math.pow(Math.max(0, v-.15)/(VMAX-.15), 1/1.9));
function play(sh, to) { const from = S; to = to || E.resolve(S, sh); if (mode === 'net' && mine()) publish({ from, shot: sh, to });
  shotMine = mode === 'pass' || mine(); pending = to; cue = [sh.cx, sh.cy]; ang = Math.atan2(sh.vy, sh.vx); const b = S.b.slice(); b[0] = cue; balls = E.load(b); E.strike(balls[0], sh); acc = 0; drops = []; power = 0; anim.strike = performance.now()+140; phase = 'run'; snd.cue(toPow(Math.hypot(sh.vx, sh.vy))); comment(from, sh, to); $('spinP').hidden = true; hud(); if (mode !== 'net') store.set(saveKey(), { mode, S: to, names, cpu, mid }); }
function shoot() { if (!canPlay() || power < .03) { setPow(0); return; } const v = toV(power); play({ cx: cue[0], cy: cue[1], vx: Math.cos(ang)*v, vy: Math.sin(ang)*v, side: spin[0], top: spin[1] }); setPow(0); }
function settle() { S = pending; pending = null; ready(); if (mode === 'net') pull(); }
function finish() { if (mode === 'net' || (mode === 'ai' && mid)) record(); const w = S.won, you = mode === 'pass' ? -1 : mode === 'ai' ? 0 : net.seat, o = $('over'); o.hidden = false; if (cheered !== S.n) { cheered = S.n; shout(you < 0 || w === you ? 'win' : 'lose'); }
  o.querySelector('h2').textContent = w === you ? 'You win the frame' : names[w]+(names[w] === 'You' ? ' win' : ' wins')+' the frame';
  const who = w => w === you ? 'You' : names[w];
  o.querySelector('p').textContent = SN ? (S.why === 'concede' ? who(1-w)+' conceded. ' : '')+S.pts[w]+'–'+S.pts[1-w]+' on points. '+(Math.max(...S.hi) > 7 ? 'Best break: '+Math.max(...S.hi)+' by '+(S.hi[0] === S.hi[1] ? 'both of you' : who(S.hi[0] > S.hi[1] ? 0 : 1).replace('You', 'you'))+'.' : '') : { win: who(w)+' cleared up and potted the black.', blackearly: who(1-w)+' potted the black too early.', blackfoul: who(1-w)+' fouled while potting the black.', concede: who(1-w)+' conceded.' }[S.why] || ''; overLine(); $('ovC').hidden = $('ovA').hidden = mode !== 'net'; $('bNext').hidden = $('bNext').disabled = false; $('bNext').textContent = mode === 'net' ? 'Play again' : 'Next frame';
  if (mode === 'net') { if (net.endN !== S.n) Object.assign(net, { endN: S.n, endAt: Date.now()+REST, again: 0, asked: false, leftAt: 0 }); save(); rest(); } if (owed && mode !== 'net') { toast('Joining '+owed.nm+' in a moment\u2026'); clearTimeout(dueT); dueT = setTimeout(due, 5000); } }
// After an online frame: 30 seconds to agree on another. Both must say yes, or both go back to the main menu. Seat 0 racks up, so there is only ever one new frame.
const REST = 30000;
function rest() { if (mode !== 'net' || phase !== 'over' || !S || S.won < 0) return; const nm = names[1-net.seat], p = net.oppPeer, on = find(net.opp), yes = net.again === S.n, theirs = !!p && p.presence.again === S.n, up = !net.room.connected || net.room.connected(), left = up && !!on && on.presence.t !== net.t;
  if (yes && theirs && net.seat === 0) return nextFrame();
  net.leftAt = left ? net.leftAt || Date.now() : 0;   // they may only be reloading, so give them a few seconds
  const ms = (left ? Math.min(net.endAt, net.leftAt+5000) : net.endAt)-Date.now(), set = (e, t) => { if (e.textContent !== t) e.textContent = t; };
  if (ms <= (yes && !left ? -4000 : 0)) { const t = left ? nm+' went back to the menu.' : yes ? nm+' didn\u2019t agree to another frame.' : theirs ? 'Time is up. '+nm+' wanted another frame.' : 'Match over.'; leave(); return notice(t); }   // someone who said yes waits a moment longer, in case the answer is on its way
  if (theirs && !yes && !net.asked) { net.asked = true; blip(660, .18, .2, 0); }
  set($('ovC'), 'Main menu in '+Math.max(0, Math.ceil(ms/1000))); $('ovC').classList.toggle('low', ms < 10000);
  set($('ovA'), left ? nm+' has gone back to the menu.' : !up ? 'Reconnecting\u2026' : !on ? nm+' has dropped out.' : yes && theirs ? 'Racking up\u2026' : yes ? 'Waiting for '+nm+' to agree\u2026' : theirs ? nm+' wants to play again.' : 'You both need to agree to play again.');
  $('bNext').hidden = left; $('bNext').disabled = yes; set($('bNext'), yes ? 'You\u2019re in' : 'Play again'); }
setInterval(rest, 250);
function again() { if (mode !== 'net') return nextFrame(); if (S.won < 0 || net.again === S.n || Date.now() > net.endAt) return; net.again = S.n; pres({ again: S.n }); rest(); }
function nextFrame() { if (S.won < 0) return; const s = E.fresh(1-S.breaker, S.score, S.n+1, S.rule, S.reds); if (mode === 'net') publish({ from: null, shot: null, to: s }); S = s; ready(); }
// snooker: points, current break and the ball on, instead of a row of pots
function hudSn() { const chip = `<i class="b${S.free ? 9 : S.on}"></i>`; for (const p of [0, 1]) { const e = $('p'+p), on = S.won < 0 && S.turn === p; e.classList.toggle('go', on); e.firstChild.textContent = names[p]; e.lastChild.innerHTML = '<b>'+S.pts[p]+'</b>'+(on ? chip+(S.brk ? '<span>Break '+S.brk+'</span>' : '') : ''); }
  $('bChat').hidden = mode !== 'net'; $('score').innerHTML = S.score[0]+'–'+S.score[1]+'<small>Frames</small>'; $('side').classList.toggle('off', !canPlay()); $('bBack').hidden = !(S.back && canPlay());
  const s = $('say'), me = mode !== 'pass' && mine(), T = names[S.turn], op = names[1-S.turn], foul = !!WHY[S.why], by = op === 'You' || (mode === 'net' && S.turn !== net.seat) ? 'You' : op; let t = '';
  if (phase === 'run') t = '\u00a0'; else if (S.won >= 0) t = 'Frame over';
  else { if (foul) t = by+' fouled: '+WHY[S.why]+'. '+S.got+' points'+(me ? ' to you. ' : ' to '+(T === 'You' ? 'you' : T)+'. '); else if (S.why === 'respot') t = 'Level, so it’s down to a respotted black. '; else if (S.why === 'back') t = me ? op+' put you back in. ' : (mode === 'pass' ? op : 'You')+' put '+T+' back in. ';
    if (!S.broke) t += me ? 'You break. Drag the white to move it in the D.' : T+' to break.';
    else if (S.free) t += me ? 'Free ball: hit any ball you like.' : T+' has a free ball.';
    else { t += me ? 'You’re on '+CNAME[S.on] : T+(foul || S.why === 'back' ? ' is on ' : ' to play, on ')+CNAME[S.on]; t += S.hand ? me ? ', white in hand in the D.' : ', white in hand.' : '.'; }
    if (phase === 'think') t = foul ? t : 'Computer is thinking…';
    if (mode === 'net' && !net.oppPeer) t = names[1-net.seat]+(peers().some(p => p.presence.id === net.opp) ? ' has left the table.' : ' has dropped out. Waiting for them to come back…'); }
  s.textContent = t; s.classList.toggle('foul', foul && phase !== 'run' && S.won < 0); }
$('bBack').onclick = () => { if (!canPlay() || !S.back) return; const to = E.putBack(S); if (mode === 'net') publish({ from: null, shot: null, to }); S = to; ready(); };
function hud() { if (SN) return hudSn(); $('bBack').hidden = true; for (const p of [0, 1]) { const e = $('p'+p); e.classList.toggle('go', S.won < 0 && S.turn === p); e.firstChild.textContent = names[p]; const g = S.g[p], n = g ? E.left(S, g) : 0; e.lastChild.innerHTML = g ? n ? `<i class="c${g}"></i>`.repeat(n)+'<i></i>'.repeat(7-n) : '<i class="c3"></i>' : ''; }
  $('bChat').hidden = mode !== 'net'; $('score').textContent = S.score[0]+'–'+S.score[1]; $('side').classList.toggle('off', !canPlay());
  const s = $('say'), T = names[S.turn], me = mode !== 'pass' && mine(), op = names[1-S.turn]; let t = '', foul = !!WHY[S.why];
  if (phase === 'run') t = '\u00a0'; else if (S.won >= 0) t = 'Frame over';
  else { if (foul) t = (op === 'You' || (mode === 'net' && S.turn !== net.seat) ? 'You fouled' : op+' fouled')+': '+WHY[S.why]+'. '; else if (S.why === 'rebreak') t = 'Weak break, so it is re-racked. '; else if (S.why === 'blackspot') t = 'Black back on its spot. '; else if (S.why === 'swap') t = (me ? op : mode === 'pass' ? op : 'You')+' potted the other colour. '; else if (S.why === 'rerack') t = 'Black on the break, so rack again. '; else if (S.why === 'groups') t = (me ? 'You are' : T+' is')+' on '+COL[S.g[S.turn]]+'. ';
    if (!S.broke) t += me ? 'You break. Drag the white to place it.' : T+' to break.';
    else if (S.hand && !S.free) t += me ? 'Drag the white anywhere'+(S.hand === 2 ? '.' : ' behind the line.') : T+' has the white in hand'+(S.hand === 2 ? '.' : ' behind the line.');
    else if (S.free) t += me ? 'Free shot, then your visit.' : T+': free shot, then a visit.';
    else if (S.why !== 'groups') { const g = S.g[S.turn], on = !g ? 'either colour' : E.left(S, g) ? COL[g] : 'the black'; t += (me ? 'Your shot, on ' : T+' to play, on ')+on+'.'; }
    if (phase === 'think') t = foul ? t : 'Computer is thinking…';
    if (mode === 'net' && !net.oppPeer) t = names[1-net.seat]+(peers().some(p => p.presence.id === net.opp) ? ' has left the table.' : ' has dropped out. Waiting for them to come back…'); }
  s.textContent = t; s.classList.toggle('foul', foul && phase !== 'run' && S.won < 0); }
// the tape measure game. What it needs from this page goes in here
function tapeOn() { const on = mode === 'net'; Mod().begin({ mode, s: S, names: on ? names : mode === 'ai' ? [opt.nick || 'You', 'Computer'] : names, seat: on ? net.seat : 0, id: on ? net.t : mid || 'pass', level: cpu, mine: on ? net.tp : null, opt, saveOpt, audio, ac: () => ac, lib: loadLib, cheer: () => shout('win', S.n+(S.seed || 0)%7),
  publish: m => { net.tp = m; pres({ tp: m }); save(); }, keep: s => { S = s; store.set(saveKey(), { mode, S, names, cpu, mid }); }, done: () => { if (owed && mode !== 'net') { toast('Joining '+owed.nm+' next'); setTimeout(() => { if (mode !== 'net') due(); }, 3500); } }, again: s => { S = s; if (on) { net.last = { from: null, shot: null, to: s }; pres({ last: net.last }); save(); } }, over: (s, skip) => { S = s; if (mode !== 'pass' && s.won >= 0 && !skip) record(); }, league: leagueLine, leave: t => { leave(); if (t) notice(t); } }); if (on) pull(); }
function save() { if (TP && mode !== 'net') return; if (mode === 'net') store.set('net', { tp: net.tp, t: net.t, seat: net.seat, opp: net.opp, oppU: net.oppU, name: names[1-net.seat], last: net.last, talk, endN: net.endN, endAt: net.endAt, at: Date.now() }); else store.set(saveKey(), { mode, S, names, cpu, mid }); }
function leave() { orb = null; hush(); runId++; phase = 'idle'; if (mode === 'net') { quitTable(); store.set('net', null); } mode = ''; music(); pres({ solo: null }); $('game').hidden = true; shutMods(); $('menu').hidden = false; menu(); lobby(); due(); if (asking) knock(); }
/* ---------- the front page, and moving between it and each game's own page. The address ends in #pool or #snooker, so the phone's back button works */
const where = () => ({ '#pool': 'pool', '#snooker': 'snooker', '#wheels': 'wheels', '#slopes': 'slopes', '#tape': 'tape', '#sudoku': 'sudoku', '#chess': 'chess', '#golf': 'golf' })[location.hash] || '';
function route() { const g = where(); if (mode) { if (g !== game) history.pushState(null, '', '#'+game); return; } const car = g === 'wheels', ski = g === 'slopes', own = car || ski || g === 'sudoku'; if (g && !own) setGame(g); $('home').hidden = !!g; $('menu').hidden = !g || own; document.body.classList.toggle('driving', car || ski); if (car) { document.title = 'Big Wheels'; BigWheels.open(shell); } else BigWheels.close(); if (ski) { document.title = 'Big Slopes'; BigSlopes.open(slopeShell); } else BigSlopes.close(); if (g === 'sudoku') { document.title = 'Sudoku'; Sudoku.show(); } else Sudoku.close(); if (g && !own) { menu(); viewUI(); $('menu').scrollTop = 0; } rowKey = ''; lobby(); }
const visit = g => { history.pushState(null, '', g ? '#'+g : location.pathname+location.search); route(); };
function home() { if ($('home').hidden) return; const n = net.room ? everyone().filter(p => !nameless(p)).length : 0; $('homeN').textContent = n ? n+(n > 1 ? ' friends' : ' friend')+' online now' : ''; for (const g of ['pool', 'snooker']) $('go-'+g).querySelector('em').hidden = !resumable(g); { let k = 0; try { const v = JSON.parse(localStorage.getItem('sudoku200')).saves; for (const i in v) if (v[i].best != null) k++; } catch {} const e = $('go-sudoku').querySelector('em'); e.hidden = !k; e.textContent = k+' solved'; } for (const g in MODS) $('go-'+g).querySelector('em').hidden = !resumable(g); const lv = BigWheels.level(store), e = $('go-wheels').querySelector('em'); e.hidden = lv < 2; e.textContent = 'Level '+lv; const sl = BigSlopes.level(store), q = $('go-slope').querySelector('em'); q.hidden = sl < 2; q.textContent = 'Course '+sl; }
$('go-pool').onclick = () => { audio(); visit('pool'); }; $('go-snooker').onclick = () => { audio(); visit('snooker'); }; $('go-sudoku').onclick = () => { audio(); visit('sudoku'); }; for (const g in MODS) $('go-'+g).onclick = () => { audio(); visit(g); }; $('go-wheels').onclick = () => { audio(); visit('wheels'); }; $('go-slope').onclick = () => { audio(); visit('slopes'); }; $('bHome').onclick = () => visit('');
// what Big Wheels borrows from this page: sound, saving, the 3D library and the player list
const shell = { store, opt, saveOpt, audio, lib: loadLib, ac: () => ac, home: () => visit(''), cheer: () => shout('win', 1), busy: on => pres({ solo: on ? 3 : null }) }, slopeShell = Object.assign({}, shell, { busy: on => pres({ solo: on ? 5 : null }) }); addEventListener('popstate', route); addEventListener('hashchange', route);

/* ---------- controls ---------- */
let drag = null;
function placeWhite(p) { if (SN) { const q = E.place(S, p[0], p[1]); if (S.b.every((b, i) => !i || !b || Math.hypot(b[0]-q[0], b[1]-q[1]) > R0+R1+.0005)) cue = q; return; } const x = Math.min(W-R0-.001, Math.max(R0+.001, p[0])), y = Math.min(L-R0-.001, Math.max(S.hand === 2 ? R0+.001 : E.BAULK+.0005, p[1])); if (S.b.every((b, i) => !i || !b || Math.hypot(b[0]-x, b[1]-y) > R0+R1+.0005)) cue = [E.rnd(x), E.rnd(y)]; }
const onCv = e => { const r = cv.getBoundingClientRect(); return [(e.clientX-r.left)*dpr, (e.clientY-r.top)*dpr]; };
cv.addEventListener('pointerdown', e => { audio(); $('spinP').hidden = true; if (!canPlay()) return; cv.setPointerCapture(e.pointerId); const [lx, ly] = onCv(e); if (SN && lens && Math.hypot(lx-lens[0], ly-lens[1]) < lens[2]) { drag = { lens: [lens[0]-lx, lens[1]-ly], sx: e.clientX, sy: e.clientY, moved: 0 }; return; }
  const p = toWorld(e); const d = Math.hypot(p[0]-cue[0], p[1]-cue[1]);
  drag = { place: S.hand && d < (SN ? .16 : .075), x: p[0], y: p[1], moved: 0, sx: e.clientX, sy: e.clientY }; });
cv.addEventListener('pointermove', e => { if (!drag || !canPlay()) return; const p = toWorld(e); drag.moved = Math.max(drag.moved, Math.hypot(e.clientX-drag.sx, e.clientY-drag.sy));
  if (drag.lens) { if (drag.moved > 4 && lens) { const [x, y] = onCv(e), q = keepIn([x+drag.lens[0], y+drag.lens[1]], lens[2]+4*dpr); opt.lens = [+(q[0]/cv.width).toFixed(4), +(q[1]/cv.height).toFixed(4)]; } return; }
  if (drag.place) placeWhite(p);
  else if (drag.moved > 4) { const a = Math.atan2(drag.y-cue[1], drag.x-cue[0]), b = Math.atan2(p[1]-cue[1], p[0]-cue[0]), d = Math.atan2(Math.sin(b-a), Math.cos(b-a)); ang += d; }
  if (drag.place || drag.moved > 4) { drag.x = p[0]; drag.y = p[1]; } });
cv.addEventListener('pointerup', e => { if (drag && drag.lens) { if (drag.moved > 4) saveOpt(); drag = null; return; } if (drag && canPlay() && !drag.place && drag.moved <= 4) { const p = toWorld(e); let q = p, m = SN ? .12 : .045; for (let i = 1; i < N; i++) { const h = S.b[i] ? Math.hypot(S.b[i][0]-p[0], S.b[i][1]-p[1]) : 9; if (h < m) { m = h; q = S.b[i]; } } ang = Math.atan2(q[1]-cue[1], q[0]-cue[0]); } drag = null; });
cv.addEventListener('pointercancel', () => drag = null);
function slider(el, start, move, end) { let on = false; el.addEventListener('pointerdown', e => { audio(); if (!canPlay()) return; setOrb(false); on = true; el.setPointerCapture(e.pointerId); start(e); }); el.addEventListener('pointermove', e => on && canPlay() && move(e)); el.addEventListener('pointerup', e => { if (on) { on = false; end && end(e); } }); el.addEventListener('pointercancel', () => { on = false; setPow(0); }); }
function setPow(p) { power = p; const e = $('pow'); e.children[0].style.height = p*100+'%'; e.children[1].style.transform = `translateY(${p*e.clientHeight*.85}px)`; e.children[2].textContent = p > .03 ? Math.round(p*100)+'%' : 'Pull to shoot'; }
let py = 0, fy = 0, fo = 0;
slider($('pow'), e => { $('spinP').hidden = true; py = e.clientY; setPow(0); }, e => setPow(Math.max(0, Math.min(1, (e.clientY-py)/Math.min(260, $('pow').clientHeight*.8)))), shoot);
slider($('fine'), e => fy = e.clientY, e => { const d = e.clientY-fy; fy = e.clientY; fo += d; ang += d*(SN ? .0005 : .0011); $('fine').style.setProperty('--o', (fo%9)+'px'); });
const spinName = () => { const [s, t] = spin, w = v => Math.abs(v) < .4 ? 'a little ' : '', v = t > .05 ? w(t)+'top' : t < -.05 ? w(t)+'back' : '', h = s > .05 ? w(s)+'right' : s < -.05 ? w(s)+'left' : '', r = [v, h].filter(Boolean).join(', '); return r ? r[0].toUpperCase()+r.slice(1) : 'No spin'; };
const showSpin = () => { document.querySelectorAll('#spinB i,#spinP i').forEach(i => { i.style.left = 50+spin[0]*25+'%'; i.style.top = 50-spin[1]*25+'%'; }); $('spinT').textContent = spinName();
  const [s, t] = spin, any = Math.hypot(s, t) > .05; $('spinL').textContent = !any ? 'Spin' : Math.abs(t) >= Math.abs(s) ? (t > 0 ? 'Top' : 'Back') : s > 0 ? 'Right' : 'Left';
  document.querySelectorAll('[data-s]').forEach(b => { const q = b.dataset.s.split(',').map(Number); b.setAttribute('aria-pressed', Math.hypot(q[0]-s, q[1]-t) < .04); }); };
document.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { if (canPlay()) { spin = b.dataset.s.split(',').map(Number); showSpin(); } });
$('spinOK').onclick = () => $('spinP').hidden = true;
$('spinB').onclick = () => $('spinP').hidden = !$('spinP').hidden;
const spinBall = document.querySelector('#spinP .ball'), spinMove = e => { const r = spinBall.getBoundingClientRect(); let x = ((e.clientX-r.left)/r.width-.5)/.25, y = -((e.clientY-r.top)/r.height-.5)/.25; const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; } if (m < .12) x = y = 0; spin = [x, y]; showSpin(); };
slider(spinBall, spinMove, spinMove);
addEventListener('keydown', e => { if (!canPlay() || document.querySelector('dialog[open]') || e.target.tagName === 'INPUT') return; const f = (e.shiftKey ? .002 : .015)*(SN ? .5 : 1), m = { ArrowLeft: () => ang -= f, ArrowRight: () => ang += f, ArrowUp: () => setPow(Math.min(1, power+.04)), ArrowDown: () => setPow(Math.max(0, power-.04)), ' ': shoot }[e.key]; if (m && !(e.key === ' ' && e.target.tagName === 'BUTTON')) { e.preventDefault(); audio(); setOrb(false); m(); } });
new ResizeObserver(fit).observe(cv); document.fonts && document.fonts.ready.then(() => { if (!$('game').hidden) fit(); });

/* ---------- online: each phone keeps its latest move in room presence, so a dropped phone catches up ---------- */
const okState = s => s && byRule(s.rule) ? MODS[byRule(s.rule)].m().okState(s) : s && [undefined, 'bb', 'int', 'sn'].includes(s.rule) && [0, 1, 2].includes(s.hand) && Number.isInteger(s.n) && Array.isArray(s.b) && s.b.length === (s.rule === 'sn' ? 22 : 16) && Array.isArray(s.b[0]) && s.b.every(p => p === 0 || (Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]))) && (s.turn === 0 || s.turn === 1) && (s.breaker === 0 || s.breaker === 1) && [s.g, s.score].every(a => Array.isArray(a) && a.length === 2 && a.every(Number.isInteger)) && s.g.every(v => v >= 0 && v < 3) && [-1, 0, 1].includes(s.won) && (s.rule !== 'sn' || Snooker.okState(s));
const okShot = s => s && ['cx','cy','vx','vy','side','top'].every(q => Number.isFinite(s[q])) && Math.hypot(s.vx, s.vy) < 10 && Math.abs(s.side) <= 1 && Math.abs(s.top) <= 1;
const nameOf = p => String(p.presence.nm || 'Friend').slice(0, 16);
const say = t => $('netMsg').textContent = t;
const pres = o => net.room && net.room.presence(o).catch(() => {});
function publish(m) { net.last = m; pres({ last: m, aim: null }); if (mode === 'net') save(); }
function sendAim() { pres({ aim: { n: S.n, a: +ang.toFixed(4), x: cue[0], y: cue[1], p: +power.toFixed(2) } }); }
const peers = () => net.room ? net.room.peers().filter(p => p.kind === 'viewer' && !p.sameTab && p.presence && p.presence.id && p.presence.id !== pid) : [];
async function connect() { if (net.room) return true; if (!window.claude || !claude.use) { say('Online play needs the published game, opened while signed in to Claude.'); return false; }
  say('Connecting…'); await Promise.race([whoami, new Promise(r => setTimeout(r, 4000))]); const r = await claude.use('room').catch(() => null); if (!r) { say('Online play is not available here. Sign in to Claude, and make sure you were invited to this game.'); return false; }
  if (net.room) return true; net.room = r; r.onPeers(onPeers, () => { net.room = null; net.oppPeer = null; say('Online connection closed. Reload the page to try again.'); if (mode === 'net') hud(); }); pres({ id: pid, nm: opt.nick || 'Friend', u: uid }); flush(); return true; }
const newest = l => l.sort((a, b) => (b.updatedAt||0)-(a.updatedAt||0))[0] || null;
const nameless = p => !p.presence.nm || p.presence.nm === 'Friend';
function onPeers() { collect(); if (mode !== 'net') seat(); else knock(); promises(); lobby(); if (mode === 'net') pull(); }
// Invites. The one who asks sets inv (whose name was tapped) and t (a match id). The other answers with want, or no. Then both go to the table.
const find = id => newest(peers().filter(p => p.presence.id === id));
const lastOk = p => p.presence.last && okState(p.presence.last.to);
let toastT = 0; const toast = t => { const e = $('toast'); e.textContent = t; e.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => e.hidden = true, 8000); };
let stick = 0; const notice = t => { say(t); if ($('menu').hidden) toast(t); stick = Date.now()+7000; setTimeout(() => { rowKey = ''; lobby(); }, 7100); };
let asking = null, askKey = '', turned = new Set(), lostAt = 0;
// "I'll join after this match": the one who said it (owed) invites back when their match ends; the one who asked (waiting) is told, and stays free meanwhile
let owed = null, dueT = 0; const waiting = new Map();
const vsCpu = () =>  (mode === 'ai' || mode === 'pass') && !!S && S.won < 0;
function due() { clearTimeout(dueT); if (!owed || mode === 'net' || !net.room) return; if (net.open || net.want || asking) { dueT = setTimeout(due, 2000); return; } const o = owed, p = find(o.id); owed = null;
  if (!p || p.presence.on) { pres({ owe: null }); return notice(o.nm+(p ? ' is in another match just now.' : ' has gone offline.')); } invite(p, o.rule, o.reds); }
function promises() { for (const [id, w] of waiting) { const p = find(id); if (!p) { w.gone = w.gone || Date.now(); if (Date.now()-w.gone > 12000) { waiting.delete(id); notice(w.nm+' has gone offline.'); } continue; } w.gone = 0; if (p.presence.owe !== pid && p.presence.inv !== pid) { waiting.delete(id); if (mode !== 'net') notice(w.nm+(p.presence.on ? ' has started another match.' : ' is free now. Tap their name to invite them.')); } } }
function seat() {
  if (net.open) { const g = find(net.inv), nm = net.invName;
    if (!g) { lostAt = lostAt || Date.now(); if (Date.now()-lostAt > 12000) { quitTable(); notice(nm+' has gone offline.'); } return; } lostAt = 0;
    if (g.presence.want === pid && g.presence.t === net.t) return start(0, g);
    if (g.presence.no === net.t) { quitTable(); return notice(nm+' declined your invite.'); }
    if (g.presence.later === net.t) { waiting.set(net.inv, { nm }); quitTable(); blip(660, .18, .15, 0); return notice(nm+' says: I\u2019ll join after this match.'); }
    if (g.presence.on && g.presence.t !== net.busyT) { quitTable(); return notice(nm+' has started another game.'); }
    if (g.presence.inv === pid && lastOk(g) && pid > net.inv) { quitTable(); return accept(g); } }   // both asked at once: one side gives way
  else if (net.want) { const h = find(net.want); if (h && h.presence.vs === pid && h.presence.on === 1 && h.presence.t === net.t && lastOk(h)) return start(1, h);
    if (h ? h.presence.t !== net.t : Date.now()-net.since > 12000) { quitTable(); notice('That game is no longer open.'); } return; }
  knock(); }
// someone is inviting you. In a match with a friend you can only say you will join afterwards, so nobody is left at the table
function knock() { const q = newest(peers().filter(p => p.presence.inv === pid && typeof p.presence.t === 'string' && p.presence.t && lastOk(p) && !turned.has(p.presence.t)));
  if (!q || net.open) { if (asking) { const nm = nameOf(asking); asking = null; $('dAsk').close(); if (!net.open) notice('You missed an invite from '+nm+'.'); } return; }
  const back = waiting.has(q.presence.id); if (back && !mode && !solo() && !document.hidden) { waiting.delete(q.presence.id); return accept(q); }   // you asked, they have finished, and you are on the main page: straight to the table
  $('askL').hidden = !(vsCpu() || mode === 'net') || !!owed; $('askY').hidden = mode === 'net';
  const key = q.presence.t+mode; if (!asking || askKey !== key) { askKey = key; $('askT').textContent = nameOf(q)+(back ? ' has finished and is ready to play you' : ' wants to play you'); $('askY').textContent = mode || solo() ? 'Play now' : 'Play'; const sn = q.presence.last.to.rule === 'sn'; $('askR').textContent = (q.presence.last.to.rule === 'tp' ? 'The Tape Measure Game, '+q.presence.last.to.rounds+' rounds.' : byRule(q.presence.last.to.rule) ? MODS[byRule(q.presence.last.to.rule)].title+(MODS[byRule(q.presence.last.to.rule)].say ? ', '+MODS[byRule(q.presence.last.to.rule)].say(q.presence.last.to) : '')+'.' : sn ? 'Snooker, '+q.presence.last.to.reds+' reds.' : 'Pool, '+RULES[q.presence.last.to.rule || 'bb']+' rules.')+(mode === 'ai' ? (TP && game === 'tape' ? ' If you play now, your match with the computer ends.' : ' If you play now, your match with the computer is saved for later.')+(owed ? ' You have already told '+owed.nm+' you will play them next.' : '') : mode === 'pass' ? (TP && game === 'tape' ? ' If you play now, your current game ends.' : ' If you play now, your current game is saved for later.') : mode === 'net' ? owed ? ' You have already told '+owed.nm+' you will play them next.' : ' You can join when this match is over.' : solo() ? (Sudoku.open ? ' Your puzzle is saved for later.' : ' You will leave this level, but the ones you have finished are saved.') : ''); if (!$('dAsk').open) $('dAsk').showModal(); blip(660, .18, .2, 0); setTimeout(() => blip(880, .25, .2, 0), 180); try { navigator.vibrate && navigator.vibrate(200); } catch {} } asking = q; }
function start(s, m) { const p = m.presence, last = s ? p.last : net.last; asking = null; Object.assign(net, { tp: null, seat: s, opp: p.id, oppU: uidOf(m), open: false, want: '', inv: '', last: { from: null, shot: null, to: last.to } });
  pres({ tp: null, inv: null, no: null, on: 1, t: net.t, vs: net.opp, last: net.last }); blip(880, .25, .15, 0); const nm = opt.nick || 'You'; begin('net', last.to, s ? [nameOf(m), nm] : [nm, nameOf(m)]); }
function invite(p, rule, reds) { audio(); if (!nick()) { pres({ owe: null }); return; } quitTable(); waiting.delete(p.presence.id); net.t = Math.random().toString(36).slice(2, 10).padEnd(6, '0'); net.inv = p.presence.id; net.invName = nameOf(p); net.busyT = p.presence.on ? p.presence.t : ''; net.open = true; lostAt = 0; net.last = { from: null, shot: null, to: deal(Math.random() < .5 ? 0 : 1, rule || myRule(), reds || opt.reds) };
  pres({ t: net.t, inv: net.inv, last: net.last, no: null, later: null, ...(owed ? {} : { owe: null }) }); const t = net.t, nm = net.invName; setTimeout(() => { if (net.open && net.t === t) { quitTable(); notice(nm+' did not answer. Try again in a moment.'); lobby(); } }, 60000); stick = 0; say('Waiting for '+nm+' to answer…'); if (mode) toast('Match over. Joining '+nm+'\u2026'); lobby(); }
function accept(q) { const t = q.presence.t; asking = null; waiting.delete(q.presence.id); if (owed && owed.id === q.presence.id) { owed = null; pres({ owe: null }); } if ($('dAsk').open) $('dAsk').close(); quitTable(); net.t = t; net.want = q.presence.id; net.since = Date.now(); pres({ t, want: net.want, no: null }); say('Starting your game with '+nameOf(q)+'\u2026'); seat(); }
$('askY').onclick = () => { audio(); if (asking) accept(asking); };
const refuse = () => { if (!asking) return; const t = asking.presence.t, id = asking.presence.id; turned.add(t); asking = null; if ($('dAsk').open) $('dAsk').close(); waiting.delete(id); pres({ no: t }); };
$('askL').onclick = () => { audio(); if (!asking) return; const p = asking.presence; turned.add(p.t); owed = { id: p.id, nm: nameOf(asking), rule: p.last.to.rule || 'bb', reds: p.last.to.reds }; asking = null; $('dAsk').close(); pres({ later: p.t, owe: p.id }); toast(owed.nm+' knows you will join after this match.'); if (!vsCpu()) dueT = setTimeout(due, 1500); };
$('askN').onclick = refuse; $('dAsk').addEventListener('cancel', e => { e.preventDefault(); refuse(); });
setInterval(() => { if (net.room && mode !== 'net' && (net.open || net.want || waiting.size)) onPeers(); }, 3000);
const moveNo = p => { const l = p.presence.last; return l && okState(l.to) ? l.to.n : 0; };
function pull() { const p = peers().filter(p => p.presence.id === net.opp && p.presence.t === net.t).sort((a, b) => moveNo(b)-moveNo(a) || (b.updatedAt||0)-(a.updatedAt||0))[0] || null, had = !!net.oppPeer; net.oppPeer = p; if (TP) { const q = p || find(net.opp), up = !net.room.connected || net.room.connected(); return Mod().peer(p && p.presence.tp, p ? 'here' : q && up ? 'left' : 'gone'); } if (had !== !!p && phase !== 'run') hud(); if (p) hear(p.presence.chat); if (!p || phase === 'run') return;
  const m = p.presence.last; if (m && okState(m.to) && m.to.n > S.n) { publish(m); if (m.from && m.from.n === S.n && okState(m.from) && okShot(m.shot)) { S = m.from; const l = m.to; play(m.shot, l); } else { S = m.to; ready(); } return; }
  const a = p.presence.aim; if (a && a.n === S.n && phase === 'aim' && !mine() && [a.a, a.x, a.y, a.p].every(Number.isFinite)) { ang = a.a; cue = [a.x, a.y]; power = Math.max(0, Math.min(1, a.p)); } }
let rowKey = '', showAll = false; const rowEls = new Map();
const everyone = () => { const seen = {}; for (const p of peers()) { const o = seen[p.presence.id]; if (!o || (p.updatedAt||0) > (o.updatedAt||0)) seen[p.presence.id] = p; } return Object.values(seen); };
const ago = t => { const m = Math.round((Date.now()-t)/60000); return m < 2 ? 'Just left' : m < 60 ? 'Here '+m+' min ago' : m < 1440 ? 'Here '+Math.round(m/60)+(m < 90 ? ' hour ago' : ' hours ago') : 'Here '+Math.round(m/1440)+(m < 2160 ? ' day ago' : ' days ago'); };
const book = () => window.HARE_FOLK ? window.HARE_FOLK() : [];   // everyone the server remembers: [id, name, last seen]
// The main page's player list. Rows are kept and updated in place, so a button never vanishes under someone's finger.
function lobby() { home(); if ($('menu').hidden) return; const all = everyone(), named = all.filter(p => !nameless(p)), shy = all.length-named.length, low = s => s.toLowerCase(), me = low(opt.nick || ''), up = !!net.room && (!net.room.connected || net.room.connected());
  const rows = up ? named.map(p => { const v = p.presence, asked = net.open && net.inv === v.id, o = v.on && all.find(x => x.presence.id === v.vs && !nameless(x)); return { k: 'on'+v.id, id: v.id, n: nameOf(p), c: asked || v.owe === pid ? 'asked' : v.on ? 'busy' : '', s: asked ? 'Invited, waiting for an answer' : v.owe === pid ? 'Joining you after their match' : v.on ? (v.last && v.last.to && v.last.to.rule === 'tp' ? 'In a tape measure match' : v.last && v.last.to && v.last.to.rule === 'ch' ? 'In a chess match' : v.last && v.last.to && v.last.to.rule === 'gf' ? 'In a mini golf match' : v.last && v.last.to && v.last.to.rule === 'sn' ? 'In a snooker match' : 'In a match')+(o ? ' with '+nameOf(o) : '') : v.solo ? (v.solo === 3 ? 'Playing Big Wheels' : v.solo === 4 ? 'Playing Sudoku' : v.solo === 5 ? 'Playing Big Slopes' : v.solo === 2 ? 'Playing on one phone' : 'Playing the computer')+'. Tap to invite' : 'Free for a game', go: v.owe === pid ? '' : asked ? 'Cancel' : v.on ? 'Invite' : 'Play', r: v.on ? 2 : v.solo ? 1 : 0 }; }) : [];
  rows.sort((a, b) => a.r-b.r || a.n.localeCompare(b.n)); const here = new Set(rows.map(r => low(r.n))), byId = new Set(all.map(uidOf)), away = [];
  for (const [id, n, seen] of book().sort((a, b) => b[2]-a[2])) { if (id === uid || (up && byId.has(id)) || low(n) === me || here.has(low(n)) || away.some(r => low(r.n) === low(n))) continue; away.push({ k: 'off'+id, n, c: 'off', s: up ? 'Offline. '+ago(seen) : 'Offline', go: '' }); }
  const room = Math.max(3, 6-rows.length), shown = rows.concat(showAll ? away : away.slice(0, room)), hid = away.length-Math.min(away.length, room), free = rows.filter(r => r.r < 2).length, busy = rows.length-free;
  $('tally').textContent = up && rows.length ? [free ? free+' free' : '', busy ? busy+' in a match' : ''].filter(Boolean).join(', ') : ''; $('more').hidden = !hid; $('more').textContent = showAll ? 'Show fewer' : 'Show '+hid+' more offline'; $('nick').parentNode.classList.toggle('need', !opt.nick);
  const box = $('tables'), keep = new Set(shown.map(r => r.k)); for (const [k, e] of rowEls) if (!keep.has(k)) { e.remove(); rowEls.delete(k); }
  shown.forEach((r, i) => { let e = rowEls.get(r.k); if (!e) { e = document.createElement('button'); e.append(...['dot', 'tx', 'go'].map(c => { const s = document.createElement('span'); s.className = c; return s; })); e.children[1].append(document.createElement('b'), document.createElement('small')); rowEls.set(r.k, e); e.onclick = () => { if (!r.id) return; if (net.open && net.inv === r.id) { quitTable(); notice('Invite cancelled.'); return lobby(); } choose(r.id); }; }
    const set = (x, t) => { if (x.textContent !== t) x.textContent = t; }; set(e.children[1].children[0], r.n); set(e.children[1].children[1], r.s); set(e.children[2], r.go); const c = 'pl2 '+r.c; if (e.className !== c) e.className = c; e.disabled = !r.go; if (box.children[i] !== e) box.insertBefore(e, box.children[i] || null); });
  if (Date.now() > stick && !net.open && !net.want) { const t = !up ? 'Connecting…' : !opt.nick ? 'Type your name so your friends can see you.' : free ? 'Tap a player to invite them.' : shy ? (shy > 1 ? shy+' people are' : 'Someone is')+' here but still typing their name.' : busy ? 'Everyone online is in a match just now.' : 'You are online. Nobody else is here just now.'; if ($('netMsg').textContent !== t) say(t); } }
// tapping a player asks which game to invite them to. The rules or number of reds are whatever you last picked on that game's page
let chosen = ''; function choose(id) { audio(); const p = find(id); if (!p || !nick()) return; chosen = id; $('gmT').textContent = 'Invite '+nameOf(p)+' to'; $('gmPool').lastChild.textContent = RULES[opt.rule]+' rules'; $('gmSn').lastChild.textContent = opt.reds+' reds'; $('gmTp').lastChild.textContent = opt.rounds+' rounds'; if ($('gmGf')) $('gmGf').lastChild.textContent = (opt.world >= 0 ? Golf.WORLDS[opt.world] : 'Surprise world')+', '+opt.holes+' holes'; $('gmR').textContent = p.presence.on ? 'They are in a match now, so they can join you when it ends.' : ''; $('dGame').showModal(); }
for (const [b, g] of [['gmPool', 'pool'], ['gmSn', 'snooker'], ['gmTp', 'tape'], ['gmCh', 'chess'], ['gmGf', 'golf']]) if ($(b)) $(b).onclick = () => { $('dGame').close(); const p = find(chosen); if (!p) return notice('They have gone offline.'); invite(p, MODS[g] ? MODS[g].rule : g === 'snooker' ? 'sn' : opt.rule); };
$('more').onclick = () => { showAll = !showAll; lobby(); }; setInterval(lobby, 20000);
function nick() { const v = clean($('nick').value).slice(0, 16); if (!v) { say('Type your name first, so they know who is asking.'); $('nick').focus(); return false; } opt.nick = v; saveOpt(); pres({ id: pid, nm: v }); return true; }
let nickT = 0; const nickSave = () => { clearTimeout(nickT); nickT = 0; opt.nick = clean($('nick').value).slice(0, 16); saveOpt(); pres({ id: pid, nm: opt.nick || 'Friend' }); lobby(); }; $('nick').addEventListener('input', () => { clearTimeout(nickT); nickT = setTimeout(nickSave, 500); }); $('nick').addEventListener('blur', () => { if (nickT) nickSave(); }); addEventListener('pagehide', () => { if (nickT) nickSave(); });
$('nick').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('nick').blur(); } });
function quitTable() { net.tp = null; talk = NOCHAT(); chatShut(); Object.assign(net, { t: '', opp: '', oppPeer: null, oppU: '', inv: '', open: false, want: '', last: null, endN: 0, endAt: 0, again: 0 }); pres({ tp: null, again: null, inv: null, on: null, t: null, want: null, vs: null, last: null, aim: null, chat: null }); }
async function resumeNet(v) { if (!await connect()) return; if (mode) return; Object.assign(net, { tp: v.tp || null, oppU: v.oppU || v.opp, t: v.t, seat: v.seat, opp: v.opp, last: v.last, open: false, want: '', endN: v.endN || 0, endAt: v.endAt || 0, again: 0 }); talk = Object.assign(NOCHAT(), v.talk); pres({ on: 1, id: pid, nm: opt.nick, t: v.t, vs: v.opp, last: v.last, chat: talk.out }); const n = []; n[v.seat] = opt.nick || 'You'; n[1-v.seat] = v.name; begin('net', v.last.to, n); pull(); }

/* ---------- chat: your last few messages sit in presence beside your move, so they arrive even after a brief drop ---------- */
const clean = t => String(t).replace(/[\u0000-\u001f\u007f\u200b\u202a-\u202e\u2066-\u2069]+/g, ' ').trim().slice(0, 140);
function drawLog() { const L = $('log'); L.textContent = ''; for (const m of talk.log.length ? talk.log : [{ none: 1, t: 'No messages yet. Say hello.' }]) { const p = document.createElement('p'); p.className = m.none ? 'none' : m.me ? 'me' : ''; p.textContent = m.t; L.append(p); } L.scrollTop = L.scrollHeight; const b = $('bChat').lastElementChild; b.hidden = !talk.unread; b.textContent = talk.unread; }
let popT = 0;
const popShut = () => { clearTimeout(popT); $('pop').hidden = true; };
function chatShut() { $('chat').hidden = true; popShut(); $('msg').blur(); }
function chatOpen() { talk.unread = 0; popShut(); $('spinP').hidden = true; $('chat').hidden = false; $('chat').querySelector('span').textContent = 'Chat with '+names[1-net.seat]; drawLog(); }
function tell(t) { t = clean(t); if (!t || mode !== 'net') return; talk.log.push({ me: 1, t }); talk.log = talk.log.slice(-60); talk.out.push({ i: ++talk.ci, t }); // keep well inside the 4 KB presence limit, so chat can never block a move
  while (talk.out.length > 8 || new TextEncoder().encode(JSON.stringify(talk.out)).length > 1500) talk.out.shift(); pres({ chat: talk.out }); drawLog(); save(); }
function hear(list) { if (!Array.isArray(list)) return; const got = list.slice(-8).filter(m => m && Number.isInteger(m.i) && m.i > talk.seen && typeof m.t === 'string'); if (!got.length) return;
  for (const m of got) { talk.seen = Math.max(talk.seen, m.i); const t = clean(m.t); if (t) { talk.log.push({ t }); if ($('chat').hidden) { talk.unread++; $('pop').textContent = names[1-net.seat]+': '+t; $('pop').hidden = false; clearTimeout(popT); popT = setTimeout(popShut, 6000); } } }
  talk.log = talk.log.slice(-60); blip(880, .09, .08, 0); drawLog(); if (phase !== 'run') save(); }
$('bChat').onclick = () => $('chat').hidden ? chatOpen() : chatShut(); $('pop').onclick = chatOpen; $('chatX').onclick = chatShut;
$('chat').querySelector('form').onsubmit = e => { e.preventDefault(); tell($('msg').value); $('msg').value = ''; };
for (const t of ['Good shot!', 'Unlucky', 'Your turn', 'Nice one', 'Another frame?']) { const b = document.createElement('button'); b.textContent = t; b.onclick = () => tell(t); $('quick').append(b); }

/* ---------- league: one saved record per online frame. Only the owner (or an editor) may save, so other phones hold their
   results and pass them on through presence until they see them saved ---------- */
const LV = ['easy', 'medium', 'hard'], isCpu = id => /^cpu-(easy|medium|hard)$/.test(id), who = (id, n) => isCpu(id) ? 'Computer ('+id.slice(4)+')' : n || (id === uid ? opt.nick || 'You' : 'Friend'), foe = () => mode === 'net' ? net.oppU : 'cpu-'+cpu;
let lgF = 'all';
let uid = pid, db = null, writer = null, admin = false, frames = new Map(), saved = new Set(), since = 0, lg = 'wait', pend = store.get('pend', []), busy = new Set(), shown = '';
const uidOf = p => typeof p.by === 'string' && p.by ? p.by : /^[\w-]{4,80}$/.test(p.presence.u) ? p.presence.u : String(p.presence.id);
const okRec = r => Array.isArray(r) && (r.length === 7 || r.length === 8 && Array.isArray(r[7]) && r[7].length === 2 && r[7].every(v => Number.isInteger(v) && v >= 0 && v < 156)) && /^[a-z0-9]{4,12}-\d{1,6}$/.test(r[0]) && [1, 3].every(i => typeof r[i] === 'string' && r[i].length > 3 && r[i].length <= 80) && r[1] !== r[3] && [2, 4].every(i => typeof r[i] === 'string' && r[i].length <= 16) && ['bb', 'int', 'sn', 'tp', 'ch', 'gf'].includes(r[5]) && Number.isFinite(r[6]);
const results = () => { const m = new Map(frames); pend.forEach(r => m.has(r[0]) || m.set(r[0], r)); const all = [...m.values()].filter(r => r[6] > since && (r[5] === 'sn') === SN && (byRule(r[5]) || '') === (TP ? game : '')).sort((a, b) => b[6]-a[6]), last = {}, has = n => n && n.trim() && n.trim().toLowerCase() !== 'friend';
  for (const r of all) for (const i of [1, 3]) if (has(r[i+1]) && !last[r[i]]) last[r[i]] = r[i+1];   // frames played before typing a name go to the name that device used later
  return all.map(r => { r = r.slice(); for (const i of [1, 3]) if (!isCpu(r[i]) && !has(r[i+1])) r[i+1] = last[r[i]] || ''; return r; }); };
const whoami = (async () => { if (!window.claude || !claude.use) { lg = 'off'; return; } const u = await claude.use('user').catch(() => null); if (!u) return; uid = (await u.id()) || pid; admin = await u.canEdit(); writer = await u.can('data.write'); if (writer === null && admin) writer = true; pend.forEach(r => [1, 3].forEach(i => { if (r[i] === pid) r[i] = uid; })); store.set('pend', pend); })().catch(() => {});
async function openLeague() { await whoami; if (lg === 'off') return drawLeague(); if (net.room) pres({ u: uid }); setTimeout(() => { if (lg === 'wait') { lg = 'slow'; drawLeague(); } }, 10000);
  db = await claude.use('db').catch(() => null); if (!db) { lg = 'off'; return drawLeague(); } const bad = () => { lg = 'off'; drawLeague(); };
  db.collection('league').onSnapshot(s => { frames = new Map(); saved = new Set(); for (const d of s.docs) { const v = d.data() || {}, r = [d.id, v.w, v.wn, v.l, v.ln, v.r, v.at]; if (v.b) r.push(v.b); if (!okRec(r)) continue; frames.set(d.id, r); if (!s.metadata.fromCache && !d.metadata.hasPendingWrites) saved.add(d.id); }
    if (!s.metadata.fromCache) lg = 'on'; flush(); collect(); drawLeague(); if (S && phase === 'over') overLine(); }, bad);
  db.doc('season/now').onSnapshot(s => { const v = s.data(); since = v && Number.isFinite(v.since) ? v.since : 0; drawLeague(); }, () => {}); }
function record() { const on = mode === 'net', my = on ? net.seat : 0, w = S.won, id = (on ? net.t : mid)+'-'+S.n, me = [uid, opt.nick.slice(0, 16)], op = [foe(), on ? names[1-my].slice(0, 16) : ''], r = [id, ...(w === my ? me : op), ...(w === my ? op : me), ['int', 'sn', 'tp', 'ch', 'gf'].includes(S.rule) ? S.rule : 'bb', Date.now()]; if (S.rule === 'sn') r.push([S.hi[w], S.hi[1-w]]);
  if (frames.has(id) || pend.some(q => q[0] === id) || !okRec(r)) return; pend.push(r); store.set('pend', pend); flush(); drawLeague(); if (!net.room) connect(); }
async function put(r) { if (busy.has(r[0]) || saved.has(r[0])) return; busy.add(r[0]); try { await db.doc('league/'+r[0]).set({ w: r[1], wn: r[2], l: r[3], ln: r[4], r: r[5], at: Math.min(r[6], Date.now()), ...(r[7] ? { b: r[7] } : {}) }); } catch (e) { if (e && e.code === 'invalid_argument') writer = false; setTimeout(() => { busy.delete(r[0]); flush(); }, 5000); } }
function flush() { const n = pend.length; pend = pend.filter(r => !saved.has(r[0])); if (pend.length !== n) store.set('pend', pend);
  if (db && lg === 'on' && writer !== false) pend.forEach(put);
  let out = writer === true ? [] : pend.slice(0, 3); while (out.length && new TextEncoder().encode(JSON.stringify(out)).length > 600) out.pop(); const k = JSON.stringify(out); if (net.room && k !== shown) { shown = k; pres({ res: out.length ? out : null }); } }
function collect() { if (writer !== true || !db || lg !== 'on') return; for (const p of peers()) if (Array.isArray(p.presence.res)) for (const r of p.presence.res.slice(0, 3)) if (okRec(r) && (r[1] === uidOf(p) || r[3] === uidOf(p)) && !frames.has(r[0])) put(r); }
// a player is their name, whichever phone or laptop they used; only the nameless are told apart by device
const keyOf = (id, n) => { const t = String(n || '').normalize('NFKC').replace(/\s+/g, ' ').trim().toLowerCase(); return isCpu(id) || !t || t === 'friend' ? id : 'name:'+t; };
function drawLeague() { if (!$('dLeague').open) return; const every = results(), R = every.filter(r => lgF === 'all' || (isCpu(r[1]) || isCpu(r[3])) === (lgF === 'cpu')).filter(r => keyOf(r[1], r[2]) !== keyOf(r[3], r[4])), P = {}, mine = keyOf(uid, opt.nick); document.querySelectorAll('#lgF button').forEach(b => b.setAttribute('aria-pressed', b.dataset.f === lgF)); for (const r of R) for (const [i, k] of [[1, 'w'], [3, 'l']]) { const key = keyOf(r[i], r[i+1]), p = P[key] || (P[key] = { key, id: r[i], n: '', w: 0, l: 0, b: 0 }); p.n = p.n || r[i+1]; p[k]++; if (r[7]) p.b = Math.max(p.b, r[7][i === 1 ? 0 : 1]); }
  Object.values(P).forEach(p => p.name = who(p.id, p.n));
  const rows = Object.values(P).sort((a, b) => b.w-a.w || a.l-b.l || a.name.localeCompare(b.name)), tb = $('lgT').tBodies[0]; tb.textContent = ''; $('lgB').hidden = !SN;
  rows.forEach((p, i) => { const tr = tb.insertRow(), tie = i && rows[i-1].w === p.w && rows[i-1].l === p.l; tr.className = p.key === mine || p.id === uid && p.key === uid ? 'me' : isCpu(p.id) ? 'cpu' : ''; [tie ? '=' : i+1, p.name, p.w+p.l, p.w, p.l, Math.round(100*p.w/(p.w+p.l)), ...(SN ? [p.b || '–'] : [])].forEach(v => tr.insertCell().textContent = v); });
  $('lgT').hidden = $('lgRW').hidden = !rows.length; const ul = $('lgR'); ul.textContent = ''; for (const r of R.slice(0, 6)) { const li = document.createElement('li'), a = document.createElement('span'), b = document.createElement('span'); a.textContent = P[keyOf(r[1], r[2])].name+' beat '+P[keyOf(r[3], r[4])].name; b.textContent = new Date(r[6]).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); li.append(a, b); ul.append(li); }
  const wait = writer === true ? 0 : pend.length; $('lgMsg').textContent = lg === 'off' ? 'The league is not available just now.' : lg === 'slow' ? 'The league can’t be reached yet. This may be out of date.' : lg === 'wait' ? 'Loading the league…' : wait ? wait+(wait > 1 ? ' results are' : ' result is')+' waiting to be saved.' : rows.length ? (since ? 'Season started '+new Date(since).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })+'. ' : '')+'Most wins leads.' : lgF === 'cpu' ? 'No frames against the computer yet.' : lgF === 'pals' ? 'No frames between friends yet. Finish one online and it appears here.' : ''+(TP ? 'No matches yet. Finish one' : 'No frames yet. Finish one')+' online or against the computer and it appears here.';
  $('bSeason').hidden = !(admin && lg === 'on' && every.length); }
function leagueLine() { const o = foe(), me = keyOf(uid, opt.nick), op = keyOf(o, mode === 'net' ? names[1-net.seat] : ''); let a = 0, b = 0; for (const r of results()) { const w = keyOf(r[1], r[2]), l = keyOf(r[3], r[4]); if (w === me && l === op) a++; if (w === op && l === me) b++; } return 'League: you '+a+', '+(mode === 'net' ? names[1-net.seat] : who(o))+' '+b; }
function overLine() { const e = $('ovL'); e.hidden = $('bLeague2').hidden = mode === 'pass'; if (mode === 'pass') return; const o = foe(), me = keyOf(uid, opt.nick), op = keyOf(o, mode === 'net' ? names[1-net.seat] : ''); let a = 0, b = 0; for (const r of results()) { const w = keyOf(r[1], r[2]), l = keyOf(r[3], r[4]); if (w === me && l === op) a++; if (w === op && l === me) b++; } e.textContent = 'League: you '+a+', '+(mode === 'net' ? names[1-net.seat] : who(o))+' '+b; }
let sure = 0; const seasonText = () => $('bSeason').textContent = sure ? 'Tap again to reset every league' : 'Start a new season';
$('bSeason').onclick = async () => { if (!sure) { sure = setTimeout(() => { sure = 0; seasonText(); }, 5000); return seasonText(); } clearTimeout(sure); sure = 0; seasonText(); try { await db.doc('season/now').set({ since: Date.now() }); } catch { $('lgMsg').textContent = 'That did not save. Try again.'; } };
document.querySelectorAll('#lgF button').forEach(b => b.onclick = () => { lgF = b.dataset.f; drawLeague(); });
$('lgNick').onchange = () => { opt.nick = clean($('lgNick').value).slice(0, 16); $('nick').value = opt.nick; saveOpt(); pend.forEach(r => [1, 3].forEach(i => { if (r[i] === uid) r[i+1] = opt.nick; })); store.set('pend', pend); pres({ nm: opt.nick || 'Friend' }); flush(); drawLeague(); };
$('bLeague').onclick = $('bLeague2').onclick = () => { $('lgNick').value = opt.nick; $('dLeague').querySelector('h2').textContent = TP ? MODS[game].league : SN ? 'Snooker league' : 'League table'; $('dLeague').showModal(); drawLeague(); };

/* ---------- menu ---------- */
const RULES = { bb: 'Blackball', int: 'International' };
for (const [id, k] of [['sysB', 'sys'], ['rndB', 'rounds'], ['wldB', 'world'], ['holB', 'holes']]) document.querySelectorAll('#'+id+' button').forEach(b => b.onclick = () => { opt[k] = k === 'sys' ? b.dataset.v : +b.dataset.v; saveOpt(); ruleUI(); });
const ruleUI = () => { for (const [id, k] of [['sysB', 'sys'], ['rndB', 'rounds'], ['wldB', 'world'], ['holB', 'holes']]) document.querySelectorAll('#'+id+' button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === String(opt[k]))); document.querySelectorAll('#rules button').forEach(b => b.setAttribute('aria-pressed', b.dataset.r === opt.rule)); document.querySelectorAll('#reds button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.n === opt.reds)); };
document.querySelectorAll('#reds button').forEach(b => b.onclick = () => { opt.reds = +b.dataset.n; saveOpt(); ruleUI(); });
document.querySelectorAll('#rules button').forEach(b => b.onclick = () => { opt.rule = b.dataset.r; saveOpt(); ruleUI(); });
const rTab = r => { document.querySelectorAll('#rTabs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.r === r)); $('rbb').hidden = r !== 'bb'; $('rint').hidden = r !== 'int'; };
document.querySelectorAll('#rTabs button').forEach(b => b.onclick = () => rTab(b.dataset.r));
function resumable(g = game) { const n = store.get('net', null), s = g === 'tape' ? null : store.get(MODS[g] ? 'save.'+MODS[g].rule : g === 'snooker' ? 'save.sn' : 'save', null); if (n && n.last && okState(n.last.to) && gameOf(n.last.to) === g && Date.now()-n.at < 6*36e5 && !(n.last.to.won >= 0 && !(n.endAt > Date.now()+2000))) return { n }; if (s && okState(s.S) && (MODS[g] ? MODS[g].m().going(s.S) : s.S.n > 1)) return { s }; return null; }
function menu() { ruleUI(); document.querySelectorAll('#levels button').forEach(b => b.setAttribute('aria-pressed', b.dataset.l === opt.level)); const r = resumable(); $('bResume').hidden = !r; if (r) $('bResume').textContent = r.n ? 'Resume game with '+r.n.name : 'Resume last game'; }
document.querySelectorAll('#levels button').forEach(b => b.onclick = () => { opt.level = b.dataset.l; saveOpt(); menu(); });
const newId = () => Math.random().toString(36).slice(2, 12).padEnd(6, '0');
$('bAI').onclick = () => { audio(); cpu = opt.level; mid = newId(); begin('ai', deal(Math.random() < .5 ? 0 : 1, myRule(), opt.reds), ['You', 'Computer']); };
$('bPass').onclick = () => { audio(); begin('pass', deal(0, myRule(), opt.reds), TP ? MODS[game].two : ['Player 1', 'Player 2']); };
$('bResume').onclick = () => { audio(); const r = resumable(); if (!r) return menu(); if (r.n) resumeNet(r.n); else { cpu = LV.includes(r.s.cpu) ? r.s.cpu : opt.level; mid = /^[a-z0-9]{4,12}$/.test(r.s.mid) ? r.s.mid : r.s.S.won < 0 ? newId() : ''; begin(r.s.mode === 'pass' ? 'pass' : 'ai', r.s.S, r.s.names); } };
$('bRules').onclick = $('bRules2').onclick = () => { $('dMenu').close(); if (!SN && !TP) rTab(mode ? S.rule || 'bb' : opt.rule); $('dRules').showModal(); };
$('bMenu').onclick = () => { $('bCon').hidden = S.won >= 0; $('dMenu').showModal(); };
const musIcon = () => { const b = $('bMus'), on = musicOn(); b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', on ? 'Music on' : 'Music off'); b.classList.toggle('off', !on); }; $('bMus').onclick = () => { opt.music = !musicOn(); saveOpt(); musIcon(); audio(); music(); }; musIcon();
const banterText = () => $('bBant').textContent = 'Pub banter: '+(opt.banter === false ? 'off' : 'on'); $('bBant').onclick = () => { opt.banter = opt.banter === false; saveOpt(); banterText(); audio(); if (opt.banter) shout('good'); else hush(); }; banterText();
$('bGuide').onclick = () => { opt.guide = !opt.guide; saveOpt(); guideText(); }; const guideText = () => $('bGuide').textContent = 'Aiming lines: '+(opt.guide ? 'on' : 'off');
$('bCon').onclick = () => { if (phase === 'run' || (mode === 'net' && !mine())) { $('dMenu').close(); $('say').textContent = 'You can concede on your own turn.'; return; } $('dMenu').close(); const to = E.concede(S, mode === 'pass' ? S.turn : mode === 'ai' ? 0 : net.seat); if (mode === 'net') publish({ from: null, shot: null, to }); S = to; ready(); };
$('bLeave').onclick = $('bQuit').onclick = () => { $('dMenu').close(); leave(); };
$('bNext').onclick = again;
$('bSnd').onclick = () => { opt.sound = !opt.sound; saveOpt(); sndIcon(); audio(); }; const sndIcon = () => { $('bSnd').setAttribute('aria-pressed', opt.sound); $('snd').setAttribute('d', opt.sound ? 'M16 9q3 3 0 6M18.5 6.5q5.5 5.5 0 11' : 'M16 9.5l5 5M21 9.5l-5 5'); };
document.querySelectorAll('[data-x]').forEach(b => b.onclick = () => b.closest('dialog').close());
guideText(); sndIcon(); $('nick').value = opt.nick; setGame('pool'); viewUI(); route(); openLeague(); connect().then(lobby);   // being online early lets waiting results be saved
}
