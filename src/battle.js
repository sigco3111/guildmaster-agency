/* 교전 연출. 시뮬레이션이 정한 결과(events[].dmg, 품질, 쓰러진 사람)를 그대로 보여 주는 장면 계획과 그리기.
   직접 작성한 코드다. 스프라이트는 PixMerc 정면 시점만 쓰므로 좌우 반전과 이동으로 방향을 낸다. */
(function (root) {
  'use strict';
  const W = 384, H = 272, GROUND = 196;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function rng(seed) { let a = (seed >>> 0) || 1; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const QL = { great: ['대성공', '#7be39a'], ok: ['성공', '#f0c866'], poor: ['고전', '#e8a050'], fail: ['실패', '#e5645a'], surprise: ['기습', '#e8a050'] };
  const FIGHT_TYPES = { hunt: 1, escort: 1, rescue: 1 };

  // 적 이름으로 종족/모습을 고른다. 전용 몬스터 스프라이트가 없어 용병 모델의 변형을 쓴다.
  function enemyLook(name, i) {
    const n = String(name || '');
    const has = (...ws) => ws.some((w) => n.includes(w));
    let race = 'human', cls = 'warrior';
    if (has('늑대', '개', '멧돼지', '박쥐', '전갈', '거미', '슬라임')) { race = 'beast'; cls = 'rogue'; }
    else if (has('고블린', '트롤', '거인', '오크')) { race = 'orc'; cls = 'warrior'; }
    else if (has('해골', '미라', '마녀', '정령', '유령', '망령')) { race = 'horned'; cls = has('마녀', '정령') ? 'mage' : 'warrior'; }
    else if (has('산적', '도적')) { race = 'human'; cls = i % 2 ? 'rogue' : 'warrior'; }
    return { race, cls };
  }

  function stopsOf(plan) { return plan.stops; }
  function eff(plan, a, t) { let s = 0; for (const st of plan.stops) { if ((st.who === '*' || st.who === a.id) && t > st.at) s += Math.min(st.d, t - st.at); } return t - s; }

  // 장면 계획. ev: 시뮬 이벤트, party: 파티 용병 배열(id, job role), bonds: [[a,b,'friend'|'rival']]
  function plan(o) {
    const ev = o.ev, seed = (o.seed >>> 0) ^ Math.round(ev.at * 7), R = rng(seed);
    const members = o.members, roleOf = o.roleOf;
    const order = members.slice().sort((a, b) => (roleOf(a) === 'front' ? 1 : 0) - (roleOf(b) === 'front' ? 1 : 0));
    const np = order.length;
    const P = { kind: ev.kind, ev, stops: [], strikes: [], texts: [], actors: [], downIds: o.downIds || [], phase: ev.phase || '' };
    order.forEach((m, i) => P.actors.push({ id: 'p' + m.id, mid: m.id, side: 'p', slot: i, x: 160 - (np - 1 - i) * 30, y: GROUND + [0, 9, -8, 5][(np - 1 - i) % 4], m }));
    const ambush = ev.kind === 'surprise';
    const ne = ambush ? 2 + (R() < .5 ? 1 : 0) : clamp(np - 1 + (R() < .5 ? 1 : 0) + (o.rank >= 3 ? 1 : 0), 2, 4);
    const en = o.enemy || '적';
    for (let j = 0; j < ne; j++) { const mon = (o.mons && o.mons[j]) || null; const look = mon ? { race: mon.ov.race, cls: mon.cls } : enemyLook(en, j); P.actors.push({ id: 'e' + j, side: 'e', slot: j, x: 218 + j * 30 + (mon && mon.scale > 1 ? 14 : 0), y: GROUND + [0, 9, -8, 5][j % 4], look, mon, scale: mon ? mon.scale : 1, seedKey: seed + j * 31, hits: 2, hp: 2, dead: -1, flee: -1 }); }
    const es = P.actors.filter((a) => a.side === 'e'), ps = P.actors.filter((a) => a.side === 'p');
    P.q = ambush ? 'surprise' : ev.kind;
    if (ambush) { P.T = 3.2; P.texts.push({ t: .35, x: ps[ps.length - 1].x, y: ps[ps.length - 1].y - 46, s: '!', c: '#ffd23a', d: 1.2 }); es.forEach((e, j) => { e.enter = .5 + j * .18; }); return P; }
    const q = ev.kind, fail = q === 'fail', poor = q === 'poor';
    const fleeIdx = poor ? es.length - 1 : -1;
    // 아군 공격 순서
    es.forEach((e, j) => { const base = e.mon ? (e.mon.rank === 'boss' ? 4 : e.mon.rank === 'elite' ? 3 : 2) : 2; e.hp = e.hits = fail ? base + 1 : base; e.protect = fail || j === fleeIdx; });
    es.forEach((e) => { if (e.mon && e.mon.rank !== 'minion') P.texts.push({ t: .5, x: e.x, y: e.y - 40 * (e.scale || 1) - 6, s: (e.mon.champion ? '챔피언 ' : '') + (e.mon.title || e.mon.rankName), c: e.mon.rank === 'boss' ? '#ff9a6a' : '#e8c866', d: 1.6 }); });
    const budget = fail ? Math.max(3, Math.ceil(es.length * 1.5)) : es.reduce((a, e) => a + e.hits - (e.protect ? 1 : 0), 0);
    let t = .9, used = 0, ci = 0, coop = false, ragged = false;
    const friend = (a, b) => (o.bonds || []).some(([x, y, k]) => k === 'friend' && ((x === a && y === b) || (x === b && y === a)));
    const rival = (a, b) => (o.bonds || []).some(([x, y, k]) => k === 'rival' && ((x === a && y === b) || (x === b && y === a)));
    const alive = () => es.filter((e) => e.hp > 0 && !(e.protect && e.hp <= 1));
    const hit = (att, tg, tt, extra) => { tg.hp--; const kill = tg.hp <= 0; P.strikes.push(Object.assign({ t: tt, a: att, b: tg, dmg: 0, kill, enemyHit: true }, extra || {})); if (kill) { tg.dead = tt; } used++; };
    while (used < budget && alive().length) {
      const att = ps[ci % ps.length]; ci++;
      const tg = alive().sort((a, b) => (fail ? b.hp - a.hp : 0) || a.slot - b.slot)[0];
      hit(att, tg, t);
      let adv = .5;
      const mate = ps.find((p) => p !== att && friend(att.mid, p.mid));
      if (mate && !coop && tg.hp > 0 && used < budget) { coop = true; hit(mate, tg, t + .24, { coop: true }); P.texts.push({ t: t + .24, x: mate.x, y: mate.y - 44, s: '협공', c: '#7be39a', d: .9 }); adv = .75; }
      const foe = ps.find((p) => p !== att && rival(att.mid, p.mid));
      if (foe && !ragged && !fail) { ragged = true; P.strikes.push({ t: t + .3, a: foe, b: tg, miss: true }); P.texts.push({ t: t + .3, x: foe.x, y: foe.y - 44, s: '엇박자', c: '#e8a050', d: .9 }); adv = .8; }
      t += adv;
    }
    const lastKill = P.strikes.filter((s) => s.kill).reduce((m, s) => Math.max(m, s.t), 0);
    // 적 공격: ev.dmg를 그대로, 한 번에 최대 2명만(공격권)
    const dm = (ev.dmg || []).filter(([id]) => ps.some((p) => p.mid === id));
    const K = dm.length, endAt = fail ? t : Math.max(lastKill, 1.4);
    // 어그로: 아군이 때린 만큼 그 적의 위협 수치가 쌓인다. 맞은 적이 때린 아군에게 되갚는다(표적은 시뮬이 정한 대로)
    const threat = {}; P.strikes.forEach((s0) => { if (s0.enemyHit) { const k0 = s0.b.id; threat[k0] = threat[k0] || {}; threat[k0][s0.a.mid] = (threat[k0][s0.a.mid] || 0) + 1; } });
    // 공격권: 동시에 덤비는 적은 최대 2마리. 적이 셋 이상이면 간격을 좁혀 겹치게 한다
    const tok = root.GMMonster && root.GMMonster.attackToken ? root.GMMonster.attackToken(2) : { take: () => true };
    const lastUse = {}, gap = es.length >= 3 ? .32 : .95;
    dm.forEach(([id, d], k) => {
      let at = Math.min(1.3 + k * gap, endAt - .3 - .5 * (K - 1 - k)); at = Math.max(.8, at);
      const cand = es.filter((e) => e.dead < 0 || e.dead > at + .05);
      const pool = cand.length ? cand : es;
      // 유틸리티 점수: 위협 + 슬롯 순서 가산 - 방금 공격한 적 감점
      const score = (e) => ((threat[e.id] || {})[id] || 0) * 2 + (e.mon && e.mon.rank !== 'minion' ? .5 : 0) - (lastUse[e.id] !== undefined ? Math.max(0, 1.2 - (at - lastUse[e.id])) : 0) - ((k + e.slot) % es.length) * .01;
      const att = pool.slice().sort((a, b) => score(b) - score(a))[0];
      let guard = 0; while (!tok.take(at, .45, att.id) && guard++ < 30) at += .1;
      lastUse[att.id] = at;
      const tg = ps.find((p) => p.mid === id);
      P.strikes.push({ t: at, a: att, b: tg, dmg: d, enemyAtk: true });
    });
    P.strikes.sort((a, b) => a.t - b.t);
    const lastP = P.strikes.filter((s) => s.enemyHit && s.kill).sort((a, b) => b.t - a.t)[0];
    if (lastP) lastP.final = true;
    P.strikes.forEach((s) => { if (!s.miss) { P.stops.push({ who: s.a.id, at: s.t, d: .06 }); P.stops.push({ who: s.b.id, at: s.t, d: .06 }); } if (s.final) P.stops.push({ who: '*', at: s.t, d: q === 'great' ? .2 : .12 }); });
    const lastT = P.strikes.reduce((m, s) => Math.max(m, s.t), 0);
    P.end = lastT + .9; P.T = P.end + 1.3;
    if (poor) { es[fleeIdx].flee = P.end - .2; }
    if (fail) { P.retreat = P.end; }
    // 이름/피해 텍스트용: 쓰러진 시점
    P.downAt = {}; P.strikes.filter((s) => s.enemyAtk && P.downIds.includes(s.b.mid)).forEach((s) => { P.downAt[s.b.mid] = s.t; });
    ps.forEach((p) => { if (P.downIds.includes(p.mid) && P.downAt[p.mid] === undefined) P.downAt[p.mid] = P.end; });
    return P;
  }

  const dith = (x, y) => [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5][(y & 3) * 4 + (x & 3)] / 16;
  function blit(dst, src, x, y, o) {
    o = o || {}; x = Math.round(x); y = Math.round(y); const sw = src.w, k = o.scale || 1;
    for (let j = 0; j < src.h * k; j++) { const yy = y + j; if (yy < 0 || yy >= dst.h) continue; const sj = (j / k) | 0;
      for (let i = 0; i < sw * k; i++) { const si = (i / k) | 0; const v = src.px[sj * sw + (o.flip ? sw - 1 - si : si)]; if (v === -1) continue; const xx = x + i; if (xx < 0 || xx >= dst.w) continue;
        if (o.fade !== undefined && dith(xx, yy) < o.fade) continue; dst.px[yy * dst.w + xx] = o.flash ? 0xffffff : (o.tint && ((xx + yy) & 3) === 0 ? o.tint : v); } }
  }
  function shadow(dst, x, y, w, col) { x = Math.round(x); y = Math.round(y); for (let i = -w; i <= w; i++) for (let j = -1; j <= 1; j++) { if (Math.abs(i) * 3 > w * 3 - (j ? w * 1.3 : 0) + 2) continue; const xx = x + i, yy = y + j; if (xx < 0 || yy < 0 || xx >= dst.w || yy >= dst.h) continue; if ((xx + yy) & 1) continue; dst.px[yy * dst.w + xx] = col || 0x16110d; } }
  function px(c, x, y, v) { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < c.w && y < c.h) c.px[y * c.w + x] = v; }

  // 보이드: 목표 위치(슬롯) 주위로 천천히 떠돌고(응집), 이웃과 18px보다 가까우면 밀어낸다(분리), 최대 5px
  function drift(a, te) { return [Math.sin(te * .9 + a.slot * 2.1) * 3.2, Math.sin(te * .7 + a.slot * 1.3) * 1.6]; }
  function boidOff(a, es, te) {
    const d = drift(a, te); let ox = d[0], oy = d[1];
    es.forEach((b) => { if (b === a || b.hide) return; const e2 = drift(b, te), dx = (a.x + d[0]) - (b.x + e2[0]), dy = (a.y + d[1]) - (b.y + e2[1]), dist = Math.hypot(dx, dy) || .01; if (dist < 18) { const f = (18 - dist) / 18 * 2.5; ox += dx / dist * f; oy += dy / dist * f * .5; } });
    return [clamp(ox, -5, 5), clamp(oy, -3, 3)];
  }
  // 한 사람의 상태 계산 후 그린다. h: {sprite(actor, anim, frame) -> Canvas, frames(actor, anim) -> n}
  function draw(c, P, t, h) {
    const labels = [], ps = P.actors.filter((a) => a.side === 'p'), es = P.actors.filter((a) => a.side === 'e');
    const gt = eff(P, { id: '*' }, t);
    const st = [];
    const q = P.q;
    P.actors.forEach((a) => {
      const te = eff(P, a, t);
      let x = a.x, y = a.y, anim = 'idle', frame = 0, flash = false, fade, flip = a.side === 'e', hide = false, ox = 0;
      const n = (an) => h.frames(a, an) || 1;
      anim = 'idle'; frame = Math.floor(te * 3) % n('idle');
      if (P.q === 'surprise') {
        if (a.side === 'e') { const k = clamp((te - a.enter) / .55, 0, 1); if (te < a.enter) hide = true; x = a.x + (1 - k) * 140; if (k < 1) { anim = 'run'; frame = Math.floor(te * 9) % n('run'); } }
        else { anim = te > .45 ? 'guard' : 'idle'; frame = Math.floor(te * 3) % n(anim); }
      } else {
        // 입장: 적은 오른쪽에서 달려 들어온다
        if (a.side === 'e') { const k = clamp(te / .7, 0, 1); x = a.x + (1 - k) * 90; if (k < 1) { anim = 'run'; frame = Math.floor(te * 9) % n('run'); } }
        // 무리 움직임(보이드식): 적은 제자리에서 천천히 흔들리되 이웃과 너무 붙으면 서로 밀어낸다. 시간만의 함수라 같은 시각엔 같은 모양
        if (a.side === 'e' && te >= .7) { const o2 = boidOff(a, es, te); x += o2[0]; y += o2[1]; }
        // 공격/피격
        P.strikes.forEach((s) => {
          if (s.a === a) {
            const ts = eff(P, a, s.t), p = (te - (ts - .2)) / .56;
            if (p >= 0 && p <= 1) {
              const reach = s.b.x - a.x + (a.side === 'p' ? -(18) : 18);
              const d = p < .36 ? p / .36 : 1 - (p - .36) / .64; const e2 = d * d * (3 - 2 * d);
              ox += reach * e2; anim = s.miss ? 'dodge' : (p > .2 && p < .7 ? 'attack' : 'attack'); const nn = n('attack'); frame = s.miss ? 0 : clamp(Math.floor(p * 1.1 * nn), 0, nn - 1);
            }
          }
          if (s.b === a && !s.miss) {
            const tsb = eff(P, a, s.t), age = te - tsb;
            if (age >= 0 && age < .42) { if (a.side === 'p' || a.hp > 0 || true) { anim = 'hit'; frame = clamp(Math.floor(age * 12), 0, n('hit') - 1); } flash = age < .07; const kb = (a.side === 'p' ? -1 : 1) * 6 * Math.max(0, 1 - age / .3); ox += kb * (s.final ? 1.8 : 1); }
          }
        });
        // 적 쓰러짐/도주
        if (a.side === 'e') {
          if (a.dead >= 0 && t > a.dead + .05) { const age = eff(P, a, t) - eff(P, a, a.dead + .05); const nn = n('down'); anim = 'down'; frame = clamp(Math.floor(age * 7), 0, nn - 1); const f = clamp((age - .55) / .55, 0, 1); if (f > 0) fade = f; if (f >= 1) hide = true; ox += Math.min(10, age * 40); }
          if (a.flee >= 0 && t > a.flee) { const age = t - a.flee; anim = 'run'; frame = Math.floor(age * 9) % n('run'); ox += age * 110; fade = clamp((age - .5) / .5, 0, 1); if (age > 1) hide = true; flip = false; }
        } else {
          const da = P.downAt[a.mid];
          if (da !== undefined && t > da + .3) { const age = t - da - .3; anim = 'down'; frame = clamp(Math.floor(age * 7), 0, n('down') - 1); }
          else if (t > P.end) {
            const age = t - P.end;
            if (q === 'fail' && da === undefined) { anim = 'walk'; frame = Math.floor(age * 7) % n('walk'); ox -= age * 38; fade = clamp((age - .6) / .7, 0, 1); if (age > 1.4) hide = true; }
            else if (q === 'poor') { anim = 'idle'; ox -= Math.min(10, age * 30); frame = Math.floor(age * 3) % n('idle'); }
            else if (q !== 'fail') { anim = age > .15 ? 'victory' : 'idle'; frame = Math.floor((age - .15) * 5) % n('victory'); }
          }
        }
        if (a.side === 'e' && q === 'fail' && t > P.end && a.dead < 0) { anim = 'idle'; frame = Math.floor(t * 3) % n('idle'); }
      }
      if (!hide) st.push({ a, x: x + ox, y, anim, frame, flash, fade, flip });
    });
    // 배경
    c.px.set(P.bg);
    st.sort((u, v) => u.y - v.y);
    st.forEach((s) => shadow(c, s.x, s.y + 1, 9 * (s.a.scale || 1), s.a.mon && s.a.mon.rank === 'boss' ? 0x8a2a1a : s.a.mon && s.a.mon.rank === 'elite' ? 0x8a6a1a : 0));
    st.forEach((s) => { const k = s.a.scale || 1, mon = s.a.mon; blit(c, h.sprite(s.a, s.anim, s.frame), s.x - 16 * k, s.y - 30 * k, { flip: s.flip, flash: s.flash, fade: s.fade, scale: k, tint: 0 }); });
    // 불꽃과 글자
    let shake = 0;
    P.strikes.forEach((s) => {
      if (s.miss) return;
      const age = t - s.t; if (age < 0) return;
      const sx = (s.b.x + (s.b.side === 'p' ? 0 : 0)), sy = s.b.y - 16;
      if (age < .35) {
        const r = rng(Math.round(s.t * 1000) + s.b.slot * 7), big = s.final ? 2 : 1, cnt = s.final && P.q === 'great' ? 12 : 7;
        for (let i = 0; i < cnt; i++) { const ang = r() * 6.283, v = 40 + r() * 60 * big, d = age * v; px(c, sx + Math.cos(ang) * d, sy + Math.sin(ang) * d + age * age * 80, age < .18 ? 0xffffff : (s.enemyAtk ? 0xff8a5a : 0xffd23a)); if (big > 1) px(c, sx + Math.cos(ang) * d + 1, sy + Math.sin(ang) * d + age * age * 80, 0xffd23a); }
        if (age < .08) { for (let i = -4; i <= 4; i++) { px(c, sx + i, sy, 0xffffff); px(c, sx, sy + i, 0xffffff); } }
      }
      if (s.dmg && age < .9) labels.push({ s: '-' + s.dmg, x: s.b.x, y: s.b.y - 40 - age * 22, c: '#ff7a6a' });
      if (s.final && age < .4) shake = Math.max(shake, (P.q === 'great' ? 4 : 2) * (1 - age / .4));
      if (s.enemyAtk && age < .2) shake = Math.max(shake, 1);
    });
    P.texts.forEach((x) => { const age = t - x.t; if (age >= 0 && age < x.d) labels.push({ s: x.s, x: x.x, y: x.y - age * 8, c: x.c }); });
    if (P.phase) labels.push({ s: (P.phase || '') + ' · ' + QL[P.q][0], x: W / 2, y: 12, c: QL[P.q][1], top: true });
    if (shake > .2) { const r = rng(Math.round(t * 60)), dx = Math.round((r() - .5) * 2 * shake), dy = Math.round((r() - .5) * 2 * shake); const src = c.px.slice(); c.px.fill(0x0b0906); for (let y = 0; y < c.h; y++) { const ty = y + dy; if (ty < 0 || ty >= c.h) continue; for (let x = 0; x < c.w; x++) { const tx = x + dx; if (tx < 0 || tx >= c.w) continue; c.px[ty * c.w + tx] = src[y * c.w + x]; } } }
    // 턴 타임라인: 아래 얇은 띠에 타격 순서를 찍고 현재 시각을 흰 점으로 보여준다 (파랑=아군, 빨강=적, 금색=마지막 일격)
    if (P.strikes.length && P.T > 0) {
      const ty = c.h - 5, x0 = 24, x1 = c.w - 24, X = (tt) => Math.round(x0 + clamp(tt / P.T, 0, 1) * (x1 - x0));
      for (let x = x0; x <= x1; x += 2) px(c, x, ty, 0x4a3d2c);
      P.strikes.forEach((s) => { const x = X(s.t), col = s.final ? 0xffd23a : s.enemyAtk ? 0xff6a5a : s.miss ? 0x8a8a8a : 0x6ab0ff, done = t >= s.t; px(c, x, ty - 1, col); px(c, x, ty, col); px(c, x, ty + 1, col); if (done) { px(c, x - 1, ty, col); px(c, x + 1, ty, col); } });
      // 승세 그래프: 타격마다 아군이 준 피해는 올리고 적이 준 피해는 내려 흐름을 선으로 보여준다 (선이 중앙선을 넘으면 역전)
      let adv = 0, tot = 0; const pts = [{ t: 0, v: 0 }];
      P.strikes.forEach((s) => { if (s.miss) return; const d = s.dmg || 4; tot += d; adv += s.enemyAtk ? -d : d; pts.push({ t: s.t, v: adv }); });
      if (tot > 0 && pts.length > 2) {
        const gy = ty - 12, gh = 6; let prev = null;
        for (let x = x0; x <= x1; x++) {
          const tt = (x - x0) / (x1 - x0) * P.T; if (tt > t) break;
          let v = 0; for (const p of pts) { if (p.t <= tt) v = p.v; else break; }
          const y = Math.round(gy - clamp(v / tot, -1, 1) * gh);
          if (prev !== null) for (let yy = Math.min(prev, y); yy <= Math.max(prev, y); yy++) px(c, x, yy, v >= 0 ? 0x6ab0ff : 0xff6a5a); else px(c, x, y, 0xffffff);
          prev = y;
        }
        for (let x = x0; x <= x1; x += 4) px(c, x, gy, 0x4a3d2c);
      }
      const hx = X(t); px(c, hx, ty - 3, 0xffffff); px(c, hx - 1, ty - 4, 0xffffff); px(c, hx + 1, ty - 4, 0xffffff);
    }
    // 들어오고 나갈 때 디더 페이드
    const fi = clamp(1 - t / .3, 0, 1), fo = clamp(1 - (P.T - t) / .3, 0, 1), f = Math.max(fi, fo);
    if (f > 0) for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) if (dith(x, y) < f) c.px[y * c.w + x] = 0x0b0906;
    return labels;
  }

  // 배경: 지도 한 프레임을 어둡게 하고 바닥 띠를 깐다. 경계 효과(비네트)는 가볍게.
  function backdrop(src) {
    const out = new Int32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let v = src ? src[y * W + x] : 0x2a2a22; if (v < 0) v = 0x1a1612;
      let r = v >> 16 & 255, g = v >> 8 & 255, b = v & 255;
      const k = y > GROUND - 22 ? .52 : .34; const vig = 1 - Math.min(.35, Math.abs(x - W / 2) / W * .5);
      r = r * k * vig | 0; g = g * k * vig | 0; b = b * k * vig | 0;
      if (y > GROUND + 14) { r = r * .7 | 0; g = g * .7 | 0; b = b * .7 | 0; }
      out[y * W + x] = r << 16 | g << 8 | b;
    }
    return out;
  }

  const api = { plan, boidOff, draw, backdrop, enemyLook, FIGHT_TYPES, W, H };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.GMBattle = api;
})(typeof self !== 'undefined' ? self : this);
