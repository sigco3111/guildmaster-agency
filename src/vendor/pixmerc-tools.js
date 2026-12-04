// pixmerc-tools: small game-dev helpers written from scratch (MIT, sigco3111 2026).
// rng/noise, SFX+BGM synth, pixel font (Galmuri9 data, OFL), lighting, particles, game feel, minimap, dialogue.
(function (root) {
  'use strict';
  const PM = (typeof module !== 'undefined' && typeof require === 'function') ? require('./pixmerc.js') : root.PixMerc;
  const { Canvas } = PM;

  // ---------- 6c. seeded RNG + value noise ----------
  function rng(seed) { let s = (seed >>> 0) || 1; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const hash2 = (x, y, seed = 0) => { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 2147483647); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const sstep = (t) => t * t * (3 - 2 * t);
  function noise2(x, y, seed = 0) { const xi = Math.floor(x), yi = Math.floor(y), tx = sstep(x - xi), ty = sstep(y - yi); const a = hash2(xi, yi, seed), b = hash2(xi + 1, yi, seed), c = hash2(xi, yi + 1, seed), d = hash2(xi + 1, yi + 1, seed); return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty; }
  function fbm2(x, y, seed = 0, oct = 4) { let v = 0, a = 0.5, f = 1, n = 0; for (let i = 0; i < oct; i++) { v += a * noise2(x * f, y * f, seed + i * 17); n += a; a *= 0.5; f *= 2; } return v / n; }
  const R = {
    rng, hash2, noise2, fbm2,
    int: (r, a, b) => a + Math.floor(r() * (b - a + 1)), pick: (r, arr) => arr[Math.floor(r() * arr.length)],
    shuffle: (r, arr) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; },
    noiseCanvas(w, h, seed, scale = 8, pal = [0x1a1a2e, 0x3d3d6b, 0x7a7ab8, 0xe0e0ff]) { const c = new Canvas(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) c.set(x, y, pal[Math.min(pal.length - 1, Math.floor(fbm2(x / scale, y / scale, seed) * pal.length))]); return c; },
  };

  // ---------- 2. SFX / BGM synth (renders to Float32Array; playable through WebAudio, exportable as WAV) ----------
  const SR = 22050;
  const wave = { sine: (p) => Math.sin(p * 6.2831853), square: (p) => (p % 1 < 0.5 ? 1 : -1), pulse: (p) => (p % 1 < 0.25 ? 1 : -1), saw: (p) => 2 * (p % 1) - 1, tri: (p) => 4 * Math.abs((p % 1) - 0.5) - 1 };
  // preset = { w, f0, f1, dur, vol, a, d, vib?, noise?, arp? }
  const SFX = {
    jump: { w: 'square', f0: 260, f1: 620, dur: 0.18, vol: 0.4, a: 0.005, d: 0.14 },
    coin: { w: 'pulse', f0: 988, f1: 988, dur: 0.22, vol: 0.35, a: 0.002, d: 0.16, arp: [0, 0, 5, 5] },
    hit: { w: 'saw', f0: 180, f1: 60, dur: 0.16, vol: 0.5, a: 0.002, d: 0.12, noise: 0.5 },
    slash: { w: 'saw', f0: 900, f1: 200, dur: 0.14, vol: 0.4, a: 0.002, d: 0.12, noise: 0.8 },
    explosion: { w: 'saw', f0: 120, f1: 30, dur: 0.7, vol: 0.6, a: 0.005, d: 0.65, noise: 1 },
    laser: { w: 'square', f0: 1400, f1: 200, dur: 0.22, vol: 0.3, a: 0.002, d: 0.2 },
    powerup: { w: 'tri', f0: 330, f1: 330, dur: 0.45, vol: 0.45, a: 0.005, d: 0.4, arp: [0, 4, 7, 12, 16, 19] },
    heal: { w: 'sine', f0: 520, f1: 1040, dur: 0.5, vol: 0.4, a: 0.02, d: 0.45, vib: 6 },
    select: { w: 'square', f0: 700, f1: 700, dur: 0.07, vol: 0.28, a: 0.002, d: 0.06 },
    cancel: { w: 'square', f0: 400, f1: 250, dur: 0.1, vol: 0.28, a: 0.002, d: 0.09 },
    hurt: { w: 'saw', f0: 330, f1: 90, dur: 0.3, vol: 0.5, a: 0.002, d: 0.27, vib: 30 },
    magic: { w: 'sine', f0: 400, f1: 1600, dur: 0.5, vol: 0.35, a: 0.01, d: 0.45, vib: 14, noise: 0.15 },
    gun: { w: 'saw', f0: 240, f1: 50, dur: 0.2, vol: 0.55, a: 0.001, d: 0.18, noise: 0.9 },
  };
  function synth(p, seed = 1) {
    const r = rng(seed), n = Math.floor(SR * p.dur), out = new Float32Array(n), f = wave[p.w] || wave.square; let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / SR, u = i / n; let fr = p.f0 + (p.f1 - p.f0) * u;
      if (p.arp) fr = p.f0 * Math.pow(2, p.arp[Math.min(p.arp.length - 1, Math.floor(u * p.arp.length))] / 12);
      if (p.vib) fr *= 1 + 0.03 * Math.sin(t * p.vib * 6.2831853);
      ph += fr / SR; let s = f(ph); if (p.noise) s = s * (1 - p.noise) + (r() * 2 - 1) * p.noise;
      const env = Math.min(1, t / p.a) * Math.max(0, 1 - Math.max(0, t - p.a) / p.d);
      out[i] = s * env * p.vol;
    }
    return out;
  }
  const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  function noteFreq(tok) { const m = /^([A-G])([#b]?)(-?\d)$/.exec(tok); if (!m) return 0; const semi = NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (+m[3] + 1) * 12; return 440 * Math.pow(2, (semi - 69) / 12); }
  // song = { bpm, tracks:[{w, vol, pattern:"C4 E4 G4 - | ...", oct?:0}], loops }  tokens: note, '-' hold, '.' rest, '|' ignored, 'x' noise hit
  function renderSong(song, seed = 1) {
    const r = rng(seed), step = 60 / song.bpm / 2, tracks = song.tracks.map((t) => t.pattern.replace(/\|/g, ' ').trim().split(/\s+/));
    const steps = Math.max(...tracks.map((t) => t.length)), total = Math.floor(steps * step * SR * (song.loops || 1)), out = new Float32Array(total);
    song.tracks.forEach((tr, ti) => {
      const toks = tracks[ti], f = wave[tr.w] || wave.square; let i = 0;
      while (i < toks.length * (song.loops || 1)) {
        const tok = toks[i % toks.length]; let len = 1; while (toks[(i + len) % toks.length] === '-' && i + len < toks.length * (song.loops || 1) && (i + len) % toks.length !== 0) len++;
        const isN = tok === 'x', fr = isN ? 0 : noteFreq(tok) * Math.pow(2, tr.oct || 0);
        if (fr || isN) { const s0 = Math.floor(i * step * SR), n = Math.floor(len * step * SR * 0.96); let ph = 0;
          for (let k = 0; k < n && s0 + k < total; k++) { const t = k / SR; ph += fr / SR; const s = isN ? (r() * 2 - 1) : f(ph); const env = Math.min(1, t / 0.004) * Math.exp(-t * (isN ? 40 : tr.decay ?? 3)); out[s0 + k] += s * env * (tr.vol ?? 0.2); } }
        i += len;
      }
    });
    let pk = 0; for (const v of out) pk = Math.max(pk, Math.abs(v)); if (pk > 0.95) for (let i = 0; i < total; i++) out[i] /= pk / 0.95;
    return out;
  }
  const SONGS = {
    field: { bpm: 112, tracks: [{ w: 'pulse', vol: 0.16, pattern: 'E5 . G5 - A5 . G5 - | E5 . D5 - C5 . D5 - | E5 . G5 - A5 . B5 - | A5 - - - G5 - - -' }, { w: 'tri', vol: 0.28, decay: 1.5, pattern: 'A2 - - - E3 - - - | A2 - - - E3 - - - | F2 - - - C3 - - - | G2 - - - D3 - - -' }, { w: 'sine', vol: 0.1, pattern: 'C4 E4 A4 E4 | C4 E4 A4 E4 | C4 F4 A4 F4 | B3 D4 G4 D4' }] },
    battle: { bpm: 156, tracks: [{ w: 'saw', vol: 0.13, pattern: 'E4 E4 G4 E4 A4 E4 G4 E4 | D4 D4 F4 D4 G4 D4 F4 D4' }, { w: 'square', vol: 0.17, pattern: 'E3 - E3 - E3 - G3 - | D3 - D3 - D3 - F3 -' }, { w: 'pulse', vol: 0.12, pattern: 'E5 - - G5 - - A5 - | D5 - - F5 - - G5 -' }, { w: 'sine', vol: 0.3, pattern: 'x . . . x . . . | x . . x x . . .' }] },
    town: { bpm: 96, tracks: [{ w: 'tri', vol: 0.25, decay: 2, pattern: 'C5 - E5 - G5 - E5 - | F5 - A5 - G5 - E5 - | D5 - F5 - A5 - F5 - | G5 - - - - - - -' }, { w: 'sine', vol: 0.18, decay: 1.2, pattern: 'C3 - - - G3 - - - | F3 - - - C3 - - - | D3 - - - A3 - - - | G3 - - - D3 - - -' }] },
    dungeon: { bpm: 70, tracks: [{ w: 'tri', vol: 0.3, decay: 1, pattern: 'A2 - - - - - - - | F2 - - - - - - - | E2 - - - - - - - | E2 - - - - - - -' }, { w: 'sine', vol: 0.12, decay: 2, pattern: '. . . . E4 - - - | . . . . D4 - - - | . . . . C4 - - - | . . . . B3 - - -' }] },
  };
  function toWav(samples, sr = SR) {
    const n = samples.length, b = new Uint8Array(44 + n * 2), dv = new DataView(b.buffer), W = (o, s) => { for (let i = 0; i < s.length; i++) b[o + i] = s.charCodeAt(i); };
    W(0, 'RIFF'); dv.setUint32(4, 36 + n * 2, true); W(8, 'WAVEfmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true); dv.setUint32(24, sr, true); dv.setUint32(28, sr * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); W(36, 'data'); dv.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) dv.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i])) * 32767, true); return b;
  }
  function play(samples, ctx, loop = false) { ctx = ctx || new (root.AudioContext || root.webkitAudioContext)(); const buf = ctx.createBuffer(1, samples.length, SR); buf.getChannelData(0).set(samples); const src = ctx.createBufferSource(); src.buffer = buf; src.loop = loop; src.connect(ctx.destination); src.start(); return { ctx, src }; }
  const Audio = { SR, SFX, SONGS, synth, renderSong, noteFreq, toWav, play, sfx: (name, seed = 1) => synth(SFX[name], seed) };

  // ---------- 3. pixel font (Galmuri9 bitmap data, SIL OFL 1.1, (c) 2019-2025 Lee Minseo) ----------
  const Font = { glyphs: null, height: 9, ascent: 8 };
  function parseGlyphs(u8) {
    const g = new Map(); let o = 0; const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    while (o < u8.length) { const code = dv.getUint32(o), dw = u8[o + 4], w = u8[o + 5], h = u8[o + 6], x = dv.getInt8(o + 7), y = dv.getInt8(o + 8); o += 9; const bpr = (w + 7) >> 3, rows = []; for (let j = 0; j < h; j++) { rows.push(u8.subarray(o, o + bpr)); o += bpr; } g.set(code, { dw, w, h, x, y, rows }); }
    return g;
  }
  async function loadFont(b64) {
    const bin = typeof atob === 'function' ? Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)) : new Uint8Array(Buffer.from(b64, 'base64'));
    let raw;
    if (typeof DecompressionStream === 'function') { const ds = new Blob([bin]).stream().pipeThrough(new DecompressionStream('deflate')); raw = new Uint8Array(await new Response(ds).arrayBuffer()); }
    else raw = new Uint8Array(require('zlib').inflateSync(Buffer.from(bin)));
    Font.glyphs = parseGlyphs(raw); return Font;
  }
  const glyphOf = (ch) => Font.glyphs.get(ch.codePointAt(0)) || Font.glyphs.get(0x3f);
  function measure(str) { let w = 0; for (const ch of str) w += glyphOf(ch).dw; return w; }
  // draws onto a pixmerc Canvas. opt: {color, shadow, outline}. y is the top of the text line.
  function drawText(c, str, x, y, color = 0xffffff, opt = {}) {
    const put = (px, py, col) => c.set(px, py, col);
    const run = (ox, oy, col) => { let cx = x; for (const ch of str) { const g = glyphOf(ch); if (g.w) for (let j = 0; j < g.h; j++) { const row = g.rows[j]; for (let i = 0; i < g.w; i++) if (row[i >> 3] & (0x80 >> (i & 7))) put(cx + g.x + i + ox, y + Font.ascent - g.y - g.h + j + oy, col); } cx += g.dw; } return cx; };
    if (opt.outline != null) for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]]) run(dx, dy, opt.outline);
    if (opt.shadow != null) run(1, 1, opt.shadow);
    return run(0, 0, color);
  }
  function wrap(str, maxW) { const lines = []; for (const para of String(str).split('\n')) { let cur = ''; for (const ch of para) { if (measure(cur + ch) > maxW && cur) { lines.push(cur); cur = ch === ' ' ? '' : ch; } else cur += ch; } lines.push(cur); } return lines; }
  function textCanvas(str, color = 0xffffff, opt = {}) { const lines = opt.maxW ? wrap(str, opt.maxW) : String(str).split('\n'), lh = opt.lineH || 12, pad = opt.outline != null ? 1 : 0; const w = Math.max(1, ...lines.map(measure)) + 2 + pad * 2, c = new Canvas(w, lines.length * lh + 2 + pad * 2); lines.forEach((l, i) => drawText(c, l, 1 + pad, 1 + pad + i * lh, color, opt)); return c; }
  const Text = { Font, loadFont, measure, drawText, wrap, textCanvas };

  // ---------- 4. lighting + particles ----------
  // lightmap: darken a Canvas with ambient + additive point lights (soft stepped falloff, optional flicker)
  function applyLighting(c, lights, opt = {}) {
    const amb = opt.ambient ?? 0.25, tint = opt.tint ?? [20, 24, 60], levels = opt.levels ?? 5, t = opt.time || 0;
    const lm = new Float32Array(c.w * c.h).fill(amb);
    for (const L of lights) { const fl = L.flicker ? 1 + L.flicker * Math.sin(t * 9 + (L.x * 7.1)) * 0.5 + L.flicker * Math.sin(t * 23 + L.y) * 0.3 : 1, rad = L.r * fl, x0 = Math.max(0, Math.floor(L.x - rad)), x1 = Math.min(c.w - 1, Math.ceil(L.x + rad)), y0 = Math.max(0, Math.floor(L.y - rad)), y1 = Math.min(c.h - 1, Math.ceil(L.y + rad));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const d = Math.hypot(x - L.x, y - L.y) / rad; if (d < 1) { const v = (1 - d) * (1 - d) * (L.i ?? 1); lm[y * c.w + x] = Math.min(1.2, lm[y * c.w + x] + v); } } }
    for (let i = 0; i < c.px.length; i++) { const v = c.px[i]; if (v === -1) continue; let l = Math.min(1, lm[i]); l = Math.round(l * levels) / levels; let r = v >> 16 & 255, g = v >> 8 & 255, b = v & 255;
      const k = lm[i] > 1 ? lm[i] : 1; r = r * l + tint[0] * (1 - l); g = g * l + tint[1] * (1 - l); b = b * l + tint[2] * (1 - l); if (k > 1) { r = Math.min(255, r * k); g = Math.min(255, g * k); b = Math.min(255, b * k); } c.px[i] = (r << 16) | (g << 8) | b; }
    return c;
  }
  const PARTICLES = {
    fire: { rate: 40, life: [0.3, 0.7], vx: [-6, 6], vy: [-40, -20], g: -10, colors: [0xfff3a0, 0xffc933, 0xff7a1a, 0xc8321a, 0x5a2a2a], size: 1, spread: 2 },
    smoke: { rate: 12, life: [0.8, 1.6], vx: [-5, 5], vy: [-14, -6], g: -2, colors: [0x8a8a98, 0x6a6a78, 0x4a4a58], size: 2, spread: 2 },
    spark: { rate: 0, burst: 18, life: [0.2, 0.5], vx: [-60, 60], vy: [-70, 10], g: 120, colors: [0xffffff, 0xfff3a0, 0xffc933], size: 1, spread: 0 },
    explosion: { rate: 0, burst: 40, life: [0.3, 0.8], vx: [-80, 80], vy: [-80, 80], g: 20, colors: [0xffffff, 0xfff3a0, 0xff9a2a, 0xd8401a, 0x4a3a3a], size: 2, spread: 2 },
    heal: { rate: 16, life: [0.6, 1.1], vx: [-6, 6], vy: [-26, -14], g: -4, colors: [0xbaffc9, 0x6fe39a, 0xffffff], size: 1, spread: 8 },
    magic: { rate: 24, life: [0.5, 1], vx: [-14, 14], vy: [-20, 6], g: 0, colors: [0xe0b0ff, 0x9a6aff, 0x6ad8ff, 0xffffff], size: 1, spread: 6 },
    snow: { rate: 30, life: [2, 3.5], vx: [-8, 4], vy: [14, 26], g: 0, colors: [0xffffff, 0xdfe9ff], size: 1, spread: 64, area: true },
    rain: { rate: 80, life: [0.5, 0.8], vx: [-10, -10], vy: [110, 140], g: 0, colors: [0x7aa8e8, 0xa8c8f8], size: 1, spread: 64, area: true, streak: 3 },
    dust: { rate: 10, life: [0.3, 0.6], vx: [-14, 14], vy: [-10, -2], g: 10, colors: [0xc9b48a, 0xa8946a], size: 1, spread: 3 },
  };
  class Emitter {
    constructor(type, x, y, seed = 1) { this.p = typeof type === 'string' ? PARTICLES[type] : type; this.x = x; this.y = y; this.r = rng(seed); this.list = []; this.acc = 0; this.areaW = 64; if (this.p.burst) this.burst(this.p.burst); }
    burst(n) { for (let i = 0; i < n; i++) this.spawn(); }
    spawn() { const p = this.p, r = this.r, rg = (a) => a[0] + (a[1] - a[0]) * r(); const life = rg(p.life); this.list.push({ x: this.x + (p.area ? (r() - 0.5) * this.areaW * 2 : (r() - 0.5) * p.spread * 2), y: this.y + (p.area ? -this.areaW * 0.8 : (r() - 0.5) * p.spread * 0.5), vx: rg(p.vx), vy: rg(p.vy), life, max: life }); }
    update(dt) { const p = this.p; this.acc += p.rate * dt; while (this.acc >= 1) { this.acc -= 1; this.spawn(); } for (const q of this.list) { q.vy += p.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.life -= dt; } this.list = this.list.filter((q) => q.life > 0); }
    draw(c) { const p = this.p, n = p.colors.length; for (const q of this.list) { const u = 1 - q.life / q.max, col = p.colors[Math.min(n - 1, Math.floor(u * n))], s = p.size, x = Math.round(q.x), y = Math.round(q.y); if (p.streak) for (let k = 0; k < p.streak; k++) c.set(x + Math.round(-q.vx * 0.01 * k), y - k, col); else for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) c.set(x + i, y + j, col); } }
  }
  const Light = { applyLighting, PARTICLES, Emitter };

  // ---------- 5. game feel ----------
  class HitStop { constructor() { this.t = 0; } trigger(sec = 0.08) { this.t = Math.max(this.t, sec); } step(dt) { if (this.t > 0) { this.t -= dt; return 0; } return dt; } get active() { return this.t > 0; } }
  class Shake { constructor(seed = 1) { this.r = rng(seed); this.p = 0; this.dur = 0; this.t = 0; } trigger(power = 3, dur = 0.3) { this.p = power; this.dur = dur; this.t = dur; } update(dt) { this.t = Math.max(0, this.t - dt); const k = this.dur ? this.t / this.dur : 0; this.ox = Math.round((this.r() * 2 - 1) * this.p * k); this.oy = Math.round((this.r() * 2 - 1) * this.p * k); return [this.ox || 0, this.oy || 0]; } }
  class FloatText {
    constructor() { this.list = []; }
    add(str, x, y, o = {}) { this.list.push({ str: String(str), x, y, vy: o.crit ? -34 : -24, life: o.crit ? 1.0 : 0.8, max: o.crit ? 1.0 : 0.8, color: o.color ?? (o.heal ? 0x6fe39a : o.crit ? 0xffd23a : 0xffffff), crit: !!o.crit, t: 0 }); }
    update(dt) { for (const f of this.list) { f.t += dt; f.life -= dt; f.y += f.vy * dt; f.vy *= 0.9; } this.list = this.list.filter((f) => f.life > 0); }
    draw(c) { for (const f of this.list) { const pop = f.t < 0.12 ? -Math.round(Math.sin(f.t / 0.12 * 3.14) * 3) : 0; if (f.life < 0.2 && Math.floor(f.life * 40) % 2) continue; const w = measure(f.str); drawText(c, f.str, Math.round(f.x - w / 2), Math.round(f.y) + pop, f.color, { outline: 0x1a1018 }); } }
  }
  // screen transitions on a Canvas: t in 0..1 (0 = clear, 1 = fully covered). kinds: fade, wipe, circle, pixelate, blinds
  function transition(c, kind, t, color = 0x000000) {
    t = Math.max(0, Math.min(1, t)); const w = c.w, h = c.h;
    if (kind === 'pixelate') { const s = Math.max(1, Math.round(1 + t * 15)); for (let y = 0; y < h; y += s) for (let x = 0; x < w; x += s) { const v = c.get(Math.min(w - 1, x + (s >> 1)), Math.min(h - 1, y + (s >> 1))); for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) if (x + i < w && y + j < h) c.px[(y + j) * w + x + i] = v; } return c; }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let cover = false;
      if (kind === 'wipe') cover = x < t * w; else if (kind === 'circle') cover = Math.hypot(x + 0.5 - w / 2, y + 0.5 - h / 2) > (1 - t) * Math.hypot(w / 2, h / 2); else if (kind === 'blinds') cover = (y % 8) / 8 < t * 1.0 && ((y % 8) < t * 8);
      else { const d = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5][(y & 3) * 4 + (x & 3)] / 16; cover = d < t; } // fade (ordered dither)
      if (cover) c.px[y * w + x] = color;
    }
    return c;
  }
  const Feel = { HitStop, Shake, FloatText, transition };

  // ---------- 6a. minimap + 6b. dialogue UI ----------
  const MM = { grass: 0x4c9a3a, dirt: 0x8a6a3a, water: 0x3a78d8, sand: 0xd8c27a, path: 0x9a9aa8, wall: 0x2a2838, floor: 0x6a6a7a };
  function minimap(map, opt = {}) {
    const s = opt.scale || 2, c = new Canvas(map.w * s + 2, map.h * s + 2); c.rect(0, 0, c.w, c.h, 0x14101c); c.rect(1, 1, c.w - 2, c.h - 2, 0x14101c);
    for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) { const col = MM[map.ground[y * map.w + x]] ?? 0xff00ff; c.rect(1 + x * s, 1 + y * s, s, s, col); }
    for (const p of map.props || []) if (p.type === 'chest') c.rect(1 + p.x * s, 1 + p.y * s, s, s, 0xffd23a); else if (p.type === 'house') c.rect(1 + p.x * s, 1 + p.y * s, s * 2, s, 0xd8501a);
    const mark = (pt, col) => { if (pt) c.rect(Math.max(0, pt.x * s - 1), Math.max(0, pt.y * s - 1), s + 2, s + 2, col); };
    mark(map.spawn, 0x40ff80); for (const e of map.exits || []) mark(e, 0xff4060);
    if (opt.player) { const t = opt.time || 0; if (Math.floor(t * 4) % 2 === 0) c.rect(1 + opt.player.x * s - 1, 1 + opt.player.y * s - 1, s + 2, s + 2, 0xffffff); }
    for (let i = 0; i < c.w; i++) { c.set(i, 0, 0xe8b948); c.set(i, c.h - 1, 0xe8b948); } for (let j = 0; j < c.h; j++) { c.set(0, j, 0xe8b948); c.set(c.w - 1, j, 0xe8b948); }
    return c;
  }
  // speech bubble / dialogue box drawn from code. style: 'box' (RPG window) or 'bubble' (with tail)
  function bubble(str, opt = {}) {
    const maxW = opt.maxW || 120, lines = wrap(str, maxW), lh = 12, tw = Math.max(...lines.map(measure)), pad = 5, w = tw + pad * 2, h = lines.length * lh + pad * 2 - 2, tail = opt.style === 'bubble' ? 5 : 0;
    const c = new Canvas(w, h + tail), bg = opt.bg ?? 0xfdf6e3, bd = opt.border ?? 0x2a1d3a, hi = opt.hi ?? 0xffffff;
    const inside = (x, y) => x >= 0 && y >= 0 && x < w && y < h && !((x < 2 || x >= w - 2) && (y < 2 || y >= h - 2) && !(x === 1 || x === w - 2) === false && false);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const corner = (x < 2 || x >= w - 2) && (y < 2 || y >= h - 2) && !((x === 1 || x === w - 2) && (y === 1 || y === h - 2)); if (corner) continue; c.set(x, y, bg); }
    for (let x = 2; x < w - 2; x++) { c.set(x, 0, bd); c.set(x, h - 1, bd); } for (let y = 2; y < h - 2; y++) { c.set(0, y, bd); c.set(w - 1, y, bd); } for (const [x, y] of [[1, 1], [w - 2, 1], [1, h - 2], [w - 2, h - 2]]) c.set(x, y, bd);
    for (let x = 2; x < w - 2; x++) c.set(x, 1, hi);
    if (tail) { const tx = opt.tailX ?? Math.floor(w / 2) - 3; for (let k = 0; k < tail; k++) for (let i = 0; i < tail - k; i++) c.set(tx + i + (k >> 1), h + k - 1, i === 0 || i === tail - k - 1 ? bd : bg); }
    const shown = opt.chars == null ? Infinity : opt.chars; let n = 0;
    lines.forEach((l, i) => { let sub = ''; for (const ch of l) { if (n >= shown) break; sub += ch; n++; } drawText(c, sub, pad, pad - 1 + i * lh, opt.color ?? 0x2a1d3a); });
    c.chars = lines.join('').length; return c;
  }
  class Dialogue { constructor(lines, cps = 24) { this.lines = lines; this.i = 0; this.t = 0; this.cps = cps; } get text() { const l = this.lines[this.i]; return typeof l === 'string' ? l : l.text; } get speaker() { const l = this.lines[this.i]; return typeof l === 'string' ? '' : l.name || ''; }
    update(dt) { this.t += dt; } get shown() { return Math.floor(this.t * this.cps); } get done() { return this.shown >= this.text.replace(/\n/g, '').length; }
    advance() { if (!this.done) { this.t = 1e6; return true; } if (this.i < this.lines.length - 1) { this.i++; this.t = 0; return true; } return false; }
    draw(opt = {}) { return bubble(this.text, Object.assign({}, opt, { chars: this.shown })); } }
  const UI = { minimap, bubble, Dialogue };

  const api = { RNG: R, Audio, Text, Light, Feel, UI, version: '0.2.0' };
  if (typeof module !== 'undefined') module.exports = api; else root.PixTools = api;
})(typeof self !== 'undefined' ? self : this);
