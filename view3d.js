// Hare & Hounds: first-person view. Draws the same game state as the table-top view, in 3D, with three.js.
// Game x,y (metres) become X,Z here; Y is height above the cloth.
(function () {
'use strict';
const E = Engine, { W, L, R0, R1 } = E, CU = .042, RAIL = .115, RH = .043, FLOOR = -.8;
const HOLES = [[-.016,-.016,.056],[W+.016,-.016,.056],[-.044,L/2,.048],[W+.044,L/2,.048],[-.016,L+.016,.056],[W+.016,L+.016,.056]];
const canvas = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; };

window.View3D = function (cv) {
  const T = THREE; T.ColorManagement.legacyMode = false;
  const ren = new T.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' });
  ren.outputEncoding = T.sRGBEncoding; ren.toneMapping = T.ACESFilmicToneMapping; ren.toneMappingExposure = 1.05; ren.shadowMap.enabled = true; ren.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene(); scene.background = new T.Color('#1a0a0c');
  const cam = new T.PerspectiveCamera(58, 1, .02, 30);
  const tex = (c, rx, ry) => { const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 8; if (rx) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, ry); } return t; };
  const mat = (o) => new T.MeshStandardMaterial(Object.assign({ roughness: .8, metalness: 0 }, o));
  const add = (g, m, x, y, z, sh, par) => { const q = new T.Mesh(g, m); q.position.set(x||0, y||0, z||0); if (sh) { q.castShadow = !!(sh & 1); q.receiveShadow = !!(sh & 2); } (par || scene).add(q); return q; };
  const flat = (shape, h, y, m, sh) => { const g = new T.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false, curveSegments: 14 }); g.rotateX(Math.PI/2); return add(g, m, 0, y+h, 0, sh); }; // plan shape in x,y, extruded upwards

  /* light: a long pub lamp over the table, and a dim warm room */
  scene.add(new T.HemisphereLight('#ffe2bd', '#4a2a20', .5));
  for (const z of [L*.22, L*.78]) { const s = new T.SpotLight('#fff0d4', .88, 6, 1.12, .75, 1.2); s.position.set(W/2, 1.32, z); s.target.position.set(W/2, 0, z); s.castShadow = true; s.shadow.mapSize.set(1024, 1024); s.shadow.camera.near = .3; s.shadow.camera.far = 2.4; s.shadow.bias = -.0006; s.shadow.radius = 4; scene.add(s, s.target); }
  for (const [x, z] of [[W/2-2.2, L/2-2.4], [W/2+2.2, L/2-2.4], [W/2-2.2, L/2+2.4], [W/2+2.2, L/2+2.4]]) { const p = new T.PointLight('#ffc98a', .85, 5, 1.5); p.position.set(x, .95, z); scene.add(p); }
  // reflections: the lamp and the dark room, as the balls would see them
  { const r = new T.Scene(), b = (w, h, d, x, y, z, c, k) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k), side: T.DoubleSide })); m.position.set(x, y, z); r.add(m); };
    b(10, 6, 10, 0, 0, 0, '#5a2a22', .35); b(9, .1, 9, 0, -1.2, 0, '#157a45', .35); b(.5, .1, 2.2, 0, 2.2, 0, '#fff1d6', 14); b(1.6, 1.2, .1, 4, .8, -4.6, '#ffd9a0', 2);
    const p = new T.PMREMGenerator(ren); scene.environment = p.fromScene(r, .02).texture; p.dispose(); }

  /* room */
  const RX = 3.1, RZ = 3.4, cx = W/2, cz = L/2, HT = 2.35;
  const carpet = canvas(256, 256, (c, w) => { c.fillStyle = '#4a1019'; c.fillRect(0, 0, w, w); for (const [x, y] of [[64,64],[192,192]]) { c.strokeStyle = '#8a5a2a'; c.lineWidth = 5; c.beginPath(); c.moveTo(x, y-46); c.lineTo(x+46, y); c.lineTo(x, y+46); c.lineTo(x-46, y); c.closePath(); c.stroke(); c.fillStyle = '#23452f'; c.beginPath(); c.arc(x, y, 16, 0, 7); c.fill(); } for (let i = 0; i < 5000; i++) { c.fillStyle = i%2 ? '#0002' : '#ffffff0a'; c.fillRect(Math.random()*w, Math.random()*w, 2, 2); } });
  const fl = add(new T.PlaneGeometry(RX*2, RZ*2), mat({ map: tex(carpet, 14, 15), roughness: 1, envMapIntensity: .3 }), cx, FLOOR, cz, 2); fl.rotation.x = -Math.PI/2;
const wallC = canvas(1024, 512, (c, w, h) => { c.fillStyle = '#e6d6b4'; c.fillRect(0, 0, w, h); for (let i = 0; i < 2600; i++) { c.fillStyle = i%2 ? '#a8885010' : '#ffffff18'; c.beginPath(); c.arc(Math.random()*w, Math.random()*h, 3+Math.random()*16, 0, 7); c.fill(); } // lime plaster between oak timbers
    const oak = (x, y, a, b) => { c.fillStyle = '#2f1a10'; c.fillRect(x, y, a, b); for (let i = 0; i < 26; i++) { c.fillStyle = i%2 ? '#4a2c1a70' : '#1a0c0680'; if (a > b) c.fillRect(x+Math.random()*a, y+Math.random()*b, 60+Math.random()*160, 1.5); else c.fillRect(x+Math.random()*a, y+Math.random()*b, 1.5, 40+Math.random()*120); } };
    for (let x = 0; x < w; x += 256) oak(x, 0, 34, h); oak(0, 0, w, 26); oak(0, 300, w, 28); oak(0, 482, w, 30); });
  for (const [x, z, r, w] of [[cx, cz-RZ, 0, RX*2], [cx, cz+RZ, Math.PI, RX*2], [cx-RX, cz, Math.PI/2, RZ*2], [cx+RX, cz, -Math.PI/2, RZ*2]]) { const q = add(new T.PlaneGeometry(w, HT), mat({ map: tex(wallC, 2, 1), roughness: .95, envMapIntensity: .35 }), x, FLOOR+HT/2, z); q.rotation.y = r; }
