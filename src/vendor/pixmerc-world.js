// pixmerc-world: seeded 16x16 tile, prop and map generator (MIT). Pure JS, no deps. Needs pixmerc.js (Canvas) loaded first.
// All pixels are drawn by code from rules + a seeded RNG. Nothing here is copied from other projects.
(function (root) {
  const PM = (typeof module !== 'undefined' && typeof require === 'function') ? require('./pixmerc.js') : root.PixMerc;
  const Canvas = PM.Canvas, hex = PM.hex;
  const rgb = (c) => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
  const pack = (r, g, b) => ((r & 255) << 16) | ((g & 255) << 8) | (b & 255);
  const mix = (a, b, k) => { const x = rgb(a), y = rgb(b); return pack(x[0] + (y[0] - x[0]) * k, x[1] + (y[1] - x[1]) * k, x[2] + (y[2] - x[2]) * k); };
  const shade = (c, k = 0.3) => mix(c, 0x120c20, k), light = (c, k = 0.25) => mix(c, 0xfff6dc, k);
  const T = 16;

  // ---------- seeded helpers ----------
  const hash = (x, y, s) => { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul((s | 0) + 1, 2147483647); h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
  const rng = PM.rng;
  function valueNoise(seed) { const sm = (t) => t * t * (3 - 2 * t); return (x, y) => { const x0 = Math.floor(x), y0 = Math.floor(y), fx = sm(x - x0), fy = sm(y - y0); const a = hash(x0, y0, seed), b = hash(x0 + 1, y0, seed), c = hash(x0, y0 + 1, seed), d = hash(x0 + 1, y0 + 1, seed); return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy; }; }
  const fbm = (n, x, y, o = 3) => { let v = 0, a = 0.5, f = 1, t = 0; for (let i = 0; i < o; i++) { v += n(x * f, y * f) * a; t += a; a /= 2; f *= 2; } return v / t; };

  // ---------- themes ----------
  const P3 = (a, b, c) => [hex(a), hex(b), hex(c)];
  const THEMES = {
    meadow: { name: '초원', grass: P3('#3f7a3a', '#4f9a45', '#6fbf5a'), dirt: P3('#7a5a3a', '#8f6b45', '#a88258'), sand: P3('#d8c48a', '#e6d49e', '#f2e6b8'), water: [hex('#2f5fa8'), hex('#3f7fd0'), hex('#7fb8ff'), hex('#e8f6ff')], stone: P3('#6a6a78', '#8a8a98', '#a8a8b8'), wall: P3('#4a4458', '#6a6478', '#8a849a'), floor: P3('#8a7660', '#9c8870', '#b09c84'), leaf: P3('#2f6a35', '#3f8a45', '#5fb65a'), roof: P3('#a8412f', '#c8573f', '#e07a5a'), wood: P3('#6a4528', '#8a5a2d', '#a8743d'), flower: [hex('#ffe27a'), hex('#ff8fb0'), hex('#ffffff')] },
    autumn: { name: '가을', grass: P3('#8a6a2a', '#a8802f', '#c8a03b'), dirt: P3('#6a4a30', '#85603c', '#a07a4c'), sand: P3('#c8aa78', '#d9bc88', '#e8ceA0'), water: [hex('#2a4f88'), hex('#3a6ab0'), hex('#78a8e0'), hex('#e0eefc')], stone: P3('#66606a', '#847e88', '#a29ca6'), wall: P3('#46404f', '#645e70', '#847c92'), floor: P3('#84705a', '#968268', '#aa967c'), leaf: P3('#a8412f', '#d9692f', '#e8a03b'), roof: P3('#7a3a2a', '#9a4f35', '#b8704c'), wood: P3('#5a3a22', '#7a4f2a', '#98683a'), flower: [hex('#ff9a3a'), hex('#ffe27a'), hex('#ffffff')] },
    snow: { name: '설원', grass: P3('#b0c0da', '#d0dcf0', '#f2f7ff'), dirt: P3('#6a5a58', '#85726c', '#a08a80'), sand: P3('#c8d0dc', '#dae0ea', '#eef2f8'), water: [hex('#3f6aa8'), hex('#5f90cf'), hex('#a8d0f0'), hex('#ffffff')], stone: P3('#6a7080', '#8a90a0', '#aab0c0'), wall: P3('#4a5068', '#6a7090', '#8a90b0'), floor: P3('#8a8498', '#9c96aa', '#b0aabe'), leaf: P3('#2a5a50', '#3a7a68', '#5a9a88'), roof: P3('#5a4a6a', '#74608a', '#9480ac'), wood: P3('#5a4030', '#755440', '#906c50'), flower: [hex('#7fe3ff'), hex('#ffffff'), hex('#b8a0ff')] },
    desert: { name: '사막', grass: P3('#c0a050', '#d4b868', '#e6cc86'), dirt: P3('#a86f3a', '#bd854a', '#d29c60'), sand: P3('#dcc488', '#ead69e', '#f6e8bc'), water: [hex('#2f7a8a'), hex('#40a0a8'), hex('#80d8d0'), hex('#e8fff8')], stone: P3('#8a7a68', '#a8967f', '#c4b098'), wall: P3('#7a5a40', '#9a7450', '#b89068'), floor: P3('#b89c70', '#c8ae82', '#d8c096'), leaf: P3('#4a8a3a', '#68a846', '#8cc85a'), roof: P3('#c8803a', '#e09a4a', '#f0b868'), wood: P3('#7a5230', '#98683a', '#b4824c'), flower: [hex('#ff6a8a'), hex('#ffe27a'), hex('#ffffff')] },
    cave: { name: '던전', grass: P3('#3a3a4a', '#484858', '#585868'), dirt: P3('#4a3a34', '#5a4840', '#6a5850'), sand: P3('#5a5648', '#6a6658', '#7a7668'), water: [hex('#1f3a68'), hex('#2a508a'), hex('#4a78b8'), hex('#a8c8f0')], stone: P3('#4a4a5a', '#626274', '#7a7a8e'), wall: P3('#2a2638', '#3c3650', '#524a6a'), floor: P3('#4a4458', '#5a546a', '#6c667c'), leaf: P3('#2a4a38', '#386a4a', '#4a8a5e'), roof: P3('#5a3a3a', '#744848', '#8e5c5c'), wood: P3('#4a3220', '#624630', '#7c5c40'), flower: [hex('#9a6fe0'), hex('#7fe3ff'), hex('#ffffff')] },
  };
  const KINDS = ['grass', 'dirt', 'water', 'sand', 'path', 'wall', 'floor'];
  const KIND_KO = { grass: '풀', dirt: '흙', water: '물', sand: '모래', path: '돌길', wall: '벽', floor: '바닥' };
  const PRIO = { water: 0, sand: 1, dirt: 2, grass: 3, floor: 3.5, path: 4, wall: 5 };
  const N = 1, NE = 2, E = 4, SE = 8, S = 16, SW = 32, W = 64, NW = 128;

  // ---------- tiles ----------
  // mask bit set = that neighbour needs no edge (same kind, out of map, or higher priority).
  function edgeDist(x, y, mask) {
    let d = 99;
    if (!(mask & N)) d = Math.min(d, y); if (!(mask & S)) d = Math.min(d, T - 1 - y);
    if (!(mask & W)) d = Math.min(d, x); if (!(mask & E)) d = Math.min(d, T - 1 - x);
    if ((mask & N) && (mask & W) && !(mask & NW)) d = Math.min(d, Math.max(x, y));
    if ((mask & N) && (mask & E) && !(mask & NE)) d = Math.min(d, Math.max(T - 1 - x, y));
    if ((mask & S) && (mask & W) && !(mask & SW)) d = Math.min(d, Math.max(x, T - 1 - y));
    if ((mask & S) && (mask & E) && !(mask & SE)) d = Math.min(d, Math.max(T - 1 - x, T - 1 - y));
    return d;
  }
  function drawTile(kind, theme = 'meadow', variant = 0, mask = 255, frame = 0) {
    const th = THEMES[theme] || THEMES.meadow, c = new Canvas(T, T), sd = variant * 131 + KINDS.indexOf(kind) * 17 + 7;
    const r = (x, y, k = 0) => hash(x, y, sd + k);
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
      const d = edgeDist(x, y, mask), v = r(x, y), jag = r(x, y, 5);
      let col;
      if (kind === 'grass') {
        const p = th.grass; col = v < 0.62 ? p[1] : v < 0.82 ? p[0] : p[2];
        if ((x * 7 + y * 13 + variant * 5) % 11 === 0 && v > 0.3) col = p[2];
        if (d < 2 && jag < (d === 0 ? 0.85 : 0.45)) col = d === 0 ? shade(p[0], 0.25) : p[0];
      } else if (kind === 'dirt') {
        const p = th.dirt; col = v < 0.6 ? p[1] : v < 0.85 ? p[0] : p[2];
        if (d < 2 && jag < (d === 0 ? 0.9 : 0.4)) col = d === 0 ? shade(p[0], 0.3) : p[0];
      } else if (kind === 'sand') {
        const p = th.sand; col = v < 0.7 ? p[1] : v < 0.88 ? p[0] : p[2];
        if ((x * 5 + y * 3 + variant * 7) % 17 === 0) col = shade(p[0], 0.15);
        if (d === 0 && jag < 0.8) col = shade(p[0], 0.2);
      } else if (kind === 'water') {
        const p = th.water, wave = Math.sin((x + variant * 3) * 0.7 + (y + frame * 2) * 0.35 + Math.sin(y * 0.9 + frame) * 0.8);
        col = p[1]; if (wave > 0.82) col = p[2]; else if (wave < -0.85) col = p[0];
        if (v > 0.985) col = p[3];
        if (d === 0) col = jag < 0.7 ? p[3] : p[2]; else if (d === 1) col = jag < 0.6 ? p[2] : col; else if (d === 2 && jag < 0.25) col = p[2];
      } else if (kind === 'path') {
        const p = th.stone, bx = Math.floor((x + (Math.floor(y / 5) % 2) * 3) / 6), by = Math.floor(y / 5), fx = (x + (Math.floor(y / 5) % 2) * 3) % 6, fy = y % 5;
        const sv = hash(bx, by, sd);
        col = sv < 0.33 ? p[0] : sv < 0.7 ? p[1] : p[2];
        if (fx === 5 || fy === 4) col = shade(p[0], 0.35);
        else if (fx === 0 || fy === 0) col = light(col, 0.18);
        if (d === 0) col = shade(p[0], 0.45); else if (d === 1 && jag < 0.3) col = shade(p[0], 0.2);
      } else if (kind === 'wall') {
        const p = th.wall, row = Math.floor(y / 4), off = (row % 2) * 4, bx = Math.floor((x + off) / 8), fx = (x + off) % 8, fy = y % 4;
        const sv = hash(bx, row, sd); col = sv < 0.4 ? p[0] : sv < 0.75 ? p[1] : p[2];
        if (fy === 3 || fx === 7) col = shade(p[0], 0.45); else if (fy === 0) col = light(col, 0.12);
        if (!(mask & N) && y < 4) col = y < 3 ? light(p[2], 0.25 - y * 0.05) : shade(p[1], 0.2);
        if (!(mask & E) && x > 13) col = shade(col, 0.35); if (!(mask & W) && x < 2) col = light(col, 0.12);
        if (!(mask & S) && y > 13) col = shade(p[0], 0.5);
      } else { // floor
        const p = th.floor, bx = Math.floor(x / 8), by = Math.floor(y / 8), sv = hash(bx, by, sd);
        col = sv < 0.4 ? p[1] : sv < 0.75 ? p[0] : p[2];
        if (x % 8 === 7 || y % 8 === 7) col = shade(p[0], 0.3);
        else if (x % 8 === 0 || y % 8 === 0) col = light(col, 0.1);
        if (v > 0.93) col = shade(col, 0.12);
        if (!(mask & N) && y < 3) col = shade(col, 0.5 - y * 0.13); // shadow under the wall
        else if (!(mask & W) && x < 1) col = shade(col, 0.25);
      }
      c.set(x, y, col);
    }
    return c;
  }
  const DIRS = [[0, -1, N], [1, -1, NE], [1, 0, E], [1, 1, SE], [0, 1, S], [-1, 1, SW], [-1, 0, W], [-1, -1, NW]];
  // neighbour-kind -> mask for one cell (kindAt(x,y) returns a kind or null for outside)
  function maskFor(kind, kindAt, x, y) {
    let m = 0;
    for (const [dx, dy, bit] of DIRS) {
      const k = kindAt(x + dx, y + dy);
      if (k === null || k === undefined || k === kind) { m |= bit; continue; }
      if (kind === 'water') continue; // water always shows its shore
      if (kind === 'floor' && k !== 'wall') { m |= bit; continue; }
      if (kind === 'wall') { if (k !== 'floor' && k !== 'path') m |= bit; continue; }
      if ((PRIO[k] ?? 0) > (PRIO[kind] ?? 0)) m |= bit;
    }
    return m;
  }
  const mask4 = (m) => (m & N ? 1 : 0) | (m & E ? 2 : 0) | (m & S ? 4 : 0) | (m & W ? 8 : 0);
  function m4to8(i) { let m = 0; if (i & 1) m |= N; if (i & 2) m |= E; if (i & 4) m |= S; if (i & 8) m |= W; if ((i & 1) && (i & 2)) m |= NE; if ((i & 2) && (i & 4)) m |= SE; if ((i & 4) && (i & 8)) m |= SW; if ((i & 8) && (i & 1)) m |= NW; return m; }

  // ---------- props ----------
  const PROPS = {
    house: { ko: '집', w: 3, h: 3, solid: [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1], [0, 2], [2, 2]], door: [1, 2] },
    tree: { ko: '나무', w: 1, h: 2, solid: [[0, 1]], base: [0, 1] },
    bush: { ko: '덤불', w: 1, h: 1, solid: [[0, 0]] },
    rock: { ko: '바위', w: 1, h: 1, solid: [[0, 0]] },
    chest: { ko: '보물상자', w: 1, h: 1, solid: [[0, 0]], frames: 2 },
    torch: { ko: '횃불', w: 1, h: 1, solid: [[0, 0]], frames: 2 },
    sign: { ko: '표지판', w: 1, h: 1, solid: [[0, 0]] },
    barrel: { ko: '통', w: 1, h: 1, solid: [[0, 0]] },
    crate: { ko: '상자', w: 1, h: 1, solid: [[0, 0]] },
    flower: { ko: '꽃', w: 1, h: 1, solid: [] },
    stairs: { ko: '계단(출구)', w: 1, h: 1, solid: [] },
    door: { ko: '문', w: 1, h: 1, solid: [] },
    well: { ko: '우물', w: 1, h: 1, solid: [[0, 0]] },
  };
  function drawProp(name, theme = 'meadow', variant = 0, frame = 0) {
    const th = THEMES[theme] || THEMES.meadow, meta = PROPS[name]; if (!meta) throw new Error('unknown prop ' + name);
    const c = new Canvas(meta.w * T, meta.h * T), sd = variant * 97 + name.length * 31, r = (x, y, k = 0) => hash(x, y, sd + k);
    const OUT = hex('#1c1424'), WOOD = th.wood, GOLD = hex('#e8b948');
    const rect = (x, y, w, h, col) => c.rect(x, y, w, h, col), pt = (x, y, col) => c.set(x, y, col);
    const blobFill = (cx, cy, rx, ry, cols, jit = 0.2) => { for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) { const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry, d = dx * dx + dy * dy + (r(x, y, 3) - 0.5) * jit; if (d <= 1) { const k = (x - cx) * -0.5 + (y - cy) * -0.9; pt(x, y, k > 3 ? cols[2] : k < -3 ? cols[0] : cols[1]); } } };
    if (name === 'tree') {
      rect(7, 20, 3, 11, WOOD[1]); rect(7, 20, 1, 11, WOOD[2]); rect(9, 20, 1, 11, WOOD[0]); rect(5, 29, 7, 2, WOOD[0]); pt(6, 28, WOOD[0]); pt(11, 28, WOOD[0]);
      blobFill(8.5, 11, 7.2, 9.6, th.leaf, 0.45); blobFill(5, 15, 4.5, 4.5, th.leaf, 0.3); blobFill(12, 15, 4.5, 4.5, th.leaf, 0.3);
      for (let i = 0; i < 9; i++) pt(3 + Math.floor(r(i, 1, 9) * 11), 5 + Math.floor(r(i, 2, 9) * 14), th.leaf[2]);
    } else if (name === 'bush') {
      blobFill(8, 10, 6.5, 4.8, th.leaf, 0.5); for (let i = 0; i < 5; i++) pt(3 + Math.floor(r(i, 4) * 9), 6 + Math.floor(r(i, 5) * 7), th.leaf[2]); rect(4, 14, 8, 1, shade(th.leaf[0], 0.3));
      if (variant % 2) { pt(5, 9, th.flower[1]); pt(10, 8, th.flower[0]); pt(8, 11, th.flower[2]); }
    } else if (name === 'rock') {
      const g = th.stone; blobFill(8, 10, 6, 4.6, [g[0], g[1], g[2]], 0.3); rect(3, 14, 10, 1, shade(g[0], 0.3)); pt(6, 8, light(g[2], 0.4)); pt(7, 8, light(g[2], 0.4)); pt(10, 11, shade(g[0], 0.2));
    } else if (name === 'chest') {
      const open = frame % 2 === 1; rect(2, 6, 12, 9, WOOD[1]); rect(2, 6, 12, 2, WOOD[2]); rect(2, 13, 12, 2, WOOD[0]);
      for (let x = 2; x < 14; x += 3) rect(x, 8, 1, 5, WOOD[0]); rect(2, 6, 12, 1, light(WOOD[2], 0.2)); rect(1, 9, 14, 1, shade(GOLD, 0.25)); rect(7, 8, 2, 4, GOLD); pt(7, 10, shade(GOLD, 0.4));
      if (open) { rect(2, 3, 12, 3, WOOD[1]); rect(2, 3, 12, 1, WOOD[2]); rect(3, 6, 10, 2, hex('#2a1a10')); for (let i = 0; i < 4; i++) pt(4 + i * 2, 6 + (i % 2), i % 2 ? GOLD : hex('#fff2a0')); }
      for (const [x, y] of [[1, 5], [14, 5], [1, 15], [14, 15]]) pt(x, y, OUT);
    } else if (name === 'torch') {
      rect(7, 6, 2, 8, WOOD[1]); rect(7, 6, 1, 8, WOOD[2]); rect(6, 5, 4, 2, hex('#6a6a78')); rect(6, 14, 4, 1, shade(WOOD[0], 0.3));
      const f = frame % 2, fl = hex('#ff9a3a'), fy = hex('#ffe27a');
      for (const [x, y] of [[7, 3 - f], [8, 3 - f], [7, 4], [8, 4], [6, 4], [9, 4], [7, 2 - f]]) pt(x, y, fl); pt(7, 4, fy); pt(8, 4, fy); pt(7, 3 - f, fy); if (f) pt(8, 1, fl);
    } else if (name === 'sign') {
      rect(7, 8, 2, 7, WOOD[0]); rect(2, 3, 12, 6, WOOD[1]); rect(2, 3, 12, 1, WOOD[2]); rect(2, 8, 12, 1, WOOD[0]); for (let i = 0; i < 3; i++) rect(4, 5 + i * 1, 8 - i * 2, 1, WOOD[0]);
    } else if (name === 'barrel') {
      for (let y = 2; y < 15; y++) { const w = 5 + Math.round(Math.sin((y - 2) / 12 * Math.PI) * 2); rect(8 - w, y, w * 2, 1, WOOD[1]); pt(8 - w, y, WOOD[2]); pt(7 + w, y, WOOD[0]); }
      rect(3, 5, 10, 1, hex('#6a6a78')); rect(3, 11, 10, 1, hex('#6a6a78')); rect(5, 2, 6, 1, WOOD[2]);
    } else if (name === 'crate') {
      rect(2, 3, 12, 12, WOOD[1]); rect(2, 3, 12, 2, WOOD[2]); rect(2, 13, 12, 2, WOOD[0]); rect(2, 3, 2, 12, WOOD[0]); rect(12, 3, 2, 12, WOOD[0]);
      for (let i = 0; i < 10; i++) { pt(3 + i, 4 + i, WOOD[0]); pt(12 - i, 4 + i, WOOD[0]); }
    } else if (name === 'flower') {
      for (let i = 0; i < 3; i++) { const x = 3 + Math.floor(r(i, 1) * 10), y = 6 + Math.floor(r(i, 2) * 7), col = th.flower[Math.floor(r(i, 3) * 3)]; pt(x, y + 1, th.leaf[0]); pt(x, y + 2, th.leaf[0]); pt(x, y, col); if (r(i, 4) > .4) pt(x + (r(i, 5) > .5 ? 1 : -1), y, col); } // b68: 십자 반짝임 모양을 줄이고 줄기+꽃잎 형태로
    } else if (name === 'stairs') {
      for (let i = 0; i < 4; i++) { rect(2 + i, 2 + i * 3, 12 - i * 2, 3, i % 2 ? th.stone[1] : th.stone[0]); rect(2 + i, 4 + i * 3, 12 - i * 2, 1, shade(th.stone[0], 0.5)); } for (let i = 0; i < 4; i++) { rect(2 + i, 2 + i * 3, 12 - i * 2, 1, light(th.stone[2], 0.2)); }
      rect(0, 14, 16, 2, shade(th.stone[0], 0.6));
    } else if (name === 'door') {
      rect(3, 1, 10, 15, WOOD[1]); rect(3, 1, 10, 1, WOOD[2]); rect(3, 1, 1, 15, WOOD[0]); rect(12, 1, 1, 15, WOOD[0]); rect(7, 1, 2, 15, WOOD[0]); pt(10, 9, GOLD); rect(2, 0, 12, 1, shade(WOOD[0], 0.3));
    } else if (name === 'well') {
      rect(3, 8, 10, 7, th.stone[1]); rect(3, 8, 10, 1, th.stone[2]); rect(3, 14, 10, 1, th.stone[0]); rect(5, 9, 6, 3, th.water[0]); rect(5, 9, 6, 1, th.water[2]); rect(3, 3, 1, 6, WOOD[0]); rect(12, 3, 1, 6, WOOD[0]); rect(2, 2, 12, 2, th.roof[1]); rect(2, 2, 12, 1, th.roof[2]);
    } else if (name === 'house') {
      const w = 48, hgt = 48, wallC = variant % 3 === 0 ? hex('#e6d6b0') : variant % 3 === 1 ? hex('#cfd8e6') : hex('#e8c8b8'), roof = variant % 2 ? th.roof : [th.roof[1], th.roof[0], th.roof[2]];
      rect(4, 22, 40, 24, wallC); rect(4, 22, 40, 1, light(wallC, 0.3)); rect(4, 44, 40, 2, shade(wallC, 0.3)); rect(42, 22, 2, 24, shade(wallC, 0.2));
      for (let x = 6; x < 44; x += 6) rect(x, 23, 1, 21, shade(wallC, 0.08));
      // roof
      for (let y = 4; y < 24; y++) { const inset = Math.max(0, Math.floor((24 - y) * 0.55)); for (let x = 1 + inset; x < 47 - inset; x++) { const row = (y % 4 === 3), col = row ? roof[0] : ((x + (Math.floor(y / 4) % 2) * 3) % 6 === 5 ? roof[0] : (y % 4 === 0 ? roof[2] : roof[1])); pt(x, y, col); } }
      rect(2, 22, 44, 2, shade(roof[0], 0.3));
      // chimney
      rect(34, 3, 5, 9, th.stone[1]); rect(34, 3, 5, 1, th.stone[2]); rect(38, 3, 1, 9, th.stone[0]);
      // door + windows
      rect(20, 30, 8, 16, WOOD[0]); rect(21, 31, 6, 15, WOOD[1]); rect(23, 31, 2, 15, WOOD[0]); pt(26, 39, GOLD); rect(19, 29, 10, 1, shade(WOOD[0], 0.3));
      for (const wx of [8, 33]) { rect(wx, 30, 7, 7, WOOD[0]); rect(wx + 1, 31, 5, 5, hex('#9fd8ff')); rect(wx + 1, 31, 5, 1, hex('#e8f6ff')); rect(wx + 3, 31, 1, 5, WOOD[0]); rect(wx + 1, 33, 5, 1, WOOD[0]); }
      rect(18, 46, 12, 2, th.stone[1]);
    }
    c.outline && (name !== 'flower' && name !== 'stairs' ? outlineCanvas(c) : 0);
    return c;
  }
  function outlineCanvas(c) { const add = []; for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) { if (c.get(x, y) !== -1) continue; const n = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => c.get(x + a, y + b)).filter((v) => v !== -1); if (n.length) add.push([x, y, mix(n[0], 0x100818, 0.78)]); } for (const [x, y, v] of add) c.set(x, y, v); }

  // ---------- maps ----------
  const idx = (m, x, y) => y * m.w + x, inb = (m, x, y) => x >= 0 && y >= 0 && x < m.w && y < m.h;
  function newMap(w, h, kind, theme, seed) { return { w, h, tile: T, kind, theme, seed, ground: new Array(w * h).fill('grass'), props: [], solid: new Uint8Array(w * h), spawn: { x: 1, y: 1 }, exits: [], meta: {} }; }
  const WALKABLE_GROUND = (m, x, y) => m.ground[idx(m, x, y)] !== 'water' && m.ground[idx(m, x, y)] !== 'wall';
  function rebuildSolid(m) {
    m.solid.fill(0);
    for (let i = 0; i < m.ground.length; i++) if (m.ground[i] === 'water' || m.ground[i] === 'wall') m.solid[i] = 1;
    for (const p of m.props) { const meta = PROPS[p.type]; for (const [dx, dy] of meta.solid) { const x = p.x + dx, y = p.y + dy; if (inb(m, x, y)) m.solid[idx(m, x, y)] = 1; } }
    for (const e of m.exits) if (inb(m, e.x, e.y)) m.solid[idx(m, e.x, e.y)] = 0;
    m.solid[idx(m, m.spawn.x, m.spawn.y)] = 0;
  }
  const propAt = (m, x, y) => m.props.find((p) => PROPS[p.type].solid.some(([dx, dy]) => p.x + dx === x && p.y + dy === y));
  const occupied = (m, x, y) => !!propAt(m, x, y) || m.exits.some((e) => e.x === x && e.y === y) || (m.spawn.x === x && m.spawn.y === y);

  function generateField(w = 40, h = 30, seed = 1, opt = {}) {
    const theme = opt.theme || 'meadow', m = newMap(w, h, 'field', theme, seed), R = rng(seed), nz = valueNoise(seed), nz2 = valueNoise(seed + 99), nz3 = valueNoise(seed + 7);
    const ef = (x, y) => fbm(nz, x / 7, y / 7, 3), ff = (x, y) => fbm(nz2, x / 5, y / 5, 3);
    // terrain
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const e = ef(x, y); let k = 'grass';
      if (e < 0.32) k = 'water'; else if (fbm(nz3, x / 4, y / 4, 2) > 0.66) k = 'dirt';
      m.ground[idx(m, x, y)] = k;
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (m.ground[idx(m, x, y)] !== 'water') for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (inb(m, x + dx, y + dy) && m.ground[idx(m, x + dx, y + dy)] === 'water' && hash(x, y, seed) < 0.9) { m.ground[idx(m, x, y)] = 'sand'; break; }
    // road from the left edge to the right edge with wobble
    let ry = 4 + Math.floor(R() * (h - 8)); const road = [];
    for (let x = 0; x < w; x++) { road.push([x, ry]); if (R() < 0.35) { ry += R() < 0.5 ? -1 : 1; ry = Math.max(3, Math.min(h - 4, ry)); road.push([x, ry]); } }
    for (const [x, y] of road) { m.ground[idx(m, x, y)] = 'path'; if (opt.wide) m.ground[idx(m, x, Math.min(h - 1, y + 1))] = 'path'; }
    const roadSet = new Set(road.map(([x, y]) => x + ',' + y));
    const nearRoad = (x, y, d) => { for (let j = -d; j <= d; j++) for (let i = -d; i <= d; i++) if (roadSet.has((x + i) + ',' + (y + j))) return true; return false; };
    m.spawn = { x: road[0][0], y: road[0][1] }; const last = road[road.length - 1]; m.exits.push({ x: last[0], y: last[1], type: 'exit' });
    // houses
    const nh = opt.houses ?? (2 + Math.floor(R() * 2));
    for (let t = 0, placed = 0; t < 200 && placed < nh; t++) {
      const x = 2 + Math.floor(R() * (w - 6)), y = 2 + Math.floor(R() * (h - 7)); let ok = true;
      for (let j = -1; j <= 3 && ok; j++) for (let i = -1; i <= 3 && ok; i++) { const gx = x + i, gy = y + j; if (!inb(m, gx, gy)) { ok = false; break; } const k = m.ground[idx(m, gx, gy)]; if ((i >= 0 && i <= 2 && j >= 0 && j <= 2) && (k === 'water' || k === 'path' || k === 'sand')) ok = false; if (m.props.some((p) => Math.abs(p.x - gx) < 3 && Math.abs(p.y - gy) < 3 && p.type === 'house')) ok = false; }
      if (!ok || !nearRoad(x + 1, y + 2, 7)) continue;
      m.props.push({ type: 'house', x, y, variant: Math.floor(R() * 6) }); m.exits.push({ x: x + 1, y: y + 2, type: 'door' });
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if (m.ground[idx(m, x + i, y + j)] !== 'dirt') m.ground[idx(m, x + i, y + j)] = 'grass';
      // stone path from the door to the road
      const ry0 = road.find(([rx]) => rx === x + 1)[1], setP = (px, py) => { if (inb(m, px, py) && m.ground[idx(m, px, py)] !== 'path') m.ground[idx(m, px, py)] = 'path'; };
      if (ry0 > y + 2) { for (let yy = y + 3; yy <= ry0; yy++) setP(x + 1, yy); }
      else { setP(x + 1, y + 3); setP(x, y + 3); setP(x - 1, y + 3); const ry1 = (road.find(([rx]) => rx === x - 1) || [0, ry0])[1]; for (let yy = y + 3; yy >= ry1; yy--) setP(x - 1, yy); }
      placed++;
    }
    // forest, bushes, rocks, flowers
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const k = m.ground[idx(m, x, y)]; if ((k !== 'grass' && k !== 'dirt') || occupied(m, x, y) || nearRoad(x, y, 1)) continue;
      if (m.props.some((p) => p.type === 'house' && x >= p.x - 1 && x <= p.x + 3 && y >= p.y - 1 && y <= p.y + 3)) continue;
      const f = ff(x, y), rr = hash(x, y, seed + 3);
      if (k === 'grass' && f > 0.57 && rr < 0.78 && y >= 1) m.props.push({ type: 'tree', x, y, variant: Math.floor(hash(x, y, 5) * 4) });
      else if (k === 'grass' && rr > 0.95) m.props.push({ type: 'bush', x, y, variant: Math.floor(hash(x, y, 6) * 4) });
      else if (rr < 0.012) m.props.push({ type: 'rock', x, y, variant: 0 });
      else if (k === 'grass' && rr > 0.9 && rr < 0.918) m.props.push({ type: 'flower', x, y, variant: Math.floor(hash(x, y, 7) * 4) });
    }
    // chests, torches by houses, sign at the start, well
    const free = (x, y) => inb(m, x, y) && ['grass', 'dirt', 'sand'].includes(m.ground[idx(m, x, y)]) && !occupied(m, x, y);
    for (let t = 0, c = 0, nc = opt.chests ?? 3; t < 300 && c < nc; t++) { const x = 1 + Math.floor(R() * (w - 2)), y = 1 + Math.floor(R() * (h - 2)); if (free(x, y) && !nearRoad(x, y, 0)) { m.props.push({ type: 'chest', x, y, variant: 0 }); c++; } }
    for (const p of m.props.filter((q) => q.type === 'house')) { for (const dx of [-1, 3]) if (free(p.x + dx, p.y + 2)) m.props.push({ type: 'torch', x: p.x + dx, y: p.y + 2, variant: 0 }); }
    if (free(m.spawn.x + 2, m.spawn.y - 1)) m.props.push({ type: 'sign', x: m.spawn.x + 2, y: m.spawn.y - 1, variant: 0 });
    for (let t = 0; t < 60; t++) { const x = 2 + Math.floor(R() * (w - 4)), y = 2 + Math.floor(R() * (h - 4)); if (free(x, y) && nearRoad(x, y, 3) && !nearRoad(x, y, 1)) { m.props.push({ type: 'well', x, y, variant: 0 }); break; } }
    rebuildSolid(m); return m;
  }

  function generateDungeon(w = 40, h = 30, seed = 1, opt = {}) {
    const theme = opt.theme || 'cave', m = newMap(w, h, 'dungeon', theme, seed), R = rng(seed);
    m.ground.fill('wall'); const rooms = [];
    const carve = (x, y) => { if (x > 0 && y > 0 && x < w - 1 && y < h - 1) m.ground[idx(m, x, y)] = 'floor'; };
    for (let t = 0; t < 80 && rooms.length < (opt.rooms ?? 9); t++) {
      const rw = 4 + Math.floor(R() * 6), rh = 4 + Math.floor(R() * 4), x = 2 + Math.floor(R() * (w - rw - 4)), y = 2 + Math.floor(R() * (h - rh - 4));
      if (rooms.some((o) => x < o.x + o.w + 2 && x + rw + 2 > o.x && y < o.y + o.h + 2 && y + rh + 2 > o.y)) continue;
      rooms.push({ x, y, w: rw, h: rh, cx: x + (rw >> 1), cy: y + (rh >> 1) });
      for (let j = 0; j < rh; j++) for (let i = 0; i < rw; i++) carve(x + i, y + j);
    }
    const order = rooms.slice().sort((a, b) => a.cx - b.cx);
    const link = (a, b) => { let x = a.cx, y = a.cy; const hf = R() < 0.5; if (hf) { while (x !== b.cx) { carve(x, y); x += Math.sign(b.cx - x); } while (y !== b.cy) { carve(x, y); y += Math.sign(b.cy - y); } } else { while (y !== b.cy) { carve(x, y); y += Math.sign(b.cy - y); } while (x !== b.cx) { carve(x, y); x += Math.sign(b.cx - x); } } carve(x, y); };
    for (let i = 1; i < order.length; i++) link(order[i - 1], order[i]);
    if (order.length > 3) link(order[0], order[order.length - 1 - Math.floor(R() * 2)]);
    if (opt.wideCorridors) for (let i = 0; i < w * h; i++) { /* reserved */ }
    m.spawn = { x: order[0].cx, y: order[0].cy }; const lastR = order[order.length - 1]; m.exits.push({ x: lastR.cx, y: lastR.cy, type: 'exit' }); m.props.push({ type: 'stairs', x: lastR.cx, y: lastR.cy, variant: 0 });
    const isFloor = (x, y) => inb(m, x, y) && m.ground[idx(m, x, y)] === 'floor';
    // torches on north-facing walls, chests/barrels/crates in rooms
    for (const r of rooms) for (let i = 1; i < r.w - 1; i += 3) if (isFloor(r.x + i, r.y) && !isFloor(r.x + i, r.y - 1)) m.props.push({ type: 'torch', x: r.x + i, y: r.y - 1, variant: 0 });
    for (const r of rooms.slice(1)) {
      if (r !== lastR && R() < 0.85) { const x = r.x + r.w - 1, y = r.y + r.h - 1; if (!occupied(m, x, y)) m.props.push({ type: 'chest', x, y, variant: 0 }); }
      for (let k = 0; k < 2; k++) { const x = r.x + Math.floor(R() * r.w), y = r.y + r.h - 1; if (isFloor(x, y) && !occupied(m, x, y) && (x !== r.cx || y !== r.cy) && R() < 0.6) m.props.push({ type: R() < 0.5 ? 'barrel' : 'crate', x, y, variant: 0 }); }
    }
    if (opt.water !== false && R() < 0.5 && rooms.length > 3) { const r = rooms[1 + Math.floor(R() * (rooms.length - 2))]; for (let j = 1; j < r.h - 1; j++) for (let i = 1; i < r.w - 1; i++) if (!(r.x + i === r.cx && r.y + j === r.cy) && R() < 0.65 && !occupied(m, r.x + i, r.y + j)) m.ground[idx(m, r.x + i, r.y + j)] = 'water'; }
    m.meta.rooms = rooms; rebuildSolid(m); return m;
  }

  // ---------- validator, repair, ASCII ----------
  function targets(m) {
    const t = []; for (const e of m.exits) t.push({ x: e.x, y: e.y, type: e.type });
    for (const p of m.props) if (p.type === 'chest') t.push({ x: p.x, y: p.y, type: 'chest', adjacent: true });
    return t;
  }
  function bfs(m, sx, sy) {
    const dist = new Int32Array(m.w * m.h).fill(-1), q = [[sx, sy]]; dist[idx(m, sx, sy)] = 0;
    for (let h = 0; h < q.length; h++) { const [x, y] = q[h]; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (!inb(m, nx, ny) || dist[idx(m, nx, ny)] !== -1 || m.solid[idx(m, nx, ny)]) continue; dist[idx(m, nx, ny)] = dist[idx(m, x, y)] + 1; q.push([nx, ny]); } }
    return dist;
  }
  function validateMap(m) {
    rebuildSolid(m); const issues = [];
    if (m.solid[idx(m, m.spawn.x, m.spawn.y)]) issues.push({ type: 'spawn-blocked' });
    const dist = bfs(m, m.spawn.x, m.spawn.y); let reach = 0, walk = 0; for (let i = 0; i < dist.length; i++) { if (!m.solid[i]) walk++; if (dist[i] >= 0) reach++; }
    const unreachable = [];
    for (const t of targets(m)) {
      let ok = false; if (t.adjacent) { for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (inb(m, t.x + dx, t.y + dy) && dist[idx(m, t.x + dx, t.y + dy)] >= 0) ok = true; } else ok = dist[idx(m, t.x, t.y)] >= 0;
      if (!ok) unreachable.push(t);
    }
    for (const t of unreachable) issues.push({ type: 'unreachable', target: t });
    if (m.exits.filter((e) => e.type === 'exit').every((e) => e.x === m.spawn.x && e.y === m.spawn.y)) issues.push({ type: 'exit-on-spawn' });
    if (walk < m.w * m.h * 0.12) issues.push({ type: 'too-little-walkable-space' });
    return { ok: issues.length === 0, issues, reachable: reach, walkable: walk, unreachable };
  }
  // carve a corridor from the reachable region to each unreachable target (cheapest cost; walls cost more, props removed)
  function repairMap(m, maxIter = 40) {
    const log = [];
    for (let iter = 0; iter < maxIter; iter++) {
      const v = validateMap(m); if (v.ok) return { ok: true, log };
      const t = v.unreachable[0]; if (!t) { if (v.issues.some((i) => i.type === 'spawn-blocked')) { m.solid[idx(m, m.spawn.x, m.spawn.y)] = 0; continue; } return { ok: false, log, issues: v.issues }; }
      const dist = bfs(m, m.spawn.x, m.spawn.y), cost = new Float64Array(m.w * m.h).fill(Infinity), prev = new Int32Array(m.w * m.h).fill(-1), pq = [];
      for (let i = 0; i < dist.length; i++) if (dist[i] >= 0) { cost[i] = 0; pq.push([0, i]); }
      const cellCost = (x, y) => { const i = idx(m, x, y); if (!m.solid[i]) return 1; if (m.ground[i] === 'wall') return 3; if (m.ground[i] === 'water') return 2; return 6; };
      while (pq.length) { pq.sort((a, b) => a[0] - b[0]); const [c0, cur] = pq.shift(); if (c0 > cost[cur]) continue; const x = cur % m.w, y = (cur / m.w) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (!inb(m, nx, ny) || nx < 1 && m.kind === 'dungeon' || ny < 1 && m.kind === 'dungeon' || (m.kind === 'dungeon' && (nx >= m.w - 1 || ny >= m.h - 1))) continue; const nc = c0 + cellCost(nx, ny); if (nc < cost[idx(m, nx, ny)]) { cost[idx(m, nx, ny)] = nc; prev[idx(m, nx, ny)] = cur; pq.push([nc, idx(m, nx, ny)]); } } }
      let goal = idx(m, t.x, t.y); if (t.adjacent) { let best = Infinity; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = t.x + dx, ny = t.y + dy; if (inb(m, nx, ny) && cost[idx(m, nx, ny)] < best) { best = cost[idx(m, nx, ny)]; goal = idx(m, nx, ny); } } }
      if (!isFinite(cost[goal])) return { ok: false, log, issues: v.issues };
      const floor = m.kind === 'dungeon' ? 'floor' : 'path'; let cur = goal, n = 0;
      while (cur !== -1 && cost[cur] > 0) { const x = cur % m.w, y = (cur / m.w) | 0; if (m.solid[cur]) { m.props = m.props.filter((p) => !PROPS[p.type].solid.some(([dx, dy]) => p.x + dx === x && p.y + dy === y) || p.type === 'house'); if (m.ground[cur] === 'wall' || m.ground[cur] === 'water') m.ground[cur] = floor; m.solid[cur] = 0; n++; } cur = prev[cur]; }
      rebuildSolid(m); if (propAt(m, goal % m.w, (goal / m.w) | 0) && !t.adjacent) { /* door cells etc. stay */ }
      log.push({ target: t, carved: n });
    }
    return { ok: validateMap(m).ok, log };
  }
  function generateValid(kind, w, h, seed, opt = {}) {
    const gen = kind === 'dungeon' ? generateDungeon : generateField; let m, attempts = 0, v;
    for (; attempts < (opt.retries ?? 8); attempts++) { m = gen(w, h, seed + attempts * 7919, opt); v = validateMap(m); if (v.ok) break; }
    m.meta.attempts = attempts + 1; m.meta.baseSeed = seed; m.meta.repaired = false;
    if (!v.ok) { const r = repairMap(m); m.meta.repaired = true; m.meta.repairLog = r.log; m.meta.valid = r.ok; } else m.meta.valid = true;
    return m;
  }
  function asciiMap(m, opt = {}) {
    const G = { grass: ' ', dirt: ',', water: '~', sand: ':', path: '=', wall: '#', floor: '.' }, P = { house: 'H', tree: 'T', bush: 'b', rock: 'o', chest: 'C', torch: 'i', sign: 's', barrel: 'B', crate: 'X', flower: '*', stairs: '>', door: '+', well: 'W' };
    const rows = []; const dist = opt.reach ? bfs(m, m.spawn.x, m.spawn.y) : null;
    for (let y = 0; y < m.h; y++) { let s = ''; for (let x = 0; x < m.w; x++) { let ch = G[m.ground[idx(m, x, y)]]; const p = propAt(m, x, y); if (p) ch = P[p.type]; for (const e of m.exits) if (e.x === x && e.y === y) ch = e.type === 'door' ? '+' : '>'; if (x === m.spawn.x && y === m.spawn.y) ch = '@'; if (dist && !m.solid[idx(m, x, y)] && dist[idx(m, x, y)] < 0) ch = '!'; s += ch; } rows.push(s); }
    return rows.join('\n');
  }

  // ---------- rendering + export ----------
  function renderMap(m, opt = {}) {
    const frame = opt.frame || 0, c = new Canvas(m.w * T, m.h * T), kindAt = (x, y) => (inb(m, x, y) ? m.ground[idx(m, x, y)] : null);
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
      const k = m.ground[idx(m, x, y)], mk = maskFor(k, kindAt, x, y), t = drawTile(k, m.theme, Math.floor(hash(x, y, m.seed) * 4), mk, frame);
      for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) { const v = t.get(i, j); if (v !== -1) c.set(x * T + i, y * T + j, v); }
    }
    const list = m.props.slice().sort((a, b) => a.y + PROPS[a.type].h - (b.y + PROPS[b.type].h));
    for (const p of list) {
      const meta = PROPS[p.type], img = drawProp(p.type, m.theme, p.variant || 0, p.type === 'torch' ? frame : opt.openChests && p.type === 'chest' ? 1 : 0);
      const ox = p.x * T, oy = (p.y + 1 - meta.h) * T; // props with h>1 grow upward from their base row; houses use top-left
      const yy = p.type === 'house' ? p.y * T : oy;
      for (let j = 0; j < img.h; j++) for (let i = 0; i < img.w; i++) { const v = img.get(i, j); if (v !== -1) c.set(ox + i, yy + j, v); }
    }
    if (opt.markers) { const mk = (x, y, col) => { for (let i = 0; i < T; i++) { c.set(x * T + i, y * T, col); c.set(x * T + i, y * T + T - 1, col); c.set(x * T, y * T + i, col); c.set(x * T + T - 1, y * T + i, col); } }; mk(m.spawn.x, m.spawn.y, 0x00ff66); for (const e of m.exits) mk(e.x, e.y, e.type === 'door' ? 0xffe27a : 0xff4a4a); }
    if (opt.lighting && m.kind === 'dungeon') { /* tools module handles lighting */ }
    return c;
  }
  function toJSON(m) {
    const ids = {}; KINDS.forEach((k, i) => (ids[k] = i));
    const solid = []; for (let y = 0; y < m.h; y++) { let row = ''; for (let x = 0; x < m.w; x++) row += m.solid[idx(m, x, y)] ? '1' : '0'; solid.push(row); }
    return { format: 'pixmerc-map/1', width: m.w, height: m.h, tileSize: m.tile, kind: m.kind, theme: m.theme, seed: m.seed, kinds: KINDS, ground: Array.from({ length: m.h }, (_, y) => m.ground.slice(y * m.w, y * m.w + m.w).map((k) => ids[k])), solid, props: m.props, spawn: m.spawn, exits: m.exits, meta: { attempts: m.meta.attempts, repaired: m.meta.repaired, valid: m.meta.valid } };
  }
  // tileset atlas: 4 variants of every kind + a 16-entry autotile strip per kind
  function tilesetAtlas(theme = 'meadow') {
    const cols = 16, rows = KINDS.length * 2, at = new Canvas(cols * T, rows * T), meta = { tile: T, theme, rows: {} };
    KINDS.forEach((k, r) => {
      meta.rows[k] = { variants: r * 2, autotile: r * 2 + 1, autotileMasks4: 'bit0=N,1=E,2=S,3=W (set = same kind)' };
      for (let v = 0; v < 4; v++) blit(at, drawTile(k, theme, v, 255), v * T, r * 2 * T);
      for (let i = 0; i < 16; i++) blit(at, drawTile(k, theme, 0, m4to8(i)), i * T, (r * 2 + 1) * T);
    });
    return { canvas: at, meta };
  }
  function propsAtlas(theme = 'meadow') {
    const names = Object.keys(PROPS), W = 7 * 48, at = new Canvas(W, 2 * 48 + 16 * 0 + 96), meta = { theme, items: {} }; let x = 0, y = 0;
    for (const n of names) for (let v = 0; v < (n === 'house' ? 3 : 1); v++) { const im = drawProp(n, theme, v * 1); if (x + im.w > W) { x = 0; y += 48; } if (y + im.h > at.h) continue; blit(at, im, x, y); meta.items[n + (v ? '_' + v : '')] = { x, y, w: im.w, h: im.h, footprint: PROPS[n].solid }; x += im.w; }
    return { canvas: at, meta };
  }
  function blit(dst, src, ox, oy) { for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) { const v = src.get(x, y); if (v !== -1) dst.set(ox + x, oy + y, v); } }

  const api = { T, THEMES, KINDS, KIND_KO, PROPS, drawTile, drawProp, maskFor, mask4, m4to8, generateField, generateDungeon, generateValid, validateMap, repairMap, asciiMap, renderMap, toJSON, tilesetAtlas, propsAtlas, valueNoise, fbm, hash, rebuildSolid, bfs };
  if (typeof module !== 'undefined') module.exports = api; else root.PixWorld = api;
})(this);
