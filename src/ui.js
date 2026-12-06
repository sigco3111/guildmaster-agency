/* 길드마스터: 에이전시 - UI (MIT). 게임 규칙은 sim.js, 데이터는 data.js */
(function () {
  'use strict';
  const P = window.PixMerc, W = window.PixWorld, T = window.PixTools, FX = window.PixelFX, S = window.GMSim, D = window.GMData;
  const { JOBS, TRAITS, TREE, TYPES, REGIONS, RANKS, TIERS, FACILITIES, FAC_IDS, ACHIEVEMENTS } = D;
  const $ = (s, r) => (r || document).querySelector(s);
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const SEEN = 'gm-agency-seen-v1', SAVE = 'gm-agency-save-v1', BACKUP = 'gm-agency-backup-v1', PREF = 'gm-agency-pref-v1';
  let battleOff = false, G = null, running = false, speed = 1, soundOn = true, sfxVol = 70, tab = 'quest', pointerDown = false;
  const ui = { selMerc: null };
  { let rd = null; // 팝업 안을 다시 그려도 스크롤 위치를 유지한다
    Object.defineProperty(ui, 'redraw', { get() { return rd; }, set(f) { rd = (b) => { const sh = document.querySelector('#modal .sheet'); const y = sh ? sh.scrollTop : 0; f(b); if (sh) sh.scrollTop = y; }; } }); }
  try { const pr = JSON.parse(localStorage.getItem(PREF) || '{}'); if (pr.speed) speed = pr.speed; if (pr.sound === false) soundOn = false; if (typeof pr.vol === 'number') sfxVol = Math.max(0, Math.min(100, pr.vol)); if (pr.noBattle) battleOff = true; } catch (e) { }
  const savePref = () => { try { localStorage.setItem(PREF, JSON.stringify({ speed, sound: soundOn, vol: sfxVol, noBattle: battleOff })); } catch (e) { } };

  // ---------- 소리 ----------
  let actx = null; const sfxCache = {};
  function sfx(name, vol, muffled) {
    if (!soundOn) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
      const smp = sfxCache[name] || (sfxCache[name] = T.Audio.sfx(name, 7));
      const buf = actx.createBuffer(1, smp.length, T.Audio.SR); buf.getChannelData(0).set(smp);
      const src = actx.createBufferSource(); src.buffer = buf; const g = actx.createGain(); g.gain.value = (vol || .5) * sfxVol / 100; if (muffled) { const lp = actx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; lp.Q.value = .7; src.connect(lp); lp.connect(g); } else src.connect(g); g.connect(actx.destination); src.start();
    } catch (e) { }
  }

  // ---------- 스프라이트 ----------
  const mercObj = (m) => P.create(m.seed, m.job, Object.assign({}, m.ov || {}));
  const mcache = new Map(), spCache = new Map();
  function mobj(m) { const k = m.id + ':' + m.seed + ':' + m.job; let o = mcache.get(k); if (!o) { o = mercObj(m); mcache.set(k, o); } return o; }
  function sprite(mo, key, anim, fr, expr) {
    const k = key + anim + fr + expr; let c = spCache.get(k);
    if (!c) { try { c = P.renderSprite(mo, anim, fr, expr); } catch (e) { c = P.renderSprite(mo, 'idle', 0, 'calm'); } if (spCache.size > 1500) spCache.clear(); spCache.set(k, c); }
    return c;
  }
  function stamp(dst, src, x, y) {
    x = Math.round(x); y = Math.round(y);
    for (let j = 0; j < src.h; j++) { const yy = y + j; if (yy < 0 || yy >= dst.h) continue; for (let i = 0; i < src.w; i++) { const v = src.px[j * src.w + i]; if (v === -1) continue; const xx = x + i; if (xx < 0 || xx >= dst.w) continue; dst.px[yy * dst.w + xx] = v; } }
  }
  function toCanvasEl(c, scale) { const cv = document.createElement('canvas'); cv.width = c.w; cv.height = c.h; cv.getContext('2d').putImageData(new ImageData(P.toRGBA(c), c.w, c.h), 0, 0); return cv; }
  function portraitEl(m, expr) { const o = mobj(m); const c = P.drawPortrait(o, expr || S.expressionOf(m, G)); return toCanvasEl(c); }
  function faceEl(m) { const cv = portraitEl(m); return cv; }

  // ---------- 선명한 출력 (정수 배율 + 고해상도 글자) ----------
  const DPR = () => window.devicePixelRatio || 1;
  function fitK(availCss, w) { const dpr = DPR(); const av = Math.max(64, Math.round(availCss * dpr)), k = Math.floor(av / w); const dev = (k >= 1 && av - k * w < .25 * w) ? k * w : av; return { k: dev / w, dev, css: dev / dpr }; }
  function labelFont() { return (11 * Math.max(1, Math.round(DPR()))) + 'px Galmuri11, Galmuri9, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif'; }
  function drawLabel(ctx, text, x, y, k, color) {
    const dpr = DPR(); ctx.font = labelFont(); ctx.textBaseline = 'middle'; ctx.textAlign = 'center'; ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(3, Math.round(3 * dpr)); ctx.strokeStyle = '#0b0906'; ctx.strokeText(text, Math.round(x * k), Math.round(y * k));
    ctx.fillStyle = color || '#f0c866'; ctx.fillText(text, Math.round(x * k), Math.round(y * k));
  }
  function presentLow(low, lowCv, cv, k) {
    if (lowCv._ctx == null) lowCv._ctx = lowCv.getContext('2d');
    lowCv._ctx.putImageData(new ImageData(P.toRGBA(low), low.w, low.h), 0, 0);
    const c2 = cv._ctx || (cv._ctx = cv.getContext('2d')); c2.imageSmoothingEnabled = false; c2.clearRect(0, 0, cv.width, cv.height); c2.drawImage(lowCv, 0, 0, cv.width, cv.height); return c2;
  }
  const mkLow = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  let stageK = 1;
  function layoutStage() {
    const avail = Math.min(768, document.documentElement.clientWidth); const f = fitK(avail, 384);
    if (f.k !== stageK || !hallCv._laid) {
      stageK = f.k; hallCv._laid = true; hallCv.width = f.dev; hallCv.height = Math.round(f.dev * 224 / 384); fxCv.width = hallCv.width; fxCv.height = hallCv.height;
      $('#stage').style.width = f.css + 'px'; $('#stage').style.margin = '0 auto'; hallCv._ctx = null; fxCv._ctx = null;
    }
  }
  window.addEventListener('resize', () => { hallCv._laid = false; mapK = 0; });
  // ---------- 길드 홀 ----------
  const HW = 384, HH = 224, hallCv = $('#hall'), fxCv = $('#fxc'), hallLow = mkLow(384, 224), fxLow = mkLow(384, 224);
  let base = null, lights = [], emitters = [];
  const DOOR = { x: 176, y: 44 }, BOARD = { x: 96, y: 76 };
  const YARD = [[262, 120], [310, 120], [262, 164], [310, 164]], BEDS = [[22, 150], [64, 150], [22, 192], [64, 192], [106, 150], [106, 192]];
  function buildHall() {
    const lights2 = [];
    const c = new P.Canvas(HW, HH);
    const tile = (kind, v, mask) => W.drawTile(kind, 'cave', v || 0, mask == null ? 255 : mask, 0);
    for (let ty = 0; ty < 14; ty++) for (let tx = 0; tx < 24; tx++) {
      const wall = ty < 4; const t = tile(wall ? 'wall' : 'floor', (tx * 3 + ty * 5) % 4); stamp(c, t, tx * 16, ty * 16);
    }
    // 벽 하단 그림자 줄
    for (let x = 0; x < HW; x++) { c.px[(63) * HW + x] = 0x15110c; c.px[(62) * HW + x] = 0x241d12; }
    // 바닥 구역: 러그(침상), 훈련장 바닥
    const rug = (x, y, w, h, a, b) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const edge = i < 2 || j < 2 || i >= w - 2 || j >= h - 2; c.px[(y + j) * HW + x + i] = edge ? a : ((i + j) % 6 < 1 ? b : (i * j) % 5 === 0 ? 0x2a1c14 : 0x3a2418); } };
    const fl = (G && G.fac) || {}; const nBed = Math.min(BEDS.length, 1 + (fl.dorm || 1)), nYard = Math.min(YARD.length, 1 + Math.ceil((fl.yard || 1) / 2));
    BEDS.slice(0, nBed).forEach(([x, y]) => { rug(x - 10, y + 14, 40, 20, 0x8a6a2a, 0x5a3a20); });
    YARD.slice(0, nYard).forEach(([x, y]) => { for (let j = 0; j < 34; j++) for (let i = 0; i < 40; i++) { const e = i < 1 || j < 1 || i > 38 || j > 32; if (e) c.px[(y + 8 + j) * HW + x - 6 + i] = 0x3a3220; else if ((i + j) % 8 === 0) c.px[(y + 8 + j) * HW + x - 6 + i] = 0x5a4a30; } });
    const prop = (n, x, y, v) => stamp(c, W.drawProp(n, 'cave', v || 0, 0), x, y);
    // 벽 장식
    for (let i = 0; i < 6; i++) prop('torch', 24 + i * 64 + 16, 30, 0);
    prop('door', DOOR.x - 8, 46); prop('door', DOOR.x + 8, 46);
    prop('stairs', 340, 46); prop('barrel', 18, 66); prop('barrel', 34, 66); prop('crate', 352, 66); prop('crate', 368, 66);
    for (let i = 0; i < 4; i++) prop('sign', BOARD.x - 24 + i * 16, BOARD.y - 10, 0);
    prop('chest', 200, 70); prop('well', 220, 68);
    const nCrate = 3 + (fl.store || 1) * 2; for (let j = 0; j < nCrate; j++) prop('crate', 6 + (j % 5) * 16, 100 - Math.floor(j / 5) * 16);
    const px = (x, y, v) => { if (x >= 0 && x < HW && y >= 0 && y < HH) c.px[y * HW + x] = v; }, box = (x, y, w, h, v) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) px(x + i, y + j, v); };
    // 길드 등급: 벽에 걸린 깃발
    const tier = (G && G.tier) || 0; for (let i = 0; i < Math.min(5, tier + 1); i++) { const bx = 76 + i * 20 + (i >= 2 ? 24 : 0) + (i >= 3 ? 12 : 0); if (bx > 150 && bx < 200) continue; box(bx, 14, 9, 20, 0x7a1f1f); box(bx, 14, 9, 2, 0xd8b04a); box(bx + 3, 18, 3, 8, 0xd8b04a); for (let k = 0; k < 4; k++) box(bx + k * 2 + (k > 1 ? 1 : 0), 34 + (k % 2), 2, 3 - (k % 2), 0x7a1f1f); }
    // 대장간: 모루와 화덕
    if (fl.smithy) { box(262, 82, 22, 14, 0x3a2f2a); box(264, 80, 18, 3, 0x5a4a40); box(266, 76, 14, 4, 0x201814); box(268, 84, 14, 10, 0x180e0a); box(270, 86, 10, 6, 0xd8742a); box(272, 87, 6, 3, 0xf0c866); box(292, 90, 14, 4, 0x6a6a74); box(294, 86, 10, 4, 0x8a8a96); box(296, 84, 6, 2, 0x8a8a96); box(297, 94, 4, 5, 0x4a4a54); lights2.push({ x: 275, y: 88, r: 26, i: .8, flicker: .4 }); }
    // 의무실: 침상 위 십자 표시
    if (fl.clinic) BEDS.slice(0, nBed).forEach(([x, y]) => { box(x + 24, y + 18, 3, 9, 0xe8e4dc); box(x + 21, y + 21, 9, 3, 0xe8e4dc); box(x + 25, y + 19, 1, 7, 0xc03a3a); box(x + 22, y + 22, 7, 1, 0xc03a3a); });
    // 주점: 탁자와 의자
    for (let t = 0; t < Math.min(4, fl.tavern || 0); t++) { const tx = 150 + t * 30; box(tx, 196, 18, 9, 0x6a4524); box(tx, 196, 18, 2, 0x8a6030); box(tx + 2, 205, 3, 5, 0x4a2f18); box(tx + 13, 205, 3, 5, 0x4a2f18); box(tx + 6, 192, 6, 3, 0xd8b04a); }
    for (let i = 0; i < c.px.length; i++) { const v = c.px[i]; if (v < 0) continue; const r = Math.min(255, (v >> 16 & 255) * 1.12), g = (v >> 8 & 255) * .98, b = (v & 255) * .7; c.px[i] = (r << 16) | (g << 8) | b; }
    base = c;
    lights = lights2.slice(); emitters = []; if (fl.smithy) { const fe = new T.Light.Emitter('fire', 275, 90, 5); emitters.push(fe); }
    for (let i = 0; i < 6; i++) { lights.push({ x: 24 + i * 64 + 24, y: 40, r: 56, i: 1.0, flicker: .3 }); const e = new T.Light.Emitter('fire', 24 + i * 64 + 24, 42, 11 + i); emitters.push(e); }
  }

  const ghosts = new Map(), wasAway = new Set(); // 출정 장면: 문으로 걸어 나가는 용병
  const hallM = new Map(); window.__gm = { hallM, ghosts }; // merc id -> {x,y,tx,ty,t,anim,fr,ft,mode}
  function homeOf(m, idx) {
    if (m.training) { const k = idx % Math.min(YARD.length, 1 + Math.ceil((G.fac.yard || 1) / 2)); return { x: YARD[k][0] + 4, y: YARD[k][1] - 6, anim: 'attack', mode: 'train' }; }
    if (m.status === 'injured' || m.status === 'resting') { const k = idx % Math.min(BEDS.length, 1 + (G.fac.dorm || 1)); return { x: BEDS[k][0] + 2, y: BEDS[k][1] + 4, anim: 'rest', mode: 'rest' }; }
    return null;
  }
  const doorPuff = () => emitters.push(Object.assign(new T.Light.Emitter('dust', DOOR.x, DOOR.y + 28, Math.floor(Math.random() * 999)), { ttl: 1 }));
  let hallSig = '';
  // 스마트 오브젝트: 장소마다 자리 수와 머무는 시간이 있고, 쉬는 용병은 성격(이름 해시), 거리, 붐비는 정도, 방금 갔던 곳을 점수로 따져 다음 장소를 고른다
  function hallSpots() {
    const sp = [{ id: 'board', x: BOARD.x + 8, y: BOARD.y + 20, cap: 2, d: [3, 6] }, { id: 'chest', x: 198, y: 88, cap: 1, d: [2, 4] }, { id: 'well', x: 220, y: 86, cap: 2, d: [2, 5] }];
    for (let t = 0; t < Math.min(4, G.fac.tavern || 0); t++) sp.push({ id: 'table' + t, x: 150 + t * 30 + 9, y: 214, cap: 1, d: [6, 11] });
    return sp;
  }
  function hallPick(m, h) {
    const spots = hallSpots(); let best = null, bs = -9;
    spots.forEach((o) => {
      const crowd = [...hallM.values()].filter((k) => k !== h && k.spot === o.id).length;
      const taste = (S.hash ? S.hash(m.id + o.id) % 100 : 50) / 100;
      const sc = taste * 1.2 + (o.id === 'board' ? .45 : 0) - Math.hypot(o.x - h.x, o.y - h.y) / 260 - (crowd >= o.cap ? 2.5 : crowd * .3) - (h.spot === o.id ? .9 : 0) + Math.random() * .35;
      if (sc > bs) { bs = sc; best = o; }
    });
    if (best && bs > -.2 && Math.random() < .8) { h.spot = best.id; h.tx = best.x + (Math.random() * 6 - 3); h.ty = best.y; h.wt = best.d[0] + Math.random() * (best.d[1] - best.d[0]) + 1.5; }
    else { h.spot = null; h.tx = 120 + Math.random() * 120; h.ty = 98 + Math.random() * 90; h.wt = 2 + Math.random() * 4; }
  }
  function updateHall(dt) {
    const sig = JSON.stringify(G.fac) + G.tier; if (sig !== hallSig) { hallSig = sig; buildHall(); }
    const alive = new Set();
    G.mercs.forEach((m, idx) => {
      if (m.status === 'away') return; alive.add(m.id);
      let h = hallM.get(m.id);
      if (!h) { const back = wasAway.has(m.id); wasAway.delete(m.id); const ix = back ? DOOR.x + (Math.random() * 8 - 4) : 120 + Math.random() * 120, iy = back ? DOOR.y + 26 : 100 + Math.random() * 90; if (back) doorPuff(); h = { x: ix, y: iy, tx: ix, ty: iy, wt: 0, anim: 'idle', fr: 0, ft: 0, mode: 'idle' }; hallM.set(m.id, h); window.__hall = hallM; }
      const home = homeOf(m, idx);
      h.dead = false;
      if (home) { if (h.mode !== home.mode) { h.mode = home.mode; h.tx = home.x; h.ty = home.y; } h.home = home; }
      else { if (h.mode === 'train' || h.mode === 'rest') { h.mode = 'idle'; h.wt = 0; } h.home = null; }
      const dx = h.tx - h.x, dy = h.ty - h.y, dist = Math.hypot(dx, dy);
      if (dist > 1.5) { const sp = 34 * dt; h.x += dx / dist * Math.min(sp, dist); h.y += dy / dist * Math.min(sp, dist); h.anim = 'walk'; }
      else if (h.home) { h.anim = h.home.anim; }
      else { h.anim = 'idle'; h.wt -= dt; if (h.wt <= 0) hallPick(m, h); }
      h.ft += dt; const fps = h.anim === 'walk' ? 7 : h.anim === 'attack' ? 6 : 3; h.fr = Math.floor(h.ft * fps);
    });
    hallM.forEach((h, id) => { if (!alive.has(id)) { const m = S.mercById(G, id); if (m && m.status === 'away') { h.tx = DOOR.x; h.ty = DOOR.y + 24; h.home = null; h.mode = 'leave'; ghosts.set(id, { m, h }); wasAway.add(id); } hallM.delete(id); } });
    ghosts.forEach((g, id) => {
      const h = g.h, dx = h.tx - h.x, dy = h.ty - h.y, dist = Math.hypot(dx, dy);
      if (dist > 2) { const sp = 40 * dt; h.x += dx / dist * Math.min(sp, dist); h.y += dy / dist * Math.min(sp, dist); h.anim = 'walk'; h.ft += dt; h.fr = Math.floor(h.ft * 8); }
      else { ghosts.delete(id); doorPuff(); }
      if (hallM.has(id)) ghosts.delete(id);
    });
  }
  const floats = new T.Feel.FloatText(), shake = new T.Feel.Shake(3); const fxList = []; let fontReady = false, hallT = 0, flash = 0;
  function renderHall(dt) {
    hallT += dt;
    const c = new P.Canvas(HW, HH); c.px.set(base.px);
    const drawList = [];
    G.mercs.forEach((m) => { const h = hallM.get(m.id) || (ghosts.get(m.id) || {}).h; if (!h) return; drawList.push({ m, h }); });
    drawList.sort((a, b) => a.h.y - b.h.y);
    drawList.forEach(({ m, h }) => {
      const mo = mobj(m); const n = P.animFrames(mo, h.anim) || 1; const expr = S.expressionOf(m, G);
      const sp = sprite(mo, m.id, h.anim, h.fr % n, expr);
      stamp(c, sp, h.x - 16, h.y - 28);
      if (m.status === 'injured') { const b = Math.floor(hallT * 2) % 2; if (b) for (let i = 0; i < 5; i++) c.set(h.x - 2 + i, h.y - 31, 0xe0534a); }
      if (m === ui.sel) { for (let i = -8; i <= 8; i++) { c.set(Math.round(h.x + i), Math.round(h.y + 2), 0xf0c866); } }
    });
    // 모닥불/횃불
    emitters.forEach((e) => { e.update(dt); e.draw(c); });
    const L = lights.concat(drawList.map(({ h }) => ({ x: h.x, y: h.y - 14, r: 20, i: .35 })));
    T.Light.applyLighting(c, L, { ambient: .6, tint: [22, 14, 6], levels: 8, time: hallT });
    if (fontReady) { floats.update(dt); floats.draw(c); }
    const [ox, oy] = shake.update(dt);
    layoutStage();
    const hx = presentLow(c, hallLow, hallCv, stageK);
    drawLabel(hx, '의뢰', BOARD.x + 8, BOARD.y + 18, stageK); drawLabel(hx, '훈련장', YARD[0][0] + 26, YARD[0][1] - 12, stageK, '#e4d2a0'); drawLabel(hx, '숙소', 52, 140, stageK, '#e4d2a0'); drawLabel(hx, '출정구', DOOR.x, 36, stageK, '#e4d2a0');
    if (ox || oy) { hallCv.style.transform = `translate(${ox}px,${oy}px)`; } else hallCv.style.transform = '';
    // pixelfx 오버레이
    if (fxList.length) {
      const fr = FX.createFrame(HW, HH, 0, 0);
      for (let i = fxList.length - 1; i >= 0; i--) {
        const f = fxList[i]; f.fx.update(dt); f.fx.draw(fr, 'back'); f.fx.draw(fr, 'front');
        if (f.fx.t > (f.mod.meta.duration || 1.5) + .2) fxList.splice(i, 1);
      }
      const out = new Uint8ClampedArray(HW * HH * 4); FX.composite(fr, out, null);
      const fl = fxLow.getContext('2d'); fl.putImageData(new ImageData(out, HW, HH), 0, 0);
      const fc = fxCv._ctx || (fxCv._ctx = fxCv.getContext('2d')); fc.imageSmoothingEnabled = false; fc.clearRect(0, 0, fxCv.width, fxCv.height); fc.drawImage(fxLow, 0, 0, fxCv.width, fxCv.height);
    } else if (fxCv._dirty) { (fxCv._ctx || (fxCv._ctx = fxCv.getContext('2d'))).clearRect(0, 0, fxCv.width, fxCv.height); }
    fxCv._dirty = fxList.length > 0;
  }
  function addFx(name, x, y, opt) {
    const mod = FX.FX[name]; if (!mod) return;
    try { fxList.push({ mod, fx: FX.createFx(mod, Object.assign({ x, y }, opt || {})) }); } catch (e) { console.warn('fx', name, e); }
    if (fxList.length > 6) fxList.shift();
  }
  const posOf = (id) => { const h = hallM.get(id); return h ? { x: h.x, y: h.y - 12 } : { x: DOOR.x, y: DOOR.y + 16 }; };

  // ---------- 알림/효과 처리 ----------
  function toast(msg, kind) {
    const box = $('#toasts'); const t = el('div', 'toast ' + (kind || ''), esc(msg)); box.appendChild(t);
    while (box.children.length > 3) box.removeChild(box.firstChild);
    setTimeout(() => { if (t.parentNode) t.parentNode.removeChild(t); }, 4200);
  }
  let logSeen = 0;
  function drainFx() {
    const q = G.fxq.splice(0, G.fxq.length);
    q.forEach((e) => {
      const m = e.id ? S.mercById(G, e.id) : null;
      switch (e.kind) {
        case 'poof': { const p = e.ids && e.ids[0] ? posOf(e.ids[0]) : { x: DOOR.x, y: DOOR.y + 20 }; emitters.push(Object.assign(new T.Light.Emitter('dust', p.x, p.y + 12, Math.floor(Math.random() * 999)), { ttl: 1 })); sfx('select', .35); break; }
        case 'done':
          if (e.result === 'great') { addFx('questComplete', 192, 100); sfx('powerup', .5); }
          else if (e.result === 'fail') { sfx('cancel', .5); shake.trigger(3, .3); }
          else { addFx('coinCollect', DOOR.x, DOOR.y + 66); sfx('coin', .5); }
          if (e.rewards && e.rewards.gold > 0 && fontReady) floats.add('+' + e.rewards.gold + '금', DOOR.x, DOOR.y + 40, { color: 0xf0c866 });
          break;
        case 'levelup': { const p = posOf(e.id); addFx('healAoe', p.x, p.y + 14); if (fontReady) floats.add('레벨 업', p.x, p.y - 10, { crit: true }); sfx('powerup', .4); break; }
        case 'hurt': { const p = posOf(e.id); addFx('hitSpark', p.x, p.y); shake.trigger(4, .35); sfx('hurt', .5); break; }
        case 'ach': addFx('achievement', 192, 70); sfx('powerup', .5); toast('업적: ' + e.text, 'up'); break;
        case 'build': addFx('confetti', 192, 60); sfx('powerup', .4); break;
        case 'gear': { const p = posOf(e.id); addFx('hitSpark', p.x, p.y); sfx('select', .4); break; }
        case 'recruit': addFx('summonRise', DOOR.x, DOOR.y + 60); sfx('coin', .4); break;
        case 'retire': sfx('cancel', .3); break;
        case 'bond': { const p = posOf(e.ids[0]); addFx('healAoe', p.x, p.y + 14); sfx('select', .35); break; }
        case 'event': if (e.ev === 'fail' || e.ev === 'poor') sfx('hurt', .25); else sfx('hit', .25); mapEvent(e); break;
        case 'warn': toast(e.text, 'warn'); sfx('cancel', .3); break;
      }
    });
    // 새 로그 -> 토스트 (경고/실패/업)
    const n = G.log.length; const last = G.log[n - 1];
    if (last && (n !== logSeen || ui.lastLog !== last)) {
      const from = (ui.lastLog && G.log.lastIndexOf(ui.lastLog) >= 0) ? G.log.lastIndexOf(ui.lastLog) + 1 : Math.max(0, n - 2);
      for (let i = from; i < n; i++) { const l = G.log[i]; if (l.kind === 'bad' || l.kind === 'up' || (l.kind === 'good' && /구출|합류|전설/.test(l.msg))) toast(l.msg, l.kind); if (/가로챘다|대항전/.test(l.msg)) sfx(l.kind === 'up' ? 'powerup' : 'cancel', .22, true); }
      ui.lastLog = last; logSeen = n;
    }
    for (let i = emitters.length - 1; i >= 6; i--) { emitters[i].ttl -= 1 / 60; if (emitters[i].ttl <= 0) emitters.splice(i, 1); }
  }
  function mapEvent() { }
  const r1 = (x) => Math.round(x * 10) / 10;
  const FXN = { atk: '공격', mag: '마력', def: '방어', hp: '체력', spd: '속도', luk: '행운', morale: '사기', heal: '치유', gold: '골드', wage: '임금' };
  function fmtFx(fx) {
    return Object.entries(fx).map(([k, v]) => {
      if (k === 'vs' && v && typeof v === 'object') return Object.entries(v).map(([t, x]) => ((TYPES[t] && TYPES[t].name) || t) + ' 의뢰 +' + Math.round(x * 100) + '%').join(' ');
      return (FXN[k] || k) + ' +' + Math.round(v * 100) + '%';
    }).join(' · ');
  }

  // ---------- 저장 ----------
  function save() { try { localStorage.setItem(SAVE, S.serialize(G)); localStorage.setItem(SEEN, String(Date.now())); return true; } catch (e) { toast('저장 실패: 저장소가 가득 찼다', 'bad'); return false; } }
  function loadSave() { try { const s = localStorage.getItem(SAVE); if (!s) return null; return S.load(s); } catch (e) { return null; } }
  function backup() { try { const s = localStorage.getItem(SAVE); if (s) localStorage.setItem(BACKUP, s); } catch (e) { } }
  function newGame() { backup(); G = S.newGame(Math.floor(Math.random() * 1e9)); ui.lastLog = null; hallM.clear(); mcache.clear(); spCache.clear(); save(); }

  // ---------- 메인 루프 ----------
  let last = performance.now(), acc = 0, uiAcc = 0, saveAcc = 0;
  let errCount = 0, wasRunning = false, hiddenAt = 0;
  const guard = (name, fn) => { try { fn(); } catch (e) { errCount++; console.error('[gm]', name, e); if (errCount < 4) toast('오류를 피해 계속한다 (' + name + ')', 'warn'); if (name === 'fx') fxList.length = 0; } };
  function frame(now) {
    requestAnimationFrame(frame); // 먼저 다음 프레임을 예약: 어느 한 부분이 실패해도 루프가 끊기지 않는다
    const dt = Math.min(.1, (now - last) / 1000); last = now;
    if (!G) return;
    if (running) {
      acc += dt * 6 * speed; // 1초 = 6분(게임 내)
      guard('sim', () => { let g = 0; while (acc >= 1 && g++ < 80) { const step = Math.min(acc, 10); S.tick(G, step); acc -= step; } });
      if (acc > 200) acc = 0;
      saveAcc += dt; if (saveAcc > 8) { saveAcc = 0; guard('save', save); }
    }
    guard('map', () => { mapT += dt; mapDt = dt; drawMap(); });
    guard('hall', () => { updateHall(running ? dt : 0); renderHall(running ? dt : 0); });
    guard('fx', drainFx);
    uiAcc += dt; if (uiAcc > 1 && !pointerDown && !ui.modal) { uiAcc = 0; guard('ui', refresh); }
  }

  // ---------- UI ----------
  const TABS = [['quest', '의뢰'], ['merc', '용병'], ['fac', '시설'], ['map', '지도'], ['log', '기록'], ['set', '설정']];
  function buildTabs() {
    ui.lastHtml = null;
    const nav = $('#tabs'); nav.innerHTML = '';
    TABS.forEach(([k, n]) => { const b = el('button', k === tab ? 'on' : '', n + '<span class="n" data-n="' + k + '"></span>'); b.dataset.tab = k; nav.appendChild(b); });
  }
  function refreshTop() {
    $('#r-gold').textContent = Math.floor(G.gold); $('#r-mats').textContent = G.mats + '/' + S.matCap(G);
    $('#r-rep').textContent = G.rep; $('#r-tier').textContent = TIERS[G.tier].name;
    $('#r-day').textContent = S.SEASONS[S.seasonOf(G)] + ' ' + (G.day + 1) + '일'; const mi = Math.floor(G.t % 1440); $('#r-time').textContent = String(Math.floor(mi / 60)).padStart(2, '0') + ':' + String(mi % 60).padStart(2, '0');
    $('#b-pause').textContent = running ? '||' : '>'; $('#b-speed').textContent = 'x' + speed; $('#b-sound').textContent = soundOn ? '소리' : '무음';
    const nb = $('[data-n=quest]'); if (nb) nb.textContent = G.board.length ? ' ' + G.board.length : '';
    const nm = $('[data-n=merc]'); if (nm) nm.textContent = ' ' + G.mercs.length;
  }
  function refresh() { refreshTop(); renderPanel(); }
  const fmtDur = (m) => m >= 60 ? Math.floor(m / 60) + '시간 ' + (Math.round(m % 60) ? Math.round(m % 60) + '분' : '') : Math.round(m) + '분';
  const clsOf = (c) => 'r-' + c;

  function renderPanel() {
    const p = $('#panel'); const y = window.scrollY;
    const f = { quest: panelQuest, merc: panelMerc, fac: panelFac, map: panelMap, log: panelLog, set: panelSet }[tab];
    const keepTa = document.activeElement && document.activeElement.tagName === 'TEXTAREA';
    if (keepTa) return;
    const tmp = document.createElement('div'); f(tmp); const html = tab + '|' + tmp.innerHTML;
    if (html === ui.lastHtml) return;
    p.style.minHeight = p.offsetHeight + 'px'; ui.lastHtml = html; p.innerHTML = ''; while (tmp.firstChild) p.appendChild(tmp.firstChild); window.scrollTo(0, y); p.style.minHeight = '';
    const slot = $('#mapslot'); if (slot) slot.appendChild(mapCanvas());
  }
  function oddsTxt(od) { return od.wins === 0 ? `시뮬 ${od.n}회 중 0회 성공` : `시뮬 추정 성공 ${Math.round(od.win * 100)}%`; }
  function questCard(q) {
    const T_ = TYPES[q.type], R_ = REGIONS[q.region];
    const idle = q.personal ? G.mercs.filter((m) => m.id === q.personal) : S.idleMercs(G); const bp = idle.length >= q.min ? S.bestParty(G, q, idle, S.riskTarget(G)) : null;
    let od = null;
    if (bp) { const key = q.id + '@' + Math.floor(G.t / 360) + ':' + bp.ids.join(','); ui.oddsC = ui.oddsC || {}; od = ui.oddsC[key] || (ui.oddsC[key] = S.odds(G, q, bp.ids)); }
    const hint = bp ? `<span class="${clsOf(od.win >= .7 ? 'good' : od.win >= .4 ? 'mid' : od.win >= .15 ? 'warn' : 'bad')}">${oddsTxt(od)} · ${bp.e ? bp.e.label : ''}</span>` : '<span class="r-warn">쉬는 용병 부족</span>';
    const _u = 0;
    const c = el('div', 'card tap', `<div class="t">${q.personal ? '<span class="badge" style="color:var(--acc2)">개인</span>' : ''}<span class="badge rk">${RANKS[q.rank]}</span><b>${esc(q.title)}</b></div>
      <div class="s">${T_.icon} ${T_.name} · ${R_.name} · ${q.min}~${q.max}명 · ${fmtDur(q.dur)} · 만료 ${Math.max(0, q.expire)}일</div>
      <div class="spread"><span class="s">금 ${q.gold} · 평판 ${q.rep}${q.mats ? ' · 재료 ' + q.mats : ''}</span>${hint}</div>`);
    c.dataset.act = 'quest'; c.dataset.id = q.id; c.dataset.od = od ? od.win : -1; if (od && od.win >= .5) c.classList.add('favor'); return c;
  }
  function panelQuest(p) {
    const mode = G.settings.mode;
    p.appendChild(el('div', 'card', `<div class="spread"><span>위임 방식: <b style="color:var(--acc2)">${{ manual: '직접', semi: '반자동', full: '완전 위임' }[mode]}</b></span><button class="sm" data-act="tab" data-v="set">바꾸기</button></div>
      <div class="s">${mode === 'full' ? '길드가 알아서 의뢰를 고르고 용병과 시설을 돌본다. 보고서만 읽으면 된다.' : mode === 'semi' ? '파견은 직접, 휴식과 훈련은 길드가 맡는다.' : '모든 것을 직접 정한다.'}</div>`));
    if (G.pending && G.pending.length) {
      p.appendChild(el('h2', '', '길드장의 결정 (' + G.pending.length + ')'));
      G.pending.forEach((pd) => {
        const c = el('div', 'card decide', `<div class="t"><span class="badge rk">!</span><b>${esc(pd.title)}</b></div><div class="s" style="color:var(--fg);margin:4px 0">${esc(pd.text)}</div>`);
        const row = el('div', 'row'); row.style.flexWrap = 'wrap';
        pd.choices.forEach((ch, i) => { const b = el('button', 'g', esc(ch.t)); b.dataset.act = 'decide'; b.dataset.pid = pd.pid; b.dataset.i = i; row.appendChild(b); });
        c.appendChild(row);
        const lim = G.settings.mode === 'full' ? 600 : G.settings.mode === 'semi' ? 1440 : 2880, left = Math.max(0, Math.round((pd.t + lim - G.t) / 60));
        c.appendChild(el('div', 's', `정하지 않으면 ${left}시간 뒤 위임 성향(${{ safe: '신중', bold: '모험', kind: '인정' }[G.settings.rules.style || 'safe']})대로 처리된다.`));
        p.appendChild(c);
      });
    }
    p.appendChild(el('h2', '', '진행 중 (' + G.exps.length + ')'));
    if (!G.exps.length) p.appendChild(el('div', 'card s', '출정 중인 파티가 없다.'));
    G.exps.forEach((e) => {
      const pr = Math.min(1, (G.t - e.start) / Math.max(1, e.end - e.start)); const names = S.partyMembers(G, e.ids).map((m) => m.name).join(', ');
      const evs = e.out.events.filter((v) => e.start + v.at <= G.t && v.kind !== 'depart').slice(-1)[0];
      const c = el('div', 'card tap', `<div class="t"><span class="badge rk">${RANKS[e.quest.rank]}</span><b>${esc(e.quest.title)}</b></div><div class="s">${esc(names)}${e.auto ? ' · 자동' : ''}</div>
        <div class="bar"><i style="width:${Math.round(pr * 100)}%"></i></div><div class="s">${ui.inBattle === e.id ? '<b style="color:#e5645a">교전 중</b> · ' : ''}${evs ? esc(evs.text) : '길을 나선다.'}</div>`);
      c.dataset.act = 'watch'; c.dataset.id = e.id; p.appendChild(c);
    });
    p.appendChild(el('h2', '', '의뢰판 (' + G.board.length + '/' + S.boardCap(G) + ')'));
    if (!G.board.length) p.appendChild(el('div', 'card s', '새 의뢰를 기다리는 중이다.'));
    const cards = G.board.map((q) => questCard(q));
    cards.sort((a, b) => (+b.dataset.od || -1) - (+a.dataset.od || -1)).forEach((c) => p.appendChild(c));
  }
  function statusText(m) {
    if (m.status === 'away') return '출정 중'; if (m.status === 'injured') return '부상'; if (m.status === 'resting') return '휴식'; if (m.training) return '훈련'; return '대기';
  }
  function panelMerc(p) {
    p.appendChild(el('h2', '', `용병 ${G.mercs.length}/${S.rosterCap(G)}`));
    G.mercs.forEach((m) => {
      const st = S.stats(m, G); const c = el('div', 'card tap mrow');
      c.appendChild(faceEl(m));
      const b = el('div', 'g', `<div class="t"><b>${esc(m.name)}</b><span class="badge">${JOBS[m.job].name}</span><span class="badge">Lv${m.level}</span><span class="s">${statusText(m)}</span></div>
        <div class="bar hp ${m.hp < st.hp * .4 ? 'low' : ''}"><i style="width:${Math.round(Math.min(1, m.hp / st.hp) * 100)}%"></i></div>
        <div class="s">${m.traits.map((t) => `<span class="tag">${TRAITS[t].name}</span>`).join('')}${m.sp ? '<span class="tag" style="color:var(--acc2)">스킬 ' + m.sp + '</span>' : ''}</div>`);
      c.appendChild(b); c.dataset.act = 'merc'; c.dataset.id = m.id; p.appendChild(c);
    });
    p.appendChild(el('h2', '', '후보 (' + G.cands.length + ')'));
    if (!G.cands.length) p.appendChild(el('div', 'card s', '후보가 없다. 다음 날 새로 온다.'));
    G.cands.forEach((c0) => {
      const m = c0.m, cost = c0.cost; const c = el('div', 'card mrow');
      c.appendChild(faceEl(m));
      c.appendChild(el('div', 'g', `<div class="t"><b>${esc(m.name)}</b><span class="badge">${JOBS[m.job].name}</span><span class="badge">Lv${m.level}</span></div>
        <div class="s">${JOBS[m.job].blurb}${m.inherit ? ' · 선배의 특성을 이었다' : ''}</div><div class="s">${m.traits.map((t) => `<span class="tag">${TRAITS[t].name}</span>`).join('')}</div>`));
      const b = el('button', 'sm pri', cost ? cost + '금<br>고용' : '무료<br>고용'); b.dataset.act = 'hire'; b.dataset.id = m.id;
      if (G.mercs.length >= S.rosterCap(G) || G.gold < cost) b.disabled = true; c.appendChild(b); p.appendChild(c);
    });
  }
  function panelFac(p) {
    p.appendChild(el('h2', '', '시설'));
    FAC_IDS.forEach((f) => {
      const F = FACILITIES[f], lv = G.fac[f], max = lv >= F.max, cost = S.facCost(G, f);
      const c = el('div', 'card', `<div class="spread"><div><b>${F.name}</b> <span class="badge">Lv${lv}/${F.max}</span><div class="s">${F.desc}</div></div></div>`);
      const b = el('button', 'sm pri', max ? '최대' : `올리기 ${cost.gold}금${cost.mats ? ' + 재료 ' + cost.mats : ''}`); b.dataset.act = 'fac'; b.dataset.id = f;
      if (max || G.gold < cost.gold || G.mats < cost.mats) b.disabled = true; b.style.marginTop = '6px'; c.appendChild(b); p.appendChild(c);
    });
    p.appendChild(el('div', 'card s', '완전 위임이면 길드가 필요한 시설을 알아서 올린다 (하루 예산 안에서).'));
    const own = G.treas || {}, nOwn = S.TREASURES.filter((t) => own[t.id] != null).length;
    p.appendChild(el('h2', '', `공방과 보물 도감 (${nOwn}/${S.TREASURES.length})`));
    p.appendChild(el('div', 's', '공방에서 만든 보물과 의뢰에서 드물게 발견한 보물은 길드 전체에 영구 효과를 준다.'));
    S.TREASURES.forEach((t) => {
      const has = own[t.id] != null;
      const c = el('div', 'card' + (has ? '' : ' dim'), has ? `<div class="spread"><div><b>${esc(t.name)}</b> <span class="badge">${t.how === 'craft' ? '제작' : '발견'}</span><div class="s" style="color:var(--acc2)">${esc(t.desc)}</div></div><span class="s">${own[t.id] + 1}일차</span></div>`
        : t.how === 'craft' ? `<div class="spread"><div><b>${esc(t.name)}</b> <span class="badge">제작</span><div class="s">${esc(t.desc)}</div></div></div>` : `<div class="s"><b>???</b> <span class="badge">발견</span> 높은 등급 의뢰를 끝내면 아주 드물게 발견한다.</div>`);
      if (!has && t.how === 'craft') { const b = el('button', 'sm pri', `만들기 ${t.gold}금 + 재료 ${t.mats}`); b.dataset.act = 'craft'; b.dataset.id = t.id; if (G.gold < t.gold || G.mats < t.mats) b.disabled = true; b.style.marginTop = '6px'; c.appendChild(b); }
      p.appendChild(c);
    });
  }
  function panelLog(p) {
    { const rk = S.guildRank(G), rows = [{ n: '우리 길드', r: G.rep, me: 1 }].concat((G.rivals || []).map((r) => ({ n: r.name, r: r.rep }))).sort((a, b) => b.r - a.r);
      const c = el('div', 'card'); c.innerHTML = `<div class="spread"><b>길드 순위: ${rk}위</b><span class="s">${S.SEASONS[S.seasonOf(G)]} · 계절 의뢰 보수 +40%</span></div>` + rows.map((x, i) => (i < 5 || x.me || Math.abs(i - rk + 1) <= 1) ? `<div class="s" style="color:${x.me ? 'var(--acc2)' : 'var(--dim)'}">${i + 1}. ${esc(x.n)} · 평판 ${Math.floor(x.r)}</div>` : '').join('') + `<div class="s">경쟁 길드 ${rows.length - 1}곳 중 상위와 내 주변만 표시</div><button class="g" data-act="rivals" style="margin-top:6px">길드 대시보드 열기</button>` + '<div class="s" style="margin-top:4px">1위일 때 의뢰 보수 +5%. 평판이 비슷한 경쟁 길드는 게시판의 의뢰를 가로채 간다.</div>';
      if (G.exam) c.appendChild(el('div', 's', `<b style="color:var(--acc2)">승급 시험 중</b>: 의뢰판의 [승급 시험] 의뢰를 성공하면 ${D.TIERS[G.exam.to].name} 등급이 된다.`));
      const rg = el('div', 's'); rg.style.marginTop = '4px'; rg.innerHTML = '지역 신뢰: ' + Object.keys(REGIONS).filter((k) => REGIONS[k].tier <= G.tier).map((k) => `${REGIONS[k].name} Lv${S.regLevel(G, k)}`).join(' · ') + ' (레벨당 보수 +4%)'; c.appendChild(rg); p.appendChild(c);
      if (G.sg) { const sgc = el('div', 'card'); sgc.innerHTML = `<div class="spread"><b>${S.SEASONS[G.sg.se % 4]} 계절 목표</b><span class="s">모두 채우면 보물</span></div>` + G.sg.goals.map((x) => { const d = S.SGOALS.find((y) => y.k === x.k); const cur = Math.max(0, Math.min(x.n, Math.floor(d.cur(G) - x.base))); return `<div class="s" style="color:${x.done ? 'var(--acc2)' : 'var(--fg)'}">${x.done ? '■' : '□'} ${esc(d.name(x.n))} <i>${cur}/${x.n}</i></div>`; }).join(''); p.appendChild(sgc); } }
    p.appendChild(el('h2', '', '길드 일지'));
    G.log.slice(-60).reverse().forEach((l) => { const d = Math.floor(l.t / 1440) + 1, mi = Math.floor(l.t % 1440); p.appendChild(el('div', 'logl ' + l.kind, `<i>${d}일 ${String(Math.floor(mi / 60)).padStart(2, '0')}:${String(mi % 60).padStart(2, '0')}</i>${esc(l.msg)}`)); });
    p.appendChild(el('h2', '', `업적 ${Object.keys(G.ach).length}/${ACHIEVEMENTS.length}`));
    ACHIEVEMENTS.forEach((a) => { const got = a[0] in G.ach; p.appendChild(el('div', 'logl' + (got ? ' up' : ''), `${got ? '■' : '□'} ${a[1]} <span class="s">${a[2]}</span>`)); });
    p.appendChild(el('h2', '', '도감'));
    p.appendChild(el('div', 'card s', '직업 ' + Object.keys(G.codex.jobs).length + '/13 · 지역 ' + Object.keys(G.codex.regions).length + '/5<br>' + D.JOB_IDS.map((j) => `<span class="tag" style="${G.codex.jobs[j] != null ? 'color:var(--acc2)' : ''}">${G.codex.jobs[j] != null ? JOBS[j].name : '???'}</span>`).join('')));
    p.appendChild(el('h2', '', '전설의 전당 (' + G.hall.length + ')'));
    if (!G.hall.length) p.appendChild(el('div', 'card s', '아직 은퇴한 용병이 없다.'));
    G.hall.slice().reverse().forEach((h) => p.appendChild(el('div', 'card', `<b>${esc(h.name)}</b> <span class="badge">${JOBS[h.job].name}</span> <span class="badge">Lv${h.level}</span><div class="s">${h.day + 1}일차에 ${esc(h.why)} · 의뢰 ${h.quests}회 · ${h.traits.map((t) => TRAITS[t].name).join(', ')}</div>${h.memo ? '<div class="s" style="margin-top:3px">"' + esc(h.memo) + '"' + (h.gift ? ' · 작별 선물 금 +' + h.gift + ', 평판 +' + h.repGift : '') + '</div>' : ''}`)));
  }
  function panelSet(p) {
    const st = G.settings;
    p.appendChild(el('h2', '', '위임'));
    const seg = el('div', 'seg'); [['manual', '직접'], ['semi', '반자동'], ['full', '완전 위임']].forEach(([k, n]) => { const b = el('button', st.mode === k ? 'on' : '', n); b.dataset.act = 'mode'; b.dataset.v = k; seg.appendChild(b); });
    p.appendChild(seg);
    { const w = el('div'); w.innerHTML = `<label class="set">효과음 크기: <b id="vol-v" style="color:var(--acc2)">${sfxVol}%</b></label><input type="range" id="vol-r" min="0" max="100" step="5" value="${sfxVol}">`; p.appendChild(w); }
    const slider = (key, label, min, max, step, fmt) => { const w = el('div'); w.innerHTML = `<label class="set">${label}: <b id="sv-${key}" style="color:var(--acc2)">${fmt(st[key])}</b></label><input type="range" data-set="${key}" min="${min}" max="${max}" step="${step}" value="${st[key]}">`; p.appendChild(w); };
    slider('risk', '위험 감수 (높을수록 어려운 의뢰도 보낸다)', 0, 100, 5, (v) => v + '%');
    slider('budget', '하루 투자 예산', 0, 1500, 20, (v) => v + '금');
    slider('restPct', '이 체력 아래면 쉰다', 20, 90, 5, (v) => v + '%');
    slider('reserve', '남겨둘 금', 0, 800, 10, (v) => v + '금');
    const ru = st.rules;
    p.appendChild(el('h2', '', '위임 규칙'));
    p.appendChild(el('div', 's', '완전 위임일 때 길드장이 따르는 기준. 자리를 비운 사이에도 이대로 움직인다.'));
    p.appendChild(el('div', 's', '결정 성향: 사건이 터졌을 때 길드장이 대신 고르는 방식'));
    const sseg = el('div', 'seg'); [['safe', '신중'], ['bold', '모험'], ['kind', '인정']].forEach(([k, n]) => { const b = el('button', (ru.style || 'safe') === k ? 'on' : '', n); b.dataset.act = 'rstyle'; b.dataset.v = k; sseg.appendChild(b); });
    p.appendChild(sseg);
    const fseg = el('div', 'seg'); fseg.style.marginTop = '6px'; [['bal', '균형'], ['gold', '금 우선'], ['rep', '평판 우선'], ['mats', '재료 우선']].forEach(([k, n]) => { const b = el('button', ru.focus === k ? 'on' : '', n); b.dataset.act = 'focus'; b.dataset.v = k; fseg.appendChild(b); });
    p.appendChild(fseg);
    const rslider = (key, label, min, max, step, fmt) => { const w = el('div'); w.innerHTML = `<label class="set">${label}: <b id="rv-${key}" style="color:var(--acc2)">${fmt(ru[key])}</b></label><input type="range" data-rule="${key}" min="${min}" max="${max}" step="${step}" value="${ru[key]}">`; p.appendChild(w); };
    rslider('maxRank', '보내는 의뢰 최고 등급', 0, 5, 1, (v) => RANKS[v] + '등급까지');
    rslider('minGold', '이 보수 미만 의뢰는 거른다', 0, 400, 10, (v) => v + '금');
    const tg = el('div', 'row'); tg.style.flexWrap = 'wrap'; tg.style.marginTop = '6px';
    [['hire', '용병 영입'], ['fac', '시설 증축'], ['gear', '장비 강화'], ['skill', '스킬 학습']].forEach(([k, n]) => { const b = el('button', 'g' + (ru[k] ? ' pri' : ''), n + (ru[k] ? ' 맡김' : ' 직접')); b.dataset.act = 'rtog'; b.dataset.v = k; tg.appendChild(b); });
    p.appendChild(tg);
    [['craft', '공방 제작'], ['cc', '전직']].forEach(([k, n]) => { const b = el('button', 'g' + (ru[k] ? ' pri' : ''), n + (ru[k] ? ' 맡김' : ' 직접')); b.dataset.act = 'rtog'; b.dataset.v = k; tg.appendChild(b); });
    const stay = G.mercs.filter((m) => m.stance === 'stay');
    p.appendChild(el('div', 's', stay.length ? '대기 지정(자동 출정 제외): ' + stay.map((m) => esc(m.name)).join(', ') : '용병 상세에서 특정 용병을 자동 출정에서 뺄 수 있다.'));
    p.appendChild(el('h2', '', '게임'));
    const r = el('div', 'row'); [['b-save', '지금 저장', 'save'], ['b-exp', '백업 내보내기', 'export'], ['b-imp', '불러오기', 'import']].forEach(([id, n, a]) => { const b = el('button', 'g', n); b.dataset.act = a; r.appendChild(b); }); p.appendChild(r);
    const r2 = el('div', 'row'); r2.style.marginTop = '6px';
    const bn = el('button', 'g', '새 게임 (자동 백업)'); bn.dataset.act = 'newgame'; r2.appendChild(bn);
    const br = el('button', 'g', '백업 복원'); br.dataset.act = 'restore'; r2.appendChild(br); p.appendChild(r2);
    p.appendChild(el('h2', '', '정보'));
    const cb = el('button', 'g', '크레딧'); cb.dataset.act = 'credits'; cb.style.width = '100%'; p.appendChild(cb);
    p.appendChild(el('div', 'card s', '화면을 열어둔 동안 시간이 흐른다. 완전 위임이면 자리를 비운 사이(최대 20분)도 따라잡아 돌아오면 요약을 보여준다. 자동 저장은 8초마다.<br>통계: 성공 ' + G.stats.wins + ' · 실패 ' + G.stats.fails + ' · 중상 ' + G.stats.injuries + ' · 은퇴 ' + G.stats.retired));
  }

  // ---------- 모달 ----------
  function openModal(title, build) {
    const m = $('#modal'); m.innerHTML = ''; const sh = el('div', 'sheet'); const hd = el('div', 'hd', `<b>${esc(title)}</b>`); const x = el('button', 'sm', '닫기'); x.dataset.act = 'close'; hd.appendChild(x); sh.appendChild(hd);
    const body = el('div'); sh.appendChild(body); m.appendChild(sh); m.hidden = false; ui.modal = true; lockScroll(true); sh.scrollTop = 0; build(body); return body;
  }
  let lockY = 0;
  function lockScroll(on) {
    const b = document.body, h = document.documentElement;
    if (on) { if (b.classList.contains('lock')) return; lockY = window.scrollY || h.scrollTop || 0; b.style.top = -lockY + 'px'; b.classList.add('lock'); h.classList.add('lock'); }
    else { if (!b.classList.contains('lock')) return; b.classList.remove('lock'); h.classList.remove('lock'); b.style.top = ''; window.scrollTo(0, lockY); }
  }
  // 배경(어두운 부분)을 끌어도 뒤 페이지가 움직이지 않게, 시트 안에서만 스크롤
  (function () { const m = $('#modal'); let sy = 0;
    m.addEventListener('touchstart', (e) => { sy = e.touches[0].clientY; }, { passive: true });
    m.addEventListener('touchmove', (e) => { const sh = e.target.closest && e.target.closest('.sheet'); if (!sh) { e.preventDefault(); return; }
      const dy = e.touches[0].clientY - sy, top = sh.scrollTop <= 0, bot = sh.scrollTop + sh.clientHeight >= sh.scrollHeight - 1;
      if ((top && dy > 0) || (bot && dy < 0)) e.preventDefault(); }, { passive: false });
  })();
  function closeModal() { lockScroll(false); $('#modal').hidden = true; ui.modal = false; ui.party = null; ui.sel = null; refresh(); }

  // 길드 대시보드: 순위표와 길드별 상세, 우리 길드와의 비교
  const SPARK = '▁▂▃▄▅▆▇█';
  const spark = (arr, lo, hi) => arr.map((v) => SPARK[Math.max(0, Math.min(7, Math.round((v - lo) / Math.max(1, hi - lo) * 7)))]).join('');
  function myGuild() {
    const ms = G.mercs, lv = ms.length ? ms.reduce((a, m) => a + m.level, 0) / ms.length : 1, w = G.stats.wins, f = G.stats.fails;
    const ty = Object.keys(G.codex.types || {}).sort((a, b) => G.codex.types[b] - G.codex.types[a])[0] || '';
    const hr = Object.keys(G.regRep || {}).sort((a, b) => G.regRep[b] - G.regRep[a])[0] || '';
    return { name: '우리 길드', me: 1, rep: G.rep, mem: ms.length, lv, win: w + f ? w / (w + f) : 0, gold: G.gold, wins: w, fails: f, spec: ty, home: hr, hist: (G.repHist || [G.rep]).slice() };
  }
  function rivalsModal() {
    const all = [myGuild()].concat((G.rivals || []).map((r) => Object.assign({ me: 0 }, r))).sort((a, b) => b.rep - a.rep);
    const myIdx = all.findIndex((x) => x.me);
    if (ui.rsel == null || !all.some((x) => x.name === ui.rsel)) ui.rsel = (all[myIdx - 1] || all[myIdx + 1]).name;
    ui.redraw = (body) => {
      const me = all.find((x) => x.me), him = all.find((x) => x.name === ui.rsel) || all[0]; body.innerHTML = '';
      const top = all[0].rep || 1;
      body.appendChild(el('div', 'card', `<div class="spread"><b>길드 순위 ${myIdx + 1}위 / ${all.length}곳</b><span class="s">평판 ${Math.floor(me.rep)}</span></div><div class="s">경쟁 길드는 용병 개별이 아니라 요약 수치(인원, 평균 레벨, 승률, 금)로만 계산한다. 이름을 눌러 비교 대상을 바꾼다.</div>`));
      const fmt = (v, k) => k === 'win' ? Math.round(v * 100) + '%' : k === 'lv' ? v.toFixed(1) : String(Math.round(v));
      const cmp = el('div', 'card'); cmp.innerHTML = `<div class="spread"><b style="color:var(--acc2)">우리</b><b>${esc(him.name)}</b></div>`;
      [['평판', 'rep'], ['인원', 'mem'], ['평균 레벨', 'lv'], ['승률', 'win'], ['보유 금', 'gold']].forEach(([lb, k]) => {
        const mx = Math.max(me[k], him[k], k === 'win' ? 1 : .0001), a = me[k] / mx * 100, b = him[k] / mx * 100;
        cmp.innerHTML += `<div class="s" style="margin-top:6px">${lb} <span style="float:right">${fmt(me[k], k)} : ${fmt(him[k], k)}</span></div><div style="height:6px;background:#2a2118"><div style="height:6px;width:${a}%;background:var(--acc2)"></div></div><div style="height:6px;margin-top:2px;background:#2a2118"><div style="height:6px;width:${b}%;background:#6a7a9a"></div></div>`;
      });
      const lo = Math.min(...me.hist, ...him.hist), hi = Math.max(...me.hist, ...him.hist);
      cmp.innerHTML += `<div class="s" style="margin-top:8px">최근 평판 흐름 (${me.hist.length}일)</div><div style="font-size:15px;letter-spacing:1px;color:var(--acc2)">${spark(me.hist, lo, hi)}</div><div style="font-size:15px;letter-spacing:1px;color:#8a9ab8">${spark(him.hist, lo, hi)}</div>`;
      const sp = (x) => (x.spec && TYPES[x.spec] ? TYPES[x.spec].name : '-'), hm = (x) => (x.home && REGIONS[x.home] ? REGIONS[x.home].name : '-');
      cmp.innerHTML += `<div class="s" style="margin-top:8px">주력 의뢰: 우리 ${sp(me)} / ${esc(him.name)} ${sp(him)}</div><div class="s">거점 지역: 우리 ${hm(me)} / ${esc(him.name)} ${hm(him)}</div><div class="s">처리한 의뢰: 우리 ${me.wins}성공 ${me.fails}실패 / ${esc(him.name)} ${him.wins}성공 ${him.fails}실패</div>`;
      if (!him.me) cmp.innerHTML += `<div class="s">우리에게서 가로챈 의뢰: ${him.seen || 0}건</div>`;
      body.appendChild(cmp);
      { const cl = (G.contests || []).slice().reverse(); const cc = el('div', 'card s'); cc.innerHTML = '<b>길드 대항전 기록</b> (12일마다)<br>' + (cl.length ? cl.map((c) => `${c.day}일차 · ${esc(c.foe)} · ${c.won ? '승' : '패'}`).join('<br>') : '아직 열리지 않았다. 6일째부터 12일마다 열린다.'); body.appendChild(cc); }
      body.appendChild(el('h2', '', '순위표'));
      all.forEach((x, i) => {
        const tr = x.hist.length > 7 ? x.rep - x.hist[x.hist.length - 8] : 0, d = tr > 0 ? '+' + Math.round(tr) : String(Math.round(tr));
        const r = el('div', 'card' + (x.name === ui.rsel ? ' favor' : '')); r.style.padding = '8px 10px'; r.dataset.act = 'rsel'; r.dataset.id = x.name; r.style.cursor = 'pointer'; r.setAttribute('role', 'button'); r.tabIndex = 0; r.setAttribute('aria-pressed', x.name === ui.rsel ? 'true' : 'false'); r.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); r.click(); } });
        r.innerHTML = `<div class="spread"><b style="color:${x.me ? 'var(--acc2)' : 'inherit'}">${i + 1}. ${esc(x.name)}</b><span class="s">평판 ${Math.floor(x.rep)} · 주간 ${d}</span></div><div style="height:4px;margin-top:5px;background:#2a2118"><div style="height:4px;width:${x.rep / top * 100}%;background:${x.me ? 'var(--acc2)' : '#6a7a9a'}"></div></div><div class="s">인원 ${x.mem} · Lv ${x.lv.toFixed(1)} · 승률 ${Math.round(x.win * 100)}%</div>`;
        body.appendChild(r);
      });
    };
    openModal('길드 대시보드', ui.redraw);
  }
  function questModal(qid) {
    const q = G.board.find((x) => x.id === qid); if (!q) return;
    ui.party = ui.party && ui.partyQ === qid ? ui.party : []; ui.partyQ = qid;
    if (q.personal && !ui.party.includes(q.personal)) ui.party = [q.personal];
    const draw = (body) => {
      body.innerHTML = ''; const T_ = TYPES[q.type];
      body.appendChild(el('div', 'card', `<div class="t">${q.personal ? '<span class="badge" style="color:var(--acc2)">개인</span>' : ''}<span class="badge rk">${RANKS[q.rank]}</span><b>${esc(q.title)}</b></div><div class="s">${T_.icon} ${T_.name} · ${REGIONS[q.region].name} · 상대: ${esc(q.enemy)}${q.client ? ' · 의뢰인: ' + esc(q.client) : ''}</div>
        <div class="s">${T_.desc}</div><div class="s">보수 금 ${q.gold} · 평판 ${q.rep}${q.mats ? ' · 재료 ' + q.mats : ''} · ${fmtDur(q.dur)} · ${q.min}~${q.max}명</div>`));
      if (q.personal) body.appendChild(el('div', 'card s', '개인 의뢰: 본인만 혼자 출정할 수 있다. 성공하면 전용 특성을 얻는다.'));
      const est = ui.party.length ? S.estimate(G, q, ui.party) : null;
      let pod = null; if (est && ui.party.length >= q.min && ui.party.length <= q.max) { const k = q.id + '@' + ui.party.slice().sort().join(',') + ':' + Math.floor(G.t / 360); ui.oddsC = ui.oddsC || {}; pod = ui.oddsC[k] || (ui.oddsC[k] = S.odds(G, q, ui.party)); }
      body.appendChild(el('div', 'card', est ? `예상 위험 <b class="${clsOf(est.cls)}">${est.label}</b> <span class="s">(${est.ratio.toFixed(2)})</span>${pod ? `<div class="s">${oddsTxt(pod)} <span style="opacity:.7">· 같은 파티를 ${pod.n}번 돌려 본 값, 실제 결과는 다를 수 있다</span></div>` : ''}` : '<span class="s">용병을 골라라.</span>'));
      const idle = G.mercs.filter((m) => m.status === 'idle' || m.status === 'resting');
      idle.forEach((m) => {
        const on = ui.party.includes(m.id); const r = el('div', 'party-pick' + (on ? ' on' : '')); r.appendChild(faceEl(m)); r.firstChild.style.width = '32px'; r.firstChild.style.height = '32px';
        r.appendChild(el('div', 'g', `<b>${esc(m.name)}</b> <span class="s">${JOBS[m.job].name} Lv${m.level}${m.status === 'resting' ? ' · 쉬는 중' : ''} · 체력 ${Math.round(m.hp)}</span>`));
        if (q.personal && m.id !== q.personal) { r.style.opacity = '.35'; r.style.pointerEvents = 'none'; } else { r.dataset.act = 'pick'; r.dataset.id = m.id; } body.appendChild(r);
      });
      if (!idle.length) body.appendChild(el('div', 'card s', '쉬는 용병이 없다.'));
      const row = el('div', 'row'); row.style.marginTop = '8px';
      const b1 = el('button', 'g', '추천 편성'); b1.dataset.act = 'auto';
      const b2 = el('button', 'g pri', '출정'); b2.dataset.act = 'go'; const err = S.canDispatch(G, q, ui.party); if (err) b2.disabled = true;
      row.appendChild(b1); row.appendChild(b2); body.appendChild(row);
      if (err && ui.party.length) body.appendChild(el('div', 's r-warn', err));
    };
    ui.redraw = draw; openModal('의뢰', draw);
  }
  function mercModal(id) {
    const m = S.mercById(G, id); if (!m) return; ui.sel = m;
    ui.redraw = (body) => {
      const m2 = S.mercById(G, id); if (!m2) { closeModal(); return; }
      body.innerHTML = ''; const st = S.stats(m2, G); const r = el('div', 'mrow'); const pc = faceEl(m2); pc.style.width = '72px'; pc.style.height = '72px'; r.appendChild(pc);
      r.appendChild(el('div', 'g', `<div class="t"><b style="font-size:16px">${esc(m2.name)}</b></div><div class="s">${JOBS[m2.job].name} · Lv${m2.level} (${Math.floor(m2.xp)}/${S.xpNeed(m2.level)}) · ${statusText(m2)}</div><div class="s">의뢰 ${m2.quests}회 · 충성 ${Math.round(m2.loyalty)} · 장비 ${m2.gear}</div>`));
      body.appendChild(r);
      body.appendChild(el('div', 'card', `체력 ${Math.round(m2.hp)}/${Math.round(st.hp)} · 공격 ${r1(st.atk)} · 마력 ${r1(st.mag)} · 방어 ${r1(st.def)} · 속도 ${r1(st.spd)} · 행운 ${r1(st.luk)}<div class="s">${m2.traits.map((t) => `<span class="tag">${TRAITS[t].name}</span> ${TRAITS[t].desc}`).join('<br>')}</div>`));
      body.appendChild(el('h2', '', '스킬 (남은 점수 ' + m2.sp + ')'));
      TREE[m2.job].forEach((n, i) => {
        const have = m2.skills.includes(i), req = D.NODE_REQ[i]; const row = el('div', 'skill' + (have ? ' have' : ''));
        row.appendChild(el('div', 'g', `${have ? '■' : '□'} <b>${n.name}</b> <span class="s">${fmtFx(n.fx)}${req != null ? ' · 선행 ' + TREE[m2.job][req].name : ''}</span>`));
        if (!have) { const b = el('button', 'sm', D.NODE_COST[i] + '점'); b.dataset.act = 'skill'; b.dataset.id = i; if (m2.sp < D.NODE_COST[i] || (req != null && !m2.skills.includes(req))) b.disabled = true; row.appendChild(b); }
        body.appendChild(row);
      });
      if (m2.tale) body.appendChild(el('div', 'card s', `<b style="color:var(--acc2)">사연: ${esc(m2.tale.name)}</b> · ${m2.tale.done ? '끝맺음' : m2.tale.step + '장'}`));
      const co = S.classOptions(G, m2);
      if (co.length) {
        body.appendChild(el('h2', '', '전직'));
        const rw = el('div', 'row'); rw.style.flexWrap = 'wrap';
        co.forEach((o) => { const b = el('button', 'g', `${JOBS[o.job].name} · Lv${o.lv}+ · ${o.gold}금 재료${o.mats}`); b.dataset.act = 'cclass'; b.dataset.job = o.job; if (!o.ok || G.gold < o.gold || G.mats < o.mats || m2.status === 'away') b.disabled = true; rw.appendChild(b); });
        body.appendChild(rw); body.appendChild(el('div', 's', '전직하면 배운 스킬 점수는 돌려받고 처음부터 다시 배운다. 완전 위임이면 조건이 되는 즉시 알아서 한다.'));
      }
      const gc = S.gearCost(m2); const row = el('div', 'row'); row.style.marginTop = '10px';
      const bg = el('button', 'g', `장비 강화 ${gc.gold}금${gc.mats ? '+재료' + gc.mats : ''}`); bg.dataset.act = 'gear';
      const smax = G.fac.smithy >= FACILITIES.smithy.max;
      const gearWhy = !G.fac.smithy ? '대장간이 없어 강화할 수 없다 (시설 탭에서 건설)' : m2.gear >= G.fac.smithy ? (smax ? `장비 강화 최대치(Lv${G.fac.smithy})다. 대장간이 최대 레벨이라 더는 올릴 수 없다` : `대장간 Lv${G.fac.smithy}의 강화 상한에 도달했다 (대장간 증축 필요)`) : G.gold < gc.gold ? '금이 모자란다' : G.mats < gc.mats ? '재료가 모자란다' : ''; // b69
      if (gearWhy) { bg.disabled = true; bg.title = gearWhy; }
      const bt = el('button', 'g' + (m2.training ? ' pri' : ''), m2.training ? '훈련 중 (해제)' : '훈련'); bt.dataset.act = 'train'; if (m2.status !== 'idle' && !m2.training) bt.disabled = true;
      row.appendChild(bg); row.appendChild(bt); body.appendChild(row);
      if (gearWhy) { const gw = el('div', 's', gearWhy); gw.style.color = 'var(--warn)'; body.appendChild(gw); }
      const bs = el('button', 'g' + (m2.stance === 'stay' ? ' pri' : ''), m2.stance === 'stay' ? '대기 지정됨: 자동 출정 제외 (해제)' : '자동 출정에서 제외 (길드에 대기)'); bs.style.marginTop = '6px'; bs.style.width = '100%'; bs.dataset.act = 'stance'; body.appendChild(bs);
      const br = el('button', '', '은퇴시키기'); br.style.marginTop = '8px'; br.dataset.act = 'retire'; if (m2.status === 'away') br.disabled = true; body.appendChild(br);
    };
    openModal('용병', ui.redraw);
  }
  function creditsModal() {
    openModal('크레딧', (b) => {
      b.innerHTML = `<pre class="cr">길드마스터: 에이전시
MIT License. Copyright (c) 2026 sigco3111.

모든 스프라이트, 타일, 지도, 소리는 pixmerc (MIT, sigco3111)의 코드가 그린다.
전투 효과는 pixelfx-ko (sigco3111)에서 가져왔다.
글꼴: 갈무리 (Galmuri, SIL OFL 1.1, (c) 2019-2025 Lee Minseo). 화면 글꼴은 jsDelivr에서 불러온다.

다른 저장소의 코드나 에셋은 쓰지 않았다 (아이디어만 참고).
자세한 내용은 CREDITS.md 참고.</pre>`;
    });
  }

  // ---------- 지도 ----------
  const MW = 24, MH = 17; let mapCache = null;
  function mapFor(e) {
    const key = e.id; if (mapCache && mapCache.key === key) return mapCache;
    const R_ = REGIONS[e.quest.region]; const map = W.generateValid(R_.kind === 'dungeon' ? 'dungeon' : 'field', MW, MH, e.quest.seed % 100000, { theme: R_.theme });
    const frames = [W.renderMap(map, { frame: 0, markers: false }), W.renderMap(map, { frame: 1, markers: false })];
    // BFS
    const sp = map.spawn, ex = (map.exits && map.exits[0]) || { x: MW - 2, y: MH - 2 };
    // 길찾기: 벽 곁을 지나면 비용을 더해, 최단이면서 벽에서 떨어진 길을 고른다(간단한 다익스트라, 직접 구현)
    const prev = new Int32Array(MW * MH).fill(-2), dist = new Float32Array(MW * MH).fill(1e9), q = [sp.y * MW + sp.x]; prev[q[0]] = -1; dist[q[0]] = 0;
    const near = (x, y) => { let n = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= MW || ny >= MH || map.solid[ny * MW + nx]) n++; } return n; };
    const cost = new Float32Array(MW * MH); for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) cost[y * MW + x] = 1 + near(x, y) * .35;
    const open = [q[0]], order = [];
    while (open.length) {
      let bi = 0; for (let k = 1; k < open.length; k++) if (dist[open[k]] < dist[open[bi]]) bi = k; const c = open.splice(bi, 1)[0]; order.push(c); const cx = c % MW, cy = (c / MW) | 0;
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => { const nx = cx + dx, ny = cy + dy; if (nx < 0 || ny < 0 || nx >= MW || ny >= MH) return; const n = ny * MW + nx; if (map.solid[n]) return; const nd = dist[c] + cost[n]; if (nd < dist[n] - 1e-6) { if (dist[n] >= 1e9) open.push(n); dist[n] = nd; prev[n] = c; } });
    }
    let cur = ex.y * MW + ex.x, path = []; if (prev[cur] === -2) { cur = order[order.length - 1]; } while (cur !== -1) { path.push([cur % MW, (cur / MW) | 0]); cur = prev[cur]; } path.reverse();
    mapCache = { key, map, frames, path: path.length > 1 ? path : [[sp.x, sp.y], [sp.x, sp.y]] }; return mapCache;
  }
  try { ui.biomeDbg = new URLSearchParams(location.search).get('biome'); } catch (e) { }
  let mapT = 0, mapDt = 0, mapLow = null, mapK = 0;
  // ---------- 교전 연출 ----------
  const BT = window.GMBattle, MON = window.GMMonster; const btPlans = new Map(), eobjs = new Map(); let btCur = null, btSkip = new Set();
  const BTQ = { great: 1, ok: 1, poor: 1, fail: 1 };
  function battleWindow(e) {
    if (battleOff || !BT) return null; const evs = e.out.events;
    for (let i = 0; i < evs.length; i++) {
      const v = evs[i]; const isS = v.kind === 'surprise'; if (!isS && !(BTQ[v.kind] && BT.FIGHT_TYPES[e.quest.type])) continue;
      const gap = v.at - (i ? evs[i - 1].at : 0); const Wm = Math.min(isS ? 22 : 40, .85 * gap); if (Wm < 13) continue;
      const ws = e.start + v.at - Wm; if (G.t >= ws && G.t < e.start + v.at && !btSkip.has(e.id + ':' + i)) return { i, v, ws, Wm, key: e.id + ':' + i };
    }
    return null;
  }
  function enemyObj(a) { const m = a.mon; const k = m ? m.id : a.id; let o = eobjs.get(k); if (!o) { o = P.create(m ? m.seed : 7, a.look.cls, m ? Object.assign({}, m.ov) : { race: a.look.race }); if (eobjs.size > 80) eobjs.clear(); eobjs.set(k, o); } return o; }
  function battlePlan(e, w, mc) {
    let pl = btPlans.get(w.key); if (pl) return pl;
    const members = S.partyMembers(G, e.ids); const evs = e.out.events; const lastFight = evs.map((x, j) => (BTQ[x.kind] ? j : -1)).filter((j) => j >= 0).pop();
    const ne = 3; const mons = MON.pack(e.quest.seed + ':' + w.i, e.quest.enemy, e.quest.rank, 4, e.quest.rank >= 4 && w.i === lastFight && w.v.kind !== 'surprise');
    pl = BT.plan({ ev: w.v, members, roleOf: (m) => JOBS[m.job].role, rank: e.quest.rank, enemy: e.quest.enemy, seed: e.quest.seed, bonds: G.bonds || [], downIds: e.out.down || [], mons });
    pl.bg = BT.backdrop(mc.frames[0].px); pl.kk = pl.T / (w.Wm / 6);
    if (btPlans.size > 40) btPlans.clear(); btPlans.set(w.key, pl); return pl;
  }
  const btHelp = {
    sprite: (a, anim, fr) => { if (a.side === 'p') { const m = a.m; return sprite(mobj(m), m.id, anim, fr, S.expressionOf(m, G)); } const o = enemyObj(a); return sprite(o, 'e:' + (a.mon ? a.mon.id : a.id), anim, fr, 'angry'); },
    frames: (a, anim) => P.animFrames(a.side === 'p' ? mobj(a.m) : enemyObj(a), anim) || 1,
  };
  function drawBattle(e, cv, w, mc) {
    const pl = battlePlan(e, w, mc); const tgt = (G.t - w.ws) / 6;
    if (!btCur || btCur.key !== w.key) { btCur = { key: w.key, bt: tgt, hit: -1 }; }
    if (running) btCur.bt = Math.min(btCur.bt + mapDt * speed, tgt + .25); if (Math.abs(btCur.bt - tgt) > .5) btCur.bt = tgt;
    const t = Math.max(0, btCur.bt) * pl.kk;
    const c = new P.Canvas(MW * 16, MH * 16);
    const labels = BT.draw(c, pl, t, btHelp);
    const c2 = presentLow(c, mapLow, cv, mapK);
    labels.forEach((l) => drawLabel(c2, l.s, l.x, l.y, mapK, l.c));
    pl.strikes.forEach((s, j) => { if (!s.miss && t >= s.t && !s._p) { s._p = true; if (t - s.t < .3) { sfx(s.final ? 'powerup' : s.enemyAtk ? 'hurt' : 'hit', s.final ? .35 : .22); } } });
    return pl;
  }
  window.__bt = () => ({ btCur, battleOff });

  function mapCanvas() {
    if (!ui.mapCv) { ui.mapCv = document.createElement('canvas'); ui.mapCv.id = 'mapc'; mapLow = mkLow(MW * 16, MH * 16); }
    return ui.mapCv;
  }
  function panelMap(p) {
    const e = G.exps.find((x) => x.id === ui.watch) || G.exps[0];
    if (!e) { p.appendChild(el('div', 'card s', '출정 중인 파티가 없다. 의뢰를 보내면 여기서 길을 따라가는 모습을 볼 수 있다.')); p.appendChild(el('h2', '', '지역')); Object.keys(REGIONS).forEach((r) => p.appendChild(el('div', 'card', `<b>${REGIONS[r].name}</b> <span class="s">${G.codex.regions[r] ? '방문함' : '미지'} · 난이도 x${REGIONS[r].mult} · ${G.intel[r] ? '정찰 ' + G.intel[r] : ''}</span>`))); return; }
    ui.watch = e.id;
    const slot = el('div'); slot.id = 'mapslot'; slot.style.lineHeight = '0'; p.appendChild(slot);
    p.appendChild(el('div', 'card', '<div id="xprog-t" class="s" style="margin-bottom:4px"></div><div style="height:8px;background:#1d1812;border:1px solid #3a2f22"><div id="xprog-b" style="height:100%;width:0;background:var(--acc)"></div></div>'));
    p.appendChild(el('div', 'card', `<div class="t"><span class="badge rk">${RANKS[e.quest.rank]}</span><b>${esc(e.quest.title)}</b></div><div class="s">${REGIONS[e.quest.region].name} · ${esc(S.partyMembers(G, e.ids).map((m) => m.name).join(', '))}</div>`));
    G.exps.length > 1 && G.exps.forEach((x) => { const b = el('button', 'sm' + (x.id === e.id ? ' pri' : ''), esc(x.quest.title)); b.dataset.act = 'watch'; b.dataset.id = x.id; b.style.margin = '0 4px 4px 0'; p.appendChild(b); });
    { const row = el('div', 'row'); row.style.margin = '6px 0'; const b1 = el('button', 'sm', battleOff ? '전투 연출 켜기' : '전투 연출 끄기'); b1.dataset.act = 'btoggle'; const b2 = el('button', 'sm', '이번 교전 건너뛰기'); b2.dataset.act = 'bskip'; row.appendChild(b1); row.appendChild(b2); row.appendChild(el('span', 's', ' 속도는 위쪽 x1/x2/x4')); p.appendChild(row); }
    p.appendChild(el('h2', '', '보고'));
    e.out.events.filter((v) => e.start + v.at <= G.t).forEach((v) => p.appendChild(el('div', 'logl ' + ({ great: 'good', fail: 'bad', poor: 'warn', surprise: 'warn' }[v.kind] || ''), `${v.phase ? '[' + v.phase + '] ' : ''}${esc(v.text)}${v.dmg && v.dmg.length ? ' <i>' + v.dmg.map(([id, d]) => (S.mercById(G, id) || { name: '?' }).name + ' -' + d).join(', ') + '</i>' : ''}`)));
  }
  function mapAfter() { }
  function drawMap() {
    const cv = ui.mapCv; if (!cv || tab !== 'map' || !cv.isConnected) return; const e = G.exps.find((x) => x.id === ui.watch); if (!e) return;
    const f = fitK(Math.min(768, document.documentElement.clientWidth), MW * 16);
    if (f.k !== mapK) { mapK = f.k; cv.width = f.dev; cv.height = Math.round(f.dev * MH / MW); cv._ctx = null; cv.style.width = f.css + 'px'; cv.style.height = (cv.height / DPR()) + 'px'; }
    const mc = mapFor(e); const fr = mc.frames[Math.floor(mapT * 2) % 2];
    { const gT0 = G.t + (running ? Math.min(.999, acc) : 0), p0 = Math.min(1, Math.max(0, (gT0 - e.start) / Math.max(1, e.end - e.start))), bar = document.getElementById('xprog-b'), tx = document.getElementById('xprog-t');
      if (bar && tx) { const left = Math.max(0, Math.round(e.end - gT0)), tf0 = Math.min(.42, (mapFor(e).path.length - 1) * 2 / Math.max(1, e.end - e.start)); bar.style.width = (p0 * 100).toFixed(1) + '%'; tx.textContent = (p0 < tf0 ? '이동 중' : p0 < 1 - tf0 ? '의뢰 수행 중' : '귀환 중') + ' · 진행 ' + Math.round(p0 * 100) + '% · 남은 시간 약 ' + (left >= 60 ? Math.floor(left / 60) + '시간 ' : '') + (left % 60) + '분'; } }
    const bw = battleWindow(e); ui.inBattle = bw ? e.id : null; if (bw) { drawBattle(e, cv, bw, mc); return; } btCur = null;
    const gT = G.t + (running ? Math.min(.999, acc) : 0); // 시뮬은 1분 단위로 튀므로 남은 소수 분까지 더해 매끈하게
    const pr = Math.min(1, Math.max(0, (gT - e.start) / Math.max(1, e.end - e.start))); const total = mc.path.length - 1;
    const tf = Math.min(.42, total * 16 / 8 / Math.max(1, e.end - e.start)); const leg = pr < tf ? 0 : pr < 1 - tf ? 1 : 2; const pw = Math.min(5, total), L0 = e.start + tf * (e.end - e.start), L1 = e.end - tf * (e.end - e.start), ph = pw > 0 ? ((gT - L0) / (pw * 2)) % 2 : 0, am = Math.max(0, Math.min(1, (L1 - gT) / (pw * 2 + 1))), patrol = leg === 1 && pw > 0 && am > 0, pos = leg === 0 ? pr / tf * total : leg === 1 ? total - (patrol ? am * pw * (ph < 1 ? ph : 2 - ph) : 0) : (1 - (pr - (1 - tf)) / tf) * total; const i0 = Math.min(total - 1, Math.floor(pos)), fq = Math.min(1, pos - i0);
    const a = mc.path[Math.max(0, i0)], b = mc.path[Math.min(total, i0 + 1)];
    const c = new P.Canvas(MW * 16, MH * 16); c.px.set(fr.px);
    const ms = S.partyMembers(G, e.ids); const x0 = Math.min(MW * 16 - 34, Math.max(34, (a[0] + (b[0] - a[0]) * fq) * 16 + 8)), y0 = (a[1] + (b[1] - a[1]) * fq) * 16 + 14;
    const evNow = e.out.events.some((v) => v.kind !== 'depart' && v.kind !== 'return' && Math.abs(e.start + v.at - gT) < 14);
    const rv = e.out.events.find((v) => v.kind === 'return'); const atEnd = rv && gT >= e.start + rv.at - 40; const moving = !atEnd && !evNow && pr < 1 && (leg !== 1 || patrol);
    const dir = (b[0] < a[0] ? -1 : 1) * (leg === 2 || (patrol && ph < 1) ? -1 : 1); const dist = patrol ? (gT - e.start) * 8 : (leg === 0 ? pr / tf : leg === 1 ? 1 : 1 + (pr - (1 - tf)) / tf) * total * 16; // 걸은 거리로 걸음 프레임을 정해 발이 미끄러지지 않게
    const drawQ = [];
    ms.forEach((m, k) => { const mo = mobj(m); const anim = atEnd ? (e.out.result === 'fail' ? 'hit' : e.out.result === 'partial' ? 'idle' : 'victory') : evNow ? 'attack' : moving ? 'walk' : 'idle'; const n = P.animFrames(mo, anim) || 1; const fr2 = anim === 'walk' ? Math.floor((dist + k * 3) / 5) % n : Math.floor(mapT * (anim === 'attack' ? 7 : 4)) % n; const sp = sprite(mo, m.id, anim, fr2, S.expressionOf(m, G)); const bob = anim === 'walk' ? ((Math.floor((dist + k * 3) / 5) % 2) ? 0 : -1) : 0; const ox = -16 - (k % 2) * 12 * dir + (k > 1 ? 6 : 0) * dir + (dir < 0 ? 0 : 0); drawQ.push([y0 - 28 - Math.floor(k / 2) * 10 + (k % 2) * 4 + bob, sp, x0 + ox, dir < 0]); });
    drawQ.sort((p, q) => p[0] - q[0] || p[2] - q[2]).forEach((d) => stampF(c, d[1], d[2], d[0], d[3])); // 아래쪽(y 큰) 캐릭터가 위에 오도록 y순 정렬
    window.__mp = { leg, pr, tf, evNow, atEnd, total };
    // 목적지 체류: 파티 곁에 작은 모닥불과 불씨(픽셀 직접 찍기)
    if (leg === 1 && !atEnd) {
      const fx = Math.round(x0 + (x0 > MW * 8 ? -34 : 34)), fy = Math.round(y0 - 4); const put = (x, y, col) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < c.w && y < c.h) c.px[y * c.w + x] = col; };
      for (let i = -3; i <= 3; i++) { put(fx + i, fy + 1, 0x3a2812); put(fx + i, fy + 2, 0x241808); } put(fx - 4, fy + 1, 0x241808); put(fx + 4, fy + 1, 0x241808);
      const fl = Math.floor(mapT * 8) % 3; const hh = 4 + fl;
      for (let j = 0; j < hh; j++) { const w = Math.max(0, 3 - Math.floor(j * 3 / hh) - (j > hh - 2 ? 1 : 0)); for (let i = -w; i <= w; i++) put(fx + i + (j > 2 ? (fl - 1) : 0), fy - j, j < 2 ? 0xe2b653 : j < 4 ? 0xf08a2c : 0xc4472a); }
      for (let q = 0; q < 4; q++) { const t = (mapT * .9 + q * .27) % 1; put(fx + Math.sin(q * 5 + t * 6) * 4, fy - 6 - t * 14, t < .6 ? 0xf6c25a : 0x8a5a2a); }
    }
    // 지역별 분위기 입자: 눈, 낙엽, 모래바람, 꽃가루, 동굴 물방울을 보이는 영역 안에만 찍는다(직접 구현)
    {
      const th = (/^(snow|autumn|desert|cave|meadow)$/.test(ui.biomeDbg || '') ? ui.biomeDbg : REGIONS[e.quest.region].theme), vw = MW * 8, vh = MH * 8;
      const ox = Math.round(Math.min(MW * 16 - vw, Math.max(0, x0 - vw / 2))), oy = Math.round(Math.min(MH * 16 - vh, Math.max(0, y0 - 16 - vh / 2)));
      const pt = (x, y, col) => { x = Math.floor(x); y = Math.floor(y); if (x >= ox && y >= oy && x < ox + vw && y < oy + vh) c.px[y * c.w + x] = col; };
      const pt2 = (x, y, col) => { pt(x, y, col); pt(x + 1, y, col); pt(x, y + 1, col); pt(x + 1, y + 1, col); };
      // 입자는 월드 좌표에 둔다. 카메라가 파티를 따라가도 입자는 배경처럼 제자리에서 움직인다 (b62)
      const WW = MW * 16, WH = MH * 16, tt = mapT, fr0 = (v) => v - Math.floor(v), rn = (q, k) => fr0(Math.sin(q * 12.9898 + k * 78.233) * 43758.5453), wrap = (v, m) => ((v % m) + m) % m;
      const N = { snow: 110, autumn: 46, desert: 36, cave: 40, meadow: 40 }[th] || 40;
      for (let q = 0; q < N; q++) {
        const r0 = rn(q, 1), r1 = rn(q, 2), r2 = rn(q, 3);
        if (th === 'snow') { const near = r2 > .62, sp = 9 + r2 * 16, x = wrap(r0 * WW + Math.sin(tt * (.4 + r2 * .5) + q) * 4, WW), y = wrap(r1 * WH + tt * sp, WH); if (near) { pt2(x, y, 0xf2f6fa); } else pt(x, y, r2 > .3 ? 0xd4dfea : 0xaebccb); }
        else if (th === 'autumn') { const sp = 5 + r2 * 7, x = wrap(r0 * WW + Math.sin(tt * (.5 + r2 * .5) + q * 2) * 9 + tt * 3, WW), y = wrap(r1 * WH + tt * sp, WH), col = q % 3 === 0 ? 0xb8452a : q % 3 === 1 ? 0xd9822b : 0xc9a232; if (q % 2) pt2(x, y, col); else { pt(x, y, col); pt(x + 1, y + (Math.sin(tt * 2 + q) > 0 ? 1 : 0), 0x7a2f1c); } }
        else if (th === 'desert') { const sp = 26 + r2 * 40, x = wrap(r0 * WW + tt * sp, WW), y = r1 * WH + Math.sin(tt * 1.3 + q) * 2.5; pt(x, y, 0xe6cf96); pt(x - 1, y, 0xcfb47c); if (r2 > .5) pt(x - 2, y, 0xb59a66); }
        else if (th === 'cave') {
          if (q % 4 === 0) { const per = 2.4 + r2 * 3.2, u = ((tt + r1 * 9) % per) / per; if (u < .72) { const y0 = r1 * WH * .85, y = y0 + u * u * 26; pt2(r0 * WW, y, 0x8fbbe0); pt(r0 * WW, y - 2, 0x4a7aa0); } }
          else { const x = wrap(r0 * WW + Math.sin(tt * .3 + q) * 5, WW), y = wrap(r1 * WH + Math.sin(tt * .25 + q * 3) * 5, WH), a = Math.sin(tt * 1.1 + q) * .5 + .5; pt(x, y, a > .6 ? 0x8a8a96 : 0x55555f); }
        }
        else { const wx = r0 * WW + Math.sin(tt * .6 + q) * 6, wy = r1 * WH + Math.sin(tt * .8 + q * 1.7) * 4, a = Math.sin(tt * 1.4 + q * 2.3) * .5 + .5; if (a > .6) pt(wx, wy, a > .85 ? 0xd8d3a0 : 0xb4b27c); }
      }
    }
    // 카메라: 파티를 따라가며 2배로 확대해 이동이 더 빠르고 또렷하게 보인다
    const VW = MW * 8, VH = MH * 8; const cx = Math.round(Math.min(MW * 16 - VW, Math.max(0, x0 - VW / 2))), cy = Math.round(Math.min(MH * 16 - VH, Math.max(0, y0 - 16 - VH / 2)));
    const c3 = new P.Canvas(MW * 16, MH * 16); for (let y = 0; y < VH; y++) { const so = (cy + y) * c.w + cx, d0 = (y * 2) * c3.w, d1 = d0 + c3.w; for (let x = 0; x < VW; x++) { const v = c.px[so + x]; const dx = x * 2; c3.px[d0 + dx] = v; c3.px[d0 + dx + 1] = v; c3.px[d1 + dx] = v; c3.px[d1 + dx + 1] = v; } }
    const c2 = presentLow(c3, mapLow, cv, mapK); const ex = mc.path[total]; const lx = (ex[0] * 16 + 8 - cx) * 2, ly = (ex[1] * 16 - 6 - cy) * 2; if (lx > 20 && lx < MW * 16 - 20 && ly > 6 && ly < MH * 16 - 6) drawLabel(c2, '목적지', lx, ly, mapK);
  }
  function stampF(dst, src, x, y, flip) { if (!flip) return stamp(dst, src, x, y); x = Math.round(x); y = Math.round(y); for (let j = 0; j < src.h; j++) { const yy = y + j; if (yy < 0 || yy >= dst.h) continue; for (let i = 0; i < src.w; i++) { const v = src.px[j * src.w + (src.w - 1 - i)]; if (v === -1) continue; const xx = x + i; if (xx < 0 || xx >= dst.w) continue; dst.px[yy * dst.w + xx] = v; } } }

  // ---------- 이벤트 ----------
  function act(a, d) {
    const id = +d.id;
    switch (a) {
      case 'tab': tab = d.v; buildTabs(); refresh(); break;
      case 'quest': questModal(id); break;
      case 'rivals': rivalsModal(); break;
      case 'rsel': ui.rsel = d.id; ui.redraw($('#modal .sheet > div:last-child')); break;
      case 'watch': ui.watch = id; tab = 'map'; buildTabs(); refresh(); break;
      case 'pick': { const i = ui.party.indexOf(id); if (i >= 0) ui.party.splice(i, 1); else ui.party.push(id); sfx('select', .3); ui.redraw($('#modal .sheet > div:last-child')); break; }
      case 'auto': { const q = G.board.find((x) => x.id === ui.partyQ); const bp = S.bestParty(G, q, S.idleMercs(G).concat(G.mercs.filter((m) => m.status === 'resting' && m.hp > 5)), S.riskTarget(G)); if (bp) ui.party = bp.ids.slice(); else toast('편성할 용병이 모자란다', 'warn'); ui.redraw($('#modal .sheet > div:last-child')); break; }
      case 'go': { const r = S.dispatch(G, ui.partyQ, ui.party); if (!r.ok) { toast(r.err, 'warn'); break; } ui.party = null; closeModal(); toast('출정했다', 'good'); save(); break; }
      case 'merc': mercModal(id); break;
      case 'hire': { const r = S.hire(G, id); if (r && r.ok === false) toast(r.err, 'warn'); else sfx('coin', .4); refresh(); break; }
      case 'fac': { const r = S.upgradeFacility(G, d.id); if (!r.ok) toast(r.err, 'warn'); refresh(); break; }
      case 'skill': { const r = S.learnSkill(G, ui.sel.id, +d.id); if (!r.ok) toast(r.err, 'warn'); else sfx('powerup', .3); ui.redraw($('#modal .sheet > div:last-child')); break; }
      case 'gear': { const r = S.upgradeGear(G, ui.sel.id); if (!r.ok) toast(r.err, 'warn'); ui.redraw($('#modal .sheet > div:last-child')); break; }
      case 'train': { const r = S.setTraining(G, ui.sel.id, !ui.sel.training); if (r && r.ok === false) toast(r.err, 'warn'); ui.redraw($('#modal .sheet > div:last-child')); break; }
      case 'retire': if (confirm(ui.sel.name + '을(를) 은퇴시킬까? 특성은 다음 세대에 이어진다.')) { S.retire(G, ui.sel.id, '은퇴'); closeModal(); } break;
      case 'close': closeModal(); break;
      case 'mode': G.settings.mode = d.v; refresh(); break;
      case 'decide': { const r = S.decide(G, +d.pid, +d.i, false); if (r.ok) { sfx('select', .4); save(); } refresh(); break; }
      case 'rstyle': G.settings.rules.style = d.v; refresh(); break;
      case 'craft': { const r = S.craft(G, d.id); if (!r.ok) toast(r.err, 'warn'); else { sfx('powerup', .4); toast('보물을 만들었다', 'good'); save(); } refresh(); break; }
      case 'cclass': { const r = S.changeClass(G, ui.sel.id, d.job); if (!r.ok) toast(r.err, 'warn'); else { sfx('powerup', .5); toast('전직했다', 'good'); mcache.clear(); save(); } ui.redraw($('#modal .sheet > div:last-child')); break; }
      case 'focus': G.settings.rules.focus = d.v; refresh(); break;
      case 'btoggle': battleOff = !battleOff; savePref(); refresh(); break;
      case 'bskip': if (btCur) btSkip.add(btCur.key); break;
      case 'rtog': G.settings.rules[d.v] = !G.settings.rules[d.v]; refresh(); break;
      case 'torules': tab = 'set'; closeModal(); buildTabs(); refresh(); break;
      case 'stance': ui.sel.stance = ui.sel.stance === 'stay' ? '' : 'stay'; ui.redraw($('#modal .sheet > div:last-child')); break;
      case 'save': save() && toast('저장했다', 'good'); break;
      case 'export': { const blob = new Blob([S.serialize(G)], { type: 'application/json' }); const u = URL.createObjectURL(blob); const a2 = document.createElement('a'); a2.href = u; a2.download = 'guildmaster-save.json'; a2.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); break; }
      case 'import': openModal('불러오기', (b) => { b.innerHTML = '<div class="s">백업 파일의 내용을 붙여넣는다. 현재 게임은 자동으로 백업된다.</div><textarea id="imp"></textarea><div class="row" style="margin-top:8px"><input type="file" id="impf" accept="application/json"><button class="pri g" data-act="doimport">적용</button></div>'; const f = $('#impf', b); f.onchange = () => { const r = new FileReader(); r.onload = () => { $('#imp').value = r.result; }; r.readAsText(f.files[0]); }; }); break;
      case 'doimport': try { const g = S.load($('#imp').value); backup(); G = g; hallM.clear(); save(); closeModal(); toast('불러왔다', 'good'); } catch (e) { toast('읽을 수 없는 데이터', 'bad'); } break;
      case 'newgame': if (confirm('새 게임을 시작할까? 현재 게임은 백업 슬롯에 보관된다.')) { newGame(); refresh(); toast('새 길드를 열었다', 'good'); } break;
      case 'restore': { const b = localStorage.getItem(BACKUP); if (!b) { toast('백업이 없다', 'warn'); break; } if (confirm('백업을 복원할까? 현재 게임은 사라진다.')) { try { const cur = localStorage.getItem(SAVE); G = S.load(b); if (cur) localStorage.setItem(BACKUP, cur); hallM.clear(); save(); refresh(); toast('복원했다', 'good'); } catch (e) { toast('백업이 손상되었다', 'bad'); } } break; }
      case 'credits': creditsModal(); break;
    }
  }
  document.addEventListener('pointerdown', () => { pointerDown = true; }, true);
  document.addEventListener('pointerup', () => { setTimeout(() => { pointerDown = false; }, 50); }, true);
  document.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-tab],[data-act]'); if (!b) return;
    if (b.dataset.tab) { tab = b.dataset.tab; buildTabs(); refresh(); sfx('select', .25); return; }
    act(b.dataset.act, b.dataset);
  });
  document.addEventListener('change', (ev) => { if (ev.target && ev.target.id === 'vol-r' && soundOn) sfx('select'); });
  document.addEventListener('input', (ev) => { if (ev.target && ev.target.id === 'vol-r') { sfxVol = +ev.target.value; const o = $('#vol-v'); if (o) o.textContent = sfxVol + '%'; savePref(); return; } const q = ev.target.closest('[data-rule]'); if (q) { const k = q.dataset.rule; G.settings.rules[k] = +q.value; const o = $('#rv-' + k); if (o) o.textContent = k === 'maxRank' ? RANKS[+q.value] + '등급까지' : q.value + '금'; return; } const r = ev.target.closest('[data-set]'); if (!r) return; const k = r.dataset.set; G.settings[k] = +r.value; const o = $('#sv-' + k); if (o) o.textContent = r.value + (k === 'risk' || k === 'restPct' ? '%' : '금'); });
  $('#b-pause').onclick = () => { running = !running; refreshTop(); };
  $('#b-speed').onclick = () => { speed = speed === 1 ? 2 : speed === 2 ? 4 : 1; savePref(); refreshTop(); };
  $('#b-sound').onclick = () => { soundOn = !soundOn; savePref(); refreshTop(); if (soundOn) sfx('select'); };
  hallCv.addEventListener('click', (ev) => {
    if (!G) return; const r = hallCv.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width * HW, y = (ev.clientY - r.top) / r.height * HH;
    let best = null, bd = 1e9; hallM.forEach((h, id) => { const d = Math.hypot(x - h.x, y - (h.y - 14)); if (d < 18 && d < bd) { bd = d; best = id; } });
    if (best) mercModal(best);
  });
  window.addEventListener('visibilitychange', () => { if (!G) return; if (document.hidden) { wasRunning = running; running = false; hiddenAt = Date.now(); save(); } else { last = performance.now(); acc = 0; if (wasRunning) running = true; if (hiddenAt && wasRunning) awayCheck((Date.now() - hiddenAt) / 1000); hiddenAt = 0; } refreshTop(); });
  window.addEventListener('pagehide', () => { if (G) save(); });

  // ---------- 자리를 비운 사이 ----------
  const AWAY_MIN = 120, AWAY_CAP = 1200; // 2분 이상 비우면 요약, 최대 20분(게임 내 5일)까지 따라잡는다
  function awayCheck(awaySec) {
    if (!G || awaySec < AWAY_MIN || G.settings.mode !== 'full') return;
    const sec = Math.min(awaySec, AWAY_CAP);
    let r = null; try { r = S.catchUp(G, sec * 6); } catch (e) { console.error('[gm] catchUp', e); return; }
    hallM.clear(); mcache.clear(); save(); refresh();
    awayModal(r, awaySec);
  }
  function fmtAway(sec) { const m = Math.round(sec / 60); return m >= 60 ? Math.floor(m / 60) + '시간 ' + (m % 60) + '분' : m + '분'; }
  function awayModal(r, awaySec) {
    openModal('자리를 비운 사이', (b) => {
      b.appendChild(el('div', 's', `${fmtAway(awaySec)} 동안 길드는 스스로 굴러갔다${awaySec > AWAY_CAP ? ' (최대 ' + fmtAway(AWAY_CAP) + '까지만 따라잡는다)' : ''}. 게임 속에서는 ${r.days}일이 지났다.`));
      const sgn = (v, u) => (v > 0 ? '+' : '') + v + (u || '');
      const cells = [['금', sgn(r.gold)], ['평판', sgn(r.rep)], ['재료', sgn(r.mats)], ['성공', r.wins + '건'], ['실패', r.fails + '건'], ['부상', r.injuries + '명'], ['레벨 합계', sgn(r.levels)], ['출정', r.dispatched + '회']];
      const grid = el('div', 'agrid'); cells.forEach(([k, v]) => grid.appendChild(el('div', 'acell', `<span>${k}</span><b>${v}</b>`))); b.appendChild(grid);
      const lines = [];
      if (r.decided) lines.push(`길드장이 대신 결정한 일 ${r.decided}건`);
      if (r.great) lines.push(`대성공 ${r.great}건`);
      if (r.tier != null) lines.push(`길드 등급이 올랐다: ${esc((TIERS[r.tier] && TIERS[r.tier].name) || r.tier + '등급')}`);
      if (r.joined.length) lines.push(`새 식구: ${r.joined.map(esc).join(', ')}`);
      if (r.left) lines.push(`떠난 용병 ${r.left}명`);
      r.facUp.forEach((f) => lines.push(`${esc(FACILITIES[f.id].name)} Lv${f.from} → Lv${f.to}`));
      if (lines.length) { const c = el('div', 'card'); c.innerHTML = lines.map((l) => '<div class="s" style="color:var(--fg)">' + l + '</div>').join(''); b.appendChild(c); }
      if (r.notes.length) { b.appendChild(el('h2', '', '눈에 띈 일')); r.notes.slice().reverse().forEach((l) => { const d = Math.floor(l.t / 1440) + 1; b.appendChild(el('div', 'logl ' + l.kind, `<i>${d}일</i>${esc(l.msg)}`)); }); }
      const row = el('div', 'row'); row.style.marginTop = '10px';
      const k = el('button', 'pri g', '확인'); k.dataset.act = 'close'; const t = el('button', 'g', '위임 규칙 바꾸기'); t.dataset.act = 'torules';
      row.appendChild(t); row.appendChild(k); b.appendChild(row);
    });
  }

  // ---------- 시작 ----------
  function startTitle() {
    const sv = loadSave(); const btns = $('#title-btns'); btns.innerHTML = ''; $('#title-sub').textContent = sv ? (sv.day + 1) + '일차 · 용병 ' + sv.mercs.length + '명 · 금 ' + Math.floor(sv.gold) : '용병 길드를 열고, 맡겨두고, 지켜본다.';
    const seen = +localStorage.getItem(SEEN) || 0;
    const go = (g) => { G = g; running = true; $('#title').hidden = true; buildTabs(); refresh(); sfx('select'); if (g === sv && seen) awayCheck((Date.now() - seen) / 1000); };
    if (sv) { const c = el('button', 'pri', '이어하기'); c.onclick = () => go(sv); btns.appendChild(c); const n = el('button', '', '새 게임'); n.onclick = () => { if (confirm('저장된 게임은 백업 슬롯으로 옮겨진다. 새로 시작할까?')) { newGame(); go(G); } }; btns.appendChild(n); }
    else { const c = el('button', 'pri', '길드 문을 연다'); c.onclick = () => { newGame(); go(G); }; btns.appendChild(c); }
    const cr = el('button', '', '크레딧'); cr.onclick = () => { if (!G) G = S.newGame(1); creditsModal(); }; btns.appendChild(cr);
  }
  function demoStart() {
    const m = /auto=(\d+)/.exec(location.hash); if (!m) return false;
    G = S.newGame(7); for (let i = 0; i < +m[1] * 144; i++) { S.tick(G, 10); } G.fxq.length = 0; const t = /tab=(\w+)/.exec(location.hash); if (t) tab = t[1];
    if (/exp/.test(location.hash)) { const q = G.board[0], bp = S.bestParty(G, q, S.idleMercs(G), 0); if (bp) { const r = S.dispatch(G, q.id, bp.ids); if (r.ok) ui.watch = r.exp.id; } }
    running = /run/.test(location.hash); $('#title').hidden = true; buildTabs(); refresh(); return true;
  }
  window.__errs = []; window.addEventListener('error', (e) => { window.__errs.push(String(e.message) + '@' + e.lineno); if (/debug/.test(location.hash)) document.title = 'ERR ' + window.__errs.slice(-3).join(' | '); });
  buildHall();
  (async () => { try { await T.Text.loadFont(window.GALMURI9_B64); fontReady = true; } catch (e) { console.warn('font', e); } if (!demoStart()) startTitle(); })();
  if (/debug/.test(location.hash)) { let n = 0; new MutationObserver((m) => { n += m.length; document.title = 'mut=' + n + ' map=' + (ui.mapCv && ui.mapCv.isConnected); }).observe($('#panel'), { childList: true, subtree: true }); }
  window.GM = { get G() { return G; }, S, act, sfx, addFx, setTab: (t) => { tab = t; buildTabs(); refresh(); }, speed: (v) => { speed = v; }, run: (v) => { running = v; } };
  // 지도 애니메이션

  requestAnimationFrame(frame);
})();
