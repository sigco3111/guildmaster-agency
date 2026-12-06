/* 길드마스터: 에이전시 - 게임 규칙(화면 없음, Node에서도 돌아감). MIT */
(function (root) {
  'use strict';
  const D = typeof module !== 'undefined' && module.exports ? require('./data.js') : root.GMData;
  const { JOBS, JOB_IDS, TRAITS, TRAIT_IDS, TREE, NODE_REQ, NODE_COST, TYPES, TYPE_IDS, REGIONS, REGION_IDS,
    RANK_POWER, RANK_DUR, RANK_GOLD, RANK_REP, TIERS, FACILITIES, FAC_IDS, ACHIEVEMENTS, NAMES_A, NAMES_B, EPITHETS } = D;

  const EV = (typeof module !== 'undefined' && module.exports ? require('./events.js') : root.GMEvents).EVENTS;
  const DAY = 1440, HOUR = 60;
  const POWER_K = 2.05;      // 의뢰 난이도 전체 배율
  const LEVEL_CAP = 30;
  const GROW = 0.14;         // 레벨당 능력치 성장
  const GEAR_PCT = 0.09;     // 장비 1단계당 공격/마력/방어
  const SAVE_VER = 1;

  // ---------- 난수 ----------
  function rng(seed) {
    let a = seed >>> 0;
    const f = function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    f.int = (n) => Math.floor(f() * n);
    f.pick = (arr) => arr[Math.floor(f() * arr.length)];
    f.chance = (p) => f() < p;
    return f;
  }
  function hash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const round = Math.round;

  // ---------- 상태 ----------
  function newGame(seed) {
    seed = seed == null ? (Date.now() & 0x7fffffff) : seed;
    const s = {
      v: SAVE_VER, seed, rngN: 1, t: 0, day: 0, gold: 240, mats: 6, rep: 0, peakRep: 0, tier: 0, nextId: 1,
      mercs: [], hall: [], board: [], cands: [], exps: [], intel: {}, legacy: [], log: [],
      fac: {}, settings: { mode: 'full', risk: 45, budget: 400, restPct: 55, reserve: 60, rules: defaultRules() }, pending: [], queue: [], evHist: {}, nextEvt: 600, regRep: {}, rivals: [], treas: {}, sg: null, exam: null,
      codex: { jobs: {}, enemies: {}, regions: {}, traits: {}, types: {} },
      stats: { wins: 0, fails: 0, great: 0, injuries: 0, retired: 0, cleanStreak: 0, delegDays: 0, inherited: 0, goldEarned: 0, spentToday: 0, dispatched: 0 },
      ach: {}, fxq: [], lastAutoAt: -999, wagesPaid: true, legacyScore: 0,
    };
    FAC_IDS.forEach(f => { s.fac[f] = FACILITIES[f].start; });
    const R = rng(seed ^ 0xA11CE);
    ['warrior', 'cleric', 'archer'].forEach(j => addMerc(s, makeMerc(s, R, { job: j, level: 1 })));
    initRivals(s);
    refreshBoard(s, true);
    refreshCands(s);
    pushLog(s, '길드 문을 열었다. 의뢰 게시판에 첫 종이가 붙었다.', 'sys');
    return s;
  }

  function defaultRules() { return { craft: true, cc: true, style: 'safe', focus: 'bal', maxRank: 5, minGold: 0, hire: true, fac: true, gear: true, skill: true }; }

  function rnd(s) { return rng((s.seed ^ Math.imul(s.rngN++, 0x9E3779B1)) >>> 0); }

  function pushLog(s, msg, kind) {
    s.log.push({ t: s.t, msg, kind: kind || 'info' });
    if (s.log.length > 160) s.log.splice(0, s.log.length - 160);
  }
  function fx(s, e) { if (s.fxq.length < 40) s.fxq.push(e); }

  // ---------- 용병 ----------
  function makeName(R) { return R.pick(NAMES_A) + R.pick(NAMES_B); }

  function makeMerc(s, R, o) {
    o = o || {};
    const job = o.job || pickJob(s, R);
    const traits = (o.traits || []).slice();
    while (traits.length < 2) {
      const t = R.pick(TRAIT_IDS);
      if (!traits.includes(t) && !conflict(traits, t)) traits.push(t);
    }
    const seed = R.int(0x7fffffff);
    const base = window_pixmerc_options(seed, job);
    const m = {
      id: s.nextId++, name: o.name || makeName(R), job, level: o.level || 1, xp: 0, hp: 1, traits,
      seed, race: base.race, ov: base.ov, skills: [], sp: 0, gear: 0, status: 'idle', injuredUntil: 0, injuryCount: 0,
      loyalty: 70, quests: 0, kills: 0, hired: s.t, age: 0, expr: 'calm', exprUntil: 0, training: false, expId: 0, inherit: o.inherit || null,
    };
    m.sp = Math.max(0, m.level - 1);
    m.hp = stats(m, s).hp;
    return m;
  }
  function conflict(list, t) {
    const pairs = [['brave', 'coward'], ['careful', 'fierce'], ['loyal', 'greedy'], ['careful', 'trickster']];
    return pairs.some(([a, b]) => (list.includes(a) && t === b) || (list.includes(b) && t === a));
  }
  // 외형: 시드로 종족/머리 등을 정한다. pixmerc가 있으면 유효한 값만, 없으면(테스트) 빈 값.
  function window_pixmerc_options(seed, job) {
    const R = rng(seed);
    const races = ['human', 'human', 'human', 'elf', 'orc', 'beast', 'horned'];
    const ov = {};
    ov.race = R.pick(races);
    if (R.chance(.3)) ov.beard = true;
    if (R.chance(.18)) ov.scar = true;
    if (R.chance(.35)) ov.cape = true;
    return { race: ov.race, ov };
  }
  function pickJob(s, R) {
    const have = {};
    s.mercs.forEach(m => { have[m.job] = (have[m.job] || 0) + 1; });
    const pool = JOB_IDS.filter(j => JOBS[j].tier <= s.tier + 1 && !(JOBS[j].tier > 1 && s.tier < JOBS[j].tier - 0));
    const list = pool.length ? pool : ['warrior'];
    const w = list.map(j => 1 / (1 + (have[j] || 0) * 1.5) * (JOBS[j].tier === 1 ? 1.3 : 1));
    let tot = w.reduce((a, b) => a + b, 0), r = R() * tot;
    for (let i = 0; i < list.length; i++) { r -= w[i]; if (r <= 0) return list[i]; }
    return list[0];
  }
  function addMerc(s, m) {
    s.mercs.push(m);
    s.codex.jobs[m.job] = (s.codex.jobs[m.job] || 0) + 1;
    m.traits.forEach(t => { s.codex.traits[t] = true; });
    return m;
  }

  function skillBonus(m) {
    const out = { hp: 0, atk: 0, mag: 0, def: 0, spd: 0, luk: 0, heal: 0, morale: 0, gold: 0, mats: 0, xp: 0, vs: {} };
    (m.skills || []).forEach(i => {
      const n = TREE[m.job][i]; if (!n) return;
      for (const k in n.fx) {
        if (k === 'vs') for (const t in n.fx.vs) out.vs[t] = (out.vs[t] || 0) + n.fx.vs[t];
        else out[k] += n.fx[k];
      }
    });
    return out;
  }
  function traitSum(m, key) { let v = 0; m.traits.forEach(t => { v += TRAITS[t][key] || 0; }); return v; }

  // 유효 능력치: 레벨, 스킬, 장비, 특성 반영
  function stats(m, s) {
    const j = JOBS[m.job], g = 1 + GROW * (m.level - 1), sb = skillBonus(m), gear = 1 + GEAR_PCT * Math.min(m.gear, 5) + .06 * Math.max(0, m.gear - 5) /* b70: 6~10단계 +6% */
    const atkT = 1 + traitSum(m, 'atkPct'), lukT = 1 + traitSum(m, 'lukPct'), magT = 1 + traitSum(m, 'magPct'), hpT = 1 + traitSum(m, 'hpPct'), defT = 1 + traitSum(m, 'defPct'); // magT/hpT/defT: 개인 의뢰 특성용 (b66)
    return {
      hp: round(j.hp * g * (1 + sb.hp) * hpT),
      atk: j.atk * g * (1 + sb.atk) * gear * atkT,
      mag: j.mag * g * (1 + sb.mag) * gear * magT,
      def: j.def * g * (1 + sb.def) * gear * defT,
      spd: j.spd * g * (1 + sb.spd),
      luk: j.luk * g * (1 + sb.luk) * lukT,
    };
  }
  const xpNeed = (lv) => round(30 * Math.pow(lv, 1.3));
  const wageOf = (m) => Math.max(2, round((2 + .9 * m.level) * traitProd(m, 'wage') * (1 + (m.raise || 0))));
  function traitProd(m, key) { let v = 1; m.traits.forEach(t => { if (TRAITS[t][key]) v *= TRAITS[t][key]; }); return v; }
  const hireCost = (m) => 30 + 22 * m.level + (m.inherit ? 20 : 0);
  const gearCost = (m) => ({ gold: round(30 * Math.pow(m.gear + 1, 1.6)), mats: (m.gear + 1) * 3 });
  const rosterCap = (s) => 4 + 2 * s.fac.dorm;
  const matCap = (s) => 40 + 40 * s.fac.store + tre(s, 'cap');
  const facCost = (s, f) => { const lv = s.fac[f], b = FACILITIES[f].base; return { gold: round(lv <= 5 ? b * Math.pow(2, lv) : b * 32 * Math.pow(1.6, lv - 5)), mats: FACILITIES[f].mats * (lv + 1) }; }; // b70: 6~10레벨은 완만한 곡선
  const tierOf = (rep) => { let t = 0; TIERS.forEach((x, i) => { if (rep >= x.rep) t = i; }); return t; };

  function mercById(s, id) { return s.mercs.find(m => m.id === id); }
  function expressionOf(m, s) {
    if (m.exprUntil > s.t && m.expr) return m.expr;
    const st = stats(m, s);
    if (m.status === 'injured') return 'fear';
    if (m.hp < st.hp * .3) return 'fear';
    if (!s.wagesPaid) return 'hungry';
    if (m.status === 'resting') return 'calm';
    return 'calm';
  }
  function setExpr(m, name, s, mins) { m.expr = name; m.exprUntil = s.t + (mins || DAY * .6); }

  // ---------- 의뢰 ----------
  const CLIENTS_ESCORT = ['상인 일행', '순례자', '약사', '밀사', '캐러밴', '떠돌이 악사단', '왕실 서기관', '대장장이 도제'];
  const SITES = ['옛 제단', '버려진 야영지', '무너진 탑', '수상한 입구', '이끼 낀 비석', '잠긴 지하실', '속이 빈 고목', '불탄 방앗간', '별이 새겨진 돌문'];
  const CLIENTS_RESCUE = ['붙잡힌 농부', '납치된 학자', '실종된 견습생', '포로가 된 상인', '길 잃은 양치기', '다친 약초꾼'];

  function allowedRanks(tier) {
    return { min: Math.max(0, tier - 1), max: Math.min(5, tier + 1) };
  }
  const SEASONS = ['봄', '여름', '가을', '겨울'];
  function seasonOf(s) { return Math.floor(s.day / 15) % 4; }
  const RIVAL_NAMES = ['붉은 늑대단', '강철 깃발', '회색 망토 회', '황금 방패 길드', '새벽 까마귀단', '푸른 낙인', '검은 가시 용병단', '은빛 여우회', '철혈 사자단', '잿빛 등불 길드', '서리 송곳니', '붉은 달 상회', '녹슨 열쇠단', '깊은 샘 원정대', '흰 갈매기 회', '불꽃 깃털단', '돌담 수호회', '안개 숲 사냥단', '번개 못 용병단', '달무리 길드', '황혼 저울단', '늪지 방랑회'];
  function regLevel(s, r) { return Math.min(5, Math.floor(Math.sqrt(((s.regRep || {})[r] || 0) / 2))); }
  function guildRank(s) { return 1 + (s.rivals || []).filter(r => r.rep > s.rep).length; }
  // 경쟁 길드 20곳: 용병 개별이 아니라 요약 수치(인원, 평균 레벨, 승률, 금, 평판 기록)만 시뮬레이션해서 폰에서도 가볍다
  function fillRival(r, R) {
    if (r.spec) return;
    r.spec = R.pick(TYPE_IDS); r.home = R.pick(REGION_IDS);
    r.mem = clamp(Math.round(2 + Math.sqrt(Math.max(1, r.rep)) / 1.6), 2, 12); r.lv = 1 + Math.pow(Math.max(1, r.rep), .4) / 2;
    r.win = clamp(.55 + (r.k - 1) * .12, .35, .92); r.gold = Math.round(r.rep * 4 + R.int(200)); r.wins = Math.round(r.rep / 6); r.fails = Math.round(r.wins * (1 - r.win) / r.win); r.hist = [r.rep];
  }
  function initRivals(s) {
    s.rivals = s.rivals || []; const R = rnd(s);
    const used = new Set(s.rivals.map(r => r.name)), names = RIVAL_NAMES.filter(n => !used.has(n)), pick = () => names.splice(R.int(names.length), 1)[0];
    if (!s.rivals.length) s.rivals = [{ name: pick(), rep: 6, k: .9 + R() * .25, seen: 0 }, { name: pick(), rep: 10, k: 1.05 + R() * .25, seen: 0 }];
    while (s.rivals.length < RIVAL_NAMES.length && names.length) { const k = .3 + R() * .85; s.rivals.push({ name: pick(), rep: Math.round(Math.max(4, s.rep * k * .9 + 6 + R.int(10))), k, seen: 0 }); }
    s.rivals.forEach(r => fillRival(r, R));
  }
  // 지역 소문: 4일마다 한 지역에 소문이 돌아 그 지역 의뢰 보수와 평판이 오른다 (난수열을 건드리지 않게 해시로만 고른다)
  function hotRegion(s) {
    const regs = REGION_IDS.filter(r => REGIONS[r].tier <= s.tier);
    return regs[hash('hot' + Math.floor(s.day / 4)) % regs.length];
  }
  function genQuest(s, R, capRank) {
    const type = R.pick(TYPE_IDS);
    const regs = REGION_IDS.filter(r => REGIONS[r].tier <= s.tier);
    const region = R.pick(regs);
    const { min, max } = allowedRanks(s.tier);
    const u0 = R(), off0 = s.tier === 0 && u0 < .8 ? 0 : Math.min(max - min, u0 < .55 ? 0 : u0 < .88 ? 1 : 2); // 낮은 등급 위주로(약 55%/33%/12%) 뽑아 안전한 의뢰도 보드에 있게 한다 (b65)
    let rank = clamp(min + off0 + (R.chance(.1) ? 1 : 0) - (R.chance(.2) ? 1 : 0), 0, Math.min(5, s.tier + 1));
    if (capRank != null) rank = R.int(capRank + 1);
    const reg = REGIONS[region];
    const enemy = reg.enemies[Math.min(reg.enemies.length - 1, Math.floor(rank / 2) + (R.chance(.4) ? 1 : 0))];
    let title, client = '';
    if (type === 'hunt') title = `${reg.name} ${enemy} 토벌`;
    else if (type === 'escort') { client = R.pick(CLIENTS_ESCORT); title = `${client} 호위 (${reg.name})`; }
    else if (type === 'explore') title = `${reg.name} 탐사: ${R.pick(SITES)}`;
    else if (type === 'gather') title = `${reg.name} 재료 수집`;
    else if (type === 'scout') title = `${reg.name} 정찰: ${enemy} 동향`;
    else { client = R.pick(CLIENTS_RESCUE); title = `${client} 구출 (${reg.name})`; }
    const typeGold = { hunt: 1.0, escort: 1.05, explore: .95, gather: .6, scout: .55, rescue: 1.2 }[type];
    const matsBase = { hunt: .6, escort: .3, explore: 1.0, gather: 2.2, scout: .2, rescue: .3 }[type];
    const durMul = { hunt: 1, escort: 1.15, explore: 1.1, gather: .85, scout: .55, rescue: 1.2 }[type];
    const vary = 0.92 + R() * .16;
    const Q = {
      id: s.nextId++, type, region, rank, title, enemy, client, seed: R.int(0x7fffffff),
      dur: round(RANK_DUR[rank] * durMul * (0.9 + R() * .2)),
      gold: round(RANK_GOLD[rank] * typeGold * vary),
      mats: round((2 + rank * 3) * matsBase * vary),
      rep: round(RANK_REP[rank] * ({ scout: .8, gather: .6 }[type] || 1)),
      min: 2, max: 4, expire: s.day + 2 + R.int(3), created: s.t,
    };
    if (capRank == null && s.tier >= 2 && R.chance(.07)) {
      Q.exped = true; Q.title = '[원정] ' + Q.title; Q.dur *= 5; Q.gold *= 4; Q.mats *= 3; Q.rep *= 3; Q.expire += 3; Q.min = 3;
    } else if (R.chance(.2)) {
      const se = seasonOf(s); Q.season = se; Q.title = '[' + SEASONS[se] + '] ' + Q.title; Q.gold = round(Q.gold * 1.4); Q.rep = round(Q.rep * 1.5);
    }
    if (!Q.exped && region === hotRegion(s)) { Q.hot = 1; Q.title = '[소문] ' + Q.title; Q.gold = round(Q.gold * 1.2); Q.rep = round(Q.rep * 1.3); }
    Q.gold = round(Q.gold); Q.mats = round(Q.mats); Q.rep = round(Q.rep); Q.dur = round(Q.dur);
    return Q;
  }
  // 개인 의뢰 (b66): 용병 한 명에게만 오는 성장 의뢰. 혼자서만 수행하고, 성공하면 전용 특성을 얻는다
  const PERSONAL = {
    warrior: { type: 'hunt', t: '옛 스승의 시련', trait: 'pt_blade' },
    knight: { type: 'hunt', t: '옛 스승의 시련', trait: 'pt_blade' },
    monk: { type: 'hunt', t: '산중 수행의 끝', trait: 'pt_blade' },
    samurai: { type: 'hunt', t: '무인의 입신 시험', trait: 'pt_blade' },
    archer: { type: 'hunt', t: '바람 언덕의 사격 시험', trait: 'pt_wind' },
    gunner: { type: 'hunt', t: '바람 언덕의 사격 시험', trait: 'pt_wind' },
    mage: { type: 'explore', t: '봉인된 고서의 방', trait: 'pt_mana' },
    summoner: { type: 'explore', t: '봉인된 고서의 방', trait: 'pt_mana' },
    necro: { type: 'explore', t: '봉인된 고서의 방', trait: 'pt_mana' },
    alchemist: { type: 'explore', t: '금단의 레시피', trait: 'pt_mana' },
    cleric: { type: 'rescue', t: '고대 성소의 부름', trait: 'pt_bless' },
    rogue: { type: 'scout', t: '밀렵꾼의 뒤를 밟아라', trait: 'pt_shadow' },
    bard: { type: 'scout', t: '전해지지 않는 노래', trait: 'pt_shadow' },
  };
  function genPersonal(s, R, m) {
    const regs = REGION_IDS.filter(r => REGIONS[r].tier <= s.tier);
    const region = R.pick(regs), reg = REGIONS[region];
    const d = PERSONAL[m.job] || { type: 'hunt', t: '자신과의 약속', trait: 'pt_veteran' };
    const vary = 0.92 + R() * .16;
    return {
      id: s.nextId++, type: d.type, region, rank: 0, enemy: reg.enemies[0], client: '', seed: R.int(0x7fffffff),
      title: m.name + '의 의뢰: ' + d.t,
      dur: round(RANK_DUR[0] * (0.9 + R() * .2)),
      gold: round(RANK_GOLD[0] * vary), mats: round(2 * vary), rep: round(RANK_REP[0] * vary),
      min: 1, max: 1, expire: s.day + 4, created: s.t, personal: m.id, ptrait: d.trait,
    };
  }
  function boardCap(s) { return Math.min(10, 4 + s.fac.tavern + (s.tier >= 2 ? 1 : 0)); } // b70: 보드 상한 10
  function refreshBoard(s, first) {
    s.board = s.board.filter(q => q.expire > s.day);
    const R = rnd(s), cap = boardCap(s);
    let guard = 0;
    while (s.board.length < cap && guard++ < 20) {
      const q = genQuest(s, R);
      if (s.board.some(o => o.title === q.title)) continue;
      s.board.push(q);
    }
    // 길드 실력에 맞는 쉬운 의뢰를 항상 3건은 둔다: 평판만 높고 레벨이 낮을 때 위임이 멈추지 않게
    const lvs = s.mercs.map(m => m.level).sort((a, b) => b - a).slice(0, 4), avg = lvs.length ? lvs.reduce((a, b) => a + b, 0) / lvs.length : 1;
    const safe = clamp(Math.floor((avg - 1) / 3.5), 0, 5), want = safe === 0 ? 2 : 3;
    let easy = s.board.filter(q => q.rank <= safe).length, g2 = 0;
    while (easy < want && g2++ < 80) {
      const q = genQuest(s, R, safe); if (q.rank > safe || s.board.some(o => o.title === q.title)) continue;
      if (s.board.length >= cap) { let hi = -1; s.board.forEach((o, i) => { if (!o.exam && (hi < 0 || o.rank > s.board[hi].rank)) hi = i; }); if (hi >= 0) s.board.splice(hi, 1); }
      s.board.push(q); easy++;
    }
    // 개인 의뢰: 하루에 한 번 판정, 보드에는 한 건까지 (b66)
    if (s.day >= 2 && !s.board.some(q => q.personal)) {
      const elg = s.mercs.filter(m => m.level >= 4 && (m.quests || 0) >= 3 && !m.personalDone);
      if (elg.length && R.chance(.5)) { const m = R.pick(elg); const q = genPersonal(s, R, m); s.board.push(q); pushLog(s, m.name + '에게만 온 의뢰다: \'' + q.title + '\'. 혼자서만 갈 수 있다.', 'info'); }
    }
  }
  function candCap(s) { return Math.min(5, 2 + s.fac.tavern); }
  function refreshCands(s) {
    const R = rnd(s);
    s.cands = s.cands.filter(c => c.free); // 구조된 용병은 남는다
    const top = s.mercs.reduce((a, m) => Math.max(a, m.level), 1);
    let inh = false;
    while (s.cands.length < candCap(s)) {
      const o = { level: clamp(top - 2 + R.int(4), 1, LEVEL_CAP) };
      if (s.legacy.length && !inh) { o.traits = [s.legacy.shift()]; o.inherit = true; o.level = Math.min(LEVEL_CAP, o.level + 1); inh = true; }
      const m = makeMerc(s, R, o);
      m.status = 'cand';
      s.cands.push({ m, cost: hireCost(m), free: false });
    }
  }

  // ---------- 판정 ----------
  function partyMembers(s, ids) { return ids.map(id => mercById(s, id)).filter(Boolean); }
  function hpFactor(m, s) { const st = stats(m, s); return .6 + .4 * clamp(m.hp / st.hp, 0, 1); }
  function moraleOf(members) {
    let v = 0;
    members.forEach(m => { v += skillBonus(m).morale + traitSum(m, 'party'); if (m.job === 'bard') v += .04; });
    return v;
  }
  function rolePenalty(type, members) {
    const front = members.some(m => JOBS[m.job].role === 'front');
    const scout = members.some(m => JOBS[m.job].role === 'scout');
    if (type === 'hunt' && !front) return .86;
    if (type === 'escort' && !front) return .72;
    if (type === 'explore' && !scout) return .93;
    if (type === 'rescue' && !scout) return .9;
    return 1;
  }
  function phaseScore(q, w, members, s) {
    const morale = moraleOf(members), pen = rolePenalty(q.type, members);
    let sum = 0;
    members.forEach(m => {
      const st = stats(m, s), sb = skillBonus(m);
      let sc = 0;
      for (const k in w) sc += w[k] * st[k];
      let mul = hpFactor(m, s) * (1 + (sb.vs[q.type] || 0) + (traitSum(m, q.type) || 0) + (q.type === 'explore' ? 0 : 0));
      if (q.type === 'explore') mul *= 1;
      mul *= 1 + (traitSum(m, 'spdMod') || 0) * (w.spd || 0);
      sum += sc * mul;
    });
    return sum * (1 + morale) * pen * (1 + bondBonus(s, members) + tre(s, 'pow'));
  }
  // 용병 사이의 인연: 친구는 같은 파티에서 +4%, 앙숙은 -5%
  function bondBonus(s, members) {
    if (!s.bonds || !s.bonds.length) return 0; let b = 0; const ids = members.map(m => m.id);
    s.bonds.forEach(([a, c, k]) => { if (ids.includes(a) && ids.includes(c)) b += k === 'friend' ? .04 : -.05; });
    return Math.max(-.1, Math.min(.1, b));
  }

  // ---------- 사건 (events.js 의 데이터를 읽어 돌린다) ----------
  function josaFix(name, pair) {
    if (pair.indexOf('/') < 0) return name + pair;
    const [w, v] = pair.split('/'), c = name.charCodeAt(name.length - 1);
    const hasB = c >= 0xAC00 && c <= 0xD7A3 ? (c - 0xAC00) % 28 !== 0 : false;
    const rieul = c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28 === 8;
    if (w === '와' || w === '이' || w === '은' || w === '을') return name + (hasB ? w === '와' ? '과' : w : v);
    return name + (hasB ? w : v) + (rieul ? '' : '');
  }
  function fillText(t, a, b) {
    return t.replace(/\{([ab])(?:\|([^}]+))?\}/g, (m, k, j) => { const n = (k === 'a' ? a : b); const nm = n ? n.name : ''; return j ? josaFix(nm, j) : nm; });
  }
  function evScale(s) { return 1 + s.tier * .7 + Math.min(s.day, 60) / 30; }
  function whoList(w, a, b) { return w === 'all' ? [a, b].filter(Boolean) : w === 'b' ? [b].filter(Boolean) : [a].filter(Boolean); }
  function applyFx(s, list, a, b) {
    list.forEach(f => {
      const op = f[0];
      if (op === 'gold') { const g = Math.round(f[1] * evScale(s)); s.gold = Math.max(0, s.gold + g); if (g > 0) s.stats.goldEarned += g; }
      else if (op === 'rep') { s.rep = Math.max(0, s.rep + f[1]); if (s.rep > s.peakRep) s.peakRep = s.rep; }
      else if (op === 'mats') s.mats = clamp(s.mats + f[1], 0, matCap(s));
      else if (op === 'xp') whoList(f[1], a, b).forEach(m => { m.xp += Math.round(f[2] * (1 + m.level * .15)); levelUp(s, m); });
      else if (op === 'loy') whoList(f[1], a, b).forEach(m => { m.loyalty = clamp(m.loyalty + f[2], 0, 100); });
      else if (op === 'hp') whoList(f[1], a, b).forEach(m => { const st = stats(m, s); m.hp = clamp(m.hp + st.hp * f[2], 0, st.hp); });
      else if (op === 'expr') whoList(f[1], a, b).forEach(m => setExpr(m, f[2], s, DAY * .4));
      else if (op === 'bond') {
        if (!a || !b) return; s.bonds = s.bonds || [];
        s.bonds = s.bonds.filter(x => !((x[0] === a.id && x[1] === b.id) || (x[0] === b.id && x[1] === a.id)));
        if (f[1] !== 'clear') { s.bonds.push([a.id, b.id, f[1]]); fx(s, { kind: 'bond', ids: [a.id, b.id] }); }
      }
      else if (op === 'injure') whoList(f[1], a, b).forEach(m => { if (m.status === 'away') return; m.status = 'injured'; m.injuryCount++; s.stats.injuries++; m.injuredUntil = s.t + Math.round(DAY * .8); m.training = false; });
      else if (op === 'raise') whoList(f[1], a, b).forEach(m => { m.raise = Math.min(.6, (m.raise || 0) + f[2]); })
      else if (op === 'trait') whoList(f[1], a, b).forEach(m => { if (TRAITS[f[2]]) m.traits = [f[2]].concat(m.traits.slice(1)); });
      else if (op === 'leave') whoList(f[1], a, b).forEach(m => { if (m.status !== 'away') retire(s, m.id, '다른 길드로 떠났'); });
      else if (op === 'chance') { const R = rnd(s); applyFx(s, R.chance(f[1]) ? f[2] : f[3], a, b); }
    });
  }


  // ---------- 성장과 수집: 공방, 보물 도감, 전직, 승급 시험, 계절 목표 ----------
  const TREASURES = [
    { id: 'amulet', name: '수호 부적', how: 'craft', gold: 200, mats: 30, key: 'inj', val: .10, desc: '부상 회복 기간 -10%' },
    { id: 'lens', name: '학자의 렌즈', how: 'craft', gold: 260, mats: 40, key: 'pow', val: .03, desc: '파티 전투력 +3%' },
    { id: 'ledger', name: '금박 장부', how: 'craft', gold: 320, mats: 50, key: 'gold', val: .04, desc: '의뢰 보수 +4%' },
    { id: 'whet', name: '명장의 숫돌', how: 'craft', gold: 400, mats: 60, key: 'xp', val: .05, desc: '경험치 +5%' },
    { id: 'bell', name: '길드 종', how: 'craft', gold: 500, mats: 70, key: 'rep', val: .05, desc: '평판 획득 +5%' },
    { id: 'chest', name: '대형 보관함', how: 'craft', gold: 600, mats: 40, key: 'cap', val: 40, desc: '재료 보관 +40' },
    { id: 'flask', name: '치유사의 약병', how: 'craft', gold: 450, mats: 55, key: 'inj', val: .08, desc: '부상 회복 기간 -8%' },
    { id: 'compass', name: '탐험가의 나침반', how: 'craft', gold: 700, mats: 80, key: 'gold', val: .03, desc: '의뢰 보수 +3%' },
    { id: 'crown', name: '낡은 왕관', how: 'found', key: 'rep', val: .05, desc: '평판 획득 +5%' },
    { id: 'lamp', name: '꺼지지 않는 등불', how: 'found', key: 'pow', val: .02, desc: '파티 전투력 +2%' },
    { id: 'fang', name: '용의 송곳니', how: 'found', key: 'gold', val: .03, desc: '의뢰 보수 +3%' },
    { id: 'tome', name: '금서', how: 'found', key: 'xp', val: .04, desc: '경험치 +4%' },
    { id: 'ring', name: '맹세의 반지', how: 'found', key: 'pow', val: .02, desc: '파티 전투력 +2%' },
    { id: 'star', name: '별자리 지도', how: 'found', key: 'inj', val: .10, desc: '부상 회복 기간 -10%' },
  ];
  function tre(s, key) { let v = 0; const o = s.treas || {}; TREASURES.forEach(t => { if (o[t.id] && t.key === key) v += t.val; }); return v; }
  function craft(s, id) {
    const t = TREASURES.find(x => x.id === id); if (!t || t.how !== 'craft') return { ok: false, err: '만들 수 없다' };
    s.treas = s.treas || {}; if (s.treas[id] != null) return { ok: false, err: '이미 만들었다' };
    if (s.gold < t.gold || s.mats < t.mats) return { ok: false, err: '재료나 금이 모자란다' };
    s.gold -= t.gold; s.mats -= t.mats; s.stats.spentToday += t.gold; s.treas[id] = s.day; s.stats.crafted = (s.stats.crafted || 0) + 1;
    pushLog(s, `공방에서 「${t.name}」을(를) 만들었다. ${t.desc}`, 'up'); return { ok: true };
  }
  function findTreasure(s, why) {
    s.treas = s.treas || {}; const left = TREASURES.filter(t => t.how === 'found' && s.treas[t.id] == null); if (!left.length) return false;
    const t = left[rnd(s).int(left.length)]; s.treas[t.id] = s.day; pushLog(s, `${why} 「${t.name}」을(를) 얻었다. ${t.desc}`, 'up'); return true;
  }
  const CLASS_UP = { warrior: ['knight', 'monk'], archer: ['monk', 'bard'], mage: ['alchemist', 'bard'], cleric: ['alchemist', 'knight'], rogue: ['bard', 'monk'],
    knight: ['samurai'], monk: ['samurai', 'gunner'], alchemist: ['summoner', 'necro'], bard: ['gunner', 'summoner'] };
  function classOptions(s, m) {
    const to = CLASS_UP[m.job] || []; const need = JOBS[m.job].tier === 1 ? 10 : 18;
    return to.filter(j => s.tier >= JOBS[j].tier - 1).map(j => { const t = JOBS[j].tier; return { job: j, lv: need, gold: t === 2 ? 300 : 900, mats: t === 2 ? 20 : 60, ok: m.level >= need }; });
  }
  function changeClass(s, id, job) {
    const m = mercById(s, id); if (!m || m.status === 'away') return { ok: false, err: '지금은 할 수 없다' };
    const o = classOptions(s, m).find(x => x.job === job); if (!o) return { ok: false, err: '아직 전직할 수 없다' };
    if (!o.ok) return { ok: false, err: 'Lv' + o.lv + ' 이상이어야 한다' };
    if (s.gold < o.gold || s.mats < o.mats) return { ok: false, err: '금이나 재료가 모자란다' };
    s.gold -= o.gold; s.mats -= o.mats; s.stats.spentToday += o.gold;
    const from = JOBS[m.job].name; let back = 0; (m.skills || []).forEach(i => { back += NODE_COST[i] || 0; }); m.sp += back; m.skills = [];
    m.job = job; m.cc = (m.cc || 0) + 1; m.training = false; const st = stats(m, s); m.hp = st.hp; setExpr(m, 'dominant', s, DAY * .6);
    pushLog(s, `${m.name}이(가) ${from}에서 ${JOBS[job].name}(으)로 전직했다. 스킬 점수 ${back}점이 돌아왔다.`, 'up'); fx(s, { kind: 'bond', ids: [m.id] }); return { ok: true };
  }
  function pickExamQuest(s) {
    const R = rnd(s), rank = Math.min(5, Math.max(1, s.tier));
    for (let i = 0; i < 60; i++) { const q = genQuest(s, R, rank); if (q.rank === rank && q.type === 'hunt') { q.exam = true; q.exped = false; q.season = undefined; q.title = '[승급 시험] ' + q.title.replace(/^\[[^\]]+\] /, ''); q.gold = Math.round(q.gold * 2.5); q.rep = Math.round(q.rep * 2); q.expire = s.day + 6; q.min = 3; return q; } }
    return null;
  }
  function examStep(s) {
    const want = tierOf(s.peakRep);
    if (want > s.tier && !s.exam) { s.exam = { to: s.tier + 1 }; pushLog(s, `평판이 ${TIERS[s.exam.to].name} 등급에 닿았다. 승급 시험 의뢰가 붙었다.`, 'up'); }
    if (s.exam && !s.board.some(q => q.exam)) { const q = pickExamQuest(s); if (q) { if (s.board.length >= boardCap(s)) { const hi = s.board.findIndex(x => !x.exam); if (hi >= 0) s.board.splice(hi, 1); } s.board.push(q); } }
  }
  const SGOALS = [
    { k: 'wins', name: (n) => `의뢰 ${n}건 성공`, n: (t) => 18 + t * 8, cur: (s) => s.stats.wins },
    { k: 'great', name: (n) => `대성공 ${n}건`, n: (t) => 4 + t * 2, cur: (s) => s.stats.great },
    { k: 'earned', name: (n) => `금 ${n} 벌기`, n: (t) => 1200 + t * 900, cur: (s) => s.stats.goldEarned },
    { k: 'rep', name: (n) => `평판 +${n}`, n: (t) => 50 + t * 40, cur: (s) => s.peakRep },
    { k: 'crafted', name: (n) => `공방 제작 ${n}건`, n: (t) => 1 + (t > 2 ? 1 : 0), cur: (s) => s.stats.crafted || 0 },
  ];
  function seasonStep(s) {
    const se = Math.floor(s.day / 15), g = s.sg;
    if (g && g.se === se) {
      g.goals.forEach(x => { const d = SGOALS.find(y => y.k === x.k); if (!x.done && d.cur(s) - x.base >= x.n) { x.done = true; const gold = 120 + s.tier * 90; s.gold += gold; s.stats.goldEarned += gold; pushLog(s, `계절 목표 달성: ${d.name(x.n)}. 금 +${gold}`, 'up'); } });
      if (!g.all && g.goals.every(x => x.done)) { g.all = true; if (!findTreasure(s, '계절 목표를 모두 채웠다.')) { s.rep += 20; pushLog(s, '계절 목표를 모두 채웠다. 평판 +20', 'up'); } }
      return;
    }
    if (g) { const d = g.goals.filter(x => x.done).length; pushLog(s, `${SEASONS[g.se % 4]} 계절이 끝났다. 목표 ${d}/${g.goals.length} 달성.`, 'sys'); }
    const R = rnd(s), pool = SGOALS.slice(), goals = [];
    while (goals.length < 3) { const d = pool.splice(R.int(pool.length), 1)[0]; goals.push({ k: d.k, n: d.n(s.tier), base: d.cur(s), done: false }); }
    s.sg = { se, goals, all: false }; if (s.day > 0) pushLog(s, `${SEASONS[se % 4]} 계절이 시작됐다. 새 계절 목표가 걸렸다.`, 'sys');
  }
  // 길드 대항전: 12일마다 평판이 바로 위인 경쟁 길드와 인원 수준과 승률을 겨룬다
  function guildContest(s, R) {
    s.lastGuildEv = s.day;
    s.contests = s.contests || [];
    const foes = s.rivals.slice().sort((a, b) => Math.abs(a.rep - s.rep) - Math.abs(b.rep - s.rep)); const above = foes.filter(r => r.rep >= s.rep), f = above[0] || foes[0]; if (!f || !s.mercs.length) return;
    const tot = s.stats.wins + s.stats.fails, myWin = tot ? s.stats.wins / tot : .5;
    const avgLv = s.mercs.reduce((a, m) => a + m.level, 0) / s.mercs.length;
    const mine = avgLv * 6 + myWin * 100 + s.mercs.length * 2 + R.int(24), his = f.lv * 6 + f.win * 100 + f.mem * 2 + 14 + Math.min(90, Math.round(s.day * .9)) + Math.round(Math.max(0, f.rep - s.rep) * .03) + R.int(24);
    if (mine >= his) {
      const g = 60 + Math.round(s.rep * .05), rp = 6 + Math.round(Math.sqrt(s.rep) / 3); s.gold += g; s.rep += rp; f.rep = Math.max(0, f.rep - 2);
      s.contests.push({ day: s.day, foe: f.name, won: 1 }); if (s.contests.length > 6) s.contests.shift();
      pushLog(s, `길드 대항전: ${josaFix(f.name, '과/와')} 겨뤄 이겼다. 평판 +${rp}, 금 +${g}.`, 'up'); fx(s, { kind: 'ach', text: '길드 대항전 승리' });
    } else {
      f.rep += 3; s.rematchDay = s.day % 12 === 6 ? s.day + 5 : 0; s.contests.push({ day: s.day, foe: f.name, won: 0 }); if (s.contests.length > 6) s.contests.shift();
      pushLog(s, `길드 대항전: ${josaFix(f.name, '과/와')} 겨뤄 졌다. ${s.rematchDay ? '닷새 뒤 재대결을 청했다.' : '다음에는 인원 수준과 승률을 더 키워야 한다.'}`, 'warn');
    }
  }
  function rivalStep(s) {
    initRivals(s); const R = rnd(s); let took = false, newsDay = 0;
    s.repHist = s.repHist || []; s.repHist.push(s.rep); if (s.repHist.length > 14) s.repHist.shift();
    s.rivals.forEach(r => {
      const target = s.rep * r.k + 8 + s.day * .6;
      r.rep = Math.max(0, Math.round(r.rep + (target - r.rep) * .18 + R.int(3)));
      // 요약 수치: 평판에 맞춰 인원과 평균 레벨이 천천히 따라가고, 하루 몇 건 의뢰를 처리해 승패와 금이 쌓인다
      const mt = clamp(Math.round(2 + Math.sqrt(r.rep) / 1.6), 2, 12); if (r.mem < mt && R.chance(.3)) { r.mem++; if (!newsDay && r.mem >= 6 && r.rep > s.rep * .7 && R.chance(.25)) { newsDay = 1; pushLog(s, `술집 소문: ${josaFix(r.name, '이/가')} 신입을 영입해 ${r.mem}명이 됐다.`, 'sys'); } } else if (r.mem > mt && R.chance(.2)) r.mem--;
      r.lv += (1 + Math.pow(r.rep, .4) / 2 - r.lv) * .15;
      r.win += (clamp(.55 + (r.k - 1) * .12 + (R() - .5) * .1, .35, .92) - r.win) * .2;
      const n = 1 + R.int(Math.max(1, Math.floor(r.mem / 3)) + 1); for (let i = 0; i < n; i++) { if (R.chance(r.win)) r.wins++; else r.fails++; }
      r.gold = Math.max(0, r.gold + Math.round(r.rep * .5 + n * r.win * 40 - r.mem * 12));
      r.hist.push(r.rep); if (r.hist.length > 14) r.hist.shift();
      if (!took && s.board.length > 4 && r.rep > s.rep * .8) {
        // 주력 의뢰나 거점 지역과 겹치는 의뢰를 더 잘 노린다
        const fit = (q) => q.type === r.spec || q.region === r.home, ok = (q) => !q.exped && !q.exam && q.rank >= 1;
        let idx = s.board.findIndex(q => ok(q) && fit(q)), why = '';
        if (idx >= 0) { if (R.chance(.3)) why = s.board[idx].type === r.spec ? ' (그들의 주력 의뢰다)' : ' (그들의 거점 지역이다)'; else idx = -1; }
        else if (R.chance(.12)) idx = s.board.findIndex(q => ok(q));
        if (idx >= 0) { took = true; const q = s.board.splice(idx, 1)[0]; r.seen++; pushLog(s, `${josaFix(r.name, '이/가')} 「${q.title}」 의뢰를 가로챘다.${why}`, 'warn'); }
      }
    });
    if (s.day % 7 === 0 && s.lastRumorDay !== s.day) {
      s.lastRumorDay = s.day; let best = null, bg = 0;
      s.rivals.forEach(r => { const g = r.hist.length > 7 ? r.rep - r.hist[r.hist.length - 8] : 0; if (g > bg) { bg = g; best = r; } });
      if (best && bg > 0) pushLog(s, `술집 소문: ${josaFix(best.name, '이/가')} 한 주 사이 평판이 ${Math.round(bg)} 올랐다. 주력은 ${TYPES[best.spec] ? TYPES[best.spec].name : '여러 일'}${best.home && REGIONS[best.home] ? ', 거점은 ' + REGIONS[best.home].name : ''}이라고 한다.`, 'sys');
    }
    if (s.day >= 6 && (s.day % 12 === 6 || s.day === s.rematchDay) && s.lastGuildEv !== s.day) guildContest(s, R);
    if (s.day >= 6 && s.day % 12 === 3 && s.lastContestHint !== s.day && s.rivals.length) {
      s.lastContestHint = s.day; const up = s.rivals.filter(r => r.rep >= s.rep).sort((a, b) => a.rep - b.rep)[0] || s.rivals.slice().sort((a, b) => b.rep - a.rep)[0];
      if (up) pushLog(s, `술집 소문: 사흘 뒤 ${josaFix(up.name, '과/와')} 길드 대항전이 열린다. 상대는 ${up.mem}명, 평균 레벨 ${Math.round(up.lv)}, 승률 ${Math.round(up.win * 100)}%라고 한다.`, 'sys');
    }
    const rk = guildRank(s);
    if (s.lastRank != null && rk !== s.lastRank) pushLog(s, rk < s.lastRank ? `길드 순위가 ${rk}위로 올랐다.` : `길드 순위가 ${rk}위로 밀렸다.`, rk < s.lastRank ? 'good' : 'warn');
    s.lastRank = rk;
  }
  const RAISE_EV = { id: 'raise', title: '임금 협상', manual: true, who: 'one', text: '{a|이/가} 대접이 박하다며 임금 협상을 청했다.',
    choices: [
      { t: '임금을 15% 올려준다', tag: 'kind', fx: [['raise', 'a', .15], ['loy', 'a', 18]], res: '{a|은/는} 표정이 풀렸다.' },
      { t: '이번 한 번 보너스만 준다', tag: 'safe', fx: [['gold', -45], ['loy', 'a', 9]], res: '{a|은/는} 일단 받아들였다.' },
      { t: '거절한다', tag: 'risk', fx: [['loy', 'a', -9]], res: '{a|은/는} 입을 다물었다.' }] };
  function wageAsk(s) {
    if (s.pending.length >= 2) return;
    const m = s.mercs.filter(x => x.loyalty < 35 && x.status !== 'away' && !s.pending.some(p => p.a === x.id) && s.t - (x.lastAsk || -1e9) > 8 * DAY && (x.raise || 0) < .6).sort((a, b) => a.loyalty - b.loyalty)[0];
    if (!m) return; m.lastAsk = s.t; openEvent(s, RAISE_EV, m, null);
  }
  function evEligible(s, e, live) {
    const r = e.req || {}; if (r.day && s.day < r.day) return false; if (r.tier && s.tier < r.tier) return false; if (r.gold && s.gold < r.gold) return false;
    const h = s.evHist[e.id]; if (h != null && !e.tale && s.day - h < 14) return false; if (e.tale && h != null && s.day - h < 40) return false;
    if (e.id.match(/[123]$/) && e.tale && !/1$/.test(e.id)) return false; // 2,3장은 이어지는 장으로만 나온다
    if (e.who === 'pair' && live.length < 2) return false; if (e.who !== 'none' && !live.length) return false;
    return true;
  }
  function pickActors(s, e, live, R) {
    const r = e.req || {}; let pool = live;
    if (r.job) pool = pool.filter(m => r.job.includes(m.job));
    if (r.trait) pool = pool.filter(m => m.traits.some(t => r.trait.includes(t)));
    if (e.tale) pool = pool.filter(m => !(m.tale && !m.tale.done));
    if (e.who === 'none') return (r.job || r.trait) && !pool.length ? null : { a: null, b: null };
    if (!pool.length) return null;
    if (e.who === 'one') return { a: R.pick(pool), b: null };
    if (r.bond) { const pr = (s.bonds || []).filter(x => x[2] === r.bond); const c = pr.map(x => [mercById(s, x[0]), mercById(s, x[1])]).filter(x => x[0] && x[1] && live.includes(x[0]) && live.includes(x[1])); if (!c.length) return null; const p = R.pick(c); return { a: p[0], b: p[1] }; }
    if (pool.length < 1) return null;
    const a = R.pick(pool), rest = live.filter(m => m !== a); if (!rest.length) return null; return { a, b: R.pick(rest) };
  }
  function openEvent(s, e, a, b) {
    s.evHist[e.id] = s.day;
    if (e.tale && a && e.id.match(/1$/)) a.tale = { name: e.tale, step: 1, done: false };
    else if (e.tale && a && a.tale) { a.tale.step = (a.tale.step || 1) + 1; if (e.end) a.tale.done = true; }
    if (e.chain && a) s.queue.push({ eid: e.chain.to, due: s.t + e.chain.days * DAY, a: a.id });
    if (e.choices) {
      s.pending.push({ pid: s.nextId++, eid: e.id, a: a ? a.id : 0, b: b ? b.id : 0, t: s.t, title: e.title || '사건', text: fillText(e.text, a, b), choices: e.choices.map(c => ({ t: fillText(c.t, a, b), tag: c.tag })), name: a ? a.name : '' });
      pushLog(s, `결정이 필요하다: ${e.title || '사건'}`, 'warn');
    } else {
      applyFx(s, e.fx || [], a, b);
      const tone = (e.fx || []).some(f => (f[0] === 'gold' && f[1] < 0) || (f[0] === 'loy' && f[2] < 0) || f[0] === 'injure') ? 'warn' : (e.tale ? 'good' : 'info');
      pushLog(s, (e.tale ? '[사연] ' : '') + fillText(e.text, a, b), tone);
    }
  }
  function decide(s, pid, idx, auto) {
    const i = s.pending.findIndex(p => p.pid === pid); if (i < 0) return { ok: false };
    const p = s.pending[i], e = p.eid === 'raise' ? RAISE_EV : EV.find(x => x.id === p.eid), c = e && e.choices[idx]; if (!c) return { ok: false };
    s.pending.splice(i, 1);
    const a = mercById(s, p.a), b = mercById(s, p.b);
    applyFx(s, c.fx, a, b);
    pushLog(s, `${auto ? '위임 판단' : '결정'}: ${p.title} → ${fillText(c.t, a, b)}. ${fillText(c.res || '', a || { name: p.name }, b)}`, auto ? 'info' : 'good');
    if (auto) s.stats.autoDecided = (s.stats.autoDecided || 0) + 1;
    return { ok: true };
  }
  function autoDecideIdx(s, p) {
    const e = p.eid === 'raise' ? RAISE_EV : EV.find(x => x.id === p.eid); if (!e) return 0;
    const style = s.settings.rules.style || 'safe', want = { safe: 'safe', bold: 'risk', kind: 'kind' }[style] || 'safe';
    let i = e.choices.findIndex(c => c.tag === want);
    if (i < 0) i = e.choices.findIndex(c => c.tag === 'safe'); return i < 0 ? 0 : i;
  }
  function eventStep(s) {
    // 밀린 결정은 길드장이 정한 성향대로 기한이 지나면 처리된다
    const limit = s.settings.mode === 'full' ? 10 * HOUR : s.settings.mode === 'semi' ? DAY : 2 * DAY;
    s.pending.slice().forEach(p => { if (s.t - p.t >= limit) decide(s, p.pid, autoDecideIdx(s, p), true); });
    s.pending = s.pending.filter(p => (!p.a || mercById(s, p.a)));
    // 이어지는 장
    for (let i = s.queue.length - 1; i >= 0; i--) {
      const q = s.queue[i]; if (s.t < q.due) continue;
      const a = mercById(s, q.a); if (!a) { s.queue.splice(i, 1); continue; }
      if (a.status === 'away' || s.pending.length >= 2) continue;
      s.queue.splice(i, 1); const e = EV.find(x => x.id === q.eid); if (e) openEvent(s, e, a, null);
    }
    if (s.t < s.nextEvt) return;
    const R = rnd(s); s.nextEvt = s.t + 5 * HOUR + R.int(9 * HOUR);
    const live = s.mercs.filter(m => m.status === 'idle' || m.status === 'resting');
    const pool = EV.filter(e => evEligible(s, e, live) && !(e.choices && s.pending.length >= 2));
    if (!pool.length) return;
    // 새 이야기가 먼저, 그다음 아직 안 나온 사건 우선
    const fresh = pool.filter(e => s.evHist[e.id] == null);
    for (let tries = 0; tries < 8; tries++) {
      const e = R.pick(fresh.length && R.chance(.75) ? fresh : pool), act = pickActors(s, e, live, R);
      if (!act) continue; openEvent(s, e, act.a, act.b); return;
    }
  }
  const EVENT_P = .5;
  function guildEvent(s) {
    const R = rnd(s); if (!R.chance(EVENT_P)) return;
    const live = s.mercs.filter(m => m.status === 'idle' || m.status === 'resting');
    if (live.length < 2) return; s.bonds = s.bonds || [];
    const pair = () => { const a = R.pick(live); const rest = live.filter(m => m !== a); return [a, R.pick(rest)]; };
    const has = (a, b) => s.bonds.some(x => (x[0] === a.id && x[1] === b.id) || (x[0] === b.id && x[1] === a.id));
    const roll = R();
    if (roll < .3) {
      const [a, b] = pair();
      if (has(a, b)) { a.loyalty = clamp(a.loyalty + 2, 0, 100); b.loyalty = clamp(b.loyalty + 2, 0, 100); pushLog(s, `${a.name}와(과) ${b.name}이(가) 술잔을 기울이며 지난 의뢰를 곱씹었다.`, 'info'); return; }
      s.bonds.push([a.id, b.id, 'friend']); a.loyalty = clamp(a.loyalty + 3, 0, 100); b.loyalty = clamp(b.loyalty + 3, 0, 100);
      setExpr(a, 'happy', s, DAY * .4); setExpr(b, 'happy', s, DAY * .4);
      pushLog(s, `${a.name}와(과) ${b.name}이(가) 주점에서 의기투합했다. 함께 나가면 호흡이 잘 맞는다.`, 'good'); fx(s, { kind: 'bond', ids: [a.id, b.id] });
    } else if (roll < .5) {
      const [a, b] = pair(); if (has(a, b)) return;
      s.bonds.push([a.id, b.id, 'rival']); a.loyalty = clamp(a.loyalty - 3, 0, 100); b.loyalty = clamp(b.loyalty - 3, 0, 100);
      setExpr(a, 'angry', s, DAY * .4); setExpr(b, 'angry', s, DAY * .4);
      pushLog(s, `${a.name}와(과) ${b.name}이(가) 몫을 두고 말다툼을 벌였다. 같은 파티는 피하는 편이 낫다.`, 'warn');
    } else if (roll < .7) {
      const m = R.pick(live), g = 20 + R.int(40) + m.level * 4; s.gold += g; s.stats.goldEarned += g;
      pushLog(s, `${m.name}이(가) 길에서 주운 주머니를 길드에 내놓았다. 금 +${g}`, 'good'); setExpr(m, 'sly', s, DAY * .3);
    } else if (roll < .85) {
      const m = R.pick(live); m.xp += 12 + m.level * 3; setExpr(m, 'dominant', s, DAY * .3);
      pushLog(s, `${m.name}이(가) 새벽부터 홀로 검을 휘둘렀다. 경험이 조금 쌓였다.`, 'info'); levelUp(s, m);
    } else {
      const m = R.pick(live); const st = stats(m, s); m.hp = clamp(m.hp + st.hp * .3, 0, st.hp);
      pushLog(s, `${m.name}이(가) 잘 먹고 푹 잤다. 몸이 가볍다.`, 'info');
    }
    // 떠난 용병의 인연 정리
    s.bonds = s.bonds.filter(([a, b]) => s.mercs.some(m => m.id === a) && s.mercs.some(m => m.id === b));
  }
  function requiredPower(s, q, phaseMult) {
    const reg = REGIONS[q.region];
    let r = RANK_POWER[q.rank] / POWER_K * reg.mult * phaseMult;
    if (q.rank === 0) r *= .78; // 최하 등급은 시작 용병(레벨 1~2)으로도 풀 수 있게 (b65)
    if ((s.intel[q.region] || 0) > 0) r *= .88;
    return r;
  }
  // 소음 없는 예상치 (화면 표시와 위임 판단용)
  function estimate(s, q, ids) {
    const members = partyMembers(s, ids);
    if (members.length < 1) return { ratio: 0, min: 0, label: '편성 필요', cls: 'bad' };
    const T = TYPES[q.type];
    const rs = T.weights.map(([, w, pm]) => phaseScore(q, w, members, s) / requiredPower(s, q, pm));
    const avg = rs.reduce((a, b) => a + b, 0) / rs.length, mn = Math.min.apply(null, rs);
    const r = avg * .6 + mn * .4;
    return { ratio: r, avg, min: mn, label: riskLabel(r), cls: r >= 1.25 ? 'good' : r >= .95 ? 'mid' : r >= .75 ? 'warn' : 'bad' };
  }
  function riskLabel(r) { return r >= 1.5 ? '안전' : r >= 1.25 ? '낮음' : r >= .95 ? '보통' : r >= .75 ? '높음' : '위험'; }

  function qualityOf(ratio) { return ratio >= 1.5 ? 'great' : ratio >= 1.0 ? 'ok' : ratio >= .7 ? 'poor' : 'fail'; }
  const QSC = { great: 2, ok: 1, poor: .5, fail: 0 };

  const LINES = {
    hunt: {
      great: ['{lead}의 신호로 {enemy}를 한 번에 몰아붙였다.', '{enemy}는 반격할 틈도 없이 무너졌다.'],
      ok: ['{enemy}와 정면으로 맞붙어 버텨냈다.', '피해는 있었지만 {enemy}를 밀어냈다.'],
      poor: ['{enemy}가 예상보다 거셌다. 겨우 틈을 만들었다.', '대열이 흔들렸다. 간신히 물러서며 싸웠다.'],
      fail: ['{enemy}에게 밀려 대열이 무너졌다.', '더는 버틸 수 없어 물러섰다.'],
    },
    escort: {
      great: ['매복은 {lead}가 먼저 발견했다. 일행은 털끝 하나 안 다쳤다.', '길이 깨끗하게 열렸다.'],
      ok: ['습격이 있었지만 {client}를 지켜냈다.', '짐수레가 흔들렸지만 무사히 지나갔다.'],
      poor: ['{client}가 놀랐다. 아슬아슬하게 막아냈다.', '수레 한 쪽이 부서졌다. 그래도 길은 이어졌다.'],
      fail: ['매복에 크게 당했다. {client}가 다쳤다.', '호위선이 뚫렸다.'],
    },
    explore: {
      great: ['{lead}가 숨은 통로를 찾아냈다.', '함정을 전부 피해 안쪽까지 들어갔다.'],
      ok: ['길을 더듬어 조사를 이어갔다.', '함정 몇 개를 비켜 지나갔다.'],
      poor: ['바닥이 꺼졌다. 서둘러 빠져나왔다.', '길을 잃을 뻔했다.'],
      fail: ['함정에 걸려 조사를 접었다.', '더 들어갈 수 없는 곳이었다.'],
    },
    gather: {
      great: ['재료가 넘쳐나 수레가 모자랐다.', '좋은 자리를 먼저 찾아 한 번에 거뒀다.'],
      ok: ['꾸준히 재료를 모아 돌아왔다.', '무리 없이 수레를 채웠다.'],
      poor: ['절반 정도만 모았다.', '날씨가 나빠 작업이 더뎠다.'],
      fail: ['빈 손으로 돌아섰다.', '재료가 상해 쓸 수 없었다.'],
    },
    scout: {
      great: ['적의 배치를 정확히 그려왔다.', '발자국 하나 남기지 않고 끝냈다.'],
      ok: ['필요한 정보를 얻었다.', '눈에 띄지 않게 둘러보고 왔다.'],
      poor: ['들킬 뻔했지만 일부 정보는 얻었다.', '절반만 보고 물러났다.'],
      fail: ['발각되어 급히 도망쳤다.', '아무것도 얻지 못했다.'],
    },
    rescue: {
      great: ['경비를 소리 없이 제압하고 {client}를 구했다.', '들키기 전에 문을 열었다.'],
      ok: ['교전 끝에 {client}를 데리고 나왔다.', '탈출로를 확보해 빠져나왔다.'],
      poor: ['{client}를 업고 겨우 빠져나왔다.', '추격을 뿌리치느라 진을 뺐다.'],
      fail: ['경비가 너무 많았다. 구출에 실패했다.', '{client}를 두고 물러서야 했다.'],
    },
  };

  // 결과 계산: 시드 고정(퀘스트 시드 + 편성). 반환은 저장 가능한 순수 객체.
  const SURPRISE_P = .17;
  const SURPRISES = ['예상치 못한 기습이 {p} 도중 덮쳤다.', '갑작스러운 폭우로 {p}이(가) 꼬였다.', '지도에 없는 골짜기가 길을 막았다.', '낯선 무리가 끼어들어 {p}이(가) 어지러워졌다.'];
  function resolve(s, q, ids) {
    const members = partyMembers(s, ids), T = TYPES[q.type];
    const R = rng((q.seed ^ hash(ids.join(','))) >>> 0);
    const lead = members.slice().sort((a, b) => b.level - a.level)[0];
    const heal = Math.min(.5, members.reduce((a, m) => a + skillBonus(m).heal + (m.job === 'cleric' ? .18 : 0), 0));
    const lukAvg = members.reduce((a, m) => a + stats(m, s).luk, 0) / members.length;
    const variance = members.reduce((a, m) => a + traitSum(m, 'variance'), 0);
    const hp = {}; members.forEach(m => { hp[m.id] = m.hp; });
    const down = {};
    const events = [];
    let clientHp = 100, score = 0;
    const dur = expDuration(s, q, members);
    const n = T.weights.length;
    const bonus = { goldMul: 0, mats: 0, chest: false };
    events.push({ at: 0, kind: 'depart', text: `${members.map(m => m.name).join(', ')} 출발.`, fx: 'poof' });
    T.weights.forEach(([pname, w, pm], i) => {
      const req = requiredPower(s, q, pm);
      const base = phaseScore(q, w, members, s) / req;
      const noise = .85 + .3 * R() + clamp(lukAvg / 260, 0, .12) + (R() - .5) * 2 * variance;
      // 돌발 상황: 기습, 악천후, 함정. 위임해도 가끔 크게 틀어진다
      let surprise = 1; const sp = SURPRISE_P + q.rank * .03;
      if (R.chance(sp)) { surprise = .4 + .25 * R(); events.push({ at: round(dur * (i + .6) / (n + 1)), kind: 'surprise', phase: pname, text: R.pick(SURPRISES).replace('{p}', pname), fx: 'blunt', dmg: [] }); }
      const ratio = base * noise * surprise;
      const qual = qualityOf(ratio);
      score += QSC[qual];
      // 피해
      let pool = req * .9 * T.hazard * clamp(1.35 - ratio, .03, 1.3);
      if (q.type === 'explore' && pname === '함정' && !members.some(m => JOBS[m.job].role === 'scout') && qual !== 'great') pool *= 1.4;
      const dmgLines = [];
      if (pool > 0.4) {
        const targets = Math.min(members.length, qual === 'fail' ? 2 : 1 + (R.chance(.35) ? 1 : 0));
        const weights = members.map(m => (JOBS[m.job].role === 'front' ? 2.2 : 1) * (hp[m.id] > 0 ? 1 : 0.1));
        for (let k = 0; k < targets; k++) {
          let tot = weights.reduce((a, b) => a + b, 0), r = R() * tot, idx = 0;
          for (idx = 0; idx < members.length; idx++) { r -= weights[idx]; if (r <= 0) break; }
          idx = Math.min(idx, members.length - 1);
          const m = members[idx];
          const st = stats(m, s);
          let d = pool * 3.6 / targets * (22 / (22 + st.def)) * traitProd(m, 'dmg') * (1 - heal);
          if (qual === 'fail') d *= traitProd(m, 'failDmg');
          d = Math.max(1, round(d));
          hp[m.id] -= d;
          dmgLines.push([m.id, d]);
          if (hp[m.id] <= st.hp * .2 && !down[m.id]) { down[m.id] = true; hp[m.id] = Math.max(0, hp[m.id]); }
        }
      }
      if (heal > 0 && qual !== 'fail') {
        members.forEach(m => { const st = stats(m, s); if (hp[m.id] > 0) hp[m.id] = Math.min(st.hp, hp[m.id] + round(st.hp * .05 * (heal / .2))); });
      }
      if (q.type === 'escort') clientHp -= clamp(1.4 - ratio, 0, 1.4) * 34;
      if (q.type === 'explore' && qual === 'great' && R.chance(.5)) { bonus.chest = true; bonus.mats += 2 + q.rank * 2; bonus.goldMul += .12; }
      let line = R.pick(LINES[q.type][qual]).replace('{lead}', lead.name).replace('{enemy}', q.enemy).replace('{client}', q.client || '의뢰인').replace('{region}', REGIONS[q.region].name);
      const tm = R.pick(members), tl = tm.traits.map(t => TRAITS[t].line).filter(Boolean);
      if (tl.length && R.chance(.45)) line += ' ' + R.pick(tl).replace('{n}', tm.name);
      events.push({
        at: round(dur * (i + 1) / (n + 1)), kind: qual, phase: pname, ratio: +ratio.toFixed(2), text: line, dmg: dmgLines,
        fx: qual === 'great' ? 'crit' : qual === 'ok' ? 'hit' : qual === 'poor' ? 'blunt' : 'blunt',
      });
    });
    const avg = score / n;
    let result = avg >= 1.5 ? 'great' : avg >= .85 ? 'success' : avg >= .4 ? 'partial' : 'fail';
    if (q.type === 'escort' && clientHp <= 0) result = 'fail';
    if (q.type === 'escort' && clientHp <= 30 && result === 'great') result = 'success';
    const mulBy = { great: 1.3, success: 1, partial: .5, fail: 0 }[result];
    const gmul = 1 + members.reduce((a, m) => a + (traitSum(m, 'gold') + skillBonus(m).gold), 0) / members.length + Math.min(.2, Math.floor(s.legacyScore / 10) * .01 || 0) + bonus.goldMul;
    const mmul = 1 + members.reduce((a, m) => a + traitSum(m, 'mats') + skillBonus(m).mats + (m.job === 'alchemist' ? .2 : 0), 0) / members.length;
    const gmulR = gmul + .04 * regLevel(s, q.region) + (guildRank(s) === 1 ? .05 : 0) + tre(s, 'gold');
    const rewards = {
      gold: round(q.gold * 1.5 * mulBy * gmulR),
      mats: round((q.mats + bonus.mats) * (result === 'fail' ? 0 : Math.max(.5, mulBy)) * mmul),
      rep: result === 'fail' ? -Math.max(1, round(q.rep * .5)) : round(q.rep * (result === 'partial' ? .4 : result === 'great' ? 1.25 : 1) * (1 + tre(s, 'rep'))),
      intel: q.type === 'scout' && result !== 'fail' ? (result === 'partial' ? 1 : 2) : 0,
      recruit: q.type === 'rescue' && (result === 'success' || result === 'great') && R.chance(.55),
    };
    // 경험치: 파티가 클수록 1인당 몫이 줄어든다
    const xpBase = (12 + q.rank * 14) * ({ great: 1.3, success: 1, partial: .6, fail: .3 }[result]);
    const share = xpBase / (.6 + .2 * members.length);
    const xp = {}; members.forEach(m => { xp[m.id] = round(share * (1 + traitSum(m, 'xp') + skillBonus(m).xp + tre(s, 'xp'))); });
    const endText = ({ great: '완벽한 성공. 보고서가 자랑스럽게 쓰였다.', success: '의뢰를 완수했다.', partial: '절반의 성과로 돌아왔다.', fail: '의뢰에 실패하고 돌아왔다.' })[result];
    events.push({ at: dur, kind: 'return', text: endText, fx: result === 'fail' ? null : 'confetti' });
    const injured = Object.keys(down).map(Number);
    return { result, hp, down: injured, rewards, xp, events, dur, clientHp: round(clientHp), score: +avg.toFixed(2) };
  }
  // 같은 파티로 시드를 바꿔 여러 번 돌려 본 성공 비율(승률). 상태는 건드리지 않는다
  function odds(s, q, ids, n) {
    n = n || 48; let ok = 0, gr = 0, fl = 0;
    for (let i = 0; i < n; i++) {
      const r = resolve(s, Object.assign({}, q, { seed: (q.seed + (i + 1) * 7919) >>> 0 }), ids).result;
      if (r === 'success' || r === 'great') ok++; if (r === 'great') gr++; if (r === 'fail') fl++;
    }
    return { win: ok / n, great: gr / n, fail: fl / n, n, wins: ok };
  }
  function expDuration(s, q, members) {
    const sp = members.reduce((a, m) => a + stats(m, s).spd, 0) / Math.max(1, members.length);
    const lvl = members.reduce((a, m) => a + m.level, 0) / members.length;
    return round(q.dur * clamp(1.28 - sp / (22 + lvl * 1.2), .72, 1.15));
  }

  // ---------- 행동 ----------
  function canDispatch(s, q, ids) {
    const members = partyMembers(s, ids);
    if (!q) return '의뢰가 없다';
    if (members.length < q.min) return `최소 ${q.min}명 필요`;
    if (members.length > q.max) return `최대 ${q.max}명`;
    if (members.some(m => m.status !== 'idle' && m.status !== 'resting')) return '쉬는 용병만 보낼 수 있다';
    if (new Set(ids).size !== ids.length) return '중복 편성';
    if (q.personal && (ids.length !== 1 || ids[0] !== q.personal)) return '개인 의뢰는 본인 혼자만 갈 수 있다';
    if (TIERS[s.tier] == null) return '';
    return '';
  }
  function dispatch(s, qid, ids) {
    const q = s.board.find(x => x.id === qid);
    const err = canDispatch(s, q, ids);
    if (err) return { ok: false, err };
    const members = partyMembers(s, ids);
    const out = resolve(s, q, ids);
    const exp = { id: s.nextId++, qid: q.id, quest: q, ids: ids.slice(), start: s.t, end: s.t + out.dur, out, shown: 0, auto: !!s._auto };
    s.board = s.board.filter(x => x.id !== qid);
    members.forEach(m => { m.status = 'away'; m.expId = exp.id; m.training = false; });
    if ((s.intel[q.region] || 0) > 0) s.intel[q.region]--;
    s.exps.push(exp);
    s.stats.dispatched++; s.lastDispatchT = s.t;
    s.codex.regions[q.region] = true;
    s.codex.types[q.type] = (s.codex.types[q.type] || 0);
    pushLog(s, `「${q.title}」 출정: ${members.map(m => m.name).join(', ')}`, 'go');
    fx(s, { kind: 'poof', ids: ids.slice() });
    return { ok: true, exp };
  }

  function levelUp(s, m) {
    let ups = 0;
    while (m.level < LEVEL_CAP && m.xp >= xpNeed(m.level)) {
      m.xp -= xpNeed(m.level); m.level++; m.sp++; ups++;
      m.hp = Math.min(stats(m, s).hp, m.hp + round(stats(m, s).hp * .25));
    }
    if (m.level >= LEVEL_CAP) m.xp = 0;
    if (ups) {
      setExpr(m, 'happy', s, DAY * .5);
      pushLog(s, `${m.name}이(가) ${m.level}레벨이 되었다.`, 'up');
      fx(s, { kind: 'levelup', id: m.id });
    }
    return ups;
  }

  function finishExp(s, e) {
    const q = e.quest, o = e.out, members = partyMembers(s, e.ids);
    const ok = o.result === 'success' || o.result === 'great';
    members.forEach(m => {
      m.status = 'idle'; m.expId = 0; m.quests++;
      const st = stats(m, s);
      m.hp = clamp(o.hp[m.id] != null ? o.hp[m.id] : m.hp, 0, st.hp);
      m.xp += o.xp[m.id] || 0;
      m.age += 0;
      if (o.down.includes(m.id)) {
        m.status = 'injured'; m.injuryCount++; s.stats.injuries++;
        m.hp = Math.max(1, round(st.hp * .05));
        m.injuredUntil = s.t + round(DAY * 1.1 * Math.max(.25, 1 - .15 * s.fac.clinic) /* b70: 의무실 고레벨 음수 방지 하한 25% */ * (1 - tre(s, 'inj')));
        setExpr(m, 'fear', s, DAY);
        pushLog(s, `${m.name}이(가) 중상을 입고 쓰러졌다.`, 'bad');
        fx(s, { kind: 'hurt', id: m.id });
      } else if (o.result === 'great') { setExpr(m, m.job === 'rogue' || m.traits.includes('greedy') ? 'sly' : 'happy', s); }
      else if (o.result === 'fail') { setExpr(m, 'angry', s); m.loyalty = clamp(m.loyalty - 4, 0, 100); }
      else if (o.result === 'success') { setExpr(m, 'happy', s, DAY * .35); m.loyalty = clamp(m.loyalty + 1, 0, 100); }
      levelUp(s, m);
    });
    if (o.result === 'great') { const l = members.slice().sort((a, b) => b.level - a.level)[0]; if (l.status !== 'injured') setExpr(l, 'dominant', s); }
    s.gold += o.rewards.gold;
    s.stats.goldEarned += o.rewards.gold;
    { s.regRep = s.regRep || {}; const before = regLevel(s, q.region); s.regRep[q.region] = Math.max(0, (s.regRep[q.region] || 0) + (o.result === 'fail' ? -1 : o.result === 'great' ? 2 : o.result === 'partial' ? 0 : 1)); const after = regLevel(s, q.region); if (after > before) pushLog(s, `${REGIONS[q.region].name} 사람들이 길드를 믿기 시작했다. 신뢰 Lv${after}: 보수 +${after * 4}%`, 'up'); else if (after < before) pushLog(s, `${REGIONS[q.region].name}에서 길드의 평이 나빠졌다.`, 'warn'); }
    s.mats = Math.min(matCap(s), s.mats + o.rewards.mats);
    if (s.mats >= matCap(s) && s.lastFullDay !== s.day) { s.lastFullDay = s.day; warn(s, '창고가 가득 찼다. 재료가 버려진다.'); }
    s.rep = Math.max(0, s.rep + o.rewards.rep);
    s.peakRep = Math.max(s.peakRep, s.rep);
    if (o.rewards.intel) s.intel[q.region] = (s.intel[q.region] || 0) + o.rewards.intel;
    if (ok) {
      s.stats.wins++; s.codex.enemies[q.enemy] = (s.codex.enemies[q.enemy] || 0) + 1; s.codex.types[q.type] = (s.codex.types[q.type] || 0) + 1;
      if (o.result === 'great') s.stats.great++;
      // 후속 의뢰: 의뢰인이 있는 호위/구출을 성공하면 같은 지역에서 의뢰인이 다시 찾아온다
      if (q.client && !q.chain && (q.type === 'escort' || q.type === 'rescue') && s.board.length < boardCap(s) + 2 && !s.board.some(x => x.chain) && s.day - (s.lastChainDay || -9) >= 3) {
        const R2 = rnd(s); if (R2.chance(o.result === 'great' ? .4 : .2)) {
          let n = null; for (let k = 0; k < 40 && !n; k++) { const c = genQuest(s, R2, q.rank); if (c.region === q.region && c.client && (c.type === 'escort' || c.type === 'rescue') && !c.exped && !c.exam && !s.board.some(x => x.title === c.title)) n = c; }
          if (n) { n.chain = 1; n.title = '[후속] ' + (n.client ? n.title.split(n.client).join(q.client) : n.title); n.client = q.client; n.gold = Math.round(n.gold * 1.3); n.rep = Math.round(n.rep * 1.3); n.expire = s.day + 5; s.lastChainDay = s.day; s.board.push(n); pushLog(s, `${josaFix(q.client, '이/가')} 다시 찾아와 새 의뢰를 맡겼다.`, 'good'); }
        }
      }
      s.stats.cleanStreak = o.down.length ? 0 : s.stats.cleanStreak + 1;
    } else if (o.result === 'fail') { s.stats.fails++; s.stats.cleanStreak = 0; }
    else { s.stats.cleanStreak = o.down.length ? 0 : s.stats.cleanStreak; }
    if (ok && q.personal) { const mm = mercById(s, q.personal); if (mm) { mm.personalDone = true; const pt = q.ptrait || 'pt_veteran'; if (!mm.traits.includes(pt)) { mm.traits.push(pt); pushLog(s, mm.name + '이(가) 개인 의뢰를 완수하고 특성 \'' + TRAITS[pt].name + '\'을(를) 얻었다!', 'good'); fx(s, { kind: 'levelup', id: mm.id }); } } }
    if (o.rewards.recruit) {
      const R = rnd(s);
      const m = makeMerc(s, R, { level: clamp(q.rank * 3 + 2, 1, LEVEL_CAP) });
      m.status = 'cand';
      s.cands.push({ m, cost: 0, free: true });
      pushLog(s, `구출된 ${m.name}(${JOBS[m.job].name})이(가) 길드에 합류하고 싶어 한다.`, 'good');
      fx(s, { kind: 'recruit' });
    }
    const tag = { great: '대성공', success: '성공', partial: '부분 성공', fail: '실패' }[o.result];
    pushLog(s, `「${q.title}」 ${tag}. 금 ${o.rewards.gold >= 0 ? '+' : ''}${o.rewards.gold}, 평판 ${o.rewards.rep >= 0 ? '+' : ''}${o.rewards.rep}${o.rewards.mats ? ', 재료 +' + o.rewards.mats : ''}`, ok ? 'good' : (o.result === 'fail' ? 'bad' : 'info'));
    fx(s, { kind: o.result === 'fail' ? 'fail' : 'done', result: o.result, rewards: o.rewards, ids: e.ids.slice() });
    if (q.exam && s.exam) {
      if (o.result === 'success' || o.result === 'great') { s.tier = s.exam.to; s.exam = null; pushLog(s, `승급 시험에 합격했다. 길드 등급: ${TIERS[s.tier].name}`, 'up'); fx(s, { kind: 'done', result: 'great', rewards: o.rewards, ids: e.ids.slice() }); if (!s.treas || s.treas.crown == null) findTreasure(s, '승급 기념으로'); }
      else pushLog(s, '승급 시험에 떨어졌다. 곧 다시 시험 의뢰가 붙는다.', 'warn');
    } else if (!s.exam && !q.exam && s.tier < tierOf(s.peakRep) - 5) s.tier = tierOf(s.peakRep);
    if (q.rank >= 3 && (o.result === 'great' || o.result === 'success') && rnd(s).chance(o.result === 'great' ? .07 : .025)) findTreasure(s, '의뢰 끝에');
    s.exps = s.exps.filter(x => x.id !== e.id);
    checkAch(s);
  }
  function warn(s, msg) { s.fxq.push({ kind: 'warn', text: msg }); pushLog(s, msg, 'warn'); }

  function checkAch(s) {
    ACHIEVEMENTS.forEach(([id, name, desc, test]) => {
      if (!(id in s.ach) && test(s)) {
        s.ach[id] = s.day;
        pushLog(s, `업적 달성: ${name}`, 'ach');
        fx(s, { kind: 'ach', text: name });
      }
    });
  }

  function hire(s, cid) {
    const c = s.cands.find(x => x.m.id === cid);
    if (!c) return { ok: false, err: '후보가 없다' };
    if (s.mercs.length >= rosterCap(s)) return { ok: false, err: '정원이 가득 찼다 (숙소를 키우자)' };
    if (s.gold < c.cost) return { ok: false, err: '금이 모자란다' };
    s.gold -= c.cost; s.stats.spentToday += c.cost;
    s.cands = s.cands.filter(x => x !== c);
    c.m.status = 'idle'; c.m.hired = s.t; c.m.hp = stats(c.m, s).hp;
    addMerc(s, c.m);
    if (c.m.inherit) { s.stats.inherited++; pushLog(s, `${c.m.name}이(가) 선배의 특성 '${TRAITS[c.m.traits[0]].name}'을(를) 이어받았다.`, 'good'); }
    pushLog(s, `${c.m.name}(${JOBS[c.m.job].name})을(를) 고용했다.`, 'info');
    fx(s, { kind: 'poof', ids: [c.m.id] });
    checkAch(s);
    return { ok: true, m: c.m };
  }
  function retire(s, id, why) {
    const m = mercById(s, id);
    if (!m || m.status === 'away') return { ok: false, err: '지금은 보낼 수 없다' };
    s.mercs = s.mercs.filter(x => x !== m);
    const kind = (why || '은퇴') === '은퇴' && (m.quests || 0) >= 5; // 5회 이상 의뢰를 한 용병이 스스로 물러나면 작별 선물을 남긴다(채용 후 바로 은퇴시켜 금을 버는 것을 막음) (b65)
    const MEMO = ['다음 세대가 나보다 멀리 가길 바란다.', '길드 문 앞 우물물이 제일 그리울 거다.', '실패한 날도 결국 다 이야기가 됐다.', '내 자리를 맡을 녀석에게 잘 부탁한다.', '여기서 보낸 시간이 헛되지 않았다.'];
    const gift = kind ? 20 + m.level * 12 : 0, repGift = kind ? Math.max(1, Math.round(m.level / 3)) : 0, memo = kind ? MEMO[Math.abs(m.seed | 0) % MEMO.length] : '';
    if (kind) { s.gold += gift; s.rep += repGift; }
    s.hall.push({ id: m.id, name: m.name, job: m.job, level: m.level, quests: m.quests, traits: m.traits.slice(), seed: m.seed, ov: m.ov, day: s.day, why: why || '은퇴', memo, gift, repGift });
    if (s.hall.length > 60) s.hall.shift();
    s.legacy.push(m.traits[0]);
    s.stats.retired++;
    s.legacyScore = (s.legacyScore || 0) + m.level;
    pushLog(s, `${m.name}(${JOBS[m.job].name} Lv${m.level})이(가) ${why || '은퇴'}했다. 특성 '${TRAITS[m.traits[0]].name}'은(는) 후배에게 이어진다.${kind ? ' 작별 선물로 금 +' + gift + ', 평판 +' + repGift + '.' : ''}`, 'info');
    fx(s, { kind: 'retire', id: m.id });
    checkAch(s);
    return { ok: true };
  }
  function upgradeFacility(s, f) {
    const F = FACILITIES[f];
    if (s.fac[f] >= F.max) return { ok: false, err: '최대 레벨' };
    const c = facCost(s, f);
    if (s.gold < c.gold) return { ok: false, err: '금이 모자란다' };
    if (s.mats < c.mats) return { ok: false, err: '재료가 모자란다' };
    s.gold -= c.gold; s.mats -= c.mats; s.stats.spentToday += c.gold;
    s.fac[f]++;
    pushLog(s, `${F.name}이(가) ${s.fac[f]}레벨이 되었다.`, 'up');
    fx(s, { kind: 'build', fac: f });
    checkAch(s);
    return { ok: true };
  }
  function learnSkill(s, id, idx) {
    const m = mercById(s, id);
    if (!m) return { ok: false, err: '용병 없음' };
    if (m.skills.includes(idx)) return { ok: false, err: '이미 익힘' };
    const req = NODE_REQ[idx];
    if (req != null && !m.skills.includes(req)) return { ok: false, err: '선행 스킬이 필요하다' };
    if (m.sp < NODE_COST[idx]) return { ok: false, err: '스킬 포인트 부족' };
    m.sp -= NODE_COST[idx]; m.skills.push(idx);
    const hpOld = stats(m, s).hp;
    m.hp = Math.min(stats(m, s).hp, m.hp + (stats(m, s).hp - hpOld));
    return { ok: true };
  }
  function upgradeGear(s, id) {
    const m = mercById(s, id);
    if (!m) return { ok: false, err: '용병 없음' };
    if (m.gear >= s.fac.smithy) return { ok: false, err: s.fac.smithy ? '대장간 레벨이 낮다' : '대장간이 필요하다' };
    const c = gearCost(m);
    if (s.gold < c.gold) return { ok: false, err: '금이 모자란다' };
    if (s.mats < c.mats) return { ok: false, err: '재료가 모자란다' };
    s.gold -= c.gold; s.mats -= c.mats; s.stats.spentToday += c.gold; m.gear++;
    fx(s, { kind: 'gear', id: m.id });
    return { ok: true };
  }
  function setTraining(s, id, on) {
    const m = mercById(s, id);
    if (!m || m.status !== 'idle') return { ok: false, err: '쉬고 있는 용병만 가능' };
    if (on) {
      const used = s.mercs.filter(x => x.training).length;
      if (used >= s.fac.yard + 1 && !m.training) return { ok: false, err: '훈련 자리가 없다' };
    }
    m.training = !!on;
    return { ok: true };
  }

  // ---------- 시간 ----------
  function tick(s, dt) {
    // dt: 게임 분. 너무 크면 쪼갠다.
    while (dt > 0) {
      const step = Math.min(dt, 10);
      stepOnce(s, step);
      dt -= step;
    }
  }
  function stepOnce(s, dt) {
    s.t += dt;
    // 부상, 휴식, 훈련
    const dorm = 1 + .35 * (s.fac.dorm - 1), clinic = 1 + .45 * s.fac.clinic;
    s.mercs.forEach(m => {
      const st = stats(m, s);
      if (m.status === 'injured') {
        m.hp = Math.min(st.hp * .5, m.hp + st.hp * .5 * dt / (DAY * 1.1));
        if (s.t >= m.injuredUntil) { m.status = 'idle'; pushLog(s, `${m.name}이(가) 일어났다.`, 'info'); }
      } else if (m.status === 'idle' || m.status === 'resting') {
        if (m.hp < st.hp) {
          m.hp = Math.min(st.hp, m.hp + st.hp * .12 * (dt / HOUR) * dorm * clinic * traitProd(m, 'rest'));
        }
        if (m.training) {
          m.xp += (.9 + .5 * s.fac.yard) * (dt / HOUR) * (1 + traitSum(m, 'xp'));
          if (m.xp >= xpNeed(m.level)) levelUp(s, m);
        }
      }
    });
    // 원정 진행: 이벤트 노출
    s.exps.slice().forEach(e => {
      const el = s.t - e.start;
      while (e.shown < e.out.events.length && e.out.events[e.shown].at <= el) {
        const ev = e.out.events[e.shown++];
        e.lastEvent = ev;
        if (ev.kind !== 'depart' && ev.kind !== 'return') fx(s, { kind: 'event', exp: e.id, ev: ev.kind, fx: ev.fx });
      }
      if (s.t >= e.end) {
        try { finishExp(s, e); }
        catch (err) { // 안전장치: 정산 중 오류가 나도 원정이 남아 게임이 멈추지 않게 한다
          s.exps = s.exps.filter(x => x !== e);
          partyMembers(s, e.ids).forEach(m => { if (m.status === 'away') { m.status = 'idle'; m.expId = 0; } });
          pushLog(s, `「${e.quest.title}」 정산에 문제가 있어 파티를 불러들였다.`, 'warn');
        }
      }
    });
    // 안전장치: 끝났어야 할 원정이 남아 있으면 강제로 정리한다
    s.exps.slice().forEach(e => {
      if (s.t > e.end + 30 || !e.ids.some(id => mercById(s, id))) {
        s.exps = s.exps.filter(x => x !== e);
        partyMembers(s, e.ids).forEach(m => { if (m.status === 'away') { m.status = 'idle'; m.expId = 0; } });
        pushLog(s, `「${e.quest.title}」 파티가 길을 잃어 되돌아왔다.`, 'warn');
      }
    });
    if (Math.floor(s.t / 240) !== Math.floor((s.t - dt) / 240)) refreshBoard(s); // 4시간마다 의뢰판 보충
    // 하루 경계
    const day = Math.floor(s.t / DAY);
    while (s.day < day) { s.day++; newDay(s); }
    if (s.settings.mode !== 'manual' && s.t - s.lastAutoAt >= 15) { s.lastAutoAt = s.t; autopilot(s); }
  }

  function newDay(s) {
    s.stats.spentToday = 0;
    try { eventStep(s); } catch (e) { /* 이벤트 오류가 게임을 멈추지 않게 */ }
    try { guildEvent(s); } catch (e) { /* 이벤트 오류가 게임을 멈추지 않게 */ }
    try { rivalStep(s); wageAsk(s); examStep(s); seasonStep(s); } catch (e) { console.error(e); }
    // 임금
    const wages = s.mercs.reduce((a, m) => a + wageOf(m), 0);
    if (s.gold >= wages) { s.gold -= wages; s.wagesPaid = true; if (wages) pushLog(s, `임금 ${wages}금을 지급했다.`, 'info'); }
    else {
      s.wagesPaid = false;
      const paid = Math.max(0, s.gold); s.gold -= paid;
      warn(s, `임금을 못 줬다 (${wages - paid}금 부족). 충성이 떨어진다.`);
      s.mercs.forEach(m => { m.loyalty = clamp(m.loyalty - 8 * (1 + traitSum(m, 'wageSens')), 0, 100); setExpr(m, 'hungry', s, DAY); });
    }
    s.gold = Math.max(s.gold, -200);
    // 나이, 이탈, 은퇴
    const R = rnd(s);
    s.mercs.slice().forEach(m => {
      m.age++;
      if (m.status === 'away') return;
      if (m.loyalty <= 5) { retire(s, m.id, '떠나'); return; }
      if (s.wagesPaid) m.loyalty = clamp(m.loyalty + 1, 0, 100);
      if ((m.age > 55 && R.chance((m.age - 55) / 160)) || (m.injuryCount >= 4 && R.chance(.12))) retire(s, m.id, '은퇴');
    });
    refreshBoard(s);
    refreshCands(s);
    if (s.mercs.length < 2 && s.gold < 40 && !s.cands.some(c => c.free)) {
      const m = makeMerc(s, R, { level: 1 }); m.status = 'cand';
      s.cands.push({ m, cost: 0, free: true });
      pushLog(s, `떠돌이 ${m.name}이(가) 길드 문을 두드렸다. 공짜로 일하겠다고 한다.`, 'good');
    }
    if (s.settings.mode === 'full') s.stats.delegDays++;
    if (s.mercs.some(m => m.status === 'injured')) warn(s, '부상자가 있다. 의무실을 키우면 빨리 낫는다.');
    checkAch(s);
  }

  // ---------- 위임 ----------
  function riskTarget(s) { return .85 + (1 - s.settings.risk / 100) * .55; } // 위험 허용도가 낮을수록 높은 예상치를 요구
  function idleMercs(s) { return s.mercs.filter(m => m.status === 'idle' && m.hp >= stats(m, s).hp * s.settings.restPct / 100); }
  function combos(arr, k) {
    const out = [];
    (function rec(start, cur) {
      if (cur.length === k) { out.push(cur.slice()); return; }
      for (let i = start; i < arr.length; i++) { cur.push(arr[i]); rec(i + 1, cur); cur.pop(); }
    })(0, []);
    return out;
  }
  // 이 의뢰에 가장 알맞은 편성: 목표 예상치를 넘는 가장 작은 파티, 없으면 가장 좋은 파티
  function bestParty(s, q, pool, target) {
    pool = q.personal ? (pool || s.mercs).filter(m => m.id === q.personal) : (pool || idleMercs(s)).slice().sort((a, b) => b.level - a.level).slice(0, 10);
    let best = null, bestMeet = null;
    for (let k = q.min; k <= Math.min(q.max, pool.length); k++) {
      for (const c of combos(pool, k)) {
        const ids = c.map(m => m.id), e = estimate(s, q, ids);
        if (!best || e.ratio > best.e.ratio) best = { ids, e };
        if (e.ratio >= target) {
          // 같은 목표를 넘는 파티 중, 평균 레벨이 낮은 쪽을 우선(경험치 분배) 하되 예상치가 높은 쪽을 약간 선호
          const lvl = c.reduce((a, m) => a + m.level, 0) / c.length;
          const sc = -k * 2 - lvl * .15 + e.ratio * .5;
          if (!bestMeet || sc > bestMeet.sc) bestMeet = { ids, e, sc };
        }
      }
    }
    return bestMeet ? { ids: bestMeet.ids, e: bestMeet.e, meets: true } : best ? { ids: best.ids, e: best.e, meets: false } : null;
  }
  function questValue(q, focus) { const w = { bal: [1, 3, 2], gold: [2, 1, 1], rep: [.6, 6, 1], mats: [.8, 2, 5] }[focus || 'bal'] || [1, 3, 2]; return (q.gold * w[0] + q.rep * w[1] + q.mats * w[2]) / q.dur; }

  function autopilot(s) {
    const mode = s.settings.mode;
    // 쉬어야 할 용병은 자동 휴식 상태 (idle 유지, 선택에서 제외됨)
    s.mercs.forEach(m => { if (m.status === 'idle') m.status = hpLow(s, m) ? 'resting' : 'idle'; else if (m.status === 'resting' && !hpLow(s, m, 1.12)) m.status = 'idle'; });
    // 훈련: 쉬는 용병 중 파견되지 않은 쪽
    const slots = s.fac.yard + 1;
    let used = s.mercs.filter(m => m.training).length;
    s.mercs.filter(m => (m.status === 'idle' || m.status === 'resting') && !m.training).forEach(m => { if (used < slots && m.level < LEVEL_CAP) { m.training = true; used++; } });
    if (mode !== 'full') return;
    s._auto = true;
    const rules = s.settings.rules || (s.settings.rules = defaultRules());
    // 파견
    let guard = 0;
    while (guard++ < 4) {
      const idle = idleMercs(s).filter(m => m.stance !== 'stay');
      if (idle.length < 2) break;
      // 오래 놀면 기준을 조금씩 낮춘다: 위임이 멈춘 것처럼 보이지 않게
      const waited = s.t - (s.lastDispatchT || 0);
      const target = Math.max(.88, riskTarget(s) - Math.min(.3, waited / 300 * .3));
      let pick = null;
      s.board.forEach(q => {
        if (q.rank > rules.maxRank || q.gold < rules.minGold) return;
        const bp = bestParty(s, q, idle, target);
        if (!bp || !bp.meets) return;
        const val = questValue(q, rules.focus) * (q.exped ? 2.4 : q.exam ? 4 : 1) * (1 + (q.rank + 1) * .06);
        if (!pick || val > pick.val) pick = { q, bp, val };
      });
      if (!pick) break;
      // 훈련 중인 용병도 파견 가능하므로 훈련 해제
      const r = dispatch(s, pick.q.id, pick.bp.ids);
      if (!r.ok) break;
    }
    // 투자
    const budgetLeft = () => Math.max(0, Math.max(s.settings.budget, Math.floor(s.gold * .12)) - s.stats.spentToday);
    const reserve = s.settings.reserve + s.mercs.reduce((a, m) => a + wageOf(m), 0) * 2;
    // 고용: 정원 여유가 있고 부족한 역할 보충
    if (rules.hire && s.mercs.length < rosterCap(s) && s.mercs.length < 10) {
      const need = roleNeed(s);
      const choices = s.cands.map(c => ({ c, sc: candScore(s, c, need) })).sort((a, b) => b.sc - a.sc);
      const top = choices[0];
      if (top && top.sc > 0 && (top.c.cost === 0 || (s.gold - top.c.cost >= reserve && budgetLeft() >= top.c.cost))) hire(s, top.c.m.id);
    }
    // 시설: 병목에 맞게
    const order = facPriority(s);
    if (rules.fac) for (const f of order) {
      const c = facCost(s, f);
      if (s.fac[f] >= FACILITIES[f].max) continue;
      if (s.gold - c.gold >= reserve && budgetLeft() >= c.gold && s.mats >= c.mats) { upgradeFacility(s, f); break; }
    }
    // 장비
    const sorted = s.mercs.slice().sort((a, b) => a.gear - b.gear);
    if (rules.gear) for (const m of sorted) {
      if (m.gear >= s.fac.smithy) continue;
      const c = gearCost(m);
      if (s.gold - c.gold >= reserve && budgetLeft() >= c.gold && s.mats >= c.mats) { upgradeGear(s, m.id); break; }
    }
    // 공방: 쌓인 재료와 금으로 보물을 만든다
    if (rules.craft) { const t = TREASURES.filter(x => x.how === 'craft' && (s.treas || {})[x.id] == null).sort((a, b) => a.gold - b.gold)[0]; if (t && s.gold - t.gold >= reserve && budgetLeft() >= t.gold && s.mats >= t.mats) craft(s, t.id); }
    // 전직: 조건을 채운 용병은 길드가 알아서 올려준다
    if (rules.cc) { for (const m of s.mercs) { if (m.status === 'away') continue; const o = classOptions(s, m).filter(x => x.ok && s.gold - x.gold >= reserve && budgetLeft() >= x.gold && s.mats >= x.mats)[0]; if (o) { changeClass(s, m.id, o.job); break; } } }
    // 스킬: 자동 학습
    if (rules.skill) s.mercs.forEach(m => {
      for (let i = 0; i < 6 && m.sp > 0; i++) learnSkill(s, m.id, i);
    });
    s._auto = false;
  }
  function hpLow(s, m, k) { return m.hp < stats(m, s).hp * (s.settings.restPct / 100) * (k || 1); }
  function roleNeed(s) {
    const cnt = { front: 0, heal: 0, scout: 0, back: 0, support: 0 };
    s.mercs.forEach(m => { cnt[JOBS[m.job].role]++; });
    return cnt;
  }
  function candScore(s, c, cnt) {
    const m = c.m, role = JOBS[m.job].role;
    let sc = m.level * .5 + (m.inherit ? 2 : 0);
    if (role === 'front' && cnt.front < 2) sc += 6;
    if (role === 'heal' && cnt.heal < 1) sc += 6;
    if (role === 'scout' && cnt.scout < 1) sc += 5;
    if (cnt[role] >= 3) sc -= 4;
    if (s.codex.jobs[m.job] == null) sc += 1.5;
    return sc - c.cost / 60;
  }
  function facPriority(s) {
    const o = [];
    if (s.mercs.length >= rosterCap(s) - 0) o.push('dorm');
    if (s.fac.clinic < 1) o.push('clinic');
    if (s.fac.smithy < 1) o.push('smithy');
    if (s.mats >= matCap(s) * .85) o.push('store');
    o.push('yard', 'tavern', 'clinic', 'smithy', 'dorm', 'store');
    return o;
  }

  // ---------- 저장 ----------
  // ---------- 자리를 비운 사이 ----------
  function awaySnapshot(s) {
    return { t: s.t, day: s.day, gold: s.gold, mats: s.mats, rep: s.rep, tier: s.tier, wins: s.stats.wins, fails: s.stats.fails, great: s.stats.great, injuries: s.stats.injuries,
      retired: s.stats.retired, decided: s.stats.autoDecided || 0, earned: s.stats.goldEarned, ids: s.mercs.map(m => m.id), lv: s.mercs.reduce((a, m) => a + m.level, 0), fac: Object.assign({}, s.fac), disp: s.stats.dispatched };
  }
  function catchUp(s, minutes) {
    const b = awaySnapshot(s), start = s.t;
    s._auto = false;
    for (let left = minutes; left > 0; left -= 10) tick(s, Math.min(10, left));
    s.fxq.length = 0;
    const a = awaySnapshot(s);
    const joined = s.mercs.filter(m => !b.ids.includes(m.id)).map(m => m.name);
    const left = b.ids.filter(id => !s.mercs.some(m => m.id === id)).length;
    const facUp = Object.keys(a.fac).filter(k => a.fac[k] > b.fac[k]).map(k => ({ id: k, from: b.fac[k], to: a.fac[k] }));
    const notes = s.log.filter(l => l.t > start && l.kind !== 'info' && l.kind !== 'go').slice(-8).map(l => ({ t: l.t, msg: l.msg, kind: l.kind }));
    return { minutes, days: a.day - b.day, gold: Math.round(a.gold - b.gold), earned: Math.round(a.earned - b.earned), mats: a.mats - b.mats, rep: Math.round(a.rep - b.rep), tier: a.tier > b.tier ? a.tier : null,
      wins: a.wins - b.wins, fails: a.fails - b.fails, great: a.great - b.great, injuries: a.injuries - b.injuries, retired: a.retired - b.retired, levels: a.lv - b.lv, decided: a.decided - b.decided, dispatched: a.disp - b.disp, joined, left, facUp, notes };
  }
  function serialize(s) {
    const c = JSON.parse(JSON.stringify(s, (k, v) => (k === 'fxq' ? undefined : v)));
    c.fxq = [];
    return JSON.stringify(c);
  }
  function load(str) {
    const o = JSON.parse(str);
    if (!o || o.v !== SAVE_VER) throw new Error('버전이 다른 저장 데이터');
    o.fxq = [];
    o.legacyScore = o.legacyScore || 0; o.regRep = o.regRep || {}; o.treas = o.treas || {}; o.rivals = o.rivals || []; initRivals(o); o.pending = o.pending || []; o.queue = o.queue || []; o.evHist = o.evHist || {}; o.nextEvt = o.nextEvt || 0;
    o.settings = o.settings || {}; o.settings.rules = Object.assign(defaultRules(), o.settings.rules || {});
    return o;
  }

  const api = { rng, hash, hotRegion, newGame, tick, stats, estimate, odds, riskLabel, resolve, dispatch, hire, retire, upgradeFacility, learnSkill, upgradeGear, setTraining,
    bestParty, idleMercs, mercById, expressionOf, xpNeed, wageOf, hireCost, gearCost, rosterCap, matCap, facCost, boardCap, candCap, skillBonus, serialize, load, tierOf, decide, SGOALS, TREASURES, craft, classOptions, changeClass, tre, seasonOf, SEASONS, regLevel, guildRank, EVENTS: EV, catchUp, defaultRules,
    refreshBoard, refreshCands, autopilot, canDispatch, riskTarget, expDuration, partyMembers, DAY, HOUR, LEVEL_CAP, checkAch, setExpr, pushLog };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.GMSim = api;
})(typeof window !== 'undefined' ? window : globalThis);
