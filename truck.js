// Big Wheels: the truck's physics and the 100 levels. No drawing in here, so the same code can be driven by a robot to prove every level can be finished.
// Metres and seconds. The track runs along +x and wanders sideways; t is the distance off its centre line, u the distance into an obstacle.
(function (root) {
'use strict';
const sin = Math.sin, cos = Math.cos, PI = Math.PI, clamp = (v, a, b) => v < a ? a : v > b ? b : v, mix = (a, b, k) => a+(b-a)*k, smooth = k => { k = clamp(k, 0, 1); return k*k*(3-2*k); };
const WORLDS = ['Farm', 'Forest', 'Beach', 'Desert', 'Quarry', 'Swamp', 'Snow', 'Canyon', 'Volcano', 'Moon'];
const NAMES = { hump: 'Hump', logs: 'Logs', whoops: 'Bumps', water: 'Water', gap: 'Jump', rocks: 'Rocks', cars: 'Crushed cars', steps: 'Steps', mud: 'Mud', blocks: 'Weave', bank: 'Side slope', bridge: 'Bridge', hill: 'Hill climb', ice: 'Ice', lift: 'Moving bridge', slalom: 'Slalom', mover: 'Sliding blocks' };
// the level each obstacle first turns up on
const FROM = { slalom: 1, logs: 1, rocks: 1, hump: 1, blocks: 2, gap: 2, cars: 3, whoops: 3, water: 4, steps: 5, mover: 6, mud: 7, bridge: 8, bank: 9, hill: 11, ice: 13, lift: 15 };
const LOVES = [['logs','mud','hump'], ['logs','mud','bridge'], ['whoops','water','bridge'], ['whoops','hump','gap'], ['rocks','steps','cars'], ['mud','water','bridge'], ['ice','hill','bank'], ['gap','bridge','bank'], ['gap','rocks','lift'], ['gap','hump','lift']];
const rng = s => () => { s = s+0x6D2B79F5|0; let t = Math.imul(s^s>>>15, 1|s); t = t+Math.imul(t^t>>>7, 61|t)^t; return ((t^t>>>14)>>>0)/4294967296; };
const RESEED = {"5":1,"6":2,"10":1,"12":1,"27":1,"53":1,"71":2,"79":1,"82":1,"91":3,"92":1,"93":4,"94":4,"95":5,"96":12,"97":13,"98":6,"99":9,"100":3};   // level: extra seed, for layouts the robot driver could not finish

// ---- obstacles. make(d, r, hw) gives { len, h(u,t,time) added to the ground, objs, grip, drag, v: a sensible speed, aim(u): best line, pit }
const PIT = -9;
const path = way => u => { for (let i = 1; i < way.length; i++) if (u < way[i][0]) return mix(way[i-1][1], way[i][1], smooth((u-way[i-1][0])/(way[i][0]-way[i-1][0]))); return way[way.length-1][1]; };
const MAKE = {
  slalom(d, r) { const n = 3+Math.round(d*3), gap = 9.2-1.5*d, objs = [], way = [[0, 0]]; let s = r() < .5 ? -1 : 1; for (let i = 0; i < n; i++) { const u = 5.2+i*gap; objs.push({ k: 'wall', post: 1, u, a: s*.8-.7, b: s*.8+.7, H: 1.3 }); way.push([u-1, -s*1.6], [u+1, -s*1.6]); s = -s; } const len = 8.4+(n-1)*gap; way.push([len+2, 0]); return { len, objs, v: 5.8-1.5*d, aim: path(way) }; },
  mover(d, r, hw) { const n = 1+Math.round(d*1.6), gap = 9.5, objs = [], A = hw-1.3; for (let i = 0; i < n; i++) objs.push({ k: 'mover', u: 5.5+i*gap, W: 1+.2*d, H: 1.3, A, w: 2*PI/(6.4-1.2*d), p: r()*6, s: r() < .5 ? -1 : 1 }); return { len: 8.5+(n-1)*gap, objs, v: 6, aim: u => (objs.find(o => u < o.u+2.4) || objs[n-1]).s*(hw-1.65) }; },
  hump(d, r) { const len = 10-1.5*d, H = .55+.95*d+r()*.15; return { len, h: u => H*.5*(1-cos(2*PI*u/len)), v: 7 }; },
  whoops(d, r) { const n = 3+Math.round(d*3), w = 4.2-.7*d, H = .28+.42*d; return { len: n*w, h: u => H*.5*(1-cos(2*PI*u/w)), v: 6.5-1.5*d }; },
  logs(d, r) { const n = 1+Math.round(d*4+r()*.8), gap = 3.4-.9*d, objs = []; for (let i = 0; i < n; i++) { const R = .22+.19*d+r()*.04; objs.push({ k: 'log', u: 1.5+i*gap, R, y: R*.32 }); } return { len: 3+(n-1)*gap, objs, v: 5.5-1.5*d }; },
  water(d) { const len = 9+5*d, D = .75+.5*d; return { len, h: u => -D*smooth(u/2.6)*smooth((len-u)/2.6), water: -.28, drag: .55+.5*d, grip: .9, v: 8 }; },
  mud(d) { const len = 8+7*d, D = .35+.2*d; return { len, h: u => -D*smooth(u/2)*smooth((len-u)/2)+.07*sin(u*2.6), mud: 1, drag: .7+.6*d, grip: .62-.14*d, v: 9 }; },
  ice(d, r) { const len = 11+9*d, k = (r() < .5 ? -1 : 1)*(.02+.07*d); return { len, h: (u, t) => k*t*smooth(u/3)*smooth((len-u)/3), ice: 1, grip: .42-.16*d, v: 7-1.5*d }; },
  gap(d, r) { const R = .55+.75*d, G = 1.8+3.6*d, L = 5+d, D = L+1.5; return { len: L+G+D, pit: 1, edge: [L, L+G], R, h: u => u < L ? R*Math.pow(clamp(u/L, 0, 1), 1.6) : u < L+G ? PIT : R*.8*Math.pow(clamp((L+G+D-u)/D, 0, 1), 1.3), v: 6.8+4.6*d }; },
  rocks(d, r, hw) { const n = 9+Math.round(d*16), len = 9+6*d, objs = []; for (let i = 0; i < n; i++) { const R = .5+r()*(.4+.35*d); objs.push({ k: 'rock', u: 1.2+(len-2.4)*(i+r()*.8)/n, t: (r()*2-1)*(hw-.4), R, H: R*(.42+.26*d), s: r() }); } return { len, objs, v: 5-1.4*d }; },
  cars(d, r) { const n = 1+Math.round(d*2.2), gap = 3-.5*d, objs = [], S = .62+.38*d; for (let i = 0; i < n; i++) objs.push({ k: 'cars', u: 2.2+i*gap, S, off: r()*4, s: r() }); return { len: 4.4+(n-1)*gap, objs, v: 6-1.4*d }; },
  steps(d) { const n = 2+Math.round(d*2.4), rise = .22+.23*d, run = 2.3-.4*d, up = n*run, top = up+2.5, H = n*rise, len = top+H*2.7; return { len, h: u => u < up ? rise*Math.min(n, Math.floor(u/run)+clamp((u%run)/.14, 0, 1)) : u < top ? H : H*(1-(u-top)/(len-top)), steps: 1, v: 5.5-1.2*d }; },
  blocks(d, r, hw) { const n = 2+Math.round(d*2), gap = 11-1.8*d, w = 4.7-.75*d, objs = []; let s = r() < .5 ? -1 : 1; const way = []; for (let i = 0; i < n; i++) { const c = s*(hw-w/2); objs.push({ k: 'wall', u: 4.4+i*gap, a: s > 0 ? -hw-1.4 : c+w/2, b: s > 0 ? c-w/2 : hw+1.4, H: 1.5 }); way.push([3.3+i*gap, c], [5.7+i*gap, c]); s = -s; } const len = 7.6+(n-1)*gap; way.unshift([0, 0]); way.push([len+2, 0]); return { len, objs, v: 5.6-1.5*d, aim: path(way) }; },
  bank(d, r) { const len = 13+6*d, k = (r() < .5 ? -1 : 1)*(.17+.27*d); return { len, h: (u, t) => k*t*smooth(u/4)*smooth((len-u)/4), v: 7-1.5*d, lean: k }; },
  bridge(d, r, hw) { const len = 8+7*d, W = 2.5-.72*d, o = (r()*2-1)*1.6*d; return { len: len+3, pit: 1, edge: [1.5, len+1.5], h: (u, t) => u > 1.5 && u < len+1.5 ? Math.abs(t-o) < W ? .04 : PIT : 0, plank: { a: 1.5, b: len+1.5, W, o }, v: 6-1.6*d, aim: () => o }; },
  hill(d) { const s = Math.tan((15+16*d)*PI/180), H = 2.2+2*d, up = H/s, top = up+4, len = top+up; return { len, h: u => u < up ? mix(H*u/up, H*smooth(u/up), .35) : u < top ? H : mix(H*(len-u)/up, H*smooth((len-u)/up), .35), v: 9 }; },
  lift(d, r, hw) { const G = 6+2*d, A = .3+.6*d, w = 2*PI/(4.6-1.2*d), p = r()*6, len = G+4; return { len, pit: 1, edge: [2, 2+G], move: 1, lift: { a: 2.15, b: 1.85+G, y: T => A*sin(w*T+p), W: 2.9 }, h: (u, t, T) => u > 2 && u < 2+G ? u > 2.15 && u < 1.85+G && Math.abs(t) < 2.9 ? A*sin(w*T+p) : PIT : 0, vy: T => A*w*cos(w*T+p), A, w, p, v: 5.5 }; }
};

function level(n) {
  n = clamp(Math.round(n), 1, 100); const r = rng(n*7919+101+(RESEED[n] || 0)*131), world = Math.floor((n-1)/10), d = clamp(.26+.74*Math.pow((n-1)/99, .85)+((n-1)%10/9-.5)*.04, 0, 1), hw = 5-1.1*d, lip = Math.max(0, .95-1.4*d), g = world === 9 ? 6.4 : 11;
  const pool = Object.keys(FROM).filter(k => FROM[k] <= n), love = LOVES[world].filter(k => FROM[k] <= n), count = 6+Math.round(d*10), list = []; let last = '';
  for (let i = 0; i < count; i++) { let k; const fresh = Object.keys(FROM).find(k => FROM[k] === n || (n === 1 && i === 0 && k === 'slalom')); if (i === 1 && FROM[fresh] === n && n > 1) k = fresh; else do k = i%3 === 2 && last !== 'slalom' && last !== 'blocks' ? ['slalom', 'blocks', 'mover'].filter(k => FROM[k] <= n)[Math.floor(r()*2.99)%(n < 2 ? 1 : n < 6 ? 2 : 3)] : r() < .42 && love.length ? love[Math.floor(r()*love.length)] : pool[Math.floor(r()*pool.length)]; while (k === last && pool.length > 1); last = k; list.push(k); }
  let x = 11; const feats = list.map((k, i) => { const dd = clamp(d*.92+(r()-.5)*.16, 0, 1), f = MAKE[k](dd, r, hw); f.k = k; f.d = dd; f.x = x; x += f.len+mix(7.4, 5, d)+(f.v > 9 ? 2 : 0); if (list[i+1] === 'gap') x += 3+3*d; return f; });
  const finish = x+2, end = finish+13, bend = Math.min(.46, .16+.36*d), w1 = 46+r()*16, p1 = r()*6, w2 = 27+r()*8, p2 = r()*6, a1 = bend*w1/(2*PI)*.72, a2 = bend*w2/(2*PI)*.42, e1 = .5+1.3*d, p3 = r()*6, c0 = a1*sin(p1)+a2*sin(p2), e0 = e1*sin(p3), ease = x => smooth((x+2)/14);
  const c = x => ease(x)*(a1*sin(2*PI*x/w1+p1)+a2*sin(2*PI*x/w2+p2)-c0), E = x => ease(x)*(e1*sin(2*PI*x/58+p3)-e0);
  let cur = 0; const at = x => { while (cur > 0 && x < feats[cur].x) cur--; while (cur < feats.length-1 && x >= feats[cur+1].x) cur++; const f = feats[cur]; return x >= f.x && x < f.x+f.len ? f : null; };
  const edge = hw+1.6, side = t => { const a = Math.abs(t); return lip && a > hw ? lip*smooth((a-hw)/1.1) : 0; };
  // the ground itself, without logs, rocks, cars or planks
  function ground(x, z, T) { if (x < -7 || x > end) return -30; const t = z-c(x); if (t > edge || t < -edge) return -30; const f = at(x); let h = 0; if (f && f.h) { h = f.h(x-f.x, t, T || 0); if (h <= PIT+1) return E(x)+PIT; } return E(x)+h+side(t); }
  function objH(f, u, t, x, T) { let m = -99; for (const o of f.objs) { const q = u-o.u; if (o.k === 'log') { if (q < o.R && q > -o.R) m = Math.max(m, o.y+Math.sqrt(o.R*o.R-q*q)); }
      else if (o.k === 'rock') { const b = t-o.t, e = (q*q+b*b)/(o.R*o.R); if (e < 1) m = Math.max(m, o.H*Math.sqrt(1-e)); }
      else if (o.k === 'cars') { const a = Math.abs(q); if (a < 1.05) { const v = ((t+o.off+400)%4.2)-2.1, b = Math.abs(v), roof = b < .95 ? .92 : b < 1.95 ? .56 : .1; m = Math.max(m, roof*o.S*clamp((1.05-a)/.3, 0, 1)); } }
      else if (o.k === 'mover') { if (q < .7 && q > -.7 && Math.abs(t-o.A*sin(o.w*T+o.p)) < o.W) m = Math.max(m, o.H); }
      else if (o.k === 'wall') { if (q < .7 && q > -.7 && t > o.a && t < o.b) m = Math.max(m, o.H); } } return m; }
  function height(x, z, T) { let h = ground(x, z, T); if (h < -20) return h; const f = at(x); if (f && f.objs) { const m = objH(f, x-f.x, z-c(x), x, T || 0); if (m > -50) h = Math.max(h, E(x)+m); } return h; }
  const cps = [{ x: 0 }], every = d < .35 ? 1 : d < .7 ? 2 : 3; feats.forEach((f, i) => { if (i && i%every === 0) cps.push({ x: f.x-mix(5, 3.6, d) }); });
  // things to collect: trails of coins that swing from side to side, a line over every jump, and three big stars in awkward places
  const items = [], put = (x, t, y, big) => items.push({ x, z: c(x)+t, y, big: big ? 1 : 0 }), solid = (x, t) => { for (const a of [-1, 0, 1]) for (const b of [-.9, 0, .9]) { const X = x+a, h = height(X, c(X)+t+b, 0)-E(X); if (h < -2 || h > ground(X, c(X)+t+b, 0)-E(X)+.75) return true; } return false; };
  let sw = r() < .5 ? -1 : 1; const reach = hw-1; const trail = (a, b, line) => { const k = Math.max(3, Math.floor((b-a)/1.7)); for (let i = 0; i < k; i++) { const x = a+(b-a)*(i+.5)/k, t = line(i/(k-1), x); if (!solid(x, t)) put(x, t, height(x, c(x)+t, 0)+1.15); } };
  feats.forEach((f, i) => { const from = i ? feats[i-1].x+feats[i-1].len+.6 : 5; if (f.x-from > 3.4) { const s = sw; trail(from, f.x-.6, q => s*reach*sin(q*PI)); sw = -sw; }
    if (f.k === 'gap') { const [a, b] = f.edge, H = f.R; for (let k = 0; k < 5; k++) { const q = (k+.5)/5; put(f.x+mix(a-.4, b+.4, q), 0, E(f.x+a)+H+1.5+q*(1-q)*(1.6+2.4*f.d)); } }
    else if (f.k === 'bridge') trail(f.x+2, f.x+f.len-2, () => f.plank.o); else if (f.k === 'lift') { } else if (f.aim && f.k !== 'mover') trail(f.x+.5, f.x+f.len-.5, (q, x) => f.aim(x-f.x)); else { const s = sw; trail(f.x+.8, f.x+f.len-.8, q => s*reach*(.55+.45*cos(q*PI))); sw = -sw; } });
  const spots = []; for (const f of feats) { if (f.k === 'blocks') for (const o of f.objs.slice(0, -1)) spots.push([f.x+o.u+3.9, o.a < -hw ? -hw+1 : hw-1, 2]); else if (f.k === 'cars') spots.push([f.x+f.objs[0].u, (r() < .5 ? -1 : 1)*(hw-1.2), 2, 1.5]); else if (f.k === 'mover') spots.push([f.x+f.objs[0].u, 0, 2]); else if (f.k === 'slalom') spots.push([f.x+f.objs[0].u, f.objs[0].a > -.5 ? hw-.6 : -hw+.6, 2]); else if (!f.pit) spots.push([f.x+f.len/2, (r() < .5 ? -1 : 1)*(hw-.6), 1]); }
  for (const lo of [0, 1, 2]) { const S = spots.filter(p => p[0] > finish*lo/3 && p[0] <= finish*(lo+1)/3), p = S.sort((a, b) => b[2]+((b[0]*7)%1)*2.4-a[2]-((a[0]*7)%1)*2.4)[0] || [finish*(lo+.5)/3, hw-1, 0]; for (let i = items.length-1; i >= 0; i--) if (Math.hypot(items[i].x-p[0], items[i].z-c(p[0])-p[1]) < 1.7) items.splice(i, 1); put(p[0], p[1], ground(p[0], c(p[0])+p[1], 0)+(p[3] ? p[3]+.7 : 1.5), 1); }
  items.sort((a, b) => a.x-b.x); const coins = items.filter(o => !o.big).length;
  return { items, coins, n, d, world, hw, lip, edge, g, feats, finish, end, c, E, at, ground, height, cps, slope: x => (c(x+.1)-c(x-.1))/.2 };
}

/* ---------- the truck ---------- */
const DT = 1/240, WR = .64, LMAX = .72, REST = .5, K = 13, DAMP = 1.9, MOUNT = [[1.32,.12,.98],[1.32,.12,-.98],[-1.32,.12,.98],[-1.32,.12,-.98]], IB = [.62, 1.35, 1.15];   // inertia for a mass of 1
const BODY = [[1.95,.12,.72],[1.95,.12,-.72],[-1.95,.12,.72],[-1.95,.12,-.72],[1.85,.62,.72],[1.85,.62,-.72],[-1.95,.62,.72],[-1.95,.62,-.72],[.55,1.32,.6],[.55,1.32,-.6],[-.6,1.32,.6],[-.6,1.32,-.6],[0,-.05,0]];
const TH = [-1.35,-1.1,-.85,-.6,-.35,-.12,.12,.35,.6,.85,1.1,1.35];
class Truck {
  constructor(lv) { this.lv = lv; this.T = 0; this.cp = 0; this.resets = 0; this.done = false; this.got = new Set(); this.coins = 0; this.big = 0; this.fresh = []; this.time = 0; this.started = false; this.put(0); }
  put(i) { const L = this.lv, x = L.cps[i].x, a = -Math.atan(L.slope(x)); this.p = [x, L.height(x, L.c(x), this.T)+1.35, L.c(x)]; this.v = [0,0,0]; this.w = [0,0,0]; this.q = [0, sin(a/2), 0, cos(a/2)]; this.steer = 0; this.wh = MOUNT.map(() => ({ L: REST, c: 0, spin: 0, on: false, surf: '' })); this.bad = 0; this.hurt = 0; this.wreck = 0; this.cool = .5; this.air = 0; this.held = .35; this.rot(); }
  rot() { const [x, y, z, w] = this.q; this.R = [1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w), 2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w), 2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y)]; }
  dir(a, b, c) { const R = this.R; return [R[0]*a+R[1]*b+R[2]*c, R[3]*a+R[4]*b+R[5]*c, R[6]*a+R[7]*b+R[8]*c]; }
  get speed() { const f = this.dir(1, 0, 0); return this.v[0]*f[0]+this.v[1]*f[1]+this.v[2]*f[2]; }
  // back to the last flag
  reset() { this.resets++; this.put(this.cp); this.event = 'reset'; }
  force(F, rx, ry, rz) { const a = this.F, b = this.M; a[0] += F[0]; a[1] += F[1]; a[2] += F[2]; b[0] += ry*F[2]-rz*F[1]; b[1] += rz*F[0]-rx*F[2]; b[2] += rx*F[1]-ry*F[0]; }
  velAt(rx, ry, rz) { const v = this.v, w = this.w; return [v[0]+w[1]*rz-w[2]*ry, v[1]+w[2]*rx-w[0]*rz, v[2]+w[0]*ry-w[1]*rx]; }
  get score() { return this.coins*10+this.big*100; }
  // too much damage, or landing on the roof: it falls to bits, then a new one turns up at the last flag
  smash(why) { if (this.wreck || this.done) return; this.wreck = 1.9; this.why = why; this.event = 'smash'; }
  // a hard point of the body, or the front, back or outside of a wheel, touching something solid
  bump(rx, ry, rz, k) { const L = this.lv, p = this.p, x = p[0]+rx, y = p[1]+ry, z = p[2]+rz, T = this.T, pen = L.height(x, z, T)-y; if (pen <= 0 || pen < -10) return 0; const e = .1, hx = clamp((L.height(x+e, z, T)-L.height(x-e, z, T))/(2*e), -8, 8), hz = clamp((L.height(x, z+e, T)-L.height(x, z-e, T))/(2*e), -8, 8), m = 1/Math.sqrt(1+hx*hx+hz*hz), n = [-hx*m, m, -hz*m], depth = Math.min(pen*m, .35), u = this.velAt(rx, ry, rz), vn = u[0]*n[0]+u[1]*n[1]+u[2]*n[2], N = Math.max(0, depth*k-vn*5), s = [u[0]-vn*n[0], u[1]-vn*n[1], u[2]-vn*n[2]], sl = Math.sqrt(s[0]*s[0]+s[1]*s[1]+s[2]*s[2])+.2, f = Math.min(.35*N, 4*sl)/sl; this.force([n[0]*N-s[0]*f, n[1]*N-s[1]*f, n[2]*N-s[2]*f], rx, ry, rz); if (-vn > 2.5) { this.knock = Math.max(this.knock || 0, -vn); this.hit = Math.max(this.hit || 0, -vn); } return N; }
  step(inp) { const L = this.lv, dt = DT, g = L.g; this.T += dt; if (this.wreck > 0) { this.time += dt; if ((this.wreck -= dt) <= 0) { this.wreck = 0; this.reset(); } return; } if (this.held > 0) this.held -= dt; if ((inp.gas || inp.brake) && !this.started) this.started = true; if (this.started && !this.done) this.time += dt;
    const spd = this.speed, v = this.v, w = this.w, p = this.p; this.F = [0, -g, 0]; this.M = [0,0,0];
    const want = clamp(inp.turn || 0, -1, 1)*.56/(1+Math.abs(spd)*.055); this.steer += clamp(want-this.steer, -2.6*dt, 2.6*dt);
    const U = this.dir(0,1,0), FW = this.dir(1,0,0), RT = this.dir(0,0,1); let on = 0; const vmax = 13.5; let gas = this.done ? 0 : inp.gas ? 1 : 0, brake = this.done ? 1 : inp.brake ? 1 : 0;
    for (let i = 0; i < 4; i++) { const W = this.wh[i], m = MOUNT[i], r = this.dir(m[0], m[1], m[2]), s = i < 2 ? this.steer : -this.steer*.45, cs = cos(s), sn = sin(s);   // the back wheels steer a little too, like a real monster truck
      const f = [FW[0]*cs+RT[0]*sn, FW[1]*cs+RT[1]*sn, FW[2]*cs+RT[2]*sn], ax = [RT[0]*cs-FW[0]*sn, RT[1]*cs-FW[1]*sn, RT[2]*cs-FW[2]*sn], hx = p[0]+r[0]-U[0]*LMAX, hy = p[1]+r[1]-U[1]*LMAX, hz = p[2]+r[2]-U[2]*LMAX;
      let best = -1, th = 0; if (U[1] > .25) for (const a of TH) { const sa = sin(a)*WR, ca = cos(a)*WR, x = hx+f[0]*sa-U[0]*ca, y = hy+f[1]*sa-U[1]*ca, z = hz+f[2]*sa-U[2]*ca; for (const o of [-.16, .16]) { const lift = (L.height(x+ax[0]*o, z+ax[2]*o, this.T)-y)/U[1]; if (lift > best && lift < .85) { best = lift; th = a; } } }
      const was = W.c, c = clamp(best, 0, .78); W.L = LMAX-c; W.on = best > 0;
      const q = [r[0]-U[0]*W.L, r[1]-U[1]*W.L, r[2]-U[2]*W.L]; this.bump(q[0]+f[0]*WR*.96, q[1]+f[1]*WR*.96+.05, q[2]+f[2]*WR*.96, 130); this.bump(q[0]-f[0]*WR*.96, q[1]-f[1]*WR*.96+.05, q[2]-f[2]*WR*.96, 130); const o = m[2] > 0 ? .26 : -.26; this.bump(q[0]+ax[0]*o, q[1]+ax[1]*o, q[2]+ax[2]*o, 130);
      if (!W.on) { W.c = 0; W.spin += ((gas ? 26 : spd/WR)-(W.om || 0))*dt*6*0+(W.om = mix(W.om || 0, gas ? 24 : spd/WR, .02))*dt; W.surf = ''; continue; }
      on++; W.c = c; const rate = clamp((c-was)/dt, -5, 6); let N = clamp(K*c+(c > .55 ? 90*(c-.55) : 0)+DAMP*rate, 0, 26);
      const sa = sin(th), ca = cos(th), tn = clamp(sa/Math.max(ca, .35), -1.7, 1.7); this.force([N*(U[0]-f[0]*tn), N*(U[1]-f[1]*tn), N*(U[2]-f[2]*tn)], q[0], q[1], q[2]);
      const gx = q[0]+f[0]*sa*WR-U[0]*ca*WR, gy = q[1]+f[1]*sa*WR-U[1]*ca*WR, gz = q[2]+f[2]*sa*WR-U[2]*ca*WR, X = p[0]+gx, ft = L.at(X), wet = ft && (ft.grip || ft.drag); W.surf = ft ? ft.water !== undefined && p[1]+gy < L.E(X)-.25 ? 'water' : ft.mud ? 'mud' : ft.ice ? 'ice' : '' : '';
      const u = this.velAt(gx, gy, gz); if (ft && ft.vy) u[1] -= ft.vy(this.T); const t = [f[0]*ca+U[0]*sa, f[1]*ca+U[1]*sa, f[2]*ca+U[2]*sa], vl = u[0]*t[0]+u[1]*t[1]+u[2]*t[2], vs = u[0]*ax[0]+u[1]*ax[1]+u[2]*ax[2], mu = 1.25*(ft && ft.grip ? ft.grip : 1), lim = mu*N;
      let Fl = 0; if (gas && !brake) Fl = 2.75*Math.max(0, 1-Math.max(0, vl)/vmax)*(vl < 0 ? 1.6 : 1); else if (brake) Fl = vl > .6 && !this.rev ? -3.4 : this.done ? -clamp(vl*6, -3, 3) : -1.9*Math.max(0, 1+vl/5); else Fl = -clamp(vl*(Math.abs(vl) < .8 ? 7 : .35), -3, 3);
      if (ft && ft.drag) Fl -= vl*ft.drag*.16; let Fs = -vs*5.5; const tot = Math.sqrt(Fl*Fl+Fs*Fs), slip = tot > lim; if (slip) { const k = lim/tot; Fl *= k; Fs *= k; } W.slip = slip && gas ? 1 : 0;
      this.force([t[0]*Fl, t[1]*Fl, t[2]*Fl], gx, gy+.12, gz); this.force([ax[0]*Fs, ax[1]*Fs, ax[2]*Fs], gx+U[0]*.42, gy+U[1]*.42, gz+U[2]*.42); W.om = mix(W.om || 0, vl/WR+(W.slip ? 9 : 0), .15); W.spin += W.om*dt; }
    this.on = on; let roof = 0; BODY.forEach((b, i) => { const r = this.dir(b[0], b[1], b[2]), N = this.bump(r[0], r[1], r[2], 110); if (N && i > 7 && i < 12) roof = 1; });
    this.cool -= dt; if (this.hit > 3.4 && this.cool < 0) { const k = Math.min(34, (this.hit-2.6)*6.5); this.hurt += k; this.cool = .22; this.crack = Math.max(this.crack || 0, k); if (this.hurt >= 100) this.smash('broke'); } this.hit = 0; this.roof = roof && this.R[4] < .35 ? (this.roof || 0)+dt : 0;
    if (!on) { this.air += dt; const k = (gas ? .9 : 0)-(brake ? .9 : 0); this.M[0] += RT[0]*k*IB[2]; this.M[1] += RT[1]*k*IB[2]; this.M[2] += RT[2]*k*IB[2]; } else { if (this.air > .35) this.landed = this.air; this.air = 0; }
    this.rev = brake && (spd < .6 || this.rev && spd < 1);
    // body frame turning
    const R = this.R, M = this.M, b = [R[0]*M[0]+R[3]*M[1]+R[6]*M[2], R[1]*M[0]+R[4]*M[1]+R[7]*M[2], R[2]*M[0]+R[5]*M[1]+R[8]*M[2]]; for (let i = 0; i < 3; i++) b[i] /= IB[i]; const A = this.dir(b[0], b[1], b[2]), kd = on ? 1.5 : .7;
    for (let i = 0; i < 3; i++) { v[i] += this.F[i]*dt; w[i] += (A[i]-w[i]*kd)*dt; w[i] = clamp(w[i], -9, 9); }
    const dv = 1-.012*dt*Math.sqrt(v[0]*v[0]+v[1]*v[1]+v[2]*v[2]); for (let i = 0; i < 3; i++) { v[i] *= dv; p[i] += v[i]*dt; }
    const Q = this.q, hx = w[0]*dt*.5, hy = w[1]*dt*.5, hz = w[2]*dt*.5, [a, c, d, e] = Q; Q[0] += hx*e+hy*d-hz*c; Q[1] += hy*e+hz*a-hx*d; Q[2] += hz*e+hx*c-hy*a; Q[3] -= hx*a+hy*c+hz*d; const m = 1/Math.sqrt(Q[0]*Q[0]+Q[1]*Q[1]+Q[2]*Q[2]+Q[3]*Q[3]); for (let i = 0; i < 4; i++) Q[i] *= m; this.rot();
    // progress
    while (this.cp < L.cps.length-1 && p[0] > L.cps[this.cp+1].x && on >= 2) { this.cp++; this.event = 'flag'; }
    if (!this.done && p[0] > L.finish && U[1] > .3) { this.done = true; this.event = 'finish'; }
    const fell = p[1] < L.E(clamp(p[0], -6, L.end))-3.6, over = this.R[4] < .22; this.bad = over && on < 3 && this.air < .1 || over && Math.abs(spd) < 1.5 ? this.bad+dt : 0; if (!this.done && fell) { this.why = 'fell'; this.reset(); } else if (this.roof > .12 || this.bad > 1.4) this.smash('over');
    for (let i = 0; i < L.items.length; i++) { const o = L.items[i], a = o.x-p[0]; if (a < -2.2) continue; if (a > 2.2) break; if (this.got.has(i)) continue; const b = o.z-p[2], e = o.y-p[1]; if (a*a+b*b < (o.big ? 3.6 : 2.5) && e < 2 && e > -1.7) { this.got.add(i); if (o.big) this.big++; else this.coins++; this.fresh.push(o); } } }
}
/* ---------- robot driver, used to prove the levels and to set the target times ---------- */
function robot(tr, st) { const L = tr.lv, x = tr.p[0], sp = tr.speed, wv = L.feats.some(q => (q.k === 'blocks' || q.k === 'slalom' || q.k === 'mover') && x > q.x-5 && x < q.x+q.len), look = wv ? 2.3+Math.abs(sp)*.2 : 3.2+Math.abs(sp)*.42, X = x+look, line = X => { if (st.stars) for (let i = 0; i < L.items.length; i++) { const o = L.items[i]; if (o.big && !tr.got.has(i) && !st.skip[i] && o.x > x-.5 && X > o.x-4.2 && X < o.x+2.6) return o.z; } const f = L.at(X); return L.c(X)+(f && f.aim ? f.aim(X-f.x, tr.T) : 0); }, f = L.at(x), F = tr.dir(1,0,0), z = line(X)-tr.p[2], a = Math.atan2(z, look), h = Math.atan2(F[2], F[0]); let turn = clamp((a-h)*2.6, -1, 1), v = 8.5*(st.pace || 1);
  for (const q of L.feats) { const lead = q.k === 'gap' ? 8+q.d*4 : 3.5+Math.max(0, sp-q.v)*1.1; if (x > q.x-lead && x < q.x+q.len+(q.k === 'bridge' ? .5 : -1)) v = q.v*(st.mult || 1); }
  const lf = L.feats.find(q => q.k === 'lift' && x > q.x-3.6 && x < q.x+1); if (lf && !st.nowait) { const y = lf.lift.y(tr.T+.55); if (x > lf.x-1.2 && x < lf.x+.4 && Math.abs(y) > .32) v = 0; }
  // sliding blocks: line up on one side, wait short of it, and go when the block will be out of the way for long enough
  for (const q of L.feats) if (q.k === 'mover') for (const o of q.objs) { const D = q.x+o.u-x; if (D > 2.6 && D < 7) { const t0 = D > 4.5 ? (D-2)/5 : .45, z = k => o.s*o.A*sin(o.w*(tr.T+k)+o.p), ok = [0, .4, .8, 1.2].every(k => z(t0+k) < L.hw-2.95-o.W); if (!ok) { v = D > 4.6 ? 1.6 : 0; st.stuck = 0; } } }
  if (sp < .5) st.stuck = (st.stuck || 0)+1; else st.stuck = 0; if (st.back > 0) { st.back--; return { gas: 0, brake: 1, turn: -turn*.4 }; } if (st.stuck > 110 && v > 0) { st.back = 55; st.stuck = 0; st.mult = Math.min(1.7, (st.mult || 1)*1.16); }
  return { gas: sp < v ? 1 : 0, brake: sp > v+1.6 ? 1 : 0, turn }; }
// level times for a third star, in seconds, set from the robot's best run
const PAR = [38,52,45,45,49,52,43,51,53,55,50,52,57,48,58,49,51,57,56,50,58,61,68,61,64,63,77,67,59,55,65,60,63,69,71,71,70,68,72,75,82,70,88,82,87,81,73,87,83,91,76,71,78,88,78,80,76,89,82,105,89,90,85,85,89,82,82,87,81,89,88,91,92,81,102,91,109,101,101,105,113,103,110,110,106,120,127,119,97,112,106,107,95,119,97,114,123,124,115,124];
const api = { WORLDS, NAMES, FROM, level, Truck, robot, DT, WR, MOUNT, RESEED, PAR, clamp, mix, smooth, rng };
if (typeof module !== 'undefined') module.exports = api; else root.Wheels = api;
})(typeof self !== 'undefined' ? self : this);
