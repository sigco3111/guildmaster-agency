'use strict';
const S = require('../src/sim.js'), D = require('../src/data.js');
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } };
function run(seed, days, set, log) {
  const s = S.newGame(seed); Object.assign(s.settings, set || {});
  const t0 = Date.now();
  for (let i = 0; i < days * 1440 / 10; i++) { S.tick(s, 10); s.fxq.length = 0; }
  return s;
}
const summary = (s) => ({ day: s.day, gold: Math.round(s.gold), mats: s.mats, rep: s.rep, tier: s.tier, mercs: s.mercs.length, lvTop: Math.max(...s.mercs.map(m => m.level), 0),
  lvAvg: +(s.mercs.reduce((a, m) => a + m.level, 0) / Math.max(1, s.mercs.length)).toFixed(1), wins: s.stats.wins, fails: s.stats.fails, great: s.stats.great, inj: s.stats.injuries, ret: s.stats.retired, fac: Object.values(s.fac).join(','), ach: Object.keys(s.ach).length, exps: s.exps.length, board: s.board.length });
const seeds = [1, 2];
for (const [name, set] of [['risk45', { risk: 45 }], ['risk20', { risk: 20 }], ['risk80', { risk: 80 }]]) {
  console.log('==', name);
  for (const sd of seeds) { const s = run(sd, 25, set); console.log(sd, JSON.stringify(summary(s))); ok(s.mercs.length >= 1, 'no mercs seed ' + sd); ok(isFinite(s.gold), 'gold NaN'); }
}
// 장기
const L = run(7, 60, { risk: 50 }); console.log('long150', JSON.stringify(summary(L)));
// 결정성
const a = S.newGame(9), b = S.newGame(9); for (let i = 0; i < 400; i++) { S.tick(a, 10); S.tick(b, 10); }
ok(JSON.stringify(a.mercs.map(m => [m.name, m.level])) === JSON.stringify(b.mercs.map(m => [m.name, m.level])), 'determinism');
// 저장/불러오기
const r = S.load(S.serialize(a)); ok(r.mercs.length === a.mercs.length && r.gold === a.gold, 'save roundtrip');
for (let i = 0; i < 200; i++) S.tick(r, 10); ok(isFinite(r.gold), 'post-load run');
// 수동 모드는 자동 파견 없음
const m = run(3, 5, { mode: 'manual' }); ok(m.stats.dispatched === 0, 'manual no auto dispatch');
console.log(fails ? 'FAILED ' + fails : 'ok sim');
process.exit(fails ? 1 : 0);
