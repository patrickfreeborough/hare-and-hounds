// Hare & Hounds engine: physics, blackball rules, computer player.
// The physics uses only + - * / and sqrt with a fixed step, so two phones replay a shot identically.
(function (root) {
'use strict';
const W = 0.9144, L = 1.8288, R0 = 0.0238, R1 = 0.0254;   // UK 7ft table; the white is slightly smaller
const M0 = 0.82, G = 9.81, DT = 0.001;
const MU_S = 0.2, MU_R = 0.013, SPIN_DECAY = 10.9;
const CC = 0.083, RJ = 0.04, CM = 0.078, RM = 0.03;       // cushion ends and jaw radii: corner, middle
const BAULK = L * 0.8, SPOT = [W / 2, L / 4];
const POCKETS = [[-.012,-.012,.047],[W+.012,-.012,.047],[-.036,L/2,.042],[W+.036,L/2,.042],[-.012,L+.012,.047],[W+.012,L+.012,.047]];
const AIMS = [[.004,.004],[W-.004,.004],[-.008,L/2],[W+.008,L/2],[.004,L-.004],[W-.004,L-.004]];
const JAWS = [];
for (const x of [-RJ, W + RJ]) for (const y of [CC, L - CC]) JAWS.push([x, y, RJ]);
for (const y of [-RJ, L + RJ]) for (const x of [CC, W - CC]) JAWS.push([x, y, RJ]);
for (const x of [-RM, W + RM]) for (const y of [L/2 - CM, L/2 + CM]) JAWS.push([x, y, RM]);

const type = i => i === 0 ? 0 : i < 8 ? 1 : i < 15 ? 2 : 3;  // 1 red, 2 yellow, 3 black
const rad = i => i ? R1 : R0;
const rnd = v => Math.round(v * 1e5) / 1e5;

function load(b) {
  return b.map((p, i) => ({ i, x: p ? p[0] : 0, y: p ? p[1] : 0, on: !!p, vx:0, vy:0, wx:0, wy:0, wz:0, R: rad(i), m: i ? 1 : M0, mv:false }));
}
// Cue on ball. side/top run -1..1 across the tip's safe area, half the ball's radius (further out miscues).
// Hitting off-centre puts energy into spin, so the ball leaves slower.
function strike(c, s) {
  const o2 = .25*(s.side*s.side + s.top*s.top), k = 1.19/(1.19 + 2.5*o2), vx = s.vx*k, vy = s.vy*k, q = 1.25/c.R;
  c.vx = vx; c.vy = vy; c.mv = true;
  c.wx = -vy*q*s.top; c.wy = vx*q*s.top; c.wz = -q*s.side*Math.sqrt(vx*vx + vy*vy);
}
// Cushion: the nose meets the ball above its centre, so the push and the rubber's grip act in 3D (after Han, 2005).
const SN = 0.27, CN = Math.sqrt(1 - SN*SN), MU_C = 0.17;
function wall(b, nx, ny, pen, ev) {
  b.x -= nx * pen; b.y -= ny * pen;
  const vn = b.vx*nx + b.vy*ny; if (vn <= 0) return;
  const R = b.R, Nx = nx*CN, Ny = ny*CN, Nz = SN, e = vn > 4 ? .7 : .88 - .045*vn, J = (1+e)*vn*CN;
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
  const mu = a.m*b.m/(a.m+b.m), J = (vn > .05 ? 1.94 : 1.5)*vn*mu, tx = -ny, ty = nx;
  const ut = (a.vx-b.vx)*tx + (a.vy-b.vy)*ty + a.R*a.wz + b.R*b.wz, uz = a.R*(a.wx*ny - a.wy*nx) + b.R*(b.wx*ny - b.wy*nx);
  const u = Math.sqrt(ut*ut + uz*uz);
  if (u > 1e-9) { let f = u*mu/3.5; const g = (.01 + .108/(1 + 1.088*u + .6*u*u))*J; if (f > g) f = g; f = -f/u;
    const pt = f*ut, pz = f*uz, qa = 2.5/(a.m*a.R), qb = 2.5/(b.m*b.R);
    a.vx += pt*tx/a.m; a.vy += pt*ty/a.m; b.vx -= pt*tx/b.m; b.vy -= pt*ty/b.m;
    a.wz += qa*pt; b.wz += qb*pt; a.wx += qa*ny*pz; a.wy -= qa*nx*pz; b.wx += qb*ny*pz; b.wy -= qb*nx*pz; }
  a.vx -= J*nx/a.m; a.vy -= J*ny/a.m; b.vx += J*nx/b.m; b.vy += J*ny/b.m;
  a.mv = b.mv = true; if (ev) ev('hit', a, b, vn); return true;
}
function step(bs, ev) {
  let moving = false;
  for (const b of bs) {
    if (!b.on || !b.mv) continue;
    let ux = b.vx - b.R*b.wy, uy = b.vy + b.R*b.wx, u = Math.sqrt(ux*ux + uy*uy);
    if (u > 3.5 * MU_S * G * DT) {
      const ax = -MU_S*G*ux/u*DT, ay = -MU_S*G*uy/u*DT;
      b.vx += ax; b.vy += ay; b.wx += 2.5/b.R*ay; b.wy -= 2.5/b.R*ax;
    } else {
      b.vx -= ux*2/7; b.vy -= uy*2/7;
      const v = Math.sqrt(b.vx*b.vx + b.vy*b.vy), d = MU_R*G*DT;
      if (v <= d) { b.vx = b.vy = 0; } else { b.vx -= b.vx/v*d; b.vy -= b.vy/v*d; }
      b.wx = -b.vy/b.R; b.wy = b.vx/b.R;
    }
    const s = SPIN_DECAY*DT; b.wz = b.wz > s ? b.wz - s : b.wz < -s ? b.wz + s : 0;
    if (b.vx === 0 && b.vy === 0 && b.wx === 0 && b.wy === 0) { b.wz = 0; b.mv = false; continue; }
    moving = true;
    b.x += b.vx*DT; b.y += b.vy*DT;
    const R = b.R, x = b.x, y = b.y;
    if (x < .06 || x > W-.06 || y < .06 || y > L-.06) {
      for (let p = 0; p < 6; p++) { const P = POCKETS[p], dx = x-P[0], dy = y-P[1];
        if (dx*dx + dy*dy < P[2]*P[2]) { b.on = false; b.mv = false; b.pk = p; ev && ev('pot', b, null, Math.sqrt(b.vx*b.vx+b.vy*b.vy)); break; } }
      if (!b.on) continue;
      const side = (y > CC && y < L/2-CM) || (y > L/2+CM && y < L-CC), end = x > CC && x < W-CC;
      if (side) { if (x < R) wall(b, -1, 0, R-x, ev); else if (x > W-R) wall(b, 1, 0, x-(W-R), ev); }
      if (end) { if (y < R) wall(b, 0, -1, R-y, ev); else if (y > L-R) wall(b, 0, 1, y-(L-R), ev); }
      for (const J of JAWS) { const dx = J[0]-b.x, dy = J[1]-b.y, q = J[2]+R, d2 = dx*dx+dy*dy;
        if (d2 < q*q) { const d = Math.sqrt(d2); wall(b, dx/d, dy/d, q-d, ev); } }
      if (b.x < -.05 || b.x > W+.05 || b.y < -.05 || b.y > L+.05) { b.on = b.mv = false; b.pk = (b.x > W/2 ? 1 : 0) + (b.y > L*.7 ? 4 : b.y > L*.3 ? 2 : 0); ev && ev('pot', b, null, 1); }
    }
  }
  for (let i = 0; i < 16; i++) { const a = bs[i]; if (!a.on) continue;
    for (let j = i+1; j < 16; j++) { const b = bs[j]; if (!b.on || !(a.mv || b.mv)) continue;
      const dx = b.x-a.x; if (dx > .052 || dx < -.052) continue;
      const dy = b.y-a.y, q = a.R+b.R, d2 = dx*dx+dy*dy; if (d2 >= q*q) continue;
      const d = Math.sqrt(d2) || 1e-9, nx = dx/d, ny = dy/d, tm = a.m+b.m, pen = q-d;
      a.x -= nx*pen*b.m/tm; a.y -= ny*pen*b.m/tm; b.x += nx*pen*a.m/tm; b.y += ny*pen*a.m/tm;
      if (contact(a, b, nx, ny, ev)) moving = true;
    } }
  return moving;
}

/* ---------- rules: 'bb' blackball, 'int' International (ball in hand). hand: 1 baulk, 2 anywhere ---------- */
function rack() {
  const p = [1, 8,2, 3,15,9, 10,4,11,5, 6,12,13,7,14], b = Array(16).fill(0), g = R1*2 + .0002; let k = 0;
  b[0] = [W/2, rnd(BAULK + .06)];
  for (let r = 0; r < 5; r++) for (let c = 0; c <= r; c++)
    b[p[k++]] = [rnd(SPOT[0] + (c - r/2)*g + (Math.random()-.5)*1e-4), rnd(SPOT[1] + (2-r)*g*.8660254 + (Math.random()-.5)*1e-4)];
  return b;
}
const fresh = (breaker, score, n, rule) => ({ rule: rule === 'int' ? 'int' : 'bb', n: n||1, b: rack(), turn: breaker, breaker, g: [0,0], free: 0, hand: 1, broke: 0, score: score||[0,0], won: -1, why: '' });
const left = (s, t) => { let n = 0; for (let i = 1; i < 16; i++) if (s.b[i] && type(i) === t) n++; return n; };
function isOn(s, i, who) { const t = type(i); if (!t) return false; if (!s.broke || s.free) return true;
  const g = s.g[who === undefined ? s.turn : who]; if (!g) return t !== 3; return left(s, g) ? t === g : t === 3; }
function clear(b, x0, y0, x1, y1, r, skipA, skipB) {
  const dx = x1-x0, dy = y1-y0, l2 = dx*dx+dy*dy || 1e-9;
  for (let i = 1; i < 16; i++) { if (!b[i] || i === skipA || i === skipB) continue;
    let t = ((b[i][0]-x0)*dx + (b[i][1]-y0)*dy)/l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const ex = x0+dx*t-b[i][0], ey = y0+dy*t-b[i][1], q = r+R1-.0003; if (ex*ex+ey*ey < q*q) return false; }
  return true;
}
function snookered(s) {
  const c = s.b[0];
  for (let i = 1; i < 16; i++) { if (!s.b[i] || !isOn(s, i)) continue;
    const dx = s.b[i][0]-c[0], dy = s.b[i][1]-c[1], d = Math.sqrt(dx*dx+dy*dy), q = R0+R1;
    for (let k = -8; k <= 8; k++) { const o = k/8*.985*q, a = Math.sqrt(q*q-o*o);
      if (clear(s.b, c[0], c[1], s.b[i][0]-dx/d*a-dy/d*o, s.b[i][1]-dy/d*a+dx/d*o, R0, i)) return false; } }
  return true;
}
function freeSpot(b, x, y, r, skip) {
  const ok = (x, y) => b.every((p, i) => !p || i === skip || (p[0]-x)**2 + (p[1]-y)**2 > (r+rad(i)+.0005)**2);
  if (ok(x, y)) return [x, y];
  for (let q = .01; q < .6; q += .01) for (let a = 0; a < 16; a++) { const X = x+q*Math.cos(a*.3927), Y = y+q*Math.sin(a*.3927);
    if (X > r && X < W-r && Y > BAULK && Y < L-r && ok(X, Y)) return [X, Y]; }
  return [x, y];
}
function spotBlack(b) { // on its spot, or as near as possible towards the top cushion, then the bottom
  const ok = y => b.every((p, i) => !p || i === 15 || (p[0]-SPOT[0])**2 + (p[1]-y)**2 > (R1+rad(i)+.0003)**2);
  for (let y = SPOT[1]; y > R1; y -= .002) if (ok(y)) return [SPOT[0], rnd(y)];
  for (let y = SPOT[1]; y < L-R1; y += .002) if (ok(y)) return [SPOT[0], rnd(y)];
  return SPOT.slice();
}
// Play a shot to its end without drawing it, and apply the rules.
function resolve(s, shot) {
  const from = Object.assign({}, s, { b: s.b.slice() }); from.b[0] = [shot.cx, shot.cy];
  const bs = load(from.b), pots = []; let first = -1, cush = false, cross = new Set();
  for (let i = 1; i < 16; i++) if (from.b[i] && isOn(from, i)) { const dx = from.b[i][0]-shot.cx, dy = from.b[i][1]-shot.cy;
    if (Math.sqrt(dx*dx+dy*dy) < R0+R1+.0008 && s.broke) first = i; }
  const intl = s.rule === 'int', snk = s.broke && !intl ? snookered(from) : false;
  strike(bs[0], shot);
  const ev = (k, a, b) => { if (k === 'hit') { if (first < 0 && a.i === 0) first = b.i; } else if (k === 'pot') pots.push(a.i); else if (first >= 0) cush = true; };
  let k = 0; while (step(bs, ev) && k < 40000) { k++; if (!s.broke && k % 8 === 0) for (let i = 1; i < 16; i++) if (bs[i].on && bs[i].y > L/2+R1) cross.add(i); }
  const to = Object.assign({}, s, { n: s.n+1, b: bs.map(b => b.on ? [rnd(b.x), rnd(b.y)] : 0), g: s.g.slice(), score: s.score.slice(), free: 0, hand: 0, broke: 1, why: '' });
  const me = s.turn, op = 1-me, scratch = !to.b[0], col = pots.filter(i => type(i) === 1 || type(i) === 2), black = pots.includes(15);
  if (scratch) to.b[0] = freeSpot(to.b, W/2, BAULK+.06, R0, 0).map(rnd);
  to.pots = pots;
  if (intl && !s.broke) {   // three points: each ball potted or sent past the middle pockets
    pots.forEach(i => i && cross.add(i));
    if (cross.size < 3) { const f = fresh(op, s.score, s.n+1, s.rule); f.breaker = s.breaker; f.why = 'rebreak'; return f; }
    if (black) to.b[15] = spotBlack(to.b);
    if (scratch) { to.turn = op; to.hand = 1; to.why = 'inoff'; }
    else if (col.length) to.why = 'pot'; else { to.turn = op; to.why = black ? 'blackspot' : 'over'; }
    return to;
  }
  if (!s.broke && black) { const f = fresh(me, s.score, s.n+1, s.rule); f.breaker = s.breaker; f.why = 'rerack'; return f; }
  let foul = '';
  const g = s.g[me], own = g ? col.filter(i => type(i) === g) : col;
  if (scratch) foul = 'inoff';
  else if (first < 0) foul = 'miss';
  else if (!s.broke) { if (!col.length && cross.size < 2) foul = 'break'; }
  else if (!isOn(from, first)) foul = 'wrong';
  else if (!intl && g && !s.free && col.length && !own.length && !black) foul = 'theirs';
  else if (!pots.length && !cush && !snk) foul = 'cushion';
  if (black) {
    const win = !foul && g && !left(intl ? s : to, g);
    to.won = win ? me : op; to.score[to.won]++; to.why = win ? 'win' : foul ? 'blackfoul' : 'blackearly'; return to;
  }
  if (foul) { to.turn = op; to.free = intl ? 0 : 1; to.hand = intl ? 2 : 1; to.why = foul; return to; }
  if (s.broke && !s.free && !g && col.length) { const t = intl && first > 0 && col.some(i => type(i) !== type(col[0])) ? type(first) : type(col[0]); if (intl || col.every(i => type(i) === t)) { to.g[me] = t; to.g[op] = 3-t; to.why = 'groups'; } }
  if (s.free) { to.why = 'visit'; return to; }
  if (own.length) { if (!to.why) to.why = 'pot'; return to; }
  to.turn = op; to.why = intl && col.length ? 'swap' : 'over'; return to;
}
function concede(s, who) { const to = Object.assign({}, s, { n: s.n+1, score: s.score.slice(), won: 1-who, why: 'concede' }); to.score[1-who]++; return to; }

/* ---------- computer player ---------- */
function options(s, who) {
  const c = s.b[0], out = [], q = R0+R1;
  for (let i = 1; i < 16; i++) { if (!s.b[i] || !isOn(s, i, who)) continue;
    if (type(i) === 3 && !(s.g[who] && !left(s, s.g[who]))) continue;
    if (s.free && s.g[who] && type(i) !== s.g[who] && type(i) !== 3 ) continue;
    const [bx, by] = s.b[i];
    for (let p = 0; p < 6; p++) { let dx = AIMS[p][0]-bx, dy = AIMS[p][1]-by; const d2 = Math.sqrt(dx*dx+dy*dy) || 1e-6; dx /= d2; dy /= d2;
      if ((p === 2 || p === 3) && Math.abs(dx) < .55) continue;
      const gx = bx-dx*q, gy = by-dy*q; if (gx < R0 || gx > W-R0 || gy < R0 || gy > L-R0) continue;
      const ax = gx-c[0], ay = gy-c[1], d1 = Math.sqrt(ax*ax+ay*ay) || 1e-6, cut = (ax*dx+ay*dy)/d1; if (cut < .22) continue;
      if (!clear(s.b, bx, by, AIMS[p][0], AIMS[p][1], R1, i) || !clear(s.b, c[0], c[1], gx, gy, R0, i)) continue;
      out.push({ i, p, ux: ax/d1, uy: ay/d1, d1, d2, cut, ease: cut / (1 + 1.1*d1*d2/cut + .35*d2) }); } }
  return out.sort((a, b) => b.ease-a.ease);
}
const best = (s, who) => { const o = options(s, who); return o.length ? o[0].ease + (o[1] ? .15*o[1].ease : 0) : 0; };
const LEVELS = { easy: { noise: .013, pow: .12, pos: 0, n: 4 }, medium: { noise: .0055, pow: .06, pos: .5, n: 5 }, hard: { noise: .0009, pow: .02, pos: 1, n: 7 } };
const gauss = () => (Math.random()+Math.random()+Math.random()+Math.random()-2)*1.7;
async function think(s, level, pause) {
  const V = LEVELS[level], me = s.turn; let cx = s.b[0][0], cy = s.b[0][1], t = Date.now();
  const rest = async () => { if (pause && Date.now()-t > 10) { await pause(); t = Date.now(); } };
  if (!s.broke) { cx = rnd(W/2 + (Math.random() < .5 ? -1 : 1)*(.05+Math.random()*.1)); cy = rnd(BAULK+.05);
    const dx = SPOT[0]-cx, dy = SPOT[1]+.09-cy, d = Math.sqrt(dx*dx+dy*dy), v = level === 'easy' ? 7.2 : 8.5, a = gauss()*V.noise;
    return { cx, cy, vx: (dx/d - dy/d*a)*v, vy: (dy/d + dx/d*a)*v, side: 0, top: 0 }; }
  if (s.hand) { const at = (x, y) => Object.assign({}, s, { b: [[x, y]].concat(s.b.slice(1)) }); let bv = best(s, me)*(s.why === 'inoff' ? 0 : 1);
    if (s.hand === 2) { // anywhere: try spots behind each pottable ball
      for (let i = 1; i < 16; i++) { const g = s.g[me], t = type(i); if (!s.b[i] || (g ? t !== (left(s, g) ? g : 3) : t === 3)) continue;
        for (const A of AIMS) { let dx = A[0]-s.b[i][0], dy = A[1]-s.b[i][1]; const d = Math.sqrt(dx*dx+dy*dy) || 1e-6; dx /= d; dy /= d;
          for (const r of [.16, .3, .5]) for (const e of [0, .25, -.25]) { const x = s.b[i][0]-(dx-dy*e)*r, y = s.b[i][1]-(dy+dx*e)*r;
            if (x < .04 || x > W-.04 || y < .04 || y > L-.04 || !clear(s.b, x, y, x, y, R0)) continue; const v = best(at(x, y), me); if (v > bv+.02) { bv = v; cx = rnd(x); cy = rnd(y); } } } await rest(); }
    } else for (let i = 0; i < 9; i++) for (const y of [BAULK+.03, BAULK+.15, L-.08]) { const x = .06+i*(W-.12)/8;
      const [X, Y] = freeSpot(s.b, x, y, R0, 0), v = best(at(X, Y), me); if (v > bv+.02) { bv = v; cx = rnd(X); cy = rnd(Y); } } }
  const st = Object.assign({}, s, { b: [[cx, cy]].concat(s.b.slice(1)) });
  let pick = null, pv = -1e9;
  const tryShot = sh => { const to = resolve(st, sh); let v = Math.random();
    if (to.won >= 0) v += to.won === me ? 1e4 : -1e4;
    else if (to.turn === me && to.why !== 'rerack') { const n = (to.pots||[]).filter(i => type(i) === (s.g[me] || type(i))).length; v += (s.free && !n ? 20 : 100) + 8*n + 90*V.pos*best(to, me); }
    else v += (to.hand ? -260 : 0) - 80*(V.pos || .3)*best(to, 1-me);
    if (v > pv) { pv = v; pick = sh; } };
  for (const o of options(st, me).slice(0, V.n)) {
    const base = Math.sqrt(2*MU_R*G*(o.d1+o.d2)*1.5)/Math.sqrt(o.cut)*1.25 + .35;
    for (const f of V.pos ? [.95, 1.35, 1.95] : [1.3]) for (const top of V.pos === 1 ? [0, .8, -.8] : V.pos ? [0, -.6] : [0]) for (const e of [0, -.004, .004]) {
      const v = Math.min(base*f, 5.5), ux = o.ux-o.uy*e, uy = o.uy+o.ux*e;
      tryShot({ cx, cy, vx: ux*v, vy: uy*v, side: 0, top }); await rest(); } }
  if (pv < 60) for (let k = 0; k < 90; k++) { const a = (k+Math.random())/90*6.28319, v = [.9, 1.8, 3][k%3]; tryShot({ cx, cy, vx: Math.cos(a)*v, vy: Math.sin(a)*v, side: 0, top: 0 }); await rest(); }
  const a = gauss()*V.noise, f = 1+gauss()*V.pow;
  return { cx, cy, vx: (pick.vx-pick.vy*a)*f, vy: (pick.vy+pick.vx*a)*f, side: pick.side, top: pick.top };
}
// Was that shot worth a comment? Replays it quietly and returns { k: 'good' | 'bad', t: seconds after the strike }, or null.
function judge(s, shot, to) {
  if (to.why === 'concede' || to.won >= 0) return null;
  const from = Object.assign({}, s, { b: s.b.slice() }); from.b[0] = [shot.cx, shot.cy]; const bs = load(from.b), pots = []; let first = -1, tHit = 0, tWall = 0, tAfter = 0, n = 0; strike(bs[0], shot);
  while (n < 40000 && step(bs, (k, a, b) => { const t = n*DT; if (k === 'hit') { if (first < 0 && a.i === 0) { first = b.i; tHit = t; } } else if (k === 'pot') pots.push({ i: a.i, p: a.pk, t }); else { if (first < 0 && !tWall) tWall = t; if (a.i === first && !tAfter) tAfter = t; } })) n++;
  const white = pots.find(q => q.i === 0), g = s.g[s.turn], own = pots.filter(q => q.i && q.i !== 15 && (!g || type(q.i) === g)), end = own.length ? own[own.length-1].t : 0;
  if (white) return { k: 'bad', t: white.t+.5 };
  if (to.why === 'miss') return { k: 'bad', t: (tWall || n*DT)+.5 };
  if (!s.broke) return own.length > 1 ? { k: 'good', t: end+.6 } : null;
  if (to.why === 'wrong') return { k: 'bad', t: tHit+.7 };
  if (to.why === 'theirs') return { k: 'bad', t: pots[0].t+.6 };
  const opts = options(from, s.turn);
  if (own.length && to.turn === s.turn) { if (own.length > 1) return { k: 'good', t: end+.5 };
    const q = own[0], o = opts.find(o => o.i === q.i && o.p === q.p); return !o || o.ease < .36 ? { k: 'good', t: q.t+.4 } : null; }   // a double, plant, long one or thin cut
  if (!pots.length && first > 0) { const v = Math.sqrt(shot.vx*shot.vx+shot.vy*shot.vy), o = opts.find(o => o.i === first && o.ease > .66 && (o.ux*shot.vx+o.uy*shot.vy)/v > .985); if (o && v > .5) return { k: 'bad', t: (tAfter || tHit+.5)+.5 }; }   // missed a sitter
  return null;
}
// Is the white almost touching (within 2 cm of) the ball this shot is played straight into?
function tight(s, sh) { const v = Math.sqrt(sh.vx*sh.vx+sh.vy*sh.vy), ux = sh.vx/v, uy = sh.vy/v, D = R0+R1; let best = 1e9;
  for (let i = 1; i < s.b.length; i++) { const b = s.b[i]; if (!b) continue; const dx = b[0]-sh.cx, dy = b[1]-sh.cy, along = dx*ux+dy*uy, off = dx*uy-dy*ux; if (along <= 0 || off*off >= D*D) continue; best = Math.min(best, Math.sqrt(dx*dx+dy*dy)-D); } return best < .02; }
const api = { tight, judge, W, L, R0, R1, CC, RJ, CM, RM, BAULK, SPOT, POCKETS, DT, type, rad, rnd, load, strike, step, rack, fresh, left, isOn, clear, snookered, freeSpot, resolve, concede, options, think };
if (typeof module !== 'undefined') module.exports = api; else root.Engine = api;
})(typeof self !== 'undefined' ? self : this);
