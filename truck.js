// Big Wheels: the truck's physics and the 100 levels. No drawing in here, so the same code can be driven by a robot to prove every level can be finished.
// Metres and seconds. The track runs along +x and wanders sideways; t is the distance off its centre line, u the distance into an obstacle.
(function (root) {
'use strict';
const sin = Math.sin, cos = Math.cos, PI = Math.PI, clamp = (v, a, b) => v < a ? a : v > b ? b : v, mix = (a, b, k) => a+(b-a)*k, smooth = k => { k = clamp(k, 0, 1); return k*k*(3-2*k); };
const WORLDS = ['Farm', 'Forest', 'Beach', 'Desert', 'Quarry', 'Swamp', 'Snow', 'Canyon', 'Volcano', 'Moon'];
const NAMES = { gap: 'Big jump', logs: 'Logs', slalom: 'Slalom', crates: 'Crates', rollers: 'Rollers', loop: 'Loop the loop', cars: 'Crushed cars', tnt: 'Red barrels', carjump: 'Car jump', bank: 'Banked slope', bridge: 'Bridge', ball: 'Wrecking ball', twin: 'Double jump', water: 'Splash', whoops: 'Bumps', hill: 'Hilltop jump', ice: 'Ice', blocks: 'Weave', rocks: 'Rocks', steps: 'Steps', mover: 'Sliding blocks' };
// the level each obstacle first turns up on
const FROM = { gap: 1, logs: 1, slalom: 1, crates: 1, rollers: 2, loop: 3, cars: 4, tnt: 5, blocks: 6, carjump: 7, ball: 8, water: 9, bank: 10, bridge: 12, whoops: 13, twin: 15, hill: 17, rocks: 20, ice: 22, steps: 25, mover: 30 };
const SLOW = ['rocks', 'steps', 'mover'];   // only on the technical level that ends each five
const LOVES = [['gap','logs','rollers','crates'], ['logs','bridge','ball','gap'], ['rollers','water','gap','loop'], ['carjump','gap','rollers','tnt'], ['tnt','ball','cars','crates'], ['water','bridge','logs','ball'], ['ice','hill','loop','bank'], ['twin','bridge','gap','bank'], ['twin','tnt','ball','loop'], ['twin','loop','hill','carjump']];
const rng = s => () => { s = s+0x6D2B79F5|0; let t = Math.imul(s^s>>>15, 1|s); t = t+Math.imul(t^t>>>7, 61|t)^t; return ((t^t>>>14)>>>0)/4294967296; };
const RESEED = {"16":2,"20":1,"22":3,"23":2,"24":2,"26":1,"31":1,"35":1,"36":1,"41":4,"42":2,"44":3,"45":2,"46":2,"47":1,"49":1,"50":1,"52":1,"53":2,"54":1,"57":1,"58":2,"62":4,"71":1,"74":1,"76":2,"77":1,"80":1,"81":14,"82":1,"85":8,"86":2,"87":16,"88":3,"89":11,"92":7,"93":10,"94":5,"96":11,"97":15,"98":5,"99":5};   // level: extra seed, for layouts the robot driver could not finish

// ---- obstacles, built to be taken at speed. make(d, r, hw) gives { len, h(u,t,time) added to the ground, objs: solid things, haz: things that hurt, v: a good speed, way: the racing line [u, t], straight: the track must not bend here, run: clear track needed before it }
const PIT = -9, FAST = 14;
const path = way => u => { for (let i = 1; i < way.length; i++) if (u < way[i][0]) return mix(way[i-1][1], way[i][1], smooth((u-way[i-1][0])/(way[i][0]-way[i-1][0]))); return way[way.length-1][1]; };
const up = (u, L, R) => R*Math.pow(clamp(u/L, 0, 1), 1.6);
const MAKE = {
  gap(d) { const R = 1.15+1.05*d, G = 4.5+6*d, L = 8+1.5*d, D = L+4; return { len: L+G+D, pit: 1, edge: [L, L+G], R, straight: 1, run: 12+6*d, boost: d > .45, h: u => u < L ? up(u, L, R) : u < L+G ? PIT : R*.75*Math.pow(clamp((L+G+D-u)/D, 0, 1), 1.3), v: 30, way: [[0, 0], [L+G+D, 0]] }; },
  twin(d) { const R = 1.1+.7*d, G = 4+3.2*d, L = 8, I = 17, D = 13, a = L+G, b = a+I, e = b+G; return { len: e+D, pit: 1, edge: [L, a, b, e], R, straight: 1, run: 13+6*d, boost: d > .5, h: u => u < L ? up(u, L, R) : u < a ? PIT : u < b ? R*(.55+.45*Math.pow(Math.abs((u-a)/I*2-1), 1.7)) : u < e ? PIT : R*.75*Math.pow(clamp((e+D-u)/D, 0, 1), 1.3), v: 30, way: [[0, 0], [e+D, 0]] }; },
  carjump(d, r) { const R = 1.5+.6*d, n = 2+Math.round(3*d), L = 8.5+d, w = 2.35, G = 1.2+n*w, D = L+4, objs = []; for (let i = 0; i < n; i++) objs.push({ k: 'cars', u: L+1.8+i*w, S: 1.05, off: r()*4, s: r() }); return { len: L+G+D, R, lip: [L, L+G], straight: 1, run: 13+4*d, boost: d > .45, objs, h: u => u < L ? up(u, L, R) : u < L+G ? 0 : R*.75*Math.pow(clamp((L+G+D-u)/D, 0, 1), 1.3), v: 30, way: [[0, 0], [L+G+D, 0]] }; },
  loop(d, r) { const s = r() < .5 ? -1 : 1, x = 7, R = 4.3+.5*d; return { len: 15, straight: 1, run: 15, boost: 1, loop: { u: x, R, a: -s*1.9, b: s*1.9 }, objs: [{ k: 'wall', guard: 1, u: x-1.5, a: s > 0 ? .45 : -9, b: s > 0 ? 9 : -.45, H: 1.5 }], v: 30, way: [[0, -s*1.9], [x+2, -s*1.9], [x+2.1, s*1.9], [15, s*1.9]] }; },
  rollers(d) { const n = 2+Math.round(d*2), w = 17-2*d, H = 1+.8*d; return { len: n*w, h: u => H*.5*(1-cos(2*PI*u/w)), v: 30, way: [[0, 0], [n*w, 0]], straight: 1 }; },
  whoops(d) { const n = 4+Math.round(d*3), w = 5.2, H = .3+.25*d; return { len: n*w, h: u => H*.5*(1-cos(2*PI*u/w)), v: 11.5-2*d, way: [[0, 0], [n*w, 0]] }; },
  hill(d) { const H = 2.4+1.8*d, a = 13, b = 3, e = 16+4*d; return { len: a+b+e, h: u => u < a ? H*Math.pow(u/a, 1.35) : u < a+b ? H : H*(.5+.5*cos(PI*(u-a-b)/e)), v: 30, R: H, straight: 1, way: [[0, 0], [a+b+e, 0]] }; },
  logs(d, r) { const n = 2+Math.round(d*3), gap = 6.5-d, objs = []; for (let i = 0; i < n; i++) { const R = .2+.1*d+r()*.04; objs.push({ k: 'log', u: 2+i*gap, R, y: R*.3 }); } return { len: 4+(n-1)*gap, objs, v: 13-2*d, way: [[0, 0], [4+(n-1)*gap, 0]] }; },
  crates(d, r, hw) { const n = 1+Math.round(d*2), gap = 9, haz = []; for (let i = 0; i < n; i++) for (let t = -hw+.7; t < hw-.4; t += 1.45) haz.push({ k: 'crate', u: 3+i*gap, t, w: .72 }); return { len: 6+(n-1)*gap, haz, v: 30, way: [[0, 0], [6+(n-1)*gap, 0]] }; },
  tnt(d, r, hw) { const n = 2+Math.round(d*3), gap = 15.5-2*d, haz = [], way = [[0, 0]]; let s = r() < .5 ? -1 : 1; for (let i = 0; i < n; i++) { const u = 8+i*gap; haz.push({ k: 'tnt', u, t: s*(.25+r()*.5) }, { k: 'tnt', u: u+r()*1.2, t: s*(1.7+r()*.9) }); if (r() < .3+.4*d) haz.push({ k: 'tnt', u: u-r(), t: s*Math.min(hw-.4, 3.3+r()*.8) }); way.push([u-1, -s*2], [u+1.6, -s*2]); if (r() < .75) s = -s; } const len = 16+(n-1)*gap; way.push([len, 0]); return { len, haz, v: 12-1.5*d, way }; },
  ball(d, r, hw) { const n = 1+Math.round(d*2), gap = 21, haz = [], way = [[0, 0]]; for (let i = 0; i < n; i++) { const s = r() < .5 ? -1 : 1; haz.push({ k: 'ball', u: 9+i*gap, A: 3.5, w: 2*PI/(4.6-.9*d), p: r()*6 }); way.push([6.5+i*gap, s*(hw-1.9)], [11+i*gap, s*(hw-1.9)]); } const len = 18+(n-1)*gap; way.push([len, 0]); return { len, haz, v: 12, way }; },
  slalom(d, r) { const n = 2+Math.round(d*3), gap = 21-3.5*d, objs = [], way = [[0, 0]]; let s = r() < .5 ? -1 : 1; for (let i = 0; i < n; i++) { const u = 9+i*gap; objs.push({ k: 'wall', post: 1, u, a: s*.55-.7, b: s*.55+.7, H: 1.3 }); way.push([u-1, -s*1.9], [u+1, -s*1.9]); s = -s; } const len = 18+(n-1)*gap; way.push([len, 0]); return { len, objs, v: 12.5-1.5*d, way }; },
  blocks(d, r, hw) { const n = 2+Math.round(d*2), gap = 23-4*d, w = 6.8-1.4*d, objs = [], way = [[0, 0]]; let s = r() < .5 ? -1 : 1; for (let i = 0; i < n; i++) { const c = s*(hw-w/2), u = 9+i*gap; objs.push({ k: 'wall', u, a: s > 0 ? -hw-1.4 : c+w/2, b: s > 0 ? c-w/2 : hw+1.4, H: 1.5 }); way.push([u-1.6, c*.92], [u+1.6, c*.92]); s = -s; } const len = 18+(n-1)*gap; way.push([len, 0]); return { len, objs, v: 12-1.5*d, way }; },
  cars(d, r) { const n = 1+Math.round(d*2), gap = 6, objs = [], S = .42+.2*d; for (let i = 0; i < n; i++) objs.push({ k: 'cars', u: 3+i*gap, S, off: r()*4, s: r() }); return { len: 6+(n-1)*gap, objs, v: 10.5-2*d, way: [[0, 0], [6+(n-1)*gap, 0]] }; },
  water(d) { const len = 14+6*d, D = .55+.3*d; return { len, h: u => -D*smooth(u/5)*smooth((len-u)/5), water: -.24, drag: .28+.2*d, grip: .9, v: 30, way: [[0, 0], [len, 0]] }; },
  ice(d, r) { const len = 22+10*d, k = (r() < .5 ? -1 : 1)*(.015+.04*d); return { len, h: (u, t) => k*t*smooth(u/4)*smooth((len-u)/4), ice: 1, grip: .5-.14*d, v: 12-2*d, straight: 1, way: [[0, 0], [len, 0]] }; },
  bank(d, r) { const len = 24+8*d, k = (r() < .5 ? -1 : 1)*(.16+.22*d); return { len, h: (u, t) => k*t*smooth(u/7)*smooth((len-u)/7), v: 13-1.5*d, way: [[0, 0], [len, 0]] }; },
  bridge(d, r) { const len = 14+12*d, W = 2.9-.5*d; return { len: len+3, pit: 1, straight: 1, run: 10, edge: [1.5, len+1.5], h: (u, t) => u > 1.5 && u < len+1.5 ? Math.abs(t) < W ? .04 : PIT : 0, plank: { a: 1.5, b: len+1.5, W, o: 0 }, v: 13-1.5*d, way: [[0, 0], [len+3, 0]] }; },
  rocks(d, r, hw) { const n = 9+Math.round(d*14), len = 11+5*d, objs = []; for (let i = 0; i < n; i++) { const R = .5+r()*(.4+.3*d); objs.push({ k: 'rock', u: 1.2+(len-2.4)*(i+r()*.8)/n, t: (r()*2-1)*(hw-.4), R, H: R*(.38+.22*d), s: r() }); } return { len, objs, v: 6.5-1.5*d, way: [[0, 0], [len, 0]] }; },
  steps(d) { const n = 2+Math.round(d*2), rise = .2+.18*d, run = 2.4-.4*d, a = n*run, top = a+2.5, H = n*rise, len = top+H*4; return { len, h: u => u < a ? rise*Math.min(n, Math.floor(u/run)+clamp((u%run)/.14, 0, 1)) : u < top ? H : H*(1-(u-top)/(len-top)), steps: 1, run_: run, v: 6.5-1.2*d, way: [[0, 0], [len, 0]] }; },
  mover(d, r, hw) { const s = r() < .5 ? -1 : 1; return { len: 10, objs: [{ k: 'mover', u: 6, W: 1.05+.2*d, H: 1.3, A: hw-1.3, w: 2*PI/(6.2-1.1*d), p: r()*6, s }], v: 6.5, way: [[0, 0], [3, s*(hw-1.65)], [8.5, s*(hw-1.65)], [10, 0]] }; }
};

function level(n) {
  n = clamp(Math.round(n), 1, 100); const r = rng(n*7919+101+(RESEED[n] || 0)*131), world = Math.floor((n-1)/10), tech = n > 19 && n%5 === 0, d = clamp(.12+.88*Math.pow((n-1)/99, .8)+((n-1)%10/9-.5)*.04, 0, 1), hw = 5.7-.9*d, lip = Math.max(0, .8-1.3*d), g = world === 9 ? 7.5 : 11;
  const open = k => FROM[k] <= n && (tech || !SLOW.includes(k)), pool = Object.keys(FROM).filter(open), love = LOVES[world].filter(open), fresh = Object.keys(FROM).filter(k => FROM[k] === n), count = 6+Math.round(d*3), list = [], air = ['gap', 'twin', 'carjump', 'loop', 'hill'].filter(open), hurt = ['crates', 'tnt', 'ball', 'cars', 'slalom', 'blocks'].filter(open), from = a => a[Math.floor(r()*a.length)];
  // every third one is a jump or a loop, every third something to hit, and the rest suits the world
  for (let i = 0; i < count; i++) { let k, q = 0; if (i === 1 && fresh.length) k = fresh[0]; else do k = tech && r() < .4 ? from(SLOW.filter(open)) : i%3 === 1 ? from(air) : i%3 === 2 ? from(hurt) : from(r() < .55 && love.length ? love : pool); while (++q < 20 && (k === list[i-1] || k === list[i-2] && r() < .7)); list.push(k); }
  let x = 16; const boosts = [], feats = list.map(k => { const dd = clamp(d*.88+(r()-.5)*.14, 0, 1), f = MAKE[k](dd, r, hw); f.k = k; f.d = dd; x += f.run || 6; f.x = x; if (f.boost) boosts.push({ x: x-(f.run || 6)*.55-2, t: f.way[0][1] }); x += f.len+mix(10, 7, d); return f; });
  const finish = x+4, end = finish+24;
  // the racing line: each obstacle's own way through, and gentle swings between them
  const knots = [[-10, 0], [8, 0]]; let sw = r() < .5 ? -1 : 1; for (const f of feats) { const last = knots[knots.length-1], a = f.x-(f.straight ? f.run ? Math.min(8, f.run*.6) : 5 : 1); if (a-last[0] > 15) { knots.push([(a+last[0])/2, sw*(hw-2.3)*(.5+.4*r())]); sw = -sw; } if (f.straight && a > last[0]+3) knots.push([a, f.way[0][1]]); for (const [u, t] of f.way) if (f.x+u > knots[knots.length-1][0]+.05) knots.push([f.x+u, t]); } knots.push([finish, 0], [end+9, 0]); let kn = 1;
  const line = x => { while (kn > 1 && x < knots[kn-1][0]) kn--; while (kn < knots.length-1 && x >= knots[kn][0]) kn++; const a = knots[kn-1], b = knots[kn]; return mix(a[1], b[1], smooth((x-a[0])/(b[0]-a[0]))); };
  // the centre line: sweeping bends that a truck can hold at speed, held straight for jumps, bridges and loops
  const held = x => feats.some(f => f.straight && x > f.x-(f.run ? Math.min(9, f.run*.7) : 4) && x < f.x+f.len+2), SX = .5, C = [], TH_ = []; { const lam = 80+r()*30, p = r()*6, A = .2+.36*d, K = .02+.016*d; let th = 0, z = 0, k = 0; for (let x = -10; x <= end+10; x += SX) { C.push(z); TH_.push(th); const want = x < 6 ? 0 : A*sin(2*PI*x/lam+p)+A*.35*sin(2*PI*x/37+p*2), t = held(x) || x > finish-8 ? 0 : clamp((want-th)*.35, -K, K); k += clamp(t-k, -.007, .007)*(1); th += k*SX; z += (th+th*th*th/3)*SX; } }
  const c = x => { const q = (clamp(x, -9.5, end+9)+10)/SX, i = Math.floor(q), f = q-i, a = C[i], b = C[i+1], ma = Math.tan(TH_[i])*SX, mb = Math.tan(TH_[i+1])*SX, f2 = f*f, f3 = f2*f; return a*(2*f3-3*f2+1)+ma*(f3-2*f2+f)+b*(3*f2-2*f3)+mb*(f3-f2); };
  const e1 = .8+1.3*d, p3 = r()*6, w3 = 85+r()*25, e0 = e1*sin(p3), ease = x => smooth((x+2)/20), E = x => ease(x)*(e1*sin(2*PI*x/w3+p3)-e0);
  let cur = 0; const at = x => { while (cur > 0 && x < feats[cur].x) cur--; while (cur < feats.length-1 && x >= feats[cur+1].x) cur++; const f = feats[cur]; return x >= f.x && x < f.x+f.len ? f : null; };
  const edge = hw+1.6, side = t => { const a = Math.abs(t); return lip && a > hw ? lip*smooth((a-hw)/1.1) : 0; };
  // the ground itself, without logs, rocks, cars or planks
  function ground(x, z, T) { if (x < -7 || x > end) return -30; const t = z-c(x); if (t > edge || t < -edge) return -30; const f = at(x); let h = 0; if (f && f.h) { h = f.h(x-f.x, t, T || 0); if (h <= PIT+1) return E(x)+PIT; } return E(x)+h+side(t); }
  function objH(f, u, t, T) { let m = -99; for (const o of f.objs) { const q = u-o.u; if (o.k === 'log') { if (q < o.R && q > -o.R) m = Math.max(m, o.y+Math.sqrt(o.R*o.R-q*q)); }
      else if (o.k === 'rock') { const b = t-o.t, e = (q*q+b*b)/(o.R*o.R); if (e < 1) m = Math.max(m, o.H*Math.sqrt(1-e)); }
      else if (o.k === 'cars') { const a = Math.abs(q); if (a < 1.05) { const v = ((t+o.off+400)%4.2)-2.1, b = Math.abs(v), roof = b < .95 ? .92 : b < 1.95 ? .56 : .1; m = Math.max(m, roof*o.S*clamp((1.05-a)/.4, 0, 1)); } }
      else if (o.k === 'mover') { if (q < .7 && q > -.7 && Math.abs(t-o.A*sin(o.w*T+o.p)) < o.W) m = Math.max(m, o.H); }
      else if (o.k === 'wall') { if (q < .7 && q > -.7 && t > o.a && t < o.b) m = Math.max(m, o.H); } } return m; }
  function height(x, z, T) { let h = ground(x, z, T); if (h < -20) return h; const f = at(x); if (f && f.objs) { const m = objH(f, x-f.x, z-c(x), T || 0); if (m > -50) h = Math.max(h, E(x)+m); } return h; }
  const slope = x => (c(x+.1)-c(x-.1))/.2;
  // things that hurt but don't block: crates burst, red barrels go off, wrecking balls swing
  const haz = []; for (const f of feats) for (const o of f.haz || []) { const X = f.x+o.u; haz.push(Object.assign({ x: X, z: c(X)+(o.t || 0), y: E(X), at: T => c(X)+o.A*sin(o.w*T+o.p) }, o)); }
  const loops = feats.filter(f => f.loop).map(f => { const o = f.loop, X = f.x+o.u; return { x: X, R: o.R, y: E(X), z: c(X), a: o.a, b: o.b, th: Math.atan(slope(X)) }; });
  // coins: short runs, always on the racing line, so they are picked up at full speed. The three big stars are the same, at the top of jumps and loops where there is one
  const items = [], put = (x, y, big, t) => items.push({ x, z: c(x)+(t === undefined ? line(x) : t), y, big: big ? 1 : 0 }), flat = x => { const f = at(x); return !f || !(f.pit || f.lip || f.loop || f.k === 'crates'); };
  let turn = 0; const run = (a, k) => { for (let i = 0; i < k; i++) { const x = a+i*2.7; if (flat(x) && height(x, c(x)+line(x), 0) > E(x)-1.5) put(x, height(x, c(x)+line(x), 0)+1.15); } };
  feats.forEach((f, i) => { const gap = f.x-(i ? feats[i-1].x+feats[i-1].len : 6); if (f.edge && !f.plank || f.lip) { const [a, b] = f.edge || f.lip, H = E(f.x+a)+f.R; if (turn++%2 === 0) for (const q of [.15, .5, .85]) put(f.x+mix(a, b, q), H+1.3+q*(1-q)*(1.4+2.6*f.d), 0, 0); } else if (['slalom', 'tnt', 'blocks'].includes(f.k)) run(f.x+f.way[1][0]-2, 3+Math.round(f.d*2)); else if (f.k === 'bridge') run(f.x+3, 4); else if (gap > 13 && i%2) run(f.x-gap+2, 4); });
  const spots = feats.map(f => { if (f.edge && !f.plank || f.lip) { const [a, b] = f.edge || f.lip; return [f.x+(a+b)/2, E(f.x+a)+f.R+1.5+.25*(1.4+2.6*f.d), 0, 3]; } if (f.loop) return [f.x+f.loop.u, E(f.x+f.loop.u)+2*f.loop.R-1.1, 0, 4]; if (f.way.length > 3) { const [u] = f.way[Math.floor(f.way.length/2)]; return [f.x+u, null, null, 2]; } return [f.x+f.len/2, null, null, 1]; });
  for (const lo of [0, 1, 2]) { const S = spots.filter(p => p[0] > finish*lo/3 && p[0] <= finish*(lo+1)/3), p = S.sort((a, b) => b[3]-a[3])[0] || [finish*(lo+.5)/3, null, null]; for (let i = items.length-1; i >= 0; i--) if (Math.abs(items[i].x-p[0]) < 2.2) items.splice(i, 1); put(p[0], p[1] === null ? height(p[0], c(p[0])+line(p[0]), 0)+1.5 : p[1], 1, p[2] === null ? undefined : p[2]); }
  items.sort((a, b) => a.x-b.x); const coins = items.filter(o => !o.big).length;
  return { items, coins, haz, loops, boosts, line, n, d, tech, world, hw, lip, edge, g, feats, finish, end, c, E, at, ground, height, cps: [{ x: 0 }], slope };
}

/* ---------- the truck ---------- */
const DT = 1/240, WR = .64, LMAX = .72, REST = .5, K = 13, DAMP = 1.9, MOUNT = [[1.32,.12,.98],[1.32,.12,-.98],[-1.32,.12,.98],[-1.32,.12,-.98]], IB = [.62, 1.35, 1.15];   // inertia for a mass of 1
const BODY = [[1.95,.12,.72],[1.95,.12,-.72],[-1.95,.12,.72],[-1.95,.12,-.72],[1.85,.62,.72],[1.85,.62,-.72],[-1.95,.62,.72],[-1.95,.62,-.72],[.55,1.32,.6],[.55,1.32,-.6],[-.6,1.32,.6],[-.6,1.32,-.6],[0,-.05,0]];
const TH = [-1.35,-1.1,-.85,-.6,-.35,-.12,.12,.35,.6,.85,1.1,1.35];
class Truck {
  constructor(lv) { this.lv = lv; this.resets = 0; this.cp = 0; this.clear(); }
  clear() { this.T = 0; this.done = false; this.got = new Set(); this.gone = new Set(); this.booms = []; this.coins = 0; this.big = 0; this.fresh = []; this.time = 0; this.started = false; this.boost = 0; this.loop = null; this.put(0); }
  put(i) { const L = this.lv, x = L.cps[i].x, a = -Math.atan(L.slope(x)); this.p = [x, L.height(x, L.c(x), this.T)+1.35, L.c(x)]; this.v = [0,0,0]; this.w = [0,0,0]; this.q = [0, sin(a/2), 0, cos(a/2)]; this.steer = 0; this.wh = MOUNT.map(() => ({ L: REST, c: 0, spin: 0, on: false, surf: '' })); this.bad = 0; this.hurt = 0; this.wreck = 0; this.cool = .5; this.air = 0; this.held = .35; this.rot(); }
  rot() { const [x, y, z, w] = this.q; this.R = [1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w), 2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w), 2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y)]; }
  dir(a, b, c) { const R = this.R; return [R[0]*a+R[1]*b+R[2]*c, R[3]*a+R[4]*b+R[5]*c, R[6]*a+R[7]*b+R[8]*c]; }
  get speed() { const f = this.dir(1, 0, 0); return this.v[0]*f[0]+this.v[1]*f[1]+this.v[2]*f[2]; }
  // a crash means starting the level again
  reset() { this.resets++; this.clear(); this.event = 'reset'; }
  force(F, rx, ry, rz) { const a = this.F, b = this.M; a[0] += F[0]; a[1] += F[1]; a[2] += F[2]; b[0] += ry*F[2]-rz*F[1]; b[1] += rz*F[0]-rx*F[2]; b[2] += rx*F[1]-ry*F[0]; }
  velAt(rx, ry, rz) { const v = this.v, w = this.w; return [v[0]+w[1]*rz-w[2]*ry, v[1]+w[2]*rx-w[0]*rz, v[2]+w[0]*ry-w[1]*rx]; }
  get score() { return this.coins*10+this.big*100; }
  // too much damage, or landing on the roof: it falls to bits, then a new one turns up at the last flag
  smash(why) { if (this.wreck || this.done) return; this.wreck = 1.7; this.loop = null; this.why = why; this.event = 'smash'; }
  // a hard point of the body, or the front, back or outside of a wheel, touching something solid
  bump(rx, ry, rz, k) { const L = this.lv, p = this.p, x = p[0]+rx, y = p[1]+ry, z = p[2]+rz, T = this.T, pen = L.height(x, z, T)-y; if (pen <= 0 || pen < -10) return 0; const e = .1, hx = clamp((L.height(x+e, z, T)-L.height(x-e, z, T))/(2*e), -8, 8), hz = clamp((L.height(x, z+e, T)-L.height(x, z-e, T))/(2*e), -8, 8), m = 1/Math.sqrt(1+hx*hx+hz*hz), n = [-hx*m, m, -hz*m], depth = Math.min(pen*m, .35), u = this.velAt(rx, ry, rz), vn = u[0]*n[0]+u[1]*n[1]+u[2]*n[2], N = Math.max(0, depth*k-vn*5), s = [u[0]-vn*n[0], u[1]-vn*n[1], u[2]-vn*n[2]], sl = Math.sqrt(s[0]*s[0]+s[1]*s[1]+s[2]*s[2])+.2, f = Math.min(.35*N, 4*sl)/sl; this.force([n[0]*N-s[0]*f, n[1]*N-s[1]*f, n[2]*N-s[2]*f], rx, ry, rz); if (-vn > 2.5) { this.knock = Math.max(this.knock || 0, -vn); this.hit = Math.max(this.hit || 0, -vn); } return N; }
  step(inp) { const L = this.lv, dt = DT, g = L.g; this.T += dt; if (this.wreck > 0) { this.time += dt; if ((this.wreck -= dt) <= 0) { this.wreck = 0; this.reset(); } return; } if (this.loop) return this.ride(inp); if (this.held > 0) this.held -= dt; if ((inp.gas || inp.brake) && !this.started) this.started = true; if (this.started && !this.done) this.time += dt;
    const spd = this.speed, v = this.v, w = this.w, p = this.p; this.F = [0, -g, 0]; this.M = [0,0,0];
    const want = clamp(inp.turn || 0, -1, 1)*.56/(1+Math.abs(spd)*.075); this.steer += clamp(want-this.steer, -2.8*dt, 2.8*dt); if (this.boost > 0) this.boost -= dt;
    const U = this.dir(0,1,0), FW = this.dir(1,0,0), RT = this.dir(0,0,1); let on = 0; const vmax = this.boost > 0 ? 21 : 15.5; let gas = this.done ? 0 : inp.gas ? 1 : 0, brake = this.done ? 1 : inp.brake ? 1 : 0;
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
      let Fl = 0; if (gas && !brake) Fl = (this.boost > 0 ? 3.6 : 2.75)*Math.max(0, 1-Math.max(0, vl)/vmax)*(vl < 0 ? 1.6 : 1); else if (brake) Fl = vl > .6 && !this.rev ? -3.4 : this.done ? -clamp(vl*6, -3, 3) : -1.9*Math.max(0, 1+vl/5); else Fl = -clamp(vl*(Math.abs(vl) < .8 ? 7 : .35), -3, 3);
      if (ft && ft.drag) Fl -= vl*ft.drag*.16; let Fs = -vs*5.5; const tot = Math.sqrt(Fl*Fl+Fs*Fs), slip = tot > lim; if (slip) { const k = lim/tot; Fl *= k; Fs *= k; } W.slip = slip && gas ? 1 : 0;
      this.force([t[0]*Fl, t[1]*Fl, t[2]*Fl], gx, gy+.12, gz); this.force([ax[0]*Fs, ax[1]*Fs, ax[2]*Fs], gx+U[0]*.42, gy+U[1]*.42, gz+U[2]*.42); W.om = mix(W.om || 0, vl/WR+(W.slip ? 9 : 0), .15); W.spin += W.om*dt; }
    this.on = on; let roof = 0; BODY.forEach((b, i) => { const r = this.dir(b[0], b[1], b[2]), N = this.bump(r[0], r[1], r[2], 110); if (N && i > 7 && i < 12) roof = 1; });
    this.cool -= dt; if (this.hit > 3.4 && this.cool < 0) { const k = Math.min(72, (this.hit-2.6)*5.6); this.hurt += k; this.cool = .22; this.crack = Math.max(this.crack || 0, k); if (this.hurt >= 100) this.smash('broke'); } this.hit = 0; this.roof = roof && this.R[4] < .35 ? (this.roof || 0)+dt : 0;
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
    const fell = p[1] < L.E(clamp(p[0], -6, L.end))-3, over = this.R[4] < .22; this.bad = over && on < 3 && this.air < .1 || over && Math.abs(spd) < 1.5 ? this.bad+dt : 0; if (!this.done && fell) this.smash('fell'); if (this.roof > .12 || this.bad > 1.4) this.smash('over');
    this.gather(); this.dangers(); }
  gather() { const L = this.lv, p = this.p; for (let i = 0; i < L.items.length; i++) { const o = L.items[i], a = o.x-p[0]; if (a < -2.2) continue; if (a > 2.2) break; if (this.got.has(i)) continue; const b = o.z-p[2], e = o.y-p[1]; if (a*a+b*b < 4 && e < 2.3 && e > -2.1) { this.got.add(i); if (o.big) this.big++; else this.coins++; this.fresh.push(o); } } }
  damage(k) { this.hurt += k; this.crack = Math.max(this.crack || 0, k); if (this.hurt >= 100) this.smash('broke'); }
  dangers() { const L = this.lv, p = this.p, v = this.v, t = p[2]-L.c(p[0]); for (const b of L.boosts) if (p[0] > b.x && p[0] < b.x+4.5 && Math.abs(t-b.t) < 2.3 && this.on > 1) { if (this.boost <= .9) this.event = this.event || 'boost'; this.boost = 1.3; }
    if (this.done) return; for (let i = 0; i < L.haz.length; i++) { const h = L.haz[i], a = h.x-p[0]; if (a > 4 || a < -4 || this.gone.has(i)) continue; const z = h.k === 'ball' ? h.at(this.T) : h.z, b = z-p[2], y = p[1]-h.y, f = this.dir(1,0,0), along = a*f[0]+b*f[2], off = Math.abs(a*f[2]-b*f[0]);
      if (h.k === 'crate') { if (along < 2.3 && along > -2 && off < 1.75 && y < 2.2) { this.gone.add(i); const k = Math.min(1, Math.abs(this.speed)/12); this.damage(2+4*k); v[0] *= .965; v[2] *= .965; this.booms.push({ i, h, k: 'crate' }); } }
      else if (h.k === 'tnt') { if (along < 2.35 && along > -2.2 && off < 1.45 && y < 2.3) { this.gone.add(i); const m = Math.hypot(a, b) || 1; this.damage(38); v[0] -= a/m*3; v[2] -= b/m*3.5; v[1] += 5; this.w[0] += (b > 0 ? -1 : 1)*2.6; this.w[2] += 1.2; this.booms.push({ i, h, k: 'tnt' }); } }
      else if (h.k === 'ball') { if (this.cool < 0 && along < 2.7 && along > -2.7 && off < 1.9 && y < 3) { const s = Math.cos(h.w*this.T+h.p) > 0 ? 1 : -1; this.damage(36); this.cool = .8; v[2] += s*6.5; v[1] += 2.5; this.w[0] += s*2.4; this.booms.push({ i, h, k: 'ball' }); } } }
    // into a loop: on its way in, in the right lane, wheels down
    for (const o of L.loops) if (p[0] > o.x && p[0]-v[0]*DT*2 <= o.x && Math.abs(p[2]-o.z-o.a) < 1.55 && this.speed > 3.5 && p[1]-o.y < 2.2) { this.loop = { o, a: 0, v: this.speed, off: p[2]-o.z-o.a, r: o.R-(p[1]-o.y), y: p[1] }; this.boost = 0; this.event = 'loop'; } }
  // round a loop. It keeps its own simple sums: too slow and the truck drops off the top
  ride(inp) { const q = this.loop, o = q.o, dt = DT, g = this.lv.g*.55, r = q.r; if (!this.done) this.time += dt; q.v += (-g*sin(q.a)+(inp.gas ? 2.2 : 0)-(inp.brake ? 6 : 0))*dt; q.a += q.v/r*dt; const k = q.a/(2*PI), s = sin(o.th), cs = cos(o.th), fx = r*sin(q.a), z = mix(o.a+q.off, o.b+q.off*.4, smooth(k)), old = this.p; this.p = [o.x+fx*cs-0*s+k*.8, o.y+o.R-r*cos(q.a), o.z+z+fx*s]; const pull = q.v*q.v/r+g*cos(q.a);
    const h = -o.th/2, e = q.a/2, Y = [0, sin(h), 0, cos(h)], Z = [0, 0, sin(e), cos(e)]; this.q = [Y[1]*Z[2], Y[1]*Z[3], Y[3]*Z[2], Y[3]*Z[3]]; this.rot(); this.steer *= .98; this.on = 4; this.air = 0; for (const w of this.wh) { w.L += (REST-w.L)*.05; w.spin += q.v/WR*dt; w.surf = ''; w.slip = 0; w.on = true; w.c = .22; }
    const f = this.dir(1, 0, 0); this.v = [f[0]*q.v, f[1]*q.v, f[2]*q.v]; this.w = [0, 0, 0]; this.gather();
    if (pull < 0 || q.v < 1.2) { this.loop = null; this.w = this.dir(0, 0, 1).map(a => a*q.v/r*.6); this.fallen = 1; this.event = 'slow'; return; } if (q.a >= 2*PI) { this.loop = null; this.v = [cos(o.th)*q.v, 0, sin(o.th)*q.v]; this.p[1] = old[1]; } }
}
/* ---------- robot driver, used to prove the levels and to set the target times ---------- */
function robot(tr, st) { const L = tr.lv, x = tr.p[0], sp = tr.speed, look = 3+Math.abs(sp)*.4, X = x+look, F = tr.dir(1,0,0), z = L.c(X)+L.line(X)-tr.p[2], a = Math.atan2(z, look), h = Math.atan2(F[2], F[0]); let turn = clamp((a-h)*2.6-(tr.w[1] || 0)*-.12, -1, 1), v = (st.top || 30);
  for (const q of L.feats) { const lead = 3+Math.max(0, sp-q.v)*1.5; if (x > q.x-lead && x < q.x+q.len-1) v = Math.min(v, q.v); }
  if (st.lag) { st.q = st.q || []; st.q.push(turn); if (st.q.length > st.lag) turn = st.q.shift(); }
  for (const q of L.haz) if (q.k === 'ball' && q.x > x && q.x-x < 26 && !st.nowait) { const D = q.x-x, lane = L.line(q.x), hit = t => Math.abs(q.at(tr.T+t)-L.c(q.x)-lane) < 2.3, t = D/Math.max(5, sp); if (hit(t) || hit(t+.16) || hit(t-.16)) v = Math.min(v, D < 5 ? 30 : hit(D/8.5) ? 5 : 8.5); }
  for (const q of L.feats) if (q.k === 'mover') for (const o of q.objs) { const D = q.x+o.u-x; if (D > 2.6 && D < 9) { const t0 = D > 4.5 ? (D-2)/5 : .45, z = k => o.s*o.A*sin(o.w*(tr.T+k)+o.p), ok = [0, .4, .8, 1.2].every(k => z(t0+k) < L.hw-2.95-o.W); if (!ok) { v = D > 4.6 ? 2 : 0; st.stuck = 0; } } }
  if (sp < .5) st.stuck = (st.stuck || 0)+1; else st.stuck = 0; if (st.back > 0) { st.back--; return { gas: 0, brake: 1, turn: -turn*.4 }; } if (st.stuck > 110 && v > 0) { st.back = 55; st.stuck = 0; }
  return { gas: sp < v ? 1 : 0, brake: sp > v+1.6 ? 1 : 0, turn }; }
// level times for a third star, in seconds, set from the robot's best run
const PAR = [23,27,28,26,31,31,37,32,35,30,32,30,37,37,39,39,35,36,34,38,44,41,35,40,31,42,43,39,37,42,40,38,36,45,37,41,47,46,42,52,48,42,41,39,42,45,56,43,47,44,37,40,42,45,42,51,42,49,46,41,41,36,45,40,52,43,54,39,45,48,42,42,40,51,50,49,55,53,56,58,55,54,60,55,48,54,62,61,62,62,62,56,67,53,54,58,67,61,56,59];
const api = { WORLDS, NAMES, FROM, level, Truck, robot, DT, WR, MOUNT, RESEED, PAR, clamp, mix, smooth, rng };
if (typeof module !== 'undefined') module.exports = api; else root.Wheels = api;
})(typeof self !== 'undefined' ? self : this);
