/* 몬스터 생성기. 개념(규칙표, 시드 해시 변형, 장단점 특성 쌍, 등급, 챔피언 승급, 보스 가문, 동시 공격 제한)만 참고했고
   코드와 스프라이트는 전부 직접 만들었다. 몸은 PixMerc 용병 모델의 변형이다. */
(function (root) {
  'use strict';
  const hash = (s) => { let h = 2166136261 >>> 0; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; };
  const rng = (seed) => { let a = (seed >>> 0) || 1; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };

  // 종 규칙표: 이름 키워드 -> 모습과 AI 유형. ai: rush(돌진) / skirmish(치고 빠짐) / bruiser(버팀) / caster(후열)
  const SPECIES = [
    { id: 'wolf',    kw: ['늑대', '들개', '개 ', '멧돼지'], race: 'beast', cls: ['rogue', 'warrior'], skin: ['tan', 'brown', 'dark'], hair: ['black', 'brown', 'white'], styles: ['spiky', 'mohawk', 'short'], gear: [null, 'headband'], ai: 'rush', fam: 'beast' },
    { id: 'bug',     kw: ['거미', '전갈', '박쥐', '슬라임'], race: 'beast', cls: ['rogue'], skin: ['dark', 'brown', 'pale'], hair: ['black', 'green', 'pink'], styles: ['spiky', 'bun'], gear: ['hood', null], ai: 'skirmish', fam: 'vermin' },
    { id: 'giant',   kw: ['얼음', '서리', '설원', '거인'], race: 'horned', cls: ['warrior'], skin: ['pale'], hair: ['white', 'blue'], styles: ['long', 'short'], gear: ['helm', null], ai: 'bruiser', fam: 'arcane' },
    { id: 'orc',     kw: ['고블린', '트롤', '거인', '오크'], race: 'orc', cls: ['warrior', 'rogue'], skin: ['orc'], hair: ['black', 'green', 'red'], styles: ['mohawk', 'short', 'bald'], gear: ['helm', 'headband', null], ai: 'bruiser', fam: 'orc' },
    { id: 'undead',  kw: ['해골', '미라', '망령', '유령'], race: 'horned', cls: ['warrior', 'archer'], skin: ['pale'], hair: ['white', 'black'], styles: ['bald', 'short'], gear: ['helm', null], ai: 'bruiser', fam: 'undead' },
    { id: 'spirit',  kw: ['마녀', '정령', '요정'], race: 'horned', cls: ['mage'], skin: ['pale', 'fair'], hair: ['blue', 'pink', 'white', 'green'], styles: ['long', 'bun'], gear: ['wizard', 'circlet'], ai: 'caster', fam: 'arcane' },
    { id: 'bandit',  kw: ['산적', '도적', '숲도적', '약탈'], race: 'human', cls: ['warrior', 'rogue', 'archer'], skin: ['fair', 'tan', 'brown', 'dark'], hair: ['black', 'brown', 'blond', 'red'], styles: ['short', 'spiky', 'ponytail', 'long'], gear: ['hood', 'headband', null], ai: 'skirmish', fam: 'bandit' },
    { id: 'beastman', kw: ['늑대 인간', '수인'], race: 'beast', cls: ['warrior'], skin: ['brown', 'dark'], hair: ['black', 'brown'], styles: ['mohawk', 'spiky'], gear: [null], ai: 'rush', fam: 'beast' },
  ];
  const FALLBACK = { id: 'rogue', kw: [], race: 'human', cls: ['warrior', 'rogue'], skin: ['fair', 'tan', 'brown'], hair: ['black', 'brown', 'red'], styles: ['short', 'spiky'], gear: ['hood', null], ai: 'rush', fam: 'bandit' };
  // 특성: 장점과 단점이 한 쌍. pow=공격, def=방어, spd=속도 (1.0 기준 배율)
  const TRAITS = [
    { id: 'frenzy',  name: '광폭',   up: { pow: 1.25 }, down: { def: .8 },  tint: 'red' },
    { id: 'tough',   name: '단단함', up: { def: 1.3 },  down: { spd: .8 },  tint: 'brown' },
    { id: 'quick',   name: '재빠름', up: { spd: 1.3 },  down: { def: .85 }, tint: 'blue' },
    { id: 'brutal',  name: '난폭',   up: { pow: 1.3 },  down: { spd: .85 }, tint: 'red' },
    { id: 'cowardly', name: '겁쟁이', up: { spd: 1.2 }, down: { pow: .8 },  tint: 'green' },
    { id: 'sly',     name: '교활',   up: { pow: 1.1, spd: 1.1 }, down: { def: .8 }, tint: 'pink' },
  ];
  const RANKS = { minion: { name: '졸개', scale: 1, traits: 0, hp: 2 }, elite: { name: '정예', scale: 1, traits: 1, hp: 3 }, boss: { name: '우두머리', scale: 2, traits: 2, hp: 5 } };
  const EYES = [0x2a2330, 0xb8412f, 0xe2b653, 0x4f8a4a, 0x3f68b8];
  // 보스 가문: 가문마다 보스 호칭과 졸개 구성
  const FAMILIES = { beast: ['무리의 어미', '송곳니 대장'], vermin: ['굴의 여왕', '독침 군주'], orc: ['전쟁 두목', '쇠뼈 족장'], undead: ['무덤 지기', '뼈의 왕'], arcane: ['폭풍의 마녀', '서리의 주인'], bandit: ['산채 두목', '붉은 칼'] };

  function speciesOf(name) { const n = String(name || ''); let best = null, bl = 0; SPECIES.forEach((s) => s.kw.forEach((k) => { const kk = k.trim(); if (n.includes(kk) && kk.length > bl) { best = s; bl = kk.length; } })); return best || FALLBACK; }

  /** id와 적 이름이 같으면 모습과 특성이 항상 같다. rank: minion|elite|boss. 챔피언 승급은 졸개 중 일부만. */
  function gen(id, enemyName, rank, o) {
    o = o || {};
    const sp = speciesOf(enemyName), R = rng(hash(id + '|' + enemyName));
    const pick = (a) => a[Math.floor(R() * a.length)];
    let champion = false;
    if (rank === 'minion' && R() < (o.championP === undefined ? .12 : o.championP)) { rank = 'elite'; champion = true; }
    const rk = RANKS[rank] || RANKS.minion;
    const ov = { race: sp.race, skin: pick(sp.skin), hair: pick(sp.hair), hairStyle: pick(sp.styles), headgear: pick(sp.gear), scar: R() < .35, eye: pick(EYES) };
    if (sp.race === 'beast') ov.ears = 'cat'; else if (sp.race === 'human' && R() < .15) ov.ears = 'pointed';
    if (sp.race === 'horned') ov.horns = true; else if (R() < .12) ov.horns = true;
    ov.beard = R() < .3 && sp.race !== 'horned' && sp.race !== 'beast';
    const traits = []; const pool = TRAITS.slice();
    for (let i = 0; i < rk.traits; i++) { const t = pool.splice(Math.floor(R() * pool.length), 1)[0]; traits.push(t); }
    const mod = { pow: 1, def: 1, spd: 1 };
    traits.forEach((t) => { [t.up, t.down].forEach((m) => Object.keys(m).forEach((k) => { mod[k] *= m[k]; })); });
    const fam = FAMILIES[sp.fam] || FAMILIES.bandit;
    return { id: String(id), species: sp.id, family: sp.fam, ai: sp.ai, rank, rankName: rk.name, champion, cls: pick(sp.cls), ov, scale: rk.scale, hp: rk.hp, traits, mod, title: rank === 'boss' ? pick(fam) : '', seed: hash(id) % 100000 };
  }

  /** 의뢰(등급, 이름, 종류)에서 무리 구성: 보스형 의뢰는 우두머리 1에 졸개를 붙인다. */
  function pack(questSeed, enemyName, rank, n, boss) {
    const out = [];
    for (let i = 0; i < n; i++) { const r = boss && i === n - 1 ? 'boss' : (rank >= 3 && i === 0 ? 'elite' : 'minion'); out.push(gen(questSeed + ':' + i, enemyName, r)); }
    return out;
  }

  /** 동시 공격 제한: 시각이 겹치지 않게 한 번에 maxAtk명까지만 허용한다. */
  function attackToken(maxAtk) { const slots = []; return { take(t, dur, who) { const live = slots.filter((s) => s.end > t); if (live.length >= maxAtk) return false; slots.push({ end: t + dur, who }); return true; }, reset() { slots.length = 0; } }; }

  const api = { gen, pack, speciesOf, attackToken, SPECIES, TRAITS, RANKS, FAMILIES, hash };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.GMMonster = api;
})(typeof self !== 'undefined' ? self : this);
