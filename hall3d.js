// The snooker hall: first-person view of the snooker table, drawn with three.js. Made by mk_hall.py, which shares code with view3d.js.
// Game x,y (metres) become X,Z here; Y is height above the cloth.
(function () {
'use strict';
const E = Snooker, { W, L, R0, R1 } = E, CU = .048, RAIL = .135, RH = .045, FLOOR = -.86;
const HOLES = [[-.022,-.022,.062],[W+.022,-.022,.062],[-.05,L/2,.057],[W+.05,L/2,.057],[-.022,L+.022,.062],[W+.022,L+.022,.062]];
const canvas = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; };

window.Hall3D = function (cv) {
  const T = THREE; T.ColorManagement.legacyMode = false;
  const ren = new T.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' });
  ren.outputEncoding = T.sRGBEncoding; ren.toneMapping = T.ACESFilmicToneMapping; ren.toneMappingExposure = 1.08; ren.shadowMap.enabled = true; ren.shadowMap.type = T.PCFSoftShadowMap; ren.shadowMap.autoUpdate = false;
  const scene = new T.Scene(); scene.background = new T.Color('#070907'); scene.fog = new T.Fog('#0a0d0a', 7, 19);
  const cam = new T.PerspectiveCamera(58, 1, .02, 30), P = Math.PI, PI = P;
  const tex = (c, rx, ry) => { const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 8; if (rx) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, ry); } return t; };
  const mat = (o) => new T.MeshStandardMaterial(Object.assign({ roughness: .8, metalness: 0 }, o));
  const add = (g, m, x, y, z, sh, par) => { const q = new T.Mesh(g, m); q.position.set(x||0, y||0, z||0); if (sh) { q.castShadow = !!(sh & 1); q.receiveShadow = !!(sh & 2); } (par || scene).add(q); return q; };
  const flat = (shape, h, y, m, sh) => { const g = new T.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false, curveSegments: 14 }); g.rotateX(P/2); return add(g, m, 0, y+h, 0, sh); };

  /* light: the long canopy over the table, and a dim hall */
  const LAMP = 1.78; scene.add(new T.HemisphereLight('#ffe9c9', '#3a2a1c', .5));
  for (const [x, y, z, c, k, d] of [[W/2-5.2, 1.5, 2.4, '#ffc67a', 1.5, 6], [W/2-2.9, 1.5, -6.2, '#ffd9a0', 1.6, 6], [W/2+2.9, 1.5, -6.2, '#ffd9a0', 1.6, 6], [W/2+5.4, 1.5, .6, '#ffcf8e', 1.4, 6.5]]) { const p = new T.PointLight(c, k, d, 1.4); p.position.set(x, y, z); scene.add(p); }
  for (const z of [L*.2, L*.8]) { const s = new T.SpotLight('#fff3dc', .8, 8, 1.05, .8, 1.1); s.position.set(W/2, LAMP, z); s.target.position.set(W/2, 0, z); s.castShadow = true; s.shadow.mapSize.set(1024, 1024); s.shadow.camera.near = .6; s.shadow.camera.far = 3.2; s.shadow.bias = -.0006; s.shadow.radius = 4; scene.add(s, s.target); }
  { const r = new T.Scene(), b = (w, h, d, x, y, z, c, k) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k), side: T.DoubleSide })); m.position.set(x, y, z); r.add(m); };
    b(12, 6, 12, 0, 0, 0, '#2a2a20', .3); b(9, .1, 11, 0, -1.2, 0, '#157a45', .35); b(.9, .1, 3.4, 0, 2.2, 0, '#fff1d6', 15); for (const x of [-5, 5]) b(.6, .1, 3, x, 2.6, 0, '#fff1d6', 5);
    const p = new T.PMREMGenerator(ren); scene.environment = p.fromScene(r, .02).texture; p.dispose(); }

  /* the hall. Each wall is built looking straight at it: x to the right, y up from the floor, z into the room */
  const RX = 6.6, RZ = 7.4, cx = W/2, cz = L/2-1.9, HT = 3.5, rnd = (() => { let s = 11; return () => (s = (s*16807)%2147483647)/2147483647; })();
  const lum = (c, k) => new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k||1), toneMapped: k === undefined }), lit = t => new T.MeshBasicMaterial({ map: t });
  const grain = (base, a, b, n) => canvas(256, 256, (c, w) => { c.fillStyle = base; c.fillRect(0, 0, w, w); for (let i = 0; i < n; i++) { c.fillStyle = i%2 ? a : b; c.fillRect(rnd()*w, rnd()*w, 1+rnd()*1.6, 20+rnd()*90); } });
  const carpetC = canvas(512, 512, (c, w) => { c.fillStyle = '#2e0c13'; c.fillRect(0, 0, w, w); c.strokeStyle = '#6a5222'; c.lineWidth = 5; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const X = x*128+64, Y = y*128+64; c.fillStyle = (x+y)%2 ? '#0f2c22' : '#43121b'; c.beginPath(); c.moveTo(X, Y-46); c.lineTo(X+46, Y); c.lineTo(X, Y+46); c.lineTo(X-46, Y); c.closePath(); c.fill(); c.globalAlpha = .7; c.stroke(); c.globalAlpha = 1; c.fillStyle = '#84672c'; c.beginPath(); c.arc(X, Y, 8, 0, 7); c.fill(); c.beginPath(); c.arc(x*128, y*128, 6, 0, 7); c.fill(); } for (let i = 0; i < 9000; i++) { c.fillStyle = i%2 ? '#0000002a' : '#ffffff10'; c.fillRect(rnd()*w, rnd()*w, 2, 2); } });
  const panelC = canvas(256, 256, (c, w) => { c.fillStyle = '#4b2413'; c.fillRect(0, 0, w, w); for (let i = 0; i < 260; i++) { c.fillStyle = i%2 ? '#1f0c0550' : '#9a5a3030'; c.fillRect(rnd()*w, rnd()*w, 1.5, 30+rnd()*120); } const f = (x, y, a, b, s, h) => { c.fillStyle = s; c.fillRect(x, y, a, 5); c.fillRect(x, y, 5, b); c.fillStyle = h; c.fillRect(x, y+b-5, a, 5); c.fillRect(x+a-5, y, 5, b); }; f(26, 26, 204, 204, '#160703', '#8a5230'); f(44, 44, 168, 168, '#8a5230', '#160703'); });
  const wallC = canvas(256, 256, (c, w) => { c.fillStyle = '#235042'; c.fillRect(0, 0, w, w); for (let i = 0; i < 900; i++) { c.fillStyle = i%2 ? '#00000016' : '#ffffff08'; c.fillRect(rnd()*w, rnd()*w, 3+rnd()*18, 2+rnd()*5); } });
  const tileC = canvas(256, 256, (c, w) => { c.fillStyle = '#26241f'; c.fillRect(0, 0, w, w); c.strokeStyle = '#11100d'; c.lineWidth = 5; for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) c.strokeRect(i*128, j*128, 128, 128); for (let i = 0; i < 700; i++) { c.fillStyle = '#00000050'; c.fillRect(rnd()*w, rnd()*w, 2, 2); } });
  const rep = c => tex(c, 1, 1), M_ = { carpet: mat({ map: rep(carpetC), roughness: 1, envMapIntensity: .55 }), wall: mat({ map: rep(wallC), roughness: .95, envMapIntensity: .8 }), panel: mat({ map: rep(panelC), roughness: .5, envMapIntensity: .8 }), ceil: mat({ map: rep(tileC), roughness: 1, envMapIntensity: .4 }), wood: mat({ map: rep(grain('#5a2a14', '#2a0e0670', '#a8623a38', 300)), roughness: .32, envMapIntensity: .8 }), dkwood: mat({ map: rep(grain('#33170c', '#12050280', '#7a432638', 260)), roughness: .4, envMapIntensity: .8 }), leather: mat({ color: '#4e1620', roughness: .5, envMapIntensity: .8 }), black: mat({ color: '#111113', roughness: .45 }), steel: mat({ color: '#c9ced2', roughness: .2, metalness: 1 }), cloth: new T.MeshBasicMaterial({ color: '#1d6b3c' }), shade: mat({ color: '#350b13', roughness: .6, envMapIntensity: .9 }), under: lum('#fff0cf', 1.6), under2: lum('#f7dfae'), white: mat({ color: '#efeadb', roughness: .6 }), skin: mat({ color: '#d79f80', roughness: .7 }), cord: mat({ color: '#d9c79a', roughness: .9, side: T.DoubleSide }) };
  const brass = mat({ color: '#d8ae5a', roughness: .25, metalness: .9 }), dark = mat({ color: '#0b0605', roughness: .9, envMapIntensity: .1 });
  const pile = new Map(), eul = new T.Euler(), qt = new T.Quaternion(), one = new T.Vector3(1, 1, 1);
  const put = (m, g, x, y, z, base, ry, rx, rz) => { g.applyMatrix4(new T.Matrix4().compose(new T.Vector3(x||0, y||0, z||0), qt.setFromEuler(eul.set(rx||0, ry||0, rz||0, 'YXZ')), one)); if (base) g.applyMatrix4(base); if (g.index) g = g.toNonIndexed(); if (!pile.has(m)) pile.set(m, []); pile.get(m).push(g); };
  const flush = () => { for (const [m, gs] of pile) { let n = 0; for (const g of gs) n += g.attributes.position.count; const o = new T.BufferGeometry(); for (const [k, s] of [['position', 3], ['normal', 3], ['uv', 2]]) { const a = new Float32Array(n*s); let at = 0; for (const g of gs) { a.set(g.attributes[k].array, at); at += g.attributes[k].array.length; } o.setAttribute(k, new T.BufferAttribute(a, s)); } add(o, m, 0, 0, 0, m === M_.carpet ? 2 : 0); for (const g of gs) g.dispose(); } pile.clear(); };
  const bx = (w, h, d, t) => { const g = new T.BoxGeometry(w, h, d), u = g.attributes.uv, k = t||1; [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]].forEach(([a, b], f) => { for (let i = 0; i < 4; i++) u.setXY(f*4+i, u.getX(f*4+i)*a/k, u.getY(f*4+i)*b/k); }); return g; };
  const beamBox = (len, h, d) => { const g = bx(len, h, d), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getY(i)*2, u.getX(i)*.6); return g; };   // grain runs along it
  const pl = (w, h, t) => { const g = new T.PlaneGeometry(w, h), u = g.attributes.uv; if (t) for (let i = 0; i < 4; i++) u.setXY(i, u.getX(i)*w/t, u.getY(i)*h/t); return g; }, cy = (a, b, h, n) => new T.CylinderGeometry(a, b, h, n||12);
  const wallAt = (x, z, r) => new T.Matrix4().makeRotationY(r).setPosition(x, FLOOR, z), FAR = wallAt(cx, cz-RZ, 0), NEAR = wallAt(cx, cz+RZ, PI), LEFT = wallAt(cx-RX, cz, PI/2), RIGHT = wallAt(cx+RX, cz, -PI/2), HERE = wallAt(cx, cz, 0);
  const font = (c, s, f) => { c.font = '900 '+s+'px '+(f||'Cabin,Arial,sans-serif'); c.textAlign = 'center'; c.textBaseline = 'middle'; };
  put(M_.carpet, pl(RX*2, RZ*2, .95), 0, 0, 0, HERE, 0, -PI/2); put(M_.ceil, pl(RX*2, RZ*2, 1.2), 0, HT, 0, HERE, 0, PI/2);
  for (const [b, w] of [[FAR, RX*2], [NEAR, RX*2], [LEFT, RZ*2], [RIGHT, RZ*2]]) { put(M_.wall, pl(w, HT-1.05, 1.2), 0, (HT+1.05)/2, 0, b); put(M_.panel, pl(w, 1.05, 1.05), 0, .525, .01, b); put(M_.dkwood, bx(w, .06, .05, .6), 0, 1.07, .03, b); put(M_.dkwood, bx(w, .14, .04, .6), 0, .07, .03, b); put(M_.dkwood, bx(w, .12, .07, .6), 0, HT-.06, .035, b); }

  // a snooker table seen across the hall: enough to look right from a few metres
  const balls2 = ['#c5141f','#f2c01e','#0f7f43','#7d4722','#1c57ca','#f08aa2','#111113','#f3ecda'].map(c => mat({ color: c, roughness: .15 }));
  const canopy = (B, y, near) => { const w = .5, l = 1.62, t = .34, q = 1.4, h = .3, v = [], quad = (a, b, c, d) => v.push(...a, ...b, ...c, ...a, ...c, ...d), A = [[-w,0,-l],[w,0,-l],[w,0,l],[-w,0,l]], C = [[-t,h,-q],[t,h,-q],[t,h,q],[-t,h,q]]; for (let i = 0; i < 4; i++) { const j = (i+1)%4; quad(A[j], A[i], C[i], C[j]); } quad(C[0], C[3], C[2], C[1]);
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(v.length/3*2), 2)); g.computeVertexNormals(); put(M_.shade, g, 0, y, 0, B); put(near ? M_.under : M_.under2, pl(w*2-.06, l*2-.06), 0, y+.03, 0, B, 0, PI/2);
    for (const s of [-1, 1]) { put(brass, bx(.02, .035, l*2+.02), s*w, y, 0, B); put(brass, bx(w*2+.02, .035, .02), 0, y, s*l, B); for (const z of [-1, 1]) put(M_.steel, cy(.006, .006, HT-y-h, 5), s*.22, (HT+y+h)/2, z, B); }
    if (near) for (let z = -l+.03; z < l; z += .06) for (const s of [-1, 1]) put(M_.shade, bx(.006, .05, .03), s*w, y-.035, z, B); };
  const far = (x, z, n) => { const B = wallAt(x, z, 0), H = .86, w = W+.26, l = L+.26; put(M_.cloth, bx(W+.06, .02, L+.06), 0, H, 0, B); for (const s of [-1, 1]) { put(M_.wood, bx(.13, .13, l, .5), s*(w/2-.065), H-.01, 0, B); put(M_.wood, bx(w, .13, .13, .5), 0, H-.01, s*(l/2-.065), B); for (const y of [-1.5, 0, 1.5]) { put(M_.wood, cy(.1, .07, .72, 10), s*.7, .37, y, B); put(dark, cy(.062, .062, .01, 14), s*(W/2+(y ? .02 : .04)), H+.056, y ? Math.sign(y)*(L/2+.02) : 0, B); } } put(M_.wood, bx(W, .2, L, .6), 0, H-.14, 0, B); canopy(B, 2.64);
    if (n) { const at = [[W/2-.6, 1.1, 1],[.1, -.9, 0],[.16, -.82, 0],[-.2, -.7, 0],[0, 0, 4],[.4, .5, 0],[0, -1.46, 6],[-.29, 1.05, 2],[.2, 1.2, 7],[0, -.88, 5]]; for (const [X, Z, c] of at) put(balls2[c], new T.SphereGeometry(R1, 12, 8), X*n, H+.036, Z, B); } };
  far(cx-4.1, L/2, 1); far(cx+4.1, L/2, -1); far(cx-4.1, L/2-5.6, 0); far(cx, L/2-5.6, 1); far(cx+4.1, L/2-5.6, 1);

  // far wall: scoreboard, cue racks, benches and pictures
  const boardC = canvas(1024, 320, () => {}), boardT = tex(boardC); let boardKey = '';
  const paintBoard = b => { const k = JSON.stringify(b); if (k === boardKey) return; boardKey = k; const c = boardC.getContext('2d'), w = 1024, h = 320; c.fillStyle = '#06110c'; c.fillRect(0, 0, w, h); c.fillStyle = '#0f3325'; c.fillRect(0, 0, w, 62); c.fillStyle = '#e8d6a4'; font(c, 34); c.fillText('FRAMES  '+b.f[0]+' – '+b.f[1], w/2, 33);
    for (const p of [0, 1]) { const x = p ? w*.74 : w*.26; if (b.t === p) { c.fillStyle = '#17523b'; c.fillRect(p ? w/2+8 : 8, 70, w/2-16, 242); } c.fillStyle = '#f5ecd4'; font(c, 44); c.fillText(b.n[p], x, 106, 440); font(c, 140); c.fillStyle = '#ffd75e'; c.fillText(b.p[p], x, 208, 440); if (b.t === p && b.b) { c.fillStyle = '#f5ecd4'; font(c, 32); c.fillText('BREAK '+b.b, x, 291); } } boardT.needsUpdate = true; };
  paintBoard({ n: ['', ''], p: [0, 0], f: [0, 0], b: 0, t: 0 });
  put(M_.dkwood, bx(3.06, 1.06, .06, .8), 0, 2.45, .04, FAR); add(new T.PlaneGeometry(2.9, .906), new T.MeshBasicMaterial({ map: boardT, fog: false }), cx, FLOOR+2.45, cz-RZ+.075);
  const rack = (b, x) => { put(M_.dkwood, bx(1, .1, .1, .5), x, 1.2, .07, b); put(M_.dkwood, bx(1, .07, .07, .5), x, 2.05, .06, b); put(M_.dkwood, bx(1.06, 1.1, .02, .8), x, 1.62, .015, b); for (let i = 0; i < 8; i++) { const X = x-.42+i*.12; put(M_.wood, cy(.006, .012, 1.05, 7), X, 1.86, .085, b); put(i%3 ? M_.black : M_.leather, cy(.012, .015, .4, 7), X, 1.42, .085, b); } };
  rack(FAR, -2.9); rack(FAR, 2.9); rack(LEFT, 2.6); rack(RIGHT, -2.2);
  const bench = (b, x, w) => { put(M_.leather, bx(w, .16, .5), x, .42, .3, b); put(M_.leather, bx(w, .5, .12), x, .78, .1, b); put(M_.dkwood, bx(w+.06, .34, .46, .5), x, .17, .28, b); for (let i = 0; i < w/.24-1; i++) put(brass, new T.SphereGeometry(.011, 6, 4), x-w/2+.24*(i+1), .8, .163, b); }, stand = (b, x, z) => { put(M_.dkwood, cy(.3, .3, .035, 20), x, .68, z, b); put(M_.black, cy(.03, .03, .66, 8), x, .34, z, b); put(M_.black, cy(.2, .22, .03, 16), x, .015, z, b); put(mat({ color: '#d8901e', roughness: .2, transparent: true, opacity: .85 }), cy(.036, .03, .12, 12), x+.1, .76, z, b); put(M_.white, cy(.037, .036, .02, 12), x+.1, .83, z, b); };
  for (const x of [-4.9, 4.9]) { bench(FAR, x, 2.4); stand(FAR, x, .85); } bench(FAR, 0, 3); for (const x of [-.6, 4.6]) { bench(RIGHT, x, 2.6); stand(RIGHT, x+.3, .9); } bench(NEAR, -3.6, 3); bench(NEAR, 3.4, 3); stand(NEAR, 3.2, .9);
  // pictures: plain studies of the balls, each under its own brass lamp
  const pic = (b, x, y, w, h, bg, bs) => { const t = tex(canvas(256, Math.round(256*h/w), (c, a, q) => { const g = c.createLinearGradient(0, 0, 0, q); g.addColorStop(0, bg[0]); g.addColorStop(1, bg[1]); c.fillStyle = g; c.fillRect(0, 0, a, q); for (const [X, Y, r, k] of bs) { const g = c.createRadialGradient(X*a-r*30, Y*q-r*34, r*6, X*a, Y*q, r*100); g.addColorStop(0, '#fff'); g.addColorStop(.18, k); g.addColorStop(1, '#0a0503'); c.fillStyle = g; c.beginPath(); c.arc(X*a, Y*q, r*100, 0, 7); c.fill(); } })); put(M_.dkwood, bx(w+.12, h+.12, .04, .6), x, y, .02, b); put(lit(t), pl(w, h), x, y, .043, b); put(brass, cy(.018, .018, w*.5, 8), x, y+h/2+.13, .13, b, 0, 0, PI/2); put(brass, bx(.012, .012, .13), x, y+h/2+.13, .065, b); };
  pic(RIGHT, 2.1, 2, .9, .66, ['#0e2a4a','#07131f'], [[.32,.6,.34,'#c5141f'],[.68,.55,.34,'#1c57ca']]); pic(RIGHT, 5.4, 2, .7, .9, ['#3a1018','#130506'], [[.5,.55,.42,'#f2c01e']]); pic(LEFT, 5.4, 2, .9, .66, ['#123a26','#06140d'], [[.5,.55,.36,'#f08aa2'],[.2,.68,.2,'#c5141f'],[.8,.68,.2,'#c5141f']]); pic(FAR, -4.9, 2, .9, .66, ['#4a2a0e','#160c04'], [[.5,.55,.4,'#111113']]); pic(FAR, 4.9, 2, .9, .66, ['#2a2a30','#0c0c10'], [[.36,.55,.36,'#0f7f43'],[.72,.6,.28,'#7d4722']]);

  // the bar along the left wall
  { const b = LEFT, x = -2.6; put(M_.panel, bx(4.4, 1.05, .5, 1.05), x, .525, 1.25, b); put(M_.dkwood, bx(4.6, .06, .66, .6), x, 1.08, 1.25, b); put(brass, cy(.02, .02, 4.4, 8), x, .2, 1.6, b, 0, 0, PI/2); put(M_.dkwood, bx(4.4, 1.75, .06, .8), x, 1.9, .05, b);
    const cs = ['#7a3a10','#2b6b3a','#c9a13a','#8a1f2b','#dfe6e2','#3a5f8a','#b8651e'].map(c => mat({ color: c, roughness: .15, emissive: c, emissiveIntensity: .22 })); for (const y of [1.3, 1.72, 2.14]) { put(M_.dkwood, bx(4.2, .035, .22, .6), x, y, .17, b); put(lum('#ffcf86'), bx(4.1, .012, .02), x, y+.38, .09, b); for (let i = 0; i < 30; i++) { const X = x-2+i*.138+rnd()*.03, h = .19+rnd()*.09, m = cs[rnd()*7|0]; put(m, cy(.032, .034, h, 9), X, y+.02+h/2, .19, b); put(m, cy(.011, .02, .08, 7), X, y+.05+h, .19, b); } }
    for (const X of [-1.5, -.5, .5, 1.5]) { put(M_.leather, cy(.17, .17, .07, 16), x+X, .78, 1.95, b); put(M_.black, cy(.022, .022, .74, 8), x+X, .38, 1.95, b); put(M_.black, cy(.17, .19, .025, 16), x+X, .013, 1.95, b); } for (const X of [-.8, -.6, -.4]) { put(brass, cy(.022, .03, .3, 8), x+X, 1.26, 1.25, b); put(M_.black, cy(.014, .02, .2, 8), x+X, 1.5, 1.25, b); }
    const s = tex(canvas(1024, 200, (c, w, h) => { c.clearRect(0, 0, w, h); font(c, 130, '"Vollkorn SC",Georgia,serif'); c.shadowColor = '#ff9d3c'; c.shadowBlur = 34; c.fillStyle = '#ffe9c2'; for (let i = 0; i < 3; i++) c.fillText('Snooker Hall', w/2, h/2, w-60); })); add(new T.PlaneGeometry(3.4, .66), new T.MeshBasicMaterial({ map: s, transparent: true }), cx-RX+.12, FLOOR+3.03, cz-x).rotation.y = PI/2; }
  // the way in
  { const b = NEAR; put(M_.dkwood, bx(1.96, 2.3, .06, .8), 0, 1.15, .03, b); for (const x of [-.46, .46]) { put(M_.wood, bx(.86, 2.12, .05, .7), x, 1.07, .06, b); put(dark, pl(.4, .6), x, 1.5, .088, b); put(brass, bx(.03, .3, .03), x*.3, 1.05, .1, b); } }

  // the referee: dark waistcoat, bow tie, white gloves, hands together, stood back from the table
  { const B = new T.Matrix4().makeRotationY(-PI*.62).setPosition(W+1.25, FLOOR, .75), blk = mat({ color: '#17171b', roughness: .85 }), S = (r, a) => new T.SphereGeometry(r, a||16, 12), limb = (m, a, b, r0, r1) => { const d = new T.Vector3(b[0]-a[0], b[1]-a[1], b[2]-a[2]), g = new T.CylinderGeometry(r1, r0, d.length(), 12); g.applyMatrix4(new T.Matrix4().makeRotationFromQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()))); put(m, g, (a[0]+b[0])/2, (a[1]+b[1])/2, (a[2]+b[2])/2, B); };
    const body = [[.0,.86],[.15,.88],[.165,1],[.15,1.12],[.175,1.28],[.185,1.38],[.13,1.46],[.06,1.5],[0,1.5]].map(p => new T.Vector2(p[0], p[1])), g = new T.LatheGeometry(body, 20); g.scale(1, 1, .68); put(blk, g, 0, 0, 0, B); const f = new T.CylinderGeometry(.056, .02, .3, 12); put(M_.white, f, 0, 1.33, .095, B, 0, -.12);
    for (const s of [-1, 1]) { limb(blk, [s*.085, .92, 0], [s*.1, .06, 0], .085, .058); put(M_.black, bx(.09, .07, .25), s*.1, .035, .05, B); put(M_.white, S(.066), s*.185, 1.4, 0, B); limb(M_.white, [s*.19, 1.4, 0], [s*.235, 1.13, .03], .055, .046); limb(M_.white, [s*.235, 1.13, .03], [s*.05, .98, .19], .046, .034); put(M_.white, S(.047), s*.03, .97, .2, B); put(blk, bx(.05, .034, .016), s*.028, 1.475, .085, B, 0, 0, s*.2); }
    limb(M_.skin, [0, 1.46, 0], [0, 1.56, .01], .05, .048); const h = S(.105, 20); h.scale(.86, 1.1, .96); put(M_.skin, h, 0, 1.645, .015, B); const hr = new T.SphereGeometry(.11, 20, 10, 0, PI*2, 0, PI*.48); hr.scale(.89, 1.08, .99); put(mat({ color: '#6e6962', roughness: .95 }), hr, 0, 1.665, -.008, B, 0, -.3); put(M_.skin, S(.016, 8), 0, 1.635, .118, B); for (const s of [-1, 1]) { put(M_.skin, S(.022, 8), s*.09, 1.64, .01, B); put(M_.black, S(.009, 8), s*.034, 1.665, .105, B); } }

  /* the table */
  canopy(wallAt(W/2, L/2, 0), LAMP-FLOOR, true);
  const o = RAIL, rr = .07, sh = new T.Shape(); sh.moveTo(-o+rr, -o); sh.lineTo(W+o-rr, -o); sh.quadraticCurveTo(W+o, -o, W+o, -o+rr); sh.lineTo(W+o, L+o-rr); sh.quadraticCurveTo(W+o, L+o, W+o-rr, L+o); sh.lineTo(-o+rr, L+o); sh.quadraticCurveTo(-o, L+o, -o, L+o-rr); sh.lineTo(-o, -o+rr); sh.quadraticCurveTo(-o, -o, -o+rr, -o);
  const pts = [], leather = mat({ color: '#2a160d', roughness: .6, side: T.DoubleSide, envMapIntensity: .35 });
  const arc = (h, a0, a1) => { const v = [], n = 18; for (let i = 0; i <= n; i++) { const a = a0+(a1-a0)*i/n, c = Math.cos(a), s = Math.sin(a), r = h[2]-.0015; pts.push([h[0]+c*h[2], h[1]+s*h[2]]); v.push(h[0]+c*r, -.01, h[1]+s*r, h[0]+c*r, RH+.0015, h[1]+s*r); const o = h[2]+.007; v.push(h[0]+c*o, RH+.0015, h[1]+s*o); }
    const g = new T.BufferGeometry(), ix = []; for (let i = 0; i < n; i++) for (const [a, b] of [[0, 1], [1, 2]]) { const p = i*3; ix.push(p+a, p+b, p+3+b, p+a, p+3+b, p+3+a); } g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.setIndex(ix); g.computeVertexNormals(); add(g, leather, 0, 0, 0, 2); };
  const cor = (h, mid) => { const half = P/4+(P/2-Math.acos((CU-.022)/h[2])); arc(h, mid-half, mid+half); };
  cor(HOLES[0], -3*P/4); cor(HOLES[1], -P/4); arc(HOLES[3], -P/2, P/2); cor(HOLES[5], P/4); cor(HOLES[4], 3*P/4); arc(HOLES[2], P/2, 3*P/2);
  sh.holes.push(new T.Path(pts.map(p => new T.Vector2(p[0], p[1])))); const railM = mat({ map: rep(grain('#6a3219', '#2a0e0660', '#b8703f40', 420)), roughness: .22, envMapIntensity: .8 }); railM.map.repeat.set(2.4, 2.4); flat(sh, .085, RH-.085, railM, 3);
  { const B = wallAt(0, 0, 0), y = -FLOOR; for (const [w, d, x, z] of [[W+.16, .05, W/2, -.07], [W+.16, .05, W/2, L+.07], [.05, L+.16, -.07, L/2], [.05, L+.16, W+.07, L/2]]) { put(M_.wood, bx(w, .24, d, .5), x, y-.16, z, B); put(M_.dkwood, bx(w+.03, .03, d+.03, .5), x, y-.285, z, B); } put(M_.dkwood, bx(W, .04, L, .6), W/2, y-.27, L/2, B);
    const leg = [[.055,0],[.075,.02],[.075,.07],[.05,.1],[.062,.16],[.088,.34],[.092,.44],[.06,.5],[.085,.53],[.085,.6]].map(p => new T.Vector2(p[0], p[1])); for (const x of [.1, W-.1]) for (const z of [.1, L*.36, L*.64, L-.1]) put(M_.wood, new T.LatheGeometry(leg, 18), x, 0, z, B);
    // nets
    HOLES.forEach(([x, z, r], i) => { const X = x+(x < W/2 ? -.035 : .035), Z = z+(i < 2 ? -.035 : i > 3 ? .035 : 0); for (let k = 0; k < 4; k++) { const q = r*(1-k*.13); put(M_.cord, new T.TorusGeometry(q, .0028, 4, 18), X, y-.05-k*.05, Z, B, 0, PI/2); } for (let a = 0; a < 10; a++) { const t = a/10*2*PI, g = new T.CylinderGeometry(r, r*.55, .17, 1); put(M_.cord, cy(.0022, .0022, .17, 4), X+Math.cos(t)*r*.8, y-.125, Z+Math.sin(t)*r*.8, B, 0, Math.sin(t)*.16, -Math.cos(t)*.16); g.dispose(); } }); }
  flush();
  // brass around the pockets, and the cloth with the pockets cut out of it
  HOLES.forEach(([x, z, r], i) => { const g = i === 2 || i === 3 ? new T.TorusGeometry(r+.012, .0042, 6, 24, P) : new T.TorusGeometry(r+.012, .0042, 6, 30, P*1.28), q = add(g, brass, x, RH+.001, z); q.rotation.set(P/2, 0, i === 2 ? P/2 : i === 3 ? -P/2 : [P*.61, -P*.89, 0, 0, P*.11, -P*.39][i]); });
  const m = CU+.004, clothC = canvas(1024, 2048, (c, w, h) => { const k = w/(W+2*m); c.scale(k, h/(L+2*m)); c.translate(m, m); c.fillStyle = '#10703a'; c.fillRect(-m, -m, W+2*m, L+2*m);
    for (let i = 0; i < 26000; i++) { c.fillStyle = i%2 ? '#0000000b' : '#ffffff0a'; c.fillRect(-m+Math.random()*(W+2*m), -m+Math.random()*(L+2*m), .003, .012); }
    c.strokeStyle = '#e6f0df'; c.globalAlpha = .8; c.lineWidth = .0042; c.beginPath(); c.moveTo(0, E.BAULK); c.lineTo(W, E.BAULK); c.stroke(); c.beginPath(); c.arc(W/2, E.BAULK, E.DR, 0, P); c.stroke(); c.fillStyle = '#10140f'; for (const q of E.SPOTS.slice(2)) { c.beginPath(); c.arc(q[0], q[1], .006, 0, 7); c.fill(); } c.globalAlpha = 1;
    for (const [x, y, r] of HOLES) { const g = c.createRadialGradient(x, y, r*.8, x, y, r*1.25); g.addColorStop(0, '#04140cd0'); g.addColorStop(1, '#04140c00'); c.fillStyle = g; c.beginPath(); c.arc(x, y, r*1.25, 0, 7); c.fill(); }
    c.globalCompositeOperation = 'destination-out'; for (const [x, y, r] of HOLES) { c.beginPath(); c.arc(x, y, r-.002, 0, 7); c.fill(); } });
  const cl = add(new T.PlaneGeometry(W+2*m, L+2*m), mat({ map: tex(clothC), roughness: 1, alphaTest: .5, envMapIntensity: .25 }), W/2, 0, L/2, 2); cl.rotation.x = -P/2;
  for (const [x, y, r] of HOLES) { add(new T.CylinderGeometry(r+.001, r*.85, .13, 28, 1, true), mat({ color: '#1a0f0a', roughness: .85, side: T.BackSide, envMapIntensity: .15 }), x, -.065, y); add(new T.CircleGeometry(r, 24), dark, x, -.128, y).rotation.x = -P/2; }
  const cushT = mat({ color: '#177d3e', roughness: 1, envMapIntensity: .25 }), cushD = mat({ color: '#0a3a20', roughness: 1, envMapIntensity: .1 });
  const cush = (a, b, r1, r2, f, inset, h, y, mt, s) => { const g = new T.Shape(), n = -inset; g.moveTo(-CU-.002, a-r1); g.lineTo(-r1, a-r1); g.absarc(-r1, a, r1+n, -P/2, 0, false); g.lineTo(n, b); g.absarc(-r2, b, r2+n, 0, P/2, false); g.lineTo(-CU-.002, b+r2); g.closePath(); const p = g.extractPoints(12).shape.map(v => { const u = f(v.x, v.y); return new T.Vector2(u[0], u[1]); }); if (T.ShapeUtils.isClockWise(p)) p.reverse(); flat(new T.Shape(p), h, y, mt, s); };
  const cc = E.CC, cm = E.CM, rj = E.RJ, rm = E.RM;
  for (const [a, b, r1, r2, f] of [[cc, L/2-cm, rj, rm, (x, y) => [x, y]], [L/2+cm, L-cc, rm, rj, (x, y) => [x, y]], [cc, L/2-cm, rj, rm, (x, y) => [W-x, y]], [L/2+cm, L-cc, rm, rj, (x, y) => [W-x, y]], [cc, W-cc, rj, rj, (x, y) => [y, x]], [cc, W-cc, rj, rj, (x, y) => [y, L-x]]]) { cush(a, b, r1, r2, f, 0, .015, .025, cushT, 3); cush(a, b, r1, r2, f, .009, .026, 0, cushD, 0); }

  /* balls */
  const face = canvas(1024, 512, (c, w, h) => { c.fillStyle = '#f3eddc'; c.fillRect(0, 0, w, h); c.fillStyle = '#c9202b'; for (const x of [0, .25, .5, .75, 1]) { c.beginPath(); c.arc(x*w, h/2, 17, 0, 7); c.fill(); } });
  const bm = ['#ffffff', '#b00d18', '#efc00c', '#0b6b38', '#6b3817', '#1448b8', '#ee7d97', '#0b0b0d'].map((c, t) => mat({ color: c, map: t ? null : tex(face), roughness: .08, envMapIntensity: .9 })), geo = new T.SphereGeometry(R1, 32, 22); geo.rotateX(-P/2);
  const ball = Array.from({ length: E.N }, (_, i) => { const b = add(geo, bm[E.type(i)], 0, 0, 0, 3); b.visible = false; return b; });

  /* cue: tip at the origin, butt along +Z */
  const cueG = new T.Group(); scene.add(cueG); const cyl = (a, b, r1, r2, mt) => { const g = new T.CylinderGeometry(r2, r1, b-a, 18); g.rotateX(P/2); add(g, mt, 0, 0, (a+b)/2, 1, cueG); }; const rad = z => .0045+z/1.42*.0095;
  for (const [a, b, c, ro] of [[0, .008, '#3d79b8', 1], [.008, .026, '#f2e8cc', .4], [.026, .95, '#d9a766', .35], [.95, .97, '#d8ae5a', .3], [.97, 1.42, '#121113', .22]]) cyl(a, b, rad(a), rad(b), mat({ color: c, roughness: ro }));

  /* guides on the cloth */
  const MAXV = 1200, gp = new Float32Array(MAXV*3), gc = new Float32Array(MAXV*3), gg = new T.BufferGeometry(); gg.setAttribute('position', new T.BufferAttribute(gp, 3)); gg.setAttribute('color', new T.BufferAttribute(gc, 3));
  const guide = add(gg, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: .8, side: T.DoubleSide, depthWrite: false, toneMapped: false })); guide.frustumCulled = false; let nv = 0;
  const quad = (a, b, c, d, col) => { if (nv+6 > MAXV) return; for (const p of [a, b, c, a, c, d]) { gp.set([p[0], .0016, p[1]], nv*3); gc.set(col, nv*3); nv++; } };
  const seg = (a, b, w, col) => { const dx = b[0]-a[0], dy = b[1]-a[1], l = Math.hypot(dx, dy); if (l < 1e-5) return; const nx = -dy/l*w, ny = dx/l*w; quad([a[0]+nx, a[1]+ny], [b[0]+nx, b[1]+ny], [b[0]-nx, b[1]-ny], [a[0]-nx, a[1]-ny], col); };
  const ring = (c, r, w, col, dash) => { for (let i = 0; i < 28; i++) { if (dash && i%2) continue; const a = i/28*2*P, b = (i+1)/28*2*P; seg([c[0]+Math.cos(a)*r, c[1]+Math.sin(a)*r], [c[0]+Math.cos(b)*r, c[1]+Math.sin(b)*r], w, col); } };

  let shadowKey = '', ratio = 2, slow = 0, dirty = true, last = '', stand0 = null; const eye = new T.Vector3(W/2, 1.4, L+1), look = new T.Vector3(W/2, 0, L/2), wantE = new T.Vector3(), wantL = new T.Vector3(), M = new T.Matrix4(), ray = new T.Raycaster(), plane = new T.Plane(new T.Vector3(0, 1, 0), 0), hit = new T.Vector3();
  const api = { snap: true };
  api.resize = () => { const r = cv.getBoundingClientRect(); if (!r.width || !r.height) return; ren.setPixelRatio(Math.min(ratio, devicePixelRatio || 1)); ren.setSize(r.width, r.height, false); cam.aspect = r.width/r.height; cam.fov = cam.aspect < .8 ? 68 : 48; cam.updateProjectionMatrix(); dirty = true; };
  api.pick = e => { const r = cv.getBoundingClientRect(); ray.setFromCamera({ x: (e.clientX-r.left)/r.width*2-1, y: 1-(e.clientY-r.top)/r.height*2 }, cam); return ray.ray.intersectPlane(plane, hit) ? [hit.x, hit.z] : null; };
  api.ballAt = (e, pos) => { const r = cv.getBoundingClientRect(); let best = -1, d = 34; const v = new T.Vector3(); pos.forEach((p, i) => { if (!p) return; v.set(p[0], R1, p[1]).project(cam); if (v.z > 1) return; const q = Math.hypot((v.x+1)/2*r.width+r.left-e.clientX, (1-v.y)/2*r.height+r.top-e.clientY); if (q < d) { d = q; best = i; } }); return best; };
  api.render = (s, dt) => {
    if (s.phase === 'run' && ratio > 1) { slow = Math.max(0, slow+(dt > .028 ? 1 : -1)); if (slow > 45) { slow = 0; ratio = ratio > 1.5 ? 1.5 : 1; if (ratio === 1) ren.shadowMap.type = T.PCFShadowMap; api.resize(); } } // ease off on slower phones
    const dx = Math.cos(s.ang), dy = Math.sin(s.ang), h = s.eye;
    if (s.orb) { const o = s.orb, c = Math.cos(o.el)*o.r; wantE.set(W/2+Math.sin(o.az)*c, Math.min(1.6, Math.sin(o.el)*o.r), L/2+Math.cos(o.az)*c); wantL.set(W/2, 0, L/2); }
    else if (s.placing) { wantE.copy(eye); wantL.copy(look); }   // hold still while the white is being placed
    else if (s.mine && s.phase === 'aim') { const back = .55+.52*h, up = .16+.86*h; wantE.set(s.cue[0]-dx*back, up, s.cue[1]-dy*back); const a = .85-.6*h; wantL.set(s.cue[0]+dx*a, 0, s.cue[1]+dy*a); stand0 = { x: s.cue[0]-dx*back, y: s.cue[1]-dy*back, up: Math.max(up, .85) }; }
    else if (s.phase === 'run' && stand0 && s.was) { const c = s.balls[0]; wantE.set(stand0.x, stand0.up, stand0.y); wantL.set(((c ? c[0] : W/2)+W/2)/2, 0, ((c ? c[1] : L/2)+L/2)/2); }
    else { stand0 = null; wantE.set(W/2+.2, 1.42, L+1.05); wantL.set(W/2, 0, L*.5); } // watching from the end of the table
    const f = api.snap || s.still ? 1 : 1-Math.exp(-dt*(s.orb ? 14 : s.phase === 'aim' && s.hold ? 26 : 7)); api.snap = false; eye.lerp(wantE, f); look.lerp(wantL, f);
    // keep the eye inside the room
    eye.x = Math.min(cx+RX-.3, Math.max(cx-RX+.3, eye.x)); eye.z = Math.min(cz+RZ-.3, Math.max(cz-RZ+.3, eye.z));
    cam.position.copy(eye); cam.lookAt(look); cam.updateMatrixWorld(); if (s.board) paintBoard(s.board);
    const key = [eye.x.toFixed(4), eye.y.toFixed(4), eye.z.toFixed(4), look.x.toFixed(4), look.z.toFixed(4), s.phase, s.ang.toFixed(5), s.power, s.spin, s.cue, s.showCue, s.hand, s.sig, s.guide && s.guide.key, s.drops.length ? s.now : 0, boardKey].join(); if (key === last && !dirty && s.phase !== 'run') return; last = key; dirty = false;
    const sk = [s.balls, s.showCue && [s.ang, s.cue, s.pull, s.spin], s.drops.length ? s.now : 0].join('|'); if (sk !== shadowKey || s.phase === 'run') { shadowKey = sk; ren.shadowMap.needsUpdate = true; }
    for (let i = 0; i < E.N; i++) { const p = s.balls[i], b = ball[i], r = i ? R1 : R0; b.visible = !!p; if (p) b.position.set(p[0], r, p[1]); }
    for (const d of s.drops) { const t = Math.min(1, (s.now-d.t)/260), b = ball[d.i], r = d.i ? R1 : R0; b.visible = true; b.position.set(d.x+(d.p[0]-d.x)*Math.min(1, t*1.4), r-.13*t*t, d.y+(d.p[1]-d.y)*Math.min(1, t*1.4)); }
    for (const i of [0]) { const O = s.orient[i], [a, b, c] = O; M.set(a[0], c[0], b[0], 0, a[2], c[2], b[2], 0, a[1], c[1], b[1], 0, 0, 0, 0, 1); ball[i].quaternion.setFromRotationMatrix(M); }
    cueG.visible = s.showCue; if (s.showCue) { // lift the butt just enough to clear the cushion behind the white
      const bx = dx > 0 ? s.cue[0]/dx : dx < 0 ? (s.cue[0]-W)/dx : 9, by = dy > 0 ? s.cue[1]/dy : dy < 0 ? (s.cue[1]-L)/dy : 9, d = Math.max(.03, Math.min(bx, by)), el = Math.min(.75, Math.max(.075, Math.atan2(RH-R0+.016, d))), g = R0+.006+s.pull*.23, c = Math.cos(el), n = Math.sin(el);
      cueG.position.set(s.cue[0]-dx*g*c-dy*s.spin[0]*R0*.5, R0+s.spin[1]*R0*.5+g*n, s.cue[1]-dy*g*c+dx*s.spin[0]*R0*.5); cueG.lookAt(cueG.position.x-dx*c, cueG.position.y+n, cueG.position.z-dy*c); }
    nv = 0; const wh = [1, 1, 1], G = s.guide; if (G) { seg(G.from, G.ghost, .0016, wh); ring(G.ghost, R0, .0013, wh); if (G.obj) seg(G.obj[0], G.obj[1], .0024, G.ok ? wh : [1, .2, .15]); if (G.after) for (let i = 1; i < G.after.length; i++) seg(G.after[i-1], G.after[i], .0014, [.75, .9, 1]); }
    if (s.hand) { ring(s.cue, .042, .0016, [1, .85, .3], true); if (s.hand === 1) seg([0, E.BAULK], [W, E.BAULK], .003, [1, .85, .3]); }
    gg.setDrawRange(0, nv); gg.attributes.position.needsUpdate = gg.attributes.color.needsUpdate = true;
    ren.render(scene, cam); };
  api.touch = () => { dirty = true; };
  // walking round the table: angle, height angle and distance, all about the middle of the cloth
  api.orbit = () => { const x = eye.x-W/2, z = eye.z-L/2, h = Math.hypot(x, z); return api.keep({ az: Math.atan2(x, z), el: Math.max(.36, Math.atan2(eye.y, h)), r: Math.max(cam.aspect < .8 ? 3.9 : 3.3, Math.hypot(h, eye.y)) }); };
  api.keep = o => { o.el = Math.max(.08, Math.min(.8, o.el)); o.r = Math.max(1.9, Math.min(4.6, o.r)); return o; };
  api.info = () => ren.info.render;
  return api;
};
})();