// ceiling: four plaster panels in relief between crossed beams, after the pub's own (the pattern is ours)
  const relief = (c, w) => { const dot = (x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }, L4 = f => { for (let i = 0; i < 4; i++) { c.save(); c.translate(w/2, w/2); c.rotate(i*Math.PI/2); f(); c.restore(); } };
    c.lineWidth = 9; c.strokeRect(22, 22, w-44, w-44); c.lineWidth = 4; c.strokeRect(44, 44, w-88, w-88); c.lineWidth = 9; c.beginPath(); c.arc(w/2, w/2, 74, 0, 7); c.stroke(); for (let i = 0; i < 6; i++) dot(w/2+Math.cos(i*1.0472)*34, w/2+Math.sin(i*1.0472)*34, 18); dot(w/2, w/2, 13);
    L4(() => { c.lineWidth = 7; c.beginPath(); c.moveTo(60, 60); c.bezierCurveTo(130, 70, 80, 150, 160, 160); c.stroke(); c.beginPath(); c.arc(150, 112, 26, 0, 5); c.stroke(); c.beginPath(); c.arc(112, 150, 26, 2, 7); c.stroke(); dot(150, 112, 9); dot(112, 150, 9); for (const [x, y] of [[172, 172], [190, 120], [120, 190]]) { c.beginPath(); c.ellipse(x, y, 17, 9, Math.PI/4, 0, 7); c.fill(); } c.beginPath(); c.moveTo(0, 78); c.quadraticCurveTo(24, 140, 0, 196); c.quadraticCurveTo(-24, 140, 0, 78); c.stroke(); }); };
  const ceilC = canvas(512, 512, (c, w) => { c.fillStyle = '#e9dcc0'; c.fillRect(0, 0, w, w); for (const [o, k] of [[4, '#9c845c'], [-3, '#fffaf0'], [0, '#efe3c8']]) { c.save(); c.translate(o, o); c.strokeStyle = c.fillStyle = k; relief(c, w); c.restore(); } });
  const ce = add(new T.PlaneGeometry(RX*2, RZ*2), mat({ map: tex(ceilC, 2, 2), roughness: 1, envMapIntensity: .6, emissive: '#2c2114' }), cx, FLOOR+HT, cz); ce.rotation.x = Math.PI/2;
  const oak = mat({ color: '#2f1a10', roughness: .8, envMapIntensity: .4 }); add(new T.BoxGeometry(RX*2, .14, .2), oak, cx, FLOOR+HT-.07, cz); for (const x of [-RX+.08, 0, RX-.08]) add(new T.BoxGeometry(.2, .16, RZ*2), oak, cx+x, FLOOR+HT-.08, cz);
  { // inglenook at the far end
    const br = canvas(512, 512, (c, w) => { c.fillStyle = '#b9a182'; c.fillRect(0, 0, w, w); for (let r = 0; r < 16; r++) for (let q = -1; q < 8; q++) { c.fillStyle = ['#8e4027','#7a3320','#9c4c30','#6e2d1d'][(r*5+q*3+9)%4]; c.fillRect(q*64+(r%2)*32+2, r*32+2, 60, 28); } }), bm = (x, y) => mat({ map: tex(br, x, y), roughness: .95, envMapIntensity: .3 }), z = cz-RZ;
    for (const x of [-.98, .98]) add(new T.BoxGeometry(.4, 1.12, .5), bm(.6, 1.7), cx+x, FLOOR+.56, z+.25); add(new T.BoxGeometry(2.5, .2, .56), oak, cx, FLOOR+1.2, z+.28); add(new T.PlaneGeometry(1.6, 1.12), mat({ map: tex(br, 2.4, 2), color: '#4a3026', roughness: 1, envMapIntensity: .1 }), cx, FLOOR+.56, z+.02);
    const fire = canvas(256, 256, (c, w) => { c.globalCompositeOperation = 'lighter'; for (let i = 0; i < 46; i++) { const x = 30+Math.random()*196, H = (70+Math.random()*150)*(1-Math.abs(x-128)/170), g = c.createLinearGradient(0, 256, 0, 256-H); g.addColorStop(0, '#ffb23a'); g.addColorStop(.5, '#e2520f90'); g.addColorStop(1, '#a0200000'); c.fillStyle = g; c.beginPath(); c.moveTo(x-16, 256); c.bezierCurveTo(x-22, 256-H*.5, x+4, 256-H*.6, x+(Math.random()-.5)*24, 256-H); c.bezierCurveTo(x+10, 256-H*.5, x+22, 256-H*.4, x+16, 256); c.fill(); } });
    add(new T.PlaneGeometry(1.2, 1.1), new T.MeshBasicMaterial({ map: tex(fire), transparent: true, depthWrite: false }), cx, FLOOR+.62, z+.2); for (const [x, y, r] of [[-.2, .1, .2], [.18, .1, -.15], [0, .2, .05]]) { const g = add(new T.CylinderGeometry(.06, .06, .8, 10), oak, cx+x, FLOOR+y, z+.24); g.rotation.z = Math.PI/2+r; }
    const p = new T.PointLight('#ff7a2a', 1.5, 3.6, 1.6); p.position.set(cx, FLOOR+.95, z+.55); scene.add(p);
    for (const [x, c] of [[-.8, '#cfa653'], [-.62, '#cfa653'], [.72, '#7a4a18'], [.86, '#1f5a3c']]) add(new T.CylinderGeometry(.03, .045, .13, 14), mat({ color: c, roughness: .3, metalness: c === '#cfa653' ? .9 : 0 }), cx+x, FLOOR+1.365, z+.3); }
  const wood = mat({ color: '#5a2814', roughness: .42 }), brass = mat({ color: '#d8ae5a', roughness: .25, metalness: .9 }), dark = mat({ color: '#0b0605', roughness: .9, envMapIntensity: .1 });
  const board = (tx, w, h, x, y, z, ry) => { const g = new T.Group(); g.position.set(x, y, z); g.rotation.y = ry; scene.add(g); add(new T.BoxGeometry(w+.07, h+.07, .035), wood, 0, 0, .01, 0, g); add(new T.PlaneGeometry(w, h), mat({ map: tx, roughness: .7, emissive: '#ffffff', emissiveMap: tx, emissiveIntensity: .28 }), 0, 0, .031, 0, g); };
  { // the sign from the menu, over the fire and at the other end
    const paint = (c, im) => { c.fillStyle = '#2e0a13'; c.fillRect(0, 0, 720, 660); if (im) c.drawImage(im, 0, -10, 720, 540); c.fillStyle = '#f0d9a0'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '900 92px "Vollkorn SC",Georgia,serif'; c.fillText('Hare & Hounds', 360, 590, 660); };
    const c = canvas(720, 660, c => paint(c)), t = tex(c); board(t, .78, .715, cx, 1.03, cz-RZ+.02, 0); board(t, .95, .87, cx, .85, cz+RZ, Math.PI);
    try { const s = document.querySelector('#menu svg').cloneNode(true); s.setAttribute('width', 720); s.setAttribute('height', 540); const i = new Image(); i.onload = () => { paint(c.getContext('2d'), i); t.needsUpdate = true; dirty = true; }; i.src = 'data:image/svg+xml,' + encodeURIComponent(new XMLSerializer().serializeToString(s)); } catch {} }
  { const c = canvas(512, 512, c => { c.fillStyle = '#161616'; c.fillRect(0, 0, 512, 512); c.translate(256, 256); const col = [['#e9dcb8','#b3202a'],['#17171a','#1d6b3d']]; for (let i = 0; i < 20; i++) for (const [a, b, k] of [[0,170,0],[95,108,1],[158,171,1]]) { c.beginPath(); c.arc(0, 0, b, (i-.5)*Math.PI/10, (i+.5)*Math.PI/10); c.arc(0, 0, a, (i+.5)*Math.PI/10, (i-.5)*Math.PI/10, true); c.closePath(); c.fillStyle = col[i%2][k]; c.fill(); } c.beginPath(); c.arc(0, 0, 18, 0, 7); c.fillStyle = '#1d6b3d'; c.fill(); c.beginPath(); c.arc(0, 0, 8, 0, 7); c.fillStyle = '#b3202a'; c.fill(); });
    board(tex(c), .5, .5, cx-RX, .95, cz-.6, Math.PI/2); }
  { const c = canvas(512, 256, (c, w, h) => { c.fillStyle = '#2a120a'; c.fillRect(0, 0, w, h); const cs = ['#7a4a18','#1f5a3c','#8a1f22','#c9a24a','#3a2414','#d8d2bc']; for (const y of [118, 240]) { c.fillStyle = '#6b3820'; c.fillRect(0, y, w, 12); for (let x = 12; x < w-20; x += 27) { const k = cs[(x*7+y)%6|0], t = 62+(x*13%22); c.fillStyle = k; c.fillRect(x, y-t+22, 18, t-22); c.fillRect(x+6, y-t, 6, 24); c.fillStyle = '#ffffff40'; c.fillRect(x+3, y-t+26, 3, t-32); c.fillStyle = '#efe3c4'; c.fillRect(x+2, y-26, 14, 13); } } });
    board(tex(c), 1.8, .9, cx+RX, .85, cz-.3, -Math.PI/2); }

  /* table */
  const woodC = canvas(256, 1024, (c, w, h) => { c.fillStyle = '#6b2f17'; c.fillRect(0, 0, w, h); for (let i = 0; i < 420; i++) { c.strokeStyle = i%3 ? '#2a0e0633' : '#b8683a30'; c.lineWidth = .6+Math.random()*2; const x = Math.random()*w, y = Math.random()*h; c.beginPath(); c.moveTo(x, y); c.bezierCurveTo(x+5, y+70, x-5, y+150, x+2, y+220+Math.random()*200); c.stroke(); } });
  const wt = tex(woodC, 2.2, 1.1), rail = mat({ map: wt, roughness: .3 });
  const o = RAIL, rr = .06, sh = new T.Shape(); sh.moveTo(-o+rr, -o); sh.lineTo(W+o-rr, -o); sh.quadraticCurveTo(W+o, -o, W+o, -o+rr); sh.lineTo(W+o, L+o-rr); sh.quadraticCurveTo(W+o, L+o, W+o-rr, L+o); sh.lineTo(-o+rr, L+o); sh.quadraticCurveTo(-o, L+o, -o, L+o-rr); sh.lineTo(-o, -o+rr); sh.quadraticCurveTo(-o, -o, -o+rr, -o);
  // opening in the rail: the cushion rectangle widened by the six pockets
  const pts = [], leather = mat({ color: '#1d110c', roughness: .6, side: T.DoubleSide, envMapIntensity: .35 });
  const arc = (h, a0, a1) => { const v = [], n = 18; for (let i = 0; i <= n; i++) { const a = a0+(a1-a0)*i/n, c = Math.cos(a), s = Math.sin(a), r = h[2]-.0015; pts.push([h[0]+c*h[2], h[1]+s*h[2]]); v.push(h[0]+c*r, -.01, h[1]+s*r, h[0]+c*r, RH+.0015, h[1]+s*r); const o = h[2]+.007; v.push(h[0]+c*o, RH+.0015, h[1]+s*o); }
    const g = new T.BufferGeometry(), ix = []; for (let i = 0; i < n; i++) for (const [a, b] of [[0, 1], [1, 2]]) { const p = i*3; ix.push(p+a, p+b, p+3+b, p+a, p+3+b, p+3+a); } g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.setIndex(ix); g.computeVertexNormals(); add(g, leather, 0, 0, 0, 2); }, P = Math.PI;
  const cor = (h, mid) => { const half = P/4+(P/2-Math.acos((CU-.016)/h[2])); arc(h, mid-half, mid+half); };
  cor(HOLES[0], -3*P/4); cor(HOLES[1], -P/4); arc(HOLES[3], -P/2, P/2); cor(HOLES[5], P/4); cor(HOLES[4], 3*P/4); arc(HOLES[2], P/2, 3*P/2);
  sh.holes.push(new T.Path(pts.map(p => new T.Vector2(p[0], p[1]))));
  flat(sh, .075, RH-.075, rail, 3);
  for (const [w, d, x, z] of [[W+.18, .03, W/2, -.075], [W+.18, .03, W/2, L+.075], [.03, L+.18, -.075, L/2], [.03, L+.18, W+.075, L/2]]) add(new T.BoxGeometry(w, .2, d), wood, x, -.13, z, 1);
  for (const x of [.02, W-.02]) for (const z of [.05, L-.05]) { add(new T.CylinderGeometry(.05, .035, .62, 16), wood, x, FLOOR+.31, z, 1); add(new T.CylinderGeometry(.036, .04, .03, 16), brass, x, FLOOR+.015, z); }
  // cloth, with the pockets cut out of it
  const m = CU+.004, clothC = canvas(1024, 2048, (c, w, h) => { const k = w/(W+2*m); c.scale(k, h/(L+2*m)); c.translate(m, m); c.fillStyle = '#137c44'; c.fillRect(-m, -m, W+2*m, L+2*m);
    for (let i = 0; i < 26000; i++) { c.fillStyle = i%2 ? '#0000000c' : '#ffffff0b'; c.fillRect(-m+Math.random()*(W+2*m), -m+Math.random()*(L+2*m), .0022, .006); }
    c.strokeStyle = '#e6f0df'; c.globalAlpha = .75; c.lineWidth = .0035; c.beginPath(); c.moveTo(0, E.BAULK); c.lineTo(W, E.BAULK); c.stroke(); c.beginPath(); c.arc(W/2, E.BAULK, .152, 0, P); c.stroke(); c.fillStyle = '#e6f0df'; c.beginPath(); c.arc(E.SPOT[0], E.SPOT[1], .006, 0, 7); c.fill(); c.globalAlpha = 1;
    for (const [x, y, r] of HOLES) { const g = c.createRadialGradient(x, y, r*.8, x, y, r*1.25); g.addColorStop(0, '#04140cd0'); g.addColorStop(1, '#04140c00'); c.fillStyle = g; c.beginPath(); c.arc(x, y, r*1.25, 0, 7); c.fill(); }
    c.globalCompositeOperation = 'destination-out'; for (const [x, y, r] of HOLES) { c.beginPath(); c.arc(x, y, r-.002, 0, 7); c.fill(); } });
  const cl = add(new T.PlaneGeometry(W+2*m, L+2*m), mat({ map: tex(clothC), roughness: 1, alphaTest: .5, envMapIntensity: .25 }), W/2, 0, L/2, 2); cl.rotation.x = -P/2;
  for (const [x, y, r] of HOLES) { const c = new T.CylinderGeometry(r+.001, r*.85, .13, 28, 1, true), k = add(c, mat({ color: '#1a0f0a', roughness: .85, side: T.BackSide, envMapIntensity: .15 }), x, -.065, y); add(new T.CircleGeometry(r, 24), dark, x, -.128, y).rotation.x = -P/2;
    }
  // cushions
  const cushT = mat({ color: '#1a7f49', roughness: 1, envMapIntensity: .25 }), cushD = mat({ color: '#0a3a20', roughness: 1, envMapIntensity: .1 });
  const cush = (a, b, r1, r2, f, inset, h, y, mt, s) => { const g = new T.Shape(), n = -inset; g.moveTo(-CU-.002, a-r1); g.lineTo(-r1, a-r1); g.absarc(-r1, a, r1+n, -P/2, 0, false); g.lineTo(n, b); g.absarc(-r2, b, r2+n, 0, P/2, false); g.lineTo(-CU-.002, b+r2); g.closePath(); const p = g.extractPoints(12).shape.map(v => { const u = f(v.x, v.y); return new T.Vector2(u[0], u[1]); }); if (T.ShapeUtils.isClockWise(p)) p.reverse(); flat(new T.Shape(p), h, y, mt, s); };
  const cc = E.CC, cm = E.CM, rj = E.RJ, rm = E.RM;
  for (const [a, b, r1, r2, f] of [[cc, L/2-cm, rj, rm, (x, y) => [x, y]], [L/2+cm, L-cc, rm, rj, (x, y) => [x, y]], [cc, L/2-cm, rj, rm, (x, y) => [W-x, y]], [L/2+cm, L-cc, rm, rj, (x, y) => [W-x, y]], [cc, W-cc, rj, rj, (x, y) => [y, x]], [cc, W-cc, rj, rj, (x, y) => [y, L-x]]]) { cush(a, b, r1, r2, f, 0, .015, .025, cushT, 3); cush(a, b, r1, r2, f, .009, .026, 0, cushD, 0); }

  /* lamp */
  { const g = new T.Group(); g.position.set(W/2, 1.16, L/2); scene.add(g); const s = new T.Shape(); s.moveTo(-.2, 0); s.lineTo(.2, 0); s.lineTo(.09, .13); s.lineTo(-.09, .13); s.closePath(); const e = new T.ExtrudeGeometry(s, { depth: 1.3, bevelEnabled: false }); e.translate(0, 0, -.65); add(e, mat({ color: '#174a31', roughness: .35, side: T.DoubleSide }), 0, .05, 0, 0, g);
    add(new T.BoxGeometry(.41, .02, 1.32), brass, 0, .045, 0, 0, g); const b = add(new T.PlaneGeometry(.37, 1.26), new T.MeshBasicMaterial({ color: '#fff3d8' }), 0, .033, 0, 0, g); b.rotation.x = P/2; for (const z of [-.45, .45]) add(new T.CylinderGeometry(.005, .005, .5, 6), brass, 0, .4, z, 0, g); }

  /* balls */
  const face = (bg, spots) => tex(canvas(1024, 512, (c, w, h) => { c.fillStyle = bg; c.fillRect(0, 0, w, h); spots(c, w, h); }));
  const maps = [face('#f3eddc', (c, w, h) => { c.fillStyle = '#c9202b'; for (const x of [0, .25, .5, .75, 1]) { c.beginPath(); c.arc(x*w, h/2, 17, 0, 7); c.fill(); } }), null, null, face('#0c0c0e', (c, w, h) => { for (const x of [.25, .75]) { c.fillStyle = '#f7f3e8'; c.beginPath(); c.arc(x*w, h/2, 84, 0, 7); c.fill(); c.fillStyle = '#111'; c.font = '700 130px Cabin,Arial,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('8', x*w, h/2+6); } })];
  const bm = ['#ffffff', '#c5101c', '#f2b705', '#ffffff'].map((c, t) => mat({ color: c, map: maps[t], roughness: .09, envMapIntensity: .9 }));
  const geo = [R0, R1].map(r => { const g = new T.SphereGeometry(r, 40, 28); g.rotateX(-P/2); return g; });
  const ball = Array.from({ length: 16 }, (_, i) => { const b = add(geo[i ? 1 : 0], bm[E.type(i)], 0, 0, 0, 3); b.visible = false; b.matrixAutoUpdate = true; return b; });

  /* cue: tip at the origin, butt along +Z */
  const cueG = new T.Group(); scene.add(cueG); const cyl = (a, b, r1, r2, mt) => { const g = new T.CylinderGeometry(r2, r1, b-a, 18); g.rotateX(P/2); add(g, mt, 0, 0, (a+b)/2, 1, cueG); }; const rad = z => .0045+z/1.42*.0095;
  for (const [a, b, c, ro] of [[0, .008, '#3d79b8', 1], [.008, .026, '#f2e8cc', .4], [.026, .95, '#d9a766', .35], [.95, .97, '#d8ae5a', .3], [.97, 1.42, '#3a1710', .25]]) cyl(a, b, rad(a), rad(b), mat({ color: c, roughness: ro }));

  /* the regular: a short bald chap in a yellow hi-vis waistcoat, stood by the fire with a pint, watching the game. Built at 1.5 m tall, feet at 0, facing +Z */
  const man = (() => { const g = new T.Group(), V = (x, y, z) => new T.Vector3(x, y, z), UP = V(0, 1, 0);
    g.position.set(cx+1.3, FLOOR, cz-2.4); g.rotation.y = Math.atan2(cx-g.position.x, cz-g.position.z); scene.add(g);
    const skin = mat({ color: '#d99a7c', roughness: .55 }), pink = mat({ color: '#cf7a66', roughness: .55 }), shirt = mat({ color: '#26344f', roughness: .95 }), jean = mat({ color: '#2c3c5c', roughness: 1 }), boot = mat({ color: '#3a2415', roughness: .7 }), white = mat({ color: '#f4efe6', roughness: .3 }), black = mat({ color: '#15100e', roughness: .4 }), brow = mat({ color: '#6b4a35', roughness: 1 });
    const ball = (r, m, x, y, z, sx, sy, sz, par) => { const q = add(new T.SphereGeometry(r, 24, 18), m, x, y, z, 0, par || g); q.scale.set(sx||1, sy||1, sz||1); return q; };
    const limb = (r1, r2, m, par) => { const q = new T.Group(), c = add(new T.CylinderGeometry(r2, r1, 1, 18), m, 0, .5, 0, 0, q); q.userData.c = c; (par || g).add(q); return q; }, span = (q, a, b) => { const d = b.clone().sub(a), l = d.length(); q.position.copy(a); q.quaternion.setFromUnitVectors(UP, d.normalize()); q.userData.c.scale.y = l; q.userData.c.position.y = l/2; };
    // legs and boots
    for (const s of [-1, 1]) { span(limb(.072, .1, jean), V(s*.115, .06, 0), V(s*.09, .68, 0)); ball(.062, boot, s*.125, .045, .045, .95, .72, 1.75); ball(.075, jean, s*.115, .09, 0, 1, .5, 1.05); }
    // body: a turned shape with the belly pushed out in front
    const prof = [[.56,.02],[.565,.15],[.62,.19],[.7,.225],[.78,.252],[.86,.265],[.94,.258],[1.02,.236],[1.1,.212],[1.17,.185],[1.22,.14],[1.26,.09],[1.29,.066]], rAt = y => { let i = 1; while (i < prof.length-1 && prof[i][0] < y) i++; const [a, b] = prof[i-1], [c, d] = prof[i]; return b+(d-b)*Math.min(1, Math.max(0, (y-a)/(c-a))); };
    const belly = (geo, k) => { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(x, z) || 1, f = Math.max(0, z/r); p.setZ(i, z*.86+k*f*f*Math.exp(-Math.pow((y-.84)/.17, 2))); } geo.computeVertexNormals(); return geo; }, turn = (y0, y1, off, a, l) => new T.LatheGeometry(Array.from({ length: 41 }, (_, i) => { const y = y0+(y1-y0)*i/40; return new T.Vector2(rAt(y)+off, y); }), 56, a, l);
    const body = new T.Group(); g.add(body); add(belly(turn(.56, 1.29, 0, 0, P*2), .215), shirt, 0, 0, 0, 0, body); { const b = add(belly(turn(.635, .672, .006, 0, P*2), .15), black, 0, 0, 0, 0, body); b.material = mat({ color: '#1c120c', roughness: .5 }); add(new T.BoxGeometry(.05, .036, .01), brass, 0, .652, .3, 0, body); }
    // waistcoat: hi-vis yellow with silver tape, hanging open over the belly
    const vestC = canvas(1024, 512, (c, w, h) => { c.fillStyle = '#f7ee12'; c.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 5) { c.fillStyle = y%10 ? '#d9cf0030' : '#ffffff20'; c.fillRect(0, y, w, 2); } const tape = (x, y, a, b) => { c.fillStyle = '#c9c400'; c.fillRect(x-4, y-4, a+8, b+8); c.fillStyle = '#d3d8da'; c.fillRect(x, y, a, b); c.fillStyle = '#ffffff90'; for (let i = 0; i < (a > b ? a : b); i += 9) a > b ? c.fillRect(x+i, y, 3, b) : c.fillRect(x, y+i, a, 3); };
      tape(0, 205, w, 46); tape(0, 345, w, 46); for (const x of [.13, .87, .36, .64]) tape(x*w-21, 0, 42, 205); c.fillStyle = '#b9b200'; c.fillRect(0, 0, 12, h); c.fillRect(w-12, 0, 12, h); c.fillRect(0, h-10, w, 10); });
    const vt = tex(vestC), vest = mat({ map: vt, roughness: .75, side: T.DoubleSide, emissive: '#ffffff', emissiveMap: vt, emissiveIntensity: .22 }); add(belly(turn(.655, 1.245, .013, .3, P*2-.6), .218), vest, 0, 0, 0, 0, body);
    // head: bald, with ears, a big nose and rosy cheeks
    const head = new T.Group(); head.position.set(0, 1.3, .012); g.add(head); add(new T.CylinderGeometry(.062, .072, .1, 20), skin, 0, 0, 0, 0, head); const H = (r, m, x, y, z, sx, sy, sz) => ball(r, m, x, y, z, sx, sy, sz, head), scalp = mat({ color: '#dda083', roughness: .28 }), rosy = mat({ color: '#d58871', roughness: .6 });
    H(.1, scalp, 0, .125, 0, .95, 1.1, 1); H(.082, skin, 0, .07, .018, 1.06, .8, 1); H(.05, skin, 0, .02, .045, 1.25, .62, .9); for (const s of [-1, 1]) { H(.024, pink, s*.097, .115, -.002, .5, 1.15, .85); H(.034, rosy, s*.047, .088, .0605, 1, .8, .72); H(.0185, white, s*.035, .134, .0865); H(.0085, black, s*.033, .132, .0995); H(.0195, skin, s*.035, .1505, .084, 1.1, .4, 1); const b = H(.018, brow, s*.036, .16, .092, 1.35, .3, .5); b.rotation.z = s*.08; }
    H(.021, pink, 0, .106, .104, 1, .95, 1); const mouth = H(.022, mat({ color: '#7c2f2a', roughness: .6 }), 0, .062, .092, 1.25, .28, .5);
    // the pint
    const pint = new T.Group(); g.add(pint); const lathe = (p, m) => add(new T.LatheGeometry(p.map(q => new T.Vector2(q[0], q[1])), 28), m, 0, 0, 0, 0, pint); lathe([[0, 0], [.03, 0], [.031, .012], [.036, .08], [.042, .105], [.041, .15]], new T.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: .26, roughness: .04, side: T.DoubleSide, depthWrite: false })).renderOrder = 2;
    const beer = lathe([[0, .008], [.028, .008], [.033, .08], [.038, .103], [.038, .122], [0, .122]], mat({ color: '#c06a12', roughness: .15, emissive: '#7a3606', emissiveIntensity: .55 })), foam = lathe([[0, .12], [.0385, .12], [.039, .139], [.03, .144], [0, .145]], mat({ color: '#fff6e0', roughness: 1, emissive: '#fff0d0', emissiveIntensity: .18 }));
    // arms: shoulder, elbow, hand
    const arm = s => { const sh = V(s*.192, 1.16, .005), up = limb(.062, .068, shirt), bare = limb(.043, .05, skin), fore = limb(.032, .043, skin), el = ball(.0435, skin, 0, 0, 0), hand = ball(.043, skin, 0, 0, 0, 1, 1.1, .8), th = ball(.016, skin, 0, 0, 0, 1, 1.7, 1); ball(.07, shirt, s*.186, 1.158, .005, 1, .95, 1); const A = .27, B = .245;
      return (h, pole) => { const d = h.clone().sub(sh), l = Math.min(A+B-.004, d.length()); d.normalize(); const a = (A*A-B*B+l*l)/(2*l), q = Math.sqrt(Math.max(0, A*A-a*a)), n = pole.clone().addScaledVector(d, -pole.dot(d)).normalize(), e = sh.clone().addScaledVector(d, a).addScaledVector(n, q); span(up, e.clone().lerp(sh, .36), sh); span(bare, e, sh); span(fore, h, e); el.position.copy(e); hand.position.copy(h); th.position.copy(h).add(V(-s*.012, .02, .036)); }; };
    const right = arm(-1), left = arm(1), restB = V(-.15, 1.0, .4), a = V(0, 1, 0), base = V(0, 0, 0), lip = V(0, 0, 0), q = V(0, 0, 0), sm = x => x*x*(3-2*x); let level = 1, was = 0, yaw = 0, nod = 0;
    // a sip lasts about four seconds, with a breather in between; once the glass is empty it is somehow full again
    const pose = (t, ballAt, dt, still) => { const c = 11.5, u = still ? 0 : (t/1000)%c, n = Math.floor(t/1000/c), up = u < 6.5 ? 0 : u < 7.6 ? sm((u-6.5)/1.1) : u < 9.6 ? 1 : u < 10.7 ? 1-sm((u-9.6)/1.1) : 0, gulp = u > 7.6 && u < 9.6 ? (u-7.6)/2 : u >= 9.6 ? 1 : 0, br = still ? 0 : Math.sin(t/1000*1.5);
      level = 1-((n%5)+gulp)/5*.86; body.scale.set(1+br*.006, 1, 1+br*.012); head.position.y = 1.3+br*.0025;
      // eyes on the white
      const to = ballAt ? V(ballAt[0], 0, ballAt[1]) : V(cx, 0, cz); g.worldToLocal(to); const wy = Math.max(-.7, Math.min(.7, Math.atan2(to.x, to.z))), wn = Math.max(.02, Math.min(.4, Math.atan2(1.42-to.y, Math.hypot(to.x, to.z)))); const k = still ? 1 : 1-Math.exp(-dt*5); yaw += (wy-yaw)*k; nod += (wn-nod)*k; head.rotation.set(nod*(1-up)-up*(.16+.14*gulp), yaw*(1-up*.75), 0, 'YXZ');
      const tl = up*(.62+.62*gulp); a.set(0, Math.cos(tl), -Math.sin(tl)); q.set(0, .066, .112).applyEuler(head.rotation).add(head.position); lip.copy(q).addScaledVector(a, -.146); lip.z += .034*Math.cos(tl); base.copy(restB); base.y += br*.004; base.lerp(lip, up); base.z += Math.sin(up*P)*.05; pint.position.copy(base); pint.quaternion.setFromUnitVectors(UP, a);
      const f = level; beer.scale.set(.88+.12*f, f, .88+.12*f); foam.position.y = .122*(f-1); foam.scale.set(.86+.14*f, 1, .86+.14*f); mouth.scale.y = .28+up*.35;
      const h = base.clone().addScaledVector(a, .062); h.x -= .036; h.z += .004; right(h, V(-.75, -1, -.15)); left(V(.235, .9, .2), V(.9, -.25, -.55)); };
    add(new T.CircleGeometry(.3, 28), new T.MeshBasicMaterial({ color: '#000', transparent: true, opacity: .38, depthWrite: false }), 0, .004, .02, 0, g).rotation.x = -P/2;
    const sph = new T.Sphere(V(g.position.x, FLOOR+.85, g.position.z), .8); pose(0, null, 0, true); return { pose, sph, g }; })();
  const fr = new T.Frustum(), pm = new T.Matrix4(); let manT = 0; ren.shadowMap.autoUpdate = false;

  /* guides on the cloth */
  const MAXV = 900, gp = new Float32Array(MAXV*3), gc = new Float32Array(MAXV*3), gg = new T.BufferGeometry(); gg.setAttribute('position', new T.BufferAttribute(gp, 3)); gg.setAttribute('color', new T.BufferAttribute(gc, 3));
  const guide = add(gg, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: .8, side: T.DoubleSide, depthWrite: false, toneMapped: false })); guide.frustumCulled = false; let nv = 0;
  const quad = (a, b, c, d, col) => { if (nv+6 > MAXV) return; for (const p of [a, b, c, a, c, d]) { gp.set([p[0], .0016, p[1]], nv*3); gc.set(col, nv*3); nv++; } };
  const seg = (a, b, w, col) => { const dx = b[0]-a[0], dy = b[1]-a[1], l = Math.hypot(dx, dy); if (l < 1e-5) return; const nx = -dy/l*w, ny = dx/l*w; quad([a[0]+nx, a[1]+ny], [b[0]+nx, b[1]+ny], [b[0]-nx, b[1]-ny], [a[0]-nx, a[1]-ny], col); };
  const ring = (c, r, w, col, dash) => { for (let i = 0; i < 28; i++) { if (dash && i%2) continue; const a = i/28*2*P, b = (i+1)/28*2*P; seg([c[0]+Math.cos(a)*r, c[1]+Math.sin(a)*r], [c[0]+Math.cos(b)*r, c[1]+Math.sin(b)*r], w, col); } };

  let shadowKey = '', ratio = 2, slow = 0, dirty = true, last = '', stand = null; const eye = new T.Vector3(W/2, 1, L+.9), look = new T.Vector3(W/2, 0, L/2), wantE = new T.Vector3(), wantL = new T.Vector3(), M = new T.Matrix4(), ray = new T.Raycaster(), plane = new T.Plane(new T.Vector3(0, 1, 0), 0), hit = new T.Vector3();
  const api = { snap: true };
  api.resize = () => { const r = cv.getBoundingClientRect(); if (!r.width || !r.height) return; ren.setPixelRatio(Math.min(ratio, devicePixelRatio || 1)); ren.setSize(r.width, r.height, false); cam.aspect = r.width/r.height; cam.fov = cam.aspect < .8 ? 68 : 48; cam.updateProjectionMatrix(); dirty = true; };
  api.pick = e => { const r = cv.getBoundingClientRect(); ray.setFromCamera({ x: (e.clientX-r.left)/r.width*2-1, y: 1-(e.clientY-r.top)/r.height*2 }, cam); return ray.ray.intersectPlane(plane, hit) ? [hit.x, hit.z] : null; };
  api.ballAt = (e, pos) => { const r = cv.getBoundingClientRect(); let best = -1, d = 34; const v = new T.Vector3(); pos.forEach((p, i) => { if (!p) return; v.set(p[0], R1, p[1]).project(cam); if (v.z > 1) return; const q = Math.hypot((v.x+1)/2*r.width+r.left-e.clientX, (1-v.y)/2*r.height+r.top-e.clientY); if (q < d) { d = q; best = i; } }); return best; };
  api.render = (s, dt) => {
    if (s.phase === 'run' && ratio > 1) { slow = Math.max(0, slow+(dt > .028 ? 1 : -1)); if (slow > 45) { slow = 0; ratio = ratio > 1.5 ? 1.5 : 1; if (ratio === 1) ren.shadowMap.type = T.PCFShadowMap; api.resize(); } } // ease off on slower phones
    const dx = Math.cos(s.ang), dy = Math.sin(s.ang), h = s.eye;
    if (s.orb) { const o = s.orb, c = Math.cos(o.el)*o.r; wantE.set(W/2+Math.sin(o.az)*c, Math.min(1.36, Math.sin(o.el)*o.r), L/2+Math.cos(o.az)*c); wantL.set(W/2, 0, L/2); }
    else if (s.placing) { wantE.copy(eye); wantL.copy(look); }   // hold still while the white is being placed
    else if (s.mine && s.phase === 'aim') { const back = .55+.52*h, up = .16+.86*h; wantE.set(s.cue[0]-dx*back, up, s.cue[1]-dy*back); const a = .4-.28*h; wantL.set(s.cue[0]+dx*a, 0, s.cue[1]+dy*a); stand = { x: s.cue[0]-dx*back, y: s.cue[1]-dy*back, up: Math.max(up, .62) }; }
    else if (s.phase === 'run' && stand && s.was) { const c = s.balls[0]; wantE.set(stand.x, stand.up, stand.y); wantL.set(((c ? c[0] : W/2)+W/2)/2, 0, ((c ? c[1] : L/2)+L/2)/2); }
    else { stand = null; wantE.set(W/2+.12, 1.02, L+.72); wantL.set(W/2, 0, L*.56); } // watching from the end of the table
    const f = api.snap || s.still ? 1 : 1-Math.exp(-dt*(s.orb ? 14 : s.phase === 'aim' && s.hold ? 26 : 7)); api.snap = false; eye.lerp(wantE, f); look.lerp(wantL, f);
    // keep the eye inside the room
    eye.x = Math.min(W/2+RX-.2, Math.max(W/2-RX+.2, eye.x)); eye.z = Math.min(L/2+RZ-.2, Math.max(L/2-RZ+.2, eye.z));
    cam.position.copy(eye); cam.lookAt(look); cam.updateMatrixWorld(); pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); fr.setFromProjectionMatrix(pm);
    const near = fr.intersectsSphere(man.sph); if (near && s.now-manT > (s.phase === 'run' || s.orb ? 15 : 45)) { man.pose(s.now, s.balls[0], Math.min(.2, (s.now-manT)/1000), s.still); manT = s.now; } const seen = near && !s.still ? manT : 0;   // he only moves, and only costs battery, while he is in the picture
    const key = [eye.x.toFixed(4), eye.y.toFixed(4), eye.z.toFixed(4), look.x.toFixed(4), look.z.toFixed(4), s.phase, s.ang.toFixed(5), s.power, s.spin, s.cue, s.showCue, s.hand, s.sig, s.guide && s.guide.key, s.drops.length ? s.now : 0, seen].join(); if (key === last && !dirty && s.phase !== 'run') return; last = key; dirty = false;
    const sk = [s.balls, s.showCue && [s.ang, s.cue, s.pull, s.spin], s.drops.length ? s.now : 0].join('|'); if (sk !== shadowKey || s.phase === 'run') { shadowKey = sk; ren.shadowMap.needsUpdate = true; }
    for (let i = 0; i < 16; i++) { const p = s.balls[i], b = ball[i], r = i ? R1 : R0; b.visible = !!p; if (p) b.position.set(p[0], r, p[1]); }
    for (const d of s.drops) { const t = Math.min(1, (s.now-d.t)/260), b = ball[d.i], r = d.i ? R1 : R0; b.visible = true; b.position.set(d.x+(d.p[0]-d.x)*Math.min(1, t*1.4), r-.13*t*t, d.y+(d.p[1]-d.y)*Math.min(1, t*1.4)); }
    for (const i of [0, 15]) { const O = s.orient[i], [a, b, c] = O; M.set(a[0], c[0], b[0], 0, a[2], c[2], b[2], 0, a[1], c[1], b[1], 0, 0, 0, 0, 1); ball[i].quaternion.setFromRotationMatrix(M); }
    cueG.visible = s.showCue; if (s.showCue) { // lift the butt just enough to clear the cushion behind the white
      const bx = dx > 0 ? s.cue[0]/dx : dx < 0 ? (s.cue[0]-W)/dx : 9, by = dy > 0 ? s.cue[1]/dy : dy < 0 ? (s.cue[1]-L)/dy : 9, d = Math.max(.03, Math.min(bx, by)), el = Math.min(.75, Math.max(.075, Math.atan2(RH-R0+.016, d))), g = R0+.006+s.pull*.23, c = Math.cos(el), n = Math.sin(el);
      cueG.position.set(s.cue[0]-dx*g*c-dy*s.spin[0]*R0*.5, R0+s.spin[1]*R0*.5+g*n, s.cue[1]-dy*g*c+dx*s.spin[0]*R0*.5); cueG.lookAt(cueG.position.x-dx*c, cueG.position.y+n, cueG.position.z-dy*c); }
    nv = 0; const wh = [1, 1, 1], G = s.guide; if (G) { seg(G.from, G.ghost, .0016, wh); ring(G.ghost, R0, .0013, wh); if (G.obj) seg(G.obj[0], G.obj[1], .0024, G.ok ? wh : [1, .2, .15]); if (G.after) for (let i = 1; i < G.after.length; i++) seg(G.after[i-1], G.after[i], .0014, [.75, .9, 1]); }
    if (s.hand) { ring(s.cue, .042, .0016, [1, .85, .3], true); if (s.hand === 1) seg([0, E.BAULK], [W, E.BAULK], .003, [1, .85, .3]); }
    gg.setDrawRange(0, nv); gg.attributes.position.needsUpdate = gg.attributes.color.needsUpdate = true;
    ren.render(scene, cam); };
  api.touch = () => { dirty = true; };
  // walking round the table: angle, height angle and distance, all about the middle of the cloth
  api.orbit = () => { const x = eye.x-W/2, z = eye.z-L/2, h = Math.hypot(x, z); return api.keep({ az: Math.atan2(x, z), el: Math.max(.42, Math.atan2(eye.y, h)), r: Math.max(cam.aspect < .8 ? 2.45 : 2.1, Math.hypot(h, eye.y)) }); };
  api.keep = o => { o.el = Math.max(.1, Math.min(.86, o.el)); o.r = Math.max(1.25, Math.min(2.7, o.r)); return o; };
  return api;
};
})();
