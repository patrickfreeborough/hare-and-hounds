// Snooker engine: full-size table, full rules, computer player. Same shape as engine.js, so the same screens drive both games.
// The physics uses only + - * / and sqrt with a fixed step, so two phones replay a shot identically.
(function (root) {
'use strict';
const W = 1.778, L = 3.569, R = 0.02625, D2 = 2 * R, N = 22;       // 12ft table, playing area cushion to cushion
const G = 9.81, DT = 0.001, MU_S = 0.19, MU_R = 0.0098, SPIN_DECAY = 9.5;   // fine-napped, brushed cloth: quicker than a pub table
const CC = 0.0905, RJ = 0.07, CM = 0.094, RM = 0.046;               // rounded jaws: 87 mm at the corners, 96 mm in the middle
const BAULK = L - 0.737, DR = 0.292, VMAX = 8;
const SPOTS = [0, 0, [W/2 + DR, BAULK], [W/2 - DR, BAULK], [W/2, BAULK], [W/2, L/2], [W/2, L/4], [W/2, 0.324]];   // by value, 2 yellow to 7 black
const SPOT = SPOTS[6];
const POCKETS = [[-.02,-.02,.055],[W+.02,-.02,.055],[-.048,L/2,.062],[W+.048,L/2,.062],[-.02,L+.02,.055],[W+.02,L+.02,.055]];
const AIMS = [[.004,.004],[W-.004,.004],[-.012,L/2],[W+.012,L/2],[.004,L-.004],[W-.004,L-.004]];
const JAWS = [];
for (const x of [-RJ, W + RJ]) for (const y of [CC, L - CC]) JAWS.push([x, y, RJ]);
for (const y of [-RJ, L + RJ]) for (const x of [CC, W - CC]) JAWS.push([x, y, RJ]);
for (const x of [-RM, W + RM]) for (const y of [L/2 - CM, L/2 + CM]) JAWS.push([x, y, RM]);

const type = i => i === 0 ? 0 : i < 16 ? 1 : i - 14;   // 1 red, 2 yellow, 3 green, 4 brown, 5 blue, 6 pink, 7 black: the same as their points
const rad = () => R, rnd = v => Math.round(v * 1e5) / 1e5;
const load = b => b.map((p, i) => ({ i, x: p ? p[0] : 0, y: p ? p[1] : 0, on: !!p, vx:0, vy:0, wx:0, wy:0, wz:0, R, m: 1, mv: false }));
function strike(c, s) {
  const o2 = .25*(s.side*s.side + s.top*s.top), k = 1.19/(1.19 + 2.5*o2), vx = s.vx*k, vy = s.vy*k, q = 1.25/R;
  c.vx = vx; c.vy = vy; c.mv = true; c.wx = -vy*q*s.top; c.wy = vx*q*s.top; c.wz = -q*s.side*Math.sqrt(vx*vx + vy*vy);
}
// Cushion: the nose meets the ball above its centre, so the push and the rubber's grip act in 3D (after Han, 2005).
const SN = 0.27, CN = Math.sqrt(1 - SN*SN), MU_C = 0.16;
function wall(b, nx, ny, pen, ev) {
  b.x -= nx * pen; b.y -= ny * pen;
  const vn = b.vx*nx + b.vy*ny; if (vn <= 0) return;
  const Nx = nx*CN, Ny = ny*CN, Nz = SN, e = vn > 4.2 ? .78 : .93 - .035*vn, J = (1+e)*vn*CN;
  let ux = b.vx + R*(b.wy*Nz - b.wz*Ny), uy = b.vy + R*(b.wz*Nx - b.wx*Nz), uz = R*(b.wx*Ny - b.wy*Nx);
  const un = ux*Nx + uy*Ny + uz*Nz; ux -= un*Nx; uy -= un*Ny; uz -= un*Nz;
  const u = Math.sqrt(ux*ux + uy*uy + uz*uz); let f = 0; if (u > 1e-9) { f = u/3.5; if (f > MU_C*J) f = MU_C*J; f = -f/u; }
  const px = f*ux, py = f*uy, pz = f*uz, q = 2.5/R;
  b.vx += px - J*Nx; b.vy += py - J*Ny;
  b.wx += q*(Ny*pz - Nz*py); b.wy += q*(Nz*px - Nx*pz); b.wz += q*(Nx*py - Ny*px); b.mv = true;
  if (ev) ev('wall', b, null, vn);
}
// Ball on ball: grip falls as the surfaces slide faster (fitted to Alciatore's phenolic ball data).
function contact(a, b, nx, ny, ev) {
  const vn = (a.vx-b.vx)*nx + (a.vy-b.vy)*ny; if (vn <= 0) return false;
  const J = (vn > .05 ? 1.94 : 1.5)*vn*.5, tx = -ny, ty = nx;
  const ut = (a.vx-b.vx)*tx + (a.vy-b.vy)*ty + R*(a.wz + b.wz), uz = R*(a.wx*ny - a.wy*nx + b.wx*ny - b.wy*nx), u = Math.sqrt(ut*ut + uz*uz);
  if (u > 1e-9) { let f = u*.5/3.5; const g = (.01 + .108/(1 + 1.088*u + .6*u*u))*J; if (f > g) f = g; f = -f/u; const pt = f*ut, pz = f*uz, q = 2.5/R;
    a.vx += pt*tx; a.vy += pt*ty; b.vx -= pt*tx; b.vy -= pt*ty; a.wz += q*pt; b.wz += q*pt; a.wx += q*ny*pz; a.wy -= q*nx*pz; b.wx += q*ny*pz; b.wy -= q*nx*pz; }
  a.vx -= J*nx; a.vy -= J*ny; b.vx += J*nx; b.vy += J*ny;
  a.mv = b.mv = true; if (ev) ev('hit', a, b, vn); return true;
}
function step(bs, ev) {
  let moving = false;
  for (let n = 0; n < N; n++) { const b = bs[n];
    if (!b.on || !b.mv) continue;
    let ux = b.vx - R*b.wy, uy = b.vy + R*b.wx, u = Math.sqrt(ux*ux + uy*uy);
    if (u > 3.5 * MU_S * G * DT) { const ax = -MU_S*G*ux/u*DT, ay = -MU_S*G*uy/u*DT; b.vx += ax; b.vy += ay; b.wx += 2.5/R*ay; b.wy -= 2.5/R*ax; }
    else { b.vx -= ux*2/7; b.vy -= uy*2/7; const v = Math.sqrt(b.vx*b.vx + b.vy*b.vy), d = MU_R*G*DT; if (v <= d) { b.vx = b.vy = 0; } else { b.vx -= b.vx/v*d; b.vy -= b.vy/v*d; } b.wx = -b.vy/R; b.wy = b.vx/R; }
    const s = SPIN_DECAY*DT; b.wz = b.wz > s ? b.wz - s : b.wz < -s ? b.wz + s : 0;
    if (b.vx === 0 && b.vy === 0 && b.wx === 0 && b.wy === 0) { b.wz = 0; b.mv = false; continue; }
    moving = true; b.x += b.vx*DT; b.y += b.vy*DT;
    const x = b.x, y = b.y;
    if (x < .06 || x > W-.06 || y < .06 || y > L-.06) {
      for (let p = 0; p < 6; p++) { const P = POCKETS[p], dx = x-P[0], dy = y-P[1];
        if (dx*dx + dy*dy < P[2]*P[2]) { b.on = false; b.mv = false; b.pk = p; ev && ev('pot', b, null, Math.sqrt(b.vx*b.vx+b.vy*b.vy)); break; } }
      if (!b.on) continue;
      const side = (y > CC && y < L/2-CM) || (y > L/2+CM && y < L-CC), end = x > CC && x < W-CC;
      if (side) { if (x < R) wall(b, -1, 0, R-x, ev); else if (x > W-R) wall(b, 1, 0, x-(W-R), ev); }
      if (end) { if (y < R) wall(b, 0, -1, R-y, ev); else if (y > L-R) wall(b, 0, 1, y-(L-R), ev); }
      for (const J of JAWS) { const dx = J[0]-b.x, dy = J[1]-b.y, q = J[2]+R, d2 = dx*dx+dy*dy; if (d2 < q*q) { const d = Math.sqrt(d2); wall(b, dx/d, dy/d, q-d, ev); } }
      if (b.x < -.06 || b.x > W+.06 || b.y < -.06 || b.y > L+.06) { b.on = b.mv = false; b.pk = (b.x > W/2 ? 1 : 0) + (b.y > L*.7 ? 4 : b.y > L*.3 ? 2 : 0); ev && ev('pot', b, null, 1); }
    }
  }
  for (let i = 0; i < N; i++) { const a = bs[i]; if (!a.on) continue;
    for (let j = i+1; j < N; j++) { const b = bs[j]; if (!(a.mv || b.mv) || !b.on) continue;
      const dx = b.x-a.x; if (dx > .053 || dx < -.053) continue;
      const dy = b.y-a.y, d2 = dx*dx+dy*dy; if (d2 >= D2*D2) continue;
      const d = Math.sqrt(d2) || 1e-9, nx = dx/d, ny = dy/d, pen = (D2-d)*.5;
      a.x -= nx*pen; a.y -= ny*pen; b.x += nx*pen; b.y += ny*pen;
      if (contact(a, b, nx, ny, ev)) moving = true;
    } }
  return moving;
}

/* ---------- rules. on: 1 a red, 0 any colour, 2 to 7 that colour. pts: points this frame. score: frames won. hand 1: white in hand in the D ---------- */
function rack(reds) {
  const b = Array(N).fill(0), g = D2 + .0002, rows = reds === 6 ? 3 : reds === 10 ? 4 : 5; let k = 1;
  b[0] = [rnd(W/2 + .15), rnd(BAULK + .08)];
  for (let r = 0; r < rows; r++) for (let c = 0; c <= r; c++) b[k++] = [rnd(W/2 + (c - r/2)*g + (Math.random()-.5)*1e-4), rnd(L/4 - D2 - .002 - r*g*.8660254 + (Math.random()-.5)*1e-4)];
  for (let t = 2; t < 8; t++) b[t+14] = SPOTS[t].map(rnd);
  return b;
}
const REDS = [15, 10, 6];
const fresh = (breaker, score, n, rule, reds) => { reds = REDS.includes(reds) ? reds : 15; return { rule: 'sn', reds, n: n||1, b: rack(reds), turn: breaker, breaker, g: [0,0], on: 1, pts: [0,0], brk: 0, hi: [0,0], free: 0, hand: 1, back: 0, broke: 0, score: score||[0,0], won: -1, why: '', got: 0 }; };
const left = (s, t) => { let n = 0; for (let i = 1; i < N; i++) if (s.b[i] && type(i) === t) n++; return n; };
const lowest = b => { for (let i = 1; i < 16; i++) if (b[i]) return 1; for (let t = 2; t < 8; t++) if (b[t+14]) return t; return 8; };
const remaining = s => { const r = left(s, 1); let n = r*8 + (s.on === 0 ? 7 : 0); for (let t = 2; t < 8; t++) if (s.b[t+14] || r) n += t; return n; };   // the most that can still be scored without fouls
function isOn(s, i) { const t = type(i); return !!t && (s.free ? true : s.on === 0 ? t > 1 : t === s.on); }
function clear(b, x0, y0, x1, y1, r, skipA, skipB) {
  const dx = x1-x0, dy = y1-y0, l2 = dx*dx+dy*dy || 1e-9, q = (r||R)+R-.0003, q2 = q*q;
  for (let i = 1; i < N; i++) { const p = b[i]; if (!p || i === skipA || i === skipB) continue;
    let t = ((p[0]-x0)*dx + (p[1]-y0)*dy)/l2; t = t < 0 ? 0 : t > 1 ? 1 : t; const ex = x0+dx*t-p[0], ey = y0+dy*t-p[1]; if (ex*ex+ey*ey < q2) return false; }
  return true;
}
// Snookered: no ball on can be hit on both of its extreme edges, because balls that are not on are in the way.
function snookered(s) {
  const c = s.b[0], bar = s.b.map((p, i) => i && p && !isOn(s, i) ? p : 0), o = .985*D2, a = Math.sqrt(D2*D2-o*o);
  for (let i = 1; i < N; i++) { if (!s.b[i] || !isOn(s, i)) continue; const dx = s.b[i][0]-c[0], dy = s.b[i][1]-c[1], d = Math.sqrt(dx*dx+dy*dy), x = s.b[i][0]-dx/d*a, y = s.b[i][1]-dy/d*a;
    if (d < D2+.001) return false;
    if (clear(bar, c[0], c[1], x-dy/d*o, y+dx/d*o) && clear(bar, c[0], c[1], x+dy/d*o, y-dx/d*o)) return false; }
  return true;
}
const inD = (x, y) => y >= BAULK && (x-W/2)*(x-W/2) + (y-BAULK)*(y-BAULK) <= DR*DR;
const room = (b, x, y, skip) => b.every((p, i) => !p || i === skip || (p[0]-x)*(p[0]-x) + (p[1]-y)*(p[1]-y) > (D2+.0004)*(D2+.0004));
function freeSpot(b, x, y) { if (room(b, x, y, 0)) return [x, y];
  for (let q = .01; q < .6; q += .01) for (let a = 0; a < 16; a++) { const X = x+q*Math.cos(a*.3927), Y = y+q*Math.sin(a*.3927); if (inD(X, Y) && room(b, X, Y, 0)) return [X, Y]; } return [x, y]; }
// Where the white may go: the nearest point inside the D
function place(s, x, y) { y = Math.max(BAULK+.0005, y); const dx = x-W/2, dy = y-BAULK, d = Math.sqrt(dx*dx+dy*dy), q = DR-.0005; if (d > q) { x = W/2+dx/d*q; y = BAULK+Math.max(.0005, dy/d*q); } return [rnd(x), rnd(y)]; }
// A colour goes on its own spot, or the highest free spot, or as near its own as possible towards the top cushion.
function respot(b, t) { const i = t+14, ok = (x, y) => room(b, x, y, i); b[i] = 0;
  if (ok(...SPOTS[t])) return b[i] = SPOTS[t].map(rnd);
  for (let q = 7; q > 1; q--) if (ok(...SPOTS[q])) return b[i] = SPOTS[q].map(rnd);
  const [x, y0] = SPOTS[t]; for (let y = y0; y > R; y -= .001) if (ok(x, y)) return b[i] = [rnd(x), rnd(y)];
  for (let y = y0; y < L-R; y += .001) if (ok(x, y)) return b[i] = [rnd(x), rnd(y)]; }
function play(from, shot, ev) { const bs = load(from.b); strike(bs[0], shot); let n = 0; while (step(bs, ev && ((k, a, b, v) => ev(k, a, b, n*DT))) && n < 45000) n++; return { bs, n }; }
// Play a shot to its end without drawing it, and apply the rules.
function resolve(s, shot) {
  const from = Object.assign({}, s, { b: s.b.slice() }); from.b[0] = [shot.cx, shot.cy]; const pots = []; let first = -1;
  for (let i = 1; i < N; i++) if (from.b[i] && isOn(from, i)) { const dx = from.b[i][0]-shot.cx, dy = from.b[i][1]-shot.cy; if (Math.sqrt(dx*dx+dy*dy) < D2+.0008) first = i; }   // a touching ball that is on counts as hit
  const { bs } = play(from, shot, (k, a, b) => { if (k === 'hit') { if (first < 0 && a.i === 0) first = b.i; } else if (k === 'pot') pots.push(a.i); });
  const to = Object.assign({}, s, { n: s.n+1, b: bs.map(b => b.on ? [rnd(b.x), rnd(b.y)] : 0), pts: s.pts.slice(), hi: s.hi.slice(), score: s.score.slice(), free: 0, hand: 0, back: 0, broke: 1, why: '', got: 0, pots });
  const me = s.turn, op = 1-me, scratch = !to.b[0], ft = first < 0 ? 0 : type(first), legal = first >= 0 && isOn(from, first), nom = s.on || (legal ? ft : 0);   // on a colour, the one you hit is the one you named
  const down = pots.filter(i => i), good = i => s.free && i === first || type(i) === nom, bad = down.filter(i => !good(i)), foul = scratch ? 'inoff' : first < 0 ? 'miss' : !legal ? 'wrong' : bad.length ? 'potwrong' : '';
  // colours come back up, highest first, unless they were potted fairly at the end of the frame
  const stay = !foul && s.on > 1 ? s.on : 0; for (let t = 7; t > 1; t--) if (down.includes(t+14) && t !== stay) respot(to.b, t);
  if (scratch) to.b[0] = freeSpot(to.b, W/2+.15, BAULK+.08).map(rnd);
  const end = () => { if (to.pts[0] === to.pts[1]) { respot(to.b, 7); to.b[0] = freeSpot(to.b, W/2+.15, BAULK+.08).map(rnd); Object.assign(to, { turn: Math.random() < .5 ? 0 : 1, on: 7, hand: 1, free: 0, back: 0, brk: 0, why: 'respot' }); } else { to.won = to.pts[0] > to.pts[1] ? 0 : 1; to.score[to.won]++; to.why = 'win'; } return to; };
  if (foul) { const pen = Math.max(4, nom, legal ? 0 : ft, ...bad.map(type)); to.pts[op] += pen; Object.assign(to, { got: pen, turn: op, brk: 0, on: lowest(to.b), why: foul, hand: scratch ? 1 : 0, back: 1 }); if (s.on === 7) return end(); if (!scratch) to.free = snookered(to) ? 1 : 0; return to; }
  if (down.length) { const v = s.on === 1 ? down.length : nom; to.got = v; to.pts[me] += v; to.brk = s.brk+v; to.hi[me] = Math.max(to.hi[me], to.brk); to.why = 'pot'; to.on = s.on === 1 ? 0 : lowest(to.b); return to.on === 8 ? end() : to; }
  to.turn = op; to.brk = 0; to.on = lowest(to.b); to.why = 'over'; return to;
}
function concede(s, who) { const to = Object.assign({}, s, { n: s.n+1, score: s.score.slice(), won: 1-who, why: 'concede' }); to.score[1-who]++; return to; }
// After a foul you can make the other player go again from where the balls are.
function putBack(s) { return Object.assign({}, s, { n: s.n+1, turn: 1-s.turn, free: 0, back: 0, why: 'back' }); }

/* ---------- computer player ---------- */
// tol: how far off, in radians, the aim can be and still pot it
function options(s) {
  const c = s.b[0], out = [];
  for (let i = 1; i < N; i++) { if (!s.b[i] || !isOn(s, i)) continue; const bx = s.b[i][0], by = s.b[i][1];
    for (let p = 0; p < 6; p++) { let dx = AIMS[p][0]-bx, dy = AIMS[p][1]-by; const d2 = Math.sqrt(dx*dx+dy*dy) || 1e-6; dx /= d2; dy /= d2; const mid = p === 2 || p === 3; if (mid && Math.abs(dx) < .62) continue;
      const gx = bx-dx*D2, gy = by-dy*D2; if (gx < R || gx > W-R || gy < R || gy > L-R) continue;
      const ax = gx-c[0], ay = gy-c[1], d1 = Math.sqrt(ax*ax+ay*ay) || 1e-6, cut = (ax*dx+ay*dy)/d1; if (cut < .2) continue;
      if (!clear(s.b, bx, by, AIMS[p][0], AIMS[p][1], R, i) || !clear(s.b, c[0], c[1], gx, gy, R, i)) continue;
      const wide = mid ? .03*Math.abs(dx)-.008 : .019, tol = Math.min(.05, wide/(d2+.05) * D2*cut/Math.max(.05, d1));
      out.push({ i, p, ux: ax/d1, uy: ay/d1, dx, dy, d1, d2, cut, tol, ease: tol/(tol+.0011) }); } }
  return out.sort((a, b) => b.ease-a.ease);
}
const val = (s, i) => s.free ? s.on : type(i);
const best = s => { let m = 0; for (const o of options(s)) m = Math.max(m, o.ease*(.72+.04*val(s, o.i))); return m; };
const LEVELS = { easy: { noise: .005, pow: .12, pos: 0, n: 3, safe: 14, go: .12, ms: 1200 }, medium: { noise: .0031, pow: .05, pos: .5, n: 6, safe: 40, go: .25, ms: 2500 }, hard: { noise: .0013, pow: .012, pos: 1, n: 7, safe: 110, go: .4, ms: 4500 } };
const gauss = () => (Math.random()+Math.random()+Math.random()+Math.random()-2)*1.7;
// Real contact throws the object ball slightly. Look at where it really sets off, and correct the aim.
function line(st, o, v, side, top) { let ux = o.ux, uy = o.uy; for (let n = 0; n < 3; n++) { const bs = load(st.b); strike(bs[0], { vx: ux*v, vy: uy*v, side, top }); let hit = false, k = 0; while (k++ < 9000 && !hit) if (!step(bs, (q, a, b) => { if (q === 'hit' && a.i === 0) hit = b.i === o.i; else if (q === 'hit') k = 9e9; })) break;
    if (!hit) return n ? [ux, uy] : null; const b = bs[o.i], m = Math.sqrt(b.vx*b.vx+b.vy*b.vy) || 1e-9, err = (b.vx*o.dy-b.vy*o.dx)/m, e = -err*D2*o.cut/o.d1; if (Math.abs(err) < .001) break; const x = ux-uy*e, y = uy+ux*e, q = Math.sqrt(x*x+y*y); ux = x/q; uy = y/q; } return [ux, uy]; }
async function think(s, level, pause) {
  const V = LEVELS[level], me = s.turn, t0 = Date.now(); let t = t0, cx = s.b[0][0], cy = s.b[0][1]; const late = f => Date.now()-t0 > V.ms*f, rest = async () => { if (pause && Date.now()-t > 10) { await pause(); t = Date.now(); } };
  if (s.hand && s.broke) { let bv = -1; for (const [x, y] of [[.15,.08],[-.15,.08],[0,.12],[.22,.03],[-.22,.03],[.08,.2],[-.08,.2],[.26,.01],[-.26,.01]]) { const [X, Y] = freeSpot(s.b, W/2+x, BAULK+y), v = best(Object.assign({}, s, { b: [[X, Y]].concat(s.b.slice(1)) })); if (v > bv) { bv = v; cx = rnd(X); cy = rnd(Y); } } }
  if (!s.broke) { const k = Math.random() < .5 ? 1 : -1; cx = rnd(W/2+k*(.13+Math.random()*.08)); cy = rnd(BAULK+.06); }
  const st = Object.assign({}, s, { b: [[cx, cy]].concat(s.b.slice(1)) }); let pick = null, pv = -1e9;
  const odds = o => { const z = 1.5*o.tol/V.noise; return Math.min(.99, z/Math.sqrt(z*z+1.1)); };
  const offer = (sh, p) => { const to = resolve(st, sh); let v;
    if (to.won >= 0) v = to.won === me ? 1e3 : -1e3; else if (to.why === 'respot') v = 0;
    else if (to.turn === me) v = p*(12+6*to.got+90*V.pos*best(to)+(V.pos ? 0 : Math.random()*8)) - (1-p)*42;
    else if (to.back) v = -60-14*to.got-(to.free ? 40 : 0)-(to.hand ? 20 : 0); else { const b = best(to); v = -55*b+(V.pos ? 10*(to.b[0][1]/L)+(snookered(to) ? 16 : 0) : Math.random()*20); }
    if (v > pv) { pv = v; pick = sh; } };
  const O = options(st).map(o => ({ o, p: odds(o) })).sort((a, b) => b.p*(10+4*val(st, b.o.i))-a.p*(10+4*val(st, a.o.i))).slice(0, V.n); let top1 = 0;
  for (const { o, p } of O) { if (late(.65)) break; const base = Math.sqrt(2*MU_R*G*(o.d1*.6+o.d2/(o.cut*o.cut))*1.9)+.35;
    for (const f of V.pos === 1 ? [.85, 1.1, 1.5, 2.1, 2.9] : V.pos ? [1, 1.4, 2] : [1.35]) for (const top of V.pos === 1 ? [0, .8, -.8] : V.pos ? [0, -.6] : [0]) { const v = Math.min(base*f, 5.6), u = line(st, o, v, 0, top); if (!u) continue; offer({ cx, cy, vx: u[0]*v, vy: u[1]*v, side: 0, top }, p*(f > 1.7 ? .94 : 1)); await rest(); if (late(.65)) break; } top1 = Math.max(top1, p); }
  if (top1 < V.go || pv < 0) {   // nothing easy on: play safe, or find a way to hit something
    const on = []; for (let i = 1; i < N; i++) if (st.b[i] && isOn(st, i)) { const dx = st.b[i][0]-cx, dy = st.b[i][1]-cy, d = Math.sqrt(dx*dx+dy*dy); for (const h of [-.96,-.8,-.5,0,.5,.8,.96]) { const a = Math.sqrt(1-h*h)*D2, gx = st.b[i][0]-dx/d*a-dy/d*h*D2, gy = st.b[i][1]-dy/d*a+dx/d*h*D2; if (clear(st.b, cx, cy, gx, gy, R, i)) { const x = gx-cx, y = gy-cy, m = Math.sqrt(x*x+y*y) || 1; on.push([x/m, y/m, m]); } } }
    const n = V.safe; if (on.length) for (let k = 0; k < n && !late(1); k++) { const q = on[Math.floor(Math.random()*on.length)], v = (s.broke ? .7 : 2)+Math.random()*(s.broke ? 2.6 : 1.6), side = V.pos === 1 && Math.random() < .5 ? Math.random()*1.4-.7 : 0; offer({ cx, cy, vx: q[0]*v, vy: q[1]*v, side, top: 0 }, 0); await rest(); }
    else for (let k = 0; k < n*2.5 && !late(1.4); k++) { const a = Math.random()*6.28319, v = 1.6+Math.random()*2.4; offer({ cx, cy, vx: Math.cos(a)*v, vy: Math.sin(a)*v, side: 0, top: 0 }, 0); await rest(); } }
  if (!pick) { const i = st.b.findIndex((p, i) => i && p && isOn(st, i)), dx = st.b[i][0]-cx, dy = st.b[i][1]-cy, d = Math.sqrt(dx*dx+dy*dy); pick = { cx, cy, vx: dx/d*2, vy: dy/d*2, side: 0, top: 0 }; }
  const a = gauss()*V.noise, f = 1+gauss()*V.pow;
  return { cx, cy, vx: (pick.vx-pick.vy*a)*f, vy: (pick.vy+pick.vx*a)*f, side: pick.side, top: pick.top };
}
// Was that shot worth a comment? Returns { k: 'good' | 'bad', t: seconds after the strike }, or null.
function judge(s, shot, to) {
  if (to.why === 'concede' || to.won >= 0) return null;
  const from = Object.assign({}, s, { b: s.b.slice() }), pots = []; from.b[0] = [shot.cx, shot.cy]; let first = -1, tHit = 0, tWall = 0, tAfter = 0;
  const { n } = play(from, shot, (k, a, b, t) => { if (k === 'hit') { if (first < 0 && a.i === 0) { first = b.i; tHit = t; } } else if (k === 'pot') pots.push({ i: a.i, p: a.pk, t }); else { if (first < 0 && !tWall) tWall = t; if (a.i === first && !tAfter) tAfter = t; } });
  const white = pots.find(q => !q.i), end = pots.length ? pots[pots.length-1].t : 0;
  if (white) return { k: 'bad', t: white.t+.5 };
  if (to.why === 'miss') return { k: 'bad', t: (tWall || n*DT)+.5 };
  if (to.why === 'wrong') return { k: 'bad', t: tHit+.7 };
  if (to.why === 'potwrong') return { k: 'bad', t: end+.6 };
  const opts = options(from);
  if (to.why === 'pot') { if (pots.length > 1) return { k: 'good', t: end+.5 }; const q = pots[0], o = opts.find(o => o.i === q.i && o.p === q.p); return !o || o.ease < .4 ? { k: 'good', t: q.t+.4 } : null; }   // a double, plant, long one or thin cut
  if (!pots.length && first > 0) { const v = Math.sqrt(shot.vx*shot.vx+shot.vy*shot.vy), o = opts.find(o => o.i === first && o.ease > .8 && (o.ux*shot.vx+o.uy*shot.vy)/v > .99); if (o && v > .5) return { k: 'bad', t: (tAfter || tHit+.5)+.5 }; }   // missed a sitter
  return null;
}
function tight(s, sh) { const v = Math.sqrt(sh.vx*sh.vx+sh.vy*sh.vy), ux = sh.vx/v, uy = sh.vy/v; let b = 1e9;
  for (let i = 1; i < N; i++) { const p = s.b[i]; if (!p) continue; const dx = p[0]-sh.cx, dy = p[1]-sh.cy, along = dx*ux+dy*uy, off = dx*uy-dy*ux; if (along <= 0 || off*off >= D2*D2) continue; b = Math.min(b, Math.sqrt(dx*dx+dy*dy)-D2); } return b < .02; }
const okState = s => s.rule === 'sn' && REDS.includes(s.reds) && s.b.length === N && [s.on, s.brk, s.free, s.back].every(Number.isInteger) && s.on >= 0 && s.on < 9 && [s.pts, s.hi].every(a => Array.isArray(a) && a.length === 2 && a.every(v => Number.isInteger(v) && v >= 0 && v < 1000));
const api = { N, VMAX, DR, SPOTS, AIMS, okState, place, putBack, remaining, lowest, tight, judge, W, L, R0: R, R1: R, CC, RJ, CM, RM, BAULK, SPOT, POCKETS, DT, type, rad, rnd, load, strike, step, rack, fresh, left, isOn, clear, snookered, freeSpot, respot, resolve, concede, options, line, think };
if (typeof module !== 'undefined') module.exports = api; else root.Snooker = api;
})(typeof self !== 'undefined' ? self : this);
